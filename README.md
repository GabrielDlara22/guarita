<div align="center">

<img src="icon.svg" width="88" alt="Guarita" />

# Guarita

**Aprenda firewall do zero, num firewall de verdade.**

Um firewall de nova geração simulado no navegador, com CLI no estilo FortiOS, VPN IPsec, filtro web, controle de aplicação, rastreio de pacotes e uma **aula interativa de 12 capítulos**. Ela começa em "o que é um IP" e vai até derrubar e consertar uma VPN entre matriz e filial.

[![CI](https://github.com/GabrielDlara22/guarita/actions/workflows/deploy.yml/badge.svg)](https://github.com/GabrielDlara22/guarita/actions)
![zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-f5b301)
![testes](https://img.shields.io/badge/testes-41-3ddc97)
![licença](https://img.shields.io/badge/licen%C3%A7a-MIT-5aa9ff)

### [▶ Abrir a aula](https://gabrieldlara22.github.io/guarita)

<img src="docs/aula.jpg" alt="Guarita: aula, topologia e pacote atravessando a VPN" width="900" />

</div>

---

## A ideia

Quem trabalha com infraestrutura configura firewall todo dia: cria faixa de IP, pega o MAC da máquina, libera site bloqueado, sobe túnel entre unidades. Mas quem está começando não tem onde treinar, porque ninguém deixa o estagiário mexer no firewall de produção.

O Guarita resolve isso com duas coisas juntas:

1. **Um firewall funcional**, simulado de verdade: DHCP com reservas por MAC, VLANs, roteamento por prefixo mais longo, políticas lidas de cima para baixo com *implicit deny*, NAT, filtro web por categoria, exceções por URL, controle de aplicação, VPN IPsec com fase 1 e fase 2 negociadas entre dois firewalls, logs e auditoria.
2. **Uma aula para quem não sabe absolutamente nada**, com analogias (IP = endereço, DHCP = recepção que entrega crachá, firewall = porteiro), quiz e uma **missão prática em cada capítulo**, corrigida automaticamente testando o comportamento da rede.

## A aula

| # | Capítulo | O que você faz no laboratório |
|---|---|---|
| 1 | 🌐 O que é uma rede e um IP | Manda o primeiro pacote e vê a "política 0" barrando a internet |
| 2 | 🧮 Máscara, rede e CIDR | Calculadora com os bits coloridos, tabela de rotas |
| 3 | 🏷️ MAC, DHCP e ARP | Descobre o MAC na tabela ARP e fixa o IP do notebook do diretor |
| 4 | 🧱 VLANs | Cria a VLAN 30 do Financeiro, com DHCP e reserva da impressora |
| 5 | 📜 Políticas | Libera a internet com o mínimo necessário (e cai na pegadinha do DNS) |
| 6 | 🖨️ Menor privilégio | Deixa o Comercial imprimir no Financeiro, **só** na porta 9100 |
| 7 | 🛡️ Filtro web | Bloqueia redes sociais, streaming, apostas e phishing |
| 8 | 🔓 Liberar o que está bloqueado | Exceção por MAC + lista de URL + **ordem das regras** (`move 4 before 1`) |
| 9 | 📱 Controle de aplicação | Bloqueia P2P, jogos e proxies anônimos |
| 10 | 🔐 VPN IPsec | Monta o túnel matriz↔filial e descobre no log do IKE o que o técnico do Rio errou |
| 11 | 🔎 Troubleshooting | Resolve um chamado real com `diagnose debug flow`: fase 2, rota de volta e regra nos dois lados |
| 12 | 🧑‍⚖️ Auditoria | Limpa a bagunça do estagiário (regra any→any e painel exposto na internet) |

Cada missão tem dicas progressivas e o botão **"Digitar a resposta no CLI"**, que executa a solução comando por comando para você ver como se faz.

<table>
<tr>
<td><img src="docs/troubleshoot.jpg" alt="Rastreio de pacote" /><br><sub>O rastreio explica cada decisão: rota, regra, e por que cada regra anterior <b>não</b> serviu</sub></td>
<td><img src="docs/vpn.jpg" alt="VPN IPsec" /><br><sub>VPN DOWN com o motivo exato e o log de negociação IKE</sub></td>
</tr>
<tr>
<td><img src="docs/cli.jpg" alt="CLI" /><br><sub>CLI no estilo FortiOS: <code>config</code>/<code>edit</code>/<code>set</code>/<code>next</code>/<code>end</code>, <code>diagnose</code>, <code>execute</code></sub></td>
<td><img src="docs/editor.jpg" alt="Editor" /><br><sub>Tudo que se salva pelo painel mostra o <b>comando equivalente</b> no CLI</sub></td>
</tr>
<tr>
<td><img src="docs/politicas.jpg" alt="Políticas" /><br><sub>Políticas com ordem, contadores de uso e a política 0 sempre visível</sub></td>
<td><img src="docs/auditoria.jpg" alt="Auditoria" /><br><sub>Auditoria automática: regras sombreadas, any→any, administração exposta, VPN fraca</sub></td>
</tr>
</table>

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
npm test      # 41 testes
```

O progresso fica salvo no navegador (localStorage).

## Arquitetura

```mermaid
flowchart LR
  subgraph UI["Navegador (src/ui)"]
    A[Aula + quiz + missões]
    P[Painel de administração]
    T[Topologia + teste de pacotes]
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
| `src/lessons/` | Os 12 capítulos (texto, quiz, missão, dicas e solução) e o corretor |

O painel não escreve na configuração diretamente: cada formulário **gera comandos de CLI** e os executa. Assim existe um único caminho de validação, e o aluno sempre vê o comando equivalente.

## Testes

```bash
npm test
```

- **IP:** conversões, máscaras, calculadora, classificação e um teste de propriedade com 400 faixas aleatórias convertidas em CIDRs: os blocos são contíguos, alinhados e cobrem exatamente a faixa.
- **CLI:** contextos, prompts, abreviações, `abort`, erros no formato do equipamento, validações (IP sobreposto, VLAN duplicada, campos obrigatórios), proteção contra apagar objeto em uso, `move`, autocompletar.
- **Simulação:** DHCP e reservas, APIPA, *implicit deny*, primeira regra que casa, dependência do DNS, NAT, filtro web com exceção, IP privado na internet. Na VPN, **cada parâmetro errado** (senha, criptografia, seletor de fase 2, IP remoto) derruba o túnel com o motivo certo.
- **Aula:** para **cada um dos 12 capítulos**, monta o estado inicial a partir dos capítulos anteriores, confirma que a missão começa não resolvida, aplica a resposta oficial e confirma que todas as tarefas passam. Se uma mudança no simulador quebrar a aula, o teste acusa.

## Aviso

Projeto educacional independente. **Não é afiliado à Fortinet** nem a qualquer fabricante. "FortiGate" e "FortiOS" são marcas da Fortinet, citadas apenas como referência da sintaxe de CLI que o simulador imita. Os IPs do laboratório usam faixas reservadas para documentação e testes (RFC 5737 e RFC 2544), e a classificação de sites é fictícia.

## Licença

[MIT](LICENSE)
