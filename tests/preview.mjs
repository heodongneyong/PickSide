import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('test-output', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.on('console', (msg) => console.log(msg.type(), msg.text().slice(0, 300)))
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  p.setDefaultTimeout(60000)
  const snap = async (name) => {
    await p.waitForTimeout(1800)
    await p.screenshot({ path: 'test-output/' + name + '.jpg', quality: 88 })
  }
  const click = async (text) => p.getByRole('button', { name: text, exact: true }).first().click()
  await p.route('**/socket.io/**', (route) => route.abort())
  await p.goto(process.env.TEST_URL || 'http://127.0.0.1:3000')
  await p.evaluate(() => document.fonts.ready)
  await snap('home')
  await click('혼자 연습하기')
  await p.locator('canvas').waitFor()
  await p.waitForTimeout(2500)
  await snap('table')
  assert.equal(await p.locator('.seat:visible').count(), 2)
  assert.equal(await p.locator('.nameplate:visible').count(), 2)
  await click('섞고 시작하기')
  await click('카드 뽑기')
  await click('카드 뒤집기')
  await snap('vote')
  await p.mouse.click(681, 366)
  await snap('detail')
  assert.equal(await p.locator('article').count(), 1)
  assert.equal(await p.locator('.twist').count(), 0)
  await p.locator('article').getByText('A 선택').click()
  await p.locator('.twist').waitFor()
  await p.keyboard.press('Escape')
  await click('토론 종료 · 최종 투표')
  await click('패스')
  await p.locator('.results').waitFor()
  await click('다음 라운드')
  await p.getByText('라운드 2').waitFor()
  assert.deepEqual(errors, [])
  console.log('Socket.IO 차단 상태의 연습과 두 번째 라운드 진입 통과')
} finally {
  await browser.close()
}
