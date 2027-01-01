import * as THREE from 'three';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, BOTTLE_HALF, Bottle, bringForward, buildBench, buildDrop, buildShelf, mesh, paint, setupLight, Stream, v2 } from './glassware';
import { type Mixture, TOOLS, type ToolId } from './mixture';
import { Stage, type Frame } from './stage';

const COLUMN = 1.32;
const DEPTH = 0.9;
const FRONT = 1.1;
const PLATE = { width: 1.25, height: 0.38, z: DEPTH / 2 + 0.02 };
const ROWS = [1.9, 0.39];
const RACK_HEIGHT = 2.97;
const BENCH_HEIGHT = 2.3;
const TOUCH_LIFT = 0.45;

// Medidas sobre la mesa, desde su superficie.
const Z = 0.35;
const BEAKER_SCALE = 1.2;
const FUNNEL_X = -0.8;
const FUNNEL_SIZE = 0.95;
const FUNNEL_K = FUNNEL_SIZE / 1.15;
const FUNNEL_Y = 0.5;
const COLLECTOR_SCALE = 0.68;
const CAPSULE = { x: 0.95, y: 0.92, size: 0.9 };
const BURNER_SIZE = 0.68;

const PLAIN = new THREE.Color(0xffffff);
const LIT = new THREE.Color(0xe3a43c);
const MIXED = new THREE.Color(0xe9e2d4);
const SAND = new THREE.Color(0xc8a063);
const WATERY = new THREE.Color(0xc4dbe6);
const CLEAR = 0.24;

const { smoothstep, lerp } = THREE.MathUtils;

interface Tool { id: ToolId; object: THREE.Group; bottle?: Bottle; home: THREE.Vector3; plate: ReturnType<typeof buildPlate> }
interface Pose { at: THREE.Vector3; tilt: number; scale: number }

/** Granos de arena, sal o caliza. El color de fondo lo da el material. */
function grains(): THREE.CanvasTexture {
  const map = paint(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const tone = Math.random();
      ctx.fillStyle = tone < 0.45 ? 'rgba(92,62,30,.34)' : tone < 0.6 ? 'rgba(40,30,24,.4)' : 'rgba(255,255,255,.85)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.4, 2.4);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);
  return map;
}

/** Burbujas de CO₂ que suben y se reinician. */
class Bubbles {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds = Array.from({ length: 46 }, () => [Math.random(), Math.random() * Math.PI * 2, Math.random(), 0.5 + Math.random()]);
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }), this.seeds.length);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  show(at: THREE.Vector3, radius: number, height: number, time: number, strength: number): void {
    this.mesh.visible = strength > 0.02;
    this.seeds.forEach(([r, angle, phase, size], i) => {
      const rise = (phase + time * (0.55 + size * 0.5)) % 1;
      const d = Math.sqrt(r) * radius;
      this.dummy.position.set(at.x + Math.cos(angle) * d + Math.sin(time * 6 + i) * 0.008, at.y + rise * height, at.z + Math.sin(angle) * d);
      this.dummy.scale.setScalar(i / this.seeds.length < strength ? size * (0.6 + rise * 0.6) : 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function buildFlame(): THREE.Group {
  const flame = new THREE.Group();
  const cone = (radius: number, height: number, color: number, opacity: number) => {
    const m = mesh(
      new THREE.LatheGeometry(v2([[radius * 0.7, 0], [radius, height * 0.18], [radius * 0.72, height * 0.55], [radius * 0.25, height * 0.88], [0, height]]), 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 8);
    flame.add(m);
  };
  cone(0.085, 0.34, 0x3a6dff, 0.75);
  cone(0.045, 0.17, 0x9fe4ff, 0.9);
  flame.visible = false;
  return flame;
}

/** Soporte metálico con aro. */
function buildStand(rodX: number, height: number, ringY: number, radius: number): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3c3f47, metalness: 0.6, roughness: 0.45 });
  const stand = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z = 0) => {
    const m = mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    stand.add(m);
  };
  add(new THREE.BoxGeometry(0.62, 0.05, 0.5), dark, rodX + 0.12, 0.025);
  add(new THREE.CylinderGeometry(0.022, 0.022, height, 16), metal, rodX, height / 2);
  add(new THREE.TorusGeometry(radius, 0.018, 10, 48).rotateX(Math.PI / 2), metal, 0, ringY);
  const arm = -rodX - radius;
  add(new THREE.CylinderGeometry(0.016, 0.016, arm, 12).rotateZ(Math.PI / 2), metal, rodX + arm / 2, ringY);
  add(new THREE.BoxGeometry(0.08, 0.09, 0.09), dark, rodX, ringY);
  return stand;
}

function buildTripod(height: number): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0x565a63, metalness: 0.8, roughness: 0.4 });
  const tripod = new THREE.Group();
  const ring = mesh(new THREE.TorusGeometry(0.27, 0.018, 10, 48).rotateX(Math.PI / 2), metal);
  ring.position.y = height;
  tripod.add(ring);
  for (const a of [0.25, 0.9, 1.6]) {
    const angle = a * Math.PI;
    const from = new THREE.Vector3(Math.cos(angle) * 0.27, height, Math.sin(angle) * 0.27);
    const to = new THREE.Vector3(Math.cos(angle) * 0.38, 0, Math.sin(angle) * 0.38);
    const leg = mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.016, 10), metal);
    leg.castShadow = true;
    tripod.add(leg);
  }
  return tripod;
}

export class MixLab extends Stage {
  private readonly rack = new THREE.Group();
  /** Mesa: las posiciones se miden desde su superficie. */
  private readonly bench = new THREE.Group();
  private readonly tools: Tool[] = [];
  private held: { tool: Tool; x: number; y: number; touch: boolean } | null = null;
  private time = 0;
  /** Práctica que se dibujó en el cuadro anterior. */
  private shown: Mixture | null = null;

  private readonly beaker = new Beaker();
  private readonly pile: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly filterStand: THREE.Group;
  private readonly tripod: THREE.Group;
  private readonly collector = new Beaker();
  private readonly residue: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly capsule: THREE.Group;
  private readonly aliquot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly crust: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly flame = buildFlame();
  private readonly bubbles = new Bubbles();
  private readonly stream = new Stream();
  private readonly droplet = buildDrop(WATERY);
  private readonly ovenGlow: THREE.MeshStandardMaterial;

  constructor(renderer: THREE.WebGLRenderer, private readonly mix: () => Mixture) {
    super(renderer, FRONT);
    setupLight(renderer, this.scene, 0, 4.4);
    for (const y of ROWS) {
      const shelf = buildShelf(COLUMN * 3, DEPTH);
      shelf.position.y = y - 0.045;
      this.rack.add(shelf);
    }
    // Fondo oscuro: sin él, el vidrio no se distingue si la cámara mira una pared clara.
    for (const [parent, height] of [[this.rack, RACK_HEIGHT], [this.bench, BENCH_HEIGHT]] as const) {
      const back = new THREE.Mesh(
        new THREE.PlaneGeometry(COLUMN * 3, height),
        new THREE.MeshBasicMaterial({ color: 0x14225a, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false }));
      back.position.set(0, height / 2, -DEPTH / 2 - 0.05);
      back.renderOrder = -1;
      parent.add(back);
    }
    const top = buildBench(COLUMN * 3, 1.6);
    top.position.set(0, -0.06, 0.3);
    this.bench.add(top);

    TOOLS.forEach(({ id, name }, i) => {
      const column = (i % 3 - 1) * COLUMN;
      const row = ROWS[Math.floor(i / 3)];
      let object: THREE.Group;
      let bottle: Bottle | undefined;
      let height = 1;
      if (id === 'acido') {
        bottle = new Bottle({ label: 'HCl 4\u00a0M', color: new THREE.Color(0xdfe6d8), opacity: 0.4, plastic: false });
        object = new THREE.Group().add(bottle.group);
        bottle.group.scale.setScalar(0.94);
        height = 0.94;
      } else ({ object, height } = buildEquipment(id, id === 'estufa' ? 1.05 : 1));
      const plate = buildPlate(name, PLATE.width, PLATE.height);
      plate.position.set(column, row - PLATE.height / 2, PLATE.z);
      this.rack.add(plate);
      this.scene.add(object);
      this.tools.push({ id, object, bottle, plate, home: new THREE.Vector3(column, row + height / 2, 0.05) });
    });
    this.ovenGlow = (this.tool('estufa').object.getObjectByName('ventana') as THREE.Mesh).material as THREE.MeshStandardMaterial;

    const texture = grains();
    const solid = (profile: number[][]) => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
        new THREE.LatheGeometry(v2(profile), 48), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
      m.castShadow = true;
      return m;
    };
    this.pile = solid([[0.5, 0], [0.49, 0.25], [0.38, 0.55], [0.2, 0.88], [0, 1]]);
    this.pile.position.y = 0.06;
    this.beaker.group.add(this.pile);

    // Papel de filtro y sólido, en las medidas propias del embudo.
    const funnel = this.tool('embudo').object.children[0];
    const paper = mesh(
      new THREE.LatheGeometry(v2([[0.01, 0.63], [0.49, 1.13]]), 48),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), 2);
    this.residue = solid([[0, 0], [0.33, 0.345], [0.24, 0.39], [0.1, 0.43], [0, 0.44]]);
    this.residue.position.y = 0.645;
    funnel.add(paper, this.residue);

    this.filterStand = buildStand(-0.72, 1.8, FUNNEL_Y + 0.86 * FUNNEL_K, 0.27);
    this.filterStand.position.set(FUNNEL_X, 0, Z);
    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    this.collector.group.position.set(FUNNEL_X, 0, Z);
    this.tripod = buildTripod(CAPSULE.y);
    this.tripod.position.set(CAPSULE.x, 0, Z);

    const dish = buildEquipment('capsula', CAPSULE.size);
    this.capsule = dish.object;
    this.capsule.position.set(CAPSULE.x, CAPSULE.y + dish.height / 2 - 0.06, Z);
    const bowl = this.capsule.children[0].children[0];
    const disc = (radius: number, y: number, material: THREE.MeshStandardMaterial) => {
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), material);
      m.position.y = y;
      bowl.add(m);
      return m;
    };
    this.aliquot = disc(0.47, 0.27, new THREE.MeshStandardMaterial({ color: 0xa9cde0, roughness: 0.05, transparent: true, opacity: 0.6 }));
    this.crust = disc(0.33, 0.17, new THREE.MeshStandardMaterial({ map: texture, color: 0xb9c8d6, roughness: 0.8, transparent: true, opacity: 0 }));
    this.flame.position.set(CAPSULE.x, BURNER_SIZE, Z);

    this.bench.add(this.beaker.group, this.filterStand, this.collector.group, this.tripod, this.capsule, this.flame);
    this.scene.add(this.rack, this.bench, this.bubbles.mesh, this.stream.mesh, this.droplet);
    this.droplet.visible = false;
  }

  private tool(id: ToolId): Tool { return this.tools.find((t) => t.id === id)!; }

  /** Estante sobre la mesa, o al lado si así se ve más grande. */
  protected frame(width: number, height: number): Frame {
    const edge = 0.14;
    const stacked = { width: COLUMN * 3 + 0.12, height: RACK_HEIGHT + BENCH_HEIGHT + edge };
    const beside = { width: COLUMN * 6 + 0.4, height: RACK_HEIGHT + edge };
    const scale = (f: typeof stacked) => Math.min(width / f.width, height / f.height);
    const chosen = scale(stacked) >= scale(beside) ? stacked : beside;
    const bottom = -chosen.height / 2;
    if (chosen === stacked) {
      this.bench.position.set(0, bottom + edge, 0);
      this.rack.position.set(0, bottom + edge + BENCH_HEIGHT, 0);
    } else {
      const x = COLUMN * 1.5 + 0.1;
      this.bench.position.set(x, bottom + edge, 0);
      this.rack.position.set(-x, bottom + edge, 0);
    }
    return { width: chosen.width, bottom, top: -bottom };
  }

  /** Acepta una herramienta o `mesa`. */
  protected position(id: string): THREE.Vector3 | null {
    if (id === 'mesa') return new THREE.Vector3(0, 1, Z).add(this.bench.position);
    return this.tools.find((t) => t.id === id)?.object.position ?? null;
  }

  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const unit = this.toScreen(new THREE.Vector3(COLUMN, 0, 0)).x - this.toScreen(new THREE.Vector3()).x;
    let reach = unit * 0.62;
    let nearest: Tool | null = null;
    for (const tool of this.tools) {
      if (!this.mix().canGrab(tool.id)) continue;
      const p = this.screenPosition(tool.id)!;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < reach) { reach = d; nearest = tool; }
    }
    if (!nearest) return null;
    this.held = { tool: nearest, x, y, touch: roll === null };
    return nearest.id;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number): void { if (this.held) Object.assign(this.held, { x, y }); }

  /** Lo que se lleva en la mano está sobre la mesa. */
  private get overBench(): boolean {
    if (!this.held) return false;
    const p = this.toWorld(this.held.x, this.held.y, Z).sub(this.bench.position);
    return Math.abs(p.x) < COLUMN * 1.5 && p.y > -0.3 && p.y < BENCH_HEIGHT - 0.12;
  }

  drop(): void {
    if (this.held && this.overBench) this.mix().use(this.held.tool.id);
    this.release();
  }

  release(): void { this.held = null; }

  /** Dónde va cada herramienta mientras se usa o cuando queda montada. */
  private pose(tool: Tool, mix: Mixture): Pose | null {
    const active = mix.busy?.tool === tool.id;
    const inBeaker = mix.station === 'vaso';
    const on = (x: number, y: number, tilt = 0, scale = 1, z = Z): Pose => ({ at: new THREE.Vector3(x, y, z).add(this.bench.position), tilt, scale });
    // Punto sobre el que se vierte.
    const x = inBeaker ? 0 : FUNNEL_X;
    const y = inBeaker ? 1.2 * BEAKER_SCALE : FUNNEL_Y + FUNNEL_SIZE;
    switch (tool.id) {
      case 'embudo':
        return active || !inBeaker ? on(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2) : null;
      case 'mechero':
        return active || mix.saltG !== null ? on(CAPSULE.x, BURNER_SIZE / 2, 0, BURNER_SIZE) : null;
      case 'piceta': return active ? on(x + 0.45, y - 0.02, 0.12) : null;
      case 'acido': return active ? on(x + 0.56, y + 0.3, 1.78) : null;
      case 'bagueta': return active ? on(Math.cos(this.time * 7) * 0.17, 1.02, 0.14, 1.55, Z + Math.sin(this.time * 7) * 0.17) : null;
      case 'estufa': return active ? on(FUNNEL_X, 0.66, 0, 1.25, 0.95) : null;
    }
  }

  update(dt: number): void {
    const mix = this.mix();
    mix.tick(dt);
    // Al empezar, todo aparece ya en su estante.
    const ease = mix === this.shown ? 1 - Math.exp(-dt * 9) : 1;
    this.shown = mix;
    this.time += dt;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    for (const tool of this.tools) {
      const { object } = tool;
      const held = this.held?.tool === tool ? this.held : null;
      const pose = this.pose(tool, mix);
      const goal = pose?.at ?? (held ? this.toWorld(held.x, held.y) : tool.home.clone().add(this.rack.position));
      if (held?.touch && !pose) goal.y += TOUCH_LIFT;
      object.position.lerp(goal, ease);
      object.rotation.z += ((pose?.tilt ?? 0) - object.rotation.z) * ease;
      object.scale.setScalar(object.scale.x + ((pose?.scale ?? (held ? 1.2 : 1)) - object.scale.x) * ease);
      bringForward(object, held !== null || mix.busy?.tool === tool.id);
      if (tool.bottle) {
        tool.bottle.cap.visible = !held && mix.busy?.tool !== 'acido';
        // El nivel se calcula con la inclinación del grupo de afuera.
        tool.bottle.update(object.rotation.z);
      }
      const lit = mix.reveal === tool.id ? 0.35 + 0.65 * pulse : 0;
      tool.plate.material.color.lerpColors(PLAIN, LIT, lit);
    }
    this.updateBench(mix, dt);
    this.render(dt);
  }

  private updateBench(mix: Mixture, dt: number): void {
    const { busy, sample, station } = mix;
    const p = mix.progress;
    const doing = (tool: ToolId) => (busy?.tool === tool ? p : 0);
    /** Avance de lo que ocurre después de que la herramienta llega a su sitio. */
    const acting = (tool: ToolId, from = 0.3) => smoothstep(doing(tool), from, 1);
    const wash = doing('piceta');
    const inBeaker = station === 'vaso';
    const filtering = busy?.tool === 'embudo';
    const origin = this.bench.position;
    this.stream.mesh.visible = this.droplet.visible = false;
    let bubbling = 0;

    // Sólido que queda sin disolver, contando lo que está ocurriendo.
    const saltLeft = mix.stirred ? 0 : mix.solutionMl ? lerp(0.3, 0, acting('bagueta', 0.1)) : lerp(1, 0.3, inBeaker ? Math.max(acting('piceta'), acting('acido')) : 0);
    const limeLeft = mix.acidInBeaker || mix.acidOnPaper ? 0 : 1 - acting('acido');
    const washedSalt = inBeaker ? 1 : mix.washed ? 0 : 1 - acting('piceta');
    const solids = sample.sal * saltLeft * washedSalt + sample.caliza * limeLeft + sample.arena;
    const tone = MIXED.clone().lerp(SAND, smoothstep(sample.arena / solids, 0.3, 1));

    // Vaso con la mezcla; al filtrar se inclina sobre el embudo.
    const pouring = filtering ? smoothstep(p, 0.35, 0.95) : 0;
    const beaker = this.beaker.group;
    beaker.visible = inBeaker;
    if (inBeaker) {
      const lift = filtering ? smoothstep(p, 0, 0.3) : 0;
      const k = lerp(BEAKER_SCALE, 0.72, lift);
      const tilt = lift * 1.05 + pouring * 0.5;
      // El pico queda fijo sobre el papel mientras el vaso gira a su alrededor.
      const tip = new THREE.Vector2(-0.68, 1.2).multiplyScalar(k).rotateAround(new THREE.Vector2(), tilt);
      const spout = new THREE.Vector2(FUNNEL_X + 0.02, FUNNEL_Y + FUNNEL_SIZE + 0.3);
      beaker.position.set(lerp(0, spout.x - tip.x, lift), lerp(0, spout.y - tip.y, lift), Z);
      beaker.rotation.z = tilt;
      beaker.scale.setScalar(k);
      const added = Math.max(busy?.tool === 'piceta' ? acting('piceta') * 20 : 0, busy?.tool === 'acido' ? acting('acido') * 15 : 0);
      const ml = (mix.solutionMl + added) * (1 - pouring);
      const cloudy = Math.max(doing('bagueta') > 0 ? Math.sin(Math.min(1, p * 1.1) * Math.PI) : 0, bubbling);
      this.beaker.setLiquid(WATERY.clone().lerp(MIXED, cloudy * 0.7), lerp(CLEAR, 0.75, cloudy), WATERY);
      this.beaker.clip(lift > 0.05 ? origin.y + spout.y : null);
      if (busy?.tool === 'bagueta') this.beaker.disturb(0.9);
      this.beaker.update(dt, ml / 50, 0);
      this.pile.material.color.copy(tone);
      const swirl = doing('bagueta') > 0 ? 1 - 0.35 * Math.sin(Math.min(1, p) * Math.PI) : 1;
      this.pile.scale.set(1, Math.max(0.001, 0.26 * (solids / 3) * swirl * (1 - pouring)), 1);
      this.pile.visible = pouring < 0.98;
      const surface = origin.y + this.beaker.surfaceY * k;
      if (busy?.tool === 'acido' && p > 0.3) {
        bubbling = (mix.acidInBeaker ? 0.1 : 1) * Math.sin(smoothstep(p, 0.3, 1) * Math.PI);
        this.bubbles.show(new THREE.Vector3(origin.x, origin.y + 0.2, Z), 0.5, Math.max(0.05, surface - origin.y - 0.2), this.time, bubbling);
      }
      if (filtering && pouring > 0.02 && pouring < 0.97) {
        this.stream.show(new THREE.Vector3(origin.x + spout.x, origin.y + spout.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, WATERY, 0.5, this.time);
      } else if (!filtering) this.pourInto(0, surface, mix);
    }

    // Filtración
    const filtered = !inBeaker;
    const shown = filtered || (filtering && p > 0.02);
    for (const part of [this.filterStand, this.collector.group]) part.visible = shown;
    this.residue.visible = filtered || pouring > 0.05;
    this.residue.material.color.copy(tone);
    const size = Math.cbrt((solids / 2.2) * (filtered ? 1 : pouring));
    this.residue.scale.setScalar(Math.max(0.001, size));
    // Al usar ácido o agua sobre el papel se recoge en otro vaso, para no ensuciar el filtrado.
    const waste = (mix.acidOnPaper ? 15 : 0) + (mix.washed ? 14 : 0) + (filtered ? acting('acido') * 15 + acting('piceta') * 14 : 0);
    const collected = waste > 0 ? waste : filtered ? mix.solutionMl - 5 : mix.solutionMl * smoothstep(p, 0.45, 1);
    this.collector.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    this.collector.update(dt, shown ? collected / 50 : 0, 0);
    if (filtered && busy) {
      if (busy.tool === 'acido' || busy.tool === 'piceta') this.pourInto(FUNNEL_X, origin.y + FUNNEL_Y + 0.78, mix);
      if (busy.tool === 'acido' && p > 0.3) {
        const fizz = (mix.acidInBeaker ? 0.08 : 1) * Math.sin(smoothstep(p, 0.3, 1) * Math.PI);
        this.bubbles.show(new THREE.Vector3(origin.x + FUNNEL_X, origin.y + FUNNEL_Y + 0.66, Z), 0.24, 0.34, this.time, fizz);
        bubbling = fizz;
      }
    }
    if (bubbling <= 0) this.bubbles.mesh.visible = false;
    const dripping = (filtering && p > 0.45) || (filtered && wash > 0.35) || (filtered && doing('acido') > 0.35);
    if (dripping) {
      const t = (this.time * 2.6) % 1;
      const from = origin.y + FUNNEL_Y - 0.04;
      this.droplet.visible = true;
      this.droplet.position.set(origin.x + FUNNEL_X, lerp(from, origin.y + this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    }

    // Evaporación
    const boil = doing('mechero');
    const dry = mix.saltG !== null ? 1 : smoothstep(boil, 0.3, 0.95);
    this.tripod.visible = this.capsule.visible = filtered;
    this.aliquot.visible = dry < 0.99;
    this.aliquot.scale.setScalar(lerp(1, 0.62, dry));
    this.aliquot.position.y = lerp(0.27, 0.12, dry);
    this.crust.material.opacity = smoothstep(dry, 0.55, 1);
    this.flame.visible = boil > 0.2 && boil < 0.97;
    this.flame.scale.set(1, 0.9 + 0.1 * Math.sin(this.time * 31) + 0.06 * Math.sin(this.time * 47), 1);

    const oven = doing('estufa');
    this.ovenGlow.emissiveIntensity = oven > 0 ? Math.sin(smoothstep(oven, 0.15, 1) * Math.PI) * 0.9 : 0;
  }

  /** Chorro de la piceta o del frasco de ácido. */
  private pourInto(x: number, toY: number, mix: Mixture): void {
    const { busy } = mix;
    if (!busy || mix.progress < 0.28 || mix.progress > 0.93) return;
    if (busy.tool === 'piceta') {
      const { object } = this.tool('piceta');
      // Punta del tubo de la piceta, en sus medidas centradas.
      const tip = object.localToWorld(new THREE.Vector3(-0.5 / 1.38, 1.15 / 1.38 - 0.5, 0));
      this.stream.show(tip, toY, -0.3, WATERY, 0.45, this.time);
    } else if (busy.tool === 'acido') {
      const { object } = this.tool('acido');
      const mouth = object.localToWorld(new THREE.Vector3(0, BOTTLE_HALF * 0.94 + 0.02, 0));
      mouth.y -= 0.08;
      if (Math.abs(mouth.x - this.bench.position.x - x) < 0.4) this.stream.show(mouth, toY, -0.3, WATERY, 0.45, this.time);
    }
  }
}
