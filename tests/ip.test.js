import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ipToInt, intToIp, parseCidr, subnetInfo, maskToPrefix, prefixToMask, inSubnet, overlaps,
  rangeToCidrs, classify, normalizeMac, macVendor, toBinary, isIp,
} from '../src/core/ip.js';

test('conversão IP ↔ inteiro', () => {
  assert.equal(ipToInt('0.0.0.0'), 0);
  assert.equal(ipToInt('255.255.255.255'), 0xffffffff);
  assert.equal(ipToInt('192.168.10.1'), 3232238081);
  assert.equal(intToIp(3232238081), '192.168.10.1');
  for (const bad of ['256.1.1.1', '1.2.3', '1.2.3.4.5', 'a.b.c.d', '01.2.3.4', '']) assert.equal(isIp(bad), false, bad);
});

test('máscaras e prefixos', () => {
  assert.equal(maskToPrefix('255.255.255.0'), 24);
  assert.equal(maskToPrefix('255.255.255.192'), 26);
  assert.equal(maskToPrefix('0.0.0.0'), 0);
  assert.equal(intToIp(prefixToMask(20)), '255.255.240.0');
  assert.throws(() => maskToPrefix('255.0.255.0'), /contíguos/);
  for (let p = 0; p <= 32; p++) assert.equal(maskToPrefix(prefixToMask(p)), p);
});

test('parseCidr aceita os formatos do FortiOS', () => {
  for (const s of ['10.0.0.5/24', '10.0.0.5 255.255.255.0', '10.0.0.5/255.255.255.0']) {
    const c = parseCidr(s);
    assert.equal(c.prefix, 24);
    assert.equal(intToIp(c.network), '10.0.0.0');
    assert.equal(intToIp(c.broadcast), '10.0.0.255');
  }
  assert.equal(parseCidr('8.8.8.8').prefix, 32);
});

test('calculadora de sub-rede', () => {
  const s = subnetInfo('192.168.10.37/26');
  assert.equal(s.network, '192.168.10.0');
  assert.equal(s.broadcast, '192.168.10.63');
  assert.equal(s.first, '192.168.10.1');
  assert.equal(s.last, '192.168.10.62');
  assert.equal(s.usable, 62);
  assert.equal(s.wildcard, '0.0.0.63');
  assert.equal(subnetInfo('10.0.0.0/31').usable, 2);
  assert.equal(subnetInfo('10.0.0.1/32').size, 1);
});

test('pertinência e sobreposição', () => {
  assert.ok(inSubnet('192.168.10.200', '192.168.10.0/24'));
  assert.ok(!inSubnet('192.168.11.1', '192.168.10.0/24'));
  assert.ok(overlaps('10.0.0.0/8', '10.20.30.0/24'));
  assert.ok(!overlaps('10.0.0.0/24', '10.0.1.0/24'));
});

test('propriedade: faixa → CIDRs cobre exatamente a faixa, com blocos alinhados', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
  for (let k = 0; k < 400; k++) {
    const a = Math.floor(rnd() * 2 ** 32) >>> 0;
    const len = Math.floor(rnd() ** 3 * 70000);
    const b = Math.min(0xffffffff, a + len);
    const blocks = rangeToCidrs(a, b).map(parseCidr);
    let cur = a;
    for (const c of blocks) {
      assert.equal(c.network, cur, 'blocos contíguos');
      assert.equal(c.ip, c.network, 'bloco alinhado');
      cur = c.broadcast + 1;
    }
    assert.equal(cur - 1, b, 'termina no fim da faixa');
    assert.ok(blocks.length <= 62, 'quantidade mínima');
  }
  assert.deepEqual(rangeToCidrs('192.168.1.0', '192.168.1.255'), ['192.168.1.0/24']);
  assert.deepEqual(rangeToCidrs('10.0.0.1', '10.0.0.6'), ['10.0.0.1/32', '10.0.0.2/31', '10.0.0.4/31', '10.0.0.6/32']);
});

test('classificação de endereços especiais', () => {
  assert.equal(classify('192.168.0.1').kind, 'privado');
  assert.equal(classify('172.20.1.1').kind, 'privado');
  assert.equal(classify('172.32.1.1').kind, 'publico');
  assert.equal(classify('100.64.5.5').kind, 'cgnat');
  assert.equal(classify('169.254.1.1').kind, 'apipa');
  assert.equal(classify('127.0.0.1').kind, 'loopback');
  assert.equal(classify('8.8.8.8').kind, 'publico');
  assert.equal(classify('224.0.0.5').kind, 'multicast');
});

test('MAC: normalização e fabricante', () => {
  assert.equal(normalizeMac('A4-83-E7-9C-00-07'), 'a4:83:e7:9c:00:07');
  assert.equal(normalizeMac('a483.e79c.0007'), 'a4:83:e7:9c:00:07');
  assert.throws(() => normalizeMac('a4:83:e7:9c:00'));
  assert.equal(macVendor('a4:83:e7:00:00:01'), 'Apple');
  assert.equal(toBinary('192.168.1.1'), '11000000.10101000.00000001.00000001');
});
