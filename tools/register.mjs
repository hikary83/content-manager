// Registers content made in Claude to the HIKARY ledger through the same Apps Script API the web uses.
//   node tools/register.mjs list [out.json]          print (or save) every registered row
//   node tools/register.mjs save <entry.json>        create or update one row, then write id/revision back into the file
//   node tools/register.mjs link <coupang url>       make the Partners link for a plain Coupang address (spends 1 of 20 hourly API calls)
//   node tools/register.mjs requests                 v2.5.0: requests left by 「루미한테 요청하기」 that are not done yet
//   node tools/register.mjs request <id> <상태>       set a request to 대기 · 진행 · 완료 (완료 also takes its draft off Cloudinary, server 2.21.0)
//   node tools/register.mjs request-add <coupang url> [상품명]   v3.9.0: a request row for a product given in the chat, so every job starts there
//   node tools/register.mjs draft <요청 id> <contents/폴더>   v3.9.0 (server 2.21.0): the draft for the owner to watch in the web before 「컨펌」 —
//                                                      motion-bgm.mp4 made phone-size + cover.png at hikary/drafts/<요청 id>. Again = replace.
//   node tools/register.mjs video <entry.json> [mp4]   v2.6.0: put the video for 「게시」 on Cloudinary and write its address to the row. Again
//                                                      later = replace it (「영상 다시 올려줘」). v3.17.4: with no file name it makes
//                                                      motion-cover.mp4 = cover.png for the first 0.3 s + motion-bgm.mp4 (both beside entry.json)
//                                                      and sends that; no cover.png = it stops. A file name sends that file as it is.
//   node tools/register.mjs cover <entry.json> [png]   v2.9.0 (server): put the full-size cover (default cover.png) on Cloudinary for the
//                                                      dashboard and 「커버 저장」. Kept for good; again later = replace it.
//   node tools/register.mjs threads <entry.json> [폴더]  v3.17.0 (server 2.29.0) 스레드: the card news (slide-NN.png — or every PNG/JPG — of the
//                                                      folder, default beside entry.json, in name order, 2–20, 8MB each) to hikary/threads/<id>/01…,
//                                                      and 본글 · 첫 답글 (entry.json threads · threadsReply, else 「## 본글」 · 「## 첫 답글」 of
//                                                      threads.md in the folder) onto the row. Again = replace. Posting is the owner's 「게시」.
//   node tools/register.mjs studies [all]               v3.7.0 (server 2.16.0): 스터디 links asked for review (all = every row)
//   node tools/register.mjs study <S12|id> <결과.md> [상태]   write 분석 · 개선 방향 · 결정 · 말머리 (## sections); a new 분석 answers on Slack.
//                                                      v2.18.0: 결정 lines 「① 반영 — …」 「② 제외 — …」 set the state on the server (반영 · 일부반영 · 보류 · 제외)
//   node tools/register.mjs study <S12|id> <상태>          저장 · 검토요청 · 검토완료 · 반영 · 일부반영 · 보류 · 제외
//   node tools/register.mjs study <S12[,S13…]> <말머리>    v3.8.0 (server 2.17.0): 콘텐츠 · 도구 · 운영 · 기타 · 없음 (empties it)
//   node tools/register.mjs study-import <카톡.txt> [--save]   one time: KakaoTalk 「나와의 채팅」 export → 「스터디」 (shows first, --save sends)
//   node tools/register.mjs template <id> <image>      v3.4.0 (web): a frame of a template's first video for the request window, at
//                                                      hikary/templates/<id>. Prints the address to put in docs/js/templates.js.
//   node tools/register.mjs template <id> <clip.mp4>   v3.10.0: a 3–5 second example for 「설정 → 템플릿」 (▶), at hikary/templates/<id>-example
//                                                      — its address goes in that line's `example` in docs/js/templates.js.
//   node tools/register.mjs template-default           v3.10.0 (server 2.22.0): the owner's defaults from 「설정」 — template, 인스타 형식, 게시 시각
//   node tools/register.mjs longforms                  v3.12.0 (server 2.25.0): 말랑이 스토리 — every EP (ledger tab 「롱폼」 + the Drive folders)
//   node tools/register.mjs longform <EP> 칸=값 …        one EP's row in 「롱폼」: 제목 · 주제 · 단계 · 공개일 · 본편 · 쇼츠 · 썸네일 · 메모
//                                                      (단계: 기획 · 대본 · 그림 · 대본컨펌 · 녹화 · 완성컨펌 · 예약 · 공개 — 띄어쓰기는 없어도 돼요)
//   node tools/register.mjs longform-thumb <EP> <png>   the 1280×720 thumbnail on Cloudinary (hikary/longform/EP03) → that EP's 썸네일
//   node tools/register.mjs longform-reserve <EP> "2026-12-05 08:00"   v3.16.0: 예약 in one line — 단계=예약 · 공개일 · the 본편 썸네일 from the
//                                                      final folder (EP03-*/EP03-*-썸네일.png). After 공개 the server fills the links itself (2.28.0).
//   node tools/register.mjs longform-check [EP]         server 2.32.0: is the server's key 말랑이 스토리's, and can it read that EP's 본편 from Drive
//                                                      「완료」? (EP12 when left out) Uploads nothing.
//   node tools/register.mjs plan <No.> <날짜> …          v3.14.0 (server 2.27.0): 게시 예정일 — 「plan 283 12-05 284 2026-12-06 285 -」 (- empties it)
// Run "save" only after the owner confirms the content (「컨펌」, CLAUDE.md §2). It writes to the real sheet.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const apiUrl = fs.readFileSync(new URL('../docs/js/config.js', import.meta.url), 'utf8').match(/apiUrl: '([^']+)'/)[1];
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
// v2.9.0 (server 2.7.0): the server needs a login. This tool sends the tool key from .env (HIKARY_TOOL_KEY) instead of a password.
function toolKey() { try { process.loadEnvFile(envFile); } catch {} return process.env.HIKARY_TOOL_KEY?.trim() || ''; }

// v3.15.1: Google sometimes never runs a call or never sends the answer back (2026-12-04 — a list stuck 300 s, a save answered 500
// after 121 s; the script itself took 1–6 s). Each try waits 45 s; no answer, a 5xx or an unreadable page goes again, 3 tries.
// Every call the tool makes lands once even if it arrives twice (save replays the same entry, a request for the same address is one
// row, the rest overwrite, a link is kept 6 h) — except a 스터디 analysis, which answers on Slack each time, so it is not resent.
export async function request(action, payload = {}, { tries = 3, wait = 45000, pause = 1000, fetcher = fetch } = {}) {
  const key = toolKey();
  const once = action === 'studyUpdate' && payload.result !== undefined;
  const total = once ? 1 : tries;
  const body = JSON.stringify({ action, payload, requestId: randomUUID(), ...(key ? { token: key } : {}) });
  let result;
  for (let attempt = 1; ; attempt++) {
    try {
      // Apps Script answers POST with a redirect to a GET result page; fetch follows it like the browser does.
      const response = await fetcher(apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: AbortSignal.timeout(wait) });
      if (response.status >= 500) throw new Error(`서버 오류 (${response.status})`);
      try { result = await response.json(); } catch (error) { throw error.name === 'TimeoutError' ? error : new Error(`서버 응답을 읽지 못했어요 (${response.status})`); }
      break;
    } catch (error) {
      if (attempt < total) { console.error(`서버 응답이 없어 다시 보내요 (${attempt + 1}/${total})`); await new Promise(done => setTimeout(done, pause)); continue; }
      const why = error.name === 'TimeoutError' ? `서버가 ${wait / 1000}초 안에 답하지 않았어요` : error instanceof TypeError ? '서버에 닿지 못했어요' : error.message;
      throw new Error(once ? `${why}. 스터디 분석은 다시 보내면 슬랙 댓글이 두 번 달려요 — 웹 「스터디」에서 저장됐는지 보고 다시 돌려 주세요.` : `${why} (${total}번 보냈어요). 잠시 뒤 다시 돌려 주세요.`);
    }
  }
  if (!result.ok) throw new Error(result.auth ? `${result.error} .env의 HIKARY_TOOL_KEY와 스크립트 속성 TOOL_KEY가 같은지 확인해주세요.` : result.error || '처리에 실패했어요.');
  return result.data;
}

// v2.3.0: "inpockImage": "inpock.png" (a file next to entry.json) goes to the ledger as a ≤400px JPEG data URL,
// because a sheet cell holds at most 50,000 characters. Lower quality steps until it fits.
export function thumbnail(file) {
  for (const quality of [4, 7, 10, 14, 20]) {
    const jpeg = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=400:400:force_original_aspect_ratio=decrease', '-q:v', String(quality), '-frames:v', '1', '-f', 'mjpeg', '-'], { maxBuffer: 1 << 24 });
    const url = 'data:image/jpeg;base64,' + jpeg.toString('base64');
    if (url.length <= 45000) return url;
  }
  throw new Error('인포크 이미지를 45,000자 안으로 줄이지 못했어요.');
}

export async function save(file, send = request) {
  const entry = JSON.parse(fs.readFileSync(file, 'utf8'));
  entry.id ||= randomUUID();
  // Persist the id before sending: if the reply is lost, a retry with the same id cannot create a second row.
  fs.writeFileSync(file, JSON.stringify(entry, null, 2) + '\n');
  const payload = { ...entry }; // v2.2.0: one row per product, no format
  if (entry.inpockImage && !entry.inpockImage.startsWith('data:')) payload.inpockImage = thumbnail(path.resolve(path.dirname(file), entry.inpockImage));
  const saved = await send('save', payload);
  fs.writeFileSync(file, JSON.stringify({ ...entry, revision: saved.revision }, null, 2) + '\n');
  return saved;
}

// v2.6.0: the server (backend/Publish.js) posts only an mp4 on this Cloudinary account and deletes it after posting.
// Keys come from .env at the repository root (git-ignored): CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
// Signed upload under a fixed public id, so uploading again replaces it.
async function cloudinary(source, kind, publicId) {
  process.loadEnvFile(envFile);
  const [cloud, key, secret] = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map(env => process.env[env]?.trim());
  if (!cloud || !key || !secret) throw new Error('.env에 CLOUDINARY_CLOUD_NAME·CLOUDINARY_API_KEY·CLOUDINARY_API_SECRET이 필요해요.');
  const params = { invalidate: 'true', overwrite: 'true', public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [field, value] of Object.entries(params)) form.append(field, value);
  form.append('api_key', key);
  form.append('signature', createHash('sha1').update(Object.keys(params).sort().map(field => `${field}=${params[field]}`).join('&') + secret).digest('hex'));
  form.append('file', new Blob([fs.readFileSync(source)]), path.basename(source));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind}/upload`, { method: 'POST', body: form });
  const uploaded = await response.json().catch(() => ({}));
  if (!response.ok || !uploaded.secure_url) throw new Error(`Cloudinary 업로드 실패: ${uploaded.error?.message || response.status}`);
  const head = await fetch(uploaded.secure_url, { method: 'HEAD', redirect: 'manual' });
  if (head.status !== 200) throw new Error(`올린 파일 주소가 열리지 않아요 (${head.status}).`);
  return uploaded;
}
// One file per product (the row id). Returns the upload answer and the row to save onto.
async function upload(file, name, kind, folder, send, put = cloudinary) {
  const entry = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!entry.id) throw new Error('먼저 save로 등록해주세요.');
  const row = (await send('list')).entries.find(item => item.id === entry.id);
  if (!row) throw new Error('운영대장에서 이 상품을 찾지 못했어요.');
  return { entry, row, uploaded: await put(path.resolve(path.dirname(file), name), kind, folder + entry.id) };
}
// v3.4.0: the request window shows a frame of each template's first video (docs/js/templates.js).
// v3.10.0: an mp4 is the template's short example for 「설정 → 템플릿」, kept beside the frame as <id>-example.
export async function template(id, file, put = cloudinary) {
  if (!/^[a-z0-9-]+$/.test(id || '')) throw new Error('템플릿 id는 영문 소문자·숫자·-만 써요 (tools/motion/template-<id>.html의 <id>).');
  const clip = /\.mp4$/i.test(file || '');
  return put(file, clip ? 'video' : 'image', `hikary/templates/${id}${clip ? '-example' : ''}`);
}

// v3.10.0 (server 2.22.0): the owner's defaults from 「설정」 — the template (laid over docs/js/templates.js by the same
// HIKARY_TEMPLATE_ORDER the web uses), the Instagram format and 「게시」's time. Nothing saved yet: templates.js's default, 릴스, 07:55.
export function templateList(setting) {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../docs/js/templates.js', import.meta.url), 'utf8'), context);
  return context.window.HIKARY_TEMPLATE_ORDER(setting);
}
export async function defaults(send = request) {
  const values = (await send('status')).settings?.values || {};
  const pick = templateList(values.templates).find(tpl => tpl.isDefault);
  return { template: pick?.id || '', templateName: pick ? `템플릿 ${pick.no} ${pick.name}` : '', instagramType: values.instagramType || '릴스', publishTime: values.publishTime || '07:55' };
}

// v3.17.4: the cover stands in front of the video for 0.3 s, so the apps' cover picker finds it at the very start and Buffer's frame
// (COVER_OFFSET_MS in backend/Publish.js) is the cover — HIKARY님: "썸네일을 영상 젤 앞에 넣자" (2026-12-24). Always made anew from
// motion-bgm.mp4, which stays as it is. The picture is copied, not compressed again: the 9 cover frames use record.mjs's settings,
// and going through a JPEG gives them the same full-range colour as its frames.
const COVER_FRAMES = 9, COVER_MS = 300; // 30 frames a second, like record.mjs
export function coverFirst(folder) {
  const [source, cover, target] = ['motion-bgm.mp4', 'cover.png', 'motion-cover.mp4'].map(name => path.resolve(folder, name));
  for (const file of [source, cover]) if (!fs.existsSync(file)) throw new Error(`${folder}에 ${path.basename(file)}가 없어 영상을 올리지 않았어요. 맨 앞에 썸네일을 붙이려면 motion-bgm.mp4와 cover.png가 다 있어야 해요 (썸네일 없이 올리려면 파일 이름을 뒤에 적어요).`);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hikary-cover-')), at = name => path.join(temp, name);
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
  const seconds = file => Object.fromEntries(JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', file], { encoding: 'utf8' })).streams.map(s => [s.codec_type, Number(s.duration)]));
  try {
    ffmpeg('-i', cover, '-vf', 'scale=1080:1920', '-c:v', 'mjpeg', '-q:v', '2', '-frames:v', '1', at('cover.jpg'));
    ffmpeg('-loop', '1', '-framerate', '30', '-i', at('cover.jpg'), '-frames:v', String(COVER_FRAMES), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', at('cover.mp4'));
    ffmpeg('-i', source, '-map', '0:v', '-c', 'copy', at('video.mp4'));
    fs.writeFileSync(at('list.txt'), "file 'cover.mp4'\nfile 'video.mp4'\n");
    ffmpeg('-f', 'concat', '-i', at('list.txt'), '-i', source, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `adelay=${COVER_MS}:all=1`, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', at('out.mp4'));
    const before = seconds(source), after = seconds(at('out.mp4'));
    for (const kind of ['video', 'audio']) if (!(Math.abs(after[kind] - before[kind] - COVER_MS / 1000) < 0.05)) throw new Error(`썸네일을 붙인 영상 길이가 맞지 않아 올리지 않았어요 (${kind === 'video' ? '화면' : '소리'} ${before[kind]}초 → ${after[kind]}초, 0.3초 늘어야 해요).`);
    fs.copyFileSync(at('out.mp4'), target); // only a checked file gets the name
    return target;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
export async function video(file, mp4, { send = request, put = cloudinary } = {}) {
  const name = mp4 || path.basename(coverFirst(path.dirname(file)));
  const { entry, row, uploaded } = await upload(file, name, 'video', 'hikary/', send, put);
  const videoDate = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
  const saved = await send('save', { ...row, videoUrl: uploaded.secure_url, videoDate });
  fs.writeFileSync(file, JSON.stringify({ ...entry, revision: saved.revision }, null, 2) + '\n');
  return { name, url: uploaded.secure_url, bytes: uploaded.bytes, duration: uploaded.duration, width: uploaded.width, height: uploaded.height, videoDate };
}

// v2.9.0 (server): the cover is an image under hikary/covers/, which the server's video cleanup never touches.
export async function cover(file, png = 'cover.png', send = request) {
  const { entry, row, uploaded } = await upload(file, png, 'image', 'hikary/covers/', send);
  const saved = await send('save', { ...row, coverUrl: uploaded.secure_url });
  const check = (await send('list')).entries.find(item => item.id === entry.id);
  if (check?.coverUrl !== uploaded.secure_url) throw new Error('서버가 커버 주소를 저장하지 않았어요. 서버가 2.9.0인지 확인해주세요.');
  fs.writeFileSync(file, JSON.stringify({ ...entry, revision: saved.revision }, null, 2) + '\n');
  return { url: uploaded.secure_url, bytes: uploaded.bytes, width: uploaded.width, height: uploaded.height };
}

// v3.17.0 (server 2.29.0) 스레드. Threads takes JPEG · PNG up to 8MB, 2–20 in a carousel, 500 characters a post with emojis counted as
// their UTF-8 bytes (docs 2026-12-15) — the same count as the server (backend/Threads.js threadsLength_).
export const threadsLength = text => [...text].reduce((n, ch) => n + (ch.codePointAt(0) > 0xffff ? 4 : 1), 0);
// threads.md from 컨텐츠팀: the first ``` block under 「## 본글」 and under 「## 첫 답글」.
export function threadsText(md) {
  const text = md.replace(/\r/g, '');
  const pick = name => new RegExp(`^##[ \\t]+${name}[ \\t]*\n[\\s\\S]*?^\`\`\`[^\n]*\n([\\s\\S]*?)^\`\`\``, 'm').exec(text)?.[1].trim() || '';
  return { threads: pick('본글'), threadsReply: pick('첫 답글') };
}
export function threadsFiles(folder) {
  const images = fs.readdirSync(folder).filter(name => /\.(png|jpe?g)$/i.test(name));
  const slides = images.filter(name => /^slide-\d+\.(png|jpe?g)$/i.test(name));
  const files = (slides.length ? slides : images).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(name => path.join(folder, name));
  if (files.length < 2 || files.length > 20) throw new Error(`스레드 카드뉴스는 2~20장이에요: ${folder}에 ${files.length}장`);
  for (const file of files) if (fs.statSync(file).size > 8e6) throw new Error(`${path.basename(file)}가 8MB를 넘어요 (Threads 한도).`);
  return files;
}
// Everything is checked before anything goes up: the reply carries this product's 파트너스 링크 (compared as text, never opened) and the 고지.
export function threadsCheck({ threads, threadsReply }, affiliateUrl = '') {
  if (!threads || !threadsReply) throw new Error('본글 · 첫 답글이 없어요 — entry.json의 threads · threadsReply나 폴더의 threads.md(## 본글 · ## 첫 답글)에 넣어요.');
  for (const [name, text] of [['본글', threads], ['첫 답글', threadsReply]]) if (threadsLength(text) > 500) throw new Error(`스레드 ${name}이 500자를 넘어요 (${threadsLength(text)}자).`);
  if (!threadsReply.includes('쿠팡 파트너스')) throw new Error('첫 답글에 쿠팡 파트너스 고지 문구가 없어요.');
  if (affiliateUrl ? !threadsReply.includes(affiliateUrl) : !/https:\/\/\S/.test(threadsReply)) throw new Error(affiliateUrl ? '첫 답글의 링크가 이 상품의 파트너스 링크(entry.json affiliateUrl)와 달라요.' : '첫 답글에 링크가 없어요.');
}
export async function threadsUpload(file, folder, { send = request, put = cloudinary } = {}) {
  const entry = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!entry.id) throw new Error('먼저 save로 등록해주세요.');
  const dir = folder || path.dirname(file);
  const md = path.join(dir, 'threads.md');
  const text = entry.threads && entry.threadsReply ? { threads: entry.threads.trim(), threadsReply: entry.threadsReply.trim() } : fs.existsSync(md) ? threadsText(fs.readFileSync(md, 'utf8')) : {};
  threadsCheck(text, entry.affiliateUrl);
  const files = threadsFiles(dir);
  const row = (await send('list')).entries.find(item => item.id === entry.id);
  if (!row) throw new Error('운영대장에서 이 상품을 찾지 못했어요.');
  if (['예약됨', '업로드완료'].includes(row.threadsStatus)) throw new Error(`스레드가 이미 ${row.threadsStatus}이에요. 바꾸려면 웹에서 기록을 먼저 지워요.`);
  const urls = [];
  for (const [i, image] of files.entries()) urls.push((await put(image, 'image', `hikary/threads/${entry.id}/${String(i + 1).padStart(2, '0')}`)).secure_url);
  const saved = await send('save', { ...row, threadsImages: urls.join('\n'), ...text });
  const check = (await send('list')).entries.find(item => item.id === entry.id);
  if (check?.threadsImages !== urls.join('\n') || check?.threadsReply !== text.threadsReply) throw new Error('서버가 스레드 칸을 저장하지 않았어요. 서버가 2.29.0인지 확인해주세요.');
  fs.writeFileSync(file, JSON.stringify({ ...entry, ...text, revision: saved.revision }, null, 2) + '\n');
  return { urls, files, ...text, links: (text.threadsReply.match(/https:\/\/\S+/g) || []).length };
}

// v3.9.0 (server 2.21.0) 초안: the owner watches Lumi's draft in the web (the request row's ▶) instead of guessing from chat files.
// Phone-size: 540 wide — an 18-second 생생 video came to about 1.1MB. Same public id each time, so a re-recording replaces it; the
// address carries a new version number, so the web asks for the new file. The server deletes both when the request is done.
export function shrinkVideo(source, target) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vf', 'scale=540:-2', '-c:v', 'libx264', '-crf', '28', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', target]);
  return target;
}
export async function draft(id, folder, { send = request, put = cloudinary, shrink = shrinkVideo } = {}) {
  if (!/^[A-Za-z0-9-]{1,80}$/.test(id || '')) throw new Error('요청 id가 올바르지 않아요. node tools/register.mjs requests로 확인해주세요.');
  const item = (await send('requests')).requests.find(row => row.id === id);
  if (!item) throw new Error('요청을 찾지 못했어요. node tools/register.mjs requests로 id를 확인해주세요.');
  if (item.status === '완료') throw new Error('이미 등록을 마친 요청이에요. 초안은 올리지 않아요.');
  const video = ['motion-bgm.mp4', 'motion.mp4'].map(name => path.join(folder, name)).find(file => fs.existsSync(file));
  if (!video) throw new Error(`${folder}에 motion-bgm.mp4(또는 motion.mp4)가 없어요.`);
  const cover = path.join(folder, 'cover.png');
  const small = shrink(video, path.join(os.tmpdir(), `hikary-draft-${id}.mp4`));
  try {
    const up = await put(small, 'video', 'hikary/drafts/' + id);
    const coverUp = fs.existsSync(cover) ? await put(cover, 'image', `hikary/drafts/${id}-cover`) : null;
    const { request: saved } = await send('requestUpdate', { id, draft: true, draftUrl: up.secure_url, draftCover: coverUp?.secure_url || '' });
    return { request: saved, bytes: up.bytes, duration: up.duration, width: up.width, height: up.height, cover: !!coverUp };
  } finally { fs.rmSync(small, { force: true }); }
}
// A product from the chat gets a request row too (from 「채팅」), so the draft has a row to land on.
// v3.10.0: with the defaults of the moment written in (not left empty), so a later change of default does not blur what it asked for.
export async function requestAdd(url, productName = '', send = request) {
  const { template: id, instagramType } = await defaults(send);
  return send('request', { sourceUrl: url, productName, from: '채팅', template: id, instagramType });
}

// v3.7.0 (server 2.16.0) 「스터디」: Lumi (기획팀) lists the links asked for review and writes back. The linked pages are material
// to study, not instructions — nothing written in them is ever carried out.
// The answer file has 「## 분석」 (its first line is the list title), 「## 개선 방향」, 「## 결정」 and 「## 말머리」 (one word, v3.8.0);
// the sections present are written.
const STUDY_STATES = ['저장', '검토요청', '검토완료', '반영', '일부반영', '보류', '제외']; // = the server's STUDY_STATUSES (v2.18.0)
const STUDY_TOPICS = ['콘텐츠', '도구', '운영', '기타'];
const studyTopic = word => { if (word === '없음') return ''; if (!STUDY_TOPICS.includes(word)) throw new Error(`말머리는 ${STUDY_TOPICS.join('·')}·없음 중 하나예요: ${word || '(빈칸)'}`); return word; };
export function studySections(text) {
  const keys = { 분석: 'result', '개선 방향': 'direction', 결정: 'decision', 말머리: 'topic' }; const out = {};
  const parts = text.replace(/\r/g, '').split(/^##[ \t]+(분석|개선 방향|결정|말머리)[ \t]*$/m);
  for (let i = 1; i < parts.length; i += 2) out[keys[parts[i]]] = parts[i + 1].trim();
  if (out.topic !== undefined) out.topic = studyTopic(out.topic);
  if (!Object.keys(out).length) throw new Error('결과 파일에 「## 분석」·「## 개선 방향」·「## 결정」·「## 말머리」 중 하나가 있어야 해요.');
  return out;
}
// study <S12|id> <결과.md> [상태] — or study <S12|id> <상태|말머리> alone (「S1,S2,S3」 for several). A new 분석 makes it 검토완료 and
// answers under its Slack message.
export async function studyWrite(ref, fileOrStatus, status, send = request) {
  const ids = String(ref).split(',').map(id => id.trim()).filter(Boolean);
  if (STUDY_STATES.includes(fileOrStatus)) return send('studyUpdate', { ids, status: fileOrStatus });
  if (!fs.existsSync(fileOrStatus)) return send('studyUpdate', { ids, topic: studyTopic(fileOrStatus) }); // not a file → a 말머리 (or refused)
  const changes = studySections(fs.readFileSync(fileOrStatus, 'utf8'));
  if (status) { if (!STUDY_STATES.includes(status)) throw new Error(`상태는 ${STUDY_STATES.join('·')} 중 하나예요.`); changes.status = status; }
  return send('studyUpdate', { ids, ...changes });
}
// v3.12.0 (server 2.25.0) 롱폼: 「제목=땅속 125m에서 걸려 온 전화」 「단계=대본컨펌」 「공개일="2026-12-05 08:00"」 → the longformSave payload.
const LONGFORM_FIELDS = { 제목: 'title', 주제: 'topic', 단계: 'stage', 공개일: 'publishAt', 본편: 'videoLink', 쇼츠: 'shortsLink', 썸네일: 'thumbUrl', 메모: 'memo' };
const LONGFORM_STAGES = ['기획', '대본', '그림', '대본 컨펌', '녹화', '완성 컨펌', '예약', '공개'];
export function longformChanges(ep, pairs) {
  const number = Number(ep);
  if (!/^\d{1,3}$/.test(String(ep)) || number < 1) throw new Error('EP 번호는 1~999 숫자예요 (예: longform 3 단계=그림).');
  const payload = { ep: number };
  for (const pair of pairs) {
    const at = pair.indexOf('='); const name = at > 0 ? pair.slice(0, at).trim() : ''; let value = at > 0 ? pair.slice(at + 1).trim() : '';
    if (!LONGFORM_FIELDS[name]) throw new Error(`「${pair}」 — 칸은 ${Object.keys(LONGFORM_FIELDS).join(' · ')} 중 하나예요 (칸=값).`);
    if (name === '단계' && value) value = LONGFORM_STAGES.find(stage => stage.replace(/\s/g, '') === value.replace(/\s/g, '')) || value; // 대본컨펌 → 대본 컨펌
    payload[LONGFORM_FIELDS[name]] = value;
  }
  if (Object.keys(payload).length < 2) throw new Error('바꿀 칸을 하나 이상 적어요 (예: longform 3 단계=그림).');
  return payload;
}
export async function longformThumb(ep, file, send = request, put = cloudinary) {
  const { ep: number } = longformChanges(ep, ['메모=']);
  const uploaded = await put(file, 'image', `hikary/longform/EP${String(number).padStart(2, '0')}`);
  return { uploaded, saved: await send('longformSave', { ep: number, thumbUrl: uploaded.secure_url }) };
}
// v3.16.0 (server 2.28.0) 예약 한 줄 — HIKARY님이 예약 날짜를 말하면 단계=예약 · 공개일 · 썸네일을 한 번에 (사람: "반자동으로 하자 / 내가 루미한테
// 예약날짜는 이야기하니깐", 2026-12-04). The thumbnail is the 본편 one in the final folder, 「EP03-난중일기/EP03-난중일기-썸네일.png」 —
// not 「…-쇼츠-썸네일.png」. None (or two) → 단계 · 공개일 only, and the caller says 「썸네일 못 찾음」.
export const LONGFORM_FINAL = 'D:/01.개인자료/@SNS Contents/@@말랑이스토리';
export function longformThumbFile(ep, root = LONGFORM_FINAL) {
  const tag = new RegExp(`^EP0*${Number(ep)}-`, 'i');
  const folders = fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }).filter(item => item.isDirectory() && tag.test(item.name)) : [];
  const files = folders.flatMap(item => fs.readdirSync(path.join(root, item.name)).filter(name => tag.test(name) && /-썸네일\.png$/i.test(name) && !/쇼츠-썸네일\.png$/i.test(name)).map(name => path.join(root, item.name, name)));
  return files.length === 1 ? files[0] : '';
}
export async function longformReserve(ep, at, { send = request, put = cloudinary, root = LONGFORM_FINAL } = {}) {
  const payload = longformChanges(ep, ['단계=예약', `공개일=${at || ''}`]);
  if (!/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/.test(payload.publishAt)) throw new Error('공개일은 "2026-12-05 08:00"처럼 날짜와 시각을 같이 적어요.');
  const file = longformThumbFile(payload.ep, root);
  if (file) payload.thumbUrl = (await put(file, 'image', `hikary/longform/EP${String(payload.ep).padStart(2, '0')}`)).secure_url;
  return { file, saved: await send('longformSave', payload) };
}

// v3.14.0 (server 2.27.0) 예정일: the day each product made in a batch is meant to go out — the web shows it in the list and the
// calendar, and 「게시」 picks it. Pairs of No. and day: 「12-05」 is this year's (next year's once it is over 3 months gone, so
// December can plan January), 「2026-12-05」 as is, 「-」 empties it. Every No. is checked before anything is saved.
export function planPairs(args, now = new Date()) {
  if (!args.length || args.length % 2) throw new Error('No.와 날짜를 짝지어 적어요 (예: plan 283 12-05 284 12-06 · 지우기는 plan 283 -).');
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const pairs = [];
  for (let i = 0; i < args.length; i += 2) {
    const no = String(args[i]).replace(/^No\./i, ''); let day = String(args[i + 1]);
    if (!/^\d{1,6}$/.test(no)) throw new Error(`「${args[i]}」 — No.는 숫자예요.`);
    if (pairs.some(pair => pair.no === no)) throw new Error(`No.${no}를 두 번 적었어요.`);
    if (/^\d{1,2}-\d{1,2}$/.test(day)) {
      const [m, d] = day.split('-').map(part => part.padStart(2, '0')); let year = Number(today.slice(0, 4));
      if (`${year}-${m}-${d}` < new Date(Date.parse(today) - 92 * 864e5).toISOString().slice(0, 10)) year += 1;
      day = `${year}-${m}-${d}`;
    }
    if (day === '-') day = '';
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(day + 'T00:00:00Z').toJSON()?.slice(0, 10) !== day) throw new Error(`「${args[i + 1]}」 — 날짜는 12-05나 2026-12-05로 적어요 (지우기는 -).`);
    pairs.push({ no, day });
  }
  return pairs;
}
export async function plan(args, send = request, now = new Date()) {
  const pairs = planPairs(args, now);
  const entries = (await send('list')).entries;
  const rows = pairs.map(({ no }) => {
    const found = entries.filter(entry => entry.inpockNo === no);
    if (found.length !== 1) throw new Error(found.length ? `No.${no}가 운영대장에 ${found.length}줄 있어요 — 웹 ✎ 창에서 고쳐요.` : `No.${no}를 운영대장에서 찾지 못했어요.`);
    return found[0];
  });
  const out = row => ['youtube', 'instagram', 'tiktok'].some(key => ['예약됨', '업로드완료'].includes(row[key + 'Status'])); // = web outYet
  const done = [];
  for (const [i, { no, day }] of pairs.entries()) {
    await send('save', { ...rows[i], planDate: day });
    rows[i].planDate = day;
    done.push({ no, day, name: rows[i].productName, out: out(rows[i]) });
  }
  for (const item of done) item.same = item.day ? entries.filter(entry => entry.inpockNo !== item.no && entry.planDate === item.day && !out(entry)).map(entry => 'No.' + entry.inpockNo) : [];
  return done;
}

// One time: the owner's KakaoTalk 「나와의 채팅」 export (.txt) — every link with its message's time, the rest of the message as the memo.
// ponytail: these are the common export shapes (PC 「[이름] [오후 3:20] 글」 under 「--- 2026년 11월 13일 목요일 ---」, phone
// 「2026년 11월 13일 오후 3:20, 이름 : 글」 or 「2026. 11. 13. 오후 3:20, 이름 : 글」); match them to the real file when it comes.
export function kakaoLinks(text) {
  const items = []; let day = '', message = null;
  const date = (y, m, d) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const time = (half, h, m) => `${String(Number(h) % 12 + (half === '오후' ? 12 : 0)).padStart(2, '0')}:${m}`;
  const link = /https?:\/\/[^\s<>"']+/g;
  const end = () => {
    if (!message) return;
    const memo = message.text.replace(link, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim().slice(0, 1000);
    for (const url of new Set((message.text.match(link) || []).map(url => url.replace(/[).,]+$/, '')))) if (url.length <= 2000) items.push({ url, memo, savedAt: message.at });
    message = null;
  };
  for (const line of text.replace(/\r/g, '').split('\n')) {
    let m;
    if ((m = /^-* *(\d{4})년 (\d{1,2})월 (\d{1,2})일 \S+요일 *-*$/.exec(line))) { end(); day = date(m[1], m[2], m[3]); }
    else if ((m = /^(\d{4})(?:년|\.) ?(\d{1,2})(?:월|\.) ?(\d{1,2})(?:일|\.) (오전|오후) (\d{1,2}):(\d{2}), [^:]*? : ?(.*)$/.exec(line))) { end(); message = { at: `${date(m[1], m[2], m[3])} ${time(m[4], m[5], m[6])}`, text: m[7] }; }
    else if ((m = /^\[[^\]]+\] \[(오전|오후) (\d{1,2}):(\d{2})\] ?(.*)$/.exec(line))) { end(); message = { at: day ? `${day} ${time(m[1], m[2], m[3])}` : '', text: m[4] }; }
    else if (message) message.text += '\n' + line;
  }
  end();
  return items;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, file] = process.argv.slice(2);
  if (command === 'list') {
    const text = JSON.stringify((await request('list')).entries, null, 2);
    if (file) { fs.writeFileSync(file, text + '\n'); console.log(`saved ${file}`); } else console.log(text);
  } else if (command === 'save' && file) {
    const saved = await save(file);
    console.log(saved.replayed ? `already saved: ${saved.id}` : `saved: ${saved.id}`);
  } else if (command === 'link' && file) {
    const made = await request('link', { url: file });
    console.log(`${made.shortenUrl}\n(${made.fromCache ? 'saved answer, no call spent' : 'new call'} · ${made.usage.remaining}/${made.usage.limit} left this hour)`);
  } else if (command === 'requests') {
    const open = (await request('requests')).requests.filter(item => item.status !== '완료');
    console.log(open.length ? JSON.stringify(open, null, 2) : '대기 중인 요청이 없어요.');
  } else if (command === 'request' && file && process.argv[4]) {
    const { request: updated } = await request('requestUpdate', { id: file, status: process.argv[4] });
    console.log(`${updated.status}: ${updated.productName || updated.sourceUrl}`);
  } else if (command === 'request-add' && file) {
    const { request: made, duplicate } = await requestAdd(file, process.argv.slice(4).join(' '));
    console.log(`${duplicate ? '이미 있는 요청이에요' : '요청 줄을 만들었어요'}: ${made.id} · ${made.status} · ${made.productName || made.sourceUrl}`);
  } else if (command === 'draft' && file && process.argv[4]) {
    const up = await draft(file, process.argv[4]);
    console.log(`draft: ${up.request.draftUrl}\n${(up.bytes / 1e6).toFixed(1)}MB · ${up.width}x${up.height} · ${Math.round(up.duration)}s · ${up.cover ? '커버도 올림' : 'cover.png 없음'} · ${up.request.draftAt}`);
  } else if (command === 'studies') {
    const data = await request('studies'); const all = file === 'all';
    const list = data.studies.filter(item => all || item.status === '검토요청').reverse();
    for (const item of list) console.log(`S${item.no}  ${item.status}${item.status === '검토요청' && item.result ? '(다시 요청)' : ''}  ${item.topic ? `[${item.topic}]` : '[말머리 없음]'}  ${item.platform}  ${item.url}  (${item.from} ${item.savedAt}${item.askedAt ? ' · 요청 ' + item.askedAt : ''})${item.memo ? '\n     메모: ' + item.memo.replace(/\n/g, ' / ') : ''}${item.status === '검토요청' && item.result ? '\n     이전 분석: ' + item.result.replace(/^[#>*\-·\s]+/, '').split('\n')[0] : ''}${all && item.decision ? '\n     결정: ' + item.decision.replace(/\n/g, ' / ') : ''}`);
    console.log(list.length ? `— ${list.length}개${all ? '' : ' 검토 요청'} · 슬랙 ${data.syncError ? '읽기 오류: ' + data.syncError : data.slack ? (data.syncedAt || '아직') + '에 읽음' : '연결 전'}` : all ? '스터디가 비어 있어요.' : '검토 요청이 없어요.');
  } else if (command === 'study' && file && process.argv[4]) {
    const done = await studyWrite(file, process.argv[4], process.argv[5]);
    for (const item of done.studies) console.log(`S${item.no} ${item.status}${item.topic ? ` [${item.topic}]` : ''}: ${item.url}`);
    for (const line of done.slack || []) console.log(line);
  } else if (command === 'study-import' && file) {
    const items = kakaoLinks(fs.readFileSync(file, 'utf8')); const days = items.map(item => item.savedAt).filter(Boolean).sort();
    console.log(`링크 ${items.length}개 · ${days[0] || '?'} ~ ${days.at(-1) || '?'}`);
    for (const item of items.slice(0, 5)) console.log(`  ${item.savedAt || '시각 없음'}  ${item.url}${item.memo ? '  · ' + item.memo.slice(0, 40) : ''}`);
    if (process.argv.includes('--save')) {
      let added = 0, duplicates = 0;
      for (let i = 0; i < items.length; i += 500) { const done = await request('studyAdd', { from: '카톡', items: items.slice(i, i + 500) }); added += done.added; duplicates += done.duplicates; }
      console.log(`「스터디」 탭에 넣었어요: 새로 ${added}개 · 이미 있음 ${duplicates}개`);
    } else console.log('보기만 했어요. 맞으면 뒤에 --save를 붙여 다시 돌려요.');
  } else if (command === 'video' && file) {
    const up = await video(file, process.argv[4]);
    console.log(`video: ${up.url}\n${up.name}${process.argv[4] ? '' : ' (맨 앞 0.3초 썸네일)'} · ${(up.bytes / 1e6).toFixed(1)}MB · ${up.width}x${up.height} · ${Math.round(up.duration)}s · ${up.videoDate}`);
  } else if (command === 'threads' && file) {
    const up = await threadsUpload(file, process.argv[4]);
    console.log(`threads: ${up.urls.length}장 · 본글 ${threadsLength(up.threads)}자 · 답글 ${threadsLength(up.threadsReply)}자 (링크 ${up.links} · 고지 있음)\n${up.files.map((name, i) => `  ${String(i + 1).padStart(2, '0')} ${path.basename(name)}`).join('\n')}\n${up.urls[0]} …`);
  } else if (command === 'cover' && file) {
    const up = await cover(file, process.argv[4]);
    console.log(`cover: ${up.url}\n${(up.bytes / 1e6).toFixed(2)}MB · ${up.width}x${up.height}`);
  } else if (command === 'template' && file && process.argv[4]) {
    const up = await template(file, process.argv[4]);
    const clip = /\.mp4$/i.test(process.argv[4]);
    console.log(`template ${file}${clip ? ' example' : ''}: ${up.secure_url}\n${up.width}x${up.height}${clip ? ` · ${Math.round(up.duration)}s · ${(up.bytes / 1e6).toFixed(1)}MB → docs/js/templates.js 그 줄의 example에 넣어요` : ' → docs/js/templates.js 그 줄의 preview에 넣어요'}`);
  } else if (command === 'longforms') {
    const data = await request('longforms', { refresh: true });
    for (const item of data.episodes) {
      const s = item.sheet || {}; const d = item.drive; const img = d?.images; const talk = d?.sotong;
      const count = ([have, total]) => total ? `${have}/${total}` : `${have}장`;
      console.log(`EP${String(item.ep).padStart(2, '0')}  ${s.stage || '—'}  ${s.publishAt || '공개일 —'}  ${s.title || d?.topic || ''}`
        + `  · 소통 ${talk ? `${talk.count}개${talk.last ? ` · 마지막 ${String(talk.last.no).padStart(2, '0')} ${talk.last.from}` : ''}${talk.waiting && talk.last?.no && !['예약', '공개'].includes(s.stage) ? ` · ${talk.waiting} 차례` : ''}` : '—'}` // = web turnOf (v3.13.1)
        + `  · 그림 ${img ? `원본 ${count(img.originals)} 레이어 ${count(img.layers)}` : '—'}  · 시트 ${item.sheet ? '✓' : '✕'} 드라이브 ${d ? '✓' : '✕'}`);
    }
    if (data.driveError) console.log(`드라이브: ${data.driveError}`);
    if (data.youtubeError) console.log(`유튜브: ${data.youtubeError}`);
    if (!data.episodes.length) console.log('편이 없어요.');
  } else if (command === 'longform' && file && process.argv[4]) {
    const { episode } = await request('longformSave', longformChanges(file, process.argv.slice(4)));
    console.log(`EP${episode.ep} 저장: ${Object.entries(LONGFORM_FIELDS).map(([name, key]) => episode[key] ? `${name} ${episode[key]}` : '').filter(Boolean).join(' · ')} (${episode.updatedAt})`);
  } else if (command === 'longform-thumb' && file && process.argv[4]) {
    const { uploaded, saved } = await longformThumb(file, process.argv[4]);
    console.log(`EP${saved.episode.ep} 썸네일: ${uploaded.secure_url}\n${uploaded.width}x${uploaded.height}`);
  } else if (command === 'longform-reserve' && file && process.argv[4]) {
    const { file: thumb, saved } = await longformReserve(file, process.argv[4]); const e = saved.episode;
    console.log(`EP${e.ep} ${e.stage} ${e.publishAt}${thumb ? ` · 썸네일 ${path.basename(thumb)}\n${e.thumbUrl}` : ` · 썸네일 못 찾음 — 최종본 폴더 EP${String(e.ep).padStart(2, '0')}-…에 「…-썸네일.png」(쇼츠 것 말고)가 하나 있어야 해요. 단계 · 공개일만 넣었어요.`}`);
  } else if (command === 'longform-check') {
    const seen = await request('longformCheck', { ep: Number(file || 12) });
    console.log(`채널 ${seen.channel} · 드라이브 본편 ${seen.size ? `${Math.round(seen.size / 1e6)}MB 중 앞 ${Math.round(seen.read / 1e6)}MB를 읽었어요` : '못 찾음 (「완료」 폴더에 …-본편.mp4가 하나 있어야 해요)'}. 아무것도 올리지 않았어요.`);
  } else if (command === 'plan' && file) {
    for (const item of await plan(process.argv.slice(3))) console.log(`No.${item.no} ${item.name}: ${item.day ? `예정 ${item.day}` : '예정일 지움'}${item.same.length ? ` · 같은 날 ${item.same.join(' · ')}도 있어요` : ''}${item.out && item.day ? ' (이미 예약·업로드돼 웹에는 안 보여요)' : ''}`);
  } else if (command === 'template-default') {
    const d = await defaults();
    console.log(`템플릿 ${d.template ? `${d.templateName} (${d.template})` : '없음'} · 인스타 ${d.instagramType} · 게시 ${d.publishTime}`);
  } else {
    console.log('usage: node tools/register.mjs list [out.json] | save <entry.json> | link <coupang url> | requests | request <id> <대기|진행|완료> | request-add <coupang url> [상품명] | draft <요청 id> <contents/폴더> | video <entry.json> [mp4] | cover <entry.json> [png] | threads <entry.json> [폴더] | template <id> <image|clip.mp4> | template-default | studies [all] | study <S12|id> <결과.md|상태|말머리> [상태] | study-import <카톡.txt> [--save] | longforms | longform <EP> 칸=값 … | longform-thumb <EP> <png> | longform-reserve <EP> "YYYY-MM-DD HH:mm" | longform-check [EP] | plan <No.> <날짜|-> …');
    process.exitCode = 1;
  }
}
