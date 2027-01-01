import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { MATERIALS, MODE_NAMES, QUESTION, type Mode, type Sorting } from './materials';

const A4 = { width: 595, height: 842 };
const MARGIN = 44;
const WIDTH = A4.width - MARGIN * 2;
const INK = rgb(0.114, 0.102, 0.2);
const GREY = rgb(0.36, 0.35, 0.43);
const LINE = rgb(0.84, 0.83, 0.88);
const SUN = rgb(1, 0.753, 0.302);
const GOOD = rgb(0.07, 0.42, 0.2);
const BAD = rgb(0.7, 0.13, 0.11);

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function formatDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** Parte el texto en renglones que caben en `width`. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  return [...lines, line];
}

/** Reporte de la actividad de materiales, listo para descargar. */
export async function buildReport(sorting: Sorting, student: string, date = new Date()): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  // La fuente no incluye emojis ni otros alfabetos: esos caracteres se omiten.
  const known = new Set(regular.getCharacterSet());
  const name = [...student.trim()].filter((c) => known.has(c.codePointAt(0)!)).join('').trim();
  pdf.setTitle('Reporte: Materiales de laboratorio');
  pdf.setLanguage('es');
  pdf.setCreator('Illari');

  let page: PDFPage = pdf.addPage([A4.width, A4.height]);
  /** Borde superior de lo siguiente que se escriba. */
  let y = A4.height;
  const space = (needed: number) => {
    if (y - needed >= MARGIN) return;
    page = pdf.addPage([A4.width, A4.height]);
    y = A4.height - MARGIN;
  };
  const write = (
    text: string, x: number, top: number, { font = regular, size = 11, color = INK, width = WIDTH } = {},
  ): number => {
    const lines = wrap(text, font, size, width);
    lines.forEach((line, i) => page.drawText(line, { x, y: top - size - i * size * 1.35, size, font, color }));
    return lines.length * size * 1.35;
  };
  const heading = (text: string, keep: number) => {
    space(40 + keep);
    y -= 20;
    y -= write(text, MARGIN, y, { font: bold, size: 14 }) + 6;
  };

  page.drawRectangle({ x: 0, y: A4.height - 80, width: A4.width, height: 80, color: INK });
  write('Illari', MARGIN, A4.height - 16, { font: bold, size: 26, color: SUN });
  write('Reporte: Materiales de laboratorio', MARGIN, A4.height - 50, { size: 14, color: rgb(1, 1, 1) });
  y = A4.height - 80 - 18;

  const when = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short', hour12: false }).format(date)
    .replace(/[\u202f\u00a0]/g, ' ');
  for (const [label, value] of [
    ['Estudiante', name || '______________________________'], ['Fecha', when], ['Duración', formatDuration(sorting.duration)],
    ['Nivel', `${MODE_NAMES[sorting.mode]}. ${sorting.complete ? 'Práctica completa' : `Práctica incompleta: colocó ${sorting.placed.size} de ${MATERIALS.length} materiales`}`],
  ]) {
    write(label, MARGIN, y, { color: GREY });
    y -= write(value, MARGIN + 84, y, { font: bold, width: WIDTH - 84 }) + 4;
  }

  // Resumen
  const advanced = sorting.mode === 'avanzado';
  const tries = sorting.wrongOptions.length + 1;
  y -= 14;
  const box = WIDTH / 3;
  [
    [`${sorting.hits} de ${MATERIALS.length}`, advanced ? 'aciertos' : 'aciertos al primer intento'],
    [String(sorting.totalMisses), sorting.totalMisses === 1 ? 'error al ubicar' : 'errores al ubicar'],
    [!sorting.complete ? 'Sin resolver' : tries === 1 ? 'Correcta' : advanced ? 'Incorrecta' : `${tries} intentos`, 'pregunta final'],
  ].forEach(([big, small], i) => {
    write(big, MARGIN + i * box, y, { font: bold, size: 22 });
    write(small, MARGIN + i * box, y - 30, { color: GREY });
  });
  y -= 48;

  // Detalle
  const columns = [MARGIN, MARGIN + 160, MARGIN + 310];
  heading('Detalle por material', 60);
  ['Material', 'Resultado', advanced ? 'Se dejó en' : 'Se confundió con'].forEach((t, i) => write(t, columns[i], y, { size: 10, color: GREY }));
  y -= 19;
  for (const { id, name: material } of MATERIALS) {
    const wrong = sorting.confusions(id);
    const counts = new Map<string, number>();
    for (const m of wrong) counts.set(m.name, (counts.get(m.name) ?? 0) + 1);
    const confused = [...counts].map(([n, times]) => (times > 1 ? `${n} (${times} veces)` : n)).join(', ');
    const lines = wrap(confused, regular, 11, A4.width - MARGIN - columns[2]).length;
    const height = lines * 15 + 5;
    space(height);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4.width - MARGIN, y }, thickness: 0.6, color: LINE });
    const top = y - 3;
    write(material, columns[0], top, { font: bold });
    const placed = sorting.placed.has(id);
    const errors = plural(wrong.length, 'error', 'errores');
    const result = placed ? (wrong.length ? (advanced ? 'Error' : errors) : 'Acierto') : (wrong.length ? `${errors}, sin ubicar` : 'Sin ubicar');
    write(result, columns[1], top, { color: wrong.length ? BAD : placed ? GOOD : GREY, font: bold });
    write(confused, columns[2], top, { width: A4.width - MARGIN - columns[2] });
    y -= height;
  }

  // Pregunta
  const answer = QUESTION.options.find((o) => o.correct)!;
  heading('Pregunta final', 70);
  y -= write(QUESTION.question, MARGIN, y) + 4;
  if (sorting.wrongOptions.length) {
    y -= write(`${sorting.wrongOptions.length > 1 ? 'Respuestas incorrectas' : 'Respuesta incorrecta'}: ${sorting.wrongOptions.map((o) => o.text).join(', ')}`, MARGIN, y, { font: bold, color: BAD }) + 4;
  }
  // Sin resolver no se revela la respuesta: el estudiante puede repetir la práctica.
  y -= write(sorting.complete ? `Respuesta correcta: ${answer.text}. ${answer.feedback}` : 'Sin resolver.', MARGIN, y);

  // Repaso
  if (sorting.missed.length) {
    heading('Para repasar', 50);
    for (const m of sorting.missed) {
      const text = `${m.look[0].toUpperCase()}${m.look.slice(1)}. ${m.use}`;
      space(wrap(text, regular, 11, WIDTH).length * 15 + 26);
      y -= write(m.name, MARGIN, y, { font: bold }) + 1;
      y -= write(text, MARGIN, y) + 9;
    }
  }
  return pdf.save();
}

/** Nombre de archivo con quién y cuándo, para que no se confundan al recibir varios. */
export function reportName(student: string, mode: Mode, date: Date): string {
  const who = student.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return ['materiales', mode, who, day].filter(Boolean).join('-') + '.pdf';
}

export async function reportFile(sorting: Sorting, student: string, date = new Date()): Promise<File> {
  const bytes = await buildReport(sorting, student, date);
  return new File([bytes as Uint8Array<ArrayBuffer>], reportName(student, sorting.mode, date), { type: 'application/pdf' });
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  // Android puede tardar en leer el archivo.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
