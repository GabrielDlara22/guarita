// Guarita — estado da aplicação, persistência e navegação.
import { World } from '../core/world.js';
import { Cli } from '../core/cli.js';
import { createLab } from '../core/lab.js';
import { LESSONS } from '../lessons/lessons.js';
import { startState, applySetup, newCtx } from '../lessons/runner.js';
import { renderLesson, updateMission } from './lesson.js';
import { renderPage, NAV } from './pages.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KEY = 'guarita:v1';

export const app = {
  world: null,
  fw: 'FW-MATRIZ',
  mode: 'aula',
  page: 'topologia',
  lessonIdx: 0,
  completed: new Set(),
  ctx: newCtx(),
  quizAnswers: {},
  hintsShown: {},
  clis: {},
  term: { 'FW-MATRIZ': [], 'FW-FILIAL': [] },
  lastTrace: null,
  labWorld: null,

  cli(fw = app.fw) {
    if (!app.clis[fw] || app.clis[fw].world !== app.world) app.clis[fw] = new Cli(app.world, fw);
    return app.clis[fw];
  },

  /** Executa um roteiro de CLI (usado pelos formulários). Retorna { ok, out, hint, line }. */
  runScript(fw, script) {
    const backup = JSON.stringify(app.world.toJSON());
    const cli = new Cli(app.world, fw);
    for (const raw of script.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const r = cli.exec(line);
      if (r.error) {
        const restored = World.fromJSON(JSON.parse(backup));
        app.world.fws = restored.fws;
        app.world.touch();
        return { ok: false, out: r.out, hint: r.hint, line };
      }
    }
    while (cli.depth) cli.exec('end');
    app.ctx.cmds.push({ fw, line: script.split('\n')[0].trim() });
    app.world.touch();
    app.changed();
    return { ok: true };
  },

  recordCmd(fw, line) { app.ctx.cmds.push({ fw, line }); if (app.ctx.cmds.length > 400) app.ctx.cmds.splice(0, 100); },
  recordTrace(t) { app.ctx.traces.push(t); if (app.ctx.traces.length > 200) app.ctx.traces.splice(0, 50); },

  changed({ page = true } = {}) {
    app.world.touch();
    save();
    if (page) renderPage();
    updateMission();
    renderNavBadges();
  },

  go(page) { app.page = page; save(); renderNav(); renderPage(); },
  setFw(fw) { app.fw = fw; $('#fw').value = fw; save(); renderPage(); },

  /** Abre um capítulo. fresh=true monta o laboratório padrão daquele capítulo. */
  openLesson(i, { fresh = true } = {}) {
    app.lessonIdx = i;
    if (fresh) {
      app.world = startState(i);
    } else {
      applySetup(app.world, LESSONS[i]);
      app.world.touch();
    }
    app.clis = {};
    app.term = { 'FW-MATRIZ': [], 'FW-FILIAL': [] };
    app.lastTrace = null;
    app.hintsShown[LESSONS[i].id] = 0;
    save();
    renderLesson();
    renderPage();
    renderNavBadges();
    $('#lesson').scrollTop = 0;
  },

  resetLab() {
    app.world = app.mode === 'aula' ? startState(app.lessonIdx) : createLab();
    app.clis = {};
    app.term = { 'FW-MATRIZ': [], 'FW-FILIAL': [] };
    app.lastTrace = null;
    app.changed();
    if (app.mode === 'aula') renderLesson();
  },

  setMode(mode) {
    if (mode === app.mode) return;
    // cada modo tem o seu laboratório
    if (mode === 'lab') { app.aulaWorld = app.world; app.world = app.labWorld ?? createLab(); }
    else { app.labWorld = app.world; app.world = app.aulaWorld ?? startState(app.lessonIdx); }
    app.mode = mode;
    app.clis = {};
    $$('.mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('#layout').classList.toggle('lab', mode === 'lab');
    save();
    renderLesson();
    renderPage();
    renderNavBadges();
  },
};

// ---------------------------------------------------------------- toast e modal
let toastTimer;
export function toast(html, kind = 'ok', ms = 4200) {
  const t = $('#toast');
  t.innerHTML = html;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
export function openModal(html) {
  const fresh = document.createElement('div'); // elemento novo = nenhum listener antigo sobrando
  fresh.className = 'modal-box'; fresh.id = 'modal-box'; fresh.innerHTML = html;
  $('#modal-box').replaceWith(fresh);
  $('#modal').hidden = false;
  return fresh;
}
export function closeModal() { $('#modal').hidden = true; $('#modal-box').innerHTML = ''; }
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

// ---------------------------------------------------------------- navegação
function renderNav() {
  let html = '';
  for (const group of NAV) {
    html += `<h4>${group.title}</h4>`;
    for (const it of group.items) html += `<button data-page="${it.id}" class="${app.page === it.id ? 'on' : ''}">${it.icon} ${it.label}<span class="badge" data-badge="${it.id}" hidden></span></button>`;
  }
  $('#nav').innerHTML = html;
  renderNavBadges();
}
function renderNavBadges() {
  const b = $('[data-badge="vpn"]');
  if (!b || !app.world) return;
  const down = app.world.tunnels().filter((t) => t.fw === app.fw && !t.up).length;
  b.hidden = !down; b.textContent = down;
}
$('#nav').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) app.go(b.dataset.page); });
$('#fw').addEventListener('change', (e) => app.setFw(e.target.value));
$$('.mode button').forEach((b) => b.addEventListener('click', () => app.setMode(b.dataset.mode)));

// ---------------------------------------------------------------- persistência
function save() {
  try {
    const data = {
      mode: app.mode, fw: app.fw, page: app.page, lessonIdx: app.lessonIdx,
      completed: [...app.completed], quizAnswers: app.quizAnswers,
      ctx: { cmds: app.ctx.cmds.slice(-200), traces: app.ctx.traces.slice(-100), quizDone: [...app.ctx.quizDone] },
      world: app.world?.toJSON(),
      other: (app.mode === 'lab' ? app.aulaWorld : app.labWorld)?.toJSON() ?? null,
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* armazenamento indisponível: segue em memória */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d?.world) return false;
    Object.assign(app, { mode: d.mode ?? 'aula', fw: d.fw ?? 'FW-MATRIZ', page: d.page ?? 'topologia', lessonIdx: Math.min(d.lessonIdx ?? 0, LESSONS.length - 1), quizAnswers: d.quizAnswers ?? {} });
    app.completed = new Set(d.completed ?? []);
    app.ctx = { cmds: d.ctx?.cmds ?? [], traces: d.ctx?.traces ?? [], quizDone: new Set(d.ctx?.quizDone ?? []) };
    app.world = World.fromJSON(d.world);
    if (d.other) { if (app.mode === 'lab') app.aulaWorld = World.fromJSON(d.other); else app.labWorld = World.fromJSON(d.other); }
    return true;
  } catch { return false; }
}
export function wipeProgress() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  location.reload();
}

// ---------------------------------------------------------------- boot
if (!load()) {
  app.world = startState(0);
}
$('#fw').value = app.fw;
$$('.mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === app.mode));
$('#layout').classList.toggle('lab', app.mode === 'lab');
renderNav();
renderLesson();
renderPage();
window.guarita = app;
