<div align="center">

<img src="icon.svg" width="88" alt="Guarita" />

# Guarita

**Aprenda firewall do zero, num firewall de verdade.**

Um firewall de nova geração simulado no navegador, com **o painel e a CLI organizados como os do equipamento real**: mesmos menus, mesmas telas, mesmos formulários e a mesma sintaxe de comandos. Tudo vem acompanhado de uma **aula interativa de 20 capítulos**, que começa em "o que é um IP" e termina num projeto final com nota.

[![CI](https://github.com/GabrielDlara22/guarita/actions/workflows/deploy.yml/badge.svg)](https://github.com/GabrielDlara22/guarita/actions)
![zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-f5b301)
![testes](https://img.shields.io/badge/testes-53-3ddc97)
![licença](https://img.shields.io/badge/licen%C3%A7a-MIT-5aa9ff)

### [▶ Abrir a aula](https://gabrieldlara22.github.io/guarita)

<img src="docs/aula.jpg" alt="Guarita: aula ao lado do painel do firewall" width="900" />

</div>

---

## A ideia

Quem trabalha com infraestrutura configura firewall todo dia: cria faixa de IP, pega o MAC da máquina, libera site bloqueado, sobe túnel entre unidades. Mas quem está começando não tem onde treinar, porque ninguém deixa o estagiário mexer no firewall de produção.

O Guarita resolve isso com duas coisas juntas:

1. **Um firewall funcional**, simulado de verdade: DHCP com reservas por MAC, VLANs, roteamento por prefixo mais longo, políticas lidas de cima para baixo com *implicit deny*, NAT, filtro web por categoria, exceções por URL, controle de aplicação, VPN IPsec com fase 1 e fase 2 negociadas entre dois firewalls, logs e auditoria.
2. **Uma aula para quem não sabe absolutamente nada**, com analogias (IP = endereço, DHCP = recepção que entrega crachá, firewall = porteiro), quiz e uma **missão prática em cada capítulo**, corrigida automaticamente testando o comportamento da rede.

## A aula

São **20 capítulos em 7 módulos**. Cada capítulo é dividido em **páginas curtas**: o conceito, por que ele existe, um exemplo do mundo real, como fica no painel, os erros mais comuns. No meio das páginas há perguntinhas "🤔 Pare e pense" e componentes interativos: calculadora de rede com os bits coloridos, anatomia de um pacote por camadas, o aperto de mão do TCP, uma consulta DNS passo a passo e um simulador de "qual rota vence". No fim de cada capítulo vêm um teste rápido e uma **missão prática corrigida automaticamente**.

| Módulo | Capítulos | Na prática |
|---|---|---|
| **1 · Fundamentos de rede** | O que é rede e IP · Máscara e CIDR · Camadas · TCP, UDP e portas · Switch, MAC e ARP · DNS · Rotas | descobrir portas abertas de um servidor, achar o MAC de uma máquina, recriar a rota padrão que "sumiu" |
| **2 · Firewall na prática** | DHCP e reserva por MAC · VLANs · Políticas e NAT · Menor privilégio | separar o Financeiro numa VLAN, liberar a internet só com o necessário, deixar o Comercial imprimir no Financeiro (e só imprimir) |
| **3 · Segurança de conteúdo** | Web Filter · Exceções e ordem das políticas · Application Control | bloquear categorias, liberar YouTube só para o Marketing (pelo MAC), bloquear torrent e proxies |
| **4 · Publicando serviços** | DMZ e Virtual IP | publicar a loja online para a internet só em HTTPS, com o servidor isolado numa DMZ |
| **5 · VPN** | VPN IPsec · Troubleshooting | IPsec Wizard, descobrir o erro do "técnico do Rio" e resolver um chamado real nos dois firewalls |
| **6 · Administração e segurança** | Contas, trusted hosts, backup e logs · Security Rating | proteger o painel, fazer backup/restore e investigar nos logs quem tentou acessar um site proibido |
| **7 · Projeto final** | O Wi-Fi de visitantes da filial | **sem passo a passo**, com nota de 0 a 100 (cada dica custa pontos) |

Cada missão traz o **passo a passo no painel**, com os nomes exatos dos menus, botões e campos (ex.: *Network › Interfaces › Create New → Type VLAN → VLAN ID 30*), e também o caminho pelo CLI. Há dicas progressivas e o botão **"Digitar a resposta no CLI"**, que executa a solução comando por comando.

## O painel: igual ao do equipamento

A ideia é que quem treina aqui saiba usar o firewall de verdade no primeiro dia. Por isso o painel segue a mesma organização do painel web dos firewalls corporativos, com os nomes em inglês, como aparecem no equipamento:

| Menu | O que tem |
|---|---|
| **Dashboard › Status / Network** | System Information, portas do equipamento, CPU/memória, sessões, IPsec, Security Rating; monitor de DHCP (IP, MAC, fabricante e *Create DHCP Reservation*), Routing e IPsec |
| **Network › Interfaces** | Lista agrupada (VLANs dentro da porta física), *Edit Interface* com Role, IP/Netmask, Administrative Access e **DHCP Server** com faixas, gateway, DNS e *IP address assignment rules* (reserva por MAC) |
| **Network › Static Routes** | Destination, Gateway Address, Interface, Administrative Distance, Status |
| **Policy & Objects › Firewall Policy** | Tabela *By Sequence* com From/To/Source/Destination/Schedule/Service/Action/NAT/Security Profiles/Log, **arrastar para reordenar**, **Policy Lookup** e o formulário *New Policy* com o painel lateral *Select Entries* |
| **Policy & Objects › Addresses / Services / Virtual IPs** | Subnet, IP Range, FQDN e **Device (MAC Address)**; grupos; serviços com portas TCP/UDP; Virtual IP com Port Forwarding (DNAT) |
| **Security Profiles › Web Filter** | *Category Based Filter* (Allow/Monitor/Block por categoria) e *Static URL Filter* (Exempt/Allow/Block) |
| **Security Profiles › Application Control** | Ação por categoria e *Application Overrides* |
| **VPN › IPsec Wizard / IPsec Tunnels** | Assistente *Site to Site* que cria fase 1, fase 2, objetos, rota e políticas, como o real; edição *Custom* com Network, Authentication, Phase 1 Proposal, DH e Phase 2 Selectors |
| **System › Administrators** | Contas com perfil (super_admin, read_only), senha e **Trusted Hosts** |
| **admin ▾ › Configuration** | **Backup** (arquivo .conf com senhas cifradas) e **Restore** |
| **Security Fabric › Security Rating** | Auditoria automática com severidade |
| **Log & Report › Forward Traffic** | Logs com *Log Details* |
| **CLI Console** (`>_`) | Janela flutuante com o CLI, como no equipamento |

Os menus que existem no equipamento mas não são simulados (AntiVirus, SD-WAN, SSL-VPN…) aparecem acinzentados, para o aluno já se acostumar com o lugar de cada coisa.

<table>
<tr>
<td><img src="docs/editor.jpg" alt="Edit Policy" /><br><sub><i>Edit Policy</i>: interfaces, objetos, ACCEPT/DENY, NAT, perfis de segurança e log</sub></td>
<td><img src="docs/interface.jpg" alt="Edit Interface" /><br><sub><i>Edit Interface</i>: VLAN, acesso administrativo e servidor DHCP</sub></td>
</tr>
<tr>
<td><img src="docs/politicas.jpg" alt="Firewall Policy" /><br><sub>Lista de políticas por sequência, com a <i>Implicit Deny</i> no fim</sub></td>
<td><img src="docs/wizard.jpg" alt="IPsec Wizard" /><br><sub><i>VPN Creation Wizard</i>: Review Settings antes de criar</sub></td>
</tr>
<tr>
<td><img src="docs/webfilter.jpg" alt="Web Filter" /><br><sub>Perfil de filtro web com categorias e <i>Static URL Filter</i></sub></td>
<td><img src="docs/dhcp.jpg" alt="Dashboard Network" /><br><sub>Dashboard › Network: o MAC de cada máquina e a reserva de IP com um clique</sub></td>
</tr>
<tr>
<td><img src="docs/cli.jpg" alt="CLI Console" /><br><sub>CLI Console com <code>diagnose debug flow</code></sub></td>
<td><img src="docs/mapa.jpg" alt="Mapa da rede" /><br><sub>Ferramenta extra do laboratório: o mapa mostra o pacote viajando (aqui, um cliente na internet chegando à loja pela DMZ)</sub></td>
</tr>
<tr>
<td><img src="docs/vip.jpg" alt="Virtual IP" /><br><sub><i>New Virtual IP</i> com Port Forwarding</sub></td>
<td><img src="docs/aula.jpg" alt="Aula em páginas" /><br><sub>Aula em páginas com componentes interativos (anatomia de um pacote)</sub></td>
</tr>
</table>

Tudo que se salva pelo painel vira **comandos de CLI** por baixo, e o comando equivalente aparece na tela. É assim que o aluno aprende as duas formas ao mesmo tempo.

## O laboratório

A empresa fictícia **Café Brasil** tem dois firewalls:

```
                         ☁️ Internet (sites, DNS 8.8.8.8)
                     203.0.113.10 │           │ 198.51.100.20
              ┌─────────────┐     │  túnel    │     ┌─────────────┐
              │  FW-MATRIZ  │═════╪═══IPsec═══╪═════│  FW-FILIAL  │
              │  São Paulo  │                       │     Rio     │
              └──┬───────┬──┘                       └──────┬──────┘
     port2 192.168.10.0/24  VLAN 30 10.10.30.0/24   port2 192.168.20.0/24
   João · Maria · Diretor   Ana · Impressora       Carla · Servidor ERP
```

Além da aula, o **🧪 Laboratório livre** dá o mesmo ambiente zerado para você testar o que quiser.

### CLI: o que funciona

```bash
config system interface | system dhcp server | router static
config firewall address | addrgrp | service custom | service group | policy
config webfilter profile | webfilter urlfilter | application list
config vpn ipsec phase1-interface | phase2-interface
  edit / set / unset / append / unselect / next / end / abort
  delete / move <id> before|after <id> / rename / clone / show / get / ?

show [caminho] · show full-configuration
get system status · get system arp · get system interface
get router info routing-table all · get vpn ipsec tunnel summary
execute ping <ip> · execute dhcp lease-list
diagnose vpn ike gateway list
diagnose debug application ike -1 + diagnose debug enable
diagnose debug flow <host> <destino> [tcp|udp|icmp] [porta]   # atalho didático
```

Ele aceita abreviações (`conf fire pol`), completa com **Tab** e devolve as mensagens de erro no formato do equipamento (`entry not found in datasource`, `attribute 'srcintf' MUST be set`, `Command fail. Return code -3`), cada uma seguida de uma **dica em português**.

## Rodando

Zero dependências. Só precisa de Node 18+:

```bash
git clone https://github.com/GabrielDlara22/guarita.git
cd guarita
npm start     # http://localhost:5173
npm test      # 53 testes
```

O progresso fica salvo no navegador (localStorage).

## Arquitetura

```mermaid
flowchart LR
  subgraph UI["Navegador (src/ui)"]
    A[Aula + quiz + missões]
    P[Painel no formato do equipamento]
    T[Mapa da rede + teste de pacotes]
    C[Terminal CLI]
  end
  P -- gera comandos --> CLI
  C --> CLI[cli.js<br/>interpretador estilo FortiOS]
  CLI --> CFG[config.js<br/>árvore de config + validação]
  CFG --> W[world.js<br/>DHCP · rotas · políticas · UTM · IPsec · trace]
  T --> W
  A --> R[runner.js<br/>monta o estado e corrige a missão]
  R --> W
  W --> AN[analyzer.js<br/>auditoria]
```

| Arquivo | O que faz |
|---|---|
| `src/core/ip.js` | IPv4, máscara, CIDR, faixa → CIDRs, classificação (privado, CGNAT, APIPA…), MAC e fabricante |
| `src/core/schema.js` | Esquema da configuração (tabelas, campos, tipos), categorias web, aplicações e a "internet" do lab |
| `src/core/config.js` | Armazena a árvore, valida valores e referências, impede apagar objeto em uso e formata o `show` |
| `src/core/cli.js` | Interpretador com pilha de contextos (`config` → `edit` → `config` aninhado), diagnósticos e autocompletar |
| `src/core/world.js` | DHCP com reservas, roteamento por prefixo mais longo, busca de política, filtro web/aplicação, NAT, negociação IKE fase 1/2 e o rastreio de pacotes passo a passo |
| `src/core/analyzer.js` | Auditoria: regras sombreadas, any→any, saída sem NAT ou sem UTM, painel exposto na WAN, VPN fraca, DHCP fora da rede, objetos sem uso |
| `src/lessons/` | Os 20 capítulos em 7 módulos (páginas, perguntas, quiz, missão com passo a passo no painel, dicas e solução) e o corretor |
| `src/ui/screens.js` | As telas do painel (Dashboard, Network, Policy & Objects, Security Profiles, VPN, Log & Report…) |

O painel não escreve na configuração diretamente: cada formulário (e o IPsec Wizard) **gera comandos de CLI** e os executa. Assim existe um único caminho de validação, e o aluno sempre vê o comando equivalente.

## Testes

```bash
npm test
```

- **IP:** conversões, máscaras, calculadora, classificação e um teste de propriedade com 400 faixas aleatórias convertidas em CIDRs: os blocos são contíguos, alinhados e cobrem exatamente a faixa.
- **CLI:** contextos, prompts, abreviações, `abort`, erros no formato do equipamento, validações (IP sobreposto, VLAN duplicada, campos obrigatórios), proteção contra apagar objeto em uso, `move`, autocompletar.
- **Simulação:** DHCP e reservas, APIPA, *implicit deny*, primeira regra que casa, dependência do DNS, NAT, filtro web com exceção, IP privado na internet, Virtual IP/DMZ, trusted hosts e backup → restore idêntico (com senhas cifradas). Na VPN, **cada parâmetro errado** (senha, criptografia, seletor de fase 2, IP remoto) derruba o túnel com o motivo certo.
- **Aula:** para **cada um dos 20 capítulos**, monta o estado inicial a partir dos capítulos anteriores, confirma que a missão começa não resolvida, aplica a resposta oficial e confirma que todas as tarefas passam. Se uma mudança no simulador quebrar a aula, o teste acusa.

## Aviso

Projeto educacional independente. **Não é afiliado à Fortinet** nem a qualquer fabricante, e não usa marcas, logotipos nem código deles. "FortiGate" e "FortiOS" são marcas da Fortinet, citadas apenas como referência: a organização dos menus e a sintaxe de CLI seguem o equipamento para que o aprendizado sirva no dia a dia. Os IPs do laboratório usam faixas reservadas para documentação e testes (RFC 5737 e RFC 2544), e a classificação de sites é fictícia.

## Licença

[MIT](LICENSE)
