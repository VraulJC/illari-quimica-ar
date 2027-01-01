import * as THREE from 'three';
import { drawPlate, type PlateText } from './equipment';

export interface Insets { top: number; right: number; bottom: number }

/** Zona que debe quedar visible, en unidades de la escena. */
export interface Frame { width: number; bottom: number; top: number }

const plates = document.getElementById('plates') as HTMLCanvasElement;

/** Lo que comparten las escenas que se manejan con la mano o con el dedo. */
export abstract class Stage {
  protected readonly scene = new THREE.Scene();
  protected readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  private readonly raycaster = new THREE.Raycaster();
  private slowness = 0;
  /** Segundos del cuadro que se fueron en buscar la mano: no son culpa del dibujo. */
  busy = 0;
  private drawnPlates = '';
  private size: [number, number, Insets] | null = null;

  /** `frontZ` es el plano donde se mueve lo que está en la mano. */
  constructor(protected readonly renderer: THREE.WebGLRenderer, protected readonly frontZ: number) {}

  /** Encuadre para una zona libre de ese tamaño. */
  protected abstract frame(width: number, height: number): Frame;
  /** Agarra lo más cercano al punto. Devuelve su id, o null. `roll` es null con control táctil. */
  abstract grab(x: number, y: number, roll: number | null): string | null;
  abstract move(x: number, y: number, roll: number | null): void;
  /** Suelta a propósito: abrir la mano o levantar el dedo. */
  abstract drop(): void;
  /** Suelta sin querer: la mano salió de la imagen o se cerró la escena. */
  abstract release(): void;
  abstract get holding(): boolean;
  abstract update(dt: number): void;
  protected abstract position(id: string): THREE.Vector3 | null;

  resize(width: number, height: number, insets: Insets): void {
    this.size = [width, height, insets];
    this.renderer.setSize(width, height, false);
    const freeW = width - insets.right;
    const freeH = height - insets.top - insets.bottom;
    const frame = this.frame(freeW, freeH);
    const frameH = frame.top - frame.bottom;
    const unitsPerPixel = Math.max(frame.width / freeW, frameH / freeH);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = width / height;
    this.camera.position.set(0, frame.bottom + frameH / 2, this.frontZ + (unitsPerPixel * height) / (2 * tan));
    this.camera.setViewOffset(
      width, height, insets.right / 2, (insets.bottom - insets.top) / 2, width, height,
    );
    this.camera.updateMatrixWorld();
  }

  protected toWorld(x: number, y: number, z = this.frontZ): THREE.Vector3 {
    const pointer = new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z);
    return this.raycaster.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Vector3();
  }

  protected toScreen(point: THREE.Vector3): { x: number; y: number } {
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  }

  /** Posición en pantalla de un objeto. */
  screenPosition(id: string): { x: number; y: number } | null {
    const p = this.position(id);
    return p && this.toScreen(p);
  }

  protected render(dt: number): void {
    this.adaptQuality(dt - this.busy);
    this.renderer.render(this.scene, this.camera);
    this.renderPlates();
  }

  /**
   * Los nombres se dibujan en un lienzo detrás de la escena, siempre a la resolución completa de la pantalla. En la
   * escena, cada placa es un hueco que los deja ver, así lo que pasa por delante los sigue tapando.
   */
  private renderPlates(): void {
    const found: { text: PlateText; color: string; x: number; y: number; angle: number; scale: number }[] = [];
    this.scene.traverseVisible((node) => {
      const text = node.userData.plate as PlateText | undefined;
      if (!text) return;
      const at = this.toScreen(node.getWorldPosition(new THREE.Vector3()));
      const edge = this.toScreen(node.localToWorld(new THREE.Vector3(text.width / 2, 0, 0)));
      const { color } = (node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material;
      found.push({
        text, color: `#${color.getHexString()}`, ...at,
        angle: Math.atan2(edge.y - at.y, edge.x - at.x), scale: Math.hypot(edge.x - at.x, edge.y - at.y) / (text.width / 2),
      });
    });
    const ratio = Math.min(devicePixelRatio, 3);
    const drawn = [innerWidth, innerHeight, ratio, ...found.map((f) => [f.text.name, f.color, f.x.toFixed(1), f.y.toFixed(1), f.angle.toFixed(3), f.scale.toFixed(2)])].join();
    if (drawn === this.drawnPlates && plates.dataset.stage === this.scene.uuid) return;
    this.drawnPlates = drawn;
    plates.dataset.stage = this.scene.uuid;
    const [width, height] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
    if (plates.width !== width || plates.height !== height) { plates.width = width; plates.height = height; }
    const ctx = plates.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (const { text, color, x, y, angle, scale } of found) {
      ctx.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      drawPlate(ctx, text, color);
    }
  }

  /** Si el teléfono no llega a unos 30 cuadros por segundo de forma sostenida, baja la resolución. */
  private adaptQuality(dt: number): void {
    this.slowness = Math.max(0, this.slowness + (dt > 0.034 ? dt : -dt));
    const ratio = this.renderer.getPixelRatio();
    const least = Math.min(1.5, devicePixelRatio);
    if (this.slowness < 1.5 || ratio <= least || !this.size) return;
    this.slowness = 0;
    this.renderer.setPixelRatio(Math.max(least, ratio - 0.5));
    this.resize(...this.size);
  }
}

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
  return renderer;
}
