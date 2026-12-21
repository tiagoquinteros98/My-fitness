import { useRef, useState } from 'react'
import AllProgressChart, { type ProgressSeries } from '../components/AllProgressChart'
import ExerciseProgressSheet from '../components/ExerciseProgressSheet'
import { formatDate, todayISO } from '../lib/dates'
import { familyColor, familyIndex, GROUP_FAMILIES, groupOfExercise } from '../lib/muscleGroups'
import {
  allExerciseNames,
  dayForDate,
  estimated1RM,
  exerciseHistory,
  formatRest,
  restSeconds,
  setText,
  setVolume,
  routineOf,
  sessionId,
  weeklyVolume,
  type Exercise,
} from '../lib/routine'
import { actions, useStore } from '../lib/store'
import { openTiktokApp, tiktokSearchUrl } from '../lib/tiktok'
import { restTimer, useRestTimer, useRestTimerState } from '../lib/restTimer'
import { useKeepScreenOnPref, useWakeLock, wakeLockSupported } from '../lib/wakeLock'
import { CheckIcon, CloseIcon, CopyIcon, DropIcon, PauseIcon, PlayIcon, SunIcon, TimerIcon } from '../components/Icons'
import type { AppState, WorkoutSession, WorkoutSet } from '../types'

type View = 'train' | 'progress'

const shortDate = (iso: string) => formatDate(iso, { day: '2-digit', month: '2-digit' })

export default function GymPage() {
  const [view, setView] = useState<View>('train')
  return (
    <div className="page gym">
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={view === 'train'} onClick={() => setView('train')}>
          Entrenamiento
        </button>
        <button role="tab" aria-selected={view === 'progress'} onClick={() => setView('progress')}>
          Progreso
        </button>
      </div>
      {view === 'train' ? <TrainView /> : <ProgressView />}
    </div>
  )
}

// --- Training log ---

function TrainView() {
  const state = useStore()
  // While this view is open the screen stays on (unless turned off), so it doesn't lock between sets.
  const [keepOn, setKeepOn] = useKeepScreenOnPref()
  const screenOn = useWakeLock(keepOn)
  const [date, setDate] = useState(todayISO())
  const routine = routineOf(state)
  const [chosenDay, setDay] = useState(() => dayForDate(routine, todayISO()))
  // The routine can change (e.g. edited through Claude): fall back if the chosen day is gone.
  const routineDay = routine.find((d) => d.name === chosenDay) ?? routine[0]
  const day = routineDay?.name ?? chosenDay
  // Set inputs are uncontrolled; bumping this remounts them empty after "Vaciar día".
  const [resets, setResets] = useState(0)
  const [progressOf, setProgressOf] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const id = sessionId(date, day)
  const session = state.workouts.find((w) => w.id === id)
  const exercises = routineDay?.exercises ?? []

  let done = 0
  let total = 0
  let moved = 0
  for (const ex of exercises) {
    total += ex.s
    for (const set of session?.exercises[ex.n] ?? []) {
      if (set && set.reps > 0) {
        done++
        moved += setVolume(set)
      }
    }
  }

  function updateSet(ex: Exercise, i: number, field: 'kg' | 'reps', raw: string) {
    // Read the latest session at the time of the edit, not the one from this render.
    const current = actions.getWorkout(id) ?? { id, date, day, exercises: {} }
    const sets = [...(current.exercises[ex.n] ?? [])]
    while (sets.length <= i) sets.push(null)
    const value = field === 'kg' ? parseFloat(raw.replace(',', '.')) || 0 : parseInt(raw, 10) || 0
    sets[i] = { kg: 0, reps: 0, ...sets[i], [field]: value }
    actions.saveWorkout({ ...current, exercises: { ...current.exercises, [ex.n]: sets } })
  }

  /** Changes the drop sets of set i (adds, edits or removes one). */
  function updateDrops(ex: Exercise, i: number, change: (drops: { kg: number; reps: number }[]) => { kg: number; reps: number }[]) {
    const current = actions.getWorkout(id) ?? { id, date, day, exercises: {} }
    const sets = [...(current.exercises[ex.n] ?? [])]
    while (sets.length <= i) sets.push(null)
    const set = { kg: 0, reps: 0, ...sets[i] }
    const drops = change([...(set.drops ?? [])])
    sets[i] = drops.length ? { ...set, drops } : { kg: set.kg, reps: set.reps }
    actions.saveWorkout({ ...current, exercises: { ...current.exercises, [ex.n]: sets } })
  }

  if (!routine.length) return <EmptyRoutine />

  return (
    <>
      <div className="days">
        {routine.map(({ name }) => (
          <button key={name} className="day" aria-pressed={name === day} onClick={() => setDay(name)}>
            {name}
          </button>
        ))}
      </div>
      <label className="datebar">
        Fecha de la sesión
        <input
          type="date"
          value={date}
          max={todayISO()}
          onChange={(e) => {
            const next = e.target.value || todayISO()
            setDate(next)
            setDay(dayForDate(routine, next))
          }}
        />
      </label>
      {wakeLockSupported && (
        <label className="keep-on">
          <span>
            <SunIcon />
            {keepOn ? (screenOn ? 'Pantalla siempre encendida' : 'Pantalla encendida: esperando permiso') : 'La pantalla se apaga sola'}
          </span>
          <input type="checkbox" role="switch" checked={keepOn} onChange={(e) => setKeepOn(e.target.checked)} />
        </label>
      )}

      <section className="card exercises">
        {exercises.map((ex) => (
          <ExerciseBlock
            key={`${id}|${ex.n}|${resets}`}
            ex={ex}
            session={session}
            state={state}
            date={date}
            onSet={(i, field, raw) => updateSet(ex, i, field, raw)}
            onAddDrop={(i) => updateDrops(ex, i, (d) => [...d, { kg: 0, reps: 0 }])}
            onDrop={(i, j, field, raw) =>
              updateDrops(ex, i, (d) => {
                const value = field === 'kg' ? parseFloat(raw.replace(',', '.')) || 0 : parseInt(raw, 10) || 0
                d[j] = { ...d[j], [field]: value }
                return d
              })
            }
            onRemoveDrop={(i, j) => {
              updateDrops(ex, i, (d) => d.filter((_, k) => k !== j))
              // Drop rows are uncontrolled: remount so the remaining ones show their own values.
              setResets((n) => n + 1)
            }}
            onShowProgress={() => setProgressOf(ex.n)}
          />
        ))}
      </section>

      <section className="card">
        <h3>Volumen semanal por grupo</h3>
        {weeklyVolume(routine).map((v) => (
          <div key={v.group} className="vol">
            <b>{v.sets}</b>
            <span className="vol-group">{v.group}</span>
            <span className={`vol-status${v.status === 'en rango' ? ' ok' : ''}`}>{v.status}</span>
          </div>
        ))}
        <p className="muted small">
          Series directas por semana en los tres días. Los jalones y remos suman bíceps y los press suman tríceps, así que
          el trabajo real de brazo es mayor al que figura acá.
        </p>
      </section>

      {progressOf && <ExerciseProgressSheet name={progressOf} onClose={() => setProgressOf(null)} />}

      <button className="link danger-link" onClick={() => setConfirmDelete(true)}>
        Borrar rutina
      </button>
      {confirmClear && session && (
        <ConfirmDialog
          title="¿Vaciar el día?"
          confirmLabel="Vaciar día"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            actions.deleteWorkout(id)
            setResets((n) => n + 1)
            setConfirmClear(false)
          }}
        >
          Se borran {done === 1 ? 'la serie registrada' : `las ${done} series registradas`} el {shortDate(date)} ({day}). Esto no se
          puede deshacer.
        </ConfirmDialog>
      )}
      {confirmDelete && <DeleteRoutineDialog sessions={state.workouts.length} onClose={() => setConfirmDelete(false)} />}

      <div className="gym-dock">
        <RestBar />
        <div className="gym-bar">
          <span>
            <b>{done}</b> de {total} series
            {moved > 0 && (
              <>
                {' · '}
                <b>{Math.round(moved).toLocaleString('es-AR')}</b> kg movidos
              </>
            )}
          </span>
          <div className="gym-bar-actions">
            <CopyResultButton text={session && done > 0 ? workoutSummaryText(state, session, exercises, day, date) : null} />
            <button className="btn ghost" disabled={!session} onClick={() => setConfirmClear(true)}>
              Vaciar día
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

function EmptyRoutine() {
  return (
    <section className="card empty-routine">
      <h3>No tenés una rutina</h3>
      <p className="muted small">
        Pedile a Claude que te arme una nueva (por ejemplo: “armame una rutina de 4 días para hipertrofia”), o volvé a la
        rutina con la que arrancó la app. Tu historial de series sigue en Progreso.
      </p>
      <button className="btn" onClick={() => actions.restoreDefaultRoutine()}>
        Usar la rutina inicial
      </button>
    </section>
  )
}

/** An explicit yes/no for destructive actions: what happens is spelled out, cancel is the easy way out. */
function ConfirmDialog({
  title,
  confirmLabel,
  children,
  onCancel,
  onConfirm,
}: {
  title: string
  confirmLabel: string
  children: React.ReactNode
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p className="muted small">{children}</p>
        <div className="dialog-actions">
          <button className="btn ghost" onClick={onCancel} autoFocus>
            Cancelar
          </button>
          <button className="btn danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function DeleteRoutineDialog({ sessions, onClose }: { sessions: number; onClose: () => void }) {
  const [withHistory, setWithHistory] = useState(false)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-label="Borrar rutina" onClick={(e) => e.stopPropagation()}>
        <h2>¿Borrar la rutina?</h2>
        <p className="muted small">
          Se borran todos los días y ejercicios. Después podés volver a la rutina inicial o pedirle a Claude una nueva.
        </p>
        {sessions > 0 && (
          <label className="check">
            <input type="checkbox" checked={withHistory} onChange={(e) => setWithHistory(e.target.checked)} />
            <span>
              Borrar también las series registradas ({sessions === 1 ? '1 sesión' : `${sessions} sesiones`}). Esto no se
              puede deshacer y perdés el progreso.
            </span>
          </label>
        )}
        <div className="dialog-actions">
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn danger"
            onClick={() => {
              actions.deleteRoutine(withHistory)
              onClose()
            }}
          >
            {withHistory ? 'Borrar rutina e historial' : 'Borrar rutina'}
          </button>
        </div>
      </div>
    </div>
  )
}

const kgText = (kg: number) => kg.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** The day's result as plain text, ready to paste in a chat or a note. */
function workoutSummaryText(state: AppState, session: WorkoutSession, exercises: Exercise[], day: string, date: string): string {
  const lines = [`gymbro · ${day} ${formatDate(date, { day: 'numeric', month: 'long' })}`, '']
  const names = [...new Set([...exercises.map((e) => e.n), ...Object.keys(session.exercises)])]
  const skipped: string[] = []
  let done = 0
  let moved = 0
  for (const name of names) {
    const sets = (session.exercises[name] ?? []).filter((s): s is WorkoutSet => !!s && s.reps > 0)
    if (!sets.length) {
      skipped.push(name)
      continue
    }
    done += sets.length
    moved += sets.reduce((a, s) => a + setVolume(s), 0)
    const shown = sets.map(setText).join(', ')
    const previous = exerciseHistory(state, name)
      .filter((h) => h.date < date)
      .at(-1)
    const best = Math.max(...sets.map((s) => s.kg))
    const change = previous && best > 0 ? Math.round((best - previous.kg) * 10) / 10 : 0
    lines.push(`${name}: ${shown}${change ? ` (${change > 0 ? '+' : '−'}${kgText(Math.abs(change))} kg vs. ${shortDate(previous!.date)})` : ''}`)
  }
  const planned = exercises.reduce((a, e) => a + e.s, 0)
  lines.push('', `Total: ${done}${planned ? ` de ${planned}` : ''} series · ${Math.round(moved).toLocaleString('es-AR')} kg movidos`)
  if (skipped.length) lines.push(`Sin registrar: ${skipped.join(', ')}`)
  return lines.join('\n')
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers or no permission: copy through a hidden text area.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/** Copies the day's result; says "Copiado" for a moment so you know it worked. */
function CopyResultButton({ text }: { text: string | null }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  return (
    <button
      className={`btn ghost copy-btn${state === 'copied' ? ' copied' : ''}`}
      disabled={!text}
      aria-live="polite"
      onClick={async () => {
        if (!text) return
        const ok = await copyText(text)
        setState(ok ? 'copied' : 'failed')
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setState('idle'), 2000)
      }}
    >
      {state === 'copied' ? <CheckIcon /> : <CopyIcon />}
      {state === 'copied' ? 'Copiado' : state === 'failed' ? 'No se pudo' : 'Copiar'}
    </button>
  )
}

/** The rest timer, shown above the day summary while a rest runs, is paused or just ended. */
function RestBar() {
  const { timer, left } = useRestTimer()
  if (!timer) return null
  const paused = timer.pausedLeft !== null
  if (timer.finishedAt) {
    return (
      <div className="rest-bar done" role="status">
        <div className="rest-info">
          <small>{timer.exercise}</small>
          <strong>A la próxima serie</strong>
        </div>
        <button className="rest-btn" onClick={() => restTimer.start(timer.exercise, timer.duration)}>
          Otra vez
        </button>
        <button className="btn rest-ok" onClick={() => restTimer.stop()}>
          Listo
        </button>
      </div>
    )
  }
  return (
    <div className="rest-bar" role="timer" aria-label={`Descanso de ${timer.exercise}`}>
      <div className="rest-info">
        <small>
          {paused ? 'En pausa' : 'Descanso'} · {timer.exercise}
        </small>
        <strong aria-live="off">{formatRest(left)}</strong>
      </div>
      <button className="rest-btn" onClick={() => restTimer.add(-15)} aria-label="Restar 15 segundos">
        −15
      </button>
      <button className="rest-btn" onClick={() => restTimer.add(15)} aria-label="Sumar 15 segundos">
        +15
      </button>
      <button
        className="rest-btn icon"
        onClick={() => (paused ? restTimer.resume() : restTimer.pause())}
        aria-label={paused ? 'Seguir' : 'Pausar'}
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </button>
      <button className="rest-btn icon" onClick={() => restTimer.stop()} aria-label="Terminar el descanso">
        <CloseIcon />
      </button>
      <div className="rest-progress" aria-hidden>
        <div style={{ transform: `scaleX(${timer.duration ? left / timer.duration : 0})` }} />
      </div>
    </div>
  )
}

function ExerciseBlock({
  ex,
  session,
  state,
  date,
  onSet,
  onAddDrop,
  onDrop,
  onRemoveDrop,
  onShowProgress,
}: {
  ex: Exercise
  session?: WorkoutSession
  state: AppState
  date: string
  onSet: (i: number, field: 'kg' | 'reps', raw: string) => void
  onAddDrop: (i: number) => void
  onDrop: (i: number, j: number, field: 'kg' | 'reps', raw: string) => void
  onRemoveDrop: (i: number, j: number) => void
  onShowProgress: () => void
}) {
  const sets = session?.exercises[ex.n] ?? []
  const previous = exerciseHistory(state, ex.n)
    .filter((h) => h.date < date)
    .at(-1)
  const rest = restSeconds(ex)
  const timer = useRestTimerState()
  const resting = timer?.exercise === ex.n && !timer.finishedAt
  const bestToday = sets.reduce((a, s) => (s && s.kg > 0 ? Math.max(a, s.kg) : a), 0)
  const delta = previous && bestToday > 0 ? Math.round((bestToday - previous.kg) * 10) / 10 : undefined

  return (
    <div className="ex">
      <div className="ex-head">
        <div>
          <div className="ex-name">{ex.n}</div>
          <div className="ex-meta">
            {ex.s} × {ex.r} · {ex.rir} · {ex.g}
          </div>
          <button
            className={`rest-chip${resting ? ' active' : ''}`}
            onClick={() => restTimer.start(ex.n, rest.seconds)}
            aria-label={`Empezar descanso de ${formatRest(rest.seconds)} para ${ex.n}`}
            title={rest.suggested ? 'Descanso sugerido según las repeticiones' : undefined}
          >
            <TimerIcon />
            {resting ? 'Descansando' : `Descanso ${formatRest(rest.seconds)}`}
          </button>
        </div>
        <div className="ex-actions">
        <button
          className="vid"
          onClick={onShowProgress}
          title={`Ver el progreso de ${ex.n}`}
          aria-label={`Ver el progreso de ${ex.n}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 3v18h18" />
            <path d="m7 15 4-4 3 3 6-6" />
          </svg>
        </button>
        <a
          className="vid"
          href={tiktokSearchUrl(ex.n)}
          target="_blank"
          rel="noopener"
          title={`Ver la técnica de ${ex.n} en TikTok`}
          aria-label={`Ver la técnica de ${ex.n} en TikTok`}
          onClick={(e) => {
            if (openTiktokApp(ex.n)) e.preventDefault()
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="2.5" y="5.5" width="13" height="13" rx="2.5" />
            <path d="M15.5 10.5 21 7.5v9l-5.5-3z" />
          </svg>
        </a>
        </div>
      </div>

      {previous ? (
        <div className="last">
          <b>
            {previous.kg}
            <small> × {previous.reps}</small>
          </b>
          <span>tu mejor serie del {shortDate(previous.date)}</span>
          {delta !== undefined && (
            <span className={`delta${delta > 0 ? ' up' : delta < 0 ? ' down' : ''}`}>
              {delta > 0 ? `+${delta} kg` : delta < 0 ? `${delta} kg` : 'igual'}
            </span>
          )}
        </div>
      ) : (
        <div className="last none">
          <b>—</b>
          <span>primera vez que lo registrás. Arrancá con {ex.w}</span>
        </div>
      )}

      <div className="sets">
        {Array.from({ length: ex.s }, (_, i) => {
          const cur = sets[i]
          const startRest = (v: string) => {
            if (parseInt(v, 10) > 0 && date === todayISO()) restTimer.start(ex.n, rest.seconds)
          }
          // A drop usually takes off 20–30%: suggest 75% of the previous weight, rounded to 2.5 kg.
          const dropHint = (kg: number) => (kg > 0 ? `≈ ${kgText(Math.max(2.5, Math.round((kg * 0.75) / 2.5) * 2.5))}` : 'peso')
          return (
            <div key={i} className="set-group">
            <div className={`set${cur && cur.reps > 0 ? ' filled' : ''}`}>
              <span className="set-n">{i + 1}</span>
              <SetField
                defaultValue={cur?.kg}
                unit="kg"
                label={`${ex.n}, serie ${i + 1}, peso`}
                decimal
                onChange={(v) => onSet(i, 'kg', v)}
              />
              <SetField
                defaultValue={cur?.reps}
                unit="reps"
                label={`${ex.n}, serie ${i + 1}, repeticiones`}
                onChange={(v) => onSet(i, 'reps', v)}
                // Finishing a set today (typing its reps and leaving the field) starts the rest.
                onCommit={startRest}
              />
              <button className="drop-add" onClick={() => onAddDrop(i)} aria-label={`Sumar drop set a la serie ${i + 1} de ${ex.n}`}>
                <DropIcon />
                <span>Drop</span>
              </button>
            </div>
            {(cur?.drops ?? []).map((d, j) => (
              <div key={j} className={`set drop${d.reps > 0 ? ' filled' : ''}`}>
                <span className="set-n" aria-hidden>
                  ↳
                </span>
                <SetField
                  defaultValue={d.kg}
                  unit="kg"
                  label={`${ex.n}, serie ${i + 1}, drop ${j + 1}, peso`}
                  placeholder={dropHint(j ? (cur?.drops?.[j - 1]?.kg ?? 0) : (cur?.kg ?? 0))}
                  decimal
                  onChange={(v) => onDrop(i, j, 'kg', v)}
                />
                <SetField
                  defaultValue={d.reps}
                  unit="reps"
                  label={`${ex.n}, serie ${i + 1}, drop ${j + 1}, repeticiones`}
                  onChange={(v) => onDrop(i, j, 'reps', v)}
                  // The drop ends the set: its reps start the rest too.
                  onCommit={startRest}
                />
                <button className="drop-remove" onClick={() => onRemoveDrop(i, j)} aria-label={`Quitar drop ${j + 1} de la serie ${i + 1}`}>
                  <CloseIcon />
                </button>
              </div>
            ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Uncontrolled so partial input like "22," isn't rewritten while typing. */
function SetField({
  defaultValue,
  unit,
  label,
  decimal,
  placeholder,
  onChange,
  onCommit,
}: {
  defaultValue?: number
  unit: string
  label: string
  placeholder?: string
  decimal?: boolean
  onChange: (raw: string) => void
  /** Called on leaving the field, only if its value changed while focused. */
  onCommit?: (raw: string) => void
}) {
  const focusValue = useRef('')
  return (
    <label className="set-field">
      <input
        type="number"
        inputMode={decimal ? 'decimal' : 'numeric'}
        step={decimal ? '0.5' : '1'}
        min={0}
        placeholder={placeholder ?? (decimal ? 'peso' : 'reps')}
        defaultValue={defaultValue ? defaultValue : ''}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => (focusValue.current = e.target.value)}
        onBlur={(e) => {
          if (onCommit && e.target.value !== focusValue.current) onCommit(e.target.value)
        }}
      />
      <span>{unit}</span>
    </label>
  )
}

// --- Progress per exercise ---

function ProgressView() {
  const state = useStore()
  const [highlight, setHighlight] = useState<number | null>(null)
  const [progressOf, setProgressOf] = useState<string | null>(null)
  const [importMsg, setImportMsg] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // One series per exercise with history, indexed to its first session's estimated 1RM.
  const series: (ProgressSeries & { last: { kg: number; reps: number } })[] = allExerciseNames(state).flatMap((name) => {
    const history = exerciseHistory(state, name)
    if (!history.length) return []
    const base = estimated1RM(history[0])
    return [
      {
        name,
        family: familyIndex(groupOfExercise(state, name)),
        points: history.map((h) => ({ date: h.date, kg: h.kg, reps: h.reps, pct: (estimated1RM(h) / base - 1) * 100 })),
        last: history.at(-1)!,
      },
    ]
  })
  const byFamily = GROUP_FAMILIES.map((f, i) => ({ ...f, i, items: series.filter((s) => s.family === i) })).filter(
    (f) => f.items.length && (highlight === null || highlight === f.i),
  )

  async function importFile(file: File) {
    try {
      const { sessions, weights } = actions.importTrainingBackup(JSON.parse(await file.text()))
      setImportMsg(`Copia importada: ${sessions} sesiones y ${weights} pesajes nuevos.`)
    } catch {
      setImportMsg('El archivo no se pudo leer. Tiene que ser la copia descargada del registro de entrenamiento.')
    }
  }

  return (
    <>
      <section className="card">
        <h3>Progreso de todos los ejercicios</h3>
        {series.length ? (
          <>
            <AllProgressChart series={series} highlight={highlight} onHighlight={setHighlight} />
            <p className="muted small">
              Cambio del 1RM estimado (con la mejor serie de cada sesión) respecto de la primera vez que registraste cada
              ejercicio, así todos entran en la misma escala. Tocá un grupo para resaltarlo.
            </p>
          </>
        ) : (
          <p className="muted small">Cuando registres series en Entrenamiento, acá vas a ver el progreso de cada ejercicio.</p>
        )}
      </section>

      {byFamily.map((f) => (
        <section key={f.label} className="card progress-group">
          <h4 className="group-chip">
            <i style={{ background: familyColor(f.i) }} />
            {f.label}
          </h4>
          {f.items.map((s) => {
            const pct = Math.round(s.points.at(-1)!.pct * 10) / 10
            return (
              <button key={s.name} className="progress-row" onClick={() => setProgressOf(s.name)}>
                <span className="entry-name">{s.name}</span>
                <small>
                  {s.last.kg} kg × {s.last.reps} · {s.points.length === 1 ? '1 sesión' : `${s.points.length} sesiones`}
                </small>
                <b>{s.points.length > 1 ? `${pct > 0 ? '+' : ''}${pct}%` : '—'}</b>
                <span className="chevron" aria-hidden>
                  ›
                </span>
              </button>
            )
          })}
        </section>
      ))}

      {progressOf && <ExerciseProgressSheet name={progressOf} onClose={() => setProgressOf(null)} />}

      <section className="card form">
        <h3>Importar el registro anterior</h3>
        <p className="muted small">
          Si usabas el registro de entrenamiento por separado, subí la copia que descargaste con “Descargar copia”. Se suman
          las sesiones y los pesajes de fechas que todavía no tengas.
        </p>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Elegir archivo
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
            e.target.value = ''
          }}
        />
        {importMsg && <p className="small">{importMsg}</p>}
      </section>
    </>
  )
}
