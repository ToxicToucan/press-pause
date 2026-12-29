import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
// The list opens where the button is on the screen, and there is no screen here. This one is always open.
jest.mock('@/components/ui/dropdown', () => {
  const { Pressable, View } = jest.requireActual('react-native');
  return {
    Dropdown: ({
      label,
      options,
      value,
      onChange,
    }: {
      label: string;
      options: { id: string; label: string }[];
      value: string;
      onChange: (id: string) => void;
    }) => (
      <View accessibilityLabel={`${label}, ${options.find(({ id }) => id === value)?.label}`}>
        {options.map(({ id, label: name }) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={name}
            onPress={() => onChange(id)}
          />
        ))}
      </View>
    ),
  };
});

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

it('takes a rating typed in any way, and fills that share of the stars', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press(/^Open Progress and rating/);
  await press('Type a rating, now not rated');
  await type('Your rating', '4');
  expect(await screen.findByText('4 stars')).toBeTruthy();
  // A scale that is picked reads the same number anew, and an ending or a high number moves it along.
  await fireEvent.press(await screen.findByRole('radio', { name: 'Out of 10' }));
  expect(await screen.findByText('2 stars')).toBeTruthy();
  await type('Your rating', '87%');
  expect(await screen.findByLabelText('Scale, Out of 100')).toBeTruthy();
  expect(screen.getByText('4.35 stars')).toBeTruthy();
  // 87 can't be stars, so the rating stays and the number changes.
  await fireEvent.press(await screen.findByRole('radio', { name: 'Stars' }));
  expect(screen.getByLabelText('Your rating').props.value).toBe('4.35');
  await type('Your rating', '11/10');
  await press('Save rating');
  expect(await screen.findByText(/^Write a rating such as/)).toBeTruthy();
  await type('Your rating', '7.5');
  await press('Save rating');
  await press('Type a rating, now 3.75 stars');
  expect(screen.getByLabelText('Your rating').props.value).toBe('7.5');
  expect(screen.getByLabelText('Scale, Out of 10')).toBeTruthy();
  await press('Never mind');
  expect(await screen.findByRole('button', { name: 'Type a rating, now 3.75 stars' })).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect((await after.games.find(id))?.rating).toEqual({ score: 75, as: 'ten' });
  // The next game starts with the same scale.
  expect(await after.settings.get('ratingScale')).toBe('ten');
  await after.close();
});
