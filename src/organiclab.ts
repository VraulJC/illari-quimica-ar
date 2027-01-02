import * as THREE from 'three';
import {
  type BenchPractice, Bubbles, buildFlame, buildFunnelStand, buildRuler, buildSolid, buildTube, buildWatchGlass, COLLECTOR_SCALE, type Fill, fillFunnel, FUNNEL_SIZE, FUNNEL_X, FUNNEL_Y, grains, overFunnel, type Pose, type Product, type Solid, SPOUT, type Tool,
  WATERY, WorkBench, Z,
} from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, mesh, paint } from './glassware';
import { buildPaper } from './hydrolysislab';
import { buildTripod } from './mixlab';
import {
  ASPIRIN_RACK, ASPIRIN_SLOTS, aspirinName, type AspirinRun, type AspirinToolId, CUP_IDS, type CupId, POWDER, RIGHT_RACK, RIGHT_SLOTS, rightPlate, type RightRun, type RightToolId, SLIME_RACK, SLIME_SLOTS, slimePlate, type SlimeRun,
  type SlimeToolId, SOAP_RACK, SOAP_SLOTS, soapPlate, type SoapRun, type SoapToolId, STARCH_RACK, STARCH_SLOTS, starchPlate, type StarchRun, type StarchToolId,
} from './organic';
import { buildIce } from './solubilitylab';
import { buildLens } from './stateslab';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const columns = <T extends { id: string; name: string }>(slots: T[]) => slots.map((s, i) => ({ ...s, column: i - (slots.length - 1) / 2 }));
const plain = (color: THREE.ColorRepresentation, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const bottle = (label: string, color: THREE.ColorRepresentation, opacity = 1) => new Bottle({ label, color: new THREE.Color(color), opacity, plastic: false });
const unprinted = (beaker: Beaker) => { for (const part of beaker.group.children) if (part.renderOrder === 6) part.visible = false; };
const BOTTLES: Record<string, [string, number, number]> = {
  almidon: ['Almidón', 0xfbfaf5, 1], vinagre: ['Vinagre', 0xe6dcae, 0.4], glicerina: ['Glicerina', 0xf0f2ea, 0.5], sal: ['NaCl', 0xf7f8fa, 1], cola: ['Cola', 0xc9efdc, 1], borax: ['Bórax', 0xd2e6ee, 0.45], aceite: ['Aceite', 0xe8b92a, 0.75],
  naoh: ['NaOH', 0xdbe8ee, 0.45], agua: ['H₂O', 0xc4dbe6, 0.35], salicilico: ['C₇H₆O₃', 0xffffff, 1], anhidrido: ['C₄H₆O₃', 0xdfe9ec, 0.45], acido: ['H₃PO₄', 0xe4eaea, 0.45], fecl: ['FeCl₃', 0xe0931f, 0.85],
};
const tint = (id: string) => new THREE.Color(BOTTLES[id][1]);
/** Segundos sobre un vaso cuando hay varios: pasar por encima de otro no cuenta. */
const PASSING = 0.4;

/** Lo común: el estante se llena según el nombre de cada cosa. */
abstract class OrganicLab<Run extends BenchPractice> extends WorkBench<Run> {
  protected fillRack(ids: readonly string[], name: (id: string) => string): void {
    for (const id of ids) {
      if (BOTTLES[id]) this.addBottle(id, bottle(...BOTTLES[id]), name(id));
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name(id));
      else if (id === 'lupa') this.addTool({ id, object: buildLens(), base: 0.43, scale: 0.55, heldScale: 0.8 }, name(id));
      else if (id === 'hielo') this.addTool({ id, object: buildIce(), base: 0.38, scale: 1.1, heldScale: 1 }, name(id));
      else if (id === 'regla') this.addTool({ id, object: buildRuler(RULER, 50), base: 0.12, scale: 0.84, heldScale: 1 }, name(id));
      else this.addEquipment(id, id as 'bagueta', name(id), id === 'mechero' ? 'retira' : undefined);
    }
  }
  /** Chorro del frasco que se está usando. */
  protected pourFrom(id: string, x: number, toY: number): void {
    const from = this.mouth(id, x);
    if (from) this.stream.show(from, this.bench.position.y + toY, -0.3, tint(id), Math.max(0.5, BOTTLES[id][2]), this.time);
  }
}

// ---------- Vaso sobre el trípode: plástico y jabón ----------

const POT = { x: -1.18, y: 0.62, scale: 0.86 };
const BURNER = 0.42;

abstract class PotLab<Run extends StarchRun | SoapRun> extends OrganicLab<Run> {
  protected readonly pot = new Beaker();
  private readonly flame = buildFlame();
  private readonly steam = new Bubbles();
  private current: Run | null = null;
  protected mount(): void {
    unprinted(this.pot);
    this.pot.group.scale.setScalar(POT.scale);
    const tripod = buildTripod(POT.y);
    tripod.position.set(POT.x, 0, Z);
    this.flame.position.set(POT.x, BURNER - 0.04, Z);
    this.bench.add(tripod, this.flame, this.steam.mesh);
  }
  protected potPose(tool: Tool, active: boolean): Pose | null {
    if (!active) return null;
    if (tool.id === 'mechero') return this.on(POT.x, BURNER / 2, 0, BURNER);
    if (tool.id === 'bagueta') {
      const pose = this.stirPose(POT.x);
      pose.at.y = this.bench.position.y + POT.y + 0.88;
      pose.scale = 1.25;
      return pose;
    }
    return BOTTLES[tool.id] ? this.on(POT.x + 0.54, POT.y + 1.2 * POT.scale + 0.22, 1.78, 0.9) : null;
  }
  protected showPot(run: Run, dt: number, color: THREE.Color, opacity: number, level: number): void {
    this.pot.setLiquid(color, opacity, color);
    if (this.swirl > 0.1) this.pot.disturb(this.swirl);
    this.pot.update(run === this.current ? dt : 10, level, 0);
    this.current = run;
    this.flame.visible = run.heating;
    this.flame.scale.set(0.9, 0.9 + 0.07 * Math.sin(this.time * 31), 0.9);
    this.steam.show(new THREE.Vector3(POT.x, POT.y + 1, Z), 0.3, 0.45, this.time * 0.5, run.heating && run.of('mechero') > 0.4 ? 0.3 : 0);
    if (run.active && BOTTLES[run.active]) this.pourFrom(run.active, POT.x, POT.y + this.pot.surfaceY * POT.scale);
  }
}

/** Lámina que se dobla en arco, o se parte en dos. */
class Film {
  readonly object = new THREE.Group();
  private readonly halves: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>[];
  constructor(private readonly brittle: boolean) {
    const look = { roughness: 0.25, side: THREE.DoubleSide, transparent: true } as const;
    const material = new THREE.MeshStandardMaterial(brittle ? { ...look, color: 0xf3efe0, opacity: 0.95 } : { ...look, color: 0xf0d9a0, opacity: 0.78 });
    this.halves = [0, 1].map(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 14, 1), material));
    for (const h of this.halves) h.castShadow = true;
    const sheet = new THREE.Group().add(...this.halves);
    sheet.rotation.x = 0.55;
    this.object.add(sheet);
    this.bend(0);
  }
  /** `k` va de plana a doblada del todo. */
  bend(k: number): void {
    const [wide, deep] = [0.98, 0.62];
    const broken = this.brittle && k > 0.35;
    const turn = Math.max(0.001, this.brittle ? Math.min(k, 0.35) * 1.6 : k * 3.4);
    this.halves.forEach((half, side) => {
      const p = half.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = (i % 15) / 14;
        const s = (side + u) / 2 - 0.5;
        const z = (i < 15 ? -0.5 : 0.5) * deep;
        if (broken) {
          // Borde irregular y mitades caídas.
          const jag = (side ? 1 - u : u) > 0.98 ? Math.sin(z * 40) * 0.05 : 0;
          const away = 0.09 * smoothstep(k, 0.35, 0.6);
          p.setXYZ(i, s * wide + (side ? away : -away) + jag, -Math.abs(s) * 0.2 * (1 - smoothstep(k, 0.35, 0.8)), z + (side ? 0.05 : -0.05) * smoothstep(k, 0.35, 0.8));
        } else p.setXYZ(i, (Math.sin(turn * s) / turn) * wide, ((Math.cos(turn * s) - 1) / turn) * wide + k * 0.34, z);
      }
      p.needsUpdate = true;
      half.geometry.computeVertexNormals();
    });
  }
}

const FILMS: Record<'seca' | 'blanda', number> = { seca: 0.18, blanda: 1.38 };
export class StarchLab extends PotLab<StarchRun> {
  private readonly films = { seca: new Film(true), blanda: new Film(false) };
  /** Las láminas mientras se secan. */
  private readonly wet = { seca: new Film(false), blanda: new Film(false) };
  private readonly kept = { seca: new Film(true), blanda: new Film(false) };
  constructor(renderer: THREE.WebGLRenderer, practice: () => StarchRun) {
    super(renderer, practice, columns(STARCH_SLOTS));
    this.fillRack(STARCH_RACK, (id) => starchPlate(id as StarchToolId));
    this.mount();
    this.bench.add(this.pot.group);
    this.pot.group.position.set(POT.x, POT.y, Z);
    for (const [id, text, product] of [['seca', 'Sin glicerina', 'quiebra'], ['blanda', 'Con glicerina', 'dobla']] as const) {
      const plate = buildPlate(text, 1.12, 0.36, 90);
      plate.position.set(FILMS[id], 0.24, Z + 0.62);
      plate.name = `placa-${id}`;
      this.wet[id].object.position.set(FILMS[id], 0.85, Z);
      this.bench.add(plate, this.wet[id].object);
      this.addTool({ id, object: this.films[id].object, middle: 0, heldScale: 1, tap: true });
      this.addProduct({ id: product, object: this.kept[id].object, bench: new THREE.Vector3(FILMS[id], 0.85, Z), base: 0.34, middle: 0, scale: 1, storedScale: 1 });
    }
  }
  protected home(tool: Tool, run: StarchRun): number | 'mesa' | null {
    if (tool.id === 'seca' || tool.id === 'blanda') return run.dry >= 1 && !run.ready ? 'mesa' : null;
    return STARCH_RACK.indexOf(tool.id as StarchToolId);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 { return new THREE.Vector3(FILMS[tool.id as 'seca'], 0.85, Z); }
  protected targetX(tool: string | null): number { return FILMS[tool as 'seca'] ?? POT.x; }
  protected pose(tool: Tool, _run: StarchRun, active: boolean): Pose | null { return this.potPose(tool, active); }
  protected updateBench(run: StarchRun, dt: number): void {
    const cooked = run.of('mechero');
    const milky = WATERY.clone().lerp(new THREE.Color(0xfaf8f0), run.of('almidon'));
    const thick = milky.lerp(new THREE.Color(0xefe3bf), cooked);
    const level = 0.5 + 0.06 * (run.of('vinagre') + run.of('glicerina'));
    this.showPot(run, dt, thick, lerp(0.4 + 0.5 * run.of('almidon'), 0.8, cooked), level * (1 - smoothstep(run.dry, 0, 0.3)));
    for (const id of ['seca', 'blanda'] as const) {
      this.films[id].bend(run.of(id));
      this.kept[id].bend(run.of(id) * (id === 'blanda' ? 0.7 : 1));
      this.bench.getObjectByName(`placa-${id}`)!.visible = run.dry > 0.1;
      this.wet[id].object.visible = run.drying && run.dry > 0.1;
      this.wet[id].object.scale.setScalar(smoothstep(run.dry, 0.1, 0.35));
      this.products.find((p) => p.id === (id === 'seca' ? 'quiebra' : 'dobla'))!.object.visible = run.ready;
    }
  }
}

// ---------- Jabón ----------

const TUBES = { separa: 0.3, junta: 1.35 };
const TUBE = { r: 0.3, tall: 1.3 };
const OIL = tint('aceite');
const CREAM = new THREE.Color(0xf4ead0);

/** Tubo con agua y aceite, que pueden mezclarse. */
class OilTube {
  readonly object = new THREE.Group();
  private readonly water: Fill;
  private readonly oil: Fill;
  constructor(text: string) {
    const { object, fill } = buildTube(TUBE.r, TUBE.tall);
    this.water = fill;
    this.water.scale.y = 0.46;
    this.oil = mesh(new THREE.CylinderGeometry(TUBE.r * 0.9, TUBE.r * 0.9, 0.34, 40), new THREE.MeshStandardMaterial({ color: OIL, transparent: true, opacity: 0.8, roughness: 0.12, depthWrite: false }), 3) as Fill;
    this.oil.position.y = 0.025 + 0.46 + 0.17;
    const plate = buildPlate(text, 0.94, 0.34, 90);
    plate.position.set(0, 1.08, TUBE.r + 0.04);
    this.object.add(object, this.oil, plate);
  }
  show(mixed: number, soap: number): void {
    const milk = new THREE.Color(0xf3ebcf);
    this.water.material.color.copy(WATERY).lerp(CREAM, soap * 0.5).lerp(milk, mixed);
    this.water.material.opacity = lerp(0.45 + soap * 0.2, 0.95, mixed);
    this.oil.material.color.copy(OIL).lerp(milk, mixed);
    this.oil.material.opacity = lerp(0.8, 0.95, mixed);
    // Mezclado del todo es un solo líquido.
    this.oil.visible = mixed < 0.98;
    this.water.scale.y = this.oil.visible ? 0.46 : 0.8;
  }
}

export class SoapLab extends PotLab<SoapRun> {
  private readonly tubes = { separa: new OilTube('Sin jabón'), junta: new OilTube('Con jabón') };
  constructor(renderer: THREE.WebGLRenderer, practice: () => SoapRun) {
    super(renderer, practice, columns(SOAP_SLOTS));
    this.fillRack(SOAP_RACK, (id) => soapPlate(id as SoapToolId));
    this.mount();
    this.addTool({ id: 'vaso', object: this.pot.group, middle: 0.55, scale: POT.scale, heldScale: POT.scale });
    const spot = mesh(new THREE.BoxGeometry(2, 1.2, 0.1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.addTool({ id: 'tubos', object: new THREE.Group().add(spot), heldScale: 1, tap: true });
    for (const id of ['separa', 'junta'] as const) this.addProduct({ id, object: this.tubes[id].object, bench: new THREE.Vector3(TUBES[id], 0.02, Z), base: 0, middle: 0.6, scale: 1, storedScale: 0.56 });
  }
  protected home(tool: Tool, run: SoapRun): number | 'mesa' | null { return tool.id === 'vaso' ? 'mesa' : tool.id === 'tubos' ? (run.ready ? null : 'mesa') : SOAP_RACK.indexOf(tool.id as SoapToolId); }
  protected override benchHome(tool: Tool): THREE.Vector3 { return tool.id === 'vaso' ? new THREE.Vector3(POT.x, POT.y, Z) : new THREE.Vector3((TUBES.separa + TUBES.junta) / 2, 0.6, Z); }
  protected targetX(tool: string | null): number { return tool === 'vaso' ? TUBES.junta : tool === 'tubos' ? (TUBES.separa + TUBES.junta) / 2 : POT.x; }
  protected pose(tool: Tool, _run: SoapRun, active: boolean): Pose | null {
    // El pico está a la izquierda, así que se vierte desde la derecha.
    return active && tool.id === 'vaso' ? this.on(TUBES.junta + 0.66, TUBE.tall + 0.02, 1.25, 0.6) : this.potPose(tool, active);
  }
  protected updateBench(run: SoapRun, dt: number): void {
    const soap = run.of('bagueta');
    const color = OIL.clone().lerp(CREAM, Math.max(soap, run.of('naoh') * 0.15));
    this.showPot(run, dt, color, lerp(0.75, 0.97, soap), 0.45 * run.of('aceite') + 0.2 * run.of('naoh') - 0.15 * run.of('vaso'));
    this.pot.clip(run.active === 'vaso' ? this.bench.position.y + TUBE.tall + 0.34 : null);
    const shaking = run.active === 'tubos';
    const shaken = run.of('tubos');
    this.tubes.separa.show(shaken * (1 - smoothstep(run.rest, 0.1, 0.9)), 0);
    this.tubes.junta.show(shaken, run.of('vaso'));
    for (const id of ['separa', 'junta'] as const) this.tubes[id].object.rotation.z = shaking ? Math.sin(this.time * 26) * 0.14 : 0;
    if (run.active === 'vaso' && run.of('vaso') > 0.15) {
      const { y } = this.bench.position;
      this.stream.show(new THREE.Vector3(this.bench.position.x + TUBES.junta + 0.03, y + TUBE.tall + 0.3, Z), y + 0.8, -0.1, CREAM, 1, this.time);
    }
  }
}

// ---------- Slime ----------

const GLUE = new THREE.Color(0xc9efdc);
const GOO = new THREE.Color(0x4fcf8f);

/** Masa de slime dentro de un vaso. */
function buildGoo(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const shape = new THREE.SphereGeometry(0.47, 40, 24);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const wave = 1 + 0.07 * Math.sin(x * 9 + z * 5) + 0.05 * Math.sin(z * 11 - y * 6);
    p.setXYZ(i, x * Math.min(1, wave), Math.max(-0.24, y * 0.68 * wave), z * Math.min(1, wave));
  }
  shape.computeVertexNormals();
  const goo = mesh(shape, new THREE.MeshStandardMaterial({ color: GOO, roughness: 0.16, transparent: true, opacity: 0.94 }), 3) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  goo.position.y = 0.3;
  return goo;
}

/** Cadenas del polímero, sueltas o unidas por el bórax. */
class Chains {
  readonly object: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly map = paint(384, 384, () => {});
  constructor(private readonly linked: boolean) {
    this.object = new THREE.Mesh(new THREE.CircleGeometry(0.58, 56), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
  }
  show(amount: number, time: number): void {
    this.object.visible = amount > 0.02;
    if (!this.object.visible) return;
    this.object.scale.setScalar(Math.min(1, amount * 3));
    const ctx = (this.map.image as HTMLCanvasElement).getContext('2d')!;
    ctx.fillStyle = '#eaf4fb';
    ctx.fillRect(0, 0, 384, 384);
    ctx.lineJoin = ctx.lineCap = 'round';
    const y = (chain: number, x: number) => 42 + chain * 60 + Math.sin(x / 42 + chain * 1.9 + (this.linked ? 0 : time * (chain % 2 ? 1.6 : -1.3))) * 17 + (this.linked ? Math.sin(time * 1.4) * 3 : 0);
    if (this.linked) {
      ctx.strokeStyle = '#d3273a';
      ctx.lineWidth = 12;
      for (let c = 0; c < 5; c++) for (let i = 0; i < 3; i++) {
        const x = 54 + i * 122 + (c % 2) * 58;
        ctx.beginPath();
        ctx.moveTo(x, y(c, x));
        ctx.lineTo(x, y(c + 1, x));
        ctx.stroke();
      }
    }
    for (let c = 0; c < 6; c++) {
      const slide = this.linked ? 0 : ((time * (c % 2 ? 22 : -22)) % 32 + 32) % 32;
      ctx.strokeStyle = '#1f7f5a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let x = -10; x <= 394; x += 8) ctx.lineTo(x, y(c, x));
      ctx.stroke();
      ctx.fillStyle = '#39a877';
      for (let x = -32 + slide; x < 400; x += 32) { ctx.beginPath(); ctx.arc(x, y(c, x), 11, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.strokeStyle = '#1b2f6e';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(192, 192, 186, 0, Math.PI * 2);
    ctx.stroke();
    this.map.needsUpdate = true;
  }
}

const BOWL = { x: -1.1, scale: 1.15 };
const VIEWS = { antes: 0.24, ahora: 1.4 };
const VIEW_Y = 1.05;
export class SlimeLab extends OrganicLab<SlimeRun> {
  private readonly bowl = new Beaker();
  private readonly goo = buildGoo();
  private readonly views = { antes: new Chains(false), ahora: new Chains(true) };
  private current: SlimeRun | null = null;
  constructor(renderer: THREE.WebGLRenderer, practice: () => SlimeRun) {
    super(renderer, practice, columns(SLIME_SLOTS));
    this.fillRack(SLIME_RACK, (id) => slimePlate(id as SlimeToolId));
    unprinted(this.bowl);
    this.bowl.group.add(this.goo);
    for (const id of ['antes', 'ahora'] as const) {
      this.views[id].object.position.set(VIEWS[id], VIEW_Y, 0);
      const plate = buildPlate(id === 'antes' ? 'Cola\u00a0sola' : 'Con\u00a0bórax', 1, 0.3, 96);
      plate.position.set(VIEWS[id], 0.26, 0.1);
      plate.name = id;
      this.bench.add(this.views[id].object, plate);
    }
    this.addProduct({ id: 'estira', object: this.bowl.group, bench: new THREE.Vector3(BOWL.x, 0, Z), base: 0, middle: 0.5, scale: BOWL.scale, storedScale: 0.7 });
  }
  protected home(tool: Tool): number { return SLIME_RACK.indexOf(tool.id as SlimeToolId); }
  protected targetX(): number { return BOWL.x; }
  protected pose(tool: Tool, _run: SlimeRun, active: boolean): Pose | null {
    if (!active) return null;
    return tool.id === 'bagueta' ? this.stirPose(BOWL.x) : tool.id === 'lupa' ? this.on(BOWL.x + 0.05, 0.62, 0, 0.85, Z + 0.72) : this.on(BOWL.x + 0.6, 1.2 * BOWL.scale + 0.28, 1.78);
  }
  protected updateBench(run: SlimeRun, dt: number): void {
    const set = run.of('bagueta');
    this.bowl.setLiquid(GLUE, 0.96, GLUE);
    if (this.swirl > 0.1) this.bowl.disturb(this.swirl);
    this.bowl.update(run === this.current ? dt : 10, (0.5 * run.of('cola') + 0.08 * run.of('borax')) * (1 - set), 0);
    this.current = run;
    this.goo.visible = set > 0.05;
    this.goo.scale.set(lerp(0.7, 1, set), Math.max(0.05, set), lerp(0.7, 1, set));
    this.goo.rotation.y = set * 5;
    for (const id of ['antes', 'ahora'] as const) {
      const seen = run.of('lupa');
      this.views[id].show(seen, this.time);
      this.bench.getObjectByName(id)!.visible = seen > 0.3;
    }
    if (run.active && BOTTLES[run.active]) this.pourFrom(run.active, BOWL.x, this.bowl.surfaceY * BOWL.scale);
  }
}

// ---------- El slime justo ----------

const RULER = 1.45;
const CUP_X: Record<CupId, number> = { a: -1.4, b: -0.25, c: 0.9 };
const CUP = 0.78;
const BASE_Y = 0.36;
export class RightLab extends OrganicLab<RightRun> {
  private readonly cups: Record<CupId, { beaker: Beaker; goo: ReturnType<typeof buildGoo> }>;
  private readonly strand: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private current: RightRun | null = null;
  constructor(renderer: THREE.WebGLRenderer, practice: () => RightRun) {
    super(renderer, practice, columns(RIGHT_SLOTS));
    this.dwell = PASSING;
    this.fillRack(RIGHT_RACK, (id) => rightPlate(id as RightToolId));
    this.cups = Object.fromEntries(CUP_IDS.map((c) => {
      const beaker = new Beaker();
      unprinted(beaker);
      const goo = buildGoo();
      const plate = buildPlate(c.toUpperCase(), 0.36, 0.36, 130);
      plate.position.set(-0.26, 0.95, 0.56);
      beaker.group.add(goo, plate);
      return [c, { beaker, goo }];
    })) as typeof this.cups;
    for (const c of CUP_IDS) this.addProduct({ id: c, object: this.cups[c].beaker.group, bench: new THREE.Vector3(CUP_X[c], 0, Z), base: 0, middle: 0.5, scale: CUP, storedScale: 0.7 });
    this.strand = mesh(new THREE.CylinderGeometry(0.1, 0.13, 1, 24, 12).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: GOO, roughness: 0.16 }), 4) as typeof this.strand;
    this.bench.add(this.strand);
  }
  protected home(tool: Tool): number { return RIGHT_RACK.indexOf(tool.id as RightToolId); }
  /** Para las pruebas, `mesa-a`, etc. */
  protected targetX(tool: string | null): number { const run = this.practice(); return CUP_X[tool as CupId] ?? CUP_X[run.active ? run.at : run.near]; }
  protected override carried(product: Product): string | null { return this.practice().rank(product.id as CupId); }
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = CUP_IDS.reduce((best, c) => (Math.abs(CUP_X[c] - at.x) < Math.abs(CUP_X[best] - at.x) ? c : best));
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    super.update(dt);
  }
  protected pose(tool: Tool, run: RightRun, active: boolean): Pose | null {
    if (!active) return null;
    const x = CUP_X[run.at];
    if (tool.id === 'regla') return this.on(x + 0.3, BASE_Y + RULER / 2, Math.PI / 2, 1, Z + 0.3);
    if (tool.id !== 'bagueta') return this.on(x + 0.54, 1.2 * CUP + 0.28, 1.78, 0.9);
    const pose = this.stirPose(x);
    pose.at.y = this.bench.position.y + 0.82;
    pose.scale = 1.2;
    return pose;
  }
  protected updateBench(run: RightRun, dt: number): void {
    for (const c of CUP_IDS) {
      const { beaker, goo } = this.cups[c];
      const set = smoothstep(run.mixed[c], 1.2, 2.6);
      const hard = smoothstep(run.mixed[c], 5.5, 8);
      beaker.setLiquid(GLUE, 0.96, GLUE);
      if (run.active === 'bagueta' && run.at === c && this.swirl > 0.1) beaker.disturb(this.swirl);
      beaker.update(run === this.current ? dt : 10, (0.48 + run.borax[c] * 0.018) * (1 - set), 0);
      goo.visible = set > 0.03;
      goo.scale.set(lerp(1, 0.84, hard), Math.max(0.05, set) * lerp(1, 1.12, hard), lerp(1, 0.84, hard));
      goo.material.color.copy(GOO).lerp(new THREE.Color(0x2b8f5e), hard);
      goo.material.roughness = lerp(0.16, 0.75, hard);
      const cm = run.length[c];
      // El letrero está más al fondo que el vaso.
      const x = CUP_X[c] * 1.1 + 0.14;
      const ml = `${run.borax[c].toFixed(1).replace('.', ',')}\u00a0mL`;
      this.sign(cm === null ? `Bórax${'\u200b'.repeat(CUP_IDS.indexOf(c))}` : ml + '\u200b'.repeat(CUP_IDS.indexOf(c)), cm === null ? ml : `${cm.toFixed(1).replace('.', ',')}\u00a0cm`, x, 1);
      if (cm !== null) this.sign(`Bórax${'\u200b'.repeat(CUP_IDS.indexOf(c))}`);
    }
    this.current = run;
    const pulling = run.active === 'regla';
    this.strand.visible = pulling;
    if (pulling) {
      const tall = (run.shown / 50) * RULER;
      const thin = clamp(1.25 - run.shown / 55, 0.45, 1.2);
      this.strand.position.set(CUP_X[run.at], BASE_Y, Z);
      this.strand.scale.set(thin, Math.max(0.01, tall), thin);
      this.strand.material.color.copy(run.kind(run.at) === 'liquido' ? GLUE : run.kind(run.at) === 'duro' ? new THREE.Color(0x2b8f5e) : GOO);
    }
    if (run.active === 'borax') this.pourFrom('borax', CUP_X[run.at], this.cups[run.at].beaker.surfaceY * CUP);
  }
}

// ---------- Aspirina ----------

const PLATE_X = 0.72;
const PLATE_Y = 0.34;
const FLASK = 1;
const PROBE = { x: 1.5, r: 0.17, tall: 0.95 };
const VIOLET = new THREE.Color(0x6a1fa8);
const AMBER = new THREE.Color(0xe8a52c);

export class AspirinLab extends OrganicLab<AspirinRun> {
  private readonly cup = new Beaker();
  private readonly powder: Solid;
  private readonly crystals = new THREE.Group();
  private readonly ring = new THREE.Group();
  private readonly collector = new Beaker();
  private readonly residue: Solid;
  private readonly heap: THREE.Group;
  private readonly probe = buildTube(PROBE.r, PROBE.tall);
  private readonly grain: Solid;
  private readonly drip = buildDrop(WATERY);
  private readonly dial: THREE.MeshStandardMaterial;
  private readonly states: THREE.Object3D[];
  private current: AspirinRun | null = null;
  constructor(renderer: THREE.WebGLRenderer, practice: () => AspirinRun) {
    super(renderer, practice, columns(ASPIRIN_SLOTS));
    this.fillRack(ASPIRIN_RACK, (id) => aspirinName(id as AspirinToolId));
    const texture = grains();
    const white = plain(0xffffff, 0.8);
    unprinted(this.cup);
    this.powder = buildSolid(texture, [[0.4, 0], [0.34, 0.08], [0.18, 0.17], [0, 0.2]]);
    this.powder.material = white;
    this.powder.position.y = 0.06;
    for (let i = 0; i < 110; i++) {
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.018), white);
      const [a, r] = [i * 2.4, Math.sqrt(((i * 37) % 110) / 110) * 0.42];
      needle.position.set(Math.cos(a) * r, 0.1 + ((i * 53) % 110) / 110 * 0.24, Math.sin(a) * r);
      needle.rotation.set(i, i * 1.7, i * 0.6);
      this.crystals.add(needle);
    }
    this.cup.group.add(this.powder, this.crystals);
    this.addTool({ id: 'vaso', object: this.cup.group, middle: 0.75, scale: FLASK, heldScale: FLASK });
    const body = mesh(new THREE.BoxGeometry(1.36, PLATE_Y - 0.05, 0.95), plain(0xe6e9ee, 0.5));
    body.position.y = (PLATE_Y - 0.05) / 2;
    const top = mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.05, 48), this.dial = plain(0x3b3e46, 0.5));
    top.position.y = PLATE_Y - 0.025;
    body.castShadow = true;
    this.states = ['Apagada', 'Encendida'].map((text) => { const p = buildPlate(text, 0.98, 0.23, 84); p.position.set(0, 0.15, 0.49); return p; });
    this.addTool({ id: 'placa', object: new THREE.Group().add(body, top, ...this.states), middle: 0.12, heldScale: 1, tap: true });
    for (let i = 0; i < 9; i++) {
      const cube = buildIce().children[0];
      const a = (i / 9) * Math.PI * 2;
      cube.scale.setScalar(0.72);
      cube.position.set(Math.cos(a) * 0.66, 0.1 + (i % 2) * 0.06, Math.sin(a) * 0.5);
      cube.rotation.y = i;
      this.ring.add(cube);
    }
    this.ring.position.set(PLATE_X, PLATE_Y, Z);
    const funnel = buildEquipment('embudo', FUNNEL_SIZE).object;
    funnel.position.set(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2, Z);
    this.residue = fillFunnel(funnel, texture);
    this.residue.material = white;
    unprinted(this.collector);
    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    this.collector.group.position.set(FUNNEL_X, 0, Z);
    this.grain = buildSolid(texture, [[PROBE.r * 0.85, 0], [PROBE.r * 0.5, 0.06], [0, 0.08]]);
    this.grain.material = white;
    this.grain.position.y = 0.09;
    this.probe.object.add(this.grain);
    this.probe.object.position.set(PROBE.x, 0.03, Z);
    this.bench.add(buildFunnelStand(), funnel, this.drip, this.collector.group, this.ring, this.probe.object);
    const { object, heap } = buildWatchGlass(texture);
    heap.material = white;
    this.heap = object;
    this.addProduct({ id: 'pura', object, bench: new THREE.Vector3(PLATE_X, PLATE_Y, Z), base: 0, middle: 0.1, scale: 1.45, storedScale: 1.4 });
  }
  protected home(tool: Tool, run: AspirinRun): number | 'mesa' | null { return tool.id === 'vaso' ? (run.filter >= 1 ? null : 'mesa') : tool.id === 'placa' ? 'mesa' : ASPIRIN_RACK.indexOf(tool.id as AspirinToolId); }
  protected override benchHome(tool: Tool): THREE.Vector3 { return new THREE.Vector3(PLATE_X, tool.id === 'vaso' ? PLATE_Y : 0, Z); }
  protected targetX(tool: string | null): number { return tool === 'vaso' || tool === 'piceta' ? FUNNEL_X : tool === 'fecl' ? PROBE.x : PLATE_X; }
  protected override carried(): string | null { return this.practice().products[0] ?? null; }
  protected pose(tool: Tool, run: AspirinRun, active: boolean): Pose | null {
    if (!active) return null;
    switch (tool.id) {
      case 'vaso': { const spill = overFunnel(1, smoothstep(run.filter, 0.05, 0.95), 0); return this.on(spill.x, spill.y, spill.tilt, spill.scale); }
      case 'piceta': return this.on(FUNNEL_X + 0.45, FUNNEL_Y + FUNNEL_SIZE - 0.02, 0.12);
      case 'fecl': return this.on(PROBE.x - 0.36, PROBE.tall + 0.32, -1.78, 0.9);
      case 'hielo': return this.on(PLATE_X, PLATE_Y + 0.3, 0, 0.01);
      default: return this.on(PLATE_X + 0.56, PLATE_Y + 1.2 * FLASK + 0.24, 1.78, 0.9);
    }
  }
  protected updateBench(run: AspirinRun, dt: number): void {
    const origin = this.bench.position;
    const pouring = run.active === 'vaso';
    const gone = smoothstep(run.filter, 0.05, 0.95);
    this.cup.setLiquid(WATERY, 0.34, WATERY);
    this.cup.clip(pouring && this.cup.group.rotation.z > 0.5 ? origin.y + SPOUT.y : null);
    this.cup.update(run === this.current ? dt : 10, (0.44 * run.anhydride + 0.02 * run.acid) * (1 - gone), 0);
    this.current = run;
    // El polvo se disuelve al calentar; los cristales vuelven con el frío.
    const melted = smoothstep(run.minutes, 0.5, 4);
    const grown = Math.max(run.ice, run.minutes > 1 ? run.filter * 0.5 : 0);
    const size = Math.cbrt(Math.max(run.powder, 0.001) / POWDER.most);
    this.powder.visible = run.powder > 0.01 && melted < 0.99;
    this.powder.scale.setScalar(size * Math.cbrt(Math.max(0.001, 1 - melted)));
    this.crystals.children.forEach((c, i) => { c.visible = i / 110 < grown * size && i / 110 >= gone; });
    this.ring.visible = run.ice > 0 && run.filter === 0;
    this.dial.color.set(0x3b3e46).lerp(new THREE.Color(0xd9481e), run.heat * 0.75);
    this.states[0].visible = !run.on;
    this.states[1].visible = run.on;
    const caught = gone * size * (run.ice >= 1 ? 1 : 0.75);
    this.residue.visible = gone > 0.03 && !run.ready;
    this.residue.scale.setScalar(Math.max(0.001, caught));
    this.heap.visible = run.ready;
    this.heap.children[1].scale.setScalar(Math.max(0.4, size));
    this.collector.setLiquid(WATERY, 0.36, WATERY);
    this.collector.update(dt, 0.42 * smoothstep(run.filter, 0.15, 1) + run.wash * 0.02, 0);
    const washing = run.active === 'piceta';
    if (washing) this.squirt('piceta', FUNNEL_X, origin.y + FUNNEL_Y + 0.78);
    if (pouring && gone > 0.02 && gone < 0.97) this.stream.show(new THREE.Vector3(origin.x + SPOUT.x, origin.y + SPOUT.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, WATERY, 0.6, this.time);
    this.drip.visible = (pouring && run.filter > 0.12) || washing;
    const t = (this.time * 2.6) % 1;
    this.drip.position.set(FUNNEL_X, lerp(FUNNEL_Y - 0.04, this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    this.probe.object.visible = run.filter >= 1;
    this.probe.fill.visible = run.test > 0.02;
    this.probe.fill.scale.y = 0.15 + 0.3 * run.test;
    this.probe.fill.material.color.copy(AMBER).lerp(VIOLET, run.pure ? 0 : smoothstep(run.test, 0.4, 1));
    this.probe.fill.material.opacity = 0.85;
    const { active } = run;
    if (active === 'fecl') this.pourFrom('fecl', PROBE.x, 0.3);
    else if (active === 'salicilico' || active === 'anhidrido' || active === 'acido') this.pourFrom(active, PLATE_X, PLATE_Y + this.cup.surfaceY * FLASK);
    const show = (n: number) => n.toFixed(0);
    this.sign('Placa', run.filter >= 1 ? undefined : `${show(22 + run.heat * 58)}\u00a0°C`, 0.3, 0.9);
    this.sign('Tiempo', run.minutes && run.filter < 1 ? `${show(run.minutes)}\u00a0min` : undefined, 1.3, 0.9);
    this.sign('Cristales', run.mass === null ? undefined : `${run.mass.toFixed(2).replace('.', ',')}\u00a0g`, 0.3, 1);
    this.sign('FeCl₃', run.mass === null ? undefined : run.pure ? 'amarillo' : 'violeta', PROBE.x - 0.05, 1);
  }
}
