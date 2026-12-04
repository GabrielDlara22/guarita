import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLab } from '../src/core/lab.js';
import { Cli, tokenize, resolvePath } from '../src/core/cli.js';
import { rows } from '../src/core/config.js';

const fresh = () => { const w = createLab(); return { w, cli: new Cli(w, 'FW-MATRIZ') }; };
const run = (cli, text) => text.trim().split('\n').map((l) => cli.exec(l.trim()));

test('tokenizer respeita aspas', () => {
  assert.deepEqual(tokenize('set service "HTTP" "HTTPS" DNS'), ['set', 'service', 'HTTP', 'HTTPS', 'DNS']);
  assert.deepEqual(tokenize("set comment 'olá mundo'"), ['set', 'comment', 'olá mundo']);
});

test('caminhos abreviados como no FortiOS', () => {
  assert.equal(resolvePath(['fire', 'pol']).path, 'firewall policy');
  assert.equal(resolvePath(['sys', 'int']).path, 'system interface');
  assert.equal(resolvePath(['firewall', 'address']).path, 'firewall address');
  assert.equal(resolvePath(['xyz']), null);
});

test('config / edit / set / next / end + prompt', () => {
  const { w, cli } = fresh();
  assert.equal(cli.prompt(), 'FW-MATRIZ # ');
  cli.exec('config firewall address');
  assert.equal(cli.prompt(), 'FW-MATRIZ (address) # ');
  assert.match(cli.exec('edit "rede-teste"').out, /new entry 'rede-teste' added/);
  assert.equal(cli.prompt(), 'FW-MATRIZ (rede-teste) # ');
  cli.exec('set subnet 10.9.8.7/24');
  cli.exec('next');
  cli.exec('end');
  const a = rows(w.cfg('FW-MATRIZ'), 'firewall address').find((r) => r.key === 'rede-teste');
  assert.equal(a.subnet, '10.9.8.0 255.255.255.0', 'normaliza para o endereço de rede');
  assert.match(cli.exec('show firewall address rede-teste').out, /edit "rede-teste"\n {8}set subnet 10\.9\.8\.0 255\.255\.255\.0\n {4}next/);
});

test('abort descarta; end salva', () => {
  const { w, cli } = fresh();
  run(cli, 'config firewall address\nedit "x"\nset subnet 1.1.1.0/24\nabort');
  assert.ok(!('x' in w.cfg('FW-MATRIZ')['firewall address'].items));
  run(cli, 'config firewall address\nedit "y"\nset subnet 1.1.1.0/24\nend');
  assert.ok('y' in w.cfg('FW-MATRIZ')['firewall address'].items);
});

test('erros no estilo FortiOS com dica em português', () => {
  const { cli } = fresh();
  run(cli, 'config firewall policy\nedit 1');
  let r = cli.exec('set srcaddr "nao-existe"');
  assert.equal(r.error, true);
  assert.match(r.out, /entry not found in datasource/);
  assert.match(r.hint, /não existe/);
  r = cli.exec('set action talvez');
  assert.match(r.out, /value parse error before 'talvez'/);
  r = cli.exec('next');
  assert.match(r.out, /attribute 'srcintf' MUST be set/);
  r = cli.exec('set naoexiste 1');
  assert.match(r.out, /command parse error/);
});

test('validação: IP de interface sobreposto e VLAN duplicada', () => {
  const { cli } = fresh();
  run(cli, 'config system interface\nedit "v1"\nset type vlan\nset interface "port2"\nset vlanid 30\nset ip 192.168.10.50/24');
  const r = cli.exec('next');
  assert.match(r.out, /subnets overlap/);
  cli.exec('set ip 10.1.1.1/24');
  assert.equal(cli.exec('next').error, false);
  run(cli, 'edit "v2"\nset type vlan\nset interface "port2"\nset vlanid 30\nset ip 10.2.2.1/24');
  assert.match(cli.exec('next').out, /already used/);
});

test('delete de objeto em uso é recusado', () => {
  const { cli } = fresh();
  run(cli, `config firewall address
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
set service "ALL"
next
end
config firewall address`);
  const r = cli.exec('delete lan');
  assert.equal(r.error, true);
  assert.match(r.out, /used by other 1 entries/);
});

test('move muda a ordem das políticas; edit 0 pega o próximo número', () => {
  const { w, cli } = fresh();
  const pol = (n) => `edit ${n}\nset srcintf "port2"\nset dstintf "port1"\nset srcaddr "all"\nset dstaddr "all"\nset service "ALL"\nnext`;
  run(cli, `config firewall policy\n${pol(1)}\n${pol(2)}\n${pol(3)}`);
  assert.match(cli.exec('edit 0').out, /new entry '4' added/);
  cli.exec('abort');
  run(cli, 'config firewall policy\nmove 3 before 1\nend');
  assert.deepEqual(w.cfg('FW-MATRIZ')['firewall policy'].order, ['3', '1', '2']);
});

test('fase 1 cria a interface de túnel automaticamente', () => {
  const { w, cli } = fresh();
  run(cli, 'config vpn ipsec phase1-interface\nedit "vpn-x"\nset interface "port1"\nset remote-gw 198.51.100.20\nset psksecret "segredo123456"\nnext\nend');
  assert.equal(w.iface('FW-MATRIZ', 'vpn-x').type, 'tunnel');
  assert.match(cli.exec('show vpn ipsec phase1-interface').out, /set psksecret ENC/);
});

test('comandos de diagnóstico', () => {
  const { cli } = fresh();
  assert.match(cli.exec('get router info routing-table all').out, /S\*\s+0\.0\.0\.0\/0 \[10\/0\] via 203\.0\.113\.1, port1/);
  assert.match(cli.exec('get system arp').out, /a4:83:e7:9c:00:07/);
  assert.match(cli.exec('execute dhcp lease-list').out, /pc-joao/);
  assert.match(cli.exec('execute ping 8.8.8.8').out, /0% packet loss/);
  assert.match(cli.exec('execute ping 192.168.10.100').out, /5 packets received/);
  assert.match(cli.exec('get system status').out, /Hostname: FW-MATRIZ/);
  assert.match(cli.exec('diagnose debug flow pc-joao google.com udp 53').out, /Denied by forward policy check \(policy 0\)/);
});

test('autocompletar', () => {
  const { cli } = fresh();
  assert.deepEqual(cli.complete('config firewall po'), ['policy']);
  cli.exec('config firewall policy');
  cli.exec('edit 1');
  assert.ok(cli.complete('set act').includes('action'));
  assert.deepEqual(cli.complete('set action a'), ['accept']);
});
