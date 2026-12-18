/* HIKARY only. v2.29.0 (2026-12-15) 스레드 (@hikary.vibe) through the Threads API — Buffer's free plan has no fourth channel.
 * 「게시」 (Publish.js) only checks the row and records 예약됨 + the time: the Threads API cannot schedule. syncThreads_ (first in the
 * 10-minute syncPublishing) posts once the time has passed: the card news as a carousel with 「스레드 게시글」, then the first reply
 * 「스레드 답글」 (파트너스 링크 + 고지). Docs read 2026-12-15: developers.facebook.com/docs/threads — posts, reply-management,
 * overview (250 posts · 1,000 replies a day; a carousel is one post), troubleshooting (container status), long-lived-tokens, insights.
 * Script properties: THREADS_TOKEN — the owner put the 60-day token in; the server refreshes it every THREADS_REFRESH_DAYS and writes
 * it back. The server's own: THREADS_TOKEN_AT · THREADS_TOKEN_EXPIRES (KST) · THREADS_TOKEN_ERROR · THREADS_TOKEN_TRY (day) · THREADS_ME.
 * The token is never logged, returned or put in an error message.
 * v2.30.1 (2026-12-18): the carousel is made only after every photo container is FINISHED (else 예약됨, again in 10 minutes), and
 * Meta's "children … invalid, nonexistent, or expired" is tried again too — 291 stopped as 오류 on it. */
// The docs' examples moved to graph.threads.com; graph.threads.net is the older name. `status` reads /me on both and the first that
// answers is used (THREADS_ME.host).
var THREADS_HOSTS = ['https://graph.threads.net', 'https://graph.threads.com'];
var THREADS_REFRESH_DAYS = 7, THREADS_WARN_DAYS = 14, THREADS_LATE_HOURS = 6, THREADS_REPLY_HOURS = 24, THREADS_ME_HOURS = 6;
var THREADS_MAX = 500; // characters a post; emojis count as their UTF-8 bytes

function threadsProps_() { return PropertiesService.getScriptProperties(); }
function threadsSaved_(key) { try { return JSON.parse(threadsProps_().getProperty(key) || 'null'); } catch (_) { return null; } }
function threadsHost_() { var me = threadsSaved_('THREADS_ME'); return me && me.host || THREADS_HOSTS[0]; }

// One call. GET params go in the address, POST params in the form body; the token goes with them and is cut out of any message.
// A Meta error throws its own words (error_user_msg or message, 300 characters) with code and is_transient attached.
function threads_(method, path, params, host) {
  var token = threadsProps_().getProperty('THREADS_TOKEN');
  if (!token) throw userError_('스크립트 속성에 THREADS_TOKEN(스레드 장기 토큰)을 넣어주세요.');
  var all = {}; Object.keys(params || {}).forEach(function(key) { all[key] = String(params[key]); }); all.access_token = token;
  var url = (host || threadsHost_()) + '/' + path; var options = { method: method, muteHttpExceptions: true };
  if (method === 'get') url += '?' + Object.keys(all).map(function(key) { return encodeURIComponent(key) + '=' + encodeURIComponent(all[key]); }).join('&');
  else options.payload = all;
  var response;
  try { response = UrlFetchApp.fetch(url, options); } catch (_) { throw userError_('Threads에 연결하지 못했어요. 잠시 후 다시 시도해주세요.'); } // the reason may hold the address
  var code = response.getResponseCode(); var body = null;
  try { body = JSON.parse(response.getContentText()); } catch (_) {}
  if (code === 200 && body && !body.error) return body;
  var meta = body && body.error || {};
  var error = userError_(('Threads 오류: ' + String(meta.error_user_msg || meta.message || code)).split(token).join('…').slice(0, 300));
  error.code = meta.code; error.transient = !!meta.is_transient || code >= 500; throw error;
}

// The account behind the token, read at most every THREADS_ME_HOURS (an hour after a failure), on both hosts.
function threadsMe_(force) {
  var saved = threadsSaved_('THREADS_ME');
  if (!force && saved && Date.now() - Number(saved.fetchedAt || 0) < (saved.error ? 3600e3 : THREADS_ME_HOURS * 3600e3)) return saved;
  var next = { fetchedAt: Date.now(), at: kst_(new Date()), hosts: {} }; var first = null;
  THREADS_HOSTS.forEach(function(host) {
    var name = host.split('.').pop();
    try {
      var me = threads_('get', 'v1.0/me', { fields: 'id,username' }, host);
      next.hosts[name] = 'ok';
      if (!next.host && /^\d+$/.test(String(me.id || ''))) { next.host = host; next.id = String(me.id); next.username = String(me.username || '').slice(0, 60); }
    } catch (error) { next.hosts[name] = String(error.message).slice(0, 200); first = first || error; }
  });
  if (!next.host) next.error = first ? first.message : '계정을 읽지 못했어요';
  threadsProps_().setProperty('THREADS_ME', JSON.stringify(next));
  return next;
}
function threadsUser_() {
  var me = threadsMe_();
  if (!me.id) me = threadsMe_(true);
  if (!me.id) throw userError_('스레드 계정을 읽지 못했어요: ' + (me.error || ''));
  return me.id;
}

// For `status` (no token in it): the account, both hosts, the token's refresh and end.
function statusThreads_() {
  var props = threadsProps_();
  if (!props.getProperty('THREADS_TOKEN')) return { token: false };
  var me = {}; try { me = threadsMe_(); } catch (error) { me = { error: error.userSafe ? error.message : '계정을 읽지 못했어요' }; }
  return { token: true, user: me.username || '', host: me.host || '', hosts: me.hosts || {}, meError: me.error || '', meAt: me.at || '',
    refreshedAt: props.getProperty('THREADS_TOKEN_AT') || '', expiresAt: props.getProperty('THREADS_TOKEN_EXPIRES') || '', error: threadsSaved_('THREADS_TOKEN_ERROR') };
}

// Once a day at most: a token THREADS_REFRESH_DAYS old gets a new 60-day one (GET /refresh_access_token, grant th_refresh_token).
// The docs: the token must be at least 24 hours old, not expired, with threads_basic. A private profile still refreshes, but its
// permission grant (90 days) does not grow — the owner allows the app again then. The first run only notes the day: the owner put
// the token in the same week, so a refresh then would be refused as too new.
function refreshThreadsToken_(now) {
  var props = threadsProps_(); var stamp = kst_(new Date(now));
  if (!props.getProperty('THREADS_TOKEN') || props.getProperty('THREADS_TOKEN_TRY') === stamp.slice(0, 10)) return;
  var last = kstTime_(props.getProperty('THREADS_TOKEN_AT'));
  if (!last) { props.setProperty('THREADS_TOKEN_AT', stamp); return; }
  if (now - last < THREADS_REFRESH_DAYS * 864e5) return;
  props.setProperty('THREADS_TOKEN_TRY', stamp.slice(0, 10));
  try {
    var body = threads_('get', 'refresh_access_token', { grant_type: 'th_refresh_token' });
    if (!body.access_token) throw userError_('새 토큰을 받지 못했어요.');
    props.setProperty('THREADS_TOKEN', String(body.access_token));
    props.setProperty('THREADS_TOKEN_AT', stamp);
    if (Number(body.expires_in) > 0) props.setProperty('THREADS_TOKEN_EXPIRES', kst_(new Date(now + Number(body.expires_in) * 1000)));
    props.deleteProperty('THREADS_TOKEN_ERROR');
  } catch (error) {
    props.setProperty('THREADS_TOKEN_ERROR', JSON.stringify({ at: stamp, message: error.userSafe ? error.message : '새로 고치지 못했어요' }));
  }
}

// Checks shared by 「게시」 and the trigger (the row may change in between). '' = fine.
function threadsImages_(entry) { return String(entry.threadsImages || '').split('\n').map(function(line) { return line.trim(); }).filter(Boolean); }
function threadsImageOk_(url) {
  var config = cloudinary_(); var match = /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/image\/upload\/(?:v\d+\/)?hikary\/threads\/[A-Za-z0-9_\/-]+\.(?:png|jpe?g)$/i.exec(url);
  return !!(config && match && match[1] === config.cloud);
}
// ponytail: a character above U+FFFF (most emojis) counts 4, everything else 1 — a 3-byte symbol (☀) is undercounted; count bytes
// exactly if Threads ever refuses a post near 500.
function threadsLength_(text) { var n = 0; for (var i = 0; i < text.length; i++) { var c = text.charCodeAt(i); if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; } else n++; } return n; }
function threadsLinks_(text) { var found = {}; (text.match(/https?:\/\/[^\s]+/g) || []).forEach(function(url) { found[url] = true; }); return Object.keys(found).length; }
function threadsProblem_(entry) {
  var images = threadsImages_(entry);
  if (images.length < 2 || images.length > 20) return '스레드 카드뉴스는 2~20장이어야 해요 (지금 ' + images.length + '장). 루미에게 「No.' + (entry.inpockNo || '○○○') + ' 스레드 올려줘」라고 해 주세요.';
  if (!images.every(threadsImageOk_)) return '스레드 이미지는 우리 Cloudinary의 hikary/threads/ 사진만 올려요.';
  var main = String(entry.threads || '').trim(), reply = String(entry.threadsReply || '').trim();
  if (!main) return '스레드 본글이 비어 있어요.';
  if (!reply) return '스레드 첫 답글이 비어 있어요.';
  if (threadsLength_(main) > THREADS_MAX) return '스레드 본글이 ' + THREADS_MAX + '자를 넘어요 (' + threadsLength_(main) + '자).';
  if (threadsLength_(reply) > THREADS_MAX) return '스레드 첫 답글이 ' + THREADS_MAX + '자를 넘어요 (' + threadsLength_(reply) + '자).';
  if (threadsLinks_(main) > 5 || threadsLinks_(reply) > 5) return '스레드 글 하나에 링크는 5개까지예요.';
  if (!/https:\/\/\S/.test(reply)) return '스레드 첫 답글에 링크가 없어요.';
  if (reply.indexOf('쿠팡 파트너스') < 0) return '스레드 첫 답글에 쿠팡 파트너스 고지 문구가 없어요.'; // never a link without the 고지
  if (!threadsProps_().getProperty('THREADS_TOKEN')) return '스크립트 속성에 THREADS_TOKEN(스레드 장기 토큰)을 넣어주세요.';
  return '';
}

// A container (or every one of a list) is ready when FINISHED. The docs: wait about 30 seconds, then ask. Asked twice here; not
// ready → false (the trigger tries again in 10 minutes with new containers; the old ones expire in 24 hours).
function threadsReady_(ids, firstWait) {
  ids = [].concat(ids);
  for (var round = 0; round < 2 && ids.length; round++) {
    Utilities.sleep(round ? 30000 : firstWait);
    ids = ids.filter(function(id) {
      var box = threads_('get', 'v1.0/' + id, { fields: 'status,error_message' });
      if (box.status === 'ERROR' || box.status === 'EXPIRED') throw userError_('스레드가 받지 않았어요 (' + box.status + (box.error_message ? ' · ' + String(box.error_message).slice(0, 100) : '') + ').');
      return box.status !== 'FINISHED';
    });
  }
  return !ids.length;
}

// Time trigger part (Publish.js syncPublishing): the token's refresh, then one due post — or, with none due, one missing first reply.
function syncThreads_() {
  if (!threadsProps_().getProperty('THREADS_TOKEN')) return;
  var now = Date.now();
  refreshThreadsToken_(now);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return; // a save is running; the next run catches up
  try {
    var sheet = getContentSheet_(); var rows = readSheetRows_(sheet); var due = -1, reply = -1;
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i][0]) continue;
      var entry = rowEntry_(rows[i]); var at = kstTime_(entry.threadsDate);
      if (entry.threadsStatus === '예약됨' && at <= now) {
        if (!entry.threadsPostId && now - at > THREADS_LATE_HOURS * 3600e3) { // the trigger stood still: never post days late
          entry.threadsStatus = '오류'; setPublishError_(entry, 'threads', '예약 시각이 ' + THREADS_LATE_HOURS + '시간 넘게 지나 올리지 않았어요 — 다시 게시해 주세요.');
          writeEntry_(sheet, i + 2, entry);
        } else if (due < 0) due = i;
      } else if (entry.threadsStatus === '업로드완료' && /^\d+$/.test(entry.threadsPostId) && now - at < THREADS_REPLY_HOURS * 3600e3 && reply < 0) reply = i;
    }
    var pick = due >= 0 ? due : reply;
    // ponytail: the ledger lock is held while Threads works (about a minute, once a day) — a web save then is told to try again.
    // Release it and write only the threads cells afterwards if that ever bothers.
    if (pick >= 0) postThreads_(sheet, pick + 2, rowEntry_(rows[pick]));
  } finally { lock.releaseLock(); }
}

// One product: carousel → publish → (the post id is written at once, so it is never posted twice) → permalink → first reply.
// 「스레드 게시 ID」 is 「본글 ID」, then 「본글 ID/답글 ID」 once the reply is up.
function postThreads_(sheet, rowNumber, entry) {
  var ids = String(entry.threadsPostId || '').split('/'); var main = ids[0] || '';
  try {
    var user = threadsUser_();
    if (!main) {
      var problem = threadsProblem_(entry); if (problem) throw userError_(problem);
      var children = threadsImages_(entry).map(function(url) { return threads_('post', 'v1.0/' + user + '/threads', { media_type: 'IMAGE', image_url: url, is_carousel_item: 'true' }).id; });
      // v2.30.1: the photos must be FINISHED before the carousel names them — 291 was bundled while one was still processing.
      var box = threadsReady_(children, 30000) && threads_('post', 'v1.0/' + user + '/threads', { media_type: 'CAROUSEL', children: children.join(','), text: entry.threads.trim() }).id;
      if (!box || !threadsReady_(box, 30000)) {
        setPublishError_(entry, 'threads', '스레드가 사진을 아직 처리하는 중이에요 — 10분 뒤에 다시 올려요.');
        writeEntry_(sheet, rowNumber, entry); return;
      }
      main = String(threads_('post', 'v1.0/' + user + '/threads_publish', { creation_id: box }).id);
      entry.threadsPostId = main; entry.threadsStatus = '업로드완료'; entry.threadsDate = kst_(new Date()); entry.threadsLink = '';
      setPublishError_(entry, 'threads', '첫 답글(링크)을 다는 중이에요.');
      writeEntry_(sheet, rowNumber, entry);
      try {
        var post = threads_('get', 'v1.0/' + main, { fields: 'permalink,timestamp' });
        if (/^https:\/\/\S+$/.test(post.permalink || '')) entry.threadsLink = post.permalink;
        if (post.timestamp && !isNaN(new Date(post.timestamp).getTime())) entry.threadsDate = kst_(new Date(post.timestamp));
      } catch (_) {} // the post is up either way; the link can be recorded by hand
    }
    var answer = threads_('post', 'v1.0/' + user + '/threads', { media_type: 'TEXT', text: String(entry.threadsReply || '').trim(), reply_to_id: main }).id;
    if (!threadsReady_(answer, 3000)) throw userError_('답글을 아직 처리하는 중이에요.');
    // ponytail: an answer lost after Threads published the reply leaves no reply id here, and the next run replies again — rare.
    entry.threadsPostId = main + '/' + threads_('post', 'v1.0/' + user + '/threads_publish', { creation_id: answer }).id;
    setPublishError_(entry, 'threads', '');
  } catch (error) {
    var message = error && error.userSafe ? error.message : '스레드에 올리는 중 오류가 났어요.';
    if (main) setPublishError_(entry, 'threads', '첫 답글(링크)을 못 달았어요 — 올라간 뒤 ' + THREADS_REPLY_HOURS + '시간까지 10분마다 다시 달아요: ' + message);
    // v2.30.1: Meta's "The children with IDs … are invalid, nonexistent, or expired" (291) is a photo not ready yet — try again too.
    else if (error && (error.transient || /children .*(invalid|nonexistent|expired)/i.test(error.message))) setPublishError_(entry, 'threads', message + ' — 10분 뒤에 다시 올려요.');
    else { entry.threadsStatus = '오류'; setPublishError_(entry, 'threads', message); }
  }
  writeEntry_(sheet, rowNumber, entry);
}
