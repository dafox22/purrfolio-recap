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

type DnaData = NonNullable<Story['dna']>

// Screen 6, the gold line on top. `eras` is the eras line of the year when it had some (it goes
// first, as before). "Most" is only said of half the trades or more: with 38 percent it was not
// true (metrics check, N9).
export function dnaVoice(dna: Pick<DnaData, 'mixed' | 'groups' | 'total'>, eras: string | null): string {
  if (dna.mixed) return 'you tried a bit of everything'
  if (eras) return eras
  const share = dna.total > 0 ? (dna.groups[0]?.trades ?? 0) / dna.total : 0
  return share >= 0.5 ? 'most of your trades went to' : 'your biggest group was'
}

// The line under a Loaf card. Loaf is the type of everyone no rule fits, so it only says "calm"
// to a wallet with few active days (metrics check, N4: a wallet with 300 trades on 202 days was
// told "a calm year"). The steps are those of the warm line on the days screen.
// Without the number of days it says the line that claims the least.
export function loafLine(activeDays: number | null | undefined): string {
  if (typeof activeDays !== 'number') return 'no single habit ruled your year'
  if (activeDays < 75) return 'a calm year, loaves know how to wait'
  if (activeDays <= 200) return 'no single habit ruled your year'
  return 'always around, never one habit'
}
