// Linha de comando no estilo FortiOS: config / edit / set / next / end, show, get, diagnose, execute.
import { SCHEMA, CATEGORIES, APPS, SITES } from './schema.js';
import {
  ConfigError, makeEntry, putEntry, removeEntry, entriesOf, parseValue, validateEntry, usages,
  showPath, showAll, formatHolder, formatTable, rows, val,
} from './config.js';
import { intToIp, parseCidr, isIp } from './ip.js';

export const VERSION = 'Guarita OS v7.4.2-sim build2726';

export function tokenize(line) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] != null ? m[1].replace(/\\(.)/g, '$1') : m[2] ?? m[3]);
  return out;
}

/** Resolve "fire pol" → "firewall policy" (abreviações únicas, como no FortiOS). */
export function resolvePath(tokens, paths = Object.keys(SCHEMA)) {
  for (let n = Math.min(tokens.length, 3); n >= 1; n--) {
    const want = tokens.slice(0, n);
    const hits = paths.filter((p) => {
      const words = p.split(' ');
      return words.length === n && words.every((w, i) => w === want[i] || w.startsWith(want[i]));
    });
    const exact = hits.find((p) => p === want.join(' '));
    if (exact) return { path: exact, rest: tokens.slice(n) };
    if (hits.length === 1) return { path: hits[0], rest: tokens.slice(n) };
  }
  return null;
}

class CliError extends Error { constructor(msg, hint) { super(msg); this.hint = hint; } }
const fail = (msg, hint) => { throw new CliError(msg, hint); };

export class Cli {
  constructor(world, fw) {
    this.world = world;
    this.fw = fw;
    this.stack = [];
    this.debugIke = false;
  }
  get cfg() { return this.world.cfg(this.fw); }
  hostname() { return this.cfg['system global'].f.hostname ?? this.fw; }
  prompt() {
    const top = this.stack[this.stack.length - 1];
    if (!top) return `${this.hostname()} # `;
    return `${this.hostname()} (${top.label}) # `;
  }
  get depth() { return this.stack.length; }

  /** Executa uma linha. Retorna { out, error, hint }. */
  exec(line) {
    const tokens = tokenize(line.trim());
    if (!tokens.length) return { out: '' };
    try {
      const out = this.dispatch(tokens) ?? '';
      return { out, error: false };
    } catch (e) {
      if (e instanceof ConfigError || e instanceof CliError) return { out: e.message, error: true, hint: e.hint };
      throw e;
    }
  }

  /** Executa um roteiro (várias linhas). Para no primeiro erro. */
  script(text) {
    const outs = [];
    for (const raw of text.split('\n')) {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      const r = this.exec(line);
      outs.push(r);
      if (r.error) return { ok: false, line, ...r, outs };
    }
    while (this.stack.length) { const r = this.exec('end'); if (r.error) return { ok: false, line: 'end', ...r, outs }; }
    return { ok: true, outs };
  }

  dispatch(tokens) {
    const [cmd, ...args] = tokens;
    const top = this.stack[this.stack.length - 1];
    if (cmd === '?' || cmd === 'help' || cmd === 'ajuda') return this.help(top);
    if (!top) return this.topLevel(cmd, args);
    if (top.type === 'table') return this.inTable(top, cmd, args);
    return this.inHolder(top, cmd, args);
  }

  // ------------------------------------------------------------ nível raiz
  topLevel(cmd, args) {
    switch (cmd) {
      case 'config': {
        const r = resolvePath(args);
        if (!r || r.rest.length) fail(`command parse error before '${args[0] ?? ''}'\nCommand fail. Return code -61`, `Caminho desconhecido. Exemplos: config firewall policy · config system interface · config firewall address`);
        const node = SCHEMA[r.path];
        this.stack.push(node.kind === 'table'
          ? { type: 'table', node, path: r.path, table: this.cfg[r.path], root: true, label: r.path.split(' ').pop() }
          : { type: 'object', node, path: r.path, holder: structuredClone(this.cfg[r.path]), root: true, label: r.path.split(' ').pop() });
        return '';
      }
      case 'show': {
        if (args[0] === 'full-configuration') {
          const r = resolvePath(args.slice(1));
          if (!r) return showAll(this.cfg);
          return showPath(this.cfg, r.path, { full: true, key: r.rest[0] ?? null });
        }
        if (!args.length) return showAll(this.cfg);
        const r = resolvePath(args);
        if (!r) fail(`command parse error before '${args[0]}'\nCommand fail. Return code -61`, 'Ex.: show firewall policy · show firewall address · show system interface port2');
        if (r.rest[0] != null && SCHEMA[r.path].kind === 'table' && !(r.rest[0] in this.cfg[r.path].items)) fail('entry not found in datasource', `Não existe "${r.rest[0]}" em ${r.path}.`);
        return showPath(this.cfg, r.path, { key: r.rest[0] ?? null });
      }
      case 'get': return this.get(args);
      case 'execute': return this.execute(args);
      case 'diagnose': case 'diag': return this.diagnose(args);
      case 'end': case 'next': return '';
      default:
        fail(`Unknown action 0\nCommand fail. Return code -1`, `Comando "${cmd}" não existe aqui. Comece com: config, show, get, execute ou diagnose. Digite "ajuda".`);
    }
  }

  // ------------------------------------------------------------ dentro de uma tabela
  inTable(f, cmd, args) {
    const keyOf = (k) => {
      if (k == null) fail(`command parse error before '${cmd}'\nCommand fail. Return code -61`, `Use: ${cmd} <nome ou número>`);
      if (f.node.keyType === 'int' && !/^\d+$/.test(k)) fail(`value parse error before '${k}'\nCommand fail. Return code -1`, 'Esta tabela usa números como chave (ex.: edit 1). Use "edit 0" para o próximo número livre.');
      if (f.node.keyType === 'string' && k.length > (f.node.maxKey ?? 79)) fail('name too long', `O nome pode ter no máximo ${f.node.maxKey ?? 79} caracteres.`);
      return String(k);
    };
    switch (cmd) {
      case 'edit': {
        let key = keyOf(args[0]);
        if (f.node.keyType === 'int' && key === '0') key = String(Math.max(0, ...f.table.order.map(Number)) + 1);
        const exists = key in f.table.items;
        if (f.root && f.path === 'system interface' && !exists && !/^[a-zA-Z][\w.-]*$/.test(key)) fail('invalid name', 'Nome de interface: letras, números, ponto, hífen ou _.');
        const entry = exists ? structuredClone(f.table.items[key]) : makeEntry(f.node);
        this.stack.push({ type: 'entry', node: f.node, path: f.path, root: f.root, table: f.table, key, holder: entry, isNew: !exists, label: key });
        return exists ? '' : `new entry '${key}' added`;
      }
      case 'delete': {
        const key = keyOf(args[0]);
        if (!(key in f.table.items)) fail('entry not found in datasource\nCommand fail. Return code -3', `"${key}" não existe.`);
        if (f.root) this.checkDelete(f.path, key);
        removeEntry(f.table, key);
        if (f.root && f.path === 'vpn ipsec phase1-interface') removeEntry(this.cfg['system interface'], key);
        this.world.touch();
        return '';
      }
      case 'purge': {
        for (const k of [...f.table.order]) { try { if (f.root) this.checkDelete(f.path, k); removeEntry(f.table, k); } catch { /* em uso / embutido */ } }
        this.world.touch();
        return '';
      }
      case 'move': {
        const [a, where, b] = args;
        if (!['before', 'after'].includes(where) || !(a in f.table.items) || !(b in f.table.items)) fail('command parse error\nCommand fail. Return code -61', 'Use: move <id> before|after <id>   (ex.: move 5 before 1)');
        f.table.order = f.table.order.filter((k) => k !== a);
        const i = f.table.order.indexOf(b);
        f.table.order.splice(where === 'before' ? i : i + 1, 0, a);
        this.world.touch();
        return '';
      }
      case 'rename': {
        const [a, to, b] = args;
        if (to !== 'to' || !(a in f.table.items) || !b) fail('command parse error\nCommand fail. Return code -61', 'Use: rename <antigo> to <novo>');
        if (b in f.table.items) fail('entry already exists', `"${b}" já existe.`);
        if (f.root && usages(this.cfg, f.path, a).length) fail('The entry is used by other entries\nCommand fail. Return code -23', 'Não dá para renomear algo que está em uso por outra configuração.');
        f.table.items[b] = f.table.items[a];
        delete f.table.items[a];
        f.table.order = f.table.order.map((k) => (k === a ? b : k));
        this.world.touch();
        return '';
      }
      case 'clone': {
        const [a, to, b] = args;
        if (to !== 'to' || !(a in f.table.items) || !b) fail('command parse error', 'Use: clone <origem> to <novo>');
        putEntry(f.table, b, structuredClone(f.table.items[a]));
        this.world.touch();
        return '';
      }
      case 'show': case 'get': {
        const k = args[0];
        if (k != null && !(k in f.table.items)) fail('entry not found in datasource', `Não existe "${k}".`);
        return [`config ${f.path.split(' ').length && f.root ? f.path : f.label}`, ...formatTable(f.node, f.table, 4, cmd === 'get', k ?? null), 'end'].join('\n');
      }
      case 'end': this.stack.pop(); return '';
      case 'next': return '';
      case 'abort': this.stack.pop(); return '';
      case 'set': case 'unset': fail(`command parse error before '${cmd}'\nCommand fail. Return code -61`, `Você está dentro de "${f.label}" mas ainda não escolheu qual item. Antes do set, use "edit <nome/número>".`);
      // eslint-disable-next-line no-fallthrough
      default: fail(`command parse error before '${cmd}'\nCommand fail. Return code -61`, 'Aqui valem: edit, delete, move, rename, clone, show, end. Digite "?".');
    }
  }

  checkDelete(path, key) {
    if (path === 'system interface' && val(SCHEMA[path], this.cfg[path].items[key], 'type') === 'physical') fail('physical interface cannot be deleted\nCommand fail. Return code -1', 'Portas físicas não podem ser apagadas (dá para mudar o IP ou desligar com "set status down").');
    if (path === 'system interface' && val(SCHEMA[path], this.cfg[path].items[key], 'type') === 'tunnel') fail('tunnel interface is managed by vpn ipsec phase1-interface', 'Apague a fase 1 do túnel em vez da interface.');
    if (path === 'firewall address' && key === 'all') fail('cannot delete built-in object', '"all" é embutido.');
    const used = usages(this.cfg, path, key);
    if (path === 'vpn ipsec phase1-interface') used.push(...usages(this.cfg, 'system interface', key));
    if (used.length) fail(`The entry is used by other ${used.length} entries\nCommand fail. Return code -23`, `"${key}" está em uso por: ${used.slice(0, 4).join('; ')}. Remova o uso primeiro.`);
  }

  // ------------------------------------------------------------ dentro de um item/objeto
  inHolder(f, cmd, args) {
    const node = f.node;
    switch (cmd) {
      case 'set': case 'select': case 'append': case 'unset': case 'unselect': {
        const [field, ...vals] = args;
        if (!field) fail(`command parse error before '${cmd}'\nCommand fail. Return code -61`, 'Use: set <campo> <valor>. Digite "?" para ver os campos.');
        const def = node.fields[field];
        if (!def) {
          const near = Object.keys(node.fields).filter((k) => k.startsWith(field.slice(0, 3)));
          fail(`command parse error before '${field}'\nCommand fail. Return code -61`, `O campo "${field}" não existe aqui.${near.length ? ` Você quis dizer: ${near.join(', ')}?` : ''} Digite "?".`);
        }
        if (cmd === 'unset') { delete f.holder.f[field]; return ''; }
        if (cmd === 'unselect') {
          const cur = val(node, f.holder, field) ?? [];
          f.holder.f[field] = cur.filter((x) => !vals.includes(x));
          return '';
        }
        let v = parseValue(this.cfg, def, vals, field);
        if (cmd === 'append') {
          if (!Array.isArray(v)) fail('append only works on list attributes', 'append serve para listas (ex.: append srcaddr "outro").');
          v = [...new Set([...(val(node, f.holder, field) ?? []).filter((x) => x !== 'any' && x !== 'all'), ...v])];
        }
        f.holder.f[field] = v;
        return '';
      }
      case 'config': {
        const name = args.join(' ');
        const child = node.children?.[name];
        if (!child) fail(`command parse error before '${name}'\nCommand fail. Return code -61`, node.children ? `Aqui dentro existem: ${Object.keys(node.children).join(', ')}` : 'Este item não tem sub-configurações.');
        this.stack.push(child.kind === 'table'
          ? { type: 'table', node: child, path: name, table: f.holder.c[name], root: false, label: name }
          : { type: 'object', node: child, path: name, holder: f.holder.c[name], root: false, label: name, inPlace: true });
        return '';
      }
      case 'show': case 'get': {
        if (cmd === 'get' && f.type === 'entry') {
          const w = Math.max(...Object.keys(node.fields).map((k) => k.length));
          return Object.keys(node.fields).map((k) => {
            const v = val(node, f.holder, k);
            const txt = v == null ? '' : Array.isArray(v) ? v.map((x) => (node.fields[k].type === 'ref' ? `"${x}"` : x)).join(' ') : node.fields[k].type === 'password' ? 'ENC ********' : v;
            return `${k.padEnd(w)} : ${txt}`;
          }).join('\n');
        }
        if (f.type === 'entry') {
          const kq = f.node.keyType === 'int' ? f.key : `"${f.key}"`;
          return [`config ${f.root ? f.path : f.path}`, `    edit ${kq}`, ...formatHolder(node, f.holder, 8, cmd === 'get'), '    next', 'end'].join('\n');
        }
        return [`config ${f.path}`, ...formatHolder(node, f.holder, 4, cmd === 'get'), 'end'].join('\n');
      }
      case 'next': {
        if (f.type !== 'entry') fail('command parse error before \'next\'', '"next" serve para salvar um item (depois de edit). Aqui use "end".');
        this.commit(f);
        this.stack.pop();
        return '';
      }
      case 'end': {
        if (f.type === 'entry') { this.commit(f); this.stack.pop(); this.stack.pop(); return ''; }
        // objeto
        if (f.root) { validateEntry(this.cfg, f.path, null, f.holder); this.cfg[f.path] = f.holder; this.world.touch(); }
        this.stack.pop();
        return '';
      }
      case 'abort': {
        this.stack.pop();
        if (f.type === 'entry') this.stack.pop();
        return '';
      }
      case 'edit': fail(`command parse error before 'edit'\nCommand fail. Return code -61`, `Você ainda está editando "${f.label}". Digite "next" para salvar este antes de editar outro.`);
      // eslint-disable-next-line no-fallthrough
      default: fail(`command parse error before '${cmd}'\nCommand fail. Return code -61`, 'Aqui valem: set, unset, append, show, get, config, next, end, abort. Digite "?" para ver os campos.');
    }
  }

  commit(f) {
    if (f.root) validateEntry(this.cfg, f.path, f.key, f.holder);
    putEntry(f.table, f.key, f.holder);
    if (f.root && f.path === 'vpn ipsec phase1-interface') {
      const ifs = this.cfg['system interface'];
      const e = ifs.items[f.key] ?? makeEntry(SCHEMA['system interface']);
      e.f.type = 'tunnel';
      e.f.interface = f.holder.f.interface;
      putEntry(ifs, f.key, e);
    }
    this.world.touch();
  }

  // ------------------------------------------------------------ get / execute / diagnose
  get(args) {
    const a = args.join(' ');
    if (/^sys(tem)? stat/.test(a)) {
      const cfg = this.cfg;
      return [
        `Version: ${VERSION}`, `Serial-Number: GRT60F${this.fw === 'FW-MATRIZ' ? '0000000001' : '0000000002'}`,
        `Hostname: ${this.hostname()}`, 'Operation Mode: NAT', 'Current virtual domain: root',
        `Firewall policies: ${cfg['firewall policy'].order.length}`, `System time: ${new Date(this.world.clock).toISOString().replace('T', ' ').slice(0, 19)} (America/Sao_Paulo)`,
      ].join('\n');
    }
    if (/^router info routing-table/.test(a)) {
      const lines = ['Codes: K - kernel, C - connected, S - static, R - RIP, B - BGP, O - OSPF,', '       * - candidate default', ''];
      const rs = this.world.routes(this.fw).sort((x, y) => (x.kind === 'S' && x.dst.prefix === 0 ? -1 : 0) - (y.kind === 'S' && y.dst.prefix === 0 ? -1 : 0) || x.dst.network - y.dst.network);
      for (const r of rs) {
        if (r.active === false) continue;
        if (r.kind === 'C') lines.push(`C       ${r.dstText} is directly connected, ${r.device}`);
        else lines.push(`S${r.dst.prefix === 0 ? '*' : ' '}      ${r.dstText} [${r.distance}/0] ${r.gateway ? `via ${r.gateway}, ` : 'is directly connected, '}${r.device}`);
      }
      if (lines.length === 3) lines.push('(tabela vazia — o firewall não conhece nenhuma rede)');
      return lines.join('\n');
    }
    if (/^sys(tem)? arp/.test(a)) {
      const lines = ['Address           Age(min)   Hardware Addr      Interface'];
      for (const h of this.world.hosts.filter((x) => x.fw === this.fw)) {
        const n = this.world.hostNet(h);
        if (!n.ip || n.via === 'apipa') continue;
        lines.push(`${n.ip.padEnd(18)}0          ${h.mac}  ${n.iface}`);
      }
      return lines.join('\n');
    }
    if (/^sys(tem)? int/.test(a)) {
      return this.world.interfaces(this.fw).map((i) =>
        `== [ ${i.name} ]\nname: ${i.name}   mode: static    ip: ${i.ip}   status: ${i.status}    type: ${i.type}${i.vlanid ? `   vlanid: ${i.vlanid}   interface: ${i.interface}` : ''}${i.role !== 'undefined' ? `   role: ${i.role}` : ''}`).join('\n');
    }
    if (/^vpn ipsec tunnel summary/.test(a)) {
      const ts = rows(this.cfg, 'vpn ipsec phase1-interface');
      if (!ts.length) return '(nenhum túnel configurado)';
      return ts.map((p) => { const t = this.world.tunnelState(this.fw, p.key); return `'${p.key}' ${p['remote-gw']}:0  selectors(total,up): ${t.phase2?.length ?? 0}/${t.phase2?.filter((x) => x.up).length ?? 0}  rx(pkt,err): 0/0  tx(pkt,err): 0/0`; }).join('\n');
    }
    // "get" de um caminho de config, como no FortiOS
    const r = resolvePath(args);
    if (r) return showPath(this.cfg, r.path, { full: true, key: r.rest[0] ?? null });
    fail(`command parse error before '${args[0] ?? ''}'\nCommand fail. Return code -61`, 'Experimente: get system status · get router info routing-table all · get system arp · get system interface');
  }

  execute(args) {
    const [sub, ...rest] = args;
    if (sub === 'ping') {
      const target = rest[0];
      if (!target) fail('command parse error', 'Use: execute ping <ip>');
      const r = this.pingFromFw(target);
      return r;
    }
    if (sub === 'backup' && rest[0] === 'config') {
      return `Please wait...\nBackup da configuração de ${this.hostname()} concluído (no laboratório o arquivo fica disponível em admin ▾ › Configuration › Backup).\nSend config file to ${rest[1] ?? 'tftp'} server OK.`;
    }
    if (sub === 'dhcp' && rest[0] === 'lease-list') {
      const out = [];
      for (const i of this.world.interfaces(this.fw)) {
        const leases = this.world.dhcpLeases(this.fw, i.name);
        if (!this.world.dhcpServerFor(this.fw, i.name)) continue;
        if (rest[1] && rest[1] !== i.name) continue;
        out.push(i.name, '  IP                MAC-Address         Hostname            Expiry');
        for (const l of leases) out.push(`  ${l.ip.padEnd(18)}${l.mac.padEnd(20)}${l.host.padEnd(20)}${l.reserved ? 'reservado' : 'Thu Dec 11 08:00:00 2026'}`);
        if (!leases.length) out.push('  (nenhum empréstimo)');
      }
      return out.join('\n') || '(nenhum servidor DHCP configurado)';
    }
    fail(`command parse error before '${sub ?? ''}'\nCommand fail. Return code -61`, 'Experimente: execute ping 8.8.8.8 · execute dhcp lease-list · execute backup config tftp');
  }

  pingFromFw(target) {
    const w = this.world;
    let ip = target;
    if (!isIp(target)) {
      if (SITES[target]) ip = SITES[target].ip;
      else { const h = w.host(target); if (h) ip = w.hostNet(h).ip; }
    }
    if (!ip || !isIp(ip)) fail('Unable to resolve hostname.', 'Use um IP, um site da lista ou o nome de um equipamento.');
    const r = w.lookup(this.fw, ip);
    const head = `PING ${ip} (${ip}): 56 data bytes`;
    const lost = [head, '', `--- ${ip} ping statistics ---`, '5 packets transmitted, 0 packets received, 100% packet loss'].join('\n');
    if (!r) return lost + '\n(sem rota para o destino)';
    const outI = w.iface(this.fw, r.device);
    let ok = false;
    if (outI.type === 'tunnel') ok = false; // tráfego local não usa o túnel sem source-ip
    else if (r.kind === 'C') ok = !!w.hostAt(this.fw, r.device, ip);
    else ok = !!Object.values(SITES).find((s) => s.ip === ip) || ['8.8.8.8', '1.1.1.1'].includes(ip) || Object.keys(w.fws).some((f) => f !== this.fw && w.interfaces(f).some((i) => i.addr === ip && (i.allowaccess ?? []).includes('ping')));
    if (!ok) return lost;
    const lines = [head];
    for (let i = 0; i < 5; i++) lines.push(`64 bytes from ${ip}: icmp_seq=${i} ttl=${r.kind === 'C' ? 128 : 117} time=${(r.kind === 'C' ? 0.4 : 12.3) + i * 0.1} ms`);
    lines.push('', `--- ${ip} ping statistics ---`, '5 packets transmitted, 5 packets received, 0% packet loss');
    return lines.join('\n');
  }

  diagnose(args) {
    const a = args.join(' ');
    if (/^vpn ike gateway list/.test(a) || /^vpn tunnel list/.test(a)) {
      const ts = rows(this.cfg, 'vpn ipsec phase1-interface');
      if (!ts.length) return '(nenhum túnel configurado)';
      return ts.map((p) => {
        const t = this.world.tunnelState(this.fw, p.key);
        const myIp = this.world.iface(this.fw, p.interface)?.addr ?? '0.0.0.0';
        return [
          'vd: root/0', `name: ${p.key}`, `version: ${p['ike-version']}`, `interface: ${p.interface}`,
          `addr: ${myIp}:500 -> ${p['remote-gw']}:500`,
          `IKE SA: created 1/1  established ${t.phase1Up ? '1/1' : '0/0'}`,
          `IPsec SA: created ${t.phase2?.length ?? 0}/${t.phase2?.length ?? 0}  established ${t.phase2?.filter((x) => x.up).length ?? 0}/${t.phase2?.length ?? 0}`,
          `status: ${t.up ? 'UP' : 'DOWN'}${t.up ? '' : `  (motivo: ${t.error})`}`,
        ].join('\n');
      }).join('\n\n');
    }
    if (/^debug app(lication)? ike/.test(a)) { this.debugIke = true; return ''; }
    if (/^debug enable/.test(a)) {
      if (!this.debugIke) return '';
      const ts = rows(this.cfg, 'vpn ipsec phase1-interface');
      return ts.map((p) => this.world.negotiate(this.fw, p.key).log.join('\n')).join('\n') || '(nenhum túnel configurado)';
    }
    if (/^debug (disable|reset)/.test(a)) { this.debugIke = false; return ''; }
    if (/^debug flow/.test(a)) {
      // atalho didático: diagnose debug flow <origem> <destino> [tcp|udp|icmp] [porta]
      const [, , from, to, proto = 'tcp', port = '443'] = args;
      if (!from || !to) fail('command parse error', 'Atalho do laboratório: diagnose debug flow <host-origem> <destino> [tcp|udp|icmp] [porta]\nEx.: diagnose debug flow pc-joao youtube.com tcp 443');
      const r = this.world.trace({ from, to, proto, port: Number(port) });
      return [...r.debug, '', `>>> ${r.ok ? 'OK' : 'FALHOU'}: ${r.verdict}`].join('\n');
    }
    fail(`command parse error before '${args[0] ?? ''}'\nCommand fail. Return code -61`, 'Experimente: diagnose vpn ike gateway list · diagnose debug application ike -1 + diagnose debug enable · diagnose debug flow <host> <destino> tcp 443');
  }

  help(top) {
    if (!top) {
      return [
        'config <caminho>        entrar numa seção (ex.: config firewall policy)',
        'show [caminho]          mostrar a configuração (só o que foi alterado)',
        'show full-configuration mostrar tudo, inclusive valores padrão',
        'get system status | get router info routing-table all | get system arp | get system interface',
        'execute ping <ip> | execute dhcp lease-list',
        'diagnose vpn ike gateway list | diagnose debug application ike -1 + diagnose debug enable',
        'diagnose debug flow <host> <destino> [tcp|udp|icmp] [porta]   (atalho didático)',
        '',
        'Seções: ' + Object.keys(SCHEMA).join(' · '),
      ].join('\n');
    }
    if (top.type === 'table') return 'edit <chave>  delete <chave>  move <a> before|after <b>  rename <a> to <b>  clone <a> to <b>  show  end';
    const fields = Object.entries(top.node.fields).map(([k, d]) => `  ${k.padEnd(20)} ${d.help ?? ''}${d.type === 'enum' || d.type === 'enums' ? ` [${d.options.length > 12 ? d.options.slice(0, 12).join('|') + '|…' : d.options.join('|')}]` : ''}`);
    if (top.node.fields.category && top.label === 'filters' || (top.path === 'filters')) fields.push('', 'Categorias: ' + Object.entries(CATEGORIES).map(([k, v]) => `${k}=${v}`).join(', '));
    if (top.node.fields.application) fields.push('', 'Aplicações: ' + Object.keys(APPS).join(', '));
    const ch = Object.keys(top.node.children ?? {});
    return ['set <campo> <valor> | unset <campo> | append <campo> <valor> | show | get | next | end | abort', '', 'Campos:', ...fields, ...(ch.length ? ['', `Sub-seções (config …): ${ch.join(', ')}`] : [])].join('\n');
  }

  /** Sugestões para o Tab do terminal. */
  complete(line) {
    const tokens = tokenize(line);
    const endsSpace = /\s$/.test(line);
    const cur = endsSpace ? '' : tokens.pop() ?? '';
    const top = this.stack[this.stack.length - 1];
    let cands = [];
    if (!top) {
      if (!tokens.length) cands = ['config', 'show', 'get', 'execute', 'diagnose'];
      else if (['config', 'show'].includes(tokens[0])) {
        const sofar = tokens.slice(1);
        cands = [...new Set(Object.keys(SCHEMA).map((p) => p.split(' ')).filter((w) => sofar.every((t, i) => w[i] === t)).map((w) => w[sofar.length]).filter(Boolean))];
      }
    } else if (top.type === 'table') {
      if (!tokens.length) cands = ['edit', 'delete', 'move', 'rename', 'show', 'end'];
      else if (['edit', 'delete'].includes(tokens[0])) cands = top.table.order.map((k) => (/\s/.test(k) ? `"${k}"` : k));
    } else {
      if (!tokens.length) cands = ['set', 'unset', 'append', 'show', 'get', 'next', 'end', 'config'];
      else if (['set', 'unset', 'append'].includes(tokens[0]) && tokens.length === 1) cands = Object.keys(top.node.fields);
      else if (tokens[0] === 'config') cands = Object.keys(top.node.children ?? {});
      else if (['set', 'append'].includes(tokens[0])) {
        const def = top.node.fields[tokens[1]];
        if (def?.type === 'enum' || def?.type === 'enums') cands = def.options;
        else if (def?.type === 'ref') cands = [...(def.extra ?? []), ...def.ref.flatMap((p) => this.cfg[p].order)].map((k) => (/\s/.test(k) ? `"${k}"` : k));
      }
    }
    return cands.filter((c) => c.startsWith(cur));
  }
}

export { CliError };
// (formatação de IP usada por consumidores)
export { intToIp, parseCidr };
