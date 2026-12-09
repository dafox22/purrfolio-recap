import Svg, { Rect } from 'react-native-svg'
import { colors, DESIGN_WIDTH } from '@/constants/theme'

// The year as one square per day, in columns of seven from 1 January (screens 2a and 3b). The more
// trades on a day, the brighter its square, measured against the busiest day of the same row of
// numbers. That busiest day is white hot.

const CONTENT_WIDTH = DESIGN_WIDTH - 48
const ROWS = 7
const SQUARE = 5.2
const ROW_STEP = 6.56
const PAD = 4
const HOT = '#FFF3D1'
// Under 10%, 20%, 35%, 50%, 75% of the busiest day, and above.
const STEPS: [number, number][] = [
  [0.1, 0.16],
  [0.2, 0.3],
  [0.35, 0.46],
  [0.5, 0.64],
  [0.75, 0.84],
  [Infinity, 1],
]

// `width` is the width of the squares; the drawing is a little bigger for the glow and the ring.
export function Heatmap({ days, width, ring = false }: { days: number[]; width: number; ring?: boolean }) {
  const columns = Math.ceil(days.length / ROWS)
  const unit = width / CONTENT_WIDTH
  const step = (CONTENT_WIDTH - SQUARE) / (columns - 1)
  let busiest = 0
  for (let index = 1; index < days.length; index++) if (days[index] > days[busiest]) busiest = index
  const top = Math.max(1, days[busiest])
  const place = (index: number) => ({ x: Math.floor(index / ROWS) * step, y: (index % ROWS) * ROW_STEP })
  const hot = place(busiest)
  const height = (ROWS - 1) * ROW_STEP + SQUARE
  return (
    <Svg
      width={(CONTENT_WIDTH + 2 * PAD) * unit}
      height={(height + 2 * PAD) * unit}
      viewBox={`${-PAD} ${-PAD} ${CONTENT_WIDTH + 2 * PAD} ${height + 2 * PAD}`}
      style={{ margin: -PAD * unit }}
    >
      {days.map((count, index) => {
        if (index === busiest && count > 0) return null
        const { x, y } = place(index)
        if (count === 0) return <Rect key={index} x={x} y={y} width={SQUARE} height={SQUARE} rx={1.3} fill="rgba(255,248,231,0.09)" />
        const opacity = STEPS.find(([limit]) => count / top < limit)?.[1] ?? 1
        const glow = opacity === 1
        return <Rect key={index} x={x} y={y} width={SQUARE} height={SQUARE} rx={1.3} fill={colors.gold} fillOpacity={opacity} stroke={glow ? colors.gold : undefined} strokeOpacity={0.3} strokeWidth={glow ? 2.4 : 0} />
      })}
      {days[busiest] > 0 ? (
        <>
          <Rect x={hot.x - 2.4} y={hot.y - 2.4} width={SQUARE + 4.8} height={SQUARE + 4.8} rx={3} fill={HOT} fillOpacity={0.22} />
          <Rect x={hot.x} y={hot.y} width={SQUARE} height={SQUARE} rx={1.3} fill={HOT} />
          {ring ? <Rect x={hot.x - 3.2} y={hot.y - 3.2} width={SQUARE + 6.4} height={SQUARE + 6.4} rx={3} fill="none" stroke={colors.gold} strokeWidth={1.4} /> : null}
        </>
      ) : null}
    </Svg>
  )
}
