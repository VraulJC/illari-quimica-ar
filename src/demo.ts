import * as THREE from 'three';
import { universalIndicator } from './chemistry';
import { Beaker, buildBench, setupLight, toColor } from './glassware';

/** Vaso de la portada: su líquido toma el color del indicador al mover la escala. */
export class Demo {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  private readonly beaker = new Beaker();
  private readonly goal = new THREE.Color();
  private readonly shown = new THREE.Color();
  private until = 0;
  private previous = 0;
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    setupLight(this.renderer, this.scene);
    const bench = buildBench(9, 2.4);
    bench.position.y = -0.06;
    this.scene.add(bench, this.beaker.group);
    this.camera.position.set(0, 1.35, 4.9);
    this.camera.lookAt(0, 0.58, 0);
  }

  show(pH: number): void {
    this.goal.copy(toColor(universalIndicator(pH)));
    if (!this.until) this.shown.copy(this.goal);
    this.beaker.disturb(0.35);
    this.wake();
  }

  /** Solo dibuja mientras algo cambia, para no gastar batería. */
  wake(): void {
    this.until = performance.now() + 2600;
    if (this.frame) return;
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.frame = now < this.until && w > 0 ? requestAnimationFrame(this.tick) : 0;
    if (!w) return;
    const dt = Math.min(0.05, (now - this.previous) / 1000);
    this.previous = now;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shown.lerp(this.goal, 1 - Math.exp(-dt * 7));
    this.beaker.setLiquid(this.shown, 0.93, this.shown);
    this.beaker.update(dt, 0.9, 1);
    this.renderer.render(this.scene, this.camera);
  };
}
