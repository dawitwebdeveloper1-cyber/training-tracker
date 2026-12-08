import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { formatClock } from '../lib/date'
import { chime, unlockAudio } from '../lib/sound'

const KEY = 'hl-rest'
const RestCtx = createContext<(seconds: number, label: string) => void>(() => {})

/** Start the rest countdown: useStartRest()(seconds, exercise name). */
export const useStartRest = () => useContext(RestCtx)

interface Rest {
  endAt: number
  total: number
  label: string
}

function load(): Rest | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Rest | null
    return r && r.endAt > Date.now() ? r : null
  } catch {
    return null
  }
}

/** Rest countdown above the tab bar on every screen. Survives reloads. Chime + flash (+ vibration where supported) when done. */
export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [rest, setRestState] = useState<Rest | null>(load)
  const [now, setNow] = useState(Date.now())
  const [done, setDone] = useState<string | null>(null)

  const setRest = useCallback((r: Rest | null) => {
    setRestState(r)
    if (r) localStorage.setItem(KEY, JSON.stringify(r))
    else localStorage.removeItem(KEY)
  }, [])

  const start = useCallback(
    (seconds: number, label: string) => {
      unlockAudio()
      setDone(null)
      if (seconds > 0) setRest({ endAt: Date.now() + seconds * 1000, total: seconds, label })
    },
    [setRest],
  )

  useEffect(() => {
    if (!rest) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= rest.endAt) {
        setRest(null)
        setDone(rest.label)
        chime()
        navigator.vibrate?.([120, 80, 120])
      }
    }, 250)
    return () => clearInterval(t)
  }, [rest, setRest])

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(null), 4000)
    return () => clearTimeout(t)
  }, [done])

  const left = rest ? rest.endAt - now : 0

  return (
    <RestCtx.Provider value={start}>
      {children}
      {done && (
        <div className="pointer-events-none fixed inset-0 z-30 bg-good/25 motion-safe:animate-[rest-flash_900ms_ease-out_forwards]" aria-hidden="true" />
      )}
      {(rest || done) && (
        <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
          {rest && left > 0 ? (
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-md">
              <div className="flex items-center gap-3 px-4 py-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-muted">Rest · {rest.label}</div>
                  <div className="tabular text-2xl leading-tight font-bold">{formatClock(left + 999)}</div>
                </div>
                <div className="ml-auto flex gap-2">
                  <button
                    onClick={() => setRest({ ...rest, endAt: rest.endAt + 15_000, total: rest.total + 15 })}
                    className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold"
                  >
                    +15s
                  </button>
                  <button onClick={() => setRest(null)} className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold">
                    Skip
                  </button>
                </div>
              </div>
              <div className="h-1 bg-surface-2">
                <div className="h-full bg-accent" style={{ width: `${Math.max(0, Math.min(1, left / (rest.total * 1000))) * 100}%` }} />
              </div>
            </div>
          ) : (
            done && (
              <div role="status" className="w-full max-w-md rounded-2xl bg-good px-4 py-3 text-center font-semibold text-white shadow-md">
                Rest done. Next set.
              </div>
            )
          )}
        </div>
      )}
      <style>{`@keyframes rest-flash{from{opacity:1}to{opacity:0}}`}</style>
    </RestCtx.Provider>
  )
}
