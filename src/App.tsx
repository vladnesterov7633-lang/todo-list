import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { flushSync } from 'react-dom'
import { createId, prepend, remove, restore, toggle, validate, type List, type Task } from './tasks'
import { loadTasks, saveTasks, storageKey, type StorageMode } from './storage'
import ink from './ink.svg?inline'

function TaskForm({ onAdd }: { onAdd: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const [error, setError] = useState<string>()

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = input.current
    if (!field || composing.current) return

    const result = validate(field.value)
    setError(result.error)
    if (result.text !== undefined) {
      onAdd(result.text)
      field.value = ''
    }
    field.focus()
  }

  return (
    <form onSubmit={submit}>
      <div className="entry">
        <label className="visually-hidden" htmlFor="draft">Новая задача</label>
        <input
          id="draft"
          ref={input}
          placeholder="Что нужно сделать?"
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'error' : undefined}
          onCompositionStart={() => { composing.current = true }}
          onCompositionEnd={() => { composing.current = false }}
          onChange={event => {
            if (error) setError(validate(event.target.value).error)
          }}
        />
        <button className="add" type="submit">Добавить</button>
      </div>
      <p className="error" id="error" role="alert">{error}</p>
    </form>
  )
}

function EmptyList() {
  return (
    <div className="empty">
      <svg aria-hidden="true" width="144" height="120" viewBox="0 0 144 120">
        <g transform="rotate(-12 66 64)">
          <rect x="30" y="21" width="72" height="86" rx="6" fill="#e1e8fa" stroke="#93a6d6" strokeWidth="1.5" />
          <path d="M37 97h57m-57-5h57M37 87h57" stroke="#bdcbed" strokeWidth="1.5" />
        </g>
        <g transform="rotate(7 80 57)">
          <rect x="44" y="12" width="72" height="90" rx="6" fill="#fff" stroke="#7283a5" strokeWidth="1.75" />
          <path d="M58 31h29M58 42h40M58 53h21" stroke="#bbc5d8" strokeWidth="3" strokeLinecap="round" />
          <image href={ink} x="70" y="38" width="54" height="54" />
        </g>
      </svg>
      <p>Пока задач нет</p>
    </div>
  )
}

interface RowProps {
  task: Task
  onToggle: () => void
  onRemove: () => void
}

function TaskRow({ task, onToggle, onRemove }: RowProps) {
  return (
    <li className="row">
      <label>
        <input id={'task-' + task.id} type="checkbox" checked={task.completed} onChange={onToggle} />
        <span>{task.text}</span>
      </label>
      <button
        type="button"
        className="remove"
        aria-label={`Удалить задачу „${task.text}“`}
        onClick={onRemove}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none"
          stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 6.5h17M9 6.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5M5.5 7l.9 12a2 2 0 0 0 2 2h7.2a2 2 0 0 0 2-2l.9-12M10 10.5v6.3m4-6.3v6.3" />
        </svg>
      </button>
    </li>
  )
}

export function App() {
  const [list, setList] = useState<List & { mode: StorageMode }>(loadTasks)
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        setList(current => current.mode === 'saved' ? { ...current, mode: 'stale' } : current)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const { tasks, mode, deleted } = list
  const completed = tasks.filter(task => task.completed).length

  function commit(next: List) {
    const nextMode = saveTasks(next.tasks, mode)
    setList({ ...next, mode: nextMode })
  }

  function commitAndFocus(next: List, target: string) {
    flushSync(() => commit(next))
    const element = document.getElementById(target)
    element?.focus({ preventScroll: true })
    element?.scrollIntoView({ block: 'nearest' })
  }

  const rows = tasks.map(task => (
    <TaskRow
      key={task.id}
      task={task}
      onToggle={() => commit(toggle(list, task.id))}
      onRemove={() => commitAndFocus(remove(list, task.id), 'undo')}
    />
  ))

  return (
    <main>
      <header>
        <h1>Список задач</h1>
        <p className="progress" role="status">
          {tasks.length > 0 && `Готово ${completed} из ${tasks.length}`}
        </p>
      </header>
      <TaskForm onAdd={text => commit(prepend(list, text, createId()))} />
      {mode !== 'saved' && (
        <p className="warning" role="alert">
          {mode === 'damaged' && 'Часть данных повреждена. Исходные данные сохранены без изменений. '}
          {mode === 'stale' && 'Список изменился в другой вкладке. '}
          {mode === 'unavailable' && 'Хранилище браузера недоступно. '}
          Изменения могут пропасть после обновления страницы. Скопируйте важные задачи.
        </p>
      )}
      <p className="visually-hidden" role="status">
        {deleted && `Удалена задача „${deleted.task.text}“`}
      </p>
      {(tasks.length > 0 || deleted) && (
        <div className="tasks">
          {tasks.length > 0 && <ul role="list" aria-label="Задачи">{rows}</ul>}
          {deleted && (
            <div className="undo-row" style={{ gridRow: deleted.index + 1 }}>
              Задача удалена
              <button
                id="undo"
                type="button"
                aria-description={deleted.task.text}
                onClick={() => commitAndFocus(restore(list), 'task-' + deleted.task.id)}
              >
                Вернуть
              </button>
            </div>
          )}
        </div>
      )}
      {!tasks.length && <EmptyList />}
    </main>
  )
}
