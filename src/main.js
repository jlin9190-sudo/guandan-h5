import {
  DIFFICULTY_NAME,
  PLACE_NAME,
  SEAT_NAME,
  cardText,
  isWild,
  listCards,
  partnerSeat,
} from './cards.js'
import { classifyAll } from './hands.js'
import { beginDeal, dispatch, legalReturn, legalTribute, newMatch } from './deal.js'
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
let hintText = ''
let hideResult = false
let aiSerial = 0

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

function cardFace(card, level, legalIds, live) {
  const red = card.suit === 'H' || card.suit === 'D' || card.rank === 'BJ'
  const classes = ['card']
  if (red) classes.push('red')
  if (live && selected.has(card.id)) classes.push('on')
  if (live && legalIds.has(card.id)) classes.push('legal')
  const mark = isWild(card, level) ? '<i>配</i>' : ''
  const tag = live ? 'button' : 'div'
  const id = live ? ` data-id="${esc(card.id)}"` : ''
  const type = live ? ' type="button"' : ''
  return `<${tag} class="${classes.join(' ')}"${type}${id}>${esc(cardText(card))}${mark}</${tag}>`
}

function cardsHtml(cards, level, legalIds, mine) {
  if (!mine) return `<div class="back">${cards.length}</div>`
  return cards.map((card) => cardFace(card, level, legalIds, true)).join('')
}

function seatHtml(seat, area, legalIds) {
  const deal = state.current
  const place = placeOf(seat)
  const badge = place >= 0 ? PLACE_NAME[place] : ''
  const mine = canSee(seat)
  const handClass = mine && area === 'south' ? 'cards hand' : 'cards'
  return `<section class="seat ${area}">
    <header>${esc(seatTitle(seat))} ${deal.hands[seat].length}张 ${esc(badge)}</header>
    <div class="${handClass}">${cardsHtml(deal.hands[seat], deal.level, legalIds, mine)}</div>
  </section>`
}

function trickHtml() {
  const deal = state.current
  if (!deal.trick.top) return `<p>${esc(deal.note || '出牌')}</p>`
  const play = deal.trick.top
  return `<p>${esc(SEAT_NAME[deal.trick.winner])} ${esc(play.label)}</p>
    <div class="cards">${play.cards.map((card) => cardFace(card, deal.level, new Set(), false)).join('')}</div>`
}

function logHtml() {
  return state.current.events.slice(-8).map((event) => {
    if (event.action === '不要') return `<div>${esc(SEAT_NAME[event.seat])} 不要</div>`
    if (event.action === '抗贡') return `<div>抗贡 双大王</div>`
    if (event.action === '进贡' || event.action === '还贡') {
      return `<div>${esc(SEAT_NAME[event.seat])} ${esc(event.action)} ${esc(listCards(event.cards))}</div>`
    }
    return `<div>${esc(SEAT_NAME[event.seat])} ${esc(event.type)} ${esc(listCards(event.cards))}</div>`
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
  return `<div class="actions kinds">${options.map((play) => {
    const pressed = (preferKind || options[0].kind) === play.kind
    return `<button type="button" data-act="kind" data-kind="${esc(play.kind)}" aria-pressed="${pressed}">${esc(play.label)}</button>`
  }).join('')}</div>`
}

function lobbyHtml() {
  const seat = (value, name) => `<label><input type="radio" name="humanSeat" value="${value}" ${lobby.humanSeat === value ? 'checked' : ''}>${name}</label>`
  const diff = (value) => `<label><input type="radio" name="difficulty" value="${value}" ${lobby.difficulty === value ? 'checked' : ''}>${DIFFICULTY_NAME[value]}</label>`
  return `<main class="lobby">
    <h1>掼蛋</h1>
    <p>两副牌，四人，对家一伙。逆时针出牌。</p>
    <fieldset>
      <legend>玩法</legend>
      <label><input type="radio" name="mode" value="ai" ${lobby.mode === 'ai' ? 'checked' : ''}>人机对战</label>
      <label><input type="radio" name="mode" value="hotseat" ${lobby.mode === 'hotseat' ? 'checked' : ''}>四人轮流</label>
    </fieldset>
    ${lobby.mode === 'ai' ? `<fieldset>
      <legend>难度</legend>
      ${diff('easy')}${diff('normal')}${diff('hard')}
    </fieldset>` : ''}
    <fieldset>
      <legend>我的座位</legend>
      ${seat(0, '南家')}${seat(1, '东家')}${seat(2, '北家')}${seat(3, '西家')}
    </fieldset>
    <button type="button" data-act="start">开始</button>
  </main>`
}

function gameHtml() {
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
  return `<main class="table">
    <div class="bar">
      <h1>掼蛋</h1>
      <span>${esc(levelLine())}</span>
      <span>级牌 ${esc(deal.level)} 逢人配 红桃${esc(deal.level)}</span>
      ${state.mode === 'ai' ? `<span>难度 ${esc(DIFFICULTY_NAME[state.difficulty])}</span>` : ''}
      <span>第${deal.no}局</span>
    </div>
    <div class="felt">
      ${seatHtml(order.top, 'north', legalIds)}
      ${seatHtml(order.left, 'west', legalIds)}
      <div class="center">${trickHtml()}</div>
      ${seatHtml(order.right, 'east', legalIds)}
      ${seatHtml(order.bottom, 'south', legalIds)}
    </div>
    <div class="status ${state.error ? 'error' : ''}">${esc(status)}</div>
    ${kindsHtml(options)}
    <div class="actions">
      ${deal.phase === 'tribute' ? '<button type="button" data-act="tribute" ' + (myTurn() ? '' : 'disabled') + '>进贡</button>' : ''}
      ${deal.phase === 'return' ? '<button type="button" data-act="return" ' + (myTurn() ? '' : 'disabled') + '>还贡</button>' : ''}
      ${deal.phase === 'play' ? `<button type="button" data-act="play" ${myTurn() ? '' : 'disabled'}>出牌</button>
        <button type="button" data-act="pass" ${myTurn() && deal.trick.top ? '' : 'disabled'}>不要</button>
        <button type="button" data-act="hint" ${myTurn() ? '' : 'disabled'}>提示</button>` : ''}
      <button type="button" data-act="export" ${exportable ? '' : 'disabled'}>${state.archive && !deal.result ? '导出上一局' : '导出本局'}</button>
    </div>
    <div class="log">${logHtml()}</div>
    ${deal.result && !hideResult ? resultHtml(deal) : ''}
    ${showExport ? exportHtml() : ''}
    ${covered ? veilHtml() : ''}
  </main>`
}

function resultHtml(deal) {
  const lines = deal.result.finish.map((seat, index) => `${SEAT_NAME[seat]} ${PLACE_NAME[index]}`).join('，')
  const again = state.winner !== null
  return `<div class="modal"><div class="panel">
    <h2>本局结束</h2>
    <p>${esc(lines)}</p>
    <p>${esc(deal.result.text)}</p>
    <div class="actions">
      <button type="button" data-act="export">导出本局</button>
      <button type="button" data-act="${again ? 'again' : 'next'}">${again ? '再来一局' : '下一局'}</button>
      <button type="button" data-act="close">关闭</button>
    </div>
  </div></div>`
}

function exportHtml() {
  return `<div class="modal"><div class="panel">
    <h2>对局记录</h2>
    <pre id="export-text">${esc(exportText)}</pre>
    <button type="button" data-act="close-export">关闭</button>
  </div></div>`
}

function veilHtml() {
  return `<div class="veil"><div class="panel">
    <p>请${esc(SEAT_NAME[state.current.turn])}看牌</p>
    <button type="button" data-act="cover">看牌</button>
  </div></div>`
}

function render() {
  syncCover()
  const hand = document.querySelector('.hand')
  const scroll = hand ? hand.scrollTop : 0
  app.innerHTML = state ? gameHtml() : lobbyHtml()
  const nextHand = document.querySelector('.hand')
  if (nextHand) nextHand.scrollTop = scroll
  scheduleAi()
}

function chosenId() {
  const ids = [...selected]
  return ids.length === 1 ? ids[0] : ''
}

function downloadExport() {
  const deal = state.current && state.current.result ? state.current : state.archive
  if (!deal || !deal.result) return
  exportText = exportDeal(state)
  showExport = true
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
    render()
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
    downloadExport()
    render()
  }
  if (act === 'next') applyUser({ type: 'next' })
  if (act === 'again') applyUser({ type: 'again' })
}

function scheduleAi() {
  window.clearTimeout(scheduleAi.timer)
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

const loaded = demoName ? loadDemo(demoName) : null
if (loaded) {
  state = loaded.match
  showExport = Boolean(loaded.showExport)
  if (showExport) exportText = exportDeal(state)
}
render()
