import { universalIndicator } from './chemistry';

export type Mood = 'tranquila' | 'curiosa' | 'feliz' | 'sorprendida';

/** Color del repollo morado, el indicador casero más conocido. */
const RESTING = 'rgb(142 68 148)';

const MOUTHS: Record<Mood, string> = {
  tranquila: '<path d="M42 84q8 7 16 0"/>',
  curiosa: '<path d="M44 85q8 5 14-2"/>',
  feliz: '<path d="M38 81q12 17 24 0z" fill="#3b1650"/>',
  sorprendida: '<ellipse cx="50" cy="87" rx="5" ry="6.5" fill="#3b1650"/>',
};

/** Illa, la gota de indicador que guía al estudiante. Toma el color del vaso. */
export class Illa {
  readonly element = document.createElement('div');
  private readonly mouth: SVGGElement;
  private mood: Mood = 'tranquila';

  constructor() {
    this.element.className = 'illa';
    this.element.setAttribute('aria-hidden', 'true');
    this.element.innerHTML = `
      <svg viewBox="0 0 100 120">
        <path class="body" d="M50 6C56 26 90 46 90 76a40 38 0 0 1-80 0C10 46 44 26 50 6z"/>
        <path d="M22 74c0-13 7-22 14-29" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/>
        <g class="eyes" fill="#fff"><ellipse cx="36" cy="68" rx="9" ry="10.5"/><ellipse cx="64" cy="68" rx="9" ry="10.5"/>
          <g class="pupils" fill="#3b1650"><circle cx="37" cy="69" r="5"/><circle cx="63" cy="69" r="5"/></g></g>
        <g class="mouth" fill="none" stroke="#3b1650" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"></g>
      </svg>`;
    this.mouth = this.element.querySelector('.mouth')!;
    this.show('tranquila', null);
  }

  show(mood: Mood, pH: number | null): void {
    this.element.style.setProperty('--gota', pH === null ? RESTING : `rgb(${universalIndicator(pH).join(' ')})`);
    this.mouth.innerHTML = MOUTHS[mood];
    if (mood !== this.mood && (mood === 'feliz' || mood === 'sorprendida')) {
      this.element.classList.remove('salta');
      void this.element.offsetWidth;
      this.element.classList.add('salta');
    }
    this.mood = mood;
    this.element.dataset.mood = mood;
  }
}
