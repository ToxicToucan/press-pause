import * as Speech from "expo-speech";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";

import { privacy } from "@/domain/privacy";
import { whenUnlocked } from "@/state/app-lock";
import { openJournal } from "@/storage/journal";

import app from "../app.json";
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
jest.mock("expo-speech", () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  VoiceQuality: { Default: "Default", Enhanced: "Enhanced" },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: "a", name: "Ada", language: "en-US", quality: "Default" },
  ]),
}));

type FakeLock = {
  on: boolean;
  locked: boolean;
  answer: string;
  asks: string;
  listeners: Set<() => void>;
  isOn: () => boolean;
  isLocked: () => boolean;
  asksFor: () => string;
  dress: jest.Mock;
  setOn: jest.Mock;
  addListener: (name: string, listener: () => void) => { remove: () => void };
};
/** Stands in for modules/app-lock, and answers like an iPhone does. */
const mockLock: FakeLock = {
  on: false,
  locked: false,
  answer: "yes",
  asks: "Face ID",
  listeners: new Set<() => void>(),
  isOn: () => mockLock.on,
  isLocked: () => mockLock.locked,
  asksFor: () => mockLock.asks,
  dress: jest.fn(),
  setOn: jest.fn(async (on: boolean, _reason: string) => {
    if (mockLock.answer === "yes") mockLock.on = on;
    mockLock.listeners.forEach((listener) => listener());
    return mockLock.answer;
  }),
  addListener: (_: string, listener: () => void) => {
    mockLock.listeners.add(listener);
    return { remove: () => mockLock.listeners.delete(listener) };
  },
};
jest.mock("expo", () => {
  const real = jest.requireActual("expo");
  return Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(real),
      requireOptionalNativeModule: {
        enumerable: true,
        value: (name: string) =>
          name === "AppLock"
            ? // Asked for before this file's own lines have run.
              new Proxy(
                {},
                { get: (_, key) => mockLock[key as keyof typeof mockLock] },
              )
            : real.requireOptionalNativeModule(name),
      },
    },
  );
});
const open = () =>
  act(async () => {
    mockLock.locked = false;
    [...mockLock.listeners].forEach((listener) => listener());
  });

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockLock, {
    on: false,
    locked: false,
    answer: "yes",
    asks: "Face ID",
  });
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

const theSwitch = (name = "Lock with Face ID") =>
  screen.findByRole("switch", { name });

it("is off until it is turned on, and asks for Face ID both ways", async () => {
  await renderRouter("./src/app", { initialUrl: "/more" });
  // Named in Options itself, so it can be found without opening anything.
  await fireEvent.press(
    await screen.findByRole("button", {
      name: "Lock and privacy, Lock with Face ID, Off",
    }),
  );
  expect(await theSwitch()).not.toBeChecked();
  await fireEvent.press(await theSwitch());
  expect(mockLock.setOn).toHaveBeenLastCalledWith(true, "Turn on the lock");
  await waitFor(() =>
    expect(
      screen.getByRole("switch", { name: "Lock with Face ID" }),
    ).toBeChecked(),
  );
  // Someone else with the open phone can't turn it off.
  mockLock.answer = "no";
  await fireEvent.press(await theSwitch());
  expect(mockLock.setOn).toHaveBeenLastCalledWith(false, "Turn off the lock");
  expect(await theSwitch()).toBeChecked();
});

it("says what is missing on an iPhone without a passcode", async () => {
  Object.assign(mockLock, { asks: "none", answer: "noPasscode" });
  await renderRouter("./src/app", { initialUrl: "/lock" });
  await fireEvent.press(await theSwitch("Lock with passcode"));
  expect(await screen.findByText(/Your iPhone has no passcode/)).toBeTruthy();
  expect(await theSwitch("Lock with passcode")).not.toBeChecked();
});

it("says so when the iPhone could not ask, and follows what it is set up for", async () => {
  Object.assign(mockLock, { asks: "passcode", answer: "failed" });
  await renderRouter("./src/app", { initialUrl: "/lock" });
  await fireEvent.press(await theSwitch("Lock with passcode"));
  expect(await screen.findByText(/That didn't work/)).toBeTruthy();
  mockLock.asks = "Touch ID";
  await act(async () => router.push("/colors"));
  await act(async () => router.back());
  expect(await theSwitch("Lock with Touch ID")).not.toBeChecked();
});

it("gives the locked page the colors of the theme", async () => {
  await renderRouter("./src/app", { initialUrl: "/lock" });
  await theSwitch();
  const look = mockLock.dress.mock.calls.at(-1)![0];
  for (const name of [
    "background",
    "text",
    "mark",
    "button",
    "onButton",
    "line",
  ]) {
    expect(look[name]).toMatch(/^#[0-9a-f]{6}$/i);
  }
  expect(look.statusBar).toMatch(/^(light|dark)$/);
});

it("reads nothing aloud from a link until the app is open", async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: "Lantern Hollow" });
  await journal.entries.add({
    gameId: id,
    kind: "todo",
    text: "Light the lamp",
  });
  await journal.settings.set("listenMode", "objectives");
  await journal.close();
  Object.assign(mockLock, { on: true, locked: true });
  await renderRouter("./src/app", {
    initialUrl: `/game/${id}/listen?play=yes`,
  });
  expect(await screen.findByText("Light the lamp.")).toBeTruthy();
  expect(Speech.speak).not.toHaveBeenCalled();
  await open();
  await waitFor(() => expect(Speech.speak).toHaveBeenCalledTimes(1));
});

it("waits once, and can be called off", async () => {
  const run = jest.fn();
  whenUnlocked(run);
  expect(run).toHaveBeenCalledTimes(1);
  mockLock.locked = true;
  whenUnlocked(run);
  whenUnlocked(run)();
  expect(run).toHaveBeenCalledTimes(1);
  await open();
  await open();
  expect(run).toHaveBeenCalledTimes(2);
});

it("has a reason for Face ID, and the privacy page names it", () => {
  // Without the reason iOS only asks for the passcode.
  expect(app.expo.ios.infoPlist.NSFaceIDUsageDescription).toBeTruthy();
  expect(privacy.flatMap(({ lines }) => lines).join()).toContain("Face ID");
});
