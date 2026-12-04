// Módulo 1 — Fundamentos de rede.
import { M, B, ran, traced, answer } from './kit.js';

export const MODULE1 = [
  // =====================================================================
  {
    id: 'rede', module: 'Fundamentos de rede', emoji: '🌐', title: 'O que é uma rede e um IP', minutes: 10,
    pages: [
      {
        title: 'Rede: computadores conversando',
        html: `
<p>Uma <b>rede</b> é um grupo de equipamentos que conseguem trocar informação: computadores, celulares, impressoras, câmeras, servidores, até a TV da sala. Quando você manda uma mensagem no WhatsApp, abre um site ou imprime um documento, os equipamentos estão "conversando" pela rede.</p>
<p>Elas podem ser pequenas (os 3 aparelhos da sua casa ligados no roteador do provedor) ou gigantes. A <b>internet</b> é a maior de todas: milhões de redes de empresas, casas, universidades e provedores, todas ligadas entre si.</p>
<h3>🧩 As peças de uma rede</h3>
<table class="t">
<tr><th>Peça</th><th>O que faz</th><th>Analogia</th></tr>
<tr><td>Placa de rede</td><td>A "boca e o ouvido" do equipamento na rede (cabo ou Wi-Fi)</td><td>O telefone</td></tr>
<tr><td>Cabo / Wi-Fi</td><td>O meio por onde a informação passa</td><td>A estrada</td></tr>
<tr><td>Switch</td><td>Liga os equipamentos de um mesmo local entre si</td><td>O corredor do prédio</td></tr>
<tr><td>Roteador</td><td>Liga uma rede a OUTRA rede</td><td>A agência dos Correios</td></tr>
<tr><td>Firewall</td><td>Roteador que também decide o que pode passar</td><td>A portaria com seguranças</td></tr>
</table>
<p>Neste curso, o firewall faz o papel de roteador <i>e</i> de segurança, como acontece na maioria das empresas.</p>`,
        check: { q: 'Qual peça liga uma rede a OUTRA rede (por exemplo, a empresa à internet)?', options: ['Switch', 'Roteador/firewall', 'Cabo', 'Placa de rede'], answer: 1, explain: 'O switch liga equipamentos do mesmo local; quem faz a ponte entre redes diferentes é o roteador (aqui, o firewall).' },
      },
      {
        title: 'IP: o endereço de cada equipamento',
        html: `
<p>Para a informação chegar no lugar certo, cada equipamento precisa de um <b>endereço</b>. Na rede, esse endereço é o <b>IP</b> (Internet Protocol). O formato mais usado (IPv4) são quatro números de 0 a 255 separados por ponto:</p>
<div class="big-ip">192.168.10.100</div>
<p>Cada um desses números se chama <b>octeto</b> (porque por dentro tem 8 bits, vamos ver isso no próximo capítulo). Exemplos de IPs válidos: <code>10.0.0.1</code>, <code>172.16.5.20</code>, <code>8.8.8.8</code>. Inválidos: <code>192.168.1.300</code> (passou de 255) e <code>10.0.1</code> (só três números).</p>
<h3>📬 Pacotes: as cartas da rede</h3>
<p>Ninguém manda um arquivo inteiro de uma vez. A informação é quebrada em pedacinhos chamados <b>pacotes</b>. Cada pacote é como uma carta: tem o <b>IP de origem</b> (o remetente), o <b>IP de destino</b> (o destinatário) e o conteúdo.</p>
<p>Um vídeo de 1 minuto pode virar milhares de pacotes. Eles viajam separados e são remontados no destino. Se um se perder no caminho, é pedido de novo.</p>
<p>💡 <b>Regra importante:</b> o firewall nunca vê "o site do banco" ou "o arquivo". Ele vê <b>pacotes</b>, um por um, e decide para cada um se pode passar.</p>`,
        check: { q: 'Qual destes IPs é INVÁLIDO?', options: ['10.0.0.1', '172.16.5.20', '192.168.1.300', '8.8.8.8'], answer: 2, explain: 'Cada octeto vai de 0 a 255. 300 não existe.' },
      },
      {
        title: 'IP privado × IP público',
        html: `
<p>Existem dois "tipos" de IP, e entender a diferença é fundamental para tudo que vem depois.</p>
<h3>🏠 IP privado: só vale dentro de casa</h3>
<p>Três faixas foram reservadas para redes internas (empresas, casas). Elas <b>não existem na internet</b>:</p>
<table class="t">
<tr><th>Faixa</th><th>Começa com</th><th>Onde você vê</th></tr>
<tr><td>10.0.0.0/8</td><td><code>10.</code></td><td>empresas grandes</td></tr>
<tr><td>172.16.0.0/12</td><td><code>172.16.</code> até <code>172.31.</code></td><td>empresas, servidores</td></tr>
<tr><td>192.168.0.0/16</td><td><code>192.168.</code></td><td>casas e escritórios</td></tr>
</table>
<p>Como não saem para a internet, mil empresas podem usar o mesmo <code>192.168.10.100</code> sem conflito, do mesmo jeito que "apartamento 101" existe em milhares de prédios.</p>
<h3>🌍 IP público: único no mundo</h3>
<p>Na internet, cada endereço é único. A empresa recebe do provedor um (ou poucos) <b>IP público</b>, que fica na porta do firewall ligada à internet. No nosso laboratório, a matriz tem o <code>203.0.113.10</code>.</p>
<p>Então como 50 PCs com IP privado navegam usando um IP público só? O firewall faz um "disfarce" chamado <b>NAT</b>. Vamos ver isso com calma no capítulo de políticas.</p>
<p>🔎 Curiosidade: se o IP da sua casa começa com <code>100.64</code> a <code>100.127</code>, seu provedor usa <b>CGNAT</b>: você divide um IP público com outros clientes. Por isso às vezes não dá para acessar câmeras de casa de fora.</p>`,
        check: { q: 'Duas empresas diferentes podem ter, cada uma, um PC com o IP 192.168.10.100?', options: ['Não, IP é único no mundo', 'Sim, porque é um IP privado e não sai para a internet', 'Só se usarem o mesmo provedor', 'Só se estiverem na mesma cidade'], answer: 1, explain: 'IPs privados só valem dentro de cada rede. O que precisa ser único é o IP público.' },
      },
      {
        title: 'O firewall e o nosso laboratório',
        html: `
<p>O <b>firewall</b> é o porteiro entre redes. Todo pacote que quer passar de uma rede para outra (da empresa para a internet, de um setor para outro, de uma filial para a matriz) passa por ele, e ele confere as <b>regras</b>: pode ou não pode.</p>
<p>Os firewalls corporativos modernos (chamados de <b>NGFW</b>, firewall de nova geração) fazem muito mais que isso: distribuem IP, separam setores, bloqueiam sites por categoria, reconhecem aplicativos, criam túneis criptografados entre unidades e registram tudo em log. É o que você vai aprender.</p>
<div class="lab-map">
<b>Nosso laboratório: a empresa "Café Brasil"</b><br>
🏢 <b>Matriz (São Paulo)</b>, firewall <code>FW-MATRIZ</code>: PC do João (Comercial), PC da Maria (Marketing), notebook do Diretor, o Financeiro (PC da Ana + impressora) e um servidor web.<br>
🏬 <b>Filial (Rio)</b>, firewall <code>FW-FILIAL</code>: PC da Carla e o <b>Servidor ERP</b> (o sistema de gestão da empresa).<br>
☁️ <b>Internet</b>: sites, servidores DNS e um "cliente na internet" (um celular no 4G).
</div>
<h3>🖥️ O painel do firewall</h3>
<p>À direita está o <b>painel web</b>, organizado como o do equipamento de verdade (por isso os menus ficam em inglês):</p>
<table class="t">
<tr><th>Menu</th><th>Para que serve</th></tr>
<tr><td>${M('Dashboard')}</td><td>Resumo: status, quem pegou IP, rotas, VPNs</td></tr>
<tr><td>${M('Network')}</td><td>Portas, VLANs, DHCP e rotas</td></tr>
<tr><td>${M('Policy & Objects')}</td><td>As <b>políticas</b> (regras) e os objetos que elas usam</td></tr>
<tr><td>${M('Security Profiles')}</td><td>Filtro de sites, controle de aplicativos</td></tr>
<tr><td>${M('VPN')}</td><td>Túneis entre unidades</td></tr>
<tr><td>${M('System')}</td><td>Administradores e configurações gerais</td></tr>
<tr><td>${M('Log & Report')}</td><td>O que passou e o que foi bloqueado</td></tr>
</table>
<p>No canto superior direito do painel fica o botão ${B('&gt;_')}, o <b>CLI Console</b> (a linha de comando). Tudo que se faz clicando também se faz por comando. Para "entrar" no outro firewall, troque o <b>Logado em</b> no topo da tela.</p>
<p>Já o ${B('🗺️ Mapa da rede e testes')} é uma ferramenta só do laboratório: ele mostra o pacote viajando e explica cada decisão.</p>`,
      },
    ],
    quiz: [
      { q: 'O que é um pacote?', options: ['Um programa instalado no PC', 'Um pedacinho de informação com origem e destino', 'Um cabo de rede', 'Um tipo de firewall'], answer: 1, explain: 'Toda comunicação é quebrada em pacotes, e cada um carrega o IP de origem e o de destino, como uma carta.' },
      { q: 'Qual destes é um IP privado?', options: ['8.8.8.8', '200.150.10.2', '192.168.10.100', '142.250.0.1'], answer: 2, explain: '192.168.x.x é uma das três faixas privadas (as outras são 10.x.x.x e 172.16–31.x.x).' },
      { q: 'Em qual menu do painel ficam as regras do que pode ou não passar?', options: ['Dashboard', 'Network', 'Policy & Objects', 'System'], answer: 2, explain: 'Policy & Objects › Firewall Policy é onde ficam as políticas.' },
    ],
    mission: {
      goal: 'Ver um pacote andando pela rede e descobrir por que a internet ainda não funciona.',
      steps: [
        `No topo da tela, clique em ${B('🗺️ Mapa da rede e testes')}.`,
        `Origem ${B('PC do João')}, Destino ${B('PC da Maria')}, Protocolo ${B('ICMP (ping)')} → ${B('🚀 Enviar pacote')}. Leia cada passo do resultado.`,
        `Agora clique no atalho ${B('João → google.com')} e leia o motivo da falha.`,
        `Volte em ${B('🖥️ Painel do firewall')} e abra ${M('Policy & Objects › Firewall Policy')}: a lista só tem a <b>Implicit Deny</b>.`,
      ],
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('rede') },
        { text: 'Mandar um ping do PC do João para o PC da Maria', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'pc-maria'), simulate: (ctx) => ctx.traces.push({ from: 'pc-joao', to: 'pc-maria' }) },
        { text: 'Tentar abrir google.com pelo PC do João (vai falhar, e tudo bem!)', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'google.com'), simulate: (ctx) => ctx.traces.push({ from: 'pc-joao', to: 'google.com' }) },
        { text: 'Abrir Policy & Objects › Firewall Policy', check: (w, ctx) => ran(ctx, /^gui:pol-policy/), simulate: (ctx) => ctx.cmds.push({ line: 'gui:pol-policy' }) },
      ],
      hints: ['O ping entre João e Maria funciona sem passar pelo firewall: os dois estão na mesma rede, e o switch entrega direto.', 'O google.com falha porque ainda NÃO existe nenhuma política liberando a saída. Quando nada casa, vale a "Implicit Deny" (política 0), que nega tudo.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'mascara', module: 'Fundamentos de rede', emoji: '🧮', title: 'Máscara, rede e CIDR (o "/24")', minutes: 15,
    pages: [
      {
        title: 'Rua e número da casa',
        html: `
<p>Todo IP tem duas partes: o <b>endereço da rua</b> (a <b>rede</b>) e o <b>número da casa</b> (o <b>host</b>, o equipamento). Quem diz onde termina a rua e começa a casa é a <b>máscara de rede</b> (no painel ela aparece como <i>Netmask</i>).</p>
<div class="big-ip"><span class="net">192.168.10</span>.<span class="host">100</span> &nbsp;/&nbsp; <span class="net">255.255.255</span>.<span class="host">0</span></div>
<p>Leia assim: onde a máscara tem <b>255</b>, aquele número faz parte da <span style="color:var(--blue)">rua</span>; onde tem <b>0</b>, é o <span style="color:var(--amber)">número da casa</span>. Então:</p>
<ul>
<li><code>192.168.10.100</code> e <code>192.168.10.37</code> moram na mesma rua (<code>192.168.10</code>). Conversam <b>direto</b>.</li>
<li><code>192.168.10.100</code> e <code>192.168.11.5</code> moram em ruas diferentes. Para conversar, precisam de alguém que conheça as duas ruas: o <b>roteador</b>.</li>
</ul>
<p>Por que isso importa? Porque o PC usa a máscara para decidir: "o destino está na minha rede? Entrego direto. Não está? Mando para o gateway". Máscara errada = PC tentando entregar direto para alguém que está em outra rede, e nada funciona.</p>`,
        check: { q: 'Com máscara 255.255.255.0, os IPs 10.1.1.5 e 10.1.2.5 estão na mesma rede?', options: ['Sim', 'Não, o terceiro número é diferente', 'Depende do gateway', 'Só se forem do mesmo fabricante'], answer: 1, explain: 'Com 255.255.255.0, os três primeiros números são a rede: 10.1.1 ≠ 10.1.2.' },
      },
      {
        title: 'Os bits por trás do 255',
        html: `
<p>Por dentro, o computador não enxerga "192". Ele enxerga <b>bits</b>, zeros e uns. Cada octeto do IP tem 8 bits, então o IP inteiro tem <b>32 bits</b>.</p>
<table class="t">
<tr><th>Decimal</th><th>Binário (8 bits)</th></tr>
<tr><td>255</td><td><code>11111111</code></td></tr>
<tr><td>192</td><td><code>11000000</code></td></tr>
<tr><td>128</td><td><code>10000000</code></td></tr>
<tr><td>0</td><td><code>00000000</code></td></tr>
</table>
<p>A máscara é sempre uma fila de <b>uns</b> (a parte da rede) seguida de uma fila de <b>zeros</b> (a parte dos hosts). Ela nunca mistura: <code>255.0.255.0</code> não é uma máscara válida.</p>
<p>O <b>CIDR</b> é um jeito curto de escrever a máscara: é só <b>contar quantos uns</b> ela tem. <code>255.255.255.0</code> = 8+8+8+0 = 24 uns → <b>/24</b>. Por isso se escreve <code>192.168.10.0/24</code>.</p>
<p>No painel, os campos <i>IP/Netmask</i> aceitam os dois jeitos: <code>192.168.10.1/24</code> ou <code>192.168.10.1/255.255.255.0</code>.</p>
<p>Experimente na calculadora: os bits <span style="color:var(--blue)">azuis</span> são a rede e os <span style="color:var(--amber)">amarelos</span>, os hosts. Mude o /24 para /26 e veja a rede "encolher".</p>
<div data-widget="calc"></div>`,
      },
      {
        title: 'Endereço de rede, broadcast e quantos cabem',
        html: `
<p>Numa rede <code>192.168.10.0/24</code>, os endereços vão de <code>.0</code> a <code>.255</code> (256 no total). Mas dois são especiais e <b>não vão para nenhum equipamento</b>:</p>
<ul>
<li><b>O primeiro (<code>192.168.10.0</code>)</b> é o <b>endereço de rede</b>, o "nome da rua". É ele que aparece nas rotas e nos objetos.</li>
<li><b>O último (<code>192.168.10.255</code>)</b> é o <b>broadcast</b>, "falar com todo mundo da rua ao mesmo tempo".</li>
</ul>
<p>Sobram 254 endereços para PCs, impressoras etc. A conta geral é <b>2<sup>(32 − CIDR)</sup> − 2</b>.</p>
<table class="t">
<tr><th>CIDR</th><th>Netmask</th><th>Endereços</th><th>Equipamentos</th><th>Uso típico</th></tr>
<tr><td>/24</td><td>255.255.255.0</td><td>256</td><td>254</td><td>a rede de um escritório</td></tr>
<tr><td>/25</td><td>255.255.255.128</td><td>128</td><td>126</td><td>meia rede</td></tr>
<tr><td>/26</td><td>255.255.255.192</td><td>64</td><td>62</td><td>um setor</td></tr>
<tr><td>/30</td><td>255.255.255.252</td><td>4</td><td>2</td><td>ligação entre 2 roteadores</td></tr>
<tr><td>/32</td><td>255.255.255.255</td><td>1</td><td>1</td><td>um único equipamento</td></tr>
<tr><td>/0</td><td>0.0.0.0</td><td>todos</td><td>—</td><td>"qualquer lugar" (rota padrão)</td></tr>
</table>
<p>Dois que você vai ver o tempo todo: <b>/32</b> quer dizer "exatamente este IP" (usado para apontar para um servidor ou impressora), e <b>0.0.0.0/0</b> quer dizer "qualquer endereço do mundo".</p>`,
        check: { q: 'Quantos equipamentos cabem numa rede /26?', options: ['26', '62', '64', '254'], answer: 1, explain: '2^(32−26) = 64 endereços, menos rede e broadcast = 62.' },
      },
      {
        title: 'Gateway: a porta de saída da rua',
        html: `
<p>Quando o destino está <b>fora</b> da rede, o PC não sabe o caminho. Ele entrega o pacote para o <b>gateway</b> (o "portão padrão"): o equipamento da rua que sabe chegar em outras ruas. Na empresa, o gateway é quase sempre o <b>firewall</b>.</p>
<p>No nosso laboratório, o gateway da matriz é <code>192.168.10.1</code>, o IP do FW-MATRIZ do lado de dentro.</p>
<h3>🧠 A decisão do PC, passo a passo</h3>
<ol>
<li>O PC <code>192.168.10.100/24</code> quer falar com <code>192.168.10.101</code>. Mesma rede → entrega direto (o firewall nem fica sabendo).</li>
<li>Agora quer falar com <code>8.8.8.8</code>. Não é <code>192.168.10.x</code> → manda para o gateway <code>192.168.10.1</code>.</li>
<li>O firewall recebe, consulta a <b>tabela de rotas</b> e as <b>políticas</b> e decide se e por onde mandar.</li>
</ol>
<p>Isso explica uma coisa importante: <b>o firewall não consegue bloquear tráfego dentro da mesma rede</b>, porque esse tráfego nem passa por ele. Se você quer controlar a conversa entre setores, eles precisam estar em redes diferentes. É o que faremos com VLANs.</p>
<h3>❌ Erros comuns</h3>
<ul>
<li><b>Máscara errada no PC</b>: ele acha que o destino está na rede dele e nunca manda ao gateway.</li>
<li><b>Gateway errado</b>: o PC fala com a rede local, mas nada fora dela funciona.</li>
<li><b>IP do PC igual ao de outro</b> (conflito de IP): os dois ficam instáveis.</li>
</ul>`,
      },
    ],
    quiz: [
      { q: 'Quantos equipamentos cabem numa rede /24?', options: ['24', '254', '256', '1024'], answer: 1, explain: '256 endereços, menos o de rede e o de broadcast = 254.' },
      { q: 'Qual é o endereço de REDE de 192.168.10.37/24?', options: ['192.168.10.1', '192.168.10.0', '192.168.10.255', '192.168.0.0'], answer: 1, explain: 'Com /24, os 3 primeiros números são a rede; o último vira 0.' },
      { q: 'O PC 192.168.10.5/24 quer falar com 192.168.11.5. O que ele faz?', options: ['Entrega direto, é a mesma rede', 'Manda para o gateway, é outra rede', 'Desiste', 'Pergunta ao DHCP'], answer: 1, explain: 'O terceiro número mudou (10 → 11): com /24 isso é outra "rua", então vai pelo gateway.' },
      { q: '/26 é igual a qual Netmask?', options: ['255.255.255.0', '255.255.255.192', '255.255.255.252', '255.255.0.0'], answer: 1, explain: '26 uns: 24 nos três primeiros bytes + 2 no último (11000000 = 192).' },
    ],
    mission: {
      goal: 'Praticar com a calculadora e encontrar a tabela de rotas do firewall.',
      steps: [
        'Na calculadora da página 2, teste <code>10.0.0.5/26</code>, <code>172.16.4.1/30</code> e <code>192.168.1.1/32</code>.',
        `Responda abaixo: qual o endereço de broadcast da rede <code>10.10.30.0/24</code>?`,
        `No painel, abra ${M('Network › Static Routes')}: é ali que a rota padrão (0.0.0.0/0) foi criada.`,
      ],
      cli: '<code>get router info routing-table all</code>',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('mascara') },
        answer('mascara:bc', 'Broadcast de 10.10.30.0/24:', '10.10.30.?', (v) => v.trim() === '10.10.30.255', '10.10.30.255'),
        { text: 'Abrir Network › Static Routes (ou ver as rotas no CLI)', check: (w, ctx) => ran(ctx, /^(gui:net-routes|get router info routing-table)/), simulate: (ctx) => ctx.cmds.push({ line: 'gui:net-routes' }) },
      ],
      hints: ['O broadcast é o ÚLTIMO endereço da rede. Numa /24, o último número é 255.', 'Na rota 0.0.0.0/0, o Gateway 203.0.113.1 é o roteador do provedor. Tudo que o firewall não conhece vai para lá.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'camadas', module: 'Fundamentos de rede', emoji: '🥞', title: 'Camadas: como a informação viaja', minutes: 12,
    pages: [
      {
        title: 'Por que existem camadas',
        html: `
<p>Mandar um "oi" pelo WhatsApp envolve várias tarefas diferentes: transformar o texto em dados, dividir em pedaços, endereçar para o servidor certo, transformar em sinal elétrico ou de rádio… Se uma peça só fizesse tudo, qualquer mudança quebraria o resto.</p>
<p>Por isso a comunicação é dividida em <b>camadas</b>. Cada uma resolve um problema e confia na de baixo. É como mandar uma encomenda pelos Correios:</p>
<table class="t">
<tr><th>Camada (modelo TCP/IP)</th><th>Pergunta que resolve</th><th>Nos Correios</th></tr>
<tr><td>4 · <b>Aplicação</b></td><td>O que está sendo dito? (site, e-mail, DNS)</td><td>O conteúdo da carta</td></tr>
<tr><td>3 · <b>Transporte</b> (TCP/UDP)</td><td>Para qual <b>programa</b> do destino? Chegou tudo?</td><td>"Aos cuidados do setor X", aviso de recebimento</td></tr>
<tr><td>2 · <b>Rede</b> (IP)</td><td>Para qual <b>equipamento</b>, em qual rede?</td><td>Endereço e CEP</td></tr>
<tr><td>1 · <b>Enlace / físico</b> (Ethernet, Wi-Fi, MAC)</td><td>Como chegar no próximo vizinho?</td><td>O carteiro e o caminhão</td></tr>
</table>
<p>Você vai ouvir falar também no <b>modelo OSI</b>, com 7 camadas. É o mesmo raciocínio, só mais detalhado. Quando alguém diz "isso é um problema de camada 2", está falando de switch/MAC; "camada 3" é IP/roteamento; "camada 7" é a aplicação.</p>`,
        check: { q: 'O IP (origem e destino) pertence a qual camada?', options: ['Aplicação', 'Transporte', 'Rede', 'Física'], answer: 2, explain: 'O IP é a camada de rede (camada 3 no modelo OSI).' },
      },
      {
        title: 'Encapsulamento: uma caixa dentro da outra',
        html: `
<p>Quando o PC manda dados, cada camada <b>embrulha</b> o que recebeu de cima e cola a sua etiqueta (o <b>cabeçalho</b>). No destino, cada camada tira a sua etiqueta e passa para cima. Isso se chama <b>encapsulamento</b>.</p>
<p>Clique em cada camada do pacote abaixo, um acesso do João ao google.com:</p>
<div data-widget="packet"></div>
<p>Repare em uma coisa: no caminho, os roteadores olham principalmente a camada de <b>rede</b> (IP) para decidir para onde mandar. Os <b>firewalls</b> olham também o <b>transporte</b> (portas). Os firewalls de nova geração ainda abrem a <b>aplicação</b> para ver qual site ou aplicativo está ali dentro. É por isso que eles conseguem bloquear "redes sociais" e não só "a porta 443".</p>`,
      },
      {
        title: 'O que o firewall olha em cada camada',
        html: `
<table class="t">
<tr><th>Camada</th><th>O que o firewall usa dela</th><th>Onde aparece no painel</th></tr>
<tr><td>Enlace (MAC)</td><td>Identificar um equipamento específico da rede local</td><td>Addresses › Type <i>Device (MAC Address)</i></td></tr>
<tr><td>Rede (IP)</td><td>De onde vem, para onde vai, por qual interface</td><td>Policy: Incoming/Outgoing Interface, Source, Destination; Static Routes</td></tr>
<tr><td>Transporte (TCP/UDP + porta)</td><td>Qual serviço: 443 = HTTPS, 53 = DNS…</td><td>Policy: Service; Services</td></tr>
<tr><td>Aplicação</td><td>Qual site, categoria ou aplicativo</td><td>Security Profiles: Web Filter, Application Control</td></tr>
</table>
<p>Quando um pacote é bloqueado, saber em qual camada aconteceu ajuda muito a investigar:</p>
<ul>
<li>"Nem chega no firewall" → camada 1/2 (cabo, VLAN, Wi-Fi, IP do PC).</li>
<li>"Chega, mas não tem rota" → camada 3.</li>
<li>"Tem rota, mas a política nega" → camada 3/4 (IP, porta).</li>
<li>"A política libera, mas o site mostra página de bloqueio" → camada 7 (perfil de segurança).</li>
</ul>
<p>O ${B('🗺️ Mapa da rede e testes')} mostra exatamente essa sequência no resultado de cada pacote.</p>`,
        check: { q: 'O site abre a página de bloqueio do firewall. Em qual camada a decisão foi tomada?', options: ['Física', 'Rede', 'Transporte', 'Aplicação'], answer: 3, explain: 'A página de bloqueio vem do Web Filter, que analisa o site/categoria: camada de aplicação.' },
      },
    ],
    quiz: [
      { q: 'Qual camada responde "para qual PROGRAMA do destino é esse pacote"?', options: ['Rede (IP)', 'Transporte (porta TCP/UDP)', 'Enlace (MAC)', 'Física'], answer: 1, explain: 'A porta, na camada de transporte, diz qual serviço/programa vai receber: 443 é o servidor web HTTPS, 53 é o DNS.' },
      { q: 'O que é encapsulamento?', options: ['Criptografar os dados', 'Cada camada embrulhar o pacote com seu próprio cabeçalho', 'Comprimir arquivos', 'Bloquear um pacote'], answer: 1, explain: 'É a "caixa dentro da caixa": aplicação → TCP/UDP → IP → Ethernet.' },
    ],
    mission: {
      goal: 'Ver as camadas na prática, no rastreio de um pacote.',
      steps: [
        `Abra ${B('🗺️ Mapa da rede e testes')}, origem ${B('PC da Carla')}, destino ${B('google.com')}, ${B('TCP')} porta <code>443</code> → Enviar. (A filial já tem internet.)`,
        `No resultado, veja as camadas em ação: DNS (aplicação), rota (rede), política (rede + transporte), NAT. Depois abra ${B('🔬 diagnose debug flow')}.`,
        'No debug, a linha "received a packet(proto=…" mostra o protocolo de transporte. Responda: qual número aparece para o TCP?',
      ],
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('camadas') },
        { text: 'Mandar um pacote da Carla para google.com (TCP 443)', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-carla' && t.to === 'google.com' && t.ok), simulate: (ctx) => ctx.traces.push({ from: 'pc-carla', to: 'google.com', proto: 'tcp', port: 443, ok: true }) },
        answer('camadas:proto', 'Número do protocolo TCP no debug (proto=?):', 'número', (v) => v.trim() === '6', '6'),
      ],
      hints: ['O debug só aparece quando o pacote passa pelo firewall. Se você testar Carla → Servidor ERP, os dois estão na mesma rede e o switch entrega direto, sem firewall no meio.', 'No debug, procure o trecho "received a packet(proto=...". O primeiro pacote é a consulta DNS (UDP = 17); o de HTTPS é TCP.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'portas', module: 'Fundamentos de rede', emoji: '🚪', title: 'TCP, UDP e portas', minutes: 15,
    pages: [
      {
        title: 'Portas: o "ramal" de cada serviço',
        html: `
<p>O IP leva o pacote até o <b>equipamento</b> certo. Mas um servidor pode estar rodando vários programas ao mesmo tempo: site, e-mail, acesso remoto… Como ele sabe para qual programa entregar?</p>
<p>Pela <b>porta</b>: um número de 1 a 65535 que funciona como o <b>ramal</b> de uma empresa. O IP é o telefone da empresa; a porta é o ramal do setor.</p>
<table class="t">
<tr><th>Porta</th><th>Serviço</th><th>Para que serve</th></tr>
<tr><td>80 / TCP</td><td>HTTP</td><td>sites sem criptografia</td></tr>
<tr><td>443 / TCP</td><td>HTTPS</td><td>sites com cadeado (quase todos hoje)</td></tr>
<tr><td>53 / UDP e TCP</td><td>DNS</td><td>traduzir nomes em IPs</td></tr>
<tr><td>22 / TCP</td><td>SSH</td><td>acesso remoto a servidores e firewalls</td></tr>
<tr><td>3389 / TCP</td><td>RDP</td><td>área de trabalho remota do Windows</td></tr>
<tr><td>25, 465, 993 / TCP</td><td>SMTP, SMTPS, IMAPS</td><td>e-mail</td></tr>
<tr><td>445 / TCP</td><td>SMB</td><td>compartilhamento de pastas do Windows</td></tr>
<tr><td>9100 / TCP</td><td>RAW/JetDirect</td><td>impressão</td></tr>
<tr><td>8069 / TCP</td><td>(nosso ERP)</td><td>sistema interno da Café Brasil</td></tr>
</table>
<p>Do lado de quem pede (o PC), a porta de origem é um número aleatório alto (ex.: 51234). Ela só serve para a resposta voltar para a aba certa do navegador.</p>
<p>No painel, os serviços com nome ficam em ${M('Policy & Objects › Services')}. Uma política nunca diz "libera o Google"; ela diz "libera o serviço <b>HTTPS</b> (TCP 443)".</p>`,
        check: { q: 'Qual porta um site com cadeado (HTTPS) usa?', options: ['80', '443', '53', '22'], answer: 1, explain: 'HTTPS = TCP 443. O 80 é HTTP sem criptografia.' },
      },
      {
        title: 'TCP × UDP',
        html: `
<p>Existem dois "jeitos de entregar" na camada de transporte:</p>
<table class="t">
<tr><th></th><th>TCP</th><th>UDP</th></tr>
<tr><td>Analogia</td><td>Carta registrada com aviso de recebimento</td><td>Panfleto jogado na caixa de correio</td></tr>
<tr><td>Garante a entrega?</td><td>Sim: confirma cada pedaço e reenvia o que se perdeu</td><td>Não: manda e pronto</td></tr>
<tr><td>Começa com "aperto de mão"?</td><td>Sim (3 vias)</td><td>Não</td></tr>
<tr><td>Velocidade</td><td>Um pouco mais lento</td><td>Mais rápido, menos atraso</td></tr>
<tr><td>Usado em</td><td>sites, e-mail, arquivos, ERP, SSH</td><td>DNS, chamadas de voz/vídeo, jogos, streaming ao vivo</td></tr>
</table>
<h3>🤝 O aperto de mão do TCP (3-way handshake)</h3>
<p>Antes de mandar dados, o TCP abre a conexão em três passos. Clique para ver:</p>
<div data-widget="handshake"></div>
<p>Por que isso importa para o firewall? Porque ele acompanha esse início. Quando o PC manda o SYN e a política permite, o firewall cria uma <b>sessão</b> ("João está conversando com o Google na 443") e libera automaticamente as respostas dessa conversa. Isso se chama firewall <b>stateful</b>.</p>`,
        check: { q: 'Qual protocolo o DNS usa normalmente?', options: ['TCP', 'UDP', 'ICMP', 'Nenhum'], answer: 1, explain: 'DNS usa UDP 53 na maioria das consultas (e TCP 53 em casos maiores).' },
      },
      {
        title: 'Stateful: o firewall tem memória',
        html: `
<p>Imagine o porteiro de um prédio. Um morador sai e diz: "vou ali buscar uma pizza". Quando ele volta com o entregador, o porteiro deixa entrar, porque <b>lembra</b> que o morador saiu para isso.</p>
<p>O firewall faz igual. Ele guarda uma <b>tabela de sessões</b>: cada conversa iniciada e permitida fica registrada (origem, destino, portas, protocolo). As respostas que batem com uma sessão aberta passam direto, sem precisar de política no sentido contrário.</p>
<p>Consequências práticas:</p>
<ul>
<li>Você cria políticas <b>só no sentido de quem inicia</b>. "LAN → internet" já cobre as respostas dos sites.</li>
<li>Quem está na internet <b>não consegue iniciar</b> uma conexão para dentro, a não ser que você crie isso de propósito (veremos no capítulo de Virtual IP).</li>
<li>O <b>ping</b> usa outro protocolo, o <b>ICMP</b>, que não tem porta. Ele serve para testar se um equipamento responde. No painel, o serviço se chama <b>PING</b>.</li>
</ul>
<h3>🔒 Porta aberta × porta fechada</h3>
<p>Mesmo que o firewall deixe passar, o destino só responde se tiver um programa "escutando" naquela porta. Se não tiver, a conexão é <b>recusada</b>. São coisas diferentes:</p>
<ul>
<li><b>Bloqueado pelo firewall</b>: o firewall descartou. Problema de política.</li>
<li><b>Porta fechada</b>: chegou no servidor, mas nada atende ali. Problema no servidor (ou porta errada).</li>
</ul>`,
      },
    ],
    quiz: [
      { q: 'Por que não é preciso criar uma política "internet → LAN" para as respostas dos sites voltarem?', options: ['Porque a internet é confiável', 'Porque o firewall é stateful e libera as respostas de conversas já permitidas', 'Porque o NAT faz isso', 'Porque o DNS libera'], answer: 1, explain: 'O firewall lembra das sessões abertas e deixa passar as respostas.' },
      { q: 'O pacote chegou no servidor, mas a conexão foi recusada. O mais provável é:', options: ['O firewall bloqueou', 'Nenhum programa escuta naquela porta no servidor', 'Faltou NAT', 'O cabo está solto'], answer: 1, explain: 'Se chegou no servidor, o firewall deixou passar. "Recusada" = porta fechada no destino.' },
      { q: 'Qual combinação é a do acesso remoto do Windows?', options: ['TCP 22', 'TCP 3389', 'UDP 53', 'TCP 443'], answer: 1, explain: 'RDP = TCP 3389. SSH = TCP 22.' },
    ],
    mission: {
      goal: 'Descobrir quais portas o Servidor ERP atende. A Carla está na mesma rede dele, então nenhum firewall atrapalha o teste.',
      steps: [
        `${B('🗺️ Mapa da rede e testes')}: origem ${B('PC da Carla')}, destino ${B('Servidor ERP')}, ${B('TCP')}.`,
        'Teste a porta <code>8069</code> (o ERP), depois <code>22</code> (SSH) e <code>3389</code> (RDP).',
        'Responda: em qual dessas portas o servidor NÃO respondeu?',
      ],
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('portas') },
        { text: 'Testar o ERP na porta 8069', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-carla' && t.to === 'srv-erp' && Number(t.port) === 8069), simulate: (ctx) => ctx.traces.push({ from: 'pc-carla', to: 'srv-erp', proto: 'tcp', port: 8069 }) },
        { text: 'Testar a porta 3389', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-carla' && t.to === 'srv-erp' && Number(t.port) === 3389), simulate: (ctx) => ctx.traces.push({ from: 'pc-carla', to: 'srv-erp', proto: 'tcp', port: 3389 }) },
        answer('portas:fechada', 'Porta que NÃO respondeu:', 'número da porta', (v) => v.trim() === '3389', '3389'),
      ],
      hints: ['"Chegou, mas a porta está fechada" no resultado = nada escuta ali. Não é culpa do firewall.', 'O servidor ERP é Linux: atende o ERP (8069) e SSH (22), mas não RDP (que é do Windows).'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'switch', module: 'Fundamentos de rede', emoji: '🔀', title: 'Switch, MAC e ARP', minutes: 12,
    pages: [
      {
        title: 'MAC: a identidade da placa de rede',
        html: `
<p>Além do IP, toda placa de rede tem um <b>endereço MAC</b>, gravado de fábrica. Ele tem 6 pares de caracteres hexadecimais (0-9 e a-f):</p>
<div class="big-ip"><span class="net">a4:83:e7</span>:<span class="host">9c:00:07</span></div>
<ul>
<li>Os <b>3 primeiros pares</b> (o <i>OUI</i>) dizem o <b>fabricante</b>: <code>a4:83:e7</code> é da Apple, <code>00:26:ab</code> é da Epson, <code>3c:52:82</code> é da HP.</li>
<li>Os 3 últimos são o número de série daquela placa.</li>
</ul>
<p>Você vai encontrar o MAC escrito de vários jeitos: <code>A4-83-E7-9C-00-07</code> (Windows), <code>a4:83:e7:9c:00:07</code> (Linux, firewalls) ou <code>a483.e79c.0007</code> (switches Cisco). É o mesmo endereço.</p>
<h3>IP × MAC</h3>
<table class="t">
<tr><th></th><th>IP</th><th>MAC</th></tr>
<tr><td>Analogia</td><td>O endereço onde você mora hoje</td><td>O seu CPF</td></tr>
<tr><td>Muda?</td><td>Sim (outra rede, outro DHCP)</td><td>Não (é da placa)</td></tr>
<tr><td>Alcance</td><td>Vai de rede em rede, até o outro lado do mundo</td><td>Só vale dentro da rede local</td></tr>
<tr><td>Camada</td><td>Rede (3)</td><td>Enlace (2)</td></tr>
</table>
<p>No dia a dia, "pegar o MAC da máquina" serve para fixar o IP dela no DHCP ou criar uma regra só para ela, mesmo que o IP mude.</p>`,
        check: { q: 'O MAC 00:26:ab:42:91:0c pertence a qual fabricante?', options: ['Apple', 'Epson', 'HP', 'Dell'], answer: 1, explain: 'O prefixo 00:26:ab é da Epson (é a impressora do laboratório).' },
      },
      {
        title: 'O switch: o carteiro do prédio',
        html: `
<p>O <b>switch</b> liga os equipamentos de um mesmo local. Ele trabalha com <b>MAC</b>, não com IP: vai aprendendo em qual porta física está cada MAC e entrega cada quadro só na porta certa.</p>
<p>É como o carteiro de um prédio que, com o tempo, decora "o morador do 101 é o fulano". No começo ele não sabe, então grita no corredor; depois de aprender, entrega direto.</p>
<h3>📣 ARP: "quem tem esse IP?"</h3>
<p>O PC sabe o <b>IP</b> com quem quer falar, mas, para entregar na rede local, precisa do <b>MAC</b>. Ele então manda um <b>broadcast ARP</b> para todo mundo:</p>
<pre class="cli-sample">PC do João: "Quem tem o IP 192.168.10.101? Me fala seu MAC!"
PC da Maria: "Sou eu! Meu MAC é a4:83:e7:5b:20:02."</pre>
<p>O João anota a resposta na <b>tabela ARP</b> dele e passa a mandar direto para aquele MAC.</p>
<p>Se o destino está em <b>outra rede</b>, o PC não pergunta o MAC do destino: pergunta o MAC do <b>gateway</b> (o firewall) e entrega o pacote para ele. Na rede seguinte, o firewall faz o próprio ARP. O MAC muda a cada "salto"; o IP de origem e de destino continuam os mesmos.</p>
<p>O firewall também tem tabela ARP. Pelo CLI: <code>get system arp</code>. Ela mostra IP, MAC e interface de quem conversou com ele.</p>`,
        check: { q: 'O ARP serve para…', options: ['Descobrir o IP de um site', 'Descobrir o MAC de quem tem um certo IP na rede local', 'Criptografar a rede', 'Dar IP aos PCs'], answer: 1, explain: 'DNS descobre IP a partir de nome; ARP descobre MAC a partir de IP (só na rede local).' },
      },
      {
        title: 'Broadcast e por que separar redes',
        html: `
<p>Na rede local, várias coisas usam <b>broadcast</b> (mensagens para todos): o ARP, o pedido de IP do DHCP, alguns anúncios de impressoras e compartilhamentos. Numa rede com 20 PCs isso não é nada. Numa rede plana com 2000 equipamentos, vira ruído constante.</p>
<p>E tem o problema de <b>segurança</b>: todo mundo na mesma rede "se enxerga". Um PC infectado pode tentar acessar diretamente os outros, e o firewall nem fica sabendo, porque esse tráfego não passa por ele.</p>
<p>A solução é dividir em redes menores (os <b>domínios de broadcast</b>), uma por setor ou função: administrativo, financeiro, visitantes, câmeras, servidores. Entre elas, o tráfego passa obrigatoriamente pelo firewall. Fazer isso sem comprar um switch para cada setor é exatamente o papel das <b>VLANs</b>, que você vai configurar no módulo 2.</p>
<h3>❌ Erros comuns</h3>
<ul>
<li><b>Dois equipamentos com o mesmo IP</b>: o ARP responde com dois MACs diferentes e a conexão fica instável ("às vezes funciona").</li>
<li><b>MAC "aleatório"</b>: celulares modernos trocam o MAC por rede Wi-Fi por privacidade. Regras por MAC funcionam bem em PCs e impressoras, mas em celulares nem sempre.</li>
</ul>`,
      },
    ],
    quiz: [
      { q: 'O switch decide para qual porta mandar usando…', options: ['O IP de destino', 'O MAC de destino', 'A porta TCP', 'O nome do site'], answer: 1, explain: 'Switch é camada 2: trabalha com MAC.' },
      { q: 'O João vai mandar um pacote para 8.8.8.8 (fora da rede). Ele faz ARP perguntando o MAC de quem?', options: ['Do 8.8.8.8', 'Do gateway (o firewall)', 'Da Maria', 'De ninguém'], answer: 1, explain: 'Para destinos fora da rede, o pacote é entregue ao gateway: é o MAC dele que interessa.' },
    ],
    mission: {
      goal: 'Encontrar o MAC de um equipamento e o fabricante dele, como no dia a dia.',
      steps: [
        `Abra o CLI Console (${B('&gt;_')} no topo do painel) e rode <code>get system arp</code>.`,
        `Ou abra ${M('Dashboard › Network')} e veja o quadro <b>DHCP</b>, que mostra MAC e fabricante (<i>Vendor</i>).`,
        'Responda: qual o MAC do PC da Maria?',
      ],
      cli: '<code>get system arp</code> e <code>execute dhcp lease-list</code>',
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('switch') },
        { text: 'Ver a tabela ARP ou o quadro DHCP', check: (w, ctx) => ran(ctx, /^(gui:dash-network|get sys(tem)? arp|execute dhcp lease-list)/), simulate: (ctx) => ctx.cmds.push({ line: 'get system arp' }) },
        answer('switch:mac', 'MAC do PC da Maria:', 'aa:bb:cc:dd:ee:ff', (v) => v.toLowerCase().replace(/[^0-9a-f]/g, '') === 'a483e75b2002', 'a4:83:e7:5b:20:02'),
      ],
      hints: ['No quadro DHCP, a coluna Hostname mostra "pc-maria".', 'Pode escrever o MAC com dois-pontos, hífens ou tudo junto: a correção aceita qualquer formato.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'dns', module: 'Fundamentos de rede', emoji: '📒', title: 'DNS: a agenda de contatos da internet', minutes: 10,
    pages: [
      {
        title: 'Nomes para humanos, IPs para máquinas',
        html: `
<p>Ninguém decora <code>142.250.79.46</code>. A gente digita <code>google.com</code>. Mas a rede só sabe entregar pacotes para <b>IPs</b>. Quem faz a tradução é o <b>DNS</b> (Domain Name System), a "agenda de contatos" da internet.</p>
<p>Toda vez que você abre um site, antes de qualquer outra coisa o PC pergunta a um <b>servidor DNS</b>: "qual o IP de google.com?". Só depois de receber a resposta ele abre a conexão HTTPS com aquele IP.</p>
<p>Clique para ver o caminho de uma consulta:</p>
<div data-widget="dnsflow"></div>
<p>O servidor DNS que o PC usa vem, normalmente, do <b>DHCP</b> (junto com o IP e o gateway). No laboratório, os PCs usam o <code>8.8.8.8</code>, um DNS público.</p>`,
        check: { q: 'O que o DNS faz?', options: ['Dá IP aos PCs', 'Traduz nomes (google.com) em IPs', 'Bloqueia sites', 'Criptografa a conexão'], answer: 1, explain: 'Quem dá IP aos PCs é o DHCP; o DNS traduz nomes em IPs.' },
      },
      {
        title: 'Por que o DNS derruba "tudo"',
        html: `
<p>O DNS usa <b>UDP 53</b> (e TCP 53 em respostas grandes). Agora junte isso com o que você sabe de firewall:</p>
<ul>
<li>Se uma política libera HTTPS (443) para a internet, mas <b>não libera DNS</b>, o PC nem descobre o IP do site. Para o usuário, "a internet caiu", mesmo com o HTTPS liberado.</li>
<li>Se o servidor DNS configurado nos PCs está fora do ar, acontece o mesmo.</li>
<li>Um teste clássico de suporte: se o <code>ping 8.8.8.8</code> funciona e o site não abre, é DNS.</li>
</ul>
<h3>🛡️ DNS e segurança</h3>
<p>Como todo acesso começa com uma pergunta de DNS, ele é um ótimo ponto de controle: muitos firewalls têm <b>DNS Filter</b>, que responde "não existe" para domínios maliciosos. E golpistas também abusam dele, criando domínios parecidos com os verdadeiros (<code>premio-pix.click</code>, <code>bancoo.com.br</code>…).</p>
<p>No laboratório, o resultado do ${B('🗺️ Mapa')} sempre mostra a etapa de DNS antes de abrir um site. Quando ela falha, o motivo aparece logo no primeiro passo.</p>`,
        check: { q: 'O ping para 8.8.8.8 funciona, mas nenhum site abre pelo nome. O suspeito número 1 é…', options: ['O cabo', 'O DNS', 'O NAT', 'O switch'], answer: 1, explain: 'Se o IP responde, a rede funciona. O que falha é traduzir o nome: DNS.' },
      },
    ],
    quiz: [
      { q: 'Qual porta/protocolo o DNS usa?', options: ['TCP 443', 'UDP 53', 'TCP 22', 'UDP 123'], answer: 1, explain: 'DNS = porta 53, principalmente UDP.' },
      { q: 'De onde o PC normalmente aprende qual servidor DNS usar?', options: ['Do site', 'Do DHCP, junto com o IP e o gateway', 'Do switch', 'Do usuário'], answer: 1, explain: 'O DHCP entrega IP, máscara, gateway e DNS.' },
    ],
    mission: {
      goal: 'Ver o DNS acontecendo (e falhando) no rastreio de um pacote.',
      steps: [
        `${B('🗺️ Mapa da rede e testes')}: origem ${B('PC do João')}, destino ${B('google.com')}, ${B('TCP')} 443 → Enviar.`,
        'Leia o primeiro passo em vermelho: o PC tentou perguntar ao DNS e não conseguiu. Por quê?',
        'Responda: qual o IP do servidor DNS que os PCs da matriz usam?',
      ],
      tasks: [
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('dns') },
        { text: 'Tentar abrir google.com pelo PC do João', check: (w, ctx) => traced(ctx, (t) => t.from === 'pc-joao' && t.to === 'google.com'), simulate: (ctx) => ctx.traces.push({ from: 'pc-joao', to: 'google.com' }) },
        answer('dns:server', 'IP do servidor DNS dos PCs:', '0.0.0.0', (v) => v.trim() === '8.8.8.8', '8.8.8.8'),
      ],
      hints: ['O primeiro passo do resultado mostra o IP do PC, o gateway e o DNS que ele recebeu.', 'A consulta DNS falha porque ainda não existe política deixando a matriz sair para a internet. Isso será resolvido no capítulo de políticas.'],
      explore: true,
    },
  },
  // =====================================================================
  {
    id: 'roteamento', module: 'Fundamentos de rede', emoji: '🧭', title: 'Rotas: o GPS do firewall', minutes: 15,
    pages: [
      {
        title: 'A tabela de rotas',
        html: `
<p>Quando um pacote chega no firewall, a primeira pergunta é: <b>por onde eu mando isso?</b> A resposta está na <b>tabela de rotas</b>, uma lista de "para tal rede, saia por tal interface (e entregue para tal vizinho)".</p>
<p>Existem dois tipos principais de rota:</p>
<ul>
<li><b>Connected (conectada)</b>: criada sozinha quando você configura um IP numa interface. Se a port2 tem <code>192.168.10.1/24</code>, o firewall já sabe que <code>192.168.10.0/24</code> fica na port2.</li>
<li><b>Static (estática)</b>: criada por você em ${M('Network › Static Routes')}. Serve para redes que não estão ligadas diretamente: a internet, a rede da filial, uma rede atrás de outro roteador.</li>
</ul>
<p>Existem também as rotas <b>dinâmicas</b> (OSPF, BGP), em que os roteadores trocam rotas entre si. São usadas em redes grandes e ficam para um próximo passo da sua carreira.</p>
<p>Teste com a tabela atual do FW-MATRIZ: digite um IP de destino e veja qual rota seria usada.</p>
<div data-widget="route"></div>`,
        check: { q: 'De onde vem uma rota do tipo "Connected"?', options: ['Do provedor', 'Ela é criada sozinha quando uma interface ganha IP', 'Do DNS', 'Do DHCP'], answer: 1, explain: 'Configurou IP/máscara numa interface → o firewall já conhece aquela rede.' },
      },
      {
        title: 'A rota mais específica vence',
        html: `
<p>Às vezes mais de uma rota "serve" para o mesmo destino. A regra de desempate é sempre a mesma: <b>vence a mais específica</b>, ou seja, a de <b>maior número depois da barra</b> (longest prefix match).</p>
<p>Exemplo, com estas rotas:</p>
<table class="t">
<tr><th>Rota</th><th>Sai por</th></tr>
<tr><td>0.0.0.0/0</td><td>port1 (internet)</td></tr>
<tr><td>192.168.20.0/24</td><td>túnel VPN para a filial</td></tr>
<tr><td>192.168.20.10/32</td><td>outro caminho</td></tr>
</table>
<ul>
<li>Para <code>8.8.8.8</code>: só a /0 serve → internet.</li>
<li>Para <code>192.168.20.55</code>: a /0 e a /24 servem → vence a <b>/24</b> (túnel).</li>
<li>Para <code>192.168.20.10</code>: as três servem → vence a <b>/32</b>.</li>
</ul>
<p>Se duas rotas tiverem exatamente o mesmo destino, o desempate é a <b>Administrative Distance</b> (distância administrativa): <b>menor vence</b>. Isso é usado para ter um link de internet principal e um reserva.</p>`,
        check: { q: 'Existem rotas para 10.0.0.0/8 e 10.10.0.0/16. Para 10.10.5.5, qual vence?', options: ['10.0.0.0/8', '10.10.0.0/16', 'As duas', 'Nenhuma'], answer: 1, explain: 'As duas servem, mas /16 é mais específica que /8.' },
      },
      {
        title: 'A rota padrão',
        html: `
<p>Seria impossível cadastrar uma rota para cada rede da internet. Por isso existe a <b>rota padrão</b> (<i>default route</i>): destino <code>0.0.0.0/0</code>, que quer dizer "qualquer coisa que eu não conheço".</p>
<p>Na Café Brasil ela diz: "tudo que não for das redes internas, mande pela <b>port1</b> para o roteador do provedor, <code>203.0.113.1</code>". O provedor, por sua vez, tem as rotas da internet e leva o pacote adiante.</p>
<h3>Os campos de ${M('Network › Static Routes')} › Create New</h3>
<table class="t">
<tr><th>Campo</th><th>Rota padrão</th><th>O que é</th></tr>
<tr><td>Destination</td><td><code>0.0.0.0/0</code></td><td>para onde essa rota leva</td></tr>
<tr><td>Gateway Address</td><td><code>203.0.113.1</code></td><td>o próximo roteador (o "vizinho")</td></tr>
<tr><td>Interface</td><td>port1</td><td>por qual porta sair</td></tr>
<tr><td>Administrative Distance</td><td>10</td><td>desempate entre rotas iguais</td></tr>
</table>
<h3>❌ Sintomas de problema de rota</h3>
<ul>
<li><b>Sem rota padrão</b>: nada sai para a internet, nem o próprio firewall consegue pingar o 8.8.8.8. A VPN também não sobe (ela precisa alcançar o IP público do outro lado).</li>
<li><b>Gateway errado</b>: o pacote sai pela porta certa, mas o vizinho não existe.</li>
<li><b>Rota de volta faltando</b>: a ida funciona, mas o outro lado não sabe responder. Você vai ver isso na VPN.</li>
</ul>`,
      },
    ],
    quiz: [
      { q: 'O que significa a rota 0.0.0.0/0?', options: ['Nenhum destino', 'Qualquer destino que não tenha rota mais específica', 'Só a rede local', 'O próprio firewall'], answer: 1, explain: 'É a rota padrão: o "resto do mundo".' },
      { q: 'Duas rotas para 0.0.0.0/0, uma com distance 10 e outra com 20. Qual é usada?', options: ['A de 10', 'A de 20', 'As duas, alternando', 'Nenhuma'], answer: 0, explain: 'Com destino igual, menor Administrative Distance vence. A de 20 fica de reserva.' },
    ],
    mission: {
      goal: '🚨 Chamado: "a internet da matriz caiu!". Alguém apagou a rota padrão do FW-MATRIZ. Recrie a rota.',
      steps: [
        `${M('Dashboard › Network')}: no quadro Routing, repare que não existe mais a 0.0.0.0/0.`,
        `${M('Network › Static Routes')} → ${B('+ Create New')}.`,
        `Destination <code>0.0.0.0/0</code> · Gateway Address <code>203.0.113.1</code> · Interface <b>port1</b> · Administrative Distance <code>10</code> · Comments <i>rota padrão para o provedor</i> → ${B('OK')}.`,
        `Confira no CLI Console: <code>execute ping 8.8.8.8</code> deve responder.`,
      ],
      cli: '<code>config router static</code> → <code>edit 1</code> → <code>set gateway 203.0.113.1</code> → <code>set device "port1"</code>',
      tasks: [
        { text: 'Existe rota padrão (0.0.0.0/0) pela port1 via 203.0.113.1', check: (w) => { const r = w.lookup('FW-MATRIZ', '8.8.8.8'); return !!r && r.device === 'port1' && r.gateway === '203.0.113.1'; } },
        { text: 'O firewall alcança a internet (execute ping 8.8.8.8)', check: (w, ctx) => ran(ctx, /^execute ping 8\.8\.8\.8/) && !!w.lookup('FW-MATRIZ', '8.8.8.8') },
        { text: 'Acertar o quiz', check: (w, ctx) => ctx.quizDone.has('roteamento') },
      ],
      hints: ['O Gateway Address é o IP do roteador do provedor, que fica na mesma rede da port1 (203.0.113.0/24).', 'Deixe o Gateway vazio só em rotas de túnel VPN. Para a internet ele é obrigatório.'],
    },
  },
];
