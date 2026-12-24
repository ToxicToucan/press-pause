/** What a report says about the app and the phone. Nothing here may ever come from the journal. */
export type ReportFacts = {
  app: string;
  version: string;
  /** Null in Expo Go and the browser, which have no build of their own. */
  build: string | null;
  /** The name people know, such as "iPhone Duo". */
  phone: string | null;
  /** Apple's own code. It still tells which phone it is when the name is too new to be known. */
  phoneCode: string | null;
  system: string | null;
  systemVersion: string | null;
  /** In points. */
  screen: { width: number; height: number };
  /** 1 is the phone's normal text size. */
  textSize: number;
  journalFormat: number;
};

/** One fact on each line, in the order they are shown and sent. */
export function reportLines(facts: ReportFacts): { label: string; value: string }[] {
  const { version, build, phone, phoneCode, system, systemVersion, screen } = facts;
  const phoneName = phone && phoneCode ? `${phone} (${phoneCode})` : (phone ?? phoneCode);
  return [
    { label: facts.app, value: build ? `${version} (${build})` : version },
    { label: 'Phone', value: phoneName ?? 'Unknown' },
    { label: 'System', value: [system, systemVersion].filter(Boolean).join(' ') || 'Unknown' },
    { label: 'Screen', value: `${Math.round(screen.width)} x ${Math.round(screen.height)}` },
    { label: 'Text size', value: `${Math.round(facts.textSize * 100)}%` },
    { label: 'Journal format', value: String(facts.journalFormat) },
  ];
}

/** The whole report: what the player typed for it, then the facts. */
export function writeReport(facts: ReportFacts, words: string): string {
  const lines = reportLines(facts).map(({ label, value }) => `${label}: ${value}`);
  return [words.trim(), lines.join('\n')].filter(Boolean).join('\n\n');
}

/** Opens a new email with the report in it. The player still has to send it. */
export function reportEmailLink(address: string, facts: ReportFacts, words: string): string {
  const subject = `Problem with ${facts.app} ${reportLines(facts)[0].value}`;
  // Mail wants its line ends in the long form.
  const body = writeReport(facts, words).replace(/\r?\n/g, '\r\n');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
