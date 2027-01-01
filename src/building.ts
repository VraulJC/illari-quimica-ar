/** Plano del edificio, visto desde arriba. Medidas en unidades del plano: 1 es cerca de 1 píxel en un celular. */
export interface Spot { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
export type Direction = 'arriba' | 'abajo' | 'izquierda' | 'derecha';
export interface Room extends Rect {
  index: number;
  side: 'izquierda' | 'derecha';
  open: boolean;
  /** Centro del vano, sobre la pared del pasillo. */
  door: Spot;
}

export const WALL = 8;
export const DOOR = 46;
export const BODY = 12;
const ROOM_W = 154;
const ROOM_H = 132;
const HALL = 76;
const LOBBY_H = 100;
const SPEED = 105;
/** Cuánto hay que pasar la pared para estar dentro de la sala. */
const INSIDE = 14;

const VECTORS: Record<Direction, Spot> = {
  arriba: { x: 0, y: -1 }, abajo: { x: 0, y: 1 }, izquierda: { x: -1, y: 0 }, derecha: { x: 1, y: 0 },
};

/** Pasillo con salas a los dos lados. La entrada está abajo, junto al nivel 1. */
export class Building {
  readonly rooms: Room[];
  readonly walls: Rect[] = [];
  readonly width = WALL * 4 + ROOM_W * 2 + HALL;
  readonly height: number;
  readonly hall: Rect;
  readonly lobby: Rect;
  readonly start: Spot;

  constructor(open: boolean[]) {
    const rows = Math.ceil(open.length / 2);
    const bottom = WALL + rows * (ROOM_H + WALL);
    this.height = bottom + LOBBY_H + WALL;
    const hallX = WALL * 2 + ROOM_W;
    this.hall = { x: hallX, y: WALL, w: HALL, h: bottom - WALL };
    this.lobby = { x: WALL, y: bottom, w: this.width - 2 * WALL, h: LOBBY_H };
    this.start = { x: this.width / 2, y: bottom + LOBBY_H * 0.45 };
    this.rooms = open.map((isOpen, index) => {
      const left = index % 2 === 0;
      const y = bottom - (Math.floor(index / 2) + 1) * (ROOM_H + WALL);
      return {
        index, open: isOpen, side: left ? 'izquierda' : 'derecha', x: left ? WALL : hallX + HALL + WALL, y, w: ROOM_W, h: ROOM_H,
        door: { x: left ? hallX - WALL / 2 : hallX + HALL + WALL / 2, y: y + ROOM_H / 2 },
      };
    });
    const { walls, width, height } = this;
    walls.push(
      { x: 0, y: 0, w: width, h: WALL }, { x: 0, y: height - WALL, w: width, h: WALL },
      { x: 0, y: 0, w: WALL, h: height }, { x: width - WALL, y: 0, w: WALL, h: height },
    );
    for (const { x, y, w, h, door, open: isOpen } of this.rooms) {
      // Pared de abajo, y la del pasillo partida por la puerta.
      walls.push({ x, y: y + h, w, h: WALL });
      const wallX = door.x - WALL / 2;
      if (!isOpen) { walls.push({ x: wallX, y, w: WALL, h: h + WALL }); continue; }
      walls.push({ x: wallX, y, w: WALL, h: door.y - DOOR / 2 - y }, { x: wallX, y: door.y + DOOR / 2, w: WALL, h: y + h + WALL - door.y - DOOR / 2 });
    }
  }

  private blocked({ x, y }: Spot): boolean {
    return this.walls.some((r) => {
      const dx = x - Math.max(r.x, Math.min(x, r.x + r.w));
      const dy = y - Math.max(r.y, Math.min(y, r.y + r.h));
      return dx * dx + dy * dy < BODY * BODY;
    });
  }

  /** Un paso. Frente a una puerta, se acomoda solo para no chocar con el marco. */
  walk(from: Spot, direction: Direction, dt: number): Spot {
    const { x, y } = VECTORS[direction];
    const step = SPEED * Math.min(dt, 0.05);
    const next = { x: from.x + x * step, y: from.y + y * step };
    if (!this.blocked(next)) return next;
    if (x === 0) return from;
    const room = this.near(from);
    if (!room?.open || room.side !== direction) return from;
    const off = room.door.y - from.y;
    const aside = { x: from.x, y: from.y + Math.sign(off) * Math.min(Math.abs(off), step) };
    return this.blocked(aside) ? from : aside;
  }

  /** Sala cuya puerta está al lado. */
  near({ x, y }: Spot): Room | null {
    if (x < this.hall.x || x > this.hall.x + this.hall.w) return null;
    const left = x < this.width / 2;
    return this.rooms.find((r) => (r.side === 'izquierda') === left && Math.abs(r.door.y - y) < DOOR) ?? null;
  }

  /** Sala en la que ya se entró. */
  inside({ x, y }: Spot): Room | null {
    return this.rooms.find((r) => y > r.y && y < r.y + r.h && (r.side === 'izquierda' ? x < r.door.x - INSIDE : x > r.door.x + INSIDE)) ?? null;
  }

  /** En el pasillo, frente a la puerta. */
  outside(room: Room): Spot {
    return { x: room.door.x + (room.side === 'izquierda' ? 1 : -1) * (BODY + 12), y: room.door.y };
  }
}
