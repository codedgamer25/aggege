import { Obstacle, Rect, Vec2 } from './types';

export interface NavGrid {
  cols: number;
  rows: number;
  cellSize: number;
  width: number;
  height: number;
  /** 0 = walkable, 1 = blocked */
  blocked: Uint8Array;
}

/**
 * Builds a uniform navigation grid from stage obstacles inflated by agentRadius
 * so A* paths keep smooth clearance around brick walls, corrugated fences, and crates.
 */
export function buildNavGrid(
  width: number,
  height: number,
  cellSize: number,
  obstacles: Obstacle[],
  agentRadius: number
): NavGrid {
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const blocked = new Uint8Array(cols * rows);

  // Pad obstacles slightly smaller than full agent radius on grid checks
  // so narrow corridors remain cleanly navigable without getting stuck.
  const pad = Math.max(2, agentRadius * 0.78);

  for (let r = 0; r < rows; r++) {
    const cy = (r + 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cellSize;

      // Outer border margin
      if (cx < agentRadius || cx > width - agentRadius || cy < agentRadius || cy > height - agentRadius) {
        blocked[r * cols + c] = 1;
        continue;
      }

      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (
          cx >= o.x - pad &&
          cx <= o.x + o.w + pad &&
          cy >= o.y - pad &&
          cy <= o.y + o.h + pad
        ) {
          blocked[r * cols + c] = 1;
          break;
        }
      }
    }
  }

  return { cols, rows, cellSize, width, height, blocked };
}

export function worldToCell(grid: NavGrid, x: number, y: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(grid.cols - 1, Math.floor(x / grid.cellSize)));
  const row = Math.max(0, Math.min(grid.rows - 1, Math.floor(y / grid.cellSize)));
  return { col, row };
}

export function cellToWorld(grid: NavGrid, col: number, row: number): Vec2 {
  return {
    x: (col + 0.5) * grid.cellSize,
    y: (row + 0.5) * grid.cellSize,
  };
}

export function isCellWalkable(grid: NavGrid, col: number, row: number): boolean {
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) return false;
  return grid.blocked[row * grid.cols + col] === 0;
}

/**
 * Finds the nearest walkable grid cell via expanding BFS rings (handles clicking inside walls/crates).
 */
export function findNearestWalkableCell(
  grid: NavGrid,
  startCol: number,
  startRow: number,
  maxRadius = 10
): { col: number; row: number } | null {
  if (isCellWalkable(grid, startCol, startRow)) {
    return { col: startCol, row: startRow };
  }

  let best: { col: number; row: number } | null = null;
  let bestDistSq = Infinity;

  for (let rad = 1; rad <= maxRadius; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = startCol + dc;
        const r = startRow + dr;
        if (!isCellWalkable(grid, c, r)) continue;
        const dSq = dc * dc + dr * dr;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = { col: c, row: r };
        }
      }
    }
    if (best) return best;
  }

  return null;
}

const NEIGHBORS = [
  { dc: 1, dr: 0, cost: 1 },
  { dc: -1, dr: 0, cost: 1 },
  { dc: 0, dr: 1, cost: 1 },
  { dc: 0, dr: -1, cost: 1 },
  { dc: 1, dr: 1, cost: Math.SQRT2 },
  { dc: -1, dr: 1, cost: Math.SQRT2 },
  { dc: 1, dr: -1, cost: Math.SQRT2 },
  { dc: -1, dr: -1, cost: Math.SQRT2 },
];

/**
 * Checks whether a straight line segment between two world points clears all obstacles inflated by clearance.
 */
export function hasWalkableLineOfSight(
  a: Vec2,
  b: Vec2,
  obstacles: Rect[],
  clearance: number
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return true;

  const steps = Math.max(2, Math.ceil(dist / 8));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (
        px > o.x - clearance &&
        px < o.x + o.w + clearance &&
        py > o.y - clearance &&
        py < o.y + o.h + clearance
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Computes shortest obstacle-avoiding path using 8-directional A* (preventing corner clipping)
 * followed by line-of-sight string-pulling for smooth, natural movement trajectories.
 */
export function findPath(
  grid: NavGrid,
  start: Vec2,
  goal: Vec2,
  obstacles: Obstacle[],
  agentRadius: number
): Vec2[] {
  const startRaw = worldToCell(grid, start.x, start.y);
  const goalRaw = worldToCell(grid, goal.x, goal.y);

  const startCell = findNearestWalkableCell(grid, startRaw.col, startRaw.row, 6);
  const goalCell = findNearestWalkableCell(grid, goalRaw.col, goalRaw.row, 8);
  if (!startCell || !goalCell) return [];

  const goalWorld =
    goalRaw.col === goalCell.col && goalRaw.row === goalCell.row
      ? {
          x: Math.max(agentRadius, Math.min(grid.width - agentRadius, goal.x)),
          y: Math.max(agentRadius, Math.min(grid.height - agentRadius, goal.y)),
        }
      : cellToWorld(grid, goalCell.col, goalCell.row);

  // Fast path: direct clear line of sight
  if (hasWalkableLineOfSight(start, goalWorld, obstacles, agentRadius * 0.85)) {
    return [goalWorld];
  }

  const total = grid.cols * grid.rows;
  const gScore = new Float32Array(total);
  const fScore = new Float32Array(total);
  const cameFrom = new Int32Array(total);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  gScore.fill(Infinity);
  fScore.fill(Infinity);
  cameFrom.fill(-1);

  const startIdx = startCell.row * grid.cols + startCell.col;
  const goalIdx = goalCell.row * grid.cols + goalCell.col;

  const heuristic = (c1: number, r1: number, c2: number, r2: number): number => {
    const dx = Math.abs(c1 - c2);
    const dy = Math.abs(r1 - r2);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };

  gScore[startIdx] = 0;
  fScore[startIdx] = heuristic(startCell.col, startCell.row, goalCell.col, goalCell.row);

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  let found = false;

  while (openList.length > 0) {
    // Pick lowest fScore node
    let bestPos = 0;
    let bestF = fScore[openList[0]];
    for (let i = 1; i < openList.length; i++) {
      const f = fScore[openList[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }

    const current = openList[bestPos];
    openList[bestPos] = openList[openList.length - 1];
    openList.pop();
    inOpen[current] = 0;

    if (current === goalIdx) {
      found = true;
      break;
    }

    closed[current] = 1;
    const curCol = current % grid.cols;
    const curRow = (current - curCol) / grid.cols;

    for (let i = 0; i < NEIGHBORS.length; i++) {
      const n = NEIGHBORS[i];
      const nc = curCol + n.dc;
      const nr = curRow + n.dr;
      if (!isCellWalkable(grid, nc, nr)) continue;

      // Prevent diagonal corner cutting around solid tiles
      if (n.dc !== 0 && n.dr !== 0) {
        if (!isCellWalkable(grid, curCol + n.dc, curRow) || !isCellWalkable(grid, curCol, curRow + n.dr)) {
          continue;
        }
      }

      const nIdx = nr * grid.cols + nc;
      if (closed[nIdx]) continue;

      const tentativeG = gScore[current] + n.cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + heuristic(nc, nr, goalCell.col, goalCell.row);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!found) return [];

  // Reconstruct raw cell path
  const rawPoints: Vec2[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const c = trace % grid.cols;
    const r = (trace - c) / grid.cols;
    rawPoints.push(cellToWorld(grid, c, r));
    trace = cameFrom[trace];
  }
  rawPoints.reverse();

  if (rawPoints.length === 0) return [goalWorld];
  rawPoints[rawPoints.length - 1] = goalWorld;

  // String-pull smoothing so the player glides naturally around corners instead of jagged 45-deg zigzags
  const smoothed: Vec2[] = [];
  let anchor: Vec2 = start;
  let idx = 0;
  const clearance = agentRadius * 0.88;

  while (idx < rawPoints.length) {
    let farthest = idx;
    for (let j = rawPoints.length - 1; j > idx; j--) {
      if (hasWalkableLineOfSight(anchor, rawPoints[j], obstacles, clearance)) {
        farthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[farthest]);
    anchor = rawPoints[farthest];
    idx = farthest + 1;
  }

  return smoothed;
}

/**
 * Resolves circle vs AABB collisions smoothly along both axes so moving entities glide along walls.
 */
export function resolveCircleObstacles(
  x: number,
  y: number,
  radius: number,
  width: number,
  height: number,
  obstacles: Rect[]
): Vec2 {
  let rx = Math.max(radius, Math.min(width - radius, x));
  let ry = Math.max(radius, Math.min(height - radius, y));

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const closestX = Math.max(o.x, Math.min(rx, o.x + o.w));
      const closestY = Math.max(o.y, Math.min(ry, o.y + o.h));
      const dx = rx - closestX;
      const dy = ry - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          ry += (dy / dist) * overlap;
        } else {
          // Center inside rect — push out via shortest face
          const leftPen = rx - o.x;
          const rightPen = o.x + o.w - rx;
          const topPen = ry - o.y;
          const bottomPen = o.y + o.h - ry;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) rx = o.x - radius;
          else if (minPen === rightPen) rx = o.x + o.w + radius;
          else if (minPen === topPen) ry = o.y - radius;
          else ry = o.y + o.h + radius;
        }
      }
    }
  }

  rx = Math.max(radius, Math.min(width - radius, rx));
  ry = Math.max(radius, Math.min(height - radius, ry));
  return { x: rx, y: ry };
}
