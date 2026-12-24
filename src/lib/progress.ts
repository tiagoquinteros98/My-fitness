import type { AppState, WorkoutSession, WorkoutSet } from '../types'
import { bestSet, estimated1RM, routineOf, setVolume } from './routine'

/**
 * How a session's best set compares with the previous time: 'mixed' is a change in weight that the
 * reps offset (more kg but few enough reps that it isn't clearly better, or the other way around).
 */
export type Trend = 'up' | 'down' | 'same' | 'mixed'

export interface ProgressCell {
  best: WorkoutSet
  sets: WorkoutSet[]
  /** Versus the last earlier session of the same routine day with this exercise. */
  change?: { trend: Trend; kg: number; reps: number }
}

export interface DayProgress {
  day: string
  /** Oldest first. */
  sessions: { id: string; date: string; moved: number; up: number; down: number }[]
  /** One row per exercise done at least once; cells line up with sessions. */
  rows: { name: string; timed: boolean; cells: (ProgressCell | null)[] }[]
  /** In the routine for this day but never logged on it. */
  pending: string[]
}

const doneSets = (session: WorkoutSession, name: string) =>
  (session.exercises[name] ?? []).filter((s): s is WorkoutSet => !!s && s.reps > 0)

/** Reps that are really seconds, e.g. a plank's "45 seg". */
export const isTimed = (state: AppState, name: string) =>
  /seg|min/i.test(routineOf(state).flatMap((d) => d.exercises).find((e) => e.n === name)?.r ?? '')

export function compareSets(now: WorkoutSet, before: WorkoutSet): { trend: Trend; kg: number; reps: number } {
  const kg = Math.round((now.kg - before.kg) * 10) / 10
  const reps = now.reps - before.reps
  if (kg === 0) return { trend: reps > 0 ? 'up' : reps < 0 ? 'down' : 'same', kg, reps }
  // From bodyweight to added weight (or back) there's no 1RM to compare; the weight decides.
  const strength = now.kg > 0 && before.kg > 0 ? estimated1RM(now) - estimated1RM(before) : kg
  return { trend: Math.sign(strength) === Math.sign(kg) ? (kg > 0 ? 'up' : 'down') : 'mixed', kg, reps }
}

/** Every session of a routine day side by side, each compared with the previous one. */
export function dayProgress(state: AppState, day: string): DayProgress {
  const planned = routineOf(state).find((d) => d.name === day)?.exercises.map((e) => e.n) ?? []
  const sessions = state.workouts
    .filter((w) => w.day === day && Object.keys(w.exercises).some((n) => doneSets(w, n).length))
    .sort((a, b) => a.date.localeCompare(b.date))
  const names = [...new Set([...planned, ...sessions.flatMap((w) => Object.keys(w.exercises))])]

  const rows = names.flatMap((name) => {
    let before: WorkoutSet | undefined
    const cells = sessions.map((w): ProgressCell | null => {
      const sets = doneSets(w, name)
      const best = bestSet(sets)
      if (!best) return null
      const cell = { best, sets, change: before && compareSets(best, before) }
      before = best
      return cell
    })
    return before ? [{ name, timed: isTimed(state, name), cells }] : []
  })

  return {
    day,
    sessions: sessions.map((w, i) => ({
      id: w.id,
      date: w.date,
      moved: Math.round(
        Object.keys(w.exercises).reduce((a, n) => a + doneSets(w, n).reduce((b, s) => b + setVolume(s), 0), 0),
      ),
      up: rows.filter((r) => r.cells[i]?.change?.trend === 'up').length,
      down: rows.filter((r) => r.cells[i]?.change?.trend === 'down').length,
    })),
    rows,
    pending: planned.filter((n) => !rows.some((r) => r.name === n)),
  }
}

/** Progress of each routine day, plus days no longer in the routine that still have sessions. */
export function allDaysProgress(state: AppState): DayProgress[] {
  const days = [...new Set([...routineOf(state).map((d) => d.name), ...state.workouts.map((w) => w.day)])]
  const inRoutine = new Set(routineOf(state).map((d) => d.name))
  return days.map((d) => dayProgress(state, d)).filter((d) => inRoutine.has(d.day) || d.sessions.length)
}

/** Every date an exercise was done, on any routine day, oldest first; bodyweight included. */
export function exerciseLog(state: AppState, name: string): { id: string; date: string; best: WorkoutSet; sets: WorkoutSet[] }[] {
  return state.workouts
    .flatMap((w) => {
      const sets = doneSets(w, name)
      const best = bestSet(sets)
      return best ? [{ id: w.id, date: w.date, best, sets }] : []
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}
