// Soft two-note chime for "rest done". iPhones only allow sound after a tap, so unlockAudio() runs on every logged set.
let ctx: AudioContext | null = null

export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    ctx = null
  }
}

export function chime() {
  if (!ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  ;[
    [0, 784],
    [0.2, 1046.5],
  ].forEach(([delay, freq]) => {
    const osc = ctx!.createOscillator()
    const gain = ctx!.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t + delay)
    gain.gain.exponentialRampToValueAtTime(0.16, t + delay + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.4)
    osc.connect(gain).connect(ctx!.destination)
    osc.start(t + delay)
    osc.stop(t + delay + 0.45)
  })
}
