/*
 * app.js — роутинг, экраны, формы и графики прототипа.
 * Без фреймворков и внешних библиотек.
 */
(function () {
  'use strict';

  var S = window.Streaks;
  var Store = window.Store;
  var doc = document;
  var root = doc.documentElement;

  var ICONS = ['activity', 'heart', 'book', 'drop', 'dumbbell', 'apple', 'sun', 'moon', 'pen', 'spark', 'briefcase', 'house', 'ban', 'target', 'clock', 'flame', 'check', 'list', 'home', 'grid'];
  var UNITS = ['раз', 'минуты', 'стаканы', 'страницы', 'километры', 'шаги'];
  var HABIT_KEYS = ['ink', 'pine', 'steel', 'sage', 'slate'];
  var HABIT_NAMES = {
    ink: 'Ink Blue', pine: 'Pine Green', steel: 'Steel Blue', sage: 'Sage', slate: 'Slate Gray'
  };
  var HABIT_NIGHT_NAMES = {
    ink: 'Cloud', pine: 'Neon Mint', steel: 'Sky', sage: 'Neon Mint', slate: 'Fog Gray'
  };
  var HABIT_PALETTE = HABIT_KEYS.map(function (key) {
    var day = getCssToken('--habit-' + key + '-day');
    var night = getCssToken('--habit-' + key + '-night');
    return { key: key, day: day, night: night, name: HABIT_NAMES[key], nightName: HABIT_NIGHT_NAMES[key] };
  });
  var COLORS = HABIT_PALETTE.map(function (c) { return c.day; });
  var WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var TODAY = S.dateKey(new Date());

  var ui = {
    habitFilter: 'active',
    calHabit: null,
    calMonth: TODAY.slice(0, 7),
    calDay: TODAY,
    statHabit: null,
    navOpen: false,
    collapsed: localStorage.getItem('habit-tracker-collapsed') === 'true'
  };
  var statsChartObserver = null;
  var statsResizeHandler = null;

  /* ------------------------------ Утилиты ------------------------------ */
  function state() { return Store.load(); }
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#i-' +
      (ICONS.indexOf(name) !== -1 || doc.getElementById('i-' + name) ? name : 'info') + '"></use></svg>';
  }
  function getCssToken(name) {
    try {
      return getComputedStyle(root).getPropertyValue(name).trim();
    } catch (e) {
      return '';
    }
  }
  function parseHex(value) {
    var hex = String(value || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(hex)) {
      return [
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16)
      ];
    }
    if (/^#[0-9a-f]{6}$/.test(hex)) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    return null;
  }
  function habitColorKey(value) {
    var needle = String(value || '').trim().toLowerCase();
    var direct = HABIT_PALETTE.filter(function (c) {
      return c.key === needle || c.day.toLowerCase() === needle || c.night.toLowerCase() === needle;
    })[0];
    if (direct) return direct.key;
    var rgb = parseHex(needle);
    if (!rgb) return HABIT_PALETTE[0].key;
    var best = HABIT_PALETTE[0];
    var bestDistance = Infinity;
    HABIT_PALETTE.forEach(function (c) {
      var candidate = parseHex(c.day);
      if (!candidate) return;
      var distance = Math.pow(rgb[0] - candidate[0], 2) + Math.pow(rgb[1] - candidate[1], 2) + Math.pow(rgb[2] - candidate[2], 2);
      if (distance < bestDistance) { best = c; bestDistance = distance; }
    });
    return best.key;
  }
  function colorVar(value) {
    return 'var(--habit-' + habitColorKey(value) + ')';
  }
  function colorName(value) {
    var key = habitColorKey(value);
    var found = HABIT_PALETTE.filter(function (c) { return c.key === key; })[0];
    if (!found) return HABIT_NAMES.ink;
    return effectiveTheme() === 'dark' ? found.nightName : found.name;
  }
  function colorIconStyle(value) {
    var cssColor = colorVar(value);
    return 'background:color-mix(in srgb, ' + cssColor + ' 14%, transparent);color:' + cssColor;
  }
  function brandMark() {
    return '<svg class="brand-mark" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true" focusable="false">' +
      '<rect class="logo-bg" width="64" height="64" rx="14"/>' +
      '<path class="logo-outline" d="M19.2 15.4 V48.6 H29.4 C51 48.6 51 15.4 29.4 15.4 Z"/>' +
      '<circle class="logo-dot" cx="35.8" cy="32" r="4.8"/></svg>';
  }
  function brandLockup() {
    return '<div class="brand">' + brandMark() +
      '<span class="brand-text"><span class="brand-name">DataBot Solutions</span><span class="brand-sub">Трекер привычек</span></span></div>';
  }
  function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function effectiveTheme() {
    var saved = state().user.theme;
    if (saved === 'light' || saved === 'dark') return saved;
    return systemPrefersDark() ? 'dark' : 'light';
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100; var b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }
  function num(n) { return new Intl.NumberFormat('ru-RU').format(n || 0); }
  function dateRu(key, withYear) {
    var d = S.parseKey(key);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + (withYear ? ' ' + d.getFullYear() : '');
  }
  function habitById(id) {
    return state().habits.filter(function (h) { return h.id === id; })[0] || null;
  }
  function categoryById(id) {
    return state().categories.filter(function (c) { return c.id === id; })[0] || null;
  }
  function activeHabits() {
    return state().habits.filter(function (h) { return !h.archived; });
  }
  function scheduleLabel(h) {
    var s = h.schedule || { type: 'daily' };
    if (s.type === 'daily') return 'Каждый день';
    if (s.type === 'weekdays') {
      return (s.days || []).slice().sort().map(function (d) { return WEEKDAYS[d]; }).join(', ');
    }
    return num(s.timesPerWeek) + ' ' + plural(s.timesPerWeek, 'раз', 'раза', 'раз') + ' в неделю';
  }
  function isDone(h, day) { return S.doneOn(h, state().marks, day); }
  function value(h, day) { return S.valueOn(h, state().marks, day); }
  function streak(h) { return S.analyze(h, state().marks, { start: h.createdAt, today: TODAY }); }
  function dueToday() {
    return activeHabits().filter(function (h) { return S.isScheduled(h, TODAY); });
  }
  function doneCount(list, day) {
    return list.filter(function (h) { return S.isScheduled(h, day) && isDone(h, day); }).length;
  }
  function go(hash) { location.hash = hash; }

  function toast(message, type) {
    var box = doc.getElementById('toasts');
    var el = doc.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = icon(type === 'danger' ? 'info' : 'check') + '<span class="wrap-anywhere">' + esc(message) + '</span>';
    box.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(function () { el.remove(); }, 220);
    }, 3600);
  }

  /* ------------------------------ Роутинг ------------------------------ */
  function route() {
    var raw = (location.hash || '#/').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    return { path: '/' + parts.join('/'), parts: parts };
  }
  function isPublic(r) {
    return r.path === '/' || r.path === '/register' || r.path === '/login' || r.path === '/forgot';
  }
  function titleFor(r) {
    var p = r.parts;
    if (r.path === '/') return { eyebrow: 'DataBot Solutions', title: 'Трекер привычек' };
    if (p[0] === 'register') return { eyebrow: 'Начало', title: 'Регистрация' };
    if (p[0] === 'login') return { eyebrow: 'Начало', title: 'Вход' };
    if (p[0] === 'forgot') return { eyebrow: 'Начало', title: 'Восстановление пароля' };
    if (p[0] === 'today') return { eyebrow: 'Главное', title: 'Сегодня' };
    if (p[0] === 'habits') return { eyebrow: 'Управление', title: 'Привычки' };
    if (p[0] === 'habit' && p[2] === 'edit') return { eyebrow: 'Привычки', title: 'Редактирование привычки' };
    if (p[0] === 'habit' && p[2] === 'stats') return { eyebrow: 'Аналитика', title: 'Статистика привычки' };
    if (p[0] === 'habit' && p[1] === 'new') return { eyebrow: 'Привычки', title: 'Новая привычка' };
    if (p[0] === 'categories') return { eyebrow: 'Управление', title: 'Категории' };
    if (p[0] === 'category') return { eyebrow: 'Категории', title: p[1] === 'new' ? 'Новая категория' : 'Редактирование категории' };
    if (p[0] === 'calendar') return { eyebrow: 'История', title: 'Календарь и история' };
    if (p[0] === 'stats') return { eyebrow: 'Аналитика', title: 'Общая статистика' };
    if (p[0] === 'settings') return { eyebrow: 'Аккаунт', title: 'Профиль и настройки' };
    return { eyebrow: 'Ошибка', title: 'Страница не найдена' };
  }

  var NAV = [
    { href: '#/today', label: 'Сегодня', icon: 'home' },
    { href: '#/habits', label: 'Привычки', icon: 'list' },
    { href: '#/categories', label: 'Категории', icon: 'grid' },
    { href: '#/calendar', label: 'Календарь', icon: 'calendar' },
    { href: '#/stats', label: 'Статистика', icon: 'chart' },
    { href: '#/settings', label: 'Настройки', icon: 'settings' }
  ];
  var PUBLIC_NAV = [
    { href: '#/', label: 'Главная', icon: 'home' },
    { href: '#/login', label: 'Войти', icon: 'user' },
    { href: '#/register', label: 'Регистрация', icon: 'plus' }
  ];
  var BOTTOM_NAV = [
    { href: '#/today', label: 'Сегодня', icon: 'home' },
    { href: '#/habits', label: 'Привычки', icon: 'list' },
    { href: '#/calendar', label: 'Календарь', icon: 'calendar' },
    { href: '#/stats', label: 'Статистика', icon: 'chart' },
    { href: '#/settings', label: 'Ещё', icon: 'menu' }
  ];

  function applyPrefs() {
    var u = state().user;
    root.dataset.theme = effectiveTheme();
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.dataset.theme === 'dark' ? '#0D1B26' : '#EDF2F5');
    root.dataset.nav = u.nav === 'bottom' ? 'bottom' : 'sidebar';
    root.dataset.navOpen = String(!!ui.navOpen);
    root.dataset.sidebarCollapsed = String(!!ui.collapsed);
  }

  function renderShell(r) {
    applyPrefs();
    var title = titleFor(r);
    var u = state().user;
    var nav = isPublic(r) ? PUBLIC_NAV : NAV;
    var activePath = '/' + r.parts.join('/');

    doc.getElementById('sidebar').innerHTML = brandLockup() +
      '<div class="nav-group-label">Меню</div>' +
      nav.map(function (item) {
        var active = item.href.slice(1) === activePath ||
          (item.href === '#/habits' && (r.parts[0] === 'habit')) ||
          (item.href === '#/categories' && r.parts[0] === 'category');
        return '<a class="nav-link ' + (active ? 'active' : '') + '" href="' + item.href + '">' +
          icon(item.icon) + '<span class="nav-label">' + item.label + '</span></a>';
      }).join('') +
      '<div class="sidebar-footer"><div class="sidebar-hint">Демо-режим. Данные хранятся только в этом браузере.</div></div>';

    doc.getElementById('topbar').innerHTML =
      '<button class="icon-btn burger" type="button" data-action="toggle-menu" aria-label="Меню">' + icon('burger') + '</button>' +
      '<div class="topbar-title"><span class="eyebrow">' + esc(title.eyebrow) + '</span><strong>' + esc(title.title) + '</strong></div>' +
      '<div class="topbar-actions">' +
        '<button class="icon-btn" type="button" data-action="toggle-theme" aria-label="Переключить тему">' +
          icon(effectiveTheme() === 'dark' ? 'sun' : 'moon') + '</button>' +
        '<a class="avatar" href="' + (state().session && !isPublic(r) ? '#/settings' : '#/login') + '" aria-label="Профиль">' +
          esc((u.name || 'Д').trim().slice(0, 1).toUpperCase()) + '</a>' +
      '</div>';

    doc.getElementById('bottomNav').innerHTML = BOTTOM_NAV.map(function (item) {
      var active = item.href.slice(1) === activePath ||
        (item.href === '#/habits' && r.parts[0] === 'habit') ||
        (item.href === '#/settings' && r.parts[0] === 'settings');
      return '<a class="bottom-link ' + (active ? 'active' : '') + '" href="' + item.href + '">' +
        icon(item.icon) + '<span>' + item.label + '</span></a>';
    }).join('');
  }

  function render() {
    var r = route();
    renderShell(r);
    var view = doc.getElementById('view');
    var html;

    if (r.path === '/') html = screenLanding();
    else if (r.path === '/register') html = screenRegister();
    else if (r.path === '/login') html = screenLogin('');
    else if (r.path === '/forgot') html = screenForgot();
    else if (!state().session) html = screenLogin('Войдите, чтобы открыть этот экран. Демо-вход доступен без пароля.');
    else if (r.path === '/today') html = screenToday();
    else if (r.path === '/habits') html = screenHabits();
    else if (r.path === '/habit/new') html = screenHabitForm(null);
    else if (r.parts[0] === 'habit' && r.parts[2] === 'edit') {
      var h = habitById(r.parts[1]);
      html = h ? screenHabitForm(h) : screenNotFound();
    } else if (r.parts[0] === 'habit' && r.parts[2] === 'stats') {
      var hs = habitById(r.parts[1]);
      html = hs ? screenHabitStats(hs) : screenNotFound();
    } else if (r.path === '/categories') html = screenCategories();
    else if (r.path === '/category/new') html = screenCategoryForm(null);
    else if (r.parts[0] === 'category' && r.parts[1]) {
      var c = categoryById(r.parts[1]);
      html = c ? screenCategoryForm(c) : screenNotFound();
    } else if (r.path === '/calendar') html = screenCalendar();
    else if (r.path === '/stats') html = screenOverallStats();
    else if (r.path === '/settings') html = screenSettings();
    else html = screenNotFound();

    view.classList.toggle('view-stats', r.path === '/stats');
    view.innerHTML = html;

    if (statsChartObserver) {
      statsChartObserver.disconnect();
      statsChartObserver = null;
    }
    if (statsResizeHandler) {
      window.removeEventListener('resize', statsResizeHandler);
      statsResizeHandler = null;
    }
    if (r.path === '/stats' && state().session) setupStatsChart();
  }

  /* --------------------------- Общие блоки --------------------------- */
  function sectionHead(title, subtitle, action) {
    return '<div class="section-head"><div><h2 class="mb-0">' + esc(title) + '</h2>' +
      (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
      (action || '') + '</div>';
  }
  function statCard(label, value, iconName, tone) {
    return '<div class="card"><div class="row-flex"><div class="habit-icon" style="background:var(--cta-soft);color:var(--cta)">' +
      icon(iconName) + '</div><div class="spacer"></div></div>' +
      '<div class="stat-value">' + value + '</div><div class="stat-label">' + esc(label) + '</div>' +
      (tone ? '<div class="mt-0 small muted">' + tone + '</div>' : '') + '</div>';
  }
  function habitIcon(h) {
    return '<span class="habit-icon" style="' + colorIconStyle(h.color) + '">' + icon(h.icon) + '</span>';
  }
  function categoryIcon(c) {
    return '<span class="habit-icon" style="' + colorIconStyle(c.color) + '">' + icon(c.icon) + '</span>';
  }
  function scheduleOptions(selected) {
    return [['daily', 'Ежедневно'], ['weekdays', 'По дням недели'], ['times', 'N раз в неделю']]
      .map(function (o) { return '<option value="' + o[0] + '" ' + (selected === o[0] ? 'selected' : '') + '>' + o[1] + '</option>'; }).join('');
  }
  function unitOptions(selected) {
    var all = UNITS.concat(selected && UNITS.indexOf(selected) === -1 ? [selected] : []);
    return all.map(function (u) { return '<option value="' + esc(u) + '" ' + (selected === u ? 'selected' : '') + '>' + esc(u) + '</option>'; }).join('') +
      '<option value="__custom__" ' + (selected && UNITS.indexOf(selected) === -1 ? '' : '') + '>Своё значение…</option>';
  }
  function iconOptions(selected) {
    return ICONS.map(function (name) {
      return '<label class="btn sm ' + (selected === name ? 'primary' : '') + '" style="padding:8px" title="' + esc(name) + '">' +
        '<input type="radio" name="icon" value="' + esc(name) + '" ' + (selected === name ? 'checked' : '') + ' hidden>' + icon(name) + '</label>';
    }).join('');
  }
  function colorOptions(selected) {
    var selectedKey = habitColorKey(selected);
    return HABIT_PALETTE.map(function (c) {
      var label = effectiveTheme() === 'dark' ? c.nightName : c.name;
      return '<label title="' + esc(label) + '" style="cursor:pointer">' +
        '<input type="radio" name="color" value="' + esc(c.day) + '" ' + (c.key === selectedKey ? 'checked' : '') + ' hidden>' +
        '<span class="dot" style="width:28px;height:28px;background:' + colorVar(c.day) + ';outline:' +
        (c.key === selectedKey ? '3px solid var(--text)' : '1px solid var(--border)') + ';outline-offset:2px;display:block"></span></label>';
    }).join('');
  }
  function habitSelect(selectedId, includeArchived, context) {
    var list = state().habits.filter(function (h) { return includeArchived || !h.archived; });
    var id = 'select-' + (context || 'habit');
    if (!list.length) return '<select class="select" disabled><option>Нет привычек</option></select>';
    return '<select class="select" id="' + id + '" name="habitId" data-habit-select="' + (context || '') + '">' + list.map(function (h) {
      return '<option value="' + esc(h.id) + '" ' + (h.id === selectedId ? 'selected' : '') + '>' + esc(h.name) + '</option>';
    }).join('') + '</select>';
  }

  /* ------------------------------ Screen 1 ------------------------------ */
  function screenLanding() {
    var d = dueToday();
    var done = doneCount(d, TODAY);
    var demo = state().habits.slice(0, 4);
    return '<div class="stack" style="gap:34px">' +
      '<section class="hero">' +
        '<span class="chip primary">' + icon('spark', 'sm') + ' Прототип на тестовых данных</span>' +
        '<h1 style="margin-top:16px">Привычки, которые видно. Прогресс, который хочется продолжать.</h1>' +
        '<p>Отмечайте выполнения, смотрите серии и календарь, исправляйте прошлые дни и понимаете, сколько пользы уже принесли привычки.</p>' +
        '<div class="row-flex"><a class="btn primary" href="#/register">' + icon('arrow') + ' Начать бесплатно</a>' +
        '<a class="btn" href="#/today">' + icon('check') + ' Открыть демо-дашборд</a></div>' +
      '</section>' +

      '<section class="section">' + sectionHead('Как это работает', 'Три шага от идеи до устойчивой привычки') +
        '<div class="grid cols-3">' +
          '<div class="card step-card"><div class="step-num">1</div><h3>Создайте привычку</h3><p class="muted mb-0">Название, иконка, категория, периодичность, цель и единица измерения.</p></div>' +
          '<div class="card step-card"><div class="step-num">2</div><h3>Отмечайте каждый день</h3><p class="muted mb-0">Чекбокс на дашборде, быстрое добавление или исправление в календаре.</p></div>' +
          '<div class="card step-card"><div class="step-num">3</div><h3>Следите за серией</h3><p class="muted mb-0">1–2 пропуска не рвут серию, 3 пропуска подряд — обрыв. Всё видно в статистике.</p></div>' +
        '</div></section>' +

      '<section class="section">' + sectionHead('Преимущества', 'То, что помогает не сбиться') +
        '<div class="grid cols-4">' +
          '<div class="card benefit-card">' + icon('flame') + '<h3 style="margin:10px 0 6px">Серии с поправкой</h3><p class="muted small mb-0">Два пропуска прощаются, три — честно обрывают серию.</p></div>' +
          '<div class="card benefit-card">' + icon('calendar') + '<h3 style="margin:10px 0 6px">История и календарь</h3><p class="muted small mb-0">Тепловая карта и редактирование отметок за прошлые дни.</p></div>' +
          '<div class="card benefit-card">' + icon('target') + '<h3 style="margin:10px 0 6px">Польза в цифрах</h3><p class="muted small mb-0">Страницы, минуты и стаканы превращаются в понятные тексты.</p></div>' +
          '<div class="card benefit-card">' + icon('shield') + '<h3 style="margin:10px 0 6px">Только у вас</h3><p class="muted small mb-0">Данные хранятся в localStorage браузера, без серверов и сервисов.</p></div>' +
        '</div></section>' +

      '<section class="section">' + sectionHead('Пример дашборда', 'Как выглядит «Сегодня» с демо-данными',
        '<a class="btn soft" href="#/today">Открыть полностью ' + icon('arrow', 'sm') + '</a>') +
        '<div class="grid cols-2"><div class="mock-dashboard">' +
          '<div class="row-flex"><strong>Сегодня, ' + dateRu(TODAY) + '</strong><span class="spacer"></span><span class="chip primary">' + done + ' из ' + d.length + '</span></div>' +
          demo.map(function (h) {
            var v = value(h, TODAY); var p = Math.min(100, Math.round(v / h.goal * 100));
            return '<div class="mock-row">' + habitIcon(h) + '<span class="ellipsis">' + esc(h.name) + '</span>' +
              '<span class="mock-bar"><span style="width:' + p + '%"></span></span><span class="small muted">' + v + '/' + h.goal + '</span></div>';
          }).join('') +
        '</div>' +
        '<div class="card"><h3 class="mt-0">Главное за 30 дней</h3>' +
          '<div class="grid cols-2">' + statCard('Выполнено отметок', num(state().habits.reduce(function (acc, h) {
            return acc + Object.keys(state().marks[h.id] || {}).filter(function (k) { return isDone(h, k); }).length;
          }, 0)), 'check') + statCard('Привычек в работе', num(d.length), 'list') + '</div>' +
        '</div></div></section>' +

      '<section class="card center"><h2>Готовы попробовать?</h2><p class="muted">Демо-данные уже загружены — можно сразу открывать дашборд.</p>' +
        '<a class="btn primary" href="#/today">Перейти к дашборду ' + icon('arrow', 'sm') + '</a></section>' +
      '<footer class="site-footer">' + brandMark() +
        '<strong>DataBot Solutions</strong><span>Интеллектуальные боты и аналитика</span>' +
        '<span class="spacer"></span><span>DataBot Solutions · Трекер привычек</span></footer>' +
    '</div>';
  }

  /* ---------------------------- Screens 2–4 ---------------------------- */
  function authShell(content) {
    return '<div class="auth-wrap"><div class="card auth-card">' +
      brandLockup() +
      '<div class="brand-slogan">Интеллектуальные боты и аналитика</div>' + content +
      '</div></div>';
  }
  function screenRegister() {
    return authShell('<h1>Создать аккаунт</h1><p class="subtitle">Имитация регистрации — данные останутся в этом браузере.</p>' +
      '<form data-form="register" class="stack">' +
        '<div class="field"><label for="reg-name">Имя</label><input class="input" id="reg-name" name="name" placeholder="Как к вам обращаться" required></div>' +
        '<div class="field"><label for="reg-login">Логин / e-mail</label><input class="input" id="reg-login" name="login" type="email" placeholder="demo@example.local" required></div>' +
        '<div class="field"><label for="reg-pass">Пароль</label><input class="input" id="reg-pass" name="password" type="password" minlength="4" placeholder="Не менее 4 символов" required></div>' +
        '<div class="field"><label for="reg-pass2">Повторите пароль</label><input class="input" id="reg-pass2" name="password2" type="password" minlength="4" required></div>' +
        '<button class="btn primary block" type="submit">Зарегистрироваться</button>' +
      '</form><p class="center small muted" style="margin:16px 0 0">Уже есть аккаунт? <a href="#/login">Войти</a></p>');
  }
  function screenLogin(notice) {
    return authShell('<h1>С возвращением</h1><p class="subtitle">Вход имитируется: подойдут любые логин и пароль.</p>' +
      (notice ? '<div class="demo-hint wrap-anywhere">' + esc(notice) + '</div>' : '') +
      '<div class="demo-hint">Демо: <strong>demo@example.local</strong> / <strong>demo123</strong></div>' +
      '<form data-form="login" class="stack">' +
        '<div class="field"><label for="login-login">Логин / e-mail</label><input class="input" id="login-login" name="login" value="demo@example.local" required></div>' +
        '<div class="field"><label for="login-pass">Пароль</label><input class="input" id="login-pass" name="password" type="password" value="demo123" required></div>' +
        '<button class="btn primary block" type="submit">Войти в демо</button>' +
      '</form><p class="center small muted" style="margin:16px 0 0"><a href="#/forgot">Забыли пароль?</a> · <a href="#/register">Регистрация</a></p>');
  }
  function screenForgot() {
    return authShell('<h1>Восстановление пароля</h1><p class="subtitle">Это демонстрация: письмо никуда не отправляется.</p>' +
      '<form data-form="forgot" class="stack">' +
        '<div class="field"><label for="forgot-email">E-mail</label><input class="input" id="forgot-email" name="email" type="email" value="demo@example.local" required></div>' +
        '<button class="btn primary block" type="submit">Показать, что было бы отправлено</button>' +
      '</form><p class="center small muted" style="margin:16px 0 0"><a href="#/login">Вернуться ко входу</a></p>');
  }

  /* ------------------------------ Screen 5 ------------------------------ */
  function benefitFacts() {
    var keys = [];
    for (var i = 29; i >= 0; i--) keys.push(S.addDays(TODAY, -i));
    var sums = { 'страницы': 0, 'минуты': 0, 'стаканы': 0, 'раз': 0, 'шаги': 0, 'километры': 0 };
    state().habits.forEach(function (h) {
      keys.forEach(function (k) {
        var v = value(h, k);
        if (sums[h.unit] != null) sums[h.unit] += v;
      });
    });
    var books = Math.round(sums['страницы'] / 250 * 10) / 10;
    var liters = Math.round(sums['стаканы'] * 0.25 * 10) / 10;
    var hours = Math.round(sums['минуты'] / 60 * 10) / 10;
    return [
      { icon: 'book', text: 'Прочитали ' + num(sums['страницы']) + ' страниц — это около ' + books + ' ' + plural(books, 'книги', 'книг', 'книг') + '.' },
      { icon: 'drop', text: 'Выпили ' + num(sums['стаканы']) + ' стаканов воды ≈ ' + liters + ' л.' },
      { icon: 'clock', text: 'Уделили ' + num(sums['минуты']) + ' минут полезным привычкам — ' + hours + ' ' + plural(hours, 'час', 'часа', 'часов') + '.' },
      { icon: 'target', text: 'Сделали ' + num(sums['раз']) + ' отметок-выполнений за 30 дней.' }
    ];
  }
  function screenToday() {
    var u = state().user;
    var hour = new Date().getHours();
    var hello = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
    var list = activeHabits();
    var due = dueToday();
    var done = doneCount(due, TODAY);
    var yest = S.addDays(TODAY, -1);
    var doneY = doneCount(due, yest);
    var diff = done - doneY;
    var pct = due.length ? Math.round(done / due.length * 100) : 0;
    var yesterdayPhrase = diff > 0
      ? 'Сегодня на ' + diff + ' ' + plural(diff, 'привычку', 'привычки', 'привычек') + ' больше, чем вчера. Так держать!'
      : diff === 0 ? 'Сегодня столько же, сколько вчера: ' + done + '. Ровный ритм — тоже результат.'
      : 'Вчера было на ' + (-diff) + ' больше. Сегодня можно догнать.';

    var habitRows = list.map(function (h) {
      var scheduled = S.isScheduled(h, TODAY);
      var v = value(h, TODAY);
      var complete = isDone(h, TODAY);
      var past = [1, 2, 3].map(function (n) {
        var key = S.addDays(TODAY, -n);
        var active = S.isScheduled(h, key);
        return '<button class="mini-day ' + (active && isDone(h, key) ? 'done' : '') + '" type="button" ' +
          (active ? 'data-action="toggle-habit" data-id="' + esc(h.id) + '" data-day="' + key + '"' : 'disabled title="Не по расписанию"') +
          ' aria-label="Изменить отметку ' + dateRu(key) + '">' + S.parseKey(key).getDate() + '</button>';
      }).join('');
      return '<div class="habit-item">' + habitIcon(h) +
        '<div class="habit-main"><div class="habit-name wrap-anywhere">' + esc(h.name) + '</div>' +
        '<div class="habit-meta"><span>' + esc(scheduleLabel(h)) + '</span><span>Цель: ' + h.goal + ' ' + esc(h.unit) + '</span>' +
        (scheduled ? '' : '<span class="chip warn">Не по расписанию сегодня</span>') + '</div></div>' +
        '<div class="qty">' + v + '/' + h.goal + '</div>' +
        '<button class="check ' + (complete ? 'done' : '') + '" type="button" data-action="toggle-habit" data-id="' + esc(h.id) + '" data-day="' + TODAY + '" ' +
        (scheduled ? '' : 'disabled') + ' aria-label="Отметить «' + esc(h.name) + '»">' + icon('check') + '</button>' +
        '<div class="mini-days">' + past + '</div>' +
        '<button class="icon-btn" type="button" data-action="quick-one" data-id="' + esc(h.id) + '" title="Быстро добавить 1 ' + esc(h.unit) + '">' + icon('plus', 'sm') + '</button>' +
      '</div>';
    }).join('');

    return '<div class="stack">' +
      '<div class="hero"><span class="chip primary">' + icon('calendar', 'sm') + ' ' + dateRu(TODAY, true) + '</span>' +
        '<h1 style="margin-top:14px">' + esc(hello) + ', ' + esc(u.name || 'друг') + '!</h1>' +
        '<p>Вот что уже сделано сегодня. Маленькие шаги складываются в устойчивые привычки.</p>' +
        '<div class="row-flex"><a class="btn primary" href="#/habits">' + icon('plus') + ' Новая привычка</a>' +
        '<a class="btn" href="#/calendar">Исправить прошлые отметки</a></div></div>' +

      '<div class="grid cols-3">' +
        '<div class="card"><div class="stat-label">Прогресс дня</div><div class="stat-value">' + done + ' <span class="muted" style="font-size:20px">из ' + due.length + '</span></div>' +
          '<div class="progress" style="margin:12px 0 8px"><span style="width:' + pct + '%"></span></div><div class="small muted">' + pct + '% запланированного выполнено</div></div>' +
        statCard('Лучшая серия', num(Math.max.apply(null, [0].concat(list.map(function (h) { return streak(h).best; })))), 'flame') +
        statCard('В работе', num(list.length) + ' ' + plural(list.length, 'привычка', 'привычки', 'привычек'), 'list') +
      '</div>' +

      '<div class="grid cols-2">' +
        '<section class="card">' + sectionHead('Привычки на сегодня', 'Отмечайте выполнение или прошлые дни') +
          (list.length ? habitRows : emptyState('Привычек пока нет', 'Создайте первую привычку, чтобы начать трек.', '#/habit/new')) + '</section>' +
        '<div class="stack">' +
          '<section class="card">' + sectionHead('Быстрое добавление', 'Добавьте значение к сегодняшней отметке') +
            '<form data-form="quick-add" class="stack"><div class="field"><label for="select-quick">Привычка</label>' + habitSelect(ui.quickHabit || (list[0] && list[0].id), false, 'quick') + '</div>' +
            '<div class="form-grid"><div class="field"><label for="quick-amount">Количество</label><input class="input" id="quick-amount" name="amount" type="number" min="1" step="1" value="1" required></div>' +
            '<div class="field"><label>&nbsp;</label><button class="btn primary" type="submit">' + icon('plus', 'sm') + ' Добавить</button></div></div></form></section>' +
          '<section class="card">' + sectionHead('Лучше, чем вчера', 'Сравнение выполненных привычек') +
            '<div class="row-flex"><span class="chip ok">' + done + ' сегодня</span><span class="muted">против</span><span class="chip">' + doneY + ' вчера</span></div>' +
            '<p class="mt-0" style="margin-top:12px">' + esc(yesterdayPhrase) + '</p></section>' +
          '<section class="card">' + sectionHead('Статистика в виде пользы', 'Фиксированные формулы с вашими числами') +
            '<div class="stack">' + benefitFacts().map(function (f) {
              return '<div class="row-flex no-wrap"><span class="habit-icon" style="width:34px;height:34px;background:var(--cta-soft);color:var(--cta)">' + icon(f.icon, 'sm') + '</span>' +
                '<span class="small wrap-anywhere">' + esc(f.text) + '</span></div>';
            }).join('') + '</div></section>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function emptyState(title, text, href) {
    return '<div class="empty">' + icon('info') + '<h3>' + esc(title) + '</h3><p class="muted">' + esc(text) + '</p>' +
      (href ? '<a class="btn soft" href="' + href + '">Создать</a>' : '') + '</div>';
  }

  /* ------------------------------ Screen 6 ------------------------------ */
  function screenHabits() {
    var filter = ui.habitFilter;
    var list = state().habits.filter(function (h) { return filter === 'active' ? !h.archived : !!h.archived; });
    var rows = list.map(function (h) {
      var st = streak(h);
      var missed = S.missedInMonth(h, state().marks, TODAY);
      var over = missed > h.allowedSkips;
      var cat = categoryById(h.categoryId);
      return '<tr>' +
        '<td data-label="Привычка"><div class="row-flex no-wrap">' + habitIcon(h) + '<div class="ellipsis"><strong class="wrap-anywhere">' + esc(h.name) + '</strong>' +
          '<div class="small muted">' + esc(scheduleLabel(h)) + ' · ' + h.goal + ' ' + esc(h.unit) + '</div></div></div></td>' +
        '<td data-label="Категория"><span class="chip">' + (cat ? esc(cat.name) : 'Без категории') + '</span></td>' +
        '<td data-label="Серия"><span class="chip ok">' + icon('flame', 'sm') + ' ' + st.current + (h.schedule.type === 'times' ? ' нед.' : ' дн.') +
          ' · лучш. ' + (h.schedule.type === 'times' ? st.bestWeeks : st.best) + '</span></td>' +
        '<td data-label="Пропуски"><span class="chip ' + (over ? 'danger' : '') + '">' + missed + ' / ' + h.allowedSkips + ' в месяц</span></td>' +
        '<td data-label="Действия"><div class="table-actions">' +
          '<a class="icon-btn" href="#/habit/' + esc(h.id) + '/stats" title="Статистика">' + icon('chart', 'sm') + '</a>' +
          '<a class="icon-btn" href="#/habit/' + esc(h.id) + '/edit" title="Редактировать">' + icon('edit', 'sm') + '</a>' +
          '<button class="icon-btn" type="button" data-action="archive-habit" data-id="' + esc(h.id) + '" title="' + (h.archived ? 'Вернуть из архива' : 'В архив') + '">' + icon('archive', 'sm') + '</button>' +
          '<button class="icon-btn danger" type="button" data-action="delete-habit" data-id="' + esc(h.id) + '" title="Удалить">' + icon('trash', 'sm') + '</button>' +
        '</div></td></tr>';
    }).join('');

    return '<div class="stack">' + sectionHead('Все привычки', 'Серия, пропуски и управление',
      '<a class="btn primary" href="#/habit/new">' + icon('plus', 'sm') + ' Создать привычку</a>') +
      '<div class="segmented"><button type="button" class="' + (filter === 'active' ? 'active' : '') + '" data-action="filter-habits" data-filter="active">Активные (' + activeHabits().length + ')</button>' +
      '<button type="button" class="' + (filter === 'archive' ? 'active' : '') + '" data-action="filter-habits" data-filter="archive">Архив (' + state().habits.filter(function (h) { return h.archived; }).length + ')</button></div>' +
      '<div class="card">' + (list.length
        ? '<table class="table"><thead><tr><th>Привычка</th><th>Категория</th><th>Серия</th><th>Пропуски</th><th style="text-align:right">Действия</th></tr></thead><tbody>' + rows + '</tbody></table>'
        : emptyState(filter === 'active' ? 'Активных привычек нет' : 'Архив пуст', 'Здесь появятся привычки после создания или архивации.', '#/habit/new')) + '</div>' +
    '</div>';
  }

  /* --------------------------- Screens 7–8 --------------------------- */
  function screenHabitForm(habit) {
    var isNew = !habit;
    var h = habit || {
      id: '', name: '', icon: 'activity', color: COLORS[0],
      categoryId: state().categories[0] && state().categories[0].id,
      schedule: { type: 'daily', days: [0, 1, 2, 3, 4], timesPerWeek: 3 },
      reminder: '09:00', goal: 1, unit: UNITS[0], allowedSkips: 2
    };
    var s = h.schedule;
    var customUnit = UNITS.indexOf(h.unit) === -1;
    return '<div class="stack">' + sectionHead(isNew ? 'Новая привычка' : 'Редактирование привычки', 'Все поля сохраняются локально') +
      '<form data-form="habit-form" data-id="' + esc(h.id) + '" class="card stack">' +
        '<input type="hidden" name="id" value="' + esc(h.id) + '">' +
        '<div class="form-grid">' +
          '<div class="field full"><label for="h-name">Название</label><input class="input" id="h-name" name="name" value="' + esc(h.name) + '" placeholder="Например, утренняя зарядка" required></div>' +
          '<div class="field"><label>Иконка</label><div class="row-flex">' + iconOptions(h.icon) + '</div></div>' +
          '<div class="field"><label>Цвет</label><div class="row-flex">' + colorOptions(h.color) + '</div></div>' +
          '<div class="field"><label for="h-cat">Категория</label><select class="select" id="h-cat" name="categoryId">' +
            state().categories.map(function (c) { return '<option value="' + esc(c.id) + '" ' + (c.id === h.categoryId ? 'selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="h-type">Периодичность</label><select class="select" id="h-type" name="scheduleType">' + scheduleOptions(s.type) + '</select></div>' +
          '<div class="field weekdays-block" ' + (s.type === 'weekdays' ? '' : 'hidden') + '><label>Дни недели</label><div class="row-flex">' +
            WEEKDAYS.map(function (w, i) { return '<label class="chip"><input type="checkbox" name="day" value="' + i + '" ' + ((s.days || []).indexOf(i) !== -1 ? 'checked' : '') + '> ' + w + '</label>'; }).join('') +
            '</div><span class="hint">Хотя бы один день</span></div>' +
          '<div class="field times-block" ' + (s.type === 'times' ? '' : 'hidden') + '><label for="h-times">Раз в неделю</label><input class="input" id="h-times" name="timesPerWeek" type="number" min="1" max="7" value="' + (s.timesPerWeek || 3) + '"></div>' +
          '<div class="field"><label for="h-reminder">Время напоминания</label><input class="input" id="h-reminder" name="reminder" type="time" value="' + esc(h.reminder) + '"></div>' +
          '<div class="field"><label for="h-goal">Цель</label><input class="input" id="h-goal" name="goal" type="number" min="1" step="1" value="' + esc(h.goal) + '" required></div>' +
          '<div class="field"><label for="h-unit">Единица</label><select class="select" id="h-unit" name="unit">' + unitOptions(h.unit) + '</select></div>' +
          '<div class="field custom-unit" ' + (customUnit ? '' : 'hidden') + '><label for="h-custom-unit">Своя единица</label><input class="input" id="h-custom-unit" name="customUnit" value="' + (customUnit ? esc(h.unit) : '') + '" placeholder="например, подходы"></div>' +
          '<div class="field"><label for="h-skips">Допустимые пропуски в месяц</label><input class="input" id="h-skips" name="allowedSkips" type="number" min="0" max="31" value="' + esc(h.allowedSkips) + '"></div>' +
        '</div>' +
        '<div class="demo-hint">Правило серии: 1–2 пропуска подряд не рвут серию, 3 — рвут. Для «N раз в неделю» серия считается неделями.</div>' +
        '<div class="form-actions"><button class="btn primary" type="submit">' + (isNew ? 'Создать привычку' : 'Сохранить изменения') + '</button>' +
        '<a class="btn" href="#/habits">Отмена</a></div>' +
      '</form></div>';
  }

  /* -------------------------- Screens 9–10 -------------------------- */
  function screenCategories() {
    var rows = state().categories.map(function (c) {
      var count = state().habits.filter(function (h) { return h.categoryId === c.id; }).length;
      return '<tr><td data-label="Категория"><div class="row-flex no-wrap">' + categoryIcon(c) +
        '<strong>' + esc(c.name) + '</strong></div></td>' +
        '<td data-label="Цвет"><span class="dot" style="background:' + colorVar(c.color) + ';display:inline-block"></span> <span class="small muted">' + esc(colorName(c.color)) + '</span></td>' +
        '<td data-label="Привычек"><span class="chip">' + count + '</span></td>' +
        '<td data-label="Действия"><div class="table-actions">' +
          '<a class="icon-btn" href="#/category/' + esc(c.id) + '/edit" title="Редактировать">' + icon('edit', 'sm') + '</a>' +
          '<button class="icon-btn danger" type="button" data-action="delete-category" data-id="' + esc(c.id) + '" title="Удалить">' + icon('trash', 'sm') + '</button>' +
        '</div></td></tr>';
    }).join('');
    return '<div class="stack">' + sectionHead('Категории', 'По умолчанию созданы 9 категорий',
      '<a class="btn primary" href="#/category/new">' + icon('plus', 'sm') + ' Новая категория</a>') +
      '<div class="card">' + (state().categories.length
        ? '<table class="table"><thead><tr><th>Категория</th><th>Цвет</th><th>Привычек</th><th style="text-align:right">Действия</th></tr></thead><tbody>' + rows + '</tbody></table>'
        : emptyState('Категорий нет', 'Создайте категорию для привычек.', '#/category/new')) + '</div></div>';
  }
  function screenCategoryForm(category) {
    var isNew = !category;
    var c = category || { id: '', name: '', color: COLORS[0], icon: 'heart' };
    return '<div class="stack">' + sectionHead(isNew ? 'Новая категория' : 'Редактирование категории', 'Название, цвет и иконка') +
      '<form data-form="category-form" data-id="' + esc(c.id) + '" class="card stack">' +
        '<input type="hidden" name="id" value="' + esc(c.id) + '">' +
        '<div class="form-grid">' +
          '<div class="field"><label for="c-name">Название</label><input class="input" id="c-name" name="name" value="' + esc(c.name) + '" required></div>' +
          '<div class="field"><label>Иконка</label><div class="row-flex">' + iconOptions(c.icon) + '</div></div>' +
          '<div class="field full"><label>Цвет</label><div class="row-flex">' + colorOptions(c.color) + '</div></div>' +
        '</div><div class="form-actions"><button class="btn primary" type="submit">Сохранить</button>' +
        '<a class="btn" href="#/categories">Отмена</a></div></form></div>';
  }

  /* ------------------------------ Screen 11 ------------------------------ */
  function heatLevel(h, key) {
    var v = value(h, key);
    if (v <= 0) return 0;
    var ratio = v / Math.max(1, h.goal);
    if (ratio >= 1) return 4;
    if (ratio >= .7) return 3;
    if (ratio >= .4) return 2;
    return 1;
  }
  function screenCalendar() {
    var data = state();
    if (!data.habits.length) return '<div class="card">' + emptyState('Нет привычек для календаря', 'Создайте привычку, чтобы вести историю.', '#/habit/new') + '</div>';
    if (!ui.calHabit || !habitById(ui.calHabit)) ui.calHabit = (data.habits.filter(function (h) { return !h.archived; })[0] || data.habits[0]).id;
    var h = habitById(ui.calHabit);
    var month = ui.calMonth;
    var parts = month.split('-').map(Number);
    var first = month + '-01';
    var daysInMonth = new Date(parts[0], parts[1], 0).getDate();
    var offset = S.weekdayMon(first);
    var cells = [];
    for (var i = 0; i < offset; i++) cells.push('<span class="heat-cell void"></span>');
    for (var d = 1; d <= daysInMonth; d++) {
      var key = month + '-' + String(d).padStart(2, '0');
      var future = key > TODAY;
      var lvl = heatLevel(h, key);
      cells.push('<button class="heat-cell l' + lvl + ' ' + (key === TODAY ? 'today' : '') + '" type="button" ' +
        (future ? 'disabled' : 'data-action="heat-day" data-day="' + key + '"') +
        ' title="' + dateRu(key) + ': ' + value(h, key) + '/' + h.goal + ' ' + esc(h.unit) + '"></button>');
    }
    var sel = ui.calDay > TODAY ? TODAY : ui.calDay;
    var selectedValue = value(h, sel);
    var marksList = Object.keys(data.marks[h.id] || {}).sort().reverse().slice(0, 10);

    return '<div class="stack">' + sectionHead('Календарь и история', 'Тепловая карта и исправление отметок') +
      '<div class="card"><div class="form-grid">' +
        '<div class="field"><label for="select-calendar">Привычка</label>' + habitSelect(ui.calHabit, true, 'calendar') + '</div>' +
        '<div class="field"><label>Месяц</label><div class="row-flex">' +
          '<button class="icon-btn" type="button" data-action="month-prev" aria-label="Предыдущий месяц">' + icon('left', 'sm') + '</button>' +
          '<strong class="ellipsis" style="flex:1;text-align:center">' + MONTHS[parts[1] - 1] + ' ' + parts[0] + '</strong>' +
          '<button class="icon-btn" type="button" data-action="month-next" aria-label="Следующий месяц">' + icon('right', 'sm') + '</button>' +
        '</div></div></div></div>' +

      '<div class="grid cols-2">' +
        '<section class="card"><div class="card-head"><div><h3>Тепловая карта</h3><div class="sub">Чем темнее — тем больше выполнено</div></div></div>' +
          '<div class="heatmap-scroll"><div class="heatmap">' + cells.join('') + '</div></div>' +
          '<div class="row-flex"><div class="legend"><span>Меньше</span>' +
            [0, 1, 2, 3, 4].map(function (l) { return '<i class="heat-cell l' + l + '" style="width:13px;height:13px;min-width:13px"></i>'; }).join('') +
            '<span>Больше</span></div><span class="spacer"></span><span class="small muted">Пн —Вс</span></div></section>' +
        '<section class="card"><div class="card-head"><div><h3>Отметка за ' + dateRu(sel) + '</h3><div class="sub">Цель: ' + h.goal + ' ' + esc(h.unit) + '</div></div></div>' +
          '<form data-form="mark-form" class="day-editor stack" data-day="' + sel + '">' +
            '<div class="field"><label for="mark-value">Значение (' + esc(h.unit) + ')</label><input class="input" id="mark-value" name="value" type="number" min="0" step="1" value="' + selectedValue + '"></div>' +
            '<div class="row-flex"><button class="btn primary" type="submit">Сохранить отметку</button>' +
            '<button class="btn soft" type="button" data-action="mark-full" data-day="' + sel + '">Отметить выполнено</button></div>' +
            '<div class="small muted">' + (sel === TODAY ? 'Сегодняшний день можно исправить.' : 'Прошлые дни доступны для исправления.') + '</div>' +
          '</form></section>' +
      '</div>' +

      '<section class="card"><div class="card-head"><h3>Последние отметки</h3><span class="chip">' + Object.keys(data.marks[h.id] || {}).length + ' всего</span></div>' +
        (marksList.length ? '<div class="grid cols-3">' + marksList.map(function (key) {
          var v = value(h, key);
          return '<button class="btn ghost" type="button" data-action="heat-day" data-day="' + key + '"><span>' + dateRu(key) + '</span><span class="spacer"></span><strong>' + v + '/' + h.goal + '</strong></button>';
        }).join('') + '</div>' : emptyState('Отметок пока нет', 'Выберите день на карте и сохраните значение.', '')) +
      '</section></div>';
  }

  /* ------------------------------ Screen 12 ------------------------------ */
  function svgChart(series, labels, opts) {
    opts = opts || {};
    var width = 720; var height = 240;
    var padL = 34; var padR = 12; var padT = 14; var padB = 30;
    var innerW = width - padL - padR; var innerH = height - padT - padB;
    var max = opts.max || 100;
    var n = Math.max(1, series.length);
    var step = innerW / n;
    var bw = Math.max(3, Math.min(28, step * .62));
    var bars = series.map(function (v, i) {
      var val = Math.max(0, Math.min(max, v));
      var bh = innerH * (val / max);
      var x = padL + i * step + (step - bw) / 2;
      var y = padT + innerH - bh;
      return '<rect class="bar ' + (val < max ? 'soft' : '') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(2, bh).toFixed(1) + '" rx="4"/>';
    }).join('');
    var grid = [0, .5, 1].map(function (f) {
      var y = padT + innerH * (1 - f);
      return '<line class="gridline" x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y + '"/>' +
        '<text class="axis-text" x="4" y="' + (y + 4) + '">' + Math.round(max * f) + '</text>';
    }).join('');
    var labelStep = Math.max(1, Math.ceil(n / 8));
    var text = labels.map(function (l, i) {
      if (i % labelStep !== 0 && i !== n - 1) return '';
      return '<text class="axis-text" x="' + (padL + i * step + step / 2).toFixed(1) + '" y="' + (height - 8) + '" text-anchor="middle">' + esc(l) + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(opts.aria || 'График') + '">' + grid + bars + text + '</svg>';
  }
  function lineChart(values, labels, opts) {
    opts = opts || {};
    var width = Math.max(300, opts.width || 720);
    var height = Math.max(150, opts.height || 230);
    var padL = 34; var padR = 12; var padT = 14; var padB = 28;
    var iw = width - padL - padR; var ih = height - padT - padB; var n = Math.max(1, values.length);
    var points = values.map(function (v, i) {
      return [padL + (n === 1 ? iw / 2 : i * iw / (n - 1)), padT + ih - ih * (Math.max(0, Math.min(100, v)) / 100)];
    });
    var line = points.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + points[points.length - 1][0].toFixed(1) + ' ' + (padT + ih) + ' L' + points[0][0].toFixed(1) + ' ' + (padT + ih) + ' Z';
    var grid = [0, 50, 100].map(function (f) {
      var y = padT + ih * (1 - f / 100);
      return '<line class="gridline" x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y + '"/>' +
        '<text class="axis-text" x="4" y="' + (y + 4) + '">' + f + '</text>';
    }).join('');
    var step = Math.max(1, Math.ceil(n / 6));
    var labelsSvg = labels.map(function (l, i) {
      if (i % step !== 0 && i !== n - 1) return '';
      return '<text class="axis-text" x="' + points[i][0].toFixed(1) + '" y="' + (height - 6) + '" text-anchor="middle">' + esc(l) + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(opts.aria || 'График выполнения по неделям') + '">' +
      grid + '<path class="area" d="' + area + '"/><path class="line" d="' + line + '"/>' +
      points.map(function (p) { return '<circle class="point" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5"/>'; }).join('') +
      labelsSvg + '</svg>';
  }

  // Одни и те же данные для разметки и для перерисовки графика при изменении размера окна.
  function weeklyCompletion() {
    var active = activeHabits();
    var values = []; var labels = [];
    for (var w = 7; w >= 0; w--) {
      var monday = S.addDays(S.weekStart(TODAY), -7 * w);
      var due = 0; var done = 0;
      for (var i = 0; i < 7; i++) {
        var key = S.addDays(monday, i);
        active.forEach(function (h) {
          if (S.isScheduled(h, key)) { due++; if (isDone(h, key)) done++; }
        });
      }
      values.push(due ? Math.round(done / due * 100) : 0);
      labels.push(monday.slice(8, 10) + '.' + monday.slice(5, 7));
    }
    return { values: values, labels: labels };
  }

  function drawOverallChart() {
    var host = doc.getElementById('overall-chart');
    if (!host || route().path !== '/stats') return;
    var w = Math.max(300, Math.round(host.clientWidth));
    var h = Math.max(150, Math.round(host.clientHeight));
    var data = weeklyCompletion();
    host.innerHTML = lineChart(data.values, data.labels, {
      width: w, height: h, aria: 'График выполнения по неделям'
    });
  }

  function setupStatsChart() {
    drawOverallChart();
    statsResizeHandler = drawOverallChart;
    window.addEventListener('resize', statsResizeHandler);
    if (typeof ResizeObserver === 'undefined') return;
    var host = doc.getElementById('overall-chart');
    if (!host) return;
    statsChartObserver = new ResizeObserver(drawOverallChart);
    statsChartObserver.observe(host);
  }
  function screenHabitStats(h) {
    var data = state();
    if (!ui.statHabit || !habitById(ui.statHabit)) ui.statHabit = h.id;
    var st = streak(h);
    var r7 = S.rate(h, data.marks, 7, TODAY);
    var r15 = S.rate(h, data.marks, 15, TODAY);
    var r30 = S.rate(h, data.marks, 30, TODAY);
    var series = []; var labels = [];
    for (var i = 29; i >= 0; i--) {
      var key = S.addDays(TODAY, -i);
      var v = value(h, key);
      series.push(v <= 0 ? 0 : (v >= h.goal ? 100 : Math.round(v / h.goal * 100)));
      labels.push(S.parseKey(key).getDate());
    }
    var days = st.days.slice(-14).reverse();
    return '<div class="stack">' + sectionHead('Статистика привычки', 'Серии, проценты и график выполнения') +
      '<div class="card"><div class="field"><label for="select-stats">Привычка</label>' + habitSelect(h.id, true, 'stats') + '</div></div>' +
      '<div class="grid cols-4">' +
        statCard(h.schedule.type === 'times' ? 'Текущая серия, недель' : 'Текущая серия, дней',
          h.schedule.type === 'times' ? st.currentWeeks : st.current, 'flame') +
        statCard(h.schedule.type === 'times' ? 'Лучшая серия, недель' : 'Лучшая серия, дней',
          h.schedule.type === 'times' ? st.bestWeeks : st.best, 'target') +
        statCard('Выполнено за 30 дней', st.totalDone + ' / ' + st.totalDue, 'check') +
        statCard('Пропуски в месяце', S.missedInMonth(h, data.marks, TODAY) + ' / ' + h.allowedSkips, 'info') +
      '</div>' +
      '<div class="grid cols-3">' + [7, 15, 30].map(function (n) {
        var pct = n === 7 ? r7 : n === 15 ? r15 : r30;
        return '<div class="card"><div class="stat-label">Последние ' + n + ' дней</div><div class="stat-value">' + pct + '%</div>' +
          '<div class="progress" style="margin-top:10px"><span style="width:' + pct + '%"></span></div></div>';
      }).join('') + '</div>' +
      '<section class="card">' + sectionHead('График за 30 дней', 'Процент выполнения цели по дням') +
        svgChart(series, labels, { aria: 'График выполнения привычки ' + h.name, max: 100 }) +
        '<div class="legend-row"><span><span class="dot" style="background:var(--cta);display:inline-block"></span> цель достигнута</span>' +
        '<span><span class="dot" style="background:var(--link);display:inline-block"></span> частично</span></div></section>' +
      '<section class="card">' + sectionHead('Последние 14 дней', 'Статус каждого дня') +
        '<div class="row-flex">' +
        days.map(function (key) {
          var v = value(h, key);
          var cls = v >= h.goal ? 'ok' : v > 0 ? 'warn' : 'danger';
          return '<span class="chip ' + cls + '" title="' + dateRu(key) + '">' + S.parseKey(key).getDate() + ' · ' + v + '</span>';
        }).join('') + '</div></section></div>';
  }

  /* ------------------------------ Screen 13 ------------------------------ */
  function compactCardHead(title, subtitle) {
    return '<div class="card-head"><div><h2 class="mb-0">' + esc(title) + '</h2>' +
      '<div class="sub">' + esc(subtitle) + '</div></div></div>';
  }

  function screenOverallStats() {
    var data = state();
    var habits = data.habits;
    var active = habits.filter(function (h) { return !h.archived; });
    var totalDone = 0; var totalMarks = 0;
    habits.forEach(function (h) {
      Object.keys(data.marks[h.id] || {}).forEach(function (k) {
        if (data.marks[h.id][k] > 0) totalMarks++;
        if (isDone(h, k)) totalDone++;
      });
    });
    var rates = active.map(function (h) { return S.rate(h, data.marks, 30, TODAY); });
    var avg = rates.length ? Math.round(rates.reduce(function (a, b) { return a + b; }, 0) / rates.length) : 0;
    var best = Math.max.apply(null, [0].concat(active.map(function (h) { return streak(h).best; })));

    var cats = data.categories.map(function (c) {
      var n = habits.filter(function (h) { return h.categoryId === c.id; }).length;
      return { cat: c, n: n };
    }).filter(function (x) { return x.n > 0; });
    var maxCat = Math.max.apply(null, [1].concat(cats.map(function (x) { return x.n; })));
    var catsBody = cats.length ? cats.map(function (x) {
      return '<div style="margin-bottom:12px"><div class="row-flex small"><span class="dot" style="background:' + colorVar(x.cat.color) + '"></span>' +
        '<span class="ellipsis">' + esc(x.cat.name) + '</span><span class="spacer"></span><strong>' + x.n + '</strong></div>' +
        '<div class="progress" style="margin-top:5px;height:7px"><span style="width:' + Math.round(x.n / maxCat * 100) + '%;background:' + colorVar(x.cat.color) + '"></span></div></div>';
    }).join('') : emptyState('Категории не используются', 'Назначьте категории привычкам.', '');

    var benefitsBody = '<div class="stack">' + benefitFacts().map(function (f) {
      return '<div class="row-flex no-wrap"><span class="habit-icon" style="width:34px;height:34px;background:var(--primary-soft);color:var(--primary)">' + icon(f.icon, 'sm') + '</span>' +
        '<span class="small wrap-anywhere">' + esc(f.text) + '</span></div>';
    }).join('') + '</div><div class="small muted" style="margin-top:14px">Всего отметок: ' + num(totalMarks) + '</div>';

    return '<div class="stats-layout">' + sectionHead('Общая статистика', 'Сводка по всем привычкам и категориям') +
      '<div class="stats-top">' +
        statCard('Активных привычек', num(active.length), 'list') +
        statCard('Выполнено дней', num(totalDone), 'check') +
        statCard('Средний результат за 30 дней', avg + '%', 'target') +
        statCard('Лучшая серия', num(best), 'flame') +
      '</div>' +
      '<div class="stats-bottom">' +
        '<section class="card stats-chart-card">' + compactCardHead('Выполнение по неделям', 'Последние 8 недель') +
          '<div class="stats-chart" id="overall-chart"></div></section>' +
        '<div class="stats-side">' +
          '<section class="card stats-side-card">' + compactCardHead('По категориям', 'Количество привычек') +
            '<div class="stats-side-body">' + catsBody + '</div></section>' +
          '<section class="card stats-side-card">' + compactCardHead('Статистика в виде пользы', 'За последние 30 дней') +
            '<div class="stats-side-body">' + benefitsBody + '</div></section>' +
        '</div>' +
      '</div></div>';
  }

  /* ------------------------------ Screen 14 ------------------------------ */
  function screenSettings() {
    var u = state().user;
    return '<div class="stack">' + sectionHead('Профиль и настройки', 'DataBot Solutions · Трекер привычек') +
      '<div class="grid cols-2">' +
        '<section class="card"><h3 class="mt-0">Профиль</h3>' +
          '<form data-form="profile" class="stack">' +
            '<div class="field"><label for="set-name">Имя</label><input class="input" id="set-name" name="name" value="' + esc(u.name) + '"></div>' +
            '<div class="field"><label for="set-login">Логин / e-mail</label><input class="input" id="set-login" name="login" value="' + esc(u.login) + '"></div>' +
            '<div class="field"><label for="set-pass">Пароль (имитация)</label><input class="input" id="set-pass" name="password" type="password" value="' + esc(u.password) + '"><span class="hint">Никуда не отправляется</span></div>' +
            '<button class="btn primary" type="submit">Сохранить профиль</button></form></section>' +
        '<div class="stack">' +
          '<section class="card"><h3 class="mt-0">Тема</h3><div class="segmented">' +
            '<button type="button" class="' + ((u.theme || 'auto') === 'auto' ? 'active' : '') + '" data-action="set-theme" data-value="auto">Как в системе</button>' +
            '<button type="button" class="' + (u.theme === 'light' ? 'active' : '') + '" data-action="set-theme" data-value="light">Светлая</button>' +
            '<button type="button" class="' + (u.theme === 'dark' ? 'active' : '') + '" data-action="set-theme" data-value="dark">Тёмная</button></div>' +
            '<p class="small muted" style="margin:10px 0 0">По умолчанию тема следует системной настройке; ручной выбор сохраняется.</p></section>' +
          '<section class="card"><h3 class="mt-0">Вариант навигации</h3><div class="segmented">' +
            '<button type="button" class="' + (u.nav !== 'bottom' ? 'active' : '') + '" data-action="set-nav" data-value="sidebar">Боковая панель + бургер</button>' +
            '<button type="button" class="' + (u.nav === 'bottom' ? 'active' : '') + '" data-action="set-nav" data-value="bottom">Нижняя панель</button></div>' +
            '<p class="small muted" style="margin:10px 0 0">Нижняя панель используется на экранах до 768 px.</p></section>' +
          '<section class="card"><div class="row-flex"><div><h3 class="mb-0">Демо-уведомления</h3><div class="small muted">Только визуальная имитация</div></div>' +
            '<span class="spacer"></span><button class="switch ' + (u.notifications ? 'on' : '') + '" type="button" data-action="toggle-notifications" aria-label="Переключить уведомления"></button></div>' +
            '<button class="btn soft sm" type="button" data-action="demo-toast" style="margin-top:12px">' + icon('bell', 'sm') + ' Показать демо-уведомление</button></section>' +
        '</div>' +
      '</div>' +
      '<section class="card"><h3 class="mt-0">Данные</h3>' +
        '<p class="muted">Экспорт создаёт JSON-файл локально. Сброс возвращает 8 демо-привычек с историей за 60 дней.</p>' +
        '<div class="row-flex">' +
          '<button class="btn primary" type="button" data-action="export">' + icon('download', 'sm') + ' Экспорт JSON</button>' +
          '<button class="btn" type="button" data-action="reset-demo">' + icon('refresh', 'sm') + ' Сбросить демо-данные</button>' +
          '<button class="btn danger" type="button" data-action="clear-data">' + icon('trash', 'sm') + ' Удалить все данные</button>' +
          '<button class="btn ghost" type="button" data-action="logout">' + icon('logout', 'sm') + ' Выйти</button>' +
        '</div></section></div>';
  }

  /* ------------------------------ Screen 15 ------------------------------ */
  function screenNotFound() {
    return '<div class="card center" style="padding:60px 20px">' +
      '<div class="habit-icon" style="width:72px;height:72px;margin:0 auto 16px;background:var(--primary-soft);color:var(--primary)">' + icon('info', 'lg') + '</div>' +
      '<div class="stat-value">404</div><h2>Страница не найдена</h2>' +
      '<p class="muted">Возможно, адрес введён неверно или привычка была удалена.</p>' +
      '<a class="btn primary" href="#/">На главную</a></div>';
  }

  /* ------------------------------ События ------------------------------ */
  function readForm(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; return; }
      if (el.type === 'checkbox') {
        if (el.name === 'day') { (out.days = out.days || []).push(Number(el.value)); }
        else out[el.name] = el.checked;
        return;
      }
      out[el.name] = el.value;
    });
    return out;
  }
  function selectedRadio(name, fallback) {
    var el = doc.querySelector('[data-form="habit-form"] input[name="' + name + '"]:checked') ||
      doc.querySelector('[data-form="category-form"] input[name="' + name + '"]:checked');
    return el ? el.value : fallback;
  }

  doc.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) {
      if (e.target.id === 'scrim') { ui.navOpen = false; renderShell(route()); }
      return;
    }
    var a = el.dataset.action;
    var id = el.dataset.id;
    var data = state();

    if (a === 'toggle-menu') {
      if (window.matchMedia('(max-width: 900px)').matches) ui.navOpen = !ui.navOpen;
      else { ui.collapsed = !ui.collapsed; localStorage.setItem('habit-tracker-collapsed', String(ui.collapsed)); }
      renderShell(route());
    } else if (a === 'close-menu') { ui.navOpen = false; renderShell(route()); }
    else if (a === 'toggle-theme') {
      data.user.theme = effectiveTheme() === 'dark' ? 'light' : 'dark'; Store.save(); render();
    } else if (a === 'toggle-habit') {
      var h = habitById(id); var day = el.dataset.day;
      if (!h) return;
      var next = isDone(h, day) ? 0 : h.goal;
      Store.setMark(id, day, next); render();
      toast((next ? 'Отмечено: ' : 'Снято: ') + h.name + ' · ' + dateRu(day));
    } else if (a === 'quick-one') {
      var hq = habitById(id); if (!hq) return;
      Store.setMark(id, TODAY, value(hq, TODAY) + 1); render();
      toast('+1 ' + hq.unit + ' · ' + hq.name);
    } else if (a === 'filter-habits') { ui.habitFilter = el.dataset.filter; render(); }
    else if (a === 'archive-habit') {
      var ha = habitById(id); if (!ha) return;
      ha.archived = !ha.archived; Store.save(); render();
      toast(ha.archived ? 'Привычка перемещена в архив' : 'Привычка возвращена из архива');
    } else if (a === 'delete-habit') {
      var hd = habitById(id); if (!hd) return;
      if (!confirm('Удалить привычку «' + hd.name + '» и её отметки?')) return;
      data.habits = data.habits.filter(function (x) { return x.id !== id; });
      delete data.marks[id]; Store.save(); render(); toast('Привычка удалена', 'danger');
    } else if (a === 'delete-category') {
      var c = categoryById(id); if (!c) return;
      var used = data.habits.some(function (x) { return x.categoryId === id; });
      if (used) { toast('Категория используется привычками — сначала измените их', 'danger'); return; }
      if (!confirm('Удалить категорию «' + c.name + '»?')) return;
      data.categories = data.categories.filter(function (x) { return x.id !== id; }); Store.save(); render(); toast('Категория удалена');
    } else if (a === 'heat-day') { ui.calDay = el.dataset.day; ui.calMonth = ui.calDay.slice(0, 7); render(); }
    else if (a === 'month-prev' || a === 'month-next') {
      var p = ui.calMonth.split('-').map(Number);
      var d = new Date(p[0], p[1] - 1 + (a === 'month-next' ? 1 : -1), 1);
      ui.calMonth = S.dateKey(d).slice(0, 7); render();
    } else if (a === 'mark-full') {
      var hm = habitById(ui.calHabit);
      if (hm) { Store.setMark(hm.id, el.dataset.day, hm.goal); render(); toast('Отметка сохранена'); }
    } else if (a === 'set-theme') {
      data.user.theme = el.dataset.value; Store.save(); render();
    } else if (a === 'set-nav') {
      data.user.nav = el.dataset.value; ui.navOpen = false; Store.save(); render();
      toast('Вариант навигации изменён');
    } else if (a === 'toggle-notifications') {
      data.user.notifications = !data.user.notifications; Store.save(); render();
      toast(data.user.notifications ? 'Демо-уведомления включены' : 'Демо-уведомления выключены');
    } else if (a === 'demo-toast') {
      toast('Напоминание: пора отметить сегодняшние привычки (демо)');
    } else if (a === 'export') {
      var blob = new Blob([Store.exportJson()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = doc.createElement('a'); link.href = url; link.download = 'habit-tracker-demo.json';
      doc.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('JSON-файл сохранён локально');
    } else if (a === 'reset-demo') {
      if (!confirm('Сбросить демо-данные? Текущие изменения будут заменены.')) return;
      Store.resetDemo(); ui.calHabit = null; ui.statHabit = null; render(); toast('Демо-данные восстановлены');
    } else if (a === 'clear-data') {
      if (!confirm('Удалить все данные приложения из localStorage?')) return;
      Store.clearAll(); ui.calHabit = null; ui.statHabit = null; go('#/login'); render(); toast('Данные удалены', 'danger');
    } else if (a === 'logout') {
      data.session = false; Store.save(); go('#/login'); render(); toast('Вы вышли из демо-аккаунта');
    }
  });

  doc.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'scheduleType') {
      var form = t.closest('form');
      form.querySelector('.weekdays-block').hidden = t.value !== 'weekdays';
      form.querySelector('.times-block').hidden = t.value !== 'times';
    } else if (t.name === 'unit') {
      var f = t.closest('form');
      if (f) f.querySelector('.custom-unit').hidden = t.value !== '__custom__';
    } else if (t.dataset.habitSelect === 'quick') {
      ui.quickHabit = t.value;
    } else if (t.dataset.habitSelect === 'calendar') {
      ui.calHabit = t.value; ui.calDay = TODAY; ui.calMonth = TODAY.slice(0, 7); render();
    } else if (t.dataset.habitSelect === 'stats') {
      ui.statHabit = t.value; go('#/habit/' + t.value + '/stats');
    }
  });

  doc.addEventListener('submit', function (e) {
    var form = e.target;
    var type = form.dataset.form;
    if (!type) return;
    e.preventDefault();
    var v = readForm(form);
    var data = state();

    if (type === 'register') {
      if (v.password !== v.password2) { toast('Пароли не совпадают', 'danger'); return; }
      data.user.name = v.name.trim() || 'Демо-пользователь';
      data.user.login = v.login.trim();
      data.user.password = v.password;
      data.session = true; Store.save(); go('#/today'); render(); toast('Аккаунт создан в демо-режиме');
    } else if (type === 'login') {
      data.session = true; Store.save(); go('#/today'); render(); toast('Вход выполнен (имитация)');
    } else if (type === 'forgot') {
      toast('Имитация: ссылка была бы отправлена на ' + v.email);
      form.insertAdjacentHTML('afterend', '<div class="demo-hint">Демо-сообщение для ' + esc(v.email) + ': ссылка на сброс не отправлялась.</div>');
    } else if (type === 'quick-add') {
      var hq = habitById(v.habitId);
      if (!hq) { toast('Выберите привычку', 'danger'); return; }
      var amount = Math.max(1, Number(v.amount) || 1);
      Store.setMark(hq.id, TODAY, value(hq, TODAY) + amount); render();
      toast('+' + amount + ' ' + hq.unit + ' · ' + hq.name);
    } else if (type === 'mark-form') {
      var hm = habitById(ui.calHabit);
      if (!hm) return;
      Store.setMark(hm.id, form.dataset.day, Math.max(0, Number(v.value) || 0)); render(); toast('Отметка обновлена');
    } else if (type === 'profile') {
      data.user.name = v.name.trim(); data.user.login = v.login.trim(); data.user.password = v.password;
      Store.save(); render(); toast('Профиль сохранён');
    } else if (type === 'habit-form') {
      var name = v.name.trim();
      if (!name) { toast('Введите название', 'danger'); return; }
      var unit = v.unit === '__custom__' ? (v.customUnit || '').trim() : v.unit;
      if (!unit) { toast('Укажите единицу измерения', 'danger'); return; }
      var schedule = { type: v.scheduleType };
      if (v.scheduleType === 'weekdays') {
        if (!v.days || !v.days.length) { toast('Выберите хотя бы один день недели', 'danger'); return; }
        schedule.days = v.days.slice().sort();
      } else if (v.scheduleType === 'times') {
        schedule.timesPerWeek = Math.max(1, Math.min(7, Number(v.timesPerWeek) || 3));
      }
      var payload = {
        name: name,
        icon: selectedRadio('icon', 'activity'),
        color: selectedRadio('color', COLORS[0]),
        categoryId: v.categoryId,
        schedule: schedule,
        reminder: v.reminder || '09:00',
        goal: Math.max(1, Number(v.goal) || 1),
        unit: unit,
        allowedSkips: Math.max(0, Number(v.allowedSkips) || 0)
      };
      if (v.id) {
        var h = habitById(v.id);
        if (h) Object.assign(h, payload);
        toast('Привычка обновлена');
      } else {
        var nh = Object.assign({ id: Store.uid('h'), archived: false, createdAt: TODAY }, payload);
        data.habits.push(nh);
        data.marks[nh.id] = {};
        toast('Привычка создана');
      }
      Store.save(); go('#/habits'); render();
    } else if (type === 'category-form') {
      var cname = v.name.trim();
      if (!cname) { toast('Введите название категории', 'danger'); return; }
      var catPayload = {
        name: cname,
        icon: selectedRadio('icon', 'heart'),
        color: selectedRadio('color', COLORS[0])
      };
      if (v.id) {
        var c = categoryById(v.id); if (c) Object.assign(c, catPayload);
        toast('Категория обновлена');
      } else {
        data.categories.push(Object.assign({ id: Store.uid('cat') }, catPayload));
        toast('Категория создана');
      }
      Store.save(); go('#/categories'); render();
    }
  });

  window.addEventListener('hashchange', function () {
    ui.navOpen = false;
    render();
    window.scrollTo(0, 0);
  });

  // Первый рендер
  if (!location.hash) location.hash = '#/';
  render();
})();
