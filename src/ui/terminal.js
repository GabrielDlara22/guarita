// Terminal CLI (um por dispositivo), com histórico, Tab e dicas em português.
import { app, $, esc } from './main.js';
import { VERSION } from '../core/cli.js';

const history = [];
let hIdx = 0;

function buf() { return (app.term[app.fw] ??= []); }
function push(text, cls = '') { const b = buf(); b.push({ text, cls }); if (b.length > 800) b.splice(0, 200); }

export function renderTerminal(page) {
  if (!buf().length) {
    push(`${VERSION} — console de ${app.fw}`, 'd');
    push('Digite "ajuda" (ou ?) a qualquer momento. Tab completa, ↑/↓ histórico.', 'd');
    push('');
  }
  page.innerHTML = `
    <h2>⌨️ CLI — ${app.fw}</h2>
    <p class="sub">A linha de comando no estilo FortiOS. Tudo que se faz no painel também se faz aqui (e vice-versa).</p>
    <div class="term"><pre id="tout"></pre><form id="tform"><span id="tprompt"></span><input id="tin" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Comando" /></form></div>
    <div class="term-help">Exemplos: <code>show firewall policy</code> · <code>config firewall address</code> · <code>get router info routing-table all</code> · <code>diagnose debug flow pc-joao google.com tcp 443</code> · <code>execute ping 8.8.8.8</code></div>`;
  draw();
  const input = $('#tin');
  $('#tform').addEventListener('submit', (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = '';
    if (line.trim()) { history.push(line); hIdx = history.length; }
    execLine(line);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && hIdx > 0) { input.value = history[--hIdx]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] ?? ''; e.preventDefault(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const cands = app.cli().complete(input.value);
      if (cands.length === 1) input.value = input.value.replace(/\S*$/, '') + cands[0] + ' ';
      else if (cands.length > 1) {
        const pre = cands.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
        input.value = input.value.replace(/\S*$/, '') + pre;
        push(app.cli().prompt() + input.value, 'c'); push(cands.join('   '), 'd'); draw();
      }
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); app.term[app.fw] = []; draw(); }
  });
  input.focus();
}

function draw() {
  const out = $('#tout');
  if (!out) return;
  out.innerHTML = buf().map((l) => (l.cls ? `<span class="${l.cls}">${esc(l.text)}</span>` : esc(l.text))).join('\n');
  out.scrollTop = out.scrollHeight;
  const p = $('#tprompt');
  if (p) p.textContent = app.cli().prompt();
}

export function execLine(line) {
  const cli = app.cli();
  const wasTop = cli.depth === 0;
  push(cli.prompt() + line, 'c');
  const t = line.trim();
  if (t === 'clear' || t === 'cls') { app.term[app.fw] = []; draw(); return; }
  const r = cli.exec(line);
  if (r.out) push(r.out, r.error ? 'e' : '');
  if (r.hint) push(`💡 ${r.hint}`, 'h');
  if (wasTop && t) app.recordCmd(app.fw, t);
  draw();
  app.changed({ page: false });
}

/** "Digita" uma solução no CLI, linha a linha, trocando de dispositivo quando preciso. */
export async function typeScript(solution) {
  for (const [fw, script] of Object.entries(solution)) {
    app.setFw(fw);
    app.go('cli');
    for (const raw of script.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      await new Promise((r) => setTimeout(r, 35));
      execLine(line);
    }
    while (app.cli().depth) execLine('end');
  }
}
