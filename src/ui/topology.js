// Mapa da rede com animação do pacote e o "testador de pacotes".
import { app, $, esc } from './main.js';
import { SITES, DNS_SERVERS } from '../core/schema.js';

const POS = {
  'FW-MATRIZ': [250, 255], 'FW-FILIAL': [730, 255], internet: [490, 92], tunel: [490, 200], dns: [440, 80],
  'pc-joao': [68, 462], 'pc-maria': [162, 462], 'note-diretor': [256, 462], 'pc-ana': [362, 462], impressora: [456, 462],
  'pc-carla': [650, 462], 'srv-erp': [738, 462], visitante: [838, 462], 'srv-web': [62, 288], 'cliente-externo': [830, 90],
};
const ICON = { pc: '💻', notebook: '💼', printer: '🖨️', server: '🗄️', phone: '📱' };
const pos = (id) => POS[id] ?? (id.startsWith('site:') ? [545, 86] : POS.internet);

const PRESETS = [
  ['João → google.com', 'pc-joao', 'google.com', 'tcp', 443],
  ['João → youtube.com', 'pc-joao', 'youtube.com', 'tcp', 443],
  ['Maria → instagram.com', 'pc-maria', 'instagram.com', 'tcp', 443],
  ['Ana → google.com', 'pc-ana', 'google.com', 'tcp', 443],
  ['João → impressora', 'pc-joao', 'impressora', 'tcp', 9100],
  ['João → ERP (filial)', 'pc-joao', 'srv-erp', 'tcp', 8069],
  ['Ana → ERP (filial)', 'pc-ana', 'srv-erp', 'tcp', 8069],
  ['Carla → João (ping)', 'pc-carla', 'pc-joao', 'icmp', 0],
  ['Internet → loja (443)', 'cliente-externo', '203.0.113.10', 'tcp', 443],
  ['Visitante → google.com', 'visitante', 'google.com', 'tcp', 443],
  ['Visitante → ERP', 'visitante', 'srv-erp', 'tcp', 8069],
];

let form = { from: 'pc-joao', to: 'google.com', proto: 'tcp', port: 443 };

export function renderTopology(page) {
  const w = app.world;
  page.innerHTML = `
    <h2>🗺️ Topologia e teste de pacotes</h2>
    <p class="sub">Escolha uma origem e um destino e veja o pacote viajar. O resultado explica cada decisão: rota, regra, NAT, filtro, túnel.</p>
    <div class="topo-wrap">
      <div>${svg(w)}</div>
      <div class="tester"><div class="tester-grid"><div>
        <div class="form">
          <label>Origem</label><select id="t-from">${w.hosts.map((h) => `<option value="${h.name}" ${h.name === form.from ? 'selected' : ''}>${ICON[h.kind]} ${esc(h.label)}</option>`).join('')}</select>
          <label>Destino</label><select id="t-to">
            <optgroup label="Equipamentos">${w.hosts.map((h) => `<option value="${h.name}" ${h.name === form.to ? 'selected' : ''}>${ICON[h.kind]} ${esc(h.label)}</option>`).join('')}</optgroup>
            <optgroup label="Sites">${Object.keys(SITES).map((s) => `<option ${s === form.to ? 'selected' : ''}>${s}</option>`).join('')}</optgroup>
            <optgroup label="DNS / IPs">${Object.keys(DNS_SERVERS).map((s) => `<option ${s === form.to ? 'selected' : ''}>${s}</option>`).join('')}<option value="192.168.10.1" ${form.to === '192.168.10.1' ? 'selected' : ''}>192.168.10.1 (FW-MATRIZ, lado LAN)</option><option value="203.0.113.10" ${form.to === '203.0.113.10' ? 'selected' : ''}>203.0.113.10 (IP público da matriz)</option><option value="198.51.100.20" ${form.to === '198.51.100.20' ? 'selected' : ''}>198.51.100.20 (IP público da filial)</option></optgroup>
          </select>
          <label>Protocolo</label><select id="t-proto">${['tcp', 'udp', 'icmp'].map((p) => `<option value="${p}" ${p === form.proto ? 'selected' : ''}>${p === 'icmp' ? 'ICMP (ping)' : p.toUpperCase()}</option>`).join('')}</select>
          <label>Porta</label><input id="t-port" type="number" min="1" max="65535" value="${form.port || ''}" ${form.proto === 'icmp' ? 'disabled' : ''} />
        </div>
        <div class="presets">${PRESETS.map((p, i) => `<button class="btn sm ghost" data-preset="${i}">${esc(p[0])}</button>`).join('')}</div>
        <button class="btn primary" id="t-send" style="width:100%">🚀 Enviar pacote</button>
        <p class="muted small">Dica: clique num equipamento do mapa para escolher a origem (Shift+clique = destino). Portas comuns: 443 HTTPS, 80 HTTP, 53 DNS (UDP), 22 SSH, 9100 impressora, 8069 ERP.</p>
        </div>
        <div id="t-result">${app.lastTrace ? resultHtml(app.lastTrace) : '<div class="empty">O resultado aparece aqui, passo a passo.</div>'}</div>
      </div></div>
    </div>`;
  const read = () => {
    form = { from: $('#t-from').value, to: $('#t-to').value, proto: $('#t-proto').value, port: Number($('#t-port').value) || 0 };
  };
  $('#t-proto').addEventListener('change', () => {
    read();
    $('#t-port').disabled = form.proto === 'icmp';
    if (form.proto === 'udp' && form.port === 443) $('#t-port').value = 53;
  });
  page.querySelector('.presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const [, from, to, proto, port] = PRESETS[b.dataset.preset];
    form = { from, to, proto, port };
    renderTopology(page);
    send(page);
  });
  $('#t-send').addEventListener('click', () => { read(); send(page); });
  page.querySelector('svg').addEventListener('click', (e) => {
    const n = e.target.closest('[data-host]');
    if (!n) return;
    if (e.shiftKey) form.to = n.dataset.host; else form.from = n.dataset.host;
    renderTopology(page);
  });
}

function send(page) {
  const params = { ...form, port: form.proto === 'icmp' ? 0 : (form.port || 443) };
  const r = app.world.trace(params);
  app.lastTrace = { params, r };
  app.recordTrace({ ...params, ok: r.ok });
  $('#t-result').innerHTML = '';
  animate(page, r, () => {
    $('#t-result').innerHTML = resultHtml(app.lastTrace);
    app.changed({ page: false });
  });
}

function resultHtml({ params, r }) {
  return `<div class="verdict ${r.ok ? 'ok' : 'bad'}">${r.ok ? '✅' : '⛔'} ${esc(r.verdict)}</div>
    <ol class="steps">${r.steps.map((s, i) => `<li class="${s.ok === false ? 'bad' : ''}" style="animation-delay:${i * 60}ms"><span class="at">${esc(s.at)}</span><b>${s.ok === false ? '✖' : '✔'} ${esc(s.title)}</b><span class="d">${esc(s.detail)}</span></li>`).join('')}</ol>
    ${r.debug.length ? `<details class="debug"><summary>🔬 diagnose debug flow (${params.from} → ${params.to})</summary><pre>${esc(r.debug.join('\n'))}</pre></details>` : ''}`;
}

function svg(w) {
  const tunnels = w.tunnels().filter((t) => t.fw === 'FW-MATRIZ');
  const tun = tunnels[0];
  const hostNode = (h) => {
    const [x, y] = pos(h.name);
    const n = w.hostNet(h);
    const bad = !n.ip || n.via === 'apipa';
    const fwPos = h.fw ? pos(h.fw) : [600, 105];
    const link = h.fw ? (h.name === 'srv-web' ? `<line x1="${fwPos[0] - 70}" y1="${fwPos[1] + 10}" x2="${x + 20}" y2="${y - 8}" stroke="${bad ? '#ff5d7355' : '#3b4a6b'}" stroke-width="1.5" ${bad ? 'stroke-dasharray="4 4"' : ''}/>` : `<line x1="${fwPos[0]}" y1="${fwPos[1] + 28}" x2="${x}" y2="${y - 22}" stroke="${bad ? '#ff5d7355' : '#3b4a6b'}" stroke-width="1.5" ${bad ? 'stroke-dasharray="4 4"' : ''}/>`) : `<line x1="${x - 20}" y1="${y}" x2="${fwPos[0] + 30}" y2="${fwPos[1] - 8}" stroke="#3b5aa0" stroke-width="1.5" stroke-dasharray="3 4"/>`;
    return `${link}
      <g class="node" data-host="${h.name}"><title>${esc(h.label)} — ${h.mac}${h.vlan ? ` (VLAN ${h.vlan})` : ''}\nClique: origem · Shift+clique: destino</title>
        <circle cx="${x}" cy="${y}" r="21" fill="#16213a" stroke="${h.name === form.from ? '#f5b301' : h.name === form.to ? '#5aa9ff' : '#26355a'}" stroke-width="2"/>
        <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="18">${ICON[h.kind]}</text>
        <text x="${x}" y="${y + 37}" text-anchor="middle" class="lbl">${esc(h.label.replace(/^(PC|Notebook|Celular) d[oa] /, '').replace(/ \(.*\)$/, '').replace('Servidor ', 'Srv '))}</text>
        <text x="${x}" y="${y + 50}" text-anchor="middle" class="ip ${bad ? 'bad' : ''}">${bad ? (n.ip ? n.ip : 'sem rede') : n.ip}</text>
      </g>`;
  };
  const fwNode = (name, site) => {
    const [x, y] = pos(name);
    const wan = w.wanIp(name);
    return `<g><rect x="${x - 70}" y="${y - 26}" width="140" height="54" rx="12" fill="#1b2747" stroke="#f5b301" stroke-width="2"/>
      <text x="${x}" y="${y - 4}" text-anchor="middle" font-weight="700" font-size="13">🛡️ ${name}</text>
      <text x="${x}" y="${y + 14}" text-anchor="middle" class="lbl">${esc(site)}</text>
      <text x="${x}" y="${y - 40}" text-anchor="middle" class="ip">WAN ${wan ?? '—'}</text></g>`;
  };
  const groups = [
    ['LAN 192.168.10.0/24 · port2', 22, 428, 278],
    ['VLAN 30 · Financeiro', 316, 428, 186],
    ['LAN 192.168.20.0/24 · port2', 600, 428, 186],
    ['VLAN 40 · Wi-Fi', 794, 428, 92],
    ['DMZ · port3', 14, 248, 98],
  ];
  return `<svg class="topo" viewBox="0 0 900 548" role="img" aria-label="Mapa da rede">
    <defs><filter id="glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <g opacity=".9"><ellipse cx="490" cy="92" rx="150" ry="52" fill="#1a2a52" stroke="#3b5aa0"/><ellipse cx="420" cy="80" rx="70" ry="38" fill="#1a2a52"/><ellipse cx="560" cy="78" rx="70" ry="36" fill="#1a2a52"/></g>
    <text x="490" y="76" text-anchor="middle" font-weight="700">☁️ Internet</text>
    <text x="490" y="96" text-anchor="middle" class="lbl">google · youtube · bancos · DNS 8.8.8.8</text>
    <text x="490" y="112" text-anchor="middle" class="lbl">… e os IPs públicos dos firewalls</text>
    <line x1="250" y1="229" x2="400" y2="120" stroke="#3b4a6b" stroke-width="3"/>
    <line x1="730" y1="229" x2="580" y2="120" stroke="#3b4a6b" stroke-width="3"/>
    ${tun ? `<path d="M 320 262 Q 490 ${tun.up ? 190 : 205} 660 262" fill="none" stroke="${tun.up ? '#3ddc97' : '#ff5d73'}" stroke-width="${tun.up ? 4 : 2.5}" stroke-dasharray="${tun.up ? '0' : '7 6'}" ${tun.up ? 'filter="url(#glow)"' : ''}/>
      <text x="490" y="${tun.up ? 215 : 228}" text-anchor="middle" class="lbl" fill="${tun.up ? '#3ddc97' : '#ff5d73'}">🔐 ${esc(tun.name)}: ${tun.up ? 'UP' : 'DOWN — ' + esc(tun.error ?? '')}</text>` : ''}
    ${groups.map(([label, x, y, wd]) => `<rect x="${x}" y="${y}" width="${wd}" height="${label.startsWith('DMZ') ? 122 : 110}" rx="12" fill="none" stroke="#26355a" stroke-dasharray="5 5"/><text x="${x + 8}" y="${y + (label.startsWith('DMZ') ? 116 : 104)}" class="lbl" font-size="10" fill="#8a9ab8">${label}</text>`).join('')}
    ${w.hosts.map(hostNode).join('')}
    ${fwNode('FW-MATRIZ', 'Matriz · São Paulo')}
    ${fwNode('FW-FILIAL', 'Filial · Rio')}
    <circle id="pkt" r="8" fill="#f5b301" filter="url(#glow)" opacity="0"/>
    <text id="pkt-x" font-size="26" text-anchor="middle" opacity="0">✖</text>
  </svg>`;
}

function animate(page, r, done) {
  const dot = page.querySelector('#pkt');
  const xm = page.querySelector('#pkt-x');
  const pts = r.hops.map(pos);
  if (pts.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
  dot.setAttribute('opacity', '1');
  dot.setAttribute('fill', '#f5b301');
  xm.setAttribute('opacity', '0');
  const seg = 420;
  const total = (pts.length - 1) * seg;
  const t0 = performance.now();
  const frame = (now) => {
    const t = Math.min(total, now - t0);
    const i = Math.min(pts.length - 2, Math.floor(t / seg));
    const f = (t - i * seg) / seg;
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    let x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f;
    if ((r.hops[i] === 'tunel' || r.hops[i + 1] === 'tunel')) y -= Math.sin(f * Math.PI) * 6;
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    if (t < total) requestAnimationFrame(frame);
    else {
      dot.setAttribute('fill', r.ok ? '#3ddc97' : '#ff5d73');
      if (!r.ok) { xm.setAttribute('x', x); xm.setAttribute('y', y + 9); xm.setAttribute('fill', '#ff5d73'); xm.setAttribute('opacity', '1'); dot.setAttribute('opacity', '0'); }
      done();
    }
  };
  requestAnimationFrame(frame);
}
