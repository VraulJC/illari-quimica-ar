import * as THREE from 'three';
import type { RGB } from './chemistry';

export const toColor = ([r, g, b]: RGB) =>
  new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

export const v2 = (points: number[][]) => points.map(([x, y]) => new THREE.Vector2(x, y));

// ---------- Luz ----------

/**
 * Estudio con ventanas altas: son las que dibujan los reflejos verticales del vidrio.
 * `centerY` y `reach` delimitan la zona con sombras.
 */
export function setupLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene, centerY = 1.5, reach = 3.5): void {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 12),
    new THREE.MeshBasicMaterial({ color: 0x55525c, side: THREE.BackSide }),
  ));
  const panel = (w: number, h: number, x: number, y: number, z: number, power: number) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power * 0.98, power * 0.94), side: THREE.DoubleSide }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  panel(3, 9, -8, 3, 5, 9);
  panel(1.2, 9, -5, 3, 8, 7);
  panel(2, 8, 9, 3, 2, 5);
  panel(9, 9, 0, 11, 0, 3.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.01).texture;
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xfff3e2, 2);
  key.position.set(-3, centerY + 5.5, 6);
  key.target.position.set(0, centerY, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 16 });
  key.shadow.radius = 5;
  key.shadow.intensity = 0.55;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
}

// ---------- Materiales ----------

/**
 * El vidrio y los líquidos no usan `transmission`: cuesta una pasada extra por cuadro y no ve
 * el video de la cámara, que está detrás del canvas. Aquí la opacidad se calcula según el
 * ángulo y los reflejos se suman encima, que funciona igual sobre el video.
 */
const COMPOSE = `
  float shine = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b));
  float alphaOut = clamp(bodyAlpha + shine, 0.0, 1.0);
  gl_FragColor = vec4((bodyTint * bodyAlpha + totalSpecular) / max(alphaOut, 0.001), alphaOut);
`;

export function translucent(
  key: string, body: string, options: THREE.MeshStandardMaterialParameters,
  uniforms: Record<string, THREE.IUniform> = {},
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, ...options,
  });
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${Object.entries(uniforms)
        .map(([name, u]) => `uniform ${u.value instanceof THREE.Color ? 'vec3' : 'float'} ${name};`).join('\n')}\n${NOISE}`)
      .replace('#include <opaque_fragment>', `
        float facing = abs(dot(normal, normalize(vViewPosition)));
        vec3 bodyTint; float bodyAlpha;
        ${body}
        ${COMPOSE}`);
  };
  return material;
}

const NOISE = `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Casi invisible de frente; denso y verdoso en el borde, donde se mira a través de más vidrio. */
const glass = (side: THREE.Side) => translucent('vidrio', `
  float rim = pow(1.0 - facing, 2.6);
  bodyTint = mix(vec3(0.70, 0.78, 0.78), vec3(0.20, 0.27, 0.28), rim);
  bodyAlpha = mix(0.045, 0.62, rim);`, { side });

const amberGlass = (side: THREE.Side) => translucent('ambar', `
  bodyTint = mix(vec3(0.30, 0.10, 0.015), vec3(0.06, 0.018, 0.004), pow(1.0 - facing, 1.6));
  bodyAlpha = 0.72;`, { side });

interface LiquidUniforms extends Record<string, THREE.IUniform> {
  uTint: { value: THREE.Color };
  uOpacity: { value: number };
  uDye: { value: THREE.Color };
  /** Parte ya mezclada, de 0 a 1. */
  uMixed: { value: number };
  /** Intensidad de las volutas de indicador que aún no se mezclan. */
  uPlume: { value: number };
  uTime: { value: number };
  /** Altura de la superficie en el mundo; por encima no se dibuja nada. */
  uLevel: { value: number };
}

const liquidUniforms = (): LiquidUniforms => ({
  uTint: { value: new THREE.Color() }, uOpacity: { value: 0.5 }, uDye: { value: new THREE.Color() },
  uMixed: { value: 0 }, uPlume: { value: 0 }, uTime: { value: 0 }, uLevel: { value: 1e3 },
});

const liquid = (uniforms: LiquidUniforms, surface: boolean, side: THREE.Side = THREE.FrontSide) =>
  translucent(surface ? 'superficie' : 'liquido', `
    if (vAt.y > uLevel) discard;
    vec3 q = vAt * vec3(4.2, 2.6, 4.2) + vec3(0.0, uTime * 0.35, 0.0);
    float swirl = 0.68 * noise3(q + 1.7 * noise3(q * 1.4 - uTime * 0.2)) + 0.32 * noise3(q * 3.1 + uTime * 0.3);
    float dye = clamp(uMixed + uPlume * smoothstep(0.3, 0.82, swirl), 0.0, 1.0);
    vec3 tone = mix(uTint, uDye, dye);
    float density = mix(uOpacity, 0.93, dye);
    ${surface ? `
    bodyTint = mix(tone, vec3(1.0), 0.14);
    bodyAlpha = density * 0.92;` : `
    bool cut = !gl_FrontFacing;
    bodyTint = cut ? mix(tone, vec3(1.0), 0.14) : tone * mix(0.5, 1.0, smoothstep(0.0, 0.5, facing));
    bodyAlpha = cut ? density : clamp(density + 0.35 * (1.0 - smoothstep(0.0, 0.4, facing)), 0.0, 1.0);
    if (cut) totalSpecular *= 0.0;`}`,
  { side, toneMapped: false }, uniforms);

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, order = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.renderOrder = order;
  return m;
}

/** Vidrio en dos capas, para que lo de adentro quede entre la pared de atrás y la de adelante. */
export function glassShell(geometry: THREE.BufferGeometry, make = glass): THREE.Mesh[] {
  return [mesh(geometry, make(THREE.BackSide), 1), mesh(geometry, make(THREE.FrontSide), 5)];
}

// ---------- Texturas ----------

export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export const FONT = '"Montserrat Variable", sans-serif';

/** Mesa de resina gris, como las de laboratorio. */
export function buildBench(width: number, depth: number): THREE.Mesh {
  const map = paint(512, 256, (ctx) => {
    ctx.fillStyle = '#a9abb0';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(40,42,50,.13)';
      ctx.fillRect(Math.random() * 512, Math.random() * 256, 1.5, 1.5);
    }
  });
  const bench = mesh(new THREE.BoxGeometry(width, 0.12, depth), new THREE.MeshStandardMaterial({ map, roughness: 0.38 }));
  bench.receiveShadow = true;
  return bench;
}

export function buildShelf(width: number, depth: number): THREE.Mesh {
  const map = paint(1024, 256, (ctx) => {
    ctx.fillStyle = '#9a7350';
    ctx.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 190; i++) {
      const y = Math.random() * 256;
      ctx.strokeStyle = Math.random() < 0.6 ? `rgba(70,42,22,${0.05 + Math.random() * 0.16})` : 'rgba(226,186,140,.13)';
      ctx.lineWidth = 0.6 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(340, y + Math.random() * 14 - 7, 680, y + Math.random() * 14 - 7, 1024, y + Math.random() * 8 - 4);
      ctx.stroke();
    }
  });
  const shelf = mesh(new THREE.BoxGeometry(width, 0.09, depth), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }));
  shelf.receiveShadow = shelf.castShadow = true;
  return shelf;
}

// ---------- Vaso de precipitado ----------

export const BEAKER_RADIUS = 0.55;
export const BEAKER_HEIGHT = 1.2;
const FLOOR = 0.055;
const INNER = BEAKER_RADIUS - 0.035;
const FULL = 0.8;
const RINGS = 14;
const SPOKES = 48;

export class Beaker {
  readonly group = new THREE.Group();
  /** Fracción de llenado que se muestra; 1 llega a la marca de 50 mL. */
  private fill = 0;
  private ripple = 0;
  private plume = 0;
  private time = 0;
  private readonly uniforms = liquidUniforms();
  private readonly body: THREE.Mesh;
  private readonly surface: THREE.Mesh;
  private readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    const R = BEAKER_RADIUS;
    const H = BEAKER_HEIGHT;
    const wall = new THREE.LatheGeometry(v2([
      [0, 0.012], [R - 0.09, 0.012], [R - 0.03, 0.025], [R, 0.08], [R, H - 0.06], [R + 0.018, H - 0.02],
      [R + 0.05, H], [R + 0.052, H + 0.014], [R + 0.035, H + 0.022], [R - 0.005, H - 0.01], [INNER, H - 0.07],
      [INNER, 0.1], [INNER - 0.05, FLOOR], [0, FLOOR],
    ]), 72);
    // Pico para verter, a la izquierda.
    const p = wall.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getZ(i), -p.getX(i));
      const push = Math.exp(-((angle / 0.2) ** 2)) * THREE.MathUtils.smoothstep(p.getY(i), H - 0.13, H) * 0.1;
      p.setX(i, p.getX(i) - push);
    }
    wall.computeVertexNormals();

    this.body = mesh(new THREE.BufferGeometry(), liquid(this.uniforms, false), 3);
    this.surface = mesh(new THREE.RingGeometry(0.0001, INNER - 0.002, SPOKES, RINGS).rotateX(-Math.PI / 2), liquid(this.uniforms, true), 2);
    this.body.geometry = new THREE.LatheGeometry(
      v2([[0, 0], [INNER - 0.06, 0], [INNER - 0.015, 0.03], [INNER - 0.002, 0.07], [INNER - 0.002, 1]]), 64);

    const scale = paint(512, 512, (ctx) => {
      ctx.fillStyle = ctx.strokeStyle = '#ffffff';
      ctx.font = `700 74px ${FONT}`;
      ctx.lineJoin = 'round';
      ctx.textBaseline = 'middle';
      const y = (ml: number) => 482 - (ml / 50) * 400;
      for (let ml = 5; ml <= 50; ml += 5) {
        const major = ml % 10 === 0;
        const text = ml === 50 ? '50 mL' : String(ml);
        // Borde oscuro para que se lea sobre cualquier fondo, también el de la cámara.
        for (const [color, extra] of [['rgba(20,22,34,.8)', 9], ['#ffffff', 0]] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = (major ? 11 : 7) + extra;
          ctx.beginPath();
          ctx.moveTo(90, y(ml));
          ctx.lineTo(major ? 205 : 150, y(ml));
          ctx.stroke();
          ctx.lineWidth = extra * 1.5;
          if (major && extra) ctx.strokeText(text, 226, y(ml) + 4);
        }
        if (major) ctx.fillText(text, 226, y(ml) + 4);
      }
    });
    // 400 px de la textura equivalen a la altura de 50 mL.
    const printHeight = (FULL * 512) / 400;
    const print = mesh(
      new THREE.CylinderGeometry(R + 0.003, R + 0.003, printHeight, 32, 1, true, -0.72, 1.44),
      new THREE.MeshBasicMaterial({ map: scale, transparent: true, depthWrite: false }), 6);
    // El cero está 482 px por debajo del borde superior de la textura.
    print.position.y = FLOOR + (482 / 512 - 0.5) * printHeight;

    // Luz que atraviesa el líquido y tiñe la mesa.
    const spot = paint(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 1.5),
      new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.set(0.3, 0.004, -0.1);

    // Sombra tenue: el vidrio deja pasar casi toda la luz.
    const base = mesh(new THREE.TorusGeometry(R - 0.04, 0.03, 8, 48), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.04;
    base.castShadow = true;
    this.group.add(this.glow, base, ...glassShell(wall), this.surface, this.body, print);
    this.apply();
  }

  /** Altura de la superficie respecto de la base. */
  get surfaceY(): number { return FLOOR + this.fill * FULL; }

  get color(): THREE.Color { return this.uniforms.uDye.value; }

  setLiquid(tint: THREE.Color, opacity: number, dye: THREE.Color): void {
    this.uniforms.uTint.value.copy(tint);
    this.uniforms.uOpacity.value = opacity;
    this.uniforms.uDye.value.copy(dye);
  }

  /** Altura del mundo por encima de la cual no se dibuja líquido: mantiene horizontal el nivel al inclinar el vaso. */
  clip(level: number | null): void { this.uniforms.uLevel.value = level ?? 1e3; }

  disturb(amount: number): void { this.ripple = Math.min(1, Math.max(this.ripple, amount)); }

  addDye(): void { this.plume = 1; }

  update(dt: number, fill: number, mixed: number): void {
    const u = this.uniforms;
    this.time += dt;
    this.fill += (fill - this.fill) * (1 - Math.exp(-dt * 6));
    this.ripple *= Math.exp(-dt * 2.2);
    this.plume *= Math.exp(-dt * 0.9);
    u.uTime.value = this.time;
    u.uPlume.value = this.plume;
    // El color uniforme llega despacio, a medida que las volutas se deshacen.
    u.uMixed.value = mixed < u.uMixed.value ? mixed : u.uMixed.value + (mixed - u.uMixed.value) * (1 - Math.exp(-dt * 1.7));
    this.apply();
  }

  /** Sigue agitándose o cambiando. */
  get busy(): boolean { return this.ripple > 0.01 || this.plume > 0.01; }

  private apply(): void {
    const height = this.fill * FULL;
    this.body.visible = this.surface.visible = this.glow.visible = height > 0.012;
    if (!this.body.visible) return;
    this.body.position.y = FLOOR;
    this.body.scale.y = height;
    this.surface.position.y = FLOOR + height;
    const p = this.surface.geometry.attributes.position;
    for (let ring = 0; ring <= RINGS; ring++) {
      const r = ring / RINGS;
      // El líquido trepa un poco por el vidrio: es el menisco.
      const meniscus = 0.03 * r ** 14;
      const wave = this.ripple * 0.016 * Math.sin(r * 17 - this.time * 15) * (1 - r * 0.6);
      for (let s = 0; s <= SPOKES; s++) p.setY(ring * (SPOKES + 1) + s, meniscus + wave);
    }
    p.needsUpdate = true;
    this.surface.geometry.computeVertexNormals();
    const u = this.uniforms;
    this.glow.material.color.copy(u.uTint.value).lerp(u.uDye.value, u.uMixed.value);
    this.glow.material.opacity = 0.16 + 0.34 * u.uMixed.value;
  }
}

// ---------- Frascos ----------

export const BOTTLE_HALF = 0.5;
const BODY = 0.52;

export interface BottleSpec { label: string; color: THREE.Color; opacity: number; plastic: boolean }

/** Dibuja un objeto por encima de los demás. */
export function bringForward(object: THREE.Object3D, front: boolean): void {
  object.traverse((o) => {
    o.userData.order ??= o.renderOrder;
    o.renderOrder = o.userData.order + (front ? 10 : 0);
  });
}

export class Bottle {
  readonly group = new THREE.Group();
  readonly cap: THREE.Mesh;
  readonly label: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly uniforms = liquidUniforms();

  constructor({ label, color, opacity, plastic }: BottleSpec) {
    const h = BOTTLE_HALF;
    const wall = new THREE.LatheGeometry(v2([
      [0, -h], [BODY - 0.05, -h], [BODY - 0.012, -h + 0.018], [BODY, -h + 0.06], [BODY, 0.1], [BODY - 0.02, 0.17],
      [BODY - 0.09, 0.235], [0.22, 0.285], [0.17, 0.315], [0.165, h - 0.05], [0.19, h - 0.04], [0.19, h - 0.01], [0.165, h],
      [0.14, h - 0.01],
    ]), 56);
    if (plastic) {
      const body = mesh(wall, new THREE.MeshStandardMaterial({ color: 0xe9ebec, roughness: 0.42, side: THREE.DoubleSide }));
      body.castShadow = true;
      this.group.add(body);
    } else {
      const inner = new THREE.LatheGeometry(v2([
        [0, -h + 0.035], [BODY - 0.07, -h + 0.035], [BODY - 0.03, -h + 0.08], [BODY - 0.03, 0.1], [BODY - 0.05, 0.16],
        [BODY - 0.12, 0.215], [0.18, 0.275], [0.14, 0.31], [0.14, h - 0.02],
      ]), 48);
      this.uniforms.uTint.value.copy(color);
      this.uniforms.uOpacity.value = opacity;
      const content = mesh(inner, liquid(this.uniforms, false, THREE.DoubleSide), 3);
      content.castShadow = true;
      this.group.add(...glassShell(wall), content);
    }

    const map = paint(640, 400, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 640, 400);
      ctx.fillStyle = '#20406e';
      ctx.fillRect(0, 0, 640, 34);
      ctx.fillStyle = '#08090c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = label.split(' ');
      // Letras más altas que anchas: se leen mejor en el poco ancho visible de un cilindro.
      ctx.font = `700 100px ${FONT}`;
      const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
      const size = Math.min((100 * 545) / widest, 138);
      // Los nombres largos se estiran más, para que todos queden de altura parecida.
      const stretch = Math.min(1.75, (lines.length > 1 ? 150 : 185) / size);
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.scale(1, stretch);
      lines.forEach((line, i) => ctx.fillText(
        line, 320, 222 / stretch + (i - (lines.length - 1) / 2) * size * 0.92));
    });
    const arc = 2.2;
    this.label = new THREE.Mesh(
      new THREE.CylinderGeometry(BODY + 0.006, BODY + 0.006, 0.56, 40, 1, true, -arc / 2, arc),
      new THREE.MeshStandardMaterial({ map, roughness: 0.75, transparent: true }),
    );
    this.label.position.y = -0.18;
    this.label.renderOrder = 7;

    // Tapa rosca con estrías.
    const capShape = new THREE.CylinderGeometry(0.215, 0.215, 0.17, 72, 1);
    const p = capShape.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      if (r < 0.1) continue;
      const k = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2)) * 72) % 2 ? 0.95 : 1;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    capShape.computeVertexNormals();
    this.cap = mesh(capShape, new THREE.MeshStandardMaterial({ color: plastic ? 0xa32626 : 0x1d5fa8, roughness: 0.45 }), 7);
    this.cap.position.y = h - 0.02;
    this.cap.castShadow = true;
    this.group.add(this.label, this.cap);
  }

  /** La superficie del contenido queda horizontal aunque el frasco se incline. */
  update(angle = this.group.rotation.z): void {
    const tilt = Math.min(1, Math.abs(angle) / 1.6);
    this.uniforms.uLevel.value = this.group.getWorldPosition(new THREE.Vector3()).y
      + (0.13 - 0.1 * tilt) * this.group.getWorldScale(new THREE.Vector3()).y;
  }

  /** Dibuja el frasco por encima de los demás mientras está en la mano. */
  bringForward(front: boolean): void { bringForward(this.group, front); }
}

// ---------- Gotero ----------

export const DROPPER_TIP = 0.56;

export function buildDropper(ink: THREE.Color): THREE.Group {
  const group = new THREE.Group();
  const tube = new THREE.LatheGeometry(v2([
    [0.014, -DROPPER_TIP], [0.022, -0.46], [0.03, -0.38], [0.058, -0.3], [0.062, -0.26], [0.062, 0.2],
  ]), 28);
  const uniforms = liquidUniforms();
  uniforms.uTint.value.copy(ink);
  uniforms.uOpacity.value = 0.9;
  const content = mesh(
    new THREE.LatheGeometry(v2([[0.006, -0.55], [0.016, -0.44], [0.046, -0.3], [0.05, -0.02], [0, -0.01]]), 24),
    liquid(uniforms, false), 3);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.62 });
  const bulb = mesh(new THREE.LatheGeometry(v2([
    [0.105, 0.14], [0.108, 0.26], [0.085, 0.275], [0.08, 0.3], [0.098, 0.36], [0.102, 0.46], [0.085, 0.54], [0.045, 0.585], [0, 0.595],
  ]), 32), rubber, 4);
  bulb.castShadow = true;
  group.add(...glassShell(tube), content, bulb);
  return group;
}

/** Frasco ámbar del indicador; protege de la luz a los colorantes. */
export function buildIndicatorBottle(): THREE.Group {
  const group = new THREE.Group();
  const wall = new THREE.LatheGeometry(v2([
    [0, 0.01], [0.35, 0.01], [0.38, 0.04], [0.38, 0.42], [0.34, 0.49], [0.13, 0.55], [0.12, 0.66], [0.14, 0.67], [0.14, 0.69], [0.11, 0.69],
  ]), 44);
  const map = paint(512, 300, (ctx) => {
    ctx.fillStyle = '#f7f6f1';
    ctx.fillRect(0, 0, 512, 300);
    ctx.fillStyle = '#17181c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 90px ${FONT}`;
    ctx.scale(1, 1.25);
    ctx.fillText('Indicador', 256, 70);
    ctx.fillText('universal', 256, 168);
  });
  const label = mesh(
    new THREE.CylinderGeometry(0.386, 0.386, 0.36, 32, 1, true, -1.15, 2.3),
    new THREE.MeshStandardMaterial({ map, roughness: 0.75 }), 6);
  label.position.y = 0.23;
  const shells = glassShell(wall, amberGlass);
  shells[1].castShadow = true;
  group.add(...shells, label);
  return group;
}

// ---------- Chorro y gota ----------

const STEPS = 22;
const SIDES = 10;

export class Stream {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = liquidUniforms();

  constructor() {
    this.mesh = mesh(new THREE.CylinderGeometry(1, 1, 1, SIDES, STEPS, true), liquid(this.uniforms, false), 4);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Dibuja la parábola desde la boca del frasco hasta la superficie. */
  show(from: THREE.Vector3, toY: number, side: number, color: THREE.Color, opacity: number, time: number): number {
    this.uniforms.uTint.value.copy(color);
    this.uniforms.uOpacity.value = Math.max(0.42, opacity);
    const drop = Math.max(0.05, from.y - toY);
    const p = this.mesh.geometry.attributes.position;
    let end = from.x;
    for (let row = 0; row <= STEPS; row++) {
      const t = row / STEPS;
      // Cae cada vez más rápido, y por eso se adelgaza.
      const fall = drop * t;
      const x = from.x + side * 0.16 * Math.sqrt(t);
      const radius = (0.05 / (1 + fall * 1.1) ** 0.5) * (1 + 0.09 * Math.sin(fall * 21 - time * 30));
      for (let i = 0; i <= SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        p.setXYZ(row * (SIDES + 1) + i, x + Math.sin(a) * radius, from.y - fall, from.z + Math.cos(a) * radius);
      }
      end = x;
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.visible = true;
    return end;
  }
}

export function buildDrop(ink: THREE.Color): THREE.Mesh {
  const uniforms = liquidUniforms();
  uniforms.uTint.value.copy(ink);
  uniforms.uOpacity.value = 0.9;
  return mesh(new THREE.LatheGeometry(v2([
    [0, -0.042], [0.026, -0.034], [0.04, -0.01], [0.036, 0.016], [0.018, 0.045], [0.005, 0.07], [0, 0.078],
  ]), 20), liquid(uniforms, false), 4);
}
