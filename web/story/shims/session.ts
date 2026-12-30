import { useVisit } from '../visit'

// Stands in for the app's session: nobody signs in on the website. The pasted wallet is the one
// wallet of the recap. There is no token: the screens then ask the server for nothing on their own.
export const MAX_WALLETS = 1

export function useSession() {
  const { wallet, name, example } = useVisit()
  return {
    ready: true,
    signedIn: !example,
    token: null as string | null,
    address: wallet as string | null,
    name,
    wallets: [wallet],
    hasExample: example,
    example,
  }
}

export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`
