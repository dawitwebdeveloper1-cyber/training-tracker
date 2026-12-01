import { useEffect, useRef, useState } from 'react'
import { usePlan, useSettings } from './db'
import { applyTheme, watchSystemTheme } from './lib/theme'
import { ErrorBoundary } from './components/ErrorBoundary'
import { GearIcon, HoopIcon, LogIcon, ProgressIcon, TodayIcon } from './components/icons'
import { RestTimerProvider } from './components/RestTimer'
import { prefersReducedMotion, Splash } from './components/Splash'
import { ToastProvider } from './components/Toast'
import { Hoops } from './screens/Hoops'
import { Log } from './screens/Log'
import { Progress } from './screens/Progress'
import { Settings } from './screens/Settings'
import { Today } from './screens/Today'

type Tab = 'today' | 'log' | 'progress' | 'hoops'

const TABS: { key: Tab; label: string; Icon: typeof TodayIcon }[] = [
  { key: 'today', label: 'Today', Icon: TodayIcon },
  { key: 'log', label: 'Log', Icon: LogIcon },
  { key: 'progress', label: 'Progress', Icon: ProgressIcon },
  { key: 'hoops', label: 'Hoops', Icon: HoopIcon },
]

export default function App() {
  const settings = useSettings()
  const plan = usePlan()
  const [tab, setTab] = useState<Tab>('today')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [splash, setSplash] = useState(() => !prefersReducedMotion())
  const appRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!settings) return
    applyTheme(settings.appearance, settings.palette)
    if (settings.appearance !== 'auto') return
    return watchSystemTheme(() => applyTheme(settings.appearance, settings.palette))
  }, [settings?.appearance, settings?.palette])

  const changeTab = (t: Tab) => {
    setTab(t)
    window.scrollTo({ top: 0 })
  }

  const ready = settings && plan

  return (
    <ToastProvider>
      <RestTimerProvider>
        <div ref={appRef} className="mx-auto min-h-full max-w-lg bg-bg">
          <header
            data-stagger
            className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg/95 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur"
          >
            <h1 className="text-2xl font-bold">{TABS.find((t) => t.key === tab)!.label}</h1>
            <button
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-muted"
            >
              <GearIcon width={20} height={20} />
            </button>
          </header>

          <main className="px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))]">
            {ready && (
              <ErrorBoundary key={tab}>
                {tab === 'today' && <Today settings={settings} plan={plan} goTo={changeTab} />}
                {tab === 'log' && <Log settings={settings} />}
                {tab === 'progress' && <Progress settings={settings} />}
                {tab === 'hoops' && <Hoops />}
              </ErrorBoundary>
            )}
          </main>

          <nav
            data-stagger
            className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
            aria-label="Main"
          >
            {TABS.map(({ key, label, Icon }) => (
              <button
                key={key}
                onClick={() => changeTab(key)}
                aria-current={tab === key ? 'page' : undefined}
                className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors ${tab === key ? 'text-accent' : 'text-muted'}`}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
        </div>

        {ready && <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} plan={plan} />}
        {splash && <Splash appRef={appRef} onDone={() => setSplash(false)} />}
      </RestTimerProvider>
    </ToastProvider>
  )
}
