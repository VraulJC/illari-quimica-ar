import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, grains, type Pose, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { Balance, PAN } from './densitylab';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, mesh, paint, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { Notebook } from './masslab';
import { buildTripod } from './mixlab';
import {
  CLIP_RACK, CLIP_SLOTS, clipPlate, type ClipRun, type ClipToolId, FORMULA_RACK, type FormulaItem, formulaSlots, type FormulaRun, formulaToolName, type FormulaToolId, LOAD, MOLAR, MOLAR_RACK, MOLAR_SLOTS,
  type MolarId, molarName, type MolarRun, MOLARS, type MolarToolId,
} from './mole';

const { smoothstep } = THREE.MathUtils;
const columns = <T extends { id: string; name: string }>(slots: T[]) => slots.map((s, i) => ({ ...s, column: i - 1 }));
const plain = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const WHITE = new THREE.Color(0xf7f8fa);
const bottle = (label: string, color: THREE.Color, opacity = 1) => new Bottle({ label, color, opacity, plastic: false });
const comma = (n: number) => `${n.toFixed(2).replace('.', ',')}\u00a0g`;

// ---------- Clips ----------

/** Alambre doblado de un clip, acostado. */
const CLIP = (() => {
  const points: [number, number][] = [];
  const arc = (x: number, r: number, from: number, to: number, z = 0) => { for (let i = 0; i <= 8; i++) { const a = from + ((to - from) * i) / 8; points.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } };
  const h = Math.PI / 2;
  points.push([-0.06, 0.05]);
  arc(0.09, 0.05, h, -h);
  arc(-0.1, 0.0575, -h, -3 * h, 0.0075);
  arc(0.13, 0.065, h, -h);
  points.push([-0.04, -0.065]);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z))), 70, 0.0095, 6);
})();
const COLORS = [0xc9ced6, 0xc9ced6, 0x3f7fd0, 0xd3474a, 0xe3a43c, 0x3a9a62];
/** Montón de clips; el azar es fijo para que siempre se vea igual. */
function buildClips(count: number, spread: number): THREE.Group {
  const group = new THREE.Group();
  const metals = COLORS.map((color) => new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.35 }));
  const chance = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
  for (let i = 0; i < count; i++) {
    const clip = new THREE.Mesh(CLIP, metals[i % metals.length]);
    const r = Math.sqrt(chance(i, 1)) * spread;
    const a = chance(i, 2) * Math.PI * 2;
    clip.position.set(Math.cos(a) * r, 0.02 + chance(i, 3) * (count / 380) * (1 - (r / spread) ** 2 * 0.8), Math.sin(a) * r);
    clip.rotation.set((chance(i, 4) - 0.5) * 0.8, chance(i, 5) * 6, (chance(i, 6) - 0.5) * 0.8);
    clip.castShadow = true;
    group.add(clip);
  }
  return group;
}
function tray(): THREE.Mesh {
  const dish = mesh(new THREE.LatheGeometry(v2([[0, 0], [0.4, 0], [0.46, 0.035], [0.48, 0.035], [0.42, -0.02], [0, -0.02]]), 48), plain(0xdfe5ea, 0.5));
  (dish.material as THREE.Material).side = THREE.DoubleSide;
  return dish;
}

export class ClipLab extends WorkBench<ClipRun> {
  private readonly balance = new Balance();
  private readonly piles: [THREE.Group, THREE.Group];
  constructor(renderer: THREE.WebGLRenderer, practice: () => ClipRun) {
    super(renderer, practice, columns(CLIP_SLOTS));
    this.balance.object.scale.setScalar(1.35);
    this.balance.object.position.set(0, 0, Z);
    this.bench.add(this.balance.object);
    this.piles = [buildClips(150, 0.38), buildClips(150, 0.38)];
    for (const id of CLIP_RACK) {
      const name = clipPlate(id);
      if (id === 'diez') this.addTool({ id, object: new THREE.Group().add(tray(), buildClips(10, 0.3)), base: 0.05, scale: 1.15, heldScale: 1.15 }, name);
      else if (id === 'monton') this.addTool({ id, object: new THREE.Group().add(tray(), this.piles[0]), base: 0.05, scale: 1.15, heldScale: 1.15 }, name);
      else if (id === 'agua') this.addBottle(id, bottle('H₂O', WATERY, 0.35), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name);
    }
    this.addProduct({ id: 'monton', object: new THREE.Group().add(tray(), this.piles[1]), bench: new THREE.Vector3(0, PAN * 1.35 + 0.03, Z), base: 0.03, middle: 0.15, scale: 1.3, storedScale: 1.05 });
  }
  protected home(tool: Tool, run: ClipRun): number | null { return tool.id === 'monton' && run.ready ? null : CLIP_RACK.indexOf(tool.id as ClipToolId); }
  protected targetX(): number { return 0; }
  protected override carried(): string | null { const run = this.practice(); return run.ready ? run.pile : null; }
  protected pose(_tool: Tool, _run: ClipRun, active: boolean): Pose | null { return active ? this.on(0, PAN * 1.35 + 0.03, 0, 1.3) : null; }
  protected updateBench(run: ClipRun): void {
    for (const pile of this.piles) pile.children.forEach((c, i) => { c.visible = i < run.count; });
    this.products[0].object.visible = run.ready;
    this.balance.show(run.scale);
    const show = (n: number | null) => (n === null ? '?' : comma(n));
    this.sign('10\u00a0clips', show(run.noted.diez), -0.9, 1.3);
    this.sign('Montón', show(run.noted.monton), 0.9, 1.3);
  }
}

// ---------- Un mol ----------

const MOLAR_X: Record<MolarId, number> = { hierro: -1.3, agua: 0, azufre: 1.3 };
const LOOK: Record<MolarId, { label: string; color: THREE.Color }> = { agua: { label: 'H₂O', color: WATERY }, azufre: { label: 'S', color: new THREE.Color(0xf2d21e) }, hierro: { label: 'Fe', color: new THREE.Color(0x5b5e66) } };
const CUP = 0.68;

class Cup {
  readonly object = new THREE.Group();
  private readonly beaker = new Beaker();
  private readonly heap: Solid | null = null;
  constructor(private readonly id: MolarId, texture: THREE.Texture) {
    for (const part of this.beaker.group.children) if (part.renderOrder === 6) part.visible = false;
    this.beaker.group.scale.setScalar(CUP);
    if (id !== 'agua') {
      this.heap = buildSolid(texture, [[0, 0], [0.49, 0], [0.5, 0.05], [0.5, 0.86], [0.3, 0.96], [0, 1]]);
      this.heap.material.color.copy(LOOK[id].color);
      if (id === 'hierro') this.heap.material.metalness = 0.4;
      this.heap.position.y = 0.06;
      this.beaker.group.add(this.heap);
    }
    const plate = buildPlate(molarName(id), 0.68, 0.24, 92);
    plate.position.set(0, 0.62, 0.42);
    this.object.add(this.beaker.group, plate);
  }
  show(amount: number, dt: number): void {
    const level = (amount * MOLAR[this.id].volume) / 50;
    if (this.heap) { this.heap.visible = amount > 0.01; this.heap.scale.y = Math.max(0.01, level * 0.86); }
    this.beaker.setLiquid(WATERY, 0.5, WATERY);
    this.beaker.update(dt, this.heap ? 0 : level, 0);
  }
}

export class MolarLab extends WorkBench<MolarRun> {
  private readonly cups: Record<MolarId, Cup>;
  private readonly balances: Record<MolarId, Balance>;
  constructor(renderer: THREE.WebGLRenderer, practice: () => MolarRun) {
    super(renderer, practice, columns(MOLAR_SLOTS));
    const texture = grains();
    for (const id of MOLAR_RACK) {
      const name = molarName(id);
      if (id === 'agua' || id === 'azufre' || id === 'hierro') this.addBottle(id, bottle(LOOK[id].label, LOOK[id].color, id === 'agua' ? 0.35 : 1), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name);
    }
    this.cups = Object.fromEntries(MOLARS.map((id) => [id, new Cup(id, texture)])) as Record<MolarId, Cup>;
    this.balances = Object.fromEntries(MOLARS.map((id) => [id, new Balance()])) as Record<MolarId, Balance>;
    for (const id of MOLARS) {
      this.balances[id].object.position.set(MOLAR_X[id], 0, Z);
      this.bench.add(this.balances[id].object);
      this.addProduct({ id, object: this.cups[id].object, bench: new THREE.Vector3(MOLAR_X[id], PAN, Z), base: 0, middle: 0.4, scale: 1, storedScale: 0.84 });
    }
  }
  protected home(tool: Tool): number { return MOLAR_RACK.indexOf(tool.id as MolarToolId); }
  protected targetX(tool: string | null): number { return MOLAR_X[tool as MolarId] ?? 0; }
  protected pose(tool: Tool, _run: MolarRun, active: boolean): Pose | null {
    const x = MOLAR_X[tool.id as MolarId];
    if (!active || x === undefined) return null;
    // En el extremo derecho se vierte desde la izquierda.
    const side = x > 1 ? -1 : 1;
    return this.on(x + side * 0.56, PAN + 1.2 * CUP + 0.28, side * 1.78, 0.92);
  }
  protected updateBench(run: MolarRun, dt: number): void {
    for (const id of MOLARS) {
      this.cups[id].show(run.amount[id], dt);
      this.balances[id].show(run.stored.has(id) ? 0 : run.mass(id));
      this.sign(`1\u00a0mol${{ hierro: '', agua: '\u200b', azufre: '\u200b\u200b' }[id]}`, run.amount[id] >= 1 && !run.stored.has(id) ? comma(MOLAR[id].mass) : undefined, MOLAR_X[id], 1.05);
    }
    const id = run.active as MolarId | null;
    const from = id && this.mouth(id, MOLAR_X[id]);
    if (id && from) this.stream.show(from, this.bench.position.y + PAN + 0.06 + ((run.amount[id] * MOLAR[id].volume) / 50) * 0.55, -0.3, LOOK[id].color, id === 'agua' ? 0.5 : 1, this.time);
  }
}

// ---------- Hallar una fórmula ----------

const BAL_X = -1.36;
const FIRE = { x: -0.12, y: 0.74 };
const BOOK_X = 1.2;
const BURNER = 0.5;
const BLUE = new THREE.Color(0x1763d6);
const DARK = new THREE.Color(0x3a3632);
const METAL = new THREE.Color(0xaeb4bc);

/** Cápsula o crisol con la muestra. El origen está en su base. */
class Pot {
  readonly object = new THREE.Group();
  private readonly heap: Solid;
  private readonly ribbon = new THREE.Group();
  private readonly floor: number;
  constructor(private readonly item: FormulaItem, texture: THREE.Texture) {
    let size = 1;
    if (item === 'hidrato') {
      const { object, height } = buildEquipment('capsula', 0.84);
      object.position.y = height / 2;
      this.floor = height * 0.5;
      this.object.add(object);
    } else {
      const wall = mesh(new THREE.LatheGeometry(v2([[0, 0], [0.2, 0], [0.22, 0.03], [0.38, 0.46], [0.41, 0.5], [0.37, 0.5], [0.33, 0.44], [0.19, 0.06], [0, 0.05]]), 56), plain(0xf3f1ea, 0.35));
      (wall.material as THREE.Material).side = THREE.DoubleSide;
      wall.castShadow = true;
      this.floor = 0.42;
      size = 1.02;
      const metal = new THREE.MeshStandardMaterial({ color: METAL, metalness: 0.55, roughness: 0.35, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 });
      // Cinta enrollada.
      const points = Array.from({ length: 90 }, (_, i) => { const a = i * 0.22; const r = 0.05 + i * 0.0026; return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); });
      const strip = new THREE.PlaneGeometry(1, 0.17, 89, 1);
      const p = strip.attributes.position;
      for (let i = 0; i < p.count; i++) { const at = points[i % 90]; p.setXYZ(i, at.x, p.getY(i), at.z); }
      strip.computeVertexNormals();
      const coil = new THREE.Mesh(strip, metal);
      coil.position.y = 0.09;
      this.ribbon.add(coil);
      this.ribbon.position.y = this.floor - 0.02;
      this.object.add(wall, this.ribbon);
    }
    this.heap = buildSolid(texture, [[0.3 * size, 0], [0.27 * size, 0.07], [0.16 * size, 0.16], [0, 0.21]]);
    this.heap.position.y = this.floor;
    this.object.add(this.heap);
  }
  show(run: FormulaRun, time: number): void {
    const k = Math.cbrt(Math.max(run.sample / LOAD.most, 0.001)) * 1.05;
    if (this.item === 'hidrato') {
      this.heap.visible = run.sample > 0.01;
      this.heap.material.color.copy(BLUE).lerp(WHITE, smoothstep(run.extent, 0.05, 1)).lerp(DARK, run.spoiled * 0.8);
      this.heap.scale.setScalar(k * (1 - run.extent * 0.08));
      return;
    }
    this.ribbon.visible = run.sample > 0.01 && run.extent < 0.9;
    this.ribbon.scale.setScalar(k * (1 - run.extent * 0.3));
    const metal = (this.ribbon.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    metal.emissiveIntensity = run.reacting ? 1.6 + Math.sin(time * 23) * 0.5 : 0;
    this.heap.visible = run.extent > 0.1;
    this.heap.material.color.copy(WHITE);
    this.heap.scale.setScalar(k * 0.95 * smoothstep(run.extent, 0, 0.9) * (1 - run.spoiled * 0.15));
  }
}

function buildLid(): THREE.Group {
  const white = plain(0xf3f1ea, 0.35);
  const disc = mesh(new THREE.LatheGeometry(v2([[0, 0.05], [0.3, 0.04], [0.43, 0], [0.43, 0.025], [0.3, 0.07], [0, 0.08]]), 48), white);
  const knob = mesh(new THREE.SphereGeometry(0.06, 20, 16), white);
  knob.position.y = 0.12;
  disc.castShadow = true;
  return new THREE.Group().add(disc, knob);
}

/** Tres pesadas: recipiente, con muestra y después de calentar. */
export class FormulaLab extends WorkBench<FormulaRun> {
  private readonly balance = new Balance();
  private readonly book = new Notebook();
  private readonly pots: [Pot, Pot];
  private readonly flame = buildFlame();
  private readonly vapor = new Bubbles();
  /** Destello blanco en la boca del crisol. */
  private readonly flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: paint(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      for (const [at, alpha] of [[0, 1], [0.2, 0.95], [0.45, 0.4], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }), transparent: true, depthWrite: false, depthTest: false,
  }));
  private readonly glow = new THREE.PointLight(0xffffff, 0, 3.5);
  private readonly item: FormulaItem;

  constructor(renderer: THREE.WebGLRenderer, practice: () => FormulaRun) {
    const { item } = practice();
    super(renderer, practice, columns(formulaSlots(item)));
    this.item = item;
    const texture = grains();
    this.pots = [new Pot(item, texture), new Pot(item, texture)];
    this.balance.object.position.set(BAL_X, 0, Z);
    const tripod = buildTripod(FIRE.y);
    tripod.position.set(FIRE.x, 0, Z);
    this.flame.position.set(FIRE.x, BURNER - 0.02, Z);
    this.glow.position.set(FIRE.x, FIRE.y + 0.6, Z + 0.3);
    this.bench.add(this.balance.object, tripod, this.flame, this.vapor.mesh, this.glow, this.flash);
    this.flash.position.set(FIRE.x, FIRE.y + 0.44, Z + 0.1);
    this.flash.renderOrder = 9;
    for (const id of FORMULA_RACK) {
      const name = formulaToolName(item, id);
      if (id === 'muestra') this.addBottle(id, item === 'hidrato' ? bottle('CuSO₄', BLUE) : bottle('Mg', METAL), name);
      else if (id === 'agua') this.addBottle(id, bottle('H₂O', WATERY, 0.35), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id as 'mechero', name, id === 'mechero' ? 'retira' : undefined);
    }
    this.book.object.scale.setScalar(0.88);
    this.addTool({ id: 'recipiente', object: this.pots[0].object, middle: 0.2, heldScale: 1, placed: 'monta' });
    this.addTool({ id: 'cuaderno', object: this.book.object, middle: 0.6, scale: 0.88, tap: true });
    if (item === 'oxido') this.addTool({ id: 'tapa', object: buildLid(), middle: 0.08, heldScale: 1, tap: true });
    this.addProduct({ id: 'bien', object: this.pots[1].object, bench: new THREE.Vector3(BAL_X, PAN, Z), base: 0, middle: 0.2, scale: 1, storedScale: 1 });
  }
  protected home(tool: Tool, run: FormulaRun): number | 'mesa' | null {
    if (tool.id === 'cuaderno' || tool.id === 'tapa') return 'mesa';
    return tool.id === 'recipiente' ? (run.ready ? null : 'mesa') : FORMULA_RACK.indexOf(tool.id as FormulaToolId);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    const run = this.practice();
    if (tool.id === 'cuaderno') return new THREE.Vector3(BOOK_X, 0, Z - 0.1);
    if (tool.id === 'tapa') return run.lid ? new THREE.Vector3(FIRE.x + 0.1, FIRE.y + 0.5, Z) : new THREE.Vector3(FIRE.x + 0.36, 0.02, Z + 0.55);
    return run.spot === 'balanza' ? new THREE.Vector3(BAL_X, PAN, Z) : new THREE.Vector3(FIRE.x, FIRE.y - (this.item === 'oxido' ? 0.1 : 0.04), Z);
  }
  protected targetX(tool: string | null): number { return tool === 'cuaderno' ? BOOK_X : tool === 'mechero' || tool === 'tapa' ? FIRE.x : BAL_X; }
  protected override carried(): string | null { return this.practice().ready ? 'bien' : null; }
  protected pose(tool: Tool, run: FormulaRun, active: boolean): Pose | null {
    if (tool.id === 'tapa' && run.lid) return { at: this.benchHome(tool).add(this.bench.position), tilt: -0.16, scale: 1 };
    if (!active) return null;
    return tool.id === 'mechero' ? this.on(FIRE.x, BURNER / 2, 0, BURNER) : tool.id === 'muestra' ? this.on(BAL_X + 0.58, PAN + 0.95, 1.78) : null;
  }
  protected updateBench(run: FormulaRun): void {
    for (const pot of this.pots) pot.show(run, this.time);
    this.products[0].object.visible = run.ready;
    this.balance.show(run.scale);
    this.book.show(run.lines, 0);
    this.flame.visible = run.heating;
    this.flame.scale.set(1.1, 1.05 + 0.08 * Math.sin(this.time * 31), 1.1);
    const oxide = this.item === 'oxido';
    const strength = !run.reacting ? 0 : oxide ? (run.lid ? 0.06 : 1) : 0.6;
    this.vapor.show(new THREE.Vector3(FIRE.x, FIRE.y + (oxide ? 0.42 : 0.3), Z), oxide ? 0.22 : 0.26, 0.7, this.time * 0.7, strength);
    this.glow.intensity = oxide && run.reacting ? 5 + Math.sin(this.time * 23) * 1.5 : 0;
    this.flash.visible = oxide && run.reacting;
    this.flash.scale.setScalar((run.lid ? 0.95 : 1.35) * (1 + Math.sin(this.time * 23) * 0.08));
    if (run.active === 'muestra') {
      const from = this.mouth('muestra', BAL_X);
      if (from) this.stream.show(from, this.bench.position.y + PAN + 0.35, -0.3, oxide ? METAL : BLUE, 1, this.time);
    }
    this.sign('Balanza', comma(run.scale), BAL_X, 1.1);
    this.sign(oxide ? 'Crisol' : 'Cápsula', run.hot ? 'caliente' : oxide ? 'frío' : 'fría', FIRE.x, 1.1);
  }
}
