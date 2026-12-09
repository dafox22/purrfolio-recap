// DNA groups: maps one token to exactly one group from its Coingecko categories.
// Rules: docs/build-notes.md section 11 ("DNA groups"), with the order Foxy set on 9 Dec 2026:
// Cat coins, Memecoins, DePIN, AI agents, RWA, Gaming, Infrastructure, DeFi, Majors.
// The first group in that order that matches wins.
//
// Two category sources per token:
// - onchainTags: Token Info `categories` (GeckoTerminal tags, every token can have them)
// - coinCategories: `/coins/{id}` `categories` (only tokens with a coingecko_coin_id)

export const DNA_ORDER = ['cats', 'memes', 'depin', 'ai', 'rwa', 'gaming', 'infra', 'defi', 'majors'] as const

export type DnaGroup = (typeof DNA_ORDER)[number]

// 'other': no group matched, counts against the 70% rule.
// 'excluded': SOL, liquid staking tokens and stablecoins, left out before counting.
export type DnaResult = DnaGroup | 'other' | 'excluded'

export interface DnaTokenInput {
  address: string
  onchainTags?: string[]
  coinCategories?: string[]
  // True when tokens/multi returned launchpad details that point at pump.fun.
  fromPumpFunLaunchpad?: boolean
}

const SOL_MINTS = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'So11111111111111111111111111111111111111111', // native SOL placeholder
])

const norm = (value: string) => value.trim().toLowerCase()

function has(values: string[], ...names: string[]): boolean {
  const wanted = new Set(names.map(norm))
  return values.some((value) => wanted.has(value))
}

function some(values: string[], test: RegExp): boolean {
  return values.some((value) => test.test(value))
}

// Chain, fund and index categories say nothing about what a token is.
function isNoise(category: string): boolean {
  return /( ecosystem| portfolio| index)$/.test(category) || category === 'index' || category.startsWith('made in ')
}

export function isPumpFun(token: DnaTokenInput): boolean {
  const tags = (token.onchainTags ?? []).map(norm)
  const coin = (token.coinCategories ?? []).map(norm)
  return (
    token.fromPumpFunLaunchpad === true ||
    token.address.endsWith('pump') ||
    has(tags, 'pump fun', 'pump.fun') ||
    has(coin, 'pump.fun ecosystem', 'pump.fun creator')
  )
}

function isExcluded(address: string, coin: string[]): boolean {
  if (SOL_MINTS.has(address)) return true
  if (some(coin, /stablecoins?$/)) return true
  return has(coin, 'liquid staking tokens', 'liquid staked sol', 'liquid restaked sol', 'liquid restaking tokens')
}

const MATCHERS: Record<DnaGroup, (coin: string[], tags: string[], token: DnaTokenInput) => boolean> = {
  cats: (coin, tags) => has(coin, 'cat-themed') || has(tags, 'cat'),

  memes: (coin, tags, token) =>
    isPumpFun(token) ||
    some(coin, /(^|\s)memes?($|\s)/) ||
    some(coin, /[- ]themed( coins)?$/) ||
    has(coin, 'politifi', 'murad picks', 'memecoin nfts') ||
    has(tags, 'meme', 'dog', 'animal', 'frog', 'wojak', 'murad picks'),

  depin: (coin, tags) => has(coin, 'depin') || has(tags, 'depin'),

  ai: (coin, tags) =>
    has(
      coin,
      'ai agents',
      'ai agent launchpad',
      'ai applications',
      'ai framework',
      'artificial intelligence (ai)',
      'defai',
    ) || has(tags, 'ai', 'ai agents'),

  rwa: (coin, tags) =>
    has(coin, 'real world assets (rwa)', 'rwa protocol', 'rwafi', 'ondo tokenized assets', 'trading card rwa platform') ||
    some(coin, /^tokenized (?!btc$)/) ||
    some(coin, /tokenized (rstocks|pre-ipo assets)$/) ||
    some(coin, /stocks? ecosystem$/) ||
    has(tags, 'tokenized stocks', 'rwa'),

  gaming: (coin, tags) =>
    has(coin, 'gaming (gamefi)', 'on-chain gaming', 'play to earn', 'game studio') ||
    some(coin, /^gaming /) ||
    some(coin, / games$/) ||
    has(tags, 'gaming'),

  infra: (coin) =>
    has(
      coin,
      'infrastructure',
      'oracle',
      'bridge governance tokens',
      'cross-chain communication',
      'interoperability',
      'data availability',
    ),

  defi: (coin, tags) =>
    has(
      coin,
      'decentralized finance (defi)',
      'decentralized exchange (dex)',
      'dex aggregator',
      'automated market maker (amm)',
      'lending/borrowing protocols',
      'yield farming',
      'yield aggregator',
      'yield optimizer',
      'perpetuals',
      'derivatives',
      'options',
      'liquid staking governance tokens',
      'liquid restaking governance tokens',
    ) || has(tags, 'perpetuals platforms', 'defi'),

  majors: (coin) =>
    has(
      coin,
      'bridged wbtc',
      'bridged weth',
      'bridged wbnb',
      'bridged wavax',
      'bridged wsteth',
      'tokenized btc',
      'wrapped-tokens',
      'bridged-tokens',
    ),
}

export function classifyToken(token: DnaTokenInput): DnaResult {
  const allCoin = (token.coinCategories ?? []).map(norm)
  const tags = (token.onchainTags ?? []).map(norm)

  if (isExcluded(token.address, allCoin)) return 'excluded'

  // The stock ecosystems (xStocks and friends) are the one "ecosystem" kind that is a real signal.
  const coin = allCoin.filter((category) => !isNoise(category) || /stocks? ecosystem$/.test(category) || category.startsWith('pump.fun'))

  for (const group of DNA_ORDER) {
    if (MATCHERS[group](coin, tags, token)) return group
  }
  return 'other'
}
