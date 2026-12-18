import { test as base, expect, type Page } from '@playwright/test'
import { storageKey } from '../../src/storage'

export { expect }

export const test = base.extend({
  page: async ({ page, context, baseURL }, use) => {
    const issues: string[] = []
    context.on('weberror', event => issues.push(event.error().message))
    context.on('console', message => {
      if (['error', 'warning'].includes(message.type())) issues.push(message.text())
    })
    context.on('requestfailed', request => issues.push('Сбой ' + request.url()))
    context.on('request', request => {
      if (!request.url().startsWith(baseURL!) && !request.url().startsWith('data:')) {
        issues.push('Внешний запрос ' + request.url())
      }
    })
    context.on('response', response => {
      if (response.status() >= 400) issues.push(response.status() + ' ' + response.url())
    })
    await page.goto('./')
    await input(page).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await use(page)
    expect(issues).toEqual([])
  },
})

export const input = (page: Page) => page.getByRole('textbox', { name: 'Новая задача' })
export const addButton = (page: Page) => page.getByRole('button', { name: 'Добавить', exact: true })
export const undo = (page: Page) => page.getByRole('button', { name: 'Вернуть', exact: true })
export const rows = (page: Page) => page.getByRole('listitem')
export const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })

export async function add(page: Page, ...names: string[]) {
  for (const name of names) {
    await input(page).fill(name)
    await input(page).press('Enter')
  }
}

export async function progress(page: Page, done: number, total: number) {
  await expect(page.getByText(`Готово ${done} из ${total}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(done)
  await expect(rows(page)).toHaveCount(total)
}

// Одноразовая загрузка. Последующие reload читают только результат работы приложения.
export async function seed(page: Page, raw: string) {
  await page.evaluate(({ storageKey, raw }) => {
    localStorage.setItem(storageKey, raw)
    localStorage.setItem('other', 'keep')
  }, { storageKey, raw })
  await page.reload()
}
