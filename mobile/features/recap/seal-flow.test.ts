import { describe, expect, it, vi } from 'vitest'
import { ERROR_WAIT_MS, runSeal, SENT_WAIT_MS, settle, type SealRun } from '@/features/recap/seal-flow'

// A clock that only moves when the flow waits.
function fakeClock() {
  let time = 0
  return { now: () => time, wait: async (ms: number) => void (time += ms), waited: () => time }
}

type Answer = { status: 'sealed' | 'pending' | 'expired' | 'failed'; signature?: string } | Error

// The backend: `answers` are what confirm says, one per call. The last one repeats.
function setup(answers: Answer[], more: Partial<SealRun> = {}) {
  const clock = fakeClock()
  let call = 0
  const confirm = vi.fn(async () => {
    const answer = answers[Math.min(call++, answers.length - 1)]
    if (answer instanceof Error) throw answer
    return answer
  })
  const prepare = vi.fn(async () => ({ transaction: 'dHg=', ticket: 'ticket-1' }))
  const send = vi.fn(async () => 'sent')
  const onSealing = vi.fn()
  const run: SealRun = { goal: 'Try DeFi', before: null, prepare, confirm, send, onSealing, clock, ...more }
  return { run, clock, confirm, prepare, send, onSealing }
}

const walletSays = (code: string) => async () => {
  throw Object.assign(new Error(code), { code })
}
const serverSays = (status: number) => Object.assign(new Error('http'), { status })

describe('sealing a goal', () => {
  it('is sealed when the wallet sent it and the backend saw it land', async () => {
    const { run, send, onSealing } = setup([{ status: 'pending' }, { status: 'pending' }, { status: 'sealed', signature: 'sig' }])
    expect(await runSeal(run)).toEqual({ sealed: { goal: 'Try DeFi', signature: 'sig' }, error: null, open: null })
    expect(send).toHaveBeenCalledWith('dHg=')
    expect(onSealing).toHaveBeenCalledTimes(1)
  })

  it.each(['cancelled', 'request-declined', 'authorization-declined'])('a wallet that was closed (%s) asks the backend nothing and keeps nothing open', async (code) => {
    const { run, confirm, onSealing } = setup([{ status: 'pending' }], { send: walletSays(code) })
    expect(await runSeal(run)).toEqual({ sealed: null, error: 'closed', open: null })
    expect(confirm).not.toHaveBeenCalled()
    expect(onSealing).not.toHaveBeenCalled()
  })

  it('a wallet error with nothing on Solana is a failure, and the ticket is kept for one more look', async () => {
    const { run, clock, onSealing } = setup([{ status: 'pending' }], { send: walletSays('wallet-error') })
    expect(await runSeal(run)).toEqual({ sealed: null, error: 'failed', open: { ticket: 'ticket-1', goal: 'Try DeFi' } })
    expect(clock.waited()).toBeLessThanOrEqual(ERROR_WAIT_MS)
    expect(onSealing).not.toHaveBeenCalled()
  })

  it('the Seed Vault wallet closed (its session broke off, nothing on Solana) reads as closed, after a short look', async () => {
    const { run, clock, confirm, onSealing } = setup([{ status: 'pending' }], { send: walletSays('session-closed') })
    expect(await runSeal(run)).toEqual({ sealed: null, error: 'closed', open: { ticket: 'ticket-1', goal: 'Try DeFi' } })
    expect(confirm).toHaveBeenCalled()
    expect(clock.waited()).toBeLessThanOrEqual(ERROR_WAIT_MS)
    expect(onSealing).not.toHaveBeenCalled()
  })

  it('a wallet session that broke off after sending still counts when the transaction landed', async () => {
    const { run } = setup([{ status: 'pending' }, { status: 'sealed', signature: 'sig' }], { send: walletSays('session-closed') })
    expect((await runSeal(run)).sealed).toEqual({ goal: 'Try DeFi', signature: 'sig' })
  })

  it('no network after a wallet error is a failure after a short look', async () => {
    const { run, clock } = setup([serverSays(0)], { send: walletSays('wallet-error') })
    expect((await runSeal(run)).error).toBe('failed')
    expect(clock.waited()).toBeLessThanOrEqual(ERROR_WAIT_MS)
  })

  it.each(['expired', 'failed'] as const)('a transaction that %s is a failure with nothing left open', async (status) => {
    const { run } = setup([{ status: 'pending' }, { status }])
    expect(await runSeal(run)).toEqual({ sealed: null, error: 'failed', open: null })
  })

  it('a sent transaction nobody can find for two minutes is slow, not failed', async () => {
    const { run, clock } = setup([{ status: 'pending' }])
    expect(await runSeal(run)).toEqual({ sealed: null, error: 'slow', open: { ticket: 'ticket-1', goal: 'Try DeFi' } })
    expect(clock.waited()).toBeLessThanOrEqual(SENT_WAIT_MS)
    expect(clock.waited()).toBeGreaterThan(SENT_WAIT_MS - 5000)
  })

  it('an empty fee payer and a wallet that has sealed before are told apart, and never open the wallet', async () => {
    const empty = setup([{ status: 'pending' }], { prepare: async () => Promise.reject(Object.assign(serverSays(503), { reason: 'empty' })) })
    expect(await runSeal(empty.run)).toEqual({ sealed: null, error: 'empty', open: null })
    expect(empty.send).not.toHaveBeenCalled()
    const taken = setup([{ status: 'pending' }], { prepare: async () => Promise.reject(serverSays(409)) })
    expect(await runSeal(taken.run)).toEqual({ sealed: null, error: 'taken', open: null })
    expect(taken.send).not.toHaveBeenCalled()
  })

  it('the limit of tries and other refusals of the backend never open the wallet', async () => {
    const limit = setup([{ status: 'pending' }], { prepare: async () => Promise.reject(serverSays(429)) })
    expect(await runSeal(limit.run)).toEqual({ sealed: null, error: 'limit', open: null })
    expect(limit.send).not.toHaveBeenCalled()
    // 423: the last try of this wallet is still open, with another goal (UI check T6).
    const busy = setup([{ status: 'pending' }], { prepare: async () => Promise.reject(serverSays(423)) })
    expect((await runSeal(busy.run)).error).toBe('busy')
    expect(busy.send).not.toHaveBeenCalled()
    const off = setup([{ status: 'pending' }], { prepare: async () => Promise.reject(serverSays(503)) })
    expect((await runSeal(off.run)).error).toBe('failed')
    expect(off.send).not.toHaveBeenCalled()
  })

  it('an earlier transaction that landed in the meantime is taken, with no second one', async () => {
    const { run, prepare, send, confirm } = setup([{ status: 'sealed', signature: 'old-sig' }], { before: { ticket: 'ticket-0', goal: 'Try DeFi' } })
    expect((await runSeal(run)).sealed).toEqual({ goal: 'Try DeFi', signature: 'old-sig' })
    expect(confirm).toHaveBeenCalledWith('ticket-0')
    expect(prepare).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('an earlier transaction for another goal is not looked at', async () => {
    const { run, confirm } = setup([{ status: 'sealed', signature: 'sig' }], { before: { ticket: 'ticket-0', goal: 'Stake $SOL' } })
    await runSeal(run)
    expect(confirm).not.toHaveBeenCalledWith('ticket-0')
  })

  it('a ticket the backend refuses is settled as failed at once', async () => {
    const clock = fakeClock()
    expect(await settle(async () => Promise.reject(serverSays(400)), 'ticket', SENT_WAIT_MS, clock)).toEqual({ status: 'failed' })
    expect(clock.waited()).toBe(0)
  })
})
