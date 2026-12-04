// Páginas do painel de administração (estilo firewall corporativo) e o editor genérico.
import { app, $, $$, esc, toast, openModal, closeModal, wipeProgress } from './main.js';
import { SCHEMA, CATEGORIES, APPS, BUILTIN_SERVICES } from '../core/schema.js';
import { rows, val, entriesOf, usages } from '../core/config.js';
import { parseCidr, intToIp, macVendor } from '../core/ip.js';
import { analyze, score } from '../core/analyzer.js';
import { VERSION } from '../core/cli.js';
import { renderTerminal } from './terminal.js';
import { renderTopology } from './topology.js';

export const NAV = [
  { title: 'Visão geral', items: [{ id: 'painel', icon: '📊', label: 'Painel' }, { id: 'topologia', icon: '🗺️', label: 'Topologia' }, { id: 'cli', icon: '⌨️', label: 'CLI' }] },
  { title: 'Rede', items: [{ id: 'interfaces', icon: '🔌', label: 'Interfaces' }, { id: 'dhcp', icon: '🏷️', label: 'DHCP' }, { id: 'rotas', icon: '🧭', label: 'Rotas' }] },
  { title: 'Política & Objetos', items: [{ id: 'politicas', icon: '📜', label: 'Políticas' }, { id: 'enderecos', icon: '📍', label: 'Endereços' }, { id: 'servicos', icon: '🔧', label: 'Serviços' }] },
  { title: 'Segurança', items: [{ id: 'webfilter', icon: '🛡️', label: 'Filtro web' }, { id: 'appctrl', icon: '📱', label: 'Aplicações' }] },
  { title: 'VPN', items: [{ id: 'vpn', icon: '🔐', label: 'IPsec' }] },
  { title: 'Monitor', items: [{ id: 'logs', icon: '📋', label: 'Logs' }, { id: 'auditoria', icon: '🧑‍⚖️', label: 'Auditoria' }] },
];

const PAGES = {
  painel: pagePainel, topologia: renderTopology, cli: renderTerminal, interfaces: pageInterfaces, dhcp: pageDhcp, rotas: pageRotas,
  politicas: pagePoliticas, enderecos: pageEnderecos, servicos: pageServicos, webfilter: pageWebfilter, appctrl: pageApp,
  vpn: pageVpn, logs: pageLogs, auditoria: pageAuditoria,
};

export function renderPage() {
  const page = $('#page');
  (PAGES[app.page] ?? pagePainel)(page);
}

const cfg = () => app.world.cfg(app.fw);
const R = (path) => rows(cfg(), path);
const tags = (list, cls = '') => (list ?? []).map((x) => `<span class="tag ${cls}">${esc(x)}</span>`).join('') || '<span class="muted">—</span>';
const cidr = (ipmask) => { try { const c = parseCidr(ipmask); return `${intToIp(c.ip)}/${c.prefix}`; } catch { return ipmask ?? ''; } };
const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
const keyTok = (path, k) => (SCHEMA[path].keyType === 'int' ? k : q(k));

/** Roda um roteiro, mostra o equivalente no CLI e trata erro. */
function run(script, okMsg = '✅ Feito.') {
  const r = app.runScript(app.fw, script);
  if (r.ok) toast(`${okMsg}<details class="equiv" open><summary>Equivalente no CLI</summary><pre>${esc(script)}</pre></details>`, 'ok', 6000);
  else toast(`⛔ <b>Erro</b> em <code>${esc(r.line)}</code><pre>${esc(r.out)}</pre>${r.hint ? `💡 ${esc(r.hint)}` : ''}`, 'err', 9000);
  return r;
}

function header(title, sub, actions = '') {
  return `<div class="toolbar" style="justify-content:space-between"><div><h2>${title}</h2><p class="sub" style="margin:0">${sub}</p></div><div class="toolbar" style="margin:0">${actions}</div></div>`;
}
function bindActions(page, handlers) {
  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const fn = handlers[b.dataset.act];
    if (fn) fn(b.dataset.key, b);
  });
}
function delScript(path, key) { return `config ${path}\n    delete ${keyTok(path, key)}\nend`; }
function confirmDelete(path, key) {
  const used = usages(cfg(), path, key);
  if (used.length) { toast(`⛔ "${esc(key)}" está em uso por: ${esc(used.slice(0, 3).join('; '))}. Remova o uso antes.`, 'err', 7000); return; }
  if (confirm(`Apagar ${path} "${key}"?`)) run(delScript(path, key), '🗑️ Apagado.');
}

// ================================================================= PAINEL
function pagePainel(page) {
  const w = app.world;
  const ifs = w.interfaces(app.fw).filter((i) => i.type !== 'physical' || i.cidr);
  const tun = w.tunnels().filter((t) => t.fw === app.fw);
  const f = analyze(w, app.fw);
  const sc = score(f);
  const logs = w.logs.filter((l) => l.fw === app.fw).slice(-6).reverse();
  page.innerHTML = `
    ${header(`📊 ${app.fw}`, w.fws[app.fw].site, `<button class="btn" data-act="reset">↺ Restaurar laboratório</button>`)}
    <div class="cards">
      <div class="card"><h4>🖥️ Sistema</h4><div class="kv">
        <span>Hostname</span><span>${esc(cfg()['system global'].f.hostname)}</span>
        <span>Versão</span><span class="small">${VERSION}</span>
        <span>IP público</span><span><code>${w.wanIp(app.fw) ?? '—'}</code></span>
        <span>Modo</span><span>NAT</span></div></div>
      <div class="card"><h4>🔌 Interfaces</h4>${ifs.map((i) => `<div class="kv" style="grid-template-columns:110px 1fr auto"><span>${esc(i.name)}</span><span><code>${i.net ? cidr(i.ip) : '—'}</code></span><span class="pill ${i.type === 'tunnel' ? (w.tunnelState(app.fw, i.name).up ? 'up' : 'down') : i.status === 'up' ? 'up' : 'down'}">${i.type === 'tunnel' ? (w.tunnelState(app.fw, i.name).up ? 'UP' : 'DOWN') : i.status.toUpperCase()}</span></div>`).join('')}</div>
      <div class="card"><h4>🔐 VPN</h4>${tun.length ? tun.map((t) => `<div class="kv" style="grid-template-columns:1fr auto"><span>${esc(t.name)}</span><span class="pill ${t.up ? 'up' : 'down'}">${t.up ? 'UP' : 'DOWN'}</span></div>${t.up ? '' : `<p class="small muted" style="margin:4px 0 0">${esc(t.error)}</p>`}`).join('') : '<p class="muted small">Nenhum túnel.</p>'}</div>
      <div class="card"><h4>🧑‍⚖️ Auditoria</h4><div class="score" style="color:${sc >= 85 ? 'var(--green)' : sc >= 60 ? 'var(--amber)' : 'var(--red)'}">${sc}<small style="font-size:1rem">/100</small></div><p class="small muted" style="margin:0">${f.filter((x) => x.level === 'erro').length} erro(s) · ${f.filter((x) => x.level === 'aviso').length} aviso(s)</p><button class="btn sm" data-act="audit" style="margin-top:6px">Ver detalhes</button></div>
      <div class="card"><h4>📜 Políticas</h4><div class="kv"><span>Regras</span><span>${R('firewall policy').length}</span><span>Endereços</span><span>${R('firewall address').length - 1}</span><span>Perfis web</span><span>${R('webfilter profile').length}</span><span>DHCP</span><span>${R('system dhcp server').length} servidor(es)</span></div></div>
      <div class="card"><h4>📋 Últimos eventos</h4>${logs.length ? logs.map((l) => `<div class="small"><span class="${l.action === 'accept' ? 'act-accept' : 'act-deny'}">${l.action}</span> ${esc(l.src)} → ${esc(l.url ?? l.dst)} <span class="muted">(regra ${l.policyid})</span></div>`).join('') : '<p class="muted small">Sem tráfego ainda. Teste um pacote na 🗺️ Topologia.</p>'}</div>
    </div>
    <div class="card"><h4>🧭 Como usar</h4><p class="small" style="margin:0">Use o menu à esquerda como no painel de um firewall corporativo, ou o <b>⌨️ CLI</b>. Tudo que você salva pelo painel mostra o <b>comando equivalente</b> no CLI. Troque entre <b>FW-MATRIZ</b> e <b>FW-FILIAL</b> no topo. Seu progresso fica salvo neste navegador. <button class="btn sm ghost" data-act="wipe">Apagar todo o progresso</button></p></div>`;
  bindActions(page, {
    reset: () => { if (confirm('Restaurar o laboratório? Suas alterações serão desfeitas.')) app.resetLab(); },
    audit: () => app.go('auditoria'),
    wipe: () => { if (confirm('Apagar TODO o progresso (capítulos, quiz e laboratório)?')) wipeProgress(); },
  });
}

// ================================================================= INTERFACES
function pageInterfaces(page) {
  const list = app.world.interfaces(app.fw);
  page.innerHTML = `${header('🔌 Interfaces', 'Cada porta (ou VLAN) é uma rede diferente. O IP aqui é o "gateway" daquela rede.', '<button class="btn primary" data-act="new">+ Nova VLAN</button>')}
    <table class="grid-table"><thead><tr><th>Nome</th><th>Tipo</th><th>IP/Máscara</th><th>Função</th><th>Acesso admin</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map((i) => `<tr><td><b>${esc(i.name)}</b>${i.alias ? `<br><span class="small muted">${esc(i.alias)}</span>` : ''}</td>
      <td>${i.type}${i.type === 'vlan' ? `<br><span class="small muted">VLAN ${i.vlanid} na ${esc(i.interface)}</span>` : ''}${i.type === 'tunnel' ? '<br><span class="small muted">túnel IPsec</span>' : ''}</td>
      <td><code>${i.cidr ? cidr(i.ip) : '—'}</code>${i.net ? `<br><span class="small muted">rede ${i.net}</span>` : ''}</td>
      <td>${i.role === 'undefined' ? '—' : i.role.toUpperCase()}</td><td>${tags(i.allowaccess)}</td>
      <td><span class="pill ${i.status === 'up' ? 'up' : 'down'}">${i.status}</span></td>
      <td class="acts">${i.type !== 'tunnel' ? `<button class="btn sm" data-act="edit" data-key="${esc(i.name)}">✏️</button>` : ''}${i.type === 'vlan' || i.type === 'loopback' ? `<button class="btn sm danger" data-act="del" data-key="${esc(i.name)}">🗑</button>` : ''}</td></tr>`).join('')}
    </tbody></table>`;
  bindActions(page, {
    new: () => openEditor('system interface', null, { defaults: { type: 'vlan', interface: 'port2', role: 'lan', allowaccess: ['ping'] } }),
    edit: (k) => openEditor('system interface', k),
    del: (k) => confirmDelete('system interface', k),
  });
}

// ================================================================= DHCP
function pageDhcp(page) {
  const w = app.world;
  const servers = R('system dhcp server');
  page.innerHTML = `${header('🏷️ Servidores DHCP', 'Quem "empresta" IP para os equipamentos de cada rede. Aqui você também vê o MAC de cada máquina e pode fixar o IP dela.', '<button class="btn primary" data-act="new">+ Novo servidor</button>')}
    ${servers.length ? `<table class="grid-table"><thead><tr><th>#</th><th>Interface</th><th>Faixa</th><th>Gateway / DNS</th><th>Reservas</th><th>Status</th><th></th></tr></thead><tbody>
    ${servers.map((s) => `<tr class="${s.status === 'disable' ? 'disabled' : ''}"><td>${s.key}</td><td><span class="tag intf">${esc(s.interface)}</span></td>
      <td>${entriesOf(s._e.c['ip-range']).map(([, e]) => `<code>${e.f['start-ip']} – ${e.f['end-ip']}</code>`).join('<br>') || '<span class="muted">rede inteira</span>'}</td>
      <td><code>${s['default-gateway'] ?? '—'}</code><br><code>${s['dns-server1'] ?? '—'}</code></td>
      <td>${entriesOf(s._e.c['reserved-address']).map(([, e]) => `<code>${e.f.ip}</code> ← <code class="small">${e.f.mac}</code>`).join('<br>') || '—'}</td>
      <td><span class="pill ${s.status === 'enable' ? 'up' : 'down'}">${s.status}</span></td>
      <td class="acts"><button class="btn sm" data-act="edit" data-key="${s.key}">✏️</button><button class="btn sm danger" data-act="del" data-key="${s.key}">🗑</button></td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">Nenhum servidor DHCP.</div>'}
    <h3 style="margin-top:22px">📡 Equipamentos que pegaram IP (leases)</h3>
    ${servers.map((s) => {
      const leases = w.dhcpLeases(app.fw, s.interface);
      return `<p class="small muted" style="margin:10px 0 4px">Interface <b>${esc(s.interface)}</b></p>
      <table class="grid-table"><thead><tr><th>IP</th><th>MAC</th><th>Fabricante</th><th>Equipamento</th><th>Tipo</th><th></th></tr></thead><tbody>
      ${leases.map((l) => `<tr><td><code>${l.ip}</code></td><td><code>${l.mac}</code></td><td>${macVendor(l.mac)}</td><td>${esc(w.host(l.host)?.label ?? l.host)}</td><td>${l.reserved ? '<span class="pill up">reserva</span>' : '<span class="pill warn">dinâmico</span>'}</td>
        <td class="acts">${l.reserved ? '' : `<button class="btn sm" data-act="reserve" data-key="${s.key}|${l.ip}|${l.mac}|${l.host}">📌 Fixar este IP</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Ninguém pegou IP nesta rede.</td></tr>'}
      </tbody></table>`;
    }).join('')}`;
  bindActions(page, {
    new: () => openEditor('system dhcp server', null, { defaults: { 'dns-server1': '8.8.8.8', netmask: '255.255.255.0' } }),
    edit: (k) => openEditor('system dhcp server', k),
    del: (k) => confirmDelete('system dhcp server', k),
    reserve: (k) => {
      const [id, ip, mac, host] = k.split('|');
      const s = cfg()['system dhcp server'].items[id];
      const next = Math.max(0, ...s.c['reserved-address'].order.map(Number)) + 1;
      run(`config system dhcp server\n    edit ${id}\n        config reserved-address\n            edit ${next}\n                set ip ${ip}\n                set mac ${mac}\n                set description ${q(host)}\n            next\n        end\n    next\nend`, `📌 ${esc(host)} agora sempre recebe ${ip}.`);
    },
  });
}

// ================================================================= ROTAS
function pageRotas(page) {
  const st = R('router static');
  page.innerHTML = `${header('🧭 Rotas', 'O "GPS" do firewall: para cada destino, por qual porta mandar. A mais específica (maior /) vence.', '<button class="btn primary" data-act="new">+ Nova rota</button>')}
    <table class="grid-table"><thead><tr><th>#</th><th>Destino</th><th>Gateway</th><th>Interface</th><th>Distância</th><th>Status</th><th></th></tr></thead><tbody>
    ${st.map((r) => `<tr class="${r.status === 'disable' ? 'disabled' : ''}"><td>${r.key}</td><td><code>${cidr(r.dst)}</code>${cidr(r.dst) === '0.0.0.0/0' ? ' <span class="small muted">(padrão)</span>' : ''}${r.comment ? `<br><span class="small muted">${esc(r.comment)}</span>` : ''}</td><td><code>${r.gateway === '0.0.0.0' ? '—' : r.gateway}</code></td><td><span class="tag intf">${esc(r.device)}</span></td><td>${r.distance}</td><td><span class="pill ${r.status === 'enable' ? 'up' : 'down'}">${r.status}</span></td>
      <td class="acts"><button class="btn sm" data-act="edit" data-key="${r.key}">✏️</button><button class="btn sm danger" data-act="del" data-key="${r.key}">🗑</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhuma rota estática.</td></tr>'}
    </tbody></table>
    <h3 style="margin-top:22px">Tabela de roteamento (ativa)</h3>
    <pre class="card" style="font-size:.78rem;white-space:pre-wrap">${esc(app.cli().exec('get router info routing-table all').out)}</pre>`;
  bindActions(page, {
    new: () => openEditor('router static', null),
    edit: (k) => openEditor('router static', k),
    del: (k) => confirmDelete('router static', k),
  });
}

// ================================================================= POLÍTICAS
function pagePoliticas(page) {
  const pols = R('firewall policy');
  const hits = {};
  for (const l of app.world.logs) if (l.fw === app.fw) hits[l.policyid] = (hits[l.policyid] ?? 0) + 1;
  page.innerHTML = `${header('📜 Políticas de firewall', 'Lidas de cima para baixo: a primeira que casa decide. No fim, sempre existe a política 0 (nega tudo).', '<button class="btn primary" data-act="new">+ Nova política</button>')}
    <table class="grid-table"><thead><tr><th>ID</th><th>Nome</th><th>De</th><th>Para</th><th>Serviço</th><th>Ação</th><th>NAT</th><th>Perfis</th><th>Usos</th><th></th></tr></thead><tbody>
    ${pols.map((p, i) => `<tr class="${p.status === 'disable' ? 'disabled' : ''}"><td><b>${p.key}</b></td><td>${esc(p.name ?? '')}${p.comments ? `<br><span class="small muted">${esc(p.comments)}</span>` : ''}</td>
      <td>${tags(p.srcintf, 'intf')}<br>${tags(p.srcaddr)}</td><td>${tags(p.dstintf, 'intf')}<br>${tags(p.dstaddr)}</td><td>${tags(p.service, 'svc')}</td>
      <td class="act-${p.action}">${p.action === 'accept' ? '✔ ACCEPT' : '✖ DENY'}</td><td>${p.nat === 'enable' ? '✔' : '—'}</td>
      <td>${p['utm-status'] === 'enable' ? [p['webfilter-profile'] && `🛡️ ${p['webfilter-profile']}`, p['application-list'] && `📱 ${p['application-list']}`].filter(Boolean).map((x) => `<span class="tag utm">${esc(x)}</span>`).join('') || '—' : '—'}</td>
      <td>${hits[p.key] ?? 0}</td>
      <td class="acts">${i > 0 ? `<button class="btn sm" title="Subir" data-act="up" data-key="${p.key}">⬆</button>` : ''}${i < pols.length - 1 ? `<button class="btn sm" title="Descer" data-act="down" data-key="${p.key}">⬇</button>` : ''}<button class="btn sm" title="Ativar/desativar" data-act="toggle" data-key="${p.key}">${p.status === 'enable' ? '⏸️' : '▶️'}</button><button class="btn sm" data-act="edit" data-key="${p.key}">✏️</button><button class="btn sm danger" data-act="del" data-key="${p.key}">🗑</button></td></tr>`).join('')}
    <tr class="disabled"><td>0</td><td>Implicit Deny</td><td><span class="tag intf">any</span><br><span class="tag">all</span></td><td><span class="tag intf">any</span><br><span class="tag">all</span></td><td><span class="tag svc">ALL</span></td><td class="act-deny">✖ DENY</td><td>—</td><td>—</td><td>${hits[0] ?? 0}</td><td></td></tr>
    </tbody></table>`;
  bindActions(page, {
    new: () => openEditor('firewall policy', null, { defaults: { action: 'accept', srcintf: ['port2'], dstintf: ['port1'], srcaddr: ['all'], dstaddr: ['all'], service: ['HTTPS'], nat: 'enable', logtraffic: 'all' } }),
    edit: (k) => openEditor('firewall policy', k),
    del: (k) => { if (confirm(`Apagar a política ${k}?`)) run(delScript('firewall policy', k), '🗑️ Política apagada.'); },
    toggle: (k) => { const p = pols.find((x) => x.key === k); run(`config firewall policy\n    edit ${k}\n        set status ${p.status === 'enable' ? 'disable' : 'enable'}\n    next\nend`); },
    up: (k) => { const i = pols.findIndex((x) => x.key === k); run(`config firewall policy\n    move ${k} before ${pols[i - 1].key}\nend`, '⬆ Movida.'); },
    down: (k) => { const i = pols.findIndex((x) => x.key === k); run(`config firewall policy\n    move ${k} after ${pols[i + 1].key}\nend`, '⬇ Movida.'); },
  });
}

// ================================================================= ENDEREÇOS
function pageEnderecos(page) {
  const addrs = R('firewall address');
  const grps = R('firewall addrgrp');
  const value = (a) => ({ ipmask: `<code>${cidr(a.subnet)}</code>`, iprange: `<code>${a['start-ip']} – ${a['end-ip']}</code>`, mac: tags(a.macaddr), fqdn: `<code>${esc(a.fqdn ?? '')}</code>` }[a.type]);
  page.innerHTML = `${header('📍 Endereços', 'Nomes para IPs, redes, faixas, MACs ou domínios. As políticas usam esses nomes.', '<button class="btn primary" data-act="new">+ Novo endereço</button><button class="btn" data-act="newg">+ Novo grupo</button>')}
    <table class="grid-table"><thead><tr><th>Nome</th><th>Tipo</th><th>Valor</th><th>Em uso</th><th>Comentário</th><th></th></tr></thead><tbody>
    ${addrs.map((a) => `<tr><td><b>${esc(a.key)}</b></td><td>${a.key === 'all' ? 'todos' : a.type}</td><td>${a.key === 'all' ? '<code>0.0.0.0/0</code>' : value(a)}</td><td>${usages(cfg(), 'firewall address', a.key).length}</td><td class="small muted">${esc(a.comment ?? '')}</td>
      <td class="acts">${a.key === 'all' ? '' : `<button class="btn sm" data-act="edit" data-key="${esc(a.key)}">✏️</button><button class="btn sm danger" data-act="del" data-key="${esc(a.key)}">🗑</button>`}</td></tr>`).join('')}
    </tbody></table>
    <h3 style="margin-top:22px">Grupos</h3>
    ${grps.length ? `<table class="grid-table"><thead><tr><th>Nome</th><th>Membros</th><th></th></tr></thead><tbody>${grps.map((g) => `<tr><td><b>${esc(g.key)}</b></td><td>${tags(g.member)}</td><td class="acts"><button class="btn sm" data-act="editg" data-key="${esc(g.key)}">✏️</button><button class="btn sm danger" data-act="delg" data-key="${esc(g.key)}">🗑</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum grupo. Grupos juntam vários endereços num nome só (ex.: "servidores").</div>'}`;
  bindActions(page, {
    new: () => openEditor('firewall address', null),
    edit: (k) => openEditor('firewall address', k),
    del: (k) => confirmDelete('firewall address', k),
    newg: () => openEditor('firewall addrgrp', null),
    editg: (k) => openEditor('firewall addrgrp', k),
    delg: (k) => confirmDelete('firewall addrgrp', k),
  });
}

// ================================================================= SERVIÇOS
function pageServicos(page) {
  const svcs = R('firewall service custom');
  const custom = svcs.filter((s) => !(s.key in BUILTIN_SERVICES));
  const builtin = svcs.filter((s) => s.key in BUILTIN_SERVICES);
  const row = (s, edit) => `<tr><td><b>${esc(s.key)}</b></td><td>${s.protocol === 'TCP/UDP/SCTP' ? [s['tcp-portrange']?.length && `TCP ${s['tcp-portrange'].join(' ')}`, s['udp-portrange']?.length && `UDP ${s['udp-portrange'].join(' ')}`].filter(Boolean).join(' · ') : s.protocol === 'ICMP' ? 'ICMP' : 'Todos os protocolos'}</td><td class="small muted">${esc(s.category ?? '')}</td><td class="acts">${edit ? `<button class="btn sm" data-act="edit" data-key="${esc(s.key)}">✏️</button><button class="btn sm danger" data-act="del" data-key="${esc(s.key)}">🗑</button>` : ''}</td></tr>`;
  page.innerHTML = `${header('🔧 Serviços', 'Serviço = protocolo + porta. Ex.: HTTPS = TCP 443. Crie os seus para sistemas internos.', '<button class="btn primary" data-act="new">+ Novo serviço</button>')}
    ${custom.length ? `<table class="grid-table"><thead><tr><th>Nome</th><th>Portas</th><th>Categoria</th><th></th></tr></thead><tbody>${custom.map((s) => row(s, true)).join('')}</tbody></table>` : '<div class="empty">Nenhum serviço personalizado ainda.</div>'}
    <h3 style="margin-top:22px">Pré-definidos</h3>
    <table class="grid-table"><thead><tr><th>Nome</th><th>Portas</th><th>Categoria</th><th></th></tr></thead><tbody>${builtin.map((s) => row(s, false)).join('')}</tbody></table>`;
  bindActions(page, {
    new: () => openEditor('firewall service custom', null),
    edit: (k) => openEditor('firewall service custom', k),
    del: (k) => confirmDelete('firewall service custom', k),
  });
}

// ================================================================= FILTRO WEB
function pageWebfilter(page) {
  const profs = R('webfilter profile');
  const lists = R('webfilter urlfilter');
  page.innerHTML = `${header('🛡️ Filtro web', 'Bloqueio de sites por categoria e listas de exceção. Um perfil só vale quando está ligado numa política.', '<button class="btn primary" data-act="new">+ Novo perfil</button><button class="btn" data-act="newl">+ Nova lista de URL</button>')}
    ${profs.length ? `<table class="grid-table"><thead><tr><th>Perfil</th><th>Categorias bloqueadas</th><th>Lista de URL</th><th>Usado em</th><th></th></tr></thead><tbody>
    ${profs.map((p) => { const filt = entriesOf(p._e.c['ftgd-wf'].c.filters).filter(([, e]) => e.f.action === 'block').map(([, e]) => CATEGORIES[e.f.category]); const ut = p._e.c.web.f['urlfilter-table']; return `<tr><td><b>${esc(p.key)}</b></td><td>${tags(filt)}</td><td>${ut ? `#${ut} ${esc(cfg()['webfilter urlfilter'].items[ut]?.f.name ?? '')}` : '—'}</td><td>${usages(cfg(), 'webfilter profile', p.key).map((u) => u.split(' ').slice(0, 3).join(' ')).join(', ') || '<span class="muted">nenhuma política</span>'}</td><td class="acts"><button class="btn sm" data-act="edit" data-key="${esc(p.key)}">✏️</button><button class="btn sm danger" data-act="del" data-key="${esc(p.key)}">🗑</button></td></tr>`; }).join('')}
    </tbody></table>` : '<div class="empty">Nenhum perfil de filtro web.</div>'}
    <h3 style="margin-top:22px">Listas de URL</h3>
    ${lists.length ? `<table class="grid-table"><thead><tr><th>#</th><th>Nome</th><th>Entradas</th><th></th></tr></thead><tbody>${lists.map((l) => `<tr><td>${l.key}</td><td><b>${esc(l.name ?? '')}</b></td><td>${entriesOf(l._e.c.entries).map(([, e]) => `<span class="tag ${val(SCHEMA['webfilter urlfilter'].children.entries, e, 'action') === 'block' ? '' : 'utm'}">${esc(e.f.url)} → ${val(SCHEMA['webfilter urlfilter'].children.entries, e, 'action')}</span>`).join('') || '—'}</td><td class="acts"><button class="btn sm" data-act="editl" data-key="${l.key}">✏️</button><button class="btn sm danger" data-act="dell" data-key="${l.key}">🗑</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhuma lista. Listas de URL servem para liberar (exempt) ou bloquear sites específicos.</div>'}`;
  bindActions(page, {
    new: () => openEditor('webfilter profile', null),
    edit: (k) => openEditor('webfilter profile', k),
    del: (k) => confirmDelete('webfilter profile', k),
    newl: () => openEditor('webfilter urlfilter', null),
    editl: (k) => openEditor('webfilter urlfilter', k),
    dell: (k) => confirmDelete('webfilter urlfilter', k),
  });
}

function pageApp(page) {
  const lists = R('application list');
  const E = SCHEMA['application list'].children.entries;
  page.innerHTML = `${header('📱 Controle de aplicação', 'Reconhece programas pelo comportamento do tráfego (torrent, jogos, proxies), não pela porta.', '<button class="btn primary" data-act="new">+ Nova lista</button>')}
    ${lists.length ? `<table class="grid-table"><thead><tr><th>Lista</th><th>Regras</th><th>Usado em</th><th></th></tr></thead><tbody>${lists.map((l) => `<tr><td><b>${esc(l.key)}</b></td><td>${entriesOf(l._e.c.entries).map(([id, e]) => `<div class="small">#${id} ${val(E, e, 'action') === 'block' ? '<span class="act-deny">bloquear</span>' : '<span class="act-accept">permitir</span>'} ${tags([...(e.f.category ?? []), ...(e.f.application ?? [])])}</div>`).join('') || '—'}</td><td>${usages(cfg(), 'application list', l.key).map((u) => u.split(' ').slice(0, 3).join(' ')).join(', ') || '<span class="muted">nenhuma política</span>'}</td><td class="acts"><button class="btn sm" data-act="edit" data-key="${esc(l.key)}">✏️</button><button class="btn sm danger" data-act="del" data-key="${esc(l.key)}">🗑</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhuma lista de controle de aplicação.</div>'}
    <div class="card"><h4>Aplicações reconhecidas</h4><div class="cats">${Object.entries(APPS).map(([a, c]) => `<span><b>${a}</b> <span class="muted">${c}</span></span>`).join('')}</div></div>`;
  bindActions(page, {
    new: () => openEditor('application list', null),
    edit: (k) => openEditor('application list', k),
    del: (k) => confirmDelete('application list', k),
  });
}

// ================================================================= VPN
function pageVpn(page) {
  const w = app.world;
  const p1s = R('vpn ipsec phase1-interface');
  const p2s = R('vpn ipsec phase2-interface');
  page.innerHTML = `${header('🔐 VPN IPsec', 'Túneis criptografados entre sites. Fase 1 = os firewalls se autenticam; fase 2 = quais redes passam.', '<button class="btn primary" data-act="new">+ Novo túnel (fase 1)</button>')}
    ${p1s.length ? p1s.map((p) => {
      const t = w.tunnelState(app.fw, p.key);
      const mine = p2s.filter((x) => x.phase1name === p.key);
      return `<div class="card"><div class="toolbar" style="justify-content:space-between;margin:0"><h4 style="margin:0">🔐 ${esc(p.key)} <span class="pill ${t.up ? 'up' : 'down'}">${t.up ? 'UP' : 'DOWN'}</span></h4><div class="toolbar" style="margin:0"><button class="btn sm" data-act="edit" data-key="${esc(p.key)}">✏️ Fase 1</button><button class="btn sm" data-act="new2" data-key="${esc(p.key)}">+ Fase 2</button><button class="btn sm danger" data-act="del" data-key="${esc(p.key)}">🗑</button></div></div>
        <div class="kv" style="margin-top:8px"><span>Local → remoto</span><span><code>${w.iface(app.fw, p.interface)?.addr ?? '?'}</code> → <code>${p['remote-gw']}</code> (${esc(p.interface)})</span>
          <span>IKE</span><span>v${p['ike-version']} · ${tags(p.proposal, 'svc')} · DH ${p.dhgrp.join(' ')}</span>
          <span>Fase 1</span><span>${t.phase1Up ? '<span class="pill up">OK</span>' : `<span class="pill down">falhou</span> ${esc(t.error ?? '')}`}</span></div>
        ${!t.up && t.hint ? `<div class="hint">💡 ${esc(t.hint)}</div>` : ''}
        <table class="grid-table" style="margin-top:10px"><thead><tr><th>Fase 2</th><th>Rede local</th><th>Rede remota</th><th>Status</th><th></th></tr></thead><tbody>
        ${mine.map((x) => { const s = t.phase2?.find((y) => y.name === x.key); return `<tr><td><b>${esc(x.key)}</b></td><td><code>${cidr(x['src-subnet'])}</code></td><td><code>${cidr(x['dst-subnet'])}</code></td><td>${s?.up ? '<span class="pill up">UP</span>' : `<span class="pill down">DOWN</span> <span class="small muted">${esc(s?.error ?? (t.phase1Up ? '' : 'fase 1 caiu'))}</span>`}</td><td class="acts"><button class="btn sm" data-act="edit2" data-key="${esc(x.key)}">✏️</button><button class="btn sm danger" data-act="del2" data-key="${esc(x.key)}">🗑</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Nenhuma fase 2 — o túnel não sobe sem ela.</td></tr>'}
        </tbody></table>
        <details class="debug"><summary>📜 Log de negociação IKE</summary><pre>${esc(t.log.join('\n'))}</pre></details></div>`;
    }).join('') : '<div class="empty">Nenhum túnel. Um túnel liga esta rede à rede de outro site pela internet, com criptografia.</div>'}`;
  bindActions(page, {
    new: () => openEditor('vpn ipsec phase1-interface', null, { defaults: { interface: 'port1', 'ike-version': '2', proposal: ['aes256-sha256'], dhgrp: ['14'] } }),
    edit: (k) => openEditor('vpn ipsec phase1-interface', k),
    del: (k) => confirmDelete('vpn ipsec phase1-interface', k),
    new2: (k) => openEditor('vpn ipsec phase2-interface', null, { defaults: { phase1name: k, proposal: ['aes256-sha256'] }, keyHint: `${k}-p2` }),
    edit2: (k) => openEditor('vpn ipsec phase2-interface', k),
    del2: (k) => confirmDelete('vpn ipsec phase2-interface', k),
  });
}

// ================================================================= LOGS
let logFilter = 'todos';
function pageLogs(page) {
  const all = app.world.logs.filter((l) => l.fw === app.fw).slice().reverse();
  const list = all.filter((l) => logFilter === 'todos' || (logFilter === 'ok' ? l.action === 'accept' : l.action !== 'accept')).slice(0, 300);
  const fmt = (t) => new Date(t).toISOString().slice(11, 19);
  page.innerHTML = `${header('📋 Logs de tráfego', 'Tudo que passou (ou foi barrado) pelo firewall. É aqui que se investiga um chamado.', `<select id="lf" class="btn"><option value="todos">Todos</option><option value="ok" ${logFilter === 'ok' ? 'selected' : ''}>Permitidos</option><option value="bad" ${logFilter === 'bad' ? 'selected' : ''}>Bloqueados</option></select><button class="btn" data-act="clear">Limpar</button>`)}
    ${list.length ? `<table class="grid-table"><thead><tr><th>Hora</th><th>Origem</th><th>Destino</th><th>Serviço</th><th>Interfaces</th><th>Regra</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>
    ${list.map((l) => `<tr><td class="small">${fmt(l.t)}</td><td><code>${l.src}</code></td><td><code>${l.dst}</code>${l.url ? `<br><span class="small muted">${esc(l.url)}</span>` : ''}</td><td>${esc(l.service)}</td><td class="small">${esc(l.srcintf)} → ${esc(l.dstintf)}</td><td>${l.policyid}</td><td class="${l.action === 'accept' ? 'act-accept' : 'act-deny'}">${l.action}</td><td class="small">${esc(l.msg ?? '')}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">Nenhum log ainda. Mande pacotes pela 🗺️ Topologia.</div>'}`;
  $('#lf', page).addEventListener('change', (e) => { logFilter = e.target.value; pageLogs(page); });
  bindActions(page, { clear: () => { app.world.logs = app.world.logs.filter((l) => l.fw !== app.fw); app.changed(); } });
}

// ================================================================= AUDITORIA
function pageAuditoria(page) {
  const f = analyze(app.world, app.fw);
  const sc = score(f);
  page.innerHTML = `${header('🧑‍⚖️ Auditoria', `Análise automática da configuração do ${app.fw}, como um auditor de segurança faria.`)}
    <div class="card" style="display:flex;gap:20px;align-items:center"><div class="score" style="color:${sc >= 85 ? 'var(--green)' : sc >= 60 ? 'var(--amber)' : 'var(--red)'}">${sc}<small style="font-size:1rem">/100</small></div>
    <div>${f.filter((x) => x.level === 'erro').length} erro(s) · ${f.filter((x) => x.level === 'aviso').length} aviso(s) · ${f.filter((x) => x.level === 'dica').length} dica(s)</div></div>
    ${f.map((x) => `<div class="finding ${x.level}"><b>${x.level === 'erro' ? '⛔' : x.level === 'aviso' ? '⚠️' : '💡'} ${esc(x.title)}</b><p>${esc(x.detail)}</p><code>${esc(x.where)}</code></div>`).join('') || '<div class="empty">✨ Nada a apontar. Configuração impecável!</div>'}`;
}

// ================================================================= EDITOR GENÉRICO
const VIS = {
  'system interface': { interface: (f) => f.type === 'vlan', vlanid: (f) => f.type === 'vlan' },
  'firewall address': { subnet: (f) => f.type === 'ipmask', 'start-ip': (f) => f.type === 'iprange', 'end-ip': (f) => f.type === 'iprange', macaddr: (f) => f.type === 'mac', fqdn: (f) => f.type === 'fqdn' },
  'firewall service custom': { 'tcp-portrange': (f) => f.protocol === 'TCP/UDP/SCTP', 'udp-portrange': (f) => f.protocol === 'TCP/UDP/SCTP' },
  'firewall policy': { 'webfilter-profile': (f) => f['utm-status'] === 'enable', 'application-list': (f) => f['utm-status'] === 'enable' },
};
const REFRESH = ['type', 'protocol', 'utm-status'];
const LABELS = {
  srcintf: 'Interface de entrada', dstintf: 'Interface de saída', srcaddr: 'Origem', dstaddr: 'Destino', service: 'Serviço', action: 'Ação', nat: 'NAT',
  'utm-status': 'Perfis de segurança', 'webfilter-profile': 'Filtro web', 'application-list': 'Controle de aplicação', logtraffic: 'Log', name: 'Nome', comments: 'Comentário',
  ip: 'IP / máscara', allowaccess: 'Acesso administrativo', vlanid: 'VLAN ID', interface: 'Interface', role: 'Função', alias: 'Apelido',
  subnet: 'Rede (IP/máscara)', macaddr: 'MAC(s)', fqdn: 'Domínio', 'remote-gw': 'IP público do outro lado', psksecret: 'Senha (PSK)', 'ike-version': 'Versão IKE',
  proposal: 'Criptografia', dhgrp: 'Grupos DH', 'src-subnet': 'Rede local', 'dst-subnet': 'Rede remota', phase1name: 'Fase 1', 'default-gateway': 'Gateway', 'dns-server1': 'DNS 1', 'dns-server2': 'DNS 2', netmask: 'Máscara',
  dst: 'Destino', gateway: 'Gateway', device: 'Interface', distance: 'Distância', member: 'Membros', 'tcp-portrange': 'Portas TCP', 'udp-portrange': 'Portas UDP',
};

function fromStored(def, v) {
  if (v == null) {
    if (Array.isArray(def.default)) return [...def.default];
    if (def.default != null) return def.type === 'ipmask' ? cidr(def.default) : String(def.default);
    return (def.type === 'ref' && def.multi) || ['enums', 'macs', 'portrange'].includes(def.type) ? [] : '';
  }
  if (def.type === 'ipmask') return cidr(v);
  if (def.type === 'int') return String(v);
  return structuredClone(v);
}
const sameVal = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

function serialize(def, v) {
  if (Array.isArray(v)) return def.type === 'ref' ? v.map(q).join(' ') : v.join(' ');
  if (['string', 'password'].includes(def.type) || (def.type === 'ref')) return q(v);
  return String(v);
}

function fieldInput(path, name, def, v) {
  const id = `f-${name}`;
  if (def.type === 'enum') {
    return `<select id="${id}" data-f="${name}">${def.options.map((o) => `<option value="${o}" ${String(v) === o ? 'selected' : ''}>${name === 'category' ? `${o} — ${CATEGORIES[o]}` : o}</option>`).join('')}</select>`;
  }
  if (def.type === 'enums' || (def.type === 'ref' && def.multi)) {
    const opts = def.type === 'enums' ? def.options : [...(def.extra ?? []), ...def.ref.flatMap((p) => cfg()[p].order)];
    return `<div class="chips" data-multi="${name}">${opts.map((o) => `<label><input type="checkbox" value="${esc(o)}" ${(v ?? []).includes(o) ? 'checked' : ''}/>${esc(o)}</label>`).join('')}</div>`;
  }
  if (def.type === 'ref') {
    const opts = def.ref.flatMap((p) => cfg()[p].order.map((k) => [k, p === 'webfilter urlfilter' ? `#${k} ${cfg()[p].items[k].f.name ?? ''}` : k]));
    return `<select id="${id}" data-f="${name}"><option value="">—</option>${opts.map(([k, label]) => `<option value="${esc(k)}" ${String(v) === k ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  }
  const ph = { ipmask: '192.168.1.0/24', ip: '0.0.0.0', mac: 'aa:bb:cc:dd:ee:ff', macs: 'aa:bb:cc:dd:ee:ff', portrange: '443 8000-8100' }[def.type] ?? '';
  const shown = Array.isArray(v) ? v.join(' ') : v ?? '';
  return `<input id="${id}" data-f="${name}" type="${def.type === 'int' ? 'number' : def.type === 'password' ? 'text' : 'text'}" value="${esc(shown)}" placeholder="${ph}" spellcheck="false" />`;
}

/**
 * Abre o formulário de um item. Tudo é salvo gerando comandos de CLI (o painel é só uma "casca"
 * do CLI), e o comando equivalente é mostrado ao usuário.
 */
export function openEditor(path, key, opts = {}) {
  const node = SCHEMA[path];
  const table = cfg()[path];
  const entry = key != null ? table.items[key] : null;
  const isNew = entry == null;
  const physical = path === 'system interface' && entry && val(node, entry, 'type') !== 'vlan';
  const state = { key: key ?? (node.keyType === 'int' ? String(Math.max(0, ...table.order.map(Number)) + 1) : (opts.keyHint ?? '')), f: {}, children: {} };
  for (const [name, def] of Object.entries(node.fields)) state.f[name] = fromStored(def, entry ? entry.f[name] : opts.defaults?.[name]);
  const orig = structuredClone(state.f);
  // filhos tabela (genérico)
  const childTables = Object.entries(node.children ?? {}).filter(([, c]) => c.kind === 'table');
  for (const [cname, cnode] of childTables) {
    state.children[cname] = entry ? entriesOf(entry.c[cname]).map(([id, e]) => ({ id, f: Object.fromEntries(Object.entries(cnode.fields).map(([n, d]) => [n, fromStored(d, e.f[n])])), orig: true })) : [];
  }
  const origChildren = structuredClone(state.children);
  // filtro web: categorias e lista de URL
  let wf = null;
  if (path === 'webfilter profile') {
    const blocked = entry ? entriesOf(entry.c['ftgd-wf'].c.filters).filter(([, e]) => e.f.action === 'block').map(([, e]) => String(e.f.category)) : [];
    wf = { blocked: new Set(blocked), origBlocked: new Set(blocked), ut: entry?.c.web.f['urlfilter-table'] ?? '', origUt: entry?.c.web.f['urlfilter-table'] ?? '', origIds: entry ? entry.c['ftgd-wf'].c.filters.order.slice() : [] };
  }

  const box = openModal('');
  const draw = (err = '') => {
    const vis = VIS[path] ?? {};
    const fields = Object.entries(node.fields).filter(([name]) => !(vis[name] && !vis[name](state.f)) && !(physical && ['type', 'interface', 'vlanid'].includes(name)));
    box.innerHTML = `<h3>${isNew ? '➕ Novo' : '✏️ Editar'} · ${esc(node.label ?? path)}${isNew ? '' : ` <code>${esc(key)}</code>`}</h3>
      <div class="form">
        ${isNew ? `<label>${node.keyType === 'int' ? 'ID' : 'Nome'}</label>${node.keyType === 'int' ? `<input id="k" value="${esc(state.key)}" type="number" min="1" />` : `<input id="k" value="${esc(state.key)}" placeholder="ex.: rede-financeiro" spellcheck="false" />`}` : ''}
        ${fields.map(([name, def]) => `<label for="f-${name}">${LABELS[name] ?? name}${def.help ? `<small>${esc(def.help)}</small>` : ''}</label>${fieldInput(path, name, def, state.f[name])}`).join('')}
        ${wf ? `<label>Lista de URL<small>exceções/bloqueios por site</small></label><select id="wf-ut"><option value="">—</option>${cfg()['webfilter urlfilter'].order.map((k) => `<option value="${k}" ${String(wf.ut) === k ? 'selected' : ''}>#${k} ${esc(cfg()['webfilter urlfilter'].items[k].f.name ?? '')}</option>`).join('')}</select>
          <div class="subtable" style="grid-column:1/-1"><h5>Categorias — marque para BLOQUEAR</h5><div class="cat-grid">${Object.entries(CATEGORIES).map(([id, n]) => `<label>${id}. ${esc(n)}<input type="checkbox" data-cat="${id}" ${wf.blocked.has(id) ? 'checked' : ''}/></label>`).join('')}</div></div>` : ''}
        ${childTables.map(([cname, cnode]) => `<div class="subtable"><h5>${esc({ 'ip-range': 'Faixas de IP', 'reserved-address': 'Reservas (IP fixo pelo MAC)', entries: path === 'webfilter urlfilter' ? 'URLs' : 'Regras' }[cname] ?? cname)}</h5>
          ${state.children[cname].map((r, i) => `<div class="row">${Object.entries(cnode.fields).map(([n, d]) => (d.type === 'enums'
            ? `<div class="chips" data-cmulti="${cname}|${i}|${n}" style="flex-basis:100%">${d.options.map((o) => `<label><input type="checkbox" value="${o}" ${(r.f[n] ?? []).includes(o) ? 'checked' : ''}/>${o}</label>`).join('')}</div>`
            : d.type === 'enum' ? `<select data-c="${cname}|${i}|${n}" title="${n}">${d.options.map((o) => `<option ${String(r.f[n]) === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`
              : `<input data-c="${cname}|${i}|${n}" value="${esc(Array.isArray(r.f[n]) ? r.f[n].join(' ') : r.f[n] ?? '')}" placeholder="${n}" spellcheck="false" />`)).join('')}<button class="btn sm danger" data-rm="${cname}|${i}">✕</button></div>`).join('')}
          <button class="btn sm" data-add="${cname}">+ adicionar</button></div>`).join('')}
      </div>
      <details class="equiv"><summary>Ver o comando equivalente no CLI</summary><pre id="equiv"></pre></details>
      <div class="modal-actions"><span class="err">${esc(err)}</span><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-save>💾 Salvar</button></div>`;
    $('#equiv', box).textContent = buildScript() || '(nenhuma alteração)';
  };

  const read = () => {
    if (isNew) state.key = $('#k', box).value.trim();
    for (const el of $$('[data-f]', box)) state.f[el.dataset.f] = el.value;
    for (const el of $$('[data-multi]', box)) state.f[el.dataset.multi] = $$('input:checked', el).map((i) => i.value);
    for (const el of $$('[data-c]', box)) { const [c, i, n] = el.dataset.c.split('|'); const d = node.children[c].fields[n]; state.children[c][i].f[n] = ['portrange', 'macs'].includes(d.type) ? el.value.split(/[\s,]+/).filter(Boolean) : el.value; }
    for (const el of $$('[data-cmulti]', box)) { const [c, i, n] = el.dataset.cmulti.split('|'); state.children[c][i].f[n] = $$('input:checked', el).map((x) => x.value); }
    if (wf) { wf.ut = $('#wf-ut', box).value; wf.blocked = new Set($$('[data-cat]', box).filter((x) => x.checked).map((x) => x.dataset.cat)); }
  };

  const buildScript = () => {
    const lines = [];
    for (const [name, def] of Object.entries(node.fields)) {
      let v = state.f[name];
      if (['portrange', 'macs'].includes(def.type) && typeof v === 'string') v = v.split(/[\s,]+/).filter(Boolean);
      if (!isNew && sameVal(v, orig[name])) continue;
      if (isNew && (v === '' || (Array.isArray(v) && !v.length) || sameVal(v, fromStored(def, undefined)))) continue;
      if (v === '' || (Array.isArray(v) && !v.length)) { if (!isNew) lines.push(`        unset ${name}`); continue; }
      lines.push(`        set ${name} ${serialize(def, v)}`);
    }
    for (const [cname, cnode] of childTables) {
      const now = state.children[cname], before = origChildren[cname];
      const cl = [];
      for (const b of before) if (!now.some((r) => r.id === b.id)) cl.push(`            delete ${b.id}`);
      for (const r of now) {
        const prev = before.find((b) => b.id === r.id);
        const sets = Object.entries(cnode.fields).filter(([n]) => {
          const v = r.f[n];
          if (v === '' || (Array.isArray(v) && !v.length)) return false;
          return !prev || !sameVal(v, prev.f[n]);
        }).map(([n, d]) => `                set ${n} ${serialize(d, r.f[n])}`);
        if (sets.length || !prev) cl.push(`            edit ${r.id}`, ...sets, '            next');
      }
      if (cl.length) lines.push(`        config ${cname}`, ...cl, '        end');
    }
    if (wf) {
      if (String(wf.ut) !== String(wf.origUt)) lines.push('        config web', wf.ut ? `            set urlfilter-table ${wf.ut}` : '            unset urlfilter-table', '        end');
      const changed = wf.blocked.size !== wf.origBlocked.size || [...wf.blocked].some((x) => !wf.origBlocked.has(x));
      if (changed) {
        const cl = wf.origIds.map((id) => `                delete ${id}`);
        [...wf.blocked].sort((a, b) => a - b).forEach((c, i) => cl.push(`                edit ${i + 1}`, `                    set category ${c}`, '                    set action block', '                next'));
        lines.push('        config ftgd-wf', '            config filters', ...cl, '            end', '        end');
      }
    }
    if (!lines.length && !isNew) return '';
    if (!state.key) return '';
    return [`config ${path}`, `    edit ${keyTok(path, state.key)}`, ...lines, '    next', 'end'].join('\n');
  };

  draw();
  box.addEventListener('change', (e) => {
    read();
    if (REFRESH.includes(e.target.dataset?.f)) draw(); else $('#equiv', box).textContent = buildScript() || '(nenhuma alteração)';
  });
  box.addEventListener('input', () => { read(); $('#equiv', box).textContent = buildScript() || '(nenhuma alteração)'; });
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { closeModal(); return; }
    const add = e.target.closest('[data-add]');
    if (add) {
      read();
      const c = add.dataset.add;
      const cnode = node.children[c];
      const ids = [...state.children[c].map((r) => Number(r.id)), 0];
      state.children[c].push({ id: String(Math.max(...ids) + 1), f: Object.fromEntries(Object.entries(cnode.fields).map(([n, d]) => [n, fromStored(d, undefined)])) });
      draw(); return;
    }
    const rm = e.target.closest('[data-rm]');
    if (rm) { read(); const [c, i] = rm.dataset.rm.split('|'); state.children[c].splice(Number(i), 1); draw(); return; }
    if (e.target.closest('[data-save]')) {
      read();
      if (isNew && !state.key) { draw(node.keyType === 'int' ? 'Informe o ID.' : 'Informe um nome.'); return; }
      if (isNew && state.key in table.items) { draw(`Já existe "${state.key}".`); return; }
      const script = buildScript();
      if (!script) { closeModal(); return; }
      const r = app.runScript(app.fw, script);
      if (!r.ok) { draw(`${r.out}${r.hint ? `\n💡 ${r.hint}` : ''}`); return; }
      closeModal();
      toast(`✅ Salvo.<details class="equiv" open><summary>Equivalente no CLI</summary><pre>${esc(script)}</pre></details>`, 'ok', 6000);
    }
  });
}
