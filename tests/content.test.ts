import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, profile, initPhysics, defaults } from '../shared/game'
import { cards, mix, randomId } from '../shared/cards'
import { simulate } from '../shared/physics'
test('첨부 12팩 ID·분류·조건 및 세션 중복 검증', () => {
  const all = cards.flat()
  assert.equal(all.length, 370)
  assert.equal(new Set(all.map((c) => c.id)).size, all.length)
  assert.equal(new Set(all.map((c) => c.title)).size, all.length)
  assert.ok(all.every((c) => c.twist?.trim() && c.a && c.b))
  assert.equal(all.filter((c) => c.adultOnly).length, 40)
  const deck = mix([0, 1, 10, 11, randomId, randomId])
  assert.equal(deck.length, 330)
  assert.equal(new Set(deck.map((c) => c.id)).size, 330)
  assert.ok(deck.every((c) => !c.adultOnly))
  assert.equal(mix([7, randomId]).length, all.length)
})
test('성인 팩 교체본 16+12+12장 및 두 참가자의 동의', () => {
  const pack = cards[7]
  assert.deepEqual(
    pack.map((c) => c.id),
    Array.from({ length: 40 }, (_, i) => 'adult-' + String(i + 1).padStart(2, '0')),
  )
  assert.ok(pack.every((c) => c.adultOnly))
  assert.match(pack[0].a, /휴대폰/)
  assert.match(pack[16].a, /야동/)
  assert.match(pack[28].a, /남이 사랑/)
  assert.match(pack[39].b, /작지만/)
  const game = new Game('123456', defaults, profile('a', '가', 0, 0))
  game.s.players.push(profile('b', '나', 1, 2))
  game.action('a', { type: 'pack', num: 0 })
  game.action('a', { type: 'adult' })
  assert.ok(game.action('a', { type: 'pack', num: 7 }))
  game.action('b', { type: 'adult' })
  game.action('a', { type: 'pack', num: 7 })
  game.action('b', { type: 'ready' })
  game.action('a', { type: 'start' })
  assert.deepEqual(new Set(game.deck.map((c) => c.id)), new Set(pack.map((c) => c.id)))
  assert.equal(game.view('a').remaining, 40)
})
test('성인 확인과 전원 동의, 철회, 패스, 조건 공개 및 덱 소진', () => {
  const player = profile('a', '가', 0, 0)
  const game = new Game('123456', defaults, player)
  game.s.players.push(profile('b', '나', 1, 3))
  game.action('a', { type: 'adult' })
  assert.ok(game.action('a', { type: 'pack', num: 7 }))
  game.action('b', { type: 'adult' })
  game.action('a', { type: 'pack', num: 7 })
  assert.ok(game.s.selected.includes(7))
  game.action('b', { type: 'adult' })
  assert.ok(!game.s.selected.includes(7))
  game.action('b', { type: 'ready' })
  game.action('a', { type: 'start' })
  const seen = new Set<string>()
  const advance = () => {
    game.s.deadline = Date.now() - 1
    game.tick()
  }
  advance()
  for (let i = 0; i < 30; i++) {
    game.action(game.s.turn, { type: 'draw' })
    assert.equal(game.view('a').card, undefined)
    game.action(game.s.turn, { type: 'flip' })
    const card = game.view('b').card!
    assert.ok(!seen.has(card.id))
    seen.add(card.id)
    assert.equal(card.twist, undefined)
    game.action('a', { type: 'vote', side: '패스' })
    game.action('b', { type: 'vote', side: 'A' })
    assert.equal(game.view('a').card?.twist, undefined)
    advance()
    assert.equal(game.view('b').first?.a, '패스')
    assert.ok(game.view('b').card?.twist)
    game.action('a', { type: 'final' })
    game.action('a', { type: 'vote', side: 'B' })
    game.action('b', { type: 'vote', side: 'B' })
    advance()
    game.action('a', { type: 'next' })
  }
  assert.equal(game.s.phase, 'result')
  assert.equal(game.s.round, 30)
  assert.equal(game.view('a').remaining, 0)
})
test('Rapier 주사위 및 칩 투척', async () => {
  await initPhysics()
  const game = new Game('123456', defaults, profile('a', '가', 0, 0))
  for (const key of ['die', 'token']) {
    const samples = simulate(key, game.s.objects, -1, 2)
    assert.ok(samples.length > 20)
    assert.ok(samples.some((v) => (v.y || 0) > 0.82))
    assert.ok(samples.every((v) => Number.isFinite(v.x) && Number.isFinite(v.z)))
    assert.ok(Math.hypot(samples.at(-1)!.x, samples.at(-1)!.z) <= 5.25)
  }
})
