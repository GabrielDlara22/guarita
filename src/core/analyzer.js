// Auditoria da configuração: encontra regras inúteis, perigosas ou mal feitas.
import { rows } from './config.js';
import { WEAK_PROPOSALS, WEAK_DH } from './schema.js';
import { parseCidr, ipToInt, overlaps } from './ip.js';

/** Conjunto de intervalos [a,b] que um objeto de endereço cobre (null = não dá pra saber: MAC/FQDN). */
function addrIntervals(cfg, names, depth = 0) {
  const out = [];
  for (const n of names) {
    if (n === 'all') { out.push([0, 0xffffffff]); continue; }
    const a = rows(cfg, 'firewall address').find((r) => r.key === n);
    if (a) {
      if (a.type === 'ipmask') { const c = parseCidr(a.subnet); out.push([c.network, c.broadcast]); }
      else if (a.type === 'iprange') out.push([ipToInt(a['start-ip']), ipToInt(a['end-ip'])]);
      else return null;
      continue;
    }
    const g = rows(cfg, 'firewall addrgrp').find((r) => r.key === n);
    if (!g || depth > 8) return null;
    const sub = addrIntervals(cfg, g.member ?? [], depth + 1);
    if (!sub) return null;
    out.push(...sub);
  }
  return out;
}
const covers = (outer, inner) => inner.every(([a, b]) => outer.some(([c, d]) => c <= a && b <= d));

function svcSet(cfg, names, depth = 0) {
  // representa como lista de {proto, a, b}; 'IP' = tudo
  const out = [];
  for (const n of names) {
    const s = rows(cfg, 'firewall service custom').find((r) => r.key === n);
    if (s) {
      if (s.protocol === 'IP') out.push({ proto: '*', a: 0, b: 65535 });
      else if (s.protocol === 'ICMP') out.push({ proto: 'icmp', a: 0, b: 0 });
      else for (const [proto, key] of [['tcp', 'tcp-portrange'], ['udp', 'udp-portrange']]) for (const r of s[key] ?? []) { const [a, b = a] = r.split('-').map(Number); out.push({ proto, a, b }); }
      continue;
    }
    const g = rows(cfg, 'firewall service group').find((r) => r.key === n);
    if (g && depth < 8) out.push(...svcSet(cfg, g.member ?? [], depth + 1));
  }
  return out;
}
const svcCovers = (outer, inner) => inner.every((i) => outer.some((o) => (o.proto === '*' || o.proto === i.proto) && o.a <= i.a && i.b <= o.b));
const intfCovers = (outer, inner) => outer.includes('any') || inner.every((x) => outer.includes(x));

/** Lista de achados: { level: 'erro'|'aviso'|'dica', title, detail, where } */
export function analyze(world, fw) {
  const cfg = world.cfg(fw);
  const out = [];
  const add = (level, title, detail, where) => out.push({ level, title, detail, where });
  const policies = rows(cfg, 'firewall policy');
  const ifaces = world.interfaces(fw);
  const wanNames = ifaces.filter((i) => i.role === 'wan').map((i) => i.name);

  // 1) Regras sombreadas (nunca serão usadas)
  policies.forEach((p, j) => {
    if (p.status !== 'enable') return;
    for (let i = 0; i < j; i++) {
      const q = policies[i];
      if (q.status !== 'enable') continue;
      const qs = addrIntervals(cfg, q.srcaddr ?? []), qd = addrIntervals(cfg, q.dstaddr ?? []);
      const ps = addrIntervals(cfg, p.srcaddr ?? []), pd = addrIntervals(cfg, p.dstaddr ?? []);
      const srcOk = (q.srcaddr ?? []).includes('all') || (qs && ps && covers(qs, ps));
      const dstOk = (q.dstaddr ?? []).includes('all') || (qd && pd && covers(qd, pd));
      if (intfCovers(q.srcintf ?? [], p.srcintf ?? []) && intfCovers(q.dstintf ?? [], p.dstintf ?? []) && srcOk && dstOk && svcCovers(svcSet(cfg, q.service ?? []), svcSet(cfg, p.service ?? []))) {
        add('erro', `Regra ${p.key}${p.name ? ` "${p.name}"` : ''} nunca será usada`, `A regra ${q.key}${q.name ? ` "${q.name}"` : ''}, que vem antes, já cobre todo o tráfego dela (regra "sombreada"). Mova a regra ${p.key} para cima ou apague a ${q.key}.`, `firewall policy ${p.key}`);
        break;
      }
    }
  });

  // 2) Regras "libera geral"
  for (const p of policies) {
    if (p.status !== 'enable' || p.action !== 'accept') continue;
    const anyIntf = (p.srcintf ?? []).includes('any') || (p.dstintf ?? []).includes('any');
    const anyAll = (p.srcaddr ?? []).includes('all') && (p.dstaddr ?? []).includes('all') && (p.service ?? []).includes('ALL');
    if (anyIntf && anyAll) add('erro', `Regra ${p.key}${p.name ? ` "${p.name}"` : ''} libera TUDO, de qualquer lugar para qualquer lugar`, 'Origem any, destino any, serviço ALL: é como deixar a porta do prédio escancarada. Inclusive a internet entra na rede interna. Apague ou restrinja.', `firewall policy ${p.key}`);
    else if (anyAll) add('aviso', `Regra ${p.key}${p.name ? ` "${p.name}"` : ''} é muito aberta`, 'Origem all + destino all + serviço ALL. Prefira dizer exatamente quem, para onde e quais portas (princípio do menor privilégio).', `firewall policy ${p.key}`);
    const toWan = (p.dstintf ?? []).some((i) => wanNames.includes(i));
    const fromWan = (p.srcintf ?? []).some((i) => wanNames.includes(i) || i === 'any');
    if (toWan && !fromWan && p['utm-status'] !== 'enable') add('aviso', `Regra ${p.key}${p.name ? ` "${p.name}"` : ''} sai para a internet sem perfil de segurança`, 'Sem filtro web/controle de aplicação, qualquer site (inclusive phishing e malware) abre. Ligue "set utm-status enable" e um perfil.', `firewall policy ${p.key}`);
    if (toWan && p.nat !== 'enable') add('erro', `Regra ${p.key}${p.name ? ` "${p.name}"` : ''} vai para a internet sem NAT`, 'IPs privados não voltam da internet: as respostas se perdem. Use "set nat enable".', `firewall policy ${p.key}`);
    if (p.logtraffic === 'disable') add('dica', `Regra ${p.key} não gera log`, 'Sem log, ninguém consegue investigar um incidente depois. Use "set logtraffic all" ou "utm".', `firewall policy ${p.key}`);
  }

  // 3) Administração exposta na internet
  for (const i of ifaces) {
    if (i.role !== 'wan') continue;
    const bad = (i.allowaccess ?? []).filter((x) => ['http', 'https', 'ssh', 'telnet', 'snmp'].includes(x));
    if (bad.length) add('erro', `Administração do firewall aberta para a internet (${i.name})`, `A interface de internet aceita ${bad.join(', ')}. Qualquer pessoa no mundo pode tentar entrar no painel. Deixe só "ping" (ou nada) na WAN: set allowaccess ping`, `system interface ${i.name}`);
    if ((i.allowaccess ?? []).includes('telnet')) add('erro', 'Telnet ligado', 'Telnet manda a senha sem criptografia. Use SSH.', `system interface ${i.name}`);
  }

  // 3b) Contas de administrador
  const admins = rows(cfg, 'system admin');
  for (const a of admins) {
    if (!a.password) add('erro', `Administrador "${a.key}" sem senha`, 'Qualquer pessoa que alcance o painel entra como esse usuário. Defina uma senha forte (System › Administrators).', `system admin ${a.key}`);
    else if (a.password.length < 8) add('aviso', `Senha fraca no administrador "${a.key}"`, 'Use pelo menos 8 caracteres, misturando letras, números e símbolos.', `system admin ${a.key}`);
  }
  if (admins.length && !admins.some((a) => [a.trusthost1, a.trusthost2].some((t) => t && t !== '0.0.0.0 0.0.0.0'))) add('aviso', 'Nenhum administrador com Trusted Hosts', 'O login do painel é aceito de qualquer IP que alcance o firewall. Restrinja aos IPs da equipe de TI.', 'system admin');
  if (admins.filter((a) => a.accprofile === 'super_admin').length > 2) add('dica', 'Muitos super_admin', 'Dê o perfil super_admin só a quem precisa. Para consulta, use read_only.', 'system admin');

  // 3c) Serviços publicados (Virtual IP)
  for (const v of rows(cfg, 'firewall vip')) {
    if (v.portforward !== 'enable') add('aviso', `Virtual IP "${v.key}" publica TODAS as portas do servidor`, `Sem Port Forwarding, qualquer porta de ${v.mappedip} fica acessível pela internet. Encaminhe só a porta necessária (ex.: 443).`, `firewall vip ${v.key}`);
    for (const p of policies) {
      if (p.status !== 'enable' || p.action !== 'accept' || !(p.dstaddr ?? []).includes(v.key)) continue;
      if ((p.service ?? []).includes('ALL')) add('aviso', `Política ${p.key} publica o servidor com Service ALL`, 'Na política de entrada, libere só o serviço do servidor (ex.: HTTPS).', `firewall policy ${p.key}`);
    }
  }
  const dmz = ifaces.filter((i) => i.role === 'dmz').map((i) => i.name);
  const lan = ifaces.filter((i) => i.role === 'lan').map((i) => i.name);
  for (const p of policies) {
    if (p.status === 'enable' && p.action === 'accept' && (p.srcintf ?? []).some((i) => dmz.includes(i)) && (p.dstintf ?? []).some((i) => lan.includes(i))) add('aviso', `Política ${p.key} deixa a DMZ entrar na LAN`, 'Se o servidor publicado for invadido, o atacante ganha caminho para a rede interna. DMZ → LAN deve ser a exceção, bem restrita.', `firewall policy ${p.key}`);
  }

  // 4) VPN fraca
  for (const p of rows(cfg, 'vpn ipsec phase1-interface')) {
    const weak = (p.proposal ?? []).filter((x) => WEAK_PROPOSALS.includes(x));
    if (weak.length) add('aviso', `VPN ${p.key}: criptografia fraca (${weak.join(', ')})`, 'DES/3DES e SHA1 são considerados quebráveis hoje. Use aes256-sha256 ou superior.', `vpn ipsec phase1-interface ${p.key}`);
    const weakDh = (p.dhgrp ?? []).filter((x) => WEAK_DH.includes(x));
    if (weakDh.length) add('aviso', `VPN ${p.key}: grupo DH fraco (${weakDh.join(', ')})`, 'Grupos 1, 2 e 5 são fracos. Use 14 ou maior (19/20/21 são de curva elíptica).', `vpn ipsec phase1-interface ${p.key}`);
    if ((p.psksecret ?? '').length < 12) add('aviso', `VPN ${p.key}: senha curta`, 'A pre-shared key tem menos de 12 caracteres: fácil de adivinhar por força bruta.', `vpn ipsec phase1-interface ${p.key}`);
    if (p['ike-version'] === '1') add('dica', `VPN ${p.key}: IKEv1`, 'IKEv2 é mais moderno, mais rápido para reconectar e mais seguro. Prefira "set ike-version 2" (nos dois lados).', `vpn ipsec phase1-interface ${p.key}`);
  }

  // 5) DHCP: faixa fora da rede / reserva duplicada
  for (const s of rows(cfg, 'system dhcp server')) {
    const i = ifaces.find((x) => x.name === s.interface);
    if (!i?.cidr) continue;
    for (const [, r] of Object.entries(s._e.c['ip-range'].items)) {
      const a = r.f['start-ip'], b = r.f['end-ip'];
      if (a && b && !(overlaps(`${a}/32`, i.net) && overlaps(`${b}/32`, i.net))) add('erro', `DHCP ${s.key}: faixa ${a}–${b} fora da rede ${i.net}`, 'Os PCs receberiam IPs que não funcionam nessa rede.', `system dhcp server ${s.key}`);
    }
  }

  // 6) Objetos sem uso
  const used = new Set();
  for (const p of policies) for (const f of ['srcaddr', 'dstaddr']) for (const n of p[f] ?? []) used.add(n);
  for (const g of rows(cfg, 'firewall addrgrp')) for (const n of g.member ?? []) used.add(n);
  for (const a of rows(cfg, 'firewall address')) if (a.key !== 'all' && !used.has(a.key)) add('dica', `Endereço "${a.key}" não é usado`, 'Objetos esquecidos deixam a configuração confusa. Use ou apague.', `firewall address ${a.key}`);

  // 7) Regras desativadas
  for (const p of policies) if (p.status === 'disable') add('dica', `Regra ${p.key} está desativada`, 'Se não vai voltar a ser usada, apague para manter a lista limpa.', `firewall policy ${p.key}`);

  if (!policies.length) add('dica', 'Nenhuma política criada', 'Sem políticas, nada atravessa o firewall (tudo cai na política implícita 0, "negar").', 'firewall policy');
  const order = { erro: 0, aviso: 1, dica: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export function score(findings) {
  const pen = findings.reduce((s, f) => s + (f.level === 'erro' ? 25 : f.level === 'aviso' ? 8 : 2), 0);
  return Math.max(0, 100 - pen);
}
