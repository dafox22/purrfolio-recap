import { beforeEach, describe, expect, it } from 'vitest'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { forgetSavedStory, loadSavedStory, peekResumeStep, saveStep, saveStory, setResumeStep, takeResumeStep } from '@/features/recap/saved-story'
import type { Story } from '@/utils/api'

const story = { version: 17 } as unknown as Story

describe('the story kept on the phone (UI check T3)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
    takeResumeStep()
  })

  it('comes back only for the same signed in wallet and the same wallets', async () => {
    await saveStory('owner', ['owner', 'extra'], 'job-1', story)
    expect((await loadSavedStory('owner', ['owner', 'extra']))?.jobId).toBe('job-1')
    expect(await loadSavedStory('other', ['owner', 'extra'])).toBeNull()
    expect(await loadSavedStory('owner', ['owner'])).toBeNull()
    expect(await loadSavedStory(null, ['owner', 'extra'])).toBeNull()
  })

  it('keeps the part on show for the same job, and starts over for a new one', async () => {
    await saveStory('owner', ['owner'], 'job-1', story)
    await saveStep('job-1', 6)
    await saveStep('job-other', 9)
    expect((await loadSavedStory('owner', ['owner']))?.step).toBe(6)
    await saveStory('owner', ['owner'], 'job-1', story)
    expect((await loadSavedStory('owner', ['owner']))?.step).toBe(6)
    await saveStory('owner', ['owner'], 'job-2', story)
    expect((await loadSavedStory('owner', ['owner']))?.step).toBe(0)
  })

  it('is gone after sign out, and a broken entry is ignored', async () => {
    await saveStory('owner', ['owner'], 'job-1', story)
    await forgetSavedStory()
    expect(await loadSavedStory('owner', ['owner'])).toBeNull()
    await AsyncStorage.setItem('recap-saved-story-v1', '{not json')
    expect(await loadSavedStory('owner', ['owner'])).toBeNull()
  })

  it('the resume step is taken once', () => {
    setResumeStep(4.7)
    expect(peekResumeStep()).toBe(4)
    expect(takeResumeStep()).toBe(4)
    expect(takeResumeStep()).toBe(0)
  })
})
