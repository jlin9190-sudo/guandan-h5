import {
  DIFFICULTY_NAME,
  PLACE_NAME,
  SEAT_NAME,
  cardText,
  facePoint,
  isWild,
  listCards,
  partnerSeat,
} from './cards.js'
import { classifyAll } from './hands.js'
import { beginDeal, canReturn, dispatch, legalReturn, legalTribute, newMatch } from './deal.js'
import { chooseAction } from './ai.js'
import { exportDeal } from './export.js'
import { loadDemo } from './demo.js'

const app = document.querySelector('#app')
const demoName = new URLSearchParams(location.search).get('demo')
const rehearsal = Boolean(demoName)

let state = null
let lobby = { mode: 'ai', difficulty: 'normal', humanSeat: 0 }
let selected = new Set()
let preferKind = ''
let covered = false
let coverKey = ''
let showExport = false
let exportText = ''
let exportNotice = ''
let exportNoticeKind = ''
let hintText = ''
let hideResult = false
let aiSerial = 0
let lastTrickKey = ''
let lastHandCap = 0
let logTab = 'orbit'
let pauseAi = false

const SEAT_DIR = ['南', '东', '北', '西']

const SUIT_PATH = {
  S: '<path d="M12 2C9.5 6.2 4 10.1 4 14.3c0 2.6 2 4.5 4.4 4.5 1.3 0 2.3-.5 3-1.4-.1 1.6-.6 3-1.9 4.1h5c-1.3-1.1-1.8-2.5-1.9-4.1.7.9 1.7 1.4 3 1.4 2.4 0 4.4-1.9 4.4-4.5C20 10.1 14.5 6.2 12 2Z"/>',
  H: '<path d="M12 21.2C11.5 20.8 3.5 15 3.5 9.2 3.5 5.9 6 3.5 9 3.5c1.8 0 3.1.9 3 2.5-.1-1.6 1.2-2.5 3-2.5 3 0 5.5 2.4 5.5 5.7 0 5.8-8 11.6-8.5 12Z"/>',
  D: '<path d="M12 2.2 20.2 12 12 21.8 3.8 12 12 2.2Z"/>',
  C: '<path d="M12 2.6a4.1 4.1 0 0 0-3.4 6.4 4.2 4.2 0 1 0 .6 7.9c.9-.2 1.6-.7 2.1-1.4-.1 1.8-.6 3.3-2 4.5h5.4c-1.4-1.2-1.9-2.7-2-4.5.5.7 1.2 1.2 2.1 1.4a4.2 4.2 0 1 0 .6-7.9A4.1 4.1 0 0 0 12 2.6Z"/>',
}

function suitSvg(suit, cls = 'suit-svg') {
  const path = SUIT_PATH[suit]
  if (!path) return ''
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`
}

function jokerArtSvg(isBig) {
  if (isBig) {
    return `<svg class="joker-svg" viewBox="0 0 48 52" aria-hidden="true">
      <path d="M8 31 5 15l11 8 8-14 8 14 11-8-3 16Z" fill="#e6b647" stroke="#8c1d28" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M12 29.5 10 20l7 5 7-11 7 11 7-5-2 9.5Z" fill="#f7da86" opacity="0.65"/>
      <rect x="8" y="33" width="32" height="5.5" rx="2.5" fill="#c82333"/>
      <circle cx="24" cy="7" r="2.8" fill="#c82333"/>
      <circle cx="5" cy="13.5" r="2.3" fill="#e0a938"/>
      <circle cx="43" cy="13.5" r="2.3" fill="#e0a938"/>
      <polygon points="24,18 26.2,23.5 32,24 27.5,27.8 29,33.2 24,30.2 19,33.2 20.5,27.8 16,24 21.8,23.5" fill="#c82333"/>
      <circle cx="15" cy="35.7" r="1.3" fill="#f9df8e"/>
      <circle cx="24" cy="35.7" r="1.5" fill="#f9df8e"/>
      <circle cx="33" cy="35.7" r="1.3" fill="#f9df8e"/>
    </svg>`
  }
  return `<svg class="joker-svg" viewBox="0 0 48 52" aria-hidden="true">
    <path d="M24 6 29.5 20.5 44 26 29.5 31.5 24 46 18.5 31.5 4 26 18.5 20.5Z" fill="#1e2430" stroke="#7d8da6" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M24 13 27.2 22.8 37 26 27.2 29.2 24 39 20.8 29.2 11 26 20.8 22.8Z" fill="#3a475e"/>
    <circle cx="24" cy="26" r="4.2" fill="#e6edf7"/>
    <circle cx="24" cy="26" r="1.8" fill="#1e2430"/>
  </svg>`
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]))
}

function viewer() {
  if (!state || !state.current) return 0
  if (state.mode === 'hotseat') return state.current.turn
  return state.humanSeat
}

function myTurn() {
  if (!state || !state.current || state.current.result) return false
  if (state.mode === 'hotseat') return !covered
  return state.current.turn === state.humanSeat
}

function syncCover() {
  if (rehearsal || !state || state.mode !== 'hotseat' || !state.current || state.current.result) {
    if (!rehearsal) covered = false
    return
  }
  const deal = state.current
  const key = `${deal.no}:${deal.phase}:${deal.turn}:${deal.events.length}`
  if (key !== coverKey) {
    coverKey = key
    covered = true
  }
}

function seatTitle(seat) {
  const name = SEAT_NAME[seat]
  if (state.mode !== 'ai') return name
  if (seat === state.humanSeat) return `${name} 我`
  if (seat === partnerSeat(state.humanSeat)) return `${name} 对家`
  return name
}

function placeOf(seat) {
  if (!state.current) return -1
  return state.current.finish.indexOf(seat)
}

function canSee(seat) {
  const deal = state.current
  if (!deal) return false
  if (deal.result) return true
  if (covered) return false
  if (state.mode === 'ai') return seat === state.humanSeat
  return seat === deal.turn
}

function cardFace(card, level, legalIds, live, extraStyle = '') {
  const isBigJoker = card.rank === 'BJ'
  const isSmallJoker = card.rank === 'SJ'
  const joker = isBigJoker || isSmallJoker
  const red = card.suit === 'H' || card.suit === 'D' || isBigJoker
  const wild = isWild(card, level)
  const isLevel = !joker && card.rank === level
  const isSelected = live && selected.has(card.id)
  const classes = ['card']
  if (red) classes.push('red')
  if (joker) classes.push('joker', isBigJoker ? 'joker-big' : 'joker-small')
  if (wild) classes.push('wild')
  else if (isLevel) classes.push('level-card')
  if (isSelected) classes.push('on')
  if (live && legalIds.has(card.id)) classes.push('legal')
  const tag = live ? 'button' : 'div'
  const id = live ? ` data-id="${esc(card.id)}"` : ''
  const type = live ? ' type="button"' : ''
  const pressed = live ? ` aria-pressed="${isSelected}"` : ''
  const label = ` aria-label="${esc(cardText(card))}${wild ? ' 逢人配' : ''}"`
  const styleAttr = extraStyle ? ` style="${extraStyle}"` : ''
  const wildMark = wild ? '<i class="wild-seal" aria-hidden="true">配</i>' : ''

  if (joker) {
    const cn = isBigJoker ? '大王' : '小王'
    const corner = '<span class="joker-letters" aria-hidden="true">JOKER</span>'
    return `<${tag} class="${classes.join(' ')}"${type}${id}${pressed}${label}${styleAttr}>
      <span class="card-corner tl">${corner}</span>
      <span class="card-center joker-center">${jokerArtSvg(isBigJoker)}<span class="joker-cn">${cn}</span></span>
      <span class="card-corner br" aria-hidden="true">${corner}</span>
    </${tag}>`
  }

  const rankText = esc(card.rank)
  const pipSmall = suitSvg(card.suit, 'suit-svg suit-small')
  const pipBig = suitSvg(card.suit, 'suit-svg suit-big')
  const levelRibbon = isLevel && !wild ? '<span class="level-dot" aria-hidden="true">级</span>' : ''
  return `<${tag} class="${classes.join(' ')}"${type}${id}${pressed}${label}${styleAttr}>
    <span class="card-corner tl" aria-hidden="true"><span class="rank">${rankText}</span>${pipSmall}</span>
    <span class="card-center" aria-hidden="true">${pipBig}${wildMark}${levelRibbon}</span>
    <span class="card-corner br" aria-hidden="true"><span class="rank">${rankText}</span>${pipSmall}</span>
  </${tag}>`
}

function handRowCapacity() {
  const w = window.innerWidth
  const h = window.innerHeight
  if (h <= 500) {
    const fit = Math.max(8, Math.floor((w - 42 - 54) / 48) + 1)
    return Math.min(14, fit)
  }
  if (w <= 720) {
    return Math.max(6, Math.floor((w - 28 - 54) / 48) + 1)
  }
  const avail = Math.min(1240, w) - 72
  return Math.max(10, Math.min(16, Math.floor((avail - 74) / 60) + 1))
}

function splitHandRows(cards) {
  const total = cards.length
  if (!total) return []
  const cap = handRowCapacity()
  lastHandCap = cap
  const rowCount = Math.max(1, Math.ceil(total / cap))
  const rows = []
  let start = 0
  for (let i = 0; i < rowCount; i++) {
    const size = Math.ceil((total - start) / (rowCount - i))
    rows.push(cards.slice(start, start + size))
    start += size
  }
  return rows
}

function cardsHtml(cards, level, legalIds, mine, splitRows = false) {
  if (!mine) {
    if (cards.length === 0) return '<div class="back-empty">已出完</div>'
    const layers = cards.length >= 10 ? 3 : cards.length >= 2 ? 2 : 1
    return `<div class="back" data-layers="${layers}" aria-label="剩余${cards.length}张">
      <span class="back-art" aria-hidden="true"></span>
      <span class="back-count">${cards.length}</span>
    </div>`
  }
  if (splitRows) {
    const rows = splitHandRows(cards)
    return rows.map((row) => `<div class="hand-row">${row.map((card) => cardFace(card, level, legalIds, true)).join('')}</div>`).join('')
  }
  return cards.map((card) => cardFace(card, level, legalIds, true)).join('')
}

function passedSeatsInTrick(deal) {
  const passed = new Set()
  if (deal.phase !== 'play' || !deal.trick.top || !deal.trick.passes) return passed
  const tail = deal.events.slice(-deal.trick.passes)
  for (const event of tail) {
    if (event.action === '不要') passed.add(event.seat)
  }
  return passed
}

function seatHtml(seat, area, legalIds, passedSeats) {
  const deal = state.current
  const place = placeOf(seat)
  const badge = place >= 0 ? `<span class="place-badge place-${place + 1}">${esc(PLACE_NAME[place])}</span>` : ''
  const mine = canSee(seat)
  const count = deal.hands[seat].length
  const active = !deal.result && deal.turn === seat
  const teamClass = state.mode === 'ai'
    ? (seat % 2 === state.humanSeat % 2 ? 'team-ally' : 'team-foe')
    : (seat % 2 === 0 ? 'team-ally' : 'team-foe')
  const phaseLabel = deal.phase === 'tribute' ? '进贡' : deal.phase === 'return' ? '还贡' : '出牌'
  const activePill = active ? `<span class="turn-pill">${phaseLabel}中</span>` : ''
  const passBubble = passedSeats.has(seat) ? '<div class="pass-bubble" role="status">不要</div>' : ''
  const handClass = mine && area === 'south'
    ? 'cards hand'
    : mine
      ? 'cards revealed'
      : 'cards back-wrap'
  const countClass = count === 0 ? 'count-pill empty' : count <= 5 ? 'count-pill low' : 'count-pill'
  const seatClasses = ['seat', area, teamClass]
  if (active) seatClasses.push('active')
  if (place >= 0) seatClasses.push('finished')
  return `<section class="${seatClasses.join(' ')}">
    <header class="seat-bar">
      <span class="avatar" aria-hidden="true"><span>${SEAT_DIR[seat]}</span></span>
      <div class="seat-meta">
        <div class="seat-name-row">
          <span class="seat-name">${esc(seatTitle(seat))}</span>
          ${badge}
          ${activePill}
        </div>
        <span class="${countClass}">${count}张</span>
      </div>
      ${passBubble}
    </header>
    <div class="${handClass}">${cardsHtml(deal.hands[seat], deal.level, legalIds, mine, mine && area === 'south')}</div>
  </section>`
}

function returnGuide(deal) {
  const hand = deal.hands[deal.turn] || []
  if (hand.some((card) => canReturn(card, deal.level))) {
    return '请选择高亮的10及以下牌还贡（逢人配除外）'
  }
  if (hand.length > 0 && hand.every((card) => facePoint(card) > 10)) {
    return '全手均大于10，请还高亮的最小一张牌'
  }
  return '没有10及以下可还的牌，请还高亮的最小一张'
}

function trickHtml(animateTrick) {
  const deal = state.current
  if (deal.phase === 'tribute' || deal.phase === 'return') {
    const isTribute = deal.phase === 'tribute'
    const phaseTitle = isTribute ? '进贡阶段' : '还贡阶段'
    const guide = isTribute
      ? '请选择高亮的最大牌进贡（逢人配除外）'
      : returnGuide(deal)
    const recent = deal.events.filter((e) => e.action === '进贡' || e.action === '还贡').slice(-2)
    const preview = recent.length
      ? `<div class="phase-history">${recent.map((e) => `<span class="phase-chip">${esc(SEAT_NAME[e.seat])} ${esc(e.action)} ${esc(listCards(e.cards))}</span>`).join('')}</div>`
      : ''
    return `<div class="phase-panel">
      <div class="phase-head">
        <span class="phase-tag">${phaseTitle}</span>
        <p class="phase-note">${esc(deal.note || phaseTitle)}</p>
      </div>
      <p class="phase-guide">${guide}</p>
      ${preview}
    </div>`
  }

  if (!deal.trick.top) {
    const lastEvent = deal.events.length ? deal.events[deal.events.length - 1] : null
    const passHint = lastEvent && lastEvent.action === '不要'
      ? `<div class="pass-bubble center-pass">${esc(SEAT_NAME[lastEvent.seat])} 不要</div>`
      : ''
    return `<div class="center-empty">
      <div class="table-emblem" aria-hidden="true">♠ ♥ ♣ ♦</div>
      <p class="center-note">${esc(deal.note || '出牌')}</p>
      ${passHint}
    </div>`
  }

  const play = deal.trick.top
  const isBomb = play.kind === 'bomb' || play.kind === 'straightFlush' || play.kind === 'jokerBomb'
  const total = play.cards.length
  const animClass = animateTrick ? 'trick-enter' : ''
  const bombClass = isBomb ? 'trick-bomb' : ''
  return `<div class="trick-stage ${bombClass}">
    <div class="trick-meta">
      <span class="trick-winner">${esc(SEAT_NAME[deal.trick.winner])}</span>
      <span class="trick-type ${isBomb ? 'is-bomb' : ''}">${esc(play.label)}</span>
    </div>
    <div class="cards trick-cards ${animClass}" style="--n:${total}">${play.cards.map((card, idx) => cardFace(card, deal.level, new Set(), false, `--i:${idx}`)).join('')}</div>
  </div>`
}

function findLastSeatIndex(events, seat) {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].seat === seat) return i
  }
  return -1
}

function computeLastOrbit(match) {
  const deal = match && match.current
  if (!deal) return { localSeat: 0, events: [], complete: false }
  const playEvents = (deal.events || []).filter(
    (event) => event.action === '出牌' || event.action === '不要'
  )
  if (match.mode === 'ai') {
    const localSeat = match.humanSeat
    const idx = findLastSeatIndex(playEvents, localSeat)
    if (idx === -1) return { localSeat, events: [], complete: false }
    const events = playEvents.slice(idx)
    const complete = !deal.result && deal.phase === 'play' && deal.turn === localSeat
    return { localSeat, events, complete }
  }
  const turnSeat = deal.turn
  const idx = findLastSeatIndex(playEvents, turnSeat)
  if (idx !== -1) {
    const events = playEvents.slice(idx)
    const complete = !deal.result && deal.phase === 'play'
    return { localSeat: turnSeat, events, complete }
  }
  if (!playEvents.length) return { localSeat: turnSeat, events: [], complete: false }
  const seen = new Set()
  let start = playEvents.length
  for (let i = playEvents.length - 1; i >= 0; i--) {
    const seat = playEvents[i].seat
    if (seen.has(seat)) break
    seen.add(seat)
    start = i
  }
  const events = playEvents.slice(start)
  return { localSeat: events[0].seat, events, complete: false }
}

function miniCardHtml(card, level) {
  const isBigJoker = card.rank === 'BJ'
  const isSmallJoker = card.rank === 'SJ'
  const joker = isBigJoker || isSmallJoker
  const red = card.suit === 'H' || card.suit === 'D' || isBigJoker
  const wild = isWild(card, level)
  const isLevel = !joker && card.rank === level
  const classes = ['mini-card']
  if (red) classes.push('red')
  if (joker) classes.push('joker', isBigJoker ? 'joker-big' : 'joker-small')
  if (wild) classes.push('wild')
  else if (isLevel) classes.push('level-card')
  const title = `${cardText(card)}${wild ? ' 逢人配' : ''}`
  if (joker) {
    const label = isBigJoker ? '大王' : '小王'
    return `<span class="${classes.join(' ')}" title="${esc(title)}" aria-label="${esc(title)}"><span class="mini-joker">${label}</span></span>`
  }
  return `<span class="${classes.join(' ')}" title="${esc(title)}" aria-label="${esc(title)}"><span class="mini-rank">${esc(card.rank)}</span>${suitSvg(card.suit, 'suit-svg mini-suit')}${wild ? '<i class="mini-wild" aria-hidden="true">配</i>' : ''}</span>`
}

function orbitHtml(orbit) {
  const deal = state.current
  if (!orbit.events.length) {
    return '<div class="orbit-empty">等待上一圈</div>'
  }
  let lastPlayIdx = -1
  for (let i = orbit.events.length - 1; i >= 0; i--) {
    if (orbit.events[i].action === '出牌') {
      lastPlayIdx = i
      break
    }
  }
  const items = orbit.events.map((event, idx) => {
    const isPass = event.action === '不要'
    const isLocal = state.mode === 'ai'
      ? event.seat === state.humanSeat
      : event.seat === orbit.localSeat
    const isTop = !isPass && idx === lastPlayIdx && Boolean(deal.trick.top) && deal.trick.winner === event.seat
    const isBomb = !isPass && (event.type === '同花顺' || event.type === '四王炸' || event.type.endsWith('炸'))
    const stepClasses = ['orbit-step']
    if (isPass) stepClasses.push('is-pass')
    if (isLocal) stepClasses.push('is-local')
    if (isTop) stepClasses.push('is-top')
    if (isBomb) stepClasses.push('is-bomb')
    const localTag = state.mode === 'ai' && event.seat === state.humanSeat
      ? '<span class="orbit-me">我</span>'
      : ''
    const typeTag = !isPass && event.type
      ? `<span class="orbit-type ${isBomb ? 'is-bomb' : ''}">${esc(event.type)}</span>`
      : ''
    const cardLevel = event.level || deal.level
    const cards = event.cards || []
    const denseClass = cards.length >= 5 ? ' is-dense' : ''
    const body = isPass
      ? '<span class="orbit-pass-badge">不要</span>'
      : `<div class="mini-cards${denseClass}">${cards.map((card) => miniCardHtml(card, cardLevel)).join('')}</div>`
    const arrow = idx > 0 ? '<li class="orbit-arrow" aria-hidden="true">→</li>' : ''
    return `${arrow}<li class="${stepClasses.join(' ')}">
      <div class="orbit-step-head">
        <span class="orbit-seq" aria-hidden="true">${idx + 1}</span>
        <span class="orbit-seat">${esc(SEAT_NAME[event.seat])}</span>
        ${localTag}
        ${typeTag}
      </div>
      <div class="orbit-step-body">${body}</div>
    </li>`
  }).join('')
  return `<ol class="orbit-track" aria-label="上一圈出牌顺序">${items}</ol>`
}

function orbitStatusHtml(orbit) {
  const deal = state.current
  if (logTab === 'full') {
    return `<span class="orbit-status">共${deal.events.length}条</span>`
  }
  if (!orbit.events.length) return ''
  if (deal.result) return '<span class="orbit-status">本局已结束</span>'
  if (orbit.complete) {
    const turnLabel = state.mode === 'ai' && deal.turn === state.humanSeat
      ? '轮到你'
      : `轮到${SEAT_NAME[deal.turn]}`
    return `<span class="orbit-status is-done">已满一圈 · ${esc(turnLabel)}</span>`
  }
  if (deal.phase === 'play') {
    return `<span class="orbit-status is-live">进行中 · 待${esc(SEAT_NAME[deal.turn])}</span>`
  }
  return ''
}

function logHtml() {
  const entries = state.current.events
  if (!entries.length) return '<div class="log-empty">牌局开始，等待出牌…</div>'
  return entries.map((event, idx) => {
    const num = `<span class="log-idx">#${idx + 1}</span>`
    if (event.action === '不要') return `<div class="log-item is-pass">${num} <span class="log-seat">${esc(SEAT_NAME[event.seat])}</span> <span class="log-tag">不要</span></div>`
    if (event.action === '抗贡') return `<div class="log-item is-special">${num} <span class="log-tag">抗贡</span> 双大王</div>`
    if (event.action === '进贡' || event.action === '还贡') {
      return `<div class="log-item is-special">${num} <span class="log-seat">${esc(SEAT_NAME[event.seat])}</span> <span class="log-tag">${esc(event.action)}</span> ${esc(listCards(event.cards))}</div>`
    }
    return `<div class="log-item">${num} <span class="log-seat">${esc(SEAT_NAME[event.seat])}</span> <span class="log-type">${esc(event.type)}</span> ${esc(listCards(event.cards))}</div>`
  }).join('')
}

function levelLine() {
  const deal = state.current
  if (state.mode === 'hotseat') {
    return `南北方打${state.levels[0]} 东西方打${state.levels[1]}`
  }
  const mine = state.humanSeat % 2
  return `我方打${state.levels[mine]} 对方打${state.levels[1 - mine]}`
}

function kindsHtml(options) {
  if (options.length < 2) return ''
  return `<div class="actions kinds" role="group" aria-label="选择牌型"><span class="kinds-label">选择牌型</span>${options.map((play) => {
    const pressed = (preferKind || options[0].kind) === play.kind
    return `<button type="button" class="btn-kind" data-act="kind" data-kind="${esc(play.kind)}" aria-pressed="${pressed}">${esc(play.label)}</button>`
  }).join('')}</div>`
}

function lobbyHtml() {
  const seat = (value, name) => `<label class="choice-pill ${lobby.humanSeat === value ? 'checked' : ''}"><input type="radio" name="humanSeat" value="${value}" ${lobby.humanSeat === value ? 'checked' : ''}><span>${name}</span></label>`
  const diff = (value) => `<label class="choice-pill ${lobby.difficulty === value ? 'checked' : ''}"><input type="radio" name="difficulty" value="${value}" ${lobby.difficulty === value ? 'checked' : ''}><span>${DIFFICULTY_NAME[value]}</span></label>`
  return `<main class="lobby-wrap"><section class="lobby">
    <div class="lobby-crest" aria-hidden="true">
      <span class="crest-suit black">♠</span>
      <span class="crest-suit red">♥</span>
      <span class="crest-suit black">♣</span>
      <span class="crest-suit red">♦</span>
    </div>
    <h1>掼蛋</h1>
    <p class="lobby-sub">两副牌，四人，对家一伙。逆时针出牌。</p>
    <div class="lobby-form">
      <fieldset>
        <legend>玩法</legend>
        <div class="choice-row">
          <label class="choice-pill ${lobby.mode === 'ai' ? 'checked' : ''}"><input type="radio" name="mode" value="ai" ${lobby.mode === 'ai' ? 'checked' : ''}><span>人机对战</span></label>
          <label class="choice-pill ${lobby.mode === 'hotseat' ? 'checked' : ''}"><input type="radio" name="mode" value="hotseat" ${lobby.mode === 'hotseat' ? 'checked' : ''}><span>四人轮流</span></label>
        </div>
      </fieldset>
      ${lobby.mode === 'ai' ? `<fieldset>
        <legend>难度</legend>
        <div class="choice-row">
          ${diff('easy')}${diff('normal')}${diff('hard')}
        </div>
      </fieldset>` : ''}
      <fieldset>
        <legend>我的座位</legend>
        <div class="choice-row choice-row-4">
          ${seat(0, '南家')}${seat(1, '东家')}${seat(2, '北家')}${seat(3, '西家')}
        </div>
      </fieldset>
    </div>
    <button type="button" class="btn-primary btn-start" data-act="start">开始</button>
  </section></main>`
}

function gameHtml(animateTrick) {
  const deal = state.current
  const legalIds = new Set()
  if (myTurn() && deal.phase === 'tribute') {
    for (const card of legalTribute(deal.hands[deal.turn], deal.level)) legalIds.add(card.id)
  }
  if (myTurn() && deal.phase === 'return') {
    for (const card of legalReturn(deal.hands[deal.turn], deal.level)) legalIds.add(card.id)
  }
  const seen = viewer()
  const order = {
    bottom: seen,
    right: (seen + 1) % 4,
    top: (seen + 2) % 4,
    left: (seen + 3) % 4,
  }
  const selectedCards = deal.hands[deal.turn].filter((card) => selected.has(card.id))
  const options = myTurn() && deal.phase === 'play' ? classifyAll(selectedCards, deal.level) : []
  const thinking = state.mode === 'ai' && !deal.result && deal.turn !== state.humanSeat
  const status = state.error || hintText || deal.note || (thinking ? '思考中' : '')
  const exportable = Boolean((deal.result) || state.archive)
  const passedSeats = passedSeatsInTrick(deal)
  const orbit = computeLastOrbit(state)
  return `<main class="table">
    <header class="bar">
      <div class="hud-brand">
        <span class="brand-pip" aria-hidden="true">♦</span>
        <h1>掼蛋</h1>
      </div>
      <div class="hud-chips">
        <span class="hud-chip hud-levels">${esc(levelLine())}</span>
        <span class="hud-chip hud-wild">级牌 <strong>${esc(deal.level)}</strong> <span class="wild-inline">逢人配 红桃${esc(deal.level)}</span></span>
        ${state.mode === 'ai' ? `<span class="hud-chip hud-diff">难度 ${esc(DIFFICULTY_NAME[state.difficulty])}</span>` : ''}
        <span class="hud-chip hud-deal">第${deal.no}局</span>
      </div>
    </header>
    <div class="felt">
      ${seatHtml(order.top, 'north', legalIds, passedSeats)}
      ${seatHtml(order.left, 'west', legalIds, passedSeats)}
      <div class="center">${trickHtml(animateTrick)}</div>
      ${seatHtml(order.right, 'east', legalIds, passedSeats)}
      ${seatHtml(order.bottom, 'south', legalIds, passedSeats)}
    </div>
    <div class="controls">
      <div class="status ${state.error ? 'error' : ''} ${status ? '' : 'is-empty'}">${esc(status)}</div>
      ${kindsHtml(options)}
      <div class="actions main-actions">
        ${deal.phase === 'tribute' ? '<button type="button" class="btn-primary" data-act="tribute" ' + (myTurn() ? '' : 'disabled') + '>进贡</button>' : ''}
        ${deal.phase === 'return' ? '<button type="button" class="btn-primary" data-act="return" ' + (myTurn() ? '' : 'disabled') + '>还贡</button>' : ''}
        ${deal.phase === 'play' ? `<button type="button" class="btn-primary" data-act="play" ${myTurn() ? '' : 'disabled'}>出牌</button>
          <button type="button" class="btn-secondary" data-act="pass" ${myTurn() && deal.trick.top ? '' : 'disabled'}>不要</button>
          <button type="button" class="btn-accent" data-act="hint" ${myTurn() ? '' : 'disabled'}>提示</button>` : ''}
        <button type="button" class="btn-ghost" data-act="export" ${exportable ? '' : 'disabled'}>${state.archive && !deal.result ? '导出上一局' : '导出本局'}</button>
      </div>
    </div>
    <section class="log-box is-${logTab}" aria-label="对局动态">
      <div class="log-head">
        <div class="log-tabs" role="tablist" aria-label="记录视图切换">
          <button type="button" class="log-tab" role="tab" data-act="log-tab" data-tab="orbit" aria-selected="${logTab === 'orbit'}">上一圈</button>
          <button type="button" class="log-tab" role="tab" data-act="log-tab" data-tab="full" aria-selected="${logTab === 'full'}">完整记录</button>
        </div>
        ${orbitStatusHtml(orbit)}
      </div>
      <div class="log-body">
        ${logTab === 'orbit' ? orbitHtml(orbit) : `<div class="log">${logHtml()}</div>`}
      </div>
    </section>
    ${deal.result && !hideResult ? resultHtml(deal) : ''}
    ${showExport ? exportHtml() : ''}
    ${covered ? veilHtml() : ''}
  </main>`
}

function resultHtml(deal) {
  const rankItems = deal.result.finish.map((seat, index) => `<li class="rank-item rank-${index + 1}">
    <span class="place-badge place-${index + 1}">${esc(PLACE_NAME[index])}</span>
    <span class="rank-seat">${esc(SEAT_NAME[seat])}</span>
  </li>`).join('')
  const again = state.winner !== null
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="本局结束"><div class="panel panel-result">
    <div class="panel-header">
      <span class="panel-emblem" aria-hidden="true">★</span>
      <h2>本局结束</h2>
    </div>
    <ol class="rank-list">${rankItems}</ol>
    <p class="result-summary">${esc(deal.result.text)}</p>
    <div class="actions panel-actions">
      <button type="button" class="btn-secondary" data-act="export">导出本局</button>
      <button type="button" class="btn-primary" data-act="${again ? 'again' : 'next'}">${again ? '再来一局' : '下一局'}</button>
      <button type="button" class="btn-ghost" data-act="close">关闭</button>
    </div>
  </div></div>`
}

function exportHtml() {
  const feedback = exportNotice
    ? `<p id="export-feedback" class="export-feedback is-${exportNoticeKind}" role="status" aria-live="polite">${esc(exportNotice)}</p>`
    : ''
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="对局记录"><div class="panel panel-export">
    <div class="panel-header">
      <h2>对局记录</h2>
    </div>
    ${feedback}
    <pre id="export-text" tabindex="0">${esc(exportText)}</pre>
    <div class="actions panel-actions">
      <button type="button" class="btn-primary" data-act="copy-export">复制到剪贴板</button>
      <button type="button" class="btn-secondary" data-act="download-export">下载文本</button>
      <button type="button" class="btn-ghost" data-act="close-export">关闭</button>
    </div>
  </div></div>`
}

function veilHtml() {
  return `<div class="veil" role="dialog" aria-modal="true" aria-label="轮换看牌"><div class="panel panel-veil">
    <div class="veil-card" aria-hidden="true"></div>
    <h2>轮换座位</h2>
    <p>请${esc(SEAT_NAME[state.current.turn])}看牌</p>
    <div class="actions panel-actions">
      <button type="button" class="btn-primary" data-act="cover">看牌</button>
    </div>
  </div></div>`
}

function render() {
  syncCover()
  const hand = document.querySelector('.hand')
  const scroll = hand ? hand.scrollTop : 0
  const prevLog = document.querySelector('.log')
  const logScroll = prevLog ? prevLog.scrollTop : null
  let animateTrick = false
  if (state && state.current && state.current.trick && state.current.trick.top) {
    const deal = state.current
    const key = `${deal.no}:${deal.trick.winner}:${deal.trick.top.cards.map((c) => c.id).join(',')}`
    if (key !== lastTrickKey) {
      animateTrick = true
      lastTrickKey = key
    }
  } else {
    lastTrickKey = ''
  }
  app.innerHTML = state ? gameHtml(animateTrick) : lobbyHtml()
  const nextHand = document.querySelector('.hand')
  if (nextHand) nextHand.scrollTop = scroll
  const nextLog = document.querySelector('.log')
  if (nextLog) {
    nextLog.scrollTop = logScroll === null ? nextLog.scrollHeight : logScroll
  }
  scheduleAi()
}

function chosenId() {
  const ids = [...selected]
  return ids.length === 1 ? ids[0] : ''
}

function finishedDeal() {
  const deal = state.current && state.current.result ? state.current : state.archive
  if (!deal || !deal.result) return null
  return deal
}

function openExport() {
  if (!finishedDeal()) return
  exportText = exportDeal(state)
  exportNotice = ''
  exportNoticeKind = ''
  showExport = true
}

function downloadExport() {
  const deal = finishedDeal()
  if (!deal) return
  if (!exportText) exportText = exportDeal(state)
  const file = new Blob([exportText], { type: 'text/plain;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `guandan-deal-${deal.no}.txt`
  document.body.appendChild(link)
  link.click()
  setTimeout(() => {
    URL.revokeObjectURL(link.href)
    link.remove()
  }, 1500)
}

function showExportNotice(kind, message) {
  exportNoticeKind = kind
  exportNotice = message
  render()
}

function selectExportText() {
  const node = document.getElementById('export-text')
  if (!node) return false
  node.focus({ preventScroll: true })
  const selection = window.getSelection()
  if (!selection) return false
  selection.removeAllRanges()
  const range = document.createRange()
  range.selectNodeContents(node)
  selection.addRange(range)
  return selection.toString().length > 0
}

function copyWithExecCommand(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.width = '1px'
  area.style.height = '1px'
  area.style.opacity = '0'
  area.style.pointerEvents = 'none'
  document.body.appendChild(area)
  area.focus()
  area.select()
  area.setSelectionRange(0, area.value.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}

async function copyExport() {
  const text = exportText
  if (!text) return
  const writer = navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
    ? navigator.clipboard.writeText.bind(navigator.clipboard)
    : null
  if (writer) {
    try {
      await writer(text)
      showExportNotice('ok', '已复制到剪贴板')
      return
    } catch {
      // Clipboard API missing or blocked. Fall through without discarding the record.
    }
  }
  if (copyWithExecCommand(text)) {
    showExportNotice('ok', '已复制到剪贴板')
    return
  }
  showExportNotice('err', '无法写入剪贴板，已选中全部记录，请手动复制')
  selectExportText()
}

function applyUser(action) {
  hideResult = false
  const next = dispatch(state, action)
  state = next
  if (!next.error) {
    selected = new Set()
    preferKind = ''
    hintText = ''
  }
  render()
}

function onClick(event) {
  const card = event.target.closest('[data-id]')
  if (card && state && myTurn()) {
    const id = card.dataset.id
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    render()
    return
  }
  const button = event.target.closest('[data-act]')
  if (!button) return
  const act = button.dataset.act
  if (act === 'start') {
    state = beginDeal(newMatch({
      mode: lobby.mode,
      difficulty: lobby.difficulty,
      humanSeat: lobby.humanSeat,
      seed: Date.now() % 100000,
    }))
    selected = new Set()
    showExport = false
    hideResult = false
    logTab = 'orbit'
    pauseAi = false
    render()
    return
  }
  if (act === 'log-tab') {
    const nextTab = button.dataset.tab
    if (nextTab === 'orbit' || nextTab === 'full') {
      logTab = nextTab
      render()
    }
    return
  }
  if (act === 'cover') {
    covered = false
    render()
    return
  }
  if (act === 'close') {
    hideResult = true
    render()
    return
  }
  if (act === 'close-export') {
    showExport = false
    exportNotice = ''
    exportNoticeKind = ''
    render()
    return
  }
  if (act === 'kind') {
    preferKind = button.dataset.kind
    render()
    return
  }
  if (!state) return
  if (act === 'play') {
    const deal = state.current
    const picked = deal.hands[deal.turn].filter((card) => selected.has(card.id))
    const options = classifyAll(picked, deal.level)
    const kind = preferKind || (options[0] && options[0].kind)
    applyUser({ type: 'play', cardIds: [...selected], kind })
  }
  if (act === 'pass') applyUser({ type: 'pass' })
  if (act === 'tribute') applyUser({ type: 'tribute', cardId: chosenId() })
  if (act === 'return') applyUser({ type: 'return', cardId: chosenId() })
  if (act === 'hint') {
    const suggestion = chooseAction(state, 'normal')
    if (suggestion.type === 'pass') hintText = '提示：不要'
    else {
      selected = new Set(suggestion.cardIds || [suggestion.cardId])
      preferKind = suggestion.kind || ''
      hintText = '已选中提示的牌'
    }
    render()
  }
  if (act === 'export') {
    openExport()
    render()
  }
  if (act === 'download-export') downloadExport()
  if (act === 'copy-export') copyExport()
  if (act === 'next') applyUser({ type: 'next' })
  if (act === 'again') applyUser({ type: 'again' })
}

function scheduleAi() {
  window.clearTimeout(scheduleAi.timer)
  if (pauseAi) return
  if (!state || state.mode !== 'ai' || !state.current || state.current.result) return
  if (state.current.turn === state.humanSeat) return
  const serial = ++aiSerial
  scheduleAi.timer = window.setTimeout(() => {
    if (serial !== aiSerial) return
    state = dispatch(state, chooseAction(state, state.difficulty))
    selected = new Set()
    render()
  }, 320)
}

app.addEventListener('click', onClick)
app.addEventListener('change', (event) => {
  const input = event.target
  if (!input.name || state) return
  lobby = {
    ...lobby,
    [input.name]: input.name === 'humanSeat' ? Number(input.value) : input.value,
  }
  render()
})

window.addEventListener('resize', () => {
  if (state && handRowCapacity() !== lastHandCap) render()
})

const loaded = demoName ? loadDemo(demoName) : null
if (loaded) {
  state = loaded.match
  showExport = Boolean(loaded.showExport)
  pauseAi = Boolean(loaded.pauseAi)
  if (showExport) exportText = exportDeal(state)
}
render()
