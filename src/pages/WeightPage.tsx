import { useState } from 'react'
import WeightChart from '../components/WeightChart'
import { actions, logout, useStore } from '../lib/store'
import { addDays, formatDate, todayISO } from '../lib/dates'

export default function WeightPage() {
  const { weights, settings } = useStore()
  const [date, setDate] = useState(todayISO())
  const [kg, setKg] = useState('')

  const latest = weights.at(-1)
  const first = weights[0]
  const change = latest && first ? latest.kg - first.kg : 0
  const toGoal = latest && settings.goalWeightKg ? latest.kg - settings.goalWeightKg : null

  // The daily number moves with water and food; the 7-day average is the signal (needs 3 weigh-ins).
  const avgOver = (from: string, to: string) => {
    const w = weights.filter((x) => x.date > from && x.date <= to)
    return w.length >= 3 ? w.reduce((a, x) => a + x.kg, 0) / w.length : null
  }
  const avg7 = latest ? avgOver(addDays(latest.date, -7), latest.date) : null
  const prevAvg7 = latest ? avgOver(addDays(latest.date, -14), addDays(latest.date, -7)) : null
  const weekDelta = avg7 !== null && prevAvg7 !== null ? Math.round((avg7 - prevAvg7) * 10) / 10 : null
  const kg1 = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const v = parseFloat(kg.replace(',', '.'))
    if (!(v > 0) || !date) return
    actions.logWeight(date, Math.round(v * 10) / 10)
    setKg('')
  }

  return (
    <div className="page">
      <section className="board weight-board" aria-label="Resumen de peso">
        <div className="board-head">
          <strong>{avg7 !== null ? 'Promedio de 7 días' : 'Último pesaje'}</strong>
          {latest && <span>{formatDate(latest.date, { day: 'numeric', month: 'short' })}</span>}
        </div>
        <div className="hero-num">
          <strong>{avg7 !== null ? kg1(avg7) : latest ? kg1(latest.kg) : '—'}</strong>
          <span>kg</span>
        </div>
        <div className="board-line">
          {avg7 !== null && latest && (
            <span>
              Hoy <b>{kg1(latest.kg)} kg</b>
            </span>
          )}
          {weekDelta !== null && (
            <span>
              <b className={weekDelta < 0 ? 'down' : weekDelta > 0 ? 'up' : ''}>
                {weekDelta > 0 ? '+' : weekDelta < 0 ? '−' : ''}
                {kg1(Math.abs(weekDelta))} kg
              </b>{' '}
              vs. la semana anterior
            </span>
          )}
          {!latest && <span>Anotá tu primer peso abajo.</span>}
          {latest && avg7 === null && <span>Con 3 pesajes en una semana ves el promedio.</span>}
        </div>
        <div className="stat-row">
          <div>
            <small>Cambio total</small>
            <strong className={change < 0 ? 'down' : change > 0 ? 'up' : ''}>
              {weights.length > 1 ? `${change > 0 ? '+' : change < 0 ? '−' : ''}${kg1(Math.abs(change))} kg` : '—'}
            </strong>
          </div>
          <div>
            <small>{toGoal === null ? 'Al objetivo' : toGoal > 0 ? 'Por bajar' : toGoal < 0 ? 'Por subir' : 'Objetivo'}</small>
            <strong>{toGoal === null ? '—' : toGoal === 0 ? '¡Logrado!' : `${kg1(Math.abs(toGoal))} kg`}</strong>
          </div>
        </div>
      </section>

      <form className="card form" onSubmit={submit}>
        <h3>Registrar peso</h3>
        <div className="amount-row">
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min={0}
            placeholder="kg"
            value={kg}
            onChange={(e) => setKg(e.target.value)}
          />
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button className="btn block" type="submit" disabled={!kg}>
          Guardar
        </button>
      </form>

      {weights.length > 0 && (
        <section className="card">
          <WeightChart data={weights} trend goal={settings.goalWeightKg} />
          <p className="chart-legend">
            <span>
              <i className="swatch-line" />
              Promedio 7 días
            </span>
            <span>
              <i className="swatch-dot" />
              Pesajes
            </span>
            {settings.goalWeightKg ? (
              <span>
                <i className="swatch-goal" />
                Objetivo
              </span>
            ) : null}
          </p>
        </section>
      )}

      <section className="card form">
        <label>
          Peso objetivo (kg)
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min={0}
            value={settings.goalWeightKg ?? ''}
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              actions.updateSettings({ goalWeightKg: v > 0 ? v : undefined })
            }}
          />
        </label>
      </section>

      {weights.length > 0 && (
        <>
          <h4 className="list-title">Historial</h4>
          <div className="card list">
            {[...weights].reverse().map((w, i, arr) => {
              const prev = arr[i + 1]
              const diff = prev ? w.kg - prev.kg : null
              return (
                <div key={w.id} className="entry">
                  <span className="entry-main static">
                    <span className="entry-name">{w.kg} kg</span>
                    <small>{formatDate(w.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</small>
                  </span>
                  {diff !== null && (
                    <span className={`diff ${diff > 0 ? 'over' : diff < 0 ? 'ok' : ''}`}>
                      {diff > 0 ? '+' : ''}
                      {diff.toFixed(1)}
                    </span>
                  )}
                  <button className="icon-btn danger" aria-label="Eliminar" onClick={() => actions.removeWeight(w.id)}>
                    ×
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      <button className="link center logout" onClick={() => void logout()}>
        Cerrar sesión
      </button>
    </div>
  )
}
