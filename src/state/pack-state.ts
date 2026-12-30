/** How far something the player downloads is, such as a voice. The same on every device. */

export type PackState =
  | { kind: 'absent' }
  | { kind: 'loading'; fraction: number }
  /** It has arrived, and the phone gets it ready to use. */
  | { kind: 'preparing' }
  /** `opening` when it arrived whole, but the phone couldn't get it ready. */
  | { kind: 'failed'; at: 'download' | 'opening'; reason: string }
  | { kind: 'ready' };
