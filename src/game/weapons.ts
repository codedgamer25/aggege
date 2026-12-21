import { Obstacle, WeaponId, WeaponSlotState, WeaponSpec } from './types';

export const WEAPON_ORDER: WeaponId[] = ['knife', 'pistol', 'shotgun', 'rifle'];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  knife: {
    id: 'knife',
    name: 'COMBAT KNIFE',
    shortLabel: 'KNIFE',
    isGun: false,
    damage: 999,
    fireCooldown: 0.25,
    reloadTime: 0,
    magSize: 0,
    maxReserve: 0,
    infiniteReserve: true,
    pellets: 0,
    spreadRad: 0,
    bulletSpeed: 0,
    range: 72,
    noiseRadius: 0,
    knockback: 0,
    shake: 0.54,
    automatic: false,
    tracerColor: '#ffffff',
  },
  pistol: {
    id: 'pistol',
    name: 'SILENCED 9MM',
    shortLabel: '9MM',
    isGun: true,
    damage: 52,
    fireCooldown: 0.24,
    reloadTime: 0.95,
    magSize: 12,
    maxReserve: 999,
    infiniteReserve: true,
    pellets: 1,
    spreadRad: 0.045,
    bulletSpeed: 980,
    range: 460,
    noiseRadius: 155,
    knockback: 26,
    shake: 0.24,
    automatic: false,
    tracerColor: '#fef08a',
  },
  shotgun: {
    id: 'shotgun',
    name: 'PUMP SHOTGUN',
    shortLabel: 'SHOTGUN',
    isGun: true,
    damage: 38,
    fireCooldown: 0.64,
    reloadTime: 1.35,
    magSize: 8,
    maxReserve: 48,
    infiniteReserve: false,
    pellets: 6,
    spreadRad: 0.34,
    bulletSpeed: 880,
    range: 330,
    noiseRadius: 430,
    knockback: 58,
    shake: 0.62,
    automatic: false,
    tracerColor: '#fdba74',
  },
  rifle: {
    id: 'rifle',
    name: 'ASSAULT RIFLE',
    shortLabel: 'RIFLE',
    isGun: true,
    damage: 42,
    fireCooldown: 0.105,
    reloadTime: 1.25,
    magSize: 30,
    maxReserve: 180,
    infiniteReserve: false,
    pellets: 1,
    spreadRad: 0.09,
    bulletSpeed: 1080,
    range: 540,
    noiseRadius: 490,
    knockback: 22,
    shake: 0.28,
    automatic: true,
    tracerColor: '#fde047',
  },
};

export function createInitialWeaponLoadout(): Record<WeaponId, WeaponSlotState> {
  return {
    knife: { id: 'knife', mag: 0, reserve: 0 },
    pistol: { id: 'pistol', mag: WEAPONS.pistol.magSize, reserve: 999 },
    shotgun: { id: 'shotgun', mag: WEAPONS.shotgun.magSize, reserve: 32 },
    rifle: { id: 'rifle', mag: WEAPONS.rifle.magSize, reserve: 120 },
  };
}

/**
 * Pure line-segment vs AABB intersection test for fast bullet-wall collisions.
 */
export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; x: number; y: number; t: number } {
  let tmin = 0;
  let tmax = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < rx || x1 > rx + rw) return { hit: false, x: x2, y: y2, t: 1 };
  } else {
    const invD = 1 / dx;
    let t1 = (rx - x1) * invD;
    let t2 = (rx + rw - x1) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return { hit: false, x: x2, y: y2, t: 1 };
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < ry || y1 > ry + rh) return { hit: false, x: x2, y: y2, t: 1 };
  } else {
    const invD = 1 / dy;
    let t1 = (ry - y1) * invD;
    let t2 = (ry + rh - y1) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return { hit: false, x: x2, y: y2, t: 1 };
  }

  return {
    hit: true,
    x: x1 + dx * tmin,
    y: y1 + dy * tmin,
    t: tmin,
  };
}

/**
 * Pure line-segment vs circle intersection test so fast bullets never tunnel through zombies.
 */
export function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): { hit: boolean; t: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-8) {
    return { hit: fx * fx + fy * fy <= r * r, t: 0 };
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return { hit: false, t: 1 };
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / (2 * a);
  const t2 = (-b + sqrtD) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return { hit: true, t: t1 };
  if (t2 >= 0 && t2 <= 1) return { hit: true, t: Math.max(0, t1) };
  return { hit: false, t: 1 };
}

/**
 * Checks whether a bullet step hits any solid obstacle in the Agege world.
 */
export function raycastBulletObstacles(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: Obstacle[]
): { hit: boolean; x: number; y: number; t: number } {
  let bestT = 2;
  let hitX = x2;
  let hitY = y2;
  let didHit = false;

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const res = segmentIntersectsRect(x1, y1, x2, y2, o.x, o.y, o.w, o.h);
    if (res.hit && res.t < bestT) {
      bestT = res.t;
      hitX = res.x;
      hitY = res.y;
      didHit = true;
    }
  }

  return { hit: didHit, x: hitX, y: hitY, t: bestT };
}

/**
 * Refills a weapon's magazine from reserve ammo.
 */
export function applyReload(slot: WeaponSlotState): WeaponSlotState {
  const spec = WEAPONS[slot.id];
  if (!spec.isGun) return slot;
  const needed = spec.magSize - slot.mag;
  if (needed <= 0) return slot;
  if (spec.infiniteReserve) {
    return { ...slot, mag: spec.magSize };
  }
  const taken = Math.min(needed, slot.reserve);
  return {
    ...slot,
    mag: slot.mag + taken,
    reserve: slot.reserve - taken,
  };
}
