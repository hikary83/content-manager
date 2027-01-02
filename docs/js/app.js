(() => {
  'use strict';
  // v3.20.0 (2027-01-02, server 2.33.0): the 롱폼 list opens at once with what this browser read last, and the new one takes its place when it comes.
  // v3.19.0 (2026-12-30, server 2.32.0): 롱폼 › 정보 has 「유튜브」 — 「게시」 sends the EP's final files from Drive to 말랑이 스토리 without the PC, and shows how it goes.
  // v3.18.0 (2026-12-29, server 2.31.0): YouTube goes up through our own server, not Buffer — v3.17.3's hand-upload days and pushed minutes are gone. 「할 일」 and ✎ say when an upload is being tried again, ✎ when a thumbnail could not go in.
  // v3.17.2 (2026-12-15): a product line in a month cell opens its ✎ window (롱폼 its EP page); the rest of the cell still picks the day.
  // v3.17.1 (2026-12-15): 스레드 card news beside the cover (‹ › and 1/6) and a big view with swipe · ← → · Esc, also from the SNS-tab cards.
  // v3.17.0 (server 2.29.0, 2026-12-15): 스레드 — card news + first reply (파트너스 링크 + 고지) through the server's Threads API. A place for
  //   products with card news on Cloudinary (「스레드 이미지」); 「게시」 records the time and the server posts within 10 minutes of it.
  // v3.7.0 (server 2.16.0, 2026-11-14): 「스터디」 — links to learn from (Slack #스터디 or pasted), S numbers, 검토 요청, Lumi's 분석·결정.
  // v3.0.0 (2026-11-11): dark YouTube-Studio layout — 대시보드 · 콘텐츠 · 소재 찾기, 바로가기 icons, profile menu.
  // The 「올리기」 dialog is merged into the ✎ detail window (right panel: thumbnail, links, places with an inline record).
  // v3.5.5: every open record box in 「올린 곳」 closes from ✕ (예약·아직·오류 too).
  // v3.5.4: a posted place in 「올린 곳」 edits from a ✎ icon instead of 「수정」.
  // v3.5.3: ✎ 「예약 …」 opens the record box (hand record when the result check is late); list place icons open the post.
  // v3.5.2 (server 2.14.0): 할 일 says when the server rests after Buffer's 「too many」.
  // v3.5.0 (server 2.13.0): ✎ ticks 「인포크링크에 넣었어요」·「키티챗에 연결했어요」, shown in the list and kept in 할 일 until ticked.
  // v3.4.6: a ring turns in the notice and the pressed button while a job runs; 「게시」 opens on the day after the latest post, 08:45
  // (07:55 since v3.6.1 — POST_TIME, for the morning commute).
  // v3.4.5: new data shows by itself — opening another menu or coming back to the tab reloads quietly (refreshQuietly).
  // v3.4.4: the page notice has ✕, and opening another menu clears what an earlier screen said.
  // v3.4.3: ✕ in the address field clears it and the card below; a refused product says so plainly (server 2.12.0).
  // v3.4.2: 「링크 만들기」 fills 「상품 이름」 from the product page when it can (travel pages; www pages block servers).
  // v3.4.1: a toast after a request, a waiting request reopens the window to change it, thumbnails are covers.
  // v3.4.0: 「루미한테 요청하기」 opens a window (template from templates.js, Instagram format, a word to Lumi). A product goes to
  //   Instagram once — as a reel or as a carousel (server 2.10.0 「인스타 형식」) — so lists show three places, not four.
  // v3.3.1: clicking the latest post opens ✎ (no 보기·수정 button); the cover downloads from the icon on its top right.
  // v3.3.0: the latest post shows its cover (server 2.9.0 「커버 이미지」), real platform marks, dashboard lists turn pages.
  // Before: v2.0.0 ledger web · v2.1.0 product finder · v2.2.0 one row per product · v2.8.0 「게시」 through Buffer · v2.9.0 login.
  const $ = id => document.getElementById(id);
  const PLATFORMS = [['youtube', 'YouTube 쇼츠'], ['instagram', '인스타 릴스'], ['carousel', '인스타 캐러셀'], ['tiktok', 'TikTok'], ['threads', '스레드']];
  // v3.3.0: real platform marks — a white glyph on the platform's own colour box (css .pf.<key>). The carousel is a stack on Instagram's box.
  // TikTok: Simple Icons path (CC0), scaled into the box.
  const GLYPH = {
    youtube: '<path d="M9.4 7.2v9.6l8-4.8z"/>',
    instagram: '<rect x="4.5" y="4.5" width="15" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 9.2h15M9 4.7l2.4 4.4M13.6 4.7l2.4 4.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.4 11.8v4.8l4.1-2.4z"/>', // v3.4.0: the Reels mark, so a reel and a carousel tell apart
    carousel: '<rect x="4.5" y="7.5" width="11" height="12" rx="2.6" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M8.5 4.5h8.4a2.6 2.6 0 0 1 2.6 2.6v9.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
    threads: '<g transform="translate(4.5 4.5) scale(.625)" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></g>', // v3.17.0: an @ (Feather at-sign, MIT)
    tiktok: '<path transform="translate(4.6 4.5) scale(.62)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>'
  };
  const TEMPLATES = window.HIKARY_TEMPLATES || [];
  const svgMark = key => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${GLYPH[key]}</svg>`;
  // v2.8.0 「게시」 (server 2.6.0): the video places go through Buffer (YouTube through our own server since v3.18.0); the carousel stays manual.
  // ERROR_LABELS are the line prefixes the server writes into 「게시 오류」 (backend/Publish.js PUBLISH_LABELS).
  const PUBLISH = PLATFORMS.filter(([key]) => key !== 'carousel');
  // v3.10.0 (server 2.22.0) 「설정」: the owner's settings from the ledger tab 「설정」, read with status — the request window's templates,
  // the Instagram format picked first and 「게시」's default time. Nothing saved yet: templates.js's default, 릴스, 07:55.
  let settings = { values: {}, revision: '' };
  // v3.6.1: 「게시」's default time (was 08:45) — people watch on the way to work (2026-11-13). v3.10.0: set in 「설정 → 일반」.
  const postTime = () => settings.values.publishTime || '07:55';
  const igDefault = () => settings.values.instagramType || '릴스';
  const ERROR_LABELS = { youtube: 'YouTube', instagram: '인스타 릴스', tiktok: 'TikTok', threads: '스레드' };
  const STATE = { 업로드완료: 'done', 보류: 'hold', 예약됨: 'sched', 오류: 'err' };
  const errorFor = (row, key) => ERROR_LABELS[key] && (row.publishError || '').split('\n').find(line => line.startsWith(ERROR_LABELS[key] + ': '))?.slice(ERROR_LABELS[key].length + 2) || '';
  const settledPlace = status => ['업로드완료', '예약됨', '보류'].includes(status);
  // v3.4.0: 「인스타 형식」 — empty means 릴스 (every product before it went up as a reel).
  const igType = row => row.instagramType === '캐러셀' ? '캐러셀' : '릴스';
  const igKey = row => igType(row) === '캐러셀' ? 'carousel' : 'instagram';
  // v3.17.0: 스레드 belongs to a product once its card news is on Cloudinary (or it has a record) — the others never wait for it.
  const threadsImages = row => (row.threadsImages || '').split('\n').map(line => line.trim()).filter(Boolean);
  const hasThreads = row => threadsImages(row).length > 0 || (row.threadsStatus || '미업로드') !== '미업로드';
  // The places of a product: YouTube, its Instagram format, TikTok — plus the other format if it already has a record — and 스레드.
  const placesOf = row => PLATFORMS.filter(([key]) => (!['instagram', 'carousel'].includes(key) || key === igKey(row) || (row[key + 'Status'] || '미업로드') !== '미업로드') && (key !== 'threads' || hasThreads(row)));
  const publishOf = row => PUBLISH.filter(([key]) => (key !== 'instagram' || igType(row) === '릴스') && (key !== 'threads' || hasThreads(row)));
  const igLocked = row => ['instagram', 'carousel'].some(key => ['업로드완료', '예약됨'].includes(row[key + 'Status']));
  const openToPublish = row => publishOf(row).some(([key]) => !settledPlace(row[key + 'Status']));
  // v3.14.0 (server 2.27.0, ledger column 42): 「예정일」 planDate — the day the owner means to post a product made in a batch (YYYY-MM-DD, at
  // 「게시 기본 시각」). It only counts until something goes out: once a place is scheduled or up, the 예약 · 올라감 dates take over.
  const outYet = row => PUBLISH.some(([key]) => ['예약됨', '업로드완료'].includes(row[key + 'Status']));
  const planOf = row => /^\d{4}-\d{2}-\d{2}$/.test(row.planDate || '') && !outYet(row) ? row.planDate : '';
  const TEXT_KEYS = ['productName', 'category', 'sourceUrl', 'affiliateUrl', 'inpockNo', 'inpockTitle', 'script', 'instagram', 'kittyKeyword', 'kittyDm', 'tiktok', 'notes', 'threads', 'threadsReply', 'planDate'];
  const imageUrl = value => /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(value || '') ? value : '';
  // The ledger keeps one YouTube cell: first line 「제목: …」, a blank line, then the description.
  const splitYoutube = text => { const match = /^제목:[ \t]*(.*)(?:\r?\n([\s\S]*))?$/.exec(text || ''); return match ? [match[1].trim(), (match[2] || '').trim()] : ['', (text || '').trim()]; };
  const joinYoutube = (title, body) => title ? `제목: ${title}${body ? '\n\n' + body : ''}` : body;
  const https = value => /^https:\/\//i.test(value || '');
  // v3.3.0 (server 2.9.0): 「커버 이미지」 is the full-size cover on Cloudinary. The page asks Cloudinary for a small copy, or for the original as a download.
  const coverUrl = value => /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[A-Za-z0-9_/.,-]+$/.test(value || '') ? value : '';
  const coverAt = (url, how) => url.replace('/image/upload/', `/image/upload/${how}/`);
  const coverSmall = url => coverAt(url, 'w_360,q_auto,f_auto');
  const coverFile = (url, row) => coverAt(url, `fl_attachment:${/^\d+$/.test(row.inpockNo || '') ? `No${row.inpockNo}_` : ''}cover`);
  // v3.9.0 (server 2.21.0): videos to watch in the page — mp4s on Cloudinary only: Lumi's draft on a request row, and the video waiting
  // to be posted (「영상 주소」). That one is 1080×1920 for Buffer, so the page plays a 720-wide copy Cloudinary makes (q_auto).
  const playable = value => /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/video\/upload\/[A-Za-z0-9_/.,-]+\.mp4$/.test(value || '') ? value : '';
  // c_limit: never larger than the source. Cloudinary makes the copy on the first ▶ (about 4.6 s, then cached) and counts it once —
  // HD video is 4 transformations a second, so about 80 (0.08 credit) for a 20-second video (2026-11-17 check, free plan 25 credits/30 days).
  const videoSmall = url => url.replace('/video/upload/', '/video/upload/q_auto,w_720,c_limit/');
  const posterOf = cover => cover ? coverAt(cover, 'w_720,q_auto,f_auto') : '';
  const shortDate = value => (value || '').slice(5).replace('-', '.'); // 2026-11-11 08:45 → 11.11 08:45
  const posted = row => PLATFORMS.filter(([key]) => row[key + 'Status'] === '업로드완료').length;
  // 「보류」 is a place the owner chose to skip, so it counts as done for 「다 올림」.
  const settled = row => placesOf(row).every(([key]) => ['업로드완료', '보류'].includes(row[key + 'Status']));
  const recent = row => PLATFORMS.filter(([key]) => row[key + 'Status'] === '업로드완료' && row[key + 'Date'] && Date.now() - new Date(row[key + 'Date'].replace(' ', 'T')) < 7 * 864e5).length;
  const lastPosted = row => PLATFORMS.filter(([key]) => row[key + 'Status'] === '업로드완료').map(([key]) => row[key + 'Date']).filter(Boolean).sort().at(-1) || '';
  let rows = [];
  let requests = [];
  let studies = [], studySlack = {}; // v3.7.0: the sheet tab 「스터디」 (newest first) and how the Slack read went
  let report = null; // v3.2.0: Coupang Partners report (server `report`, kept 6 hours there)
  let bufferLimitedAt = ''; // v3.5.2: server 2.14.0 status — since when it rests after Buffer's 「too many」
  let metricsError = null; // v3.11.3: server 2.24.0 status — { at, message, missed, total } of the last failed 「지표」 read
  let busy = false;
  let filter = '전체', listPage = 0; // listPage: v3.8.1 foot pager
  let view = 'dashboard';
  let current = null;
  let dirty = false;

  // v3.4.1: a short message that goes away by itself, for things that worked (the page notice stays for errors).
  let toastTimer = 0;
  function toast(text) { notice(''); $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2800); }
  function notice(text, error = false, spin = false) { $('notice').hidden = !text; $('notice').className = error ? 'error' : spin ? 'busy' : ''; $('noticeText').textContent = text; }
  $('noticeClose').onclick = () => notice('');
  // v3.4.6: while a job runs, a ring turns in the notice and in the button that started it (css .busy · .btn.spinning).
  // The pressed button is caught on the way down (capture), before its own onclick calls task().
  let pressed = null, pressedAt = 0;
  document.addEventListener('click', event => { pressed = event.target.closest?.('.btn') || null; pressedAt = Date.now(); }, true);
  async function task(work) {
    if (busy) return;
    busy = true; notice('처리 중입니다…', false, true);
    const button = pressed && Date.now() - pressedAt < 1000 && document.contains(pressed) ? pressed : null;
    button?.classList.add('spinning');
    // Lock every control so a slow response cannot race a second click. v3.20.1: not the 숏폼 · 롱폼 tabs and the 롱폼 chips (they only
    // change the view), nor what was locked already — that stays locked when the work ends.
    const controls = [...document.querySelectorAll('button,input,textarea,select')].filter(control => !control.disabled && !control.closest('#contentTabs,#longFilters'));
    controls.forEach(control => { control.disabled = true; });
    try { await work(); } catch (error) {
      // An open dialog covers the page notice, so speak up in front of it.
      const text = error.message || '처리 중 오류가 발생했어요.';
      if (document.querySelector('dialog[open]')) { notice(''); alert(text); } else notice(text, true);
    }
    finally { busy = false; button?.classList.remove('spinning'); controls.forEach(control => { control.disabled = false; }); }
  }
  window.addEventListener('beforeunload', event => { if (busy || dirty) { event.preventDefault(); event.returnValue = ''; } });

  function element(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
  function button(text, onclick, className = 'btn sm') { const node = element('button', className, text); node.type = 'button'; node.onclick = onclick; return node; }
  function link(text, href, className) { const node = element('a', className, text); node.href = href; node.target = '_blank'; node.rel = 'noopener noreferrer'; return node; }
  function emptyBox(title, sub) { const box = element('div', 'empty'); box.append(element('strong', '', title)); if (sub) box.append(element('span', '', sub)); return box; }
  // v3.6.0 (server 2.15.0): Buffer's numbers per place, read by the server once a day — row.metrics is JSON
  // { youtube: { views, reactions, … }, …, at: { youtube: Buffer's update time } }. A place without numbers yet has no key.
  const METRIC_WORDS = [['views', '조회'], ['reactions', '좋아요'], ['comments', '댓글'], ['shares', '공유'], ['saves', '저장'], ['reach', '도달']];
  const metricsOf = row => { try { return JSON.parse(row.metrics || '{}') || {}; } catch { return {}; } };
  const metricOf = (row, key) => metricsOf(row)[key] || null;
  const viewsOf = (row, key) => metricOf(row, key)?.views;
  const num = n => Number(n).toLocaleString('ko-KR');
  const totalViews = row => ['youtube', 'instagram', 'tiktok'].reduce((sum, key) => sum + (Number(viewsOf(row, key)) || 0), 0);
  let bufferQuota = null; // v3.6.0: Buffer's RateLimit header after the server's last call
  let cloudUsage = null; // v3.11.0 (server 2.23.0): Cloudinary's usage, read by the server at most every 6 hours
  let threadsInfo = null; // v3.17.0 (server 2.29.0): the 스레드 account and token — { token, user, meError, refreshedAt, expiresAt, error }
  // Threads counts a post's characters with emojis as their UTF-8 bytes — the same count as the server (Threads.js threadsLength_).
  const threadsLength = text => [...text].reduce((n, ch) => n + (ch.codePointAt(0) > 0xffff ? 4 : 1), 0);
  const label = (row, prefix = true) => `${prefix && row.inpockNo ? 'No.' + row.inpockNo + ' ' : ''}${row.productName}`;
  // One platform mark; the dot shows the state (green up, orange scheduled, red error, grey on hold, dim not yet).
  // href (v3.5.3, the 콘텐츠 list): a place with a post link opens that post in a new window instead of the ✎ window.
  function placeIcon(row, key, name, onclick, href = '') {
    const status = row[key + 'Status'] || '미업로드'; const state = STATE[status];
    const node = href ? link('', href, `pf ${key}`) : onclick ? button('', onclick, `pf ${key}`) : element('span', `pf ${key}`); node.innerHTML = svgMark(key);
    if (state) node.dataset.state = state; else node.classList.add('none');
    node.title = `${name} · ${status}${row[key + 'Date'] ? ' ' + row[key + 'Date'] : ''}${href ? ' — 게시물 열기 ↗' : ''}`; if (onclick || href) node.setAttribute('aria-label', node.title); return node;
  }
  // v3.5.0 (server 2.13.0): the owner ticks 「인포크링크에 넣었어요」·「키티챗에 연결했어요」 in the ✎ window; the day is kept in
  // inpockLinkedAt · kittyLinkedAt and the list shows both like the places (green dot = done, faded = not yet).
  const LINKS = [['inpock', '인포크링크', '넣음'], ['kitty', '키티챗', '연결']];
  const LINK_GLYPH = {
    inpock: '<path d="M10.6 13.4a3.6 3.6 0 0 0 5.1 0l2.8-2.8a3.6 3.6 0 0 0-5.1-5.1l-1 1M13.4 10.6a3.6 3.6 0 0 0-5.1 0l-2.8 2.8a3.6 3.6 0 0 0 5.1 5.1l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    kitty: '<path d="M6.5 5h11A2.5 2.5 0 0 1 20 7.5v6.5a2.5 2.5 0 0 1-2.5 2.5H11l-4.2 3.2v-3.2h-.3A2.5 2.5 0 0 1 4 14V7.5A2.5 2.5 0 0 1 6.5 5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
  };
  function linkIcon(row, key, name, verb) {
    const day = row[key + 'LinkedAt'] || '';
    const node = button('', () => { openDetail(row); showTab(key); }, `pf lk ${key}`); node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${LINK_GLYPH[key]}</svg>`;
    if (day) node.dataset.state = 'done'; else node.classList.add('none');
    node.title = day ? `${name} ${verb} ${shortDate(day)}` : `${name} 아직`; node.setAttribute('aria-label', node.title); return node;
  }
  function thumb(row) {
    // v3.4.1: the cover when there is one — the vertical cover on a blurred copy of itself, like the dashboard card.
    const cover = coverUrl(row.coverUrl);
    if (cover) {
      const box = element('span', 'thumb cover'); const small = coverAt(cover, 'w_120,q_auto,f_auto');
      for (const name of ['bg', 'fg']) { const img = element('img', name); img.src = small; img.alt = ''; img.loading = 'lazy'; box.append(img); }
      return box;
    }
    const src = imageUrl(row.inpockImage);
    if (!src) return element('span', 'thumb', '—');
    const img = element('img', 'thumb'); img.src = src; img.alt = ''; img.loading = 'lazy'; return img;
  }

  // v3.8.1: YouTube Studio's foot pager on the 콘텐츠 and 스터디 lists — 20 rows a page, 「1–20 / 34  ‹ ›」 bottom right.
  // The list is whatever the chips and the search left; changing those goes back to page 1 (the callers reset the page).
  // A reload keeps the page while it still exists (the last page if the list got shorter). No rows: no foot.
  const PAGE_ROWS = 20;
  function pageOf(list, page, foot, turn) {
    const pages = Math.max(1, Math.ceil(list.length / PAGE_ROWS)); const at = Math.max(0, Math.min(page, pages - 1)); const first = at * PAGE_ROWS;
    foot.hidden = !list.length;
    foot.replaceChildren(element('span', '', `${first + 1}–${Math.min(first + PAGE_ROWS, list.length)} / ${list.length}`),
      Object.assign(button('‹', () => turn(at - 1), 'ibtn'), { disabled: at === 0, ariaLabel: '앞 쪽' }), Object.assign(button('›', () => turn(at + 1), 'ibtn'), { disabled: at === pages - 1, ariaLabel: '다음 쪽' }));
    return [list.slice(first, first + PAGE_ROWS), at];
  }
  const toListTop = table => scrollTo({ top: Math.max(0, table.getBoundingClientRect().top + scrollY - 76) }); // under the top bar
  // v3.3.0: long dashboard lists turn pages (●○○, ‹ ›, swipe on a phone) instead of scrolling. Rows per page follow the screen.
  // v3.8.2: also the request window's template cards (사람: "탬플릿에 좌우 스크롤말고 점점점으로 하자") — size: cards per page by width;
  // keep: the other pages' cards are hidden, not taken out, so their radios stay in the form (reset, submit). even: the pages share the
  // cards evenly (7 cards at most 6 a page → 4 + 3), so no page is left with one card; columns stay the size of the fullest page.
  const pages = {};
  const perPage = () => matchMedia('(max-width:640px)').matches ? 3 : innerHeight >= 1000 ? 6 : innerHeight >= 820 ? 5 : 4;
  function paged(id, nodes, opts = {}) { pages[id] = { nodes, page: pages[id]?.page || 0, ...opts }; $(id).style.minHeight = ''; showPage(id); }
  // Where each page starts (page count → node index), shared by showPage and pageWith.
  function layout(id) {
    const { nodes, size: sizeOf = perPage, even } = pages[id]; const size = sizeOf(); const count = Math.max(1, Math.ceil(nodes.length / size));
    return { size, count, columns: even ? Math.ceil(nodes.length / count) : size, at: i => even ? Math.round(i * nodes.length / count) : Math.min(nodes.length, i * size) };
  }
  const pageWith = (id, index) => { const { count, at } = layout(id); let page = 0; while (page < count - 1 && at(page + 1) <= index) page++; return page; };
  function showPage(id, page = pages[id].page) {
    const { nodes, keep } = pages[id]; const { size, count, columns, at } = layout(id); pages[id].shownSize = size;
    page = pages[id].page = Math.min(Math.max(0, page), count - 1);
    const shown = nodes.slice(at(page), at(page + 1));
    if (count > 1) {
      const nav = element('div', 'pager'); const dots = element('span', 'dots');
      if (count <= 8) for (let index = 0; index < count; index++) dots.append(Object.assign(button('', () => flip(id, index - page), index === page ? 'dot on' : 'dot'), { ariaLabel: `${index + 1}쪽` }));
      else dots.textContent = `${page + 1} / ${count}`;
      nav.append(Object.assign(button('‹', () => flip(id, -1), 'ibtn'), { disabled: page === 0, ariaLabel: '앞 쪽' }), dots, Object.assign(button('›', () => flip(id, 1), 'ibtn'), { disabled: page === count - 1, ariaLabel: '다음 쪽' }));
      shown.push(nav);
    }
    if (keep) { for (const node of nodes) node.hidden = !shown.includes(node); $(id).style.setProperty('--n', columns); $(id).replaceChildren(...nodes, ...shown.filter(node => !nodes.includes(node))); }
    else $(id).replaceChildren(...shown);
  }
  // Keep the tallest page's height so the cards below do not jump while turning.
  function flip(id, step) { const box = $(id); box.style.minHeight = `${Math.max(box.offsetHeight, parseFloat(box.style.minHeight) || 0)}px`; showPage(id, pages[id].page + step); }
  for (const id of ['recentOrders', 'productClicks', 'todo', 'upcoming', 'askTemplates']) {
    const box = $(id); let start = null; box.classList.add('paged');
    box.addEventListener('touchstart', event => { start = event.touches[0]; }, { passive: true });
    box.addEventListener('touchend', event => {
      const end = event.changedTouches[0]; const dx = start ? end.clientX - start.clientX : 0;
      if (start && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(end.clientY - start.clientY) && pages[id]) flip(id, dx < 0 ? 1 : -1);
      start = null;
    });
  }
  addEventListener('resize', () => { for (const id in pages) if ((pages[id].size || perPage)() !== pages[id].shownSize) { $(id).style.minHeight = ''; showPage(id); } });

  // Only the newest call lands: a quiet reload that comes back after a save's own reload must not put older rows back.
  let loadedAt = 0, listCall = 0, requestCall = 0;
  async function load() { const call = ++listCall; const entries = (await HikaryApi.request('list')).entries; if (call !== listCall) return; rows = entries; loadedAt = Date.now(); render(); }
  async function loadRequests() { const call = ++requestCall; const list = (await HikaryApi.request('requests')).requests; if (call !== requestCall) return; requests = list; render(); }
  // v3.4.5: opening another menu or coming back to the tab reloads in the background — no 「처리 중」, nothing locked.
  // Skipped within 30 seconds of the last load, while something else is working, and while a window (✎, 요청, 게시) is open,
  // so nothing being edited is redrawn. The Coupang report comes only with the dashboard; the server keeps it 6 hours,
  // so this spends none of the hourly Coupang calls. A failure keeps what is on screen (a login problem goes through hikary-login).
  let refreshing = false;
  async function refreshQuietly() {
    if (refreshing || busy || !loadedAt || Date.now() - loadedAt < 30000 || !HikaryApi.hasSession() || !$('loginView').hidden || document.querySelector('dialog[open]')) return;
    refreshing = true;
    try { await Promise.all([load(), loadRequests(), loadStudies(), loadLongforms(), view === 'dashboard' ? loadReport() : null, view === 'dashboard' ? HikaryApi.request('status').then(useStatus) : null]); } catch {} finally { refreshing = false; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refreshQuietly(); });
  window.addEventListener('focus', () => void refreshQuietly());
  const openRequests = () => requests.filter(item => item.status !== '완료');
  function render() {
    renderList(); renderDashboard(); renderCalendar(); renderStudies(); renderLong();
    const waiting = requests.filter(item => item.status === '대기').length;
    $('requestCount').hidden = !waiting; $('requestCount').textContent = waiting;
  }

  // ── 콘텐츠: one row per product (Studio content table). Requests not done yet sit on top as dashed rows.
  const FILTERS = {
    전체: () => true, 요청: () => false,
    예약됨: row => PLATFORMS.some(([key]) => row[key + 'Status'] === '예약됨'),
    '남은 것': row => !settled(row),
    오류: row => PLATFORMS.some(([key]) => row[key + 'Status'] === '오류'),
    '다 올림': settled
  };
  // v3.15.0: the 「콘텐츠」 and 「게시·예약」 headers sort the list (사람: "목록에 정렬기능 넣자.. 헷갈리네..;; 게시,예약은 날짜기준", 2026-12-04).
  // v3.15.2: the list opens in 날짜 순 ▼, and a row without a date (미정) is on top of it either way, latest registered first
  // (사람: "우리 정렬 초기값을 최신 날짜로 하는건 어떨까? 미정은 지금처럼 최상단으로 하고..." — v3.15.0 opened in 등록순 so such rows
  // were not lost at the bottom). 콘텐츠 = inpock No. 게시·예약 = the date that cell shows: the earliest 예약, else the 예정일 at
  // 「게시 기본 시각」, else the last post. 등록순 = the server order, latest registered on top. The sorted header clicks between ▼ (large /
  // late on top) and ▲; the other header starts at ▼; 「등록순」 is a button of its own. No. 순 keeps rows without a No. at the bottom;
  // a date tie goes by No. the same way, then registration order (the sort is stable). Not remembered: every visit starts in 날짜 순.
  // Request rows stay on top of page 1 whatever the sort.
  let listSort = { key: 'when', dir: -1 };
  const scheduledOf = row => PLATFORMS.filter(([key]) => row[key + 'Status'] === '예약됨').map(([key]) => row[key + 'Date']).filter(Boolean).sort()[0] || '';
  const whenOf = row => scheduledOf(row) || (planOf(row) && `${planOf(row)} ${postTime()}`) || lastPosted(row);
  const noOf = row => /^\d+$/.test(row.inpockNo || '') ? Number(row.inpockNo) : null;
  const sortOrder = (x, y) => x === y ? 0 : x === null ? 2 : y === null ? -2 : x < y ? -1 : 1; // ±2: no No., bottom either way
  function byListSort(a, b) {
    if (listSort.key === 'reg') return 0;
    const when = listSort.key === 'when', x = when ? whenOf(a) || null : noOf(a), y = when ? whenOf(b) || null : noOf(b);
    if (when && (x === null || y === null)) return x === y ? 0 : x === null ? -1 : 1; // 미정 on top either way, in registration order
    const pick = sortOrder(x, y) || (when ? sortOrder(noOf(a), noOf(b)) : 0);
    return Math.abs(pick) === 2 ? pick : pick * listSort.dir;
  }
  for (const head of $('entriesHead').querySelectorAll('.sort')) head.onclick = () => {
    listSort = { key: head.dataset.sort, dir: listSort.key === head.dataset.sort && head.dataset.sort !== 'reg' ? -listSort.dir : -1 };
    listPage = 0; renderList();
  };
  function renderList() {
    renderSlots();
    const query = $('search').value.trim().toLowerCase();
    for (const node of $('filters').children) node.querySelector('b').textContent = node.dataset.filter === '요청' ? openRequests().length : rows.filter(FILTERS[node.dataset.filter]).length;
    const reqs = ['전체', '요청'].includes(filter) ? openRequests().filter(item => `${item.productName} ${item.sourceUrl}`.toLowerCase().includes(query)) : [];
    const shown = rows.filter(row => FILTERS[filter](row) && `${row.productName} ${row.category} No.${row.inpockNo}`.toLowerCase().includes(query)).sort(byListSort);
    for (const head of $('entriesHead').querySelectorAll('.sort')) {
      const on = head.dataset.sort === listSort.key; head.classList.toggle('on', on);
      if (head.dataset.sort === 'reg') { head.title = '최근에 등록한 것부터'; continue; }
      head.querySelector('i').textContent = on ? (listSort.dir < 0 ? '▼' : '▲') : '';
      head.title = on ? `${{ no: ['큰 No.', '작은 No.'], when: ['늦은 날짜', '이른 날짜'] }[listSort.key][listSort.dir < 0 ? 0 : 1]}부터 — 누르면 거꾸로` : '누르면 이 칸으로 정렬';
    }
    const [page, at] = pageOf(shown, listPage, $('entriesFoot'), next => { listPage = next; renderList(); toListTop($('entries').parentElement); }); listPage = at;
    $('entries').replaceChildren(...(at === 0 ? reqs : []).map(requestRow), ...page.map(entryRow));
    if (!reqs.length && !shown.length) $('entries').append(emptyBox(rows.length ? '조건에 맞는 콘텐츠가 없어요.' : '아직 등록된 콘텐츠가 없어요.', rows.length ? '검색어나 보기를 바꿔 보세요.' : '「소재 찾기」에서 루미한테 요청하면 여기에 쌓여요.'));
  }
  function whenCell(row) {
    const box = element('div', 'when');
    const scheduled = scheduledOf(row); // the same three dates as whenOf, the 게시·예약 sort
    const done = posted(row); const last = lastPosted(row);
    const left = placesOf(row).filter(([key]) => !['업로드완료', '보류'].includes(row[key + 'Status'])).map(([, name]) => name);
    const errors = PLATFORMS.filter(([key]) => row[key + 'Status'] === '오류').length;
    const plan = planOf(row); const late = plan && plan < today();
    if (scheduled) box.append(element('span', 'chip sched', `예약 ${shortDate(scheduled)}`));
    else if (plan) box.append(element('span', `chip plan${late ? ' late' : ''}`, `예정 ${shortDate(plan)}${late ? ' 지남' : ''}`));
    else box.append(document.createTextNode(last ? shortDate(last) : '—'));
    box.append(element('small', '', errors ? `오류 ${errors}곳` : done ? (left.length ? `${done}곳 올라감 · ${left.length === 1 ? left[0] + ' 남음' : left.length + '곳 남음'}` : '다 올라감') : `등록 ${shortDate(row.createdAt)}`));
    return box;
  }
  function entryRow(row) {
    const tr = element('div', 'tr row'); tr.onclick = event => { if (!event.target.closest('button,a')) openDetail(row); };
    const item = element('div', 'item'); const text = element('div'); const name = element('b', '', label(row));
    if (row.format) name.prepend(element('span', 'pill', row.format)); // rows made before v2.2.0
    text.append(name, element('small', '', `${row.category} · 등록 ${shortDate(row.createdAt)}`)); item.append(thumb(row), text);
    const marks = element('div', 'pfs');
    for (const [key, name] of placesOf(row)) { const post = https(row[key + 'Link']) ? row[key + 'Link'] : ''; const icon = placeIcon(row, key, name, () => openDetail(row, key), post); const views = viewsOf(row, key); if (views === undefined) marks.append(icon); else { const pair = element('span', 'pfv'); pair.append(icon, element('small', '', num(views))); marks.append(pair); } }
    const actions = element('div', 'acts');
    if (openToPublish(row)) actions.append(button('게시', () => openPublish(row), 'btn sm primary'));
    actions.append(Object.assign(button('✎', () => openDetail(row), 'ibtn'), { title: '보기·수정', ariaLabel: '보기·수정' }));
    const stats = productStats(row);
    const clicks = element('div', 'clicks', stats ? String(stats.clicks) : '—'); if (stats?.orders) clicks.append(element('small', '', `주문 ${stats.orders}`));
    // Its own column on a wide screen; on a phone the same two marks end the places row instead (css .links-in).
    const links = element('div', 'links'); const inRow = element('span', 'links-in');
    for (const [key, name, verb] of LINKS) { links.append(linkIcon(row, key, name, verb)); inRow.append(linkIcon(row, key, name, verb)); }
    marks.append(inRow);
    tr.append(item, marks, whenCell(row), links, clicks, actions); return tr;
  }
  // v2.7.2: the Partners link is shown as text to copy, never as a link we would click ourselves (self-referral).
  function requestRow(item) {
    const tr = element('div', 'tr req'); const box = element('div', 'item'); const text = element('div');
    tr.onclick = event => { if (!event.target.closest('button,a')) void ask({ sourceUrl: item.sourceUrl }, item); }; // v3.4.1: change it while it waits
    const tpl = window.HIKARY_TEMPLATE_ORDER(settings.values.templates).find(one => one.id === item.template); // v3.11.0: the owner's name
    const picked = [tpl ? `템플릿 ${tpl.no} ${tpl.name}` : '', item.instagramType ? `인스타 ${item.instagramType}` : ''].filter(Boolean).join(' · ');
    text.append(element('b', '', item.productName || item.sourceUrl.replace(/^https:\/\//, '').split('?')[0]), element('small', '', `${shortDate(item.requestedAt)} 요청 · ${picked || item.from || '루미한테 요청'}`));
    text.title = [item.from, item.note && `루미에게: ${item.note}`].filter(Boolean).join('\n');
    // v3.9.0: Lumi's draft — its cover with ▶ instead of 「⋯」; ▶ opens the request window playing it (the rest of the row only opens it).
    const draft = playable(item.draftUrl);
    if (draft) {
      const th = element('button', 'thumb draft-th'); th.type = 'button'; th.setAttribute('aria-label', '초안 영상 보기');
      const cover = coverUrl(item.draftCover); if (cover) th.style.backgroundImage = `url("${coverSmall(cover)}")`;
      th.append(element('i', 'play-badge', '▶')); th.onclick = () => void ask({ sourceUrl: item.sourceUrl }, item, true);
      box.append(th, text);
    } else box.append(element('span', 'thumb', '⋯'), text);
    const state = element('div', 'pfs');
    state.append(draft ? element('span', 'chip draft', `● 초안 도착 · ${shortDate(item.draftAt)}`) : element('span', `chip req${item.status === '진행' ? ' doing' : ''}`, item.status === '진행' ? '루미가 만드는 중' : '루미 대기 중'));
    const hint = element('div', 'when'); hint.append(element('small', '', draft ? '▶ 눌러 보기 · 컨펌은 채팅으로' : 'Claude에서 「요청 확인해줘」'));
    const actions = element('div', 'acts');
    if (item.affiliateUrl) {
      const copy = button('링크 복사', async () => {
        try { await navigator.clipboard.writeText(item.affiliateUrl); copy.textContent = '복사됨 ✓'; setTimeout(() => { copy.textContent = '링크 복사'; }, 1500); }
        catch { notice('복사하지 못했어요. 운영대장 「요청」 탭에서 복사해주세요.', true); }
      });
      actions.append(copy);
    }
    if (https(item.sourceUrl)) actions.append(link('상품 ↗', item.sourceUrl, 'btn sm'));
    if (item.status === '대기') actions.append(button('지우기', () => void task(async () => { await HikaryApi.request('requestUpdate', { id: item.id, delete: true }); await loadRequests(); toast('요청을 지웠어요.'); })));
    tr.append(box, state, hint, element('div', 'links'), element('div', 'clicks'), actions); return tr;
  }
  function setFilter(next) { filter = next; listPage = 0; for (const node of $('filters').children) node.classList.toggle('on', node.dataset.filter === next); renderList(); }
  for (const node of $('filters').children) node.onclick = () => setFilter(node.dataset.filter);
  // v3.12.0: the one search box searches the tab on screen (숏폼 or 롱폼); from an episode page it goes back to the 롱폼 list.
  $('search').oninput = () => {
    if (view !== 'content') go('content');
    if (ctab === 'long') { longPage = 0; renderLong(); return; }
    if (mode !== 'list') setMode('list'); listPage = 0; renderList();
  };
  $('refresh').onclick = () => void task(async () => { await load(); await loadRequests(); await loadReport(); notice(`${rows.length}건을 불러왔어요.`); });

  // ── v3.1.0 캘린더 (주간 · 월간): posted and scheduled places by day. An empty day's 「＋」 opens 「게시」 for that day at POST_TIME.
  const DOW = ['일', '월', '화', '수', '목', '금', '토']; // v3.7.1: weeks start on Sunday (사람: "일욜로 바꾸자", 2026-11-16) — the order of getDay()
  const STATE_WORD = { done: '올라감', sched: '예약됨', err: '오류', plan: '예정' };
  const dayKey = date => date.toLocaleDateString('sv-SE');
  const today = () => dayKey(new Date());
  const addDays = (date, n) => { const day = new Date(date); day.setDate(day.getDate() + n); return day; };
  const startOfWeek = date => { const day = new Date(date); day.setHours(0, 0, 0, 0); return addDays(day, -day.getDay()); };
  let mode = 'list';
  try { if (localStorage.getItem('hikary-content-mode') === 'calendar') mode = 'calendar'; } catch {} // remembered per browser
  let calView = 'week';
  let anchor = new Date();
  let selectedDay = today();
  // One event per product per day: the places with a date there (up, scheduled or failed), the earliest time and the strongest state.
  function events() {
    const byDay = new Map();
    for (const row of rows) for (const [key] of PLATFORMS) {
      const status = row[key + 'Status']; const at = row[key + 'Date'];
      if (!at || !['업로드완료', '예약됨', '오류'].includes(status)) continue;
      const day = at.slice(0, 10); const time = at.slice(11, 16); const id = row.id + day;
      if (!byDay.has(id)) byDay.set(id, { row, day, time, keys: [] });
      const event = byDay.get(id); event.keys.push(key); if (time && (!event.time || time < event.time)) event.time = time;
    }
    const shorts = [...byDay.values()].map(event => ({ ...event, state: event.keys.some(key => event.row[key + 'Status'] === '예약됨') ? 'sched' : event.keys.some(key => event.row[key + 'Status'] === '오류') ? 'err' : 'done' }));
    // v3.12.0: 롱폼 공개일 from the ledger tab 「롱폼」 — a purple card (dashed until 예약). 「＋ 비어 있음」 and Buffer's slots count shorts only.
    const longs = freshLongs().filter(item => item.sheet?.publishAt).map(item => ({ long: item, day: item.sheet.publishAt.slice(0, 10), time: item.sheet.publishAt.slice(11, 16), keys: [],
      state: item.sheet.stage === '공개' ? 'done' : item.sheet.stage === '예약' ? 'sched' : 'plan' }));
    // v3.14.0: a planned product is a dashed card on its 예정일 at 「게시 기본 시각」 — it fills the day like a post (no 「＋ 비어 있음」).
    const plans = rows.filter(planOf).map(row => ({ row, day: planOf(row), time: postTime(), keys: [], state: 'plan' }));
    return [...shorts, ...plans, ...longs].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  }
  const eventsOn = (list, day) => list.filter(event => event.day === day);
  const shortsOn = (list, day) => eventsOn(list, day).filter(event => !event.long);
  // One short a day: other products already up, scheduled or planned that day (for the ✎ note and the calendar's 「겹침」).
  const takenOn = (day, exceptId) => rows.filter(row => row.id !== exceptId && (planOf(row) === day || PUBLISH.some(([key]) => ['예약됨', '업로드완료'].includes(row[key + 'Status']) && (row[key + 'Date'] || '').startsWith(day))));
  function eventCard(event) {
    if (event.long) {
      const card = button('', () => { location.hash = `#longform/${event.long.ep}`; }, `ev long ${event.state}`);
      const top = element('span', 'ev-top'); top.append(longThumb(event.long), element('b', '', `${epName(event.long.ep)} ${longTitle(event.long)}`));
      card.append(element('span', 't', `${event.time || '—'} · 롱폼 ${event.state === 'done' ? '공개' : event.state === 'sched' ? '예약' : event.long.sheet.stage || '공개 예정'}`), top); return card;
    }
    const late = event.state === 'plan' && event.day < today();
    const card = button('', () => openDetail(event.row), `ev ${event.state}${late ? ' late' : ''}`);
    const top = element('span', 'ev-top'); top.append(thumb(event.row), element('b', '', label(event.row)));
    const marks = element('span', 'pfs'); for (const key of event.keys) marks.append(placeIcon(event.row, key, PLATFORMS.find(([name]) => name === key)[1]));
    if (event.state === 'plan') marks.append(element('small', event.row.videoUrl ? 'ok' : 'none', event.row.videoUrl ? '영상 준비됨' : '영상 없음'));
    card.append(element('span', 't', `${event.time || '—'} · ${STATE_WORD[event.state]}${late ? ' · 지남' : ''}`), top, marks); return card;
  }
  function renderSlots() { // Buffer free plan: 10 waiting posts per channel — show the fullest one, in the calendar and (v3.16.1) the list bar
    const used = Math.max(0, ...['instagram', 'tiktok'].map(key => rows.filter(row => row[key + 'Status'] === '예약됨').length));
    for (const id of ['calSlots', 'listSlots']) {
      const meter = element('span', 'meter'); const fill = element('i'); fill.style.width = `${Math.min(used, 10) * 10}%`; fill.classList.toggle('low', used >= 8); meter.append(fill);
      $(id).replaceChildren(element('span', '', 'Buffer 예약 칸'), meter, element('b', '', `${used} / 10`));
    }
  }
  function renderWeek(list) {
    const start = startOfWeek(anchor); const end = addDays(start, 6);
    $('calRange').textContent = `${start.getMonth() + 1}월 ${start.getDate()}일 – ${end.getMonth() !== start.getMonth() ? `${end.getMonth() + 1}월 ` : ''}${end.getDate()}일`;
    $('weekGrid').replaceChildren(...DOW.map((name, i) => {
      const date = addDays(start, i); const day = dayKey(date); const items = eventsOn(list, day);
      const clash = shortsOn(list, day).length > 1;
      const column = element('div', `day${day < today() ? ' past' : ''}${day === today() ? ' today' : ''}${clash ? ' clash' : ''}`);
      const head = element('header'); head.append(element('span', '', name), element('b', '', String(date.getDate())));
      if (clash) head.append(element('span', 'clash-tag', `${shortsOn(list, day).length}개 겹침`));
      const body = element('div', 'day-body'); body.append(...items.map(eventCard));
      if (!shortsOn(list, day).length && day >= today()) body.append(button('＋ 비어 있음', () => openPick(day), 'add'));
      column.append(head, body); return column;
    }));
  }
  function renderMonth(list) {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1); const start = startOfWeek(first);
    $('calRange').textContent = `${first.getFullYear()}년 ${first.getMonth() + 1}월`;
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const date = addDays(start, i); const day = dayKey(date); const inMonth = date.getMonth() === first.getMonth();
      if (i % 7 === 0 && i >= 28 && !inMonth) break; // no row that is all next month
      // v3.17.2: one button per cell (no button inside a button) — a click that lands on a line opens it; the day is picked either way,
      // so the right card shows that day after the ✎ window closes. Keyboard: pick the day, then its card on the right.
      const cell = button('', click => { const mini = click.target.closest('.mini'); selectedDay = day; renderCalendar(); mini?.open(); }, `cell${inMonth ? '' : ' out'}${day < today() ? ' past' : ''}${day === today() ? ' today' : ''}${day === selectedDay ? ' sel' : ''}`);
      cell.append(element('span', 'd', date.getDate() === 1 ? `${date.getMonth() + 1}.1` : String(date.getDate())));
      if (shortsOn(list, day).length > 1) { cell.classList.add('clash'); cell.append(element('span', 'clash-tag', '겹침')); }
      const items = eventsOn(list, day);
      for (const event of items.slice(0, 3)) { const mini = element('span', `mini ${event.long ? 'long ' : ''}${event.state}`); mini.open = event.long ? () => { location.hash = `#longform/${event.long.ep}`; } : () => openDetail(event.row); mini.append(event.long ? longThumb(event.long) : thumb(event.row), element('span', '', event.long ? epName(event.long.ep) : event.row.inpockNo ? `No.${event.row.inpockNo}` : event.row.productName), element('i')); cell.append(mini); }
      if (items.length > 3) cell.append(element('span', 'more', `+${items.length - 3}`));
      if (!shortsOn(list, day).length && inMonth && day >= today()) cell.append(element('span', 'plus', '＋'));
      cells.push(cell);
    }
    $('monthGrid').replaceChildren(...cells);
    // The chosen day, then this month in numbers.
    const date = new Date(selectedDay + 'T00:00'); const items = eventsOn(list, selectedDay);
    const dayCard = element('section', 'card'); const title = element('h2', '', `${date.getMonth() + 1}월 ${date.getDate()}일 (${DOW[date.getDay()]})`);
    if (selectedDay === today()) title.append(element('small', '', '오늘'));
    dayCard.append(title, ...items.map(eventCard));
    if (!shortsOn(list, selectedDay).length) {
      if (!items.length) dayCard.append(emptyBox('이날은 비어 있어요'));
      if (selectedDay >= today()) { const add = button('＋ 이날 게시하기', () => openPick(selectedDay), 'btn sm primary'); add.style.width = '100%'; dayCard.append(add); }
    }
    const month = dayKey(first).slice(0, 7); const inMonth = list.filter(event => event.day.startsWith(month));
    const count = status => inMonth.reduce((sum, event) => sum + event.keys.filter(key => event.row[key + 'Status'] === status).length, 0);
    const summary = element('section', 'card'); summary.append(element('h2', '', `${first.getMonth() + 1}월`));
    const stats = element('div', 'stats four');
    for (const [value, name] of [[new Set(inMonth.filter(event => event.keys.some(key => event.row[key + 'Status'] === '업로드완료')).map(event => event.row.id)).size, '올린 상품'], [count('업로드완료'), '올린 게시물'], [count('예약됨'), '예약'], [count('오류'), '오류']]) {
      const box = element('div'); box.append(element('b', '', String(value)), element('span', '', name)); stats.append(box);
    }
    summary.append(stats); $('dayPanel').replaceChildren(dayCard, summary);
  }
  function renderCalendar() {
    if (mode !== 'calendar') return;
    const list = events(); renderSlots();
    $('weekGrid').hidden = calView !== 'week'; $('monthWrap').hidden = calView !== 'month';
    $('calWeek').classList.toggle('on', calView === 'week'); $('calMonth').classList.toggle('on', calView === 'month');
    $('calToday').textContent = calView === 'week' ? '이번 주' : '이번 달';
    if (calView === 'week') renderWeek(list); else renderMonth(list);
  }
  function setMode(next) {
    mode = next; try { localStorage.setItem('hikary-content-mode', next); } catch {}
    $('listBox').hidden = mode !== 'list'; $('calendarBox').hidden = mode !== 'calendar';
    $('modeList').classList.toggle('on', mode === 'list'); $('modeCal').classList.toggle('on', mode === 'calendar');
    renderCalendar();
  }
  $('modeList').onclick = () => setMode('list');
  $('modeCal').onclick = () => setMode('calendar');
  $('calWeek').onclick = () => { calView = 'week'; renderCalendar(); };
  $('calMonth').onclick = () => { calView = 'month'; renderCalendar(); };
  const shift = step => { anchor = calView === 'week' ? addDays(anchor, 7 * step) : new Date(anchor.getFullYear(), anchor.getMonth() + step, 1); renderCalendar(); };
  $('calPrev').onclick = () => shift(-1);
  $('calNext').onclick = () => shift(1);
  $('calToday').onclick = () => { anchor = new Date(); selectedDay = today(); renderCalendar(); };
  // 「＋」 on an empty day: pick something not yet published, then 「게시」 opens with that day at POST_TIME.
  function openPick(day) {
    const date = new Date(day + 'T00:00');
    $('pickTitle').textContent = `${date.getMonth() + 1}월 ${date.getDate()}일에 올릴 콘텐츠`;
    const choices = rows.filter(openToPublish);
    $('pickList').replaceChildren(...(choices.length ? choices.map(row => {
      const item = button('', () => { $('pickDialog').close(); openPublish(row, { date: day, time: postTime() }); }, 'pick-item');
      const text = element('span', 'pick-text'); text.append(element('b', '', label(row)), element('small', row.videoUrl ? 'ok' : 'none', row.videoUrl ? '영상 준비됨' : '영상 없음 — 루미에게 「영상 올려줘」'));
      item.append(thumb(row), text); return item;
    }) : [emptyBox('올릴 콘텐츠가 없어요', '모두 올렸거나 예약해 뒀어요.')]));
    $('pickDialog').showModal();
  }
  $('pickClose').onclick = () => $('pickDialog').close();
  $('pickForm').onsubmit = event => event.preventDefault();

  // ── v3.2.0 쿠팡 실적: the Partners report covers the whole account (links made before HIKARY too).
  // Clicks and orders carry `ctag` = the product number of the link, so a ledger row is matched by the number in its address.
  const productId = row => (/\/products\/(\d+)/.exec(row.sourceUrl || '') || [])[1] || '';
  const won = value => `${Math.round(value).toLocaleString('ko-KR')}원`;
  const reportDay = value => new Date(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00`);
  function productStats(row) {
    const id = productId(row); if (!id || !report?.reports) return null;
    const clicks = (report.reports.clicks || []).filter(item => String(item.ctag) === id).reduce((sum, item) => sum + (Number(item.click) || 0), 0);
    const orders = (report.reports.orders || []).filter(item => String(item.ctag) === id);
    return { clicks, orders: orders.length, commission: orders.reduce((sum, item) => sum + (Number(item.commission) || 0), 0) };
  }
  async function loadReport() {
    try { report = await HikaryApi.request('report', {}); if (report.usage) { coupang.usage = report.usage; showQuota(); } }
    catch (error) { if (error.auth) return; report = { error: error.message }; }
    renderDashboard(); renderList();
  }
  function renderCoupang() {
    const note = $('coupangNote');
    if (!report || report.error) {
      for (const id of ['coupangTotals', 'coupangBars', 'coupangAxis', 'monthTotals']) $(id).replaceChildren(); $('monthNote').hidden = true;
      note.textContent = report ? report.error : '불러오는 중…'; note.hidden = false; $('coupangUpdated').textContent = '';
      paged('productClicks', []); paged('recentOrders', []); return;
    }
    // Daily totals come from the commission report (click · order · commission per day); days without a row are zero.
    const byDay = new Map((report.reports.commission || []).map(item => [String(item.date), item]));
    const days = []; for (let day = reportDay(report.startDate); dayKey(day).replaceAll('-', '') <= report.endDate; day = addDays(day, 1)) days.push(dayKey(day).replaceAll('-', ''));
    // v3.8.6: the two cards of the Partners home. 쿠팡 실적 = 「일별 실적」: the 30 days the server asks for (to yesterday).
    // 이번 달 집계 = the 1st to yesterday, counted inside those days (no extra call); on the 1st it is empty — zeros and a note.
    const tick = day => `${day.slice(4, 6)}.${day.slice(6, 8)}`;
    const span = list => `${tick(list[0])}~${tick(list.at(-1))}`;
    const monthStart = dayKey(addDays(reportDay(report.endDate), 1)).slice(0, 7).replace('-', '') + '01';
    const month = days.filter(day => day >= monthStart);
    const money = value => `₩${Math.round(value).toLocaleString('ko-KR')}`;
    const box = (value, name, accent) => { const node = element('div', accent ? 'accent' : ''); node.append(element('b', '', value), element('span', '', name)); return node; };
    const five = list => {
      const sum = key => list.reduce((total, day) => total + (Number(byDay.get(day)?.[key]) || 0), 0);
      return [box(String(sum('click')), '클릭'), box(String(sum('order')), '구매'), box(`${(sum('click') ? sum('order') / sum('click') * 100 : 0).toFixed(2)}%`, '전환율'),
        box(money(sum('gmv')), '합산 금액'), box(money(sum('commission')), '수익', true)];
    };
    $('coupangTotals').replaceChildren(...five(days)); $('monthTotals').replaceChildren(...five(month));
    const most = Math.max(1, ...days.map(day => Number(byDay.get(day)?.click) || 0));
    $('coupangBars').replaceChildren(...days.map(day => {
      const item = byDay.get(day) || {}; const click = Number(item.click) || 0; const order = Number(item.order) || 0;
      const bar = element('i', order ? 'hi' : ''); bar.style.height = `${Math.max(2, click / most * 100)}%`;
      bar.title = `${day.slice(4, 6)}.${day.slice(6, 8)} 클릭 ${click}${order ? ` · 주문 ${order} · ${won(Number(item.commission) || 0)}` : ''}`; return bar;
    }));
    $('coupangAxis').replaceChildren(...(days.length ? [days[0], days[Math.floor(days.length / 2)], days.at(-1)].map(day => element('span', '', tick(day))) : []));
    const failed = Object.keys(report.errors || {});
    $('coupangUpdated').textContent = `${tick(report.endDate)} 기준`; // v3.8.5: the last day counted · v3.11.2: one 「… 기준」 next to every card title
    $('coupangUpdated').title = `파트너스 계정 전체 · 쿠팡에서 받아 온 시각 ${shortDate(new Date(report.fetchedAt).toLocaleString('sv-SE').slice(0, 16))} · 쿠팡은 하루 한 번 집계해서 오늘 숫자는 내일 들어와요`;
    // 상품별 클릭 and the list's 쿠팡 클릭 column keep the 30 days too (clicks are not empty at the start of a month).
    $('coupangRange').textContent = `최근 30일 · ${span(days)}`; $('clicksRange').textContent = `최근 30일 · ${span(days)} · HIKARY 콘텐츠`; $('clicksHead').textContent = '쿠팡 클릭 · 30일';
    $('ordersRange').textContent = `${month.length ? span(month) : `${tick(monthStart)}~`} · 계정 전체`;
    $('monthNote').textContent = '이번 달 집계는 내일부터 보여요'; $('monthNote').hidden = !!month.length;
    note.textContent = failed.length ? `${failed.join('·')} 리포트를 받지 못했어요` : ''; note.hidden = !failed.length;
    // HIKARY products by clicks (30 days), then this month's orders of the whole account.
    const products = rows.map(row => ({ row, stats: productStats(row) })).filter(item => item.stats).sort((a, b) => b.stats.clicks - a.stats.clicks || b.row.createdAt.localeCompare(a.row.createdAt));
    paged('productClicks', products.length ? products.map(({ row, stats }) => {
      const line = element('div', 'trow'); line.style.cursor = 'pointer'; line.onclick = () => openDetail(row);
      line.append(thumb(row), element('span', '', label(row)), element('b', 'num', `클릭 ${stats.clicks}${stats.orders ? ` · 주문 ${stats.orders} · ${won(stats.commission)}` : ''}`)); return line;
    }) : [emptyBox('상품 주소에서 번호를 찾지 못했어요')]);
    const ids = new Set(rows.map(productId).filter(Boolean));
    const orders = [...(report.reports.orders || [])].filter(item => String(item.date) >= monthStart).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    paged('recentOrders', orders.length ? orders.map(item => {
      const line = element('div', 'trow'); const text = element('span', 'order-name', String(item.productName || '상품'));
      if (ids.has(String(item.ctag))) text.prepend(element('span', 'chip done', 'HIKARY'));
      line.append(element('b', '', tick(String(item.date))), text, element('b', 'num', won(Number(item.commission) || 0))); return line;
    }) : [emptyBox('이번 달 주문이 없어요')]);
  }

  // ── 대시보드: the ledger, Buffer's post numbers (v3.6.0) and the Coupang report.
  function renderDashboard() {
    renderCoupang();
    $('statContents').textContent = new Set(rows.map(row => row.sourceUrl || row.productName)).size;
    $('statPosted').textContent = rows.reduce((sum, row) => sum + posted(row), 0);
    $('statViews').textContent = num(rows.reduce((sum, row) => sum + totalViews(row), 0));
    const week = rows.reduce((sum, row) => sum + recent(row), 0); $('statWeek').textContent = week ? `+${week}` : '0';
    const latest = rows.filter(lastPosted).sort((a, b) => lastPosted(b).localeCompare(lastPosted(a)))[0];
    if (!latest) $('latest').replaceChildren(emptyBox('아직 올린 게시물이 없어요.'));
    else {
      // Studio card: the vertical cover on a blurred copy of itself, the title over it. Rows from before covers show the inpock image.
      const nodes = []; const cover = coverUrl(latest.coverUrl); const src = imageUrl(latest.inpockImage);
      if (cover) {
        const hero = element('div', 'latest-hero'); hero.onclick = event => { if (!event.target.closest('a')) openDetail(latest); };
        const back = element('img', 'bg'); back.src = coverSmall(cover); back.alt = '';
        const front = element('img', 'fg'); front.src = coverSmall(cover); front.alt = '커버';
        const file = element('a', 'dl'); file.href = coverFile(cover, latest); file.download = ''; file.title = '커버 저장'; file.setAttribute('aria-label', '커버 저장');
        file.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>';
        hero.append(back, front, element('p', 'over', label(latest)), file); nodes.push(hero);
      } else {
        if (src) { const img = element('img', 'latest-img'); img.src = src; img.alt = ''; img.onclick = () => openDetail(latest); nodes.push(img); }
        nodes.push(element('p', 'latest-title', label(latest)));
      }
      nodes.push(element('p', 'latest-meta', `${shortDate(lastPosted(latest))} 게시 · ${latest.category}`));
      for (const [key, name] of placesOf(latest)) {
        const line = element('div', 'prow'); const status = latest[key + 'Status'] || '미업로드';
        line.append(placeIcon(latest, key, name), element('span', '', name), element('span', 'st', status === '업로드완료' ? (viewsOf(latest, key) !== undefined ? '조회 ' + num(viewsOf(latest, key)) + ' · ' : '') + (shortDate(latest[key + 'Date']) || '올라감') : status === '미업로드' ? '아직' : status));
        if (https(latest[key + 'Link'])) line.append(Object.assign(link('↗', latest[key + 'Link'], 'ibtn'), { title: '게시물 열기' }));
        nodes.push(line);
      }
      $('latest').replaceChildren(...nodes);
    }
    paged('todo', todoItems());
    // Scheduled places in the next 7 days, one line per product and time.
    const soon = new Map();
    for (const row of rows) for (const [key] of PUBLISH) {
      const at = row[key + 'Date']; if (row[key + 'Status'] !== '예약됨' || !at) continue;
      const due = new Date(at.replace(' ', 'T')); if (due - Date.now() > 7 * 864e5) continue;
      const id = row.id + at; if (!soon.has(id)) soon.set(id, { row, at, keys: [] }); soon.get(id).keys.push(key);
    }
    const lines = [...soon.values()].sort((a, b) => a.at.localeCompare(b.at)).map(({ row, at, keys }) => {
      const line = element('div', 'trow'); line.append(element('b', '', shortDate(at)), element('span', '', label(row)));
      const marks = element('span', 'pfs'); marks.style.marginLeft = 'auto';
      for (const key of keys) marks.append(placeIcon(row, key, PLATFORMS.find(([name]) => name === key)[1]));
      line.append(marks); line.style.cursor = 'pointer'; line.onclick = () => openDetail(row); return line;
    });
    paged('upcoming', lines.length ? lines : [emptyBox('이번 주 예약이 없어요', '「콘텐츠」에서 「게시」로 예약을 걸어요')]);
  }
  function todoItems() {
    const items = [];
    const add = (text, ...actions) => { const line = element('div', 'trow'); line.append(element('span', '', text), ...actions); items.push(line); };
    const tick = (row, key) => button('체크', () => { openDetail(row); showTab(key); });
    // v3.14.0: 「예정일」 tomorrow or sooner (or gone by) with nothing scheduled yet — on top, oldest first: the owner looks every morning.
    for (const item of freshLongs().filter(one => one.upload?.error)) { add(`${epName(item.ep)} 유튜브 ${item.upload.text}`, button('보기', () => { location.hash = `#longform/${item.ep}/info`; })); items.at(-1).title = item.upload.error; } // v3.19.0
    const soon = dayKey(addDays(new Date(), 1));
    for (const row of rows.filter(row => planOf(row) && planOf(row) <= soon).sort((a, b) => planOf(a).localeCompare(planOf(b)))) {
      const plan = planOf(row);
      add(`${row.inpockNo ? `No.${row.inpockNo}` : row.productName} ${plan < today() ? `예정일(${shortDate(plan)}) 지남` : plan === today() ? '오늘 예정' : `내일(${shortDate(plan)}) 예정`} — 아직 「게시」 안 걸었어요`, button('게시', () => openPublish(row), 'btn sm primary'));
    }
    if (bufferLimitedAt) add(`Buffer 호출 한도에 걸려 ${bufferLimitedAt.slice(11)}부터 결과 받기를 쉬는 중 — 올라간 기록이 늦게 채워져요`, link('Buffer ↗', 'https://publish.buffer.com', 'btn sm'));
    else if (metricsError) { // the line above already says why while Buffer rests
      add(`지표를 못 받았어요 (${shortDate(metricsError.at)}${metricsError.total ? ` · ${metricsError.total}곳 중 ${metricsError.missed}곳` : ''}) — 조회수가 늦게 채워져요`);
      items.at(-1).title = metricsError.message || '';
    }
    if (cloudHigh()) add(`Cloudinary 크레딧 ${credit(cloudUsage.credits.used)} / ${credit(cloudUsage.credits.limit)} 썼어요 (${Math.round(cloudUsage.credits.percent)}%) — 콘솔에서 확인해 주세요`, link('Cloudinary ↗', 'https://console.cloudinary.com', 'btn sm')); // v3.11.0
    for (const row of rows) {
      const no = row.inpockNo ? `No.${row.inpockNo}` : row.productName;
      for (const [key, name] of PUBLISH) {
        const failed = row[key + 'Status'] === '오류'; const reason = errorFor(row, key);
        // v3.18.0 (server 2.31.0): 「upload」 = 「게시」 asked, not on YouTube yet. A reason beside it means a try failed and the server goes on trying.
        const retrying = key === 'youtube' && row.youtubeStatus === '예약됨' && row.youtubePostId === 'upload' && reason;
        if (failed || retrying) { add(failed ? `${no} ${name} 게시 오류` : `${no} 유튜브에 아직 못 올렸어요 — 10분마다 다시 해요`, button('보기', () => openDetail(row, key))); items.at(-1).title = reason; }
      }
      const videoUp = PUBLISH.some(([key]) => row[key + 'Status'] === '업로드완료');
      if (igType(row) === '캐러셀' && videoUp && (row.carouselStatus || '미업로드') === '미업로드') add(`${no} 인스타 캐러셀 올리기`, button('기록', () => openDetail(row, 'carousel')));
      // v3.5.0: these stay until ticked in the ✎ window. The Inpock link has to be in before the post goes out.
      const goingOut = PLATFORMS.some(([key]) => ['예약됨', '업로드완료'].includes(row[key + 'Status']));
      if (goingOut && !row.inpockLinkedAt) add(`${no} 인포크링크 넣기`, link('인포크 ↗', 'https://link.inpock.co.kr/inpockhome', 'btn sm'), tick(row, 'inpock'));
      if (row[igKey(row) + 'Status'] === '업로드완료' && row.kittyKeyword && !row.kittyLinkedAt) add(`${no} 키티챗 연결 · ${row.kittyKeyword}`, link('키티챗 ↗', 'https://kittychat.ai', 'btn sm'), tick(row, 'kitty'));
      if (openToPublish(row) && !row.videoUrl && !PUBLISH.some(([key]) => ['업로드완료', '예약됨'].includes(row[key + 'Status']))) add(`${no} 게시할 영상 없음 — 루미에게 「영상 올려줘」`);
    }
    // v3.17.0 (server 2.29.0): the 스레드 token — refresh failed, ending within 14 days, or refused (a new 60-day token goes in THREADS_TOKEN).
    if (threadsInfo?.token) {
      const ends = threadsInfo.expiresAt ? (new Date(threadsInfo.expiresAt.replace(' ', 'T') + ':00+09:00') - Date.now()) / 864e5 : Infinity;
      if (threadsInfo.meError) { add(`스레드 열쇠가 듣지 않아요 — 새 장기 토큰을 THREADS_TOKEN에 넣어 주세요`); items.at(-1).title = threadsInfo.meError; }
      else if (threadsInfo.error) { add(`스레드 열쇠를 새로 고치지 못했어요 (${shortDate(threadsInfo.error.at)})${threadsInfo.expiresAt ? ` — ${shortDate(threadsInfo.expiresAt)}에 끝나요` : ''} · 다음 날 다시 해요`); items.at(-1).title = threadsInfo.error.message || ''; }
      else if (ends < 14) add(`스레드 열쇠가 ${shortDate(threadsInfo.expiresAt)}에 끝나요 — 새 장기 토큰을 THREADS_TOKEN에 넣어 주세요`);
    }
    for (const row of rows) if (row.threadsStatus === '업로드완료' && /^\d+$/.test(row.threadsPostId || '')) add(`${row.inpockNo ? `No.${row.inpockNo}` : row.productName} 스레드 첫 답글(링크) 아직 — 하루 동안 서버가 다시 달아요`, button('보기', () => openDetail(row, 'threads')));
    const waiting = openRequests().length;
    if (waiting) add(`보낸 요청 ${waiting}개 — Claude에서 「요청 확인해줘」`, button('보기', () => { go('content'); setFilter('요청'); }));
    const studyCount = state => studies.filter(item => item.status === state).length;
    const again = studies.filter(item => item.status === '검토요청' && item.result).length;
    if (studyCount('검토요청')) add(`스터디 검토 요청 ${studyCount('검토요청')}개${again ? ` (다시 요청 ${again})` : ''} — Claude에서 「스터디 확인해줘」`, button('보기', () => { go('study'); setStudyFilter('검토요청'); }));
    if (studyCount('검토완료')) add(`스터디 결정 대기 ${studyCount('검토완료')}개 — Claude에서 「스터디 S○ 얘기하자」`, button('보기', () => { go('study'); setStudyFilter('검토완료'); }));
    // v3.12.0: 말랑이 스토리 — 조이 (or HIKARY님) wrote last in an episode's 소통 folder, so Lumi should look. The web cannot wake Claude.
    for (const item of freshLongs().filter(one => longTurn(one) === '루미')) add(`${epName(item.ep)} 소통 — 루미 확인 기다리는 중 · Claude에서 「드라이브 봐줘」`, button('보기', () => { location.hash = `#longform/${item.ep}`; }));
    if (!items.length) items.push(element('div', 'trow ok-line', '할 일이 없어요'));
    return items;
  }

  // Save sends the whole row back with its revision, so upload records are kept and a newer sheet edit is not overwritten.
  async function save(changes, done) {
    const payload = { ...current, ...changes }; delete payload.createdAt;
    await HikaryApi.request('save', payload); await load(); notice(done);
  }

  // ── ✎ 세부정보 (v3.0.0): tabs on the left, Studio-style panel on the right with the per-place upload record.
  let detailTab = 'product';
  let focusPlace = '';
  let openRecord = '';
  function showTab(tab) {
    detailTab = tab;
    for (const node of $('detailTabs').children) { const on = node.dataset.tab === tab; node.classList.toggle('on', on); node.setAttribute('aria-selected', on); }
    for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab;
  }
  for (const node of document.querySelectorAll('h3.sec .pf, .igs .pf')) node.innerHTML = svgMark(node.classList[1]);
  for (const node of $('detailTabs').children) node.onclick = () => { showTab(node.dataset.tab); $('detailDialog').querySelector('.dialog-body').scrollTop = 0; };
  // A required field on a hidden tab cannot show its message, so open that tab first.
  $('detailForm').addEventListener('invalid', event => { const panel = event.target.closest('[data-panel]'); if (panel?.hidden) showTab(panel.dataset.panel); }, true);
  const titleCount = () => { $('d-youtubeCount').textContent = `${$('d-youtubeTitle').value.length} / 100`; };
  // v3.17.0: 스레드 posts stop at 500 (Threads' count); over it turns red, and 「게시」 is refused by the server.
  function threadsCount() {
    for (const key of ['threads', 'threadsReply']) { const n = threadsLength($('d-' + key).value.trim()); const note = $('d-' + key + 'Count'); note.textContent = `${n} / 500`; note.classList.toggle('over', n > 500); }
  }
  // The card news as Threads will get it, in order (small copies from Cloudinary).
  const threadsAt_ = (url, width) => coverUrl(url) ? coverAt(url, width + ',q_auto,f_auto') : '';
  // v3.17.1: the ✎ third shot — shown only when there is card news, so the cover and the inpock image keep their size for the rest.
  let threadsPage = 0;
  function threadsShot() {
    const list = current ? threadsImages(current) : []; const shot = $('d-threadsShot');
    shot.hidden = !list.length; shot.parentNode.classList.toggle('three', list.length > 0);
    if (!list.length) return;
    threadsPage = Math.min(threadsPage, list.length - 1);
    $('d-threadsImage').src = threadsAt_(list[threadsPage], 'w_400'); $('d-threadsCnt').textContent = `${threadsPage + 1}/${list.length}`;
  }
  const threadsStep = d => () => { const n = threadsImages(current).length; threadsPage = (threadsPage + d + n) % n; threadsShot(); };
  $('d-threadsPrev').onclick = threadsStep(-1); $('d-threadsNext').onclick = threadsStep(1);
  $('d-threadsOpen').onclick = () => openThreadsView(threadsPage);
  // The big view: one scroll-snap track (a phone swipes), ‹ › and ← → on a PC, Esc closes (the dialog's own).
  const track = $('threadsTrack');
  const viewAt = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
  const viewGo = d => track.scrollTo({ left: Math.max(0, Math.min(track.children.length - 1, viewAt() + d)) * track.clientWidth, behavior: 'smooth' });
  track.onscroll = () => { $('threadsViewCount').textContent = `${viewAt() + 1} / ${track.children.length}`; };
  function openThreadsView(at) {
    const list = threadsImages(current); if (!list.length) return;
    track.replaceChildren(...list.map((url, i) => Object.assign(element('img'), { src: threadsAt_(url, 'w_1080'), alt: `${i + 1}장` })));
    $('threadsView').showModal(); track.scrollLeft = at * track.clientWidth; track.onscroll();
  }
  $('threadsViewPrev').onclick = () => viewGo(-1); $('threadsViewNext').onclick = () => viewGo(1);
  $('threadsViewClose').onclick = () => $('threadsView').close();
  $('threadsView').onclick = event => { if (event.target === $('threadsView')) $('threadsView').close(); };
  $('threadsView').onkeydown = event => { const d = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (d) { event.preventDefault(); viewGo(d); } };
  function threadsStrip(row) {
    const list = threadsImages(row);
    if (!list.length) return [element('small', 'dim', `카드뉴스를 아직 안 올렸어요 — 루미에게 「No.${row.inpockNo || '○○○'} 스레드 올려줘」`)];
    return [...list.map((url, i) => { const img = element('img'); img.src = threadsAt_(url, 'w_120'); img.alt = `${i + 1}장`; img.loading = 'lazy'; const open = button('', () => openThreadsView(i), ''); open.setAttribute('aria-label', `${i + 1}장 크게 보기`); open.append(img); return open; }), element('small', 'dim', `${list.length}장 · 누르면 크게`)];
  }
  function openDetail(row, place = '') {
    current = row; dirty = false; focusPlace = place; threadsPage = 0; openRecord = place === 'carousel' && (row.carouselStatus || '미업로드') === '미업로드' ? 'carousel' : '';
    showTab(place && place !== 'carousel' ? 'sns' : detailTab);
    for (const key of TEXT_KEYS) $('d-' + key).value = row[key] || '';
    for (const [key, , verb] of LINKS) { const day = row[key + 'LinkedAt'] || ''; $('d-' + key + 'Linked').checked = !!day; $('d-' + key + 'LinkedAt').textContent = day ? `${shortDate(day)} ${verb}` : ''; }
    [$('d-youtubeTitle').value, $('d-youtubeBody').value] = splitYoutube(row.youtube); titleCount(); threadsCount(); $('d-threadsImages').replaceChildren(...threadsStrip(row));
    $('detailTitle').textContent = label(row);
    $('detailMeta').textContent = `콘텐츠 세부정보 · ${row.createdAt} 등록 · ${row.category}${row.format ? ' · ' + row.format : ''}`;
    renderSide();
    $('detailDialog').showModal(); $('detailDialog').querySelector('.dialog-body').scrollTop = 0;
  }
  function renderSide() {
    const row = current; const image = imageUrl(row.inpockImage); const cover = coverUrl(row.coverUrl);
    // v3.3.3: both images side by side with a download icon inside, no captions.
    $('d-coverImage').hidden = $('d-coverSave').hidden = !cover; $('d-coverNone').hidden = !!cover;
    if (cover) { $('d-coverImage').src = coverSmall(cover); $('d-coverSave').href = coverFile(cover, row); } else $('d-coverImage').removeAttribute('src');
    stopSideVideo(); $('d-coverPlay').hidden = !playable(row.videoUrl); // v3.9.0: ▶ while the video waits to be posted
    threadsShot();
    $('d-inpockImage').hidden = $('d-inpockSave').hidden = !image; $('d-inpockNone').hidden = !!image;
    $('d-inpockImage').src = image; $('d-inpockSave').href = image || '#';
    $('d-inpockSave').download = `inpock-${row.inpockNo || 'image'}.${image.startsWith('data:image/png') ? 'png' : 'jpg'}`;
    $('sideNo').textContent = row.inpockNo ? `No.${row.inpockNo}` : '—'; $('sideTitle').textContent = row.inpockTitle || '';
    $('sidePage').textContent = https(row.sourceUrl) ? row.sourceUrl.replace(/^https:\/\//, '') : '—'; $('sidePage').href = https(row.sourceUrl) ? row.sourceUrl : '#';
    $('sideAffiliate').textContent = row.affiliateUrl || '—';
    $('sidePublish').hidden = !openToPublish(row);
    $('planRow').hidden = outYet(row); planNote(); // v3.14.0: 예정일 matters only until something goes out
    const at = Object.values(metricsOf(row).at || {}).sort().pop(); $('metricsAt').textContent = at ? '· 지표 ' + shortDate(at) + ' 기준' : '';
    $('places').replaceChildren(...placesOf(row).flatMap(([key, name]) => placeRow(row, key, name)));
    // v3.4.0: the Instagram format, while nothing has gone (or is scheduled) to Instagram.
    const seg = element('span', 'seg sm');
    for (const type of ['릴스', '캐러셀']) seg.append(Object.assign(button(type, () => { if (type !== igType(row)) saveIg(type); }, type === igType(row) ? 'on' : ''), { disabled: igLocked(row) }));
    $('igType').replaceChildren(element('small', '', '인스타 형식'), seg);
    $('igType').title = igLocked(row) ? '인스타에 이미 올렸거나 예약해서 바꿀 수 없어요' : '릴스는 영상을 「게시」로, 캐러셀은 카드뉴스를 직접 올려요';
    const allUp = publishOf(row).filter(([key]) => key !== 'threads').every(([key]) => settledPlace(row[key + 'Status'])); // v3.17.1: 스레드 needs no video
    $('detailVideo').textContent = row.videoUrl ? `게시할 영상 있음 · ${row.videoDate} 올림` : allUp ? '영상은 다 올라가서 지웠어요' : '게시할 영상 없음 — 루미에게 「영상 올려줘」';
  }
  // v3.14.0: under the ✎ 예정일 box — another product the same day (one short a day), or what an empty box means.
  function planNote() {
    const day = $('d-planDate').value; const others = day ? takenOn(day, current.id) : [];
    $('planNote').className = `plan-note${others.length ? ' warn' : ''}`;
    $('planNote').textContent = !day ? '비워 두면 「게시」가 다음 빈 날을 골라요' : others.length ? `같은 날 ${others.map(row => row.inpockNo ? `No.${row.inpockNo}` : row.productName).join(' · ')}도 있어요` : `${postTime()}에 올릴 예정 · 저장하면 목록 · 캘린더에 보여요`;
  }
  $('d-planDate').addEventListener('input', planNote);
  // v3.9.0: ▶ on the ✎ cover plays the video waiting to be posted right there — the cover and the inpock image make way for it.
  // Once every place is up the server deletes the video, 「영상 주소」 empties and the ▶ goes; the 「올린 곳」 links stay.
  function stopSideVideo() {
    const media = $('d-coverPlay').closest('.media'); media.classList.remove('playing');
    for (const node of media.querySelectorAll('video, .vclose')) { node.pause?.(); node.remove(); }
  }
  $('d-coverPlay').onclick = () => {
    const src = playable(current?.videoUrl); if (!src) return;
    const media = $('d-coverPlay').closest('.media'); const video = element('video'); const poster = posterOf(coverUrl(current.coverUrl));
    Object.assign(video, { src: videoSmall(src), controls: true, autoplay: true, playsInline: true }); video.setAttribute('playsinline', '');
    if (poster) video.poster = poster;
    media.append(button('✕ 닫기', stopSideVideo, 'btn sm vclose'), video); media.classList.add('playing');
  };
  // Stopped where the window closes (closeDetail · save · delete), not on its close event — the app's preview browser never fired it (2026-11-17).
  function placeRow(row, key, name) {
    const status = row[key + 'Status'] || '미업로드'; const date = row[key + 'Date'] || '';
    const line = element('div', `place-row${focusPlace === key ? ' focus' : ''}`);
    line.append(placeIcon(row, key, name), element('span', '', name));
    const tone = { 업로드완료: 'ok', 예약됨: 'sched', 오류: 'err' }[status] || '';
    const toggle = () => { openRecord = openRecord === key ? '' : key; renderSide(); };
    // v3.5.3: 「예약 …」 is a button — when the result check is late (Buffer's call limit, 2026-11-12), the owner records it by hand.
    // The box opens with the scheduled time filled in; a hand record ends the check for that place (Buffer's post stays).
    if (status === '예약됨') line.append(Object.assign(button(`예약 ${shortDate(date)}`, toggle, `st ${tone} st-btn`), { title: '올라갔으면 눌러서 직접 기록' }));
    else line.append(element('span', `st ${tone}`, status === '업로드완료' ? `● ${shortDate(date) || '올라감'}` : status === '미업로드' ? '아직' : status));
    if (https(row[key + 'Link'])) line.append(Object.assign(link('↗', row[key + 'Link'], 'ibtn'), { title: '게시물 열기' }));
    // v3.5.4: a posted place edits from a ✎ icon beside its ↗. v3.5.5: any open box closes from ✕ (예약·아직·오류 too);
    // 아직·오류 still open from 「기록」, 예약 from its text.
    const icon = (glyph, label) => Object.assign(button(glyph, toggle, 'ibtn'), { title: label, ariaLabel: label });
    if (openRecord === key) line.append(icon('✕', '닫기'));
    else if (status === '업로드완료') line.append(icon('✎', '기록 고치기'));
    else if (status !== '예약됨') line.append(button('기록', toggle));
    const nodes = [line];
    if (status === '업로드완료' && key !== 'threads' && (metricOf(row, key) || row[key + 'PostId'])) { // v3.17.0: 스레드 numbers come later (2단계) // a carousel or a hand-posted place has no Buffer numbers
      const m = metricOf(row, key); const box = element('div', 'place-metrics'); line.classList.add('has-m');
      if (m) {
        for (const [type, word] of METRIC_WORDS) if (m[type] !== undefined && !(type === 'reach' && !m[type])) box.append(element('span', '', word + ' ' + num(m[type]))); // TikTok reach is always 0
        if (m.averageTimeWatched) box.append(element('span', '', '평균 ' + m.averageTimeWatched + '초 시청'));
      } else box.append(element('span', 'dim', '지표 아직 — 하루에 한 번 저녁에 채워져요'));
      nodes.push(box);
    }
    const error = errorFor(row, key); if (error && (status === '오류' || key === 'threads' || (key === 'youtube' && (status === '예약됨' || error.startsWith('썸네일'))))) nodes.push(element('div', 'place-err', error)); // 스레드 also says 「답글 아직」 · 「다시 올려요」, YouTube 「다시 올려요」 · why a thumbnail is missing
    if (openRecord === key) nodes.push(recordBox(row, key));
    return nodes;
  }
  // v2.4.0: the date cell may carry a time — 「2026-11-10」 or 「2026-11-10 19:30」.
  function recordBox(row, key) {
    const box = element('div', 'record'); box.dataset.record = key;
    const [day = '', hour = ''] = (row[key + 'Date'] || '').split(' ');
    const date = Object.assign(document.createElement('input'), { type: 'date', value: day }); date.setAttribute('aria-label', '올린 날');
    const time = Object.assign(document.createElement('input'), { type: 'time', value: hour }); time.setAttribute('aria-label', '올린 시간');
    const url = Object.assign(document.createElement('input'), { type: 'url', value: row[key + 'Link'] || '', placeholder: '게시물 링크 https://', maxLength: 2000 });
    for (const input of [date, time, url]) input.onkeydown = event => { if (event.key === 'Enter') event.preventDefault(); };
    const two = element('div', 'two'); two.append(date, time);
    const left = element('span'); left.style.cssText = 'display:flex;gap:6px';
    left.append(button('보류', () => saveRecord(key, '보류', '', '')));
    if ((row[key + 'Status'] || '미업로드') !== '미업로드') left.append(button('지우기', () => { if (confirm('이 기록의 업로드 여부·날짜·링크를 지울까요?')) saveRecord(key, '미업로드', '', ''); }));
    const actions = element('div', 'acts'); actions.append(left, button('올림으로 기록', () => {
      const post = url.value.trim(); if (post && !https(post)) { alert('게시물 링크는 https 주소로 넣어주세요.'); return; }
      // Both boxes empty → now. A date without a time stays a date.
      const now = new Date(); let when = date.value; let at = time.value;
      if (!when) { when = now.toLocaleDateString('sv-SE'); if (!at) at = now.toTimeString().slice(0, 5); }
      saveRecord(key, '업로드완료', when + (at ? ' ' + at : ''), post);
    }, 'btn sm white'));
    box.append(two, url, actions); return box;
  }
  function saveRecord(key, status, when, post) {
    if (dirty) { alert('고친 글을 먼저 「저장」해 주세요. 그다음 기록을 남길 수 있어요.'); return; }
    void task(async () => {
      await save({ [key + 'Status']: status, [key + 'Date']: when, [key + 'Link']: post }, '업로드 기록을 저장했어요.');
      current = rows.find(row => row.id === current.id) || current; openRecord = ''; renderSide();
    });
  }
  function saveIg(type) {
    if (dirty) { alert('고친 글을 먼저 「저장」해 주세요. 그다음 형식을 바꿀 수 있어요.'); return; }
    void task(async () => {
      await save({ instagramType: type }, `인스타 형식을 ${type}로 바꿨어요.`);
      current = rows.find(row => row.id === current.id) || current; renderSide();
    });
  }
  function closeDetail() { if (!dirty || confirm('고친 내용을 저장하지 않고 닫을까요?')) { dirty = false; stopSideVideo(); $('detailDialog').close(); } }
  $('detailForm').oninput = event => { if (event.target.closest('[data-record]')) return; dirty = true; if (event.target.id === 'd-youtubeTitle') titleCount(); if (/^d-threads/.test(event.target.id)) threadsCount(); };
  $('detailClose').onclick = $('detailCancel').onclick = closeDetail;
  $('detailDialog').addEventListener('cancel', event => { event.preventDefault(); closeDetail(); });
  $('detailForm').onsubmit = event => {
    event.preventDefault();
    const changes = Object.fromEntries(TEXT_KEYS.map(key => [key, $('d-' + key).value.trim()]));
    changes.youtube = joinYoutube($('d-youtubeTitle').value.replace(/\s+/g, ' ').trim(), $('d-youtubeBody').value.trim()); // the title is one line
    for (const [key] of LINKS) changes[key + 'LinkedAt'] = $('d-' + key + 'Linked').checked ? current[key + 'LinkedAt'] || today() : ''; // a tick keeps its first day
    void task(async () => { await save(changes, '저장했어요.'); dirty = false; stopSideVideo(); $('detailDialog').close(); });
  };
  $('detailDelete').onclick = () => {
    if (!confirm(`「${current.productName}」을(를) 지울까요?\n운영대장에서 이 줄이 삭제됩니다. 실수로 지웠다면 시트의 버전 기록에서 되살릴 수 있어요.`)) return;
    void task(async () => { await HikaryApi.request('delete', { id: current.id, revision: current.revision }); dirty = false; stopSideVideo(); $('detailDialog').close(); await load(); notice('지웠어요.'); });
  };
  $('sidePublish').onclick = () => { if (dirty) { alert('고친 글을 먼저 「저장」해 주세요. 게시는 운영대장 글 그대로 올라가요.'); return; } openPublish(current); };
  for (const node of document.querySelectorAll('[data-copy]')) node.onclick = async () => {
    const text = node.dataset.label ||= node.textContent;
    try { await navigator.clipboard.writeText($(node.dataset.copy).value); node.textContent = node.classList.contains('ibtn') ? '✓' : '복사됨 ✓'; setTimeout(() => { node.textContent = text; }, 1500); }
    catch { alert('복사하지 못했어요. 글을 직접 선택해 복사해주세요.'); }
  };

  // ── v2.8.0 「게시」: pick a time and the places, type the publish code (never kept), and the server schedules each place in Buffer
  // (YouTube: the server uploads it within 10 minutes as private + the chosen time, v3.18.0).
  const PLACE_NOTES = { youtube: '10분 안에 유튜브에 예약으로 올라가요 · 제목·설명은 운영대장 글 그대로', instagram: '피드에도 공유 · 커버는 맨 앞 썸네일', tiktok: '커버는 맨 앞 썸네일', threads: '카드뉴스 + 첫 답글(링크) · 고른 시각부터 10분 안에 올라가요' };
  const monthDay = date => `${date.getMonth() + 1}월 ${date.getDate()}일`;
  function countPlaces() {
    const count = $('publishPlaces').querySelectorAll('input:checked').length;
    $('publishSubmit').textContent = count ? `${count}곳 예약하기` : '예약하기';
    // v3.17.0: only the video places need the video — 스레드 alone goes without it.
    const video = [...$('publishPlaces').querySelectorAll('input:checked')].some(box => box.value !== 'threads');
    $('publishSubmit').disabled = !count || (video && !current.videoUrl);
  }
  let publishIg = '릴스';
  // The Instagram line follows the chosen format: 릴스 is scheduled with the others, 캐러셀 stays manual (and on the to-do list).
  function igLine(row, place, box) {
    const note = place.querySelector('small'); const status = row.instagramStatus || '미업로드';
    const reel = publishIg === '릴스'; const locked = ['업로드완료', '예약됨'].includes(status);
    box.disabled = !reel || locked; box.checked = reel && ['미업로드', '오류'].includes(status);
    place.classList.toggle('off', box.disabled);
    note.textContent = !reel ? '캐러셀은 직접 올려요 · 할 일에 남아요' : { 업로드완료: `올라감 ${row.instagramDate}`, 예약됨: `예약됨 ${row.instagramDate}`, 오류: '지난번 오류 — 다시 걸기', 보류: '보류해 둔 곳' }[status] || PLACE_NOTES.instagram;
    for (const node of place.querySelectorAll('.seg button')) node.classList.toggle('on', node.textContent === publishIg);
    countPlaces();
  }
  function openPublish(row, preset) {
    current = row; $('publishTarget').textContent = label(row);
    $('publishNo').textContent = row.inpockNo ? `No.${row.inpockNo}` : '이 상품 번호';
    const video = $('publishVideo');
    if (row.videoUrl) {
      const until = new Date(new Date(row.videoDate.replace(' ', 'T')).getTime() + 30 * 864e5);
      video.className = 'video-box ok'; video.textContent = `영상 준비됨 · ${row.videoDate} 올림 · ${isNaN(until) ? '30일' : monthDay(until)}까지 보관 (그 전에 게시돼야 해요)`;
    } else if (publishOf(row).filter(([key]) => key !== 'threads').every(([key]) => settledPlace(row[key + 'Status']))) { video.className = 'video-box ok'; video.textContent = '영상 자리는 다 올라갔어요'; } // v3.17.0: 스레드 needs no video
    else { video.className = 'video-box none'; video.textContent = `게시할 영상이 아직 없어요. 루미에게 「No.${row.inpockNo || '○○○'} 영상 올려줘」라고 해 주세요.`; }
    // v3.4.6 default — one post a day at POST_TIME: the day after the latest day anything is scheduled or posted (or after this
    // product's registration, if that is later), moved on to a day whose POST_TIME is still ahead. A product that already has a
    // place scheduled ahead keeps that time, so a retried place goes out with the rest. From the calendar: that day at POST_TIME.
    const ahead = when => when > Date.now() + 2 * 60000;
    const own = PUBLISH.map(([key]) => row[key + 'Status'] === '예약됨' ? new Date((row[key + 'Date'] || '').replace(' ', 'T')) : null).filter(when => when && ahead(when)).sort((a, b) => a - b)[0];
    // v3.14.0: other products' 예정일 count as taken days too, and this product's own 예정일 comes first while it is still ahead.
    const used = rows.flatMap(other => PLATFORMS.filter(([key]) => ['예약됨', '업로드완료'].includes(other[key + 'Status'])).map(([key]) => (other[key + 'Date'] || '').slice(0, 10)));
    const plans = rows.filter(other => other.id !== row.id).map(planOf).filter(Boolean);
    const last = [...used, ...plans, (row.createdAt || '').slice(0, 10)].filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)).sort().at(-1);
    const plan = planOf(row); const planAt = plan && new Date(`${plan}T${postTime()}`);
    let at = own || (planAt && ahead(planAt) ? planAt : null);
    if (!at) { at = last ? new Date(`${last}T${postTime()}`) : new Date(); at.setDate(at.getDate() + 1); at.setHours(...postTime().split(':').map(Number), 0, 0); while (!ahead(at)) at.setDate(at.getDate() + 1); }
    const chosen = preset && new Date(`${preset.date}T${preset.time}`);
    const usePreset = chosen && chosen > Date.now() + 2 * 60000;
    $('publishPlan').hidden = !plan || usePreset || !!own;
    $('publishPlan').textContent = !plan ? '' : at === planAt ? `예정일(${monthDay(planAt)})로 골라 뒀어요` : `예정일(${monthDay(planAt)})이 지나서 다음 빈 날로 골랐어요`;
    $('publishDate').value = usePreset ? preset.date : at.toLocaleDateString('sv-SE'); $('publishTime').value = usePreset ? preset.time : at.toTimeString().slice(0, 5); $('publishCode').value = '';
    publishIg = igType(row);
    $('publishPlaces').replaceChildren(...PUBLISH.filter(([key]) => key !== 'threads' || hasThreads(row)).map(([key, name]) => {
      const status = row[key + 'Status'] || '미업로드'; const when = row[key + 'Date'] || '';
      const place = element('label', 'place'); const box = document.createElement('input'); box.type = 'checkbox'; box.value = key;
      box.checked = ['미업로드', '오류'].includes(status); box.disabled = ['업로드완료', '예약됨'].includes(status); box.onchange = countPlaces;
      const note = { 업로드완료: `올라감 ${when}`, 예약됨: `예약됨 ${when}`, 오류: '지난번 오류 — 다시 걸기', 보류: '보류해 둔 곳' }[status] || (key === 'threads' ? `${threadsImages(row).length}장 ` : '') + PLACE_NOTES[key];
      place.classList.toggle('off', box.disabled); place.append(box, element('span', '', key === 'instagram' ? '인스타' : name));
      if (key === 'instagram') {
        const seg = element('span', 'seg sm');
        for (const type of ['릴스', '캐러셀']) seg.append(Object.assign(button(type, () => { publishIg = type; igLine(row, place, box); }), { disabled: igLocked(row) }));
        place.append(seg, element('small', '', note)); igLine(row, place, box); return place;
      }
      place.append(element('small', '', note)); return place;
    }));
    countPlaces(); $('publishDialog').showModal(); $('publishDialog').querySelector('.dialog-body').scrollTop = 0;
  }
  $('publishClose').onclick = $('publishCancel').onclick = () => $('publishDialog').close();
  $('publishForm').onsubmit = event => {
    event.preventDefault();
    const due = new Date(`${$('publishDate').value}T${$('publishTime').value}`);
    if (isNaN(due) || due < Date.now() + 2 * 60000) { alert('예약 시간은 지금부터 2분 뒤 이후로 골라주세요.'); return; }
    const platforms = [...$('publishPlaces').querySelectorAll('input:checked')].map(box => box.value);
    const code = $('publishCode').value;
    void task(async () => {
      const result = await HikaryApi.request('publish', { id: current.id, revision: current.revision, dueAt: due.toISOString(), platforms, code, instagramType: publishIg });
      $('publishCode').value = ''; $('publishDialog').close(); await load();
      if ($('detailDialog').open) { current = rows.find(row => row.id === current.id) || current; renderSide(); }
      const name = key => PUBLISH.find(([place]) => place === key)[1];
      const ok = platforms.filter(key => result.results[key]?.ok).map(name); const failed = platforms.filter(key => !result.results[key]?.ok);
      const text = [ok.length ? `${ok.join('·')} 예약했어요 (${$('publishDate').value} ${$('publishTime').value}).${result.results.threads?.ok ? ' 스레드는 그 시각부터 10분 안에 올라가요.' : ''}` : '', ...platforms.filter(key => result.results[key]?.note).map(key => `${name(key)}: ${result.results[key].note}`), ...failed.map(key => `${name(key)}: ${result.results[key]?.error || '예약하지 못했어요.'}`)].filter(Boolean).join('\n');
      if ($('detailDialog').open) alert(text); else notice(text, failed.length > 0);
    }).then(() => { // task() re-enables every control; places already up or scheduled stay locked
      if (!$('publishDialog').open) return;
      for (const box of $('publishPlaces').querySelectorAll('input')) box.disabled = box.closest('.place').classList.contains('off');
      for (const node of $('publishPlaces').querySelectorAll('.seg button')) node.disabled = igLocked(current);
      countPlaces();
    });
  };

  // ── 소재 찾기 (v2.1.0 finder). Lists load only on a click: every real Coupang call spends from one hourly budget.
  let coupang = { configured: false, usage: null, categories: [] };
  const hhmm = iso => new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  function showQuota() {
    const usage = coupang.usage;
    if (!coupang.configured || !usage) {
      $('quotaLeft').textContent = '키 없음'; $('quotaBar').style.width = '0%';
      $('quotaHint').textContent = 'Apps Script 스크립트 속성에 COUPANG_ACCESS_KEY·COUPANG_SECRET_KEY를 넣으면 쓸 수 있어요.'; return;
    }
    $('quotaLeft').textContent = `${usage.remaining} / ${usage.limit}`;
    $('quotaBar').style.width = `${usage.remaining / usage.limit * 100}%`; $('quotaBar').classList.toggle('low', usage.remaining <= 5);
    $('quotaHint').textContent = `쿠팡은 한 시간에 30번 넘게 부르면 키가 멈춰서 ${usage.limit}번까지만 불러요. 불러온 목록은 6시간 저장해 두고 다시 써요.`
      + (usage.nextAt ? ` 다음 1회는 ${hhmm(usage.nextAt)}에 돌아와요.` : '');
  }
  // v3.6.0: Buffer's calls left in each window (15분 · 24시간 · 30일) as of the server's last call, orange under 20%.
  function renderBufferQuota() {
    if (!bufferQuota?.windows?.length) return;
    const words = { '15m': '15분', '24h': '24시간', '30d': '30일' };
    const left = t => { const s = t - (Date.now() - new Date(bufferQuota.at.replace(' ', 'T') + ':00+09:00')) / 1000; return s <= 0 ? '지금은 다시 채워졌어요' : (s >= 86400 ? Math.round(s / 86400) + '일' : s >= 3600 ? Math.round(s / 3600) + '시간' : Math.max(1, Math.round(s / 60)) + '분') + ' 뒤 다시 채워짐'; };
    $('bufferQuotaAt').textContent = shortDate(bufferQuota.at) + ' 기준';
    $('bufferQuota').replaceChildren(...bufferQuota.windows.map(w => {
      const line = element('div', 'qrow' + (w.r / w.q < 0.2 ? ' low' : '')); const bar = element('span', 'qbar'); const fill = element('i'); fill.style.width = Math.round(w.r / w.q * 100) + '%'; bar.append(fill);
      const right = element('span', 'qn'); right.append(element('b', '', num(w.r) + ' / ' + num(w.q)), element('small', '', left(w.t)));
      line.append(element('span', 'ql', words[w.name] || w.name), bar, right); return line;
    }));
  }
  // v3.11.0 (server 2.23.0): the Cloudinary account's usage under 「Buffer 남은 횟수」 — credits of the rolling 30 days as a bar (orange from
  // 80%, also in 할 일), then storage · bandwidth · transformations. The server reads it at most every 6 hours; 「… 기준」 is Cloudinary's own
  // last refresh, and the time the server read it shows on hover.
  const CLOUD_HIGH = 80;
  const cloudHigh = () => !!cloudUsage?.credits && cloudUsage.credits.percent >= CLOUD_HIGH;
  const credit = n => String(Math.round(n * 100) / 100);
  const bytesText = n => n >= 1e9 ? `${(n / 1e9).toFixed(2)}GB` : n >= 1e6 ? `${Math.round(n / 1e6)}MB` : `${Math.round(n / 1e3)}KB`;
  function renderCloudUsage() {
    const usage = cloudUsage; if (!usage) return;
    if (usage.error || !usage.credits) {
      $('cloudUsageAt').textContent = ''; $('cloudUsageAt').title = usage.at ? `서버가 ${usage.at}에 읽으려다 못 했어요 · 1시간 뒤 다시 읽어요` : '';
      $('cloudUsage').replaceChildren(emptyBox('불러오지 못했어요', 'Cloudinary 콘솔에서 직접 볼 수 있어요. 서버가 1시간 뒤에 다시 읽어요.')); return;
    }
    $('cloudUsageAt').textContent = usage.updated ? `${shortDate(usage.updated)} 기준` : '';
    $('cloudUsageAt').title = `Cloudinary ${usage.plan} 요금제 · 최근 30일 크레딧 ${Math.round(usage.credits.percent)}% · 서버가 받아 온 시각 ${usage.at} (6시간마다)`;
    const line = element('div', `qrow${cloudHigh() ? ' low' : ''}`); const bar = element('span', 'qbar'); const fill = element('i'); fill.style.width = `${Math.min(100, usage.credits.percent)}%`; bar.append(fill);
    // v3.11.1 (사람: "1.61 / 25 크레딧 이라고만 하자."): one line, used / limit; the percent stays in the hover text and in 할 일.
    const right = element('span', 'qn'); right.append(element('b', '', `${credit(usage.credits.used)} / ${credit(usage.credits.limit)} 크레딧`));
    line.append(element('span', 'ql', '30일'), bar, right);
    const parts = element('div', 'cparts');
    for (const [name, value, used] of [['저장', bytesText(usage.storage.bytes), usage.storage.credits], ['전송', bytesText(usage.bandwidth.bytes), usage.bandwidth.credits], ['변환', `${num(usage.transformations.count)}회`, usage.transformations.credits]]) {
      const part = element('span'); part.append(element('small', '', name), element('b', '', value), element('em', '', `${credit(used)} 크레딧`)); parts.append(part);
    }
    $('cloudUsage').replaceChildren(line, parts);
  }
  let serverVersion = ''; // v3.19.0
  function useStatus(status) {
    serverVersion = status.version || '';
    if (status.settings && !status.settings.error) applySettings(status.settings); // v3.10.0 (server 2.22.0) 「설정」
    if ('cloudinary' in status) { const high = cloudHigh(); cloudUsage = status.cloudinary; renderCloudUsage(); if (cloudHigh() !== high) renderDashboard(); } // v3.11.0
    if ('threads' in status && JSON.stringify(status.threads) !== JSON.stringify(threadsInfo)) { threadsInfo = status.threads; renderDashboard(); } // v3.17.0 할 일
    // v3.5.2 (server 2.14.0): since when the server rests after Buffer's 「too many」 — shown in 할 일.
    const limitedAt = status.publishing?.limitedAt || '';
    if (limitedAt !== bufferLimitedAt) { bufferLimitedAt = limitedAt; renderDashboard(); }
    // v3.11.3 (server 2.24.0): the last failed 「지표」 read, until a read works — shown in 할 일.
    const failed = status.publishing?.metricsError || null;
    if (JSON.stringify(failed) !== JSON.stringify(metricsError)) { metricsError = failed; renderDashboard(); }
    bufferQuota = status.publishing?.quota || bufferQuota; renderBufferQuota();
    coupang = status.coupang || coupang; showQuota();
    if ($('finderSource').options.length || !coupang.categories.length) return;
    $('finderSource').append(new Option('오늘의 특가 (골드박스)', 'goldbox'));
    const group = document.createElement('optgroup'); group.label = '카테고리 베스트';
    for (const [id, name] of coupang.categories) group.append(new Option(name, 'best:' + id));
    $('finderSource').append(group); $('finderSource').value = 'best:1025';
  }
  function productCard(product, from) {
    const card = element('article', 'pick-card'); const image = element('div', 'pick-image'); const body = element('div', 'pick-body'); const actions = element('div', 'pick-actions');
    if (/^(https:|data:image\/)/.test(product.productImage)) { const img = document.createElement('img'); img.src = product.productImage; img.alt = ''; img.loading = 'lazy'; image.append(img); }
    const price = element('p', 'price', product.productPrice ? `${product.productPrice.toLocaleString('ko-KR')}원` : '');
    if (product.isRocket) price.append(element('span', 'rocket', '로켓'));
    // Open the plain product page, not the partners link: our own click on it would count as self-referral traffic.
    const page = `https://www.coupang.com/vp/products/${product.productId}`;
    const copy = button('Claude용 글 복사', async () => {
      try { await navigator.clipboard.writeText(`이 상품으로 만들어줘\n상품명: ${product.productName}\n상품 페이지: ${page}\n파트너스 링크: ${product.productUrl}\n(HIKARY 소재 찾기 · ${from})`); copy.textContent = '복사됨 ✓'; setTimeout(() => { copy.textContent = 'Claude용 글 복사'; }, 1500); }
      catch { alert('복사하지 못했어요. 상품 페이지 주소를 직접 복사해주세요.'); }
    });
    const asked = button('루미한테 요청하기', async () => { if (await ask({ productName: product.productName, sourceUrl: page, affiliateUrl: product.productUrl, from: `소재 찾기 · ${from}` })) { asked.textContent = '요청함 ✓'; asked.disabled = true; } }, 'btn sm primary');
    if (requests.some(item => item.sourceUrl === page && item.status !== '완료')) { asked.textContent = '요청함 ✓'; asked.disabled = true; }
    actions.append(link('상품 페이지 ↗', page, 'btn sm'), copy, asked);
    body.append(element('h3', '', product.productName), price, actions); card.append(image, body); return card;
  }
  async function findProducts(payload) {
    if (!coupang.configured) throw new Error('쿠팡 파트너스 API 키가 아직 없어요. 스크립트 속성에 넣은 뒤 새로고침해주세요.');
    let result;
    try { result = await HikaryApi.request('products', payload); }
    catch (error) { void HikaryApi.request('status').then(useStatus).catch(() => {}); throw error; } // a refused call may still have counted
    coupang.usage = result.usage; showQuota();
    $('finderMeta').textContent = `${result.label} · ${result.products.length}개 · ${hhmm(result.fetchedAt)}에 받아 온 목록${result.fromCache ? ' (저장된 목록이라 횟수를 쓰지 않았어요)' : ''} · 가격은 바뀔 수 있어요`;
    $('finderResults').replaceChildren(...result.products.map(product => productCard(product, result.label)));
    if (!result.products.length) $('finderResults').append(emptyBox('상품이 없어요.', '다른 카테고리나 검색어로 찾아보세요.'));
    notice('');
  }
  // v2.7.0: a pasted Coupang address → the owner's Partners link (server `link`: 1 API call, the same address is kept 6 hours).
  let made = null;
  const showClear = () => { $('linkClear').hidden = !$('linkUrl').value; };
  function clearLink() { $('linkUrl').value = ''; $('linkName').value = ''; $('linkResult').hidden = true; made = null; showClear(); }
  $('linkUrl').addEventListener('input', showClear);
  $('linkClear').onclick = () => { clearLink(); notice(''); $('linkUrl').focus(); };
  $('linkForm').onsubmit = event => { event.preventDefault(); void task(async () => {
    let result;
    try { result = await HikaryApi.request('link', { url: $('linkUrl').value.trim() }); }
    catch (error) { void HikaryApi.request('status').then(useStatus).catch(() => {}); throw error; }
    coupang.usage = result.usage; showQuota(); made = result;
    $('linkOut').value = result.shortenUrl; $('linkPage').href = result.url; $('linkName').value = '';
    $('linkHint').textContent = result.fromCache ? '저장된 링크라 API 횟수를 쓰지 않았어요.' : 'API를 1번 썼어요. 같은 주소는 6시간 동안 다시 쓰지 않아요.';
    $('linkResult').hidden = false; $('linkAsk').textContent = '루미한테 요청하기'; notice('');
    fillName(result);
  }); };
  // v3.4.2: the name from the page itself (server `analyze`: no Partners API call, a few seconds). The link shows at once and this
  // fills in behind it; a blocked page (www.coupang.com) just leaves the field for typing. Never over what the owner typed.
  function fillName(result) {
    const field = $('linkName'); const placeholder = field.placeholder; field.placeholder = '상품 이름 읽는 중…';
    HikaryApi.request('analyze', { url: result.url }).then(data => {
      if (made !== result || !data.name) return;
      if (!field.value.trim()) field.value = data.name;
      if ($('askDialog').open && asking && !asking.item && asking.payload.sourceUrl === result.url && !$('askName').value.trim()) $('askName').value = data.name;
    }).catch(() => {}).finally(() => { field.placeholder = placeholder; });
  }
  $('linkClaude').onclick = async () => {
    const name = $('linkName').value.trim();
    try { await navigator.clipboard.writeText(`이 상품으로 만들어줘\n${name ? `상품명: ${name}\n` : ''}상품 페이지: ${made.url}\n파트너스 링크: ${made.shortenUrl}\n(HIKARY 소재 찾기 · 주소로 만들기)`); $('linkClaude').textContent = '복사됨 ✓'; setTimeout(() => { $('linkClaude').textContent = 'Claude용 글 복사'; }, 1500); }
    catch { notice('복사하지 못했어요. 파트너스 링크 칸에서 직접 복사해주세요.', true); }
  };
  // Sent → the card goes back to empty, ready for the next address (the toast says where the request went).
  $('linkAsk').onclick = async () => { if (await ask({ productName: $('linkName').value.trim(), sourceUrl: made.url, affiliateUrl: made.shortenUrl, from: '주소로 만들기' })) clearLink(); };
  // v2.7.0: 「루미한테 요청하기」 leaves the product in the sheet tab 「요청」 (server 2.5.0). The page cannot wake a Claude chat,
  // so the owner tells Claude 「요청 확인해줘」 and it reads them with tools/register.mjs requests. They show on top of 「콘텐츠」.
  // v3.4.0: a window first — the template (cards from templates.js), the Instagram format and a word to Lumi. Resolves true once sent.
  let asking = null;
  const tplPerPage = () => !matchMedia('(max-width:640px)').matches ? 6 : innerWidth < 380 ? 2 : 3; // a computer shows all six on one page
  const tplThumb = url => /^https:\/\/res\.cloudinary\.com\//.test(url) ? url.replace('/image/upload/', '/image/upload/w_240,q_auto,f_auto/') : url;
  // v3.10.0: the cards follow 「설정 → 템플릿」 — the owner's order, hidden ones left out, the saved default picked first; the number stays
  // the template's line in templates.js. Made again each time the window opens, so a new setting shows at once. keep: a request already
  // sent whose template was hidden later still shows that one card, so the window does not pretend it asked for another.
  let tplCards = [];
  function buildTemplateCards(keep = '') {
    tplCards = window.HIKARY_TEMPLATE_ORDER(settings.values.templates).filter(tpl => tpl.shown || tpl.id === keep).map(tpl => {
      const card = element('label', 'tpl'); const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'askTemplate', value: tpl.id, defaultChecked: tpl.isDefault });
      const img = element('img'); img.src = tplThumb(tpl.preview); img.alt = ''; // not lazy: a closed dialog never starts a lazy image
      const name = element('b'); name.append(element('i', '', String(tpl.no)), document.createTextNode(tpl.name));
      card.append(radio, img, name, element('span', '', tpl.note)); if (tpl.isDefault) card.append(element('em', 'def', '기본'));
      return card;
    });
    paged('askTemplates', tplCards, { size: tplPerPage, keep: true, even: true });
  }
  buildTemplateCards();
  // item: a request already sent — the window shows its choices, saved with requestUpdate while it waits (server 2.11.0).
  function ask(payload, item = null, play = false) {
    return new Promise(resolve => {
      asking = { payload, item, resolve };
      buildTemplateCards(item?.template); // v3.10.0: Instagram's first pick is set on the radios by applySettings, so reset() lands on it
      const form = $('askForm'); form.reset(); const locked = !!item && item.status !== '대기';
      $('askName').value = (item || payload).productName || '';
      if (item) {
        const card = [...form.querySelectorAll('input[name=askTemplate]')].find(radio => radio.value === item.template); if (card) card.checked = true;
        for (const radio of form.querySelectorAll('input[name=askIg]')) radio.checked = radio.value === (item.instagramType || '릴스');
        $('askNote').value = item.note || '';
      }
      for (const control of form.querySelectorAll('input, textarea')) control.disabled = locked;
      $('askMode').textContent = !item ? '루미한테 요청하기' : locked ? '루미가 만드는 중이라 고칠 수 없어요' : '보낸 요청 고치기';
      $('askSubmit').textContent = item ? '고친 대로 저장' : '요청하기'; $('askSubmit').hidden = locked; $('askCancel').textContent = locked ? '닫기' : '취소';
      $('askTitle').textContent = (item || payload).productName || payload.sourceUrl.replace(/^https:\/\//, '').split('?')[0];
      // v3.9.0: the draft plays at the top; nothing is fetched until it plays (preload none). Confirming stays in the chat.
      const draftVideo = $('askDraftVideo'); const draft = item ? playable(item.draftUrl) : '';
      $('askDraft').hidden = !draft;
      if (draft) {
        $('askMode').textContent = '루미 초안이 왔어요 · 컨펌은 채팅으로';
        const poster = posterOf(coverUrl(item.draftCover)); if (poster) draftVideo.poster = poster; else draftVideo.removeAttribute('poster');
        if (draftVideo.getAttribute('src') !== draft) draftVideo.src = draft;
        $('askDraftAt').textContent = `${shortDate(item.draftAt)} 녹화 · 휴대폰 크기`;
      } else if (draftVideo.hasAttribute('src')) { draftVideo.removeAttribute('src'); draftVideo.load(); }
      $('askDialog').showModal();
      if (play && draft) draftVideo.play().catch(() => {});
      const picked = tplCards.findIndex(card => card.querySelector('input').checked); $('askTemplates').style.minHeight = ''; showPage('askTemplates', pageWith('askTemplates', Math.max(0, picked)));
    });
  }
  function closeAsk(sent) { $('askDraftVideo').pause(); if ($('askDialog').open) $('askDialog').close(); asking?.resolve(sent); asking = null; }
  $('askClose').onclick = $('askCancel').onclick = () => closeAsk(false);
  $('askDialog').addEventListener('cancel', event => { event.preventDefault(); closeAsk(false); });
  $('askForm').onsubmit = event => {
    event.preventDefault(); const fields = $('askForm').elements;
    const choice = { productName: $('askName').value.trim(), template: fields.askTemplate?.value || '', instagramType: fields.askIg.value, note: $('askNote').value.trim() };
    void task(async () => {
      if (asking.item) {
        await HikaryApi.request('requestUpdate', { id: asking.item.id, edit: true, ...choice });
        await loadRequests(); closeAsk(true); toast('요청을 고쳤어요.'); return;
      }
      const result = await HikaryApi.request('request', { id: crypto.randomUUID(), ...asking.payload, ...choice });
      await loadRequests(); closeAsk(true);
      toast(result.duplicate ? '이미 보낸 요청이에요 · 「콘텐츠」 맨 위에 있어요' : '루미한테 보냈어요 · 「콘텐츠」 맨 위에 쌓였어요');
    });
  };
  $('finderLoad').onclick = () => { const [source, categoryId] = $('finderSource').value.split(':'); void task(() => findProducts({ source, categoryId: Number(categoryId) || undefined })); };
  $('finderSearch').onsubmit = event => { event.preventDefault(); void task(() => findProducts({ source: 'search', keyword: $('finderKeyword').value.trim() })); };

  // ── 스터디 (v3.7.0 · server 2.16.0 Study.js): links to learn from. They come from Slack #스터디 (the server reads it every 10 minutes)
  // or are pasted here, numbered S1, S2, … so a talk can name one. 「검토 요청」 marks them for Lumi (기획팀), who writes 분석 · 개선 방향
  // and later the 결정 from the talk in the Claude app with the register tool — the web only shows those. Slack gets one answer under the
  // owner's message when the analysis is in. Only the link and our own words are kept — never the video or picture itself (CLAUDE.md §3).
  // v3.8.0 (server 2.17.0) 말머리: 콘텐츠 · 도구 · 운영 · 기타 or none (Lumi decides) — a chip before the title, a second filter, a
  // choice when asking, and 「다시 요청」 in the window (back to 검토요청; the old analysis shows until the new one replaces it).
  const STUDY_MARK = { 인스타: 'instagram', 유튜브: 'youtube', 틱톡: 'tiktok' };
  // v3.8.3 (server 2.18.0) 결정: after an analysis a row is 반영 · 일부반영 · 보류 · 제외, set by its 결정 lines 「① 반영 — …」 on the server.
  const STUDY_CHIP = { 저장: ['', '저장'], 검토요청: ['req doing', '루미 대기 중'], 검토완료: ['sched', '분석 도착'], 반영: ['dec-yes', '반영'], 일부반영: ['dec-part', '일부 반영'], 보류: ['dec-hold', '보류'], 제외: ['dec-no', '제외'] };
  const DECIDED = ['반영', '일부반영', '보류', '제외'];
  const VERDICT = { 반영: ['yes', '✓ 반영', '✓'], 보류: ['hold', '보류', '⏸︎'], 제외: ['no', '✕ 제외', '✕'] };
  // One 결정 line: 「① 반영 — 생생 끝 부탁 (v3.8.2)」 → { verdict: '반영', mark: '①', text: '생생 끝 부탁 (v3.8.2)' }; anything else → { text }.
  const decisionLines = item => String(item.decision || '').split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const match = /^((?:[①-⑳]|\d{1,2}[.)])\s*)(반영|보류|제외)(?![가-힣])\s*[—–:\-]?\s*(.*)$/.exec(line);
    return match ? { mark: match[1].trim(), verdict: match[2], text: match[3] } : { text: line };
  });
  // The list's one-line summary: 「✓ 생생 끝 부탁 「아무 댓글」 · ✕ 구글 플로우」 — each item cut before 「:」 or 「(」.
  const decisionSummary = item => { const lines = decisionLines(item); const marked = lines.filter(line => line.verdict);
    return marked.length ? marked.map(line => `${VERDICT[line.verdict][2]} ${line.text.split(/\s*[:(]/)[0]}`).join(' · ') : lines[0]?.text || ''; };
  const STUDY_TOPIC_CLS = { 콘텐츠: 't-content', 도구: 't-tool', 운영: 't-ops', 기타: 't-etc' };
  let studyFilter = '전체', studyTopic = '전체', studyPage = 0, studyVisible = [], studyCall = 0, studyNow = null; const studyPicked = new Set();
  async function loadStudies() { const call = ++studyCall; const data = await HikaryApi.request('studies'); if (call !== studyCall) return; studies = data.studies; studySlack = data; render(); }
  const studyShort = url => url.replace(/^https?:\/\/(www\.|m\.)?/i, '').replace(/#.*$/, '').replace(/\?(?!v=).*$|&.*$/, '').replace(/\/$/, ''); // keeps YouTube's ?v=
  const studySummary = item => (item.result || '').split('\n').map(line => line.replace(/^[#>*\-·\s]+/, '').trim()).find(Boolean) || ''; // = the server's studySummary_
  function studyMark(item) {
    const key = STUDY_MARK[item.platform]; const node = element('span', `pf ${key || 'lk'}`);
    node.innerHTML = key ? svgMark(key) : `<svg viewBox="0 0 24 24" aria-hidden="true">${LINK_GLYPH.inpock}</svg>`; node.title = item.platform || '기타'; return node;
  }
  function renderStudies() {
    for (const node of $('studyFilters').children) node.querySelector('b').textContent = node.dataset.filter === '전체' ? studies.length : studies.filter(item => item.status === node.dataset.filter).length;
    for (const id of [...studyPicked]) if (!studies.some(item => item.id === id && item.status === '저장')) studyPicked.delete(id);
    for (const node of $('studyTopics').querySelectorAll('button')) node.querySelector('b').textContent = node.dataset.topic === '전체' ? studies.length : studies.filter(item => (item.topic || '') === node.dataset.topic).length;
    const shown = studies.filter(item => (studyFilter === '전체' || item.status === studyFilter) && (studyTopic === '전체' || (item.topic || '') === studyTopic));
    const [page, at] = pageOf(shown, studyPage, $('studiesFoot'), next => { studyPage = next; renderStudies(); toListTop($('studies').parentElement); }); studyPage = at; studyVisible = page;
    $('studies').replaceChildren(...page.map(studyRow));
    if (!shown.length) $('studies').append(emptyBox(studies.length ? '이 상태·말머리의 링크가 없어요.' : '아직 저장한 링크가 없어요.', studies.length ? '' : '위 칸에 붙여넣거나, 휴대폰에서 슬랙 #스터디로 공유해 보세요.'));
    $('studyAsk').hidden = $('studyAskTopic').hidden = !studyPicked.size; $('studyAsk').textContent = `고른 ${studyPicked.size}개 검토 요청`;
    const open = page.filter(item => item.status === '저장'); /* v3.8.1: 「모두 고르기」 = this page, as in Studio */ $('studyAll').checked = open.length > 0 && open.every(item => studyPicked.has(item.id)); $('studyAll').disabled = !open.length;
    const arrived = studies.filter(item => item.status === '검토완료').length; $('studyCount').hidden = !arrived; $('studyCount').textContent = arrived;
    const sync = $('studySyncedAt'); sync.classList.toggle('err', !!studySlack.syncError); sync.title = studySlack.syncError || '슬랙 #스터디를 마지막으로 읽은 시각 · 10분마다 읽어요';
    sync.textContent = studySlack.syncError ? `슬랙 읽기 오류 — ${studySlack.syncError.slice(17)}` : !studySlack.slack ? '슬랙 연결 전 · 웹에 붙여넣기만'
      : studySlack.syncedAt ? `${shortDate(studySlack.syncedAt)} 기준` : '슬랙 연결됨 · 10분 안에 처음 읽어요';
  }
  function studyRow(item) {
    const tr = element('div', `tr st row${item.status === '검토완료' ? ' fresh' : ''}${item.status === '제외' ? ' dim' : ''}`); tr.onclick = event => { if (!event.target.closest('button,a,input,label')) openStudy(item); };
    const chk = element('label', 'chk');
    if (item.status === '저장') { const box = element('input'); box.type = 'checkbox'; box.checked = studyPicked.has(item.id); box.setAttribute('aria-label', '검토 요청할 링크로 고르기'); box.onchange = () => { if (box.checked) studyPicked.add(item.id); else studyPicked.delete(item.id); renderStudies(); }; chk.append(box); }
    const main = element('div', 'item'); const text = element('div'); const summary = studySummary(item);
    const name = element('b', '', summary || item.memo || `${item.platform || '기타'} 링크 · 메모 없음`); name.prepend(element('span', 'sno', 'S' + item.no)); if (item.topic) name.querySelector('.sno').after(element('span', `topic ${STUDY_TOPIC_CLS[item.topic] || ''}`, item.topic));
    text.append(name, element('small', '', [studyShort(item.url), summary && item.memo].filter(Boolean).join(' · ')));
    const decided = decisionSummary(item); if (decided) text.append(element('small', 'dec', decided));
    main.append(studyMark(item), text);
    const from = element('div', 'when', item.from || '—'); from.append(element('small', '', `${shortDate(item.savedAt)} 저장`));
    const [cls, word] = STUDY_CHIP[item.status] || ['', item.status]; const state = element('div', 'st-state'); state.append(element('span', `chip ${cls}`, word));
    if (item.status === '검토요청' && item.askedAt) state.append(element('small', '', `${shortDate(item.askedAt)} ${item.result ? '다시 ' : ''}요청`));
    if (['검토완료', ...DECIDED].includes(item.status) && item.reviewedAt) state.append(element('small', '', `${shortDate(item.reviewedAt)} 분석`));
    const actions = element('div', 'acts');
    if (item.status === '저장') actions.append(button('검토 요청', () => askStudy([item.id])));
    else if (item.status === '검토완료') actions.append(button('분석 보기', () => openStudy(item), 'btn sm primary'));
    actions.append(Object.assign(link('↗', item.url, 'ibtn'), { title: '원본 열기 (새 창)' }));
    tr.append(chk, main, from, state, actions); return tr;
  }
  function setStudyFilter(next) { studyFilter = next; studyPage = 0; for (const node of $('studyFilters').children) node.classList.toggle('on', node.dataset.filter === next); renderStudies(); }
  for (const node of $('studyFilters').children) node.onclick = () => setStudyFilter(node.dataset.filter);
  for (const node of $('studyTopics').querySelectorAll('button')) node.onclick = () => { studyTopic = node.dataset.topic; studyPage = 0; for (const other of $('studyTopics').querySelectorAll('button')) other.classList.toggle('on', other === node); renderStudies(); };
  $('studyAll').onchange = () => { for (const item of studyVisible.filter(item => item.status === '저장')) { if ($('studyAll').checked) studyPicked.add(item.id); else studyPicked.delete(item.id); } renderStudies(); };
  const updateStudy = (ids, changes) => HikaryApi.request('studyUpdate', { ids, ...changes });
  function askStudy(ids, topic = '') {
    void task(async () => { await updateStudy(ids, { status: '검토요청', ...(topic && { topic }) }); studyPicked.clear(); $('studyAskTopic').value = ''; await loadStudies(); toast(`${ids.length}개 검토 요청했어요 — Claude에서 「스터디 확인해줘」`); });
  }
  $('studyAsk').onclick = () => askStudy([...studyPicked], $('studyAskTopic').value);
  $('studyForm').onsubmit = event => {
    event.preventDefault();
    void task(async () => {
      const result = await HikaryApi.request('studyAdd', { items: [{ url: $('studyUrl').value.trim(), memo: $('studyMemo').value.trim() }] });
      $('studyUrl').value = ''; $('studyMemo').value = ''; await loadStudies();
      toast(result.added ? '저장했어요.' : '이미 저장한 링크예요.');
    });
  };
  $('studySync').onclick = () => void task(async () => { const result = await HikaryApi.request('studySync'); await loadStudies(); toast(!result.slack ? '슬랙이 아직 연결되지 않았어요 (스크립트 속성).' : result.added ? `슬랙에서 ${result.added}개를 가져왔어요.` : '슬랙에 새 링크가 없어요.'); });
  // The window: the link, the memo (editable), Lumi's analysis and direction (read only), and the next step for its state.
  function openStudy(item) {
    studyNow = item;
    $('studyMeta').textContent = `S${item.no} · ${item.from || ''} · ${shortDate(item.savedAt)} 저장`; $('studyTitle').textContent = studySummary(item) || item.memo || studyShort(item.url);
    $('studyMark').replaceWith(Object.assign(studyMark(item), { id: 'studyMark' }));
    $('studyLinkText').textContent = studyShort(item.url); $('studyOpen').href = item.url; $('s-memo').value = item.memo || ''; $('s-topic').value = item.topic || '';
    $('studyReview').hidden = !(item.result || item.direction);
    $('studyResult').textContent = item.result || ''; $('studyDirection').textContent = item.direction || '—'; renderDecision(item); $('studyReviewedAt').textContent = item.reviewedAt ? `${shortDate(item.reviewedAt)} · 루미${item.status === '검토요청' ? ' · 다시 요청해서 새 분석이 오면 바뀌어요' : ''}` : '';
    $('studyWaiting').textContent = item.status === '검토요청' ? `${shortDate(item.askedAt)}에 검토 요청했어요. Claude에서 「스터디 확인해줘」라고 하면 루미가 분석을 여기에 남겨요${item.slackTs ? ' — 슬랙 원래 메시지에도 댓글로 알려 드려요' : ''}.` : item.status === '저장' ? '「검토 요청」을 누르면 루미가 볼 목록에 올라가요.' : '';
    $('studyWaiting').hidden = !$('studyWaiting').textContent;
    const step = (text, changes, done, cls) => button(text, () => void task(async () => { await updateStudy([item.id], { memo: $('s-memo').value.trim(), topic: $('s-topic').value, ...changes }); $('studyDialog').close(); await loadStudies(); toast(done); }), cls);
    const memo = step('메모 저장', {}, '메모를 저장했어요.', 'btn');
    if (item.status === '저장') $('studyActions').replaceChildren(memo, step('검토 요청', { status: '검토요청' }, '검토 요청했어요 — Claude에서 「스터디 확인해줘」', 'btn primary'));
    else if (item.status === '검토요청') $('studyActions').replaceChildren(step('요청 거두기', { status: '저장' }, '검토 요청을 거뒀어요.', 'btn'), memo);
    // Whole-row buttons: they set the state only — the 결정 lines stay as written (the next 결정 the tool writes sets the state again).
    else $('studyActions').replaceChildren(step('다시 요청', { status: '검토요청' }, '다시 요청했어요 — Claude에서 「스터디 확인해줘」', 'btn'),
      ...['보류', '제외', '반영'].map(state => step(state, { status: state }, `「${STUDY_CHIP[state][1]}」으로 두었어요.`, `btn${state === '반영' ? ' white' : ''}${item.status === state ? ' picked' : ''}`)));
    $('studyDialog').showModal();
  }
  function renderDecision(item) {
    const box = $('studyDecision'); const lines = decisionLines(item);
    box.replaceChildren(...(lines.length ? lines.map(line => {
      const row = element('div', 'dline'); if (!line.verdict) { row.append(element('span', 'dtext', line.text)); return row; }
      const [cls, label] = VERDICT[line.verdict]; row.append(element('span', `dbadge ${cls}`, label), element('span', 'dtext', `${line.mark} ${line.text}`)); return row;
    }) : [element('p', 'dwait', `결정 대기 — Claude에서 「스터디 S${item.no} 얘기하자」`)]));
  }
  $('studyClose').onclick = () => $('studyDialog').close();
  $('studyDetailForm').onsubmit = event => event.preventDefault();
  $('s-topic').onchange = () => void task(async () => { const topic = $('s-topic').value; await updateStudy([studyNow.id], { topic }); studyNow.topic = topic; await loadStudies(); toast(topic ? `말머리를 「${topic}」로 바꿨어요.` : '말머리를 비웠어요.'); });
  $('studyDelete').onclick = () => { if (!confirm('이 링크를 스터디에서 지울까요? 슬랙 메시지는 그대로 남아요.')) return; void task(async () => { await updateStudy([studyNow.id], { delete: true }); $('studyDialog').close(); await loadStudies(); toast('지웠어요.'); }); };

  // ── v3.10.0 (server 2.22.0) 「설정」 (사람: "탬플릿 설정 메뉴가 필요하지 않을까??" · "일반에 예약시간이랑 인스타 기본값 설정만 넣고
  // 쓰면서 채워나가자", 2026-11-18). 템플릿: order (drag on a computer, ▲▼ on a phone), 「요청 창에 보이기」, one default, a ▶ example
  // clip (templates.js example — loaded only when pressed). 일반: 게시 기본 시각, 인스타 형식 기본값. Changes gather in a draft and go to the
  // server in one settingsUpdate with 「저장」 (「되돌리기」 drops them); the ledger tab 「설정」 keeps them for every device.
  // The default cannot be hidden, a hidden one cannot be the default, and one stays shown (the server checks the same).
  // v3.11.0 (server 2.23.0) 이름 바꾸기 (사람: "설정에서 템플릿명도 바꿀수 있을까??"): the name opens in place with its one-line note;
  // 「원래 이름으로」 drops the owner's text. Kept as names / notes ({ id: text }) beside the order, only the renamed ones, sorted so a
  // draft compares equal to the saved setting. The number and the id never change.
  let setTab = 'templates', draft = null, renaming = '';
  const clone = value => JSON.parse(JSON.stringify(value));
  const texts = map => Object.fromEntries(Object.entries(map && typeof map === 'object' ? map : {}).map(([id, text]) => [id, String(text).replace(/\s+/g, ' ').trim()]).filter(([, text]) => text).sort(([a], [b]) => (a < b ? -1 : 1)));
  const savedSettings = () => {
    const list = window.HIKARY_TEMPLATE_ORDER(settings.values.templates); const saved = settings.values.templates || {};
    return { templates: { order: list.map(tpl => tpl.id), hidden: list.filter(tpl => !tpl.shown).map(tpl => tpl.id), default: (list.find(tpl => tpl.isDefault) || {}).id || '', names: texts(saved.names), notes: texts(saved.notes) }, publishTime: postTime(), instagramType: igDefault() };
  };
  const working = () => draft || savedSettings();
  // What 「저장」 would send, and how many things that is (each hidden switch and each renamed name or note counts on its own).
  function settingChanges() {
    const now = working(), base = savedSettings(); const changes = {}; let count = 0;
    for (const key of ['templates', 'publishTime', 'instagramType']) if (JSON.stringify(now[key]) !== JSON.stringify(base[key])) changes[key] = now[key];
    if (changes.templates) {
      const a = now.templates, b = base.templates; const differ = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(id => x[id] !== y[id]).length;
      count += (a.order.join() !== b.order.join() ? 1 : 0) + (a.default !== b.default ? 1 : 0) + a.hidden.filter(id => !b.hidden.includes(id)).length + b.hidden.filter(id => !a.hidden.includes(id)).length
        + differ(a.names, b.names) + differ(a.notes, b.notes);
    }
    return { changes, count: count + (changes.publishTime ? 1 : 0) + (changes.instagramType ? 1 : 0) };
  }
  function updateSaveBar() { const { count } = settingChanges(); $('setSaveBar').hidden = !count; $('setDirty').textContent = `바뀐 것 ${count}개 · 저장하면 요청 창과 「게시」에 바로 반영돼요`; }
  // Typing changes the draft without drawing the list again (the field keeps its focus); the same text as templates.js counts as none.
  function writeName(tpl, name, note) {
    draft = draft || clone(working());
    draft.templates.names = texts({ ...draft.templates.names, [tpl.id]: name.trim() === tpl.name ? '' : name });
    draft.templates.notes = texts({ ...draft.templates.notes, [tpl.id]: note.trim() === tpl.note ? '' : note });
    updateSaveBar();
  }
  function editSettings(change) { draft = clone(working()); change(draft); renderSettings(); }
  function moveTemplate(id, to) { editSettings(next => { const order = next.templates.order; order.splice(order.indexOf(id), 1); order.splice(to, 0, id); }); }
  function applySettings(next) {
    const changed = next && next.revision !== settings.revision;
    if (next) settings = next;
    if (changed) render(); // v3.11.0: request rows show the template's name, which the owner may have changed
    for (const radio of document.querySelectorAll('input[name=askIg]')) radio.defaultChecked = radio.value === igDefault();
    $('pickHint').textContent = `아직 다 올리지 않은 콘텐츠예요. 고르면 그날 ${postTime()}로 「게시」 창이 열려요.`;
    if (view === 'settings') renderSettings(); // a draft being edited stays as it is
  }
  // v3.11.1 (사람: "예시를 플레이하고 닫을 수가 없다"): one example at a time, and it closes — a small ✕ in the clip's top right corner, a click on the
  // video, or Esc; another ▶, moving a row or starting a drag closes it first. Closing stops the clip and lets it go (no src).
  let exampleClose = null;
  function closeExample() { if (!exampleClose) return false; exampleClose(); return true; }
  function openExample(media, clip) {
    closeExample();
    const before = [...media.childNodes]; const video = element('video');
    Object.assign(video, { src: clip, autoplay: true, muted: true, loop: true, playsInline: true, title: '누르면 닫혀요' }); video.setAttribute('playsinline', '');
    exampleClose = () => { video.pause(); video.removeAttribute('src'); video.load(); media.replaceChildren(...before); media.classList.remove('playing'); exampleClose = null; };
    video.onclick = closeExample;
    media.replaceChildren(video, Object.assign(button('✕', closeExample, 'ex-close'), { ariaLabel: '예시 닫기', title: '닫기 (Esc)' })); media.classList.add('playing');
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && view === 'settings' && closeExample()) event.preventDefault(); });
  // v3.11.1 (사람: "클릭 해서 위로 올리면 화면이 안 움직여서 젤 위로 못 올리네"): while a row is dragged, the page scrolls by itself near the
  // top (under the 56px top bar) or the bottom edge, 80px deep — faster the closer to the edge.
  const DRAG_EDGE = 80, DRAG_TOP = 56; let dragY = -1, dragFrame = 0;
  function dragScroll() {
    if (dragY < 0) { dragFrame = 0; return; }
    const top = DRAG_TOP + DRAG_EDGE, bottom = innerHeight - DRAG_EDGE;
    const step = dragY < top ? -Math.ceil((top - dragY) / DRAG_EDGE * 18) : dragY > bottom ? Math.ceil((dragY - bottom) / DRAG_EDGE * 18) : 0;
    if (step) scrollBy(0, step);
    dragFrame = requestAnimationFrame(dragScroll);
  }
  function startDragScroll(y) { dragY = y; if (!dragFrame) dragFrame = requestAnimationFrame(dragScroll); }
  document.addEventListener('dragover', event => { if (dragY >= 0 && event.clientY > 0) dragY = event.clientY; });
  document.addEventListener('drop', () => { dragY = -1; });
  function renderSettings() {
    closeExample();
    const now = working(); const all = window.HIKARY_TEMPLATE_ORDER(); const byId = Object.fromEntries(all.map(tpl => [tpl.id, tpl]));
    for (const [tab, button, pane] of [['templates', 'setTabTemplates', 'setTemplates'], ['general', 'setTabGeneral', 'setGeneral']]) {
      $(button).classList.toggle('on', setTab === tab); $(button).setAttribute('aria-selected', setTab === tab); $(pane).hidden = setTab !== tab;
    }
    const order = now.templates.order.filter(id => byId[id]); const last = order.length - 1;
    $('tplSettings').replaceChildren(...order.map((id, index) => {
      const tpl = byId[id]; const hidden = now.templates.hidden.includes(id); const isDefault = now.templates.default === id;
      const row = element('div', `tset${hidden ? ' off' : ''}${renaming === id ? ' renaming' : ''}`); row.dataset.id = id; row.draggable = renaming !== id;
      const grip = element('span', 'grip', '⠿'); grip.title = '끌어서 순서 바꾸기';
      const media = element('div', 'tset-media'); const img = element('img'); img.src = tplThumb(tpl.preview); img.alt = ''; media.append(img);
      const clip = playable(tpl.example);
      if (clip) media.append(Object.assign(button('▶', () => openExample(media, clip), 'play'), { ariaLabel: `${tpl.name} 예시 보기` }));
      const label = now.templates.names[id] || tpl.name, note = now.templates.notes[id] || tpl.note; const renamed = !!(now.templates.names[id] || now.templates.notes[id]);
      const name = element('b'); const text = element('div', 'tset-text');
      if (renaming === id) {
        const nameBox = Object.assign(element('input', 'tname'), { value: label, maxLength: 20, ariaLabel: '템플릿 이름', placeholder: tpl.name });
        const noteBox = Object.assign(element('input', 'tnote'), { value: note, maxLength: 40, ariaLabel: '한 줄 설명', placeholder: tpl.note });
        nameBox.oninput = noteBox.oninput = () => writeName(tpl, nameBox.value, noteBox.value);
        const done = () => { renaming = ''; renderSettings(); };
        for (const box of [nameBox, noteBox]) box.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); done(); } };
        const original = Object.assign(button('원래 이름으로', () => { renaming = ''; editSettings(next => { delete next.templates.names[id]; delete next.templates.notes[id]; }); }, 'btn sm'), { disabled: !renamed, title: `${tpl.name} · ${tpl.note}` });
        const tools = element('span', 'rename-tools'); tools.append(button('완료', done, 'btn sm white'), original, element('small', '', '이름 20자 · 설명 40자까지 · 번호는 그대로'));
        name.append(element('i', '', `템플릿 ${tpl.no}`), nameBox); text.append(name, noteBox, tools);
      } else {
        const title = Object.assign(button(label, () => { renaming = id; renderSettings(); }, 'tname-btn'), { title: '눌러서 이름·설명 바꾸기' });
        name.append(element('i', '', `템플릿 ${tpl.no}`), title, Object.assign(button('✎', () => { renaming = id; renderSettings(); }, 'ibtn rename'), { ariaLabel: `${label} 이름 바꾸기` }));
        if (isDefault) name.append(element('em', 'def', '기본')); if (hidden) name.append(element('em', 'hid', '숨김'));
        text.append(name, element('span', '', note), element('small', '', [renamed ? `원래 이름 ${tpl.name}` : '', clip ? '예시 ▶ 누르면 재생 (누를 때만 받아요)' : '예시 영상 준비 중'].filter(Boolean).join(' · ')));
      }
      const pick = element('label', 'defpick'); const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'tplDefault', checked: isDefault, disabled: hidden });
      radio.onchange = () => editSettings(next => { next.templates.default = id; }); pick.append(radio, document.createTextNode('기본값'));
      pick.title = hidden ? '숨긴 템플릿은 기본값이 될 수 없어요' : '요청 창에서 미리 골라져 있고, 채팅으로 받은 상품도 이걸로 만들어요';
      const shown = element('label', 'switch'); const check = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !hidden, disabled: isDefault });
      check.onchange = () => editSettings(next => { next.templates.hidden = check.checked ? next.templates.hidden.filter(other => other !== id) : [...next.templates.hidden, id]; });
      shown.append(check, element('span', 'knob'), document.createTextNode('요청 창에 보이기')); if (isDefault) shown.title = '기본값은 숨길 수 없어요';
      const updown = element('span', 'updown');
      // v3.11.1: ▲▼ on a computer too (dragging a long list was hard), and ⤒ 「맨 위로」 for the one to use first.
      updown.append(Object.assign(button('⤒', () => moveTemplate(id, 0), 'ibtn'), { disabled: index === 0, ariaLabel: '맨 위로', title: '맨 위로' }),
        Object.assign(button('▲', () => moveTemplate(id, index - 1), 'ibtn'), { disabled: index === 0, ariaLabel: '위로', title: '위로' }),
        Object.assign(button('▼', () => moveTemplate(id, index + 1), 'ibtn'), { disabled: index === last, ariaLabel: '아래로', title: '아래로' }));
      const controls = element('div', 'tset-ctrl'); controls.append(pick, shown, updown);
      row.append(grip, element('span', 'pos', String(index + 1)), media, text, controls);
      row.addEventListener('dragstart', event => { closeExample(); row.classList.add('dragging'); event.dataTransfer.setData('text/plain', id); startDragScroll(event.clientY); });
      row.addEventListener('dragend', () => { row.classList.remove('dragging'); dragY = -1; });
      row.addEventListener('dragover', event => { event.preventDefault(); row.classList.add('drop'); });
      row.addEventListener('dragleave', () => row.classList.remove('drop'));
      row.addEventListener('drop', event => { event.preventDefault(); row.classList.remove('drop'); const from = event.dataTransfer.getData('text/plain'); if (from && from !== id && byId[from]) moveTemplate(from, index); });
      return row;
    }));
    $('tplCount').textContent = `${order.length}개 중 ${order.filter(id => !now.templates.hidden.includes(id)).length}개 보임`;
    if ($('setPublishTime').value !== now.publishTime) $('setPublishTime').value = now.publishTime;
    $('setIgType').replaceChildren(...['릴스', '캐러셀'].map(type => Object.assign(button(type, () => editSettings(next => { next.instagramType = type; }), type === now.instagramType ? 'on' : ''), { role: 'radio', ariaChecked: String(type === now.instagramType) })));
    updateSaveBar();
    if (renaming) $('tplSettings').querySelector('.tname')?.focus();
  }
  $('setTabTemplates').onclick = () => { setTab = 'templates'; renderSettings(); };
  $('setTabGeneral').onclick = () => { setTab = 'general'; renderSettings(); };
  $('setPublishTime').onchange = () => { if (/^\d{2}:\d{2}$/.test($('setPublishTime').value)) editSettings(next => { next.publishTime = $('setPublishTime').value; }); };
  $('setUndo').onclick = () => { draft = null; renaming = ''; renderSettings(); };
  $('setSave').onclick = () => void task(async () => {
    const { changes } = settingChanges(); if (!Object.keys(changes).length) return;
    const saved = await HikaryApi.request('settingsUpdate', { changes, revision: settings.revision });
    draft = null; renaming = ''; applySettings(saved); renderSettings(); toast('설정을 저장했어요 · 요청 창과 「게시」에 바로 반영돼요');
  });

  // ── v3.12.0 (server 2.25.0) 롱폼 — 말랑이 스토리 (HIKARY님: "콘텐츠 메뉴에 탭으로 숏폼 / 롱폼 나누고 숏폼은 현상태 유지 롱폼은
  // 말랑이스토리 관리하는거 두고 클릭하면 소통이나 소재나 그런걸 관리하는 페이지" · "의견대로 하고", 2026-12-01). Read only for now.
  // A list row = one EP: the ledger tab 「롱폼」 (단계 · 공개일 · links) joined with the owner's Drive folder (소통 · 소재) by the EP number.
  // A row opens the episode's page #longform/3 (/files · /info): a page, not a window, so a phone's back goes to the list and a long
  // conversation scrolls with the page. The 소통 messages are md written by Lumi and 조이 (ChatGPT) — md.js puts them in as text, never as HTML.
  let ctab = 'short';
  try { if (localStorage.getItem('hikary-content-tab') === 'long') ctab = 'long'; } catch {} // remembered per browser, like 목록 · 캘린더
  let longforms = [], longDriveError = '', longCheckedAt = '', longCall = 0, longFilter = '전체', longPage = 0;
  // 2026-12-02 (기획팀: 처음 열면 10초 넘게 「아직 편이 없어요」): the first read walks the Drive (13 s cold on the real server), so until
  // it answers the list says it is loading, a failure says why, and 「아직 편이 없어요」 is left for a read that really found nothing.
  let longLoaded = false, longLoading = false, longLoadError = '';
  // v3.20.0: longKept = the list on screen is the one this browser kept, not the server's answer yet. It shows on the 롱폼 tab only, with a
  // note; 「할 일」, the calendar and the tab's dot wait for the new one (freshLongs), so work already done does not come back.
  // longLater = how many 공개 EPs the server has still to read for the first time (server 2.33.0: a few a call).
  let longKept = false, longLater = Infinity;
  const freshLongs = () => longKept ? [] : longforms;
  // v3.13.0 (server 2.26.0, 사람 승인 "공개 숫자부터" 2026-12-02): YouTube's public numbers — each EP's item.youtube { video, shorts }
  // (null = no link or not read yet · { public: false } = 「공개 전」 · { views, likes, comments }) and the channel's subscribers.
  let longYoutube = { channel: null, at: '', error: '' };
  const MALANG_CHANNEL_URL = 'https://www.youtube.com/channel/UCF0h5zdcpsJAx7m4wITKscA';
  const YPP_SUBSCRIBERS = 1000; // 유튜브 파트너 프로그램: 구독 1,000 + 12개월 롱폼 공개 시청 4,000시간 (CLAUDE.md §9)
  // One video's numbers like the shorts' 「올린 곳」 line: 조회 (bold) · 좋아요 · 댓글, or 「공개 전」.
  function ytLine(video) {
    if (!video) return null;
    const box = element('div', 'yt-m');
    if (!video.public) { box.append(element('span', 'dim', '공개 전')); return box; }
    for (const [key, word] of [['views', '조회'], ['likes', '좋아요'], ['comments', '댓글']]) if (video[key] !== null && video[key] !== undefined) box.append(element('span', '', `${word} ${num(video[key])}`));
    return box;
  }
  const OWNER_STAGES = ['대본 컨펌', '완성 컨펌'];
  const stageClass = stage => !stage ? '' : OWNER_STAGES.includes(stage) ? 'owner' : stage === '예약' ? 'sched' : stage === '공개' ? 'done' : stage === '기획' ? 'idea' : 'work';
  const epName = ep => `EP${String(ep).padStart(2, '0')}`;
  const longTitle = item => item.sheet?.title || item.drive?.topic || epName(item.ep);
  const longTopic = item => item.drive?.topic || item.sheet?.topic || '';
  // 보낸 쪽 루미 · 조이 · HIKARY — 조이 is the owner's ChatGPT (HIKARY님: "지피티 이름을 조이로 했어", 2026-12-01; the server reads GPT as 조이).
  const WHO = { 조이: '조이', 루미: '루미', HIKARY: 'HIKARY' };
  const seenTalk = () => { try { return JSON.parse(localStorage.getItem('hikary-sotong-seen') || '{}') || {}; } catch { return {}; } };
  const markSeen = (ep, no) => { try { const seen = seenTalk(); if ((seen[ep] ?? -1) < no) { seen[ep] = no; localStorage.setItem('hikary-sotong-seen', JSON.stringify(seen)); } } catch {} };
  const unseen = item => { const last = item.drive?.sotong?.last; return !!last && (seenTalk()[item.ep] ?? -1) < last.no; };
  // YouTube's own picture of a published video when the ledger has no thumbnail (11-30 설계): i.ytimg.com, nothing stored.
  const youtubeId = url => (/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})/.exec(url || '') || [])[1] || '';
  function longThumb(item, big = false) {
    const cover = coverUrl(item.sheet?.thumbUrl); const yt = youtubeId(item.sheet?.videoLink);
    const src = cover ? coverAt(cover, big ? 'w_960,q_auto,f_auto' : 'w_240,q_auto,f_auto') : yt ? `https://i.ytimg.com/vi/${yt}/${big ? 'hqdefault' : 'mqdefault'}.jpg` : '';
    if (!src) return element('span', 'thumb', epName(item.ep));
    const img = element('img', 'thumb'); img.src = src; img.alt = ''; img.loading = 'lazy'; return img;
  }
  const dayName = at => { const date = new Date(at.slice(0, 10) + 'T00:00'); return isNaN(date) ? '' : DOW[date.getDay()]; };
  const publishText = at => at ? `${at.slice(5, 10)}(${dayName(at)})${at.length > 10 ? ' ' + at.slice(11, 16) : ''}` : '';
  function dday(at) { if (!at) return ''; const days = Math.round((new Date(at.slice(0, 10) + 'T00:00') - new Date(today() + 'T00:00')) / 864e5); return days > 0 ? `D-${days}` : days === 0 ? 'D-day' : ''; }
  // v3.16.0: 「예약 12.05 08:00」 — the 공개일 rides on the 예약 chip (사람: "예약뱃지 넣을때 날짜도 넣어줘", 2026-12-04); no 공개일 → 「예약」.
  const stageText = (stage, at = '') => stage === '예약' && at ? `예약 ${at.slice(5, 10).replace('-', '.')}${at.slice(10, 16)}` : stage;
  function stageChip(stage, at) { return stage ? element('span', `stage ${stageClass(stage)}`, stageText(stage, at)) : element('span', 'dim', '—'); }
  // Whose turn (list · page · 할 일 · 보기 칩): the server's waiting — Lumi wrote last → 조이's answer, 조이 or HIKARY wrote last → Lumi's look —
  // but nobody once the episode is 예약 · 공개, and nobody while 소통 holds only 00 (the 소통 안내, not a request). v3.13.1, HIKARY님 "고쳐줘"
  // (2026-12-02): 공개된 EP02 with only 00_루미_소통-안내 showed 「조이 답변 기다리는 중」. Here, not on the server, so a 단계 tap counts at once.
  const DONE_STAGES = ['예약', '공개'];
  const turnOf = (last, waiting, stage) => !last?.no || DONE_STAGES.includes(stage) ? '' : waiting || '';
  const longTurn = item => turnOf(item.drive?.sotong?.last, item.drive?.sotong?.waiting, item.sheet?.stage);
  function talkLine(sotong, stage) {
    const box = element('span', 'talk');
    if (!sotong) { box.append(element('span', 'dim', '드라이브 폴더 없음')); return box; }
    const last = sotong.last; const no = last ? String(last.no).padStart(2, '0') : ''; const waiting = turnOf(last, sotong.waiting, stage);
    if (waiting) {
      const head = element('span', 'tk'); // the dot, whose turn and the number as one block, centred together (v3.12.1)
      const who = element('b'); who.append(element('i', `sdot ${waiting === '루미' ? 'or' : 'gr'}`), document.createTextNode(waiting === '루미' ? '루미 차례' : '조이 차례'));
      head.append(who, element('span', 'n', `· ${no}`));
      box.append(head, element('small', '', `${shortDate(last.at)}부터`));
    }
    else box.append(element('span', 'dim', last ? `글 ${sotong.count}개 · ${shortDate(last.at.slice(0, 10))}` : '아직 글 없음'));
    return box;
  }
  function progress(label, [have, total], url = '') {
    const row = element('div', 'pb'); const name = url ? link(label, url, 'pl') : element('span', 'pl', label);
    if (!total) { row.append(name, element('em', 'pn', `${have}장${label === '레이어' ? ' (목록 없음)' : ''}`)); row.classList.add('plain'); return row; }
    const track = element('span', 'track'); const fill = element('i'); fill.style.width = `${Math.min(100, Math.round(have / total * 100))}%`; track.append(fill);
    row.append(name, track, element('em', 'pn', `${have}/${total}`)); return row;
  }
  async function loadLongforms(refresh = false) {
    const call = ++longCall; longLoading = true; longLoadError = ''; let again = false;
    const kept = !longLoaded && HikaryApi.keptLongforms(); if (kept) useLongforms(kept, true);
    if (!longLoaded || longKept) renderLong();
    try {
      const data = await HikaryApi.request('longforms', refresh ? { refresh: true } : {}); if (call !== longCall) return;
      useLongforms(data); if (!data.driveError) HikaryApi.keepLongforms(data);
      again = data.later > 0 && data.later < longLater; longLater = data.later || Infinity; // no fewer than before = stuck: leave it to the next visit
      if (loadedAt) { renderDashboard(); renderCalendar(); } // before the products are in, load() draws them
    } catch (error) { if (call === longCall) longLoadError = error.message || '롱폼 목록을 읽지 못했어요.'; throw error; }
    finally { if (call === longCall) { longLoading = false; renderLong(); } }
    if (again) void loadLongforms().catch(() => {});
  }
  function useLongforms(data, kept = false) {
    longforms = data.episodes || []; longDriveError = data.driveError || ''; longCheckedAt = data.checkedAt || ''; longKept = kept; longLoaded = true; longLoadError = '';
    longYoutube = { channel: data.channel || null, at: data.youtubeAt || '', error: data.youtubeError || '' };
    if (view === 'longform' && ep && !ep.edit) renderEp(); // the page's numbers follow the list (a link saved in 정보 is read here)
  }
  const LONG_FILTERS = {
    전체: () => true, '루미 차례': item => longTurn(item) === '루미', '조이 차례': item => longTurn(item) === '조이',
    '만드는 중': item => !DONE_STAGES.includes(item.sheet?.stage || ''), 공개: item => item.sheet?.stage === '공개'
  };
  function setCtab(next) {
    ctab = next === 'long' ? 'long' : 'short'; try { localStorage.setItem('hikary-content-tab', ctab); } catch {}
    for (const node of $('contentTabs').children) { node.classList.toggle('on', node.dataset.ctab === ctab); node.setAttribute('aria-selected', node.dataset.ctab === ctab); }
    $('shortBox').hidden = ctab !== 'short'; $('shortTools').hidden = ctab !== 'short'; $('longBox').hidden = ctab !== 'long';
    $('search').placeholder = ctab === 'long' ? '롱폼 검색 (EP·제목·주제·메모)' : '콘텐츠 검색 (상품명·카테고리·No.)';
    if (ctab === 'long') renderLong();
  }
  for (const node of $('contentTabs').children) node.onclick = () => setCtab(node.dataset.ctab);
  function renderLong() {
    const owed = longforms.filter(LONG_FILTERS['루미 차례']).length;
    $('longCount').textContent = longforms.length ? ` ${longforms.length}` : ''; $('longDot').hidden = !owed || longKept;
    if ($('longBox').hidden) return;
    const query = $('search').value.trim().toLowerCase();
    for (const node of $('longFilters').children) node.querySelector('b').textContent = longforms.filter(LONG_FILTERS[node.dataset.filter]).length;
    $('longAt').textContent = longKept ? `지난번 목록 ${shortDate(longCheckedAt)}${longLoadError ? '' : ' · 새로 읽는 중…'}` : longCheckedAt ? `드라이브 ${longCheckedAt.slice(11)} 확인` : '';
    const trouble = longLoaded && longLoadError ? `목록을 새로 읽지 못해서 지난번에 읽은 목록을 보여 드려요. ${longLoadError} ↻로 다시 읽어 보세요.` : longDriveError;
    $('longError').hidden = !trouble; $('longError').textContent = trouble;
    renderChannel();
    const shown = longforms.filter(item => LONG_FILTERS[longFilter](item) && `${epName(item.ep)} ep${item.ep} ${item.ep} ${longTitle(item)} ${longTopic(item)} ${item.sheet?.memo || ''}`.toLowerCase().includes(query));
    const [page, at] = pageOf(shown, longPage, $('longFoot'), next => { longPage = next; renderLong(); toListTop($('longforms').parentElement); }); longPage = at;
    $('longforms').replaceChildren(...page.map(longRow));
    if (!shown.length) $('longforms').append(!longLoaded && longLoadError ? emptyBox('롱폼 목록을 읽지 못했어요.', `${longLoadError} — ↻로 다시 읽어 보세요.`)
      : !longLoaded ? waitingBox('드라이브에서 편을 읽는 중… 처음 한 번은 10~20초 걸려요.')
      : emptyBox(longforms.length ? '조건에 맞는 편이 없어요.' : '아직 편이 없어요.', longforms.length ? '검색어나 보기를 바꿔 보세요.' : '드라이브 「말랑이스토리」에 EP 폴더를 만들면 여기에 생겨요.'));
  }
  // 구독 ○○ / 1,000 over the list — the channel's subscribers toward YPP, and when YouTube was read.
  function renderChannel() {
    const box = $('longChannel'); const { channel, at, error } = longYoutube;
    box.hidden = !channel && !error; if (box.hidden) return;
    const nodes = [];
    if (channel) {
      const subs = channel.subscribers;
      const bar = progress('구독', [subs ?? 0, YPP_SUBSCRIBERS], MALANG_CHANNEL_URL); bar.classList.add('ch');
      bar.querySelector('.pn').textContent = subs === null ? '구독자 수 숨김' : `${num(subs)} / ${num(YPP_SUBSCRIBERS)}`;
      const head = element('div', 'lc-h'); head.append(element('b', '', '말랑이 스토리'), element('small', 'dim', `수익 창출 조건 중 구독 1,000명 (시청 4,000시간은 아직 못 읽어요)${at ? ` · 유튜브 ${shortDate(at)} 읽음` : ''}`));
      nodes.push(head, bar);
    }
    if (error) nodes.push(element('p', 'hint warn', error));
    box.replaceChildren(...nodes);
  }
  function longRow(item) {
    const tr = element('div', 'tr row lf'); tr.onclick = event => { if (!event.target.closest('a,button')) location.hash = `#longform/${item.ep}`; };
    const ep = element('div', 'lf-ep'); ep.append(element('b', '', epName(item.ep))); if (unseen(item)) ep.append(Object.assign(element('i', 'sdot gr'), { title: '새 글' }));
    const box = element('div', 'item'); const text = element('div'); text.append(element('b', '', longTitle(item)), element('small', '', [longTopic(item), item.sheet ? '' : '운영대장 줄 없음'].filter(Boolean).join(' · ')));
    box.append(longThumb(item), text);
    const stuff = element('div', 'bars-mini');
    if (item.drive) stuff.append(progress('원본', item.drive.images.originals), progress('레이어', item.drive.images.layers)); else stuff.append(element('span', 'dim', item.later ? '아직 못 읽음' : item.sheet ? '코드 그림 편' : '—'));
    const when = element('div', 'when'); const at = item.sheet?.publishAt || '';
    when.append(document.createTextNode(at ? publishText(at) : '—')); if (dday(at)) when.append(element('small', '', dday(at)));
    const { video, shorts } = item.youtube || {}; // v3.13.0: 본편 views big, 쇼츠 small
    if (video || shorts) {
      const yt = element('div', 'yt-when');
      if (video) yt.append(video.public ? element('b', '', `조회 ${num(video.views ?? 0)}`) : element('span', 'dim', '공개 전'));
      if (shorts?.public) yt.append(element('small', '', `쇼츠 ${num(shorts.views ?? 0)}`));
      yt.title = [video && (video.public ? `본편 조회 ${num(video.views ?? 0)} · 좋아요 ${num(video.likes ?? 0)} · 댓글 ${num(video.comments ?? 0)}` : '본편 공개 전'),
        shorts && (shorts.public ? `쇼츠 조회 ${num(shorts.views ?? 0)} · 좋아요 ${num(shorts.likes ?? 0)} · 댓글 ${num(shorts.comments ?? 0)}` : '쇼츠 공개 전')].filter(Boolean).join('\n');
      when.append(yt);
    }
    tr.append(ep, box, element('div', 'lf-stage'), element('div', 'lf-talk'), stuff, when);
    tr.children[2].append(stageChip(item.sheet?.stage, item.sheet?.publishAt)); tr.children[3].append(item.later ? element('span', 'dim', '아직 못 읽음') : talkLine(item.drive?.sotong, item.sheet?.stage));
    return tr;
  }
  function setLongFilter(next) { longFilter = next; longPage = 0; for (const node of $('longFilters').children) node.classList.toggle('on', node.dataset.filter === next); renderLong(); }
  for (const node of $('longFilters').children) node.onclick = () => setLongFilter(node.dataset.filter);
  $('longRefresh').onclick = () => void task(async () => { await loadLongforms(true); toast('만드는 중인 편을 다시 읽었어요.'); });

  // ── the episode page
  let ep = null; // { no, tab, page, talk, pageError, talkError, open: Set(message no), full: Set, docs: { name: { text|error|loading } } }
  let epCall = 0;
  const EP_TABS = ['talk', 'files', 'info'];
  function openEp(no, tab) {
    if (ep?.no !== no) ep = { no, tab, page: null, talk: null, pageError: '', talkError: '', open: null, full: new Set(), docs: {} };
    ep.tab = EP_TABS.includes(tab) ? tab : 'talk';
    renderEp(); scrollTo({ top: 0 });
    if (!ep.page && !ep.loading) void loadEp(false);
  }
  async function loadEp(refresh) {
    const call = ++epCall; const no = ep.no; ep.loading = true; renderEp();
    const [page, talk] = await Promise.allSettled([HikaryApi.request('longform', { ep: no, ...(refresh && { refresh: true }) }), HikaryApi.request('sotong', { ep: no })]);
    if (call !== epCall || ep?.no !== no) return;
    ep.loading = false;
    ep.page = page.status === 'fulfilled' ? page.value : null; ep.pageError = page.status === 'rejected' ? page.reason.message : '';
    ep.talk = talk.status === 'fulfilled' ? talk.value : null; ep.talkError = talk.status === 'rejected' ? talk.reason.message : '';
    if (ep.edit && ep.page) rebase(ep.edit, ep.page.sheet); // 2단계: an open 「고치기」 takes the new row into the cells not touched
    if (ep.open && ep.talk) for (const message of ep.talk.messages.slice(-2)) ep.open.add(message.no); // a message that came since ↻ opens too
    // The list's turn line follows what was just read.
    const item = longforms.find(one => one.ep === no);
    if (item?.drive && ep.talk) { const last = ep.talk.messages.at(-1); item.drive.sotong = { ...item.drive.sotong, count: ep.talk.messages.length, waiting: ep.talk.waiting, last: last ? { no: last.no, from: last.from, at: last.at } : null }; renderLong(); }
    renderEp();
    // The first look opens at the newest message (the conversation reads from the bottom, like a chat).
    if (!refresh && ep.tab === 'talk' && ep.talk?.messages.length) $(`msg-${ep.talk.messages.at(-1).no}`)?.scrollIntoView({ block: 'start' });
  }
  $('epRefresh').onclick = () => { if (ep) void task(() => loadEp(true)); };
  for (const node of $('epTabs').children) node.onclick = () => { if (!ep) return; ep.tab = node.dataset.eptab; history.replaceState(null, '', `#longform/${ep.no}${ep.tab === 'talk' ? '' : '/' + ep.tab}`); renderEp(); };
  function renderEp() {
    if (!ep) return;
    const item = longforms.find(one => one.ep === ep.no) || { ep: ep.no, sheet: ep.page?.sheet || null, drive: null };
    const sheet = ep.page?.sheet ?? item.sheet; const drive = ep.page?.drive; const topic = drive?.topic || item.drive?.topic || sheet?.topic || '';
    $('epMeta').textContent = ['말랑이 스토리', epName(ep.no), topic].filter(Boolean).join(' · ');
    $('epTitle').textContent = sheet?.title || topic || epName(ep.no);
    const line = $('epLine'); line.replaceChildren(stageChip(sheet?.stage, sheet?.publishAt));
    if (sheet?.publishAt) line.append(element('span', '', `공개 ${publishText(sheet.publishAt)}${dday(sheet.publishAt) ? ' · ' + dday(sheet.publishAt) : ''}`)); else line.append(element('span', 'dim', '공개일 —'));
    if (drive?.checkedAt) line.append(element('span', 'dim', `드라이브 ${drive.checkedAt.slice(11)} 확인`));
    const folder = drive?.folderUrl || item.drive?.folderUrl || ''; $('epDrive').hidden = !folder; if (folder) $('epDrive').href = folder;
    for (const node of $('epTabs').children) {
      const on = node.dataset.eptab === ep.tab; node.classList.toggle('on', on); node.setAttribute('aria-selected', on);
      if (node.dataset.eptab === 'talk') {
        node.textContent = ep.talk ? `소통 ${ep.talk.messages.length}` : '소통';
        const turn = ep.talk ? turnOf(ep.talk.messages.at(-1), ep.talk.waiting, sheet?.stage) : '';
        if (turn) node.append(element('i', `sdot ${turn === '루미' ? 'or' : 'gr'}`));
      }
    }
    $('epTalk').hidden = ep.tab !== 'talk'; $('epFiles').hidden = ep.tab !== 'files'; $('epInfo').hidden = ep.tab !== 'info';
    if (ep.tab === 'talk') renderTalk(); else if (ep.tab === 'files') renderFiles(); else renderInfo(sheet, drive || item.drive);
  }
  const waitingBox = text => { const box = element('div', 'ep-wait'); box.append(element('span', 'spin'), element('span', '', text)); return box; };
  // ── 소통
  const firstHeading = (text, file) => { const base = file.replace(/\.md$/i, ''); return text.replace(/^\s*#\s+(.*)\n?/, (all, title) => title.trim().startsWith(base) ? '' : all); };
  function renderTalk() {
    const box = $('epTalk');
    if (!ep.talk) { box.replaceChildren(ep.loading ? waitingBox('소통 폴더를 읽는 중…') : emptyBox(ep.talkError || '소통을 읽지 못했어요.', ep.talkError ? '' : '↻로 다시 읽어 보세요.')); return; }
    const messages = ep.talk.messages;
    if (!ep.open) ep.open = new Set(messages.slice(-2).map(m => m.no)); // the newest two open, older ones fold to a line
    const byId = new Map(messages.map(m => [m.id, m]));
    const legend = element('div', 'talk-legend'); for (const [cls, text] of [['rumi', '루미 (왼쪽)'], ['joy', '조이'], ['hk', 'HIKARY님 (오른쪽)']]) { const span = element('span'); span.append(element('i', `who ${cls}`), document.createTextNode(text)); legend.append(span); }
    const list = element('div', 'talk-list');
    const toggle = (no, open) => { if (open) ep.open.add(no); else ep.open.delete(no); renderTalk(); };
    for (const message of messages) {
      const cls = message.from === '루미' ? 'rumi' : message.from === '조이' ? 'joy' : message.from === 'HIKARY' ? 'hk' : 'etc';
      const tag = element('span', `who-tag ${cls}`, WHO[message.from] || message.from); const no = String(message.no).padStart(2, '0');
      const time = `${message.at.slice(5, 10) === today().slice(5) ? message.at.slice(11) : shortDate(message.at)}${message.edited ? ` · 고침 ${message.edited.slice(11)}` : ''}`;
      if (!ep.open.has(message.no)) {
        const fold = button('', () => toggle(message.no, true), `fold ${message.side}`); fold.id = `msg-${message.no}`;
        fold.append(tag, element('b', '', no), element('span', 'ft', message.topic), element('span', 't', `${time} ▸`)); list.append(fold); continue;
      }
      const bubble = element('article', `msg ${message.side} ${cls}`); bubble.id = `msg-${message.no}`;
      const head = element('div', 'mh'); head.append(tag, element('b', '', `${no} ${message.topic}`));
      const right = element('span', 't', time); head.append(right);
      const close = Object.assign(button('▴', () => toggle(message.no, false), 'mfold'), { title: '접기', ariaLabel: '접기' }); head.append(close);
      const body = element('div', 'md');
      if (message.tooLong) body.append(element('p', 'dim', '글이 너무 길어서 드라이브에서 열어 주세요.'));
      else body.append(window.HIKARY_MD.render(window.HIKARY_MD.parse(firstHeading(message.text, message.file)), { link: (href, words) => jumpChip(href, words, byId, message) }));
      bubble.append(head, body);
      if (!message.tooLong && message.text.split('\n').length > 25 && !ep.full.has(message.no)) {
        body.classList.add('clamp'); bubble.append(button('▾ 전체 보기', () => { ep.full.add(message.no); renderTalk(); }, 'more'));
      }
      const foot = element('div', 'mf'); foot.append(link('드라이브에서 열기 ↗', message.url, 'mlink')); bubble.append(foot);
      list.append(bubble);
    }
    if (!messages.length) list.append(emptyBox('아직 주고받은 글이 없어요', '소통 폴더에 「01_루미_주제.md」처럼 올리면 여기에 보여요.'));
    const nodes = [legend, list];
    if (ep.talk.others.length) nodes.push(element('p', 'hint', `이름 규칙 밖 파일 ${ep.talk.others.length}개 — ${ep.talk.others.join(' · ')} (「번호_보낸쪽_주제.md」로 올리면 대화에 나와요)`));
    nodes.push(statusBar(ep.talk));
    box.replaceChildren(...nodes);
    const last = messages.at(-1); if (last) { markSeen(ep.no, last.no); renderLong(); }
  }
  // A link to another message of this conversation becomes a chip that opens it here (↑ older · ↓ newer).
  function jumpChip(href, words, byId, from) {
    const id = (/\/file\/d\/([\w-]+)/.exec(href) || [])[1]; const target = id && byId.get(id); if (!target) return null;
    const chip = button(`${target.no < from.no ? '↑' : '↓'} ${String(target.no).padStart(2, '0')} ${target.topic}`, () => {
      ep.open.add(target.no); renderTalk(); $(`msg-${target.no}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 'jump'); chip.title = words; return chip;
  }
  function statusBar(talk) {
    const bar = element('div', 'ep-status'); const last = talk.messages.at(-1); const s = element('div', 's'); const note = element('p');
    const no = last ? String(last.no).padStart(2, '0') : ''; const since = last ? `${shortDate(last.at)}부터` : '';
    const stage = epSheet()?.stage; const waiting = turnOf(last, talk.waiting, stage);
    if (!last?.no) { s.append(element('span', '', '아직 주고받은 글이 없어요')); } // 00 (소통 안내) alone is not an exchange
    else if (!waiting && DONE_STAGES.includes(stage)) { s.append(element('span', '', `${stage}한 편이라 차례를 세지 않아요 · 마지막 글: ${no} ${WHO[last.from] || last.from} · ${shortDate(last.at)}`)); }
    else if (waiting === '조이') { s.append(element('i', 'sdot gr'), element('b', '', '조이 답변 기다리는 중')); note.textContent = `${no} 루미 · ${since} — 조이에게 「소통 ${no} 요청서 보고 처리해」`; }
    else if (waiting === '루미') { s.append(element('i', 'sdot or'), element('b', '', '루미 확인 기다리는 중')); note.textContent = `${no} ${WHO[last.from] || last.from} · ${since} — Claude에서 「드라이브 봐줘」라고 해 주세요`; }
    else { s.append(element('span', '', `마지막 글: ${no} ${last.from} · ${shortDate(last.at)}`)); }
    bar.append(s); if (note.textContent) bar.append(note); return bar;
  }
  // ── 소재
  function renderFiles() {
    const box = $('epFiles'); const drive = ep.page?.drive;
    if (!drive) { box.replaceChildren(ep.loading ? waitingBox('드라이브를 읽는 중…') : emptyBox(ep.page?.driveError || ep.pageError || '이 편은 드라이브 폴더가 없어요.', ep.page && !ep.page.driveError ? '코드로 그린 편(EP01)처럼 드라이브를 쓰지 않은 편이에요.' : '')); return; }
    const docs = element('section', 'ep-sec'); docs.append(element('h2', '', '문서'));
    for (const doc of drive.docs) {
      const row = element('div', 'doc'); const text = element('div', 'dt'); const name = element('b', '', doc.kind);
      if (doc.version > 1) name.append(element('span', 'v', `v${doc.version}`));
      text.append(name, element('small', '', [shortDate(doc.updated), doc.size ? bytesText(doc.size) : '', doc.older.length ? `${doc.older.map(n => `v${(/_v(\d+)\./.exec(n) || [0, 1])[1]}`).join('·')}도 있음` : ''].filter(Boolean).join(' · ')));
      const acts = element('div', 'da'); const state = ep.docs[doc.name];
      if (doc.md) acts.append(button(state && !state.closed ? '접기' : '보기', () => toggleDoc(doc), `btn sm${state && !state.closed ? '' : ' white'}`));
      acts.append(Object.assign(link('↗', doc.url, 'ibtn'), { title: '드라이브에서 열기' }));
      row.append(text, acts); docs.append(row);
      if (state && !state.closed) {
        const view = element('div', 'doc-view md');
        if (state.loading) view.append(waitingBox('읽는 중…')); else if (state.error) view.append(element('p', 'dim', state.error));
        else view.append(window.HIKARY_MD.render(window.HIKARY_MD.parse(state.text)));
        docs.append(view);
      }
    }
    if (!drive.docs.length) docs.append(element('p', 'hint', '대본 · 스토리보드 · 필요이미지목록이 아직 없어요.'));
    const img = drive.images; const pics = element('section', 'ep-sec');
    pics.append(element('h2', '', img.list ? `그림 — ${img.list.replace(/^.*?필요이미지목록/, '필요이미지목록').replace(/\.md$/i, '').replace('_v', ' v')} 기준` : '그림'));
    const card = element('div', 'prog-card'); card.append(progress('컷 원본', img.originals, img.originalsUrl), progress('레이어', img.layers, img.layersUrl));
    if (img.edits) card.firstChild.querySelector('.pn').textContent += ` · 편집 ${img.edits}`; // cuts made in editing are not counted (2026-12-02)
    if (img.layers[1]) card.lastChild.querySelector('.pn').textContent += ` · ${Math.round(img.layers[0] / img.layers[1] * 100)}%`;
    if (img.cuts.length) {
      const grid = element('div', 'cuts');
      for (const cut of img.cuts) {
        const [have, total] = cut.layers; const cls = cut.edit ? 'edit' : total ? (have >= total ? 'full' : have ? 'part' : '') : cut.original ? 'full' : '';
        const cell = cut.folderUrl ? link('', cut.folderUrl, `cut ${cls}`) : element('span', `cut ${cls}`);
        cell.append(element('b', '', cut.no), element('span', '', cut.edit ? '편집' : total ? `${have}/${total}` : cut.original ? '원본 ✓' : '원본'));
        cell.title = cut.edit ? `${cut.no}컷 · 편집에서 만들어요 (목록: 다른 컷 재사용 · 원본 따로 없음)`
          : `${cut.no}컷 · ${total ? `레이어 ${have}/${total}` : '원본 한 장'}${cut.original === null ? '' : cut.original ? ' · 원본 있음' : ' · 원본 아직'}`; grid.append(cell);
      }
      const legend = element('div', 'cut-legend'); for (const [cls, text] of [['full', '다 옴'], ['part', '오는 중'], ['', '아직'], ...(img.edits ? [['edit', '편집에서 (원본 없음)']] : [])]) { const span = element('span'); span.append(element('i', `cut-i ${cls}`), document.createTextNode(text)); legend.append(span); }
      legend.append(element('span', 'dim', '· 칸을 누르면 그 컷 폴더 ↗'));
      card.append(grid, legend);
    }
    if (img.outside.length) { const out = element('p', 'hint warn', `목록 밖 레이어 ${img.outside.length}장 — 이름이 목록과 달라요: ${img.outside.slice(0, 8).join(' · ')}${img.outside.length > 8 ? ' …' : ''}`); card.append(out); }
    pics.append(card);
    const files = element('section', 'ep-sec'); files.append(element('h2', '', '그 밖의 파일'));
    for (const file of drive.files) { const row = element('div', 'frow'); row.append(link(`${file.name} ↗`, file.url), element('span', 'dim', file.kind)); files.append(row); }
    if (!drive.files.length) files.append(element('p', 'hint', '없어요.'));
    box.replaceChildren(docs, pics, files);
  }
  function toggleDoc(doc) {
    const state = ep.docs[doc.name];
    if (state) { state.closed = !state.closed; renderFiles(); return; }
    const no = ep.no; ep.docs[doc.name] = { loading: true }; renderFiles();
    HikaryApi.request('longformDoc', { ep: no, file: doc.name })
      .then(data => { if (ep?.no === no) { ep.docs[doc.name] = { text: data.text }; renderFiles(); } })
      .catch(error => { if (ep?.no === no) { ep.docs[doc.name] = { error: error.message }; renderFiles(); } });
  }
  // ── 정보 — the ledger row 「롱폼」. 2단계 (HIKARY님 "의견대로 하고…" 2026-12-01 · "우선 확인해볼테니깐 개발팀 작업 진행해보자" 2026-12-02):
  // ① 단계 — one tap on a chip saves it; ② 공개일 · 본편/쇼츠 링크 · 메모 — 「고치기」 opens fields, 「저장」 sends only what changed,
  // with the row's revision. Only the cells touched since 「고치기」 go out, so a cell someone else (Lumi's register tool) changed
  // meanwhile is never put back; when the server says the row changed elsewhere, the page reads it again by itself, takes the new
  // values into the untouched cells, keeps the touched ones and asks to save again. A 단계 tap sends that one cell, no revision.
  // The draft lives in ep.edit while this episode is the one open, so the list and back keep it; closing or reloading the page asks first.
  const LONG_STAGES = ['기획', '대본', '그림', '대본 컨펌', '녹화', '완성 컨펌', '예약', '공개']; // = server LONGFORM_STAGES (tested)
  const YOUTUBE_LINK = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/[^\s]+$/i; // = server Longform.js (tested)
  const epSheet = () => ep?.page?.sheet ?? longforms.find(one => one.ep === ep?.no)?.sheet ?? null;
  const editOf = sheet => { const at = sheet?.publishAt || ''; return { date: at.slice(0, 10), time: at.slice(11, 16), videoLink: sheet?.videoLink || '', shortsLink: sheet?.shortsLink || '', memo: sheet?.memo || '' }; };
  // fields → cells. A time without a date means no date.
  const editCells = d => ({ publishAt: d.date ? `${d.date}${d.time ? ' ' + d.time : ''}` : '', videoLink: d.videoLink.trim(), shortsLink: d.shortsLink.trim(), memo: d.memo.trim() });
  // { draft, base } → the cells touched since 「고치기」 that differ from the row now ({} when nothing to send).
  function epChanges(edit, sheet) {
    const now = editCells(edit.draft), base = editCells(edit.base);
    return Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== base[key] && value !== (sheet?.[key] || '')));
  }
  function rebase(edit, sheet) { const fresh = editOf(sheet); for (const key in fresh) if (edit.draft[key] === edit.base[key]) edit.draft[key] = fresh[key]; edit.base = fresh; }
  const epDirty = () => !!ep?.edit && JSON.stringify(editCells(ep.edit.draft)) !== JSON.stringify(editCells(ep.edit.base));
  window.addEventListener('beforeunload', event => { if (epDirty()) { event.preventDefault(); event.returnValue = ''; } });
  async function saveEp(changes, checked) {
    const no = ep.no; const sheet = epSheet();
    const { episode } = await HikaryApi.request('longformSave', { ep: no, ...changes, ...(checked && sheet?.revision && { revision: sheet.revision }) });
    const item = longforms.find(one => one.ep === no); if (item) item.sheet = episode;
    if (ep?.no === no && ep.page) ep.page.sheet = episode;
    renderLong(); renderDashboard(); renderCalendar();
    if ('videoLink' in changes || 'shortsLink' in changes) void loadLongforms().catch(() => {}); // v3.13.0: the server reads a new link's numbers
  }
  function renderInfo(sheet, drive) {
    const box = $('epInfo');
    const kv = (rows, key, value) => { const row = element('div', 'kv2'); row.append(element('small', '', key)); const v = element('div', 'v'); if (value instanceof Node) v.append(value); else v.append(element('span', value ? '' : 'dim', value || '—')); row.append(v); rows.append(row); };
    // ① 단계
    const stages = element('section', 'ep-sec'); const head = element('div', 'sec-head'); head.append(element('h2', '', '단계'), element('small', 'dim', '누르면 바로 저장돼요'));
    const pick = element('div', 'stage-pick'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', '단계');
    for (const stage of LONG_STAGES) {
      const on = stage === sheet?.stage;
      const chip = button(on ? `✓ ${stage}` : stage, () => { if (!on) void task(async () => { await saveEp({ stage }, false); renderEp(); toast(`${epName(ep.no)} 단계를 「${stage}」로 바꿨어요.`); }); }, `stage ${stageClass(stage)}${on ? ' on' : ''}`);
      chip.setAttribute('aria-pressed', on); pick.append(chip);
    }
    stages.append(head, pick);
    // ② 공개일 · 링크 · 메모
    const facts = element('section', 'ep-sec'); const fhead = element('div', 'sec-head'); fhead.append(element('h2', '', '공개 · 링크 · 메모'));
    if (ep.edit) facts.append(fhead, editForm());
    else {
      fhead.append(button('✎ 고치기', () => { ep.edit = { draft: editOf(sheet), base: editOf(sheet) }; renderEp(); }, 'btn sm white'));
      const factRows = element('div', 'info');
      kv(factRows, '공개일', sheet?.publishAt ? `${publishText(sheet.publishAt)}${dday(sheet.publishAt) ? ' · ' + dday(sheet.publishAt) : ''}` : '');
      // v3.13.0: under each link YouTube's public numbers (the list's copy is the newest — a link saved here is read by the list)
      const yt = freshLongs().find(one => one.ep === ep.no)?.youtube ?? ep.page?.youtube ?? null;
      const linkWith = (url, video) => { if (!https(url)) return ''; const box = element('div'); box.append(link(`▶ ${url.replace(/^https:\/\/(www\.)?/, '')}`, url)); const line = ytLine(video); if (line) box.append(line); return box; };
      kv(factRows, '본편', linkWith(sheet?.videoLink, yt?.video));
      kv(factRows, '쇼츠', linkWith(sheet?.shortsLink, yt?.shorts));
      if (yt?.video || yt?.shorts) kv(factRows, '유튜브 숫자', element('span', 'dim', `${shortDate((!longKept && longYoutube.at) || ep.page?.youtubeAt || '') || '—'} 읽음 · 6시간마다 다시 읽고, ↻는 바로`));
      kv(factRows, '메모', sheet?.memo ? element('div', 'memo', sheet.memo) : '');
      facts.append(fhead, factRows);
    }
    // the rest stays read only (썸네일: tools/register.mjs longform-thumb)
    const more = element('section', 'ep-sec'); more.append(element('h2', '', '그 밖'));
    const rows = element('div', 'info');
    const thumbBox = element('div', 'ep-thumb'); const item = { ep: ep.no, sheet };
    if (coverUrl(sheet?.thumbUrl) || youtubeId(sheet?.videoLink)) { thumbBox.append(longThumb(item, true)); if (coverUrl(sheet?.thumbUrl)) { const file = element('a', 'btn sm', '⤓ 원본'); file.href = coverAt(sheet.thumbUrl, `fl_attachment:${epName(ep.no)}_thumbnail`); file.download = ''; thumbBox.append(file); } }
    kv(rows, '썸네일', thumbBox.childElementCount ? thumbBox : '');
    kv(rows, '드라이브', drive?.folderUrl ? link(`${drive.name || epName(ep.no)} ↗`, drive.folderUrl) : '');
    kv(rows, '최종본 폴더', drive?.name ? `D:\\01.개인자료\\@SNS Contents\\@@말랑이스토리\\${drive.name}` : '');
    kv(rows, '고친 때', sheet?.updatedAt || '');
    more.append(rows);
    const nodes = [...(ep.no > LONG_BY_HAND && (ep.page || ep.upload) ? [uploadSection()] : []), stages, facts, more];
    if (!sheet) nodes.unshift(element('p', 'hint', `운영대장 「롱폼」 탭에 ${epName(ep.no)} 줄이 아직 없어요. 단계를 고르거나 「고치기」로 저장하면 줄이 생겨요.`));
    box.replaceChildren(...nodes);
  }
  // v3.19.0 (server 2.32.0 LongformUpload.js) 정보 › 유튜브: the EP's final files in Drive 「완료」, 「게시」 with a day and time, and how the
  // upload goes. Read only when the 정보 tab is open (it lists a Drive folder), and every 30 s while something goes up.
  const LONG_BY_HAND = 12; // EP01–12 went up in YouTube Studio (= server, tested)
  const LONG_PARTS = [['main', '본편'], ['shorts', '세로 쇼츠']];
  const LONG_DAYS = [2, 6], LONG_TIME = '08:00', LONG_LEAD = 60 * 60e3; // 화 · 토 08:00; the upload itself needs room (= server)
  const uploading = up => LONG_PARTS.some(([key]) => ['대기', '올리는 중'].includes(up?.parts[key].state));
  const uploadLeft = up => LONG_PARTS.filter(([key]) => ['', '오류'].includes(up.parts[key].state));
  let uploadTimer = 0;
  // The web can open before the new server is out: say so instead of the server's bare refusal ('' = the version is not known yet).
  const oldServer = () => { const [major, minor] = serverVersion.split('.').map(Number); return !!serverVersion && (major < 2 || major === 2 && minor < 32); };
  async function loadUpload() {
    clearTimeout(uploadTimer); const one = ep, was = uploading(one.upload);
    try { one.upload = await HikaryApi.request('longformUpload', { ep: one.no }); one.uploadError = ''; }
    catch (error) {
      one.uploadError = error.message || '드라이브 「완료」 폴더를 읽지 못했어요.';
      if (!serverVersion) await HikaryApi.request('status').then(useStatus).catch(() => {});
    }
    if (ep !== one) return;
    if (was && !uploading(one.upload)) return loadEp(false); // done: 단계 · 공개일 · 링크 · 썸네일 are in the ledger now
    if ($('epUpload')) $('epUpload').replaceWith(uploadSection(false));
    if (uploading(one.upload)) uploadTimer = setTimeout(() => { if (ep === one && view === 'longform' && ep.tab === 'info') void loadUpload(); }, 30e3);
  }
  function uploadSection(read = true) {
    if (read && !oldServer() && !(uploadTimer && uploading(ep.upload))) void loadUpload();
    const up = ep.upload, section = element('section', 'ep-sec'), box = element('div', 'up-box'); section.id = 'epUpload';
    const head = element('div', 'sec-head'); head.append(element('h2', '', '유튜브')); section.append(head, box);
    if (oldServer()) { box.append(element('p', 'hint', '서버를 새로 올리면 여기서 바로 게시할 수 있어요. 그때까지는 유튜브 스튜디오에서 올려 주세요.')); return section; }
    if (ep.uploadError) box.append(element('p', 'hint warn', ep.uploadError));
    if (!up) { if (!ep.uploadError) box.append(waitingBox('드라이브 「완료」 폴더를 읽는 중…')); return section; }
    const left = uploadLeft(up), lacking = left.length > 0 && up.checks.some(item => item.why);
    if (lacking) {
      box.append(element('p', 'up-say', '드라이브 「완료」 폴더에 빠진 것이 있어요'));
      for (const item of up.checks) { const line = element('div', `up-check ${item.why ? 'no' : 'ok'}`); line.append(element('b', '', item.what), element('small', '', item.why || item.note)); box.append(line); }
    } else for (const [key, name] of LONG_PARTS) box.append(uploadPart(up.parts[key], name));
    const foot = element('div', 'up-foot');
    if (uploading(up)) foot.append(element('small', '', '이 화면을 닫아도 돼요. PC가 꺼져 있어도 서버가 이어서 올려요.'));
    else if (!left.length) { if (LONG_PARTS.some(([key]) => up.parts[key].state === '예약됨')) foot.append(element('small', '', '스튜디오에서 할 일: 최종 화면 · 카드 · 앞 편 고정 댓글 · 공개 뒤 쇼츠 「관련 동영상」')); }
    else {
      const go = button(left.some(([key]) => up.parts[key].state === '오류') ? '다시 게시' : '게시', () => openLongPublish(), 'btn primary'); go.disabled = lacking || !up.connected;
      foot.append(element('small', '', !up.connected ? '말랑이 스토리 열쇠(스크립트 속성 YOUTUBE_MALANG)를 넣으면 게시할 수 있어요.' : lacking ? '다 올라오면 게시할 수 있어요.' : `영상 · 썸네일 · 글이 다 있어요 (${up.checkedAt.slice(11)} 확인)`), go);
    }
    if (foot.childElementCount) box.append(foot);
    return section;
  }
  function uploadPart(part, name) {
    const box = element('div', 'up-part'), head = element('div', 'up-h'); head.append(element('b', '', name));
    const when = part.at ? ` ${part.at.slice(5).replace('-', '.')}` : '';
    const chip = { 대기: ['chip doing', '차례 기다리는 중'], '올리는 중': ['chip doing', '올리는 중'], 예약됨: ['stage sched', `예약${when}`], 공개: ['stage done', '공개'], 오류: ['chip err', '오류'] }[part.state];
    if (chip) head.append(element('span', chip[0], chip[1])); else head.append(element('small', '', part.note));
    box.append(head, element('p', 'up-t', part.title.replaceAll('#', '#\u2060')));
    if (part.state === '올리는 중' || part.state === '대기') { box.append(progress(`${part.percent}%`, [part.percent, 100])); box.lastChild.lastChild.remove(); }
    if (part.error) box.append(element('p', part.state === '오류' ? 'up-err' : 'up-note', part.error));
    if (['', '오류'].includes(part.state)) {
      const more = element('details', 'up-more'); more.append(element('summary', '', '설명 · 태그 보기'), element('div', 'up-d', part.description), element('p', 'up-tags', `태그 ${part.tags.length}개 — ${part.tags.join(', ')}`)); box.append(more);
    }
    if (part.id) box.append(link(part.state === '공개' ? '유튜브에서 보기 ↗' : '스튜디오에서 열기 ↗', part.state === '공개' ? `https://youtu.be/${part.id}` : `https://studio.youtube.com/video/${part.id}/edit`, 'up-link'));
    return box;
  }
  // The day it opens on: the time the other part has → 공개일 in the ledger → the next 화 · 토 08:00 after the last EP with a day.
  function longDefault(up, publishAt) {
    const soonest = Date.now() + LONG_LEAD, on = text => text && new Date(`${text.slice(0, 10)}T${text.slice(11, 16) || LONG_TIME}`);
    const other = on(LONG_PARTS.map(([key]) => up.parts[key]).find(part => part.state === '예약됨')?.at); if (other > soonest) return [other, '먼저 예약된 것과 같은 시각이에요'];
    const own = on(publishAt); if (own > soonest) return [own, `적어 둔 공개일 ${publishText(publishAt)}로 골라 뒀어요`];
    const at = on([up.last.slice(0, 10), today()].sort().at(-1)); // up.last from the server: the list may still be loading (13 s cold)
    do at.setDate(at.getDate() + 1); while (!LONG_DAYS.includes(at.getDay()) || at <= soonest);
    return [at, `앞 편 다음 ${DOW[at.getDay()]}요일 ${LONG_TIME}로 골라 뒀어요`];
  }
  function openLongPublish() {
    const up = ep.upload, [at, why] = longDefault(up, epSheet()?.publishAt), dialog = $('longPublishDialog');
    $('longPublishFor').textContent = `${epName(ep.no)} · 말랑이 스토리`; $('longPublishPlan').textContent = why; $('longPublishCode').value = '';
    $('longPublishDate').value = at.toLocaleDateString('sv-SE'); $('longPublishTime').value = at.toTimeString().slice(0, 5);
    $('longPublishParts').replaceChildren(...LONG_PARTS.map(([key, name]) => {
      const part = up.parts[key], open = ['', '오류'].includes(part.state), place = element('label', `place${open ? '' : ' off'}`), box = element('input'); Object.assign(box, { type: 'checkbox', value: key, checked: open, disabled: !open });
      place.append(box, element('span', '', name), element('small', '', open ? part.note : `${part.state} ${part.at}`)); return place;
    }));
    dialog.showModal(); dialog.querySelector('.dialog-body').scrollTop = 0;
  }
  $('longPublishClose').onclick = $('longPublishCancel').onclick = () => $('longPublishDialog').close();
  $('longPublishForm').onsubmit = event => {
    event.preventDefault();
    const at = `${$('longPublishDate').value} ${$('longPublishTime').value}`, parts = [...$('longPublishParts').querySelectorAll('input:checked')].map(box => box.value);
    if (!parts.length) { alert('올릴 것을 골라 주세요.'); return; }
    if (!(new Date(at.replace(' ', 'T')) > Date.now() + LONG_LEAD)) { alert('올리는 데 시간이 걸려서, 지금부터 1시간 뒤 이후로 골라 주세요.'); return; }
    void task(async () => {
      ep.upload = await HikaryApi.request('longformPublish', { ep: ep.no, at, parts, code: $('longPublishCode').value });
      $('longPublishCode').value = ''; $('longPublishDialog').close(); $('epUpload').replaceWith(uploadSection(false)); toast(`${epName(ep.no)} 게시를 맡겼어요. 10분 안에 올리기 시작해요.`);
      uploadTimer = setTimeout(() => void loadUpload(), 30e3);
    });
  };
  function editForm() {
    const draft = ep.edit.draft; const form = element('form', 'ep-edit'); form.noValidate = true;
    const field = (label, input, extra) => { const box = element('label', 'ef'); box.append(element('span', 'el', label), input); if (extra) box.append(extra); return box; };
    const input = (type, value, props = {}) => Object.assign(element('input'), { type, value, autocomplete: 'off', ...props });
    const date = input('date', draft.date, { ariaLabel: '공개 날짜' }); const time = input('time', draft.time, { step: 300, ariaLabel: '공개 시각' });
    date.oninput = () => { draft.date = date.value; if (draft.date && !draft.time) time.value = draft.time = '08:00'; }; // 공개는 오전 8시 (CLAUDE.md §9)
    time.oninput = () => { draft.time = time.value; };
    const clear = button('공개일 지우기', () => { draft.date = draft.time = ''; date.value = time.value = ''; }, 'btn sm ef-clear');
    const when = element('div', 'grid2 keep'); when.append(field('공개 날짜', date), field('시각', time));
    const errors = {};
    const url = (key, label, example) => {
      const box = input('url', draft[key], { inputMode: 'url', spellcheck: false, placeholder: example }); const err = element('small', 'err');
      const check = () => { const bad = !!box.value.trim() && !YOUTUBE_LINK.test(box.value.trim()); errors[key] = bad; err.textContent = bad ? '유튜브 주소만 넣을 수 있어요 (https://youtu.be/… · youtube.com/…)' : ''; box.classList.toggle('bad', bad); };
      box.oninput = () => { draft[key] = box.value; check(); }; check(); return field(label, box, err);
    };
    const memo = Object.assign(element('textarea'), { value: draft.memo, rows: 3, maxLength: 2000, placeholder: '예: 세로 쇼츠도 같은 시각' }); memo.oninput = () => { draft.memo = memo.value; };
    const acts = element('div', 'ef-acts');
    const cancel = button('취소', () => { if (!epDirty() || confirm('고친 내용을 저장하지 않고 닫을까요?')) { ep.edit = null; renderEp(); } }, 'btn');
    const save = Object.assign(element('button', 'btn primary', '저장'), { type: 'submit' }); acts.append(cancel, save);
    form.onsubmit = event => {
      event.preventDefault();
      if (Object.values(errors).some(Boolean)) { notice('본편 · 쇼츠 링크는 유튜브 주소만 받아요.', true); return; }
      const changes = epChanges(ep.edit, epSheet());
      if (!Object.keys(changes).length) { ep.edit = null; renderEp(); toast('바뀐 것이 없어요.'); return; }
      void task(async () => {
        try { await saveEp(changes, true); }
        catch (error) {
          if (!/다른 곳에서 이 편이 바뀌었어요/.test(error.message)) throw error;
          await loadEp(true);
          throw new Error('그사이 다른 곳에서 이 편이 바뀌어서 최신 내용을 다시 읽었어요. 내가 고친 칸은 그대로 두었으니 확인하고 다시 「저장」해 주세요.');
        }
        ep.edit = null; renderEp(); toast(`${epName(ep.no)} 정보를 저장했어요.`);
      });
    };
    form.append(when, clear, url('videoLink', '본편 링크', 'https://youtu.be/…'), url('shortsLink', '쇼츠 링크', 'https://youtube.com/shorts/…'), field('메모', memo), acts);
    return form;
  }

  // ── frame: views by hash, ☰ (drawer on a phone, hide the menu on a wide screen), profile menu.
  const VIEWS = ['dashboard', 'content', 'find', 'study', 'settings', 'longform'];
  function go(next) {
    // v3.12.0: #longform = 콘텐츠 on the 롱폼 tab · #longform/3 (/files · /info) = that episode's page (the menu stays on 콘텐츠).
    const epRoute = /^longform(?:\/(\d{1,3})(?:\/(talk|files|info))?)?$/.exec(next || '');
    if (epRoute && !epRoute[1]) { setCtab('long'); next = 'content'; }
    view = epRoute?.[1] ? 'longform' : VIEWS.includes(next) && next !== 'longform' ? next : next === 'finder' ? 'find' : 'dashboard'; // #finder from v2 bookmarks
    const moved = $(view + 'View').hidden; // the menu asked for is not the one on screen
    for (const name of VIEWS) $(name + 'View').hidden = name !== view;
    if (moved && !busy) notice('');
    if (moved) void refreshQuietly();
    for (const node of document.querySelectorAll('[data-view]')) node.classList.toggle('on', node.dataset.view === (view === 'longform' ? 'content' : view));
    const hash = view === 'longform' ? `#longform/${Number(epRoute[1])}${epRoute[2] && epRoute[2] !== 'talk' ? '/' + epRoute[2] : ''}` : '#' + view;
    if (location.hash !== hash) history.replaceState(null, '', hash);
    if (view === 'longform') openEp(Number(epRoute[1]), epRoute[2] || 'talk');
    closeDrawer(); $('accountMenu').hidden = true; closeExample(); // v3.10.0: the profile menu's 「설정」 is a link inside it · v3.11.1: no example left playing behind
    if (view === 'find' && !busy && HikaryApi.hasSession()) HikaryApi.request('status').then(useStatus).catch(() => {}); // the hourly count frees up over time
    if (view === 'settings') { renderSettings(); if (HikaryApi.hasSession()) HikaryApi.request('status').then(useStatus).catch(() => {}); } // v3.10.0: the latest saved settings
  }
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  const narrow = () => matchMedia('(max-width:860px)').matches;
  function closeDrawer() { document.body.classList.remove('drawer'); $('scrim').hidden = true; }
  $('menuButton').onclick = () => {
    if (!narrow()) { document.body.classList.toggle('noside'); return; }
    const open = !document.body.classList.contains('drawer'); document.body.classList.toggle('drawer', open); $('scrim').hidden = !open;
  };
  $('scrim').onclick = closeDrawer;
  $('accountButton').onclick = () => { const open = $('accountMenu').hidden; $('accountMenu').hidden = !open; $('accountButton').setAttribute('aria-expanded', open); };
  document.addEventListener('click', event => { if (!event.target.closest('.account')) { $('accountMenu').hidden = true; $('accountButton').setAttribute('aria-expanded', false); } });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { $('accountMenu').hidden = true; closeDrawer(); } });

  // ── v2.9.0 login (server 2.7.0). Every call needs the session, so without one the page shows only the login screen.
  function showLogin(message = '', error = true) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    $('accountMenu').hidden = true; notice('');
    $('loginMessage').hidden = !message; $('loginMessage').textContent = message; $('loginMessage').classList.toggle('info', !error);
    $('loginView').hidden = false; document.body.classList.add('locked');
    setTimeout(() => $($('loginId').value ? 'loginPassword' : 'loginId').focus(), 0);
  }
  // A request refused for the session (logged out elsewhere, 90 days unused) lands here from HikaryApi.
  window.addEventListener('hikary-login', () => { if ($('loginView').hidden) showLogin('로그인이 끝났어요. 다시 로그인해주세요.'); });
  async function start() {
    // v3.12.0: the long-form list is the slowest call (it reads the Drive), so it starts first and runs beside the rest (2026-12-02).
    // v3.20.0: before 「status」 too, and the list this browser kept is on screen until it answers.
    void loadLongforms().catch(() => {});
    try { const status = await HikaryApi.request('status'); $('connectionState').textContent = `연결됨 · 서버 ${status.version}`; $('connectionState').classList.add('ok'); useStatus(status); }
    catch (error) { if (error.auth) return; $('connectionState').textContent = '서버 연결 실패'; throw error; }
    await load(); await loadRequests().catch(() => {}); await loadStudies().catch(() => {}); notice('');
    void loadReport(); // fills the Coupang cards when it comes back; the page does not wait for it
    if (view === 'longform' && ep && !ep.page && !ep.loading) void loadEp(false); // an episode link opened before logging in
  }
  $('loginForm').onsubmit = event => {
    event.preventDefault();
    void task(async () => {
      try { await HikaryApi.login($('loginId').value.trim(), $('loginPassword').value, $('loginKeep').checked); }
      catch (error) { $('loginMessage').hidden = false; $('loginMessage').classList.remove('info'); $('loginMessage').textContent = error.message; return; }
      $('loginPassword').value = ''; $('loginView').hidden = true; document.body.classList.remove('locked');
      await start();
    });
  };
  function signOut(all) {
    $('accountMenu').hidden = true;
    if (all && !confirm('휴대폰·다른 PC에 남은 로그인도 모두 끝낼까요?')) return;
    void task(async () => {
      try { await HikaryApi.logout(all); }
      finally { rows = []; requests = []; studies = []; longforms = []; longLoaded = longKept = false; longLoadError = ''; ep = null; render(); showLogin(all ? '모든 기기에서 로그아웃했어요.' : '로그아웃했어요.', false); }
    });
  }
  $('logoutHere').onclick = () => signOut(false);
  $('logoutAll').onclick = () => signOut(true);

  setCtab(ctab);
  go(location.hash.slice(1));
  setMode(mode);
  if (HikaryApi.hasSession()) void task(start); else showLogin();
})();
