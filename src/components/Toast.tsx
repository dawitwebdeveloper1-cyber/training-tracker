import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

interface ToastData {
  id: number
  message: string
  undo?: () => void | Promise<void>
}

const ToastCtx = createContext<(message: string, undo?: ToastData['undo']) => void>(() => {})

export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback((message: string, undo?: ToastData['undo']) => {
    window.clearTimeout(timer.current)
    setToast({ id: Date.now(), message, undo })
    timer.current = window.setTimeout(() => setToast(null), undo ? 7000 : 3000)
  }, [])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {/* Top of the screen, so it never covers the rest timer or the tab bar. */}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(4.75rem+env(safe-area-inset-top))] z-50 flex justify-center px-4">
        {toast && (
          <div
            key={toast.id}
            role="status"
            className="flex w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-bg shadow-lg motion-safe:animate-[toast-in_220ms_ease-out]"
          >
            <span className="text-sm font-medium">{toast.message}</span>
            {toast.undo && (
              <button
                className="pointer-events-auto min-h-10 shrink-0 rounded-lg px-3 text-sm font-bold text-accent-soft"
                onClick={async () => {
                  const undo = toast.undo!
                  setToast(null)
                  await undo()
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      <style>{`@keyframes toast-in{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}`}</style>
    </ToastCtx.Provider>
  )
}
