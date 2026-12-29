import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Share } from 'react-native';

import { appInfo } from '@/config/app-info';
import { reportEmailLink, reportLines, writeReport } from '@/domain/app/report';
import { openJournal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockCopy = jest.fn();
const mockPhoneName = jest.fn(() => 'Alex’s iPhone');
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('expo-device', () => ({
  modelName: 'iPhone Duo',
  modelId: 'iPhone19,4',
  osName: 'iOS',
  osVersion: '27.1',
  get deviceName() {
    return mockPhoneName();
  },
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
afterEach(() => jest.restoreAllMocks());

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const box = () => screen.findByLabelText('What you did, and what happened (optional)');

const facts = {
  app: 'Journal',
  version: '1.2.0',
  build: '80',
  phone: 'iPhone Duo',
  phoneCode: 'iPhone19,4',
  system: 'iOS',
  systemVersion: '27.1',
  screen: { width: 466.4, height: 678 },
  textSize: 1.3529,
  journalFormat: 19,
};

it('puts what was typed first, then the app and the phone', () => {
  expect(writeReport(facts, '  The map went blank.\n')).toBe(
    [
      'The map went blank.',
      '',
      'Journal: 1.2.0 (80)',
      'Phone: iPhone Duo (iPhone19,4)',
      'System: iOS 27.1',
      'Screen: 466 x 678',
      'Text size: 135%',
      'Journal format: 19',
    ].join('\n'),
  );
  expect(writeReport(facts, ' ')).toMatch(/^Journal: 1\.2\.0/);
});

it('still names a phone that is too new to have a name, and says when it knows nothing', () => {
  const phone = (change: Partial<typeof facts> | Record<string, null>) =>
    reportLines({ ...facts, ...change }).map(({ value }) => value);
  expect(phone({ phone: null })[1]).toBe('iPhone19,4');
  expect(
    phone({ build: null, phone: null, phoneCode: null, system: null, systemVersion: null }).slice(0, 3),
  ).toEqual(['1.2.0', 'Unknown', 'Unknown']);
});

it('sends exactly what the page shows, and nothing from a full journal', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await addSampleGame(journal);
  await journal.close();
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'dismissedAction', activityType: undefined });
  mockCopy.mockResolvedValue(true);

  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await press('Report a problem');
  await box();
  await press('Send the report');
  await waitFor(() => expect(share).toHaveBeenCalled());
  const { message } = share.mock.calls[0][0] as { message: string };
  // Every line is one of the known facts, so a new one has to be added here on purpose.
  expect(message.split('\n').map((line) => line.replace(/: .*/, ''))).toEqual([
    appInfo.name,
    'Phone',
    'System',
    'Screen',
    'Text size',
    'Journal format',
  ]);
  for (const line of message.split('\n')) expect(screen.getByText(line.replace(/^[^:]*: /, ''))).toBeTruthy();
  expect(mockPhoneName).not.toHaveBeenCalled();

  await fireEvent.changeText(await box(), 'Zoom sticks');
  await press('Copy it');
  expect(await screen.findByText('Copied.')).toBeTruthy();
  expect(mockCopy).toHaveBeenCalledWith(`Zoom sticks\n\n${message}`);
  await app.unmount();

  // Half-written words are still there after the app was closed.
  await renderRouter('./src/app', { initialUrl: '/report' });
  expect((await box()).props.value).toBe('Zoom sticks');
});

it('offers to copy when the share sheet does not open', async () => {
  jest.spyOn(Share, 'share').mockRejectedValue(new Error('no'));
  await renderRouter('./src/app', { initialUrl: '/report' });
  await press('Send the report');
  expect(await screen.findByText("That didn't open. Copy the report instead.")).toBeTruthy();
});

it('writes an email once there is an address, and names it when no email app opens', async () => {
  jest.replaceProperty(appInfo, 'reportEmail', 'help@example.com');
  const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no email app'));
  await renderRouter('./src/app', { initialUrl: '/report' });
  await fireEvent.changeText(await box(), 'Tom & "Q" = 50%?\nTwice');
  await press('Write the email');
  expect(await screen.findByText(/^No email app opened\..*help@example\.com/)).toBeTruthy();
  const link = new URL(open.mock.calls[0][0]);
  expect(link.pathname).toBe('help@example.com');
  expect(link.searchParams.get('body')).toMatch(/^Tom & "Q" = 50%\?\r\nTwice\r\n\r\n/);
  expect(new URL(reportEmailLink('help@example.com', facts, '')).searchParams.get('subject')).toBe(
    'Problem with Journal 1.2.0 (80)',
  );
});
