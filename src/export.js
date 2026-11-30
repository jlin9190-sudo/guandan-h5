import {
  DIFFICULTY_NAME,
  PLACE_NAME,
  SEATS,
  SEAT_NAME,
  listCards,
} from './cards.js'

function eventLine(event) {
  if (event.action === '抗贡') {
    const who = (event.seats || [event.seat]).map((seat) => SEAT_NAME[seat]).join('、')
    return `${who} 抗贡 双大王 级数${event.level}`
  }
  const who = SEAT_NAME[event.seat]
  if (event.action === '不要') return `${who} 不要 级数${event.level}`
  if (event.action === '进贡' || event.action === '还贡') {
    return `${who} ${event.action} ${listCards(event.cards)} 级数${event.level}`
  }
  return `${who} 出牌 ${event.type} ${listCards(event.cards)} 级数${event.level}`
}

export function formatDeal(deal, match) {
  const lines = [
    '掼蛋对局记录',
    `第${deal.no}局`,
    `模式: ${match.mode === 'hotseat' ? '四人轮流' : '人机'}`,
  ]
  if (match.mode !== 'hotseat') lines.push(`难度: ${DIFFICULTY_NAME[match.difficulty]}`)
  lines.push(
    `本局级牌: ${deal.level}`,
    `逢人配: 红桃${deal.level}`,
    `开局南北方: ${deal.levelsBefore[0]}`,
    `开局东西方: ${deal.levelsBefore[1]}`,
    `名次: ${deal.result.finish.map((seat, index) => `${SEAT_NAME[seat]}${PLACE_NAME[index]}`).join(' ')}`,
    `过级结果: ${deal.result.text}`,
    `结束后南北方: ${deal.levelsAfter[0]}`,
    `结束后东西方: ${deal.levelsAfter[1]}`,
    '',
    '过程:',
  )
  deal.events.forEach((event, index) => lines.push(`${index + 1}. ${eventLine(event)}`))
  lines.push('', '发牌:')
  for (const seat of SEATS) lines.push(`${SEAT_NAME[seat]}: ${listCards(deal.dealtHands[seat])}`)
  if (deal.events.some((event) => event.action === '还贡')) {
    lines.push('', '还贡后起手:')
    for (const seat of SEATS) lines.push(`${SEAT_NAME[seat]}: ${listCards(deal.openingHands[seat])}`)
  }
  return `${lines.join('\n')}\n`
}

const RULES_BASELINE = '体总 2022《竞技掼蛋竞赛规则（试行）》'

export function analysisHandoff(match) {
  const lines = [
    '这是一局掼蛋对局记录。',
    `规则基准：${RULES_BASELINE}。`,
  ]
  if (match.mode === 'hotseat') {
    lines.push(
      '本局是热座位模式，没有单一的「你」，请勿假定某一座位是你。',
      '请只根据这份记录分析本局：各家决策、可能的失误与替代打法、牌局进程，以及进贡 / 还贡。',
    )
  } else {
    lines.push(
      `本局你是${SEAT_NAME[match.humanSeat]}。`,
      '请只根据这份记录分析本局。请只针对你的决策给出关键判断、可能的失误与替代打法；其他三家只作上下文，不要把优化建议对准他们。进贡 / 还贡与牌局进程仍按完整记录分析，但建议对象是你。',
    )
  }
  lines.push(
    '不要编造、假设或断言记录中没有的事件。',
    '以下是完整对局记录。',
  )
  return lines.join('\n')
}

export function assembleExportText(recordBody, match) {
  const body = String(recordBody)
  const normalized = body.endsWith('\n') ? body : `${body}\n`
  return `${analysisHandoff(match)}\n\n${normalized}`
}

export function exportDeal(match) {
  const deal = match.current && match.current.result ? match.current : match.archive
  if (!deal || !deal.result) return ''
  return assembleExportText(formatDeal(deal, match), match)
}
