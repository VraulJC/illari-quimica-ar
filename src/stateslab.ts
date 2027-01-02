import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, buildStand, buildThermometer, buildTube, buildWatchGlass, grains, type Pose, ROD, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Beaker, Bottle, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { buildTripod } from './mixlab';
import { buildIce } from './solubilitylab';
import {
  COLD, CURVE_RACK, CURVE_SLOTS, curve, curveName, type CurveRun, type CurveToolId, type FlaskId, IODINE_RACK, IODINE_SLOTS, iodineName, type IodineRun, type IodineToolId, kpa, LENS_RACK, LENS_SLOTS, lensName,
  type LensRun, type LensToolId, MELT_RACK, meltName, type MeltRun, meltSlots, type MeltToolId, type Phase, PHASE_NAMES, PHASES, VACUUM_RACK, VACUUM_SLOTS, vacuumName, type VacuumRun, type VacuumToolId,
} from './states';

const { lerp, clamp } = THREE.MathUtils;
const columns = <T extends { id: string; name: string }>(slots: T[]) => slots.map((s, i) => ({ ...s, column: i - 1 }));
const plain = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const water = () => new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false });
const salt = () => new Bottle({ label: 'NaCl', color: new THREE.Color(0xf7f8fa), opacity: 1, plastic: false });
const unprinted = (beaker: Beaker) => { for (const part of beaker.group.children) if (part.renderOrder === 6) part.visible = false; };
const blank = (map?: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false });

/** Trípode con mechero debajo. */
const TRIPOD = 0.62;
const BURNER = 0.42;
function flicker(flame: THREE.Object3D, on: boolean, time: number, size = 1): void {
  flame.visible = on;
  flame.scale.set(size, size * (1 + 0.08 * Math.sin(time * 31)), size);
}

// ---------- Curva de calentamiento ----------

class Graph {
  readonly object: THREE.Mesh;
  private readonly map: THREE.CanvasTexture;
  private key = '';
  constructor(width: number, height: number) {
    this.map = paint(1024, Math.round((1024 * height) / width), () => {});
    this.object = mesh(new THREE.PlaneGeometry(width, height), blank(this.map));
  }
  show(heat: number, measured: boolean): void {
    const key = heat.toFixed(3) + measured;
    if (key === this.key) return;
    this.key = key;
    const canvas = this.map.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const { width: w, height: h } = canvas;
    const x = (q: number) => 190 + q * (w - 250);
    const y = (t: number) => h - 120 - ((t - COLD) / 125) * (h - 170);
    ctx.fillStyle = '#1b2f6e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.font = `700 64px ${FONT}`;
    for (const t of [0, 50, 100]) {
      ctx.fillStyle = '#c3d2dc';
      ctx.fillRect(x(0), y(t) - 2, x(1) - x(0), 4);
      ctx.fillStyle = '#1b2f6e';
      ctx.fillText(`${t}°`, 172, y(t));
    }
    ctx.fillStyle = '#1b2f6e';
    ctx.fillRect(x(0) - 4, 40, 7, y(COLD) - 40);
    ctx.fillRect(x(0) - 4, y(COLD), x(1) - x(0), 7);
    ctx.textAlign = 'center';
    ctx.fillText('Calor recibido →', (x(0) + x(1)) / 2, h - 62);
    if (!measured) { this.map.needsUpdate = true; return; }
    ctx.strokeStyle = ctx.fillStyle = '#d3273a';
    ctx.textAlign = 'left';
    ctx.font = `700 118px ${FONT}`;
    ctx.fillText(`${curve(heat).toFixed(0).replace('-', '−')} °C`, x(0) + 36, y(76));
    ctx.lineWidth = 15;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (let q = 0; q <= heat; q += 0.005) ctx.lineTo(x(q), y(curve(q)));
    ctx.lineTo(x(heat), y(curve(heat)));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(heat), y(curve(heat)), 20, 0, Math.PI * 2);
    ctx.fill();
    this.map.needsUpdate = true;
  }
}

const POT = { x: -1.22, scale: 0.86 };

export class CurveLab extends WorkBench<CurveRun> {
  private readonly pot = new Beaker();
  private readonly cubes = new THREE.Group();
  private readonly graph = new Graph(2.42, 1.62);
  private readonly flame = buildFlame();
  private readonly fizz = new Bubbles();
  private readonly steam = new Bubbles();
  private readonly column: THREE.Mesh;

  constructor(renderer: THREE.WebGLRenderer, practice: () => CurveRun) {
    super(renderer, practice, columns(CURVE_SLOTS));
    unprinted(this.pot);
    this.pot.group.scale.setScalar(POT.scale);
    this.pot.group.position.set(POT.x, TRIPOD, Z);
    const ice = new THREE.MeshStandardMaterial({ color: 0xd8f0fb, roughness: 0.15, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 9; i++) {
      const cube = mesh(new THREE.BoxGeometry(0.27, 0.27, 0.27), ice, 3);
      const a = (i % 3) * 2.1 + Math.floor(i / 3) * 0.9;
      cube.position.set(Math.cos(a) * 0.24, 0.2 + Math.floor(i / 3) * 0.25, Math.sin(a) * 0.24);
      cube.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      this.cubes.add(cube);
    }
    this.pot.group.add(this.cubes);
    const tripod = buildTripod(TRIPOD);
    tripod.position.set(POT.x, 0, Z);
    this.flame.position.set(POT.x, BURNER - 0.04, Z);
    this.graph.object.position.set(0.7, 1.28, -0.3);
    this.bench.add(tripod, this.pot.group, this.flame, this.fizz.mesh, this.steam.mesh, this.graph.object);
    const { object, column } = buildThermometer();
    this.column = column;
    for (const id of CURVE_RACK) {
      const name = curveName(id);
      if (id === 'hielo') this.addTool({ id, object: buildIce(), base: 0.33, heldScale: 1 }, name);
      else if (id === 'termometro') this.addTool({ id, object, base: ROD * 0.34, scale: 0.68, heldScale: 1 }, name);
      else if (id === 'agua') this.addBottle(id, water(), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else this.addEquipment(id, id, name, id === 'mechero' ? 'retira' : undefined);
    }
    for (const [id, text, x] of [['derrite', '0\u00a0°C', 0.1], ['hierve', '100\u00a0°C', 1.3]] as const) {
      const back = mesh(new THREE.BoxGeometry(0.86, 0.44, 0.08), plain(0xd3273a, 0.5));
      back.position.y = 0.22;
      back.castShadow = true;
      const plate = buildPlate(text, 0.76, 0.32, 110);
      plate.position.set(0, 0.22, 0.05);
      this.addProduct({ id, object: new THREE.Group().add(back, plate), bench: new THREE.Vector3(x, 0, Z + 0.1), base: 0, middle: 0.22, scale: 1, storedScale: 1 });
    }
  }
  protected home(tool: Tool, run: CurveRun): number | 'mesa' { return tool.id === 'termometro' && run.measured ? 'mesa' : CURVE_RACK.indexOf(tool.id as CurveToolId); }
  protected targetX(): number { return POT.x; }
  protected pose(tool: Tool, run: CurveRun, active: boolean): Pose | null {
    if (tool.id === 'termometro') return active || run.measured ? this.on(POT.x + 0.3, TRIPOD + 0.08 + ROD / 2, 0, 1, Z + 0.1) : null;
    if (!active) return null;
    return tool.id === 'mechero' ? this.on(POT.x, BURNER / 2, 0, BURNER) : tool.id === 'hielo' ? this.on(POT.x, TRIPOD + 1.32 - run.ice * 0.3, 0, 0.8) : null;
  }
  protected updateBench(run: CurveRun, dt: number): void {
    const left = 1 - run.melted;
    this.tool('hielo').object.visible &&= !(run.active === 'hielo' && run.ice > 0.5);
    this.cubes.children.forEach((c, i) => {
      c.visible = run.ice > 0.4 + i * 0.06 && left > 0.03;
      c.scale.setScalar(Math.cbrt(Math.max(left, 0.001)));
      c.position.y = lerp(0.24 + (i % 3) * 0.02 + Math.floor(i / 3) * 0.1, 0.2 + Math.floor(i / 3) * 0.25, left) + (left < 1 ? Math.sin(this.time * 2 + i) * 0.01 : 0);
    });
    this.pot.setLiquid(WATERY, 0.5, WATERY);
    if (run.boiling) this.pot.disturb(0.5);
    const gone = Math.max(0, (run.heat - 0.72) / 0.28) * 0.14;
    this.pot.update(dt, run.ice ? run.melted * 0.62 - gone : 0, 0);
    this.column.scale.y = 0.14 + ((run.temperature - COLD) / 120) * 0.85;
    flicker(this.flame, run.heating, this.time);
    const top = TRIPOD + this.pot.surfaceY * POT.scale;
    this.fizz.show(new THREE.Vector3(POT.x, TRIPOD + 0.1, Z), 0.36, top - TRIPOD - 0.1, this.time * 1.4, run.boiling ? 1 : run.heating && run.temperature > 75 ? 0.25 : 0);
    this.steam.show(new THREE.Vector3(POT.x, TRIPOD + 0.95, Z), 0.3, 0.5, this.time * 0.6, run.boiling ? 0.6 : 0);
    this.graph.show(run.heat, run.measured);
    for (const p of this.products) p.object.visible = run.ready;
  }
}

// ---------- Superlupa ----------

/** Círculo con las partículas en movimiento. */
class View {
  readonly object: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly map = paint(256, 256, () => {});
  private readonly dots: { x: number; y: number; vx: number; vy: number }[];
  constructor(private readonly phase: Phase) {
    this.object = new THREE.Mesh(new THREE.CircleGeometry(0.54, 48), blank(this.map));
    this.object.renderOrder = 5;
    const many = phase === 'gas' ? 9 : phase === 'liquido' ? 62 : 0;
    this.dots = Array.from({ length: many }, (_, i) => {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.5) / many) * 112;
      const speed = phase === 'gas' ? 190 : 34;
      return { x: 128 + Math.cos(a) * r, y: 128 + Math.sin(a) * r, vx: Math.cos(i * 1.7) * speed, vy: Math.sin(i * 1.7) * speed };
    });
    if (phase === 'solido') for (let row = 0; row < 9; row++) for (let i = 0; i < 9; i++) this.dots.push({ x: 12 + i * 29 + (row % 2) * 14.5, y: 27 + row * 25.2, vx: 0, vy: 0 });
  }
  show(amount: number, time: number, dt: number): void {
    this.object.visible = amount > 0.02;
    if (!this.object.visible) return;
    this.object.scale.setScalar(Math.min(1, amount * 2.5));
    const step = Math.min(dt, 0.04);
    const { dots, phase } = this;
    if (phase !== 'solido') {
      for (const d of dots) {
        d.x += d.vx * step;
        d.y += d.vy * step;
        const [dx, dy] = [d.x - 128, d.y - 128];
        const far = Math.hypot(dx, dy);
        if (far > 116) {
          const out = (d.vx * dx + d.vy * dy) / far;
          if (out > 0) { d.vx -= (2 * out * dx) / far; d.vy -= (2 * out * dy) / far; }
          d.x = 128 + (dx / far) * 116;
          d.y = 128 + (dy / far) * 116;
        }
      }
      // Las del líquido se empujan: ninguna pasa sobre otra.
      if (phase === 'liquido') for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
        const [a, b] = [dots[i], dots[j]];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const gap = Math.hypot(dx, dy) || 1;
        if (gap >= 26) continue;
        const push = (26 - gap) / 2 / gap;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
    }
    const ctx = (this.map.image as HTMLCanvasElement).getContext('2d')!;
    ctx.fillStyle = '#eaf4fb';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#2f6fd0';
    ctx.strokeStyle = '#14225a';
    ctx.lineWidth = 2.5;
    dots.forEach((d, i) => {
      const shake = phase === 'solido' ? 1.8 : 0;
      ctx.beginPath();
      ctx.arc(d.x + Math.sin(time * 23 + i * 2.1) * shake, d.y + Math.cos(time * 27 + i * 1.3) * shake, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    this.map.needsUpdate = true;
  }
}

const JARS: Record<Phase, number> = { solido: -1.3, liquido: 0, gas: 1.3 };
const VIEW_Y = 1.58;

export function buildLens(): THREE.Group {
  const rim = mesh(new THREE.TorusGeometry(0.56, 0.045, 14, 56), new THREE.MeshStandardMaterial({ color: 0xc99a3c, metalness: 0.6, roughness: 0.3 }), 7);
  const pane = mesh(new THREE.CircleGeometry(0.55, 48), new THREE.MeshBasicMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0.16, depthWrite: false }), 6);
  const handle = mesh(new THREE.CapsuleGeometry(0.07, 0.5, 8, 20), plain(0x2b1d14, 0.5), 7);
  handle.position.set(0.63, -0.63, 0);
  handle.rotation.z = Math.PI / 4;
  rim.castShadow = true;
  return new THREE.Group().add(rim, pane, handle);
}

export class LensLab extends WorkBench<LensRun> {
  private readonly views: Record<Phase, View>;
  constructor(renderer: THREE.WebGLRenderer, practice: () => LensRun) {
    super(renderer, practice, columns(LENS_SLOTS));
    for (const id of LENS_RACK) {
      const name = lensName(id);
      if (id === 'lupa') this.addTool({ id, object: buildLens(), base: 0.43, scale: 0.55, heldScale: 0.8 }, name);
      else if (id === 'agua') this.addBottle(id, water(), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name);
    }
    this.views = Object.fromEntries(PHASES.map((p) => [p, new View(p)])) as unknown as Record<Phase, View>;
    for (const phase of PHASES) {
      const { object, fill } = buildTube(0.33, 0.78);
      fill.visible = phase === 'liquido';
      fill.scale.y = 0.45;
      const cap = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 36), plain(0x1d5fa8, 0.45), 5);
      cap.position.y = 0.84;
      const plate = buildPlate(PHASE_NAMES[phase], 0.72, 0.24, 92);
      plate.position.set(0, 0.13, 0.42);
      const jar = new THREE.Group().add(object, cap, plate);
      if (phase === 'solido') {
        const ice = buildIce();
        ice.scale.setScalar(0.62);
        ice.position.y = 0.37;
        jar.add(ice);
      }
      this.addProduct({ id: phase, object: jar, bench: new THREE.Vector3(JARS[phase], 0, Z), base: 0, middle: 0.45, scale: 1, storedScale: 0.85 });
      this.views[phase].object.position.set(JARS[phase], VIEW_Y, -0.15);
      this.bench.add(this.views[phase].object);
    }
  }
  protected home(tool: Tool): number { return LENS_RACK.indexOf(tool.id as LensToolId); }
  /** Para las pruebas, `mesa-solido`, etc. */
  protected targetX(tool: string | null): number { const run = this.practice(); return JARS[tool as Phase] ?? JARS[run.active ? run.at : run.near]; }
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = PHASES.reduce((best, p) => (Math.abs(JARS[p] - at.x) < Math.abs(JARS[best] - at.x) ? p : best));
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    this.reach = 0.55;
    super.update(dt);
  }
  protected pose(tool: Tool, run: LensRun, active: boolean): Pose | null { return active && tool.id === 'lupa' ? this.on(JARS[run.at], VIEW_Y, 0, 1, -0.1) : null; }
  protected updateBench(run: LensRun, dt: number): void { for (const p of PHASES) this.views[p].show(run.stored.has(p) ? 0 : run.seen[p], this.time, dt); }
}

// ---------- Yodo ----------

const CUP = { x: -0.1, scale: 0.9 };
const IODINE = new THREE.Color(0x2d2a38);

/** Vidrio de reloj con hielo encima; los cristales crecen por debajo. */
class ColdGlass {
  readonly object = new THREE.Group();
  private readonly crystals = new THREE.Group();
  constructor(texture: THREE.Texture) {
    const { object, heap } = buildWatchGlass(texture);
    heap.visible = false;
    object.scale.setScalar(1.36);
    const ice = buildIce();
    ice.scale.setScalar(0.56);
    ice.position.y = 0.25;
    const shiny = new THREE.MeshStandardMaterial({ color: 0x3a3550, metalness: 0.55, roughness: 0.28, flatShading: true });
    for (let i = 0; i < 60; i++) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 + (i % 4) * 0.014), shiny);
      const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / 60) * 0.42];
      crystal.position.set(Math.cos(a) * r, -0.05 + r * r * 0.5, Math.sin(a) * r);
      crystal.scale.y = 1.7;
      crystal.rotation.set(i, i * 2, i * 0.6);
      this.crystals.add(crystal);
    }
    this.object.add(object, ice, this.crystals);
  }
  grow(extent: number): void {
    this.crystals.children.forEach((c, i) => { const k = clamp(extent * 1.8 - (i % 12) / 15, 0, 1); c.visible = k > 0.02; c.scale.set(k, k * 1.7, k); });
  }
}

export class IodineLab extends WorkBench<IodineRun> {
  private readonly cup = new Beaker();
  private readonly solid = new THREE.Group();
  private readonly vapor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly wisps = new Bubbles();
  private readonly flame = buildFlame();
  private readonly covers: [ColdGlass, ColdGlass];

  constructor(renderer: THREE.WebGLRenderer, practice: () => IodineRun) {
    super(renderer, practice, columns(IODINE_SLOTS));
    const texture = grains();
    unprinted(this.cup);
    this.cup.group.scale.setScalar(CUP.scale);
    this.cup.group.position.set(CUP.x, TRIPOD, Z);
    const gray = new THREE.MeshStandardMaterial({ color: 0x4a4560, metalness: 0.6, roughness: 0.3, flatShading: true });
    for (let i = 0; i < 46; i++) {
      const bit = new THREE.Mesh(new THREE.OctahedronGeometry(0.05 + (i % 4) * 0.014), gray);
      const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / 46) * 0.4];
      bit.position.set(Math.cos(a) * r, 0.1 + (i % 3) * 0.035, Math.sin(a) * r);
      bit.rotation.set(i, i * 1.7, i * 0.5);
      this.solid.add(bit);
    }
    this.vapor = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.02, 48), new THREE.MeshBasicMaterial({
      map: paint(8, 128, (ctx) => { const g = ctx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,1)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 128); }),
      color: 0x9b3fc4, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    }), 3) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    this.vapor.position.y = 0.58;
    (this.wisps.mesh.material as THREE.MeshBasicMaterial).color.set(0xd08af0);
    this.cup.group.add(this.solid, this.vapor);
    const tripod = buildTripod(TRIPOD);
    tripod.position.set(CUP.x, 0, Z);
    this.flame.position.set(CUP.x, BURNER - 0.04, Z);
    this.bench.add(tripod, this.cup.group, this.flame, this.wisps.mesh);
    this.covers = [new ColdGlass(texture), new ColdGlass(texture)];
    for (const id of IODINE_RACK) {
      const name = id === 'vidrio' ? 'Vidrio con\u00a0hielo' : iodineName(id);
      if (id === 'yodo') this.addBottle(id, new Bottle({ label: 'I₂', color: IODINE, opacity: 1, plastic: false }), name);
      else if (id === 'vidrio') this.addTool({ id, object: this.covers[0].object, middle: 0.25, base: 0.05, scale: 0.9, heldScale: 1 }, name);
      else if (id === 'agua') this.addBottle(id, water(), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name, id === 'mechero' ? 'retira' : undefined);
    }
    this.addProduct({ id: 'sublima', object: this.covers[1].object, bench: new THREE.Vector3(CUP.x, TRIPOD + 1.22 * CUP.scale, Z), base: 0.12, middle: 0.2, scale: 1, storedScale: 0.8 });
  }
  protected home(tool: Tool, run: IodineRun): number | 'mesa' | null { return tool.id === 'vidrio' && run.covered ? (run.ready ? null : 'mesa') : IODINE_RACK.indexOf(tool.id as IodineToolId); }
  protected targetX(): number { return CUP.x; }
  protected pose(tool: Tool, run: IodineRun, active: boolean): Pose | null {
    if (tool.id === 'vidrio') return active || run.covered ? this.on(CUP.x, TRIPOD + 1.22 * CUP.scale) : null;
    if (!active) return null;
    return tool.id === 'mechero' ? this.on(CUP.x, BURNER / 2, 0, BURNER) : tool.id === 'yodo' ? this.on(CUP.x + 0.62, TRIPOD + 1.5, 1.78, 0.94) : null;
  }
  protected updateBench(run: IodineRun, dt: number): void {
    const left = run.iodine * (1 - run.extent);
    this.solid.children.forEach((c, i) => { const k = clamp(left * 46 - i, 0, 1); c.visible = k > 0; c.scale.setScalar(k); });
    this.cup.update(dt, 0, 0);
    const thick = run.covered ? clamp((run.warm - 0.3) / 0.4, 0, 1) * (run.extent < 1 ? 1 : run.warm) : 0;
    this.vapor.visible = thick > 0.01;
    this.vapor.material.opacity = thick * 0.5;
    this.wisps.show(new THREE.Vector3(CUP.x, TRIPOD + 0.2, Z), 0.36, 0.85, this.time * 0.5, run.extent < 1 ? thick * 0.7 : 0);
    for (const cover of this.covers) cover.grow(run.extent);
    this.products[0].object.visible = run.ready;
    flicker(this.flame, run.heating, this.time, 0.75);
    if (run.active === 'yodo') {
      const from = this.mouth('yodo', CUP.x);
      if (from) this.stream.show(from, this.bench.position.y + TRIPOD + 0.15, -0.3, IODINE, 1, this.time);
    }
    const state = run.extent >= 1 ? 'arriba,\u00a0sólido' : thick > 0.5 ? 'vapor\u00a0violeta' : run.iodine >= 1 ? 'sólido' : undefined;
    this.sign('Yodo:', state, 1.28, 1.3);
  }
}

// ---------- Punto de fusión ----------

const BATH = { x: -1.05, scale: 1.1 };
const TUBE_AT = { dx: -0.16, r: 0.24, tall: 1.3, y: TRIPOD + 0.16 };
const KNOB_X = 0.14;
const PAD_X = 1.3;

/** Hoja donde se anota, con un botón. */
class Sheet {
  readonly object = new THREE.Group();
  private readonly map = paint(640, 560, () => {});
  private key = '';
  constructor() {
    const cover = mesh(new THREE.BoxGeometry(1.36, 1.2, 0.06), plain(0x1b2f6e, 0.7));
    cover.castShadow = true;
    const page = mesh(new THREE.PlaneGeometry(1.28, 1.12), blank(this.map));
    page.position.z = 0.032;
    const lean = new THREE.Group().add(cover, page);
    lean.position.y = 0.6;
    lean.rotation.x = -0.1;
    this.object.add(lean);
  }
  show(title: string, value: string, lit: boolean): void {
    const key = title + value + lit;
    if (key === this.key) return;
    this.key = key;
    const ctx = (this.map.image as HTMLCanvasElement).getContext('2d')!;
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(0, 0, 640, 560);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b2f6e';
    ctx.font = `700 72px ${FONT}`;
    ctx.fillText(title, 320, 90, 580);
    ctx.fillStyle = '#08090c';
    ctx.font = `700 132px ${FONT}`;
    ctx.fillText(value, 320, 240, 580);
    ctx.fillStyle = lit ? '#e3a43c' : '#95b3b8';
    ctx.beginPath();
    ctx.roundRect(30, 380, 580, 150, 26);
    ctx.fill();
    ctx.fillStyle = '#08090c';
    ctx.font = `700 92px ${FONT}`;
    ctx.fillText('Anotar', 320, 460);
    this.map.needsUpdate = true;
  }
}

/** Tubo con la muestra, sólida o fundida. */
class Sample {
  readonly object = new THREE.Group();
  private readonly tube = buildTube(TUBE_AT.r, TUBE_AT.tall);
  private readonly heap: Solid;
  constructor(texture: THREE.Texture) {
    this.heap = buildSolid(texture, [[0, 0], [0.13, 0.02], [0.2, 0.1], [0.205, 0.38], [0.15, 0.46], [0, 0.5]]);
    this.heap.position.y = 0.03;
    this.tube.fill.material.color.set(0xf3e7a8);
    this.tube.fill.material.opacity = 0.7;
    this.object.add(this.heap, this.tube.object);
  }
  show(amount: number, melted: number): void {
    const solid = amount * (1 - melted);
    this.heap.visible = solid > 0.02;
    this.heap.scale.set(lerp(1, 0.72, melted), Math.max(0.01, amount * lerp(1, 0.3, melted)), lerp(1, 0.72, melted));
    this.tube.fill.visible = melted > 0.01;
    this.tube.fill.scale.y = 0.06 + 0.27 * Math.min(1, melted * 1.3);
  }
}

export class MeltLab extends WorkBench<MeltRun> {
  private readonly bath = new Beaker();
  private readonly samples: [Sample, Sample];
  private readonly flame = buildFlame();
  private readonly sheet = new Sheet();
  private readonly column: THREE.Mesh;
  private readonly modes: THREE.Object3D[];
  private readonly dial: THREE.Group;

  constructor(renderer: THREE.WebGLRenderer, practice: () => MeltRun) {
    super(renderer, practice, columns(meltSlots()));
    const texture = grains();
    unprinted(this.bath);
    this.bath.group.scale.setScalar(BATH.scale);
    this.bath.group.position.set(BATH.x, TRIPOD, Z);
    const tripod = buildTripod(TRIPOD);
    tripod.position.set(BATH.x, 0, Z);
    this.samples = [new Sample(texture), new Sample(texture)];
    const at = new THREE.Vector3(BATH.x + TUBE_AT.dx, TUBE_AT.y, Z);
    this.samples[0].object.position.copy(at);
    const stand = buildStand(-0.68, 2.1, TUBE_AT.y + 1.18, TUBE_AT.r + 0.03);
    stand.position.set(at.x, 0, Z - 0.02);
    this.flame.position.set(BATH.x, BURNER - 0.04, Z);
    this.bench.add(tripod, stand, this.samples[0].object, this.bath.group, this.flame);
    const { object, column } = buildThermometer();
    this.column = column;
    for (const id of MELT_RACK) {
      const name = meltName(id);
      if (id === 'muestra') this.addBottle(id, new Bottle({ label: '?', color: new THREE.Color(0xfaf8ef), opacity: 1, plastic: false }), name);
      else if (id === 'termometro') this.addTool({ id, object, base: ROD * 0.34, scale: 0.68, heldScale: 1 }, name);
      else if (id === 'agua') this.addBottle(id, water(), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else this.addEquipment(id, id as 'bagueta', name, id === 'mechero' ? 'retira' : undefined);
    }
    const box = mesh(new THREE.BoxGeometry(0.72, 0.98, 0.3), plain(0xe6e9ee, 0.5));
    box.position.set(0, 0.49, -0.18);
    box.castShadow = true;
    this.dial = new THREE.Group();
    const knob = mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.12, 40).rotateX(Math.PI / 2), plain(0x1d6fd0, 0.4));
    const mark = mesh(new THREE.BoxGeometry(0.05, 0.18, 0.03), plain(0xffffff, 0.5));
    mark.position.set(0, 0.09, 0.07);
    this.dial.add(knob, mark);
    this.dial.position.set(0, 0.34, 0.02);
    this.modes = ['Llama fuerte', 'Llama suave'].map((t) => { const p = buildPlate(t, 0.64, 0.36, 90); p.position.set(0, 0.77, 0.01); return p; });
    this.addTool({ id: 'llama', object: new THREE.Group().add(box, this.dial, ...this.modes), middle: 0.45, heldScale: 1, tap: true });
    this.addTool({ id: 'cuaderno', object: this.sheet.object, middle: 0.5, heldScale: 1, tap: true });
    this.addProduct({ id: 'muestra', object: this.samples[1].object, bench: at, base: 0, middle: 0.6, scale: 1, storedScale: 0.64 });
  }
  protected home(tool: Tool, run: MeltRun): number | 'mesa' { return tool.id === 'llama' || tool.id === 'cuaderno' || (tool.id === 'termometro' && run.measured) ? 'mesa' : MELT_RACK.indexOf(tool.id as MeltToolId); }
  protected override benchHome(tool: Tool): THREE.Vector3 { return new THREE.Vector3(tool.id === 'llama' ? KNOB_X : PAD_X, 0, Z); }
  protected targetX(tool: string | null): number { return tool === 'cuaderno' ? PAD_X : tool === 'llama' ? KNOB_X : BATH.x; }
  protected override carried(): string | null { const run = this.practice(); return run.ready ? run.sample : null; }
  protected pose(tool: Tool, run: MeltRun, active: boolean): Pose | null {
    if (tool.id === 'termometro') return active || run.measured ? this.on(BATH.x + 0.34, TRIPOD + 0.12 + ROD / 2, 0, 1, Z + 0.12) : null;
    if (!active) return null;
    return tool.id === 'mechero' ? this.on(BATH.x, BURNER / 2, 0, BURNER) : tool.id === 'muestra' ? this.on(BATH.x + TUBE_AT.dx + 0.56, TUBE_AT.y + TUBE_AT.tall + 0.26, 1.78, 0.9) : null;
  }
  protected updateBench(run: MeltRun, dt: number): void {
    for (const s of this.samples) s.show(run.amount, run.melted);
    this.samples[0].object.visible = !run.ready;
    this.products[0].object.visible = run.ready;
    this.bath.setLiquid(WATERY, 0.35, WATERY);
    this.bath.update(dt, 0.86, 0);
    this.column.scale.y = 0.14 + ((run.bath - COLD) / 120) * 0.85;
    flicker(this.flame, run.heating, this.time, run.strong ? 1.15 : 0.6);
    this.modes[0].visible = run.strong;
    this.modes[1].visible = !run.strong;
    this.dial.rotation.z += ((run.strong ? -0.9 : 0.9) - this.dial.rotation.z) * (1 - Math.exp(-dt * 12));
    this.sheet.show('Se fundió a', run.noted === null ? '– –' : `${run.noted.toFixed(1).replace('.', ',')} °C`, run.active === 'mechero' && run.melted > 0.03);
    if (run.active === 'muestra') {
      const from = this.mouth('muestra', BATH.x + TUBE_AT.dx);
      if (from) this.stream.show(from, this.bench.position.y + TUBE_AT.y + 0.2, -0.3, new THREE.Color(0xfaf8ef), 1, this.time);
    }
    this.sign('Agua:', run.measured ? `${run.bath.toFixed(1).replace('.', ',')}\u00a0°C` : undefined, 0.3, 1.2);
  }
}

// ---------- Bomba de vacío ----------

const FLASK_X = [-1, 1];
const FLASK = { r: 0.56, neck: 0.15, shoulder: 0.95, tall: 1.2, level: 0.45 };
const flaskRadius = (y: number) => lerp(FLASK.r, FLASK.neck, clamp((y - 0.1) / (FLASK.shoulder - 0.1), 0, 1));

function buildFlask(name: string): { object: THREE.Group; stopper: THREE.Group } {
  const { r, neck, shoulder, tall, level } = FLASK;
  const wall = [[0, 0], [r - 0.06, 0], [r, 0.05], [r, 0.1], [neck, shoulder], [neck, tall - 0.03], [neck + 0.04, tall], [neck - 0.01, tall]];
  const fill = mesh(new THREE.LatheGeometry(v2([[0, 0.02], [r - 0.08, 0.02], [r - 0.025, 0.07], [r - 0.025, 0.1], [flaskRadius(level) - 0.025, level], [0, level]]), 48), new THREE.MeshStandardMaterial({ color: 0xaed4e8, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false }), 3);
  const stopper = new THREE.Group();
  const cork = mesh(new THREE.CylinderGeometry(neck + 0.03, neck - 0.03, 0.2, 32), plain(0x2c2e36, 0.7), 6);
  cork.position.y = tall + 0.03;
  const pipe = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 16), plain(0xb4b8bf, 0.3), 6);
  pipe.position.y = tall + 0.2;
  stopper.add(cork, pipe);
  const plate = buildPlate(name, 0.95, 0.26, 96);
  plate.position.set(0, 0.16, r + 0.04);
  return { object: new THREE.Group().add(fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 56)), stopper, plate), stopper };
}

function buildPump(): { object: THREE.Group; rod: THREE.Group } {
  const body = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.62, 32), plain(0xc23a2c, 0.4));
  body.position.y = 0.45;
  const tip = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 20), plain(0x2c2e36));
  tip.position.y = 0.08;
  const rod = new THREE.Group();
  const stick = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 16), plain(0xb4b8bf, 0.3));
  stick.position.y = 0.86;
  const grip = mesh(new THREE.CapsuleGeometry(0.055, 0.34, 8, 18).rotateZ(Math.PI / 2), plain(0x2c2e36));
  grip.position.y = 1.06;
  rod.add(stick, grip);
  body.castShadow = true;
  return { object: new THREE.Group().add(body, tip, rod), rod };
}

export class VacuumLab extends WorkBench<VacuumRun> {
  private readonly flasks: ReturnType<typeof buildFlask>[] = [];
  private readonly fizz = [new Bubbles(), new Bubbles()];
  private readonly pump = buildPump();

  constructor(renderer: THREE.WebGLRenderer, practice: () => VacuumRun) {
    super(renderer, practice, columns(VACUUM_SLOTS));
    for (const id of VACUUM_RACK) {
      const name = id === 'bomba' ? 'Bomba de\u00a0vacío' : vacuumName(id);
      if (id === 'tapon') {
        const cork = mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.3, 36), plain(0x2c2e36, 0.7));
        cork.position.y = 0.15;
        const pipe = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 18), plain(0xb4b8bf, 0.3));
        pipe.position.y = 0.42;
        cork.castShadow = true;
        this.addTool({ id, object: new THREE.Group().add(cork, pipe), middle: 0.25, heldScale: 0.9 }, name);
      } else if (id === 'bomba') this.addTool({ id, object: this.pump.object, middle: 0.5, scale: 0.72, heldScale: 0.85 }, name);
      else if (id === 'agua') this.addBottle(id, water(), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else this.addEquipment(id, id, name);
    }
    for (const i of [0, 1]) {
      const flask = buildFlask(`Matraz\u00a0${'AB'[i]}`);
      this.flasks.push(flask);
      this.bench.add(this.fizz[i].mesh);
      this.addProduct({ id: String(i), object: flask.object, bench: new THREE.Vector3(FLASK_X[i], 0, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.64 });
    }
  }
  protected home(tool: Tool): number { return VACUUM_RACK.indexOf(tool.id as VacuumToolId); }
  /** Para las pruebas, `mesa-0` y `mesa-1` son los matraces. */
  protected targetX(tool: string | null): number { const run = this.practice(); return tool === '0' || tool === '1' ? FLASK_X[Number(tool)] : FLASK_X[run.active ? run.at : run.near]; }
  protected override carried(product: { id: string }): string | null { return this.practice().holds[Number(product.id)]; }
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near: FlaskId = at.x < (FLASK_X[0] + FLASK_X[1]) / 2 ? 0 : 1;
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    super.update(dt);
  }
  protected pose(tool: Tool, run: VacuumRun, active: boolean): Pose | null {
    if (!active) return null;
    return tool.id === 'tapon' ? this.on(FLASK_X[run.at], FLASK.tall + 0.02, 0, 0.7) : tool.id === 'bomba' ? this.on(FLASK_X[run.at], FLASK.tall + 0.22, 0, 0.72) : null;
  }
  protected updateBench(run: VacuumRun): void {
    this.pump.rod.position.y = run.active === 'bomba' ? 0.11 + Math.sin(this.time * 7) * 0.11 : 0;
    for (const i of [0, 1]) {
      this.flasks[i].stopper.visible = run.closed[i];
      const on = run.active === 'bomba' && run.at === i && run.boiling(i);
      this.fizz[i].show(new THREE.Vector3(FLASK_X[i], 0.05, Z), 0.38, FLASK.level - 0.04, this.time * 1.5, on ? 1 : 0);
      const mark = i ? '\u200b' : '';
      this.sign(`Agua${mark}`, `${run.warmth(i)}\u00a0°C`, FLASK_X[i] - 0.53, 0.7);
      this.sign(`Presión${mark}`, kpa(run.pressure[i]), FLASK_X[i] + 0.54, 0.8);
    }
  }
}
