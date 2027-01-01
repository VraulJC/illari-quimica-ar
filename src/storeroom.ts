import * as THREE from 'three';
import { buildEquipment, buildPlate } from './equipment';
import { bringForward, buildShelf, setupLight } from './glassware';
import { MATERIALS, type Sorting } from './materials';
import { Stage, type Frame } from './stage';

const COLUMN = 1.32;
const SIZE = 1;
const DEPTH = 0.9;
const FRONT = 1.1;
const PLATE = { width: 1.25, height: 0.38, z: DEPTH / 2 + 0.02 };
/** Alturas dentro de cada estante: la tabla del desorden y la de los nombres. */
const MESS_ROWS = [1.2, 0];
const RACK_ROWS = [1.9, 0.39];
const MESS_HEIGHT = 2.3;
const RACK_HEIGHT = 2.97;
const HELD_SCALE = 1.3;
/** Con el dedo, el material se ve un poco más arriba para que la mano no lo tape. */
const TOUCH_LIFT = 0.45;

const PLAIN = new THREE.Color(0xffffff);
const LIT = new THREE.Color(0xe3a43c);
const RIGHT = new THREE.Color(0x86dc9a);
const WRONG = new THREE.Color(0xff9a8c);

interface Item {
  id: string;
  object: THREE.Group;
  width: number;
  height: number;
  /** Lugar en el desorden. */
  x: number;
  row: number;
  z: number;
  angle: number;
}

interface Slot { id: string; x: number; row: number; plate: ReturnType<typeof buildPlate> }

export class Storeroom extends Stage {
  private readonly mess = new THREE.Group();
  private readonly rack = new THREE.Group();
  private readonly items = new Map<string, Item>();
  private slots: Slot[] = [];
  private held: { item: Item; x: number; y: number; touch: boolean } | null = null;
  private filled: Sorting['slots'] | null = null;
  private time = 0;

  constructor(renderer: THREE.WebGLRenderer, private readonly sorting: () => Sorting) {
    super(renderer, FRONT);
    setupLight(renderer, this.scene, 0, 4.4);
    for (const [parent, rows, height] of [
      [this.mess, MESS_ROWS, MESS_HEIGHT], [this.rack, RACK_ROWS, RACK_HEIGHT],
    ] as const) {
      // Fondo oscuro: sin él, el vidrio no se distingue si la cámara mira una pared clara.
      const back = new THREE.Mesh(
        new THREE.PlaneGeometry(COLUMN * 3, height),
        new THREE.MeshBasicMaterial({ color: 0x14225a, transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false }));
      back.position.set(0, height / 2 - (parent === this.mess ? 0.09 : 0), -DEPTH / 2);
      back.renderOrder = -1;
      parent.add(back);
      for (const y of rows) {
        const shelf = buildShelf(COLUMN * 3, DEPTH);
        shelf.position.y = y - 0.045;
        parent.add(shelf);
      }
      this.scene.add(parent);
    }
    for (const { id } of MATERIALS) {
      const { object, width, height } = buildEquipment(id, SIZE);
      object.visible = false;
      this.items.set(id, { id, object, width, height, x: 0, row: 0, z: 0, angle: 0 });
      this.scene.add(object);
    }
  }

  /** Un estante sobre otro, o lado a lado si así se ve más grande. */
  protected frame(width: number, height: number): Frame {
    const gap = 0.12;
    const stacked = { width: COLUMN * 3 + 0.12, height: MESS_HEIGHT + RACK_HEIGHT + gap };
    const beside = { width: COLUMN * 6 + 0.4, height: RACK_HEIGHT };
    const scale = (f: typeof stacked) => Math.min(width / f.width, height / f.height);
    if (scale(stacked) >= scale(beside)) {
      this.rack.position.set(0, -stacked.height / 2, 0);
      this.mess.position.set(0, -stacked.height / 2 + RACK_HEIGHT + gap, 0);
      return { width: stacked.width, bottom: -stacked.height / 2, top: stacked.height / 2 };
    }
    const x = COLUMN * 1.5 + 0.1;
    this.rack.position.set(x, -beside.height / 2, 0);
    this.mess.position.set(-x, -beside.height / 2 + 0.3, 0);
    return { width: beside.width, bottom: -beside.height / 2, top: beside.height / 2 };
  }

  /** Reparte los materiales y los nombres de la ronda. */
  private fill(): void {
    const { mess, slots, placed } = this.sorting();
    this.filled = slots;
    this.held = null;
    for (const { plate } of this.slots) {
      plate.removeFromParent();
      plate.geometry.dispose();
      plate.material.map?.dispose();
      plate.material.dispose();
    }
    this.slots = slots.map(({ id, name }, i) => {
      const plate = buildPlate(name, PLATE.width, PLATE.height);
      const slot = { id, x: (i % 3 - 1) * COLUMN, row: RACK_ROWS[Math.floor(i / 3)], plate };
      plate.position.set(slot.x, slot.row - PLATE.height / 2, PLATE.z);
      this.rack.add(plate);
      return slot;
    });
    for (const item of this.items.values()) item.object.visible = false;
    mess.forEach(({ id }, i) => {
      const item = this.items.get(id)!;
      const flip = Math.random() < 0.5 ? 1 : -1;
      const slim = item.width < 0.3 && item.height > 0.9;
      // De pie, volcado o de cabeza; lo delgado, recostado o echado.
      const poses = slim ? [1.5, 0.55, 1.3] : [0.17, 1.57, 3.14, 1.5];
      item.angle = flip * poses[i % poses.length];
      item.x = (i % 3 - 1) * COLUMN + (Math.random() - 0.5) * 0.42;
      item.row = MESS_ROWS[Math.floor(i / 3)];
      item.z = (Math.random() - 0.5) * 0.3;
      item.object.visible = !placed.has(id);
      item.object.position.copy(this.home(item));
      item.object.rotation.set(0, 0, item.angle);
      item.object.scale.setScalar(1);
    });
  }

  private home(item: Item): THREE.Vector3 {
    const rise = Math.abs(Math.cos(item.angle)) * item.height / 2 + Math.abs(Math.sin(item.angle)) * item.width / 2;
    return new THREE.Vector3(item.x, item.row + rise, item.z).add(this.mess.position);
  }

  private seat(slot: Slot, item: Item): THREE.Vector3 {
    return new THREE.Vector3(slot.x, slot.row + item.height / 2, 0.05).add(this.rack.position);
  }

  /** Acepta un material o `nombre:<id>` para la placa. */
  protected position(id: string): THREE.Vector3 | null {
    const slot = this.slots.find((s) => `nombre:${s.id}` === id);
    if (slot) return new THREE.Vector3(slot.x, slot.row + SIZE / 2, 0).add(this.rack.position);
    return this.items.get(id)?.object.position ?? null;
  }

  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const sorting = this.sorting();
    if (sorting.phase !== 'ordenar') return null;
    const unit = this.toScreen(new THREE.Vector3(COLUMN, 0, 0)).x - this.toScreen(new THREE.Vector3()).x;
    let reach = unit * 0.62;
    let nearest: Item | null = null;
    for (const { id } of sorting.mess) {
      if (!sorting.canMove(id)) continue;
      const p = this.screenPosition(id)!;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < reach) { reach = d; nearest = this.items.get(id)!; }
    }
    if (!nearest) return null;
    this.held = { item: nearest, x, y, touch: roll === null };
    return nearest.id;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number): void {
    if (this.held) Object.assign(this.held, { x, y });
  }

  /** Nombre disponible sobre el que está lo que se lleva en la mano. */
  private target(): Slot | null {
    if (!this.held) return null;
    const p = this.toWorld(this.held.x, this.held.y, 0.2).sub(this.rack.position);
    const sorting = this.sorting();
    return this.slots.find((s) => (sorting.mode === 'avanzado' || !sorting.occupant(s.id)) && Math.abs(p.x - s.x) < COLUMN / 2
      && p.y > s.row - PLATE.height && p.y < s.row + SIZE - 0.05) ?? null;
  }

  drop(): void {
    if (!this.held) return;
    const { id } = this.held.item;
    const slot = this.target();
    if (slot) this.sorting().place(id, slot.id);
    else this.sorting().remove(id);
    this.release();
  }

  release(): void { this.held = null; }

  update(dt: number): void {
    this.time += dt;
    const sorting = this.sorting();
    if (sorting.slots !== this.filled) this.fill();
    const ease = 1 - Math.exp(-dt * 11);
    for (const { id } of sorting.mess) {
      const item = this.items.get(id)!;
      const { object } = item;
      const held = this.held?.item === item ? this.held : null;
      const place = sorting.corrected ? id : sorting.placed.get(id);
      const slot = place ? this.slots.find((s) => s.id === place)! : null;
      const goal = held ? this.toWorld(held.x, held.y) : slot ? this.seat(slot, item) : this.home(item);
      if (held?.touch) goal.y += TOUCH_LIFT;
      object.position.lerp(goal, ease);
      object.rotation.z += ((held || slot ? 0 : item.angle) - object.rotation.z) * ease;
      object.scale.setScalar(object.scale.x + ((held ? HELD_SCALE : 1) - object.scale.x) * ease);
      bringForward(object, object.position.z > 0.35);
    }
    const over = this.target();
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    for (const slot of this.slots) {
      const lit = slot === over ? 1 : slot.id === sorting.reveal ? 0.35 + 0.65 * pulse : 0;
      const { color } = slot.plate.material;
      if (sorting.mode === 'avanzado' && sorting.phase === 'ordenado') {
        color.copy(sorting.corrected || sorting.placed.get(slot.id) === slot.id ? RIGHT : WRONG);
      } else color.lerpColors(PLAIN, LIT, lit);
    }
    this.render(dt);
  }
}
