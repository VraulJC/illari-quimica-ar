import * as THREE from 'three';
import {
  BEAKER_SCALE, Bubbles, buildFlame, buildFunnelStand, buildSolid, buildStand, buildWatchGlass, COLLECTOR_SCALE, fillFunnel, FUNNEL_SIZE, FUNNEL_X, FUNNEL_Y, grains, overFunnel, type Pose, type Product, type Solid, SPOUT,
  type Tool, WATERY, WorkBench, Z,
} from './bench';
import {
  type BedId, BEDS, COLOR_RACK, COLOR_SLOTS, colorPlate, type ColorRun, type ColorToolId, COPPER_RACK, COPPER_SLOTS, copperPlate, CopperRun, type CopperToolId, letter, LIQUID_IDS, type LiquidId, LIQUIDS, type PieceId, PIECES,
  PLASTIC_RACK, plasticName, type PlasticRun, plasticSlots, type PlasticToolId, RAIN_RACK, RAIN_SLOTS, rainName, type RainRun, type RainToolId, TURBID_RACK, TURBID_SLOTS, turbidName, type TurbidRun, type TurbidToolId,
} from './env';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { buildMatch } from './masslab';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const columns = <T extends { id: string; name: string }>(slots: T[], step = 1) => slots.map((s, i) => ({ ...s, column: (i - (slots.length - 1) / 2) * step }));
const plain = (color: THREE.ColorRepresentation, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const bottle = (label: string, color: THREE.ColorRepresentation, opacity = 1) => new Bottle({ label, color: new THREE.Color(color), opacity, plastic: false });
const salt = () => bottle('NaCl', 0xf7f8fa);
const unprinted = (beaker: Beaker) => { for (const part of beaker.group.children) if (part.renderOrder === 6) part.visible = false; };
/** Segundos sobre un recipiente cuando hay varios: pasar por encima de otro no cuenta. */
const PASSING = 0.4;
const MUD = new THREE.Color(0x8a6238);
const BLUE = new THREE.Color(0x2f9be0);
const SLUDGE = new THREE.Color(0x58b4de);

// ---------- Juntar y filtrar: barro o cobre ----------

const CUP_X = 0.75;
const ML = 42;
const FLOCS = 260;

/** Un sólido que se forma, se hunde y queda en el filtro. */
export class FilterLab extends WorkBench<TurbidRun | CopperRun> {
  private readonly cup = new Beaker();
  private readonly flocs = new THREE.Group();
  private readonly collector = new Beaker();
  private readonly residue: Solid;
  private readonly heap: THREE.Group;
  private readonly drip = buildDrop(WATERY);
  private readonly patch: THREE.MeshStandardMaterial;
  private readonly copper: boolean;
  private current: object | null = null;

  constructor(renderer: THREE.WebGLRenderer, practice: () => TurbidRun | CopperRun) {
    const copper = practice() instanceof CopperRun;
    super(renderer, practice, columns<{ id: string; name: string }>(copper ? COPPER_SLOTS : TURBID_SLOTS));
    this.copper = copper;
    const texture = grains();
    this.patch = plain(0xfdfbf0, 0.9);
    for (const id of copper ? COPPER_RACK : TURBID_RACK) {
      const name = copper ? copperPlate(id as CopperToolId) : turbidName(id as TurbidToolId);
      if (id === 'alumbre') this.addBottle(id, bottle('Alumbre', 0xf3f4f2), name);
      else if (id === 'cal') this.addBottle(id, bottle('Ca(OH)₂', 0xffffff), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else if (id === 'agua') this.addBottle(id, bottle('H₂O', WATERY, 0.35), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else if (id === 'luna') {
        const { object, heap } = buildWatchGlass(texture);
        heap.visible = false;
        object.rotation.x = 0.35;
        this.addTool({ id, object: new THREE.Group().add(object), middle: 0.08, base: 0.14, scale: 1.3, heldScale: 1.3 }, name);
      } else if (id === 'tira') {
        const strip = mesh(new THREE.BoxGeometry(0.14, 0.9, 0.02), plain(0xffffff, 0.9), 5);
        const pad = mesh(new THREE.BoxGeometry(0.15, 0.2, 0.03), this.patch, 5);
        pad.position.y = -0.34;
        this.addTool({ id, object: new THREE.Group().add(strip, pad), base: 0.46, heldScale: 1 }, name);
      } else this.addEquipment(id, 'bagueta', name);
    }
    const color = plain(copper ? SLUDGE : MUD, 0.95);
    for (let i = 0; i < FLOCS; i++) {
      const floc = new THREE.Mesh(new THREE.IcosahedronGeometry(0.016 + ((i * 7) % 10) * 0.0025, 0), color);
      const [a, r] = [i * 2.4, Math.sqrt(((i * 37) % FLOCS) / FLOCS) * 0.46];
      floc.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      floc.userData.y = 0.1 + ((i * 53) % FLOCS) / FLOCS * 0.6;
      floc.userData.low = 0.07 + ((i * 53) % FLOCS) / FLOCS * 0.11;
      this.flocs.add(floc);
    }
    this.cup.group.add(this.flocs);
    this.addTool({ id: 'vaso', object: this.cup.group, middle: 0.6, scale: BEAKER_SCALE, heldScale: BEAKER_SCALE });
    const funnel = buildEquipment('embudo', FUNNEL_SIZE).object;
    funnel.position.set(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2, Z);
    this.residue = fillFunnel(funnel, texture);
    this.residue.material = color;
    this.bench.add(buildFunnelStand(), funnel, this.drip);
    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    const { object, heap } = buildWatchGlass(texture);
    heap.material = color;
    this.heap = object;
    this.addProduct({ id: 'agua', object: this.collector.group, bench: new THREE.Vector3(FUNNEL_X, 0, Z), base: 0, middle: 0.4, scale: COLLECTOR_SCALE, storedScale: 0.62 });
    this.addProduct({ id: 'barro', object, bench: new THREE.Vector3(CUP_X, 0, Z + 0.1), base: 0, middle: 0.1, scale: 1.5, storedScale: 1.4 });
  }
  protected home(tool: Tool, run: TurbidRun | CopperRun): number | 'mesa' | null {
    if (tool.id === 'vaso') return run.filter >= 1 ? null : 'mesa';
    return tool.id === 'luna' && run.filter >= 1 ? null : (this.copper ? COPPER_RACK : TURBID_RACK).indexOf(tool.id as 'bagueta');
  }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(CUP_X, 0, Z); }
  protected targetX(tool: string | null): number { return tool === 'vaso' || tool === 'tira' ? FUNNEL_X : CUP_X; }
  protected override carried(product: Product): string | null { const { products } = this.practice(); return (product.id === 'barro' ? products[1] : products[0]) ?? null; }
  protected pose(tool: Tool, run: TurbidRun | CopperRun, active: boolean): Pose | null {
    if (!active) return null;
    if (tool.id === 'bagueta') return this.stirPose(CUP_X);
    if (tool.id === 'tira') return this.on(FUNNEL_X + 0.3, 0.62, -0.25, 1, Z + 0.15);
    if (tool.id !== 'vaso') return this.on(CUP_X + 0.6, 1.2 * BEAKER_SCALE + 0.3, 1.78);
    const spill = overFunnel(1, smoothstep(run.filter, 0.05, 0.95), 0);
    return this.on(spill.x, spill.y, spill.tilt, spill.scale);
  }
  protected updateBench(run: TurbidRun | CopperRun, dt: number): void {
    const origin = this.bench.position;
    const pouring = run.active === 'vaso';
    const gone = smoothstep(run.filter, 0.05, 0.95);
    const isCopper = run instanceof CopperRun;
    // Cuánto sólido hay, cuánto se hundió y cuánto sigue en el agua.
    const solid = isCopper ? Math.min(1, run.mixed) : run.stir;
    const low = isCopper ? 1 - this.swirl : run.settle;
    const left = isCopper ? clamp(run.copper / 600, 0, 1) : 1 - run.stir * 0.55 - run.settle * 0.42;
    const from = isCopper ? BLUE : MUD;
    this.cup.setLiquid(WATERY.clone().lerp(from, Math.sqrt(left)), isCopper ? 0.3 + 0.35 * left : 0.3 + 0.62 * left, from);
    this.cup.clip(pouring && this.cup.group.rotation.z > 0.5 ? origin.y + SPOUT.y : null);
    if (this.swirl > 0.1) this.cup.disturb(this.swirl);
    this.cup.update(run === this.current ? dt : 10, (ML * (1 - gone)) / 50, 0);
    this.current = run;
    this.flocs.children.forEach((floc, i) => {
      floc.visible = i / FLOCS < solid && i / FLOCS >= gone;
      floc.position.y = Math.min(lerp(floc.userData.y, floc.userData.low, smoothstep(low, 0, 1)), Math.max(0.08, this.cup.surfaceY - 0.03)) + Math.sin(this.time * 5 + i) * 0.03 * this.swirl;
    });
    const caught = gone * Math.max(0.15, solid);
    this.residue.visible = gone > 0.03 && !run.ready;
    this.residue.scale.setScalar(Math.max(0.001, Math.cbrt(caught)));
    this.heap.visible = run.ready;
    this.heap.children[1].scale.setScalar(Math.cbrt(Math.max(0.15, solid)));
    const rest = isCopper ? left : 0.03;
    this.collector.setLiquid(WATERY.clone().lerp(from, Math.sqrt(rest)), 0.38 + rest * 0.3, from);
    this.collector.update(dt, (38 * smoothstep(run.filter, 0.15, 1)) / 50, 0);
    if (pouring && gone > 0.02 && gone < 0.97) this.stream.show(new THREE.Vector3(origin.x + SPOUT.x, origin.y + SPOUT.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, WATERY.clone().lerp(from, Math.sqrt(left)), 0.6, this.time);
    this.drip.visible = pouring && run.filter > 0.12;
    const t = (this.time * 2.6) % 1;
    this.drip.position.set(FUNNEL_X, lerp(FUNNEL_Y - 0.04, this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    const mouth = (run.active === 'alumbre' || run.active === 'cal') && this.mouth(run.active, CUP_X);
    if (mouth) this.stream.show(mouth, origin.y + this.cup.surfaceY * BEAKER_SCALE, -0.3, new THREE.Color(0xffffff), 1, this.time);
    if (!isCopper) return;
    this.patch.color.set(0xfdfbf0).lerp(new THREE.Color(0x7a3fa0), run.dip * Math.min(1, 0.06 + Math.sqrt(run.copper / 600)));
    this.sign('pH', run.pH.toFixed(1).replace('.', ','), 0.35, 0.8);
    this.sign('Cobre', run.final === null ? '?' : `${run.final.toFixed(1).replace('.', ',')}\u00a0mg/L`, 1.35, 1);
  }
}

// ---------- Lluvia ácida ----------

const JAR = { x: -0.1, scale: 1.45 };
const SPOON_Y = 0.98;
const GREEN = new THREE.Color(0x2fa84f);
const YELLOW = new THREE.Color(0xf0c419);
const RED = new THREE.Color(0xdb3327);
const indicator = (pH: number) => (pH > 5 ? YELLOW.clone().lerp(GREEN, (pH - 5) / 2) : RED.clone().lerp(YELLOW, clamp((pH - 3.2) / 1.8, 0, 1)));

function buildMarble(): THREE.Group {
  const veins = paint(256, 256, (ctx) => {
    ctx.fillStyle = '#f4f2ee';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(110,116,128,.55)';
    for (let i = 0; i < 9; i++) {
      ctx.lineWidth = 2 + (i % 3) * 2;
      ctx.beginPath();
      ctx.moveTo(i * 34 - 30, 0);
      ctx.bezierCurveTo(i * 34 + 40, 80, i * 34 - 50, 160, i * 34 + 50, 256);
      ctx.stroke();
    }
  });
  const block = mesh(new THREE.DodecahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ map: veins, roughness: 0.35, flatShading: true }));
  block.scale.set(1.15, 0.85, 0.9);
  block.castShadow = true;
  return new THREE.Group().add(block);
}

export class RainLab extends WorkBench<RainRun> {
  private readonly jar = new Beaker();
  private readonly lump = buildMarble();
  private readonly heap: Solid;
  private readonly spoon = new THREE.Group();
  private readonly lid: THREE.Mesh;
  private readonly fog: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly flame = buildFlame();
  private readonly match = buildMatch();
  private readonly gas = new Bubbles();
  private readonly fizz = new Bubbles();
  private current: RainRun | null = null;
  constructor(renderer: THREE.WebGLRenderer, practice: () => RainRun) {
    super(renderer, practice, columns(RAIN_SLOTS));
    for (const id of RAIN_RACK) {
      const name = rainName(id);
      if (id === 'indicador') this.addBottle(id, bottle('pH', GREEN, 0.8), name);
      else if (id === 'azufre') this.addBottle(id, bottle('S', 0xf2d21e), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else if (id === 'fosforo') this.addTool({ id, object: this.match.object, middle: 0.4, base: 0.05, heldScale: 1 }, name);
      else if (id === 'marmol') this.addTool({ id, object: buildMarble(), base: 0.24, scale: 1.25, heldScale: 1.25 }, name);
      else this.addEquipment(id, 'bagueta', name);
    }
    unprinted(this.jar);
    const metal = new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
    const bowl = mesh(new THREE.LatheGeometry(v2([[0, 0], [0.12, 0.015], [0.2, 0.09], [0.21, 0.09], [0.13, -0.01], [0, -0.02]]), 36), metal, 2);
    const rod = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 12), metal, 2);
    rod.position.set(0.21, 0.5, 0);
    this.heap = buildSolid(grains(), [[0.17, 0], [0.13, 0.05], [0.06, 0.1], [0, 0.11]]);
    this.heap.material.color.set(0xf2d21e);
    this.heap.position.y = 0.04;
    this.flame.position.y = 0.08;
    this.spoon.add(bowl, rod, this.heap, this.flame);
    this.spoon.position.y = SPOON_Y / JAR.scale;
    this.spoon.scale.setScalar(1 / JAR.scale * 1.1);
    this.fog = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 40).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xf2f4f6, transparent: true, opacity: 0, depthWrite: false }), 4) as typeof this.fog;
    this.lid = mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.03, 48), new THREE.MeshStandardMaterial({ color: 0xcfe2ec, transparent: true, opacity: 0.55, roughness: 0.1 }), 5);
    this.lid.position.y = 1.23;
    this.lump.scale.setScalar(0.8 / JAR.scale);
    this.jar.group.add(this.spoon, this.fog, this.lid, this.lump);
    this.bench.add(this.gas.mesh, this.fizz.mesh);
    this.addProduct({ id: 'acida', object: this.jar.group, bench: new THREE.Vector3(JAR.x, 0, Z), base: 0, middle: 0.45, scale: JAR.scale, storedScale: 0.62 });
  }
  protected home(tool: Tool, run: RainRun): number | null { return tool.id === 'marmol' && run.ready ? null : RAIN_RACK.indexOf(tool.id as RainToolId); }
  protected targetX(): number { return JAR.x; }
  protected pose(tool: Tool, _run: RainRun, active: boolean): Pose | null {
    if (!active) return null;
    if (tool.id === 'fosforo') return this.on(JAR.x + 0.16, SPOON_Y + 0.2, -0.5, 1, Z + 0.1);
    if (tool.id === 'marmol') return this.on(JAR.x - 0.12, 0.32, 0.2, 0.8);
    return this.on(JAR.x + (tool.id === 'azufre' ? 0.56 : 0.48), 1.2 * JAR.scale + 0.24, 1.78, 0.9);
  }
  protected updateBench(run: RainRun, dt: number): void {
    const origin = this.bench.position;
    const stored = run.stored.size > 0;
    const tint = WATERY.clone().lerp(indicator(run.pH), run.ink);
    this.jar.setLiquid(tint, 0.35 + 0.4 * run.ink, tint);
    this.jar.update(run === this.current ? dt : 10, 0.52, 0);
    this.current = run;
    this.heap.visible = run.sulfur > 0.02 && run.burn < 0.99;
    this.heap.scale.setScalar(Math.cbrt(Math.max(0.001, run.sulfur * (1 - run.burn))));
    this.flame.visible = run.burning;
    this.flame.scale.set(1.5, 1.05 + 0.12 * Math.sin(this.time * 29), 1.5);
    this.match.flame.visible = run.active === 'fosforo';
    this.lid.visible = run.light >= 1 && run.burn < 1;
    const water = this.jar.surfaceY;
    this.fog.position.y = water;
    this.fog.scale.y = Math.max(0.01, 1.2 - water);
    this.fog.material.opacity = run.light >= 1 ? 0.4 * smoothstep(run.burn, 0, 0.35) * (1 - smoothstep(run.burn, 0.7, 1)) : 0;
    this.lump.visible = run.ready;
    this.lump.position.set(-0.12 / JAR.scale, 0.2, 0);
    this.gas.show(new THREE.Vector3(JAR.x, SPOON_Y + 0.15, Z), 0.16, 0.5, this.time * 0.6, run.burning ? 0.5 : 0);
    this.fizz.show(new THREE.Vector3(JAR.x - 0.12, 0.25, Z), 0.28, 0.45, this.time, run.active === 'marmol' ? 0.8 : 0);
    const { active } = run;
    if (active === 'indicador' || active === 'azufre') {
      const from = this.mouth(active, JAR.x);
      if (from) this.stream.show(from, origin.y + (active === 'azufre' ? SPOON_Y + 0.08 : water * JAR.scale), -0.3, active === 'azufre' ? new THREE.Color(0xf2d21e) : GREEN, active === 'azufre' ? 1 : 0.8, this.time);
    }
    this.sign('pH', run.ink >= 1 && !stored ? run.pH.toFixed(1).replace('.', ',') : undefined, 1.35, 0.9);
  }
}

// ---------- Arena o carbón ----------

const BED_X: Record<BedId, number> = { arena: -0.95, carbon: 0.95 };
const TUBE = { y: 0.88, tall: 0.94, r: 0.26, bed: 0.58 };
const DYE = new THREE.Color(0x7a2fc0);
const SMALL = 0.66;

export class ColorLab extends WorkBench<ColorRun> {
  private readonly cups: Record<BedId, Beaker>;
  private readonly fills: Record<BedId, THREE.Mesh>;
  private readonly waters: Record<BedId, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
  private readonly drips: Record<BedId, THREE.Mesh>;
  constructor(renderer: THREE.WebGLRenderer, practice: () => ColorRun) {
    super(renderer, practice, columns(COLOR_SLOTS));
    this.dwell = PASSING;
    for (const id of COLOR_RACK) {
      const name = colorPlate(id);
      if (id === 'arena') this.addBottle(id, bottle('Arena', 0xd9b679), name);
      else if (id === 'carbon') this.addBottle(id, bottle('C', 0x1d1e22), name);
      else if (id === 'tenida') this.addBottle(id, bottle('Tinte', DYE, 0.75), name);
      else if (id === 'sal') this.addBottle(id, salt(), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, 'bagueta', name);
    }
    const texture = grains();
    const each = <T>(make: (bed: BedId) => T) => Object.fromEntries(BEDS.map((b) => [b, make(b)])) as Record<BedId, T>;
    const { r, tall, y } = TUBE;
    const inside = new THREE.CylinderGeometry(r - 0.025, r - 0.025, 1, 40).translate(0, 0.5, 0);
    this.fills = each((b) => mesh(inside, new THREE.MeshStandardMaterial({ map: texture, color: b === 'arena' ? 0xe3c48c : 0x2a2b30, roughness: 1 }), 1));
    this.waters = each(() => mesh(inside, new THREE.MeshStandardMaterial({ color: DYE, transparent: true, opacity: 0.7, roughness: 0.1, depthWrite: false }), 3) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>);
    this.drips = each((b) => buildDrop(b === 'arena' ? DYE : WATERY));
    this.cups = each(() => new Beaker());
    for (const bed of BEDS) {
      const x = BED_X[bed];
      const wall = glassShell(new THREE.LatheGeometry(v2([[0.05, -0.16], [0.06, -0.02], [r, 0.04], [r, tall - 0.02], [r + 0.04, tall], [r - 0.015, tall]]), 48));
      const tube = new THREE.Group().add(this.fills[bed], this.waters[bed], ...wall);
      tube.position.set(x, y, Z);
      const stand = buildStand(-0.62, 1.95, y + 0.62, r + 0.02);
      stand.position.set(x, 0, Z - 0.02);
      const cup = this.cups[bed];
      unprinted(cup);
      cup.group.scale.setScalar(SMALL);
      const plate = buildPlate(bed === 'arena' ? 'Arena' : 'Carbón', 1, 0.34, 130);
      plate.position.set(0, 1, 0.62);
      cup.group.add(plate);
      this.bench.add(stand, tube, this.drips[bed]);
      this.addProduct({ id: bed === 'arena' ? 'color' : 'limpia', object: cup.group, bench: new THREE.Vector3(x, 0, Z), base: 0, middle: 0.5, scale: SMALL, storedScale: 0.64 });
    }
  }
  protected home(tool: Tool): number { return COLOR_RACK.indexOf(tool.id as ColorToolId); }
  protected targetX(tool: string | null): number { const run = this.practice(); return BED_X[tool as BedId] ?? BED_X[run.active ? run.at : run.near]; }
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near: BedId = at.x < 0 ? 'arena' : 'carbon';
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    super.update(dt);
  }
  protected pose(_tool: Tool, run: ColorRun, active: boolean): Pose | null {
    if (!active) return null;
    const side = run.at === 'carbon' ? -1 : 1;
    return this.on(BED_X[run.at] + side * 0.54, TUBE.y + TUBE.tall + 0.24, side * 1.78, 0.88);
  }
  protected updateBench(run: ColorRun, dt: number): void {
    for (const bed of BEDS) {
      const [full, passed] = [run.bed[bed], run.passed[bed]];
      this.fills[bed].visible = full > 0.01;
      this.fills[bed].scale.y = Math.max(0.01, TUBE.bed * full);
      this.fills[bed].position.y = 0.02;
      const over = 0.24 * smoothstep(passed, 0, 0.25) * (1 - smoothstep(passed, 0.7, 1));
      this.waters[bed].visible = over > 0.01;
      this.waters[bed].position.y = 0.02 + TUBE.bed;
      this.waters[bed].scale.y = Math.max(0.01, over);
      const tint = bed === 'arena' ? DYE : WATERY;
      this.cups[bed].setLiquid(tint, bed === 'arena' ? 0.7 : 0.4, tint);
      this.cups[bed].update(dt, 0.62 * smoothstep(passed, 0.2, 1), 0);
      this.drips[bed].visible = run.active === 'tenida' && run.at === bed && passed > 0.2;
      const t = (this.time * 2.6) % 1;
      this.drips[bed].position.set(BED_X[bed], lerp(TUBE.y - 0.18, this.cups[bed].surfaceY * SMALL, t * t), Z);
    }
    const { active } = run;
    const from = active && this.mouth(active, BED_X[run.at]);
    if (!active || !from) return;
    const top = this.bench.position.y + TUBE.y + (active === 'tenida' ? TUBE.bed + 0.1 : 0.05 + TUBE.bed * run.bed[run.at]);
    this.stream.show(from, top, -0.3, active === 'tenida' ? DYE : new THREE.Color(active === 'arena' ? 0xd9b679 : 0x1d1e22), active === 'tenida' ? 0.8 : 1, this.time);
  }
}

// ---------- Plásticos ----------

const VAT_X: Record<LiquidId, number> = { alcohol: -1.5, agua: -0.52, salada: 0.46 };
const VAT = 0.85;
const TABLE_X = 1.45;
const PIECE_COLORS: Record<PieceId, number> = { pa: 0xe9554a, pb: 0x3f8fe0, pc: 0xf0b429, pd: 0x3da35d };

/** Trozo de plástico con su letra. */
function buildPiece(piece: PieceId): THREE.Group {
  const map = paint(128, 128, (ctx) => {
    ctx.fillStyle = `#${PIECE_COLORS[piece].toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = piece === 'pc' ? '#08090c' : '#ffffff';
    ctx.font = `800 108px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter(piece), 64, 70);
  });
  const side = plain(PIECE_COLORS[piece], 0.4);
  const front = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.27, 0.08), [side, side, side, side, front, side]);
  block.castShadow = true;
  const beads = new THREE.Group();
  const air = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 9; i++) {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022 + (i % 3) * 0.006, 10, 8), air);
    const a = (i / 9) * Math.PI * 2;
    bead.position.set(Math.cos(a) * 0.155, Math.sin(a) * 0.155, 0.05);
    beads.add(bead);
  }
  beads.name = 'burbujas';
  return new THREE.Group().add(block, beads);
}

/** Cuaderno con lo que hizo cada pieza en cada líquido. */
class Table {
  readonly object = new THREE.Group();
  private readonly map = paint(660, 1000, () => {});
  private key = '';
  constructor() {
    const cover = mesh(new THREE.BoxGeometry(1.03, 1.55, 0.06), plain(0x1b2f6e, 0.7));
    cover.castShadow = true;
    const page = mesh(new THREE.PlaneGeometry(0.97, 1.47), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    page.position.z = 0.032;
    const lean = new THREE.Group().add(cover, page);
    lean.position.y = 0.78;
    lean.rotation.x = -0.08;
    this.object.add(lean);
  }
  show(run: PlasticRun): void {
    const ready = PIECES.every((p) => run.place[p]) && !run.done;
    const key = JSON.stringify(run.seen) + ready;
    if (key === this.key) return;
    this.key = key;
    const ctx = (this.map.image as HTMLCanvasElement).getContext('2d')!;
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(0, 0, 660, 1000);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const x = (i: number) => 215 + i * 170;
    ctx.fillStyle = '#1b2f6e';
    ctx.font = `700 82px ${FONT}`;
    ['Alc.', 'Agua', 'Sal.'].forEach((t, i) => ctx.fillText(t, x(i), 66, 162));
    PIECES.forEach((p, row) => {
      const y = 190 + row * 160;
      ctx.fillStyle = '#c3d2dc';
      ctx.fillRect(20, y - 80, 620, 4);
      ctx.fillStyle = '#08090c';
      ctx.font = `800 96px ${FONT}`;
      ctx.fillText(letter(p), 70, y + 4);
      LIQUID_IDS.forEach((l, i) => {
        const up = run.seen[p][l];
        if (up === undefined) return;
        // Flecha: arriba si flotó, abajo si se hundió.
        const s = up ? -1 : 1;
        ctx.fillStyle = up ? '#1d6fd0' : '#b3261e';
        ctx.beginPath();
        for (const [dx, dy] of [[0, 52], [44, 4], [17, 4], [17, -48], [-17, -48], [-17, 4], [-44, 4]]) ctx.lineTo(x(i) + dx, y + dy * s);
        ctx.fill();
      });
    });
    ctx.fillStyle = ready ? '#e3a43c' : '#95b3b8';
    ctx.beginPath();
    ctx.roundRect(40, 840, 580, 130, 26);
    ctx.fill();
    ctx.fillStyle = '#08090c';
    ctx.font = `700 78px ${FONT}`;
    ctx.fillText('Ya lo sé', 330, 910);
    this.map.needsUpdate = true;
  }
}

export class PlasticLab extends WorkBench<PlasticRun> {
  private readonly vats: Record<LiquidId, Beaker>;
  private readonly table = new Table();
  private current: PlasticRun | null = null;
  constructor(renderer: THREE.WebGLRenderer, practice: () => PlasticRun) {
    super(renderer, practice, columns(plasticSlots(), 0.76));
    this.dwell = PASSING;
    for (const id of PLASTIC_RACK) {
      const name = plasticName(id);
      if (id === 'bagueta') this.addEquipment(id, 'bagueta', name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addTool({ id, object: buildPiece(id as PieceId), base: 0.34, scale: 2.3, heldScale: 1.6, placed: 'monta' }, name);
    }
    this.vats = Object.fromEntries(LIQUID_IDS.map((l) => [l, new Beaker()])) as Record<LiquidId, Beaker>;
    for (const l of LIQUID_IDS) {
      unprinted(this.vats[l]);
      this.vats[l].group.scale.setScalar(VAT);
      this.vats[l].group.position.set(VAT_X[l], 0, Z);
      this.bench.add(this.vats[l].group);
    }
    this.addTool({ id: 'cuaderno', object: this.table.object, middle: 0.7, heldScale: 1, tap: true });
    for (const p of PIECES) this.addProduct({ id: p, object: buildPiece(p), bench: new THREE.Vector3(), base: 0.14, middle: 0, scale: 0.9, storedScale: 2 });
  }
  protected home(tool: Tool, run: PlasticRun): number | 'mesa' | null {
    if (tool.id === 'cuaderno') return 'mesa';
    if (tool.id === 'bagueta' || tool.id === 'papel') return PLASTIC_RACK.indexOf(tool.id);
    return run.done ? null : run.place[tool.id as PieceId] ? 'mesa' : PLASTIC_RACK.indexOf(tool.id as PlasticToolId);
  }
  /** Lugar de una pieza dentro de su vaso. */
  private spot(piece: PieceId): THREE.Vector3 {
    const run = this.practice();
    const at = run.place[piece] ?? 'agua';
    const i = PIECES.indexOf(piece);
    const up = run.floats(piece);
    const surface = this.vats[at].surfaceY * VAT;
    return new THREE.Vector3(VAT_X[at] + (i - 1.5) * 0.205, up ? surface + (i % 2 ? 0.02 : -0.02) + Math.sin(this.time * 2 + i) * 0.012 : 0.19, Z + (i % 2 ? 0.02 : 0.1));
  }
  protected override benchHome(tool: Tool): THREE.Vector3 { return tool.id === 'cuaderno' ? new THREE.Vector3(TABLE_X, 0, Z - 0.1) : this.spot(tool.id as PieceId); }
  protected targetX(tool: string | null): number { const run = this.practice(); return tool === 'cuaderno' ? TABLE_X : VAT_X[tool as LiquidId] ?? VAT_X[run.active ? run.at : run.near]; }
  protected override carried(product: Product): string | null { return this.practice().plastic(product.id as PieceId); }
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = LIQUID_IDS.reduce((best, l) => (Math.abs(VAT_X[l] - at.x) < Math.abs(VAT_X[best] - at.x) ? l : best));
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    for (const p of PIECES) {
      this.tool(p).scale = run.place[p] ? 0.9 : 2.3;
      this.products.find((x) => x.id === p)!.bench.copy(this.spot(p));
    }
    super.update(dt);
  }
  protected pose(tool: Tool, run: PlasticRun, active: boolean): Pose | null {
    if (!active || tool.id !== 'bagueta') return null;
    const pose = this.stirPose(VAT_X[run.at]);
    pose.at.y = this.bench.position.y + 0.86;
    pose.scale = 1.3;
    return pose;
  }
  protected updateBench(run: PlasticRun, dt: number): void {
    for (const l of LIQUID_IDS) {
      const tint = l === 'alcohol' ? new THREE.Color(0xe2e6c8) : l === 'agua' ? WATERY : new THREE.Color(0xa9d3d6);
      this.vats[l].setLiquid(tint, 0.38, tint);
      if (run.active === 'bagueta' && run.at === l && this.swirl > 0.1) this.vats[l].disturb(this.swirl);
      this.vats[l].update(run === this.current ? dt : 10, 0.95, 0);
      this.sign(LIQUIDS[l].name, LIQUIDS[l].density.toFixed(2).replace('.', ','), VAT_X[l], 0.9);
    }
    this.current = run;
    for (const p of PIECES) {
      const stuck = run.place[p] !== undefined && !run.free.has(p);
      this.tool(p).object.getObjectByName('burbujas')!.visible = stuck;
      const product = this.products.find((x) => x.id === p)!;
      product.object.visible = run.done;
      product.object.getObjectByName('burbujas')!.visible = stuck && !run.stored.has(run.plastic(p));
    }
    this.table.show(run);
  }
}
