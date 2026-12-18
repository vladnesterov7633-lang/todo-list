export interface Task {
  id: string
  text: string
  completed: boolean
}

export interface List {
  tasks: Task[]
  deleted?: { task: Task; index: number }
}

export function validate(draft: string) {
  const text = draft.trim()
  if (!text) return { error: 'Введите текст задачи' }
  if (Array.from(text).length > 300) return { error: 'Сократите задачу до 300 символов' }
  return { text }
}

export function createId() {
  // randomUUID недоступен по HTTP в локальной сети.
  return crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
}

export function prepend({ tasks, deleted }: List, text: string, id: string): List {
  return {
    tasks: [{ id, text, completed: false }, ...tasks],
    // До следующего удаления позицию сдвигают только новые задачи.
    deleted: deleted && { ...deleted, index: deleted.index + 1 },
  }
}

export function toggle(list: List, id: string): List {
  const tasks = list.tasks.map(task =>
    task.id === id ? { ...task, completed: !task.completed } : task,
  )
  return { ...list, tasks }
}

export function remove(list: List, id: string): List {
  const index = list.tasks.findIndex(task => task.id === id)
  const task = list.tasks[index]
  if (!task) return list
  return { tasks: list.tasks.filter(item => item.id !== id), deleted: { task, index } }
}

export function restore(list: List): List {
  if (!list.deleted) return list
  const { task, index } = list.deleted
  const tasks = [...list.tasks]
  tasks.splice(index, 0, task)
  return { tasks }
}
