import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { formatClock } from '../lib/date'

const KEY = 'tt-rest-end'
const RestCtx = createContext<(seconds: number) => void>(() => {})

export const useStartRest = () => useContext(RestCtx)

/** Rest countdown shown above the tab bar on every screen. Survives reloads. */
export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [endAt, setEndAt] = useState<number | null>(() => {
    const v = Number(localStorage.getItem(KEY))
    return v > Date.now() ? v : null
  })
  const [now, setNow] = useState(Date.now())

  const set = useCallback((v: number | null) => {
    setEndAt(v)
    if (v) localStorage.setItem(KEY, String(v))
    else localStorage.removeItem(KEY)
  }, [])

  const start = useCallback((seconds: number) => set(Date.now() + seconds * 1000), [set])

  useEffect(() => {
    if (!endAt) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= endAt) {
        navigator.vibrate?.([120, 80, 120])
        set(null)
      }
    }, 250)
    return () => clearInterval(t)
  }, [endAt, set])

  const left = endAt ? endAt - now : 0

  return (
    <RestCtx.Provider value={start}>
      {children}
      {endAt && left > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4">
          <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2 shadow-md">
            <span className="text-sm font-medium text-muted">Rest</span>
            <span className="tabular text-2xl font-bold">{formatClock(left)}</span>
            <div className="ml-auto flex gap-2">
              <button onClick={() => set(endAt + 15_000)} className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold">
                +15s
              </button>
              <button onClick={() => set(null)} className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold">
                Skip
              </button>
            </div>
          </div>
        </div>
      )}
    </RestCtx.Provider>
  )
}
