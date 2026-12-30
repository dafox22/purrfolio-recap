import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { getVisit } from './visit'

// Stands in for expo-router (metro.config.cjs): the app's screens ask it for the next screen in
// the same words. The screens are a stack in memory, like in the app: a screen under another one
// stays as it was. The address of the page does not change.

export type Path = '/loading' | '/recap' | '/story' | '/end' | '/nothing'
type Params = Record<string, string>
interface Entry {
  id: number
  path: Path
  params: Params
}
type Target = string | { pathname: string; params?: Params }

let nextId = 1
let stack: Entry[] = []
const listeners = new Set<() => void>()
const change = (entries: Entry[]) => {
  stack = entries
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const entryOf = (target: Target): Entry | null => {
  const path = typeof target === 'string' ? target : target.pathname
  // The opener and the wallet list of the app are the landing page here.
  if (path === '/' || path === '/wallets') {
    getVisit()?.onChange()
    return null
  }
  return { id: nextId++, path: path as Path, params: (typeof target === 'string' ? undefined : target.params) ?? {} }
}

const router = {
  push(target: Target) {
    const entry = entryOf(target)
    if (entry) change([...stack, entry])
  },
  replace(target: Target) {
    const entry = entryOf(target)
    if (entry) change([...stack.slice(0, -1), entry])
  },
  back() {
    if (stack.length > 1) change(stack.slice(0, -1))
  },
  canGoBack: () => stack.length > 1,
  dismissTo(target: Target) {
    const path = typeof target === 'string' ? target : target.pathname
    const at = stack.map((entry) => entry.path as string).lastIndexOf(path)
    if (at >= 0) change(stack.slice(0, at + 1))
    else router.replace(target)
  },
}

export const openAt = (path: Path) => change([{ id: nextId++, path, params: {} }])
export const goBack = () => router.back()
export const useStack = () => useSyncExternalStore(subscribe, () => stack)

const RouteContext = createContext<{ entry: Entry; focused: boolean } | null>(null)
const useRoute = () => {
  const route = useContext(RouteContext)
  if (!route) throw new Error('outside a screen')
  return route
}

export const useRouter = () => router
export const useIsFocused = () => useRoute().focused
export const useLocalSearchParams = <T,>() => useRoute().entry.params as T
export const usePathname = () => useStack().at(-1)?.path ?? '/'

// Only the "focus" event is used: the screen is on show again after the one above it went.
export function useNavigation() {
  const { focused } = useRoute()
  const actions = useRef(new Set<() => void>())
  useEffect(() => {
    if (focused) for (const action of actions.current) action()
  }, [focused])
  return useMemo(
    () => ({
      addListener(_event: 'focus', action: () => void) {
        const all = actions.current
        all.add(action)
        return () => {
          all.delete(action)
        }
      },
    }),
    [],
  )
}

export function Screens({ screens }: { screens: Record<Path, ReactNode> }) {
  const entries = useStack()
  return entries.map((entry, index) => {
    const focused = index === entries.length - 1
    return (
      <RouteContext.Provider key={entry.id} value={{ entry, focused }}>
        {/* A covered screen keeps its state and is out of reach: not seen, not read, not tabbed to. */}
        <div inert={!focused} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', visibility: focused ? undefined : 'hidden' }}>
          {screens[entry.path]}
        </div>
      </RouteContext.Provider>
    )
  })
}
