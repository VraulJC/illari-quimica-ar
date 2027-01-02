import * as THREE from 'three';
import { buildRuler, type Pose, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildPlate } from './equipment';
import { Bottle, buildDrop, glassShell, mesh, v2 } from './glassware';
import { GRAHAM_RACK, grahamPlate, type GrahamRun, type GrahamToolId, PACES } from './graham';

// Medidas sobre la mesa, desde su superficie.
const TUBE = { half: 1.5, y: 1.05, radius: 0.19 };
/** Donde esperan los algodones. */
const COTTON = { x: 1.35, y: 0.15, z: 0.95 };
const RULER = 1.25;
const DROP_EVERY = 0.16;

const { lerp, clamp } = THREE.MathUtils;
type Mist = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** Mota de algodón con el nombre de lo que lleva. */
function buildCotton(name: string): THREE.Group {
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const cotton = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const puff = mesh(new THREE.SphereGeometry(0.1 + (i % 3) * 0.018, 14, 12), white, 4);
    const a = (i / 8) * Math.PI * 2;
    puff.position.set(i === 8 ? 0 : Math.cos(a) * 0.07, i === 8 ? 0 : Math.sin(a) * 0.085, ((i * 7) % 5 - 2) * 0.03);
    puff.castShadow = true;
    cotton.add(puff);
  }
  const plate = buildPlate(name, 0.46, 0.24, 78);
  plate.position.set(0, 0.34, 0.05);
  cotton.add(plate);
  return cotton;
}

function buildTowel(): THREE.Group {
  const roll = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.72, 40), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 1 }), 3);
  const core = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.73, 24), new THREE.MeshStandardMaterial({ color: 0xa9825a, roughness: 0.9 }), 3);
  const sheet = mesh(new THREE.BoxGeometry(0.34, 0.7, 0.012), roll.material as THREE.Material, 3);
  sheet.position.set(0.2, -0.01, 0.22);
  for (const part of [roll, sheet]) part.castShadow = true;
  return new THREE.Group().add(roll, core, sheet);
}

/** Ley de Graham: dos gases que avanzan por un tubo desde extremos opuestos. */
export class GrahamLab extends WorkBench<GrahamRun> {
  private readonly left = buildCotton('NH₃');
  private readonly fast = buildCotton('NH₃');
  private readonly slow = buildCotton('HCl');
  private readonly blue = this.mist(0x6fb7ff);
  private readonly amber = this.mist(0xffc46b);
  private readonly ring = this.mist(0xffffff);
  private readonly wet = new THREE.Group();
  private readonly droplet = buildDrop(WATERY);
  private whiteness = 0;

  constructor(renderer: THREE.WebGLRenderer, practice: () => GrahamRun) {
    super(renderer, practice, PACES.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const bottles: [GrahamToolId, string, number][] = [['amoniaco', 'NH₃ 15\u00a0M', 0xd3e4ee], ['acido', 'HCl 12\u00a0M', 0xe2e8b0], ['agua', 'H₂O', 0xc4dbe6], ['vinagre', 'Vinagre', 0xe9e6d2]];
    for (const [id, label, color] of bottles) this.addBottle(id, new Bottle({ label, color: new THREE.Color(color), opacity: 0.38, plastic: false }), grahamPlate(id));
    this.addTool({ id: 'papel', object: buildTowel(), base: 0.37 }, grahamPlate('papel'));
    this.addTool({ id: 'regla', object: buildRuler(RULER, 30), base: 0.12, scale: 0.9 }, grahamPlate('regla'));
    this.addTool({ id: 'algodon', object: this.left, placed: 'monta', heldScale: 1 });
    this.addProduct({ id: 'rapido', object: this.fast, bench: new THREE.Vector3(-TUBE.half, TUBE.y, Z), base: 0.16, middle: 0, scale: 1, storedScale: 1 });
    this.addProduct({ id: 'lento', object: this.slow, bench: new THREE.Vector3(TUBE.half, TUBE.y, Z), base: 0.16, middle: 0, scale: 1, storedScale: 1 });

    const r = TUBE.radius;
    const wall = new THREE.LatheGeometry(v2([[r - 0.018, -TUBE.half], [r, -TUBE.half], [r, TUBE.half], [r - 0.018, TUBE.half], [r - 0.018, -TUBE.half]]), 48).rotateZ(Math.PI / 2);
    const tube = new THREE.Group().add(...glassShell(wall), this.blue, this.amber, this.ring, this.wet);
    tube.position.set(0, TUBE.y, Z);
    const water = new THREE.MeshStandardMaterial({ color: 0xbfe4fb, roughness: 0.05, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 26; i++) {
      const bead = mesh(new THREE.SphereGeometry(0.018 + (i % 4) * 0.007, 10, 8), water, 6);
      const a = -0.9 + ((i * 37) % 26) / 26 * 1.9;
      bead.position.set(-1.35 + (i / 25) * 2.7, Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9);
      this.wet.add(bead);
    }
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3c3f47, metalness: 0.6, roughness: 0.45 });
    for (const x of [-0.95, 0.95]) {
      const base = mesh(new THREE.BoxGeometry(0.5, 0.05, 0.42), dark);
      base.position.set(x, 0.025, Z - 0.1);
      const rod = mesh(new THREE.CylinderGeometry(0.026, 0.026, TUBE.y, 16), steel);
      rod.position.set(x, TUBE.y / 2, Z - 0.1);
      const clamp = mesh(new THREE.TorusGeometry(r + 0.015, 0.022, 10, 40).rotateY(Math.PI / 2), dark, 4);
      clamp.position.set(x, TUBE.y, Z);
      for (const part of [base, rod, clamp]) part.castShadow = true;
      this.bench.add(base, rod, clamp);
    }
    this.bench.add(tube);
    this.droplet.scale.setScalar(1.3);
    this.scene.add(this.droplet);
  }

  private mist(color: number): Mist {
    return mesh(new THREE.CylinderGeometry(TUBE.radius - 0.03, TUBE.radius - 0.03, 1, 36).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }), 3) as Mist;
  }

  protected home(tool: Tool, run: GrahamRun): number | 'mesa' | null {
    if (tool.id === 'algodon') return run.ready ? null : 'mesa';
    return GRAHAM_RACK.indexOf(tool.id as GrahamToolId);
  }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(-COTTON.x, COTTON.y, COTTON.z); }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    if (tool === 'amoniaco') return -COTTON.x;
    if (tool === 'acido') return COTTON.x;
    if (tool === 'algodon') return -TUBE.half;
    return tool === 'regla' && run.mode === 'avanzado' ? (run.probe === 'amoniaco' ? -0.8 : 0.8) : 0;
  }

  /** En avanzado, la regla mide desde el extremo más cercano. */
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && !run.active && run.mode === 'avanzado') {
      const probe = at.x < 0 ? 'amoniaco' : 'acido';
      if (probe !== run.probe) { run.probe = probe; this.retarget(); }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: GrahamRun, active: boolean): Pose | null {
    const id = tool.id as GrahamToolId;
    if (id === 'algodon') return active || run.mounted ? this.on(-TUBE.half, TUBE.y) : null;
    if (!active) return null;
    switch (id) {
      case 'amoniaco': case 'acido': return this.on(this.targetX(id) + 0.42, COTTON.y + 0.72, 1.78, 0.72, COTTON.z);
      case 'papel': return this.on(lerp(-1.1, 1.1, run.dry), TUBE.y + 0.05, Math.PI / 2, 0.8, Z + 0.35);
      case 'regla': return this.on(0, TUBE.y - 0.42, 0, (TUBE.half * 2) / RULER, Z + 0.2);
      default: return null;
    }
  }

  protected updateBench(run: GrahamRun, dt: number): void {
    const origin = this.bench.position;
    this.fast.visible = run.ready;
    if (!run.ready) {
      // El otro algodón se mueve igual que el que se lleva en la mano.
      this.slow.position.copy(this.left.position);
      this.slow.position.x = 2 * origin.x - this.left.position.x;
      this.slow.scale.copy(this.left.scale);
    }

    const { active } = run;
    const wetting = active === 'amoniaco' || active === 'acido' ? active : null;
    const mouth = wetting && this.mouth(wetting, this.targetX(wetting));
    this.droplet.visible = Boolean(mouth);
    if (mouth) {
      const t = (this.time % DROP_EVERY) / DROP_EVERY;
      this.droplet.position.set(mouth.x - 0.04, lerp(mouth.y, origin.y + COTTON.y + 0.1, t * t), mouth.z);
    }

    this.wet.visible = run.dry < 1;
    this.wet.children.forEach((bead, i) => { bead.visible = i / this.wet.children.length >= run.dry; });

    const length = TUBE.half * 2;
    const meet = run.ringAt;
    const front = (m: Mist, share: number, side: -1 | 1) => {
      const reach = share * run.travel * length;
      m.visible = reach > 0.01;
      m.scale.x = Math.max(0.001, reach);
      m.position.x = side * (TUBE.half - reach / 2);
      m.material.opacity = 0.34 * (1 - 0.65 * this.whiteness);
    };
    front(this.blue, meet, -1);
    front(this.amber, 1 - meet, 1);
    this.whiteness = run.travel >= 1 ? Math.min(1, this.whiteness + dt / 0.8) : 0;
    this.ring.visible = this.whiteness > 0.01;
    this.ring.position.x = -TUBE.half + meet * length;
    this.ring.scale.x = 0.05 + 0.07 * this.whiteness;
    this.ring.material.opacity = clamp(this.whiteness, 0, 0.95);

    const value = (n: number | null) => `${n === null ? '-\u00a0-' : n.toFixed(1).replace('.', ',')}\u00a0cm`;
    this.sign('NH₃', value(run.distance.amoniaco), -0.9, 1.1);
    this.sign('HCl', value(run.distance.acido), 0.9, 1.1);
  }
}
