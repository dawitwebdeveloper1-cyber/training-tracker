import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { HoopsSession, Session, Settings } from '../types'
import { shooting } from '../lib/calc'
import { formatDate } from '../lib/date'
import { updateSession } from '../lib/sessions'
import { BlockCard } from '../components/BlockCard'
import { CheckIcon } from '../components/icons'
import { LongPressRow } from '../components/LongPress'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Button, Empty, NumberInput, OptionalNote, TextInput } from '../components/ui'
import { HoopsForm } from './Hoops'

type Entry = { type: 'session'; item: Session } | { type: 'hoops'; item: HoopsSession }

export function Log({ settings }: { settings: Settings }) {
  const toast = useToast()
  const sessions = useLiveQuery(() => db.sessions.toArray(), [])
  const hoops = useLiveQuery(() => db.hoops.toArray(), [])
  const [editSession, setEditSession] = useState<number | null>(null)
  const [editHoops, setEditHoops] = useState<HoopsSession | null>(null)

  if (!sessions || !hoops) return null

  const entries: Entry[] = [...sessions.map((item) => ({ type: 'session' as const, item })), ...hoops.map((item) => ({ type: 'hoops' as const, item }))].sort(
    (a, b) => b.item.date.localeCompare(a.item.date) || b.item.updatedAt - a.item.updatedAt,
  )

  const byDate = new Map<string, Entry[]>()
  for (const e of entries) byDate.set(e.item.date, [...(byDate.get(e.item.date) ?? []), e])

  const remove = async (e: Entry) => {
    if (e.type === 'session') {
      await db.sessions.delete(e.item.id!)
      toast('Session deleted', async () => void (await db.sessions.put(e.item)))
    } else {
      await db.hoops.delete(e.item.id!)
      toast('Hoops session deleted', async () => void (await db.hoops.put(e.item)))
    }
  }

  const duplicate = async (e: Entry) => {
    const { id: _drop, ...copy } = e.item
    void _drop
    if (e.type === 'session') await db.sessions.add({ ...(copy as Session), timerStartedAt: null, updatedAt: Date.now() })
    else await db.hoops.add({ ...(copy as HoopsSession), updatedAt: Date.now() })
    toast('Duplicated')
  }

  const open = (e: Entry) => (e.type === 'session' ? setEditSession(e.item.id!) : setEditHoops(e.item))
  const editing = sessions.find((s) => s.id === editSession)

  return (
    <div>
      {entries.length === 0 && <Empty>Sessions you log on Today and Hoops show up here.</Empty>}
      {[...byDate.entries()].map(([date, list]) => (
        <section key={date} data-stagger className="mb-4">
          <h2 className="mb-1.5 px-1 text-sm font-semibold text-muted">
            {formatDate(date, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
          </h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {list.map((e) => (
              <LongPressRow
                key={`${e.type}-${e.item.id}`}
                menuTitle={e.type === 'session' ? e.item.title : 'Hoops session'}
                onTap={() => open(e)}
                actions={[
                  { label: 'Edit', onSelect: () => open(e) },
                  { label: 'Duplicate', onSelect: () => duplicate(e) },
                  { label: 'Delete', danger: true, onSelect: () => remove(e) },
                ]}
                className="flex min-h-16 items-center gap-3 px-4 py-2"
              >
                {e.type === 'session' ? <SessionRow s={e.item} /> : <HoopsRow h={e.item} />}
              </LongPressRow>
            ))}
          </div>
        </section>
      ))}
      <p className="px-1 pb-2 text-center text-xs text-muted">Press and hold an entry for more options.</p>

      {editing && <SessionEditor key={editing.id} session={editing} history={sessions} settings={settings} onClose={() => setEditSession(null)} />}

      <Sheet open={editHoops !== null} onClose={() => setEditHoops(null)} title="Edit hoops session">
        {editHoops && (
          <HoopsForm
            key={editHoops.id}
            initial={editHoops}
            submitLabel="Save changes"
            onSave={async (h) => {
              await db.hoops.put({ ...h, id: editHoops.id })
              setEditHoops(null)
              toast('Hoops session updated')
            }}
          />
        )}
      </Sheet>
    </div>
  )
}

function SessionRow({ s }: { s: Session }) {
  const sets = s.blocks.reduce((a, b) => a + b.sets.length, 0)
  const done = s.blocks.filter((b) => b.done).length
  return (
    <>
      <div
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.completed ? 'bg-accent text-accent-ink' : 'border-2 border-line text-transparent'}`}
        aria-label={s.completed ? 'Completed' : 'Not completed'}
      >
        <CheckIcon width={18} height={18} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{s.title}</div>
        <div className="text-sm text-muted">
          {s.minutes} min · {done}/{s.blocks.length} blocks{sets ? ` · ${sets} ${sets === 1 ? 'set' : 'sets'}` : ''}
        </div>
      </div>
    </>
  )
}

function HoopsRow({ h }: { h: HoopsSession }) {
  const sh = shooting([h])
  return (
    <>
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">
        {sh.pct === null ? '–' : `${Math.round(sh.pct)}%`}
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Hoops</div>
        <div className="text-sm text-muted">
          {h.minutes} min · {sh.makes}/{sh.attempts} shots{h.suicides ? ` · ${h.suicides} suicides` : ''}
        </div>
      </div>
    </>
  )
}

function SessionEditor({ session, history, settings, onClose }: { session: Session; history: Session[]; settings: Settings; onClose: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const [date, setDate] = useState(session.date)
  const [minutes, setMinutes] = useState(String(session.minutes))
  const [completed, setCompleted] = useState(session.completed)
  const [note, setNote] = useState(session.note ?? '')
  const close = () => {
    setOpen(false)
    setTimeout(onClose, 260)
  }
  const id = session.id!

  return (
    <Sheet open={open} onClose={close} title={session.title}>
      <div className="space-y-3 pb-2">
        <div className="flex gap-2">
          <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="flex-1" />
          <NumberInput label="Minutes" suffix="min" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-surface px-4">
          <span className="font-medium">Completed</span>
          <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
        </label>
        <OptionalNote value={note} onChange={setNote} />
        <Button
          className="w-full"
          onClick={async () => {
            if (!date) return toast('Pick a date')
            await updateSession(id, (s) => {
              s.date = date
              s.weekday = new Date(date + 'T00:00').getDay() as Session['weekday']
              s.minutes = Math.max(0, Math.round(Number(minutes) || 0))
              s.completed = completed
              s.note = note.trim() || undefined
            })
            toast('Session updated')
            close()
          }}
        >
          Save details
        </Button>
        <h3 className="pt-2 text-sm font-semibold tracking-wide text-muted uppercase">Blocks and sets</h3>
        <p className="-mt-2 text-xs text-muted">Sets save as soon as you log or edit them.</p>
        {session.blocks.map((b, i) => (
          <BlockCard
            key={b.blockId + i}
            block={b}
            index={i}
            ensureSession={async () => id}
            date={session.date}
            history={history}
            settings={settings}
            live={false}
          />
        ))}
      </div>
    </Sheet>
  )
}
