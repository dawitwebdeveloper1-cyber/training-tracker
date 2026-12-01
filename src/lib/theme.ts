import type { Appearance, Palette } from '../types'

export const PALETTES: { key: Palette; label: string; swatch: string }[] = [
  { key: 'hardwood', label: 'Hardwood', swatch: '#e2632b' },
  { key: 'forest', label: 'Forest', swatch: '#2f6b4f' },
  { key: 'navy', label: 'Navy', swatch: '#2d4a7a' },
  { key: 'burgundy', label: 'Burgundy', swatch: '#8a2f3c' },
]

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

/** Apply appearance to <html> and cache it so index.html can apply it before first paint next time. */
export function applyTheme(appearance: Appearance, palette: Palette) {
  const dark = appearance === 'dark' || (appearance === 'auto' && darkQuery().matches)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.dataset.palette = palette
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
  localStorage.setItem('tt-theme', JSON.stringify({ appearance, palette }))
}

export function watchSystemTheme(onChange: () => void): () => void {
  const q = darkQuery()
  q.addEventListener('change', onChange)
  return () => q.removeEventListener('change', onChange)
}
