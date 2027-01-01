import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';

const A4 = { width: 595, height: 842 };
const MARGIN = 44;
const WIDTH = A4.width - MARGIN * 2;
export const INK = rgb(0.114, 0.102, 0.2);
export const GREY = rgb(0.36, 0.35, 0.43);
const LINE = rgb(0.84, 0.83, 0.88);
const SUN = rgb(1, 0.753, 0.302);
export const GOOD = rgb(0.07, 0.42, 0.2);
export const BAD = rgb(0.7, 0.13, 0.11);

type Color = ReturnType<typeof rgb>;
interface Style { bold?: boolean; size?: number; color?: Color }
export interface Cell extends Style { text: string }

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function formatDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short', hour12: false }).format(date).replace(/[\u202f\u00a0]/g, ' ');

/** Hoja de reporte en PDF: va escribiendo de arriba abajo y agrega páginas si hace falta. */
export class Sheet {
  private page: PDFPage;
  /** Borde superior de lo siguiente que se escriba. */
  private y = A4.height;
  private readonly known: Set<number>;

  private constructor(private readonly pdf: PDFDocument, private readonly regular: PDFFont, private readonly strong: PDFFont) {
    this.page = pdf.addPage([A4.width, A4.height]);
    this.known = new Set(regular.getCharacterSet());
  }

  static async create(title: string): Promise<Sheet> {
    const pdf = await PDFDocument.create();
    const sheet = new Sheet(pdf, await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold));
    pdf.setTitle(`Reporte: ${title}`);
    pdf.setLanguage('es');
    pdf.setCreator('Illari');
    sheet.page.drawRectangle({ x: 0, y: A4.height - 80, width: A4.width, height: 80, color: INK });
    sheet.write('Illari', MARGIN, A4.height - 16, WIDTH, { bold: true, size: 26, color: SUN });
    sheet.write(`Reporte: ${title}`, MARGIN, A4.height - 50, WIDTH, { size: 14, color: rgb(1, 1, 1) });
    sheet.y = A4.height - 98;
    return sheet;
  }

  /** La fuente no tiene subíndices, emojis ni otros alfabetos: se adapta lo que se puede y se omite el resto. */
  clean(text: string): string {
    const plain = text.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/−/g, '-').replace(/→/g, '=>');
    return [...plain].filter((c) => this.known.has(c.codePointAt(0)!)).join('').trim();
  }

  private wrap(text: string, width: number, { bold, size = 11 }: Style): string[] {
    const font = bold ? this.strong : this.regular;
    const lines: string[] = [];
    let line = '';
    for (const word of this.clean(text).split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word; } else line = next;
    }
    return [...lines, line];
  }

  private write(text: string, x: number, top: number, width: number, style: Style = {}): number {
    const { bold, size = 11, color = INK } = style;
    const lines = this.wrap(text, width, style);
    lines.forEach((line, i) => this.page.drawText(line, {
      x, y: top - size - i * size * 1.35, size, color, font: bold ? this.strong : this.regular,
    }));
    return lines.length * size * 1.35;
  }

  private space(needed: number): void {
    if (this.y - needed >= MARGIN) return;
    this.page = this.pdf.addPage([A4.width, A4.height]);
    this.y = A4.height - MARGIN;
  }

  /** Pares de dato y valor. */
  facts(rows: [string, string][]): void {
    for (const [label, value] of rows) {
      this.write(label, MARGIN, this.y, 80, { color: GREY });
      this.y -= this.write(value, MARGIN + 84, this.y, WIDTH - 84, { bold: true }) + 4;
    }
  }

  /** Cifras destacadas, en columnas. */
  figures(items: [string, string][]): void {
    this.y -= 14;
    const width = WIDTH / items.length;
    items.forEach(([big, small], i) => {
      this.write(big, MARGIN + i * width, this.y, width, { bold: true, size: 22 });
      this.write(small, MARGIN + i * width, this.y - 30, width - 10, { color: GREY });
    });
    this.y -= 48;
  }

  /** `keep` es el alto de lo que debe quedar en la misma página que el título. */
  heading(text: string, keep = 50): void {
    this.space(40 + keep);
    this.y -= 20;
    this.y -= this.write(text, MARGIN, this.y, WIDTH, { bold: true, size: 14 }) + 6;
  }

  table(widths: number[], head: string[], rows: Cell[][]): void {
    const x = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((a, b) => a + b, 0));
    head.forEach((t, i) => this.write(t, x[i], this.y, widths[i], { size: 10, color: GREY }));
    this.y -= 19;
    for (const row of rows) {
      const height = Math.max(...row.map((c, i) => this.wrap(c.text, widths[i] - 8, c).length)) * 15 + 5;
      this.space(height);
      this.page.drawLine({
        start: { x: MARGIN, y: this.y }, end: { x: A4.width - MARGIN, y: this.y }, thickness: 0.6, color: LINE });
      row.forEach((c, i) => this.write(c.text, x[i], this.y - 3, widths[i] - 8, c));
      this.y -= height;
    }
  }

  text(text: string, style: Style = {}, after = 4): void {
    this.space(this.wrap(text, WIDTH, style).length * 15);
    this.y -= this.write(text, MARGIN, this.y, WIDTH, style) + after;
  }

  /** Subtítulo y explicación, sin separarlos entre páginas. */
  note(title: string, text: string): void {
    this.space(this.wrap(text, WIDTH, {}).length * 15 + 26);
    this.text(title, { bold: true }, 1);
    this.text(text, {}, 9);
  }

  save(): Promise<Uint8Array> { return this.pdf.save(); }
}
