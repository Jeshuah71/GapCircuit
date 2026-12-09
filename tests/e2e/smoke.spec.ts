import { expect, test } from '@playwright/test'

test('app boots without runtime errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/')

  await expect(page.locator('#root')).not.toBeEmpty()
  expect(errors).toEqual([])
})
