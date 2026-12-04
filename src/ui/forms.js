// Kit de formulários no estilo do painel do firewall: seções, linhas rótulo/controle,
// chaves liga/desliga, botões de opção e o seletor lateral de entradas ("Select Entries").
import { esc, $, $$ } from './main.js';

export const sec = (title, body, extra = '') => `<div class="f-sec"${extra}><h3>${title}</h3>${body}</div>`;
export const row = (label, control, help = '') => `<div class="f-row"><label>${label}${help ? ` <span class="f-help" title="${esc(help)}">ⓘ</span>` : ''}</label><div class="f-ctl">${control}</div></div>`;
export const text = (k, v, ph = '', attrs = '') => `<input class="f-in" data-k="${k}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" spellcheck="false" ${attrs}/>`;
export const num = (k, v, attrs = '') => `<input class="f-in f-num" type="number" data-k="${k}" value="${esc(v ?? '')}" ${attrs}/>`;
export const select = (k, v, opts) => `<select class="f-in" data-k="${k}">${opts.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
export const toggle = (k, on, label = '') => `<label class="sw"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}/><i></i>${label ? `<span>${label}</span>` : ''}</label>`;
export const radios = (k, v, opts, cls = '') => `<div class="seg ${cls}">${opts.map(([val, lab, c = '']) => `<button type="button" class="${String(v) === String(val) ? 'on' : ''} ${c}" data-radio="${k}" data-val="${esc(val)}">${lab}</button>`).join('')}</div>`;
export const checks = (k, values, opts) => `<div class="cks">${opts.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<label class="ck"><input type="checkbox" data-ck="${k}" value="${esc(val)}" ${values.includes(val) ? 'checked' : ''}/>${esc(lab)}</label>`; }).join('')}</div>`;
/** Caixa de membros: chips + "+" que abre o seletor lateral. */
export const members = (k, list, src) => `<div class="mbox" data-pick="${k}" data-src="${src}">${(list ?? []).map((m) => `<span class="mchip">${icon(src)} ${esc(m)}<b data-unpick="${k}" data-val="${esc(m)}" title="Remover">×</b></span>`).join('')}<button type="button" class="mplus" data-open="${k}" data-src="${src}">+</button></div>`;
const icon = (src) => ({ intf: '🔌', addr: '📍', svc: '🔧' }[src] ?? '•');

export function getPath(obj, path) { return path.split('.').reduce((o, p) => o?.[p], obj); }
export function setPath(obj, path, v) {
  const parts = path.split('.');
  const last = parts.pop();
  const tgt = parts.reduce((o, p) => (o[p] ??= {}), obj);
  tgt[last] = v;
}

/**
 * Liga o formulário ao estado. options:
 *   onChange(key) — chamado após qualquer alteração; retornar true pede redesenho.
 *   sources: { intf: () => [...], addr: () => [[grupo, [...]]], svc: ... } para o seletor lateral.
 */
export function bindForm(root, st, { onChange = () => false, sources = {}, redraw }) {
  const changed = (k) => { if (onChange(k)) redraw(); };
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.k && el.type !== 'checkbox') { setPath(st, el.dataset.k, el.value); changed(el.dataset.k); }
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.k) { setPath(st, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value); changed(el.dataset.k); }
    if (el.dataset.ck) {
      const cur = new Set(getPath(st, el.dataset.ck) ?? []);
      if (el.checked) cur.add(el.value); else cur.delete(el.value);
      setPath(st, el.dataset.ck, [...cur]);
      changed(el.dataset.ck);
    }
  });
  root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-radio]');
    if (r) { setPath(st, r.dataset.radio, r.dataset.val); changed(r.dataset.radio); redraw(); return; }
    const un = e.target.closest('[data-unpick]');
    if (un) { setPath(st, un.dataset.unpick, (getPath(st, un.dataset.unpick) ?? []).filter((x) => x !== un.dataset.val)); changed(un.dataset.unpick); redraw(); return; }
    const op = e.target.closest('[data-open]');
    if (op) openPicker(op.dataset.open, op.dataset.src, st, sources, () => { changed(op.dataset.open); redraw(); });
  });
}

/** Painel lateral "Select Entries" (como no equipamento): busca, grupos e seleção múltipla. */
export function openPicker(k, src, st, sources, done) {
  document.querySelector('.picker')?.remove();
  const groups = sources[src]?.() ?? [];
  const el = document.createElement('div');
  el.className = 'picker';
  let q = '';
  const draw = () => {
    const sel = getPath(st, k) ?? [];
    el.innerHTML = `<div class="pk-head"><b>Select Entries</b><button class="pk-x" data-close>✕</button></div>
      <input class="f-in pk-search" placeholder="🔍 Search" value="${esc(q)}"/>
      <div class="pk-list">${groups.map(([title, items]) => {
        const f = items.filter((i) => i.toLowerCase().includes(q.toLowerCase()));
        return f.length ? `<div class="pk-group">${esc(title)} (${f.length})</div>${f.map((i) => `<button class="pk-item ${sel.includes(i) ? 'on' : ''}" data-item="${esc(i)}">${sel.includes(i) ? '☑' : '☐'} ${esc(i)}</button>`).join('')}` : '';
      }).join('')}</div>
      <div class="pk-foot"><button class="fbtn primary" data-close>Close</button></div>`;
    const s = $('.pk-search', el);
    s.addEventListener('input', () => { q = s.value; draw(); const n = $('.pk-search', el); n.focus(); n.setSelectionRange(q.length, q.length); });
  };
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { el.remove(); done(); return; }
    const it = e.target.closest('[data-item]');
    if (!it) return;
    const v = it.dataset.item;
    let sel = getPath(st, k) ?? [];
    const special = ['all', 'any', 'ALL'];
    if (sel.includes(v)) sel = sel.filter((x) => x !== v);
    else if (special.includes(v)) sel = [v];
    else sel = [...sel.filter((x) => !special.includes(x)), v];
    setPath(st, k, sel);
    draw();
  });
  document.body.appendChild(el);
  draw();
}

/** Mostra erro do jeito do painel (faixa vermelha no topo do formulário). */
export function formError(root, r) {
  const box = $('.f-error', root);
  if (!box) return;
  box.hidden = !r;
  if (r) box.innerHTML = `<b>⛔ Falha ao salvar</b><pre>${esc(r.out)}</pre>${r.hint ? `<div>💡 ${esc(r.hint)}</div>` : ''}`;
  box.scrollIntoView?.({ block: 'nearest' });
}

export const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
export const qs = (list) => list.map(q).join(' ');
export { $, $$ };
