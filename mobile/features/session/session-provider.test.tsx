import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react-native'
import { Text } from 'react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppConfig } from '@/constants/app-config'
import { useRecapJob } from '@/features/recap/use-recap-job'
import { SessionProvider, useSession } from '@/features/session/session-provider'
import { createSeekerWalletMock, renderWithProviders, TEST_ADDRESS } from '@/test/test-utils'
import { api, ApiError } from '@/utils/api'

const wallet = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('@/components/seeker-wallet-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/seeker-wallet-provider')>()),
  useSeekerWallet: () => wallet.current,
}))

const KEY = 'recap-session-v1'
const OTHER = 'So11111111111111111111111111111111111111112'
const THIRD = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const EXAMPLE = AppConfig.exampleWallet

let session: ReturnType<typeof useSession>
function Probe() {
  session = useSession()
  return <Text>{session.ready ? 'ready' : 'reading'}</Text>
}

async function open(stored: Record<string, unknown> | null) {
  await AsyncStorage.clear()
  if (stored) {
    await AsyncStorage.setItem(KEY, JSON.stringify({ token: 't', expiresAt: Date.now() + 60_000, address: TEST_ADDRESS, name: null, extraWallets: [], mainSkipped: false, seeker: null, ...stored }))
  }
  const screen = await renderWithProviders(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  )
  await screen.findByText('ready')
  return screen
}

describe('the session', () => {
  beforeEach(() => {
    const mock = createSeekerWalletMock()
    mock.disconnect.mockResolvedValue(undefined)
    wallet.current = mock
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('the example Recap needs no sign in, and is nothing a signed in user can be in', async () => {
    await open(null)
    expect(session.example).toBe(false)
    await act(async () => session.openExample())
    expect(session).toMatchObject({ example: true, signedIn: false, hasExample: true, wallets: [EXAMPLE], token: null })
  })

  it('a signed in user is never in the example Recap', async () => {
    await open({ seeker: true })
    await act(async () => session.openExample())
    expect(session).toMatchObject({ example: false, signedIn: true, hasExample: false, wallets: [TEST_ADDRESS] })
  })

  it('not known at sign in: nothing can be added, then the answer comes and it can', async () => {
    const seeker = vi.spyOn(api, 'seeker').mockResolvedValue({ seeker: true })
    let answer: (value: { seeker: boolean | null }) => void = () => {}
    seeker.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await open({})
    expect(session.checkingSeeker).toBe(true)
    let added: string | undefined
    await act(async () => void (added = session.addWallet(OTHER)))
    expect(added).toBe('full')
    await act(async () => answer({ seeker: true }))
    await waitFor(() => expect(session.checkingSeeker).toBe(false))
    expect(session.maxWallets).toBe(10)
    await act(async () => void (added = session.addWallet(OTHER)))
    expect(added).toBe('added')
    expect(session.wallets).toEqual([TEST_ADDRESS, OTHER])
  })

  it('no Seeker Genesis Token after all: the pasted wallets go, the example wallet stays', async () => {
    vi.spyOn(api, 'seeker').mockResolvedValue({ seeker: false })
    await open({ extraWallets: [OTHER, EXAMPLE] })
    await waitFor(() => expect(session.checkingSeeker).toBe(false))
    expect(session.wallets).toEqual([TEST_ADDRESS, EXAMPLE])
    expect(`${session.walletCount} of ${session.maxWallets}`).toBe('2 of 2')
    expect(JSON.parse((await AsyncStorage.getItem(KEY))!)).toMatchObject({ seeker: false, extraWallets: [EXAMPLE] })
  })

  it('a wallet added before the new rule stays: 2 of 2, and no third one', async () => {
    const seeker = vi.spyOn(api, 'seeker')
    await open({ seeker: false, extraWallets: [OTHER] })
    expect(seeker).not.toHaveBeenCalled()
    expect(`${session.walletCount} of ${session.maxWallets}`).toBe('2 of 2')
    let added: string | undefined
    await act(async () => void (added = session.addWallet(THIRD)))
    expect(added).toBe('full')
  })

  it('a sign out takes the pasted wallets off the phone, an expired session keeps them', async () => {
    await open({ seeker: true, extraWallets: [OTHER] })
    await act(async () => session.signOut({ expired: true }))
    expect(session).toMatchObject({ signedIn: false, extraWallets: [OTHER] })
    await open({ seeker: true, extraWallets: [OTHER] })
    await act(async () => session.signOut())
    expect(session).toMatchObject({ signedIn: false, extraWallets: [] })
  })
})

describe('the recap job', () => {
  let view: ReturnType<typeof useRecapJob>
  function Job({ example }: { example: boolean }) {
    view = useRecapJob(example ? null : 't', [EXAMPLE], true, example ? null : TEST_ADDRESS, example)
    return null
  }
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('the example is asked for without a token, and nothing of it is kept on the phone', async () => {
    await AsyncStorage.clear()
    const sol = { year: 2026, points: [1, 2], highMonth: 0, lowMonth: 1 }
    const example = vi.spyOn(api, 'example').mockResolvedValue({ jobId: 'j', status: 'ready', wallets: 1, story: { version: 1 } as never, sol })
    const start = vi.spyOn(api, 'startRecap')
    // The test client drops data nobody watches at once, so what was put there is looked at instead.
    const put = vi.spyOn(QueryClient.prototype, 'setQueryData')
    await renderWithProviders(<Job example />)
    await waitFor(() => expect(view.outcome).toBe('ready'))
    expect(example).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
    expect(put).toHaveBeenCalledWith(['sol-year'], sol)
    expect(await AsyncStorage.getAllKeys()).toEqual([])
  })

  it('a Seeker Genesis Token that is not checked yet is waited for, not a refusal', async () => {
    vi.spyOn(api, 'startRecap').mockRejectedValue(new ApiError(503, 'not yet', 'seeker'))
    await renderWithProviders(<Job example={false} />)
    await waitFor(() => expect(view.checkingSeeker).toBe(true))
    expect(view).toMatchObject({ refused: null, retrying: true, offline: false })
  })
})
