/** Maps, their pins, their drawing and their fog. */

import { growCanvas, growFog, growSpot, readCanvas, writeCanvas, type Growth } from '@/domain/maps/canvas';
import { readDrawing, type Drawing } from '@/domain/maps/drawing';
import { ValidationError } from '@/domain/basics/errors';
import { isExplored, readFog, rubFog, writeFog, type Fog } from '@/domain/maps/fog';
import {
  parseMapName,
  parseSpot,
  readLayers,
  readSpot,
  writeSpot,
  type OffLayer,
  type GameMap,
  type Pin,
  type PinTarget,
  type Spot,
} from '@/domain/maps/map';
import type { Photo } from '@/domain/pictures/picture';
import type { Redrawn } from '@/domain/maps/stamps';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider, type Hider } from './hidden';

type MapRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  name: string;
  picture_id: string;
  drawing: string | null;
  fog: string | null;
  here: string | null;
  off_layers: string | null;
  north: number | null;
  turned: number | null;
  canvas: string | null;
  created_at: string;
  updated_at: string;
};

type PinRow = Record<`${PinTarget['kind']}_id`, string | null> & {
  id: string;
  map_id: string;
  x: number;
  y: number;
  floor: number | null;
};

const selectMaps = `
  SELECT maps.* FROM maps
  JOIN games ON games.id = maps.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = maps.playthrough_id AND playthroughs.is_current = 1
  WHERE maps.deleted_at IS NULL`;

const kinds = ['place', 'entry', 'person'] as const;
const tableOf = { place: 'places', entry: 'entries', person: 'people' } as const;

const spotIn = ({ x, y, floor }: PinRow): Spot => (floor === null ? { x, y } : { x, y, floor });

const targetOf = (row: PinRow): PinTarget => {
  const kind = kinds.find((name) => row[`${name}_id`])!;
  return { kind, id: row[`${kind}_id`]! };
};

/** A pin says where something is, so it stays away while that is hidden. */
const givesAway = (hides: Hider['hides'], { kind, id }: PinTarget) =>
  kind !== 'place' && hides(kind, id, 'place');

/** Adds the pins to maps, without those that are hidden or under fog. */
async function withPins(sql: Sql, maps: MapRow[], hides: Hider['hides']): Promise<GameMap[]> {
  const all: GameMap[] = [];
  for (const map of maps) {
    // A pin whose place, entry or character is deleted waits for it to come back.
    const rows = await sql.all<PinRow>(
      `SELECT pins.id, pins.map_id, pins.x, pins.y, pins.floor, pins.place_id, pins.entry_id, pins.person_id FROM pins
       WHERE pins.map_id = ? AND pins.deleted_at IS NULL AND (
         EXISTS (SELECT 1 FROM places WHERE id = pins.place_id AND deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM people WHERE id = pins.person_id AND deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM entries WHERE id = pins.entry_id AND deleted_at IS NULL)
       ) ORDER BY pins.created_at, pins.rowid`,
      map.id,
    );
    const fog = readFog(map.fog);
    const pins = rows
      .map((row): Pin => ({ id: row.id, ...spotIn(row), target: targetOf(row) }))
      .filter((pin) => !givesAway(hides, pin.target) && isExplored(fog, pin));
    all.push({
      id: map.id,
      gameId: map.game_id,
      hidden: [],
      name: map.name,
      pictureId: map.picture_id,
      drawing: readDrawing(map.drawing),
      fog,
      pins,
      here: readSpot(map.here),
      north: map.north ?? 0,
      turn: map.turned ?? 0,
      canvas: readCanvas(map.canvas),
      offLayers: readLayers(map.off_layers),
      createdAt: map.created_at,
      updatedAt: map.updated_at,
    });
  }
  return all;
}

/** The player is in one place, so a map that comes back leaves its marker behind when another one has it now. */
export const dropOldMarker = (sql: Sql, id: string) =>
  sql.run(
    `UPDATE maps SET here = NULL WHERE id = ?1 AND deleted_at IS NOT NULL AND EXISTS (
       SELECT 1 FROM maps AS other WHERE other.playthrough_id = maps.playthrough_id
         AND other.here IS NOT NULL AND other.deleted_at IS NULL AND other.id <> maps.id
     )`,
    id,
  );

/** Everything the app can do with maps and pins. */
export function createMapRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const savePicture = async (sql: Sql, photo: Photo): Promise<string> => {
    const id = newId();
    await sql.run(
      'INSERT INTO pictures (id, data, width, height, created_at) VALUES (?, ?, ?, ?, ?)',
      id,
      photo.data,
      photo.width,
      photo.height,
      now().toISOString(),
    );
    return id;
  };

  const namesIn = async (sql: Sql, gameId: string, except: string | null) =>
    (await sql.all<MapRow>(`${selectMaps} AND maps.game_id = ?`, gameId))
      .filter(({ id }) => id !== except)
      .map(({ name }) => name);

  const mustRead = async (sql: Sql, id: string): Promise<MapRow> => {
    const map = await sql.first<MapRow>(`${selectMaps} AND maps.id = ?`, id);
    if (!map) throw new ValidationError('This map is no longer here.');
    return map;
  };

  const change = (
    sql: Sql,
    id: string,
    column: 'drawing' | 'fog' | 'here' | 'off_layers' | 'north' | 'turned' | 'canvas',
    value: string | number | null,
  ) =>
    sql.run(
      `UPDATE maps SET ${column} = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
      value,
      now().toISOString(),
      id,
    );

  const redraw = async (sql: Sql, id: string, drawing: Drawing | null) => {
    await change(sql, id, 'drawing', drawing && drawing.shapes.length > 0 ? JSON.stringify(drawing) : null);
  };

  /** A pin the player puts somewhere shows, so they must know the place. */
  const explore = async (sql: Sql, map: MapRow, at: Spot) => {
    const fog = readFog(map.fog);
    if (fog && !isExplored(fog, at)) await change(sql, map.id, 'fog', writeFog(rubFog(fog, at, 'open')));
  };

  const setDeleted = (table: 'maps' | 'pins', id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      if (table === 'maps' && !deleted) await dropOldMarker(sql, id);
      const at = now().toISOString();
      await sql.run(
        `UPDATE ${table} SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Every map of this playthrough with its pins, oldest first. */
    list: (gameId: string): Promise<GameMap[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const rows = await sql.all<MapRow>(
          `${selectMaps} AND maps.game_id = ? ORDER BY maps.created_at, maps.id`,
          gameId,
        );
        return (await withPins(sql, rows, hider.hides)).map((map) => hider('map', map));
      }),

    /** With its picture and pins, once the player asks to see it. What the pins stand for stays as hidden as it is. */
    reveal: (id: string): Promise<GameMap | null> =>
      db.read(async (sql) => {
        const row = await sql.first<MapRow>(`${selectMaps} AND maps.id = ?`, id);
        if (!row) return null;
        const { hides } = await readHider(sql, row.game_id);
        return (await withPins(sql, [row], hides))[0];
      }),

    /** `picture` is a new photo, the id of one that is in the journal already, or `sheet` to draw on. */
    add: (
      gameId: string,
      name: string,
      picture: Photo | string,
      drawing: Drawing | null = null,
    ): Promise<string> =>
      db.transaction(async (sql) => {
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const parsed = parseMapName(name, await namesIn(sql, gameId, null));
        const pictureId = typeof picture === 'string' ? picture : await savePicture(sql, picture);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO maps (id, game_id, playthrough_id, name, picture_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          parsed,
          pictureId,
          at,
          at,
        );
        if (drawing) {
          await redraw(sql, id, drawing);
          // It can have other squares than the map would get for its size.
          const { across, down } = drawing;
          const canvas = { across, down, left: 0, top: 0, wide: across, tall: down };
          await change(sql, id, 'canvas', writeCanvas(canvas));
        }
        return id;
      }),

    /** A new picture keeps the pins where they were. Returns what it was, for undo. */
    edit: (
      id: string,
      name: string,
      picture?: Photo | string,
    ): Promise<{ name: string; pictureId: string }> =>
      db.transaction(async (sql) => {
        const before = await mustRead(sql, id);
        const pictureId =
          picture === undefined || typeof picture === 'string' ? picture : await savePicture(sql, picture);
        await sql.run(
          'UPDATE maps SET name = ?, picture_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          parseMapName(name, await namesIn(sql, before.game_id, id)),
          pictureId ?? before.picture_id,
          now().toISOString(),
          id,
        );
        return { name: before.name, pictureId: before.picture_id };
      }),

    /** Everything the player drew on it. Null when nothing is left. */
    draw: (id: string, drawing: Drawing | null): Promise<void> =>
      db.transaction((sql) => redraw(sql, id, drawing)),

    /** Several maps at once, for stairs that lead both ways. */
    drawEach: (changes: Redrawn[]): Promise<void> =>
      db.transaction(async (sql) => {
        for (const { id, drawing } of changes) await redraw(sql, id, drawing);
      }),

    /** Makes it larger around what is on it, and saves the drawing that needed the room. */
    grow: (id: string, by: Growth, drawing: Drawing): Promise<void> =>
      db.transaction(async (sql) => {
        const map = await mustRead(sql, id);
        const grid = {
          across: drawing.across - by.left - by.right,
          down: drawing.down - by.top - by.bottom,
        };
        await change(sql, id, 'canvas', writeCanvas(growCanvas(readCanvas(map.canvas), grid, by)));
        await redraw(sql, id, drawing);
        const fog = readFog(map.fog);
        if (fog) await change(sql, id, 'fog', writeFog(growFog(fog, grid, by)));
        const here = readSpot(map.here);
        if (here) await change(sql, id, 'here', writeSpot(growSpot(here, grid, by)));
        // Also the ones that were taken off, because Undo can bring them back.
        for (const pin of await sql.all<PinRow>('SELECT id, x, y FROM pins WHERE map_id = ?', id)) {
          const { x, y } = growSpot({ x: pin.x, y: pin.y }, grid, by);
          await sql.run('UPDATE pins SET x = ?, y = ? WHERE id = ?', x, y, pin.id);
        }
      }),

    setNorth: (id: string, north: number): Promise<void> =>
      db.transaction(async (sql) => void (await change(sql, id, 'north', north || null))),

    /** How the player turned it, in degrees. */
    setTurn: (id: string, turn: number): Promise<void> =>
      db.transaction(async (sql) => void (await change(sql, id, 'turned', turn || null))),

    /** Which layers don't show for now. */
    setOffLayers: (id: string, off: OffLayer[]): Promise<void> =>
      db.transaction(async (sql) => void (await change(sql, id, 'off_layers', off.join() || null))),

    /** Puts the player somewhere, or nowhere. Returns where they were, for undo. */
    setHere: (id: string, at: Spot | null): Promise<{ id: string; at: Spot } | null> =>
      db.transaction(async (sql) => {
        const map = await mustRead(sql, id);
        const before = await sql.all<MapRow>(
          `${selectMaps} AND maps.game_id = ? AND maps.here IS NOT NULL`,
          map.game_id,
        );
        for (const old of before) await change(sql, old.id, 'here', null);
        if (at) {
          const spot = parseSpot(at);
          await change(sql, id, 'here', writeSpot(spot));
          await explore(sql, map, spot);
        }
        const [old] = before;
        const spot = old ? readSpot(old.here) : null;
        return spot && { id: old.id, at: spot };
      }),

    /** The fog over it, or null to take it off. */
    cover: (id: string, fog: Fog | null): Promise<void> =>
      db.transaction((sql) => change(sql, id, 'fog', fog && writeFog(fog))),

    /** Its pins come back with it. The things they stand for are never touched. */
    remove: (id: string) => setDeleted('maps', id, true),
    restore: (id: string) => setDeleted('maps', id, false),

    addPin: (mapId: string, at: Spot, { kind, id: targetId }: PinTarget): Promise<string> =>
      db.transaction(async (sql) => {
        const map = await mustRead(sql, mapId);
        const spot = parseSpot(at);
        const target = await sql.first(
          `SELECT 1 FROM ${tableOf[kind]} WHERE id = ? AND playthrough_id = ? AND deleted_at IS NULL`,
          targetId,
          map.playthrough_id,
        );
        if (!target) throw new ValidationError('That is no longer here. Pick something else.');
        const id = newId();
        const time = now().toISOString();
        await sql.run(
          `INSERT INTO pins (id, map_id, game_id, x, y, floor, ${kind}_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          mapId,
          map.game_id,
          spot.x,
          spot.y,
          spot.floor ?? null,
          targetId,
          time,
          time,
        );
        await explore(sql, map, spot);
        return id;
      }),

    movePin: (id: string, to: Spot): Promise<void> =>
      db.transaction(async (sql) => {
        const spot = parseSpot(to);
        await sql.run(
          'UPDATE pins SET x = ?, y = ?, floor = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          spot.x,
          spot.y,
          spot.floor ?? null,
          now().toISOString(),
          id,
        );
        const pin = await sql.first<{ map_id: string }>('SELECT map_id FROM pins WHERE id = ?', id);
        if (pin) await explore(sql, await mustRead(sql, pin.map_id), spot);
      }),

    /** Only takes the pin off the map. What it stands for stays in the journal. */
    removePin: (id: string) => setDeleted('pins', id, true),
    restorePin: (id: string) => setDeleted('pins', id, false),
  };
}

export type MapRepository = ReturnType<typeof createMapRepository>;
