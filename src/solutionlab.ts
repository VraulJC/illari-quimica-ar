import * as THREE from 'three';
import { buildSolid, CLEAR, grains, type Pose, type Product, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Beaker, Bottle, glassShell, mesh, v2 } from './glassware';
import { BRIM, FLASK, PLACES, solutionPlate, solutionRack, type SolutionRun, type SolutionToolId } from './solution';

// Medidas sobre la mesa, desde su superficie.
const FLASK_X = -0.85;
const CUP_X = 1;
export const HEIGHT = 1.5;
/** Altura de la marca, y de donde empieza el cuello. */
const MARK = 1.22;
const NECK = 0.84;
/** mL que caben hasta el cuello. */
const BULB_ML = 90;
const SCALE_TOP = 0.2;
const CUP = { scale: 0.8, height: 0.96 };
export const PIPETTE = 1.25;
const ACID = new THREE.Color(0xd5dc86);
const PALE = new THREE.Color(0x6fb2dc);

/** Radio interior de la fiola según la altura. */
const PROFILE: [number, number][] = [[0.34, 0.03], [0.43, 0.08], [0.45, 0.2], [0.43, 0.34], [0.36, 0.5], [0.25, 0.64], [0.14, 0.76], [0.1, NECK], [0.1, HEIGHT]];
function radiusAt(y: number): number {
  const i = Math.min(PROFILE.length - 2, Math.max(0, PROFILE.findIndex(([, h]) => h > y) - 1));
  const [[r1, y1], [r2, y2]] = [PROFILE[i], PROFILE[i + 1]];
  return THREE.MathUtils.lerp(r1, r2, THREE.MathUtils.clamp((y - y1) / (y2 - y1), 0, 1));
}
/** Volumen acumulado del bulbo cada 2 centésimas de altura, en proporción. */
const FILLED = (() => {
  const sums = [0];
  for (let y = 0.03; y < NECK; y += 0.01) sums.push(sums.at(-1)! + radiusAt(y) ** 2);
  return sums.map((s) => s / sums.at(-1)!);
})();
/** Altura del líquido con ese volumen. */
export function levelOf(ml: number): number {
  if (ml >= BULB_ML) return NECK + ((ml - BULB_ML) / (FLASK - BULB_ML)) * (MARK - NECK);
  return 0.03 + FILLED.findIndex((s) => s >= ml / BULB_ML) * 0.01;
}

export type Liquid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export const liquid = (color: THREE.Color, opacity: number) => mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.12, depthWrite: false }), 3) as Liquid;

/** Fiola de 100 mL con el origen en su base. */
export class VolumetricFlask {
  readonly group = new THREE.Group();
  /** Gira alrededor de su centro al mezclar. */
  private readonly body = new THREE.Group();
  private readonly fill = liquid(PALE, 0.55);
  private readonly cap: THREE.Mesh;
  private level = -1;

  constructor(capacity = '100\u00a0mL') {
    const wall: number[][] = [[0, 0], ...PROFILE.map(([r, y]) => [r + 0.015, y]), [0.135, HEIGHT - 0.02], [0.135, HEIGHT + 0.02], [0.1, HEIGHT + 0.01]];
    const mark = mesh(new THREE.TorusGeometry(0.117, 0.011, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), 6);
    mark.position.y = MARK;
    const plate = buildPlate(capacity, 0.42, 0.2, 70);
    plate.position.set(0, 0.24, 0.47);
    this.cap = buildCap();
    this.cap.position.y = HEIGHT + 0.06;
    this.body.add(this.fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 56)), mark, plate, this.cap);
    this.body.position.y = HEIGHT / 2;
    for (const part of this.body.children) part.position.y -= HEIGHT / 2;
    this.group.add(this.body);
  }

  show(ml: number, tint: THREE.Color, mix: number, dt: number): void {
    const goal = ml > 0.4 ? levelOf(Math.min(ml, BRIM)) : 0;
    const next = this.level < 0 ? goal : this.level + (goal - this.level) * (1 - Math.exp(-dt * 14));
    if (Math.abs(next - this.level) > 1e-4) {
      this.level = next;
      const points: number[][] = [[0, 0.03]];
      for (let y = 0.03; y < next; y += 0.03) points.push([radiusAt(y) - 0.012, y]);
      points.push([radiusAt(next) - 0.012, next], [0, next]);
      this.fill.geometry.dispose();
      this.fill.geometry = new THREE.LatheGeometry(v2(points), 48);
    }
    this.fill.visible = this.level > 0.045;
    this.fill.material.color.copy(tint);
    this.cap.visible = mix > 0;
    // Se invierte dos veces y vuelve a quedar de pie.
    this.body.rotation.z = mix < 1 ? Math.sin(mix * Math.PI * 2) ** 2 * Math.PI : 0;
  }
}

export function buildCap(): THREE.Mesh {
  const cap = mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.17, 32), new THREE.MeshStandardMaterial({ color: 0x1d5fa8, roughness: 0.45 }), 6);
  cap.castShadow = true;
  return cap;
}

/** Pipeta graduada con su pera de succión; origen en el centro. */
export function buildPipette(): { object: THREE.Group; fill: Liquid } {
  const b = -PIPETTE / 2;
  const object = new THREE.Group();
  const fill = liquid(ACID, 0.9);
  fill.geometry = new THREE.CylinderGeometry(0.05, 0.05, 1, 24).translate(0, 0.5, 0);
  fill.position.y = b + 0.16;
  const wall = v2([[0.012, b], [0.02, b], [0.062, b + 0.16], [0.062, b + 0.95], [0.04, b + 0.99]]);
  const bulb = mesh(new THREE.SphereGeometry(0.13, 28, 20).scale(1, 1.25, 1), new THREE.MeshStandardMaterial({ color: 0xc23a2c, roughness: 0.5 }), 6);
  bulb.position.y = b + 1.1;
  bulb.castShadow = true;
  object.add(fill, ...glassShell(new THREE.LatheGeometry(wall, 36)), bulb);
  for (let i = 0; i <= 6; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.064, i % 2 ? 0.004 : 0.007, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), 6);
    ring.position.y = b + 0.16 + (i / 6) * 0.72;
    object.add(ring);
  }
  return { object, fill };
}

/** Preparar soluciones en una fiola: dilución de HCl, o NaOH pesado en un vaso. */
export class SolutionLab extends WorkBench<SolutionRun> {
  private readonly flask = new VolumetricFlask();
  private readonly cup = new Beaker();
  private readonly pellets: Solid;
  private readonly drawn: Liquid;
  private readonly balance = new THREE.Group();
  private readonly tint = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, practice: () => SolutionRun) {
    const { item } = practice();
    super(renderer, practice, PLACES[item].map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const dilution = item === 'dilucion';
    this.addBottle('agua', new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), solutionPlate('agua'));
    this.addBottle('soda', new Bottle({ label: 'NaOH', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), solutionPlate('soda'));
    this.addBottle('sal', new Bottle({ label: 'NaCl', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), solutionPlate('sal'));
    this.addEquipment('probeta', 'probeta', solutionPlate('probeta'));
    this.addTool({ id: 'tapon', object: new THREE.Group().add(buildCap()), base: 0.22, scale: 2.4, heldScale: 1.3, placed: 'monta' }, solutionPlate('tapon'));
    const pipette = buildPipette();
    this.drawn = pipette.fill;
    this.pellets = buildSolid(grains(), [[0.34, 0], [0.3, 0.3], [0.17, 0.75], [0.07, 0.97], [0, 1]]);
    this.pellets.position.y = 0.06;
    this.cup.group.add(this.pellets);
    // La graduación queda atrás, para que se vea lo que hay dentro.
    for (const part of this.cup.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;

    this.addProduct({ id: 'fiola', object: this.flask.group, bench: new THREE.Vector3(FLASK_X, 0, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.46 });
    if (dilution) {
      this.addTool({ id: 'pipeta', object: pipette.object, base: PIPETTE * 0.35, scale: 0.72, heldScale: 1 }, solutionPlate('pipeta'));
      this.addProduct({ id: 'vaso', object: this.cup.group, bench: new THREE.Vector3(CUP_X, 0, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.56 });
      const label = buildPlate('HCl\u00a02\u00a0M', 0.72, 0.28, 84);
      label.position.set(0, 0.36, 0.58);
      this.cup.group.add(label);
    } else {
      this.addEquipment('bagueta', 'bagueta', solutionPlate('bagueta'));
      this.addTool({ id: 'vaso', object: this.cup.group, middle: 0.5, scale: CUP.scale, heldScale: CUP.scale });
      const body = mesh(new THREE.BoxGeometry(1.15, SCALE_TOP - 0.04, 0.95), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.5 }));
      body.position.y = (SCALE_TOP - 0.04) / 2;
      const pan = mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.04, 48), new THREE.MeshStandardMaterial({ color: 0xc3c6cb, metalness: 1, roughness: 0.28 }));
      pan.position.y = SCALE_TOP - 0.02;
      for (const part of [body, pan]) part.castShadow = true;
      this.balance.add(body, pan);
      this.balance.position.set(CUP_X, 0, Z);
      this.bench.add(this.balance);
    }
  }

  protected home(tool: Tool, run: SolutionRun): number | 'mesa' | null {
    const id = tool.id as SolutionToolId;
    if (id === 'vaso') return 'mesa';
    // El tapón puesto es parte de la fiola.
    return id === 'tapon' && run.mix > 0 ? null : solutionRack(run.item).indexOf(id);
  }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(CUP_X, SCALE_TOP, Z); }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    if (tool === 'fiola') return FLASK_X;
    if (tool === 'pipeta') return run.loaded ? FLASK_X : CUP_X;
    if (tool === 'agua') return run.intoCup ? CUP_X : FLASK_X;
    return (tool === 'soda' && run.item === 'naoh') || tool === 'bagueta' ? CUP_X : FLASK_X;
  }

  /** El agua cae en lo que esté más cerca: el vaso o la fiola. */
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    // Al ir hacia el vaso se pasa sobre la fiola: hay que detenerse en uno para usarlo.
    const both = run.item === 'naoh' && run.mode === 'avanzado';
    this.reach = both ? 0.55 : 0.85;
    this.dwell = both ? 0.35 : 0.25;
    if (at && !run.active && both) {
      const probe = at.x > (FLASK_X + CUP_X) / 2 ? 'vaso' : 'fiola';
      if (probe !== run.probe) { run.probe = probe; this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: SolutionRun, active: boolean): Pose | null {
    if (!active) return null;
    const cupTop = SCALE_TOP + CUP.height;
    switch (tool.id as SolutionToolId) {
      case 'agua': return run.intoCup ? this.on(CUP_X + 0.42, cupTop + 0.3, 1.78, 0.75) : this.on(FLASK_X + 0.42, HEIGHT + 0.2, 1.78, 0.66);
      case 'soda': return this.on(CUP_X + 0.42, cupTop + 0.3, 1.78, 0.75);
      case 'pipeta': return run.loaded ? this.on(FLASK_X, HEIGHT - 0.45 + PIPETTE / 2, 0, 1) : this.on(CUP_X, 0.14 + PIPETTE / 2);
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
      case 'tapon': return this.on(FLASK_X, HEIGHT + 0.06);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null {
    if (this.practice().item === 'naoh') return 'plastico';
    return product.id === 'fiola' ? 'diluida' : 'concentrada';
  }

  protected updateBench(run: SolutionRun, dt: number): void {
    const origin = this.bench.position;
    const dilution = run.item === 'dilucion';
    const { active } = run;
    this.tint.copy(PALE).lerp(ACID, run.volume ? Math.min(0.75, (run.acid / run.volume) * 0.9) : 0);
    this.flask.show(run.volume, this.tint, run.mix, dt);

    if (dilution) {
      this.cup.setLiquid(ACID, 0.5, ACID);
      this.cup.update(dt, 0.85 - (run.acid + run.aliquot) * 0.004, 1);
      const full = run.aliquot / 60;
      this.drawn.visible = full > 0.01;
      this.drawn.scale.y = Math.max(0.01, full * 0.72);
      this.pellets.visible = false;
    } else {
      this.cup.setLiquid(WATERY, CLEAR + 0.12, WATERY);
      if (active === 'bagueta') this.cup.disturb(this.swirl * 0.8);
      this.cup.update(dt, (run.cupWater / 50) * 0.62 * (1 - run.poured), 0);
      const solid = run.soda * (1 - run.stir);
      this.pellets.visible = solid > 0.004;
      const width = 0.45 + Math.min(0.55, solid * 0.6);
      this.pellets.scale.set(width, Math.max(0.01, 0.05 + solid * 0.2), width);
    }

    const surface = origin.y + levelOf(run.volume);
    if (active === 'agua') {
      const cup = run.intoCup;
      const mouth = this.mouth('agua', this.targetX('agua'));
      // Cerca de la marca el agua cae a gotas: el chorro se corta.
      const drip = !cup && run.volume >= 90 && this.time % 0.3 > 0.16;
      if (mouth && !drip) this.stream.show(mouth, cup ? origin.y + SCALE_TOP + 0.15 : surface, cup ? -0.25 : -0.12, WATERY, 0.5, this.time);
    } else if (active === 'soda') {
      const mouth = this.mouth('soda', CUP_X);
      if (mouth) this.stream.show(mouth, origin.y + SCALE_TOP + 0.1, -0.2, new THREE.Color(0xffffff), 1, this.time);
    } else if (active === 'vaso' && run.poured > 0.05) {
      const tip = this.cup.group.localToWorld(new THREE.Vector3(-0.66, 1.2, 0));
      if (Math.abs(tip.x - origin.x - FLASK_X) < 0.15) this.stream.show(tip, surface, 0, WATERY, 0.5, this.time);
    } else if (active === 'pipeta' && run.loaded) {
      const tip = this.tool('pipeta').object.localToWorld(new THREE.Vector3(0, -PIPETTE / 2, 0));
      if (Math.abs(tip.x - origin.x - FLASK_X) < 0.08) this.stream.show(tip, surface, 0, ACID, 0.8, this.time);
    }

    const amount = (n: number) => `${n.toFixed(1).replace('.', ',')}\u00a0mL`;
    this.sign('Fiola', amount(run.volume), -1.46, 0.95);
    if (dilution) this.sign('Pipeta', amount(run.aliquot), 1.36, 0.95);
    else this.sign('Balanza', `${run.soda.toFixed(2).replace('.', ',')}\u00a0g`, 1.36, 0.95);
  }
}
