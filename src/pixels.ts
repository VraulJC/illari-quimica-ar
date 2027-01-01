/** Dibujo a mano alzada sobre una cuadrícula: todo se pinta con rectángulos de píxeles enteros. */

const channels = (hex: string) => {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16));
};

/** Más oscuro, hacia un azul violeta; con un valor negativo, más claro. */
export function shade(hex: string, amount: number): string {
  const to = amount > 0 ? [38, 28, 78] : [255, 255, 255];
  return `#${channels(hex).map((c, i) => Math.round(c + (to[i] - c) * Math.abs(amount)).toString(16).padStart(2, '0')).join('')}`;
}

export class Painter {
  readonly canvas = document.createElement('canvas');
  readonly ctx: CanvasRenderingContext2D;

  constructor(readonly w: number, readonly h: number) {
    this.canvas.width = Math.round(w);
    this.canvas.height = Math.round(h);
    this.ctx = this.canvas.getContext('2d')!;
  }

  rect(x: number, y: number, w: number, h: number, color: string): this {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return this;
  }

  /** Bloque con luz arriba a la izquierda y sombra abajo a la derecha. */
  block(x: number, y: number, w: number, h: number, color: string): this {
    return this.rect(x, y, w, h, color).rect(x, y, w, 1, shade(color, -0.35)).rect(x, y, 1, h, shade(color, -0.2))
      .rect(x, y + h - 1, w, 1, shade(color, 0.28)).rect(x + w - 1, y, 1, h, shade(color, 0.2));
  }

  /** Bordea lo pintado con un píxel de color. */
  outline(color: string): this {
    const { width, height } = this.canvas;
    const { data } = this.ctx.getImageData(0, 0, width, height);
    const full = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 200;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!full(x, y) && (full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1))) this.rect(x, y, 1, 1, color);
      }
    }
    return this;
  }
}
