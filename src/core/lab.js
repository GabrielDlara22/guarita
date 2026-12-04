// O laboratório: empresa "Café Brasil Ltda" com matriz em São Paulo e filial no Rio.
import { World } from './world.js';
import { Cli } from './cli.js';

export const HOSTS = [
  { name: 'pc-joao', label: 'PC do João', dept: 'Comercial', fw: 'FW-MATRIZ', port: 'port2', vlan: null, mac: 'f0:1f:af:3a:10:01', addr: 'dhcp', kind: 'pc' },
  { name: 'pc-maria', label: 'PC da Maria', dept: 'Marketing', fw: 'FW-MATRIZ', port: 'port2', vlan: null, mac: 'a4:83:e7:5b:20:02', addr: 'dhcp', kind: 'pc' },
  { name: 'note-diretor', label: 'Notebook do Diretor', dept: 'Diretoria', fw: 'FW-MATRIZ', port: 'port2', vlan: null, mac: 'a4:83:e7:9c:00:07', addr: 'dhcp', kind: 'notebook' },
  { name: 'pc-ana', label: 'PC da Ana', dept: 'Financeiro', fw: 'FW-MATRIZ', port: 'port2', vlan: 30, mac: '3c:52:82:7e:30:03', addr: 'dhcp', kind: 'pc' },
  { name: 'impressora', label: 'Impressora do Financeiro', dept: 'Financeiro', fw: 'FW-MATRIZ', port: 'port2', vlan: 30, mac: '00:26:ab:42:91:0c', addr: 'dhcp', kind: 'printer', listens: [{ proto: 'tcp', port: 9100 }, { proto: 'tcp', port: 80 }] },
  { name: 'pc-carla', label: 'PC da Carla', dept: 'Filial Rio', fw: 'FW-FILIAL', port: 'port2', vlan: null, mac: '2c:f0:5d:11:40:04', addr: 'dhcp', kind: 'pc' },
  { name: 'srv-web', label: 'Servidor Web (loja online)', dept: 'DMZ', fw: 'FW-MATRIZ', port: 'port3', vlan: null, mac: '00:15:5d:21:60:0b', addr: '172.16.50.10/24', gw: '172.16.50.1', dns: '8.8.8.8', kind: 'server', listens: [{ proto: 'tcp', port: 443 }, { proto: 'tcp', port: 80 }, { proto: 'tcp', port: 22 }] },
  { name: 'visitante', label: 'Celular do visitante', dept: 'Wi-Fi visitantes', fw: 'FW-FILIAL', port: 'port2', vlan: 40, mac: 'b8:27:eb:77:40:0d', addr: 'dhcp', kind: 'phone' },
  { name: 'cliente-externo', label: 'Cliente na internet (4G)', dept: 'Internet', fw: null, port: null, vlan: null, mac: '70:85:c2:00:4e:0e', addr: '192.0.2.50/32', kind: 'phone' },
  { name: 'srv-erp', label: 'Servidor ERP', dept: 'Filial Rio', fw: 'FW-FILIAL', port: 'port2', vlan: null, mac: '00:0c:29:8e:50:0a', addr: '192.168.20.10/24', gw: '192.168.20.1', dns: '8.8.8.8', kind: 'server', listens: [{ proto: 'tcp', port: 8069 }, { proto: 'tcp', port: 22 }] },
];

/** Configuração inicial de fábrica + o básico que "o técnico anterior" deixou. */
export const BASE_MATRIZ = `
config system interface
    edit "port1"
        set alias "internet"
        set role wan
        set ip 203.0.113.10 255.255.255.0
        set allowaccess ping
    next
    edit "port2"
        set alias "lan"
        set role lan
        set ip 192.168.10.1 255.255.255.0
        set allowaccess ping https ssh
    next
end
config router static
    edit 1
        set gateway 203.0.113.1
        set device "port1"
        set comment "rota padrão para o provedor"
    next
end
config system dhcp server
    edit 1
        set interface "port2"
        set default-gateway 192.168.10.1
        set netmask 255.255.255.0
        set dns-server1 8.8.8.8
        config ip-range
            edit 1
                set start-ip 192.168.10.100
                set end-ip 192.168.10.199
            next
        end
    next
end
`;

export const BASE_FILIAL = `
config system interface
    edit "port1"
        set alias "internet"
        set role wan
        set ip 198.51.100.20 255.255.255.0
        set allowaccess ping
    next
    edit "port2"
        set alias "lan"
        set role lan
        set ip 192.168.20.1 255.255.255.0
        set allowaccess ping https ssh
    next
end
config router static
    edit 1
        set gateway 198.51.100.1
        set device "port1"
    next
end
config system dhcp server
    edit 1
        set interface "port2"
        set default-gateway 192.168.20.1
        set netmask 255.255.255.0
        set dns-server1 8.8.8.8
        config ip-range
            edit 1
                set start-ip 192.168.20.100
                set end-ip 192.168.20.199
            next
        end
    next
end
config firewall address
    edit "lan-filial"
        set subnet 192.168.20.0 255.255.255.0
    next
end
config firewall policy
    edit 1
        set name "filial-internet"
        set srcintf "port2"
        set dstintf "port1"
        set srcaddr "lan-filial"
        set dstaddr "all"
        set action accept
        set service "ALL"
        set nat enable
    next
end
`;

export function runScript(world, fw, text) {
  const cli = new Cli(world, fw);
  const r = cli.script(text);
  if (!r.ok) throw new Error(`Roteiro falhou em ${fw} na linha "${r.line}": ${r.out}${r.hint ? ` (${r.hint})` : ''}`);
  return r;
}

export function createLab() {
  const w = new World();
  w.addFirewall('FW-MATRIZ', 'Matriz — São Paulo');
  w.addFirewall('FW-FILIAL', 'Filial — Rio de Janeiro');
  w.hosts = structuredClone(HOSTS);
  runScript(w, 'FW-MATRIZ', BASE_MATRIZ);
  runScript(w, 'FW-FILIAL', BASE_FILIAL);
  w.touch();
  return w;
}
