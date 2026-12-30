import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react'
import { toggleMute, useMusic } from '@/features/music/music'
import { TRACKS } from '@/features/music/tracks'
import { useStory } from '@/features/recap/use-story'
import { useStack } from './router'
import { pressBack } from './shims/back-handler'
import { canShare } from './shims/share-sheet'
import { spoken, stepsOf } from './spoken'
import { HEIGHT, runNext, SCREEN_ID, takeShot, useStage, WIDTH } from './stage'
import { useVisit } from './visit'

// Everything around the phone frame: the bar on top, the buttons and the progress on the right,
// the keyboard, the wheel, and the size of the frame.

// Room above and under the frame (the bar, the key hints). A low window gives up the hints first.
const ROOM = { top: 86, bottom: 88 }
const ROOM_LOW = { top: 74, bottom: 20 }
const ROOM_FLAT = { top: 10, bottom: 10 }
// Buttons and their gap, on both sides so the frame stands in the middle.
const SIDE = 104
const MAX_SCALE = 1.25

function fit() {
  const { clientWidth: w, clientHeight: h } = document.documentElement
  const flat = h < 520 && w > h
  const room = flat ? ROOM_FLAT : h < 700 ? ROOM_LOW : ROOM
  const scale = Math.min(MAX_SCALE, (h - room.top - room.bottom) / HEIGHT, (w - 2 * SIDE) / WIDTH)
  const height = HEIGHT * scale
  return { scale, left: (w - WIDTH * scale) / 2, top: room.top + (h - room.top - room.bottom - height) / 2, hints: room === ROOM, flat }
}

function useFit() {
  const [box, setBox] = useState(fit)
  useEffect(() => {
    const again = () => setBox(fit())
    addEventListener('resize', again)
    return () => removeEventListener('resize', again)
  }, [])
  return box
}

// One step for one gesture. A flick of a trackpad goes on sending small moves for a second or
// more: they are all the same gesture, until there is a pause or a clearly new push.
const PAUSE_MS = 140
const LOCK_MS = 650
const PUSH = 24
function useWheel(step: (way: 1 | -1) => void) {
  const onStep = useEffectEvent(step)
  useEffect(() => {
    let last = 0
    let stepped = 0
    let sum = 0
    let before = 0
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || document.querySelector('dialog[open]')) return
      event.preventDefault()
      const now = performance.now()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY
      const paused = now - last > PAUSE_MS
      const pushed = Math.abs(delta) > Math.abs(before) * 1.6 + 12 || Math.sign(delta) !== Math.sign(before)
      last = now
      before = delta
      if (now - stepped < LOCK_MS) return
      if (paused || (stepped > 0 && pushed)) {
        sum = 0
        stepped = 0
      }
      // Still the end of the gesture that made the last step.
      if (stepped > 0) return
      sum += delta
      if (Math.abs(sum) < PUSH) return
      stepped = now
      onStep(sum > 0 ? 1 : -1)
      sum = 0
    }
    addEventListener('wheel', onWheel, { passive: false })
    return () => removeEventListener('wheel', onWheel)
  }, [])
}

const isField = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, [contenteditable=true]'))
const isButton = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('button, a, [role=button], [role=link], [role=radio]'))

export function Shell({ children }: { children: ReactNode }) {
  const visit = useVisit()
  const story = useStory()
  const stage = useStage()
  const stack = useStack()
  const path = stack.at(-1)?.path ?? '/loading'
  const box = useFit()
  const screen = useRef<HTMLDivElement>(null)

  const telling = path === '/recap' || path === '/story' || path === '/end'
  const canNext = path === '/recap' || path === '/story'
  const canBack = path === '/story' || path === '/end'
  const step = (way: 1 | -1) => {
    if (way === -1) return canBack ? pressBack() : undefined
    // The only button of the intro is Start.
    if (path === '/recap') screen.current?.querySelector<HTMLElement>('div:not([inert]) > div [role=button], div:not([inert]) button')?.click()
    else if (path === '/story') runNext()
  }
  useWheel(step)

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return
    if (isField(event.target)) {
      if (event.key === 'Escape') (event.target as HTMLElement).blur()
      return
    }
    if (event.key === 'Escape') return visit.onClose()
    // Space on a button presses that button.
    if (event.key === ' ' && isButton(event.target)) return
    const way = ['ArrowDown', 'ArrowRight', 'PageDown'].includes(event.key) || (event.key === ' ' && !event.shiftKey) ? 1 : ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key) || event.key === ' ' ? -1 : null
    if (way === null) return
    event.preventDefault()
    // A key that is held down does not run through the story.
    if (!event.repeat) step(way)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    addEventListener('keydown', listener)
    return () => removeEventListener('keydown', listener)
  }, [])
  // The keyboard works at once, without a click into the frame.
  useEffect(() => screen.current?.focus({ preventScroll: true }), [])

  const steps = stage.steps || stepsOf(story)
  const now = path === '/end' ? steps : path === '/story' ? stage.step : 0
  const said =
    path === '/story'
      ? `${now} of ${steps}. ${spoken(stage.part, story, visit.example)}`
      : path === '/recap'
        ? '2026 was a rollercoaster, but you made it through. Press the down arrow to start.'
        : path === '/loading'
          ? 'Mittens is reading the wallet.'
          : ''

  return (
    <div className={`shell${box.flat ? ' flat' : ''}`}>
      <header className="shell-top">
        <span className="shell-brand lbl">
          <i />
          Purrfolio Recap
        </span>
        <div className="shell-who">
          <span className="shell-chip glass">
            <i />
            <b title={visit.example ? undefined : visit.wallet}>{visit.label}</b>
            {visit.name ? <small title={visit.wallet}>{`${visit.wallet.slice(0, 4)}…${visit.wallet.slice(-4)}`}</small> : null}
            <button type="button" onClick={visit.onChange}>
              Change
            </button>
          </span>
          <button type="button" className="shell-close" onClick={visit.onClose}>
            <Icon size={16} width={2.6} d="M18 6 6 18M6 6l12 12" />
            Close
          </button>
        </div>
      </header>

      <p className="sr" aria-live="polite">
        {said}
      </p>
      <main className="shell-frame" style={{ left: box.left, top: box.top, width: WIDTH * box.scale, height: HEIGHT * box.scale }}>
        <div ref={screen} id={SCREEN_ID} tabIndex={-1} role="region" aria-label="The Recap" style={{ width: WIDTH, height: HEIGHT, transform: `scale(${box.scale})` }}>
          {children}
        </div>
      </main>

      <div className="shell-side" style={{ left: box.left + WIDTH * box.scale + 34, top: box.top, height: HEIGHT * box.scale }}>
        <div className="shell-tools">
          <Sound />
          {stage.savable && path === '/story' ? <Save /> : null}
        </div>
        {telling && steps > 0 ? (
          <div className="shell-progress" role="progressbar" aria-label="Story" aria-valuemin={0} aria-valuemax={steps} aria-valuenow={now} aria-valuetext={now === 0 ? 'Intro' : `${now} of ${steps}`}>
            {Array.from({ length: steps }, (_, index) => (
              <i key={index}>
                {index + 1 < now || path === '/end' ? (
                  <u />
                ) : index + 1 === now ? (
                  <u key={stage.part} style={{ '--from': stage.from, '--to': stage.to, animationDuration: `${stage.fillMs}ms` } as React.CSSProperties} className="now" />
                ) : null}
              </i>
            ))}
            <span>{now === 0 ? 'Intro' : `${now} / ${steps}`}</span>
          </div>
        ) : (
          <span />
        )}
        <div className="shell-moves">
          <button type="button" className="round glass" aria-label="Back" aria-disabled={!canBack} onClick={() => step(-1)}>
            <Icon size={22} width={2.8} d="M12 19V5M6 11l6-6 6 6" />
          </button>
          <button type="button" className="round glass" aria-label="Next" aria-disabled={!canNext} onClick={() => step(1)}>
            <Icon size={22} width={2.8} d="M12 5v14M6 13l6 6 6-6" />
          </button>
        </div>
      </div>

      {box.hints && telling ? (
        <p className="shell-hints" aria-hidden="true">
          <kbd>↓</kbd>next<kbd>↑</kbd>back
        </p>
      ) : null}
    </div>
  )
}

function Icon({ d, size, width }: { d: string; size: number; width: number }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" strokeWidth={width} aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

// The song of the screen on show. Off until it is turned on; the name comes out next to the icon.
function Sound() {
  const { scene, on } = useMusic()
  const song = scene ? TRACKS[scene] : null
  if (!song) return null
  return (
    <button type="button" className={`sound glass${on ? ' on' : ''}`} aria-pressed={on} aria-label={`Music: ${song.title} by ${song.by}`} onClick={toggleMute}>
      <span className="sound-icon">
        <Icon size={20} width={2.4} d={on ? 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13' : 'M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6'} />
      </span>
      <span className="sound-text" aria-hidden="true">
        <small>{on ? 'Now playing' : 'Sound is off'}</small>
        <b>{song.title}</b>
        <span>by {song.by}</span>
      </span>
    </button>
  )
}

const DONE = { saved: 'Saved', shared: 'Shared', failed: 'Try again', again: 'Share now' }
const SHOWN_MS = 4500

function Save() {
  const { saving, saved } = useStage()
  // The last picture shows for a moment.
  const [hidden, setHidden] = useState(0)
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setHidden(saved.at), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [saved])
  const shown = saved && saved.at !== hidden ? saved : null
  const saveDone = shown && (shown.how === 'saved' || shown.how === 'failed') ? DONE[shown.how] : null
  const shareDone = shown && (shown.how === 'shared' || shown.how === 'again') ? DONE[shown.how] : null
  return (
    <>
      <button type="button" className="save glass" aria-label="Save the share card of this screen as a picture" aria-busy={saving === 'save'} onClick={() => takeShot('save')}>
        <Icon size={20} width={2.4} d={saveDone === 'Saved' ? 'M5 13l4.5 4.5L19 8' : 'M12 4v11M7 11l5 5 5-5M5 20h14'} />
        <span>{saving === 'save' ? 'Saving' : (saveDone ?? 'Save')}</span>
      </button>
      {canShare ? (
        <button type="button" className="save glass" aria-label="Share the share card of this screen" aria-busy={saving === 'share'} onClick={() => takeShot('share')}>
          <Icon size={20} width={2.4} d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          <span>{saving === 'share' ? 'Opening' : (shareDone ?? 'Share')}</span>
        </button>
      ) : null}
      <span className="sr" role="status">
        {shown?.how === 'saved' ? 'The picture is in your downloads.' : shown?.how === 'failed' ? 'The picture could not be made. Try again.' : ''}
      </span>
      {shown?.how === 'saved' ? <img className="save-shown" src={shown.url} alt="" /> : null}
    </>
  )
}
