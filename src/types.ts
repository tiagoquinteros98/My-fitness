export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks'

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Desayuno' },
  { id: 'lunch', label: 'Almuerzo' },
  { id: 'dinner', label: 'Cena' },
  { id: 'snacks', label: 'Snacks' },
]

/** Nutrient values per 100 g of the food. */
export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface Food {
  id: string
  name: string
  brand?: string
  barcode?: string
  imageUrl?: string
  per100g: Nutrients
  /** Grams in one serving, when the product declares one. */
  servingGrams?: number
  /** When the food was saved to the user's database (ms since epoch). */
  savedAt?: number
}

export interface DiaryEntry {
  id: string
  date: string // YYYY-MM-DD
  meal: Meal
  food: Food
  grams: number
  /** ms since epoch; orders entries and "recent foods". */
  createdAt?: number
  /** Position within its meal after a manual reorder; unset entries go after, by createdAt. */
  order?: number
}

export interface WeightEntry {
  id: string
  date: string // YYYY-MM-DD
  kg: number
}

export type Macro = 'carbs' | 'fat' | 'protein'

export const MACROS: { id: Macro; label: string; kcalPerGram: number }[] = [
  { id: 'carbs', label: 'Carbs', kcalPerGram: 4 },
  { id: 'fat', label: 'Grasas', kcalPerGram: 9 },
  { id: 'protein', label: 'Proteínas', kcalPerGram: 4 },
]

export interface Settings {
  calorieGoal: number
  /** Daily macro targets in grams; unset means no target. */
  macroGoals: Partial<Record<Macro, number>>
  goalWeightKg?: number
}

export interface Exercise {
  /** Name; also the key sets are stored under (renaming through the MCP migrates history). */
  n: string
  /** Muscle group. */
  g: string
  /** Sets. */
  s: number
  /** Reps per set, e.g. "10" or "45 seg". */
  r: string
  rir: string
  /** Suggested starting weight, e.g. "22 kg c/u". */
  w: string
  /** Rest between sets, in seconds; unset means the suggestion from restSeconds(). */
  rest?: number
}

export interface RoutineDay {
  name: string // e.g. "Lunes"
  exercises: Exercise[]
}

export interface WorkoutSet {
  kg: number
  reps: number
  /** Drop sets done right after this set, with less weight. Part of the set, not extra sets. */
  drops?: { kg: number; reps: number }[]
}

/** One routine day trained on one date. Sets are by exercise name, in order (gaps are null). */
export interface WorkoutSession {
  id: string // `${date}|${day}`
  date: string // YYYY-MM-DD
  day: string // routine day, e.g. "Lunes"
  exercises: Record<string, (WorkoutSet | null)[]>
}

export interface AppState {
  diary: DiaryEntry[]
  weights: WeightEntry[]
  customFoods: Food[]
  workouts: WorkoutSession[]
  /** The training routine; undefined until edited (the app then uses the default one). */
  routine?: RoutineDay[]
  settings: Settings
}

/** A single change, applied both locally and on the server (POST /api/state). */
export type Op =
  | { type: 'putDiary'; entry: DiaryEntry }
  | { type: 'deleteDiary'; id: string }
  | { type: 'putWeight'; entry: WeightEntry }
  | { type: 'deleteWeight'; date: string }
  | { type: 'putFood'; food: Food }
  | { type: 'putSettings'; settings: Settings }
  | { type: 'putWorkout'; session: WorkoutSession }
  | { type: 'deleteWorkout'; id: string }
  | { type: 'putRoutine'; routine: RoutineDay[] }
  /** One-time upload of the data kept in the browser before the server existed. */
  | { type: 'import'; state: AppState }
