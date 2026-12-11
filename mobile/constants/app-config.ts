import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaLocalnet,
  createSolanaMainnet,
  createSolanaTestnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  static website = 'https://purrfolioapp.com'
  // What the wallet shows in its connect and sign in sheet. The name is the app's name in the
  // dApp Store, "Recap" (the store's review of 11 Dec asked for it; it was "Purrfolio Recap").
  // The Seeker wallet shows the host of `uri` too, and the server's sign in message names the
  // same host (SIGN_IN_DOMAIN in the backend): change both together.
  static identity: DappIdentity = { name: 'Recap', uri: AppConfig.website }

  // The Recap terms of use and privacy page on the website. The opener links to both. Their text
  // is kept in docs/legal/recap-web-prompt.md.
  static legal = { terms: `${AppConfig.website}/recap-terms.html`, privacy: `${AppConfig.website}/recap-privacy.html` }

  // Coingecko attribution, the same text everywhere it is shown. A tap opens the link.
  static attribution = { text: 'Powered by Coingecko', url: 'https://www.coingecko.com/en/api' }

  // "Copy link" in the share sheet. It will be the launch post on X; until that post exists it
  // is the Purrfolio website.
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
