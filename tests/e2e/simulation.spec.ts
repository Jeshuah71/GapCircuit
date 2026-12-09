import { expect, test, type Page } from '@playwright/test'

const clock = (page: Page) => page.getByTestId('sim-clock')
const buses = (page: Page) => page.getByTestId('bus')

async function busPosition(page: Page, id: number): Promise<number> {
  const value = await page.locator(`[data-testid="bus"][data-bus-id="${id}"]`).getAttribute('data-position')
  return Number(value)
}

/** Current traffic speed factor of a route segment, as rendered from engine inputs. */
async function segmentFactor(page: Page, segment: number): Promise<number> {
  const value = await page.locator(`[data-testid="traffic-segment"][data-segment="${segment}"]`).getAttribute('data-factor')
  return Number(value)
}

async function stat(page: Page, id: string): Promise<number> {
  return Number((await page.getByTestId(`stat-${id}`).textContent())?.replace(/,/g, ''))
}

// Bus 1 starts at 0 m, on the Civic Center → Central Station segment (index 7).
const BUS1_SEGMENT = 7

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

test('single step advances time by one step and moves buses at traffic-adjusted speed', async ({ page }) => {
  // Since T-002 traffic scales speed: 8 m/s × the segment's factor for 1 s.
  const before = await busPosition(page, 1)
  const factor = await segmentFactor(page, BUS1_SEGMENT)
  expect(factor).toBeGreaterThan(0)
  expect(factor).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Step' }).click()
  await expect(clock(page)).toHaveText('00:00:01')
  expect(await busPosition(page, 1)).toBeCloseTo(before + 8 * factor, 2)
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
  const factor = await segmentFactor(page, BUS1_SEGMENT)
  await page.getByRole('button', { name: 'Step' }).click()
  expect(await busPosition(page, 1)).toBeCloseTo(12 * factor, 2)
})

test('unimplemented features are labelled, with no fabricated metrics', async ({ page }) => {
  const pending = page.getByTestId('pending-panel')
  await expect(pending.getByText('Not implemented', { exact: true })).toBeVisible()
  await expect(pending.locator('.metric-value')).toHaveText(['—', '—', '—', '—'])
  await expect(page.getByRole('radio', { name: /Headway holding/ })).toBeDisabled()
})

test('passengers arrive, board, and are delivered, with conserved totals', async ({ page }) => {
  await expect(page.getByTestId('stat-avg-wait')).toHaveText('—')
  await page.getByRole('radio', { name: '60×' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect.poll(() => stat(page, 'delivered'), { timeout: 15_000 }).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Pause' }).click()

  const generated = await stat(page, 'generated')
  const waiting = await stat(page, 'waiting')
  const onboard = await stat(page, 'onboard')
  const delivered = await stat(page, 'delivered')
  const boarded = await stat(page, 'boarded')
  expect(generated).toBe(waiting + onboard + delivered)
  expect(boarded).toBe(onboard + delivered)
  await expect(page.getByTestId('stat-avg-wait')).toHaveText(/\d+ (s|min)/)

  // Map queues and fleet occupancy agree with the counters.
  const queues = await page.getByTestId('stop-marker').evaluateAll((els) =>
    els.reduce((sum, el) => sum + Number(el.getAttribute('data-waiting')), 0),
  )
  expect(queues).toBe(waiting)
  const riders = await page.getByTestId('occupancy').evaluateAll((els) =>
    els.reduce((sum, el) => sum + Number(el.textContent?.split('/')[0]), 0),
  )
  expect(riders).toBe(onboard)

  await expect(page.getByTestId('event-row').first()).toBeVisible()
})

test('buses stop to board and show it in the fleet panel', async ({ page }) => {
  await page.getByRole('radio', { name: '60×' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.locator('[data-testid="bus"][data-status="boarding"]').first()).toBeAttached({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Pause' }).click()
  const boarding = await page.locator('[data-testid="bus"][data-status="boarding"]').count()
  const fleetBoarding = await page.locator('[data-testid="fleet-row"][data-status="boarding"]').count()
  expect(fleetBoarding).toBe(boarding)
})

test('traffic conditions are shown and configurable', async ({ page }) => {
  await expect(page.getByTestId('traffic-row')).toHaveCount(8)
  await expect(page.getByTestId('traffic-window')).toHaveText('00:00:00–00:05:00')

  await page.getByRole('slider', { name: 'Traffic variability' }).fill('0')
  await expect(page.locator('[data-testid="traffic-segment"][data-level="free"]')).toHaveCount(8)
  const factors = await page.getByTestId('traffic-segment').evaluateAll((els) => els.map((el) => el.getAttribute('data-factor')))
  expect(factors).toEqual(Array(8).fill('1.0000'))
})

test('the same seed reproduces the same run', async ({ page }) => {
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Step' }).click()
  const first = await page.getByTestId('bus').evaluateAll((els) => els.map((el) => el.getAttribute('data-position')))
  await page.getByRole('button', { name: 'Reset' }).click()
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Step' }).click()
  const second = await page.getByTestId('bus').evaluateAll((els) => els.map((el) => el.getAttribute('data-position')))
  expect(second).toEqual(first)
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('fits the viewport and keeps controls usable', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.getByRole('list', { name: 'Stops' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Stops' })).toContainText('0 waiting')
    await page.getByRole('button', { name: 'Step' }).click()
    await expect(clock(page)).toHaveText('00:00:01')
  })
})
