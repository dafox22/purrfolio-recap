// A serif line may wrap between words, never inside one: "infrastructur / e" on the DNA step
// and "$CO / PPERINU" on the longest hold broke on the Seeker (final check M3 and L6, 15 Dec).
// The font gets as small as the widest word needs to fit the line. Android has no option that
// keeps a long word whole: it breaks it when it does not fit.

// The words a line can wrap between.
export function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((word) => word.length > 0)
}

// The font size at which the widest word fits. widest is that word's width at the full size.
// Unknown or zero widths keep the full size. A pixel is kept free for rounding.
export function fitSize(size: number, width: number, widest: number | null): number {
  if (!widest || widest <= 0 || width <= 0) return size
  return Math.min(size, Math.floor((size * (width - 1)) / widest))
}
