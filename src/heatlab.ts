import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, buildStand, buildTube, buildWatchGlass, CLEAR, type Fill, grains, type Pose, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, glassShell, mesh, paint, v2 } from './glassware';
import { FLOWS, heatPlate, heatRack, type HeatRun, type HeatToolId, isReagent, type ReagentId, REAGENTS } from './heat';

// Medidas sobre la mesa, desde su superficie.
const CUP = { height: 1.05, wall: 0.09, bottom: 0.48, top: 0.62 };
/** El vaso va al centro, o a la derecha si también está el baño de agua hirviendo. */
const CUP_X = { solo: 0, metal: 0.85 };
const BATH = { x: -1.05, y: 0.76, scale: 0.72 };
const TUBE = { y: 0.84, height: 1, radius: 0.22 };
const BURNER = 0.7;
const LID_SPARE = new THREE.Vector3(1.4, 0.06, 0.85);
const DISH = new THREE.Vector3(-0.2, 0, 0.85);
const ROD = 1.3;
/** Altura del líquido con 100 mL. */
const FULL = 0.86;
/** Segundos en disolverse sola, en básico. */
const DISSOLVE_S = 3;

const { clamp, lerp } = THREE.MathUtils;
const foam = () => new THREE.MeshStandardMaterial({ color: 0xf3f3ef, roughness: 0.95, side: THREE.DoubleSide });
/** Radio interior a una altura. */
const inner = (y: number) => lerp(CUP.bottom, CUP.top, y / CUP.height) - CUP.wall;

/** Vaso de tecnopor con una ventana al frente, para ver lo que pasa adentro. */
function buildCup(): THREE.Group {
  const half = 0.8;
  const { height: h, wall, bottom, top } = CUP;
  const object = new THREE.Group();
  const side = mesh(new THREE.LatheGeometry(v2([
    [bottom, 0], [top, h - 0.05], [top + 0.035, h - 0.04], [top + 0.035, h], [inner(h), h], [inner(wall), wall],
  ]), 64, half, Math.PI * 2 - half * 2), foam());
  const base = mesh(new THREE.CylinderGeometry(lerp(bottom, top, wall / h), bottom, wall, 64), foam());
  base.position.y = wall / 2;
  object.add(side, base);
  const cut = new THREE.Shape([[bottom, 0], [top, h - 0.05], [top + 0.035, h - 0.04], [top + 0.035, h], [inner(h), h], [inner(0), 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const angle of [half, -half]) {
    const face = mesh(new THREE.ShapeGeometry(cut), new THREE.MeshStandardMaterial({ color: 0xdcdcd6, roughness: 1, side: THREE.DoubleSide }));
    face.rotation.y = angle - Math.PI / 2;
    object.add(face);
  }
  for (const part of object.children) part.castShadow = true;
  return object;
}

function buildThermometer(): { object: THREE.Group; column: THREE.Mesh } {
  const object = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc8281e, roughness: 0.4 });
  const scale = paint(64, 1024, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 1024);
    ctx.fillStyle = '#14225a';
    for (let i = 0; i <= 50; i++) ctx.fillRect(0, 20 + i * 19.6, i % 5 ? 16 : 28, 5);
  });
  const back = mesh(new THREE.BoxGeometry(0.1, ROD - 0.24, 0.01), new THREE.MeshStandardMaterial({ map: scale, roughness: 0.8 }), 3);
  back.position.set(0, 0.08, -0.01);
  const bulb = mesh(new THREE.SphereGeometry(0.06, 20, 16), red, 4);
  bulb.position.y = -ROD / 2 + 0.07;
  const column = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 12).translate(0, 0.5, 0), red, 4);
  column.position.set(0, -ROD / 2 + 0.07, 0.015);
  const wall = glassShell(new THREE.CapsuleGeometry(0.075, ROD - 0.15, 10, 28));
  object.add(back, bulb, column, ...wall);
  return { object, column };
}

export class HeatLab extends WorkBench<HeatRun> {
  private readonly cup = new THREE.Group();
  private readonly liquid: Fill;
  private level = -1;
  private readonly powder: Solid;
  private readonly pellets: Solid;
  private readonly inTube: Solid;
  private readonly dish: THREE.Group;
  private readonly heap: Solid;
  /** Lo que solo se usa con el metal: agua hirviendo sobre el mechero. */
  private readonly bath = new THREE.Group();
  private readonly beaker = new Beaker();
  private readonly flame = buildFlame();
  private readonly boil = new Bubbles();
  private readonly column: THREE.Mesh;
  private readonly signs = new Map<string, { text: string; plate: ReturnType<typeof buildPlate> }>();
  private dissolved = 0;
  private run: HeatRun | null = null;

  constructor(renderer: THREE.WebGLRenderer, practice: () => HeatRun) {
    super(renderer, practice, FLOWS.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    for (const id of Object.keys(REAGENTS) as ReagentId[]) {
      const { formula, label, color, unit } = REAGENTS[id];
      this.addBottle(id, new Bottle({ label: label ?? formula, color: new THREE.Color(color), opacity: 0.35, plastic: unit === 'g' }), heatPlate(id));
    }
    this.addEquipment('bagueta', 'bagueta', heatPlate('bagueta'));
    const { object, column } = buildThermometer();
    this.column = column;
    this.addTool({ id: 'termometro', object, base: ROD * 0.4, scale: 0.8, heldScale: 1 }, heatPlate('termometro'));

    const lid = new THREE.Group();
    const top = mesh(new THREE.CylinderGeometry(CUP.top + 0.05, CUP.top + 0.05, 0.09, 56), foam());
    const plug = mesh(new THREE.CylinderGeometry(inner(CUP.height) - 0.01, inner(CUP.height) - 0.03, 0.07, 56), foam());
    plug.position.y = -0.07;
    top.castShadow = true;
    lid.add(top, plug);
    this.addTool({ id: 'tapa', object: lid, placed: 'monta', scale: 0.8, heldScale: 1 });

    const metal = grains();
    const tube = buildTube(TUBE.radius, TUBE.height);
    tube.fill.visible = false;
    this.inTube = buildSolid(metal, [[0.06, 0], [0.14, 0.05], [0.19, 0.16], [0.185, 0.8], [0.1, 1], [0, 1]]);
    this.inTube.position.y = 0.03;
    tube.object.add(this.inTube);
    tube.object.position.y = -TUBE.height / 2;
    this.addTool({ id: 'tubo', object: new THREE.Group().add(tube.object), heldScale: 1 });

    this.liquid = mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x7fbcdc, transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false }), 3) as Fill;
    this.liquid.position.y = CUP.wall;
    const mound = [[0.36, 0], [0.32, 0.25], [0.2, 0.7], [0.08, 0.97], [0, 1]];
    this.powder = buildSolid(grains(), mound);
    this.pellets = buildSolid(metal, mound);
    for (const solid of [this.powder, this.pellets]) solid.position.y = CUP.wall;
    this.cup.add(buildCup(), this.powder, this.pellets, this.liquid);
    const watch = buildWatchGlass(metal);
    this.dish = watch.object;
    this.heap = watch.heap;
    for (const solid of [this.pellets, this.inTube, this.heap]) solid.material.color.set(REAGENTS.zinc.color);
    this.addProduct({ id: 'vaso', object: this.cup, bench: new THREE.Vector3(0, 0, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.6 });
    this.addProduct({ id: 'zinc', object: this.dish, bench: DISH, base: 0, middle: 0.1, scale: 1.1, storedScale: 1.1 });

    const stand = buildStand(-0.66, 1.7, BATH.y - 0.02, 0.29);
    const gauze = mesh(new THREE.BoxGeometry(0.78, 0.015, 0.7), new THREE.MeshStandardMaterial({ color: 0x8a8e96, metalness: 0.7, roughness: 0.5 }));
    gauze.position.y = BATH.y - 0.008;
    const burner = buildEquipment('mechero', BURNER).object;
    burner.position.y = BURNER / 2;
    this.flame.position.y = BURNER - 0.04;
    this.flame.scale.setScalar(0.5);
    this.beaker.group.position.y = BATH.y;
    this.beaker.group.scale.setScalar(BATH.scale);
    // La graduación queda atrás, para que se vea el tubo.
    this.beaker.group.rotation.y = Math.PI;
    this.beaker.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    this.bath.add(stand, gauze, burner, this.flame, this.beaker.group);
    this.bath.position.set(BATH.x, 0, Z);
    this.bench.add(this.bath);
    this.scene.add(this.boil.mesh);
  }

  private isMetal(run = this.practice()): boolean { return run.task.id === 'metal'; }
  private cupX(run = this.practice()): number { return this.isMetal(run) ? CUP_X.metal : CUP_X.solo; }

  protected home(tool: Tool, run: HeatRun): number | 'mesa' | null {
    const id = tool.id as HeatToolId;
    if (id === 'tapa') return run.mode === 'avanzado' && !run.ready ? 'mesa' : null;
    if (id === 'tubo') return this.isMetal(run) ? 'mesa' : null;
    const index = heatRack(run).indexOf(id);
    return index < 0 ? null : index;
  }

  protected override benchHome(tool: Tool): THREE.Vector3 {
    return tool.id === 'tapa' ? LID_SPARE : new THREE.Vector3(BATH.x, TUBE.y + TUBE.height / 2, Z);
  }

  protected targetX(tool: string | null): number {
    return tool === 'zinc' || (tool === 'termometro' && this.practice().probe === 'tubo') ? BATH.x : this.cupX();
  }

  /** El termómetro mide lo que tiene más cerca: el tubo solo cuenta con zinc, y en básico ya está medido. */
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (!run.active) {
      const probe = at && run.mode === 'avanzado' && run.amount('zinc') > 0 && run.poured < 1 && Math.abs(at.x - BATH.x) < Math.abs(at.x - this.cupX(run)) ? 'tubo' : 'vaso';
      if (probe !== run.probe) { run.probe = probe; this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: HeatRun, active: boolean): Pose | null {
    const id = tool.id as HeatToolId;
    const x = this.cupX(run);
    if (id === 'tapa') return active || run.lidded ? this.on(x, CUP.height + 0.045) : null;
    if (!active) return null;
    if (id === 'zinc') return this.on(BATH.x + 0.42, TUBE.y + TUBE.height + 0.18, 1.78, 0.66);
    if (isReagent(id)) return this.on(x + 0.44, CUP.height + 0.3, 1.78, 0.8);
    switch (id) {
      case 'termometro': return run.probe === 'tubo' ? this.on(BATH.x, TUBE.y + 0.1 + ROD / 2, 0, 1) : this.on(x + 0.05, CUP.wall + 0.03 + ROD / 2, -0.06, 1);
      case 'bagueta': return this.stirPose(x);
      case 'tubo': return this.on(x + 0.5, CUP.height + 0.42, 1.95, 1);
      default: return null;
    }
  }

  protected override carried(product: { id: string }): string | null {
    const run = this.practice();
    if (product.id === 'zinc') return this.isMetal(run) ? 'libera' : null;
    return run.task.id === 'neutralizacion' ? 'libera' : 'absorbe';
  }

  protected updateBench(run: HeatRun, dt: number): void {
    if (run !== this.run) { this.run = run; this.dissolved = 0; }
    const metal = this.isMetal(run);
    const x = this.cupX(run);
    const origin = this.bench.position;
    this.products[0].bench.x = x;
    this.dish.visible = metal && run.ready;

    this.fillCup(run, dt);
    const { active } = run;
    if (active && isReagent(active)) {
      const { color, unit } = REAGENTS[active];
      const mouth = this.mouth(active, this.targetX(active));
      const floor = active === 'zinc' ? TUBE.y + 0.15 : CUP.wall + Math.max(0.05, this.level);
      if (mouth) this.stream.show(mouth, origin.y + floor, -0.25, unit === 'g' ? new THREE.Color(color) : WATERY, unit === 'g' ? 1 : 0.45, this.time);
    } else if (active === 'tubo' && run.poured > 0.25) {
      const tip = this.tool('tubo').object.localToWorld(new THREE.Vector3(0, TUBE.height / 2, 0));
      if (Math.abs(tip.x - origin.x - x) < 0.35) this.stream.show(tip, origin.y + CUP.wall + this.level, -0.2, new THREE.Color(REAGENTS.zinc.color), 1, this.time);
    }

    this.bath.visible = metal;
    this.flame.visible = metal;
    this.flame.scale.set(0.5, 0.42 + 0.05 * Math.sin(this.time * 31), 0.5);
    if (metal) {
      this.beaker.disturb(0.35);
      this.beaker.update(dt, 0.78, 0);
    }
    this.boil.show(new THREE.Vector3(origin.x + BATH.x, origin.y + BATH.y + 0.06, Z), 0.33, 0.42, this.time, metal ? 0.5 : 0);

    const shown = (run.thermometer + 5) / 110;
    this.column.scale.y = clamp(shown, 0.03, 1) * (ROD - 0.25);
    this.showSigns(run, metal);
  }

  private fillCup(run: HeatRun, dt: number): void {
    const height = (run.liquid / 100) * FULL;
    const next = this.level < 0 ? height : this.level + (height - this.level) * (1 - Math.exp(-dt * 9));
    if (Math.abs(next - this.level) > 1e-4) {
      this.level = next;
      this.liquid.geometry.dispose();
      const h = Math.max(0.01, next);
      this.liquid.geometry = new THREE.CylinderGeometry(inner(CUP.wall + h) - 0.004, inner(CUP.wall) - 0.004, h, 56).translate(0, h / 2, 0);
    }
    this.liquid.visible = this.level > 0.015;

    const salt = run.amount('amonio') + run.amount('sal') + run.amount('calcio');
    if (run.mixed) this.dissolved = run.mode === 'avanzado' ? Math.max(this.dissolved, run.stir) : Math.min(1, this.dissolved + (run.active ? 0 : dt / DISSOLVE_S));
    const left = salt * (1 - this.dissolved);
    this.powder.visible = left > 0.2;
    this.powder.scale.y = Math.max(0.01, left * 0.018);
    // Al terminar, el zinc se separa del agua en su luna de reloj.
    const zinc = this.isMetal(run) ? run.amount('zinc') : 0;
    const inCup = run.ready ? 0 : zinc * run.poured;
    this.pellets.visible = inCup > 0.2;
    this.pellets.scale.y = Math.max(0.01, inCup * 0.011);
    const waiting = zinc * (1 - run.poured);
    this.inTube.visible = waiting > 0.2;
    this.inTube.scale.y = Math.max(0.01, waiting * 0.02);
    this.heap.scale.y = 0.5 + zinc * 0.03;
  }

  /** Temperaturas medidas, a la vista sobre la mesa. */
  private showSigns(run: HeatRun, metal: boolean): void {
    const show = (name: string, value: number | null, x: number, width: number, visible = true) => {
      const text = visible ? `${name} ${value === null ? '-\u00a0-\u00a0°C' : `${value.toFixed(1).replace('.', ',')}\u00a0°C`}|${x}` : '';
      const old = this.signs.get(name);
      if (old?.text === text || (!old && !text)) return;
      old?.plate.geometry.dispose();
      old?.plate.material.dispose();
      old?.plate.removeFromParent();
      this.signs.delete(name);
      if (!text) return;
      const plate = buildPlate(text.split('|')[0], width, 0.42);
      plate.position.set(x, 2.02, -0.3);
      this.bench.add(plate);
      this.signs.set(name, { text, plate });
    };
    if (metal) {
      show('Zinc', run.hotT, -0.3, 0.82);
      show('Antes', run.startT, 0.57, 0.82);
      show('Después', run.finalT, 1.44, 0.82);
    } else {
      show('Zinc', null, 0, 0, false);
      show('Antes', run.startT, -1.3, 1.1);
      show('Después', run.finalT, 1.3, 1.1);
    }
  }
}
