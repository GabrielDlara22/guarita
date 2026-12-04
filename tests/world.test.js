import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab } from '../src/core/lab.js';
import { runOn } from '../src/lessons/runner.js';
import { analyze } from '../src/core/analyzer.js';

const lab = () => createLab();

test('DHCP entrega IPs da faixa, na ordem, e respeita reservas', () => {
  const w = lab();
  assert.equal(w.hostNet(w.host('pc-joao')).ip, '192.168.10.100');
  assert.equal(w.hostNet(w.host('pc-maria')).ip, '192.168.10.101');
  runOn(w, 'FW-MATRIZ', `config system dhcp server
edit 1
config reserved-address
edit 1
set ip 192.168.10.100
set mac a4:83:e7:9c:00:07
next
end
next
end`);
  assert.equal(w.hostNet(w.host('note-diretor')).ip, '192.168.10.100');
  assert.equal(w.hostNet(w.host('pc-joao')).ip, '192.168.10.101', 'IP reservado não é dado a outro');
});

test('sem VLAN → sem rede; sem DHCP → APIPA 169.254', () => {
  const w = lab();
  assert.equal(w.hostNet(w.host('pc-ana')).ip, null);
  runOn(w, 'FW-MATRIZ', 'config system interface\nedit "fin"\nset type vlan\nset interface "port2"\nset vlanid 30\nset ip 10.10.30.1/24\nnext\nend');
  const n = w.hostNet(w.host('pc-ana'));
  assert.equal(n.via, 'apipa');
  assert.match(n.ip, /^169\.254\./);
});

test('política implícita nega tudo; mesma rede não passa pelo firewall', () => {
  const w = lab();
  const t = w.trace({ from: 'pc-joao', to: '8.8.8.8', proto: 'icmp' });
  assert.equal(t.ok, false);
  assert.equal(t.policyid, 0);
  const local = w.trace({ from: 'pc-joao', to: 'pc-maria', proto: 'icmp' });
  assert.equal(local.ok, true);
  assert.ok(!local.hops.includes('FW-MATRIZ'));
});

const BASIC = `config firewall address
edit "lan"
set subnet 192.168.10.0/24
next
end
config firewall policy
edit 1
set srcintf "port2"
set dstintf "port1"
set srcaddr "lan"
set dstaddr "all"
set service "HTTPS" "DNS"
set action accept
set nat enable
next
end`;

test('primeira regra que casa decide; DNS é necessário; NAT é necessário', () => {
  const w = lab();
  runOn(w, 'FW-MATRIZ', BASIC);
  assert.equal(w.trace({ from: 'pc-joao', to: 'google.com' }).ok, true);
  assert.equal(w.trace({ from: 'pc-joao', to: 'google.com', port: 80 }).ok, false, 'HTTP não foi liberado');
  runOn(w, 'FW-MATRIZ', 'config firewall policy\nedit 1\nunselect service "DNS"\nnext\nend');
  const t = w.trace({ from: 'pc-joao', to: 'google.com' });
  assert.equal(t.ok, false);
  assert.match(t.verdict, /DNS bloqueado/);
  runOn(w, 'FW-MATRIZ', 'config firewall policy\nedit 1\nappend service "DNS"\nset nat disable\nnext\nend');
  assert.match(w.trace({ from: 'pc-joao', to: 'google.com' }).verdict, /NAT/);
  runOn(w, 'FW-MATRIZ', `config firewall policy
edit 2
set srcintf "port2"
set dstintf "port1"
set srcaddr "all"
set dstaddr "all"
set service "ALL"
set action deny
next
move 2 before 1
end`);
  const d = w.trace({ from: 'pc-joao', to: '8.8.8.8', proto: 'udp', port: 53 });
  assert.equal(d.policyid, 2);
});

test('filtro web por categoria e exceção por URL', () => {
  const w = lab();
  runOn(w, 'FW-MATRIZ', BASIC + `
config webfilter urlfilter
edit 1
config entries
edit 1
set url "youtube.com"
set action exempt
next
end
next
end
config webfilter profile
edit "p"
config ftgd-wf
config filters
edit 1
set category 5
set action block
next
end
end
next
end
config firewall policy
edit 1
set utm-status enable
set webfilter-profile "p"
next
end`);
  assert.match(w.trace({ from: 'pc-joao', to: 'netflix.com' }).verdict, /filtro web/);
  assert.equal(w.trace({ from: 'pc-joao', to: 'youtube.com' }).ok, false, 'ainda sem a lista de URL no perfil');
  runOn(w, 'FW-MATRIZ', 'config webfilter profile\nedit "p"\nconfig web\nset urlfilter-table 1\nend\nnext\nend');
  assert.equal(w.trace({ from: 'pc-joao', to: 'youtube.com' }).ok, true);
  assert.equal(w.trace({ from: 'pc-joao', to: 'netflix.com' }).ok, false);
});

const VPN = (me, peer, psk, prop, lan, remote, tun) => `config vpn ipsec phase1-interface
edit "${tun}"
set interface "port1"
set ike-version 2
set remote-gw ${peer}
set psksecret "${psk}"
set proposal ${prop}
set dhgrp 14
next
end
config vpn ipsec phase2-interface
edit "${tun}-p2"
set phase1name "${tun}"
set src-subnet ${lan}
set dst-subnet ${remote}
next
end`;

test('IPsec: cada parâmetro que não bate derruba o túnel com o motivo certo', () => {
  const cases = [
    [{ psk: 'outra-senha-123' }, /senha/],
    [{ prop: 'aes128-sha1' }, /proposal/],
    [{ remote: '192.168.99.0/24' }, /espelhadas/],
    [{ peer: '198.51.100.99' }, /ninguém respondeu/],
  ];
  for (const [chg, re] of cases) {
    const w = lab();
    const a = { psk: 'Segredo@2026', prop: 'aes256-sha256', remote: '192.168.20.0/24', peer: '198.51.100.20', ...chg };
    runOn(w, 'FW-MATRIZ', VPN('m', a.peer, 'Segredo@2026', 'aes256-sha256', '192.168.10.0/24', a.remote, 'vpn-f'));
    runOn(w, 'FW-FILIAL', VPN('f', '203.0.113.10', a.psk, a.prop, '192.168.20.0/24', '192.168.10.0/24', 'vpn-m'));
    const t = w.negotiate('FW-MATRIZ', 'vpn-f');
    assert.equal(t.up, false, JSON.stringify(chg));
    assert.match(t.error, re, JSON.stringify(chg));
  }
  const w = lab();
  runOn(w, 'FW-MATRIZ', VPN('m', '198.51.100.20', 'Segredo@2026', 'aes256-sha256', '192.168.10.0/24', '192.168.20.0/24', 'vpn-f'));
  runOn(w, 'FW-FILIAL', VPN('f', '203.0.113.10', 'Segredo@2026', 'aes256-sha256 aes128-sha256', '192.168.20.0/24', '192.168.10.0/24', 'vpn-m'));
  const t = w.negotiate('FW-MATRIZ', 'vpn-f');
  assert.equal(t.up, true);
  assert.equal(t.proposal, 'aes256-sha256');
});

test('IP privado não anda pela internet sem VPN', () => {
  const w = lab();
  runOn(w, 'FW-MATRIZ', BASIC.replace('"HTTPS" "DNS"', '"ALL"'));
  const t = w.trace({ from: 'pc-joao', to: 'srv-erp', port: 8069 });
  assert.equal(t.ok, false);
  assert.match(t.verdict, /privado/);
});

test('auditoria encontra regra sombreada, any-any e administração exposta', () => {
  const w = lab();
  runOn(w, 'FW-MATRIZ', BASIC + `
config firewall policy
edit 2
set srcintf "any"
set dstintf "any"
set srcaddr "all"
set dstaddr "all"
set service "ALL"
set action accept
next
move 2 before 1
end
config system interface
edit "port1"
set allowaccess ping https
next
end`);
  const f = analyze(w, 'FW-MATRIZ');
  assert.ok(f.some((x) => /Regra 1 .*nunca será usada/.test(x.title)));
  assert.ok(f.some((x) => /libera TUDO/.test(x.title)));
  assert.ok(f.some((x) => /Administração/.test(x.title)));
});
