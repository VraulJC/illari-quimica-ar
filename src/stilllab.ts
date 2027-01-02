import * as THREE from 'three';
import {
  BEAKER_SCALE, Bubbles, buildFlame, buildFunnelStand, buildStand, buildThermometer, buildWatchGlass, CLEAR, COLLECTOR_SCALE, fillFunnel, FUNNEL_SIZE, FUNNEL_X, FUNNEL_Y,
  grains, overFunnel, type Pose, ROD, type Solid, SPOUT, type Tool, WATERY, WorkBench, Z,
} from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import {
  INK_RACK, type InkId, inkName, INKS, type InkRun, inkSlots, type InkToolId, LOAD, MILK_RACK, MILK_SLOTS, milkName, type MilkRun, type MilkToolId, STILL_RACK, STILL_SLOTS, stillName,
  type StillRun, type StillToolId, STRIP, VINEGAR_ML,
} from './still';

const { smoothstep, lerp } = THREE.MathUtils;
const centred = <T extends { id: string; name: string }>(slots: T[]) => slots.map((s, i, all) => ({ ...s, column: i - (all.length - 1) / 2 }));
const plain = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
/** Oculta la escala impresa de un vaso. */
const unprinted = (beaker: Beaker) => { for (const part of beaker.group.children) if (part.renderOrder === 6) part.visible = false; };

// ---------- Cromatografía ----------

const STRIP_X = -1.25;
const INK_CUP = { x: 0.55, scale: 1.2 };
/** Medidas de la tira en la escena. */
const TALL = 1.78;
const WIDE = 0.84;
const UNIT = TALL / STRIP.length;
const PX = 64;
const INK_COLORS: Record<InkId, string> = { azul: '#1f4fc4', rojo: '#d3273a', amarillo: '#f0b400' };
const CARDS = [-0.2, 0.65, 1.5];
const INK_PLATES: Record<InkId, string> = { azul: 'Azul', rojo: 'Rojo', amarillo: 'Amarillo' };

/** Tira de papel con una escala en cm; se vuelve a pintar mientras suben los colores. */
class Strip {
  readonly object = new THREE.Group();
  private readonly map: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private key = '';

  constructor() {
    this.map = paint(Math.round((WIDE / UNIT) * PX), STRIP.length * PX, () => {});
    this.ctx = (this.map.image as HTMLCanvasElement).getContext('2d')!;
    const white = plain(0xf6f3ea, 0.9);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(WIDE, TALL, 0.014), [white, white, white, white, new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.9 }), white]);
    sheet.position.y = TALL / 2;
    sheet.castShadow = true;
    const rod = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 16).rotateZ(Math.PI / 2), plain(0xb98d5a, 0.8));
    rod.position.set(0, TALL - 0.06, -0.03);
    this.object.add(sheet, rod);
  }

  show(run: InkRun): void {
    const key = [run.dotted, run.front.toFixed(2), run.washed.toFixed(2), run.rise('rojo').toFixed(2)].join();
    if (key === this.key) return;
    this.key = key;
    const { ctx } = this;
    const { width: w, height: h } = ctx.canvas;
    const y = (cm: number) => h - cm * PX;
    ctx.fillStyle = '#fbf9f2';
    ctx.fillRect(0, 0, w, h);
    // Papel mojado hasta donde llegó el alcohol.
    ctx.fillStyle = '#dfe3df';
    ctx.fillRect(0, y(run.front), w, h);
    const middle = w * 0.68;
    const spot = (at: number, color: string, rx: number, ry: number, strength: number) => {
      ctx.save();
      ctx.translate(middle, y(at));
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, color);
      g.addColorStop(0.6, color);
      g.addColorStop(1, `${color}00`);
      ctx.globalAlpha = strength;
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    if (run.dotted) {
      const apart = Math.min(1, run.run / 2.5);
      const ink = 1 - run.washed;
      // Al principio los tres colores están juntos y se ven negros.
      for (const id of INKS) spot(STRIP.start + run.rise(id), INK_COLORS[id], PX * 1.7, PX * lerp(0.45, 0.8, apart), ink * apart);
      spot(STRIP.start, '#14141a', PX * 0.75, PX * 0.5, ink * (1 - apart));
    }
    ctx.fillStyle = '#4a4f5c';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${PX * 1.25}px ${FONT}`;
    for (let cm = 1; cm < STRIP.length; cm++) {
      ctx.fillRect(0, y(cm) - 3, cm % 2 ? PX * 0.3 : PX * 0.5, 6);
      if (cm % 2 === 0) ctx.fillText(String(cm), PX * 0.6, y(cm));
    }
    for (const line of [STRIP.start, STRIP.stop]) ctx.fillRect(PX * 2.3, y(line) - 3, w, 6);
    if (run.front > STRIP.start) {
      ctx.fillStyle = '#2b6cb0';
      ctx.fillRect(0, y(run.front) - 3, w, 6);
    }
    this.map.needsUpdate = true;
  }
}

function buildPen(): THREE.Group {
  const body = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.62, 28), plain(0x17181d, 0.35));
  body.position.y = 0.5;
  const band = mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.2, 28), plain(0xf4f5f7, 0.5));
  band.position.y = 0.52;
  const neck = mesh(new THREE.CylinderGeometry(0.07, 0.035, 0.12, 24), plain(0x2c2e36));
  neck.position.y = 0.13;
  const tip = mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.08, 16), plain(0x0b0b0d, 0.9));
  tip.position.y = 0.04;
  return new THREE.Group().add(body, band, neck, tip);
}

/** Cromatografía en papel: tira, vaso con alcohol y las manchas recortadas. */
export class InkLab extends WorkBench<InkRun> {
  private readonly strip = new Strip();
  private readonly paper: Tool;
  private readonly cup = new Beaker();
  private readonly holder: THREE.Mesh;
  private fromStrip = false;
  protected override reach = 0.6;

  constructor(renderer: THREE.WebGLRenderer, practice: () => InkRun) {
    super(renderer, practice, centred(inkSlots(practice().mode)));
    this.cup.group.scale.setScalar(INK_CUP.scale);
    this.cup.group.position.set(INK_CUP.x, 0, Z);
    unprinted(this.cup);
    this.holder = mesh(new THREE.BoxGeometry(WIDE + 0.12, 0.09, 0.3), plain(0x3c4352));
    this.holder.position.set(STRIP_X, 0.045, Z);
    this.bench.add(this.cup.group, this.holder);
    for (const id of INK_RACK) {
      const name = inkName(id);
      if (id === 'plumon') this.addTool({ id, object: buildPen(), middle: 0.45, base: 0, heldScale: 1 }, name);
      else if (id === 'alcohol') this.addBottle(id, new Bottle({ label: 'Alcohol', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id, name);
    }
    this.paper = this.addTool({ id: 'hoja', object: this.strip.object, middle: TALL / 2, heldScale: 1 });
    INKS.forEach((id, i) => {
      const card = mesh(new THREE.BoxGeometry(0.62, 0.5, 0.014), plain(0xfbf9f2, 0.9));
      card.position.y = 0.48;
      const blot = mesh(new THREE.CircleGeometry(0.2, 40), plain(0xffffff, 0.9));
      (blot.material as THREE.MeshStandardMaterial).color.set(INK_COLORS[id]);
      blot.position.set(0, 0.51, 0.01);
      blot.scale.set(1.2, 0.72, 1);
      const foot = mesh(new THREE.BoxGeometry(0.78, 0.24, 0.2), plain(0x3c4352));
      foot.position.y = 0.12;
      const plate = buildPlate(INK_PLATES[id], 0.78, 0.22, 100);
      plate.position.set(0, 0.14, 0.12);
      this.addProduct({ id, object: new THREE.Group().add(card, blot, foot, plate), bench: new THREE.Vector3(CARDS[i], 0, Z), base: 0, middle: 0.4, scale: 1, storedScale: 0.9 });
    });
  }

  protected home(tool: Tool): number | 'mesa' { return tool.id === 'hoja' ? 'mesa' : INK_RACK.indexOf(tool.id as InkToolId); }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(STRIP_X, 0.06, Z); }
  protected targetX(tool: string | null): number { return tool === 'plumon' ? STRIP_X : INK_CUP.x; }

  override grab(x: number, y: number, roll: number | null): string | null {
    const id = super.grab(x, y, roll);
    this.fromStrip = id === 'hoja';
    return id;
  }
  /** Tocar la tira sin llevarla al vaso no la cuelga. */
  override drop(): void {
    if (this.fromStrip && this.handAt && Math.abs(this.handAt.x - INK_CUP.x) > this.reach) this.release();
    else super.drop();
  }

  protected pose(tool: Tool, run: InkRun, active: boolean): Pose | null {
    if (tool.id === 'hoja') return run.hung ? this.on(INK_CUP.x, 0.07) : null;
    if (!active) return null;
    if (tool.id === 'plumon') return this.on(STRIP_X + 0.1, STRIP.start * UNIT + 0.07 + Math.sin(this.time * 14) * 0.012, -0.5, 1, Z + 0.06);
    return tool.id === 'alcohol' ? this.on(INK_CUP.x + 0.62, 1.2 * INK_CUP.scale + 0.3, 1.78) : null;
  }

  protected updateBench(run: InkRun, dt: number): void {
    this.paper.tap = run.hung;
    this.strip.show(run);
    this.cup.group.visible = !run.out;
    const stained = WATERY.clone().lerp(new THREE.Color(0x4b2f6e), run.washed);
    this.cup.setLiquid(stained, lerp(CLEAR + 0.1, 0.75, run.washed), WATERY);
    // El fondo del vaso ocupa el primer medio centímetro.
    this.cup.update(dt, (run.depth * UNIT) / (0.8 * INK_CUP.scale), 0);
    const mouth = run.active === 'alcohol' && this.mouth('alcohol', INK_CUP.x);
    if (mouth) this.stream.show(mouth, this.bench.position.y + this.cup.surfaceY * INK_CUP.scale, -0.3, WATERY, 0.45, this.time);
    const shown = run.out && !run.active;
    for (const { object } of this.products) object.visible = shown;
    if (run.hung || run.out) this.sign('Alcohol', `a\u00a0${run.front.toFixed(1).replace('.', ',')}\u00a0cm`, run.out ? -0.2 : STRIP_X, 1.1);
    else this.sign('Alcohol');
  }
}


// ---------- Leche ----------

const MILK_X = 0.75;
const MILK_COLOR = new THREE.Color(0xfbfaf4);
const WHEY = new THREE.Color(0xdcd99a);
const MILK_ML = 35;

/** Leche cortada con vinagre y filtrada. */
export class MilkLab extends WorkBench<MilkRun> {
  private readonly milk = new Beaker();
  private readonly lumps = new THREE.Group();
  private readonly collector = new Beaker();
  private readonly residue: Solid;
  private readonly heap: THREE.Group;
  private current: MilkRun | null = null;
  private readonly drip = buildDrop(WHEY);

  constructor(renderer: THREE.WebGLRenderer, practice: () => MilkRun) {
    super(renderer, practice, centred(MILK_SLOTS));
    const texture = grains();
    for (const id of MILK_RACK) {
      const name = milkName(id);
      if (id === 'vinagre') this.addBottle(id, new Bottle({ label: 'Vinagre', color: new THREE.Color(0xe6dcae), opacity: 0.4, plastic: false }), name);
      else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else if (id === 'luna') {
        const { object, heap } = buildWatchGlass(texture);
        heap.visible = false;
        object.rotation.x = 0.35;
        this.addTool({ id, object: new THREE.Group().add(object), middle: 0.08, base: 0.14, scale: 1.3, heldScale: 1.3 }, name);
      } else this.addEquipment(id, 'bagueta', name);
    }
    const white = plain(0xffffff, 0.85);
    for (let i = 0; i < 60; i++) {
      const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05 + Math.random() * 0.055, 1), white);
      const [a, r] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * 0.4];
      lump.position.set(Math.cos(a) * r, 0.1 + Math.random() * 0.48, Math.sin(a) * r);
      lump.scale.y = 0.7;
      lump.userData.y = lump.position.y;
      this.lumps.add(lump);
    }
    this.milk.group.add(this.lumps);
    this.addTool({ id: 'vaso', object: this.milk.group, middle: 0.6, scale: BEAKER_SCALE, heldScale: BEAKER_SCALE });

    const funnel = buildEquipment('embudo', FUNNEL_SIZE).object;
    funnel.position.set(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2, Z);
    this.residue = fillFunnel(funnel, texture);
    this.residue.material = plain(0xffffff, 0.9);
    this.bench.add(buildFunnelStand(), funnel, this.drip);
    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    const { object, heap } = buildWatchGlass(texture);
    heap.material = plain(0xffffff, 0.9);
    this.heap = object;
    this.addProduct({ id: 'cuajada', object, bench: new THREE.Vector3(0.75, 0, Z + 0.1), base: 0, middle: 0.1, scale: 1.5, storedScale: 1.4 });
    this.addProduct({ id: 'suero', object: this.collector.group, bench: new THREE.Vector3(FUNNEL_X, 0, Z), base: 0, middle: 0.4, scale: COLLECTOR_SCALE, storedScale: 0.55 });
  }

  protected home(tool: Tool, run: MilkRun): number | 'mesa' | null {
    if (tool.id === 'vaso') return run.filter >= 1 ? null : 'mesa';
    return tool.id === 'luna' && run.ready ? null : MILK_RACK.indexOf(tool.id as MilkToolId);
  }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(MILK_X, 0, Z); }
  protected targetX(tool: string | null): number { return tool === 'vaso' ? FUNNEL_X : MILK_X; }

  protected pose(tool: Tool, run: MilkRun, active: boolean): Pose | null {
    if (!active) return null;
    if (tool.id === 'vinagre') return this.on(MILK_X + 0.6, 1.2 * BEAKER_SCALE + 0.3, 1.78);
    if (tool.id === 'bagueta') return this.stirPose(MILK_X);
    if (tool.id !== 'vaso') return null;
    const spill = overFunnel(1, smoothstep(run.filter, 0.05, 0.95), 0);
    return this.on(spill.x, spill.y, spill.tilt, spill.scale);
  }

  protected updateBench(run: MilkRun, dt: number): void {
    const origin = this.bench.position;
    const pouring = run.active === 'vaso';
    const gone = smoothstep(run.filter, 0.05, 0.95);
    const curd = Math.max(run.stir, (run.vinegar / VINEGAR_ML) * 0.2);
    const volume = (MILK_ML + run.vinegar) * (1 - gone);
    this.milk.setLiquid(MILK_COLOR.clone().lerp(WHEY, curd), lerp(0.97, 0.5, curd), MILK_COLOR);
    this.milk.clip(pouring && this.milk.group.rotation.z > 0.5 ? origin.y + SPOUT.y : null);
    if (this.swirl > 0.1) this.milk.disturb(this.swirl);
    // Al empezar, el vaso ya tiene la leche.
    this.milk.update(run === this.current ? dt : 10, volume / 50, 0);
    this.current = run;
    this.lumps.children.forEach((lump, i) => {
      lump.visible = i / 60 < curd && i / 60 >= gone && curd > 0.02;
      lump.position.y = Math.min(lump.userData.y, Math.max(0.1, this.milk.surfaceY - 0.02)) + Math.sin(this.time * 5 + i) * 0.02 * this.swirl;
    });
    this.residue.visible = gone > 0.03 && !run.ready;
    this.residue.scale.setScalar(Math.max(0.001, Math.cbrt(gone)));
    this.heap.visible = run.ready;
    this.collector.setLiquid(WHEY, 0.5, WHEY);
    this.collector.update(dt, (30 * smoothstep(run.filter, 0.15, 1)) / 50, 0);
    if (pouring && gone > 0.02 && gone < 0.97) this.stream.show(new THREE.Vector3(origin.x + SPOUT.x, origin.y + SPOUT.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, MILK_COLOR, 0.9, this.time);
    this.drip.visible = pouring && run.filter > 0.12;
    const t = (this.time * 2.6) % 1;
    this.drip.position.set(FUNNEL_X, lerp(FUNNEL_Y - 0.04, this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    const mouth = run.active === 'vinagre' && this.mouth('vinagre', MILK_X);
    if (mouth) this.stream.show(mouth, origin.y + this.milk.surfaceY * BEAKER_SCALE, -0.3, WHEY, 0.5, this.time);
  }
}

// ---------- Destilación ----------

const FLASK = { x: -1.12, y: 0.68, r: 0.42 };
const STILL_BURNER = 0.52;
const NECK = FLASK.y + 1.0;
const ARM = NECK - 0.1;
export const CYLINDER = { x: 1.45, r: 0.2, tall: 1.02, full: 0.84 };
const FROM = new THREE.Vector3(FLASK.x, ARM, Z);
const TO = new THREE.Vector3(CYLINDER.x - 0.02, 1.24, Z);
const TAP_X = 0.42;
const DYE = new THREE.Color(0xc9303f);
/** Capacidad del balón, en mL. */
const FLASK_ML = 125;

/** Balón de fondo redondo; el origen está en su base. */
class Flask {
  readonly object = new THREE.Group();
  private readonly fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly beads = new THREE.Group();
  private shown = -1;
  surface = 0;

  constructor() {
    const { r } = FLASK;
    const arc = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * (Math.PI - 0.29); return [Math.sin(a) * r, r - Math.cos(a) * r]; });
    const wall = new THREE.LatheGeometry(v2([...arc, [0.115, r * 2 + 0.02], [0.115, 0.96], [0.14, 0.98], [0.14, 1.01], [0.1, 1.01]]), 56);
    this.fill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: DYE, transparent: true, opacity: 0.72, roughness: 0.1, depthWrite: false }));
    this.fill.renderOrder = 3;
    const white = plain(0xffffff, 0.5);
    for (let i = 0; i < 9; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), white);
      const [a, d] = [i * 2.4, i ? 0.06 + (i % 3) * 0.045 : 0];
      bead.position.set(Math.cos(a) * d, 0.05 + d * d * 1.3, Math.sin(a) * d);
      this.beads.add(bead);
    }
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.045, 12, 40).rotateX(Math.PI / 2), plain(0xb98d5a, 0.9));
    ring.position.y = 0.04;
    ring.name = 'corcho';
    this.object.add(this.fill, this.beads, ring, ...glassShell(wall));
  }

  show(ml: number, beads: boolean, stored: boolean): void {
    this.beads.visible = beads;
    this.object.getObjectByName('corcho')!.visible = stored;
    if (Math.abs(ml - this.shown) < 0.3) return;
    this.shown = ml;
    // Altura a la que una esfera contiene ese volumen.
    let [low, high] = [0, 1];
    for (let i = 0; i < 20; i++) { const h = (low + high) / 2; if (3 * h * h - 2 * h ** 3 < ml / FLASK_ML) low = h; else high = h; }
    const r = FLASK.r - 0.02;
    const top = Math.acos(1 - 2 * low);
    const points = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * top; return [Math.sin(a) * r, 0.02 + r - Math.cos(a) * r]; });
    this.surface = points[20][1];
    this.fill.geometry.dispose();
    this.fill.geometry = new THREE.LatheGeometry(v2([...points, [0, this.surface]]), 48);
  }
  get color(): THREE.Color { return this.fill.material.color; }
}

/** Probeta de 50 mL con el origen en su base. */
export function buildCylinder(): { object: THREE.Group; fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> } {
  const { r, tall, full } = CYLINDER;
  const base = mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.06, 40), plain(0x2f6fb8, 0.5));
  base.position.y = 0.03;
  const fill = mesh(new THREE.CylinderGeometry(r - 0.02, r - 0.02, 1, 40).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: WATERY, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false }), 3) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  fill.position.y = 0.07;
  const height = full * 1.1;
  const scale = paint(256, 1024, (ctx) => {
    ctx.font = `700 120px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let ml = 5; ml <= 50; ml += 5) {
      const y = 1024 - (ml / 55) * 1024;
      const major = ml % 10 === 0;
      ctx.fillStyle = 'rgba(20,22,34,.8)';
      ctx.fillRect(6, y - 10, major ? 92 : 58, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, y - 5, major ? 84 : 50, 10);
      if (!major) continue;
      ctx.strokeStyle = 'rgba(20,22,34,.8)';
      ctx.lineWidth = 16;
      ctx.strokeText(String(ml), 108, y);
      ctx.fillText(String(ml), 108, y);
    }
  });
  const print = mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, height, 32, 1, true, -0.62, 1.24), new THREE.MeshBasicMaterial({ map: scale, transparent: true, depthWrite: false }), 6);
  print.position.y = 0.07 + height / 2;
  const shell = glassShell(new THREE.LatheGeometry(v2([[0, 0.06], [r, 0.06], [r, tall], [r + 0.035, tall + 0.02], [r - 0.01, tall]]), 48));
  return { object: new THREE.Group().add(base, fill, print, ...shell), fill };
}

/** Une dos puntos con un cilindro. */
function between(a: THREE.Vector3, b: THREE.Vector3, radius: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 28, 1, true)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(...a.clone().lerp(b, 0.5).toArray());
}

/** Destilación simple: balón, termómetro, refrigerante y probeta. */
export class StillLab extends WorkBench<StillRun> {
  private readonly flask = new Flask();
  private readonly cylinder = buildCylinder();
  private readonly flame = buildFlame();
  private readonly column: THREE.Mesh;
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly flow = new THREE.Group();
  private readonly handle = new THREE.Group();
  private readonly boil = new Bubbles();
  private readonly vapor = new Bubbles();
  private readonly drops = [0, 1, 2].map(() => buildDrop(WATERY));

  constructor(renderer: THREE.WebGLRenderer, practice: () => StillRun) {
    super(renderer, practice, centred(STILL_SLOTS));
    for (const id of STILL_RACK) {
      const name = stillName(id);
      if (id === 'perlas') {
        const jar = new Beaker();
        unprinted(jar);
        const white = plain(0xffffff, 0.5);
        for (let i = 0; i < 46; i++) {
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), white);
          const [a, d] = [i * 2.4, Math.sqrt((i % 16) / 16) * 0.4];
          bead.position.set(Math.cos(a) * d, 0.14 + Math.floor(i / 16) * 0.14, Math.sin(a) * d);
          jar.group.add(bead);
        }
        this.addTool({ id, object: jar.group, middle: 0.5, scale: 0.6, heldScale: 0.6, placed: 'monta' }, name);
      } else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id as 'mechero', name, id === 'mechero' ? 'retira' : undefined);
    }

    const stand = buildStand(-0.58, 2.1, FLASK.y + 0.9, 0.14);
    stand.position.set(FLASK.x, 0, Z);
    // Cabeza de destilación: un tapón, el termómetro y el brazo hacia el refrigerante.
    const cork = mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.12, 28), plain(0xb98d5a, 0.9), 6);
    cork.position.set(FLASK.x, NECK + 0.04, Z);
    const { object: thermometer, column } = buildThermometer();
    this.column = column;
    thermometer.scale.setScalar(0.5);
    thermometer.position.set(FLASK.x, NECK + 0.17, Z + 0.02);
    const tube = glassShell(between(FROM, TO, 0.05));
    const [a, b] = [FROM.clone().lerp(TO, 0.2), FROM.clone().lerp(TO, 0.88)];
    const jacket = glassShell(between(a, b, 0.15));
    for (const end of [a, b]) {
      const cap = mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 32), plain(0x2f6fb8, 0.5), 6);
      cap.position.copy(end);
      cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), TO.clone().sub(FROM).normalize());
      this.bench.add(cap);
    }
    this.water = new THREE.Mesh(between(a, b, 0.135), new THREE.MeshStandardMaterial({ color: 0x4aa3e8, transparent: true, opacity: 0, roughness: 0.15, depthWrite: false, side: THREE.DoubleSide }));
    this.water.renderOrder = 3;
    // Burbujas que muestran por dónde corre el agua: entra abajo y sale arriba.
    for (let i = 0; i < 9; i++) {
      const bubble = mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }), 6);
      this.flow.add(bubble);
    }
    this.flow.userData = { a, b };
    const elbow = glassShell(between(TO, TO.clone().setY(1.06), 0.05));

    // Llave de agua fría, con una manguera hasta la entrada de abajo.
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 0.9, roughness: 0.3 });
    const post = mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 24), metal);
    post.position.set(TAP_X, 0.25, Z);
    const bar = mesh(new THREE.CapsuleGeometry(0.055, 0.34, 8, 20).rotateZ(Math.PI / 2), plain(0x1d6fd0, 0.4));
    this.handle.add(bar);
    this.addTool({ id: 'llave', object: this.handle, tap: true });
    const inlet = FROM.clone().lerp(TO, 0.8);
    inlet.y -= 0.14;
    const hose = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(TAP_X + 0.05, 0.36, Z), new THREE.Vector3(TAP_X + 0.3, 0.42, Z), new THREE.Vector3(inlet.x, 0.8, Z), inlet]), 30, 0.035, 12), plain(0x8fb9d8, 0.5));
    const plate = buildPlate('Agua\u00a0fría', 0.86, 0.24, 100);
    plate.position.set(TAP_X - 0.05, 0.13, Z + 0.2);

    this.flame.position.set(FLASK.x, STILL_BURNER - 0.02, Z);
    this.flame.scale.setScalar(0.95);
    this.bench.add(stand, cork, thermometer, ...tube, ...jacket, ...elbow, this.water, this.flow, post, hose, plate, this.flame, this.boil.mesh, this.vapor.mesh, ...this.drops);
    this.addProduct({ id: 'destilado', object: this.cylinder.object, bench: new THREE.Vector3(CYLINDER.x, 0, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.66 });
    this.addProduct({ id: 'residuo', object: this.flask.object, bench: new THREE.Vector3(FLASK.x, FLASK.y, Z), base: 0, middle: FLASK.r, scale: 1, storedScale: 0.6 });
  }

  protected home(tool: Tool): number | 'mesa' { return tool.id === 'llave' ? 'mesa' : STILL_RACK.indexOf(tool.id as StillToolId); }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(TAP_X, 0.52, Z); }
  protected targetX(): number { return FLASK.x; }
  protected pose(tool: Tool, _run: StillRun, active: boolean): Pose | null {
    return tool.id === 'mechero' && active ? this.on(FLASK.x, STILL_BURNER / 2, 0, STILL_BURNER) : null;
  }

  protected updateBench(run: StillRun, dt: number): void {
    const heating = run.active === 'mechero' && !run.paused;
    this.flask.show(run.left, run.beads, run.stored.has('residuo'));
    // Con menos líquido el colorante queda más concentrado.
    this.flask.color.copy(DYE).multiplyScalar(lerp(1, 0.62, 1 - run.left / LOAD.total));
    const hop = run.jumping ? 1 : 0;
    this.boil.show(new THREE.Vector3(FLASK.x, FLASK.y + 0.06, Z), 0.2, run.boiling ? this.flask.surface + hop * 0.5 : 0.25, this.time, !heating ? 0 : run.boiling ? (run.beads ? 0.7 : hop ? 1 : 0.06) : run.heat > 0.6 ? 0.2 : 0);
    const level = Math.max(0.001, (run.collected / 50) * CYLINDER.full);
    this.cylinder.fill.scale.y = level;
    this.cylinder.fill.visible = run.collected > 0.05;
    this.cylinder.fill.material.color.copy(WATERY).lerp(DYE, Math.min(0.75, (run.splash / Math.max(1, run.collected)) * 4));

    const hot = (run.temperature - 20) / 80;
    this.column.scale.y += (0.05 + hot * (ROD - 0.3) - this.column.scale.y) * (1 - Math.exp(-dt * 6));
    this.water.material.opacity += ((run.cold ? 0.5 : 0) - this.water.material.opacity) * (1 - Math.exp(-dt * 3));
    this.handle.rotation.y += ((run.cold ? Math.PI / 2.4 : 0) - this.handle.rotation.y) * (1 - Math.exp(-dt * 6));
    this.flow.visible = run.cold;
    const { a, b } = this.flow.userData as { a: THREE.Vector3; b: THREE.Vector3 };
    this.flow.children.forEach((bubble, i, all) => {
      bubble.position.lerpVectors(b, a, (i / all.length + this.time * 0.22) % 1);
      bubble.position.y += Math.sin(i * 2.1) * 0.07;
      bubble.position.z += 0.1;
    });
    this.flame.visible = heating;
    this.flame.scale.y = 0.95 * (0.95 + 0.08 * Math.sin(this.time * 31));

    // El vapor se condensa dentro del tubo, resbala y cae en la probeta.
    this.drops.forEach((drop, i) => {
      const t = (this.time * 0.6 + i / 3) % 1;
      drop.visible = run.boiling && (run.cold || i === 0);
      if (t < 0.65) drop.position.lerpVectors(FROM.clone().lerp(TO, 0.3), TO, t / 0.65);
      else drop.position.set(TO.x, lerp(TO.y, 0.07 + level, ((t - 0.65) / 0.35) ** 2), Z);
      if (t < 0.65) drop.position.y -= 0.02;
    });
    this.vapor.show(new THREE.Vector3(TO.x + 0.02, 1.12, Z + 0.1), 0.16, 0.75, this.time * 0.6, run.boiling && !run.cold ? 0.8 : 0);
    this.sign('Vapor', `${Math.round(run.temperature)}\u00a0°C`, -0.25, 1.05);
    this.sign('Destilado', `${run.collected.toFixed(1).replace('.', ',')}\u00a0mL`, 1.05, 1.15);
  }
}
