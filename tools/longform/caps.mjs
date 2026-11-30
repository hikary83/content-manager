// 아래 자막 글 만들기 (모션팀, 2026-11-30): 나레이션 표에서 caps.js(window.CAPS = [[시작, 끝, 읽는 글, 보일 글], …])를 만든다.
//   node tools/longform/caps.mjs <motion.html>
// 표에 「자막」 칸이 있으면(| 시간 | 화면 | 자막 | 나레이션 |) 그 칸이 보일 글이다 — 숫자를 숫자로(「125m · 9월 6일」), 손으로 자를 곳은 전각 「｜」.
// 비어 있으면 나레이션 글이 그대로 보인다. 음성은 맨 끝 「나레이션」 칸만 읽는다 (tools/motion/voice.mjs).
// scene.js: CAPS.forEach(([a, b, t, s]) => H.push(capOf(a, b, t, s)))
import fs from 'node:fs';
import path from 'node:path';
import { parseNarration } from '../motion/voice.mjs';

const page = path.resolve(process.argv[2] || '');
const dir = path.dirname(page);
const md = fs.readFileSync(path.join(dir, 'narration.md'), 'utf8');
const seconds = Number(fs.readFileSync(page, 'utf8').match(/<body[^>]*\sdata-duration="([^"]*)"/)?.[1]);
const lines = parseNarration(md, seconds); // 시간 · 읽는 글 검사는 녹음 도구와 같게
const cells = row => row.split('|').slice(1, -1).map(c => c.trim());
const head = md.split(/\r?\n/).map(cells).find(c => c.includes('자막') && c.includes('나레이션'));
const col = head ? head.indexOf('자막') : -1;
const shown = md.split(/\r?\n/).map(cells).filter(c => /^\d+(\.\d+)?\s*[–~-]\s*\d/.test(c[0] || '')).map(c => (col >= 0 && c[col]) || '');
const caps = lines.map((l, i) => shown[i] && shown[i] !== l.text ? [l.at, l.end, l.text, shown[i]] : [l.at, l.end, l.text]);
fs.writeFileSync(path.join(dir, 'caps.js'), `// caps.mjs가 narration.md에서 만든 것 — [시작, 끝, 읽는 글(음성 · CAPTIMES), 보일 글(없으면 읽는 글)]\nwindow.CAPS = ${JSON.stringify(caps)};\n`);
console.log(`caps.js: lines ${caps.length}, with shown text ${caps.filter(c => c[3]).length}${col < 0 ? ' (no 자막 column)' : ''}`);
