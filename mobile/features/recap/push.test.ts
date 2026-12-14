import { beforeEach, describe, expect, it, vi } from 'vitest'

// "Notify me" without a phone: expo-notifications and the server are fakes.
const notifications = vi.hoisted(() => ({
  setNotificationChannelAsync: vi.fn(async () => null),
  getPermissionsAsync: vi.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: vi.fn(async () => ({ granted: true, canAskAgain: true })),
  getDevicePushTokenAsync: vi.fn(async () => ({ type: 'android', data: 'device-token' })),
  AndroidImportance: { HIGH: 4 },
}))
const registerPush = vi.hoisted(() => vi.fn(async () => ({ push: 'kept' as 'kept' | 'done' | 'off' })))
vi.mock('expo-notifications', () => notifications)
vi.mock('@/utils/api', () => ({ api: { registerPush } }))

import { notifyWhenReady, PUSH_CHANNEL } from '@/features/recap/push'

describe('Notify me', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks once after the tap, then gives the token to our server for this job only', async () => {
    expect(await notifyWhenReady('session', 'job-1')).toBe('on')
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      PUSH_CHANNEL,
      expect.objectContaining({ name: 'Your Recap' }),
    )
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1)
    expect(registerPush).toHaveBeenCalledWith('session', 'job-1', 'device-token')
  })

  it('a no keeps the token on the phone: nothing goes to the server', async () => {
    notifications.requestPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true })
    expect(await notifyWhenReady('session', 'job-1')).toBe('denied')
    expect(notifications.getDevicePushTokenAsync).not.toHaveBeenCalled()
    expect(registerPush).not.toHaveBeenCalled()
  })

  it('turned off for good: the system is not asked again', async () => {
    notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false })
    expect(await notifyWhenReady('session', 'job-1')).toBe('denied')
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled()
  })

  it('no Firebase, no server or push off: it says it did not work, and never throws', async () => {
    notifications.getDevicePushTokenAsync.mockRejectedValueOnce(new Error('no play services'))
    expect(await notifyWhenReady('session', 'job-1')).toBe('failed')
    registerPush.mockRejectedValueOnce(new Error('offline'))
    expect(await notifyWhenReady('session', 'job-1')).toBe('failed')
    registerPush.mockResolvedValueOnce({ push: 'off' })
    expect(await notifyWhenReady('session', 'job-1')).toBe('failed')
  })
})
