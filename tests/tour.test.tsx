import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";

import {
  describeStep,
  nextStep,
  stepAfterSession,
  tourSteps,
  tourWords,
} from "@/domain/tour";
import { addSampleGame } from "@/storage/sample";
import { openJournal } from "@/storage/journal";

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

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole("button", { name })).at(-1)!);

it("counts the steps and leaves the goodbye out", () => {
  expect(tourSteps.map((step) => describeStep(step))).toEqual([
    "1 of 8",
    "2 of 8",
    "3 of 8",
    "4 of 8",
    "5 of 8",
    "6 of 8",
    "7 of 8",
    "8 of 8",
    undefined,
  ]);
  expect(describeStep("write", "write")).toBe("1 of 7");
  expect(Object.keys(tourWords)).toEqual([...tourSteps]);
});

it("goes past the clock for someone who only wants a backlog", () => {
  expect(nextStep("library")).toBe("write");
  expect(nextStep("play")).toBe("hold");
  expect(nextStep("hold")).toBe("end");
  expect(nextStep("end")).toBe("end");
});

it("follows what the player does with a session", () => {
  expect(stepAfterSession("play", "none")).toBe("play");
  expect(stepAfterSession("play", "on")).toBe("pause");
  // A session left open from last time.
  expect(stepAfterSession("play", "paused")).toBe("done");
  expect(stepAfterSession("pause", "on")).toBe("pause");
  expect(stepAfterSession("pause", "paused")).toBe("done");
  expect(stepAfterSession("done", "on")).toBe("done");
  expect(stepAfterSession("done", "none")).toBe("hold");
  expect(stepAfterSession("write", "on")).toBe("write");
});

it("shows a new player around with a made-up game, and takes it away again", async () => {
  const app = await renderRouter("./src/app");
  await press("Show me around");
  expect(await screen.findByText(tourWords.library)).toBeTruthy();
  expect(app.getPathname()).toBe("/");
  await press("Next");
  expect(await screen.findByText(tourWords.write)).toBeTruthy();
  const game = app.getPathname();
  expect(game).toMatch(/^\/game\//);
  // Each step opens the tab it talks about.
  expect(
    await screen.findByRole("tab", { name: "Notes", selected: true }),
  ).toBeTruthy();
  await press("Next");
  expect(await screen.findByText(tourWords.people)).toBeTruthy();
  expect(
    await screen.findByRole("tab", { name: /^Characters/, selected: true }),
  ).toBeTruthy();
  await press("Next");
  expect(await screen.findByText(tourWords.places)).toBeTruthy();
  expect(
    await screen.findByRole("tab", { name: /^Places/, selected: true }),
  ).toBeTruthy();
  await press("Next");

  // From here it follows what the player does.
  await press(/^Let's play!/);
  await waitFor(() => expect(app.getPathname()).toBe(`${game}/start`));
  expect(screen.queryByText(tourWords.play)).toBeNull();
  await press(/^Let's play!/);
  expect(await screen.findByText(tourWords.pause)).toBeTruthy();
  await press(/^Press Pause/);
  expect(await screen.findByText(tourWords.done)).toBeTruthy();
  await press(/^I'm done/);
  await press("No notes");
  expect(await screen.findByText(tourWords.hold)).toBeTruthy();
  await fireEvent(
    screen.getAllByRole("button", { name: /^Recap/ }).at(-1)!,
    "longPress",
  );
  expect(await screen.findByText(tourWords.end)).toBeTruthy();
<<<<<<< HEAD
  await press('Delete it');
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  expect(await screen.findByRole('button', { name: 'Show me around' })).toBeTruthy();
=======
  await press("Done arranging");
  await press("Delete it");
  await waitFor(() => expect(app.getPathname()).toBe("/"));
  expect(
    await screen.findByRole("button", { name: "Show me around" }),
  ).toBeTruthy();
>>>>>>> b11bb5f (Sort Options into four boxes, with settings on pages of their own)
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.games.list()).toEqual([]);
  await after.close();
});

it("stays out of the way of someone who has games, and leaves theirs alone", async () => {
  const journal = await open();
  await journal.games.add({ title: "Tidewatch" });
  await journal.close();

  const app = await renderRouter("./src/app");
  expect(await screen.findByText("Tidewatch")).toBeTruthy();
  expect(screen.queryByText("Show me around")).toBeNull();
  await act(async () => app.unmount());

  await renderRouter("./src/app", { initialUrl: "/more" });
  await press("Show me around, A short tour with a made-up game");
  expect(await screen.findByText(tourWords.library)).toBeTruthy();
  await press("Stop");
  expect(await screen.findByText("Deleted the made-up game")).toBeTruthy();
  expect(screen.queryByText(tourWords.library)).toBeNull();
  await act(async () => screen.unmount());

  const after = await open();
  expect((await after.games.list()).map(({ title }) => title)).toEqual([
    "Tidewatch",
  ]);
  await after.close();
});

it("starts from the sample game’s own page, and can end with it kept", async () => {
  const journal = await open();
  const mine = await journal.games.add({ title: "Tidewatch" });
  const id = await addSampleGame(journal);
  await journal.close();

  let app = await renderRouter("./src/app", { initialUrl: `/game/${mine.id}` });
  await screen.findByRole("tab", { name: "Notes" });
  expect(screen.queryByText("Show me around")).toBeNull();
  await act(async () => app.unmount());

  app = await renderRouter("./src/app", { initialUrl: `/game/${id}` });
  await press("Show me around");
  expect(await screen.findByText(tourWords.write)).toBeTruthy();
  expect(screen.getByText("1 of 7")).toBeTruthy();
  for (let step = 0; step < 3; step++) await press("Next");
  await press("Skip this part");
  await press("Next");
  expect(await screen.findByText(tourWords.end)).toBeTruthy();
  await press("Keep it");
  expect(screen.queryByText(tourWords.end)).toBeNull();
  // Stopping early deletes nothing that was there before.
  await press("Show me around");
  await press("Stop");
  expect(app.getPathname()).toBe(`/game/${id}`);
  await act(async () => app.unmount());

  const after = await open();
  expect((await after.games.list()).map((game) => game.id).sort()).toEqual(
    [mine.id, id].sort(),
  );
  await after.close();
});
