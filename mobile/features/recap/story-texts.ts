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

type HoldData = NonNullable<Story['hold']>

// Screen 4, the longest hold. The recap only sees the trades of the year of 5 dollars or more: a
// sale in small pieces, a transfer or a bag from last year is not seen (metrics check, N2 and
// N5). So the screen does not say the token is still held: `held` only means that no sale of all
// of it was seen.

// The gold line on top. `disc`: a long hold with no sale seen, the one with the "since" disc.
export const holdVoice = (disc: boolean): string => (disc ? 'your longest hold' : 'the longest you held on was')

// The month chart. `from` and `to` are the first and the last day in words, like "Jan 1".
// - end: the two lines of the label at the end of the gold, small capitals and the value.
// - label: what a screen reader says for the chart.
export function holdChartTexts(hold: Pick<HoldData, 'symbol' | 'held'>, from: string, to: string): { end: [string, string]; label: string } {
  return {
    end: hold.held ? ['Still', 'holding?'] : ['Sold', to],
    label: `The twelve months of 2026. Gold from ${from}, the day you bought $${hold.symbol}, to ${hold.held ? 'today: no full sale was seen' : `${to}, the day you sold it`}.`,
  }
}

// The line under a Diamond Paw card. It no longer ends in "and never let go", for the same reason.
export function diamondLine(why: { symbol?: string | null; days?: number }): string {
  return `you held ${why.symbol ? `$${why.symbol}` : 'one token'} for ${why.days} days`
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// A moment (ms) as a day on the phone's calendar, like "Dec 14".
export function shortDay(ms: number): string {
  const date = new Date(ms)
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`
}

// The text of "Not much data". It says what a trade is here (trades under 5 dollars are not
// counted, metrics check N3) and up to which day the wallets were read (N10: a wallet is read
// once in the year). `readAt`: ms, from the server; without it that sentence is left out.
// Two short lines since build 8 (Foxy, 14 Dec: "too much text"). `example`: the example wallet
// is still offered, so the second line names it too.
// `more`: wallets can be added. Without a Seeker Genesis Token there is only the wallet of the sign
// in (Foxy, 15 Dec), so the text does not ask for another one.
export function gateText(readAt: number | null | undefined, example = true, more = true): string {
  const until = typeof readAt === 'number' && Number.isFinite(readAt) && readAt > 0 ? ` Counted until ${shortDay(readAt)}.` : ''
  const next = more
    ? example
      ? 'Add another wallet or try a real one.'
      : 'Add another wallet you used this year.'
    : example
      ? 'Try a real one, or sign in with a wallet you used this year.'
      : 'Sign in with a wallet you used this year.'
  return `A recap needs 10 trades of $5+ on 5 days in 2026.${until}\n\n${next}`
}

// The title of the year card, on screen and shared. With the example wallet on the list the
// trades are not only the user's own (UI check L6, 14 Dec).
export function yearTitle(example: boolean): string {
  return example ? 'an example 2026' : 'my 2026 on Solana'
}
