import { useEffect, useState } from 'react'

// Keeps the screen on while training (Screen Wake Lock API). The browser drops the lock when
// the app is hidden, so it's requested again each time the app comes back to the front.

const PREF_KEY = 'gymbro:keep-screen-on'

export const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator

/** Whether the user wants the screen kept on while training (on unless turned off). */
export function useKeepScreenOnPref(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(PREF_KEY) !== 'off'
    } catch {
      return true
    }
  })
  const set = (next: boolean) => {
    setOn(next)
    try {
      localStorage.setItem(PREF_KEY, next ? 'on' : 'off')
    } catch {
      // Not saved; it still applies until the app is closed.
    }
  }
  return [on, set]
}

/** Holds a screen wake lock while `active`; returns whether one is held right now. */
export function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!active || !wakeLockSupported) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const request = async () => {
      if (document.visibilityState !== 'visible' || lock) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void lock.release()
          return
        }
        setHeld(true)
        lock.addEventListener('release', () => {
          lock = null
          setHeld(false)
        })
      } catch {
        // Refused (battery saver, or the page isn't visible): the screen just locks as usual.
        setHeld(false)
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
      setHeld(false)
    }
  }, [active])
  return held
}
