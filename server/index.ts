import express from 'express'
import { createServer } from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import { Server, type Socket } from 'socket.io'
import { Game, initPhysics, profile, defaults, activeVote, type Action } from '../shared/game'
await initPhysics()
const app = express(),
  http = createServer(app)
const io = new Server(http, { maxHttpBufferSize: 8192 })
const rooms = new Map<string, Game>()
type Session = { id: string; game: Game; socket?: Socket; expiry?: NodeJS.Timeout }
const sessions = new Map<string, Session>()
const clients = new Map<string, Socket>()
function sync(g: Game, move = false) {
  for (const p of g.s.players) {
    const socket = clients.get(p.id)
    if (!socket) continue
    if (move) socket.volatile.emit('objects', g.s.objects)
    else socket.emit('state', g.view(p.id))
  }
}
function remove(token: string, permanent: boolean) {
  const session = sessions.get(token)
  if (!session) return
  const { game: g, id } = session
  session.socket?.leave(g.code)
  session.socket = undefined
  clients.delete(id)
  g.remove(id, permanent)
  if (permanent) {
    sessions.delete(token)
    if (!g.s.players.length) rooms.delete(g.code)
  } else session.expiry = setTimeout(() => remove(token, true), 60000)
  sync(g)
}
const limit = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const timer = (n: number, def: number) => ([0, 15, 30, 60, 90, 120, 180, 300].includes(n) ? n : def)
io.on('connection', (socket) => {
  let token = '',
    t = 0,
    count = 0
  socket.on('list', () =>
    socket.emit(
      'rooms',
      [...rooms.values()]
        .filter((g) => g.opts.listed && g.s.phase === 'lobby' && g.humans().length)
        .map(({ s, opts }) => ({
          code: s.code,
          title: s.title,
          max: s.max,
          size: s.players.length,
          locked: !!opts.password,
        })),
    ),
  )
  socket.on('enter', (a) => {
    if (token || !a || typeof a !== 'object') return
    const fail = (msg: string) => socket.emit('problem', msg)
    let g: Game,
      id = socket.id
    if (a.resume) {
      const saved = sessions.get(a.resume)
      if (!saved || saved.socket) return fail('재접속 시간이 지났습니다. 초대 코드로 다시 입장하세요.')
      token = a.resume
      id = saved.id
      g = saved.game
      clearTimeout(saved.expiry)
      const player = g.s.players.find((p) => p.id === id)!
      player.online = true
      g.message(player.name + ' 님이 돌아왔습니다.')
    } else {
      if (!limit(a.name, 12)) return fail('닉네임을 입력해 주세요.')
      const p = profile(id, a.name, a.avatar, 0)
      if (a.create) {
        const opt = a.create
        let code
        do {
          code = String(randomInt(100000, 1000000))
        } while (rooms.has(code))
        g = new Game(
          code,
          {
            title: limit(opt.title, 24) || defaults.title,
            password: limit(opt.password, 32),
            listed: opt.listed === true,
            max: [2, 3, 4].includes(opt.max) ? opt.max : 4,
            vote: timer(opt.vote, 60),
            talk: timer(opt.talk, 120),
          },
          p,
        )
        rooms.set(code, g)
      } else {
        const found = rooms.get(a.code)
        if (!found) return fail('초대 코드에 해당하는 방이 없습니다.')
        g = found
        if (g.opts.password !== limit(a.password, 32)) return fail('비밀번호가 일치하지 않습니다.')
        if (g.s.phase !== 'lobby') return fail('이미 게임을 진행 중인 방입니다.')
        if (g.s.players.length >= g.s.max) return fail('빈자리가 없습니다.')
        const available = [0, 1, 2, 3].filter((n) => !g.s.players.some((q) => q.seat === n))
        p.seat = available.includes(a.seat) ? a.seat : available[0]
        g.s.players.push(p)
        g.message(p.name + ' 님이 입장했습니다.')
      }
      token = randomUUID()
    }
    sessions.set(token, { game: g, id, socket })
    clients.set(id, socket)
    socket.join(g.code)
    socket.emit('joined', { id, token, code: g.code })
    g.updateSeats()
    sync(g)
  })
  socket.on('action', (a: Action) => {
    const session = sessions.get(token)
    if (!session || !a || typeof a !== 'object') return
    if (Date.now() - t > 1000) {
      count = 0
      t = Date.now()
    }
    if (++count > 80) return
    const { game: g, id } = session
    if (a.type === 'cursor') {
      if (!activeVote(g.s.phase) && Number.isFinite(a.x) && Number.isFinite(a.z))
        socket.to(g.code).volatile.emit('cursor', { id, x: a.x, z: a.z })
      return
    }
    const error = g.action(id, a)
    if (error) socket.emit('problem', error)
    sync(g, a.type === 'move')
  })
  socket.on('leave', () => {
    remove(token, true)
    token = ''
  })
  socket.on('disconnect', () => remove(token, false))
})
setInterval(() => {
  for (const g of rooms.values()) {
    const moving = g.animate()
    if (g.tick()) sync(g)
    else if (moving) sync(g, true)
  }
}, 40)
app.get('/health', (_, res) => res.json({ ok: true }))
app.use(express.static('dist'))
http.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0', () =>
  console.log('PickSide http://localhost:' + (process.env.PORT || 3000)),
)
