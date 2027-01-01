import * as THREE from 'three';
import {
  BEAKER_SCALE, buildFunnelStand, buildWatchGlass, CLEAR, COLLECTOR_SCALE, fillFunnel, FUNNEL_SIZE, FUNNEL_X, FUNNEL_Y, grains,
  overFunnel, type Pose, type Solid, SPOUT, type Tool, WATERY, WorkBench, Z,
} from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { balance } from './practice';
import { Beaker, Bottle, buildDrop, glassShell, mesh, v2 } from './glassware';
import {
  DROPS, type InstrumentId, isReagent, OUTCOMES, plateName, type Precipitation, type ReagentId, REAGENTS, RACKS, REACTIONS, WASH_ML,
} from './precipitation';

const BEAKER_X = 0.5;
/** Tubos con filtrado: centro, separación y alto. */
const TUBES = { x: 1.12, gap: 0.56, height: 1, radius: 0.16 };
/** Luna de reloj con el sólido, entre el filtrado y los tubos. */
const HEAP = { x: -0.06, z: 0.85 };
/** El tercer tubo no recibe nada: sirve para comparar. */
const DROPPED: ReagentId[] = ['yoduro', 'plomo'];
const BLUE = new THREE.Color(0x3d8fe0);

const { smoothstep, lerp } = THREE.MathUtils;

interface Tube { liquid: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; sediment: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> }

const tubeX = (i: number) => TUBES.x + (i - 1) * TUBES.gap;

export class PrecipLab extends WorkBench<Precipitation> {
  private readonly beaker = new Beaker();
  private readonly collector = new Beaker();
  private readonly stand = buildFunnelStand();
  private readonly residue: Solid;
  private readonly heap: Solid;
  private readonly sediment: Solid;
  private readonly tubeRack = new THREE.Group();
  private readonly tubes: Tube[] = [];
  private readonly droplet = buildDrop(WATERY);
  /** Qué tan turbia se ve la mezcla. */
  private cloud = 0;

  constructor(renderer: THREE.WebGLRenderer, practice: () => Precipitation) {
    super(renderer, practice, OUTCOMES.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    for (const id of new Set<InstrumentId>([...RACKS.basico, ...RACKS.avanzado])) {
      if (isReagent(id)) {
        const color = id === 'cobre' ? BLUE : new THREE.Color(0xdfe6ea);
        this.addBottle(id, new Bottle({ label: REAGENTS[id].formula, color, opacity: id === 'cobre' ? 0.75 : 0.35, plastic: false }), plateName(id));
      } else if (id !== 'vaso') this.addEquipment(id, id, plateName(id), id === 'estufa' ? 'retira' : undefined);
    }
    this.addTool({ id: 'vaso', object: this.beaker.group, middle: 0.6, scale: BEAKER_SCALE, heldScale: 0.95 });

    const texture = grains();
    const funnel = buildEquipment('embudo', FUNNEL_SIZE);
    funnel.object.position.set(FUNNEL_X, FUNNEL_Y + FUNNEL_SIZE / 2, Z);
    this.residue = fillFunnel(funnel.object, texture);
    const watch = buildWatchGlass(texture);
    this.heap = watch.heap;
    // Sólido que se va asentando en el vaso.
    this.sediment = new THREE.Mesh(
      new THREE.LatheGeometry(v2([[0.5, 0], [0.49, 0.5], [0.3, 0.9], [0, 1]]), 48), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
    this.sediment.position.y = 0.06;
    this.beaker.group.add(this.sediment);

    this.collector.group.scale.setScalar(COLLECTOR_SCALE);
    this.buildTubes();
    this.addProduct({ id: 'precipitado', object: watch.object, bench: new THREE.Vector3(HEAP.x, 0, HEAP.z), base: 0, middle: 0.1, scale: 1, storedScale: 1.2 });
    this.addProduct({ id: 'filtrado', object: this.collector.group, bench: new THREE.Vector3(FUNNEL_X, 0, Z), base: 0, middle: 0.4, scale: COLLECTOR_SCALE, storedScale: 0.5 });
    this.bench.add(this.stand, funnel.object, this.tubeRack);
    this.scene.add(this.droplet);
  }

  private buildTubes(): void {
    const metal = new THREE.MeshStandardMaterial({ color: 0xaeb4bd, metalness: 0.8, roughness: 0.35 });
    const { radius, height, gap } = TUBES;
    const bar = (y: number, z: number) => {
      const m = mesh(new THREE.BoxGeometry(gap * 3, 0.035, 0.03), metal);
      m.position.set(TUBES.x, y, z);
      m.castShadow = true;
      this.tubeRack.add(m);
    };
    for (const z of [-radius - 0.03, radius + 0.03]) { bar(0.03, z); bar(height * 0.62, z); }
    for (const side of [-1, 1]) {
      const m = mesh(new THREE.BoxGeometry(0.03, height * 0.62, radius * 2 + 0.09), metal);
      m.position.set(TUBES.x + side * gap * 1.5, height * 0.31 + 0.015, 0);
      this.tubeRack.add(m);
    }
    const wall = [[0, 0], [radius * 0.6, 0.02], [radius * 0.92, 0.07], [radius, 0.13], [radius, height - 0.03], [radius * 1.18, height], [radius * 1.1, height + 0.005], [radius * 0.9, height - 0.03]];
    ['+\u00a0KI', '+\u00a0Pb(NO₃)₂', 'Sin agregar'].forEach((text, i) => {
      const tube = new THREE.Group();
      const inside = (top: number, opacity: number) => {
        const m = mesh(
          new THREE.LatheGeometry(v2([[0, 0.02], [radius * 0.55, 0.035], [radius * 0.86, 0.08], [radius * 0.92, 0.13], [radius * 0.92, top], [0, top]]), 32),
          new THREE.MeshStandardMaterial({ color: WATERY, transparent: true, opacity, roughness: 0.15 }), 3) as Tube['liquid'];
        tube.add(m);
        return m;
      };
      const liquid = inside(0.62, 0.45);
      const sediment = inside(0.26, 1);
      tube.add(...glassShell(new THREE.LatheGeometry(v2(wall), 40)));
      tube.position.set(tubeX(i), 0.04, 0);
      const plate = buildPlate(text, 1.25, 0.5);
      plate.scale.setScalar(0.42);
      plate.position.set(tubeX(i), 0.14, radius + 0.06);
      plate.renderOrder = 7;
      this.tubeRack.add(tube, plate);
      this.tubes.push({ liquid, sediment });
    });
    this.tubeRack.position.z = Z;
  }

  protected home(tool: Tool, practice: Precipitation): number | 'mesa' | null {
    if (tool.id === 'vaso') return practice.filtered ? null : 'mesa';
    const index = RACKS[practice.mode].indexOf(tool.id as InstrumentId);
    return index < 0 ? null : index;
  }

  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(BEAKER_X, 0, Z); }

  protected targetX(tool: string | null): number {
    const { filtered, mode } = this.practice();
    if (tool === 'vaso') return FUNNEL_X;
    if (!filtered) return BEAKER_X;
    return mode === 'avanzado' && tool && isReagent(tool as InstrumentId) ? TUBES.x : FUNNEL_X;
  }

  protected pose(tool: Tool, practice: Precipitation, active: boolean): Pose | null {
    if (!active) return null;
    const id = tool.id as InstrumentId;
    if (isReagent(id)) {
      return practice.filtered ? this.on(tubeX(DROPPED.indexOf(id)) + 0.43, 1.34, 1.72, 0.75) : this.on(BEAKER_X + 0.56, 1.2 * BEAKER_SCALE + 0.3, 1.78);
    }
    switch (id) {
      case 'vaso': {
        const { x, y, tilt, scale } = overFunnel(1, practice.filter, BEAKER_X);
        return this.on(x, y, tilt, scale);
      }
      case 'piceta': return this.on(FUNNEL_X + 0.45, FUNNEL_Y + FUNNEL_SIZE - 0.02, 0.12);
      case 'bagueta': return this.stirPose(BEAKER_X);
      case 'estufa': return this.on(FUNNEL_X, 0.66, 0, 1.25, 0.95);
      default: return null;
    }
  }

  protected updateBench(practice: Precipitation, dt: number): void {
    const { reaction, filter, filtered, active } = practice;
    const advanced = practice.mode === 'avanzado';
    const origin = this.bench.position;
    const tone = new THREE.Color(reaction.color);
    this.droplet.visible = false;

    // Vaso: el sólido aparece al juntarse los dos reactivos y luego se asienta un poco.
    // Precipita apenas se tocan: el color llega antes de terminar de verter.
    this.cloud += ((practice.mixed ? 1 : 0) - this.cloud) * (1 - Math.exp(-dt * 3));
    const blue = practice.ml('cobre') > 0 ? 1 - this.cloud : 0;
    const clear = WATERY.clone().lerp(BLUE, blue * 0.8);
    const beaker = this.beaker.group;
    if (beaker.visible) {
      const pouring = active === 'vaso' && beaker.rotation.z > 0.85;
      this.beaker.setLiquid(clear.clone().lerp(tone, this.cloud), lerp(CLEAR + blue * 0.25, 0.93, this.cloud), WATERY);
      this.beaker.clip(beaker.rotation.z > 0.1 ? beaker.position.y + this.spoutHeight(beaker) : null);
      if (this.swirl > 0.1) this.beaker.disturb(this.swirl);
      this.beaker.update(dt, (practice.solutionMl * (1 - filter)) / 50, 0);
      this.sediment.visible = this.cloud > 0.05 && filter < 0.98;
      this.sediment.material.color.copy(tone);
      this.sediment.scale.set(1, 0.16 * this.cloud * (1 - 0.5 * this.swirl) * (1 - filter), 1);
      if (pouring && filter < 0.98) {
        this.stream.show(new THREE.Vector3(origin.x + SPOUT.x, origin.y + SPOUT.y, Z), origin.y + FUNNEL_Y + 0.62, -0.2, tone, 0.85, this.time);
      }
      const mouth = active && isReagent(active) && this.mouth(active, BEAKER_X);
      if (mouth) {
        const copper = active === 'cobre';
        this.stream.show(mouth, origin.y + this.beaker.surfaceY * beaker.scale.y, -0.3, copper ? BLUE : WATERY, copper ? 0.7 : 0.45, this.time);
      }
    }

    // Papel, sólido retenido y filtrado.
    const removed = advanced ? practice.massG !== null : filtered;
    this.residue.visible = filter > 0.05 && !removed;
    this.residue.material.color.copy(tone);
    // Entre el papel y el vidrio le llega poca luz.
    this.residue.material.emissive.copy(tone).multiplyScalar(0.35);
    // Más sólido cuanto más reaccionó.
    const amount = Math.cbrt(Math.min(1.6, balance(...practice.reactants).extent / 4));
    this.residue.scale.setScalar(Math.max(0.001, 0.9 * Math.min(1, amount) * Math.cbrt(filter)));
    this.products[0].object.visible = removed;
    this.heap.material.color.copy(tone);
    this.heap.scale.setScalar(Math.max(0.3, amount));
    const shared = advanced && filtered ? 6 : 0;
    // Si sobró CuSO₄, el filtrado sale azul.
    const tint = practice.excess === 'cobre' ? 0.5 : 0;
    this.collector.setLiquid(WATERY.clone().lerp(BLUE, tint), CLEAR + 0.08 + tint * 0.3, WATERY);
    this.collector.update(dt, (practice.solutionMl * filter - shared + practice.washMl) / 50, 0);
    if (active === 'piceta') this.squirt('piceta', FUNNEL_X, origin.y + FUNNEL_Y + 0.78);
    if ((active === 'vaso' && filter > 0.08) || (active === 'piceta' && practice.washMl < WASH_ML)) {
      const t = (this.time * 2.6) % 1;
      this.droplet.visible = true;
      this.droplet.position.set(origin.x + FUNNEL_X, lerp(origin.y + FUNNEL_Y - 0.04, origin.y + this.collector.surfaceY * COLLECTOR_SCALE, t * t), Z);
    }

    // Tubos con filtrado: se pone amarillo el que recibe el reactivo que se había acabado.
    this.tubeRack.visible = advanced && filtered;
    if (!this.tubeRack.visible) return;
    const lead = new THREE.Color(REACTIONS[0].color);
    this.tubes.forEach(({ liquid, sediment }, i) => {
      const id = DROPPED[i];
      const t = id && practice.turns(id) ? smoothstep((practice.drops.get(id) ?? 0) / DROPS, 0.15, 1) : 0;
      liquid.material.color.lerpColors(WATERY, lead, t);
      liquid.material.opacity = lerp(0.45, 0.92, t);
      sediment.visible = t > 0.3;
      sediment.material.color.copy(lead);
    });
    const index = DROPPED.indexOf(active as ReagentId);
    if (index >= 0 && this.mouth(active!, tubeX(index))) {
      const t = ((practice.drops.get(active as ReagentId) ?? 0) * 1) % 1;
      this.droplet.visible = true;
      this.droplet.position.set(origin.x + tubeX(index), origin.y + lerp(1.28, 0.66, t * t), Z);
    }
  }

  /** Altura del pico respecto del origen del vaso inclinado: ahí queda el nivel del líquido al verter. */
  private spoutHeight({ rotation, scale }: THREE.Group): number {
    return (-0.68 * Math.sin(rotation.z) + 1.2 * Math.cos(rotation.z)) * scale.y;
  }
}
