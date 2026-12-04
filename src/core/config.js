// Armazenamento da configuração (árvore de tabelas/objetos), validação de valores e
// formatação no estilo "show" do FortiOS.
import { SCHEMA, REQUIRED, BUILTIN_SERVICES, CATEGORIES } from './schema.js';
import { parseCidr, intToIp, ipToInt, isIp, normalizeMac, NetError, overlaps, toFortiMask } from './ip.js';

export class ConfigError extends Error {
  constructor(lines, hint) { super(Array.isArray(lines) ? lines.join('\n') : lines); this.hint = hint; }
}

// ---------------------------------------------------------------- estrutura
export const newTable = () => ({ order: [], items: {} });
export const newObject = () => ({ f: {}, c: {} });
export const newEntry = () => ({ f: {}, c: {} });

function initChildren(node, holder) {
  for (const [name, child] of Object.entries(node.children ?? {})) {
    holder.c[name] = child.kind === 'table' ? newTable() : initChildren(child, newObject());
  }
  return holder;
}
export const makeEntry = (node) => initChildren(node, newEntry());

export function newConfig(hostname = 'FW') {
  const cfg = {};
  for (const [path, node] of Object.entries(SCHEMA)) cfg[path] = node.kind === 'table' ? newTable() : initChildren(node, newObject());
  cfg['system global'].f.hostname = hostname;
  for (const p of ['port1', 'port2', 'port3', 'port4']) {
    const e = makeEntry(SCHEMA['system interface']);
    e.f.type = 'physical';
    putEntry(cfg['system interface'], p, e);
  }
  const adm = makeEntry(SCHEMA['system admin']);
  putEntry(cfg['system admin'], 'admin', adm);
  const all = makeEntry(SCHEMA['firewall address']);
  putEntry(cfg['firewall address'], 'all', all);
  for (const [name, f] of Object.entries(BUILTIN_SERVICES)) {
    const e = makeEntry(SCHEMA['firewall service custom']);
    Object.assign(e.f, structuredClone(f));
    putEntry(cfg['firewall service custom'], name, e);
  }
  return cfg;
}

export function putEntry(table, key, entry) {
  key = String(key);
  if (!(key in table.items)) table.order.push(key);
  table.items[key] = entry;
}
export function removeEntry(table, key) {
  key = String(key);
  delete table.items[key];
  table.order = table.order.filter((k) => k !== key);
}
export const entriesOf = (table) => table.order.map((k) => [k, table.items[k]]);

/** Valor efetivo do campo (com default). */
export function val(node, entry, field) {
  const v = entry.f[field];
  if (v !== undefined) return v;
  const d = node.fields[field]?.default;
  return d === undefined ? undefined : structuredClone(d);
}

/** Leitura conveniente: linhas da tabela com campos efetivos. */
export function rows(cfg, path) {
  const node = SCHEMA[path];
  return entriesOf(cfg[path]).map(([key, e]) => {
    const r = { key, _e: e };
    for (const f of Object.keys(node.fields)) r[f] = val(node, e, f);
    return r;
  });
}
export function row(cfg, path, key) { return rows(cfg, path).find((r) => r.key === String(key)); }

// ---------------------------------------------------------------- valores
function parseErr(tok, hint) { return new ConfigError([`value parse error before '${tok}'`, 'Command fail. Return code -1'], hint); }

/** Converte os tokens de um "set" no valor armazenado. */
export function parseValue(cfg, fieldDef, tokens, fieldName) {
  const t = fieldDef.type;
  const joined = tokens.join(' ');
  if (!tokens.length) throw new ConfigError(['command parse error before \'set\'', 'Command fail. Return code -61'], `Faltou o valor de "${fieldName}".`);
  switch (t) {
    case 'string': return joined;
    case 'password': {
      // backups guardam a senha como "ENC GRT:<base64>"
      if (tokens[0] === 'ENC' && /^GRT:/.test(tokens[1] ?? '')) {
        try { return decodeURIComponent(escape(atob(tokens[1].slice(4)))); } catch { throw parseErr(tokens[1], 'Senha cifrada inválida no backup.'); }
      }
      return joined;
    }
    case 'int': {
      if (!/^\d+$/.test(joined)) throw parseErr(tokens[0], `"${fieldName}" precisa ser um número.`);
      const n = Number(joined);
      if ((fieldDef.min != null && n < fieldDef.min) || (fieldDef.max != null && n > fieldDef.max)) throw parseErr(joined, `"${fieldName}" vai de ${fieldDef.min} a ${fieldDef.max}.`);
      return n;
    }
    case 'enum': {
      if (!fieldDef.options.includes(joined)) {
        const extra = fieldName === 'category' ? ' Categorias: ' + Object.entries(CATEGORIES).map(([k, v]) => `${k}=${v}`).join(', ') : '';
        throw parseErr(joined, `Opções válidas para "${fieldName}": ${fieldDef.options.join(', ')}.${extra}`);
      }
      return joined;
    }
    case 'enums': {
      for (const x of tokens) if (!fieldDef.options.includes(x)) throw parseErr(x, `Opções válidas para "${fieldName}": ${fieldDef.options.join(' ')}`);
      return [...new Set(tokens)];
    }
    case 'ip': {
      if (!isIp(joined)) throw parseErr(joined, `"${fieldName}" precisa ser um IP no formato 192.168.1.1.`);
      return intToIp(ipToInt(joined));
    }
    case 'ipmask': {
      try {
        const c = parseCidr(joined);
        if (fieldDef.normalize) return `${intToIp(c.network)} ${intToIp(c.mask)}`;
        return `${intToIp(c.ip)} ${intToIp(c.mask)}`;
      } catch (e) {
        throw parseErr(tokens[0], `"${fieldName}" aceita "10.0.0.1 255.255.255.0" ou "10.0.0.1/24". (${e.message})`);
      }
    }
    case 'mac': try { return normalizeMac(joined); } catch { throw parseErr(joined, 'MAC no formato aa:bb:cc:dd:ee:ff'); }
    case 'macs': return tokens.map((m) => { try { return normalizeMac(m); } catch { throw parseErr(m, 'MAC no formato aa:bb:cc:dd:ee:ff'); } });
    case 'portrange': {
      for (const p of tokens) {
        const m = /^(\d+)(?:-(\d+))?$/.exec(p);
        const a = m && Number(m[1]), b = m && Number(m[2] ?? m[1]);
        if (!m || a < 1 || b > 65535 || a > b) throw parseErr(p, 'Portas de 1 a 65535, ex.: 443 ou 8000-8100');
      }
      return tokens;
    }
    case 'ref': {
      const extras = fieldDef.extra ?? [];
      const list = fieldDef.multi ? tokens : [joined];
      for (const name of list) {
        if (extras.includes(name)) continue;
        if (!fieldDef.ref.some((p) => cfg[p] && String(name) in cfg[p].items)) {
          throw new ConfigError(['entry not found in datasource', '', `value parse error before '${name}'`, 'Command fail. Return code -3'],
            `"${name}" não existe em ${fieldDef.ref.join(' / ')}. Crie primeiro (config ${fieldDef.ref[0]}).`);
        }
      }
      if (fieldDef.multi && extras.some((x) => list.includes(x)) && list.length > 1) {
        throw new ConfigError(['the option "any"/"all" cannot be combined with other entries', 'Command fail. Return code -1'], '"any" já inclui tudo; não misture com outros.');
      }
      return fieldDef.multi ? [...new Set(list)] : list[0];
    }
    default: throw new Error(`tipo desconhecido ${t}`);
  }
}

// ---------------------------------------------------------------- validação ao salvar
/** Valida a entrada antes do commit (next/end). path = caminho da tabela raiz. */
export function validateEntry(cfg, path, key, entry) {
  const node = SCHEMA[path];
  if (!node) return;
  for (const f of REQUIRED[path] ?? []) {
    const v = val(node, entry, f);
    if (v == null || v === '' || (Array.isArray(v) && !v.length) || v === '0.0.0.0') {
      throw new ConfigError([`attribute '${f}' MUST be set`, 'Command fail. Return code -56'], `O campo "${f}" é obrigatório aqui. Use: set ${f} <valor>`);
    }
  }
  const V = (f) => val(node, entry, f);
  if (path === 'system interface') {
    if (V('type') === 'vlan') {
      if (!V('interface') || !V('vlanid')) throw new ConfigError([`attribute '${!V('interface') ? 'interface' : 'vlanid'}' MUST be set`, 'Command fail. Return code -56'], 'Uma VLAN precisa de "set interface <porta-física>" e "set vlanid <número>".');
      const parent = cfg['system interface'].items[V('interface')];
      if (!parent || val(node, parent, 'type') !== 'physical') throw new ConfigError(['node_check_object fail! for interface', 'Command fail. Return code -651'], 'A VLAN precisa ficar dentro de uma porta física (port1…port4).');
      for (const [k, e] of entriesOf(cfg['system interface'])) {
        if (k !== key && val(node, e, 'type') === 'vlan' && val(node, e, 'interface') === V('interface') && val(node, e, 'vlanid') === V('vlanid')) {
          throw new ConfigError([`vlanid ${V('vlanid')} is already used by ${k}`, 'Command fail. Return code -15'], `A VLAN ${V('vlanid')} já existe nessa porta (${k}).`);
        }
      }
    }
    const ip = V('ip');
    if (ip && ip !== '0.0.0.0 0.0.0.0') {
      const c = parseCidr(ip);
      if (c.prefix < 32 && (c.ip === c.network || c.ip === c.broadcast)) throw new ConfigError([`node_check_object fail! for ip ${ip}`, 'Command fail. Return code -651'], 'O IP da interface não pode ser o endereço de rede nem o de broadcast.');
      for (const [k, e] of entriesOf(cfg['system interface'])) {
        const other = val(node, e, 'ip');
        if (k === key || !other || other === '0.0.0.0 0.0.0.0') continue;
        if (overlaps(ip, other)) throw new ConfigError([`subnets overlap between '${key}' with primary IP of '${k}'`, `node_check_object fail! for ip ${ip}`, 'Command fail. Return code -54'], `A rede ${ip} se sobrepõe à da interface ${k} (${other}). Cada interface precisa de uma rede diferente.`);
      }
    }
  }
  if (path === 'firewall address') {
    const t = V('type');
    if (t === 'iprange' && ipToInt(V('start-ip')) > ipToInt(V('end-ip'))) throw new ConfigError(['start-ip is greater than end-ip', 'Command fail. Return code -1'], 'O IP inicial da faixa tem que ser menor que o final.');
    if (t === 'mac' && !(V('macaddr') ?? []).length) throw new ConfigError(["attribute 'macaddr' MUST be set", 'Command fail. Return code -56'], 'Endereço do tipo MAC precisa de "set macaddr aa:bb:cc:dd:ee:ff".');
    if (t === 'fqdn' && !V('fqdn')) throw new ConfigError(["attribute 'fqdn' MUST be set", 'Command fail. Return code -56'], 'Endereço do tipo FQDN precisa de "set fqdn site.com".');
  }
  if (path === 'firewall service custom' && V('protocol') === 'TCP/UDP/SCTP' && !(V('tcp-portrange') ?? []).length && !(V('udp-portrange') ?? []).length) {
    throw new ConfigError(['Either tcp-portrange or udp-portrange must be set', 'Command fail. Return code -56'], 'Diga as portas: set tcp-portrange 8069');
  }
  if (path === 'firewall addrgrp' || path === 'firewall service group') {
    if ((V('member') ?? []).includes(key)) throw new ConfigError(['a group cannot contain itself', 'Command fail. Return code -1'], 'Um grupo não pode conter ele mesmo.');
  }
  if (path === 'firewall policy') {
    for (const f of ['srcintf', 'dstintf']) if (V(f).includes('any') && V(f).length > 1) throw new ConfigError([`any cannot be combined in ${f}`]);
  }
  if (path === 'system dhcp server') {
    const iface = cfg['system interface'].items[V('interface')];
    const ip = iface && val(SCHEMA['system interface'], iface, 'ip');
    if (!ip || ip === '0.0.0.0 0.0.0.0') throw new ConfigError(['interface has no IP address', 'Command fail. Return code -1'], 'A interface precisa ter um IP antes de ganhar DHCP.');
  }
}

/** Quem usa este objeto? (para impedir "delete" de algo em uso) */
export function usages(cfg, path, key) {
  const out = [];
  const scan = (node, holder, where) => {
    for (const [f, def] of Object.entries(node.fields)) {
      if (def.type !== 'ref' || !def.ref.includes(path)) continue;
      const v = holder.f[f];
      if (v === key || (Array.isArray(v) && v.includes(key))) out.push(`${where} (${f})`);
    }
    for (const [cname, cnode] of Object.entries(node.children ?? {})) {
      const ch = holder.c[cname];
      if (!ch) continue;
      if (cnode.kind === 'table') for (const [k, e] of entriesOf(ch)) scan(cnode, e, `${where} > ${cname} ${k}`);
      else scan(cnode, ch, `${where} > ${cname}`);
    }
  };
  for (const [p, node] of Object.entries(SCHEMA)) {
    if (node.kind === 'table') for (const [k, e] of entriesOf(cfg[p])) { if (!(p === path && k === key)) scan(node, e, `${p} ${k}`); }
    else scan(node, cfg[p], p);
  }
  return out;
}

// ---------------------------------------------------------------- formatação "show"
let BACKUP = false;
function fmtValue(def, v) {
  const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
  switch (def.type) {
    case 'string': return q(v);
    case 'password': return BACKUP ? `ENC GRT:${btoa(unescape(encodeURIComponent(v)))}` : 'ENC XXXXXXXXXXXXXXXX';
    case 'ref': return def.multi ? v.map(q).join(' ') : q(v);
    case 'enums': case 'portrange': case 'macs': return v.join(' ');
    default: return String(v);
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function formatHolder(node, holder, indent, full) {
  const pad = ' '.repeat(indent);
  const out = [];
  for (const [f, def] of Object.entries(node.fields)) {
    const v = holder.f[f];
    const eff = v === undefined ? def.default : v;
    if (eff === undefined || (Array.isArray(eff) && !eff.length)) { if (full) out.push(`${pad}set ${f} ${def.type === 'string' ? '""' : ''}`.trimEnd()); continue; }
    if (!full && (v === undefined || same(v, def.default))) continue;
    out.push(`${pad}set ${f} ${fmtValue(def, eff)}`);
  }
  for (const [cname, cnode] of Object.entries(node.children ?? {})) {
    const ch = holder.c[cname];
    const inner = cnode.kind === 'table' ? formatTable(cnode, ch, indent + 4, full) : formatHolder(cnode, ch, indent + 4, full);
    if (!inner.length && !full) continue;
    out.push(`${pad}config ${cname}`, ...inner, `${pad}end`);
  }
  return out;
}

export function formatTable(node, table, indent, full, onlyKey) {
  const pad = ' '.repeat(indent);
  const out = [];
  for (const [k, e] of entriesOf(table)) {
    if (onlyKey != null && k !== String(onlyKey)) continue;
    out.push(`${pad}edit ${node.keyType === 'int' ? k : `"${k}"`}`, ...formatHolder(node, e, indent + 4, full), `${pad}next`);
  }
  return out;
}

/** Bloco "config <path> ... end" completo. */
export function showPath(cfg, path, { full = false, key = null, skipBuiltins = true } = {}) {
  const node = SCHEMA[path];
  let body;
  if (node.kind === 'table') {
    let table = cfg[path];
    if (skipBuiltins && !full && key == null && path === 'firewall service custom') {
      table = { order: table.order.filter((k) => !(k in BUILTIN_SERVICES)), items: table.items };
    }
    body = formatTable(node, table, 4, full, key);
  } else body = formatHolder(node, cfg[path], 4, full);
  return [`config ${path}`, ...body, 'end'].join('\n');
}

export function showAll(cfg) {
  return Object.keys(SCHEMA).map((p) => showPath(cfg, p)).filter((s) => s.split('\n').length > 2).join('\n');
}

/** Arquivo de backup: a configuração inteira, com as senhas cifradas (restaurável). */
export function backupText(cfg, hostname) {
  BACKUP = true;
  try {
    const head = `#config-version=GRT60F-7.4.2-sim:opmode=0:vdom=0\n#conf_file_ver=1\n#hostname=${hostname}\n`;
    return head + showAll(cfg) + '\n';
  } finally { BACKUP = false; }
}

export { NetError, toFortiMask };
