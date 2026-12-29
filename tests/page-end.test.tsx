import { act, render, screen, within } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';

import { Field } from '@/components/writing/field';
import { PageEnd } from '@/components/page/page-end';
import { Panel } from '@/components/page/panel';

// These boxes stand by themselves, without a page of the app around them.
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));
jest.mock('@/components/writing/use-dictation', () => ({
  useDictation: () => ({
    state: 'off',
    problem: null,
    toggle: () => {},
    onTyped: () => {},
    onCursor: () => {},
  }),
}));

const ends = () =>
  screen.queryAllByTestId('page-end').map((view) => within(view).getByRole('header').props.children);
const page = (children: ReactNode) => <PageEnd own>{children}</PageEnd>;

it('gives the room that is left to a large text box before a list', async () => {
  await render(
    page(
      <>
        <Panel label="Write it down">
          <Field fills lines={5} label="Note" />
        </Panel>
        <Panel list={6} label="A list" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Write it down']);
});

it('gives it to the last long list, whatever comes after', async () => {
  await render(
    page(
      <>
        <Panel list={6} label="First" />
        <Panel list={6} label="Last" />
        <Panel label="A setting" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Last']);
});

it('leaves settings, short lists and short forms at their own size', async () => {
  await render(
    page(
      <>
        <Panel label="A setting" />
        <Panel list={1} label="A short list" />
        <Panel label="New character">
          <Field fills label="Name" />
        </Panel>
      </>,
    ),
  );
  expect(ends()).toEqual([]);
});

it('gives it to a tab of a game with any number of things in it', async () => {
  await render(
    page(
      <>
        <Panel fills label="Story" />
        <Panel list={1} label="A short list" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Story']);
});

it('gives nothing to a text box in a box that says no', async () => {
  await render(
    page(
      <>
        <Panel fills={false} label="Notepad">
          <Field fills lines={5} label="Notes" />
        </Panel>
      </>,
    ),
  );
  expect(ends()).toEqual([]);
});

it('gives it to the one above when the last list goes', async () => {
  let close = () => undefined as void;
  function Page() {
    const [isOpen, setIsOpen] = useState(true);
    close = () => setIsOpen(false);
    return page(
      <>
        <Panel list={6} label="First" />
        {isOpen && <Panel list={6} label="Last" />}
      </>,
    );
  }
  await render(<Page />);
  expect(ends()).toEqual(['Last']);
  await act(async () => close());
  expect(ends()).toEqual(['First']);
});

it('counts each column by itself, and nothing on a tab that is not showing', async () => {
  await render(
    page(
      <>
        <PageEnd own>
          <Panel list={6} label="Left" />
        </PageEnd>
        <PageEnd own>
          <Panel list={6} label="Right" />
        </PageEnd>
        <PageEnd off>
          <Panel list={6} label="Behind" />
        </PageEnd>
      </>,
    ),
  );
  expect(ends()).toEqual(['Left', 'Right']);
});
