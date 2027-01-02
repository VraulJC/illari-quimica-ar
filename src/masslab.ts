import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, buildTube, grains, type Pose, type Product, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { Balance, PAN } from './densitylab';
import { Bottle, FONT, glassShell, mesh, v2 } from './glassware';
import { buildPaper } from './hydrolysislab';
import { bottlePlate, bottleRack, type BottleRun, type BottleToolId, FATES, type Line, SOLID, WATER_ML, WOOL_RACK, woolName, type WoolRun, type WoolToolId } from './mass';
import { type Liquid, liquid } from './solutionlab';

const BAL_X = -0.95;
const BOOK_X = 0.98;
/** La botella se corre un poco para dejar sitio a la tapa. */
const STAND_X = BAL_X - 0.12;
const LID_X = BAL_X + 0.42;
const text = (n: number) => `${n.toFixed(2).replace('.', ',')}\u00a0g`;
const slots = FATES.map(({ id, name }, i) => ({ id, name, column: i - 1 }));
const WHITE = new THREE.Color(0xffffff);

/** Cuaderno de pie, con las masas anotadas. */
export class Notebook {
  readonly object = new THREE.Group();
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;
  private key = '';

  constructor() {
    this.canvas.width = 640;
    this.canvas.height = 560;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    const cover = mesh(new THREE.BoxGeometry(1.52, 1.34, 0.06), new THREE.MeshStandardMaterial({ color: 0x1b2f6e, roughness: 0.7 }));
    cover.castShadow = true;
    const page = mesh(new THREE.PlaneGeometry(1.44, 1.26), new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }));
    page.position.z = 0.032;
    const lean = new THREE.Group().add(cover, page);
    lean.position.y = 0.67;
    lean.rotation.x = -0.1;
    this.object.add(lean);
  }

  show(lines: Line[], lit: number): void {
    const key = JSON.stringify(lines) + Math.round(lit * 8);
    if (key === this.key) return;
    this.key = key;
    const ctx = this.canvas.getContext('2d')!;
    ctx.fillStyle = '#fffdf4';
    ctx.fillRect(0, 0, 640, 560);
    const row = lines.length > 2 ? 132 : 176;
    lines.forEach(({ name, mass }, i) => {
      const y = 24 + row * (i + 0.5);
      ctx.fillStyle = '#b8c9d6';
      ctx.fillRect(30, y + row * 0.4, 580, 4);
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1b2f6e';
      ctx.font = `700 58px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(name, 30, y, 262);
      ctx.fillStyle = mass === null ? '#95b3b8' : '#08090c';
      ctx.font = `700 74px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(mass === null ? '– –' : text(mass), 610, y, 290);
    });
    ctx.fillStyle = lit ? `rgb(${149 + 78 * lit}, ${179 - 15 * lit}, ${184 - 124 * lit})` : '#95b3b8';
    ctx.beginPath();
    ctx.roundRect(30, 436, 580, 100, 22);
    ctx.fill();
    ctx.fillStyle = '#08090c';
    ctx.font = `700 62px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Anotar', 320, 489);
    this.map.needsUpdate = true;
  }
}

// ---------- La botella ----------

const JAR = { radius: 0.36, neck: 0.17, shoulder: 0.82, height: 1.14 };
const TUBE = { radius: 0.1, height: 0.72 };

function buildLid(): THREE.Group {
  const lid = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.17, 40), new THREE.MeshStandardMaterial({ color: 0x1d5fa8, roughness: 0.45 }), 6);
  lid.castShadow = true;
  return new THREE.Group().add(lid);
}

/** Botella con el tubo adentro. El origen está en su base. */
class Jar {
  readonly object = new THREE.Group();
  private readonly fill: Liquid = liquid(WATERY, 0.5);
  private readonly heap: Solid;
  private readonly tube = buildTube(TUBE.radius, TUBE.height);
  private readonly lid = buildLid();
  private lean = 0;

  constructor(texture: THREE.Texture) {
    const { radius: r, neck, shoulder, height } = JAR;
    const wall = [[0, 0], [r * 0.9, 0], [r, 0.05], [r, shoulder - 0.12], [r * 0.9, shoulder], [neck + 0.02, shoulder + 0.14], [neck, shoulder + 0.2], [neck, height - 0.03], [neck + 0.03, height], [neck - 0.03, height]];
    this.fill.geometry = new THREE.CylinderGeometry(r - 0.025, r - 0.035, 1, 44).translate(0, 0.5, 0);
    this.fill.position.y = 0.025;
    this.heap = buildSolid(texture, [[0.27, 0], [0.24, 0.05], [0.13, 0.13], [0, 0.17]]);
    this.heap.position.y = 0.03;
    this.lid.position.y = height;
    this.object.add(this.heap, this.tube.object, this.fill, ...glassShell(new THREE.LatheGeometry(v2(wall), 56)), this.lid);
  }

  show(run: BottleRun, dt: number): void {
    const sugar = run.item === 'azucar';
    const poured = run.mixed || run.tilt > 0.55;
    const level = sugar ? (run.water / WATER_ML) * 0.36 : poured ? 0.15 : 0;
    this.fill.visible = level > 0.01;
    this.fill.scale.y = Math.max(0.01, level);
    const left = sugar ? (poured ? 1 - run.extent : 0) : (run.solid / SOLID.most) * (run.mixed ? 1 - run.extent * Math.min(1, 1 / Math.max(run.solid, 0.01)) : 1);
    this.heap.visible = left > 0.02;
    this.heap.scale.setScalar(Math.cbrt(Math.max(left, 0.001)) * 0.98);
    this.tube.object.visible = run.tube;
    // Con la mezcla el tubo cae y queda recostado.
    this.lean += ((poured ? 0.42 : 0.16) - this.lean) * (1 - Math.exp(-dt * 6));
    this.tube.object.rotation.z = -this.lean;
    this.tube.object.position.set(-0.1 - this.lean * 0.25, 0.04, 0.02);
    dressTube(this.tube.fill, sugar, poured ? 0 : 1);
    this.lid.visible = run.cap === 'puesta';
  }
}

/** Contenido del tubo: azúcar o ácido. */
function dressTube(fill: ReturnType<typeof buildTube>['fill'], sugar: boolean, amount: number): void {
  fill.visible = amount > 0;
  fill.scale.y = 0.46;
  fill.material.color.set(sugar ? 0xffffff : 0xdfe6a8);
  fill.material.opacity = sugar ? 1 : 0.7;
}

/** Una botella que se pesa antes y después de mezclar. */
export class BottleLab extends WorkBench<BottleRun> {
  private readonly balance = new Balance();
  private readonly book = new Notebook();
  private readonly jars: [Jar, Jar];
  private readonly bubbles = new Bubbles();
  private readonly fumes = new Bubbles();
  private readonly lid: Tool | null = null;

  constructor(renderer: THREE.WebGLRenderer, practice: () => BottleRun) {
    super(renderer, practice, slots);
    const { item } = practice();
    const texture = grains();
    this.jars = [new Jar(texture), new Jar(texture)];
    this.balance.object.position.set(BAL_X, 0, Z);
    this.balance.object.scale.set(1.2, 1, 1);
    this.bench.add(this.balance.object, this.bubbles.mesh, this.fumes.mesh);
    for (const id of bottleRack(item)) {
      const name = bottlePlate(item, id);
      if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else if (id === 'caco3') this.addBottle(id, new Bottle({ label: 'CaCO₃', color: new THREE.Color(0xf4f5f7), opacity: 1, plastic: false }), name);
      else if (id === 'papel') this.addTool({ id, object: buildPaper(), base: 0.36, heldScale: 1 }, name);
      else if (id === 'tapa') this.lid = this.addTool({ id, object: buildLid(), base: 0.14, scale: 1.5, heldScale: 1.2, placed: 'monta' }, name);
      else if (id === 'tubo') {
        const tube = buildTube(TUBE.radius * 1.25, TUBE.height * 1.15);
        dressTube(tube.fill, item === 'azucar', 1);
        this.addTool({ id, object: new THREE.Group().add(tube.object), middle: 0.4, heldScale: 1, placed: 'monta' }, name);
      } else this.addEquipment(id, id as 'bagueta' | 'embudo', name);
    }
    this.addTool({ id: 'botella', object: new THREE.Group().add(this.jars[0].object), middle: 0.5, heldScale: 1 });
    this.addTool({ id: 'cuaderno', object: this.book.object, middle: 0.6, tap: true });
    this.addProduct({ id: 'botella', object: new THREE.Group().add(this.jars[1].object), bench: new THREE.Vector3(STAND_X, PAN, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.62 });
  }

  protected home(tool: Tool, run: BottleRun): number | 'mesa' | null {
    const id = tool.id as BottleToolId;
    if (id === 'cuaderno') return 'mesa';
    if (id === 'botella') return run.ready ? null : 'mesa';
    if (id === 'tubo' && run.tube) return null;
    // Con la botella en la mano o guardada, la tapa puesta se dibuja con ella.
    if (id === 'tapa' && run.cap !== 'estante') return run.cap === 'puesta' && (run.ready || run.active === 'botella') ? null : 'mesa';
    return bottleRack(run.item).indexOf(id);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    if (tool.id === 'cuaderno') return new THREE.Vector3(BOOK_X, 0, Z - 0.1);
    if (tool.id === 'tapa') return this.practice().cap === 'puesta' ? new THREE.Vector3(STAND_X, PAN + JAR.height, Z) : new THREE.Vector3(LID_X, PAN + 0.085, Z + 0.1);
    return new THREE.Vector3(STAND_X, PAN, Z);
  }
  protected targetX(tool: string | null): number { return tool === 'cuaderno' ? BOOK_X : STAND_X; }

  protected pose(tool: Tool, run: BottleRun, active: boolean): Pose | null {
    if (tool.id === 'tapa' && run.cap !== 'estante') return { at: this.benchHome(tool).add(this.bench.position), tilt: 0, scale: 1 };
    if (!active) return null;
    if (tool.id === 'botella') {
      // Sube, se inclina y vuelve a quedar de pie.
      const k = Math.sin(Math.min(1, run.tilt) * Math.PI);
      return this.on(STAND_X - 0.35 * k, PAN + 0.3, -1.25 * k + Math.sin(this.time * 14) * 0.05);
    }
    return this.on(STAND_X + 0.46, PAN + JAR.height + 0.36, 1.78, 0.7);
  }

  protected override carried(): string | null { return this.practice().ready ? this.practice().fate : null; }

  override update(dt: number): void {
    // La tapa puesta se quita con un toque; en el estante, se lleva con la mano.
    if (this.lid) this.lid.tap = this.practice().cap !== 'estante';
    super.update(dt);
  }

  protected updateBench(run: BottleRun, dt: number): void {
    for (const jar of this.jars) jar.show(run, dt);
    (this.products[0] as Product).object.visible = run.ready;
    // Su nombre no queda en el estante si ya no está ahí.
    if (this.lid?.plate) this.lid.plate.visible = run.cap === 'estante';
    this.balance.show(run.scale);
    const pulse = run.reveal === 'cuaderno' ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 5)) : 0;
    this.book.show(run.lines, pulse);
    const { active } = run;
    if (active === 'agua' || active === 'caco3') {
      const mouth = this.mouth(active, STAND_X);
      if (mouth) this.stream.show(mouth, this.bench.position.y + PAN + 0.05, -0.05, active === 'agua' ? WATERY : WHITE, active === 'agua' ? 0.5 : 1, this.time);
    }
    const fizz = run.mixed && !active && run.item !== 'azucar' && !run.ready ? 1 - run.extent : 0;
    this.bubbles.show(new THREE.Vector3(STAND_X, PAN + 0.06, Z), 0.3, 0.16, this.time, Math.min(1, fizz * 1.6));
    // El gas no se ve: las motas solo señalan que sale.
    const leaving = run.cap !== 'puesta' && run.item !== 'azucar' && run.busy && !active ? 0.5 : 0;
    this.fumes.show(new THREE.Vector3(STAND_X, PAN + JAR.height, Z), 0.12, 0.3, this.time, leaving);
    this.sign('Balanza', text(run.scale), STAND_X, 1.1);
    const gas = run.item !== 'azucar' && run.mixed;
    this.sign('CO₂', !gas ? undefined : run.cap === 'puesta' ? 'adentro' : run.busy ? 'saliendo' : 'en\u00a0el\u00a0aire', BOOK_X, 1.1);
  }
}

// ---------- La lana de acero ----------

const TRAY = { radius: 0.52, height: 0.1 };
const STEEL = new THREE.Color(0x9aa1aa);
const BURNT = new THREE.Color(0x23262f);
const EMBER = new THREE.Color(0xff6a14);

/** Hilos enredados; se abren al separarlos y se oscurecen al arder. */
class Wool {
  readonly object = new THREE.Group();
  private readonly strands: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];

  constructor() {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 34; i++) {
      const points = Array.from({ length: 9 }, () => {
        const a = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * 0.3;
        return new THREE.Vector3(Math.cos(a) * r, 0.02 + random() * 0.3 * (1 - r), Math.sin(a) * r);
      });
      const shape = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 90, 0.0065, 4, true);
      const strand = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.4, roughness: 0.45, emissive: EMBER, emissiveIntensity: 0 }));
      strand.castShadow = true;
      this.strands.push(strand);
      this.object.add(strand);
    }
  }

  show(run: WoolRun | null, time: number): void {
    const fluff = run?.fluff ?? 0;
    this.object.scale.set(0.85 + fluff * 0.55, 0.8 + fluff * 0.65, 0.85 + fluff * 0.55);
    this.strands.forEach(({ material }, i) => {
      // El fuego avanza de un hilo a otro.
      const at = i / this.strands.length;
      const front = run?.burning ? Math.max(0, 1 - Math.abs(run.burned * 1.1 - at) * 4) : 0;
      const done = run?.lit ? THREE.MathUtils.clamp((run.burned * 1.1 - at) * 6, 0, 1) : 0;
      material.color.lerpColors(STEEL, BURNT, done);
      material.emissiveIntensity = front * (1.6 + Math.sin(time * 18 + i) * 0.5) + done * (run?.heat ?? 0) * 0.25;
    });
  }
}

function buildTray(): THREE.Mesh {
  const { radius: r, height: h } = TRAY;
  const tray = mesh(new THREE.LatheGeometry(v2([[0, 0], [r * 0.8, 0], [r, h], [r + 0.02, h], [r * 0.8, 0.02], [0, 0.02]]), 48), new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.4, side: THREE.DoubleSide }));
  tray.castShadow = true;
  return tray;
}

/** Pinza metálica; la punta es el origen. */
function buildTweezers(): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 0.6, roughness: 0.35 });
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.86, 10), metal);
    arm.position.set(side * 0.05, 0.43, 0);
    arm.rotation.z = side * 0.06;
    group.add(arm);
  }
  const top = mesh(new THREE.SphereGeometry(0.07, 16, 12), metal);
  top.position.y = 0.86;
  top.scale.set(1.2, 0.7, 0.6);
  return group.add(top);
}

/** Fósforo largo con la cabeza en el origen. */
export function buildMatch(): { object: THREE.Group; flame: THREE.Group } {
  const stick = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.84, 8), new THREE.MeshStandardMaterial({ color: 0xd9b27a, roughness: 0.8 }));
  stick.position.y = 0.42;
  const head = mesh(new THREE.SphereGeometry(0.036, 14, 12), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.7 }));
  head.scale.y = 1.4;
  const flame = buildFlame(true);
  return { object: new THREE.Group().add(stick, head, flame), flame };
}

/** Lana de acero que arde sobre la balanza. */
export class WoolLab extends WorkBench<WoolRun> {
  private readonly balance = new Balance();
  private readonly book = new Notebook();
  private readonly raw = new Wool();
  private readonly pair = [new Wool(), new Wool()];
  private readonly match = buildMatch();
  private readonly glow = new THREE.PointLight(0xff8a30, 0, 3);

  constructor(renderer: THREE.WebGLRenderer, practice: () => WoolRun) {
    super(renderer, practice, slots);
    this.balance.object.position.set(BAL_X, 0, Z);
    this.balance.object.scale.set(1.2, 1, 1);
    this.glow.position.set(BAL_X, PAN + 0.5, Z + 0.3);
    this.bench.add(this.balance.object, this.glow);
    for (const id of WOOL_RACK) {
      const name = woolName(id);
      if (id === 'lana') this.addTool({ id, object: new THREE.Group().add(this.raw.object), middle: 0.15, scale: 1.25, heldScale: 1.1, placed: 'monta' }, name);
      else if (id === 'pinza') this.addTool({ id, object: buildTweezers(), middle: 0.4, heldScale: 1 }, name);
      else if (id === 'fosforo') this.addTool({ id, object: this.match.object, middle: 0.4, base: 0.05, heldScale: 1 }, name);
      else if (id === 'tapa') this.addTool({ id, object: buildLid(), base: 0.14, scale: 1.5 }, name);
      else if (id === 'agua') this.addBottle(id, new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), name);
      else this.addEquipment(id, 'bagueta', name);
    }
    this.pair.forEach((wool, i) => {
      wool.object.position.y = 0.03;
      const dish = new THREE.Group().add(buildTray(), wool.object);
      if (i) this.addProduct({ id: 'plato', object: dish, bench: new THREE.Vector3(BAL_X, PAN, Z), base: 0, middle: 0.15, scale: 1, storedScale: 0.9 });
      else this.addTool({ id: 'plato', object: dish });
    });
    this.addTool({ id: 'cuaderno', object: this.book.object, middle: 0.6, tap: true });
  }

  protected home(tool: Tool, run: WoolRun): number | 'mesa' | null {
    const id = tool.id as WoolToolId;
    if (id === 'cuaderno') return 'mesa';
    if (id === 'plato') return run.ready ? null : 'mesa';
    return id === 'lana' && run.placed ? null : WOOL_RACK.indexOf(id);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 { return tool.id === 'cuaderno' ? new THREE.Vector3(BOOK_X, 0, Z - 0.1) : new THREE.Vector3(BAL_X, PAN, Z); }
  protected targetX(tool: string | null): number { return tool === 'cuaderno' ? BOOK_X : BAL_X; }

  protected pose(tool: Tool, _run: WoolRun, active: boolean): Pose | null {
    if (!active) return null;
    if (tool.id === 'pinza') return this.on(BAL_X + Math.sin(this.time * 7) * 0.2, PAN + 0.2 + Math.abs(Math.cos(this.time * 7)) * 0.12, -0.35, 1, Z + 0.25);
    return tool.id === 'fosforo' ? this.on(BAL_X + 0.26, PAN + 0.2, -0.75, 1, Z + 0.25) : null;
  }

  protected override carried(): string | null { return this.practice().ready ? this.practice().fate : null; }

  protected updateBench(run: WoolRun): void {
    this.raw.show(null, this.time);
    for (const wool of this.pair) {
      wool.object.visible = run.placed;
      wool.show(run, this.time);
    }
    this.products[0].object.visible = run.ready;
    const match = this.match.object;
    // El fósforo se enciende al tomarlo del estante.
    const { flame } = this.match;
    flame.visible = match.scale.x > 0 && (run.active === 'fosforo' || this.handAt !== null && this.holdingMatch);
    flame.rotation.z = -match.rotation.z;
    flame.scale.setScalar(0.9 + Math.sin(this.time * 15) * 0.07);
    this.glow.intensity = run.burning ? 2.4 + Math.sin(this.time * 17) * 0.6 : 0;
    this.balance.show(run.scale);
    this.book.show(run.lines, 0);
    this.sign('Balanza', text(run.scale), BAL_X, 1.1);
    this.sign('Lana', !run.lit ? undefined : run.burning ? 'ardiendo' : run.heat > 0.1 ? 'caliente' : 'fría', BOOK_X, 1.1);
  }

  private holdingMatch = false;
  override grab(x: number, y: number, roll: number | null): string | null {
    const id = super.grab(x, y, roll);
    this.holdingMatch = id === 'fosforo';
    return id;
  }
}
