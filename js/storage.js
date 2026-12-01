/*
 * storage.js — localStorage и воспроизводимые демо-данные.
 * Зависит от window.Streaks (js/streaks.js).
 */
(function (root) {
  'use strict';
  var S = root.Streaks;
  var KEY = 'habit-tracker-prototype-v1';

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function defaultCategories() {
    return [
      { id: 'cat-health', name: 'Здоровье', color: '#1F7A63', icon: 'heart' },
      { id: 'cat-work', name: 'Работа', color: '#326A9E', icon: 'briefcase' },
      { id: 'cat-edu', name: 'Образование', color: '#12324A', icon: 'book' },
      { id: 'cat-sport', name: 'Спорт', color: '#9CC5B2', icon: 'dumbbell' },
      { id: 'cat-food', name: 'Питание', color: '#1F7A63', icon: 'apple' },
      { id: 'cat-home', name: 'Дом', color: '#326A9E', icon: 'home' },
      { id: 'cat-bad', name: 'Вредные привычки', color: '#5A6B7B', icon: 'ban' },
      { id: 'cat-creative', name: 'Творчество', color: '#9CC5B2', icon: 'pen' },
      { id: 'cat-sleep', name: 'Сон', color: '#12324A', icon: 'moon' }
    ];
  }

  function demoHabitDefs() {
    return [
      {
        id: 'h-morning', name: 'Утренняя зарядка', icon: 'activity', color: '#1F7A63',
        categoryId: 'cat-sport', schedule: { type: 'daily' },
        reminder: '07:00', goal: 15, unit: 'минуты', allowedSkips: 2,
        miss: [8, 9, 10, 33, 34, 35, 47, 48]
      },
      {
        id: 'h-read', name: 'Чтение 20 страниц', icon: 'book', color: '#326A9E',
        categoryId: 'cat-edu', schedule: { type: 'daily' },
        reminder: '21:30', goal: 20, unit: 'страницы', allowedSkips: 3,
        miss: [12, 13, 25, 26, 27, 50, 51]
      },
      {
        id: 'h-water', name: '8 стаканов воды', icon: 'drop', color: '#326A9E',
        categoryId: 'cat-health', schedule: { type: 'daily' },
        reminder: '12:00', goal: 8, unit: 'стаканы', allowedSkips: 4,
        miss: [5, 18, 19, 40, 41, 42]
      },
      {
        id: 'h-meditation', name: 'Медитация', icon: 'spark', color: '#1F7A63',
        categoryId: 'cat-health', schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4] },
        reminder: '08:30', goal: 10, unit: 'минуты', allowedSkips: 2,
        missScheduled: [18, 19, 20]
      },
      {
        id: 'h-pushups', name: 'Отжимания', icon: 'dumbbell', color: '#9CC5B2',
        categoryId: 'cat-sport', schedule: { type: 'times', timesPerWeek: 3 },
        reminder: '18:00', goal: 20, unit: 'раз', allowedSkips: 2,
        weakWeeks: [2, 3, 4, 7, 8, 9]
      },
      {
        id: 'h-sugar', name: 'Без сладкого', icon: 'ban', color: '#5A6B7B',
        categoryId: 'cat-food', schedule: { type: 'daily' },
        reminder: '20:00', goal: 1, unit: 'раз', allowedSkips: 1,
        miss: [30, 31, 32, 45, 46, 57, 58, 59]
      },
      {
        id: 'h-journal', name: 'Вечерний дневник', icon: 'pen', color: '#9CC5B2',
        categoryId: 'cat-creative', schedule: { type: 'weekdays', days: [0, 2, 4, 6] },
        reminder: '22:30', goal: 1, unit: 'раз', allowedSkips: 3,
        missScheduledTail: 2
      },
      {
        id: 'h-early', name: 'Подъём до 7:00', icon: 'sun', color: '#12324A',
        categoryId: 'cat-sleep', schedule: { type: 'daily' },
        reminder: '06:45', goal: 1, unit: 'раз', allowedSkips: 2,
        archived: true,
        miss: [20, 21, 22, 40, 41, 52, 53, 54, 55, 56]
      }
    ];
  }

  function buildMarks(today) {
    var start = S.addDays(today, -59);
    var marks = {};

    demoHabitDefs().forEach(function (def) {
      var habit = {
        id: def.id,
        goal: def.goal,
        schedule: def.schedule,
        createdAt: start
      };
      var days = S.dueDays(habit, start, today);
      var sortedScheduled = S.dueDays(
        { id: def.id, goal: def.goal, schedule: def.schedule }, start, today
      );
      var missedKeys = [];
      (def.miss || []).forEach(function (index) {
        var key = S.addDays(start, index);
        if (key <= today) missedKeys.push(key);
      });
      (def.missScheduled || []).forEach(function (pos) {
        if (sortedScheduled[pos]) missedKeys.push(sortedScheduled[pos]);
      });
      if (def.missScheduledTail) {
        var from = sortedScheduled.length - def.missScheduledTail - 3;
        for (var t = 0; t < 3 && from + t >= 0; t++) missedKeys.push(sortedScheduled[from + t]);
      }
      var missedSet = {};
      missedKeys.forEach(function (key) { missedSet[key] = true; });

      var bucket = {};
      days.forEach(function (key) {
        if (missedSet[key]) {
          // Частичное выполнение: тепловая карта показывает прогресс, серия — нет.
          if (def.goal > 1) bucket[key] = Math.max(1, Math.floor(def.goal * 0.4));
        } else {
          bucket[key] = def.goal;
        }
      });

      if (def.schedule.type === 'times' && def.weakWeeks) {
        var byWeek = {};
        days.forEach(function (key) {
          var wk = S.weekStart(key);
          if (!byWeek[wk]) byWeek[wk] = [];
          byWeek[wk].push(key);
        });
        var weeks = Object.keys(byWeek).sort();
        def.weakWeeks.forEach(function (index) {
          var weekKey = weeks[index];
          if (!weekKey) return;
          // Оставляем одну отметку: недели с недовыполнением.
          byWeek[weekKey].slice(1).forEach(function (key) { delete bucket[key]; });
        });
      }

      marks[def.id] = bucket;
    });
    return marks;
  }

  function seedDemo(prefs) {
    var today = S.dateKey(new Date());
    var start = S.addDays(today, -59);
    var habits = demoHabitDefs().map(function (def) {
      return {
        id: def.id,
        name: def.name,
        icon: def.icon,
        color: def.color,
        categoryId: def.categoryId,
        schedule: def.schedule,
        reminder: def.reminder,
        goal: def.goal,
        unit: def.unit,
        allowedSkips: def.allowedSkips,
        archived: !!def.archived,
        createdAt: start
      };
    });
    return {
      version: 1,
      session: true,
      user: {
        name: 'Демо-пользователь',
        login: 'demo@example.local',
        password: 'demo123',
        theme: (prefs && prefs.theme) || 'auto',
        nav: (prefs && prefs.nav) || 'sidebar',
        notifications: prefs ? prefs.notifications : true
      },
      categories: defaultCategories(),
      habits: habits,
      marks: buildMarks(today)
    };
  }

  function blankState() {
    return {
      version: 1,
      session: false,
      user: {
        name: '', login: '', password: '',
        theme: 'auto', nav: 'sidebar', notifications: false
      },
      categories: defaultCategories(),
      habits: [],
      marks: {}
    };
  }

  function normalize(data) {
    if (!data || typeof data !== 'object') return seedDemo();
    var base = blankState();
    data.user = Object.assign({}, base.user, data.user || {});
    data.habits = Array.isArray(data.habits) ? data.habits : [];
    data.categories = Array.isArray(data.categories) && data.categories.length ? data.categories : defaultCategories();
    data.marks = data.marks && typeof data.marks === 'object' ? data.marks : {};
    data.session = data.session !== false;
    return data;
  }

  var state = null;

  function load() {
    if (state) return state;
    try {
      var raw = root.localStorage.getItem(KEY);
      if (!raw) {
        state = seedDemo();
        save();
      } else {
        state = normalize(JSON.parse(raw));
      }
    } catch (e) {
      state = seedDemo();
    }
    return state;
  }

  function save() {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      // Приватный режим: прототип продолжает работать в памяти.
    }
  }

  function resetDemo() {
    var prev = load().user;
    state = seedDemo({ theme: prev.theme, nav: prev.nav, notifications: prev.notifications });
    save();
    return state;
  }

  function clearAll() {
    state = blankState();
    save();
    return state;
  }

  function setMark(habitId, day, value) {
    var data = load();
    if (!data.marks[habitId]) data.marks[habitId] = {};
    if (value <= 0) delete data.marks[habitId][day];
    else data.marks[habitId][day] = value;
    save();
  }

  function exportJson() {
    return JSON.stringify(load(), null, 2);
  }

  root.Store = {
    load: load,
    save: save,
    resetDemo: resetDemo,
    clearAll: clearAll,
    setMark: setMark,
    exportJson: exportJson,
    defaultCategories: defaultCategories,
    uid: uid,
    KEY: KEY
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
