import type { Story } from '@/utils/api'

// The words of the story that depend on the data. They live here, away from the drawing, so a
// test can read every variant without a phone (wording by Foxy, 14 Dec, after the metrics check).

const number = (value: number) => value.toLocaleString('en-US')

type EarlyData = NonNullable<Story['early']>

// Screen 7, "You were early". The server says which situation it is (backend/src/story-early.ts):
// - early: bought before the crowd. The only one that makes a Scout card.
// - wave: the token grew, but the buy was not that early.
// - had: the wallets held the token before they first bought it. No growth disc, no "You" dot.
// A story from before the server said so is "early".
export function earlyTexts(early: Pick<EarlyData, 'kind' | 'from' | 'to'>): { voice: string; warm: string; line: string; disc: boolean } {
  if (early.kind === 'wave') {
    return { voice: 'you were there as it grew', warm: 'Not first, but not late either.', line: `from about ${number(early.from)} holders to ${number(early.to)}`, disc: true }
  }
  if (early.kind === 'had') {
    return { voice: 'you already had', warm: 'It found you before you bought it.', line: `${number(early.to)} holders today`, disc: false }
  }
  return { voice: 'you got in early on', warm: 'You saw it before the crowd did.', line: `from ${number(early.from)} holders to ${number(early.to)}`, disc: true }
}
