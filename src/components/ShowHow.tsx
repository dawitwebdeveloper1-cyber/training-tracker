import { useState } from 'react'

/** "Show how" link that lays out the maths behind a calculated number, line by line. */
export function ShowHow({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        className="min-h-8 text-sm font-medium text-accent"
        aria-expanded={open}
      >
        {open ? 'Hide how' : 'Show how'}
      </button>
      {open && (
        <ol className="tabular mt-1 space-y-1 rounded-xl bg-surface-2 p-3 font-mono text-[13px] leading-snug text-ink">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ol>
      )}
    </div>
  )
}
