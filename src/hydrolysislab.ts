import * as THREE from 'three';
import { buildSolid, CLEAR, grains, type Pose, type Product, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Beaker, BEAKER_HEIGHT, Bottle, glassShell, mesh } from './glassware';
import { hydrolysisPlate, hydrolysisRack, type HydrolysisRun, type HydrolysisToolId, natures, SALTS } from './hydrolysis';
import { buildCap, HEIGHT, levelOf, VolumetricFlask } from './solutionlab';

// Medidas sobre la mesa, desde su superficie.
/** Vasos con las tres sales, y soporte del pHmetro. */
const CUPS = [-1.4, -0.5, 0.4];
const SMALL = 0.68;
const REST = { x: 1.4, y: 0.42 };
/** Solución de acetato: fiola y vaso sobre la balanza. */
const FLASK_X = -0.85;
const CUP_X = 1;
const SCALE_TOP = 0.2;
const CUP = 0.8;
const PEN = 1.2;
const COPPER = new THREE.Color(0x3f9fdc);

/** pHmetro de mano, con el origen en su centro y la punta abajo. */
function buildPen(): THREE.Group {
  const pen = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xe3a43c, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.5 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, z = 0) => {
    const part = mesh(geometry, material, 5);
    part.position.set(0, y, z);
    part.castShadow = true;
    pen.add(part);
  };
  add(new THREE.CapsuleGeometry(0.13, 0.36, 10, 28), body, 0.29);
  add(new THREE.CylinderGeometry(0.1, 0.075, 0.12, 28), dark, -0.02);
  add(new THREE.BoxGeometry(0.17, 0.2, 0.02), dark, 0.36, 0.125);
  add(new THREE.SphereGeometry(0.045, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9fd0e8, roughness: 0.15 }), -PEN / 2 + 0.06);
  const stem = glassShell(new THREE.CapsuleGeometry(0.06, 0.44, 8, 24));
  for (const part of stem) part.position.y = -PEN / 2 + 0.28;
  const label = buildPlate('pH', 0.15, 0.15, 90);
  label.position.set(0, 0.36, 0.14);
  pen.add(...stem, label);
  return pen;
}

/** Rollo de papel absorbente, con el origen en su centro. */
export function buildPaper(): THREE.Group {
  const white = new THREE.MeshStandardMaterial({ color: 0xfbfbf7, roughness: 1 });
  const roll = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.66, 40), white);
  const hole = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.67, 24), new THREE.MeshStandardMaterial({ color: 0xb98d5a, roughness: 0.9 }));
  const sheet = mesh(new THREE.BoxGeometry(0.34, 0.66, 0.012), white);
  sheet.position.set(-0.17, 0, 0.265);
  roll.castShadow = true;
  return new THREE.Group().add(roll, hole, sheet);
}

/** pH de sales en tres vasos, o preparar acetato de sodio y medir su pH. */
export class HydrolysisLab extends WorkBench<HydrolysisRun> {
  private readonly cups: Beaker[];
  private readonly flask = new VolumetricFlask();
  private readonly powder: Solid;
  private readonly cupTool: Beaker | null = null;
  private readonly waste = new Beaker();

  constructor(renderer: THREE.WebGLRenderer, practice: () => HydrolysisRun) {
    const { item } = practice();
    const slots = natures(item);
    super(renderer, practice, slots.map(({ id, name }, i) => ({ id, name, column: i - (slots.length - 1) / 2 })));
    const salts = item === 'sales';
    this.addBottle('agua', new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), hydrolysisPlate('agua'));
    this.addEquipment('bagueta', 'bagueta', hydrolysisPlate('bagueta'));
    const pen = new THREE.Group().add(buildPen());
    this.powder = buildSolid(grains(), [[0.34, 0], [0.3, 0.3], [0.17, 0.75], [0.07, 0.97], [0, 1]]);
    this.powder.position.y = 0.06;

    if (salts) {
      this.addTool({ id: 'papel', object: buildPaper(), base: 0.36, heldScale: 1 }, hydrolysisPlate('papel'));
      this.addBottle('universal', new Bottle({ label: 'Indic.', color: new THREE.Color(0x4f9a4a), opacity: 0.8, plastic: false }), hydrolysisPlate('universal'));
      this.addEquipment('probeta', 'probeta', hydrolysisPlate('probeta'));
      this.addTool({ id: 'phmetro', object: pen, heldScale: 1 });
      this.cups = SALTS.map(({ formula }, i) => {
        const cup = this.beaker(formula);
        this.addProduct({ id: String(i), object: new THREE.Group().add(cup.group), bench: new THREE.Vector3(CUPS[i], 0, Z), base: 0, middle: 0.5, scale: SMALL, storedScale: 0.54 });
        return cup;
      });
      this.bench.add(this.holder());
    } else {
      this.addBottle('acetato', new Bottle({ label: 'Acetato', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), hydrolysisPlate('acetato'));
      this.addBottle('sal', new Bottle({ label: 'NaCl', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), hydrolysisPlate('sal'));
      this.addTool({ id: 'tapon', object: new THREE.Group().add(buildCap()), base: 0.22, scale: 2.4, heldScale: 1.3, placed: 'monta' }, hydrolysisPlate('tapon'));
      this.addTool({ id: 'phmetro', object: pen, base: 0.44, scale: 0.72, heldScale: 1 }, hydrolysisPlate('phmetro'));
      // El vaso se usa y al final también se guarda: son dos objetos iguales que se turnan.
      this.cupTool = this.beaker();
      this.cupTool.group.add(this.powder);
      this.addTool({ id: 'vaso', object: new THREE.Group().add(this.cupTool.group), middle: 0.5, scale: CUP, heldScale: CUP });
      const last = this.beaker();
      this.cups = [last];
      this.addProduct({ id: '0', object: new THREE.Group().add(last.group), bench: new THREE.Vector3(CUP_X, SCALE_TOP, Z), base: 0, middle: 0.5, scale: CUP, storedScale: 0.56 });
      this.addTool({ id: 'fiola', object: new THREE.Group().add(this.flask.group), middle: 0.6, heldScale: 1 });
      const body = mesh(new THREE.BoxGeometry(1.15, SCALE_TOP - 0.04, 0.95), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.5 }));
      body.position.set(CUP_X, (SCALE_TOP - 0.04) / 2, Z);
      const pan = mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.04, 48), new THREE.MeshStandardMaterial({ color: 0xc3c6cb, metalness: 1, roughness: 0.28 }));
      pan.position.set(CUP_X, SCALE_TOP - 0.02, Z);
      for (const part of [body, pan]) part.castShadow = true;
      this.bench.add(body, pan);
    }
  }

  /** Vaso sin graduación, para que se vea lo que tiene dentro. */
  private beaker(name?: string): Beaker {
    const cup = new Beaker();
    for (const part of cup.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;
    if (name) {
      const label = buildPlate(name, 0.98, 0.34, 92);
      label.position.set(0, 0.3, 0.58);
      cup.group.add(label);
    }
    return cup;
  }

  /** Soporte del pHmetro, sobre un vaso donde cae el enjuague. */
  private holder(): THREE.Group {
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
    const holder = new THREE.Group();
    const rod = mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.5, 16), metal);
    rod.position.set(0.4, 0.75, -0.2);
    const arm = mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 12).rotateZ(Math.PI / 2), metal);
    arm.position.set(0.24, REST.y + PEN / 2 + 0.2, -0.16);
    for (const part of [rod, arm]) part.castShadow = true;
    this.waste.group.scale.setScalar(0.5);
    for (const part of this.waste.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;
    holder.add(rod, arm, this.waste.group);
    holder.position.set(REST.x, 0, Z);
    return holder;
  }

  private get salts(): boolean { return this.practice().item === 'sales'; }

  protected home(tool: Tool, run: HydrolysisRun): number | 'mesa' | null {
    const id = tool.id as HydrolysisToolId;
    if (id === 'vaso') return run.ready ? null : 'mesa';
    if (id === 'fiola' || (id === 'phmetro' && this.salts)) return 'mesa';
    // El tapón puesto es parte de la fiola.
    return id === 'tapon' && run.active === 'tapon' ? null : hydrolysisRack(run.item).indexOf(id);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    return tool.id === 'phmetro' ? new THREE.Vector3(REST.x, REST.y + PEN / 2, Z) : tool.id === 'fiola' ? new THREE.Vector3(FLASK_X, 0, Z) : new THREE.Vector3(CUP_X, SCALE_TOP, Z);
  }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    if (this.salts) {
      // Para mostrar dónde soltar algo se puede pedir un vaso por su número.
      if (tool !== null && CUPS[Number(tool)] !== undefined) return CUPS[Number(tool)];
      return tool === 'phmetro' ? CUPS[run.probe] : tool === 'agua' || tool === 'papel' ? REST.x : CUPS[1];
    }
    if (tool === 'agua') return run.intoCup ? CUP_X : FLASK_X;
    return tool === 'vaso' || tool === 'tapon' ? FLASK_X : CUP_X;
  }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    // Se pasa por encima de otros vasos al llegar: hay que detenerse sobre uno.
    this.dwell = 0.35;
    this.reach = this.salts ? 0.32 : 0.55;
    if (this.salts) {
      if (at && !run.active) {
        const near = CUPS.reduce((best, x, i) => (Math.abs(x - at.x) < Math.abs(CUPS[best] - at.x) ? i : best), 0);
        if (near !== run.probe) { run.probe = near; this.retarget(); }
      }
    } else if (at && !run.active && run.mode === 'avanzado') {
      const side = at.x > (FLASK_X + CUP_X) / 2;
      if (side !== run.cupSide) { run.cupSide = side; this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: HydrolysisRun, active: boolean): Pose | null {
    if (!active) return null;
    const cupTop = SCALE_TOP + BEAKER_HEIGHT * CUP;
    switch (tool.id as HydrolysisToolId) {
      case 'phmetro': return this.salts ? this.on(CUPS[run.probe], 0.13 + PEN / 2) : this.on(CUP_X, SCALE_TOP + 0.14 + PEN / 2);
      case 'agua':
        if (this.salts) return this.on(REST.x + 0.36, REST.y + 0.62, 1.78, 0.6);
        return run.intoCup ? this.on(CUP_X + 0.42, cupTop + 0.3, 1.78, 0.75) : this.on(FLASK_X + 0.42, HEIGHT + 0.2, 1.78, 0.66);
      case 'papel': return this.on(REST.x + 0.12, REST.y + 0.22 + Math.sin(this.time * 8) * 0.07, 0, 0.7, Z + 0.24);
      case 'acetato': return this.on(CUP_X + 0.42, cupTop + 0.3, 1.78, 0.75);
      case 'bagueta': {
        const pose = this.stirPose(CUP_X);
        pose.at.y += 0.06;
        return pose;
      }
      case 'vaso': {
        // El pico queda sobre la boca de la fiola.
        const tilt = 0.75 + run.poured * 0.95;
        const tip = new THREE.Vector2(-0.68, 1.2).multiplyScalar(0.62).rotateAround(new THREE.Vector2(), tilt);
        return this.on(FLASK_X + 0.05 - tip.x, HEIGHT + 0.14 - tip.y, tilt, 0.62);
      }
      case 'fiola': {
        // La boca de la fiola queda sobre el vaso.
        const tilt = -1.85;
        const tip = new THREE.Vector2(0, HEIGHT).multiplyScalar(0.8).rotateAround(new THREE.Vector2(), tilt);
        return this.on(CUP_X - 0.2 - tip.x, cupTop + 0.16 - tip.y, tilt, 0.8);
      }
      case 'tapon': return this.on(FLASK_X, HEIGHT + 0.06);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null { return this.practice().kind(Number(product.id)); }

  protected updateBench(run: HydrolysisRun, dt: number): void {
    const origin = this.bench.position;
    const { active } = run;
    const text = (n: number | null) => (n === null ? '-\u00a0-' : n.toFixed(2).replace('.', ','));
    if (this.salts) {
      this.cups.forEach((cup, i) => {
        const blue = i === 1;
        cup.setLiquid(blue ? COPPER : WATERY, blue ? 0.6 : CLEAR + 0.14, blue ? COPPER : WATERY);
        cup.update(dt, 0.62, blue ? 1 : 0);
        const now = active === 'phmetro' && run.probe === i ? run.shown : run.read[i];
        this.sign(`Lectura${'\u200b'.repeat(i)}`, `pH\u00a0${text(now)}`, CUPS[i], 0.86);
      });
      this.waste.setLiquid(WATERY, CLEAR, WATERY);
      this.waste.update(dt, 0.15, 0);
      if (active === 'agua') {
        const mouth = this.mouth('agua', REST.x);
        if (mouth) this.stream.show(mouth, origin.y + 0.1, -0.2, WATERY, 0.5, this.time);
      }
      return;
    }

    const cup = this.cupTool!;
    const level = run.poured < 1 ? (run.cupWater / 50) * 0.62 * (1 - run.poured) : run.served * 0.5;
    for (const c of [cup, this.cups[0]]) {
      c.setLiquid(WATERY, CLEAR + 0.14, WATERY);
      if (active === 'bagueta') c.disturb(this.swirl * 0.8);
      c.update(dt, level, 0);
    }
    this.cups[0].group.visible = run.ready;
    const solid = run.mass * (1 - run.stir) * (1 - run.poured);
    this.powder.visible = solid > 0.01;
    const width = 0.5 + Math.min(0.5, solid * 0.3);
    this.powder.scale.set(width, 0.06 + solid * 0.11, width);
    this.flask.show(run.volume - run.served * 40, WATERY, active === 'tapon' ? run.mix : 0, dt);

    const surface = origin.y + levelOf(run.volume);
    if (active === 'agua') {
      const inCup = run.intoCup;
      const mouth = this.mouth('agua', this.targetX('agua'));
      const drip = !inCup && run.volume >= 90 && this.time % 0.3 > 0.16;
      if (mouth && !drip) this.stream.show(mouth, inCup ? origin.y + SCALE_TOP + 0.15 : surface, inCup ? -0.25 : -0.12, WATERY, 0.5, this.time);
    } else if (active === 'acetato') {
      const mouth = this.mouth('acetato', CUP_X);
      if (mouth) this.stream.show(mouth, origin.y + SCALE_TOP + 0.1, -0.2, new THREE.Color(0xffffff), 1, this.time);
    } else if (active === 'vaso' && run.poured > 0.05) {
      const tip = this.tool('vaso').object.localToWorld(new THREE.Vector3(-0.66, 1.2, 0));
      if (Math.abs(tip.x - origin.x - FLASK_X) < 0.15) this.stream.show(tip, surface, 0, WATERY, 0.5, this.time);
    } else if (active === 'fiola') {
      const tip = this.tool('fiola').object.localToWorld(new THREE.Vector3(0, HEIGHT, 0));
      if (Math.abs(tip.x - origin.x - CUP_X) < 0.3) this.stream.show(tip, origin.y + SCALE_TOP + 0.1 + level * 0.5, 0.1, WATERY, 0.5, this.time);
    }

    this.sign('Fiola', `${run.volume.toFixed(1).replace('.', ',')}\u00a0mL`, -1.46, 0.95);
    const measuring = run.mix >= 1;
    this.sign('Balanza', measuring ? undefined : `${run.mass.toFixed(2).replace('.', ',')}\u00a0g`, 1.36, 0.95);
    this.sign('Lectura', measuring ? `pH\u00a0${text(active === 'phmetro' ? run.shown : run.read[0])}` : undefined, 1.36, 0.95);
  }
}
