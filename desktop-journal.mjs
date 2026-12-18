const dayStart = (time) => {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return +d;
};
export const shiftDay = (time, offset) => {
  const d = new Date(time);
  d.setDate(d.getDate() + offset);
  return +d;
};
export function journal(sessions, days, now = Date.now(), offset = 0) {
  const today = dayStart(now);
  let start, end;
  if (typeof days === 'string') {
    const date = new Date(today);
    if (days === 'year') {
      start = +new Date(date.getFullYear() - offset, 0, 1);
      end = +new Date(date.getFullYear() + 1 - offset, 0, 1);
    } else if (days === 'month') {
      start = +new Date(date.getFullYear(), date.getMonth() - offset, 1);
      end = +new Date(date.getFullYear(), date.getMonth() + 1 - offset, 1);
    } else if (days === 'week') {
      start = shiftDay(today, -((date.getDay() + 6) % 7) - offset * 7);
      end = shiftDay(start, 7);
    } else {
      start = shiftDay(today, -offset);
      end = shiftDay(start, 1);
    }
  } else {
    end = shiftDay(today, 1 - offset * days);
    start = shiftDay(end, -days);
  }
  const calendar = new Map(),
    games = new Map(),
    sources = new Map(),
    events = [];
  for (let day = start; day < end; day = shiftDay(day, 1)) calendar.set(day, 0);
  let total = 0;
  for (const session of sessions) {
    const from = Number(session.start);
    if (session.dated === false || !Number.isFinite(from) || from <= 0) continue;
    const duration = Number(session.durationMs) || Number(session.minutes) * 60000;
    const until = Number(session.end) || from + duration;
    const a = Math.max(start, from),
      b = Math.min(end, now, until);
    if (!(b > a)) continue;
    // A recorded duration can exclude pauses within the wall-clock interval.
    const ratio = duration > 0 ? Math.min(1, duration / (until - from)) : 1;
    const ms = (b - a) * ratio;
    total += ms;
    const add = (map, key) => map.set(key, (map.get(key) || 0) + ms);
    add(games, session.game || 'Jeu inconnu');
    add(sources, session.platform || 'Plateforme non renseignée');
    events.push({ game: session.game, start: a, end: b, ms });
    for (let d = dayStart(a); d < b; d = shiftDay(d, 1)) {
      calendar.set(d, calendar.get(d) + (Math.min(b, shiftDay(d, 1)) - Math.max(a, d)) * ratio);
    }
  }
  let streak = 0,
    record = 0,
    bestDay = null;
  for (const [date, value] of calendar) {
    streak = value ? streak + 1 : 0;
    record = Math.max(streak, record);
    if (value && (!bestDay || value > bestDay[1])) bestDay = [date, value];
  }
  events.sort((a, b) => b.start - a.start);
  return {
    calendar,
    games,
    sources,
    events,
    total,
    record,
    bestDay,
    average: events.length ? total / events.length : 0,
    start,
    end
  };
}

export function hourBands(events) {
  const cells = Array.from({ length: 4 }, () => Array(7).fill(0));
  for (const e of events) {
    let t = e.start;
    const weight = e.ms / (e.end - t);
    while (t < e.end) {
      const date = new Date(t),
        hour = date.getHours();
      const band = hour < 8 ? 0 : hour < 12 ? 1 : hour < 18 ? 2 : 3;
      const next = new Date(t);
      next.setHours([8, 12, 18, 24][band], 0, 0, 0);
      const stop = Math.min(+next, e.end);
      cells[band][(date.getDay() + 6) % 7] += (stop - t) * weight;
      t = stop;
    }
  }
  return cells;
}
