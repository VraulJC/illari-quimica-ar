import * as THREE from 'three';
import { Bubbles, buildRuler, buildStand, CLEAR, type Pose, type Product, type Tool, WATERY, WorkBench, Z } from './bench';
import { Beaker, Bottle, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { CAPACITY, MOLAR_PRODUCTS, MOLAR_RACK, molarPlate, type MolarRun, type MolarToolId } from './molar';

// Medidas sobre la mesa, desde su superficie.
const HEIGHT = 1.55;
const RADIUS = 0.2;
/** Donde empieza la escala, desde la llave. */
const SCALE_FROM = 0.28;
const SPAN = HEIGHT - SCALE_FROM;
const STAND_X = -0.95;
const BEAKER = { x: 0.8, scale: 0.95 };
const UPRIGHT = 0.1 + HEIGHT / 2;
const INVERTED = 0.3 + HEIGHT / 2;
const RULER = 1.25;

const metal = (color: number) => new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.4, side: THREE.DoubleSide });
type Tinted = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

function buildCork(): THREE.Mesh {
  const cork = mesh(new THREE.CylinderGeometry(RADIUS * 1.15, RADIUS * 0.85, 0.16, 32), new THREE.MeshStandardMaterial({ color: 0xb5834f, roughness: 0.85 }), 6);
  cork.castShadow = true;
  return cork;
}

/** Bureta con el origen en su centro; la boca queda hacia +y. */
class Burette {
  readonly group = new THREE.Group();
  private readonly liquid = this.fill(0x5fa8d8, 0.62);
  private readonly acid = this.fill(0xd8e04a, 0.6);
  private readonly cork = buildCork();
  private readonly strip: THREE.Mesh;

  constructor() {
    const b = -HEIGHT / 2;
    const r = RADIUS;
    const wall = new THREE.LatheGeometry(v2([[0.015, b], [0.026, b + 0.01], [0.034, b + 0.16], [r, b + SCALE_FROM], [r, -b - 0.01], [r + 0.022, -b], [r - 0.012, -b - 0.01]]), 48);
    const ticks = paint(128, 1024, (ctx) => {
      for (const [color, extra] of [['rgba(20,22,34,.8)', 6], ['#ffffff', 0]] as const) {
        ctx.fillStyle = color;
        for (let i = 0; i <= 50; i++) ctx.fillRect(8, 8 + i * 20 - extra / 2, (i % 5 ? 34 : 72) + extra, (i % 5 ? 5 : 9) + extra);
      }
    });
    const print = mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.003, SPAN, 24, 1, true, -0.8, 1.6), new THREE.MeshBasicMaterial({ map: ticks, transparent: true, depthWrite: false }), 6);
    print.position.y = b + SCALE_FROM + SPAN / 2;
    const tap = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d5fa8, roughness: 0.45 }), 6);
    tap.position.y = b + 0.13;
    this.strip = mesh(new THREE.BoxGeometry(0.09, 1, 0.014), metal(0xd4d8de), 4);
    this.cork.rotation.z = Math.PI;
    this.cork.position.y = -b + 0.03;
    this.group.add(this.liquid, this.acid, this.strip, ...glassShell(wall), print, tap, this.cork);
  }

  private fill(color: number, opacity: number): Tinted {
    return mesh(new THREE.CylinderGeometry(RADIUS - 0.014, RADIUS - 0.014, 1, 36), new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.15, depthWrite: false }), 3) as Tinted;
  }
  /** Ocupa de `from` a `to`, en partes de la escala desde la llave. */
  private span(m: THREE.Mesh, from: number, to: number): void {
    m.visible = to - from > 0.004;
    m.scale.y = Math.max(0.001, (to - from) * SPAN);
    m.position.y = -HEIGHT / 2 + SCALE_FROM + ((from + to) / 2) * SPAN;
  }

  show(run: MolarRun): void {
    const filled = run.filled / CAPACITY;
    const over = run.flip > 0.5;
    const top = over ? run.gasMl / CAPACITY : 0;
    const end = over ? 1 : filled;
    const acid = run.acid / CAPACITY;
    // El ácido es más denso: al invertir la bureta baja hasta la boca y se reparte.
    const sink = Math.min(1, run.gas * 3);
    const from = over ? THREE.MathUtils.lerp(top, 1 - acid, sink) : 0;
    this.acid.material.opacity = 0.55 * (1 - 0.8 * run.gas);
    this.span(this.acid, from, from + acid);
    this.span(this.liquid, top, end);
    const length = (run.ribbon / 4.5) * 0.42 * (1 - run.gas);
    this.strip.visible = length > 0.01;
    this.strip.scale.y = Math.max(0.01, length);
    this.strip.position.y = HEIGHT / 2 - 0.05 - length / 2;
    this.cork.visible = run.corked;
  }
}

/** Cinta metálica enrollada. */
function buildCoil(color: number): THREE.Group {
  const coil = new THREE.Group();
  for (const r of [0.34, 0.3, 0.26]) coil.add(mesh(new THREE.CylinderGeometry(r, r, 0.12, 48, 1, true), metal(color), 3));
  const tail = mesh(new THREE.BoxGeometry(0.3, 0.12, 0.012), metal(color), 3);
  tail.position.set(-0.18, 0, 0.34);
  coil.add(tail);
  for (const part of coil.children) part.castShadow = true;
  coil.rotation.x = 1.05;
  return new THREE.Group().add(coil);
}

function buildBarometer(): THREE.Group {
  const face = paint(512, 512, (ctx) => {
    ctx.fillStyle = '#fbfbf6';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    ctx.fillStyle = ctx.strokeStyle = '#14161c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 30; i++) {
      const a = -2.2 + (i / 30) * 4.4 - Math.PI / 2;
      ctx.lineWidth = i % 5 ? 5 : 10;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 225, Math.sin(a) * 225);
      ctx.lineTo(Math.cos(a) * (i % 5 ? 200 : 180), Math.sin(a) * (i % 5 ? 200 : 180));
      ctx.stroke();
    }
    ctx.font = `700 70px ${FONT}`;
    ctx.fillText('mmHg', 0, 105);
    ctx.strokeStyle = '#b3261e';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-30, 42);
    ctx.lineTo(95, -130);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
  });
  const rim = mesh(new THREE.TorusGeometry(0.4, 0.05, 16, 56), new THREE.MeshStandardMaterial({ color: 0xc99a4a, metalness: 1, roughness: 0.32 }), 3);
  const back = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.6 }), 2);
  back.position.z = -0.03;
  const dial = mesh(new THREE.CircleGeometry(0.39, 48), new THREE.MeshStandardMaterial({ map: face, roughness: 0.6 }), 3);
  dial.position.z = 0.035;
  rim.castShadow = true;
  return new THREE.Group().add(back, dial, rim);
}

/** Volumen molar: bureta con ácido, agua y magnesio, que luego se invierte en un vaso. */
export class MolarLab extends WorkBench<MolarRun> {
  private readonly burette = new Burette();
  private readonly collected = new Burette();
  private readonly beaker = new Beaker();
  private readonly bubbles = new Bubbles();

  constructor(renderer: THREE.WebGLRenderer, practice: () => MolarRun) {
    super(renderer, practice, MOLAR_PRODUCTS.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    this.addBottle('acido', new Bottle({ label: 'HCl 6\u00a0M', color: new THREE.Color(0xdfe6a8), opacity: 0.4, plastic: false }), molarPlate('acido'));
    this.addBottle('agua', new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), molarPlate('agua'));
    const magnesium = buildCoil(0xd4d8de);
    const cork = buildCork();
    cork.position.set(0.42, -0.14, 0.2);
    magnesium.add(cork);
    this.addTool({ id: 'magnesio', object: magnesium, base: 0.3 }, molarPlate('magnesio'));
    this.addTool({ id: 'cobre', object: buildCoil(0xc87640), base: 0.3 }, molarPlate('cobre'));
    this.addTool({ id: 'barometro', object: buildBarometer(), base: 0.46 }, molarPlate('barometro'));
    this.addTool({ id: 'regla', object: buildRuler(RULER, 45), base: 0.12, scale: 0.9 }, molarPlate('regla'));
    this.addTool({ id: 'bureta', object: this.burette.group, placed: 'monta', heldScale: 1 });

    this.collected.group.rotation.z = Math.PI;
    this.addProduct({ id: 'gas', object: new THREE.Group().add(this.collected.group), bench: new THREE.Vector3(BEAKER.x, INVERTED, Z), base: HEIGHT / 2 + 0.11, middle: 0.2, scale: 1, storedScale: 0.48 });
    // La graduación del vaso queda atrás, para que se vea la bureta.
    this.beaker.group.rotation.y = Math.PI;
    this.addProduct({ id: 'solucion', object: this.beaker.group, bench: new THREE.Vector3(BEAKER.x, 0, Z), base: 0, middle: 0.45, scale: BEAKER.scale, storedScale: 0.56 });

    const left = buildStand(-0.58, 1.75, 1.2, 0.23);
    left.position.set(STAND_X, 0, Z);
    const right = buildStand(-0.74, 1.85, 1.35, 0.23);
    right.position.set(BEAKER.x, 0, Z);
    right.rotation.y = Math.PI;
    this.bench.add(left, right);
    this.scene.add(this.bubbles.mesh);
  }

  protected home(tool: Tool, run: MolarRun): number | 'mesa' | null {
    if (tool.id === 'bureta') return run.ready ? null : 'mesa';
    return MOLAR_RACK.indexOf(tool.id as MolarToolId);
  }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(STAND_X, UPRIGHT, Z); }

  protected targetX(tool: string | null): number {
    return tool === 'regla' || tool === 'bureta' ? BEAKER.x : tool === 'barometro' ? -0.1 : STAND_X;
  }

  protected pose(tool: Tool, run: MolarRun, active: boolean): Pose | null {
    const id = tool.id as MolarToolId;
    if (id === 'bureta') return active || run.inverted ? this.on(BEAKER.x, INVERTED, Math.PI) : null;
    if (!active) return null;
    const mouth = UPRIGHT + HEIGHT / 2;
    switch (id) {
      case 'magnesio': return this.on(STAND_X + 0.3, mouth + 0.18, 0, 0.75, Z + 0.35);
      case 'barometro': return this.on(-0.1, 0.5, 0, 1, 0.75);
      case 'regla': return this.on(BEAKER.x - 0.42, INVERTED + 0.05, Math.PI / 2, 1.24, 0.95);
      default: return this.on(STAND_X + 0.4, mouth + 0.2, 1.78, 0.66);
    }
  }

  protected updateBench(run: MolarRun, dt: number): void {
    const origin = this.bench.position;
    this.burette.show(run);
    this.collected.show(run);
    this.products.find((p: Product) => p.id === 'gas')!.object.visible = run.ready;
    this.beaker.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    if (run.reacting) this.beaker.disturb(0.3);
    this.beaker.update(dt, 0.7, 0);

    const { active } = run;
    if (active === 'acido' || active === 'agua') {
      const mouth = this.mouth(active, STAND_X);
      const level = UPRIGHT - HEIGHT / 2 + SCALE_FROM + (run.filled / CAPACITY) * SPAN;
      if (mouth) this.stream.show(mouth, origin.y + level, -0.2, active === 'acido' ? new THREE.Color(0xdfe6a8) : WATERY, 0.45, this.time);
    }
    // De la cinta, junto a la boca, hasta donde empieza el gas.
    const low = INVERTED - HEIGHT / 2 + 0.1;
    const surface = INVERTED + HEIGHT / 2 - SCALE_FROM - (run.gasMl / CAPACITY) * SPAN;
    this.bubbles.show(new THREE.Vector3(origin.x + BEAKER.x, origin.y + low, Z), RADIUS * 0.7, Math.max(0.05, surface - low), this.time, run.reacting ? 0.8 : 0);

    const value = (n: number | null, unit: string) => `${n === null ? '-\u00a0-' : n.toFixed(1).replace('.', ',')}\u00a0${unit}`;
    if (run.mode === 'basico') {
      this.sign('Gas', value(run.volume, 'mL'), -0.15, 1);
      for (const name of ['Presión', 'Aire', 'Columna']) this.sign(name);
      return;
    }
    this.sign('Presión', value(run.airP, 'mmHg'), -1.44, 0.93);
    this.sign('Aire', value(run.airP === null ? null : run.roomT, '°C'), -0.48, 0.93);
    this.sign('Gas', value(run.volume, 'mL'), 0.48, 0.93);
    this.sign('Columna', value(run.column, 'cm'), 1.44, 0.93);
  }
}
