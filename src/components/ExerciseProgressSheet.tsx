import { useEffect } from 'react'
import { formatDate } from '../lib/dates'
import { familyColor, familyIndex, GROUP_FAMILIES, groupOfExercise } from '../lib/muscleGroups'
import { exerciseLog, isTimed } from '../lib/progress'
import { estimated1RM, setText } from '../lib/routine'
import { useStore } from '../lib/store'
import WeightChart from './WeightChart'

const shortDate = (iso: string) => formatDate(iso, { day: '2-digit', month: '2-digit' })

/** Bottom sheet with one exercise's progress: best set per session, chart and sessions. */
export default function ExerciseProgressSheet({ name, onClose }: { name: string; onClose: () => void }) {
  const state = useStore()
  const log = exerciseLog(state, name)
  const family = familyIndex(groupOfExercise(state, name))
  // Weighted exercises are charted by kg; bodyweight ones by reps (or seconds, for holds).
  const weighted = log.some((h) => h.best.kg > 0)
  const unit = weighted ? 'kg' : isTimed(state, name) ? 'seg' : 'reps'
  const history = weighted ? log.filter((h) => h.best.kg > 0) : log
  const value = (h: (typeof log)[number]) => (weighted ? h.best.kg : h.best.reps)
  const first = history[0]
  const last = history.at(-1)
  const change = first && last ? Math.round((value(last) - value(first)) * 10) / 10 : 0
  const moreReps = weighted && first && last ? last.best.reps - first.best.reps : 0
  // Added weight on a bodyweight exercise isn't the whole load, so its 1RM would mean nothing.
  const known1RM = weighted && history.length === log.length
  const record = history.length
    ? history.reduce((a, b) => ((weighted ? estimated1RM(b.best) > estimated1RM(a.best) : value(b) > value(a)) ? b : a))
    : undefined
  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })
  const text = (h: (typeof log)[number]) =>
    h.best.kg > 0 ? `${num(h.best.kg)} kg × ${h.best.reps}` : `${h.best.reps} ${isTimed(state, name) ? 'seg' : 'reps'}`

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Progreso de ${name}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <h2>{name}</h2>
            <span className="group-chip">
              <i style={{ background: familyColor(family) }} />
              {GROUP_FAMILIES[family].label}
            </span>
          </div>
          <button className="icon-btn" aria-label="Cerrar" onClick={onClose}>
            ×
          </button>
        </div>

        {history.length >= 2 ? (
          <>
            <WeightChart
              data={history.map((h) => ({ id: h.id, date: h.date, kg: value(h) }))}
              label={`Progreso de ${name}, en ${unit}`}
              unit={unit}
              color={familyColor(family)}
            />
            <p className="muted small">
              Mejor serie de cada sesión, en {unit}.{' '}
              {change > 0
                ? `Subiste ${num(change)} ${unit}`
                : change < 0
                  ? `Bajaste ${num(Math.abs(change))} ${unit}`
                  : moreReps
                    ? `Mismo peso, ${moreReps > 0 ? '+' : '−'}${Math.abs(moreReps)} ${Math.abs(moreReps) === 1 ? 'rep' : 'reps'}`
                    : 'Sin cambios'}{' '}
              desde el {shortDate(first!.date)}. Última: {text(last!)}.
              {record &&
                ` Récord: ${text(record)}${known1RM ? ` (1RM estimado ${Math.round(estimated1RM(record.best))} kg)` : ''}.`}
            </p>
          </>
        ) : (
          <p className="muted small">
            {log.length
              ? 'Con dos sesiones registradas ya se puede ver la tendencia.'
              : 'Todavía no registraste este ejercicio.'}
          </p>
        )}

        {log.length > 0 && (
          <table className="log">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Series</th>
              </tr>
            </thead>
            <tbody>
              {[...log].reverse().map((h) => (
                <tr key={h.id}>
                  <td>{formatDate(h.date, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                  <td>{h.sets.map((s) => (isTimed(state, name) ? setText(s).replace('reps', 'seg') : setText(s))).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
