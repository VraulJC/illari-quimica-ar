import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { universalIndicator, type RGB } from './chemistry';
import { wrapAngle } from './gestures';
import { DROPS, SUBSTANCES, TARGET_ML, type Level1 } from './level1';

const PLANE_Z = 0.9;
const BEAKER = { x: 0.35, radius: 0.55, height: 1.15 };
const SHELVES = [3.05, 1.95];
const COLUMNS = [-1.3, 0, 1.3];
const BOTTLE_HALF = 0.42;
const POUR_ANGLE = (50 * Math.PI) / 180;
const POUR_ML_PER_S = 28;
const DROP_EVERY_S = 0.45;
const DROPPER_ID = 'gotero';
/** Zona que debe quedar visible, en unidades de la escena. */
const FRAME = { width: 4.1, bottom: -0.15, top: 4.05 };

const toColor = ([r, g, b]: RGB) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

interface Item {
  id: string;
  object: THREE.Group;
  home: THREE.Vector3;
  color: THREE.Color;
  tag: THREE.Object3D | undefined;
}

interface Held {
  item: Item;
  target: THREE.Vector3;
  /** Giro de la mano al agarrar. null = control táctil, que vierte solo. */
  startRoll: number | null;
  roll: number;
}

interface Bubble { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>; speed: number; phase: number; life: number }

export interface Insets { top: number; right: number; bottom: number }

export class Lab {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  private readonly items: Item[] = [];
  /** Sin iluminación, para que su color coincida con el de la escala de pH. */
  private readonly liquid: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private readonly stream: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly drop: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PLANE_Z);
  private held: Held | null = null;
  private dropTimer = 0;
  private shownLevel = 0;
  private readonly shownColor = new THREE.Color();
  private readonly bubbles: Bubble[] = [];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement, private readonly level: () => Level1) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight(0xfff0dc, 1.1);
    key.position.set(-2, 5, 5);
    this.scene.add(key);

    this.buildFurniture();
    SUBSTANCES.forEach((s, i) => {
      const home = new THREE.Vector3(COLUMNS[i % 3], SHELVES[Math.floor(i / 3)] + BOTTLE_HALF, 0);
      this.addItem(s.id, buildBottle(s.id, s.label, toColor(s.color)), home, toColor(s.color));
    });
    this.addItem(DROPPER_ID, buildDropper(), new THREE.Vector3(-1.25, 0.62, PLANE_Z), toColor([60, 130, 70]));

    this.liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(BEAKER.radius - 0.05, BEAKER.radius - 0.05, 1, 40),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.94 }),
    );
    this.stream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.025, 1, 10),
      new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.85, roughness: 0.1 }),
    );
    this.drop = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 14, 10),
      new THREE.MeshStandardMaterial({ color: toColor([40, 120, 60]), roughness: 0.1 }),
    );
    this.stream.visible = this.drop.visible = false;
    this.scene.add(this.liquid, this.stream, this.drop);
  }

  private addItem(id: string, object: THREE.Group, home: THREE.Vector3, color: THREE.Color): void {
    object.position.copy(home);
    this.scene.add(object);
    this.items.push({ id, object, home, color, tag: object.getObjectByName('etiqueta') });
  }

  private buildFurniture(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 });
    for (const y of SHELVES) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.09, 0.75), wood);
      shelf.position.set(0, y - 0.045, 0);
      this.scene.add(shelf);
    }
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 0.12, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xe9e6ee, roughness: 0.35 }),
    );
    table.position.set(0, -0.06, PLANE_Z);
    this.scene.add(table);

    const glass = glassMaterial();
    const r = BEAKER.radius;
    const beaker = new THREE.Mesh(
      new THREE.LatheGeometry(
        [[0, 0.02], [r - 0.06, 0.02], [r, 0.08], [r, BEAKER.height], [r + 0.06, BEAKER.height + 0.05]]
          .map(([x, y]) => new THREE.Vector2(x, y)), 48),
      glass,
    );
    beaker.position.set(BEAKER.x, 0, PLANE_Z);
    beaker.renderOrder = 2;
    this.scene.add(beaker);

    const ink = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 1; i <= 5; i++) {
      const mark = new THREE.Mesh(new THREE.BoxGeometry(i === 5 ? 0.3 : 0.16, 0.018, 0.005), ink);
      mark.position.set(BEAKER.x - 0.12, 0.06 + this.heightFor(i * 10), PLANE_Z + r + 0.01);
      this.scene.add(mark);
    }
  }

  private heightFor(ml: number): number {
    return (ml / TARGET_ML) * BEAKER.height * 0.72;
  }

  resize(width: number, height: number, insets: Insets): void {
    this.renderer.setSize(width, height, false);
    const freeW = width - insets.right;
    const freeH = height - insets.top - insets.bottom;
    const frameH = FRAME.top - FRAME.bottom;
    const unitsPerPixel = Math.max(FRAME.width / freeW, frameH / freeH);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = width / height;
    this.camera.position.set(0, FRAME.bottom + frameH / 2, PLANE_Z + (unitsPerPixel * height) / (2 * tan));
    this.camera.setViewOffset(
      width, height, insets.right / 2, (insets.bottom - insets.top) / 2, width, height,
    );
    this.camera.updateMatrixWorld();
  }

  private pointer(x: number, y: number): THREE.Vector2 {
    return new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
  }

  private toWorld(x: number, y: number): THREE.Vector3 {
    this.raycaster.setFromCamera(this.pointer(x, y), this.camera);
    return this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3()) ?? new THREE.Vector3();
  }

  /** Posición en pantalla de un objeto. */
  screenPosition(id: string): { x: number; y: number } | null {
    const item = this.items.find((i) => i.id === id);
    if (!item) return null;
    const p = item.object.position.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  private usable(id: string): boolean {
    const level = this.level();
    return id === DROPPER_ID ? level.phase === 'indicador' : level.canPour(id);
  }

  /** Agarra el objeto más cercano al punto. Devuelve su id, o null si no hay ninguno cerca. */
  grab(x: number, y: number, roll: number | null): string | null {
    this.release();
    const a = this.screenPosition(SUBSTANCES[0].id)!;
    const b = this.screenPosition(SUBSTANCES[1].id)!;
    let reach = Math.abs(b.x - a.x) * 0.55;
    let nearest: Item | null = null;
    for (const item of this.items) {
      const p = this.screenPosition(item.id)!;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < reach) { reach = d; nearest = item; }
    }
    if (!nearest) return null;
    if (this.usable(nearest.id)) {
      this.held = { item: nearest, target: this.toWorld(x, y), startRoll: roll, roll: 0 };
      this.dropTimer = 0;
    }
    return nearest.id;
  }

  get holding(): boolean { return this.held !== null; }

  move(x: number, y: number, roll: number | null): void {
    if (!this.held) return;
    this.held.target = this.toWorld(x, y);
    if (roll !== null && this.held.startRoll !== null) {
      this.held.roll = wrapAngle(roll - this.held.startRoll);
    }
  }

  release(): void { this.held = null; }

  update(dt: number, callbacks: { onPour(id: string, ml: number): void; onDrop(): void }): void {
    const ease = 1 - Math.exp(-dt * 14);
    this.stream.visible = false;
    this.drop.visible = false;
    if (this.held && !this.usable(this.held.item.id)) this.release();

    for (const item of this.items) {
      const held = this.held?.item === item ? this.held : null;
      let tilt = 0;
      const goal = item.home.clone();
      if (held) {
        goal.copy(held.target);
        goal.y = Math.max(goal.y, 0.5);
        const near = Math.abs(goal.x - BEAKER.x) < 1.15 && goal.y > BEAKER.height * 0.75 && goal.y < 2.9;
        if (item.id === DROPPER_ID) {
          if (near) goal.set(BEAKER.x, BEAKER.height + 0.75, PLANE_Z);
        } else {
          // rotation.z positivo es antihorario; una mano que gira a la derecha inclina a la derecha.
          const side = held.startRoll === null ? (goal.x <= BEAKER.x ? 1 : -1) : Math.sign(held.roll) || 1;
          tilt = held.startRoll === null ? (near ? 1.75 * side : 0) : THREE.MathUtils.clamp(held.roll * 1.5, -1.9, 1.9);
          if (near && Math.abs(tilt) > POUR_ANGLE * 0.6) {
            goal.set(BEAKER.x - side * (BOTTLE_HALF + 0.12), BEAKER.height + 0.5, PLANE_Z);
          }
        }
      }
      item.object.position.lerp(goal, ease);
      item.object.rotation.z += (-tilt - item.object.rotation.z) * ease;
      const wanted = this.usable(item.id);
      item.object.scale.setScalar(THREE.MathUtils.lerp(item.object.scale.x, held ? 1.08 : wanted ? 1 : 0.86, ease));

      if (item.tag instanceof THREE.Mesh) item.tag.material.opacity = this.level().tested.includes(item.id) ? 0.4 : 1;
      if (held) this.transfer(item, dt, callbacks);
    }
    this.updateLiquid(dt);
    this.updateBubbles(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private transfer(item: Item, dt: number, { onPour, onDrop }: Parameters<Lab['update']>[1]): void {
    const surface = 0.06 + this.shownLevel;
    if (item.id === DROPPER_ID) {
      const over = Math.abs(item.object.position.x - BEAKER.x) < 0.2 && item.object.position.y > BEAKER.height + 0.55;
      if (!over) { this.dropTimer = 0; return; }
      this.dropTimer += dt;
      const t = Math.min(1, this.dropTimer / DROP_EVERY_S);
      const tip = item.object.position.y - 0.55;
      this.drop.visible = true;
      this.drop.position.set(BEAKER.x, tip + (surface - tip) * t * t, PLANE_Z);
      if (t >= 1) { this.dropTimer = 0; onDrop(); }
      return;
    }
    if (Math.abs(item.object.rotation.z) < POUR_ANGLE) return;
    const mouth = item.object.localToWorld(new THREE.Vector3(0, BOTTLE_HALF + 0.02, 0));
    if (Math.abs(mouth.x - BEAKER.x) > BEAKER.radius - 0.08 || mouth.y < BEAKER.height) return;
    this.stream.visible = true;
    this.stream.material.color.copy(item.color);
    this.stream.scale.y = mouth.y - surface;
    this.stream.position.set(mouth.x, (mouth.y + surface) / 2, PLANE_Z);
    onPour(item.id, POUR_ML_PER_S * dt);
  }

  /** Burbujas que suben desde el vaso, del color del líquido. */
  bubble(count: number): void {
    if (this.calm) return;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(BUBBLE, new THREE.MeshStandardMaterial({ color: this.shownColor, transparent: true, roughness: 0.1 }));
      mesh.scale.setScalar(0.4 + Math.random());
      mesh.position.set(
        BEAKER.x + (Math.random() - 0.5) * 0.8, 0.1 + this.shownLevel * Math.random(), PLANE_Z + 0.5 * Math.random());
      this.scene.add(mesh);
      this.bubbles.push({ mesh, speed: 0.7 + Math.random() * 1.1, phase: Math.random() * 6, life: 1.6 + Math.random() });
    }
  }

  private updateBubbles(dt: number): void {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life -= dt;
      b.mesh.position.y += b.speed * dt;
      b.mesh.position.x += Math.sin(b.life * 5 + b.phase) * 0.25 * dt;
      b.mesh.material.opacity = Math.min(0.9, b.life * 1.5);
      if (b.life > 0) continue;
      this.scene.remove(b.mesh);
      b.mesh.material.dispose();
      this.bubbles.splice(i, 1);
    }
  }

  private updateLiquid(dt: number): void {
    const level = this.level();
    const ease = 1 - Math.exp(-dt * 6);
    this.shownLevel += (this.heightFor(level.volume) - this.shownLevel) * ease;
    this.liquid.visible = this.shownLevel > 0.012;
    this.liquid.scale.y = Math.max(0.001, this.shownLevel);
    this.liquid.position.set(BEAKER.x, 0.06 + this.shownLevel / 2, PLANE_Z);
    if (level.current) {
      const goal = toColor(level.current.color)
        .lerp(toColor(universalIndicator(level.current.pH)), level.drops / DROPS);
      if (level.volume < 2) this.shownColor.copy(goal);
      else this.shownColor.lerp(goal, ease);
    }
    this.liquid.material.color.copy(this.shownColor);
  }
}

const BUBBLE = new THREE.SphereGeometry(0.06, 14, 10);

const glassMaterial = () =>
  new THREE.MeshStandardMaterial({
    color: 0xdcecf5, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1,
    side: THREE.DoubleSide, depthWrite: false,
  });

function buildBottle(id: string, label: string, color: THREE.Color): THREE.Group {
  const group = new THREE.Group();
  const h = BOTTLE_HALF;
  const profile = [
    [0, -h], [0.26, -h], [0.33, -h + 0.05], [0.37, -h + 0.16], [0.37, -0.06], [0.33, 0.1],
    [0.22, 0.2], [0.13, 0.25], [0.12, h - 0.05], [0.16, h],
  ];
  const lathe = (scale: number, top: number) =>
    new THREE.LatheGeometry(
      profile.filter(([, y]) => y <= top).map(([x, y]) => new THREE.Vector2(x * scale, y)), 32);
  const inner = lathe(0.92, 0.1);
  const content = new THREE.Mesh(inner, new THREE.MeshStandardMaterial({ color, roughness: 0.25, side: THREE.DoubleSide }));
  content.position.y = 0.015;
  const surface = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), content.material);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.115;
  const glass = new THREE.Mesh(lathe(1, h), glassMaterial());
  glass.renderOrder = 2;

  // Etiqueta plana y ancha para que se lea bien en un teléfono, con un dibujo encima.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d')!;
  drawSticker(ctx, id);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(0, 172, 512, 128, 60);
  ctx.fill();
  ctx.fillStyle = '#3b1650';
  let size = 84;
  do { ctx.font = `650 ${size}px "Gabarito Variable", sans-serif`; size -= 2; } while (ctx.measureText(label).width > 440);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 240);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.645),
    new THREE.MeshBasicMaterial({ map, transparent: true }),
  );
  tag.position.set(0, -0.09, 0.39);
  tag.renderOrder = 3;
  tag.name = 'etiqueta';
  group.add(content, surface, glass, tag);
  return group;
}

/** Dibujo circular de 168 px que identifica cada sustancia sin leer. */
function drawSticker(ctx: CanvasRenderingContext2D, id: string): void {
  const disc = (x: number, y: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const shape = (path: string, fill: string) => { ctx.fillStyle = fill; ctx.fill(new Path2D(path)); };
  ctx.save();
  ctx.translate(256, 84);
  if (id === 'limon') {
    disc(0, 0, 80, '#f2c300');
    disc(0, 0, 68, '#fff6c2');
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      shape('M0 -8 L20 -54 Q0 -68 -20 -54 Z', '#ffd633');
    }
  } else if (id === 'bicarbonato') {
    disc(0, 0, 80, '#f58a5b');
    shape('M-52 8 Q0 -66 52 8 Z', '#ffffff');
    shape('M-62 8 H62 Q52 54 0 54 Q-52 54 -62 8 Z', '#3b1650');
  } else if (id === 'agua') {
    disc(0, 0, 80, '#8fd3f0');
    shape('M0 -60 C10 -28 42 -8 42 22 A42 38 0 0 1 -42 22 C-42 -8 -10 -28 0 -60 Z', '#1577b8');
  } else if (id === 'soda') {
    shape('M0 -80 L84 66 Q84 78 70 78 H-70 Q-84 78 -84 66 Z', '#3b1650');
    shape('M0 -56 L64 62 H-64 Z', '#ffdb3a');
    shape('M-8 -24 H8 L5 22 H-5 Z', '#3b1650');
    disc(0, 40, 9, '#3b1650');
  } else if (id === 'vinagre') {
    disc(0, 0, 80, '#b9dd7a');
    shape('M0 60 C-62 40 -58 -22 0 -62 C58 -22 62 40 0 60 Z', '#3d8b3d');
    shape('M-4 66 L-3 -44 H3 L4 66 Z', '#dff2c0');
  } else {
    disc(0, 0, 80, '#f7b6d2');
    for (const [x, y, r] of [[-22, 14, 36], [30, -14, 27], [28, 38, 17]]) {
      disc(x, y, r, '#ffffff');
      disc(x, y, r - 6, '#d5f0fb');
      disc(x - r * 0.3, y - r * 0.35, r * 0.2, '#ffffff');
    }
  }
  ctx.restore();
}

function buildDropper(): THREE.Group {
  const group = new THREE.Group();
  const tube = new THREE.Mesh(
    new THREE.LatheGeometry(
      [[0.015, -0.55], [0.03, -0.38], [0.085, -0.28], [0.085, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 20),
    glassMaterial(),
  );
  tube.renderOrder = 2;
  const ink = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.34, 20),
    new THREE.MeshStandardMaterial({ color: toColor([40, 120, 60]), roughness: 0.2 }),
  );
  ink.position.y = -0.1;
  const bulb = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.12, 0.16, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xd9533b, roughness: 0.55 }),
  );
  bulb.position.y = 0.36;
  group.add(tube, ink, bulb);
  return group;
}
