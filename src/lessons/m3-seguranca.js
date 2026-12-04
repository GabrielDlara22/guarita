// Módulo 3 — Segurança de conteúdo (Web Filter, exceções, Application Control)
// Módulo 4 — Publicando serviços (DMZ e Virtual IP)
import { M, B, ok } from './kit.js';

export const MODULE3 = [
  // =====================================================================
  {
    id: 'webfilter', module: 'Segurança de conteúdo', emoji: '🛡️', title: 'Web Filter: bloqueando por categoria', minutes: 15,
    pages: [
      {
        title: 'Por que a política sozinha não basta',
        html: `
<p>A política <code>lan-internet</code> libera HTTPS. Mas HTTPS é a porta 443 de <b>qualquer</b> site: o banco, o Google, o site de apostas, o golpe do Pix e o site que distribui vírus usam a mesma porta.</p>
<p>A política enxerga as camadas de rede e transporte (IPs e portas). Para saber <b>qual site</b> está sendo acessado, o firewall precisa olhar a camada de aplicação. É o trabalho dos <b>Security Profiles</b> (perfis de segurança), também chamados de UTM.</p>
<h3>Como o filtro sabe qual é o site?</h3>
<p>Mesmo com HTTPS (criptografado), o navegador informa o nome do site no início da conexão (o <b>SNI</b>) e o certificado do site também traz o nome. Com isso o firewall sabe que é <code>youtube.com</code>, sem precisar abrir o conteúdo. Para inspecionar o conteúdo em si (por exemplo, achar um vírus dentro de um download HTTPS) existe a <i>deep inspection</i>, mais avançada.</p>
<h3>Categorias em vez de listas</h3>
<p>Bloquear site por site é impossível: surgem milhares por dia. Os fabricantes mantêm um <b>banco de categorias</b>: cada domínio do mundo é classificado ("Redes sociais", "Apostas", "Phishing", "Malware"…), e o firewall consulta esse banco. Você só decide o que fazer com cada categoria.</p>`,
        check: { q: 'Por que liberar a porta 443 não diz nada sobre QUAL site será acessado?', options: ['Porque a 443 é insegura', 'Porque praticamente todos os sites usam a 443', 'Porque o DNS esconde o site', 'Porque o NAT troca a porta'], answer: 1, explain: 'A porta diz o serviço (HTTPS), não o site. Quem identifica o site é o Web Filter.' },
      },
      {
        title: 'Perfil e ações por categoria',
        html: `
<p>O filtro web é um <b>perfil</b>, criado em ${M('Security Profiles › Web Filter')}. Você cria uma vez e "pendura" nas políticas que quiser. Assim dá para ter um perfil rígido para a empresa e outro mais leve para a diretoria.</p>
<p>No formulário do perfil, em <b>Category Based Filter</b>, cada categoria recebe uma ação:</p>
<table class="t">
<tr><th>Ação</th><th>O que acontece</th><th>Quando usar</th></tr>
<tr><td>${B('✔ Allow')}</td><td>libera sem registrar</td><td>categorias de trabalho</td></tr>
<tr><td>${B('👁 Monitor')}</td><td>libera, mas grava no log</td><td>para descobrir o uso antes de bloquear</td></tr>
<tr><td>${B('⊘ Block')}</td><td>bloqueia e mostra a página de bloqueio</td><td>o que é proibido ou perigoso</td></tr>
</table>
<div data-widget="categories"></div>
<p>Depois de criar o perfil, edite a política e, em <b>Security Profiles</b>, ligue a chave <b>Web Filter</b> escolhendo o perfil. <b>Um perfil sem política não faz nada.</b></p>`,
      },
      {
        title: 'O que bloquear (e o que pensar antes)',
        html: `
<p>Uma política de filtro web é decisão da <b>empresa</b> (RH, jurídico, diretoria), não só da TI. Mas existe um consenso do que bloquear sempre:</p>
<ul>
<li><b>Segurança</b> (sem discussão): Malware, Phishing, Proxy e anonimizadores (servem para driblar o filtro).</li>
<li><b>Risco legal/conduta</b>: Conteúdo adulto, Apostas.</li>
<li><b>Produtividade</b> (depende da empresa): Redes sociais, Streaming de vídeo, Jogos.</li>
</ul>
<p>💡 Comece com <b>Monitor</b> nas categorias de produtividade por uma ou duas semanas e veja em ${M('Log & Report')} o que realmente é usado. Bloquear redes sociais da noite para o dia pode derrubar o trabalho do Marketing, que usa isso profissionalmente (é o próximo capítulo).</p>
<h3>Onde ver o resultado</h3>
<p>${M('Log & Report › Forward Traffic')} mostra cada acesso bloqueado com o motivo. É ali que você responde ao chamado "o site X não abre".</p>`,
        check: { q: 'Qual destas categorias você bloquearia em QUALQUER empresa?', options: ['Notícias', 'Phishing', 'Buscadores', 'Tecnologia'], answer: 1, explain: 'Phishing (golpes) e Malware são bloqueio obrigatório. As outras dependem da política da empresa.' },
      },
    ],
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
        `Teste no Mapa e depois veja os bloqueios em ${M('Log & Report › Forward Traffic')}.`,
      ],
      cli: '<code>config webfilter profile</code> → <code>config ftgd-wf</code> → <code>config filters</code>',
      tasks: [
        { text: 'João NÃO abre youtube.com (e o Google continua abrindo)', check: (w) => !ok(w, 'pc-joao', 'youtube.com') && ok(w, 'pc-joao', 'google.com') },
        { text: 'João NÃO abre facebook.com nem apostavip.bet', check: (w) => !ok(w, 'pc-joao', 'facebook.com') && !ok(w, 'pc-joao', 'apostavip.bet') },
        { text: 'Ana NÃO cai no golpe premio-pix.click (phishing)', check: (w) => !ok(w, 'pc-ana', 'premio-pix.click') && ok(w, 'pc-ana', 'banco.com.br') },
      ],
      hints: [
        'Na tela de Firewall Policy, a coluna "Security Profiles" mostra "WEB padrao" nas políticas onde o perfil está ligado. Se mostra "no-inspection", faltou ligar.',
        'Se a Ana ainda abre o premio-pix.click, você esqueceu de ligar o perfil na financeiro-internet.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'excecao', module: 'Segurança de conteúdo', emoji: '🔓', title: 'Liberar o que está bloqueado: exceções e ordem', minutes: 18,
    pages: [
      {
        title: 'O chamado mais comum da TI',
        html: `
<p>📞 <i>"Oi, é a Maria do Marketing. Desde ontem não consigo entrar no YouTube nem no Instagram, e eu cuido das redes sociais da empresa!"</i></p>
<p>Esse é, provavelmente, o chamado mais comum que um analista de firewall recebe. O bloqueio é correto para a empresa, mas uma pessoa precisa dele para trabalhar. A resposta certa <b>não</b> é desligar o filtro, e sim criar uma <b>exceção</b> bem delimitada:</p>
<ul>
<li><b>Só para quem precisa</b> (a Maria), não para todo mundo.</li>
<li><b>Só o que ela precisa</b> (YouTube e Instagram), não "redes sociais" inteiras: o Facebook continua bloqueado.</li>
<li><b>O resto continua igual</b> para ela: apostas, malware e phishing seguem bloqueados.</li>
</ul>
<p>Para isso você vai juntar três coisas que já conhece: um <b>objeto</b> que identifica a Maria, um <b>perfil</b> com exceções e uma <b>política</b> só dela, na posição certa.</p>`,
      },
      {
        title: 'Identificar a Maria de forma confiável',
        html: `
<p>A política precisa de um <b>Source</b> que seja só a Maria. Opções:</p>
<table class="t">
<tr><th>Opção</th><th>Problema</th></tr>
<tr><td>O IP dela (192.168.10.101)</td><td>Vem do DHCP: amanhã pode ser outro, e a exceção vai para a pessoa errada</td></tr>
<tr><td>Reserva de DHCP + objeto /32</td><td>Funciona bem (você fez isso com o diretor)</td></tr>
<tr><td><b>Objeto por MAC</b></td><td>Funciona sem mexer no DHCP. Limitação: só vale na rede local (o MAC não atravessa roteadores) e celulares podem usar MAC aleatório</td></tr>
<tr><td>Usuário (login)</td><td>O ideal em empresas maiores, integrando com o Active Directory. Fica para uma próxima etapa</td></tr>
</table>
<p>Vamos usar o MAC: ${M('Policy & Objects › Addresses')} → Type <b>Device (MAC Address)</b> → <code>a4:83:e7:5b:20:02</code>.</p>`,
        check: { q: 'Por que não usar o IP 192.168.10.101 da Maria diretamente na exceção?', options: ['IP não funciona em políticas', 'O IP vem do DHCP e pode mudar', 'É lento', 'Precisa de licença'], answer: 1, explain: 'Sem reserva, o IP dinâmico pode passar para outro PC.' },
      },
      {
        title: 'O perfil com exceções (Static URL Filter)',
        html: `
<p>Além das categorias, o perfil de Web Filter tem o <b>Static URL Filter</b>: uma lista de domínios com ação própria, avaliada <b>antes</b> das categorias.</p>
<table class="t">
<tr><th>Ação</th><th>Efeito</th></tr>
<tr><td><b>Exempt</b></td><td>isenta o domínio da checagem de categoria (libera)</td></tr>
<tr><td><b>Block</b></td><td>bloqueia o domínio mesmo que a categoria esteja liberada</td></tr>
<tr><td><b>Allow</b> / <b>Monitor</b></td><td>libera (com ou sem log)</td></tr>
</table>
<p>A entrada <code>youtube.com</code> vale para o domínio e todos os subdomínios (<code>www.youtube.com</code>, <code>m.youtube.com</code>…).</p>
<p>Vamos criar um perfil novo, <code>marketing</code>: as mesmas categorias bloqueadas do <code>padrao</code>, mais a lista com <code>youtube.com</code> e <code>instagram.com</code> como Exempt. Por que um perfil novo, e não colocar a exceção no <code>padrao</code>? Porque o <code>padrao</code> vale para todo mundo. A exceção no perfil "padrão" liberaria o YouTube para a empresa inteira.</p>`,
      },
      {
        title: 'A ordem das políticas',
        html: `
<p>Agora o ponto que mais derruba iniciantes. A política nova da Maria vai ser criada <b>no fim</b> da lista:</p>
<table class="t">
<tr><th>Ordem</th><th>Política</th><th>Source</th></tr>
<tr><td>1º</td><td>lan-internet</td><td>lan-matriz (192.168.10.0/24, <b>a Maria está aqui dentro</b>)</td></tr>
<tr><td>2º</td><td>financeiro-internet</td><td>rede-financeiro</td></tr>
<tr><td>3º</td><td>comercial-impressora</td><td>lan-matriz</td></tr>
<tr><td>4º</td><td><b>marketing-liberado</b></td><td>maria-mkt</td></tr>
</table>
<p>Quando a Maria abre o YouTube, o firewall testa a <b>lan-internet primeiro</b>. Ela casa (a Maria está na lan-matriz), a decisão é tomada com o perfil <code>padrao</code>, e o YouTube é bloqueado. A política dela nunca é lida.</p>
<p>A regra de ouro: <b>as mais específicas em cima, as mais genéricas embaixo.</b> No painel, <b>arraste</b> a linha da <i>marketing-liberado</i> para cima da <i>lan-internet</i> (no CLI: <code>move 4 before 1</code>).</p>
<p>💡 Para conferir sem adivinhar: ${B('🔍 Policy Lookup')} na tela de Firewall Policy. Ele diz qual política casaria com o tráfego da Maria.</p>`,
        check: { q: 'A política de exceção ficou ABAIXO da política geral. O que acontece com a Maria?', options: ['Funciona do mesmo jeito', 'A política geral casa primeiro e ela continua bloqueada', 'O firewall reordena sozinho', 'As duas valem ao mesmo tempo'], answer: 1, explain: 'A primeira que casa decide.' },
      },
    ],
    quiz: [
      { q: 'Criei a política de exceção da Maria, mas ela continua bloqueada. O que verificar primeiro?', options: ['Se o cabo está ligado', 'Se a política dela está ACIMA da política geral', 'Se o YouTube saiu do ar', 'Se o firewall tem antivírus'], answer: 1, explain: 'A primeira que casa decide. A política geral, estando antes, "rouba" o tráfego.' },
      { q: 'Por que criar um perfil "marketing" em vez de colocar a exceção no perfil "padrao"?', options: ['Porque é obrigatório', 'Porque o padrao vale para todos, e a exceção liberaria o YouTube para a empresa toda', 'Porque perfis não podem ter listas', 'Porque é mais rápido'], answer: 1, explain: 'Exceção é para quem precisa. O perfil compartilhado afetaria todo mundo.' },
    ],
    mission: {
      goal: 'Liberar YouTube e Instagram <b>só</b> para a Maria, mantendo os outros bloqueios dela e de todo mundo.',
      steps: [
        `${M('Policy & Objects › Addresses')} → ${B('+ Create New')}: <code>maria-mkt</code> · Type <b>Device (MAC Address)</b> · MAC <code>a4:83:e7:5b:20:02</code>.`,
        `${M('Security Profiles › Web Filter')} → ${B('+ Create New')}: <code>marketing</code> · Block nas categorias 3, 4, 5, 14 e 15 · ligue <b>Static URL Filter</b> → ${B('+ Create New')} duas vezes: <code>youtube.com</code> e <code>instagram.com</code>, Action <b>Exempt</b>.`,
        `${M('Firewall Policy')} → ${B('+ Create New')}: <code>marketing-liberado</code> · port2 → port1 · Source <b>maria-mkt</b> · Destination all · HTTP, HTTPS, DNS, PING · ACCEPT · NAT · Web Filter <b>marketing</b>.`,
        `<b>Arraste</b> a linha <i>marketing-liberado</i> para cima da <i>lan-internet</i>.`,
        `Confira com ${B('🔍 Policy Lookup')} (Source 192.168.10.101, Destination youtube.com, porta 443).`,
      ],
      cli: '<code>config firewall address</code> (type mac), <code>config webfilter urlfilter</code>, <code>config webfilter profile</code> e <code>move 4 before 1</code>',
      tasks: [
        { text: 'Maria abre youtube.com e instagram.com', check: (w) => ok(w, 'pc-maria', 'youtube.com') && ok(w, 'pc-maria', 'instagram.com') },
        { text: 'Maria continua SEM facebook.com e apostas', check: (w) => !ok(w, 'pc-maria', 'facebook.com') && !ok(w, 'pc-maria', 'apostavip.bet') },
        { text: 'João continua SEM YouTube', check: (w) => !ok(w, 'pc-joao', 'youtube.com') },
      ],
      hints: [
        'Criou tudo e a Maria ainda não abre o YouTube? Olhe a ordem na tela de Firewall Policy: a marketing-liberado precisa estar ACIMA da lan-internet. Arraste a linha.',
        'Se a Maria abrir o Facebook, o perfil marketing ficou sem o Block na categoria 4.',
      ],
    },
  },
  // =====================================================================
  {
    id: 'appctrl', module: 'Segurança de conteúdo', emoji: '📱', title: 'Application Control', minutes: 10,
    pages: [
      {
        title: 'Quando o problema não é um site',
        html: `
<p>Alguns programas não se comportam como "um site numa porta": torrent conversa com centenas de computadores em portas aleatórias, jogos usam portas variadas, e proxies anônimos (como o Tor) existem justamente para se esconder. Bloquear por porta não funciona: eles trocam de porta.</p>
<p>O <b>Application Control</b> reconhece o aplicativo pelo <b>jeito que ele conversa</b>: cada programa tem uma "assinatura" no tráfego (os primeiros bytes, o formato das mensagens, os servidores que usa). O firewall compara com um banco de assinaturas mantido pelo fabricante, com milhares de aplicativos.</p>
<h3>Web Filter × Application Control</h3>
<table class="t">
<tr><th></th><th>Web Filter</th><th>Application Control</th></tr>
<tr><td>Olha</td><td>o site (domínio e categoria)</td><td>o aplicativo (assinatura do tráfego)</td></tr>
<tr><td>Bom para</td><td>navegação</td><td>programas, P2P, jogos, proxies, partes de apps (ex.: "bloquear upload no Dropbox")</td></tr>
</table>
<p>Os dois se completam e normalmente ficam ligados juntos na mesma política.</p>`,
        check: { q: 'Por que bloquear a porta do torrent não resolve?', options: ['Porque torrent é legal', 'Porque ele troca de porta; precisa reconhecer a assinatura do app', 'Porque o NAT impede', 'Porque é UDP'], answer: 1, explain: 'Apps "evasivos" mudam de porta. O Application Control olha o comportamento.' },
      },
      {
        title: 'O perfil de Application Control',
        html: `
<p>Funciona igual ao Web Filter: um <b>perfil</b> em ${M('Security Profiles › Application Control')}, aplicado na política.</p>
<ul>
<li><b>Categories</b>: uma ação por categoria de aplicação (P2P, Game, Proxy, Video/Audio, Collaboration…). Allow, Monitor ou Block.</li>
<li><b>Application Overrides</b>: exceções para um app específico, que valem antes da categoria. Exemplo: bloquear "Video/Audio" mas liberar o Spotify.</li>
</ul>
<h3>⚠️ Por que bloquear "Proxy"</h3>
<p>Proxies anônimos e VPNs pessoais existem para <b>esconder o destino de verdade</b>. Com eles, o usuário passa por cima do Web Filter: o firewall vê só "conexão com o proxy", e o proxy acessa o site proibido. Bloquear a categoria Proxy fecha essa brecha.</p>
<h3>Cuidado para não quebrar o trabalho</h3>
<p>Antes de bloquear uma categoria inteira, veja o que tem dentro. "Collaboration" inclui Teams e WhatsApp, que muitas empresas usam para trabalhar. Use <b>Monitor</b> primeiro e acompanhe os logs.</p>`,
      },
    ],
    quiz: [
      { q: 'Por que bloquear a categoria "Proxy"?', options: ['Porque deixa o PC lento', 'Porque proxies servem para driblar o filtro web', 'Porque é ilegal', 'Não precisa bloquear'], answer: 1, explain: 'Com um proxy anônimo o usuário "esconde" o site de verdade do filtro.' },
      { q: 'Quero bloquear Video/Audio mas liberar o Spotify. Uso…', options: ['Outra política', 'Um Application Override para o Spotify', 'Um Virtual IP', 'O DHCP'], answer: 1, explain: 'Overrides valem antes da categoria.' },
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
  },
];

export const MODULE4 = [
  // =====================================================================
  {
    id: 'vip', module: 'Publicando serviços', emoji: '🌍', title: 'DMZ e Virtual IP: publicando um servidor', minutes: 20,
    pages: [
      {
        title: 'De dentro para fora × de fora para dentro',
        html: `
<p>Até agora, todo tráfego foi <b>iniciado de dentro</b>: um PC pede um site, e o firewall (stateful) deixa a resposta voltar. Quem está na internet <b>não consegue iniciar</b> uma conexão para dentro. Isso é ótimo para a segurança.</p>
<p>Mas às vezes a empresa <b>precisa</b> receber conexões de fora: a <b>loja online</b> da Café Brasil roda num servidor da empresa (<code>srv-web</code>, <code>172.16.50.10</code>), e clientes do mundo todo precisam acessá-la.</p>
<p>Dois problemas:</p>
<ol>
<li>O servidor tem <b>IP privado</b>. Ninguém na internet consegue mandar pacote para 172.16.50.10.</li>
<li>Abrir a porta da rua para estranhos é perigoso. Se o servidor for invadido, o atacante não pode ganhar acesso à rede interna.</li>
</ol>
<p>As soluções são o <b>Virtual IP</b> (para o problema 1) e a <b>DMZ</b> (para o 2).</p>`,
        check: { q: 'Por que um cliente na internet não consegue acessar 172.16.50.10 diretamente?', options: ['Porque o servidor está desligado', 'Porque é um IP privado, que não existe na internet', 'Porque falta DNS', 'Porque é UDP'], answer: 1, explain: 'IPs privados não são roteados na internet.' },
      },
      {
        title: 'DMZ: a sala de visitas',
        html: `
<p>A <b>DMZ</b> (zona desmilitarizada) é uma rede separada só para os servidores que recebem acesso de fora. Analogia: a <b>sala de reuniões perto da recepção</b>. O cliente entra até ali, mas não circula pelo escritório.</p>
<table class="t">
<tr><th>De → Para</th><th>Regra típica</th></tr>
<tr><td>Internet → DMZ</td><td>Só o serviço publicado (ex.: HTTPS no servidor web)</td></tr>
<tr><td>LAN → DMZ</td><td>A TI pode administrar os servidores (ex.: SSH)</td></tr>
<tr><td><b>DMZ → LAN</b></td><td><b>Nada</b> (ou o mínimo do mínimo). Se o servidor for invadido, a LAN fica protegida</td></tr>
<tr><td>DMZ → Internet</td><td>Só o necessário (atualizações)</td></tr>
</table>
<p>No laboratório, o servidor web está ligado na <b>port3</b> do FW-MATRIZ, que ainda não foi configurada. Você vai dar a ela o IP <code>172.16.50.1/24</code> e a <b>Role DMZ</b>.</p>`,
      },
      {
        title: 'Virtual IP: o NAT de entrada',
        html: `
<p>Lembra do NAT de saída, que trocava a <b>origem</b> (IP privado → IP público)? O <b>Virtual IP</b> faz o contrário: troca o <b>destino</b> de quem chega de fora. É o <b>DNAT</b>, também chamado de <i>port forwarding</i> ou "redirecionamento de porta".</p>
<pre class="cli-sample">Cliente na internet → 203.0.113.10:443   (o IP público da matriz)
O Virtual IP "vip-loja" troca o destino:
                     → 172.16.50.10:443   (o servidor de verdade, na DMZ)</pre>
<h3>Os campos de ${M('Policy & Objects › Virtual IPs')} › Create New</h3>
<table class="t">
<tr><th>Campo</th><th>Valor</th><th>Significado</th></tr>
<tr><td>Interface</td><td>port1</td><td>por onde chega o acesso (a WAN)</td></tr>
<tr><td>External IP address</td><td>203.0.113.10</td><td>o IP público que o cliente acessa</td></tr>
<tr><td>Map to IPv4 address</td><td>172.16.50.10</td><td>o servidor interno</td></tr>
<tr><td>Port Forwarding</td><td>ligado, TCP 443 → 443</td><td>encaminha <b>só</b> essa porta</td></tr>
</table>
<p>⚠️ <b>Port Forwarding desligado</b> encaminha <b>todas</b> as portas do IP público para o servidor (inclusive SSH e o que mais estiver aberto nele). Quase nunca é o que você quer.</p>`,
        check: { q: 'O Virtual IP troca qual informação do pacote?', options: ['A origem', 'O destino (IP público → IP do servidor interno)', 'A porta de origem', 'O MAC'], answer: 1, explain: 'É NAT de destino (DNAT).' },
      },
      {
        title: 'A política de entrada',
        html: `
<p>O Virtual IP sozinho não libera nada. Ele só diz "se alguém vier para 203.0.113.10:443, o destino real é 172.16.50.10". Quem decide se pode é, como sempre, uma <b>política</b>:</p>
<table class="t">
<tr><th>Campo</th><th>Valor</th></tr>
<tr><td>Incoming Interface</td><td>port1 (a internet)</td></tr>
<tr><td>Outgoing Interface</td><td>port3 (a DMZ, onde está o servidor)</td></tr>
<tr><td>Source</td><td>all (clientes do mundo todo)</td></tr>
<tr><td>Destination</td><td><b>vip-loja</b> (o objeto Virtual IP, que aparece no Select Entries)</td></tr>
<tr><td>Service</td><td>HTTPS (só!)</td></tr>
<tr><td>NAT</td><td>desligado</td></tr>
</table>
<h3>❌ Erros comuns</h3>
<ul>
<li><b>Destination com o IP interno</b> (172.16.50.10) em vez do objeto VIP: a política não casa.</li>
<li><b>Service ALL</b>: expõe tudo que o servidor tiver aberto. O srv-web tem SSH (22) ligado, e você não quer o mundo tentando senhas nele.</li>
<li><b>Esquecer a DMZ</b>: publicar um servidor que está na mesma rede dos PCs. Se ele for invadido, o atacante já está dentro da LAN.</li>
</ul>
<p>Para testar, use o personagem <b>Cliente na internet (4G)</b> no ${B('🗺️ Mapa')}: atalho "Internet → loja (443)".</p>`,
      },
    ],
    quiz: [
      { q: 'Qual é a regra de ouro da DMZ?', options: ['DMZ acessa tudo', 'DMZ não inicia conexões para a LAN', 'DMZ não tem firewall', 'DMZ usa IP público'], answer: 1, explain: 'Se um servidor exposto for invadido, a LAN continua protegida.' },
      { q: 'Na política de entrada, o Destination deve ser…', options: ['O IP interno 172.16.50.10', 'O objeto Virtual IP', 'all', 'O IP do cliente'], answer: 1, explain: 'A política casa com o objeto VIP, que representa o IP público + a tradução.' },
      { q: 'Por que ligar Port Forwarding no Virtual IP?', options: ['Para ficar mais rápido', 'Para publicar SÓ a porta necessária, e não todas', 'É obrigatório', 'Para o NAT de saída'], answer: 1, explain: 'Sem port forwarding, todas as portas do servidor ficam expostas.' },
    ],
    mission: {
      goal: 'Publicar a loja online (srv-web) para a internet <b>só em HTTPS</b>, com o servidor isolado numa DMZ.',
      steps: [
        `${M('Network › Interfaces')} → edite a <b>port3</b>: Alias <code>dmz</code> · Role <b>DMZ</b> · IP/Netmask <code>172.16.50.1/24</code> · Administrative Access só <b>PING</b> → ${B('OK')}.`,
        `${M('Policy & Objects › Virtual IPs')} → ${B('+ Create New')}: Name <code>vip-loja</code> · Interface <b>port1</b> · External IP <code>203.0.113.10</code> · Map to <code>172.16.50.10</code> · ligue <b>Port Forwarding</b>: TCP, porta <code>443</code> → <code>443</code>.`,
        `${M('Firewall Policy')} → ${B('+ Create New')}: <code>internet-loja</code> · Incoming <b>port1</b> · Outgoing <b>port3</b> · Source <b>all</b> · Destination <b>vip-loja</b> · Service <b>HTTPS</b> · ACCEPT · NAT desligado.`,
        `Teste no Mapa: "Internet → loja (443)". Depois tente a porta 22 no mesmo IP: tem que falhar.`,
      ],
      cli: '<code>config firewall vip</code> → <code>edit "vip-loja"</code> → <code>set extip</code> / <code>set mappedip</code> / <code>set portforward enable</code>',
      tasks: [
        { text: 'Cliente na internet abre a loja (203.0.113.10, TCP 443)', check: (w) => ok(w, 'cliente-externo', '203.0.113.10', 'tcp', 443) },
        { text: 'O SSH do servidor (TCP 22) NÃO fica exposto na internet', check: (w) => ok(w, 'cliente-externo', '203.0.113.10', 'tcp', 443) && !ok(w, 'cliente-externo', '203.0.113.10', 'tcp', 22) },
        { text: 'DMZ isolada: o servidor web NÃO alcança o PC do João', check: (w) => w.hostNet(w.host('srv-web')).ip === '172.16.50.10' && !!w.iface('FW-MATRIZ', 'port3')?.cidr && !ok(w, 'srv-web', 'pc-joao', 'icmp') },
      ],
      hints: [
        'O cliente acessa o IP PÚBLICO 203.0.113.10, não o 172.16.50.10. Se você testar com o IP interno, o Mapa explica que IP privado não anda na internet.',
        'No Select Entries do Destination, o vip-loja aparece no grupo "Virtual IP".',
        'Se o resultado parar em "Rota", confira o IP da port3 (172.16.50.1/24): sem ele, o firewall não sabe onde fica o servidor.',
      ],
    },
  },
];
