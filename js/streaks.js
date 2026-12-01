/*
 * streaks.js — отдельный модуль логики серий, пропусков и периодичности.
 * Работает и в браузере (window.Streaks), и в Node (module.exports).
 *
 * Правила:
 *  - серия считается по «датам выполнения» привычки;
 *  - 1 или 2 пропуска подряд серию не обрывают;
 *  - 3 пропуска подряд обрывают серию;
 *  - для periodic.type === 'weekdays' учитываются только выбранные дни недели;
 *  - для periodic.type === 'times' неделя считается выполненной,
 *    если набрано N отметок; 1–2 неполные недели не рвут серию, 3 — рвут.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.Streaks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function parseKey(key) {
    var parts = String(key).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function utcTime(key) {
    var parts = String(key).split('-').map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]);
  }

  function addDays(key, count) {
    var d = parseKey(key);
    d.setDate(d.getDate() + count);
    return dateKey(d);
  }

  function diffDays(from, to) {
    return Math.round((utcTime(to) - utcTime(from)) / 86400000);
  }

  // 0 = понедельник, 6 = воскресенье
  function weekdayMon(key) {
    return (parseKey(key).getDay() + 6) % 7;
  }

  function weekStart(key) {
    return addDays(key, -weekdayMon(key));
  }

  function scheduleOf(habit) {
    return (habit && habit.schedule) || { type: 'daily' };
  }

  function isScheduled(habit, key) {
    var s = scheduleOf(habit);
    if (s.type === 'weekdays') {
      return Array.isArray(s.days) && s.days.indexOf(weekdayMon(key)) !== -1;
    }
    // 'daily' и 'times' — каждый день является потенциальной датой выполнения
    return true;
  }

  function dueDays(habit, start, end) {
    var out = [];
    var total = diffDays(start, end);
    if (total < 0) return out;
    for (var i = 0; i <= total; i++) {
      var key = addDays(start, i);
      if (isScheduled(habit, key)) out.push(key);
    }
    return out;
  }

  function valueOn(habit, marks, key) {
    var m = (marks && marks[habit.id]) || {};
    return Number(m[key] || 0);
  }

  function doneOn(habit, marks, key) {
    var goal = Number(habit.goal) || 1;
    return valueOn(habit, marks, key) >= goal;
  }

  // Для «N раз в неделю» неделя — единица серии.
  function weeklyGroups(days, flags, quota) {
    var map = {};
    days.forEach(function (day, index) {
      var wk = weekStart(day);
      if (!map[wk]) map[wk] = { week: wk, indexes: [], done: 0 };
      map[wk].indexes.push(index);
      if (flags[index]) map[wk].done++;
    });
    return Object.keys(map).sort().map(function (wk) {
      var g = map[wk];
      // Неполная неделя (начало/конец периода) не считается пропуском.
      g.complete = g.done >= quota || g.indexes.length < quota;
      return g;
    });
  }

  function applyWeeklyRule(groups, flags) {
    groups.forEach(function (g) {
      g.indexes.forEach(function (i) { flags[i] = g.complete; });
    });
    return flags;
  }

  function streakFromFlags(flags, days) {
    var current = 0;
    var best = 0;
    var run = 0;
    var missed = 0;
    var timeline = [];
    flags.forEach(function (done, index) {
      if (done) {
        run++;
        missed = 0;
        if (run > best) best = run;
        timeline.push({ day: days ? days[index] : null, done: true, run: run });
      } else {
        missed++;
        timeline.push({ day: days ? days[index] : null, done: false, run: run, missed: missed });
        if (missed >= 3) {
          run = 0;
          missed = 0;
        }
      }
    });
    return { current: run, best: best, timeline: timeline };
  }

  /**
   * Анализ серии привычки.
   * @param {Object} habit
   * @param {Object} marks — { [habitId]: { 'YYYY-MM-DD': number } }
   * @param {Object} [opts] — { start, today }
   */
  function analyze(habit, marks, opts) {
    opts = opts || {};
    var today = opts.today || dateKey(new Date());
    var start = opts.start || habit.createdAt || addDays(today, -59);
    var days = dueDays(habit, start, today);
    var flags = days.map(function (day) { return doneOn(habit, marks, day); });
    var isTimes = scheduleOf(habit).type === 'times';
    var groups = isTimes
      ? weeklyGroups(days, flags, Math.max(1, Number(scheduleOf(habit).timesPerWeek) || 1))
      : [];
    if (isTimes) applyWeeklyRule(groups, flags);

    var series = streakFromFlags(flags, days);
    var weekly = isTimes
      ? streakFromFlags(groups.map(function (g) { return g.complete; }), groups.map(function (g) { return g.week; }))
      : { current: series.current, best: series.best, timeline: [] };

    return {
      current: series.current,
      best: series.best,
      timeline: series.timeline,
      currentWeeks: weekly.current,
      bestWeeks: weekly.best,
      weeklyTimeline: weekly.timeline,
      weeks: groups.map(function (g) { return g.week; }),
      totalDone: flags.filter(Boolean).length,
      totalDue: days.length,
      start: start,
      end: today,
      days: days,
      flags: flags
    };
  }

  function rate(habit, marks, windowDays, today) {
    windowDays = windowDays || 7;
    today = today || dateKey(new Date());
    var start = addDays(today, -(windowDays - 1));
    var result = analyze(habit, marks, { start: start, today: today });
    if (!result.flags.length) return 0;
    return Math.round((result.flags.filter(Boolean).length / result.flags.length) * 100);
  }

  function missedInMonth(habit, marks, today) {
    today = today || dateKey(new Date());
    var first = today.slice(0, 7) + '-01';
    var days = dueDays(habit, first, today);
    return days.filter(function (day) { return !doneOn(habit, marks, day); }).length;
  }

  var api = {
    dateKey: dateKey,
    parseKey: parseKey,
    addDays: addDays,
    diffDays: diffDays,
    weekdayMon: weekdayMon,
    weekStart: weekStart,
    isScheduled: isScheduled,
    dueDays: dueDays,
    doneOn: doneOn,
    valueOn: valueOn,
    analyze: analyze,
    rate: rate,
    missedInMonth: missedInMonth,
    MAX_MISSES: 3
  };
  return api;
});
