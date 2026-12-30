// Stands in for mobile/constants/app-config.ts, which also sets up the wallet connection of the
// app. The same words and links; the website needs no wallet.
const website = 'https://recap.purrfolioapp.com'
export const AppConfig = {
  host: 'recap.purrfolioapp.com',
  website,
  legal: { terms: `${website}/terms.html`, privacy: `${website}/privacy.html` },
  attribution: { text: 'Powered by Coingecko', url: 'https://www.coingecko.com/en/api' },
  shareLink: website,
}
