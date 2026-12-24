import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";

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

const button = (name: RegExp | string) => screen.findByRole("button", { name });
const timer = () => screen.queryByRole("button", { name: /This session/ });

beforeEach(() =>
  mockOpen.mockImplementation(async () => openNodeDriver(path())),
);

it("plays a session without a clock when the player turned it off", async () => {
  const before = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await before.games.add({ title: "Lantern Hollow" });
  await before.close();

  await renderRouter("./src/app", { initialUrl: "/timer" });
  const time = await screen.findByRole("switch", { name: "Time my sessions" });
  expect(time).toBeChecked();
  await fireEvent.press(time);
  await waitFor(() => expect(time).not.toBeChecked());
  await screen.unmount();

  // The recap and the goals still come first.
  await renderRouter("./src/app", { initialUrl: `/game/${id}` });
  await fireEvent.press(await button(/Start a session of Lantern Hollow/));
  await fireEvent.press(
    (await screen.findAllByRole("button", { name: "Let's play!" })).at(-1)!,
  );

  const done = await button(/End the session of Lantern Hollow/);
  expect(timer()).toBeNull();
  await fireEvent.press(done);
  await fireEvent.press(await button("No notes"));
  await button(/Start a session of Lantern Hollow/);
  await screen.unmount();

  const after = await openJournal(openNodeDriver(path()), fakeTools());
  expect((await after.playTime.find(id)).sitting).toBeNull();
  // It still counts as played, with no made-up time.
  const [session] = await after.sessions.list(id);
  expect(session).toMatchObject({ minutes: null });
  expect((await after.games.find(id))?.lastPlayedAt).toBeTruthy();
  await after.close();
});

it("hides the clock of a session that was already on, and brings it back", async () => {
  const before = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await before.games.add({ title: "Lantern Hollow" });
  await before.playTime.start(id);
  await before.playTime.setTimed(false);
  await before.close();

  await renderRouter("./src/app", { initialUrl: `/game/${id}` });
  await button(/End the session of Lantern Hollow/);
  expect(timer()).toBeNull();
  await screen.unmount();

  const between = await openJournal(openNodeDriver(path()), fakeTools());
  await between.playTime.setTimed(true);
  await between.close();
  await renderRouter("./src/app", { initialUrl: `/game/${id}` });
  await button(/Resume the session of Lantern Hollow/);
  await screen.unmount();
});
