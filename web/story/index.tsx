import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Component, type ComponentRef, type ReactNode, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { StyleSheet, View } from 'react-native'
import EndRoute from '@/app/end'
import RecapRoute from '@/app/recap'
import StoryRoute from '@/app/story'
import { Backdrop, GroundContext } from '@/components/recap/screen'
import { colors } from '@/constants/theme'
import { setScene } from '@/features/music/music'
import { trackOf } from '@/features/music/tracks'
import { openAt, Screens, usePathname } from './router'
import { Loading } from './screens/loading'
import { Nothing } from './screens/nothing'
import { Shell } from './shell'
import { forget } from './shims/async-storage'
import { stopMusic } from './shims/music'
import { clearStage } from './stage'
import { setVisit, type Visit, VisitContext } from './visit'

// The story of the web Recap. The screens are the app's own (mobile/app/recap.tsx, story.tsx,
// end.tsx and everything in them); metro.config.cjs swaps the few modules that need a phone.
// The landing page loads this file only after a wallet was sent, and calls open and close.

const SCREENS = { '/loading': <Loading />, '/nothing': <Nothing />, '/recap': <RecapRoute />, '/story': <StoryRoute />, '/end': <EndRoute /> }

// The ground is drawn once behind all screens, like in the app (mobile/app/_layout.tsx).
function Phone() {
  const ground = useRef<ComponentRef<typeof View>>(null)
  const path = usePathname()
  useEffect(() => setScene(trackOf(path)), [path])
  return (
    <View style={styles.phone}>
      <View ref={ground} style={StyleSheet.absoluteFill}>
        <Backdrop />
      </View>
      <GroundContext value={ground}>
        <Screens screens={SCREENS} />
      </GroundContext>
    </View>
  )
}

// Nothing of an error is ever shown, only that it happened and what to do.
class Safe extends Component<{ children: ReactNode; onClose: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="shell-broken" role="alert">
        <p>Something went wrong on our side. Please open the wallet again.</p>
        <button type="button" className="go" onClick={this.props.onClose}>
          Back to Recap
        </button>
      </div>
    )
  }
}

let root: ReturnType<typeof createRoot> | null = null

function show(stage: HTMLElement, visit: Visit) {
  root?.unmount()
  clearStage()
  forget()
  setVisit(visit)
  openAt('/loading')
  root = createRoot(stage)
  root.render(
    <Safe onClose={visit.onClose}>
      <QueryClientProvider client={new QueryClient()}>
        <VisitContext.Provider value={visit}>
          <Shell>
            <Phone />
          </Shell>
        </VisitContext.Provider>
      </QueryClientProvider>
    </Safe>,
  )
}

const story = {
  open(stage: HTMLElement, options: Omit<Visit, 'onSample'>) {
    const visit: Visit = { ...options, onSample: () => show(stage, { ...visit, wallet: options.sample.wallet, label: options.sample.label, name: null, job: null, example: true }) }
    show(stage, visit)
  },
  close() {
    root?.unmount()
    root = null
    stopMusic()
    clearStage()
    setVisit(null)
  },
}
;(window as unknown as { purrfolioStory: typeof story }).purrfolioStory = story

const styles = StyleSheet.create({
  phone: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: colors.ink },
})
