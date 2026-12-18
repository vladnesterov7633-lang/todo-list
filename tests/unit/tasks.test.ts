import { describe, expect, it } from 'vitest'
import { prepend, remove, restore, toggle, validate } from '../../src/tasks'

const a = { id: 'a', text: 'А', completed: false }
const b = { id: 'b', text: 'Б', completed: true }
const c = { id: 'c', text: 'В', completed: false }
const initial = { tasks: [a, b, c] }

describe('Текст задачи', () => {
  it.each(['', '   ', '\t', '\u00a0'])('U01 отклоняет %j', value => {
    expect(validate(value)).toEqual({ error: 'Введите текст задачи' })
  })

  it('U02 сохраняет внутренние пробелы, регистр и символы', () => {
    expect(validate('  Позвонить  в офис ☕  ')).toEqual({ text: 'Позвонить  в офис ☕' })
  })

  it('U03 считает кодовые точки после удаления внешних пробелов', () => {
    for (const text of ['я', 'й'.repeat(299), 'ё'.repeat(300), 'а'.repeat(299) + '😀']) {
      expect(validate(' ' + text + ' ')).toEqual({ text })
    }
    expect(validate('я'.repeat(301))).toEqual({ error: 'Сократите задачу до 300 символов' })
  })
})

describe('Изменения списка', () => {
  it('U04 добавляет одноимённые задачи с разными ID в начало без мутаций', () => {
    const first = prepend({ tasks: [] }, 'А', 'a')
    const second = prepend(first, 'А', 'second')
    expect(second.tasks).toEqual([{ ...a, id: 'second' }, a])
    expect(first.tasks).toEqual([a])
  })

  it('U05 меняет только выбранную запись, два нажатия возвращают исходный список', () => {
    const result = toggle(initial, 'b')
    expect(result.tasks).toEqual([a, { ...b, completed: false }, c])
    expect(b.completed).toBe(true)
    expect(toggle(result, 'b')).toEqual(initial)
    expect(toggle(initial, '?')).toEqual(initial)
  })

  it('U06 возвращает запись один раз, сохраняя добавление и новую отметку', () => {
    const next = prepend(remove(initial, 'b'), 'Г', 'd')
    const restored = restore(toggle(next, 'c'))
    expect(restored.tasks).toEqual([
      { id: 'd', text: 'Г', completed: false }, a, b, { ...c, completed: true },
    ])
    expect(restore(restored)).toEqual(restored)
    expect(initial.tasks).toEqual([a, b, c])
  })

  it.each([
    { tasks: [a, b, c], id: 'a', left: [b, c] },
    { tasks: [a, b, c], id: 'c', left: [a, b] },
    { tasks: [a], id: 'a', left: [] },
  ])('U07 удаление $id из $tasks и возврат', ({ tasks, id, left }) => {
    const result = remove({ tasks }, id)
    expect(result.tasks).toEqual(left)
    expect(restore(result).tasks).toEqual(tasks)
  })

  it('U07 после двух удалений возвращает только последнее', () => {
    expect(restore(remove(remove(initial, 'b'), 'a')).tasks).toEqual([a, c])
  })
})
