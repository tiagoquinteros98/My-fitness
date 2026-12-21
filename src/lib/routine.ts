import type { AppState, Exercise, RoutineDay } from '../types.js'

export type { Exercise, RoutineDay }

const DEFAULT_ROUTINE_BY_DAY: Record<string, Exercise[]> = {
  Lunes: [
    { n: 'Sentadilla hack', g: 'Cuádriceps', s: 4, r: '8', rir: 'RIR 2', w: '90 kg' },
    { n: 'Prensa 45°', g: 'Cuádriceps', s: 3, r: '12', rir: 'RIR 2', w: '100 kg' },
    { n: 'Curl femoral acostado', g: 'Isquios/Glúteo', s: 3, r: '12', rir: 'RIR 0-1', w: '30 kg' },
    { n: 'Press inclinado mancuernas', g: 'Pecho', s: 4, r: '8', rir: 'RIR 2', w: '22 kg c/u' },
    { n: 'Aperturas en polea', g: 'Pecho', s: 3, r: '12', rir: 'RIR 0-1', w: '10 kg lado' },
    { n: 'Jalón al pecho supino', g: 'Espalda', s: 4, r: '10', rir: 'RIR 2', w: '55 kg' },
    { n: 'Remo sentado en polea', g: 'Espalda', s: 4, r: '10', rir: 'RIR 2', w: '45 kg' },
    { n: 'Elevaciones laterales', g: 'Hombro lateral', s: 4, r: '15', rir: 'al fallo', w: '6 kg c/u' },
    { n: 'Fondos de tríceps', g: 'Tríceps', s: 3, r: '8', rir: 'RIR 1', w: 'corporal' },
    { n: 'Plancha', g: 'Core', s: 2, r: '45 seg', rir: '—', w: 'corporal' },
  ],
  Miércoles: [
    { n: 'Máquina cuádriceps', g: 'Cuádriceps', s: 4, r: '12', rir: 'RIR 2', w: '70 kg' },
    { n: 'Estocadas con mancuernas', g: 'Cuádriceps', s: 3, r: '10', rir: 'RIR 2', w: '12 kg c/u' },
    { n: 'Hip thrust', g: 'Isquios/Glúteo', s: 4, r: '10', rir: 'RIR 2', w: '60 kg' },
    { n: 'Press de pecho en máquina', g: 'Pecho', s: 4, r: '10', rir: 'RIR 2', w: '80 kg' },
    { n: 'Flexiones', g: 'Pecho', s: 3, r: 'al fallo', rir: 'RIR 0', w: 'corporal' },
    { n: 'Jalón agarre neutro', g: 'Espalda', s: 4, r: '10', rir: 'RIR 2', w: '55 kg' },
    { n: 'Remo con mancuerna', g: 'Espalda', s: 3, r: '10', rir: 'RIR 2', w: '24 kg' },
    { n: 'Pájaros o face pull', g: 'Deltoide post.', s: 4, r: '15', rir: 'RIR 0-1', w: '5 kg c/u' },
    { n: 'Predicador barra recta', g: 'Bíceps', s: 4, r: '10', rir: 'RIR 0-1', w: '15 kg + barra' },
  ],
  Viernes: [
    { n: 'Sentadilla búlgara', g: 'Cuádriceps', s: 4, r: '10', rir: 'RIR 2', w: '10 kg c/u' },
    { n: 'Sentadilla hack', g: 'Cuádriceps', s: 3, r: '10', rir: 'RIR 2', w: '80 kg' },
    { n: 'Hiperextensiones 45°', g: 'Isquios/Glúteo', s: 3, r: '12', rir: 'RIR 1', w: 'corporal' },
    { n: 'Press plano mancuernas', g: 'Pecho', s: 4, r: '10', rir: 'RIR 2', w: '20 kg c/u' },
    { n: 'Cruces en polea', g: 'Pecho', s: 3, r: '12', rir: 'RIR 0-1', w: '10 kg lado' },
    { n: 'Remo en máquina', g: 'Espalda', s: 4, r: '10', rir: 'RIR 2', w: '50 kg' },
    { n: 'Jalón agarre ancho', g: 'Espalda', s: 3, r: '12', rir: 'RIR 2', w: '45 kg' },
    { n: 'Elevaciones laterales', g: 'Hombro lateral', s: 4, r: '15', rir: 'al fallo', w: '6 kg c/u' },
    { n: 'Curl martillo inclinado', g: 'Bíceps', s: 4, r: '10', rir: 'RIR 0-1', w: '10 kg c/u' },
    { n: 'Gemelos de pie', g: 'Gemelos', s: 4, r: '15', rir: 'al fallo', w: '40 kg' },
  ],
}

/** The routine the app started with; used until it's edited. */
export const DEFAULT_ROUTINE: RoutineDay[] = Object.entries(DEFAULT_ROUTINE_BY_DAY).map(([name, exercises]) => ({
  name,
  exercises,
}))

/** The user's routine; the original one until it's first edited. An empty list means it was deleted. */
export function routineOf(state: AppState): RoutineDay[] {
  return state.routine ?? DEFAULT_ROUTINE
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const weekdayOf = (name: string) => WEEKDAYS.indexOf(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim())

/**
 * Routine day to train on a date: the latest routine day named after a weekday that falls on or
 * before that date's weekday (Mon–Tue → Lunes, Wed–Thu → Miércoles, Fri–Sun → Viernes), wrapping
 * to the week's last one. Routines whose days aren't weekday names start on their first day.
 */
export function dayForDate(routine: RoutineDay[], iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const today = (new Date(y, m - 1, d).getDay() + 6) % 7 // Monday = 0
  const named = routine
    .map((day) => ({ name: day.name, wd: (weekdayOf(day.name) + 6) % 7 }))
    .filter((x) => weekdayOf(x.name) >= 0)
    .sort((a, b) => a.wd - b.wd)
  if (!named.length) return routine[0]?.name ?? ''
  return (named.filter((x) => x.wd <= today).at(-1) ?? named.at(-1)!).name
}

export const sessionId = (date: string, day: string) => `${date}|${day}`

export interface BestSet {
  date: string
  kg: number
  reps: number
  sets: number
}

/** Best set (heaviest) of every session where the exercise was logged, oldest first. */
export function exerciseHistory(state: AppState, name: string): BestSet[] {
  const out: BestSet[] = []
  for (const session of state.workouts) {
    const sets = (session.exercises[name] ?? []).filter((x): x is { kg: number; reps: number } => !!x && x.kg > 0 && x.reps > 0)
    if (!sets.length) continue
    const top = sets.reduce((a, b) => (b.kg > a.kg ? b : a))
    out.push({ date: session.date, kg: top.kg, reps: top.reps, sets: sets.length })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Exercises in the routine plus any with logged history, so removed ones stay reviewable. */
export function allExerciseNames(state: AppState): string[] {
  const names = routineOf(state).flatMap((d) => d.exercises.map((e) => e.n))
  for (const w of state.workouts) names.push(...Object.keys(w.exercises))
  return [...new Set(names)]
}

/** Direct sets per week by muscle group across the routine, with the 10–20 sets guideline. */
export function weeklyVolume(routine: RoutineDay[]): { group: string; sets: number; status: string }[] {
  const count: Record<string, number> = {}
  for (const ex of routine.flatMap((d) => d.exercises)) count[ex.g] = (count[ex.g] ?? 0) + ex.s
  return Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .map(([group, sets]) => ({
      group,
      sets,
      status: sets === 0 ? 'sin trabajo directo' : sets < 10 ? 'bajo el rango' : sets > 20 ? 'sobre el rango' : 'en rango',
    }))
}

/** Estimated one-rep max (Epley), capped at 12 reps where the formula stops being useful. */
export function estimated1RM(set: { kg: number; reps: number }): number {
  return set.kg * (1 + Math.min(set.reps, 12) / 30)
}

/**
 * Rest between sets: the exercise's own, else a suggestion from its reps (heavy low-rep work
 * rests longer): up to 6 reps 3:00, up to 8 2:30, up to 12 1:30, more (or timed holds) 1:00.
 */
export function restSeconds(ex: Exercise): { seconds: number; suggested: boolean } {
  if (ex.rest && ex.rest > 0) return { seconds: ex.rest, suggested: false }
  const reps = /seg|min/i.test(ex.r) ? NaN : parseInt(ex.r, 10)
  const seconds = Number.isNaN(reps) ? (/fallo/i.test(ex.r) ? 90 : 60) : reps <= 6 ? 180 : reps <= 8 ? 150 : reps <= 12 ? 90 : 60
  return { seconds, suggested: true }
}

/** 90 → "1:30". */
export function formatRest(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Kilos moved in a set, including its drop sets. */
export function setVolume(s: { kg: number; reps: number; drops?: { kg: number; reps: number }[] }): number {
  return s.kg * s.reps + (s.drops ?? []).reduce((a, d) => a + d.kg * d.reps, 0)
}

/** "92,5×8" plus its drops: "92,5×8 (drop 70×6, 50×5)"; bodyweight shows "10 reps". */
export function setText(s: { kg: number; reps: number; drops?: { kg: number; reps: number }[] }): string {
  const one = (x: { kg: number; reps: number }) =>
    x.kg > 0 ? `${x.kg.toLocaleString('es-AR', { maximumFractionDigits: 1 })}×${x.reps}` : `${x.reps} reps`
  const drops = (s.drops ?? []).filter((d) => d.reps > 0)
  return one(s) + (drops.length ? ` (drop ${drops.map(one).join(', ')})` : '')
}
