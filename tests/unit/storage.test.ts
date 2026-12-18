import { afterEach, expect, it, vi } from 'vitest'
import { loadTasks, saveTasks, storageKey } from '../../src/storage'

const tasks = [
  { id: 'one', text: 'Овёс ☕', completed: true },
  { id: 'two', text: 'Выбрать café', completed: false },
]

function setup(raw?: string) {
  const values = new Map([['other', 'keep']])
  if (raw !== undefined) values.set(storageKey, raw)
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
  }
  vi.stubGlobal('window', { localStorage: storage })
  return { values, storage }
}

afterEach(() => vi.unstubAllGlobals())

it.each([undefined, '[]', JSON.stringify(tasks)])('U08 старт с %s без записи и цикл чтения', raw => {
  const { storage, values } = setup(raw)
  expect(loadTasks()).toEqual({ tasks: raw ? JSON.parse(raw) : [], mode: 'saved' })
  expect(storage.setItem).not.toHaveBeenCalled()
  expect(saveTasks(tasks, 'saved')).toBe('saved')
  expect(loadTasks()).toEqual({ tasks, mode: 'saved' })
  expect(values.get('other')).toBe('keep')
})

it.each(['{', 'null', '{}', 'false', '[null, 1, "текст"]'])('U09 защищает исходник %s', raw => {
  const { values, storage } = setup(raw)
  const result = loadTasks()
  expect(result).toEqual({ tasks: [], mode: 'damaged' })
  expect(saveTasks(tasks, result.mode)).toBe('damaged')
  expect(storage.setItem).not.toHaveBeenCalled()
  expect(values.get(storageKey)).toBe(raw)
})

it('U09 оставляет первые корректные записи и не затирает смешанный массив', () => {
  const first = tasks[0]!
  const raw = JSON.stringify([
    { ...first, completed: 'false' }, first, { ...first, text: 'Повтор' },
    { ...first, id: ' ' }, { ...first, id: 1 }, { id: 'bad' },
    { ...first, id: 'empty', text: '\t' }, { ...first, id: 'long', text: 'a'.repeat(301) },
    { ...first, id: 'invalid', text: 1 }, tasks[1],
  ])
  const { values } = setup(raw)
  const result = loadTasks()
  expect(result).toEqual({ tasks, mode: 'damaged' })
  saveTasks([], result.mode)
  expect(values.get(storageKey)).toBe(raw)
})

it('U10 обрабатывает отказ при получении localStorage', () => {
  vi.stubGlobal('window', { get localStorage() { throw new Error('denied') } })
  expect(loadTasks()).toEqual({ tasks: [], mode: 'unavailable' })
  expect(saveTasks(tasks, 'saved')).toBe('unavailable')
})

it('U10 после отказа чтения не пишет', () => {
  const { storage } = setup()
  storage.getItem.mockImplementation(() => { throw new Error('denied') })
  const result = loadTasks()
  expect(result).toEqual({ tasks: [], mode: 'unavailable' })
  saveTasks(tasks, result.mode)
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('U10 не повреждает данные при исчерпании квоты', () => {
  const raw = JSON.stringify(tasks)
  const { storage, values } = setup(raw)
  storage.setItem.mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
  const result = loadTasks()
  expect(result.tasks).toEqual(tasks)
  const mode = saveTasks([], result.mode)
  expect(mode).toBe('unavailable')
  saveTasks([], mode)
  expect(storage.setItem).toHaveBeenCalledTimes(1)
  expect(values.get(storageKey)).toBe(raw)
  expect(values.get('other')).toBe('keep')
})
