import * as THREE from 'three';
import { Beaker, FONT, glassShell, mesh, paint, translucent, v2 } from './glassware';

/** Un material de laboratorio, con el origen en el centro de su base. */
export interface Equipment { object: THREE.Group; width: number; height: number }

const steel = () => new THREE.MeshStandardMaterial({ color: 0xc3c6cb, metalness: 1, roughness: 0.28 });
const brass = () => new THREE.MeshStandardMaterial({ color: 0xc99a4a, metalness: 1, roughness: 0.32 });
const plastic = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.42 });

function solid(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = mesh(geometry, material, 3);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Vidrio soplado a partir de su perfil. El aro invisible de la base le da una sombra tenue. */
function blown(profile: number[][], shadowRadius: number): THREE.Object3D[] {
  const ghost = mesh(
    new THREE.TorusGeometry(shadowRadius, 0.02, 6, 32), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ghost.rotation.x = Math.PI / 2;
  ghost.position.y = 0.03;
  ghost.castShadow = true;
  return [ghost, ...glassShell(new THREE.LatheGeometry(v2(profile), 56))];
}

function group(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
}

/** Graduación impresa sobre un cilindro o un cono, con borde oscuro para leerse sobre cualquier fondo. */
function graduation(
  bottomR: number, topR: number, height: number, arc: number,
  { divisions, every, label, thickness = 7, font = 54 }:
  { divisions: number; every: number; label?: (i: number) => string; thickness?: number; font?: number },
): THREE.Mesh {
  const w = 256;
  const h = Math.round(Math.min(2048, (w * height) / (arc * Math.max(bottomR, topR))));
  const map = paint(w, h, (ctx) => {
    ctx.font = `700 ${font}px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const [color, extra] of [['rgba(20,22,34,.75)', 7], ['#ffffff', 0]] as const) {
      ctx.strokeStyle = ctx.fillStyle = color;
      for (let i = 0; i <= divisions; i++) {
        const y = h - 30 - (i / divisions) * (h - 60);
        const major = i % every === 0;
        ctx.lineWidth = thickness * (major ? 1 : 0.65) + extra;
        ctx.beginPath();
        ctx.moveTo(16, y);
        ctx.lineTo(major ? 112 : 72, y);
        ctx.stroke();
        if (!major || !label) continue;
        ctx.lineWidth = extra * 1.6;
        if (extra) ctx.strokeText(label(i), 126, y + 3);
        else ctx.fillText(label(i), 126, y + 3);
      }
    }
  });
  return mesh(
    new THREE.CylinderGeometry(topR + 0.004, bottomR + 0.004, height, 24, 1, true, -arc / 2, arc),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), 6);
}

const ring = (radius: number, y: number, color = 0xffffff, thickness = 0.011) => {
  const m = mesh(new THREE.TorusGeometry(radius, thickness, 8, 40), new THREE.MeshBasicMaterial({ color }), 6);
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
};

const BUILDERS: Record<string, () => Equipment> = {
  vaso: () => ({ object: new Beaker().group, width: 1.34, height: 1.22 }),

  erlenmeyer: () => {
    const print = graduation(0.45, 0.29, 0.44, 1.1, { divisions: 4, every: 2, label: (i) => String(50 + i * 25), font: 66 });
    print.position.y = 0.42;
    return {
      object: group(...blown([
        [0, 0.012], [0.5, 0.012], [0.55, 0.03], [0.572, 0.08], [0.55, 0.14], [0.235, 0.86], [0.2, 0.95], [0.195, 1.14],
        [0.235, 1.17], [0.24, 1.195], [0.2, 1.2], [0.17, 1.17], [0.172, 0.95], [0.21, 0.85], [0.52, 0.14], [0.53, 0.07], [0.48, 0.04], [0, 0.04],
      ], 0.5), print),
      width: 1.15, height: 1.2,
    };
  },

  fiola: () => {
    const R = 0.43;
    const C = 0.4;
    const bulb: number[][] = [[0, 0.03], [0.2, 0.03]];
    for (let a = -1.05; a < 1.3; a += 0.12) bulb.push([R * Math.cos(a), C + R * Math.sin(a)]);
    const map = paint(512, 320, (ctx) => {
      ctx.font = `700 128px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 14;
      ctx.strokeStyle = 'rgba(20,22,34,.75)';
      ctx.fillStyle = '#ffffff';
      ['100', 'mL'].forEach((t, i) => { ctx.strokeText(t, 256, 95 + i * 128); ctx.fillText(t, 256, 95 + i * 128); });
    });
    // El centro del parche mira hacia la cámara (+z).
    const print = mesh(
      new THREE.SphereGeometry(R + 0.005, 24, 16, Math.PI / 2 - 0.7, 1.4, Math.PI / 2 - 0.44, 0.88),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), 6);
    print.position.y = C;
    return {
      object: group(...blown([
        ...bulb, [0.095, 0.86], [0.082, 0.95], [0.08, 1.4], [0.105, 1.42], [0.105, 1.47], [0.07, 1.47], [0.06, 0.95],
      ], 0.25), print, ring(0.083, 1.16),
      solid(new THREE.CylinderGeometry(0.1, 0.085, 0.11, 24), plastic(0x1d5fa8), 0, 1.5)),
      width: 0.88, height: 1.56,
    };
  },

  probeta: () => {
    const print = graduation(0.17, 0.17, 1.16, 2.1, { divisions: 20, every: 4, label: (i) => String(i * 5), thickness: 9, font: 74 });
    print.position.y = 0.76;
    const foot = solid(new THREE.CylinderGeometry(0.33, 0.37, 0.08, 6), plastic(0x1d5fa8), 0, 0.04);
    return {
      object: group(foot, ...blown([
        [0, 0.09], [0.12, 0.09], [0.17, 0.13], [0.17, 1.5], [0.2, 1.54], [0.2, 1.56], [0.16, 1.55], [0.148, 1.5], [0.148, 0.15], [0, 0.13],
      ], 0.2), print),
      width: 0.74, height: 1.56,
    };
  },

  pipeta: () => {
    const profile: number[][] = [[0.014, 0], [0.022, 0], [0.048, 0.16], [0.054, 0.5]];
    // Ensanchamiento suave entre 0,5 y 1,14 de altura.
    for (let i = 1; i < 24; i++) {
      const t = i / 24;
      profile.push([0.054 + 0.1 * Math.min(1, 1.35 * Math.sin(Math.PI * t) ** 1.4), 0.5 + 0.64 * t]);
    }
    profile.push([0.054, 1.14], [0.054, 1.7], [0.042, 1.7], [0.042, 1.14]);
    return {
      object: group(...blown(profile, 0.04), ring(0.056, 1.34, 0xf0b53a, 0.015), ring(0.056, 1.58, 0xd8443c, 0.015)),
      width: 0.32, height: 1.7,
    };
  },

  bureta: () => {
    const R = 0.088;
    const print = graduation(R, R, 1.2, 2.5, { divisions: 20, every: 5, thickness: 13 });
    print.position.y = 1.05;
    const blue = plastic(0x1d5fa8);
    const plug = solid(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 20).rotateZ(Math.PI / 2), plastic(0xf1f2f4), 0, 0.3);
    const grip = solid(new THREE.BoxGeometry(0.055, 0.22, 0.06), blue, 0.17, 0.3);
    const nut = solid(new THREE.CylinderGeometry(0.06, 0.06, 0.045, 20).rotateZ(Math.PI / 2), blue, -0.15, 0.3);
    return {
      object: group(...blown([
        [0.012, 0], [0.02, 0], [0.036, 0.14], [0.042, 0.24], [0.062, 0.27], [0.062, 0.33], [0.046, 0.36], [R, 0.45], [R, 1.72],
        [R + 0.018, 1.74], [R - 0.014, 1.73], [R - 0.014, 0.46], [0.02, 0.36],
      ], 0.04), print, plug, grip, nut),
      width: 0.38, height: 1.74,
    };
  },

  embudo: () => ({
    object: group(...blown([
      [0.03, 0], [0.05, 0.03], [0.062, 0.5], [0.09, 0.57], [0.53, 1.1], [0.55, 1.13], [0.535, 1.15], [0.5, 1.11], [0.07, 0.6],
      [0.045, 0.52], [0.035, 0.05], [0.03, 0],
    ], 0.06)),
    width: 1.1, height: 1.15,
  }),

  capsula: () => {
    const wall = new THREE.LatheGeometry(v2([
      [0, 0], [0.2, 0], [0.24, 0.02], [0.4, 0.14], [0.52, 0.32], [0.565, 0.46], [0.59, 0.475], [0.58, 0.49], [0.545, 0.475],
      [0.49, 0.33], [0.37, 0.17], [0.2, 0.07], [0, 0.055],
    ]), 64);
    const p = wall.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getZ(i), -p.getX(i));
      p.setX(i, p.getX(i) - Math.exp(-((angle / 0.2) ** 2)) * THREE.MathUtils.smoothstep(p.getY(i), 0.36, 0.49) * 0.1);
    }
    wall.computeVertexNormals();
    const bowl = solid(wall, new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.16, side: THREE.DoubleSide }));
    // Se inclina hacia quien mira, para que se vea que es hueca.
    bowl.rotation.x = 0.42;
    bowl.position.y = 0.08;
    return { object: group(bowl), width: 1.24, height: 0.78 };
  },

  luna: () => {
    const profile: number[][] = [];
    for (let i = 0; i <= 14; i++) { const r = (i / 14) * 0.56; profile.push([r, r * r * 0.42]); }
    profile.push([0.575, 0.14], [0.57, 0.155]);
    for (let i = 14; i >= 0; i--) { const r = (i / 14) * 0.55; profile.push([r, 0.022 + r * r * 0.42]); }
    const dish = group(...glassShell(new THREE.LatheGeometry(v2(profile), 72)));
    const rim = mesh(new THREE.TorusGeometry(0.57, 0.013, 10, 72), translucent('canto', `
      bodyTint = vec3(0.45, 0.58, 0.58); bodyAlpha = 0.75;`, {}), 5);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.147;
    rim.castShadow = true;
    dish.add(rim);
    dish.rotation.x = 1.0;
    dish.position.set(0, 0.49, -0.05);
    return { object: group(dish), width: 1.16, height: 1 };
  },

  bagueta: () => {
    const rod = mesh(new THREE.CapsuleGeometry(0.05, 1.48, 12, 28), translucent('varilla', `
      float rim = pow(1.0 - facing, 1.5);
      bodyTint = mix(vec3(0.80, 0.88, 0.88), vec3(0.22, 0.32, 0.33), rim);
      bodyAlpha = mix(0.4, 0.95, rim);`, {}), 5);
    rod.position.y = 0.79;
    rod.castShadow = true;
    return { object: group(rod), width: 0.1, height: 1.58 };
  },

  piceta: () => {
    const milky = (side: THREE.Side) => translucent('polietileno', `
      bodyTint = vec3(0.86, 0.89, 0.91) * mix(0.62, 1.0, smoothstep(0.0, 0.6, facing));
      bodyAlpha = mix(0.6, 0.85, 1.0 - facing);`, { side, roughness: 0.35 });
    const shells = glassShell(new THREE.LatheGeometry(v2([
      [0, 0.01], [0.33, 0.01], [0.37, 0.05], [0.37, 0.72], [0.33, 0.83], [0.2, 0.92], [0.17, 0.95], [0.17, 1],
    ]), 48), milky);
    shells[1].castShadow = true;
    const water = mesh(new THREE.CylinderGeometry(0.345, 0.33, 0.52, 40), new THREE.MeshStandardMaterial({
      color: 0x9cc4dc, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false }), 3);
    water.position.y = 0.29;
    const spout = new THREE.CatmullRomCurve3([
      [0, 1.05], [0, 1.24], [-0.03, 1.32], [-0.12, 1.345], [-0.3, 1.27], [-0.5, 1.17],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const map = paint(512, 300, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 512, 300);
      ctx.fillStyle = '#20406e';
      ctx.fillRect(0, 0, 512, 30);
      ctx.fillStyle = '#08090c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 96px ${FONT}`;
      ctx.fillText('Agua', 256, 110);
      ctx.fillText('destilada', 256, 220);
    });
    const label = mesh(new THREE.CylinderGeometry(0.376, 0.376, 0.4, 32, 1, true, -1.1, 2.2),
      new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), 6);
    label.position.y = 0.42;
    return {
      object: group(...shells, water, label,
        solid(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 40), plastic(0x1d5fa8), 0, 1.02),
        solid(new THREE.TubeGeometry(spout, 40, 0.032, 12), plastic(0xdfe6ea))),
      width: 0.95, height: 1.38,
    };
  },

  estufa: () => {
    const shell = new THREE.MeshStandardMaterial({ color: 0xd9dce0, metalness: 0.25, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.5 });
    const display = paint(256, 96, (ctx) => {
      ctx.fillStyle = '#16080a';
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = '#ff6a4d';
      ctx.font = `700 76px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('90 °C', 128, 52);
    });
    const glow = solid(new THREE.BoxGeometry(0.72, 0.5, 0.02), new THREE.MeshStandardMaterial({ color: 0x241a18, emissive: 0xff7a2a, emissiveIntensity: 0, roughness: 0.12 }), -0.08, 0.58, 0.36);
    glow.name = 'ventana';
    const screen = mesh(new THREE.PlaneGeometry(0.4, 0.15), new THREE.MeshBasicMaterial({ map: display, toneMapped: false }), 4);
    screen.position.set(-0.2, 0.15, 0.356);
    return {
      object: group(
        solid(new THREE.BoxGeometry(1.16, 0.96, 0.7), shell, 0, 0.5), solid(new THREE.BoxGeometry(0.86, 0.64, 0.02), dark, -0.08, 0.58, 0.352),
        glow, screen, solid(new THREE.BoxGeometry(0.04, 0.4, 0.06), dark, 0.45, 0.58, 0.38),
        solid(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 24).rotateX(Math.PI / 2), dark, 0.25, 0.15, 0.37),
        solid(new THREE.BoxGeometry(1.06, 0.03, 0.6), dark, 0, 0.005),
      ),
      width: 1.16, height: 0.98,
    };
  },

  balanza: () => {
    const shell = plastic(0xd9dde2);
    return {
      object: group(
        solid(new THREE.BoxGeometry(1, 0.24, 0.66), shell, 0, 0.14), solid(new THREE.BoxGeometry(0.72, 0.2, 0.02), plastic(0x23262e), 0, 0.14, 0.335),
        solid(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 24), steel(), 0, 0.29), solid(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 56), steel(), 0, 0.345),
      ),
      width: 1, height: 0.36,
    };
  },

  mechero: () => {
    const metal = steel();
    const gold = brass();
    const hole = mesh(new THREE.CircleGeometry(0.036, 24), new THREE.MeshBasicMaterial({ color: 0x0b0b0d }), 4);
    hole.scale.y = 1.5;
    hole.position.set(0, 0.37, 0.108);
    const collar = solid(new THREE.CylinderGeometry(0.105, 0.105, 0.2, 40), metal, 0, 0.37);
    return {
      object: group(
        solid(new THREE.LatheGeometry(v2([[0, 0], [0.4, 0], [0.42, 0.02], [0.42, 0.06], [0.38, 0.09], [0.16, 0.16], [0.11, 0.2], [0.09, 0.27], [0, 0.27]]), 56),
          new THREE.MeshStandardMaterial({ color: 0x4b4e55, metalness: 0.7, roughness: 0.42 })),
        collar, hole,
        solid(new THREE.LatheGeometry(v2([[0.075, 0.45], [0.075, 1.32], [0.092, 1.33], [0.092, 1.4], [0.065, 1.4], [0.062, 1.1]]), 40), metal),
        // Entrada de gas a la derecha y válvula a la izquierda.
        solid(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 20).rotateZ(Math.PI / 2), gold, 0.24, 0.23),
        ...[0.3, 0.35, 0.4].map((x) => solid(new THREE.CylinderGeometry(0.038, 0.052, 0.035, 20).rotateZ(Math.PI / 2), gold, x, 0.23)),
        solid(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 16).rotateZ(Math.PI / 2), gold, -0.18, 0.23),
        solid(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14).rotateZ(Math.PI / 2), gold, -0.3, 0.23),
      ),
      width: 0.86, height: 1.4,
    };
  },
};

/** Arma un material centrado en el origen y ajustado a un cuadro de lado `size`. */
export function buildEquipment(id: string, size: number): Equipment {
  const { object, width, height } = BUILDERS[id]();
  const scale = size / Math.max(width, height);
  object.scale.setScalar(scale);
  object.position.y = (-height * scale) / 2;
  return { object: group(object), width: width * scale, height: height * scale };
}

/** Lo que dice una placa. `most` es el alto máximo de la letra: 400 equivale a una unidad de la escena. */
export interface PlateText { name: string; width: number; height: number; most: number }

/** Dibuja la placa centrada en el origen. Una unidad del lienzo es una unidad de la escena. */
export function drawPlate(ctx: CanvasRenderingContext2D, { name, width, height, most }: PlateText, color: string): void {
  const k = 400;
  const [w, h] = [width * k, height * k];
  ctx.save();
  ctx.scale(1 / k, 1 / k);
  ctx.fillStyle = color;
  // Un poco más grande que el hueco, para que no quede un borde vacío.
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 23);
  ctx.fill();
  ctx.fillStyle = '#08090c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = name.split(' ');
  const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : words;
  let size = lines.length > 1 ? Math.min(76, h * 0.5) : most;
  ctx.font = `700 ${size}px ${FONT}`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  size *= Math.min(1, (w - 30) / widest);
  ctx.font = `700 ${size}px ${FONT}`;
  lines.forEach((line, i) => ctx.fillText(line, 0, 4 + (i - (lines.length - 1) / 2) * size * 0.93));
  ctx.restore();
}

/** Placa con el nombre, para el borde del estante: un hueco en la escena por el que se ve `drawPlate`. */
export function buildPlate(name: string, width: number, height: number, most = 100): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  const r = 0.055;
  const [x, y] = [width / 2, height / 2];
  const shape = new THREE.Shape();
  shape.moveTo(r - x, -y);
  shape.lineTo(x - r, -y).absarc(x - r, r - y, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(r - x, y).absarc(r - x, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, r - y).absarc(r - x, r - y, r, Math.PI, 1.5 * Math.PI, false);
  const plate = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 5),
    // Reemplaza lo que haya por transparencia total; el color solo lo usa `drawPlate`.
    new THREE.MeshBasicMaterial({ opacity: 0, blending: THREE.NoBlending, premultipliedAlpha: true, toneMapped: false }));
  plate.userData.plate = { name, width, height, most } satisfies PlateText;
  return plate;
}
