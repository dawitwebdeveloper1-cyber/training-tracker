import { useRef, useState, type ReactNode } from 'react'
import { Sheet } from './Sheet'

export interface MenuAction {
  label: string
  onSelect: () => void
  danger?: boolean
}

interface Props {
  /** Tap action (optional). */
  onTap?: () => void
  /** Actions shown after press-and-hold. */
  actions: MenuAction[]
  menuTitle: string
  className?: string
  children: ReactNode
}

const HOLD_MS = 480
const MOVE_TOLERANCE = 10

/** A row that opens an action menu on press-and-hold (and on right-click). Scrolling cancels the hold. */
export function LongPressRow({ onTap, actions, menuTitle, className = '', children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const held = useRef(false)

  const cancel = () => {
    window.clearTimeout(timer.current)
    start.current = null
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        className={`no-callout cursor-pointer transition-colors active:bg-surface-2 ${className}`}
        onPointerDown={(e) => {
          held.current = false
          start.current = { x: e.clientX, y: e.clientY }
          timer.current = window.setTimeout(() => {
            held.current = true
            navigator.vibrate?.(8)
            setMenuOpen(true)
          }, HOLD_MS)
        }}
        onPointerMove={(e) => {
          if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVE_TOLERANCE) cancel()
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onContextMenu={(e) => {
          e.preventDefault()
          cancel()
          held.current = true
          setMenuOpen(true)
        }}
        onClick={() => {
          if (held.current) return
          onTap?.()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onTap?.()
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) setMenuOpen(true)
        }}
      >
        {children}
      </div>
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={menuTitle}>
        <div className="flex flex-col gap-2 pb-2">
          {actions.map((a) => (
            <button
              key={a.label}
              onClick={() => {
                setMenuOpen(false)
                a.onSelect()
              }}
              className={`min-h-13 rounded-xl bg-surface px-4 text-left text-base font-semibold ${a.danger ? 'text-bad' : 'text-ink'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
