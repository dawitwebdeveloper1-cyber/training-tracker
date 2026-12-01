import { Component, type ReactNode } from 'react'
import { exportBackup } from '../lib/backup'

/** If a screen crashes, keep the app usable: your data is untouched, offer reload and a backup. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <p className="font-semibold">Something went wrong on this screen.</p>
        <p className="text-sm text-muted">Your data is safe on this phone. Reload to carry on.</p>
        <div className="flex gap-2">
          <button className="min-h-12 flex-1 rounded-xl bg-accent font-semibold text-accent-ink" onClick={() => location.reload()}>
            Reload
          </button>
          <button className="min-h-12 flex-1 rounded-xl bg-surface-2 font-semibold" onClick={() => exportBackup()}>
            Save a backup
          </button>
        </div>
      </div>
    )
  }
}
