import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  createSolanaTestnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  // Recap's own host. purrfolioapp.com belongs to the Purrfolio app (its assetlinks.json names only
  // that app), and the dApp Store refused Recap twice because the wallet showed it (14 Dec).
  // recap.purrfolioapp.com has an assetlinks.json for this package and signing key. With it Recap
  // passed and is live in the dApp Store as "2026 Recap by Purrfolio".
  static host = 'recap.purrfolioapp.com'
  static website = `https://${AppConfig.host}`
  // What the wallet shows in its connect and sign in sheet. The Seeker wallet does not show the
  // name: its "Application" row shows the icon and the host of `uri`. The name is the app's name
  // in the dApp Store all the same. The icon path is relative to `uri`: the 192 px PNG of the
  // website, because with `favicon.ico` the wallet showed a globe (14 Dec). The sign in message
  // names the same host (api.challenge sends it, SIGN_IN_DOMAINS in the backend): change both
  // together.
  static identity: DappIdentity = { name: 'Recap', uri: AppConfig.website, icon: 'icon.png' }

  // The Recap terms of use and privacy page on its website. The opener links to both. Their text
  // is kept in docs/legal/recap-web-prompt.md.
  static legal = { terms: `${AppConfig.website}/terms.html`, privacy: `${AppConfig.website}/privacy.html` }

  // Coingecko attribution, the same text everywhere it is shown. A tap opens the link.
  static attribution = { text: 'Powered by Coingecko', url: 'https://www.coingecko.com/en/api' }

  // The wallet behind "Try a real example wallet" on "Not much data" (14 Dec), for a judge or a
  // visitor whose own wallet has no 2026 trades. A real wallet picked at random from recent Solana
  // traders, with no name attached, trading from January to December, and checked to give every
  // story screen (14 Dec: 201 trades on 182 days). Its trades are real data; the app says it is a
  // random pick and not a recommendation.
  static exampleWallet = 'AdcvkciZKEn3KtmVhohqfT5njJ9p3PFTubz1VXpJ8XfB'

  // "Copy link" in the share sheet. It will be the launch post on X; until that post exists it
  // is Recap's website (Foxy, 14 Dec; before that the Purrfolio website).
  static shareLink = AppConfig.website

  // The Purrfolio app in the Solana dApp Store. "Open Purrfolio" opens the app when it is
  // installed, otherwise its store page.
  static purrfolio = {
    packageName: 'app.purrfolio.native',
    storeUrl: 'solanadappstore://details?id=app.purrfolio.native',
  }
  // Mainnet first: the recap reads mainnet history and sign in is a mainnet message signature.
  static networks: SolanaCluster[] = [
    createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' }),
    createSolanaDevnet({ url: 'https://api.devnet.solana.com' }),
    createSolanaLocalnet({ url: 'http://localhost:8899' }),
    createSolanaTestnet({ url: 'https://api.testnet.solana.com' }),
  ]
}
