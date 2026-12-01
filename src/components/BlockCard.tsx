import { useState } from 'react'
import type { LoggedSet, Session, SessionBlock, Settings } from '../types'
import { bestE1rmSet, describeSet, e1rmHow, lastSetFor } from '../lib/calc'
import { deleteSet, saveSet, updateSession } from '../lib/sessions'
import { fmt, weightLabel, weightOut } from '../lib/units'
import { uid } from '../lib/uid'
import { CheckIcon, ChevronIcon, MedalIcon } from './icons'
import { LongPressRow } from './LongPress'
import { useStartRest } from './RestTimer'
import { emptyValues, SetForm, setFromValues, valuesFromSet, type SetValues } from './SetForm'
import { Sheet } from './Sheet'
import { ShowHow } from './ShowHow'
import { useToast } from './Toast'
import { Button, OptionalNote } from './ui'

interface Props {
  block: SessionBlock
  index: number
  /** Returns the stored session id, creating the session first if needed. */
  ensureSession: () => Promise<number>
  date: string
  history: Session[]
  settings: Settings
  /** Live = logging right now: starts the rest timer after each set. */
  live: boolean
  onOpenHoops?: () => void
}

export function BlockCard({ block, index, ensureSession, date, history, settings, live, onOpenHoops }: Props) {
  const toast = useToast()
  const startRest = useStartRest()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<SetValues>(emptyValues)
  const [note, setNote] = useState('')
  const [pending, setPending] = useState<LoggedSet | null>(null) // awaiting confirm
  const [editing, setEditing] = useState<LoggedSet | null>(null)
  const [editValues, setEditValues] = useState<SetValues>(emptyValues)
  const [editNote, setEditNote] = useState('')

  const logs = block.metric !== 'check'
  const last = logs ? lastSetFor(block, history, date) : null
  const nextLast = last ? last[Math.min(block.sets.length, last.length - 1)] : null
  const best = block.liftKey ? bestE1rmSet(block.sets) : null
  const isHoops = block.name.toLowerCase().includes('hoops') && onOpenHoops

  const toggleDone = async () => {
    const id = await ensureSession()
    await updateSession(id, (s) => {
      s.blocks[index].done = !s.blocks[index].done
    })
    if (!block.done) setOpen(false)
  }

  const askConfirm = () => {
    const fields = setFromValues(values, block.metric, settings)
    if (!fields) return toast('Fill in the numbers first')
    setPending({ id: uid(), at: Date.now(), ...fields, ...(note.trim() ? { note: note.trim() } : {}) })
  }

  const commit = async (set: LoggedSet, rest: boolean) => {
    const id = await ensureSession()
    const pr = await saveSet(id, index, set)
    toast(pr ? `New personal record: ${block.name} ${describeSet(set, block.metric, settings)}` : 'Set saved')
    if (rest && live) startRest(settings.restSeconds)
  }

  const removeSet = async (set: LoggedSet) => {
    const id = await ensureSession()
    const undo = await deleteSet(id, index, set.id)
    toast('Set deleted', undo)
  }

  const openEdit = (set: LoggedSet) => {
    setEditing(set)
    setEditValues(valuesFromSet(set, settings))
    setEditNote(set.note ?? '')
  }

  return (
    <div data-stagger className={`rounded-2xl border bg-surface ${block.done ? 'border-line opacity-80' : 'border-line'}`}>
      <div className="flex items-center gap-3 p-3">
        <button
          onClick={toggleDone}
          aria-label={block.done ? `Mark ${block.name} not done` : `Mark ${block.name} done`}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition-colors ${
            block.done ? 'border-accent bg-accent text-accent-ink' : 'border-line text-transparent'
          }`}
        >
          <CheckIcon />
        </button>
        <button className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <div className="min-w-0 flex-1">
            <div className={`font-semibold ${block.done ? 'text-muted line-through decoration-1' : ''}`}>{block.name}</div>
            <div className="truncate text-sm text-muted">
              {[block.detail, block.plannedMinutes ? `${block.plannedMinutes} min` : '', block.sets.length ? `${block.sets.length} logged` : '']
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <ChevronIcon className={`shrink-0 text-muted transition-transform duration-200 ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="space-y-3 border-t border-line p-3">
          {block.sets.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {block.sets.map((set, i) => (
                <li key={set.id}>
                  <LongPressRow
                    menuTitle={`Set ${i + 1}`}
                    onTap={() => openEdit(set)}
                    actions={[
                      { label: 'Edit', onSelect: () => openEdit(set) },
                      { label: 'Duplicate', onSelect: () => commit({ ...set, id: uid(), at: Date.now() }, false) },
                      { label: 'Delete', danger: true, onSelect: () => removeSet(set) },
                    ]}
                    className="flex min-h-12 items-center gap-3 px-3"
                  >
                    <span className="w-12 text-sm text-muted">Set {i + 1}</span>
                    <span className="tabular flex-1 font-semibold">{describeSet(set, block.metric, settings)}</span>
                    {set.pr && <MedalIcon className="text-accent" aria-label="Personal record" />}
                    {set.note && <span className="max-w-[35%] truncate text-xs text-muted">{set.note}</span>}
                  </LongPressRow>
                </li>
              ))}
            </ul>
          )}

          {best && (
            <div className="rounded-xl bg-surface-2 p-3">
              <div className="text-sm text-muted">Best estimated 1-rep max this session</div>
              <div className="tabular text-xl font-bold">
                {fmt(weightOut(best.value, settings))} {weightLabel(settings)}
              </div>
              <ShowHow lines={e1rmHow(best.set.weight!, best.set.reps!, settings)} />
            </div>
          )}

          {logs && (
            <>
              {nextLast && (
                <button
                  onClick={() => setValues(valuesFromSet(nextLast, settings))}
                  className="min-h-11 w-full rounded-xl border border-dashed border-line px-3 text-left text-sm"
                >
                  <span className="text-muted">Same as last time: </span>
                  <span className="font-semibold">{describeSet(nextLast, block.metric, settings)}</span>
                </button>
              )}
              <SetForm metric={block.metric} values={values} onChange={setValues} settings={settings} />
              <OptionalNote value={note} onChange={setNote} />
              <Button className="w-full" onClick={askConfirm}>
                Log set
              </Button>
            </>
          )}

          {isHoops && (
            <Button variant="soft" className="w-full" onClick={onOpenHoops}>
              Log shooting on Hoops
            </Button>
          )}
        </div>
      )}

      <Sheet open={pending !== null} onClose={() => setPending(null)} title="Save this set?">
        {pending && (
          <div className="space-y-4 pb-2">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-sm text-muted">{block.name}</div>
              <div className="tabular text-2xl font-bold">{describeSet(pending, block.metric, settings)}</div>
              {pending.note && <div className="mt-1 text-sm text-muted">{pending.note}</div>}
            </div>
            <div className="flex gap-2">
              <Button variant="soft" className="flex-1" onClick={() => setPending(null)}>
                Fix
              </Button>
              <Button
                className="flex-1"
                onClick={async () => {
                  const set = pending
                  setPending(null)
                  setNote('')
                  await commit(set, true)
                }}
              >
                Save
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${block.name}`}>
        {editing && (
          <div className="space-y-4 pb-2">
            <SetForm metric={block.metric} values={editValues} onChange={setEditValues} settings={settings} />
            <OptionalNote value={editNote} onChange={setEditNote} />
            <Button
              className="w-full"
              onClick={async () => {
                const fields = setFromValues(editValues, block.metric, settings)
                if (!fields) return toast('Fill in the numbers first')
                const set: LoggedSet = { id: editing.id, at: editing.at, ...fields, ...(editNote.trim() ? { note: editNote.trim() } : {}) }
                setEditing(null)
                await commit(set, false)
              }}
            >
              Save changes
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
