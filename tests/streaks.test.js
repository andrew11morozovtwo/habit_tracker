/*
 * Проверки модуля streaks.js.
 * Запуск в Node:  node tests/streaks.test.js
 * Запуск в браузере: tests.html
 */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('../js/streaks.js') : root.Streaks);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.StreakTests = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S) {
  'use strict';

  function habit(schedule, goal) {
    return {
      id: 'test',
      goal: goal || 1,
      createdAt: '2026-11-01',
      schedule: schedule || { type: 'daily' }
    };
  }

  function marks(doneKeys, goal) {
    var out = { test: {} };
    doneKeys.forEach(function (key) { out.test[key] = goal == null ? 1 : goal; });
    return out;
  }

  function run() {
    var results = [];
    function check(name, actual, expected) {
      var pass = JSON.stringify(actual) === JSON.stringify(expected);
      results.push({
        name: name,
        pass: pass,
        actual: actual,
        expected: expected
      });
    }

    var start = '2026-11-01';
    var end = '2026-11-05';
    var days = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'];

    // 0 пропусков
    var r0 = S.analyze(habit(), marks(days), { start: start, today: end });
    check('0 пропусков: текущая серия', r0.current, 5);
    check('0 пропусков: лучшая серия', r0.best, 5);

    // 1 пропуск
    var r1 = S.analyze(habit(), marks([days[0], days[1], days[3], days[4]]), { start: start, today: end });
    check('1 пропуск: серия не рвётся', r1.current, 4);
    check('1 пропуск: лучшая серия', r1.best, 4);

    // 2 пропуска подряд
    var r2 = S.analyze(habit(), marks([days[0], days[1], days[4]]), { start: start, today: end });
    check('2 пропуска: серия не рвётся', r2.current, 3);
    check('2 пропуска: лучшая серия', r2.best, 3);

    // 3 пропуска подряд: 02, 03, 04
    var r3 = S.analyze(habit(), marks([days[0], days[4]]), { start: start, today: end });
    check('3 пропуска подряд: серия обрывается', r3.current, 1);
    check('3 пропуска подряд: лучшая серия сохранена', r3.best, 1);

    // Лучшая и текущая серия на длинной истории
    var longStart = '2026-10-01';
    var longEnd = '2026-10-15';
    var done = [];
    for (var i = 0; i < 10; i++) done.push(S.addDays(longStart, i));
    // 11, 12, 13 октября — три пропуска подряд
    done.push(S.addDays(longStart, 13));
    done.push(S.addDays(longStart, 14));
    var rLong = S.analyze(habit(), marks(done), { start: longStart, today: longEnd });
    check('лучшая серия после обрыва', rLong.best, 10);
    check('текущая серия после обрыва', rLong.current, 2);

    // Периодичность по дням недели: пн/ср/пт
    var weekly = habit({ type: 'weekdays', days: [0, 2, 4] });
    var wStart = '2026-11-16'; // понедельник
    var wEnd = '2026-12-01';
    var due = S.dueDays(weekly, wStart, wEnd);
    check('по дням недели: количество дат', due.length, 7);
    check('по дням недели: суббота исключена', due.indexOf('2026-11-21'), -1);
    var wDone = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-25', '2026-11-27', '2026-11-30'];
    var rWeek = S.analyze(weekly, marks(wDone), { start: wStart, today: wEnd });
    check('по дням недели: один пропуск не рвёт серию', rWeek.current, 6);

    // Три пропуска именно по расписанию
    var rWeekBreak = S.analyze(weekly, marks(['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-30']), {
      start: wStart,
      today: wEnd
    });
    check('по дням недели: 3 пропуска рвут серию', rWeekBreak.current, 1);
    check('по дням недели: лучшая серия', rWeekBreak.best, 3);

    // N раз в неделю: 3 недели с недовыполнением рвут серию
    var times = habit({ type: 'times', timesPerWeek: 3 });
    var tDone = [
      '2026-11-02', '2026-11-03', '2026-11-04',
      '2026-11-10', '2026-11-12',
      '2026-11-17',
      '2026-12-01', '2026-12-02', '2026-12-03'
    ];
    var rTimes = S.analyze(times, marks(tDone), { start: '2026-11-02', today: '2026-12-03' });
    check('N раз в неделю: серия после 3 плохих недель (дни)', rTimes.current, 4);
    check('N раз в неделю: текущая серия в неделях', rTimes.currentWeeks, 1);
    check('N раз в неделю: лучшая серия в неделях', rTimes.bestWeeks, 1);

    // Процент за период
    var rRate = S.rate(habit(), marks(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']), 5, '2026-11-05');
    check('процент выполнения за 5 дней', rRate, 80);

    return results;
  }

  if (typeof module !== 'undefined' && module.exports) {
    if (require.main === module) {
      var res = run();
      res.forEach(function (r) {
        console.log((r.pass ? 'PASS' : 'FAIL') + ' — ' + r.name +
          (r.pass ? '' : ' (получено ' + JSON.stringify(r.actual) + ', ожидалось ' + JSON.stringify(r.expected) + ')'));
      });
      var failed = res.filter(function (r) { return !r.pass; }).length;
      console.log('\n' + (res.length - failed) + '/' + res.length + ' проверок пройдено.');
      if (failed) process.exitCode = 1;
    }
  }

  return { run: run };
});
