// Roteiros de CLI de cada capítulo: o "setup" (o que já existe ao começar) e a resposta oficial.
// Ficam separados do texto da aula para o texto poder mudar sem mexer no que é testado.

export const SCRIPTS = {
  "camadas": {},
  "portas": {},
  "switch": {},
  "dns": {},
  "roteamento": {
    setup: {
      "FW-MATRIZ": `config router static
    delete 1
end`,
    },
    solution: {
      "FW-MATRIZ": `config router static
    edit 1
        set dst 0.0.0.0 0.0.0.0
        set gateway 203.0.113.1
        set device "port1"
        set comment "rota padrão para o provedor"
    next
end
execute ping 8.8.8.8`,
    },
  },
  "vip": {
    solution: {
      "FW-MATRIZ": `config system interface
    edit "port3"
        set alias "dmz"
        set role dmz
        set ip 172.16.50.1 255.255.255.0
        set allowaccess ping
    next
end
config firewall vip
    edit "vip-loja"
        set extintf "port1"
        set extip 203.0.113.10
        set mappedip 172.16.50.10
        set portforward enable
        set protocol tcp
        set extport 443
        set mappedport 443
        set comment "loja online"
    next
end
config firewall policy
    edit 10
        set name "internet-loja"
        set srcintf "port1"
        set dstintf "port3"
        set srcaddr "all"
        set dstaddr "vip-loja"
        set action accept
        set service "HTTPS"
        set logtraffic all
    next
end`,
    },
  },
  "admin": {
    setup: {
      "FW-MATRIZ": `diagnose debug flow pc-joao google.com tcp 443
diagnose debug flow pc-ana banco.com.br tcp 443
diagnose debug flow pc-maria apostavip.bet tcp 443
diagnose debug flow pc-joao youtube.com tcp 443
diagnose debug flow pc-ana google.com tcp 443`,
    },
    solution: {
      "FW-MATRIZ": `config system admin
    edit "admin"
        set password "Cafe@Admin2026"
        set trusthost1 192.168.10.50 255.255.255.255
    next
    edit "suporte"
        set accprofile read_only
        set password "Suporte@2026"
        set trusthost1 192.168.10.50 255.255.255.255
        set comments "estagiario: so consulta"
    next
end
execute backup config tftp`,
    },
  },
  "final": {
    solution: {
      "FW-FILIAL": `config system interface
    edit "visitantes"
        set type vlan
        set interface "port2"
        set vlanid 40
        set ip 10.20.40.1 255.255.255.0
        set allowaccess ping
        set role lan
    next
end
config system dhcp server
    edit 2
        set interface "visitantes"
        set default-gateway 10.20.40.1
        set netmask 255.255.255.0
        set dns-server1 8.8.8.8
        config ip-range
            edit 1
                set start-ip 10.20.40.100
                set end-ip 10.20.40.200
            next
        end
    next
end
config firewall address
    edit "rede-visitantes"
        set subnet 10.20.40.0 255.255.255.0
    next
end
config webfilter profile
    edit "visitantes"
        config ftgd-wf
            config filters
                edit 1
                    set category 2
                    set action block
                next
                edit 2
                    set category 3
                    set action block
                next
                edit 3
                    set category 14
                    set action block
                next
                edit 4
                    set category 15
                    set action block
                next
                edit 5
                    set category 16
                    set action block
                next
            end
        end
    next
    edit "filial"
        config ftgd-wf
            config filters
                edit 1
                    set category 3
                    set action block
                next
                edit 2
                    set category 5
                    set action block
                next
                edit 3
                    set category 14
                    set action block
                next
                edit 4
                    set category 15
                    set action block
                next
            end
        end
    next
end
config firewall policy
    edit 5
        set name "visitantes-internet"
        set srcintf "visitantes"
        set dstintf "port1"
        set srcaddr "rede-visitantes"
        set dstaddr "all"
        set service "HTTP" "HTTPS" "DNS"
        set action accept
        set nat enable
        set utm-status enable
        set webfilter-profile "visitantes"
        set logtraffic all
    next
    edit 1
        set utm-status enable
        set webfilter-profile "filial"
    next
end
config system admin
    edit "admin"
        set password "Filial@Rio2026"
        set trusthost1 192.168.20.0 255.255.255.0
    next
end`,
    },
  },
  "rede": {
  },
  "mascara": {
  },
  "dhcp": {
    solution: {
      "FW-MATRIZ": `get system arp
config system dhcp server
    edit 1
        config reserved-address
            edit 1
                set ip 192.168.10.50
                set mac a4:83:e7:9c:00:07
                set description "Notebook do Diretor"
            next
        end
    next
end
execute dhcp lease-list`,
    },
  },
  "vlan": {
    solution: {
      "FW-MATRIZ": `config system interface
    edit "financeiro"
        set type vlan
        set interface "port2"
        set vlanid 30
        set ip 10.10.30.1 255.255.255.0
        set allowaccess ping
        set role lan
        set alias "Financeiro"
    next
end
config system dhcp server
    edit 2
        set interface "financeiro"
        set default-gateway 10.10.30.1
        set netmask 255.255.255.0
        set dns-server1 8.8.8.8
        config ip-range
            edit 1
                set start-ip 10.10.30.100
                set end-ip 10.10.30.150
            next
        end
        config reserved-address
            edit 1
                set ip 10.10.30.10
                set mac 00:26:ab:42:91:0c
                set description "Impressora Financeiro"
            next
        end
    next
end`,
    },
  },
  "politicas": {
    solution: {
      "FW-MATRIZ": `config firewall address
    edit "lan-matriz"
        set subnet 192.168.10.0 255.255.255.0
    next
    edit "rede-financeiro"
        set subnet 10.10.30.0 255.255.255.0
    next
end
config firewall policy
    edit 1
        set name "lan-internet"
        set srcintf "port2"
        set dstintf "port1"
        set srcaddr "lan-matriz"
        set dstaddr "all"
        set service "HTTP" "HTTPS" "DNS" "PING"
        set action accept
        set nat enable
        set logtraffic all
    next
    edit 2
        set name "financeiro-internet"
        set srcintf "financeiro"
        set dstintf "port1"
        set srcaddr "rede-financeiro"
        set dstaddr "all"
        set service "HTTP" "HTTPS" "DNS" "PING"
        set action accept
        set nat enable
        set logtraffic all
    next
end`,
    },
  },
  "impressora": {
    solution: {
      "FW-MATRIZ": `config firewall address
    edit "impressora-fin"
        set subnet 10.10.30.10 255.255.255.255
        set comment "reserva DHCP pelo MAC"
    next
end
config firewall policy
    edit 3
        set name "comercial-impressora"
        set srcintf "port2"
        set dstintf "financeiro"
        set srcaddr "lan-matriz"
        set dstaddr "impressora-fin"
        set service "PRINTER"
        set action accept
        set logtraffic all
    next
end`,
    },
  },
  "webfilter": {
    solution: {
      "FW-MATRIZ": `config webfilter profile
    edit "padrao"
        set comment "bloqueio corporativo"
        config ftgd-wf
            config filters
                edit 1
                    set category 3
                    set action block
                next
                edit 2
                    set category 4
                    set action block
                next
                edit 3
                    set category 5
                    set action block
                next
                edit 4
                    set category 14
                    set action block
                next
                edit 5
                    set category 15
                    set action block
                next
            end
        end
    next
end
config firewall policy
    edit 1
        set utm-status enable
        set webfilter-profile "padrao"
    next
    edit 2
        set utm-status enable
        set webfilter-profile "padrao"
    next
end`,
    },
  },
  "excecao": {
    solution: {
      "FW-MATRIZ": `config firewall address
    edit "maria-mkt"
        set type mac
        set macaddr a4:83:e7:5b:20:02
        set comment "PC da Maria (Marketing)"
    next
end
config webfilter urlfilter
    edit 1
        set name "liberados-marketing"
        config entries
            edit 1
                set url "youtube.com"
                set action exempt
            next
            edit 2
                set url "instagram.com"
                set action exempt
            next
        end
    next
end
config webfilter profile
    clone "padrao" to "marketing"
    edit "marketing"
        config web
            set urlfilter-table 1
        end
    next
end
config firewall policy
    edit 4
        set name "marketing-liberado"
        set srcintf "port2"
        set dstintf "port1"
        set srcaddr "maria-mkt"
        set dstaddr "all"
        set service "HTTP" "HTTPS" "DNS" "PING"
        set action accept
        set nat enable
        set utm-status enable
        set webfilter-profile "marketing"
        set logtraffic all
    next
    move 4 before 1
end`,
    },
  },
  "appctrl": {
    solution: {
      "FW-MATRIZ": `config application list
    edit "padrao"
        config entries
            edit 1
                set category P2P Proxy Game
                set action block
            next
        end
    next
end
config firewall policy
    edit 1
        set application-list "padrao"
    next
    edit 2
        set application-list "padrao"
    next
end`,
    },
  },
  "vpn": {
    setup: {
      "FW-FILIAL": `config firewall address
    edit "lan-matriz"
        set subnet 192.168.10.0 255.255.255.0
    next
end
config vpn ipsec phase1-interface
    edit "vpn-matriz"
        set interface "port1"
        set ike-version 2
        set remote-gw 203.0.113.10
        set psksecret "CafeBrasil2026"
        set proposal aes128-sha1
        set dhgrp 14
    next
end
config vpn ipsec phase2-interface
    edit "vpn-matriz-p2"
        set phase1name "vpn-matriz"
        set proposal aes256-sha256
        set src-subnet 192.168.20.0 255.255.255.0
        set dst-subnet 192.168.10.0 255.255.255.0
    next
end
config router static
    edit 2
        set dst 192.168.10.0 255.255.255.0
        set device "vpn-matriz"
    next
end
config firewall policy
    edit 2
        set name "filial-para-matriz"
        set srcintf "port2"
        set dstintf "vpn-matriz"
        set srcaddr "lan-filial"
        set dstaddr "lan-matriz"
        set action accept
        set service "ALL"
    next
    edit 3
        set name "matriz-para-filial"
        set srcintf "vpn-matriz"
        set dstintf "port2"
        set srcaddr "lan-matriz"
        set dstaddr "lan-filial"
        set action accept
        set service "ALL"
    next
end`,
    },
    solution: {
      "FW-MATRIZ": `config firewall address
    edit "lan-filial"
        set subnet 192.168.20.0 255.255.255.0
    next
end
config vpn ipsec phase1-interface
    edit "vpn-filial"
        set interface "port1"
        set ike-version 2
        set remote-gw 198.51.100.20
        set psksecret "CafeBrasil@2026"
        set proposal aes256-sha256
        set dhgrp 14
    next
end
config vpn ipsec phase2-interface
    edit "vpn-filial-p2"
        set phase1name "vpn-filial"
        set proposal aes256-sha256
        set src-subnet 192.168.10.0 255.255.255.0
        set dst-subnet 192.168.20.0 255.255.255.0
    next
end
config router static
    edit 2
        set dst 192.168.20.0 255.255.255.0
        set device "vpn-filial"
        set comment "filial pela VPN"
    next
end
config firewall policy
    edit 5
        set name "matriz-para-filial"
        set srcintf "port2"
        set dstintf "vpn-filial"
        set srcaddr "lan-matriz"
        set dstaddr "lan-filial"
        set action accept
        set service "ALL"
        set logtraffic all
    next
    edit 6
        set name "filial-para-matriz"
        set srcintf "vpn-filial"
        set dstintf "port2"
        set srcaddr "lan-filial"
        set dstaddr "lan-matriz"
        set action accept
        set service "ALL"
        set logtraffic all
    next
end
diagnose debug application ike -1
diagnose debug enable`,
      "FW-FILIAL": `config vpn ipsec phase1-interface
    edit "vpn-matriz"
        set proposal aes256-sha256
        set psksecret "CafeBrasil@2026"
    next
end`,
    },
  },
  "troubleshoot": {
    solution: {
      "FW-MATRIZ": `diagnose debug flow pc-ana srv-erp tcp 8069
config firewall address
    edit "lan-filial"
        set subnet 192.168.20.0 255.255.255.0
    next
end
config firewall service custom
    edit "ERP"
        set tcp-portrange 8069
        set category "Aplicações internas"
    next
end
config vpn ipsec phase2-interface
    edit "vpn-filial-fin"
        set phase1name "vpn-filial"
        set proposal aes256-sha256
        set src-subnet 10.10.30.0 255.255.255.0
        set dst-subnet 192.168.20.0 255.255.255.0
    next
end
config firewall policy
    edit 7
        set name "financeiro-erp"
        set srcintf "financeiro"
        set dstintf "vpn-filial"
        set srcaddr "rede-financeiro"
        set dstaddr "lan-filial"
        set service "ERP"
        set action accept
        set logtraffic all
    next
end`,
      "FW-FILIAL": `config firewall address
    edit "rede-financeiro"
        set subnet 10.10.30.0 255.255.255.0
    next
end
config firewall service custom
    edit "ERP"
        set tcp-portrange 8069
    next
end
config vpn ipsec phase2-interface
    edit "vpn-matriz-fin"
        set phase1name "vpn-matriz"
        set proposal aes256-sha256
        set src-subnet 192.168.20.0 255.255.255.0
        set dst-subnet 10.10.30.0 255.255.255.0
    next
end
config router static
    edit 3
        set dst 10.10.30.0 255.255.255.0
        set device "vpn-matriz"
    next
end
config firewall policy
    edit 4
        set name "financeiro-matriz-erp"
        set srcintf "vpn-matriz"
        set dstintf "port2"
        set srcaddr "rede-financeiro"
        set dstaddr "lan-filial"
        set service "ERP"
        set action accept
        set logtraffic all
    next
end`,
    },
  },
  "auditoria": {
    setup: {
      "FW-MATRIZ": (w) => `config system interface
    edit "port1"
        set allowaccess ping https ssh http
    next
end
config firewall policy
    edit 99
        set name "teste-estagiario"
        set srcintf "any"
        set dstintf "any"
        set srcaddr "all"
        set dstaddr "all"
        set service "ALL"
        set action accept
        set nat enable
        set comments "pra testar, depois eu tiro"
    next
    move 99 before ${w.cfg('FW-MATRIZ')['firewall policy'].order[0] ?? 99}
end`,
    },
    solution: {
      "FW-MATRIZ": `config firewall policy
    delete 99
end
config system interface
    edit "port1"
        set allowaccess ping
    next
end`,
    },
  },
};
