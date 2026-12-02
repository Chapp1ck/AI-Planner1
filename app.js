/* =====================================================================
   app.js — стартовый скрипт Telegram Mini App «Планировщик задач»
   ---------------------------------------------------------------------
   Этап 1:
     - инициализация Telegram.WebApp;
     - адаптация под тему Telegram (светлая/тёмная);
     - safe-area + viewport;
     - имя пользователя из Telegram на экран;
     - список задач-карточек;
     - кнопка «Добавить задачу через ИИ» + реальный запрос к бэкенду ИИ.
   ===================================================================== */

'use strict';

/* ----------------------------- Константы ----------------------------- */

// Адрес бэкенда ИИ. Если backend отдаёт этот Mini App и API на одном origin, относительный путь подойдёт.
// Если backend на отдельном домене, замените на https://YOUR-BACKEND.example/api/ai/decompose.
// Никогда не класть сюда ключи ИИ или Telegram bot token.
const AI_API_URL = 'https://swift-jars-poke.loca.lt/';

// Версия фронтенда (для отладки).
const APP_VERSION = '0.1.0';

/* ------------------------- Хранилище задач --------------------------- */
// На этом этапе задачи хранятся в памяти (без сервера/localStorage).
// sampleTasks — демонстрация структуры карточки.
const sampleTasks = [
  {
    id: 'demo-1',
    title: 'Запустить Mini App в Telegram',
    description: 'Развернуть фронтенд по HTTPS и подключить бота.',
    priority: 'high',          // 'high' | 'medium' | 'low'
    status: 'in-progress',     // 'todo' | 'in-progress' | 'done'
    dueDate: null,             // ISO-строка или null
    tags: ['telegram', 'запуск'],
    subtasks: [
      { title: 'Файловая структура', done: true },
      { title: 'Разметка и стили', done: true },
      { title: 'Инициализация Telegram.WebApp', done: false },
    ],
    aiGenerated: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'demo-2',
    title: 'Подключить ИИ-бэкенд декомпозиции',
    description: 'Принимать текст/голос, возвращать подзадачи и приоритеты.',
    priority: 'medium',
    status: 'todo',
    dueDate: null,
    tags: ['backend', 'ai'],
    subtasks: [],
    aiGenerated: false,
    createdAt: new Date().toISOString(),
  },
];

let tasks = sampleTasks.slice();

/* ------------------------------ DOM ---------------------------------- */
const els = {};
let tg = null; // window.Telegram.WebApp

/* ===================== 1. Инициализация Telegram ===================== */

function initTelegram() {
  // SDK может отсутствовать при открытии вне Telegram.
  tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;

  if (!tg) {
    console.warn('[app] window.Telegram.WebApp не найден — fallback-режим вне Telegram.');
    // Подстроиться под системную тему.
    applySystemFallbackTheme();
    // Следить за сменой системной темы.
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', applySystemFallbackTheme);
    return;
  }

  // Сообщаем Telegram, что приложение готово к показу.
  try { tg.ready(); } catch (e) { console.warn('[app] tg.ready()', e); }

  // Разворачиваем на весь экран.
  try { tg.expand(); } catch (e) { console.warn('[app] tg.expand()', e); }

  // Применяем текущую тему Telegram.
  applyTelegramTheme();

  // Применяем размеры вьюпорта.
  updateViewport();

  // Подписываемся на события Telegram.
  if (typeof tg.onEvent === 'function') {
    tg.onEvent('themeChanged', onThemeChanged);
    tg.onEvent('viewportChanged', onViewportChanged);
    // Можно дополнительно: 'safeAreaChanged', 'contentSafeAreaChanged', 'activated', 'deactivated'
  }

  // Небольшая диагностика в консоль.
  console.info('[app] Telegram.WebApp инициализирован', {
    version: tg.version,
    platform: tg.platform,
    colorScheme: tg.colorScheme,
    viewportStableHeight: tg.viewportStableHeight,
    appVersion: APP_VERSION,
  });
}

/* Применяет тему Telegram к CSS-переменным и атрибутам. */
function applyTelegramTheme() {
  if (!tg) return;

  const scheme = tg.colorScheme === 'dark' ? 'dark' : 'light';
  const root = document.documentElement;

  // Атрибут для CSS и стилизации нативных контролов.
  root.setAttribute('data-theme', scheme);
  root.style.colorScheme = scheme;

  const params = tg.themeParams || {};
  const bg = params.bg_color || (scheme === 'dark' ? '#0e1621' : '#ffffff');
  const secondary = params.secondary_bg_color || (scheme === 'dark' ? '#17212b' : '#f1f1f1');

  // Цвет статус-бара браузера/WebView.
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', secondary);

  // Цвет шапки Telegram и фона. Методы могут отсутствовать в старых клиентах.
  try { tg.setHeaderColor('secondary_bg_color'); } catch (e) { /* ignore */ }
  try { tg.setBackgroundColor(bg); } catch (e) { /* ignore */ }

  // Дублируем часть параметров как CSS-переменные-фоллбэки.
  // (Обычно SDK сам выставляет --tg-theme-*; здесь подстраховка.)
  if (params.bg_color) root.style.setProperty('--tg-theme-bg-color', params.bg_color);
  if (params.text_color) root.style.setProperty('--tg-theme-text-color', params.text_color);
  if (params.hint_color) root.style.setProperty('--tg-theme-hint-color', params.hint_color);
  if (params.link_color) root.style.setProperty('--tg-theme-link-color', params.link_color);
  if (params.button_color) root.style.setProperty('--tg-theme-button-color', params.button_color);
  if (params.button_text_color) root.style.setProperty('--tg-theme-button-text-color', params.button_text_color);
  if (params.secondary_bg_color) root.style.setProperty('--tg-theme-secondary-bg-color', params.secondary_bg_color);
  if (params.header_bg_color) root.style.setProperty('--tg-theme-header-bg-color', params.header_bg_color);
  if (params.section_bg_color) root.style.setProperty('--tg-theme-section-bg-color', params.section_bg_color);
}

function onThemeChanged() {
  applyTelegramTheme();
}

function onViewportChanged() {
  updateViewport();
}

/* Обновляет высоту приложения под реальный размер окна Telegram. */
function updateViewport() {
  if (!tg) return;
  const h = typeof tg.viewportStableHeight === 'number' ? tg.viewportStableHeight : tg.viewportHeight;
  if (typeof h === 'number' && h > 0) {
    document.documentElement.style.setProperty('--app-viewport-height', h + 'px');
  }
}

/* Fallback-тема вне Telegram. */
function applySystemFallbackTheme() {
  const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const root = document.documentElement;
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.style.colorScheme = dark ? 'dark' : 'light';
}

/* ===================== 2. Пользователь из Telegram =================== */

function renderUser() {
  // initDataUnsafe — ТОЛЬКО для отображения. НЕ доверять для безопасности!
  // Для авторизации передавайте сырой tg.initData на бэкенд и проверяйте HMAC-подпись.
  const user = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) ? tg.initDataUnsafe.user : null;

  const firstName = user && user.first_name ? String(user.first_name).trim() : '';
  const lastName = user && user.last_name ? String(user.last_name).trim() : '';
  const username = user && user.username ? String(user.username).trim() : '';

  const displayName =
    (firstName + ' ' + lastName).trim() ||
    firstName ||
    username ||
    'Гость';

  // Печать имени на экран для проверки (требование этапа 1).
  if (els.userName) {
    els.userName.textContent = displayName;
    els.userName.title = username ? '@' + username : displayName;
    els.userName.setAttribute('aria-label', 'Пользователь: ' + displayName);
  }

  // Аватар-инициалы.
  if (els.userAvatar) els.userAvatar.textContent = getInitials(displayName);

  // Язык интерфейса из Telegram (если задан).
  if (user && user.language_code) {
    document.documentElement.lang = String(user.language_code);
  }

  // Для отладки на этом этапе выводим в консоль.
  console.log('[app] Пользователь Telegram:', displayName, user || null);

  // Сырой initData для будущей серверной проверки (на клиенте НЕ проверяем!).
  if (tg && tg.initData) {
    console.log('[app] tg.initData получен (длина ' + tg.initData.length + '). Проверять подпись на бэкенде.');
  }
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* ===================== 3. Рендер карточек задач ====================== */

function renderTasks() {
  if (!els.taskList) return;

  els.taskList.innerHTML = '';

  if (els.taskCounter) els.taskCounter.textContent = String(tasks.length);

  if (!tasks.length) {
    if (els.emptyState) els.emptyState.hidden = false;
    return;
  }
  if (els.emptyState) els.emptyState.hidden = true;

  const frag = document.createDocumentFragment();
  for (const task of tasks) frag.appendChild(buildTaskCard(task));
  els.taskList.appendChild(frag);
}

function buildTaskCard(task) {
  const li = document.createElement('li');
  const done = task.status === 'done';
  const title = escapeHtml(task.title || 'Без названия');
  const desc = escapeHtml(task.description || '');
  const priority = normalizePriority(task.priority);
  const priorityLabel = priorityLabelRu(priority);
  const due = formatDate(task.dueDate);
  const tags = Array.isArray(task.tags) ? task.tags : [];
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];

  li.className = 'task-card' + (done ? ' is-done' : '');
  li.setAttribute('role', 'listitem');
  li.dataset.id = String(task.id != null ? task.id : '');
  li.dataset.status = task.status || 'todo';

  const subtasksHtml = subtasks.length
    ? '<div class="subtasks">' + subtasks.map(function (s) {
        const sdone = !!(s && s.done);
        const stext = escapeHtml((s && (s.title || s.text)) || '');
        return '<div class="subtask' + (sdone ? ' is-done' : '') + '">' +
                 '<span class="subtask__dot" aria-hidden="true"></span>' +
                 '<span class="subtask__text">' + stext + '</span>' +
               '</div>';
      }).join('') + '</div>'
    : '';

  const tagsHtml = tags.length
    ? '<div class="task-card__tags">' +
        tags.map(function (t) { return '<span class="tag">' + escapeHtml(String(t)) + '</span>'; }).join('') +
      '</div>'
    : '';

  const dueHtml = due
    ? '<span class="badge due" aria-label="Срок">📅 ' + due + '</span>'
    : '';

  const aiBadge = task.aiGenerated
    ? '<span class="badge" aria-label="Создано ИИ">🤖 ИИ</span>'
    : '';

  li.innerHTML =
    '<div class="task-card__top">' +
      '<input type="checkbox" class="check task-card__check" data-action="toggle"' +
             ' aria-label="' + (done ? 'Вернуть в работу' : 'Отметить выполненной') + ': ' + title + '"' +
             (done ? ' checked' : '') + '>' +
      '<div class="task-card__main">' +
        '<div class="task-card__title">' + title + '</div>' +
        (desc ? '<p class="task-card__desc">' + desc + '</p>' : '') +
      '</div>' +
      '<div class="task-card__actions">' +
        '<button class="icon-btn icon-btn--danger" type="button" data-action="remove"' +
                ' aria-label="Удалить задачу: ' + title + '" title="Удалить">✕</button>' +
      '</div>' +
    '</div>' +
    '<div class="task-card__body">' +
      '<div class="task-card__meta">' +
        '<span class="badge priority priority--' + priority + '" aria-label="Приоритет">' + priorityLabel + '</span>' +
        dueHtml + aiBadge +
      '</div>' +
      tagsHtml + subtasksHtml +
    '</div>';

  return li;
}

function normalizePriority(p) {
  p = String(p || '').toLowerCase();
  if (p === 'high' || p === 'высокий' || p === 'p1' || p === 'urgent') return 'high';
  if (p === 'low' || p === 'низкий' || p === 'p3') return 'low';
  return 'medium';
}

function priorityLabelRu(p) {
  if (p === 'high') return 'Высокий';
  if (p === 'low') return 'Низкий';
  return 'Средний';
}

/* Форматирование даты для карточки. */
function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return escapeHtml(String(iso));
  try {
    return escapeHtml(d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }));
  } catch (e) {
    return escapeHtml(String(iso));
  }
}

/* ===================== 4. Действия с задачами ======================== */

function toggleTask(id) {
  const task = tasks.find(function (t) { return String(t.id) === String(id); });
  if (!task) return;
  task.status = task.status === 'done' ? 'todo' : 'done';
  renderTasks();
  haptic('selectionChanged');
}

function removeTask(id) {
  const before = tasks.length;
  tasks = tasks.filter(function (t) { return String(t.id) !== String(id); });
  if (tasks.length !== before) {
    renderTasks();
    showToast('Задача удалена');
    haptic('medium');
  }
}

/* Делегирование кликов по карточкам. */
function bindTaskListEvents() {
  if (!els.taskList) return;
  els.taskList.addEventListener('click', function (e) {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const card = e.target.closest('.task-card');
    if (!card) return;
    const id = card.dataset.id;
    const action = actionEl.dataset.action;

    if (action === 'remove') {
      e.preventDefault();
      removeTask(id);
    }
    // 'toggle' обрабатывается через 'change' чекбокса, чтобы не дублировать.
  });

  // Чекбокс выполнения.
  els.taskList.addEventListener('change', function (e) {
    const check = e.target.closest('input[type="checkbox"][data-action="toggle"]');
    if (!check) return;
    const card = e.target.closest('.task-card');
    if (!card) return;
    toggleTask(card.dataset.id);
  });
}

/* ===================== 5. Добавление через ИИ ======================== */

async function handleAiSubmit(event) {
  event.preventDefault();

  const input = els.aiInput;
  const rawText = (input ? input.value : '').trim();

  if (!rawText) {
    showToast('Введите текст задачи');
    if (input) input.focus();
    return;
  }

  setBusy(true);
  haptic('light');

  try {
    const created = await sendToAI(rawText);   // ИИ-бэкенд
    const list = Array.isArray(created) ? created : [];

    tasks = list.concat(tasks);
    renderTasks();

    if (input) input.value = '';
    showToast(list.length
      ? ('ИИ добавил задач: ' + list.length)
      : 'Готово');
    haptic('success');
  } catch (err) {
    console.error('[app] Ошибка обработки ИИ:', err);
    showToast('Не удалось обработать задачу через ИИ');
    haptic('error');
  } finally {
    setBusy(false);
  }
}

/**
 * Отправка задачи на обработку ИИ через СВОЙ бэкенд.
 * ---------------------------------------------------------------
 * Клиент не вызывает LLM напрямую и не хранит ключи ИИ.
 *
 * На сервер отправляется:
 *   - text: текст пользователя;
 *   - initData: сырой Telegram.WebApp.initData для проверки HMAC на сервере;
 *   - timezone / language / existingTasks для контекста.
 *
 * Бэкенд должен вернуть JSON вида:
 *   { "tasks": [ { title, description, priority, status, dueDate, tags, subtasks } ] }
 */
async function sendToAI(rawText) {
  const initData = (tg && tg.initData) ? tg.initData : '';
  const user = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) ? tg.initDataUnsafe.user : null;

  const response = await fetch(AI_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Сырой initData — для серверной проверки подписи. Не использовать initDataUnsafe как доказательство.
      'X-Telegram-Init-Data': initData,
    },
    body: JSON.stringify({
      text: rawText,
      initData: initData,
      timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
      language: (user && user.language_code) || document.documentElement.lang || 'ru',
      // Текущие задачи для контекста; НЕ использовать как доказательство прав/личности.
      existingTasks: tasks.map(function (t) {
        return {
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          tags: t.tags,
        };
      }),
      // На сервере вытащить user.id только из проверенного initData, а не доверять клиенту.
    }),
  });

  let data = null;
  try { data = await response.json(); } catch (e) { data = null; }

  if (!response.ok) {
    const message = (data && (data.error || data.message)) || ('AI backend error: ' + response.status);
    throw new Error(message);
  }

  // Ожидаемый формат от ИИ-бэкенда:
  // { tasks: [ { title, description, priority, dueDate, tags, subtasks: [{title,done}] } ] }
  return Array.isArray(data && data.tasks) ? data.tasks.map(normalizeAiTask) : [];
}

// Приведение задачи от ИИ-бэкенда к единому виду.
function normalizeAiTask(t) {
  t = t || {};
  return {
    id: t.id != null ? String(t.id) : ('ai-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
    title: String(t.title || t.text || 'Без названия'),
    description: String(t.description || ''),
    priority: normalizePriority(t.priority),
    status: ['todo', 'in-progress', 'done'].indexOf(t.status) >= 0 ? t.status : 'todo',
    dueDate: t.dueDate || t.due_date || null,
    tags: Array.isArray(t.tags) ? t.tags.map(String) : [],
    subtasks: Array.isArray(t.subtasks)
      ? t.subtasks.map(function (s) {
          return { title: String((s && (s.title || s.text)) || ''), done: !!(s && s.done) };
        })
      : [],
    aiGenerated: true,
    createdAt: t.createdAt || new Date().toISOString(),
  };
}

/* Состояние занятости кнопки. */
function setBusy(busy) {
  if (!els.aiSubmit) return;
  els.aiSubmit.disabled = !!busy;
  els.aiSubmit.classList.toggle('is-busy', !!busy);
  els.aiSubmit.setAttribute('aria-busy', busy ? 'true' : 'false');
  const spinner = els.aiSubmit.querySelector('.btn__spinner');
  if (spinner) spinner.hidden = !busy;
  if (els.aiInput) els.aiInput.disabled = !!busy;
}

/* ===================== 6. Тактильная отдача ========================== */

function haptic(kind) {
  try {
    if (!tg || !tg.HapticFeedback) return;
    if (kind === 'success' || kind === 'error' || kind === 'warning') {
      tg.HapticFeedback.notificationOccurred(kind);
    } else if (kind === 'selectionChanged') {
      tg.HapticFeedback.selectionChanged();
    } else {
      // 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'
      tg.HapticFeedback.impactOccurred(kind || 'light');
    }
  } catch (e) { /* не все клиенты поддерживают */ }
}

/* ===================== 7. Тост ======================================= */

let toastTimer = null;
function showToast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2400);
}

/* ===================== 8. Утилиты ==================================== */

// Экранирование при вставке в innerHTML (данные могут прийти от ИИ/пользователя).
function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return ch;
    }
  });
}

/* ===================== 9. Инициализация DOM ========================== */

function cacheEls() {
  els.app = document.getElementById('app');
  els.userName = document.getElementById('userName');
  els.userAvatar = document.getElementById('userAvatar');
  els.taskList = document.getElementById('taskList');
  els.emptyState = document.getElementById('emptyState');
  els.taskCounter = document.getElementById('taskCounter');
  els.aiForm = document.getElementById('aiForm');
  els.aiInput = document.getElementById('aiInput');
  els.aiSubmit = document.getElementById('aiSubmit');
  els.toast = document.getElementById('toast');
}

function bindEvents() {
  if (els.aiForm) els.aiForm.addEventListener('submit', handleAiSubmit);
  bindTaskListEvents();
}

function main() {
  cacheEls();
  initTelegram();   // 1) Telegram + тема + viewport
  renderUser();     // 2) имя пользователя из Telegram на экран
  renderTasks();    // 3) карточки задач
  bindEvents();     // 4) обработчики
}

// Запуск после готовности DOM (app.js подключён с defer).
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
