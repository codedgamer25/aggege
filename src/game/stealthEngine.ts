import { StealthAudio } from './audio';
import {
  NavGrid,
  buildNavGrid,
  findPath,
  resolveCircleObstacles,
} from './pathfinder';
import { ComicStealthRenderer } from './renderer';
import { STAGES } from './stages';
import {
  AmmoDropEntity,
  BulletEntity,
  FloatingCallout,
  FloorBloodDecal,
  GamePhase,
  GemEntity,
  HudSnapshot,
  Particle,
  PlayerEntity,
  Segment,
  SlashArcEffect,
  StageDefinition,
  Vec2,
  WeaponId,
  ZombieArchetype,
  ZombieEntity,
} from './types';
import {
  buildVisionSegments,
  canSilentTakedown,
  computeVisionConePolygon,
  hasLineOfSight,
  isPointInVisionCone,
  normalizeAngle,
  shortestAngleDelta,
} from './visibility';
import {
  WEAPON_ORDER,
  WEAPONS,
  applyReload,
  createInitialWeaponLoadout,
  raycastBulletObstacles,
  segmentIntersectsCircle,
} from './weapons';

const STORAGE_KEY = 'infected_zone_progress_v1';
const PARTICLE_POOL_SIZE = 240;
const PLAYER_RADIUS = 15;
const PLAYER_SPEED = 245;
const PLAYER_STEALTH_SPEED = 165;
const TAKEDOWN_AUTO_RANGE = 58;
const TAKEDOWN_STRIKE_RANGE = 82;

interface SavedProgress {
  highestUnlockedStage: number;
  totalGemsBank: number;
  bestXp: number;
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { highestUnlockedStage: 0, totalGemsBank: 0, bestXp: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      highestUnlockedStage: Math.max(0, Math.min(STAGES.length - 1, Number(parsed.highestUnlockedStage) || 0)),
      totalGemsBank: Math.max(0, Number(parsed.totalGemsBank) || 0),
      bestXp: Math.max(0, Number(parsed.bestXp) || 0),
    };
  } catch {
    return { highestUnlockedStage: 0, totalGemsBank: 0, bestXp: 0 };
  }
}

function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export class StealthGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new ComicStealthRenderer();
  private audio = new StealthAudio();
  private onHudChange: (hud: HudSnapshot) => void;

  private rafId = 0;
  private yieldTimer = 0;
  private lastTimestamp = 0;
  private simTime = 0;
  private destroyed = false;

  private viewportW = 800;
  private viewportH = 600;
  private cameraX = 330;
  private cameraY = 540;
  private zoom = 1;

  private phase: GamePhase = 'title';
  private stageIndex = 0;
  private stage: StageDefinition = STAGES[0];
  private navGrid!: NavGrid;
  private visionSegments: Segment[] = [];

  private player!: PlayerEntity;
  private zombies: ZombieEntity[] = [];
  private bullets: BulletEntity[] = [];
  private ammoDrops: AmmoDropEntity[] = [];
  private gems: GemEntity[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private slashes: SlashArcEffect[] = [];
  private callouts: FloatingCallout[] = [];
  private bloodDecals: FloorBloodDecal[] = [];

  private nextGemId = 1;
  private nextBulletId = 1;
  private nextDropId = 1;
  private gemsThisRun = 0;
  private xpThisRun = 0;
  private silentKills = 0;
  private gunKills = 0;
  private damageTaken = 0;
  private stageElapsed = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private endDelayTimer = 0;
  private pendingEndPhase: 'gameover' | 'stage_clear' | null = null;
  private footstepAccum = 0;
  private gemCombo = 0;
  private gemComboTimer = 0;
  private joystickEnabled = true;
  private clearedDistricts = new Set<string>();
  private currentDistrictName = 'PEN CINEMA';

  private progress: SavedProgress = loadProgress();

  // Unified input state
  private keys = new Set<string>();
  private joystickVec: Vec2 = { x: 0, y: 0 };
  private fireHeld = false;
  private rightMouseHeld = false;
  private pointerWorld: Vec2 | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // Throttle HUD emissions to meaningful state changes
  private lastHudKey = '';
  private hudSyncTimer = 0;

  constructor(canvas: HTMLCanvasElement, onHudChange: (hud: HudSnapshot) => void, autostart = false) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.onHudChange = onHudChange;

    // Pre-allocate zero-GC particle pool
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        kind: 'blood',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        alpha: 1,
        life: 0,
        maxLife: 0.4,
        color: '#b91c1c',
        outline: true,
      });
    }

    this.loadStage(0, autostart ? 'playing' : 'title');
    this.bindEvents();
    this.handleResize();
    this.syncBodyDataset();
    this.emitHud(true);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.yieldTimer);
    this.unbindEvents();
  }

  public startGame(stageIdx = this.stageIndex): void {
    this.audio.unlock();
    const clamped = Math.max(0, Math.min(this.progress.highestUnlockedStage, stageIdx));
    this.loadStage(clamped, 'playing');
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.syncBodyDataset();
    this.emitHud(true);
  }

  public restartStage(): void {
    this.audio.unlock();
    this.loadStage(this.stageIndex, 'playing');
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.syncBodyDataset();
    this.emitHud(true);
  }

  public nextStage(): void {
    this.audio.unlock();
    const nextIdx = (this.stageIndex + 1) % STAGES.length;
    this.loadStage(nextIdx, 'playing');
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.syncBodyDataset();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.loadStage(this.stageIndex, 'title');
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.syncBodyDataset();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.joystickVec = { x: 0, y: 0 };
      this.syncBodyDataset();
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.keys.clear();
      this.syncBodyDataset();
      this.emitHud(true);
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud(true);
  }

  public toggleJoystick(): void {
    this.joystickEnabled = !this.joystickEnabled;
    if (!this.joystickEnabled) {
      this.joystickVec = { x: 0, y: 0 };
    }
    this.emitHud(true);
  }

  public setJoystickVector(dx: number, dy: number): void {
    if (this.phase !== 'playing') {
      this.joystickVec = { x: 0, y: 0 };
      return;
    }
    this.audio.unlock();
    const mag = Math.hypot(dx, dy);
    if (mag < 0.08) {
      this.joystickVec = { x: 0, y: 0 };
    } else {
      const clamped = Math.min(1, mag);
      this.joystickVec = { x: (dx / mag) * clamped, y: (dy / mag) * clamped };
      // Manual steering cancels tap-to-move waypoint path cleanly
      this.player.path = [];
      this.player.targetPoint = null;
    }
  }

  public toggleStealth(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (!this.player.stealthActive && this.player.stealthEnergy < 12) return;
    this.player.stealthActive = !this.player.stealthActive;
    this.audio.playStealthToggle(this.player.stealthActive);
    this.spawnRing(this.player.x, this.player.y, this.player.stealthActive ? '#bef264' : '#d6d3d1', 26);
    this.emitHud(true);
  }

  public selectWeapon(id: WeaponId): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.player.weaponId === id) return;
    this.player.weaponId = id;
    this.player.reloadTimer = 0;
    this.player.reloadDuration = 0;
    this.player.fireCooldown = Math.min(this.player.fireCooldown, 0.12);
    this.audio.playTapMove();
    this.syncBodyDataset();
    this.emitHud(true);
  }

  public cycleWeapon(step = 1): void {
    if (this.phase !== 'playing') return;
    const idx = WEAPON_ORDER.indexOf(this.player.weaponId);
    const next = WEAPON_ORDER[(idx + step + WEAPON_ORDER.length) % WEAPON_ORDER.length];
    this.selectWeapon(next);
  }

  public reloadWeapon(): void {
    if (this.phase !== 'playing') return;
    const p = this.player;
    const spec = WEAPONS[p.weaponId];
    if (!spec.isGun || p.reloadTimer > 0) return;
    const slot = p.weapons[p.weaponId];
    if (slot.mag >= spec.magSize) return;
    if (!spec.infiniteReserve && slot.reserve <= 0) {
      this.audio.playDryClick();
      return;
    }
    p.reloadDuration = spec.reloadTime;
    p.reloadTimer = spec.reloadTime;
    this.audio.playReload();
    this.emitHud(true);
  }

  public setFireHeld(held: boolean): void {
    this.fireHeld = held;
    if (held && this.phase === 'playing') {
      this.audio.unlock();
      if (WEAPONS[this.player.weaponId].isGun) {
        this.attemptFireGun();
      } else {
        this.triggerStrikeOrDash();
      }
    }
  }

  public triggerStrikeOrDash(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    // If holding a gun, trigger an instant shot via Smart Auto-Aim / facing!
    if (WEAPONS[this.player.weaponId].isGun) {
      this.attemptFireGun();
      return;
    }

    // Knife mode: check if any zombie is within extended strike takedown reach
    const target = this.findTakedownCandidate(TAKEDOWN_STRIKE_RANGE);
    if (target) {
      this.beginTakedownLunge(target);
      return;
    }

    // Otherwise execute a crisp shadow dash along facing/movement direction
    if (this.player.dashCooldown > 0 || this.player.lungeTimer > 0) return;

    let dx = Math.cos(this.player.angle);
    let dy = Math.sin(this.player.angle);
    const speed = Math.hypot(this.player.vx, this.player.vy);
    if (speed > 20) {
      dx = this.player.vx / speed;
      dy = this.player.vy / speed;
    }

    this.player.dashDirX = dx;
    this.player.dashDirY = dy;
    this.player.dashTimer = 0.16;
    this.player.dashCooldown = 1.6;
    this.player.path = [];
    this.player.targetPoint = null;
    this.audio.playDash();

    for (let i = 0; i < 7; i++) {
      this.spawnParticle(
        'dust',
        this.player.x - dx * 8,
        this.player.y - dy * 8,
        -dx * (40 + Math.random() * 80) + (Math.random() - 0.5) * 50,
        -dy * (40 + Math.random() * 80) + (Math.random() - 0.5) * 50,
        4 + Math.random() * 4,
        0.26,
        '#c2c7bd',
        false
      );
    }
    this.emitHud(true);
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - rect.width * 0.5) / this.zoom + this.cameraX,
      y: (sy - rect.height * 0.5) / this.zoom + this.cameraY,
    };
  }

  private loadStage(index: number, nextPhase: GamePhase): void {
    this.stageIndex = index;
    this.stage = STAGES[index];
    this.phase = nextPhase;
    this.renderer.invalidateCache();

    this.navGrid = buildNavGrid(
      this.stage.width,
      this.stage.height,
      this.stage.tileSize,
      this.stage.obstacles,
      PLAYER_RADIUS
    );
    this.visionSegments = buildVisionSegments(
      this.stage.width,
      this.stage.height,
      this.stage.obstacles
    );
    this.clearedDistricts.clear();
    this.currentDistrictName = this.detectDistrictName(this.stage.playerSpawn.x, this.stage.playerSpawn.y);

    this.player = {
      x: this.stage.playerSpawn.x,
      y: this.stage.playerSpawn.y,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: PLAYER_RADIUS,
      hp: 5,
      maxHp: 5,
      invulnTimer: 0,
      walkCycle: 0,
      path: [],
      targetPoint: null,
      stealthActive: false,
      stealthEnergy: 100,
      dashCooldown: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: -1,
      lungeTimer: 0,
      lungeDuration: 0.1,
      lungeStartX: 0,
      lungeStartY: 0,
      lungeTargetX: 0,
      lungeTargetY: 0,
      lungeAngle: 0,
      lungeZombieId: null,
      knifeSwingTimer: 0,
      hitFlash: 0,
      weaponId: 'pistol',
      weapons: createInitialWeaponLoadout(),
      fireCooldown: 0,
      reloadTimer: 0,
      reloadDuration: 0,
      muzzleFlashTimer: 0,
      recoilKick: 0,
    };

    this.zombies = this.stage.zombies.map((spawn, idx) =>
      this.createZombie(
        idx + 1,
        spawn.archetype,
        spawn.districtId,
        spawn.waypoints,
        spawn.initialAngle,
        spawn.sweepArc
      )
    );
    this.bullets = [];
    this.ammoDrops = [];
    this.gems = [];
    this.slashes = [];
    this.callouts = [];
    this.bloodDecals = [];
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }

    this.gemsThisRun = 0;
    this.xpThisRun = 0;
    this.silentKills = 0;
    this.gunKills = 0;
    this.damageTaken = 0;
    this.stageElapsed = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.endDelayTimer = 0;
    this.pendingEndPhase = null;
    this.gemCombo = 0;
    this.gemComboTimer = 0;
    this.fireHeld = false;
    this.rightMouseHeld = false;

    // Immediately compute initial vision cones so frame 1 is razor-sharp
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      z.visionPolygon = computeVisionConePolygon(
        z.x,
        z.y,
        z.angle,
        z.visionHalfAngle,
        z.visionRange,
        this.visionSegments,
        24
      );
    }

    this.updateCamera(1);
  }

  private createZombie(
    id: number,
    archetype: ZombieArchetype,
    districtId: string,
    waypoints: Vec2[],
    initialAngle?: number,
    sweepArc?: number
  ): ZombieEntity {
    const start = waypoints[0];
    let angle = initialAngle ?? 0;
    if (initialAngle === undefined && waypoints.length > 1) {
      angle = Math.atan2(waypoints[1].y - start.y, waypoints[1].x - start.x);
    }

    const stats: Record<
      ZombieArchetype,
      { patrol: number; chase: number; range: number; halfAngle: number; radius: number; hp: number; gems: number; xp: number }
    > = {
      shambler: { patrol: 62, chase: 158, range: 205, halfAngle: 0.44, radius: 15, hp: 90, gems: 3, xp: 100 },
      runner: { patrol: 98, chase: 212, range: 225, halfAngle: 0.48, radius: 14, hp: 75, gems: 4, xp: 125 },
      sweeper: { patrol: 0, chase: 168, range: 230, halfAngle: 0.46, radius: 15, hp: 100, gems: 4, xp: 125 },
      brute: { patrol: 48, chase: 136, range: 175, halfAngle: 0.56, radius: 19, hp: 220, gems: 5, xp: 175 },
    };

    const s = stats[archetype];
    return {
      id,
      archetype,
      districtId,
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      angle,
      targetAngle: angle,
      radius: s.radius,
      hp: s.hp,
      maxHp: s.hp,
      state: 'patrol',
      waypoints: waypoints.map((w) => ({ ...w })),
      waypointIndex: waypoints.length > 1 ? 1 : 0,
      waitTimer: 0.35 + (id % 3) * 0.2,
      patrolSpeed: s.patrol,
      chaseSpeed: s.chase,
      visionRange: s.range,
      visionHalfAngle: s.halfAngle,
      sweepBaseAngle: angle,
      sweepArc: sweepArc ?? 0.62,
      sweepPhase: id * 1.1,
      alertProgress: 0,
      alertFlash: 0,
      lastKnownPlayerPos: null,
      searchTimer: 0,
      attackWindup: 0,
      attackCooldown: 0,
      hitFlash: 0,
      dyingTimer: 0,
      deathAngle: 0,
      walkCycle: id * 0.7,
      gemDropCount: s.gems,
      xpValue: s.xp,
      visionPolygon: [],
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.canvas.addEventListener('pointermove', this.handleCanvasPointerMove);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointerup', this.handleWindowPointerUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.canvas.removeEventListener('pointermove', this.handleCanvasPointerMove);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.resizeObserver?.disconnect();
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.viewportW = Math.max(320, width);
    this.viewportH = Math.max(320, height);
    this.canvas.width = Math.floor(this.viewportW * dpr);
    this.canvas.height = Math.floor(this.viewportH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Open-world Agege tactical zoom: crisp close-up street view on desktop & wide readable view on mobile
    if (this.viewportW < 540) {
      this.zoom = Math.max(0.68, Math.min(0.84, this.viewportW / 540));
    } else {
      this.zoom = Math.max(0.95, Math.min(1.18, Math.min(this.viewportW / 1280, this.viewportH / 780)));
    }
    this.updateCamera(1);
  }

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.fireHeld = false;
    this.rightMouseHeld = false;
  };

  private handleWindowPointerUp = (): void => {
    this.rightMouseHeld = false;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };

  private handleCanvasPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.pointerWorld = this.screenToWorld(e.clientX, e.clientY);
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.joystickVec = { x: 0, y: 0 };
      this.fireHeld = false;
      this.rightMouseHeld = false;
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame(this.stageIndex);
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'KeyR') {
      if (this.phase === 'playing' && WEAPONS[this.player.weaponId].isGun) {
        this.reloadWeapon();
      } else if (this.phase === 'paused' || this.phase === 'gameover') {
        this.restartStage();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    this.audio.unlock();
    if (!e.repeat) {
      if (e.code === 'Digit1') {
        this.selectWeapon('knife');
      } else if (e.code === 'Digit2') {
        this.selectWeapon('pistol');
      } else if (e.code === 'Digit3') {
        this.selectWeapon('shotgun');
      } else if (e.code === 'Digit4') {
        this.selectWeapon('rifle');
      } else if (e.code === 'KeyQ') {
        this.cycleWeapon(1);
      } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.toggleStealth();
      } else if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'KeyJ') {
        this.triggerStrikeOrDash();
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;

    this.audio.unlock();
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorld = world;

    // Right-click anywhere aims and fires equipped gun immediately!
    if (e.button === 2) {
      this.rightMouseHeld = true;
      if (WEAPONS[this.player.weaponId].isGun) {
        this.attemptFireGun(world);
      } else {
        this.triggerStrikeOrDash();
      }
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Smart Tap-to-Shoot: if holding a gun and player clicks directly on/near a living zombie, shoot it!
    if (WEAPONS[this.player.weaponId].isGun) {
      const clickedZombie = this.findZombieNearPoint(world.x, world.y, 46);
      if (clickedZombie) {
        this.attemptFireGun({ x: clickedZombie.x, y: clickedZombie.y });
        return;
      }
    }

    // Clamp tap inside arena bounds and compute A* obstacle-avoiding path
    const clamped: Vec2 = {
      x: Math.max(PLAYER_RADIUS, Math.min(this.stage.width - PLAYER_RADIUS, world.x)),
      y: Math.max(PLAYER_RADIUS, Math.min(this.stage.height - PLAYER_RADIUS, world.y)),
    };

    const path = findPath(
      this.navGrid,
      { x: this.player.x, y: this.player.y },
      clamped,
      this.stage.obstacles,
      PLAYER_RADIUS
    );

    if (path.length > 0) {
      this.player.path = path;
      this.player.targetPoint = path[path.length - 1];
      this.audio.playTapMove();
      this.spawnRing(this.player.targetPoint.x, this.player.targetPoint.y, '#efeab2', 14);
    }
  };

  private loop = (timestamp: number): void => {
    if (this.destroyed) return;
    const frameStart = performance.now();
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt);
    this.renderFrame();

    const elapsed = performance.now() - frameStart;
    if (navigator.webdriver) {
      this.yieldTimer = window.setTimeout(() => {
        if (!this.destroyed) {
          this.rafId = requestAnimationFrame(this.loop);
        }
      }, 45);
    } else if (elapsed > 14) {
      this.yieldTimer = window.setTimeout(() => {
        if (!this.destroyed) {
          this.rafId = requestAnimationFrame(this.loop);
        }
      }, 4);
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private update(dt: number): void {
    this.simTime += dt;

    // Visual effects & camera shake continue updating even during hitstop freeze
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.updateEffects(dt);

    if (this.phase === 'title') {
      // Live patrolling world behind title screen (player invulnerable)
      this.updateTitleAmbient(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.pendingEndPhase) {
      this.endDelayTimer -= dt;
      if (this.endDelayTimer <= 0) {
        this.finalizeRunPhase(this.pendingEndPhase);
        return;
      }
    }

    this.stageElapsed += dt;
    if (this.gemComboTimer > 0) {
      this.gemComboTimer = Math.max(0, this.gemComboTimer - dt);
      if (this.gemComboTimer === 0) this.gemCombo = 0;
    }

    this.updatePlayer(dt);
    this.updateBullets(dt);
    this.updateZombies(dt);
    this.updateGems(dt);
    this.updateAmmoDrops(dt);
    this.updateCamera(dt);

    // Periodic HUD sync for stealth energy / reload / timer changes without 60Hz churn
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.emitHud(false);
    }
  }

  private updateTitleAmbient(dt: number): void {
    const cullW = (this.viewportW * 0.5) / this.zoom + 300;
    const cullH = (this.viewportH * 0.5) / this.zoom + 300;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      this.stepZombiePatrol(z, dt);
      if (Math.abs(z.x - this.cameraX) <= cullW && Math.abs(z.y - this.cameraY) <= cullH) {
        z.visionPolygon = computeVisionConePolygon(
          z.x,
          z.y,
          z.angle,
          z.visionHalfAngle,
          z.visionRange,
          this.visionSegments,
          20
        );
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.knifeSwingTimer = Math.max(0, p.knifeSwingTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    p.recoilKick = Math.max(0, p.recoilKick - dt * 6);

    // Gun reload completion
    if (p.reloadTimer > 0) {
      p.reloadTimer = Math.max(0, p.reloadTimer - dt);
      if (p.reloadTimer === 0) {
        p.weapons[p.weaponId] = applyReload(p.weapons[p.weaponId]);
        p.reloadDuration = 0;
        this.emitHud(true);
      }
    }

    // Continuous fire when holding Fire button / F / E / Right-Click
    const wantsFire =
      this.fireHeld ||
      this.rightMouseHeld ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyE') ||
      this.keys.has('KeyJ');
    if (wantsFire && WEAPONS[p.weaponId].isGun && p.fireCooldown <= 0 && p.reloadTimer <= 0) {
      if (this.rightMouseHeld && this.pointerWorld) {
        this.attemptFireGun(this.pointerWorld);
      } else {
        this.attemptFireGun();
      }
    }

    // Stealth stamina management
    if (p.stealthActive) {
      const moving = Math.hypot(p.vx, p.vy) > 10;
      p.stealthEnergy = Math.max(0, p.stealthEnergy - (moving ? 14 : 6) * dt);
      if (p.stealthEnergy <= 0) {
        p.stealthActive = false;
        this.audio.playStealthToggle(false);
        this.emitHud(true);
      }
    } else {
      p.stealthEnergy = Math.min(100, p.stealthEnergy + 18 * dt);
    }

    // 1. Active silent takedown lunge animation
    if (p.lungeTimer > 0) {
      p.lungeTimer = Math.max(0, p.lungeTimer - dt);
      const t = 1 - p.lungeTimer / p.lungeDuration;
      const ease = 1 - Math.pow(1 - t, 3);
      p.x = p.lungeStartX + (p.lungeTargetX - p.lungeStartX) * ease;
      p.y = p.lungeStartY + (p.lungeTargetY - p.lungeStartY) * ease;
      p.angle = p.lungeAngle;
      p.vx = 0;
      p.vy = 0;

      if (p.lungeTimer === 0 && p.lungeZombieId !== null) {
        const victim = this.zombies.find((z) => z.id === p.lungeZombieId);
        p.lungeZombieId = null;
        if (victim && victim.state !== 'dead' && victim.state !== 'dying') {
          this.completeSilentKill(victim);
        }
      }
      return;
    }

    // 2. Shadow dash burst
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      const dashSpeed = 540;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      const next = resolveCircleObstacles(
        p.x + p.vx * dt,
        p.y + p.vy * dt,
        p.radius,
        this.stage.width,
        this.stage.height,
        this.stage.obstacles
      );
      p.x = next.x;
      p.y = next.y;
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
      p.walkCycle += dt * 2.5;
      this.checkAutoTakedown();
      return;
    }

    // 3. Gather manual keyboard or virtual joystick intent
    let ix = this.joystickVec.x;
    let iy = this.joystickVec.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const maxSpeed = p.stealthActive ? PLAYER_STEALTH_SPEED : PLAYER_SPEED;
    const manualMag = Math.hypot(ix, iy);

    if (manualMag > 0.08) {
      // Manual steering cancels tap-to-move path
      p.path = [];
      p.targetPoint = null;
      const scale = Math.min(1, manualMag);
      const nx = ix / manualMag;
      const ny = iy / manualMag;
      p.vx = nx * maxSpeed * scale;
      p.vy = ny * maxSpeed * scale;
    } else if (p.path.length > 0) {
      // Follow A* waypoints smoothly
      const wp = p.path[0];
      const dx = wp.x - p.x;
      const dy = wp.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 10) {
        p.path.shift();
        if (p.path.length === 0) {
          p.targetPoint = null;
          p.vx = 0;
          p.vy = 0;
        }
      } else {
        const stepSpeed = p.path.length === 1 && dist < 34 ? maxSpeed * (0.45 + 0.55 * (dist / 34)) : maxSpeed;
        p.vx = (dx / dist) * stepSpeed;
        p.vy = (dy / dist) * stepSpeed;
      }
    } else {
      // Smooth snappy stop
      p.vx *= Math.max(0, 1 - dt * 18);
      p.vy *= Math.max(0, 1 - dt * 18);
      if (Math.hypot(p.vx, p.vy) < 4) {
        p.vx = 0;
        p.vy = 0;
      }
    }

    // Apply movement with smooth wall sliding
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 1) {
      const next = resolveCircleObstacles(
        p.x + p.vx * dt,
        p.y + p.vy * dt,
        p.radius,
        this.stage.width,
        this.stage.height,
        this.stage.obstacles
      );
      const moved = Math.hypot(next.x - p.x, next.y - p.y);
      p.x = next.x;
      p.y = next.y;

      // Sync walk cycle to actual distance traveled (zero foot skating!)
      p.walkCycle += moved / 46;
      this.footstepAccum += moved;
      if (this.footstepAccum >= 52) {
        this.footstepAccum = 0;
        this.audio.playFootstep(p.stealthActive);
      }

      // Smooth brisk rotation toward movement vector
      const targetAngle = Math.atan2(p.vy, p.vx);
      const diff = shortestAngleDelta(p.angle, targetAngle);
      p.angle = normalizeAngle(p.angle + diff * Math.min(1, dt * 18));

      // Update live Agege district readout as player roams across streets
      const nextDist = this.detectDistrictName(p.x, p.y);
      if (nextDist !== this.currentDistrictName) {
        this.currentDistrictName = nextDist;
        this.emitHud(true);
      }
    }

    this.checkAutoTakedown();
  }

  private findTakedownCandidate(range: number): ZombieEntity | null {
    let best: ZombieEntity | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (
        canSilentTakedown(
          this.player.x,
          this.player.y,
          z.x,
          z.y,
          z.angle,
          z.state,
          range + z.radius * 0.4,
          this.visionSegments
        )
      ) {
        const d = Math.hypot(z.x - this.player.x, z.y - this.player.y);
        if (d < bestDist) {
          bestDist = d;
          best = z;
        }
      }
    }
    return best;
  }

  private checkAutoTakedown(): void {
    if (this.player.lungeTimer > 0 || this.pendingEndPhase) return;
    const victim = this.findTakedownCandidate(TAKEDOWN_AUTO_RANGE);
    if (victim) {
      this.beginTakedownLunge(victim);
    }
  }

  private beginTakedownLunge(victim: ZombieEntity): void {
    const p = this.player;
    const dx = victim.x - p.x;
    const dy = victim.y - p.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;

    // Land right beside the zombie so the survivor strikes cleanly without clipping inside walls
    const stopDist = Math.min(dist, Math.max(10, dist - 14));
    const rawTargetX = p.x + ux * stopDist;
    const rawTargetY = p.y + uy * stopDist;
    const safeTarget = resolveCircleObstacles(
      rawTargetX,
      rawTargetY,
      p.radius,
      this.stage.width,
      this.stage.height,
      this.stage.obstacles
    );

    p.lungeStartX = p.x;
    p.lungeStartY = p.y;
    p.lungeTargetX = safeTarget.x;
    p.lungeTargetY = safeTarget.y;
    p.lungeAngle = Math.atan2(dy, dx);
    p.lungeDuration = 0.095;
    p.lungeTimer = p.lungeDuration;
    p.lungeZombieId = victim.id;
    p.knifeSwingTimer = 0.22;
    p.path = [];
    p.targetPoint = null;
  }

  private findZombieNearPoint(wx: number, wy: number, radius: number): ZombieEntity | null {
    let best: ZombieEntity | null = null;
    let bestDist = radius;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      const d = Math.hypot(z.x - wx, z.y - wy);
      if (d <= bestDist + z.radius) {
        bestDist = d;
        best = z;
      }
    }
    return best;
  }

  private findBestAutoAimTarget(maxRange: number): ZombieEntity | null {
    const p = this.player;
    let best: ZombieEntity | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      const dist = Math.hypot(z.x - p.x, z.y - p.y);
      if (dist > maxRange) continue;
      if (!hasLineOfSight(p.x, p.y, z.x, z.y, this.visionSegments)) continue;
      // Prioritize actively chasing/alerted zombies so horde defense feels razor-sharp!
      const threatBonus = z.state === 'chase' ? 0.55 : z.state === 'alert' ? 0.72 : 1.0;
      const score = dist * threatBonus;
      if (score < bestScore) {
        bestScore = score;
        best = z;
      }
    }
    return best;
  }

  private attemptFireGun(explicitTarget?: Vec2): void {
    const p = this.player;
    const spec = WEAPONS[p.weaponId];
    if (!spec.isGun || p.fireCooldown > 0 || p.reloadTimer > 0 || p.lungeTimer > 0 || this.pendingEndPhase) {
      return;
    }

    const slot = p.weapons[p.weaponId];
    if (slot.mag <= 0) {
      if (spec.infiniteReserve || slot.reserve > 0) {
        this.reloadWeapon();
      } else {
        this.audio.playDryClick();
        // Auto-fallback to Silenced 9mm if shotgun/rifle runs dry
        this.callouts.push({
          x: p.x,
          y: p.y - 30,
          primaryText: 'OUT OF AMMO',
          subText: 'SWITCHED TO 9MM',
          color: '#fca5a5',
          life: 1.0,
          maxLife: 1.0,
        });
        p.weaponId = 'pistol';
        this.syncBodyDataset();
        this.emitHud(true);
      }
      return;
    }

    // Determine firing aim angle: explicit target -> Smart Auto-Aim -> pointer -> facing angle
    let aimAngle = p.angle;
    if (explicitTarget) {
      aimAngle = Math.atan2(explicitTarget.y - p.y, explicitTarget.x - p.x);
    } else {
      const autoTarget = this.findBestAutoAimTarget(spec.range);
      if (autoTarget) {
        aimAngle = Math.atan2(autoTarget.y - p.y, autoTarget.x - p.x);
      } else if (this.pointerWorld) {
        aimAngle = Math.atan2(this.pointerWorld.y - p.y, this.pointerWorld.x - p.x);
      }
    }

    p.angle = normalizeAngle(aimAngle);
    slot.mag -= 1;
    p.fireCooldown = spec.fireCooldown;
    p.muzzleFlashTimer = 0.065;
    p.recoilKick = 1.0;

    // Firing loud guns cancels stealth cloak
    if (spec.noiseRadius > 200 && p.stealthActive) {
      p.stealthActive = false;
    }

    this.trauma = Math.min(1, this.trauma + spec.shake);
    this.audio.playGunshot(spec.id as 'pistol' | 'shotgun' | 'rifle');

    const muzzleDist = spec.id === 'rifle' ? 38 : spec.id === 'shotgun' ? 36 : 32;
    const mx = p.x + Math.cos(aimAngle) * muzzleDist;
    const my = p.y + Math.sin(aimAngle) * muzzleDist;

    // Spawn bullet pellets
    for (let i = 0; i < spec.pellets; i++) {
      const pelletSpread =
        spec.pellets > 1
          ? ((i / (spec.pellets - 1)) - 0.5) * spec.spreadRad + (Math.random() - 0.5) * 0.06
          : (Math.random() - 0.5) * spec.spreadRad;
      const ang = aimAngle + pelletSpread;
      this.bullets.push({
        id: this.nextBulletId++,
        weaponId: spec.id,
        x: mx,
        y: my,
        prevX: p.x,
        prevY: p.y,
        vx: Math.cos(ang) * spec.bulletSpeed,
        vy: Math.sin(ang) * spec.bulletSpeed,
        damage: spec.damage,
        knockback: spec.knockback,
        traveled: 0,
        maxRange: spec.range,
        color: spec.tracerColor,
        alive: true,
      });
    }

    // Eject spinning comic brass shell casing to the right of the survivor
    const ejectAng = aimAngle + Math.PI * 0.52 + (Math.random() - 0.5) * 0.35;
    const ejectSpd = 75 + Math.random() * 55;
    this.spawnParticle(
      'shell',
      p.x + Math.cos(aimAngle) * 14,
      p.y + Math.sin(aimAngle) * 14,
      Math.cos(ejectAng) * ejectSpd,
      Math.sin(ejectAng) * ejectSpd,
      spec.id === 'shotgun' ? 5.2 : 3.8,
      0.42,
      spec.id === 'shotgun' ? '#dc2626' : '#facc15',
      true,
      Math.random() * Math.PI * 2
    );

    // Loud gunfire alerts nearby Agege zombies & shows a faint soundwave ring!
    if (spec.noiseRadius > 0) {
      this.alertZombiesByNoise(p.x, p.y, spec.noiseRadius);
      if (spec.noiseRadius >= 300) {
        this.spawnRing(p.x, p.y, 'rgba(253, 224, 71, 0.55)', 68);
      }
    }

    // Auto-reload seamlessly when mag hits 0
    if (slot.mag === 0 && (spec.infiniteReserve || slot.reserve > 0)) {
      this.reloadWeapon();
    } else {
      this.emitHud(true);
    }
  }

  private alertZombiesByNoise(nx: number, ny: number, radius: number): void {
    let alertedAny = false;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      const dist = Math.hypot(z.x - nx, z.y - ny);
      if (dist <= radius) {
        z.lastKnownPlayerPos = { x: nx, y: ny };
        if (z.state === 'patrol' || z.state === 'search') {
          z.state = dist < radius * 0.65 ? 'chase' : 'search';
          z.searchTimer = 4.2;
          z.alertProgress = 1;
          alertedAny = true;
        }
      }
    }
    if (alertedAny) {
      this.audio.playZombieAlert();
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b.alive) {
        this.bullets.splice(i, 1);
        continue;
      }

      b.prevX = b.x;
      b.prevY = b.y;
      const nextX = b.x + b.vx * dt;
      const nextY = b.y + b.vy * dt;
      const stepDist = Math.hypot(nextX - b.x, nextY - b.y);
      b.traveled += stepDist;

      // 1. Check solid obstacle collision first (brick walls, Danfo buses, crates, stalls)
      const wallHit = raycastBulletObstacles(b.x, b.y, nextX, nextY, this.stage.obstacles);
      const endX = wallHit.hit ? wallHit.x : nextX;
      const endY = wallHit.hit ? wallHit.y : nextY;

      // 2. Check zombie circle collision along the unobstructed sub-segment
      let hitZombie: ZombieEntity | null = null;
      let bestT = 2;
      for (let zi = 0; zi < this.zombies.length; zi++) {
        const z = this.zombies[zi];
        if (z.state === 'dead' || z.state === 'dying') continue;
        const res = segmentIntersectsCircle(b.x, b.y, endX, endY, z.x, z.y, z.radius + 5);
        if (res.hit && res.t < bestT) {
          bestT = res.t;
          hitZombie = z;
        }
      }

      if (hitZombie) {
        b.x = b.x + (endX - b.x) * bestT;
        b.y = b.y + (endY - b.y) * bestT;
        b.alive = false;
        this.damageZombieByBullet(hitZombie, b);
        this.bullets.splice(i, 1);
        continue;
      }

      if (wallHit.hit) {
        b.alive = false;
        this.audio.playBulletImpact(false);
        for (let s = 0; s < 4; s++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 110;
          this.spawnParticle('spark', wallHit.x, wallHit.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 2.8, 0.18, '#fef08a', false);
        }
        this.bullets.splice(i, 1);
        continue;
      }

      b.x = nextX;
      b.y = nextY;

      if (b.traveled >= b.maxRange || b.x < 0 || b.x > this.stage.width || b.y < 0 || b.y > this.stage.height) {
        b.alive = false;
        this.bullets.splice(i, 1);
      }
    }
  }

  private damageZombieByBullet(z: ZombieEntity, b: BulletEntity): void {
    const bulletAngle = Math.atan2(b.vy, b.vx);
    // Stealth headshot bonus when shooting an unaware patrolling zombie!
    const stealthCrit = z.state === 'patrol' && b.weaponId === 'pistol';
    const dmg = stealthCrit ? b.damage * 2 : b.damage;

    z.hp -= dmg;
    z.hitFlash = 0.12;
    z.lastKnownPlayerPos = { x: this.player.x, y: this.player.y };
    if (z.state === 'patrol' || z.state === 'search') {
      z.state = 'chase';
      z.searchTimer = 4.5;
      z.alertProgress = 1;
    }

    // Punchy knockback pushed safely outside obstacles
    if (b.knockback > 0) {
      const pushed = resolveCircleObstacles(
        z.x + Math.cos(bulletAngle) * b.knockback * 0.28,
        z.y + Math.sin(bulletAngle) * b.knockback * 0.28,
        z.radius,
        this.stage.width,
        this.stage.height,
        this.stage.obstacles
      );
      z.x = pushed.x;
      z.y = pushed.y;
    }

    this.audio.playBulletImpact(true);
    for (let i = 0; i < 7; i++) {
      const ang = bulletAngle + (Math.random() - 0.5) * 1.4;
      const spd = 70 + Math.random() * 165;
      this.spawnParticle(
        'blood',
        b.x,
        b.y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        2.8 + Math.random() * 3.4,
        0.26 + Math.random() * 0.18,
        i % 2 === 0 ? '#dc2626' : '#991b1b',
        true
      );
    }

    if (z.hp <= 0) {
      this.finalizeZombieDeath(z, bulletAngle, 'gun', stealthCrit);
    }
  }

  private completeSilentKill(victim: ZombieEntity): void {
    const wasStealth = victim.state !== 'chase';
    this.finalizeZombieDeath(victim, this.player.angle, 'knife', wasStealth);
  }

  private finalizeZombieDeath(
    victim: ZombieEntity,
    killAngle: number,
    method: 'knife' | 'gun',
    wasStealth: boolean
  ): void {
    const isHeavy = victim.archetype === 'brute';

    victim.hp = 0;
    victim.state = 'dying';
    victim.dyingTimer = 0;
    victim.hitFlash = 0.14;
    victim.deathAngle = killAngle + (Math.random() - 0.5) * 0.4;
    victim.visionPolygon = [];

    if (method === 'knife') {
      this.hitstopTimer = isHeavy ? 0.068 : 0.048;
      this.trauma = Math.min(1, this.trauma + (isHeavy ? 0.72 : 0.54));
      this.audio.playSilentKill(isHeavy);
      this.slashes.push({
        x: victim.x,
        y: victim.y,
        angle: killAngle,
        radius: isHeavy ? 34 : 26,
        life: 0.22,
        maxLife: 0.22,
      });
    } else {
      this.hitstopTimer = isHeavy ? 0.04 : 0.02;
      this.trauma = Math.min(1, this.trauma + (isHeavy ? 0.48 : 0.24));
    }

    this.bloodDecals.push({
      x: victim.x + Math.cos(killAngle) * 8,
      y: victim.y + Math.sin(killAngle) * 8,
      radius: isHeavy ? 22 : 16,
      angle: Math.random() * Math.PI * 2,
      seed: victim.id * 97 + Math.floor(this.simTime * 100),
    });

    // Arterial directional blood droplet burst
    const count = isHeavy ? 24 : 16;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 2.1;
      const ang = killAngle + spread;
      const spd = 75 + Math.random() * 190;
      this.spawnParticle(
        'blood',
        victim.x,
        victim.y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        3.2 + Math.random() * 4.5,
        0.34 + Math.random() * 0.24,
        i % 3 === 0 ? '#dc2626' : '#991b1b',
        true
      );
    }

    const xpGain = victim.xpValue;
    this.xpThisRun += xpGain;
    if (method === 'knife' && wasStealth) {
      this.silentKills += 1;
    } else if (method === 'gun') {
      this.gunKills += 1;
    }

    const subText =
      isHeavy
        ? 'BRUTE SLAIN'
        : method === 'knife'
          ? wasStealth
            ? 'SILENT KILL'
            : 'TAKEDOWN'
          : wasStealth
            ? 'HEADSHOT'
            : 'ELIMINATED';

    this.callouts.push({
      x: victim.x + 18,
      y: victim.y - 26,
      primaryText: `+${xpGain} XP`,
      subText,
      color: method === 'gun' ? '#fef08a' : '#ffd447',
      life: 1.15,
      maxLife: 1.15,
    });

    // Scatter collectible faceted ruby-red gems
    for (let i = 0; i < victim.gemDropCount; i++) {
      const ang = (Math.PI * 2 * i) / victim.gemDropCount + (Math.random() - 0.5) * 0.6;
      const spd = 75 + Math.random() * 68;
      this.gems.push({
        id: this.nextGemId++,
        x: victim.x,
        y: victim.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        z: 6,
        vz: 120 + Math.random() * 55,
        value: 1,
        age: 0,
        magnetized: false,
        collected: false,
        spinPhase: Math.random() * Math.PI * 2,
      });
    }

    // Drop Ammo Crate or Medkit periodically so gunning down Agege hordes stays fueled!
    const dropRoll = (victim.id * 37 + this.gunKills * 13) % 10;
    if (isHeavy || dropRoll < 4) {
      const needHealth = this.player.hp <= this.player.maxHp - 2 && dropRoll === 0;
      const ang = Math.random() * Math.PI * 2;
      this.ammoDrops.push({
        id: this.nextDropId++,
        x: victim.x,
        y: victim.y,
        vx: Math.cos(ang) * 55,
        vy: Math.sin(ang) * 55,
        kind: needHealth ? 'medkit' : 'ammo',
        age: 0,
        collected: false,
      });
    }

    // Check if this kill secured an entire Agege district!
    if (!this.clearedDistricts.has(victim.districtId)) {
      const leftInDistrict = this.zombies.filter(
        (z) => z.districtId === victim.districtId && z.state !== 'dead' && z.state !== 'dying'
      ).length;
      if (leftInDistrict === 0) {
        this.clearedDistricts.add(victim.districtId);
        const distInfo = this.stage.districts.find((d) => d.id === victim.districtId);
        this.xpThisRun += 300;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
        this.player.weapons.shotgun.reserve = Math.min(
          WEAPONS.shotgun.maxReserve,
          this.player.weapons.shotgun.reserve + 12
        );
        this.player.weapons.rifle.reserve = Math.min(
          WEAPONS.rifle.maxReserve,
          this.player.weapons.rifle.reserve + 45
        );
        this.callouts.push({
          x: this.player.x,
          y: this.player.y - 46,
          primaryText: '+300 XP · +AMMO',
          subText: `${distInfo ? distInfo.name : 'DISTRICT'} SECURED!`,
          color: '#a3e635',
          life: 1.85,
          maxLife: 1.85,
        });
      }
    }

    const remaining = this.zombies.filter((z) => z.state !== 'dead' && z.state !== 'dying').length;
    this.syncBodyDataset();
    this.emitHud(true);

    if (remaining === 0 && !this.pendingEndPhase) {
      this.pendingEndPhase = 'stage_clear';
      this.endDelayTimer = 0.85;
    }
  }

  private updateZombies(dt: number): void {
    const p = this.player;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      z.hitFlash = Math.max(0, z.hitFlash - dt);
      z.attackCooldown = Math.max(0, z.attackCooldown - dt);

      if (z.state === 'dead') continue;
      if (z.state === 'dying') {
        z.dyingTimer += dt;
        if (z.dyingTimer >= 0.42) {
          z.state = 'dead';
        }
        continue;
      }

      // Effective vision range drops slightly when player activates stealth crouch
      const effectiveRange = p.stealthActive ? z.visionRange * 0.82 : z.visionRange;
      const seesPlayer =
        !this.pendingEndPhase &&
        isPointInVisionCone(
          z.x,
          z.y,
          z.angle,
          z.visionHalfAngle,
          effectiveRange,
          p.x,
          p.y,
          this.visionSegments
        );

      // Update vision cone & FSM state transitions
      if (seesPlayer) {
        const dist = Math.hypot(p.x - z.x, p.y - z.y);
        const closenessBoost = dist < 95 ? 1.8 : 1.0;
        const stealthSlow = p.stealthActive ? 0.62 : 1.0;
        const fillRate = (1 / 0.36) * closenessBoost * stealthSlow;

        z.lastKnownPlayerPos = { x: p.x, y: p.y };

        if (z.state === 'patrol' || z.state === 'search') {
          z.state = 'alert';
          z.alertProgress = Math.min(1, z.alertProgress + fillRate * dt);
          this.audio.playZombieAlert();
          this.emitHud(false);
        } else if (z.state === 'alert') {
          z.alertProgress = Math.min(1, z.alertProgress + fillRate * dt);
          const toPlayer = Math.atan2(p.y - z.y, p.x - z.x);
          z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, toPlayer) * Math.min(1, dt * 10));
          if (z.alertProgress >= 1) {
            z.state = 'chase';
            this.emitHud(true);
          }
        } else if (z.state === 'chase') {
          z.searchTimer = 2.1;
        }
      } else {
        if (z.state === 'alert') {
          z.alertProgress = Math.max(0, z.alertProgress - dt * 1.4);
          if (z.alertProgress <= 0) {
            z.state = 'search';
            z.searchTimer = 2.2;
          }
        } else if (z.state === 'chase') {
          z.searchTimer -= dt;
          if (z.searchTimer <= 0) {
            z.state = 'search';
            z.searchTimer = 2.4;
            z.alertProgress = 0.25;
            this.emitHud(true);
          }
        }
      }

      // State movement policies
      if (z.state === 'patrol') {
        this.stepZombiePatrol(z, dt);
      } else if (z.state === 'alert') {
        z.vx = 0;
        z.vy = 0;
      } else if (z.state === 'chase') {
        this.stepZombieChase(z, dt);
      } else if (z.state === 'search') {
        this.stepZombieSearch(z, dt);
      }

      // Compute dynamically raycasted vision cone strictly for zombies near viewport
      const cullW = (this.viewportW * 0.5) / this.zoom + z.visionRange + 80;
      const cullH = (this.viewportH * 0.5) / this.zoom + z.visionRange + 80;
      if (Math.abs(z.x - this.cameraX) <= cullW && Math.abs(z.y - this.cameraY) <= cullH) {
        z.visionPolygon = computeVisionConePolygon(
          z.x,
          z.y,
          z.angle,
          z.visionHalfAngle,
          z.visionRange,
          this.visionSegments,
          22
        );
      } else {
        z.visionPolygon = [];
      }
    }
  }

  private stepZombiePatrol(z: ZombieEntity, dt: number): void {
    if (z.archetype === 'sweeper' || z.waypoints.length <= 1) {
      // Sentinel sweeper holds doorway and smoothly scans cone back & forth
      z.vx = 0;
      z.vy = 0;
      z.sweepPhase += dt * 1.15;
      z.angle = normalizeAngle(z.sweepBaseAngle + Math.sin(z.sweepPhase) * z.sweepArc);
      return;
    }

    if (z.waitTimer > 0) {
      z.waitTimer = Math.max(0, z.waitTimer - dt);
      z.vx = 0;
      z.vy = 0;
      const targetWp = z.waypoints[z.waypointIndex];
      const lookAng = Math.atan2(targetWp.y - z.y, targetWp.x - z.x);
      z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, lookAng) * Math.min(1, dt * 4.5));
      return;
    }

    const wp = z.waypoints[z.waypointIndex];
    const dx = wp.x - z.x;
    const dy = wp.y - z.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 8) {
      z.waypointIndex = (z.waypointIndex + 1) % z.waypoints.length;
      z.waitTimer = z.archetype === 'runner' ? 0.3 : 0.75;
      z.vx = 0;
      z.vy = 0;
      return;
    }

    const ux = dx / dist;
    const uy = dy / dist;
    z.vx = ux * z.patrolSpeed;
    z.vy = uy * z.patrolSpeed;

    const next = resolveCircleObstacles(
      z.x + z.vx * dt,
      z.y + z.vy * dt,
      z.radius,
      this.stage.width,
      this.stage.height,
      this.stage.obstacles
    );
    const moved = Math.hypot(next.x - z.x, next.y - z.y);
    z.x = next.x;
    z.y = next.y;
    z.walkCycle += moved / 42;

    const moveAng = Math.atan2(uy, ux);
    z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, moveAng) * Math.min(1, dt * 8));
  }

  private stepZombieChase(z: ZombieEntity, dt: number): void {
    const p = this.player;
    const target = z.lastKnownPlayerPos ?? { x: p.x, y: p.y };
    const distToPlayer = Math.hypot(p.x - z.x, p.y - z.y);

    // Attack windup telegraph when close to player
    if (distToPlayer <= z.radius + p.radius + 14 && hasLineOfSight(z.x, z.y, p.x, p.y, this.visionSegments)) {
      z.vx = 0;
      z.vy = 0;
      const toPlayer = Math.atan2(p.y - z.y, p.x - z.x);
      z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, toPlayer) * Math.min(1, dt * 14));

      if (z.attackCooldown <= 0) {
        z.attackWindup += dt;
        if (z.attackWindup >= 0.28) {
          z.attackWindup = 0;
          z.attackCooldown = 0.95;
          if (distToPlayer <= z.radius + p.radius + 22) {
            this.damagePlayer(z);
          }
        }
      }
      return;
    }

    z.attackWindup = Math.max(0, z.attackWindup - dt * 3);

    // Move directly if clear line of sight, else steer via A* around crates/walls
    let steerTarget = target;
    if (!hasLineOfSight(z.x, z.y, target.x, target.y, this.visionSegments)) {
      const path = findPath(this.navGrid, { x: z.x, y: z.y }, target, this.stage.obstacles, z.radius);
      if (path.length > 0) steerTarget = path[0];
    }

    const dx = steerTarget.x - z.x;
    const dy = steerTarget.y - z.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) {
      z.vx = 0;
      z.vy = 0;
      return;
    }

    const ux = dx / dist;
    const uy = dy / dist;
    z.vx = ux * z.chaseSpeed;
    z.vy = uy * z.chaseSpeed;

    const next = resolveCircleObstacles(
      z.x + z.vx * dt,
      z.y + z.vy * dt,
      z.radius,
      this.stage.width,
      this.stage.height,
      this.stage.obstacles
    );
    const moved = Math.hypot(next.x - z.x, next.y - z.y);
    z.x = next.x;
    z.y = next.y;
    z.walkCycle += moved / 36;

    const moveAng = Math.atan2(uy, ux);
    z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, moveAng) * Math.min(1, dt * 12));
  }

  private stepZombieSearch(z: ZombieEntity, dt: number): void {
    z.searchTimer -= dt;
    if (z.lastKnownPlayerPos) {
      const dx = z.lastKnownPlayerPos.x - z.x;
      const dy = z.lastKnownPlayerPos.y - z.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 18) {
        const ux = dx / dist;
        const uy = dy / dist;
        z.vx = ux * z.patrolSpeed * 1.15;
        z.vy = uy * z.patrolSpeed * 1.15;
        const next = resolveCircleObstacles(
          z.x + z.vx * dt,
          z.y + z.vy * dt,
          z.radius,
          this.stage.width,
          this.stage.height,
          this.stage.obstacles
        );
        z.x = next.x;
        z.y = next.y;
        z.walkCycle += Math.hypot(z.vx * dt, z.vy * dt) / 42;
        z.angle = normalizeAngle(z.angle + shortestAngleDelta(z.angle, Math.atan2(uy, ux)) * Math.min(1, dt * 7));
      } else {
        z.vx = 0;
        z.vy = 0;
        // Look around inquisitively before giving up
        z.angle = normalizeAngle(z.angle + Math.sin(this.simTime * 3.5 + z.id) * dt * 2.1);
      }
    }

    if (z.searchTimer <= 0) {
      z.state = 'patrol';
      z.lastKnownPlayerPos = null;
      z.alertProgress = 0;
      this.emitHud(false);
    }
  }

  private damagePlayer(attacker: ZombieEntity): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.pendingEndPhase) return;

    p.hp = Math.max(0, p.hp - 1);
    this.damageTaken += 1;
    p.invulnTimer = 1.15;
    p.hitFlash = 0.22;
    this.trauma = Math.min(1, this.trauma + 0.72);
    this.hitstopTimer = 0.05;
    this.audio.playPlayerHit();

    // Knockback away from zombie so player has a fair chance to duck behind cover
    const dx = p.x - attacker.x;
    const dy = p.y - attacker.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const pushed = resolveCircleObstacles(
      p.x + (dx / dist) * 28,
      p.y + (dy / dist) * 28,
      p.radius,
      this.stage.width,
      this.stage.height,
      this.stage.obstacles
    );
    p.x = pushed.x;
    p.y = pushed.y;

    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      this.spawnParticle('blood', p.x, p.y, Math.cos(a) * spd, Math.sin(a) * spd, 3.5 + Math.random() * 3, 0.35, '#ef4444', true);
    }

    this.syncBodyDataset();
    this.emitHud(true);

    if (p.hp <= 0) {
      this.pendingEndPhase = 'gameover';
      this.endDelayTimer = 0.45;
    }
  }

  private updateGems(dt: number): void {
    const p = this.player;
    for (let i = 0; i < this.gems.length; i++) {
      const g = this.gems[i];
      if (g.collected) continue;
      g.age += dt;

      // Scatter bounce physics
      if (g.z > 0 || g.vz > 0) {
        g.vz -= 460 * dt;
        g.z += g.vz * dt;
        if (g.z <= 0) {
          g.z = 0;
          g.vz = Math.abs(g.vz) > 40 ? -g.vz * 0.38 : 0;
        }
      }

      g.vx *= Math.max(0, 1 - dt * 4.5);
      g.vy *= Math.max(0, 1 - dt * 4.5);

      // Magnetize smoothly to player after initial scatter burst
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const dist = Math.hypot(dx, dy);

      if (g.age > 0.24 && (dist < 135 || g.magnetized)) {
        g.magnetized = true;
        const pull = 390 + (1 - Math.min(1, dist / 135)) * 220;
        g.vx = (dx / Math.max(1, dist)) * pull;
        g.vy = (dy / Math.max(1, dist)) * pull;
      }

      const next = g.magnetized
        ? { x: g.x + g.vx * dt, y: g.y + g.vy * dt }
        : resolveCircleObstacles(
            g.x + g.vx * dt,
            g.y + g.vy * dt,
            8,
            this.stage.width,
            this.stage.height,
            this.stage.obstacles
          );
      g.x = next.x;
      g.y = next.y;

      if (dist <= p.radius + 14 && g.age > 0.14) {
        g.collected = true;
        this.gemsThisRun += g.value;
        this.gemCombo += 1;
        this.gemComboTimer = 0.85;
        this.audio.playGemPickup(this.gemCombo);
        this.spawnParticle('spark', g.x, g.y, (Math.random() - 0.5) * 60, -40 - Math.random() * 50, 4, 0.28, '#ff7a8f', false);
        this.syncBodyDataset();
        this.emitHud(true);
      }
    }
  }

  private updateAmmoDrops(dt: number): void {
    const p = this.player;
    for (let i = 0; i < this.ammoDrops.length; i++) {
      const d = this.ammoDrops[i];
      if (d.collected) continue;
      d.age += dt;
      d.vx *= Math.max(0, 1 - dt * 5);
      d.vy *= Math.max(0, 1 - dt * 5);

      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.hypot(dx, dy);
      if (d.age > 0.25 && dist < 110) {
        d.vx = (dx / Math.max(1, dist)) * 310;
        d.vy = (dy / Math.max(1, dist)) * 310;
      }

      const next = resolveCircleObstacles(
        d.x + d.vx * dt,
        d.y + d.vy * dt,
        10,
        this.stage.width,
        this.stage.height,
        this.stage.obstacles
      );
      d.x = next.x;
      d.y = next.y;

      if (dist <= p.radius + 18 && d.age > 0.15) {
        d.collected = true;
        this.audio.playPickupAmmo();
        if (d.kind === 'medkit') {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          this.callouts.push({
            x: p.x,
            y: p.y - 30,
            primaryText: '+1 HP',
            subText: 'MEDKIT',
            color: '#4ade80',
            life: 1.0,
            maxLife: 1.0,
          });
        } else {
          p.weapons.shotgun.reserve = Math.min(WEAPONS.shotgun.maxReserve, p.weapons.shotgun.reserve + 8);
          p.weapons.rifle.reserve = Math.min(WEAPONS.rifle.maxReserve, p.weapons.rifle.reserve + 30);
          this.callouts.push({
            x: p.x,
            y: p.y - 30,
            primaryText: '+AMMO',
            subText: 'SHOTGUN & RIFLE',
            color: '#facc15',
            life: 1.0,
            maxLife: 1.0,
          });
        }
        this.emitHud(true);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.max(0, 1 - dt * 5.2);
      pt.vy *= Math.max(0, 1 - dt * 5.2);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) {
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 28 * dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
      }
    }
  }

  private spawnParticle(
    kind: Particle['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    outline: boolean,
    angle = 0
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.alpha = 1;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.outline = outline;
    p.angle = angle;
  }

  private spawnRing(x: number, y: number, color: string, size: number): void {
    this.spawnParticle('ring', x, y, 0, 0, size, 0.28, color, false);
  }

  private detectDistrictName(x: number, y: number): string {
    for (let i = 0; i < this.stage.districts.length; i++) {
      const d = this.stage.districts[i];
      if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) {
        return d.name;
      }
    }
    return 'AGEGE, LAGOS';
  }

  private updateCamera(dt: number): void {
    const halfViewW = (this.viewportW * 0.5) / this.zoom;
    const halfViewH = (this.viewportH * 0.5) / this.zoom;

    // On title screen, showcase Pen Cinema Roundabout with gentle scenic pan
    const focusX = this.phase === 'title' ? 430 + Math.sin(this.simTime * 0.35) * 90 : this.player.x;
    const focusY = this.phase === 'title' ? 1480 + Math.cos(this.simTime * 0.28) * 60 : this.player.y;

    let targetX = this.stage.width * 0.5;
    if (this.stage.width > halfViewW * 2) {
      targetX = Math.max(halfViewW, Math.min(this.stage.width - halfViewW, focusX));
    }

    let targetY = this.stage.height * 0.5;
    if (this.stage.height > halfViewH * 2) {
      targetY = Math.max(halfViewH, Math.min(this.stage.height - halfViewH, focusY));
    }

    const alpha = dt >= 0.99 ? 1 : Math.min(1, dt * 8.5);
    this.cameraX += (targetX - this.cameraX) * alpha;
    this.cameraY += (targetY - this.cameraY) * alpha;
  }

  private finalizeRunPhase(outcome: 'gameover' | 'stage_clear'): void {
    this.pendingEndPhase = null;
    this.phase = outcome;
    this.keys.clear();
    this.joystickVec = { x: 0, y: 0 };

    // Auto-collect any remaining dropped gems on stage clear
    if (outcome === 'stage_clear') {
      for (const g of this.gems) {
        if (!g.collected) {
          g.collected = true;
          this.gemsThisRun += g.value;
        }
      }
      this.progress.totalGemsBank += this.gemsThisRun;
      this.progress.bestXp = Math.max(this.progress.bestXp, this.xpThisRun);
      if (this.stageIndex + 1 > this.progress.highestUnlockedStage && this.stageIndex + 1 < STAGES.length) {
        this.progress.highestUnlockedStage = this.stageIndex + 1;
      }
      saveProgress(this.progress);
      this.audio.playStageClear();
    } else {
      this.progress.bestXp = Math.max(this.progress.bestXp, this.xpThisRun);
      saveProgress(this.progress);
      this.audio.playGameOver();
    }

    this.syncBodyDataset();
    this.emitHud(true);
  }

  private renderFrame(): void {
    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

    this.renderer.render(this.ctx, this.viewportW, this.viewportH, {
      stage: this.stage,
      player: this.player,
      zombies: this.zombies,
      bullets: this.bullets,
      ammoDrops: this.ammoDrops,
      gems: this.gems,
      particles: this.particles,
      slashes: this.slashes,
      callouts: this.callouts,
      bloodDecals: this.bloodDecals,
      time: this.simTime,
      shakeX,
      shakeY,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      zoom: this.zoom,
      showMinimap: this.phase === 'playing',
    });
  }

  private syncBodyDataset(): void {
    if (typeof document === 'undefined') return;
    const bodyState = this.phase === 'stage_clear' ? 'gameover' : this.phase;
    document.body.dataset.state = bodyState;
    document.body.dataset.phase = this.phase;
    document.body.dataset.stage = String(this.stage.id);
    document.body.dataset.district = this.currentDistrictName;
    document.body.dataset.weapon = this.player.weaponId;
    document.body.dataset.zombiesTotal = String(this.zombies.length);
    const kills = this.zombies.filter((z) => z.state === 'dead' || z.state === 'dying').length;
    document.body.dataset.kills = String(kills);
    document.body.dataset.gems = String(this.gemsThisRun);
  }

  private emitHud(force: boolean): void {
    const zombiesKilled = this.zombies.filter((z) => z.state === 'dead' || z.state === 'dying').length;
    const alertedCount = this.zombies.filter((z) => z.state === 'alert' || z.state === 'chase').length;
    const stealthEnergyInt = Math.round(this.player.stealthEnergy);
    const dashReady = this.player.dashCooldown <= 0;
    const spec = WEAPONS[this.player.weaponId];
    const slot = this.player.weapons[this.player.weaponId];
    const isReloading = this.player.reloadTimer > 0;
    const reloadProgress =
      isReloading && this.player.reloadDuration > 0
        ? Math.round((1 - this.player.reloadTimer / this.player.reloadDuration) * 20) / 20
        : 0;
    const shotgunAmmo = this.player.weapons.shotgun.mag + this.player.weapons.shotgun.reserve;
    const rifleAmmo = this.player.weapons.rifle.mag + this.player.weapons.rifle.reserve;

    const key = [
      this.phase,
      this.stageIndex,
      this.currentDistrictName,
      this.clearedDistricts.size,
      zombiesKilled,
      this.gemsThisRun,
      this.xpThisRun,
      this.player.hp,
      this.player.stealthActive ? 1 : 0,
      Math.floor(stealthEnergyInt / 5),
      dashReady ? 1 : 0,
      this.joystickEnabled ? 1 : 0,
      this.audio.isMuted() ? 1 : 0,
      alertedCount,
      this.player.weaponId,
      slot.mag,
      slot.reserve,
      isReloading ? reloadProgress : 0,
      shotgunAmmo,
      rifleAmmo,
    ].join('|');

    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.onHudChange({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageNumber: this.stage.id,
      stageCode: this.stage.code,
      stageName: this.stage.name,
      currentDistrict: this.currentDistrictName,
      districtsCleared: this.clearedDistricts.size,
      districtsTotal: this.stage.districts.length,
      totalStages: STAGES.length,
      highestUnlockedStage: this.progress.highestUnlockedStage,
      zombiesKilled,
      zombiesTotal: this.zombies.length,
      gems: this.gemsThisRun,
      totalGemsBank: this.progress.totalGemsBank,
      xp: this.xpThisRun,
      bestXp: Math.max(this.progress.bestXp, this.xpThisRun),
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stealthActive: this.player.stealthActive,
      stealthEnergy: stealthEnergyInt,
      dashReady,
      joystickEnabled: this.joystickEnabled,
      muted: this.audio.isMuted(),
      clearTimeSeconds: Math.round(this.stageElapsed),
      silentKills: this.silentKills,
      gunKills: this.gunKills,
      damageTaken: this.damageTaken,
      alertedCount,
      weaponId: this.player.weaponId,
      weaponName: spec.name,
      ammoMag: slot.mag,
      ammoMagMax: spec.magSize,
      ammoReserve: slot.reserve,
      ammoInfinite: spec.infiniteReserve,
      isReloading,
      reloadProgress,
      shotgunAmmo,
      rifleAmmo,
    });
  }
}
