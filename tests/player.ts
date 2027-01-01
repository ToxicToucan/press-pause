import { strToU8 } from 'fflate';

import { picturesOf } from '@/domain/games/game';
import { growDrawing } from '@/domain/maps/canvas';
import { applyLayout, layoutChoices, readOwnLayouts } from '@/domain/games/layouts';
import { toSections } from '@/domain/games/sections';
import { shutDoors, withLabel } from '@/domain/maps/map-words';
import { linkFloors, linkStairs, stampAt, withStamp, type Stamp } from '@/domain/maps/stamps';
import { withFloor } from '@/domain/maps/floors';
import { emptyDrawing, roomBetween } from '@/domain/maps/drawing';
import { fullFog, rubFog } from '@/domain/maps/fog';
import { readSheet, sheet, sheetFor, sheetSize } from '@/domain/maps/map';
import { blankAchievement } from '@/domain/journal/achievement';
import { blankEvent, storyOf } from '@/domain/journal/event';
import { blankConnection } from '@/domain/world/connection';
import { blankEntry, canStartOver } from '@/domain/journal/entry';
import { type EntryKind } from '@/domain/journal/entry-kinds';
import { ValidationError } from '@/domain/basics/errors';
import { hideableParts, type HideableKind } from '@/domain/journal/hidden';
import { blankPerson } from '@/domain/world/person';
import { aboutControls, wholeGame } from '@/domain/pictures/photo';
import { isInside } from '@/domain/world/place';
import { mainKinds, moreKinds } from '@/domain/writing/script';
import { doorSpot, noteSpot } from '@/domain/journal/try-here';
import { toYears } from '@/domain/games/year';
import type { Journal } from '@/storage/journal';

/** The same numbers every time for the same seed. */
export function dice(seed: number) {
  let state = seed;
  const roll = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
  return {
    roll,
    pick,
    maybe: <T>(value: T): T | null => (roll() < 0.4 ? value : null),
    some: <T>(list: readonly T[]) => list.filter(() => roll() < 0.3).slice(0, 3),
    any: <T>(list: readonly T[]): T | undefined => (list.length ? pick(list) : undefined),
  };
}

const picture = { data: 'AAAA', width: 4, height: 3 };

/**
 * Uses the journal the way a player could, in no sensible order. Every word it writes is one of a
 * kind, so a hidden one that shows up anywhere else is a leak.
 */
export class Player {
  private words = 0;
  /** What was written in each part of each record. */
  readonly written = new Map<string, string[]>();
  /** Only what the last message offers, as in the app. */
  private undo: (() => Promise<unknown>) | null = null;
  forgetUndo = () => void (this.undo = null);
  readonly done: string[] = [];

  constructor(
    readonly journal: Journal,
    private readonly dice_: ReturnType<typeof dice>,
    private readonly wait: () => void,
  ) {}

  /** Letters that tell the words of two players apart. */
  prefix = '';
  private word = () => `word${this.prefix}${++this.words}x`;
  private wrote(kind: HideableKind, id: string, parts: Record<string, (string | null | undefined)[]>) {
    for (const [part, texts] of Object.entries(parts)) {
      const key = `${kind}/${id}/${part}`;
      const found = texts.flatMap((text) => text?.match(/word[a-z]*\d+x/g) ?? []);
      this.written.set(key, [...(this.written.get(key) ?? []), ...found]);
    }
  }

  private async game() {
    const games = await this.journal.games.list();
    return this.dice_.any(games) ?? this.journal.games.add({ title: 'A game' });
  }

  private entryDetails = async (gameId: string, kind: EntryKind) => {
    const { journal, word } = this;
    const { maybe, some, any, pick, roll } = this.dice_;
    const [entries, people, places, tabs] = await Promise.all([
      journal.entries.list(gameId),
      journal.people.list(gameId),
      journal.places.list(gameId),
      journal.ownTabs.list(gameId),
    ]);
    const finds = entries.filter((entry) => entry.kind === 'discovery');
    const picked = maybe(any(places));
    return {
      ...blankEntry,
      text: word(),
      aliases: roll() < 0.2 ? [word()] : [],
      details: maybe(word()),
      place: picked ? null : maybe(pick(['Castle', 'Castle > Hall', 'Hall', 'castle > cellar'])),
      placeId: picked?.id ?? null,
      otherPlaceIds: some(places).map(({ id }) => id),
      personIds: some(people).map(({ id }) => id),
      discoveryIds: kind === 'note' ? [] : some(finds).map(({ id }) => id),
      discoveryType:
        kind === 'discovery' ? maybe(pick(['puzzle', 'item', 'keyItem', 'code', 'symbol'] as const)) : null,
      tabId: maybe(any(tabs))?.id ?? null,
      pinned: roll() < 0.3,
      needsReturn: kind === 'discovery' && roll() < 0.3,
      stage: kind === 'discovery' ? maybe(pick(['investigating', 'missing', 'ready'] as const)) : null,
      needs: kind === 'discovery' ? maybe(word()) : null,
      clues:
        kind === 'discovery' && roll() < 0.4
          ? [{ kind: pick(['theory', 'tried'] as const), text: word() }]
          : [],
      solution: kind === 'discovery' ? maybe(word()) : null,
      counter:
        kind === 'todo' && roll() < 0.4
          ? {
              count: Math.floor(roll() * 5),
              target: maybe(6),
              step: 1,
              unit: maybe(word()),
              autoFinish: roll() < 0.5,
            }
          : { ...blankEntry.counter, count: kind === 'discovery' ? maybe(Math.floor(roll() * 9)) : null },
      reminders:
        kind === 'todo' && roll() < 0.3 ? [{ id: null, at: Math.ceil(roll() * 6), text: maybe(word()) }] : [],
      steps:
        kind === 'todo' && roll() < 0.3
          ? [1, 2].map(() => ({ id: null, text: word(), optional: roll() < 0.3 }))
          : [],
    };
  };

  private wroteEntry(id: string, input: Awaited<ReturnType<Player['entryDetails']>>) {
    this.wrote('entry', id, {
      text: [input.text, ...input.aliases],
      details: [input.details],
      needs: [input.needs],
      clues: input.clues.map(({ text }) => text),
      solution: [input.solution],
      steps: input.steps.map(({ text }) => text),
      target: [input.counter.unit, ...input.reminders.map(({ text }) => text)],
    });
  }

  private removable = async (gameId: string) => {
    const { journal } = this;
    const kinds = {
      entries: journal.entries,
      people: journal.people,
      places: journal.places,
      links: journal.links,
      photos: journal.photos,
      sketches: journal.sketches,
      maps: journal.maps,
      connections: journal.connections,
      achievements: journal.achievements,
      events: journal.events,
      reviews: journal.reviews,
      ownTabs: journal.ownTabs,
      sessions: journal.sessions,
    };
    const name = this.dice_.pick(Object.keys(kinds) as (keyof typeof kinds)[]);
    const from = kinds[name] as {
      list: (gameId: string) => Promise<{ id: string }[]>;
      remove: (id: string) => Promise<unknown>;
      restore: (id: string) => Promise<unknown>;
    };
    const found = this.dice_.any(await from.list(gameId));
    return found && { name, from, id: found.id };
  };

  private readonly acts: Record<string, () => Promise<unknown>> = {
    addGame: async () => {
      if ((await this.journal.games.list()).length < 4)
        await this.journal.games.add({
          title: this.word(),
          description: this.word(),
          developer: this.word(),
        });
    },
    addEntry: async () => {
      const { id: gameId } = await this.game();
      const kind = this.dice_.pick(['note', 'todo', 'discovery'] as const);
      const input = await this.entryDetails(gameId, kind);
      // Made from a note, or written about what a pin stands for.
      const source =
        this.dice_.roll() < 0.3 ? this.dice_.any(await this.journal.entries.list(gameId)) : undefined;
      const { id } = await this.journal.entries.add({ ...input, gameId, kind, sourceId: source?.id });
      this.wroteEntry(id, input);
    },
    editEntry: async () => {
      const { id: gameId } = await this.game();
      const entry = this.dice_.any(await this.journal.entries.list(gameId));
      if (!entry || entry.hidden.length > 0 || entry.parentId) return;
      const input = await this.entryDetails(gameId, entry.kind);
      input.discoveryIds = input.discoveryIds.filter((id) => id !== entry.id);
      input.steps = [
        ...entry.steps
          .filter(() => this.dice_.roll() < 0.7)
          .map(({ id, text, optional }) => ({ id, text, optional })),
        ...input.steps,
      ] as typeof input.steps;
      await this.journal.entries.edit(entry.id, input);
      this.wroteEntry(entry.id, input);
    },
    tick: async () => {
      const { id: gameId } = await this.game();
      const entry = this.dice_.any(await this.journal.entries.list(gameId));
      if (!entry || entry.kind === 'note') return;
      if (entry.counter.count !== null && this.dice_.roll() < 0.5) {
        const { before } = await this.journal.entries.addToCount(entry.id, 1);
        this.undo = () => this.journal.entries.putBack(entry.id, before);
      } else if (entry.steps.length > 0 && this.dice_.roll() < 0.6) {
        const step = this.dice_.pick(entry.steps);
        this.undo = await this.journal.entries.tickStep(step.id, !step.doneAt);
      } else await this.journal.entries.setDone(entry.id, !entry.doneAt);
    },
    startOver: async () => {
      const { id: gameId } = await this.game();
      const entry = this.dice_.any((await this.journal.entries.list(gameId)).filter(canStartOver));
      if (entry) this.undo = await this.journal.entries.startOver(entry.id);
    },
    addPerson: async () => {
      const { maybe, some, any, roll, pick } = this.dice_;
      const { id: gameId } = await this.game();
      const people = await this.journal.people.list(gameId);
      const input = {
        ...blankPerson,
        kind: roll() < 0.3 ? ('group' as const) : ('person' as const),
        name: this.word(),
        aliases: roll() < 0.3 ? [this.word()] : [],
        description: maybe(this.word()),
        status: maybe(this.word()),
        affiliation: maybe(this.word()),
        firstMet: maybe(this.word()),
        notes: maybe(this.word()),
        place: maybe(pick(['Castle', 'Hall'])),
        groupIds: some(people.filter(({ kind }) => kind === 'group')).map(({ id }) => id),
      };
      const old = any(people);
      const isNew = !old || old.hidden.length > 0 || roll() < 0.7;
      if (!isNew) {
        input.kind = old.kind as typeof input.kind;
        input.groupIds = input.groupIds.filter((id) => id !== old.id);
      }
      const id = isNew
        ? await this.journal.people.add(gameId, input)
        : (await this.journal.people.edit(gameId, old.id, input), old.id);
      this.wrote('person', id, {
        name: [input.name, ...input.aliases],
        description: [input.description],
        status: [input.status],
        affiliation: [input.affiliation],
        met: [input.firstMet],
        notes: [input.notes],
      });
    },
    fromPicture: async () => {
      const { maybe, pick, roll } = this.dice_;
      const { id } = await this.game();
      const kind = pick(['item', 'power', 'place', 'person'] as const);
      const names = [1, 2].map(() => ({
        name: this.word(),
        amount: Math.floor(roll() * 9),
        about: maybe(this.word()),
      }));
      const known = (await this.journal.entries.list(id)).filter(
        ({ discoveryType }) => discoveryType === 'item',
      );
      const amounts = kind === 'item' ? known.slice(0, 2).map((item) => ({ id: item.id, amount: 7 })) : [];
      const saved = await this.journal.screenNames.save(id, kind, { names, amounts });
      saved.added.forEach((added, index) => {
        const { name, about } = names[index];
        if (kind === 'place') this.wrote('place', added, { name: [name], notes: [about] });
        else if (kind === 'person') this.wrote('person', added, { name: [name], description: [about] });
        else this.wrote('entry', added, { text: [name], details: [about] });
      });
      this.undo = () => this.journal.screenNames.undo(saved);
    },
    correctMonths: async () => {
      const { id } = await this.game();
      const { maybe, some, pick } = this.dice_;
      const year = pick([2025, 2026]);
      const month = pick(['01', '02', '11']);
      const before = await this.journal.years.save({
        gameId: id,
        year,
        months: some(['01', '02', '11']).map((each) => ({ month: `${year}-${each}`, isIn: each === month })),
        ...(this.dice_.roll() < 0.4 && { finishedOn: maybe(`${year}-${month}`) }),
      });
      this.undo = () => this.journal.years.undo(before);
    },
    writeControls: async () => {
      const { id } = await this.game();
      const before = await this.journal.games.findControls(id);
      await this.journal.games.setControls(id, `${this.word()}\n${this.word()}`);
      this.undo = () => this.journal.games.setControls(id, before);
    },
    addPlace: async () => {
      const { maybe, any, roll } = this.dice_;
      const { id: gameId } = await this.game();
      const places = await this.journal.places.list(gameId);
      const input = {
        name: this.word(),
        aliases: roll() < 0.2 ? [this.word()] : [],
        parentId: maybe(any(places))?.id ?? null,
        notes: maybe(this.word()),
      };
      const old = any(places);
      const isNew = !old || old.hidden.length > 0 || roll() < 0.6;
      const id = isNew
        ? await this.journal.places.add(gameId, input)
        : (await this.journal.places.edit(gameId, old.id, input), old.id);
      this.wrote('place', id, { name: [input.name, ...input.aliases], notes: [input.notes] });
    },
    addTab: async () => {
      const { id: gameId } = await this.game();
      await this.journal.ownTabs.save(gameId, null, { name: this.word(), emoji: '🗝' });
    },
    layout: async () => {
      const { journal } = this;
      const { pick, any, maybe } = this.dice_;
      const shared = toSections(await journal.settings.get('gameSections'));
      const own = readOwnLayouts(await journal.settings.get('ownLayouts'));
      const choices = layoutChoices(shared, own);
      if (maybe(true)) await journal.settings.set('startingLayout', pick(choices).id);
      const game = any(await journal.games.list());
      if (!game) return;
      const { sections, tabs, tabOrder, startingTabs } = game;
      const tabIds = (await journal.ownTabs.list(game.id)).map(({ id }) => id);
      const look = applyLayout(pick(choices), {
        shared,
        genre: game.genre,
        game,
        own: tabIds,
      });
      await journal.games.setLook(game.id, look);
      this.undo = () =>
        journal.games.setLook(game.id, {
          sections,
          tabs,
          tabOrder,
          startingTabs,
        });
    },
    file: async () => {
      const { id: gameId } = await this.game();
      const entry = this.dice_.any(await this.journal.entries.list(gameId));
      const tab = this.dice_.any(await this.journal.ownTabs.list(gameId));
      if (!entry || entry.parentId) return;
      const { kind, discoveryType, tabId, position } = entry;
      await this.journal.entries.file(entry.id, { kind, discoveryType, tabId: tab?.id ?? null });
      this.undo = () => this.journal.entries.file(entry.id, { kind, discoveryType, tabId }, position);
    },
    /** Drags a note to another place, sometimes in another folder. */
    arrange: async () => {
      const { id: gameId } = await this.game();
      const entries = (await this.journal.entries.list(gameId)).filter(({ parentId }) => !parentId);
      const entry = this.dice_.any(entries);
      const next = this.dice_.any(entries);
      if (!entry || !next) return;
      const order = [next.id, ...entries.map(({ id }) => id).filter((id) => id !== next.id)];
      const tab = this.dice_.any(await this.journal.ownTabs.list(gameId));
      const filing = tab && { kind: entry.kind, discoveryType: entry.discoveryType, tabId: tab.id };
      this.undo = await this.journal.entries.arrange(entry.id, order, filing);
    },
    movePlace: async () => {
      const { id: gameId } = await this.game();
      const places = await this.journal.places.list(gameId);
      const place = this.dice_.any(places);
      const into = this.dice_.any(places);
      if (!place || (into && isInside(into.id, place.id, places))) return;
      // Something with its name can be there already.
      const isMoved = await this.journal.places.move(place.id, into?.id ?? null).then(
        () => true,
        () => false,
      );
      if (isMoved) this.undo = () => this.journal.places.move(place.id, place.parentId);
    },
    addAbout: async () => {
      const { maybe, any, pick } = this.dice_;
      const { id: gameId } = await this.game();
      const about = pick(['game', 'controls', 'person', 'place', 'entry'] as const);
      const lists = { person: this.journal.people, place: this.journal.places, entry: this.journal.entries };
      const target =
        about === 'game' || about === 'controls'
          ? null
          : any<{ id: string }>(await lists[about].list(gameId));
      const owner =
        about === 'controls'
          ? aboutControls
          : target
            ? { ...wholeGame, [`${about}Id`]: target.id }
            : wholeGame;
      if (this.dice_.roll() < 0.5) {
        const id = await this.journal.photos.add(gameId, owner, picture);
        const words = this.word();
        await this.journal.photos.describe(id, words);
        this.wrote('photo', id, { description: [words] });
      } else {
        const link = {
          kind: pick(['wiki', 'manual', 'guide', 'video'] as const),
          url: `https://example.com/${this.word()}`,
          label: maybe(this.word()),
          language: null,
          start: null,
        };
        const id = await this.journal.links.add(gameId, link, owner, this.dice_.roll() < 0.3);
        this.wrote('link', id, { url: [link.url], label: [link.label] });
        if (this.dice_.roll() < 0.5) {
          await this.journal.links.keepPlace(id, { in: 'pdf', page: 2, of: 9 }, this.dice_.roll() < 0.5);
        }
      }
    },
    addMap: async () => {
      const { id: gameId } = await this.game();
      const name = this.word();
      const id = await this.journal.maps.add(gameId, name, picture);
      this.wrote('map', id, { name: [name] });
    },
    addPin: async () => {
      const { id: gameId } = await this.game();
      const map = this.dice_.any(await this.journal.maps.list(gameId));
      const kind = this.dice_.pick(['place', 'entry', 'person'] as const);
      const lists = { person: this.journal.people, place: this.journal.places, entry: this.journal.entries };
      const target = this.dice_.any<{ id: string }>(await lists[kind].list(gameId));
      if (!map || !target) return;
      const pin = await this.journal.maps.addPin(
        map.id,
        { x: 0.3, y: 0.4, floor: this.dice_.pick([0, 1, 2]) },
        { kind, id: target.id },
      );
      this.undo = () => this.journal.maps.removePin(pin);
    },
    drawOnMap: async () => {
      const { roll, any } = this.dice_;
      const { id: gameId } = await this.game();
      const id = roll() < 0.4 ? await this.journal.maps.add(gameId, '', sheet) : null;
      const maps = await this.journal.maps.list(gameId);
      const map = id ? maps.find((item) => item.id === id) : any(maps);
      if (!map || !map.pictureId) return;
      const before = map.drawing;
      const drawing = before ?? emptyDrawing(sheetSize);
      const floor = 1 + Math.floor(roll() * 3);
      const room = withFloor(roomBetween([2, 2], [3 + Math.floor(roll() * 9), 6]), floor);
      const stairs = withFloor<Stamp>(stampAt('stairs', drawing, { x: roll(), y: roll() }), floor);
      const next = withStamp({ ...drawing, shapes: [...drawing.shapes, room] }, stairs);
      await this.journal.maps.draw(map.id, next);
      this.undo = () => this.journal.maps.draw(map.id, before);
      if (roll() < 0.3) {
        const linked = linkFloors({ ...map, drawing: next }, stairs, floor - 1);
        return this.journal.maps.draw(map.id, linked);
      }
      const other = any(maps.filter((item) => item.id !== map.id && item.pictureId));
      if (!other || roll() < 0.5) return;
      await this.journal.maps.drawEach(linkStairs({ ...map, drawing: next }, stairs, other));
      this.undo = () =>
        this.journal.maps.drawEach([
          { id: map.id, drawing: before },
          { id: other.id, drawing: other.drawing },
        ]);
    },
    writeOnMap: async () => {
      const { roll, any } = this.dice_;
      const map = any(await this.journal.maps.list((await this.game()).id));
      if (!map?.drawing || !map.pictureId) return;
      const { drawing } = map;
      const spot = { x: roll(), y: roll() };
      const words = this.word();
      const door = { ...stampAt('door', drawing, spot), state: 'locked' as const, needs: words };
      const next = withLabel(withStamp(drawing, door), { x: roll(), y: roll() }, words);
      await this.journal.maps.draw(map.id, next);
      this.undo = () => this.journal.maps.draw(map.id, drawing);
    },
    markHere: async () => {
      const { roll, any } = this.dice_;
      const map = any(await this.journal.maps.list((await this.game()).id));
      if (!map || !map.pictureId || map.fog) return;
      const old = await this.journal.maps.setHere(
        map.id,
        roll() < 0.2 ? null : { x: roll(), y: roll(), floor: any([1, 2]) },
      );
      this.undo = () => this.journal.maps.setHere(old?.id ?? map.id, old?.at ?? null).then(() => undefined);
    },
    dropPicture: async () => {
      const map = this.dice_.any(await this.journal.maps.list((await this.game()).id));
      if (!map || !map.pictureId || readSheet(map.pictureId) || map.hidden.length > 0) return;
      await this.journal.maps.edit(map.id, map.name, sheetFor({ width: 400, height: 300 }));
      this.undo = async () => void (await this.journal.maps.edit(map.id, map.name, map.pictureId));
    },
    growMap: async () => {
      const map = this.dice_.any(await this.journal.maps.list((await this.game()).id));
      if (!map?.drawing) return;
      const by = { left: 8, top: 0, right: 0, bottom: this.dice_.roll() < 0.5 ? 8 : 0 };
      if (map.drawing.across + by.left > 160) return;
      await this.journal.maps.grow(map.id, by, growDrawing(map.drawing, by));
    },
    hideLayer: async () => {
      const map = this.dice_.any(await this.journal.maps.list((await this.game()).id));
      if (!map || !map.pictureId) return;
      await this.journal.maps.setOffLayers(map.id, this.dice_.roll() < 0.5 ? ['pins', 'floors'] : []);
      this.undo = () => this.journal.maps.setOffLayers(map.id, map.offLayers);
    },
    turnMap: async () => {
      const map = this.dice_.any(await this.journal.maps.list((await this.game()).id));
      if (!map || !map.pictureId) return;
      await this.journal.maps.setTurn(map.id, this.dice_.pick([0, 45, 90, 270]));
      this.undo = () => this.journal.maps.setTurn(map.id, map.turn);
    },
    coverMap: async () => {
      const { roll, any } = this.dice_;
      const map = any(await this.journal.maps.list((await this.game()).id));
      if (!map || !map.pictureId) return;
      const before = map.fog;
      const fog = before ?? fullFog(sheetSize);
      await this.journal.maps.cover(
        map.id,
        roll() < 0.3 ? null : rubFog(fog, { x: roll(), y: roll() }, roll() < 0.8 ? 'open' : 'covered'),
      );
      this.undo = () => this.journal.maps.cover(map.id, before);
    },
    connect: async () => {
      const { maybe, any, some } = this.dice_;
      const { id: gameId } = await this.game();
      const people = await this.journal.people.list(gameId);
      const [from, to] = [any(people), any(people)];
      if (!from || !to || from === to) return;
      const input = {
        ...blankConnection,
        fromId: from.id,
        toId: to.id,
        label: maybe(this.word()),
        notes: maybe(this.word()),
        entryIds: some(await this.journal.entries.list(gameId)).map(({ id }) => id),
      };
      const { id } = await this.journal.connections.add(gameId, input);
      this.wrote('connection', id, { label: [input.label], notes: [input.notes] });
    },
    achieve: async () => {
      const { maybe, any } = this.dice_;
      const { id: gameId } = await this.game();
      const input = {
        ...blankAchievement,
        title: this.word(),
        notes: maybe(this.word()),
        earnedOn: maybe('2026-01-02'),
        entryId:
          maybe(any((await this.journal.entries.list(gameId)).filter(({ kind }) => kind === 'todo')))?.id ??
          null,
      };
      const id = await this.journal.achievements.add(gameId, input);
      this.wrote('achievement', id, { title: [input.title], notes: [input.notes] });
    },
    happen: async () => {
      const { maybe, roll, pick } = this.dice_;
      const { events } = this.journal;
      const { id: gameId } = await this.game();
      const story = storyOf(await events.list(gameId));
      if (story.length > 1 && roll() < 0.4) {
        await events.order(gameId, story.map(({ id }) => id).reverse());
        return;
      }
      const isStory = roll() < 0.6;
      const input = {
        ...blankEvent,
        title: this.word(),
        notes: maybe(this.word()),
        day: isStory ? null : pick(['2026-01-02', '2025-11', '2024']),
        storyDate: isStory ? maybe(this.word()) : null,
      };
      const at = isStory && roll() < 0.5 ? 0 : undefined;
      const id = await events.add(gameId, input, at);
      this.wrote('event', id, {
        title: [input.title],
        notes: [input.notes],
        ...(isStory && { date: [input.storyDate] }),
      });
    },
    goTo: async () => {
      const { maybe, any, roll } = this.dice_;
      const { journal } = this;
      const { id: gameId } = await this.game();
      const todos = (await journal.entries.list(gameId)).filter(({ kind }) => kind === 'todo');
      const todoId = (roll() < 0.6 && any(todos)?.id) || null;
      const text = todoId ? null : maybe(this.word());
      const id = await journal.goings.set(gameId, { text, todoId });
      this.undo = () => journal.goings.takeBack(id);
    },
    waveAway: async () => {
      const { any } = this.dice_;
      const { journal } = this;
      const { id: gameId } = await this.game();
      const all = await journal.entries.list(gameId);
      const [item, note] = [any(all), any(all)];
      const [door] = shutDoors(await journal.maps.list(gameId));
      if (!item || !note) return;
      const spot = door && this.dice_.roll() < 0.5 ? doorSpot(door) : noteSpot(note);
      const id = await journal.goings.setNotHere(gameId, item.id, spot);
      this.undo = () => journal.goings.putBackHere(id);
    },
    think: async () => {
      const { id: gameId } = await this.game();
      await this.journal.reviews.add(gameId, { kind: 'first', text: this.word(), day: '2026-01-02' });
    },
    writeScript: async () => {
      const { scripts, pages, settings } = this.journal;
      const { pick, any, some, roll } = this.dice_;
      const { id: gameId } = await this.game();
      const { script, scripts: all, notes } = await scripts.find(gameId);
      if (!script || roll() < 0.1) {
        await scripts.start(gameId, pick([...mainKinds, ...moreKinds, 'blank']));
        return settings.set('scripts', 'on');
      }
      if (all.length > 1 && roll() < 0.3) return scripts.open(pick(all).id);
      if (roll() < 0.05) return scripts.rename(script.id, this.word());
      const part = any(script.parts);
      const act = pick(['write', 'add', 'order', 'rename', 'drop', 'delete'] as const);
      if (act === 'add') await scripts.addPart(gameId, this.word());
      if (!part) return;
      const page = { kind: 'script', id: part.id } as const;
      if (act === 'write') {
        await pages.write(page, `${part.text} ${this.word()}`);
        await pages.settle(page, null);
      } else if (act === 'order') {
        const order = script.parts.map(({ id }) => id);
        await scripts.orderParts([...order].reverse());
        this.undo = () => scripts.orderParts(order);
      } else if (act === 'rename') await scripts.renamePart(part.id, this.word());
      else if (act === 'drop') {
        await scripts.removePart(part.id);
        this.undo = () => scripts.restorePart(part.id);
      } else if (act === 'delete' && roll() < 0.3) {
        await scripts.remove(script.id);
        this.undo = () => scripts.restore(script.id);
      } else {
        const taken = await scripts.takeOut(some(notes).map(({ id }) => id));
        this.undo = () => scripts.putBack(taken);
      }
    },
    useInScript: async () => {
      const { journal } = this;
      const { pick, any, roll } = this.dice_;
      const { id: gameId } = await this.game();
      const sources = {
        entry: journal.entries,
        person: journal.people,
        place: journal.places,
        session: journal.sessions,
        review: journal.reviews,
        photo: journal.photos,
      };
      const source = pick(Object.keys(sources) as (keyof typeof sources)[]);
      const found = any<{ id: string }>(await sources[source].list(gameId));
      const { script, notes } = await journal.scripts.find(gameId);
      const part = (roll() < 0.6 && any(script?.parts ?? [])?.id) || null;
      if (found) await journal.scripts.addNotes(gameId, part, [{ source, sourceId: found.id }]);
      const old = any(notes);
      if (old && roll() < 0.5) await journal.scripts.setUsed(old.id, !old.isUsed);
      if (old && roll() < 0.3) await journal.scripts.moveNote(old.id, part);
    },
    inbox: async () => {
      const thought = this.dice_.any(await this.journal.inbox.list());
      if (!thought || this.dice_.roll() < 0.5) {
        await this.journal.inbox.add(this.word());
        return;
      }
      const { id: gameId } = await this.game();
      const entry = await this.journal.inbox.move(thought.id, gameId, {
        kind: 'note',
        discoveryType: null,
        tabId: null,
      });
      this.undo = () => this.journal.inbox.undoMove(thought.id, entry);
    },
    play: async () => {
      const { id: gameId } = await this.game();
      const { playTime, sessions } = this.journal;
      const act = this.dice_.pick([
        'start',
        'start',
        'goals',
        'pause',
        'end',
        'stop',
        'time',
        'timer',
      ] as const);
      if (act === 'start' || act === 'goals') {
        const picked = this.dice_.some(
          (await this.journal.entries.list(gameId)).filter(
            ({ kind, parentId }) => kind === 'todo' && !parentId,
          ),
        );
        const added = this.dice_.roll() < 0.3 ? [this.word()] : [];
        const goals = { picked: picked.map(({ id }) => id), added };
        const isStart = act === 'start' && this.dice_.roll() < 0.5;
        if (!isStart) await this.journal.entries.setGoals(gameId, goals);
        const result = act === 'start' && (await playTime.start(gameId, isStart ? goals : undefined));
        if (result && !result.started) await playTime.setSitting(result.forgotten.gameId, 30);
        const texts = (await this.journal.entries.list(gameId)).filter(({ text }) => added.includes(text));
        for (const { id, text } of texts) this.wrote('entry', id, { text: [text] });
      } else if (act === 'pause') await playTime.pause(gameId);
      else if (act === 'end') await playTime.end(gameId);
      else if (act === 'time') {
        await playTime.setTotal(gameId, 90);
        await playTime.moveSitting(gameId, -2);
      } else if (act === 'timer') await playTime.setTimed(this.dice_.roll() < 0.6);
      else {
        const { maybe } = this.dice_;
        const id = sessions.newId();
        const words = {
          place: maybe(this.word()),
          doing: maybe(this.word()),
          nextStep: this.word(),
          accomplished: maybe(this.word()),
          notes: maybe(this.word()),
          saveSlot: maybe(this.word()),
        };
        await sessions.add({
          ...words,
          id,
          gameId,
          playedAt: '2026-01-02T12:00:00.000Z',
          minutes: await playTime.sittingMinutes(gameId),
          ends: this.dice_.roll() < 0.7,
        });
        this.wrote(
          'session',
          id,
          Object.fromEntries(Object.entries(words).map(([part, text]) => [part, [text]])),
        );
      }
    },
    run: async () => {
      const { playthroughs } = this.journal;
      const { id: gameId } = await this.game();
      const runs = await playthroughs.list(gameId);
      const act = this.dice_.pick(['start', 'switch', 'switch', 'remove'] as const);
      if (act === 'start') {
        const { id, before } = await playthroughs.start(gameId, {
          kind: 'replay',
          name: null,
          keepLinks: this.dice_.roll() < 0.5,
        });
        // The links it copied say the same as the ones they came from.
        this.undo = () => playthroughs.remove(id, before);
        return;
      }
      const other = this.dice_.any(runs.filter(({ isCurrent }) => !isCurrent));
      if (!other) return;
      if (act === 'switch') {
        await playthroughs.switchTo(other.id);
        // Its message is long gone by the time the player has opened another playthrough.
        this.undo = null;
      } else {
        await playthroughs.remove(other.id);
        this.undo = () => playthroughs.restore(other.id, false);
      }
    },
    status: async () => {
      const { id } = await this.game();
      const { roll, pick, maybe } = this.dice_;
      await this.journal.games.setStatus(id, {
        playState: pick(['playing', 'onHold', 'beaten', 'dropped', 'notStarted'] as const),
        rating: maybe({ score: 87.5, as: 'ten' } as const),
        archived: roll() < 0.1,
        favorite: roll() < 0.5,
      });
      await this.journal.games.setQueued(id, roll() < 0.5);
    },
    many: async () => {
      const { roll, pick } = this.dice_;
      const { games, many, collections } = this.journal;
      const some = (await games.list()).filter(() => roll() < 0.4).map(({ id }) => id);
      this.undo =
        roll() < 0.3
          ? await many.collect(some, new Map((await collections.list()).map(({ id }) => [id, roll() < 0.5])))
          : await many.change(
              some,
              pick([
                { playState: 'beaten' },
                { playState: 'onHold' },
                { favorite: true },
                { queued: true },
                { queued: false },
                { archived: roll() < 0.3 },
                { deleted: true },
              ] as const),
            );
    },
    collect: async () => {
      const { id } = await this.game();
      const { collections } = this.journal;
      const old = this.dice_.any(await collections.list());
      if (!old || this.dice_.roll() < 0.3) await collections.save(null, { name: this.word(), gameIds: [id] });
      else if (this.dice_.roll() < 0.3) {
        await collections.remove(old.id);
        this.undo = () => collections.restore(old.id);
      } else await collections.toggle(old.id, id, !old.gameIds.includes(id));
    },
    spine: async () => {
      const { id } = await this.game();
      const { games } = this.journal;
      const before = picturesOf((await games.find(id))!);
      if (this.dice_.roll() < 0.7) await games.setPhoto(id, 'spine', picture);
      else await games.setPictures(id, { spine: null });
      this.undo = () => games.setPictures(id, before);
    },
    stand: async () => {
      const { collections, games, shelves } = this.journal;
      const { any, pick, some } = this.dice_;
      const ids = (await games.list()).map(({ id }) => id);
      const all = await collections.list();
      const own = any(all);
      await shelves.turn(own ? `in:${own.id}` : 'playing', some(ids), pick(['cover', 'spine', 'lying']));
      if (!own) return;
      await shelves.arrange(own.id, some(ids));
      await collections.arrange(some(all.map(({ id }) => id)));
    },
    /** One game through its own menu. */
    changeState: async () => {
      const { games } = this.journal;
      const { id, playState } = await this.game();
      const next = this.dice_.pick(['playing', 'beaten', 'beaten', 'dropped'] as const);
      if (next === playState) return;
      await games.setStatus(id, { playState: next });
      this.undo = () => games.undoState(id, playState);
    },
    /** A list with a game that is there and one that isn't. */
    bringIn: async () => {
      const { games, spreadsheet } = this.journal;
      const { pick } = this.dice_;
      const { title } = await this.game();
      const isFull = (await games.list()).length >= 6;
      const lines = [title, isFull ? title : this.word()].map((name) =>
        [
          name,
          pick(['Beaten', 'Playing', '']),
          pick(['', '2025-03-14']),
          pick(['', '12']),
          pick(['', 'Cozy']),
        ].join(),
      );
      const file = strToU8(['Title,Status,Finished on,Hours played,Collections', ...lines].join('\n'));
      this.undo = await spreadsheet.apply(await spreadsheet.preview(file, false));
    },
    hide: async () => {
      const { id: gameId } = await this.game();
      const { journal } = this;
      const kind = this.dice_.pick(Object.keys(hideableParts) as HideableKind[]);
      const lists = {
        entry: journal.entries,
        person: journal.people,
        place: journal.places,
        session: journal.sessions,
        photo: journal.photos,
        map: journal.maps,
        connection: journal.connections,
        achievement: journal.achievements,
        event: journal.events,
        link: journal.links,
      };
      const found = this.dice_.any<{ id: string; hidden: string[] }>(await lists[kind].list(gameId));
      if (!found) return;
      if (found.hidden.length > 0) {
        await journal.hidden.setShown(kind, found.id, true);
        return;
      }
      const parts = Object.keys(hideableParts[kind]).filter(() => this.dice_.roll() < 0.5);
      await journal.hidden.set(gameId, kind, found.id, { parts, label: this.dice_.maybe('Something') });
    },
    /** Deleting and undoing at once has to leave everything as it was. */
    removeAndUndo: async () => {
      const { id: gameId } = await this.game();
      const found = await this.removable(gameId);
      if (!found) return;
      const before = await see(this.journal);
      await found.from.remove(found.id);
      await found.from.restore(found.id);
      expect({ [found.name]: await see(this.journal) }).toEqual({ [found.name]: before });
    },
    remove: async () => {
      const { id: gameId } = await this.game();
      const found = await this.removable(gameId);
      if (!found) return;
      await found.from.remove(found.id);
      this.undo = () => found.from.restore(found.id);
    },
    removeGame: async () => {
      const { id } = await this.game();
      if (this.dice_.roll() < 0.6) return;
      await this.journal.games.remove(id);
      this.undo = () => this.journal.games.restore(id);
    },
    sketch: async () => {
      const { roll, any, pick } = this.dice_;
      const { sketches } = this.journal;
      const { id: gameId } = await this.game();
      const line = () => ({
        ink: pick(['text', 'red'] as const),
        width: 4,
        points: [0, 0, 1, 1].map(() => Math.floor(roll() * 200)),
      });
      const old = any(await sketches.list(gameId));
      if (old && roll() < 0.5) {
        const { sketch } = (await sketches.find(old.id))!;
        await sketches.draw(old.id, { ...sketch, strokes: roll() < 0.2 ? [] : [...sketch.strokes, line()] });
        return sketches.finish(old.id, { name: '', isNew: false, isOwnNote: false });
      }
      const entry = roll() < 0.5 ? any(await this.journal.entries.list(gameId)) : undefined;
      const { id, entryId } = await sketches.start(
        { gameId, entryId: entry?.id ?? null },
        { paper: 'dots', strokes: [line()] },
      );
      if (roll() < 0.2) await sketches.draw(id, { paper: 'dots', strokes: [] });
      const name = roll() < 0.5 ? this.word() : '';
      await sketches.finish(id, { name, isNew: true, isOwnNote: !entry });
      if (!entry && name) this.wrote('entry', entryId, { text: [name] });
    },
    undoLater: async () => {
      await this.undo?.();
      this.undo = null;
    },
    trash: async () => {
      const item = this.dice_.any(await this.journal.trash.list());
      if (!item) return;
      if (this.dice_.roll() < 0.5) await this.journal.trash.restore(item.kind, item.id);
      else {
        await this.journal.trash.erase(item.kind, item.id);
        this.undo = null;
      }
    },
  };

  /** Every word that is hidden right now. */
  async secrets(): Promise<{ text: string; about: string }[]> {
    const { journal } = this;
    const secrets: { text: string; about: string }[] = [];
    for (const { id: gameId } of await journal.games.list()) {
      for (const [kind, list] of Object.entries(kindsOfList) as [HideableKind, 'entries'][]) {
        for (const { id, hidden } of await journal[list].list(gameId)) {
          // One hidden step says so on its checklist, and the other steps still show.
          const itself = (await journal.hidden.find(kind, id))?.parts;
          for (const part of hidden.filter((name) => itself?.includes(name))) {
            for (const text of this.written.get(`${kind}/${id}/${part}`) ?? []) {
              secrets.push({ text, about: `the ${part} of ${kind} ${id}` });
            }
          }
        }
      }
    }
    return secrets;
  }

  async step() {
    const name = this.dice_.pick(Object.keys(this.acts));
    this.done.push(name);
    this.wait();
    const { games, playTime } = this.journal;
    // Without a game, most of these add one first. Deleting one stops its timer, and Undo doesn't start it.
    const isTest =
      undoesAll.has(name) &&
      this.dice_.roll() < 0.3 &&
      (await games.list()).length > 0 &&
      !(await playTime.running());
    const before = isTest && inAnyOrder(await see(this.journal));
    const old = this.undo;
    try {
      await this.acts[name]();
      if (before && this.undo && this.undo !== old) {
        await this.undo();
        this.undo = null;
        expect({ [name]: inAnyOrder(await see(this.journal)) }).toEqual({ [name]: before });
      }
    } catch (error) {
      // The app shows these to the player.
      if (error instanceof ValidationError) return;
      throw error;
    }
  }
}

/** Undoing one of these at once has to leave everything as it was. Others start a playthrough or clear fog. */
const undoesAll = new Set([
  'arrange',
  'bringIn',
  'changeState',
  'collect',
  'correctMonths',
  'file',
  'many',
  'movePlace',
  'spine',
  'startOver',
  'writeControls',
]);

/** A collection has no order of its own, and undoing a change of play state is one more change. */
const inAnyOrder = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (key, inner) =>
      key === 'stateChangedAt'
        ? undefined
        : key === 'gameIds' || key === 'collectionIds'
          ? [...(inner as string[])].sort()
          : inner,
    ),
  ) as unknown;

/** Without what a delete and an undo are allowed to change, which is when it was. */
const withoutTimes = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (key, inner) => (key === 'updatedAt' || key === 'at' ? undefined : inner)),
  ) as unknown;

const kindsOfList = {
  entry: 'entries',
  person: 'people',
  place: 'places',
  session: 'sessions',
  photo: 'photos',
  map: 'maps',
  connection: 'connections',
  achievement: 'achievements',
  event: 'events',
  link: 'links',
} as const;

/** Everything the pages can show. */
export async function see(journal: Journal) {
  const games = await journal.games.list();
  const pages = [];
  for (const { id } of games) {
    const page: Record<string, unknown> = {};
    for (const name of [
      ...Object.values(kindsOfList),
      'reviews',
      'goings',
      'ownTabs',
      'playthroughs',
      'sketches',
    ] as const) {
      page[name] = await journal[name].list(id);
    }
    pages.push({
      ...page,
      board: await journal.connections.board(id),
      time: await journal.playTime.find(id),
      script: await journal.scripts.find(id),
      notHere: await journal.goings.notHere(id),
    });
  }
  return withoutTimes({
    games,
    pages,
    pinned: await journal.entries.listPinned(),
    todos: await journal.entries.listTodos(),
    inbox: await journal.inbox.list(),
    collections: await journal.collections.list(),
    shelves: await journal.shelves.list(),
    years: [...toYears(games, await journal.years.read())],
    found: await journal.search.records(),
    player: await journal.player.read(),
    kept: await journal.sync.kept(),
  });
}
