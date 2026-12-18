import { useEffect, useState, useSyncExternalStore } from 'react'

// One rest timer for the whole app (you rest between sets of one exercise at a time).
// It stores the moment it ends, not a running count, so it stays right while the phone is
// locked or the app is in the background, and survives a reload.

export interface RestTimer {
  exercise: string
  /** Total length in seconds (grows with +15 s). */
  duration: number
  /** When it ends (ms since epoch); null while paused. */
  endAt: number | null
  /** Seconds left while paused. */
  pausedLeft: number | null
  /** Set once it reached zero, until dismissed. */
  finishedAt: number | null
}

const KEY = 'gymbro:rest-timer'
let timer: RestTimer | null = read()
let finishTimeout: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function read(): RestTimer | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as RestTimer) : null
  } catch {
    return null
  }
}

function set(next: RestTimer | null) {
  timer = next
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage unavailable: the timer still works for this page.
  }
  schedule()
  listeners.forEach((l) => l())
}

export function secondsLeft(t: RestTimer, now = Date.now()): number {
  if (t.pausedLeft !== null) return t.pausedLeft
  return t.endAt ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : 0
}

function schedule() {
  clearTimeout(finishTimeout)
  if (timer?.endAt && !timer.finishedAt) {
    finishTimeout = setTimeout(finish, Math.max(0, timer.endAt - Date.now()))
  }
}

function finish() {
  if (!timer || timer.finishedAt || !timer.endAt || timer.endAt > Date.now()) return
  const exercise = timer.exercise
  set({ ...timer, finishedAt: Date.now() })
  alert(exercise)
}

/** Vibration and a short double beep; a notification when the app isn't on screen. */
function alert(exercise: string) {
  navigator.vibrate?.([220, 110, 220, 110, 220])
  try {
    const ctx = new AudioContext()
    for (const at of [0, 0.22]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.12, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.16)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.17)
    }
    setTimeout(() => void ctx.close(), 600)
  } catch {
    // No audio: vibration and the on-screen state are enough.
  }
  if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
    void navigator.serviceWorker?.ready.then((reg) =>
      reg.showNotification('Terminó el descanso', {
        body: `${exercise}: vamos con la próxima serie.`,
        tag: 'rest-timer',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
      }),
    )
  }
}

// Catch up after the page was frozen in the background.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') finish()
  })
  schedule()
}

export const restTimer = {
  start(exercise: string, seconds: number) {
    // Ask once, on a tap, so a rest that ends with the phone in the pocket can notify.
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    set({ exercise, duration: seconds, endAt: Date.now() + seconds * 1000, pausedLeft: null, finishedAt: null })
  },
  pause() {
    if (timer?.endAt && !timer.finishedAt) set({ ...timer, pausedLeft: secondsLeft(timer), endAt: null })
  },
  resume() {
    if (timer?.pausedLeft !== null && timer?.pausedLeft !== undefined) {
      set({ ...timer, endAt: Date.now() + timer.pausedLeft * 1000, pausedLeft: null })
    }
  },
  /** Adds (or with a negative value, takes) seconds; never below zero. */
  add(seconds: number) {
    if (!timer || timer.finishedAt) return
    if (timer.pausedLeft !== null) {
      const left = Math.max(0, timer.pausedLeft + seconds)
      set({ ...timer, pausedLeft: left, duration: Math.max(timer.duration + seconds, left) })
    } else if (timer.endAt) {
      const endAt = Math.max(Date.now(), timer.endAt + seconds * 1000)
      set({ ...timer, endAt, duration: Math.max(1, timer.duration + seconds) })
      finish()
    }
  },
  stop() {
    set(null)
  },
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The current timer and its seconds left, re-rendering every 250 ms while it runs. */
export function useRestTimer(): { timer: RestTimer | null; left: number } {
  const t = useSyncExternalStore(subscribe, () => timer)
  const [, tick] = useState(0)
  const running = !!t?.endAt && !t.finishedAt
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [running])
  return { timer: t, left: t ? secondsLeft(t) : 0 }
}

/** The current timer without the per-second re-render (for labels that only need its state). */
export function useRestTimerState(): RestTimer | null {
  return useSyncExternalStore(subscribe, () => timer)
}
