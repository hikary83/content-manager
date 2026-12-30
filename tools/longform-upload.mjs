// 말랑이 스토리: puts one EP's 본편 and 세로 쇼츠 on YouTube from this PC — private, opened by YouTube itself at the time given.
//   node tools/longform-upload.mjs 13 "2027-01-09 08:00"         shows what would go up (nothing is sent)
//   node tools/longform-upload.mjs 13 "2027-01-09 08:00" --go    uploads · thumbnails · longform-reserve. Stopped half way? Same line again.
//   node tools/longform-upload.mjs login [받은 client JSON]       once, with HIKARY님: the owner allows 말랑이 스토리 in the browser
//   node tools/longform-upload.mjs key                           that key → the clipboard, for the server's script property YOUTUBE_MALANG
// From the final folder EP13-…: …-본편.mp4 · …-쇼츠.mp4 · …-썸네일.png · …-쇼츠-썸네일.png · upload.json
//   { "title": "", "description": "", "tags": [""], "shorts": { "title": "", "description": "", "tags": [""] } }
// By hand as before: 최종 화면 · 카드 · 댓글 고정 · 쇼츠 「관련 동영상」.
//
// From the PC, not the server: the files (79~322 MB) are already here, and 말랑이 스토리 is another channel than the one the server is
// allowed for (backend/Youtube.js, HikaryVibe). The client, the refresh token and the upload state live in ~/.hikary-youtube — this
// repository is public. None of them, nor an upload address, is ever printed.
//
// Never the same video twice: one resumable session makes one video at most. Its address is written to EP13.json before the first byte;
// a later run asks that session what it has before anything else. No session on file: the channel's own list is looked at first, so
// another PC or a hand upload is noticed too.
// Docs read 2026-12-30: developers.google.com/identity/protocols/oauth2/native-app, developers.google.com/youtube/v3 (videos,
// videos/insert, thumbnails/set, guides/using_resumable_upload_protocol).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { LONGFORM_FINAL, longformReserve } from './register.mjs';

const CHANNEL = 'UCF0h5zdcpsJAx7m4wITKscA'; // 말랑이 스토리 (@hikary_story)
const UP_BY_HAND = 12; // EP01–12 went up in YouTube Studio
const HOME = path.join(os.homedir(), '.hikary-youtube');
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const API = 'https://www.googleapis.com/youtube/v3/', UPLOADS = 'https://www.googleapis.com/upload/youtube/v3/';
const CHUNK = 32 * 1024 * 1024; // a multiple of 256 KB; a break costs one part, and each part says how far it is
const LEAD_MS = 30 * 60e3; // YouTube opens a video at once when publishAt is past, so the upload itself needs room

const sleep = ms => new Promise(done => setTimeout(done, ms));
const again = message => Object.assign(new Error(message), { again: true }); // worth another try
const tagOf = ep => `EP${String(ep).padStart(2, '0')}`;
function readJson(file) { // no file = null; a broken one stops everything — taken for empty, it would forget an upload
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error(`${path.basename(file)}을 읽지 못했어요 (JSON 모양이 깨졌어요).`); }
}
function writeJson(file, data) { // whole or not at all
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.new', JSON.stringify(data, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(file + '.new', file);
}

// ── What goes up: checked whole before anything is sent.
// YouTube counts a tag with a space as if in quotation marks (+2) and one separator between tags; 500 in all.
export const tagsLength = tags => tags.reduce((sum, tag) => sum + tag.length + (/\s/.test(tag) ? 2 : 0), Math.max(tags.length - 1, 0));
function snippet(card, name) {
  const { title, description, tags } = card || {};
  if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim() || !Array.isArray(tags) || !tags.length || tags.some(tag => typeof tag !== 'string' || !tag.trim()))
    throw new Error(`upload.json의 ${name} title · description · tags를 채워 주세요 (tags는 ["말랑이 스토리", …]).`);
  if (title.length > 100) throw new Error(`${name} 제목이 100자를 넘어요 (${title.length}자).`);
  if (description.length > 5000) throw new Error(`${name} 설명이 5,000자를 넘어요 (${description.length}자).`);
  if (/[<>]/.test(title + description)) throw new Error(`${name} 제목 · 설명에는 < > 를 쓸 수 없어요.`);
  if (tagsLength(tags) > 500) throw new Error(`${name} 태그가 모두 500자를 넘어요 (${tagsLength(tags)}자).`);
  return { title: title.trim(), description: description.trim(), tags: tags.map(tag => tag.trim()), categoryId: '27', defaultLanguage: 'ko', defaultAudioLanguage: 'ko' }; // 27 = 교육
}
export function prepare(ep, at, { root = LONGFORM_FINAL, now = Date.now() } = {}) {
  if (!/^\d{1,3}$/.test(ep || '') || Number(ep) < 1) throw new Error('편 번호는 숫자예요 (예: 13).');
  ep = Number(ep); const tag = tagOf(ep);
  if (ep <= UP_BY_HAND) throw new Error(`${tag}: 이미 유튜브에 올라가 있어요 (EP01~EP${UP_BY_HAND}). 다시 올리지 않아요.`);
  const time = new Date(`${String(at).replace(' ', 'T')}:00+09:00`);
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(at || '') || isNaN(time) || time.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) !== at) throw new Error('공개일은 "2027-01-09 08:00"처럼 날짜와 시각을 같이 적어요.');
  if (time.getTime() < now + LEAD_MS) throw new Error(`공개 시각 ${at}이 지났거나 30분도 안 남았어요. 지난 시각으로 올리면 바로 공개돼서 멈췄어요.`);
  const folders = fs.readdirSync(root, { withFileTypes: true }).filter(item => item.isDirectory() && new RegExp(`^EP0*${ep}-`, 'i').test(item.name));
  if (folders.length !== 1) throw new Error(`${root}에 ${tag}-… 폴더가 ${folders.length}개예요. 하나여야 해요.`);
  const folder = path.join(root, folders[0].name), names = fs.readdirSync(folder);
  const one = (ending, not) => {
    const found = names.filter(name => name.endsWith(ending) && !(not && name.endsWith(not)));
    if (found.length !== 1) throw new Error(`${folders[0].name}에 「…${ending}」이 ${found.length}개예요. 하나여야 해요.`);
    const file = path.join(folder, found[0]); if (!fs.statSync(file).size) throw new Error(`${found[0]}이 빈 파일이에요.`);
    return file;
  };
  const card = readJson(path.join(folder, 'upload.json')); if (!card) throw new Error(`${folders[0].name}에 upload.json이 없어요.`);
  const status = { privacyStatus: 'private', publishAt: time.toISOString(), selfDeclaredMadeForKids: false, containsSyntheticMedia: false }; // 아동용 아님 · AI 사용 「아니요」
  const parts = [
    { key: 'main', name: '본편', video: one('-본편.mp4'), thumb: one('-썸네일.png', '-쇼츠-썸네일.png'), body: { snippet: snippet(card, '본편'), status } },
    { key: 'shorts', name: '쇼츠', video: one('-쇼츠.mp4'), thumb: one('-쇼츠-썸네일.png'), body: { snippet: snippet(card.shorts, '쇼츠'), status } }];
  if (parts[0].body.snippet.title === parts[1].body.snippet.title) throw new Error('본편과 쇼츠 제목이 똑같아요. 서로 구별되게 다르게 적어 주세요.');
  return { ep, tag, at, folder, parts };
}

// ── Google: the sign-in and the calls.
async function tokens(client, fields, fetcher) {
  let response; try { response = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret || '', ...fields }), signal: AbortSignal.timeout(60e3) }); }
  catch { throw again('구글에 연결하지 못했어요.'); }
  const body = await response.json().catch(() => ({}));
  if (response.ok && body.access_token) return body;
  if (body.error === 'invalid_grant') throw new Error('유튜브 허용이 끊겼어요. login을 다시 해 주세요.');
  throw response.status >= 500 ? again('구글 로그인 서버가 답하지 않았어요.') : new Error(`구글이 로그인을 받지 않았어요 (${body.error || response.status}).`);
}
async function refusal(response) {
  const google = (await response.json().catch(() => ({}))).error || {}; const reason = google.errors?.[0]?.reason || '';
  const message = `유튜브 오류: ${String(google.message || 'HTTP ' + response.status).replace(/<[^>]*>/g, '').slice(0, 200)}${reason ? ` (${reason})` : ''}`;
  return Object.assign(response.status >= 500 ? again(message) : new Error(message), { status: response.status });
}
function connect({ home = HOME, fetcher = fetch, access = null } = {}) {
  const call = async (url, { headers, ...options } = {}) => {
    if (!access || access.until < Date.now()) {
      const client = readJson(path.join(home, 'client.json'))?.installed, saved = readJson(path.join(home, 'token.json'));
      if (!client || !saved?.refresh_token) throw new Error('유튜브 허용이 아직 없어요. 먼저: node tools/longform-upload.mjs login');
      const fresh = await tokens(client, { grant_type: 'refresh_token', refresh_token: saved.refresh_token }, fetcher);
      access = { token: fresh.access_token, until: Date.now() + (fresh.expires_in - 300) * 1000 };
    }
    try { return await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(15 * 60e3), ...options, headers: { ...headers, Authorization: 'Bearer ' + access.token } }); } // 308 is an answer here
    catch { throw again('유튜브와 연결이 끊겼어요.'); } // the reason may hold the address
  };
  const get = async query => { const response = await call(API + query); if (!response.ok) throw await refusal(response); return (await response.json()).items || []; };
  return {
    call, get,
    async channel() { // throws unless the token is 말랑이 스토리's
      const mine = (await get('channels?part=snippet&mine=true'))[0];
      if (mine?.id !== CHANNEL) throw new Error(`허용한 채널이 「말랑이 스토리」가 아니에요 (${mine?.snippet?.title || '채널 없음'}). 아무것도 올리지 않았어요. login을 다시 해서 「말랑이 스토리」를 골라 주세요.`);
    },
    // The newest 50 uploads, private and scheduled ones too: [{ id, title, hidden }].
    async uploads() { return (await get(`playlistItems?part=snippet,status&maxResults=50&playlistId=UU${CHANNEL.slice(2)}`)).map(item => ({ id: item.snippet.resourceId.videoId, title: item.snippet.title, hidden: item.status?.privacyStatus !== 'public' })); }
  };
}

// The browser window where the owner picks the channel. The answer comes back to this PC only (127.0.0.1, one-time state, PKCE).
const openBrowser = url => execFile('rundll32', ['url.dll,FileProtocolHandler', url], () => {}); // no shell: the address has & in it
export async function login(file, { home = HOME, fetcher = fetch, open = openBrowser, wait = 10 * 60e3 } = {}) {
  if (file) { // the downloaded client JSON moves out of the desktop
    const given = readJson(file); if (!given?.installed?.client_id) throw new Error('이 자리에 「데스크톱 앱」 클라이언트 JSON이 없어요. 경로와 앱 종류를 봐 주세요.');
    writeJson(path.join(home, 'client.json'), given); fs.rmSync(file);
  }
  const client = readJson(path.join(home, 'client.json'))?.installed; if (!client) throw new Error('클라이언트 JSON이 없어요: node tools/longform-upload.mjs login <받은 JSON>');
  const state = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
  // Not port 0: this PC hands out 1024–15000, and browsers refuse some of those (6000, 6665, …) — the answer would never arrive.
  const server = http.createServer(); await new Promise((done, fail) => server.once('error', fail).listen(randomInt(49152, 65536), '127.0.0.1', done));
  const redirect = `http://127.0.0.1:${server.address().port}`; let timer;
  try {
    return await new Promise((done, fail) => {
      timer = setTimeout(() => fail(new Error('10분 안에 허용이 끝나지 않아 닫았어요. login을 다시 해 주세요.')), wait);
      server.on('request', async (request, response) => {
        const query = new URL(request.url, redirect).searchParams;
        if (query.get('state') !== state) { response.writeHead(404).end(); return; } // favicon, or not our answer
        const say = text => response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(`<meta charset="utf-8"><body style="font:20px sans-serif;padding:60px">${text.replace(/[&<]/g, ch => `&#${ch.charCodeAt(0)};`)}`);
        try {
          if (!query.get('code')) throw new Error(`허용하지 않고 닫혔어요 (${query.get('error') || '이유 없음'}).`);
          const got = await tokens(client, { grant_type: 'authorization_code', code: query.get('code'), code_verifier: verifier, redirect_uri: redirect }, fetcher);
          if (SCOPES.some(scope => !String(got.scope).split(' ').includes(scope))) throw new Error('유튜브 권한 두 줄을 모두 체크해야 해요. login을 다시 해 주세요.');
          if (!got.refresh_token) throw new Error('구글이 오래 쓰는 허용을 주지 않았어요. login을 다시 해 주세요.');
          const youtube = connect({ home, fetcher, access: { token: got.access_token, until: Date.now() + 300e3 } });
          await youtube.channel(); // another channel: nothing is kept
          const uploads = await youtube.uploads();
          writeJson(path.join(home, 'token.json'), { refresh_token: got.refresh_token });
          say('✅ 말랑이 스토리로 연결됐어요. 이 창은 닫으셔도 돼요.'); done(uploads);
        } catch (error) { say('❌ ' + error.message); fail(error); }
      });
      open('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: client.client_id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '), state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', access_type: 'offline', prompt: 'select_account consent' }));
    });
  } finally { clearTimeout(timer); server.close(); setTimeout(() => server.closeAllConnections(), 1000).unref(); } // Chrome keeps a spare connection open
}

// The key for the server (backend/LongformUpload.js): one line on the clipboard, never on the screen or in a command line — the text goes in
// through stdin, and the three marks keep it out of Win+V history and off other PCs. Cleared after Enter (or 5 minutes) if it is still ours.
const FORMS = 'Add-Type -AssemblyName System.Windows.Forms; $text = [Console]::In.ReadToEnd(); ';
const CLIPBOARD = {
  put: FORMS + `$data = New-Object Windows.Forms.DataObject; $data.SetText($text); foreach ($mark in 'ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard') { $data.SetData($mark, (New-Object IO.MemoryStream(, [byte[]](0, 0, 0, 0)))) }; [Windows.Forms.Clipboard]::SetDataObject($data, $true)`,
  clear: FORMS + 'if ([Windows.Forms.Clipboard]::GetText() -ceq $text) { [Windows.Forms.Clipboard]::Clear() }'
};
export function clipboard(what, text) {
  try { execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', "$ErrorActionPreference = 'Stop'; " + CLIPBOARD[what]], { input: text, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }); }
  catch { throw new Error(what === 'put' ? '클립보드에 담지 못했어요. 다시 해 주세요.' : '클립보드를 비우지 못했어요. 아무 글자나 복사해서 지워 주세요.'); }
}
async function pressed() { // Enter, Ctrl+C, the window closed or 5 minutes — each of them clears
  let timer;
  try { await Promise.race([once(process.stdin, 'data'), once(process, 'SIGINT'), once(process, 'SIGHUP'), new Promise(done => { timer = setTimeout(done, 5 * 60e3); })]); }
  finally { clearTimeout(timer); process.stdin.pause(); }
}
export async function key({ home = HOME, fetcher = fetch, clip = clipboard, open = openBrowser, clasp = fileURLToPath(new URL('../.clasp.json', import.meta.url)), wait = pressed, log = console.log } = {}) {
  await connect({ home, fetcher }).channel(); // the right channel, and the key still works
  const client = readJson(path.join(home, 'client.json')).installed, line = JSON.stringify({ client_id: client.client_id, client_secret: client.client_secret, refresh_token: readJson(path.join(home, 'token.json')).refresh_token });
  try {
    clip('put', line); const script = readJson(clasp)?.scriptId; if (script) open(`https://script.google.com/home/projects/${script}/settings`); // two projects look alike: open the right one
    log(`말랑이 스토리 열쇠를 클립보드에 담았어요 (값은 화면에 안 보여요).\n1. ${script ? '방금 열린 「프로젝트 설정」(개인 계정)' : '지금 쓰는 서버의 Apps Script 「프로젝트 설정」'} 맨 아래 「스크립트 속성」에 PUBLISH_CODE가 보이면 맞아요 → 「스크립트 속성 수정」 → 「스크립트 속성 추가」\n2. 속성 칸에 YOUTUBE_MALANG, 값 칸에 Ctrl+V → 「스크립트 속성 저장」\n3. 저장했으면 여기서 Enter (5분이 지나면 저절로 비워요)`);
    await wait();
  } finally { clip('clear', line); }
  log('클립보드를 비웠어요.');
}

// ── The upload. EP13.json: { at, main: { uri, key } while going up → { id, thumb }, shorts: the same }.
async function sendVideo(part, job, { youtube, save, pause, log }) {
  const blob = await fs.openAsBlob(part.video), size = blob.size, body = JSON.stringify(part.body);
  const key = createHash('sha256').update(`${body} ${size} ${fs.statSync(part.video).mtimeMs}`).digest('hex');
  let from = -1, best = 0, tries = 0; // from -1 = ask the session first
  while (!job.id) {
    try {
      if (!job.uri) {
        const opened = await youtube.call(UPLOADS + 'videos?uploadType=resumable&part=snippet,status', { method: 'POST', body,
          headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size) } });
        if (!opened.ok) throw await refusal(opened);
        const uri = opened.headers.get('location') || ''; if (!/^https:\/\/[\w.-]+\.googleapis\.com\//.test(uri)) throw again('유튜브가 올릴 주소를 주지 않았어요.'); // the token goes there
        job.uri = uri; job.key = key; save(); // before the first byte
        from = best = 0;
      }
      const asking = from < 0, end = Math.min(from + CHUNK, size);
      const response = await youtube.call(job.uri, { method: 'PUT', body: asking ? '' : blob.slice(from, end), headers: { 'Content-Range': asking ? `bytes */${size}` : `bytes ${from}-${end - 1}/${size}` } });
      if (response.status === 200 || response.status === 201) {
        const id = (await response.json().catch(() => ({}))).id; if (!/^[\w-]{11}$/.test(id || '')) throw again('유튜브가 영상을 받았는데 번호를 읽지 못했어요.'); // the session stays: asked again, not uploaded again
        job.id = id; delete job.uri; delete job.key; save(); log(`${part.name} 다 올렸어요: https://youtu.be/${id}`);
      } else if (response.status === 308) {
        const got = /-(\d+)$/.exec(response.headers.get('range') || ''); from = got ? Number(got[1]) + 1 : 0;
        if (job.key !== key) { delete job.uri; save(); continue; } // the text, the time or the file changed: an unfinished session is no video, so leave it
        if (from >= size) throw again('유튜브가 받은 영상을 마무리하는 중이에요.');
        if (!asking && from <= best) throw again('유튜브가 영상을 받다가 멈췄어요.');
        if (from > best) { best = from; tries = 0; log(`${part.name} ${Math.floor(from / size * 100)}%`); }
      } else if (response.status === 404 || response.status === 410) { // the session is over; if it had finished, the video is on the channel
        const twin = (await youtube.uploads()).find(video => video.title === part.body.snippet.title);
        delete job.uri; delete job.key; if (twin) job.id = twin.id; save();
        if (!twin) throw new Error('올리던 자리가 없어졌고 채널에서도 이 영상을 찾지 못했어요. 스튜디오에도 없는지 먼저 봐 주세요. 없으면'); // no second upload without someone looking
      } else throw await refusal(response);
    } catch (error) {
      if (!error.again || ++tries > 5) throw Object.assign(new Error(`${part.name}: ${error.message} 같은 명령을 다시 돌리면 이어서 해요.`), { cause: error });
      log(`${part.name}: ${error.message} 잠시 뒤 이어서 올려요 (${tries}/5)`); await pause(2 ** tries * 1000); from = -1;
    }
  }
}
export async function upload(plan, { home = HOME, fetcher = fetch, reserve = longformReserve, pause = sleep, log = console.log } = {}) {
  const file = path.join(home, plan.tag + '.json'), lock = file + '.lock'; const problems = [];
  fs.mkdirSync(home, { recursive: true });
  if (fs.existsSync(lock)) { // left by a run that is still going, or by one that was cut off
    const other = Number(fs.readFileSync(lock, 'utf8')); let alive = other > 0;
    if (alive) try { process.kill(other, 0); } catch (error) { alive = error.code === 'EPERM'; } // 0 = signal nothing, only look
    if (alive) throw new Error(`${plan.tag}: 올리는 일이 이미 돌고 있어요 (프로세스 ${other}). 끝나기를 기다려 주세요. 돌고 있지 않다면 ${lock}만 지워요.`);
    fs.rmSync(lock);
  }
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    const youtube = connect({ home, fetcher }); await youtube.channel();
    const state = readJson(file) || {}; const save = () => writeJson(file, state);
    const jobs = plan.parts.map(part => state[part.key] ||= {});
    if (jobs.some(job => job.id) && state.at !== plan.at) throw new Error(`${plan.tag}: ${state.at} 공개로 이미 올렸어요. 시각을 바꾸려면 유튜브 스튜디오에서 바꿔 주세요.`);
    state.at = plan.at;
    if (jobs.some(job => !job.id && !job.uri)) { // looked at before anything goes up
      const uploads = await youtube.uploads();
      plan.parts.forEach((part, i) => { const twin = !jobs[i].id && !jobs[i].uri && uploads.find(video => video.title === part.body.snippet.title && !jobs.some(job => job.id === video.id)); if (twin) throw new Error(`${part.name}: 제목이 똑같은 영상이 이미 채널에 있어요 (https://youtu.be/${twin.id}). 두 번 올리지 않으려고 멈췄어요.`); });
    }
    for (const [i, part] of plan.parts.entries()) if (!jobs[i].id) await sendVideo(part, jobs[i], { youtube, save, pause, log });

    try { const done = await reserve(String(plan.ep), plan.at); log(`롱폼 탭: 예약 ${plan.at}${done.file ? ' · 썸네일' : ''}`); }
    catch (error) { problems.push(`롱폼 탭에 못 적었어요 (${error.message}) — node tools/register.mjs longform-reserve ${plan.ep} "${plan.at}"`); }

    // Thumbnails (YouTube takes one for a Short only after processing), then what YouTube really has. 30 minutes at most.
    const thumbnail = async (part, job) => {
      try {
        const response = await youtube.call(`${UPLOADS}thumbnails/set?uploadType=media&videoId=${job.id}`, { method: 'POST', body: await fs.openAsBlob(part.thumb), headers: { 'Content-Type': 'image/png' } });
        if (!response.ok) throw await refusal(response);
        job.thumb = true; save(); log(`${part.name} 썸네일을 넣었어요.`);
      } catch (error) { return error; }
    };
    let videos = {}, refused = {};
    for (let round = 0; ; round++) {
      try { videos = Object.fromEntries((await youtube.get(`videos?part=snippet,status,processingDetails&id=${jobs.map(job => job.id).join(',')}`)).map(video => [video.id, video])); } catch (error) { if (!error.again) throw error; }
      for (const [i, part] of plan.parts.entries()) {
        const job = jobs[i], ready = part.key === 'main' || videos[job.id]?.processingDetails?.processingStatus === 'succeeded';
        if (!job.thumb && ready && (!refused[part.key] || refused[part.key].again)) refused[part.key] = await thumbnail(part, job);
      }
      const settled = jobs.every((job, i) => videos[job.id] && (job.thumb || (refused[plan.parts[i].key] && !refused[plan.parts[i].key].again) || ['failed', 'rejected'].includes(videos[job.id].status?.uploadStatus)));
      if (settled || round >= 60) break;
      if (!round) log('유튜브가 영상을 처리하기를 기다려요 (쇼츠 썸네일은 그 뒤에 들어가요).');
      await pause(30e3);
    }
    for (const [i, part] of plan.parts.entries()) {
      const job = jobs[i], video = videos[job.id], { status, snippet: text } = part.body;
      if (!job.thumb) problems.push(`${part.name} 썸네일이 안 들어갔어요 (${refused[part.key]?.message || '유튜브가 아직 처리하는 중이에요'}) — 같은 명령을 다시 돌리거나 스튜디오에서 넣어 주세요.`);
      if (!video) { problems.push(`${part.name}: 유튜브에서 아직 확인하지 못했어요 — 스튜디오에서 봐 주세요.`); continue; }
      const wrong = [['failed', 'rejected'].includes(video.status.uploadStatus) && `영상을 받지 않았어요: ${video.status.failureReason || video.status.rejectionReason || '이유 없음'}`,
        video.status.privacyStatus !== 'private' && `비공개가 아니에요 (${video.status.privacyStatus})`, Date.parse(video.status.publishAt || '') !== Date.parse(status.publishAt) && `공개 예약이 ${plan.at}이 아니에요`,
        video.snippet.title !== text.title && '제목이 달라요', video.status.selfDeclaredMadeForKids === true && '아동용으로 돼 있어요'].filter(Boolean);
      if (wrong.length) problems.push(`${part.name}: ${wrong.join(' · ')} — 스튜디오에서 봐 주세요.`);
    }
    return { videos: plan.parts.map((part, i) => ({ name: part.name, id: jobs[i].id, thumb: !!jobs[i].thumb })), problems };
  } finally { fs.rmSync(lock, { force: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), go = args.includes('--go'), [first, second] = args.filter(arg => arg !== '--go');
  try {
    if (first === 'login') {
      console.log('브라우저에서 허용을 기다려요 (10분) …'); const uploads = await login(second);
      console.log(`✅ 말랑이 스토리로 연결됐어요. 채널 영상 ${uploads.length}개가 보여요 (비공개 · 예약 ${uploads.filter(video => video.hidden).length}개).`);
    } else if (first === 'key') await key();
    else if (first && second) {
      const plan = prepare(first, second);
      console.log(`${plan.tag} · 공개 ${plan.at} · ${plan.folder}\n교육 · 한국어 · 아동용 아님 · AI 사용 「아니요」 · 비공개로 올려 그 시각에 공개`);
      for (const part of plan.parts) {
        const { title, description, tags } = part.body.snippet;
        console.log(`\n── ${part.name}: ${path.basename(part.video)} (${(fs.statSync(part.video).size / 1e6).toFixed(1)}MB) · ${path.basename(part.thumb)}\n제목 (${title.length}/100) ${title}\n태그 (${tagsLength(tags)}/500) ${tags.join(', ')}\n설명 (${description.length}/5000)\n${description}`);
      }
      if (!go) console.log(`\n보기만 했어요. 유튜브 허용: ${fs.existsSync(path.join(HOME, 'token.json')) ? '있음' : '아직 (login 먼저)'} · 올리려면 뒤에 --go를 붙여요.`);
      else {
        console.log(''); const done = await upload(plan);
        for (const video of done.videos) console.log(`${video.name}: https://youtu.be/${video.id}${video.thumb ? ' · 썸네일 ✓' : ''}`);
        for (const line of done.problems) console.log('⚠ ' + line);
        console.log(done.problems.length ? '위 ⚠를 확인해 주세요.' : `✅ ${plan.tag} 본편 · 쇼츠가 ${plan.at} 공개로 예약됐어요. 남은 일: 최종 화면 · 카드 · 관련 동영상 · 댓글 고정`);
        if (done.problems.length) process.exitCode = 1;
      }
    } else { console.log('usage: node tools/longform-upload.mjs <EP> "YYYY-MM-DD HH:mm" [--go] | login [client.json] | key'); process.exitCode = 1; }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
