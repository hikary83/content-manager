/* v2.32.0 (2026-12-30) 말랑이 스토리 on YouTube without the PC — HIKARY님: "피시가 꺼져있을 때 못올리는게 큰데". The web's 「게시」 (롱폼 › 정보)
 * only records the asking; the 10-minute syncPublishing carries one EP's 본편 · 세로 쇼츠 from Drive 「EP13-…/완료」 to YouTube, private with
 * publishAt, so YouTube itself opens them at that minute.
 *   완료/: …-본편.mp4 · …-쇼츠.mp4 · …-썸네일.png · …-쇼츠-썸네일.png · upload.json { title, description, tags, shorts: { title, description, tags } }
 * Sign-in: Google lets a brand account into YouTube only, not into an Apps Script consent window, so 말랑이 스토리 was allowed once on the PC
 * (tools/longform-upload.mjs login) and that key — { client_id, client_secret, refresh_token } — is the script property YOUTUBE_MALANG.
 * asMalang_ is the one place that uses it: everything outside stays the script owner's HikaryVibe (Youtube.js). The key, the token and an
 * upload address are never logged, returned or put in an error message.
 * Never the same video twice, as in Youtube.js: the session's address is kept (LONGFORM_JOBS) before the first byte, a later run asks that
 * session first, and before a new session the channel's own list — private ones too — is searched for the same title.
 * Never public by accident: a time already past makes YouTube publish at once, so an upload that is late stops as 오류 instead.
 * LONGFORM_JOBS: { busy, spent: { day, ms }, 13: { main: { state, at, error, uri, size, from, key → id, upAt, noted, cover, thumb }, shorts: the same } }.
 * Docs read 2026-12-30: drive/api/guides/manage-downloads (Range), youtube/v3 (videos, playlistItems, thumbnails/set), apps-script quotas. */
var LONGFORM_BY_HAND = 12; // EP01–12 went up in YouTube Studio
var LONGFORM_TEST_EP = 999; // 「EP999-시험」: stays private for good — no publishAt, nothing in the ledger
var LONGFORM_PARTS = { main: '본편', shorts: '쇼츠' };
var LONGFORM_LEAD_MS = 60 * 60e3, LONGFORM_STOP_MS = 5 * 60e3; // 「게시」 needs an hour; an upload still going 5 minutes before the time stops
var LONGFORM_RUN_MS = 240e3; // a run is cut at 6 minutes, and one 40 MB part has to fit after this
// The triggers of one account get 90 minutes a day together. A failure that never ends (40 MB fetched and refused, every 10 minutes) must not use
// them up: the 쇼츠 results and 스레드 live on the same trigger. One EP needs about 5 minutes. ponytail: a KST day, Google's own day starts elsewhere.
var LONGFORM_DAY_MS = 30 * 60e3;
var MALANG_AGAIN = '말랑이 스토리 허용이 끊겼어요. 루미에게 「말랑이 열쇠 다시」라고 말해 주세요.';

// ── 말랑이 스토리's key
function malangKey_() {
  var key = null; try { key = JSON.parse(publishProps_().getProperty('YOUTUBE_MALANG') || 'null'); } catch (_) {}
  return key && key.client_id && key.client_secret && key.refresh_token ? key : null;
}
function malangToken_() {
  var key = malangKey_(); if (!key) throw userError_('말랑이 스토리 열쇠가 없어요. 스크립트 속성 YOUTUBE_MALANG에 넣어 주세요.');
  var response, body = {};
  try { response = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { client_id: key.client_id, client_secret: key.client_secret, refresh_token: key.refresh_token, grant_type: 'refresh_token' }, muteHttpExceptions: true }); }
  catch (_) { throw youtubeError_('구글에 연결하지 못했어요.', true); }
  var code = response.getResponseCode(); try { body = JSON.parse(response.getContentText()); } catch (_) {}
  if (code === 200 && body.access_token) return body.access_token;
  if (body.error === 'invalid_grant') throw userError_(MALANG_AGAIN);
  throw youtubeError_('구글이 말랑이 스토리 열쇠를 받지 않았어요 (' + String(body.error || code).slice(0, 60) + ').', code === 429 || code >= 500);
}
function asMalang_(work) { YOUTUBE_AS = malangToken_(); try { return work(); } finally { YOUTUBE_AS = ''; } }
function malangChannel_() { return youtubeChannel_(MALANG_CHANNEL, '말랑이 스토리'); } // throws for any other channel

// ── What goes up: 완료/ checked whole, the same rules as tools/longform-upload.mjs.
function longformText_(card, name) {
  var title = card && card.title, description = card && card.description, tags = card && card.tags;
  var filled = function(value) { return typeof value === 'string' && !!value.trim(); };
  if (!filled(title) || !filled(description) || !Array.isArray(tags) || !tags.length || !tags.every(filled)) throw userError_(name + ' 제목 · 설명 · 태그가 비어 있어요');
  if (title.length > 100) throw userError_(name + ' 제목이 100자를 넘어요');
  if (description.length > 5000) throw userError_(name + ' 설명이 5,000자를 넘어요');
  if (/[<>]/.test(title + description)) throw userError_(name + ' 제목 · 설명에 < > 가 있어요');
  // YouTube counts a tag with a space as if in quotation marks (+2) and one separator between tags; 500 in all.
  if (tags.reduce(function(sum, tag) { return sum + tag.length + (/\s/.test(tag) ? 2 : 0); }, tags.length - 1) > 500) throw userError_(name + ' 태그가 모두 500자를 넘어요');
  return { title: title.trim(), description: description.trim(), tags: tags.map(function(tag) { return tag.trim(); }), categoryId: '27', defaultLanguage: 'ko', defaultAudioLanguage: 'ko' }; // 27 = 교육
}
function megabytes_(bytes) { return (bytes < 10e6 ? Math.max(0.1, bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)) + 'MB'; }
// → { checks: [{ what, note, why }] (why = what is missing), parts: { main: { video, thumb (Drive files or null), text (or null) }, shorts } }
function longformFinal_(ep) {
  var files = filesOf_(subFolder_(longformFolder_(ep).folder, '완료')), checks = [];
  var pick = function(what, ending, not) {
    var list = files.filter(function(file) { var name = file.getName().normalize('NFC'); return name.slice(-ending.length) === ending && !(not && name.slice(-not.length) === not); });
    var why = !list.length ? '아직 없어요' : list.length > 1 ? list.length + '개예요. 하나만 남겨 주세요' : list[0].getSize() ? '' : '빈 파일이에요';
    checks.push({ what: what, note: why ? '' : megabytes_(list[0].getSize()), why: why }); return why ? null : list[0];
  };
  var main = { video: pick('본편 영상', '-본편.mp4'), thumb: pick('본편 썸네일', '-썸네일.png', '-쇼츠-썸네일.png'), text: null };
  var shorts = { video: pick('쇼츠 영상', '-쇼츠.mp4'), thumb: pick('쇼츠 썸네일', '-쇼츠-썸네일.png'), text: null };
  var json = pick('제목 · 설명 · 태그', 'upload.json'), check = checks[checks.length - 1]; check.note = '';
  if (json) try {
    var card; try { card = JSON.parse(driveText_(json)); } catch (_) { throw userError_('upload.json을 읽지 못했어요'); }
    main.text = longformText_(card, '본편'); shorts.text = longformText_(card && card.shorts, '쇼츠');
    if (main.text.title === shorts.text.title) throw userError_('본편과 쇼츠 제목이 똑같아요'); // the title is how a second upload is noticed
  } catch (error) { check.why = safeError_(error); }
  else if (check.why === '아직 없어요') check.why = 'upload.json이 없어요';
  return { checks: checks, parts: { main: main, shorts: shorts } };
}

// ── The record. Only short locks: a 200 MB upload must not stop the web from saving.
function longformJobs_() { return JSON.parse(publishProps_().getProperty('LONGFORM_JOBS') || '{}'); } // a failed read stops the run: an empty answer would forget a session
function changeLongformJobs_(change) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) throw youtubeError_('다른 저장 작업이 진행 중이에요. 잠시 후 다시 시도해 주세요.', true);
  try { var jobs = longformJobs_(); change(jobs); publishProps_().setProperty('LONGFORM_JOBS', JSON.stringify(jobs)); return jobs; } finally { lock.releaseLock(); }
}
function longformParts_(jobs) {
  var list = [];
  Object.keys(jobs).forEach(function(ep) { if (/^\d+$/.test(ep)) Object.keys(jobs[ep]).forEach(function(key) { list.push({ ep: Number(ep), key: key, part: jobs[ep][key] }); }); });
  return list;
}
// Our own record, else what the ledger says (put up by hand, or finished long ago). A link that is not ours beats our 오류.
function longformPart_(part, row, key) {
  var id = youtubeId_(row && (key === 'main' ? row.videoLink : row.shortsLink));
  if (part && !(part.state === '오류' && id && id !== part.id)) return part;
  return id ? { state: row.stage === '공개' ? '공개' : '예약됨', at: row.publishAt, id: id } : { state: '' };
}
function longformRowOf_(ep) { return readLongformSheet_().filter(function(row) { return row.ep === ep; })[0] || null; }
function longformNew_(value) {
  var ep = longformEp_(value); if (ep <= LONGFORM_BY_HAND) throw userError_('EP' + ep + '은(는) 이미 유튜브에 올라가 있어요. 다시 올리지 않아요.');
  return ep;
}

// ── For the web: longformUpload { ep } and 「게시」 longformPublish { ep, at: '2027-01-09 08:00', parts: ['main', 'shorts'], code }.
function readLongformUpload_(input) {
  var ep = longformNew_(input && input.ep), final = longformFinal_(ep), rows = readLongformSheet_(), row = rows.filter(function(one) { return one.ep === ep; })[0], job = longformJobs_()[ep] || {}, parts = {};
  var last = rows.map(function(one) { return one.ep === ep ? '' : one.publishAt || ''; }).sort().pop() || ''; // the other EPs' latest 공개일: 「게시」 opens on the 화 · 토 after it
  Object.keys(LONGFORM_PARTS).forEach(function(key) {
    var part = longformPart_(job[key], row, key), file = final.parts[key], text = file.text || { title: '', description: '', tags: [] };
    parts[key] = { state: part.state, at: part.at || '', id: part.id || '', error: part.error || '', percent: part.size ? Math.floor((part.from || 0) / part.size * 100) : 0,
      title: text.title, description: text.description, tags: text.tags, note: [file.video && megabytes_(file.video.getSize()), text.tags.length && '태그 ' + text.tags.length + '개'].filter(Boolean).join(' · ') };
  });
  return { ep: ep, connected: !!malangKey_(), checkedAt: driveTime_(new Date()), last: last, checks: final.checks, parts: parts };
}
function publishLongform_(input) {
  checkPublishCode_(input.code);
  var ep = longformNew_(input.ep), at = String(input.at || ''), due = kstTime_(at);
  if (at.length !== 16 || !due || kst_(new Date(due)) !== at) throw userError_('공개할 날짜와 시간을 골라 주세요.');
  if (due - Date.now() < LONGFORM_LEAD_MS) throw userError_('올리는 데 시간이 걸려서, 지금부터 1시간 뒤 이후로 골라 주세요.');
  var keys = Object.keys(LONGFORM_PARTS).filter(function(key) { return Array.isArray(input.parts) && input.parts.indexOf(key) >= 0; });
  if (!keys.length) throw userError_('올릴 것을 골라 주세요.');
  var lacking = longformFinal_(ep).checks.filter(function(check) { return check.why; })[0];
  if (lacking) throw userError_('드라이브 「완료」 폴더를 봐 주세요. ' + lacking.what + ': ' + lacking.why + '.');
  asMalang_(malangChannel_); // a broken key or another channel is said now, not in 10 minutes
  var row = longformRowOf_(ep);
  changeLongformJobs_(function(jobs) {
    var job = jobs[ep] = jobs[ep] || {};
    keys.forEach(function(key) {
      var state = longformPart_(job[key], row, key).state;
      if (state && state !== '오류') throw userError_(LONGFORM_PARTS[key] + '은(는) 이미 「' + state + '」이에요. 시각을 바꾸려면 유튜브 스튜디오에서 바꿔 주세요.');
      job[key] = { state: '대기', at: at };
    });
  });
  return readLongformUpload_({ ep: ep });
}
// One EP's trouble for the dashboard's 「할 일」 (readLongforms_), or undefined. Two weeks past its time it is no longer news.
function longformTrouble_(job, row) {
  var found; Object.keys(job || {}).forEach(function(key) {
    var part = longformPart_(job[key], row, key); if (found || !part.error || Date.now() - kstTime_(part.at) > 14 * 864e5) return;
    found = { text: part.state === '오류' ? '게시 오류' : part.id ? '확인할 것이 있어요' : '올리기가 늦어지고 있어요. 서버가 다시 해요', error: LONGFORM_PARTS[key] + ': ' + part.error };
  });
  return found;
}
// For the register tool only, uploads nothing: is the key 말랑이 스토리's, and can the server read a big Drive file in parts? { ep: 12 }
function checkLongformUpload_(input, who) {
  if (who !== 'tool') throw userError_('등록 도구로만 볼 수 있어요.');
  var video = longformFinal_(longformEp_(input && input.ep)).parts.main.video, part = video && videoPart_(driveMedia_(video), 0, ScriptApp.getOAuthToken());
  return { channel: asMalang_(malangChannel_), size: part ? part.size : 0, read: part ? part.to + 1 : 0 };
}

// ── The 10-minute part (Publish.js syncPublishing, last). `started` is when the whole run began.
function longformWaits_(part) { return part.state === '대기' || part.state === '올리는 중'; }
function longformUnsettled_(part) { return !!part.id && (part.state === '예약됨' && (!part.noted || !part.thumb || kstTime_(part.at) <= Date.now()) || part.state === '공개' && !part.thumb); }
function syncLongformUpload_(started) {
  if (!longformParts_(longformJobs_()).some(function(item) { return longformWaits_(item.part) || longformUnsettled_(item.part); })) return; // most runs end here
  var mine = false, begun = Date.now(), full = false;
  changeLongformJobs_(function(jobs) {
    if (jobs.busy > begun) return;
    var day = kst_(new Date(begun)).slice(0, 10), spent = jobs.spent && jobs.spent.day === day ? jobs.spent : { day: day, ms: 0 };
    if (jobs.busy) spent.ms += 6 * 60e3; // left by a run that was cut (over in 7 minutes): it took all six
    mine = true; full = spent.ms >= LONGFORM_DAY_MS; jobs.spent = spent; jobs.busy = begun + 7 * 60e3;
  });
  if (!mine) return;
  try {
    asMalang_(function() {
      longformParts_(longformJobs_()).filter(function(item) { return longformWaits_(item.part); })
        .sort(function(a, b) { return kstTime_(a.part.at) - kstTime_(b.part.at) || (a.key < b.key ? -1 : 1); }) // the nearest first, 본편 before 쇼츠
        .forEach(function(item) { if (Date.now() - started < LONGFORM_RUN_MS) uploadLongformPart_(item.ep, item.key, started, full); });
      settleLongform_();
    });
  } catch (error) { // the key or YouTube itself: every part that needed it says why
    var stop = error && error.userSafe && !error.again, why = error && error.userSafe ? error.message : '유튜브에 올리는 중 오류가 났어요.';
    changeLongformJobs_(function(jobs) {
      longformParts_(jobs).forEach(function(item) {
        if (!longformWaits_(item.part) && !longformUnsettled_(item.part)) return;
        item.part.error = why + (stop ? '' : ' 10분 뒤에 다시 해요.'); if (stop && longformWaits_(item.part)) item.part.state = '오류';
      });
    });
  } finally { changeLongformJobs_(function(jobs) { delete jobs.busy; jobs.spent.ms += Date.now() - begun; }); }
}

function driveMedia_(file) { return 'https://www.googleapis.com/drive/v3/files/' + file.getId() + '?alt=media'; }
function uploadLongformPart_(ep, key, started, full) {
  var job = longformJobs_()[ep][key], test = ep === LONGFORM_TEST_EP;
  var save = function(change) { Object.keys(change).forEach(function(name) { job[name] = change[name]; }); changeLongformJobs_(function(jobs) { jobs[ep][key] = job; }); }; // undefined = the field goes
  try {
    var state = job.uri ? youtubePut_(job.uri, 'bytes */' + job.size, '') : null, file = null; // before anything else: what did the earlier run leave?
    if (!state || !state.id) { // no session, or an unfinished one (= no video)
      file = longformFinal_(ep).parts[key]; if (!file.video || !file.text) throw userError_('드라이브 「완료」 폴더에 ' + LONGFORM_PARTS[key] + ' 영상이나 제목 · 설명 · 태그가 없어요.');
      var hash = hash_(JSON.stringify([file.text, file.video.getId(), file.video.getLastUpdated().getTime()]));
      if (state && job.key !== hash) state = null; // the file or the text changed since: leave that session
    }
    while (!state || !state.id) {
      if (!test && kstTime_(job.at) - Date.now() < LONGFORM_STOP_MS) throw userError_('공개 시각까지 다 올리지 못해서 멈췄어요. 새 시각을 골라 다시 게시해 주세요.');
      if (full) return save({ error: '오늘 서버가 롱폼에 쓸 시간(30분)을 다 써서, 내일 이어서 올려요.' });
      if (Date.now() - started > LONGFORM_RUN_MS) return; // the next run goes on from here
      if (!state) {
        malangChannel_();
        var twin = (youtubeRead_('playlistItems?part=snippet&maxResults=50&playlistId=UU' + MALANG_CHANNEL.slice(2)).items || []).filter(function(item) { return item.snippet && item.snippet.title === file.text.title; })[0];
        if (twin) throw userError_('제목이 똑같은 영상이 이미 채널에 있어요. 두 번 올리지 않으려고 멈췄어요. 새로 올리려면 유튜브 스튜디오에서 그 영상을 지운 뒤 다시 게시해 주세요.');
        var status = { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: false }; if (!test) status.publishAt = new Date(kstTime_(job.at)).toISOString();
        var size = file.video.getSize();
        save({ state: '올리는 중', uri: startYoutube_(file.text, 0, size, status), size: size, key: hash, from: 0, error: undefined }); // before the first byte
        state = { from: 0 };
      }
      if (state.from >= job.size) throw youtubeError_('유튜브가 받은 영상을 마무리하는 중이에요.', true);
      var part = videoPart_(driveMedia_(file.video), state.from, ScriptApp.getOAuthToken()); // Drive is the owner's, YouTube 말랑이 스토리's
      var next = youtubePut_(job.uri, 'bytes ' + state.from + '-' + part.to + '/' + job.size, part.blob);
      if (!next.id && next.from <= state.from) throw youtubeError_('유튜브가 영상을 받다가 멈췄어요.', true);
      state = next; if (!state.id) save({ from: state.from, error: undefined });
    }
    save({ state: '예약됨', id: state.id, upAt: Date.now(), uri: undefined, key: undefined, size: undefined, from: undefined, error: undefined });
  } catch (error) {
    var stop = error && error.userSafe && !error.again, why = error && error.userSafe ? error.message : '유튜브에 올리는 중 오류가 났어요.';
    save(stop ? { state: '오류', error: why, uri: undefined, key: undefined, size: undefined, from: undefined } : { error: why + ' 10분 뒤에 이어서 올려요.' });
  }
}

// After the upload: the ledger row, the thumbnail (YouTube takes a Short's only after processing) and, once the time has come, whether it opened.
function settleLongform_() {
  var now = Date.now(), rows = readLongformSheet_(), list = longformParts_(longformJobs_()).filter(function(item) { return longformUnsettled_(item.part); });
  if (!list.length) return;
  var videos = youtubeVideos_(list.map(function(item) { return item.part.id; }), 'status,snippet,processingDetails');
  list.forEach(function(item) {
    var part = item.part, ep = item.ep, main = item.key === 'main', test = ep === LONGFORM_TEST_EP, video = videos[part.id];
    if (!video && now - part.upAt < 3600e3) return; // just uploaded — the list may be a little behind
    var entry = { youtubeStatus: '예약됨', youtubeDate: part.at, publishError: part.thumb && part.error ? PUBLISH_LABELS.youtube + ': ' + part.error : '' }; // the shape the 쇼츠 rules read (applyVideo_ · thumbnailDone_)
    try {
      if (!test || !video) applyVideo_(entry, video, now);
      if (entry.youtubeStatus === '예약됨' && !test && part.noted !== entry.youtubeDate) { // new, or moved in YouTube Studio
        saveLongform_(main ? { ep: ep, stage: '예약', publishAt: entry.youtubeDate, videoLink: 'https://www.youtube.com/watch?v=' + part.id } : { ep: ep, shortsLink: 'https://www.youtube.com/shorts/' + part.id });
      }
      if (entry.youtubeStatus === '예약됨') part.noted = entry.youtubeDate;
      if (entry.youtubeStatus !== '오류' && !part.thumb) {
        if (!part.cover) { var cover = longformCover_(ep, item.key); if (main && !test) saveLongform_({ ep: ep, thumbUrl: cover }); part.cover = cover; }
        entry.coverUrl = part.cover; part.thumb = thumbnailDone_(entry, video, { at: part.upAt }, now);
      }
    } catch (error) { setPublishError_(entry, 'youtube', (error && error.userSafe ? error.message : '올린 뒤 정리를 못 했어요.') + ' 10분 뒤에 다시 해요.'); }
    part.state = entry.youtubeStatus === '업로드완료' ? '공개' : entry.youtubeStatus; part.at = entry.youtubeDate;
    part.error = entry.publishError.replace(PUBLISH_LABELS.youtube + ': ', '') || undefined;
  });
  changeLongformJobs_(function(jobs) {
    list.forEach(function(item) { jobs[item.ep][item.key] = item.part; });
    longformParts_(jobs).forEach(function(item) { // out and finished: the ledger keeps it from here
      var job = jobs[item.ep], row = rows.filter(function(one) { return one.ep === item.ep; })[0];
      if (job && Object.keys(job).every(function(key) { var part = longformPart_(job[key], row, key); return part.state === '공개' && (part !== job[key] || part.thumb) || item.ep === LONGFORM_TEST_EP && job[key].thumb && kstTime_(job[key].at) <= now; })) delete jobs[item.ep];
    });
  });
}
// The thumbnail on Cloudinary, at the address tools/register.mjs longform-thumb uses (쇼츠: EP13-shorts) → its https address.
function longformCover_(ep, key) {
  var file = longformFinal_(ep).parts[key].thumb, config = cloudinary_();
  if (!file || !config) throw userError_(file ? 'Cloudinary 키가 없어서 썸네일을 못 넣었어요.' : '드라이브 「완료」 폴더에 ' + LONGFORM_PARTS[key] + ' 썸네일이 없어요.');
  var params = { invalidate: 'true', overwrite: 'true', public_id: 'hikary/longform/EP' + (ep < 10 ? '0' : '') + ep + (key === 'main' ? '' : '-shorts'), timestamp: String(Math.floor(Date.now() / 1000)) };
  params.signature = cloudinarySign_(params, config.secret); params.api_key = config.key; params.file = file.getBlob();
  var response; try { response = UrlFetchApp.fetch('https://api.cloudinary.com/v1_1/' + config.cloud + '/image/upload', { method: 'post', payload: params, muteHttpExceptions: true }); } catch (_) {}
  var url = ''; try { url = JSON.parse(response.getContentText()).secure_url; } catch (_) {}
  if (!CLOUDINARY_IMAGE.test(url || '')) throw userError_('썸네일을 Cloudinary에 올리지 못했어요.');
  return url;
}
