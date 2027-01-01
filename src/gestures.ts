export interface Point { x: number; y: number; z: number }

export interface HandFrame {
  /** Punto de agarre en píxeles de pantalla. */
  x: number;
  y: number;
  pinching: boolean;
  /** Giro de la mano en pantalla, en radianes. Positivo = sentido horario. */
  roll: number;
}

export interface Viewport { width: number; height: number }

const PINCH_ON = 0.42;
const PINCH_OFF = 0.55;
const SMOOTHING = 0.5;
/** Margen para que el cursor siempre se vea. */
const EDGE = 14;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Lleva un ángulo al intervalo (-π, π]. */
export const wrapAngle = (a: number): number => {
  const r = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return r > Math.PI ? r - 2 * Math.PI : r;
};

/**
 * Parte del video, a lo ancho y a lo alto, que recorre toda la pantalla. Ni tanta que haya que sacar la mano de la
 * imagen para llegar al borde, ni tan poca como la que queda visible en horizontal, donde se recorta casi la mitad.
 */
const REACH = { least: 0.76, most: 0.84 };

/** Convierte coordenadas normalizadas del video, en `object-fit: cover`, a píxeles. Nunca se sale de la pantalla. */
export function videoToScreen(
  p: { x: number; y: number }, video: Viewport, screen: Viewport, mirrored: boolean,
): { x: number; y: number } {
  const scale = Math.max(screen.width / video.width, screen.height / video.height);
  const along = (at: number, size: number, shown: number) => {
    const part = Math.min(REACH.most, Math.max(REACH.least, size / (shown * scale)));
    return Math.min(size - EDGE, Math.max(EDGE, size * (0.5 + (at - 0.5) / part)));
  };
  return { x: along(mirrored ? 1 - p.x : p.x, screen.width, video.width), y: along(p.y, screen.height, video.height) };
}

/** Interpreta los 21 puntos de MediaPipe como "pinza" y "giro". */
export class GestureReader {
  private last: HandFrame | null = null;

  reset(): void { this.last = null; }

  read(image: Point[], world: Point[], video: Viewport, screen: Viewport, mirrored: boolean): HandFrame {
    // La distancia se mide respecto del tamaño de la mano, así no depende de lo lejos que esté.
    const ratio = dist(world[4], world[8]) / dist(world[0], world[9]);
    const pinching = ratio < (this.last?.pinching ? PINCH_OFF : PINCH_ON);

    const at = (p: Point) => videoToScreen(p, video, screen, mirrored);
    const thumb = at(image[4]);
    const index = at(image[8]);
    const wrist = at(image[0]);
    const knuckle = at(image[9]);
    const target = {
      x: (thumb.x + index.x) / 2,
      y: (thumb.y + index.y) / 2,
      roll: Math.atan2(knuckle.x - wrist.x, wrist.y - knuckle.y),
    };
    const from = this.last ?? target;
    this.last = {
      pinching,
      x: from.x + (target.x - from.x) * SMOOTHING,
      y: from.y + (target.y - from.y) * SMOOTHING,
      roll: wrapAngle(from.roll + wrapAngle(target.roll - from.roll) * SMOOTHING),
    };
    return this.last;
  }
}
