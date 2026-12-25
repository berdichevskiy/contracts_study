/* app.js — интерактив статического курса: поиск, чек-листы, прогресс,
   фильтры справочника и квиз. Без внешних зависимостей и сетевых запросов. */
(function () {
  'use strict';

  var COURSE = window.COURSE || {};
  var PREFIX = 'tc:';

  function lsGet(key) {
    try { return window.localStorage.getItem(PREFIX + key); } catch (e) { return null; }
  }
  function lsSet(key, value) {
    try { window.localStorage.setItem(PREFIX + key, value); } catch (e) { /* приватный режим */ }
  }
  function lsDel(key) {
    try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* нет доступа */ }
  }
  function esc(text) {
    return String(text === null || text === undefined ? '' : text).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }
  function each(selector, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), fn);
  }
  function modules() { return COURSE.modules || []; }

  /* ---------------- прогресс курса ---------------- */
  function doneCount() {
    var n = 0;
    modules().forEach(function (m) {
      if (lsGet('done:' + m.id) === '1') { n += 1; }
    });
    return n;
  }
  function renderProgress() {
    var total = modules().length;
    var done = doneCount();
    each('[data-progress-label]', function (el) { el.textContent = done + ' из ' + total; });
    each('[data-progress-fill]', function (el) {
      el.style.width = (total ? Math.round(done * 100 / total) : 0) + '%';
    });
    each('[data-progress-note]', function (el) {
      el.textContent = (total && done === total)
        ? 'Курс пройден полностью'
        : 'Пройдено модулей: ' + done + ' из ' + total;
    });
    each('[data-module-status]', function (el) {
      var isDone = lsGet('done:' + el.getAttribute('data-module-status')) === '1';
      el.textContent = isDone ? 'пройден' : 'не пройден';
      el.classList.toggle('is-done', isDone);
    });
  }

  /* ---------------- чек-листы ---------------- */
  function updateChecklistProgress(moduleId) {
    var boxes = document.querySelectorAll('[data-check-module="' + moduleId + '"]');
    var done = 0;
    Array.prototype.forEach.call(boxes, function (b) { if (b.checked) { done += 1; } });
    each('[data-check-progress="' + moduleId + '"]', function (el) {
      el.textContent = 'Отмечено ' + done + ' из ' + boxes.length;
    });
  }
  function initChecklists() {
    var ids = {};
    each('[data-check-module]', function (box) {
      var moduleId = box.getAttribute('data-check-module');
      var index = box.getAttribute('data-check-index');
      var key = 'check:' + moduleId + ':' + index;
      if (lsGet(key) === '1') { box.checked = true; }
      box.addEventListener('change', function () {
        lsSet(key, box.checked ? '1' : '0');
        updateChecklistProgress(moduleId);
      });
      ids[moduleId] = true;
    });
    Object.keys(ids).forEach(updateChecklistProgress);
  }

  /* ---------------- отметка модуля ---------------- */
  function syncDoneButton(btn, moduleId) {
    var isDone = lsGet('done:' + moduleId) === '1';
    btn.textContent = isDone
      ? 'Модуль отмечен пройденным (снять отметку)'
      : 'Отметить модуль пройденным';
    btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
    btn.classList.toggle('is-done', isDone);
  }
  function initDoneButtons() {
    each('[data-done-module]', function (btn) {
      var moduleId = btn.getAttribute('data-done-module');
      syncDoneButton(btn, moduleId);
      btn.addEventListener('click', function () {
        var key = 'done:' + moduleId;
        if (lsGet(key) === '1') { lsDel(key); } else { lsSet(key, '1'); }
        syncDoneButton(btn, moduleId);
        renderProgress();
      });
    });
  }

  /* ---------------- быстрый поиск ---------------- */
  function highlight(text, query) {
    var lower = text.toLowerCase();
    var pos = lower.indexOf(query.toLowerCase());
    if (pos < 0) { return esc(text.slice(0, 160)); }
    var start = Math.max(0, pos - 50);
    var frag = text.slice(start, start + 180);
    var offset = pos - start;
    return (start > 0 ? '…' : '') + esc(frag.slice(0, offset)) +
      '<mark>' + esc(frag.slice(offset, offset + query.length)) + '</mark>' +
      esc(frag.slice(offset + query.length));
  }
  function initSearch() {
    var input = document.getElementById('course-search');
    var box = document.getElementById('search-results');
    var counter = document.getElementById('search-count');
    if (!input || !box) { return; }
    var index = COURSE.searchIndex || [];
    function render() {
      var query = input.value.trim();
      box.innerHTML = '';
      if (query.length < 2) {
        if (counter) { counter.textContent = 'Введите минимум 2 символа.'; }
        return;
      }
      var hits = [];
      index.forEach(function (item) {
        var haystack = (item.title + ' ' + (item.sub || '') + ' ' + (item.text || '')).toLowerCase();
        if (haystack.indexOf(query.toLowerCase()) !== -1) { hits.push(item); }
      });
      hits = hits.slice(0, 30);
      if (counter) {
        counter.textContent = hits.length
          ? 'Найдено совпадений: ' + hits.length
          : 'Ничего не найдено. Попробуйте другое название элемента.';
      }
      if (!hits.length) { return; }
      var ul = document.createElement('ul');
      ul.className = 'search-list';
      hits.forEach(function (hit) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = hit.url;
        a.innerHTML = '<span class="badge">' + esc(hit.kind) + '</span> <strong>' +
          esc(hit.title) + '</strong>' +
          (hit.sub ? ' <span class="muted">· ' + esc(hit.sub) + '</span>' : '') +
          '<div class="snippet">' + highlight(hit.text || hit.title, query) + '</div>';
        li.appendChild(a);
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    input.addEventListener('input', render);
    render();
  }

  /* ---------------- фильтры справочника ---------------- */
  function initSettings() {
    var groupSelect = document.querySelector('[data-settings-group]');
    var searchInput = document.querySelector('[data-settings-search]');
    var rows = Array.prototype.slice.call(document.querySelectorAll('[data-setting-row]'));
    var counter = document.getElementById('settings-count');
    if (!rows.length) { return; }
    function apply() {
      var group = groupSelect ? groupSelect.value : '';
      var query = searchInput ? searchInput.value.trim().toLowerCase() : '';
      var shown = 0;
      rows.forEach(function (row) {
        var okGroup = !group || row.getAttribute('data-setting-group') === group;
        var okQuery = !query || (row.getAttribute('data-setting-text') || '').toLowerCase().indexOf(query) !== -1;
        row.hidden = !(okGroup && okQuery);
        if (row.hidden === false) { shown += 1; }
      });
      if (counter) { counter.textContent = 'Показано строк: ' + shown + ' из ' + rows.length; }
    }
    if (groupSelect) { groupSelect.addEventListener('change', apply); }
    if (searchInput) { searchInput.addEventListener('input', apply); }
    apply();
  }

  /* ---------------- флеш-карточки (4 колоды) ---------------- */
  function initFlashcards() {
    var toggle = document.getElementById('flash-toggle');
    var panel = document.getElementById('flash-panel');
    var deckSel = document.getElementById('flash-deck');
    if (!toggle || !panel) { return; }
    var decks = (window.COURSE && window.COURSE.flashDecks) || [];
    var deck = [], deckId = decks.length ? decks[0].id : '';
    var order = [], pos = 0, right = 0, started = false;

    function $(id) { return document.getElementById(id); }
    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    function currentDeck() {
      for (var i = 0; i < decks.length; i++) { if (decks[i].id === deckId) { return decks[i]; } }
      return decks[0];
    }
    function start() {
      deck = currentDeck().cards;
      order = shuffle(deck.map(function (c, i) { return i; }));
      pos = 0; right = 0; started = true;
      $('flash-total').textContent = order.length;
      show();
    }
    function show() {
      var card = deck[order[pos]];
      $('flash-num').textContent = pos + 1;
      $('flash-name').textContent = card.name;
      $('flash-where').textContent = card.where;
      var info = currentDeck().mode === 'info';
      $('flash-question').textContent = info
        ? (card.question || 'Что это?')
        : 'Как эта настройка сконфигурирована в КОМОС?';
      $('flash-onoff').hidden = info;
      $('flash-info').hidden = !info;
      $('flash-front').hidden = false;
      $('flash-back').hidden = true;
      $('flash-progress').textContent = info
        ? ('Карточка ' + (pos + 1) + ' из ' + order.length)
        : ('Верных: ' + right + ' из ' + pos);
    }
    function reveal() {
      var card = deck[order[pos]];
      $('flash-verdict').textContent = '';
      $('flash-verdict').className = 'flash-verdict';
      $('flash-answer').textContent = card.recommend || '';
      $('flash-recommend').textContent = '';
      $('flash-source').textContent = card.source ? 'Где в курсе: ' + card.source : '';
      $('flash-front').hidden = true;
      $('flash-back').hidden = false;
    }
    function answer(given) {
      var card = deck[order[pos]];
      var ok = given === card.answer;
      if (ok) { right += 1; }
      $('flash-verdict').textContent = ok ? 'Верно!' : 'Не совсем.';
      $('flash-verdict').className = 'flash-verdict ' + (ok ? 'ok' : 'bad');
      $('flash-answer').textContent = (card.answer === 'on' ? 'Включено' : 'Выключено')
        + ' — «' + card.state + '»';
      $('flash-recommend').textContent = card.recommend || '';
      $('flash-source').textContent = card.source ? 'Где в курсе: ' + card.source : '';
      $('flash-front').hidden = true;
      $('flash-back').hidden = false;
      $('flash-progress').textContent = 'Верных: ' + right + ' из ' + (pos + 1);
    }
    function next() {
      pos += 1;
      if (pos >= order.length) {
        var best = null;
        var key = 'flash:best:' + deckId;
        try { best = JSON.parse(lsGet(key) || 'null'); } catch (e) { best = null; }
        var info = currentDeck().mode === 'info';
        if (!info) {
          var score = { right: right, total: order.length, at: Date.now() };
          if (!best || best.right / best.total < right / order.length) {
            lsSet(key, JSON.stringify(score));
          }
        }
        $('flash-front').hidden = true;
        $('flash-back').hidden = true;
        $('flash-verdict').textContent = 'Колода пройдена!';
        $('flash-verdict').className = 'flash-verdict ok';
        $('flash-answer').textContent = info
          ? ('Просмотрено карточек: ' + order.length)
          : (right + ' из ' + order.length + ' верно');
        $('flash-recommend').textContent = info
          ? 'Нажмите «Сначала», чтобы повторить колоду.'
          : ('Лучший результат: ' + (best ? best.right + ' из ' + best.total : '—') + '. Нажмите «Сначала», чтобы повторить.');
        $('flash-back').hidden = false;
        $('flash-source').textContent = '';
        return;
      }
      show();
    }
    if (deckSel) {
      decks.forEach(function (d, i) {
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.title + ' — ' + d.cards.length + ' карт';
        deckSel.appendChild(opt);
      });
      deckSel.addEventListener('change', function () { deckId = deckSel.value; start(); });
    }
    toggle.addEventListener('click', function () {
      var open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Скрыть карточки' : 'Режим карточек вкл/выкл';
      if (open && !started) { start(); }
    });
    $('flash-on').addEventListener('click', function () { answer('on'); });
    $('flash-off').addEventListener('click', function () { answer('off'); });
    $('flash-show').addEventListener('click', reveal);
    $('flash-next').addEventListener('click', next);
    $('flash-restart').addEventListener('click', start);
  }

  /* ---------------- квиз ---------------- */
  function initQuiz() {
    var area = document.getElementById('quiz-area');
    if (!area) { return; }
    var all = [];
    modules().forEach(function (m) {
      (m.quiz || []).forEach(function (q, i) {
        all.push({ module: m.id, moduleTitle: m.title, num: i + 1, q: q });
      });
    });
    var wanted = null;
    try {
      var params = new URLSearchParams(window.location.search);
      wanted = params.get('module');
    } catch (e) { wanted = null; }
    var list = wanted
      ? all.filter(function (item) { return String(item.module) === String(wanted); })
      : all;

    var status = document.querySelector('[data-quiz-status]');
    var result = document.getElementById('quiz-result');
    var state = { mode: '1', pos: 0, answers: {} };

    try {
      var saved = JSON.parse(lsGet('quiz:answers') || '{}');
      if (saved && typeof saved === 'object') { state.answers = saved; }
    } catch (e) { state.answers = {}; }

    if (!list.length) {
      area.innerHTML = '<p class="empty">Вопросов пока нет: контент курса ещё не загружен.</p>';
      return;
    }

    function saveAnswers() { lsSet('quiz:answers', JSON.stringify(state.answers)); }
    function rightCount() {
      var right = 0;
      list.forEach(function (item, i) {
        if (state.answers[i] !== undefined && state.answers[i] === item.q.answer) { right += 1; }
      });
      return right;
    }
    function mkButton(text, className, handler) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = className;
      btn.textContent = text;
      btn.addEventListener('click', handler);
      return btn;
    }
    function showFeedback(question, chosen, card) {
      var correct = chosen === question.answer;
      var inputs = card.querySelectorAll('.option input');
      Array.prototype.forEach.call(inputs, function (input) {
        input.disabled = true;
        var label = input.parentNode;
        if (Number(input.value) === question.answer) { label.classList.add('is-correct'); }
        else if (Number(input.value) === chosen) { label.classList.add('is-wrong'); }
      });
      var fb = card.querySelector('.feedback');
      var rightText = (question.options || [])[question.answer] || '';
      fb.className = 'feedback ' + (correct ? 'is-correct' : 'is-wrong');
      fb.innerHTML = '<p class="feedback-title">' + (correct ? 'Верно' : 'Неверно') + '</p>' +
        '<p>Правильный ответ: <strong>' + esc(rightText) + '</strong></p>' +
        (question.explain ? '<p class="muted">' + esc(question.explain) + '</p>' : '');
    }
    function buildQuestion(item, index) {
      var card = document.createElement('div');
      card.className = 'quiz-q';

      var meta = document.createElement('p');
      meta.className = 'q-meta';
      meta.textContent = 'Модуль ' + item.module + ' · вопрос ' + item.num + ' из ' + (item.q.options || []).length + ' вариантов';
      card.appendChild(meta);

      var fs = document.createElement('fieldset');
      var legend = document.createElement('legend');
      legend.textContent = item.q.q || '';
      fs.appendChild(legend);

      var options = document.createElement('div');
      options.className = 'options';
      (item.q.options || []).forEach(function (text, j) {
        var id = 'opt-' + index + '-' + j;
        var label = document.createElement('label');
        label.className = 'option';
        label.setAttribute('for', id);
        var input = document.createElement('input');
        input.type = 'radio';
        input.name = 'q-' + index;
        input.id = id;
        input.value = String(j);
        var span = document.createElement('span');
        span.textContent = text;
        label.appendChild(input);
        label.appendChild(span);
        options.appendChild(label);
      });
      fs.appendChild(options);

      var fb = document.createElement('div');
      fb.className = 'feedback';
      fb.setAttribute('role', 'status');
      fb.setAttribute('aria-live', 'polite');
      fs.appendChild(fb);
      card.appendChild(fs);

      var saved = state.answers[index];
      if (saved !== undefined) {
        var radio = options.querySelector('input[value="' + saved + '"]');
        if (radio) { radio.checked = true; }
        showFeedback(item.q, saved, card);
      } else {
        options.addEventListener('change', function (event) {
          var value = Number(event.target.value);
          state.answers[index] = value;
          saveAnswers();
          showFeedback(item.q, value, card);
          updateStatus();
        });
      }
      return card;
    }
    function updateStatus() {
      if (!status) { return; }
      var right = rightCount();
      if (state.mode === '1') {
        status.textContent = 'Вопрос ' + Math.min(state.pos + 1, list.length) + ' из ' +
          list.length + ' · правильных ответов: ' + right;
      } else {
        var start = Math.floor(state.pos / 5) * 5;
        var end = Math.min(start + 5, list.length);
        status.textContent = 'Пакет ' + (Math.floor(start / 5) + 1) + ' · вопросы ' +
          (start + 1) + '–' + end + ' из ' + list.length + ' · правильных ответов: ' + right;
      }
    }
    function showResult() {
      var right = rightCount();
      var total = list.length;
      var pct = total ? Math.round(right * 100 / total) : 0;
      var answered = Object.keys(state.answers).length;
      var best = null;
      try { best = JSON.parse(lsGet('quiz:best') || 'null'); } catch (e) { best = null; }
      if (!best || pct >= best.pct) {
        best = { pct: pct, right: right, total: total, at: new Date().toISOString() };
        lsSet('quiz:best', JSON.stringify(best));
      }
      if (!result) { return; }
      result.hidden = false;
      result.innerHTML = '<h2>Итог</h2>' +
        '<p class="quiz-score">Правильных ответов: <strong>' + right + ' из ' + total + '</strong> (' + pct + '%)</p>' +
        '<p class="muted">Отвечено вопросов: ' + answered + ' из ' + total + '</p>' +
        '<p class="muted">Лучший результат: ' + best.pct + '%' +
        (best.at ? ' (от ' + esc(new Date(best.at).toLocaleDateString('ru-RU')) + ')' : '') + '</p>' +
        '<div class="quiz-nav">' +
        '<button type="button" class="btn" data-quiz-again="1">Пройти заново</button>' +
        '<button type="button" class="btn" data-quiz-reset="1">Сбросить результат</button>' +
        '</div>';
      updateStatus();
    }
    function renderOne() {
      var item = list[state.pos];
      if (!item) { showResult(); return; }
      area.appendChild(buildQuestion(item, state.pos));
      var nav = document.createElement('div');
      nav.className = 'quiz-nav';
      var prev = mkButton('← Назад', 'btn', function () {
        if (state.pos > 0) { state.pos -= 1; render(); }
      });
      prev.disabled = state.pos === 0;
      var next = mkButton(state.pos >= list.length - 1 ? 'Показать итог' : 'Следующий вопрос →', 'btn btn-primary', function () {
        if (state.pos >= list.length - 1) { showResult(); } else { state.pos += 1; render(); }
      });
      nav.appendChild(prev);
      nav.appendChild(next);
      area.appendChild(nav);
    }
    function renderBatch() {
      var start = Math.floor(state.pos / 5) * 5;
      list.slice(start, start + 5).forEach(function (item, i) {
        area.appendChild(buildQuestion(item, start + i));
      });
      var nav = document.createElement('div');
      nav.className = 'quiz-nav';
      var prev = mkButton('← Назад', 'btn', function () {
        if (start >= 5) { state.pos = start - 5; render(); }
      });
      prev.disabled = start === 0;
      var last = start + 5 >= list.length;
      var next = mkButton(last ? 'Показать итог' : 'Следующие 5 →', 'btn btn-primary', function () {
        if (last) { showResult(); } else { state.pos = start + 5; render(); }
      });
      nav.appendChild(prev);
      nav.appendChild(next);
      area.appendChild(nav);
    }
    function render() {
      area.innerHTML = '';
      if (result) { result.hidden = true; result.innerHTML = ''; }
      if (state.mode === '1') { renderOne(); } else { renderBatch(); }
      updateStatus();
    }
    each('[data-quiz-mode]', function (btn) {
      btn.addEventListener('click', function () {
        state.mode = btn.getAttribute('data-quiz-mode');
        each('[data-quiz-mode]', function (other) {
          var active = other.getAttribute('data-quiz-mode') === state.mode;
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
          other.classList.toggle('is-active', active);
        });
        state.pos = 0;
        render();
      });
    });
    each('[data-quiz-reset]', function (btn) {
      btn.addEventListener('click', function () {
        lsDel('quiz:answers');
        lsDel('quiz:best');
        state.answers = {};
        state.pos = 0;
        render();
      });
    });
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) { return; }
      if (target.getAttribute('data-quiz-again')) {
        state.answers = {};
        state.pos = 0;
        render();
      }
      if (target.getAttribute('data-quiz-reset')) {
        lsDel('quiz:answers');
        lsDel('quiz:best');
        state.answers = {};
        state.pos = 0;
        render();
      }
    });
    render();
  }

  /* ---------------- переход к совпадению из поиска ---------------- */
  function initHashHighlight() {
    if (!window.location.hash) { return; }
    var target = document.getElementById(window.location.hash.slice(1));
    if (!target) { return; }
    target.classList.add('is-hit');
    if (target.scrollIntoView) { target.scrollIntoView({ block: 'center' }); }
  }

  function init() {
    initChecklists();
    initDoneButtons();
    initSearch();
    initSettings();
    initFlashcards();
    initQuiz();
    renderProgress();
    initHashHighlight();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
