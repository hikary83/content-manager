// Flow 클립을 모션 영상에 넣기 (2026-12-14, 모션팀 — 템플릿 10 「한 줄 타이포」 생활템, No.289 시험에서 나왔다).
// record.mjs는 동영상 파일을 못 넣는다. 그래서 클립 프레임을 2.5D 프레임 자리(<폴더>/depth/<그림>-in-<key>/)에 미리 넣어 둔다 —
// record.mjs는 그 폴더가 있으면 2.5D를 만들지 않고 프레임만 바꿔 끼운다 (depth.mjs depthScenes). record.mjs는 고치지 않는다.
//   페이지 (컷 하나 = 한 줄, img가 .shot 바로 안에):
//     <div class="shot" style="--at:5.4s;--len:2.4s"><img class="depth" src="flow/f2b.jpg" data-depth="in" data-flow="clips/f2.mp4 1.75" style="object-position:50% 50%"></div>
//     data-flow = 「클립 시작초 [멈춤초] [빠르기]」 — 클립은 페이지 옆 경로. 시작초부터 컷 길이(--len)만큼, 멈춤초 = 첫 프레임을 멈춰 두는 시간, 빠르기 1.25 = 1.25배.
//     src 그림(컷 첫 프레임)은 이 도구가 만든다. 그림 이름은 컷마다 다르게.
//   node tools/motion/flow-frames.mjs contents/<폴더>/motion.html   → 그다음 record.mjs. 컷 길이나 data-flow를 고치면 다시 돌린다.
//   이걸 빠뜨리면 녹화가 src 정지 그림으로 2.5D 다가가기를 만든다 (Flow 장면이 움직이지 않으면 이것).
// ponytail: 페이지를 정규식으로 읽어 위 한 줄 꼴만 안다. 개발팀이 record.mjs에 동영상 자리를 만들면 이 도구는 지운다.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { depthJob } from './depth.mjs';

const FPS = 30; // record.mjs와 같다
const page = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(page)) {
  console.error('쓰는 법: node tools/motion/flow-frames.mjs contents/<폴더>/motion.html');
  process.exit(1);
}
const dir = path.dirname(page);
const html = fs.readFileSync(page, 'utf8');
const body = html.slice(html.search(/<body[\s>]/)).replace(/<!--[\s\S]*?-->/g, '');
const cuts = [...body.matchAll(/<div class="shot[^"]*" style="[^"]*--len:([\d.]+)s[^"]*">\s*<img ([^>]*\bdata-flow="[^"]+"[^>]*)>/g)];
if (!cuts.length) console.log('data-flow가 있는 컷이 없어요.');

for (const [, lenText, attrs] of cuts) {
  const attr = name => (attrs.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1];
  const src = attr('src'), len = Number(lenText);
  const [clip, ...nums] = attr('data-flow').trim().split(/\s+/);
  const [ss = 0, hold = 0, speed = 1] = nums.map(Number); // ffmpeg는 「.45」를 못 읽어서 숫자로 바꿔 「0.45」로 넘긴다
  if (!src || !fs.existsSync(path.join(dir, clip))) throw new Error(`「${src}」: 클립 ${clip}이 페이지 옆에 없어요.`);
  if (![ss, hold, speed].every(Number.isFinite) || !(speed > 0)) throw new Error(`「${src}」: data-flow 숫자를 못 읽었어요 (「클립 시작초 [멈춤초] [빠르기]」).`);
  const n = Math.max(1, Math.round(len * FPS)); // depthJob과 같은 수
  const tmp = path.join(dir, 'depth', `tmp-${path.parse(src).name}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(ss), '-i', path.join(dir, clip), '-vf',
    `setpts=(PTS-STARTPTS)/${speed},fps=${FPS},scale=1080:1920:flags=lanczos,tpad=start_mode=clone:start_duration=${hold}:stop_mode=clone:stop_duration=${len}`,
    '-frames:v', String(n), '-start_number', '0', '-q:v', '2', path.join(tmp, '%04d.jpg')]);
  if (fs.readdirSync(tmp).length !== n) throw new Error(`「${src}」: 프레임이 ${fs.readdirSync(tmp).length}장이에요 (${n}장이어야 해요).`);
  fs.mkdirSync(path.dirname(path.join(dir, src)), { recursive: true });
  fs.copyFileSync(path.join(tmp, '0000.jpg'), path.join(dir, src));
  // record.mjs가 읽는 값과 같게 (depth.mjs DEPTH_QUERY): 움직임 · 세기 · object-position · 화면 가득 1080×1920
  const job = depthJob(page, { src, move: attr('data-depth') || 'in', strength: attr('data-strength') || '1',
    position: ((attr('style') || '').match(/object-position:\s*([^;]+)/) || [, '50% 50%'])[1].trim(), at: '0s', len: `${len}s`, width: 1080, height: 1920 }, FPS);
  const prefix = `${path.parse(src).name}-${job.move}-`;
  for (const old of fs.readdirSync(path.dirname(job.out)).filter(d => d.startsWith(prefix))) fs.rmSync(path.join(path.dirname(job.out), old), { recursive: true });
  fs.renameSync(tmp, job.out);
  console.log(`${src}: ${clip} ${ss}초부터 ${n}프레임 → ${path.relative(dir, job.out)}`);
}
