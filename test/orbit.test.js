import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCard } from '../src/cards.js'
import { createPosition } from '../src/deal.js'
import { computeLastOrbit } from '../src/orbit.js'

function ev(seat, action, mark) {
  return { seat, action, type: action === '不要' ? '' : '单张', cards: [], level: '2', mark }
}

function position(spec) {
  return createPosition({
    hands: [
      [makeCard(0, 'S', '3')],
      [makeCard(0, 'H', '4')],
      [makeCard(0, 'D', '5')],
      [makeCard(0, 'C', '6')],
    ],
    level: '2',
    phase: 'play',
    ...spec,
  })
}

function marks(orbit) {
  return orbit.events.map((event) => event.mark)
}

test('vs-AI south mid-orbit starts at the latest local action and excludes the previous orbit', () => {
  const events = [
    ev(3, '出牌', 'old-west'),
    ev(0, '出牌', 'old-south'),
    ev(1, '不要', 'old-east-pass'),
    ev(2, '不要', 'old-north-pass'),
    ev(3, '不要', 'old-west-pass'),
    ev(0, '出牌', 'south'),
    ev(1, '出牌', 'east'),
    ev(2, '不要', 'north-pass'),
  ]
  const orbit = computeLastOrbit(position({ mode: 'ai', humanSeat: 0, turn: 3, events }))
  assert.equal(orbit.localSeat, 0)
  assert.equal(orbit.complete, false)
  assert.deepEqual(marks(orbit), ['south', 'east', 'north-pass'])
  assert.equal(orbit.events[0].seat, 0)
  assert.equal(orbit.events[0].action, '出牌')
  assert.equal(orbit.events.some((event) => event.mark.startsWith('old-')), false)

  const afterPass = computeLastOrbit(position({
    mode: 'ai',
    humanSeat: 0,
    turn: 2,
    events: [
      ev(1, '出牌', 'old-east'),
      ev(0, '不要', 'south-pass'),
      ev(1, '出牌', 'east'),
    ],
  }))
  assert.equal(afterPass.complete, false)
  assert.deepEqual(marks(afterPass), ['south-pass', 'east'])
  assert.equal(afterPass.events[0].action, '不要')
})

test('vs-AI south full orbit is the local action plus the other three seats', () => {
  const events = [
    ev(3, '出牌', 'old-west'),
    ev(0, '出牌', 'old-south'),
    ev(1, '不要', 'old-east-pass'),
    ev(2, '不要', 'old-north-pass'),
    ev(3, '不要', 'old-west-pass'),
    ev(0, '出牌', 'south'),
    ev(1, '出牌', 'east'),
    ev(2, '不要', 'north-pass'),
    ev(3, '不要', 'west-pass'),
  ]
  const orbit = computeLastOrbit(position({ mode: 'ai', humanSeat: 0, turn: 0, events }))
  assert.equal(orbit.localSeat, 0)
  assert.equal(orbit.complete, true)
  assert.deepEqual(marks(orbit), ['south', 'east', 'north-pass', 'west-pass'])
  assert.deepEqual(orbit.events.map((event) => event.seat), [0, 1, 2, 3])
  assert.equal(orbit.events.filter((event) => event.action === '不要').length, 2)
})

test('vs-AI north slices from the actual human seat', () => {
  const events = [
    ev(1, '出牌', 'old-east'),
    ev(2, '出牌', 'old-north'),
    ev(3, '不要', 'old-west-pass'),
    ev(0, '不要', 'old-south-pass'),
    ev(1, '不要', 'old-east-pass'),
    ev(2, '出牌', 'north'),
    ev(3, '出牌', 'west'),
    ev(0, '不要', 'south-pass'),
  ]
  const orbit = computeLastOrbit(position({ mode: 'ai', humanSeat: 2, turn: 1, events }))
  assert.equal(orbit.localSeat, 2)
  assert.equal(orbit.complete, false)
  assert.deepEqual(marks(orbit), ['north', 'west', 'south-pass'])
  assert.equal(orbit.events.some((event) => event.mark === 'old-north'), false)
  assert.equal(orbit.events[0].seat, 2)
})

test('no play or pass events leaves the orbit empty', () => {
  const ai = computeLastOrbit(position({
    mode: 'ai',
    humanSeat: 0,
    turn: 1,
    events: [{ seat: 1, action: '进贡', type: '', cards: [], level: '2', mark: 'tribute' }],
  }))
  assert.deepEqual(ai, { localSeat: 0, events: [], complete: false })

  const hotseat = computeLastOrbit(position({
    mode: 'hotseat',
    humanSeat: 0,
    turn: 2,
    events: [],
  }))
  assert.deepEqual(hotseat, { localSeat: 2, events: [], complete: false })
  assert.notEqual(hotseat.localSeat, 0)
})

test('hotseat slices from the current seat even when that action is from an earlier orbit', () => {
  const events = [
    ev(2, '出牌', 'old-north-lead'),
    ev(3, '出牌', 'old-west'),
    ev(0, '不要', 'old-south-pass'),
    ev(1, '不要', 'old-east-pass'),
    ev(2, '不要', 'old-north-pass'),
    ev(3, '出牌', 'new-west-lead'),
    ev(0, '出牌', 'new-south'),
    ev(1, '不要', 'new-east-pass'),
  ]
  const match = position({ mode: 'hotseat', humanSeat: 0, turn: 2, events })
  const orbit = computeLastOrbit(match)
  assert.equal(orbit.localSeat, match.current.turn)
  assert.notEqual(orbit.localSeat, match.humanSeat)
  assert.equal(orbit.complete, true)
  assert.deepEqual(marks(orbit), ['old-north-pass', 'new-west-lead', 'new-south', 'new-east-pass'])
  assert.equal(orbit.events[0].mark, 'old-north-pass')
})
