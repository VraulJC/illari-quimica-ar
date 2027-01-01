export type Category = 'acido' | 'neutro' | 'base';
export type RGB = [number, number, number];

/** [H⁺] en mol/L a partir del pH. */
export const hydrogenConcentration = (pH: number): number => 10 ** -pH;

export const pHFromHydrogen = (molarity: number): number => {
  if (!(molarity > 0)) throw new RangeError('[H⁺] debe ser mayor que 0');
  return -Math.log10(molarity);
};

export const classify = (pH: number): Category =>
  Math.abs(pH - 7) < 0.05 ? 'neutro' : pH < 7 ? 'acido' : 'base';

/** Colores aproximados del indicador universal. */
const UNIVERSAL: [number, RGB][] = [
  [0, [200, 20, 45]],
  [2, [232, 52, 40]],
  [4, [245, 140, 30]],
  [6, [240, 212, 50]],
  [7, [88, 178, 70]],
  [8.5, [25, 150, 140]],
  [10, [40, 100, 190]],
  [12, [70, 55, 160]],
  [14, [88, 28, 125]],
];

export function universalIndicator(pH: number): RGB {
  const x = Math.min(14, Math.max(0, pH));
  const i = Math.max(1, UNIVERSAL.findIndex(([stop]) => stop >= x));
  const [x0, a] = UNIVERSAL[i - 1];
  const [x1, b] = UNIVERSAL[i];
  const t = (x - x0) / (x1 - x0);
  return a.map((v, k) => Math.round(v + (b[k] - v) * t)) as RGB;
}

/** Nombre del color, para no depender solo de distinguirlo a la vista. */
export function indicatorColorName(pH: number): string {
  const names: [number, string][] = [
    [2.6, 'rojo'], [3.6, 'rojo anaranjado'], [5, 'naranja'], [6.6, 'amarillo'],
    [7.6, 'verde'], [9, 'verde azulado'], [11, 'azul'], [Infinity, 'violeta'],
  ];
  return names.find(([limit]) => pH < limit)![1];
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 0.005 → "5,0 × 10⁻³" */
export function formatScientific(value: number): string {
  const [mantissa, exponent] = value.toExponential(1).split('e');
  const exp = Number(exponent);
  const digits = String(Math.abs(exp)).replace(/\d/g, (d) => SUPERSCRIPT[Number(d)]);
  return `${mantissa.replace('.', ',')} × 10${exp < 0 ? '⁻' : ''}${digits}`;
}

export const formatPH = (pH: number): string => pH.toFixed(1).replace('.', ',');
