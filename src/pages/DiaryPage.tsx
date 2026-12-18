import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { actions, diaryOrder, nutrientsFor, useStore } from '../lib/store'
import { addDays, dayLabel } from '../lib/dates'
import BarcodeIcon from '../components/BarcodeIcon'
import GoalsCard from '../components/GoalsCard'
import { ChevronIcon } from '../components/Icons'
import { MACROS, MEALS, type DiaryEntry, type Meal } from '../types'

type Layout = Record<Meal, string[]>
const isMeal = (id: string): id is Meal => MEALS.some((m) => m.id === id)

interface Props {
  date: string
  onChangeDate: (date: string) => void
  onAddFood: (meal: Meal) => void
  onScanFood: (meal: Meal) => void
  onEditEntry: (entry: DiaryEntry) => void
}

export default function DiaryPage({ date, onChangeDate, onAddFood, onScanFood, onEditEntry }: Props) {
  const { diary, settings } = useStore()
  const entries = diary.filter((e) => e.date === date)
  const byId = new Map(entries.map((e) => [e.id, e]))

  // Drag and drop: while dragging, `dragLayout` holds where each entry would land.
  const saved = Object.fromEntries(
    MEALS.map((m) => [
      m.id,
      entries
        .filter((e) => e.meal === m.id)
        .sort((a, b) => diaryOrder(a) - diaryOrder(b))
        .map((e) => e.id),
    ]),
  ) as Layout
  const [dragLayout, setDragLayout] = useState<Layout | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const layout = dragLayout ?? saved
  const mealOf = (id: string, l: Layout): Meal | undefined => (isMeal(id) ? id : MEALS.find((m) => l[m.id].includes(id))?.id)

  const sensors = useSensors(
    // Mouse: drag after moving a few pixels, so a click still opens the entry.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Touch: hold for a moment, so scrolling and tapping keep working.
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
    setDragLayout(saved)
    navigator.vibrate?.(30)
  }

  /** Puts the dragged entry before or after the entry it's over, by which half it's on. */
  function place(l: Layout, { active, over }: DragOverEvent | DragEndEvent): Layout {
    const id = String(active.id)
    const from = mealOf(id, l)
    const to = over && mealOf(String(over.id), l)
    if (!from || !to || !over || over.id === active.id) return l
    const target = l[to].filter((x) => x !== id)
    const overIndex = target.indexOf(String(over.id))
    const dragged = active.rect.current.translated
    const below = dragged && dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2
    const index = overIndex < 0 ? target.length : overIndex + (below ? 1 : 0)
    const next = { ...l, [from]: l[from].filter((x) => x !== id) }
    next[to] = [...target.slice(0, index), id, ...target.slice(index)]
    return next
  }

  // Moving across meals happens while dragging, so the target meal opens a gap for it.
  function onDragOver(e: DragOverEvent) {
    if (!e.over || !dragLayout) return
    const from = mealOf(String(e.active.id), dragLayout)
    const to = mealOf(String(e.over.id), dragLayout)
    if (from && to && from !== to) setDragLayout(place(dragLayout, e))
  }

  function onDragEnd(e: DragEndEvent) {
    const final = place(dragLayout ?? saved, e)
    // Save positions only for meals whose content or order changed.
    const changed = MEALS.filter((m) => final[m.id].join() !== saved[m.id].join())
    actions.arrangeDiary(changed.flatMap((m) => final[m.id].map((entryId, order) => ({ id: entryId, meal: m.id, order }))))
    setDragLayout(null)
    setActiveId(null)
  }

  function onDragCancel() {
    setDragLayout(null)
    setActiveId(null)
  }

  const totals = entries.reduce(
    (acc, e) => {
      const n = nutrientsFor(e.food, e.grams)
      acc.kcal += n.kcal
      acc.protein += n.protein
      acc.carbs += n.carbs
      acc.fat += n.fat
      return acc
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  const remaining = settings.calorieGoal - Math.round(totals.kcal)

  return (
    <div className="page">
      <div className="date-nav">
        <button className="icon-btn" aria-label="Día anterior" onClick={() => onChangeDate(addDays(date, -1))}>
          <ChevronIcon dir="left" />
        </button>
        <span className="date-label">{dayLabel(date)}</span>
        <button className="icon-btn" aria-label="Día siguiente" onClick={() => onChangeDate(addDays(date, 1))}>
          <ChevronIcon dir="right" />
        </button>
      </div>

      <section className="board summary" aria-label="Calorías del día">
        <div className="board-head">
          <strong>{remaining < 0 ? 'Te pasaste' : 'Te quedan'}</strong>
          <span>Objetivo {settings.calorieGoal.toLocaleString('es-AR')} kcal</span>
        </div>
        <div className={`hero-num${remaining < 0 ? ' over' : ''}`}>
          <strong>{Math.abs(remaining).toLocaleString('es-AR')}</strong>
          <span>kcal</span>
        </div>
        <div className={`progress${remaining < 0 ? ' over' : ''}`}>
          <div style={{ width: `${Math.min(100, (totals.kcal / settings.calorieGoal) * 100)}%` }} />
        </div>
        <div className="board-line">
          <span>
            Comiste <b>{Math.round(totals.kcal).toLocaleString('es-AR')}</b> kcal
          </span>
        </div>
        <div className="macros">
          {MACROS.map((m) => {
            const eaten = Math.round(totals[m.id])
            const goal = settings.macroGoals[m.id]
            return (
              <div key={m.id} className={`macro${goal && eaten >= goal * 0.9 && eaten <= goal ? ' reached' : ''}`}>
                <span>{m.label}</span>
                <strong className={goal && eaten > goal ? 'over' : undefined}>
                  {eaten}
                  {goal ? <small> / {goal} g</small> : <small> g</small>}
                </strong>
                {goal ? (
                  <div className="progress thin">
                    <div style={{ width: `${Math.min(100, (eaten / goal) * 100)}%` }} />
                  </div>
                ) : null}
                {goal ? <small>{eaten > goal ? `+${eaten - goal} g` : `Faltan ${goal - eaten} g`}</small> : null}
              </div>
            )
          })}
        </div>
      </section>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        {MEALS.map((meal) => {
          const mealEntries = layout[meal.id].map((id) => byId.get(id)!).filter(Boolean)
          const mealKcal = mealEntries.reduce((s, e) => s + nutrientsFor(e.food, e.grams).kcal, 0)
          return (
            <MealCard key={meal.id} meal={meal.id} dragging={activeId !== null}>
              <div className="meal-header">
                <h3>{meal.label}</h3>
                <span className="meal-kcal">
                  <b>{Math.round(mealKcal)}</b> kcal
                </span>
              </div>
              <SortableContext items={layout[meal.id]} strategy={verticalListSortingStrategy}>
                {mealEntries.map((e) => (
                  <SortableEntry key={e.id} entry={e} onEdit={() => onEditEntry(e)} />
                ))}
              </SortableContext>
              <div className="meal-footer">
                <button className="link add" onClick={() => onAddFood(meal.id)}>
                  + Agregar alimento
                </button>
                <button
                  className="scan-shortcut"
                  onClick={() => onScanFood(meal.id)}
                  aria-label={`Escanear código de barras para ${meal.label}`}
                >
                  <BarcodeIcon size={18} />
                </button>
              </div>
            </MealCard>
          )
        })}
        <DragOverlay>{activeId && byId.get(activeId) ? <EntryRow entry={byId.get(activeId)!} overlay /> : null}</DragOverlay>
      </DndContext>

      <GoalsCard />
    </div>
  )
}

/** A meal card that also accepts drops, so an empty meal can receive entries. */
function MealCard({ meal, dragging, children }: { meal: Meal; dragging: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: meal })
  return (
    <section ref={setNodeRef} className={`card meal${dragging ? ' drop-target' : ''}${isOver ? ' over' : ''}`}>
      {children}
    </section>
  )
}

function SortableEntry({ entry, onEdit }: { entry: DiaryEntry; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id })
  return (
    <EntryRow
      entry={entry}
      onEdit={onEdit}
      rowRef={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      placeholder={isDragging}
      dragProps={{ ...attributes, ...listeners }}
    />
  )
}

function EntryRow({
  entry: e,
  onEdit,
  rowRef,
  style,
  placeholder,
  overlay,
  dragProps,
}: {
  entry: DiaryEntry
  onEdit?: () => void
  rowRef?: (el: HTMLElement | null) => void
  style?: React.CSSProperties
  placeholder?: boolean
  overlay?: boolean
  dragProps?: React.HTMLAttributes<HTMLElement>
}) {
  return (
    <div
      ref={rowRef}
      style={style}
      className={`entry draggable${placeholder ? ' placeholder' : ''}${overlay ? ' overlay' : ''}`}
      {...dragProps}
      aria-roledescription="alimento movible"
      onContextMenu={(ev) => ev.preventDefault()}
    >
      <span className="grip" aria-hidden>
        <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor">
          <circle cx="2" cy="2" r="1.5" />
          <circle cx="8" cy="2" r="1.5" />
          <circle cx="2" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="2" cy="14" r="1.5" />
          <circle cx="8" cy="14" r="1.5" />
        </svg>
      </span>
      <button className="entry-main" onClick={onEdit}>
        <span className="entry-name">{e.food.name}</span>
        <small>
          {e.food.brand ? `${e.food.brand}, ` : ''}
          {e.grams} g
        </small>
      </button>
      <span className="entry-kcal">{Math.round(nutrientsFor(e.food, e.grams).kcal)}</span>
      <button className="icon-btn danger" aria-label="Eliminar" onClick={() => actions.removeDiaryEntry(e.id)}>
        ×
      </button>
    </div>
  )
}
