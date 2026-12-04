// Guarita — estado da aplicação, persistência e moldura do painel do equipamento.
import { World } from '../core/world.js';
import { Cli } from '../core/cli.js';
import { createLab } from '../core/lab.js';
import { LESSONS } from '../lessons/lessons.js';
import { startState, applySetup, newCtx } from '../lessons/runner.js';
import { renderLesson, updateMission } from './lesson.js';
import { renderScreen, resetScreenState, MENU, TITLES, openBackup } from './screens.js';
import { renderTopology } from './topology.js';
import { renderTerminal } from './terminal.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KEY = 'guarita:v3';
const PAGES = new Set(Object.keys(TITLES));

export const app = {
  world: null,
  fw: 'FW-MATRIZ',
  mode: 'aula',
  view: 'gui',
  page: 'dash-status',
  lessonIdx: 0,
  completed: new Set(),
  ctx: newCtx(),
  quizAnswers: {},
  hintsShown: {},
  lessonPage: {},
  gaveUp: {},
  clis: {},
  term: { 'FW-MATRIZ': [], 'FW-FILIAL': [] },
  lastTrace: null,
  consoleOpen: false,

  cli(fw = app.fw) {
    if (!app.clis[fw] || app.clis[fw].world !== app.world) app.clis[fw] = new Cli(app.world, fw);
    return app.clis[fw];
  },

  /** Executa um roteiro de CLI (o painel inteiro grava por aqui). Desfaz tudo se uma linha falhar. */
  runScript(fw, script) {
    const backup = JSON.stringify(app.world.toJSON());
    const cli = new Cli(app.world, fw);
    for (const raw of script.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const r = cli.exec(line);
      if (r.error) {
        app.world.fws = World.fromJSON(JSON.parse(backup)).fws;
        app.world.touch();
        return { ok: false, out: r.out, hint: r.hint, line };
      }
    }
    while (cli.depth) cli.exec('end');
    app.recordCmd(fw, script.split('\n')[0].trim());
    app.world.touch();
    app.changed({ page: false });
    return { ok: true };
  },

  recordCmd(fw, line) { app.ctx.cmds.push({ fw, line }); if (app.ctx.cmds.length > 400) app.ctx.cmds.splice(0, 100); },
  recordTrace(t) { app.ctx.traces.push(t); if (app.ctx.traces.length > 200) app.ctx.traces.splice(0, 50); },

  changed({ page = true } = {}) {
    app.world.touch();
    save();
    if (page) renderStage();
    updateMission();
    refreshChrome();
  },

  go(page) {
    if (!PAGES.has(page)) return;
    app.page = page;
    app.view = 'gui';
    app.recordCmd(app.fw, `gui:${page}`);
    updateMission();
    resetScreenState();
    save();
    renderStage();
  },
  setFw(fw) { app.fw = fw; $('#fw').value = fw; resetScreenState(); save(); renderStage(); if (app.consoleOpen) renderConsole(); },
  setView(v) { app.view = v; save(); renderStage(); },

  openLesson(i, { fresh = true } = {}) {
    app.lessonIdx = i;
    if (fresh) app.world = startState(i);
    else { applySetup(app.world, LESSONS[i]); app.world.touch(); }
    app.clis = {};
    app.term = { 'FW-MATRIZ': [], 'FW-FILIAL': [] };
    app.lastTrace = null;
    if (fresh) app.hintsShown[LESSONS[i].id] = 0;
    resetScreenState();
    save();
    renderLesson();
    renderStage();
    if (app.consoleOpen) renderConsole();
    $('#lesson').scrollTop = 0;
  },

  resetLab() {
    app.world = app.mode === 'aula' ? startState(app.lessonIdx) : createLab();
    app.clis = {};
    app.term = { 'FW-MATRIZ': [], 'FW-FILIAL': [] };
    app.lastTrace = null;
    resetScreenState();
    app.changed();
    if (app.mode === 'aula') renderLesson();
  },

  setMode(mode) {
    if (mode === app.mode) return;
    if (mode === 'lab') { app.aulaWorld = app.world; app.world = app.labWorld ?? createLab(); }
    else { app.labWorld = app.world; app.world = app.aulaWorld ?? startState(app.lessonIdx); }
    app.mode = mode;
    app.clis = {};
    resetScreenState();
    $$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    $('#layout').classList.toggle('lab', mode === 'lab');
    save();
    renderLesson();
    renderStage();
  },

  openConsole() { app.consoleOpen = true; renderConsole(); },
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
  const fresh = document.createElement('div');
  fresh.className = 'modal-box'; fresh.id = 'modal-box'; fresh.innerHTML = html;
  $('#modal-box').replaceWith(fresh);
  $('#modal').hidden = false;
  return fresh;
}
export function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(); document.querySelector('.picker')?.remove(); }
});

// ---------------------------------------------------------------- moldura do equipamento
const openGroups = new Set(['Dashboard', 'Network', 'Policy & Objects']);

function renderStage() {
  const stage = $('#stage');
  $$('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === app.view));
  document.querySelector('.picker')?.remove();
  if (app.view === 'map') {
    stage.innerHTML = '<div class="map-page" id="mapwrap"></div>';
    renderTopology($('#mapwrap'));
    return;
  }
  const group = MENU.find((g) => g.items.some(([id]) => id === app.page));
  if (group) openGroups.add(group.label);
  const host = esc(app.world.cfg(app.fw)['system global'].f.hostname ?? app.fw);
  stage.innerHTML = `<div class="fg">
    <div class="fg-top"><span class="fg-burger">☰</span><span class="fg-logo">⛨</span><span class="fg-host">${host}</span>
      <span class="fg-crumb">${esc(group?.label ?? '')} › ${esc(TITLES[app.page] ?? '')}</span>
      <div class="fg-right"><button class="fg-ic" id="cli-btn" title="CLI Console">&gt;_</button><button class="fg-ic" title="Notificações">🔔<i class="fg-dot" hidden></i></button><button class="fg-user" id="admin-menu">👤 admin ▾</button><div class="fg-dd" id="admin-dd" hidden><button data-dd="backup">⚙ Configuration › Backup / Restore</button><button data-dd="admins">👤 System › Administrators</button><button data-dd="logout">⏻ Logout</button></div></div></div>
    <div class="fg-body"><nav class="fg-menu">${MENU.map((g) => `<div class="fg-grp ${openGroups.has(g.label) ? 'open' : ''}"><button class="fg-gh" data-grp="${esc(g.label)}"><span class="gi">${g.icon}</span>${esc(g.label)}<span class="car">›</span></button>
      <div class="fg-items">${g.items.map(([id, label, off]) => `<button class="fg-it ${id === app.page ? 'on' : ''} ${off ? 'off' : ''}" data-go="${id}" ${off ? 'title="Existe no equipamento real; não simulado aqui"' : ''}>${esc(label)}</button>`).join('')}</div></div>`).join('')}</nav>
      <main class="fg-content" id="page"></main></div></div>`;
  renderScreen();
  refreshChrome();
}

function refreshChrome() {
  const dot = $('.fg-dot');
  if (dot && app.world) dot.hidden = !app.world.tunnels().some((t) => t.fw === app.fw && !t.up);
}

$('#stage').addEventListener('click', (e) => {
  const g = e.target.closest('[data-grp]');
  if (g) { const l = g.dataset.grp; if (openGroups.has(l)) openGroups.delete(l); else openGroups.add(l); g.parentElement.classList.toggle('open'); return; }
  const it = e.target.closest('[data-go]');
  if (it) {
    if (it.classList.contains('off')) { toast(`"${esc(it.textContent)}" existe no equipamento real, mas não é simulado no laboratório.`, 'ok'); return; }
    app.go(it.dataset.go);
    return;
  }
  if (e.target.closest('#cli-btn')) { app.consoleOpen ? closeConsole() : app.openConsole(); }
  if (e.target.closest('#admin-menu')) { const dd = $('#admin-dd'); dd.hidden = !dd.hidden; return; }
  const dd = e.target.closest('[data-dd]');
  if (dd) {
    $('#admin-dd').hidden = true;
    if (dd.dataset.dd === 'backup') openBackup();
    if (dd.dataset.dd === 'admins') app.go('sys-admin');
    if (dd.dataset.dd === 'logout') toast('No laboratório você nunca é deslogado 🙂', 'ok');
  }
});

// ---------------------------------------------------------------- CLI Console (janela flutuante)
function renderConsole() {
  const c = $('#console');
  c.hidden = false;
  c.innerHTML = `<div class="con-head"><b>&gt;_ CLI Console</b><span class="mut">${esc(app.fw)}</span><button data-con="max" title="Maximizar">⤢</button><button data-con="close" title="Fechar">✕</button></div><div class="con-body" id="con-body"></div>`;
  renderTerminal($('#con-body'));
}
function closeConsole() { app.consoleOpen = false; $('#console').hidden = true; }
$('#console').addEventListener('click', (e) => {
  const b = e.target.closest('[data-con]');
  if (!b) return;
  if (b.dataset.con === 'close') closeConsole();
  if (b.dataset.con === 'max') $('#console').classList.toggle('max');
});

$('#show-lesson').addEventListener('click', () => { $('#layout').classList.remove('collapsed'); $('#show-lesson').hidden = true; });

// ---------------------------------------------------------------- topo
$('#fw').addEventListener('change', (e) => app.setFw(e.target.value));
$$('[data-mode]').forEach((b) => b.addEventListener('click', () => app.setMode(b.dataset.mode)));
$$('[data-view]').forEach((b) => b.addEventListener('click', () => app.setView(b.dataset.view)));

// ---------------------------------------------------------------- persistência
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      mode: app.mode, fw: app.fw, page: app.page, view: app.view, lessonIdx: app.lessonIdx,
      completed: [...app.completed], quizAnswers: app.quizAnswers, lessonPage: app.lessonPage, hintsShown: app.hintsShown, gaveUp: app.gaveUp,
      ctx: { cmds: app.ctx.cmds.slice(-200), traces: app.ctx.traces.slice(-100), quizDone: [...app.ctx.quizDone], answers: app.ctx.answers },
      world: app.world?.toJSON(),
      other: (app.mode === 'lab' ? app.aulaWorld : app.labWorld)?.toJSON() ?? null,
    }));
  } catch { /* sem armazenamento: segue em memória */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d?.world) return false;
    Object.assign(app, { mode: d.mode ?? 'aula', fw: d.fw ?? 'FW-MATRIZ', page: PAGES.has(d.page) ? d.page : 'dash-status', view: d.view ?? 'gui', lessonIdx: Math.min(d.lessonIdx ?? 0, LESSONS.length - 1), quizAnswers: d.quizAnswers ?? {} });
    app.completed = new Set(d.completed ?? []);
    app.ctx = { cmds: d.ctx?.cmds ?? [], traces: d.ctx?.traces ?? [], quizDone: new Set(d.ctx?.quizDone ?? []), answers: d.ctx?.answers ?? {} };
    app.lessonPage = d.lessonPage ?? {}; app.hintsShown = d.hintsShown ?? {}; app.gaveUp = d.gaveUp ?? {};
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
if (!load()) app.world = startState(0);
$('#fw').value = app.fw;
$$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === app.mode));
$('#layout').classList.toggle('lab', app.mode === 'lab');
renderLesson();
renderStage();
window.guarita = app;
