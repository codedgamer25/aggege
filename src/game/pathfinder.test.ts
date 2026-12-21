import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from './stages';
import {
  buildNavGrid,
  findPath,
  isCellWalkable,
  worldToCell,
  resolveCircleObstacles,
} from './pathfinder';
import {
  buildVisionSegments,
  computeVisionConePolygon,
  hasLineOfSight,
  isPointInVisionCone,
  canSilentTakedown,
} from './visibility';
import { Obstacle } from './types';

test('A* pathfinder routes around solid U-shaped barrier without clipping walls', () => {
  const obstacles: Obstacle[] = [
    { id: 'wall-mid', kind: 'brick_wall', x: 160, y: 120, w: 40, h: 220, blocksVision: true, seed: 1 },
    { id: 'wall-top', kind: 'crate', x: 100, y: 120, w: 100, h: 40, blocksVision: true, seed: 2 },
  ];
  const grid = buildNavGrid(420, 420, 20, obstacles, 14);
  const start = { x: 80, y: 220 };
  const goal = { x: 280, y: 220 };

  const path = findPath(grid, start, goal, obstacles, 14);
  assert.ok(path.length >= 2, 'Path should route around the barrier with multiple waypoints');
  const last = path[path.length - 1];
  assert.ok(Math.hypot(last.x - goal.x, last.y - goal.y) < 12, 'Final waypoint should reach goal');

  // Verify no waypoint lands inside the middle brick wall
  for (const pt of path) {
    const insideWall = pt.x > 160 && pt.x < 200 && pt.y > 120 && pt.y < 340;
    assert.equal(insideWall, false, `Waypoint (${pt.x}, ${pt.y}) clipped inside wall`);
  }
});

test('A* pathfinder handles clicking inside a solid crate by resolving nearest walkable point', () => {
  const obstacles: Obstacle[] = [
    { id: 'crate-1', kind: 'crate', x: 180, y: 180, w: 66, h: 66, blocksVision: true, seed: 3 },
  ];
  const grid = buildNavGrid(420, 420, 20, obstacles, 14);
  const path = findPath(grid, { x: 60, y: 210 }, { x: 213, y: 213 }, obstacles, 14);

  assert.ok(path.length >= 1, 'Should return a valid fallback path to the edge of the crate');
  const end = path[path.length - 1];
  const insideCrate = end.x > 180 && end.x < 246 && end.y > 180 && end.y < 246;
  assert.equal(insideCrate, false, 'Resolved destination must stay outside the crate');
});

test('Raycasted vision cone clips tightly against walls and blocks player detection behind cover', () => {
  const obstacles: Obstacle[] = [
    { id: 'cover-crate', kind: 'crate', x: 200, y: 170, w: 60, h: 60, blocksVision: true, seed: 4 },
  ];
  const segments = buildVisionSegments(500, 400, obstacles);

  // Zombie at (100, 200) looking east (+X) with 220px range
  const zombieX = 100;
  const zombieY = 200;

  // Player hidden directly behind the crate at (290, 200)
  assert.equal(
    hasLineOfSight(zombieX, zombieY, 290, 200, segments),
    false,
    'Crate must block line of sight'
  );
  assert.equal(
    isPointInVisionCone(zombieX, zombieY, 0, 0.55, 240, 290, 200, segments),
    false,
    'Hidden player behind crate must not be detected by vision cone'
  );

  // Player standing openly in front at (170, 200) IS detected
  assert.equal(
    isPointInVisionCone(zombieX, zombieY, 0, 0.55, 240, 170, 200, segments),
    true,
    'Unobstructed player inside cone angle and range must be detected'
  );

  // Player behind the zombie at (50, 200) is NOT detected
  assert.equal(
    isPointInVisionCone(zombieX, zombieY, 0, 0.55, 240, 50, 200, segments),
    false,
    'Player behind zombie must not be detected'
  );

  // Cone polygon vertex directly ahead (angle=0) should stop at crate x=200 (not 320)
  const poly = computeVisionConePolygon(zombieX, zombieY, 0, 0.5, 220, segments, 20);
  const centerRayPt = poly.find((p, i) => i > 0 && Math.abs(p.y - 200) < 2);
  assert.ok(centerRayPt, 'Vision cone must include center ray');
  assert.ok(centerRayPt!.x <= 202, `Center ray should clip at crate x=200, got ${centerRayPt!.x}`);
});

test('Silent takedown rules allow stealth backstabs and block takedowns through walls', () => {
  const obstacles: Obstacle[] = [
    { id: 'divider', kind: 'brick_wall', x: 180, y: 100, w: 30, h: 200, blocksVision: true, seed: 5 },
  ];
  const segments = buildVisionSegments(400, 400, obstacles);

  // Behind patrolling zombie in open space -> valid silent takedown
  assert.equal(
    canSilentTakedown(100, 200, 138, 200, 0, 'patrol', 58, segments),
    true,
    'Player behind patrolling zombie within melee range should trigger silent takedown'
  );

  // Separated by brick wall -> blocked
  assert.equal(
    canSilentTakedown(165, 200, 222, 200, 0, 'patrol', 70, segments),
    false,
    'Cannot silently stab a zombie through a solid brick wall'
  );

  // Straight in front of an actively chasing zombie -> denied
  assert.equal(
    canSilentTakedown(170, 200, 135, 200, 0, 'chase', 58, segments),
    false,
    'Cannot instant-takedown a chasing zombie straight head-on'
  );
});

test('Circle-AABB obstacle resolution pushes overlapping positions out cleanly', () => {
  const obstacles: Obstacle[] = [
    { id: 'box', kind: 'crate', x: 100, y: 100, w: 60, h: 60, blocksVision: true, seed: 6 },
  ];
  const resolved = resolveCircleObstacles(92, 130, 14, 400, 400, obstacles);
  assert.ok(resolved.x <= 86.1, `Expected circle pushed outside left edge <=86, got ${resolved.x}`);
});

test('All Agege open-world maps spawn player and zombie waypoints on valid walkable cells', () => {
  for (const stage of STAGES) {
    const grid = buildNavGrid(stage.width, stage.height, stage.tileSize, stage.obstacles, 15);

    const pCell = worldToCell(grid, stage.playerSpawn.x, stage.playerSpawn.y);
    assert.equal(
      isCellWalkable(grid, pCell.col, pCell.row),
      true,
      `${stage.code} player spawn (${stage.playerSpawn.x}, ${stage.playerSpawn.y}) must be walkable`
    );

    // Ensure player is NOT spotted immediately on frame 0
    const segments = buildVisionSegments(stage.width, stage.height, stage.obstacles);
    for (let zi = 0; zi < stage.zombies.length; zi++) {
      const z = stage.zombies[zi];
      for (let wi = 0; wi < z.waypoints.length; wi++) {
        const wp = z.waypoints[wi];
        const wCell = worldToCell(grid, wp.x, wp.y);
        assert.equal(
          isCellWalkable(grid, wCell.col, wCell.row),
          true,
          `${stage.code} zombie #${zi} (${z.districtId}) waypoint #${wi} (${wp.x}, ${wp.y}) must be walkable`
        );
      }
      const startPt = z.waypoints[0];
      const angle = z.initialAngle ?? 0;
      const spottedAtSpawn = isPointInVisionCone(
        startPt.x,
        startPt.y,
        angle,
        0.58,
        215,
        stage.playerSpawn.x,
        stage.playerSpawn.y,
        segments
      );
      assert.equal(
        spottedAtSpawn,
        false,
        `${stage.code} player must survive opening idle without being spotted on spawn by zombie #${zi}`
      );
    }
  }
  assert.ok(STAGES[0].zombies.length >= 60, `Expected dense Agege Open World horde >= 60, got ${STAGES[0].zombies.length}`);
  assert.ok(STAGES[1].zombies.length >= 80, `Expected Wave 2 Agege horde >= 80, got ${STAGES[1].zombies.length}`);
});

test('Gun ballistics stop at obstacles, detect fast bullet-zombie hits, and reload magazines accurately', async () => {
  const { applyReload, raycastBulletObstacles, segmentIntersectsCircle } = await import('./weapons');

  const wall: Obstacle[] = [
    { id: 'danfo-cover', kind: 'danfo', x: 200, y: 150, w: 120, h: 60, blocksVision: true, seed: 1 },
  ];
  const hitWall = raycastBulletObstacles(100, 180, 350, 180, wall);
  assert.equal(hitWall.hit, true, 'Bullet must stop against solid Danfo obstacle');
  assert.ok(Math.abs(hitWall.x - 200) < 1, `Expected bullet impact at x=200, got ${hitWall.x}`);

  const hitZombie = segmentIntersectsCircle(0, 100, 120, 100, 75, 106, 18);
  assert.equal(hitZombie.hit, true, 'Continuous bullet sweep must hit zombie circle without tunneling');

  const missedZombie = segmentIntersectsCircle(0, 100, 120, 100, 75, 145, 18);
  assert.equal(missedZombie.hit, false, 'Bullet passing wide must not register a hit');

  const reloadedShotgun = applyReload({ id: 'shotgun', mag: 3, reserve: 10 });
  assert.equal(reloadedShotgun.mag, 8, 'Shotgun should refill to full 8-shell tube');
  assert.equal(reloadedShotgun.reserve, 5, 'Shotgun reserve should deduct exactly 5 shells');

  const reloadedPistol = applyReload({ id: 'pistol', mag: 0, reserve: 999 });
  assert.equal(reloadedPistol.mag, 12, 'Silenced 9mm should always refill to full 12-round magazine');
});
