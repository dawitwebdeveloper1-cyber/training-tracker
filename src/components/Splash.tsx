import { useLayoutEffect, useRef, type RefObject } from 'react'

// About 2 seconds, then straight into the home screen. Smooth ease-in-out only: no bounce, no spring.
const LOGO_IN = 400
const SEAMS_START = 150
const SEAM_DURATION = 380
const SEAM_GAP = 60
const TURN_START = 520
const TURN_DURATION = 650
const NAME_START = 450
const NAME_DURATION = 400
const REVEAL_START = 1250
const REVEAL_DURATION = 650
const STAGGER_START = 1500
const STAGGER_GAP = 40
const STAGGER_DURATION = 340
const STAGGER_MAX = 10 // later parts share the last slot so the intro never drags on

const CENTER_Y = 0.44

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The flat basketball logo. Seams are drawn as paths so the opening can draw them in. */
export function BallLogo({ size = 96, seamsHidden = false }: { size?: number; seamsHidden?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: 'block' }} aria-hidden="true">
      <defs>
        <clipPath id="ball-clip">
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#e2632b" />
      <g clipPath="url(#ball-clip)" fill="none" stroke="#1d1410" strokeWidth="4" strokeLinecap="round">
        {['M50 3v94', 'M3 50h94', 'M18 13c13 10 20 23 20 37s-7 27-20 37', 'M82 13c-13 10-20 23-20 37s7 27 20 37'].map((d) => (
          <path key={d} data-seam d={d} pathLength={1} strokeDasharray={seamsHidden ? '1 2' : undefined} strokeDashoffset={seamsHidden ? '1.01' : undefined} />
        ))}
      </g>
    </svg>
  )
}

/** Opening animation. Plays over the app, reveals it with a growing circle, then removes itself. */
export function Splash({ appRef, name, onDone }: { appRef: RefObject<HTMLDivElement | null>; name: string; onDone: () => void }) {
  const exitRef = useRef<HTMLDivElement>(null)
  const introRef = useRef<HTMLDivElement>(null)
  const ballRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const app = appRef.current
    if (!app) return onDone()
    const w = window.innerWidth
    const h = window.innerHeight
    const cx = w / 2
    const cy = h * CENTER_Y
    const cover = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 2
    const at = `at ${cx}px ${cy}px`

    // Hide the app until the reveal, and hold its parts back for the stagger.
    app.classList.add('intro')
    Object.assign(app.style, { position: 'relative', zIndex: '61', clipPath: `circle(0px ${at})` })

    const anims: Animation[] = []
    const timers: number[] = []
    const opts = (duration: number, delay = 0, easing = 'ease-in-out'): KeyframeAnimationOptions => ({ duration, delay, easing, fill: 'both' })

    anims.push(
      introRef.current!.animate(
        [
          { transform: 'scale(0.7)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        opts(LOGO_IN, 0, 'ease-out'),
      ),
    )
    ballRef.current!.querySelectorAll('[data-seam]').forEach((seam, i) =>
      // Start just past 1 so no round-cap dot shows before the line draws.
      anims.push(seam.animate([{ strokeDashoffset: 1.01 }, { strokeDashoffset: 0 }], opts(SEAM_DURATION, SEAMS_START + i * SEAM_GAP))),
    )
    anims.push(ballRef.current!.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(180deg)' }], opts(TURN_DURATION, TURN_START)))
    anims.push(
      nameRef.current!.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        opts(NAME_DURATION, NAME_START, 'ease-out'),
      ),
    )
    anims.push(
      exitRef.current!.animate(
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(1.35)', opacity: 0 },
        ],
        opts(REVEAL_DURATION, REVEAL_START),
      ),
    )
    const reveal = app.animate([{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${cover}px ${at})` }], opts(REVEAL_DURATION, REVEAL_START))
    anims.push(reveal)

    timers.push(
      window.setTimeout(() => {
        const parts = Array.from(app.querySelectorAll<HTMLElement>('[data-stagger]'))
        app.classList.remove('intro')
        parts.forEach((el, i) => {
          el.animate(
            [
              { opacity: 0, transform: 'translateY(8px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: STAGGER_DURATION, delay: Math.min(i, STAGGER_MAX) * STAGGER_GAP, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' },
          )
        })
        timers.push(window.setTimeout(finish, Math.min(parts.length, STAGGER_MAX) * STAGGER_GAP + STAGGER_DURATION))
      }, STAGGER_START),
    )

    function restore() {
      reveal.cancel()
      app!.classList.remove('intro')
      Object.assign(app!.style, { position: '', zIndex: '', clipPath: '' })
    }
    function finish() {
      restore()
      onDone()
    }

    // Cleanup only undoes; it never ends the intro (React dev mode mounts effects twice).
    return () => {
      timers.forEach(clearTimeout)
      anims.forEach((a) => a.cancel())
      restore()
    }
  }, [])

  return (
    <>
      <div className="fixed inset-0 z-60 bg-bg" aria-hidden="true" />
      <div
        className="pointer-events-none fixed z-62 flex flex-col items-center"
        style={{ left: '50%', top: `${CENTER_Y * 100}%`, transform: 'translate(-50%, -48px)' }}
        aria-hidden="true"
      >
        <div ref={exitRef} className="flex flex-col items-center">
          <div ref={introRef} style={{ opacity: 0 }}>
            <div ref={ballRef}>
              <BallLogo size={96} seamsHidden />
            </div>
          </div>
          <div ref={nameRef} className="mt-4 text-2xl font-bold tracking-tight whitespace-nowrap text-ink" style={{ opacity: 0 }}>
            {name}
          </div>
        </div>
      </div>
    </>
  )
}
