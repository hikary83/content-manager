// Local preview of docs/ with an in-memory ledger instead of the real Apps Script. Never touches the real sheet.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
const root = resolve('docs');
let revision = 0;
const PLACES = ['youtube', 'instagram', 'carousel', 'tiktok'];
const THUMB = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAABAAAAAQBPJcTWAAABt0lEQVR4nNWXa46DMAyEnTCFY+w59kR7/9+FsgqvAnkUFhLPjuSqICHZjOcDzNf3T989n7KudnfsilVAU4uxJl3GDEP0fS9sAupGjLFeyf6ctcMQr66Tf+GATHd+X8NKta2wCKjrVYMBB2y4XE6EYKWAptk1NzkQuPvrkjkXrxeTA2bTYCrYYle5UFwpeA7EQhwM+ZSLyQ0eB+wU4jOlhFpsKPThrjOiFt5zYI/SZA70UYvBgQRp/PNcqMXiQKCBmTR+8aAWMYzGHeBCLcYQn3SACLV4h/ikAySoRep1OtggGWoRe51OFhFq8emDZmmQFLUYKXRwBQhRi/fLXMSBIyhVRC1Sz4FtA5yoxTBAooltA3yohfupgLgDRyijiFrMf2xVefYfWQFt1GJ94C5aMnHCdk3UInSyejwCDXCiFjFrrMuF1wAfapHaL3eRW6njDZRHLVIDjFNMuSBFLeSgWFELOSFG1OLMAIyohfxRLKiFXBADaiEXpY1aXB1AG7WQG6WBWsjNKo1aSAaVRC0ko0qgFpJZuVELKaCcqEWJAXKiFlJYd6MWoqA7UQtR0l2ohdYAs66i9hcf/9Rp2k/JHAAAAABJRU5ErkJggg==';
const row = (fields) => ({ id: randomUUID(), category: '생활', sourceUrl: 'https://www.coupang.com/vp/products/1', affiliateUrl: '', script: '대본', carouselScript: '', inpockNo: '', inpockTitle: '', kittyKeyword: '', kittyDm: '', inpockImage: '', youtube: '', instagram: '', tiktok: '', notes: '', format: '', ...Object.fromEntries(PLACES.flatMap(p => [[p + 'Status', '미업로드'], [p + 'Date', ''], [p + 'Link', '']])), createdAt: '2026-11-05', revision: 'r' + (++revision), ...fields });
const done = (p, date) => ({ [p + 'Status']: '업로드완료', [p + 'Date']: date, [p + 'Link']: `https://example.com/${p}` });
const rows = [
  row({ productName: '씨라이프 코엑스 아쿠아리움 입장권', category: '여행', sourceUrl: 'https://trip.coupang.com/tp/products/30000011240405', affiliateUrl: 'https://link.coupang.com/a/example', createdAt: '2026-11-09', inpockNo: '252', inpockTitle: 'No.252 코엑스 아쿠아리움 입장권', coverUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
    script: '0.15–3.7 주말에 아이랑 어디 가지? 코엑스 아쿠아리움!\n3.85–6.3 쿠팡 구매자 후기, 요약해 봤어요.', carouselScript: '1장: 주말에 아이랑 어디 가지?\n2장: 베스트 후기 4개 중 3개',
    youtube: '제목: 주말에 아이랑 갈 곳, 여기 어디게? #아이와가볼만한곳 #서울나들이 #주말나들이\n\n이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.\n\n주말에 아이랑 어디 가지?', instagram: '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.\n\n주말에 아이랑 어디 가지? 🐠', tiktok: '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.', kittyKeyword: '어디', kittyDm: '정답은 씨라이프 코엑스 아쿠아리움이에요! 🐠\n입장권은 여기서 볼 수 있어요 👇\nhttps://link.coupang.com/a/example\n\n이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.', inpockImage: THUMB,
    metrics: JSON.stringify({ instagram: { views: 166, reactions: 4, comments: 0, shares: 0, saves: 0, reach: 158, averageTimeWatched: 2.82 }, at: { instagram: '2026-11-12 15:14' } }),
    notes: "키티챗 키워드 '어디'\n\n작업 폴더: D:\\Codex\\shopping-shorts\\contents\\261106_코엑스아쿠아리움\\quiz\n최종본: D:\\01.개인자료\\@SNS Contents\\252_20261106_코엑스아쿠아리움", ...done('instagram', '2026-11-10 19:30'),
    // v2.8.0 「게시」: a hosted video, one place scheduled and one failed
    videoUrl: 'https://res.cloudinary.com/demo/video/upload/dog.mp4', videoDate: '2026-11-10 17:00' /* v3.9.0: Cloudinary's public demo video, so the ✎ cover ▶ plays */, youtubeStatus: '예약됨', youtubeDate: '2026-11-12 18:00', youtubePostId: 'mock1', tiktokStatus: '오류', publishError: 'TikTok: Buffer 게시 실패 — 예시 오류 문구' }),
  row({ productName: '접이식 실리콘 밀폐용기 4종 세트', createdAt: '2026-11-04', inpockNo: '251', inpockLinkedAt: '2026-11-04', kittyLinkedAt: '2026-11-05', script: '훅: 냉장고 문 열 때마다 쏟아지죠?\n장점: 접으면 얇아져요', youtube: '냉장고 정리 꿀템 #shorts', ...done('youtube', '2026-11-04'), ...done('instagram', '2026-11-05'), ...done('carousel', '2026-11-05'), ...done('tiktok', '2026-11-06'),
    // v3.6.0 mock: Buffer's numbers as the server 2.15.0 stores them (TikTok's reach is always 0, so the web hides it)
    metrics: JSON.stringify({ youtube: { views: 284, reactions: 1, comments: 0 }, instagram: { views: 111, reactions: 3, comments: 0, shares: 0, saves: 0, reach: 104, averageTimeWatched: 3.23 }, tiktok: { views: 31, reactions: 1, comments: 0, shares: 0, reach: 0, averageTimeWatched: 3.02 }, at: { youtube: '2026-11-12 15:01', instagram: '2026-11-12 15:14', tiktok: '2026-11-12 14:20' } }) }),
  // v3.9.1 mock: registered after 252 and 251 but with a larger No. — the 콘텐츠 list puts it first (No. order, not registration order)
  row({ productName: '나중에 등록한 예시 상품 (목업)', category: '여행', createdAt: '2026-11-10', inpockNo: '253', script: '대본' }),
  row({ productName: '제주 오션뷰 호텔 1박 패키지', category: '여행', sourceUrl: 'https://trip.coupang.com/tp/products/2', createdAt: '2026-11-03', script: '제주 바다가 보이는 객실', tiktokStatus: '보류', instagramType: '캐러셀', videoUrl: 'https://res.cloudinary.com/demo/video/upload/v1/hikary/example2.mp4', videoDate: '2026-11-11 09:00' }),
  row({ productName: '무선 미니 청소기 (v2.2.0 전 형식)', category: '가전·디지털', sourceUrl: 'https://www.coupang.com/vp/products/3', format: '캐러셀', createdAt: '2026-11-02', script: '책상 위 먼지, 손바닥 청소기로' })
];
// v3.8.1 mock: older example products so the 콘텐츠 list has two pages (25 rows, 20 a page).
rows.push(...Array.from({ length: 21 }, (_, i) => row({ productName: `예전 예시 상품 ${i + 1} (목업)`, inpockNo: String(250 - i), createdAt: `2026-10-${String(30 - i).padStart(2, '0')}`,
  ...(i % 3 ? done('youtube', `2026-10-${String(30 - i).padStart(2, '0')} 07:55`) : {}), ...(i % 3 === 1 ? done('tiktok', `2026-10-${String(30 - i).padStart(2, '0')} 07:55`) : {}) })));
// v3.14.0 「예정일」 mock: products made in one batch around today — posted, scheduled and planned (planDate), so the list,
// the week calendar, 「게시」 and 할 일 show every case: 281 is past its day, 282 is tomorrow, 283 · 284 share a day, 286 has no plan.
// v3.15.0 정렬: 288 is scheduled before 287's 예정일, so No. order and date order differ (like the real 286 · 287 on 2026-12-04).
// The first row was registered last without a No. or a date — 등록순 (the default) keeps it on top, No. · 날짜 순 put it at the bottom.
const rel = (n, time) => `${new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE')}${time ? ' ' + time : ''}`;
const batch = (no, look, fields) => row({ productName: `예시 숙소 ${no} (목업)`, category: '여행', inpockNo: String(no), createdAt: rel(-4), coverUrl: `https://res.cloudinary.com/demo/image/upload/${look}sample.jpg`,
  videoUrl: 'https://res.cloudinary.com/demo/video/upload/dog.mp4', videoDate: rel(-4, '20:00'), ...fields });
const all3 = (status, date) => Object.fromEntries(['youtube', 'instagram', 'tiktok'].flatMap(p => [[p + 'Status', status], [p + 'Date', date], ...(status === '업로드완료' ? [[p + 'Link', `https://example.com/${p}`]] : [])]));
rows.unshift(
  row({ productName: '새로 등록한 생활템 (No. 미정 · 목업)', createdAt: rel(0) }),
  batch(288, 'a_vflip/', all3('예약됨', rel(7, '07:55'))), batch(287, 'e_grayscale/', { planDate: rel(10) }),
  batch(286, 'a_hflip/'), batch(285, 'e_sepia/', { planDate: rel(5), videoUrl: '', videoDate: '' }), batch(284, 'e_grayscale/', { planDate: rel(2) }), batch(283, '', { planDate: rel(2) }),
  batch(282, 'a_vflip/', { planDate: rel(1) }), batch(281, 'e_sepia/', { planDate: rel(-1) }),
  // v3.18.0 mock (server 2.31.0): 280's YouTube upload is being tried again (할 일 says so), 279's went out without its thumbnail (✎ says why)
  batch(280, '', { ...all3('예약됨', rel(0, '07:55')), youtubePostId: 'upload', publishError: 'YouTube: 유튜브에 연결하지 못했어요. 10분 뒤에 다시 올려요.' }), batch(279, 'e_grayscale/', { ...all3('업로드완료', rel(-2, '07:55')), publishError: 'YouTube: 썸네일을 못 넣었어요 (예약은 그대로예요) — 유튜브 오류: 예시 문구.' }), batch(278, 'a_hflip/', all3('업로드완료', rel(-3, '07:55'))));
// Fake product finder: same rolling 20-calls-an-hour budget and 6-hour reuse as backend/Coupang.js, no real Coupang call.
const CATEGORIES = [[1025, '국내여행'], [1026, '해외여행'], [1012, '식품'], [1014, '생활용품'], [1016, '가전디지털']];
const calls = []; const saved = new Map();
const usage = () => { const now = Date.now(); while (calls.length && calls[0] <= now - 3600000) calls.shift(); return { limit: 20, used: calls.length, remaining: 20 - calls.length, ...(calls.length ? { nextAt: new Date(calls[0] + 3600000).toISOString() } : {}) }; };
const swatch = (hue) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="hsl(${hue} 70% 82%)"/><circle cx="5" cy="5" r="3" fill="hsl(${hue} 60% 55%)"/></svg>`);
function products({ source, categoryId, keyword }) {
  const name = source === 'goldbox' ? '오늘의 특가 (골드박스)' : source === 'search' ? `「${keyword}」 검색` : `${(CATEGORIES.find(([id]) => id === categoryId) || [0, '?'])[1]} 베스트`;
  if (source === 'search' && !(keyword?.length >= 2)) throw new Error('검색어는 2~50자로 입력해주세요.');
  const key = JSON.stringify([source, categoryId, keyword]);
  if (saved.has(key)) return { ...saved.get(key), fromCache: true, usage: usage() };
  if (usage().remaining <= 0) throw new Error('한 시간 쿠팡 API 횟수(20회)를 다 썼어요. 저장된 결과는 계속 볼 수 있어요.');
  calls.push(Date.now());
  const count = source === 'search' ? 10 : 12;
  const result = { label: name, fetchedAt: new Date().toISOString(), products: Array.from({ length: count }, (_, i) => ({ productId: String(9000000 + i), productName: `${name.replace(/ 베스트| \(골드박스\)/, '')} 예시 상품 ${i + 1}${i % 3 ? '' : ' — 상품명이 길면 두 줄까지만 보이고 나머지는 말줄임으로 잘립니다'}`, productPrice: (i + 1) * 7900, productImage: i === 4 ? '' : swatch(i * 37), productUrl: 'https://link.coupang.com/re/AFFSDP?example=' + i, categoryName: name, isRocket: i % 2 === 0, isFreeShipping: true })) };
  saved.set(key, result); return { ...result, fromCache: false, usage: usage() };
}
// v3.10.0 mock 「설정」 (server 2.22.0): starts with nothing saved, like a fresh ledger — templates.js's default, 릴스, 07:55.
const settingValues = {}; let settingRevision = 0;
// v2.7.0 mock: the Partners link (counts like a product call, kept for reuse) and the sheet tab 「요청」.
const requests = [{ id: 'mock-request-1', requestedAt: '2026-11-11 10:20', status: '대기', productName: '예시 요청 상품 (목업)', sourceUrl: 'https://www.coupang.com/vp/products/123', affiliateUrl: 'https://link.coupang.com/a/mockreq', note: '사우나 장면 꼭 넣어줘', from: '소재 찾기 · 오늘의 특가', template: 'photo', instagramType: '캐러셀' },
  // v3.9.0 mock: a request with Lumi's draft (Cloudinary's public demo video and image stand in) — shown first
  { id: 'mock-request-draft', requestedAt: '2026-11-17 13:05', status: '진행', productName: '예시 숙소 (초안 도착 · 목업)', sourceUrl: 'https://trip.coupang.com/tp/products/2', affiliateUrl: '', note: '노천탕 먼저 보여 줘', from: '소재 찾기 · 주소로 만들기', template: 'vivid', instagramType: '릴스', draftUrl: 'https://res.cloudinary.com/demo/video/upload/dog.mp4', draftCover: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', draftAt: '2026-11-17 14:20' }];
function makeLink({ url }) {
  if (!/^https:\/\/((www|m|trip)\.)?coupang\.com\/\S*$/i.test(url || '')) throw new Error('쿠팡 상품 주소(https://www.coupang.com/… 또는 https://trip.coupang.com/…)를 넣어주세요.');
  const key = 'link:' + url;
  if (saved.has(key)) return { ...saved.get(key), fromCache: true, usage: usage() };
  if (usage().remaining <= 0) throw new Error('한 시간 쿠팡 API 횟수(20회)를 다 썼어요. 저장된 결과는 계속 볼 수 있어요.');
  calls.push(Date.now());
  const result = { url, shortenUrl: 'https://link.coupang.com/a/mock' + saved.size, landingUrl: 'https://www.coupang.com/vp/products/1?lptag=AFFSDP', fetchedAt: new Date().toISOString() };
  saved.set(key, result); return { ...result, fromCache: false, usage: usage() };
}
// v3.7.0 mock 「스터디」 (server 2.16.0 Study.js): example links and example analysis text (not real reviews), numbered S1…
// v3.8.0 (server 2.17.0): 말머리 on most rows; S38 is a 다시 요청 (검토요청 with the old analysis still there).
// v3.8.1: 36 older links first (S1–S36) so the list has three pages (45 rows, 20 a page).
// v3.8.3 (server 2.18.0): one row per state — S37 반영 · S39 보류 · S41 결정 대기 · S43 일부반영 (결정 lines) · old ones 보류/제외.
const stamp = ms => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
const ago = (days, hm) => `${new Date(Date.now() - days * 864e5).toLocaleDateString('sv-SE')} ${hm}`;
const platformOf = url => { const host = new URL(url).hostname; return /(^|\.)instagram\.com$/.test(host) ? '인스타' : /(^|\.)(youtube\.com|youtu\.be)$/.test(host) ? '유튜브' : /(^|\.)tiktok\.com$/.test(host) ? '틱톡' : '기타'; };
const studyKey = url => { const u = new URL(url); for (const key of [...u.searchParams.keys()]) if (/^(igsh|igshid|si|feature|utm_.*)$/i.test(key)) u.searchParams.delete(key); return u.hostname.replace(/^(www|m)\./, '') + u.pathname.replace(/\/+$/, '') + u.search; };
let studyNo = 0; const studySlack = { slack: true, syncedAt: stamp(Date.now() - 4 * 60e3), syncError: '' }; let slackNew = true;
const study = f => ({ id: randomUUID(), no: String(++studyNo), savedAt: ago(1, '09:00'), url: '', platform: '', memo: '', from: '슬랙', status: '저장', askedAt: '', result: '', direction: '', decision: '', reviewedAt: '', slackTs: '', topic: '', ...f });
const studies = [
  ...Array.from({ length: 36 }, (_, i) => study({ savedAt: ago(60 - i, '21:00'), url: `https://www.instagram.com/reel/MOCKold${i + 1}/`, memo: `예전에 모아 둔 릴스 ${i + 1}`, from: '카톡',
    topic: ['콘텐츠', '도구', '운영', '기타', ''][i % 5], ...(i % 6 ? {} : { status: i % 12 ? '제외' : '보류', askedAt: ago(30, '09:00'), reviewedAt: ago(29, '15:00'), result: `예전 릴스 ${i + 1} — 예시 분석`, direction: '① 예시 개선 방향',
      decision: i % 12 ? '① 제외 — 우리 숙소 영상과 결이 달라요' : '① 보류 — 생생 결과를 보고 다시' }) })),
  study({ savedAt: ago(16, '22:10'), url: 'https://www.instagram.com/reel/MOCKkakao6/', memo: '자막 한 줄짜리 릴스', from: '카톡', topic: '콘텐츠', status: '반영', askedAt: ago(5, '09:00'), reviewedAt: ago(4, '15:00'),
    result: '자막을 한 줄로만 두고 장면마다 자리를 바꾸는 릴스\n· 같은 모양이 되풀이되지 않아 끝까지 보게 돼요', direction: '① 투어 템플릿 자막을 장면마다 다른 자리·등장 방식으로', decision: '① 반영 — 투어 템플릿 자막 (2026-11-12)' }),
  study({ savedAt: ago(9, '23:02'), url: 'https://www.instagram.com/reel/MOCKkakao3/', memo: '카톡에 모아 둔 것 — 한옥 숙소 컷 구성', from: '카톡', topic: '도구', status: '검토요청', askedAt: ago(0, '09:30'), reviewedAt: ago(3, '15:00'),
    result: '한옥 숙소를 마당 → 대청 → 방 순서로 걸어 들어가는 릴스\n· 문을 지날 때마다 장면이 바뀌어 길을 따라가는 느낌이에요', direction: '투어 템플릿 순서를 바깥 → 안으로 맞춰요' }),
  study({ savedAt: ago(6, '18:30'), url: 'https://www.tiktok.com/@mock.account/video/7400000000000000007', memo: 'AI로 사람이 걸어 다니는 숙소 영상', from: '웹', topic: '도구', status: '보류', askedAt: ago(5, '09:00'), reviewedAt: ago(4, '15:00'),
    result: 'AI로 만든 사람이 숙소를 걸어 다니는 영상\n· 사람이 나오는 AI 장면은 공정위 「가상인물」 표시 규정에 걸릴 수 있어요', direction: '① 사람이 걸어 다니는 AI 장면\n② 사람 없는 2.5D로 공간감', decision: '① 보류 — 「가상인물」 표시 규정: 원문을 확인한 뒤 다시\n② 제외 — 사람 나오는 AI 장면은 당분간 안 써요' }),
  study({ savedAt: ago(2, '19:15'), url: 'https://www.youtube.com/watch?v=MOCKlong05', memo: '게시 시간대별 조회수를 비교한 영상', topic: '운영', slackTs: '1794300000.000400' }),
  study({ savedAt: ago(1, '21:40'), url: 'https://youtube.com/shorts/MOCKshort02?si=xyz', memo: '숫자 대신 「몇 명까지」로 끝나는 쇼츠', from: '웹', topic: '콘텐츠', status: '검토완료', askedAt: ago(1, '22:00'), reviewedAt: ago(0, '11:05'),
    result: '가격을 말하지 않고 조건(인원·거리)만 말하는 숙소 쇼츠\n· 조건 한 줄이 장면마다 크게 — 우리 투어 템플릿의 조건 줄과 같은 생각이에요\n· 마지막에 「몇 명이서 가요?」를 물어 댓글을 끌어내요', direction: '끝 부탁 앞에 「몇 명이서 가요?」 같은 질문을 한 번 시험해요 — 댓글 수를 지표로 봐요' }),
  study({ savedAt: ago(0, '07:51'), url: 'https://www.tiktok.com/@mock.account/video/7400000000000000001', memo: '전환이 박자에 딱 맞음', status: '검토요청', askedAt: ago(0, '09:30'), slackTs: '1794490000.000200' }),
  study({ savedAt: ago(0, '08:12'), url: 'https://www.instagram.com/reel/MOCKreel01/?igsh=abc', memo: '첫 장면에서 바로 멈춰졌던 숙소 릴스', topic: '콘텐츠', status: '검토완료', askedAt: ago(0, '09:30'), reviewedAt: ago(0, '11:05'), slackTs: '1794500000.000100',
    result: '숙소 소개 릴스 — 0초부터 큰 질문 한 줄로 멈추게 해요\n· 0초: 화면 가득 객실 사진 + 질문 글자 (우리 「첫 3초 규칙」과 같아요)\n· 컷 길이 1~1.5초, 방마다 한 컷 — 투어 템플릿(2.7초)보다 빨라요\n· 끝: 「저장해 두고 주말에 가 보세요」로 저장을 부탁해요',
    direction: '① 투어 템플릿 컷을 2초 안팎으로 줄인 버전을 한 번 만들어 「계속 시청함」을 비교해요\n② 끝 부탁에 「저장」 문구를 넣어 보고, Buffer 지표의 저장 수로 확인해요\n③ 0초 첫 장면은 따뜻한 물로',
    decision: '① 반영 — 생생 컷 2.6초 (v3.8.2, 2026-11-16)\n② 제외 — 「저장」 부탁: 끝 부탁은 「아무 댓글」로 정했어요\n③ 반영 — 생생 첫 컷 따뜻한 물\n두 번째 생생 영상의 「계속 시청함」을 보고 ①을 다시 봐요.', status: '일부반영' }),
  study({ savedAt: ago(0, '10:02'), url: 'https://brunch.co.kr/@mock/123', memo: '릴스 첫 3초 이야기 — 글', from: '웹', topic: '기타' }),
  study({ savedAt: ago(0, '12:20'), url: 'https://www.instagram.com/reel/MOCKreel04/', memo: '', slackTs: '1794510000.000300' })
].map(item => ({ ...item, platform: platformOf(item.url) }));
function studyAct(action, payload) {
  if (action === 'studies') return { studies: [...studies].reverse(), ...studySlack };
  if (action === 'studyAdd') {
    let added = 0;
    for (const item of payload.items || []) {
      if (!/^https?:\/\/[^\s/?#]+\.\S+$/i.test(item.url || '')) throw new Error('http(s)://로 시작하는 링크를 넣어주세요.');
      if (studies.some(s => studyKey(s.url) === studyKey(item.url))) continue;
      studies.push(study({ url: item.url, platform: platformOf(item.url), memo: item.memo || '', from: payload.from === '카톡' ? '카톡' : '웹', savedAt: stamp(Date.now()) })); added++;
    }
    return { added, duplicates: (payload.items || []).length - added };
  }
  if (action === 'studyUpdate') {
    const found = (payload.ids || []).map(ref => { const item = studies.find(s => s.id === ref || 'S' + s.no === ref); if (!item) throw new Error(`스터디 ${ref}을(를) 찾지 못했어요. 새로고침해주세요.`); return item; });
    if (payload.delete) { for (const item of found) studies.splice(studies.indexOf(item), 1); return { deleted: found.length }; }
    for (const item of found) {
      if (payload.memo !== undefined) item.memo = payload.memo;
      if (payload.topic !== undefined) { if (payload.topic && !['콘텐츠', '도구', '운영', '기타'].includes(payload.topic)) throw new Error('말머리는 콘텐츠·도구·운영·기타 중 하나이거나 비워 두세요.'); item.topic = payload.topic; }
      if (payload.status) { if (payload.status === '검토요청' && item.status !== '검토요청') item.askedAt = stamp(Date.now()); if (payload.status === '저장') item.askedAt = ''; item.status = payload.status; }
    }
    return { studies: found };
  }
  if (action === 'studySync') { // the first press brings one link 「just shared from the phone」
    studySlack.syncedAt = stamp(Date.now());
    if (!slackNew) return { added: 0, slack: true };
    slackNew = false; studies.push(study({ url: 'https://www.instagram.com/reel/MOCKnow007/?igsh=new', platform: '인스타', memo: '방금 휴대폰에서 공유한 릴스', savedAt: studySlack.syncedAt, slackTs: '1794520000.000500' }));
    return { added: 1, slack: true };
  }
}
// v3.12.0 mock 롱폼 (server 2.25.0 Longform.js): the ledger tab 「롱폼」 + a made-up Drive. Example text only (not the real 소통 files).
// EP03 waits for 조이 = ChatGPT (Lumi wrote last), EP01 has no Drive folder (a ledger row only). v3.13.1: EP02 is like the real one —
// 공개 with only 00_루미_소통-안내 in 소통, so nobody's turn (it showed 「조이 답변 기다리는 중」). Tap 예약 · 공개 on EP03 to see its turn go.
const longSheet = [
  { ep: 1, title: '소리가 하루 동안 사라진다면', topic: '소리', stage: '공개', publishAt: '2026-11-28 08:00', videoLink: 'https://www.youtube.com/watch?v=MOCKep01aaa', shortsLink: 'https://youtube.com/shorts/MOCKep01sss', thumbUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', memo: '', updatedAt: '2026-11-28 09:10' },
  { ep: 2, title: '땅속 125m에서 걸려 온 전화', topic: '구봉광산', stage: '공개', publishAt: '2026-12-01 08:00', videoLink: 'https://youtu.be/MOCKep02vvv', shortsLink: 'https://youtube.com/shorts/MOCKep02sss', thumbUrl: 'https://res.cloudinary.com/demo/image/upload/couple.jpg', memo: '세로 쇼츠도 같은 시각 (목업)', updatedAt: '2026-11-30 17:20' },
  { ep: 3, title: '(목업) 사라진 편지 세 통', topic: '예시주제', stage: '그림', publishAt: '2026-12-05 08:00', videoLink: '', shortsLink: '', thumbUrl: '', memo: '', updatedAt: '2026-12-01 16:40' },
  { ep: 12, title: '(예시) 앞 편 제목', topic: '앞편', stage: '예약', publishAt: '2027-01-05 08:00', videoLink: '', shortsLink: '', thumbUrl: '', memo: '', updatedAt: '2026-12-29 11:00' },
  { ep: 13, title: '(예시) 바다가 하루 만에 사라진다면', topic: '바다', stage: '완성 컨펌', publishAt: '', videoLink: '', shortsLink: '', thumbUrl: '', memo: '', updatedAt: '2026-12-30 14:00' }
].map(item => ({ ...item, revision: 'lf' + item.ep }));
// v3.13.0 (server 2.26.0): YouTube's public numbers — made up (real numbers never go in the repo). EP02's main video is still
// scheduled (「공개 전」); a link the mock does not know reads as not public.
const mockYoutube = { MOCKep01aaa: { public: true, views: 4321, likes: 87, comments: 12 }, MOCKep01sss: { public: true, views: 9876, likes: 210, comments: 5 },
  MOCKep02vvv: { public: false, status: 'private' }, MOCKep02sss: { public: true, views: 654, likes: 21, comments: 0 } };
const mockChannel = { subscribers: 345, views: 15000, videos: 4 };
const ytIdOf = url => (/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})(?![\w-])/.exec(url || '') || [])[1] || '';
const ytOf = sheet => sheet && { video: ytIdOf(sheet.videoLink) ? mockYoutube[ytIdOf(sheet.videoLink)] || { public: false, status: '' } : null, shorts: ytIdOf(sheet.shortsLink) ? mockYoutube[ytIdOf(sheet.shortsLink)] || { public: false, status: '' } : null };
const ytHead = { channel: mockChannel, youtubeAt: '2026-12-02 09:30', youtubeError: '' };
const mockFile = id => `https://drive.google.com/file/d/${id}/view`;
const longTalk = {
  3: [
    { no: 0, from: '루미', file: '00_루미_소통-안내.md', at: '2026-12-01 14:55', text: '# 00_루미_소통-안내 (목업)\n\n이 폴더는 글을 주고받는 곳이에요.\n\n1. 파일 이름: 번호_보낸쪽_주제\n2. 보낸 파일은 고치지 않고 새 번호로 올려요.' },
    { no: 1, from: '루미', file: '01_루미_EP03-검토-수정요청.md', at: '2026-12-01 14:55', text: '# 01_루미_EP03-검토-수정요청 (2026-12-01)\n\n대본 · 스토리보드를 확인했어요. 아래만 고쳐 주세요. (목업 글)\n\n## A. 사실\n\n1. **제보 경위 (13~16컷)** — 근거를 찾아 주세요.\n   - 지금 대본: 예시 문장 하나\n   - 근거: 예시 문장 둘\n2. **국보 문장 (09컷)** — 「셋은 함께 국보였습니다」처럼.\n\n## B. 그림\n\n| 컷 | 고칠 것 |\n| --- | --- |\n| 13 · 18 | 윤곽 없는 빈 옛 종이 |\n| 41~45 | 한국식 아궁이 |\n\n## 근거\n\n- 예시 기사: https://example.com/news/1\n- 예시 기록: https://example.com/archive/2\n' + Array.from({ length: 18 }, (_, i) => `- 확인할 것 ${i + 1} (목업)`).join('\n') },
    { no: 2, from: 'HIKARY', file: '02_HIKARY_EP03-수정-답변.md', at: '2026-12-01 15:15', text: `# 02_HIKARY_EP03-수정-답변 (2026-12-01)\n\n[01_루미_EP03-검토-수정요청](${mockFile('mock-msg-1')})의 반영 결과예요. (목업)\n\n| 항목 | 반영 | 근거 |\n| --- | --- | --- |\n| A-1 | **바꿈** | [예시 근거](https://example.com/a) |\n| A-2 | 그대로 | — |` },
    { no: 3, from: '루미', file: '03_루미_EP03-편지모양-맞추기.md', at: '2026-12-01 15:47', text: '# 03_루미_EP03-편지모양-맞추기 (2026-12-01)\n\n편지 세 통 모양을 하나로 맞춰 주세요. (목업)\n\n- 기준: 43~45 시안\n- 접힘 선은 가로 · 세로만' },
    { no: 4, from: '조이', file: '04_조이_EP03-편지레이어-반영답변.md', at: '2026-12-01 16:06', edited: '2026-12-01 16:10', text: `# 04_조이_EP03-편지레이어-반영답변 (2026-12-01)\n\n[03_루미_EP03-편지모양-맞추기](${mockFile('mock-msg-3')})를 반영했어요. (목업)\n\n| 컷 폴더 | 편지 동작 |\n| --- | --- |\n| [39컷](https://drive.google.com/drive/folders/mock39) | 서간첩 안 → 떼어냄 → 작업대 |\n| [41컷](https://drive.google.com/drive/folders/mock41) | 아내 양손 사이 |\n\n- 7컷 15장 모두 1920×1080 투명 PNG예요.` },
    { no: 5, from: '루미', file: '05_루미_EP03-레이어-A묶음-요청.md', at: '2026-12-01 16:33', text: '# 05_루미_EP03-레이어-A묶음-요청 (2026-12-01)\n\n편지 레이어 15장을 확인했어요. 이번은 **A 묶음 — 02~20컷**이에요. (목업)\n\n## 1. 레이어\n\n| 컷 | 장수 | 파일 |\n| --- | --- | --- |\n| 02 | 9 | 02-배경 · 02-목록 · 02-서간첩 … |\n| 04 | 3 | 04-배경 · 04-눈입자 · 04-앞가지 |\n\n## 2. 답변\n\n`06_조이_EP03-A묶음-답변.md`로 이 소통 폴더에.' }
  ],
  2: [
    { no: 0, from: '루미', file: '00_루미_소통-안내.md', at: '2026-11-30 17:44', text: '# 00_루미_소통-안내 (목업)\n\n안내 글이에요.' }
  ]
};
const talkOf = ep => (longTalk[ep] || []).map(m => ({ ...m, id: `mock-msg-${m.no}${ep === 3 ? '' : '-' + ep}`, url: mockFile(`mock-msg-${m.no}`), side: m.from === '루미' ? 'left' : 'right', topic: m.file.replace(/^\d+_[^_]+_|\.md$/g, '').replace(/-/g, ' '), edited: m.edited || '', size: m.text.length }));
const waitingOf = last => !last ? '' : last.from === '루미' ? '조이' : ['조이', 'HIKARY'].includes(last.from) ? '루미' : '';
const cutsMock = [['01', true, 3, 8], ['02', true, 9, 9], ['04', true, 3, 3], ['05', false, 1, 4], ['06', false, 0, 2], ['08', false, 0, 4], ['09', false, 0, 0, true], ['10', false, 0, 6], ['11', false, 0, 8], ['13', false, 0, 1], ['14', false, 0, 9], ['15', false, 0, 9], ['16', false, 0, 8], ['23', false, 0, 0, true], ['39', false, 3, 9], ['41', false, 1, 10], ['43', false, 1, 9], ['44', false, 3, 6], ['45', false, 3, 9], ['46', false, 3, 7], ['47', false, 1, 7]];
const longDrive = {
  3: { name: 'EP03-예시주제', topic: '예시주제', folderUrl: 'https://drive.google.com/drive/folders/mock-ep03', mediaUrl: '', checkedAt: '2026-12-01 16:55',
    docs: [{ kind: '대본', name: 'EP03-예시주제_대본_v2.md', version: 2, md: true, older: ['EP03-예시주제_대본.md'], url: mockFile('doc1'), updated: '2026-12-01 15:14', size: 18914 },
      { kind: '스토리보드', name: 'EP03-예시주제_스토리보드_v2.md', version: 2, md: true, older: ['EP03-예시주제_스토리보드.md'], url: mockFile('doc2'), updated: '2026-12-01 15:15', size: 22365 },
      { kind: '이미지 스토리보드', name: 'EP03-예시주제_이미지스토리보드.pdf', version: 1, md: false, older: [], url: mockFile('doc3'), updated: '2026-12-01 00:01', size: 4694870 },
      { kind: '필요이미지목록', name: 'EP03-예시주제_필요이미지목록_v2.md', version: 2, md: true, older: [], url: mockFile('doc4'), updated: '2026-12-01 15:14', size: 30652 }],
    images: { list: 'EP03-예시주제_필요이미지목록_v2.md', originals: [5, 50], layers: [31, 234], edits: 2, originalsUrl: 'https://drive.google.com/drive/folders/mock-orig', layersUrl: 'https://drive.google.com/drive/folders/mock-layers',
      cuts: cutsMock.map(([no, original, have, total, edit]) => ({ no, original, edit: !!edit, layers: [have, total], folderUrl: have ? `https://drive.google.com/drive/folders/mock-cut${no}` : '' })), outside: [] },
    files: [{ name: 'EP03-예시주제_컷별이미지-1차.zip', kind: 'ZIP', url: mockFile('z1') }, { name: 'EP03-예시주제_시안-수정.zip', kind: 'ZIP', url: mockFile('z2') }, { name: '00_인물설정_시안.png', kind: '그림', url: mockFile('p1') }] },
  2: { name: 'EP02-구봉광산', topic: '구봉광산', folderUrl: 'https://drive.google.com/drive/folders/mock-ep02', mediaUrl: '', checkedAt: '2026-12-01 16:55',
    docs: [{ kind: '대본', name: '말랑이스토리_구봉광산_대본초안.md', version: 1, md: true, older: [], url: mockFile('doc5'), updated: '2026-11-30 09:33', size: 11561 }, { kind: '이미지 스토리보드', name: '말랑이스토리_구봉광산_스토리보드.pdf', version: 1, md: false, older: [], url: mockFile('doc6'), updated: '2026-11-30 09:34', size: 5674114 }],
    images: { list: '', originals: [24, 0], layers: [55, 0], originalsUrl: '', layersUrl: '', cuts: [], outside: [] }, files: [] }
};
longDrive[13] = { ...longDrive[2], name: 'EP13-바다', topic: '바다', checkedAt: '2026-12-30 14:20' };
// v3.19.0 (server 2.32.0) 롱폼 › 정보 › 유튜브 of EP13. Change its state: /mock-state/<ready|lacking|going|done|error|old|nokey> (old = a server before 2.32.0, nokey = no YOUTUBE_MALANG yet)
// v3.20.0 (server 2.33.0) the 롱폼 list: /mock-state/listfail = it cannot be read · /mock-state/later = EP1 · EP2 are still to be read, one a call
let upMode = 'ready', laterLeft = 0;
const upText = { main: { title: '(예시) 바다가 하루 만에 사라진다면?', note: '187MB · 태그 4개', tags: ['말랑이 스토리', '말랑이', '바다', '상상 과학'], description: '바다가 하루 만에 사라지면 무슨 일이 생길까요?\n말랑이와 콩이, 삐코가 바닥이 드러난 바다로 내려가 봤어요.\n\n0:00 물이 사라진 아침\n0:48 배는 어디로 갔을까\n2:10 비가 오지 않는 이유\n…' },
  shorts: { title: '(예시) 바다가 사라지면 배는 어디로 갈까? #말랑이스토리 #상상과학', note: '15MB · 태그 2개', tags: ['말랑이 스토리', '바다'], description: '본편은 채널에서 볼 수 있어요.' } };
const upState = {
  ready: [{}, {}], old: [{}, {}], nokey: [{}, {}], lacking: [{}, {}], going: [{ state: '올리는 중', at: '2027-01-09 08:00', percent: 57 }, { state: '대기', at: '2027-01-09 08:00', percent: 0 }], done: [{ state: '예약됨', at: '2027-01-09 08:00', id: 'MOCKep13vvv' }, { state: '예약됨', at: '2027-01-09 08:00', id: 'MOCKep13sss' }],
  error: [{ state: '예약됨', at: '2027-01-09 08:00', id: 'MOCKep13vvv' }, { state: '오류', at: '2027-01-09 08:00', error: '쇼츠를 올리던 자리가 없어졌어요. 유튜브 스튜디오에 이 쇼츠가 없는지 먼저 봐 주세요. 없으면 「다시 게시」를 눌러 주세요.' }] };
const longUp = () => upMode === 'error' ? { text: '게시 오류', error: '쇼츠: 예시 오류' } : undefined;
function upPage() {
  const [main, shorts] = upState[upMode] || upState.ready, base = { state: '', at: '', percent: 0, id: '', error: '' }, bad = upMode === 'lacking';
  return { ep: 13, connected: upMode !== 'nokey', checkedAt: '2026-12-30 14:20', last: '2027-01-05 08:00', checks: [{ what: '본편 영상', note: '187MB' }, { what: '본편 썸네일', note: '1.4MB' }, { what: '쇼츠 영상', note: bad ? '' : '15MB', why: bad ? '아직 없어요' : '' }, { what: '쇼츠 썸네일', note: '2.1MB' }, { what: '제목 · 설명 · 태그', note: '', why: bad ? 'upload.json이 없어요' : '' }],
    parts: { main: { ...base, ...upText.main, ...main }, shorts: { ...base, ...upText.shorts, ...shorts } } };
}
function longAct(action, payload) {
  if (upMode === 'old' && ['longformUpload', 'longformPublish'].includes(action)) throw new Error('요청을 처리하지 못했어요. 서버 설정과 요청 내용을 확인해주세요.');
  if (action === 'longformUpload') return upPage();
  if (action === 'longformPublish') { if (payload.code !== 'mock') throw new Error('게시 비밀번호가 맞지 않아요. (목업 비밀번호: mock)'); upMode = 'going'; return upPage(); }
  const ep = payload.ep;
  if (action !== 'longforms' && !(Number.isInteger(ep) && ep >= 1 && ep <= 999)) throw new Error('EP 번호는 1~999 숫자예요.');
  const summary = n => { const d = longDrive[n]; if (!d) return null; const talk = talkOf(n); const last = talk.at(-1); return { name: d.name, topic: d.topic, folderUrl: d.folderUrl, images: { originals: d.images.originals, layers: d.images.layers }, sotong: { count: talk.length, last: last ? { no: last.no, from: last.from, at: last.at } : null, waiting: waitingOf(last), folderUrl: d.folderUrl + '-talk' }, checkedAt: d.checkedAt }; };
  if (action === 'longforms' && upMode === 'listfail') throw new Error('목록 읽기 실패 (목업)');
  if (action === 'longforms') { // 2 s late, like the real Drive read, so the 「읽는 중」 box shows (2026-12-02)
    const data = { episodes: [13, 12, 3, 2, 1].map(n => { const sheet = longSheet.find(item => item.ep === n) || null; return { ep: n, sheet, drive: summary(n), youtube: ytOf(sheet), ...(n === 13 && { upload: longUp() }), ...(n <= laterLeft && { drive: null, later: true }) }; }), later: Math.max(0, laterLeft--), stages: ['기획', '대본', '그림', '대본 컨펌', '녹화', '완성 컨펌', '예약', '공개'], driveError: '', checkedAt: '2026-12-01 16:55', ...ytHead };
    return new Promise(resolve => setTimeout(() => resolve(data), 2000));
  }
  if (action === 'longform') { const sheet = longSheet.find(item => item.ep === ep) || null; return { ep, sheet, drive: longDrive[ep] || null, driveError: '', youtube: ytOf(sheet), ...ytHead }; }
  if (action === 'sotong') { if (!longDrive[ep]) throw new Error(`드라이브에 EP${ep} 폴더가 없어요.`); const talk = talkOf(ep); return { ep, name: longDrive[ep].name, folderUrl: longDrive[ep].folderUrl + '-talk', episodeUrl: longDrive[ep].folderUrl, waiting: waitingOf(talk.at(-1)), messages: talk, others: ep === 3 ? ['메모.md'] : [], checkedAt: '2026-12-01 16:55' }; }
  if (action === 'longformDoc') { const doc = longDrive[ep]?.docs.find(item => item.name === payload.file && item.md); if (!doc) throw new Error('그 문서를 찾지 못했어요. 새로고침해 주세요.'); return { ep, name: doc.name, url: doc.url, updated: doc.updated, text: `# ${doc.kind} (목업)\n\n여기에 그 문서 글이 그대로 보여요.\n\n| 컷 | 장면 | 나레이션 |\n| --- | --- | --- |\n| 01 | 검수실 | 예시 문장이에요. |\n| 02 | 목록 | 예시 문장 둘. |\n\n- 목록 하나\n- 목록 둘` }; }
  if (action === 'longformSave') {
    const item = longSheet.find(one => one.ep === ep) || (longSheet.push({ ep, title: '', topic: '', stage: '', publishAt: '', videoLink: '', shortsLink: '', thumbUrl: '', memo: '', updatedAt: '', revision: '' }), longSheet.at(-1));
    if (payload.revision && payload.revision !== item.revision) throw new Error('다른 곳에서 이 편이 바뀌었어요. 새로고침한 뒤 다시 저장해주세요.');
    // the same checks as the server (Longform.js longformField_), so 2단계 errors show in the mock too
    if (payload.stage && !['기획', '대본', '그림', '대본 컨펌', '녹화', '완성 컨펌', '예약', '공개'].includes(payload.stage)) throw new Error('단계는 기획 · 대본 · 그림 · 대본 컨펌 · 녹화 · 완성 컨펌 · 예약 · 공개 중 하나예요.');
    if (payload.publishAt && !/^\d{4}-\d{2}-\d{2}( ([01]\d|2[0-3]):[0-5]\d)?$/.test(payload.publishAt)) throw new Error('공개일은 2026-12-05 08:00처럼 넣어주세요.');
    for (const key of ['videoLink', 'shortsLink']) if (payload[key] && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/[^\s]+$/i.test(payload[key])) throw new Error('본편 · 쇼츠 링크는 유튜브 주소만 받아요.');
    for (const key of ['title', 'topic', 'stage', 'publishAt', 'videoLink', 'shortsLink', 'thumbUrl', 'memo']) if (payload[key] !== undefined) item[key] = payload[key];
    item.updatedAt = stamp(Date.now()); item.revision = 'lf' + ep + '-' + (++revision); return { episode: item };
  }
}
// v2.9.0 mock login: 아이디 mock / 비밀번호 mock. Every other action needs the session, like the real server 2.7.0.
const MOCK_SESSION = 'mock-session-0123456789abcdef0123456789abcdef';
function act({ action, payload, token }) {
  if (action === 'login') {
    if (payload.id !== 'mock' || payload.password !== 'mock') throw new Error('아이디나 비밀번호가 맞지 않아요 (목업: mock / mock).');
    return { token: MOCK_SESSION, days: 90 };
  }
  if (token !== MOCK_SESSION) throw Object.assign(new Error('로그인이 필요해요.'), { auth: true });
  if (action === 'logout') return { loggedOut: true, all: !!payload.all };
  if (action === 'link') return makeLink(payload);
  if (action === 'analyze') { // v3.4.2 mock: travel pages give their name after a moment, www pages are blocked like the real site
    if (!/^https:\/\/trip\.coupang\.com\//.test(payload.url || '')) throw new Error('상품 사이트에서 자동 수집을 차단했거나 페이지를 읽을 수 없어요. 설명과 캡처를 직접 추가해주세요.');
    return new Promise(resolve => setTimeout(() => resolve({ name: '[와우 회원 10% 할인] 가평 남이섬 비바펜션 (목업)', description: '', images: [], sourceUrl: payload.url, extraction: 'coupang-travel-data' }), 1500));
  }
  if (action.startsWith('stud')) return studyAct(action, payload); // v3.7.0 스터디
  if (action.startsWith('longform') || action === 'sotong') return longAct(action, payload); // v3.12.0 롱폼
  if (action === 'requests') return { requests: [...requests].reverse() };
  if (action === 'request') {
    const same = requests.find(item => item.id === payload.id || (item.sourceUrl === payload.sourceUrl && item.status !== '완료'));
    if (same) return { request: same, duplicate: true };
    const entry = { id: payload.id, requestedAt: new Date().toISOString().slice(0, 16).replace('T', ' '), status: '대기', productName: payload.productName || '', sourceUrl: payload.sourceUrl, affiliateUrl: payload.affiliateUrl || '', note: payload.note || '', from: payload.from || '', template: payload.template || '', instagramType: payload.instagramType || '릴스' };
    requests.push(entry); return { request: entry, duplicate: false };
  }
  if (action === 'requestUpdate') {
    const at = requests.findIndex(item => item.id === payload.id);
    if (at < 0) throw new Error('요청을 찾지 못했어요. 새로고침해주세요.');
    if (payload.delete) { requests.splice(at, 1); return { id: payload.id, deleted: true }; }
    if (payload.edit) { // v2.11.0 mock: a waiting request takes new choices
      if (requests[at].status !== '대기') throw new Error('루미가 이미 시작한 요청이라 고칠 수 없어요.');
      for (const key of ['productName', 'note', 'template', 'instagramType']) requests[at][key] = payload[key] || (key === 'instagramType' ? '릴스' : '');
      return { request: requests[at] };
    }
    requests[at].status = payload.status;
    if (payload.status === '완료') Object.assign(requests[at], { draftUrl: '', draftCover: '', draftAt: '' }); // v3.9.0: done takes the draft off (server 2.21.0)
    return { request: requests[at] };
  }
  if (action === 'status') return { version: upMode === 'old' ? '2.31.1 (mock)' : '2.33.0 (mock)', aiConfigured: false, coupang: { configured: true, usage: usage(), categories: CATEGORIES }, publishing: { buffer: true, video: true, code: true, limitedAt: '', limitedUntil: '',
    quota: { at: new Date(Date.now() - 600e3).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16), windows: [{ name: '15m', r: 149, q: 150, t: 900 }, { name: '24h', r: 96, q: 600, t: 80431 }, { name: '30d', r: 2086, q: 3000, t: 2358233 }] } }, // 24h low → orange
    settings: { values: { ...settingValues }, revision: 'r' + settingRevision },
    // v3.11.0 mock (server 2.23.0): made-up Cloudinary usage in the server's shape (not the real account's numbers)
    cloudinary: { fetchedAt: Date.now() - 3600e3, at: new Date(Date.now() - 3600e3).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16), plan: 'Free',
      updated: new Date(Date.now() - 864e5).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }), credits: { used: 3.2, limit: 25, percent: 12.8 },
      storage: { bytes: 420000000, credits: 0.39 }, bandwidth: { bytes: 2100000000, credits: 1.96 }, transformations: { count: 860, credits: 0.86 } } };
  if (action === 'settingsUpdate') { // v3.10.0 mock (server 2.22.0 Settings.js): same revision guard, only the three known keys
    if (payload.revision !== 'r' + settingRevision) throw new Error('다른 곳에서 설정이 바뀌었어요. 새로고침한 뒤 다시 저장해주세요.');
    const keys = Object.keys(payload.changes || {}); if (!keys.length || keys.some(key => !['templates', 'publishTime', 'instagramType'].includes(key))) throw new Error('바꿀 설정이 올바르지 않아요.');
    if (payload.changes.publishTime !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(payload.changes.publishTime)) throw new Error('게시 기본 시각은 07:55처럼 HH:mm으로 넣어주세요.');
    Object.assign(settingValues, payload.changes); settingRevision++;
    return { values: { ...settingValues }, revision: 'r' + settingRevision };
  }
  if (action === 'publish') { // v2.8.0 mock: code 「mock」, every chosen place is scheduled
    if (payload.code !== 'mock') throw new Error('게시 비밀번호가 맞지 않아요. (목업 비밀번호: mock)');
    const at = rows.findIndex(item => item.id === payload.id);
    if (at < 0 || rows[at].revision !== payload.revision) throw new Error('시트 내용이 변경됐어요. 새로고침한 뒤 다시 게시해주세요.');
    if (!rows[at].videoUrl) throw new Error('게시할 영상이 없어요.');
    if (payload.instagramType && payload.instagramType !== (rows[at].instagramType || '릴스')) rows[at] = { ...rows[at], instagramType: payload.instagramType };
    if (payload.platforms.includes('instagram') && rows[at].instagramType === '캐러셀') throw new Error('이 상품은 인스타 캐러셀이라 릴스로 예약하지 않아요. 캐러셀은 직접 올려요.');
    const when = new Date(payload.dueAt).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
    const next = { ...rows[at], revision: 'r' + (++revision) };
    for (const p of payload.platforms) Object.assign(next, { [p + 'Status']: '예약됨', [p + 'Date']: when, [p + 'PostId']: 'mock-' + p });
    next.publishError = (next.publishError || '').split('\n').filter(line => !payload.platforms.some(p => line.startsWith({ youtube: 'YouTube', instagram: '인스타 릴스', tiktok: 'TikTok' }[p] + ': '))).join('\n');
    rows[at] = next; return { id: next.id, revision: next.revision, results: Object.fromEntries(payload.platforms.map(p => [p, { ok: true }])) };
  }
  if (action === 'products') return products(payload);
  if (action === 'report') { // v3.2.0 mock: the same shape as the real Partners report (ctag = product number of the link)
    const day = n => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE').replaceAll('-', '');
    // v3.8.6: 30 days to yesterday like the server; made-up numbers (the real ones stay out of this public repo). commission = the day sums of the two lists.
    const clicks = [{ date: day(2), ctag: '30000011240405', click: 2 }, { date: day(1), ctag: '30000011240405', click: 1 }, { date: day(12), ctag: '9267215146', click: 2 }, { date: day(1), ctag: '1', click: 3 },
      ...Array.from({ length: 30 }, (_, i) => ({ date: day(i + 1), ctag: '0', click: (i * 7) % 5 })).filter(item => item.click)];
    const orders = [{ date: day(1), ctag: '30000011240405', productId: 30000011240405, productName: '씨라이프 코엑스 아쿠아리움 입장권 (목업)', quantity: 2, gmv: 39800, commission: 1194 }, { date: day(12), ctag: '9267215146', productId: 9289426304, productName: '예전 링크로 산 다른 상품 (목업)', quantity: 1, gmv: 23000, commission: 690 },
        ...[3, 5, 8, 15, 20, 26].map(n => ({ date: day(n), ctag: '9267215146', productId: 9289426304, productName: `넘김 확인용 주문 ${n}일 전 (목업)`, quantity: 1, gmv: 10000, commission: 300 }))];
    const sums = {}; for (const item of [...clicks, ...orders.map(order => ({ ...order, order: 1 }))]) { const d = sums[item.date] ||= { date: item.date, click: 0, order: 0, gmv: 0, commission: 0 }; for (const key of ['click', 'order', 'gmv', 'commission']) d[key] += item[key] || 0; }
    return { startDate: day(30), endDate: day(1), fetchedAt: new Date().toISOString(), fromCache: true, usage: usage(), errors: {}, reports: { clicks, orders, commission: Object.values(sums) } };
  }
  if (action === 'list') return { entries: rows };
  const index = rows.findIndex(item => item.id === payload.id);
  if (action === 'save') {
    if (index < 0 || rows[index].revision !== payload.revision) throw new Error('시트 내용이 변경됐어요. 새로고침한 뒤 다시 열어 수정해주세요.');
    const next = { ...rows[index], ...payload, revision: 'r' + (++revision) };
    for (const p of PLACES) if (next[p + 'Link']) next[p + 'Status'] = '업로드완료';
    rows[index] = next; return { id: next.id, revision: next.revision, replayed: false };
  }
  if (action === 'delete') {
    if (index < 0) throw new Error('이미 지워졌거나 찾지 못했어요. 목록을 새로고침해주세요.');
    if (rows[index].revision !== payload.revision) throw new Error('시트 내용이 변경됐어요. 목록을 새로고침한 뒤 다시 지워주세요.');
    rows.splice(index, 1); return { id: payload.id, deleted: true };
  }
  throw new Error('지원하지 않는 요청입니다.');
}
createServer(async (request, response) => {
  try {
    if (request.url.startsWith('/mock-state/')) { upMode = request.url.split('/')[2]; laterLeft = upMode === 'later' ? 2 : 0; const done = ['done', 'error'].includes(upMode); Object.assign(longSheet.find(item => item.ep === 13), { stage: done ? '예약' : '완성 컨펌', publishAt: done ? '2027-01-09 08:00' : '' }); response.end('ok'); return; }
    if (request.url === '/mock-api') {
      let text = ''; for await (const part of request) text += part;
      let result; try { result = { ok: true, data: await act(JSON.parse(text)) }; } catch (error) { result = { ok: false, error: error.message, auth: !!error.auth }; }
      await new Promise(r => setTimeout(r, 250));
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result)); return;
    }
    const name = new URL(request.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
    let bytes = await readFile(file);
    if (name === '/') bytes = Buffer.from(bytes.toString().replace('<script src="js/config.js', '<script>const nativeFetch=window.fetch;window.fetch=(url,options)=>String(url).startsWith("https://script.google.com/")?nativeFetch("/mock-api",options):nativeFetch(url,options);</script><script src="js/config.js'));
    response.writeHead(200, { 'Content-Type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
  } catch { response.writeHead(404).end('Not found'); }
}).listen(4175, '127.0.0.1', () => console.log('http://127.0.0.1:4175/ (mock data)'));
