import { create } from 'zustand'
import { io } from 'socket.io-client'
import {
  Game,
  initPhysics,
  defaults,
  profile,
  type State,
  type Action,
  type Options,
} from '../shared/game'
import { type Card } from '../shared/packs'
export type Panel =
  | 'create'
  | 'join'
  | 'profile'
  | 'settings'
  | 'help'
  | 'library'
  | 'pack'
  | 'exit'
  | 'invite'
  | 'menu'
  | 'return'
  | null
type Summary = { code: string; title: string; max: number; size: number; locked: boolean }
const invite = new URLSearchParams(location.search).get('room') || ''
type Model = {
  s: State | null
  id: string
  connected: boolean
  name: string
  avatar: number
  panel: Panel
  pack: number
  detail?: Card
  origin: [number, number]
  toast: string
  rooms: Summary[]
  invite: string
  view: number
  reset: number
  motion: boolean
  quality: boolean
  offset: number
  busy: boolean
  favorites: string[]
}
const stored = localStorage
export const useGame = create<Model>(() => ({
  s: null,
  id: '',
  connected: false,
  name: stored.nick || '별냥이',
  avatar: Number(stored.avatar) || 0,
  panel: invite ? 'join' : null,
  pack: 0,
  origin: [0, 0],
  toast: '',
  rooms: [],
  invite,
  view: 0,
  reset: 0,
  motion: stored.motion !== 'false',
  quality: stored.quality !== 'false',
  offset: 0,
  busy: false,
  favorites: JSON.parse(stored.favorites || '[]'),
}))
export const set = useGame.setState,
  get = useGame.getState
export const panel = (panel: Panel) => set({ panel, toast: '' })
let toastTimer: number
export function notify(toast: string) {
  set({ toast })
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => set({ toast: '' }), 3400)
}
export const cursors = new Map<string, { x: number; z: number; t: number }>()
export const socket = io({ autoConnect: false })
let local: Game | undefined, ticker: number
function update(s: State) {
  const prev = get().s
  set({
    s,
    offset: s.serverTime - Date.now(),
    busy: false,
    ...(!prev ||
    (s.phase === 'lobby' && prev.phase !== 'lobby') ||
    s.round !== prev.round ||
    s.phase === 'shuffle'
      ? { detail: undefined, panel: null }
      : {}),
  })
}
function refresh() {
  if (local) update(structuredClone(local.view('local')))
}
export function send(a: Action) {
  if (!local) {
    if (socket.connected) socket.emit('action', a)
    return
  }
  if (a.type === 'cursor') return
  const error = local.action('local', a)
  if (error) notify(error)
  refresh()
}
export function enter(data: { create?: Options; code?: string; password?: string; seat?: number }) {
  if (!socket.connected) {
    notify('서버에 연결 중입니다. 잠시 후 다시 시도하세요.')
    socket.connect()
    return
  }
  const { name, avatar } = get()
  set({ busy: true })
  socket.emit('enter', { name, avatar, ...data })
}
export function practice() {
  void initPhysics()
  const { name, avatar } = get()
  local = new Game(
    '연습',
    { ...defaults, max: 2, title: '혼자 연습하기', vote: 0, talk: 0 },
    profile('local', name, avatar, 0),
    true,
  )
  set({ id: 'local', panel: null })
  refresh()
  ticker = window.setInterval(() => {
    if (local) {
      const moving = local.animate()
      if (local.tick() || moving) refresh()
    }
  }, 40)
}
export function leave() {
  if (!local) socket.emit('leave')
  local = undefined
  clearInterval(ticker)
  delete sessionStorage.token
  delete sessionStorage.room
  cursors.clear()
  history.replaceState(null, '', location.pathname)
  set({ id: '', invite: '', s: null, detail: undefined, panel: null, view: 0, busy: false })
}
export function inspect(card: Card, x = innerWidth / 2, y = innerHeight / 2) {
  set({ detail: card, origin: [x - innerWidth / 2, y - innerHeight / 2] })
}
export function identity(name: string, avatar: number) {
  name = name.trim().slice(0, 12) || '별냥이'
  stored.nick = name
  stored.avatar = String(avatar)
  set({ name, avatar })
}
export function saveFavorite(card: Card) {
  const k = card.pack + '-' + card.num,
    old = get().favorites
  const favorites = old.includes(k) ? old.filter((v) => v !== k) : [...old, k]
  stored.favorites = JSON.stringify(favorites)
  set({ favorites })
}
export function copyLink() {
  const code = get().s?.code
  navigator.clipboard
    ?.writeText(location.origin + '/?room=' + code)
    .then(() => notify('초대 링크를 복사했습니다.'))
    .catch(() => panel('invite'))
  if (!navigator.clipboard) panel('invite')
}
socket.on('connect', () => {
  set({ connected: true })
  if (sessionStorage.token && !local && (!invite || sessionStorage.room === invite))
    socket.emit('enter', { resume: sessionStorage.token })
  else if (get().panel === 'join') socket.emit('list')
})
socket.on('disconnect', () => set({ connected: false, busy: false }))
socket.on('joined', ({ id, token, code }) => {
  sessionStorage.token = token
  sessionStorage.room = code
  history.replaceState(null, '', '?room=' + code)
  set({ id, panel: null })
})
socket.on('state', update)
socket.on('objects', (objects) => {
  const s = get().s
  if (s) set({ s: { ...s, objects } })
})
socket.on('cursor', ({ id, x, z }) => cursors.set(id, { x, z, t: performance.now() }))
socket.on('problem', (msg) => {
  if (msg.startsWith('재접속')) {
    leave()
    panel('join')
  }
  set({ busy: false })
  notify(msg)
})
socket.on('rooms', (rooms) => set({ rooms }))
socket.connect()
export const cameraModes = ['기본 시점', '탑뷰', '자유 시점', '중앙 집중']
export function camera(view: number) {
  set({ view, reset: get().reset + 1 })
  notify(cameraModes[view])
}
export function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else
    document.documentElement.requestFullscreen().catch(() => notify('전체 화면을 사용할 수 없습니다.'))
}
