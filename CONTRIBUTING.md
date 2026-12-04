# Como contribuir

Obrigado pelo interesse! 🛡️

1. Faça um fork e crie uma branch: `git checkout -b feat/sd-wan`
2. Rode `npm test`. **O teste da aula precisa continuar passando**: ele aplica a solução oficial de cada capítulo e confere que a missão é cumprida.
3. Capítulo novo? Ele precisa de `content`, `quiz`, `mission.tasks` (checagens de **comportamento**, testando pacotes, e não de texto da configuração), `mission.hints` e `mission.solution`.
4. Recurso novo do firewall? Declare no `src/core/schema.js`. O CLI, a validação e o `show` passam a funcionar sozinhos; depois implemente o efeito no `world.js`.
5. Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/).

## Ideias

- VIP / port forwarding (publicar um servidor interno na internet)
- SD-WAN com dois links de internet e failover
- Usuários e grupos (autenticação por usuário em vez de IP/MAC)
- VPN client-to-site (acesso remoto)
- Exportar e importar a configuração em texto
- Modo "prova": missões sem dica e com tempo
