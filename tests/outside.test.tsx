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
const mockShow = jest.fn();
const mockCanShare = jest.fn(() => true);
jest.mock("@/storage/expo-driver", () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock("expo", () => ({
  ...jest.requireActual<object>("expo"),
  requireOptionalNativeModule: (name: string) =>
    name === "Glance"
      ? {
          show: (json: string) => mockShow(json),
          canShare: () => mockCanShare(),
        }
      : jest
          .requireActual<typeof import("expo")>("expo")
          .requireOptionalNativeModule(name),
}));

const sent = () => JSON.parse(mockShow.mock.calls.at(-1)?.[0] ?? "{}");
const row = (name: string) => screen.findByRole("switch", { name });

beforeEach(() =>
  mockOpen.mockImplementation(async () => openNodeDriver(path())),
);

it("lets the player choose what shows outside the app", async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: "Lantern Hollow" });
  await journal.playTime.start(id);
  await journal.close();
  await renderRouter("./src/app", { initialUrl: "/timer" });

  await waitFor(() => expect(sent().content?.title).toBe("Lantern Hollow"));
  expect(sent()).toMatchObject({ isLive: true, isNamedWhenLocked: false });
  expect(await screen.findByText(/There is a widget/)).toBeTruthy();
  await fireEvent.press(await row("Game's name on the Lock Screen"));
  await waitFor(() => expect(sent().isNamedWhenLocked).toBe(true));
  await fireEvent.press(await row("Session timer in the Island"));
  await waitFor(() => expect(sent().isLive).toBe(false));
  expect(
    screen.queryByRole("switch", { name: "Game's name on the Lock Screen" }),
  ).toBeNull();
  await screen.unmount();
});

it("says so when the widget can’t be told about the game", async () => {
  mockCanShare.mockReturnValue(false);
  await renderRouter("./src/app", { initialUrl: "/timer" });
  expect(
    await screen.findByText(/widget can’t show your game here/),
  ).toBeTruthy();
  await screen.unmount();
});
