// Monta o estado inicial de cada capítulo e corrige as missões.
import { createLab } from '../core/lab.js';
import { Cli } from '../core/cli.js';
import { LESSONS } from './lessons.js';

export const newCtx = () => ({ cmds: [], traces: [], quizDone: new Set(), answers: {} });

export function runOn(world, fw, script, ctx) {
  const cli = new Cli(world, fw);
  for (const raw of script.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line) continue;
    const r = cli.exec(line);
    if (ctx && cli.depth === 0) ctx.cmds.push({ fw, line });
    if (r.error) throw new Error(`[${fw}] "${line}" → ${r.out}${r.hint ? ` (${r.hint})` : ''}`);
  }
  while (cli.depth) cli.exec('end');
  world.touch();
}

export function applySetup(world, lesson) {
  for (const [fw, s] of Object.entries(lesson.setup ?? {})) runOn(world, fw, typeof s === 'function' ? s(world) : s);
}
export function applySolution(world, lesson, ctx) {
  for (const [fw, s] of Object.entries(lesson.mission?.solution ?? {})) runOn(world, fw, s, ctx);
}

/** Estado do laboratório no começo do capítulo `index` (soluções anteriores aplicadas). */
export function startState(index) {
  const w = createLab();
  for (let j = 0; j < index; j++) { applySetup(w, LESSONS[j]); applySolution(w, LESSONS[j]); }
  w.logs = [];
  applySetup(w, LESSONS[index]);
  w.touch();
  return w;
}

export function checkMission(lesson, world, ctx) {
  return (lesson.mission?.tasks ?? []).map((t) => {
    let done = false;
    try { done = !!t.check(world, ctx); } catch { done = false; }
    return { text: t.text, done, key: t.key, input: t.input, points: t.points };
  });
}
