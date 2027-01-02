import * as THREE from 'three';
import { Bubbles, buildWatchGlass, COLUMN, grains, type Pose, PLATE, type Product, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { flameName, flameRack, type FlameRun, type FlameToolId, METALS, type PlaceId } from './flame';
import { Beaker, Bottle, mesh, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';

const BURNER = { x: 1.25, size: 0.94 };
/** Altura del borde inferior del vidrio azul. */
const PANE_Y = 0.72;
/** Boca del mechero. */
const MOUTH = BURNER.size;
const HEAT = MOUTH + 0.34;
const CUP_X = 0.24;
const DISHES = { 2: [-1.5, -0.72], 3: [-1.66, -1.06, -0.46] } as Record<number, number[]>;
/** Altura del bloque de cada muestra. */
const STEP = 0.26;
const RESTS = [-1.2, -0.1];
const SIGNS = { flame: 0.42, loop: -0.74 };
const BLUE = new THREE.Color(0x2f6dff);
const YELLOW = new THREE.Color(0xffa51e);
const CLEAR_ACID = new THREE.Color(0xdfe6c8);

/** Llama de mechero: un cono exterior que toma color y uno interior azul. El origen está en la boca. */
class Flame {
  readonly object = new THREE.Group();
  private readonly outer: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly middle: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly inner: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly color = BLUE.clone();

  constructor() {
    const cone = (r: number, h: number, opacity: number) => {
      const m = mesh(new THREE.LatheGeometry(v2([[r * 0.62, 0], [r * 0.95, h * 0.14], [r, h * 0.26], [r * 0.82, h * 0.5], [r * 0.45, h * 0.78], [r * 0.16, h * 0.94], [0, h]]), 32),
        new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 8);
      this.object.add(m);
      return m as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    };
    this.outer = cone(0.17, 0.82, 0.62);
    this.middle = cone(0.11, 0.56, 0.6);
    this.inner = cone(0.07, 0.3, 0.85);
    this.inner.material.color.set(0x8fd8ff);
  }

  show(run: FlameRun, time: number, dt: number): void {
    this.object.visible = run.lit;
    const { tint } = run;
    const goal = tint !== null ? new THREE.Color(tint) : run.air ? BLUE : YELLOW;
    this.color.lerp(goal, 1 - Math.exp(-dt * 7));
    this.outer.material.color.copy(this.color);
    this.middle.material.color.copy(this.color).lerp(new THREE.Color(0xffffff), run.air ? 0.1 : 0.35);
    this.inner.visible = run.air;
    // Con la luz de un metal la llama se ve más llena; a través del vidrio, más oscura.
    const strong = tint !== null || !run.air ? 0.85 : 0.55;
    this.outer.material.opacity += (strong * (run.glass && tint === null ? 0.5 : 1) - this.outer.material.opacity) * (1 - Math.exp(-dt * 7));
    const sway = run.air ? 0.02 : 0.1;
    this.object.scale.set(1 + Math.sin(time * 13) * sway * 0.6, (run.air ? 1 : 1.08) + Math.sin(time * 9) * sway, 1);
    this.object.rotation.z = run.air ? 0 : Math.sin(time * 5) * 0.05;
  }
  get tone(): THREE.Color { return this.color; }
}

/** Asa: un alambre con un aro en la punta y su mango. El origen está en el aro. */
function buildLoop(): { object: THREE.Group; grain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> } {
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.5, roughness: 0.35, emissive: 0xff5a14, emissiveIntensity: 0 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 10, 32), metal);
  const wire = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 8), metal);
  wire.position.y = 0.26;
  const handle = mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.46, 20), new THREE.MeshStandardMaterial({ color: 0x1d5fa8, roughness: 0.5 }));
  handle.position.y = 0.69;
  const grain = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  return { object: new THREE.Group().add(ring, wire, handle, grain), grain, ring };
}

/** Cápsula sujeta con una pinza; el hollín la cubre por abajo. */
function buildBowl(mark: string): { object: THREE.Group; soot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> } {
  const { object } = buildEquipment('capsula', 0.86);
  // Mismo perfil por fuera, apenas más grande.
  const soot = new THREE.Mesh(
    new THREE.LatheGeometry(v2([[0, 0], [0.2, 0], [0.245, 0.02], [0.41, 0.14], [0.53, 0.32], [0.572, 0.44]]), 48),
    new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 1, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  const bowl = object.children[0].clone(false);
  const tilt = new THREE.Group().add(soot);
  tilt.rotation.x = 0.42;
  tilt.position.y = 0.075;
  tilt.scale.setScalar(1.02);
  bowl.add(tilt);
  const label = buildPlate(mark, 0.18, 0.18, 100);
  label.position.set(0, 0.06, 0.5);
  return { object: new THREE.Group().add(object, bowl, label), soot };
}

/** Vidrio azul de cobalto en su soporte. Las patas solo se ven sobre la mesa. */
function buildGlass(): { object: THREE.Group; legs: THREE.Group } {
  const pane = mesh(new THREE.BoxGeometry(0.86, 0.98, 0.03), new THREE.MeshStandardMaterial({ color: 0x1b2fd0, transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false }), 9);
  pane.position.y = 0.55;
  const dark = new THREE.MeshStandardMaterial({ color: 0x2c2f38, roughness: 0.6 });
  const foot = mesh(new THREE.BoxGeometry(0.94, 0.08, 0.22), dark);
  foot.position.y = 0.04;
  const legs = new THREE.Group();
  for (const side of [-1, 1]) {
    const leg = mesh(new THREE.CylinderGeometry(0.025, 0.025, PANE_Y / 0.9, 14), dark);
    leg.position.set(side * 0.42, -PANE_Y / 1.8, 0);
    legs.add(leg);
  }
  return { object: new THREE.Group().add(pane, foot, legs), legs };
}

function buildMatch(): { object: THREE.Group; flame: THREE.Mesh } {
  const stick = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.84, 8), new THREE.MeshStandardMaterial({ color: 0xd9b27a, roughness: 0.8 }));
  stick.position.y = 0.42;
  const head = mesh(new THREE.SphereGeometry(0.036, 14, 12), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.7 }));
  const flame = mesh(new THREE.ConeGeometry(0.06, 0.24, 20).translate(0, 0.1, 0), new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 9);
  return { object: new THREE.Group().add(stick, head, flame), flame };
}

type Slots = { id: string; name: string; column: number }[];
const slotsOf = (run: FlameRun): Slots => run.slots.map((s, i, all) => ({ ...s, column: i - (all.length - 1) / 2 }));

/** Ensayo a la llama: muestras, asa, vaso con HCl y mechero. */
export class FlameLab extends WorkBench<FlameRun> {
  private readonly flame = new Flame();
  private readonly glow = new THREE.PointLight(0xffffff, 0, 3.2);
  private readonly collar: THREE.Mesh;
  private readonly heaps: Solid[] = [];
  private readonly bowls: ReturnType<typeof buildBowl>[][] = [];
  private readonly loop = buildLoop();
  private readonly match = buildMatch();
  private readonly bubbles = new Bubbles();
  private readonly pane: Tool | null = null;
  private readonly glass = buildGlass();
  private readonly lugares: Slots;
  private current: FlameRun | null = null;
  private heat = 0;

  constructor(renderer: THREE.WebGLRenderer, practice: () => FlameRun) {
    const run = practice();
    const lugares = slotsOf(run);
    super(renderer, practice, lugares);
    this.lugares = lugares;
    this.current = run;
    const { object: burner } = buildEquipment('mechero', BURNER.size);
    burner.position.set(BURNER.x, BURNER.size / 2, Z);
    this.flame.object.position.set(BURNER.x, MOUTH - 0.02, Z);
    this.glow.position.set(BURNER.x - 0.2, HEAT, Z + 0.5);
    this.bench.add(burner, this.flame.object, this.glow, this.bubbles.mesh);

    // Aro con la entrada de aire: gira y deja ver el agujero.
    this.collar = mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.19, 40), new THREE.MeshStandardMaterial({ color: 0xe3a43c, metalness: 0.3, roughness: 0.4 }));
    const hole = mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshBasicMaterial({ color: 0x0b0b0d }), 4);
    hole.position.z = 0.118;
    this.collar.add(hole);
    this.addTool({ id: 'aire', object: new THREE.Group().add(this.collar), tap: true });

    for (const id of flameRack(run.item)) {
      const name = flameName(id);
      if (id === 'fosforo') this.addTool({ id, object: this.match.object, middle: 0.4, base: 0.05, heldScale: 1 }, name);
      else if (id === 'asa') this.addTool({ id, object: this.loop.object, middle: 0.45, base: 0.07, heldScale: 1 }, name);
      else if (id === 'vidrio') this.pane = this.addTool({ id, object: this.glass.object, middle: 0.55, scale: 0.82, heldScale: 0.9, placed: 'monta' }, name);
      else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else if (id === 'c0' || id === 'c1') {
        const pair = [buildBowl(id === 'c0' ? '1' : '2'), buildBowl(id === 'c0' ? '1' : '2')];
        this.bowls.push(pair);
        this.addTool({ id, object: pair[0].object, base: 0.28, heldScale: 1 }, name);
        this.addProduct({ id: String(this.bowls.length - 1), object: pair[1].object, bench: new THREE.Vector3(RESTS[this.bowls.length - 1], 0.28, Z), base: 0.28, middle: 0, scale: 1, storedScale: 0.9 });
      } else this.addEquipment(id, id as 'bagueta', name);
    }
    if (run.item === 'aire') return;

    const cup = new Beaker();
    cup.group.scale.setScalar(0.5);
    cup.group.position.set(CUP_X, 0, Z);
    for (const part of cup.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;
    const acid = mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.26, 40), new THREE.MeshStandardMaterial({ color: CLEAR_ACID, transparent: true, opacity: 0.5, roughness: 0.12, depthWrite: false }), 3);
    acid.position.set(CUP_X, 0.16, Z);
    const label = buildPlate('HCl', 0.42, 0.2, 110);
    label.position.set(CUP_X, 0.2, Z + 0.33);
    this.bench.add(cup.group, acid, label);
    const texture = grains();
    run.metals.forEach((_, i) => {
      const { object, heap } = buildWatchGlass(texture);
      const small = run.metals.length > 2 ? 0.76 : 0.92;
      object.scale.set(small, small * 1.5, small);
      object.position.y = STEP;
      // Sobre un bloque, para que la etiqueta no tape la sal.
      const step = mesh(new THREE.BoxGeometry(small * 0.6, STEP, 0.5), new THREE.MeshStandardMaterial({ color: 0x3c4352, roughness: 0.7 }));
      step.position.y = STEP / 2;
      step.castShadow = true;
      this.heaps.push(heap);
      const name = buildPlate(run.mode === 'basico' ? run.sampleName(i) : 'ABC'[i], run.mode === 'basico' ? 0.6 : 0.3, 0.24, 96);
      name.position.set(0, STEP / 2, 0.27);
      this.addProduct({ id: String(i), object: new THREE.Group().add(step, object, name), bench: new THREE.Vector3(DISHES[run.metals.length][i], 0, Z), base: 0, middle: 0.25, scale: 1, storedScale: 0.95 });
    });
  }

  private x(place: PlaceId): number { return place === 'llama' ? BURNER.x : place === 'hcl' ? CUP_X : DISHES[this.practice().metals.length]?.[place] ?? 0; }

  protected home(tool: Tool, run: FlameRun): number | 'mesa' | null {
    const id = tool.id as FlameToolId;
    if (id === 'aire' || (id === 'vidrio' && run.glass)) return 'mesa';
    if ((id === 'c0' || id === 'c1') && run.soot[id === 'c0' ? 0 : 1] !== null) return null;
    return flameRack(run.item).indexOf(id);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    return tool.id === 'vidrio' ? new THREE.Vector3(BURNER.x - 0.1, PANE_Y, Z + 0.36) : new THREE.Vector3(BURNER.x, BURNER.size * 0.265, Z);
  }
  protected targetX(tool: string | null): number {
    if (tool === 'llama' || tool === 'hcl') return this.x(tool);
    if (tool !== null && /^[012]$/.test(tool)) return this.x(Number(tool) as 0);
    return tool === 'asa' ? this.x(this.practice().place) : BURNER.x;
  }

  override update(dt: number): void {
    const run = this.practice();
    if (run !== this.current) this.renew(run);
    if (this.pane) this.pane.tap = run.glass;
    this.glass.legs.visible = run.glass;
    const at = this.handAt;
    if (at && !run.active && run.item !== 'aire') {
      const places: PlaceId[] = [...run.metals.map((_, i) => i as 0), 'hcl', 'llama'];
      const near = places.reduce((best, p) => (Math.abs(this.x(p) - at.x) < Math.abs(this.x(best) - at.x) ? p : best));
      if (near !== run.place) { run.place = near; this.retarget(); }
    }
    // Camino a la llama se pasa sobre el HCl: ahí hay que detenerse un poco más.
    this.dwell = run.place === 'hcl' ? 0.55 : 0.3;
    this.reach = run.item === 'aire' ? 0.6 : run.place === 'llama' ? 0.5 : 0.3;
    super.update(dt);
  }

  /** Otra práctica: cambian los metales de las incógnitas y sus lugares. */
  private renew(run: FlameRun): void {
    this.current = run;
    slotsOf(run).forEach((slot, i) => {
      if (slot.id === this.lugares[i].id) return;
      Object.assign(this.lugares[i], slot);
      const old = this.slotPlates[i];
      const plate = buildPlate(slot.name, PLATE.width, 0.32, 74);
      plate.position.copy(old.position);
      plate.position.x = slot.column * COLUMN;
      old.geometry.dispose();
      old.material.dispose();
      old.removeFromParent();
      this.store.add(plate);
      this.slotPlates[i] = plate;
    });
  }

  protected pose(tool: Tool, run: FlameRun, active: boolean): Pose | null {
    if (tool.id === 'vidrio' && run.glass) return { at: this.benchHome(tool).add(this.bench.position), tilt: 0, scale: 0.9 };
    if (!active) return null;
    switch (tool.id as FlameToolId) {
      case 'fosforo': return this.on(BURNER.x - 0.1, MOUTH + 0.06, 0.9);
      case 'c0': case 'c1': return this.on(BURNER.x, HEAT + 0.36, 0, 0.9);
      case 'asa':
        if (run.at === 'llama') return this.on(BURNER.x - 0.02, HEAT, 1.05, 1, Z + 0.02);
        if (run.at === 'hcl') return this.on(CUP_X + Math.sin(this.time * 12) * 0.05, 0.16, -0.1);
        return this.on(this.x(run.at) + 0.04, STEP + 0.24, -0.35, 1, Z + 0.06);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null {
    const run = this.practice();
    if (!run.ready) return null;
    const i = Number(product.id);
    return run.item !== 'aire' ? run.kind(i) : run.bowlOf('amarilla') === i ? 'amarilla' : 'azul';
  }

  protected updateBench(run: FlameRun, dt: number): void {
    this.flame.show(run, this.time, dt);
    this.glow.intensity = run.lit ? (run.tint !== null || !run.air ? 2.6 : 1) : 0;
    this.glow.color.copy(this.flame.tone);
    this.collar.rotation.y += ((run.air ? 0 : Math.PI * 0.75) - this.collar.rotation.y) * (1 - Math.exp(-dt * 8));
    const held = this.handAt !== null;
    this.match.flame.visible = run.active === 'fosforo' || (held && this.holdingMatch);
    this.match.flame.rotation.z = -this.match.object.rotation.z;

    this.bowls.forEach((pair, i) => {
      const done = run.soot[i];
      const tool = this.tool(`c${i}`);
      const product = this.products[i];
      product.object.visible = done !== null;
      if (done === null) product.object.position.copy(tool.object.position);
      const dark = done ?? (run.active === `c${i}` && !run.air ? run.progress : 0);
      for (const { soot } of pair) soot.material.opacity = dark * 0.94;
    });
    if (run.lit) this.sign('Llama', run.air ? 'azul' : 'amarilla', SIGNS.flame, 1.05); else this.sign('Llama', 'apagada', SIGNS.flame, 1.05);
    if (run.item === 'aire') return;

    this.heaps.forEach((heap, i) => heap.material.color.set(run.metals[i].includes('cu') ? 0x3fb8a0 : 0xf4f5f7));
    const { grain, ring } = this.loop;
    grain.visible = run.load !== null;
    if (run.load !== null) {
      grain.material.color.set(run.metals[run.load].includes('cu') ? 0x3fb8a0 : 0xf4f5f7);
      grain.scale.setScalar(run.active === 'asa' && run.at === 'llama' ? 1 - run.progress * 0.8 : 1);
    }
    const hot = run.active === 'asa' && run.at === 'llama';
    this.heat += ((hot ? 1 : 0) - this.heat) * (1 - Math.exp(-dt * (hot ? 4 : 1.5)));
    ring.material.emissiveIntensity = this.heat * 1.2;
    this.bubbles.show(new THREE.Vector3(CUP_X, 0.06, Z), 0.18, 0.2, this.time, run.active === 'asa' && run.at === 'hcl' ? 0.5 : 0);
    const state = run.load !== null ? `con\u00a0${run.mode === 'basico' ? METALS[run.metals[run.load][0]].salt : 'ABC'[run.load]}` : run.residue.length ? 'con\u00a0restos' : 'limpia';
    this.sign('Asa', state, SIGNS.loop, 1.05);
  }

  private holdingMatch = false;
  override grab(x: number, y: number, roll: number | null): string | null {
    const id = super.grab(x, y, roll);
    this.holdingMatch = id === 'fosforo';
    return id;
  }
}
