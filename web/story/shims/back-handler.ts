import { goBack } from '../router'

// The system back of the app is the "back" of the shell: the up arrow, the wheel, the button.
type Handler = () => boolean | null | undefined
const handlers: Handler[] = []

const BackHandler = {
  addEventListener(_event: string, handler: Handler) {
    handlers.push(handler)
    return {
      remove() {
        const at = handlers.indexOf(handler)
        if (at >= 0) handlers.splice(at, 1)
      },
    }
  },
  exitApp() {},
}
export default BackHandler

// The last one that asked goes first, like on the phone. Nobody took it: one screen back.
export function pressBack() {
  for (const handler of [...handlers].reverse()) if (handler()) return
  goBack()
}
