import * as T from 'three'
import { packs, type Card } from '../shared/packs'
type C = CanvasRenderingContext2D
const gold = '#eac580',
  ivory = '#fff1cf'
function paint(w: number, h: number, draw: (c: C) => void) {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  const c = a.getContext('2d')!
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  draw(c)
  const t = new T.CanvasTexture(a)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function star(c: C, x: number, y: number, r: number, color = gold) {
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.29 : r
    c.lineTo(x + Math.cos((i * Math.PI) / 4) * d, y + Math.sin((i * Math.PI) / 4) * d)
  }
  c.fill()
}
function ring(c: C, x: number, y: number, r: number, color: string, w = 2) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.stroke()
}
function words(c: C, str: string, x: number, y: number, size: number, color = ivory, w = 480) {
  c.fillStyle = color
  c.font = '850 ' + size + 'px "Pretendard Variable", "Malgun Gothic", sans-serif'
  c.fillText(str, x, y, w)
}
function rect(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke = '',
  width = 2,
) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
}
export function board(wood = false, lobby = false) {
  return paint(1536, 1536, (c) => {
    c.translate(768, 768)
    if (wood) {
      c.fillStyle = '#874227'
      c.fillRect(-768, -768, 1536, 1536)
      for (let i = 0; i < 4500; i++) {
        const y = Math.random() * 1550 - 775,
          x = Math.random() * 1500 - 1250
        c.strokeStyle = i % 2 ? '#31120544' : '#f9be771f'
        c.lineWidth = Math.random() * 4
        c.beginPath()
        c.moveTo(x, y)
        c.bezierCurveTo(x + 180, y + 8, x + 360, y - 8, x + 850, y + Math.random() * 9)
        c.stroke()
      }
      ring(c, 0, 0, 752, '#432315', 5)
      ring(c, 0, 0, 748, '#f8af60')
      ring(c, 0, 0, 697, '#391b0d', 13)
      ring(c, 0, 0, 697, gold, 4)
      return
    }
    const g = c.createRadialGradient(-90, -150, 0, 0, 0, 785)
    g.addColorStop(0, '#286758')
    g.addColorStop(0.76, '#11493f')
    g.addColorStop(1, '#092b29')
    c.fillStyle = g
    c.fillRect(-768, -768, 1536, 1536)
    const pixels = c.getImageData(0, 0, 1536, 1536)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = (Math.random() - 0.5) * 24
      for (let j = 0; j < 3; j++) pixels.data[i + j] += v
    }
    c.putImageData(pixels, 0, 0)
    ring(c, 0, 0, 751, '#051d1b', 9)
    ring(c, 0, 0, 734, '#d3b070', 3)
    ring(c, 0, 0, 706, '#caac6980')
    c.setLineDash([8, 7])
    ring(c, 0, 0, 743, '#c8a66b99')
    c.setLineDash([])
    for (let i = 0; i < 48; i++) {
      star(c, 720, 0, i % 6 === 0 ? 15 : 6)
      c.rotate(Math.PI / 24)
    }
    ring(c, 0, 0, 357, '#b6c49630', 3)
    ring(c, 0, 0, 350, '#b6c49630')
    for (let j = 0; j < 4; j++) {
      for (let i = -2; i <= 2; i++) star(c, i * 41, 543, i ? 7 : 16, '#ddba74a0')
      c.rotate(Math.PI / 2)
    }
    if (lobby) {
      c.setLineDash([14, 10])
      rect(c, -509, -114, 1018, 228, 49, '#eed2950c', '#ebcf8e88', 3)
      c.setLineDash([])
    } else {
      for (let x of [-435, 435]) rect(c, x - 135, -194, 270, 388, 22, '#0e2c2830', '#b8b88e70', 4)
      words(c, '사용한 카드', 435, 0, 31, '#ced8b970')
    }
  })
}
export function face(pack: number, card?: Card, back = false) {
  return paint(512, 704, (c) => {
    const p = packs[pack],
      col = back ? '#273960' : p.color
    rect(c, 1, 1, 510, 702, 34, ivory)
    if (card) {
      rect(c, 10, 10, 492, 684, 26, '#fff4dc', col, 5)
      words(c, p.name + '   ·   ' + String(card.num).padStart(2, '0'), 256, 62, 34, col)
      words(c, p.icon, 256, 163, 104)
      star(c, 144, 156, 22)
      star(c, 366, 138, 15)
      const title = card.title
      if (title.length <= 14) words(c, title, 256, 263, 42, '#292536', 440)
      else {
        const mid = Math.round(title.length / 2),
          cut = title.indexOf(' ', mid - 2)
        const split = cut < 0 || cut > mid + 3 ? mid : cut
        ;[title.slice(0, split), title.slice(split)].forEach((v, i) =>
          words(c, v.trim(), 256, 237 + i * 40, 36, '#292536', 447),
        )
      }
      ;[card.a, card.b].forEach((t, i) => {
        const y = i ? 579 : 389,
          col = i ? '#cf473c' : '#2663bc'
        rect(c, 33, y - 74, 446, 148, 24, i ? '#feddd0' : '#d9e9fd')
        words(c, i ? 'B' : 'A', 79, y, 51, col)
        const lines = ['']
        for (const word of t.split(' ')) {
          const j = lines.length - 1
          if ((lines[j] + ' ' + word).trim().length > 10) lines.push(word)
          else lines[j] = (lines[j] + ' ' + word).trim()
        }
        const lineHeight = Math.min(lines.length > 3 ? 31 : 39, Math.floor(138 / lines.length))
        lines.forEach((line, j) =>
          words(
            c,
            line,
            285,
            y + (j - (lines.length - 1) / 2) * lineHeight,
            Math.min(35, lineHeight - 1),
            col,
            330,
          ),
        )
      })
      words(c, 'VS', 256, 485, 31, '#784a27')
      return
    }
    rect(c, 10, 10, 492, 684, 26, col)
    c.save()
    c.beginPath()
    c.roundRect(10, 10, 492, 684, 26)
    c.clip()
    if (pack === 12 && !back) {
      const g = c.createLinearGradient(0, 0, 450, 600)
      ;['#e95755', '#ffaf34', '#30ae86', '#4773d3', '#9152b8'].forEach((v, i) =>
        g.addColorStop(i / 4, v),
      )
      c.fillStyle = g
      c.fillRect(0, 0, 512, 704)
    }
    c.translate(256, 316)
    for (let i = 0; i < 28; i++) {
      c.fillStyle = '#fff8d918'
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(500, -30)
      c.lineTo(500, 30)
      c.fill()
      c.rotate(Math.PI / 14)
    }
    c.restore()
    rect(c, 29, 29, 454, 646, 23, '#0000', gold, 5)
    rect(c, 39, 39, 434, 626, 20, '#0000', ivory)
    for (const x of [64, 448]) for (const y of [68, 636]) star(c, x, y, 28)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      star(c, 256 + Math.cos(a) * 182, 318 + Math.sin(a) * 199, i % 2 ? 17 : 12, ivory)
    }
    if (back) {
      ring(c, 256, 348, 163, gold, 4)
      ring(c, 256, 348, 148, gold)
      star(c, 256, 344, 128)
      star(c, 256, 344, 76, ivory)
      words(c, 'PickSide', 256, 555, 54, gold)
      return
    }
    words(c, 'PickSide', 256, 97, 42)
    ring(c, 256, 314, 150, ivory, 4)
    ring(c, 256, 314, 144, gold, 3)
    words(c, p.icon, 256, 317, 212)
    rect(c, 18, 515, 476, 103, 10, '#23172582')
    words(c, p.name, 256, 567, 66, ivory, 419)
  })
}
export function disc(label: string, col: string) {
  return paint(256, 256, (c) => {
    c.fillStyle = col
    c.fillRect(0, 0, 256, 256)
    c.setLineDash([27, 36])
    ring(c, 128, 128, 120, ivory, 33)
    c.setLineDash([])
    ring(c, 128, 128, 89, ivory, 4)
    words(c, label, 128, 134, 133)
  })
}
export function shadow() {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#09070999')
    g.addColorStop(0.64, '#09070966')
    g.addColorStop(1, '#09070900')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
