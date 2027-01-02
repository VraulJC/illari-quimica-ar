import * as THREE from 'three';
import { buildTube, type Fill, type Pose, type Product, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Bottle, buildDrop, FONT, mesh, paint } from './glassware';
import { buildIce } from './solubilitylab';
import { type KineticsId, kineticsPlate, kineticsRack, type KineticsRun, type KineticsToolId, paceSlots } from './kinetics';

// Medidas sobre la mesa, desde su superficie.
const FLOOR = 0.08;
const A = { dx: 0.25, radius: 0.12, height: 0.72 };
const B = { dx: -0.14, radius: 0.19, height: 1.02 };
const CENTERS = { 2: [-1.3, -0.3], 3: [-1.5, -0.66, 0.18] } as Record<number, number[]>;
const WATCH = { x: 1.3, y: 0.52, radius: 0.44 };
const TRAY = { width: 0.84, height: 0.48, depth: 0.56 };
const BLUE = new THREE.Color(0x0b1038);
const CLOUD = new THREE.Color(0xe9df9a);
const COPPER = new THREE.Color(0x9fd4e8);
const DROP_EVERY = 0.4;

const { clamp, lerp } = THREE.MathUtils;

/** Cronómetro de mano; `hand` gira con los segundos. */
function buildStopwatch(): { object: THREE.Group; hand: THREE.Mesh; rim: THREE.MeshStandardMaterial } {
  const r = WATCH.radius;
  const face = paint(512, 512, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    ctx.fillStyle = ctx.strokeStyle = '#14161c';
    ctx.font = `700 76px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      ctx.lineWidth = i % 5 ? 4 : 11;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 240, Math.sin(a) * 240);
      ctx.lineTo(Math.cos(a) * (i % 5 ? 222 : 206), Math.sin(a) * (i % 5 ? 222 : 206));
      ctx.stroke();
      if (i % 15 === 0) ctx.fillText(String(i || 60), Math.cos(a) * 152, Math.sin(a) * 152 + 5);
    }
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc3c6cb, metalness: 0.9, roughness: 0.28 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xe3a43c, metalness: 0.3, roughness: 0.4 });
  const object = new THREE.Group();
  const back = mesh(new THREE.CylinderGeometry(r, r, 0.12, 56).rotateX(Math.PI / 2), steel);
  const ring = mesh(new THREE.TorusGeometry(r, 0.05, 16, 64), rim, 1);
  ring.position.z = 0.05;
  const dial = mesh(new THREE.CircleGeometry(r - 0.02, 56), new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), 1);
  dial.position.z = 0.065;
  const button = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 24), rim);
  button.position.y = r + 0.11;
  const neck = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 20), steel);
  neck.position.y = r + 0.03;
  const hand = mesh(new THREE.BoxGeometry(0.028, r * 0.78, 0.012).translate(0, r * 0.3, 0), new THREE.MeshBasicMaterial({ color: 0xb3261e, toneMapped: false }), 2);
  hand.position.z = 0.08;
  const pin = mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: 0xb3261e, toneMapped: false }), 2);
  pin.position.z = 0.09;
  object.add(back, ring, dial, button, neck, hand, pin);
  for (const part of [back, ring, button]) part.castShadow = true;
  return { object, hand, rim };
}

/** Bandeja de agua caliente, con el origen en su base. */
function buildTray(): THREE.Group {
  const { width: w, height: h, depth: d } = TRAY;
  const tray = new THREE.Group();
  const box = (bw: number, bh: number, bd: number, color: number, opacity: number, y: number, z: number, order: number, x = 0) => {
    const m = mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color, roughness: 0.1, transparent: true, opacity, depthWrite: false }), order);
    m.position.set(x, y, z);
    tray.add(m);
  };
  box(w, h, d, 0xe4f4fa, 0.16, h / 2, 0, 7);
  box(w - 0.04, h * 0.78, d - 0.04, 0xe58a4a, 0.3, h * 0.41, 0, 7);
  box(w + 0.03, 0.03, 0.03, 0xffffff, 0.9, h, d / 2, 8);
  for (const s of [-1, 1]) box(0.025, h, 0.025, 0xffffff, 0.8, h / 2, d / 2, 8, (s * w) / 2);
  return tray;
}

interface Pair { x: number; a: Fill; b: Fill }

/** Reacción reloj: pares de tubos, cronómetro y, según la mesa, un baño caliente o gotas de catalizador. */
export class KineticsLab extends WorkBench<KineticsRun> {
  private readonly pairs: Pair[] = [];
  private readonly watch = buildStopwatch();
  private readonly droplet = buildDrop(WATERY);
  private readonly labels: string[] = [];
  private taken = '';

  constructor(renderer: THREE.WebGLRenderer, practice: () => KineticsRun) {
    const { item, count } = practice();
    super(renderer, practice, paceSlots(count).map(({ id, name }, i) => ({ id, name, column: i - (count - 1) / 2 })));
    const bottles: [KineticsToolId, string, number][] = [['persulfato', 'K₂S₂O₈ 0,1\u00a0M', 0xdcebf2], ['yoduro', 'KI 0,1\u00a0M', 0xe6ecdc], ['agua', 'H₂O', 0xc4dbe6], ['cobre', 'Cu²⁺ 1\u00a0M', 0x4fa8dc], ['plata', 'Ag⁺ 1\u00a0M', 0xe4e8ea]];
    const rack = kineticsRack(item);
    for (const [id, label, color] of bottles) if (rack.includes(id)) this.addBottle(id, new Bottle({ label, color: new THREE.Color(color), opacity: id === 'cobre' ? 0.7 : 0.35, plastic: false }), kineticsPlate(id));
    this.addEquipment('bagueta', 'bagueta', kineticsPlate('bagueta'));
    if (rack.includes('hielo')) this.addTool({ id: 'hielo', object: buildIce(), base: 0.33 }, kineticsPlate('hielo'));
    if (rack.includes('bano')) this.addTool({ id: 'bano', object: new THREE.Group().add(buildTray()), middle: 0.28, heldScale: 1, placed: 'monta' }, kineticsPlate('bano'));
    this.addTool({ id: 'cronometro', object: this.watch.object, tap: true });

    const wood = new THREE.MeshStandardMaterial({ color: 0xb07a45, roughness: 0.8 });
    CENTERS[count].forEach((x, i) => {
      const base = mesh(new THREE.BoxGeometry(0.76, FLOOR - 0.01, 0.46), wood);
      base.position.set(x + 0.03, (FLOOR - 0.01) / 2, Z);
      base.castShadow = true;
      this.bench.add(base);
      const a = buildTube(A.radius, A.height);
      const b = buildTube(B.radius, B.height);
      const tag = (text: string, y: number, z: number, parent: THREE.Object3D) => {
        const plate = buildPlate(text, 0.24, 0.17, 62);
        plate.position.set(0, y, z);
        parent.add(plate);
      };
      tag(`A${i + 1}`, 0.52, A.radius + 0.02, a.object);
      tag(`B${i + 1}`, 0.86, B.radius + 0.02, b.object);
      a.object.position.y = -A.height / 2;
      this.addTool({ id: `tubo${i + 1}`, object: new THREE.Group().add(a.object), heldScale: 1 });
      this.addProduct({ id: String(i), object: new THREE.Group().add(b.object), bench: new THREE.Vector3(x + B.dx, FLOOR, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.67 });
      this.pairs.push({ x, a: a.fill, b: b.fill });
      for (const fill of [a.fill, b.fill]) fill.material = fill.material.clone();
    });
    this.scene.add(this.droplet);
  }

  private index(tool: string | null): number { return tool?.startsWith('tubo') ? Number(tool.slice(4)) - 1 : -1; }

  protected home(tool: Tool, run: KineticsRun): number | 'mesa' {
    const id = tool.id as KineticsToolId;
    return id === 'cronometro' || this.index(id) >= 0 ? 'mesa' : kineticsRack(run.item).indexOf(id);
  }
  protected override benchHome(tool: Tool): THREE.Vector3 {
    const pair = this.pairs[this.index(tool.id)];
    return pair ? new THREE.Vector3(pair.x + A.dx, FLOOR + A.height / 2, Z) : new THREE.Vector3(WATCH.x, WATCH.y, Z + 0.25);
  }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    const pair = this.pairs[this.index(tool)];
    if (pair) return pair.x + B.dx;
    // Para mostrar dónde soltar algo se puede pedir un tubo A por su número.
    const at = this.pairs[Number(tool ?? NaN)];
    if (at) return at.x + A.dx;
    if (run.isDrop(tool as KineticsToolId)) return this.pairs[run.probe].x + A.dx;
    if (tool === 'bano') return this.pairs[1].x;
    if (tool === 'bagueta') return this.pairs[Math.max(0, run.current)].x + B.dx;
    return (this.pairs[0].x + this.pairs[run.count - 1].x) / 2;
  }

  override grab(x: number, y: number, roll: number | null): string | null { return (this.taken = super.grab(x, y, roll) ?? ''); }

  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    // El tubo A está al lado de su B: hay que llevarlo encima, no basta con tomarlo.
    const drop = run.isDrop(this.taken as KineticsToolId);
    this.reach = this.index(this.taken) >= 0 ? 0.27 : drop ? 0.42 : 1.1;
    this.dwell = drop ? 0.4 : this.index(this.taken) >= 0 ? 0.1 : 0.25;
    if (at && !run.active) {
      const away = (p: Pair) => Math.abs(p.x + A.dx - at.x);
      const near = this.pairs.reduce((best, p, i) => (away(p) < away(this.pairs[best]) ? i : best), 0);
      if (near !== run.probe) { run.probe = near; if (drop) this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: KineticsRun, active: boolean): Pose | null {
    const id = tool.id as KineticsToolId;
    if (id === 'bano') return active || run.mount >= 1 ? this.on(this.pairs[1].x + 0.02, 0.01) : null;
    if (!active) return null;
    const pair = this.pairs[this.index(id)];
    if (pair) return this.on(pair.x + B.dx + 0.37, FLOOR + B.height + 0.24, 1.9);
    if (run.isDrop(id)) return this.on(this.targetX(id) + 0.42, FLOOR + A.height + 0.3, 1.78, 0.66);
    switch (id) {
      case 'bagueta': {
        const x = this.targetX(id);
        const side = clamp(((this.hand?.x ?? x) - x) * 0.4, -0.08, 0.08);
        return this.on(x + side, 1.02, -side * 1.2, 1.55);
      }
      case 'persulfato': return this.on(this.pairs[this.serving(run, id)].x + A.dx + 0.42, FLOOR + A.height + 0.2, 1.78, 0.66);
      case 'yoduro': case 'agua': return this.on(this.pairs[this.serving(run, id)].x + B.dx + 0.42, FLOOR + B.height + 0.2, 1.78, 0.66);
      default: return null;
    }
  }
  private serving(run: KineticsRun, id: 'persulfato' | 'yoduro' | 'agua'): number { return Math.min(run.count - 1, Math.floor(run.served[id])); }

  protected override carried(product: Product): string | null { return this.practice().paceOf(Number(product.id)); }

  protected updateBench(run: KineticsRun): void {
    const origin = this.bench.position;
    const { active } = run;
    this.pairs.forEach(({ x, a, b }, i) => {
      const trial = run.trials[i];
      const inA = run.ml('persulfato', i) * (1 - trial.poured);
      a.visible = inA > 0.05;
      a.scale.y = Math.max(0.01, 0.06 + inA * 0.13);
      a.material.color.copy(WATERY).lerp(COPPER, trial.drop === 'cobre' ? 0.6 : 0);
      const inB = run.starch + run.ml('yoduro', i) + run.ml('agua', i) + run.ml('persulfato', i) * trial.poured;
      b.scale.y = inB * 0.072;
      const cloudy = trial.drop === 'plata' ? trial.poured * 0.85 : 0;
      b.material.color.copy(WATERY).lerp(CLOUD, cloudy).lerp(BLUE, trial.blue);
      b.material.opacity = lerp(0.45 + cloudy * 0.35, 0.96, trial.blue);

      const label = run.label(i);
      if (this.labels[i] && this.labels[i] !== label) this.sign(this.labels[i]);
      this.labels[i] = label;
      const waiting = run.item === 'temperatura' && !trial.poured;
      this.sign(label, waiting ? `${Math.round(i ? run.bath : 25)}\u00a0°C` : trial.time === null ? '-\u00a0-\u00a0s' : `${trial.time.toFixed(1).replace('.', ',')}\u00a0s`, x + 0.03, 0.8);
    });

    if (active === 'persulfato' || active === 'yoduro' || (active === 'agua' && !run.isDrop(active))) {
      const i = this.serving(run, active);
      const x = this.pairs[i].x + (active === 'persulfato' ? A.dx : B.dx);
      const mouth = this.mouth(active, x);
      if (mouth) this.stream.show(mouth, origin.y + FLOOR + (active === 'persulfato' ? 0.15 : 0.45), -0.1, WATERY, 0.5, this.time);
    } else if (this.index(active) >= 0) {
      const tip = this.tool(active!).object.localToWorld(new THREE.Vector3(0, A.height / 2, 0));
      const { x } = this.pairs[this.index(active)];
      if (Math.abs(tip.x - origin.x - x - B.dx) < 0.13) this.stream.show(tip, origin.y + FLOOR + 0.55, -0.03, WATERY, 0.55, this.time);
    }
    const mouth = active && run.isDrop(active) ? this.mouth(active, this.targetX(active)) : null;
    this.droplet.visible = Boolean(mouth);
    if (mouth) {
      const t = (this.time % DROP_EVERY) / DROP_EVERY;
      this.droplet.position.set(mouth.x - 0.04, lerp(mouth.y, origin.y + FLOOR + 0.3, t * t), mouth.z);
    }

    this.watch.hand.rotation.z = -(run.elapsed / 60) * Math.PI * 2;
    // El borde se ilumina mientras corre, o si la ayuda lo señala.
    const lit = run.reveal === 'cronometro' ? 0.5 + 0.5 * Math.sin(this.time * 5) : run.running ? 0.45 : 0;
    this.watch.rim.emissive.set(run.reveal === 'cronometro' ? 0xffffff : 0x1e7b34);
    this.watch.rim.emissiveIntensity = lit;
    this.sign('Cronómetro', `${run.elapsed.toFixed(1).replace('.', ',')}\u00a0s`, WATCH.x, 1.1);
  }
}

/** Una sola escena por mesa y modalidad: cambian los tubos y el estante. */
export const kineticsKey = (item: KineticsId, count: number) => `cinetica-${item}-${count}` as const;
