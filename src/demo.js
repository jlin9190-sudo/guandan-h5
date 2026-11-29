import { makeCard } from './cards.js'
import { classifyAll } from './hands.js'
import { beginDeal, createPosition, dispatch, newMatch } from './deal.js'
import { finishedSample, readyToReturn } from './sample.js'

function c(deck, suit, rank) {
  return makeCard(deck, suit, rank)
}

function single(card, level) {
  return classifyAll([card], level)[0]
}

export function upgradeSample() {
  let match = newMatch({ mode: 'ai', humanSeat: 0 })
  match = beginDeal(match, {
    partial: true,
    hands: [[c(0, 'S', '3')], [c(0, 'S', 'K')], [c(0, 'S', '4')], [c(0, 'S', '5')]],
  })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  match = dispatch(match, { type: 'pass' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  return match
}

export function passSample() {
  let match = newMatch({ mode: 'ai', humanSeat: 0, levels: ['A', '2'] })
  match = beginDeal(match, {
    partial: true,
    hands: [[c(0, 'S', '3')], [c(0, 'S', '4')], [c(0, 'S', '5')], [c(0, 'S', '7')]],
  })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  return match
}

export function staySample() {
  let match = newMatch({ mode: 'ai', humanSeat: 0, levels: ['A', '2'] })
  match = beginDeal(match, {
    partial: true,
    noTribute: true,
    hands: [[c(0, 'S', '3')], [c(0, 'S', '4')], [c(0, 'S', '5')], [c(0, 'S', '6')]],
  })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  match = dispatch(match, { type: 'pass' })
  match = dispatch(match, { type: 'play', cardIds: ['0-S-6'], kind: 'single' })
  return match
}

export function tributeSample() {
  let match = newMatch({ mode: 'ai', humanSeat: 2 })
  match.lastFinish = [0, 1, 3, 2]
  return beginDeal(match, {
    partial: true,
    hands: [
      [c(0, 'S', '3'), c(0, 'S', '9')],
      [c(0, 'S', '4')],
      [c(0, 'J', 'BJ'), c(0, 'S', '5'), c(0, 'H', '3'), c(0, 'D', '6'), c(0, 'C', '8'), c(0, 'S', '10')],
      [c(0, 'S', '7')],
    ],
  })
}

export function normalSample() {
  const level = '2'
  const lead = c(0, 'S', '4')
  return createPosition({
    mode: 'ai',
    humanSeat: 0,
    turn: 0,
    winner: 1,
    level,
    top: single(lead, level),
    events: [{ seat: 1, action: '出牌', type: '单张', cards: [lead], level }],
    hands: [
      [c(0, 'S', '3'), c(0, 'H', '5'), c(0, 'S', '5'), c(0, 'D', '9'), c(0, 'C', 'J'), c(0, 'S', 'K'), c(1, 'S', '6'), c(1, 'D', '8')],
      [c(1, 'S', '3'), c(1, 'H', '9')],
      [c(0, 'S', '7'), c(0, 'D', '7'), c(0, 'C', '10')],
      [c(0, 'H', '4'), c(0, 'C', '4'), c(1, 'C', '6')],
    ],
  })
}

export function bombSample() {
  const level = '2'
  const low = c(0, 'S', '3')
  const bomb = [c(0, 'S', '8'), c(0, 'H', '8'), c(0, 'D', '8'), c(0, 'C', '8')]
  return createPosition({
    mode: 'ai',
    humanSeat: 0,
    turn: 0,
    winner: 1,
    level,
    top: classifyAll(bomb, level)[0],
    events: [
      { seat: 3, action: '出牌', type: '单张', cards: [low], level },
      { seat: 1, action: '出牌', type: '4炸', cards: bomb, level },
    ],
    hands: [
      [c(0, 'S', '5'), c(0, 'H', '5'), c(0, 'D', '9'), c(0, 'C', 'J'), c(0, 'S', 'Q'), c(0, 'S', 'A'), c(1, 'S', '4'), c(1, 'D', '6')],
      [c(1, 'S', '9'), c(1, 'H', '9')],
      [c(0, 'S', '7'), c(0, 'D', '7'), c(0, 'C', '10')],
      [c(0, 'H', '4'), c(1, 'C', '6'), c(1, 'H', '6')],
    ],
  })
}

export function handSample() {
  return beginDeal(newMatch({ mode: 'ai', humanSeat: 0, difficulty: 'normal', seed: 4 }))
}

export function orbitSample() {
  const level = '2'
  const southPlay = [c(0, 'S', '6'), c(0, 'H', '6')]
  const eastPlay = [c(0, 'D', 'J'), c(0, 'C', 'J')]
  return createPosition({
    mode: 'ai',
    humanSeat: 0,
    turn: 3,
    winner: 1,
    passes: 1,
    level,
    top: classifyAll(eastPlay, level)[0],
    events: [
      { seat: 0, action: '出牌', type: '对子', cards: southPlay, level },
      { seat: 1, action: '出牌', type: '对子', cards: eastPlay, level },
      { seat: 2, action: '不要', type: '', cards: [], level },
    ],
    hands: [
      [c(0, 'S', '4'), c(0, 'H', '7'), c(0, 'S', '9'), c(0, 'D', '9'), c(0, 'C', 'Q'), c(0, 'H', 'Q'), c(0, 'S', 'A'), c(0, 'H', '2')],
      [c(1, 'S', '3'), c(1, 'H', '8'), c(1, 'D', '10'), c(1, 'C', 'K')],
      [c(0, 'D', '5'), c(0, 'C', '7'), c(1, 'S', '8'), c(1, 'H', '10'), c(1, 'D', 'Q')],
      [c(0, 'C', '4'), c(1, 'D', '5'), c(1, 'C', '9'), c(0, 'S', 'K'), c(1, 'H', 'K')],
    ],
  })
}

export function orbitDoneSample() {
  const level = '2'
  const prevWest = c(1, 'C', '3')
  const prevSouth = c(1, 'S', '5')
  const southPlay = [c(0, 'S', '7'), c(0, 'H', '7')]
  const eastPlay = [c(0, 'D', 'Q'), c(0, 'C', 'Q')]
  return createPosition({
    mode: 'ai',
    humanSeat: 0,
    turn: 0,
    winner: 1,
    passes: 2,
    level,
    top: classifyAll(eastPlay, level)[0],
    events: [
      { seat: 3, action: '出牌', type: '单张', cards: [prevWest], level },
      { seat: 0, action: '出牌', type: '单张', cards: [prevSouth], level },
      { seat: 1, action: '不要', type: '', cards: [], level },
      { seat: 2, action: '不要', type: '', cards: [], level },
      { seat: 3, action: '不要', type: '', cards: [], level },
      { seat: 0, action: '出牌', type: '对子', cards: southPlay, level },
      { seat: 1, action: '出牌', type: '对子', cards: eastPlay, level },
      { seat: 2, action: '不要', type: '', cards: [], level },
      { seat: 3, action: '不要', type: '', cards: [], level },
    ],
    hands: [
      [c(0, 'S', '4'), c(0, 'D', '6'), c(0, 'C', '9'), c(0, 'S', 'K'), c(0, 'H', 'K'), c(0, 'D', 'A'), c(1, 'S', 'A'), c(0, 'H', '2')],
      [c(1, 'S', '4'), c(1, 'H', '8'), c(1, 'D', '10')],
      [c(0, 'D', '5'), c(0, 'C', '8'), c(1, 'H', '9'), c(1, 'C', 'J')],
      [c(0, 'C', '4'), c(1, 'D', '6'), c(1, 'S', '9'), c(1, 'H', '10')],
    ],
  })
}

export function loadDemo(name) {
  if (name === 'hand') return { match: handSample() }
  if (name === 'normal') return { match: normalSample() }
  if (name === 'bomb') return { match: bombSample() }
  if (name === 'orbit') return { match: orbitSample(), pauseAi: true }
  if (name === 'orbit-done') return { match: orbitDoneSample() }
  if (name === 'tribute') return { match: tributeSample() }
  if (name === 'return') return { match: readyToReturn() }
  if (name === 'upgrade') return { match: upgradeSample() }
  if (name === 'pass') return { match: passSample() }
  if (name === 'stay') return { match: staySample() }
  if (name === 'export') return { match: finishedSample(), showExport: true }
  return null
}
