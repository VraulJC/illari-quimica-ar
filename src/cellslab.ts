import * as THREE from 'three';
import { Bubbles, buildTube, type Pose, type Product, type Tool, WATERY, WorkBench, Z } from './bench';
import {
  BEAKER, type ClipId, ELECTROLYSIS_POLES, ELECTROLYSIS_RACK, electrolysisPlate, type ElectrolysisRun, type ElectrolysisToolId, GALVANIC_POLES, GALVANIC_RACK, galvanicPlate,
  type GalvanicRun, type GalvanicToolId, type Sample, TUBE,
} from './cells';
import { buildPlate } from './equipment';
import { Beaker, Bottle, FONT, glassShell, mesh, v2 } from './glassware';
import { buildPipette, type Liquid, liquid, PIPETTE } from './solutionlab';

const metal = () => new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
const COPPER = new THREE.Color(0x3f9fdc);
const CABLE: Record<ClipId, number> = { rojo: 0xd03328, negro: 0x454b59 };
const DEVICE = { x: 1.4, w: 0.94, h: 0.96 };
/** Dónde cuelgan las pinzas sin conectar. */
const IDLE: Record<ClipId, THREE.Vector3> = { rojo: new THREE.Vector3(0.68, 0.72, Z + 0.3), negro: new THREE.Vector3(0.6, 0.24, Z + 0.3) };

/** Pantalla de un aparato, con un número grande. */
export class Screen {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;
  private text = '';

  constructor(width: number, height: number) {
    this.canvas.width = 512;
    this.canvas.height = Math.round((512 * height) / width);
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.mesh = mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
  }

  show(text: string, on: boolean): void {
    const key = `${text}${on}`;
    if (key === this.text) return;
    this.text = key;
    const ctx = this.canvas.getContext('2d')!;
    const { width, height } = this.canvas;
    ctx.fillStyle = on ? '#d9f2d0' : '#8f9c8c';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#14161c';
    ctx.font = `700 ${Math.min(142, height * 0.8)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height * 0.54, width - 32);
    this.map.needsUpdate = true;
  }
}

/** Voltímetro o fuente de poder, con pantalla; el origen está en su base. */
class Device {
  readonly object = new THREE.Group();
  private readonly screen = new Screen(0.76, 0.38);

  constructor(name: string) {
    const body = mesh(new THREE.BoxGeometry(DEVICE.w, DEVICE.h, 0.4), new THREE.MeshStandardMaterial({ color: 0xe3a43c, roughness: 0.5 }));
    body.position.y = DEVICE.h / 2;
    const face = mesh(new THREE.BoxGeometry(DEVICE.w - 0.1, DEVICE.h - 0.1, 0.02), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6 }));
    face.position.set(0, DEVICE.h / 2, 0.2);
    this.screen.mesh.position.set(0, 0.66, 0.215);
    body.castShadow = true;
    const label = buildPlate(name, 0.76, 0.2, 90);
    label.position.set(0, 0.34, 0.22);
    this.object.add(body, face, this.screen.mesh, label);
    for (const [x, color] of [[-0.24, CABLE.negro], [0.24, CABLE.rojo]]) {
      const ring = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24).rotateX(Math.PI / 2), metal());
      const plug = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      ring.position.set(x, 0.14, 0.22);
      plug.position.set(x, 0.14, 0.26);
      this.object.add(ring, plug);
    }
  }

  show(text: string, on: boolean): void { this.screen.show(text, on); }
}

/** Pinza cocodrilo: origen en la punta que muerde. */
function buildClip(id: ClipId): THREE.Group {
  const clip = new THREE.Group();
  const jaw = mesh(new THREE.BoxGeometry(0.07, 0.15, 0.1), metal(), 7);
  const grip = mesh(new THREE.CapsuleGeometry(0.075, 0.17, 8, 20), new THREE.MeshStandardMaterial({ color: CABLE[id], roughness: 0.5 }), 7);
  jaw.position.y = 0.05;
  grip.position.y = 0.22;
  for (const part of [jaw, grip]) { part.castShadow = true; clip.add(part); }
  return clip;
}

/** Los dos cables, del aparato a sus pinzas, y los electrones que pasan por ellos. */
class Wires {
  readonly object = new THREE.Group();
  private readonly cables = (['negro', 'rojo'] as const).map((id) => {
    const cable = mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: CABLE[id], roughness: 0.6 }), 6);
    cable.castShadow = true;
    this.object.add(cable);
    return { id, cable, curve: new THREE.CatmullRomCurve3([]), last: new THREE.Vector3(1e3, 0, 0) };
  });
  private readonly dots = Array.from({ length: 12 }, () => {
    const dot = mesh(new THREE.SphereGeometry(0.042, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe14d, toneMapped: false }), 9);
    this.object.add(dot);
    return dot;
  });

  /** `flow`: 1 si los electrones salen de la pinza negra, −1 si salen de la roja, 0 si no pasan. */
  update(tip: (id: ClipId) => THREE.Vector3, flow: number, time: number): void {
    for (const wire of this.cables) {
      const end = tip(wire.id).add(new THREE.Vector3(0, 0.34, 0));
      if (end.distanceTo(wire.last) < 0.004) continue;
      wire.last.copy(end);
      const start = new THREE.Vector3(DEVICE.x + (wire.id === 'rojo' ? 0.24 : -0.24), 0.14, Z + 0.3);
      // Conectado, el cable sube junto al aparato y pasa por encima, para no tapar los vasos.
      const far = end.x < DEVICE.x - DEVICE.w;
      const shift = wire.id === 'rojo' ? 0.06 : 0;
      wire.curve.points = far
        ? [start, new THREE.Vector3(start.x - 0.2, 0.05, Z + 0.42), new THREE.Vector3(0.78 - shift, 0.3, Z + 0.2), new THREE.Vector3(0.7 - shift, 1.1, Z - 0.2), new THREE.Vector3((end.x + 0.62) / 2, Math.max(1.72, end.y + 0.02) + shift, Z - 0.25), new THREE.Vector3(end.x + 0.12, end.y + 0.07, end.z - 0.05), end]
        : [start, new THREE.Vector3((start.x + end.x) / 2, 0.05, Z + 0.4), new THREE.Vector3(end.x - 0.12, end.y * 0.6, end.z + 0.04), new THREE.Vector3(end.x - 0.05, end.y + 0.05, end.z), end];
      wire.cable.geometry.dispose();
      wire.cable.geometry = new THREE.TubeGeometry(wire.curve, 48, 0.024, 10);
    }
    this.dots.forEach((dot, i) => {
      dot.visible = flow !== 0;
      if (!flow) return;
      const { id, curve } = this.cables[i % 2];
      const t = (time * 0.35 + Math.floor(i / 2) / (this.dots.length / 2)) % 1;
      // En la pinza de donde salen van hacia el aparato; en la otra, al revés.
      const leaving = (id === 'negro') === (flow > 0);
      dot.position.copy(curve.getPoint(leaving ? 1 - t : t));
    });
  }
}

/** Barra de metal; el origen está en su base. */
function buildBar(color: number, rough = 0.38): { object: THREE.Group; material: THREE.MeshStandardMaterial } {
  const material = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: rough });
  const bar = mesh(new THREE.BoxGeometry(0.2, BAR, 0.07), material);
  bar.position.y = BAR / 2;
  bar.castShadow = true;
  return { object: new THREE.Group().add(bar), material };
}

const BAR = 1.34;
const VASE = { x: -0.98, scale: 1.2 };
const COPPER_X = VASE.x - 0.4;
/** Vaso de cerámica: aparte, y dentro del otro. */
const POT = { x: 0.14, inside: VASE.x + 0.26, radius: 0.27, height: 1.02, deep: 0.1 };
const BARS = { cobre: { color: 0xc8703c, dull: 0x6b4a34 }, zinc: { color: 0xc3cbd3, dull: 0x7b8085 } };

/** Pila de Daniell con su voltímetro. */
export class GalvanicLab extends WorkBench<GalvanicRun> {
  private readonly vase = new Beaker();
  private readonly meter = new Device('Voltímetro');
  private readonly wires = new Wires();
  private readonly metals: { id: 'cobre' | 'zinc'; material: THREE.MeshStandardMaterial }[] = [];
  private readonly broth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly fresh = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, practice: () => GalvanicRun) {
    super(renderer, practice, GALVANIC_POLES.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const bottle = (id: GalvanicToolId, label: string, color: THREE.Color, opacity: number) => this.addBottle(id, new Bottle({ label, color, opacity, plastic: false }), galvanicPlate(id));
    bottle('cuso4', 'CuSO₄', COPPER, 0.7);
    bottle('znso4', 'ZnSO₄', WATERY, 0.35);
    bottle('agua', 'H₂O', WATERY, 0.35);
    for (const id of ['cobre', 'zinc'] as const) {
      const bar = buildBar(BARS[id].color);
      this.metals.push({ id, material: bar.material });
      this.addTool({ id, object: bar.object, middle: BAR / 2, scale: 0.58, heldScale: 1, placed: 'monta' }, galvanicPlate(id));
      const last = buildBar(BARS[id].color);
      this.metals.push({ id, material: last.material });
      this.addProduct({ id: id === 'cobre' ? 'catodo' : 'anodo', object: last.object, bench: this.barSpot(id, true), base: 0, middle: BAR / 2, scale: 1, storedScale: 0.48 });
    }
    const paper = mesh(new THREE.BoxGeometry(0.62, 0.44, 0.03), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1 }));
    paper.castShadow = true;
    this.addTool({ id: 'lija', object: new THREE.Group().add(paper), base: 0.24, heldScale: 1 }, galvanicPlate('lija'));

    this.vase.group.scale.setScalar(VASE.scale);
    this.vase.group.position.set(VASE.x, 0, Z);
    for (const part of this.vase.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;
    this.bench.add(this.vase.group);

    const clay = new THREE.MeshStandardMaterial({ color: 0xd9b795, roughness: 0.95, side: THREE.DoubleSide });
    const { radius: r, height: h } = POT;
    const pot = mesh(new THREE.LatheGeometry(v2([[0, 0], [r * 0.9, 0], [r, 0.05], [r, h], [r - 0.05, h], [r - 0.05, 0.06], [0, 0.06]]), 44), clay);
    pot.castShadow = true;
    this.broth = new THREE.Mesh(new THREE.CircleGeometry(r - 0.055, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9d3e2, roughness: 0.1 }));
    const label = buildPlate('ZnSO₄', 0.48, 0.2, 90);
    label.position.set(0, 0.84, r + 0.01);
    this.addTool({ id: 'pocillo', object: new THREE.Group().add(pot, this.broth, label), middle: h / 2, heldScale: 1, placed: 'monta' });

    this.addTool({ id: 'voltimetro', object: this.meter.object, middle: 0.5, tap: true });
    for (const id of ['rojo', 'negro'] as const) this.addTool({ id, object: new THREE.Group().add(buildClip(id)), middle: 0.2, heldScale: 1, placed: 'monta' });
    this.bench.add(this.wires.object);
  }

  /** Base de cada barra dentro de su solución. */
  private barSpot(id: 'cobre' | 'zinc', inside: boolean): THREE.Vector3 {
    return id === 'cobre' ? new THREE.Vector3(COPPER_X, 0.1, Z) : new THREE.Vector3(inside ? POT.inside : POT.x, 0.1 + (inside ? POT.deep : 0), Z);
  }

  protected home(tool: Tool, run: GalvanicRun): number | 'mesa' | null {
    const id = tool.id as GalvanicToolId;
    if (id === 'cobre' || id === 'zinc') return run.ready ? null : run.bars[id] ? 'mesa' : GALVANIC_RACK.indexOf(id);
    const slot = GALVANIC_RACK.indexOf(id);
    return slot < 0 ? 'mesa' : slot;
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    const run = this.practice();
    switch (tool.id as GalvanicToolId) {
      case 'cobre': case 'zinc': return this.barSpot(tool.id as 'zinc', run.inside);
      case 'pocillo': return new THREE.Vector3(run.inside ? POT.inside : POT.x, run.inside ? POT.deep : 0, Z);
      case 'voltimetro': return new THREE.Vector3(DEVICE.x, 0, Z);
      default: {
        const bar = run.ready ? null : run.clips[tool.id as ClipId];
        return bar ? this.barSpot(bar, run.inside).add(new THREE.Vector3(0, BAR - 0.05, 0.02)) : IDLE[tool.id as ClipId].clone();
      }
    }
  }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    switch (tool) {
      case 'znso4': case 'zinc': case '1': return run.inside ? POT.inside : POT.x;
      case 'cobre': case '0': return COPPER_X;
      case 'lija': return POT.x + 0.2;
      case 'voltimetro': return DEVICE.x;
      default: return VASE.x;
    }
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const gap = (id: 'cobre' | 'zinc') => Math.abs(at.x - this.barSpot(id, run.inside).x);
      run.probe = gap('cobre') <= gap('zinc') ? 'cobre' : 'zinc';
    }
    this.reach = 0.55;
    super.update(dt);
  }

  protected pose(tool: Tool, run: GalvanicRun, active: boolean): Pose | null {
    // Al lijar, las dos barras se acuestan sobre la mesa.
    if (run.active === 'lija' && (tool.id === 'cobre' || tool.id === 'zinc')) return this.on(POT.x + 0.85, tool.id === 'zinc' ? 1.12 : 1.42, Math.PI / 2, 0.9, Z + 0.3);
    if (run.bars[tool.id as 'cobre']) return { at: this.benchHome(tool).add(this.bench.position), tilt: 0, scale: 1 };
    if (!active) return null;
    switch (tool.id as GalvanicToolId) {
      case 'cuso4': case 'agua': return this.on(VASE.x + 0.5, 1.76, 1.78, 0.75);
      case 'znso4': return this.on(POT.x + 0.46, POT.height + 0.36, 1.78, 0.72);
      case 'lija': return this.on(POT.x + 0.2 + Math.sin(this.time * 9) * 0.4, 1.32, 0, 1, Z + 0.45);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null { return this.practice().ready ? product.id : null; }

  protected updateBench(run: GalvanicRun, dt: number): void {
    const origin = this.bench.position;
    const { active } = run;
    for (const product of this.products) product.object.visible = run.ready;
    for (const { id, material } of this.metals) material.color.lerp(this.fresh.setHex(run.clean ? BARS[id].color : BARS[id].dull), 1 - Math.exp(-dt * 5));
    const volume = run.copper + run.water;
    const strong = run.copper ? run.molar / 0.1 : 0;
    this.vase.setLiquid(COPPER, 0.24 + 0.4 * strong, COPPER);
    this.vase.update(dt, (volume / BEAKER.all) * 0.8 + (run.inside ? 0.08 : 0), strong);
    this.broth.visible = run.zincSolution > 0.5;
    this.broth.position.y = 0.08 + (run.zincSolution / 50) * 0.74;
    if (active === 'cuso4' || active === 'agua') {
      const mouth = this.mouth(active, VASE.x);
      if (mouth) this.stream.show(mouth, origin.y + 0.1 + this.vase.surfaceY, -0.2, active === 'agua' ? WATERY : COPPER, 0.6, this.time);
    } else if (active === 'znso4') {
      const mouth = this.mouth('znso4', POT.x);
      if (mouth) this.stream.show(mouth, origin.y + this.broth.position.y, 0, WATERY, 0.5, this.time);
    }
    const live = active === 'voltimetro' || run.ready;
    this.meter.show(live ? run.shown.toFixed(2).replace('.', ',').replace('-', '−') : '- -', live);
    const joined = run.clips.rojo !== null && run.clips.negro !== null && run.inside && !run.ready;
    // Los electrones salen siempre del zinc.
    this.wires.update((id) => this.tool(id).object.position.clone().sub(origin), joined ? (run.clips.negro === 'zinc' ? 1 : -1) : 0, this.time);
    this.sign('CuSO₄', `${number(run.copper ? run.molar : 0.1, 3)}\u00a0M`, VASE.x, 1);
    this.sign('Voltaje', run.ready || live ? `${number(run.shown, 2)}\u00a0V` : '-\u00a0-', DEVICE.x, 1);
  }
}
const number = (n: number, digits: number) => n.toFixed(digits).replace('.', ',').replace('-', '−');

// ---------- Electrólisis ----------

/** Tubo en U: mitad de la distancia entre ramas, radio, alto del codo y de las ramas. */
const U = { x: -1.12, half: 0.42, radius: 0.19, bend: 0.68, top: 1.56 };
const LIMBS = [U.x - U.half, U.x + U.half];
const TUBES = { xs: [-0.12, 0.3], radius: 0.16, height: 1, y: 0.1 };
const KI = new THREE.Color(0xe4ebe6);
const IODINE = new THREE.Color(0x8a3d0c);
const PALE = new THREE.Color(0xe9a43a);
const PINK = new THREE.Color(0xe23a86);
const VIOLET = new THREE.Color(0x8a2bb0);

/** Líquido de una rama, que cambia de color hacia arriba. */
function buildColumn(): Liquid {
  const column = liquid(new THREE.Color(0xffffff), 0.6);
  column.geometry = new THREE.CylinderGeometry(U.radius - 0.03, U.radius - 0.03, 1, 30, 10).translate(0, 0.5, 0);
  column.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(column.geometry.attributes.position.count * 3), 3));
  column.material.vertexColors = true;
  return column;
}

/** Muestra en su tubo de ensayo: una capa de agua y otra, debajo, de cloroformo. */
class Vial {
  readonly object = new THREE.Group();
  private readonly glass = buildTube(TUBES.radius, TUBES.height);
  private readonly lower = buildTube(TUBES.radius, TUBES.height).fill;
  private readonly color = new THREE.Color();
  private readonly heavy = new THREE.Color();

  constructor() { this.object.add(this.glass.object, this.lower); }

  show(sample: Sample, side: string | null, strength: number): void {
    const { fill } = this.glass;
    const layer = sample.reagent === 'cloroformo' ? sample.added * 0.3 : 0;
    const level = sample.level * 0.3;
    fill.visible = level > 0.01;
    fill.position.y = 0.025 + layer;
    fill.scale.y = Math.max(0.01, level);
    this.lower.visible = layer > 0.01;
    this.lower.scale.y = Math.max(0.01, layer);
    this.color.copy(KI);
    fill.material.opacity = 0.5;
    if (side === 'anodo') {
      this.color.lerp(PALE, 0.5 + 0.5 * strength).lerp(IODINE, strength * 0.55 * (1 - sample.stir)).lerp(KI, sample.stir * 0.75);
      fill.material.opacity = 0.75 - sample.stir * 0.25;
    } else if (sample.reagent === 'fenolftaleina') {
      const pink = sample.added * (0.45 + 0.55 * strength);
      this.color.lerp(PINK, pink);
      fill.material.opacity = 0.5 + pink * 0.35;
    }
    fill.material.color.copy(this.color);
    this.lower.material.color.copy(this.heavy.copy(WATERY).lerp(VIOLET, side === 'anodo' ? sample.stir * (0.55 + 0.45 * strength) : 0));
    this.lower.material.opacity = 0.5 + sample.stir * 0.4;
  }
}

/** Tubo en U con la fuente de poder, y tubos de ensayo para las pruebas. */
export class ElectrolysisLab extends WorkBench<ElectrolysisRun> {
  private readonly source = new Device('Fuente');
  private readonly wires = new Wires();
  private readonly columns = [buildColumn(), buildColumn()];
  private readonly elbow = liquid(KI, 0.6);
  private readonly fizz = new Bubbles();
  private readonly vials: Vial[];
  private readonly rods: THREE.Group[] = [];
  private readonly drawn: Liquid;
  private readonly tone = new THREE.Color();
  private readonly deep = new THREE.Color();
  private spread = 0.14;

  constructor(renderer: THREE.WebGLRenderer, practice: () => ElectrolysisRun) {
    super(renderer, practice, ELECTROLYSIS_POLES.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const bottle = (id: ElectrolysisToolId, label: string, color: number, opacity: number) => this.addBottle(id, new Bottle({ label, color: new THREE.Color(color), opacity, plastic: false }), electrolysisPlate(id));
    bottle('ki', 'KI 0,5\u00a0M', 0xe4ebe6, 0.4);
    bottle('fenolftaleina', 'Fenolf.', 0xf2e9ee, 0.35);
    bottle('cloroformo', 'CHCl₃', 0xc4dbe6, 0.4);
    const pipette = buildPipette();
    this.drawn = pipette.fill;
    this.addTool({ id: 'pipeta', object: pipette.object, base: PIPETTE * 0.35, scale: 0.72, heldScale: 1 }, electrolysisPlate('pipeta'));
    this.addEquipment('bagueta', 'bagueta', electrolysisPlate('bagueta'));
    const pair = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const rod = mesh(new THREE.CylinderGeometry(0.065, 0.065, ROD, 24), new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.75 }));
      rod.castShadow = true;
      const one = new THREE.Group().add(rod);
      this.rods.push(one);
      pair.add(one);
    }
    this.addTool({ id: 'grafito', object: pair, base: ROD * 0.29, scale: 0.58, heldScale: 1, placed: 'monta' }, electrolysisPlate('grafito'));

    // El vidrio sigue el recorrido de la U.
    const path = new THREE.CurvePath<THREE.Vector3>();
    const at = (x: number, y: number) => new THREE.Vector3(U.x + x, y, Z);
    path.add(new THREE.LineCurve3(at(-U.half, U.top), at(-U.half, U.bend)));
    const arc = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => {
      const a = Math.PI + (i / 16) * Math.PI;
      return at(Math.cos(a) * U.half, U.bend + Math.sin(a) * U.half);
    }));
    path.add(arc);
    path.add(new THREE.LineCurve3(at(U.half, U.bend), at(U.half, U.top)));
    this.elbow.geometry = new THREE.TubeGeometry(arc, 40, U.radius - 0.03, 28);
    this.bench.add(...glassShell(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 120, U.radius, 36)), this.elbow);
    this.columns.forEach((column, i) => {
      column.position.set(LIMBS[i], U.bend, Z);
      const rim = mesh(new THREE.TorusGeometry(U.radius, 0.014, 10, 40).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdcebf2, roughness: 0.1, transparent: true, opacity: 0.7 }), 6);
      rim.position.set(LIMBS[i], U.top, Z);
      this.bench.add(column, rim);
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3c3f47, metalness: 0.6, roughness: 0.45 });
    const base = mesh(new THREE.BoxGeometry(0.95, 0.05, 0.5), dark);
    base.position.set(U.x, 0.025, Z - 0.2);
    const pole = mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.9, 16), metal());
    pole.position.set(U.x, 0.95, Z - 0.38);
    const arm = mesh(new THREE.CylinderGeometry(0.018, 0.018, U.half * 2, 12).rotateZ(Math.PI / 2), metal());
    arm.position.set(U.x, 1.16, Z - 0.24);
    for (const part of [base, pole, arm]) { part.castShadow = true; this.bench.add(part); }

    this.vials = practice().samples.map((_, i) => {
      const vial = new Vial();
      this.addProduct({ id: String(i), object: new THREE.Group().add(vial.object), bench: new THREE.Vector3(this.vialX(i), TUBES.y, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.68 });
      return vial;
    });
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98d5a, roughness: 0.8 });
    const mid = (TUBES.xs[0] + TUBES.xs[1]) / 2;
    const foot = mesh(new THREE.BoxGeometry(0.95, 0.1, 0.44), wood);
    foot.position.set(mid, 0.05, Z);
    const rail = mesh(new THREE.BoxGeometry(0.95, 0.07, 0.05), wood);
    rail.position.set(mid, 0.68, Z - 0.2);
    this.bench.add(foot, rail);
    for (const x of [-0.45, 0.45]) {
      const post = mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), wood);
      post.position.set(mid + x, 0.4, Z - 0.2);
      this.bench.add(post);
    }
    this.addTool({ id: 'fuente', object: this.source.object, middle: 0.5, tap: true });
    for (const id of ['rojo', 'negro'] as const) this.addTool({ id, object: new THREE.Group().add(buildClip(id)), middle: 0.2, heldScale: 1, placed: 'monta' });
    this.bench.add(this.wires.object, this.fizz.mesh);
  }

  private vialX(i: number): number { return this.practice().samples.length > 1 ? TUBES.xs[i] : (TUBES.xs[0] + TUBES.xs[1]) / 2; }
  private get surface(): number { return U.bend + this.practice().solution / TUBE.most * 0.74; }

  protected home(tool: Tool, run: ElectrolysisRun): number | 'mesa' {
    if (tool.id === 'grafito' && run.rods) return 'mesa';
    const slot = ELECTROLYSIS_RACK.indexOf(tool.id as ElectrolysisToolId);
    return slot < 0 ? 'mesa' : slot;
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    const run = this.practice();
    if (tool.id === 'grafito') return new THREE.Vector3(U.x, ROD_Y, Z);
    if (tool.id === 'fuente') return new THREE.Vector3(DEVICE.x, 0, Z);
    const limb = run.rods ? run.clips[tool.id as ClipId] : null;
    return limb === null ? IDLE[tool.id as ClipId].clone().add(new THREE.Vector3(0.12, 0, 0)) : new THREE.Vector3(LIMBS[limb], ROD_Y + ROD / 2 - 0.04, Z + 0.02);
  }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    if (tool === '0' || tool === '1') return LIMBS[Number(tool)];
    if (tool === '2' || tool === '3') return this.vialX(Number(tool) - 2);
    switch (tool) {
      case 'pipeta': return run.loaded ? this.vialX(run.target) : LIMBS[run.limb];
      case 'fenolftaleina': case 'cloroformo': case 'bagueta': return this.vialX(run.target);
      case 'fuente': return DEVICE.x;
      default: return U.x;
    }
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const limb = at.x < U.x ? 0 : 1;
      if (limb !== run.limb) { run.limb = limb; if (!run.loaded) this.retarget(); }
      if (run.samples.length > 1 && !run.loaded) {
        const near = Math.abs(at.x - TUBES.xs[0]) <= Math.abs(at.x - TUBES.xs[1]) ? 0 : 1;
        if (near !== run.at) { run.at = near; this.retarget(); }
      }
    }
    this.dwell = 0.35;
    this.reach = 0.42;
    super.update(dt);
  }

  protected pose(tool: Tool, run: ElectrolysisRun, active: boolean): Pose | null {
    if (tool.id === 'grafito' && run.rods) return { at: this.benchHome(tool).add(this.bench.position), tilt: 0, scale: 1 };
    if (!active) return null;
    const x = this.targetX(tool.id);
    const top = TUBES.y + TUBES.height;
    switch (tool.id as ElectrolysisToolId) {
      case 'ki': return this.on(LIMBS[1] + 0.44, U.top + 0.26, 1.78, 0.62);
      // Entra al lado de la barra, por delante.
      case 'pipeta': return run.loaded ? this.on(x, top - 0.42 + PIPETTE / 2, 0, 0.9) : this.on(x + 0.06, this.surface - 0.3 + PIPETTE / 2, 0, 1, Z + 0.1);
      case 'fenolftaleina': case 'cloroformo': return this.on(x + 0.42, top + 0.26, 1.78, 0.62);
      case 'bagueta': {
        const pose = this.stirPose(x);
        pose.at.x = this.bench.position.x + x + THREE.MathUtils.clamp(pose.at.x - this.bench.position.x - x, -0.07, 0.07);
        pose.at.y = this.bench.position.y + 0.9;
        pose.at.z = Z;
        pose.tilt *= 0.5;
        pose.scale = 1.3;
        return pose;
      }
      default: return null;
    }
  }

  protected override carried(product: Product): string | null { return this.practice().samples[Number(product.id)]?.side ?? null; }

  protected updateBench(run: ElectrolysisRun, dt: number): void {
    const origin = this.bench.position;
    const { active, strength } = run;
    const level = this.surface - U.bend;
    this.elbow.visible = run.solution > 0.5;
    this.columns.forEach((column, i) => {
      column.visible = run.solution > 0.5;
      column.scale.y = Math.max(0.01, level);
      const pole = run.pole(i);
      const colors = column.geometry.attributes.color;
      const ys = column.geometry.attributes.position;
      this.deep.copy(KI);
      for (let v = 0; v < colors.count; v++) {
        // El yodo se ve sobre todo arriba, junto a la barra.
        const up = ys.getY(v);
        const amount = pole === 'anodo' ? strength * (0.25 + 0.75 * up) : 0;
        this.tone.copy(this.deep).lerp(PALE, Math.min(1, amount * 1.5)).lerp(IODINE, Math.max(0, amount - 0.25));
        colors.setXYZ(v, this.tone.r, this.tone.g, this.tone.b);
      }
      colors.needsUpdate = true;
      column.material.opacity = 0.6 + (pole === 'anodo' ? strength * 0.25 : 0);
    });
    this.elbow.material.color.copy(KI).lerp(PALE, strength * 0.25);

    // Las barras viajan juntas y se separan al entrar en el tubo.
    this.spread += ((run.rods ? U.half : 0.14) - this.spread) * (1 - Math.exp(-dt * 9));
    this.rods.forEach((rod, i) => rod.position.setX((i ? 1 : -1) * this.spread));

    const cathode = run.pole(0) === 'catodo' ? 0 : 1;
    this.fizz.mesh.visible = false;
    if (run.running) this.fizz.show(new THREE.Vector3(LIMBS[cathode], U.bend + 0.12, Z), U.radius * 0.7, Math.max(0.1, level - 0.14), this.time, 0.9);

    const target = run.target;
    this.vials.forEach((vial, i) => vial.show(run.samples[i], run.samples[i].side ?? (i === target ? run.loaded : null), strength));
    const brown = (run.loaded ?? run.pole(run.limb)) === 'anodo';
    this.drawn.visible = run.drawn > 0.02;
    this.drawn.scale.y = Math.max(0.01, run.drawn * 0.6);
    this.drawn.material.color.copy(KI).lerp(PALE, brown ? 0.5 + strength * 0.5 : 0).lerp(IODINE, brown ? strength * 0.5 : 0);

    if (active === 'ki') {
      const mouth = this.mouth('ki', LIMBS[1]);
      if (mouth) this.stream.show(mouth, origin.y + this.surface, 0, KI, 0.5, this.time);
    } else if (active === 'cloroformo' || (active === 'fenolftaleina' && run.samples[target].added < 0.5)) {
      const x = this.vialX(target);
      const mouth = this.mouth(active, x);
      if (mouth) this.stream.show(mouth, origin.y + TUBES.y + 0.35, 0, WATERY, 0.55, this.time);
    } else if (active === 'pipeta' && run.loaded) {
      const tip = this.tool('pipeta').object.localToWorld(new THREE.Vector3(0, -PIPETTE / 2, 0));
      if (Math.abs(tip.x - origin.x - this.vialX(target)) < 0.1) this.stream.show(tip, origin.y + TUBES.y + 0.1, 0, this.drawn.material.color, 0.6, this.time);
    }
    this.source.show(run.running ? `${number(run.amps, 2)} A` : 'OFF', run.running);
    this.wires.update((id) => this.tool(id).object.position.clone().sub(origin), run.running ? -1 : 0, this.time);
    this.sign('Tiempo', `${number(run.minutes, 1)}\u00a0min`, DEVICE.x, 1);
    for (const limb of [0, 1]) {
      const pole = run.rods || run.mode === 'basico' ? run.pole(limb) : null;
      this.mark(limb, pole);
    }
  }

  private readonly poles: { pole: string | null; plate?: ReturnType<typeof buildPlate> }[] = [{ pole: null }, { pole: null }];
  /** Signo de cada rama, junto al codo. */
  private mark(limb: number, pole: string | null): void {
    const old = this.poles[limb];
    if (old.pole === pole) return;
    old.plate?.geometry.dispose();
    old.plate?.material.dispose();
    old.plate?.removeFromParent();
    this.poles[limb] = { pole };
    if (!pole) return;
    const plate = buildPlate(pole === 'anodo' ? 'Ánodo\u00a0(+)' : 'Cátodo\u00a0(−)', 0.8, 0.24, 90);
    plate.position.set(U.x + (limb ? 0.42 : -0.42), 0.14, Z + 0.34);
    this.bench.add(plate);
    this.poles[limb].plate = plate;
  }
}
const ROD = 1.15;
/** Centro de las barras de grafito dentro del tubo. */
const ROD_Y = 1.2;
