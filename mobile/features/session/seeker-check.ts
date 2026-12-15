// How long the app waits before it asks the server again whether the signed in wallet holds a
// Seeker Genesis Token. Solana answers again after a moment in most cases, so the first tries come
// soon; after that once in 30 s. `tries`: how many times it was asked without an answer, 0 first.
const RETRY_MS = [2_000, 5_000, 15_000]

export function seekerRetryMs(tries: number): number {
  return RETRY_MS[tries] ?? 30_000
}
