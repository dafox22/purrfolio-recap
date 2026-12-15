import AsyncStorage from '@react-native-async-storage/async-storage'
import { SeekerConnectError } from '@solana-mobile/seeker-connect-react-native'
import { act, fireEvent, waitFor } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Opener from '@/app/index'
import { SCREEN_LEAVE_MS } from '@/components/recap/screen'
import { SessionProvider } from '@/features/session/session-provider'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'
import { api } from '@/utils/api'

// The opener (app/index.tsx) with the real session: only the wallet, the server and the router
// are stand-ins. A test file in app/ would be a route, so it lives here.

const wallet = vi.hoisted(() => ({ current: null as ReturnType<typeof createSeekerWalletMock> | null }))
// One navigation object for every render, as in the app: useLeave listens to it in an effect.
const router = vi.hoisted(() => ({ push: vi.fn(), navigation: { addListener: () => () => {} } }))

vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))
vi.mock('expo-router', () => ({
  useRouter: () => router,
  useLocalSearchParams: () => ({}),
  useNavigation: () => router.navigation,
}))
// The Reanimated preset of vitest-native has no cubicBezier (CSS animation easing, constants/theme.ts).
vi.mock('react-native-reanimated', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native-reanimated')>()),
  cubicBezier: () => 'ease-out',
}))
// The account label read after the sign in (session-provider.tsx, currentLabel): none here.
vi.mock('@solana-mobile/seeker-connect-react-native', async (importOriginal) => {
  const real = await importOriginal<typeof import('@solana-mobile/seeker-connect-react-native')>()
  return { ...real, SeekerConnect: { ...real.SeekerConnect, restore: () => Promise.resolve(null) } }
})

const KEY = 'recap-session-v1'

async function open(stored: Record<string, unknown> | null = null) {
  await AsyncStorage.clear()
  if (stored) {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        token: 't',
        expiresAt: Date.now() + 60_000,
        address: TEST_ADDRESS,
        name: null,
        extraWallets: [],
        mainSkipped: false,
        seeker: true,
        ...stored,
      }),
    )
  }
  const screen = await renderWithProviders(
    <SessionProvider>
      <Opener />
    </SessionProvider>,
  )
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: /Sign in with wallet|Open my Recap/ }).props.accessibilityState,
    ).toMatchObject({ disabled: false }),
  )
  return screen
}

// Longer than the leave animation of the opener: a push it would make has happened by then.
const afterLeave = () => act(() => new Promise((resolve) => setTimeout(resolve, SCREEN_LEAVE_MS + 100)))

describe('the opener', () => {
  beforeEach(() => {
    router.push.mockReset()
    const mock = createSeekerWalletMock()
    mock.signIn.mockResolvedValue({
      address: TEST_ADDRESS,
      signedMessage: new Uint8Array([1]),
      signature: new Uint8Array([2]),
    })
    wallet.current = mock
    vi.spyOn(api, 'challenge').mockResolvedValue({
      domain: 'recap.purrfolioapp.com',
      uri: 'https://recap.purrfolioapp.com',
      statement: 's',
      nonce: 'n',
      issuedAt: '2026-12-15T00:00:00Z',
    } as never)
    vi.spyOn(api, 'verify').mockResolvedValue({
      address: TEST_ADDRESS,
      token: 'token',
      expiresAt: Date.now() + 60_000,
      seeker: true,
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('a good sign in stays on the opener and shows the signed in state (build 14)', async () => {
    const screen = await open()
    await fireEvent.press(screen.getByRole('button', { name: /Sign in with wallet/ }))
    const openButton = await screen.findByRole('button', { name: /Open my Recap/ })
    expect(screen.getByText('Add more wallets')).toBeTruthy()
    expect(screen.queryByText('See an example Recap')).toBeNull()
    // The busy state ended with the sign in.
    expect(openButton.props.accessibilityState).toMatchObject({ busy: false })
    await afterLeave()
    expect(router.push).not.toHaveBeenCalled()

    // The recap loads only when "Open my Recap" is tapped.
    await fireEvent.press(openButton)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/loading'))
  })

  it('a cancelled sign in shows the problem line and goes nowhere', async () => {
    wallet.current!.signIn.mockRejectedValue(new SeekerConnectError('cancelled' as never, 'cancelled'))
    const screen = await open()
    await fireEvent.press(screen.getByRole('button', { name: /Sign in with wallet/ }))
    expect(await screen.findByText('Sign in was cancelled. Tap to try again.')).toBeTruthy()
    const button = screen.getByRole('button', { name: /Sign in with wallet/ })
    expect(button.props.accessibilityState).toMatchObject({ busy: false })
    await afterLeave()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('"Open my Recap" for a user signed in before opens the loading screen', async () => {
    const screen = await open({})
    await fireEvent.press(screen.getByRole('button', { name: /Open my Recap/ }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/loading'))
  })

  it('"Open my Recap" with no wallet left opens the wallet list', async () => {
    const screen = await open({ mainSkipped: true })
    await fireEvent.press(screen.getByRole('button', { name: /Open my Recap/ }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/wallets'))
  })

  it('"See an example Recap" still opens the loading screen without a sign in', async () => {
    const screen = await open()
    await fireEvent.press(screen.getByText('See an example Recap'))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/loading'))
    expect(wallet.current!.signIn).not.toHaveBeenCalled()
  })
})
