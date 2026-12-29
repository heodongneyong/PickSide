import { test } from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { cards, catalog, mix } from '../shared/cards'
import type { State, Action } from '../shared/game'
import { setTimeout as pause } from 'node:timers/promises'
test('카드 370장 및 랜덤 제외 규칙', () => {
  assert.equal(cards.length, 12)
  for (const [index, pack] of cards.entries()) {
    assert.equal(pack.length, catalog[index].count)
    assert.equal(pack.length, catalog[index].adultOnly ? 40 : 30)
    for (const c of pack) assert.ok(c.title && c.a && c.b && c.a !== c.b)
  }
  assert.equal(mix([0, 12]).length, 330)
  assert.ok(mix([12]).every((c) => c.pack !== 7))
})
async function until(check: () => boolean) {
  for (let i = 0; i < 300; i++) {
    if (check()) return
    await pause(30)
  }
  throw new Error('시간 초과 ' + check.toString())
}
test('온라인 성인 전용 덱은 동의 후 교체된 40장으로 시작', async () => {
  const socket = () =>
    io(process.env.TEST_URL || 'http://127.0.0.1:3000', {
      forceNew: true,
      transports: ['websocket'],
    })
  const host = socket()
  const guest = socket()
  let state: State
  let rejected = false
  host.on('state', (s) => {
    state = s
  })
  host.on('problem', (msg) => {
    rejected = msg.includes('성인')
  })
  try {
    host.emit('enter', { name: '덱 테스트', create: { listed: false, max: 2 } })
    await until(() => !!state)
    guest.emit('enter', { name: '테스트 참가자', code: state!.code })
    await until(() => state.players.length === 2)
    host.emit('action', { type: 'pack', num: 0 })
    host.emit('action', { type: 'adult' })
    host.emit('action', { type: 'pack', num: 7 })
    await until(() => rejected && !state.selected.length)
    guest.emit('action', { type: 'adult' })
    guest.emit('action', { type: 'ready' })
    await until(() => state.players.every((p) => p.adult) && state.players[1].ready)
    host.emit('action', { type: 'pack', num: 7 })
    host.emit('action', { type: 'start' })
    await until(() => state.phase === 'draw')
    assert.equal(state!.remaining, 40)
    host.emit('action', { type: 'draw' })
    host.emit('action', { type: 'flip' })
    await until(() => state.phase === 'vote')
    const current = state!.card!
    const expected = cards[7].find((c) => c.id === current.id)!
    assert.equal(current.a, expected.a)
    assert.equal(current.b, expected.b)
    assert.equal(current.twist, undefined)
  } finally {
    host.emit('leave')
    guest.emit('leave')
    host.disconnect()
    guest.disconnect()
  }
})
test('실제 서버 4인 동시 접속과 두 차례의 비밀 투표', async () => {
  const clients = Array.from({ length: 5 }, (_, i) => {
    const socket = io(process.env.TEST_URL || 'http://127.0.0.1:3000', {
      forceNew: true,
      transports: ['websocket'],
    })
    const c = {
      socket,
      s: null as State | null,
      id: '',
      token: '',
      error: '',
      send: (a: Action) => socket.emit('action', a),
      join: (code?: string) =>
        socket.emit('enter', { name: '테스트' + i, code, create: code ? undefined : {} }),
    }
    socket.on('joined', (r) => {
      c.id = r.id
      c.token = r.token
    })
    socket.on('state', (s) => (c.s = s))
    socket.on('problem', (e) => (c.error = e))
    return c
  })
  try {
    const [a, b, c, d, e] = clients,
      all = clients.slice(0, 4)
    a.join()
    await until(() => !!a.s)
    for (const x of [b, c, d]) x.join(a.s!.code)
    await until(() => all.every((x) => x.s?.players.length === 4))
    e.join(a.s!.code)
    await until(() => e.error.includes('빈자리'))
    a.send({ type: 'pack', num: 7 })
    await until(() => a.error.includes('성인'))
    b.send({ type: 'chat', body: '안녕!' })
    await until(() => all.every((x) => x.s!.messages.at(-1)?.body === '안녕!'))
    b.send({ type: 'grab', key: 'die' })
    await until(() => a.s!.objects.die.owner === b.id)
    c.send({ type: 'grab', key: 'die' })
    c.send({ type: 'move', key: 'die', x: 3, z: 1 })
    await pause(180)
    assert.equal(d.s!.objects.die.owner, b.id)
    b.send({ type: 'drop', key: 'die' })
    for (const x of [b, c, d]) x.send({ type: 'ready' })
    await until(() => a.s!.players.filter((p) => p.ready).length === 3)
    a.send({ type: 'start' })
    await until(() => a.s?.phase === 'draw')
    b.send({ type: 'draw' })
    await pause(120)
    assert.equal(a.s?.phase, 'draw')
    a.send({ type: 'draw' })
    await until(() => all.every((x) => x.s?.phase === 'flip' && !x.s?.card))
    a.send({ type: 'flip' })
    await until(() => all.every((x) => x.s?.phase === 'vote'))
    assert.ok(all.every((x) => x.s?.card && !x.s.card.twist))
    a.send({ type: 'grab', key: 'card' })
    a.send({ type: 'move', key: 'card', x: 1, z: 0.5 })
    a.send({ type: 'drop', key: 'card' })
    await until(() => all.every((x) => x.s?.objects.card.x === 1 && !x.s.objects.card.owner))
    a.send({ type: 'vote', side: 'B' })
    await until(() => b.s!.voted.includes(a.id))
    assert.equal(b.s!.mine, undefined)
    assert.equal(b.s!.first, undefined)
    for (const x of [b, c, d]) x.send({ type: 'vote', side: 'A' })
    await until(() => all.every((x) => x.s?.phase === 'count' && !x.s.first))
    await until(() => all.every((x) => x.s?.phase === 'talk' && x.s.first?.[a.id] === 'B'))
    assert.ok(all.every((x) => x.s?.card?.twist))
    a.send({ type: 'final' })
    await until(() => all.every((x) => x.s?.phase === 'final'))
    for (const x of all) x.send({ type: 'vote', side: 'A' })
    await until(() => all.every((x) => x.s?.phase === 'result' && x.s.last?.[a.id] === 'A'))
    a.send({ type: 'next' })
    await until(() => all.every((x) => x.s?.round === 2 && x.s.turn !== a.id))
    a.socket.disconnect()
    await until(() => b.s!.host !== a.id)
    a.s = null
    a.socket.connect()
    a.socket.emit('enter', { resume: a.token })
    await until(() => a.s?.round === 2)
    b.send({ type: 'chat', body: '복귀 확인' })
    await until(() => a.s?.messages.at(-1)?.body === '복귀 확인')
  } finally {
    for (const c of clients) {
      c.socket.emit('leave')
      c.socket.disconnect()
    }
  }
})
