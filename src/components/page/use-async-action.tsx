/** For pages of Options with a button that takes a while, and a line that says how it went. */

import { useRef, useState } from 'react';

import { AppText } from '@/components/ui/app-text';

export type Message = { text: string; problem?: boolean };

/** Does one thing at a time, and says what came of it. `failed` gets the error, when it is a function. */
export function useAsyncAction(failed: string | ((error: unknown) => string)) {
  const [message, setMessage] = useState<Message | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const busy = useRef(false);
  async function run(action: () => Promise<Message | null>) {
    if (busy.current) return;
    busy.current = true;
    setIsWorking(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (error) {
      setMessage({ text: typeof failed === 'string' ? failed : failed(error), problem: true });
    } finally {
      busy.current = false;
      setIsWorking(false);
    }
  }
  return { message, isWorking, run };
}

/** What an action has to say when it is done, in red when it failed. */
export const ActionMessage = ({ message }: { message: Message | null }) =>
  message && (
    <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
      {message.text}
    </AppText>
  );
