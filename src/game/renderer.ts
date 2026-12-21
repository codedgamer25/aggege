import {
  AmmoDropEntity,
  BioBarrelProp,
  BulletEntity,
  DebrisProp,
  FloatingCallout,
  FloorBloodDecal,
  GemEntity,
  Obstacle,
  Particle,
  PlayerEntity,
  RailwayTrack,
  RoadRect,
  RoundaboutProp,
  SlashArcEffect,
  StageDefinition,
  Vec2,
  VineProp,
  ZombieEntity,
} from './types';

const INK = '#141614';
const WALL_DEPTH = 22;
const CRATE_DEPTH = 16;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface RenderFrameState {
  stage: StageDefinition;
  player: PlayerEntity;
  zombies: ZombieEntity[];
  bullets: BulletEntity[];
  ammoDrops: AmmoDropEntity[];
  gems: GemEntity[];
  particles: Particle[];
  slashes: SlashArcEffect[];
  callouts: FloatingCallout[];
  bloodDecals: FloorBloodDecal[];
  time: number;
  shakeX: number;
  shakeY: number;
  cameraX: number;
  cameraY: number;
  zoom: number;
  showMinimap: boolean;
}

/**
 * High-craft 2.5D Oblique Comic-Book / Cel-Shaded Open-World Renderer for Agege, Lagos, Nigeria.
 * Caches the entire 2160x1920 Agege road network, Pen Cinema Roundabout, railway tracks,
 * brick compounds, Danfo buses, Keke Napeps, and Lagos market stalls into offscreen canvases,
 * then blits strictly the visible camera viewport slice each frame for effortless 60 FPS.
 */
export class ComicStealthRenderer {
  private floorCache: HTMLCanvasElement | null = null;
  private structuresCache: HTMLCanvasElement | null = null;
  private vignetteCache: HTMLCanvasElement | null = null;
  private cachedStageId = -1;

  public invalidateCache(): void {
    this.cachedStageId = -1;
  }

  private ensureStageCaches(stage: StageDefinition): {
    floorCanvas: HTMLCanvasElement;
    structuresCanvas: HTMLCanvasElement;
  } {
    if (this.floorCache && this.structuresCache && this.cachedStageId === stage.id) {
      return { floorCanvas: this.floorCache, structuresCanvas: this.structuresCache };
    }

    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = stage.width;
    floorCanvas.height = stage.height;
    const fCtx = floorCanvas.getContext('2d');
    if (fCtx) {
      this.drawStaticFloor(fCtx, stage);
    }

    const structuresCanvas = document.createElement('canvas');
    structuresCanvas.width = stage.width;
    structuresCanvas.height = stage.height;
    const sCtx = structuresCanvas.getContext('2d');
    if (sCtx) {
      for (let i = 0; i < stage.barrels.length; i++) {
        this.drawBioBarrel(sCtx, stage.barrels[i]);
      }
      const sortedObs = [...stage.obstacles].sort((a, b) => a.y + a.h - (b.y + b.h));
      for (let i = 0; i < sortedObs.length; i++) {
        this.drawObstacle(sCtx, sortedObs[i]);
      }
      for (let i = 0; i < stage.vines.length; i++) {
        this.drawVine(sCtx, stage.vines[i]);
      }
    }

    this.floorCache = floorCanvas;
    this.structuresCache = structuresCanvas;
    this.cachedStageId = stage.id;
    return { floorCanvas, structuresCanvas };
  }

  private ensureVignetteCache(): HTMLCanvasElement {
    if (this.vignetteCache) return this.vignetteCache;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    if (g) {
      const vig = g.createRadialGradient(128, 128, 86, 128, 128, 180);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(8, 10, 8, 0.42)');
      g.fillStyle = vig;
      g.fillRect(0, 0, 256, 256);
    }
    this.vignetteCache = c;
    return c;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    state: RenderFrameState
  ): void {
    const { stage, player, zombies, bullets, ammoDrops, gems, particles, slashes, callouts, bloodDecals, time } = state;

    ctx.fillStyle = '#181b19';
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Visible world bounds for tight viewport slicing & entity culling
    const halfW = (viewportW * 0.5) / state.zoom + 60;
    const halfH = (viewportH * 0.5) / state.zoom + 60;
    const viewLeft = Math.max(0, Math.floor(state.cameraX - halfW));
    const viewTop = Math.max(0, Math.floor(state.cameraY - halfH));
    const viewRight = Math.min(stage.width, Math.ceil(state.cameraX + halfW));
    const viewBottom = Math.min(stage.height, Math.ceil(state.cameraY + halfH));
    const sliceW = Math.max(1, viewRight - viewLeft);
    const sliceH = Math.max(1, viewBottom - viewTop);

    ctx.save();
    ctx.translate(viewportW * 0.5 + state.shakeX, viewportH * 0.5 + state.shakeY);
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.cameraX, -state.cameraY);

    // 1. Viewport-sliced cached Agege floor, asphalt avenues, Pen Cinema Roundabout & railway tracks
    const { floorCanvas, structuresCanvas } = this.ensureStageCaches(stage);
    ctx.drawImage(floorCanvas, viewLeft, viewTop, sliceW, sliceH, viewLeft, viewTop, sliceW, sliceH);

    // 2. Animated toxic green sludge puddles (culled to viewport)
    for (let i = 0; i < stage.barrels.length; i++) {
      const b = stage.barrels[i];
      if (!b.puddle) continue;
      if (b.x < viewLeft - 90 || b.x > viewRight + 90 || b.y < viewTop - 90 || b.y > viewBottom + 90) continue;
      this.drawToxicPuddle(ctx, b, time);
    }

    // 3. Persistent arterial blood splatters from kills
    for (let i = 0; i < bloodDecals.length; i++) {
      const d = bloodDecals[i];
      if (d.x < viewLeft - 40 || d.x > viewRight + 40 || d.y < viewTop - 40 || d.y > viewBottom + 40) continue;
      this.drawBloodDecal(ctx, d);
    }

    // 4. Raycasted 2D zombie vision cones (culled to viewport + cone range)
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      const pad = z.visionRange + 24;
      if (z.x < viewLeft - pad || z.x > viewRight + pad || z.y < viewTop - pad || z.y > viewBottom + pad) continue;
      this.drawVisionCone(ctx, z, time);
    }

    // 5. Crisp yellow-white dashed A* pathfinding trail
    this.drawDashedPath(ctx, player, time);

    // 6. Dying / dead zombie corpses
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state !== 'dying' && z.state !== 'dead') continue;
      if (z.x < viewLeft - 50 || z.x > viewRight + 50 || z.y < viewTop - 50 || z.y > viewBottom + 50) continue;
      this.drawZombie(ctx, z, time);
    }

    // 7. Viewport-sliced cached 2.5D brick walls, Danfo buses, Keke Napeps, Lagos stalls, railcars & vines
    ctx.drawImage(structuresCanvas, viewLeft, viewTop, sliceW, sliceH, viewLeft, viewTop, sliceW, sliceH);

    // 7b. Ammo & Medkit supply drops
    for (let i = 0; i < ammoDrops.length; i++) {
      const drop = ammoDrops[i];
      if (drop.collected) continue;
      if (drop.x < viewLeft - 40 || drop.x > viewRight + 40 || drop.y < viewTop - 40 || drop.y > viewBottom + 40) continue;
      this.drawAmmoDrop(ctx, drop, time);
    }

    // 8. Living entities & faceted ruby gems (Y-sorted & viewport-culled)
    this.drawLivingActorsAndGems(ctx, player, zombies, gems, time, viewLeft, viewTop, viewRight, viewBottom);

    // 9. High-contrast glowing bullet tracers
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (!b.alive) continue;
      this.drawBullet(ctx, b);
    }

    // 9b. Crescent knife takedown slash arcs
    for (let i = 0; i < slashes.length; i++) {
      this.drawSlashArc(ctx, slashes[i]);
    }

    // 10. Pooled blood, spark, dust, shell casing, and ring particles
    this.drawParticles(ctx, particles);

    // 11. Floating comic callouts, zombie HP bars & alert icons
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      if (z.x < viewLeft - 50 || z.x > viewRight + 50 || z.y < viewTop - 50 || z.y > viewBottom + 50) continue;
      this.drawZombieHealthBar(ctx, z);
      this.drawZombieStatusBadge(ctx, z, time);
    }
    for (let i = 0; i < callouts.length; i++) {
      this.drawFloatingCallout(ctx, callouts[i]);
    }

    ctx.restore();

    // 12. Subtle atmospheric comic vignette
    const vigCanvas = this.ensureVignetteCache();
    ctx.drawImage(vigCanvas, 0, 0, viewportW, viewportH);

    // Low-HP crimson pulse
    if (player.hp <= 1) {
      const pulse = 0.22 + 0.12 * Math.sin(time * 7);
      ctx.strokeStyle = `rgba(185, 28, 28, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 22;
      ctx.strokeRect(0, 0, viewportW, viewportH);
    }

    // 13. Live Open-World Agege, Lagos Tactical Minimap
    if (state.showMinimap) {
      this.drawAgegeMinimap(ctx, viewportW, viewportH, stage, player, zombies, time);
    }
  }

  private drawStaticFloor(ctx: CanvasRenderingContext2D, stage: StageDefinition): void {
    const rand = seededRand(stage.id * 997 + 13);

    // Base Agege weathered concrete & warm laterite earth concrete slabs
    ctx.fillStyle = '#5e635a';
    ctx.fillRect(0, 0, stage.width, stage.height);

    const slab = 120;
    for (let y = 0; y < stage.height; y += slab) {
      for (let x = 0; x < stage.width; x += slab) {
        const shade = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${93 + shade}, ${96 + shade}, ${88 + shade})`;
        ctx.fillRect(x, y, slab, slab);
        ctx.strokeStyle = 'rgba(20, 22, 20, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 0.5, y + 0.5, slab - 1, slab - 1);
      }
    }

    // Subtle warm Lagos laterite red-earth verge smudges & damp moss patches
    for (let i = 0; i < 90; i++) {
      const gx = rand() * stage.width;
      const gy = rand() * stage.height;
      const gr = 34 + rand() * 78;
      const roll = rand();
      const grad = ctx.createRadialGradient(gx, gy, 3, gx, gy, gr);
      if (roll < 0.38) {
        // Warm Lagos red-brown laterite dust
        grad.addColorStop(0, 'rgba(118, 76, 52, 0.28)');
        grad.addColorStop(1, 'rgba(118, 76, 52, 0)');
      } else if (roll < 0.72) {
        // Mossy tropical humidity grime
        grad.addColorStop(0, 'rgba(54, 70, 44, 0.30)');
        grad.addColorStop(1, 'rgba(54, 70, 44, 0)');
      } else {
        grad.addColorStop(0, 'rgba(24, 27, 24, 0.26)');
        grad.addColorStop(1, 'rgba(24, 27, 24, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Agege Asphalt Roads & Lagos Curbs
    for (let i = 0; i < stage.roads.length; i++) {
      this.drawLagosRoad(ctx, stage.roads[i]);
    }

    // Draw Pen Cinema Roundabout Ring
    for (let i = 0; i < stage.roundabouts.length; i++) {
      this.drawRoundaboutFloor(ctx, stage.roundabouts[i]);
    }

    // Draw Agege Railway Line (ballast + wooden sleepers + steel rails!)
    for (let i = 0; i < stage.railways.length; i++) {
      this.drawRailwayTrack(ctx, stage.railways[i]);
    }

    // Grit flecks & pebbles across streets
    for (let i = 0; i < 420; i++) {
      const px = rand() * stage.width;
      const py = rand() * stage.height;
      const sz = 1.4 + rand() * 2.4;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(20, 22, 20, 0.34)' : 'rgba(155, 152, 138, 0.24)';
      ctx.fillRect(px, py, sz, sz);
    }

    // Ambient drop shadows cast onto streets by all obstacles
    ctx.fillStyle = 'rgba(12, 15, 12, 0.38)';
    for (let i = 0; i < stage.obstacles.length; i++) {
      const o = stage.obstacles[i];
      if (o.kind === 'car' || o.kind === 'danfo' || o.kind === 'keke') {
        ctx.save();
        ctx.translate(o.x + o.w * 0.5 + 8, o.y + o.h * 0.5 + 10);
        ctx.rotate(o.angle ?? 0);
        ctx.beginPath();
        ctx.roundRect(-o.w * 0.48, -o.h * 0.46, o.w * 0.96, o.h * 0.92, 12);
        ctx.fill();
        ctx.restore();
      } else if (o.kind === 'roundabout_island') {
        ctx.beginPath();
        ctx.arc(o.x + o.w * 0.5 + 8, o.y + o.h * 0.5 + 10, o.w * 0.5 + 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const depth = o.kind === 'crate' ? CRATE_DEPTH : WALL_DEPTH;
        ctx.fillRect(o.x + 8, o.y + 10, o.w + 4, o.h + depth * 0.55);
      }
    }

    // Scattered debris (cracks, planks, rubble, manholes, bloodstains)
    for (let i = 0; i < stage.debris.length; i++) {
      this.drawDebris(ctx, stage.debris[i]);
    }
  }

  private drawLagosRoad(ctx: CanvasRenderingContext2D, r: RoadRect): void {
    ctx.save();
    // Dusty laterite sidewalk shoulder
    ctx.fillStyle = '#6f5c4b';
    ctx.fillRect(r.x - 12, r.y - 12, r.w + 24, r.h + 24);

    // Weathered dark Lagos asphalt road surface
    ctx.fillStyle = '#434744';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    // Crisp comic road curb borders with alternating yellow-black Lagos curb accents
    const stripe = 24;
    if (r.orientation === 'v') {
      for (let y = r.y; y < r.y + r.h; y += stripe) {
        const h = Math.min(stripe, r.y + r.h - y);
        const yellow = Math.floor((y - r.y) / stripe) % 2 === 0;
        ctx.fillStyle = yellow ? '#c89e2a' : '#232623';
        ctx.fillRect(r.x - 7, y, 7, h);
        ctx.fillRect(r.x + r.w, y, 7, h);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      // Faded white road center dashes
      ctx.strokeStyle = 'rgba(232, 228, 206, 0.42)';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 26]);
      ctx.beginPath();
      ctx.moveTo(r.x + r.w * 0.5, r.y + 16);
      ctx.lineTo(r.x + r.w * 0.5, r.y + r.h - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle painted road stencil label
      if (r.name) {
        ctx.save();
        ctx.translate(r.x + r.w * 0.5, r.y + 180);
        ctx.rotate(-Math.PI / 2);
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillStyle = 'rgba(232, 228, 206, 0.25)';
        ctx.textAlign = 'center';
        ctx.fillText(r.name, 0, 0);
        ctx.restore();
      }
    } else {
      for (let x = r.x; x < r.x + r.w; x += stripe) {
        const w = Math.min(stripe, r.x + r.w - x);
        const yellow = Math.floor((x - r.x) / stripe) % 2 === 0;
        ctx.fillStyle = yellow ? '#c89e2a' : '#232623';
        ctx.fillRect(x, r.y - 7, w, 7);
        ctx.fillRect(x, r.y + r.h, w, 7);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      ctx.strokeStyle = 'rgba(232, 228, 206, 0.42)';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 26]);
      ctx.beginPath();
      ctx.moveTo(r.x + 16, r.y + r.h * 0.5);
      ctx.lineTo(r.x + r.w - 16, r.y + r.h * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      if (r.name) {
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillStyle = 'rgba(232, 228, 206, 0.25)';
        ctx.textAlign = 'center';
        ctx.fillText(r.name, r.x + 860, r.y + r.h * 0.5 - 14);
      }
    }
    ctx.restore();
  }

  private drawRoundaboutFloor(ctx: CanvasRenderingContext2D, rb: RoundaboutProp): void {
    ctx.save();
    ctx.translate(rb.x, rb.y);

    // Outer asphalt roundabout apron
    ctx.fillStyle = '#404441';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, rb.outerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dashed circular traffic lane inside roundabout
    ctx.strokeStyle = 'rgba(236, 232, 208, 0.48)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([20, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, (rb.outerRadius + rb.innerRadius) * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Iconic alternating yellow-and-black Lagos roundabout curb segments
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a1 = (i / segs) * Math.PI * 2;
      const a2 = ((i + 1) / segs) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? '#d8aa28' : '#1b1d1b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, rb.innerRadius + 3, a1, a2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawRailwayTrack(ctx: CanvasRenderingContext2D, tr: RailwayTrack): void {
    ctx.save();
    // Crushed granite gravel ballast bed
    ctx.fillStyle = '#534e47';
    ctx.fillRect(tr.x1, tr.y - 34, tr.x2 - tr.x1, 68);
    ctx.strokeStyle = 'rgba(20, 22, 20, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(tr.x1, tr.y - 34, tr.x2 - tr.x1, 68);

    // Weathered timber railroad sleepers
    for (let x = tr.x1 + 8; x < tr.x2 - 8; x += 22) {
      ctx.fillStyle = '#5f452d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, tr.y - 26, 9, 52);
      ctx.strokeRect(x, tr.y - 26, 9, 52);
    }

    // Dual gleaming steel rails with dark ink edges
    for (const ry of [tr.y - 16, tr.y + 16]) {
      ctx.fillStyle = '#9aa4aa';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.fillRect(tr.x1, ry - 3, tr.x2 - tr.x1, 6);
      ctx.strokeRect(tr.x1, ry - 3, tr.x2 - tr.x1, 6);
    }

    // Yellow-black road crossing hazard stripes where Agege Motor Rd crosses rail
    ctx.fillStyle = '#d4a62a';
    ctx.fillRect(320, tr.y - 36, 220, 6);
    ctx.fillRect(320, tr.y + 30, 220, 6);

    ctx.restore();
  }

  private drawDebris(ctx: CanvasRenderingContext2D, d: DebrisProp): void {
    const rand = seededRand(d.seed);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.scale(d.scale, d.scale);

    if (d.kind === 'crack') {
      ctx.strokeStyle = 'rgba(20, 22, 20, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-28, -4);
      ctx.lineTo(-10, 2);
      ctx.lineTo(8, -5);
      ctx.lineTo(26, 6);
      ctx.moveTo(-10, 2);
      ctx.lineTo(-4, 18);
      ctx.moveTo(8, -5);
      ctx.lineTo(14, -18);
      ctx.stroke();
    } else if (d.kind === 'manhole') {
      ctx.fillStyle = '#363a38';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#535956';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();
    } else if (d.kind === 'plank') {
      ctx.fillStyle = 'rgba(12, 14, 12, 0.35)';
      ctx.fillRect(-28, -3, 60, 14);
      ctx.fillStyle = '#7c5838';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-30, -6);
      ctx.lineTo(26, -6);
      ctx.lineTo(31, -1);
      ctx.lineTo(25, 6);
      ctx.lineTo(-30, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (d.kind === 'rubble') {
      for (let i = 0; i < 4; i++) {
        const rx = (rand() - 0.5) * 32;
        const ry = (rand() - 0.5) * 24;
        const rw = 8 + rand() * 11;
        const rh = 6 + rand() * 8;
        ctx.fillStyle = rand() < 0.45 ? '#7c4c3a' : '#7b7f76';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(rx - rw * 0.5, ry - rh * 0.5, rw, rh, 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (d.kind === 'bloodstain') {
      ctx.fillStyle = 'rgba(102, 22, 22, 0.58)';
      for (let i = 0; i < 4; i++) {
        const bx = (rand() - 0.5) * 26;
        const by = (rand() - 0.5) * 20;
        const br = 6 + rand() * 12;
        ctx.beginPath();
        ctx.ellipse(bx, by, br, br * 0.72, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawToxicPuddle(ctx: CanvasRenderingContext2D, barrel: BioBarrelProp, time: number): void {
    const p = barrel.puddle;
    if (!p) return;
    const cx = barrel.x + p.offsetX;
    const cy = barrel.y + p.offsetY;
    const rand = seededRand(p.seed);

    ctx.save();
    ctx.translate(cx, cy);

    const glow = ctx.createRadialGradient(0, 0, p.rx * 0.2, 0, 0, p.rx * 1.4);
    glow.addColorStop(0, 'rgba(138, 240, 48, 0.34)');
    glow.addColorStop(1, 'rgba(138, 240, 48, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.rx * 1.4, p.ry * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#75db26';
    ctx.strokeStyle = '#18280e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const pts = 16;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const wobble = 0.8 + 0.25 * Math.sin(a * 3 + p.seed) + 0.1 * Math.cos(a * 5 + time * 1.1);
      const px = Math.cos(a) * p.rx * wobble;
      const py = Math.sin(a) * p.ry * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a8f848';
    ctx.beginPath();
    ctx.ellipse(-p.rx * 0.12, -p.ry * 0.1, p.rx * 0.56, p.ry * 0.48, 0.2, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 4; i++) {
      const bx = (rand() - 0.5) * p.rx * 0.9;
      const by = (rand() - 0.5) * p.ry * 0.85;
      const phase = (time * 0.9 + i * 0.37) % 1;
      const rad = 2.2 + phase * 3.2;
      ctx.globalAlpha = 1 - phase * 0.65;
      ctx.fillStyle = '#e7ff9e';
      ctx.strokeStyle = '#244510';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawBioBarrel(ctx: CanvasRenderingContext2D, barrel: BioBarrelProp): void {
    ctx.save();
    ctx.translate(barrel.x, barrel.y);

    ctx.fillStyle = 'rgba(12, 15, 12, 0.45)';
    if (barrel.tipped) {
      ctx.save();
      ctx.rotate(barrel.angle);
      ctx.beginPath();
      ctx.roundRect(-18, -10, 42, 28, 7);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.ellipse(4, 7, 20, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (barrel.tipped) {
      ctx.rotate(barrel.angle);
      ctx.fillStyle = '#c49b26';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-20, -14, 38, 28, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e0ba45';
      ctx.fillRect(-16, -11, 30, 6);

      ctx.strokeStyle = '#7e6215';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -14);
      ctx.lineTo(-7, 14);
      ctx.moveTo(6, -14);
      ctx.lineTo(6, 14);
      ctx.stroke();

      ctx.fillStyle = '#333830';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(17, 0, 5.5, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8ef036';
      ctx.beginPath();
      ctx.ellipse(17.5, 2, 3.2, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      this.drawBiohazardIcon(ctx, -1, 0, 5.5);
    } else {
      ctx.fillStyle = '#a8831d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 7, 18, 12, 0, 0, Math.PI);
      ctx.lineTo(-18, -5);
      ctx.lineTo(18, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d4aa30';
      ctx.beginPath();
      ctx.ellipse(0, -5, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      this.drawBiohazardIcon(ctx, 0, -5, 5.2);
    }

    ctx.restore();
  }

  private drawBiohazardIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.44, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBloodDecal(ctx: CanvasRenderingContext2D, d: FloorBloodDecal): void {
    const rand = seededRand(d.seed);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);

    ctx.fillStyle = '#7a1219';
    ctx.beginPath();
    ctx.ellipse(0, 0, d.radius, d.radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b22';
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      const dist = d.radius * (0.55 + rand() * 0.9);
      const r = 2.5 + rand() * 5.2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * dist, Math.sin(a) * dist, r, r * 0.72, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawVisionCone(ctx: CanvasRenderingContext2D, z: ZombieEntity, time: number): void {
    const poly = z.visionPolygon;
    if (poly.length < 3) return;

    const isAlerted = z.state === 'alert' || z.state === 'chase';
    const isSearching = z.state === 'search';

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(z.x, z.y, 6, z.x, z.y, z.visionRange);
    if (isAlerted) {
      const pulse = 0.56 + 0.08 * Math.sin(time * 14);
      grad.addColorStop(0, `rgba(244, 67, 67, ${pulse.toFixed(3)})`);
      grad.addColorStop(0.62, 'rgba(220, 44, 44, 0.34)');
      grad.addColorStop(1, 'rgba(200, 32, 32, 0.07)');
    } else if (isSearching) {
      grad.addColorStop(0, 'rgba(245, 178, 66, 0.48)');
      grad.addColorStop(0.65, 'rgba(235, 160, 52, 0.24)');
      grad.addColorStop(1, 'rgba(235, 160, 52, 0.05)');
    } else {
      grad.addColorStop(0, 'rgba(226, 242, 140, 0.46)');
      grad.addColorStop(0.62, 'rgba(210, 228, 122, 0.25)');
      grad.addColorStop(1, 'rgba(195, 214, 108, 0.05)');
    }

    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = isAlerted
      ? 'rgba(255, 118, 118, 0.45)'
      : isSearching
        ? 'rgba(255, 206, 106, 0.34)'
        : 'rgba(236, 248, 166, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  private drawDashedPath(ctx: CanvasRenderingContext2D, player: PlayerEntity, time: number): void {
    if (player.path.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const pts: Vec2[] = [{ x: player.x, y: player.y }, ...player.path];

    ctx.strokeStyle = 'rgba(16, 19, 16, 0.58)';
    ctx.lineWidth = 7.5;
    ctx.setLineDash([12, 12]);
    ctx.lineDashOffset = -time * 36;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#efeab2';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.setLineDash([]);

    const dest = pts[pts.length - 1];
    const pulse = 1 + 0.16 * Math.sin(time * 8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, 9 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f5f1bc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, 9 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f5f1bc';
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawLivingActorsAndGems(
    ctx: CanvasRenderingContext2D,
    player: PlayerEntity,
    zombies: ZombieEntity[],
    gems: GemEntity[],
    time: number,
    viewLeft: number,
    viewTop: number,
    viewRight: number,
    viewBottom: number
  ): void {
    type DrawItem = { sortY: number; draw: () => void };
    const queue: DrawItem[] = [];

    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      if (g.collected) continue;
      if (g.x < viewLeft - 40 || g.x > viewRight + 40 || g.y < viewTop - 40 || g.y > viewBottom + 40) continue;
      queue.push({
        sortY: g.y,
        draw: () => this.drawGem(ctx, g, time),
      });
    }

    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      if (z.x < viewLeft - 60 || z.x > viewRight + 60 || z.y < viewTop - 60 || z.y > viewBottom + 60) continue;
      queue.push({
        sortY: z.y + z.radius * 0.6,
        draw: () => this.drawZombie(ctx, z, time),
      });
    }

    queue.push({
      sortY: player.y + player.radius * 0.6,
      draw: () => this.drawPlayer(ctx, player, time),
    });

    queue.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < queue.length; i++) {
      queue[i].draw();
    }
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    switch (o.kind) {
      case 'brick_wall':
        this.drawBrickWall(ctx, o);
        break;
      case 'corrugated_wall':
        this.drawCorrugatedWall(ctx, o);
        break;
      case 'crate':
        this.drawWoodenCrate(ctx, o);
        break;
      case 'car':
        this.drawAbandonedCar(ctx, o);
        break;
      case 'danfo':
        this.drawDanfoBus(ctx, o);
        break;
      case 'keke':
        this.drawKekeNapep(ctx, o);
        break;
      case 'market_stall':
        this.drawMarketStall(ctx, o);
        break;
      case 'railcar':
        this.drawRailcar(ctx, o);
        break;
      case 'roundabout_island':
        this.drawRoundaboutIsland(ctx, o);
        break;
    }
  }

  private drawRoundaboutIsland(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const cx = o.x + o.w * 0.5;
    const cy = o.y + o.h * 0.5;
    const r = o.w * 0.5;

    ctx.save();
    ctx.translate(cx, cy);

    // Concrete circular roundabout garden & monument base
    ctx.fillStyle = '#4e633b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner stone plaza ring
    ctx.fillStyle = '#8d9086';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pen Cinema iconic elevated pillar monument (2.5D)
    ctx.fillStyle = '#6c7068';
    ctx.fillRect(-18, -12, 36, 26);
    ctx.strokeRect(-18, -12, 36, 26);
    ctx.fillStyle = '#9ea297';
    ctx.fillRect(-20, -24, 40, 20);
    ctx.strokeRect(-20, -24, 40, 20);

    // Plaque text
    if (o.label) {
      ctx.font = '700 10px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#141614';
      ctx.textAlign = 'center';
      ctx.fillText(o.label, 0, 30);
    }

    ctx.restore();
  }

  private drawDanfoBus(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const cx = o.x + o.w * 0.5;
    const cy = o.y + o.h * 0.5;
    const len = o.w * 0.96;
    const wid = o.h * 0.88;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(o.angle ?? 0);

    // Tires
    ctx.fillStyle = '#1d201e';
    ctx.fillRect(-len * 0.34, -wid * 0.54, 20, 7);
    ctx.fillRect(len * 0.24, -wid * 0.54, 20, 7);
    ctx.fillRect(-len * 0.34, wid * 0.54 - 7, 20, 7);
    ctx.fillRect(len * 0.24, wid * 0.54 - 7, 20, 7);

    // Iconic Lagos Yellow Danfo Bus body!
    ctx.fillStyle = '#dfb024';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-len * 0.5, -wid * 0.48, len, wid * 0.96, 10);
    ctx.fill();
    ctx.stroke();

    // Iconic Dual Bold Black Lagos Danfo Stripes running along both sides!
    ctx.fillStyle = '#171917';
    ctx.fillRect(-len * 0.47, -wid * 0.44, len * 0.94, 5.5);
    ctx.fillRect(-len * 0.47, wid * 0.44 - 5.5, len * 0.94, 5.5);
    ctx.fillRect(-len * 0.47, -wid * 0.31, len * 0.72, 3.2);
    ctx.fillRect(-len * 0.47, wid * 0.31 - 3.2, len * 0.72, 3.2);

    // Front cracked windshield
    ctx.fillStyle = '#2a3236';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(len * 0.26, -wid * 0.34, len * 0.17, wid * 0.68, 4);
    ctx.fill();
    ctx.stroke();

    // Windshield crack lines
    ctx.strokeStyle = 'rgba(215, 224, 226, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(len * 0.34, -4);
    ctx.lineTo(len * 0.4, -wid * 0.22);
    ctx.moveTo(len * 0.34, -4);
    ctx.lineTo(len * 0.29, wid * 0.18);
    ctx.stroke();

    // Roof luggage rack & weathered rust patch
    ctx.fillStyle = '#cfa01e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-len * 0.38, -wid * 0.3, len * 0.58, wid * 0.6, 5);
    ctx.fill();
    ctx.stroke();

    // Roof ribs
    ctx.strokeStyle = '#8b6a12';
    ctx.lineWidth = 1.4;
    for (let rx = -len * 0.3; rx <= len * 0.14; rx += 14) {
      ctx.beginPath();
      ctx.moveTo(rx, -wid * 0.26);
      ctx.lineTo(rx, wid * 0.26);
      ctx.stroke();
    }

    // Rust & grime blotch
    ctx.fillStyle = 'rgba(126, 62, 34, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-len * 0.22, -wid * 0.1, 16, 10, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Headlights
    ctx.fillStyle = '#f5ecc2';
    ctx.fillRect(len * 0.46, -wid * 0.34, 4, 10);
    ctx.fillRect(len * 0.46, wid * 0.34 - 10, 4, 10);

    ctx.restore();
  }

  private drawKekeNapep(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const cx = o.x + o.w * 0.5;
    const cy = o.y + o.h * 0.5;
    const len = o.w * 0.94;
    const wid = o.h * 0.88;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(o.angle ?? 0);

    // Compact Lagos yellow Keke Napep tricycle body
    ctx.fillStyle = '#e0af24';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-len * 0.48, -wid * 0.45);
    ctx.lineTo(len * 0.22, -wid * 0.45);
    ctx.quadraticCurveTo(len * 0.54, 0, len * 0.22, wid * 0.45);
    ctx.lineTo(-len * 0.48, wid * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Black roof tarp & trim stripes
    ctx.fillStyle = '#252926';
    ctx.beginPath();
    ctx.roundRect(-len * 0.4, -wid * 0.36, len * 0.54, wid * 0.72, 4);
    ctx.fill();
    ctx.stroke();

    // Yellow top highlight stripe on canopy
    ctx.fillStyle = '#d4a626';
    ctx.fillRect(-len * 0.34, -wid * 0.14, len * 0.42, wid * 0.28);

    // Curved front windshield
    ctx.fillStyle = '#333d42';
    ctx.beginPath();
    ctx.arc(len * 0.22, 0, wid * 0.26, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawMarketStall(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const rand = seededRand(o.seed * 41 + 3);
    const faceH = 22;
    const topH = o.h - 8;
    const roofTint = o.accentColor ?? '#7d523d';

    ctx.save();

    // 1. 2.5D vertical shopfront wall & rolled metal shutter
    ctx.fillStyle = '#6f6c61';
    ctx.fillRect(o.x, o.y + topH, o.w, faceH);

    // Dark ribbed Lagos shop shutter
    ctx.fillStyle = '#3c454a';
    ctx.fillRect(o.x + 12, o.y + topH + 3, o.w - 24, faceH - 5);
    ctx.strokeStyle = '#23282b';
    ctx.lineWidth = 1.2;
    for (let sy = o.y + topH + 6; sy < o.y + topH + faceH - 2; sy += 4) {
      ctx.beginPath();
      ctx.moveTo(o.x + 12, sy);
      ctx.lineTo(o.x + o.w - 12, sy);
      ctx.stroke();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(o.x, o.y + topH, o.w, faceH);

    // 2. Corrugated zinc/rust roof top surface
    ctx.fillStyle = roofTint;
    ctx.fillRect(o.x, o.y, o.w, topH);

    // Corrugated roof ribs
    for (let rx = o.x + 6; rx < o.x + o.w - 4; rx += 9) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(rx, o.y + 2, 3, topH - 4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(rx + 3, o.y + 2, 3, topH - 4);
    }

    // Center roof ridge beam
    ctx.fillStyle = '#3a342e';
    ctx.fillRect(o.x + 2, o.y + topH * 0.48 - 3, o.w - 4, 6);

    // Rust patches
    ctx.fillStyle = 'rgba(130, 68, 42, 0.42)';
    for (let i = 0; i < 2; i++) {
      ctx.fillRect(o.x + 14 + rand() * (o.w - 50), o.y + 10 + rand() * (topH - 30), 28, 16);
    }

    // Comic bold Lagos Shop Signboard along front roof lip!
    if (o.label) {
      const signW = Math.min(o.w - 16, Math.max(96, o.label.length * 9 + 18));
      const sx = o.x + (o.w - signW) * 0.5;
      const sy = o.y + topH - 22;
      ctx.fillStyle = '#1f2620';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(sx, sy, signW, 18);
      ctx.strokeRect(sx, sy, signW, 18);

      ctx.font = '700 11px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#f2d974';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label, sx + signW * 0.5, sy + 9.5);
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.strokeRect(o.x, o.y, o.w, topH);

    ctx.restore();
  }

  private drawRailcar(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const faceH = 20;
    const topH = o.h - 10;

    ctx.save();

    // 2.5D side body with dark windows
    ctx.fillStyle = '#3f584d';
    ctx.fillRect(o.x, o.y + topH, o.w, faceH);
    ctx.fillStyle = '#1f2628';
    for (let wx = o.x + 18; wx < o.x + o.w - 28; wx += 34) {
      ctx.fillRect(wx, o.y + topH + 4, 22, 10);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(o.x, o.y + topH, o.w, faceH);

    // Weathered cream-and-green NRC Lagos train roof
    ctx.fillStyle = '#8b948c';
    ctx.beginPath();
    ctx.roundRect(o.x, o.y, o.w, topH, 8);
    ctx.fill();
    ctx.stroke();

    // Green center stripe & AC roof boxes
    ctx.fillStyle = '#476656';
    ctx.fillRect(o.x + 8, o.y + topH * 0.34, o.w - 16, topH * 0.32);

    ctx.fillStyle = '#6c736d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(o.x + 42, o.y + 14, 48, topH - 28);
    ctx.strokeRect(o.x + 42, o.y + 14, 48, topH - 28);
    ctx.fillRect(o.x + o.w - 94, o.y + 14, 48, topH - 28);
    ctx.strokeRect(o.x + o.w - 94, o.y + 14, 48, topH - 28);

    if (o.label) {
      ctx.font = '700 13px "Chakra Petch", sans-serif';
      ctx.fillStyle = '#f2ede0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label, o.x + o.w * 0.5, o.y + topH * 0.5);
    }

    ctx.restore();
  }

  private drawBrickWall(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const rand = seededRand(o.seed * 73 + 5);
    const faceH = Math.min(WALL_DEPTH, Math.max(14, o.h * 0.55));
    const topH = o.h - faceH * 0.35;

    ctx.save();

    const faceY = o.y + topH;
    const actualFaceH = o.y + o.h - faceY + 8;

    ctx.fillStyle = '#7e4836';
    ctx.fillRect(o.x, faceY, o.w, actualFaceH);

    const rowH = 7;
    const brickW = 20;
    ctx.strokeStyle = '#331d16';
    ctx.lineWidth = 1.2;
    for (let row = 0; row * rowH < actualFaceH; row++) {
      const by = faceY + row * rowH;
      const bh = Math.min(rowH, faceY + actualFaceH - by);
      const offset = (row % 2) * (brickW * 0.5);
      for (let bx = o.x - offset; bx < o.x + o.w; bx += brickW) {
        const x1 = Math.max(o.x, bx);
        const x2 = Math.min(o.x + o.w, bx + brickW);
        if (x2 - x1 < 2) continue;
        const tone = rand();
        ctx.fillStyle = tone < 0.25 ? '#6c3b2c' : tone < 0.45 ? '#8b513d' : '#7a4534';
        ctx.fillRect(x1, by, x2 - x1, bh);
        ctx.strokeRect(x1, by, x2 - x1, bh);
      }
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(o.x, faceY, o.w, actualFaceH);

    // Top pale grey concrete parapet cap
    ctx.fillStyle = '#8d9086';
    ctx.fillRect(o.x, o.y, o.w, topH);
    ctx.fillStyle = '#a0a398';
    ctx.fillRect(o.x + 2, o.y + 2, o.w - 4, Math.min(6, topH * 0.3));

    const patchCount = Math.max(2, Math.floor((o.w + o.h) / 140));
    for (let i = 0; i < patchCount; i++) {
      const px = o.x + 8 + rand() * Math.max(4, o.w - 22);
      const py = o.y + 4 + rand() * Math.max(4, topH - 12);
      ctx.strokeStyle = 'rgba(24, 26, 24, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rand() - 0.5) * 16, py + (rand() - 0.5) * 12);
      ctx.stroke();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(o.x, o.y, o.w, topH);

    ctx.restore();
  }

  private drawCorrugatedWall(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const rand = seededRand(o.seed * 53 + 9);
    const faceH = 20;
    const topH = Math.max(10, o.h - 8);

    ctx.save();
    const panelW = 54;
    let panelIdx = 0;
    for (let x = o.x; x < o.x + o.w; x += panelW) {
      const w = Math.min(panelW, o.x + o.w - x);
      const rusty = (panelIdx + o.seed) % 2 === 0;
      const baseColor = rusty ? '#83513c' : '#6f7e86';
      const darkRib = rusty ? '#593324' : '#4a575e';
      const lightRib = rusty ? '#9c664e' : '#8998a1';

      ctx.fillStyle = baseColor;
      ctx.fillRect(x, o.y + topH, w, faceH);

      for (let rx = x + 4; rx < x + w - 2; rx += 7) {
        ctx.fillStyle = lightRib;
        ctx.fillRect(rx, o.y + topH, 2.5, faceH);
        ctx.fillStyle = darkRib;
        ctx.fillRect(rx + 2.5, o.y + topH, 2.5, faceH);
      }

      if (!rusty && rand() < 0.7) {
        ctx.fillStyle = 'rgba(130, 74, 48, 0.42)';
        ctx.fillRect(x + 6, o.y + topH + 6, w * 0.45, 9);
      }

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x, o.y + topH, w, faceH);

      ctx.fillStyle = rusty ? '#6d4433' : '#5e6b73';
      ctx.fillRect(x, o.y, w, topH);
      ctx.strokeRect(x, o.y, w, topH);

      panelIdx++;
    }
    ctx.restore();
  }

  private drawWoodenCrate(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const rand = seededRand(o.seed * 31 + 7);
    const faceH = CRATE_DEPTH;
    const topH = o.h - 4;

    ctx.save();
    ctx.fillStyle = '#6d4c2c';
    ctx.fillRect(o.x, o.y + topH, o.w, faceH);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(o.x, o.y + topH, o.w, faceH);

    ctx.fillStyle = '#8b633c';
    ctx.fillRect(o.x, o.y, o.w, topH);

    ctx.strokeStyle = '#5c3f23';
    ctx.lineWidth = 1.3;
    for (let py = o.y + 11; py < o.y + topH - 6; py += 11) {
      ctx.beginPath();
      ctx.moveTo(o.x + 7, py);
      ctx.lineTo(o.x + o.w - 7, py);
      ctx.stroke();
    }

    ctx.fillStyle = '#9c7146';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(o.x + 8, o.y + topH - 14);
    ctx.lineTo(o.x + o.w - 14, o.y + 8);
    ctx.lineTo(o.x + o.w - 8, o.y + 14);
    ctx.lineTo(o.x + 14, o.y + topH - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const f = 8;
    ctx.fillStyle = '#986d42';
    ctx.fillRect(o.x, o.y, o.w, f);
    ctx.fillRect(o.x, o.y + topH - f, o.w, f);
    ctx.fillRect(o.x, o.y, f, topH);
    ctx.fillRect(o.x + o.w - f, o.y, f, topH);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(o.x + f, o.y + f, o.w - f * 2, topH - f * 2);

    if (rand() < 0.65) {
      ctx.fillStyle = '#241910';
      ctx.beginPath();
      ctx.moveTo(o.x + o.w * 0.34, o.y + topH * 0.36);
      ctx.lineTo(o.x + o.w * 0.56, o.y + topH * 0.28);
      ctx.lineTo(o.x + o.w * 0.48, o.y + topH * 0.48);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(o.x, o.y, o.w, topH);
    ctx.restore();
  }

  private drawAbandonedCar(ctx: CanvasRenderingContext2D, o: Obstacle): void {
    const cx = o.x + o.w * 0.5;
    const cy = o.y + o.h * 0.5;
    const isTall = o.h > o.w;
    const len = isTall ? o.h * 0.94 : o.w * 0.94;
    const wid = isTall ? o.w * 0.78 : o.h * 0.78;
    const baseRot = isTall ? Math.PI / 2 : 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(baseRot + (o.angle ?? 0));

    ctx.fillStyle = '#6c7069';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-len * 0.5, -wid * 0.47, len, wid * 0.94, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(130, 74, 46, 0.65)';
    ctx.beginPath();
    ctx.ellipse(len * 0.26, -wid * 0.14, len * 0.15, wid * 0.2, 0.3, 0, Math.PI * 2);
    ctx.ellipse(-len * 0.3, wid * 0.16, len * 0.14, wid * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d3336';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(len * 0.04, -wid * 0.35, len * 0.18, wid * 0.7, 5);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-len * 0.34, -wid * 0.33, len * 0.14, wid * 0.66, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7e837a';
    ctx.beginPath();
    ctx.roundRect(-len * 0.2, -wid * 0.33, len * 0.25, wid * 0.66, 6);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawVine(ctx: CanvasRenderingContext2D, vine: VineProp): void {
    const pts = vine.points;
    if (pts.length < 2) return;
    const rand = seededRand(vine.seed);

    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#486132';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      for (let s = 0.25; s <= 0.85; s += 0.3) {
        const lx = a.x + (b.x - a.x) * s;
        const ly = a.y + (b.y - a.y) * s;
        const side = rand() < 0.5 ? -1 : 1;
        const ang = Math.atan2(b.y - a.y, b.x - a.x) + side * (0.7 + rand() * 0.5);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.fillStyle = rand() < 0.5 ? '#4c6934' : '#63823e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(7, 0, 7, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawGem(ctx: CanvasRenderingContext2D, gem: GemEntity, time: number): void {
    const bob = Math.sin(time * 6 + gem.spinPhase) * 2.2;
    const gx = gem.x;
    const gy = gem.y - gem.z + bob;

    ctx.save();
    ctx.fillStyle = 'rgba(12, 14, 12, 0.42)';
    ctx.beginPath();
    ctx.ellipse(gem.x, gem.y + 6, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    const aura = ctx.createRadialGradient(gx, gy, 2, gx, gy, 18);
    aura.addColorStop(0, 'rgba(255, 56, 86, 0.52)');
    aura.addColorStop(1, 'rgba(255, 56, 86, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(gx, gy, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(gx, gy);
    ctx.rotate(0.28 + Math.sin(time * 3 + gem.spinPhase) * 0.14);

    ctx.fillStyle = '#e51937';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(8, -4.5);
    ctx.lineTo(7, 5.5);
    ctx.lineTo(0, 10.5);
    ctx.lineTo(-7, 5.5);
    ctx.lineTo(-8, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff6b84';
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(7.5, -4.5);
    ctx.lineTo(0, -1);
    ctx.lineTo(-7.5, -4.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2.5, -4.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerEntity, time: number): void {
    const isMoving = Math.hypot(p.vx, p.vy) > 12 || p.lungeTimer > 0;
    const stride = isMoving ? Math.sin(p.walkCycle * 10) : 0;
    const swingT = p.knifeSwingTimer > 0 ? 1 - p.knifeSwingTimer / 0.22 : 0;
    const invulnBlink = p.invulnTimer > 0 && Math.floor(time * 20) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.stealthActive) {
      ctx.strokeStyle = 'rgba(186, 230, 128, 0.72)';
      ctx.fillStyle = 'rgba(22, 32, 22, 0.36)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = 'rgba(10, 12, 10, 0.48)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 18, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    if (invulnBlink) ctx.globalAlpha = 0.55;

    ctx.rotate(p.angle);
    ctx.scale(1.16, 1.16);

    // Boots
    ctx.fillStyle = '#2d312a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(stride * 7, -6.5, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-stride * 7, 6.5, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Olive-brown tactical backpack
    ctx.fillStyle = '#7b6844';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-17.5, -11, 11.5, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#625234';
    ctx.fillRect(-16, -8.5, 4, 7);
    ctx.fillRect(-16, 1.5, 4, 7);

    // Left arm (reaches forward to support shotgun / rifle when gun equipped!)
    const isTwoHanded = p.weaponId === 'shotgun' || p.weaponId === 'rifle';
    ctx.save();
    ctx.translate(isTwoHanded ? 7 : 4, isTwoHanded ? -9 : -12);
    ctx.rotate(isTwoHanded ? 0.36 : -0.35 + stride * 0.2);
    ctx.fillStyle = '#68744b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-4, -4, 11, 7.5, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c89b76';
    ctx.beginPath();
    ctx.roundRect(5, -3.2, 8, 6.2, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b2e29';
    ctx.beginPath();
    ctx.arc(13, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Right arm + equipped weapon (Knife, Silenced 9mm, Pump Shotgun, or Assault Rifle!)
    const recoil = p.recoilKick * 5;
    ctx.save();
    if (p.weaponId === 'knife') {
      const swipeAngle = swingT > 0 ? -1.45 + Math.sin(swingT * Math.PI) * 2.5 : 0.28 - stride * 0.18;
      ctx.translate(5, 11);
      ctx.rotate(swipeAngle);
      ctx.fillStyle = '#68744b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-4, -3.5, 11, 7.5, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c89b76';
      ctx.beginPath();
      ctx.roundRect(5, -3, 8, 6, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b2e29';
      ctx.beginPath();
      ctx.arc(13.5, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5ecec';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(15, -2.5);
      ctx.lineTo(31, -1.2);
      ctx.lineTo(27, 2.8);
      ctx.lineTo(15, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.weaponId === 'pistol') {
      ctx.translate(6 - recoil, 8);
      ctx.rotate(-0.08);
      ctx.fillStyle = '#68744b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-4, -3.5, 11, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c89b76';
      ctx.beginPath();
      ctx.roundRect(5, -3, 7, 5.8, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b2e29';
      ctx.beginPath();
      ctx.arc(12.5, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Silenced 9mm slide + suppressor
      ctx.fillStyle = '#31373a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.fillRect(11, -3.2, 13, 5.6);
      ctx.strokeRect(11, -3.2, 13, 5.6);
      ctx.fillStyle = '#1b1f22';
      ctx.fillRect(24, -2.4, 11, 4.0);
      ctx.strokeRect(24, -2.4, 11, 4.0);
      if (p.muzzleFlashTimer > 0) {
        this.drawMuzzleFlash(ctx, 37, -0.4, 9, '#fef08a');
      }
    } else if (p.weaponId === 'shotgun') {
      ctx.translate(4 - recoil * 1.4, 6);
      ctx.rotate(-0.04);
      ctx.fillStyle = '#68744b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-4, -3.5, 11, 7, 3);
      ctx.fill();
      ctx.stroke();
      // Shotgun stock, receiver, wooden pump & twin barrel
      ctx.fillStyle = '#7c4e29';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.fillRect(2, -3, 9, 5.5);
      ctx.strokeRect(2, -3, 9, 5.5);
      ctx.fillStyle = '#2d3235';
      ctx.fillRect(11, -3.4, 12, 6.2);
      ctx.strokeRect(11, -3.4, 12, 6.2);
      ctx.fillStyle = '#474f54';
      ctx.fillRect(23, -2.5, 15, 4.4);
      ctx.strokeRect(23, -2.5, 15, 4.4);
      ctx.fillStyle = '#925d32';
      ctx.fillRect(24, -3.6, 8, 6.4);
      ctx.strokeRect(24, -3.6, 8, 6.4);
      if (p.muzzleFlashTimer > 0) {
        this.drawMuzzleFlash(ctx, 41, -0.3, 18, '#fb923c');
      }
    } else {
      // Tactical Assault Rifle (AK-47 silhouette)
      ctx.translate(4 - recoil, 6);
      ctx.rotate(-0.04);
      ctx.fillStyle = '#68744b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-4, -3.5, 11, 7, 3);
      ctx.fill();
      ctx.stroke();
      // Stock + receiver + angled mag + handguard + long barrel
      ctx.fillStyle = '#7c4c28';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.fillRect(1, -2.8, 9, 5);
      ctx.strokeRect(1, -2.8, 9, 5);
      ctx.fillStyle = '#272c2e';
      ctx.fillRect(10, -3.5, 13, 6.4);
      ctx.strokeRect(10, -3.5, 13, 6.4);
      // Curved magazine jutting subtly
      ctx.fillStyle = '#1b1f21';
      ctx.fillRect(16, 2.5, 5, 5.5);
      ctx.strokeRect(16, 2.5, 5, 5.5);
      // Handguard & barrel
      ctx.fillStyle = '#8b572e';
      ctx.fillRect(23, -3.0, 9, 5.4);
      ctx.strokeRect(23, -3.0, 9, 5.4);
      ctx.fillStyle = '#383f42';
      ctx.fillRect(32, -2.0, 10, 3.4);
      ctx.strokeRect(32, -2.0, 10, 3.4);
      if (p.muzzleFlashTimer > 0) {
        this.drawMuzzleFlash(ctx, 44, -0.3, 14, '#fde047');
      }
    }
    ctx.restore();

    // Olive tactical vest
    ctx.fillStyle = p.hitFlash > 0 ? '#f87171' : '#6d7a50';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head + olive cap
    ctx.fillStyle = '#cfa37e';
    ctx.beginPath();
    ctx.arc(2.5, 0, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#475038';
    ctx.beginPath();
    ctx.arc(1.2, 0, 8.2, Math.PI * 0.42, Math.PI * 1.58);
    ctx.lineTo(7, -6.5);
    ctx.quadraticCurveTo(13, 0, 7, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Reload progress arc directly over player when reloading a gun
    if (p.reloadTimer > 0 && p.reloadDuration > 0) {
      const progress = 1 - p.reloadTimer / p.reloadDuration;
      ctx.save();
      ctx.translate(p.x, p.y - 28);
      ctx.fillStyle = 'rgba(18, 22, 18, 0.88)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-20, -6, 40, 8, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-18, -4, Math.max(2, 36 * progress), 4);
      ctx.restore();
    }
  }

  private drawMuzzleFlash(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const spikes = 7;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? r * (i === 0 ? 1.4 : 1) : r * 0.42;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBullet(ctx: CanvasRenderingContext2D, b: BulletEntity): void {
    const ang = Math.atan2(b.vy, b.vx);
    const tailLen = b.weaponId === 'shotgun' ? 22 : b.weaponId === 'rifle' ? 34 : 26;
    const tx = b.x - Math.cos(ang) * tailLen;
    const ty = b.y - Math.sin(ang) * tailLen;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(16, 18, 16, 0.65)';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAmmoDrop(ctx: CanvasRenderingContext2D, drop: AmmoDropEntity, time: number): void {
    const bob = Math.sin(time * 5 + drop.id) * 2;
    ctx.save();
    ctx.translate(drop.x, drop.y + bob);

    ctx.fillStyle = 'rgba(10, 12, 10, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 9 - bob, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (drop.kind === 'medkit') {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-10, -8, 20, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-2.5, -5.5, 5, 11);
      ctx.fillRect(-5.5, -2.5, 11, 5);
    } else {
      ctx.fillStyle = '#4d6b2d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-11, -8, 22, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-7, -3.5, 3.5, 7);
      ctx.fillRect(-1.8, -3.5, 3.5, 7);
      ctx.fillRect(3.4, -3.5, 3.5, 7);
    }
    ctx.restore();
  }

  private drawZombieHealthBar(ctx: CanvasRenderingContext2D, z: ZombieEntity): void {
    if (z.hp >= z.maxHp) return;
    const ratio = Math.max(0, z.hp / z.maxHp);
    const barW = z.archetype === 'brute' ? 38 : 28;
    const bx = z.x - barW * 0.5;
    const by = z.y - z.radius - 13;

    ctx.save();
    ctx.fillStyle = '#141614';
    ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, 7);
    ctx.fillStyle = '#3f2020';
    ctx.fillRect(bx, by, barW, 4);
    ctx.fillStyle = ratio > 0.45 ? '#ef4444' : '#f97316';
    ctx.fillRect(bx, by, Math.max(2, barW * ratio), 4);
    ctx.restore();
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: ZombieEntity, time: number): void {
    const isDead = z.state === 'dead' || z.state === 'dying';
    const isMoving = Math.hypot(z.vx, z.vy) > 6;
    const shuffle = isMoving && !isDead ? Math.sin(z.walkCycle * 8.5) : Math.sin(time * 2 + z.id) * 0.15;
    const scale = z.archetype === 'brute' ? 1.42 : z.archetype === 'runner' ? 1.08 : 1.16;

    ctx.save();
    ctx.translate(z.x, z.y);

    if (isDead) {
      const fade = z.state === 'dead' ? 0.42 : Math.max(0.42, 1 - z.dyingTimer * 1.1);
      ctx.globalAlpha = fade;
      ctx.rotate(z.deathAngle);
      ctx.scale(scale * 1.08, scale * 0.78);
    } else {
      ctx.fillStyle = 'rgba(10, 12, 10, 0.46)';
      ctx.beginPath();
      ctx.ellipse(2, 6, 16 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(z.angle);
      ctx.scale(scale, scale);
    }

    const shirtColor =
      z.hitFlash > 0
        ? '#ffffff'
        : z.archetype === 'brute'
          ? '#6f7758'
          : z.archetype === 'runner'
            ? '#525b52'
            : z.archetype === 'sweeper'
              ? '#b9bfb2'
              : '#cdd3c6';
    const skinColor = z.archetype === 'runner' ? '#8ea67f' : '#9fb294';

    // Jeans / feet
    ctx.fillStyle = '#465463';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(shuffle * 6.5, -6, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-shuffle * 6.5, 6, 6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outstretched grasping zombie arms
    const reach = z.state === 'chase' || z.attackWindup > 0 ? 19 : 16;
    const armSway = shuffle * 0.14;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(4, side * 11.5);
      ctx.rotate(side * -0.14 + armSway * side);
      ctx.fillStyle = shirtColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.roundRect(-3, -3.5, 9, 7, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.roundRect(4, -3, reach - 4, 5.8, 2.4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(reach, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Tattered blood-stained shirt
    ctx.fillStyle = shirtColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(-1, 0, 9.5, 13.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#821c20';
    ctx.beginPath();
    ctx.ellipse(2, -4, 4.2, 3.2, 0.3, 0, Math.PI * 2);
    ctx.ellipse(-2, 5, 3, 2.4, -0.4, 0, Math.PI * 2);
    ctx.fill();

    if (z.archetype === 'brute') {
      ctx.fillStyle = '#97f23a';
      ctx.strokeStyle = '#1b2c0c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-3, -9, 3.8, 0, Math.PI * 2);
      ctx.arc(-4, 8, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = skinColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(3.5, 0, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b3730';
    ctx.beginPath();
    ctx.arc(1.2, 0, 7.6, Math.PI * 0.55, Math.PI * 1.45);
    ctx.closePath();
    ctx.fill();

    if (!isDead && (z.state === 'chase' || z.state === 'alert')) {
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(9, -3, 1.8, 0, Math.PI * 2);
      ctx.arc(9, 3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!isDead && z.attackWindup > 0) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + z.attackWindup * 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawZombieStatusBadge(ctx: CanvasRenderingContext2D, z: ZombieEntity, time: number): void {
    if (z.state !== 'alert' && z.state !== 'chase' && z.state !== 'search' && z.alertProgress <= 0.05) {
      return;
    }

    const bx = z.x;
    const by = z.y - z.radius - 20 + Math.sin(time * 10) * 1.5;

    ctx.save();
    ctx.translate(bx, by);
    const isRed = z.state === 'chase' || z.state === 'alert';
    ctx.fillStyle = isRed ? '#dc2626' : '#d97706';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isRed ? '!' : '?', 0, 1);
    ctx.restore();
  }

  private drawSlashArc(ctx: CanvasRenderingContext2D, s: SlashArcEffect): void {
    const progress = 1 - s.life / s.maxLife;
    const alpha = Math.max(0, 1 - progress * 1.05);

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.globalAlpha = alpha;

    ctx.strokeStyle = '#ef233c';
    ctx.lineWidth = 11 * (1 - progress * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius + progress * 8, -1.15, 1.05);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6 * (1 - progress * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius + progress * 6, -1.05, 0.95);
    ctx.stroke();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const t = Math.max(0, p.life / p.maxLife);

      ctx.save();
      ctx.globalAlpha = p.alpha * t;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.8 - t * 0.8), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'shell') {
        ctx.translate(p.x, p.y);
        ctx.rotate((p.angle ?? 0) + (1 - t) * 7);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1;
        ctx.fillRect(-p.size * 0.7, -p.size * 0.35, p.size * 1.4, p.size * 0.7);
        ctx.strokeRect(-p.size * 0.7, -p.size * 0.35, p.size * 1.4, p.size * 0.7);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
        ctx.fill();
        if (p.outline) {
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private drawFloatingCallout(ctx: CanvasRenderingContext2D, c: FloatingCallout): void {
    const progress = 1 - c.life / c.maxLife;
    const alpha = progress < 0.72 ? 1 : Math.max(0, 1 - (progress - 0.72) / 0.28);
    const scale = progress < 0.14 ? 0.75 + (progress / 0.14) * 0.35 : 1.0;

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '800 22px "Chakra Petch", sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#101210';
    ctx.strokeText(c.primaryText, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.primaryText, 0, 0);

    if (c.subText) {
      ctx.font = '800 15px "Chakra Petch", sans-serif';
      ctx.lineWidth = 4.5;
      ctx.strokeText(c.subText, 0, 21);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(c.subText, 0, 21);
    }
    ctx.restore();
  }

  /**
   * Compact comic-framed Open-World Agege, Lagos Radar Minimap.
   * Projects live streets, railway line, buildings, zombies, and player heading.
   */
  private drawAgegeMinimap(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    _viewportH: number,
    stage: StageDefinition,
    player: PlayerEntity,
    zombies: ZombieEntity[],
    time: number
  ): void {
    const compact = viewportW < 520;
    const mapW = compact ? 92 : 126;
    const mapH = Math.round(mapW * (stage.height / stage.width));
    const mx = compact ? 12 : 16;
    const my = compact ? 66 : 70;
    const sx = mapW / stage.width;
    const sy = mapH / stage.height;

    ctx.save();
    ctx.translate(mx, my);

    // Comic metallic frame
    ctx.fillStyle = 'rgba(20, 24, 20, 0.90)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-2, -2, mapW + 4, mapH + 18, 6);
    ctx.fill();
    ctx.stroke();

    // Inner map backdrop
    ctx.fillStyle = '#333832';
    ctx.fillRect(0, 0, mapW, mapH);

    // Roads
    ctx.fillStyle = '#535852';
    for (let i = 0; i < stage.roads.length; i++) {
      const r = stage.roads[i];
      ctx.fillRect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);
    }

    // Railway line
    ctx.strokeStyle = '#c9b46c';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < stage.railways.length; i++) {
      const tr = stage.railways[i];
      ctx.beginPath();
      ctx.moveTo(tr.x1 * sx, tr.y * sy);
      ctx.lineTo(tr.x2 * sx, tr.y * sy);
      ctx.stroke();
    }

    // Buildings & Danfo buses
    for (let i = 0; i < stage.obstacles.length; i++) {
      const o = stage.obstacles[i];
      if (o.id.startsWith('ag-')) continue; // skip perimeter walls
      ctx.fillStyle = o.kind === 'danfo' ? '#d4a626' : o.kind === 'railcar' ? '#6c8778' : '#7a6554';
      ctx.fillRect(o.x * sx, o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy));
    }

    // Live zombie dots (yellow-green patrolling, crimson alerted/chasing)
    const pulse = 0.75 + 0.25 * Math.sin(time * 8);
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.state === 'dead' || z.state === 'dying') continue;
      const alerted = z.state === 'alert' || z.state === 'chase';
      ctx.fillStyle = alerted ? '#ef4444' : '#d4ea6e';
      ctx.beginPath();
      ctx.arc(z.x * sx, z.y * sy, alerted ? 3.2 * pulse : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player directional triangle
    ctx.save();
    ctx.translate(player.x * sx, player.y * sy);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#a3e635';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(5.5, 0);
    ctx.lineTo(-4, -3.5);
    ctx.lineTo(-2.2, 0);
    ctx.lineTo(-4, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Footer label inside frame
    ctx.font = '700 9px "Chakra Petch", sans-serif';
    ctx.fillStyle = '#c8d0c2';
    ctx.textAlign = 'center';
    ctx.fillText('AGEGE MAP', mapW * 0.5, mapH + 10.5);

    ctx.restore();
  }
}
