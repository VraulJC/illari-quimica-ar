import * as THREE from 'three';
import { CLEAR, type Pose, type Tool, WATERY, WorkBench, Z } from './bench';
import { buildEquipment, buildPlate } from './equipment';
import { Beaker, Bottle, buildDrop, FONT, glassShell, mesh, paint, v2 } from './glassware';
import { buildPipette, type Liquid, levelOf, liquid, PIPETTE, VolumetricFlask } from './solutionlab';
import { BURETTE, PINKS, TITRATION_RACK, type TitrationRun, titrationPlate, type TitrationToolId } from './titration';

// Medidas sobre la mesa, desde su superficie.
const FLASK_X = -0.7;
const FLASK_H = 0.84;
/** El matraz se dibuja con 1,2 de alto en sus propias medidas. */
const FLASK_K = FLASK_H / 1.2;
const TAP_Y = 1.1;
const TUBE = { bottom: 1.17, top: 2.2, radius: 0.085 };
const CUP = { x: 1.35, scale: 0.72 };
const FIOLA = { x: 0.42, scale: 0.8 };
/** Cuánto hay que jalar la llave para abrirla toda. */
const PULL = 0.75;
const PALE = new THREE.Color(0xff9cc8);
const PINK = new THREE.Color(0xd81b72);
const VINEGAR = new THREE.Color(0xe2c877);

/** Bureta con su graduación, de 0 arriba a 25 abajo. */
function buildBurette(): { object: THREE.Group; fill: Liquid } {
  const { bottom, top, radius } = TUBE;
  const object = new THREE.Group();
  const scale = paint(160, 1024, (ctx) => {
    ctx.textBaseline = 'middle';
    ctx.font = `700 64px ${FONT}`;
    for (const [color, extra] of [['rgba(20,22,34,.85)', 8], ['#ffffff', 0]] as const) {
      ctx.fillStyle = ctx.strokeStyle = color;
      for (let i = 0; i <= 25; i++) {
        const y = 40 + (i / 25) * 944;
        ctx.lineWidth = (i % 5 ? 5 : 9) + extra;
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(i % 5 ? 44 : 66, y);
        ctx.stroke();
        if (i % 5) continue;
        ctx.lineWidth = extra * 1.5;
        if (extra) ctx.strokeText(String(i), 76, y); else ctx.fillText(String(i), 76, y);
      }
    }
  });
  const fill = liquid(new THREE.Color(0xbcd8ee), 0.8);
  fill.geometry = new THREE.CylinderGeometry(radius - 0.012, radius - 0.012, 1, 28).translate(0, 0.5, 0);
  fill.position.y = bottom;
  const wall = v2([[0.014, TAP_Y - 0.17], [0.024, TAP_Y - 0.17], [0.034, TAP_Y], [radius, bottom], [radius, top], [radius + 0.012, top + 0.012]]);
  const print = mesh(new THREE.PlaneGeometry(0.17, top - bottom), new THREE.MeshBasicMaterial({ map: scale, transparent: true, depthWrite: false }), 7);
  print.position.set(0.045, (top + bottom) / 2, radius + 0.01);
  object.add(fill, ...glassShell(new THREE.LatheGeometry(wall, 40)), print);
  return { object, fill };
}

/** Soporte con pinza y base blanca, donde mejor se ve el rosa. */
function buildHolder(): THREE.Group {
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, metalness: 1, roughness: 0.3 });
  const holder = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const part = mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = true;
    holder.add(part);
  };
  add(new THREE.BoxGeometry(1.25, 0.035, 0.85), new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.6 }), -0.08, 0.018, 0);
  add(new THREE.CylinderGeometry(0.026, 0.026, 2.25, 16), metal, -0.58, 1.125, -0.15);
  for (const y of [1.42, 1.98]) {
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.5, 12).rotateZ(Math.PI / 2), metal, -0.33, y, -0.1);
    add(new THREE.BoxGeometry(0.08, 0.09, 0.1), new THREE.MeshStandardMaterial({ color: 0x3c3f47, roughness: 0.45 }), -0.58, y, -0.13);
  }
  return holder;
}

/** Radio interior del matraz según la altura, en sus propias medidas. */
function radiusAt(y: number): number {
  return y < 0.14 ? 0.52 : THREE.MathUtils.lerp(0.52, 0.2, Math.min(1, (y - 0.14) / 0.72));
}

/** Titular un ácido: bureta con llave, matraz y, para el vinagre, una fiola de 50 mL. */
export class TitrationLab extends WorkBench<TitrationRun> {
  private readonly burette = buildBurette();
  private readonly acid = liquid(WATERY, 0.4);
  private readonly flask = new THREE.Group();
  private readonly cup = new Beaker();
  private readonly fiola = new VolumetricFlask('50\u00a0mL');
  private readonly drawn: Liquid;
  private readonly droplet = buildDrop(WATERY);
  private readonly tint = new THREE.Color();
  private level = -1;
  /** Dónde estaba la mano al tomar la llave. */
  private from: number | null = null;

  constructor(renderer: THREE.WebGLRenderer, practice: () => TitrationRun) {
    const { item, dilutes } = practice();
    super(renderer, practice, PINKS.map(({ id, name }, i) => ({ id, name, column: i - 0.5 })));
    const bottle = (id: TitrationToolId, label: string, color: number, opacity = 0.35) => this.addBottle(id, new Bottle({ label, color: new THREE.Color(color), opacity, plastic: false }), titrationPlate(id));
    const pipette = buildPipette();
    this.drawn = pipette.fill;
    this.addTool({ id: 'pipeta', object: pipette.object, base: PIPETTE * 0.35, scale: 0.72, heldScale: 1 }, titrationPlate('pipeta'));
    bottle('soda', `NaOH ${item === 'hcl' ? '0,05' : '0,1'}\u00a0M`, 0xd6e6f2);
    bottle('indicador', 'Fenolf.', 0xf2e9ee);
    bottle('agua', 'H₂O', 0xc4dbe6);
    bottle('universal', 'Indic.', 0x4f9a4a, 0.8);
    this.addEquipment('probeta', 'probeta', titrationPlate('probeta'));

    const holder = buildHolder();
    holder.position.set(FLASK_X, 0, Z);
    this.burette.object.position.set(FLASK_X, 0, Z);
    this.bench.add(holder, this.burette.object);

    const glass = buildEquipment('erlenmeyer', FLASK_H).object;
    glass.position.y = FLASK_H / 2;
    this.acid.scale.setScalar(FLASK_K);
    this.flask.add(glass, this.acid);
    this.addProduct({ id: 'matraz', object: new THREE.Group().add(this.flask), bench: new THREE.Vector3(FLASK_X, 0.036, Z), base: 0, middle: 0.4, scale: 1, storedScale: 0.8 });

    const orange = new THREE.MeshStandardMaterial({ color: 0xe3a43c, roughness: 0.4 });
    const key = new THREE.Group();
    const axis = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 24).rotateX(Math.PI / 2), orange, 7);
    const wing = mesh(new THREE.CapsuleGeometry(0.05, 0.3, 8, 20), orange, 7);
    wing.position.z = 0.13;
    for (const part of [axis, wing]) { part.castShadow = true; key.add(part); }
    this.addTool({ id: 'llave', object: new THREE.Group().add(key), heldScale: 1 });

    if (item === 'hcl' || dilutes) {
      this.cup.group.scale.setScalar(CUP.scale);
      this.cup.group.position.set(CUP.x, 0, Z);
      for (const part of this.cup.group.children) if ((part as THREE.Mesh).renderOrder === 6) part.visible = false;
      const label = buildPlate(item === 'hcl' ? 'HCl' : 'Vinagre', 0.8, 0.3, 100);
      label.position.set(0, 0.36, 0.58);
      this.cup.group.add(label);
      this.bench.add(this.cup.group);
    }
    if (dilutes) {
      this.fiola.group.scale.setScalar(FIOLA.scale);
      this.fiola.group.position.set(FIOLA.x, 0, Z);
      this.bench.add(this.fiola.group);
    }
    this.scene.add(this.droplet);
  }

  protected home(tool: Tool): number | 'mesa' { return tool.id === 'llave' ? 'mesa' : TITRATION_RACK.indexOf(tool.id as TitrationToolId); }
  protected override benchHome(): THREE.Vector3 { return new THREE.Vector3(FLASK_X, TAP_Y, Z); }
  protected override carried(): string | null { return this.practice().products[0] ?? null; }

  protected targetX(tool: string | null): number {
    const run = this.practice();
    if (tool === 'pipeta') return run.loaded ? (run.toFlask || this.toFiola ? FIOLA.x : FLASK_X) : run.diluted && run.dilutes ? FIOLA.x : CUP.x;
    return tool === 'agua' && run.intoFlask ? FIOLA.x : FLASK_X;
  }
  /** La pipeta se está vaciando en la fiola. */
  private toFiola = false;

  override update(dt: number): void {
    const run = this.practice();
    if (run.active !== 'pipeta') this.toFiola = false;
    else if (run.loaded && run.dilutes && !run.diluted) this.toFiola = true;
    const at = this.handAt;
    if (run.active === 'llave' && at) {
      this.from ??= at.x;
      run.opening = THREE.MathUtils.clamp((at.x - this.from) / PULL, 0, 1);
    } else {
      this.from = null;
      run.opening = 0;
    }
    super.update(dt);
  }

  protected pose(tool: Tool, run: TitrationRun, active: boolean): Pose | null {
    const id = tool.id as TitrationToolId;
    // Cerrada queda horizontal; al abrirla se pone a lo largo de la bureta.
    if (id === 'llave') return this.on(FLASK_X, TAP_Y, Math.PI / 2 - (active ? 0.35 + run.opening * 1.2 : 0), 1);
    if (!active) return null;
    const x = this.targetX(id);
    const mouth = x === FIOLA.x ? 1.5 * FIOLA.scale : FLASK_H;
    switch (id) {
      case 'pipeta':
        if (run.loaded && x === FLASK_X) return this.on(x + 0.05 + Math.sin(0.6) * PIPETTE / 2, mouth - 0.02 + Math.cos(0.6) * PIPETTE / 2, -0.6, 1);
        if (run.loaded) return this.on(x, mouth - 0.3 + PIPETTE / 2, 0, 1);
        return x === FIOLA.x ? this.on(x, 0.45 + PIPETTE / 2, 0, 0.9) : this.on(x, 0.12 + PIPETTE / 2, 0, 1);
      case 'soda': return this.on(x + 0.42, TUBE.top + 0.2, 1.78, 0.66);
      case 'agua': case 'indicador': return this.on(x + 0.45, mouth + 0.22, 1.78, 0.66);
      default: return null;
    }
  }

  protected updateBench(run: TitrationRun, dt: number): void {
    const origin = this.bench.position;
    const { active } = run;
    this.burette.fill.visible = run.level > 0.05;
    // 0 arriba y 25 abajo, igual que la graduación.
    this.burette.fill.scale.y = Math.max(0.001, 0.045 + (run.level / BURETTE) * (TUBE.top - TUBE.bottom - 0.08));

    const total = run.sample + run.water + run.used_ml;
    const goal = total > 0.2 ? 0.05 + total * 0.0105 : 0;
    if (Math.abs(goal - this.level) > 0.002) {
      this.level = goal;
      const points: number[][] = [[0, 0.045]];
      for (let y = 0.045; y < goal; y += 0.03) points.push([radiusAt(y) - 0.01, y]);
      points.push([radiusAt(goal) - 0.01, goal], [0, goal]);
      this.acid.geometry.dispose();
      this.acid.geometry = new THREE.LatheGeometry(v2(points), 48);
    }
    this.acid.visible = goal > 0;
    // Cerca del final cada gota deja un rosa que se va al agitar.
    const flash = run.near && active === 'llave' ? 0.1 * (0.5 + 0.5 * Math.sin(this.time * 7)) : 0;
    const pink = Math.max(run.pink, flash);
    this.acid.material.color.copy(WATERY).lerp(PALE, Math.min(1, pink / 0.16)).lerp(PINK, Math.max(0, pink - 0.2) / 0.8);
    this.acid.material.opacity = 0.4 + Math.min(1, pink / 0.16) * 0.38 + pink * 0.15;
    const swirl = active === 'llave' ? 0.022 : 0;
    this.flask.position.set(Math.sin(this.time * 9) * swirl, 0, Math.cos(this.time * 9) * swirl);

    const acidColor = run.item === 'hcl' ? WATERY : VINEGAR;
    this.cup.setLiquid(acidColor, run.item === 'hcl' ? CLEAR + 0.12 : 0.6, acidColor);
    this.cup.update(dt, 0.75 - ((run.dilutes ? run.vinegar + (run.diluted ? 0 : run.aliquot) : run.sample + run.aliquot) * 0.012), 1);
    if (run.dilutes) this.fiola.show((run.volume - run.sample - (run.diluted ? run.aliquot : 0)) * 2, this.tint.copy(WATERY).lerp(VINEGAR, run.volume ? Math.min(0.8, (run.vinegar / run.volume) * 2.2) : 0), 0, dt);
    const most = run.dilutes && !run.diluted ? 5 : 10;
    this.drawn.visible = run.aliquot > 0.05;
    this.drawn.scale.y = Math.max(0.01, (run.aliquot / most) * 0.72);
    this.drawn.material.color.copy(run.item === 'hcl' ? WATERY : VINEGAR);

    const surface = origin.y + 0.036 + Math.max(0.05, goal) * FLASK_K;
    let dripping: THREE.Vector3 | null = null;
    if (active === 'llave') {
      const tip = new THREE.Vector3(FLASK_X, TAP_Y - 0.17, Z).add(origin);
      if (run.opening > 0.3) this.stream.show(tip, surface, 0, WATERY, 0.6, this.time); else dripping = tip;
    } else if (active === 'soda') {
      const mouth = this.mouth(active, FLASK_X);
      if (mouth) this.stream.show(mouth, origin.y + TUBE.top - 0.1, -0.1, WATERY, 0.55, this.time);
    } else if (active === 'agua') {
      const x = this.targetX(active);
      const mouth = this.mouth(active, x);
      const fiola = x === FIOLA.x;
      const drip = fiola && run.volume >= 45 && this.time % 0.3 > 0.16;
      if (mouth && !drip) this.stream.show(mouth, fiola ? origin.y + levelOf(run.volume * 2) * FIOLA.scale : surface, -0.12, WATERY, 0.5, this.time);
    } else if (active === 'indicador') {
      dripping = this.mouth(active, FLASK_X);
      if (dripping) dripping.x = origin.x + FLASK_X + 0.06;
    } else if (active === 'pipeta' && run.loaded) {
      const tip = this.tool('pipeta').object.localToWorld(new THREE.Vector3(0, -PIPETTE / 2, 0));
      const x = this.targetX('pipeta');
      if (Math.abs(tip.x - origin.x - x) < 0.12) this.stream.show(tip, x === FIOLA.x ? origin.y + 0.1 : surface, 0, run.item === 'hcl' ? WATERY : VINEGAR, 0.7, this.time);
    }
    this.droplet.visible = Boolean(dripping);
    if (dripping) {
      const t = (this.time % 0.35) / 0.35;
      this.droplet.position.set(dripping.x, THREE.MathUtils.lerp(dripping.y, surface, t * t), dripping.z);
    }

    const amount = (n: number, digits: number) => `${n.toFixed(digits).replace('.', ',')}\u00a0mL`;
    this.sign('Gastado', amount(run.done ? run.spent : run.used_ml, 2), 0.28, 1);
    if (run.dilutes && !run.sample) this.sign('Fiola', amount(run.volume, 1), 1.36, 1);
    else {
      this.sign('Fiola');
      this.sign('Muestra', amount(run.sample, 1), 1.36, 1);
    }
  }
}
