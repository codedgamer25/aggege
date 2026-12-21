import { Obstacle, Segment, Vec2 } from './types';

/**
 * Normalizes any angle into [-PI, PI].
 */
export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Shortest angular delta from `from` to `to` in [-PI, PI].
 */
export function shortestAngleDelta(from: number, to: number): number {
  return normalizeAngle(to - from);
}

/**
 * Extracts all vision-blocking wall and crate boundary segments from stage obstacles plus outer arena walls.
 */
export function buildVisionSegments(
  width: number,
  height: number,
  obstacles: Obstacle[]
): Segment[] {
  const segments: Segment[] = [
    { x1: 0, y1: 0, x2: width, y2: 0 },
    { x1: width, y1: 0, x2: width, y2: height },
    { x1: width, y1: height, x2: 0, y2: height },
    { x1: 0, y1: height, x2: 0, y2: 0 },
  ];

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (!o.blocksVision) continue;
    const x1 = o.x;
    const y1 = o.y;
    const x2 = o.x + o.w;
    const y2 = o.y + o.h;
    segments.push(
      { x1, y1, x2, y2: y1 },
      { x1: x2, y1, x2, y2 },
      { x1: x2, y1: y2, x2: x1, y2 },
      { x1, y1: y2, x2: x1, y2: y1 }
    );
  }

  return segments;
}

/**
 * Ray-segment intersection. Returns parametric distance `t` along the unit ray (dx, dy)
 * if it hits segment `s` within (0..maxDist), otherwise null.
 */
export function intersectRaySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  s: Segment
): number | null {
  const sx = s.x2 - s.x1;
  const sy = s.y2 - s.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-8) return null;

  const qpx = s.x1 - ox;
  const qpy = s.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  if (t < 0 || t > maxDist) return null;

  const u = (qpx * dy - qpy * dx) / denom;
  if (u < -1e-6 || u > 1 + 1e-6) return null;

  return t;
}

/**
 * Casts a single ray against all vision segments and returns the closest hit distance up to maxDist.
 */
export function castVisionRay(
  ox: number,
  oy: number,
  angle: number,
  maxDist: number,
  segments: Segment[]
): Vec2 {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let closest = maxDist;

  for (let i = 0; i < segments.length; i++) {
    const hit = intersectRaySegment(ox, oy, dx, dy, closest, segments[i]);
    if (hit !== null && hit < closest) {
      closest = hit;
    }
  }

  return {
    x: ox + dx * closest,
    y: oy + dy * closest,
  };
}

/**
 * Checks unobstructed line of sight between two points against all vision-blocking segments.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  segments: Segment[]
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) return true;

  const ux = dx / dist;
  const uy = dy / dist;
  const limit = dist - 1.5;

  for (let i = 0; i < segments.length; i++) {
    const hit = intersectRaySegment(ax, ay, ux, uy, limit, segments[i]);
    if (hit !== null && hit > 1.0 && hit < limit) {
      return false;
    }
  }
  return true;
}

/**
 * Builds a sharp, dynamically clipped 2D vision cone polygon using uniform angular rays
 * plus exact obstacle corner rays so vision cones hug walls and wooden crates cleanly.
 */
export function computeVisionConePolygon(
  ox: number,
  oy: number,
  facingAngle: number,
  halfAngle: number,
  range: number,
  segments: Segment[],
  rayCount = 26
): Vec2[] {
  const offsets: number[] = [];

  // Uniform arc rays
  for (let i = 0; i <= rayCount; i++) {
    offsets.push(-halfAngle + (2 * halfAngle * i) / rayCount);
  }

  // Exact corner rays for sharp shadow clipping around walls & crates
  const rangeSq = (range + 16) * (range + 16);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const pts = [
      { x: s.x1, y: s.y1 },
      { x: s.x2, y: s.y2 },
    ];
    for (let k = 0; k < 2; k++) {
      const px = pts[k].x - ox;
      const py = pts[k].y - oy;
      if (px * px + py * py > rangeSq) continue;
      const rel = shortestAngleDelta(facingAngle, Math.atan2(py, px));
      if (rel > -halfAngle && rel < halfAngle) {
        offsets.push(rel - 0.0025, rel + 0.0025);
      }
    }
  }

  offsets.sort((a, b) => a - b);

  const polygon: Vec2[] = [{ x: ox, y: oy }];
  let lastOffset = -999;

  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    if (off - lastOffset < 0.0012) continue;
    lastOffset = off;
    polygon.push(castVisionRay(ox, oy, facingAngle + off, range, segments));
  }

  return polygon;
}

/**
 * Tests whether a target point (e.g. the player) is visible inside a zombie's vision cone.
 */
export function isPointInVisionCone(
  ox: number,
  oy: number,
  facingAngle: number,
  halfAngle: number,
  range: number,
  tx: number,
  ty: number,
  segments: Segment[]
): boolean {
  const dx = tx - ox;
  const dy = ty - oy;
  const distSq = dx * dx + dy * dy;
  if (distSq > range * range) return false;

  // Immediate bumping contact (even slightly behind) alerts only if not stealthed, handled separately
  if (distSq < 1e-4) return true;

  const angleToTarget = Math.atan2(dy, dx);
  const delta = Math.abs(shortestAngleDelta(facingAngle, angleToTarget));
  if (delta > halfAngle) return false;

  return hasLineOfSight(ox, oy, tx, ty, segments);
}

/**
 * Determines whether the player can execute an automatic Silent Takedown on a zombie:
 * - Zombie must not be dead/dying
 * - Player must be within takedown range with unobstructed line of sight
 * - Zombie is either not chasing OR player is approaching from the rear/flank arc (> 55 deg off zombie front)
 */
export function canSilentTakedown(
  playerX: number,
  playerY: number,
  zombieX: number,
  zombieY: number,
  zombieAngle: number,
  zombieState: string,
  takedownRange: number,
  segments: Segment[]
): boolean {
  if (zombieState === 'dead' || zombieState === 'dying') return false;

  const dx = playerX - zombieX;
  const dy = playerY - zombieY;
  const dist = Math.hypot(dx, dy);
  if (dist > takedownRange) return false;

  if (!hasLineOfSight(playerX, playerY, zombieX, zombieY, segments)) return false;

  // If zombie is already actively chasing, only allow a flank/rear strike (not straight head-on)
  if (zombieState === 'chase') {
    const angleToPlayer = Math.atan2(dy, dx);
    const frontDelta = Math.abs(shortestAngleDelta(zombieAngle, angleToPlayer));
    return frontDelta > 1.05; // > ~60 deg off front
  }

  // Undetected / patrolling / searching / mid-alert grace window: can silently execute from behind, side, or swift ambush!
  const angleToPlayer = Math.atan2(dy, dx);
  const frontDelta = Math.abs(shortestAngleDelta(zombieAngle, angleToPlayer));
  return frontDelta > 0.42 || zombieState === 'patrol' || zombieState === 'search';
}
