export type GamePhase = 'title' | 'playing' | 'paused' | 'stage_clear' | 'gameover';

export type ZombieArchetype = 'shambler' | 'runner' | 'sweeper' | 'brute';

export type ZombieState = 'patrol' | 'alert' | 'chase' | 'search' | 'dying' | 'dead';

export type WeaponId = 'knife' | 'pistol' | 'shotgun' | 'rifle';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortLabel: string;
  isGun: boolean;
  damage: number;
  fireCooldown: number;
  reloadTime: number;
  magSize: number;
  maxReserve: number;
  infiniteReserve: boolean;
  pellets: number;
  spreadRad: number;
  bulletSpeed: number;
  range: number;
  noiseRadius: number;
  knockback: number;
  shake: number;
  automatic: boolean;
  tracerColor: string;
}

export interface WeaponSlotState {
  id: WeaponId;
  mag: number;
  reserve: number;
}

export type ObstacleKind =
  | 'brick_wall'
  | 'corrugated_wall'
  | 'crate'
  | 'car'
  | 'danfo'
  | 'keke'
  | 'market_stall'
  | 'railcar'
  | 'roundabout_island';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Obstacle {
  id: string;
  kind: ObstacleKind;
  /** World coordinates in pixels */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Whether vision cones are blocked by this obstacle */
  blocksVision: boolean;
  /** Deterministic comic detail seed */
  seed: number;
  /** Optional rotation for parked cars/danfo/keke */
  angle?: number;
  /** Optional comic shopfront / roof label (e.g. "MAMA PUT", "PEN CINEMA") */
  label?: string;
  /** Optional roof tint for Lagos stalls/buildings */
  accentColor?: string;
}

export interface RoadRect {
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'h' | 'v';
  name?: string;
}

export interface RoundaboutProp {
  x: number;
  y: number;
  outerRadius: number;
  innerRadius: number;
  label: string;
}

export interface RailwayTrack {
  y: number;
  x1: number;
  x2: number;
}

export interface DistrictZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BioBarrelProp {
  x: number;
  y: number;
  tipped: boolean;
  angle: number;
  puddle?: {
    offsetX: number;
    offsetY: number;
    rx: number;
    ry: number;
    seed: number;
  };
}

export interface VineProp {
  x: number;
  y: number;
  points: Vec2[];
  seed: number;
}

export interface DebrisProp {
  kind: 'rubble' | 'plank' | 'bloodstain' | 'crack' | 'manhole';
  x: number;
  y: number;
  angle: number;
  scale: number;
  seed: number;
}

export interface ZombieSpawn {
  archetype: ZombieArchetype;
  districtId: string;
  waypoints: Vec2[];
  initialAngle?: number;
  sweepArc?: number;
}

export interface StageDefinition {
  id: number;
  code: string;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  tileSize: number;
  playerSpawn: Vec2;
  roads: RoadRect[];
  roundabouts: RoundaboutProp[];
  railways: RailwayTrack[];
  districts: DistrictZone[];
  obstacles: Obstacle[];
  barrels: BioBarrelProp[];
  vines: VineProp[];
  debris: DebrisProp[];
  zombies: ZombieSpawn[];
}

export interface ZombieEntity {
  id: number;
  archetype: ZombieArchetype;
  districtId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  targetAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: ZombieState;
  waypoints: Vec2[];
  waypointIndex: number;
  waitTimer: number;
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  visionHalfAngle: number;
  sweepBaseAngle: number;
  sweepArc: number;
  sweepPhase: number;
  alertProgress: number;
  alertFlash: number;
  lastKnownPlayerPos: Vec2 | null;
  searchTimer: number;
  attackWindup: number;
  attackCooldown: number;
  hitFlash: number;
  dyingTimer: number;
  deathAngle: number;
  walkCycle: number;
  gemDropCount: number;
  xpValue: number;
  visionPolygon: Vec2[];
}

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  walkCycle: number;
  path: Vec2[];
  targetPoint: Vec2 | null;
  stealthActive: boolean;
  stealthEnergy: number;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  lungeTimer: number;
  lungeDuration: number;
  lungeStartX: number;
  lungeStartY: number;
  lungeTargetX: number;
  lungeTargetY: number;
  lungeAngle: number;
  lungeZombieId: number | null;
  knifeSwingTimer: number;
  hitFlash: number;
  weaponId: WeaponId;
  weapons: Record<WeaponId, WeaponSlotState>;
  fireCooldown: number;
  reloadTimer: number;
  reloadDuration: number;
  muzzleFlashTimer: number;
  recoilKick: number;
}

export interface BulletEntity {
  id: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  knockback: number;
  traveled: number;
  maxRange: number;
  color: string;
  alive: boolean;
}

export interface AmmoDropEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'ammo' | 'medkit';
  age: number;
  collected: boolean;
}

export interface GemEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  value: number;
  age: number;
  magnetized: boolean;
  collected: boolean;
  spinPhase: number;
}

export interface Particle {
  active: boolean;
  kind: 'blood' | 'spark' | 'dust' | 'sludge' | 'ring' | 'shell';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  outline: boolean;
  angle?: number;
}

export interface SlashArcEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  primaryText: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloorBloodDecal {
  x: number;
  y: number;
  radius: number;
  angle: number;
  seed: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  stageIndex: number;
  stageNumber: number;
  stageCode: string;
  stageName: string;
  currentDistrict: string;
  districtsCleared: number;
  districtsTotal: number;
  totalStages: number;
  highestUnlockedStage: number;
  zombiesKilled: number;
  zombiesTotal: number;
  gems: number;
  totalGemsBank: number;
  xp: number;
  bestXp: number;
  hp: number;
  maxHp: number;
  stealthActive: boolean;
  stealthEnergy: number;
  dashReady: boolean;
  joystickEnabled: boolean;
  muted: boolean;
  clearTimeSeconds: number;
  silentKills: number;
  gunKills: number;
  damageTaken: number;
  alertedCount: number;
  weaponId: WeaponId;
  weaponName: string;
  ammoMag: number;
  ammoMagMax: number;
  ammoReserve: number;
  ammoInfinite: boolean;
  isReloading: boolean;
  reloadProgress: number;
  shotgunAmmo: number;
  rifleAmmo: number;
}
