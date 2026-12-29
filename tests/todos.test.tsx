import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";

import { findPages } from "@/domain/app/app-pages";
import { blankEntry } from "@/domain/journal/entry";
import type { PlayState } from "@/domain/games/game";
import { firstTodos, groupTodos, splitTodos } from "@/domain/journal/todos";
import { openJournal, type Journal } from "@/storage/journal";

import { fakeTools, useTemporaryJournalPath } from "./helpers";
import { openNodeDriver } from "./node-driver";

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock("@/storage/expo-driver", () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock("expo-crypto", () => ({
  randomUUID: () => jest.requireActual("node:crypto").randomUUID(),
}));

beforeEach(() =>
  mockOpen.mockImplementation(async () => openNodeDriver(path())),
);

const open = (prefix = "id") =>
  openJournal(openNodeDriver(path()), fakeTools(prefix));

async function addGame(
  journal: Journal,
  title: string,
  playState: PlayState,
  todos: string[],
) {
  const { id: gameId } = await journal.games.add({ title });
  await journal.games.setStatus(gameId, { playState });
  const ids: string[] = [];
  for (const text of todos)
    ids.push(
      (await journal.entries.add({ ...blankEntry, gameId, kind: "todo", text }))
        .id,
    );
  return { gameId, ids };
}

/** Two games being played, two that wait and one that is over. */
async function setUp() {
  const journal = await open();
  const old = await addGame(journal, "Iron Petal", "playing", [
    "Beat the gatekeeper",
  ]);
  const main = await addGame(journal, "Tidewatch", "playing", [
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
  ]);
  await addGame(journal, "Gravel Kings", "onHold", ["Win the quarry cup"]);
  await addGame(journal, "Emberwing", "notStarted", ["Try it out"]);
  await addGame(journal, "Glass Orchard", "beaten", ["Find the last pear"]);
  await journal.entries.setGoal(main.ids[0], true);
  return { journal, old, main };
}

const words = (list: { text: string }[]) => list.map(({ text }) => text);
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole("button", { name })).at(-1)!);
const tick = async (name: string) =>
  fireEvent.press(
    await screen.findByRole("checkbox", { name: `Finished: ${name}` }),
  );
const shown = () =>
  screen
    .queryAllByRole("checkbox")
    .map((box) => box.props.accessibilityLabel.slice(10));

it("lists open to-dos of every game, without steps, notes, hidden words or archived games", async () => {
  const { journal, main, old } = await setUp();
  await journal.entries.add({
    ...blankEntry,
    gameId: main.gameId,
    kind: "note",
    text: "A note",
  });
  await journal.entries.setDone(main.ids[1], true);
  await journal.entries.remove(main.ids[2]);
  await journal.hidden.set(old.gameId, "entry", old.ids[0], {
    parts: ["text"],
    label: null,
  });
  const { id } = await journal.entries.add({
    ...blankEntry,
    gameId: main.gameId,
    kind: "todo",
    text: "Light the lanterns",
    steps: [{ id: null, text: "The first one", optional: false }],
  });
  const gone = await addGame(journal, "Moss", "playing", ["Water it"]);
  await journal.games.setStatus(gone.gameId, { archived: true });
  const list = await journal.entries.listTodos();
  expect(words(list).sort()).toEqual(
    [
      "Light the lanterns",
      "One",
      "Four",
      "Five",
      "Hidden to-do",
      "Win the quarry cup",
      "Try it out",
      "Find the last pear",
    ].sort(),
  );
  expect(list.find((todo) => todo.id === id)?.steps).toHaveLength(1);
  await journal.close();
});

it("puts goals first, lets the others wait, and never fills up what was ticked", async () => {
  const { journal, main } = await setUp();
  const games = await journal.games.list();
  const playing = ["Tidewatch", "Iron Petal"].map((title) =>
    games.find((game) => game.title === title)!,
  );
  const read = async () =>
    groupTodos(await journal.entries.listTodos(), games, playing);
  const groups = await read();
  expect(groups.playing.map(({ game }) => game.title)).toEqual([
    "Tidewatch",
    "Iron Petal",
  ]);
  expect(groups.waiting.map(({ game }) => game.title)).toEqual([
    "Gravel Kings",
    "Emberwing",
  ]);
  expect(groups.hasOver).toBe(true);
  const first = firstTodos([...groups.playing, ...groups.waiting]);
  const split = async () => {
    const { shown: some, others } = splitTodos(
      (await read()).playing[0].todos,
      first,
    );
    return [words(some), words(others)];
  };
  expect(await split()).toEqual([
    ["One", "Five", "Four"],
    ["Three", "Two"],
  ]);
  // One that was ticked a moment ago stays in its place until it leaves.
  const ticked = (await journal.entries.listTodos()).map((todo) =>
    todo.id === main.ids[4]
      ? { ...todo, doneAt: "2026-01-02T12:00:00.000Z" }
      : todo,
  );
  expect(words(groupTodos(ticked, games, playing).playing[0].todos)).toEqual([
    "One",
    "Five",
    "Four",
    "Three",
    "Two",
  ]);
  await journal.entries.setDone(main.ids[4], true);
  expect(await split()).toEqual([
    ["One", "Four"],
    ["Three", "Two"],
  ]);
  // One that is new shows at once.
  await journal.entries.add({
    ...blankEntry,
    gameId: main.gameId,
    kind: "todo",
    text: "Six",
  });
  expect(await split()).toEqual([
    ["One", "Six", "Four"],
    ["Three", "Two"],
  ]);
  await journal.close();
});

it("opens from Quick add, ticks with Undo, shows more, and opens one to read", async () => {
  const { journal, main } = await setUp();
  await journal.close();
  await renderRouter("./src/app", { initialUrl: "/inbox" });
  await press("To-dos");
  await screen.findByText("From the games you’re playing");
  await waitFor(() =>
    expect(shown()).toEqual(["One", "Five", "Four", "Beat the gatekeeper"]),
  );
  expect(screen.queryByText("Win the quarry cup")).toBeNull();
  expect(screen.getByText(/beaten or dropped keep their to-dos/)).toBeTruthy();

  await tick("Five");
  await waitFor(() =>
    expect(shown()).toEqual(["One", "Four", "Beat the gatekeeper"]),
  );
  await press("Undo");
  await waitFor(() =>
    expect(shown()).toEqual(["One", "Five", "Four", "Beat the gatekeeper"]),
  );

  await press("2 more");
  expect(shown()).toEqual([
    "One",
    "Five",
    "Four",
    "Three",
    "Two",
    "Beat the gatekeeper",
  ]);
  await press("Show fewer");
  expect(shown()).toHaveLength(4);

  await press("Add a to-do to Tidewatch");
  await waitFor(() => expect(router.canGoBack()).toBe(true));
  expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  await act(async () => router.back());

  await press(/^One\. Goal/);
  await screen.findByRole("button", { name: "Edit" });
  expect(screen).toHavePathname(`/game/${main.gameId}/read`);
});

it("counts in place, and keeps the games that wait shut until they are tapped", async () => {
  const { journal, old } = await setUp();
  await journal.entries.add({
    ...blankEntry,
    gameId: old.gameId,
    kind: "todo",
    text: "Collect seeds",
    counter: { count: 4, target: 6, step: 1, unit: null, autoFinish: true },
  });
  await journal.settings.set("closedBoxes", "todos.waiting.open");
  await journal.close();
  await renderRouter("./src/app", { initialUrl: "/to-dos" });
  await screen.findByText("4 of 6");
  await press("Add 1 to Collect seeds");
  await screen.findByText("5 of 6");
  await press(/^Gravel Kings, On hold/);
  await screen.findByRole("checkbox", { name: "Finished: Win the quarry cup" });
  expect(screen.queryByText("Try it out")).toBeNull();
  await press("More actions for Win the quarry cup");
  await press("Make it a goal");
  expect(await screen.findByText(/is a goal now/)).toBeTruthy();
  expect(screen.getAllByText("Goal")).toHaveLength(2);
});

it("says what the page is for when there is nothing to do, and search finds it", async () => {
  const journal = await open();
  await journal.close();
  await renderRouter("./src/app", { initialUrl: "/to-dos" });
  expect(
    await screen.findByText(/^Nothing to do\. What you want/),
  ).toBeTruthy();
  expect(findPages("to-do").map(({ path: page }) => page)).toContain("/to-dos");
});
