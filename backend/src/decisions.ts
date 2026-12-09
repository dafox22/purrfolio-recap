// Turns raw trade rows into decisions: what the wallet chose to sell and to buy.
// Rules from the build prompt (section 4) and the endpoint check (docs/research/wallet-trades.md):
// - rows with the same tx_hash are one swap. Per transaction, add up what left the wallet and what
//   came in per token. Tokens that cancel out were only the route.
// - SOL, wSOL and liquid staking tokens are one bucket; a move inside the bucket is no decision
// - a stablecoin to stablecoin swap is no decision
// - under $5 is dust
// - fills not signed by the wallet itself (DCA, limit orders) are merged into one "plan"

import type { Trade } from './trades.ts'

export type TokenKind = 'sol' | 'stable' | 'token'
export type DecisionType = 'buy' | 'sell' | 'swap' | 'base'

export interface Leg {
  token: string
  amount: number
  usd: number
}

export interface Decision {
  wallet: string
  // UNIX seconds. For a plan: its first fill.
  time: number
  // buy: SOL or a stablecoin into a token. sell: a token into SOL or a stablecoin.
  // swap: a token into another token. base: between SOL and a stablecoin.
  type: DecisionType
  sold: Leg[]
  bought: Leg[]
  usd: number
  // True for a DCA or a limit order: signed by a keeper, merged from one or more fills.
  plan: boolean
  fills: number
  // Coingecko flagged a row of it as anomalous: its dollar size is not to be trusted.
  anomalous: boolean
}

export const DUST_USD = 5
// Fills of one plan are at most this far apart. A weekly DCA stays one plan.
const PLAN_GAP_SECONDS = 8 * 24 * 60 * 60
// A token whose in and out differ by less than this share was only the route.
const ROUTE_TOLERANCE = 0.001

interface Net {
  wallet: string
  time: number
  own: boolean
  sold: Leg[]
  bought: Leg[]
  anomalous: boolean
}

export function toDecisions(trades: Trade[], kindOf: (token: string) => TokenKind): Decision[] {
  // 1. One net result per wallet and transaction.
  const groups = new Map<string, Trade[]>()
  for (const trade of trades) {
    const key = `${trade.wallet}|${trade.txHash}`
    const group = groups.get(key)
    if (group) group.push(trade)
    else groups.set(key, [trade])
  }
  const nets: Net[] = []
  for (const rows of groups.values()) {
    const net = netOf(rows)
    if (net) nets.push(net)
  }
  nets.sort((a, b) => a.time - b.time)

  // 2. Own transactions are decisions. Keeper fills are merged into plans.
  const decisions: Decision[] = []
  const openPlans = new Map<string, Decision>()
  for (const net of nets) {
    const type = typeOf(net, kindOf)
    if (!type) continue
    const decision: Decision = {
      wallet: net.wallet,
      time: net.time,
      type,
      sold: net.sold,
      bought: net.bought,
      usd: sizeOf(net),
      plan: !net.own,
      fills: 1,
      anomalous: net.anomalous,
    }
    if (net.own) {
      decisions.push(decision)
      continue
    }
    const key = `${net.wallet}|${tokens(net.sold)}>${tokens(net.bought)}`
    const plan = openPlans.get(key)
    if (plan && net.time - lastFill.get(plan)! <= PLAN_GAP_SECONDS) {
      mergeLegs(plan.sold, net.sold)
      mergeLegs(plan.bought, net.bought)
      plan.usd += decision.usd
      plan.fills++
      plan.anomalous ||= net.anomalous
      lastFill.set(plan, net.time)
    } else {
      openPlans.set(key, decision)
      lastFill.set(decision, net.time)
      decisions.push(decision)
    }
  }

  // 3. Dust goes last, so a plan of many small fills is judged as a whole.
  return decisions.filter((decision) => decision.anomalous || decision.usd >= DUST_USD).sort((a, b) => a.time - b.time)
}

const lastFill = new WeakMap<Decision, number>()

function netOf(rows: Trade[]): Net | null {
  const flow = new Map<string, { net: number; gross: number; price: number }>()
  const touch = (token: string) => {
    let entry = flow.get(token)
    if (!entry) flow.set(token, (entry = { net: 0, gross: 0, price: 0 }))
    return entry
  }
  for (const row of rows) {
    const out = touch(row.fromToken)
    out.net -= row.fromAmount
    out.gross += row.fromAmount
    if (Number.isFinite(row.fromPrice) && row.fromPrice > 0) out.price = row.fromPrice
    const into = touch(row.toToken)
    into.net += row.toAmount
    into.gross += row.toAmount
    if (Number.isFinite(row.toPrice) && row.toPrice > 0) into.price = row.toPrice
  }
  const sold: Leg[] = []
  const bought: Leg[] = []
  for (const [token, entry] of flow) {
    if (Math.abs(entry.net) <= entry.gross * ROUTE_TOLERANCE) continue
    const amount = Math.abs(entry.net)
    const leg = { token, amount, usd: amount * entry.price }
    if (entry.net < 0) sold.push(leg)
    else bought.push(leg)
  }
  if (sold.length === 0 || bought.length === 0) return null
  const first = rows[0]
  return {
    wallet: first.wallet,
    time: Math.min(...rows.map((row) => row.time)),
    own: rows.every((row) => row.signer === row.wallet),
    sold,
    bought,
    anomalous: rows.some((row) => row.anomalous),
  }
}

function typeOf(net: Net, kindOf: (token: string) => TokenKind): DecisionType | null {
  const soldKinds = new Set(net.sold.map((leg) => kindOf(leg.token)))
  const boughtKinds = new Set(net.bought.map((leg) => kindOf(leg.token)))
  const soldToken = soldKinds.has('token')
  const boughtToken = boughtKinds.has('token')
  if (soldToken && boughtToken) return 'swap'
  if (boughtToken) return 'buy'
  if (soldToken) return 'sell'
  // Only SOL and stablecoins are left. Inside one bucket it is a staking move or a stable swap.
  const kinds = new Set([...soldKinds, ...boughtKinds])
  return kinds.size > 1 ? 'base' : null
}

// The dollar size is what was given. When that has no price, what was received.
function sizeOf(net: Net): number {
  const given = net.sold.reduce((sum, leg) => sum + leg.usd, 0)
  return given > 0 ? given : net.bought.reduce((sum, leg) => sum + leg.usd, 0)
}

function tokens(legs: Leg[]): string {
  return legs
    .map((leg) => leg.token)
    .sort()
    .join('+')
}

function mergeLegs(into: Leg[], more: Leg[]) {
  for (const leg of more) {
    const same = into.find((item) => item.token === leg.token)
    if (same) {
      same.amount += leg.amount
      same.usd += leg.usd
    } else {
      into.push({ ...leg })
    }
  }
}
