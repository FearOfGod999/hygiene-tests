'use strict';

const modules = {
  radiation: {
    title: 'Радиационная гигиена',
    description: 'Проверьте знания об ионизирующем излучении, дозиметрии и радиационной защите.',
    bank: radiationQuestions
  },
  military: {
    title: 'Военная гигиена',
    description: 'Проверьте знания о водоснабжении, питании и размещении войск в полевых условиях.',
    bank: militaryQuestions
  }
};
const sources = {
  main: 'radiatsia2.pdf',
  full: 'Гигиена все тесты.pdf',
  military1: 'Военная гигиена 1.pdf',
  military2: 'Военная гигиена 2.pdf'
};
let active, questions, allIds, preferences, attempt, lastFull;
const sessions = new Map();
const alphabet = 'АБВГДЕЖЗ';
const app = document.querySelector('#app');
const homeButton = document.querySelector('#back-home');
const alarm = document.querySelector('#alert');
const alarmTitle = document.querySelector('#alarm-title');
const alarmText = document.querySelector('#alarm-text');
const originalAlarm = { title: alarmTitle.textContent, text: alarmText.textContent };
const help = document.querySelector('#help');
const numberFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const labels = { correct: 'Верно', partial: 'Частично', wrong: 'Неверно' };

let view = 'catalog';
let reviewFilter = 'all';
let mapOpen = false;

function storageKey(id) {
  return `hygiene-tests:${id}:1`;
}

function openSection(focus = true) {
  const id = location.hash.slice(1);
  active = Object.hasOwn(modules, id) ? id : null;
  document.body.dataset.section = active || 'catalog';
  document.title = active ? `${modules[active].title} — Тесты по гигиене` : 'Тесты по гигиене';
  if (!active) return render('catalog', focus);
  const saved = sessions.get(active) ?? readSaved(active);
  preferences = { shuffleQuestions: false, shuffleOptions: false, ...saved.preferences };
  attempt = saved.attempt ?? null;
  lastFull = saved.lastFull ?? null;
  questions = new Map(modules[active].bank.map(question => [question.id, question]));
  allIds = [...questions.keys()];
  render('home', focus);
}

function readSaved(id) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(id))) ?? {};
  } catch {
    return {};
  }
}

function save() {
  sessions.set(active, { preferences, attempt, lastFull });
  try {
    localStorage.setItem(storageKey(active), JSON.stringify({ preferences, attempt, lastFull }));
  } catch {
    // The current attempt remains available when storage is disabled.
  }
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function credit(entry) {
  const correct = questions.get(entry.id).correct;
  const hits = entry.selected.filter(index => correct.includes(index)).length;
  const extras = entry.selected.length - hits;
  return hits / (correct.length + extras);
}

function statusOf(entry) {
  if (!entry.checked) return 'pending';
  const fraction = credit(entry);
  if (fraction === 1) return 'correct';
  return fraction > 0 ? 'partial' : 'wrong';
}

function resultOf(run) {
  const counts = { correct: 0, partial: 0, wrong: 0 };
  let total = 0;
  for (const entry of run.entries) {
    counts[statusOf(entry)] += 1;
    total += credit(entry);
  }
  const score = Number((total / run.entries.length * 100).toFixed(10));
  return { counts, score };
}

function formatScore(score) {
  return numberFormat.format(Math.floor((score + 1e-9) * 10) / 10);
}

function start(ids = allIds, mode = 'full') {
  const order = preferences.shuffleQuestions ? shuffle(ids) : ids;
  attempt = {
    mode,
    position: 0,
    done: false,
    entries: order.map(id => {
      const optionIds = questions.get(id).options.map((_, index) => index);
      return {
        id,
        order: preferences.shuffleOptions ? shuffle(optionIds) : optionIds,
        selected: [],
        checked: false
      };
    })
  };
  save();
  render('quiz');
}

function repeatErrors() {
  const ids = attempt.entries.filter(entry => credit(entry) < 1).map(entry => entry.id);
  if (ids.length) start(ids, 'retry');
}

function render(destination, focus = true) {
  if (view !== 'quiz') mapOpen = false;
  view = destination;
  help.hidden = view !== 'catalog';
  homeButton.hidden = view === 'catalog';
  homeButton.querySelector('span').textContent = view === 'home' ? 'Все разделы' : 'К настройкам';
  document.querySelector('.brand-mark').innerHTML = icon(active || 'book');
  const content = { catalog: renderCatalog, home: renderHome, quiz: renderQuiz, result: renderResult, review: renderReview };
  app.innerHTML = content[view]();
  if (focus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    app.querySelector('h1').focus({ preventScroll: true });
  }
}

function renderCatalog() {
  const cards = Object.entries(modules).map(([id, section]) => {
    const run = (sessions.get(id) ?? readSaved(id)).attempt;
    const progress = run && !run.done
      ? ` · ${run.mode === 'retry' ? 'Повтор' : 'Проверено'} ${run.entries.filter(item => item.checked).length} из ${run.entries.length}`
      : '';
    return `
      <a class="module-card ${id}" href="#${id}">
        <div class="cover" aria-hidden="true"></div>
        <span class="module-symbol">${icon(id)}</span>
        <div class="module-copy">
          <h2>${section.title}</h2>
          <span>${icon('list')} ${section.bank.length} вопросов${progress}</span>
        </div>
        <span class="go">${icon('arrow')}</span>
      </a>`;
  }).join('');
  return `
    <section class="catalog">
      <h1 class="enter" tabindex="-1">Выберите раздел</h1>
      <div class="modules">${cards}</div>
    </section>`;
}

function renderHome() {
  const incomplete = attempt && !attempt.done;
  const continueLabel = incomplete ? 'Продолжить тест' : 'Начать тест';
  return `
    <section class="hero enter">
      <div class="hero-photo" aria-hidden="true"></div>
      <div class="hero-content">
        <h1 tabindex="-1">${modules[active].title.replace(' ', '<br class="hero-break"> ')}</h1>
        <p>${modules[active].description}</p>
        <div class="hero-facts" aria-label="Параметры модуля">
          <div><strong>${allIds.length}</strong><span>вопросов</span></div>
          <div><strong>100</strong><span>макс. баллов</span></div>
          <div><strong>70</strong><span>проходной балл</span></div>
        </div>
      </div>
    </section>
    <section class="setup" aria-labelledby="setup-title">
      <div class="setup-heading">
        <div class="setup-mark">${icon('sliders')}</div>
        <div>
          <h2 id="setup-title">Настройки теста</h2>
          <p>${incomplete ? 'Текущая попытка сохранена. Настройки применятся к следующей.' : 'Задайте порядок перед началом.'}</p>
        </div>
      </div>
      <div class="settings">
        ${setting('shuffleQuestions', 'shuffle', 'Перемешать вопросы')}
        ${setting('shuffleOptions', 'options', 'Перемешать варианты ответов')}
      </div>
      <div class="setup-footer">
        <p>Без таймера. Проверка после каждого вопроса.</p>
        <div class="actions">
          ${attempt?.done ? '<button type="button" class="button secondary" data-action="latest">Последний результат</button>' : ''}
          <button type="button" class="button primary" data-action="${incomplete ? 'resume' : 'start'}">${continueLabel} ${icon('arrow')}</button>
        </div>
      </div>
    </section>`;
}

function setting(name, symbol, title) {
  return `
    <label class="setting">
      ${icon(symbol)}
      <span class="setting-label">${title}</span>
      <input type="checkbox" role="switch" name="${name}" ${preferences[name] ? 'checked' : ''}>
      <span class="switch" aria-hidden="true"></span>
    </label>`;
}

function renderQuiz() {
  const entry = attempt.entries[attempt.position];
  const question = questions.get(entry.id);
  const multi = question.correct.length > 1;
  const checked = attempt.entries.filter(item => item.checked).length;
  const length = attempt.entries.length;
  const position = attempt.position + 1;
  const state = statusOf(entry);
  const feedback = {
    correct: ['Верно', 'Все правильные варианты выбраны.'],
    partial: ['Частично верно', 'Сверьте отмеченные и пропущенные варианты.'],
    wrong: ['Неверно', 'Правильные варианты выделены.']
  };

  return `
    <div class="quiz-layout">
      <section class="quiz-panel enter" aria-labelledby="question-title">
        <div class="question-overline">
          <span class="question-count">Вопрос ${position} <span>/ ${length}</span></span>
          <span class="answer-type">${multi ? 'Несколько ответов' : 'Один ответ'}</span>
        </div>
        <h1 id="question-title" tabindex="-1">${escapeHtml(question.prompt)}</h1>
        <p id="instruction" class="instruction">${multi ? 'Отметьте все подходящие варианты.' : 'Выберите один вариант.'}</p>
        <form id="question-form" aria-labelledby="question-title" aria-describedby="instruction">
          <fieldset class="choices" aria-label="Варианты ответа" ${entry.checked ? 'disabled' : ''}>
            ${entry.order.map((choice, index) => optionMarkup(entry, question, choice, index, multi)).join('')}
          </fieldset>
          ${entry.checked ? `
            <div class="feedback ${state}" role="status">
              ${icon(state === 'correct' ? 'check' : state === 'partial' ? 'options' : 'cross')}
              <div><strong>${feedback[state][0]}</strong><p>${feedback[state][1]}${question.source.inferred ? ' Ключ требует сверки.' : ''}</p></div>
              <span>${formatScore(credit(entry) * 100)}%</span>
            </div>` : ''}
          <div class="quiz-actions">
            ${entry.checked
              ? `<button type="button" class="button primary" data-action="next">${checked === length ? 'Показать результат' : 'Следующий вопрос'} ${icon('arrow')}</button>`
              : `<button type="submit" class="button primary" ${entry.selected.length ? '' : 'disabled'}>Проверить ответ ${icon('check')}</button>`}
          </div>
        </form>
      </section>
      <aside class="progress-panel" aria-labelledby="progress-title">
        <h2 id="progress-title">${attempt.mode === 'retry' ? 'Повтор ошибок' : 'Ход теста'}</h2>
        <div class="progress-caption"><span>Проверено</span><strong>${checked} / ${length}</strong></div>
        <progress value="${checked}" max="${length}" aria-label="Проверено вопросов"></progress>
        <button class="map-toggle subtle" type="button" aria-controls="map" aria-expanded="${mapOpen}" data-action="map">${mapOpen ? 'Скрыть вопросы' : 'Все вопросы'} ${icon('down')}</button>
        <div class="question-map" id="map">
          ${attempt.entries.map((item, index) => `
            <button type="button" data-index="${index}" aria-current="${index === attempt.position ? 'step' : 'false'}"
              aria-label="Вопрос ${index + 1}, ${labels[statusOf(item)] || 'не проверен'}"
              class="map-cell ${statusOf(item)} ${index === attempt.position ? 'current' : ''}">${index + 1}</button>`).join('')}
        </div>
      </aside>
    </div>`;
}

function responseInfo(entry, question, choice) {
  const selected = entry.selected.includes(choice);
  const right = question.correct.includes(choice);
  if (right) return { selected, state: 'correct', note: selected ? 'Верный выбор' : 'Пропущен' };
  return { selected, state: selected ? 'wrong' : '', note: selected ? 'Лишний выбор' : '' };
}

function optionMarkup(entry, question, choice, index, multi) {
  const { selected, state, note } = responseInfo(entry, question, choice);
  return `
    <label class="choice ${entry.checked ? state : ''}">
      <input type="${multi ? 'checkbox' : 'radio'}" name="answer" value="${choice}" ${selected ? 'checked' : ''}>
      <span class="choice-letter" aria-hidden="true">${alphabet[index]}</span>
      <span class="choice-content"><span>${escapeHtml(question.options[choice])}</span>${entry.checked && note ? `<small>${note}</small>` : ''}</span>
      <span class="choice-indicator ${multi ? '' : 'round'}" aria-hidden="true">${icon(entry.checked && state === 'wrong' ? 'cross' : 'check')}</span>
    </label>`;
}

function renderResult() {
  const { score, counts } = resultOf(attempt);
  const retry = attempt.mode === 'retry';
  const passed = score >= 70;
  return `
    <section class="result-panel ${!retry && !passed ? 'failed' : ''} enter" aria-labelledby="result-title">
      <div class="result-main">
        <div>
          <h1 id="result-title" tabindex="-1">${retry ? 'Результат повтора' : 'Результат теста'}</h1>
          <p class="result-note">${retry ? 'Баллы за вопросы из повторной попытки.' : (passed ? 'Проходной балл набран.' : 'Проходной балл — 70.')}</p>
        </div>
        <div class="score" aria-label="${formatScore(score)} из 100 баллов"><strong>${formatScore(score)}</strong><span>/ 100</span></div>
      </div>
      <div class="score-scale">
        <progress value="${score}" max="100" aria-label="Итоговый балл"></progress>
        ${retry ? '' : '<span class="pass-marker" aria-hidden="true"></span>'}
      </div>
      <dl class="result-stats">
        ${Object.entries(counts).map(([state, number]) => `<div class="${state}"><dt>${labels[state]}</dt><dd>${number}</dd></div>`).join('')}
      </dl>
      <div class="actions result-actions">
        <button type="button" class="button primary" data-action="review">Посмотреть ответы ${icon('arrow')}</button>
        ${counts.partial + counts.wrong ? `<button type="button" class="button secondary" data-action="retry">${icon('repeat')} Повторить ошибки</button>` : ''}
        <button type="button" class="button secondary" data-action="settings">${icon('sliders')} К настройкам теста</button>
      </div>
      <div class="actions result-bottom">
        <button type="button" class="subtle" data-action="start">Пройти весь тест заново</button>
        ${retry && lastFull ? '<button type="button" class="subtle" data-action="original">К исходному результату</button>' : ''}
      </div>
    </section>`;
}

function renderReview() {
  const entries = attempt.entries.map((entry, index) => ({ entry, index }));
  const mistakes = entries.filter(({ entry }) => credit(entry) < 1);
  const visible = reviewFilter === 'errors' ? mistakes : entries;
  return `
    <section class="review enter" aria-labelledby="review-title">
      <button type="button" class="subtle" data-action="latest">${icon('back')} К результату</button>
      <div class="review-heading">
        <h1 id="review-title" tabindex="-1">Разбор ответов</h1>
        ${mistakes.length ? `<button type="button" class="button secondary" data-action="retry">${icon('repeat')} Повторить ошибки</button>` : ''}
      </div>
      <div class="review-filters" role="group" aria-label="Фильтр ответов">
        <button type="button" data-filter="all" aria-pressed="${reviewFilter === 'all'}">Все <span>${entries.length}</span></button>
        <button type="button" data-filter="errors" aria-pressed="${reviewFilter === 'errors'}">С ошибками <span>${mistakes.length}</span></button>
      </div>
      <div class="review-list">
        ${visible.map(({ entry, index }) => reviewItem(entry, index)).join('') || '<p class="review-empty">Все ответы верны.</p>'}
      </div>
    </section>`;
}

function reviewItem(entry, index) {
  const question = questions.get(entry.id);
  const status = statusOf(entry);
  const source = sources[question.source.file];
  const options = entry.order.map((choice, index) => {
    const { state, note } = responseInfo(entry, question, choice);
    return `<li class="${state}"><span class="review-letter">${alphabet[index]}.</span> <span>${escapeHtml(question.options[choice])}</span>${note ? `<small>${note}</small>` : ''}</li>`;
  }).join('');

  return `
    <details class="review-item ${status}">
      <summary>
        <span class="review-number">${String(index + 1).padStart(2, '0')}</span>
        <span class="review-question">${escapeHtml(question.prompt)}</span>
        <span class="review-status">${labels[status]}</span>
        ${icon('down')}
      </summary>
      <ul>${options}</ul>
      <p class="review-meta">${formatScore(credit(entry) * 100)}% за вопрос · ${source}, стр. ${question.source.page}${question.source.inferred ? ' · Ключ восстановлен по неполным ответам, требуется сверка' : ''}</p>
    </details>`;
}

function finishAttempt() {
  attempt.done = true;
  if (attempt.mode === 'full') lastFull = attempt;
  save();
  render('result');
  const { score } = resultOf(attempt);
  if (attempt.mode === 'full' && score < 70) {
    alarm.querySelector('use').setAttribute('href', '#i-' + active);
    if (active === 'military') {
      alarmTitle.textContent = 'Пока меньше 70 баллов';
      alarmText.textContent = 'Разберите ответы и повторите вопросы, в которых были ошибки.';
    } else {
      alarmTitle.textContent = originalAlarm.title;
      alarmText.textContent = originalAlarm.text;
    }
    document.querySelector('#alarm-score').textContent = `${formatScore(score)} / 100`;
    alarm.showModal();
  }
}

function openReview() {
  reviewFilter = 'all';
  render('review');
}

help.addEventListener('click', () => document.querySelector('#guide').showModal());
homeButton.addEventListener('click', () => {
  if (view === 'home') location.hash = '';
  else render('home');
});
window.addEventListener('hashchange', () => {
  alarm.close();
  document.querySelector('#guide').close();
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(() => openSection());
  } else {
    openSection();
  }
});

app.addEventListener('change', event => {
  const input = event.target;
  if (view === 'home' && Object.hasOwn(preferences, input.name)) {
    preferences[input.name] = input.checked;
    save();
  }
  if (view === 'quiz' && input.name === 'answer') {
    const entry = attempt.entries[attempt.position];
    if (entry.checked) return;
    entry.selected = [...app.querySelectorAll('input[name=answer]:checked')].map(option => Number(option.value));
    app.querySelector('button[type=submit]').disabled = !entry.selected.length;
    save();
  }
});

app.addEventListener('submit', event => {
  event.preventDefault();
  if (view !== 'quiz' || event.target.id !== 'question-form') return;
  const entry = attempt.entries[attempt.position];
  if (entry.checked || !entry.selected.length) return;
  entry.checked = true;
  save();
  render('quiz', false);
  app.querySelector('[data-action=next]').focus();
});

app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.index !== undefined) {
    attempt.position = Number(button.dataset.index);
    mapOpen = false;
    save();
    render('quiz');
    return;
  }
  if (button.dataset.filter) {
    reviewFilter = button.dataset.filter;
    render('review', false);
    app.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    return;
  }
  switch (button.dataset.action) {
    case 'map':
      mapOpen = !mapOpen;
      button.setAttribute('aria-expanded', mapOpen);
      button.firstChild.textContent = mapOpen ? 'Скрыть вопросы ' : 'Все вопросы ';
      break;
    case 'settings': render('home'); break;
    case 'start': start(); break;
    case 'resume': render('quiz'); break;
    case 'latest': render('result'); break;
    case 'review': openReview(); break;
    case 'retry': repeatErrors(); break;
    case 'original':
      attempt = lastFull;
      save();
      render('result');
      break;
    case 'next':
      if (!attempt.entries[attempt.position].checked) return;
      const next = attempt.entries.findIndex((entry, index) => index > attempt.position && !entry.checked);
      const pending = next < 0 ? attempt.entries.findIndex(entry => !entry.checked) : next;
      if (pending < 0) {
        finishAttempt();
      } else {
        attempt.position = pending;
        save();
        render('quiz');
      }
      break;
  }
});

document.querySelector('#alarm-review').addEventListener('click', () => {
  alarm.close();
  openReview();
});
document.querySelector('#alarm-retry').addEventListener('click', () => {
  alarm.close();
  repeatErrors();
});
document.querySelector('#alarm-close').addEventListener('click', () => alarm.close());

openSection(false);
