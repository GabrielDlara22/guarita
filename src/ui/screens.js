// As telas do painel, na mesma organização do painel web do equipamento:
// Dashboard, Network, Policy & Objects, Security Profiles, VPN, System, Security Fabric, Log & Report.
import { app, esc, toast } from './main.js';
import { SCHEMA, CATEGORIES, APPS, APP_CATEGORIES, PROPOSALS, DHGROUPS, BUILTIN_SERVICES } from '../core/schema.js';
import { rows, val, entriesOf, usages, backupText } from '../core/config.js';
import { parseCidr, intToIp, macVendor, isIp, inSubnet } from '../core/ip.js';
import { analyze, score } from '../core/analyzer.js';
import { VERSION } from '../core/cli.js';
import { SITES } from '../core/schema.js';
import { sec, row, text, num, select, toggle, radios, checks, members, bindForm, formError, q, qs, $, $$ } from './forms.js';

// ------------------------------------------------------------------ menu
export const MENU = [
  { label: 'Dashboard', icon: '▦', items: [['dash-status', 'Status'], ['dash-network', 'Network']] },
  { label: 'Network', icon: '⇄', items: [['net-interfaces', 'Interfaces'], ['net-dns', 'DNS', 1], ['net-sdwan', 'SD-WAN', 1], ['net-routes', 'Static Routes']] },
  { label: 'Policy & Objects', icon: '▤', items: [['pol-policy', 'Firewall Policy'], ['pol-address', 'Addresses'], ['pol-isdb', 'Internet Service Database', 1], ['pol-service', 'Services'], ['pol-schedule', 'Schedules', 1], ['pol-vip', 'Virtual IPs'], ['pol-pool', 'IP Pools', 1]] },
  { label: 'Security Profiles', icon: '⛨', items: [['sec-av', 'AntiVirus', 1], ['sec-webfilter', 'Web Filter'], ['sec-dns', 'DNS Filter', 1], ['sec-app', 'Application Control'], ['sec-ips', 'Intrusion Prevention', 1], ['sec-ssl', 'SSL/SSH Inspection', 1]] },
  { label: 'VPN', icon: '⛓', items: [['vpn-ipsec', 'IPsec Tunnels'], ['vpn-wizard', 'IPsec Wizard'], ['vpn-ssl', 'SSL-VPN Settings', 1]] },
  { label: 'User & Authentication', icon: '👤', items: [['user-def', 'User Definition', 1], ['user-groups', 'User Groups', 1]] },
  { label: 'System', icon: '⚙', items: [['sys-admin', 'Administrators'], ['sys-settings', 'Settings'], ['sys-firmware', 'Firmware & Registration', 1]] },
  { label: 'Security Fabric', icon: '✳', items: [['fab-rating', 'Security Rating']] },
  { label: 'Log & Report', icon: '☰', items: [['log-forward', 'Forward Traffic'], ['log-events', 'System Events', 1]] },
];
export const TITLES = Object.fromEntries(MENU.flatMap((g) => g.items.map(([id, label]) => [id, label])));

let ui = { edit: null, sel: null, data: null }; // estado da tela atual
export function resetScreenState() { ui = { edit: null, sel: null, data: null }; }

const cfg = () => app.world.cfg(app.fw);
const R = (p) => rows(cfg(), p);
const cidr = (m) => { try { const c = parseCidr(m); return `${intToIp(c.ip)}/${c.prefix}`; } catch { return m ?? ''; } };
const netmask = (m) => { try { const c = parseCidr(m); return `${intToIp(c.ip)}/${intToIp(c.mask)}`; } catch { return m ?? ''; } };
const isDefault = (m) => !m || m === '0.0.0.0 0.0.0.0';
const nextId = (path) => String(Math.max(0, ...cfg()[path].order.map(Number)) + 1);
const chip = (t, cls = '') => `<span class="chp ${cls}">${esc(t)}</span>`;
const chips = (l, cls) => (l ?? []).map((x) => chip(x, cls)).join('') || '<span class="mut">—</span>';

export function renderScreen() {
  // elemento novo a cada render: nenhum listener de tela anterior sobra
  const old = document.getElementById('page');
  if (!old) return;
  const page = old.cloneNode(false);
  old.replaceWith(page);
  const id = app.page;
  const fn = SCREENS[id];
  if (!fn) { page.innerHTML = `<div class="fg-empty">Este menu existe no equipamento real, mas não é simulado no laboratório.</div>`; return; }
  fn(page);
}

/** Salva via CLI (o painel sempre gera comandos), mostra o equivalente e volta à lista. */
function commit(page, script, after = () => { ui.edit = null; }) {
  if (!script.trim()) { after(); renderScreen(page); return true; }
  const r = app.runScript(app.fw, script);
  if (!r.ok) { formError(page, r); return false; }
  after();
  renderScreen(page);
  toast(`✅ Configuração salva.<details class="equiv"><summary>Ver o comando equivalente no CLI</summary><pre>${esc(script)}</pre></details>`, 'ok', 5000);
  return true;
}

/** Diferença entre dois mapas campo→valor serializado: gera set/unset. */
function diffSets(orig, want, ind = '        ') {
  const out = [];
  for (const [k, v] of Object.entries(want)) {
    if (v === undefined) continue;
    if (v === null || v === '') { if (orig[k] != null && orig[k] !== '') out.push(`${ind}unset ${k}`); continue; }
    if (orig[k] !== v) out.push(`${ind}set ${k} ${v}`);
  }
  return out;
}
function block(path, key, lines, keyType) {
  return [`config ${path}`, `    edit ${keyType === 'int' ? key : q(key)}`, ...lines, '    next', 'end'].join('\n');
}

function listPage(page, { title, toolbar = '', body, tabs = '' }) {
  page.innerHTML = `<div class="fg-page"><div class="fg-title">${title}</div>${tabs}<div class="fg-toolbar">${toolbar}</div>${body}</div>`;
}
function editPage(page, title, body) {
  page.innerHTML = `<div class="fg-page"><div class="fg-title">${title}</div><div class="f-error" hidden></div><div class="fg-form">${body}</div>
    <div class="fg-actions"><button class="fbtn primary" data-ok>OK</button><button class="fbtn" data-cancel>Cancel</button></div></div>`;
}
function onToolbar(page, handlers) {
  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tb]');
    if (b && !b.disabled) handlers[b.dataset.tb]?.(b);
  });
}
const tbBtn = (id, label, enabled = true) => `<button class="tb" data-tb="${id}" ${enabled ? '' : 'disabled'}>${label}</button>`;

/** Tabela com seleção (clique), duplo clique = editar. */
function selectable(page, onEdit) {
  page.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-row]');
    if (!tr) return;
    ui.sel = tr.dataset.row;
    $$('tr[data-row]', page).forEach((x) => x.classList.toggle('sel', x === tr));
    $$('[data-tb="edit"],[data-tb="delete"],[data-tb="convert"]', page).forEach((b) => { b.disabled = false; });
  });
  page.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-row]'); if (tr) { ui.sel = tr.dataset.row; onEdit(tr.dataset.row); } });
}
function deleteEntry(page, path, key, label = key) {
  const used = usages(cfg(), path, key);
  if (used.length) { toast(`⛔ Não é possível apagar "${esc(label)}": está em uso (${esc(used.slice(0, 3).join('; '))}).`, 'err', 7000); return; }
  if (!confirm(`Delete ${label}?`)) return;
  const r = app.runScript(app.fw, `config ${path}\n    delete ${SCHEMA[path].keyType === 'int' ? key : q(key)}\nend`);
  if (!r.ok) toast(`⛔ ${esc(r.out)}`, 'err');
  ui.sel = null;
  renderScreen(page);
}

const SRC = {
  intf: () => [['Interface', ['any', ...app.world.interfaces(app.fw).map((i) => i.name)]]],
  addr: () => [['Address', R('firewall address').map((a) => a.key)], ['Address Group', R('firewall addrgrp').map((a) => a.key)], ['Virtual IP', R('firewall vip').map((a) => a.key)]],
  svc: () => [['Service', R('firewall service custom').map((a) => a.key)], ['Service Group', R('firewall service group').map((a) => a.key)]],
};

// =================================================================== DASHBOARD
function dashStatus(page) {
  const w = app.world;
  const ifs = w.interfaces(app.fw);
  const tun = w.tunnels().filter((t) => t.fw === app.fw);
  const sessions = w.logs.filter((l) => l.fw === app.fw && l.action === 'accept').length;
  const blocked = w.logs.filter((l) => l.fw === app.fw && l.action !== 'accept');
  const topB = Object.entries(blocked.reduce((m, l) => { const k = l.url ?? l.dst; m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const f = analyze(w, app.fw);
  const sc = score(f);
  listPage(page, {
    title: 'Status',
    body: `<div class="widgets">
      <div class="wdg"><h4>System Information</h4><table class="kvt">
        <tr><td>Hostname</td><td>${esc(cfg()['system global'].f.hostname)}</td></tr>
        <tr><td>Serial Number</td><td>GRT60F${app.fw === 'FW-MATRIZ' ? '0000000001' : '0000000002'}</td></tr>
        <tr><td>Firmware</td><td>${esc(VERSION.replace('Guarita OS ', ''))}</td></tr>
        <tr><td>Mode</td><td>NAT</td></tr>
        <tr><td>System Time</td><td>${new Date(w.clock).toISOString().replace('T', ' ').slice(0, 16)}</td></tr>
        <tr><td>Uptime</td><td>12:03:47:10</td></tr>
        <tr><td>WAN IP</td><td>${w.wanIp(app.fw) ?? '—'}</td></tr></table></div>
      <div class="wdg wide"><h4>${app.fw === 'FW-MATRIZ' ? 'GRT-60F' : 'GRT-40F'}</h4>${faceplate(ifs)}</div>
      <div class="wdg"><h4>CPU</h4><div class="gauge"><i style="width:${4 + sessions % 9}%"></i></div><p class="mut">${4 + sessions % 9}%</p><h4>Memory</h4><div class="gauge"><i style="width:31%"></i></div><p class="mut">31%</p></div>
      <div class="wdg"><h4>Sessions</h4><div class="big">${sessions}</div><p class="mut">sessões permitidas desde o boot</p></div>
      <div class="wdg"><h4>IPsec</h4>${tun.length ? tun.map((t) => `<div class="kvl"><span>${t.up ? '<b class="up">▲</b>' : '<b class="dn">▼</b>'} ${esc(t.name)}</span><span class="mut">${t.up ? 'Up' : 'Down'}</span></div>`).join('') : '<p class="mut">No tunnels</p>'}</div>
      <div class="wdg"><h4>Security Rating</h4><div class="big" style="color:${sc >= 85 ? 'var(--ok)' : sc >= 60 ? 'var(--warn)' : 'var(--bad)'}">${sc}</div><p class="mut">${f.filter((x) => x.level === 'erro').length} critical · ${f.filter((x) => x.level === 'aviso').length} medium</p></div>
      <div class="wdg"><h4>Top Blocked (destinations)</h4>${topB.length ? topB.map(([d, n]) => `<div class="kvl"><span>${esc(d)}</span><span class="mut">${n}</span></div>`).join('') : '<p class="mut">No data</p>'}</div>
    </div>`,
  });
}

function faceplate(ifs) {
  const ports = ifs.filter((i) => i.type === 'physical');
  return `<div class="face"><div class="face-ports">${ports.map((p) => {
    const vl = ifs.filter((i) => i.interface === p.name && i.type === 'vlan').length;
    const on = p.status === 'up' && (p.cidr || vl);
    return `<div class="port ${on ? 'on' : ''}" title="${p.name} ${p.cidr ? cidr(p.ip) : ''}"><i></i><span>${p.name.replace('port', '')}</span></div>`;
  }).join('')}</div><div class="face-leg"><span><i class="on"></i> up</span><span><i></i> down</span></div></div>`;
}

function dashNetwork(page) {
  const w = app.world;
  const servers = R('system dhcp server');
  const leases = servers.flatMap((s) => w.dhcpLeases(app.fw, s.interface).map((l) => ({ ...l, iface: s.interface, sid: s.key })));
  const routes = w.routes(app.fw).filter((r) => r.active !== false);
  listPage(page, {
    title: 'Network',
    body: `<div class="wdg full"><h4>DHCP</h4><table class="tbl"><thead><tr><th>Interface</th><th>IP Address</th><th>MAC Address</th><th>Hostname</th><th>Vendor</th><th>Status</th><th></th></tr></thead><tbody>
      ${leases.map((l) => `<tr><td>${chip(l.iface, 'if')}</td><td>${l.ip}</td><td><code>${l.mac}</code></td><td>${esc(l.host)}</td><td>${macVendor(l.mac)}</td><td>${l.reserved ? '<span class="st ok">Reserved</span>' : '<span class="st">Leased</span>'}</td><td>${l.reserved ? '' : `<button class="tb sm" data-tb="reserve" data-l="${l.sid}|${l.ip}|${l.mac}|${l.host}">Create DHCP Reservation</button>`}</td></tr>`).join('') || '<tr><td colspan="7" class="mut">No DHCP clients</td></tr>'}
      </tbody></table></div>
      <div class="wdg full"><h4>Routing</h4><table class="tbl"><thead><tr><th>Network</th><th>Gateway IP</th><th>Interfaces</th><th>Distance</th><th>Type</th></tr></thead><tbody>
      ${routes.sort((a, b) => b.dst.prefix - a.dst.prefix).map((r) => `<tr><td>${r.dstText}</td><td>${r.gateway ?? '0.0.0.0'}</td><td>${chip(r.device, 'if')}</td><td>${r.distance}</td><td>${r.kind === 'C' ? 'Connected' : 'Static'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="wdg full"><h4>IPsec</h4><table class="tbl"><thead><tr><th>Name</th><th>Remote Gateway</th><th>Phase 1</th><th>Phase 2 Selectors</th></tr></thead><tbody>
      ${w.tunnels().filter((t) => t.fw === app.fw).map((t) => `<tr><td>${t.up ? '<b class="up">▲</b>' : '<b class="dn">▼</b>'} ${esc(t.name)}</td><td>${esc(w.phase1(app.fw, t.name)['remote-gw'])}</td><td>${t.phase1Up ? '<span class="st ok">Up</span>' : `<span class="st bad">Down</span> <span class="mut">${esc(t.error ?? '')}</span>`}</td><td>${(t.phase2 ?? []).map((p) => `${p.up ? '▲' : '▼'} ${esc(p.name)}`).join('<br>') || '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">No tunnels</td></tr>'}
      </tbody></table></div>`,
  });
  onToolbar(page, {
    reserve: (b) => {
      const [id, ip, mac, host] = b.dataset.l.split('|');
      const s = cfg()['system dhcp server'].items[id];
      const nid = Math.max(0, ...s.c['reserved-address'].order.map(Number)) + 1;
      const script = `config system dhcp server\n    edit ${id}\n        config reserved-address\n            edit ${nid}\n                set ip ${ip}\n                set mac ${mac}\n                set description ${q(host)}\n            next\n        end\n    next\nend`;
      commit(page, script, () => {});
    },
  });
}

// =================================================================== NETWORK › INTERFACES
function netInterfaces(page) {
  if (ui.edit) return editInterface(page, ui.edit);
  const w = app.world;
  const ifs = w.interfaces(app.fw);
  const dhcpCount = (n) => (w.dhcpServerFor(app.fw, n) ? w.dhcpLeases(app.fw, n).length : null);
  const refs = (n) => usages(cfg(), 'system interface', n).length;
  const line = (i, indent = 0) => `<tr data-row="${esc(i.name)}" class="${ui.sel === i.name ? 'sel' : ''}"><td style="padding-left:${12 + indent * 22}px">${indent ? '└ ' : ''}${i.type === 'tunnel' ? '⛓' : i.type === 'vlan' ? '⑂' : '🔌'} <b>${esc(i.name)}</b>${i.alias ? ` <span class="mut">(${esc(i.alias)})</span>` : ''}</td>
    <td>${{ physical: 'Physical Interface', vlan: 'VLAN', tunnel: 'Tunnel Interface', loopback: 'Loopback' }[i.type]}</td>
    <td>${i.cidr ? netmask(i.ip) : '0.0.0.0/0.0.0.0'}</td><td>${(i.allowaccess ?? []).map((a) => a.toUpperCase()).join(' ') || ''}</td>
    <td>${dhcpCount(i.name) ?? ''}</td><td>${i.role === 'undefined' ? '' : i.role.toUpperCase()}</td><td>${refs(i.name)}</td><td>${i.status === 'up' ? (i.type === 'tunnel' ? (w.tunnelState(app.fw, i.name).up ? '<b class="up">▲</b>' : '<b class="dn">▼</b>') : '<b class="up">●</b>') : '<b class="dn">●</b>'}</td></tr>`;
  const phys = ifs.filter((i) => i.type === 'physical');
  const tunnels = ifs.filter((i) => i.type === 'tunnel');
  listPage(page, {
    title: 'Interfaces',
    toolbar: `<div class="dd">${tbBtn('new', '+ Create New ▾')}</div>${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}<input class="f-in search" placeholder="🔍 Search" disabled/>`,
    body: `<div class="wdg wide" style="margin-bottom:12px">${faceplate(ifs)}</div>
    <table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>IP/Netmask</th><th>Administrative Access</th><th>DHCP Clients</th><th>Role</th><th>Ref.</th><th>Status</th></tr></thead><tbody>
    <tr class="grp"><td colspan="8">▾ Physical Interface ${phys.length}</td></tr>
    ${phys.map((p) => line(p) + ifs.filter((v) => v.type === 'vlan' && v.interface === p.name).map((v) => line(v, 1)).join('')).join('')}
    ${tunnels.length ? `<tr class="grp"><td colspan="8">▾ Tunnel Interface ${tunnels.length}</td></tr>${tunnels.map((t) => line(t)).join('')}` : ''}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, {
    new: () => { ui.edit = '__new__'; renderScreen(page); },
    edit: () => { ui.edit = ui.sel; renderScreen(page); },
    delete: () => {
      const i = ifs.find((x) => x.name === ui.sel);
      if (i?.type !== 'vlan') { toast('⛔ Só VLANs podem ser apagadas aqui (portas físicas não; túneis se apagam em VPN › IPsec Tunnels).', 'err'); return; }
      const srv = app.world.dhcpServerFor(app.fw, i.name);
      if (srv && usages(cfg(), 'system interface', i.name).length === 1) {
        if (!confirm(`Delete ${i.name}? O servidor DHCP dela também será apagado.`)) return;
        const r = app.runScript(app.fw, `config system dhcp server\n    delete ${srv.key}\nend\nconfig system interface\n    delete ${q(i.name)}\nend`);
        if (!r.ok) toast(`⛔ ${esc(r.out)}`, 'err');
        ui.sel = null; renderScreen(page); return;
      }
      deleteEntry(page, 'system interface', ui.sel);
    },
  });
}

function editInterface(page, key) {
  const isNew = key === '__new__';
  const node = SCHEMA['system interface'];
  const e = isNew ? null : cfg()['system interface'].items[key];
  const V = (f) => (e ? val(node, e, f) : undefined);
  const srv = isNew ? null : app.world.dhcpServerFor(app.fw, key) ?? R('system dhcp server').find((s) => s.interface === key);
  const st = ui.data ??= {
    name: isNew ? '' : key, alias: V('alias') ?? '', type: isNew ? 'vlan' : V('type'), interface: V('interface') ?? 'port2', vlanid: V('vlanid') ?? '',
    role: V('role') ?? 'lan', ip: isNew || isDefault(V('ip')) ? '' : cidr(V('ip')), access: V('allowaccess') ?? (isNew ? ['ping'] : []), status: (V('status') ?? 'up') === 'up',
    dhcp: !!srv && srv.status === 'enable',
    ranges: srv ? entriesOf(srv._e.c['ip-range']).map(([, r]) => ({ start: r.f['start-ip'], end: r.f['end-ip'] })) : [],
    netmask: srv?.netmask ?? '', gwMode: !srv || !srv['default-gateway'] || srv['default-gateway'] === (V('ip') ?? '').split(' ')[0] ? 'same' : 'specify', gw: srv?.['default-gateway'] ?? '',
    dnsMode: !srv || srv['dns-server1'] === '8.8.8.8' ? 'system' : 'specify', dns: srv?.['dns-server1'] ?? '',
    lease: String(srv?.['lease-time'] ?? 604800),
    resv: srv ? entriesOf(srv._e.c['reserved-address']).map(([, r]) => ({ mac: r.f.mac ?? '', ip: r.f.ip ?? '', desc: r.f.description ?? '' })) : [],
  };
  const physical = st.type === 'physical';
  const draw = () => {
    editPage(page, isNew ? 'New Interface' : 'Edit Interface', `
      ${row('Name', isNew ? text('name', st.name, 'ex.: financeiro', 'maxlength="15"') : `<b>${esc(st.name)}</b>`)}
      ${row('Alias', text('alias', st.alias))}
      ${row('Type', isNew ? select('type', st.type, [['vlan', 'VLAN'], ['loopback', 'Loopback Interface']]) : esc({ physical: 'Physical Interface', vlan: 'VLAN', loopback: 'Loopback Interface' }[st.type]))}
      ${st.type === 'vlan' ? row('Interface', select('interface', st.interface, app.world.interfaces(app.fw).filter((i) => i.type === 'physical').map((i) => i.name))) + row('VLAN ID', num('vlanid', st.vlanid, 'min="1" max="4094"'), 'Número da VLAN combinado com o switch') : ''}
      ${row('Role', select('role', st.role, [['lan', 'LAN'], ['wan', 'WAN'], ['dmz', 'DMZ'], ['undefined', 'Undefined']]))}
      ${sec('Address', row('Addressing mode', radios('_mode', 'manual', [['manual', 'Manual'], ['dhcp', 'DHCP']])) + row('IP/Netmask', text('ip', st.ip, '10.10.30.1/24'), 'O IP do firewall nesta rede (o gateway dos PCs)'))}
      ${sec('Administrative Access', row('IPv4', checks('access', st.access, [['https', 'HTTPS'], ['http', 'HTTP'], ['ping', 'PING'], ['ssh', 'SSH'], ['snmp', 'SNMP'], ['telnet', 'TELNET']]), 'O que pode acessar o PRÓPRIO firewall por esta interface'))}
      ${!physical || st.role !== 'wan' ? sec(`${toggle('dhcp', st.dhcp)} DHCP Server`, st.dhcp ? `
        ${row('Address range', `<div class="rows">${st.ranges.map((r, i) => `<div class="rw">${text(`ranges.${i}.start`, r.start, 'início')} – ${text(`ranges.${i}.end`, r.end, 'fim')} <button class="tb sm" data-rm="ranges|${i}">✕</button></div>`).join('')}<button class="tb sm" data-add="ranges">+ Create New</button></div>`)}
        ${row('Netmask', text('netmask', st.netmask, '255.255.255.0'))}
        ${row('Default gateway', radios('gwMode', st.gwMode, [['same', 'Same as Interface IP'], ['specify', 'Specify']]) + (st.gwMode === 'specify' ? text('gw', st.gw) : ''))}
        ${row('DNS server', radios('dnsMode', st.dnsMode, [['system', 'Same as System DNS'], ['specify', 'Specify']]) + (st.dnsMode === 'specify' ? text('dns', st.dns) : ''))}
        ${row('Lease time', num('lease', st.lease) + ' <span class="mut">second(s)</span>')}
        <details class="adv" ${st.resv.length ? 'open' : ''}><summary>Advanced</summary>
          ${row('IP address assignment rules', `<table class="tbl mini"><thead><tr><th>Type</th><th>Match criteria (MAC)</th><th>Action</th><th>IP</th><th>Description</th><th></th></tr></thead><tbody>${st.resv.map((r, i) => `<tr><td>MAC address</td><td>${text(`resv.${i}.mac`, r.mac, 'aa:bb:cc:dd:ee:ff')}</td><td>Reserve IP</td><td>${text(`resv.${i}.ip`, r.ip, '10.10.30.10')}</td><td>${text(`resv.${i}.desc`, r.desc)}</td><td><button class="tb sm" data-rm="resv|${i}">✕</button></td></tr>`).join('')}</tbody></table><button class="tb sm" data-add="resv">+ Create New</button>`, 'Reserva: este MAC sempre recebe este IP')}
        </details>` : '') : ''}
      ${row('Status', radios('_status', st.status ? 'up' : 'down', [['up', '● Enabled', 'g'], ['down', '● Disabled', 'r']]))}`);
  };
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => { if (k === '_status') st.status = st._status === 'up'; return ['type', 'dhcp', 'gwMode', 'dnsMode', 'role'].includes(k); } });
  page.addEventListener('click', (ev) => {
    const add = ev.target.closest('[data-add]');
    if (add) { st[add.dataset.add].push(add.dataset.add === 'ranges' ? { start: '', end: '' } : { mac: '', ip: '', desc: '' }); draw(); }
    const rm = ev.target.closest('[data-rm]');
    if (rm) { const [k, i] = rm.dataset.rm.split('|'); st[k].splice(Number(i), 1); draw(); }
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (ev.target.closest('[data-ok]')) save();
  });
  const save = () => {
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Name is required', hint: 'Dê um nome para a interface (ex.: financeiro).' }); return; }
    const orig = {};
    if (e) {
      orig.alias = V('alias') ? q(V('alias')) : null; orig.ip = isDefault(V('ip')) ? null : cidr(V('ip')); orig.allowaccess = (V('allowaccess') ?? []).join(' ') || null;
      orig.role = V('role'); orig.status = V('status'); orig.interface = V('interface') ? q(V('interface')) : null; orig.vlanid = V('vlanid') != null ? String(V('vlanid')) : null; orig.type = V('type');
    }
    const want = { alias: st.alias ? q(st.alias) : null, ip: st.ip || null, allowaccess: st.access.join(' ') || null, role: st.role, status: st.status ? 'up' : 'down' };
    if (isNew) Object.assign(want, { type: st.type, ...(st.type === 'vlan' ? { interface: q(st.interface), vlanid: String(st.vlanid) } : {}) });
    else if (st.type === 'vlan') Object.assign(want, { interface: q(st.interface), vlanid: String(st.vlanid) });
    const order = ['type', 'interface', 'vlanid', 'ip', 'allowaccess', 'role', 'alias', 'status'];
    const sorted = Object.fromEntries(order.filter((k) => k in want).map((k) => [k, want[k]]));
    let script = '';
    const lines = diffSets(orig, sorted);
    if (lines.length || isNew) script += block('system interface', name, lines) + '\n';
    // DHCP
    const ifaceIp = st.ip ? st.ip.split('/')[0] : '';
    if (st.dhcp) {
      const id = srv?.key ?? nextId('system dhcp server');
      const L = [`        set status enable`, `        set interface ${q(name)}`, `        set netmask ${st.netmask || (st.ip ? intToIp(parseCidrSafe(st.ip)?.mask ?? 0) : '255.255.255.0')}`,
        `        set default-gateway ${st.gwMode === 'same' ? ifaceIp : st.gw}`, `        set dns-server1 ${st.dnsMode === 'system' ? '8.8.8.8' : st.dns}`, `        set lease-time ${st.lease || 604800}`];
      const oldR = srv ? srv._e.c['ip-range'].order : [], oldV = srv ? srv._e.c['reserved-address'].order : [];
      L.push('        config ip-range', ...oldR.map((i) => `            delete ${i}`), ...st.ranges.filter((r) => r.start && r.end).flatMap((r, i) => [`            edit ${i + 1}`, `                set start-ip ${r.start}`, `                set end-ip ${r.end}`, '            next']), '        end');
      L.push('        config reserved-address', ...oldV.map((i) => `            delete ${i}`), ...st.resv.filter((r) => r.mac && r.ip).flatMap((r, i) => [`            edit ${i + 1}`, `                set ip ${r.ip}`, `                set mac ${r.mac}`, ...(r.desc ? [`                set description ${q(r.desc)}`] : []), '            next']), '        end');
      if (!srv || JSON.stringify(dhcpSnapshot(srv)) !== JSON.stringify(dhcpWanted(st, name, ifaceIp))) script += block('system dhcp server', id, L, 'int') + '\n';
    } else if (srv) script += `config system dhcp server\n    delete ${srv.key}\nend\n`;
    if (commit(page, script.trim(), () => { ui.edit = null; ui.data = null; })) ui.sel = name;
  };
}
const parseCidrSafe = (s) => { try { return parseCidr(s); } catch { return null; } };
function dhcpSnapshot(s) { return { st: s.status, nm: s.netmask, gw: s['default-gateway'], dns: s['dns-server1'], lt: String(s['lease-time']), r: entriesOf(s._e.c['ip-range']).map(([, e]) => [e.f['start-ip'], e.f['end-ip']]), v: entriesOf(s._e.c['reserved-address']).map(([, e]) => [e.f.ip, e.f.mac, e.f.description ?? '']) }; }
function dhcpWanted(st, name, ip) { return { st: 'enable', nm: st.netmask || intToIp(parseCidrSafe(st.ip)?.mask ?? 0), gw: st.gwMode === 'same' ? ip : st.gw, dns: st.dnsMode === 'system' ? '8.8.8.8' : st.dns, lt: String(st.lease || 604800), r: st.ranges.filter((r) => r.start && r.end).map((r) => [r.start, r.end]), v: st.resv.filter((r) => r.mac && r.ip).map((r) => [r.ip, r.mac.toLowerCase(), r.desc]) }; }

// =================================================================== NETWORK › STATIC ROUTES
function netRoutes(page) {
  if (ui.edit) return editRoute(page, ui.edit);
  const list = R('router static');
  listPage(page, {
    title: 'Static Routes',
    toolbar: `${tbBtn('new', '+ Create New')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Destination</th><th>Gateway IP</th><th>Interface</th><th>Status</th><th>Comments</th></tr></thead><tbody>
      ${list.map((r) => `<tr data-row="${r.key}" class="${ui.sel === r.key ? 'sel' : ''}"><td>${cidr(r.dst) === '0.0.0.0/0' ? '0.0.0.0/0' : netmask(r.dst)}</td><td>${r.gateway}</td><td>${chip(r.device, 'if')}</td><td>${r.status === 'enable' ? '<span class="st ok">● Enabled</span>' : '<span class="st bad">● Disabled</span>'}</td><td class="mut">${esc(r.comment ?? '')}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">No results</td></tr>'}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, { new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); }, delete: () => deleteEntry(page, 'router static', ui.sel, `route ${ui.sel}`) });
}
function editRoute(page, key) {
  const isNew = key === '__new__';
  const r = isNew ? null : R('router static').find((x) => x.key === key);
  const st = ui.data ??= { dst: r ? cidr(r.dst) : '', gw: r?.gateway && r.gateway !== '0.0.0.0' ? r.gateway : '', dev: r?.device ?? 'port1', dist: String(r?.distance ?? 10), comment: r?.comment ?? '', status: (r?.status ?? 'enable') === 'enable' };
  const draw = () => editPage(page, isNew ? 'New Static Route' : 'Edit Static Route', `
    ${row('Destination', radios('_t', 'subnet', [['subnet', 'Subnet'], ['isdb', 'Internet Service']]) + text('dst', st.dst, '192.168.20.0/24 (0.0.0.0/0 = rota padrão)'))}
    ${row('Gateway Address', text('gw', st.gw, 'deixe vazio para túnel VPN'))}
    ${row('Interface', select('dev', st.dev, app.world.interfaces(app.fw).map((i) => i.name)))}
    ${row('Administrative Distance', num('dist', st.dist), 'Desempate entre rotas iguais: menor vence')}
    ${row('Comments', text('comment', st.comment))}
    ${row('Status', radios('_s', st.status ? 'on' : 'off', [['on', '● Enabled', 'g'], ['off', '● Disabled', 'r']]))}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => { if (k === '_s') st.status = st._s === 'on'; return false; } });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const id = isNew ? nextId('router static') : key;
    const orig = r ? { dst: cidr(r.dst), gateway: r.gateway === '0.0.0.0' ? null : r.gateway, device: q(r.device), distance: String(r.distance), comment: r.comment ? q(r.comment) : null, status: r.status } : {};
    const want = { dst: st.dst || '0.0.0.0/0', gateway: st.gw || null, device: q(st.dev), distance: st.dist, comment: st.comment ? q(st.comment) : null, status: st.status ? 'enable' : 'disable' };
    if (isNew && want.dst === '0.0.0.0/0') delete want.dst;
    const lines = diffSets(orig, want);
    commit(page, lines.length || isNew ? block('router static', id, lines, 'int') : '', () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== POLICY & OBJECTS › FIREWALL POLICY
function polPolicy(page) {
  if (ui.edit) return editPolicy(page, ui.edit);
  const pols = R('firewall policy');
  const hits = {}; const bytes = {};
  for (const l of app.world.logs) if (l.fw === app.fw) { hits[l.policyid] = (hits[l.policyid] ?? 0) + 1; bytes[l.policyid] = (bytes[l.policyid] ?? 0) + 1534; }
  const prof = (p) => (p['utm-status'] === 'enable' ? [p['webfilter-profile'] && chip(`WEB ${p['webfilter-profile']}`, 'pf'), p['application-list'] && chip(`APP ${p['application-list']}`, 'pf')].filter(Boolean).join('') : '') || chip('no-inspection', 'mut2');
  const hl = ui.lookup;
  listPage(page, {
    title: 'Firewall Policy',
    toolbar: `${tbBtn('new', '+ Create New')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}${tbBtn('lookup', '🔍 Policy Lookup')}<input class="f-in search" placeholder="🔍 Search" disabled/><div class="seg sm" style="margin-left:auto"><button>Interface Pair View</button><button class="on">By Sequence</button></div>`,
    body: `${hl ? `<div class="banner ${hl.id === 0 ? 'bad' : 'ok'}">🔍 Policy Lookup: ${hl.text} <button class="tb sm" data-tb="clearlookup">✕</button></div>` : ''}
    <table class="tbl pol"><thead><tr><th>ID</th><th>Name</th><th>From</th><th>To</th><th>Source</th><th>Destination</th><th>Schedule</th><th>Service</th><th>Action</th><th>NAT</th><th>Security Profiles</th><th>Log</th><th>Bytes</th></tr></thead><tbody>
    ${pols.map((p) => `<tr data-row="${p.key}" draggable="true" class="${ui.sel === p.key ? 'sel' : ''} ${p.status === 'disable' ? 'off' : ''} ${hl?.id === Number(p.key) ? 'hit' : ''}">
      <td>${p.key}</td><td>${esc(p.name ?? '')}</td><td>${chips(p.srcintf, 'if')}</td><td>${chips(p.dstintf, 'if')}</td><td>${chips(p.srcaddr, 'ad')}</td><td>${chips(p.dstaddr, 'ad')}</td>
      <td>${chip('always', 'sc')}</td><td>${chips(p.service, 'sv')}</td><td>${p.action === 'accept' ? '<span class="ac">✔ ACCEPT</span>' : '<span class="dn2">⊘ DENY</span>'}</td>
      <td>${p.nat === 'enable' ? '<span class="ac">✔ Enabled</span>' : '<span class="mut">✖ Disabled</span>'}</td><td>${prof(p)}</td><td>${{ all: 'All', utm: 'UTM', disable: 'Disabled' }[p.logtraffic]}</td><td>${bytes[p.key] ? `${(bytes[p.key] / 1024).toFixed(1)} kB` : '0 B'}</td></tr>`).join('')}
    <tr class="off implicit ${hl?.id === 0 ? 'hit' : ''}"><td>0</td><td>Implicit Deny</td><td>${chip('any', 'if')}</td><td>${chip('any', 'if')}</td><td>${chip('all', 'ad')}</td><td>${chip('all', 'ad')}</td><td>${chip('always', 'sc')}</td><td>${chip('ALL', 'sv')}</td><td><span class="dn2">⊘ DENY</span></td><td></td><td></td><td>Disabled</td><td>${bytes[0] ? `${(bytes[0] / 1024).toFixed(1)} kB` : '0 B'}</td></tr>
    </tbody></table><p class="mut small">Dica: arraste uma linha para mudar a ordem (como no equipamento). Duplo clique edita. Botão direito do mouse não é simulado.</p>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  let drag = null;
  page.addEventListener('dragstart', (e) => { const tr = e.target.closest('tr[data-row]'); if (tr) { drag = tr.dataset.row; e.dataTransfer.effectAllowed = 'move'; } });
  page.addEventListener('dragover', (e) => { if (drag && e.target.closest('tr[data-row]')) { e.preventDefault(); $$('tr.drop', page).forEach((x) => x.classList.remove('drop')); e.target.closest('tr[data-row]').classList.add('drop'); } });
  page.addEventListener('drop', (e) => {
    const tr = e.target.closest('tr[data-row]');
    if (!drag || !tr || tr.dataset.row === drag) return;
    e.preventDefault();
    const order = pols.map((p) => p.key);
    const where = order.indexOf(tr.dataset.row) < order.indexOf(drag) ? 'before' : 'after';
    commit(page, `config firewall policy\n    move ${drag} ${where} ${tr.dataset.row}\nend`, () => { ui.sel = drag; });
    drag = null;
  });
  onToolbar(page, {
    new: () => { ui.edit = '__new__'; renderScreen(page); },
    edit: () => { ui.edit = ui.sel; renderScreen(page); },
    delete: () => deleteEntry(page, 'firewall policy', ui.sel, `policy ${ui.sel}`),
    lookup: () => policyLookup(page),
    clearlookup: () => { ui.lookup = null; renderScreen(page); },
  });
}

function policyLookup(page) {
  const ifs = app.world.interfaces(app.fw).map((i) => i.name);
  const st = { inIf: 'port2', proto: 'tcp', src: '192.168.10.100', dst: 'google.com', port: '443' };
  const box = document.createElement('div');
  box.className = 'picker';
  const draw = () => {
    box.innerHTML = `<div class="pk-head"><b>Policy Lookup</b><button class="pk-x" data-x>✕</button></div><div class="pk-body">
      ${row('Incoming Interface', select('inIf', st.inIf, ifs))}${row('Protocol', select('proto', st.proto, [['tcp', 'TCP'], ['udp', 'UDP'], ['icmp', 'ICMP']]))}
      ${row('Source', text('src', st.src))}${row('Destination', text('dst', st.dst, 'IP ou domínio'))}${st.proto !== 'icmp' ? row('Destination Port', num('port', st.port)) : ''}
      <p class="mut small">O equipamento procura qual política casaria com esse tráfego, sem mandar pacote nenhum.</p></div>
      <div class="pk-foot"><button class="fbtn primary" data-search>Search</button></div>`;
  };
  draw();
  bindForm(box, st, { redraw: draw, onChange: (k) => k === 'proto' });
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) box.remove();
    if (!e.target.closest('[data-search]')) return;
    app.recordCmd(app.fw, 'gui:policy-lookup');
    const w = app.world;
    const domain = !isIp(st.dst) && SITES[st.dst] ? st.dst : null;
    const dst = domain ? SITES[domain].ip : st.dst;
    if (!isIp(st.src) || !isIp(dst)) { toast('⛔ Informe IPs válidos (ou um domínio do laboratório no destino).', 'err'); return; }
    const route = w.lookup(app.fw, dst);
    if (!route) { ui.lookup = { id: 0, text: `sem rota para ${dst}` }; box.remove(); renderScreen(page); return; }
    const pkt = { src: st.src, dst, proto: st.proto, port: Number(st.port) || 0, domain, mac: app.world.hosts.find((h) => app.world.hostNet(h).ip === st.src)?.mac };
    const { policy } = w.findPolicy(app.fw, pkt, st.inIf, route.device);
    ui.lookup = policy ? { id: Number(policy.key), text: `casou com a política <b>${policy.key}</b> ${esc(policy.name ?? '')} (${st.inIf} → ${route.device}, ação ${policy.action.toUpperCase()})` } : { id: 0, text: `nenhuma política casou (${st.inIf} → ${route.device}): <b>Implicit Deny</b>` };
    box.remove();
    renderScreen(page);
  });
  document.body.appendChild(box);
}

function editPolicy(page, key) {
  const isNew = key === '__new__';
  const p = isNew ? null : R('firewall policy').find((x) => x.key === key);
  const st = ui.data ??= {
    name: p?.name ?? '', srcintf: p?.srcintf ?? [], dstintf: p?.dstintf ?? [], srcaddr: p?.srcaddr ?? [], dstaddr: p?.dstaddr ?? [], service: p?.service ?? [],
    action: p?.action ?? 'accept', nat: (p?.nat ?? 'disable') === 'enable', wfOn: !!(p && p['utm-status'] === 'enable' && p['webfilter-profile']), wf: p?.['webfilter-profile'] ?? (R('webfilter profile')[0]?.key ?? ''),
    appOn: !!(p && p['utm-status'] === 'enable' && p['application-list']), appl: p?.['application-list'] ?? (R('application list')[0]?.key ?? ''),
    logOn: (p?.logtraffic ?? 'utm') !== 'disable', logMode: p?.logtraffic === 'all' ? 'all' : 'utm', comments: p?.comments ?? '', enabled: (p?.status ?? 'enable') === 'enable',
  };
  const wfs = R('webfilter profile').map((x) => x.key), apps = R('application list').map((x) => x.key);
  const draw = () => editPage(page, isNew ? 'New Policy' : `Edit Policy <span class="mut">(ID ${key})</span>`, `
    ${row('Name', text('name', st.name, 'ex.: lan-internet'))}
    ${row('Incoming Interface', members('srcintf', st.srcintf, 'intf'), 'Por onde o tráfego ENTRA no firewall')}
    ${row('Outgoing Interface', members('dstintf', st.dstintf, 'intf'), 'Por onde o tráfego SAI')}
    ${row('Source', members('srcaddr', st.srcaddr, 'addr'), 'Quem inicia a conexão')}
    ${row('Destination', members('dstaddr', st.dstaddr, 'addr'), 'Para onde vai')}
    ${row('Schedule', select('_sch', 'always', ['always']))}
    ${row('Service', members('service', st.service, 'svc'), 'Protocolo/porta')}
    ${row('Action', radios('action', st.action, [['accept', '✔ ACCEPT', 'g'], ['deny', '⊘ DENY', 'r']]))}
    ${st.action === 'accept' ? `${row('Inspection Mode', radios('_insp', 'flow', [['flow', 'Flow-based'], ['proxy', 'Proxy-based']]))}
    ${sec('Firewall / Network Options', row('NAT', toggle('nat', st.nat), 'Troca o IP privado pelo IP da interface de saída') + (st.nat ? row('IP Pool Configuration', radios('_pool', 'out', [['out', 'Use Outgoing Interface Address'], ['pool', 'Use Dynamic IP Pool']])) : ''))}
    ${sec('Security Profiles', row('AntiVirus', toggle('_av', false) + ' <span class="mut small">não simulado</span>') + row('Web Filter', toggle('wfOn', st.wfOn) + (st.wfOn ? select('wf', st.wf, wfs.length ? wfs : ['(crie em Security Profiles › Web Filter)']) : '')) + row('DNS Filter', toggle('_dns', false) + ' <span class="mut small">não simulado</span>') + row('Application Control', toggle('appOn', st.appOn) + (st.appOn ? select('appl', st.appl, apps.length ? apps : ['(crie em Security Profiles › Application Control)']) : '')) + row('IPS', toggle('_ips', false) + ' <span class="mut small">não simulado</span>') + row('SSL Inspection', select('_ssl', 'certificate-inspection', ['certificate-inspection', 'deep-inspection'])))}` : ''}
    ${sec('Logging Options', row(st.action === 'accept' ? 'Log Allowed Traffic' : 'Log Violation Traffic', toggle('logOn', st.logOn) + (st.logOn && st.action === 'accept' ? radios('logMode', st.logMode, [['utm', 'Security Events'], ['all', 'All Sessions']]) : '')))}
    ${row('Comments', `<textarea class="f-in" data-k="comments" rows="2" maxlength="1023">${esc(st.comments)}</textarea>`)}
    ${row('Enable this policy', toggle('enabled', st.enabled))}`);
  draw();
  bindForm(page, st, { redraw: draw, sources: SRC, onChange: (k) => ['action', 'nat', 'wfOn', 'appOn', 'logOn'].includes(k) });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const id = isNew ? nextId('firewall policy') : key;
    const utm = st.action === 'accept' && ((st.wfOn && wfs.includes(st.wf)) || (st.appOn && apps.includes(st.appl)));
    const want = {
      name: st.name ? q(st.name) : null, srcintf: st.srcintf.length ? qs(st.srcintf) : null, dstintf: st.dstintf.length ? qs(st.dstintf) : null,
      srcaddr: st.srcaddr.length ? qs(st.srcaddr) : null, dstaddr: st.dstaddr.length ? qs(st.dstaddr) : null, action: st.action, schedule: q('always'),
      service: st.service.length ? qs(st.service) : null, 'utm-status': utm ? 'enable' : 'disable',
      'webfilter-profile': utm && st.wfOn && wfs.includes(st.wf) ? q(st.wf) : null, 'application-list': utm && st.appOn && apps.includes(st.appl) ? q(st.appl) : null,
      nat: st.action === 'accept' && st.nat ? 'enable' : 'disable', logtraffic: !st.logOn ? 'disable' : st.action === 'accept' ? st.logMode : 'all', comments: st.comments ? q(st.comments) : null, status: st.enabled ? 'enable' : 'disable',
    };
    const orig = p ? {
      name: p.name ? q(p.name) : null, srcintf: p.srcintf?.length ? qs(p.srcintf) : null, dstintf: p.dstintf?.length ? qs(p.dstintf) : null, srcaddr: p.srcaddr?.length ? qs(p.srcaddr) : null,
      dstaddr: p.dstaddr?.length ? qs(p.dstaddr) : null, action: p.action, schedule: q('always'), service: p.service?.length ? qs(p.service) : null, 'utm-status': p['utm-status'],
      'webfilter-profile': p['webfilter-profile'] ? q(p['webfilter-profile']) : null, 'application-list': p['application-list'] ? q(p['application-list']) : null,
      nat: p.nat, logtraffic: p.logtraffic, comments: p.comments ? q(p.comments) : null, status: p.status,
    } : { schedule: q('always'), 'utm-status': 'disable', nat: 'disable', logtraffic: 'utm', status: 'enable', action: 'deny' };
    // perfis precisam ser removidos ANTES de desligar o utm-status, e ligados DEPOIS
    const lines = diffSets(orig, want);
    commit(page, lines.length || isNew ? block('firewall policy', id, lines, 'int') : '', () => { ui.edit = null; ui.data = null; ui.sel = id; });
  });
}

// =================================================================== POLICY & OBJECTS › ADDRESSES
const ATYPE = [['ipmask', 'Subnet'], ['iprange', 'IP Range'], ['fqdn', 'FQDN'], ['mac', 'Device (MAC Address)']];
function polAddress(page) {
  if (ui.edit) return ui.edit.startsWith('g:') ? editAddrGrp(page, ui.edit.slice(2)) : editAddress(page, ui.edit);
  const addrs = R('firewall address'), grps = R('firewall addrgrp');
  const tab = ui.tab ?? 'addr';
  const det = (a) => ({ ipmask: netmask(a.subnet), iprange: `${a['start-ip']}-${a['end-ip']}`, fqdn: a.fqdn ?? '', mac: (a.macaddr ?? []).join(', ') }[a.type]);
  listPage(page, {
    title: 'Addresses',
    tabs: `<div class="tabs"><button class="${tab === 'addr' ? 'on' : ''}" data-tb="tab-addr">Address</button><button class="${tab === 'grp' ? 'on' : ''}" data-tb="tab-grp">Address Group</button></div>`,
    toolbar: `${tbBtn('new', tab === 'addr' ? '+ Create New › Address' : '+ Create New › Address Group')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: tab === 'addr'
      ? `<table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Details</th><th>Interface</th><th>Comments</th><th>Ref.</th></tr></thead><tbody>
        ${addrs.map((a) => `<tr data-row="${esc(a.key)}" class="${ui.sel === a.key ? 'sel' : ''}"><td>📍 ${esc(a.key)}</td><td>${a.key === 'all' ? 'Subnet' : ATYPE.find((t) => t[0] === a.type)[1]}</td><td>${a.key === 'all' ? '0.0.0.0/0.0.0.0' : esc(det(a))}</td><td>${chip('any', 'if')}</td><td class="mut">${esc(a.comment ?? '')}</td><td>${usages(cfg(), 'firewall address', a.key).length}</td></tr>`).join('')}</tbody></table>`
      : `<table class="tbl"><thead><tr><th>Name</th><th>Members</th><th>Comments</th><th>Ref.</th></tr></thead><tbody>
        ${grps.map((g) => `<tr data-row="g:${esc(g.key)}" class="${ui.sel === `g:${g.key}` ? 'sel' : ''}"><td>🗂 ${esc(g.key)}</td><td>${chips(g.member, 'ad')}</td><td class="mut">${esc(g.comment ?? '')}</td><td>${usages(cfg(), 'firewall addrgrp', g.key).length}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">No results</td></tr>'}</tbody></table>`,
  });
  selectable(page, (k) => { if (k === 'all') return; ui.edit = k; renderScreen(page); });
  onToolbar(page, {
    'tab-addr': () => { ui.tab = 'addr'; ui.sel = null; renderScreen(page); }, 'tab-grp': () => { ui.tab = 'grp'; ui.sel = null; renderScreen(page); },
    new: () => { ui.edit = tab === 'addr' ? '__new__' : 'g:__new__'; renderScreen(page); },
    edit: () => { if (ui.sel === 'all') { toast('"all" é embutido e não pode ser editado.', 'err'); return; } ui.edit = ui.sel; renderScreen(page); },
    delete: () => (ui.sel?.startsWith('g:') ? deleteEntry(page, 'firewall addrgrp', ui.sel.slice(2)) : deleteEntry(page, 'firewall address', ui.sel)),
  });
}
function editAddress(page, key) {
  const isNew = key === '__new__';
  const a = isNew ? null : R('firewall address').find((x) => x.key === key);
  const st = ui.data ??= { name: isNew ? '' : key, type: a?.type ?? 'ipmask', subnet: a && !isDefault(a.subnet) ? cidr(a.subnet) : '', start: a?.['start-ip'] !== '0.0.0.0' ? a?.['start-ip'] ?? '' : '', end: a?.['end-ip'] !== '0.0.0.0' ? a?.['end-ip'] ?? '' : '', fqdn: a?.fqdn ?? '', mac: (a?.macaddr ?? []).join(' '), comment: a?.comment ?? '' };
  const draw = () => editPage(page, isNew ? 'New Address' : 'Edit Address', `
    ${row('Name', isNew ? text('name', st.name, 'ex.: rede-financeiro') : `<b>${esc(key)}</b>`)}
    ${row('Color', '<span class="color-dot"></span> <a class="mut small">Change</a>')}
    ${row('Type', select('type', st.type, ATYPE))}
    ${st.type === 'ipmask' ? row('IP/Netmask', text('subnet', st.subnet, '192.168.10.0/24 ou 10.10.30.10/32')) : ''}
    ${st.type === 'iprange' ? row('IP Range', `${text('start', st.start, '10.0.0.10')} – ${text('end', st.end, '10.0.0.20')}`) : ''}
    ${st.type === 'fqdn' ? row('FQDN', text('fqdn', st.fqdn, 'exemplo.com.br')) : ''}
    ${st.type === 'mac' ? row('MAC address', text('mac', st.mac, 'a4:83:e7:5b:20:02'), 'Vários MACs separados por espaço. Dica: veja os MACs em Dashboard › Network › DHCP') : ''}
    ${row('Interface', select('_if', 'any', ['any']))}
    ${row('Comments', `<textarea class="f-in" data-k="comment" rows="2">${esc(st.comment)}</textarea>`)}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => k === 'type' });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Name is required' }); return; }
    const want = { type: st.type };
    if (st.type === 'ipmask') want.subnet = st.subnet || null;
    if (st.type === 'iprange') { want['start-ip'] = st.start || null; want['end-ip'] = st.end || null; }
    if (st.type === 'fqdn') want.fqdn = st.fqdn ? q(st.fqdn) : null;
    if (st.type === 'mac') want.macaddr = st.mac.trim() || null;
    want.comment = st.comment ? q(st.comment) : null;
    const orig = a ? { type: a.type, subnet: isDefault(a.subnet) ? null : cidr(a.subnet), 'start-ip': a['start-ip'], 'end-ip': a['end-ip'], fqdn: a.fqdn ? q(a.fqdn) : null, macaddr: (a.macaddr ?? []).join(' ') || null, comment: a.comment ? q(a.comment) : null } : { type: 'ipmask' };
    if (st.type === 'ipmask' && orig.subnet && want.subnet && cidr(want.subnet) === orig.subnet) want.subnet = orig.subnet;
    const lines = diffSets(orig, want);
    commit(page, lines.length || isNew ? block('firewall address', name, lines) : '', () => { ui.edit = null; ui.data = null; ui.sel = name; });
  });
}
function editAddrGrp(page, key) {
  const isNew = key === '__new__';
  const g = isNew ? null : R('firewall addrgrp').find((x) => x.key === key);
  const st = ui.data ??= { name: isNew ? '' : key, member: g?.member ?? [], comment: g?.comment ?? '' };
  const draw = () => editPage(page, isNew ? 'New Address Group' : 'Edit Address Group', `
    ${row('Group name', isNew ? text('name', st.name) : `<b>${esc(key)}</b>`)}${row('Type', radios('_t', 'g', [['g', 'Group'], ['f', 'Folder']]))}
    ${row('Members', members('member', st.member, 'addr'))}${row('Comments', `<textarea class="f-in" data-k="comment" rows="2">${esc(st.comment)}</textarea>`)}`);
  draw();
  bindForm(page, st, { redraw: draw, sources: { addr: () => [['Address', R('firewall address').map((a) => a.key).filter((k) => k !== 'all')], ['Address Group', R('firewall addrgrp').map((a) => a.key).filter((k) => k !== key)]] } });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    const lines = diffSets(g ? { member: qs(g.member ?? []), comment: g.comment ? q(g.comment) : null } : {}, { member: st.member.length ? qs(st.member) : null, comment: st.comment ? q(st.comment) : null });
    commit(page, lines.length || isNew ? block('firewall addrgrp', name, lines) : '', () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== POLICY & OBJECTS › SERVICES
function polService(page) {
  if (ui.edit) return editService(page, ui.edit);
  const svcs = R('firewall service custom');
  const det = (s) => (s.protocol === 'IP' ? 'ANY' : s.protocol === 'ICMP' ? 'ANY' : [...(s['tcp-portrange'] ?? []).map((p) => `TCP/${p}`), ...(s['udp-portrange'] ?? []).map((p) => `UDP/${p}`)].join(' '));
  const cats = [...new Set(svcs.map((s) => s.category || 'Uncategorized'))];
  listPage(page, {
    title: 'Services',
    toolbar: `${tbBtn('new', '+ Create New › Service')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Name</th><th>Details</th><th>IP/FQDN</th><th>Ref.</th></tr></thead><tbody>
      ${cats.map((c) => `<tr class="grp"><td colspan="4">▾ ${esc(c)}</td></tr>${svcs.filter((s) => (s.category || 'Uncategorized') === c).map((s) => `<tr data-row="${esc(s.key)}" class="${ui.sel === s.key ? 'sel' : ''}"><td>🔧 ${esc(s.key)}${s.key in BUILTIN_SERVICES ? '' : ' <span class="chp pf">custom</span>'}</td><td>${chip(s.protocol === 'TCP/UDP/SCTP' ? det(s) : s.protocol, 'sv')}</td><td>0.0.0.0/0.0.0.0</td><td>${usages(cfg(), 'firewall service custom', s.key).length}</td></tr>`).join('')}`).join('')}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, { new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); }, delete: () => deleteEntry(page, 'firewall service custom', ui.sel) });
}
function editService(page, key) {
  const isNew = key === '__new__';
  const s = isNew ? null : R('firewall service custom').find((x) => x.key === key);
  const ports = s ? [...(s['tcp-portrange'] ?? []).map((p) => ({ proto: 'TCP', range: p })), ...(s['udp-portrange'] ?? []).map((p) => ({ proto: 'UDP', range: p }))] : [{ proto: 'TCP', range: '' }];
  const st = ui.data ??= { name: isNew ? '' : key, category: s?.category ?? 'Uncategorized', proto: s?.protocol ?? 'TCP/UDP/SCTP', ports, comment: s?.comment ?? '' };
  const draw = () => editPage(page, isNew ? 'New Service' : 'Edit Service', `
    ${row('Name', isNew ? text('name', st.name, 'ex.: ERP') : `<b>${esc(key)}</b>`)}${row('Color', '<span class="color-dot"></span>')}
    ${row('Category', select('category', st.category, [...new Set(['Uncategorized', 'General', 'Web Access', 'File Access', 'Email', 'Network Services', 'Remote Access', st.category])]))}
    ${row('Protocol Type', select('proto', st.proto, [['TCP/UDP/SCTP', 'TCP/UDP/SCTP'], ['ICMP', 'ICMP'], ['IP', 'IP']]))}
    ${st.proto === 'TCP/UDP/SCTP' ? row('Address', radios('_a', 'ip', [['ip', 'IP Range'], ['fqdn', 'FQDN']]) + ' <input class="f-in" value="0.0.0.0" disabled style="width:140px"/>') + row('Destination Port', `<div class="rows">${st.ports.map((p, i) => `<div class="rw">${select(`ports.${i}.proto`, p.proto, ['TCP', 'UDP'])} ${text(`ports.${i}.range`, p.range, 'Low-High (ex.: 8069 ou 8000-8100)')} <button class="tb sm" data-rm="${i}">✕</button></div>`).join('')}<button class="tb sm" data-add>+ Add</button></div>`) : ''}
    ${row('Comments', text('comment', st.comment))}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => k === 'proto' });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-add]')) { st.ports.push({ proto: 'TCP', range: '' }); draw(); }
    const rm = ev.target.closest('[data-rm]'); if (rm) { st.ports.splice(Number(rm.dataset.rm), 1); draw(); }
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    const tcp = st.ports.filter((p) => p.proto === 'TCP' && p.range.trim()).map((p) => p.range.trim()).join(' ');
    const udp = st.ports.filter((p) => p.proto === 'UDP' && p.range.trim()).map((p) => p.range.trim()).join(' ');
    const want = { protocol: st.proto, 'tcp-portrange': st.proto === 'TCP/UDP/SCTP' ? tcp || null : null, 'udp-portrange': st.proto === 'TCP/UDP/SCTP' ? udp || null : null, category: st.category && st.category !== 'Uncategorized' ? q(st.category) : null, comment: st.comment ? q(st.comment) : null };
    const orig = s ? { protocol: s.protocol, 'tcp-portrange': (s['tcp-portrange'] ?? []).join(' ') || null, 'udp-portrange': (s['udp-portrange'] ?? []).join(' ') || null, category: s.category ? q(s.category) : null, comment: s.comment ? q(s.comment) : null } : { protocol: 'TCP/UDP/SCTP' };
    const lines = diffSets(orig, want);
    commit(page, lines.length || isNew ? block('firewall service custom', name, lines) : '', () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== SECURITY PROFILES › WEB FILTER
const WF = SCHEMA['webfilter profile'].children['ftgd-wf'].children.filters;
const UE = SCHEMA['webfilter urlfilter'].children.entries;
function secWebfilter(page) {
  if (ui.edit) return editWebfilter(page, ui.edit);
  const profs = R('webfilter profile');
  listPage(page, {
    title: 'Web Filter',
    toolbar: `${tbBtn('new', '+ Create New')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Name</th><th>Comments</th><th>Blocked categories</th><th>Static URL Filter</th><th>Ref.</th></tr></thead><tbody>
    ${profs.map((p) => { const bl = entriesOf(p._e.c['ftgd-wf'].c.filters).filter(([, e]) => val(WF, e, 'action') === 'block').length; const ut = p._e.c.web.f['urlfilter-table']; return `<tr data-row="${esc(p.key)}" class="${ui.sel === p.key ? 'sel' : ''}"><td>⛨ ${esc(p.key)}</td><td class="mut">${esc(p.comment ?? '')}</td><td>${bl} de ${Object.keys(CATEGORIES).length}</td><td>${ut ? `${entriesOf(cfg()['webfilter urlfilter'].items[ut]?.c.entries ?? { order: [], items: {} }).length} URL(s)` : '<span class="mut">Disabled</span>'}</td><td>${usages(cfg(), 'webfilter profile', p.key).length}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mut">No results</td></tr>'}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, { new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); }, delete: () => deleteEntry(page, 'webfilter profile', ui.sel) });
}
function editWebfilter(page, key) {
  const isNew = key === '__new__';
  const p = isNew ? null : cfg()['webfilter profile'].items[key];
  const utId = p?.c.web.f['urlfilter-table'];
  const ut = utId ? cfg()['webfilter urlfilter'].items[utId] : null;
  const cats = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, 'allow']));
  if (p) for (const [, e] of entriesOf(p.c['ftgd-wf'].c.filters)) cats[e.f.category] = val(WF, e, 'action');
  const st = ui.data ??= {
    name: isNew ? '' : key, comment: p?.f.comment ?? '', cats, urlOn: !!ut,
    urls: ut ? entriesOf(ut.c.entries).map(([, e]) => ({ url: e.f.url ?? '', type: val(UE, e, 'type'), action: val(UE, e, 'action'), status: val(UE, e, 'status') })) : [],
  };
  const ACT = { allow: '✔ Allow', monitor: '👁 Monitor', block: '⊘ Block' };
  const draw = () => editPage(page, isNew ? 'New Web Filter Profile' : 'Edit Web Filter Profile', `
    ${row('Name', isNew ? text('name', st.name, 'ex.: padrao') : `<b>${esc(key)}</b>`)}${row('Comments', `<textarea class="f-in" data-k="comment" rows="2">${esc(st.comment)}</textarea>`)}
    ${row('Feature set', radios('_fs', 'flow', [['flow', 'Flow-based'], ['proxy', 'Proxy-based']]))}
    ${sec(`${toggle('_cat', true)} Category Based Filter`, `<div class="fg-toolbar"><span class="mut small">Selecione a ação de cada categoria:</span> <button class="tb sm" data-all="allow">✔ Allow all</button><button class="tb sm" data-all="block">⊘ Block all</button></div>
      <table class="tbl"><thead><tr><th>Name</th><th>Action</th></tr></thead><tbody>${Object.entries(CATEGORIES).map(([id, n]) => `<tr class="${st.cats[id] === 'block' ? 'blk' : ''}"><td>${id}. ${esc(n)}</td><td>${radios(`cats.${id}`, st.cats[id], Object.entries(ACT).map(([k, l]) => [k, l, k === 'block' ? 'r' : k === 'allow' ? 'g' : '']), 'sm')}</td></tr>`).join('')}</tbody></table>`)}
    ${sec(`${toggle('urlOn', st.urlOn)} Static URL Filter`, st.urlOn ? `${row('URL Filter', `<table class="tbl mini"><thead><tr><th>URL</th><th>Type</th><th>Action</th><th>Status</th><th></th></tr></thead><tbody>${st.urls.map((u, i) => `<tr><td>${text(`urls.${i}.url`, u.url, 'youtube.com')}</td><td>${select(`urls.${i}.type`, u.type, [['simple', 'Simple'], ['wildcard', 'Wildcard']])}</td><td>${select(`urls.${i}.action`, u.action, [['exempt', 'Exempt'], ['allow', 'Allow'], ['block', 'Block'], ['monitor', 'Monitor']])}</td><td>${select(`urls.${i}.status`, u.status, [['enable', 'Enable'], ['disable', 'Disable']])}</td><td><button class="tb sm" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table><button class="tb sm" data-add>+ Create New</button>`, '"Exempt" pula a checagem de categoria para esse domínio (e subdomínios)')}` : '')}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => k === 'urlOn' });
  page.addEventListener('click', (ev) => {
    const all = ev.target.closest('[data-all]'); if (all) { for (const c of Object.keys(st.cats)) st.cats[c] = all.dataset.all; draw(); }
    if (ev.target.closest('[data-add]')) { st.urls.push({ url: '', type: 'simple', action: 'exempt', status: 'enable' }); draw(); }
    const rm = ev.target.closest('[data-rm]'); if (rm) { st.urls.splice(Number(rm.dataset.rm), 1); draw(); }
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Name is required' }); return; }
    let script = '';
    let tableId = utId;
    const urls = st.urls.filter((u) => u.url.trim());
    if (st.urlOn && urls.length) {
      tableId ??= nextId('webfilter urlfilter');
      const old = cfg()['webfilter urlfilter'].items[tableId]?.c.entries.order ?? [];
      script += block('webfilter urlfilter', tableId, [`        set name ${q(name)}`, '        config entries', ...old.map((i) => `            delete ${i}`),
        ...urls.flatMap((u, i) => [`            edit ${i + 1}`, `                set url ${q(u.url.trim())}`, ...(u.type !== 'simple' ? [`                set type ${u.type}`] : []), `                set action ${u.action}`, ...(u.status !== 'enable' ? [`                set status ${u.status}`] : []), '            next']), '        end'], 'int') + '\n';
    }
    const L = [];
    if ((p?.f.comment ?? '') !== st.comment) L.push(st.comment ? `        set comment ${q(st.comment)}` : '        unset comment');
    const wantUt = st.urlOn && urls.length ? tableId : null;
    if (String(wantUt ?? '') !== String(utId ?? '')) L.push('        config web', wantUt ? `            set urlfilter-table ${wantUt}` : '            unset urlfilter-table', '        end');
    const oldF = p ? entriesOf(p.c['ftgd-wf'].c.filters).map(([id, e]) => [id, String(e.f.category), val(WF, e, 'action')]) : [];
    const wantF = Object.entries(st.cats).filter(([, a]) => a !== 'allow');
    const same = oldF.length === wantF.length && wantF.every(([c, a]) => oldF.some(([, oc, oa]) => oc === c && oa === a));
    if (!same) L.push('        config ftgd-wf', '            config filters', ...oldF.map(([id]) => `                delete ${id}`), ...wantF.flatMap(([c, a], i) => [`                edit ${i + 1}`, `                    set category ${c}`, `                    set action ${a}`, '                next']), '            end', '        end');
    if (L.length || isNew) script += block('webfilter profile', name, L);
    commit(page, script.trim(), () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== SECURITY PROFILES › APPLICATION CONTROL
const AE = SCHEMA['application list'].children.entries;
function secApp(page) {
  if (ui.edit) return editApp(page, ui.edit);
  const lists = R('application list');
  listPage(page, {
    title: 'Application Control',
    toolbar: `${tbBtn('new', '+ Create New')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Name</th><th>Comments</th><th>Rules</th><th>Ref.</th></tr></thead><tbody>
    ${lists.map((l) => `<tr data-row="${esc(l.key)}" class="${ui.sel === l.key ? 'sel' : ''}"><td>⛨ ${esc(l.key)}</td><td class="mut">${esc(l.comment ?? '')}</td><td>${entriesOf(l._e.c.entries).map(([, e]) => `${val(AE, e, 'action')}: ${[...(e.f.category ?? []), ...(e.f.application ?? [])].join(', ')}`).join(' · ')}</td><td>${usages(cfg(), 'application list', l.key).length}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">No results</td></tr>'}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, { new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); }, delete: () => deleteEntry(page, 'application list', ui.sel) });
}
function editApp(page, key) {
  const isNew = key === '__new__';
  const l = isNew ? null : cfg()['application list'].items[key];
  const cats = Object.fromEntries(APP_CATEGORIES.map((c) => [c, 'monitor']));
  const over = [];
  if (l) for (const [, e] of entriesOf(l.c.entries)) {
    const a = val(AE, e, 'action');
    for (const c of e.f.category ?? []) cats[c] = a === 'pass' ? 'allow' : a;
    for (const ap of e.f.application ?? []) over.push({ app: ap, action: a === 'pass' ? 'allow' : a });
  }
  const st = ui.data ??= { name: isNew ? '' : key, comment: l?.f.comment ?? '', cats, over };
  const ACT = [['allow', '✔ Allow', 'g'], ['monitor', '👁 Monitor'], ['block', '⊘ Block', 'r']];
  const draw = () => editPage(page, isNew ? 'New Application Sensor' : 'Edit Application Sensor', `
    ${row('Name', isNew ? text('name', st.name, 'ex.: padrao') : `<b>${esc(key)}</b>`)}${row('Comments', `<textarea class="f-in" data-k="comment" rows="2">${esc(st.comment)}</textarea>`)}
    ${sec('Categories', `<div class="appgrid">${APP_CATEGORIES.map((c) => `<div class="appc ${st.cats[c] === 'block' ? 'blk' : ''}"><b>${esc(c)}</b><span class="mut small">${Object.entries(APPS).filter(([, x]) => x === c).map(([a]) => a).join(', ')}</span>${radios(`cats.${c}`, st.cats[c], ACT, 'sm')}</div>`).join('')}</div>`)}
    ${sec('Application and Filter Overrides', `<table class="tbl mini"><thead><tr><th>Application</th><th>Action</th><th></th></tr></thead><tbody>${st.over.map((o, i) => `<tr><td>${select(`over.${i}.app`, o.app, Object.keys(APPS))}</td><td>${select(`over.${i}.action`, o.action, [['allow', 'Allow'], ['monitor', 'Monitor'], ['block', 'Block']])}</td><td><button class="tb sm" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table><button class="tb sm" data-add>+ Create New</button><p class="mut small">Overrides valem antes das categorias (ex.: bloquear "Video/Audio" mas liberar Spotify).</p>`)}`);
  draw();
  bindForm(page, st, { redraw: draw });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-add]')) { st.over.push({ app: Object.keys(APPS)[0], action: 'allow' }); draw(); }
    const rm = ev.target.closest('[data-rm]'); if (rm) { st.over.splice(Number(rm.dataset.rm), 1); draw(); }
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Name is required' }); return; }
    const old = l ? l.c.entries.order : [];
    const ent = [];
    for (const o of st.over) ent.push([`set application ${o.app}`, `set action ${o.action === 'allow' ? 'pass' : o.action}`]);
    const blocked = Object.entries(st.cats).filter(([, a]) => a === 'block').map(([c]) => c);
    if (blocked.length) ent.push([`set category ${blocked.join(' ')}`, 'set action block']);
    const L = [];
    if ((l?.f.comment ?? '') !== st.comment) L.push(st.comment ? `        set comment ${q(st.comment)}` : '        unset comment');
    L.push('        config entries', ...old.map((i) => `            delete ${i}`), ...ent.flatMap((e, i) => [`            edit ${i + 1}`, ...e.map((x) => `                ${x}`), '            next']), '        end');
    commit(page, block('application list', name, L), () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== VPN › IPSEC
function vpnIpsec(page) {
  if (ui.edit) return editTunnel(page, ui.edit);
  const w = app.world;
  const p1 = R('vpn ipsec phase1-interface');
  listPage(page, {
    title: 'IPsec Tunnels',
    toolbar: `${tbBtn('wizard', '+ Create New ▾ IPsec Tunnel')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Tunnel</th><th>Interface Binding</th><th>Remote Gateway</th><th>Status</th><th>Ref.</th></tr></thead><tbody>
      <tr class="grp"><td colspan="5">▾ Site to Site - FortiGate-compatible ${p1.length}</td></tr>
      ${p1.map((p) => { const t = w.tunnelState(app.fw, p.key); return `<tr data-row="${esc(p.key)}" class="${ui.sel === p.key ? 'sel' : ''}"><td>⛓ <b>${esc(p.key)}</b>${p.comments ? `<br><span class="mut small">${esc(p.comments)}</span>` : ''}</td><td>${chip(p.interface, 'if')}</td><td>${p['remote-gw']}</td><td>${t.up ? '<span class="st ok">▲ Up</span>' : `<span class="st bad">▼ Down</span> <span class="mut small">${esc(t.error ?? '')}</span>`}</td><td>${usages(cfg(), 'system interface', p.key).length}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mut">No results</td></tr>'}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, {
    wizard: () => app.go('vpn-wizard'),
    edit: () => { ui.edit = ui.sel; renderScreen(page); },
    delete: () => {
      const refs = usages(cfg(), 'system interface', ui.sel);
      if (refs.length) { toast(`⛔ O túnel está em uso por: ${esc(refs.slice(0, 4).join('; '))}. Apague antes as políticas e rotas dele.`, 'err', 8000); return; }
      const p2 = R('vpn ipsec phase2-interface').filter((x) => x.phase1name === ui.sel).map((x) => `    delete ${q(x.key)}`);
      if (!confirm(`Delete ${ui.sel}?`)) return;
      const r = app.runScript(app.fw, `${p2.length ? `config vpn ipsec phase2-interface\n${p2.join('\n')}\nend\n` : ''}config vpn ipsec phase1-interface\n    delete ${q(ui.sel)}\nend`);
      if (!r.ok) toast(`⛔ ${esc(r.out)}`, 'err');
      ui.sel = null; renderScreen(page);
    },
  });
}
const PROP_OPTS = PROPOSALS.map((p) => { const [enc, ...auth] = p.split('-'); return [p, `${enc.toUpperCase()} / ${auth.join('-').toUpperCase()}`]; });
function editTunnel(page, key) {
  const w = app.world;
  const p = w.phase1(app.fw, key);
  const p2 = R('vpn ipsec phase2-interface').filter((x) => x.phase1name === key);
  const st = ui.data ??= {
    remote: p['remote-gw'], iface: p.interface, psk: p.psksecret ?? '', ike: p['ike-version'], props: [...p.proposal], dh: [...p.dhgrp], keylife: String(p.keylife),
    p2: p2.map((x) => ({ name: x.key, local: cidr(x['src-subnet']), remote: cidr(x['dst-subnet']), props: [...x.proposal], orig: x.key })),
  };
  const t = w.tunnelState(app.fw, key);
  const draw = () => editPage(page, `Edit VPN Tunnel <span class="mut">${esc(key)}</span>`, `
    <div class="banner ${t.up ? 'ok' : 'bad'}">${t.up ? '▲ Tunnel Up' : `▼ Tunnel Down — ${esc(t.error ?? '')}`}${!t.up && t.hint ? `<br><span class="small">💡 ${esc(t.hint)}</span>` : ''}</div>
    ${row('Name', `<b>${esc(key)}</b>`)}${row('Template type', 'Custom')}
    ${sec('Network', row('IP Version', radios('_v', '4', [['4', 'IPv4'], ['6', 'IPv6']])) + row('Remote Gateway', select('_rg', 'static', [['static', 'Static IP Address'], ['dialup', 'Dialup User']])) + row('IP Address', text('remote', st.remote), 'IP PÚBLICO do outro firewall') + row('Interface', select('iface', st.iface, w.interfaces(app.fw).filter((i) => i.type !== 'tunnel').map((i) => i.name))) + row('NAT Traversal', radios('_nt', 'en', [['en', 'Enable'], ['dis', 'Disable'], ['f', 'Forced']])))}
    ${sec('Authentication', row('Method', select('_m', 'psk', [['psk', 'Pre-shared Key'], ['sig', 'Signature']])) + row('Pre-shared Key', `<input class="f-in" type="password" data-k="psk" value="${esc(st.psk)}" id="psk"/> <button class="tb sm" data-eye>👁</button>`, 'Precisa ser IDÊNTICA nos dois lados') + row('IKE Version', radios('ike', st.ike, [['1', '1'], ['2', '2']])))}
    ${sec('Phase 1 Proposal', row('Encryption / Authentication', `<div class="rows">${st.props.map((x, i) => `<div class="rw">${select(`props.${i}`, x, PROP_OPTS)} <button class="tb sm" data-rmp="${i}">✕</button></div>`).join('')}<button class="tb sm" data-addp>+ Add</button></div>`, 'Pelo menos um par precisa existir nos dois lados') + row('Diffie-Hellman Group', checks('dh', st.dh, [...DHGROUPS].reverse())) + row('Key Lifetime (seconds)', num('keylife', st.keylife)))}
    ${sec('Phase 2 Selectors', `<table class="tbl mini"><thead><tr><th>Name</th><th>Local Address</th><th>Remote Address</th><th>Encryption / Authentication</th><th></th></tr></thead><tbody>${st.p2.map((x, i) => `<tr><td>${x.orig ? `<b>${esc(x.name)}</b>` : text(`p2.${i}.name`, x.name, 'nome')}</td><td>${text(`p2.${i}.local`, x.local, '192.168.10.0/24')}</td><td>${text(`p2.${i}.remote`, x.remote, '192.168.20.0/24')}</td><td>${select(`p2.${i}.props.0`, x.props[0], PROP_OPTS)}${x.props.length > 1 ? ` <span class="mut small">+${x.props.length - 1}</span>` : ''}</td><td><button class="tb sm" data-rm2="${i}">✕</button></td></tr>`).join('')}</tbody></table><button class="tb sm" data-add2>+ Create New</button><p class="mut small">Local = rede DESTE lado; Remote = rede do outro lado. No outro firewall tem que estar espelhado.</p>`)}`);
  draw();
  bindForm(page, st, { redraw: draw });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-eye]')) { const i = $('#psk', page); i.type = i.type === 'password' ? 'text' : 'password'; }
    if (ev.target.closest('[data-addp]')) { st.props.push('aes256-sha256'); draw(); }
    const rmp = ev.target.closest('[data-rmp]'); if (rmp && st.props.length > 1) { st.props.splice(Number(rmp.dataset.rmp), 1); draw(); }
    if (ev.target.closest('[data-add2]')) { st.p2.push({ name: `${key}-${st.p2.length + 1}`, local: '', remote: '', props: ['aes256-sha256'] }); draw(); }
    const rm2 = ev.target.closest('[data-rm2]'); if (rm2) { st.p2.splice(Number(rm2.dataset.rm2), 1); draw(); }
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const orig = { interface: q(p.interface), 'ike-version': p['ike-version'], 'remote-gw': p['remote-gw'], psksecret: q(p.psksecret ?? ''), proposal: p.proposal.join(' '), dhgrp: p.dhgrp.join(' '), keylife: String(p.keylife) };
    const want = { interface: q(st.iface), 'ike-version': st.ike, 'remote-gw': st.remote, psksecret: q(st.psk), proposal: [...new Set(st.props)].join(' '), dhgrp: st.dh.join(' ') || null, keylife: st.keylife };
    let script = '';
    const L = diffSets(orig, want);
    if (L.length) script += block('vpn ipsec phase1-interface', key, L) + '\n';
    const removed = p2.filter((x) => !st.p2.some((y) => y.orig === x.key));
    if (removed.length) script += `config vpn ipsec phase2-interface\n${removed.map((x) => `    delete ${q(x.key)}`).join('\n')}\nend\n`;
    for (const x of st.p2) {
      const o = p2.find((y) => y.key === x.orig);
      const oo = o ? { phase1name: q(key), 'src-subnet': cidr(o['src-subnet']), 'dst-subnet': cidr(o['dst-subnet']), proposal: o.proposal.join(' ') } : {};
      const props = [x.props[0], ...x.props.slice(1)];
      const ww = { phase1name: q(key), 'src-subnet': x.local || null, 'dst-subnet': x.remote || null, proposal: [...new Set(props)].join(' ') };
      const L2 = diffSets(oo, ww);
      if (L2.length) script += block('vpn ipsec phase2-interface', x.orig ?? x.name, L2) + '\n';
    }
    commit(page, script.trim(), () => { ui.edit = null; ui.data = null; });
  });
}

function vpnWizard(page) {
  const w = app.world;
  const lan = w.interfaces(app.fw).find((i) => i.role === 'lan' && i.cidr);
  const wan = w.interfaces(app.fw).find((i) => i.role === 'wan');
  const st = ui.data ??= { step: 1, name: '', tpl: 'site', nat: 'none', remoteType: 'fgt', remote: '', out: wan?.name ?? 'port1', psk: '', localIf: lan?.name ?? 'port2', local: lan?.net ?? '', remoteNet: '' };
  const steps = ['VPN Setup', 'Authentication', 'Policy & Routing', 'Review Settings'];
  const review = () => [
    ['Phase 1 interface', st.name], ['Phase 2 interface', st.name], ['Local address group', `${st.name}_local`], ['Remote address group', `${st.name}_remote`],
    ['Static route', `${st.remoteNet} → ${st.name}`], ['Local to remote policy', `vpn_${st.name}_local`], ['Remote to local policy', `vpn_${st.name}_remote`],
  ];
  const body = () => ({
    1: `${row('Name', text('name', st.name, 'ex.: vpn-filial', 'maxlength="13"'), 'Até 13 caracteres')}
        ${row('Template type', radios('tpl', st.tpl, [['site', 'Site to Site'], ['hub', 'Hub-and-Spoke'], ['remote', 'Remote Access'], ['custom', 'Custom']]))}
        ${row('NAT configuration', select('nat', st.nat, [['none', 'No NAT between sites'], ['this', 'This site is behind NAT'], ['remote', 'The remote site is behind NAT']]))}
        ${row('Remote device type', radios('remoteType', st.remoteType, [['fgt', 'FortiGate-compatible'], ['cisco', 'Cisco']]))}`,
    2: `${row('Remote device', radios('_rd', 'ip', [['ip', 'IP Address'], ['dyn', 'Dynamic DNS']]))}
        ${row('Remote IP address', text('remote', st.remote, '198.51.100.20'), 'IP PÚBLICO do outro firewall')}
        ${row('Outgoing Interface', select('out', st.out, w.interfaces(app.fw).filter((i) => i.type === 'physical').map((i) => i.name)))}
        ${row('Authentication method', radios('_am', 'psk', [['psk', 'Pre-shared Key'], ['sig', 'Signature']]))}
        ${row('Pre-shared key', `<input class="f-in" type="password" data-k="psk" value="${esc(st.psk)}"/>`, 'Combine a mesma senha com o outro lado')}`,
    3: `${row('Local interface', select('localIf', st.localIf, w.interfaces(app.fw).filter((i) => i.type !== 'tunnel' && i.role !== 'wan').map((i) => i.name)))}
        ${row('Local subnets', text('local', st.local, '192.168.10.0/24'))}
        ${row('Remote Subnets', text('remoteNet', st.remoteNet, '192.168.20.0/24'))}
        ${row('Internet Access', radios('_ia', 'none', [['none', 'None'], ['share', 'Share Local'], ['use', 'Use Remote']]))}`,
    4: `<p>The following settings will be created:</p><table class="tbl"><tbody>${review().map(([a, b]) => `<tr><td class="mut">${a}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</tbody></table>`,
  }[st.step]);
  const draw = () => {
    page.innerHTML = `<div class="fg-page"><div class="fg-title">VPN Creation Wizard</div>
      <div class="wiz">${steps.map((s, i) => `<div class="${st.step === i + 1 ? 'on' : st.step > i + 1 ? 'done' : ''}"><i>${i + 1}</i>${s}</div>`).join('<span>›</span>')}</div>
      <div class="f-error" hidden></div><div class="fg-form">${body()}</div>
      <div class="fg-actions">${st.step > 1 ? '<button class="fbtn" data-back>&lt; Back</button>' : ''}${st.step < 4 ? '<button class="fbtn primary" data-next>Next &gt;</button>' : '<button class="fbtn primary" data-create>Create</button>'}<button class="fbtn" data-cancel>Cancel</button></div></div>`;
  };
  draw();
  bindForm(page, st, { redraw: draw });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.data = null; app.go('vpn-ipsec'); return; }
    if (ev.target.closest('[data-back]')) { st.step--; draw(); return; }
    if (ev.target.closest('[data-next]')) {
      const err = st.step === 1 ? (!/^[a-zA-Z][\w-]{0,12}$/.test(st.name) ? 'Nome inválido (letras, números, - e _, até 13 caracteres).' : R('vpn ipsec phase1-interface').some((x) => x.key === st.name) ? 'Já existe um túnel com esse nome.' : st.tpl !== 'site' ? 'No laboratório, só o modelo "Site to Site" é simulado.' : null)
        : st.step === 2 ? (!isIp(st.remote) ? 'Informe o IP público do outro lado.' : st.psk.length < 6 ? 'A chave precisa de pelo menos 6 caracteres.' : null)
          : st.step === 3 ? (!parseCidrSafe(st.local) || !parseCidrSafe(st.remoteNet) ? 'Informe as redes no formato 192.168.10.0/24.' : null) : null;
      if (err) { formError(page, { out: err }); return; }
      st.step++; draw(); return;
    }
    if (!ev.target.closest('[data-create]')) return;
    const n = st.name;
    const rid = nextId('router static');
    const pid = Number(nextId('firewall policy'));
    const script = [
      `config vpn ipsec phase1-interface\n    edit ${q(n)}\n        set interface ${q(st.out)}\n        set ike-version 2\n        set remote-gw ${st.remote}\n        set psksecret ${q(st.psk)}\n        set comments ${q(`VPN: ${n} (Created by VPN wizard)`)}\n    next\nend`,
      `config vpn ipsec phase2-interface\n    edit ${q(n)}\n        set phase1name ${q(n)}\n        set src-subnet ${st.local}\n        set dst-subnet ${st.remoteNet}\n    next\nend`,
      `config firewall address\n    edit ${q(`${n}_local_subnet_1`)}\n        set subnet ${st.local}\n    next\n    edit ${q(`${n}_remote_subnet_1`)}\n        set subnet ${st.remoteNet}\n    next\nend`,
      `config firewall addrgrp\n    edit ${q(`${n}_local`)}\n        set member ${q(`${n}_local_subnet_1`)}\n    next\n    edit ${q(`${n}_remote`)}\n        set member ${q(`${n}_remote_subnet_1`)}\n    next\nend`,
      `config router static\n    edit ${rid}\n        set dst ${st.remoteNet}\n        set device ${q(n)}\n        set comment ${q(`VPN: ${n} (Created by VPN wizard)`)}\n    next\nend`,
      `config firewall policy\n    edit ${pid}\n        set name ${q(`vpn_${n}_local`)}\n        set srcintf ${q(st.localIf)}\n        set dstintf ${q(n)}\n        set srcaddr ${q(`${n}_local`)}\n        set dstaddr ${q(`${n}_remote`)}\n        set action accept\n        set service "ALL"\n    next\n    edit ${pid + 1}\n        set name ${q(`vpn_${n}_remote`)}\n        set srcintf ${q(n)}\n        set dstintf ${q(st.localIf)}\n        set srcaddr ${q(`${n}_remote`)}\n        set dstaddr ${q(`${n}_local`)}\n        set action accept\n        set service "ALL"\n    next\nend`,
    ].join('\n');
    const r = app.runScript(app.fw, script);
    if (!r.ok) { formError(page, r); return; }
    ui.data = null;
    toast(`✅ Túnel <b>${esc(n)}</b> criado pelo assistente.<details class="equiv"><summary>Ver o comando equivalente no CLI</summary><pre>${esc(script)}</pre></details>`, 'ok', 7000);
    app.go('vpn-ipsec');
  });
}


// =================================================================== POLICY & OBJECTS › VIRTUAL IPS
function polVip(page) {
  if (ui.edit) return editVip(page, ui.edit);
  const list = R('firewall vip');
  listPage(page, {
    title: 'Virtual IPs',
    toolbar: `${tbBtn('new', '+ Create New › Virtual IP')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Name</th><th>Details</th><th>Interface</th><th>Services</th><th>Ref.</th></tr></thead><tbody>
      ${list.map((v) => `<tr data-row="${esc(v.key)}" class="${ui.sel === v.key ? 'sel' : ''}"><td>🌐 ${esc(v.key)}</td><td>${v.extip} → ${v.mappedip}${v.portforward === 'enable' ? ` <span class="mut">(${v.protocol.toUpperCase()}: ${(v.extport ?? []).join(' ')} → ${(v.mappedport ?? v.extport ?? []).join(' ')})</span>` : ''}</td><td>${chip(v.extintf ?? 'any', 'if')}</td><td>${v.portforward === 'enable' ? chip(`${v.protocol.toUpperCase()}/${(v.extport ?? []).join(' ')}`, 'sv') : chip('ALL', 'sv')}</td><td>${usages(cfg(), 'firewall vip', v.key).length}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">No results</td></tr>'}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, { new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); }, delete: () => deleteEntry(page, 'firewall vip', ui.sel) });
}
function editVip(page, key) {
  const isNew = key === '__new__';
  const v = isNew ? null : R('firewall vip').find((x) => x.key === key);
  const wan = app.world.interfaces(app.fw).find((i) => i.role === 'wan');
  const st = ui.data ??= { name: isNew ? '' : key, comment: v?.comment ?? '', extintf: v?.extintf ?? wan?.name ?? 'port1', extip: v && v.extip !== '0.0.0.0' ? v.extip : (wan?.addr ?? ''), mappedip: v && v.mappedip !== '0.0.0.0' ? v.mappedip : '', pf: (v?.portforward ?? 'disable') === 'enable', protocol: v?.protocol ?? 'tcp', extport: (v?.extport ?? []).join(' '), mappedport: (v?.mappedport ?? []).join(' ') };
  const draw = () => editPage(page, isNew ? 'New Virtual IP' : 'Edit Virtual IP', `
    ${row('Name', isNew ? text('name', st.name, 'ex.: vip-loja') : `<b>${esc(key)}</b>`)}${row('Comments', text('comment', st.comment))}${row('Color', '<span class="color-dot"></span>')}
    ${sec('Network', row('Interface', select('extintf', st.extintf, ['any', ...app.world.interfaces(app.fw).map((i) => i.name)]), 'Por onde chega o acesso de fora') + row('Type', radios('_t', 'static', [['static', 'Static NAT'], ['fqdn', 'FQDN']])) + row('External IP address/range', text('extip', st.extip, '203.0.113.10'), 'O IP PÚBLICO que as pessoas acessam') + row('Map to IPv4 address/range', text('mappedip', st.mappedip, '172.16.50.10'), 'O IP INTERNO do servidor de verdade'))}
    ${sec(`${toggle('pf', st.pf)} Port Forwarding`, st.pf ? row('Protocol', radios('protocol', st.protocol, [['tcp', 'TCP'], ['udp', 'UDP']])) + row('External service port', text('extport', st.extport, '443'), 'A porta que se acessa de fora') + row('Map to IPv4 port', text('mappedport', st.mappedport, '443'), 'A porta no servidor interno') : '<p class="mut small">Desligado: TODAS as portas do IP público vão para o servidor. Quase nunca é o que você quer.</p>')}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => k === 'pf' });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Name is required' }); return; }
    const want = { extintf: q(st.extintf), extip: st.extip || null, mappedip: st.mappedip || null, portforward: st.pf ? 'enable' : 'disable', protocol: st.pf ? st.protocol : undefined, extport: st.pf ? st.extport.trim() || null : undefined, mappedport: st.pf ? (st.mappedport.trim() || st.extport.trim()) || null : undefined, comment: st.comment ? q(st.comment) : null };
    const orig = v ? { extintf: q(v.extintf ?? 'any'), extip: v.extip, mappedip: v.mappedip, portforward: v.portforward, protocol: v.protocol, extport: (v.extport ?? []).join(' ') || null, mappedport: (v.mappedport ?? []).join(' ') || null, comment: v.comment ? q(v.comment) : null } : { portforward: 'disable', protocol: 'tcp' };
    const lines = diffSets(orig, want);
    commit(page, lines.length || isNew ? block('firewall vip', name, lines) : '', () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== SYSTEM › ADMINISTRATORS
function sysAdmins(page) {
  if (ui.edit) return editAdmin(page, ui.edit);
  const list = R('system admin');
  const th = (a) => [a.trusthost1, a.trusthost2].filter((t) => t && t !== '0.0.0.0 0.0.0.0').map(cidr);
  listPage(page, {
    title: 'Administrators',
    toolbar: `${tbBtn('new', '+ Create New › Administrator')}${tbBtn('edit', '✎ Edit', !!ui.sel)}${tbBtn('delete', '🗑 Delete', !!ui.sel)}`,
    body: `<table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Administrator Profile</th><th>Trusted Hosts</th><th>Password</th><th>Comments</th></tr></thead><tbody>
      <tr class="grp"><td colspan="6">▾ System Administrator ${list.length}</td></tr>
      ${list.map((a) => `<tr data-row="${esc(a.key)}" class="${ui.sel === a.key ? 'sel' : ''}"><td>👤 ${esc(a.key)}</td><td>Local</td><td>${chip(a.accprofile, a.accprofile === 'super_admin' ? 'pf' : '')}</td><td>${th(a).map((t) => chip(t, 'ad')).join('') || '<span class="mut">Any</span>'}</td><td>${a.password ? '••••••••' : '<span class="dn2">⚠ sem senha</span>'}</td><td class="mut">${esc(a.comments ?? '')}</td></tr>`).join('')}
    </tbody></table>`,
  });
  selectable(page, (k) => { ui.edit = k; renderScreen(page); });
  onToolbar(page, {
    new: () => { ui.edit = '__new__'; renderScreen(page); }, edit: () => { ui.edit = ui.sel; renderScreen(page); },
    delete: () => { if (R('system admin').length <= 1) { toast('⛔ Precisa existir pelo menos um administrador.', 'err'); return; } deleteEntry(page, 'system admin', ui.sel); },
  });
}
function editAdmin(page, key) {
  const isNew = key === '__new__';
  const a = isNew ? null : R('system admin').find((x) => x.key === key);
  const th = (t) => (t && t !== '0.0.0.0 0.0.0.0' ? cidr(t) : '');
  const st = ui.data ??= { name: isNew ? '' : key, profile: a?.accprofile ?? 'read_only', pw: '', pw2: '', trust: !!(a && (th(a.trusthost1) || th(a.trusthost2))), t1: th(a?.trusthost1), t2: th(a?.trusthost2), comments: a?.comments ?? '' };
  const draw = () => editPage(page, isNew ? 'New Administrator' : 'Edit Administrator', `
    ${row('Username', isNew ? text('name', st.name, 'ex.: suporte') : `<b>${esc(key)}</b>`)}${row('Type', radios('_t', 'local', [['local', 'Local User'], ['remote', 'Match a user on a remote server group']]))}
    ${row(isNew ? 'Password' : 'Change Password', `<input class="f-in" type="password" data-k="pw" value="${esc(st.pw)}" placeholder="${isNew ? '' : 'deixe vazio para manter'}"/>`, 'Pelo menos 8 caracteres')}${row('Confirm Password', `<input class="f-in" type="password" data-k="pw2" value="${esc(st.pw2)}"/>`)}
    ${row('Administrator profile', select('profile', st.profile, [['super_admin', 'super_admin (tudo)'], ['prof_admin', 'prof_admin'], ['read_only', 'read_only (só consulta)']]), 'O que esse usuário pode fazer no painel')}
    ${row('Comments', text('comments', st.comments))}
    ${sec(`${toggle('trust', st.trust)} Restrict login to trusted hosts`, st.trust ? row('Trusted Host 1', text('t1', st.t1, '192.168.10.50/32')) + row('Trusted Host 2', text('t2', st.t2, 'opcional')) + '<p class="mut small">Só esses IPs/redes conseguem abrir a tela de login com esse usuário.</p>' : '')}`);
  draw();
  bindForm(page, st, { redraw: draw, onChange: (k) => k === 'trust' });
  page.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cancel]')) { ui.edit = null; ui.data = null; renderScreen(page); }
    if (!ev.target.closest('[data-ok]')) return;
    const name = isNew ? st.name.trim() : key;
    if (!name) { formError(page, { out: 'Username is required' }); return; }
    if (st.pw !== st.pw2) { formError(page, { out: 'Passwords do not match', hint: 'As duas senhas precisam ser iguais.' }); return; }
    if (isNew && !st.pw) { formError(page, { out: 'Password is required', hint: 'Todo administrador precisa de senha.' }); return; }
    const want = { accprofile: st.profile, password: st.pw ? q(st.pw) : undefined, trusthost1: st.trust && st.t1 ? st.t1 : null, trusthost2: st.trust && st.t2 ? st.t2 : null, comments: st.comments ? q(st.comments) : null };
    const orig = a ? { accprofile: a.accprofile, trusthost1: th(a.trusthost1) || null, trusthost2: th(a.trusthost2) || null, comments: a.comments ? q(a.comments) : null } : { accprofile: 'super_admin' };
    const lines = diffSets(orig, want).map((l) => (/set password/.test(l) ? l : l));
    commit(page, lines.length || isNew ? block('system admin', name, lines) : '', () => { ui.edit = null; ui.data = null; });
  });
}

// =================================================================== BACKUP / RESTORE (menu do admin)
export function openBackup() {
  const old = document.querySelector('.picker'); old?.remove();
  const box = document.createElement('div');
  box.className = 'picker';
  box.innerHTML = `<div class="pk-head"><b>Configuration</b><button class="pk-x" data-x>✕</button></div><div class="pk-body">
    <h4 style="margin:4px 0 6px">💾 Backup</h4><p class="mut small">Baixa a configuração inteira de ${esc(app.fw)} num arquivo .conf (as senhas vão cifradas). Faça antes de qualquer mudança grande.</p>
    <button class="fbtn primary" data-backup>Backup</button>
    <h4 style="margin:18px 0 6px">♻️ Restore</h4><p class="mut small">Carrega um arquivo de backup e substitui TODA a configuração atual de ${esc(app.fw)}.</p>
    <input type="file" accept=".conf,.txt" data-file class="f-in" style="min-width:0;width:100%"/>
    <div class="f-error" hidden></div></div>`;
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) box.remove();
    if (e.target.closest('[data-backup]')) {
      const txt = backupText(cfg(), cfg()['system global'].f.hostname ?? app.fw);
      const url = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url; a.download = `${app.fw}_${new Date(app.world.clock).toISOString().slice(0, 10)}.conf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      app.recordCmd(app.fw, 'gui:backup');
      app.changed({ page: false });
      toast(`💾 Backup de ${esc(app.fw)} baixado.`, 'ok');
    }
  });
  box.addEventListener('change', async (e) => {
    const f = e.target.closest('[data-file]')?.files?.[0];
    if (!f) return;
    const text = await f.text();
    if (!confirm(`Restaurar ${f.name} em ${app.fw}? A configuração atual será substituída.`)) return;
    const r = app.world.restore(app.fw, text);
    if (!r.ok) { formError(box, r); return; }
    app.recordCmd(app.fw, 'gui:restore');
    box.remove();
    app.changed();
    toast(`♻️ Configuração restaurada a partir de ${esc(f.name)}.`, 'ok');
  });
  document.body.appendChild(box);
}

// =================================================================== SYSTEM / FABRIC / LOG
function sysSettings(page) {
  const g = cfg()['system global'].f;
  const st = { hostname: g.hostname ?? '', port: String(g['admin-sport'] ?? 443) };
  page.innerHTML = `<div class="fg-page"><div class="fg-title">Settings</div><div class="f-error" hidden></div><div class="fg-form">
    ${sec('System Settings', row('Host name', text('hostname', st.hostname)) + row('Time zone', select('_tz', 'sp', [['sp', '(GMT-3:00) Brasilia']])))}
    ${sec('Administration Settings', row('HTTPS port', num('port', st.port)) + row('Idle timeout', '<input class="f-in f-num" value="5" disabled/> <span class="mut">minutes</span>'))}
    </div><div class="fg-actions"><button class="fbtn primary" data-ok>Apply</button></div></div>`;
  bindForm(page, st, { redraw: () => {} });
  page.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ok]')) return;
    const L = [];
    if (st.hostname !== (g.hostname ?? '')) L.push(`    set hostname ${q(st.hostname)}`);
    if (st.port !== String(g['admin-sport'] ?? 443)) L.push(`    set admin-sport ${st.port}`);
    commit(page, L.length ? ['config system global', ...L, 'end'].join('\n') : '', () => {});
  });
}

function fabRating(page) {
  const f = analyze(app.world, app.fw);
  const sc = score(f);
  const sev = { erro: ['Critical', 'bad'], aviso: ['Medium', 'warn'], dica: ['Low', 'low'] };
  listPage(page, {
    title: 'Security Rating',
    body: `<div class="widgets"><div class="wdg"><h4>Security Posture</h4><div class="big" style="color:${sc >= 85 ? 'var(--ok)' : sc >= 60 ? 'var(--warn)' : 'var(--bad)'}">${sc}</div><p class="mut">pontuação deste firewall</p></div>
      <div class="wdg"><h4>Results</h4><div class="kvl"><span><b class="dn">●</b> Critical</span><span>${f.filter((x) => x.level === 'erro').length}</span></div><div class="kvl"><span><b style="color:var(--warn)">●</b> Medium</span><span>${f.filter((x) => x.level === 'aviso').length}</span></div><div class="kvl"><span><b style="color:#5b8def">●</b> Low</span><span>${f.filter((x) => x.level === 'dica').length}</span></div></div></div>
      <table class="tbl"><thead><tr><th>Severity</th><th>Check</th><th>Recommendation</th><th>Object</th></tr></thead><tbody>
      ${f.map((x) => `<tr><td><span class="st ${sev[x.level][1]}">${sev[x.level][0]}</span></td><td><b>${esc(x.title)}</b></td><td>${esc(x.detail)}</td><td><code>${esc(x.where)}</code></td></tr>`).join('') || '<tr><td colspan="4">✨ Nenhum problema encontrado.</td></tr>'}
      </tbody></table>`,
  });
}

function logForward(page) {
  const list = app.world.logs.filter((l) => l.fw === app.fw).slice().reverse().slice(0, 300);
  const sel = ui.sel != null ? list[Number(ui.sel)] : null;
  const fmt = (t) => new Date(t - 3 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);
  listPage(page, {
    title: 'Forward Traffic',
    toolbar: `${tbBtn('refresh', '⟳')}${tbBtn('clear', '🗑 Limpar logs do laboratório')}<span class="mut small" style="margin-left:auto">${list.length} logs</span>`,
    body: `<div class="logwrap"><table class="tbl"><thead><tr><th>Date/Time</th><th>Source</th><th>Destination</th><th>Application Name</th><th>Result</th><th>Policy ID</th></tr></thead><tbody>
      ${list.map((l, i) => `<tr data-row="${i}" class="${String(i) === ui.sel ? 'sel' : ''}"><td>${fmt(l.t)}</td><td>${l.src}</td><td>${l.dst}${l.url ? ` <span class="mut">(${esc(l.url)})</span>` : ''}</td><td>${esc(l.service)}</td><td>${l.action === 'accept' ? '<span class="ac">✔ Accept</span>' : `<span class="dn2">⊘ ${l.action === 'blocked' ? 'Blocked' : 'Deny: policy violation'}</span>`}</td><td>${l.policyid}${l.msg ? ` <span class="mut">(${esc(l.msg)})</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">No results. Gere tráfego no 🗺️ Mapa da rede.</td></tr>'}
      </tbody></table>
      ${sel ? `<div class="logdet"><div class="pk-head"><b>Log Details</b><button class="pk-x" data-tb="close">✕</button></div><table class="kvt">
        <tr><td colspan="2" class="grp">General</td></tr><tr><td>Date/Time</td><td>${fmt(sel.t)}</td></tr><tr><td>Session ID</td><td>${1000 + Number(ui.sel)}</td></tr>
        <tr><td colspan="2" class="grp">Source</td></tr><tr><td>IP</td><td>${sel.src}</td></tr><tr><td>Source Interface</td><td>${esc(sel.srcintf)}</td></tr>
        <tr><td colspan="2" class="grp">Destination</td></tr><tr><td>IP</td><td>${sel.dst}</td></tr><tr><td>Host Name</td><td>${esc(sel.url ?? '')}</td></tr><tr><td>Destination Interface</td><td>${esc(sel.dstintf)}</td></tr>
        <tr><td colspan="2" class="grp">Action</td></tr><tr><td>Action</td><td>${sel.action}</td></tr><tr><td>Policy ID</td><td>${sel.policyid}</td></tr><tr><td>Service</td><td>${esc(sel.service)}</td></tr>${sel.utm ? `<tr><td>Security Event</td><td>${sel.utm === 'app' ? 'Application Control' : 'Web Filter'}</td></tr>` : ''}<tr><td>Message</td><td>${esc(sel.msg ?? '')}</td></tr>
      </table></div>` : ''}</div>`,
  });
  page.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-row]'); if (tr) { ui.sel = tr.dataset.row; renderScreen(); } });
  onToolbar(page, { refresh: () => renderScreen(), close: () => { ui.sel = null; renderScreen(); }, clear: () => { app.world.logs = app.world.logs.filter((l) => l.fw !== app.fw); ui.sel = null; app.changed(); } });
}

const SCREENS = {
  'dash-status': dashStatus, 'dash-network': dashNetwork, 'net-interfaces': netInterfaces, 'net-routes': netRoutes,
  'pol-policy': polPolicy, 'pol-address': polAddress, 'pol-service': polService, 'sec-webfilter': secWebfilter, 'sec-app': secApp,
  'vpn-ipsec': vpnIpsec, 'vpn-wizard': vpnWizard, 'sys-settings': sysSettings, 'pol-vip': polVip, 'sys-admin': sysAdmins, 'fab-rating': fabRating, 'log-forward': logForward,
};
export { inSubnet };
