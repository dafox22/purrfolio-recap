import { Children, type ComponentProps, type Ref, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { StyleSheet, type Text as NativeText } from 'react-native'
import Original from 'react-native-web/dist/exports/Text'

// React Native's Text can do two things that the web version cannot, and the story needs both:
// - onTextLayout: how wide each line came out (the giant numbers settle their size with it)
// - adjustsFontSizeToFit: a text that is too long for its place gets smaller
// It also carries the few words that are different on the website.

const WORDS: Record<string, string> = {
  // The app also has "Seal it onchain", and keeps the goal on the phone. Here it is kept nowhere.
  'Set my goal': 'Just set my goal',
  'Next year we check if you kept it.': 'It goes on your year card and stays with you.',
}

type Props = Omit<ComponentProps<typeof NativeText>, 'ref'> & { ref?: Ref<HTMLElement> }
const WebText = Original as unknown as (props: Props) => React.ReactNode

// The lines of a text as they stand on the page, in its own units (the frame is scaled).
function linesOf(element: HTMLElement) {
  const scale = element.offsetWidth > 0 ? element.getBoundingClientRect().width / element.offsetWidth : 1
  const range = document.createRange()
  range.selectNodeContents(element)
  const lines: { top: number; bottom: number; left: number; right: number }[] = []
  for (const box of range.getClientRects()) {
    if (box.width === 0) continue
    const line = lines.find((item) => box.top < item.bottom - 1 && box.bottom > item.top + 1)
    if (!line) lines.push({ top: box.top, bottom: box.bottom, left: box.left, right: box.right })
    else {
      line.left = Math.min(line.left, box.left)
      line.right = Math.max(line.right, box.right)
    }
  }
  return lines.map((line) => ({ text: '', width: (line.right - line.left) / (scale || 1) }))
}

function Fitted({ onTextLayout, adjustsFontSizeToFit, minimumFontScale = 0.3, ref, style, ...props }: Props) {
  const own = useRef<HTMLElement | null>(null)
  const [share, setShare] = useState(1)
  const flat = StyleSheet.flatten(style) ?? {}
  const size = typeof flat.fontSize === 'number' ? flat.fontSize : 14
  const spacing = typeof flat.letterSpacing === 'number' ? flat.letterSpacing : 0
  const words = Children.toArray(props.children).join('')
  const setRef = useCallback(
    (element: HTMLElement | null) => {
      own.current = element
      if (typeof ref === 'function') return ref(element)
      if (ref) ref.current = element
    },
    [ref],
  )

  useLayoutEffect(() => {
    const element = own.current
    if (!element) return
    const settle = () => {
      if (onTextLayout) onTextLayout({ nativeEvent: { lines: linesOf(element) } } as never)
      if (!adjustsFontSizeToFit) return
      // Smaller step by step until it fits. The page is not drawn in between. Sizes come from the
      // layout, not from the screen: a card can be tilted.
      let next = 1
      const widthNow = () => parseFloat(getComputedStyle(element).width)
      const rows = props.numberOfLines ?? 1
      element.style.fontSize = `${size}px`
      element.style.letterSpacing = `${spacing}px`
      const room = widthNow()
      const before = element.style.cssText
      if (rows === 1) element.style.cssText += ';width:max-content;max-width:none;flex-shrink:0'
      const tooBig = () => (rows > 1 ? element.scrollHeight > element.clientHeight + 1 : widthNow() > room)
      while (next > minimumFontScale && tooBig()) {
        next = Math.max(minimumFontScale, next - 0.02)
        element.style.fontSize = `${size * next}px`
        element.style.letterSpacing = `${spacing * next}px`
      }
      element.style.cssText = before
      element.style.fontSize = `${size * next}px`
      element.style.letterSpacing = `${spacing * next}px`
      setShare(next)
    }
    settle()
    // Measured in the right font: once more when it has come.
    if (document.fonts.status === 'loaded') return
    let alive = true
    document.fonts.ready.then(() => alive && settle())
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, size, minimumFontScale, adjustsFontSizeToFit])

  return <WebText {...props} ref={setRef} style={share < 1 ? [style, { fontSize: size * share, letterSpacing: spacing * share }] : style} />
}

export default function Text({ children, ...props }: Props) {
  const words = typeof children === 'string' ? (WORDS[children] ?? children) : children
  // A row with its own width may be wider than its place: the web version would cut it there.
  if (props.numberOfLines === 1 && typeof StyleSheet.flatten(props.style)?.width === 'number') props.style = [{ maxWidth: 'none' as unknown as number }, props.style]
  return props.onTextLayout || props.adjustsFontSizeToFit ? <Fitted {...props}>{words}</Fitted> : <WebText {...props}>{words}</WebText>
}
