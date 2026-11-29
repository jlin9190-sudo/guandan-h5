import {
  PLATES,
  STRAIGHTS,
  TUBES,
  handText,
  isJoker,
  isWild,
  powerRank,
} from './cards.js'

export function bombTier(play) {
  if (!play) return 0
  if (play.kind === 'jokerBomb') return 100
  if (play.kind === 'straightFlush') return 40
  if (play.kind === 'bomb') {
    const count = play.cards.length
    if (count >= 6) return 60 + count
    if (count === 5) return 30
    return 20
  }
  return 0
}

export function beats(next, prev) {
  if (!next) return false
  if (!prev) return true
  const nextTier = bombTier(next)
  const prevTier = bombTier(prev)
  if (nextTier || prevTier) {
    if (nextTier !== prevTier) return nextTier > prevTier
    return next.key > prev.key
  }
  if (next.kind !== prev.kind) return false
  return next.key > prev.key
}

function asPlay(kind, cards, key) {
  return { kind, cards: cards.slice(), key, label: handText({ kind, cards, key }) }
}

function splitWild(cards, level) {
  const wilds = []
  const rest = []
  for (const card of cards) {
    if (isWild(card, level)) wilds.push(card)
    else rest.push(card)
  }
  return { wilds, rest }
}

function tryJokerBomb(cards) {
  if (cards.length !== 4) return null
  if (!cards.every(isJoker)) return null
  return asPlay('jokerBomb', cards, 1)
}

function trySingle(cards, level) {
  if (cards.length !== 1) return null
  return asPlay('single', cards, powerRank(cards[0].rank, level))
}

function tryPair(cards, level) {
  if (cards.length !== 2) return null
  const { wilds, rest } = splitWild(cards, level)
  if (rest.some(isJoker)) {
    if (wilds.length) return null
    if (rest[0].rank !== rest[1].rank) return null
    return asPlay('pair', cards, powerRank(rest[0].rank, level))
  }
  if (rest.length === 0) return asPlay('pair', cards, powerRank(level, level))
  if (rest.length === 1) return asPlay('pair', cards, powerRank(rest[0].rank, level))
  if (rest[0].rank !== rest[1].rank) return null
  return asPlay('pair', cards, powerRank(rest[0].rank, level))
}

function tryTriple(cards, level) {
  if (cards.length !== 3) return null
  if (cards.some(isJoker)) return null
  const { rest } = splitWild(cards, level)
  if (!rest.length) return null
  if (!rest.every((card) => card.rank === rest[0].rank)) return null
  return asPlay('triple', cards, powerRank(rest[0].rank, level))
}

function tryBomb(cards, level) {
  if (cards.length < 4) return null
  if (cards.some(isJoker)) return null
  const { rest } = splitWild(cards, level)
  if (!rest.length) return null
  if (!rest.every((card) => card.rank === rest[0].rank)) return null
  return asPlay('bomb', cards, powerRank(rest[0].rank, level))
}

function tryStraight(cards, level) {
  if (cards.length !== 5) return null
  const { wilds, rest } = splitWild(cards, level)
  if (rest.some(isJoker)) return null
  const ranks = rest.map((card) => card.rank)
  if (new Set(ranks).size !== ranks.length) return null
  for (let i = STRAIGHTS.length - 1; i >= 0; i--) {
    const window = STRAIGHTS[i]
    if (!ranks.every((rank) => window.includes(rank))) continue
    if (wilds.length !== 5 - ranks.length) continue
    const suits = new Set(rest.map((card) => card.suit))
    const flush = rest.length > 0 && suits.size === 1
    return asPlay(flush ? 'straightFlush' : 'straight', cards, i)
  }
  return null
}

function tryGrouped(cards, level, windows, needEach, kind) {
  if (cards.length !== windows[0].length * needEach) return null
  const { wilds, rest } = splitWild(cards, level)
  if (rest.some(isJoker)) return null
  const count = new Map()
  for (const card of rest) count.set(card.rank, (count.get(card.rank) || 0) + 1)
  for (let i = windows.length - 1; i >= 0; i--) {
    const window = windows[i]
    const allowed = new Set(window)
    let ok = true
    for (const rank of count.keys()) {
      if (!allowed.has(rank)) ok = false
    }
    if (!ok) continue
    let deficit = 0
    for (const rank of window) {
      const have = count.get(rank) || 0
      if (have > needEach) {
        ok = false
        break
      }
      deficit += needEach - have
    }
    if (!ok || deficit !== wilds.length) continue
    return asPlay(kind, cards, i)
  }
  return null
}

function tryFullHouse(cards, level) {
  if (cards.length !== 5) return null
  if (cards.some(isJoker)) return null
  const { wilds, rest } = splitWild(cards, level)
  const count = new Map()
  for (const card of rest) count.set(card.rank, (count.get(card.rank) || 0) + 1)
  const ranks = [...count.keys()]
  if (ranks.length === 0 || ranks.length > 2) return null
  if (ranks.length === 1) {
    if (count.get(ranks[0]) === 3 && wilds.length === 2) {
      return asPlay('fullhouse', cards, powerRank(ranks[0], level))
    }
    return null
  }
  let best = null
  for (const tripleRank of ranks) {
    const pairRank = ranks.find((rank) => rank !== tripleRank)
    const tripleCount = count.get(tripleRank)
    const pairCount = count.get(pairRank)
    if (tripleCount > 3 || pairCount > 2) continue
    if ((3 - tripleCount) + (2 - pairCount) !== wilds.length) continue
    const key = powerRank(tripleRank, level)
    if (!best || key > best.key) best = asPlay('fullhouse', cards, key)
  }
  return best
}

const LEAD_ORDER = {
  jokerBomb: 100,
  bomb: 90,
  straightFlush: 80,
  plate: 70,
  tube: 60,
  fullhouse: 50,
  straight: 40,
  triple: 30,
  pair: 20,
  single: 10,
}

export function classifyAll(cards, level) {
  if (!cards || !cards.length) return []
  const jokerBomb = tryJokerBomb(cards)
  if (jokerBomb) return [jokerBomb]
  const found = []
  const bomb = tryBomb(cards, level)
  if (bomb) found.push(bomb)
  const straight = tryStraight(cards, level)
  if (straight) found.push(straight)
  const plate = tryGrouped(cards, level, PLATES, 3, 'plate')
  if (plate) found.push(plate)
  const tube = tryGrouped(cards, level, TUBES, 2, 'tube')
  if (tube) found.push(tube)
  if (!bomb) {
    const full = tryFullHouse(cards, level)
    if (full) found.push(full)
  }
  const triple = tryTriple(cards, level)
  if (triple) found.push(triple)
  const pair = tryPair(cards, level)
  if (pair) found.push(pair)
  const single = trySingle(cards, level)
  if (single) found.push(single)
  return found
}

export function resolvePlay(cards, level, target, preferKind) {
  const hands = classifyAll(cards, level)
  if (!hands.length) return { error: '不是有效牌型', hands }
  const pool = target ? hands.filter((play) => beats(play, target)) : hands.slice()
  if (!pool.length) return { error: '压不过', hands }
  if (preferKind) {
    const picked = pool.find((play) => play.kind === preferKind)
    if (picked) return { hand: picked, hands }
  }
  pool.sort((a, b) => {
    const tier = bombTier(b) - bombTier(a)
    if (tier) return tier
    return LEAD_ORDER[b.kind] - LEAD_ORDER[a.kind]
  })
  return { hand: pool[0], hands }
}
