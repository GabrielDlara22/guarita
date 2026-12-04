import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS } from '../src/lessons/lessons.js';
import { startState, applySolution, checkMission, newCtx } from '../src/lessons/runner.js';

test('cada capítulo tem conteúdo, quiz válido e missão', () => {
  const ids = new Set();
  for (const l of LESSONS) {
    assert.ok(!ids.has(l.id), `id repetido ${l.id}`);
    ids.add(l.id);
    assert.ok(l.content.length > 300, l.id);
    for (const q of l.quiz ?? []) assert.ok(q.answer >= 0 && q.answer < q.options.length, `${l.id}: ${q.q}`);
    assert.ok(l.mission.tasks.length >= 2, l.id);
    assert.ok(l.mission.hints.length >= 1, l.id);
    assert.ok(l.mission.steps?.length >= 2, `${l.id}: passo a passo no painel`);
  }
});

// O teste mais importante: a resposta oficial de cada missão resolve a missão,
// partindo do estado deixado pelos capítulos anteriores — e a missão começa NÃO resolvida.
for (const [i, lesson] of LESSONS.entries()) {
  test(`capítulo ${i + 1} (${lesson.id}): a solução cumpre todas as tarefas`, () => {
    const w = startState(i);
    const ctx = newCtx();
    ctx.quizDone.add(lesson.id);
    const before = checkMission(lesson, w, ctx);
    if (!lesson.mission.explore) assert.ok(before.some((t) => !t.done), 'a missão não pode começar resolvida');
    applySolution(w, lesson, ctx);
    if (lesson.mission.explore) {
      ctx.traces.push({ from: 'pc-joao', to: 'pc-maria' }, { from: 'pc-joao', to: 'google.com' });
      ctx.cmds.push({ fw: 'FW-MATRIZ', line: 'get router info routing-table all' }, { fw: 'FW-MATRIZ', line: 'gui:pol-policy' }, { fw: 'FW-MATRIZ', line: 'gui:net-routes' });
    }
    const after = checkMission(lesson, w, ctx);
    assert.deepEqual(after.filter((t) => !t.done).map((t) => t.text), []);
  });
}

test('quiz não respondido impede concluir capítulo teórico', () => {
  const w = startState(0);
  const ctx = newCtx();
  assert.equal(checkMission(LESSONS[0], w, ctx)[0].done, false);
});
