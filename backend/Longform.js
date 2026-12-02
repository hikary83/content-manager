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
function saveLongform_(input) {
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
    var item = existing || { ep: ep }; Object.keys(changes).forEach(function(key) { item[key] = changes[key]; });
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
function imagePlan_(text) {
  var cuts = [], layers = [], seen = {}, match;
  var cutLine = /^###\s+(\d{1,3}[a-z]?)\s+`([^`]+\.png)`/gim;
  while ((match = cutLine.exec(text))) cuts.push({ no: match[1], original: match[2] });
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
  var images = { list: listFile ? listFile.getName() : '', originals: [originals.length, 0], layers: [layers.length, 0], cuts: [], outside: [],
    originalsUrl: originalsFolder ? originalsFolder.getUrl() : '', layersUrl: layerFolder ? layerFolder.getUrl() : '' };
  if (plan) {
    var haveOriginal = {}; originals.forEach(function(name) { haveOriginal[name] = true; });
    var haveLayer = {}; layers.forEach(function(name) { haveLayer[name] = true; });
    var folderOf = {}; cutFolders.forEach(function(folder) { var match = /^(\d{1,3}[a-z]?)컷$/.exec(folder.getName()); if (match) folderOf[match[1]] = folder.getUrl(); });
    var byCut = {}; plan.layers.forEach(function(name) { var cut = /^(\d{2,3}[a-z]?)-/.exec(name)[1]; var c = byCut[cut] = byCut[cut] || [0, 0]; c[1]++; if (haveLayer[name]) c[0]++; });
    var cutNos = plan.cuts.map(function(cut) { return cut.no; }); Object.keys(byCut).forEach(function(no) { if (cutNos.indexOf(no) < 0) cutNos.push(no); });
    images.cuts = cutNos.map(function(no) {
      var cut = plan.cuts.filter(function(item) { return item.no === no; })[0];
      return { no: no, original: cut ? !!haveOriginal[cut.original] : null, layers: byCut[no] || [0, 0], folderUrl: folderOf[no] || '' };
    });
    images.originals = [plan.cuts.filter(function(cut) { return haveOriginal[cut.original]; }).length, plan.cuts.length];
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

// longforms → every episode (EP big first): the ledger row (sheet, or null) + the Drive summary (drive, or null).
// The 소통 line is read fresh each time (one file listing per episode); documents and image counts come from the 10-minute cache.
function readLongforms_(input) {
  var sheet = readLongformSheet_(); var byEp = {};
  sheet.forEach(function(item) { byEp[item.ep] = { ep: item.ep, sheet: item, drive: null }; });
  var driveError = '';
  try {
    longformFolders_().forEach(function(found) {
      var drive = longformDrive_(found, !!(input && input.refresh));
      var summary = { name: drive.name, topic: drive.topic, folderUrl: drive.folderUrl, images: { originals: drive.images.originals, layers: drive.images.layers }, sotong: sotongSummary_(sotongList_(found.folder)), checkedAt: drive.checkedAt };
      (byEp[found.ep] = byEp[found.ep] || { ep: found.ep, sheet: null, drive: null }).drive = summary;
    });
  } catch (error) { driveError = driveTrouble_(error); }
  var episodes = Object.keys(byEp).map(function(ep) { return byEp[ep]; }).sort(function(a, b) { return b.ep - a.ep; });
  return { episodes: episodes, stages: LONGFORM_STAGES, driveError: driveError, checkedAt: driveTime_(new Date()) };
}
// longform { ep, refresh? } → one episode's page: the ledger row and the whole Drive side (documents, images by cut, other files).
function readLongform_(input) {
  var ep = longformEp_(input && input.ep);
  var sheet = readLongformSheet_().filter(function(item) { return item.ep === ep; })[0] || null;
  var drive = null, driveError = '';
  try {
    var found = longformFolders_().filter(function(item) { return item.ep === ep; })[0];
    if (found) drive = longformDrive_(found, !!input.refresh);
  } catch (error) { driveError = driveTrouble_(error); }
  if (!sheet && !drive && !driveError) throw userError_('EP' + ep + '은(는) 운영대장 「롱폼」 탭에도 드라이브에도 없어요.');
  return { ep: ep, sheet: sheet, drive: drive, driveError: driveError, stages: LONGFORM_STAGES };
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
