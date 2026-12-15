import {useSyncExternalStore} from 'react'
import {flushSync} from 'react-dom'

type Mode = 'Light' | 'Dark'
const root = document.documentElement
const key = 'found.appearance'
const current = (): Mode => root.dataset.mode === 'Dark' ? 'Dark' : 'Light'
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useAppearance() {
  return useSyncExternalStore(subscribe, current)
}

// The dark layer covers the top of the screen. Move its lower edge down
// for night and back up for daylight, along the slope of the existing mesh.
function tideFrames(dark: boolean) {
  const w = window.innerWidth, h = window.innerHeight
  const slope = Math.min(.105 * w, .2 * h)
  const amp = Math.min(.06 * h, 54)
  const pad = slope + amp + 5
  return Array.from({length: 37}, (_, frame) => {
    const t = dark ? frame / 36 : 1 - frame / 36
    const k = t * t * (3 - 2 * t)
    const points = ['-2px -2px', (w + 2) + 'px -2px']
    for (let j = 64; j >= 0; j--) {
      const u = j / 64
      const y = (h + 2 * pad) * k - pad + slope * (.5 - u) + Math.sin(u * 5.2 + k * 4.1) * amp
      points.push(((w + 4) * u - 2).toFixed(2) + 'px ' + y.toFixed(2) + 'px')
    }
    return {clipPath: 'polygon(' + points.join(',') + ')'}
  })
}

let active: ViewTransition | undefined
let requested = current()
let revision = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function change(mode: Mode, animate: boolean) {
  if (mode === requested) return
  requested = mode
  const id = ++revision
  active?.skipTransition()
  active = undefined
  delete root.dataset.tide
  if (mode === current()) return

  const dark = mode === 'Dark'
  root.dataset.tide = dark ? 'dark' : 'light'
  function apply() {
    if (id !== revision || current() === mode) return
    root.dataset.mode = mode
    root.dataset.theme = mode.toLowerCase()
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? '#0d1019' : '#ffffff'
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = dark ? '/favicon-dark.svg' : '/favicon.svg'
    // Commit every mounted switch before the browser captures the new view.
    flushSync(() => listeners.forEach(listener => listener()))
  }
  function finish() {
    if (id !== revision) return
    apply()
    // Resolve styles while the independent surface transitions are suppressed.
    void root.offsetWidth
    delete root.dataset.tide
    active = undefined
  }
  if (!animate || reduced.matches || document.hidden || !document.startViewTransition
      || !root.animate || !CSS.supports('clip-path', 'polygon(0 0,100% 0,0 100%)')) {
    finish()
    return
  }
  try {
    const frames = tideFrames(dark)
    const view = document.startViewTransition(apply)
    active = view
    view.ready.then(() => {
      if (id !== revision) return
      const wave = root.animate(frames, {
        duration: 570, easing: 'linear', fill: 'both',
        pseudoElement: dark ? '::view-transition-new(root)' : '::view-transition-old(root)',
      })
      // Older engines may ignore the pseudoElement option. Never clip the app itself.
      if (!(wave.effect as KeyframeEffect)?.pseudoElement) {
        wave.cancel()
        view.skipTransition()
      }
    }).catch(() => view.skipTransition())
    view.finished.then(finish, finish)
  } catch {
    finish()
  }
}

export function setAppearance(mode: Mode) {
  try { localStorage.setItem(key, JSON.stringify({mode})) } catch {}
  change(mode, true)
}

export function toggleAppearance() {
  setAppearance(requested === 'Light' ? 'Dark' : 'Light')
}

window.addEventListener('storage', e => {
  if (e.key !== key) return
  try {
    const mode = JSON.parse(e.newValue || '{}').mode
    if (mode === 'Light' || mode === 'Dark') change(mode, false)
  } catch {}
})
window.addEventListener('resize', () => active?.skipTransition())
reduced.addEventListener?.('change', () => { if (reduced.matches) active?.skipTransition() })
