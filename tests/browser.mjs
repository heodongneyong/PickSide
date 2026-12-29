import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const url = process.env.TEST_URL || 'http://127.0.0.1:3000'
await mkdir('test-output', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
})
const errors = []
const page = async (width, height) => {
  const p = await browser.newPage({ viewport: { width, height } })
  p.setDefaultTimeout(60000)
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await p.addInitScript(() => (localStorage.quality = 'false'))
  await p.goto(url)
  await p.getByText('서버 연결됨').waitFor()
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click()
const wait = (p, name) => p.getByText(name, { exact: true }).first().waitFor()
const snap = async (p, name) => {
  await p.waitForTimeout(1200)
  await p.screenshot({ path: 'test-output/' + name + '.jpg', quality: 88 })
}
try {
  const p = await page(1366, 768),
    q = await page(1920, 1080)
  await snap(q, 'home-hd')
  await click(p, '방 만들기')
  await p.locator('form select').nth(2).selectOption('0')
  await p.locator('form select').nth(3).selectOption('0')
  await click(p, '방 만들기')
  await p.locator('.roomId').waitFor()
  const code = new URL(p.url()).searchParams.get('room')
  assert.match(code, /^[0-9]{6}$/)
  await click(q, '방 참가하기')
  await q.locator('input[maxlength="12"]').fill('두번째')
  await q.getByPlaceholder('숫자 6자리').fill(code)
  await click(q, '참가하기')
  await click(q, '준비 완료')
  await p.locator('canvas').waitFor()
  await q.locator('canvas').waitFor()
  await p.waitForTimeout(2700)
  await snap(p, 'lobby-online')
  await click(p, '섞고 시작하기')
  await click(p, '카드 뽑기')
  await click(p, '카드 뒤집기')
  await wait(q, '비밀 투표')
  await p.waitForTimeout(1500)
  await snap(q, 'online-hd')
  console.log('두 브라우저 입장 및 질문 공개 완료')
  await p.mouse.move(682, 347)
  await p.mouse.down()
  await p.mouse.move(727, 359, { steps: 7 })
  await p.mouse.up()
  await p.waitForTimeout(800)
  assert.equal(await p.locator('article').count(), 0)
  await p.mouse.click(724, 358)
  await p.locator('article').waitFor()
  assert.equal(await q.locator('article').count(), 0)
  assert.equal(await p.locator('.twist').count(), 0)
  await snap(p, 'online-detail')
  await p.locator('.chat input').click()
  await p.locator('.chat input').fill('카드 확대 중입니다')
  await p.locator('.chat input').press('Enter')
  await q.locator('.log').getByText('카드 확대 중입니다', { exact: false }).first().waitFor()
  const focusedChat = p.locator('.chat input:focus')
  assert.equal(await focusedChat.count(), 1)
  await p.keyboard.insertText('바로 다음 메시지')
  await p.keyboard.press('Enter')
  await q.locator('.log').getByText('바로 다음 메시지', { exact: false }).waitFor()
  await p.keyboard.insertText('버튼으로 전송')
  await p.getByTitle('전송', { exact: true }).click()
  await q.locator('.log').getByText('버튼으로 전송', { exact: false }).waitFor()
  assert.equal(await focusedChat.count(), 1)
  await p.getByTitle('이모티콘').click()
  await p.locator('.faces button').first().click()
  assert.equal(await focusedChat.count(), 1)
  await p.keyboard.press('Escape')
  assert.equal(await focusedChat.count(), 0)
  assert.equal(await p.locator('article').count(), 1)
  console.log('연속 메시지, 전송 버튼, 이모티콘 및 Esc 확인 완료')
  await click(p, 'A 선택')
  await click(q, 'B 선택')
  await wait(q, '자유 토론')
  await p.locator('.twist').waitFor()
  assert.equal(
    await p.locator('.condition p').textContent(),
    await q.locator('.condition p').textContent(),
  )
  await snap(p, 'online-twist')
  await p.keyboard.press('Escape')
  await click(p, '토론 종료 · 최종 투표')
  await click(q, 'A 선택')
  await click(p, 'A 선택')
  await wait(p, '최종 결과')
  await snap(p, 'online-result')
  await click(p, '다음 라운드')
  await click(q, '카드 뽑기')
  await click(q, '카드 뒤집기')
  await wait(q, '비밀 투표')
  assert.equal(await p.locator('.condition').count(), 0)
  assert.deepEqual(errors, [])
  console.log('드래그, 독립 확대, 채팅, 추가 조건, 재투표, 다음 차례 통과')
} finally {
  await browser.close()
}
