export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
export const SUITS = ['S', 'H', 'D', 'C']
export const SEATS = [0, 1, 2, 3]
export const SEAT_NAME = ['南家', '东家', '北家', '西家']
export const PLACE_NAME = ['头游', '二游', '三游', '末游']
export const DIFFICULTY_NAME = { easy: '简单', normal: '普通', hard: '困难' }

export const KIND_NAME = {
  single: '单张',
  pair: '对子',
  triple: '三张',
  fullhouse: '三带二',
  straight: '顺子',
  tube: '三连对',
  plate: '钢板',
  bomb: '炸弹',
  straightFlush: '同花顺',
  jokerBomb: '四王炸',
}

const SUIT_NAME = { S: '黑桃', H: '红桃', D: '方块', C: '梅花', J: '' }

export function windowsOf(length) {
  const out = [['A', ...RANKS.slice(0, length - 1)]]
  for (let i = 0; i + length <= RANKS.length; i++) out.push(RANKS.slice(i, i + length))
  return out
}

export const STRAIGHTS = windowsOf(5)
export const TUBES = windowsOf(3)
export const PLATES = windowsOf(2)

export function makeCard(deck, suit, rank) {
  if (rank === 'SJ' || rank === 'BJ') return { id: `${deck}-J-${rank}`, deck, suit: 'J', rank }
  return { id: `${deck}-${suit}-${rank}`, deck, suit, rank }
}

export function makeDeck() {
  const cards = []
  for (let deck = 0; deck < 2; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) cards.push(makeCard(deck, suit, rank))
    }
    cards.push(makeCard(deck, 'J', 'SJ'))
    cards.push(makeCard(deck, 'J', 'BJ'))
  }
  return cards
}

export function isJoker(card) {
  return card.rank === 'SJ' || card.rank === 'BJ'
}

export function isWild(card, level) {
  return card.suit === 'H' && card.rank === level
}

export function facePoint(card) {
  if (isJoker(card)) return 99
  return RANKS.indexOf(card.rank) + 2
}

export function powerRank(rank, level) {
  if (rank === 'BJ') return 17
  if (rank === 'SJ') return 16
  if (rank === level) return 15
  return RANKS.indexOf(rank) + 2
}

export function cardText(card) {
  if (card.rank === 'SJ') return '小王'
  if (card.rank === 'BJ') return '大王'
  return `${SUIT_NAME[card.suit]}${card.rank}`
}

export function handText(play) {
  if (!play) return ''
  if (play.kind === 'bomb') return `${play.cards.length}炸`
  return KIND_NAME[play.kind]
}

export function teamName(team) {
  return team === 0 ? '南北方' : '东西方'
}

export function partnerSeat(seat) {
  return (seat + 2) % 4
}

export function nextSeat(seat) {
  return (seat + 1) % 4
}

export function clockwiseDist(from, to) {
  return (from - to + 4) % 4
}

export function bumpLevel(level, steps) {
  const index = RANKS.indexOf(level)
  return RANKS[Math.min(RANKS.length - 1, index + steps)]
}

export function listCards(cards) {
  return cards.map(cardText).join(' ')
}
