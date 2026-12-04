// Ajudantes usados pelos capítulos da aula.
export const M = (txt) => `<span class="menu-path">${txt}</span>`; // caminho de menu do painel
export const B = (txt) => `<span class="ui-btn">${txt}</span>`; // botão/campo da tela

export const probe = (w, from, to, proto = 'tcp', port = 443) => w.clone().trace({ from, to, proto, port });
export const ok = (w, from, to, proto, port) => probe(w, from, to, proto, port).ok;
export const ipOf = (w, h) => w.hostNet(w.host(h)).ip;
export const iface = (w, fw, name) => w.iface(fw, name);
export const ran = (ctx, re) => ctx.cmds.some((c) => re.test(c.line));
export const traced = (ctx, pred) => ctx.traces.some(pred);

/** Tarefa com resposta digitada pelo aluno. `sample` é a resposta usada pelos testes automáticos. */
export function answer(key, text, placeholder, accept, sample) {
  return {
    text, key, input: { placeholder },
    check: (w, ctx) => { try { return accept(String(ctx.answers?.[key] ?? '')); } catch { return false; } },
    simulate: (ctx) => { ctx.answers[key] = sample; },
  };
}
