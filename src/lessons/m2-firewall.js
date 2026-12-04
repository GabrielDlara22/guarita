// Módulo 2 — Firewall na prática: DHCP, VLAN, políticas e menor privilégio.
import { M, B, ok, ipOf, iface, ran } from './kit.js';

export const MODULE2 = [
  // =====================================================================
  {
    id: 'dhcp', module: 'Firewall na prática', emoji: '🏷️', title: 'DHCP e reserva de IP pelo MAC', minutes: 12,
    pages: [
      {
        title: 'DHCP: a recepção que entrega o crachá',
        html: `
<p>Imagine configurar IP, máscara, gateway e DNS na mão em 200 computadores, e refazer tudo a cada troca de máquina. Ninguém faz isso. Quem faz é o <b>DHCP</b> (Dynamic Host Configuration Protocol).</p>
<p>Quando um equipamento liga, acontece uma conversa de quatro passos (o "DORA"):</p>
<table class="t">
<tr><th>Passo</th><th>Quem fala</th><th>O que diz</th></tr>
<tr><td><b>D</b>iscover</td><td>PC (broadcast)</td><td>"Tem algum servidor DHCP aí?"</td></tr>
<tr><td><b>O</b>ffer</td><td>Servidor</td><td>"Tenho! Pode ficar com o 192.168.10.100"</td></tr>
<tr><td><b>R</b>equest</td><td>PC</td><td>"Quero esse, por favor"</td></tr>
<tr><td><b>A</b>ck</td><td>Servidor</td><td>"Confirmado, é seu por 7 dias"</td></tr>
</table>
<p>O que o PC recebe é um <b>empréstimo</b> (<i>lease</i>): IP, máscara, <b>gateway</b> e <b>DNS</b>, por um tempo (<i>lease time</i>). Antes de vencer, ele renova. Se o PC ficar muito tempo desligado, o IP pode ir para outro.</p>
<p>Em empresas pequenas e médias, o servidor DHCP costuma ser o próprio firewall. No painel ele <b>fica dentro da interface</b>: ${M('Network › Interfaces')} → edite a porta → seção <b>DHCP Server</b>.</p>`,
        check: { q: 'Além do IP, o que o DHCP entrega ao PC?', options: ['Só o IP', 'Máscara, gateway e DNS', 'A senha do Wi-Fi', 'O MAC'], answer: 1, explain: 'O pacote completo: IP, máscara, gateway (por onde sair) e DNS (quem traduz nomes).' },
      },
      {
        title: 'Os campos do DHCP Server no painel',
        html: `
<table class="t">
<tr><th>Campo</th><th>Exemplo (port2 da matriz)</th><th>Cuidado</th></tr>
<tr><td>Address range</td><td>192.168.10.100 – 192.168.10.199</td><td>Precisa estar DENTRO da rede da interface. Deixe IPs de fora da faixa para equipamentos fixos</td></tr>
<tr><td>Netmask</td><td>255.255.255.0</td><td>A mesma da interface</td></tr>
<tr><td>Default gateway</td><td>Same as Interface IP (192.168.10.1)</td><td>Quase sempre o IP do próprio firewall</td></tr>
<tr><td>DNS server</td><td>Same as System DNS (8.8.8.8)</td><td>Sem DNS os sites não abrem</td></tr>
<tr><td>Lease time</td><td>604800 s (7 dias)</td><td>Redes de visitantes usam tempos curtos (horas)</td></tr>
</table>
<h3>🚨 O sinal de problema: 169.254.x.x</h3>
<p>Se ninguém responde ao Discover, o Windows inventa um IP <code>169.254.x.x</code> (<b>APIPA</b>). Com ele, o PC só fala com outros PCs que também estão perdidos. Viu 169.254 no suporte? Problema de DHCP: servidor desligado, VLAN errada no switch, faixa esgotada ou cabo.</p>
<h3>👀 Onde ver quem pegou IP</h3>
<p>${M('Dashboard › Network')}, quadro <b>DHCP</b>: IP, <b>MAC</b>, hostname e fabricante de cada equipamento, e se o IP é <i>Leased</i> (emprestado) ou <i>Reserved</i> (reservado).</p>`,
        check: { q: 'Um PC está com 169.254.10.20. O que você verifica primeiro?', options: ['O antivírus', 'Se o DHCP está funcionando para a rede dele', 'O DNS', 'A política de internet'], answer: 1, explain: 'APIPA = o PC não recebeu resposta de nenhum DHCP.' },
      },
      {
        title: 'Reserva: IP fixo sem configurar o PC',
        html: `
<p>Alguns equipamentos precisam ter sempre o <b>mesmo IP</b>: impressoras (os PCs apontam para elas), servidores, câmeras e o notebook do chefe que tem regras especiais. Se o IP mudar, tudo que dependia dele quebra.</p>
<p>Dá para configurar o IP fixo no próprio equipamento, mas o jeito mais organizado é a <b>reserva no DHCP</b>: "quando o MAC <code>a4:83:e7:9c:00:07</code> pedir IP, entregue sempre o <code>192.168.10.50</code>". O equipamento continua no automático, e a configuração fica num lugar só.</p>
<h3>Dois caminhos no painel</h3>
<ul>
<li><b>Rápido</b>: ${M('Dashboard › Network')} → quadro DHCP → ${B('Create DHCP Reservation')} na linha do equipamento. Fixa o IP que ele <b>já tem</b>.</li>
<li><b>Escolhendo o IP</b>: ${M('Network › Interfaces')} → edite a interface → DHCP Server → ${B('Advanced')} → <b>IP address assignment rules</b> → ${B('+ Create New')}: MAC e IP.</li>
</ul>
<p>💡 Boa prática: reserve IPs <b>fora</b> da faixa dinâmica (aqui, abaixo do .100), para nunca brigar com um IP já emprestado.</p>`,
      },
    ],
    quiz: [
      { q: 'No painel, onde se configura o DHCP Server de uma rede?', options: ['System › Settings', 'Dentro da interface, em Network › Interfaces', 'Em Log & Report', 'Em Security Profiles'], answer: 1, explain: 'O DHCP Server é uma seção do formulário Edit Interface.' },
      { q: 'Por que fazer reserva de DHCP para a impressora?', options: ['Para ela imprimir mais rápido', 'Para ela ter sempre o mesmo IP', 'Para economizar tinta', 'Para bloquear a internet dela'], answer: 1, explain: 'Com IP fixo, os PCs e as regras do firewall sempre a encontram.' },
    ],
    mission: {
      goal: 'O diretor reclamou que "às vezes" uma regra dele não funciona: o IP do notebook muda. <b>Reserve o IP 192.168.10.50 para o notebook do Diretor.</b>',
      steps: [
        `Abra ${M('Dashboard › Network')} e, no quadro DHCP, anote o <b>MAC Address</b> do <i>note-diretor</i>.`,
        `Vá em ${M('Network › Interfaces')} e dê duplo clique na <b>port2</b> (ou selecione e ${B('✎ Edit')}).`,
        `Na seção DHCP Server, abra ${B('Advanced')} e, em <b>IP address assignment rules</b>, clique ${B('+ Create New')}.`,
        `Match criteria (MAC): o MAC do diretor · IP: <code>192.168.10.50</code> · Description: <i>Notebook do Diretor</i> → ${B('OK')}.`,
        `Volte ao quadro DHCP: o notebook aparece como <b>Reserved</b> com o .50.`,
      ],
      cli: '<code>config system dhcp server</code> → <code>edit 1</code> → <code>config reserved-address</code>',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('dhcp') },
        { text: 'Descobrir o MAC (Dashboard › Network ou get system arp)', check: (w, ctx) => ran(ctx, /^(gui:dash-network|get sys(tem)? arp|execute dhcp lease-list)/), simulate: (ctx) => ctx.cmds.push({ line: 'gui:dash-network' }) },
        { text: 'O notebook do Diretor recebe 192.168.10.50', check: (w) => ipOf(w, 'note-diretor') === '192.168.10.50' },
      ],
      hints: [
        'O MAC do notebook do Diretor começa com a4:83:e7 (Apple).',
        'O botão "Create DHCP Reservation" fixa o IP ATUAL (192.168.10.10x). Como a missão pede o .50, use o caminho pela interface: Network › Interfaces › port2 › Advanced › IP address assignment rules.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'vlan', module: 'Firewall na prática', emoji: '🧱', title: 'VLANs: separando o Financeiro', minutes: 15,
    pages: [
      {
        title: 'O problema da rede "plana"',
        html: `
<p>Hoje todo mundo da matriz está na mesma rede, <code>192.168.10.0/24</code>. Lembra do capítulo de máscara? Equipamentos da mesma rede conversam <b>direto pelo switch</b>, sem passar pelo firewall.</p>
<p>Isso significa que:</p>
<ul>
<li>O PC do estagiário enxerga o PC do financeiro e as pastas compartilhadas dele.</li>
<li>Um vírus que entrar num PC se espalha pela rede inteira, e o firewall nem vê.</li>
<li>Não existe como criar uma regra "Comercial não acessa Financeiro", porque esse tráfego não chega no firewall.</li>
</ul>
<p>A solução é <b>segmentar</b>: colocar setores em redes diferentes. Assim, para ir de um setor ao outro, o pacote precisa passar pelo gateway (o firewall), e lá existem regras.</p>
<p>Mas ninguém quer comprar um switch e passar um cabo novo para cada setor. É aí que entram as VLANs.</p>`,
        check: { q: 'Por que o firewall não consegue bloquear o tráfego entre dois PCs da mesma rede?', options: ['Porque é proibido', 'Porque esse tráfego vai direto pelo switch e nem passa pelo firewall', 'Porque falta licença', 'Porque o DHCP impede'], answer: 1, explain: 'Mesma rede = entrega direta pelo switch.' },
      },
      {
        title: 'VLAN: redes separadas no mesmo switch',
        html: `
<p>Uma <b>VLAN</b> (Virtual LAN) divide um switch em vários switches "virtuais" isolados. Cada VLAN tem um número, o <b>VLAN ID</b> (de 1 a 4094), e funciona como uma rede separada, com seu próprio IP e DHCP.</p>
<p>Analogia: um terreno grande (o switch) dividido em <b>condomínios</b> com muro (as VLANs). Quem mora no condomínio 30 não entra no 10 pulando o muro: tem que passar pela portaria (o firewall).</p>
<h3>Como o pacote sabe a VLAN? A "etiqueta" 802.1Q</h3>
<ul>
<li>Nas portas onde ficam os PCs, o switch é configurado como <b>access</b> (ou <i>untagged</i>): "tudo que entrar aqui é da VLAN 30". O PC nem sabe que existe VLAN.</li>
<li>No cabo entre o switch e o firewall, passam <b>várias VLANs ao mesmo tempo</b>. Cada quadro leva uma etiqueta com o número da VLAN (<b>tag 802.1Q</b>). Essa porta é chamada de <b>trunk</b> (ou <i>tagged</i>).</li>
<li>No firewall, cada VLAN vira uma <b>interface</b> "pendurada" na porta física: a port2 recebe o trunk e tem a VLAN 30 dentro dela.</li>
</ul>
<p>Na Café Brasil, o pessoal do switch já marcou as portas do Financeiro como VLAN 30. Por isso a Ana e a impressora estão <b>sem rede</b>: o firewall ainda não tem a VLAN 30. Veja em ${M('Network › Interfaces')}: dentro da port2 ainda não existe nenhuma VLAN.</p>`,
        check: { q: 'O VLAN ID precisa ser igual em quais lugares?', options: ['Só no firewall', 'No switch e no firewall', 'Só no PC', 'Em nenhum'], answer: 1, explain: 'O switch etiqueta com o ID, e o firewall precisa de uma interface com o mesmo ID para entender.' },
      },
      {
        title: 'Criando a VLAN no painel',
        html: `
<p>O formulário ${M('Network › Interfaces › Create New')} pede:</p>
<table class="t">
<tr><th>Campo</th><th>Valor</th><th>O que significa</th></tr>
<tr><td>Name</td><td><code>financeiro</code></td><td>nome da interface (até 15 caracteres)</td></tr>
<tr><td>Type</td><td>VLAN</td><td>rede virtual dentro de uma porta</td></tr>
<tr><td>Interface</td><td>port2</td><td>a porta física "mãe" (onde chega o trunk)</td></tr>
<tr><td>VLAN ID</td><td>30</td><td>o número combinado com o switch</td></tr>
<tr><td>Role</td><td>LAN</td><td>é uma rede interna</td></tr>
<tr><td>IP/Netmask</td><td><code>10.10.30.1/24</code></td><td>o IP do firewall nessa rede = o gateway do Financeiro</td></tr>
<tr><td>Administrative Access</td><td>PING</td><td>o que pode acessar o <b>próprio</b> firewall por aqui</td></tr>
<tr><td>DHCP Server</td><td>ligado</td><td>faixa 10.10.30.100 – 10.10.30.150</td></tr>
</table>
<h3>⚠️ Administrative Access: cuidado!</h3>
<p>Esse campo não controla o que passa <b>pelo</b> firewall, e sim o que pode acessar o <b>próprio</b> firewall por aquela interface: HTTPS e SSH abrem o painel de administração. Libere só onde a equipe de TI está. Para o Financeiro, só PING (para testes).</p>
<h3>❌ Erros comuns</h3>
<ul>
<li><b>VLAN ID diferente do switch</b>: os PCs ficam sem IP (169.254).</li>
<li><b>Rede sobreposta</b>: usar uma faixa que já existe em outra interface. O firewall recusa com "subnets overlap".</li>
<li><b>Esquecer o DHCP</b> da VLAN nova.</li>
</ul>`,
      },
    ],
    quiz: [
      { q: 'Por que separar setores em VLANs?', options: ['Para a internet ficar mais rápida', 'Para o tráfego entre setores passar pelo firewall e poder ser controlado', 'Porque o switch exige', 'Para economizar IPs'], answer: 1, explain: 'Dentro da mesma rede o switch entrega direto; entre VLANs, só passando pelo firewall, onde existem regras.' },
      { q: 'No formulário de VLAN, o campo "Interface" é…', options: ['O nome da VLAN', 'A porta física onde a VLAN "mora"', 'O IP do firewall', 'O DNS'], answer: 1, explain: 'A VLAN é criada dentro de uma porta física (aqui, a port2).' },
      { q: '"Administrative Access: HTTPS" numa interface significa…', options: ['Os PCs dessa rede podem navegar em sites HTTPS', 'Dá para abrir o painel do firewall por essa interface', 'O firewall bloqueia HTTPS', 'O DHCP usa HTTPS'], answer: 1, explain: 'Administrative Access é sobre acessar o PRÓPRIO firewall (painel, SSH, ping).' },
    ],
    mission: {
      goal: 'Criar a VLAN 30 do Financeiro, com DHCP e a reserva da impressora. Quando terminar, a Ana e a impressora ganham IP sozinhas.',
      steps: [
        `${M('Network › Interfaces')} → ${B('+ Create New')}.`,
        `Name <code>financeiro</code> · Type <b>VLAN</b> · Interface <b>port2</b> · VLAN ID <b>30</b> · Role <b>LAN</b>.`,
        `IP/Netmask <code>10.10.30.1/24</code> · Administrative Access: marque só <b>PING</b>.`,
        `Ligue <b>DHCP Server</b> → Address range ${B('+ Create New')}: <code>10.10.30.100</code> – <code>10.10.30.150</code> · Netmask <code>255.255.255.0</code>.`,
        `${B('Advanced')} → IP address assignment rules → ${B('+ Create New')}: MAC <code>00:26:ab:42:91:0c</code> → IP <code>10.10.30.10</code> → ${B('OK')}.`,
        `Confira em ${M('Dashboard › Network')} que a Ana e a impressora apareceram no DHCP.`,
      ],
      cli: '<code>config system interface</code> → <code>edit "financeiro"</code> → <code>set type vlan</code> … e <code>config system dhcp server</code>',
      tasks: [
        { text: 'Interface "financeiro" (VLAN 30 na port2) com IP 10.10.30.1/24', check: (w) => { const i = iface(w, 'FW-MATRIZ', 'financeiro'); return !!i && i.type === 'vlan' && i.vlanid === 30 && i.interface === 'port2' && i.addr === '10.10.30.1' && i.cidr.prefix === 24; } },
        { text: 'A Ana recebe um IP 10.10.30.x pelo DHCP', check: (w) => { const n = w.hostNet(w.host('pc-ana')); return n.via === 'dhcp' && /^10\.10\.30\./.test(n.ip); } },
        { text: 'A impressora recebe sempre 10.10.30.10 (reserva)', check: (w) => ipOf(w, 'impressora') === '10.10.30.10' },
      ],
      hints: [
        'A VLAN aparece em Network › Interfaces "pendurada" embaixo da port2. Se a Ana continuar sem IP, confira o VLAN ID (30) e se a Interface é a port2.',
        'Ana com 169.254.x.x? É o DHCP: a chave "DHCP Server" precisa estar ligada e com o Address range dentro de 10.10.30.0/24.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'politicas', module: 'Firewall na prática', emoji: '📜', title: 'Políticas: liberando a internet', minutes: 20,
    pages: [
      {
        title: 'A anatomia de uma política',
        html: `
<p>As <b>políticas</b> (${M('Policy & Objects › Firewall Policy')}) são o coração do firewall. Cada uma é uma frase do tipo: <i>"quem entra por X, vindo de A, indo para B, usando o serviço S, pode (ou não pode) passar"</i>.</p>
<table class="t">
<tr><th>Campo no painel</th><th>Pergunta</th><th>Exemplo</th></tr>
<tr><td>Incoming Interface</td><td>Por onde o pacote <b>entra</b> no firewall?</td><td>port2 (LAN)</td></tr>
<tr><td>Outgoing Interface</td><td>Por onde ele vai <b>sair</b>? (quem decide é a rota)</td><td>port1 (internet)</td></tr>
<tr><td>Source</td><td><b>Quem</b> iniciou?</td><td>lan-matriz</td></tr>
<tr><td>Destination</td><td>Para <b>onde</b> vai?</td><td>all (qualquer lugar)</td></tr>
<tr><td>Schedule</td><td>Em que horário vale?</td><td>always</td></tr>
<tr><td>Service</td><td>Qual protocolo/porta?</td><td>HTTP, HTTPS, DNS, PING</td></tr>
<tr><td>Action</td><td>Pode?</td><td>ACCEPT ou DENY</td></tr>
<tr><td>NAT</td><td>Troca o IP de origem na saída?</td><td>ligado para a internet</td></tr>
<tr><td>Security Profiles</td><td>Inspeciona o conteúdo?</td><td>Web Filter, Application Control…</td></tr>
<tr><td>Log Allowed Traffic</td><td>Registra?</td><td>All Sessions</td></tr>
</table>
<p>Um pacote só "casa" com a política se bater em <b>todos</b> os campos ao mesmo tempo: interface de entrada <b>e</b> de saída <b>e</b> origem <b>e</b> destino <b>e</b> serviço.</p>
<p>Para escolher os itens, clique no ${B('+')} de cada campo: abre o painel lateral <b>Select Entries</b>.</p>`,
        check: { q: 'Numa política da LAN para a internet, o "Incoming Interface" é…', options: ['port1 (WAN)', 'port2 (LAN)', 'any', 'all'], answer: 1, explain: 'O tráfego ENTRA no firewall pela LAN (port2) e SAI pela WAN (port1).' },
      },
      {
        title: 'De cima para baixo, e a Implicit Deny',
        html: `
<p>O firewall compara o pacote com a <b>primeira</b> política da lista. Se não casar, tenta a segunda, a terceira… <b>A primeira que casar decide</b>, e as de baixo nem são olhadas.</p>
<p>Se nenhuma casar, vale a última linha, que sempre existe e não pode ser apagada: a <b>Implicit Deny</b> (política 0), que nega tudo. É o princípio de segurança <b>"tudo que não é explicitamente permitido é proibido"</b>.</p>
<p>Por isso hoje nada da matriz sai para a internet: a lista está vazia, e tudo cai na Implicit Deny.</p>
<h3>🧩 Objetos: dê nome às redes</h3>
<p>Em vez de escrever IPs nas políticas, criamos <b>objetos</b> em ${M('Policy & Objects › Addresses')}: <code>lan-matriz = 192.168.10.0/24</code>. As vantagens:</p>
<ul>
<li>A política fica legível: "lan-matriz → all" em vez de números.</li>
<li>Se a rede mudar, você altera o objeto num lugar só e todas as políticas acompanham.</li>
<li>O objeto <code>all</code> já vem pronto e significa "qualquer endereço" (0.0.0.0/0).</li>
</ul>
<p>Os tipos de objeto: <b>Subnet</b> (uma rede ou um IP /32), <b>IP Range</b> (de .10 a .20), <b>FQDN</b> (um domínio) e <b>Device (MAC Address)</b>.</p>`,
        check: { q: 'Nenhuma política casou com um pacote. O que acontece?', options: ['Passa, porque nada proíbe', 'É bloqueado pela Implicit Deny', 'O firewall reinicia', 'Vai para a primeira política'], answer: 1, explain: 'Tudo que não é explicitamente permitido é negado.' },
      },
      {
        title: 'NAT: o disfarce na saída',
        html: `
<p>Os PCs da matriz têm IPs privados (192.168.10.x), que <b>não existem na internet</b>. Se um pacote sair com origem 192.168.10.100, o Google até recebe, mas não tem como responder: nenhum roteador da internet sabe chegar em 192.168.10.100.</p>
<p>O <b>NAT</b> (Network Address Translation) resolve isso. Na saída, o firewall <b>troca o IP de origem</b> pelo seu próprio IP público:</p>
<pre class="cli-sample">Ida:   192.168.10.100:51234 → 142.250.0.10:443
       vira 203.0.113.10:61234 → 142.250.0.10:443   (o firewall anota a troca)
Volta: 142.250.0.10:443 → 203.0.113.10:61234
       vira 142.250.0.10:443 → 192.168.10.100:51234 (o firewall desfaz a troca)</pre>
<p>Como cada conversa recebe uma porta diferente, 200 PCs podem navegar ao mesmo tempo usando um único IP público. Esse tipo de NAT se chama <b>SNAT</b> (NAT de origem) ou <b>PAT/overload</b>.</p>
<p>No formulário da política: chave <b>NAT</b> ligada e <i>IP Pool Configuration: Use Outgoing Interface Address</i>.</p>
<h3>Quando NÃO usar NAT</h3>
<p>Entre redes internas (LAN → Financeiro, matriz → filial pela VPN), o NAT fica <b>desligado</b>. Os IPs privados funcionam lá dentro, e o destino precisa ver o IP real de quem acessou (para logs e para as regras do outro lado).</p>`,
        check: { q: 'A política LAN → internet está com NAT desligado. O que acontece?', options: ['Funciona normalmente', 'Os pacotes saem com IP privado e as respostas nunca voltam', 'O firewall liga o NAT sozinho', 'Só o DNS funciona'], answer: 1, explain: 'Sem NAT, a origem é um IP privado, que a internet não sabe alcançar.' },
      },
      {
        title: 'Menor privilégio e a pegadinha do DNS',
        html: `
<p>Seria fácil criar uma política "LAN → internet, Service <b>ALL</b>". Funciona, mas libera <i>tudo</i>: acesso remoto a servidores de fora, protocolos de vírus, torrent pela porta que quiser… O correto é o <b>princípio do menor privilégio</b>: liberar só o que o pessoal precisa.</p>
<p>Para navegar, o mínimo é:</p>
<table class="t">
<tr><th>Serviço</th><th>Porta</th><th>Por quê</th></tr>
<tr><td>HTTP</td><td>TCP 80</td><td>sites sem cadeado</td></tr>
<tr><td>HTTPS</td><td>TCP 443</td><td>quase todos os sites</td></tr>
<tr><td><b>DNS</b></td><td>UDP/TCP 53</td><td>sem ele, nenhum nome vira IP</td></tr>
<tr><td>PING</td><td>ICMP</td><td>para testes de conectividade</td></tr>
</table>
<p>🪤 <b>A pegadinha</b>: esquecer o DNS. A política libera HTTP e HTTPS, mas o PC nem consegue descobrir o IP do site. Para o usuário, "a internet não funciona". É um dos erros mais comuns de quem está começando.</p>
<h3>🔁 E as respostas?</h3>
<p>Lembra do <b>stateful</b>? Liberou a ida (PC → site), a resposta volta sozinha. Você não cria política "internet → LAN".</p>
<h3>🔍 Conferindo</h3>
<p>Depois de criar, teste no ${B('🗺️ Mapa da rede e testes')}: o resultado mostra qual política foi usada e por que cada uma das anteriores não serviu. Na tela de políticas, o botão ${B('🔍 Policy Lookup')} responde "qual política casaria com esse tráfego?" sem mandar pacote nenhum.</p>`,
      },
    ],
    quiz: [
      { q: 'Liberei só HTTP e HTTPS para a internet. Os sites abrem?', options: ['Sim', 'Não: o DNS (porta 53) ficou bloqueado', 'Só no Chrome', 'Só os sites brasileiros'], answer: 1, explain: 'Sem DNS o PC não descobre o IP do site.' },
      { q: 'Por que é melhor usar objetos (lan-matriz) do que digitar IPs nas políticas?', options: ['Porque é obrigatório', 'Legibilidade e manutenção: muda num lugar só', 'Porque é mais rápido para o firewall', 'Porque IPs não funcionam'], answer: 1, explain: 'Objetos deixam as regras legíveis e fáceis de manter.' },
      { q: 'Entre a LAN e a VLAN do Financeiro (redes internas), o NAT deve ficar…', options: ['Ligado', 'Desligado', 'Tanto faz', 'Ligado só à noite'], answer: 1, explain: 'NAT é para sair para a internet. Entre redes internas, os IPs reais devem ser preservados.' },
    ],
    mission: {
      goal: 'Liberar a internet para a matriz <b>com o mínimo necessário</b> (navegar e pingar), e manter o João longe do Financeiro.',
      steps: [
        `${M('Policy & Objects › Addresses')} → ${B('+ Create New')}: Name <code>lan-matriz</code>, Type Subnet, IP/Netmask <code>192.168.10.0/24</code> → ${B('OK')}. Repita com <code>rede-financeiro</code> = <code>10.10.30.0/24</code>.`,
        `${M('Policy & Objects › Firewall Policy')} → ${B('+ Create New')}: Name <code>lan-internet</code> · Incoming <b>port2</b> · Outgoing <b>port1</b> · Source <b>lan-matriz</b> · Destination <b>all</b> · Service <b>HTTP, HTTPS, DNS, PING</b> · ${B('✔ ACCEPT')} · <b>NAT</b> ligado → ${B('OK')}.`,
        `Outra: <code>financeiro-internet</code> · Incoming <b>financeiro</b> · Outgoing <b>port1</b> · Source <b>rede-financeiro</b> · mesmo resto.`,
        `Teste no ${B('🗺️ Mapa da rede e testes')}: João → google.com, Ana → google.com.`,
      ],
      cli: '<code>config firewall address</code> e <code>config firewall policy</code>',
      tasks: [
        { text: 'João abre google.com', check: (w) => ok(w, 'pc-joao', 'google.com') },
        { text: 'Ana (Financeiro) abre google.com', check: (w) => ok(w, 'pc-ana', 'google.com') },
        { text: 'Só o necessário: João NÃO consegue SSH (TCP 22) para a internet', check: (w) => !ok(w, 'pc-joao', 'github.com', 'tcp', 22) && ok(w, 'pc-joao', 'github.com') },
        { text: 'Segmentação: João NÃO alcança o PC da Ana', check: (w) => !ok(w, 'pc-joao', 'pc-ana', 'icmp') },
      ],
      hints: [
        'Não abriu? No Mapa, o resultado mostra qual política foi usada e por que cada uma das outras não serviu.',
        'Erro clássico: esquecer o DNS no Service, ou deixar o NAT desligado. Os dois quebram a navegação.',
        'Não use "ALL" no Service: a missão confere que SSH para a internet continua bloqueado.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'impressora', module: 'Firewall na prática', emoji: '🖨️', title: 'Menor privilégio: a impressora', minutes: 10,
    pages: [
      {
        title: 'O chamado',
        html: `
<p>📞 <i>"Oi, aqui é o João, do Comercial. Preciso imprimir na impressora do Financeiro, a do Comercial quebrou."</i></p>
<p>Agora o Financeiro está numa VLAN separada, então o João não alcança mais nada lá. Hora de abrir uma exceção, mas <b>do jeito certo</b>.</p>
<h3>O jeito apressado</h3>
<p>"Cria uma política lan-matriz → rede-financeiro, Service ALL." Funciona em 30 segundos… e acaba com a segmentação que você acabou de fazer: o João (e qualquer vírus no PC dele) passa a alcançar os PCs do Financeiro, as pastas compartilhadas, tudo.</p>
<h3>O jeito certo: o mínimo para resolver o chamado</h3>
<ul>
<li><b>Quem?</b> A LAN da matriz (ou, ainda mais restrito, só o PC do João).</li>
<li><b>Para onde?</b> Só a impressora, não a rede inteira.</li>
<li><b>O quê?</b> Só impressão.</li>
</ul>
<p>Esse é o <b>princípio do menor privilégio</b>, a ideia mais importante de segurança de redes: cada liberação deve ser exatamente do tamanho da necessidade.</p>`,
      },
      {
        title: 'Montando a exceção',
        html: `
<p><b>1) O destino: só a impressora.</b> Um objeto em ${M('Policy & Objects › Addresses')}: <code>impressora-fin</code> = <code>10.10.30.10/32</code>. O <b>/32</b> é um único IP. Lembra da reserva de DHCP que fixou a impressora no .10? Sem ela, essa regra quebraria no dia em que o IP mudasse.</p>
<p><b>2) O serviço: só impressão.</b> Em ${M('Policy & Objects › Services')} já existe o <code>PRINTER</code> (TCP 9100, o protocolo de impressão direta da maioria das impressoras de rede). A página web da impressora (TCP 80) <b>não</b> é liberada: ninguém do Comercial precisa mexer na configuração dela.</p>
<p><b>3) A política:</b> port2 → financeiro · lan-matriz → impressora-fin · PRINTER · ACCEPT · <b>NAT desligado</b>.</p>
<p>Por que sem NAT? Entre redes internas não precisa disfarce, e o log (e a própria impressora) passam a mostrar o IP real de quem imprimiu.</p>
<h3>Repare na interface de saída</h3>
<p>A impressora está na VLAN <b>financeiro</b>, então o Outgoing Interface é <code>financeiro</code>, não port1 nem port2. Interface errada é um dos motivos mais comuns de "criei a política e não funcionou".</p>`,
        check: { q: 'O objeto 10.10.30.10/32 representa…', options: ['A rede inteira 10.10.30.x', 'Exatamente um IP', '32 IPs', 'Um IP público'], answer: 1, explain: '/32 = todos os bits são rede; sobra um único endereço.' },
      },
    ],
    quiz: [
      { q: 'O que é o princípio do menor privilégio?', options: ['Dar acesso total aos chefes', 'Liberar exatamente o necessário: quem, para onde e o quê', 'Bloquear tudo sempre', 'Usar senhas pequenas'], answer: 1, explain: 'Cada liberação do tamanho exato da necessidade.' },
    ],
    mission: {
      goal: 'Deixar o João imprimir na impressora do Financeiro, <b>e só imprimir</b>.',
      steps: [
        `${M('Policy & Objects › Addresses')} → ${B('+ Create New')}: <code>impressora-fin</code>, Subnet <code>10.10.30.10/32</code>.`,
        `${M('Firewall Policy')} → ${B('+ Create New')}: Name <code>comercial-impressora</code> · Incoming <b>port2</b> · Outgoing <b>financeiro</b> · Source <b>lan-matriz</b> · Destination <b>impressora-fin</b> · Service <b>PRINTER</b> · ${B('✔ ACCEPT')} · <b>NAT desligado</b>.`,
        'Teste no Mapa: o atalho "João → impressora" (TCP 9100) tem que passar; TCP 80 na impressora, não.',
      ],
      cli: '<code>config firewall address</code> → <code>edit "impressora-fin"</code>; <code>config firewall policy</code> → <code>edit 3</code>',
      tasks: [
        { text: 'João imprime (TCP 9100 na impressora)', check: (w) => ok(w, 'pc-joao', 'impressora', 'tcp', 9100) },
        { text: 'João NÃO acessa a página web da impressora (TCP 80)', check: (w) => !ok(w, 'pc-joao', 'impressora', 'tcp', 80) },
        { text: 'João continua SEM acesso ao PC da Ana', check: (w) => !ok(w, 'pc-joao', 'pc-ana', 'icmp') },
      ],
      hints: [
        'No Select Entries do campo Service, use a busca: digite "PRINT".',
        'Se a impressora "não responde", confira o Outgoing Interface: a impressora está na VLAN financeiro, não na port2.',
      ],
    },
  },
];
