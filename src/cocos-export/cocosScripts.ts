export interface CocosDeliverableFile {
  filename: string;
  summary: string;
  content: string;
}

export const COCOS_DELIVERABLES: CocosDeliverableFile[] = [
  {
    filename: 'SCENE_SETUP.md',
    summary: 'Cocos Creator 3.x Scene Hierarchy, Prefabs & Layer Setup',
    content: `# Infected Zone — Cocos Creator 3.x Setup Guide

## 1. Project Settings
- Design Resolution: 720 x 1280 (Portrait Mobile, Fit Width + Fit Height)
- Physics System: Builtin 2D or Box2D (optional; A* and vision cones read Rect bounds directly from ObstaclesLayer children!)

## 2. Scene Hierarchy
Canvas (Canvas + UITransform 720x1280)
├── Camera (2D Ortho Camera)
├── GameWorld (Node — attach GameManager.ts)
│   ├── FloorLayer (Node + Graphics — procedural cracked concrete & toxic puddles)
│   ├── VisionConesLayer (Node — zombie vision cone Graphics children live here)
│   ├── PathTrailGraphics (Node + Graphics — dashed yellow/white A* path)
│   ├── ObstaclesLayer (Node — tag/place all Wall & Crate nodes here!)
│   │   ├── BrickWall_01 (UITransform + Graphics — 2.5D top cap + brick front face)
│   │   ├── CorrugatedFence_01 (UITransform + Graphics)
│   │   ├── WoodenCrate_01 (UITransform + Graphics)
│   │   └── AbandonedCar_01 (UITransform + Graphics)
│   ├── EntitiesLayer (Node)
│   │   ├── Player (Prefab — PlayerController.ts + Graphics + UITransform)
│   │   ├── Zombie_01..06 (Prefab — ZombieAI.ts + Graphics + AlertLabel)
│   │   └── GemsContainer (Node — spawned GemCollectible prefabs)
│   └── EffectsLayer (Node — Blood ParticleSystem2D + Floating XP Labels)
└── UILayer (Node + Widget full-stretch)
    ├── TopLeft_PauseBtn (Button + Widget Top=24 Left=24)
    ├── TopCenter_StageHeader (Widget Top=16 HCenter=0)
    │   ├── StageLabel (Label: "STAGE 1: INFECTED ZONE")
    │   └── ZombieCountLabel (Label: "ZOMBIES: 0/6")
    ├── TopRight_GemCounter (Widget Top=24 Right=24)
    │   └── GemCountLabel (Label: "0")
    └── BottomControls (Widget Bottom=28 HCenter=0)
        ├── JoystickToggle (Optional Virtual Joystick)
        └── StealthButton (Toggle stealth crouch)

## 3. Prefab Wiring
1. **Player Prefab**: Attach \`PlayerController.ts\`, link \`pathfinder\`, \`trailGraphics\`, and \`gameManager\`.
2. **Zombie Prefab**: Attach \`ZombieAI.ts\`, assign \`waypointNodes\` (empty child Nodes placed around rooms), link \`visionGraphics\` on \`VisionConesLayer\`, and set \`archetype\` (0=Shambler, 1=Runner, 2=Sweeper, 3=Brute).
3. **GemCollectible Prefab**: Attach \`GemCollectible.ts\` + \`Graphics\` (draws faceted ruby hexagon procedurally). Assign to \`GameManager.gemPrefab\`.
4. Drop all scripts into \`assets/scripts/\` and press Play!`,
  },
  {
    filename: 'GameManager.ts',
    summary: 'Stage state machine, zombie counter, win/lose flow, gem counter, and camera shake',
    content: `import {
  _decorator,
  Component,
  Node,
  Label,
  Prefab,
  instantiate,
  Vec3,
  director,
  Color,
  UITransform,
} from 'cc';
import { Pathfinder } from './Pathfinder';
import { GemCollectible } from './GemCollectible';

const { ccclass, property } = _decorator;

export enum GameState {
  PLAYING = 0,
  PAUSED = 1,
  VICTORY = 2,
  GAME_OVER = 3,
}

@ccclass('GameManager')
export class GameManager extends Component {
  @property(Node) obstaclesLayer!: Node;
  @property(Node) entitiesLayer!: Node;
  @property(Node) gemsContainer!: Node;
  @property(Node) effectsLayer!: Node;
  @property(Node) playerNode!: Node;
  @property(Prefab) gemPrefab!: Prefab;

  @property(Label) stageLabel!: Label;
  @property(Label) zombieCounterLabel!: Label;
  @property(Label) gemCounterLabel!: Label;
  @property(Node) pauseOverlay!: Node;
  @property(Node) victoryOverlay!: Node;
  @property(Node) gameOverOverlay!: Node;

  @property stageNumber = 1;
  @property stageName = 'INFECTED ZONE';

  public state: GameState = GameState.PLAYING;
  public pathfinder!: Pathfinder;
  public gemsCollected = 0;
  public zombiesKilled = 0;
  public zombiesTotal = 0;

  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private cameraBasePos = new Vec3();

  onLoad() {
    this.pathfinder = this.getComponent(Pathfinder) || this.addComponent(Pathfinder);
    this.pathfinder.rebuildFromObstaclesLayer(this.obstaclesLayer, 30, 16);
  }

  start() {
    this.zombiesTotal = this.entitiesLayer.children.filter((n) =>
      n.name.startsWith('Zombie')
    ).length;
    this.refreshHud();
    if (this.pauseOverlay) this.pauseOverlay.active = false;
    if (this.victoryOverlay) this.victoryOverlay.active = false;
    if (this.gameOverOverlay) this.gameOverOverlay.active = false;
  }

  update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      const mag = this.shakeTrauma * this.shakeTrauma * 12;
      this.node.setPosition(
        this.cameraBasePos.x + (Math.random() - 0.5) * mag,
        this.cameraBasePos.y + (Math.random() - 0.5) * mag,
        this.cameraBasePos.z
      );
    } else {
      this.node.setPosition(this.cameraBasePos);
    }
  }

  public isSimulationFrozen(): boolean {
    return this.state !== GameState.PLAYING || this.hitstopTimer > 0;
  }

  public onSilentKill(worldPos: Vec3, xpReward = 100, gemCount = 3) {
    this.zombiesKilled += 1;
    this.hitstopTimer = 0.055;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);

    this.spawnFloatingXp(worldPos, \`+\${xpReward} XP\\nSILENT KILL\`);
    this.spawnGemBurst(worldPos, gemCount);
    this.refreshHud();

    if (this.zombiesKilled >= this.zombiesTotal) {
      this.scheduleOnce(() => this.triggerVictory(), 0.75);
    }
  }

  public onGemCollected(value = 1) {
    this.gemsCollected += value;
    this.refreshHud();
  }

  public triggerGameOver() {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.GAME_OVER;
    if (this.gameOverOverlay) this.gameOverOverlay.active = true;
  }

  public triggerVictory() {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.VICTORY;
    if (this.victoryOverlay) this.victoryOverlay.active = true;
  }

  public togglePause() {
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
      if (this.pauseOverlay) this.pauseOverlay.active = true;
    } else if (this.state === GameState.PAUSED) {
      this.state = GameState.PLAYING;
      if (this.pauseOverlay) this.pauseOverlay.active = false;
    }
  }

  public restartStage() {
    director.loadScene(director.getScene()!.name);
  }

  private spawnGemBurst(origin: Vec3, count: number) {
    if (!this.gemPrefab || !this.gemsContainer) return;
    for (let i = 0; i < count; i++) {
      const gemNode = instantiate(this.gemPrefab);
      gemNode.setParent(this.gemsContainer);
      gemNode.setPosition(origin);
      const gem = gemNode.getComponent(GemCollectible);
      if (gem) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        gem.initScatter(angle, 95 + Math.random() * 55, this.playerNode, this);
      }
    }
  }

  private spawnFloatingXp(origin: Vec3, text: string) {
    if (!this.effectsLayer) return;
    const node = new Node('FloatingXP');
    node.setParent(this.effectsLayer);
    node.setPosition(origin.x, origin.y + 34, 0);
    const ui = node.addComponent(UITransform);
    ui.setContentSize(180, 60);
    const lbl = node.addComponent(Label);
    lbl.string = text;
    lbl.fontSize = 20;
    lbl.lineHeight = 24;
    lbl.isBold = true;
    lbl.color = new Color(255, 212, 71, 255);
    lbl.enableOutline = true;
    lbl.outlineColor = new Color(16, 18, 16, 255);
    lbl.outlineWidth = 3;

    let elapsed = 0;
    const step = (dt: number) => {
      elapsed += dt;
      node.setPosition(node.position.x, node.position.y + 32 * dt, 0);
      if (elapsed >= 1.1) {
        this.unschedule(step);
        node.destroy();
      }
    };
    this.schedule(step, 0);
  }

  private refreshHud() {
    if (this.stageLabel) {
      this.stageLabel.string = \`STAGE \${this.stageNumber}: \${this.stageName}\`;
    }
    if (this.zombieCounterLabel) {
      this.zombieCounterLabel.string = \`ZOMBIES: \${this.zombiesKilled}/\${this.zombiesTotal}\`;
    }
    if (this.gemCounterLabel) {
      this.gemCounterLabel.string = \`\${this.gemsCollected}\`;
    }
  }
}`,
  },
  {
    filename: 'Pathfinder.ts',
    summary: 'Grid-based A* pathfinding built automatically from ObstaclesLayer nodes + LOS string-pulling',
    content: `import { _decorator, Component, Node, Rect, UITransform, Vec2 } from 'cc';

const { ccclass } = _decorator;

export interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

@ccclass('Pathfinder')
export class Pathfinder extends Component {
  public cellSize = 30;
  public cols = 24;
  public rows = 42;
  public originX = -360;
  public originY = -640;
  public obstacleRects: Rect[] = [];
  public visionSegments: Segment2D[] = [];
  private blocked: Uint8Array = new Uint8Array(0);

  public rebuildFromObstaclesLayer(obstaclesLayer: Node, cellSize = 30, agentRadius = 16) {
    this.cellSize = cellSize;
    this.obstacleRects = [];
    this.visionSegments = [];

    const parentUi = this.node.getComponent(UITransform);
    const width = parentUi ? parentUi.width : 720;
    const height = parentUi ? parentUi.height : 1280;
    this.originX = -width * 0.5;
    this.originY = -height * 0.5;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);

    for (const child of obstaclesLayer.children) {
      const ui = child.getComponent(UITransform);
      if (!ui) continue;
      const x = child.position.x - ui.width * ui.anchorX;
      const y = child.position.y - ui.height * ui.anchorY;
      const rect = new Rect(x, y, ui.width, ui.height);
      this.obstacleRects.push(rect);
      this.visionSegments.push(
        { x1: x, y1: y, x2: x + rect.width, y2: y },
        { x1: x + rect.width, y1: y, x2: x + rect.width, y2: y + rect.height },
        { x1: x + rect.width, y1: y + rect.height, x2: x, y2: y + rect.height },
        { x1: x, y1: y + rect.height, x2: x, y2: y }
      );
    }

    const pad = agentRadius * 0.85;
    for (let r = 0; r < this.rows; r++) {
      const wy = this.originY + (r + 0.5) * cellSize;
      for (let c = 0; c < this.cols; c++) {
        const wx = this.originX + (c + 0.5) * cellSize;
        for (const o of this.obstacleRects) {
          if (
            wx >= o.x - pad &&
            wx <= o.x + o.width + pad &&
            wy >= o.y - pad &&
            wy <= o.y + o.height + pad
          ) {
            this.blocked[r * this.cols + c] = 1;
            break;
          }
        }
      }
    }
  }

  public findPath(start: Vec2, goal: Vec2): Vec2[] {
    const sc = this.worldToCell(start);
    const gc = this.worldToCell(goal);
    if (!this.isWalkable(gc.c, gc.r)) return [];

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);

    const sIdx = sc.r * this.cols + sc.c;
    const gIdx = gc.r * this.cols + gc.c;
    gScore[sIdx] = 0;
    fScore[sIdx] = Math.hypot(gc.c - sc.c, gc.r - sc.r);

    const open: number[] = [sIdx];
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ];

    while (open.length > 0) {
      let bestI = 0;
      for (let i = 1; i < open.length; i++) {
        if (fScore[open[i]] < fScore[open[bestI]]) bestI = i;
      }
      const cur = open[bestI];
      open[bestI] = open[open.length - 1];
      open.pop();

      if (cur === gIdx) {
        const path: Vec2[] = [];
        let trace = cur;
        while (trace !== -1 && trace !== sIdx) {
          const c = trace % this.cols;
          const r = (trace - c) / this.cols;
          path.push(this.cellToWorld(c, r));
          trace = cameFrom[trace];
        }
        path.reverse();
        if (path.length > 0) path[path.length - 1] = goal.clone();
        return path;
      }

      closed[cur] = 1;
      const cc = cur % this.cols;
      const cr = (cur - cc) / this.cols;

      for (const [dc, dr, cost] of dirs) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (!this.isWalkable(nc, nr)) continue;
        if (dc !== 0 && dr !== 0 && (!this.isWalkable(cc + dc, cr) || !this.isWalkable(cc, cr + dr))) {
          continue;
        }
        const nIdx = nr * this.cols + nc;
        if (closed[nIdx]) continue;
        const nextG = gScore[cur] + cost;
        if (nextG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = nextG;
          fScore[nIdx] = nextG + Math.hypot(gc.c - nc, gc.r - nr);
          if (!open.includes(nIdx)) open.push(nIdx);
        }
      }
    }
    return [];
  }

  public hasLineOfSight(a: Vec2, b: Vec2): boolean {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-4) return true;
    const ux = dx / dist;
    const uy = dy / dist;
    for (const s of this.visionSegments) {
      const hit = this.intersectRay(a.x, a.y, ux, uy, dist - 2, s);
      if (hit !== null && hit > 1) return false;
    }
    return true;
  }

  public intersectRay(ox: number, oy: number, dx: number, dy: number, maxDist: number, s: Segment2D): number | null {
    const sx = s.x2 - s.x1;
    const sy = s.y2 - s.y1;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-6) return null;
    const qpx = s.x1 - ox;
    const qpy = s.y1 - oy;
    const t = (qpx * sy - qpy * sx) / denom;
    if (t < 0 || t > maxDist) return null;
    const u = (qpx * dy - qpy * dx) / denom;
    return u >= 0 && u <= 1 ? t : null;
  }

  private worldToCell(p: Vec2) {
    return {
      c: Math.max(0, Math.min(this.cols - 1, Math.floor((p.x - this.originX) / this.cellSize))),
      r: Math.max(0, Math.min(this.rows - 1, Math.floor((p.y - this.originY) / this.cellSize))),
    };
  }

  private cellToWorld(c: number, r: number): Vec2 {
    return new Vec2(this.originX + (c + 0.5) * this.cellSize, this.originY + (r + 0.5) * this.cellSize);
  }

  private isWalkable(c: number, r: number): boolean {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return false;
    return this.blocked[r * this.cols + c] === 0;
  }
}`,
  },
  {
    filename: 'PlayerController.ts',
    summary: 'Tap-to-Move A* navigation, dashed Graphics path indicator, procedural olive survivor sprite, and silent takedown lunge',
    content: `import {
  _decorator,
  Component,
  Node,
  EventTouch,
  Graphics,
  Color,
  Vec2,
  Vec3,
  UITransform,
  input,
  Input,
} from 'cc';
import { GameManager } from './GameManager';
import { ZombieAI, ZombieState } from './ZombieAI';

const { ccclass, property } = _decorator;

@ccclass('PlayerController')
export class PlayerController extends Component {
  @property(GameManager) gameManager!: GameManager;
  @property(Node) touchSurface!: Node;
  @property(Graphics) trailGraphics!: Graphics;
  @property(Graphics) bodyGraphics!: Graphics;

  @property moveSpeed = 245;
  @property takedownRange = 60;

  private path: Vec2[] = [];
  private facingRad = Math.PI * 0.5;
  private lungeTimer = 0;
  private lungeStart = new Vec2();
  private lungeTarget = new Vec2();
  private lungeVictim: ZombieAI | null = null;
  public stealthActive = false;

  onEnable() {
    this.touchSurface?.on(Node.EventType.TOUCH_START, this.onArenaTouch, this);
    this.drawSurvivorPlaceholder();
  }

  onDisable() {
    this.touchSurface?.off(Node.EventType.TOUCH_START, this.onArenaTouch, this);
  }

  private onArenaTouch(event: EventTouch) {
    if (this.gameManager.isSimulationFrozen()) return;
    const uiPos = event.getUILocation();
    const uiTransform = this.touchSurface.getComponent(UITransform)!;
    const local = uiTransform.convertToNodeSpaceAR(new Vec3(uiPos.x, uiPos.y, 0));

    const start = new Vec2(this.node.position.x, this.node.position.y);
    const goal = new Vec2(local.x, local.y);
    const computed = this.gameManager.pathfinder.findPath(start, goal);
    if (computed.length > 0) {
      this.path = computed;
    }
  }

  update(dt: number) {
    if (this.gameManager.isSimulationFrozen()) return;

    // 1. Active silent-kill dash lunge
    if (this.lungeTimer > 0) {
      this.lungeTimer = Math.max(0, this.lungeTimer - dt);
      const t = 1 - this.lungeTimer / 0.1;
      const x = this.lungeStart.x + (this.lungeTarget.x - this.lungeStart.x) * t;
      const y = this.lungeStart.y + (this.lungeTarget.y - this.lungeStart.y) * t;
      this.node.setPosition(x, y, 0);
      if (this.lungeTimer === 0 && this.lungeVictim) {
        this.lungeVictim.executeSilentKill();
        this.lungeVictim = null;
      }
      return;
    }

    // 2. Follow A* waypoints smoothly
    if (this.path.length > 0) {
      const wp = this.path[0];
      const dx = wp.x - this.node.position.x;
      const dy = wp.y - this.node.position.y;
      const dist = Math.hypot(dx, dy);
      const speed = this.stealthActive ? this.moveSpeed * 0.68 : this.moveSpeed;

      if (dist <= 10) {
        this.path.shift();
      } else {
        const nx = dx / dist;
        const ny = dy / dist;
        this.node.setPosition(
          this.node.position.x + nx * speed * dt,
          this.node.position.y + ny * speed * dt,
          0
        );
        this.facingRad = Math.atan2(ny, nx);
        this.node.setRotationFromEuler(0, 0, (this.facingRad * 180) / Math.PI);
      }
    }

    this.renderDashedTrail();
    this.checkAutomaticSilentTakedown();
  }

  private checkAutomaticSilentTakedown() {
    const px = this.node.position.x;
    const py = this.node.position.y;
    for (const child of this.gameManager.entitiesLayer.children) {
      const zombie = child.getComponent(ZombieAI);
      if (!zombie || zombie.state === ZombieState.DEAD) continue;
      const dist = Math.hypot(child.position.x - px, child.position.y - py);
      if (dist <= this.takedownRange && zombie.state !== ZombieState.CHASE) {
        if (this.gameManager.pathfinder.hasLineOfSight(new Vec2(px, py), new Vec2(child.position.x, child.position.y))) {
          this.lungeStart.set(px, py);
          this.lungeTarget.set(child.position.x, child.position.y);
          this.lungeVictim = zombie;
          this.lungeTimer = 0.1;
          this.path = [];
          this.facingRad = Math.atan2(child.position.y - py, child.position.x - px);
          this.node.setRotationFromEuler(0, 0, (this.facingRad * 180) / Math.PI);
          break;
        }
      }
    }
  }

  private renderDashedTrail() {
    if (!this.trailGraphics) return;
    this.trailGraphics.clear();
    if (this.path.length === 0) return;

    this.trailGraphics.strokeColor = new Color(240, 236, 178, 240);
    this.trailGraphics.lineWidth = 4.5;

    let prev = new Vec2(this.node.position.x, this.node.position.y);
    for (const pt of this.path) {
      const segLen = Vec2.distance(prev, pt);
      const dash = 12;
      const gap = 10;
      for (let d = 0; d < segLen; d += dash + gap) {
        const t1 = d / segLen;
        const t2 = Math.min(1, (d + dash) / segLen);
        this.trailGraphics.moveTo(prev.x + (pt.x - prev.x) * t1, prev.y + (pt.y - prev.y) * t1);
        this.trailGraphics.lineTo(prev.x + (pt.x - prev.x) * t2, prev.y + (pt.y - prev.y) * t2);
      }
      prev = pt;
    }
    this.trailGraphics.stroke();
  }

  private drawSurvivorPlaceholder() {
    const g = this.bodyGraphics || this.getComponent(Graphics);
    if (!g) return;
    g.clear();
    // Backpack
    g.fillColor = new Color(123, 104, 68, 255);
    g.strokeColor = new Color(20, 22, 20, 255);
    g.lineWidth = 2.5;
    g.roundRect(-18, -11, 11, 22, 4);
    g.fill();
    g.stroke();
    // Olive tactical torso
    g.fillColor = new Color(109, 122, 80, 255);
    g.ellipse(0, 0, 10, 14);
    g.fill();
    g.stroke();
    // Combat knife
    g.fillColor = new Color(230, 236, 236, 255);
    g.moveTo(12, 8);
    g.lineTo(30, 10);
    g.lineTo(26, 14);
    g.lineTo(12, 13);
    g.close();
    g.fill();
    g.stroke();
    // Head + olive cap
    g.fillColor = new Color(71, 80, 56, 255);
    g.circle(2, 0, 8.5);
    g.fill();
    g.stroke();
  }
}`,
  },
  {
    filename: 'ZombieAI.ts',
    summary: 'Zombie FSM (Patrol / Alert / Chase / Dead), raycasted vision cone via Graphics, and takedown handler',
    content: `import {
  _decorator,
  Component,
  Node,
  Graphics,
  Color,
  Vec2,
  Vec3,
  ParticleSystem2D,
} from 'cc';
import { GameManager } from './GameManager';

const { ccclass, property } = _decorator;

export enum ZombieState {
  PATROL = 0,
  ALERT = 1,
  CHASE = 2,
  DEAD = 3,
}

@ccclass('ZombieAI')
export class ZombieAI extends Component {
  @property(GameManager) gameManager!: GameManager;
  @property(Graphics) visionGraphics!: Graphics;
  @property(Graphics) bodyGraphics!: Graphics;
  @property([Node]) waypointNodes: Node[] = [];
  @property(ParticleSystem2D) bloodParticles!: ParticleSystem2D;

  @property patrolSpeed = 65;
  @property chaseSpeed = 165;
  @property visionRange = 210;
  @property visionHalfAngleDeg = 28;
  @property gemDropCount = 3;

  public state: ZombieState = ZombieState.PATROL;
  private waypointIndex = 0;
  private facingRad = 0;
  private alertTimer = 0;

  start() {
    this.drawZombiePlaceholder();
  }

  update(dt: number) {
    if (this.gameManager.isSimulationFrozen() || this.state === ZombieState.DEAD) return;

    const playerPos = this.gameManager.playerNode.position;
    const seesPlayer = this.checkPlayerInVisionCone(playerPos);

    if (seesPlayer) {
      if (this.state === ZombieState.PATROL) {
        this.state = ZombieState.ALERT;
      }
      this.alertTimer += dt;
      this.facingRad = Math.atan2(playerPos.y - this.node.position.y, playerPos.x - this.node.position.x);
      if (this.alertTimer >= 0.35) {
        this.state = ZombieState.CHASE;
      }
    } else if (this.state === ZombieState.ALERT) {
      this.alertTimer = Math.max(0, this.alertTimer - dt * 1.5);
      if (this.alertTimer <= 0) this.state = ZombieState.PATROL;
    }

    if (this.state === ZombieState.PATROL) {
      this.stepPatrol(dt);
    } else if (this.state === ZombieState.CHASE) {
      this.stepChase(dt, playerPos);
    }

    this.node.setRotationFromEuler(0, 0, (this.facingRad * 180) / Math.PI);
    this.drawRaycastedVisionCone();
  }

  public executeSilentKill() {
    if (this.state === ZombieState.DEAD) return;
    this.state = ZombieState.DEAD;
    this.visionGraphics?.clear();
    if (this.bloodParticles) {
      this.bloodParticles.resetSystem();
    }
    this.gameManager.onSilentKill(this.node.position.clone(), 100, this.gemDropCount);
    this.node.active = false;
  }

  private stepPatrol(dt: number) {
    if (this.waypointNodes.length === 0) return;
    const wp = this.waypointNodes[this.waypointIndex].position;
    const dx = wp.x - this.node.position.x;
    const dy = wp.y - this.node.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 10) {
      this.waypointIndex = (this.waypointIndex + 1) % this.waypointNodes.length;
      return;
    }
    this.node.setPosition(
      this.node.position.x + (dx / dist) * this.patrolSpeed * dt,
      this.node.position.y + (dy / dist) * this.patrolSpeed * dt,
      0
    );
    this.facingRad = Math.atan2(dy, dx);
  }

  private stepChase(dt: number, playerPos: Vec3) {
    const dx = playerPos.x - this.node.position.x;
    const dy = playerPos.y - this.node.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 30) {
      this.gameManager.triggerGameOver();
      return;
    }
    this.node.setPosition(
      this.node.position.x + (dx / dist) * this.chaseSpeed * dt,
      this.node.position.y + (dy / dist) * this.chaseSpeed * dt,
      0
    );
    this.facingRad = Math.atan2(dy, dx);
  }

  private checkPlayerInVisionCone(playerPos: Vec3): boolean {
    const dx = playerPos.x - this.node.position.x;
    const dy = playerPos.y - this.node.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.visionRange) return false;
    const halfRad = (this.visionHalfAngleDeg * Math.PI) / 180;
    let delta = Math.atan2(dy, dx) - this.facingRad;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) > halfRad) return false;
    return this.gameManager.pathfinder.hasLineOfSight(
      new Vec2(this.node.position.x, this.node.position.y),
      new Vec2(playerPos.x, playerPos.y)
    );
  }

  private drawRaycastedVisionCone() {
    if (!this.visionGraphics) return;
    const g = this.visionGraphics;
    g.clear();

    const ox = this.node.position.x;
    const oy = this.node.position.y;
    const halfRad = (this.visionHalfAngleDeg * Math.PI) / 180;
    const rays = 26;
    const segments = this.gameManager.pathfinder.visionSegments;

    g.fillColor =
      this.state === ZombieState.ALERT || this.state === ZombieState.CHASE
        ? new Color(239, 68, 68, 128)
        : new Color(218, 236, 124, 96);

    g.moveTo(ox, oy);
    for (let i = 0; i <= rays; i++) {
      const ang = this.facingRad - halfRad + (2 * halfRad * i) / rays;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let best = this.visionRange;
      for (const s of segments) {
        const hit = this.gameManager.pathfinder.intersectRay(ox, oy, dx, dy, best, s);
        if (hit !== null && hit < best) best = hit;
      }
      g.lineTo(ox + dx * best, oy + dy * best);
    }
    g.close();
    g.fill();
  }

  private drawZombiePlaceholder() {
    const g = this.bodyGraphics || this.getComponent(Graphics);
    if (!g) return;
    g.clear();
    g.strokeColor = new Color(20, 22, 20, 255);
    g.lineWidth = 2.5;
    // Outstretched pale green arms
    g.fillColor = new Color(159, 178, 148, 255);
    g.roundRect(4, -14, 16, 6, 3);
    g.roundRect(4, 8, 16, 6, 3);
    g.fill();
    g.stroke();
    // Tattered gray-white shirt
    g.fillColor = new Color(205, 211, 198, 255);
    g.ellipse(0, 0, 10, 14);
    g.fill();
    g.stroke();
    // Zombie head
    g.fillColor = new Color(159, 178, 148, 255);
    g.circle(3, 0, 8.5);
    g.fill();
    g.stroke();
  }
}`,
  },
  {
    filename: 'GemCollectible.ts',
    summary: 'Faceted ruby gem procedural Graphics draw, scatter impulse, and smooth player pickup magnet',
    content: `import { _decorator, Component, Node, Graphics, Color, Vec2 } from 'cc';
import { GameManager } from './GameManager';

const { ccclass, property } = _decorator;

@ccclass('GemCollectible')
export class GemCollectible extends Component {
  @property magnetRadius = 135;
  @property pickupRadius = 24;

  private velocity = new Vec2();
  private playerNode: Node | null = null;
  private gameManager: GameManager | null = null;
  private age = 0;

  public initScatter(angle: number, speed: number, player: Node, manager: GameManager) {
    this.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.playerNode = player;
    this.gameManager = manager;
    this.drawRubyGem();
  }

  update(dt: number) {
    if (!this.playerNode || !this.gameManager) return;
    this.age += dt;

    // Damped initial scatter
    this.velocity.multiplyScalar(Math.max(0, 1 - dt * 4.5));

    // Smooth magnet attraction once scatter settles
    const dx = this.playerNode.position.x - this.node.position.x;
    const dy = this.playerNode.position.y - this.node.position.y;
    const dist = Math.hypot(dx, dy);

    if (this.age > 0.22 && dist < this.magnetRadius) {
      const pull = 440;
      this.velocity.set((dx / Math.max(1, dist)) * pull, (dy / Math.max(1, dist)) * pull);
    }

    this.node.setPosition(
      this.node.position.x + this.velocity.x * dt,
      this.node.position.y + this.velocity.y * dt,
      0
    );

    if (dist <= this.pickupRadius && this.age > 0.14) {
      this.gameManager.onGemCollected(1);
      this.node.destroy();
    }
  }

  private drawRubyGem() {
    const g = this.getComponent(Graphics) || this.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color(229, 25, 55, 255);
    g.strokeColor = new Color(20, 22, 20, 255);
    g.lineWidth = 2.2;
    g.moveTo(0, 10);
    g.lineTo(8, 4);
    g.lineTo(7, -6);
    g.lineTo(0, -10);
    g.lineTo(-7, -6);
    g.lineTo(-8, 4);
    g.close();
    g.fill();
    g.stroke();
  }
}`,
  },
];
