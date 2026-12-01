import { useLayoutEffect, useRef, type RefObject } from 'react'

// Timeline (ms) for the opening, per the spec.
const LOGO_IN = 450
const SEAMS_START = 200
const SEAM_DURATION = 420
const SEAM_GAP = 70
const TURN_START = 650
const TURN_DURATION = 750
const REVEAL_START = 1450
const REVEAL_DURATION = 700
const STAGGER_START = 1700
const STAGGER_GAP = 45
const STAGGER_DURATION = 380
const STAGGER_MAX = 14 // later parts share the last slot so the intro never drags on

const CENTER_Y = 0.46

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Opening animation. Plays over the app, reveals it with a growing circle, then removes itself. */
export function Splash({ appRef, onDone }: { appRef: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const exitRef = useRef<HTMLDivElement>(null)
  const introRef = useRef<HTMLDivElement>(null)
  const ballRef = useRef<SVGSVGElement>(null)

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

    anims.push(
      introRef.current!.animate(
        [
          { transform: 'scale(0.6)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: LOGO_IN, easing: 'ease-out', fill: 'both' },
      ),
    )
    ballRef.current!.querySelectorAll('[data-seam]').forEach((seam, i) =>
      anims.push(
        // Start just past 1 so no round-cap dot shows before the line draws.
        seam.animate([{ strokeDashoffset: 1.01 }, { strokeDashoffset: 0 }], {
          duration: SEAM_DURATION,
          delay: SEAMS_START + i * SEAM_GAP,
          easing: 'ease-in-out',
          fill: 'both',
        }),
      ),
    )
    anims.push(
      ballRef.current!.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
        duration: TURN_DURATION,
        delay: TURN_START,
        easing: 'ease-in-out',
        fill: 'both',
      }),
    )
    anims.push(
      exitRef.current!.animate(
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(1.5)', opacity: 0 },
        ],
        { duration: REVEAL_DURATION, delay: REVEAL_START, easing: 'ease-in-out', fill: 'both' },
      ),
    )
    const reveal = app.animate([{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${cover}px ${at})` }], {
      duration: REVEAL_DURATION,
      delay: REVEAL_START,
      easing: 'ease-in-out',
      fill: 'both',
    })
    anims.push(reveal)

    let staggerEnd = STAGGER_START
    timers.push(
      window.setTimeout(() => {
        const parts = Array.from(app.querySelectorAll<HTMLElement>('[data-stagger]'))
        app.classList.remove('intro')
        parts.forEach((el, i) => {
          el.animate(
            [
              { opacity: 0, transform: 'translateY(10px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: STAGGER_DURATION, delay: Math.min(i, STAGGER_MAX) * STAGGER_GAP, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' },
          )
        })
        staggerEnd = Math.min(parts.length, STAGGER_MAX) * STAGGER_GAP + STAGGER_DURATION
        timers.push(window.setTimeout(finish, staggerEnd))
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
        className="pointer-events-none fixed z-62"
        style={{ left: '50%', top: `${CENTER_Y * 100}%`, width: 108, height: 108, transform: 'translate(-50%, -50%)' }}
        aria-hidden="true"
      >
        <div ref={exitRef} className="h-full w-full">
          <div ref={introRef} className="h-full w-full" style={{ opacity: 0 }}>
            <svg ref={ballRef} viewBox="0 0 100 100" width="108" height="108" style={{ display: 'block' }}>
              <defs>
                <clipPath id="cl">
                  <circle cx="50" cy="50" r="46" />
                </clipPath>
              </defs>
              <circle cx="50" cy="50" r="46" fill="#e2632b" />
              <g clipPath="url(#cl)" fill="none" stroke="#1d1410" strokeWidth="3.6" strokeLinecap="round">
                {['M50 3v94', 'M3 50h94', 'M16 15c12 9 19 22 19 35s-7 26-19 35', 'M84 15c-12 9-19 22-19 35s7 26 19 35'].map((d) => (
                  <path key={d} data-seam d={d} pathLength={1} strokeDasharray="1 2" strokeDashoffset="1.01" />
                ))}
              </g>
            </svg>
          </div>
        </div>
      </div>
    </>
  )
}
