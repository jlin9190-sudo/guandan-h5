import {
  SEATS,
  SEAT_NAME,
  bumpLevel,
  facePoint,
  handText,
  isWild,
  makeDeck,
  partnerSeat,
  powerRank,
  teamName,
} from './cards.js'
import { resolvePlay } from './hands.js'

function clone(value) {
  return structuredClone(value)
}

function snapshot(hands) {
  return hands.map((hand) => hand.map((card) => ({ ...card })))
}

function sortHand(hand, level) {
  const suitOrder = 'SHDCJ'
  return hand.slice().sort((a, b) => {
    const byRank = powerRank(a.rank, level) - powerRank(b.rank, level)
    if (byRank) return byRank
    const bySuit = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit)
    if (bySuit) return bySuit
    return a.deck - b.deck
  })
}

function rngNext(match) {
  let x = match.rng >>> 0
  x ^= x << 13
  x >>>= 0
  x ^= x >>> 17
  x >>>= 0
  x ^= x << 5
  x >>>= 0
  match.rng = x
  return x / 4294967296
}

function shuffle(match, list) {
  const cards = list.slice()
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rngNext(match) * (i + 1))
    const swap = cards[i]
    cards[i] = cards[j]
    cards[j] = swap
  }
  return cards
}

function validate(hands, partial) {
  const known = new Set(makeDeck().map((card) => card.id))
  const seen = new Set()
  if (!Array.isArray(hands) || hands.length !== 4) throw new Error('需要四家手牌')
  for (const hand of hands) {
    for (const card of hand) {
      if (!card || !known.has(card.id)) throw new Error(`未知牌 ${card && card.id}`)
      if (seen.has(card.id)) throw new Error(`重复牌 ${card.id}`)
      seen.add(card.id)
    }
  }
  if (!partial) {
    if (seen.size !== 108) throw new Error('一副完整牌是108张')
    if (hands.some((hand) => hand.length !== 27)) throw new Error('每人27张')
  }
}

export function newMatch(options = {}) {
  const humanSeat = [0, 1, 2, 3].includes(options.humanSeat) ? options.humanSeat : 0
  const difficulty = ['easy', 'normal', 'hard'].includes(options.difficulty) ? options.difficulty : 'normal'
  return {
    mode: options.mode === 'hotseat' ? 'hotseat' : 'ai',
    difficulty,
    humanSeat,
    levels: options.levels ? options.levels.slice() : ['2', '2'],
    aFails: options.aFails ? options.aFails.slice() : [0, 0],
    dealNo: 0,
    winner: null,
    lastFinish: null,
    archive: null,
    current: null,
    error: '',
    rng: options.seed ?? 1,
    firstLeader: [0, 1, 2, 3].includes(options.firstLeader) ? options.firstLeader : humanSeat,
  }
}

function blankTrick() {
  return { top: null, winner: null, passes: 0 }
}

function logEvent(deal, seat, action, type, cards, seats) {
  deal.events.push({
    seat,
    seats: seats ? seats.slice() : undefined,
    action,
    type: type || '',
    cards: (cards || []).map((card) => ({ ...card })),
    level: deal.level,
  })
}

function countRank(hands, seats, rank) {
  let total = 0
  for (const seat of seats) total += hands[seat].filter((card) => card.rank === rank).length
  return total
}

function openTribute(deal, finish) {
  const head = finish[0]
  const second = finish[1]
  const partnerPlace = finish.indexOf(partnerSeat(head))
  const doubleDown = partnerPlace === 1
  const giverSeats = doubleDown ? [finish[2], finish[3]] : [finish[3]]
  const ordered = []
  for (let step = 1; step <= 4; step++) {
    const seat = (head + step) % 4
    if (giverSeats.includes(seat)) ordered.push(seat)
  }
  deal.tribute = { kind: doubleDown ? 'double' : 'single', head, second, doubleDown, givers: [] }
  if (countRank(deal.hands, ordered, 'BJ') >= 2) {
    logEvent(deal, ordered[0], '抗贡', '双大王', [], ordered)
    deal.tribute.kind = 'resist'
    deal.phase = 'play'
    deal.turn = head
    deal.openingHands = snapshot(deal.hands)
    deal.note = '抗贡，头游先出'
    return
  }
  deal.tribute.givers = ordered.map((seat) => ({ seat, card: null, to: null }))
  deal.phase = 'tribute'
  deal.turn = ordered[0]
  deal.note = `${SEAT_NAME[ordered[0]]}进贡`
}

function fillDeal(match, spec) {
  match.dealNo += 1
  let hands
  if (spec.hands) hands = spec.hands.map((hand) => hand.map((card) => ({ ...card })))
  else {
    const deck = shuffle(match, makeDeck())
    hands = [[], [], [], []]
    deck.forEach((card, index) => hands[index % 4].push(card))
  }
  validate(hands, Boolean(spec.partial))
  const tributeFrom = match.lastFinish && !spec.noTribute ? match.lastFinish : null
  const upstream = tributeFrom ? tributeFrom[0] % 2 : match.firstLeader % 2
  const level = match.levels[upstream]
  hands = hands.map((hand) => sortHand(hand, level))
  const deal = {
    no: match.dealNo,
    level,
    upstream,
    hands,
    dealtHands: snapshot(hands),
    openingHands: null,
    phase: 'play',
    turn: tributeFrom ? tributeFrom[0] : match.firstLeader,
    trick: blankTrick(),
    finish: [],
    events: [],
    note: '',
    tribute: null,
    returns: [],
    result: null,
    levelsBefore: match.levels.slice(),
    levelsAfter: null,
  }
  if (tributeFrom) openTribute(deal, tributeFrom)
  else deal.openingHands = snapshot(deal.hands)
  match.current = deal
}

export function beginDeal(match, spec = {}) {
  const next = clone(match)
  next.error = ''
  fillDeal(next, spec)
  return next
}

export function legalTribute(hand, level) {
  const pool = hand.filter((card) => !isWild(card, level))
  const source = pool.length ? pool : hand
  let best = -1
  for (const card of source) best = Math.max(best, powerRank(card.rank, level))
  return source.filter((card) => powerRank(card.rank, level) === best)
}

export function canReturn(card, level) {
  if (isWild(card, level)) return false
  return facePoint(card) <= 10
}

export function legalReturn(hand, level) {
  const ok = hand.filter((card) => canReturn(card, level))
  if (ok.length) return ok
  const everyCardAboveTen = hand.length > 0 && hand.every((card) => facePoint(card) > 10)
  const pool = everyCardAboveTen
    ? hand
    : hand.filter((card) => !isWild(card, level) && card.rank !== 'SJ' && card.rank !== 'BJ')
  if (!pool.length) return []
  const lowest = Math.min(...pool.map((card) => powerRank(card.rank, level)))
  return pool.filter((card) => powerRank(card.rank, level) === lowest)
}

function fail(match, message) {
  match.error = message
  return false
}

function nextAlive(deal, from) {
  for (let step = 1; step <= 4; step++) {
    const seat = (from + step) % 4
    if (deal.hands[seat].length > 0) return seat
  }
  return null
}

function resultSentence(info) {
  const name = teamName(info.team)
  if (info.passedA) return `${name}过A，获得胜利`
  if (info.stayedAtA) return `${name}打A未过，伙伴末游，级数保持A，累计${info.fails}次`
  return `${name}升级${info.steps}级，${info.before}->${info.after}`
}

function settle(match) {
  const deal = match.current
  const finish = deal.finish.slice()
  for (const seat of SEATS) {
    if (!finish.includes(seat)) finish.push(seat)
  }
  deal.finish = finish
  const head = finish[0]
  const team = head % 2
  const partnerPlace = finish.indexOf(partnerSeat(head))
  const steps = partnerPlace === 1 ? 3 : partnerPlace === 2 ? 2 : 1
  const before = match.levels[team]
  let after = before
  let passedA = false
  let stayedAtA = false
  if (before === 'A') {
    if (partnerPlace !== 3) {
      passedA = true
      match.winner = team
    } else {
      stayedAtA = true
      match.aFails[team] += 1
    }
  } else {
    after = bumpLevel(before, steps)
    match.levels[team] = after
  }
  match.lastFinish = finish.slice()
  deal.result = {
    finish,
    team,
    steps,
    before,
    after,
    passedA,
    stayedAtA,
    fails: match.aFails[team],
    text: resultSentence({
      team,
      before,
      after,
      passedA,
      stayedAtA,
      steps,
      fails: match.aFails[team],
    }),
  }
  deal.phase = 'settled'
  deal.levelsAfter = match.levels.slice()
  deal.note = deal.result.text
  return true
}

function applyPlay(match, cardIds, preferKind) {
  const deal = match.current
  if (deal.phase !== 'play') return fail(match, '现在不是出牌')
  const seat = deal.turn
  const wanted = [...new Set(cardIds || [])]
  if (wanted.length !== (cardIds || []).length) return fail(match, '有重复的牌')
  const chosen = deal.hands[seat].filter((card) => wanted.includes(card.id))
  if (chosen.length !== wanted.length) return fail(match, '手牌里没有这些牌')
  const resolved = resolvePlay(chosen, deal.level, deal.trick.top, preferKind)
  if (!resolved.hand) return fail(match, resolved.error || '不是有效牌型')
  deal.hands[seat] = deal.hands[seat].filter((card) => !wanted.includes(card.id))
  logEvent(deal, seat, '出牌', handText(resolved.hand), chosen)
  if (deal.hands[seat].length === 0) deal.finish.push(seat)
  if (deal.finish.length >= 3) return settle(match)
  deal.trick = { top: resolved.hand, winner: seat, passes: 0 }
  deal.note = ''
  const upcoming = nextAlive(deal, seat)
  if (upcoming === null) return settle(match)
  deal.turn = upcoming
  return true
}

function applyPass(match) {
  const deal = match.current
  if (deal.phase !== 'play') return fail(match, '现在不能不要')
  if (!deal.trick.top) return fail(match, '轮到你先出，不能不要')
  const seat = deal.turn
  logEvent(deal, seat, '不要', '', [])
  deal.trick.passes += 1
  const alive = SEATS.filter((item) => deal.hands[item].length > 0)
  const winnerAlive = deal.hands[deal.trick.winner].length > 0
  const need = winnerAlive ? alive.length - 1 : alive.length
  if (deal.trick.passes >= need) {
    let leader = deal.trick.winner
    if (deal.hands[leader].length === 0) {
      const mate = partnerSeat(leader)
      if (deal.hands[mate].length > 0) {
        leader = mate
        deal.note = `${SEAT_NAME[mate]}接风`
      } else {
        leader = nextAlive(deal, leader)
        deal.note = ''
      }
    } else deal.note = ''
    deal.turn = leader
    deal.trick = blankTrick()
    return true
  }
  deal.turn = nextAlive(deal, seat)
  return true
}

function assignGifts(deal) {
  const head = deal.tribute.head
  const gifts = deal.tribute.givers.map((giver) => ({ ...giver, card: { ...giver.card } }))
  gifts.sort((a, b) => {
    const byPower = powerRank(b.card.rank, deal.level) - powerRank(a.card.rank, deal.level)
    if (byPower) return byPower
    return ((head - a.seat + 4) % 4) - ((head - b.seat + 4) % 4)
  })
  const receivers = deal.tribute.doubleDown ? [head, deal.tribute.second] : [head]
  deal.returns = []
  gifts.forEach((gift, index) => {
    const to = receivers[index]
    deal.hands[to].push(gift.card)
    deal.tribute.givers.find((giver) => giver.seat === gift.seat).to = to
    deal.returns.push({ from: to, to: gift.seat, card: null })
  })
  deal.hands = deal.hands.map((hand) => sortHand(hand, deal.level))
  deal.returns.sort((a, b) => Number(b.from === head) - Number(a.from === head))
  deal.phase = 'return'
  deal.turn = deal.returns[0].from
  deal.note = `${SEAT_NAME[deal.turn]}还贡`
}

function applyTribute(match, cardId) {
  const deal = match.current
  if (deal.phase !== 'tribute') return fail(match, '现在不是进贡')
  const giver = deal.tribute.givers.find((item) => !item.card)
  if (!giver || giver.seat !== deal.turn) return fail(match, '还没轮到这家进贡')
  const choices = legalTribute(deal.hands[giver.seat], deal.level)
  const card = deal.hands[giver.seat].find((item) => item.id === cardId)
  if (!card || !choices.some((item) => item.id === card.id)) {
    return fail(match, '必须进贡最大的牌，逢人配除外')
  }
  deal.hands[giver.seat] = deal.hands[giver.seat].filter((item) => item.id !== card.id)
  giver.card = { ...card }
  logEvent(deal, giver.seat, '进贡', '进贡', [card])
  const upcoming = deal.tribute.givers.find((item) => !item.card)
  if (upcoming) {
    deal.turn = upcoming.seat
    deal.note = `${SEAT_NAME[upcoming.seat]}进贡`
    return true
  }
  assignGifts(deal)
  return true
}

function applyReturn(match, cardId) {
  const deal = match.current
  if (deal.phase !== 'return') return fail(match, '现在不是还贡')
  const job = deal.returns.find((item) => !item.card)
  if (!job || job.from !== deal.turn) return fail(match, '还没轮到这家还贡')
  const card = deal.hands[job.from].find((item) => item.id === cardId)
  if (!card) return fail(match, '手牌里没有这张牌')
  const legal = legalReturn(deal.hands[job.from], deal.level)
  if (!legal.some((item) => item.id === card.id)) {
    const everyCardAboveTen = deal.hands[job.from].every((item) => facePoint(item) > 10)
    return fail(match, everyCardAboveTen
      ? '全手大于10，还最小的一张'
      : '还贡必须是一张10及以下的牌，不能是逢人配')
  }
  deal.hands[job.from] = deal.hands[job.from].filter((item) => item.id !== card.id)
  deal.hands[job.to].push({ ...card })
  job.card = { ...card }
  logEvent(deal, job.from, '还贡', '还贡', [card])
  const upcoming = deal.returns.find((item) => !item.card)
  if (upcoming) {
    deal.turn = upcoming.from
    deal.note = `${SEAT_NAME[upcoming.from]}还贡`
    return true
  }
  deal.hands = deal.hands.map((hand) => sortHand(hand, deal.level))
  deal.phase = 'play'
  const opener = deal.tribute.givers.find((giver) => giver.to === deal.tribute.head).seat
  deal.turn = opener
  deal.openingHands = snapshot(deal.hands)
  deal.trick = blankTrick()
  deal.note = deal.tribute.kind === 'single'
    ? `下游${SEAT_NAME[opener]}首出`
    : `${SEAT_NAME[opener]}首出`
  return true
}

export function dispatch(match, action) {
  if (action.type === 'again') {
    return beginDeal(newMatch({
      mode: match.mode,
      difficulty: match.difficulty,
      humanSeat: match.humanSeat,
      seed: (match.rng + 1) >>> 0,
      firstLeader: match.firstLeader,
    }))
  }
  if (action.type === 'next') {
    const next = clone(match)
    next.error = ''
    if (next.winner !== null) {
      next.error = '这副牌已经分出胜负'
      return next
    }
    if (!next.current || !next.current.result) {
      const failed = clone(match)
      failed.error = '本局还没结束'
      return failed
    }
    next.archive = next.current
    fillDeal(next, {})
    return next
  }
  const next = clone(match)
  next.error = ''
  const deal = next.current
  let ok = false
  if (!deal || deal.result) ok = fail(next, '本局已结束')
  else if (action.type === 'play') ok = applyPlay(next, action.cardIds, action.kind)
  else if (action.type === 'pass') ok = applyPass(next)
  else if (action.type === 'tribute') ok = applyTribute(next, action.cardId)
  else if (action.type === 'return') ok = applyReturn(next, action.cardId)
  else ok = fail(next, '未知操作')
  if (!ok) {
    const failed = clone(match)
    failed.error = next.error || '不能这样出'
    return failed
  }
  return next
}

export function createPosition(spec) {
  const match = newMatch({
    mode: spec.mode || 'ai',
    difficulty: spec.difficulty || 'normal',
    humanSeat: spec.humanSeat ?? 0,
    levels: spec.levels || ['2', '2'],
    seed: spec.seed ?? 1,
    firstLeader: spec.turn ?? 0,
  })
  const hands = spec.hands.map((hand) => hand.map((card) => ({ ...card })))
  validate(hands, true)
  const level = spec.level || '2'
  match.dealNo = spec.dealNo || 1
  match.current = {
    no: match.dealNo,
    level,
    upstream: spec.upstream ?? 0,
    hands: hands.map((hand) => sortHand(hand, level)),
    dealtHands: snapshot(hands),
    openingHands: snapshot(hands),
    phase: spec.phase || 'play',
    turn: spec.turn ?? 0,
    trick: { top: spec.top || null, winner: spec.winner ?? null, passes: spec.passes || 0 },
    finish: spec.finish ? spec.finish.slice() : [],
    events: spec.events ? structuredClone(spec.events) : [],
    note: spec.note || '',
    tribute: spec.tribute || null,
    returns: spec.returns ? spec.returns.map((item) => ({ ...item })) : [],
    result: null,
    levelsBefore: match.levels.slice(),
    levelsAfter: null,
  }
  return match
}
