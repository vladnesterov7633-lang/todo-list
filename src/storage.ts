import { validate, type Task } from './tasks'

export const storageKey = 'todo-list.ink-notes.tasks.v1'
export type StorageMode = 'saved' | 'damaged' | 'unavailable' | 'stale'
type LoadResult = { tasks: Task[]; mode: StorageMode }

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== 'object') return false
  const task = value as Partial<Task>
  return typeof task.id === 'string' && task.id.trim() !== '' &&
    typeof task.text === 'string' && validate(task.text).text === task.text &&
    typeof task.completed === 'boolean'
}

function parse(raw: string): LoadResult {
  const data: unknown = JSON.parse(raw)
  if (!Array.isArray(data)) return { tasks: [], mode: 'damaged' }

  const tasks: Task[] = []
  const seen = new Set<string>()
  for (const item of data) {
    if (!isTask(item) || seen.has(item.id)) continue
    const { id, text, completed } = item
    tasks.push({ id, text, completed })
    seen.add(id)
  }
  return { tasks, mode: tasks.length === data.length ? 'saved' : 'damaged' }
}

export function loadTasks(): LoadResult {
  let raw
  try {
    raw = window.localStorage.getItem(storageKey)
  } catch {
    return { tasks: [], mode: 'unavailable' }
  }
  if (raw === null) return { tasks: [], mode: 'saved' }
  try {
    return parse(raw)
  } catch {
    return { tasks: [], mode: 'damaged' }
  }
}

export function saveTasks(tasks: Task[], mode: StorageMode): StorageMode {
  if (mode !== 'saved') return mode
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(tasks))
    return 'saved'
  } catch {
    return 'unavailable'
  }
}
