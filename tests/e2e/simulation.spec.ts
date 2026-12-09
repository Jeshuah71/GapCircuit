import { expect, test, type Locator, type Page } from '@playwright/test'

const clock = (page: Page) => page.getByTestId('sim-clock')
const map = (page: Page, strategy: 'baseline' | 'optimized') => page.getByTestId(`map-${strategy}`)
const buses = (scope: Locator) => scope.getByTestId('bus')

async function positions(scope: Locator): Promise<string[]> {
  return buses(scope).evaluateAll((els) => els.map((el) => el.getAttribute('data-position') ?? ''))
}
async function busPosition(scope: Locator, id: number): Promise<number> {
  return Number(await scope.locator(`[data-testid="bus"][data-bus-id="${id}"]`).getAttribute('data-position'))
}
async function segmentFactor(scope: Locator, segment: number): Promise<number> {
  return Number(await scope.locator(`[data-testid="traffic-segment"][data-segment="${segment}"]`).getAttribute('data-factor'))
}
async function queueTotal(scope: Locator): Promise<number> {
  return scope.getByTestId('stop-marker').evaluateAll((els) => els.reduce((s, el) => s + Number(el.getAttribute('data-waiting')), 0))
}
async function runFor(page: Page, minutes: number) {
  await page.getByRole('radio', { name: '60×' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect.poll(async () => Number((await clock(page).textContent())?.slice(3, 5)), { timeout: 30_000 }).toBeGreaterThanOrEqual(minutes)
  await page.getByRole('button', { name: 'Pause' }).click()
}

// Bus 1 starts at 0 m, on the Civic Center → Central Station segment (index 7).
const BUS1_SEGMENT = 7

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('renders both strategies on the same city', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'GapCircuit' })).toBeVisible()
  for (const s of ['baseline', 'optimized'] as const) {
    await expect(map(page, s).getByTestId('stop-marker')).toHaveCount(8)
    await expect(buses(map(page, s))).toHaveCount(6)
  }
  expect(await positions(map(page, 'optimized'))).toEqual(await positions(map(page, 'baseline')))
  await expect(page.getByTestId('route-length')).toHaveText('8,000 m')
  await expect(clock(page)).toHaveText('00:00:00')
  await expect(page.getByTestId('playback-status')).toHaveText('Ready')
  await expect(page.getByTestId('charts-empty')).toBeVisible()
  await expect(page.getByText('Run the simulation to compare')).toBeVisible()
})

test('a single step advances both simulations together at traffic-adjusted speed', async ({ page }) => {
  const factor = await segmentFactor(map(page, 'baseline'), BUS1_SEGMENT)
  expect(await segmentFactor(map(page, 'optimized'), BUS1_SEGMENT)).toBe(factor) // shared traffic
  await page.getByRole('button', { name: 'Step' }).click()
  await expect(clock(page)).toHaveText('00:00:01')
  for (const s of ['baseline', 'optimized'] as const) {
    expect(await busPosition(map(page, s), 1)).toBeCloseTo(8 * factor, 2)
  }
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
  await expect(sixty).toBeChecked()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(clock(page)).toHaveText(/^00:0[1-9]:/, { timeout: 5_000 })
})

test('changing parameters restarts both strategies with the same fleet', async ({ page }) => {
  await page.getByRole('button', { name: 'Step' }).click()
  await page.getByRole('slider', { name: 'Buses' }).fill('9')
  for (const s of ['baseline', 'optimized'] as const) await expect(buses(map(page, s))).toHaveCount(9)
  await expect(page.getByTestId('fleet-row')).toHaveCount(9)
  await expect(clock(page)).toHaveText('00:00:00')

  await page.getByRole('slider', { name: 'Capacity' }).fill('80')
  await expect(page.getByTestId('occupancy').first()).toHaveText('0 / 80')

  await page.getByRole('slider', { name: 'Bus speed' }).fill('12')
  const factor = await segmentFactor(map(page, 'baseline'), BUS1_SEGMENT)
  await page.getByRole('button', { name: 'Step' }).click()
  for (const s of ['baseline', 'optimized'] as const) expect(await busPosition(map(page, s), 1)).toBeCloseTo(12 * factor, 2)
})

test('compares live metrics and charts them', async ({ page }) => {
  await runFor(page, 10)

  await expect(page.getByTestId('comparison-summary')).toBeVisible()
  const table = page.getByTestId('comparison-table')
  // Waiting passengers in the table match the queues drawn on each map.
  const waitingRow = table.getByTestId('row-waiting')
  const cells = waitingRow.locator('td')
  expect(Number((await cells.nth(0).textContent())?.replace(/,/g, ''))).toBe(await queueTotal(map(page, 'baseline')))
  expect(Number((await cells.nth(1).textContent())?.replace(/,/g, ''))).toBe(await queueTotal(map(page, 'optimized')))
  // Traditional operation never holds.
  await expect(table.getByTestId('row-holding').locator('td').first()).toHaveText('0 s')
  await expect(table.getByTestId('row-avg-wait').locator('td').first()).toHaveText(/\d+ (s|min)/)

  for (const id of ['wait', 'cv', 'waiting']) {
    await expect(page.getByTestId(`chart-${id}`).locator('.recharts-cartesian-grid')).toBeVisible()
    await expect(page.getByTestId(`chart-${id}`).locator('.recharts-line')).toHaveCount(2)
  }
})

test('shows the holding rule and lets the detail panel switch strategies', async ({ page }) => {
  await expect(page.getByTestId('holding-parameters')).toContainText('Central Station')
  await expect(page.getByTestId('holding-parameters')).toContainText('0.8')
  const panel = page.getByTestId('detail-panel')
  await expect(panel).toHaveAttribute('data-strategy', 'optimized')
  await page.getByRole('radio', { name: 'Traditional' }).click()
  await expect(panel).toHaveAttribute('data-strategy', 'baseline')
})

test('traffic is shared and configurable', async ({ page }) => {
  await expect(page.getByTestId('traffic-row')).toHaveCount(8)
  await page.getByRole('slider', { name: 'Traffic variability' }).fill('0')
  for (const s of ['baseline', 'optimized'] as const) {
    await expect(map(page, s).locator('[data-testid="traffic-segment"][data-level="free"]')).toHaveCount(8)
  }
})

test('the same seed reproduces the same run', async ({ page }) => {
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Step' }).click()
  const first = await positions(map(page, 'optimized'))
  await page.getByRole('button', { name: 'Reset' }).click()
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Step' }).click()
  expect(await positions(map(page, 'optimized'))).toEqual(first)
})

async function factors(scope: Locator): Promise<string[]> {
  return scope.getByTestId('traffic-segment').evaluateAll((els) => els.map((el) => el.getAttribute('data-factor') ?? ''))
}
async function stepTimes(page: Page, n: number) {
  for (let i = 0; i < n; i++) await page.getByRole('button', { name: 'Step' }).click()
}

test('applies an edited seed to both strategies and reproduces earlier seeds exactly', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Seed' })
  const apply = page.getByRole('button', { name: 'Apply seed' })
  await expect(input).toHaveValue('42')
  await expect(input).toHaveAttribute('aria-invalid', 'false')
  await expect(apply).toBeDisabled() // nothing to apply yet

  const traffic42 = await factors(map(page, 'baseline'))
  await stepTimes(page, 20)
  const run42 = { positions: await positions(map(page, 'optimized')), queues: await queueTotal(map(page, 'baseline')) }

  // Typing alone does not restart anything.
  await input.fill('7')
  await expect(page.getByTestId('seed-message')).toContainText('Not applied yet')
  await expect(clock(page)).toHaveText('00:00:20')
  await expect(page.getByTestId('seed')).toHaveText('42')

  await apply.click()
  await expect(page.getByTestId('seed')).toHaveText('7')
  await expect(clock(page)).toHaveText('00:00:00')
  await expect(page.getByTestId('playback-status')).toHaveText('Ready')
  await expect(apply).toBeDisabled()
  const traffic7 = await factors(map(page, 'baseline'))
  expect(await factors(map(page, 'optimized'))).toEqual(traffic7) // shared inputs
  expect(await positions(map(page, 'optimized'))).toEqual(await positions(map(page, 'baseline')))
  expect(traffic7).not.toEqual(traffic42)

  // Back to 42 (Enter submits): identical traffic and an identical run.
  await input.fill('42')
  await input.press('Enter')
  await expect(page.getByTestId('seed')).toHaveText('42')
  expect(await factors(map(page, 'baseline'))).toEqual(traffic42)
  await stepTimes(page, 20)
  expect(await positions(map(page, 'optimized'))).toEqual(run42.positions)
  expect(await queueTotal(map(page, 'baseline'))).toBe(run42.queues)
})

test('rejects empty and invalid seeds without restarting', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Seed' })
  const apply = page.getByRole('button', { name: 'Apply seed' })
  const message = page.getByTestId('seed-message')
  await page.getByRole('button', { name: 'Step' }).click()

  const cases: Array<[string, RegExp]> = [
    ['', /Enter a seed/],
    ['abc', /whole number/],
    ['-5', /whole number/],
    ['1.5', /whole number/],
    ['4294967296', /at most 4,294,967,295/],
  ]
  for (const [text, error] of cases) {
    await input.fill(text)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(message).toHaveText(error)
    await expect(apply).toBeDisabled()
    await input.press('Enter')
    await expect(clock(page)).toHaveText('00:00:01')
    await expect(page.getByTestId('seed')).toHaveText('42')
  }

  await input.fill('4294967295') // largest supported seed
  await expect(input).toHaveAttribute('aria-invalid', 'false')
  await apply.click()
  await expect(page.getByTestId('seed')).toHaveText('4294967295')
  await expect(clock(page)).toHaveText('00:00:00')
})

test('playback speed radios work from the keyboard (FIX-005)', async ({ page }) => {
  const radio = (name: string) => page.getByRole('radio', { name })
  await expect(page.getByRole('radiogroup', { name: 'Playback speed' })).toBeVisible()
  await expect(radio('10×')).toBeChecked()

  // Tab from Reset enters the group on the checked option (one tab stop per group).
  await page.getByRole('button', { name: 'Reset' }).focus()
  await page.keyboard.press('Tab')
  await expect(radio('10×')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(radio('30×')).toBeFocused()
  await expect(radio('30×')).toBeChecked()
  await expect(radio('10×')).not.toBeChecked()

  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(radio('5×')).toBeFocused()
  await expect(radio('5×')).toBeChecked()
  await page.keyboard.press('ArrowUp')
  await expect(radio('1×')).toBeChecked()
  await page.keyboard.press('ArrowLeft') // wraps to the last option
  await expect(radio('60×')).toBeChecked()

  // The selection drives playback: at 60× a minute passes within a few seconds.
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(clock(page)).toHaveText(/^00:0[1-9]:/, { timeout: 5_000 })
  await page.getByRole('button', { name: 'Pause' }).click()

  // Tab leaves the group rather than walking through every option.
  await radio('60×').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: '1×' })).not.toBeFocused()
  await expect(page.locator('input[name="playback-speed"]:focus')).toHaveCount(0)
})

test('strategy detail radios work from the keyboard (FIX-005)', async ({ page }) => {
  const panel = page.getByTestId('detail-panel')
  const group = page.getByRole('radiogroup', { name: 'Strategy details' })
  const holding = group.getByRole('radio', { name: 'Holding' })
  const traditional = group.getByRole('radio', { name: 'Traditional' })
  await expect(holding).toBeChecked()

  await holding.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(traditional).toBeFocused()
  await expect(traditional).toBeChecked()
  await expect(panel).toHaveAttribute('data-strategy', 'baseline')

  await page.keyboard.press('ArrowDown')
  await expect(holding).toBeFocused()
  await expect(panel).toHaveAttribute('data-strategy', 'optimized')

  // Space on the focused option keeps it selected (no toggling off).
  await page.keyboard.press('Space')
  await expect(holding).toBeChecked()
})

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('stacks the maps and fits the viewport', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    const a = await map(page, 'baseline').boundingBox()
    const b = await map(page, 'optimized').boundingBox()
    expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1)
    await page.getByRole('button', { name: 'Step' }).click()
    await expect(clock(page)).toHaveText('00:00:01')
  })
})

test.describe('chart chunk failure', () => {
  const clockSeconds = async (page: Page) => {
    const [h, m, s] = ((await clock(page).textContent()) ?? '').split(':').map(Number)
    return h * 3600 + m * 60 + s
  }
  const delivered = async (page: Page, column: 0 | 1) =>
    Number(
      (await page.getByTestId('comparison-table').getByTestId('row-delivered').locator('td').nth(column).textContent())?.replace(/,/g, ''),
    )

  test('a blocked chart chunk shows a chart-only error and the dashboard keeps running', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (e) => pageErrors.push(e.message))
    let blocked = 0
    await page.route(/ComparisonChartGrid-[^/]*\.js(\?.*)?$/, (route) => {
      blocked++
      return route.abort('failed')
    })

    await page.getByRole('radio', { name: '60×' }).click()
    await page.getByRole('button', { name: 'Start' }).click()

    // The chart panel fails on its own, with a specific message.
    const error = page.getByTestId('charts-error')
    await expect(error).toBeVisible({ timeout: 30_000 })
    await expect(error).toHaveAttribute('role', 'alert')
    await expect(error).toContainText('Charts are unavailable')
    await expect(page.getByTestId('charts-loading')).toHaveCount(0)
    expect(blocked).toBeGreaterThan(0)

    // The rest of the dashboard is still mounted.
    await expect(page.getByRole('heading', { name: 'GapCircuit' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Performance over time' })).toBeVisible()
    await expect(page.getByTestId('playback-status')).toHaveText('Running')

    // Time, maps, and metrics keep advancing after the failure.
    const t0 = await clockSeconds(page)
    const before = { baseline: await positions(map(page, 'baseline')), optimized: await positions(map(page, 'optimized')) }
    const deliveredBefore = [await delivered(page, 0), await delivered(page, 1)]
    await expect.poll(() => clockSeconds(page), { timeout: 15_000 }).toBeGreaterThan(t0 + 120)
    for (const s of ['baseline', 'optimized'] as const) {
      await expect(map(page, s).getByTestId('stop-marker')).toHaveCount(8)
      await expect(buses(map(page, s))).toHaveCount(6)
      expect(await positions(map(page, s))).not.toEqual(before[s])
    }
    await expect.poll(() => delivered(page, 0), { timeout: 15_000 }).toBeGreaterThan(deliveredBefore[0])
    await expect.poll(() => delivered(page, 1), { timeout: 15_000 }).toBeGreaterThan(deliveredBefore[1])

    // Playback controls still work.
    await page.getByRole('button', { name: 'Pause' }).click()
    await expect(page.getByTestId('playback-status')).toHaveText('Paused')
    const paused = await clockSeconds(page)
    await page.getByRole('button', { name: 'Step' }).click()
    await expect.poll(() => clockSeconds(page)).toBe(paused + 1)
    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(page.getByTestId('playback-status')).toHaveText('Running')
    await expect.poll(() => clockSeconds(page)).toBeGreaterThan(paused + 1)
    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(clock(page)).toHaveText('00:00:00')
    await expect(page.getByTestId('charts-empty')).toBeVisible()

    // Neither the lazy import nor the prefetch escaped as an uncaught error.
    expect(pageErrors).toEqual([])
  })
})
