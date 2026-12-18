import AxeBuilder from '@axe-core/playwright'
import { PNG } from 'pngjs'
import { test, expect, input, add, addButton, box, rows, seed, undo } from './fixtures'

test('E15 клавиатура и возврат фокуса', async ({ page }) => {
  const draft = input(page)
  const task = box(page, 'Чай')
  const remove = page.getByRole('button', { name: 'Удалить задачу „Чай“' })
  const press = (key: string) => page.keyboard.press(key)
  await press('Tab')
  await expect(draft).toBeFocused()
  await page.keyboard.type('Чай')
  await press('Enter')
  await expect(draft).toBeFocused()
  await press('Tab')
  await expect(addButton(page)).toBeFocused()
  await press('Shift+Tab')
  await expect(draft).toBeFocused()
  await press('Tab')
  await press('Tab')
  await expect(task).toBeFocused()
  await press('Space')
  await expect(task).toBeChecked()
  await press('Space')
  await expect(task).not.toBeChecked()
  await press('Tab')
  await expect(remove).toBeFocused()
  await expect(remove).toHaveCSS('outline-style', 'solid')
  await press('Enter')
  await expect(undo(page)).toBeFocused()
  await expect(undo(page)).toHaveCSS('outline-style', 'solid')
  await expect(draft).toHaveAttribute('aria-invalid', 'false')
  await press('Space')
  await expect(task).toBeFocused()
  await expect(task).not.toBeChecked()
  await expect(task).toHaveCSS('outline-style', 'solid')
})

for (const width of [320, 390, 430]) {
  test.describe('Касания при ширине ' + width, () => {
    test.use({ viewport: { width, height: width === 320 ? 568 : 844 }, hasTouch: true })

    test('E16 длинная строка и зоны нажатия', async ({ page }) => {
      const long = 'Ш'.repeat(300)
      await page.evaluate(() => document.fonts.ready)
      const top = await input(page).evaluate(el => el.getBoundingClientRect().top)
      await add(page, long, 'Заказ')
      await page.evaluate(() => document.fonts.ready)
      expect(await input(page).evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(top, 0)
      await expect(rows(page)).toHaveText(['Заказ', long])
      const bounds = await page.evaluate(() => {
        const root = document.documentElement
        return {
          overflow: root.scrollWidth > root.clientWidth,
          clipped: Array.from(document.querySelectorAll('button, input, li label, li, li span, h1, header p'))
            .filter(el => {
              const { left, right, width, height } = el.getBoundingClientRect()
              const small = el.matches('button, input') && (width < 44 || height < 44)
              return small || left < 0 || right > root.clientWidth || el.scrollWidth > el.clientWidth + 1
            }).map(el => el.tagName),
        }
      })
      expect(bounds).toEqual({ overflow: false, clipped: [] })
      const last = rows(page).last()
      const text = await last.locator('span').boundingBox()
      const check = await box(page, long).boundingBox()
      const button = last.getByRole('button')
      const bin = await button.boundingBox()
      expect(text!.height).toBeGreaterThan(100)
      expect(check!.x + check!.width).toBeLessThanOrEqual(text!.x)
      expect(text!.x + text!.width).toBeLessThanOrEqual(bin!.x)
      expect(bin!.y).toBeCloseTo(check!.y)
      expect(check!.y).toBeCloseTo(text!.y)
      await box(page, long).tap()
      await expect(box(page, long)).toBeChecked()
      await expect(box(page, 'Заказ')).not.toBeChecked()
      await button.tap()
      await expect(rows(page)).toHaveText(['Заказ'])
      await expect(undo(page)).toBeInViewport()
      await undo(page).tap()
      await expect(box(page, long)).toBeChecked()
    })
  })
}

test('E19 удаление у конца списка из 100 задач', async ({ page }) => {
  await seed(page, JSON.stringify(Array.from({ length: 100 }, (_, i) => ({
    id: String(i), text: 'Дело ' + (i + 1), completed: false,
  }))))
  await expect(rows(page)).toHaveCount(100)
  const last = box(page, 'Дело 100')
  await last.scrollIntoViewIfNeeded()
  await last.check()
  await rows(page).nth(98).getByRole('button').click()
  await expect(undo(page)).toBeInViewport({ ratio: 1 })
  await expect(last).toBeInViewport({ ratio: 1 })
  const button = await undo(page).boundingBox()
  expect(button!.y + button!.height).toBeLessThanOrEqual((await last.boundingBox())!.y)
  await page.reload()
  await expect(rows(page)).toHaveCount(99)
  await expect(last).toBeChecked()
  await expect(box(page, 'Дело 99')).toHaveCount(0)
  await expect(undo(page)).toHaveCount(0)
})

test('E20 axe проверяет пустой список, задачи, ошибку и удаление', async ({ page }) => {
  const scan = async () => {
    await page.evaluate(() => document.fonts.ready)
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations).toEqual([])
  }
  await scan()
  await add(page, 'Заказ', 'Кофе')
  await box(page, 'Заказ').check()
  await scan()
  await addButton(page).click()
  await expect(input(page)).toHaveAccessibleDescription('Введите текст задачи')
  await scan()
  await rows(page).first().getByRole('button').click()
  await scan()
})

test('Внутри синего чекбокса виден светлый штрих', async ({ page }) => {
  await add(page, 'Проверка')
  const checkbox = box(page, 'Проверка')
  await checkbox.check()
  await page.mouse.move(0, 0)
  await expect.poll(async () => {
    const { data, width } = PNG.sync.read(await checkbox.screenshot({ scale: 'css' }))
    let white = 0
    let blue = 0
    // Центральный квадрат 14×14 не захватывает фон страницы и рамку.
    for (let y = 15; y < 29; y++) {
      for (let x = 15; x < 29; x++) {
        const i = (y * width + x) * 4
        if (data[i]! > 215 && data[i + 1]! > 215 && data[i + 2]! > 215) white++
        if (data[i]! < 90 && data[i + 2]! > 150) blue++
      }
    }
    return white > 10 && blue > 80
  }).toBe(true)
})

test('Выбор кандидата IME не отправляет черновик', async ({ page }) => {
  const field = input(page)
  // Firefox завершает собственную композицию во время fill, поэтому начинаем выбор после него.
  await field.fill('東京')
  await field.dispatchEvent('compositionstart')
  await field.press('Enter')
  await expect(rows(page)).toHaveCount(0)
  await expect(field).toHaveValue('東京')
  await field.dispatchEvent('compositionend', { data: '東京' })
  await field.press('Enter')
  await expect(rows(page)).toHaveText(['東京'])
})
