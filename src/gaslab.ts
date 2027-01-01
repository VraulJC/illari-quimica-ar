import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, buildStand, CLEAR, grains, type Pose, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Beaker, Bottle, glassShell, mesh, v2 } from './glassware';
import { GAS_PRODUCTS, GAS_RACKS, gasPlate, type GasRun, type GasToolId, isSubstance, type SubstanceId, SUBSTANCES } from './gas';

// Medidas sobre la mesa, desde su superficie.
const TUBE = { x: -1, y: 0.84, height: 0.95, radius: 0.23 };
const BEAKER = { x: 0.6, scale: 0.95 };
const COLLECTOR = { y: 0.24, height: 0.92, radius: 0.2 };
/** Dónde se prueba el gas, fuera del agua. */
const TEST = { x: 1.25, y: 0.1, z: 0.75 };
const SPARE = new THREE.Vector3(-0.25, 0, 0.85);
const HOSE_IN = new THREE.Vector3(BEAKER.x, 0.2, Z);
const HOSE_OUT = new THREE.Vector3(1.55, 0.07, 0.75);
const BALANCE_TOP = 0.36;
const BURNER_SIZE = 0.68;
const STICK = 0.8;
const SALTY = new THREE.Color(0xd9dde3);

const { lerp, smoothstep } = THREE.MathUtils;

type Fill = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Tubo de ensayo con el origen en su base y un contenido que se escala en altura. */
function buildTube(radius: number, height: number): { object: THREE.Group; fill: Fill } {
  const object = new THREE.Group();
  const wall = [[0, 0], [radius * 0.6, 0.02], [radius * 0.92, 0.08], [radius, 0.15], [radius, height - 0.03], [radius * 1.16, height], [radius * 1.08, height + 0.006], [radius * 0.91, height - 0.03]];
  const fill = mesh(
    new THREE.LatheGeometry(v2([[0, 0], [radius * 0.55, 0.02], [radius * 0.86, 0.09], [radius * 0.9, 0.16], [radius * 0.9, 1], [0, 1]]), 40),
    new THREE.MeshStandardMaterial({ color: WATERY, transparent: true, opacity: 0.45, roughness: 0.12, depthWrite: false }), 3) as Fill;
  fill.position.y = 0.025;
  object.add(fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 48)));
  return { object, fill };
}

const rubber = () => new THREE.MeshStandardMaterial({ color: 0xb5683a, roughness: 0.7 });

function buildCork(radius: number): THREE.Mesh {
  const cork = mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 0.82, 0.2, 32), rubber(), 6);
  cork.castShadow = true;
  return cork;
}

export class GasLab extends WorkBench<GasRun> {
  private readonly tube = new THREE.Group();
  private readonly liquid: Fill;
  private readonly solid: Solid;
  private readonly collector = new THREE.Group();
  private readonly flask: THREE.Group;
  private readonly water: Fill;
  private readonly seal = buildCork(COLLECTOR.radius);
  private readonly beaker = new Beaker();
  private readonly hose: THREE.Mesh;
  private readonly hoseEnd = new THREE.Vector3(NaN, 0, 0);
  private readonly fizz = new Bubbles();
  private readonly rising = new Bubbles();
  private readonly flame = buildFlame();
  private readonly fire = buildFlame(true);
  private readonly holder: THREE.Mesh;
  private reading: ReturnType<typeof buildPlate> | null = null;
  private shownReading = '';
  private foam = 0;

  constructor(renderer: THREE.WebGLRenderer, practice: () => GasRun) {
    super(renderer, practice, GAS_PRODUCTS.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    for (const id of new Set<GasToolId>([...GAS_RACKS.basico, ...GAS_RACKS.avanzado])) {
      if (isSubstance(id)) {
        const { formula, color, unit } = SUBSTANCES[id];
        this.addBottle(id, new Bottle({ label: formula, color: new THREE.Color(color), opacity: 0.35, plastic: unit === 'g' }), gasPlate(id));
      } else this.addEquipment(id, id, gasPlate(id), id === 'mechero' ? 'retira' : undefined);
    }

    // Tapón con un rollo de manguera, mientras espera en la mesa.
    const plug = new THREE.Group().add(buildCork(TUBE.radius));
    const coil = mesh(new THREE.TorusGeometry(0.17, 0.032, 12, 48), rubber(), 3);
    coil.name = 'rollo';
    coil.position.set(0.24, 0.07, 0);
    plug.add(coil);
    this.addTool({ id: 'tapon', object: plug, middle: 0, placed: 'monta', heldScale: 1.1 });
    this.addTool({ id: 'manguera', object: new THREE.Group().add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 16), rubber(), 3)), heldScale: 1.1 });
    const stick = new THREE.Group().add(mesh(new THREE.BoxGeometry(0.045, STICK, 0.03), new THREE.MeshStandardMaterial({ color: 0xc89b62, roughness: 0.9 }), 3));
    this.holder = mesh(new THREE.BoxGeometry(0.3, 0.14, 0.24), new THREE.MeshStandardMaterial({ color: 0x3c3f47, roughness: 0.6 }), 3);
    this.holder.position.y = -STICK / 2 - 0.01;
    stick.add(this.holder);
    this.addTool({ id: 'astilla', object: stick, heldScale: 1 });

    const built = buildTube(TUBE.radius, TUBE.height);
    this.liquid = built.fill;
    const arm = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd6e6ea, transparent: true, opacity: 0.55, roughness: 0.1 }), 5);
    arm.position.set(TUBE.radius + 0.09, TUBE.height * 0.76, 0);
    this.solid = buildSolid(grains(), [[0.06, 0], [0.13, 0.05], [0.16, 0.14], [0.14, 0.7], [0.05, 1], [0, 1]]);
    this.solid.position.y = 0.03;
    this.solid.scale.set(1.28, 1, 1.28);
    this.tube.add(built.object, arm, this.solid);

    const { object, fill } = buildTube(COLLECTOR.radius, COLLECTOR.height);
    this.flask = new THREE.Group().add(object);
    // Gira alrededor de su centro: bajo el agua está boca abajo.
    object.position.y = -COLLECTOR.height / 2;
    this.flask.position.y = COLLECTOR.height / 2;
    this.seal.position.y = COLLECTOR.height / 2 + 0.02;
    this.water = fill;
    // Más azul que la del vaso, para que se note cómo baja.
    fill.material.color.set(0x5fa8d8);
    fill.material.opacity = 0.6;
    this.flask.add(this.seal);
    this.flask.rotation.z = Math.PI;
    this.collector.add(this.flask);

    this.addProduct({ id: 'gas', object: this.collector, bench: new THREE.Vector3(BEAKER.x, COLLECTOR.y, Z), base: 0, middle: 0.46, scale: 1, storedScale: 0.66 });
    this.addProduct({ id: 'residuo', object: this.tube, bench: new THREE.Vector3(TUBE.x, TUBE.y, Z), base: 0, middle: 0.47, scale: 1, storedScale: 0.66 });

    const stand = buildStand(-0.62, 1.75, 1.5, 0.27);
    stand.position.set(TUBE.x, 0, Z);
    this.beaker.group.position.set(BEAKER.x, 0, Z);
    this.beaker.group.scale.setScalar(BEAKER.scale);
    this.flame.position.set(TUBE.x, BURNER_SIZE - 0.02, Z);
    this.hose = mesh(new THREE.BufferGeometry(), rubber(), 3);
    this.hose.castShadow = true;
    this.bench.add(stand, this.beaker.group, this.flame, this.hose);
    this.scene.add(this.fizz.mesh, this.rising.mesh, this.fire);
  }

  protected home(tool: Tool, run: GasRun): number | 'mesa' | null {
    switch (tool.id as GasToolId) {
      case 'tapon': return run.ready ? null : 'mesa';
      case 'manguera': return run.plugged && !run.ready ? 'mesa' : null;
      case 'astilla': return run.reaction && run.step === 3 ? 'mesa' : null;
      default: {
        const index = GAS_RACKS[run.mode].indexOf(tool.id as GasToolId);
        return index < 0 ? null : index;
      }
    }
  }

  protected override benchHome(tool: Tool): THREE.Vector3 {
    if (tool.id === 'manguera') return this.practice().hoseIn ? HOSE_IN : HOSE_OUT;
    return SPARE.clone().setY(tool.id === 'tapon' ? 0.1 : STICK / 2 + 0.08);
  }

  protected targetX(tool: string | null): number {
    return tool === 'astilla' ? TEST.x : tool === 'manguera' ? HOSE_OUT.x + 0.2 : TUBE.x;
  }

  protected pose(tool: Tool, run: GasRun, active: boolean): Pose | null {
    const id = tool.id as GasToolId;
    // Para pesar se quita el tapón.
    if (id === 'tapon') return (active || run.plugged) && run.active !== 'balanza' ? this.on(TUBE.x, TUBE.y + TUBE.height + 0.05) : null;
    if (!active) return null;
    if (isSubstance(id)) return this.on(TUBE.x + 0.42, TUBE.y + TUBE.height + 0.2, 1.78, 0.72);
    switch (id) {
      case 'bagueta': {
        const side = THREE.MathUtils.clamp((this.hand?.x ?? TUBE.x) - TUBE.x, -0.3, 0.3);
        return this.on(TUBE.x + side * 0.25, TUBE.y + 0.78, -side * 0.45, 1.25);
      }
      case 'balanza': return this.on(TUBE.x, BALANCE_TOP / 2);
      case 'mechero': return this.on(TUBE.x, BURNER_SIZE / 2, 0, BURNER_SIZE);
      case 'astilla': {
        // El H₂ es liviano y se prueba boca abajo; los otros dos pesan más que el aire.
        if (run.reaction?.id === 'hidrogeno') return this.on(TEST.x, 0.42, 0, 1, TEST.z);
        return this.on(TEST.x + 0.17, TEST.y + COLLECTOR.height + 0.24, Math.PI - 0.45, 1, TEST.z);
      }
      default: return null;
    }
  }

  protected updateBench(run: GasRun, dt: number): void {
    const { active, reaction } = run;
    const origin = this.bench.position;
    const ease = 1 - Math.exp(-dt * 9);
    const testing = active === 'astilla';
    const light = reaction?.id === 'hidrogeno';
    const [collector, tube] = this.products;

    // Tubo: baja a la balanza para pesarse.
    tube.bench.y += ((active === 'balanza' ? BALANCE_TOP : TUBE.y) - tube.bench.y) * ease;
    this.fillTube(run);
    const pouring = active && isSubstance(active) ? active : null;
    const mouth = pouring && this.mouth(pouring, TUBE.x);
    if (mouth) {
      const { color, unit } = SUBSTANCES[pouring];
      const powder = unit === 'g';
      this.stream.show(mouth, origin.y + TUBE.y + 0.2, -0.25, powder ? new THREE.Color(color) : WATERY, powder ? 1 : 0.45, this.time);
    }

    // Gas: efervescencia en el tubo y burbujas en el agua.
    const strong = run.reacting && !run.ready && run.gas < 1 ? 1 : active === 'mechero' && run.flowing ? 0.35 : 0;
    this.foam += (strong - this.foam) * (1 - Math.exp(-dt * (strong ? 5 : 1.5)));
    this.fizz.show(new THREE.Vector3(origin.x + TUBE.x, origin.y + TUBE.y + 0.08, Z), TUBE.radius * 0.7, 0.42, this.time, this.foam);
    const level = COLLECTOR.height * (1 - 0.88 * Math.min(1, run.collected));
    this.rising.show(new THREE.Vector3(origin.x + BEAKER.x, origin.y + COLLECTOR.y, Z), COLLECTOR.radius * 0.5, Math.max(0.12, level - 0.06), this.time, run.flowing && run.hoseIn ? 0.7 : 0);

    // Tubo colector.
    const out = testing || run.ready || (run.reaction !== null && run.test > 0);
    collector.bench.set(out ? TEST.x : BEAKER.x, testing && light ? 0.78 : out ? TEST.y - 0.1 : COLLECTOR.y, out ? TEST.z : Z);
    const turn = out && !(testing && light) ? 0 : Math.PI;
    this.flask.rotation.z += (turn - this.flask.rotation.z) * ease;
    this.seal.visible = out && !testing && this.flask.rotation.z < 0.2;
    // Boca abajo, el agua queda del lado de la boca.
    this.water.visible = !out && level > 0.1;
    this.water.scale.y = level - 0.05;
    this.water.position.y = COLLECTOR.height - level + 0.025;
    this.beaker.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    if (run.flowing && run.hoseIn) this.beaker.disturb(0.4);
    this.beaker.update(dt, (run.sucked ? 32 : 38) / 50, 0);

    // Manguera desde el brazo del tubo hasta su punta, también si está en la mano.
    const tip = this.tool('manguera').object;
    this.hose.visible = tip.visible || (active === 'tapon' && run.plug > 0);
    if (this.hose.visible) this.bendHose(tip.visible ? tip.position.clone().sub(origin) : HOSE_IN);
    const coil = this.tool('tapon').object.getObjectByName('rollo')!;
    coil.visible = !this.hose.visible;

    this.flame.visible = active === 'mechero' && !run.paused;
    this.flame.scale.set(1, 0.75 + 0.1 * Math.sin(this.time * 31) + 0.05 * Math.sin(this.time * 47), 1);
    this.burnStick(run);
    this.showReading(run);
  }

  private fillTube(run: GasRun): void {
    let solids = 0;
    let liquid = run.sucked ? 0.4 : 0;
    const tone = new THREE.Color(0, 0, 0);
    for (const [id, part] of run.added) {
      const { unit, color } = SUBSTANCES[id];
      if (unit === 'mL') { liquid = Math.max(liquid, part * 0.5); continue; }
      const share = part * this.bulk(id, run);
      solids += share;
      tone.add(new THREE.Color(color).multiplyScalar(share));
    }
    if (solids > 0) tone.multiplyScalar(1 / solids);
    // El MnO₂ oscurece toda la mezcla, sobre todo cuando se reparte.
    if (run.part('clorato') > 0 && run.part('manganeso') > 0) tone.lerp(new THREE.Color(0x4a4749), 0.3 + 0.6 * run.stir);
    this.solid.visible = solids > 0.02;
    this.solid.scale.y = Math.max(0.01, solids * 0.3);
    this.solid.material.color.copy(tone);
    this.solid.material.emissive.setRGB(0.9, 0.22, 0.04).multiplyScalar(run.warm * 0.7);
    this.liquid.visible = liquid > 0.02;
    this.liquid.scale.y = Math.max(0.01, liquid);
    this.liquid.material.color.copy(WATERY).lerp(SALTY, this.foam * 0.8);
    this.liquid.material.opacity = lerp(0.45, 0.7, this.foam);
  }

  /** Espacio que ocupa cada sólido, contando lo que ya reaccionó. */
  private bulk(id: SubstanceId, { gas }: GasRun): number {
    switch (id) {
      case 'bicarbonato': return 0.9 * (1 - gas);
      case 'zinc': return 0.9 * (1 - gas / 2);
      case 'clorato': return 1 - 0.3 * gas;
      default: return 0.35;
    }
  }

  private bendHose(end: THREE.Vector3): void {
    if (this.hoseEnd.distanceToSquared(end) < 1e-6) return;
    this.hoseEnd.copy(end);
    const start = new THREE.Vector3(TUBE.x + TUBE.radius + 0.14, TUBE.y + TUBE.height * 0.76, Z);
    const top = Math.max(1.42, end.y + 0.3);
    const curve = new THREE.CatmullRomCurve3([
      start, start.clone().add(new THREE.Vector3(0.22, 0.06, 0)),
      new THREE.Vector3(Math.max(start.x + 0.45, end.x - 0.42), top, (Z + end.z) / 2),
      new THREE.Vector3(end.x - 0.3, end.y + 0.45, end.z), new THREE.Vector3(end.x - 0.14, end.y + 0.02, end.z), end,
    ]);
    this.hose.geometry.dispose();
    this.hose.geometry = new THREE.TubeGeometry(curve, 64, 0.036, 12);
  }

  /** La llama crece con O₂, se apaga con CO₂ y da un destello con H₂. */
  private burnStick(run: GasRun): void {
    const { object } = this.tool('astilla');
    this.holder.visible = run.active !== 'astilla' && !this.holding;
    this.fire.visible = object.visible;
    if (!object.visible) return;
    const t = run.active === 'astilla' ? run.test : 0;
    const inside = smoothstep(t, 0.3, 0.45);
    const size = run.reaction!.id === 'oxigeno' ? lerp(0.7, 1.7, inside)
      : run.reaction!.id === 'dioxido' ? lerp(0.7, 0, inside)
      : 0.7 + 2.2 * smoothstep(t, 0.34, 0.4) * (1 - smoothstep(t, 0.44, 0.62)) - 0.7 * smoothstep(t, 0.5, 0.62);
    this.fire.visible = size > 0.03;
    this.fire.scale.set(size, size * (1 + 0.12 * Math.sin(this.time * 27)), size);
    object.localToWorld(this.fire.position.set(0, STICK / 2 - 0.03, 0.03));
  }

  /** Lo que marca la pantalla de la balanza. */
  private showReading(run: GasRun): void {
    const last = run.afterG ?? run.beforeG ?? run.emptyG;
    const text = run.active === 'balanza' ? '-\u00a0-\u00a0-' : last === null ? '0,000\u00a0g' : `${last.toFixed(3).replace('.', ',')}\u00a0g`;
    if (text === this.shownReading) return;
    this.shownReading = text;
    if (this.reading) {
      this.reading.material.map?.dispose();
      this.reading.material.dispose();
      this.reading.geometry.dispose();
      this.reading.removeFromParent();
    }
    this.reading = buildPlate(text, 0.7, 0.19, 62);
    this.reading.position.set(0, -0.07, 0.36);
    this.tool('balanza').object.add(this.reading);
  }
}
