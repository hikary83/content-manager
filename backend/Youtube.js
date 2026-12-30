/* HIKARY only. v2.31.0 (2026-12-29) 유튜브 쇼츠 straight through the YouTube Data API — Buffer's free plan stopped 289 · 291 (one Short
 * a day) and 302 (「limit of 0 posts per 24 hours」: Buffer's own daily quota at Google was used up until 17:00 KST). 「게시」 (Publish.js) only checks the row and records 예약됨 + the time + YOUTUBE_ASKED; syncYoutube_ (in the
 * 10-minute syncPublishing) uploads the Cloudinary video as private with publishAt, so YouTube itself opens it at that minute.
 * Sign-in: the script owner's own (ScriptApp.getOAuthToken) with youtube.upload + youtube.readonly (appsscript.json); the advanced
 * service in the manifest is there only to switch the API on in the default Cloud project. The owner allows it by running youtubeCheck.
 * 「YouTube 예약 ID」 (youtubePostId) holds: YOUTUBE_ASKED = 「게시」 asked, not uploaded yet · 11 characters = the YouTube video ·
 * anything else = a Buffer post from before v2.31.0 (Publish.js still reads those).
 * Never the same video twice: one resumable session makes one video at most. Its address is kept in the script property YOUTUBE_JOBS
 * before the first byte goes out, and a later run asks that session what it has before anything else — a finished one answers with the
 * same video id, so an answer lost on the way (or a run cut at 6 minutes) is picked up, not uploaded again.
 * The session address and the token are never logged, returned or put in an error message.
 * Docs read 2026-12-29: developers.google.com/youtube/v3 — videos (insert · list), thumbnails/set, channels/list,
 * guides/using_resumable_upload_protocol. */
var HIKARY_CHANNEL = 'UCR_1QiafbgzUTqjSMNhKhjQ'; // HikaryVibe (youtube.com/@HikaryVibe, 2026-12-29)
var YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
var YOUTUBE_UPLOADS = 'https://www.googleapis.com/upload/youtube/v3/';
var YOUTUBE_ASKED = 'upload';
var YOUTUBE_CHUNK = 40 * 1024 * 1024; // UrlFetchApp takes 50 MB at most each way; a middle part must be a multiple of 256 KB. Ours are up to 34 MB: one part
var YOUTUBE_LATE_HOURS = 6, YOUTUBE_RUN_MS = 90e3;

function videoId_(value) { return /^[\w-]{11}$/.test(value || '') ? value : ''; }
function ownYoutube_(value) { return value === YOUTUBE_ASKED || !!videoId_(value); } // ours, not a Buffer post
var YOUTUBE_AS = ''; // v2.32.0: 말랑이 스토리's own token, only while asMalang_ runs (LongformUpload.js); '' = the script owner, HikaryVibe
function youtubeToken_() { return YOUTUBE_AS || ScriptApp.getOAuthToken(); } // the one place that signs in
// again: the 10-minute trigger tries the same row again; without it the place becomes 오류.
function youtubeError_(message, again) { var error = userError_(message); error.again = !!again; return error; }
function youtubeFetch_(url, options) {
  options = options || {}; options.headers = options.headers || {};
  options.headers.Authorization = 'Bearer ' + youtubeToken_(); options.muteHttpExceptions = true; options.followRedirects = false; // 308 is an answer here, not a redirect
  try { return UrlFetchApp.fetch(url, options); } catch (_) { throw youtubeError_('유튜브에 연결하지 못했어요.', true); } // the reason may hold the address
}
function youtubeRefusal_(response) {
  var code = response.getResponseCode(); var body = {}; try { body = JSON.parse(response.getContentText() || '{}'); } catch (_) {}
  var google = body.error || {}; var reason = google.errors && google.errors[0] && google.errors[0].reason || '';
  var text = String(google.message || 'HTTP ' + code).replace(/<[^>]*>/g, '').slice(0, 200).replace(/\.?\s*$/, '.');
  var allow = code === 401 || /insufficient|scope/i.test(reason + ' ' + text) ? ' ' + (YOUTUBE_AS ? MALANG_AGAIN : 'Apps Script 편집기에서 youtubeCheck를 실행해 유튜브를 허용해 주세요.') : '';
  // Sign-in, quota, the channel's daily upload limit and YouTube's own trouble pass; a refused request would be refused again.
  return youtubeError_('유튜브 오류: ' + text + allow, [401, 403, 429].indexOf(code) >= 0 || code >= 500 || reason === 'uploadLimitExceeded');
}
function youtubeRead_(path) {
  var response = youtubeFetch_(YOUTUBE_API + path);
  if (response.getResponseCode() !== 200) throw youtubeRefusal_(response);
  return JSON.parse(response.getContentText());
}
// → { video id: item }; an id YouTube does not have is missing.
function youtubeVideos_(ids, part) {
  var found = {};
  for (var i = 0; i < ids.length; i += 50) (youtubeRead_('videos?part=' + part + '&maxResults=50&id=' + ids.slice(i, i + 50).join(',')).items || []).forEach(function(item) { found[item.id] = item; });
  return found;
}
// The signed-in channel's name — throws unless it is HikaryVibe (or the one asked for), so nothing ever goes up on another channel.
function youtubeChannel_(id, label) {
  var channel = (youtubeRead_('channels?part=snippet&mine=true').items || [])[0]; var name = channel && channel.snippet && channel.snippet.title || '';
  if (!channel || channel.id !== (id || HIKARY_CHANNEL)) throw youtubeError_('허용한 유튜브 채널이 ' + (label || 'HikaryVibe') + '가 아니에요 (' + (name || '채널 없음') + '). 아무것도 올리지 않았어요.');
  return name;
}
// The owner runs this in the Apps Script editor (▶): it opens the permission window when a scope is missing, then names the channel.
function youtubeCheck() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, YOUTUBE_SCOPES);
  var name = youtubeChannel_();
  console.info('✅ 유튜브 연결됐어요: ' + name + ' (' + HIKARY_CHANNEL + ')');
  return name;
}

// 「제목: …」, a blank line, then the description — the same split as the web. Throws what the owner has to fix.
function youtubeText_(entry) {
  var match = /^제목:[ \t]*(.*)(?:\r?\n([\s\S]*))?$/.exec(entry.youtube || '');
  var title = match ? match[1].trim() : ''; var description = match && String(match[2] || '').trim() || title;
  if (!title) throw userError_('유튜브 제목이 없어요. 「보기·수정」에서 제목을 넣어주세요.');
  if (title.length > 100) throw userError_('유튜브 제목이 100자를 넘어요.');
  if (description.length > 5000) throw userError_('유튜브 설명이 5,000자를 넘어요.');
  if (/[<>]/.test(title + description)) throw userError_('유튜브 제목 · 설명에는 < > 를 쓸 수 없어요.');
  return { title: title, description: description, categoryId: /여행|체험/.test(entry.category) ? '19' : '22', defaultLanguage: 'ko', defaultAudioLanguage: 'ko' };
}

// 「게시」 for YouTube: check, then only record it. Called with the ledger lock held; the caller writes the row.
function requestYoutube_(entry, due) {
  youtubeText_(entry);
  // The record says not posted, but an earlier post may still be there (record cleared by hand): never post twice.
  var id = entry.youtubePostId;
  if (videoId_(id)) {
    var video = youtubeVideos_([id], 'status,snippet')[id];
    if (video && ['rejected', 'failed', 'deleted'].indexOf(video.status && video.status.uploadStatus) < 0) {
      applyVideo_(entry, video, Date.now());
      return { ok: false, error: '이미 유튜브에 올라가 있어서 다시 올리지 않았어요. 시각을 바꾸려면 유튜브 스튜디오에서 바꾸고, 새로 올리려면 스튜디오에서 지운 뒤 다시 게시해 주세요.' };
    }
  } else if (id && id !== YOUTUBE_ASKED) {
    var earlier = bufferPost_(id);
    if (earlier && earlier.status !== 'error') { applyPost_(entry, 'youtube', earlier); return { ok: false, error: '이미 Buffer에 ' + (earlier.status === 'sent' ? '게시돼' : '예약돼') + ' 있어서 다시 걸지 않았어요.' }; }
  }
  askYoutube_(entry, kst_(due));
  return due.getTime() - Date.now() < 15 * 60e3 ? { ok: true, note: '시각이 가까워서 몇 분 늦게 공개될 수 있어요 (10분마다 올려요).' } : { ok: true };
}
function askYoutube_(entry, when) {
  entry.youtubeStatus = '예약됨'; entry.youtubeDate = when; entry.youtubeLink = ''; entry.youtubePostId = YOUTUBE_ASKED;
  setPublishError_(entry, 'youtube', '');
}

// YOUTUBE_JOBS: { content id: { uri, size, key, at } } while a video is going up, { at } while its thumbnail waits.
function youtubeJobs_() { return JSON.parse(publishProps_().getProperty('YOUTUBE_JOBS') || '{}'); } // a failed read stops the run: an empty answer would forget a session and upload again
function saveYoutubeJobs_(jobs) { publishProps_().setProperty('YOUTUBE_JOBS', JSON.stringify(jobs)); }

// Time trigger part (Publish.js syncPublishing), before Buffer: results and thumbnails, then the uploads 「게시」 asked for.
function syncYoutube_() {
  var started = Date.now(); var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return; // a save is running; the next run catches up
  try {
    var sheet = getContentSheet_(); var items = []; var jobs = youtubeJobs_(), before = JSON.stringify(jobs);
    readSheetRows_(sheet).forEach(function(row, i) { if (row[0]) { var entry = rowEntry_(row); items.push({ entry: entry, row: i + 2, was: JSON.stringify(entry) }); } });
    Object.keys(jobs).forEach(function(id) { if (!items.some(function(item) { return item.entry.id === id; })) delete jobs[id]; }); // the product was deleted
    checkYoutube_(items.map(function(item) { return item.entry; }).filter(function(entry) {
      return videoId_(entry.youtubePostId) && ((entry.youtubeStatus === '예약됨' && kstTime_(entry.youtubeDate) <= started) || jobs[entry.id]);
    }), jobs, started);
    items.forEach(function(item) { if (JSON.stringify(item.entry) !== item.was) writeEntry_(sheet, item.row, item.entry); });
    if (JSON.stringify(jobs) !== before) saveYoutubeJobs_(jobs);
    // ponytail: the ledger lock is held while a video goes up (under a minute or two) — a web save then is told to try again, like 스레드.
    items.filter(function(item) { return item.entry.youtubeStatus === '예약됨' && item.entry.youtubePostId === YOUTUBE_ASKED; })
      .sort(function(a, b) { return kstTime_(a.entry.youtubeDate) - kstTime_(b.entry.youtubeDate); })
      .forEach(function(item) {
        if (Date.now() - started > YOUTUBE_RUN_MS) return; // the rest in 10 minutes
        uploadYoutube_(item.entry, jobs);
        writeEntry_(sheet, item.row, item.entry); saveYoutubeJobs_(jobs); // the row first: until it holds the video id, the job keeps the session
      });
  } finally { lock.releaseLock(); }
}

function checkYoutube_(entries, jobs, now) {
  if (!entries.length) return;
  var videos;
  try { videos = youtubeVideos_(entries.map(function(entry) { return entry.youtubePostId; }), 'status,snippet,processingDetails'); }
  catch (error) { entries.forEach(function(entry) { if (entry.youtubeStatus === '예약됨') setPublishError_(entry, 'youtube', (error.userSafe ? error.message : '유튜브 답을 읽지 못했어요.') + ' 10분 뒤에 다시 확인해요.'); }); return; }
  entries.forEach(function(entry) {
    var video = videos[entry.youtubePostId], job = jobs[entry.id];
    if (!video && job && now - job.at < 3600e3) return; // just uploaded — the list may be a little behind
    if (entry.youtubeStatus === '예약됨') applyVideo_(entry, video, now);
    if (job && (!video || entry.youtubeStatus === '오류' || thumbnailDone_(entry, video, job, now))) delete jobs[entry.id];
  });
}
// What YouTube says about a scheduled video → the row. A video it no longer has: 오류.
function applyVideo_(entry, video, now) {
  var status = video && video.status || {}; var at = Date.parse(status.publishAt || '');
  var fail = function(message) { entry.youtubeStatus = '오류'; setPublishError_(entry, 'youtube', message); };
  if (!video || status.uploadStatus === 'deleted') return fail('유튜브에서 영상을 찾지 못했어요. 지웠다면 다시 게시해 주세요.');
  if (status.uploadStatus === 'rejected') return fail('유튜브가 영상을 거절했어요 (' + (status.rejectionReason || '이유 없음') + '). 유튜브 스튜디오에서 확인해 주세요.');
  if (status.uploadStatus === 'failed') return fail('유튜브가 영상을 처리하지 못했어요 (' + (status.failureReason || '이유 없음') + '). 다시 게시해 주세요.');
  if (status.privacyStatus === 'public') {
    entry.youtubeStatus = '업로드완료'; entry.youtubeLink = 'https://www.youtube.com/shorts/' + video.id;
    var published = Date.parse(video.snippet && video.snippet.publishedAt || ''); if (published) entry.youtubeDate = kst_(new Date(published));
  } else if (at && now - at < 3600e3) { entry.youtubeStatus = '예약됨'; entry.youtubeDate = kst_(new Date(at)); } // still ahead, moved in YouTube Studio, or only just due
  else return fail('유튜브에서 아직 비공개예요 (예약 시각이 지났거나 예약이 풀렸어요). 유튜브 스튜디오에서 확인해 주세요.');
  if (!/^YouTube: 썸네일/m.test(entry.publishError)) setPublishError_(entry, 'youtube', ''); // why the thumbnail failed stays readable
}
// cover.png as the thumbnail — YouTube takes one for a Short only after processing. true = nothing more to do.
function thumbnailDone_(entry, video, job, now) {
  if (!entry.coverUrl) return true;
  try {
    if ((video.processingDetails || {}).processingStatus !== 'succeeded') throw youtubeError_('유튜브가 하루 넘게 영상을 처리하고 있어요.', true);
    var cover; try { cover = UrlFetchApp.fetch(entry.coverUrl, { muteHttpExceptions: true }); } catch (_) {}
    if (!cover || cover.getResponseCode() !== 200) throw youtubeError_('커버 이미지를 받지 못했어요.', true);
    var blob = cover.getBlob();
    var response = youtubeFetch_(YOUTUBE_UPLOADS + 'thumbnails/set?uploadType=media&videoId=' + video.id, { method: 'post', contentType: blob.getContentType(), payload: blob });
    if (response.getResponseCode() !== 200) { var refused = youtubeRefusal_(response); refused.again = refused.again && response.getResponseCode() !== 403; throw refused; } // 403 = this channel may not set thumbnails
  } catch (error) {
    if ((!error.userSafe || error.again) && now - job.at < 864e5) return false; // the next run
    setPublishError_(entry, 'youtube', '썸네일을 못 넣었어요 (예약은 그대로예요) — ' + (error.userSafe ? error.message : '알 수 없는 오류'));
  }
  return true;
}

// One row: 「게시」 asked → on YouTube, scheduled. Changes the row and `jobs`; the caller writes the row, then the jobs.
function uploadYoutube_(entry, jobs) {
  var at = kstTime_(entry.youtubeDate);
  try {
    var job = jobs[entry.id]; var part = null, state = null, text = null, key = '';
    if (job && job.uri) state = youtubePut_(job.uri, 'bytes */' + job.size, ''); // before anything else: what did the earlier try leave?
    if (!state || !state.id) { // no session, or an unfinished one (= no video)
      if (!videoPublicId_(entry.videoUrl)) throw userError_('게시할 영상이 없어요. 영상을 다시 올린 뒤 게시해 주세요.');
      text = youtubeText_(entry); key = hash_(JSON.stringify([text, entry.youtubeDate, entry.videoUrl]));
      if (state && (job.key !== key || late_(at))) state = null; // changed since then, or too late: leave that session
    }
    if (!state) {
      if (late_(at)) throw userError_('예약 시각이 ' + YOUTUBE_LATE_HOURS + '시간 넘게 지나 올리지 않았어요. 다시 게시해 주세요.'); // the trigger stood still: never post days late
      youtubeChannel_();
      part = videoPart_(entry.videoUrl, 0);
      job = jobs[entry.id] = { uri: startYoutube_(text, at, part.size), size: part.size, key: key, at: Date.now() };
      saveYoutubeJobs_(jobs); // before the first byte
      state = { from: 0 };
    }
    while (!state.id) {
      if (state.from >= job.size) throw youtubeError_('유튜브가 받은 영상을 마무리하는 중이에요.', true);
      part = part || videoPart_(entry.videoUrl, state.from);
      var next = youtubePut_(job.uri, 'bytes ' + state.from + '-' + part.to + '/' + job.size, part.blob);
      if (!next.id && next.from <= state.from) throw youtubeError_('유튜브가 영상을 받다가 멈췄어요.', true);
      state = next; part = null;
    }
    entry.youtubePostId = state.id; setPublishError_(entry, 'youtube', '');
    jobs[entry.id] = { at: Date.now() }; // now the thumbnail
  } catch (error) {
    var stop = error && error.userSafe && !error.again; // anything unforeseen keeps the session and is tried again
    if (stop) { delete jobs[entry.id]; entry.youtubeStatus = '오류'; }
    setPublishError_(entry, 'youtube', (error && error.userSafe ? error.message : '유튜브에 올리는 중 오류가 났어요.') + (stop ? '' : ' 10분 뒤에 다시 올려요.'));
  }
}
function late_(at) { return Date.now() - at > YOUTUBE_LATE_HOURS * 3600e3; }
// Opens a resumable session (no video yet) → its address. Under 2 minutes to go, or past: public at once — unless the caller gives the status.
function startYoutube_(text, at, size, status) {
  status = status || (at - Date.now() > 120e3 ? { privacyStatus: 'private', publishAt: new Date(at).toISOString(), selfDeclaredMadeForKids: false } : { privacyStatus: 'public', selfDeclaredMadeForKids: false });
  var response = youtubeFetch_(YOUTUBE_UPLOADS + 'videos?uploadType=resumable&part=snippet,status', { method: 'post', contentType: 'application/json; charset=UTF-8',
    headers: { 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size) }, payload: JSON.stringify({ snippet: text, status: status }) });
  if (response.getResponseCode() !== 200) throw youtubeRefusal_(response);
  var uri = responseHeaders_(response).location || '';
  if (!/^https:\/\/[\w.-]+\.googleapis\.com\//.test(uri)) throw youtubeError_('유튜브가 올릴 주소를 주지 않았어요.', true); // the token goes there
  return uri;
}
// Bytes (or the question 「bytes */size」) to a session → { id } once the whole video is in, else { from }: the next byte it wants.
function youtubePut_(uri, range, payload) {
  var response = youtubeFetch_(uri, { method: 'put', contentType: 'video/mp4', headers: { 'Content-Range': range }, payload: payload });
  var code = response.getResponseCode();
  if (code === 200 || code === 201) {
    var id = ''; try { id = videoId_(JSON.parse(response.getContentText()).id); } catch (_) {}
    if (!id) throw youtubeError_('유튜브가 영상을 받았는데 번호를 읽지 못했어요.', true); // the session stays, so it is asked again — not uploaded again
    return { id: id };
  }
  if (code === 308) { var got = /-(\d+)$/.exec(responseHeaders_(response).range || ''); return { from: got ? Number(got[1]) + 1 : 0 }; }
  var refused = youtubeRefusal_(response); if (!refused.again) refused.message += ' 유튜브 스튜디오에 이 영상이 없을 때만 다시 게시해 주세요.'; // 404: the session is gone, and what it had is unknown
  throw refused;
}
// Our Cloudinary mp4 (or, with the owner's token, a Drive file) from byte `from`, YOUTUBE_CHUNK at most → { blob, to (its last byte), size (the whole file) }.
function videoPart_(url, from, token) {
  var where = token ? '드라이브' : 'Cloudinary', headers = { Range: 'bytes=' + from + '-' + (from + YOUTUBE_CHUNK - 1) }; if (token) headers.Authorization = 'Bearer ' + token;
  var response; try { response = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true }); } catch (_) { throw youtubeError_(where + '에서 영상을 받지 못했어요.', true); }
  var code = response.getResponseCode(); var range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(responseHeaders_(response)['content-range'] || '');
  if (code === 404) throw userError_(where + '에 영상이 없어요. 영상을 다시 올린 뒤 게시해 주세요.');
  if (code === 206 && range && Number(range[1]) === from) return { blob: response.getBlob(), to: Number(range[2]), size: Number(range[3]) };
  if (code === 200 && !from) { var size = response.getBlob().getBytes().length; return { blob: response.getBlob(), to: size - 1, size: size }; } // the whole file anyway
  throw youtubeError_(where + '에서 영상을 받지 못했어요 (' + code + ').', true);
}

// 「지표」 of the YouTube places (Publish.js syncMetrics_, once a day): views · likes · comments. Average view time is not in this API.
function youtubeMetrics_(entries) {
  var ids = {}; entries.forEach(function(entry) { ids[youtubeId_(entry.youtubeLink)] = true; });
  var videos = youtubeVideos_(Object.keys(ids), 'statistics');
  entries.forEach(function(entry) {
    var video = videos[youtubeId_(entry.youtubeLink)]; if (!video) return;
    var stats = video.statistics || {}, numbers = {};
    [['views', stats.viewCount], ['reactions', stats.likeCount], ['comments', stats.commentCount]].forEach(function(pair) { var n = youtubeCount_(pair[1]); if (n !== null) numbers[pair[0]] = n; });
    storeMetrics_(entry, 'youtube', numbers, new Date());
  });
}

// One time, by the owner in the editor (▶): the six Shorts whose Buffer posts were deleted on 2026-12-29 → uploaded by us at 07:55 of
// their day. Safe to run twice: a row already asked, up or recorded by hand is left alone. Delete this function once 308 is out.
var MOVE_YOUTUBE = { 303: '2026-12-30', 304: '2026-12-31', 305: '2027-01-01', 306: '2027-01-02', 307: '2027-01-03', 308: '2027-01-04' };
function moveYoutube() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw new Error('다른 저장 작업이 진행 중이에요. 잠시 후 다시 실행해 주세요.');
  try {
    var sheet = getContentSheet_(); var rows = readSheetRows_(sheet).map(function(row) { return row[0] ? rowEntry_(row) : null; });
    var mine = rows.filter(function(entry) { return entry && MOVE_YOUTUBE[entry.inpockNo]; });
    var ids = mine.map(function(entry) { return entry.youtubePostId; }).filter(function(id) { return id && !ownYoutube_(id); });
    var buffer = bufferPostBatches_(ids, POST_FIELDS); if (buffer.failed.length) throw buffer.failed[0].error; // not sure Buffer let go of them: change nothing
    var log = mine.map(function(entry) {
      var when = MOVE_YOUTUBE[entry.inpockNo] + ' 07:55', post = buffer.posts[entry.youtubePostId], why = '';
      if (['예약됨', '오류'].indexOf(entry.youtubeStatus) < 0) why = '유튜브가 「' + entry.youtubeStatus + '」이에요';
      else if (ownYoutube_(entry.youtubePostId)) why = '이미 새 방식으로 걸었어요';
      else if (post && post.status !== 'error') why = 'Buffer에 아직 있어요 (' + post.status + ')';
      else if (kstTime_(when) < Date.now()) why = '시각이 지났어요 — 웹에서 다시 게시해 주세요';
      else if (!videoPublicId_(entry.videoUrl)) why = '게시할 영상이 없어요';
      else { try { youtubeText_(entry); } catch (error) { why = error.message; } }
      if (!why) { askYoutube_(entry, when); writeEntry_(sheet, rows.indexOf(entry) + 2, entry); }
      return 'No.' + entry.inpockNo + ' ' + (why ? '건너뜀 — ' + why : '→ ' + when);
    });
    console.info(log.join('\n')); return log;
  } finally { lock.releaseLock(); }
}
