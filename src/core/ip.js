// Endereços IPv4, máscaras, CIDR, faixas e MACs — tudo em inteiros de 32 bits sem sinal.

export class NetError extends Error {}

/** "192.168.1.10" → 3232235786. Lança NetError se inválido. */
export function ipToInt(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s).trim());
  if (!m) throw new NetError(`IP inválido: ${s}`);
  let n = 0;
  for (let i = 1; i <= 4; i++) {
    const o = Number(m[i]);
    if (o > 255 || (m[i].length > 1 && m[i][0] === '0')) throw new NetError(`IP inválido: ${s}`);
    n = n * 256 + o;
  }
  return n >>> 0;
}

export const isIp = (s) => { try { ipToInt(s); return true; } catch { return false; } };

export function intToIp(n) {
  n >>>= 0;
  return `${n >>> 24}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

/** Prefixo /24 → máscara 0xFFFFFF00. */
export function prefixToMask(p) { return p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0; }

/** Máscara "255.255.255.0" → 24. Lança se não for contígua. */
export function maskToPrefix(mask) {
  const m = typeof mask === 'number' ? mask >>> 0 : ipToInt(mask);
  const inv = (~m) >>> 0;
  if ((inv & (inv + 1)) !== 0) throw new NetError(`máscara inválida (bits não contíguos): ${typeof mask === 'number' ? intToIp(mask) : mask}`);
  let p = 0;
  for (let b = 31; b >= 0 && (m >>> b) & 1; b--) p++;
  return p;
}

/**
 * Lê "10.0.0.1/24", "10.0.0.1 255.255.255.0", "10.0.0.1/255.255.255.0" ou "10.0.0.1" (=/32).
 * Retorna { ip, prefix, mask, network, broadcast }.
 */
export function parseCidr(s) {
  const txt = String(s).trim();
  let ipPart, maskPart;
  if (txt.includes('/')) [ipPart, maskPart] = txt.split('/');
  else if (/\s+/.test(txt)) [ipPart, maskPart] = txt.split(/\s+/);
  else { ipPart = txt; maskPart = '32'; }
  const ip = ipToInt(ipPart);
  let prefix;
  if (/^\d{1,2}$/.test(maskPart)) {
    prefix = Number(maskPart);
    if (prefix > 32) throw new NetError(`prefixo inválido: /${maskPart}`);
  } else prefix = maskToPrefix(maskPart);
  const mask = prefixToMask(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  return { ip, prefix, mask, network, broadcast };
}

export const isCidr = (s) => { try { parseCidr(s); return true; } catch { return false; } };

/** Calculadora de sub-rede completa (usada na aula e na interface). */
export function subnetInfo(s) {
  const c = parseCidr(s);
  const size = 2 ** (32 - c.prefix);
  const usable = c.prefix >= 31 ? size : size - 2;
  return {
    ip: intToIp(c.ip),
    prefix: c.prefix,
    mask: intToIp(c.mask),
    wildcard: intToIp(~c.mask >>> 0),
    network: intToIp(c.network),
    broadcast: intToIp(c.broadcast),
    first: intToIp(c.prefix >= 31 ? c.network : c.network + 1),
    last: intToIp(c.prefix >= 31 ? c.broadcast : c.broadcast - 1),
    size,
    usable,
    cidr: `${intToIp(c.network)}/${c.prefix}`,
    isNetworkAddress: c.prefix < 31 && c.ip === c.network,
    isBroadcastAddress: c.prefix < 31 && c.ip === c.broadcast,
    kind: classify(intToIp(c.ip)),
  };
}

export function inSubnet(ip, cidr) {
  const n = typeof ip === 'number' ? ip : ipToInt(ip);
  const c = typeof cidr === 'string' ? parseCidr(cidr) : cidr;
  return ((n & c.mask) >>> 0) === c.network;
}

/** Duas redes se sobrepõem? */
export function overlaps(a, b) {
  const x = typeof a === 'string' ? parseCidr(a) : a;
  const y = typeof b === 'string' ? parseCidr(b) : b;
  return x.network <= y.broadcast && y.network <= x.broadcast;
}

/** Formato FortiOS: "192.168.1.0 255.255.255.0". */
export function toFortiMask(s) {
  const c = parseCidr(s);
  return `${intToIp(c.ip)} ${intToIp(c.mask)}`;
}

// --- Tipos especiais de endereço (RFC 1918, 6598, 3927, 5737...) ---
const SPECIAL = [
  ['0.0.0.0/8', 'Esta rede (não usado)', 'reservado'],
  ['10.0.0.0/8', 'Privado (RFC 1918)', 'privado'],
  ['100.64.0.0/10', 'CGNAT — IP compartilhado do provedor (RFC 6598)', 'cgnat'],
  ['127.0.0.0/8', 'Loopback — o próprio computador', 'loopback'],
  ['169.254.0.0/16', 'APIPA / link-local — o PC não achou DHCP', 'apipa'],
  ['172.16.0.0/12', 'Privado (RFC 1918)', 'privado'],
  ['192.0.2.0/24', 'Documentação (TEST-NET-1)', 'documentacao'],
  ['192.168.0.0/16', 'Privado (RFC 1918)', 'privado'],
  ['198.18.0.0/15', 'Testes de desempenho (RFC 2544)', 'testes'],
  ['198.51.100.0/24', 'Documentação (TEST-NET-2)', 'documentacao'],
  ['203.0.113.0/24', 'Documentação (TEST-NET-3)', 'documentacao'],
  ['224.0.0.0/4', 'Multicast', 'multicast'],
  ['240.0.0.0/4', 'Reservado', 'reservado'],
].map(([cidr, label, kind]) => ({ c: parseCidr(cidr), cidr, label, kind }));

/** Que tipo de IP é este? { kind, label, cidr } */
export function classify(ip) {
  const n = typeof ip === 'number' ? ip : ipToInt(ip);
  if (n === 0xffffffff) return { kind: 'broadcast', label: 'Broadcast limitado', cidr: '255.255.255.255/32' };
  for (const s of SPECIAL) if (inSubnet(n, s.c)) return { kind: s.kind, label: s.label, cidr: s.cidr };
  return { kind: 'publico', label: 'Público — roteável na internet', cidr: null };
}

export const isPrivate = (ip) => ['privado', 'cgnat', 'loopback', 'apipa'].includes(classify(ip).kind);

/** Faixa "a-b" → lista mínima de CIDRs que a cobrem exatamente. */
export function rangeToCidrs(startIp, endIp) {
  let s = typeof startIp === 'number' ? startIp : ipToInt(startIp);
  const e = typeof endIp === 'number' ? endIp : ipToInt(endIp);
  if (s > e) throw new NetError('início da faixa maior que o fim');
  const out = [];
  while (s <= e) {
    let p = 32;
    while (p > 0) {
      const mask = prefixToMask(p - 1);
      const net = (s & mask) >>> 0;
      const bc = (net | (~mask >>> 0)) >>> 0;
      if (net !== s || bc > e) break;
      p--;
    }
    out.push(`${intToIp(s)}/${p}`);
    const next = s + 2 ** (32 - p);
    if (next > 0xffffffff) break;
    s = next;
  }
  return out;
}

// --- MAC ---
/** Aceita aa:bb:cc:dd:ee:ff, AA-BB-..., aabb.ccdd.eeff; devolve "aa:bb:cc:dd:ee:ff". */
export function normalizeMac(s) {
  const hex = String(s).toLowerCase().replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12 || !/^[0-9a-f:\-. ]+$/i.test(String(s).trim())) throw new NetError(`MAC inválido: ${s}`);
  return hex.match(/../g).join(':');
}
export const isMac = (s) => { try { normalizeMac(s); return true; } catch { return false; } };

/** Prefixos de fabricante (OUI) usados no laboratório. */
export const OUI = {
  '00:1b:21': 'Intel', '3c:52:82': 'HP', '00:26:ab': 'Epson', 'f0:1f:af': 'Dell', 'a4:83:e7': 'Apple',
  '00:0c:29': 'VMware', 'b8:27:eb': 'Raspberry Pi', '00:15:5d': 'Microsoft Hyper-V', '70:85:c2': 'ASRock', '2c:f0:5d': 'Micro-Star',
};
export function macVendor(mac) {
  try { return OUI[normalizeMac(mac).slice(0, 8)] ?? 'desconhecido'; } catch { return 'inválido'; }
}

/** IP em binário, separado por octetos: "11000000.10101000...." */
export function toBinary(ip) {
  const n = typeof ip === 'number' ? ip : ipToInt(ip);
  return [24, 16, 8, 0].map((sh) => ((n >>> sh) & 255).toString(2).padStart(8, '0')).join('.');
}
