// Painel da aula: conteúdo, widgets, quiz e missão com correção automática.
import { app, $, $$, esc, toast } from './main.js';
import { LESSONS } from '../lessons/lessons.js';
import { checkMission } from '../lessons/runner.js';
import { subnetInfo, toBinary, parseCidr } from '../core/ip.js';
import { CATEGORIES } from '../core/schema.js';
import { typeScript } from './terminal.js';

const lesson = () => LESSONS[app.lessonIdx];

export function renderLesson() {
  const el = $('#lesson');
  if (app.mode !== 'aula') { el.innerHTML = ''; return; }
  const L = lesson();
  const pct = Math.round((app.completed.size / LESSONS.length) * 100);
  el.innerHTML = `
    <div class="progress"><span>${app.completed.size}/${LESSONS.length} capítulos</span><div class="bar"><i style="width:${pct}%"></i></div><button class="btn sm ghost" id="hide-lesson" title="Esconder a aula para ter mais espaço no painel">◀</button></div>
    <div class="chapters">${LESSONS.map((l, i) => `<button title="${i + 1}. ${esc(l.title)}" data-ch="${i}" class="${i === app.lessonIdx ? 'on' : ''} ${app.completed.has(l.id) ? 'done' : ''}">${l.emoji}</button>`).join('')}</div>
    <div class="meta">Capítulo ${app.lessonIdx + 1} de ${LESSONS.length} · ~${L.minutes} min</div>
    <h1>${L.emoji} ${esc(L.title)}</h1>
    <div class="content">${L.content}</div>
    ${L.quiz?.length ? `<div class="card quiz" id="quiz"><h4>🧠 Teste rápido</h4>${L.quiz.map((q, qi) => quizQ(L, q, qi)).join('')}</div>` : ''}
    <div class="card mission" id="mission"></div>
    <div class="small muted" style="margin-top:20px">
      <button class="btn sm ghost" id="reset-ch">↺ Recomeçar este capítulo</button>
    </div>`;
  mountWidgets(el);
  updateMission();
  el.querySelector('.chapters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ch]');
    if (!b) return;
    const i = Number(b.dataset.ch);
    if (i === app.lessonIdx) return;
    if (confirm(`Abrir o capítulo ${i + 1}? O laboratório será preparado do jeito que ele deve estar no começo desse capítulo.`)) app.openLesson(i);
  });
  $('#quiz')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-opt]');
    if (!b) return;
    const [qi, oi] = b.dataset.opt.split(':').map(Number);
    (app.quizAnswers[L.id] ??= {})[qi] = oi;
    if (L.quiz.every((q, i) => app.quizAnswers[L.id]?.[i] === q.answer)) app.ctx.quizDone.add(L.id);
    const box = b.closest('.q');
    box.outerHTML = quizQ(L, L.quiz[qi], qi);
    app.changed({ page: false });
  });
  $('#hide-lesson').addEventListener('click', () => { $('#layout').classList.add('collapsed'); $('#show-lesson').hidden = false; });
  $('#reset-ch').addEventListener('click', () => {
    if (confirm('Recomeçar o capítulo? Suas alterações no laboratório serão desfeitas.')) app.openLesson(app.lessonIdx);
  });
}

function quizQ(L, q, qi) {
  const chosen = app.quizAnswers[L.id]?.[qi];
  const answered = chosen != null;
  const right = chosen === q.answer;
  return `<div class="q"><b>${qi + 1}. ${esc(q.q)}</b><div class="opts">${q.options.map((o, oi) => {
    const cls = answered && oi === chosen ? (right ? 'right' : 'wrong') : '';
    return `<button data-opt="${qi}:${oi}" class="${cls}" ${answered && right ? 'disabled' : ''}>${esc(o)}</button>`;
  }).join('')}</div>${answered ? `<div class="explain">${right ? '✅ ' : '❌ Ainda não. '}${right ? esc(q.explain) : 'Tente outra opção.'}</div>` : ''}</div>`;
}

let lastDone = null;
export function updateMission() {
  const box = $('#mission');
  if (!box || app.mode !== 'aula') return;
  const L = lesson();
  const tasks = checkMission(L, app.world, app.ctx);
  const all = tasks.every((t) => t.done);
  const nHints = app.hintsShown[L.id] ?? 0;
  const sol = L.mission.solution;
  box.innerHTML = `
    <h4>🎯 Missão</h4>
    <div>${L.mission.goal}</div>
    ${L.mission.steps ? `<div class="gui-path"><b>🖱️ Passo a passo no painel</b><ol>${L.mission.steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>` : ''}
    ${L.mission.cli ? `<div class="small muted" style="margin-top:6px">⌨️ Pelo <b>CLI Console</b> (botão <code>&gt;_</code> no topo do painel): ${L.mission.cli}</div>` : ''}
    <ul class="tasks">${tasks.map((t) => `<li class="${t.done ? 'done' : ''}"><i>${t.done ? '✓' : ''}</i><span>${esc(t.text)}</span></li>`).join('')}</ul>
    ${L.mission.hints.slice(0, nHints).map((h) => `<div class="hint">💡 ${esc(h)}</div>`).join('')}
    <div class="mission-actions">
      ${nHints < L.mission.hints.length ? `<button class="btn sm" id="hint">💡 Dica ${nHints + 1}/${L.mission.hints.length}</button>` : ''}
      ${sol ? '<button class="btn sm" id="show-sol">👀 Ver a resposta (CLI)</button>' : ''}
    </div>
    <div class="solution" id="sol" hidden>${sol ? Object.entries(sol).map(([fw, s]) => `<p class="small"><b>${fw}</b></p><pre>${esc(s)}</pre>`).join('') + '<button class="btn sm primary" id="run-sol">▶ Digitar a resposta no CLI</button>' : ''}</div>
    ${all ? `<div class="complete"><b>🎉 Missão cumprida!</b>${app.lessonIdx < LESSONS.length - 1 ? `<button class="btn primary" id="next">Próximo capítulo: ${LESSONS[app.lessonIdx + 1].emoji} ${esc(LESSONS[app.lessonIdx + 1].title)} →</button>` : '<span>Você concluiu o curso inteiro. Agora é praticar no 🧪 Laboratório livre!</span>'}</div>` : ''}`;
  if (all && !app.completed.has(L.id)) {
    app.completed.add(L.id);
    if (lastDone !== L.id) toast(`🎉 <b>Capítulo ${app.lessonIdx + 1} concluído!</b> ${esc(L.title)}`, 'ok');
    lastDone = L.id;
    const bar = $('.progress .bar i');
    if (bar) bar.style.width = `${Math.round((app.completed.size / LESSONS.length) * 100)}%`;
    $(`.chapters [data-ch="${app.lessonIdx}"]`)?.classList.add('done');
  }
  $('#hint', box)?.addEventListener('click', () => { app.hintsShown[L.id] = nHints + 1; updateMission(); });
  $('#show-sol', box)?.addEventListener('click', () => { $('#sol', box).hidden = !$('#sol', box).hidden; });
  $('#run-sol', box)?.addEventListener('click', () => typeScript(sol));
  $('#next', box)?.addEventListener('click', () => app.openLesson(app.lessonIdx + 1, { fresh: false }));
}

// ---------------------------------------------------------------- widgets
function mountWidgets(root) {
  for (const w of $$('[data-widget]', root)) {
    if (w.dataset.widget === 'calc') calcWidget(w);
    if (w.dataset.widget === 'categories') {
      w.innerHTML = `<div class="card"><h4>📚 Categorias disponíveis</h4><div class="cats">${Object.entries(CATEGORIES).map(([k, v]) => `<span><code>${k}</code> ${esc(v)}</span>`).join('')}</div></div>`;
    }
  }
}

function calcWidget(el) {
  el.innerHTML = `<div class="card calc"><h4>🧮 Calculadora de rede</h4><input value="192.168.10.37/24" aria-label="IP com máscara" spellcheck="false" /><div class="out"></div></div>`;
  const input = $('input', el), out = $('.out', el);
  const draw = () => {
    try {
      const s = subnetInfo(input.value);
      const c = parseCidr(input.value);
      const bin = toBinary(c.ip).replace(/\./g, '');
      const bits = [...bin].map((b, i) => `<span class="${i < c.prefix ? 'n' : 'h'}">${b}</span>${i % 8 === 7 && i < 31 ? '.' : ''}`).join('');
      out.innerHTML = `<div class="res">
        <span>Rede</span><span>${s.network}/${s.prefix}</span>
        <span>Máscara</span><span>${s.mask}</span>
        <span>1º host</span><span>${s.first}</span>
        <span>Último host</span><span>${s.last}</span>
        <span>Broadcast</span><span>${s.broadcast}</span>
        <span>PCs</span><span>${s.usable.toLocaleString('pt-BR')}</span>
        <span>Tipo</span><span>${esc(s.kind.label)}</span>
      </div><div class="bits">${bits}<br><span class="n">■ rede (${s.prefix} bits)</span> <span class="h">■ host (${32 - s.prefix} bits)</span></div>`;
    } catch (e) { out.innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)} — tente algo como 10.0.0.5/26 ou 172.16.4.1 255.255.255.0</p>`; }
  };
  input.addEventListener('input', draw);
  draw();
}
