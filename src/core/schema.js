// Esquema da configuração, no mesmo formato de árvore do FortiOS:
// "config <caminho>" → tabela (edit <chave>) ou objeto; campos com "set".

const YESNO = { type: 'enum', options: ['enable', 'disable'] };
const IFACE_REF = { type: 'ref', ref: ['system interface'], multi: true, extra: ['any'] };
const ADDR_REF = { type: 'ref', ref: ['firewall address', 'firewall addrgrp', 'firewall vip'], multi: true };
const GRP_REF = { type: 'ref', ref: ['firewall address', 'firewall addrgrp'], multi: true };
const SVC_REF = { type: 'ref', ref: ['firewall service custom', 'firewall service group'], multi: true };

export const PROPOSALS = [
  'des-md5', 'des-sha1', '3des-sha1', '3des-sha256', 'aes128-sha1', 'aes128-sha256', 'aes256-sha1',
  'aes256-sha256', 'aes256-sha512', 'aes128gcm-prfsha256', 'aes256gcm-prfsha384', 'chacha20poly1305-prfsha256',
];
export const WEAK_PROPOSALS = ['des-md5', 'des-sha1', '3des-sha1', '3des-sha256', 'aes128-sha1', 'aes256-sha1'];
export const DHGROUPS = ['1', '2', '5', '14', '15', '16', '19', '20', '21'];
export const WEAK_DH = ['1', '2', '5'];

/** Categorias do filtro web (numeradas, como no FortiGuard). */
export const CATEGORIES = {
  1: 'Drogas', 2: 'Conteúdo adulto', 3: 'Apostas e jogos de azar', 4: 'Redes sociais', 5: 'Streaming de vídeo',
  6: 'Jogos online', 7: 'Buscadores', 8: 'Notícias', 9: 'Governo', 10: 'Bancos e finanças', 11: 'Compras',
  12: 'Tecnologia', 13: 'Webmail', 14: 'Malware', 15: 'Phishing', 16: 'Proxy e anonimizadores', 17: 'Música',
  18: 'Educação', 19: 'Armazenamento em nuvem',
};

/** Aplicações conhecidas pelo controle de aplicação e suas categorias. */
export const APPS = {
  'YouTube': 'Video/Audio', 'Netflix': 'Video/Audio', 'Spotify': 'Video/Audio', 'TikTok': 'Social.Media',
  'Facebook': 'Social.Media', 'Instagram': 'Social.Media', 'WhatsApp': 'Collaboration', 'Microsoft.Teams': 'Collaboration',
  'Google.Search': 'General.Interest', 'Dropbox': 'Storage.Backup', 'BitTorrent': 'P2P', 'Steam': 'Game', 'Tor': 'Proxy',
};
export const APP_CATEGORIES = [...new Set(Object.values(APPS))];

/** A "internet" do laboratório (IPs na faixa 198.18.0.0/15, reservada para testes). */
export const SITES = {
  'google.com': { ip: '198.18.0.10', cat: 7, app: 'Google.Search' },
  'youtube.com': { ip: '198.18.0.20', cat: 5, app: 'YouTube' },
  'netflix.com': { ip: '198.18.0.21', cat: 5, app: 'Netflix' },
  'facebook.com': { ip: '198.18.0.30', cat: 4, app: 'Facebook' },
  'instagram.com': { ip: '198.18.0.31', cat: 4, app: 'Instagram' },
  'tiktok.com': { ip: '198.18.0.32', cat: 4, app: 'TikTok' },
  'web.whatsapp.com': { ip: '198.18.0.33', cat: 4, app: 'WhatsApp' },
  'apostavip.bet': { ip: '198.18.0.40', cat: 3 },
  'jogosonline.gg': { ip: '198.18.0.41', cat: 6, app: 'Steam' },
  'gov.br': { ip: '198.18.0.50', cat: 9 },
  'noticias.com.br': { ip: '198.18.0.51', cat: 8 },
  'banco.com.br': { ip: '198.18.0.52', cat: 10 },
  'loja.com.br': { ip: '198.18.0.53', cat: 11 },
  'github.com': { ip: '198.18.0.60', cat: 12 },
  'dropbox.com': { ip: '198.18.0.62', cat: 19, app: 'Dropbox' },
  'spotify.com': { ip: '198.18.0.63', cat: 17, app: 'Spotify' },
  'teams.microsoft.com': { ip: '198.18.0.64', cat: 12, app: 'Microsoft.Teams' },
  'escola.edu.br': { ip: '198.18.0.65', cat: 18 },
  'malware-gratis.xyz': { ip: '198.18.0.70', cat: 14 },
  'premio-pix.click': { ip: '198.18.0.71', cat: 15 },
  'proxy-livre.net': { ip: '198.18.0.72', cat: 16, app: 'Tor' },
};
export const DNS_SERVERS = { '8.8.8.8': 'dns.google', '1.1.1.1': 'one.one.one.one' };

/** Serviços pré-definidos (existem em todo firewall novo). */
export const BUILTIN_SERVICES = {
  ALL: { protocol: 'IP' },
  ALL_ICMP: { protocol: 'ICMP', category: 'General' },
  PING: { protocol: 'ICMP', category: 'Network Services' },
  HTTP: { 'tcp-portrange': ['80'], category: 'Web Access' },
  HTTPS: { 'tcp-portrange': ['443'], category: 'Web Access' },
  DNS: { 'tcp-portrange': ['53'], 'udp-portrange': ['53'], category: 'Network Services' },
  SSH: { 'tcp-portrange': ['22'], category: 'Remote Access' },
  RDP: { 'tcp-portrange': ['3389'], category: 'Remote Access' },
  TELNET: { 'tcp-portrange': ['23'], category: 'Remote Access' },
  FTP: { 'tcp-portrange': ['21'], category: 'File Access' },
  SMB: { 'tcp-portrange': ['445'], category: 'File Access' },
  SMTP: { 'tcp-portrange': ['25'], category: 'Email' },
  SMTPS: { 'tcp-portrange': ['465'], category: 'Email' },
  IMAPS: { 'tcp-portrange': ['993'], category: 'Email' },
  NTP: { 'udp-portrange': ['123'], category: 'Network Services' },
  PRINTER: { 'tcp-portrange': ['9100'], category: 'General' },
};

export const SCHEMA = {
  'system global': {
    kind: 'object', label: 'Configuração geral',
    fields: {
      hostname: { type: 'string', help: 'Nome do equipamento' },
      timezone: { type: 'string', default: 'America/Sao_Paulo' },
      'admin-sport': { type: 'int', min: 1, max: 65535, default: 443, help: 'Porta HTTPS da administração' },
    },
  },
  'system interface': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Interfaces',
    fields: {
      type: { type: 'enum', options: ['physical', 'vlan', 'tunnel', 'loopback'], default: 'vlan', help: 'physical = porta de verdade; vlan = rede virtual dentro de uma porta' },
      interface: { type: 'ref', ref: ['system interface'], help: 'Porta física "mãe" da VLAN' },
      vlanid: { type: 'int', min: 1, max: 4094, help: 'Número da VLAN (1–4094)' },
      ip: { type: 'ipmask', default: '0.0.0.0 0.0.0.0', help: 'IP do firewall nesta rede + máscara' },
      allowaccess: { type: 'enums', options: ['ping', 'https', 'ssh', 'http', 'telnet', 'snmp'], help: 'O que pode acessar o PRÓPRIO firewall por aqui' },
      role: { type: 'enum', options: ['lan', 'wan', 'dmz', 'undefined'], default: 'undefined' },
      alias: { type: 'string', help: 'Apelido amigável' },
      status: { type: 'enum', options: ['up', 'down'], default: 'up' },
      description: { type: 'string' },
    },
  },
  'system admin': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Administradores',
    fields: {
      accprofile: { type: 'enum', options: ['super_admin', 'prof_admin', 'read_only'], default: 'super_admin', help: 'O que esse usuário pode fazer no painel' },
      password: { type: 'password', help: 'Senha de acesso ao painel' },
      trusthost1: { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true, help: 'De onde esse usuário pode entrar' },
      trusthost2: { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true },
      comments: { type: 'string' },
    },
  },
  'system dhcp server': {
    kind: 'table', key: 'id', keyType: 'int', label: 'Servidores DHCP',
    fields: {
      status: { ...YESNO, default: 'enable' },
      interface: { type: 'ref', ref: ['system interface'], help: 'Em qual rede este DHCP distribui IPs' },
      'default-gateway': { type: 'ip', help: 'Gateway entregue aos PCs (normalmente o IP do firewall)' },
      netmask: { type: 'ip', help: 'Máscara entregue aos PCs' },
      'dns-server1': { type: 'ip', help: 'DNS entregue aos PCs' },
      'dns-server2': { type: 'ip' },
      'lease-time': { type: 'int', min: 300, max: 8640000, default: 604800, help: 'Tempo do "empréstimo" do IP, em segundos' },
    },
    children: {
      'ip-range': { kind: 'table', key: 'id', keyType: 'int', fields: { 'start-ip': { type: 'ip' }, 'end-ip': { type: 'ip' } } },
      'reserved-address': {
        kind: 'table', key: 'id', keyType: 'int',
        fields: { ip: { type: 'ip' }, mac: { type: 'mac' }, description: { type: 'string' } },
      },
    },
  },
  'router static': {
    kind: 'table', key: 'id', keyType: 'int', label: 'Rotas estáticas',
    fields: {
      status: { ...YESNO, default: 'enable' },
      dst: { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true, help: 'Rede de destino (0.0.0.0/0 = rota padrão)' },
      gateway: { type: 'ip', default: '0.0.0.0', help: 'Próximo salto' },
      device: { type: 'ref', ref: ['system interface'], help: 'Interface de saída' },
      distance: { type: 'int', min: 1, max: 255, default: 10, help: 'Desempate: menor ganha' },
      comment: { type: 'string' },
    },
  },
  'firewall address': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Endereços',
    fields: {
      type: { type: 'enum', options: ['ipmask', 'iprange', 'mac', 'fqdn'], default: 'ipmask' },
      subnet: { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true },
      'start-ip': { type: 'ip', default: '0.0.0.0' },
      'end-ip': { type: 'ip', default: '0.0.0.0' },
      macaddr: { type: 'macs' },
      fqdn: { type: 'string' },
      comment: { type: 'string' },
    },
  },
  'firewall addrgrp': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Grupos de endereços',
    fields: { member: GRP_REF, comment: { type: 'string' } },
  },
  'firewall vip': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Virtual IPs',
    fields: {
      extintf: { type: 'ref', ref: ['system interface'], extra: ['any'], help: 'Interface por onde chega o acesso de fora (normalmente a WAN)' },
      extip: { type: 'ip', default: '0.0.0.0', help: 'IP público que as pessoas acessam' },
      mappedip: { type: 'ip', default: '0.0.0.0', help: 'IP interno do servidor de verdade' },
      portforward: { ...YESNO, default: 'disable', help: 'Encaminhar só uma porta (em vez do IP inteiro)' },
      protocol: { type: 'enum', options: ['tcp', 'udp'], default: 'tcp' },
      extport: { type: 'portrange', help: 'Porta pública' },
      mappedport: { type: 'portrange', help: 'Porta no servidor interno' },
      comment: { type: 'string' },
    },
  },
  'firewall service custom': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Serviços',
    fields: {
      protocol: { type: 'enum', options: ['TCP/UDP/SCTP', 'ICMP', 'IP'], default: 'TCP/UDP/SCTP' },
      'tcp-portrange': { type: 'portrange' },
      'udp-portrange': { type: 'portrange' },
      category: { type: 'string' },
      comment: { type: 'string' },
    },
  },
  'firewall service group': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Grupos de serviços',
    fields: { member: SVC_REF, comment: { type: 'string' } },
  },
  'webfilter urlfilter': {
    kind: 'table', key: 'id', keyType: 'int', label: 'Listas de URL',
    fields: { name: { type: 'string' } },
    children: {
      entries: {
        kind: 'table', key: 'id', keyType: 'int',
        fields: {
          url: { type: 'string', help: 'ex.: youtube.com' },
          type: { type: 'enum', options: ['simple', 'wildcard'], default: 'simple' },
          action: { type: 'enum', options: ['exempt', 'allow', 'block', 'monitor'], default: 'exempt' },
          status: { ...YESNO, default: 'enable' },
        },
      },
    },
  },
  'webfilter profile': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Perfis de filtro web',
    fields: { comment: { type: 'string' } },
    children: {
      web: { kind: 'object', fields: { 'urlfilter-table': { type: 'ref', ref: ['webfilter urlfilter'] } } },
      'ftgd-wf': {
        kind: 'object', fields: {},
        children: {
          filters: {
            kind: 'table', key: 'id', keyType: 'int',
            fields: {
              category: { type: 'enum', options: Object.keys(CATEGORIES), help: 'Número da categoria (veja a lista)' },
              action: { type: 'enum', options: ['block', 'monitor', 'allow'], default: 'monitor' },
            },
          },
        },
      },
    },
  },
  'application list': {
    kind: 'table', key: 'name', keyType: 'string', label: 'Controle de aplicação',
    fields: { comment: { type: 'string' } },
    children: {
      entries: {
        kind: 'table', key: 'id', keyType: 'int',
        fields: {
          category: { type: 'enums', options: APP_CATEGORIES },
          application: { type: 'enums', options: Object.keys(APPS) },
          action: { type: 'enum', options: ['block', 'pass', 'monitor'], default: 'block' },
        },
      },
    },
  },
  'firewall policy': {
    kind: 'table', key: 'id', keyType: 'int', label: 'Políticas de firewall', ordered: true,
    fields: {
      name: { type: 'string' },
      status: { ...YESNO, default: 'enable' },
      srcintf: { ...IFACE_REF, help: 'Por onde o tráfego ENTRA' },
      dstintf: { ...IFACE_REF, help: 'Por onde o tráfego SAI' },
      srcaddr: { ...ADDR_REF, help: 'Quem está pedindo (origem)' },
      dstaddr: { ...ADDR_REF, help: 'Para onde vai (destino)' },
      action: { type: 'enum', options: ['accept', 'deny'], default: 'deny' },
      service: { ...SVC_REF, help: 'Qual porta/protocolo' },
      schedule: { type: 'enum', options: ['always'], default: 'always' },
      nat: { ...YESNO, default: 'disable', help: 'Trocar o IP privado pelo IP público na saída' },
      'utm-status': { ...YESNO, default: 'disable', help: 'Ligar perfis de segurança' },
      'webfilter-profile': { type: 'ref', ref: ['webfilter profile'] },
      'application-list': { type: 'ref', ref: ['application list'] },
      logtraffic: { type: 'enum', options: ['all', 'utm', 'disable'], default: 'utm' },
      comments: { type: 'string' },
    },
  },
  'vpn ipsec phase1-interface': {
    kind: 'table', key: 'name', keyType: 'string', label: 'VPN IPsec — Fase 1', maxKey: 15,
    fields: {
      interface: { type: 'ref', ref: ['system interface'], help: 'Interface de internet (WAN)' },
      'ike-version': { type: 'enum', options: ['1', '2'], default: '1' },
      'remote-gw': { type: 'ip', default: '0.0.0.0', help: 'IP público do outro lado' },
      psksecret: { type: 'password', help: 'Senha combinada (pre-shared key)' },
      proposal: { type: 'enums', options: PROPOSALS, default: ['aes128-sha256', 'aes256-sha256'], help: 'Criptografia-hash aceitas' },
      dhgrp: { type: 'enums', options: DHGROUPS, default: ['14', '5'], help: 'Grupos Diffie-Hellman' },
      keylife: { type: 'int', min: 120, max: 172800, default: 86400 },
      comments: { type: 'string' },
    },
  },
  'vpn ipsec phase2-interface': {
    kind: 'table', key: 'name', keyType: 'string', label: 'VPN IPsec — Fase 2',
    fields: {
      phase1name: { type: 'ref', ref: ['vpn ipsec phase1-interface'] },
      proposal: { type: 'enums', options: PROPOSALS, default: ['aes128-sha256', 'aes256-sha256'] },
      pfs: { ...YESNO, default: 'enable' },
      dhgrp: { type: 'enums', options: DHGROUPS, default: ['14', '5'] },
      'src-subnet': { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true, help: 'Rede LOCAL que vai pelo túnel' },
      'dst-subnet': { type: 'ipmask', default: '0.0.0.0 0.0.0.0', normalize: true, help: 'Rede REMOTA (do outro lado)' },
      keylifeseconds: { type: 'int', min: 120, max: 172800, default: 43200 },
    },
  },
};

export const PATHS = Object.keys(SCHEMA);

/** Campos obrigatórios por tabela (validados no "next"/"end"). */
export const REQUIRED = {
  'firewall policy': ['srcintf', 'dstintf', 'srcaddr', 'dstaddr', 'service'],
  'firewall addrgrp': ['member'],
  'firewall service group': ['member'],
  'system dhcp server': ['interface'],
  'router static': ['device'],
  'vpn ipsec phase1-interface': ['interface', 'remote-gw', 'psksecret'],
  'vpn ipsec phase2-interface': ['phase1name'],
  'firewall vip': ['extip', 'mappedip'],
};
