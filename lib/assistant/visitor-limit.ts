// Stops one visitor from using up the shared free quota. The counts live in memory, so they are approximate:
// each server instance keeps its own and loses it when it stops. Nothing is stored.

const WINDOWS = [
  { ms: 60_000, max: 4 },
  { ms: 60 * 60_000, max: 20 },
]
const LONGEST = WINDOWS[WINDOWS.length - 1].ms
const MAX_VISITORS = 5000

const visits = new Map<string, number[]>()

// Returns the seconds to wait, or 0 if the visitor can ask now.
export function checkVisitor(visitor: string, now: number = Date.now()): number {
  const recent = (visits.get(visitor) ?? []).filter((time) => now - time < LONGEST)
  for (const { ms, max } of WINDOWS) {
    const inWindow = recent.filter((time) => now - time < ms)
    if (inWindow.length >= max) return Math.ceil((inWindow[inWindow.length - max] + ms - now) / 1000)
  }
  // Move the visitor to the end, so the first one in the map is always the least recent.
  visits.delete(visitor)
  visits.set(visitor, [...recent, now])
  if (visits.size > MAX_VISITORS) visits.delete(visits.keys().next().value as string)
  return 0
}
