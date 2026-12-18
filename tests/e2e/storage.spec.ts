import { test, expect, add, box, rows, seed, undo, input } from './fixtures'
import { storageKey } from '../../src/storage'

const existing = { id: 'existing', text: 'Работа', completed: true }
const warning = 'Изменения могут пропасть после обновления страницы'

for (const raw of ['{', JSON.stringify([existing, { ...existing, completed: 'false' }])]) {
  test('E13 при повреждении сохраняет оригинал ' + raw.slice(0, 2), async ({ page }) => {
    await seed(page, raw)
    await expect(page.getByText(/Исходные данные сохранены без изменений/)).toBeVisible()
    if (raw.startsWith('[')) await expect(box(page, existing.text)).toBeChecked()
    await add(page, 'Дело')
    await expect(box(page, 'Дело')).toBeVisible()
    await expect(page.getByText(warning, { exact: false })).toBeVisible()
    expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe(raw)
    expect(await page.evaluate(() => localStorage.getItem('other'))).toBe('keep')
  })
}

for (const operation of ['getItem', 'setItem'] as const) {
  test('E14 режим в памяти при отказе ' + operation, async ({ page }) => {
    const raw = JSON.stringify([existing])
    await page.addInitScript(({ operation, storageKey }) => {
      const original = Storage.prototype[operation]
      Storage.prototype[operation] = function (key: string, value?: string) {
        if (key === storageKey) {
          throw operation === 'getItem'
            ? new DOMException('Denied', 'SecurityError')
            : new DOMException('Full', 'QuotaExceededError')
        }
        return Reflect.apply(original, this, [key, value])
      }
    }, { operation, storageKey })
    await seed(page, raw)
    if (operation === 'getItem') {
      await expect(page.getByText(warning, { exact: false })).toBeVisible()
    } else {
      await expect(box(page, existing.text)).toBeChecked()
    }
    await add(page, 'Дело')
    const task = box(page, 'Дело')
    await task.check()
    await expect(task).toBeChecked()
    await rows(page).first().getByRole('button').click()
    await expect(task).toHaveCount(0)
    await undo(page).click()
    await expect(task).toBeChecked()
    await expect(page.getByText(warning, { exact: false })).toBeVisible()
    if (operation === 'setItem') {
      await expect(box(page, existing.text)).toBeChecked()
      expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe(raw)
    }
  })
}

test('E18 один профиль видит список, новый контекст пуст', async ({ context, page, browser, baseURL }) => {
  await add(page, 'Дело')
  const second = await context.newPage()
  await second.goto('./')
  await expect(box(second, 'Дело')).toBeVisible()
  const clean = await browser.newContext({ baseURL })
  try {
    const fresh = await clean.newPage()
    await fresh.goto('./')
    await expect(fresh.getByText('Пока задач нет')).toBeVisible()
    await expect(rows(fresh)).toHaveCount(0)
  } finally {
    await clean.close()
  }
})

test('Устаревшая вкладка предупреждает и не затирает более свежие данные', async ({ context, page }) => {
  const second = await context.newPage()
  await second.goto('./')
  await input(second).fill('Планы')
  await add(page, 'Сохранено')
  await expect(second.getByText(/другой вкладке/)).toBeVisible()
  await input(second).press('Enter')
  await expect(box(second, 'Планы')).toBeVisible()
  await page.reload()
  await expect(rows(page)).toHaveText(['Сохранено'])
})

test('Черновик не вызывает запись. Хранятся только задачи', async ({ page }) => {
  await input(page).fill('Черновик')
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  await input(page).press('Enter')
  await box(page, 'Черновик').check()
  const raw = await page.evaluate(key => localStorage.getItem(key), storageKey)
  expect(JSON.parse(raw!)).toEqual([{ id: expect.any(String), text: 'Черновик', completed: true }])
  await rows(page).getByRole('button').click()
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('[]')
  expect(await page.evaluate(() => localStorage.length)).toBe(1)
})
