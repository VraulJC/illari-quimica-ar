import * as THREE from 'three';
import { Bubbles, buildFlame, buildSolid, buildThermometer, buildTube, type Fill, grains, type Pose, type Product, ROD, type Solid, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildEquipment } from './equipment';
import { Bottle, FONT, mesh, paint } from './glassware';
import { solubility, SOLUBILITY_RACK, solubilityPlate, type SolubilityRun, type SolubilityToolId, turnSlots } from './solubility';

// Medidas sobre la mesa, desde su superficie.
const BATH = { y: 0.66, height: 0.66, depth: 0.62, level: 0.5 };
const TUBE = { y: 0.72, height: 1, radius: 0.19 };
const SPACING = 0.66;
const CENTER = -0.86;
const BURNER = 0.62;
const CHART = { x: 1.28, y: 1.12, width: 1.36, height: 1.36 };
const FLAKES = 12;

const { clamp, lerp } = THREE.MathUtils;

/** Curva de solubilidad con los puntos medidos. */
function drawChart(points: { t: number; s: number }[], known: boolean): THREE.CanvasTexture {
  return paint(1024, 1024, (ctx) => {
    const x = (t: number) => 215 + ((t - 30) / 70) * 750;
    const y = (s: number) => 800 - (s / 250) * 650;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.textBaseline = 'middle';
    ctx.font = `700 92px ${FONT}`;
    ctx.lineWidth = 4;
    for (let t = 40; t <= 100; t += 20) {
      ctx.strokeStyle = '#c9d3e0';
      ctx.beginPath(); ctx.moveTo(x(t), y(0)); ctx.lineTo(x(t), y(250)); ctx.stroke();
      ctx.fillStyle = '#14161c';
      ctx.textAlign = 'center';
      ctx.fillText(String(t), Math.min(x(t), 935), 858);
    }
    for (let s = 0; s <= 200; s += 100) {
      ctx.beginPath(); ctx.moveTo(x(30), y(s)); ctx.lineTo(x(100), y(s)); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(String(s), 196, y(s));
    }
    ctx.textAlign = 'left';
    ctx.fillText('g / 100 mL', 30, 68);
    ctx.textAlign = 'center';
    ctx.fillText('Temperatura (°C)', x(62), 962);
    ctx.strokeStyle = '#14161c';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(x(30), y(250)); ctx.lineTo(x(30), y(0)); ctx.lineTo(x(100), y(0)); ctx.stroke();
    if (known) {
      ctx.strokeStyle = '#1b2f6e';
      ctx.lineWidth = 16;
      ctx.beginPath();
      for (let t = 30; t <= 100; t += 1) ctx.lineTo(x(t), y(solubility(t)));
      ctx.stroke();
    }
    ctx.fillStyle = '#b3261e';
    for (const { t, s } of points) { ctx.beginPath(); ctx.arc(x(Math.max(30, t)), y(s), 32, 0, Math.PI * 2); ctx.fill(); }
  });
}

export function buildIce(): THREE.Group {
  const ice = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0xcfeaf7, roughness: 0.12, transparent: true, opacity: 0.8 });
  for (const [x, y, turn] of [[-0.2, -0.16, 0.2], [0.2, -0.16, -0.35], [0, 0.17, 0.5]]) {
    const cube = mesh(new THREE.BoxGeometry(0.33, 0.33, 0.33), material, 3);
    cube.position.set(x, y, 0);
    cube.rotation.y = turn;
    cube.castShadow = true;
    ice.add(cube);
  }
  return ice;
}

interface TubeView { group: THREE.Group; fill: Fill; heap: Solid; flakes: THREE.Group; x: number }

/** Solubilidad del KNO₃: tubos en un baño de agua que se calienta y se enfría. */
export class SolubilityLab extends WorkBench<SolubilityRun> {
  private readonly tubes: TubeView[] = [];
  private readonly flame = buildFlame();
  private readonly flames = new THREE.Group();
  private readonly boil = new Bubbles();
  private readonly column: THREE.Mesh;
  private readonly chart: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private charted = '';

  constructor(renderer: THREE.WebGLRenderer, practice: () => SolubilityRun) {
    const { mode, count } = practice();
    super(renderer, practice, turnSlots(mode).map(({ id, name }, i) => ({ id, name, column: i - (count - 1) / 2 })));
    this.addBottle('nitrato', new Bottle({ label: 'KNO₃', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), solubilityPlate('nitrato'));
    this.addBottle('agua', new Bottle({ label: 'H₂O', color: WATERY, opacity: 0.35, plastic: false }), solubilityPlate('agua'));
    this.addBottle('sal', new Bottle({ label: 'NaCl', color: new THREE.Color(0xf6f6f2), opacity: 1, plastic: true }), solubilityPlate('sal'));
    const burner = buildEquipment('mechero', BURNER);
    for (const x of [-0.06, 0.06, 0]) {
      const f = x ? this.flame.clone() : this.flame;
      f.visible = true;
      f.position.set(x / 4, BURNER / 2 - 0.05, 0);
      f.scale.setScalar(0.55);
      this.flames.add(f);
    }
    burner.object.add(this.flames);
    this.addTool({ id: 'mechero', object: burner.object, base: 0.43, scale: 1.38, heldScale: 1, placed: 'monta' }, solubilityPlate('mechero'));
    this.addTool({ id: 'hielo', object: buildIce(), base: 0.33 }, solubilityPlate('hielo'));
    const { object, column } = buildThermometer();
    this.column = column;
    this.addTool({ id: 'termometro', object, base: ROD * 0.4, scale: 0.8, heldScale: 1 }, solubilityPlate('termometro'));

    const grain = grains();
    const speck = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < count; i++) {
      const { object: glass, fill } = buildTube(TUBE.radius, TUBE.height);
      const heap = buildSolid(grain, [[0.07, 0], [0.13, 0.05], [0.165, 0.18], [0.16, 0.85], [0.08, 1], [0, 1]]);
      heap.position.y = 0.03;
      const flakes = new THREE.Group();
      for (let k = 0; k < FLAKES; k++) {
        const flake = mesh(new THREE.BoxGeometry(0.012, 0.055, 0.012), speck, 4);
        flake.rotation.set(k, 0, k * 1.7);
        flakes.add(flake);
      }
      glass.add(heap, flakes);
      const x = CENTER + (i - (count - 1) / 2) * SPACING;
      this.tubes.push({ group: glass, fill, heap, flakes, x });
      this.addProduct({ id: String(i), object: new THREE.Group().add(glass), bench: new THREE.Vector3(x, TUBE.y, Z), base: 0, middle: 0.5, scale: 1, storedScale: 0.68 });
    }

    const width = SPACING * (count - 1) + 0.66;
    const box = (w: number, h: number, d: number, material: THREE.Material, y: number, order: number) => {
      const m = mesh(new THREE.BoxGeometry(w, h, d), material, order);
      m.position.set(CENTER, y, Z);
      this.bench.add(m);
      return m;
    };
    box(width, BATH.height, BATH.depth, new THREE.MeshStandardMaterial({ color: 0xe4f4fa, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }), BATH.y + BATH.height / 2, 5);
    box(width - 0.05, BATH.level, BATH.depth - 0.05, new THREE.MeshStandardMaterial({ color: 0x5fa8d8, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }), BATH.y + 0.03 + BATH.level / 2, 2);
    const rim = new THREE.MeshStandardMaterial({ color: 0xdff1f7, roughness: 0.1, transparent: true, opacity: 0.8 });
    box(width + 0.04, 0.03, BATH.depth + 0.04, rim, BATH.y, 2);
    for (const side of [-1, 1]) {
      const edge = mesh(new THREE.BoxGeometry(0.025, BATH.height, 0.025), rim, 6);
      edge.position.set(CENTER + side * width / 2, BATH.y + BATH.height / 2, Z + BATH.depth / 2);
      this.bench.add(edge);
    }
    const lip = mesh(new THREE.BoxGeometry(width + 0.03, 0.025, 0.025), rim, 6);
    lip.position.set(CENTER, BATH.y + BATH.height, Z + BATH.depth / 2);
    this.bench.add(lip);
    const dark = new THREE.MeshStandardMaterial({ color: 0x3c3f47, metalness: 0.6, roughness: 0.45 });
    box(width + 0.1, 0.03, BATH.depth + 0.1, dark, BATH.y - 0.03, 1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.CylinderGeometry(0.022, 0.022, BATH.y - 0.03, 12), dark);
      leg.position.set(CENTER + sx * (width / 2), (BATH.y - 0.03) / 2, Z + sz * 0.3);
      leg.castShadow = true;
      this.bench.add(leg);
    }

    // Los tubos están juntos: se exige estar sobre uno, y no solo pasar.
    this.reach = SPACING / 2 + 0.01;
    this.dwell = 0.4;

    this.chart = new THREE.Mesh(new THREE.PlaneGeometry(CHART.width, CHART.height), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.chart.position.set(CHART.x, CHART.y, -0.3);
    this.bench.add(this.chart);
    this.scene.add(this.boil.mesh);
  }

  protected home(tool: Tool): number { return SOLUBILITY_RACK.indexOf(tool.id as SolubilityToolId); }

  protected targetX(tool: string | null): number {
    // Para mostrar dónde soltar algo se puede pedir un tubo por su número.
    const at = this.tubes[Number(tool ?? NaN)];
    return at ? at.x : tool === 'nitrato' || tool === 'termometro' ? this.tubes[this.practice().probe].x : CENTER;
  }

  /** Lo que va en un solo tubo apunta al más cercano a la mano. */
  override update(dt: number): void {
    const run = this.practice();
    const at = this.handAt;
    if (at && (!run.active || run.active === 'nitrato' || run.active === 'termometro')) {
      const away = (i: number) => Math.abs(this.tubes[i].x - at.x);
      const near = this.tubes.reduce((best, _, i) => (away(i) < away(best) ? i : best), 0);
      // Un margen evita que el temblor de la mano cambie de tubo.
      if (near !== run.probe && away(near) < away(run.probe) - (run.active ? 0.2 : 0)) {
        run.end();
        run.probe = near;
        this.retarget();
      }
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: SolubilityRun, active: boolean): Pose | null {
    if (!active) return null;
    const mouth = TUBE.y + TUBE.height;
    switch (tool.id as SolubilityToolId) {
      case 'nitrato': return this.on(this.tubes[run.probe].x + 0.42, mouth + 0.17, 1.78, 0.66);
      case 'agua': {
        const i = Math.min(run.count - 1, Math.floor(run.water));
        return this.on(this.tubes[i].x + 0.42, mouth + 0.17, 1.78, 0.66);
      }
      case 'mechero': return this.on(CENTER, BURNER / 2);
      case 'termometro': return this.on(this.tubes[run.probe].x, TUBE.y + 0.12 + ROD / 2);
      default: return null;
    }
  }

  protected override carried(product: Product): string | null { return this.practice().turnOf(Number(product.id)); }

  protected updateBench(run: SolubilityRun, dt: number): void {
    const origin = this.bench.position;
    const { active } = run;
    this.tubes.forEach(({ fill, heap, flakes }, i) => {
      const water = clamp(run.water - i, 0, 1);
      const solid = run.solid(i);
      const level = water * 0.44 + (water ? (run.masses[i] - solid) * 0.05 : 0);
      fill.visible = water > 0.02;
      fill.scale.y = Math.max(0.01, level);
      heap.visible = solid > 0.015;
      const width = lerp(0.8, 1, clamp(solid * 2, 0, 1));
      heap.scale.set(width, heap.scale.y + (Math.max(0.01, solid * 0.19) - heap.scale.y) * (1 - Math.exp(-dt * 7)), width);
      // Cristales que se forman en el líquido y caen.
      flakes.visible = run.crystals(i) && !run.ready;
      flakes.children.forEach((flake, k) => {
        const fall = (this.time * 0.35 + k / FLAKES) % 1;
        const a = k * 2.4;
        flake.position.set(Math.cos(a) * 0.1, lerp(level, 0.05, fall), Math.sin(a) * 0.1);
      });
    });

    if (active === 'nitrato' || active === 'agua') {
      const tube = active === 'nitrato' ? run.probe : Math.min(run.count - 1, Math.floor(run.water));
      const { x } = this.tubes[tube];
      const mouth = this.mouth(active, x);
      if (mouth) this.stream.show(mouth, origin.y + TUBE.y + 0.15 + (active === 'nitrato' ? run.masses[tube] * 0.19 : 0.1), -0.15, active === 'nitrato' ? new THREE.Color(0xffffff) : WATERY, active === 'nitrato' ? 1 : 0.45, this.time);
    }

    this.flames.visible = run.heating;
    this.flames.scale.y = 1 + 0.12 * Math.sin(this.time * 31);
    this.boil.show(new THREE.Vector3(origin.x + CENTER, origin.y + BATH.y + 0.06, Z), SPACING * 0.5 * run.count - 0.1, BATH.level - 0.06, this.time, clamp((run.bath - 78) / 20, 0, 1) * 0.8);
    this.column.scale.y = clamp((run.bath + 5) / 110, 0.03, 1) * (ROD - 0.25);
    this.sign('Baño', `${Math.round(run.bath)}\u00a0°C`, CHART.x, 1.1);

    const key = `${run.points.map(({ t, s }) => `${t}:${s}`)}|${run.ready}`;
    if (key !== this.charted) {
      this.charted = key;
      this.chart.material.map?.dispose();
      this.chart.material.map = drawChart(run.points, run.ready);
      this.chart.material.needsUpdate = true;
    }
  }
}
