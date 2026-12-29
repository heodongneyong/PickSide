import { useEffect, useState, useRef } from 'react'
import {
  CircleHelp,
  Settings,
  Maximize,
  LogOut,
  UsersRound,
  Copy,
  Layers,
  Camera,
  Brush,
  MessageCircle,
  Send,
  Minus,
  ChevronRight,
  Shuffle,
  Check,
  Hand,
  Smile,
  Eye,
  Menu,
} from 'lucide-react'
import { Icon } from './main'
import { useGame, panel, send, copyLink, fullscreen, camera, inspect, get } from './store'
import { colors, packs } from '../shared/packs'
import { activeVote, type Phase, type State } from '../shared/game'
const stages: Record<Phase, string> = {
  lobby: '카드팩 선택',
  shuffle: '덱 섞는 중',
  draw: '카드 뽑기',
  flip: '카드 뒤집기',
  vote: '비밀 투표',
  count: '동시 공개',
  talk: '자유 토론',
  final: '최종 투표',
  lastCount: '최종 공개',
  result: '최종 결과',
}
function Timer({ s }: { s: State }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 200)
    return () => clearInterval(t)
  }, [])
  const sec = Math.max(0, Math.ceil((s.deadline - get().offset - Date.now()) / 1000))
  if (!s.deadline || s.phase === 'shuffle') return null
  if (['count', 'lastCount'].includes(s.phase)) return <strong className="count">{sec || 1}</strong>
  return (
    <b className="timer">
      {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
    </b>
  )
}
function Chat({ s }: { s: State }) {
  const [hide, show] = useState(false),
    [emote, toggle] = useState(false)
  const input = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null)
  function focusChat() {
    show(false)
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.key === 'Enter' &&
        !get().panel &&
        !(e.target as HTMLElement).matches('input,button,select')
      ) {
        e.preventDefault()
        focusChat()
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [s.messages.length, s.messages.at(-1)?.time, hide])
  return (
    <div className={'chat ' + (hide ? 'hiddenChat' : '')}>
      {hide ? (
        <Icon label="채팅 열기" onClick={focusChat}>
          <MessageCircle />
        </Icon>
      ) : (
        <>
          <header className="row">
            <b>
              <MessageCircle size={15} />
              테이블 채팅
            </b>
            <button title="채팅 숨기기" onClick={() => show(true)}>
              <Minus size={18} />
            </button>
          </header>
          <div ref={log} className="log">
            {s.messages.map((m, i) => (
              <div key={i}>
                <b style={{ color: colors[m.seat] || '#ebc582' }}>{m.name}</b> {m.body}
              </div>
            ))}
          </div>
          {emote && (
            <div className="faces">
              {['👏', '😂', '😮', '❤️', '👍', '🤔'].map((body) => (
                <button
                  key={body}
                  onClick={() => {
                    send({ type: 'chat', body })
                    toggle(false)
                    input.current?.focus({ preventScroll: true })
                  }}
                >
                  {body}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const el = input.current!
              if (el.value.trim()) send({ type: 'chat', body: el.value })
              el.value = ''
              el.focus({ preventScroll: true })
            }}
          >
            <button type="button" title="이모티콘" onClick={() => toggle(!emote)}>
              <Smile size={17} />
            </button>
            <input placeholder="Enter로 대화하기" maxLength={180} ref={input} />
            <button title="전송">
              <Send size={16} />
            </button>
          </form>
        </>
      )}
    </div>
  )
}
function Results({ s }: { s: State }) {
  const v = s.last || s.first!
  const vals = Object.values(v).filter((x) => x !== '패스'),
    a = vals.filter((x) => x === 'A').length,
    b = vals.length - a
  return (
    <aside className="results glass">
      <h3>
        {s.last ? '최종 결과' : '첫 투표 결과'}
        <small>
          {!vals.length
            ? '모두 기권'
            : !a || !b
              ? '만장일치'
              : a === b
                ? '동점'
                : (a < b ? 'A' : 'B') + ' 소수 의견'}
        </small>
      </h3>
      <div className="bar">
        <i style={{ flex: a || 0.001 }} />
        <i style={{ flex: b || 0.001 }} />
      </div>
      <div className="row">
        <b>
          A {a}표 · {Math.round((100 * a) / (vals.length || 1))}%
        </b>
        <b>
          B {b}표 · {Math.round((100 * b) / (vals.length || 1))}%
        </b>
      </div>
      {s.players.map((p) => (
        <div key={p.id} className="row">
          <span style={{ color: colors[p.seat] }}>{p.name}</span>
          <b>
            {s.last && s.first?.[p.id] !== v[p.id] && <em>{s.first?.[p.id] || '기권'} → </em>}
            {v[p.id] || '기권'}
          </b>
        </div>
      ))}
    </aside>
  )
}
function neighbors(s: State, id: string) {
  const ordered = s.players.filter((p) => p.online).sort((a, b) => a.seat - b.seat),
    i = ordered.findIndex((p) => p.id === id),
    n = ordered.length
  if (n < 2) return '다른 참가자를 기다리는 중'
  return '왼쪽 · ' + ordered[(i + n - 1) % n].name + '　/　오른쪽 · ' + ordered[(i + 1) % n].name
}
function Actions({ s, id }: { s: State; id: string }) {
  const me = s.players.find((p) => p.id === id)!,
    host = s.host === id,
    turn = s.turn === id
  const who = s.players.find((p) => p.id === s.turn)?.name
  if (s.phase === 'lobby')
    return (
      <>
        <div className="hint">
          {host ? '팩을 클릭하거나 가운데로 끌어 놓으세요' : '원하는 팩을 살펴보고 준비해 주세요'} ·{' '}
          <b>{s.selected.length}개 선택</b>
        </div>
        <div className="flex gap-2">
          <button onClick={() => panel('library')}>
            <Layers />
            카드팩
          </button>
          {host ? (
            <button
              className="gold"
              disabled={
                !s.selected.length ||
                s.players.length < 2 ||
                s.players.some((p) => !p.online || (p.id !== id && !p.ready))
              }
              onClick={() => send({ type: 'start' })}
            >
              <Shuffle />
              {s.players.length < 2 ? '친구 기다리는 중' : '섞고 시작하기'}
            </button>
          ) : (
            <button className="gold" onClick={() => send({ type: 'ready' })}>
              <Check />
              {me.ready ? '준비 취소' : '준비 완료'}
            </button>
          )}
        </div>
      </>
    )
  if (s.phase === 'flip' || s.phase === 'draw')
    return (
      <button className="gold" disabled={!turn} onClick={() => send({ type: s.phase })}>
        <Hand />
        {turn ? stages[s.phase] : who + ' 님 차례'}
      </button>
    )
  if (activeVote(s.phase))
    return (
      <>
        <div className="hint">
          {s.mine ? s.mine + ' 선택 완료' : '카드를 클릭해 크게 볼 수 있어요'} · {s.voted.length}/
          {s.players.length}명 투표
        </div>
        <div className="flex gap-3">
          {(['A', 'B'] as const).map((side) => (
            <button
              className={'vote ' + side}
              disabled={!!s.mine}
              key={side}
              onClick={() => send({ type: 'vote', side })}
            >
              {s.mine === side && <Check />}
              {side} 선택
            </button>
          ))}
          {!s.mine && <button onClick={() => send({ type: 'vote', side: '패스' })}>패스</button>}
        </div>
      </>
    )
  if (s.phase === 'talk')
    return host ? (
      <div className="flex gap-2">
        {!!s.deadline && <button onClick={() => send({ type: 'extend' })}>+30초</button>}
        <button className="gold" onClick={() => send({ type: 'final' })}>
          토론 종료 · 최종 투표
          <ChevronRight />
        </button>
      </div>
    ) : (
      <div className="hint">선택한 이유를 이야기해 보세요</div>
    )
  if (s.phase === 'result')
    return host ? (
      <div className="flex gap-2">
        <button onClick={() => panel('return')}>대기실</button>
        {s.remaining ? (
          <button className="gold" onClick={() => send({ type: 'next' })}>
            다음 라운드
            <ChevronRight />
          </button>
        ) : (
          <div className="hint">모든 질문을 마쳤어요!</div>
        )}
      </div>
    ) : (
      <div className="hint">방장이 다음 라운드를 시작할 수 있어요</div>
    )
  return null
}
export function Hud() {
  const { s: state, id, detail, view, connected, panel: page } = useGame(),
    s = state!
  return (
    <>
      <div className="roomId glass">
        <div className="row">
          <strong>
            Pick<span>Side</span>
          </strong>
          <small>
            <UsersRound size={14} />
            {s.players.length}/{s.max}
          </small>
        </div>
        <b>{s.title}</b>
        {id !== 'local' && (
          <button title="초대 링크 복사" onClick={copyLink}>
            초대 코드　{s.code}
            <Copy size={14} />
          </button>
        )}
      </div>
      <div className="phase glass">
        <small>
          {s.phase === 'lobby' ? '대기실' : '라운드 ' + Math.max(1, s.round)}
          {s.card ? '　·　' + packs[s.card.pack].name : ''}
        </small>
        <div>
          {stages[s.phase]}
          <Timer s={s} />
        </div>
      </div>
      <div className="tools hudtools">
        <Icon label="게임 메뉴" onClick={() => panel('menu')}>
          <Menu />
        </Icon>
        <Icon label="환경설정" onClick={() => panel('settings')}>
          <Settings />
        </Icon>
        <Icon label="게임 방법" onClick={() => panel('help')}>
          <CircleHelp />
        </Icon>
        <Icon label="전체화면" onClick={fullscreen}>
          <Maximize />
        </Icon>
        <Icon label="방 나가기" onClick={() => panel('exit')}>
          <LogOut />
        </Icon>
      </div>
      <div className="tools bottomtools">
        {s.card && (
          <Icon label="카드 크게 보기" onClick={() => inspect(s.card!)}>
            <Eye />
          </Icon>
        )}
        <Icon label="시점 변경 (V)" onClick={() => camera((view + 1) % 4)}>
          <Camera />
        </Icon>
        {s.host === id && (
          <Icon label="정리 (G)" onClick={() => send({ type: 'tidy' })}>
            <Brush />
          </Icon>
        )}
        <Icon label="카드 컬렉션" onClick={() => panel('library')}>
          <Layers />
        </Icon>
      </div>
      {s.card?.twist && (
        <aside className="condition glass">
          <b>✦　추가 조건</b>
          <p>{s.card.twist}</p>
        </aside>
      )}
      {s.card?.pack === 10 && <div className="neighbors glass">{neighbors(s, id)}</div>}
      <section className="actions">
        <Actions s={s} id={id} />
      </section>
      {(s.phase === 'result' || s.phase === 'talk') && <Results s={s} />}
      {!page && <Chat s={s} />}
      {!connected && id !== 'local' && (
        <div className="overlay">
          재연결 중…{' '}
          <button className="wide max-w-36" onClick={() => panel('exit')}>
            나가기
          </button>
        </div>
      )}
    </>
  )
}
