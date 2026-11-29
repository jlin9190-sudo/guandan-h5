import {
  PLATES,
  STRAIGHTS,
  SUITS,
  TUBES,
  facePoint,
  isJoker,
  isWild,
  partnerSeat,
} from './cards.js'
import { legalReturn, legalTribute } from './deal.js'
import { beats, bombTier, classifyAll } from './hands.js'

function groupByRank(cards) {
  const groups = new Map()
  for (const card of cards) {
    const list = groups.get(card.rank) || []
    list.push(card)
    groups.set(card.rank, list)
  }
  return groups
}

function pickWindow(window, groups, wilds, need, suit) {
  const chosen = []
  let wildNeed = 0
  for (const rank of window) {
    let pool = groups.get(rank) || []
    if (suit) pool = pool.filter((card) => card.suit === suit)
    const take = pool.slice(0, need)
    if (take.length < need) wildNeed += need - take.length
    chosen.push(...take)
  }
  if (wildNeed > wilds.length) return null
  return chosen.concat(wilds.slice(0, wildNeed))
}

function pickFullHouse(groups, wilds, tripleRank, pairRank) {
  let triple = (groups.get(tripleRank) || []).slice(0, 3)
  let pair = (groups.get(pairRank) || []).slice(0, 2)
  if (!triple.length && !pair.length) return null
  const need = (3 - triple.length) + (2 - pair.length)
  if (need < 0 || need > wilds.length) return null
  if (triple.length + pair.length + need !== 5) return null
  return [...triple, ...pair, ...wilds.slice(0, need)]
}

function candidateSets(cards, level) {
  const wilds = cards.filter((card) => isWild(card, level))
  const rest = cards.filter((card) => !isWild(card, level))
  const groups = groupByRank(rest)
  const sets = []
  const seenSingle = new Set()
  for (const card of cards) {
    const key = `${card.rank}${isWild(card, level) ? 'W' : ''}`
    if (seenSingle.has(key)) continue
    seenSingle.add(key)
    sets.push([card])
  }
  for (const [rank, group] of groups) {
    if (isJoker(group[0])) {
      if (group.length >= 2) sets.push(group.slice(0, 2))
      continue
    }
    for (let size = 2; size <= 8; size++) {
      if (group.length >= size) sets.push(group.slice(0, size))
      if (wilds[0] && group.length >= size - 1 && size - 1 > 0) {
        sets.push([...group.slice(0, size - 1), wilds[0]])
      }
      if (wilds[1] && group.length >= size - 2 && size - 2 > 0) {
        sets.push([...group.slice(0, size - 2), wilds[0], wilds[1]])
      }
    }
  }
  if (wilds.length === 2) sets.push([wilds[0], wilds[1]])
  const jokers = rest.filter(isJoker)
  if (jokers.length >= 4) sets.push(jokers.slice(0, 4))
  for (const window of STRAIGHTS) {
    const plain = pickWindow(window, groups, wilds, 1)
    if (plain) sets.push(plain)
    for (const suit of SUITS) {
      const flush = pickWindow(window, groups, wilds, 1, suit)
      if (flush) sets.push(flush)
    }
  }
  for (const window of TUBES) {
    const picked = pickWindow(window, groups, wilds, 2)
    if (picked) sets.push(picked)
  }
  for (const window of PLATES) {
    const picked = pickWindow(window, groups, wilds, 3)
    if (picked) sets.push(picked)
  }
  const ranks = [...groups.keys()].filter((rank) => rank !== 'SJ' && rank !== 'BJ')
  for (const tripleRank of ranks) {
    for (const pairRank of ranks) {
      if (tripleRank === pairRank) continue
      const full = pickFullHouse(groups, wilds, tripleRank, pairRank)
      if (full) sets.push(full)
    }
  }
  return sets
}

function optionKey(play) {
  return `${play.kind}:${play.key}:${play.cards.map((card) => card.id).sort().join(',')}`
}

export function optionsFor(cards, level, target) {
  const found = []
  const seen = new Set()
  for (const set of candidateSets(cards, level)) {
    for (const play of classifyAll(set, level)) {
      if (target && !beats(play, target)) continue
      const key = optionKey(play)
      if (seen.has(key)) continue
      seen.add(key)
      found.push(play)
    }
  }
  return found
}

function minBy(list, score) {
  return list.slice().sort((a, b) => score(a) - score(b) || a.cards[0].id.localeCompare(b.cards[0].id))[0]
}

function playOf(play) {
  return { type: 'play', cardIds: play.cards.map((card) => card.id), kind: play.kind }
}

function lowestCard(cards, score) {
  return cards.slice().sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id))[0]
}

function pickReturn(hand, level, difficulty) {
  const legal = legalReturn(hand, level)
  if (difficulty === 'easy') return lowestCard(legal, (card) => -facePoint(card))
  if (difficulty === 'normal') return lowestCard(legal, (card) => facePoint(card))
  const counts = new Map()
  for (const card of hand) {
    if (isJoker(card)) continue
    counts.set(card.rank, (counts.get(card.rank) || 0) + 1)
  }
  const singles = legal.filter((card) => counts.get(card.rank) === 1)
  return lowestCard(singles.length ? singles : legal, (card) => facePoint(card))
}

function lead(options, difficulty) {
  const singles = options.filter((play) => play.kind === 'single')
  const pairs = options.filter((play) => play.kind === 'pair')
  const soft = options.filter((play) => bombTier(play) === 0)
  if (difficulty === 'easy') return playOf(minBy(singles, (play) => play.key))
  if (difficulty === 'normal') {
    const pool = pairs.length ? pairs : (singles.length ? singles : soft)
    return playOf(minBy(pool, (play) => play.key))
  }
  const pool = soft.length ? soft : options
  return playOf(minBy(pool, (play) => -play.cards.length * 100 + play.key))
}

function follow(match, options, difficulty) {
  if (!options.length) return { type: 'pass' }
  const deal = match.current
  const seat = deal.turn
  const soft = options.filter((play) => bombTier(play) === 0)
  const bombs = options.filter((play) => bombTier(play) > 0)
  const partnerWinning = deal.trick.winner === partnerSeat(seat)
  const opponentShort = [0, 1, 2, 3].some((other) => {
    return other % 2 !== seat % 2 && deal.hands[other].length > 0 && deal.hands[other].length <= 4
  })
  if (difficulty === 'easy') {
    if (deal.trick.top.kind !== 'single') return { type: 'pass' }
    const low = soft.filter((play) => play.kind === 'single' && play.key <= 9)
    if (!low.length) return { type: 'pass' }
    return playOf(minBy(low, (play) => play.key))
  }
  if (difficulty === 'normal') {
    if (partnerWinning) return { type: 'pass' }
    if (soft.length) return playOf(minBy(soft, (play) => play.key))
    if (bombs.length && deal.hands[seat].length <= 10) return playOf(minBy(bombs, (play) => bombTier(play) * 100 + play.key))
    return { type: 'pass' }
  }
  if (partnerWinning && !opponentShort) return { type: 'pass' }
  if (opponentShort && bombs.length) return playOf(minBy(bombs, (play) => bombTier(play) * 100 + play.key))
  const natural = soft.filter((play) => play.cards.every((card) => !isWild(card, deal.level)))
  if (natural.length) return playOf(minBy(natural, (play) => play.key))
  if (soft.length) return playOf(minBy(soft, (play) => play.key))
  const opponentThin = [0, 1, 2, 3].some((other) => {
    return other % 2 !== seat % 2 && deal.hands[other].length > 0 && deal.hands[other].length <= 8
  })
  if (bombs.length && opponentThin) return playOf(minBy(bombs, (play) => bombTier(play) * 100 + play.key))
  return { type: 'pass' }
}

export function chooseAction(match, difficulty = match.difficulty) {
  const deal = match.current
  if (deal.phase === 'tribute') {
    const choices = legalTribute(deal.hands[deal.turn], deal.level)
    const card = choices.slice().sort((a, b) => a.id.localeCompare(b.id))[0]
    return { type: 'tribute', cardId: card.id }
  }
  if (deal.phase === 'return') {
    return { type: 'return', cardId: pickReturn(deal.hands[deal.turn], deal.level, difficulty).id }
  }
  const hand = deal.hands[deal.turn]
  const options = optionsFor(hand, deal.level, deal.trick.top)
  const finishing = options.filter((play) => play.cards.length === hand.length)
  if (finishing.length) {
    const soft = finishing.filter((play) => bombTier(play) === 0)
    return playOf((soft.length ? soft : finishing)[0])
  }
  if (!deal.trick.top) return lead(options, difficulty)
  return follow(match, options, difficulty)
}
