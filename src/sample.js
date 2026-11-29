import { makeCard, makeDeck } from './cards.js'
import { chooseAction } from './ai.js'
import { beginDeal, dispatch, newMatch } from './deal.js'

function pull(deck, pred) {
  const index = deck.findIndex(pred)
  if (index < 0) throw new Error('缺牌')
  return deck.splice(index, 1)[0]
}

export function readyToReturn() {
  const deck = makeDeck()
  const hands = [[], [], [], []]
  const low = (card) => ['3', '4', '5', '6', '7', '8', '9'].includes(card.rank)
  hands[1].push(pull(deck, (card) => card.id === '1-J-BJ'))
  hands[3].push(pull(deck, (card) => card.id === '0-J-SJ'))
  hands[0].push(pull(deck, (card) => card.id === '0-C-10'))
  hands[0].push(pull(deck, (card) => card.id === '0-S-J'))
  hands[0].push(pull(deck, (card) => card.id === '0-H-2'))
  hands[2].push(pull(deck, (card) => card.id === '0-D-4'))
  while (hands[1].length < 27) hands[1].push(pull(deck, low))
  while (hands[3].length < 27) hands[3].push(pull(deck, low))
  while (deck.length) {
    const seat = hands[0].length <= hands[2].length ? 0 : 2
    hands[seat].push(deck.pop())
  }
  let match = newMatch({ mode: 'hotseat', humanSeat: 0, seed: 1 })
  match.dealNo = 1
  match.lastFinish = [0, 2, 1, 3]
  match = beginDeal(match, { hands })
  if (match.current.phase !== 'tribute') throw new Error('第二局应该进贡')
  while (match.current.phase === 'tribute') {
    match = dispatch(match, chooseAction(match, 'normal'))
    if (match.error) throw new Error(match.error)
  }
  return match
}

export function finishPlanned(match) {
  let guard = 0
  while (match.current && !match.current.result) {
    if (++guard > 5000) {
      const deal = match.current
      throw new Error(`未打完 phase=${deal.phase} turn=${deal.turn} finish=${deal.finish.join(',')} sizes=${deal.hands.map((hand) => hand.length).join(',')}`)
    }
    const deal = match.current
    const action = !deal.trick.top
      ? { type: 'play', cardIds: [deal.hands[deal.turn][0].id], kind: 'single' }
      : { type: 'pass' }
    match = dispatch(match, action)
    if (match.error) {
      const now = match.current
      throw new Error(`${match.error} phase=${now.phase} turn=${now.turn} top=${now.trick.top && now.trick.top.kind}`)
    }
  }
  return match
}

export function finishedSample() {
  let match = readyToReturn()
  match = dispatch(match, { type: 'return', cardId: '0-C-10' })
  if (match.error) throw new Error(match.error)
  match = dispatch(match, { type: 'return', cardId: '0-D-4' })
  if (match.error) throw new Error(match.error)
  return finishPlanned(match)
}
