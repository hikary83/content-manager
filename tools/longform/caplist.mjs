// 아래 자막 조각 목록 (모션팀, 2026-11-30): 녹화 전에 자막이 어디서 끊기는지 글로 본다 — 롱폼팀이 사람에게 보여 줄 때.
//   node tools/longform/caplist.mjs <motion.html>  → 그 폴더의 caplist.txt (콘솔은 한글이 깨질 수 있어 파일로 쓴다)
// 자막 글은 그 폴더의 caps.js(window.CAPS = [[시작, 끝, 읽는 글, 보일 글], …] — caps.mjs가 만든다)에서, 없으면 narration.md 표에서 읽는다.
// 목록은 보일 글(없으면 읽는 글)로 뽑는다. 끊는 규칙은 kit.js 「아래 자막」 절 그대로다 (그 절을 읽어 쓴다).
// 어색한 곳은 보일 글에 `|`(나레이션 표 「자막」 칸 안에서는 전각 `｜`)를 넣어 손으로 자른다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseNarration } from '../motion/voice.mjs';

const page = path.resolve(process.argv[2] || '');
const dir = path.dirname(page);
const kit = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'kit.js'), 'utf8');
const block = kit.slice(kit.indexOf('// ── 아래 자막'), kit.indexOf('function capOf'));
const ctx = vm.createContext({ window: {} });
vm.runInContext(`${block}\nwindow.capChunks = capChunks; window.CAP_MAX = CAP_MAX;`, ctx);
const { capChunks, CAP_MAX } = ctx.window;

let caps;
const capsJs = path.join(dir, 'caps.js');
if (fs.existsSync(capsJs)) { vm.runInContext(fs.readFileSync(capsJs, 'utf8'), ctx); caps = ctx.window.CAPS; }
else {
  const seconds = Number(fs.readFileSync(page, 'utf8').match(/<body[^>]*\sdata-duration="([^"]*)"/)?.[1]);
  caps = parseNarration(fs.readFileSync(path.join(dir, 'narration.md'), 'utf8'), seconds).map(l => [l.at, l.end, l.text]);
}
let long = 0, short = 0, n = 0;
const out = caps.map(([a, b, t, s]) => {
  const ch = capChunks(s || t);
  return `${a}–${b}  ${s || t}${s ? `\n            (읽는 글: ${t})` : ''}\n` + ch.map((c, k) => {
    n++; const warn = c.length > CAP_MAX ? (long++, '  ⚠ 18자 넘음') : c.length <= 4 && ch.length > 1 ? (short++, '  ⚠ 짧음') : '';
    return `   ${k + 1}) ${c}  (${c.length}자)${warn}`;
  }).join('\n');
});
const file = path.join(dir, 'caplist.txt');
fs.writeFileSync(file, `자막 조각 목록 — ${path.basename(dir)} · 줄 ${caps.length}개 · 조각 ${n}개 · 18자 넘음 ${long} · 짧음 ${short}\n` +
  `(어색한 곳은 보일 글에 | — 나레이션 표 「자막」 칸 안에서는 ｜ — 를 넣어 손으로 자른다 · kit.js 「아래 자막」)\n\n${out.join('\n\n')}\n`);
console.log(`caplist.txt: lines ${caps.length}, chunks ${n}, over ${CAP_MAX} ${long}, short ${short} -> ${file}`);
