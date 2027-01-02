// v2.25.0: 롱폼(말랑이 스토리) — the web's 「콘텐츠 › 롱폼」 tab and each episode's page (소통 · 소재 · 정보).
// HIKARY님: "콘텐츠 메뉴에 탭으로 숏폼 / 롱폼 나누고 … 클릭하면 소통이나 소재나 그런걸 관리하는 페이지" · "의견대로 하고" (2026-12-01).
// Two sources joined by the EP number:
//   - the owner's Google Drive 「[개인자료] › SNS Content Manager › 말랑이스토리 › EP03-난중일기」 — what is being made: the 소통 folder
//     (Lumi ↔ 조이, the owner's ChatGPT, md messages 「05_루미_주제.md」) and the episode's documents and images. Read only (scope drive.readonly).
//   - the ledger tab 「롱폼」 — when and where it went out: 단계 · 공개일 · YouTube links · 썸네일 · 메모, one row per EP, written by
//     tools/register.mjs longform (and later by the web).
// The web sends only an EP number (and, for longformDoc, a file name that must be one of that episode's own md files); the server walks
// 말랑이스토리 → EP.. → 소통 · 영상제작이미지 itself, so no other part of the Drive can be asked for.
var LONGFORM_SHEET = '롱폼';
var LONGFORM_HEADERS = ['EP', '제목', '주제', '단계', '공개일', '본편 링크', '쇼츠 링크', '썸네일', '메모', '고친 때'];
var LONGFORM_KEYS = ['ep', 'title', 'topic', 'stage', 'publishAt', 'videoLink', 'shortsLink', 'thumbUrl', 'memo', 'updatedAt'];
// CLAUDE.md §9 「한 편의 순서」. 대본 컨펌 · 완성 컨펌 are the owner's turn.
var LONGFORM_STAGES = ['기획', '대본', '그림', '대본 컨펌', '녹화', '완성 컨펌', '예약', '공개'];
var LONGFORM_PATH = ['[개인자료]', 'SNS Content Manager', '말랑이스토리'];
var LONGFORM_CACHE_SECONDS = 600; // an episode's Drive summary (documents, image counts); the 소통 list itself is read every time
// v2.33.0 (2027-01-02, HIKARY님 "응, 맡겨"): the list took 46 s with 13 EPs, because every 공개 EP was read from Drive again each time. A 공개 EP's
// list line is now read once and kept: LONGFORM_KEPT_0 = EP1–9, LONGFORM_KEPT_1 = EP10–19 … { ep: { row, id, drive } } — ten lines of about
// 0.5 KB stay under the 9 KB one property holds (CacheService forgets after 6 hours at most).
var LONGFORM_KEPT = 'LONGFORM_KEPT_';
var LONGFORM_LIST_MS = 8000; // a list call starts no more unkept 공개 EPs after this: one takes about 4 s, and the web waits 20 s
var SOTONG_FILE = /^(\d{1,4})_([^_]+)_(.+)\.md$/i;
var SOTONG_MAX_BYTES = 200000;

// ── the ledger tab 「롱폼」 (made on the first save; a read never makes it)
function longformSheet_(create) {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw userError_('SHEET_ID를 설정해주세요.');
  var book = SpreadsheetApp.openById(id); var sheet = book.getSheetByName(LONGFORM_SHEET);
  if (!sheet) {
    if (!create) return null;
    sheet = book.insertSheet(LONGFORM_SHEET);
    sheet.getRange(1, 1, 1, LONGFORM_HEADERS.length).setValues([LONGFORM_HEADERS]); sheet.setFrozenRows(1);
    return sheet;
  }
  if (JSON.stringify(sheet.getRange(1, 1, 1, LONGFORM_HEADERS.length).getDisplayValues()[0]) !== JSON.stringify(LONGFORM_HEADERS)) throw userError_('「롱폼」 탭의 칸이 예상과 달라요. 데이터를 보호하기 위해 작업을 중단했어요.');
  return sheet;
}
function longformRows_(sheet) { return !sheet || sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, LONGFORM_HEADERS.length).getDisplayValues(); }
function longformRow_(row) {
  var item = {}; LONGFORM_KEYS.forEach(function(key, i) { item[key] = String(row[i] == null ? '' : row[i]); });
  item.ep = Number(item.ep) || 0;
  item.revision = hash_(JSON.stringify(row.map(String)));
  return item;
}
function readLongformSheet_() { return longformRows_(longformSheet_(false)).map(longformRow_).filter(function(item) { return item.ep > 0; }); }
function longformEp_(value) {
  var ep = typeof value === 'number' ? value : NaN;
  if (!(ep >= 1 && ep <= 999 && Math.floor(ep) === ep)) throw userError_('EP 번호는 1~999 숫자예요.');
  return ep;
}
var YOUTUBE_LINK = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/[^\s]+$/i;
var CLOUDINARY_IMAGE = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\/.,-]+$/;
function longformField_(key, value) {
  var text = field_(value, key === 'memo' ? 2000 : key === 'title' ? 200 : key === 'topic' ? 80 : 2000);
  if (key === 'stage' && text && LONGFORM_STAGES.indexOf(text) < 0) throw userError_('단계는 ' + LONGFORM_STAGES.join(' · ') + ' 중 하나예요.');
  if (key === 'publishAt' && text && !/^\d{4}-\d{2}-\d{2}( ([01]\d|2[0-3]):[0-5]\d)?$/.test(text)) throw userError_('공개일은 2026-12-05 08:00처럼 넣어주세요.');
  if ((key === 'videoLink' || key === 'shortsLink') && text && !YOUTUBE_LINK.test(text)) throw userError_('본편 · 쇼츠 링크는 유튜브 주소만 받아요.');
  if (key === 'thumbUrl' && text && !CLOUDINARY_IMAGE.test(text)) throw userError_('썸네일은 Cloudinary 이미지 주소만 받아요.');
  return text;
}
// { ep, title?, topic?, stage?, publishAt?, videoLink?, shortsLink?, thumbUrl?, memo?, revision? } — only the keys sent change.
// v2.28.0 onlyEmpty (the 10-minute 자동 채우기, never from the web or the tool): under the lock, a link that is no longer empty
// stays, and 단계 moves only from 예약 or empty — what someone put since the trigger read the row wins.
function saveLongform_(input, onlyEmpty) {
  var ep = longformEp_(input && input.ep); var changes = {};
  LONGFORM_KEYS.forEach(function(key) { if (key !== 'ep' && key !== 'updatedAt' && input[key] !== undefined) changes[key] = longformField_(key, input[key]); });
  if (!Object.keys(changes).length) throw userError_('바꿀 칸이 없어요.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw userError_('다른 저장 작업이 진행 중이에요. 잠시 후 다시 시도해주세요.');
  try {
    var sheet = longformSheet_(true); var rows = longformRows_(sheet);
    var index = rows.findIndex(function(row) { return Number(row[0]) === ep; });
    var existing = index >= 0 ? longformRow_(rows[index]) : null;
    if (input.revision && (!existing || input.revision !== existing.revision)) throw userError_('다른 곳에서 이 편이 바뀌었어요. 새로고침한 뒤 다시 저장해주세요.');
    var item = existing || { ep: ep };
    if (onlyEmpty) Object.keys(changes).forEach(function(key) { if (key === 'stage' ? ['', '예약'].indexOf(item.stage || '') < 0 : item[key]) delete changes[key]; });
    if (!Object.keys(changes).length) return { episode: existing };
    Object.keys(changes).forEach(function(key) { item[key] = changes[key]; });
    item.updatedAt = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    // Text cells (a leading '), so Sheets keeps 「2026-12-05 08:00」 as written; a formula-looking memo stays text too.
    var output = LONGFORM_KEYS.map(function(key) { return key === 'ep' ? ep : "'" + String(item[key] || ''); });
    var rowNumber = index >= 0 ? index + 2 : Math.max(2, sheet.getLastRow() + 1);
    if (rowNumber > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 20);
    sheet.getRange(rowNumber, 1, 1, LONGFORM_HEADERS.length).setValues([output]); SpreadsheetApp.flush();
    return { episode: longformRow_(sheet.getRange(rowNumber, 1, 1, LONGFORM_HEADERS.length).getDisplayValues()[0]) };
  } finally { lock.releaseLock(); }
}

// ── Drive
function driveTime_(date) { return date ? Utilities.formatDate(date, 'Asia/Seoul', 'yyyy-MM-dd HH:mm') : ''; }
// 말랑이스토리: the script property LONGFORM_DRIVE_FOLDER when set; otherwise walked down from My Drive by name once and saved.
function longformRoot_() {
  var props = PropertiesService.getScriptProperties(); var id = props.getProperty('LONGFORM_DRIVE_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { throw userError_('스크립트 속성 LONGFORM_DRIVE_FOLDER의 폴더를 열지 못했어요. 말랑이스토리 폴더 ID를 다시 넣어 주세요.'); } }
  var folder = DriveApp.getRootFolder();
  LONGFORM_PATH.forEach(function(name) {
    var found = folder.getFoldersByName(name);
    if (!found.hasNext()) throw userError_('말랑이스토리 폴더를 못 찾았어요. 옮겼거나 이름을 바꿨다면 스크립트 속성 LONGFORM_DRIVE_FOLDER에 폴더 ID를 넣어 주세요.');
    folder = found.next();
  });
  props.setProperty('LONGFORM_DRIVE_FOLDER', folder.getId());
  return folder;
}
// EP folders right under 말랑이스토리: 「EP03-난중일기」 (EP3 · EP03 are both 3). Two folders with one number is an error.
function longformFolders_() {
  var list = []; var folders = longformRoot_().getFolders();
  while (folders.hasNext()) {
    var folder = folders.next(); var match = /^EP0*(\d{1,3})-(.+)$/i.exec(folder.getName());
    if (!match) continue;
    var ep = Number(match[1]);
    if (list.some(function(item) { return item.ep === ep; })) throw userError_('드라이브에 EP' + ep + ' 폴더가 둘 있어요. 하나만 남겨 주세요.');
    list.push({ ep: ep, name: folder.getName(), topic: match[2].trim(), folder: folder });
  }
  return list.sort(function(a, b) { return b.ep - a.ep; });
}
function longformFolder_(ep) {
  var found = longformFolders_().filter(function(item) { return item.ep === ep; })[0];
  if (!found) throw userError_('드라이브에 EP' + ep + ' 폴더가 없어요.');
  return found;
}
function subFolder_(folder, name) { var found = folder.getFoldersByName(name); return found.hasNext() ? found.next() : null; }
function filesOf_(folder) { var list = []; if (!folder) return list; var files = folder.getFiles(); while (files.hasNext()) list.push(files.next()); return list; }
function foldersOf_(folder) { var list = []; if (!folder) return list; var folders = folder.getFolders(); while (folders.hasNext()) list.push(folders.next()); return list; }
// A file's text, cached by id + last change (sent files are never edited, so a second look reads nothing from Drive).
function driveText_(file) {
  var cache = CacheService.getScriptCache(); var key = 'drivetext:' + file.getId() + ':' + file.getLastUpdated().getTime();
  var hit = cache.get(key); if (hit !== null) return hit;
  var text = file.getBlob().getDataAsString('UTF-8').replace(/^﻿/, '');
  if (text.length <= 30000) cache.put(key, text, 21600); // ponytail: a value is at most 100KB; Korean is 3 bytes a character
  return text;
}

// ── 소통: 「번호_보낸쪽_주제.md」. 보낸 쪽 루미 · 조이 · HIKARY — 조이 is ChatGPT (HIKARY님: "지피티 이름을 조이로 했어", 2026-12-01),
// and GPT · 챗GPT · ChatGPT read as 조이 too. A ChatGPT answer named HIKARY before the rule (EP03 02 · 04) stays HIKARY.
function sotongFrom_(raw) {
  var name = String(raw).trim();
  if (/^(조이|gpt|chatgpt|챗gpt|챗지피티|지피티)$/i.test(name)) return '조이';
  if (/^hikary$/i.test(name)) return 'HIKARY';
  return name;
}
// Who is next after the last message: 루미 wrote → 조이's answer; 조이 or HIKARY wrote → Lumi's look. Anyone else → nobody known.
function sotongWaiting_(last) { return !last ? '' : last.from === '루미' ? '조이' : last.from === '조이' || last.from === 'HIKARY' ? '루미' : ''; }
function sotongList_(folder) {
  var talk = subFolder_(folder, '소통'); var messages = [], others = [];
  filesOf_(talk).forEach(function(file) {
    var name = file.getName(); if (!/\.md$/i.test(name)) return; // desktop.ini, pictures
    var match = SOTONG_FILE.exec(name); if (!match) { others.push(name); return; }
    var created = file.getDateCreated(), updated = file.getLastUpdated(); var from = sotongFrom_(match[2]);
    messages.push({ no: Number(match[1]), from: from, side: from === '루미' ? 'left' : 'right', topic: match[3].replace(/-/g, ' ').trim(), file: name, id: file.getId(), url: file.getUrl(),
      at: driveTime_(created), edited: updated.getTime() - created.getTime() > 120000 ? driveTime_(updated) : '', size: file.getSize(), handle: file });
  });
  messages.sort(function(a, b) { return a.no - b.no || a.at.localeCompare(b.at); });
  return { folder: talk, messages: messages, others: others.sort() };
}
function sotongSummary_(list) {
  var last = list.messages[list.messages.length - 1];
  return { count: list.messages.length, last: last ? { no: last.no, from: last.from, at: last.at } : null, waiting: sotongWaiting_(last), folderUrl: list.folder ? list.folder.getUrl() : '' };
}
function readSotong_(input) {
  var found = longformFolder_(longformEp_(input && input.ep)); var list = sotongList_(found.folder);
  var messages = list.messages.map(function(item) {
    var out = {}; Object.keys(item).forEach(function(key) { if (key !== 'handle') out[key] = item[key]; });
    if (item.size > SOTONG_MAX_BYTES) { out.text = ''; out.tooLong = true; } else out.text = driveText_(item.handle);
    return out;
  });
  var summary = sotongSummary_(list);
  return { ep: found.ep, name: found.name, folderUrl: summary.folderUrl, episodeUrl: found.folder.getUrl(), waiting: summary.waiting, messages: messages, others: list.others, checkedAt: driveTime_(new Date()) };
}

// ── 소재: the episode's documents (newest version of each kind) and how many of the planned pictures are in.
var DOC_KINDS = [['대본', /대본.*\.md$/i], ['스토리보드', /스토리보드.*\.md$/i], ['이미지 스토리보드', /스토리보드.*\.pdf$/i], ['필요이미지목록', /필요이미지목록.*\.md$/i]];
function docVersion_(name) { var match = /_v(\d+)\.[a-z0-9]+$/i.exec(name); return match ? Number(match[1]) : 1; }
function docKind_(name) { if (/필요이미지목록/.test(name)) return /\.md$/i.test(name) ? '필요이미지목록' : ''; for (var i = 0; i < DOC_KINDS.length; i++) if (DOC_KINDS[i][1].test(name)) return DOC_KINDS[i][0]; return ''; }
function fileKind_(name) { return /\.zip$/i.test(name) ? 'ZIP' : /\.(png|jpe?g|webp)$/i.test(name) ? '그림' : /\.pdf$/i.test(name) ? 'PDF' : /\.md$/i.test(name) ? '글' : '파일'; }
function fileInfo_(file) { return { name: file.getName(), url: file.getUrl(), updated: driveTime_(file.getLastUpdated()), size: file.getSize() }; }
function pickDocs_(files) {
  var byKind = {};
  files.forEach(function(file) { var kind = docKind_(file.getName()); if (kind) (byKind[kind] = byKind[kind] || []).push(file); });
  return DOC_KINDS.map(function(kind) {
    var list = (byKind[kind[0]] || []).sort(function(a, b) { return docVersion_(b.getName()) - docVersion_(a.getName()) || b.getLastUpdated() - a.getLastUpdated(); });
    if (!list.length) return null;
    var doc = fileInfo_(list[0]); doc.kind = kind[0]; doc.version = docVersion_(list[0].getName()); doc.md = /\.md$/i.test(doc.name);
    doc.older = list.slice(1).map(function(file) { return file.getName(); });
    return doc;
  }).filter(Boolean);
}
// 필요이미지목록 (the ChatGPT guide's shape): 「### 02 `02_inventory_gap.png` · 1차」 lines are the cuts and their originals, and every
// `02-말랑이A.png` in the tables is a layer. Nothing in that shape → no plan (the page shows plain counts).
// A cut made in editing has no original of its own (기획팀 2026-12-02 — EP03 09 · 23 · 38 · 40 · 52): its part of the list says it
// reuses other cuts (재사용 · 합성해 사용 · 합성 원본 · 프리컴프), lists no layer of its own and is not 「원본 한 장」. Cuts that reuse a
// background but draw their own characters (17 · 44 · 45 · 47 in EP03) list their own layers, so they still need an original.
var REUSED_CUT = /재사용|합성해 사용|합성 원본|프리컴프/, OWN_ORIGINAL = /원본 한 장/;
function imagePlan_(text) {
  var cuts = [], layers = [], seen = {}, match, heads = [];
  var cutLine = /^###\s+(\d{1,3}[a-z]?)\s+`([^`]+\.png)`.*$/gim;
  while ((match = cutLine.exec(text))) heads.push({ no: match[1], original: match[2], at: match.index, from: match.index + match[0].length });
  heads.forEach(function(head, i) {
    var body = text.slice(head.from, i + 1 < heads.length ? heads[i + 1].at : text.length).split(/^##\s/m)[0]; // up to the next cut or section
    var own = body.indexOf('`' + head.no + '-') >= 0;
    cuts.push({ no: head.no, original: head.original, reused: REUSED_CUT.test(body) && !OWN_ORIGINAL.test(body) && !own });
  });
  var layer = /`(\d{2,3}[a-z]?-[^`\/]+\.png)`/gi;
  while ((match = layer.exec(text))) if (!seen[match[1]]) { seen[match[1]] = true; layers.push(match[1]); }
  return cuts.length || layers.length ? { cuts: cuts, layers: layers } : null;
}
// PNG names under 애니메이션 레이어 — right under it and in each cut folder. One Drive search per 20 folders, not one call per folder.
function layerNames_(layerFolder, cutFolders) {
  var names = {};
  filesOf_(layerFolder).forEach(function(file) { names[file.getName()] = true; });
  for (var i = 0; i < cutFolders.length; i += 20) {
    var query = '(' + cutFolders.slice(i, i + 20).map(function(folder) { return "'" + folder.getId() + "' in parents"; }).join(' or ') + ') and trashed = false';
    var found = DriveApp.searchFiles(query);
    while (found.hasNext()) names[found.next().getName()] = true;
  }
  return Object.keys(names).filter(function(name) { return /\.png$/i.test(name); });
}
function longformMaterials_(found) {
  var direct = filesOf_(found.folder); var docs = pickDocs_(direct);
  var media = subFolder_(found.folder, '영상제작이미지');
  var mediaFiles = filesOf_(media);
  var originalsFolder = media && subFolder_(media, '01_컷별_원본'); var layerFolder = media && subFolder_(media, '애니메이션 레이어');
  var originals = filesOf_(originalsFolder).map(function(file) { return file.getName(); }).filter(function(name) { return /\.png$/i.test(name); });
  var cutFolders = foldersOf_(layerFolder); var layers = layerNames_(layerFolder, cutFolders);
  // The plan: the episode folder's newest list, else a copy inside 영상제작이미지.
  var listFile = (function() {
    var pick = function(files) { return files.filter(function(file) { return /필요이미지목록.*\.md$/i.test(file.getName()); }).sort(function(a, b) { return docVersion_(b.getName()) - docVersion_(a.getName()); })[0]; };
    return pick(direct) || pick(mediaFiles);
  })();
  var plan = listFile ? imagePlan_(driveText_(listFile)) : null;
  var images = { list: listFile ? listFile.getName() : '', originals: [originals.length, 0], layers: [layers.length, 0], edits: 0, cuts: [], outside: [],
    originalsUrl: originalsFolder ? originalsFolder.getUrl() : '', layersUrl: layerFolder ? layerFolder.getUrl() : '' };
  if (plan) {
    var haveOriginal = {}; originals.forEach(function(name) { haveOriginal[name] = true; });
    var haveLayer = {}; layers.forEach(function(name) { haveLayer[name] = true; });
    var folderOf = {}; cutFolders.forEach(function(folder) { var match = /^(\d{1,3}[a-z]?)컷$/.exec(folder.getName()); if (match) folderOf[match[1]] = folder.getUrl(); });
    var byCut = {}; plan.layers.forEach(function(name) { var cut = /^(\d{2,3}[a-z]?)-/.exec(name)[1]; var c = byCut[cut] = byCut[cut] || [0, 0]; c[1]++; if (haveLayer[name]) c[0]++; });
    var cutNos = plan.cuts.map(function(cut) { return cut.no; }); Object.keys(byCut).forEach(function(no) { if (cutNos.indexOf(no) < 0) cutNos.push(no); });
    images.cuts = cutNos.map(function(no) {
      var cut = plan.cuts.filter(function(item) { return item.no === no; })[0]; var have = cut ? !!haveOriginal[cut.original] : null;
      return { no: no, original: have, edit: !!(cut && cut.reused && !have), layers: byCut[no] || [0, 0], folderUrl: folderOf[no] || '' };
    });
    // 원본 n/m: m leaves out the cuts made in editing — unless their original came anyway (then it is just 있음).
    var edits = plan.cuts.filter(function(cut) { return cut.reused && !haveOriginal[cut.original]; }).length;
    images.originals = [plan.cuts.filter(function(cut) { return haveOriginal[cut.original]; }).length, plan.cuts.length - edits];
    images.edits = edits;
    images.layers = [plan.layers.filter(function(name) { return haveLayer[name]; }).length, plan.layers.length];
    images.outside = layers.filter(function(name) { return plan.layers.indexOf(name) < 0; }).sort();
  }
  var usedNames = {}; docs.forEach(function(doc) { usedNames[doc.name] = true; doc.older.forEach(function(name) { usedNames[name] = true; }); });
  var files = direct.filter(function(file) { return !usedNames[file.getName()] && !/^desktop\.ini$/i.test(file.getName()); }).concat(mediaFiles.filter(function(file) { return !/^desktop\.ini$/i.test(file.getName()); }))
    .map(function(file) { var info = fileInfo_(file); info.kind = fileKind_(info.name); return info; });
  return { docs: docs, images: images, files: files, mediaUrl: media ? media.getUrl() : '' };
}
// The Drive side of one episode, cached 10 minutes (refresh skips the cache). The list and the page share it.
function longformDrive_(found, refresh) {
  var cache = CacheService.getScriptCache(); var key = 'longform:drive:' + found.folder.getId();
  var hit = !refresh && cache.get(key); if (hit) return JSON.parse(hit);
  var materials = longformMaterials_(found);
  var drive = { name: found.name, topic: found.topic, folderUrl: found.folder.getUrl(), docs: materials.docs, images: materials.images, files: materials.files, mediaUrl: materials.mediaUrl, checkedAt: driveTime_(new Date()) };
  var text = JSON.stringify(drive); if (text.length < 30000) cache.put(key, text, LONGFORM_CACHE_SECONDS);
  return drive;
}
function driveTrouble_(error) { return error && error.userSafe ? error.message : '드라이브를 읽지 못했어요. 배포 뒤 Apps Script 편집기에서 checkLongformDrive를 한 번 실행해 드라이브 읽기를 허용해 주세요.'; }

// ── 유튜브 공개 숫자 (v2.26.0, 사람 승인 "공개 숫자부터" 2026-12-02): views · likes · comments of each EP's 본편 · 쇼츠 link and the
// 말랑이 스토리 channel's subscribers (YPP needs 1,000). YouTube Data API v3 (videos.list · channels.list, part statistics — 1 unit a
// call, 50 videos a call; the day has 10,000) with an API key in the script property YOUTUBE_API_KEY (the owner's own Google Cloud
// project): public numbers need no sign-in. First tried as the advanced service with youtube.readonly, but the consent failed
// (「이 계정으로 사용할 수 없는 서비스」, also in a private window, 2026-12-02) and a scope nobody can grant stops the 10-minute trigger
// too — a key asks for no consent at all. Kept in the script property LONGFORM_YOUTUBE and read again when it is 6 hours old, when a
// link has no numbers yet, or on ↻ (at most once a minute). A video that is not public — private, scheduled, or not found with a key —
// is { public: false }: 「공개 전」 on the web.
// Not here (later, 기획팀): watch time · average view · impressions CTR (YouTube Analytics, owner-only data of the brand account).
var MALANG_CHANNEL = 'UCF0h5zdcpsJAx7m4wITKscA';
var YOUTUBE_PROP = 'LONGFORM_YOUTUBE', YOUTUBE_FRESH_MS = 6 * 3600000, YOUTUBE_API = 'https://www.googleapis.com/youtube/v3/';
// The key goes in a header, not the address, so it never shows in a logged URL or an error message.
function youtubeGet_(key, path, params) {
  var query = Object.keys(params).map(function(name) { return name + '=' + encodeURIComponent(params[name]); }).join('&');
  var response = UrlFetchApp.fetch(YOUTUBE_API + path + '?' + query, { headers: { 'X-goog-api-key': key }, muteHttpExceptions: true });
  var body = {}; try { body = JSON.parse(response.getContentText() || '{}'); } catch (_) {}
  if (response.getResponseCode() !== 200) throw new Error((body.error && body.error.message) || 'HTTP ' + response.getResponseCode());
  return body;
}
function youtubeId_(url) { var match = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})(?![\w-])/.exec(url || ''); return match ? match[1] : ''; }
function youtubeSaved_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(YOUTUBE_PROP) || '{}') || {}; } catch (_) { return {}; } }
function youtubeCount_(value) { return value === undefined || value === null || value === '' ? null : Number(value); } // hidden likes come without a number
function longformYoutube_(rows, refresh) {
  var saved = youtubeSaved_(); var now = Date.now(); var ids = [];
  rows.forEach(function(row) { [row.videoLink, row.shortsLink].forEach(function(url) { var id = youtubeId_(url); if (id && ids.indexOf(id) < 0) ids.push(id); }); });
  var known = saved.videos || {};
  var due = !saved.atMs || now - saved.atMs > YOUTUBE_FRESH_MS || ids.some(function(id) { return !known[id]; }) || (refresh && now - saved.atMs > 60000);
  if (!due || (!refresh && saved.errorMs && now - saved.errorMs < 600000)) return saved; // after a failure, wait 10 minutes unless ↻
  var props = PropertiesService.getScriptProperties(); var key = props.getProperty('YOUTUBE_API_KEY');
  if (!key) { saved.error = '유튜브 숫자를 읽으려면 스크립트 속성 YOUTUBE_API_KEY에 유튜브 API 키를 넣어 주세요 (SETUP v3.13.0).'; return saved; } // no wait: read as soon as it is in
  try {
    var videos = {};
    for (var i = 0; i < ids.length; i += 50) {
      (youtubeGet_(key, 'videos', { part: 'statistics,status', id: ids.slice(i, i + 50).join(','), maxResults: 50 }).items || []).forEach(function(item) {
        var stats = item.statistics || {}, status = item.status || {};
        videos[item.id] = status.privacyStatus && status.privacyStatus !== 'public' ? { public: false, status: status.privacyStatus }
          : { public: true, views: youtubeCount_(stats.viewCount), likes: youtubeCount_(stats.likeCount), comments: youtubeCount_(stats.commentCount) };
      });
    }
    ids.forEach(function(id) { if (!videos[id]) videos[id] = { public: false, status: '' }; });
    var channel = (youtubeGet_(key, 'channels', { part: 'statistics', id: MALANG_CHANNEL }).items || [])[0]; var cs = channel && channel.statistics || {};
    var fresh = { at: driveTime_(new Date(now)), atMs: now, videos: videos, error: '',
      channel: channel ? { subscribers: cs.hiddenSubscriberCount ? null : youtubeCount_(cs.subscriberCount), views: youtubeCount_(cs.viewCount), videos: youtubeCount_(cs.videoCount) } : null };
    props.setProperty(YOUTUBE_PROP, JSON.stringify(fresh));
    return fresh;
  } catch (error) {
    var why = String(error && error.message || error).slice(0, 160);
    console.info('youtube: ' + why);
    saved.error = '유튜브 숫자를 읽지 못했어요 — ' + why + (saved.at ? ' (' + saved.at + ' 숫자를 보여 줘요)' : '') + '. 키가 맞는지 · YouTube Data API v3가 켜져 있는지 봐 주세요.';
    saved.errorMs = now; props.setProperty(YOUTUBE_PROP, JSON.stringify(saved));
    return saved;
  }
}
// One EP's numbers: { video, shorts } — each null (no link) or what longformYoutube_ kept for that id.
function episodeYoutube_(sheet, youtube) {
  if (!sheet) return null;
  var pick = function(url) { var id = youtubeId_(url); return id ? (youtube.videos && youtube.videos[id]) || null : null; };
  return { video: pick(sheet.videoLink), shorts: pick(sheet.shortsLink) };
}
function youtubeHead_(youtube) {
  var find = PropertiesService.getScriptProperties().getProperty(FIND_PROP) || ''; // v2.28.0: a failed 자동 채우기 shows where the numbers' trouble does
  return { channel: youtube.channel || null, youtubeAt: youtube.at || '', youtubeError: [youtube.error, find && '공개 영상 자동 채우기 — ' + find].filter(Boolean).join(' · ') };
}

// ── v2.28.0 공개 뒤 자동 채우기 (사람 승인 "글케하고 … 반자동으로 하자" 2026-12-04 — "수동은 답이 아닌거 같고"): once an EP's 공개일
// has passed, the 10-minute trigger (syncPublishing) reads the 말랑이 스토리 channel's public uploads with the same key and fills that
// EP's empty 본편 · 쇼츠 링크, and moves 예약 → 공개 once its 본편 is public.
// A video is an EP's when it went public within an hour of the 공개일 (EP01 · 02: 본편 and 쇼츠 both went out at 08:00:00–08:00:32), or
// when its title holds the EP's 제목, or starts with the 제목's part before 「?」「—」… (EP01's 쇼츠 「소리가 하루 동안 사라진다면? 6시
// 무대는 열릴까」) — and it is not older than an hour before the 공개일. 4 minutes or longer = 본편, up to 3 = 쇼츠 (shorts may be 3
// minutes since 2024-10; ours are 30–50 s, 본편 5–10 min). Unsure means left empty — a wrong link is worse than an empty one (기획팀):
// a video that fits two EPs, two 본편 or two 쇼츠 for one EP, a length in between, a video already linked to any EP.
// Called only while an EP is up to 14 days past its 공개일 and still missing a link or 공개, so most runs call nothing; a run that
// does spends 2 units (playlistItems + videos) of the day's 10,000. Scheduled and private videos are not seen with a key — no sign-in here.
var FIND_PROP = 'LONGFORM_FIND', FIND_WINDOW_MS = 3600000, FIND_DAYS = 14;
function longformMissing_(row, now) {
  var at = kstTime_(row.publishAt);
  return !!at && at <= now && now - at <= FIND_DAYS * 864e5 && (!row.videoLink || !row.shortsLink || ['', '예약'].indexOf(row.stage) >= 0);
}
function titleKey_(text) { return String(text || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); }
function longformFits_(video, row) {
  var at = kstTime_(row.publishAt);
  if (!at || video.at < at - FIND_WINDOW_MS) return false;
  if (Math.abs(video.at - at) <= FIND_WINDOW_MS) return true;
  var title = titleKey_(video.title), whole = titleKey_(row.title), head = titleKey_(String(row.title || '').split(/[?!？！—–|:·,]/)[0]);
  return (whole.length >= 6 && title.indexOf(whole) >= 0) || (head.length >= 6 && title.indexOf(head) === 0); // a short 제목 would be inside anything
}
function isoSeconds_(text) { var m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(text || ''); return m ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0; }
// The channel's newest 50 uploads that a key can see, public ones only: { id, title, at (ms), kind: 'video' · 'shorts' · '' }.
function malangUploads_(key) {
  var ids = (youtubeGet_(key, 'playlistItems', { part: 'contentDetails', playlistId: 'UU' + MALANG_CHANNEL.slice(2), maxResults: 50 }).items || [])
    .map(function(item) { return item.contentDetails && item.contentDetails.videoId; }).filter(Boolean);
  if (!ids.length) return [];
  return (youtubeGet_(key, 'videos', { part: 'snippet,contentDetails,status', id: ids.join(','), maxResults: 50 }).items || [])
    .filter(function(item) { return item.status && item.status.privacyStatus === 'public'; })
    .map(function(item) {
      var seconds = isoSeconds_(item.contentDetails && item.contentDetails.duration);
      return { id: item.id, title: item.snippet && item.snippet.title || '', at: Date.parse(item.snippet && item.snippet.publishedAt) || 0, kind: seconds >= 240 ? 'video' : seconds > 0 && seconds <= 180 ? 'shorts' : '' };
    });
}
function syncLongform_(now) {
  now = now || Date.now();
  var rows = readLongformSheet_(); var due = rows.filter(function(row) { return longformMissing_(row, now); });
  var props = PropertiesService.getScriptProperties(); var key = props.getProperty('YOUTUBE_API_KEY');
  if (!due.length || !key) return [];
  try {
    var uploads = malangUploads_(key); var linked = {}, isPublic = {};
    rows.forEach(function(row) { [row.videoLink, row.shortsLink].forEach(function(url) { var id = youtubeId_(url); if (id) linked[id] = true; }); });
    uploads.forEach(function(video) { isPublic[video.id] = true; });
    var free = uploads.filter(function(video) { return video.kind && !linked[video.id] && rows.filter(function(row) { return longformFits_(video, row); }).length === 1; });
    var filled = [];
    due.forEach(function(row) {
      var one = function(kind) { var list = free.filter(function(video) { return video.kind === kind && longformFits_(video, row); }); return list.length === 1 ? list[0].id : ''; };
      var fill = {}; var video = one('video'), shorts = one('shorts');
      if (!row.videoLink && video) fill.videoLink = 'https://www.youtube.com/watch?v=' + video;
      if (!row.shortsLink && shorts) fill.shortsLink = 'https://www.youtube.com/shorts/' + shorts;
      if (['', '예약'].indexOf(row.stage) >= 0 && isPublic[youtubeId_(fill.videoLink || row.videoLink)]) fill.stage = '공개';
      if (!Object.keys(fill).length) return;
      fill.ep = row.ep; saveLongform_(fill, true); filled.push(row.ep);
    });
    props.deleteProperty(FIND_PROP);
    if (filled.length) console.info('longform find: EP ' + filled.join(', '));
    return filled;
  } catch (error) {
    var why = String(error && error.message || error).slice(0, 160);
    props.setProperty(FIND_PROP, driveTime_(new Date(now)) + ' ' + why); console.info('longform find: ' + why);
    return [];
  }
}

// ── v2.33.0 the kept lines of 공개 EPs. Only whole readings are kept (a Drive error throws before), and never while the Drive is being read.
function longformBook_(props, key) { try { return JSON.parse(props.getProperty(key) || '{}') || {}; } catch (_) { return {}; } }
function longformBookKey_(ep) { return LONGFORM_KEPT + Math.floor(ep / 10); }
function longformKept_(rows) {
  var props = PropertiesService.getScriptProperties(), kept = {}, seen = {};
  rows.forEach(function(row) {
    var key = longformBookKey_(row.ep); if (seen[key]) return; seen[key] = true;
    var book = longformBook_(props, key); Object.keys(book).forEach(function(ep) { kept[ep] = book[ep]; });
  });
  return kept;
}
// changes: { ep: { row (the ledger row's revision), id (the folder), drive } to keep, or null to forget }. Not kept (lock busy, value too big) only means the next call reads that EP again.
function keepLongform_(changes) {
  if (!Object.keys(changes).length) return;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return;
  try {
    var props = PropertiesService.getScriptProperties(), books = {};
    Object.keys(changes).forEach(function(ep) {
      var key = longformBookKey_(ep), book = books[key] = books[key] || longformBook_(props, key);
      if (changes[ep]) book[ep] = changes[ep]; else delete book[ep];
    });
    Object.keys(books).forEach(function(key) { props.setProperty(key, JSON.stringify(books[key])); });
  } catch (error) { console.info('longform kept: ' + String(error && error.message || error).slice(0, 160)); }
  finally { lock.releaseLock(); }
}
function longformLine_(found, drive) {
  return { name: drive.name, topic: drive.topic, folderUrl: drive.folderUrl, images: { originals: drive.images.originals, layers: drive.images.layers }, sotong: sotongSummary_(sotongList_(found.folder)), checkedAt: drive.checkedAt };
}
function longformOut_(sheet) { return !!sheet && sheet.stage === '공개'; }

// longforms → every episode (EP big first): the ledger row (sheet, or null) + the Drive summary (drive, or null).
// An EP being made: the 소통 line is read fresh each time (one file listing per episode); documents and image counts come from the
// 10-minute cache, or from Drive on ↻. A 공개 EP (v2.33.0): the kept line, also on ↻ — its own page's ↻ reads it again. The line counts only
// for the same ledger row, folder name and folder, so a changed 단계 or a renamed folder is read anew. 공개 EPs without a line are
// read after the others, at least one a call; those left over come back with later: true (out.later = how many) and the web asks again.
function readLongforms_(input) {
  var started = Date.now(), sheet = readLongformSheet_(); var byEp = {};
  sheet.forEach(function(item) { byEp[item.ep] = { ep: item.ep, sheet: item, drive: null }; });
  var driveError = '', changes = {}, later = 0;
  try {
    var kept = longformKept_(sheet), making = [], unkept = [];
    longformFolders_().forEach(function(found) {
      var item = byEp[found.ep] = byEp[found.ep] || { ep: found.ep, sheet: null, drive: null }, line = kept[found.ep];
      if (!longformOut_(item.sheet)) making.push(found);
      else if (line && line.row === item.sheet.revision && line.id === found.folder.getId() && line.drive.name === found.name) { item.drive = line.drive; delete kept[found.ep]; }
      else unkept.push(found);
    });
    Object.keys(kept).forEach(function(ep) { changes[ep] = null; }); // no longer 공개, changed, renamed or gone
    making.forEach(function(found) { byEp[found.ep].drive = longformLine_(found, longformDrive_(found, !!(input && input.refresh))); });
    unkept.forEach(function(found, i) {
      var item = byEp[found.ep];
      if (i && Date.now() - started > LONGFORM_LIST_MS) { item.later = true; later++; return; }
      item.drive = longformLine_(found, longformDrive_(found, false)); changes[found.ep] = { row: item.sheet.revision, id: found.folder.getId(), drive: item.drive };
    });
  } catch (error) { driveError = driveTrouble_(error); }
  keepLongform_(changes);
  var episodes = Object.keys(byEp).map(function(ep) { return byEp[ep]; }).sort(function(a, b) { return b.ep - a.ep; });
  var youtube = longformYoutube_(sheet, !!(input && input.refresh)), jobs = longformJobs_();
  episodes.forEach(function(item) { item.youtube = episodeYoutube_(item.sheet, youtube); item.upload = longformTrouble_(jobs[item.ep], item.sheet); }); // v2.32.0 upload: { text, error } for 「할 일」, or nothing
  var out = { episodes: episodes, stages: LONGFORM_STAGES, driveError: driveError, later: later, checkedAt: driveTime_(new Date()) };
  var head = youtubeHead_(youtube); Object.keys(head).forEach(function(key) { out[key] = head[key]; });
  return out;
}
// longform { ep, refresh? } → one episode's page: the ledger row and the whole Drive side (documents, images by cut, other files).
// refresh on a 공개 EP also keeps its new list line, 소통 included (v2.33.0).
function readLongform_(input) {
  var ep = longformEp_(input && input.ep);
  var rows = readLongformSheet_(); var sheet = rows.filter(function(item) { return item.ep === ep; })[0] || null;
  var drive = null, driveError = '';
  try {
    var found = longformFolders_().filter(function(item) { return item.ep === ep; })[0];
    if (found) drive = longformDrive_(found, !!input.refresh);
    if (found && input.refresh && longformOut_(sheet)) { var fresh = {}; fresh[ep] = { row: sheet.revision, id: found.folder.getId(), drive: longformLine_(found, drive) }; keepLongform_(fresh); }
  } catch (error) { driveError = driveTrouble_(error); }
  if (!sheet && !drive && !driveError) throw userError_('EP' + ep + '은(는) 운영대장 「롱폼」 탭에도 드라이브에도 없어요.');
  var youtube = longformYoutube_(rows, !!input.refresh); // every row, so the kept numbers stay whole
  var out = { ep: ep, sheet: sheet, drive: drive, driveError: driveError, stages: LONGFORM_STAGES, youtube: episodeYoutube_(sheet, youtube) };
  var head = youtubeHead_(youtube); Object.keys(head).forEach(function(key) { out[key] = head[key]; });
  return out;
}
// longformDoc { ep, file } → the text of one md file right in the episode folder (대본 · 스토리보드 · 필요이미지목록 「보기」).
function readLongformDoc_(input) {
  var found = longformFolder_(longformEp_(input && input.ep)); var name = typeof input.file === 'string' ? input.file : '';
  if (!/\.md$/i.test(name) || name.length > 200) throw userError_('md 문서만 볼 수 있어요.');
  var file = filesOf_(found.folder).filter(function(item) { return item.getName() === name; })[0];
  if (!file) throw userError_('그 문서를 찾지 못했어요. 새로고침해 주세요.');
  if (file.getSize() > SOTONG_MAX_BYTES) throw userError_('너무 길어서 드라이브에서 열어 주세요.');
  return { ep: found.ep, name: name, url: file.getUrl(), updated: driveTime_(file.getLastUpdated()), text: driveText_(file) };
}

// Run once from the Apps Script editor after adding drive.readonly: the consent window opens, then this logs what it found.
function checkLongformDrive() {
  var root = longformRoot_();
  console.info('말랑이스토리: ' + root.getName() + ' · ' + longformFolders_().map(function(item) { return item.name; }).join(', '));
}
// v2.26.0: run once after putting the key in YOUTUBE_API_KEY (no consent window) — logs the channel's numbers and how many videos it read.
function checkLongformYoutube() {
  PropertiesService.getScriptProperties().deleteProperty(YOUTUBE_PROP); // read now, not from what was kept
  var youtube = longformYoutube_(readLongformSheet_(), true);
  if (youtube.error) throw new Error(youtube.error);
  var ch = youtube.channel;
  console.info('말랑이 스토리: ' + (ch ? '구독 ' + ch.subscribers + ' · 조회 ' + ch.views + ' · 영상 ' + ch.videos : '채널을 못 찾았어요') + ' · 영상 ' + Object.keys(youtube.videos || {}).length + '개를 읽었어요');
}
