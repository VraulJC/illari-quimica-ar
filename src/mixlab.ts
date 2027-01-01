import * as THREE from 'three';
import {
  BEAKER_SCALE, buildFunnelStand, buildSolid, buildWatchGlass, CLEAR, COLLECTOR_SCALE, fillFunnel, FUNNEL_SIZE, FUNNEL_X, FUNNEL_Y,
  grains, HEAP, overFunnel, PLATE, type Pose, type Product, type Solid, SPOUT, type Tool, WATERY, WorkBench, Z,
} from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, mesh, v2 } from './glassware';
import { ACID_ML, type Mixture, OVERHEAT, PRODUCTS, TOOLS, type ToolId, WATER_ML } from './mixture';

const CAPSULE = { x: 0.95, y: 0.92, size: 0.9 };
const BURNER_SIZE = 0.68;

const MIXED = new THREE.Color(0xe9e2d4);
const SAND = new THREE.Color(0xc8a063);
const { smoothstep, lerp } = THREE.MathUtils;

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

export class MixLab extends WorkBench<Mixture> {
  /** Nombre del lugar de la sal cuando se guarda disuelta. */
  private readonly dissolvedPlate = buildPlate('Sal disuelta', PLATE.width, 0.32);
  private fizz = 0;
  private readonly beaker = new Beaker();
  private readonly pile: Solid;
  private readonly filterStand: THREE.Group;
  private readonly tripod: THREE.Group;
  private readonly collector = new Beaker();
  private readonly residue: Solid;
  private readonly capsule: THREE.Group;
  private readonly aliquot: Solid;
  private readonly heap: Solid;
  private readonly crust: Solid;
  private readonly flame = buildFlame();
  private readonly bubbles = new Bubbles();
  private readonly droplet = buildDrop(WATERY);

  constructor(renderer: THREE.WebGLRenderer, mix: () => Mixture) {
    super(renderer, mix, PRODUCTS.map(({ id, name }, i) => ({ id, name, column: i - 1 })));
    for (const { id, name } of TOOLS) {
      if (id === 'acido') this.addBottle(id, new Bottle({ label: 'HCl 4\u00a0M', color: new THREE.Color(0xdfe6d8), opacity: 0.4, plastic: false }), name);
      else this.addEquipment(id, id, name, id === 'embudo' ? 'monta' : id === 'mechero' || id === 'estufa' ? 'retira' : undefined);
    }
    const texture = grains();
    const solid = (profile: number[][]) => buildSolid(texture, profile);
    this.pile = solid([[0.5, 0], [0.49, 0.25], [0.38, 0.55], [0.2, 0.88], [0, 1]]);
    this.pile.position.y = 0.06;
    this.beaker.group.add(this.pile);

    this.residue = fillFunnel(this.tool('embudo').object, texture);
    this.filterStand = buildFunnelStand();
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
    // Cristales: un montón bajo, algo gris para distinguirse de la porcelana.
    this.crust = solid([[0.3, 0], [0.24, 0.05], [0.13, 0.12], [0, 0.17]]);
    this.crust.material.color.set(0xc3ccd6);
    this.crust.position.y = 0.13;
    bowl.add(this.crust);
    this.flame.position.set(CAPSULE.x, BURNER_SIZE, Z);

    // La arena seca se pasa a una luna de reloj.
    const watch = buildWatchGlass(texture);
    this.heap = watch.heap;
    this.addProduct({ id: 'sal', object: this.capsule, bench: this.capsule.position.clone(), base: dish.height / 2, middle: 0, scale: 1, storedScale: 0.95 });
    this.addProduct({ id: 'arena', object: watch.object, bench: new THREE.Vector3(HEAP.x, 0, HEAP.z), base: 0, middle: 0.1, scale: 1, storedScale: 1.2 });
    this.addProduct({ id: 'caliza', object: this.collector.group, bench: this.collector.group.position.clone(), base: 0, middle: 0.4, scale: COLLECTOR_SCALE, storedScale: 0.5 });

    this.dissolvedPlate.position.copy(this.slotPlates[0].position);
    this.store.add(this.dissolvedPlate);
    this.slotPlates.push(this.dissolvedPlate);

    this.bench.add(this.beaker.group, this.filterStand, this.tripod, this.flame);
    this.scene.add(this.bubbles.mesh, this.droplet);
    this.droplet.visible = false;
  }

  protected home(tool: Tool): number { return TOOLS.findIndex((t) => t.id === tool.id); }

  protected targetX(): number { return this.practice().station === 'vaso' ? 0 : FUNNEL_X; }

  /** Qué producto lleva cada recipiente: el vaso del filtrado guarda la caliza disuelta o la sal disuelta. */
  protected override carried({ id }: Product): string | null {
    if (!this.practice().saltDissolved) return id;
    return id === 'caliza' ? 'sal' : id === 'sal' ? null : id;
  }

  protected override slotPlate(slot: string | null) {
    return slot === 'sal' && this.practice().saltDissolved ? this.dissolvedPlate : super.slotPlate(slot);
  }

  protected pose(tool: Tool, mix: Mixture, active: boolean): Pose | null {
    if (tool.id === 'embudo') return active || mix.hasFunnel ? this.on(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2) : null;
    if (!active) return null;
    // Punto sobre el que se vierte.
    const x = this.targetX();
    const y = mix.station === 'vaso' ? 1.2 * BEAKER_SCALE : FUNNEL_Y + FUNNEL_SIZE;
    switch (tool.id as ToolId) {
      case 'mechero': return this.on(CAPSULE.x, BURNER_SIZE / 2, 0, BURNER_SIZE);
      case 'piceta': return this.on(x + 0.45, y - 0.02, 0.12);
      case 'acido': return this.on(x + 0.56, y + 0.3, 1.78);
      case 'bagueta': return this.stirPose(0);
      case 'estufa': return this.on(FUNNEL_X, 0.66, 0, 1.25, 0.95);
      default: return null;
    }
  }

  protected updateBench(mix: Mixture, dt: number): void {
    const { sample, station } = mix;
    this.slotPlates[0].visible = !mix.saltDissolved;
    this.dissolvedPlate.visible = mix.saltDissolved;
    const using = (tool: ToolId) => mix.active === tool && !mix.paused;
    const inBeaker = station === 'vaso';
    const filtering = mix.active === 'embudo';
    const p = mix.filter;
    const origin = this.bench.position;
    this.droplet.visible = false;
    let bubbling = 0;
    const attack = using('acido') ? (mix.station === 'papel' && mix.acidInBeaker ? 0.1 : 1) : 0;
    this.fizz += (attack - this.fizz) * (1 - Math.exp(-dt * (attack ? 4 : 1.2)));

    // Sólido que queda sin disolver, contando lo que está ocurriendo.
    const wet = Math.min(1, mix.solutionMl / ACID_ML);
    const saltLeft = lerp(1, 0.3, wet) * (1 - mix.stir);
    const limeLeft = 1 - Math.max(mix.acidMl, mix.paperAcidMl) / ACID_ML;
    const solids = sample.sal * saltLeft * (1 - mix.rinsed) + sample.caliza * limeLeft + sample.arena;
    const tone = MIXED.clone().lerp(SAND, smoothstep(sample.arena / Math.max(solids, 0.01), 0.3, 1));

    // Vaso con la mezcla; al filtrar se inclina sobre el embudo.
    const pouring = filtering ? smoothstep(p, 0.35, 0.95) : 0;
    const beaker = this.beaker.group;
    beaker.visible = inBeaker;
    if (inBeaker) {
      const lift = filtering ? smoothstep(p, 0, 0.3) : 0;
      const spill = overFunnel(lift, pouring, 0);
      const k = spill.scale;
      beaker.position.set(spill.x, spill.y, Z);
      beaker.rotation.z = spill.tilt;
      beaker.scale.setScalar(k);
      const ml = mix.solutionMl * (1 - pouring);
      const cloudy = this.swirl;
      this.beaker.setLiquid(WATERY.clone().lerp(MIXED, cloudy * 0.7), lerp(CLEAR, 0.75, cloudy), WATERY);
      this.beaker.clip(lift > 0.05 ? origin.y + SPOUT.y : null);
      if (this.swirl > 0.1) this.beaker.disturb(this.swirl);
      this.beaker.update(dt, ml / 50, 0);
      this.pile.material.color.copy(tone);
      this.pile.scale.set(1, Math.max(0.001, 0.26 * (solids / 3) * (1 - 0.35 * this.swirl) * (1 - pouring)), 1);
      this.pile.visible = pouring < 0.98;
      const surface = origin.y + this.beaker.surfaceY * k;
      bubbling = this.fizz;
      if (bubbling > 0.02) {
        this.bubbles.show(new THREE.Vector3(origin.x, origin.y + 0.2, Z), 0.5, Math.max(0.05, surface - origin.y - 0.2), this.time, bubbling);
      }
      if (filtering && pouring > 0.02 && pouring < 0.97) {
        this.stream.show(new THREE.Vector3(origin.x + SPOUT.x, origin.y + SPOUT.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, WATERY, 0.5, this.time);
      } else if (!filtering) this.pourInto(0, surface, mix);
    }

    // Filtración
    const filtered = !inBeaker;
    const shown = filtered || (filtering && p > 0.02);
    this.filterStand.visible = mix.hasFunnel || (filtering && p > 0.02);
    this.collector.group.visible = shown;
    this.residue.visible = filtered || pouring > 0.05;
    this.residue.material.color.copy(tone);
    this.residue.visible &&= mix.sandG === null && solids > 0;
    const size = Math.cbrt((solids / 2.2) * (filtered ? 1 : pouring));
    this.residue.scale.setScalar(Math.max(0.001, size));
    // Al usar ácido o agua sobre el papel se recoge en otro vaso, para no ensuciar el filtrado.
    const waste = Math.min(45, mix.paperAcidMl + Math.max(mix.washMl, mix.rinsed * WATER_ML));
    const collected = waste > 0 ? waste : filtered ? mix.solutionMl - (mix.hasCapsule ? 5 : 0) : mix.solutionMl * smoothstep(p, 0.45, 1);
    this.collector.setLiquid(WATERY, CLEAR + 0.08, WATERY);
    this.collector.update(dt, shown ? collected / 50 : 0, 0);
    if (filtered) {
      this.pourInto(FUNNEL_X, origin.y + FUNNEL_Y + 0.78, mix);
      if (this.fizz > 0.02) {
        bubbling = this.fizz;
        this.bubbles.show(new THREE.Vector3(origin.x + FUNNEL_X, origin.y + FUNNEL_Y + 0.66, Z), 0.24, 0.34, this.time, bubbling);
      }
    }
    const boiling = using('mechero') && mix.heat > 0.12 && mix.heat < 1;
    const jumping = using('mechero') && mix.mode === 'avanzado' && mix.heat > OVERHEAT;
    if (boiling || jumping) {
      bubbling = jumping ? 0.5 : 0.7;
      const at = this.capsule.position.clone();
      at.y += jumping ? 0 : 0.02;
      this.bubbles.show(at, 0.24, jumping ? 0.5 : 0.1, this.time, bubbling);
    }
    if (bubbling <= 0.02) this.bubbles.mesh.visible = false;
    const dripping = (filtering && p > 0.45) || (filtered && (using('piceta') || using('acido')));
    if (dripping) {
      const t = (this.time * 2.6) % 1;
      const from = origin.y + FUNNEL_Y - 0.04;
      this.droplet.visible = true;
      this.droplet.position.set(origin.x + FUNNEL_X, lerp(from, origin.y + this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    }

    // Evaporación
    const dry = smoothstep(mix.heat, 0.15, 1);
    this.tripod.visible = this.capsule.visible = mix.hasCapsule;
    this.aliquot.visible = dry < 0.99;
    this.aliquot.scale.setScalar(lerp(1, 0.62, dry));
    this.aliquot.position.y = lerp(0.27, 0.12, dry);
    this.crust.visible = dry > 0.5;
    this.crust.scale.setScalar(Math.max(0.01, smoothstep(dry, 0.5, 1)));
    this.flame.visible = using('mechero');
    this.flame.scale.set(1, 0.9 + 0.1 * Math.sin(this.time * 31) + 0.06 * Math.sin(this.time * 47), 1);

    const arena = this.products.find((product) => product.id === 'arena')!.object;
    arena.visible = mix.sandG !== null;
    this.heap.material.color.copy(tone);
    this.heap.scale.setScalar(Math.cbrt(Math.max(solids, 0.01) / 1.5));
  }

  /** Chorro de la piceta o del frasco de ácido. */
  private pourInto(x: number, toY: number, mix: Mixture): void {
    if (mix.active === 'piceta') this.squirt('piceta', x, toY);
    const mouth = mix.active === 'acido' && this.mouth('acido', x);
    if (mouth) this.stream.show(mouth, toY, -0.3, WATERY, 0.45, this.time);
  }
}
