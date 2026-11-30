export function findLastSeatIndex(events, seat) {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].seat === seat) return i
  }
  return -1
}

export function computeLastOrbit(match) {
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
