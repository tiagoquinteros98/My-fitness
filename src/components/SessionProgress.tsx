import { useLayoutEffect, useRef, useState } from 'react'
import { formatDate, todayISO } from '../lib/dates'
import { allDaysProgress, type DayProgress, type ProgressCell } from '../lib/progress'
import { useStore } from '../lib/store'

const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })
const signed = (n: number) => `${n > 0 ? '+' : '−'}${num(Math.abs(n))}`
const dateLabel = (iso: string) => (iso === todayISO() ? 'Hoy' : formatDate(iso, { day: 'numeric', month: 'short' }))

/** Each routine day's latest session on the board; the chosen day's sessions side by side below. */
export default function SessionProgress({ onExercise }: { onExercise: (name: string) => void }) {
  const state = useStore()
  const days = allDaysProgress(state)
  const [chosen, setChosen] = useState<string | null>(null)
  const latest = days
    .filter((d) => d.sessions.length)
    .sort((a, b) => b.sessions.at(-1)!.date.localeCompare(a.sessions.at(-1)!.date))[0]
  const current = days.find((d) => d.day === chosen) ?? latest

  if (!current) {
    return (
      <section className="card">
        <h3>Progreso por sesión</h3>
        <p className="muted small">Cuando registres series en Entrenamiento, acá vas a ver cada sesión al lado de la anterior.</p>
      </section>
    )
  }

  return (
    <>
      <section className="board day-tiles" role="tablist" aria-label="Días de la rutina">
        {days.map((d) => (
          <DayTile key={d.day} progress={d} selected={d === current} onSelect={() => setChosen(d.day)} />
        ))}
      </section>
      <DayTable key={current.day} progress={current} onExercise={onExercise} />
    </>
  )
}

function DayTile({ progress, selected, onSelect }: { progress: DayProgress; selected: boolean; onSelect: () => void }) {
  const last = progress.sessions.at(-1)
  const count = progress.sessions.length
  return (
    <button role="tab" aria-selected={selected} className="day-tile" onClick={onSelect}>
      <span className="day-tile-name">{progress.day}</span>
      <strong>{last ? num(last.moved) : '—'}</strong>
      <small>{last ? `kg · ${dateLabel(last.date)}` : 'sin sesiones'}</small>
      <small className="day-tile-change">
        {count > 1 && last ? (
          last.up || last.down ? (
            <>
              {last.up > 0 && (
                <b className="up" aria-label={`${last.up} ejercicios subieron`}>
                  ▲ {last.up}
                </b>
              )}
              {last.down > 0 && (
                <b className="down" aria-label={`${last.down} ejercicios bajaron`}>
                  ▼ {last.down}
                </b>
              )}
            </>
          ) : (
            'sin cambios'
          )
        ) : count === 1 ? (
          '1ª sesión'
        ) : (
          ' '
        )}
      </small>
    </button>
  )
}

function DayTable({ progress, onExercise }: { progress: DayProgress; onExercise: (name: string) => void }) {
  const { day, sessions, rows, pending } = progress
  const scroller = useRef<HTMLDivElement>(null)
  const top = Math.max(1, ...sessions.map((s) => s.moved))

  // Open on the latest session; older ones are a swipe away.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [sessions.length])

  if (!sessions.length) {
    return (
      <section className="card">
        <h3>{day}</h3>
        <p className="muted small">Todavía no registraste ninguna sesión de {day}.</p>
      </section>
    )
  }

  return (
    <section className="card day-progress">
      <h3>
        {day} <span>{sessions.length === 1 ? '1 sesión' : `${sessions.length} sesiones`}</span>
      </h3>
      <div className="session-scroll" ref={scroller} tabIndex={0} role="region" aria-label={`Sesiones de ${day}`}>
        <table className="sessions">
          <thead>
            <tr>
              <th scope="col">
                <span>Kilos movidos</span>
              </th>
              {sessions.map((s, i) => (
                <th key={s.id} scope="col" className={i === sessions.length - 1 ? 'latest' : undefined}>
                  <b>{num(s.moved)}</b>
                  <i style={{ height: `${Math.max(2, (s.moved / top) * 48)}px` }} aria-hidden />
                  <span>{dateLabel(s.date)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">
                  <button onClick={() => onExercise(r.name)}>{r.name}</button>
                </th>
                {r.cells.map((cell, i) => (
                  <td key={sessions[i].id}>
                    {cell ? <Cell cell={cell} timed={r.timed} /> : <span className="none">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        {sessions.length === 1
          ? `Es la mejor serie de cada ejercicio (kg × reps). Cuando repitas ${day}, la sesión nueva aparece al lado con lo que subiste o bajaste.`
          : 'Es la mejor serie de cada ejercicio (kg × reps), comparada con la vez anterior. En gris: igual, o cambió el peso y las reps lo compensan.'}{' '}
        Tocá un ejercicio para ver todas sus series.
      </p>
      {pending.length > 0 && (
        <p className="muted small">
          <b>Sin registrar todavía:</b> {pending.join(', ')}.
        </p>
      )}
    </section>
  )
}

function Cell({ cell, timed }: { cell: ProgressCell; timed: boolean }) {
  const { best, change } = cell
  const unit = timed ? 'seg' : 'reps'
  return (
    <>
      <b>{best.kg > 0 ? `${num(best.kg)}×${best.reps}` : `${best.reps} ${unit}`}</b>
      {change && (
        <small className={change.trend}>
          {change.trend === 'up' && <span aria-hidden>▲ </span>}
          {change.trend === 'down' && <span aria-hidden>▼ </span>}
          {change.kg
            ? `${signed(change.kg)} kg`
            : change.reps
              ? `${signed(change.reps)} ${timed ? 'seg' : Math.abs(change.reps) === 1 ? 'rep' : 'reps'}`
              : 'igual'}
        </small>
      )}
    </>
  )
}
