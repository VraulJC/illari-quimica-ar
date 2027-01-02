import * as THREE from 'three';
import { type Pose, type Tool, WATERY, WorkBench, Z } from './bench';
import { Balance, PAN } from './densitylab';
import { buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, FONT, glassShell, mesh, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { BRIM_ML, MARK_ML, type Spot, TRUE_G, verdictName, VESSELS, type VesselId, VOLUME_RACK, volumeName, type VolumeRun, volumeSlots, type VolumeToolId, WEIGH_RACK, weighName, type WeighRun, type WeighToolId } from './precision';
import { buildCylinder, CYLINDER } from './stilllab';

const plain = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const comma = (n: number) => n.toFixed(2).replace('.', ',');
const centred = <T extends { id: string; name: string }>(slots: T[]) => slots.map((s, i, all) => ({ ...s, column: i - (all.length - 1) / 2 }));

// ---------- Balanzas ----------

/** Pesa de bronce con el origen en su base. */
function buildWeight(): THREE.Group {
  const brass = new THREE.MeshStandardMaterial({ color: 0xc99a3c, metalness: 0.65, roughness: 0.3 });
  const body = mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.32, 40), brass);
  body.position.y = 0.16;
  const neck = mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.1, 24), brass);
  neck.position.y = 0.36;
  const knob = mesh(new THREE.SphereGeometry(0.1, 24, 18), brass);
  knob.position.y = 0.46;
  const label = buildPlate('50\u00a0g', 0.34, 0.18, 100);
  label.position.set(0, 0.16, 0.23);
  body.castShadow = true;
  return new THREE.Group().add(body, neck, knob, label);
}

/** Tablero con cada medida como un punto, y una línea en el valor verdadero. */
class Board {
  readonly object: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;
  private key = '-';

  constructor(private readonly title: string, width: number, height: number, private readonly count = 3, private readonly rows = 1) {
    this.canvas.width = 640;
    this.canvas.height = Math.round((640 * height) / width);
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.object = mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
  }

  show(readings: number[]): void {
    const key = readings.join();
    if (key === this.key) return;
    this.key = key;
    const ctx = this.canvas.getContext('2d')!;
    const { width: w, height: h } = this.canvas;
    ctx.fillStyle = '#1b2f6e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1b2f6e';
    ctx.font = `700 84px ${FONT}`;
    ctx.fillText(this.title, 30, 66);
    // Recta de 47 a 53 g.
    const x = (g: number) => 50 + ((Math.min(53, Math.max(47, g)) - 47) / 6) * (w - 100);
    const axis = h * (this.rows > 1 ? 0.5 : 0.55);
    ctx.fillStyle = '#1e7b34';
    ctx.fillRect(x(TRUE_G) - 5, h * 0.2, 10, axis - h * 0.2 + 16);
    ctx.textAlign = 'center';
    ctx.font = `700 56px ${FONT}`;
    ctx.fillText('50\u00a0g', x(TRUE_G), h * 0.12);
    ctx.fillStyle = '#4a4f5c';
    ctx.fillRect(40, axis, w - 80, 6);
    for (let g = 47; g <= 53; g++) ctx.fillRect(x(g) - 3, axis - 12, 6, 30);
    readings.forEach((g, i) => {
      ctx.fillStyle = '#e3a43c';
      ctx.strokeStyle = '#08090c';
      ctx.lineWidth = 6;
      ctx.beginPath();
      // Las que coinciden se apilan para que se vean todas.
      ctx.arc(x(g), axis - 34 - readings.slice(0, i).filter((o) => Math.abs(o - g) < 0.4).length * 50, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.fillStyle = '#08090c';
    ctx.font = `700 ${this.count < 3 ? 92 : this.rows > 1 ? 88 : 72}px ${FONT}`;
    for (let i = 0; i < this.count; i++) {
      // Con poco ancho, la tercera va en otra fila para que los números sean grandes.
      const [x, y] = this.rows > 1 ? [i < 2 ? 0.27 + i * 0.46 : 0.5, i < 2 ? 0.69 : 0.88] : [this.count < 3 ? 0.28 + i * 0.44 : 0.18 + i * 0.32, 0.82];
      ctx.fillText(readings[i] === undefined ? '–' : comma(readings[i]), w * x, h * y, w * (this.rows > 1 ? 0.45 : 0.31 * (3 / this.count)));
    }
    this.map.needsUpdate = true;
  }
}

export class WeighLab extends WorkBench<WeighRun> {
  private readonly spots: number[];
  private readonly balances: Balance[] = [];
  private readonly boards: Board[] = [];

  constructor(renderer: THREE.WebGLRenderer, practice: () => WeighRun) {
    const run = practice();
    super(renderer, practice, centred(run.slotIds.map((id) => ({ id, name: verdictName(id) }))));
    this.spots = run.item === 'tara' ? [-0.35] : run.item === 'pesadas' ? [-0.95, 0.95] : [-1.3, 0, 1.3];
    const three = run.item === 'balanzas';
    const wide = three ? 1.27 : 1.75;
    for (const id of WEIGH_RACK) {
      const name = weighName(id);
      if (id === 'pesa') this.addTool({ id, object: buildWeight(), middle: 0.25, scale: 1.35, heldScale: 1.1 }, name);
      else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id as 'bagueta', name);
    }
    this.spots.forEach((x, i) => {
      const balance = new Balance();
      const group = new THREE.Group().add(balance.object);
      if (this.spots.length > 1) {
        const plate = buildPlate('ABC'[i], 0.2, 0.2, 110);
        plate.position.set(-0.43, 0.15, 0.5);
        group.add(plate);
      }
      this.balances.push(balance);
      this.addProduct({ id: String(i), object: group, bench: new THREE.Vector3(x, 0, Z), base: 0, middle: 0.2, scale: 1, storedScale: 0.85 });
      const board = new Board(this.spots.length > 1 ? 'ABC'[i] : '', wide, 1.22, run.item === 'tara' ? 2 : 3, three ? 2 : 1);
      board.object.position.set(x, 1.66, -0.3);
      this.boards.push(board);
      this.bench.add(board.object);
    });
    if (run.item === 'tara') {
      const button = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 40).rotateX(Math.PI / 2), plain(0x1d6fd0, 0.4));
      const zero = buildPlate('0', 0.2, 0.2, 130);
      zero.position.z = 0.06;
      const base = mesh(new THREE.BoxGeometry(0.52, 0.52, 0.3), plain(0xe6e9ee, 0.5));
      base.position.z = -0.18;
      const name = buildPlate('Cero', 0.5, 0.2, 100);
      name.position.set(0, 0.37, 0);
      this.addTool({ id: 'tarar', object: new THREE.Group().add(button, zero, base, name), heldScale: 1, tap: true });
    }
  }

  protected home(tool: Tool): number | 'mesa' { return tool.id === 'tarar' ? 'mesa' : WEIGH_RACK.indexOf(tool.id as WeighToolId); }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(0.75, 0.27, Z + 0.3); }
  /** Para las pruebas, `mesa-0` a `mesa-2` son las balanzas. */
  protected targetX(tool: string | null): number { const run = this.practice(); return tool !== null && /^[012]$/.test(tool) ? this.spots[Number(tool)] : this.spots[run.active ? run.at : run.place] ?? this.spots[0]; }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = this.spots.reduce((best, x, i) => (Math.abs(x - at.x) < Math.abs(this.spots[best] - at.x) ? i : best), 0) as Spot;
      if (near !== run.place) { run.place = near; this.retarget(); }
    }
    this.reach = 0.55;
    super.update(dt);
  }
  protected pose(tool: Tool, run: WeighRun, active: boolean): Pose | null { return active && tool.id === 'pesa' ? this.on(this.spots[run.at], PAN, 0, 1.1) : null; }
  protected override carried(product: { id: string }): string | null { return this.practice().kinds[Number(product.id)]; }

  protected updateBench(run: WeighRun): void {
    this.balances.forEach((balance, i) => balance.show(run.show(i)));
    this.boards.forEach((board, i) => board.show(run.readings[i]));
  }
}

// ---------- 25 mL ----------

const X: Record<VesselId, number> = { vaso: -1.45, probeta: -0.55, pipeta: 0.25 };
const SCALE_X = 1.28;
const CUP = 0.72;
const PIPETTE = { tall: 1.62, low: 0.5, high: 0.98, mark: 1.24 };
const ORANGE = new THREE.MeshBasicMaterial({ color: 0xff9d1e, toneMapped: false });
const ring = (radius: number, y: number) => {
  const m = mesh(new THREE.TorusGeometry(radius, 0.014, 8, 44).rotateX(Math.PI / 2), ORANGE, 7);
  m.position.y = y;
  return m;
};
const pipetteRadius = (y: number) => (y < 0.16 ? 0.014 + (y / 0.16) * 0.036 : y > PIPETTE.low && y < PIPETTE.high ? 0.05 + 0.1 * Math.min(1, 1.4 * Math.sin((Math.PI * (y - PIPETTE.low)) / (PIPETTE.high - PIPETTE.low))) : 0.05);
/** Altura del agua en la pipeta: casi toda cabe en el ensanchamiento. */
const pipetteLevel = (ml: number) => {
  const part = ml / MARK_ML;
  if (part <= 0.08) return 0.02 + (part / 0.08) * (PIPETTE.low - 0.02);
  if (part <= 0.92) return PIPETTE.low + ((part - 0.08) / 0.84) * (PIPETTE.high - PIPETTE.low);
  return PIPETTE.high + ((part - 0.92) / 0.08) * (PIPETTE.mark - PIPETTE.high);
};

interface Vessel { object: THREE.Group; show(ml: number, dt: number): void }
function buildCup(): Vessel {
  const cup = new Beaker();
  cup.group.scale.setScalar(CUP);
  cup.group.add(ring(0.562, 0.055 + 0.4));
  return { object: new THREE.Group().add(cup.group), show: (ml, dt) => { cup.setLiquid(WATERY, 0.45, WATERY); cup.update(dt, ml / 50, 0); } };
}
function buildGraduated(): Vessel {
  const { object, fill } = buildCylinder();
  object.add(ring(CYLINDER.r + 0.01, 0.07 + CYLINDER.full / 2));
  return { object: new THREE.Group().add(object), show: (ml) => { fill.visible = ml > 0.05; fill.scale.y = Math.max(0.001, (ml / 50) * CYLINDER.full); } };
}
function buildVolumetric(): Vessel {
  const ys = Array.from({ length: 55 }, (_, i) => (i / 54) * PIPETTE.tall);
  const wall = glassShell(new THREE.LatheGeometry(v2(ys.map((y) => [pipetteRadius(y), y])), 32));
  const fill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x9fd0ec, transparent: true, opacity: 0.75, roughness: 0.1, depthWrite: false }));
  fill.renderOrder = 3;
  let shown = -1;
  return {
    object: new THREE.Group().add(fill, ...wall, ring(0.056, PIPETTE.mark)),
    show: (ml) => {
      fill.visible = ml > 0.05;
      if (Math.abs(ml - shown) < 0.02) return;
      shown = ml;
      const top = Math.min(PIPETTE.tall - 0.02, pipetteLevel(ml));
      const points = [...ys.filter((y) => y < top), top].map((y) => [Math.max(0.004, pipetteRadius(y) - 0.008), y]);
      fill.geometry.dispose();
      fill.geometry = new THREE.LatheGeometry(v2([...points, [0, top]]), 28);
    },
  };
}
const BUILD: Record<VesselId, () => Vessel> = { vaso: buildCup, probeta: buildGraduated, pipeta: buildVolumetric };

function buildBulb(): THREE.Group {
  const rubber = plain(0xc23a2c, 0.5);
  const ball = mesh(new THREE.SphereGeometry(0.2, 32, 24).scale(1, 1.2, 1), rubber);
  ball.position.y = 0.36;
  const neck = mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.18, 24), rubber);
  neck.position.y = 0.09;
  ball.castShadow = true;
  return new THREE.Group().add(ball, neck);
}

/** 25 mL con vaso, probeta y pipeta; la balanza dice cuánta agua salió. */
export class VolumeLab extends WorkBench<VolumeRun> {
  private readonly vessels: Record<VesselId, [Vessel, Vessel]>;
  private readonly balance = new Balance();
  private readonly receiver = new Beaker();
  private readonly source = new Beaker();
  private readonly drip = buildDrop(WATERY);

  constructor(renderer: THREE.WebGLRenderer, practice: () => VolumeRun) {
    super(renderer, practice, centred(volumeSlots(practice().mode)));
    for (const id of VOLUME_RACK) {
      const name = volumeName(id);
      if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'pera') this.addTool({ id, object: buildBulb(), middle: 0.3, scale: 1.3, heldScale: 1 }, name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else this.addEquipment(id, id as 'bagueta', name);
    }
    this.balance.object.position.set(SCALE_X, 0, Z);
    for (const beaker of [this.receiver, this.source]) for (const part of beaker.group.children) if (part.renderOrder === 6) part.visible = false;
    this.receiver.group.scale.setScalar(0.62);
    this.receiver.group.position.set(SCALE_X, PAN, Z);
    this.source.group.scale.setScalar(0.44);
    this.source.group.position.set(X.pipeta, 0, Z);
    this.bench.add(this.balance.object, this.receiver.group, this.source.group, this.drip);
    this.vessels = Object.fromEntries(VESSELS.map((id) => {
      const pair = [BUILD[id](), BUILD[id]()] as [Vessel, Vessel];
      const middle = id === 'vaso' ? 0.42 : id === 'probeta' ? 0.55 : 0.75;
      this.addTool({ id, object: pair[0].object, middle, heldScale: 1 });
      this.addProduct({ id, object: pair[1].object, bench: this.rest(id), base: 0, middle, scale: 1, storedScale: id === 'pipeta' ? 0.52 : 0.72 });
      return [id, pair];
    })) as unknown as Record<VesselId, [Vessel, Vessel]>;
  }

  private rest(id: VesselId): THREE.Vector3 { return new THREE.Vector3(X[id], id === 'pipeta' ? 0.06 : 0, Z); }
  private isVessel(id: string | null): id is VesselId { return id === 'vaso' || id === 'probeta' || id === 'pipeta'; }
  protected home(tool: Tool, run: VolumeRun): number | 'mesa' | null { return this.isVessel(tool.id) ? (run.ready ? null : 'mesa') : VOLUME_RACK.indexOf(tool.id as VolumeToolId); }
  protected override benchHome(tool: Tool): THREE.Vector3 { return this.rest(tool.id as VesselId); }
  /** Para las pruebas, `mesa-0` a `mesa-2` son los recipientes. */
  protected targetX(tool: string | null): number {
    if (tool !== null && /^[012]$/.test(tool)) return X[VESSELS[Number(tool)]];
    const run = this.practice();
    return this.isVessel(tool) ? SCALE_X : X[run.active ? run.at : run.near];
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active) {
      const near = VESSELS.reduce((best, v) => (Math.abs(X[v] - at.x) < Math.abs(X[best] - at.x) ? v : best));
      if (near !== run.near) { run.near = near; this.retarget(); }
    }
    this.dwell = 0.35;
    this.reach = 0.42;
    super.update(dt);
  }

  protected pose(tool: Tool, run: VolumeRun, active: boolean): Pose | null {
    if (!active) return null;
    const rim = PAN + 1.2 * 0.62;
    switch (tool.id as VolumeToolId) {
      case 'agua': return this.on(X[run.at] + 0.55, (run.at === 'vaso' ? 1.2 * CUP : CYLINDER.tall) + 0.3, 1.78, 0.94);
      case 'pera': return this.on(X.pipeta, 0.06 + PIPETTE.tall - 0.04, 0, 1 - 0.08 * Math.sin(this.time * 8));
      case 'vaso': return this.on(SCALE_X - 0.74, rim + 0.12, -0.4 - 1.1 * run.progress);
      case 'probeta': return this.on(SCALE_X - 0.98, rim + 0.12, -1.05 - 0.6 * run.progress);
      // La pipeta se vacía de pie, apoyada en la pared del vaso.
      case 'pipeta': return this.on(SCALE_X, rim - 0.28, -0.12);
      default: return null;
    }
  }

  protected updateBench(run: VolumeRun, dt: number): void {
    const origin = this.bench.position;
    const { active } = run;
    for (const id of VESSELS) {
      const ml = Math.min(BRIM_ML, run.level[id]) * (active === id ? 1 - run.progress : 1);
      for (const vessel of this.vessels[id]) vessel.show(ml, dt);
    }
    for (const { object } of this.products) object.visible = run.ready;
    this.balance.show(run.poured);
    this.receiver.setLiquid(WATERY, 0.45, WATERY);
    this.receiver.update(dt, run.poured / 50, 0);
    this.source.setLiquid(WATERY, 0.45, WATERY);
    this.source.update(dt, 0.9, 0);
    const surface = origin.y + PAN + this.receiver.surfaceY * 0.62;
    if (active === 'agua') {
      const from = this.mouth('agua', X[run.at]);
      const level = run.at === 'vaso' ? (0.055 + (run.level.vaso / 50) * 0.8) * CUP : 0.07 + (run.level.probeta / 50) * CYLINDER.full;
      if (from) this.stream.show(from, origin.y + level, -0.3, WATERY, 0.5, this.time);
    } else if (active === 'vaso' || active === 'probeta') {
      const lip = this.tool(active).object.localToWorld(active === 'vaso' ? new THREE.Vector3(0.58 * CUP, 1.2 * CUP, 0) : new THREE.Vector3(CYLINDER.r, CYLINDER.tall, 0));
      if (Math.abs(lip.x - origin.x - SCALE_X) < 0.34) this.stream.show(lip, surface, 0.1, WATERY, 0.5, this.time);
    }
    this.drip.visible = active === 'pipeta';
    this.drip.position.set(SCALE_X, PAN + 0.44 - ((this.time * 3) % 1) * 0.3, Z + 0.02);
    VESSELS.forEach((id) => {
      const mass = run.mass[id];
      this.sign(volumeName(id), mass === null ? '-\u00a0-' : `${comma(mass)}\u00a0g`, X[id] + (id === 'vaso' ? -0.05 : id === 'probeta' ? -0.05 : 0.05), 0.82);
    });
  }
}
