import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'

import { RoundedBox } from '@react-three/drei/core/RoundedBox.js'
import * as T from 'three'
import { useEffect, useRef, useState, useMemo } from 'react'
import { activeVote, atSeat, place, type Obj, type Player, type State } from '../shared/game'
import { colors, type Card } from '../shared/packs'
import { useGame, send, get, set, cursors, inspect, notify } from './store'
import { board, face, shadow, disc } from './art'
const quat = new T.Quaternion(),
  pi = Math.PI,
  flat: [number, number, number] = [-pi / 2, 0, 0],
  zero = new T.Vector3()
function useMap(fn: () => T.Texture, deps: unknown[]) {
  const map = useMemo(fn, deps)
  useEffect(() => () => map.dispose(), [map])
  return map
}
function Surface({ lobby }: { lobby: boolean }) {
  const wood = useMap(() => board(true), []),
    felt = useMap(() => board(false, lobby), [lobby])
  return (
    <>
      <mesh position-y={-0.29}>
        <cylinderGeometry args={[5.36, 5.24, 0.45, 128]} />
        <meshStandardMaterial color="#562716" />
      </mesh>
      <mesh rotation={flat} position-y={-0.055} receiveShadow>
        <circleGeometry args={[5.36, 128]} />
        <meshStandardMaterial map={wood} />
      </mesh>
      <mesh rotation={flat} receiveShadow>
        <circleGeometry args={[4.83, 128]} />
        <meshStandardMaterial map={felt} />
      </mesh>
      {[5.32, 4.87, 5.17].map((r, i) => (
        <mesh key={r} rotation={flat} position-y={i === 2 ? -0.49 : -0.04}>
          <torusGeometry args={[r, 0.035, 8, 132]} />
          <meshStandardMaterial color="#dba05c" metalness={0.45} />
        </mesh>
      ))}
    </>
  )
}
function Shadow({ w, h }: { w: number; h: number }) {
  const tex = useMap(shadow, [])
  return (
    <mesh rotation={flat} position-y={0.009}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  )
}
function Face({
  pack = 0,
  w,
  h,
  card,
  back = false,
}: {
  pack?: number
  w: number
  h: number
  card?: Card
  back?: boolean
}) {
  const tex = useMap(() => face(pack, card, back), [pack, card?.pack, card?.num, back])
  return (
    <mesh rotation={flat}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial transparent alphaTest={0.25} map={tex} roughness={0.66} />
    </mesh>
  )
}
function Block({
  w,
  h,
  d,
  pack = 0,
  card,
  back = false,
}: {
  w: number
  h: number
  d: number
  pack?: number
  card?: Card
  back?: boolean
}) {
  return (
    <>
      <RoundedBox
        castShadow
        receiveShadow
        args={[w, d, h]}
        radius={Math.min(0.07, d * 0.4)}
        smoothness={2}
      >
        <meshStandardMaterial color="#f6daa2" />
      </RoundedBox>
      <group position-y={d / 2 + 0.003}>
        <Face w={w} h={h} pack={pack} card={card} back={back} />
      </group>
      {d > 0.12 &&
        [0.25, 0, -0.25].map((y) => (
          <mesh key={y} position-y={y * d}>
            <boxGeometry args={[w + 0.001, 0.013, h + 0.001]} />
            <meshStandardMaterial color="#ca965a" />
          </mesh>
        ))}
    </>
  )
}
function Chip({ label, color }: { label: string; color: string }) {
  const tex = useMap(() => disc(label, color), [label, color])
  return (
    <>
      <mesh castShadow>
        <cylinderGeometry args={[0.285, 0.285, 0.1, 36]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh rotation={flat} position-y={0.052}>
        <circleGeometry args={[0.285, 36]} />
        <meshStandardMaterial map={tex} />
      </mesh>
    </>
  )
}
function Die({ red = false }) {
  return (
    <>
      <RoundedBox castShadow args={[0.49, 0.49, 0.49]} radius={0.075} smoothness={3}>
        <meshStandardMaterial color={red ? '#c7362c' : '#ffe8ba'} />
      </RoundedBox>
      {[
        [0, 0, 0],
        [pi / 2, 0, 0],
        [0, 0, -pi / 2],
        [0, 0, pi / 2],
        [-pi / 2, 0, 0],
        [pi, 0, 0],
      ].map(([x, y, z], i) => (
        <group key={i} rotation={[x, y, z]}>
          {[[0, 4, 8], [2, 6], [0, 2, 6, 8], [4], [0, 2, 3, 5, 6, 8], [0, 2, 4, 6, 8]][i].map((n) => (
            <mesh
              rotation={flat}
              key={n}
              position={[((n % 3) - 1) * 0.124, 0.246, (Math.floor(n / 3) - 1) * 0.124]}
            >
              <circleGeometry args={[0.042, 10]} />
              <meshBasicMaterial color={red ? '#fff3da' : '#372213'} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  )
}
let selectedKey = 'card'
type Start = {
  key: string
  click: (x: number, y: number) => void
  x: number
  y: number
  moving: boolean
  dx: number
  dz: number
  px: number
  pz: number
  time: number
  vx: number
  vz: number
}
let drag: Start | undefined
function start(key: string, click: (x: number, y: number) => void) {
  return (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const o = get().s?.objects[key]
    if (o?.owner && o.owner !== get().id) return notify('다른 사람이 들고 있어요.')
    selectedKey = key
    drag = {
      key,
      click,
      x: e.clientX,
      y: e.clientY,
      moving: false,
      dx: o ? o.x - e.point.x : 0,
      dz: o ? o.z - e.point.z : 0,
      px: o?.x || 0,
      pz: o?.z || 0,
      time: performance.now(),
      vx: 0,
      vz: 0,
    }
  }
}
function Controls({ seat }: { seat: number }) {
  const { camera, gl } = useThree(),
    { view, reset } = useGame()
  const target = useRef(new T.Vector3(0, 0, 0.52))
  const ctrl = useRef({ angle: 0, tilt: 0.9, distance: 13, cx: 0, cz: 0 })
  useEffect(() => {
    const angle = (seat * pi) / 2,
      dist = [13.25, 13.65, 13, 7.6][view],
      tilt = [0.91, 1.562, 0.59, 1.21][view],
      pos = atSeat(seat, [0.64, 0, 0.5, 0][view])
    ctrl.current = { angle, tilt, distance: dist, cx: pos.x, cz: pos.z }
  }, [seat, view, reset])
  useFrame((_, dt) => {
    const { angle, tilt, distance, cx, cz } = ctrl.current,
      lerp = 1 - Math.exp(-12 * dt),
      d = distance * Math.max(1, 1.29 / (gl.domElement.clientWidth / gl.domElement.clientHeight))
    const r = d * Math.cos(tilt)
    camera.position.lerp(
      zero.set(cx + Math.sin(angle) * r, d * Math.sin(tilt), cz + Math.cos(angle) * r),
      lerp,
    )
    target.current.lerp(zero.set(cx, 0, cz), lerp)
    camera.lookAt(target.current)
  })
  useEffect(() => {
    const el = gl.domElement,
      ray = new T.Raycaster(),
      plane = new T.Plane(new T.Vector3(0, 1, 0), 0),
      point = new T.Vector3()
    let mode = 0,
      prevX = 0,
      prevY = 0,
      last = 0,
      cur = 0
    function down(e: PointerEvent) {
      mode = e.button
      prevX = e.clientX
      prevY = e.clientY
      if (mode) el.setPointerCapture(e.pointerId)
    }
    function move(e: PointerEvent) {
      const c = ctrl.current,
        x = e.clientX,
        y = e.clientY,
        dx = x - prevX,
        dy = y - prevY
      prevX = x
      prevY = y
      if (mode === 2) {
        c.angle -= dx * 0.007
        c.tilt = T.MathUtils.clamp(c.tilt + dy * 0.006, 0.32, 1.563)
        return
      }
      if (mode === 1) {
        c.cx = T.MathUtils.clamp(c.cx - (dx * Math.cos(c.angle) + dy * Math.sin(c.angle)) * 0.009, -3, 3)
        c.cz = T.MathUtils.clamp(c.cz + (dx * Math.sin(c.angle) - dy * Math.cos(c.angle)) * 0.009, -3, 3)
        return
      }
      if (e.target !== el && !drag) return
      ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
      if (!ray.ray.intersectPlane(plane, point)) return
      const now = performance.now(),
        s = get().s!
      if (drag) {
        const d = drag,
          key = d.key
        if (!d.moving && Math.hypot(d.x - x, d.y - y) >= 5) {
          d.moving = true
          if (key === 'deck' && s.phase === 'draw' && s.turn === get().id) {
            send({ type: 'draw' })
            d.key = 'card'
            d.dx = d.dz = 0
          }
          send({ type: 'grab', key: d.key })
          el.style.cursor = 'grabbing'
        }
        if (d.moving && now - last > 28) {
          const X = point.x + d.dx,
            Z = point.z + d.dz,
            t = Math.max(16, now - d.time)
          d.vx = ((X - d.px) * 1000) / t
          d.vz = ((Z - d.pz) * 1000) / t
          d.time = now
          d.px = X
          d.pz = Z
          send({ type: 'move', key: d.key, x: X, z: Z })
          last = now
        }
      } else if (!activeVote(s.phase) && now - cur > 70 && point.length() < 5) {
        send({ type: 'cursor', x: point.x, z: point.z })
        cur = now
      }
    }
    function up(e: PointerEvent) {
      mode = 0
      el.style.cursor = ''
      if (!drag) return
      const d = drag
      drag = undefined
      if (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) d.click(e.clientX, e.clientY)
      else if (d.moving)
        send({
          type: 'drop',
          key: d.key,
          x: performance.now() - d.time < 110 ? d.vx : 0,
          z: performance.now() - d.time < 110 ? d.vz : 0,
        })
    }
    function cancel() {
      mode = 0
      if (drag) send({ type: 'cancel', key: drag.key })
      drag = undefined
      el.style.cursor = ''
    }
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const c = ctrl.current
      c.distance = T.MathUtils.clamp(c.distance * Math.exp(e.deltaY * 0.001), 4.5, 21)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && drag) {
        e.stopImmediatePropagation()
        cancel()
      }
      if (get().detail || get().panel || (e.target as HTMLElement).matches('input,select')) return
      if (['KeyQ', 'KeyE', 'KeyR'].includes(e.code))
        send({
          type: 'rotate',
          key: selectedKey,
          num: e.code === 'KeyR' ? pi / 2 : e.code === 'KeyQ' ? 0.22 : -0.22,
        })
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointermove', move)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key, true)
    return () => {
      drag = undefined
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key, true)
    }
  }, [gl, camera])
  return null
}
function Item({ k, o, s, seat }: { k: string; o: Obj; s: State; seat: number }) {
  const mesh = useRef<T.Group>(null!),
    lift = useRef<T.Group>(null!),
    [hover, over] = useState(false)
  const card = k === 'card',
    pack = k.startsWith('p'),
    index = Number(k.slice(1)),
    chosen = pack && s.selected.includes(index)
  const height = pack ? 0.135 : card ? 0.055 : k === 'token' ? 0.055 : 0.25
  const initial = useMemo(() => ({ x: card ? -2.72 : o.x, z: card ? 0 : o.z }), [])
  const faceUp = !!s.card
  const scale = chosen && s.selected.length > 6 ? 6 / s.selected.length : 1
  useFrame((_, dt) => {
    const m = mesh.current,
      l = lift.current,
      t = 1 - Math.exp(-dt * 17)
    m.position.lerp(zero.set(o.x, 0, o.z), t)
    m.rotation.y = T.MathUtils.lerp(m.rotation.y, o.r, t)
    const angle = card ? (faceUp ? 0 : pi) : 0
    if (!pack && !card) l.quaternion.slerp(o.q ? quat.fromArray(o.q) : quat.identity(), t)
    else l.rotation.z = T.MathUtils.lerp(l.rotation.z, angle, t * 0.72)
    l.position.y = T.MathUtils.lerp(
      l.position.y,
      (o.owner ? height + 0.68 : (o.y ?? height) + (hover ? 0.12 : 0)) +
        (card ? Math.abs(Math.sin(l.rotation.z)) * 1.2 : 0),
      t,
    )
  })
  const w = pack ? 1.13 : card ? 2.58 : 0.6,
    h = pack ? 1.46 : card ? 3.53 : 0.6
  return (
    <group ref={mesh} position={[initial.x, 0, initial.z]}>
      <Shadow w={w * 1.55 * scale} h={h * 1.48 * scale} />
      <group rotation-y={pack || card ? (seat * pi) / 2 : 0} scale={scale}>
        <group
          ref={lift}
          position-y={height}
          rotation-z={card && !faceUp ? pi : 0}
          onPointerOver={(e) => {
            e.stopPropagation()
            over(true)
            document.body.style.cursor = 'pointer'
            selectedKey = k
          }}
          onPointerOut={() => {
            over(false)
            document.body.style.cursor = ''
          }}
          onPointerDown={start(k, (x, y) => {
            if (pack) set({ panel: 'pack', pack: index })
            else if (card && s.card) inspect(s.card, x, y)
            else if (card) send({ type: 'flip' })
            else send({ type: 'roll', key: k })
          })}
        >
          {pack ? (
            <Block pack={index} w={w} h={h} d={0.25} />
          ) : card ? (
            <>
              <Block w={w} h={h} d={0.078} card={s.card} pack={s.card?.pack} back={!faceUp} />
              <group rotation-z={pi} position-y={-0.045}>
                <Face back w={w} h={h} />
              </group>
            </>
          ) : k === 'token' ? (
            <Chip color="#c28b2d" label="✦" />
          ) : (
            <Die red={k === 'die2'} />
          )}
          {chosen && (
            <mesh rotation={flat} position-y={-0.125}>
              <planeGeometry args={[1.22, 1.55]} />
              <meshBasicMaterial color="#ffd56d" />
            </mesh>
          )}
        </group>
      </group>
    </group>
  )
}
function Deck({ s }: { s: State }) {
  const g = useRef<T.Group>(null!)
  useFrame(({ clock }) => {
    const shuffle = s.phase === 'shuffle'
    g.current.children.forEach((m, i) => {
      const a = Math.sin(clock.elapsedTime * 13 + i * 0.63)
      m.position.x = shuffle ? a * 1.4 : 0
      m.rotation.y = shuffle ? a * 0.53 : ((i % 3) - 1) * 0.025
      m.position.y = i * 0.045 + 0.026 + (shuffle ? 0.45 * (a + 1) : 0)
    })
  })
  return (
    <group position-x={-2.72}>
      <Shadow w={2.6} h={3.45} />
      <group ref={g} onPointerDown={start('deck', () => send({ type: 'draw' }))}>
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i}>
            {i === 7 ? (
              <Block w={1.59} h={2.25} d={0.06} back />
            ) : (
              <mesh castShadow>
                <boxGeometry args={[1.57, 0.043, 2.22]} />
                <meshStandardMaterial color={i % 2 ? '#edd9ac' : '#bc945a'} />
              </mesh>
            )}
          </group>
        ))}
      </group>
    </group>
  )
}
function Discard({ s }: { s: State }) {
  const g = useRef<T.Group>(null!)
  useFrame((_, dt) => {
    g.current.position.x = T.MathUtils.lerp(g.current.position.x, 2.72, 1 - Math.exp(-dt * 8))
  })
  if (!s.discard) return null
  const d = 0.06 + Math.min(s.used, 10) * 0.029
  return (
    <group
      ref={g}
      position-y={d / 2 + 0.01}
      rotation-y={-0.11}
      onPointerDown={start('discard', (x, y) => inspect(s.discard!, x, y))}
    >
      <Block w={1.58} h={2.22} d={d} card={s.discard} pack={s.discard.pack} />
    </group>
  )
}
function Avatar({ p, s, own }: { p: Player; s: State; own: boolean }) {
  const pos = atSeat(p.seat, own ? 4.12 : 4.73),
    color = colors[p.seat],
    g = useRef<T.Group>(null!)
  const fur = ['#f0b35c', '#d58a47', '#ffc4ba', '#af6940', '#ed7125', '#fff9ef', '#ffda42', '#80bb53'][
    p.avatar
  ]
  const projected = useMemo(() => new T.Vector3(), [])
  const labelRef = useRef<HTMLElement | null>(null)
  useFrame(({ camera, size }) => {
    if (!labelRef.current?.isConnected) labelRef.current = document.getElementById('label-' + p.id)
    const label = labelRef.current
    if (!label) return
    projected.set(pos.x * 0.94, own ? 1.55 : 1.34, pos.z * 0.94).project(camera)
    const x = ((projected.x + 1) * size.width) / 2,
      y = ((1 - projected.y) * size.height) / 2
    const top = y < 125 && Math.abs(x - size.width / 2) < 150
    const left = top ? x + 54 : x - label.offsetWidth / 2
    label.style.transform =
      'translate3d(' +
      Math.round(left) +
      'px,' +
      Math.round(top ? Math.max(72, y + 16) : y - 22) +
      'px,0)'
    label.style.visibility = Math.abs(projected.z) <= 1 ? 'visible' : 'hidden'
  })
  useFrame(({ clock, camera }) => {
    g.current.position.y = Math.sin(clock.elapsedTime * 2 + p.seat) * 0.025
    g.current.lookAt(camera.position)
  })
  return (
    <group position={[pos.x, 0, pos.z]}>
      <Shadow w={1.6} h={1.2} />
      <group ref={g} scale={own ? 0.68 : 1}>
        <mesh position-y={0.05} scale={[0.88, 0.94, 0.9]}>
          <sphereGeometry args={[0.44, 24, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
        {[-1, 1].map((x) => (
          <mesh key={x} position={[x * 0.32, 0.063, 0.26]} scale={[1, 1.18, 1]}>
            <sphereGeometry args={[0.125, 16, 10]} />
            <meshStandardMaterial color={fur} />
          </mesh>
        ))}
        <mesh position={[0, 0.045, 0.388]}>
          <sphereGeometry args={[0.052, 10, 8]} />
          <meshStandardMaterial color="#ffcf6e" />
        </mesh>
        <group position-y={0.53}>
          <mesh scale={[1, 0.91, 0.88]} castShadow>
            <sphereGeometry args={[0.49, 28, 18]} />
            <meshStandardMaterial color={fur} />
          </mesh>
          {[-1, 1].map((d) => (
            <group key={d}>
              <mesh
                position={[d * 0.305, 0.32, 0]}
                rotation-z={-d * 0.35}
                scale={p.avatar === 2 ? [0.72, 2, 1] : 1}
              >
                {p.avatar === 0 || p.avatar === 4 ? (
                  <coneGeometry args={[0.212, 0.49, 8]} />
                ) : (
                  <sphereGeometry args={[0.18, 16, 12]} />
                )}
                <meshStandardMaterial color={p.avatar === 5 ? '#382622' : fur} />
              </mesh>
              <mesh position={[d * 0.163, 0.05, 0.409]}>
                <sphereGeometry args={[0.047, 12, 8]} />
                <meshStandardMaterial color="#221917" />
              </mesh>
              <mesh position={[d * 0.24, -0.049, 0.37]} scale={[1, 0.55, 0.4]}>
                <sphereGeometry args={[0.069, 12, 8]} />
                <meshBasicMaterial color="#f68a79" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, -0.085, 0.409]} scale={[1, 0.7, 0.5]}>
            <sphereGeometry args={[0.148, 16, 10]} />
            <meshStandardMaterial color="#fff1d6" />
          </mesh>
          <mesh position={[0, -0.046, 0.482]}>
            <sphereGeometry args={[0.044, 12, 8]} />
            <meshBasicMaterial color="#4a2517" />
          </mesh>
        </group>
      </group>

      {s.phase !== 'lobby' && (
        <group rotation-y={(p.seat * pi) / 2}>
          {(['A', 'B'] as const).map((v, i) => (
            <group
              key={v}
              position={[(i ? 1 : -1) * 0.88, 0.072, -0.51]}
              onPointerDown={start('vote' + v, () => {
                if (own) send({ type: 'vote', side: v })
              })}
            >
              <Chip label={v} color={i ? '#db4739' : '#246bd3'} />
            </group>
          ))}
        </group>
      )}
    </group>
  )
}
function Cursor({ p }: { p: Player }) {
  const ref = useRef<T.Group>(null!)
  useFrame((_, dt) => {
    const v = cursors.get(p.id)
    ref.current.visible = !!v && performance.now() - v.t < 1300
    if (v) ref.current.position.lerp(zero.set(v.x, 0.65, v.z), 1 - Math.exp(-dt * 14))
  })
  return (
    <group ref={ref}>
      <mesh rotation-z={pi}>
        <coneGeometry args={[0.102, 0.26, 10]} />
        <meshBasicMaterial color={colors[p.seat]} />
      </mesh>
    </group>
  )
}
function SeatPositions() {
  const point = useMemo(() => new T.Vector3(), [])
  useFrame(({ camera, size }) => {
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById('seat-' + i)
      if (!el) continue
      const { x, z } = atSeat(i, 5.08)
      point.set(x, 0.22, z).project(camera)
      el.style.transform =
        'translate3d(' +
        Math.round(((point.x + 1) * size.width) / 2) +
        'px,' +
        Math.round(((1 - point.y) * size.height) / 2) +
        'px,0) translate(-50%,-50%)'
      el.style.visibility = Math.abs(point.z) <= 1 ? 'visible' : 'hidden'
    }
  })
  return null
}
function Scene() {
  const { s: state, id, quality } = useGame(),
    s = state!,
    seat = s.players.find((p) => p.id === id)?.seat || 0,
    lobby = s.phase === 'lobby'
  return (
    <>
      <Controls seat={seat} />
      <hemisphereLight args={['#fff6ee', '#ddb6ac', 1.36]} />
      <directionalLight
        castShadow={quality}
        position={[4, 8, -4]}
        intensity={2.25}
        color="#fff0db"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <pointLight position={[-4, 4, 3]} intensity={17} color="#ffd6a1" />
      <Surface lobby={lobby} />
      {Object.entries(s.objects).map(([k, o]) =>
        k === 'card' && !s.card && s.phase !== 'flip' ? null : (
          <Item k={k} key={k === 'card' ? s.round : k} o={o} s={s} seat={seat} />
        ),
      )}
      {!lobby && <Deck s={s} />}
      {s.discard && <Discard s={s} key={s.used} />}
      {s.players.map((p) => (
        <Avatar key={p.id} s={s} p={p} own={p.id === id} />
      ))}
      {lobby && <SeatPositions />}
      {!activeVote(s.phase) &&
        s.players.filter((p) => p.id !== id).map((p) => <Cursor key={p.id} p={p} />)}
    </>
  )
}
function Nameplate({ p, s, own }: { p: Player; s: State; own: boolean }) {
  const color = colors[p.seat],
    voted = s.voted.includes(p.id)
  const m = s.messages.filter((m) => m.seat === p.seat).at(-1)
  const [bubble, show] = useState(false)
  useEffect(() => {
    if (!m || Math.abs(Date.now() + get().offset - m.time) > 4200) return
    show(true)
    const t = setTimeout(() => show(false), 4150)
    return () => clearTimeout(t)
  }, [m?.time])

  return (
    <div id={'label-' + p.id} className="nameplate" style={{ borderColor: color }}>
      {bubble && m && <div className="bubble">{m.body}</div>}
      <span style={{ color }}>
        {s.host === p.id ? '♛ ' : ''}
        {p.name}
      </span>{' '}
      {own ? ' · 나' : ''}{' '}
      {!p.online
        ? '연결 끊김'
        : s.phase === 'lobby'
          ? p.ready
            ? '✓ 준비'
            : ''
          : activeVote(s.phase)
            ? voted
              ? '✓ 투표'
              : '…'
            : s.turn === p.id
              ? '· 차례'
              : ''}
    </div>
  )
}
export default function Table() {
  const { s, id, quality } = useGame()
  return (
    <div className="table" onContextMenu={(e) => e.preventDefault()}>
      <Canvas
        shadows={quality}
        dpr={quality ? [1, 1.6] : 0.85}
        camera={{ position: [0, 10.5, 8.7], fov: 43, near: 0.1, far: 60 }}
        gl={{ antialias: true, alpha: true }}
      >
        <Scene />
      </Canvas>
      {s?.phase === 'lobby' &&
        [0, 1, 2, 3]
          .filter((i) => !s.players.some((p) => p.seat === i))
          .map((i) => (
            <button
              className="seat"
              id={'seat-' + i}
              style={{ position: 'absolute', top: 0, left: 0, zIndex: 4, visibility: 'hidden' }}
              key={i}
              onClick={() => send({ type: 'seat', num: i })}
            >
              ＋ {i + 1}번 좌석
            </button>
          ))}
      {s?.players.map((p) => (
        <Nameplate key={p.id} p={p} s={s} own={p.id === id} />
      ))}
    </div>
  )
}
