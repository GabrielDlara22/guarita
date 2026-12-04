// Módulo 5 — VPN · Módulo 6 — Administração e segurança · Módulo 7 — Projeto final
import { analyze } from '../core/analyzer.js';
import { rows } from '../core/config.js';
import { M, B, ok, ipOf, iface, ran, answer } from './kit.js';

const policies = (w, fw) => rows(w.cfg(fw), 'firewall policy');

export const MODULE5 = [
  // =====================================================================
  {
    id: 'vpn', module: 'VPN', emoji: '🔐', title: 'VPN IPsec: ligando matriz e filial', minutes: 30,
    pages: [
      {
        title: 'O problema: duas redes privadas longe uma da outra',
        html: `
<p>O Servidor ERP fica na <b>filial do Rio</b> (<code>192.168.20.10</code>). O pessoal da matriz, em São Paulo, precisa acessá-lo. Mas:</p>
<ul>
<li><code>192.168.20.10</code> é um IP <b>privado</b>: ele não anda pela internet.</li>
<li>Mesmo que andasse, mandar os dados do ERP (financeiro, clientes) abertos pela internet seria uma péssima ideia.</li>
</ul>
<p>Antigamente as empresas contratavam um link dedicado entre as unidades (caro). Hoje a solução padrão é a <b>VPN site a site</b>: um <b>túnel criptografado</b> entre os dois firewalls, passando pela internet comum.</p>
<p>Faça o teste agora no ${B('🗺️ Mapa')}: "João → ERP (filial)". O pacote sai para a internet e é descartado, porque IP privado não é roteado lá.</p>`,
      },
      {
        title: 'Como funciona o túnel',
        html: `
<p>O firewall da matriz pega o pacote original (192.168.10.100 → 192.168.20.10), <b>criptografa</b> e o coloca <b>dentro</b> de outro pacote, com os IPs públicos (203.0.113.10 → 198.51.100.20). Esse "envelope" atravessa a internet normalmente. Na filial, o firewall abre o envelope, descriptografa e entrega o pacote original.</p>
<pre class="cli-sample">Pacote original:   [IP 192.168.10.100 → 192.168.20.10][TCP 8069][dados do ERP]
No túnel (ESP):    [IP 203.0.113.10 → 198.51.100.20][ESP: ▓▓▓▓▓▓▓▓ criptografado ▓▓▓▓▓▓▓▓]</pre>
<p>Quem estiver no meio do caminho (o provedor, alguém no Wi-Fi do aeroporto) só vê dois IPs públicos trocando bytes embaralhados.</p>
<p>O padrão mais usado para isso é o <b>IPsec</b>, e ele garante três coisas:</p>
<ul>
<li><b>Confidencialidade</b>: ninguém lê (criptografia, ex.: AES).</li>
<li><b>Integridade</b>: ninguém altera sem ser percebido (hash, ex.: SHA-256).</li>
<li><b>Autenticidade</b>: você está falando com o firewall certo, não com um impostor (senha combinada ou certificado).</li>
</ul>`,
        check: { q: 'No túnel, qual IP de destino aparece no pacote "de fora" (o envelope)?', options: ['192.168.20.10 (o servidor)', '198.51.100.20 (o IP público da filial)', '8.8.8.8', '192.168.10.1'], answer: 1, explain: 'O envelope viaja entre os IPs públicos dos dois firewalls.' },
      },
      {
        title: 'As duas fases do IPsec',
        html: `
<p>Antes de mandar dados, os dois firewalls precisam combinar tudo. Isso acontece em duas fases:</p>
<table class="t">
<tr><th></th><th>Phase 1 (IKE)</th><th>Phase 2 (IPsec)</th></tr>
<tr><td>Analogia</td><td>Os dois porteiros se encontram, conferem a identidade e combinam um código secreto</td><td>Combinam QUAIS redes podem passar pelo túnel</td></tr>
<tr><td>Precisa bater nos dois lados</td><td>IP público um do outro, <b>IKE Version</b>, <b>Pre-shared Key</b> (senha), <b>Proposal</b> (criptografia/hash) e <b>DH Group</b></td><td><b>Phase 2 Selectors</b>: Local e Remote Address <b>espelhados</b> e uma proposal em comum</td></tr>
<tr><td>Se falhar</td><td>Túnel inteiro DOWN</td><td>Só aquele par de redes não passa</td></tr>
</table>
<h3>Os parâmetros, um por um</h3>
<ul>
<li><b>IKE Version 1 ou 2</b>: use 2, mais moderno e estável.</li>
<li><b>Pre-shared Key (PSK)</b>: a senha combinada. Tem que ser <b>idêntica</b> (maiúsculas, símbolos, tudo).</li>
<li><b>Proposal</b>: pares de criptografia + autenticação, como <code>AES256 / SHA256</code>. Basta <b>um par em comum</b> nos dois lados.</li>
<li><b>Diffie-Hellman Group</b>: o método matemático para combinar a chave secreta pela internet sem nunca mandá-la. Grupos 14 ou maiores.</li>
<li><b>Phase 2 Selectors</b>: na matriz, Local = 192.168.10.0/24 e Remote = 192.168.20.0/24; na filial, o <b>espelho</b>: Local = 192.168.20.0/24 e Remote = 192.168.10.0/24.</li>
</ul>`,
        check: { q: 'A Phase 1 subiu, mas a Phase 2 não. O mais provável é:', options: ['Pre-shared Key errada', 'Os selectors (Local/Remote) não estão espelhados', 'Sem internet', 'Cabo solto'], answer: 1, explain: 'Senha errada derruba a fase 1. Na fase 2 o clássico é Local/Remote não espelhados.' },
      },
      {
        title: 'Além do túnel: rota e políticas',
        html: `
<p>Um túnel UP ainda não faz nada sozinho. Para o tráfego usar o túnel são precisos mais dois itens, <b>nos dois firewalls</b>:</p>
<ol>
<li><b>Rota</b>: "para 192.168.20.0/24, saia pela interface do túnel". Sem ela, o firewall manda o pacote para a internet pela rota padrão (o resultado do Mapa avisa).</li>
<li><b>Políticas</b> nos dois sentidos: LAN → túnel e túnel → LAN, com <b>NAT desligado</b> (o outro lado precisa ver o IP real para as regras dele funcionarem).</li>
</ol>
<h3>🧙 O IPsec Wizard faz tudo isso</h3>
<p>Em ${M('VPN › IPsec Wizard')} (modelo <i>Site to Site</i>), você responde 3 telas e ele cria: Phase 1, Phase 2, os objetos das redes, a rota e as duas políticas. É o que quase todo mundo usa no dia a dia. Depois, em ${M('VPN › IPsec Tunnels')}, dá para editar o túnel e ajustar detalhes como a criptografia.</p>
<h3>🔑 O combinado com o técnico do Rio</h3>
<table class="t">
<tr><td>IKE Version</td><td>2</td></tr>
<tr><td>Pre-shared Key</td><td><code>CafeBrasil@2026</code></td></tr>
<tr><td>Phase 1 Proposal</td><td><code>AES256 / SHA256</code>, DH group <code>14</code></td></tr>
<tr><td>Matriz</td><td>IP público 203.0.113.10, rede 192.168.10.0/24</td></tr>
<tr><td>Filial</td><td>IP público 198.51.100.20, rede 192.168.20.0/24</td></tr>
</table>
<p>⚠️ O técnico do Rio já configurou o lado dele (túnel <code>vpn-matriz</code>), mas <b>alguma coisa não bate</b>. Em ${M('VPN › IPsec Tunnels')}, o túnel aparece <b>▼ Down</b> com o motivo. Para ver o lado de lá, troque o <b>Logado em</b> para <code>FW-FILIAL</code>.</p>`,
      },
    ],
    quiz: [
      { q: 'O IPsec Wizard (Site to Site) cria, além do túnel…', options: ['Só o túnel', 'Objetos das redes, a rota e as políticas de ida e volta', 'Um usuário VPN', 'Um perfil de Web Filter'], answer: 1, explain: 'É por isso que ele é tão usado: entrega a VPN funcionando de ponta a ponta (se o outro lado bater).' },
      { q: 'Na política que manda tráfego para o túnel, o NAT deve ficar…', options: ['Ligado', 'Desligado: o outro lado precisa ver o IP real', 'Tanto faz', 'Ligado só na volta'], answer: 1, explain: 'As regras da filial esperam 192.168.10.0/24; com NAT a origem mudaria e nada casaria.' },
      { q: 'Para a Proposal da Phase 1 funcionar, é preciso…', options: ['Que todas as opções sejam iguais', 'Pelo menos um par em comum nos dois lados', 'Que sejam diferentes', 'Que esteja vazia'], answer: 1, explain: 'Os lados oferecem listas; basta um par em comum.' },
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
        'Em VPN › IPsec Tunnels, a coluna Status mostra o motivo da queda. Dentro do Edit do túnel aparece a dica.',
        'Os erros do técnico do Rio estão na Phase 1 do vpn-matriz: a criptografia (Phase 1 Proposal) e a Pre-shared Key (compare letra por letra com a combinada).',
        'Pelo CLI Console, "diagnose debug application ike -1" e depois "diagnose debug enable" mostram a negociação passo a passo, como no equipamento.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'troubleshoot', module: 'VPN', emoji: '🔎', title: 'Troubleshooting: o chamado do Financeiro', minutes: 25,
    pages: [
      {
        title: 'Método: de baixo para cima',
        html: `
<p>📞 Chamado: <i>"Sou a Ana, do Financeiro. O pessoal do Comercial já usa o ERP da filial, mas no meu PC não abre!"</i></p>
<p>Troubleshooting não é "sair mexendo". É seguir o caminho do pacote, camada por camada, até achar onde ele para. Um roteiro que funciona sempre:</p>
<ol>
<li><b>O equipamento tem rede?</b> IP, máscara, gateway, DNS. → ${M('Dashboard › Network')} (DHCP).</li>
<li><b>Existe rota</b> para o destino? → ${M('Dashboard › Network')} (Routing).</li>
<li><b>Qual política casa?</b> → ${B('🔍 Policy Lookup')} em Firewall Policy.</li>
<li><b>O que aconteceu de verdade?</b> → ${M('Log & Report › Forward Traffic')} e o <code>diagnose debug flow</code>.</li>
<li><b>E a volta?</b> O outro lado sabe responder? (rota e política de lá).</li>
</ol>
<p>Uma regra de ouro: <b>mude uma coisa por vez e teste</b>. Se você mexe em cinco coisas e funciona, não sabe qual resolveu (e talvez tenha aberto algo sem necessidade).</p>`,
      },
      {
        title: 'O diagnose debug flow',
        html: `
<p>O <code>diagnose debug flow</code> é a ferramenta número 1 de quem trabalha com esse tipo de firewall. Ele mostra, linha por linha, o que o firewall fez com um pacote:</p>
<pre class="cli-sample">msg="received a packet(proto=6, 10.10.30.100:51234->192.168.20.10:8069) from financeiro."
msg="find a route: flag=04000000 gw-192.168.20.10 via vpn-filial"
msg="Denied by forward policy check (policy 0)"</pre>
<p>Lendo: chegou um pacote TCP (proto=6) da Ana para o ERP pela interface financeiro; a rota manda pelo túnel; nenhuma política permitiu (policy 0 = Implicit Deny). Já sabemos o primeiro problema.</p>
<p>No equipamento real, o debug é ligado com uma sequência de comandos (<code>diagnose debug flow filter addr …</code>, <code>diagnose debug flow trace start 10</code>, <code>diagnose debug enable</code>) e você gera o tráfego de verdade. No laboratório existe um atalho com a mesma saída:</p>
<pre class="cli-sample">FW-MATRIZ # diagnose debug flow pc-ana srv-erp tcp 8069</pre>`,
        check: { q: 'No debug, "Denied by forward policy check (policy 0)" significa…', options: ['Sem rota', 'Nenhuma política permitiu (Implicit Deny)', 'O túnel caiu', 'O servidor desligou'], answer: 1, explain: 'Policy 0 é a Implicit Deny.' },
      },
      {
        title: 'Os três problemas deste chamado',
        html: `
<p>Seguindo o caminho completo (ida e volta), aparecem três problemas encadeados. Cada correção faz o pacote andar um pouco mais:</p>
<ol>
<li><b>Na matriz, não existe política</b> de <code>financeiro</code> → <code>vpn-filial</code>. (A do wizard é só da port2.)</li>
<li><b>O túnel não "conhece" a rede do Financeiro.</b> Os Phase 2 Selectors só combinam 192.168.10.0/24 ↔ 192.168.20.0/24. É preciso um selector novo, 10.10.30.0/24 ↔ 192.168.20.0/24, <b>nos dois firewalls</b> (espelhado).</li>
<li><b>Na filial, falta o caminho de volta</b>: uma <b>rota</b> para 10.10.30.0/24 pelo túnel e uma <b>política</b> vpn-matriz → port2 que aceite o Financeiro.</li>
</ol>
<h3>🎯 Menor privilégio de novo</h3>
<p>A Ana precisa do <b>ERP</b>, não de tudo. Crie um serviço próprio em ${M('Policy & Objects › Services')}: <code>ERP</code> = TCP 8069, e use-o nas duas políticas. Assim o Financeiro acessa o sistema, mas não o SSH do servidor.</p>
<p>💡 Use o ${B('🗺️ Mapa')} a cada passo: "Ana → ERP (filial)". O passo em vermelho diz exatamente o que falta ("Phase 2 DOWN", "Sem rota de volta"…).</p>`,
      },
    ],
    quiz: [
      { q: 'Qual ferramenta mostra, passo a passo, qual rota e qual política o firewall usou para um pacote?', options: ['execute ping', 'diagnose debug flow', 'System › Settings', 'Dashboard › Status'], answer: 1, explain: 'O debug flow é a ferramenta nº 1 de troubleshooting. No painel, Policy Lookup e Forward Traffic ajudam também.' },
      { q: 'A ida funciona, mas a resposta não volta. O que conferir do outro lado?', options: ['O DNS', 'A rota de volta e a política', 'O antivírus', 'O Wi-Fi'], answer: 1, explain: 'O outro lado precisa saber responder (rota) e permitir (política).' },
    ],
    mission: {
      goal: 'Fazer a Ana acessar o ERP (TCP 8069), <b>só</b> o ERP. Você vai mexer nos dois firewalls.',
      steps: [
        `Investigue: ${B('🔍 Policy Lookup')} (Incoming <b>financeiro</b>, Source 10.10.30.100, Destination 192.168.20.10, porta 8069) e/ou <code>diagnose debug flow pc-ana srv-erp tcp 8069</code> no CLI Console.`,
        `FW-MATRIZ: ${M('Policy & Objects › Services')} → crie <code>ERP</code> (TCP 8069).`,
        `FW-MATRIZ: ${M('VPN › IPsec Tunnels')} → edite <b>vpn-filial</b> → Phase 2 Selectors → ${B('+ Create New')}: Local <code>10.10.30.0/24</code>, Remote <code>192.168.20.0/24</code>.`,
        `FW-MATRIZ: ${M('Firewall Policy')} → nova: Incoming <b>financeiro</b> · Outgoing <b>vpn-filial</b> · Source <b>rede-financeiro</b> · Destination <b>vpn-filial_remote</b> (ou <b>lan-filial</b>) · Service <b>ERP</b> · ACCEPT · NAT desligado.`,
        `FW-FILIAL: crie o objeto <code>rede-financeiro</code> (10.10.30.0/24) e o serviço <code>ERP</code>; no túnel <b>vpn-matriz</b> adicione o selector espelhado (Local <code>192.168.20.0/24</code>, Remote <code>10.10.30.0/24</code>).`,
        `FW-FILIAL: ${M('Network › Static Routes')} → ${B('+ Create New')}: Destination <code>10.10.30.0/24</code>, Gateway vazio, Interface <b>vpn-matriz</b>. E uma política: Incoming <b>vpn-matriz</b> · Outgoing <b>port2</b> · Source <b>rede-financeiro</b> · Destination <b>lan-filial</b> · Service <b>ERP</b> · ACCEPT · NAT desligado.`,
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
        'Se o Mapa disser "Phase 2 DOWN", confira o selector espelhado no OUTRO firewall (digitação inclusive). Se disser "Sem rota de volta", falta a rota na FW-FILIAL.',
        'Os passos 1 a 4 são no FW-MATRIZ; os passos 5 e 6, no FW-FILIAL (troque o "Logado em").',
      ],
    },
  },
];

export const MODULE6 = [
  // =====================================================================
  {
    id: 'admin', module: 'Administração e segurança', emoji: '👤', title: 'Contas, trusted hosts, backup e logs', minutes: 20,
    pages: [
      {
        title: 'Quem pode mexer no firewall',
        html: `
<p>O firewall protege a empresa inteira. Quem tem acesso ao painel dele tem a "chave do prédio". Por isso a administração precisa de cuidados próprios:</p>
<ul>
<li><b>Uma conta por pessoa</b>, nunca a conta <code>admin</code> compartilhada entre todos. Assim o log mostra <i>quem</i> mudou o quê.</li>
<li><b>Perfis de acesso</b> (<i>Administrator Profile</i>): <code>super_admin</code> pode tudo; <code>read_only</code> só consulta (ótimo para estagiários, auditores e o pessoal do suporte de primeiro nível).</li>
<li><b>Senha forte</b> em todas as contas, e nunca deixar a conta padrão sem senha.</li>
</ul>
<p>As contas ficam em ${M('System › Administrators')}. O formulário pede: Username, Password, Administrator profile e, opcionalmente, <b>Restrict login to trusted hosts</b>.</p>
<p>⚠️ No laboratório, a conta <code>admin</code> dos dois firewalls está <b>sem senha</b>, como em muitos equipamentos recém-instalados. O Security Rating aponta isso como Critical.</p>`,
        check: { q: 'Qual perfil dar para o estagiário que só precisa consultar a configuração?', options: ['super_admin', 'read_only', 'prof_admin', 'Nenhum, usa a conta admin'], answer: 1, explain: 'read_only permite ver tudo sem alterar nada.' },
      },
      {
        title: 'Trusted hosts: de onde se pode entrar',
        html: `
<p>Mesmo com senha forte, por que deixar o mundo inteiro tentar? Os <b>Trusted Hosts</b> definem de quais IPs cada administrador pode fazer login. Se <b>todos</b> os administradores têm trusted hosts, o firewall nem mostra a tela de login para quem está fora da lista.</p>
<p>Exemplo da Café Brasil: só o notebook do Diretor (que é também quem cuida da TI), com o IP fixo <code>192.168.10.50</code> (aquele da reserva de DHCP!), pode administrar o firewall.</p>
<p>São três camadas de proteção para o painel:</p>
<table class="t">
<tr><th>Camada</th><th>Onde</th></tr>
<tr><td>A interface aceita HTTPS/SSH?</td><td>${M('Network › Interfaces')} › Administrative Access</td></tr>
<tr><td>O IP de origem é confiável?</td><td>${M('System › Administrators')} › Trusted Hosts</td></tr>
<tr><td>Usuário e senha corretos?</td><td>a tela de login</td></tr>
</table>
<p>⚠️ <b>Cuidado para não se trancar do lado de fora</b>: antes de salvar trusted hosts, confira se o IP de onde você está acessando está na lista. No equipamento real, se isso acontecer, só resta o cabo de console.</p>`,
        check: { q: 'Trusted hosts servem para…', options: ['Liberar sites', 'Limitar de quais IPs um administrador pode fazer login', 'Criar VPN', 'Dar IP aos PCs'], answer: 1, explain: 'São uma lista de IPs/redes de onde aquele admin pode entrar.' },
      },
      {
        title: 'Backup: antes de qualquer mudança',
        html: `
<p>Toda a configuração do firewall cabe num arquivo de texto (o mesmo formato que o <code>show</code> do CLI imprime). Fazer <b>backup</b> é baixar esse arquivo. <b>Restore</b> é carregar um arquivo e substituir a configuração inteira.</p>
<p>No painel: clique em ${B('👤 admin ▾')} no canto superior direito → <b>Configuration › Backup / Restore</b>. No CLI do equipamento real: <code>execute backup config tftp …</code> (ou ftp/usb).</p>
<h3>Quando fazer backup</h3>
<ul>
<li><b>Antes</b> de qualquer mudança grande (nova VPN, reorganizar políticas, atualizar firmware).</li>
<li>De forma <b>automática e periódica</b> (as empresas usam ferramentas de gerência que guardam o histórico).</li>
<li>Guardar <b>fora</b> do firewall. Backup que só existe dentro do equipamento que pifou não serve para nada.</li>
</ul>
<p>As senhas (PSK de VPN, senhas de admin) vão <b>cifradas</b> no arquivo. Mesmo assim, trate o backup como documento sigiloso: ele descreve toda a sua rede.</p>`,
      },
      {
        title: 'Logs: investigando o que aconteceu',
        html: `
<p>Sem log, ninguém responde "o que aconteceu?". Os principais registros:</p>
<ul>
<li><b>Forward Traffic</b> (${M('Log & Report › Forward Traffic')}): o tráfego que atravessou o firewall, permitido ou bloqueado, com origem, destino, política e motivo. Só aparece se a política tiver <i>Log Allowed Traffic</i> ligado (os bloqueios aparecem sempre).</li>
<li><b>Events</b>: o que aconteceu no próprio firewall (logins, VPN subindo e caindo, mudanças de configuração).</li>
</ul>
<h3>Como investigar</h3>
<ol>
<li>Filtre pelo que você sabe (um site, um horário, um IP).</li>
<li>Clique na linha para ver os detalhes (<i>Log Details</i>): política usada, interfaces, motivo do bloqueio.</li>
<li>O log mostra <b>IP</b>, não o nome da pessoa. Para chegar no equipamento, cruze com o quadro DHCP de ${M('Dashboard › Network')} (IP → MAC → hostname).</li>
</ol>
<p>💡 Em empresas, os logs são enviados para um servidor central (o firewall guarda pouco espaço) e mantidos por meses. Em várias situações a lei exige guardar registros de acesso.</p>`,
        check: { q: 'O log mostra que 192.168.10.101 tentou acessar um site proibido. Como descobrir de quem é o PC?', options: ['Perguntando no grupo', 'Cruzando o IP com a lista de DHCP (IP → MAC → hostname)', 'Pelo DNS', 'Não tem como'], answer: 1, explain: 'O quadro DHCP liga cada IP a um MAC e um nome de equipamento.' },
      },
    ],
    quiz: [
      { q: 'Por que cada pessoa deve ter sua própria conta de administrador?', options: ['Porque é mais bonito', 'Para o log mostrar quem fez cada mudança, e poder tirar o acesso de uma pessoa só', 'Porque a conta admin é lenta', 'Por causa do DHCP'], answer: 1, explain: 'Contas individuais = rastreabilidade e controle.' },
      { q: 'Quando fazer backup da configuração?', options: ['Só quando der problema', 'Antes de mudanças e periodicamente, guardando fora do firewall', 'Nunca, o firewall não perde nada', 'Só uma vez na instalação'], answer: 1, explain: 'Backup antes de mudar e com histórico, guardado em outro lugar.' },
    ],
    mission: {
      goal: 'Proteger o acesso administrativo do FW-MATRIZ, fazer o backup e investigar um acesso suspeito nos logs.',
      steps: [
        `${M('System › Administrators')}: edite o <b>admin</b> → defina uma senha (8+ caracteres) → ligue <b>Restrict login to trusted hosts</b> → Trusted Host 1 <code>192.168.10.50/32</code> → ${B('OK')}.`,
        `${B('+ Create New')}: Username <code>suporte</code> · senha · Administrator profile <b>read_only</b> · Trusted Host 1 <code>192.168.10.50/32</code>.`,
        `Teste no Mapa: Diretor → <code>192.168.10.1</code> TCP 443 (abre o painel) e João → <code>192.168.10.1</code> TCP 443 (não abre).`,
        `${B('👤 admin ▾')} → <b>Configuration › Backup / Restore</b> → ${B('Backup')}.`,
        `${M('Log & Report › Forward Traffic')}: alguém tentou entrar num site de apostas. Descubra o IP e, no quadro DHCP de ${M('Dashboard › Network')}, de qual equipamento ele é.`,
      ],
      cli: '<code>config system admin</code> → <code>edit "admin"</code> → <code>set password …</code> / <code>set trusthost1 …</code>; <code>execute backup config tftp</code>',
      tasks: [
        { text: 'Conta admin com senha (8+ caracteres)', check: (w) => (rows(w.cfg('FW-MATRIZ'), 'system admin').find((a) => a.key === 'admin')?.password ?? '').length >= 8 },
        { text: 'Conta "suporte" com perfil read_only e senha', check: (w) => { const a = rows(w.cfg('FW-MATRIZ'), 'system admin').find((x) => x.key === 'suporte'); return !!a && a.accprofile === 'read_only' && !!a.password; } },
        { text: 'Trusted hosts: o Diretor abre o painel e o João NÃO', check: (w) => ok(w, 'note-diretor', '192.168.10.1', 'tcp', 443) && !ok(w, 'pc-joao', '192.168.10.1', 'tcp', 443) },
        { text: 'Fazer o backup da configuração', check: (w, ctx) => ran(ctx, /^(gui:backup|execute backup)/) },
        answer('admin:apostas', 'Qual equipamento tentou acessar o site de apostas?', 'nome do PC ou IP', (v) => /maria|192\.168\.10\.101/i.test(v), 'pc-maria'),
      ],
      hints: [
        'Os trusted hosts só passam a valer quando TODOS os administradores têm a restrição. Configure nas duas contas.',
        'No Forward Traffic, procure a linha com apostavip.bet. A coluna Source mostra o IP; no quadro DHCP, o mesmo IP aparece com o hostname.',
        'O backup fica no menu do usuário (👤 admin ▾), no canto superior direito do painel, como no equipamento real.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'auditoria', module: 'Administração e segurança', emoji: '🧑‍⚖️', title: 'Security Rating e boas práticas', minutes: 15,
    pages: [
      {
        title: 'Auditoria: olhando com olhos de atacante',
        html: `
<p>Configuração de firewall "apodrece" com o tempo: uma regra de teste que ficou, uma exceção que ninguém lembra por quê, um acesso aberto "só por hoje". Por isso empresas fazem <b>auditorias</b> periódicas.</p>
<p>O ${M('Security Fabric › Security Rating')} faz uma auditoria automática e dá uma nota, com os problemas por severidade:</p>
<table class="t">
<tr><th>Severidade</th><th>Exemplos</th></tr>
<tr><td><span class="sev c">Critical</span></td><td>política any → any → ALL; painel de administração aberto para a internet; admin sem senha; política de saída sem NAT</td></tr>
<tr><td><span class="sev m">Medium</span></td><td>saída para a internet sem perfil de segurança; VPN com criptografia fraca; Virtual IP sem port forwarding</td></tr>
<tr><td><span class="sev l">Low</span></td><td>objetos sem uso; políticas desativadas esquecidas; log desligado</td></tr>
</table>`,
      },
      {
        title: 'Regra sombreada e "libera geral"',
        html: `
<p>Dois problemas que só aparecem olhando a lista inteira:</p>
<h3>🌑 Política sombreada (shadowed)</h3>
<p>Uma política que <b>nunca vai ser usada</b>, porque outra acima dela já cobre todo o tráfego que ela cobriria. Exemplo: "lan-matriz → all, ALL, DENY" na posição 1 e "lan-matriz → all, HTTPS, ACCEPT" na posição 2. A segunda está morta. Ela engana quem lê a configuração, que acha que o HTTPS está liberado.</p>
<h3>🚪 "Libera geral"</h3>
<p>Uma política com <b>any</b> nas interfaces, <b>all</b> na origem e no destino e <b>ALL</b> no serviço é uma porta escancarada: deixa a internet entrar na rede interna, passa por cima de todas as outras regras que estiverem abaixo e, sem perfil de segurança, ignora o filtro web.</p>
<p>Ela costuma nascer assim: <i>"não está funcionando, deixa eu liberar tudo só para testar"</i>… e fica esquecida.</p>`,
        check: { q: 'O que é uma política "sombreada"?', options: ['Uma política desativada', 'Uma política que nunca casa porque outra acima já cobre o mesmo tráfego', 'Uma política com NAT', 'Uma política da DMZ'], answer: 1, explain: 'Ela existe, mas está "escondida" atrás de outra.' },
      },
      {
        title: 'O checklist do firewall bem configurado',
        html: `
<ul>
<li>✅ <b>Nada de any → any → ALL.</b> Cada política diz quem, para onde e o quê.</li>
<li>✅ <b>Administração nunca exposta na WAN</b>: a port1 não deve ter HTTPS/SSH/HTTP em Administrative Access.</li>
<li>✅ <b>Admins com senha forte, conta por pessoa e trusted hosts.</b></li>
<li>✅ <b>Específico em cima, genérico embaixo</b>, sem políticas sombreadas.</li>
<li>✅ <b>Security Profiles</b> em toda política que sai para a internet.</li>
<li>✅ <b>Log ligado</b> nas políticas importantes.</li>
<li>✅ <b>VPN forte</b>: IKEv2, AES256/SHA256, DH 14+, senha longa.</li>
<li>✅ <b>Servidores publicados numa DMZ</b>, só com as portas necessárias.</li>
<li>✅ <b>Objetos com nomes claros</b>; nada esquecido sem uso.</li>
<li>✅ <b>Backup</b> antes de cada mudança e periódico.</li>
</ul>
<p>Segunda-feira. Um estagiário "estava testando umas coisas" no FW-MATRIZ no fim de semana: criou a política 99 (any → any → ALL) e colocou no topo da lista, e liberou o painel na internet. Hora de usar o checklist.</p>`,
      },
    ],
    quiz: [
      { q: 'Por que não liberar HTTPS/SSH em Administrative Access da interface WAN?', options: ['Fica lento', 'Qualquer um na internet pode tentar invadir o painel', 'Gasta licença', 'Não faz diferença'], answer: 1, explain: 'Painel exposto = alvo de força bruta e de falhas de segurança do próprio firewall.' },
    ],
    mission: {
      goal: 'Deixar o Security Rating do FW-MATRIZ <b>sem nenhum item Critical</b>.',
      steps: [
        `${M('Security Fabric › Security Rating')}: leia os itens Critical.`,
        `${M('Policy & Objects › Firewall Policy')}: selecione a <b>teste-estagiario</b> (ID 99) com um clique → ${B('🗑 Delete')}.`,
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
      hints: ['Na lista de políticas, clique na linha da 99 para selecioná-la e use o botão Delete da barra.', 'HTTP, HTTPS e SSH na port1 contam como Critical. Desmarque os três.', 'Se ainda aparecer "Administrador sem senha", volte ao capítulo anterior: as duas contas precisam de senha.'],
    },
  },
];

export const MODULE7 = [
  // =====================================================================
  {
    id: 'final', module: 'Projeto final', emoji: '🏆', title: 'Projeto final: o Wi-Fi de visitantes da filial', minutes: 40,
    pages: [
      {
        title: 'O desafio',
        html: `
<p>Parabéns por chegar até aqui! Agora é com você: <b>sem passo a passo</b>. É assim que vai ser no trabalho: alguém descreve a necessidade, e você decide como implementar.</p>
<div class="lab-map">
<b>📩 E-mail da gerente da filial do Rio</b><br><br>
"Vamos abrir uma sala de espera para clientes, com Wi-Fi. O pessoal do switch já preparou o ponto de acesso na <b>VLAN 40</b>, ligada na <b>port2</b> do FW-FILIAL. Preciso que:<br><br>
1. Os visitantes recebam IP automaticamente, na rede <b>10.20.40.0/24</b> (o firewall é o <b>.1</b>).<br>
2. Eles possam <b>navegar na internet</b> (sites e mais nada).<br>
3. Eles <b>não vejam nada da empresa</b>: nem o ERP, nem a matriz.<br>
4. Nada de <b>sites adultos, apostas, golpes ou vírus</b> no nosso Wi-Fi.<br>
5. Aproveitando: o pessoal daqui está vendo muito <b>streaming</b>. Bloqueie para a LAN da filial.<br>
6. A auditoria disse que o nosso firewall tem problemas <b>críticos</b>. Resolva também."
</div>
<p>Você trabalha no <b>FW-FILIAL</b> (troque o <b>Logado em</b>). Use tudo que aprendeu: VLAN, DHCP, objetos, políticas, NAT, Web Filter, administração e Security Rating.</p>`,
      },
      {
        title: 'Como funciona a nota',
        html: `
<ul>
<li>Cada requisito vale pontos (total <b>100</b>). A pontuação aparece na missão e é recalculada a cada mudança.</li>
<li>Cada <b>dica</b> que você abrir custa <b>5 pontos</b>.</li>
<li>A resposta (CLI) só aparece depois que você concluir, ou se você <b>desistir</b> (aí a nota zera).</li>
<li>Teste no ${B('🗺️ Mapa')} com o <b>Celular do visitante</b>: há atalhos "Visitante → google.com" e "Visitante → ERP".</li>
</ul>
<h3>Lembretes rápidos</h3>
<table class="t">
<tr><th>Requisito</th><th>Onde</th></tr>
<tr><td>VLAN + DHCP</td><td>${M('Network › Interfaces')}</td></tr>
<tr><td>Objetos</td><td>${M('Policy & Objects › Addresses')}</td></tr>
<tr><td>Políticas</td><td>${M('Policy & Objects › Firewall Policy')}</td></tr>
<tr><td>Filtro de sites</td><td>${M('Security Profiles › Web Filter')}</td></tr>
<tr><td>Senha e trusted hosts</td><td>${M('System › Administrators')}</td></tr>
<tr><td>Auditoria</td><td>${M('Security Fabric › Security Rating')}</td></tr>
</table>
<p>💡 Pense no que <b>não</b> criar: se você não criar nenhuma política da VLAN de visitantes para a LAN ou para a VPN, a Implicit Deny já cuida do requisito 3.</p>`,
      },
    ],
    quiz: [],
    mission: {
      scored: true,
      goal: 'Implementar o Wi-Fi de visitantes da filial e corrigir os problemas críticos do FW-FILIAL. <b>Sem passo a passo.</b>',
      steps: [],
      cli: 'tudo vale: painel ou CLI Console',
      tasks: (() => {
        const vis = (w) => { const n = w.hostNet(w.host('visitante')); return /^10\.20\.40\./.test(n.ip ?? '') && n.via === 'dhcp'; };
        const nav = (w) => vis(w) && ok(w, 'visitante', 'google.com');
        return [
          { text: 'VLAN 40 com DHCP: o visitante recebe um IP 10.20.40.x', points: 20, check: (w) => vis(w) },
          { text: 'O visitante navega (google.com)', points: 15, check: (w) => nav(w) },
          { text: 'O visitante NÃO acessa o ERP da filial', points: 15, check: (w) => nav(w) && !ok(w, 'visitante', 'srv-erp', 'tcp', 8069) },
          { text: 'O visitante NÃO alcança a matriz (PC do João)', points: 10, check: (w) => nav(w) && !ok(w, 'visitante', 'pc-joao', 'icmp') },
          { text: 'Só navegação: o visitante NÃO faz SSH (TCP 22) para a internet', points: 10, check: (w) => nav(w) && !ok(w, 'visitante', 'github.com', 'tcp', 22) },
          { text: 'O visitante NÃO abre apostavip.bet nem premio-pix.click', points: 15, check: (w) => nav(w) && !ok(w, 'visitante', 'apostavip.bet') && !ok(w, 'visitante', 'premio-pix.click') },
          { text: 'A Carla (LAN da filial) NÃO abre youtube.com, mas abre o Google', points: 10, check: (w) => !ok(w, 'pc-carla', 'youtube.com') && ok(w, 'pc-carla', 'google.com') },
          { text: 'Security Rating do FW-FILIAL sem itens Critical', points: 5, check: (w) => !analyze(w, 'FW-FILIAL').some((f) => f.level === 'erro') },
        ];
      })(),
      hints: [
        'Comece pela VLAN: Network › Interfaces › Create New (Type VLAN, port2, VLAN ID 40, IP 10.20.40.1/24) e ligue o DHCP Server nela.',
        'Os visitantes precisam de UMA política: Incoming visitantes → Outgoing port1, Service HTTP/HTTPS/DNS, NAT ligado e um Web Filter próprio.',
        'O streaming da Carla se resolve com um perfil de Web Filter ligado na política "filial-internet" que já existe.',
        'O item Critical do FW-FILIAL é a conta admin sem senha.',
      ],
    },
  },
];

export { ipOf };
