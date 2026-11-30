import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { cardText, makeCard, makeDeck } from '../src/cards.js'
import { beats, classifyAll, resolvePlay } from '../src/hands.js'
import { beginDeal, createPosition, dispatch, legalReturn, newMatch } from '../src/deal.js'
import { chooseAction } from '../src/ai.js'
import { analysisHandoff, assembleExportText, exportDeal, formatDeal } from '../src/export.js'
import { finishedSample, readyToReturn } from '../src/sample.js'

function cards(list) {
  return list.map(([deck, suit, rank]) => makeCard(deck, suit, rank))
}

function only(list, level) {
  const found = classifyAll(cards(list), level)
  assert.equal(found.length, 1, found.map((play) => play.kind).join(','))
  return found[0]
}

function act(match, action) {
  const next = dispatch(match, action)
  assert.equal(next.error, '', next.error)
  return next
}

test('with no card of 10 or below, the return is the lowest other card', () => {
  const legal = legalReturn(cards([[0, 'S', 'J'], [0, 'S', 'Q'], [0, 'H', '2'], [0, 'J', 'BJ']]), '2')
  assert.deepEqual(legal.map((card) => card.id), ['0-S-J'])
})

test('default match starts at 2 and normal difficulty', () => {
  const match = newMatch()
  assert.deepEqual(match.levels, ['2', '2'])
  assert.equal(match.difficulty, 'normal')
  assert.equal(match.winner, null)
})

test('bomb ladder, wild heart, and ace straight ends', () => {
  const level = '2'
  const four = only([[0, 'S', '8'], [0, 'H', '8'], [0, 'D', '8'], [0, 'C', '8']], level)
  const five = only([[0, 'S', '7'], [1, 'S', '7'], [0, 'H', '7'], [0, 'D', '7'], [0, 'C', '7']], level)
  const six = only([[0, 'S', '6'], [1, 'S', '6'], [0, 'H', '6'], [1, 'H', '6'], [0, 'D', '6'], [0, 'C', '6']], level)
  const eight = classifyAll(makeDeck().filter((card) => card.rank === '9'), level)[0]
  const flush = only([[0, 'S', '10'], [0, 'S', 'J'], [0, 'S', 'Q'], [0, 'S', 'K'], [0, 'S', 'A']], level)
  const rocket = only([[0, 'J', 'SJ'], [1, 'J', 'SJ'], [0, 'J', 'BJ'], [1, 'J', 'BJ']], level)
  assert.equal(four.kind, 'bomb')
  assert.equal(flush.kind, 'straightFlush')
  assert.equal(rocket.kind, 'jokerBomb')
  assert.equal(eight.cards.length, 8)
  assert.equal(beats(five, four), true)
  assert.equal(beats(four, five), false)
  assert.equal(beats(flush, five), true)
  assert.equal(beats(five, flush), false)
  assert.equal(beats(six, flush), true)
  assert.equal(beats(flush, six), false)
  assert.equal(beats(rocket, eight), true)
  assert.equal(beats(eight, rocket), false)
  assert.equal(beats(four, four), false)

  const levelBomb = only([[0, 'S', '2'], [1, 'S', '2'], [0, 'D', '2'], [0, 'C', '2']], '2')
  const aceBomb = only([[0, 'S', 'A'], [1, 'S', 'A'], [0, 'D', 'A'], [0, 'C', 'A']], '2')
  assert.equal(beats(levelBomb, aceBomb), true)
  assert.equal(beats(only([[0, 'H', '2']], '2'), only([[0, 'S', 'A']], '2')), true)
  assert.equal(classifyAll(cards([[0, 'J', 'BJ'], [0, 'H', '2']]), '2').length, 0)
  assert.equal(classifyAll(cards([[0, 'J', 'SJ'], [1, 'J', 'SJ'], [0, 'J', 'BJ'], [0, 'H', '2']]), '2').length, 0)

  const lowStraight = only([[0, 'S', 'A'], [0, 'D', '2'], [0, 'S', '3'], [0, 'S', '4'], [0, 'S', '5']], 'K')
  const highStraight = only([[0, 'D', '10'], [0, 'S', 'J'], [0, 'S', 'Q'], [0, 'S', 'K'], [0, 'D', 'A']], 'K')
  assert.equal(lowStraight.kind, 'straight')
  assert.equal(beats(highStraight, lowStraight), true)
  assert.equal(classifyAll(cards([[0, 'S', 'K'], [0, 'S', 'A'], [0, 'S', '2'], [0, 'S', '3'], [0, 'S', '4']]), 'K').length, 0)
  const filled = only([[0, 'S', 'A'], [0, 'H', '2'], [0, 'S', '3'], [0, 'D', '4'], [0, 'S', '5']], '2')
  assert.equal(filled.kind, 'straight')
  assert.equal(beats(highStraight, filled), true)
  const wildFlush = only([[0, 'S', '10'], [0, 'S', 'J'], [0, 'S', 'Q'], [0, 'S', 'K'], [0, 'H', '2']], '2')
  assert.equal(wildFlush.kind, 'straightFlush')
  assert.equal(beats(wildFlush, five), true)
})

test('full house compares the triple, and tubes and plates use natural order', () => {
  const nine = only([[0, 'S', '9'], [1, 'S', '9'], [0, 'H', '9'], [0, 'S', '3'], [1, 'S', '3']], '5')
  const eight = only([[0, 'S', '8'], [1, 'S', '8'], [0, 'H', '8'], [0, 'S', 'A'], [1, 'S', 'A']], '5')
  assert.equal(nine.kind, 'fullhouse')
  assert.equal(beats(nine, eight), true)
  assert.equal(beats(eight, nine), false)
  const same = only([[0, 'D', '9'], [1, 'D', '9'], [0, 'C', '9'], [0, 'S', 'A'], [1, 'D', 'A']], '5')
  assert.equal(beats(nine, same), false)
  const levelFull = only([[0, 'S', '2'], [0, 'D', '2'], [0, 'C', '2'], [0, 'S', 'A'], [1, 'S', 'A']], '2')
  const aceFull = only([[0, 'H', 'A'], [1, 'H', 'A'], [0, 'D', 'A'], [0, 'S', '4'], [1, 'S', '4']], '2')
  assert.equal(beats(levelFull, aceFull), true)

  const lowTube = only([[0, 'S', 'A'], [1, 'S', 'A'], [0, 'S', '2'], [1, 'S', '2'], [0, 'S', '3'], [1, 'S', '3']], '5')
  const highTube = only([[0, 'D', '3'], [1, 'D', '3'], [0, 'D', '4'], [1, 'D', '4'], [0, 'D', '5'], [1, 'D', '5']], '5')
  assert.equal(lowTube.kind, 'tube')
  assert.equal(beats(highTube, lowTube), true)
  assert.equal(classifyAll(cards([
    [0, 'S', 'K'], [1, 'S', 'K'], [0, 'S', 'A'], [1, 'S', 'A'], [0, 'S', '2'], [1, 'S', '2'],
  ]), '5').some((play) => play.kind === 'tube' || play.kind === 'plate'), false)

  const plate = only([[0, 'S', 'K'], [1, 'S', 'K'], [0, 'H', 'K'], [0, 'S', 'A'], [1, 'S', 'A'], [0, 'H', 'A']], '5')
  assert.equal(plate.kind, 'plate')
  const pair = only([[0, 'S', '7'], [0, 'H', '2']], '2')
  assert.equal(pair.kind, 'pair')
  assert.equal(beats(pair, only([[0, 'S', '6'], [1, 'S', '6']], '2')), true)
})

test('a player who passed can play again, and the partner takes the lead', () => {
  let match = beginDeal(newMatch(), {
    partial: true,
    hands: [
      cards([[0, 'S', '3'], [0, 'S', '9']]),
      cards([[0, 'S', '4'], [0, 'S', '8']]),
      cards([[0, 'S', '5'], [0, 'D', '6']]),
      cards([[0, 'S', '7'], [0, 'H', '7']]),
    ],
  })
  match = act(match, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  match = act(match, { type: 'pass' })
  match = act(match, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  match = act(match, { type: 'pass' })
  match = act(match, { type: 'pass' })
  match = act(match, { type: 'play', cardIds: ['0-S-8'], kind: 'single' })
  assert.equal(match.current.trick.winner, 1)
  assert.equal(match.current.hands[1].some((card) => card.id === '0-S-4'), true)

  const blocked = dispatch(beginDeal(newMatch(), {
    partial: true,
    hands: [cards([[0, 'S', '3']]), cards([[0, 'S', '4']]), cards([[0, 'S', '5']]), cards([[0, 'S', '6']])],
  }), { type: 'pass' })
  assert.match(blocked.error, /不能不要/)

  let wind = beginDeal(newMatch(), {
    partial: true,
    hands: [cards([[0, 'S', '3']]), cards([[0, 'S', 'K']]), cards([[0, 'S', '4']]), cards([[0, 'S', '5']])],
  })
  wind = act(wind, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  wind = act(wind, { type: 'pass' })
  wind = act(wind, { type: 'pass' })
  wind = act(wind, { type: 'pass' })
  assert.equal(wind.current.turn, 2)
  assert.match(wind.current.note, /接风/)
})

test('tribute returns one card of 10 or less, and equal tributes go clockwise', () => {
  const pending = readyToReturn()
  assert.equal(pending.current.phase, 'return')
  assert.equal(pending.current.turn, 0)
  const size = pending.current.hands[0].length
  const jack = dispatch(pending, { type: 'return', cardId: '0-S-J' })
  assert.match(jack.error, /10/)
  assert.equal(jack.current.hands[0].length, size)
  const wild = dispatch(pending, { type: 'return', cardId: '0-H-2' })
  assert.match(wild.error, /逢人配/)
  assert.equal(wild.current.hands[0].some((card) => card.id === '0-H-2'), true)
  const accepted = act(pending, { type: 'return', cardId: '0-C-10' })
  assert.equal(accepted.current.hands[0].some((card) => card.id === '0-C-10'), false)
  assert.equal(accepted.current.hands[1].some((card) => card.id === '0-C-10'), true)
  assert.equal(accepted.current.events.filter((event) => event.action === '还贡').length, 1)
  assert.equal(accepted.current.events.find((event) => event.action === '还贡').cards.length, 1)

  let clockwise = newMatch()
  clockwise.dealNo = 1
  clockwise.lastFinish = [0, 2, 1, 3]
  const deck = makeDeck()
  const hands = [[], [], [], []]
  const take = (id) => {
    const index = deck.findIndex((card) => card.id === id)
    return deck.splice(index, 1)[0]
  }
  hands[1].push(take('0-D-A'))
  hands[3].push(take('0-S-A'))
  const low = (card) => ['3', '4', '5', '6', '7', '8', '9'].includes(card.rank)
  while (hands[1].length < 27) hands[1].push(deck.splice(deck.findIndex(low), 1)[0])
  while (hands[3].length < 27) hands[3].push(deck.splice(deck.findIndex(low), 1)[0])
  while (deck.length) {
    const seat = hands[0].length <= hands[2].length ? 0 : 2
    hands[seat].push(deck.pop())
  }
  clockwise = beginDeal(clockwise, { hands })
  while (clockwise.current.phase === 'tribute') {
    const turn = clockwise.current.turn
    const card = clockwise.current.hands[turn].find((item) => item.rank === 'A')
    clockwise = act(clockwise, { type: 'tribute', cardId: card.id })
  }
  assert.equal(clockwise.current.hands[0].some((card) => card.id === '0-S-A'), true)
  assert.equal(clockwise.current.hands[0].some((card) => card.id === '0-D-A'), false)
  assert.equal(clockwise.current.hands[2].some((card) => card.id === '0-D-A'), true)

  let resist = newMatch()
  resist.dealNo = 1
  resist.lastFinish = [0, 2, 1, 3]
  resist = beginDeal(resist, {
    partial: true,
    hands: [
      cards([[0, 'S', '3']]),
      [makeCard(0, 'J', 'BJ'), makeCard(0, 'S', '4')],
      cards([[0, 'S', '5']]),
      [makeCard(1, 'J', 'BJ'), makeCard(0, 'S', '6')],
    ],
  })
  assert.equal(resist.current.phase, 'play')
  assert.equal(resist.current.turn, 0)
  assert.match(resist.current.note, /头游先出/)
  assert.equal(resist.current.events[0].action, '抗贡')
  assert.equal(resist.current.hands[1].length, 2)
  assert.equal(resist.current.hands[3].length, 2)

  let forced = newMatch()
  forced.lastFinish = [0, 1, 3, 2]
  forced = beginDeal(forced, {
    partial: true,
    hands: [
      cards([[0, 'S', '3']]),
      cards([[0, 'S', '4']]),
      [makeCard(0, 'H', '2'), makeCard(0, 'S', 'A'), makeCard(0, 'S', '5')],
      cards([[0, 'S', '6']]),
    ],
  })
  assert.equal(forced.current.phase, 'tribute')
  assert.equal(forced.current.turn, 2)
  const refused = dispatch(forced, { type: 'tribute', cardId: '0-H-2' })
  assert.match(refused.error, /逢人配/)
  forced = act(forced, { type: 'tribute', cardId: '0-S-A' })
  assert.equal(forced.current.phase, 'return')
  assert.equal(cardText(forced.current.events[0].cards[0]), '黑桃A')
  forced = act(forced, { type: 'return', cardId: '0-S-3' })
  assert.equal(forced.current.phase, 'play')
  assert.equal(forced.current.turn, 2)
  assert.match(forced.current.note, /下游北家首出/)
  assert.doesNotMatch(forced.current.note, /头游先出/)
})

test('article 10 names who leads after tribute', () => {
  const single = beginDeal(Object.assign(newMatch(), { lastFinish: [0, 1, 3, 2] }), {
    partial: true,
    hands: [
      cards([[0, 'S', '3'], [0, 'S', '9']]),
      cards([[0, 'S', '4']]),
      [makeCard(0, 'S', 'A'), makeCard(0, 'S', '5')],
      cards([[0, 'S', '6']]),
    ],
  })
  assert.equal(single.current.tribute.kind, 'single')
  let afterSingle = act(single, { type: 'tribute', cardId: '0-S-A' })
  afterSingle = act(afterSingle, { type: 'return', cardId: '0-S-3' })
  assert.equal(afterSingle.current.turn, 2)

  const biggerFromLast = beginDeal(Object.assign(newMatch(), { lastFinish: [0, 2, 1, 3] }), {
    partial: true,
    hands: [
      cards([[0, 'S', '3'], [0, 'S', '5']]),
      [makeCard(0, 'J', 'SJ'), makeCard(0, 'S', '6')],
      cards([[0, 'S', '4'], [0, 'S', '7']]),
      [makeCard(0, 'J', 'BJ'), makeCard(0, 'S', '8')],
    ],
  })
  assert.equal(biggerFromLast.current.tribute.kind, 'double')
  let ledByLast = biggerFromLast
  while (ledByLast.current.phase === 'tribute') {
    const seat = ledByLast.current.turn
    const card = ledByLast.current.hands[seat].find((item) => item.rank === 'SJ' || item.rank === 'BJ')
    ledByLast = act(ledByLast, { type: 'tribute', cardId: card.id })
  }
  ledByLast = act(ledByLast, { type: 'return', cardId: '0-S-3' })
  ledByLast = act(ledByLast, { type: 'return', cardId: '0-S-4' })
  assert.equal(ledByLast.current.turn, 3)
  assert.doesNotMatch(ledByLast.current.note, /头游先出/)

  let ledByThird = readyToReturn()
  ledByThird = act(ledByThird, { type: 'return', cardId: '0-C-10' })
  ledByThird = act(ledByThird, { type: 'return', cardId: '0-D-4' })
  assert.equal(ledByThird.current.phase, 'play')
  assert.equal(ledByThird.current.turn, 1)
  assert.match(ledByThird.current.note, /东家首出/)
})

test('the first deal has no tribute, and last place upgrades by 1', () => {
  const first = beginDeal(newMatch({ seed: 2 }))
  assert.equal(first.dealNo, 1)
  assert.equal(first.current.phase, 'play')
  assert.equal(first.current.events.length, 0)
  assert.equal(first.current.tribute, null)

  let lastPlace = newMatch()
  lastPlace = beginDeal(lastPlace, {
    partial: true,
    hands: [
      cards([[0, 'S', '3']]),
      cards([[0, 'S', '4']]),
      cards([[0, 'S', '5']]),
      cards([[0, 'S', '6']]),
    ],
  })
  lastPlace = act(lastPlace, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  lastPlace = act(lastPlace, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  lastPlace = act(lastPlace, { type: 'pass' })
  lastPlace = act(lastPlace, { type: 'play', cardIds: ['0-S-6'], kind: 'single' })
  assert.deepEqual(lastPlace.current.result.finish, [0, 1, 3, 2])
  assert.equal(lastPlace.levels[0], '3')
  assert.match(lastPlace.current.result.text, /升级1级，2->3/)
})

test('a hand above 10 returns its smallest card, including a joker or wild', () => {
  const queen = legalReturn(cards([[0, 'S', 'Q'], [0, 'J', 'SJ'], [0, 'J', 'BJ']]), '2')
  assert.deepEqual(queen.map((card) => card.id), ['0-S-Q'])
  const joker = legalReturn([makeCard(0, 'J', 'SJ'), makeCard(0, 'J', 'BJ')], '2')
  assert.deepEqual(joker.map((card) => card.id), ['0-J-SJ'])
  const wild = legalReturn([makeCard(0, 'H', 'A'), makeCard(1, 'J', 'BJ')], 'A')
  assert.deepEqual(wild.map((card) => card.id), ['0-H-A'])
})

test('rank changes, passing A, and three failures stay at A', () => {
  const doubled = [
    cards([[0, 'S', '3']]),
    cards([[0, 'S', 'K']]),
    cards([[0, 'S', '4']]),
    cards([[0, 'S', '5']]),
  ]
  let fromTen = newMatch({ levels: ['10', '2'] })
  fromTen = beginDeal(fromTen, { partial: true, hands: doubled })
  fromTen = act(fromTen, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  fromTen = act(fromTen, { type: 'pass' })
  fromTen = act(fromTen, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  fromTen = act(fromTen, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  assert.deepEqual(fromTen.current.result.finish.slice(0, 2), [0, 2])
  assert.equal(fromTen.levels[0], 'K')
  assert.equal(fromTen.winner, null)
  assert.match(fromTen.current.result.text, /升级3级，10->K/)

  let reach = newMatch({ levels: ['J', '2'] })
  reach = beginDeal(reach, { partial: true, hands: doubled })
  reach = act(reach, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  reach = act(reach, { type: 'pass' })
  reach = act(reach, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  reach = act(reach, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  assert.equal(reach.levels[0], 'A')
  assert.equal(reach.winner, null)
  assert.equal(reach.current.result.passedA, false)

  const partnerThird = [
    cards([[0, 'S', '3']]),
    cards([[0, 'S', '4']]),
    cards([[0, 'S', '5']]),
    cards([[0, 'S', '7']]),
  ]
  let upTwo = newMatch()
  upTwo = beginDeal(upTwo, { partial: true, hands: partnerThird })
  upTwo = act(upTwo, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  upTwo = act(upTwo, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  upTwo = act(upTwo, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  assert.deepEqual(upTwo.current.result.finish, [0, 1, 2, 3])
  assert.equal(upTwo.levels[0], '4')
  assert.match(upTwo.current.result.text, /升级2级，2->4/)

  let passed = newMatch({ levels: ['A', '2'] })
  passed = beginDeal(passed, { partial: true, hands: partnerThird })
  passed = act(passed, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
  passed = act(passed, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
  passed = act(passed, { type: 'play', cardIds: ['0-S-5'], kind: 'single' })
  assert.equal(passed.current.result.passedA, true)
  assert.equal(passed.winner, 0)
  assert.equal(passed.levels[0], 'A')
  assert.match(passed.current.result.text, /过A，获得胜利/)

  let stayed = newMatch({ levels: ['A', '2'] })
  for (let attempt = 1; attempt <= 3; attempt++) {
    stayed = beginDeal(stayed, {
      partial: true,
      noTribute: true,
      hands: [
        cards([[0, 'S', '3']]),
        cards([[0, 'S', '4']]),
        cards([[0, 'S', '5']]),
        cards([[0, 'S', '6']]),
      ],
    })
    stayed = act(stayed, { type: 'play', cardIds: ['0-S-3'], kind: 'single' })
    stayed = act(stayed, { type: 'play', cardIds: ['0-S-4'], kind: 'single' })
    stayed = act(stayed, { type: 'pass' })
    stayed = act(stayed, { type: 'play', cardIds: ['0-S-6'], kind: 'single' })
    assert.equal(stayed.levels[0], 'A')
    assert.equal(stayed.winner, null)
    assert.equal(stayed.aFails[0], attempt)
    assert.match(stayed.current.result.text, /级数保持A/)
  }
})

test('three difficulties choose different cards', () => {
  const lead = createPosition({
    turn: 0,
    level: '2',
    hands: [
      cards([
        [0, 'S', '3'],
        [0, 'S', '5'], [0, 'H', '5'],
        [0, 'S', '9'], [0, 'D', '10'], [0, 'C', 'J'], [0, 'H', 'Q'], [0, 'S', 'K'],
        [0, 'S', '8'], [0, 'H', '8'], [0, 'D', '8'], [0, 'C', '8'],
        [1, 'S', '4'], [1, 'D', '6'], [1, 'C', '7'],
      ]),
      cards([[1, 'S', '3']]),
      cards([[1, 'H', '3']]),
      cards([[1, 'D', '3']]),
    ],
  })
  const easyLead = chooseAction(lead, 'easy')
  const normalLead = chooseAction(lead, 'normal')
  const hardLead = chooseAction(lead, 'hard')
  assert.deepEqual(easyLead.cardIds, ['0-S-3'])
  assert.deepEqual(normalLead.cardIds.slice().sort(), ['0-H-5', '0-S-5'])
  assert.equal(hardLead.kind, 'straight')
  assert.equal(hardLead.cardIds.length, 5)

  const kings = classifyAll(cards([[0, 'S', 'K'], [1, 'H', 'K']]), '2')[0]
  const follow = createPosition({
    turn: 0,
    winner: 1,
    top: kings,
    level: '2',
    hands: [
      cards([
        [0, 'S', 'A'], [1, 'S', 'A'],
        [0, 'S', '8'], [0, 'H', '8'], [0, 'D', '8'], [0, 'C', '8'],
        [1, 'H', '3'], [1, 'D', '4'], [1, 'C', '5'], [0, 'S', '6'], [0, 'H', '4'],
      ]),
      cards([[1, 'H', '9'], [1, 'D', '9'], [1, 'C', '9']]),
      cards([[0, 'S', '4'], [0, 'D', '5'], [0, 'C', '6']]),
      cards([[0, 'H', '5'], [0, 'D', '6'], [0, 'C', '7'], [1, 'S', '6'], [1, 'H', '6']]),
    ],
  })
  const easyFollow = chooseAction(follow, 'easy')
  const normalFollow = chooseAction(follow, 'normal')
  const hardFollow = chooseAction(follow, 'hard')
  assert.equal(easyFollow.type, 'pass')
  assert.deepEqual(normalFollow.cardIds.slice().sort(), ['0-S-A', '1-S-A'])
  assert.equal(hardFollow.kind, 'bomb')
  assert.equal(hardFollow.cardIds.length, 4)

  const givingBack = createPosition({
    phase: 'return',
    turn: 0,
    level: '2',
    returns: [{ from: 0, to: 1, card: null }],
    hands: [
      cards([
        [0, 'S', '3'], [1, 'S', '3'], [0, 'S', '4'], [0, 'C', '10'],
        [0, 'S', 'J'], [0, 'H', '2'], [0, 'S', 'Q'], [0, 'H', 'K'],
      ]),
      cards([[1, 'S', '4']]),
      cards([[1, 'D', '5']]),
      cards([[1, 'C', '6']]),
    ],
  })
  assert.equal(chooseAction(givingBack, 'easy').cardId, '0-C-10')
  assert.equal(chooseAction(givingBack, 'normal').cardId, '0-S-3')
  assert.equal(chooseAction(givingBack, 'hard').cardId, '0-S-4')
})

test('a finished deal exports tribute, plays, rank, and the level change', () => {
  const match = finishedSample()
  const text = exportDeal(match)
  const finish = match.current.result.finish
  assert.equal(finish[0], 1)
  assert.equal(finish[1], 3)
  assert.equal(match.levels[0], '2')
  assert.equal(match.levels[1], '5')
  assert.match(text, /掼蛋对局记录/)
  assert.match(text, /第2局/)
  assert.match(text, /本局级牌: 2/)
  assert.match(text, /逢人配: 红桃2/)
  assert.match(text, /东家 进贡 大王 级数2/)
  assert.match(text, /西家 进贡 小王 级数2/)
  assert.match(text, /南家 还贡 梅花10 级数2/)
  assert.match(text, /北家 还贡 方块4 级数2/)
  const returns = text.split('\n').filter((line) => line.includes(' 还贡 '))
  assert.equal(returns.length, 2)
  for (const line of returns) {
    const parts = line.replace(/^\d+\.\s*/, '').split(' ')
    assert.equal(parts[1], '还贡')
    assert.equal(parts.length, 4)
    assert.match(parts[3], /^级数2$/)
  }
  const plays = text.split('\n').filter((line) => line.includes(' 出牌 '))
  assert.ok(plays.length >= 27)
  assert.match(plays[0], /东家 出牌 /)
  assert.match(text, /5\. 东家 出牌 /)
  const places = ['头游', '二游', '三游', '末游']
  const names = ['南家', '东家', '北家', '西家']
  const rankLine = `名次: ${finish.map((seat, index) => `${names[seat]}${places[index]}`).join(' ')}`
  assert.ok(text.includes(rankLine))
  assert.match(text, /过级结果: 东西方升级3级，2->5/)
  assert.match(text, /结束后东西方: 5/)
})

test('export text is the analysis handoff plus the complete original record', () => {
  const match = finishedSample()
  const deal = match.current
  const body = formatDeal(deal, match)
  const handoff = analysisHandoff(match)
  const text = exportDeal(match)
  assert.equal(match.mode, 'hotseat')
  assert.equal(assembleExportText(body, match), text)
  assert.equal(text, `${handoff}\n\n${body}`)
  assert.equal(text.startsWith(handoff), true)
  assert.equal(text.endsWith(body), true)
  assert.match(body, /^掼蛋对局记录\n/)
  assert.equal(body.includes('规则基准'), false)
  assert.equal(text.includes('本局你是南家'), false)
  assert.equal(text.includes('本局你是'), false)
  assert.match(handoff, /这是一局掼蛋对局记录/)
  assert.equal(handoff.includes('体总 2022《竞技掼蛋竞赛规则（试行）》'), true)
  assert.match(handoff, /本局是热座位模式，没有单一的「你」，请勿假定某一座位是你。/)
  assert.match(handoff, /请只根据这份记录分析本局：各家决策、可能的失误与替代打法、牌局进程，以及进贡 \/ 还贡/)
  assert.match(handoff, /不要编造、假设或断言记录中没有的事件/)
  assert.equal(handoff.endsWith('以下是完整对局记录。'), true)
  assert.equal(handoff.includes('掼'), true)
  assert.equal('掼'.codePointAt(0), 0x63bc)
  const forbidden = [0x63f3, 0x6363, 0x8d50, 0x63f2, 0x63b4, 0x63c0, 0x63f6, 0x63c6]
  for (const cp of forbidden) {
    assert.equal([...handoff].some((ch) => ch.codePointAt(0) === cp), false)
    assert.equal([...text].some((ch) => ch.codePointAt(0) === cp), false)
  }
  assert.equal(assembleExportText(body, match), text)
  const main = readFileSync('src/main.js', 'utf8')
  assert.match(main, /复制到剪贴板/)
  assert.match(main, /data-act="copy-export"/)
  assert.match(main, /data-act="download-export"/)

  const south = { ...match, mode: 'ai', humanSeat: 0 }
  const southText = exportDeal(south)
  const southHandoff = analysisHandoff(south)
  const southBody = formatDeal(south.current, south)
  assert.equal(southText, `${southHandoff}\n\n${southBody}`)
  assert.match(southHandoff, /本局你是南家。/)
  assert.match(southHandoff, /请只根据这份记录分析本局。请只针对你的决策给出关键判断、可能的失误与替代打法；其他三家只作上下文，不要把优化建议对准他们。进贡 \/ 还贡与牌局进程仍按完整记录分析，但建议对象是你。/)
  assert.equal(analysisHandoff(newMatch()), analysisHandoff(south))
  const north = { ...match, mode: 'ai', humanSeat: 2 }
  const northHandoff = analysisHandoff(north)
  assert.match(northHandoff, /本局你是北家。/)
  assert.equal(northHandoff.includes('本局你是南家'), false)
  assert.match(northHandoff, /请只针对你的决策/)
  assert.equal(exportDeal(north).startsWith(`${northHandoff}\n\n`), true)
  for (const cp of forbidden) {
    assert.equal([...southHandoff].some((ch) => ch.codePointAt(0) === cp), false)
    assert.equal([...northHandoff].some((ch) => ch.codePointAt(0) === cp), false)
  }
})

function functionSource(source, name) {
  const start = source.indexOf(`function ${name}(`)
  assert.ok(start >= 0, name)
  const brace = source.indexOf('{', start)
  let depth = 0
  for (let i = brace; i < source.length; i++) {
    if (source[i] === '{') depth += 1
    else if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(start, i + 1)
    }
  }
  throw new Error(`unclosed ${name}`)
}

test('copy and download emit the same exportDeal document', () => {
  const main = readFileSync('src/main.js', 'utf8')
  const open = functionSource(main, 'openExport')
  const copy = functionSource(main, 'copyExport')
  const download = functionSource(main, 'downloadExport')
  assert.match(open, /exportText = exportDeal\(state\)/)
  assert.equal(copy.includes('exportDeal'), false)
  assert.match(copy, /const text = exportText/)
  assert.match(copy, /writer\(text\)/)
  assert.match(copy, /copyWithExecCommand\(text\)/)
  assert.match(download, /if \(!exportText\) exportText = exportDeal\(state\)/)
  assert.equal(download.match(/exportDeal\(/g).length, 1)
  assert.match(download, /new Blob\(\[exportText\]/)
  for (const body of [open, copy, download]) {
    assert.equal(body.includes('formatDeal'), false)
    assert.equal(body.includes('assembleExportText'), false)
    assert.equal(body.includes('analysisHandoff'), false)
  }

  const hotseat = finishedSample()
  const vsSouth = { ...hotseat, mode: 'ai', humanSeat: 0 }
  const vsNorth = { ...hotseat, mode: 'ai', humanSeat: 2 }
  for (const match of [hotseat, vsSouth, vsNorth]) {
    const body = formatDeal(match.current, match)
    assert.equal(exportDeal(match), assembleExportText(body, match))
  }
})

test('visible copy says 掼蛋', () => {
  const files = []
  const consider = (path) => {
    if (statSync(path).isDirectory()) {
      for (const name of readdirSync(path)) consider(join(path, name))
      return
    }
    if (/\.(js|mjs|md|html|css|yml|txt)$/.test(path)) files.push(path)
  }
  for (const path of ['src', 'docs', 'index.html', 'README.md']) consider(path)
  const bad = files.filter((path) => {
    const text = readFileSync(path, 'utf8')
    return text.includes('揲蛋') || text.includes('捣蛋') || text.includes('掴蛋')
  })
  assert.deepEqual(bad, [])
  assert.match(readFileSync('index.html', 'utf8'), /掼蛋/)
  assert.match(readFileSync('src/cards.js', 'utf8'), /easy: '简单', normal: '普通', hard: '困难'/)
  assert.match(readFileSync('src/main.js', 'utf8'), /difficulty: 'normal'/)
})

test('ambiguous wild cards can be led as a plate or followed as a tube', () => {
  const selected = cards([
    [0, 'S', '7'], [1, 'S', '7'], [0, 'S', '8'], [1, 'S', '8'], [0, 'H', '2'], [1, 'H', '2'],
  ])
  const kinds = classifyAll(selected, '2').map((play) => play.kind).sort()
  assert.deepEqual(kinds, ['plate', 'tube'])
  const lead = resolvePlay(selected, '2', null)
  assert.equal(lead.hand.kind, 'plate')
  const target = only([[0, 'D', '3'], [1, 'D', '3'], [0, 'D', '4'], [1, 'D', '4'], [0, 'D', '5'], [1, 'D', '5']], '2')
  const follow = resolvePlay(selected, '2', target)
  assert.equal(follow.hand.kind, 'tube')
  assert.equal(beats(follow.hand, target), true)
})
