import { GASES } from './gas';
import { HEATS } from './heat';
import type { Mode } from './materials';
import { EXERCISES } from './mixture';
import { REACTIONS } from './precipitation';

export type ActivityId = 'materiales' | 'mezcla' | 'precipitados' | 'gases' | 'acidos' | 'calor' | 'leyes' | 'soluciones' | 'cinetica' | 'titulacion' | 'equilibrio' | 'electroquimica' | 'densidad' | 'masa' | 'llama' | 'separar' | 'tipos' | 'precision' | 'estados' | 'mol' | 'ambiente' | 'organica';

/** Lo que se hace en una mesa. */
export interface Experiment {
  name: string;
  about: string;
  mode: Mode;
  /** Cuál es, si la práctica tiene varias; sin esto, es la práctica entera. */
  item?: string;
  /** Es la misma práctica en las dos modalidades. */
  always?: boolean;
}

export interface Laboratory {
  title: string;
  /** Nombre que cabe en un letrero. */
  short: string;
  about: string;
  id?: ActivityId;
  experiments: Experiment[];
}

const guided = (items: { id: string; name: string }[], about: string): Experiment[] =>
  items.map(({ id, name }) => ({ name, about, mode: 'basico', item: id }));

export const LABS: Laboratory[] = [
  {
    id: 'materiales', title: 'Materiales de laboratorio', short: 'Materiales', about: 'Lleva cada material a su nombre y descubre para qué sirve.',
    experiments: [
      { name: 'Ordena con pistas', about: 'Si te equivocas, recibes una pista y pruebas otra vez.', mode: 'basico' },
      { name: 'Ordena sin pistas', about: 'Los errores se quedan y los ves al entregar.', mode: 'avanzado' },
    ],
  },
  {
    id: 'mezcla', title: 'Separación de mezclas', short: 'Mezclas', about: 'Separa sólidos y líquidos según sus propiedades.',
    experiments: [
      ...guided(EXERCISES, 'Una separación corta, con pistas.'),
      { name: 'Sal, caliza y arena', about: 'La mezcla completa, sin pistas y con cálculos.', mode: 'avanzado' },
    ],
  },
  {
    id: 'precipitados', title: 'Precipitación y reactivo limitante', short: 'Precipitación', about: 'Mezcla dos líquidos y obtén un sólido de color.',
    experiments: [
      ...guided(REACTIONS, 'Una reacción corta, con pistas.'),
      { name: 'Rendimiento del PbI₂', about: 'El procedimiento completo, sin pistas y con cálculos.', mode: 'avanzado' },
    ],
  },
  {
    id: 'gases', title: 'Gases y rendimiento', short: 'Gases', about: 'Produce gases y reconócelos con fuego.',
    experiments: [
      ...guided(GASES, 'Produce el gas y pruébalo con fuego, con pistas.'),
      { name: 'Oxígeno del KClO₃', about: 'Calienta KClO₃ y calcula el rendimiento, sin pistas.', mode: 'avanzado' },
    ],
  },
  {
    id: 'acidos', title: 'Ácidos y bases', short: 'Ácidos y bases', about: 'Predice si una sustancia es ácida, neutra o básica y compruébalo.',
    experiments: [{ name: 'Indicador universal', about: 'Seis sustancias y un indicador de color.', mode: 'basico', always: true }],
  },
  {
    id: 'calor', title: 'Termoquímica', short: 'Termoquímica', about: 'Mide el calor que libera o absorbe un proceso.',
    experiments: [
      ...guided(HEATS, 'Mide la temperatura antes y después, con pistas.'),
      { name: 'Calor de neutralización', about: 'HCl con NaOH en el calorímetro, sin pistas y con cálculos.', mode: 'avanzado', item: 'neutralizacion' },
      { name: 'Calor de disolución', about: 'NaCl en agua, sin pistas y con cálculos.', mode: 'avanzado', item: 'disolucion' },
      { name: 'Calor específico del zinc', about: 'Zinc caliente en agua, sin pistas y con cálculos.', mode: 'avanzado', item: 'metal' },
    ],
  },
  {
    id: 'leyes', title: 'Propiedades de los gases', short: 'Leyes de gases', about: 'Mide cuánto ocupa un gas y qué tan rápido avanza.',
    experiments: [
      { name: 'Hidrógeno en la bureta', about: 'Recoge H₂ sobre agua y mídelo, con pistas.', mode: 'basico', item: 'molar' },
      { name: 'Carrera de gases', about: 'NH₃ contra HCl en un tubo, con pistas.', mode: 'basico', item: 'graham' },
      { name: 'Volumen molar del H₂', about: 'Magnesio con HCl, sin pistas y con cálculos.', mode: 'avanzado', item: 'molar' },
      { name: 'Ley de Graham', about: 'Difusión de NH₃ y HCl, sin pistas y con cálculos.', mode: 'avanzado', item: 'graham' },
    ],
  },
  {
    id: 'soluciones', title: 'Solubilidad y soluciones', short: 'Soluciones', about: 'Mide cuánto se disuelve una sal y prepara soluciones exactas.',
    experiments: [
      { name: 'Cristales al enfriar', about: 'Disuelve KNO₃ con calor y míralo cristalizar, con pistas.', mode: 'basico', item: 'solubilidad' },
      { name: 'Diluye un ácido', about: 'De HCl 2 M a HCl 1 M, con pistas.', mode: 'basico', item: 'dilucion' },
      { name: 'De sólido a solución', about: 'Pesa NaOH y prepara 100 mL, con pistas.', mode: 'basico', item: 'naoh' },
      { name: 'Curva de solubilidad', about: 'KNO₃ en tres tubos, sin pistas y con cálculos.', mode: 'avanzado', item: 'solubilidad' },
      { name: 'Dilución del HCl', about: 'Calcula cuánto tomar, sin pistas.', mode: 'avanzado', item: 'dilucion' },
      { name: 'Solución de NaOH', about: 'Calcula cuánto pesar, sin pistas.', mode: 'avanzado', item: 'naoh' },
    ],
  },
  {
    id: 'cinetica', title: 'Cinética química', short: 'Cinética', about: 'Mide qué tan rápido ocurre una reacción y qué la acelera.',
    experiments: [
      { name: 'Más concentrada', about: 'Compara dos mezclas que se ponen azules, con pistas.', mode: 'basico', item: 'concentracion' },
      { name: 'Más caliente', about: 'La misma mezcla, fría y caliente, con pistas.', mode: 'basico', item: 'temperatura' },
      { name: 'Con un catalizador', about: 'Una gota de cobre contra una de agua, con pistas.', mode: 'basico', item: 'catalizador' },
      { name: 'Orden de la reacción', about: 'Tres ensayos con cronómetro, sin pistas y con cálculos.', mode: 'avanzado', item: 'concentracion' },
      { name: 'Efecto de la temperatura', about: 'A 25 °C y a 45 °C, sin pistas y con cálculos.', mode: 'avanzado', item: 'temperatura' },
      { name: 'Efecto del catalizador', about: 'Cobre, plata y agua, sin pistas y con cálculos.', mode: 'avanzado', item: 'catalizador' },
    ],
  },
  {
    id: 'titulacion', title: 'Titulación', short: 'Titulación', about: 'Mide la concentración de un ácido con una base.',
    experiments: [
      { name: 'Hasta el primer rosa', about: 'Neutraliza HCl con NaOH, gota a gota, con pistas.', mode: 'basico', item: 'hcl' },
      { name: 'Ácido del vinagre', about: 'Prepara la bureta y neutraliza vinagre, con pistas.', mode: 'basico', item: 'vinagre' },
      { name: 'Valoración del HCl', about: 'Halla su concentración, sin pistas y con cálculos.', mode: 'avanzado', item: 'hcl' },
      { name: 'Acidez del vinagre', about: 'Dilución, titulación y % m/V, sin pistas.', mode: 'avanzado', item: 'vinagre' },
    ],
  },
  {
    id: 'equilibrio', title: 'Equilibrio ácido-base', short: 'Equilibrio', about: 'Mide el pH de sales disueltas y calcula su hidrólisis.',
    experiments: [
      { name: '¿Ácida, neutra o básica?', about: 'Mide el pH de tres sales, con pistas.', mode: 'basico', item: 'sales' },
      { name: 'Hidrólisis del acetato', about: 'Completa la solución y mide su pH, con pistas.', mode: 'basico', item: 'hidrolisis' },
      { name: 'pH de las sales', about: 'Tres sales con pHmetro, sin pistas y con cálculos.', mode: 'avanzado', item: 'sales' },
      { name: 'Constante de hidrólisis', about: 'Prepara acetato de sodio y calcula Kh, sin pistas.', mode: 'avanzado', item: 'hidrolisis' },
    ],
  },
  {
    id: 'electroquimica', title: 'Celdas electroquímicas', short: 'Electroquímica', about: 'Obtén electricidad de una reacción, y usa electricidad para provocar otra.',
    experiments: [
      { name: 'Pila de zinc y cobre', about: 'Arma la pila y mide su voltaje, con pistas.', mode: 'basico', item: 'pila' },
      { name: 'Rosa en el cátodo', about: 'Pasa corriente por KI y prueba el lado negativo.', mode: 'basico', item: 'catodo' },
      { name: 'Yodo en el ánodo', about: 'Pasa corriente por KI y prueba el lado positivo.', mode: 'basico', item: 'anodo' },
      { name: 'Voltaje de la pila', about: 'Pila Zn-Cu y ecuación de Nernst, sin pistas.', mode: 'avanzado', item: 'pila' },
      { name: 'Electrólisis del KI', about: 'Reconoce los dos productos, sin pistas y con cálculos.', mode: 'avanzado', item: 'electrolisis' },
    ],
  },
  {
    id: 'densidad', title: 'Densidad', short: 'Densidad', about: 'Mide masa y volumen para saber de qué está hecho algo.',
    experiments: [
      { name: 'La piedra en el agua', about: 'Mide cuánta agua desplaza y descubre qué es.', mode: 'basico', item: 'piedra' },
      { name: 'Dos esferas iguales', about: 'Por fuera no se distinguen. Su densidad sí.', mode: 'basico', item: 'esferas' },
      { name: 'Agua y aceite', about: 'Pesa el mismo volumen de los dos, con pistas.', mode: 'basico', item: 'liquidos' },
      { name: 'Densidad de sólidos', about: 'Una esfera y dos piedras, sin pistas y con cálculos.', mode: 'avanzado', item: 'solidos' },
      { name: 'Densidad de líquidos', about: 'Identifica una muestra con el picnómetro, sin pistas.', mode: 'avanzado', item: 'liquidos' },
    ],
  },
  {
    id: 'masa', title: 'Conservación de la masa', short: 'La masa', about: 'Pesa antes y después para saber adónde va la materia.',
    experiments: [
      { name: 'El azúcar que no se ve', about: 'Disuélvela y comprueba si sigue ahí.', mode: 'basico', item: 'azucar' },
      { name: 'Reacción sin tapa', about: 'Sale un gas. Mira qué marca la balanza.', mode: 'basico', item: 'abierto' },
      { name: 'Reacción con tapa', about: 'La misma reacción, pero el gas no puede salir.', mode: 'basico', item: 'cerrado' },
      { name: 'Cerrada y abierta', about: 'Mide el CO₂ que sale al quitar la tapa, sin pistas.', mode: 'avanzado', item: 'gas' },
      { name: 'Lana de acero que arde', about: 'Averigua por qué pesa más después de quemarse.', mode: 'avanzado', item: 'lana' },
    ],
  },
  {
    id: 'llama', title: 'Ensayo a la llama', short: 'La llama', about: 'Reconoce un metal por el color que da al fuego.',
    experiments: [
      { name: 'Llama amarilla y azul', about: 'Enciende el mechero y mira cuál deja hollín.', mode: 'basico', item: 'aire' },
      { name: 'Sodio y cobre', about: 'Prueba dos sales y guárdalas según su color.', mode: 'basico', item: 'comunes' },
      { name: 'Potasio y estroncio', about: 'Otros dos colores: uno pálido y uno intenso.', mode: 'basico', item: 'otras' },
      { name: 'Tres muestras desconocidas', about: 'Descubre qué metal tiene cada una, sin pistas.', mode: 'avanzado', item: 'incognitas' },
      { name: 'Un color escondido', about: 'El sodio tapa al potasio. Usa el vidrio azul.', mode: 'avanzado', item: 'mezcla' },
    ],
  },
  {
    id: 'separar', title: 'Destilación y cromatografía', short: 'Separación', about: 'Separa lo que parecía una sola cosa.',
    experiments: [
      { name: 'Los colores de una tinta', about: 'Descubre qué colores esconde un plumón negro.', mode: 'basico', item: 'tinta' },
      { name: 'Leche con vinagre', about: 'Córtala y sepárala con un filtro.', mode: 'basico', item: 'leche' },
      { name: 'Alcohol y agua', about: 'Destila y mira cuál sale primero.', mode: 'basico', item: 'alcohol' },
      { name: 'El Rf de cada color', about: 'Decide cuándo sacar el papel, mide y calcula.', mode: 'avanzado', item: 'tinta' },
      { name: 'Alcohol recuperado', about: 'Destila 60 mL y calcula cuánto alcohol recuperas.', mode: 'avanzado', item: 'alcohol' },
    ],
  },
  {
    id: 'tipos', title: 'Tipos de reacciones', short: 'Reacciones', about: 'Mira qué cambia y di de qué tipo es cada reacción.',
    experiments: [
      { name: 'Dos que se unen', about: 'Calienta aluminio con azufre.', mode: 'basico', item: 'combinacion' },
      { name: 'Uno que se rompe', about: 'Calienta bicarbonato y prueba el gas que sale.', mode: 'basico', item: 'descomposicion' },
      { name: 'Un metal que desaparece', about: 'Echa aluminio en NaOH y prueba el gas que sale.', mode: 'basico', item: 'redox' },
      { name: 'Tres tubos, tres tipos', about: 'Haz reaccionar cada uno y clasifícalo, sin pistas.', mode: 'avanzado', item: 'trio' },
      { name: 'Masa que se va al aire', about: 'Mide cuánto bicarbonato se descompone.', mode: 'avanzado', item: 'masa' },
    ],
  },
  {
    id: 'precision', title: 'Precisión y exactitud', short: 'Precisión', about: 'Mide varias veces y descubre cuánto puedes confiar en un número.',
    experiments: [
      { name: 'Dos balanzas', about: 'Pesa lo mismo tres veces en cada una.', mode: 'basico', item: 'pesadas' },
      { name: 'La balanza sin cero', about: 'Encuentra un error que siempre es igual.', mode: 'basico', item: 'tara' },
      { name: 'Vaso, probeta y pipeta', about: 'Mide 25 mL con cada uno y compáralos.', mode: 'basico', item: 'volumen' },
      { name: 'Tres balanzas', about: 'Clasifícalas por sus medidas, sin pistas.', mode: 'avanzado', item: 'balanzas' },
      { name: 'Veinticinco mililitros', about: 'Llena tú hasta la raya y calcula el error.', mode: 'avanzado', item: 'volumen' },
    ],
  },
  {
    id: 'estados', title: 'Estados de la materia', short: 'Estados', about: '¿Por qué los materiales cambian de estado?',
    experiments: [
      { name: 'De hielo a vapor', about: 'Calienta hielo y mira cuándo se detiene la temperatura.', mode: 'basico', item: 'curva' },
      { name: 'Lo que hacen las partículas', about: 'Mira hielo, agua y vapor con una superlupa.', mode: 'basico', item: 'particulas' },
      { name: 'Directo a gas', about: 'Calienta yodo y atrapa su vapor en un vidrio frío.', mode: 'basico', item: 'yodo' },
      { name: '¿Qué sólido es?', about: 'Identifícalo por la temperatura a la que se funde.', mode: 'avanzado', item: 'incognita' },
      { name: 'Hervir con menos presión', about: 'Haz hervir agua tibia sacando el aire.', mode: 'avanzado', item: 'presion' },
    ],
  },
  {
    id: 'mol', title: 'El mol', short: 'El mol', about: '¿Cómo contamos átomos y moléculas?',
    experiments: [
      { name: 'Contar pesando', about: 'Averigua cuántos clips hay sin contarlos.', mode: 'basico', item: 'clips' },
      { name: 'Un mol de cada cosa', about: 'Pesa 1 mol de agua, de azufre y de hierro.', mode: 'basico', item: 'moles' },
      { name: 'El agua escondida', about: 'Saca el agua de un cristal azul y halla su fórmula.', mode: 'avanzado', item: 'hidrato' },
      { name: 'La fórmula de un óxido', about: 'Quema magnesio y cuenta cuánto oxígeno tomó.', mode: 'avanzado', item: 'oxido' },
    ],
  },
  {
    id: 'ambiente', title: 'Química ambiental', short: 'Ambiente', about: '¿Cómo puede la química resolver problemas del mundo?',
    experiments: [
      { name: 'Agua turbia, agua clara', about: 'Junta el barro con alumbre y fíltralo.', mode: 'basico', item: 'turbia' },
      { name: 'Lluvia ácida', about: 'Quema azufre y mira qué le pasa al agua y al mármol.', mode: 'basico', item: 'lluvia' },
      { name: 'Atrapar un color', about: 'Pasa agua con tinte por arena y por carbón.', mode: 'basico', item: 'color' },
      { name: '¿Qué plástico es?', about: 'Separa cuatro plásticos según dónde floten.', mode: 'avanzado', item: 'plasticos' },
      { name: 'Agua con cobre', about: 'Limpia agua de mina con cal, sin pasarte.', mode: 'avanzado', item: 'cobre' },
    ],
  },
  {
    id: 'organica', title: 'Química orgánica y polímeros', short: 'Orgánica', about: '¿Cómo se construyen los materiales de la vida cotidiana?',
    experiments: [
      { name: 'Plástico de papa', about: 'Cocina almidón y dobla la lámina que se forma.', mode: 'basico', item: 'papa' },
      { name: 'De líquido a slime', about: 'Une las cadenas de la cola con bórax.', mode: 'basico', item: 'slime' },
      { name: 'Aceite que se vuelve jabón', about: 'Haz jabón y comprueba si funciona.', mode: 'basico', item: 'jabon' },
      { name: 'Fabricar aspirina', about: 'Prepárala, límpiala y calcula el rendimiento.', mode: 'avanzado', item: 'aspirina' },
      { name: 'El slime justo', about: 'Busca la cantidad de bórax que más lo estira.', mode: 'avanzado', item: 'justo' },
    ],
  },
];

/** Los experimentos de un laboratorio en esa modalidad, por su posición en la lista completa. */
export const tables = ({ experiments }: Laboratory, mode: Mode): number[] =>
  experiments.flatMap((e, i) => (e.always || e.mode === mode ? [i] : []));

/** Número con el que se muestra un experimento. */
export const numberOf = (lab: number, experiment: number): number => {
  const { mode } = LABS[lab].experiments[experiment];
  return tables(LABS[lab], mode).indexOf(experiment) + 1;
};

// ---------- Avance ----------

/** Claves de cuando se completaba un nivel entero, para no perder ese avance. */
const OLD_KEYS: Record<ActivityId, string> = {
  materiales: 'illari.materiales', mezcla: 'illari.mezcla', precipitados: 'illari.precipitados', gases: 'illari.gases', acidos: 'illari.nivel1', calor: 'illari.calor', leyes: 'illari.leyes', soluciones: 'illari.soluciones', cinetica: 'illari.cinetica', titulacion: 'illari.titulacion', equilibrio: 'illari.equilibrio', electroquimica: 'illari.electroquimica', densidad: 'illari.densidad', masa: 'illari.masa', llama: 'illari.llama', separar: 'illari.separar', tipos: 'illari.tipos', precision: 'illari.precision', estados: 'illari.estados', mol: 'illari.mol', ambiente: 'illari.ambiente', organica: 'illari.organica',
};
const key = (id: ActivityId, experiment: number) => `illari.hecho.${id}.${experiment + 1}`;

export function isDone(lab: number, experiment: number): boolean {
  const { id, experiments } = LABS[lab];
  if (!id) return false;
  const old = experiments[experiment].mode === 'avanzado' ? `${OLD_KEYS[id]}.avanzado` : OLD_KEYS[id];
  return localStorage.getItem(key(id, experiment)) !== null || localStorage.getItem(old) !== null;
}

export function markDone(lab: number, experiment: number): void { localStorage.setItem(key(LABS[lab].id!, experiment), '1'); }

/** «Hiciste 2 de 4 experimentos.»; vacío si ninguno. */
export function progressText(lab: number, mode: Mode): string {
  const all = tables(LABS[lab], mode);
  const total = all.length;
  const done = all.filter((i) => isDone(lab, i)).length;
  return !done ? '' : done === total ? 'Completado.' : `Hiciste ${done} de ${total} experimentos.`;
}
