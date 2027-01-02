import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomUUID } from 'node:crypto';

const LEGACY_HEADERS = ['콘텐츠 ID','등록일','카테고리','상품명','원본 링크','변환 링크','대본','YouTube 게시글','YouTube 상태','Instagram 게시글','Instagram 상태','TikTok 게시글','TikTok 상태','비고'];
const V17_HEADERS = ['형식','YouTube 업로드일','YouTube 링크','Instagram 업로드일','Instagram 링크','TikTok 업로드일','TikTok 링크'];
const ADDED_HEADERS = [...V17_HEADERS,'Instagram 캐러셀 상태','Instagram 캐러셀 업로드일','Instagram 캐러셀 링크','카드뉴스 문구','인포크 No.','인포크 타이틀','키티챗 키워드','키티챗 DM 문구','인포크 이미지','영상 주소','영상 올린 날','YouTube 예약 ID','Instagram 예약 ID','TikTok 예약 ID','게시 오류','커버 이미지','인스타 형식','인포크 등록일','키티챗 연결일','지표','예정일','스레드 게시글','스레드 답글','스레드 이미지','스레드 상태','스레드 업로드일','스레드 링크','스레드 게시 ID'];
// v2.7.0: every action needs a session or the tool key. Tests call as the tool unless they send `token` themselves.
const TOOL = 'tool-key-for-tests-0123456789abcdef0123';
function runtime({ legacy = false } = {}) {
  const rows = [legacy ? [...LEGACY_HEADERS] : [...LEGACY_HEADERS, ...ADDED_HEADERS]];
  const props = new Map([['SHEET_ID','test'],['SHEET_NAME','콘텐츠 관리']]);
  let writes = 0; let fetches = 0; const cache = new Map();
  const makeSheet = rows => ({ getLastRow: () => rows.length, getMaxRows: () => 1000, getMaxColumns: () => 26, insertColumnsAfter() {}, getFrozenRows: () => 1, setFrozenRows() {}, insertRowsAfter() {}, deleteRow(row) { writes++; rows.splice(row - 1, 1); },
    getRange(row, col, height = 1, width = 1) { return {
      getValues: () => Array.from({length:height}, (_, y) => Array.from({length:width}, (_, x) => rows[row-1+y]?.[col-1+x] ?? '')),
      getDisplayValues() { return this.getValues(); },
      setValues(values) { writes++; values.forEach((line,y) => { rows[row-1+y] ||= []; line.forEach((value,x) => { rows[row-1+y][col-1+x] = String(value).startsWith("'") ? value.slice(1) : value; }); }); },
      setDataValidation() {}
    }; }
  });
  const sheet = makeSheet(rows);
  // v2.5.0: other tabs (「요청」, v2.16.0 「스터디」) live beside the ledger; the ledger tab is the configured SHEET_NAME.
  const tabs = new Map(); const book = { getSheetByName: name => name === '콘텐츠 관리' ? sheet : tabs.get(name)?.sheet ?? null, insertSheet(name) { const tab = { rows: [], sheet: null }; tab.sheet = makeSheet(tab.rows); tabs.set(name, tab); return tab.sheet; } };
  const validation = { requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } };
  const context = vm.createContext({
    console: { info() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => props.get(key) || null, setProperty: (key,value) => props.set(key,value), deleteProperty: key => props.delete(key) }) },
    Utilities: { getUuid: randomUUID, DigestAlgorithm: { SHA_256:'sha256', SHA_1:'sha1' }, Charset:{ UTF_8:'utf8' }, computeDigest: (algorithm,value) => [...createHash(algorithm).update(value).digest()], formatDate: (date, zone, format) => format.includes("'T'") ? '261108T012345Z' : format === 'yyyy-MM-dd HH:mm' ? new Date(date).toLocaleString('sv-SE', { timeZone: zone }).slice(0, 16) : format === 'yyyyMMdd' ? new Date(date).toLocaleDateString('sv-SE', { timeZone: zone }).replaceAll('-', '') : '2026-10-28', sleep() {}, computeHmacSha256Signature: (value, key) => [...createHmac('sha256', key).update(value).digest()].map(byte => byte > 127 ? byte - 256 : byte), base64Encode: value => Buffer.from(value).toString('base64'), base64Decode: value => [...Buffer.from(value,'base64')] },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: { openById: () => book, newDataValidation: () => validation, flush() {} },
    ContentService: { MimeType:{JSON:'application/json'},createTextOutput: text => ({text,setMimeType() {return this;}}) },
    ScriptApp: { getOAuthToken: () => 'owner-token', AuthMode: { FULL: 'FULL' }, requireScopes() {} },
    UrlFetchApp: { fetch() { fetches++; throw new Error('unexpected network'); } },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key) ?? null, put: (key, value) => cache.set(key, value) }) }
  });
  for (const name of ['Code','Product','Gemini','Coupang','Requests','Publish','Auth','Study','Settings','Longform','Threads','Youtube','LongformUpload']) vm.runInContext(readFileSync(new URL(`../backend/${name}.js`,import.meta.url),'utf8'),context);
  props.set('TOOL_KEY', TOOL);
  const raw = context.doPost; context.doPost = event => { const body = JSON.parse(event.postData.contents); if (!('token' in body)) body.token = TOOL; return raw({ postData: { contents: JSON.stringify(body) } }); };
  return { context, rows, props, tabs, cache, writes: () => writes, fetches: () => fetches };
}
const sample = () => ({id:randomUUID(),category:'여행',productName:'제주 숙소',sourceUrl:'https://trip.coupang.com/product',affiliateUrl:'',script:'실제 상품정보 기반 대본',youtube:'',instagram:'',tiktok:'',notes:''});

test('도구 키로 요청을 처리하고 지원하지 않는 요청은 시트·AI 호출 없이 거절한다', () => {
  const env=runtime();const call=body=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify(body)}}).text);
  assert.equal(call({action:'status'}).ok,true);
  const unknown=call({action:'deleteAll',payload:sample()});assert.equal(unknown.ok,false);
  assert.equal(env.writes(),0); assert.equal(env.fetches(),0);
});
test('저장 응답 유실 후 재시도해도 같은 ID·내용은 한 행만 생성한다', () => {
  const env=runtime();const input=sample();
  const first=env.context.saveEntry_(input);const retry=env.context.saveEntry_(input);
  assert.equal(first.replayed,false);assert.equal(retry.replayed,true);assert.equal(first.revision,retry.revision);
  assert.equal(env.rows.length,2);assert.equal(env.writes(),1);
});
test('revision으로 수동 수정 덮어쓰기를 방지한다', () => {
  const env=runtime();const input=sample();const first=env.context.saveEntry_(input);
  const updated=env.context.saveEntry_({...input,notes:'메모',revision:first.revision});
  assert.notEqual(first.revision,updated.revision);assert.equal(env.rows.length,2);
  env.rows[1][3]='수동 수정';
  assert.throws(()=>env.context.saveEntry_({...input,notes:'덮어쓰기',revision:updated.revision}),/시트 내용이 변경/);
});
test('삭제는 현재 revision이 맞을 때만 그 줄을 지우고 다른 줄은 건드리지 않는다', () => {
  const env=runtime();const keep=sample();const target=sample();env.context.saveEntry_(keep);const saved=env.context.saveEntry_(target);
  const call=payload=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action:'delete',payload})}}).text);
  assert.match(call({id:target.id,revision:'old'}).error,/시트 내용이 변경/);assert.match(call({id:target.id}).error,/시트 내용이 변경/);
  assert.equal(call({id:target.id,revision:saved.revision}).ok,true);
  assert.deepEqual(env.rows.slice(1).map(row=>row[0]),[keep.id]);
  assert.match(call({id:target.id,revision:saved.revision}).error,/찾지 못했어요/);
});
test('헤더 불일치·잘못된 업로드 상태를 거부하고 수식을 문자열로 처리한다', () => {
  const env=runtime();assert.throws(()=>env.context.saveEntry_({...sample(),youtubeStatus:'INVALID'}),/업로드 상태/);
  assert.equal(env.context.sheetLiteral_('=IMPORTXML("x")'),"'=IMPORTXML(\"x\")");
  env.rows[0][0]='다른 컬럼';assert.throws(()=>env.context.saveEntry_(sample()),/컬럼/);assert.equal(env.writes(),0);
});
test('기존 14칸 시트는 오른쪽 빈칸에만 새 머리글을 채우고 다른 내용이 있으면 멈춘다', () => {
  const env=runtime({legacy:true});env.rows.push(['old-id','2026-10-01','여행','기존 상품','https://trip.coupang.com/p','','대본','','미업로드','','미업로드','','미업로드','']);
  const entries=env.context.readEntries_();assert.deepEqual(env.rows[0].slice(14),ADDED_HEADERS);assert.equal(entries[0].productName,'기존 상품');assert.equal(entries[0].format,'');
  const blocked=runtime({legacy:true});blocked.rows[0][16]='메모';assert.throws(()=>blocked.context.readEntries_(),/15~49/);assert.equal(blocked.writes(),0);
});
test('v2.2.0 21칸 시트는 22~27번째 빈칸에만 새 머리글을 채우고 기존 줄은 그대로 읽는다', () => {
  const env=runtime({legacy:true});env.rows[0].push(...V17_HEADERS);
  env.rows.push(['old-id','2026-11-09','여행','기존 상품','https://trip.coupang.com/p','','대본','','미업로드','','업로드완료','','미업로드','','쇼츠','','','2026-11-10','https://www.instagram.com/p/a/','','']);
  const [entry]=env.context.readEntries_();
  assert.deepEqual(env.rows[0].slice(14),ADDED_HEADERS);assert.equal(entry.instagramStatus,'업로드완료');assert.equal(entry.carouselStatus,'');assert.equal(entry.inpockNo,'');
  const blocked=runtime({legacy:true});blocked.rows[0].push(...V17_HEADERS,'다른 내용');assert.throws(()=>blocked.context.readEntries_(),/15~49/);assert.equal(blocked.writes(),0);
});
test('v2.4.0 업로드일에 시간을 같이 저장하고, 시간 형식이 틀리면 거절한다', () => {
  const env=runtime();
  env.context.saveEntry_({...sample(),youtubeDate:'2026-11-10 19:30',youtubeLink:'https://youtube.com/shorts/a',carouselDate:'2026-11-11'});
  const saved=env.context.readEntries_()[0];
  assert.equal(saved.youtubeDate,'2026-11-10 19:30');assert.equal(saved.youtubeStatus,'업로드완료');assert.equal(saved.carouselDate,'2026-11-11');
  for(const bad of ['2026-11-10 7:30','2026-11-10 24:00','2026-11-10T19:30']) assert.throws(()=>env.context.saveEntry_({...sample(),tiktokDate:bad}),/YYYY-MM-DD/);
  assert.throws(()=>env.context.saveEntry_({...sample(),tiktokDate:'2026-11-10 19:30:00'}),/길이/,'16자를 넘으면 길이에서 막힌다');
});
test('v2.3.0 키티챗 칸과 인포크 이미지(JPEG·PNG 데이터만)를 저장한다', () => {
  const env=runtime();const image='data:image/jpeg;base64,'+Buffer.from('jpeg').toString('base64');
  env.context.saveEntry_({...sample(),kittyKeyword:'어디',kittyDm:'정답은 …\nhttps://link.coupang.com/a/x',inpockImage:image});
  const saved=env.context.readEntries_()[0];
  assert.equal(saved.kittyKeyword,'어디');assert.match(saved.kittyDm,/정답은/);assert.equal(saved.inpockImage,image);
  for(const bad of ['https://evil.invalid/a.jpg','data:text/html;base64,PHNjcmlwdD4=','data:image/svg+xml;base64,PHN2Zz4=','data:image/png;base64,"onerror="']) assert.throws(()=>env.context.saveEntry_({...sample(),inpockImage:bad}),/인포크 이미지/);
  assert.throws(()=>env.context.saveEntry_({...sample(),inpockImage:'data:image/png;base64,'+'A'.repeat(45000)}),/길이/);
});
test('형식·업로드일·게시물 링크를 검증하고 링크가 있으면 업로드완료로 저장한다', () => {
  const env=runtime();const input={...sample(),format:'캐러셀',instagramDate:'2026-11-01',instagramLink:'https://www.instagram.com/p/abc/'};
  env.context.saveEntry_(input);const saved=env.context.readEntries_()[0];
  assert.equal(saved.format,'캐러셀');assert.equal(saved.instagramStatus,'업로드완료');assert.equal(saved.instagramLink,input.instagramLink);assert.equal(saved.youtubeStatus,'미업로드');
  assert.equal(env.context.saveEntry_(sample()).replayed,false);assert.equal(env.context.readEntries_()[0].format,'');
  assert.throws(()=>env.context.saveEntry_({...sample(),format:'릴스'}),/형식/);
  const product={...sample(),carouselScript:'1장: 표지',inpockNo:'252',inpockTitle:'No.252 상품',carouselDate:'2026-11-10',carouselLink:'https://www.instagram.com/p/c/'};
  env.context.saveEntry_(product);const merged=env.context.readEntries_()[0];
  assert.equal(merged.carouselStatus,'업로드완료');assert.equal(merged.instagramStatus,'미업로드');assert.equal(merged.inpockNo,'252');assert.equal(merged.carouselScript,'1장: 표지');
  assert.throws(()=>env.context.saveEntry_({...sample(),inpockNo:'No.1'}),/숫자/);
  assert.throws(()=>env.context.saveEntry_({...sample(),carouselStatus:'INVALID'}),/업로드 상태/);
  assert.throws(()=>env.context.saveEntry_({...sample(),youtubeDate:'11/01'}),/YYYY-MM-DD/);
  assert.throws(()=>env.context.saveEntry_({...sample(),tiktokLink:'javascript:alert(1)'}),/https/);
});
test('쿠팡이 빈 상품 페이지를 주면 성공으로 넘기지 않고 직접 입력을 안내한다', () => {
  const env=runtime();
  assert.throws(()=>env.context.parseProduct_('<title>null -  | 쿠팡</title><div>쿠팡에서 null 구매하고</div>','https://www.coupang.com/vp/products/1'),/직접 입력/);
  assert.equal(env.context.parseProduct_('<title>삼다수 2L, 6개 - 생수 | 쿠팡</title>','https://www.coupang.com/vp/products/1').name,'삼다수 2L, 6개 - 생수');
});
test('메타·본문·JSON-LD·상세 이미지를 추출한다', () => {
  const env=runtime();
  const result=env.context.parseProduct_('<title>호텔 &amp; 리조트</title><meta property="og:image" content="https://thumbnail.coupangcdn.com/a.jpg"><script type="application/ld+json">{"image":["https://image.coupangcdn.com/detail.jpg"]}</script><script>SECRET</script><div>조식 포함</div><img src="https://image.coupangcdn.com/room.jpg"><img src="https://evil.invalid/x.jpg">','https://trip.coupang.com/product');
  assert.equal(result.name,'호텔 & 리조트');assert.match(result.description,/조식 포함/);assert.doesNotMatch(result.description,/SECRET/);assert.equal(result.images.length,3);
});
test('사설주소·인증주소·위장 도메인을 요청하지 않는다', () => {
  const env=runtime();for(const url of ['http://trip.coupang.com/p','https://127.0.0.1/p','https://2130706433/p','https://[::1]/','https://coupang.com.evil.invalid/p','https://user@coupang.com/p','https://localhost/p']) assert.throws(()=>env.context.safeFetchUrl_(url,'product'));
  assert.equal(env.context.safeFetchUrl_('https://trip.coupang.com/p','product'),'https://trip.coupang.com/p');
});
test('Gemini 이미지·본문 요청은 시트를 수정하지 않는다', () => {
  const env=runtime();env.props.set('GEMINI_API_KEY','test-only');env.props.set('GEMINI_MODEL','gemini-2.5-flash');
  const expected={summary:'확인된 정보',warnings:['가격 재확인'],highlights:['실제 장점'],scenes:Array.from({length:4},(_,i)=>({title:'장면 '+i,voiceover:'내레이션 '+i,caption:'후반 자막',visual:'실제 상품 사진',motion:'느린 줌',sourceImage:1})),script:'내레이션',youtube:'제목',instagram:'본문',tiktok:'짧은 글'};let captured;
  env.context.UrlFetchApp.fetch=(url,options)=>{captured=JSON.parse(options.payload);return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(expected)}]}}]})};};
  const data=env.context.generateContent_({productName:'테스트',description:'실제 설명',referenceNotes:'결과 사진 먼저',images:[{inline:{mimeType:'image/png',data:'aW1hZ2U='}}]});
  assert.equal(data.script,expected.scenes.map(scene=>scene.voiceover).join('\n'));assert.equal(data.scenes.length,4);assert.equal(data.scenes[0].sourceImage,0);assert.equal(captured.contents[0].parts.length,3);assert.match(captured.contents[0].parts[1].text,/독립적인 대본/);assert.equal(captured.generationConfig.responseMimeType,'application/json');assert.equal(env.writes(),0);
});
test('Gemini 오류에서 키·제공자 원문을 노출하지 않는다', () => {
  const env=runtime();env.props.set('GEMINI_API_KEY','secret-example');env.props.set('GEMINI_MODEL','gemini-2.5-flash');
  env.context.UrlFetchApp.fetch=()=>({getResponseCode:()=>403,getContentText:()=>'{"error":"secret-example"}'});
  assert.throws(()=>env.context.generateContent_({productName:'테스트',description:'설명',images:[]}),error=>!error.message.includes('secret-example')&&error.message.includes('403'));
});

test('레퍼런스 분석은 인증 후 프레임만 Gemini에 전달하고 시트를 쓰지 않는다',()=>{
  const env=runtime();env.props.set('GEMINI_API_KEY','test-only');env.props.set('GEMINI_MODEL','test-model');let captured;
  env.context.UrlFetchApp.fetch=(url,options)=>{captured=JSON.parse(options.payload);return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({hook:'결과 사진',cta:'확인 불가',patterns:['결과 우선'],warnings:['음성 미청취'],transitions:[]})}]}}]})};};
  const response=JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action:'reference',payload:{duration:18,frames:[{time:0,mimeType:'image/jpeg',data:'aW1hZ2U='}],url:'https://not-sent.invalid',transcript:''}})}}).text);
  assert.equal(response.ok,true);assert.match(response.data.basis,/음성 미청취/);assert.ok(!JSON.stringify(captured).includes('not-sent.invalid'));assert.equal(env.writes(),0);assert.equal(captured.contents[0].parts.length,3);
});

test('캐러셀 생성은 상품 설명으로 공통 블록 초안을 만들고 저장하지 않는다',()=>{
  const env=runtime();env.props.set('GEMINI_API_KEY','test-only');env.props.set('GEMINI_MODEL','test-model');let captured;
  const fill=spec=>typeof spec==='number'?'확인된 내용':Array.isArray(spec)?[fill(spec[1])]:Object.fromEntries(Object.keys(spec).map(key=>[key,fill(spec[key])]));
  env.context.UrlFetchApp.fetch=(url,options)=>{captured=JSON.parse(options.payload);return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({content:fill(env.context.CAROUSEL_SPEC_),caption:'게시글',warnings:['고지 확인']})}]}}]})};};
  const response=JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action:'carousel',payload:{productName:'테스트 상품',description:'확인된 상세 정보'}})}}).text);
  assert.equal(response.ok,true);assert.equal(response.data.content.points.items.length,1);assert.equal(env.writes(),0);
  assert.match(captured.systemInstruction.parts[0].text,/추측하거나 만들어내지/);assert.match(captured.systemInstruction.parts[0].text,/DM 보상/);
  assert.equal(captured.generationConfig.responseSchema.properties.content.properties.facts.properties.items.maxItems,4);
});

// v2.1.0 product finder. Coupang stops a key for 24 hours at 30 calls an hour and the server is public, so the budget is the safety net.
function coupangEnv(products = [{ productId: 101, productName: '롯데월드 아쿠아리움 입장권', productPrice: 29000, productImage: 'https://thumbnail.coupangcdn.com/a.jpg', productUrl: 'https://link.coupang.com/re/AFFSDP?lptag=AF1', isRocket: false }]) {
  const env = runtime(); env.props.set('COUPANG_ACCESS_KEY', 'access-example'); env.props.set('COUPANG_SECRET_KEY', 'secret-example');
  const sent = []; env.context.UrlFetchApp.fetch = (url, options) => { sent.push({ url, options }); return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ rCode: '0', data: products }) }; };
  const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'products', payload }) } }).text);
  return { env, sent, call };
}
test('쿠팡 키가 없으면 쿠팡을 부르지 않고 횟수도 쓰지 않는다', () => {
  const env = runtime(); const call = body => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const status = call({ action: 'status' }).data.coupang;
  assert.equal(status.configured, false); assert.equal(status.usage.remaining, 20); assert.deepEqual(status.categories[0], [1025, '국내여행']);
  assert.match(call({ action: 'products', payload: { source: 'goldbox' } }).error, /COUPANG_ACCESS_KEY/);
  assert.equal(env.fetches(), 0); assert.equal(env.props.get('COUPANG_CALLS'), undefined);
});
test('쿠팡 요청은 HMAC 서명을 달고, https 링크만 남긴 상품과 남은 횟수를 돌려준다', () => {
  const { sent, call } = coupangEnv([{ productId: 101, productName: ' 입장권 ', productPrice: 29000, productImage: 'javascript:alert(1)', productUrl: 'https://link.coupang.com/re/AFFSDP?lptag=AF1', isRocket: true }, { productId: 102, productName: '링크 없음', productUrl: 'http://link.coupang.com/x' }]);
  const result = call({ source: 'search', keyword: ' 아쿠아리움  입장권 ' });
  assert.equal(result.ok, true); assert.equal(sent.length, 1);
  const path = '/v2/providers/affiliate_open_api/apis/openapi/v1/products/search'; const query = 'keyword=' + encodeURIComponent('아쿠아리움 입장권') + '&limit=10';
  assert.equal(sent[0].url, 'https://api-gateway.coupang.com' + path + '?' + query);
  const signature = createHmac('sha256', 'secret-example').update('261108T012345Z' + 'GET' + path + query).digest('hex');
  assert.equal(sent[0].options.headers.Authorization, 'CEA algorithm=HmacSHA256, access-key=access-example, signed-date=261108T012345Z, signature=' + signature);
  assert.deepEqual(result.data.products.map(item => [item.productId, item.productName, item.productImage, item.isRocket]), [['101', '입장권', '', true]]);
  assert.equal(result.data.usage.remaining, 19); assert.equal(result.data.fromCache, false); assert.equal(result.data.label, '「아쿠아리움 입장권」 검색');
});
test('같은 목록은 6시간 저장해 둔 결과를 다시 써서 횟수를 쓰지 않는다', () => {
  const { sent, call } = coupangEnv();
  const first = call({ source: 'best', categoryId: 1025 }); const again = call({ source: 'best', categoryId: 1025 });
  assert.match(sent[0].url, /bestcategories\/1025\?limit=50$/); assert.equal(sent.length, 1);
  assert.equal(again.data.fromCache, true); assert.equal(again.data.usage.remaining, 19); assert.deepEqual(again.data.products, first.data.products);
});
test('지난 한 시간에 20번 불렀으면 21번째는 쿠팡에 보내지 않고, 한 시간이 지난 횟수는 돌아온다', () => {
  const { env, sent, call } = coupangEnv(); const now = Date.now();
  env.props.set('COUPANG_CALLS', JSON.stringify(Array.from({ length: 20 }, (_, i) => now - 60000 * i)));
  assert.match(call({ source: 'goldbox' }).error, /20회/); assert.equal(sent.length, 0);
  env.props.set('COUPANG_CALLS', JSON.stringify([...Array.from({ length: 19 }, () => now - 3700000), now - 1000]));
  const ok = call({ source: 'goldbox' }); assert.equal(ok.ok, true); assert.equal(sent.length, 1); assert.equal(ok.data.usage.remaining, 18);
});
test('쿠팡이 거절한 요청도 횟수에 들어가고, 키 오류는 키를 확인하라고 알린다', () => {
  const { env, call } = coupangEnv(); env.context.UrlFetchApp.fetch = () => ({ getResponseCode: () => 401, getContentText: () => '{"message":"Specified key is not registered."}' });
  assert.match(call({ source: 'goldbox' }).error, /API 키를 받지 않았어요/); assert.equal(JSON.parse(env.props.get('COUPANG_CALLS')).length, 1);
});
test('v2.2.0 쿠팡 주소를 POST 서명으로 파트너스 링크로 바꾸고, 같은 주소는 저장된 답을 쓴다', () => {
  const env = runtime(); env.props.set('COUPANG_ACCESS_KEY', 'access-example'); env.props.set('COUPANG_SECRET_KEY', 'secret-example');
  const sent = []; env.context.UrlFetchApp.fetch = (url, options) => { sent.push({ url, options }); return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ rCode: '0', data: [{ originalUrl: 'x', shortenUrl: 'https://link.coupang.com/a/abc', landingUrl: 'https://link.coupang.com/re/AFFTDP?lptag=AF1' }] }) }; };
  const call = url => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'link', payload: { url } }) } }).text);
  for (const bad of ['http://www.coupang.com/vp/products/1', 'https://link.coupang.com/a/abc', 'https://coupang.com.evil.invalid/x', 'https://evil.invalid/?https://www.coupang.com/']) assert.equal(call(bad).ok, false);
  assert.equal(sent.length, 0);
  const url = 'https://trip.coupang.com/tp/products/10000011531802';
  const made = call(url); assert.equal(made.data.shortenUrl, 'https://link.coupang.com/a/abc'); assert.equal(made.data.usage.remaining, 19);
  const path = '/v2/providers/affiliate_open_api/apis/openapi/v1/deeplink';
  assert.equal(sent[0].url, 'https://api-gateway.coupang.com' + path); assert.equal(sent[0].options.method, 'post');
  assert.deepEqual(JSON.parse(sent[0].options.payload), { coupangUrls: [url] });
  const signature = createHmac('sha256', 'secret-example').update('261108T012345Z' + 'POST' + path).digest('hex');
  assert.equal(sent[0].options.headers.Authorization, 'CEA algorithm=HmacSHA256, access-key=access-example, signed-date=261108T012345Z, signature=' + signature);
  const again = call(url); assert.equal(again.data.fromCache, true); assert.equal(again.data.usage.remaining, 19); assert.equal(sent.length, 1);
});
test('없는 카테고리·짧은 검색어·모르는 방법은 쿠팡을 부르지 않는다', () => {
  const { sent, call } = coupangEnv();
  assert.match(call({ source: 'best', categoryId: 9999 }).error, /카테고리/); assert.match(call({ source: 'search', keyword: 'a' }).error, /2~50자/);
  assert.match(call({ source: 'search', keyword: 'x'.repeat(51) }).error, /2~50자/); assert.match(call({ source: 'reco' }).error, /찾는 방법/);
  assert.equal(sent.length, 0);
});

// v2.5.0 「루미한테 요청하기」
test('요청은 「요청」 탭을 처음 쓸 때 만들고, 같은 주소가 대기 중이면 두 번 쌓지 않으며 쿠팡 API를 부르지 않는다', () => {
  const env=runtime();const call=(action,payload)=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action,payload})}}).text);
  assert.deepEqual(call('requests',{}).data.requests,[]);
  const first=call('request',{productName:'서울랜드',sourceUrl:'https://trip.coupang.com/tp/products/30000001063207',affiliateUrl:'https://link.coupang.com/a/abc',from:'주소로 만들기'});
  assert.equal(first.ok,true);assert.equal(first.data.duplicate,false);assert.equal(first.data.request.status,'대기');
  assert.deepEqual(env.tabs.get('요청').rows[0],['요청 ID','요청 시각','상태','상품명','쿠팡 주소','파트너스 링크','메모','어디서','템플릿','인스타 형식','초안 영상','초안 커버','초안 올린 때']);
  assert.deepEqual([first.data.request.template,first.data.request.instagramType],['','릴스'],'고르지 않으면 템플릿은 비우고 인스타는 릴스');
  const again=call('request',{sourceUrl:'https://trip.coupang.com/tp/products/30000001063207'});
  assert.equal(again.data.duplicate,true);assert.equal(again.data.request.id,first.data.request.id);
  assert.equal(call('requests',{}).data.requests.length,1);assert.equal(env.fetches(),0);
  assert.equal(env.rows.length,1); // the ledger tab is untouched
});
test('요청은 쿠팡 주소·파트너스 링크 모양을 확인하고, 상태 바꾸기·지우기는 그 줄만 건드린다', () => {
  const env=runtime();const call=(action,payload)=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action,payload})}}).text);
  assert.match(call('request',{sourceUrl:'https://example.com/x'}).error,/쿠팡 상품 주소/);
  assert.match(call('request',{sourceUrl:'https://www.coupang.com/vp/products/1',affiliateUrl:'https://example.com/a'}).error,/link\.coupang\.com/);
  const a=call('request',{sourceUrl:'https://www.coupang.com/vp/products/1'}).data.request;const b=call('request',{sourceUrl:'https://www.coupang.com/vp/products/2',productName:'=SUM(1)'}).data.request;
  assert.equal(env.tabs.get('요청').rows[2][3],'=SUM(1)'); // round trip only; addRequest_ writes it through sheetLiteral_ like the ledger
  assert.match(call('requestUpdate',{id:a.id,status:'끝'}).error,/상태/);
  assert.equal(call('requestUpdate',{id:a.id,status:'완료'}).data.request.status,'완료');
  assert.equal(call('request',{sourceUrl:'https://www.coupang.com/vp/products/1'}).data.duplicate,false); // done → the same product may be asked again
  assert.equal(call('requestUpdate',{id:b.id,delete:true}).data.deleted,true);
  const left=call('requests',{}).data.requests;assert.deepEqual(left.map(r=>r.sourceUrl),['https://www.coupang.com/vp/products/1','https://www.coupang.com/vp/products/1']);
  assert.deepEqual(left.map(r=>r.status),['대기','완료']);
});

// v2.31.0 a fake YouTube (Youtube.js): resumable sessions that remember their bytes, videos, thumbnails. `fault` may answer a call
// itself (return a reply) or break after YouTube did its part (return 'lost': the answer never arrives).
function shortsChannel() {
  const yt = { channel: { id: 'UCR_1QiafbgzUTqjSMNhKhjQ', snippet: { title: 'HikaryVibe' } }, size: 1000, sessions: new Map(), videos: new Map(), thumbs: [], puts: [], fault: () => null, take: Infinity, token: 'owner-token' };
  const reply = (code, body = {}, headers = {}) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body), getAllHeaders: () => headers });
  const refuse = (code, reason, message) => reply(code, { error: { code, message, errors: [{ reason }] } });
  const answer = (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer ' + yt.token);
    const at = new URL(url), step = at.pathname.replace('/upload/youtube/v3/', 'upload:').replace('/youtube/v3/', '');
    if (step === 'playlistItems') return reply(200, { items: [...yt.videos].map(([id, video]) => ({ snippet: { title: video.snippet.title, resourceId: { videoId: id } } })) });
    if (step === 'channels') return reply(200, { items: yt.channel ? [yt.channel] : [] });
    if (step === 'videos') return reply(200, { items: at.searchParams.get('id').split(',').filter(id => yt.videos.has(id)).map(id => ({ id, ...yt.videos.get(id) })) });
    if (step === 'upload:thumbnails/set') { yt.thumbs.push(at.searchParams.get('videoId')); return reply(200); }
    if (options.method === 'post') {
      assert.equal(options.headers['X-Upload-Content-Length'], String(yt.size)); const key = 's' + (yt.sessions.size + 1);
      yt.sessions.set(key, { body: JSON.parse(options.payload), got: 0, id: '' }); return reply(200, {}, { Location: `https://www.googleapis.com/upload/youtube/v3/videos?upload_id=${key}` });
    }
    const session = yt.sessions.get(at.searchParams.get('upload_id')); if (!session) return refuse(404, 'notFound', 'gone');
    const range = options.headers['Content-Range']; yt.puts.push(range);
    const part = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
    if (part) {
      assert.deepEqual([Number(part[1]), Number(part[3])], [session.got, yt.size]); assert.deepEqual([options.payload.from, options.payload.to], [session.got, Number(part[2])], '보낸 바이트와 적은 범위가 같다');
      session.got = Math.min(Number(part[2]) + 1, session.got + yt.take);
    } else { assert.equal(range, 'bytes */' + yt.size); assert.equal(options.payload, ''); }
    if (session.got < yt.size) return reply(308, {}, session.got ? { Range: 'bytes=0-' + (session.got - 1) } : {});
    if (!session.id) { session.id = 'vid0000000' + (yt.videos.size + 1); yt.videos.set(session.id, { status: { uploadStatus: 'uploaded', ...session.body.status }, snippet: session.body.snippet, processingDetails: { processingStatus: 'processing' } }); }
    return reply(201, { id: session.id, status: yt.videos.get(session.id).status });
  };
  yt.fetch = (url, options) => {
    const step = `${options.method || 'get'} ${new URL(url).pathname.split('/v3/')[1]}` + (options.method === 'put' && options.payload === '' ? ' ?' : '');
    const fault = yt.fault(step, refuse); if (fault && fault !== 'lost') return fault;
    const done = answer(url, options); if (fault === 'lost') throw new Error('timeout'); return done;
  };
  yt.file = (url, options) => { // Cloudinary's delivery address: the video in parts, the cover whole
    const blob = extra => ({ getContentType: () => 'image/png', ...extra });
    if (url.includes('/image/')) return { ...reply(200), getBlob: () => blob({ cover: true }) };
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(options.headers.Range).map(Number); const last = Math.min(to, yt.size - 1);
    return { ...reply(206, {}, { 'Content-Range': `bytes ${from}-${last}/${yt.size}` }), getBlob: () => blob({ from, to: last }) };
  };
  return yt;
}
// v2.6.0 「게시」 (Publish.js): Buffer schedules (YouTube: our own upload, v2.31.0), a time trigger records the results, the Cloudinary video goes once all is up.
const VIDEO = 'https://res.cloudinary.com/mycloud/video/upload/v17/hikary/abc.mp4';
const CODE = 'open-sesame';
function publishEnv({ fail = {} } = {}) {
  const env = runtime();
  for (const [key, value] of Object.entries({ BUFFER_API_KEY: 'buffer-example', CLOUDINARY_CLOUD_NAME: 'mycloud', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'cloud-secret', PUBLISH_CODE: CODE })) env.props.set(key, value);
  env.context.METRICS_HOUR = 24; // v2.15.0: no daily metrics read unless a test asks (the real hour would make runs differ)
  env.props.set('CLOUDINARY_USAGE', JSON.stringify({ fetchedAt: Date.now(), credits: { used: 1, limit: 25, percent: 4 } })); // v2.23.0: fresh, so status does not read usage here
  const sent = []; const posts = new Map(); let next = 0; const limit = { on: false }; const yt = shortsChannel();
  const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
  env.context.UrlFetchApp.fetch = (url, options) => {
    sent.push({ url, options });
    if (url.startsWith('https://api.cloudinary.com/')) return reply(200, { result: 'ok' });
    if (url.startsWith('https://www.googleapis.com/')) return yt.fetch(url, options);
    if (url.startsWith('https://res.cloudinary.com/mycloud/')) return yt.file(url, options);
    assert.equal(url, 'https://api.buffer.com');
    if (limit.on) return reply(429, { errors: [{ message: 'Too many requests from this client.', extensions: { code: 'RATE_LIMIT_EXCEEDED', window: '24h' } }] });
    const query = JSON.parse(options.payload).query;
    if (query.includes('account {')) return reply(200, { data: { account: { organizations: [{ id: 'org1' }] } } });
    if (query.includes('channels(')) return reply(200, { data: { channels: [{ id: 'yt1', service: 'youtube', isDisconnected: false }, { id: 'ig1', service: 'instagram', isDisconnected: false }, { id: 'tt1', service: 'tiktok', isDisconnected: false }, { id: 'li1', service: 'linkedin', isDisconnected: false }] } });
    if (query.startsWith('mutation')) {
      const channel = /channelId: "([^"]+)"/.exec(query)[1];
      if (fail[channel]) return reply(200, { data: { createPost: { message: fail[channel] } } });
      const id = 'post' + (++next); posts.set(id, { status: 'scheduled', dueAt: /dueAt: "([^"]+)"/.exec(query)[1] });
      return reply(200, { data: { createPost: { post: { id } } } });
    }
    // One post (`post(…)`) or several under aliases (`p0: post(…) p1: post(…)`, v2.14.0). One missing post empties the whole answer (seen 2026-12-29); only the first is named here, the harder case.
    const asked = [...query.matchAll(/(?:(p\d+): )?post\(input: \{ id: "([^"]+)" \}\)/g)];
    if (asked.length === 1 && !asked[0][1]) { const id = asked[0][2]; return posts.has(id) ? reply(200, { data: { post: posts.get(id) } }) : reply(200, { errors: [{ message: 'Post not found' }] }); }
    const data = {}; const errors = [];
    for (const [, alias, id] of asked) { data[alias] = posts.get(id) ?? null; if (!posts.has(id) && !errors.length) errors.push({ message: 'Post not found', path: [alias], extensions: { code: 'NOT_FOUND' } }); }
    return reply(200, errors.length ? { data: null, errors } : { data });
  };
  const input = { ...sample(), youtube: '제목: 여기 어디게? #여행\n\n설명 본문', instagram: '인스타 글', tiktok: '틱톡 글', videoUrl: VIDEO, videoDate: new Date(Date.now() + 9 * 3600e3 - 864e5).toISOString().slice(0, 16).replace('T', ' ') /* yesterday KST: a fixed date went past the 30-day keep */ };
  env.context.saveEntry_(input);
  const entry = () => env.context.readEntries_()[0];
  const dueAt = new Date(Date.now() + 3600e3).toISOString();
  const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'publish', payload: { id: input.id, revision: entry().revision, dueAt, code: CODE, ...payload } }) } }).text);
  const mutations = () => sent.filter(item => item.url === 'https://api.buffer.com' && JSON.parse(item.options.payload).query.startsWith('mutation')).map(item => JSON.parse(item.options.payload).query);
  // v2.14.0: the sync asks only about places whose time has passed — move every 예약됨 place's time into the past.
  const due = () => { const now = entry(); env.context.saveEntry_({ ...now, ...Object.fromEntries(['youtube', 'instagram', 'tiktok'].filter(p => now[p + 'Status'] === '예약됨').map(p => [p + 'Date', '2026-01-02 08:45'])) }); };
  return { env, sent, posts, call, entry, input, dueAt, mutations, due, limit, yt };
}
test('v2.6.0 게시는 비밀번호가 맞아야 하고, 5번 틀리면 1시간 막으며 그동안 Buffer를 부르지 않는다', () => {
  const { env, sent, call } = publishEnv();
  assert.match(call({ platforms: ['youtube'], code: undefined }).error, /맞지 않아요/);
  for (let i = 0; i < 4; i++) assert.match(call({ platforms: ['youtube'], code: 'wrong' }).error, /맞지 않아요/);
  assert.match(call({ platforms: ['youtube'] }).error, /5번 틀려서/, '맞는 비밀번호도 1시간 동안은 막는다');
  assert.equal(sent.length, 0);
  const fresh = publishEnv(); fresh.env.props.delete('PUBLISH_CODE');
  assert.match(fresh.call({ platforms: ['youtube'] }).error, /PUBLISH_CODE/); assert.equal(fresh.sent.length, 0);
});
test('v2.6.0 게시는 고른 곳마다 Buffer 예약을 걸고 예약됨·예약 ID·시간을 남기며, 다시 걸지 않는다', () => {
  const { sent, call, entry, dueAt, mutations } = publishEnv();
  const result = call({ platforms: ['youtube', 'instagram', 'tiktok'] });
  assert.equal(result.ok, true); assert.deepEqual(Object.values(result.data.results).map(item => item.ok), [true, true, true]);
  const [instagram, tiktok] = mutations(); assert.equal(mutations().length, 2, '유튜브는 Buffer에 걸지 않는다 (v2.31.0)');
  assert.match(instagram, /channelId: "ig1"/); assert.match(instagram, /text: "인스타 글"/); assert.match(instagram, /instagram: \{ type: reel, shouldShareToFeed: true \}/); assert.match(instagram, /thumbnailOffset: 100 /);
  assert.match(tiktok, /channelId: "tt1"/); assert.match(tiktok, /text: "틱톡 글"/); assert.match(tiktok, /thumbnailOffset: 100 /);
  for (const query of mutations()) { assert.match(query, /schedulingType: automatic, mode: customScheduled/); assert.ok(query.includes(`dueAt: "${dueAt}"`)); assert.ok(query.includes(`url: "${VIDEO}"`)); }
  assert.equal(sent[0].options.headers.Authorization, 'Bearer buffer-example');
  const saved = entry();
  assert.deepEqual([saved.youtubeStatus, saved.instagramStatus, saved.tiktokStatus, saved.carouselStatus], ['예약됨', '예약됨', '예약됨', '미업로드']);
  assert.deepEqual([saved.youtubePostId, saved.instagramPostId, saved.tiktokPostId], ['upload', 'post1', 'post2']);
  assert.equal(saved.youtubeDate, new Date(dueAt).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16));
  assert.match(call({ platforms: ['tiktok'] }).error, /이미 예약됨/); assert.equal(mutations().length, 2);
});
test('v2.6.0 한 곳이 실패해도 나머지는 예약하고, 우리 Cloudinary 영상·시간·revision이 맞지 않으면 Buffer를 부르지 않는다', () => {
  const { env, call, entry, input, mutations, sent } = publishEnv({ fail: { tt1: 'Video is too short' } });
  const result = call({ platforms: ['youtube', 'tiktok'] }).data.results;
  assert.equal(result.youtube.ok, true); assert.equal(result.tiktok.ok, false); assert.match(result.tiktok.error, /Video is too short/);
  const saved = entry(); assert.equal(saved.youtubeStatus, '예약됨'); assert.equal(saved.tiktokStatus, '오류'); assert.match(saved.publishError, /^TikTok: .*Video is too short$/m);
  const before = sent.length;
  assert.match(call({ platforms: ['instagram'], revision: 'old' }).error, /시트 내용이 변경/);
  assert.match(call({ platforms: ['instagram'], dueAt: new Date(Date.now() + 60e3).toISOString() }).error, /2분 뒤/);
  assert.match(call({ platforms: ['instagram', 'instagram'] }).error, /올릴 곳/); assert.match(call({ platforms: ['carousel'] }).error, /올릴 곳/);
  for (const url of ['https://evil.invalid/v.mp4', 'https://res.cloudinary.com/othercloud/video/upload/v1/hikary/abc.mp4']) {
    env.context.saveEntry_({ ...entry(), videoUrl: url });
    assert.match(call({ platforms: ['instagram'] }).error, /게시할 영상이 없어요/);
  }
  assert.equal(sent.length, before); assert.equal(mutations().length, 1); assert.equal(input.id, entry().id);
});
test('v2.6.0 결과 받기: 게시됨은 업로드완료·링크·시간, 실패는 오류, 모두 올라가거나 보류면 Cloudinary 영상을 지운다', () => {
  const { env, sent, posts, call, entry, due } = publishEnv();
  env.context.saveEntry_({ ...entry(), youtubeStatus: '예약됨', youtubeDate: '2026-01-02 08:45', youtubePostId: '6930a1b2c3d4e5f607182930' }); // a YouTube post Buffer took before v2.31.0
  posts.set('6930a1b2c3d4e5f607182930', { status: 'sent', sentAt: '2026-11-12T09:00:00.000Z', externalLink: 'https://www.youtube.com/watch?v=abc' });
  call({ platforms: ['instagram', 'tiktok'] }); due();
  posts.set('post1', { status: 'error', error: { message: 'Instagram rejected the video' } });
  env.context.syncPublishing();
  let saved = entry();
  assert.deepEqual([saved.youtubeStatus, saved.youtubeDate, saved.youtubeLink], ['업로드완료', '2026-11-12 18:00', 'https://www.youtube.com/watch?v=abc']);
  assert.equal(saved.instagramStatus, '오류'); assert.match(saved.publishError, /^인스타 릴스: Buffer 게시 실패 — Instagram rejected the video$/m);
  assert.equal(saved.tiktokStatus, '예약됨'); assert.equal(saved.videoUrl, VIDEO, '예약이 남아 있으면 영상을 지우지 않는다');
  assert.ok(!sent.some(item => item.url.startsWith('https://api.cloudinary.com/')));
  posts.set('post2', { status: 'sent', sentAt: '2026-11-12T09:01:00.000Z', externalLink: 'https://www.tiktok.com/@hikary.vibe/video/1' });
  env.context.saveEntry_({ ...entry(), instagramStatus: '보류' });
  due(); env.context.syncPublishing(); // the fake post2 kept its future dueAt, which the first run wrote back
  saved = entry(); assert.equal(saved.tiktokStatus, '업로드완료'); assert.equal(saved.videoUrl, ''); assert.equal(saved.videoDate, '');
  const destroy = sent.find(item => item.url.startsWith('https://api.cloudinary.com/'));
  assert.equal(destroy.url, 'https://api.cloudinary.com/v1_1/mycloud/video/destroy');
  const { public_id, timestamp, signature, api_key, invalidate } = destroy.options.payload;
  assert.deepEqual([public_id, api_key, invalidate], ['hikary/abc', '123', 'true']);
  assert.equal(signature, createHash('sha1').update(`invalidate=true&public_id=hikary/abc&timestamp=${timestamp}cloud-secret`).digest('hex'));
  const count = sent.length; env.context.syncPublishing(); assert.equal(sent.length, count, '기다리는 예약이 없으면 아무도 부르지 않는다');
});
test('v2.6.0 손으로 지운 기록이어도 Buffer에 예약이 남아 있으면 두 번 걸지 않고, Buffer에서 지운 예약은 오류로 남긴다', () => {
  const { env, posts, call, entry, mutations, due } = publishEnv();
  call({ platforms: ['tiktok'] });
  env.context.saveEntry_({ ...entry(), tiktokStatus: '미업로드', tiktokDate: '' });
  const again = call({ platforms: ['tiktok'] }).data.results.tiktok;
  assert.equal(again.ok, false); assert.match(again.error, /이미 Buffer에 예약돼/); assert.equal(mutations().length, 1); assert.equal(entry().tiktokStatus, '예약됨');
  posts.delete('post1'); due(); env.context.syncPublishing();
  assert.equal(entry().tiktokStatus, '오류'); assert.match(entry().publishError, /^TikTok: Buffer에서 예약을 찾지 못했어요/m);
  call({ platforms: ['tiktok'] }); assert.equal(mutations().length, 2, '오류였던 곳은 다시 걸 수 있다'); assert.equal(entry().tiktokPostId, 'post2');
});
test('v2.6.0 등록 도구의 저장은 영상·예약 칸을 비워 보내도 시트 값을 지키고, 30일 지난 영상은 남은 곳이 있어도 정리한다', () => {
  const { env, sent, entry, input } = publishEnv();
  env.context.saveEntry_({ ...input, notes: '메모', revision: entry().revision, videoUrl: undefined, videoDate: undefined });
  assert.equal(entry().videoUrl, VIDEO); assert.equal(entry().notes, '메모');
  assert.throws(() => env.context.saveEntry_({ ...sample(), videoUrl: 'javascript:alert(1)' }), /https/);
  assert.throws(() => env.context.saveEntry_({ ...sample(), youtubePostId: 'a"b' }), /예약 ID/);
  env.context.syncPublishing(); assert.equal(entry().videoUrl, VIDEO, '30일 전이면 그대로');
  env.context.saveEntry_({ ...entry(), videoDate: '2026-01-01 09:00' });
  env.context.syncPublishing(); assert.equal(entry().videoUrl, ''); assert.equal(sent.filter(item => item.url.startsWith('https://api.cloudinary.com/')).length, 1);
});
// v2.31.0 유튜브 직접 예약 (Youtube.js): 「게시」 records, the trigger uploads as private + publishAt. The one thing that must never happen
// is the same video twice, so every way a run can break is played here against a YouTube that remembers its sessions.
const kstText = ms => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
const COVER = 'https://res.cloudinary.com/mycloud/image/upload/v17/hikary/covers/abc.png';
test('v2.31.0 유튜브: 게시는 기록만 하고, 트리거가 비공개 + 예약 시각으로 올린 뒤 썸네일을 넣고, 공개되면 업로드완료·날짜·링크를 채운다', () => {
  const { env, sent, call, entry, dueAt, yt, mutations } = publishEnv(); env.context.saveEntry_({ ...entry(), coverUrl: COVER });
  assert.deepEqual(call({ platforms: ['youtube'] }).data.results, { youtube: { ok: true } });
  assert.equal(sent.length, 0, '「게시」는 아무것도 부르지 않는다'); assert.deepEqual([entry().youtubeStatus, entry().youtubePostId, entry().youtubeDate], ['예약됨', 'upload', kstText(dueAt)]);
  env.context.syncPublishing();
  assert.equal(yt.sessions.size, 1); assert.deepEqual(yt.puts, ['bytes 0-999/1000']); assert.equal(mutations().length, 0);
  const { snippet, status } = yt.sessions.get('s1').body;
  assert.deepEqual(snippet, { title: '여기 어디게? #여행', description: '설명 본문', categoryId: '19', defaultLanguage: 'ko', defaultAudioLanguage: 'ko' });
  assert.deepEqual(status, { privacyStatus: 'private', publishAt: new Date(Math.floor(Date.parse(dueAt) / 60e3) * 60e3).toISOString(), selfDeclaredMadeForKids: false }, 'AI·유료 광고 값은 넣지 않는다');
  assert.deepEqual([entry().youtubeStatus, entry().youtubePostId, entry().publishError], ['예약됨', 'vid00000001', '']);
  env.context.syncPublishing(); assert.equal(yt.sessions.size, 1, '다시 돌아도 다시 올리지 않는다'); assert.equal(yt.thumbs.length, 0, '처리 중이면 썸네일을 기다린다');
  yt.videos.get('vid00000001').processingDetails.processingStatus = 'succeeded'; env.context.syncPublishing();
  assert.deepEqual(yt.thumbs, ['vid00000001']); assert.equal(env.props.get('YOUTUBE_JOBS'), '{}');
  const calls = sent.length; env.context.syncPublishing(); assert.equal(sent.length, calls, '기다릴 것이 없으면 시각 전에는 부르지 않는다');
  // 시각이 지났다: 아직 비공개면(1시간 안) 기다리고, 공개되면 채운다. 다른 곳이 보류면 Cloudinary 영상도 지운다.
  const past = Date.now() - 5 * 60e3; const video = yt.videos.get('vid00000001');
  env.context.saveEntry_({ ...entry(), youtubeDate: kstText(past), instagramStatus: '보류', tiktokStatus: '보류' }); video.status.publishAt = new Date(past).toISOString();
  env.context.syncPublishing(); assert.equal(entry().youtubeStatus, '예약됨'); assert.equal(entry().videoUrl, VIDEO);
  video.status = { uploadStatus: 'processed', privacyStatus: 'public' }; video.snippet.publishedAt = '2026-12-29T22:55:03Z';
  env.context.syncPublishing();
  assert.deepEqual([entry().youtubeStatus, entry().youtubeDate, entry().youtubeLink, entry().videoUrl], ['업로드완료', '2026-12-30 07:55', 'https://www.youtube.com/shorts/vid00000001', '']);
});
test('v2.31.0 유튜브: 어디서 끊겨도 같은 영상을 두 번 올리지 않는다', () => {
  const start = () => { const p = publishEnv(); p.call({ platforms: ['youtube'] }); p.run = () => p.env.context.syncPublishing(); return p; };
  const once = p => { assert.deepEqual([p.entry().youtubeStatus, p.entry().youtubePostId, p.entry().publishError], ['예약됨', 'vid00000001', '']); assert.equal(p.yt.videos.size, 1); };
  // 다 올라갔는데 답을 못 받았다 → 다음 번에 그 자리에 물어 번호만 가져온다
  let p = start(); p.yt.fault = step => step === 'put videos' && 'lost'; p.run();
  assert.equal(p.yt.videos.size, 1); assert.equal(p.entry().youtubePostId, 'upload'); assert.match(p.entry().publishError, /^YouTube: 유튜브에 연결하지 못했어요\. 10분 뒤에 다시 올려요\.$/);
  p.run(); p.yt.fault = () => null; p.run(); once(p); assert.equal(p.yt.sessions.size, 1); assert.deepEqual(p.yt.puts.slice(1), ['bytes */1000']);
  // 다 올라갔는데 운영대장에 적기 전에 실행이 끊겼다
  p = start(); const write = p.env.context.writeEntry_; p.env.context.writeEntry_ = () => { throw new Error('Exceeded maximum execution time'); }; p.run(); p.env.context.writeEntry_ = write;
  assert.equal(p.yt.videos.size, 1); assert.equal(p.entry().youtubePostId, 'upload'); p.run(); once(p); assert.equal(p.yt.sessions.size, 1);
  // 뜻밖의 오류여도 자리를 버리지 않는다
  p = start(); p.yt.fault = step => step === 'put videos' && {}; p.run(); assert.match(p.entry().publishError, /유튜브에 올리는 중 오류가 났어요\. 10분 뒤에 다시 올려요/); p.yt.fault = () => null; p.run(); once(p); assert.equal(p.yt.sessions.size, 1);
  // 그 사이 제목을 비워도 먼저 물어본다
  p = start(); p.yt.fault = step => step === 'put videos' && 'lost'; p.run(); p.yt.fault = () => null; p.env.context.saveEntry_({ ...p.entry(), youtube: '' }); p.run(); once(p); assert.equal(p.yt.sessions.size, 1);
  // 반쯤 올라가다 끊겼다 → 같은 자리에 나머지만
  p = start(); p.yt.take = 600; p.yt.fault = step => step === 'put videos' && 'lost'; p.run(); assert.equal(p.yt.videos.size, 0);
  p.yt.take = Infinity; p.yt.fault = () => null; p.run(); once(p); assert.equal(p.yt.sessions.size, 1); assert.deepEqual(p.yt.puts, ['bytes 0-999/1000', 'bytes */1000', 'bytes 600-999/1000']);
  // 유튜브가 조각만 받았다고(308) 바로 답하면 이어서 끝낸다
  p = start(); p.yt.take = 600; p.run(); once(p); assert.deepEqual(p.yt.puts, ['bytes 0-999/1000', 'bytes 600-999/1000']);
  // 반쯤 올라간 뒤 제목을 고쳤다 → 그 자리는 버리고(영상이 안 된다) 새 글로 하나만
  p = start(); p.yt.take = 600; p.yt.fault = step => step === 'put videos' && 'lost'; p.run(); p.yt.take = Infinity; p.yt.fault = () => null;
  p.env.context.saveEntry_({ ...p.entry(), youtube: '제목: 고친 제목\n\n본문' }); p.run(); once(p); assert.equal(p.yt.videos.get('vid00000001').snippet.title, '고친 제목');
  // 자리가 없어졌다(404): 올라갔는지 알 수 없으니 다시 올리지 않고 사람에게 묻는다
  p = start(); p.yt.fault = step => step === 'put videos' && 'lost'; p.run(); p.yt.fault = () => null; p.yt.sessions.clear(); p.run();
  assert.equal(p.entry().youtubeStatus, '오류'); assert.match(p.entry().publishError, /유튜브 스튜디오에 이 영상이 없을 때만 다시 게시해 주세요/); assert.equal(p.yt.sessions.size, 0); p.run(); assert.equal(p.yt.sessions.size, 0);
  // 자리를 적어 둔 속성을 못 읽으면 그 실행은 아무것도 하지 않는다
  p = start(); p.yt.fault = step => step === 'put videos' && 'lost'; p.run(); p.yt.fault = () => null; const jobs = p.env.props.get('YOUTUBE_JOBS'); p.env.props.set('YOUTUBE_JOBS', '{broken'); p.run();
  assert.equal(p.yt.sessions.size, 1); assert.equal(p.entry().youtubePostId, 'upload'); p.env.props.set('YOUTUBE_JOBS', jobs); p.run(); once(p);
  // 기록을 손으로 지우고 다시 게시해도, 유튜브에 있으면 올리지 않는다. 스튜디오에서 지웠으면 새로 올린다
  p = start(); p.run(); p.env.context.saveEntry_({ ...p.entry(), youtubeStatus: '미업로드', youtubeDate: '' });
  let again = p.call({ platforms: ['youtube'] }).data.results.youtube; assert.equal(again.ok, false); assert.match(again.error, /이미 유튜브에 올라가 있어서/); p.run(); once(p);
  p.yt.videos.clear(); p.env.context.saveEntry_({ ...p.entry(), youtubeStatus: '미업로드', youtubeDate: '' }); again = p.call({ platforms: ['youtube'] }).data.results.youtube; assert.equal(again.ok, true); assert.equal(p.entry().youtubePostId, 'upload');
});
test('v2.31.0 유튜브: 다른 채널·손으로 고른 예약됨·6시간 지난 것은 올리지 않고, 잠깐의 오류는 10분 뒤에 다시 하며, 글이 안 맞으면 게시에서 막는다', () => {
  const start = () => { const p = publishEnv(); p.call({ platforms: ['youtube'] }); p.run = () => p.env.context.syncPublishing(); return p; };
  let p = start(); p.yt.channel = { id: 'UCF0h5zdcpsJAx7m4wITKscA', snippet: { title: '말랑이 스토리' } }; p.run();
  assert.equal(p.yt.sessions.size, 0); assert.equal(p.entry().youtubeStatus, '오류'); assert.match(p.entry().publishError, /HikaryVibe가 아니에요 \(말랑이 스토리\)/);
  p = publishEnv(); p.env.context.saveEntry_({ ...p.entry(), youtubeStatus: '예약됨', youtubeDate: kstText(Date.now() + 36e5) }); p.env.context.syncPublishing();
  assert.equal(p.sent.length, 0, '✎에서 손으로 「예약됨」만 고른 줄은 올리지 않는다');
  p = start(); p.yt.fault = (step, refuse) => step === 'post videos' && refuse(403, 'quotaExceeded', 'The request cannot be completed because you have exceeded your <a href="/x">quota</a>.'); p.run();
  assert.deepEqual([p.entry().youtubeStatus, p.entry().youtubePostId], ['예약됨', 'upload']); assert.match(p.entry().publishError, /exceeded your quota\. 10분 뒤에 다시 올려요\.$/);
  p.yt.fault = () => null; p.run(); assert.equal(p.entry().youtubePostId, 'vid00000001'); assert.equal(p.entry().publishError, '');
  p = start(); p.yt.fault = (step, refuse) => step === 'get channels' && refuse(403, 'insufficientPermissions', 'Request had insufficient authentication scopes.'); p.run(); assert.match(p.entry().publishError, /youtubeCheck를 실행해/);
  p = start(); p.yt.fault = (step, refuse) => step === 'post videos' && refuse(400, 'invalidTitle', 'bad title'); p.run(); assert.equal(p.entry().youtubeStatus, '오류'); p.run(); assert.equal(p.yt.sessions.size, 0);
  p = start(); p.env.context.saveEntry_({ ...p.entry(), youtubeDate: kstText(Date.now() - 7 * 36e5) }); p.run(); assert.equal(p.yt.sessions.size, 0); assert.match(p.entry().publishError, /6시간 넘게 지나 올리지 않았어요/);
  p = start(); p.env.context.saveEntry_({ ...p.entry(), youtubeDate: '' }); p.run(); assert.equal(p.yt.sessions.size, 0, '시각을 지운 줄이 바로 공개되면 안 된다'); assert.equal(p.entry().youtubeStatus, '오류');
  // 시각이 막 지난 것(트리거가 10분마다 돈다)은 바로 공개로 올린다. 첫 줄이 막혀도 다음 상품은 올라간다
  p = start(); p.env.context.saveEntry_({ ...p.entry(), youtubeDate: kstText(Date.now() - 4 * 60e3) }); p.run(); assert.deepEqual(p.yt.sessions.get('s1').body.status, { privacyStatus: 'public', selfDeclaredMadeForKids: false });
  p = start(); const other = p.env.context.saveEntry_({ ...sample(), category: '생활', youtube: '제목: 다음 상품', videoUrl: VIDEO, youtubeStatus: '예약됨', youtubeDate: kstText(Date.now() + 864e5), youtubePostId: 'upload' });
  let first = true; p.yt.fault = (step, refuse) => step === 'post videos' && first && !(first = false) && refuse(500, 'backendError', 'oops'); p.run();
  const row = p.env.context.readEntries_().find(e => e.id === other.id); assert.equal(row.youtubePostId, 'vid00000001'); assert.deepEqual([p.yt.sessions.get('s1').body.snippet.categoryId, p.yt.sessions.get('s1').body.snippet.description], ['22', '다음 상품']);
  for (const [text, why] of [['본문만', /제목이 없어요/], ['제목: ' + '가'.repeat(101), /100자/], ['제목: 좋은 <것>', /< >/], ['제목: ㄱ\n\n' + '가'.repeat(5001), /5,000자/]]) {
    p = publishEnv(); p.env.context.saveEntry_({ ...p.entry(), youtube: text }); assert.match(p.call({ platforms: ['youtube'] }).data.results.youtube.error, why); assert.equal(p.entry().youtubeStatus, '오류');
  }
  p = publishEnv(); assert.match(p.call({ platforms: ['youtube'], dueAt: new Date(Date.now() + 5 * 60e3).toISOString() }).data.results.youtube.note, /몇 분 늦게/);
});
test('v2.31.0 유튜브 결과: 거절·처리 실패·삭제·비공개로 남음은 오류와 이유, 스튜디오에서 옮긴 시각은 따라가고, 확인을 못 하면 다시 한다', () => {
  const at = status => {
    const p = publishEnv(); p.env.context.saveEntry_({ ...p.entry(), youtubeStatus: '예약됨', youtubeDate: kstText(Date.now() - 2 * 36e5), youtubePostId: 'vid00000009' });
    if (status) p.yt.videos.set('vid00000009', { status, snippet: {} }); p.env.context.syncPublishing(); return p;
  };
  for (const [status, why] of [[{ uploadStatus: 'rejected', rejectionReason: 'duplicate' }, /거절했어요 \(duplicate\)/], [{ uploadStatus: 'failed', failureReason: 'codec' }, /처리하지 못했어요 \(codec\)/], [null, /영상을 찾지 못했어요/],
    [{ uploadStatus: 'processed', privacyStatus: 'private' }, /아직 비공개예요/], [{ uploadStatus: 'processed', privacyStatus: 'private', publishAt: new Date(Date.now() - 2 * 36e5).toISOString() }, /아직 비공개예요/]]) {
    const p = at(status); assert.equal(p.entry().youtubeStatus, '오류'); assert.match(p.entry().publishError, why); assert.equal(p.entry().videoUrl, VIDEO);
  }
  const moved = new Date(Date.now() + 864e5); assert.deepEqual([at({ uploadStatus: 'processed', privacyStatus: 'private', publishAt: moved.toISOString() })].map(p => [p.entry().youtubeStatus, p.entry().youtubeDate])[0], ['예약됨', kstText(moved)]);
  const p = publishEnv(); p.env.context.saveEntry_({ ...p.entry(), youtubeStatus: '예약됨', youtubeDate: kstText(Date.now() - 36e5), youtubePostId: 'vid00000009' }); p.yt.fault = (step, refuse) => refuse(503, 'backendError', 'try later');
  p.env.context.syncPublishing(); assert.equal(p.entry().youtubeStatus, '예약됨'); assert.match(p.entry().publishError, /try later\. 10분 뒤에 다시 확인해요/);
});
test('v2.31.0 유튜브 썸네일: 못 넣어도 예약은 살리고 이유를 남기며, 잠깐의 오류는 다시 한다', () => {
  const start = fault => { const p = publishEnv(); p.env.context.saveEntry_({ ...p.entry(), coverUrl: COVER }); p.call({ platforms: ['youtube'] }); p.env.context.syncPublishing(); p.yt.videos.get('vid00000001').processingDetails.processingStatus = 'succeeded'; p.yt.fault = fault; p.env.context.syncPublishing(); return p; };
  let p = start((step, refuse) => step === 'post thumbnails/set' && refuse(403, 'forbidden', "The authenticated user doesn't have permissions to upload and set custom video thumbnails."));
  assert.equal(p.entry().youtubeStatus, '예약됨'); assert.match(p.entry().publishError, /^YouTube: 썸네일을 못 넣었어요 \(예약은 그대로예요\) — /); assert.equal(p.env.props.get('YOUTUBE_JOBS'), '{}', '다시 하지 않는다');
  p.env.context.saveEntry_({ ...p.entry(), youtubeDate: kstText(Date.now() - 60e3) }); p.yt.videos.get('vid00000001').status = { privacyStatus: 'public' }; p.yt.fault = () => null; p.env.context.syncPublishing();
  assert.equal(p.entry().youtubeStatus, '업로드완료'); assert.match(p.entry().publishError, /썸네일을 못 넣었어요/, '공개된 뒤에도 이유는 남는다');
  p = start((step, refuse) => step === 'post thumbnails/set' && refuse(500, 'backendError', 'oops')); assert.equal(p.entry().publishError, ''); p.yt.fault = () => null; p.env.context.syncPublishing(); assert.deepEqual(p.yt.thumbs, ['vid00000001']);
});
test('v2.31.0 유튜브 지표는 게시물 링크로 유튜브에 묻고(손으로 올린 것도), 실패해도 Buffer 쪽 숫자는 남긴다', () => {
  const { env, posts, entry, yt } = publishEnv(); const when = kstText(Date.now() - 864e5); env.context.METRICS_HOUR = 0;
  env.context.saveEntry_({ ...entry(), youtubeStatus: '업로드완료', youtubeDate: when, youtubeLink: 'https://www.youtube.com/shorts/vid00000009', instagramStatus: '업로드완료', instagramDate: when, instagramPostId: 'ig-old' });
  posts.set('ig-old', { status: 'sent', sentAt: new Date(Date.now() - 864e5).toISOString(), metricsUpdatedAt: new Date().toISOString(), metrics: [{ type: 'views', value: 50 }] });
  yt.videos.set('vid00000009', { statistics: { viewCount: '1234', commentCount: '2' } }); env.context.syncPublishing();
  let metrics = JSON.parse(entry().metrics); assert.deepEqual([metrics.youtube, metrics.instagram], [{ views: 1234, comments: 2 }, { views: 50 }], '숨긴 좋아요는 비운다'); assert.match(metrics.at.youtube, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/); assert.equal(env.props.has('METRICS_ERROR'), false);
  env.props.delete('METRICS_DAY'); posts.get('ig-old').metrics[0].value = 60; yt.fault = (step, refuse) => refuse(403, 'quotaExceeded', 'quota'); env.context.syncPublishing();
  metrics = JSON.parse(entry().metrics); assert.deepEqual([metrics.youtube.views, metrics.instagram.views], [1234, 60]); assert.deepEqual([JSON.parse(env.props.get('METRICS_ERROR')).missed, JSON.parse(env.props.get('METRICS_ERROR')).total], [1, 2]); assert.ok(env.props.get('METRICS_DAY'));
});
test('v2.31.0 moveYoutube는 Buffer에서 지운 303~308만 07:55로 옮기고 두 번 돌려도 그대로이며, youtubeCheck는 허용을 청하고 채널을 확인한다', () => {
  const { env, posts, sent, yt } = publishEnv(); const day = n => kstText(Date.now() + n * 864e5).slice(0, 10); let said = ''; env.context.console.info = text => { said = text; };
  env.context.MOVE_YOUTUBE = Object.fromEntries([303, 304, 305, 306, 307, 308].map((no, i) => [no, day(i + 1)]));
  const id = no => `6930a1b2c3d4e5f607182${no}`; const add = (no, extra) => env.context.saveEntry_({ ...sample(), inpockNo: String(no), youtube: '제목: 상품 ' + no, videoUrl: VIDEO, youtubeStatus: '예약됨', youtubeDate: day(9) + ' 08:13', youtubePostId: id(no), ...extra });
  add(303); add(304, { youtubeStatus: '오류', publishError: 'YouTube: Buffer에서 예약을 찾지 못했어요.\nTikTok: 남는 줄' }); add(305, { youtubeStatus: '업로드완료', youtubeLink: 'https://www.youtube.com/shorts/vid00000005' }); add(306); add(307, { videoUrl: '' }); add(309);
  posts.set(id(306), { status: 'scheduled' });
  const row = no => env.context.readEntries_().find(e => e.inpockNo === String(no)); const state = () => [303, 304, 305, 306, 307, 309].map(no => [row(no).youtubePostId, row(no).youtubeDate]);
  const log = env.context.moveYoutube(); assert.equal(log.length, 5); assert.equal(said, log.join('\n'));
  assert.deepEqual([row(303).youtubePostId, row(303).youtubeStatus, row(303).youtubeDate], ['upload', '예약됨', day(1) + ' 07:55']);
  assert.deepEqual([row(304).youtubePostId, row(304).youtubeStatus, row(304).publishError], ['upload', '예약됨', 'TikTok: 남는 줄']);
  assert.deepEqual([row(305).youtubeStatus, row(306).youtubePostId, row(307).youtubePostId, row(309).youtubePostId], ['업로드완료', id(306), id(307), id(309)]);
  const before = state(); assert.ok(env.context.moveYoutube().every(line => /건너뜀/.test(line))); assert.deepEqual(state(), before);
  env.context.syncPublishing(); assert.equal(yt.videos.size, 2); const moved = state(); assert.ok(env.context.moveYoutube().every(line => /건너뜀/.test(line))); env.context.syncPublishing(); assert.equal(yt.videos.size, 2, '올라간 뒤 또 돌려도 두 번 올라가지 않는다'); assert.deepEqual(state(), moved);
  const writes = env.writes(); env.cache.set('BUFFER_LIMITED', '2026-12-29 10:00'); assert.throws(() => env.context.moveYoutube(), /Buffer/); assert.equal(env.writes(), writes, 'Buffer에 물을 수 없으면 아무것도 바꾸지 않는다');
  const asked = []; env.context.ScriptApp.requireScopes = (mode, scopes) => asked.push(mode, ...scopes); const uploads = yt.sessions.size;
  assert.equal(env.context.youtubeCheck(), 'HikaryVibe'); assert.deepEqual(asked, ['FULL', 'https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly']); assert.match(said, /^✅ .*HikaryVibe/);
  yt.channel = null; assert.throws(() => env.context.youtubeCheck(), /채널 없음/); assert.equal(yt.sessions.size, uploads); assert.ok(sent.every(item => !/owner-token/.test(item.url)));
  const manifest = JSON.parse(readFileSync(new URL('../backend/appsscript.json', import.meta.url), 'utf8')); for (const scope of asked.slice(1, 3)) assert.ok(manifest.oauthScopes.includes(scope));
});

// v2.7.0 login (Auth.js)
function authEnv() {
  const env = runtime(); env.props.set('LOGIN_ID', 'hikary'); env.props.set('LOGIN_PASSWORD', 'pass-word-123');
  const call = (action, payload = {}, token = null) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).text);
  const login = () => call('login', { id: 'hikary', password: 'pass-word-123' }).data.token;
  return { env, call, login };
}
test('v2.7.0 로그인 없이는 목록·저장·상품 찾기·게시를 모두 거절하고 시트·외부 호출을 하지 않는다', () => {
  const { env, call } = authEnv();
  for (const action of ['status', 'list', 'save', 'delete', 'products', 'link', 'request', 'requests', 'requestUpdate', 'publish', 'logout', 'analyze', 'unknown']) {
    const result = call(action, sample()); assert.equal(result.ok, false, action); assert.equal(result.auth, true, action); assert.match(result.error, /로그인이 필요/);
  }
  assert.equal(call('list', {}, 'x'.repeat(64)).auth, true, '모르는 토큰');
  assert.equal(env.writes(), 0); assert.equal(env.fetches(), 0);
});
test('v2.7.0 로그인하면 세션 토큰으로 쓰고(토큰은 해시로만 저장), 5번 틀리면 맞아도 1시간 막는다', () => {
  const { env, call } = authEnv();
  const ok = call('login', { id: ' hikary ', password: 'pass-word-123' });
  assert.equal(ok.ok, true); assert.match(ok.data.token, /^[a-f0-9]{64}$/); assert.equal(ok.data.days, 90);
  assert.equal(call('list', {}, ok.data.token).ok, true);
  assert.ok(!env.props.get('SESSIONS').includes(ok.data.token));
  const bad = authEnv();
  assert.match(bad.call('login', { id: 'hikary', password: 'wrong' }).error, /남은 기회 4번/);
  for (let i = 0; i < 3; i++) bad.call('login', { id: 'hikary', password: 'wrong' });
  assert.match(bad.call('login', { id: 'hikary', password: 'wrong' }).error, /5번 틀려서/);
  assert.match(bad.call('login', { id: 'hikary', password: 'pass-word-123' }).error, /5번 틀려서/);
  const unset = runtime(); assert.match(JSON.parse(unset.context.doPost({ postData: { contents: JSON.stringify({ action: 'login', payload: { id: 'a', password: 'b' } }) } }).text).error, /LOGIN_ID/);
});
test('v2.7.0 로그아웃은 그 세션만, 모든 기기 로그아웃은 전부 끝내고, 90일 안 쓴 세션은 끝난다', () => {
  const { env, call, login } = authEnv();
  const a = login(), b = login();
  assert.equal(call('logout', {}, a).ok, true); assert.equal(call('list', {}, a).auth, true); assert.equal(call('list', {}, b).ok, true);
  assert.equal(call('logout', { all: true }, login()).data.all, true); assert.equal(call('list', {}, b).auth, true);
  const d = login(); const sessions = JSON.parse(env.props.get('SESSIONS'));
  for (const key of Object.keys(sessions)) sessions[key].used = Date.now() - 91 * 864e5;
  env.props.set('SESSIONS', JSON.stringify(sessions)); assert.equal(call('list', {}, d).auth, true);
  assert.match(call('logout', {}, TOOL).error, /브라우저/, '도구 키로는 로그아웃할 수 없다');
});

// v2.8.0 Partners reports for the dashboard (Coupang.js)
test('v2.8.0 쿠팡 리포트는 클릭·주문·수익을 서명해 부르고, 하나가 실패해도 나머지를 주며, 6시간 저장해 다시 쓴다', () => {
  const env = runtime(); env.props.set('COUPANG_ACCESS_KEY', 'access-example'); env.props.set('COUPANG_SECRET_KEY', 'secret-example');
  const sent = [];
  env.context.UrlFetchApp.fetch = (url, options) => {
    sent.push({ url, options });
    if (url.includes('/reports/orders')) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ rCode: '1', rMessage: 'no permission' }) };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ rCode: '0', data: [{ date: '20261111', click: 3 }] }) };
  };
  const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'report', payload }) } }).text);
  const clock = iso => vm.runInContext(`Date.now = () => ${Date.parse(iso)}`, env.context);
  clock('2026-11-17T03:00:00Z'); const first = call({});
  assert.equal(first.ok, true); assert.equal(sent.length, 3);
  assert.deepEqual(sent.map(item => item.url.split('?')[0].split('/').pop()), ['clicks', 'orders', 'commission']);
  for (const item of sent) { assert.match(item.url, /\/reports\/\w+\?startDate=[\d-]+&endDate=[\d-]+$/); assert.match(item.options.headers.Authorization, /^CEA algorithm=HmacSHA256, access-key=access-example/); assert.equal(item.options.method, 'get'); }
  assert.deepEqual([first.data.startDate, first.data.endDate], ['20261018', '20261116'], 'v2.20.0: 쿠팡 홈 「일별 실적」처럼 어제까지 30일 (양 끝 포함)');
  for (const item of sent) assert.match(item.url, /\?startDate=20261018&endDate=20261116$/);
  assert.deepEqual(first.data.reports.clicks, [{ date: '20261111', click: 3 }]); assert.equal(first.data.reports.orders, undefined);
  assert.match(first.data.errors.orders, /요청을 받지 않았어요/); assert.equal(first.data.usage.remaining, 17);
  const again = call({}); assert.equal(again.data.fromCache, true); assert.equal(sent.length, 3, '6시간 안에는 다시 부르지 않는다');
  assert.equal(JSON.parse(runtime().context.doPost({ postData: { contents: JSON.stringify({ action: 'report', payload: {} }) } }).text).ok, false, '키가 없으면 거절');
});

test('v2.9.0 커버 이미지는 Cloudinary 이미지 주소만 받고, 비워 보내면 시트 값을 지킨다', () => {
  const env = runtime(); const input = sample(); const cover = 'https://res.cloudinary.com/mycloud/image/upload/v17/hikary/covers/abc.png';
  env.context.saveEntry_({ ...input, coverUrl: cover });
  const saved = env.context.readEntries_()[0]; assert.equal(saved.coverUrl, cover);
  env.context.saveEntry_({ ...input, notes: '메모', revision: saved.revision });
  assert.equal(env.context.readEntries_()[0].coverUrl, cover, '등록 도구가 칸 없이 저장해도 그대로');
  for (const bad of ['https://evil.invalid/cover.png', 'https://res.cloudinary.com/mycloud/video/upload/v1/x.mp4', 'javascript:alert(1)']) assert.throws(() => env.context.saveEntry_({ ...sample(), coverUrl: bad }), /커버 이미지|https/);
});

test('v2.10.0 요청은 템플릿·인스타 형식·한마디를 남기고, v2.5.0 탭은 빈 칸에만 새 머리글을 채운다', () => {
  const env=runtime();const call=(action,payload)=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action,payload})}}).text);
  env.context.SpreadsheetApp.openById().insertSheet('요청'); const tab=env.tabs.get('요청');
  tab.rows.push(['요청 ID','요청 시각','상태','상품명','쿠팡 주소','파트너스 링크','메모','어디서'],['old-1','2026-11-10 14:05','완료','서울랜드','https://trip.coupang.com/tp/products/1','','','소재 찾기']);
  const made=call('request',{sourceUrl:'https://www.coupang.com/vp/products/9',template:'photo',instagramType:'캐러셀',note:'사우나 장면 꼭'}).data.request;
  assert.deepEqual(tab.rows[0].slice(8),['템플릿','인스타 형식','초안 영상','초안 커버','초안 올린 때']); assert.deepEqual(tab.rows[1].slice(0,3),['old-1','2026-11-10 14:05','완료'],'예전 줄은 그대로');
  assert.deepEqual([made.template,made.instagramType,made.note],['photo','캐러셀','사우나 장면 꼭']);
  const listed=call('requests',{}).data.requests; assert.equal(listed[0].template,'photo'); assert.equal(listed[1].instagramType,'');
  assert.match(call('request',{sourceUrl:'https://www.coupang.com/vp/products/8',instagramType:'스토리'}).error,/릴스나 캐러셀/);
  assert.match(call('request',{sourceUrl:'https://www.coupang.com/vp/products/8',template:'../soda'}).error,/템플릿/);
  const other=runtime(); other.context.SpreadsheetApp.openById().insertSheet('요청'); other.tabs.get('요청').rows.push(['요청 ID','요청 시각','상태','상품명','쿠팡 주소','파트너스 링크','메모','어디서','누군가 쓴 칸']);
  assert.match(JSON.parse(other.context.doPost({postData:{contents:JSON.stringify({action:'requests',payload:{}})}}).text).error,/칸이 예상과 달라요/);
});
test('v2.10.0 인스타 형식은 릴스·캐러셀만 받고, 등록 도구가 칸 없이 저장해도 지킨다', () => {
  const env = runtime(); const input = sample();
  env.context.saveEntry_({ ...input, instagramType: '캐러셀' });
  const saved = env.context.readEntries_()[0]; assert.equal(saved.instagramType, '캐러셀');
  env.context.saveEntry_({ ...input, notes: '메모', revision: saved.revision });
  assert.equal(env.context.readEntries_()[0].instagramType, '캐러셀');
  assert.throws(() => env.context.saveEntry_({ ...sample(), instagramType: '스토리' }), /릴스나 캐러셀/);
});
test('v2.14.0 결과 받기는 예약 시각이 지난 곳만 한 번에 묻고, 한도에 걸리면 한 시간 쉬며 status로 알린다', () => {
  const { env, sent, posts, call, entry, due } = publishEnv();
  call({ platforms: ['instagram', 'tiktok'] });
  const asks = list => list.filter(item => item.url === 'https://api.buffer.com' && JSON.parse(item.options.payload).query.includes('post(input')).length;
  const start = asks(sent);
  env.context.syncPublishing(); assert.equal(asks(sent), start, '아직 올라갈 시각이 아니면 Buffer에 묻지 않는다');
  due(); for (const id of ['post1', 'post2']) posts.set(id, { status: 'sent', sentAt: '2026-11-12T00:00:00.000Z', externalLink: 'https://example.com/' + id });
  env.context.syncPublishing(); assert.equal(asks(sent), start + 1, '두 곳을 한 번에 묻는다');
  assert.deepEqual(['instagram', 'tiktok'].map(p => entry()[p + 'Status']), ['업로드완료', '업로드완료']);
  // Buffer says too many: the record stays, the server rests an hour (no calls), 「status」 says since when, 「게시」 says why.
  const other = publishEnv(); other.call({ platforms: ['instagram'] }); other.due(); other.limit.on = true;
  const before = other.sent.length;
  other.env.context.syncPublishing(); assert.equal(other.sent.length, before + 1); assert.equal(other.entry().instagramStatus, '예약됨');
  const status = JSON.parse(other.env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status' }) } }).text).data;
  assert.match(status.publishing.limitedAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  other.env.context.syncPublishing(); assert.equal(other.sent.length, before + 1, '쉬는 동안은 부르지 않는다');
  assert.match(other.call({ platforms: ['tiktok'] }).data.results.tiktok.error, /한도/); assert.equal(other.sent.length, before + 1);
  other.env.cache.delete('BUFFER_LIMITED'); other.limit.on = false;
  other.posts.set('post1', { status: 'sent', sentAt: '2026-11-12T00:00:00.000Z', externalLink: 'https://example.com/a' });
  other.env.context.syncPublishing(); assert.equal(other.entry().instagramStatus, '업로드완료', '한 시간 뒤 첫 결과 받기가 따라잡는다');
  // A batch where one post was deleted in Buffer: that place is 오류, the rest still land.
  const third = publishEnv(); third.call({ platforms: ['instagram', 'tiktok'] }); third.due();
  third.posts.delete('post1'); third.posts.set('post2', { status: 'sent', sentAt: '2026-11-12T00:00:00.000Z', externalLink: 'https://example.com/b' });
  third.env.context.syncPublishing();
  assert.deepEqual([third.entry().instagramStatus, third.entry().tiktokStatus], ['오류', '업로드완료']);
});
test('v2.15.0 지표는 하루 한 번(18시 뒤) 올라간 곳을 한 번에 읽어 남기고, 올린 직후의 0은 건너뛰며, 남은 횟수와 Retry-After를 따른다', () => {
  const { env, sent, posts, call, entry, due, limit } = publishEnv();
  // Buffer's RateLimit headers on every answer, Retry-After on 「too many」 (header names as Buffer spells them).
  const fetch = env.context.UrlFetchApp.fetch;
  env.context.UrlFetchApp.fetch = (url, options) => ({ ...fetch(url, options), getAllHeaders: () => ({ RateLimit: '"15m"; r=149; t=900, "24h"; r=590; t=80431', 'RateLimit-Policy': '"15m"; q=150; w=900; pk=:abc=:, "24h"; q=600; w=86400', ...(limit.on && { 'Retry-After': '120' }) }) });
  call({ platforms: ['instagram', 'tiktok'] }); due();
  const sentAt = new Date(Date.now() - 864e5), later = new Date(sentAt.getTime() + 6 * 3600e3);
  const up = (id, extra) => posts.set(id, { status: 'sent', sentAt: sentAt.toISOString(), externalLink: 'https://example.com/' + id, ...extra });
  up('post1', { metricsUpdatedAt: later.toISOString(), metrics: [{ type: 'views', value: 284 }, { type: 'reactions', value: 1 }, { type: 'engagementRate', value: 0.35 }] });
  up('post2', { metricsUpdatedAt: new Date(sentAt.getTime() + 120e3).toISOString(), metrics: [{ type: 'views', value: 0 }] }); // read right after posting
  const reads = () => sent.filter(item => item.url === 'https://api.buffer.com' && JSON.parse(item.options.payload).query.includes('metricsUpdatedAt')).length;
  env.context.syncPublishing();
  assert.equal(entry().instagramStatus, '업로드완료'); assert.equal(reads(), 0, '18시 전에는 지표를 읽지 않는다');
  env.context.METRICS_HOUR = 0; env.context.syncPublishing();
  assert.equal(reads(), 1, '두 곳을 한 번에 읽는다');
  const metrics = JSON.parse(entry().metrics);
  assert.deepEqual(metrics.instagram, { views: 284, reactions: 1 }, '쓰는 지표만 남긴다');
  assert.equal(metrics.at.instagram, later.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16));
  assert.ok(!('tiktok' in metrics), '올린 직후의 0은 남기지 않는다');
  env.context.syncPublishing(); assert.equal(reads(), 1, '같은 날에는 다시 읽지 않는다');
  env.props.delete('METRICS_DAY'); up('post2', { metricsUpdatedAt: later.toISOString(), metrics: [] }); env.context.syncPublishing();
  assert.ok(!('tiktok' in JSON.parse(entry().metrics)), '빈 지표도 남기지 않는다');
  const status = () => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status' }) } }).text).data.publishing;
  assert.deepEqual(status().quota.windows, [{ name: '15m', r: 149, q: 150, t: 900 }, { name: '24h', r: 590, q: 600, t: 80431 }]);
  // The register tool saves without the column: the numbers stay. Anything but JSON is refused.
  env.context.saveEntry_({ ...entry(), metrics: undefined, notes: '도구가 다시 저장' });
  assert.equal(JSON.parse(entry().metrics).instagram.views, 284);
  assert.throws(() => env.context.saveEntry_({ ...entry(), metrics: '조회 1000' }), /지표/);
  // 「too many」: rest as long as Retry-After (2 minutes here), and the day is not marked, so the next run reads again.
  env.props.delete('METRICS_DAY'); limit.on = true; env.context.syncPublishing();
  const { limitedAt, limitedUntil } = status(); const minutes = text => new Date(text.replace(' ', 'T') + ':00').getTime() / 60e3;
  assert.equal(minutes(limitedUntil) - minutes(limitedAt), 2);
  assert.equal(env.props.get('METRICS_DAY'), undefined);
});
test('v2.24.0 지표는 20곳씩 나눠 묻고, 한 덩어리가 거절돼도 나머지는 남기며, 실패를 status에 남긴다', () => {
  const { env, posts } = publishEnv();
  // 21 products posted two days ago, two Buffer places each = 42 places to read.
  const sentAt = new Date(Date.now() - 2 * 864e5), later = new Date(sentAt.getTime() + 6 * 3600e3);
  const when = sentAt.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
  const places = ['instagram', 'tiktok'];
  const views = add => { for (let i = 0; i < 21; i++) places.forEach((p, k) => posts.set(`m${i}${p[0]}`, { status: 'sent', sentAt: sentAt.toISOString(), metricsUpdatedAt: later.toISOString(), metrics: [{ type: 'views', value: add + i * 3 + k }] })); };
  for (let i = 0; i < 21; i++) env.context.saveEntry_({ ...sample(), productName: '상품 ' + i, ...Object.fromEntries(places.flatMap(p => [[p + 'Status', '업로드완료'], [p + 'Date', when], [p + 'PostId', `m${i}${p[0]}`]])) });
  views(100);
  // Buffer as from 2026-11-21: a query with more than 30 aliases is refused as a whole (HTTP 200, errors, no data).
  const fetch = env.context.UrlFetchApp.fetch; const sizes = []; let refuse = () => false;
  const refused = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ errors: [{ message: 'GraphQL Armor Max Aliases Rejection: Syntax Error: Query exceeds maximum allowed aliases.', extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }] }) });
  env.context.UrlFetchApp.fetch = (url, options) => {
    const query = url === 'https://api.buffer.com' ? JSON.parse(options.payload).query : '';
    const aliases = (query.match(/\bp\d+: post\(/g) || []).length;
    if (query.includes('metricsUpdatedAt')) { sizes.push(aliases); if (refuse(query)) return refuse(query)(); }
    return aliases > 30 ? refused() : fetch(url, options);
  };
  const status = () => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status' }) } }).text).data.publishing;
  const viewsOf = i => JSON.parse(env.context.readEntries_().find(e => e.productName === '상품 ' + i).metrics || '{}').instagram?.views;
  env.context.METRICS_HOUR = 0; env.context.syncPublishing();
  assert.deepEqual(sizes, [20, 20, 2], '20곳씩 나눠 묻는다');
  assert.deepEqual([viewsOf(0), viewsOf(13)], [100, 139]);
  assert.equal(status().metricsError, null); assert.ok(status().metricsDay);
  // Next day the first batch is refused: the other 22 places still land, the refusal is in status, the day is marked (no retry today).
  env.props.delete('METRICS_DAY'); sizes.length = 0; views(1000); refuse = query => query.includes('"m0i"') && refused;
  env.context.syncPublishing();
  assert.deepEqual([viewsOf(0), viewsOf(13)], [100, 1039], '거절된 덩어리는 그대로, 나머지는 새 숫자');
  const failed = status().metricsError;
  assert.match(failed.message, /aliases/); assert.deepEqual([failed.missed, failed.total], [20, 42]); assert.match(failed.at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.ok(status().metricsDay, 'Buffer가 질문 자체를 거절하면 오늘은 다시 묻지 않는다');
  env.context.syncPublishing(); assert.equal(sizes.length, 3, '같은 날 다시 부르지 않는다');
  // A network failure is not Buffer's answer: the day stays open and a later run reads again; a full read clears the error.
  env.props.delete('METRICS_DAY'); refuse = query => query.includes('"m0i"') && (() => { throw new Error('timeout'); });
  env.context.syncPublishing();
  assert.match(status().metricsError.message, /연결하지 못했어요/); assert.equal(env.props.get('METRICS_DAY'), undefined);
  refuse = () => false; env.context.syncPublishing();
  assert.equal(viewsOf(0), 1000); assert.equal(status().metricsError, null);
  assert.equal(env.props.has('METRICS_ERROR'), false, 'v2.26.0: 오류가 없으면 속성을 지워요 — 빈 줄은 편집기 스크립트 속성 저장을 막아요');
});
test('v2.13.0 인포크 등록일·키티챗 연결일은 날짜만 받고, 등록 도구가 칸 없이 저장해도 지킨다', () => {
  const env = runtime(); const input = sample();
  env.context.saveEntry_({ ...input, inpockLinkedAt: '2026-11-11', kittyLinkedAt: '' });
  let saved = env.context.readEntries_()[0];
  assert.deepEqual([saved.inpockLinkedAt, saved.kittyLinkedAt], ['2026-11-11', '']);
  env.context.saveEntry_({ ...input, notes: '도구가 다시 저장', revision: saved.revision }); // entry.json carries neither
  saved = env.context.readEntries_()[0];
  assert.deepEqual([saved.notes, saved.inpockLinkedAt], ['도구가 다시 저장', '2026-11-11']);
  env.context.saveEntry_({ ...saved, inpockLinkedAt: '', kittyLinkedAt: '2026-11-12' }); // the web unticks one, ticks the other
  saved = env.context.readEntries_()[0];
  assert.deepEqual([saved.inpockLinkedAt, saved.kittyLinkedAt], ['', '2026-11-12']);
  assert.throws(() => env.context.saveEntry_({ ...sample(), kittyLinkedAt: '오늘' }), /YYYY-MM-DD/);
});
test('v2.27.0 예정일(42번 칸)은 날짜만 받고, 등록 도구가 칸 없이 저장해도 지키고, 비우면 지운다', () => {
  const env = runtime(); const input = sample();
  assert.equal(env.context.CONTENT_HEADERS[41], '예정일'); assert.equal(env.context.CONTENT_KEYS.length, 49);
  env.context.saveEntry_({ ...input, planDate: '2026-12-08' });
  let saved = env.context.readEntries_()[0];
  assert.equal(saved.planDate, '2026-12-08');
  env.context.saveEntry_({ ...input, notes: '도구가 다시 저장', revision: saved.revision }); // an entry.json without it
  saved = env.context.readEntries_()[0];
  assert.deepEqual([saved.notes, saved.planDate], ['도구가 다시 저장', '2026-12-08']);
  env.context.saveEntry_({ ...saved, planDate: '' }); // the web empties the box
  assert.equal(env.context.readEntries_()[0].planDate, '');
  for (const bad of ['12-08', '2026-12-8', '2026-13-01', '2026-12-08 07:55', '내일']) assert.throws(() => env.context.saveEntry_({ ...sample(), planDate: bad }), /게시 예정일/, bad);
});
test('v2.10.0 캐러셀 상품은 릴스로 예약하지 않고, 게시에서 형식을 바꾸며, 인스타 없이 두 곳이 올라가면 영상을 지운다', () => {
  const { env, sent, posts, call, entry, mutations } = publishEnv();
  env.context.saveEntry_({ ...entry(), instagramType: '캐러셀' });
  assert.match(call({ platforms: ['instagram'] }).error, /캐러셀이라 릴스로 예약하지 않아요/); assert.equal(mutations().length, 0);
  // Back to 릴스 inside the same 「게시」: the format is saved with the schedule.
  assert.equal(call({ platforms: ['instagram'], instagramType: '릴스' }).ok, true);
  assert.deepEqual([entry().instagramType, entry().instagramStatus], ['릴스', '예약됨']);
  assert.match(call({ platforms: ['youtube'], instagramType: '캐러셀' }).error, /형식을 바꿀 수 없어요/, '인스타가 예약된 뒤에는 못 바꾼다');
  assert.match(call({ platforms: ['youtube'], instagramType: '스토리' }).error, /릴스나 캐러셀|형식을 바꿀 수 없어요/);
  // A carousel product: YouTube and TikTok up → the video goes, though the reel place stays 미업로드.
  const two = publishEnv(); two.env.context.saveEntry_({ ...two.entry(), instagramType: '캐러셀' });
  two.env.context.saveEntry_({ ...two.entry(), youtubeStatus: '업로드완료', youtubeDate: '2026-11-12 18:00', youtubeLink: 'https://www.youtube.com/shorts/vid00000001' });
  assert.equal(two.call({ platforms: ['tiktok'] }).ok, true);
  two.posts.set('post1', { status: 'sent', sentAt: '2026-11-12T09:00:00.000Z', externalLink: 'https://www.tiktok.com/@a/video/1' });
  two.due(); two.env.context.syncPublishing();
  assert.deepEqual([two.entry().instagramStatus, two.entry().videoUrl], ['미업로드', '']);
  assert.ok(two.sent.some(item => item.url.endsWith('/video/destroy')));
  assert.equal(sent.filter(item => item.url.endsWith('/video/destroy')).length, 0); assert.ok(posts);
});

test('v2.11.0 대기 중인 요청은 상품명·템플릿·인스타 형식·한마디를 고칠 수 있고, 루미가 시작한 요청은 못 고친다', () => {
  const env=runtime();const call=(action,payload)=>JSON.parse(env.context.doPost({postData:{contents:JSON.stringify({action,payload})}}).text);
  const made=call('request',{sourceUrl:'https://www.coupang.com/vp/products/9',affiliateUrl:'https://link.coupang.com/a/x',template:'photo'}).data.request;
  const fixed=call('requestUpdate',{id:made.id,edit:true,productName:'경기 펜션',template:'quiz',instagramType:'캐러셀',note:'=이름 숨겨줘'}).data.request;
  assert.deepEqual([fixed.productName,fixed.template,fixed.instagramType,fixed.note,fixed.status],['경기 펜션','quiz','캐러셀','=이름 숨겨줘','대기']);
  const row=env.tabs.get('요청').rows[1]; assert.deepEqual([row[3],row[6],row[8],row[9]],['경기 펜션','=이름 숨겨줘','quiz','캐러셀']); assert.equal(row[4],'https://www.coupang.com/vp/products/9','주소·링크는 그대로');
  assert.match(call('requestUpdate',{id:made.id,edit:true,instagramType:'스토리'}).error,/릴스나 캐러셀/);
  call('requestUpdate',{id:made.id,status:'진행'});
  assert.match(call('requestUpdate',{id:made.id,edit:true,template:'soda'}).error,/이미 시작한 요청/);
  assert.equal(call('requests',{}).data.requests[0].template,'quiz');
});

test('v2.12.0 쿠팡이 바꿔 주지 않는 상품은 알아보기 쉽게 알리고, 같은 주소는 6시간 다시 부르지 않는다', () => {
  const env = runtime(); env.props.set('COUPANG_ACCESS_KEY', 'access-example'); env.props.set('COUPANG_SECRET_KEY', 'secret-example');
  let answer = { rCode: '400', rMessage: 'url convert failed' }; const sent = [];
  env.context.UrlFetchApp.fetch = (url, options) => { sent.push(url); return { getResponseCode: () => 200, getContentText: () => JSON.stringify(answer) }; };
  const call = url => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'link', payload: { url } }) } }).text);
  const url = 'https://www.coupang.com/vp/products/7779079073?vendorItemId=88083647458&sourceType=HOME_PERSONALIZED';
  assert.match(call(url).error, /파트너스 링크로 바꿔 주지 않았어요/); assert.equal(sent.length, 1);
  assert.match(call(url).error, /이번엔 쿠팡을 부르지 않았어요/); assert.equal(sent.length, 1, '두 번째는 횟수를 쓰지 않는다');
  assert.equal(JSON.parse(env.props.get('COUPANG_CALLS')).length, 1);
  // Other refusals (keys, limits) are not remembered: they are about the account, not the product.
  answer = { rCode: '500', rMessage: 'internal error' };
  assert.match(call('https://www.coupang.com/vp/products/1').error, /요청을 받지 않았어요 \(200 · internal error\)/);
  answer = { rCode: '0', data: [{ shortenUrl: 'https://link.coupang.com/a/ok' }] };
  assert.equal(call('https://www.coupang.com/vp/products/1').data.shortenUrl, 'https://link.coupang.com/a/ok');
});

// v2.16.0 스터디 (Study.js): a fake Slack — #스터디 history in pages (newest first, like Slack) and chat.postMessage.
function studyEnv({ slack = true } = {}) {
  const env = runtime();
  if (slack) { env.props.set('SLACK_BOT_TOKEN', 'xoxb-test-token'); env.props.set('SLACK_STUDY_CHANNEL', 'C0STUDY'); }
  const sent = []; const fake = { history: [], posted: [], error: '' };
  env.context.UrlFetchApp.fetch = (url, options) => {
    const u = new URL(url); sent.push({ url: u, options });
    assert.equal(options.headers.Authorization, 'Bearer xoxb-test-token');
    const reply = body => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(body) });
    if (fake.error) return reply({ ok: false, error: fake.error });
    if (u.pathname === '/api/conversations.history') {
      assert.equal(u.searchParams.get('channel'), 'C0STUDY');
      const oldest = Number(u.searchParams.get('oldest') || 0);
      const newer = fake.history.filter(m => Number(m.ts) > oldest).sort((a, b) => Number(b.ts) - Number(a.ts));
      const start = Number(u.searchParams.get('cursor') || 0); const page = newer.slice(start, start + 2); // two a page, to walk the cursor
      return reply({ ok: true, messages: page, response_metadata: { next_cursor: start + 2 < newer.length ? String(start + 2) : '' } });
    }
    if (u.pathname === '/api/chat.postMessage') { fake.posted.push(JSON.parse(options.payload)); return reply({ ok: true, ts: '9.9' }); }
    throw new Error('unexpected ' + url);
  };
  const call = (action, payload = {}) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload }) } }).text);
  return { env, sent, fake, call, rows: () => env.tabs.get('스터디')?.rows ?? [] };
}
const SLACK_MESSAGES = [
  { ts: '1794400000.000100', user: 'U1', text: '<https://www.instagram.com/reel/AAA/?igsh=x1> 첫 장면에서 멈춤' },
  { ts: '1794400100.000200', user: 'U1', text: '두 개 &amp; 같이 <https://www.tiktok.com/@a/video/1|tiktok.com/@a/video/1>\n<https://brunch.co.kr/@b/2>' },
  { ts: '1794400200.000300', user: 'U1', text: '링크 없는 말' },
  { ts: '1794400300.000400', subtype: 'channel_join', user: 'U2', text: '<@U2>님이 채널에 참여함' },
  { ts: '1794400400.000500', bot_id: 'B1', text: '✅ S1 루미 분석 도착 <https://hikary83.github.io/content-manager/#study>' }
];

test('v2.16.0 스터디: 웹에서 붙인 링크는 S번호를 받고, 같은 링크(공유 꼬리만 다른)는 한 줄이며, 지운 번호는 다시 쓰지 않는다', () => {
  const { call, rows } = studyEnv({ slack: false });
  const first = call('studyAdd', { items: [{ url: 'https://www.instagram.com/reel/AB1/?igsh=abc', memo: '=첫 장면' }, { url: 'https://youtu.be/xyz?si=q' }] }).data;
  assert.deepEqual([first.added, first.duplicates], [2, 0]);
  assert.equal(call('studyAdd', { items: [{ url: 'http://instagram.com/reel/AB1' }] }).data.added, 0, '같은 릴스는 다시 넣지 않는다');
  let list = call('studies').data;
  assert.deepEqual(list.studies.map(s => [s.no, s.platform, s.from, s.status]), [['2', '유튜브', '웹', '저장'], ['1', '인스타', '웹', '저장']]);
  assert.equal(list.studies[1].memo, '=첫 장면'); assert.equal(list.slack, false);
  assert.match(call('studyAdd', { items: [{ url: 'javascript:alert(1)' }] }).error, /http/);
  assert.match(call('studyAdd', { items: [] }).error, /1~500개/);
  call('studyUpdate', { ids: ['S2'], delete: true });
  call('studyAdd', { items: [{ url: 'https://example.com/a', memo: '' }], from: '카톡' });
  list = call('studies').data.studies;
  assert.deepEqual(list.map(s => [s.no, s.from]), [['3', '카톡'], ['1', '웹']], 'S2를 지워도 다음은 S3');
  assert.ok(rows().length >= 3);
  assert.equal(call('studySync').data.slack, false, '슬랙 키가 없으면 읽지 않는다');
});

test('v2.16.0 처음 슬랙을 읽을 때는 채널 전체를, 그 뒤로는 새 메시지만 — 링크마다 한 줄, 봇·입장·링크 없는 말은 건너뛴다', () => {
  const { env, call, sent, fake } = studyEnv(); fake.history = SLACK_MESSAGES;
  const first = call('studySync').data; assert.deepEqual(first, { added: 3, slack: true });
  const histories = sent.filter(s => s.url.pathname === '/api/conversations.history');
  assert.equal(histories[0].url.searchParams.get('oldest'), null, '처음에는 oldest 없이 처음부터');
  assert.equal(histories.length, 3, '두 개씩 세 쪽을 넘겨 다 읽는다');
  const list = call('studies').data.studies.slice().reverse();
  assert.deepEqual(list.map(s => [s.no, s.platform, s.from, s.slackTs]), [['1', '인스타', '슬랙', '1794400000.000100'], ['2', '틱톡', '슬랙', '1794400100.000200'], ['3', '기타', '슬랙', '1794400100.000200#2']]);
  assert.deepEqual(list.map(s => s.memo), ['첫 장면에서 멈춤', '두 개 & 같이', '두 개 & 같이']);
  assert.match(list[0].savedAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.equal(call('studies').data.syncError, ''); assert.equal(env.props.has('STUDY_SLACK_ERROR'), false, 'v2.26.0: 빈 값 대신 지워요');
  fake.history = [...SLACK_MESSAGES, { ts: '1794400500.000600', user: 'U1', text: '<https://instagram.com/reel/AAA> 다시 공유' }, { ts: '1794400600.000700', user: 'U1', text: '<https://youtube.com/shorts/NEW>' }];
  sent.length = 0;
  assert.deepEqual(call('studySync').data, { added: 1, slack: true }, '같은 릴스를 다시 공유해도 한 줄, 새 쇼츠만 더한다');
  assert.equal(sent[0].url.searchParams.get('oldest'), '1794400400.000500', '그다음은 마지막으로 본 메시지 뒤부터');
  assert.equal(call('studyAdd', { items: [{ url: 'https://www.youtube.com/shorts/NEW?si=z' }] }).data.added, 0, '슬랙에서 온 링크를 웹에서 또 넣어도 한 줄');
});

test('v2.16.0 검토 요청 → 루미 분석은 검토완료로 저장하고 원래 슬랙 메시지에 답변 하나만 단다 · 결정은 댓글 없이', () => {
  const { env, call, fake } = studyEnv(); fake.history = SLACK_MESSAGES.slice(0, 2); call('studySync');
  call('studyAdd', { items: [{ url: 'https://example.com/web-only' }] });
  const asked = call('studyUpdate', { ids: ['S1', 'S4'], status: '검토요청' }).data.studies;
  assert.deepEqual(asked.map(s => s.status), ['검토요청', '검토요청']); assert.ok(asked[0].askedAt);
  assert.throws(() => env.context.updateStudies_({ ids: ['S1'], result: '웹에서 쓴 분석' }, 'session'), /루미가 등록 도구로/);
  const done = call('studyUpdate', { ids: ['S1'], result: '\n## 숙소 릴스 — 0초 질문 훅\n· 컷 1~1.5초', direction: '컷을 2초로 <짧게> & 비교' }).data;
  assert.equal(done.studies[0].status, '검토완료'); assert.ok(done.studies[0].reviewedAt);
  assert.deepEqual(done.slack, ['S1 슬랙 댓글을 달았어요']);
  assert.equal(fake.posted.length, 1);
  assert.deepEqual(fake.posted[0], { channel: 'C0STUDY', thread_ts: '1794400000.000100', unfurl_links: false, unfurl_media: false,
    text: '✅ S1 루미 분석 도착\n숙소 릴스 — 0초 질문 훅\n개선 방향: 컷을 2초로 &lt;짧게&gt; &amp; 비교\nhttps://hikary83.github.io/content-manager/#study' });
  call('studyUpdate', { ids: ['S3'], result: '글 요약', direction: '' });
  assert.equal(fake.posted[1].thread_ts, '1794400100.000200', '한 메시지의 두 번째 링크도 그 메시지에 단다');
  call('studyUpdate', { ids: ['S4'], result: '웹에서 넣은 글 분석' });
  assert.equal(fake.posted.length, 2, '웹·카톡에서 온 줄은 슬랙에 올리지 않는다');
  const decided = call('studyUpdate', { ids: ['S1'], decision: '투어 컷 2초 버전을 No.262에서 시험', status: '반영' }).data.studies[0];
  assert.deepEqual([decided.status, decided.decision], ['반영', '투어 컷 2초 버전을 No.262에서 시험']);
  assert.equal(fake.posted.length, 2, '결정은 댓글을 달지 않는다');
  fake.error = 'not_in_channel';
  const failed = call('studyUpdate', { ids: ['S2'], result: '틱톡 분석' }).data;
  assert.equal(failed.studies[0].status, '검토완료', '댓글이 실패해도 분석은 저장한다'); assert.match(failed.slack[0], /S2 슬랙 댓글 실패: .*\/invite @HIKARY/);
  assert.match(call('studyUpdate', { ids: ['S99'], status: '보류' }).error, /S99/);
  assert.match(call('studyUpdate', { ids: ['S1'], status: '의견있음' }).error, /상태/);
});

test('v2.18.0 결정 줄이 상태를 정한다 — 모두 반영 · 섞이면 일부반영 · 반영 없이 보류 · 모두 제외, 자유 글은 그대로, 같이 보낸 상태가 이기고, 결정엔 슬랙 댓글이 없다', () => {
  const { env, call, fake } = studyEnv(); fake.history = SLACK_MESSAGES.slice(0, 1); call('studySync');
  call('studyUpdate', { ids: ['S1'], result: '숙소 릴스 분석', direction: '① 물 먼저\n② 구글 플로우' });
  assert.equal(fake.posted.length, 1, '분석 도착 댓글 하나');
  const write = decision => call('studyUpdate', { ids: ['S1'], decision }).data.studies[0].status;
  assert.equal(write('① 반영 — 생생 첫 컷 (v3.8.2)\n② 반영 — 끝 부탁'), '반영');
  assert.equal(write('① 반영 — 생생 첫 컷\n② 제외 — 구글 플로우: 워터마크\n두 번째 영상을 보고 다시'), '일부반영', '자유 글 줄은 세지 않는다');
  assert.equal(write('1. 보류 — 결과 보고\n2) 제외 — 안 맞아요'), '보류');
  assert.equal(write('① 제외 — a\n② 제외 — b'), '제외');
  assert.equal(write('반영하기로 했어요 (자유 글)'), '제외', '결정 줄이 없으면 상태를 건드리지 않는다');
  assert.equal(call('studyUpdate', { ids: ['S1'], decision: '① 반영 — a', status: '보류' }).data.studies[0].status, '보류', '같이 보낸 상태가 이긴다');
  assert.equal(call('studyUpdate', { ids: ['S1'], status: '반영' }).data.studies[0].decision, '① 반영 — a', '상태만 바꾸면 결정 줄은 그대로');
  assert.equal(call('studyUpdate', { ids: ['S1'], status: '검토요청' }).data.studies[0].status, '검토요청', '반영에서도 다시 요청');
  assert.equal(fake.posted.length, 1, '결정에는 슬랙 댓글을 달지 않는다');
  assert.match(call('studyUpdate', { ids: ['S1'], status: '적용함' }).error, /상태/, '적용함은 반영으로 바뀌었다');
  assert.throws(() => env.context.updateStudies_({ ids: ['S1'], decision: '① 반영 — 웹에서' }, 'session'), /루미가 등록 도구로/);
});

test('v2.17.0 말머리: 예전 탭에 칸을 더하고, 웹·도구 모두 바꾸며, 다시 요청은 새 분석이 올 때까지 이전 분석을 남기고 새 분석마다 댓글에 말머리를 단다', () => {
  const { env, call, fake, rows } = studyEnv();
  env.context.SpreadsheetApp.openById().insertSheet('스터디'); // the tab as v2.16.0 made it: 14 headers
  rows().push(['스터디 ID', '번호', '저장 시각', '링크', '플랫폼', '메모', '출처', '상태', '검토 요청 시각', '분석', '개선 방향', '결정', '분석 시각', '슬랙 ts'],
    ['id-1', 1, '2026-11-14 09:00', 'https://www.instagram.com/reel/OLD/', '인스타', '모션그래픽 릴스', '슬랙', '검토완료', '2026-11-14 09:30', '콘텐츠 관점 분석', '훅을 바꿔요', '', '2026-11-14 11:00', '1794400000.000100']);
  const before = call('studies').data.studies[0];
  assert.equal(rows()[0][14], '말머리', '빈 15번째 칸에 「말머리」를 넣는다'); assert.equal(before.topic, '');
  assert.match(call('studyUpdate', { ids: ['S1'], topic: '개발' }).error, /말머리는/);
  assert.equal(env.context.updateStudies_({ ids: ['S1'], topic: '콘텐츠' }, 'session').studies[0].topic, '콘텐츠', '웹(세션)도 말머리를 바꾼다');
  const again = call('studyUpdate', { ids: ['S1'], status: '검토요청', topic: '도구' }).data.studies[0];
  assert.deepEqual([again.status, again.topic, again.result, again.direction], ['검토요청', '도구', '콘텐츠 관점 분석', '훅을 바꿔요'], '다시 요청해도 이전 분석은 남는다');
  assert.notEqual(again.askedAt, '2026-11-14 09:30'); assert.equal(fake.posted.length, 0, '다시 요청은 슬랙에 올리지 않는다');
  const done = call('studyUpdate', { ids: ['S1'], result: '도구 관점 — 모션 템플릿으로', direction: '템플릿에 넣어요' }).data.studies[0];
  assert.deepEqual([done.status, done.result, done.direction], ['검토완료', '도구 관점 — 모션 템플릿으로', '템플릿에 넣어요'], '새 분석이 덮어쓴다');
  assert.equal(fake.posted[0].text, '✅ S1 [도구] 루미 분석 도착\n도구 관점 — 모션 템플릿으로\n개선 방향: 템플릿에 넣어요\nhttps://hikary83.github.io/content-manager/#study');
  call('studyUpdate', { ids: ['S1'], status: '검토요청', topic: '운영' }); call('studyUpdate', { ids: ['S1'], result: '운영 관점', topic: '운영' });
  assert.equal(fake.posted.length, 2, '다시 분석하면 댓글을 또 단다'); assert.match(fake.posted[1].text, /^✅ S1 \[운영\] 루미 분석 도착\n운영 관점/);
  assert.equal(call('studyUpdate', { ids: ['S1'], topic: '' }).data.studies[0].topic, '', '비울 수 있다');
  rows()[0][14] = '누가 쓴 칸';
  assert.match(call('studies').error, /칸이 예상과 달라요/, '15번째 칸에 다른 내용이 있으면 멈춘다');
});

test('v2.16.0 10분 결과 받기는 Buffer가 쉬는 중에도 슬랙을 먼저 읽고, 읽기 오류는 웹이 볼 수 있게 남긴다', () => {
  const { env, call, fake, sent } = studyEnv(); fake.history = SLACK_MESSAGES.slice(0, 1);
  env.cache.set('BUFFER_LIMITED', '2026-11-14 09:00');
  env.context.syncPublishing();
  assert.equal(call('studies').data.studies.length, 1);
  assert.ok(sent.every(s => s.url.hostname === 'slack.com'), 'Buffer는 부르지 않는다');
  fake.error = 'not_in_channel'; env.props.set('STUDY_SLACK_TS', '');
  env.context.syncPublishing();
  assert.match(call('studies').data.syncError, /invite @HIKARY/);
});

// v2.21.0 초안 (Requests.js): Lumi's phone-size draft on the request row — tool key only, under hikary/drafts/ on our Cloudinary,
// taken off Cloudinary when the request is done or deleted, or 30 days after the upload (syncDrafts_ in the 10-minute trigger).
const DRAFT = 'https://res.cloudinary.com/mycloud/video/upload/v1794900000/hikary/drafts/REQ.mp4';
const DRAFT_COVER = 'https://res.cloudinary.com/mycloud/image/upload/v1794900000/hikary/drafts/REQ-cover.png';
function draftEnv() {
  const env = runtime();
  for (const [key, value] of Object.entries({ CLOUDINARY_CLOUD_NAME: 'mycloud', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'cloud-secret' })) env.props.set(key, value);
  env.context.METRICS_HOUR = 24;
  const destroyed = []; const state = { fail: false };
  env.context.UrlFetchApp.fetch = (url, options) => { destroyed.push({ url, payload: options.payload }); return { getResponseCode: () => state.fail ? 500 : 200, getContentText: () => JSON.stringify({ result: 'ok' }) }; };
  const call = (action, payload, token) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload, ...(token !== undefined && { token }) }) } }).text);
  const add = n => call('request', { sourceUrl: `https://trip.coupang.com/tp/products/${n}`, productName: '강릉 펜션' }).data.request;
  const urls = id => ({ draftUrl: DRAFT.replace('REQ', id), draftCover: DRAFT_COVER.replace('REQ', id) });
  const row = id => env.tabs.get('요청').rows.find(line => line[0] === id);
  const ids = () => destroyed.map(item => `${item.url.replace('https://api.cloudinary.com/v1_1/mycloud/', '')} ${item.payload.public_id}`);
  return { env, call, add, urls, row, destroyed, ids, state };
}
test('v2.21.0 초안은 도구 키로만 우리 Cloudinary hikary/drafts/ 주소를 요청 줄에 남기고, 올린 때를 적는다', () => {
  const { env, call, add, urls, row, destroyed } = draftEnv(); const made = add(1);
  const done = call('requestUpdate', { id: made.id, draft: true, ...urls(made.id) }).data.request;
  assert.deepEqual([done.draftUrl, done.draftCover], [urls(made.id).draftUrl, urls(made.id).draftCover]); assert.match(done.draftAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.deepEqual(row(made.id).slice(10), [done.draftUrl, done.draftCover, done.draftAt]); assert.equal(done.status, '대기', '상태는 그대로');
  assert.deepEqual(['draftUrl', 'draftCover', 'draftAt'].map(key => call('requests', {}).data.requests[0][key]), [done.draftUrl, done.draftCover, done.draftAt]);
  env.props.set('LOGIN_ID', 'hikary'); env.props.set('LOGIN_PASSWORD', 'pass-word-123');
  const token = call('login', { id: 'hikary', password: 'pass-word-123' }, null).data.token;
  assert.match(call('requestUpdate', { id: made.id, draft: true, ...urls(made.id) }, token).error, /등록 도구로만/, '웹 로그인으로는 못 쓴다');
  for (const bad of ['https://res.cloudinary.com/mycloud/video/upload/v1/hikary/abc.mp4', 'https://res.cloudinary.com/other/video/upload/v1/hikary/drafts/x.mp4', 'https://evil.invalid/hikary/drafts/x.mp4', ''])
    assert.match(call('requestUpdate', { id: made.id, draft: true, draftUrl: bad }).error, /초안 영상/);
  assert.match(call('requestUpdate', { id: made.id, draft: true, draftUrl: urls(made.id).draftUrl, draftCover: 'https://res.cloudinary.com/mycloud/image/upload/v1/hikary/covers/x.png' }).error, /초안 커버/);
  call('requestUpdate', { id: made.id, edit: true, productName: '고친 이름' }); assert.equal(row(made.id)[10], done.draftUrl, '대기 요청을 고쳐도 초안은 그대로');
  assert.equal(destroyed.length, 0, '올리기만 해서는 아무것도 지우지 않는다');
});
test('v2.21.0 초안은 완료·지우기 하면 Cloudinary에서 지우고, 실패하면 남겼다가 10분 정리에서, 30일 지나면 진행 중이어도 지운다', () => {
  const { env, call, add, urls, row, destroyed, ids, state } = draftEnv();
  const a = add(1), b = add(2), c = add(3), d = add(4);
  for (const item of [a, b, c, d]) call('requestUpdate', { id: item.id, draft: true, ...urls(item.id) });
  // done → both files go at once (video then cover, signed like the posting video)
  const done = call('requestUpdate', { id: a.id, status: '완료' }).data.request;
  assert.deepEqual([done.status, done.draftUrl, done.draftCover, done.draftAt], ['완료', '', '', '']); assert.deepEqual(row(a.id).slice(10), ['', '', '']);
  assert.deepEqual(ids(), [`video/destroy hikary/drafts/${a.id}`, `image/destroy hikary/drafts/${a.id}-cover`]);
  const { timestamp, signature } = destroyed[1].payload;
  assert.equal(signature, createHash('sha1').update(`invalidate=true&public_id=hikary/drafts/${a.id}-cover&timestamp=${timestamp}cloud-secret`).digest('hex'));
  assert.match(call('requestUpdate', { id: a.id, draft: true, ...urls(a.id) }).error, /등록을 마친 요청/);
  // Cloudinary failing: done keeps the cells, the 10-minute sweep clears them later (no Buffer key needed)
  destroyed.length = 0; state.fail = true;
  assert.equal(call('requestUpdate', { id: b.id, status: '완료' }).data.request.draftUrl, urls(b.id).draftUrl);
  state.fail = false; destroyed.length = 0; env.context.syncPublishing();
  assert.deepEqual(ids(), [`video/destroy hikary/drafts/${b.id}`, `image/destroy hikary/drafts/${b.id}-cover`]); assert.deepEqual(row(b.id).slice(10), ['', '', '']);
  // delete takes the files too
  destroyed.length = 0; assert.equal(call('requestUpdate', { id: c.id, delete: true }).data.deleted, true);
  assert.deepEqual(ids(), [`video/destroy hikary/drafts/${c.id}`, `image/destroy hikary/drafts/${c.id}-cover`]); assert.equal(row(c.id), undefined);
  // still being made: kept, until 30 days after the upload
  destroyed.length = 0; env.context.syncPublishing(); assert.equal(destroyed.length, 0, '진행 중이고 30일 전이면 그대로');
  row(d.id)[12] = '2026-01-01 09:00'; env.context.syncPublishing();
  assert.deepEqual(ids(), [`video/destroy hikary/drafts/${d.id}`, `image/destroy hikary/drafts/${d.id}-cover`]); assert.deepEqual(row(d.id).slice(10), ['', '', '']);
  destroyed.length = 0; env.context.syncPublishing(); assert.equal(destroyed.length, 0, '지울 초안이 없으면 Cloudinary를 부르지 않는다');
});
test('v2.21.0 「요청」 탭이 없으면 10분 정리가 탭을 만들지 않는다', () => {
  const env = runtime(); env.context.METRICS_HOUR = 24;
  env.context.syncPublishing(); assert.equal(env.tabs.has('요청'), false);
});

// v2.22.0 「설정」 (Settings.js): templates · publishTime · instagramType, one key a row in the tab 「설정」, read with status.
test('v2.22.0 설정은 status로 읽고(탭이 없으면 만들지 않음), 처음 저장할 때 「설정」 탭을 만들어 키마다 한 줄로 남긴다', () => {
  const env = runtime(); const call = (action, payload, token) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload, ...(token !== undefined && { token }) }) } }).text);
  const first = call('status', {}).data.settings;
  assert.deepEqual(first.values, {}); assert.ok(first.revision); assert.equal(env.tabs.has('설정'), false, '읽기만으로는 탭을 만들지 않는다');
  const templates = { order: ['vivid', 'photo', 'tour', 'quiz', 'paper', 'soda'], hidden: ['soda', 'paper'], default: 'vivid' };
  const saved = call('settingsUpdate', { changes: { templates, publishTime: '07:30', instagramType: '캐러셀' }, revision: first.revision }).data;
  assert.deepEqual(saved.values, { templates, publishTime: '07:30', instagramType: '캐러셀' }); assert.notEqual(saved.revision, first.revision);
  const tab = env.tabs.get('설정').rows; assert.deepEqual(tab[0], ['키', '값', '바꾼 때']);
  assert.deepEqual(tab.slice(1).map(row => [row[0], row[1]]), [['templates', JSON.stringify(templates)], ['publishTime', '07:30'], ['instagramType', '캐러셀']]);
  assert.match(tab[1][2], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  // the same key again keeps one row; an old revision is refused (another device saved in between)
  const again = call('settingsUpdate', { changes: { publishTime: '08:10' }, revision: saved.revision }).data;
  assert.equal(again.values.publishTime, '08:10'); assert.equal(env.tabs.get('설정').rows.length, 4);
  assert.match(call('settingsUpdate', { changes: { publishTime: '09:00' }, revision: saved.revision }).error, /다른 곳에서 설정이 바뀌었어요/);
  assert.deepEqual(call('status', {}).data.settings, again);
  // a logged-in browser may save its owner's settings
  env.props.set('LOGIN_ID', 'hikary'); env.props.set('LOGIN_PASSWORD', 'pass-word-123');
  const token = call('login', { id: 'hikary', password: 'pass-word-123' }, null).data.token;
  assert.equal(call('settingsUpdate', { changes: { instagramType: '릴스' }, revision: again.revision }, token).data.values.instagramType, '릴스');
  assert.equal(call('settingsUpdate', { changes: { instagramType: '릴스' }, revision: again.revision }, null).auth, true, '로그인 없이는 못 쓴다');
});
test('v2.22.0 설정 값은 모양을 검사한다 — 시각 HH:mm, 릴스·캐러셀, 기본 템플릿은 보이는 것, 하나는 보이게, 모르는 키는 거절', () => {
  const env = runtime(); const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'settingsUpdate', payload }) } }).text);
  const revision = JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status', payload: {} }) } }).text).data.settings.revision;
  for (const [changes, message] of [
    [{ publishTime: '7:55' }, /HH:mm/], [{ publishTime: '24:00' }, /HH:mm/], [{ instagramType: '스토리' }, /릴스나 캐러셀/],
    [{ templates: { order: ['vivid', 'photo'], hidden: ['vivid'], default: 'vivid' } }, /기본 템플릿은/],
    [{ templates: { order: ['vivid'], hidden: [], default: 'photo' } }, /기본 템플릿은/],
    [{ templates: { order: ['vivid', 'vivid'], hidden: [], default: 'vivid' } }, /모양/], [{ templates: { order: ['../x'], hidden: [], default: '../x' } }, /모양/],
    [{ theme: 'dark' }, /바꿀 설정/], [{}, /바꿀 설정/]
  ]) assert.match(call({ changes, revision }).error, message, JSON.stringify(changes));
  assert.equal(env.tabs.has('설정'), false, '거절한 저장은 탭도 만들지 않는다');
  // hidden ids outside the order are dropped; an id the web does not know yet is kept as it is
  const saved = call({ changes: { templates: { order: ['vivid', 'neon'], hidden: ['ghost'], default: 'neon' } }, revision }).data;
  assert.deepEqual(saved.values.templates, { order: ['vivid', 'neon'], hidden: [], default: 'neon' });
  // a broken cell typed by hand reads as unset, the rest still reads
  env.tabs.get('설정').rows.push(['publishTime', '아침', '2026-11-18 09:00']);
  assert.deepEqual(Object.keys(JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status', payload: {} }) } }).text).data.settings.values), ['templates']);
});

// v2.23.0 Cloudinary usage (Publish.js): Admin API /usage with Basic auth, at most every 6 hours, sent with status.
test('v2.23.0 Cloudinary 사용량은 status가 6시간에 한 번만 읽어 두고, 실패해도 status는 살아 있으며 1시간 뒤 다시 읽는다', () => {
  const env = runtime(); for (const [key, value] of Object.entries({ CLOUDINARY_CLOUD_NAME: 'mycloud', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'cloud-secret' })) env.props.set(key, value);
  const sent = []; let answer = { code: 200, body: { plan: 'Free', last_updated: '2026-11-17', credits: { usage: 1.59, limit: 25, used_percent: 6.36 }, storage: { usage: 307700243, credits_usage: 0.29 }, bandwidth: { usage: 917824043, credits_usage: 0.85 }, transformations: { usage: 447, credits_usage: 0.45 } } };
  env.context.UrlFetchApp.fetch = (url, options) => { sent.push({ url, options }); return { getResponseCode: () => answer.code, getContentText: () => JSON.stringify(answer.body) }; };
  const status = () => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status', payload: {} }) } }).text);
  const first = status(); assert.equal(first.ok, true);
  const usage = first.data.cloudinary;
  assert.deepEqual([usage.plan, usage.updated, usage.credits, usage.storage, usage.bandwidth, usage.transformations],
    ['Free', '2026-11-17', { used: 1.59, limit: 25, percent: 6.36 }, { bytes: 307700243, credits: 0.29 }, { bytes: 917824043, credits: 0.85 }, { count: 447, credits: 0.45 }]);
  assert.match(usage.at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.equal(sent.length, 1); assert.equal(sent[0].url, 'https://api.cloudinary.com/v1_1/mycloud/usage');
  assert.equal(sent[0].options.headers.Authorization, 'Basic ' + Buffer.from('123:cloud-secret').toString('base64'));
  status(); status(); assert.equal(sent.length, 1, '6시간 안에는 저장한 것을 쓴다');
  // 6 hours on: read again; this time Cloudinary refuses → the card says so, status still answers, no retry for an hour
  const saved = JSON.parse(env.props.get('CLOUDINARY_USAGE')); env.props.set('CLOUDINARY_USAGE', JSON.stringify({ ...saved, fetchedAt: Date.now() - 6 * 3600e3 - 1 }));
  answer = { code: 401, body: { error: { message: 'Invalid api_key' } } };
  const failed = status(); assert.equal(failed.ok, true); assert.equal(failed.data.cloudinary.error, '불러오지 못했어요'); assert.equal(failed.data.cloudinary.credits, undefined);
  assert.doesNotMatch(env.props.get('CLOUDINARY_USAGE'), /cloud-secret|Invalid api_key/, '키나 Cloudinary 문구를 남기지 않는다');
  status(); assert.equal(sent.length, 2, '실패는 1시간 동안 다시 부르지 않는다');
  env.props.set('CLOUDINARY_USAGE', JSON.stringify({ ...JSON.parse(env.props.get('CLOUDINARY_USAGE')), fetchedAt: Date.now() - 3600e3 - 1 }));
  answer = { code: 200, body: { plan: 'Free' } }; assert.equal(status().data.cloudinary.error, '불러오지 못했어요', '한도 칸이 없는 답도 실패로 본다');
  assert.equal(sent.length, 3);
  // no keys: nothing to read, nothing sent
  const bare = runtime(); assert.equal(JSON.parse(bare.context.doPost({ postData: { contents: JSON.stringify({ action: 'status', payload: {} }) } }).text).data.cloudinary, null); assert.equal(bare.fetches(), 0);
});

test('v2.23.0 템플릿 이름·설명 바꾸기 — 20자·40자까지, 빈 칸은 원래 이름, 바꾼 게 없으면 칸을 남기지 않는다', () => {
  const env = runtime(); const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'settingsUpdate', payload }) } }).text);
  const revision = () => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status', payload: {} }) } }).text).data.settings.revision;
  const base = { order: ['vivid', 'photo'], hidden: [], default: 'vivid' };
  const saved = call({ changes: { templates: { ...base, names: { vivid: '  생생   온천 ', photo: '' }, notes: { vivid: '따뜻한 물 먼저', neon: '아직 없는 템플릿' } } }, revision: revision() }).data.values.templates;
  assert.deepEqual(saved, { ...base, names: { vivid: '생생 온천' }, notes: { vivid: '따뜻한 물 먼저', neon: '아직 없는 템플릿' } }, '공백은 줄이고 빈 이름은 빼고, 모르는 id는 그대로');
  assert.deepEqual(call({ changes: { templates: { ...base, names: { vivid: '' } } }, revision: revision() }).data.values.templates, base, '모두 원래 이름이면 names·notes 칸이 없다');
  assert.match(call({ changes: { templates: { ...base, names: { vivid: '가'.repeat(21) } } }, revision: revision() }).error, /이름은 20자까지/);
  assert.match(call({ changes: { templates: { ...base, notes: { vivid: '가'.repeat(41) } } }, revision: revision() }).error, /설명은 40자까지/);
  for (const names of [['생생'], { '../x': '생생' }, { vivid: 3 }]) assert.match(call({ changes: { templates: { ...base, names } }, revision: revision() }).error, /이름 모양/, JSON.stringify(names));
});

// ── v2.25.0 롱폼 (Longform.js): the ledger tab 「롱폼」 + the owner's Drive 「[개인자료] › SNS Content Manager › 말랑이스토리」, read only.
// A fake Drive: folders and files with the getters DriveApp gives, searchFiles for 「'id' in parents or …」, and a count of reads.
function fakeDrive(tree) {
  let next = 0; const byId = new Map(); const reads = { blobs: 0, searches: 0, roots: 0 };
  const iter = list => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
  const file = f => { const id = 'f' + (++next); const node = { id, ...f, getId: () => id, getName: () => node.name, getUrl: () => `https://drive.google.com/file/d/${id}/view`,
    getDateCreated: () => new Date(node.created || '2026-12-01T14:55:00+09:00'), getLastUpdated: () => new Date(node.updated || node.created || '2026-12-01T14:55:00+09:00'),
    getSize: () => node.size ?? Buffer.byteLength(node.text || ''), getBlob: () => ({ getDataAsString: () => { reads.blobs++; return node.text || ''; } }) }; byId.set(id, node); return node; };
  const folder = f => { const id = 'd' + (++next); const node = { id, name: f.name, files: (f.files || []).map(file), folders: (f.folders || []).map(folder),
    getId: () => id, getName: () => node.name, getUrl: () => `https://drive.google.com/drive/folders/${id}`,
    getFolders: () => iter(node.folders), getFiles: () => iter(node.files), getFoldersByName: name => iter(node.folders.filter(item => item.name === name)) }; byId.set(id, node); return node; };
  const root = folder(tree);
  return { reads, root, byId, folder,
    getRootFolder: () => { reads.roots++; return root; },
    getFolderById: id => { const node = byId.get(id); if (!node?.folders) throw new Error('no such folder'); return node; },
    searchFiles: query => { reads.searches++; const ids = [...query.matchAll(/'([^']+)' in parents/g)].map(m => m[1]); return iter(ids.flatMap(id => byId.get(id)?.files || [])); } };
}
const at = (hm, day = '2026-12-01') => `${day}T${hm}:00+09:00`;
const ep03Plan = '# 목록\n\n### 01 `01_covered_diary.png` · 1차\n| 맨 아래 | `01-배경.png` | 책상 |\n| 소품 | `01-난중일기.png` | 표지 |\n\n### 02 `02_inventory_gap.png` · 1차\n| 맨 아래 | `02-배경.png` | |\n| 캐릭터 | `02-말랑이A.png` | |\n| 캐릭터 | `02-말랑이B.png` | |\n\n### 03 `03_title_black.png` · 1차\n03은 원본 한 장.\n\n분리 이미지는 5개다. `01-배경.png`는 35컷에서 다시 써요.';
function longformTree() {
  return { name: '내 드라이브', folders: [{ name: '[개인자료]', folders: [{ name: 'SNS Content Manager', folders: [{ name: '말랑이스토리', files: [{ name: '말랑이스토리_챗GPT_지침서.md', text: '지침' }], folders: [
    { name: 'EP03-난중일기', files: [
        { name: 'EP03-난중일기_대본.md', text: '# 대본 v1', updated: at('23:13', '2026-11-30') }, { name: 'EP03-난중일기_대본_v2.md', text: '# 대본 v2', updated: at('15:14') },
        { name: 'EP03-난중일기_스토리보드_v2.md', text: '# 보드' }, { name: 'EP03-난중일기_이미지스토리보드.pdf', size: 4694870 }, { name: 'EP03-난중일기_필요이미지목록_v2.md', text: ep03Plan }, { name: 'desktop.ini', text: '[x]' }],
      folders: [
        { name: '소통', files: [
          { name: '02_HIKARY_EP03-수정-답변.md', text: '# 02_HIKARY_EP03-수정-답변 (2026-12-01)\n\n반영했어요.', created: at('15:15') },
          { name: '00_루미_소통-안내.md', text: '# 00_루미_소통-안내 — 쓰는 법\n\n안내', created: at('14:55') },
          { name: '05_루미_EP03-레이어-A묶음-요청.md', text: '# 05\n\n| 컷 | 장수 |\n| --- | --- |\n| 02 | 9 |', created: at('16:33') },
          { name: '04_챗GPT_EP03-편지레이어-반영답변.md', text: '답변', created: at('16:06'), updated: at('16:40') },
          { name: '메모.md', text: '규칙 밖' }, { name: 'desktop.ini', text: '' }] },
        { name: '영상제작이미지', files: [{ name: 'EP03-난중일기_시안-수정.zip', size: 10 }, { name: 'EP03-난중일기_필요이미지목록.md', text: '# 옛 사본' }, { name: 'desktop.ini' }], folders: [
          { name: '01_컷별_원본', files: [{ name: '01_covered_diary.png' }, { name: 'desktop.ini' }] },
          { name: '애니메이션 레이어', folders: [{ name: '01컷', files: [{ name: '01-배경.png' }] }, { name: '02컷', files: [{ name: '02-배경.png' }, { name: '02-말랑이A.png' }, { name: '02-말랑이Z.png' }] }] }] }] },
    { name: 'EP02-구봉광산', files: [{ name: '말랑이스토리_구봉광산_대본초안.md', text: '대본' }, { name: '말랑이스토리_구봉광산_스토리보드.pdf', size: 5 }],
      folders: [{ name: '소통', files: [{ name: '00_루미_소통-안내.md', text: '안내' }] }, { name: '영상제작이미지', folders: [{ name: '01_컷별_원본', files: [{ name: '00_black.png' }, { name: '01_office_receiver.png' }] }, { name: '애니메이션 레이어', files: [{ name: '03-배경.png' }], folders: [{ name: '05컷', files: [{ name: '05-배경.png' }] }] }] }] },
    { name: '_아이디어' }] }] }] }] };
}
function longformEnv() {
  const env = runtime(); const drive = fakeDrive(longformTree()); env.context.DriveApp = drive;
  const call = (action, payload, token) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload, ...(token !== undefined && { token }) }) } }).text);
  const mal = drive.root.folders[0].folders[0].folders[0]; const ep3 = mal.folders[0];
  return { env, drive, call, mal, ep3, talk: ep3.folders[0], layers: ep3.folders[1].folders[1] };
}
test('v2.25.0 롱폼 목록은 드라이브 EP 폴더와 「롱폼」 탭을 EP 번호로 합친다 — 한쪽만 있어도 나오고, 폴더는 경로로 한 번 찾아 저장한다', () => {
  const { env, drive, call, mal } = longformEnv();
  assert.equal(call('longformSave', { ep: 1, title: '소리가 하루 동안 사라진다면', stage: '공개', publishAt: '2026-11-28 08:00', videoLink: 'https://youtu.be/abcdefghijk' }).ok, true);
  const list = call('longforms', {}).data;
  assert.equal(list.driveError, ''); assert.deepEqual(list.episodes.map(item => item.ep), [3, 2, 1], 'EP 큰 순서 · 「_아이디어」 폴더는 빼요');
  const [ep3, ep2, ep1] = list.episodes;
  assert.equal(ep1.drive, null); assert.equal(ep1.sheet.stage, '공개'); assert.equal(ep1.sheet.publishAt, '2026-11-28 08:00');
  assert.equal(ep3.sheet, null); assert.equal(ep3.drive.name, 'EP03-난중일기'); assert.equal(ep3.drive.topic, '난중일기');
  assert.deepEqual(ep3.drive.sotong.last, { no: 5, from: '루미', at: '2026-12-01 16:33' }); assert.equal(ep3.drive.sotong.waiting, '조이'); assert.equal(ep3.drive.sotong.count, 4);
  assert.deepEqual(ep3.drive.images, { originals: [1, 3], layers: [3, 5] }, '목록 기준: 원본 3컷 중 1 · 레이어 5장 중 3');
  assert.deepEqual(ep2.drive.images, { originals: [2, 0], layers: [2, 0] }, '목록이 없으면 장수만 (바로 아래 레이어도 세요)');
  assert.equal(env.props.get('LONGFORM_DRIVE_FOLDER'), mal.id, '찾은 폴더 ID를 저장해요');
  const roots = drive.reads.roots; call('longforms', {}); assert.equal(drive.reads.roots, roots, '다음부터는 저장한 ID로 바로 가요');
});
test('v2.25.0 소통은 번호 순서 · 보낸 쪽 · 자리 · 고친 표시로 오고, 규칙 밖 md는 따로 · desktop.ini는 빼며, 글은 고친 시각까지 같으면 다시 읽지 않는다', () => {
  const { drive, call, talk } = longformEnv();
  const data = call('sotong', { ep: 3 }).data;
  assert.deepEqual(data.messages.map(m => [m.no, m.from, m.side, m.topic]), [[0, '루미', 'left', '소통 안내'], [2, 'HIKARY', 'right', 'EP03 수정 답변'], [4, '조이', 'right', 'EP03 편지레이어 반영답변'], [5, '루미', 'left', 'EP03 레이어 A묶음 요청']]);
  assert.deepEqual(data.others, ['메모.md']); assert.equal(data.waiting, '조이');
  assert.equal(data.messages[2].edited, '2026-12-01 16:40', '만든 뒤 2분 넘게 지나 고친 글'); assert.equal(data.messages[0].edited, '');
  assert.match(data.messages[1].text, /반영했어요/); assert.match(data.messages[0].url, /^https:\/\/drive\.google\.com\/file\/d\//);
  assert.equal(data.messages[0].handle, undefined, '드라이브 객체는 보내지 않아요');
  const blobs = drive.reads.blobs; call('sotong', { ep: 3 }); assert.equal(drive.reads.blobs, blobs, '두 번째는 캐시');
  const file = talk.files.find(f => f.name.startsWith('02_')); file.updated = at('17:00'); file.text = '고친 글';
  assert.match(call('sotong', { ep: 3 }).data.messages[1].text, /고친 글/); assert.equal(drive.reads.blobs, blobs + 1, '고친 파일 하나만 다시 읽어요');
  talk.files.push(drive.folder({ name: 'x', files: [{ name: '06_조이_EP03-A묶음-답변.md', text: '올렸어요', created: at('18:00') }] }).files[0]);
  assert.equal(call('sotong', { ep: 3 }).data.waiting, '루미', '조이가 마지막이면 루미 차례');
});
test('v2.25.0 차례: 루미 → 조이, 조이·HIKARY → 루미, 모르는 보낸 쪽 → 없음 · GPT·챗GPT도 조이 (HIKARY님: "지피티 이름을 조이로 했어")', () => {
  const c = longformEnv().env.context;
  assert.equal(c.sotongWaiting_({ from: '루미' }), '조이'); assert.equal(c.sotongWaiting_({ from: '조이' }), '루미'); assert.equal(c.sotongWaiting_({ from: 'HIKARY' }), '루미');
  assert.equal(c.sotongWaiting_({ from: '기획팀' }), ''); assert.equal(c.sotongWaiting_(undefined), '');
  for (const name of ['조이', 'ChatGPT', 'gpt', '챗GPT', 'GPT', '지피티']) assert.equal(c.sotongFrom_(name), '조이', name);
  assert.equal(c.sotongFrom_('hikary'), 'HIKARY'); assert.equal(c.sotongFrom_('루미'), '루미');
});
test('v2.25.0 편 페이지: 문서는 종류마다 가장 높은 판(옛 판은 older), 그림은 필요이미지목록과 맞춰 컷마다 세고, 목록 밖 레이어를 알린다', () => {
  const { call } = longformEnv();
  const page = call('longform', { ep: 3 }).data;
  assert.deepEqual(page.drive.docs.map(d => [d.kind, d.version, d.md, d.older]), [['대본', 2, true, ['EP03-난중일기_대본.md']], ['스토리보드', 2, true, []], ['이미지 스토리보드', 1, false, []], ['필요이미지목록', 2, true, []]]);
  const img = page.drive.images; assert.equal(img.list, 'EP03-난중일기_필요이미지목록_v2.md', '편 폴더의 목록이 먼저');
  assert.deepEqual(img.cuts.map(c => [c.no, c.original, c.layers]), [['01', true, [1, 2]], ['02', false, [2, 3]], ['03', false, [0, 0]]]);
  assert.match(img.cuts[1].folderUrl, /drive\/folders\//); assert.equal(img.cuts[2].folderUrl, '');
  assert.deepEqual(img.outside, ['02-말랑이Z.png']);
  assert.deepEqual(page.drive.files.map(f => [f.name, f.kind]), [['EP03-난중일기_시안-수정.zip', 'ZIP'], ['EP03-난중일기_필요이미지목록.md', '글']], 'desktop.ini · 위 문서는 빼요');
  assert.deepEqual(call('longform', { ep: 2 }).data.drive.docs.map(d => d.kind), ['대본', '이미지 스토리보드']);
  assert.equal(call('longform', { ep: 7 }).ok, false);
});
test('v2.25.1 원본을 따로 안 그리는 컷(재사용 · 합성해 사용 · 프리컴프, 자기 레이어 없음)은 원본 수에서 빼고 「편집」 — 원본 한 장 · 자기 레이어가 있는 재사용 컷 · 원본이 온 컷은 그대로', () => {
  const { call, drive, ep3 } = longformEnv();
  ep3.files.find(f => f.name.endsWith('_필요이미지목록_v2.md')).text = [ // the shapes of the real EP03 list (기획팀 2026-12-02)
    '### 01 `01_covered_diary.png` · 1차\n| 맨 아래 | `01-배경.png` | |',
    '### 09 `09_three_empty_places.png` · 2차\n\n06 배경과 유리반사를 재사용.\n\n06컷 배경·유리반사 재사용. 09 원본은 06 프리컴프에서 출력.',
    '### 17 `17_framing_shop.png` · 1차\n\n39~40컷으로 작업대 재사용.\n\n| 캐릭터 | `17-말랑이A.png` | |',
    '### 22 `22_value_across_the_sea.png` · 3차\n\n**원본 한 장.** 편집에서 카메라 이동 또는 빛으로 움직임을 준다.',
    '### 35 `35_the_same_unveiling.png` · 2차\n\n01 전체 합성을 같은 크기로 재사용.',
    '### 40 `40_empty_workshop.png` · 2차\n\n17의 배경을 어둡게 합성해 사용.\n\n## 41–46 아궁이 앞의 마지막 편지\n\n재사용 (다음 묶음 글은 40에 들지 않아요)'
  ].join('\n\n');
  ep3.folders[1].folders[0].files.push(drive.folder({ name: 'x', files: [{ name: '35_the_same_unveiling.png' }] }).files[0]);
  const img = call('longform', { ep: 3 }).data.drive.images;
  assert.deepEqual(img.cuts.map(c => [c.no, c.original, c.edit]), [['01', true, false], ['09', false, true], ['17', false, false], ['22', false, false], ['35', true, false], ['40', false, true]]);
  assert.deepEqual([...img.originals], [2, 4], '원본 2/4 — 편집 2컷(09 · 40)은 분모에서 빼요'); assert.equal(img.edits, 2);
  assert.deepEqual([...call('longforms', { refresh: true }).data.episodes[0].drive.images.originals], [2, 4], '목록 줄도 같은 수');
});
test('v2.25.0 레이어 컷 폴더는 20개씩 묶어 한 번에 찾고, 10분 캐시로 다시 열 때는 드라이브를 덜 불러요', () => {
  const { drive, call, layers } = longformEnv();
  for (let i = 10; i < 33; i++) layers.folders.push(drive.folder({ name: `${i}컷` }));
  call('longform', { ep: 3 }); assert.equal(drive.reads.searches, 2, '25폴더 → 검색 2번');
  call('longform', { ep: 3 }); assert.equal(drive.reads.searches, 2, '캐시');
  call('longform', { ep: 3, refresh: true }); assert.equal(drive.reads.searches, 4, '⟳는 새로 읽어요');
});
test('v2.25.0 웹이 보내는 것은 EP 번호와 그 편 md 이름뿐 — 다른 모양·없는 이름·하위 폴더 파일은 거절한다', () => {
  const { call } = longformEnv();
  for (const ep of ['3', -1, 0, 1000, 2.5, '../x', '1AbCdEfG']) for (const action of ['sotong', 'longform', 'longformDoc']) assert.match(call(action, { ep, file: 'a.md' }).error, /EP 번호/, `${action} ${ep}`);
  assert.match(call('longformDoc', { ep: 3, file: 'EP03-난중일기_대본_v2.md' }).data.text, /대본 v2/);
  for (const file of ['../말랑이스토리_챗GPT_지침서.md', '01_covered_diary.png', '00_루미_소통-안내.md', 'EP03-난중일기_필요이미지목록.md', 'x'.repeat(201) + '.md', 7]) assert.equal(call('longformDoc', { ep: 3, file }).ok, false, String(file));
  assert.equal(call('sotong', { ep: 3 }, null).auth, true, '로그인 없이는 못 봐요'); assert.equal(call('longforms', {}, null).auth, true);
});
test('v2.25.0 폴더를 못 찾거나 권한이 없으면 알기 쉽게 — 목록은 시트 줄만이라도 보여 주고, 같은 EP 폴더가 둘이면 알린다', () => {
  const { env, drive, call } = longformEnv();
  call('longformSave', { ep: 1, title: '소리' });
  drive.root.folders[0].name = '[옮김]';
  const list = call('longforms', {}).data; assert.match(list.driveError, /말랑이스토리 폴더를 못 찾았어요/); assert.deepEqual(list.episodes.map(item => item.ep), [1]);
  assert.match(call('sotong', { ep: 3 }).error, /LONGFORM_DRIVE_FOLDER/);
  env.props.set('LONGFORM_DRIVE_FOLDER', 'gone'); assert.match(call('sotong', { ep: 3 }).error, /폴더를 열지 못했어요/);
  env.context.DriveApp = { getRootFolder() { throw new Error('Exception: You do not have permission'); } }; env.props.set('LONGFORM_DRIVE_FOLDER', '');
  assert.match(call('longforms', {}).data.driveError, /checkLongformDrive/, '권한이 없을 때');
  const twin = longformEnv(); twin.mal.folders.push(twin.drive.folder({ name: 'EP3-다른이름' }));
  assert.match(twin.call('sotong', { ep: 3 }).error, /EP3 폴더가 둘/);
});
test('v2.25.0 longformSave: 처음 저장할 때 「롱폼」 탭을 만들고, 보낸 칸만 바꾸며, 단계·공개일·링크·썸네일 모양과 revision을 지킨다', () => {
  const { env, call } = longformEnv();
  assert.equal(call('longforms', {}).ok, true); assert.equal(env.tabs.has('롱폼'), false, '읽기만으로는 탭을 만들지 않아요');
  const first = call('longformSave', { ep: 3, title: '난중일기가 도둑맞은 날', stage: '그림' }).data.episode;
  assert.deepEqual(env.tabs.get('롱폼').rows[0], ['EP', '제목', '주제', '단계', '공개일', '본편 링크', '쇼츠 링크', '썸네일', '메모', '고친 때']);
  assert.equal(first.stage, '그림'); assert.match(first.updatedAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  const second = call('longformSave', { ep: 3, memo: '=SUM(1)', revision: first.revision }).data.episode;
  assert.equal(second.title, '난중일기가 도둑맞은 날', '안 보낸 칸은 그대로'); assert.equal(second.memo, '=SUM(1)'); assert.equal(env.tabs.get('롱폼').rows.length, 2);
  assert.match(call('longformSave', { ep: 3, memo: '늦은 저장', revision: first.revision }).error, /다른 곳에서 이 편이 바뀌었어요/);
  for (const [payload, error] of [[{ ep: 3, stage: '편집' }, /단계는/], [{ ep: 3, publishAt: '12월 5일' }, /공개일은/], [{ ep: 3, videoLink: 'https://vimeo.com/1' }, /유튜브 주소/],
    [{ ep: 3, thumbUrl: 'https://example.com/a.png' }, /Cloudinary/], [{ ep: 3 }, /바꿀 칸/], [{ ep: '3', title: 'x' }, /EP 번호/]]) assert.match(call('longformSave', payload).error, error, JSON.stringify(payload));
  env.props.set('LOGIN_ID', 'hikary'); env.props.set('LOGIN_PASSWORD', 'pass-word-123');
  const token = call('login', { id: 'hikary', password: 'pass-word-123' }, null).data.token;
  assert.equal(call('longformSave', { ep: 3, stage: '대본 컨펌' }, token).data.episode.stage, '대본 컨펌', '로그인한 웹도 저장할 수 있어요 (2단계 ①②)');
  assert.equal(call('longformSave', { ep: 3, stage: '녹화' }, null).auth, true);
});
// v2.33.0 공개한 편의 목록 줄은 한 번 읽어 스크립트 속성에 남긴다. The looks count every folder listing under one EP.
function keptEnv() {
  const all = longformEnv(); const { env, mal, call, drive } = all; const looks = {};
  for (const folder of mal.folders) {
    const ep = Number(/^EP0*(\d+)-/.exec(folder.name)?.[1]); if (!ep) continue; looks[ep] = 0;
    const watch = node => { for (const name of ['getFiles', 'getFolders', 'getFoldersByName']) { const real = node[name]; node[name] = (...args) => { looks[ep]++; return real(...args); }; } node.folders.forEach(watch); };
    watch(folder);
  }
  const list = payload => { env.cache.clear(); for (const ep in looks) looks[ep] = 0; const data = call('longforms', payload || {}).data; return { data, ep: no => data.episodes.find(item => item.ep === no), looks: { ...looks } }; }; // no CacheService: as if hours had passed
  const message = (ep, name) => mal.folders.find(f => f.name.startsWith(ep)).folders[0].files.push(drive.folder({ name: 'x', files: [{ name, text: '글', created: at('20:00') }] }).files[0]);
  call('longformSave', { ep: 2, stage: '공개' }); call('longformSave', { ep: 3, stage: '녹화' });
  return { ...all, looks, list, message, kept: () => JSON.parse(env.props.get('LONGFORM_KEPT_0') || '{}') };
}
test('v2.33.0 공개한 편은 두 번째 목록부터 드라이브를 읽지 않고, 목록 ↻도 만드는 중인 편만 읽는다', () => {
  const { list, message, kept } = keptEnv();
  const first = list(); assert.ok(first.looks[2] > 0); assert.ok(first.looks[3] > 0); assert.deepEqual(Object.keys(kept()), ['2'], '만드는 중인 편은 남기지 않아요');
  message('EP02', '01_루미_마무리.md'); message('EP03', '06_조이_답변.md');
  for (const payload of [{}, { refresh: true }]) {
    const next = list(payload); assert.equal(next.looks[2], 0, JSON.stringify(payload)); assert.ok(next.looks[3] > 0);
    assert.deepEqual(next.ep(2).drive, first.ep(2).drive, '남긴 줄은 처음 읽은 것 그대로'); assert.equal(next.ep(3).drive.sotong.last.no, 6); assert.equal(next.data.later, 0);
  }
});
test('v2.33.0 공개한 편 화면의 ↻는 다시 읽고 남긴 줄(그림 수 · 소통 · 확인 시각)도 바꾼다 — 그냥 열 때는 안 바꾼다', () => {
  const { call, list, message, mal, drive, kept, env } = keptEnv(); const before = list().ep(2).drive;
  message('EP02', '01_조이_마무리.md'); mal.folders[1].folders[1].folders[0].files.push(drive.folder({ name: 'x', files: [{ name: '02_new.png' }] }).files[0]);
  env.cache.clear(); call('longform', { ep: 2 }); assert.deepEqual(kept()[2].drive, before);
  assert.equal(call('longform', { ep: 2, refresh: true }).data.driveError, '');
  const after = list(); assert.equal(after.looks[2], 0); assert.deepEqual(after.ep(2).drive.images.originals, [3, 0]); assert.equal(after.ep(2).drive.sotong.count, 2); assert.equal(after.ep(2).drive.sotong.last.from, '조이');
  call('longform', { ep: 3, refresh: true }); assert.equal(kept()[3], undefined, '만드는 중인 편의 ↻는 남기지 않아요');
});
test('v2.33.0 공개가 아니게 되거나, 폴더 이름이 바뀌거나, 폴더가 없어지면 남긴 줄을 쓰지 않는다', () => {
  const { call, list, message, mal, kept } = keptEnv(); list();
  message('EP02', '01_루미_다시.md'); call('longformSave', { ep: 2, stage: '녹화' });
  const again = list(); assert.ok(again.looks[2] > 0); assert.equal(again.ep(2).drive.sotong.count, 2); assert.deepEqual(kept(), {});
  call('longformSave', { ep: 2, stage: '공개' }); list(); message('EP02', '02_루미_또.md');
  call('longformSave', { ep: 2, stage: '녹화' }); call('longformSave', { ep: 2, stage: '공개', memo: '목록을 안 읽은 사이에 되돌림' });
  assert.equal(list().ep(2).drive.sotong.count, 3, '그사이 목록을 안 읽었어도 줄이 바뀌었으니 다시 읽어요');
  mal.folders[1].name = 'EP02-구봉광산-새이름'; assert.equal(list().ep(2).drive.topic, '구봉광산-새이름'); assert.equal(list().looks[2], 0);
  const [gone] = mal.folders.splice(1, 1); assert.equal(list().ep(2).drive, null); assert.deepEqual(kept(), {});
  mal.folders.push(gone); assert.ok(list().looks[2] > 0, '돌아오면 새로 읽어요');
});
test('v2.33.0 드라이브 오류는 남기지 않고 먼저 남긴 줄도 지우지 않으며, 다음 번에 다시 읽는다', () => {
  const { call, env, list, mal, kept } = keptEnv(); const talk = mal.folders[1].folders[0], real = talk.getFiles; const broken = () => { throw new Error('Drive 오류'); };
  talk.getFiles = broken; const failed = list(); assert.ok(failed.data.driveError); assert.equal(failed.ep(2).drive, null); assert.deepEqual(kept(), {});
  talk.getFiles = real; const good = list(); assert.equal(good.data.driveError, ''); const line = kept()[2]; assert.ok(line);
  talk.getFiles = broken; env.cache.clear(); assert.ok(call('longform', { ep: 2, refresh: true }).data.driveError); assert.deepEqual(kept()[2], line);
  const root = env.context.DriveApp.getFolderById; env.context.DriveApp.getFolderById = broken; assert.ok(list().data.driveError); assert.deepEqual(kept()[2], line); env.context.DriveApp.getFolderById = root;
  assert.deepEqual(list().ep(2).drive, good.ep(2).drive);
  talk.getFiles = real; env.props.set('LONGFORM_KEPT_0', '{깨진 글'); assert.deepEqual(list().ep(2).drive.images, good.ep(2).drive.images); assert.ok(kept()[2], '깨진 값은 새로 읽어 바로잡아요');
});
test('v2.33.0 아직 안 남긴 공개 편이 많으면 한 번에 조금씩(적어도 한 편) 읽고 남은 수를 알리며, 열 편을 한 속성에 담아도 9KB 안이다', () => {
  const { env, call, list, mal, drive } = keptEnv(); const long = '가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나';
  for (let n = 10; n < 20; n++) {
    mal.folders.push(drive.folder({ name: `EP${n}-${long}`, folders: [{ name: '소통', files: [{ name: '101_HIKARY_답.md', text: '글' }] }] }));
    call('longformSave', { ep: n, stage: '공개' });
  }
  env.context.LONGFORM_LIST_MS = -1; // the time is up at once
  const left = []; for (let i = 0; i < 20; i++) { const { data } = list(); left.push(data.later); assert.equal(data.episodes.filter(item => item.later && !item.drive).length, data.later); assert.ok(data.episodes.find(item => item.ep === 3).drive, '만드는 편은 늘 먼저'); if (!data.later) break; }
  assert.deepEqual(left, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  const book = env.props.get('LONGFORM_KEPT_1'), lines = JSON.parse(book); assert.equal(Object.keys(lines).length, 10);
  for (const line of Object.values(lines)) { const id = 'x'.repeat(33), url = 'https://drive.google.com/drive/folders/' + id; line.id = id; line.drive.folderUrl = line.drive.sotong.folderUrl = url; } // real ids are 33 letters
  assert.ok(Buffer.byteLength(JSON.stringify(lines)) < 9000, String(Buffer.byteLength(JSON.stringify(lines))));
});
test('v2.33.0 남기는 데 실패해도(자물쇠 · 속성 한도) 목록은 그대로 나온다', () => {
  const { env, list, kept } = keptEnv(); const lock = env.context.LockService, service = env.context.PropertiesService;
  env.context.LockService = { getScriptLock: () => ({ tryLock: () => false, releaseLock() {} }) }; assert.ok(list().ep(2).drive); assert.deepEqual(kept(), {}); env.context.LockService = lock;
  env.context.PropertiesService = { getScriptProperties: () => ({ ...service.getScriptProperties(), setProperty() { throw new Error('too large'); } }) };
  const data = list(); assert.ok(data.ep(2).drive); assert.equal(data.data.driveError, ''); assert.deepEqual(kept(), {});
});
// v2.26.0 유튜브 공개 숫자: a fake YouTube Data API behind UrlFetchApp with made-up numbers (real numbers never go in the repo).
const YT_KEY = 'test-youtube-key-0123';
function fakeYoutube(env, videos, channel = { subscriberCount: '345', viewCount: '15000', videoCount: '4', hiddenSubscriberCount: false }) {
  const calls = []; let fail = null;
  env.context.UrlFetchApp = { fetch(url, options) {
    const at = new URL(url); const id = at.searchParams.get('id'); const path = at.pathname.split('/').pop();
    calls.push([path, at.searchParams.get('part'), id]);
    assert.equal(options.headers['X-goog-api-key'], YT_KEY, '키는 머리글로'); assert.ok(!url.includes(YT_KEY), '주소에는 키가 없어요');
    const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
    if (fail) return reply(403, { error: { message: fail } });
    if (path === 'videos') return reply(200, { items: id.split(',').filter(one => videos[one]).map(one => ({ id: one, ...videos[one] })) });
    return reply(200, { items: [{ id, statistics: channel }] });
  } };
  return { calls, failWith: message => { fail = message; } };
}
test('v2.26.0 유튜브 공개 숫자: API 키로 본편 · 쇼츠 링크를 한 번에 묶어 읽고, 공개 전 · 못 찾은 영상은 「공개 전」, 구독자 수는 채널에서', () => {
  const { env, call } = longformEnv(); env.props.set('YOUTUBE_API_KEY', YT_KEY);
  const yt = fakeYoutube(env, {
    MOCKep01aaa: { statistics: { viewCount: '4321', likeCount: '87', commentCount: '12' }, status: { privacyStatus: 'public' } },
    MOCKep01sss: { statistics: { viewCount: '9876', commentCount: '5' }, status: { privacyStatus: 'public' } }, // likes hidden
    MOCKep02vvv: { statistics: {}, status: { privacyStatus: 'private' } } });
  call('longformSave', { ep: 1, videoLink: 'https://www.youtube.com/watch?v=MOCKep01aaa&t=3s', shortsLink: 'https://youtube.com/shorts/MOCKep01sss?feature=share' });
  call('longformSave', { ep: 2, videoLink: 'https://youtu.be/MOCKep02vvv', shortsLink: 'https://youtu.be/MOCKgone000' });
  const list = call('longforms', {}).data;
  assert.deepEqual(yt.calls, [['videos', 'statistics,status', 'MOCKep01aaa,MOCKep01sss,MOCKep02vvv,MOCKgone000'], ['channels', 'statistics', 'UCF0h5zdcpsJAx7m4wITKscA']], '영상 넷을 한 번에 · 채널 한 번');
  const byEp = Object.fromEntries(list.episodes.map(item => [item.ep, item.youtube]));
  assert.deepEqual(byEp[1], { video: { public: true, views: 4321, likes: 87, comments: 12 }, shorts: { public: true, views: 9876, likes: null, comments: 5 } }, '좋아요를 숨긴 영상은 null');
  assert.deepEqual(byEp[2], { video: { public: false, status: 'private' }, shorts: { public: false, status: '' } }, '예약(비공개) · 못 찾은 영상은 공개 전');
  assert.equal(byEp[3], null, '시트 줄이 없는 편은 숫자도 없어요');
  assert.deepEqual(list.channel, { subscribers: 345, views: 15000, videos: 4 }); assert.match(list.youtubeAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/); assert.equal(list.youtubeError, '');
  assert.deepEqual(call('longform', { ep: 1 }).data.youtube.video.views, 4321, '편 페이지도 같은 숫자');
  call('longforms', {}); call('longforms', { refresh: true }); assert.equal(yt.calls.length, 2, '6시간 안 · ↻도 1분 안이면 다시 안 읽어요');
  call('longformSave', { ep: 3, videoLink: 'https://youtu.be/MOCKep03vvv' }); call('longforms', {});
  assert.equal(yt.calls.length, 4, '숫자가 없는 새 링크가 생기면 바로 읽어요');
  const saved = JSON.parse(env.props.get('LONGFORM_YOUTUBE')); saved.atMs -= 7 * 3600000; env.props.set('LONGFORM_YOUTUBE', JSON.stringify(saved));
  call('longforms', {}); assert.equal(yt.calls.length, 6, '6시간이 지나면 다시 읽어요');
  assert.ok(!env.props.get('LONGFORM_YOUTUBE').includes(YT_KEY), '저장한 숫자에 키가 섞이지 않아요');
});
test('v2.26.0 키가 없거나 유튜브가 거절해도 롱폼 목록은 나오고, 전 숫자를 지키며 이유를 알려요 — 거절 뒤 10분은 다시 안 불러요 (↻는 불러요)', () => {
  const { env, call } = longformEnv();
  call('longformSave', { ep: 1, videoLink: 'https://youtu.be/MOCKep01aaa' });
  const none = call('longforms', {}).data; // no key yet: nothing is called, the list still comes
  assert.equal(none.episodes.length, 3); assert.match(none.youtubeError, /YOUTUBE_API_KEY/); assert.equal(none.episodes.find(e => e.ep === 1).youtube.video, null); assert.equal(env.fetches(), 0);
  const yt = fakeYoutube(env, { MOCKep01aaa: { statistics: { viewCount: '10', likeCount: '1', commentCount: '0' }, status: { privacyStatus: 'public' } } });
  env.props.set('YOUTUBE_API_KEY', YT_KEY);
  assert.equal(call('longforms', {}).data.episodes.find(e => e.ep === 1).youtube.video.views, 10, '키를 넣으면 바로 읽어요 (기다리지 않아요)');
  const saved = JSON.parse(env.props.get('LONGFORM_YOUTUBE')); saved.atMs -= 7 * 3600000; env.props.set('LONGFORM_YOUTUBE', JSON.stringify(saved));
  yt.failWith('The request cannot be completed because you have exceeded your quota.');
  const old = call('longforms', {}).data;
  assert.equal(old.episodes.find(e => e.ep === 1).youtube.video.views, 10, '못 읽으면 전 숫자를 보여 줘요'); assert.match(old.youtubeError, /exceeded your quota.*숫자를 보여 줘요/);
  const calls = yt.calls.length; call('longforms', {}); assert.equal(yt.calls.length, calls, '거절 뒤 10분은 기다려요');
  call('longforms', { refresh: true }); assert.equal(yt.calls.length, calls + 1, '↻는 바로 다시 불러요');
});
test('v2.26.0 유튜브 주소에서 영상 ID: watch?v= · youtu.be · shorts · 뒤에 붙은 값은 빼고, 모양이 다르면 빈칸', () => {
  const c = longformEnv().env.context;
  for (const [url, id] of [['https://www.youtube.com/watch?v=abcdefghijk&t=3s', 'abcdefghijk'], ['https://youtu.be/abcdefghijk?si=x', 'abcdefghijk'], ['https://youtube.com/shorts/abcdefghijk', 'abcdefghijk'],
    ['https://m.youtube.com/watch?feature=share&v=abcdefghijk', 'abcdefghijk'], ['https://youtu.be/short', ''], ['https://www.youtube.com/watch?v=abcdefghijkl', ''], ['', '']]) assert.equal(c.youtubeId_(url), id, url);
});
// v2.28.0 공개 뒤 자동 채우기: the channel's uploads behind a fake YouTube (made-up ids; titles and times shaped like EP01 · 02's).
function fakeUploads(env, uploads) {
  const calls = []; let fail = null;
  env.context.UrlFetchApp = { fetch(url, options) {
    const at = new URL(url); const path = at.pathname.split('/').pop(); calls.push(path);
    assert.equal(options.headers['X-goog-api-key'], YT_KEY); assert.ok(!url.includes(YT_KEY));
    const reply = body => ({ getResponseCode: () => fail ? 403 : 200, getContentText: () => JSON.stringify(fail ? { error: { message: fail } } : body) });
    if (path === 'playlistItems') { assert.equal(at.searchParams.get('playlistId'), 'UUF0h5zdcpsJAx7m4wITKscA', '채널의 업로드 목록'); return reply({ items: uploads.map(v => ({ contentDetails: { videoId: v.id } })) }); }
    const ids = at.searchParams.get('id').split(',');
    return reply({ items: uploads.filter(v => ids.includes(v.id) && v.privacy !== 'gone').map(v => ({ id: v.id, snippet: { title: v.title, publishedAt: v.at }, contentDetails: { duration: v.dur }, status: { privacyStatus: v.privacy || 'public' } })) });
  } };
  return { calls, failWith: message => { fail = message; } };
}
const kst = text => new Date(text.replace(' ', 'T') + ':00+09:00').getTime();
test('v2.28.0 공개 뒤 자동 채우기: 공개 시각 ±1시간이나 제목으로 EP를 맞춰 빈 본편 · 쇼츠 링크를 채우고 예약 → 공개, 이미 넣은 칸은 그대로', () => {
  const { env, call } = longformEnv(); env.props.set('YOUTUBE_API_KEY', YT_KEY);
  call('longformSave', { ep: 1, title: '소리가 하루 동안 사라진다면? 밴드 첫 무대는 열릴까', stage: '예약', publishAt: '2026-11-28 08:00' });
  call('longformSave', { ep: 2, title: '땅속 125m에서 걸려 온 전화', stage: '예약', publishAt: '2026-12-01 08:00', videoLink: 'https://youtu.be/MOCKep02vvv' });
  call('longformSave', { ep: 3, title: '난중일기가 도둑맞은 날', stage: '예약', publishAt: '2026-12-05 08:00' });
  const yt = fakeUploads(env, [
    { id: 'MOCKep01vid', title: '소리가 하루 동안 사라진다면? 밴드 첫 무대는 열릴까', at: '2026-11-27T23:00:00Z', dur: 'PT6M10S' },
    { id: 'MOCKep01sho', title: '소리가 하루 동안 사라진다면? 6시 무대는 열릴까', at: '2026-11-27T23:00:23Z', dur: 'PT45S' },
    { id: 'MOCKmid0000', title: '사이 길이', at: '2026-11-27T23:00:40Z', dur: 'PT3M30S' }, // 3~4분: 본편도 쇼츠도 아니라 버려요
    { id: 'MOCKep02vvv', title: '땅속 125m에서 걸려 온 전화', at: '2026-11-30T23:00:32Z', dur: 'PT7M' },
    { id: 'MOCKep02sho', title: '땅속 125m에서 걸려 온 전화 — 「저, 아직 살아 있어요」', at: '2026-12-01T03:00:00Z', dur: 'PT40S' }, // 4시간 뒤 · 제목으로
    { id: 'MOCKold0000', title: '땅속 125m에서 걸려 온 전화 예고', at: '2026-11-01T03:00:00Z', dur: 'PT30S' }, // 공개일보다 한참 전
    { id: 'MOCKpriv000', title: '난중일기가 도둑맞은 날', at: '2026-12-04T23:00:00Z', dur: 'PT8M', privacy: 'private' }]);
  assert.deepEqual([...env.context.syncLongform_(kst('2026-12-01 13:00'))], [1, 2]);
  assert.deepEqual(yt.calls, ['playlistItems', 'videos'], '한 번에 두 번만');
  const byEp = Object.fromEntries(call('longforms', {}).data.episodes.filter(e => e.sheet).map(e => [e.ep, e.sheet]));
  assert.equal(byEp[1].videoLink, 'https://www.youtube.com/watch?v=MOCKep01vid'); assert.equal(byEp[1].shortsLink, 'https://www.youtube.com/shorts/MOCKep01sho'); assert.equal(byEp[1].stage, '공개');
  assert.equal(byEp[2].videoLink, 'https://youtu.be/MOCKep02vvv', '사람이 넣은 링크는 그대로'); assert.equal(byEp[2].shortsLink, 'https://www.youtube.com/shorts/MOCKep02sho'); assert.equal(byEp[2].stage, '공개', '넣어 둔 본편이 공개라 공개로');
  assert.equal(byEp[3].stage, '예약'); assert.equal(byEp[3].videoLink, '', '공개일 전 · 비공개 영상은 손대지 않아요');
  const before = yt.calls.length; env.context.syncLongform_(kst('2026-12-01 13:10'));
  assert.equal(yt.calls.length, before, '채울 게 없으면 유튜브를 부르지 않아요 (EP03은 공개일 전)');
  env.context.syncLongform_(kst('2026-12-05 08:10')); assert.equal(yt.calls.length, before + 2, 'EP03은 공개일이 지나면 봐요');
  env.context.syncLongform_(kst('2026-12-05 08:20')); env.context.syncLongform_(kst('2026-12-19 07:59'));
  assert.equal(yt.calls.length, before + 6, '못 찾으면 14일까지 매번 봐요');
  env.context.syncLongform_(kst('2026-12-19 08:01')); assert.equal(yt.calls.length, before + 6, '14일이 지나면 그만 봐요');
});
test('v2.28.0 자동 채우기는 헷갈리면 비워 둔다 — 두 EP에 맞는 영상, 한 EP에 쇼츠 둘 · 다른 단계는 그대로, 실패는 롱폼 목록에 알린다', () => {
  const { env, call } = longformEnv(); env.props.set('YOUTUBE_API_KEY', YT_KEY);
  call('longformSave', { ep: 5, title: '가', stage: '예약', publishAt: '2026-12-02 08:00' });
  call('longformSave', { ep: 6, title: '나', stage: '예약', publishAt: '2026-12-02 08:30' });
  call('longformSave', { ep: 7, title: '다', stage: '완성 컨펌', publishAt: '2026-12-03 08:00' });
  const yt = fakeUploads(env, [
    { id: 'MOCKboth000', title: '어느 쪽', at: '2026-12-01T23:15:00Z', dur: 'PT6M' }, // 08:15 — EP05 · EP06 둘 다 1시간 안
    { id: 'MOCKep07vid', title: '다', at: '2026-12-02T23:00:00Z', dur: 'PT9M' },
    { id: 'MOCKep07s01', title: '쇼츠 하나', at: '2026-12-02T23:00:05Z', dur: 'PT50S' }, { id: 'MOCKep07s02', title: '쇼츠 둘', at: '2026-12-02T23:00:09Z', dur: 'PT35S' }]);
  assert.deepEqual([...env.context.syncLongform_(kst('2026-12-03 09:00'))], [7]);
  const byEp = Object.fromEntries(call('longforms', {}).data.episodes.filter(e => e.sheet).map(e => [e.ep, e.sheet]));
  assert.equal(byEp[5].videoLink + byEp[6].videoLink, '', '두 EP에 맞는 영상은 어느 쪽에도 안 넣어요');
  assert.equal(byEp[7].videoLink, 'https://www.youtube.com/watch?v=MOCKep07vid'); assert.equal(byEp[7].shortsLink, '', '쇼츠가 둘이면 비워요'); assert.equal(byEp[7].stage, '완성 컨펌', '예약 · 빈 단계만 공개로 바꿔요');
  // A link that came in after the trigger read the row stays (the lock re-reads it).
  call('longformSave', { ep: 5, videoLink: 'https://youtu.be/MOCKhuman00' });
  env.context.saveLongform_({ ep: 5, videoLink: 'https://www.youtube.com/watch?v=MOCKboth000', stage: '공개' }, true);
  const five = call('longform', { ep: 5 }).data.sheet; assert.equal(five.videoLink, 'https://youtu.be/MOCKhuman00'); assert.equal(five.stage, '공개');
  yt.failWith('The request cannot be completed because you have exceeded your quota.');
  assert.deepEqual([...env.context.syncLongform_(kst('2026-12-03 09:10'))], []);
  assert.match(call('longforms', {}).data.youtubeError, /공개 영상 자동 채우기 — .*exceeded your quota/);
  yt.failWith(null); env.context.syncLongform_(kst('2026-12-03 09:20'));
  assert.doesNotMatch(call('longforms', {}).data.youtubeError, /자동 채우기/, '다음에 되면 알림도 지워요');
  env.props.delete('YOUTUBE_API_KEY'); const calls = yt.calls.length; env.context.syncLongform_(kst('2026-12-03 09:30')); assert.equal(yt.calls.length, calls, '키가 없으면 안 불러요');
});
test('v2.25.0 2단계 웹 저장: 공개일은 날짜만 넣거나 빈 값으로 지울 수 있고, 보낸 칸 말고는 그대로', () => {
  const { call } = longformEnv();
  const first = call('longformSave', { ep: 3, stage: '그림', publishAt: '2026-12-05 08:00', memo: '루미 메모' }).data.episode;
  const dateOnly = call('longformSave', { ep: 3, publishAt: '2026-12-06', revision: first.revision }).data.episode;
  assert.equal(dateOnly.publishAt, '2026-12-06'); assert.equal(dateOnly.memo, '루미 메모');
  const cleared = call('longformSave', { ep: 3, publishAt: '', videoLink: 'https://youtu.be/abcdefghijk', revision: dateOnly.revision }).data.episode;
  assert.equal(cleared.publishAt, ''); assert.equal(cleared.videoLink, 'https://youtu.be/abcdefghijk'); assert.equal(cleared.stage, '그림'); assert.equal(cleared.memo, '루미 메모');
});

// v2.29.0 스레드 (Threads.js): 「게시」 records, the trigger posts the carousel and the first reply through the Threads API.
const TH_TOKEN = 'th-token-secret-0123456789';
const kstOf = ms => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
function threadsEnv() {
  const env = runtime();
  for (const [key, value] of Object.entries({ CLOUDINARY_CLOUD_NAME: 'mycloud', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'cloud-secret', PUBLISH_CODE: CODE, THREADS_TOKEN: TH_TOKEN })) env.props.set(key, value);
  env.props.set('CLOUDINARY_USAGE', JSON.stringify({ fetchedAt: Date.now(), credits: { used: 1, limit: 25, percent: 4 } }));
  env.context.METRICS_HOUR = 24;
  const sent = []; const state = { status: 'FINISHED', failReply: false, refresh: true, refreshMessage: 'Session has expired', next: 0, containers: {}, posted: [], pending: new Set(), failCarousel: false };
  const postedAt = Date.now() - 60e3; // Threads' post time; a fixed day went past the 24-hour reply window (red from 2026-12-16)
  const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
  env.context.UrlFetchApp.fetch = (url, options) => {
    sent.push({ url, options });
    const match = /^https:\/\/graph\.threads\.(net|com)\/([^?]+)(?:\?(.*))?$/.exec(url); assert.ok(match, url);
    const path = match[2]; const params = options.method === 'get' ? Object.fromEntries(new URLSearchParams(match[3])) : options.payload;
    assert.equal(params.access_token, env.props.get('THREADS_TOKEN'));
    if (path === 'v1.0/me') return reply(200, { id: '777', username: 'hikary.vibe' });
    if (path === 'refresh_access_token') return state.refresh ? reply(200, { access_token: 'th-token-new', token_type: 'bearer', expires_in: 5183944 }) : reply(400, { error: { message: state.refreshMessage, code: 190 } });
    if (path === 'v1.0/777/threads') {
      if (params.reply_to_id && state.failReply) return reply(400, { error: { message: 'Reply failed', code: 1 } });
      if (params.media_type === 'CAROUSEL' && state.failCarousel) return reply(400, { error: { message: `The children with IDs ${params.children} are invalid, nonexistent, or expired.`, code: 100 } });
      const id = 'c' + (++state.next); state.containers[id] = params; return reply(200, { id });
    }
    if (path === 'v1.0/777/threads_publish') { const id = String(9000 + state.posted.length); state.posted.push(state.containers[params.creation_id]); return reply(200, { id }); }
    if (/^v1\.0\/c\d+$/.test(path)) return reply(200, { status: state.pending.has(path.slice(5)) ? 'IN_PROGRESS' : state.status, error_message: state.status === 'ERROR' ? 'INVALID_ASPEC_RATIO' : undefined });
    if (/^v1\.0\/9\d+$/.test(path)) return reply(200, { permalink: 'https://www.threads.com/@hikary.vibe/post/ABC', timestamp: new Date(postedAt).toISOString().slice(0, 19) + '+0000' });
    throw new Error('unexpected ' + path);
  };
  const IMG = n => `https://res.cloudinary.com/mycloud/image/upload/v1/hikary/threads/x/${String(n).padStart(2, '0')}.png`;
  const REPLY = '여기서 봐요 👇\nhttps://link.coupang.com/a/abc\n\n이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
  const input = { ...sample(), affiliateUrl: 'https://link.coupang.com/a/abc', threads: '대천항이 한눈에! 🌊\n\n#대천여행', threadsReply: REPLY, threadsImages: [1, 2, 3].map(IMG).join('\n') };
  env.context.saveEntry_(input);
  const entry = () => env.context.readEntries_()[0];
  const dueAt = new Date(Date.now() + 3600e3).toISOString();
  const call = payload => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'publish', payload: { id: input.id, revision: entry().revision, dueAt, code: CODE, platforms: ['threads'], ...payload } }) } }).text);
  const set = changes => env.context.saveEntry_({ ...entry(), ...changes });
  const due = (minutes = 5) => set({ threadsDate: kstOf(Date.now() - minutes * 60e3) });
  const published = () => sent.filter(item => item.url.endsWith('/threads_publish')).length;
  return { env, sent, state, call, entry, input, set, due, published, IMG, REPLY, dueAt, postedAt };
}
test('v2.29.0 스레드 게시는 Threads를 부르지 않고 예약됨·시각만 남기며, 영상이 없어도 되고, 고지·링크·장수·글자수가 어긋나면 받지 않는다', () => {
  const { sent, call, entry, set, IMG, REPLY, dueAt } = threadsEnv();
  for (const [changes, why] of [[{ threadsReply: REPLY.replace('쿠팡 파트너스', '파트너스') }, /고지/], [{ threadsReply: '이 포스팅은 쿠팡 파트너스 활동의 일환으로' }, /링크가 없어요/],
    [{ threadsImages: IMG(1) }, /2~20장/], [{ threadsImages: [IMG(1), 'https://res.cloudinary.com/othercloud/image/upload/v1/hikary/threads/x/02.png'].join('\n') }, /hikary\/threads/],
    [{ threads: '가'.repeat(498) + '🌊' }, /500자를 넘어요 \(502자\)/], [{ threads: '' }, /본글이 비어/]]) {
    set(changes); const result = call({}).data.results.threads;
    assert.equal(result.ok, false); assert.match(result.error, why); assert.equal(entry().threadsStatus, '미업로드');
    set({ threads: '대천항이 한눈에! 🌊', threadsReply: REPLY, threadsImages: [1, 2, 3].map(IMG).join('\n') });
  }
  const done = call({}); assert.equal(done.ok, true); assert.equal(done.data.results.threads.ok, true);
  assert.equal(entry().threadsStatus, '예약됨'); assert.equal(entry().threadsDate, kstOf(Date.parse(dueAt)));
  assert.equal(entry().videoUrl, '', '영상 없이도 스레드는 예약한다'); assert.equal(sent.length, 0, 'Threads도 Buffer도 부르지 않는다');
  assert.match(call({}).error, /스레드은\(는\) 이미 예약됨/);
});
test('v2.29.0 트리거는 시각이 지나면 카드뉴스를 차례대로 캐러셀로 올리고 첫 답글을 달며, 다시 돌아도 두 번 올리지 않는다', () => {
  const { env, sent, state, call, entry, due, published, IMG, REPLY, postedAt } = threadsEnv();
  call({}); env.context.syncThreads_();
  assert.equal(sent.length, 0, '시각 전에는 부르지 않는다 (첫 날은 토큰 새로 고침도 날짜만 적는다)');
  due(); env.context.syncPublishing();
  const items = Object.values(state.containers);
  assert.deepEqual(items.slice(0, 3).map(item => [item.media_type, item.is_carousel_item, item.image_url]), [1, 2, 3].map(n => ['IMAGE', 'true', IMG(n)]));
  assert.deepEqual([items[3].media_type, items[3].children, items[3].text], ['CAROUSEL', 'c1,c2,c3', '대천항이 한눈에! 🌊\n\n#대천여행']);
  assert.deepEqual([items[4].media_type, items[4].reply_to_id, items[4].text], ['TEXT', '9000', REPLY]);
  assert.deepEqual(state.posted.map(item => item.media_type), ['CAROUSEL', 'TEXT']);
  const saved = entry();
  assert.deepEqual([saved.threadsStatus, saved.threadsPostId, saved.threadsLink, saved.threadsDate, saved.publishError], ['업로드완료', '9000/9001', 'https://www.threads.com/@hikary.vibe/post/ABC', kstOf(postedAt), '']);
  const count = sent.length; env.context.syncThreads_(); assert.equal(sent.length, count, '다 올렸으면 다시 부르지 않는다');
  assert.equal(published(), 2);
  for (const item of sent) assert.ok(!item.url.includes(TH_TOKEN) || item.options.method === 'get', '토큰은 GET 주소에만 실린다');
  assert.ok(!JSON.stringify(env.context.readEntries_()).includes(TH_TOKEN));
});
test('v2.29.0 답글만 실패하면 업로드완료로 두고 다음 차례에 답글만 다시 달며, 하루가 지나면 멈춘다', () => {
  const { env, state, call, entry, due, set, published } = threadsEnv();
  state.failReply = true; call({}); due(); env.context.syncThreads_();
  assert.deepEqual([entry().threadsStatus, entry().threadsPostId], ['업로드완료', '9000']); assert.equal(published(), 1);
  assert.match(entry().publishError, /^스레드: 첫 답글\(링크\)을 못 달았어요 — .*Reply failed$/m);
  state.failReply = false; env.context.syncThreads_();
  assert.equal(entry().threadsPostId, '9000/9001'); assert.equal(published(), 2, '본글은 다시 올리지 않는다'); assert.equal(entry().publishError, '');
  assert.equal(Object.values(state.containers).filter(item => item.media_type === 'CAROUSEL').length, 1);
  set({ threadsPostId: '9000', threadsDate: kstOf(Date.now() - 25 * 3600e3) }); env.context.syncThreads_(); assert.equal(published(), 2, '24시간이 지나면 다시 달지 않는다');
});
test('v2.29.0 사진 처리가 덜 됐으면 예약됨으로 두고 다시 하며, 거절은 오류, 6시간 넘게 늦은 예약은 올리지 않는다', () => {
  const { env, sent, state, call, entry, due, published } = threadsEnv();
  state.status = 'IN_PROGRESS'; call({}); due(); env.context.syncThreads_();
  assert.deepEqual([entry().threadsStatus, entry().threadsPostId, published()], ['예약됨', '', 0]); assert.match(entry().publishError, /^스레드: .*처리하는 중/m);
  state.status = 'ERROR'; env.context.syncThreads_();
  assert.equal(entry().threadsStatus, '오류'); assert.match(entry().publishError, /^스레드: 스레드가 받지 않았어요 \(ERROR · INVALID_ASPEC_RATIO\)/m); assert.equal(published(), 0);
  state.status = 'FINISHED'; call({}); due(7 * 60); const before = sent.length; env.context.syncThreads_();
  assert.equal(entry().threadsStatus, '오류'); assert.match(entry().publishError, /6시간 넘게 지나/); assert.equal(sent.length, before, '늦은 예약은 아무도 부르지 않는다');
});
// v2.30.1: 291 stopped as 오류 on "children … invalid" — the carousel was made while a photo was still processing.
test('v2.30.1 사진 하나라도 덜 끝났으면 캐러셀을 만들지 않고 예약됨으로 두며, 「children … invalid」도 10분 뒤에 다시 한다', () => {
  const { env, state, call, entry, due, published } = threadsEnv();
  const carousels = () => Object.values(state.containers).filter(item => item.media_type === 'CAROUSEL').length;
  state.pending.add('c3'); call({}); due(); env.context.syncThreads_(); // c1 · c2 FINISHED, c3 still IN_PROGRESS
  assert.deepEqual([entry().threadsStatus, entry().threadsPostId, carousels(), published()], ['예약됨', '', 0, 0]);
  assert.match(entry().publishError, /^스레드: 스레드가 사진을 아직 처리하는 중이에요 — 10분 뒤에 다시 올려요\.$/m);
  state.failCarousel = true; env.context.syncThreads_(); // new photo containers c4–c6 are ready, Meta still refuses the carousel
  assert.deepEqual([entry().threadsStatus, entry().threadsPostId, published()], ['예약됨', '', 0]);
  assert.match(entry().publishError, /^스레드: Threads 오류: The children with IDs c4,c5,c6 are invalid, nonexistent, or expired\. — 10분 뒤에 다시 올려요\.$/m);
  state.failCarousel = false; env.context.syncThreads_();
  assert.deepEqual([entry().threadsStatus, entry().threadsPostId, entry().publishError, carousels()], ['업로드완료', '9000/9001', '', 1], '거절된 캐러셀은 컨테이너가 남지 않는다');
});
test('v2.29.0 열쇠는 첫날 날짜만 적고 7일 뒤 하루 한 번 새로 고치며, 실패는 토큰 없이 남기고 status에 계정·주소를 싣는다', () => {
  const { env, sent, state } = threadsEnv(); const props = env.props;
  env.context.syncThreads_(); assert.ok(props.get('THREADS_TOKEN_AT')); assert.equal(sent.length, 0);
  props.set('THREADS_TOKEN_AT', kstOf(Date.now() - 8 * 864e5)); state.refresh = false; state.refreshMessage = `bad token ${TH_TOKEN}`;
  env.context.syncThreads_();
  const error = JSON.parse(props.get('THREADS_TOKEN_ERROR')); assert.match(error.message, /bad token …/); assert.ok(!props.get('THREADS_TOKEN_ERROR').includes(TH_TOKEN));
  assert.equal(props.get('THREADS_TOKEN'), TH_TOKEN); const calls = sent.length; env.context.syncThreads_(); assert.equal(sent.length, calls, '같은 날은 다시 묻지 않는다');
  props.delete('THREADS_TOKEN_TRY'); state.refresh = true; env.context.syncThreads_();
  assert.equal(props.get('THREADS_TOKEN'), 'th-token-new'); assert.equal(props.get('THREADS_TOKEN_AT'), kstOf(Date.now())); assert.ok(props.get('THREADS_TOKEN_EXPIRES') > kstOf(Date.now() + 59 * 864e5));
  assert.equal(props.get('THREADS_TOKEN_ERROR'), undefined);
  const status = JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action: 'status' }) } }).text).data.threads;
  assert.deepEqual([status.token, status.user, status.host, status.hosts.net, status.hosts.com], [true, 'hikary.vibe', 'https://graph.threads.net', 'ok', 'ok']);
  assert.ok(!JSON.stringify(status).includes('th-token'));
  props.delete('THREADS_TOKEN'); assert.deepEqual(JSON.parse(JSON.stringify(env.context.statusThreads_())), { token: false });
});
test('v2.29.0 등록 도구의 예전 entry.json 저장은 스레드 글·사진·게시 ID를 지우지 않고, 이상한 주소·ID는 받지 않는다', () => {
  const { env, entry, input, set } = threadsEnv();
  set({ threadsPostId: '9000/9001' });
  env.context.saveEntry_({ ...sample(), id: input.id, notes: '메모', revision: entry().revision });
  assert.deepEqual([entry().threads, entry().threadsReply, entry().threadsImages, entry().threadsPostId, entry().notes], [input.threads, input.threadsReply, input.threadsImages, '9000/9001', '메모']);
  assert.throws(() => env.context.saveEntry_({ ...sample(), threadsImages: 'javascript:alert(1)' }), /스레드 이미지/);
  assert.throws(() => env.context.saveEntry_({ ...sample(), threadsPostId: '9000/abc' }), /스레드 게시 ID/);
});

// ── v2.32.0 말랑이 스토리 (LongformUpload.js): Drive 「완료」 → YouTube with 말랑이 스토리's own key, in the same run as HikaryVibe's 쇼츠.
// Two fake channels told apart by the token, a clock that can be moved, and a lock that must never be held during a network call.
const MAL_KEY = { client_id: 'cid-secret', client_secret: 'csec-secret', refresh_token: 'refresh-secret' };
const MAL_AT = '2099-01-10 08:00';
function malangEnv() {
  const base = publishEnv(), { env } = base, mal = shortsChannel(), hikary = env.context.UrlFetchApp.fetch;
  Object.assign(mal, { token: 'mal-token', size: 100e6, channel: { id: 'UCF0h5zdcpsJAx7m4wITKscA', snippet: { title: '말랑이 스토리' } } });
  const state = { grant: [200, { access_token: 'mal-token' }], covers: [], drive: () => null, onPut: () => {}, offset: 0, held: false };
  const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
  const clock = vm.runInContext('Date', env.context), real = Date.now; clock.now = () => real() + state.offset;
  env.context.LockService = { getScriptLock: () => ({ tryLock: () => { assert.equal(state.held, false, '잠금 안에서 또 잠그지 않는다'); return state.held = true; }, releaseLock() { state.held = false; } }) };
  env.context.UrlFetchApp.fetch = (url, options = {}) => {
    const auth = options.headers?.Authorization;
    if (url === 'https://oauth2.googleapis.com/token') { assert.deepEqual({ ...options.payload }, { ...MAL_KEY, grant_type: 'refresh_token' }); return reply(...state.grant); }
    if (url.startsWith('https://www.googleapis.com/drive/v3/files/')) { assert.equal(auth, 'Bearer owner-token'); assert.equal(state.held, false); return state.drive() || mal.file(url, options); }
    if (url === 'https://api.cloudinary.com/v1_1/mycloud/image/upload') { state.covers.push(options.payload.public_id); return reply(200, { secure_url: `https://res.cloudinary.com/mycloud/image/upload/v1/${options.payload.public_id}.png` }); }
    if (auth === 'Bearer mal-token') { assert.equal(state.held, false, '올리는 동안 다른 저장을 막지 않는다'); if (options.method === 'put' && options.payload) state.onPut(); return mal.fetch(url, options); }
    return hikary(url, options);
  };
  const card = { title: '바다가 사라진다면?', description: '설명 본문', tags: ['말랑이 스토리', '바다'], shorts: { title: '배는 어디로 갈까? #바다', description: '쇼츠 설명', tags: ['바다'] } };
  const final = name => ({ name, folders: [{ name: '소통' }, { name: '완료', files: [{ name: `${name}-본편.mp4`, size: 100e6 }, { name: `${name}-쇼츠.mp4`, size: 100e6 }, { name: `${name}-썸네일.png`, size: 1.4e6 }, { name: `${name}-쇼츠-썸네일.png`, size: 9e5 }, { name: 'upload.json', text: JSON.stringify(card) }, { name: 'desktop.ini', text: 'x' }] }] });
  const drive = fakeDrive({ name: '내 드라이브', folders: [{ name: '[개인자료]', folders: [{ name: 'SNS Content Manager', folders: [{ name: '말랑이스토리', folders: [final('EP12-앞편'), final('EP13-바다'), final('EP999-시험')] }] }] }] });
  env.context.DriveApp = drive; env.props.set('YOUTUBE_MALANG', JSON.stringify(MAL_KEY));
  const call = (action, payload, token) => JSON.parse(env.context.doPost({ postData: { contents: JSON.stringify({ action, payload, ...(token !== undefined && { token }) }) } }).text);
  const publish = change => call('longformPublish', { ep: 13, at: MAL_AT, parts: ['main', 'shorts'], code: CODE, ...change });
  const parts = (ep = 13) => call('longformUpload', { ep }).data.parts, states = ep => Object.values(parts(ep)).map(part => part.state);
  const folder = drive.root.folders[0].folders[0].folders[0].folders[1].folders[1];
  const row = () => { const found = env.context.readLongformSheet_().find(item => item.ep === 13); return found && [found.stage, found.publishAt, found.videoLink, found.shortsLink, found.thumbUrl]; };
  const processed = () => mal.videos.forEach(video => { video.processingDetails.processingStatus = 'succeeded'; });
  return { ...base, env, mal, state, call, publish, parts, states, folder, row, processed, card, run: () => env.context.syncPublishing() };
}
test('v2.32.0 롱폼: 게시는 맡기기만 하고, 10분 일이 본편 → 쇼츠를 비공개 + 예약 시각으로 올려 롱폼 탭 · 썸네일까지 채우며, 공개되면 기록을 비운다', () => {
  const { env, mal, state, publish, parts, states, row, processed, card, run, call, yt } = malangEnv();
  for (const [ep, publishAt] of [[12, '2027-01-05 08:00'], [11, '2027-01-02 08:00']]) env.context.saveLongform_({ ep, publishAt });
  const ready = call('longformUpload', { ep: 13 }).data; assert.equal(ready.last, '2027-01-05 08:00', '「게시」 창의 처음 날짜는 다른 편의 가장 늦은 공개일 다음'); assert.equal(call('longformUpload', { ep: 14 }).ok, false);
  assert.deepEqual([ready.connected, ready.checks.map(item => item.why).join(''), ready.parts.main.note, ready.parts.main.title, ready.parts.shorts.state], [true, '', '100MB · 태그 2개', card.title, '']);
  assert.equal(publish().ok, true); assert.deepEqual(states(), ['대기', '대기']); assert.equal(mal.sessions.size, 0, '누를 때는 올리지 않는다'); assert.equal(row(), undefined);
  run();
  assert.deepEqual([...mal.sessions.values()].map(item => [item.body.snippet.title, item.body.snippet.categoryId, item.body.status]), [card.title, card.shorts.title].map(title => [title, '27', { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: false, publishAt: '2099-01-09T23:00:00.000Z' }]));
  assert.deepEqual(mal.puts.slice(0, 3), ['bytes 0-41943039/100000000', 'bytes 41943040-83886079/100000000', 'bytes 83886080-99999999/100000000'], '40MB씩');
  assert.deepEqual(states(), ['예약됨', '예약됨']);
  const cover = 'https://res.cloudinary.com/mycloud/image/upload/v1/hikary/longform/EP13.png', link = ['https://www.youtube.com/watch?v=vid00000001', 'https://www.youtube.com/shorts/vid00000002'];
  assert.deepEqual(row(), ['예약', MAL_AT, ...link, cover]); assert.deepEqual(mal.thumbs, [], '처리가 끝나야 썸네일을 넣는다');
  processed(); run(); assert.deepEqual(mal.thumbs, ['vid00000001', 'vid00000002']); assert.deepEqual(state.covers, ['hikary/longform/EP13', 'hikary/longform/EP13-shorts']);
  const calls = mal.puts.length; mal.fault = () => assert.fail('다 끝난 예약은 공개 시각까지 묻지 않는다'); run(); assert.equal(mal.puts.length, calls); mal.fault = () => null;
  state.offset = Date.parse('2099-01-10T08:05:00+09:00') - Date.now(); // the day has come
  mal.videos.forEach(video => { Object.assign(video.status, { privacyStatus: 'public', publishAt: undefined }); video.snippet.publishedAt = '2099-01-09T23:00:03Z'; });
  run(); assert.deepEqual(Object.keys(JSON.parse(env.props.get('LONGFORM_JOBS'))), ['spent'], '끝난 편은 기록을 비운다'); assert.deepEqual(row().slice(2), [...link, cover]);
  env.context.saveLongform_({ ep: 13, stage: '공개' }); assert.deepEqual(states(), ['공개', '공개']); assert.match(publish({ at: '2099-02-01 08:00' }).error, /이미 「공개」/);
  assert.equal(yt.sessions.size, 0, 'HikaryVibe에는 아무것도 올리지 않는다');
});
test('v2.32.0 롱폼: 같은 실행에서 HikaryVibe 쇼츠와 말랑이 스토리는 저마다 제 열쇠로만 올라간다', () => {
  const { mal, publish, call, dueAt, entry, yt, run, states, env } = malangEnv();
  const input = entry(); assert.equal(call('publish', { id: input.id, revision: input.revision, dueAt, code: CODE, platforms: ['youtube'] }).ok, true); assert.equal(publish().ok, true);
  run(); assert.deepEqual([yt.sessions.size, mal.sessions.size], [1, 2]); assert.equal(entry().youtubePostId, 'vid00000001'); assert.deepEqual(states(), ['예약됨', '예약됨']);
  assert.equal(vm.runInContext('YOUTUBE_AS', env.context), '', '말랑이 열쇠는 쓰고 나면 내려놓는다');
});
test('v2.32.0 롱폼: 어디서 끊겨도 같은 영상을 두 번 올리지 않는다', () => {
  for (const lost of ['post videos', 'put videos']) for (let nth = 1; nth <= (lost.startsWith('put') ? 3 : 1); nth++) { // the answer is lost once: at the opening, after each part
    const { mal, publish, run, states } = malangEnv(); publish({ parts: ['main'] }); let seen = 0;
    mal.fault = step => step === lost && ++seen === nth ? 'lost' : null;
    run(); assert.deepEqual(states(), [lost.startsWith('put') ? '올리는 중' : '대기', '']);
    run(); assert.deepEqual([states()[0], mal.videos.size], ['예약됨', 1], `${lost} ${nth}`);
  }
  const { mal, publish, run, parts, states, card, state } = malangEnv();
  mal.videos.set('handmade001', { snippet: { title: card.title }, status: { privacyStatus: 'private' } }); // a draft put up by hand
  publish(); run(); assert.match(parts().main.error, /제목이 똑같은 영상이 이미/); assert.deepEqual(states(), ['오류', '예약됨']); assert.equal(mal.sessions.size, 1);
  assert.match(publish().error, /쇼츠은\(는\) 이미 「예약됨」/, '올라간 것은 다시 맡기지 못한다');
  mal.videos.delete('handmade001'); assert.equal(publish({ parts: ['main'] }).ok, true); run(); assert.deepEqual(states(), ['예약됨', '예약됨']);
  // a run already going (or cut less than 7 minutes ago) keeps the next one out
  const two = malangEnv(); two.publish(); const jobs = JSON.parse(two.env.props.get('LONGFORM_JOBS')); two.env.props.set('LONGFORM_JOBS', JSON.stringify({ ...jobs, busy: Date.now() + 60e3 }));
  two.run(); assert.equal(two.mal.sessions.size, 0); two.state.offset = 61e3; two.run(); assert.equal(two.mal.videos.size, 2);
});
test('v2.32.0 롱폼: 4분이 넘으면 다음 실행이 이어서 올리고, 공개 5분 전까지 못 올리면 공개되지 않게 멈추며, 파일을 바꾸면 새로 올린다', () => {
  const slow = malangEnv(); slow.publish({ parts: ['main'] }); slow.state.onPut = () => { slow.state.offset += 130e3; };
  slow.run(); assert.deepEqual([slow.states()[0], slow.parts().main.percent, slow.parts().main.error], ['올리는 중', 83, '']);
  slow.run(); assert.deepEqual([slow.states()[0], slow.mal.sessions.size, slow.mal.puts.at(-1)], ['예약됨', 1, 'bytes 83886080-99999999/100000000']);

  const late = malangEnv(), soon = new Date(Date.now() + 70 * 60e3 + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  assert.equal(late.publish({ at: soon, parts: ['main'] }).ok, true); late.state.offset = 66 * 60e3; late.run();
  assert.deepEqual([late.states()[0], late.mal.sessions.size], ['오류', 0]); assert.match(late.parts().main.error, /공개 시각까지 다 올리지 못해서/);
  const trouble = late.call('longforms', {}).data.episodes.find(item => item.ep === 13).upload; assert.deepEqual([trouble.text, /^본편: 공개 시각/.test(trouble.error)], ['게시 오류', true]);

  const swap = malangEnv(); swap.publish({ parts: ['main'] }); let puts = 0; swap.mal.fault = step => step === 'put videos' && ++puts === 2 ? 'lost' : null; swap.run();
  swap.folder.files[0].updated = '2026-12-30T20:00:00+09:00'; swap.run();
  assert.deepEqual([swap.mal.sessions.size, swap.mal.videos.size, swap.states()[0]], [2, 1, '예약됨'], '끝나지 않은 자리는 영상이 아니다');
});
test('v2.32.0 롱폼 게시가 거절하는 것: 비밀번호 · EP12까지 · 1시간 안 남음 · 빠진 파일 · 다른 채널 · 끊긴 열쇠 — 열쇠와 올리는 주소는 어디에도 안 나온다', () => {
  const { env, mal, state, publish, call, folder, run, states, parts, card } = malangEnv();
  assert.match(publish({ code: 'no' }).error, /비밀번호/); assert.match(publish({ ep: 12 }).error, /이미 유튜브에/); assert.match(publish({ at: '2026-01-02 08:00' }).error, /1시간 뒤/);
  for (const at of ['2099-02-30 08:00', '2099-01-10', '']) assert.match(publish({ at }).error, /날짜와 시간/); assert.match(publish({ parts: ['x'] }).error, /골라/);
  const json = folder.files[4], text = json.text; let stamp = 0; const write = value => { json.text = JSON.stringify(value); json.updated = `2026-12-30T10:00:${10 + stamp++}+09:00`; };
  for (const [change, why] of [[{ title: 'ㄱ'.repeat(101) }, /100자/], [{ tags: [] }, /비어/], [{ description: '<b>' }, /< >/], [{ tags: ['가'.repeat(499), '나'] }, /500자/], [{ title: card.shorts.title }, /똑같아요/], [{ shorts: undefined }, /쇼츠 제목/]]) { write({ ...card, ...change }); assert.match(publish().error, why); }
  json.text = '{'; json.updated = '2026-12-30T11:00:00+09:00'; assert.match(publish().error, /읽지 못했어요/); json.text = text; json.updated = '2026-12-30T12:00:00+09:00';
  const shorts = folder.files.splice(1, 1); assert.match(publish().error, /쇼츠 영상: 아직 없어요/); assert.deepEqual(call('longformUpload', { ep: 13 }).data.checks.map(item => !!item.why), [false, false, true, false, false]); folder.files.push(...shorts, { ...shorts[0] });
  assert.match(publish().error, /2개예요/); folder.files.pop();
  const own = mal.channel; mal.channel = { id: 'UCother', snippet: { title: '다른 채널' } }; assert.match(publish().error, /말랑이 스토리가 아니에요 \(다른 채널\)/); mal.channel = own;
  env.props.set('YOUTUBE_MALANG', '"잘못 붙여 넣음"'); assert.match(publish().error, /열쇠가 없어요/); assert.equal(call('longformUpload', { ep: 13 }).data.connected, false); env.props.set('YOUTUBE_MALANG', JSON.stringify(MAL_KEY));
  assert.deepEqual([mal.sessions.size, env.props.get('LONGFORM_JOBS')], [0, undefined], '거절한 것은 아무것도 남기지 않는다');
  publish(); mal.channel = { id: 'UCR_1QiafbgzUTqjSMNhKhjQ', snippet: { title: 'HikaryVibe' } }; run(); assert.deepEqual([states().join(), mal.sessions.size], ['오류,오류', 0], '올리기 직전에도 채널을 다시 본다'); mal.channel = own;
  publish(); state.grant = [503, {}]; run(); assert.deepEqual(states(), ['대기', '대기']); assert.match(parts().main.error, /503.*10분 뒤에/);
  assert.match(call('longforms', {}).data.episodes.find(item => item.ep === 13).upload.text, /늦어지고/);
  state.grant = [400, { error: 'invalid_grant' }]; run(); assert.deepEqual(states(), ['오류', '오류']); assert.match(parts().shorts.error, /^말랑이 스토리 허용이 끊겼어요\. 루미에게 「말랑이 열쇠 다시」라고 말해 주세요\.$/);
  state.grant = [200, { access_token: 'mal-token' }]; publish(); mal.fault = step => step === 'put videos' ? 'lost' : null; run();
  const said = JSON.stringify([call('longformUpload', { ep: 13 }), call('longforms', {}), call('longform', { ep: 13 }), call('status')]); assert.doesNotMatch(said, /secret|mal-token|upload_id/); assert.match(env.props.get('LONGFORM_JOBS'), /upload_id/);
});
test('v2.32.0 롱폼 올린 뒤: 스튜디오에서 옮긴 시각은 따라가고, 지우면 오류 뒤 다시 게시할 수 있으며, 썸네일을 못 넣어도 예약은 산다', () => {
  const { mal, state, publish, run, states, parts, row, processed, env, call } = malangEnv(); publish(); run();
  mal.videos.get('vid00000001').status.publishAt = '2099-01-11T23:00:00Z'; processed(); mal.fault = (step, refuse) => step === 'post thumbnails/set' ? refuse(403, 'forbidden', 'no thumbnails') : null; run();
  assert.deepEqual([row()[1], parts().main.at, states().join()], ['2099-01-12 08:00', '2099-01-12 08:00', '예약됨,예약됨']); assert.match(parts().main.error, /썸네일을 못 넣었어요 \(예약은 그대로예요\)/);
  assert.equal(call('longforms', {}).data.episodes.find(item => item.ep === 13).upload.text, '확인할 것이 있어요');
  mal.fault = () => null; mal.videos.delete('vid00000002'); state.offset = Date.parse('2099-01-10T08:05:00+09:00') - Date.now(); run();
  assert.deepEqual(states(), ['예약됨', '오류']); assert.match(parts().shorts.error, /찾지 못했어요/); assert.equal(publish({ parts: ['shorts'], at: '2099-01-12 08:00' }).ok, true, '우리 링크가 롱폼 탭에 남아 있어도 다시 올릴 수 있다');
  env.context.saveLongform_({ ep: 13, shortsLink: 'https://youtu.be/byhandvideo' }); run(); // the job goes on: it was asked for
  assert.equal(states()[1], '예약됨');
});
test('v2.32.0 롱폼 시험 편 EP999는 공개 시각 없이 비공개로만 올라가고 롱폼 탭에 안 적히며, 점검은 도구만 할 수 있고 아무것도 올리지 않는다', () => {
  const { env, mal, publish, run, states, processed, call } = malangEnv();
  assert.deepEqual(call('longformCheck', { ep: 12 }).data, { channel: '말랑이 스토리', size: 100e6, read: 41943040 }); assert.equal(mal.sessions.size, 0);
  assert.match(env.context.checkLongformUpload_.toString(), /who !== 'tool'/); assert.throws(() => env.context.checkLongformUpload_({ ep: 12 }, 'session'), /등록 도구/);
  assert.equal(publish({ ep: 999 }).ok, true); run(); processed(); run();
  assert.deepEqual([...mal.videos.values()].map(video => [video.status.privacyStatus, video.status.publishAt]), [['private', undefined], ['private', undefined]]);
  assert.deepEqual([states(999).join(), mal.thumbs.length, env.context.readLongformSheet_().length], ['예약됨,예약됨', 2, 0]);
});
test('v2.32.0 롱폼: 계속 실패해도 하루 30분까지만 쓰고(쇼츠와 같은 트리거), 다음 날 그 자리에서 이어 올리며, 쉬는 동안에도 공개 5분 전에는 멈춘다', () => {
  for (const cut of [false, true]) { // each try costs 2 minutes and is refused — or the whole run is cut at 6 minutes and never says so
    const { env, mal, state, publish, run, states, parts } = malangEnv(), at = text => { state.offset = Date.parse(text) - Date.now(); }; publish({ parts: ['main'] });
    let bad = true, puts = 0, sent = false; state.onPut = () => { puts++; sent = true; if (bad) state.offset += 120e3; };
    mal.fault = (step, refuse) => { const now = bad && sent && step === 'put videos'; sent = false; return now ? refuse(503, 'backendError', 'busy') : null; };
    at('2098-12-01T00:05:00+09:00');
    for (let i = 0; i < 100; i++) { run(); state.offset += 480e3; if (cut) { const jobs = JSON.parse(env.props.get('LONGFORM_JOBS')); env.props.set('LONGFORM_JOBS', JSON.stringify({ ...jobs, busy: 1 })); } }
    assert.equal(puts, cut ? 4 : 15); assert.match(parts().main.error, /30분.*내일 이어서/); assert.equal(states()[0], '올리는 중');
    bad = false; at('2098-12-02T00:05:00+09:00'); run(); assert.deepEqual([states()[0], mal.sessions.size, mal.videos.size], ['예약됨', 1, 1]);
  }
  const { env, state, publish, run, states } = malangEnv(); publish({ parts: ['main'] }); state.offset = Date.parse('2099-01-10T07:56:00+09:00') - Date.now();
  env.props.set('LONGFORM_JOBS', JSON.stringify({ ...JSON.parse(env.props.get('LONGFORM_JOBS')), spent: { day: '2099-01-10', ms: 31 * 60e3 } })); run(); assert.equal(states()[0], '오류');
});
