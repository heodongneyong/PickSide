import type { Card } from './packs'
import ice from './questions/01_ice.json' with { type: 'json' }
import love from './questions/02_love.json' with { type: 'json' }
import friend from './questions/03_friend.json' with { type: 'json' }
import money from './questions/04_money.json' with { type: 'json' }
import power from './questions/05_power.json' with { type: 'json' }
import hard from './questions/06_hard.json' with { type: 'json' }
import ethics from './questions/07_ethics.json' with { type: 'json' }
import adult from './questions/08_adult.json' with { type: 'json' }
import fun from './questions/09_fun.json' with { type: 'json' }
import life from './questions/10_life.json' with { type: 'json' }
import table from './questions/11_table.json' with { type: 'json' }
import classic from './questions/12_classic.json' with { type: 'json' }
const sources = [ice, love, friend, money, power, hard, ethics, adult, fun, life, table, classic]
export const catalog = sources.map((s) => s.packs[0])
export const randomId = catalog.length
const unique = new Set<string>()
export const cards: Card[][] = sources.map((file, pack) =>
  file.cards
    .filter((item) => {
      if (unique.has(item.id)) return false
      unique.add(item.id)
      if (item.packId !== catalog[pack].id || item.adultOnly !== catalog[pack].adultOnly)
        throw new Error('팩 정보 불일치 ' + item.id)
      return true
    })
    .map((item, i) => ({
      id: item.id,
      pack,
      num: i + 1,
      title: item.question,
      a: item.optionA,
      b: item.optionB,
      twist: item.twist,
      adultOnly: item.adultOnly,
    })),
)
export const safeCards = cards.flat().filter((c) => !c.adultOnly)
export function mix(ids: number[]) {
  const pool = new Map<string, Card>()
  for (const id of ids)
    for (const card of id === randomId ? safeCards : cards[id] || []) pool.set(card.id, card)
  const deck = [...pool.values()]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
