import { mix } from './cards'
import type { Card } from './packs'
export type Side = 'A' | 'B' | '패스'
export type Phase =
  'lobby' | 'shuffle' | 'draw' | 'flip' | 'vote' | 'count' | 'talk' | 'final' | 'lastCount' | 'result'
export interface Player {
  id: string
  name: string
  avatar: number
  seat: number
  online: boolean
  ready: boolean
  adult: boolean
  bot?: boolean
}
export type Options = {
  title: string
  max: number
  password: string
  listed: boolean
  vote: number
  talk: number
}
export type Message = { name: string; seat: number; body: string; time: number }
export type Obj = {
  x: number
  z: number
  r: number
  owner?: string
  y?: number
  q?: [number, number, number, number]
}
let physics: typeof import('./physics') | undefined
export async function initPhysics() {
  const mod = await import('./physics')
  await mod.ready
  physics = mod
}
export type Votes = Record<string, Side>
export type State = {
  code: string
  title: string
  max: number
  host: string
  players: Player[]
  phase: Phase
  round: number
  turn: string
  selected: number[]
  messages: Message[]
  objects: Record<string, Obj>
  deadline: number
  card?: Card
  discard?: Card
  voted: string[]
  mine?: Side
  first?: Votes
  last?: Votes
  used: number
  remaining: number
  serverTime: number
}
export type Action = {
  type: string
  key?: string
  x?: number
  z?: number
  num?: number
  body?: string
  side?: Side
}
export const defaults: Options = {
  title: '친구들의 테이블',
  max: 4,
  password: '',
  listed: false,
  vote: 60,
  talk: 120,
}
export const activeVote = (p: Phase) => p === 'vote' || p === 'final'
export const atSeat = (seat: number, d: number) => ({
  x: Math.sin((seat * Math.PI) / 2) * d,
  z: Math.cos((seat * Math.PI) / 2) * d,
})
export function home(i: number): Obj {
  return { x: i < 6 ? (i - 2.5) * 1.29 : (i - 9) * 1.17, z: i < 6 ? -1.69 : 1.68, r: 0 }
}
export function place(i: number, selected: number[]): Obj {
  const k = selected.indexOf(i)
  if (k < 0) return home(i)
  return { x: (k - (selected.length - 1) / 2) * Math.min(1.24, 7 / selected.length), z: 0, r: 0 }
}
export function profile(id: string, name: string, avatar: number, seat: number): Player {
  return {
    id,
    name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 12) : '손님',
    avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < 8 ? avatar : 0,
    seat,
    ready: false,
    online: true,
    adult: false,
  }
}
const clamp = (n: number, d: number) => Math.min(d, Math.max(-d, n))
export class Game {
  s: State
  deck: Card[] = []
  votes: Votes = {}
  locks = new Map<string, number>()
  paths = new Map<string, { time: number; path: Obj[] }>()
  animate() {
    if (!this.paths.size) return false
    for (const [key, { time, path }] of this.paths) {
      const i = Math.floor((Date.now() - time) * 0.06)
      this.s.objects[key] = path[Math.min(i, path.length - 1)]
      if (i >= path.length - 1) this.paths.delete(key)
    }
    return true
  }
  nextBot = 0
  constructor(
    public code: string,
    public opts: Options,
    creator: Player,
    public practice = false,
  ) {
    this.s = {
      code,
      title: opts.title,
      max: opts.max,
      host: creator.id,
      players: [creator],
      phase: 'lobby',
      round: 0,
      turn: creator.id,
      selected: [0],
      messages: [],
      objects: {},
      deadline: 0,
      used: 0,
      remaining: 0,
      voted: [],
      serverTime: 0,
    }
    if (practice) this.s.players.push({ ...profile('bot', '연습 봇', 1, 2), bot: true, ready: true })
    this.reset()
    this.message(
      practice ? '연습 봇이 함께합니다. 원하는 팩을 고르세요.' : '테이블에 오신 걸 환영합니다!',
    )
  }
  view(id: string): State {
    const s = this.s
    const card = s.card && { ...s.card }
    if (card && !s.first) delete card.twist
    return {
      ...s,
      card,
      remaining: this.deck.length,
      serverTime: Date.now(),
      mine: this.votes[id],
      voted: Object.keys(this.votes),
    }
  }
  message(body: string, p?: Player) {
    this.s.messages.push({ body, name: p?.name || '안내', seat: p?.seat ?? -1, time: Date.now() })
    this.s.messages = this.s.messages.slice(-60)
  }
  layout() {
    for (let i = 0; i < 13; i++) this.s.objects['p' + i] = place(i, this.s.selected)
  }
  reset() {
    this.locks.clear()
    this.paths.clear()
    this.s.objects = {
      card: { x: 0, z: 0, r: 0 },
      die: { x: 3.45, z: -0.45, r: 0.3 },
      die2: { x: 3.95, z: 0, r: -0.2 },
      token: { x: -3.7, z: 0, r: 0.2 },
    }
    if (this.s.phase === 'lobby') {
      this.layout()
      Object.assign(this.s.objects.die, { x: 3.59, z: -0.47 })
      Object.assign(this.s.objects.die2, { x: 3.69, z: 0.24 })
    } else {
      Object.assign(this.s.objects.die, { x: 2.43, z: -2.36 })
      Object.assign(this.s.objects.die2, { x: 3.02, z: -2.06 })
      Object.assign(this.s.objects.token, { x: -2.53, z: 2.24 })
    }
  }
  change(phase: Phase, seconds = 0) {
    this.s.phase = phase
    this.s.deadline = seconds ? Date.now() + seconds * 1000 : 0
    this.nextBot = Date.now() + 1300
  }
  humans() {
    return this.s.players.filter((p) => p.online && !p.bot).sort((a, b) => a.seat - b.seat)
  }
  adultOK() {
    return this.s.players.every((p) => p.bot || p.adult)
  }
  updateSeats() {
    const s = this.s,
      h = this.humans()
    if (h.length && !h.some((p) => p.id === s.host)) s.host = h[0].id
    if (h.length && !h.some((p) => p.id === s.turn)) s.turn = s.host
    if (!this.adultOK() && s.phase === 'lobby' && s.selected.includes(7)) {
      s.selected = s.selected.filter((i) => i !== 7)
      this.layout()
    }
    for (const [k, v] of Object.entries(s.objects))
      if (v.owner && !h.some((p) => p.id === v.owner)) this.release(k)
  }
  remove(id: string, permanent: boolean) {
    const p = this.s.players.find((p) => p.id === id)
    if (!p) return
    p.online = false
    p.ready = false
    if (permanent) {
      this.s.players = this.s.players.filter((q) => q !== p)
      delete this.votes[id]
    }
    this.message(p.name + (permanent ? ' 님이 퇴장했습니다.' : ' 님의 연결이 끊겼습니다.'))
    this.updateSeats()
  }
  release(key: string) {
    this.locks.delete(key)
    const o = this.s.objects[key]
    if (!o) return
    if (key.startsWith('p')) this.s.objects[key] = place(+key.slice(1), this.s.selected)
    else {
      delete o.owner
      if (key === 'card' && Math.hypot(o.x, o.z) > 2.4) {
        o.x = 0
        o.z = 0
      }
    }
  }
  select(i: number, enabled: boolean) {
    const s = this.s
    if (!Number.isInteger(i) || i < 0 || i > 12 || s.phase !== 'lobby') return
    if (i === 7 && enabled && !this.adultOK()) return '모두 성인 확인에 동의해야 합니다.'
    s.selected = s.selected.filter((n) => n !== i)
    if (enabled) s.selected.push(i)
    this.layout()
  }
  newRound() {
    const s = this.s
    if (s.card) {
      s.used++
      s.discard = s.card
    }
    s.card = undefined
    s.first = undefined
    s.last = undefined
    this.votes = {}
    if (!this.deck.length) {
      this.change('lobby')
      this.reset()
      return
    }
    const h = this.humans(),
      prev = h.findIndex((p) => p.id === s.turn)
    if (h.length) s.turn = s.round ? h[(prev + h.length - 1) % h.length].id : s.host
    s.round++
    s.objects.card = { x: 0, z: 0, r: 0 }
    this.change('draw')
  }
  action(id: string, a: Action): string | void {
    const s = this.s,
      p = s.players.find((p) => p.id === id && p.online)
    if (!p || !a || typeof a.type !== 'string') return
    const host = s.host === id,
      lobby = s.phase === 'lobby',
      turn = id === s.turn
    const k = typeof a.key === 'string' ? a.key : '',
      o = Object.hasOwn(s.objects, k) ? s.objects[k] : undefined
    const n = Number(a.num)
    switch (a.type) {
      case 'chat':
        if (typeof a.body === 'string' && a.body.trim()) this.message(a.body.trim().slice(0, 180), p)
        break
      case 'seat':
        if (lobby && Number.isInteger(n) && n >= 0 && n < 4 && !s.players.some((q) => q.seat === n))
          p.seat = n
        break
      case 'ready':
        if (lobby && !host) p.ready = !p.ready
        break
      case 'adult':
        if (lobby) {
          p.adult = !p.adult
          this.updateSeats()
        }
        break
      case 'pack':
        if (host && lobby) return this.select(n, !s.selected.includes(n))
        break
      case 'start':
        if (!host || !lobby) return
        if (!s.selected.length) return '카드팩을 하나 이상 선택하세요.'
        if (s.players.length < 2 || !s.players.every((q) => q.online && (q.ready || q === p)))
          return '모든 친구가 준비될 때까지 기다려 주세요.'
        this.deck = mix(s.selected)
        this.change('shuffle', 1.45)
        this.reset()
        s.round = 0
        s.used = 0
        s.discard = undefined
        break
      case 'draw':
        if (turn && s.phase === 'draw') this.change('flip')
        break
      case 'flip':
        if (turn && s.phase === 'flip') {
          this.release('card')
          s.objects.card = { x: 0, z: 0, r: 0 }
          s.card = this.deck.pop()
          this.change('vote', this.opts.vote)
        }
        break
      case 'vote':
        if (
          activeVote(s.phase) &&
          (a.side === 'A' || a.side === 'B' || a.side === '패스') &&
          !this.votes[id]
        ) {
          this.votes[id] = a.side
          this.checkVotes()
        }
        break
      case 'extend':
        if (host && s.phase === 'talk' && s.deadline) s.deadline += 30000
        break
      case 'final':
        if (host && s.phase === 'talk') this.final()
        break
      case 'next':
        if (host && s.phase === 'result' && this.deck.length) this.newRound()
        break
      case 'lobby':
        if (host && s.phase !== 'lobby') {
          this.change('lobby')
          s.round = 0
          s.used = 0
          this.deck = []
          s.card = s.first = s.last = s.discard = undefined
          this.votes = {}
          s.players.forEach((q) => (q.ready = !!q.bot))
          this.reset()
        }
        break
      case 'tidy':
        if (host) this.reset()
        break
      case 'roll':
        if (o && physics?.movable(k) && !o.owner && !this.paths.has(k))
          this.paths.set(k, { time: Date.now(), path: physics.simulate(k, s.objects, 0.45, -0.4) })
        break
      case 'grab':
        if (
          !o ||
          o.owner ||
          (k.startsWith('p') && !host) ||
          (k === 'card' && !s.card && !(turn && s.phase === 'flip'))
        )
          return
        this.paths.delete(k)
        o.owner = id
        this.locks.set(k, Date.now())
        break
      case 'move':
        if (o?.owner === id && Number.isFinite(a.x) && Number.isFinite(a.z)) {
          const d = Math.max(1, Math.hypot(a.x!, a.z!) / (k === 'card' ? 2.4 : 4.45))
          o.x = a.x! / d
          o.z = a.z! / d
          this.locks.set(k, Date.now())
        }
        break
      case 'drop':
      case 'cancel':
        if (o?.owner === id) {
          const dist = Math.abs(o.z)
          this.release(k)
          if (a.type === 'drop' && physics?.movable(k) && Number.isFinite(a.x) && Number.isFinite(a.z))
            this.paths.set(k, {
              time: Date.now(),
              path: physics.simulate(k, s.objects, clamp(a.x!, 20), clamp(a.z!, 20)),
            })
          if (a.type === 'drop' && k.startsWith('p')) return this.select(+k.slice(1), dist < 0.94)
        }
        break
      case 'rotate':
        if (o && (!o.owner || o.owner === id) && !k.startsWith('p') && Number.isFinite(n))
          o.r += clamp(n, Math.PI)
        break
    }
  }
  final() {
    this.votes = {}
    this.change('final', this.opts.vote)
  }
  checkVotes() {
    const s = this.s,
      online = s.players.filter((p) => p.online)
    if (activeVote(s.phase) && online.length && online.every((p) => this.votes[p.id]))
      this.change(s.phase === 'vote' ? 'count' : 'lastCount', 3)
  }
  tick() {
    const s = this.s,
      now = Date.now()
    let dirty = false
    for (const [k, t] of this.locks)
      if (now - t > 6000) {
        this.release(k)
        dirty = true
      }
    if (activeVote(s.phase)) {
      if (this.practice && now >= this.nextBot && !this.votes.bot) {
        this.votes.bot = Math.random() < 0.5 ? 'A' : 'B'
        dirty = true
      }
      this.checkVotes()
      if (!activeVote(s.phase)) return true
    }
    if (!s.deadline || now < s.deadline) return dirty
    switch (s.phase) {
      case 'shuffle':
        this.newRound()
        break
      case 'vote':
      case 'final':
        this.change(s.phase === 'vote' ? 'count' : 'lastCount', 3)
        break
      case 'count':
        s.first = { ...this.votes }
        this.change('talk', this.opts.talk)
        if (this.practice)
          this.message(this.votes.bot + ' 쪽이 더 끌려요! 어떤 점이 고민됐나요?', s.players[1])
        break
      case 'talk':
        this.final()
        break
      case 'lastCount':
        s.last = { ...this.votes }
        this.change('result')
        break
    }
    return true
  }
}
