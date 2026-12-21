#![no_std]
#![allow(static_mut_refs)]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    #[cfg(target_arch = "wasm32")]
    {
        core::arch::wasm32::unreachable()
    }
    #[cfg(not(target_arch = "wasm32"))]
    loop {}
}

const MAX_COLLIDERS: usize = 128;
const MAX_ZOMBIES: usize = 64;
const ZOMBIE_STRIDE: usize = 14;

#[derive(Copy, Clone)]
struct AabbCollider {
    min_x: f32,
    max_x: f32,
    min_y: f32,
    max_y: f32,
    min_z: f32,
    max_z: f32,
}

impl AabbCollider {
    const fn empty() -> Self {
        Self {
            min_x: 0.0,
            max_x: 0.0,
            min_y: 0.0,
            max_y: 0.0,
            min_z: 0.0,
            max_z: 0.0,
        }
    }
}

static mut COLLIDERS: [AabbCollider; MAX_COLLIDERS] = [AabbCollider::empty(); MAX_COLLIDERS];
static mut COLLIDER_COUNT: usize = 0;

// [out_x, out_z, collided_flag (0.0 or 1.0)]
static mut COLLISION_OUT: [f32; 3] = [0.0; 3];

// Flat interleaved zombie simulation buffer shared zero-copy with TypeScript via WebAssembly.Memory
// Layout per zombie (ZOMBIE_STRIDE = 14 f32s):
//   0: x
//   1: z
//   2: yaw
//   3: speed
//   4: radius
//   5: archetype (0 = walker, 1 = brute, 2 = spitter)
//   6: wander_dir (-1 or +1)
//   7: knockback_x
//   8: knockback_z
//   9: state_flags (bit 0 = staggered, bit 1 = windup, bit 2 = lunge)
//  10: out_step_dist
//  11: out_collided (0.0 or 1.0)
//  12: out_dist_to_player
//  13: reserved
static mut ZOMBIE_BUF: [f32; MAX_ZOMBIES * ZOMBIE_STRIDE] = [0.0; MAX_ZOMBIES * ZOMBIE_STRIDE];

#[inline(always)]
fn clamp_f32(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[inline(always)]
fn abs_f32(v: f32) -> f32 {
    if v < 0.0 {
        -v
    } else {
        v
    }
}

#[inline(always)]
fn sqrt_f32(x: f32) -> f32 {
    if x <= 0.0 {
        return 0.0;
    }
    // Fast Newton-Raphson square root (no_std compatible, exact to f32 precision)
    let mut g = f32::from_bits((x.to_bits() >> 1) + 0x1fc0_0000);
    g = 0.5 * (g + x / g);
    g = 0.5 * (g + x / g);
    g = 0.5 * (g + x / g);
    g
}

#[inline(always)]
fn round_i32(x: f32) -> i32 {
    if x >= 0.0 {
        (x + 0.5) as i32
    } else {
        (x - 0.5) as i32
    }
}

/// Fast atan2 approximation accurate to < 0.004 rad for smooth zombie facing yaw
#[inline(always)]
fn atan2_approx(y: f32, x: f32) -> f32 {
    const PI: f32 = core::f32::consts::PI;
    const HALF_PI: f32 = core::f32::consts::FRAC_PI_2;
    if x == 0.0 {
        if y > 0.0 {
            return HALF_PI;
        }
        if y < 0.0 {
            return -HALF_PI;
        }
        return 0.0;
    }
    let ax = abs_f32(x);
    let ay = abs_f32(y);
    let min_v = if ax < ay { ax } else { ay };
    let max_v = if ax > ay { ax } else { ay };
    let a = min_v / max_v;
    let s = a * a;
    let mut r = ((-0.046_496_474 * s + 0.159_314_22) * s - 0.327_622_76) * s * a + a;
    if ay > ax {
        r = HALF_PI - r;
    }
    if x < 0.0 {
        r = PI - r;
    }
    if y < 0.0 {
        r = -r;
    }
    r
}

fn solve_circle_aabb_internal(
    x: f32,
    z: f32,
    foot_y: f32,
    height: f32,
    radius: f32,
    arena_limit: f32,
) -> (f32, f32, bool) {
    let mut out_x = clamp_f32(x, -arena_limit + radius, arena_limit - radius);
    let mut out_z = clamp_f32(z, -arena_limit + radius, arena_limit - radius);
    let mut collided = out_x != x || out_z != z;
    let r_sq = radius * radius;

    unsafe {
        let count = COLLIDER_COUNT;
        for _pass in 0..2 {
            for i in 0..count {
                let c = COLLIDERS[i];
                if foot_y + height <= c.min_y + 0.05 || foot_y >= c.max_y - 0.05 {
                    continue;
                }
                let closest_x = clamp_f32(out_x, c.min_x, c.max_x);
                let closest_z = clamp_f32(out_z, c.min_z, c.max_z);
                let dx = out_x - closest_x;
                let dz = out_z - closest_z;
                let dist_sq = dx * dx + dz * dz;

                if dist_sq < r_sq {
                    collided = true;
                    if dist_sq > 1e-8 {
                        let dist = sqrt_f32(dist_sq);
                        let push = radius - dist;
                        out_x += (dx / dist) * push;
                        out_z += (dz / dist) * push;
                    } else {
                        let d_left = abs_f32(out_x - c.min_x);
                        let d_right = abs_f32(c.max_x - out_x);
                        let d_back = abs_f32(out_z - c.min_z);
                        let d_front = abs_f32(c.max_z - out_z);
                        let mut min_pen = d_left;
                        if d_right < min_pen {
                            min_pen = d_right;
                        }
                        if d_back < min_pen {
                            min_pen = d_back;
                        }
                        if d_front < min_pen {
                            min_pen = d_front;
                        }

                        if min_pen == d_left {
                            out_x = c.min_x - radius;
                        } else if min_pen == d_right {
                            out_x = c.max_x + radius;
                        } else if min_pen == d_back {
                            out_z = c.min_z - radius;
                        } else {
                            out_z = c.max_z + radius;
                        }
                    }
                }
            }
        }
    }

    (out_x, out_z, collided)
}

#[no_mangle]
pub extern "C" fn engine_version() -> u32 {
    100
}

#[no_mangle]
pub extern "C" fn clear_colliders() {
    unsafe {
        COLLIDER_COUNT = 0;
    }
}

#[no_mangle]
pub extern "C" fn push_collider(
    min_x: f32,
    max_x: f32,
    min_y: f32,
    max_y: f32,
    min_z: f32,
    max_z: f32,
) -> u32 {
    unsafe {
        if COLLIDER_COUNT >= MAX_COLLIDERS {
            return COLLIDER_COUNT as u32;
        }
        let idx = COLLIDER_COUNT;
        COLLIDERS[idx] = AabbCollider {
            min_x,
            max_x,
            min_y,
            max_y,
            min_z,
            max_z,
        };
        COLLIDER_COUNT += 1;
        idx as u32
    }
}

#[no_mangle]
pub extern "C" fn set_collider_max_y(index: u32, max_y: f32) {
    let idx = index as usize;
    unsafe {
        if idx < COLLIDER_COUNT {
            COLLIDERS[idx].max_y = max_y;
        }
    }
}

#[no_mangle]
pub extern "C" fn get_collision_out_ptr() -> *const f32 {
    unsafe { COLLISION_OUT.as_ptr() }
}

#[no_mangle]
pub extern "C" fn resolve_circle_aabb(
    x: f32,
    z: f32,
    foot_y: f32,
    height: f32,
    radius: f32,
    arena_limit: f32,
) {
    let (ox, oz, hit) = solve_circle_aabb_internal(x, z, foot_y, height, radius, arena_limit);
    unsafe {
        COLLISION_OUT[0] = ox;
        COLLISION_OUT[1] = oz;
        COLLISION_OUT[2] = if hit { 1.0 } else { 0.0 };
    }
}

#[no_mangle]
pub extern "C" fn get_zombie_buf_ptr() -> *mut f32 {
    unsafe { ZOMBIE_BUF.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_zombie_stride() -> u32 {
    ZOMBIE_STRIDE as u32
}

#[no_mangle]
pub extern "C" fn get_max_zombies() -> u32 {
    MAX_ZOMBIES as u32
}

/// Native Rust batch 60Hz zombie horde flocking, separation, knockback decay, and AABB obstacle sliding
#[no_mangle]
pub extern "C" fn step_zombie_horde(
    count: u32,
    dt: f32,
    player_x: f32,
    player_z: f32,
    arena_limit: f32,
) {
    const PI: f32 = core::f32::consts::PI;
    const TWO_PI: f32 = core::f32::consts::TAU;
    let n = if (count as usize) > MAX_ZOMBIES {
        MAX_ZOMBIES
    } else {
        count as usize
    };
    if n == 0 || dt <= 0.0 {
        return;
    }

    // Damping factor for knockback: ~exp(-14 * dt) via stable Padé/linear clamp
    let kb_damp = clamp_f32(1.0 - 14.0 * dt, 0.0, 1.0);
    let yaw_lerp = clamp_f32(dt * 8.0, 0.0, 1.0);

    unsafe {
        for i in 0..n {
            let base = i * ZOMBIE_STRIDE;
            let zx = ZOMBIE_BUF[base];
            let zz = ZOMBIE_BUF[base + 1];
            let yaw = ZOMBIE_BUF[base + 2];
            let speed = ZOMBIE_BUF[base + 3];
            let radius = ZOMBIE_BUF[base + 4];
            let arch = ZOMBIE_BUF[base + 5] as i32; // 0=walker, 1=brute, 2=spitter
            let wander_dir = ZOMBIE_BUF[base + 6];
            let kb_x = ZOMBIE_BUF[base + 7];
            let kb_z = ZOMBIE_BUF[base + 8];
            let flags = ZOMBIE_BUF[base + 9] as u32;

            let is_staggered = (flags & 1) != 0;
            let is_windup = (flags & 2) != 0;
            let is_lunge = (flags & 4) != 0;

            let to_px = player_x - zx;
            let to_pz = player_z - zz;
            let dist = sqrt_f32(to_px * to_px + to_pz * to_pz);
            let dir_x = if dist > 0.01 { to_px / dist } else { 0.0 };
            let dir_z = if dist > 0.01 { to_pz / dist } else { 1.0 };
            let right_x = -dir_z;
            let right_z = dir_x;

            // Smooth facing rotation toward survivor
            let target_yaw = atan2_approx(dir_x, dir_z);
            let mut diff = target_yaw - yaw;
            while diff > PI {
                diff -= TWO_PI;
            }
            while diff < -PI {
                diff += TWO_PI;
            }
            ZOMBIE_BUF[base + 2] = yaw + diff * yaw_lerp;
            ZOMBIE_BUF[base + 12] = dist;

            // Archetype pursuit / kiting / lunge steering
            let mut move_x = 0.0_f32;
            let mut move_z = 0.0_f32;
            if is_staggered {
                // Brief weapon stagger pauses forward drive
            } else if is_lunge {
                move_x = dir_x * 1.45;
                move_z = dir_z * 1.45;
            } else if is_windup {
                if arch != 2 {
                    move_x = dir_x * 0.28;
                    move_z = dir_z * 0.28;
                }
            } else if arch == 2 {
                // Spitter keeps mid-range distance
                if dist < 9.5 {
                    move_x = -dir_x * 0.8 + right_x * wander_dir * 0.5;
                    move_z = -dir_z * 0.8 + right_z * wander_dir * 0.5;
                } else if dist > 19.5 {
                    move_x = dir_x * 0.85 + right_x * wander_dir * 0.32;
                    move_z = dir_z * 0.85 + right_z * wander_dir * 0.32;
                } else {
                    move_x = right_x * wander_dir * 0.75;
                    move_z = right_z * wander_dir * 0.75;
                }
            } else {
                // Walkers & Brutes swarm straight toward survivor with organic pack weave
                let weave = if dist > 4.5 { 0.28 } else { 0.08 };
                move_x = dir_x * 0.95 + right_x * wander_dir * weave;
                move_z = dir_z * 0.95 + right_z * wander_dir * weave;
            }

            // Soft horde separation between all active zombies
            let min_sep = if arch == 1 { 2.6 } else { 1.75 };
            let min_sep_sq = min_sep * min_sep;
            for j in 0..n {
                if j == i {
                    continue;
                }
                let obase = j * ZOMBIE_STRIDE;
                let ox = zx - ZOMBIE_BUF[obase];
                let oz = zz - ZOMBIE_BUF[obase + 1];
                let d_sq = ox * ox + oz * oz;
                if d_sq > 0.001 && d_sq < min_sep_sq {
                    let inv = 1.0 / sqrt_f32(d_sq);
                    move_x += ox * inv * 0.9;
                    move_z += oz * inv * 0.9;
                }
            }

            let mut vx = kb_x;
            let mut vz = kb_z;
            ZOMBIE_BUF[base + 7] = kb_x * kb_damp;
            ZOMBIE_BUF[base + 8] = kb_z * kb_damp;

            let move_len = sqrt_f32(move_x * move_x + move_z * move_z);
            if move_len > 0.05 && !is_staggered {
                vx += (move_x / move_len) * speed;
                vz += (move_z / move_len) * speed;
            }

            if abs_f32(vx) > 0.01 || abs_f32(vz) > 0.01 {
                let cand_x = zx + vx * dt;
                let cand_z = zz + vz * dt;
                let (rx, rz, hit) =
                    solve_circle_aabb_internal(cand_x, cand_z, 0.0, 2.0, radius, arena_limit);
                let step_dx = rx - zx;
                let step_dz = rz - zz;
                ZOMBIE_BUF[base] = rx;
                ZOMBIE_BUF[base + 1] = rz;
                ZOMBIE_BUF[base + 10] = sqrt_f32(step_dx * step_dx + step_dz * step_dz);
                ZOMBIE_BUF[base + 11] = if hit { 1.0 } else { 0.0 };
            } else {
                ZOMBIE_BUF[base + 10] = 0.0;
                ZOMBIE_BUF[base + 11] = 0.0;
            }
        }
    }
}

#[no_mangle]
pub extern "C" fn calc_bullet_damage(
    base_damage: f32,
    headshot_mult: f32,
    is_headshot: u32,
    distance: f32,
    is_shotgun: u32,
) -> i32 {
    let mut falloff = 1.0_f32;
    if is_shotgun != 0 {
        if distance > 12.0 {
            let f = 1.0 - (distance - 12.0) * 0.038;
            falloff = if f < 0.32 { 0.32 } else { f };
        }
    } else if distance > 42.0 {
        let f = 1.0 - (distance - 42.0) * 0.01;
        falloff = if f < 0.65 { 0.65 } else { f };
    }
    let mult = if is_headshot != 0 { headshot_mult } else { 1.0 };
    round_i32(base_damage * mult * falloff)
}

#[no_mangle]
pub extern "C" fn calc_splash_damage(distance: f32, radius: f32, max_damage: f32) -> i32 {
    if distance >= radius {
        return 0;
    }
    let t = 1.0 - distance / radius;
    round_i32(max_damage * (0.25 + 0.75 * t * t))
}

#[no_mangle]
pub extern "C" fn compute_kill_score(archetype: u32, is_headshot: u32, streak: u32) -> i32 {
    let base = match archetype {
        1 => 250.0, // Brute
        2 => 180.0, // Spitter
        _ => 120.0, // Walker
    };
    let hs_bonus = if is_headshot != 0 { 75.0 } else { 0.0 };
    let capped_streak = if streak > 8 { 8 } else { streak } as f32;
    let mult = 1.0 + capped_streak * 0.1;
    round_i32((base + hs_bonus) * mult)
}
