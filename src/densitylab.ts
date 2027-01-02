import * as THREE from 'three';
import { type Pose, type Product, type Tool, WATERY, WorkBench, Z } from './bench';
import { Screen } from './cellslab';
import {
  CYLINDER, type Flask, isPiece, LIQUID_RACK, LIQUID_SLOTS, liquidPlate, type LiquidRun, type LiquidToolId, PIECES, PYCNOMETER, solidPlate, solidRack, type SolidRun, solidSlots, type SolidToolId, type StationId,
} from './density';
import { buildPlate } from './equipment';
import { Bottle, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { type Liquid, liquid } from './solutionlab';

const text = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');

/** Balanza con pantalla al frente; el origen está en su base. */
export const PAN = 0.36;
export class Balance {
  readonly object = new THREE.Group();
  private readonly screen = new Screen(0.72, 0.2);
  constructor() {
    const body = mesh(new THREE.BoxGeometry(1.14, PAN - 0.06, 0.95), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.5 }));
    body.position.y = (PAN - 0.06) / 2;
    const pan = mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.04, 48), new THREE.MeshStandardMaterial({ color: 0xb4b8bf, metalness: 0.25, roughness: 0.45 }));
    pan.position.y = PAN - 0.02;
    const stem = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0x3c3f47, roughness: 0.5 }));
    stem.position.y = PAN - 0.05;
    for (const part of [body, pan]) part.castShadow = true;
    this.screen.mesh.position.set(0, 0.15, 0.481);
    this.object.add(body, pan, stem, this.screen.mesh);
  }
  show(mass: number): void { this.screen.show(`${text(mass, 2)}\u00a0g`, true); }
}

/** Centímetros en unidades de la escena. */
const CM = 0.21;
const RULER = 6;
/** Regla con milímetros, apoyada de canto. El origen está en su cero, abajo. */
function buildScaleRuler(): THREE.Group {
  const width = RULER * CM + 0.12;
  const map = paint(1024, 256, (ctx) => {
    ctx.fillStyle = '#f2cf63';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#14161c';
    ctx.textAlign = 'center';
    ctx.font = `700 104px ${FONT}`;
    for (let i = 0; i <= RULER * 10; i++) {
      const x = ((0.06 + (i / 10) * CM) / width) * 1024;
      ctx.fillRect(x - (i % 10 ? 2 : 4), 0, i % 10 ? 4 : 8, i % 10 === 0 ? 96 : i % 5 === 0 ? 72 : 46);
      if (i % 10 === 0) ctx.fillText(String(i / 10), x, 206);
    }
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0xd9b24a, roughness: 0.7 });
  const bar = mesh(new THREE.BoxGeometry(width, 0.34, 0.06), wood);
  (bar as THREE.Mesh).material = [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), wood];
  bar.castShadow = true;
  bar.position.set(width / 2 - 0.06, 0.17, 0);
  return new THREE.Group().add(bar);
}

/** Probeta de 100 mL; el origen está en su base. */
const GLASS = { radius: 0.34, floor: 0.12, height: 1.5 };
function buildCylinder(): { object: THREE.Group; water: Liquid } {
  const object = new THREE.Group();
  const { radius: r, floor, height } = GLASS;
  const foot = mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x1f5fae, roughness: 0.5 }));
  foot.position.y = 0.05;
  foot.castShadow = true;
  const top = floor + height + 0.1;
  const water = liquid(WATERY, 0.45);
  water.geometry = new THREE.CylinderGeometry(r - 0.025, r - 0.025, 1, 44).translate(0, 0.5, 0);
  water.position.y = floor;
  object.add(foot, water, ...glassShell(new THREE.LatheGeometry(v2([[0, floor - 0.02], [r, floor - 0.02], [r, top - 0.02], [r + 0.03, top], [r - 0.02, top]]), 52)));
  const marks = paint(256, 1024, (ctx) => {
    ctx.clearRect(0, 0, 256, 1024);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 62px ${FONT}`;
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 20; i++) {
      const y = 1024 - 30 - (i / 20) * 964;
      ctx.fillRect(0, y - 3, i % 2 ? 50 : 96, 6);
      if (i % 4 === 0 && i) ctx.fillText(String(i * 5), 112, y);
    }
  });
  const print = mesh(new THREE.PlaneGeometry(0.38, (height * 1024) / 964), new THREE.MeshBasicMaterial({ map: marks, transparent: true, depthWrite: false, toneMapped: false }), 6);
  print.position.set(0.04, floor + height / 2, r + 0.01);
  object.add(print);
  return { object, water };
}

/** Piedra de forma irregular, con el origen en su centro y un radio cercano a 1. */
function buildStone(seed: number): THREE.Mesh {
  const shape = new THREE.IcosahedronGeometry(1, 2);
  const p = shape.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // Depende solo de la dirección, para que las caras no se separen.
    const k = 0.92 + 0.13 * Math.sin(v.x * 3.1 + seed * 2) * Math.cos(v.y * 2.7 + seed) + 0.09 * Math.sin(v.z * 5 + v.x * 4 + seed * 3);
    p.setXYZ(i, v.x * k * 1.08, v.y * k * 0.92, v.z * k);
  }
  shape.computeVertexNormals();
  return mesh(shape, new THREE.MeshStandardMaterial({ color: seed % 2 ? 0x8d9097 : 0x9c927e, roughness: 0.95, flatShading: true }));
}

/** Masa y volumen de sólidos: balanza, regla y probeta. */
export class SolidLab extends WorkBench<SolidRun> {
  private readonly balance = new Balance();
  private readonly cylinder = buildCylinder();
  private readonly spots: Record<StationId, number>;
  private level = 0;

  constructor(renderer: THREE.WebGLRenderer, practice: () => SolidRun) {
    const { item } = practice();
    const slots = solidSlots(item);
    super(renderer, practice, slots.map(({ id, name }, i) => ({ id, name, column: i - (slots.length - 1) / 2 })));
    const spheres = item === 'esferas';
    this.spots = spheres ? { balanza: -0.95, regla: 0.9, probeta: 99 } : { balanza: -1.3, regla: 0.02, probeta: 1.35 };
    for (const id of solidRack(item)) {
      const name = solidPlate(item, id);
      if (isPiece(id)) {
        const i = Number(id[1]);
        this.addTool({ id, object: this.piece(i), base: 0.3, heldScale: 1, placed: 'monta' }, name);
        this.addProduct({ id: String(i), object: this.piece(i), bench: new THREE.Vector3(), base: 0.25, middle: 0, scale: 1, storedScale: 1 });
      } else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name);
    }
    this.addTool({ id: 'balanza', object: this.balance.object, middle: 0.15, tap: true });
    const ruler = buildScaleRuler();
    ruler.position.set(this.spots.regla - (RULER * CM) / 2, 0, Z + 0.2);
    this.bench.add(ruler);
    if (!spheres) {
      this.cylinder.object.position.set(this.spots.probeta, 0, Z);
      this.bench.add(this.cylinder.object);
    }
  }

  private piece(i: number): THREE.Group {
    const { item } = this.practice();
    const { round, mark } = PIECES[item][i];
    const body = round ? mesh(new THREE.SphereGeometry(1, 44, 32), new THREE.MeshStandardMaterial({ color: 0x2f6fbf, roughness: 0.35 })) : buildStone(i + 1);
    body.castShadow = true;
    body.name = 'cuerpo';
    const group = new THREE.Group().add(body);
    if (mark) {
      const label = buildPlate(mark, 0.17, 0.17, 100);
      label.name = 'letra';
      group.add(label);
    }
    return group;
  }
  /** Radio con el que se dibuja una pieza. */
  private radius(i: number): number {
    const p = this.practice().pieces[i];
    return p.diameter ? (p.diameter / 2) * CM : Math.cbrt((p.volume * 3) / (4 * Math.PI)) * CM * 0.98;
  }

  protected home(tool: Tool, run: SolidRun): number | 'mesa' | null {
    const id = tool.id as SolidToolId;
    if (isPiece(id)) {
      if (run.ready) return null;
      if (run.pieces[Number(id[1])].at) return 'mesa';
    }
    const slot = solidRack(run.item).indexOf(id);
    return slot < 0 ? 'mesa' : slot;
  }
  protected override benchHome(tool: Tool): THREE.Vector3 { return isPiece(tool.id) ? this.spot(Number(tool.id[1])) : new THREE.Vector3(this.spots.balanza, 0, Z); }

  /** Centro de una pieza donde esté; si ya volvió al estante, sobre la mesa. */
  private spot(i: number): THREE.Vector3 {
    const run = this.practice();
    const { at } = run.pieces[i];
    const r = this.radius(i);
    if (at === 'balanza') return new THREE.Vector3(this.spots.balanza, PAN + r * 0.95, Z);
    // Empieza justo en el cero de la regla.
    if (at === 'regla') return new THREE.Vector3(this.spots.regla - (RULER * CM) / 2 + r, 0.34 + r, Z + 0.2);
    if (at === 'probeta') {
      const below = run.pieces.slice(0, i).reduce((sum, p, k) => sum + (p.at === 'probeta' ? this.radius(k) * 1.65 : 0), 0);
      return new THREE.Vector3(this.spots.probeta, GLASS.floor + below + r * 0.95, Z);
    }
    return new THREE.Vector3(run.item === 'esferas' ? 0.02 : -0.45 + i * 0.5, r, Z + 0.62);
  }

  protected targetX(tool: string | null): number {
    if (tool && tool in this.spots) return this.spots[tool as StationId];
    return tool === 'agua' || tool === 'papel' ? (this.spots.probeta > 9 ? this.spots.regla : this.spots.probeta) : this.spots[this.practice().station];
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) run.station = (Object.keys(this.spots) as StationId[]).reduce((best, id) => (Math.abs(this.spots[id] - at.x) < Math.abs(this.spots[best] - at.x) ? id : best), 'balanza');
    super.update(dt);
  }

  protected pose(tool: Tool, _run: SolidRun, active: boolean): Pose | null {
    if (!active) return null;
    if (isPiece(tool.id)) return { at: this.spot(Number(tool.id[1])).add(this.bench.position), tilt: 0, scale: 1 };
    const top = GLASS.floor + GLASS.height;
    if (tool.id === 'agua') return this.on(this.spots.probeta - 0.46, top + 0.3, -1.78, 0.7);
    if (tool.id === 'papel') return this.on(this.spots.probeta - 0.1, 1 + Math.sin(this.time * 8) * 0.1, 0, 0.8, Z + 0.6);
    return null;
  }

  protected override carried(product: Product): string | null { return this.practice().ready ? this.practice().pieces[Number(product.id)].stuff : null; }

  protected updateBench(run: SolidRun, dt: number): void {
    run.pieces.forEach((_, i) => {
      const product = this.products[i];
      product.bench.copy(this.spot(i));
      product.object.visible = run.ready;
      const r = this.radius(i);
      for (const { object } of [this.tool(`p${i}`), product]) {
        object.getObjectByName('cuerpo')!.scale.setScalar(r);
        object.getObjectByName('letra')?.position.set(0, 0, r * 1.12);
      }
    });
    this.balance.show(run.scale);
    this.level += (run.level - this.level) * (1 - Math.exp(-dt * 7));
    const high = (this.level / CYLINDER) * GLASS.height;
    this.cylinder.water.visible = high > 0.01;
    this.cylinder.water.scale.y = Math.max(0.01, high);
    if (run.active === 'agua') {
      const mouth = this.mouth('agua', this.spots.probeta);
      if (mouth) this.stream.show(mouth, this.bench.position.y + GLASS.floor + high, 0.1, WATERY, 0.5, this.time);
    }
    this.sign('Balanza', `${text(run.scale, 2)}\u00a0g`, this.spots.balanza, 1.05);
    const sized = run.pieces.find((p) => p.at === 'regla');
    this.sign('Diámetro', sized ? `${text(sized.diameter, 1)}\u00a0cm` : undefined, this.spots.regla, 1.05);
    if (run.item !== 'esferas') this.sign('Probeta', `${text(Math.round(run.level * 2) / 2, 1)}\u00a0mL`, this.spots.probeta, 1.05);
  }
}

// ---------- Líquidos ----------

const PROFILE: [number, number][] = [[0.3, 0.03], [0.36, 0.08], [0.38, 0.2], [0.36, 0.34], [0.28, 0.5], [0.16, 0.64], [0.12, 0.72], [0.12, 0.92]];
const WIDTHS = (y: number) => {
  if (y >= PROFILE.at(-1)![1]) return PROFILE.at(-1)![0];
  const i = Math.min(PROFILE.length - 2, Math.max(0, PROFILE.findIndex(([, h]) => h > y) - 1));
  const [[r1, y1], [r2, y2]] = [PROFILE[i], PROFILE[i + 1]];
  return THREE.MathUtils.lerp(r1, r2, THREE.MathUtils.clamp((y - y1) / (y2 - y1), 0, 1));
};
const NECK = 0.92;
const OIL = new THREE.Color(0xe0b52e);
const UNKNOWN = new THREE.Color(0xe2dcc4);
const SCALE_X = -1.2;
const RESTS = { a: 0.14, b: 1.3 };

/** Picnómetro: frasco pequeño con un tapón que tiene un canal. */
class Pycnometer {
  readonly object = new THREE.Group();
  private readonly fill = liquid(WATERY, 0.55);
  private readonly cap = new THREE.Group();
  private level = -1;

  constructor(mark: string) {
    const wall: number[][] = [[0, 0], ...PROFILE.map(([r, y]) => [r + 0.02, y]), [0.15, NECK + 0.02], [0.11, NECK + 0.01]];
    this.cap.add(...glassShell(new THREE.CylinderGeometry(0.15, 0.11, 0.2, 32)), ...glassShell(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 20)).map((m) => { m.position.y = 0.17; return m; }));
    this.cap.position.y = NECK + 0.08;
    const label = buildPlate(mark, 0.26, 0.26, 120);
    label.position.set(0, 0.24, 0.42);
    this.object.add(this.fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 52)), this.cap, label);
  }

  show({ volume, liquid: kind }: Flask, other: THREE.Color, open: boolean): void {
    const next = (volume / PYCNOMETER) * (NECK - 0.03);
    if (Math.abs(next - this.level) > 1e-3) {
      this.level = next;
      const points: number[][] = [[0, 0.03]];
      const top = 0.03 + next;
      for (let y = 0.03; y < top; y += 0.03) points.push([WIDTHS(y) - 0.012, y]);
      points.push([WIDTHS(top) - 0.012, top], [0, top]);
      this.fill.geometry.dispose();
      this.fill.geometry = new THREE.LatheGeometry(v2(points), 44);
    }
    this.fill.visible = volume > 0.3;
    this.fill.material.color.copy(kind === 'agua' ? WATERY : other);
    this.cap.visible = !open;
  }
}

/** Densidad de líquidos: dos picnómetros y una balanza. */
export class LiquidLab extends WorkBench<LiquidRun> {
  private readonly balance = new Balance();
  private readonly flasks = { a: [new Pycnometer('A'), new Pycnometer('A')], b: [new Pycnometer('B'), new Pycnometer('B')] };
  private readonly tint: THREE.Color;

  constructor(renderer: THREE.WebGLRenderer, practice: () => LiquidRun) {
    super(renderer, practice, LIQUID_SLOTS.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const { mode } = practice();
    this.tint = mode === 'basico' ? OIL : UNKNOWN;
    const name = (id: LiquidToolId) => liquidPlate(id, mode);
    this.addBottle('agua', new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name('agua'));
    this.addBottle('muestra', new Bottle({ label: mode === 'basico' ? 'Aceite' : '?', color: this.tint, opacity: 0.6, plastic: false }), name('muestra'));
    this.addTool({ id: 'papel', object: buildPaper(), base: 0.36, heldScale: 1 }, name('papel'));
    for (const id of ['probeta', 'bagueta', 'embudo'] as const) this.addEquipment(id, id, name(id));
    for (const id of ['a', 'b'] as const) {
      this.addTool({ id, object: new THREE.Group().add(this.flasks[id][0].object), middle: 0.45, heldScale: 1, placed: 'monta' });
      this.addProduct({ id, object: new THREE.Group().add(this.flasks[id][1].object), bench: new THREE.Vector3(RESTS[id], 0, Z), base: 0, middle: 0.45, scale: 1, storedScale: 0.72 });
    }
    this.addTool({ id: 'balanza', object: this.balance.object, middle: 0.15, tap: true });
  }

  protected home(tool: Tool, run: LiquidRun): number | 'mesa' | null {
    if (tool.id === 'a' || tool.id === 'b') return run.ready ? null : 'mesa';
    const slot = LIQUID_RACK.indexOf(tool.id as LiquidToolId);
    return slot < 0 ? 'mesa' : slot;
  }
  protected override benchHome(tool: Tool): THREE.Vector3 { return new THREE.Vector3(tool.id === 'balanza' ? SCALE_X : RESTS[tool.id as 'a'], 0, Z); }

  protected targetX(tool: string | null): number {
    if (tool === '0' || tool === '1') return tool === '0' ? RESTS.a : RESTS.b;
    return tool === 'agua' || tool === 'muestra' || tool === 'papel' ? RESTS[this.practice().near] : SCALE_X;
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = at.x < (RESTS.a + RESTS.b) / 2 ? 'a' : 'b';
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    this.dwell = 0.35;
    this.reach = 0.5;
    super.update(dt);
  }

  protected pose(tool: Tool, run: LiquidRun, active: boolean): Pose | null {
    if (!active) return null;
    const x = RESTS[run.near];
    switch (tool.id as LiquidToolId) {
      case 'a': case 'b': return this.on(SCALE_X, PAN);
      case 'agua': case 'muestra': return this.on(x + (run.near === 'b' ? -0.46 : 0.46), NECK + 0.34, run.near === 'b' ? -1.78 : 1.78, 0.7);
      case 'papel': return this.on(x + 0.1, 0.5 + Math.sin(this.time * 8) * 0.12, 0, 0.8, Z + 0.55);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null { return this.practice().ready ? this.practice().kind(product.id as 'a') : null; }

  protected updateBench(run: LiquidRun): void {
    const pouring = run.active === 'agua' || run.active === 'muestra';
    for (const id of ['a', 'b'] as const) {
      for (const flask of this.flasks[id]) flask.show(run.flasks[id], this.tint, pouring && run.near === id);
    }
    for (const product of this.products) product.object.visible = run.ready;
    this.balance.show(run.scale);
    if (pouring) {
      const mouth = this.mouth(run.active!, RESTS[run.near]);
      const { volume } = run.flasks[run.near];
      if (mouth) this.stream.show(mouth, this.bench.position.y + 0.05 + (volume / PYCNOMETER) * (NECK - 0.05), 0, run.active === 'agua' ? WATERY : this.tint, 0.55, this.time);
    }
    this.sign('Balanza', `${text(run.scale, 2)}\u00a0g`, SCALE_X, 1.05);
    for (const id of ['a', 'b'] as const) {
      const { tare, full } = run.flasks[id];
      const value = full ?? tare;
      this.sign(full === null ? `Vacío${id === 'b' ? '\u200b' : ''}` : `Lleno${id === 'b' ? '\u200b' : ''}`, value === null ? '-\u00a0-' : `${text(value, 2)}\u00a0g`, RESTS[id], 0.98);
      if (full !== null) this.sign(`Vacío${id === 'b' ? '\u200b' : ''}`, undefined); else this.sign(`Lleno${id === 'b' ? '\u200b' : ''}`, undefined);
    }
  }
}
