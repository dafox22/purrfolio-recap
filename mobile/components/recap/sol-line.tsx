import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import Animated, { Easing, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { useStill } from '@/components/recap/snapshot'
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg'
import { colors, fonts } from '@/constants/theme'

// The $SOL line of the year on the intro (board F02_Intro): a rollercoaster track from January to
// now, silver turning gold, with the highest and the lowest month marked. A dot rides along it.
// The points come from our server (Coingecko daily prices, one average per month, scaled 0 to 1).

const AnimatedPath = Animated.createAnimatedComponent(Path)
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const HEIGHT = 210
const TOP = 40
const BOTTOM = 180
const DRAW_MS = 1400
const SAMPLES = 240

export interface SolLineData {
  points: number[]
  highMonth: number
  lowMonth: number
}

interface Point {
  x: number
  y: number
}

// Each piece leaves and arrives flat, which gives the track its humps.
function trackPath(points: Point[]): string {
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const mid = (a.x + b.x) / 2
    d += ` C ${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`
  }
  return d
}

// Walks the track in small steps: its length, and where the rider is at each share of the way.
function measureTrack(points: Point[]) {
  const dots: Point[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const mid = (a.x + b.x) / 2
    const steps = Math.ceil(SAMPLES / (points.length - 1))
    for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
      const t = s / steps
      const u = 1 - t
      dots.push({
        x: u * u * u * a.x + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * b.x,
        y: u * u * u * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * b.y,
      })
    }
  }
  const lengths = [0]
  for (let i = 1; i < dots.length; i++) lengths.push(lengths[i - 1] + Math.hypot(dots[i].x - dots[i - 1].x, dots[i].y - dots[i - 1].y))
  const total = lengths[lengths.length - 1]
  return { total, shares: lengths.map((length) => length / total), xs: dots.map((dot) => dot.x), ys: dots.map((dot) => dot.y) }
}

export function SolLine({ data, width }: { data: SolLineData; width: number }) {
  const still = useStill()
  const progress = useSharedValue(still ? 1 : 0)
  const marks = useSharedValue(still ? 1 : 0)

  const { points, path, area, track } = useMemo(() => {
    const step = width / Math.max(1, data.points.length - 1)
    const points = data.points.map((value, index) => ({ x: index * step, y: BOTTOM - value * (BOTTOM - TOP) }))
    const path = trackPath(points)
    return { points, path, area: `${path} L${width} ${HEIGHT} L0 ${HEIGHT}z`, track: measureTrack(points) }
  }, [data.points, width])

  useEffect(() => {
    if (still) return
    progress.value = withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.ease) })
    marks.value = withDelay(1200, withTiming(1, { duration: 450 }))
  }, [marks, progress, still])

  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: track.total * (1 - progress.value) }))
  const areaStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0.4, 0.9], [0, 1], 'clamp') }))
  const marksStyle = useAnimatedStyle(() => ({ opacity: marks.value }))
  const riderStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(progress.value, track.shares, track.xs) - 22 },
      { translateY: interpolate(progress.value, track.shares, track.ys) - 22 },
    ],
  }))

  const last = points.length - 1
  const high = points[data.highMonth]
  const low = points[data.lowMonth]
  const end = points[last]
  const label = { fill: colors.milk, fontSize: 11, fontFamily: fonts.bold, letterSpacing: 1.1 }
  // Labels keep clear of the screen edges and of the rider waiting at the end of the line.
  const highAnchor = high.x < 50 ? 'start' : high.x > width - 50 ? 'end' : 'middle'
  const highX = data.highMonth === last ? width - 34 : Math.max(12, high.x)
  const lowOnRight = low.x < 90
  const lowX = lowOnRight ? low.x + 12 : data.lowMonth === last ? low.x - 32 : low.x - 12
  // "$SOL" sits above the end of the line, and above the line itself where it comes down to its end.
  let lineTop = end.y
  for (let i = 0; i < track.xs.length; i++) {
    if (track.xs[i] >= width - 64 && track.xs[i] <= width - 22) lineTop = Math.min(lineTop, track.ys[i])
  }
  const solY = data.highMonth === last ? end.y + 40 : Math.min(end.y - 24, lineTop - 14)

  return (
    <View
      accessible
      focusable={false}
      accessibilityRole="image"
      accessibilityLabel={`The $SOL line of 2026. Highest in ${MONTHS[data.highMonth]}, lowest in ${MONTHS[data.lowMonth]}.`}
      style={{ width, height: HEIGHT }}
    >
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, areaStyle]}>
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <LinearGradient id="solArea" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.gold} stopOpacity={0.35} />
              <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill="url(#solArea)" />
        </Svg>
      </Animated.View>
      <Svg width={width} height={HEIGHT} style={{ overflow: 'visible' }}>
        <Defs>
          <LinearGradient id="solLine" x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.silver} />
            <Stop offset="0.55" stopColor={colors.silver} />
            <Stop offset="1" stopColor={colors.gold} />
          </LinearGradient>
        </Defs>
        <AnimatedPath
          d={path}
          fill="none"
          stroke="url(#solLine)"
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={[track.total, track.total]}
          animatedProps={lineProps}
        />
      </Svg>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, marksStyle]}>
        <Svg width={width} height={HEIGHT} style={{ overflow: 'visible' }}>
          <G>
            <Circle cx={high.x} cy={high.y} r={6} fill={colors.milk} />
            <SvgText {...label} x={highX} y={high.y - 16} textAnchor={data.highMonth === last ? 'end' : highAnchor}>
              {`HIGH · ${MONTHS[data.highMonth]}`}
            </SvgText>
          </G>
          <G>
            <Circle cx={low.x} cy={low.y} r={6} fill={colors.silver} />
            <SvgText {...label} fill={colors.silver} x={lowX} y={low.y + 4} textAnchor={lowOnRight ? 'start' : 'end'}>
              {`LOW · ${MONTHS[data.lowMonth]}`}
            </SvgText>
          </G>
          <SvgText {...label} fill={colors.gold} x={width - 28} y={solY} textAnchor="end">
            $SOL
          </SvgText>
        </Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'rgba(255,200,87,0.5)', alignItems: 'center', justifyContent: 'center' }, riderStyle]}>
        <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.gold }} />
      </Animated.View>
    </View>
  )
}
