// Painel da aula: páginas de teoria (com perguntinhas), quiz, missão corrigida automaticamente,
// tarefas com resposta digitada e o projeto final com nota.
import { app, $, $$, esc, toast } from './main.js';
import { LESSONS, MODULES, finalScore } from '../lessons/lessons.js';
import { checkMission } from '../lessons/runner.js';
import { subnetInfo, toBinary, parseCidr, inSubnet, isIp } from '../core/ip.js';
import { CATEGORIES } from '../core/schema.js';
import { typeScript } from './terminal.js';

const lesson = () => LESSONS[app.lessonIdx];
const pageOf = (L) => app.lessonPage?.[L.id] ?? 0;
const totalPages = (L) => L.pages.length + (L.quiz?.length ? 1 : 0) + 1; // teoria + quiz + missão
const isQuizPage = (L, p) => L.quiz?.length && p === L.pages.length;
const isMissionPage = (L, p) => p === totalPages(L) - 1;

export function renderLesson() {
  const el = $('#lesson');
  if (app.mode !== 'aula') { el.innerHTML = ''; return; }
  const L = lesson();
  app.lessonPage ??= {};
  const p = Math.min(pageOf(L), totalPages(L) - 1);
  const pct = Math.round((app.completed.size / LESSONS.length) * 100);
  const navItems = [
    ...L.pages.map((pg, i) => [i, String(i + 1), pg.title]),
    ...(L.quiz?.length ? [[L.pages.length, '🧠', 'Teste rápido']] : []),
    [totalPages(L) - 1, '🎯', 'Missão'],
  ];
  el.innerHTML = `
    <div class="progress"><span>${app.completed.size}/${LESSONS.length} capítulos</span><div class="bar"><i style="width:${pct}%"></i></div><button class="btn sm ghost" id="hide-lesson" title="Esconder a aula para ter mais espaço no painel">◀</button></div>
    <div class="chsel"><button class="btn sm" id="ch-prev" ${app.lessonIdx === 0 ? 'disabled' : ''} title="Capítulo anterior">‹</button>
      <select id="chapter" aria-label="Capítulo">${MODULES.map((m, mi) => `<optgroup label="Módulo ${mi + 1} · ${esc(m)}">${LESSONS.map((l, i) => (l.module === m ? `<option value="${i}" ${i === app.lessonIdx ? 'selected' : ''}>${app.completed.has(l.id) ? '✓' : '·'} ${i + 1}. ${esc(l.title)}</option>` : '')).join('')}</optgroup>`).join('')}</select>
      <button class="btn sm" id="ch-next" ${app.lessonIdx === LESSONS.length - 1 ? 'disabled' : ''} title="Próximo capítulo">›</button></div>
    <div class="meta">Módulo ${MODULES.indexOf(L.module) + 1} · ${esc(L.module)} · capítulo ${app.lessonIdx + 1} de ${LESSONS.length} · ~${L.minutes} min</div>
    <h1>${L.emoji} ${esc(L.title)}</h1>
    <div class="pnav">${navItems.map(([i, label, title]) => `<button data-pg="${i}" class="${i === p ? 'on' : ''} ${i < p ? 'seen' : ''}" title="${esc(title)}">${label}</button>`).join('')}<span class="pnav-status" id="pnav-status"></span></div>
    <div id="lpage">${pageHtml(L, p)}</div>
    <div class="lnav">${p > 0 ? '<button class="btn" id="pg-prev">← Anterior</button>' : '<span></span>'}${!isMissionPage(L, p) ? `<button class="btn primary" id="pg-next">${isQuizPage(L, p + 1) ? 'Ir para o teste rápido →' : isMissionPage(L, p + 1) ? 'Ir para a missão 🎯' : 'Continuar →'}</button>` : ''}</div>
    <div class="small muted" style="margin-top:22px"><button class="btn sm ghost" id="reset-ch">↺ Recomeçar este capítulo (laboratório padrão)</button></div>`;
  mountWidgets(el);
  updateMission();

  const go = (np) => { app.lessonPage[L.id] = np; renderLesson(); $('#lesson').scrollTop = 0; };
  el.querySelector('.pnav').addEventListener('click', (e) => { const b = e.target.closest('[data-pg]'); if (b) go(Number(b.dataset.pg)); });
  $('#pg-prev')?.addEventListener('click', () => go(p - 1));
  $('#pg-next')?.addEventListener('click', () => go(p + 1));
  const openCh = (i) => {
    if (i === app.lessonIdx) return;
    const next = i === app.lessonIdx + 1 && app.completed.has(L.id);
    if (next) { app.openLesson(i, { fresh: false }); return; }
    if (confirm(`Abrir o capítulo ${i + 1}? O laboratório será preparado do jeito que ele deve estar no começo desse capítulo.`)) app.openLesson(i);
    else $('#chapter').value = String(app.lessonIdx);
  };
  $('#chapter').addEventListener('change', (e) => openCh(Number(e.target.value)));
  $('#ch-prev').addEventListener('click', () => openCh(app.lessonIdx - 1));
  $('#ch-next').addEventListener('click', () => openCh(app.lessonIdx + 1));
  $('#hide-lesson').addEventListener('click', () => { $('#layout').classList.add('collapsed'); $('#show-lesson').hidden = false; });
  $('#reset-ch').addEventListener('click', () => {
    if (confirm('Recomeçar o capítulo? O laboratório volta ao estado padrão do começo deste capítulo.')) { app.gaveUp[L.id] = false; app.openLesson(app.lessonIdx); }
  });
  el.querySelector('#lpage').addEventListener('click', (e) => {
    const b = e.target.closest('[data-opt]');
    if (!b) return;
    const [kind, qi, oi] = b.dataset.opt.split(':');
    const key = kind === 'q' ? L.id : `${L.id}#p${qi}`;
    if (kind === 'q') {
      (app.quizAnswers[L.id] ??= {})[qi] = Number(oi);
      if (L.quiz.every((q, i) => app.quizAnswers[L.id]?.[i] === q.answer)) app.ctx.quizDone.add(L.id);
    } else (app.quizAnswers[key] ??= {})[0] = Number(oi);
    const box = b.closest('.q');
    const q = kind === 'q' ? L.quiz[qi] : L.pages[qi].check;
    box.outerHTML = quizQ(q, kind === 'q' ? Number(qi) : 0, app.quizAnswers[key]?.[kind === 'q' ? qi : 0], kind === 'q' ? `q:${qi}` : `p:${qi}`, kind === 'q');
    app.changed({ page: false });
  });
}

function pageHtml(L, p) {
  if (isMissionPage(L, p)) return '<div class="card mission" id="mission"></div>';
  if (isQuizPage(L, p)) {
    return `<h2 class="ptitle">🧠 Teste rápido</h2><p class="muted small">Acerte todas para liberar a tarefa "Acertar o quiz" da missão.</p>
      <div class="card quiz">${L.quiz.map((q, qi) => quizQ(q, qi, app.quizAnswers[L.id]?.[qi], `q:${qi}`, true)).join('')}</div>`;
  }
  const pg = L.pages[p];
  return `<h2 class="ptitle">${p + 1}. ${esc(pg.title)}</h2><div class="content">${pg.html}</div>
    ${pg.check ? `<div class="card quiz think"><h4>🤔 Pare e pense</h4>${quizQ(pg.check, 0, app.quizAnswers[`${L.id}#p${p}`]?.[0], `p:${p}`, false)}</div>` : ''}`;
}

function quizQ(q, qi, chosen, tag, numbered) {
  const answered = chosen != null;
  const right = chosen === q.answer;
  return `<div class="q"><b>${numbered ? `${qi + 1}. ` : ''}${esc(q.q)}</b><div class="opts">${q.options.map((o, oi) => {
    const cls = answered && oi === chosen ? (right ? 'right' : 'wrong') : '';
    return `<button data-opt="${tag}:${oi}" class="${cls}" ${answered && right ? 'disabled' : ''}>${esc(o)}</button>`;
  }).join('')}</div>${answered ? `<div class="explain">${right ? `✅ ${esc(q.explain)}` : '❌ Ainda não. Tente outra opção.'}</div>` : ''}</div>`;
}

let lastDone = null;
export function updateMission() {
  if (app.mode !== 'aula') return;
  const L = lesson();
  const tasks = checkMission(L, app.world, app.ctx);
  const doneN = tasks.filter((t) => t.done).length;
  const all = tasks.every((t) => t.done);
  const st = $('#pnav-status');
  if (st) st.innerHTML = `🎯 ${doneN}/${tasks.length}`;
  if (all && !app.completed.has(L.id)) {
    app.completed.add(L.id);
    if (lastDone !== L.id) toast(`🎉 <b>Capítulo ${app.lessonIdx + 1} concluído!</b> ${esc(L.title)}`, 'ok');
    lastDone = L.id;
    const bar = $('.progress .bar i');
    if (bar) bar.style.width = `${Math.round((app.completed.size / LESSONS.length) * 100)}%`;
  }
  const box = $('#mission');
  if (!box) return;
  const nHints = app.hintsShown[L.id] ?? 0;
  const sol = L.mission.solution;
  const scored = L.mission.scored;
  const gaveUp = !!app.gaveUp?.[L.id];
  const score = scored ? finalScore(L, tasks, nHints, gaveUp) : null;
  const canSee = !scored || all || gaveUp;
  box.innerHTML = `
    <h4>🎯 Missão</h4>
    <div>${L.mission.goal}</div>
    ${scored ? `<div class="score-box"><span>Nota atual</span><b>${score}</b><small>/100</small>${nHints ? `<em>(−${nHints * 5} por dicas)</em>` : ''}${gaveUp ? '<em>(desistiu)</em>' : ''}</div>` : ''}
    ${L.mission.steps?.length ? `<div class="gui-path"><b>🖱️ Passo a passo no painel</b><ol>${L.mission.steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>` : ''}
    ${L.mission.cli && !scored ? `<div class="small muted" style="margin-top:6px">⌨️ Pelo <b>CLI Console</b> (botão <code>&gt;_</code> no topo do painel): ${L.mission.cli}</div>` : ''}
    <ul class="tasks">${tasks.map((t) => `<li class="${t.done ? 'done' : ''}"><i>${t.done ? '✓' : ''}</i><span>${esc(t.text)}${t.points ? ` <em class="pts">+${t.points}</em>` : ''}${t.input ? `<br><input class="ans" data-answer="${esc(t.key)}" value="${esc(app.ctx.answers?.[t.key] ?? '')}" placeholder="${esc(t.input.placeholder)}" spellcheck="false" ${t.done ? 'disabled' : ''}/>` : ''}</span></li>`).join('')}</ul>
    ${L.mission.hints.slice(0, nHints).map((h) => `<div class="hint">💡 ${esc(h)}</div>`).join('')}
    <div class="mission-actions">
      ${nHints < L.mission.hints.length && !gaveUp ? `<button class="btn sm" id="hint">💡 Dica ${nHints + 1}/${L.mission.hints.length}${scored ? ' (−5 pontos)' : ''}</button>` : ''}
      ${sol && canSee ? '<button class="btn sm" id="show-sol">👀 Ver a resposta (CLI)</button>' : ''}
      ${sol && !canSee ? '<button class="btn sm ghost" id="give-up">🏳️ Desistir e ver a resposta</button>' : ''}
    </div>
    <div class="solution" id="sol" hidden>${sol && canSee ? Object.entries(sol).map(([fw, s]) => `<p class="small"><b>${fw}</b></p><pre>${esc(s)}</pre>`).join('') + '<button class="btn sm primary" id="run-sol">▶ Digitar a resposta no CLI</button>' : ''}</div>
    ${all ? `<div class="complete"><b>🎉 Missão cumprida!${scored ? ` Nota final: ${score}/100` : ''}</b>${app.lessonIdx < LESSONS.length - 1 ? `<button class="btn primary" id="next">Próximo capítulo: ${LESSONS[app.lessonIdx + 1].emoji} ${esc(LESSONS[app.lessonIdx + 1].title)} →</button>` : '<span>Você concluiu o curso inteiro! 🏆 Agora é praticar no 🧪 Laboratório livre.</span>'}</div>` : ''}`;
  $('#hint', box)?.addEventListener('click', () => { app.hintsShown[L.id] = nHints + 1; app.changed({ page: false }); updateMission(); });
  $('#show-sol', box)?.addEventListener('click', () => { $('#sol', box).hidden = !$('#sol', box).hidden; });
  $('#give-up', box)?.addEventListener('click', () => { if (confirm('Desistir? A nota do projeto vira 0, mas você pode ver e estudar a resposta.')) { (app.gaveUp ??= {})[L.id] = true; app.changed({ page: false }); updateMission(); } });
  $('#run-sol', box)?.addEventListener('click', () => typeScript(sol));
  $('#next', box)?.addEventListener('click', () => app.openLesson(app.lessonIdx + 1, { fresh: false }));
  for (const inp of $$('[data-answer]', box)) {
    inp.addEventListener('change', () => { app.ctx.answers[inp.dataset.answer] = inp.value; app.changed({ page: false }); updateMission(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.dispatchEvent(new Event('change')); });
  }
}

// ---------------------------------------------------------------- widgets
function mountWidgets(root) {
  for (const w of $$('[data-widget]', root)) {
    const kind = w.dataset.widget;
    if (kind === 'calc') calcWidget(w);
    if (kind === 'categories') w.innerHTML = `<div class="card"><h4>📚 Categorias do laboratório</h4><div class="cats">${Object.entries(CATEGORIES).map(([k, v]) => `<span><code>${k}</code> ${esc(v)}</span>`).join('')}</div></div>`;
    if (kind === 'packet') packetWidget(w);
    if (kind === 'handshake') handshakeWidget(w);
    if (kind === 'dnsflow') dnsWidget(w);
    if (kind === 'route') routeWidget(w);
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
        <span>Rede</span><span>${s.network}/${s.prefix}</span><span>Netmask</span><span>${s.mask}</span>
        <span>1º equipamento</span><span>${s.first}</span><span>Último</span><span>${s.last}</span>
        <span>Broadcast</span><span>${s.broadcast}</span><span>Cabem</span><span>${s.usable.toLocaleString('pt-BR')} equipamentos</span>
        <span>Tipo</span><span>${esc(s.kind.label)}</span></div>
        <div class="bits">${bits}<br><span class="n">■ rede (${s.prefix} bits)</span> <span class="h">■ host (${32 - s.prefix} bits)</span></div>`;
    } catch (e) { out.innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}. Tente algo como 10.0.0.5/26 ou 172.16.4.1 255.255.255.0</p>`; }
  };
  input.addEventListener('input', draw);
  draw();
}

const LAYERS = [
  ['Enlace (Ethernet)', 'MAC origem f0:1f:af:3a:10:01 (PC do João) → MAC destino do gateway (o firewall)', 'Leva o quadro até o próximo vizinho na rede local. Muda a cada salto: na internet, os MACs já são outros.', '#a78bfa'],
  ['Rede (IP)', 'IP origem 192.168.10.100 → IP destino 198.18.0.10 (google.com)', 'O "envelope" com remetente e destinatário finais. É o que os roteadores e o firewall usam para escolher o caminho.', '#5aa9ff'],
  ['Transporte (TCP)', 'Porta origem 51234 → porta destino 443 (HTTPS) · flag SYN', 'Diz qual programa vai receber (443 = servidor web HTTPS) e controla a entrega (TCP confirma cada pedaço).', '#f5b301'],
  ['Aplicação (HTTPS)', 'GET / no site google.com (criptografado com TLS)', 'O conteúdo de verdade. Os perfis de segurança (Web Filter, Application Control) trabalham aqui.', '#3ddc97'],
];
function packetWidget(el) {
  el.innerHTML = `<div class="card"><h4>📦 Anatomia de um pacote (clique nas camadas)</h4><div class="pk-layers">${LAYERS.map(([n], i) => `<button data-l="${i}" style="--c:${LAYERS[i][3]};margin:0 ${i * 14}px">${n}</button>`).join('')}</div><div class="pk-info" id="pk-info">A camada de fora (Enlace) embrulha todas as outras. Clique para ver cada uma.</div></div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-l]');
    if (!b) return;
    const [n, val, why, c] = LAYERS[b.dataset.l];
    $$('[data-l]', el).forEach((x) => x.classList.toggle('on', x === b));
    $('#pk-info', el).innerHTML = `<b style="color:${c}">${n}</b><br><code>${esc(val)}</code><br>${esc(why)}`;
  });
}

function handshakeWidget(el) {
  const steps = [
    ['PC → Servidor', 'SYN', '"Oi, quero conversar na porta 443. Meu número de sequência é 1000."'],
    ['Servidor → PC', 'SYN-ACK', '"Oi! Recebi seu 1000. O meu é 5000."'],
    ['PC → Servidor', 'ACK', '"Recebi seu 5000. Conexão aberta, vamos lá!"'],
  ];
  let i = 0;
  const draw = () => {
    el.innerHTML = `<div class="card"><h4>🤝 3-way handshake do TCP</h4><div class="hs">${steps.map(([dir, f, txt], k) => `<div class="hs-row ${k < i ? 'on' : ''} ${dir.startsWith('PC') ? 'r' : 'l'}"><span class="hs-dir">${dir}</span><b>${f}</b><span>${esc(txt)}</span></div>`).join('')}</div>
      <button class="btn sm" data-hs>${i < 3 ? `▶ Passo ${i + 1}` : '↺ De novo'}</button> ${i === 3 ? '<span class="small muted">Só agora os dados (o pedido da página) começam a ir.</span>' : ''}</div>`;
    $('[data-hs]', el).addEventListener('click', () => { i = i < 3 ? i + 1 : 0; draw(); });
  };
  draw();
}

function dnsWidget(el) {
  const steps = [
    ['💻 PC → resolvedor DNS (8.8.8.8)', '"Qual o IP de google.com?" (UDP 53)'],
    ['🌳 Resolvedor → servidor raiz (.)', '"Não sei, mas quem cuida de .com é tal servidor."'],
    ['🏢 Resolvedor → servidor do .com', '"Não sei, mas quem cuida de google.com é tal servidor."'],
    ['📗 Resolvedor → servidor de google.com', '"google.com é 198.18.0.10" (resposta oficial)'],
    ['💻 Resolvedor → PC', '"google.com = 198.18.0.10". O PC guarda em cache por um tempo e abre a conexão HTTPS.'],
  ];
  let i = 0;
  const draw = () => {
    el.innerHTML = `<div class="card"><h4>🔎 Uma consulta DNS por dentro</h4><ol class="dns">${steps.map(([a, b], k) => `<li class="${k < i ? 'on' : ''}"><b>${a}</b><br><span>${esc(b)}</span></li>`).join('')}</ol>
      <button class="btn sm" data-dn>${i < steps.length ? `▶ Passo ${i + 1}` : '↺ De novo'}</button></div>`;
    $('[data-dn]', el).addEventListener('click', () => { i = i < steps.length ? i + 1 : 0; draw(); });
  };
  draw();
}

function routeWidget(el) {
  el.innerHTML = `<div class="card"><h4>🧭 Qual rota o FW-MATRIZ usaria?</h4><input class="rt-in" value="8.8.8.8" spellcheck="false" aria-label="IP de destino" style="width:100%;font-family:var(--mono);background:#070b16;border:1px solid var(--border);border-radius:8px;padding:8px 10px"/><div class="rt-out"></div><p class="small muted">Tente: 8.8.8.8 · 192.168.10.37 · 10.10.30.5 · 192.168.20.10</p></div>`;
  const input = $('.rt-in', el), out = $('.rt-out', el);
  const draw = () => {
    const ip = input.value.trim();
    const rs = app.world.routes('FW-MATRIZ').filter((r) => r.active !== false);
    if (!isIp(ip)) { out.innerHTML = '<p class="small muted">Digite um IP.</p>'; return; }
    const best = app.world.lookup('FW-MATRIZ', ip);
    out.innerHTML = `<table class="t"><tr><th>Rota</th><th>Tipo</th><th>Sai por</th><th>Serve?</th></tr>${rs.sort((a, b) => b.dst.prefix - a.dst.prefix).map((r) => {
      const fits = inSubnet(ip, r.dst);
      const win = best && r === best;
      return `<tr style="${win ? 'background:#3ddc9722' : fits ? '' : 'opacity:.45'}"><td><code>${r.dstText}</code></td><td>${r.kind === 'C' ? 'Connected' : 'Static'}</td><td>${r.device}${r.gateway ? ` via ${r.gateway}` : ''}</td><td>${win ? '🏆 vence' : fits ? '✔ serve' : '—'}</td></tr>`;
    }).join('')}</table>${best ? '' : '<p class="small" style="color:var(--red)">Nenhuma rota serve: o pacote seria descartado.</p>'}`;
  };
  input.addEventListener('input', draw);
  draw();
}
