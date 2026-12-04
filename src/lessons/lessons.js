// A aula: 12 capítulos, do "o que é um IP" até VPN IPsec e auditoria.
// Cada capítulo tem teoria, quiz e uma missão corrigida automaticamente.
import { analyze } from '../core/analyzer.js';
import { rows } from '../core/config.js';

// ---------------------------------------------------------------- ajudantes das missões
const probe = (w, from, to, proto = 'tcp', port = 443) => w.clone().trace({ from, to, proto, port });
const ok = (w, from, to, proto, port) => probe(w, from, to, proto, port).ok;
const ipOf = (w, h) => w.hostNet(w.host(h)).ip;
const iface = (w, fw, name) => w.iface(fw, name);
const ranCmd = (ctx, re, fw) => ctx.cmds.some((c) => re.test(c.line) && (!fw || c.fw === fw));
const traced = (ctx, pred) => ctx.traces.some(pred);
const policies = (w, fw) => rows(w.cfg(fw), 'firewall policy');

export const LESSONS = [
  // =====================================================================
  {
    id: 'rede', emoji: '🌐', title: 'O que é uma rede e um IP', minutes: 6,
    content: `
<p>Uma <b>rede</b> é um grupo de equipamentos que conseguem conversar entre si: computadores, celulares, impressoras, câmeras, servidores. A <b>internet</b> é simplesmente uma rede gigante feita de milhões de redes menores ligadas umas às outras.</p>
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
<p>É o <b>porteiro</b> entre a rede da empresa e a internet (e entre setores). Todo pacote que quer sair ou entrar passa por ele, e ele decide: <b>pode</b> ou <b>não pode</b>. É isso que vamos aprender a configurar.</p>
<div class="lab-map">
<b>Nosso laboratório: a empresa "Café Brasil"</b><br>
🏢 <b>Matriz (São Paulo)</b>: firewall <code>FW-MATRIZ</code>, PCs do João (Comercial), da Maria (Marketing), notebook do Diretor, e o Financeiro (Ana + impressora).<br>
🏬 <b>Filial (Rio)</b>: firewall <code>FW-FILIAL</code>, PC da Carla e o <b>Servidor ERP</b> (o sistema da empresa).
</div>`,
    quiz: [
      { q: 'O que é um pacote?', options: ['Um programa instalado no PC', 'Um pedacinho de informação com origem e destino', 'Um cabo de rede', 'Um tipo de firewall'], answer: 1, explain: 'Toda comunicação é quebrada em pacotes, e cada um carrega o IP de origem e o de destino, como uma carta.' },
      { q: 'Qual destes é um IP privado (só vale dentro da empresa)?', options: ['8.8.8.8', '200.150.10.2', '192.168.10.100', '142.250.0.1'], answer: 2, explain: '192.168.x.x é uma das três faixas privadas (as outras são 10.x.x.x e 172.16–31.x.x).' },
      { q: 'Qual o papel do firewall?', options: ['Deixar a internet mais rápida', 'Decidir o que pode passar entre redes', 'Distribuir energia aos PCs', 'Guardar os arquivos da empresa'], answer: 1, explain: 'Ele é o porteiro: inspeciona cada pacote e aplica as regras.' },
    ],
    mission: {
      gui: `🗺️ Mapa da rede e testes → Origem / Destino / Protocolo → <b>Enviar pacote</b>`,
      goal: 'Vamos ver um pacote andando. Clique em <b>🗺️ Mapa da rede e testes</b> (no topo), escolha <b>origem: PC do João</b>, <b>destino: PC da Maria</b>, protocolo <b>ping</b> e clique em <b>Enviar pacote</b>.',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('rede') },
        { text: 'Mandar um ping do PC do João para o PC da Maria', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'pc-maria') },
        { text: 'Tentar abrir google.com pelo PC do João (vai falhar — e tudo bem!)', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'google.com') },
      ],
      hints: ['O ping entre João e Maria funciona sem passar pelo firewall: os dois estão na mesma rede, e o switch entrega direto.', 'O google.com falha porque ainda NÃO existe nenhuma regra liberando a saída para a internet. Leia o motivo no resultado: "política 0" é a regra invisível que nega tudo.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'mascara', emoji: '🧮', title: 'Máscara, rede e CIDR (o "/24")', minutes: 10,
    content: `
<p>Um IP tem duas partes: o <b>endereço da rua</b> (a rede) e o <b>número da casa</b> (o equipamento). Quem diz onde termina a rua e começa a casa é a <b>máscara</b>.</p>
<div class="big-ip"><span class="net">192.168.10</span>.<span class="host">100</span> &nbsp;/&nbsp; <span class="net">255.255.255</span>.<span class="host">0</span></div>
<p>Onde a máscara tem <b>255</b>, o número é "rua" (rede). Onde tem <b>0</b>, é "casa" (host). Então todos os <code>192.168.10.<i>alguma coisa</i></code> moram na mesma rua e conversam direto.</p>
<h3>🔢 Por que 255? Os bits</h3>
<p>Por dentro, cada número é um byte: 8 bits (zeros e uns). 255 = <code>11111111</code>. A máscara é uma fila de <b>uns</b> (rede) seguida de <b>zeros</b> (hosts). O <b>CIDR</b> é só a contagem de uns: 255.255.255.0 tem 24 uns → <b>/24</b>.</p>
<div data-widget="calc"></div>
<h3>📏 Tamanhos mais comuns</h3>
<table class="t">
<tr><th>CIDR</th><th>Máscara</th><th>Endereços</th><th>PCs (utilizáveis)</th><th>Uso típico</th></tr>
<tr><td>/24</td><td>255.255.255.0</td><td>256</td><td>254</td><td>rede de um escritório</td></tr>
<tr><td>/25</td><td>255.255.255.128</td><td>128</td><td>126</td><td>meia rede</td></tr>
<tr><td>/26</td><td>255.255.255.192</td><td>64</td><td>62</td><td>um setor</td></tr>
<tr><td>/30</td><td>255.255.255.252</td><td>4</td><td>2</td><td>link entre 2 roteadores</td></tr>
<tr><td>/32</td><td>255.255.255.255</td><td>1</td><td>1</td><td>um único equipamento</td></tr>
<tr><td>/0</td><td>0.0.0.0</td><td>todos</td><td>—</td><td>"qualquer lugar" (rota padrão)</td></tr>
</table>
<p>Por que "utilizáveis" é 2 a menos? Porque o <b>primeiro</b> endereço é o nome da rede (<code>192.168.10.0</code>) e o <b>último</b> é o <b>broadcast</b> (<code>192.168.10.255</code>, "falar com todos"). Nenhum dos dois vai para um PC.</p>
<h3>🚦 E o gateway?</h3>
<p>Se o destino está na mesma rede, o PC entrega direto. Se está <b>fora</b>, ele entrega ao <b>gateway</b>: o equipamento que sabe sair da rua. Aqui o gateway é o firewall (<code>192.168.10.1</code>).</p>`,
    quiz: [
      { q: 'Quantos PCs cabem numa rede /24?', options: ['24', '254', '256', '1024'], answer: 1, explain: '256 endereços, menos o de rede e o de broadcast = 254.' },
      { q: 'Qual é o endereço de REDE de 192.168.10.37/24?', options: ['192.168.10.1', '192.168.10.0', '192.168.10.255', '192.168.0.0'], answer: 1, explain: 'Com /24, os 3 primeiros números são a rede; o último vira 0.' },
      { q: 'O PC 192.168.10.5/24 quer falar com 192.168.11.5. O que ele faz?', options: ['Entrega direto, é a mesma rede', 'Manda para o gateway, é outra rede', 'Desiste', 'Pergunta ao DHCP'], answer: 1, explain: 'O terceiro número mudou (10 → 11): com /24 isso é outra "rua", então vai pelo gateway.' },
      { q: '/26 é igual a qual máscara?', options: ['255.255.255.0', '255.255.255.192', '255.255.255.252', '255.255.0.0'], answer: 1, explain: '26 uns: 24 nos três primeiros bytes + 2 no último (11000000 = 192).' },
    ],
    mission: {
      gui: `<b>Dashboard › Network</b> (quadro Routing) mostra a mesma tabela de rotas`,
      goal: 'Use a calculadora acima com alguns endereços e acerte o quiz. Depois abra o <b>CLI Console</b> (botão <code>&gt;_</code> no canto superior direito do painel) e rode <code>get router info routing-table all</code> e veja as redes que o firewall conhece.',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('mascara') },
        { text: 'Ver a tabela de rotas: get router info routing-table all', check: (w, ctx) => ranCmd(ctx, /^get router info routing-table/) },
      ],
      hints: ['Na tabela de rotas, "C" = rede ligada direto numa porta (connected) e "S*" = rota estática padrão: "qualquer destino que eu não conheço, mando pro provedor (203.0.113.1)".'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'dhcp', emoji: '🏷️', title: 'MAC, DHCP e ARP', minutes: 10,
    content: `
<h3>🔖 MAC: o "CPF" da placa de rede</h3>
<p>Toda placa de rede sai de fábrica com um <b>endereço MAC</b> único, tipo <code>a4:83:e7:9c:00:07</code>. Os 3 primeiros pares dizem o fabricante (<code>a4:83:e7</code> = Apple). O <b>IP</b> pode mudar (é o endereço onde você mora hoje); o <b>MAC</b> não muda (é a sua identidade).</p>
<h3>🙋 DHCP: a recepção que entrega o crachá</h3>
<p>Ninguém digita IP em cada PC na mão. Quando um PC liga, ele grita "alguém me dá um IP?" e o <b>servidor DHCP</b> (aqui, o próprio firewall) responde com um "empréstimo" (<i>lease</i>):</p>
<ul><li>um IP da faixa (ex.: 192.168.10.100 a .199)</li><li>a máscara</li><li>o <b>gateway</b> (por onde sair)</li><li>o <b>DNS</b> (quem traduz nomes em IPs)</li></ul>
<p>Se ninguém responde, o Windows inventa um IP <code>169.254.x.x</code> (APIPA). <b>Viu 169.254? É problema de DHCP.</b></p>
<h3>📌 Reserva de IP pelo MAC</h3>
<p>Impressoras, servidores e o notebook do chefe precisam ter sempre o <b>mesmo IP</b>, senão as regras do firewall param de valer quando o IP muda. A solução é a <b>reserva</b>: "o MAC tal sempre recebe o IP tal". É exatamente o "pegar o MAC da máquina" do dia a dia.</p>
<h3>📣 ARP: "quem tem o IP tal?"</h3>
<p>Na rede local, a entrega final é feita pelo MAC. O ARP é o grito "quem é 192.168.10.101? me fala seu MAC!". A <b>tabela ARP</b> do firewall mostra quem ele já viu: é a forma mais rápida de <b>descobrir o MAC de uma máquina</b>.</p>
<pre class="cli-sample">FW-MATRIZ # get system arp
FW-MATRIZ # execute dhcp lease-list</pre>`,
    quiz: [
      { q: 'Um PC está com IP 169.254.33.10. O que isso indica?', options: ['Está tudo certo', 'Ele não conseguiu IP do DHCP', 'Está com vírus', 'É um IP público'], answer: 1, explain: '169.254.x.x (APIPA) é o IP que o sistema inventa quando nenhum DHCP responde.' },
      { q: 'Por que fazer reserva de DHCP para a impressora?', options: ['Para ela imprimir mais rápido', 'Para ela ter sempre o mesmo IP', 'Para economizar tinta', 'Para bloquear a internet dela'], answer: 1, explain: 'Com IP fixo, os PCs e as regras do firewall sempre a encontram.' },
    ],
    mission: {
      gui: `<b>Dashboard › Network</b> (quadro DHCP) mostra IP, MAC e fabricante de cada máquina. A reserva com IP escolhido fica em <b>Network › Interfaces › port2 › Edit › DHCP Server › Advanced › IP address assignment rules</b>`,
      goal: `O diretor reclamou que "às vezes" uma regra dele não funciona: o IP do notebook muda. Vamos <b>reservar o IP 192.168.10.50 para o MAC do notebook do Diretor</b>.<br><br>
1) No CLI, descubra o MAC com <code>get system arp</code> ou <code>execute dhcp lease-list</code>.<br>
2) Crie a reserva dentro do servidor DHCP 1.`,
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('dhcp') },
        { text: 'Descobrir o MAC (get system arp ou execute dhcp lease-list)', check: (w, ctx) => ranCmd(ctx, /^(get sys(tem)? arp|execute dhcp lease-list)/) },
        { text: 'O notebook do Diretor recebe 192.168.10.50', check: (w) => ipOf(w, 'note-diretor') === '192.168.10.50' },
      ],
      hints: [
        'A reserva fica dentro de: config system dhcp server → edit 1 → config reserved-address → edit 1',
        'Dentro do "edit 1" da reserva: set ip 192.168.10.50 e set mac a4:83:e7:9c:00:07. Depois next, end, next, end.',
      ],
      solution: {
        'FW-MATRIZ': `get system arp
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
  },
  // =====================================================================
  {
    id: 'vlan', emoji: '🧱', title: 'VLANs: separando o Financeiro', minutes: 12,
    content: `
<p>Hoje todo mundo da matriz está na mesma rede (192.168.10.0/24). Isso significa que <b>qualquer PC conversa direto com qualquer outro</b>, sem passar pelo firewall. Se o PC do João pegar um vírus, ele enxerga o PC do Financeiro.</p>
<h3>🏘️ VLAN = condomínios separados no mesmo terreno</h3>
<p>Uma <b>VLAN</b> (rede local virtual) divide um mesmo cabo/switch em redes isoladas. Cada VLAN tem um <b>número</b> (VLAN ID, de 1 a 4094) e vira uma rede própria, com seu próprio IP e DHCP. Para ir de uma VLAN a outra, o pacote <b>obrigatoriamente passa pelo firewall</b>, e aí podemos controlar.</p>
<p>No switch, as portas onde estão os PCs do Financeiro foram marcadas como <b>VLAN 30</b>. Por isso a Ana e a impressora estão <b>sem rede</b> agora: o firewall ainda não tem a VLAN 30.</p>
<h3>🛠️ O que vamos criar no FW-MATRIZ</h3>
<table class="t">
<tr><th>Item</th><th>Valor</th></tr>
<tr><td>Interface</td><td><code>financeiro</code>, tipo <b>vlan</b>, dentro da <b>port2</b>, VLAN ID <b>30</b></td></tr>
<tr><td>IP do firewall nessa rede</td><td><code>10.10.30.1/24</code> (será o gateway do Financeiro)</td></tr>
<tr><td>DHCP</td><td>faixa 10.10.30.100–10.10.30.150, gateway 10.10.30.1, DNS 8.8.8.8</td></tr>
<tr><td>Reserva</td><td>impressora (MAC <code>00:26:ab:42:91:0c</code>) → <b>10.10.30.10</b></td></tr>
</table>
<pre class="cli-sample">config system interface
    edit "financeiro"
        set type vlan
        set interface "port2"
        set vlanid 30
        set ip 10.10.30.1 255.255.255.0
        set allowaccess ping
        set role lan
    next
end</pre>
<p>💡 No painel: <b>Network › Interfaces › Create New</b>. O CLI e o painel mexem na mesma configuração: use o que preferir (no dia a dia, a maioria cria pelo painel e confere pelo CLI).</p>`,
    quiz: [
      { q: 'Por que separar setores em VLANs?', options: ['Para a internet ficar mais rápida', 'Para o tráfego entre setores passar pelo firewall e poder ser controlado', 'Porque o switch exige', 'Para economizar IPs'], answer: 1, explain: 'Dentro da mesma rede o switch entrega direto; entre VLANs, só passando pelo firewall, onde existem regras.' },
    ],
    mission: {
      gui: `<b>Network › Interfaces › Create New</b> → Name <code>financeiro</code>, Type <b>VLAN</b>, Interface <b>port2</b>, VLAN ID <b>30</b>, Role LAN, IP/Netmask <code>10.10.30.1/24</code>, PING → ligue <b>DHCP Server</b>, Address range <code>10.10.30.100–10.10.30.150</code>, e em Advanced crie a regra MAC → <code>10.10.30.10</code>`,
      goal: 'Crie a VLAN 30 do Financeiro, o DHCP dela e a reserva da impressora. Quando terminar, a Ana e a impressora ganham IP sozinhas.',
      tasks: [
        { text: 'Interface "financeiro" (VLAN 30 na port2) com IP 10.10.30.1/24', check: (w) => { const i = iface(w, 'FW-MATRIZ', 'financeiro'); return !!i && i.type === 'vlan' && i.vlanid === 30 && i.interface === 'port2' && i.addr === '10.10.30.1' && i.cidr.prefix === 24; } },
        { text: 'A Ana recebe um IP 10.10.30.x pelo DHCP', check: (w) => { const n = w.hostNet(w.host('pc-ana')); return n.via === 'dhcp' && /^10\.10\.30\./.test(n.ip); } },
        { text: 'A impressora recebe sempre 10.10.30.10 (reserva)', check: (w) => ipOf(w, 'impressora') === '10.10.30.10' },
      ],
      hints: [
        'Depois da interface: config system dhcp server → edit 2 (o 1 já é da port2) → set interface "financeiro", set default-gateway 10.10.30.1, set netmask 255.255.255.0, set dns-server1 8.8.8.8.',
        'Ainda no edit 2: config ip-range → edit 1 → set start-ip 10.10.30.100 → set end-ip 10.10.30.150 → next → end. Depois config reserved-address → edit 1 → set ip 10.10.30.10 → set mac 00:26:ab:42:91:0c → next → end.',
      ],
      solution: {
        'FW-MATRIZ': `config system interface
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
  },
  // =====================================================================
  {
    id: 'politicas', emoji: '📜', title: 'Políticas: liberando a internet', minutes: 15,
    content: `
<p>As <b>políticas</b> (regras) são o coração do firewall. Cada uma responde a 6 perguntas:</p>
<table class="t">
<tr><th>Campo</th><th>Pergunta</th><th>Exemplo</th></tr>
<tr><td><code>srcintf</code></td><td>Por onde o pacote <b>entra</b>?</td><td>port2 (LAN)</td></tr>
<tr><td><code>dstintf</code></td><td>Por onde ele vai <b>sair</b>?</td><td>port1 (internet)</td></tr>
<tr><td><code>srcaddr</code></td><td><b>Quem</b> está pedindo?</td><td>lan-matriz (192.168.10.0/24)</td></tr>
<tr><td><code>dstaddr</code></td><td>Para <b>onde</b> vai?</td><td>all (qualquer lugar)</td></tr>
<tr><td><code>service</code></td><td>Qual <b>porta/protocolo</b>?</td><td>HTTP, HTTPS, DNS, PING</td></tr>
<tr><td><code>action</code></td><td>E aí, <b>pode</b>?</td><td>accept / deny</td></tr>
</table>
<h3>⬇️ Regras são lidas de cima para baixo</h3>
<p>O firewall testa a regra 1, depois a 2, depois a 3... <b>A primeira que servir decide</b>, e as de baixo nem são olhadas. Se nenhuma servir, vale a regra invisível <b>"política 0: nega tudo"</b> (<i>implicit deny</i>). Por isso, hoje, nada sai para a internet.</p>
<h3>🎭 NAT: o "disfarce" na saída</h3>
<p>IPs privados (192.168...) não existem na internet: se o pacote sair com eles, a resposta nunca volta. O <b>NAT</b> troca o IP do PC pelo IP público do firewall (203.0.113.10) na ida e desfaz a troca na volta. Regra para a internet = <code>set nat enable</code>.</p>
<h3>🔁 Stateful: a volta é automática</h3>
<p>Liberou a ida (PC → site)? A resposta do site volta sozinha, porque o firewall <b>lembra da conversa</b>. Você só cria regras no sentido de quem <b>inicia</b> a conexão.</p>
<h3>🪤 A pegadinha do DNS</h3>
<p>Antes de abrir google.com, o PC pergunta ao <b>DNS</b> (UDP 53) qual o IP do site. Se você liberar só HTTP/HTTPS e esquecer o DNS, <b>nenhum site abre</b>. Clássico!</p>
<h3>🧩 Objetos de endereço</h3>
<p>Em vez de escrever IPs nas regras, criamos <b>objetos</b> com nome: <code>lan-matriz = 192.168.10.0/24</code>. Fica legível e, se a rede mudar, você altera em um lugar só.</p>`,
    quiz: [
      { q: 'Nenhuma regra serviu para um pacote. O que acontece?', options: ['Passa, porque não há regra proibindo', 'É bloqueado pela política implícita 0', 'O firewall reinicia', 'Vai para a última regra'], answer: 1, explain: 'Tudo que não é explicitamente permitido é negado.' },
      { q: 'Liberei só HTTP e HTTPS para a internet. Os sites abrem?', options: ['Sim', 'Não: o DNS (porta 53) ficou bloqueado', 'Só no Chrome', 'Só os sites brasileiros'], answer: 1, explain: 'Sem DNS o PC não descobre o IP do site.' },
      { q: 'Para que serve o NAT na saída para a internet?', options: ['Criptografar os dados', 'Trocar o IP privado pelo IP público, para a resposta voltar', 'Bloquear vírus', 'Acelerar downloads'], answer: 1, explain: 'IP privado não é roteado na internet; o NAT "empresta" o IP público do firewall.' },
    ],
    mission: {
      gui: `<b>Policy & Objects › Addresses › Create New</b> (as duas redes) → <b>Policy & Objects › Firewall Policy › Create New</b> (Incoming/Outgoing Interface, Source, Destination, Service, ACCEPT, NAT)`,
      goal: `Liberar a internet para a matriz <b>com o mínimo necessário</b> (navegar e pingar):<br>
• Objetos: <code>lan-matriz</code> (192.168.10.0/24) e <code>rede-financeiro</code> (10.10.30.0/24)<br>
• Regra <b>1</b> "lan-internet": port2 → port1, lan-matriz → all, serviços HTTP HTTPS DNS PING, accept, NAT<br>
• Regra <b>2</b> "financeiro-internet": financeiro → port1, rede-financeiro → all, mesmos serviços, accept, NAT<br>
E repare: o João <b>não</b> deve alcançar o Financeiro (não criamos regra para isso).`,
      tasks: [
        { text: 'João abre google.com', check: (w) => ok(w, 'pc-joao', 'google.com') },
        { text: 'Ana (Financeiro) abre google.com', check: (w) => ok(w, 'pc-ana', 'google.com') },
        { text: 'Só o necessário: João NÃO consegue SSH (TCP 22) para a internet', check: (w) => !ok(w, 'pc-joao', 'github.com', 'tcp', 22) && ok(w, 'pc-joao', 'github.com') },
        { text: 'Segmentação: João NÃO alcança o PC da Ana', check: (w) => !ok(w, 'pc-joao', 'pc-ana', 'icmp') },
      ],
      hints: [
        'config firewall address → edit "lan-matriz" → set subnet 192.168.10.0/24 → next → edit "rede-financeiro" → set subnet 10.10.30.0/24 → next → end',
        'config firewall policy → edit 1 → set name "lan-internet" → set srcintf "port2" → set dstintf "port1" → set srcaddr "lan-matriz" → set dstaddr "all" → set service "HTTP" "HTTPS" "DNS" "PING" → set action accept → set nat enable → next',
        'Testou e não abriu? Use o 🗺️ Mapa da rede e testes e leia o motivo: ele mostra qual regra foi usada e por que as outras não serviram.',
      ],
      solution: {
        'FW-MATRIZ': `config firewall address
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
  },
  // =====================================================================
  {
    id: 'impressora', emoji: '🖨️', title: 'Liberando só o necessário: a impressora', minutes: 8,
    content: `
<p>Chamado: <i>"O João, do Comercial, precisa imprimir na impressora do Financeiro."</i></p>
<p>Um técnico apressado criaria "lan-matriz → rede-financeiro, ALL, accept". Funciona... e também libera o João a acessar os <b>PCs do Financeiro</b>, compartilhamentos, tudo. O jeito certo segue o <b>princípio do menor privilégio</b>: libere <b>exatamente</b> o que foi pedido e nada mais.</p>
<ul>
<li><b>Destino</b>: só a impressora. Um objeto <code>impressora-fin</code> = <code>10.10.30.10/32</code> (o <b>/32</b> é um único IP; lembra da reserva que fizemos?).</li>
<li><b>Serviço</b>: só impressão, <code>PRINTER</code> (TCP 9100, o "RAW/JetDirect" que a maioria das impressoras usa).</li>
<li><b>Sem NAT</b>: entre redes internas não precisa disfarce; assim a impressora vê o IP real de quem imprimiu (bom para auditoria).</li>
</ul>
<p>Viu por que a reserva de DHCP importava? Se o IP da impressora mudasse, essa regra quebraria.</p>`,
    quiz: [
      { q: 'O que significa um objeto 10.10.30.10/32?', options: ['A rede inteira 10.10.30.x', 'Exatamente um IP: 10.10.30.10', '32 IPs', 'Um IP público'], answer: 1, explain: '/32 = todos os 32 bits são "rede", sobra só um endereço.' },
    ],
    mission: {
      gui: `<b>Policy & Objects › Addresses › Create New</b> (IP/Netmask <code>10.10.30.10/32</code>) → <b>Firewall Policy › Create New</b>, com NAT desligado`,
      goal: 'Crie o objeto <code>impressora-fin</code> e a regra <b>3</b> "comercial-impressora": port2 → financeiro, lan-matriz → impressora-fin, serviço PRINTER, accept, <b>sem NAT</b>.',
      tasks: [
        { text: 'João imprime (TCP 9100 na impressora)', check: (w) => ok(w, 'pc-joao', 'impressora', 'tcp', 9100) },
        { text: 'João NÃO acessa a página web da impressora (TCP 80)', check: (w) => !ok(w, 'pc-joao', 'impressora', 'tcp', 80) },
        { text: 'João continua SEM acesso ao PC da Ana', check: (w) => !ok(w, 'pc-joao', 'pc-ana', 'icmp') },
      ],
      hints: [
        'config firewall address → edit "impressora-fin" → set subnet 10.10.30.10/32 → next → end',
        'config firewall policy → edit 3 → set name "comercial-impressora" → set srcintf "port2" → set dstintf "financeiro" → set srcaddr "lan-matriz" → set dstaddr "impressora-fin" → set service "PRINTER" → set action accept → next → end',
      ],
      solution: {
        'FW-MATRIZ': `config firewall address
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
  },
  // =====================================================================
  {
    id: 'webfilter', emoji: '🛡️', title: 'Filtro web: bloqueando categorias', minutes: 10,
    content: `
<p>A regra libera HTTPS, mas e <b>quais</b> sites? Bloquear site por site é impossível: existem bilhões. Os firewalls de nova geração usam um <b>banco de categorias</b> mantido pelo fabricante: cada site do mundo é classificado ("Redes sociais", "Apostas", "Phishing"...). Você só diz quais categorias bloquear.</p>
<h3>🧱 Perfis de segurança (UTM)</h3>
<p>O filtro web é um <b>perfil</b>: você cria uma vez e "pendura" nas regras que quiser. A regra decide <b>se</b> passa; o perfil inspeciona <b>o conteúdo</b> do que passou.</p>
<pre class="cli-sample">config webfilter profile
    edit "padrao"
        config ftgd-wf
            config filters
                edit 1
                    set category 4     # Redes sociais
                    set action block
                next
            end
        end
    next
end</pre>
<div data-widget="categories"></div>
<p>Depois, na regra: <code>set utm-status enable</code> e <code>set webfilter-profile "padrao"</code>.</p>`,
    quiz: [
      { q: 'O que o perfil de filtro web faz que a política sozinha não faz?', options: ['Decide a porta', 'Olha QUAL site está sendo acessado e bloqueia por categoria', 'Dá IP aos PCs', 'Cria VPN'], answer: 1, explain: 'A política vê IPs e portas; o filtro web entende o nome do site e a categoria dele.' },
    ],
    mission: {
      gui: `<b>Security Profiles › Web Filter › Create New</b> (marque <b>Block</b> nas categorias) → <b>Policy & Objects › Firewall Policy</b> → edite as políticas 1 e 2 → Security Profiles › <b>Web Filter</b> ligado com o perfil`,
      goal: 'Crie o perfil <code>padrao</code> bloqueando: <b>3</b> (apostas), <b>4</b> (redes sociais), <b>5</b> (streaming), <b>14</b> (malware) e <b>15</b> (phishing). Ative-o na regra 1 (lan-internet) <b>e</b> na regra 2 (financeiro-internet).',
      tasks: [
        { text: 'João NÃO abre youtube.com', check: (w) => !ok(w, 'pc-joao', 'youtube.com') && ok(w, 'pc-joao', 'google.com') },
        { text: 'João NÃO abre facebook.com nem apostavip.bet', check: (w) => !ok(w, 'pc-joao', 'facebook.com') && !ok(w, 'pc-joao', 'apostavip.bet') },
        { text: 'Ana NÃO cai no golpe premio-pix.click (phishing)', check: (w) => !ok(w, 'pc-ana', 'premio-pix.click') && ok(w, 'pc-ana', 'banco.com.br') },
      ],
      hints: [
        'Dentro de config filters, cada categoria é um edit: edit 1 → set category 3 → set action block → next → edit 2 → set category 4 ... até a 15.',
        'Na política: config firewall policy → edit 1 → set utm-status enable → set webfilter-profile "padrao" → next → edit 2 → (o mesmo) → next → end',
      ],
      solution: {
        'FW-MATRIZ': `config webfilter profile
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
  },
  // =====================================================================
  {
    id: 'excecao', emoji: '🔓', title: 'Liberar o que está bloqueado (exceções e ordem)', minutes: 15,
    content: `
<p>Chamado do dia a dia: <i>"A Maria do Marketing precisa do YouTube e do Instagram para trabalhar."</i> Mas o resto da empresa deve continuar bloqueado.</p>
<h3>1️⃣ Identificar a Maria de forma confiável</h3>
<p>Ela pega IP por DHCP: hoje é 192.168.10.101, amanhã pode ser outro. Duas saídas: reserva de DHCP (como fizemos) ou um <b>objeto do tipo MAC</b>: <code>set type mac</code> + <code>set macaddr a4:83:e7:5b:20:02</code>. Vamos usar o MAC.</p>
<h3>2️⃣ Uma lista de exceções (URL filter)</h3>
<p>Uma <b>lista de URLs</b> com ação <code>exempt</code> (isento) faz o filtro pular a checagem de categoria para aqueles domínios. Ela vale para o domínio e todos os subdomínios.</p>
<pre class="cli-sample">config webfilter urlfilter
    edit 1
        set name "liberados-marketing"
        config entries
            edit 1
                set url "youtube.com"
                set action exempt
            next
        end
    next
end</pre>
<p>Um <b>novo perfil</b> "marketing" aponta para essa lista (<code>config web → set urlfilter-table 1</code>) e mantém os outros bloqueios.</p>
<h3>3️⃣ A ordem das regras</h3>
<p>A nova regra "marketing" (Maria → internet com o perfil marketing) vai ser criada como regra 4, <b>embaixo</b> da regra 1. Mas a Maria também está na lan-matriz, então a <b>regra 1 casa primeiro</b> e ela continua bloqueada! É preciso mover: <code>move 4 before 1</code>.</p>
<p>Regra de ouro: <b>as mais específicas em cima, as mais genéricas embaixo.</b></p>`,
    quiz: [
      { q: 'Criei a regra de exceção da Maria, mas ela continua bloqueada. O que verificar primeiro?', options: ['Se o cabo está ligado', 'Se a regra dela está ACIMA da regra geral', 'Se o YouTube saiu do ar', 'Se o firewall tem antivírus'], answer: 1, explain: 'A primeira regra que casa decide. A regra geral, estando antes, "rouba" o tráfego.' },
      { q: 'Por que usar o MAC em vez do IP da Maria?', options: ['MAC é mais bonito', 'O IP dela pode mudar pelo DHCP; o MAC não', 'IP não funciona em regras', 'MAC é mais rápido'], answer: 1, explain: 'Identidade estável = regra que não quebra sozinha.' },
    ],
    mission: {
      gui: `<b>Addresses › Create New</b> → Type <b>Device (MAC Address)</b> → <b>Security Profiles › Web Filter › Create New</b> "marketing" com <b>Static URL Filter</b> (Exempt) → <b>Firewall Policy › Create New</b> → <b>arraste</b> a nova política para o topo da lista`,
      goal: `1) Objeto <code>maria-mkt</code> do tipo <b>mac</b> (a4:83:e7:5b:20:02).<br>
2) Lista de URL <b>1</b> "liberados-marketing" com <code>youtube.com</code> e <code>instagram.com</code> como <b>exempt</b>.<br>
3) Perfil <code>marketing</code>: as mesmas categorias do padrão + <code>urlfilter-table 1</code>. (Atalho: dentro de config webfilter profile, <code>clone padrao to marketing</code> e depois edite.)<br>
4) Regra <b>4</b> "marketing-liberado": port2 → port1, maria-mkt → all, HTTP HTTPS DNS PING, accept, NAT, perfil marketing.<br>
5) <code>move 4 before 1</code>.`,
      tasks: [
        { text: 'Maria abre youtube.com e instagram.com', check: (w) => ok(w, 'pc-maria', 'youtube.com') && ok(w, 'pc-maria', 'instagram.com') },
        { text: 'Maria continua SEM facebook.com e apostas', check: (w) => !ok(w, 'pc-maria', 'facebook.com') && !ok(w, 'pc-maria', 'apostavip.bet') },
        { text: 'João continua SEM YouTube', check: (w) => !ok(w, 'pc-joao', 'youtube.com') },
      ],
      hints: [
        'config firewall address → edit "maria-mkt" → set type mac → set macaddr a4:83:e7:5b:20:02 → next → end',
        'config webfilter profile → clone "padrao" to "marketing" → edit "marketing" → config web → set urlfilter-table 1 → end → next → end',
        'Depois de criar a regra 4: dentro de config firewall policy, digite move 4 before 1. Confira com show.',
      ],
      solution: {
        'FW-MATRIZ': `config firewall address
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
  },
  // =====================================================================
  {
    id: 'appctrl', emoji: '📱', title: 'Controle de aplicação', minutes: 8,
    content: `
<p>Alguns programas não são "sites": torrent, jogos, proxies anônimos como o Tor. Eles trocam de porta e de servidor o tempo todo para escapar das regras. O <b>controle de aplicação</b> reconhece o programa pelo <b>jeito que ele conversa</b> (a assinatura do tráfego), não pela porta.</p>
<p>Ele funciona igual ao filtro web: é um <b>perfil</b> (<code>config application list</code>) com entradas que bloqueiam por <b>categoria</b> de aplicação (P2P, Game, Proxy...) ou por aplicação específica, pendurado na regra com <code>set application-list</code>.</p>
<pre class="cli-sample">config application list
    edit "padrao"
        config entries
            edit 1
                set category P2P Proxy Game
                set action block
            next
        end
    next
end</pre>
<p>⚠️ Proxies anônimos são especialmente perigosos: servem justamente para <b>driblar o filtro web</b>. Bloqueá-los fecha a brecha.</p>`,
    quiz: [
      { q: 'Por que bloquear a categoria "Proxy"?', options: ['Porque deixa o PC lento', 'Porque proxies servem para driblar o filtro web', 'Porque é ilegal', 'Não precisa bloquear'], answer: 1, explain: 'Com um proxy anônimo o usuário "esconde" o site de verdade do filtro.' },
    ],
    mission: {
      gui: `<b>Security Profiles › Application Control › Create New</b> (Block em P2P, Proxy, Game) → <b>Firewall Policy</b> → edite 1 e 2 → <b>Application Control</b> ligado`,
      goal: 'Crie a lista de aplicação <code>padrao</code> bloqueando as categorias <b>P2P</b>, <b>Proxy</b> e <b>Game</b> e aplique nas regras 1 e 2 (<code>set application-list "padrao"</code>).',
      tasks: [
        { text: 'João NÃO usa o proxy-livre.net (Tor)', check: (w) => !ok(w, 'pc-joao', 'proxy-livre.net') },
        { text: 'Ana NÃO joga em jogosonline.gg', check: (w) => !ok(w, 'pc-ana', 'jogosonline.gg') },
        { text: 'O Teams continua funcionando (teams.microsoft.com)', check: (w) => ok(w, 'pc-joao', 'teams.microsoft.com') },
      ],
      hints: ['config application list → edit "padrao" → config entries → edit 1 → set category P2P Proxy Game → set action block → next → end → next → end', 'Depois: config firewall policy → edit 1 → set application-list "padrao" → next → edit 2 → set application-list "padrao" → next → end'],
      solution: {
        'FW-MATRIZ': `config application list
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
  },
  // =====================================================================
  {
    id: 'vpn', emoji: '🔐', title: 'VPN IPsec: ligando matriz e filial', minutes: 25,
    setup: {
      'FW-FILIAL': `config firewall address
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
    content: `
<p>O Servidor ERP fica na <b>filial do Rio</b> (192.168.20.10). A matriz precisa acessá-lo. Mas IP privado <b>não anda pela internet</b>! A solução é uma <b>VPN site a site</b>: um <b>túnel criptografado</b> entre os dois firewalls, pela internet.</p>
<h3>🚇 Como funciona o túnel</h3>
<p>O pacote original (192.168.10.100 → 192.168.20.10) é <b>embrulhado e criptografado</b> dentro de outro pacote (203.0.113.10 → 198.51.100.20, os IPs públicos). Na filial, o firewall desembrulha e entrega. Quem estiver no meio do caminho só vê bytes embaralhados.</p>
<h3>🤝 As duas fases do IPsec</h3>
<table class="t">
<tr><th></th><th>Fase 1 (IKE)</th><th>Fase 2 (IPsec)</th></tr>
<tr><td>Analogia</td><td>Os dois porteiros se apresentam e combinam um código secreto</td><td>Combinam QUAIS redes podem passar pelo túnel</td></tr>
<tr><td>Precisa bater</td><td>IP público do outro lado (<code>remote-gw</code>), versão IKE, <b>senha</b> (<code>psksecret</code>), criptografia (<code>proposal</code>), grupo DH</td><td>Redes <b>espelhadas</b>: minha origem = destino dele; criptografia</td></tr>
</table>
<h3>🔑 Os parâmetros combinados com o técnico do Rio</h3>
<table class="t">
<tr><td>IKE</td><td>versão 2</td></tr>
<tr><td>Senha (PSK)</td><td><code>CafeBrasil@2026</code></td></tr>
<tr><td>Criptografia</td><td><code>aes256-sha256</code>, DH grupo <code>14</code></td></tr>
<tr><td>Matriz</td><td>IP público 203.0.113.10, rede 192.168.10.0/24</td></tr>
<tr><td>Filial</td><td>IP público 198.51.100.20, rede 192.168.20.0/24</td></tr>
</table>
<h3>🧰 Além do túnel, mais 3 coisas</h3>
<ol>
<li><b>Rota</b>: "para 192.168.20.0/24, vá pelo túnel" (<code>config router static</code>, <code>set device "vpn-filial"</code>).</li>
<li><b>Objeto</b> lan-filial (192.168.20.0/24).</li>
<li><b>Políticas</b> nos dois sentidos: port2 → vpn-filial e vpn-filial → port2, <b>sem NAT</b> (os IPs reais têm que chegar do outro lado).</li>
</ol>
<p>⚠️ O técnico do Rio já configurou o lado dele, mas <b>alguma coisa não bate</b>. Para investigar, rode no CLI:</p>
<pre class="cli-sample">diagnose debug application ike -1
diagnose debug enable</pre>
<p>Para mexer no outro firewall, troque o <b>Logado em</b> (no topo da tela) para <code>FW-FILIAL</code>, como se você abrisse o painel do outro equipamento.</p>`,
    quiz: [
      { q: 'A fase 1 subiu, mas a fase 2 não. O mais provável é:', options: ['Senha errada', 'As redes (seletores) não estão espelhadas nos dois lados', 'Sem internet', 'Cabo solto'], answer: 1, explain: 'Senha errada derruba a fase 1. Na fase 2 o clássico é src/dst não espelhados.' },
      { q: 'Na política que manda tráfego para o túnel, o NAT deve ficar…', options: ['Ligado', 'Desligado: o outro lado precisa ver o IP real', 'Tanto faz', 'Ligado só na volta'], answer: 1, explain: 'As regras da filial esperam 192.168.10.0/24; com NAT a origem viraria o IP público e nada casaria.' },
    ],
    mission: {
      gui: `<b>VPN › IPsec Wizard</b> (Site to Site, nome <code>vpn-filial</code>) → depois <b>VPN › IPsec Tunnels › vpn-filial › Edit</b> para deixar só AES256/SHA256 na Phase 1 Proposal. No outro lado: <b>Logado em FW-FILIAL › VPN › IPsec Tunnels › vpn-matriz › Edit</b>`,
      goal: 'Monte o lado da matriz (fase 1 <code>vpn-filial</code>, fase 2, rota, objeto, 2 políticas), descubra o que o técnico do Rio errou e corrija no FW-FILIAL. Objetivo final: o João acessa o ERP (TCP 8069).',
      tasks: [
        { text: 'Fase 1 e fase 2 do túnel UP', check: (w) => { const t = w.clone().negotiate('FW-MATRIZ', 'vpn-filial'); return t.up; } },
        { text: 'João acessa o ERP na filial (TCP 8069)', check: (w) => ok(w, 'pc-joao', 'srv-erp', 'tcp', 8069) },
        { text: 'Carla (filial) pinga o PC do João', check: (w) => ok(w, 'pc-carla', 'pc-joao', 'icmp') },
        { text: 'Criptografia forte nos dois lados (aes256-sha256)', check: (w) => ['FW-MATRIZ', 'FW-FILIAL'].every((fw) => rows(w.cfg(fw), 'vpn ipsec phase1-interface').every((p) => p.proposal.length === 1 && p.proposal[0] === 'aes256-sha256')) },
      ],
      hints: [
        'Matriz: config vpn ipsec phase1-interface → edit "vpn-filial" → set interface "port1" → set ike-version 2 → set remote-gw 198.51.100.20 → set psksecret "CafeBrasil@2026" → set proposal aes256-sha256 → set dhgrp 14 → next → end',
        'Fase 2: config vpn ipsec phase2-interface → edit "vpn-filial-p2" → set phase1name "vpn-filial" → set proposal aes256-sha256 → set src-subnet 192.168.10.0/24 → set dst-subnet 192.168.20.0/24 → next → end',
        'Rota: config router static → edit 2 → set dst 192.168.20.0/24 → set device "vpn-filial" → next → end. Objeto lan-filial e as políticas 5 (port2→vpn-filial) e 6 (vpn-filial→port2) com service ALL, sem NAT.',
        'O debug do IKE vai acusar a criptografia e a senha da filial. No FW-FILIAL: config vpn ipsec phase1-interface → edit "vpn-matriz" → set proposal aes256-sha256 → set psksecret "CafeBrasil@2026" → next → end',
      ],
      solution: {
        'FW-MATRIZ': `config firewall address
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
        'FW-FILIAL': `config vpn ipsec phase1-interface
    edit "vpn-matriz"
        set proposal aes256-sha256
        set psksecret "CafeBrasil@2026"
    next
end`,
      },
    },
  },
  // =====================================================================
  {
    id: 'troubleshoot', emoji: '🔎', title: 'Troubleshooting: o chamado do Financeiro', minutes: 20,
    content: `
<p>📞 Chamado: <i>"Sou a Ana, do Financeiro. O pessoal do Comercial já usa o ERP da filial, mas no meu PC não abre!"</i></p>
<p>Hora de investigar como um analista de verdade, de baixo para cima:</p>
<ol>
<li><b>O PC tem IP?</b> (sim, 10.10.30.x pelo DHCP)</li>
<li><b>Existe rota</b> para o destino? <code>get router info routing-table all</code></li>
<li><b>Qual regra casa?</b> O <code>diagnose debug flow</code> mostra o caminho do pacote passo a passo dentro do firewall:</li>
</ol>
<pre class="cli-sample">FW-MATRIZ # diagnose debug flow pc-ana srv-erp tcp 8069</pre>
<p><small>(No equipamento real são vários comandos: <code>diagnose debug flow filter addr ...</code>, <code>diagnose debug flow trace start 10</code>, <code>diagnose debug enable</code>. Aqui é um atalho com o mesmo tipo de saída.)</small></p>
<p>Vão aparecer pelo menos <b>três</b> problemas encadeados. Pense no caminho completo, ida e volta:</p>
<ul>
<li>Na matriz, existe regra de <b>financeiro → vpn-filial</b>?</li>
<li>A <b>fase 2</b> só combina 192.168.10.0/24 ↔ 192.168.20.0/24. A rede 10.10.30.0/24 não está no "contrato" do túnel: crie uma <b>segunda fase 2</b> nos dois lados.</li>
<li>Na filial: existe <b>rota</b> de volta para 10.10.30.0/24 pelo túnel? E uma <b>regra</b> permitindo vpn-matriz → port2 vindo do financeiro?</li>
</ul>
<h3>🎯 Menor privilégio de novo</h3>
<p>O Financeiro precisa do <b>ERP</b>, não de tudo. Crie um <b>serviço personalizado</b>:</p>
<pre class="cli-sample">config firewall service custom
    edit "ERP"
        set tcp-portrange 8069
    next
end</pre>`,
    quiz: [
      { q: 'Qual ferramenta mostra, passo a passo, qual rota e qual regra o firewall usou para um pacote?', options: ['execute ping', 'diagnose debug flow', 'show system interface', 'get system status'], answer: 1, explain: 'O debug flow é a ferramenta nº 1 de troubleshooting.' },
    ],
    mission: {
      gui: `<b>Policy & Objects › Services › Create New</b> (ERP) · <b>VPN › IPsec Tunnels › Edit › Phase 2 Selectors › Create New</b> · <b>Network › Static Routes</b> · <b>Firewall Policy</b>, nos dois firewalls. O <code>diagnose debug flow</code> fica no <b>CLI Console</b>`,
      goal: 'Faça a Ana acessar o ERP (TCP 8069), <b>só</b> o ERP. Você vai mexer nos dois firewalls.',
      tasks: [
        { text: 'Usar o diagnose debug flow', check: (w, ctx) => ranCmd(ctx, /^diag(nose)? debug flow \S+ \S+/) },
        { text: 'Ana acessa o ERP (TCP 8069)', check: (w) => ok(w, 'pc-ana', 'srv-erp', 'tcp', 8069) },
        { text: 'Ana NÃO acessa o SSH do servidor (TCP 22)', check: (w) => !ok(w, 'pc-ana', 'srv-erp', 'tcp', 22) },
        { text: 'O João continua acessando o ERP', check: (w) => ok(w, 'pc-joao', 'srv-erp', 'tcp', 8069) },
      ],
      hints: [
        'Matriz: serviço ERP (tcp 8069); fase 2 nova "vpn-filial-fin" com src 10.10.30.0/24 e dst 192.168.20.0/24; política 7: financeiro → vpn-filial, rede-financeiro → lan-filial, service "ERP", accept, sem NAT.',
        'Filial: objeto "rede-financeiro" 10.10.30.0/24; fase 2 "vpn-matriz-fin" espelhada (src 192.168.20.0/24, dst 10.10.30.0/24); rota edit 3 dst 10.10.30.0/24 device "vpn-matriz".',
        'Filial, regra de entrada: crie o serviço ERP também e uma política 4: srcintf vpn-matriz → dstintf port2, srcaddr rede-financeiro, dstaddr lan-filial, service ERP, accept.',
      ],
      solution: {
        'FW-MATRIZ': `diagnose debug flow pc-ana srv-erp tcp 8069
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
        'FW-FILIAL': `config firewall address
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
  },
  // =====================================================================
  {
    id: 'auditoria', emoji: '🧑‍⚖️', title: 'Auditoria e boas práticas', minutes: 12,
    setup: {
      'FW-MATRIZ': (w) => `config system interface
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
    content: `
<p>Segunda-feira. Um estagiário "estava testando umas coisas" no FW-MATRIZ no fim de semana. Abra <b>Security Fabric › Security Rating</b>: ele analisa a configuração como um auditor faria e dá uma nota.</p>
<h3>✅ Checklist de um firewall bem configurado</h3>
<ul>
<li><b>Nada de "any → any → ALL"</b>. Cada regra diz quem, para onde e o quê.</li>
<li><b>Administração nunca exposta na WAN</b>: HTTPS/SSH do painel só pela LAN (ou VPN). Na internet, robôs testam senhas 24 horas por dia.</li>
<li><b>Específico em cima, genérico embaixo</b>, e nenhuma regra "sombreada" (escondida por outra acima).</li>
<li><b>Perfis de segurança</b> em toda regra que sai para a internet.</li>
<li><b>Log ligado</b>: sem log não há investigação.</li>
<li><b>VPN forte</b>: IKEv2, AES-256/SHA-256, DH 14+, senha longa.</li>
<li><b>Objetos com nomes claros</b> e nada esquecido sem uso.</li>
<li><b>Backup da configuração</b> antes de qualquer mudança (<code>show</code> e guarde o texto).</li>
</ul>
<p>A regra 99 do estagiário tem NAT e "any" em tudo: inclusive <b>da internet para dentro</b>. E repare que ela também passou por cima do filtro web de todo mundo.</p>`,
    quiz: [
      { q: 'Por que não liberar HTTPS/SSH de administração na interface WAN?', options: ['Fica lento', 'Qualquer um na internet pode tentar invadir o painel', 'Gasta licença', 'Não faz diferença'], answer: 1, explain: 'Painel exposto = alvo de força bruta e de falhas de segurança do próprio firewall.' },
    ],
    mission: {
      gui: `<b>Security Fabric › Security Rating</b> → <b>Policy & Objects › Firewall Policy</b> (apague a 99) → <b>Network › Interfaces › port1 › Edit › Administrative Access</b> (deixe só PING)`,
      goal: 'Deixe a auditoria do FW-MATRIZ <b>sem nenhum erro vermelho</b>: apague a regra do estagiário e feche a administração na WAN.',
      tasks: [
        { text: 'Remover a regra 99 do estagiário', check: (w) => !policies(w, 'FW-MATRIZ').some((p) => p.key === '99') },
        { text: 'WAN (port1) só com ping', check: (w) => { const a = iface(w, 'FW-MATRIZ', 'port1').allowaccess ?? []; return a.every((x) => x === 'ping'); } },
        { text: 'Auditoria sem erros', check: (w) => !analyze(w, 'FW-MATRIZ').some((f) => f.level === 'erro') },
        { text: 'João voltou a ter o YouTube bloqueado', check: (w) => !ok(w, 'pc-joao', 'youtube.com') },
      ],
      hints: ['config firewall policy → delete 99 → end', 'config system interface → edit "port1" → set allowaccess ping → next → end'],
      solution: {
        'FW-MATRIZ': `config firewall policy
    delete 99
end
config system interface
    edit "port1"
        set allowaccess ping
    next
end`,
      },
    },
  },
];

export const lessonById = (id) => LESSONS.find((l) => l.id === id);
