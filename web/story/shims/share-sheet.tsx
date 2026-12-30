import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { SHARE_WIDTH, ShareCard, type ShareSpec } from '@/features/share/share-card'
import type { Story } from '@/utils/api'
import { pictureOf } from '../picture'
import { getStage, setStage } from '../stage'

// Stands in for the app's share sheet. There a screenshot opens it; here a click on Save or Share
// does (shell.tsx). The app's own share card is drawn once out of sight at the size of the image,
// 1080 x 1920, and turned into a PNG in the browser. The picture goes nowhere on its own.

const IMAGE_WIDTH = 1080
const IMAGE_HEIGHT = 1920

const nameOf = (spec: ShareSpec) => `purrfolio-recap-2026-${spec.kind === 'year' ? 'card' : spec.part}.png`

export const canShare = (() => {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }))
  } catch {
    return false
  }
})()

export function ShareSheet({ spec, story, goal, onClose }: { spec: ShareSpec; story: Story; goal: string | null; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)

  useEffect(() => {
    let alive = true
    const how = getStage().saving ?? 'save'
    const end = (result: 'saved' | 'shared' | 'failed' | 'again' | null, picture?: Blob) => {
      if (!alive) return
      const before = getStage().saved
      if (before) URL.revokeObjectURL(before.url)
      setStage({ saving: null, saved: result ? { url: picture ? URL.createObjectURL(picture) : '', how: result, at: Date.now() } : null })
      close.current()
    }
    const make = async () => {
      const picture = await pictureOf(card.current!, IMAGE_WIDTH, IMAGE_HEIGHT)
      if (!alive) return
      if (how === 'share') {
        try {
          await navigator.share({ files: [new File([picture], nameOf(spec), { type: 'image/png' })] })
          return end('shared', picture)
        } catch (error) {
          // Closed by the visitor: nothing to say. Too long after the click: one more click does it.
          return (error as DOMException).name === 'AbortError' ? end(null) : end('again', picture)
        }
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(picture)
      link.download = nameOf(spec)
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
      end('saved', picture)
    }
    make().catch(() => end('failed'))
    return () => {
      alive = false
      // Closed half way: the button is free again.
      setStage({ saving: null })
    }
    // One picture for one click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <div aria-hidden="true" inert style={{ position: 'fixed', left: -20000, top: 0, width: IMAGE_WIDTH, height: IMAGE_HEIGHT, pointerEvents: 'none' }}>
      <div ref={card} className="share-full" style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT, overflow: 'hidden' }}>
        <ShareCard spec={spec} story={story} goal={goal} unit={IMAGE_WIDTH / SHARE_WIDTH} id="shareFull" />
      </div>
    </div>,
    document.body,
  )
}
