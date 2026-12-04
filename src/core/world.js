// O "mundo" do laboratório: firewalls, computadores, internet. Aqui moram DHCP, roteamento,
// a busca de políticas, os perfis de segurança, a VPN IPsec e o rastreio de pacotes.
import { SCHEMA, SITES, DNS_SERVERS, APPS, CATEGORIES } from './schema.js';
import { newConfig, rows, row, val, entriesOf } from './config.js';
import { Cli } from './cli.js';
import { parseCidr, ipToInt, intToIp, inSubnet, isIp, isPrivate, normalizeMac } from './ip.js';

const IF = SCHEMA['system interface'];
const nulo = (ip) => !ip || ip === '0.0.0.0 0.0.0.0';

export class World {
  constructor() {
    this.fws = {};      // nome → { name, site, cfg }
    this.hosts = [];    // computadores, impressoras, servidores
    this.logs = [];     // logs de tráfego de todos os firewalls
    this.traceSeq = 0;
    this.clock = Date.UTC(2026, 11, 4, 11, 0, 0);
  }

  addFirewall(name, site) {
    this.fws[name] = { name, site, cfg: newConfig(name) };
    return this.fws[name];
  }
  cfg(fw) { return this.fws[fw].cfg; }

  toJSON() { return { fws: this.fws, hosts: this.hosts, logs: this.logs.slice(-300), traceSeq: this.traceSeq, clock: this.clock }; }
  static fromJSON(o) { const w = new World(); Object.assign(w, structuredClone(o)); return w; }
  clone() { return World.fromJSON(this.toJSON()); }

  /** Restaura um arquivo de backup num firewall (tudo ou nada). */
  restore(fw, text) {
    const trial = this.clone();
    const host = /#hostname=(.+)/.exec(text)?.[1]?.trim() ?? fw;
    trial.fws[fw].cfg = newConfig(host);
    const cli = new Cli(trial, fw);
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const r = cli.exec(line);
      if (r.error) return { ok: false, line, out: r.out, hint: r.hint };
    }
    while (cli.depth) cli.exec('end');
    this.fws[fw].cfg = trial.fws[fw].cfg;
    this.touch();
    return { ok: true };
  }

  // ------------------------------------------------------------ interfaces e endereços
  interfaces(fw) {
    return rows(this.cfg(fw), 'system interface').map((r) => {
      const c = nulo(r.ip) ? null : parseCidr(r.ip);
      return { ...r, name: r.key, cidr: c, addr: c ? intToIp(c.ip) : null, net: c ? `${intToIp(c.network)}/${c.prefix}` : null };
    });
  }
  iface(fw, name) { return this.interfaces(fw).find((i) => i.name === name); }

  /** Interface do firewall à qual o host está ligado (considerando a VLAN). */
  hostSegment(h) {
    if (!this.fws[h.fw]) return null;
    const list = this.interfaces(h.fw);
    const i = h.vlan
      ? list.find((x) => x.type === 'vlan' && x.interface === h.port && x.vlanid === h.vlan)
      : list.find((x) => x.name === h.port && x.type === 'physical');
    if (!i) return null;
    const parent = h.vlan ? list.find((x) => x.name === h.port) : i;
    if (i.status === 'down' || parent?.status === 'down') return null;
    return i;
  }

  dhcpServerFor(fw, ifaceName) {
    return rows(this.cfg(fw), 'system dhcp server').find((s) => s.interface === ifaceName && s.status === 'enable');
  }

  /** Configuração de rede que o host conseguiu: { ip, prefix, gw, dns, via, iface, reason } */
  hostNet(h) {
    if (!h.fw) { const c = parseCidr(h.addr); return { ip: intToIp(c.ip), prefix: c.prefix, gw: null, dns: '8.8.8.8', via: 'internet', iface: null }; }
    const seg = this.hostSegment(h);
    if (!seg) return { ip: null, via: null, reason: h.vlan ? `não existe a VLAN ${h.vlan} na ${h.port} do ${h.fw} (ou está desligada)` : `a porta ${h.port} do ${h.fw} não está configurada/ligada` };
    if (h.addr !== 'dhcp') {
      const c = parseCidr(h.addr);
      return { ip: intToIp(c.ip), prefix: c.prefix, gw: h.gw, dns: h.dns ?? '8.8.8.8', via: 'static', iface: seg.name };
    }
    const srv = this.dhcpServerFor(h.fw, seg.name);
    const apipa = () => ({ ip: `169.254.${(parseInt(h.mac.slice(-5, -3), 16) % 254) + 1}.${(parseInt(h.mac.slice(-2), 16) % 254) + 1}`, prefix: 16, gw: null, dns: null, via: 'apipa', iface: seg.name, reason: 'nenhum servidor DHCP respondeu — o Windows inventou um IP 169.254.x.x (APIPA)' });
    if (!srv || !seg.cidr) return apipa();
    const lease = this.dhcpLeases(h.fw, seg.name).find((l) => l.host === h.name);
    if (!lease) return { ...apipa(), reason: 'o DHCP ficou sem IPs livres na faixa (ou a faixa está fora da rede)' };
    return {
      ip: lease.ip, prefix: seg.cidr.prefix, gw: srv['default-gateway'] ?? seg.addr, dns: srv['dns-server1'] ?? '8.8.8.8',
      via: lease.reserved ? 'reserva' : 'dhcp', iface: seg.name,
    };
  }

  /** Empréstimos do DHCP numa interface, em ordem determinística. */
  dhcpLeases(fw, ifaceName) {
    const seg = this.iface(fw, ifaceName);
    const srv = this.dhcpServerFor(fw, ifaceName);
    if (!seg?.cidr || !srv) return [];
    const resv = entriesOf(srv._e.c['reserved-address']).map(([, e]) => ({ ip: e.f.ip, mac: e.f.mac }));
    const ranges = entriesOf(srv._e.c['ip-range']).map(([, e]) => [ipToInt(e.f['start-ip'] ?? '0.0.0.0'), ipToInt(e.f['end-ip'] ?? '0.0.0.0')]);
    if (!ranges.length) ranges.push([seg.cidr.network + 1, seg.cidr.broadcast - 1]);
    const clients = this.hosts.filter((h) => h.fw === fw && h.addr === 'dhcp' && this.hostSegment(h)?.name === ifaceName);
    const statics = new Set(this.hosts.filter((h) => h.fw === fw && h.addr !== 'dhcp').map((h) => intToIp(parseCidr(h.addr).ip)));
    const used = new Set([seg.addr, ...resv.map((r) => r.ip), ...statics]);
    const leases = [];
    for (const h of clients) {
      const r = resv.find((x) => x.mac === normalizeMac(h.mac));
      if (r && inSubnet(r.ip, seg.cidr)) { leases.push({ host: h.name, mac: h.mac, ip: r.ip, reserved: true }); continue; }
      let got = null;
      for (const [a, b] of ranges) {
        for (let n = a; n <= b && !got; n++) {
          if (!inSubnet(n, seg.cidr) || n === seg.cidr.network || n === seg.cidr.broadcast) continue;
          if (!used.has(intToIp(n))) got = intToIp(n);
        }
        if (got) break;
      }
      if (got) { used.add(got); leases.push({ host: h.name, mac: h.mac, ip: got, reserved: false }); }
    }
    return leases;
  }

  /** Host (do firewall fw) que está no segmento iface com aquele IP. */
  hostAt(fw, ifaceName, ip) {
    return this.hosts.find((h) => h.fw === fw && this.hostNet(h).iface === ifaceName && this.hostNet(h).ip === ip);
  }
  host(name) { return this.hosts.find((h) => h.name === name); }

  // ------------------------------------------------------------ roteamento
  routes(fw, { noTunnel = false } = {}) {
    const out = [];
    for (const i of this.interfaces(fw)) {
      if (i.cidr && i.status === 'up') out.push({ kind: 'C', dst: parseCidr(i.net), dstText: i.net, device: i.name, gateway: null, distance: 0 });
    }
    for (const r of rows(this.cfg(fw), 'router static')) {
      if (r.status !== 'enable' || !r.device) continue;
      const dev = this.iface(fw, r.device);
      if (!dev || dev.status !== 'up') continue;
      let active = true;
      if (dev.type === 'tunnel') { if (noTunnel) continue; active = this.tunnelState(fw, dev.name).up; }
      const c = parseCidr(r.dst);
      out.push({ kind: 'S', dst: c, dstText: `${intToIp(c.network)}/${c.prefix}`, device: r.device, gateway: r.gateway === '0.0.0.0' ? null : r.gateway, distance: r.distance, id: r.key, active });
    }
    return out;
  }

  /** Melhor rota (prefixo mais longo, depois menor distância). */
  lookup(fw, ip, opts) {
    const n = ipToInt(ip);
    let best = null;
    for (const r of this.routes(fw, opts)) {
      if (r.active === false || !inSubnet(n, r.dst)) continue;
      if (!best || r.dst.prefix > best.dst.prefix || (r.dst.prefix === best.dst.prefix && r.distance < best.distance)) best = r;
    }
    return best;
  }

  wanIp(fw) {
    const def = this.lookup(fw, '8.8.8.8');
    const i = def && this.iface(fw, def.device);
    return i?.addr ?? null;
  }

  // ------------------------------------------------------------ objetos
  addrMatch(fw, names, ip, ctx = {}) {
    const cfg = this.cfg(fw);
    const seen = new Set();
    const test = (name) => {
      if (name === 'all') return true;
      if (seen.has(name)) return false;
      seen.add(name);
      const a = row(cfg, 'firewall address', name);
      if (a) {
        if (a.type === 'ipmask') return inSubnet(ip, a.subnet);
        if (a.type === 'iprange') { const n = ipToInt(ip); return n >= ipToInt(a['start-ip']) && n <= ipToInt(a['end-ip']); }
        if (a.type === 'mac') return !!ctx.mac && (a.macaddr ?? []).includes(normalizeMac(ctx.mac));
        if (a.type === 'fqdn') { const s = SITES[a.fqdn]; return (s && s.ip === ip) || ctx.domain === a.fqdn; }
        return false;
      }
      const g = row(cfg, 'firewall addrgrp', name);
      if (g) return (g.member ?? []).some(test);
      return !!ctx.vip && ctx.vip === name && !!row(cfg, 'firewall vip', name);
    };
    return names.some(test);
  }

  /** Virtual IP que casa com o pacote chegando pela interface inIf (DNAT). */
  vipFor(fw, inIf, pkt) {
    for (const v of rows(this.cfg(fw), 'firewall vip')) {
      if (v.extip !== pkt.dst || !(v.extintf === 'any' || v.extintf === inIf || !v.extintf)) continue;
      if (v.portforward === 'enable') {
        if (pkt.proto !== v.protocol) continue;
        const [a, b = a] = String((v.extport ?? [])[0] ?? '').split('-').map(Number);
        if (!(pkt.port >= a && pkt.port <= b)) continue;
      }
      return v;
    }
    return null;
  }

  svcMatch(fw, names, pkt) {
    const cfg = this.cfg(fw);
    const inRange = (list, port) => (list ?? []).some((r) => { const [a, b = a] = r.split('-').map(Number); return port >= a && port <= b; });
    const test = (name, depth = 0) => {
      if (depth > 8) return false;
      const s = row(cfg, 'firewall service custom', name);
      if (s) {
        if (s.protocol === 'IP') return true;
        if (s.protocol === 'ICMP') return pkt.proto === 'icmp';
        if (pkt.proto === 'tcp') return inRange(s['tcp-portrange'], pkt.port);
        if (pkt.proto === 'udp') return inRange(s['udp-portrange'], pkt.port);
        return false;
      }
      const g = row(cfg, 'firewall service group', name);
      return !!g && (g.member ?? []).some((m) => test(m, depth + 1));
    };
    return names.some((n) => test(n));
  }

  /** Primeira política que casa (de cima para baixo). Também explica por que as anteriores não casaram. */
  findPolicy(fw, pkt, inIf, outIf) {
    const skipped = [];
    for (const p of rows(this.cfg(fw), 'firewall policy')) {
      const why = [];
      if (p.status !== 'enable') why.push('está desativada');
      if (!(p.srcintf ?? []).some((i) => i === 'any' || i === inIf)) why.push(`entrada é ${inIf}, a regra espera ${(p.srcintf ?? []).join('/')}`);
      if (!(p.dstintf ?? []).some((i) => i === 'any' || i === outIf)) why.push(`saída é ${outIf}, a regra espera ${(p.dstintf ?? []).join('/')}`);
      if (!this.addrMatch(fw, p.srcaddr ?? [], pkt.src, { mac: pkt.mac })) why.push(`origem ${pkt.src} não está em ${(p.srcaddr ?? []).join(', ')}`);
      if (!this.addrMatch(fw, p.dstaddr ?? [], pkt.dst, { domain: pkt.domain, vip: pkt.vip })) why.push(`destino ${pkt.dst} não está em ${(p.dstaddr ?? []).join(', ')}`);
      if (!this.svcMatch(fw, p.service ?? [], pkt)) why.push(`serviço ${pktSvc(pkt)} não está em ${(p.service ?? []).join(', ')}`);
      if (!why.length) return { policy: p, skipped };
      skipped.push({ id: p.key, name: p.name, why });
    }
    return { policy: null, skipped };
  }

  /** Perfis de segurança: filtro web e controle de aplicação. */
  utm(fw, policy, pkt) {
    if (policy['utm-status'] !== 'enable') return null;
    const cfg = this.cfg(fw);
    const site = pkt.domain && SITES[pkt.domain];
    if (policy['webfilter-profile'] && pkt.domain && pkt.proto === 'tcp' && [80, 443].includes(pkt.port)) {
      const prof = cfg['webfilter profile'].items[policy['webfilter-profile']];
      if (prof) {
        const tableId = prof.c.web.f['urlfilter-table'];
        const ut = tableId && cfg['webfilter urlfilter'].items[tableId];
        let exempt = false;
        if (ut) {
          for (const [id, e] of entriesOf(ut.c.entries)) {
            const en = SCHEMA['webfilter urlfilter'].children.entries;
            if (val(en, e, 'status') !== 'enable' || !e.f.url) continue;
            if (!urlMatches(e.f.url, val(en, e, 'type'), pkt.domain)) continue;
            const action = val(en, e, 'action');
            if (action === 'block') return { blocked: true, kind: 'webfilter', reason: `URL "${pkt.domain}" bloqueada pela lista de URLs (entrada ${id})`, debug: `urlfilter: ${pkt.domain} matched entry ${id} action=block` };
            if (action === 'exempt' || action === 'allow') { exempt = true; break; }
          }
        }
        if (!exempt && site) {
          for (const [, e] of entriesOf(prof.c['ftgd-wf'].c.filters)) {
            const fl = SCHEMA['webfilter profile'].children['ftgd-wf'].children.filters;
            if (String(e.f.category) === String(site.cat) && val(fl, e, 'action') === 'block') {
              return { blocked: true, kind: 'webfilter', reason: `categoria "${CATEGORIES[site.cat]}" bloqueada pelo perfil "${policy['webfilter-profile']}"`, debug: `webfilter: ${pkt.domain} category=${site.cat} (${CATEGORIES[site.cat]}) action=block` };
            }
          }
        }
      }
    }
    if (policy['application-list'] && site?.app) {
      const list = cfg['application list'].items[policy['application-list']];
      const en = SCHEMA['application list'].children.entries;
      for (const [id, e] of entriesOf(list?.c.entries ?? { order: [], items: {} })) {
        const apps = e.f.application ?? [], cats = e.f.category ?? [];
        if (apps.includes(site.app) || cats.includes(APPS[site.app])) {
          const action = val(en, e, 'action');
          if (action === 'block') return { blocked: true, kind: 'app', reason: `aplicação ${site.app} (${APPS[site.app]}) bloqueada pelo controle de aplicação "${policy['application-list']}"`, debug: `app-ctrl: ${site.app} matched entry ${id} action=block` };
          break;
        }
      }
    }
    return { blocked: false };
  }

  // ------------------------------------------------------------ VPN IPsec
  phase1(fw, name) { return row(this.cfg(fw), 'vpn ipsec phase1-interface', name); }

  /** Negocia o túnel (fase 1 e fase 2) e devolve o resultado com um log no estilo IKE. */
  negotiate(fw, name) {
    const p1 = this.phase1(fw, name);
    const log = [];
    const res = (up, error, hint, extra = {}) => ({ up, error, hint, log, ...extra });
    if (!p1) return res(false, 'fase 1 não existe');
    const myIf = this.iface(fw, p1.interface);
    const myIp = myIf?.addr;
    const peerIp = p1['remote-gw'];
    log.push(`ike 0:${name}: initiating ${p1['ike-version'] === '2' ? 'IKEv2' : 'IKEv1 (main mode)'} negotiation`);
    if (!myIp) return res(false, 'a interface do túnel não tem IP', `Configure o IP da ${p1.interface}.`);
    const route = this.lookup(fw, peerIp, { noTunnel: true });
    if (!route || route.device !== p1.interface) {
      log.push(`ike 0:${name}: no route to ${peerIp} via ${p1.interface}`);
      return res(false, `sem rota para ${peerIp} pela ${p1.interface}`, 'Falta a rota padrão (0.0.0.0/0) apontando para o provedor na WAN.');
    }
    log.push(`ike 0:${name}: sent IKE msg (${p1['ike-version'] === '2' ? 'SA_INIT' : 'ident_i1send'}): ${myIp}:500->${peerIp}:500`);
    const peerFw = Object.keys(this.fws).find((f) => f !== fw && this.interfaces(f).some((i) => i.addr === peerIp));
    if (!peerFw) {
      log.push(`ike 0:${name}: negotiation timeout, deleting`);
      return res(false, `ninguém respondeu em ${peerIp}`, `Confira o "remote-gw": ${peerIp} não é o IP público do outro firewall.`);
    }
    const peerP1 = rows(this.cfg(peerFw), 'vpn ipsec phase1-interface').find((x) => x['remote-gw'] === myIp && this.iface(peerFw, x.interface)?.addr === peerIp);
    if (!peerP1) {
      log.push(`ike 0: comes ${myIp}:500->${peerIp}:500 — peer: IKE SA ${name}: no gateway found for ${myIp}, ignoring`);
      log.push(`ike 0:${name}: negotiation timeout, deleting`);
      return res(false, `o ${peerFw} não tem túnel apontando para ${myIp}`, `Do outro lado (${peerFw}) a fase 1 precisa ter "remote-gw ${myIp}".`, { peerFw });
    }
    const pname = peerP1.key;
    if (p1['ike-version'] !== peerP1['ike-version']) {
      log.push(`ike 0:${name}: peer is using IKEv${peerP1['ike-version']}, local IKEv${p1['ike-version']}: negotiation failure`);
      return res(false, `versão IKE diferente (IKEv${p1['ike-version']} aqui, IKEv${peerP1['ike-version']} lá)`, 'Os dois lados precisam usar a mesma "ike-version".', { peerFw, peerName: pname });
    }
    const prop = p1.proposal.find((x) => peerP1.proposal.includes(x));
    const dh = p1.dhgrp.find((x) => peerP1.dhgrp.includes(x));
    log.push(`ike 0:${name}: my proposal: ${p1.proposal.join(' ')} dh ${p1.dhgrp.join(' ')}`);
    log.push(`ike 0:${name}: peer proposal: ${peerP1.proposal.join(' ')} dh ${peerP1.dhgrp.join(' ')}`);
    if (!prop || !dh) {
      log.push(`ike 0:${name}: no SA proposal chosen`);
      log.push(`ike 0:${name}: negotiation failure`);
      return res(false, !prop ? 'nenhuma criptografia em comum (proposal)' : 'nenhum grupo Diffie-Hellman em comum (dhgrp)', `Pelo menos uma opção de ${!prop ? '"proposal"' : '"dhgrp"'} precisa ser igual nos dois lados.`, { peerFw, peerName: pname });
    }
    log.push(`ike 0:${name}: selected ${prop} dh_group ${dh}`);
    if (p1.psksecret !== peerP1.psksecret) {
      log.push(`ike 0:${name}: probable pre-shared secret mismatch`);
      log.push(`ike 0:${name}: AUTHENTICATION_FAILED`);
      return res(false, 'senha (pre-shared key) diferente nos dois lados', 'O "psksecret" tem que ser idêntico nos dois firewalls.', { peerFw, peerName: pname });
    }
    log.push(`ike 0:${name}: authentication OK — IKE SA established (fase 1 UP)`);
    const p2s = rows(this.cfg(fw), 'vpn ipsec phase2-interface').filter((x) => x.phase1name === name);
    const peerP2s = rows(this.cfg(peerFw), 'vpn ipsec phase2-interface').filter((x) => x.phase1name === pname);
    const phase2 = [];
    for (const p2 of p2s) {
      const mirror = peerP2s.find((q) => q['src-subnet'] === p2['dst-subnet'] && q['dst-subnet'] === p2['src-subnet']);
      log.push(`ike 0:${name}:${p2.key}: quick mode: ${fmtSel(p2['src-subnet'])} -> ${fmtSel(p2['dst-subnet'])}`);
      if (!mirror) {
        log.push(`ike 0:${name}:${p2.key}: peer: no matching phase2 found (TS_UNACCEPTABLE)`);
        phase2.push({ name: p2.key, up: false, error: 'as redes da fase 2 não estão espelhadas', hint: `Lá no ${peerFw}, a fase 2 precisa ter src = ${fmtSel(p2['dst-subnet'])} e dst = ${fmtSel(p2['src-subnet'])}.`, src: p2['src-subnet'], dst: p2['dst-subnet'] });
        continue;
      }
      const prop2 = p2.proposal.find((x) => mirror.proposal.includes(x));
      if (!prop2) {
        log.push(`ike 0:${name}:${p2.key}: no matching phase2 proposal`);
        phase2.push({ name: p2.key, up: false, error: 'criptografia da fase 2 sem opção em comum', hint: 'Ajuste o "proposal" da fase 2.', src: p2['src-subnet'], dst: p2['dst-subnet'] });
        continue;
      }
      log.push(`ike 0:${name}:${p2.key}: IPsec SA established, ${prop2}, spi=${(0x7a3f0000 + p2.key.length * 4099).toString(16)}`);
      phase2.push({ name: p2.key, up: true, src: p2['src-subnet'], dst: p2['dst-subnet'], peer: mirror.key });
    }
    if (!p2s.length) {
      log.push(`ike 0:${name}: no phase2 configured`);
      return res(false, 'fase 1 OK, mas não existe fase 2', 'Crie a fase 2 (config vpn ipsec phase2-interface) dizendo quais redes passam pelo túnel.', { peerFw, peerName: pname, phase1Up: true, phase2 });
    }
    const up = phase2.some((p) => p.up);
    const first = phase2.find((p) => !p.up);
    return res(up, up ? null : first.error, up ? null : first.hint, { peerFw, peerName: pname, phase1Up: true, phase2, proposal: prop, dh, myIp, peerIp });
  }

  tunnelState(fw, name) {
    this._tun ??= new Map();
    const key = `${fw}|${name}|${this._version ?? 0}`;
    if (!this._tun.has(key)) this._tun.set(key, this.negotiate(fw, name));
    return this._tun.get(key);
  }
  /** Chame após qualquer mudança de configuração. */
  touch() { this._version = (this._version ?? 0) + 1; this._tun?.clear(); }

  tunnels() {
    const out = [];
    for (const fw of Object.keys(this.fws)) for (const p of rows(this.cfg(fw), 'vpn ipsec phase1-interface')) out.push({ fw, name: p.key, ...this.tunnelState(fw, p.key) });
    return out;
  }

  // ------------------------------------------------------------ rastreio de pacotes
  /**
   * Simula um pacote de um host até um destino (host, domínio ou IP).
   * Devolve { ok, verdict, steps[], hops[], debug[] } e grava logs de tráfego.
   */
  trace({ from, to, proto = 'tcp', port = 443, dnsDone = false }) {
    this.touch();
    const steps = [];
    const debug = [];
    const hops = [];
    const tid = ++this.traceSeq;
    const step = (at, ok, title, detail = '') => steps.push({ at, ok, title, detail });
    const dbg = (fn, msg) => debug.push(`id=20085 trace_id=${tid} func=${fn} line=${4000 + debug.length * 37} msg="${msg}"`);
    const done = (ok, verdict, extra = {}) => ({ ok, verdict, steps, hops, debug, ...extra });

    const src = this.host(from);
    if (!src) return done(false, `Origem "${from}" não existe`);
    hops.push(src.name);
    const net = this.hostNet(src);
    if (!net.ip) { step(src.name, false, 'Sem rede', `O ${src.label ?? src.name} não tem conexão: ${net.reason}.`); return done(false, 'Sem rede'); }
    if (net.via === 'apipa') { step(src.name, false, `IP ${net.ip} (APIPA)`, `Sem IP válido: ${net.reason}.`); return done(false, 'Sem IP (DHCP não respondeu)'); }
    if (net.via === 'internet') return this.traceFromInternet(src, net, to, proto, port, { steps, debug, hops, step, dbg, done, tid });
    step(src.name, true, `IP ${net.ip}/${net.prefix}`, `${net.via === 'static' ? 'IP fixo' : net.via === 'reserva' ? 'IP recebido do DHCP (reserva pelo MAC)' : 'IP recebido do DHCP'} · gateway ${net.gw ?? '—'} · DNS ${net.dns ?? '—'}`);

    // Resolve o destino
    let dstIp, domain = null, dstLabel = to;
    if (isIp(to)) dstIp = to;
    else if (this.host(to)) {
      const dh = this.host(to); const dn = this.hostNet(dh);
      if (!dn.ip || dn.via === 'apipa') { step(dh.name, false, 'Destino sem rede', `${dh.label ?? dh.name} não tem IP válido (${dn.reason ?? 'APIPA'}).`); return done(false, 'Destino sem rede'); }
      dstIp = dn.ip; dstLabel = `${dh.label ?? dh.name} (${dstIp})`;
    } else if (SITES[to]) {
      domain = to;
      if (!dnsDone) {
        const resolver = net.dns ?? '8.8.8.8';
        const d = this.trace({ from, to: resolver, proto: 'udp', port: 53, dnsDone: true });
        debug.push(...d.debug);
        if (!d.ok) {
          step(src.name, false, `DNS falhou: não descobriu o IP de ${to}`, `Antes de abrir um site, o PC pergunta ao DNS (${resolver}, UDP 53) qual é o IP dele. Essa pergunta foi barrada: ${d.verdict}. Sem DNS, nenhum site abre — mesmo que HTTPS esteja liberado.`);
          return done(false, `DNS bloqueado (${d.verdict})`, { dns: d, hops: d.hops });
        }
        step(src.name, true, `DNS: ${to} = ${SITES[to].ip}`, `O PC perguntou ao DNS ${resolver} (UDP 53) e recebeu o IP do site.`);
      }
      dstIp = SITES[to].ip; dstLabel = `${to} (${dstIp})`;
    } else return done(false, `Não sei quem é "${to}". Use um nome de host, um site da lista ou um IP.`);

    const pkt = { src: net.ip, dst: dstIp, proto, port: proto === 'icmp' ? 0 : port, mac: src.mac, domain, sport: 49152 + (tid * 7919) % 16000 };

    // Mesmo segmento: o switch entrega direto
    const sameNet = inSubnet(dstIp, `${net.ip}/${net.prefix}`);
    if (sameNet) {
      const dh = this.hosts.find((h) => h.fw === src.fw && this.hostNet(h).iface === net.iface && this.hostNet(h).ip === dstIp);
      if (dh) {
        hops.push(dh.name);
        step(dh.name, true, 'Entregue direto pelo switch', 'Origem e destino estão na MESMA rede, então o pacote nem passa pelo firewall (o switch entrega usando o MAC). Por isso o firewall não consegue bloquear tráfego dentro da mesma VLAN.');
        return this.deliver(dh, pkt, steps, done, dbg);
      }
      if (this.iface(src.fw, net.iface)?.addr === dstIp) {
        hops.push(src.fw);
        return this.localIn(src.fw, net.iface, pkt, step, done, dbg);
      }
      step(src.name, false, 'Ninguém respondeu', `${dstIp} está na mesma rede, mas nenhum equipamento tem esse IP (o ARP ficou sem resposta).`);
      return done(false, 'Host não encontrado na rede');
    }
    if (!net.gw) { step(src.name, false, 'Sem gateway', 'O PC não tem gateway configurado, então não sabe como sair da própria rede.'); return done(false, 'Sem gateway'); }
    const gwIf = this.iface(src.fw, net.iface);
    if (gwIf?.addr !== net.gw) { step(src.name, false, 'Gateway errado', `O gateway do PC (${net.gw}) não é o IP do firewall nesta rede (${gwIf?.addr}).`); return done(false, 'Gateway errado'); }
    step(src.name, true, `Envia para o gateway ${net.gw}`, `O destino ${dstLabel} está fora da rede ${intToIp(parseCidr(`${net.ip}/${net.prefix}`).network)}/${net.prefix}, então o PC entrega o pacote ao gateway: o firewall.`);
    return this.forward(src.fw, net.iface, pkt, { steps, debug, hops, step, dbg, done, depth: 0, origFw: src.fw });
  }

  /** Alguém na internet (ex.: um celular no 4G) tentando acessar a empresa pelo IP público. */
  traceFromInternet(src, net, to, proto, port, c) {
    const { step, done, hops } = c;
    step(src.name, true, `IP público ${net.ip}`, `${src.label} está fora da empresa, na internet. Para ela, a empresa inteira é só o(s) IP(s) público(s) dos firewalls.`);
    let dst = to;
    if (!isIp(to)) {
      const h = this.host(to);
      if (h && h.fw) {
        const n = this.hostNet(h);
        step(src.name, false, 'IP privado não é alcançável', `${h.label} tem o IP ${n.ip ?? '(nenhum)'}, que é privado: ele não existe na internet. Para alguém de fora chegar nele, é preciso publicar com um Virtual IP e acessar o IP PÚBLICO do firewall.`);
        return done(false, 'IP privado não é roteado na internet');
      }
      if (SITES[to]) { hops.push('internet', `site:${to}`); step('internet', true, `Chegou em ${to}`, 'Acesso normal a um site da internet.'); return done(true, `Site ${to} abriu`); }
      return done(false, `Não sei quem é "${to}".`);
    }
    hops.push('internet');
    if (isPrivate(dst)) { step('internet', false, 'Descartado na internet', `${dst} é um IP privado: não existe na internet.`); return done(false, 'IP privado não é roteado na internet'); }
    const fw = Object.keys(this.fws).find((f) => this.interfaces(f).some((i) => i.addr === dst));
    if (!fw) { step('internet', false, 'Ninguém respondeu', `Nenhum equipamento na internet tem o IP ${dst} (timeout).`); return done(false, 'Destino não existe (timeout)'); }
    const inIf = this.interfaces(fw).find((i) => i.addr === dst).name;
    step('internet', true, `Chegou ao IP público do ${fw}`, `${dst} é o IP da ${inIf} do ${fw}. Agora quem decide é ele.`);
    const pkt = { src: net.ip, dst, proto, port: proto === 'icmp' ? 0 : port, mac: null, domain: null, sport: 40000 + (c.tid * 7919) % 20000 };
    return this.forward(fw, inIf, pkt, { ...c, depth: 0, origFw: null });
  }

  localIn(fw, inIf, pkt, step, done, dbg) {
    const i = this.iface(fw, inIf);
    const need = pkt.proto === 'icmp' ? 'ping' : pkt.port === 443 ? 'https' : pkt.port === 22 ? 'ssh' : pkt.port === 80 ? 'http' : null;
    dbg('iprope_in_check', `check ${need ?? 'service'} access on ${inIf}`);
    if (need && ['https', 'ssh', 'http'].includes(need) && (i.allowaccess ?? []).includes(need)) {
      const admins = rows(this.cfg(fw), 'system admin');
      const restricted = admins.length && admins.every((a) => [a.trusthost1, a.trusthost2].some((t) => t && t !== '0.0.0.0 0.0.0.0'));
      const okHost = !restricted || admins.some((a) => [a.trusthost1, a.trusthost2].some((t) => t && t !== '0.0.0.0 0.0.0.0' && inSubnet(pkt.src, t)));
      if (!okHost) {
        step(fw, false, 'Bloqueado pelos Trusted Hosts', `A ${inIf} aceita "${need}", mas todos os administradores só podem entrar de IPs confiáveis (Trusted Hosts), e ${pkt.src} não é um deles. O painel nem aparece para esse IP.`);
        return done(false, 'Origem fora dos Trusted Hosts');
      }
    }
    if (need && (i.allowaccess ?? []).includes(need)) {
      step(fw, true, `O próprio ${fw} respondeu`, `O destino era o IP do firewall e "${need}" está liberado em "allowaccess" da ${inIf}.`);
      return done(true, `Respondido pelo ${fw}`);
    }
    step(fw, false, 'Acesso ao firewall negado', `O pacote era para o próprio ${fw}, mas a ${inIf} não permite "${need ?? `${pkt.proto}/${pkt.port}`}" (veja "set allowaccess").`);
    return done(false, 'Acesso administrativo não liberado');
  }

  deliver(h, pkt, steps, done, dbg) {
    const listens = h.listens ?? [];
    const ok = pkt.proto === 'icmp' ? h.ping !== false : listens.some((l) => l.proto === pkt.proto && l.port === pkt.port);
    if (!ok) {
      steps.push({ at: h.name, ok: false, title: 'Porta fechada', detail: `O pacote chegou ao ${h.label ?? h.name}, mas nada responde em ${pktSvc(pkt)} (conexão recusada). O firewall deixou passar; o problema é no destino.` });
      return done(false, 'Chegou, mas a porta está fechada');
    }
    dbg('deliver', `delivered to ${h.name}`);
    steps.push({ at: h.name, ok: true, title: 'Entregue!', detail: `${h.label ?? h.name} respondeu em ${pktSvc(pkt)}. A resposta volta pelo mesmo caminho (o firewall é "stateful": lembra da conexão e libera a volta sozinho).` });
    return done(true, `Entregue a ${h.label ?? h.name}`);
  }

  forward(fw, inIf, pkt, c) {
    const { step, dbg, done, hops } = c;
    hops.push(fw);
    dbg('print_pkt_detail', `vd-root:0 received a packet(proto=${pkt.proto === 'tcp' ? 6 : pkt.proto === 'udp' ? 17 : 1}, ${pkt.src}:${pkt.proto === 'icmp' ? '' : pkt.sport}->${pkt.dst}:${pkt.proto === 'icmp' ? '2048' : pkt.port}) from ${inIf}.`);
    if (c.depth > 3) { step(fw, false, 'Loop de roteamento', 'O pacote ficou dando voltas.'); return done(false, 'Loop de roteamento'); }
    const vip = !pkt.vip && this.vipFor(fw, inIf, pkt);
    if (vip) {
      const mport = vip.portforward === 'enable' && (vip.mappedport ?? [])[0] ? Number(String(vip.mappedport[0]).split('-')[0]) : pkt.port;
      dbg('get_new_addr', `DNAT ${pkt.dst}:${pkt.port}->${vip.mappedip}:${mport} (VIP ${vip.key})`);
      step(fw, true, `Virtual IP "${vip.key}": destino trocado`, `O pacote veio para o IP público ${pkt.dst}${vip.portforward === 'enable' ? ` na porta ${pkt.port}` : ''}. O Virtual IP troca o destino pelo servidor interno ${vip.mappedip}${mport !== pkt.port ? ` porta ${mport}` : ''} (isso é DNAT, o "NAT de entrada").`);
      pkt = { ...pkt, origDst: pkt.dst, dst: vip.mappedip, port: mport, vip: vip.key };
    }
    const own = this.interfaces(fw).find((i) => i.addr === pkt.dst);
    if (own) return this.localIn(fw, inIf, pkt, step, done, dbg);

    const r = this.lookup(fw, pkt.dst);
    if (!r) {
      dbg('vf_ip_route_input_common', 'no route to host, drop');
      step(fw, false, 'Sem rota', `O ${fw} não sabe por onde mandar ${pkt.dst}: nenhuma rota cobre esse destino (falta rota padrão?).`);
      return done(false, 'Sem rota');
    }
    const outIf = r.device;
    dbg('vf_ip_route_input_common', `find a route: flag=04000000 gw-${r.gateway ?? pkt.dst} via ${outIf}`);
    const dead = this.routes(fw).find((x) => x.active === false && inSubnet(pkt.dst, x.dst) && x.dst.prefix > r.dst.prefix);
    const deadNote = dead ? ` ⚠️ Existe uma rota mais específica (${dead.dstText} pela ${dead.device}), mas ela está inativa porque o túnel ${dead.device} está DOWN — então o pacote caiu na rota padrão.` : '';
    step(fw, true, `Rota: sai pela ${outIf}`, (r.kind === 'C' ? `${pkt.dst} está numa rede ligada direto na ${outIf} (${r.dstText}).` : `Rota estática ${r.dstText}${r.gateway ? ` via ${r.gateway}` : ''} pela ${outIf}${r.dst.prefix === 0 ? ' (rota padrão: "todo o resto vai por aqui")' : ''}.`) + deadNote);

    const { policy, skipped } = this.findPolicy(fw, pkt, inIf, outIf);
    const ts = this.clock + this.traceSeq * 1000;
    const logBase = { t: ts, fw, src: pkt.src, dst: pkt.dst, srcintf: inIf, dstintf: outIf, service: pktSvc(pkt), url: pkt.domain };
    if (!policy) {
      dbg('fw_forward_handler', 'Denied by forward policy check (policy 0)');
      this.logs.push({ ...logBase, policyid: 0, action: 'deny', msg: 'Implicit deny' });
      step(fw, false, 'Bloqueado: nenhuma regra permitiu (política 0)', `O firewall leu as regras de cima para baixo e nenhuma serviu para ${inIf} → ${outIf}, ${pkt.src} → ${pkt.dst}, ${pktSvc(pkt)}. Quando nada casa, vale a regra invisível "negar tudo" (implicit deny, ID 0).${skipped.length ? '\n' + skipped.map((s) => `• Regra ${s.id}${s.name ? ` "${s.name}"` : ''}: ${s.why[0]}`).join('\n') : ''}`);
      return done(false, 'Negado pela política implícita (0)', { policyid: 0, skipped });
    }
    const pname = policy.name ? ` "${policy.name}"` : '';
    if (policy.action === 'deny') {
      dbg('fw_forward_handler', `Denied by forward policy check (policy ${policy.key})`);
      this.logs.push({ ...logBase, policyid: Number(policy.key), action: 'deny', msg: policy.name });
      step(fw, false, `Bloqueado pela regra ${policy.key}${pname}`, `A primeira regra que casou foi a ${policy.key}, e a ação dela é DENY.${skipped.length ? ` (Antes dela, ${skipped.length} regra(s) não casaram.)` : ''}`);
      return done(false, `Negado pela regra ${policy.key}`, { policyid: Number(policy.key), skipped });
    }
    dbg('fw_forward_handler', `Allowed by Policy-${policy.key}:${policy.nat === 'enable' ? ' SNAT' : ''}`);
    step(fw, true, `Permitido pela regra ${policy.key}${pname}`, `A regra ${policy.key} casou (entrada ${inIf} → saída ${outIf}) e a ação é ACCEPT.${skipped.length ? ` Antes dela, ${skipped.length} regra(s) não casaram.` : ''}`);

    const u = this.utm(fw, policy, pkt);
    if (u?.blocked) {
      dbg('utm_inspect', u.debug);
      this.logs.push({ ...logBase, policyid: Number(policy.key), action: 'blocked', msg: u.reason, utm: u.kind });
      step(fw, false, u.kind === 'app' ? 'Bloqueado pelo controle de aplicação' : 'Bloqueado pelo filtro web', `A regra ${policy.key} deixou passar, mas o perfil de segurança dela barrou: ${u.reason}. O usuário vê a página de bloqueio.`);
      return done(false, u.kind === 'app' ? 'Aplicação bloqueada' : 'Site bloqueado pelo filtro web', { policyid: Number(policy.key), utm: u });
    }
    if (u) step(fw, true, 'Perfis de segurança: OK', `Filtro web/controle de aplicação da regra ${policy.key} inspecionaram e liberaram.`);
    this.logs.push({ ...logBase, policyid: Number(policy.key), action: 'accept', msg: policy.name });

    const outI = this.iface(fw, outIf);
    if (outI.type === 'tunnel') {
      const t = this.tunnelState(fw, outIf);
      if (!t.up) { step(fw, false, `Túnel ${outIf} DOWN`, `O pacote deveria entrar na VPN, mas o túnel não está de pé: ${t.error}.`); return done(false, 'Túnel VPN fora do ar'); }
      const sel = t.phase2.find((p) => p.up && inSubnet(pkt.src, p.src) && inSubnet(pkt.dst, p.dst));
      const downSel = !sel && t.phase2.find((p) => !p.up && inSubnet(pkt.src, p.src) && inSubnet(pkt.dst, p.dst));
      if (downSel) { step(fw, false, `Phase 2 "${downSel.name}" está DOWN`, `Existe o selector ${fmtSel(downSel.src)} → ${fmtSel(downSel.dst)} para este tráfego, mas ele não subiu: ${downSel.error}. ${downSel.hint ?? ''}`); return done(false, 'Phase 2 Selector DOWN'); }
      if (!sel) { step(fw, false, 'Fora das redes da fase 2', `O túnel está UP, mas ${pkt.src} → ${pkt.dst} não está entre as redes da fase 2 (${t.phase2.map((p) => `${fmtSel(p.src)} → ${fmtSel(p.dst)}`).join('; ')}).`); return done(false, 'Tráfego fora do seletor da fase 2'); }
      dbg('ipsecdev_hard_start_xmit', `enter IPsec interface-${outIf}`);
      dbg('esp_output4', `IPsec encrypt/auth (${t.proposal}), and send to ${t.peerIp} with source ${t.myIp}`);
      step(fw, true, `Criptografado e enviado pelo túnel ${outIf}`, `O pacote original é embrulhado (ESP, ${t.proposal}) e viaja pela internet de ${t.myIp} até ${t.peerIp}. Quem estiver no meio só vê bytes embaralhados.`);
      hops.push('tunel');
      const peerIn = t.peerName;
      return this.forward(t.peerFw, peerIn, pkt, { ...c, depth: c.depth + 1 });
    }
    const isWan = outI.role === 'wan' || (r.kind === 'S' && !!r.gateway);
    if (isWan) {
      let srcOut = pkt.src;
      if (policy.nat === 'enable') {
        srcOut = outI.addr;
        dbg('get_new_addr', `SNAT ${pkt.src}->${outI.addr}:${pkt.sport + 1000}`);
        step(fw, true, `NAT: ${pkt.src} → ${outI.addr}`, `O IP privado do PC é trocado pelo IP público do firewall. Na volta, o firewall desfaz a troca e entrega ao PC certo.`);
      }
      hops.push('internet');
      if (isPrivate(pkt.dst)) {
        step('internet', false, 'Descartado na internet', `${pkt.dst} é um IP privado: ele não existe na internet, o provedor descarta. Para chegar numa rede privada de outro lugar, é preciso uma VPN.`);
        return done(false, 'IP privado não é roteado na internet');
      }
      if (isPrivate(srcOut)) {
        step('internet', false, 'Sem resposta (faltou NAT)', `O pacote saiu com origem ${srcOut}, um IP privado. O site até recebe, mas não tem como responder para um IP privado. Ligue "set nat enable" na regra.`);
        return done(false, 'Faltou NAT');
      }
      const site = Object.entries(SITES).find(([, s]) => s.ip === pkt.dst);
      if (site || DNS_SERVERS[pkt.dst]) {
        const name = site ? site[0] : DNS_SERVERS[pkt.dst];
        const okSvc = DNS_SERVERS[pkt.dst] ? (pkt.port === 53 || pkt.proto === 'icmp') : (pkt.proto === 'icmp' || (pkt.proto === 'tcp' && [80, 443].includes(pkt.port)));
        hops.push(site ? `site:${name}` : 'dns');
        if (!okSvc) { step('internet', false, 'Porta fechada no destino', `${name} não responde em ${pktSvc(pkt)}.`); return done(false, 'Porta fechada no destino'); }
        step('internet', true, `Chegou em ${name}`, DNS_SERVERS[pkt.dst] ? `O servidor DNS ${pkt.dst} respondeu.` : `O site ${name} respondeu. 🎉`);
        return done(true, DNS_SERVERS[pkt.dst] ? 'DNS respondeu' : `Site ${name} abriu`);
      }
      const otherFw = Object.keys(this.fws).find((f) => f !== fw && this.interfaces(f).some((i) => i.addr === pkt.dst));
      if (otherFw) {
        const inI = this.interfaces(otherFw).find((i) => i.addr === pkt.dst);
        return this.localIn(otherFw, inI.name, { ...pkt, src: srcOut }, step, done, dbg);
      }
      step('internet', false, 'Ninguém respondeu', `Nenhum servidor na internet tem o IP ${pkt.dst} (timeout).`);
      return done(false, 'Destino não existe (timeout)');
    }
    // interface interna: entrega ao host
    if (this.iface(fw, inIf)?.type === 'tunnel') {
      const back = this.lookup(fw, pkt.src);
      if (!back || back.device !== inIf) {
        step(fw, false, 'Sem rota de volta', `O pacote chegou pelo túnel ${inIf}, mas o ${fw} não tem rota para responder a ${pkt.src} pelo túnel (a volta iria por ${back ? back.device : 'lugar nenhum'}). Crie a rota para a rede de origem apontando para ${inIf}.`);
        return done(false, 'Sem rota de volta pelo túnel');
      }
    }
    const dh = this.hostAt(fw, outIf, pkt.dst);
    if (!dh) { step(fw, false, 'Host não encontrado', `A rede da ${outIf} existe, mas nenhum equipamento tem o IP ${pkt.dst} (ARP sem resposta).`); return done(false, 'Host não encontrado'); }
    hops.push(dh.name);
    return this.deliver(dh, pkt, c.steps, done, dbg);
  }
}

export function pktSvc(pkt) { return pkt.proto === 'icmp' ? 'ICMP (ping)' : `${pkt.proto.toUpperCase()}/${pkt.port}`; }
export function fmtSel(s) { try { const c = parseCidr(s); return `${intToIp(c.network)}/${c.prefix}`; } catch { return s; } }

export function urlMatches(pattern, type, domain) {
  const p = pattern.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (type === 'wildcard') {
    const re = new RegExp('^' + p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    return re.test(domain);
  }
  return domain === p || domain.endsWith('.' + p);
}

export { IF };
