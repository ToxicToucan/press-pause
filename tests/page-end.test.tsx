import { act, render, screen, within } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { Text } from 'react-native';

import { PageEnd } from '@/components/page-end';
import { Panel } from '@/components/panel';

const ends = () =>
  screen.queryAllByTestId('page-end').map((view) => within(view).getByRole('header').props.children);
const page = (children: ReactNode) => <PageEnd own>{children}</PageEnd>;

it('gives the room that is left to the last window', async () => {
  await render(
    page(
      <>
        <Panel label="First" />
        <Panel label="Last" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Last']);
});

it('gives it to the one above when the last window goes', async () => {
  let close = () => undefined as void;
  function Page() {
    const [isOpen, setIsOpen] = useState(true);
    close = () => setIsOpen(false);
    return page(
      <>
        <Panel label="First" />
        {isOpen && <Panel label="Last" />}
      </>,
    );
  }
  await render(<Page />);
  await act(async () => close());
  expect(ends()).toEqual(['First']);
});

it('lets a window ask for it, or never take it', async () => {
  await render(
    page(
      <>
        <Panel fills label="Write it down" />
        <Panel label="A list" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Write it down']);
  await screen.rerender(
    page(
      <>
        <Panel label="Before" />
        <Panel fills={false} label="Above the keys" />
      </>,
    ),
  );
  expect(ends()).toEqual(['Before']);
});

it('counts each column by itself, and nothing on a tab that is not showing', async () => {
  await render(
    page(
      <>
        <PageEnd own>
          <Panel label="Left" />
        </PageEnd>
        <PageEnd own>
          <Panel label="Right" />
        </PageEnd>
        <PageEnd off>
          <Panel label="Behind" />
        </PageEnd>
      </>,
    ),
  );
  expect(ends()).toEqual(['Left', 'Right']);
});

it('leaves out a window inside another one', async () => {
  await render(
    page(
      <Panel label="Outside">
        <Panel label="Inside">
          <Text>Words</Text>
        </Panel>
      </Panel>,
    ),
  );
  expect(screen.getAllByTestId('page-end')).toHaveLength(1);
});
