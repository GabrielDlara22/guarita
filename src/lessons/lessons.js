// A aula: 12 capítulos, do "o que é um IP" até VPN IPsec e Security Rating.
// Cada capítulo tem teoria, quiz e uma missão com o passo a passo NO PAINEL (menus em inglês,
// como no equipamento) e a alternativa pelo CLI. A correção testa o comportamento da rede.
import { analyze } from '../core/analyzer.js';
import { rows } from '../core/config.js';
import { SCRIPTS } from './scripts.js';

// ---------------------------------------------------------------- ajudantes das missões
const probe = (w, from, to, proto = 'tcp', port = 443) => w.clone().trace({ from, to, proto, port });
const ok = (w, from, to, proto, port) => probe(w, from, to, proto, port).ok;
const ipOf = (w, h) => w.hostNet(w.host(h)).ip;
const iface = (w, fw, name) => w.iface(fw, name);
const ran = (ctx, re) => ctx.cmds.some((c) => re.test(c.line));
const traced = (ctx, pred) => ctx.traces.some(pred);
const policies = (w, fw) => rows(w.cfg(fw), 'firewall policy');
const M = (txt) => `<span class="menu-path">${txt}</span>`; // caminho de menu
const B = (txt) => `<span class="ui-btn">${txt}</span>`; // botão/campo da tela

const L = (o) => ({ ...o, setup: SCRIPTS[o.id].setup, mission: { ...o.mission, solution: SCRIPTS[o.id].solution } });

export const LESSONS = [
  // =====================================================================
  L({
    id: 'rede', emoji: '🌐', title: 'O que é uma rede e um IP', minutes: 6,
    content: `
<p>Uma <b>rede</b> é um grupo de equipamentos que conseguem conversar entre si: computadores, celulares, impressoras, câmeras, servidores. A <b>internet</b> é uma rede gigante feita de milhões de redes menores ligadas umas às outras.</p>
<h3>📬 Pense nos Correios</h3>
<p>Para uma carta chegar, ela precisa de um <b>endereço</b>. Na rede é igual: cada equipamento tem um <b>endereço IP</b>, quatro números de 0 a 255 separados por ponto:</p>
<div class="big-ip">192.168.10.100</div>
<p>As informações viajam em pedacinhos chamados <b>pacotes</b> (as "cartas"). Cada pacote leva o IP de <b>origem</b> (quem mandou) e o IP de <b>destino</b> (para quem vai).</p>
<h3>🏢 Rede local × internet</h3>
<ul>
<li><b>Rede local (LAN)</b>: os equipamentos dentro da empresa. Usam <b>IPs privados</b>, que só valem lá dentro: começam com <code>10.</code>, <code>172.16–31.</code> ou <code>192.168.</code>. Mil empresas podem usar o mesmo 192.168.10.100 sem conflito, igual a "apartamento 101" existir em vários prédios.</li>
<li><b>Internet (WAN)</b>: lá fora, cada endereço é único no mundo: o <b>IP público</b>. A empresa costuma ter um ou poucos, entregues pelo provedor.</li>
</ul>
<h3>🚪 E o firewall?</h3>
<p>É o <b>porteiro</b> entre a rede da empresa e a internet (e entre setores). Todo pacote que quer sair ou entrar passa por ele, e ele decide: <b>pode</b> ou <b>não pode</b>.</p>
<h3>🖥️ Conhecendo o painel</h3>
<p>À direita está o <b>painel web do firewall</b>, organizado como o do equipamento de verdade (os menus ficam em inglês, como no real):</p>
<table class="t">
<tr><th>Menu</th><th>Para que serve</th></tr>
<tr><td>${M('Dashboard')}</td><td>Resumo: status, quem pegou IP, rotas, VPNs</td></tr>
<tr><td>${M('Network')}</td><td>Portas, VLANs, DHCP e rotas</td></tr>
<tr><td>${M('Policy & Objects')}</td><td>As <b>regras</b> (políticas) e os objetos que elas usam</td></tr>
<tr><td>${M('Security Profiles')}</td><td>Filtro de sites, controle de aplicativos</td></tr>
<tr><td>${M('VPN')}</td><td>Túneis entre unidades</td></tr>
<tr><td>${M('Log & Report')}</td><td>O que passou e o que foi bloqueado</td></tr>
</table>
<p>No canto superior direito do painel fica o botão ${B('&gt;_')}: o <b>CLI Console</b>, a linha de comando. Tudo que se faz clicando também se faz por comando.</p>
<div class="lab-map">
<b>Nosso laboratório: a empresa "Café Brasil"</b><br>
🏢 <b>Matriz (São Paulo)</b>: firewall <code>FW-MATRIZ</code>, PCs do João (Comercial), da Maria (Marketing), notebook do Diretor, e o Financeiro (Ana + impressora).<br>
🏬 <b>Filial (Rio)</b>: firewall <code>FW-FILIAL</code>, PC da Carla e o <b>Servidor ERP</b> (o sistema da empresa).<br>
Para "entrar" em outro firewall, troque o <b>Logado em</b> no topo da tela.
</div>`,
    quiz: [
      { q: 'O que é um pacote?', options: ['Um programa instalado no PC', 'Um pedacinho de informação com origem e destino', 'Um cabo de rede', 'Um tipo de firewall'], answer: 1, explain: 'Toda comunicação é quebrada em pacotes, e cada um carrega o IP de origem e o de destino, como uma carta.' },
      { q: 'Qual destes é um IP privado (só vale dentro da empresa)?', options: ['8.8.8.8', '200.150.10.2', '192.168.10.100', '142.250.0.1'], answer: 2, explain: '192.168.x.x é uma das três faixas privadas (as outras são 10.x.x.x e 172.16–31.x.x).' },
      { q: 'Em qual menu do painel ficam as regras do que pode ou não passar?', options: ['Dashboard', 'Network', 'Policy & Objects', 'System'], answer: 2, explain: 'Policy & Objects › Firewall Policy é onde ficam as políticas.' },
    ],
    mission: {
      goal: 'Ver um pacote andando pela rede e descobrir por que a internet ainda não funciona.',
      steps: [
        `No topo da tela, clique em ${B('🗺️ Mapa da rede e testes')}.`,
        `Origem ${B('PC do João')}, Destino ${B('PC da Maria')}, Protocolo ${B('ICMP (ping)')} → ${B('🚀 Enviar pacote')}.`,
        `Agora clique no atalho ${B('João → google.com')} e leia o motivo da falha.`,
        `Volte em ${B('🖥️ Painel do firewall')} e abra ${M('Policy & Objects › Firewall Policy')}: a lista só tem a <b>Implicit Deny</b>.`,
      ],
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('rede') },
        { text: 'Mandar um ping do PC do João para o PC da Maria', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'pc-maria') },
        { text: 'Tentar abrir google.com pelo PC do João (vai falhar, e tudo bem!)', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'google.com') },
        { text: 'Abrir Policy & Objects › Firewall Policy', check: (w, ctx) => ran(ctx, /^gui:pol-policy/) },
      ],
      hints: ['O ping entre João e Maria funciona sem passar pelo firewall: os dois estão na mesma rede, e o switch entrega direto.', 'O google.com falha porque ainda NÃO existe nenhuma política liberando a saída. Quando nada casa, vale a "Implicit Deny" (política 0), que nega tudo.'],
      explore: true,
    },
  }),
  // =====================================================================
  L({
    id: 'mascara', emoji: '🧮', title: 'Máscara, rede e CIDR (o "/24")', minutes: 10,
    content: `
<p>Um IP tem duas partes: o <b>endereço da rua</b> (a rede) e o <b>número da casa</b> (o equipamento). Quem diz onde termina a rua e começa a casa é a <b>máscara</b> (no painel ela aparece como <i>Netmask</i>).</p>
<div class="big-ip"><span class="net">192.168.10</span>.<span class="host">100</span> &nbsp;/&nbsp; <span class="net">255.255.255</span>.<span class="host">0</span></div>
<p>Onde a máscara tem <b>255</b>, o número é "rua" (rede). Onde tem <b>0</b>, é "casa" (host). Então todos os <code>192.168.10.<i>alguma coisa</i></code> moram na mesma rua e conversam direto.</p>
<h3>🔢 Por que 255? Os bits</h3>
<p>Por dentro, cada número é um byte: 8 bits (zeros e uns). 255 = <code>11111111</code>. A máscara é uma fila de <b>uns</b> (rede) seguida de <b>zeros</b> (hosts). O <b>CIDR</b> é só a contagem de uns: 255.255.255.0 tem 24 uns → <b>/24</b>. No painel, os campos <i>IP/Netmask</i> aceitam os dois jeitos: <code>192.168.10.1/24</code> ou <code>192.168.10.1/255.255.255.0</code>.</p>
<div data-widget="calc"></div>
<h3>📏 Tamanhos mais comuns</h3>
<table class="t">
<tr><th>CIDR</th><th>Netmask</th><th>Endereços</th><th>PCs</th><th>Uso típico</th></tr>
<tr><td>/24</td><td>255.255.255.0</td><td>256</td><td>254</td><td>rede de um escritório</td></tr>
<tr><td>/25</td><td>255.255.255.128</td><td>128</td><td>126</td><td>meia rede</td></tr>
<tr><td>/26</td><td>255.255.255.192</td><td>64</td><td>62</td><td>um setor</td></tr>
<tr><td>/30</td><td>255.255.255.252</td><td>4</td><td>2</td><td>link entre 2 roteadores</td></tr>
<tr><td>/32</td><td>255.255.255.255</td><td>1</td><td>1</td><td>um único equipamento</td></tr>
<tr><td>/0</td><td>0.0.0.0</td><td>todos</td><td>—</td><td>"qualquer lugar" (rota padrão)</td></tr>
</table>
<p>Por que "PCs" é 2 a menos? O <b>primeiro</b> endereço é o nome da rede (<code>192.168.10.0</code>) e o <b>último</b> é o <b>broadcast</b> (<code>192.168.10.255</code>, "falar com todos").</p>
<h3>🚦 Gateway e rotas</h3>
<p>Se o destino está na mesma rede, o PC entrega direto. Se está <b>fora</b>, ele entrega ao <b>gateway</b>: aqui, o firewall (<code>192.168.10.1</code>). O firewall, por sua vez, consulta a <b>tabela de rotas</b>: "para tal rede, saio por tal porta". No painel ela aparece em ${M('Dashboard › Network')}, no quadro <i>Routing</i>.</p>`,
    quiz: [
      { q: 'Quantos PCs cabem numa rede /24?', options: ['24', '254', '256', '1024'], answer: 1, explain: '256 endereços, menos o de rede e o de broadcast = 254.' },
      { q: 'Qual é o endereço de REDE de 192.168.10.37/24?', options: ['192.168.10.1', '192.168.10.0', '192.168.10.255', '192.168.0.0'], answer: 1, explain: 'Com /24, os 3 primeiros números são a rede; o último vira 0.' },
      { q: 'O PC 192.168.10.5/24 quer falar com 192.168.11.5. O que ele faz?', options: ['Entrega direto, é a mesma rede', 'Manda para o gateway, é outra rede', 'Desiste', 'Pergunta ao DHCP'], answer: 1, explain: 'O terceiro número mudou (10 → 11): com /24 isso é outra "rua", então vai pelo gateway.' },
      { q: '/26 é igual a qual Netmask?', options: ['255.255.255.0', '255.255.255.192', '255.255.255.252', '255.255.0.0'], answer: 1, explain: '26 uns: 24 nos três primeiros bytes + 2 no último (11000000 = 192).' },
    ],
    mission: {
      goal: 'Brincar com a calculadora, acertar o quiz e encontrar a tabela de rotas do firewall.',
      steps: [
        'Teste na calculadora acima: <code>10.0.0.5/26</code>, <code>172.16.4.1/30</code>, <code>192.168.1.1/32</code>.',
        `No painel, abra ${M('Dashboard › Network')} e veja o quadro <b>Routing</b>: a rede <code>0.0.0.0/0</code> é a rota padrão (para a internet).`,
        `Abra também ${M('Network › Static Routes')}: é ali que a rota padrão foi criada.`,
      ],
      cli: '<code>get router info routing-table all</code>',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('mascara') },
        { text: 'Ver a tabela de rotas (Dashboard › Network ou CLI)', check: (w, ctx) => ran(ctx, /^(gui:dash-network|get router info routing-table)/) },
        { text: 'Abrir Network › Static Routes', check: (w, ctx) => ran(ctx, /^gui:net-routes/) },
      ],
      hints: ['No quadro Routing, "Connected" = rede ligada direto numa porta do firewall; "Static" = rota criada à mão. A 0.0.0.0/0 diz: "qualquer destino que eu não conheço, mando para o provedor (203.0.113.1) pela port1".'],
      explore: true,
    },
  }),
  // =====================================================================
  L({
    id: 'dhcp', emoji: '🏷️', title: 'MAC, DHCP e ARP', minutes: 10,
    content: `
<h3>🔖 MAC: o "CPF" da placa de rede</h3>
<p>Toda placa de rede sai de fábrica com um <b>endereço MAC</b> único, tipo <code>a4:83:e7:9c:00:07</code>. Os 3 primeiros pares dizem o fabricante (<code>a4:83:e7</code> = Apple). O <b>IP</b> pode mudar (é o endereço onde você mora hoje); o <b>MAC</b> não muda (é a sua identidade).</p>
<h3>🙋 DHCP: a recepção que entrega o crachá</h3>
<p>Ninguém digita IP em cada PC na mão. Quando um PC liga, ele grita "alguém me dá um IP?" e o <b>DHCP Server</b> (aqui, o próprio firewall) responde com um "empréstimo" (<i>lease</i>):</p>
<ul><li>um IP da faixa (<i>Address range</i>, ex.: 192.168.10.100 a .199)</li><li>a máscara (<i>Netmask</i>)</li><li>o <b>gateway</b> (<i>Default gateway</i>: por onde sair)</li><li>o <b>DNS</b> (<i>DNS server</i>: quem traduz nomes em IPs)</li></ul>
<p>No painel, o DHCP <b>fica dentro da interface</b>: ${M('Network › Interfaces')} → edite a porta → seção <b>DHCP Server</b>.</p>
<p>Se ninguém responde, o Windows inventa um IP <code>169.254.x.x</code> (APIPA). <b>Viu 169.254? É problema de DHCP.</b></p>
<h3>👀 Onde ver quem pegou IP (e o MAC de cada um)</h3>
<p>${M('Dashboard › Network')}, quadro <b>DHCP</b>: mostra IP, <b>MAC Address</b>, nome e fabricante de cada máquina. É ali que, no dia a dia, se "pega o MAC da máquina".</p>
<h3>📌 Reserva de IP pelo MAC</h3>
<p>Impressoras, servidores e o notebook do chefe precisam ter sempre o <b>mesmo IP</b>, senão as regras do firewall param de valer quando o IP muda. A solução é a <b>reserva</b>: "o MAC tal sempre recebe o IP tal". Há dois caminhos no painel:</p>
<ul>
<li>Rápido: no quadro DHCP, botão ${B('Create DHCP Reservation')}. Fixa o IP que a máquina já tem.</li>
<li>Escolhendo o IP: ${M('Network › Interfaces')} → edite a interface → DHCP Server → ${B('Advanced')} → <b>IP address assignment rules</b> → ${B('+ Create New')}.</li>
</ul>
<h3>📣 ARP: "quem tem o IP tal?"</h3>
<p>Na rede local, a entrega final é feita pelo MAC. O ARP é o grito "quem é 192.168.10.101? me fala seu MAC!". Pelo CLI, a tabela ARP também mostra os MACs: <code>get system arp</code>.</p>`,
    quiz: [
      { q: 'Um PC está com IP 169.254.33.10. O que isso indica?', options: ['Está tudo certo', 'Ele não conseguiu IP do DHCP', 'Está com vírus', 'É um IP público'], answer: 1, explain: '169.254.x.x (APIPA) é o IP que o sistema inventa quando nenhum DHCP responde.' },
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
      ],
      cli: '<code>get system arp</code> e depois <code>config system dhcp server</code> → <code>edit 1</code> → <code>config reserved-address</code>',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('dhcp') },
        { text: 'Descobrir o MAC (Dashboard › Network ou get system arp)', check: (w, ctx) => ran(ctx, /^(gui:dash-network|get sys(tem)? arp|execute dhcp lease-list)/) },
        { text: 'O notebook do Diretor recebe 192.168.10.50', check: (w) => ipOf(w, 'note-diretor') === '192.168.10.50' },
      ],
      hints: [
        'O MAC do notebook do Diretor começa com a4:83:e7 (Apple). Ele aparece no quadro DHCP de Dashboard › Network.',
        'O botão "Create DHCP Reservation" fixa o IP ATUAL (192.168.10.10x). Como a missão pede o .50, use o caminho pela interface: Network › Interfaces › port2 › Advanced › IP address assignment rules.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'vlan', emoji: '🧱', title: 'VLANs: separando o Financeiro', minutes: 12,
    content: `
<p>Hoje todo mundo da matriz está na mesma rede (192.168.10.0/24). Isso significa que <b>qualquer PC conversa direto com qualquer outro</b>, sem passar pelo firewall. Se o PC do João pegar um vírus, ele enxerga o PC do Financeiro.</p>
<h3>🏘️ VLAN = condomínios separados no mesmo terreno</h3>
<p>Uma <b>VLAN</b> (rede local virtual) divide um mesmo cabo/switch em redes isoladas. Cada VLAN tem um <b>número</b> (<i>VLAN ID</i>, de 1 a 4094) e vira uma rede própria, com seu próprio IP e DHCP. Para ir de uma VLAN a outra, o pacote <b>obrigatoriamente passa pelo firewall</b>, e aí podemos controlar.</p>
<p>No switch, as portas onde estão os PCs do Financeiro foram marcadas como <b>VLAN 30</b>. Por isso a Ana e a impressora estão <b>sem rede</b> agora: o firewall ainda não tem a VLAN 30. Repare em ${M('Network › Interfaces')}: dentro da port2 ainda não existe nenhuma VLAN.</p>
<h3>🛠️ O formulário <i>New Interface</i></h3>
<table class="t">
<tr><th>Campo</th><th>Valor</th><th>O que significa</th></tr>
<tr><td>Name</td><td><code>financeiro</code></td><td>nome da interface</td></tr>
<tr><td>Type</td><td>VLAN</td><td>rede virtual dentro de uma porta</td></tr>
<tr><td>Interface</td><td>port2</td><td>a porta física "mãe"</td></tr>
<tr><td>VLAN ID</td><td>30</td><td>o número combinado com o switch</td></tr>
<tr><td>Role</td><td>LAN</td><td>é uma rede interna</td></tr>
<tr><td>IP/Netmask</td><td><code>10.10.30.1/24</code></td><td>o IP do firewall nessa rede = gateway do Financeiro</td></tr>
<tr><td>Administrative Access</td><td>PING</td><td>o que pode acessar o <b>próprio</b> firewall por aqui (só ping)</td></tr>
<tr><td>DHCP Server</td><td>ligado</td><td>faixa 10.10.30.100 – 10.10.30.150</td></tr>
</table>
<p>A impressora vai ter IP fixo <code>10.10.30.10</code> por reserva de MAC (<code>00:26:ab:42:91:0c</code>), como no capítulo anterior.</p>`,
    quiz: [
      { q: 'Por que separar setores em VLANs?', options: ['Para a internet ficar mais rápida', 'Para o tráfego entre setores passar pelo firewall e poder ser controlado', 'Porque o switch exige', 'Para economizar IPs'], answer: 1, explain: 'Dentro da mesma rede o switch entrega direto; entre VLANs, só passando pelo firewall, onde existem regras.' },
      { q: 'No formulário de VLAN, o campo "Interface" é…', options: ['O nome da VLAN', 'A porta física onde a VLAN "mora"', 'O IP do firewall', 'O DNS'], answer: 1, explain: 'A VLAN é criada dentro de uma porta física (aqui, a port2).' },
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
  }),
  // =====================================================================
  L({
    id: 'politicas', emoji: '📜', title: 'Políticas: liberando a internet', minutes: 15,
    content: `
<p>As <b>políticas</b> (${M('Policy & Objects › Firewall Policy')}) são o coração do firewall. O formulário <i>New Policy</i> responde a perguntas simples:</p>
<table class="t">
<tr><th>Campo no painel</th><th>Pergunta</th><th>Exemplo</th></tr>
<tr><td>Incoming Interface</td><td>Por onde o pacote <b>entra</b>?</td><td>port2 (LAN)</td></tr>
<tr><td>Outgoing Interface</td><td>Por onde ele vai <b>sair</b>?</td><td>port1 (internet)</td></tr>
<tr><td>Source</td><td><b>Quem</b> está pedindo?</td><td>lan-matriz</td></tr>
<tr><td>Destination</td><td>Para <b>onde</b> vai?</td><td>all (qualquer lugar)</td></tr>
<tr><td>Service</td><td>Qual <b>porta/protocolo</b>?</td><td>HTTP, HTTPS, DNS, PING</td></tr>
<tr><td>Action</td><td>E aí, <b>pode</b>?</td><td>ACCEPT / DENY</td></tr>
<tr><td>NAT</td><td>Troca o IP na saída?</td><td>ligado para a internet</td></tr>
</table>
<p>Para escolher os itens, clique no ${B('+')} de cada campo: abre o painel lateral <b>Select Entries</b>.</p>
<h3>⬇️ Políticas são lidas de cima para baixo</h3>
<p>O firewall testa a primeira linha da lista, depois a segunda… <b>A primeira que servir decide</b>. Se nenhuma servir, vale a última linha, que sempre existe: <b>Implicit Deny</b> (nega tudo).</p>
<h3>🎭 NAT: o "disfarce" na saída</h3>
<p>IPs privados (192.168...) não existem na internet: se o pacote sair com eles, a resposta nunca volta. O <b>NAT</b> troca o IP do PC pelo IP público do firewall (203.0.113.10) na ida e desfaz a troca na volta. No formulário: chave <b>NAT</b> ligada, com <i>Use Outgoing Interface Address</i>.</p>
<h3>🔁 A volta é automática</h3>
<p>Liberou a ida (PC → site)? A resposta volta sozinha, porque o firewall <b>lembra da conversa</b> (é "stateful"). Você só cria políticas no sentido de quem <b>inicia</b> a conexão.</p>
<h3>🪤 A pegadinha do DNS</h3>
<p>Antes de abrir google.com, o PC pergunta ao <b>DNS</b> (UDP 53) qual o IP do site. Se você liberar só HTTP/HTTPS e esquecer o DNS, <b>nenhum site abre</b>. Clássico!</p>
<h3>🧩 Objetos: dê nome às redes</h3>
<p>Em vez de escrever IPs nas políticas, criamos <b>objetos</b> em ${M('Policy & Objects › Addresses')}: <code>lan-matriz = 192.168.10.0/24</code>. Fica legível e, se a rede mudar, você altera num lugar só.</p>`,
    quiz: [
      { q: 'Nenhuma política serviu para um pacote. O que acontece?', options: ['Passa, porque nada proíbe', 'É bloqueado pela Implicit Deny', 'O firewall reinicia', 'Vai para a primeira política'], answer: 1, explain: 'Tudo que não é explicitamente permitido é negado.' },
      { q: 'Liberei só HTTP e HTTPS para a internet. Os sites abrem?', options: ['Sim', 'Não: o DNS (porta 53) ficou bloqueado', 'Só no Chrome', 'Só os sites brasileiros'], answer: 1, explain: 'Sem DNS o PC não descobre o IP do site.' },
      { q: 'Numa política da LAN para a internet, o campo "Incoming Interface" é…', options: ['port1 (WAN)', 'port2 (LAN)', 'any', 'all'], answer: 1, explain: 'O tráfego ENTRA no firewall pela LAN (port2) e SAI pela WAN (port1).' },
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
        'Não abriu? No Mapa, o resultado mostra qual política foi usada e por que cada uma das outras não serviu. Também dá para usar o botão "Policy Lookup" na tela de Firewall Policy.',
        'Erro clássico: esquecer o DNS no Service, ou deixar o NAT desligado. Os dois quebram a navegação.',
        'Não use "ALL" no Service: a missão confere que SSH para a internet continua bloqueado.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'impressora', emoji: '🖨️', title: 'Liberando só o necessário: a impressora', minutes: 8,
    content: `
<p>Chamado: <i>"O João, do Comercial, precisa imprimir na impressora do Financeiro."</i></p>
<p>Um técnico apressado criaria uma política "lan-matriz → rede-financeiro, Service ALL". Funciona… e também libera o João a acessar os <b>PCs do Financeiro</b>, compartilhamentos, tudo. O jeito certo segue o <b>princípio do menor privilégio</b>: libere <b>exatamente</b> o que foi pedido e nada mais.</p>
<ul>
<li><b>Destination</b>: só a impressora. Um objeto <code>impressora-fin</code> = <code>10.10.30.10/32</code> (o <b>/32</b> é um único IP; lembra da reserva que fizemos?).</li>
<li><b>Service</b>: só impressão, <code>PRINTER</code> (TCP 9100). Veja os serviços prontos em ${M('Policy & Objects › Services')}.</li>
<li><b>NAT desligado</b>: entre redes internas não precisa disfarce; assim a impressora vê o IP real de quem imprimiu (bom para auditoria).</li>
</ul>
<p>Viu por que a reserva de DHCP importava? Se o IP da impressora mudasse, essa política quebraria.</p>`,
    quiz: [
      { q: 'O que significa um objeto 10.10.30.10/32?', options: ['A rede inteira 10.10.30.x', 'Exatamente um IP: 10.10.30.10', '32 IPs', 'Um IP público'], answer: 1, explain: '/32 = todos os 32 bits são "rede", sobra só um endereço.' },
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
  }),
  // =====================================================================
  L({
    id: 'webfilter', emoji: '🛡️', title: 'Web Filter: bloqueando categorias', minutes: 10,
    content: `
<p>A política libera HTTPS, mas e <b>quais</b> sites? Bloquear site por site é impossível: existem bilhões. Os firewalls de nova geração usam um <b>banco de categorias</b> mantido pelo fabricante: cada site do mundo é classificado ("Redes sociais", "Apostas", "Phishing"...). Você só diz o que fazer com cada categoria.</p>
<h3>🧱 Security Profiles</h3>
<p>O filtro web é um <b>perfil</b> (${M('Security Profiles › Web Filter')}): você cria uma vez e "pendura" nas políticas que quiser. A política decide <b>se</b> passa; o perfil inspeciona <b>o conteúdo</b> do que passou.</p>
<p>No formulário do perfil, em <b>Category Based Filter</b>, cada categoria tem três ações:</p>
<ul><li>${B('✔ Allow')}: libera</li><li>${B('👁 Monitor')}: libera, mas registra no log</li><li>${B('⊘ Block')}: bloqueia e mostra a página de bloqueio</li></ul>
<div data-widget="categories"></div>
<p>Depois, edite a política e, em <b>Security Profiles</b>, ligue a chave <b>Web Filter</b> escolhendo o perfil.</p>`,
    quiz: [
      { q: 'O que o Web Filter faz que a política sozinha não faz?', options: ['Decide a porta', 'Olha QUAL site está sendo acessado e age pela categoria', 'Dá IP aos PCs', 'Cria VPN'], answer: 1, explain: 'A política vê IPs e portas; o filtro web entende o nome do site e a categoria dele.' },
      { q: 'Criei o perfil, mas nada é bloqueado. O que faltou?', options: ['Reiniciar o firewall', 'Ligar o perfil na política (Security Profiles › Web Filter)', 'Criar uma VLAN', 'Desligar o NAT'], answer: 1, explain: 'Um perfil só vale quando está aplicado numa política.' },
    ],
    mission: {
      goal: 'Bloquear apostas, redes sociais, streaming, malware e phishing para a matriz e o Financeiro.',
      steps: [
        `${M('Security Profiles › Web Filter')} → ${B('+ Create New')}: Name <code>padrao</code>.`,
        `Em Category Based Filter, marque ${B('⊘ Block')} em: <b>3</b> Apostas, <b>4</b> Redes sociais, <b>5</b> Streaming de vídeo, <b>14</b> Malware, <b>15</b> Phishing → ${B('OK')}.`,
        `${M('Policy & Objects › Firewall Policy')}: edite <b>lan-internet</b> → Security Profiles → ligue <b>Web Filter</b> → <code>padrao</code> → ${B('OK')}.`,
        `Faça o mesmo na <b>financeiro-internet</b>.`,
      ],
      cli: '<code>config webfilter profile</code> → <code>config ftgd-wf</code> → <code>config filters</code>',
      tasks: [
        { text: 'João NÃO abre youtube.com (e o Google continua abrindo)', check: (w) => !ok(w, 'pc-joao', 'youtube.com') && ok(w, 'pc-joao', 'google.com') },
        { text: 'João NÃO abre facebook.com nem apostavip.bet', check: (w) => !ok(w, 'pc-joao', 'facebook.com') && !ok(w, 'pc-joao', 'apostavip.bet') },
        { text: 'Ana NÃO cai no golpe premio-pix.click (phishing)', check: (w) => !ok(w, 'pc-ana', 'premio-pix.click') && ok(w, 'pc-ana', 'banco.com.br') },
      ],
      hints: [
        'Na tela de Firewall Policy, a coluna "Security Profiles" mostra "WEB padrao" nas políticas onde o perfil está ligado. Se mostra "no-inspection", faltou ligar.',
        'Depois de testar, abra Log & Report › Forward Traffic: os bloqueios aparecem com o motivo.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'excecao', emoji: '🔓', title: 'Liberar o que está bloqueado (exceções e ordem)', minutes: 15,
    content: `
<p>Chamado do dia a dia: <i>"A Maria do Marketing precisa do YouTube e do Instagram para trabalhar."</i> Mas o resto da empresa deve continuar bloqueado.</p>
<h3>1️⃣ Identificar a Maria de forma confiável</h3>
<p>Ela pega IP por DHCP: hoje é 192.168.10.101, amanhã pode ser outro. A saída é um objeto pelo <b>MAC</b>: em ${M('Policy & Objects › Addresses')}, Type <b>Device (MAC Address)</b>.</p>
<h3>2️⃣ Um perfil com exceções</h3>
<p>No perfil de Web Filter existe a seção <b>Static URL Filter</b>: uma lista de sites com ação própria. A ação <b>Exempt</b> (isento) faz o filtro <b>pular a checagem de categoria</b> para aquele domínio (e subdomínios). Vamos criar um perfil novo, <code>marketing</code>, com as mesmas categorias bloqueadas e a lista de exceções.</p>
<h3>3️⃣ A ordem das políticas</h3>
<p>A política nova da Maria vai ser criada <b>no fim</b> da lista, embaixo da lan-internet. Mas a Maria também está na lan-matriz, então a <b>lan-internet casa primeiro</b> e ela continua bloqueada! No painel, <b>arraste</b> a linha da política nova para cima da lan-internet.</p>
<p>Regra de ouro: <b>as mais específicas em cima, as mais genéricas embaixo.</b></p>
<p>💡 O botão ${B('🔍 Policy Lookup')} da tela de Firewall Policy diz qual política casaria com um tráfego. Use para conferir.</p>`,
    quiz: [
      { q: 'Criei a política de exceção da Maria, mas ela continua bloqueada. O que verificar primeiro?', options: ['Se o cabo está ligado', 'Se a política dela está ACIMA da política geral', 'Se o YouTube saiu do ar', 'Se o firewall tem antivírus'], answer: 1, explain: 'A primeira que casa decide. A política geral, estando antes, "rouba" o tráfego.' },
      { q: 'Por que usar o MAC em vez do IP da Maria?', options: ['MAC é mais bonito', 'O IP dela pode mudar pelo DHCP; o MAC não', 'IP não funciona em políticas', 'MAC é mais rápido'], answer: 1, explain: 'Identidade estável = política que não quebra sozinha.' },
    ],
    mission: {
      goal: 'Liberar YouTube e Instagram <b>só</b> para a Maria, mantendo os outros bloqueios dela e de todo mundo.',
      steps: [
        `${M('Policy & Objects › Addresses')} → ${B('+ Create New')}: <code>maria-mkt</code> · Type <b>Device (MAC Address)</b> · MAC <code>a4:83:e7:5b:20:02</code>.`,
        `${M('Security Profiles › Web Filter')} → ${B('+ Create New')}: <code>marketing</code> · Block nas categorias 3, 4, 5, 14 e 15 · ligue <b>Static URL Filter</b> → ${B('+ Create New')} duas vezes: <code>youtube.com</code> e <code>instagram.com</code>, Action <b>Exempt</b>.`,
        `${M('Firewall Policy')} → ${B('+ Create New')}: <code>marketing-liberado</code> · port2 → port1 · Source <b>maria-mkt</b> · Destination all · HTTP, HTTPS, DNS, PING · ACCEPT · NAT · Web Filter <b>marketing</b>.`,
        `<b>Arraste</b> a linha <i>marketing-liberado</i> para cima da <i>lan-internet</i>.`,
      ],
      cli: '<code>config firewall address</code> (type mac), <code>config webfilter urlfilter</code>, <code>config webfilter profile</code> e <code>move 4 before 1</code>',
      tasks: [
        { text: 'Maria abre youtube.com e instagram.com', check: (w) => ok(w, 'pc-maria', 'youtube.com') && ok(w, 'pc-maria', 'instagram.com') },
        { text: 'Maria continua SEM facebook.com e apostas', check: (w) => !ok(w, 'pc-maria', 'facebook.com') && !ok(w, 'pc-maria', 'apostavip.bet') },
        { text: 'João continua SEM YouTube', check: (w) => !ok(w, 'pc-joao', 'youtube.com') },
      ],
      hints: [
        'Criou tudo e a Maria ainda não abre o YouTube? Olhe a ordem na tela de Firewall Policy: a marketing-liberado precisa estar ACIMA da lan-internet. Arraste a linha.',
        'Confirme com 🔍 Policy Lookup: Incoming port2, Source 192.168.10.101 (IP da Maria), Destination youtube.com, porta 443.',
        'Se a Maria abrir o Facebook, o perfil marketing ficou sem o Block na categoria 4.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'appctrl', emoji: '📱', title: 'Application Control', minutes: 8,
    content: `
<p>Alguns programas não são "sites": torrent, jogos, proxies anônimos como o Tor. Eles trocam de porta e de servidor o tempo todo para escapar das regras. O <b>Application Control</b> reconhece o programa pelo <b>jeito que ele conversa</b> (a assinatura do tráfego), não pela porta.</p>
<p>Funciona igual ao Web Filter: um <b>perfil</b> em ${M('Security Profiles › Application Control')}, com uma ação por <b>categoria</b> de aplicação (P2P, Game, Proxy, Video/Audio…) e, se quiser, <b>Application Overrides</b> para tratar um app específico diferente da categoria dele (ex.: bloquear Video/Audio mas liberar o Spotify).</p>
<p>Depois, na política: Security Profiles → chave <b>Application Control</b>.</p>
<p>⚠️ Proxies anônimos são especialmente perigosos: servem justamente para <b>driblar o Web Filter</b>. Bloqueá-los fecha a brecha.</p>`,
    quiz: [
      { q: 'Por que bloquear a categoria "Proxy"?', options: ['Porque deixa o PC lento', 'Porque proxies servem para driblar o filtro web', 'Porque é ilegal', 'Não precisa bloquear'], answer: 1, explain: 'Com um proxy anônimo o usuário "esconde" o site de verdade do filtro.' },
    ],
    mission: {
      goal: 'Bloquear torrent, jogos e proxies anônimos em toda a empresa, sem atrapalhar o Teams.',
      steps: [
        `${M('Security Profiles › Application Control')} → ${B('+ Create New')}: Name <code>padrao</code>.`,
        `Em Categories, marque ${B('⊘ Block')} em <b>P2P</b>, <b>Proxy</b> e <b>Game</b> → ${B('OK')}.`,
        `${M('Firewall Policy')}: edite <b>lan-internet</b> e <b>financeiro-internet</b> → ligue <b>Application Control</b> → <code>padrao</code>.`,
      ],
      cli: '<code>config application list</code> → <code>config entries</code> → <code>set category P2P Proxy Game</code>',
      tasks: [
        { text: 'João NÃO usa o proxy-livre.net (Tor)', check: (w) => !ok(w, 'pc-joao', 'proxy-livre.net') },
        { text: 'Ana NÃO joga em jogosonline.gg', check: (w) => !ok(w, 'pc-ana', 'jogosonline.gg') },
        { text: 'O Teams continua funcionando (teams.microsoft.com)', check: (w) => ok(w, 'pc-joao', 'teams.microsoft.com') },
      ],
      hints: ['A coluna Security Profiles da lista de políticas mostra "APP padrao" quando o perfil está ligado.', 'O Teams é da categoria Collaboration: deixe-a em Monitor ou Allow.'],
    },
  }),
  // =====================================================================
  L({
    id: 'vpn', emoji: '🔐', title: 'VPN IPsec: ligando matriz e filial', minutes: 25,
    content: `
<p>O Servidor ERP fica na <b>filial do Rio</b> (192.168.20.10). A matriz precisa acessá-lo. Mas IP privado <b>não anda pela internet</b>! A solução é uma <b>VPN site a site</b>: um <b>túnel criptografado</b> entre os dois firewalls, pela internet.</p>
<h3>🚇 Como funciona o túnel</h3>
<p>O pacote original (192.168.10.100 → 192.168.20.10) é <b>embrulhado e criptografado</b> dentro de outro pacote (203.0.113.10 → 198.51.100.20, os IPs públicos). Na filial, o firewall desembrulha e entrega. Quem estiver no meio do caminho só vê bytes embaralhados.</p>
<h3>🤝 As duas fases do IPsec</h3>
<table class="t">
<tr><th></th><th>Phase 1 (IKE)</th><th>Phase 2 (IPsec)</th></tr>
<tr><td>Analogia</td><td>Os dois porteiros se apresentam e combinam um código secreto</td><td>Combinam QUAIS redes podem passar pelo túnel</td></tr>
<tr><td>No painel</td><td>Remote Gateway (IP Address), IKE Version, <b>Pre-shared Key</b>, <b>Phase 1 Proposal</b> (Encryption/Authentication), Diffie-Hellman Group</td><td><b>Phase 2 Selectors</b>: Local Address e Remote Address (espelhados nos dois lados)</td></tr>
</table>
<h3>🧙 O IPsec Wizard</h3>
<p>No dia a dia quase todo mundo usa ${M('VPN › IPsec Wizard')} (Site to Site). Em 4 telas ele cria <b>tudo</b>: o túnel (fase 1 e 2), os objetos das redes, a <b>rota</b> para a rede remota e as <b>duas políticas</b> (ida e volta). Depois, em ${M('VPN › IPsec Tunnels')}, dá para editar o túnel (vira "Custom") e ajustar a criptografia.</p>
<h3>🔑 O combinado com o técnico do Rio</h3>
<table class="t">
<tr><td>IKE Version</td><td>2</td></tr>
<tr><td>Pre-shared Key</td><td><code>CafeBrasil@2026</code></td></tr>
<tr><td>Phase 1 Proposal</td><td><code>AES256 / SHA256</code>, DH group <code>14</code></td></tr>
<tr><td>Matriz</td><td>IP público 203.0.113.10, rede 192.168.10.0/24</td></tr>
<tr><td>Filial</td><td>IP público 198.51.100.20, rede 192.168.20.0/24</td></tr>
</table>
<p>⚠️ O técnico do Rio já configurou o lado dele (túnel <code>vpn-matriz</code>), mas <b>alguma coisa não bate</b>. A tela ${M('VPN › IPsec Tunnels')} mostra o túnel <b>▼ Down</b> com o motivo, e o editar do túnel mostra a dica. Para ver o lado de lá, troque o <b>Logado em</b> para <code>FW-FILIAL</code>.</p>`,
    quiz: [
      { q: 'A Phase 1 subiu, mas a Phase 2 não. O mais provável é:', options: ['Pre-shared Key errada', 'As redes (Phase 2 Selectors) não estão espelhadas nos dois lados', 'Sem internet', 'Cabo solto'], answer: 1, explain: 'Senha errada derruba a fase 1. Na fase 2 o clássico é Local/Remote Address não espelhados.' },
      { q: 'O IPsec Wizard (Site to Site) cria, além do túnel…', options: ['Só o túnel', 'Objetos das redes, a rota e as políticas de ida e volta', 'Um usuário VPN', 'Um perfil de Web Filter'], answer: 1, explain: 'É por isso que ele é tão usado: entrega a VPN funcionando de ponta a ponta (se o outro lado bater).' },
    ],
    mission: {
      goal: 'Montar a VPN do lado da matriz, descobrir o que o técnico do Rio errou e corrigir. Objetivo final: o João acessa o ERP (TCP 8069).',
      steps: [
        `${M('VPN › IPsec Wizard')}: Name <code>vpn-filial</code> · Template <b>Site to Site</b> · No NAT between sites → ${B('Next')}.`,
        `Remote IP address <code>198.51.100.20</code> · Outgoing Interface <b>port1</b> · Pre-shared key <code>CafeBrasil@2026</code> → ${B('Next')}.`,
        `Local interface <b>port2</b> · Local subnets <code>192.168.10.0/24</code> · Remote Subnets <code>192.168.20.0/24</code> → ${B('Next')} → ${B('Create')}.`,
        `${M('VPN › IPsec Tunnels')}: o túnel está Down? Edite o <b>vpn-filial</b> e, em Phase 1 Proposal, deixe <b>só AES256 / SHA256</b> (remova os outros pares).`,
        `Troque <b>Logado em</b> → FW-FILIAL → ${M('VPN › IPsec Tunnels')} → edite <b>vpn-matriz</b> e corrija o que o técnico errou (compare com o combinado).`,
        `Teste no Mapa: "João → ERP (filial)".`,
      ],
      cli: '<code>config vpn ipsec phase1-interface</code>, <code>phase2-interface</code>, <code>router static</code> e as políticas. Para investigar: <code>diagnose debug application ike -1</code> + <code>diagnose debug enable</code>',
      tasks: [
        { text: 'Phase 1 e Phase 2 do túnel vpn-filial UP', check: (w) => w.clone().negotiate('FW-MATRIZ', 'vpn-filial').up },
        { text: 'João acessa o ERP na filial (TCP 8069)', check: (w) => ok(w, 'pc-joao', 'srv-erp', 'tcp', 8069) },
        { text: 'Carla (filial) pinga o PC do João', check: (w) => ok(w, 'pc-carla', 'pc-joao', 'icmp') },
        { text: 'Criptografia forte nos dois lados (só AES256 / SHA256)', check: (w) => ['FW-MATRIZ', 'FW-FILIAL'].every((fw) => rows(w.cfg(fw), 'vpn ipsec phase1-interface').every((p) => p.proposal.length === 1 && p.proposal[0] === 'aes256-sha256')) },
      ],
      hints: [
        'Em VPN › IPsec Tunnels, a coluna Status mostra o motivo da queda. Dentro do Edit do túnel aparece a dica em amarelo.',
        'Os erros do técnico do Rio estão na Phase 1 do vpn-matriz: a criptografia (Phase 1 Proposal) e a Pre-shared Key (compare letra por letra com a combinada).',
        'Pelo CLI Console, "diagnose debug application ike -1" e depois "diagnose debug enable" mostram a negociação passo a passo, como no equipamento.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'troubleshoot', emoji: '🔎', title: 'Troubleshooting: o chamado do Financeiro', minutes: 20,
    content: `
<p>📞 Chamado: <i>"Sou a Ana, do Financeiro. O pessoal do Comercial já usa o ERP da filial, mas no meu PC não abre!"</i></p>
<p>Hora de investigar como um analista de verdade, de baixo para cima:</p>
<ol>
<li><b>O PC tem IP?</b> ${M('Dashboard › Network')} → DHCP (sim, 10.10.30.x).</li>
<li><b>Existe rota</b> para o destino? ${M('Dashboard › Network')} → Routing.</li>
<li><b>Qual política casa?</b> ${B('🔍 Policy Lookup')} em Firewall Policy.</li>
<li><b>O que aconteceu de verdade?</b> ${M('Log & Report › Forward Traffic')} e, no CLI Console, o <code>diagnose debug flow</code>, que mostra o caminho do pacote passo a passo dentro do firewall:</li>
</ol>
<pre class="cli-sample">FW-MATRIZ # diagnose debug flow pc-ana srv-erp tcp 8069</pre>
<p><small>(No equipamento real são vários comandos: <code>diagnose debug flow filter addr …</code>, <code>diagnose debug flow trace start 10</code>, <code>diagnose debug enable</code>. Aqui é um atalho com o mesmo tipo de saída.)</small></p>
<p>Vão aparecer pelo menos <b>três</b> problemas encadeados. Pense no caminho completo, ida e volta:</p>
<ul>
<li>Na matriz, existe política de <b>financeiro → vpn-filial</b>?</li>
<li>O túnel só combina 192.168.10.0/24 ↔ 192.168.20.0/24. A rede 10.10.30.0/24 não está no "contrato": falta um <b>Phase 2 Selector</b> novo, nos dois lados.</li>
<li>Na filial: existe <b>rota</b> de volta para 10.10.30.0/24 pelo túnel? E uma <b>política</b> permitindo vpn-matriz → port2 vindo do Financeiro?</li>
</ul>
<h3>🎯 Menor privilégio de novo</h3>
<p>O Financeiro precisa do <b>ERP</b>, não de tudo. Crie um serviço próprio em ${M('Policy & Objects › Services')} → ${B('+ Create New')}: Name <code>ERP</code>, Destination Port <b>TCP 8069</b>.</p>`,
    quiz: [
      { q: 'Qual ferramenta mostra, passo a passo, qual rota e qual política o firewall usou para um pacote?', options: ['execute ping', 'diagnose debug flow', 'System › Settings', 'Dashboard › Status'], answer: 1, explain: 'O debug flow é a ferramenta nº 1 de troubleshooting. No painel, Policy Lookup e Forward Traffic ajudam também.' },
    ],
    mission: {
      goal: 'Fazer a Ana acessar o ERP (TCP 8069), <b>só</b> o ERP. Você vai mexer nos dois firewalls.',
      steps: [
        `Investigue: ${B('🔍 Policy Lookup')} (Incoming <b>financeiro</b>, Source 10.10.30.100, Destination 192.168.20.10, porta 8069) e/ou <code>diagnose debug flow pc-ana srv-erp tcp 8069</code> no CLI Console.`,
        `FW-MATRIZ: ${M('Policy & Objects › Services')} → crie <code>ERP</code> (TCP 8069).`,
        `FW-MATRIZ: ${M('VPN › IPsec Tunnels')} → edite <b>vpn-filial</b> → Phase 2 Selectors → ${B('+ Create New')}: Local <code>10.10.30.0/24</code>, Remote <code>192.168.20.0/24</code>.`,
        `FW-MATRIZ: ${M('Firewall Policy')} → nova: financeiro → vpn-filial · Source <b>rede-financeiro</b> · Destination a rede da filial · Service <b>ERP</b> · ACCEPT · NAT desligado.`,
        `FW-FILIAL: crie o objeto <code>rede-financeiro</code> (10.10.30.0/24) e o serviço <code>ERP</code>; no túnel <b>vpn-matriz</b> adicione o selector espelhado (Local <code>192.168.20.0/24</code>, Remote <code>10.10.30.0/24</code>).`,
        `FW-FILIAL: ${M('Network › Static Routes')} → ${B('+ Create New')}: Destination <code>10.10.30.0/24</code>, Interface <b>vpn-matriz</b>. E uma política vpn-matriz → port2, Source rede-financeiro, Service ERP.`,
      ],
      cli: '<code>diagnose debug flow pc-ana srv-erp tcp 8069</code>',
      tasks: [
        { text: 'Investigar (Policy Lookup ou diagnose debug flow)', check: (w, ctx) => ran(ctx, /^(gui:policy-lookup|diag(nose)? debug flow \S+ \S+)/) },
        { text: 'Ana acessa o ERP (TCP 8069)', check: (w) => ok(w, 'pc-ana', 'srv-erp', 'tcp', 8069) },
        { text: 'Ana NÃO acessa o SSH do servidor (TCP 22)', check: (w) => !ok(w, 'pc-ana', 'srv-erp', 'tcp', 22) },
        { text: 'O João continua acessando o ERP', check: (w) => ok(w, 'pc-joao', 'srv-erp', 'tcp', 8069) },
      ],
      hints: [
        'Faça um passo, teste no Mapa ("Ana → ERP (filial)") e leia onde o pacote parou. Cada correção faz ele andar um pouco mais.',
        'Se o Mapa disser "Tráfego fora do seletor da fase 2", falta o Phase 2 Selector. Se disser "Sem rota de volta", falta a rota na FW-FILIAL.',
        'Na FW-FILIAL, a política de entrada é: Incoming vpn-matriz, Outgoing port2, Source rede-financeiro, Destination lan-filial, Service ERP.',
      ],
    },
  }),
  // =====================================================================
  L({
    id: 'auditoria', emoji: '🧑‍⚖️', title: 'Security Rating e boas práticas', minutes: 12,
    content: `
<p>Segunda-feira. Um estagiário "estava testando umas coisas" no FW-MATRIZ no fim de semana. Abra ${M('Security Fabric › Security Rating')}: ele analisa a configuração como um auditor faria, dá uma nota e lista os problemas por severidade (Critical, Medium, Low).</p>
<h3>✅ Checklist de um firewall bem configurado</h3>
<ul>
<li><b>Nada de "any → any → ALL"</b>. Cada política diz quem, para onde e o quê.</li>
<li><b>Administração nunca exposta na WAN</b>: em ${M('Network › Interfaces')}, a port1 não deve ter HTTPS/SSH/HTTP em <i>Administrative Access</i>. Na internet, robôs testam senhas 24 horas por dia.</li>
<li><b>Específico em cima, genérico embaixo</b>, e nenhuma política "sombreada" (escondida por outra acima).</li>
<li><b>Security Profiles</b> em toda política que sai para a internet.</li>
<li><b>Log ligado</b> (<i>Log Allowed Traffic</i>): sem log não há investigação.</li>
<li><b>VPN forte</b>: IKEv2, AES256/SHA256, DH 14+, senha longa.</li>
<li><b>Objetos com nomes claros</b> e nada esquecido sem uso.</li>
<li><b>Backup da configuração</b> antes de qualquer mudança.</li>
</ul>
<p>A política 99 do estagiário tem NAT e "any" em tudo: inclusive <b>da internet para dentro</b>. E repare que ela ficou no topo da lista, passando por cima do Web Filter de todo mundo.</p>`,
    quiz: [
      { q: 'Por que não liberar HTTPS/SSH em Administrative Access da interface WAN?', options: ['Fica lento', 'Qualquer um na internet pode tentar invadir o painel', 'Gasta licença', 'Não faz diferença'], answer: 1, explain: 'Painel exposto = alvo de força bruta e de falhas de segurança do próprio firewall.' },
    ],
    mission: {
      goal: 'Deixar o Security Rating do FW-MATRIZ <b>sem nenhum item Critical</b>.',
      steps: [
        `${M('Security Fabric › Security Rating')}: leia os itens Critical.`,
        `${M('Policy & Objects › Firewall Policy')}: selecione a <b>teste-estagiario</b> (ID 99) → ${B('🗑 Delete')}.`,
        `${M('Network › Interfaces')}: edite a <b>port1</b> → Administrative Access: deixe só <b>PING</b> → ${B('OK')}.`,
        'Volte ao Security Rating e confira a nota.',
      ],
      cli: '<code>config firewall policy</code> → <code>delete 99</code>; <code>config system interface</code> → <code>edit "port1"</code> → <code>set allowaccess ping</code>',
      tasks: [
        { text: 'Remover a política 99 do estagiário', check: (w) => !policies(w, 'FW-MATRIZ').some((p) => p.key === '99') },
        { text: 'WAN (port1) só com PING em Administrative Access', check: (w) => { const a = iface(w, 'FW-MATRIZ', 'port1').allowaccess ?? []; return a.every((x) => x === 'ping'); } },
        { text: 'Security Rating sem itens Critical', check: (w) => !analyze(w, 'FW-MATRIZ').some((f) => f.level === 'erro') },
        { text: 'João voltou a ter o YouTube bloqueado', check: (w) => !ok(w, 'pc-joao', 'youtube.com') },
      ],
      hints: ['Na lista de políticas, clique na linha da 99 para selecioná-la e use o botão Delete da barra.', 'HTTP, HTTPS e SSH na port1 contam como Critical. Desmarque os três.'],
    },
  }),
];

export const lessonById = (id) => LESSONS.find((l) => l.id === id);
