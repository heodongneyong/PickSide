import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Plus,
  LogIn,
  UserRound,
  Settings,
  Maximize,
  Layers,
  BookOpen,
  ChevronRight,
  Pencil,
  Check,
  Link,
  DoorOpen,
  Copy,
  X,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Heart,
  Star,
  LockKeyhole,
  UsersRound,
  Shuffle,
} from 'lucide-react'
import {
  useGame,
  set,
  get,
  send,
  practice,
  panel,
  identity,
  enter,
  notify,
  leave,
  fullscreen,
  socket,
  inspect,
  copyLink,
  saveFavorite,
  camera,
  type Panel,
} from './store'
import { packs, faces, names, type Card } from '../shared/packs'
import { cards, safeCards, randomId, catalog } from '../shared/cards'
import { defaults, activeVote } from '../shared/game'
import '@fontsource-variable/nunito'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'
import { Hud } from './Hud'
const Table = lazy(() => import('./Table'))
function Logo() {
  return (
    <h1 className="logo">
      Pick<span>Side</span>
      <i>✦</i>
      <b>✦</b>
    </h1>
  )
}
export function Icon({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button className="icon" title={label} aria-label={label} onClick={onClick}>
      {children}
    </button>
  )
}
function Home() {
  const { connected, avatar, name, motion: animate } = useGame()
  return (
    <main className="home">
      <div className={'scene ' + (animate ? 'pan' : '')} />
      <div className="shade" />
      {animate && (
        <div className="dust">
          {Array.from({ length: 24 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + '%',
                top: ((i * 13) % 100) + '%',
                animationDelay: -i * 1.42 + 's',
              }}
            />
          ))}
        </div>
      )}
      <div className="tools absolute top-7 right-8">
        <button className="profile" onClick={() => panel('profile')} title="캐릭터 설정">
          <span>{faces[avatar]}</span>
          {name}
          <Pencil size={15} />
        </button>
        <Icon label="환경설정" onClick={() => panel('settings')}>
          <Settings />
        </Icon>
        <Icon label="전체화면" onClick={fullscreen}>
          <Maximize />
        </Icon>
      </div>
      <section className="mainmenu">
        <Logo />
        <div className="tagline">
          <i />
          친구들과 즐기는 3D 밸런스 게임
          <i />
        </div>
        <div className="choices">
          <button className="gold" onClick={() => panel('create')}>
            <Plus />방 만들기
            <ChevronRight />
          </button>
          <button onClick={() => panel('join')}>
            <LogIn />방 참가하기
            <ChevronRight />
          </button>
          <button onClick={practice}>
            <UserRound />
            혼자 연습하기
            <ChevronRight />
          </button>
        </div>
        <div className="links">
          <button onClick={() => panel('library')}>
            <Layers />
            카드 컬렉션
          </button>
          <i />
          <button onClick={() => panel('help')}>
            <BookOpen />
            게임 방법
          </button>
        </div>
      </section>
      <small className="status">
        <i className={connected ? 'online' : ''} />
        {connected ? '서버 연결됨' : '서버 연결 중'}
      </small>
      <small className="version">v1.0.0</small>
    </main>
  )
}
const headings = {
  create: '방 만들기',
  join: '방 참가하기',
  profile: '캐릭터 설정',
  settings: '환경설정',
  help: '게임 방법',
  library: '카드 컬렉션',
  pack: '카드팩 상세',
  exit: '방 나가기',
  invite: '친구 초대',
  menu: '게임 메뉴',
  return: '대기실로 돌아가기',
}
function Profile({ full = false }: { full?: boolean }) {
  const { name, avatar } = useGame()
  const [nick, setNick] = useState(name)
  return (
    <>
      <label>
        닉네임
        <input
          value={nick}
          maxLength={12}
          onChange={(e) => {
            setNick(e.target.value)
            set({ name: e.target.value })
          }}
          onBlur={() => {
            identity(nick, avatar)
            setNick(get().name)
          }}
          placeholder="닉네임 입력"
        />
      </label>
      {full && (
        <>
          <p>아바타</p>
          <div className="avatars">
            {faces.map((f, i) => (
              <button
                type="button"
                aria-label={names[i]}
                title={names[i]}
                key={f}
                className={avatar === i ? 'chosen' : ''}
                onClick={() => identity(nick, i)}
              >
                {f}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
function RoomForm({ create }: { create: boolean }) {
  const { rooms, invite, busy } = useGame(),
    [opt, edit] = useState({ ...defaults }),
    [code, codeSet] = useState(invite),
    [seat, pick] = useState(0)
  useEffect(() => {
    if (!create) socket.emit('list')
  }, [create])
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!get().name.trim()) return notify('닉네임을 입력해 주세요.')
        enter(create ? { create: opt } : { code, password: opt.password, seat })
      }}
    >
      <Profile full={!create} />
      {create ? (
        <>
          <label>
            방 이름
            <input
              value={opt.title}
              maxLength={24}
              onChange={(e) => edit({ ...opt, title: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label>
              최대 인원
              <select value={opt.max} onChange={(e) => edit({ ...opt, max: +e.target.value })}>
                {[2, 3, 4].map((n) => (
                  <option value={n} key={n}>
                    {n}명
                  </option>
                ))}
              </select>
            </label>
            <label>
              공개 설정
              <select
                value={Number(opt.listed)}
                onChange={(e) => edit({ ...opt, listed: !!+e.target.value })}
              >
                <option value={0}>초대 전용</option>
                <option value={1}>공개방</option>
              </select>
            </label>
            {(['vote', 'talk'] as const).map((key) => (
              <label key={key}>
                {key === 'vote' ? '투표' : '토론'} 시간
                <select value={opt[key]} onChange={(e) => edit({ ...opt, [key]: +e.target.value })}>
                  {[15, 30, 60, 90, 120, 180, 300, 0].map((n) => (
                    <option key={n} value={n}>
                      {n ? n + '초' : '무제한'}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4">
            <label>
              초대 코드
              <input
                required
                placeholder="숫자 6자리"
                inputMode="numeric"
                maxLength={6}
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => codeSet(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <label>
              희망 좌석
              <select value={seat} onChange={(e) => pick(+e.target.value)}>
                {[0, 1, 2, 3].map((i) => (
                  <option key={i} value={i}>
                    {i + 1}번 좌석
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      <label>
        비밀번호 <small>선택</small>
        <input
          type="password"
          maxLength={32}
          autoComplete="off"
          value={opt.password}
          onChange={(e) => edit({ ...opt, password: e.target.value })}
          placeholder={create ? '비워 두면 비밀번호 없이 입장' : '비밀번호가 있는 방만 입력'}
        />
      </label>
      <button className="gold wide" disabled={busy}>
        {create ? '방 만들기' : '참가하기'}
        <ChevronRight size={18} />
      </button>
      {!create && (
        <>
          <div className="row mt-4">
            <b>공개방</b>
            <Icon label="새로고침" onClick={() => socket.emit('list')}>
              <RefreshCw />
            </Icon>
          </div>
          {!rooms.length && <p className="muted">현재 대기 중인 공개방이 없습니다.</p>}
          {rooms.map((r) => (
            <button type="button" key={r.code} className="row wide" onClick={() => codeSet(r.code)}>
              {r.locked && <LockKeyhole size={15} />}
              {r.title}
              <small>
                {r.size} / {r.max}명
              </small>
            </button>
          ))}
        </>
      )}
    </form>
  )
}
function Help() {
  return (
    <div className="help">
      <b>01　카드팩을 고르세요</b>
      <p>
        방장이 원하는 팩을 클릭해 선택하거나 가운데 금색 영역에 놓으세요. 선택한 팩을 밖으로 옮기면
        제외됩니다. 친구들이 준비하면 게임을 시작하세요.
      </p>
      <b>02　뽑고, 뒤집고, 선택하세요</b>
      <p>
        차례가 되면 덱을 클릭해 뽑고 카드를 뒤집으세요. 공개 카드를 클릭하면 나만 크게 볼 수 있어요.
        카드나 A·B 칩, 하단 버튼으로 한 번씩 투표합니다. 투표를 패스하거나 시간이 지나면 기권입니다. 같은
        게임에서는 질문이 반복되지 않습니다.
      </p>
      <b>03　생각을 나누세요</b>
      <p>
        3초 뒤 결과가 공개됩니다. 추가 조건을 읽고 토론한 뒤 다시 투표하고 누가 마음을 바꿨는지
        확인하세요. 방장이 다음 라운드를 시작하거나 대기실로 돌아갈 수 있어요.
      </p>
      {[
        '마우스 왼쪽 드래그|물건 집기 · 놓기',
        '오른쪽 / 휠 드래그|회전 / 이동',
        '마우스 휠|확대 · 축소',
        'Space / V|시점 초기화 / 변경',
        'F / S|뒤집기 / 섞어서 시작',
        'Q · E · R|선택한 물건 회전',
        'Alt / G|카드 임시 확대 / 정리',
        'Enter / Esc|채팅 / 취소 · 메뉴',
      ].map((t) => (
        <div className="row" key={t}>
          <kbd>{t.split('|')[0]}</kbd>
          {t.split('|')[1]}
        </div>
      ))}
    </div>
  )
}
function Library() {
  const { favorites, s } = useGame()
  const [starred, toggle] = useState(false)
  return (
    <>
      <button className="link mb-4" onClick={() => toggle(!starred)}>
        <Heart size={17} fill={starred ? 'currentColor' : 'none'} />
        {starred ? '모든 팩 보기' : '즐겨찾기 ' + favorites.length}
      </button>
      {starred ? (
        <>
          {!favorites.length && <p>공개 카드의 하트를 눌러 저장해 보세요.</p>}
          {cards
            .flat()
            .filter((c) => favorites.includes(c.pack + '-' + c.num) && c.pack !== 7)
            .map((c) => (
              <button className="wide" key={c.title} onClick={() => inspect(c)}>
                {packs[c.pack].icon} {c.title}
              </button>
            ))}
          {favorites.some((k) => k.startsWith('7-')) && <p>성인 카드는 저장 목록에서 숨겨집니다.</p>}
        </>
      ) : (
        <div className="library">
          {packs.map((p) => (
            <button
              key={p.id}
              onClick={() => set({ panel: 'pack', pack: p.id })}
              style={{ background: p.color }}
            >
              <span>{p.icon}</span>
              {p.name}
              <small>
                {s?.selected.includes(p.id)
                  ? '✓ 선택됨'
                  : p.id === randomId
                    ? safeCards.length + '장'
                    : cards[p.id].length + '장'}
              </small>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
function Pack() {
  const { s, id, pack: i } = useGame(),
    p = packs[i],
    lobby = s?.phase === 'lobby',
    me = s?.players.find((x) => x.id === id)
  const adult = i !== 7 || s?.players.every((p) => p.adult || p.bot)
  return (
    <div className="packinfo">
      <div className="row">
        <Icon label="이전 팩" onClick={() => set({ pack: (i + 12) % 13 })}>
          <ArrowLeft />
        </Icon>
        <div style={{ background: p.color }}>
          <span>{p.icon}</span>
          {p.name}
        </div>
        <Icon label="다음 팩" onClick={() => set({ pack: (i + 1) % 13 })}>
          <ArrowRight />
        </Icon>
      </div>
      <p>
        {catalog[i]?.name || p.name} · {p.desc}
      </p>
      <small>
        {i === randomId ? safeCards.length : cards[i].length}장　·　{p.level}
      </small>
      {adult ? (
        <div className="samples">
          {(cards[i] || [cards[0][0], cards[4][0], cards[8][0]]).slice(0, 3).map((c) => (
            <div key={c.title}>
              {c.a} <b>vs</b> {c.b}
            </div>
          ))}
        </div>
      ) : (
        <p>대기실에서 모든 참여자가 성인임을 확인하고 동의해야 열립니다.</p>
      )}
      {i === 7 && lobby && (
        <button className="wide" onClick={() => send({ type: 'adult' })}>
          {me?.adult ? '성인 팩 동의 철회' : '만 19세 이상이며 참여에 동의합니다'}
        </button>
      )}
      {lobby && id === s.host && (
        <button
          className="gold wide"
          disabled={!adult}
          onClick={() => {
            send({ type: 'pack', num: i })
            panel(null)
          }}
        >
          {s.selected.includes(i) ? '선택 해제' : '카드팩 선택'}
        </button>
      )}
      <button className="link mt-4 mx-auto" onClick={() => panel('library')}>
        <Layers size={17} />
        전체 컬렉션
      </button>
    </div>
  )
}
function Modal({ page }: { page: NonNullable<Panel> }) {
  const { s, id, quality, motion: animate } = useGame()
  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) panel(null)
      }}
    >
      <motion.section
        className={'modal ' + page}
        role="dialog"
        aria-label={headings[page]}
        initial={{ y: 12 }}
        animate={{ y: 0 }}
      >
        <header className="row">
          <h2>{headings[page]}</h2>
          <Icon label="닫기" onClick={() => panel(null)}>
            <X />
          </Icon>
        </header>
        {page === 'create' || page === 'join' ? (
          <RoomForm create={page === 'create'} />
        ) : page === 'profile' ? (
          <>
            <Profile full />
            <button className="wide gold" onClick={() => panel(null)}>
              완료
            </button>
          </>
        ) : page === 'help' ? (
          <Help />
        ) : page === 'settings' ? (
          <>
            <button
              className="row wide"
              onClick={() => {
                localStorage.quality = String(!quality)
                set({ quality: !quality })
              }}
            >
              3D 그래픽 품질 <b>{quality ? '높음' : '성능 우선'}</b>
            </button>
            <button
              className="row wide"
              onClick={() => {
                localStorage.motion = String(!animate)
                set({ motion: !animate })
              }}
            >
              메인 배경 움직임 <b>{animate ? '켜짐' : '꺼짐'}</b>
            </button>
            {s && (
              <button
                className="wide"
                onClick={() => {
                  camera(0)
                  panel(null)
                }}
              >
                카메라 초기화
              </button>
            )}
          </>
        ) : page === 'library' ? (
          <Library />
        ) : page === 'pack' ? (
          <Pack />
        ) : page === 'menu' ? (
          <>
            <button className="gold wide" onClick={() => panel(null)}>
              계속하기
            </button>
            <button className="wide" onClick={() => panel('settings')}>
              <Settings />
              환경설정
            </button>
            <button className="wide" onClick={() => panel('help')}>
              <BookOpen />
              게임 방법
            </button>
            {s?.phase !== 'lobby' && s?.host === id && (
              <button className="wide" onClick={() => panel('return')}>
                <UsersRound />
                대기실로 돌아가기
              </button>
            )}
            <button className="wide" onClick={() => panel('exit')}>
              <DoorOpen />방 나가기
            </button>
          </>
        ) : page === 'invite' ? (
          <>
            <p>
              초대 코드　<strong>{s?.code}</strong>
            </p>
            <input
              readOnly
              onFocus={(e) => e.target.select()}
              value={location.origin + '/?room=' + s?.code}
            />
            <button className="wide" onClick={copyLink}>
              <Copy />
              링크 복사
            </button>
          </>
        ) : (
          <>
            <p>
              {page === 'exit'
                ? '현재 테이블에서 나가시겠어요?'
                : '진행 중인 게임이 종료되고 모두 대기실로 이동합니다.'}
            </p>
            <div className="flex gap-3">
              <button className="wide" onClick={() => panel(null)}>
                취소
              </button>
              <button
                className="gold wide"
                onClick={() => {
                  if (page === 'exit') leave()
                  else send({ type: 'lobby' })
                }}
              >
                확인
              </button>
            </div>
          </>
        )}
      </motion.section>
    </motion.div>
  )
}
function Detail({ card: c }: { card: Card }) {
  const { s, origin, favorites } = useGame(),
    p = packs[c.pack],
    can = s && activeVote(s.phase) && s.card?.pack === c.pack && s.card.num === c.num
  const twist =
    s?.card?.id === c.id ? s.card.twist : s?.discard?.id === c.id ? s.discard.twist : undefined
  const [zoom, scale] = useState(1),
    [tilt, turn] = useState([0, 0])
  const close = () => set({ detail: undefined }),
    from = { x: origin[0], y: origin[1], scale: 0.24, opacity: 0 }
  return (
    <motion.div
      className="overlay detail"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onWheel={(e) => scale(Math.max(0.72, Math.min(1.22, zoom - e.deltaY * 0.001)))}
    >
      <motion.article
        initial={from}
        exit={from}
        animate={{ x: 0, y: 0, scale: zoom, opacity: 1, rotateY: tilt[0], rotateX: tilt[1] }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        onMouseMove={(e) =>
          turn([(e.clientX - innerWidth / 2) / 85, (innerHeight / 2 - e.clientY) / 100])
        }
        onMouseLeave={() => turn([0, 0])}
        style={{ borderColor: p.color }}
      >
        <header className="row">
          <b style={{ color: p.color }}>
            {p.name} · #{String(c.num).padStart(2, '0')}
          </b>
          <Icon label="닫기" onClick={close}>
            <X />
          </Icon>
        </header>
        <div className="text-center">
          <div className="emoji">{p.icon}</div>
          <small>{p.level}</small>
          <h2>{c.title}</h2>
        </div>
        <div className="opts">
          <div>
            <b>A</b>
            {c.a}
          </div>
          <i>VS</i>
          <div>
            <b>B</b>
            {c.b}
          </div>
        </div>
        {twist && (
          <p className="twist">
            <b>추가 조건</b> {twist}
          </p>
        )}
        <footer className="flex gap-2">
          {can &&
            (['A', 'B'] as const).map((side) => (
              <button
                key={side}
                className={'vote ' + side}
                disabled={!!s.mine}
                onClick={() => send({ type: 'vote', side })}
              >
                {s.mine === side && <Check />}
                {side} 선택
              </button>
            ))}
          {c.pack !== 7 && (
            <Icon label="즐겨찾기" onClick={() => saveFavorite(c)}>
              <Heart fill={favorites.includes(c.pack + '-' + c.num) ? '#ee685b' : 'none'} />
            </Icon>
          )}
          <button onClick={close}>닫기</button>
        </footer>
      </motion.article>
    </motion.div>
  )
}
function App() {
  const { s, panel: page, detail, toast } = useGame()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const g = get()
      if ((e.target as HTMLElement)?.matches('input,textarea,select')) {
        if (e.key === 'Escape') (e.target as HTMLElement).blur()
        return
      }
      if (e.key === 'Escape') {
        if (g.detail) set({ detail: undefined })
        else if (g.panel) panel(null)
        else if (g.s) panel('menu')
      }
      if (!g.s || g.panel || g.detail || e.repeat) return
      if (e.code === 'Space') {
        e.preventDefault()
        camera(0)
      }
      if (e.code === 'KeyV') camera((g.view + 1) % 4)
      if (e.code === 'KeyF') send({ type: 'flip' })
      if (e.code === 'KeyG') send({ type: 'tidy' })
      if (e.code === 'KeyS') send({ type: 'start' })
      if (e.key === 'Alt' && g.s.card) {
        e.preventDefault()
        inspect(g.s.card)
        held = true
      }
    }
    let held = false
    const up = (e: KeyboardEvent) => {
      if (held && e.key === 'Alt') {
        held = false
        set({ detail: undefined })
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
    }
  }, [])
  return (
    <>
      {s ? (
        <main className="game">
          <Suspense fallback={<div className="loading">테이블을 준비하고 있어요…</div>}>
            <Table />
          </Suspense>
          <Hud />
        </main>
      ) : (
        <Home />
      )}
      <AnimatePresence>{page && <Modal key={page} page={page} />}</AnimatePresence>
      <AnimatePresence>{detail && <Detail card={detail} />}</AnimatePresence>
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
