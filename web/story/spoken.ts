import { TYPE_LINES } from '@/components/recap/year-card'
import { DNA_WORDS } from '@/features/recap/dna-eras'
import { yearTitle } from '@/features/recap/story-texts'
import type { Story } from '@/utils/api'

// Every part in one or two plain sentences, for screen readers: the big number, its line and what
// the chart shows. Said when the part comes (shell.tsx). Only numbers that are on the screen too.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MOODS = ['extreme fear', 'fear', 'neutral', 'greed', 'extreme greed']
const number = (value: number) => value.toLocaleString('en-US')
const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : (items[0] ?? ''))

export function spoken(part: string | null, story: Story | null, example: boolean): string {
  if (!part || !story) return ''
  const { first, activity, top, hold, age, dna, early, standing, card } = story
  if (part === 'first' && first) return `Your first trade of 2026: $${first.symbol} on ${MONTHS[first.month]} ${first.day}.`
  if (part === 'days' && activity)
    return `You traded on ${activity.activeDays} days, ${number(activity.trades)} trades in all. Your busiest day was ${MONTHS[activity.busiest.month]} ${activity.busiest.day} with ${number(activity.busiest.trades)} trades.`
  if (part === 'mood' && activity?.moodDays) return `Your active days by market mood: ${list(activity.moodDays.map((days, index) => `${days} in ${MOODS[index]}`))}.`
  if (part === 'guess') return 'Quick one: which token did you trade the most? Pick one, or go on to see the answer.'
  if (part === 'top' && top) return `You kept coming back to $${top.tokens[0].symbol}. The most traded tokens: ${list(top.tokens.map((token) => `$${token.symbol} with ${number(token.trades)} trades`))}.`
  if (part === 'hold' && hold) return `Your longest hold: $${hold.symbol} for ${hold.days} days.`
  if (part === 'age' && age) return `The tokens you traded launched around ${age.year} on average. The oldest is $${age.oldest.symbol} from ${age.oldest.year}, the youngest $${age.youngest.symbol} from ${age.youngest.year}.`
  if (part === 'dnaQuestion') return 'Next: your 2026 DNA, what your trades were made of.'
  if (part === 'dna' && dna && dna.total > 0)
    return `Your 2026 DNA: ${list([...dna.groups.map((share) => `${DNA_WORDS[share.group].name} ${Math.round((share.trades / dna.total) * 100)}%`), ...(dna.other > 0 ? [`other ${Math.round((dna.other / dna.total) * 100)}%`] : [])])} of your trades.`
  if (part === 'early' && early) return `$${early.symbol} grew from ${number(early.from)} holders to ${number(early.to)}.`
  if (part === 'standing' && standing) return `${standing.alive} of your ${standing.picks} picks still trade today.`
  if (part === 'pack') return 'A gold pack with your type inside. Go on to open it.'
  if (part === 'card' && card) return `Your year card, ${yearTitle(example)}: your type is ${TYPE_LINES[card.type].join(' ')}. ${number(activity?.trades ?? 0)} trades, ${card.tokens} tokens, busiest month ${MONTHS[card.busiestMonth]}.`
  return ''
}

// The story screens this wallet gets: the same rule as partsOf in mobile/app/story.tsx.
export const stepsOf = (story: Story | null) =>
  story ? [story.first, story.activity, story.top, story.hold, story.age, story.dna, story.early, story.standing, story.card].filter(Boolean).length : 0
