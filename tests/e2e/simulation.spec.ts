import { expect, test, type Page } from '@playwright/test'

const clock = (page: Page) => page.getByTestId('sim-clock')
const buses = (page: Page) => page.getByTestId('bus')

async function busPosition(page: Page, id: number): Promise<number> {
  const value = await page.locator(`[data-testid="bus"][data-bus-id="${id}"]`).getAttribute('data-position')
  return Number(value)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('renders the default route, stops, and fleet', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'TransitFlow' })).toBeVisible()
  await expect(page.getByTestId('stop-marker')).toHaveCount(8)
  await expect(buses(page)).toHaveCount(6)
  await expect(page.getByTestId('route-length')).toHaveText('8,000 m')
  await expect(clock(page)).toHaveText('00:00:00')
  await expect(page.getByTestId('playback-status')).toHaveText('Ready')
})

test('single step advances time by one step and moves buses', async ({ page }) => {
  const before = await busPosition(page, 1)
  await page.getByRole('button', { name: 'Step' }).click()
  await expect(clock(page)).toHaveText('00:00:01')
  expect(await busPosition(page, 1)).toBeCloseTo(before + 8, 6)
})

test('start, pause, and reset control playback', async ({ page }) => {
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByTestId('playback-status')).toHaveText('Running')
  await expect(clock(page)).not.toHaveText('00:00:00')

  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByTestId('playback-status')).toHaveText('Paused')
  const paused = await clock(page).textContent()
  await page.waitForTimeout(400)
  await expect(clock(page)).toHaveText(paused ?? '')

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(clock(page)).toHaveText('00:00:00')
  await expect(page.getByTestId('playback-status')).toHaveText('Ready')
})

test('playback speed selection is reflected in the UI', async ({ page }) => {
  const sixty = page.getByRole('radio', { name: '60×' })
  await sixty.click()
  await expect(sixty).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Start' }).click()
  // 60× → roughly a simulated minute per real second.
  await expect(clock(page)).toHaveText(/^00:0[1-9]:/, { timeout: 5_000 })
})

test('changing parameters re-initializes the fleet', async ({ page }) => {
  await page.getByRole('button', { name: 'Step' }).click()
  await page.getByRole('slider', { name: 'Buses' }).fill('9')
  await expect(buses(page)).toHaveCount(9)
  await expect(page.getByTestId('fleet-row')).toHaveCount(9)
  await expect(clock(page)).toHaveText('00:00:00')

  await page.getByRole('slider', { name: 'Capacity' }).fill('80')
  await expect(page.getByTestId('occupancy').first()).toHaveText('0 / 80')

  await page.getByRole('slider', { name: 'Bus speed' }).fill('12')
  await page.getByRole('button', { name: 'Step' }).click()
  expect(await busPosition(page, 1)).toBeCloseTo(12, 6)
})

test('unimplemented features are labelled, with no fabricated metrics', async ({ page }) => {
  const pending = page.getByTestId('pending-panel')
  await expect(pending.getByText('Not implemented')).toBeVisible()
  await expect(pending.locator('.metric-value')).toHaveText(['—', '—', '—'])
  await expect(page.getByRole('radio', { name: /Headway holding/ })).toBeDisabled()
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fits the viewport and keeps controls usable', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.getByRole('list', { name: 'Stops' })).toBeVisible()
    await page.getByRole('button', { name: 'Step' }).click()
    await expect(clock(page)).toHaveText('00:00:01')
  })
})
