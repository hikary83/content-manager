import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {save,video,draft,shrinkVideo,defaults,requestAdd,template,request,threadsText,threadsFiles,threadsCheck,threadsUpload} from '../tools/register.mjs';
// Point the default endpoint at a test address so no test can reach the real server.
const code = fs.readFileSync(new URL('../docs/js/config.js',import.meta.url),'utf8').replace(/apiUrl: '[^']*'/,"apiUrl: 'https://script.google.com/macros/s/test-default/exec'");
function client(fetch,signal=AbortSignal) { const logs=[]; const window={}; const context=vm.createContext({window,fetch,crypto:{randomUUID},performance,AbortSignal:signal,setTimeout,console:{info:(...values)=>logs.push(values)}});vm.runInContext(code,context);return {api:window.HikaryApi,logs}; }
const timeoutError=()=>Object.assign(new Error('timeout'),{name:'TimeoutError'});
test('v3.15.1 읽기 9개는 멈추면 20초씩 최대 3번 · 쓰기 · 게시 · 쿠팡은 60초 한 번 · 서버가 답한 실패는 다시 안 보냄',async()=>{
  const waits=[],signal={timeout:ms=>{waits.push(ms);return AbortSignal.timeout(ms);}};let calls=0;
  let env=client(async()=>++calls===1?Promise.reject(timeoutError()):{ok:true,json:async()=>({ok:true,data:{entries:[]}})},signal);
  assert.deepEqual(await env.api.request('list'),{entries:[]},'첫 번째가 멈춰도 두 번째에 온다');assert.equal(calls,2);assert.deepEqual(waits,[20000,20000]);
  calls=0;env=client(async()=>{calls++;return {ok:false,status:500};});
  await assert.rejects(()=>env.api.request('status'),/서버 응답 오류 \(500\)/);assert.equal(calls,3,'500은 세 번까지');
  for(const action of ['save','delete','publish','longformPublish','request','settingsUpdate','products','link','report']){
    calls=0;waits.length=0;env=client(async()=>{calls++;throw timeoutError();},signal);
    await assert.rejects(()=>env.api.request(action));assert.equal(calls,1,action+'는 한 번만');assert.deepEqual(waits,[60000]);
  }
  calls=0;env=client(async()=>{calls++;return {ok:true,json:async()=>({ok:false,error:'로그인이 필요해요.'})};});
  await assert.rejects(()=>env.api.request('list'),/로그인이 필요해요/);assert.equal(calls,1,'서버가 답한 실패');
  assert.match(code,/const READS = \['status', 'list', 'requests', 'studies', 'longforms', 'longform', 'longformDoc', 'sotong', 'longformUpload'\];/);
});
test('v3.15.1 등록 도구: 멈춤 · 500 · 읽을 수 없는 답은 45초씩 최대 3번 · 스터디 분석은 한 번만 · 서버가 답한 실패는 다시 안 보냄',async()=>{
  const quiet=console.error;console.error=()=>{};
  try{
    let calls=0;const fetcher=async()=>++calls===1?Promise.reject(timeoutError()):{status:200,json:async()=>({ok:true,data:'ok'})};
    assert.equal(await request('list',{},{fetcher,pause:0}),'ok');assert.equal(calls,2);
    calls=0;await assert.rejects(()=>request('save',{id:'x'},{fetcher:async()=>{calls++;return {status:500,json:async()=>{throw new Error('html');}};},pause:0}),/서버 오류 \(500\) \(3번 보냈어요\)/);assert.equal(calls,3);
    calls=0;await assert.rejects(()=>request('studyUpdate',{ids:['S1'],result:'분석'},{fetcher:async()=>{calls++;throw timeoutError();},pause:0}),/45초 안에 답하지 않았어요\. 스터디 분석은 다시 보내면 슬랙 댓글이 두 번/);assert.equal(calls,1);
    calls=0;assert.equal(await request('studyUpdate',{ids:['S1'],status:'보류'},{fetcher,pause:0}),'ok','상태만 바꾸는 건 다시 보내도 된다');assert.equal(calls,2);
    calls=0;await assert.rejects(()=>request('list',{},{fetcher:async()=>{calls++;return {status:200,json:async()=>({ok:false,error:'거절'})};},pause:0}),/거절/);assert.equal(calls,1);
  }finally{console.error=quiet;}
});
test('API 요청은 기본 주소로 키·접속 코드 없이 요청 ID만 본문에 보낸다',async()=>{
  let request,target;const env=client(async(url,options)=>{target=url;request=options;return {ok:true,json:async()=>({ok:true,data:{version:'1.0.0'}})};});
  await env.api.request('status');const body=JSON.parse(request.body);
  assert.equal(target,'https://script.google.com/macros/s/test-default/exec');assert.equal(body.token,undefined);assert.ok(body.requestId);
  assert.equal(request.credentials,'omit');assert.equal(request.headers['Content-Type'],'text/plain;charset=utf-8');assert.equal(env.api.isBusy(),false);
});
test('저장·삭제 시간초과는 자동 재요청하지 않고 반영 여부 확인을 안내한다',async()=>{
  let calls=0;const env=client(async()=>{calls++;const error=new Error('timeout');error.name='TimeoutError';throw error;});
  await assert.rejects(()=>env.api.request('save'),/반영됐는지 확인/);await assert.rejects(()=>env.api.request('delete'),/반영됐는지 확인/);
  await assert.rejects(()=>env.api.request('publish'),/반영됐는지 확인/);await assert.rejects(()=>env.api.request('longformPublish'),/반영됐는지 확인/); // v2.8.0: a lost publish reply must not invite a second post
  assert.equal(calls,4);assert.equal(env.api.isBusy(),false);
});
test('v2.9.0 로그인하면 세션을 저장해 다음 요청에 붙이고, 세션이 끝났다는 답이면 지우고 알린다',async()=>{
  const store=()=>{const map=new Map();return {map,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)};};
  const local=store(),session=store(),bodies=[],events=[];let reply={ok:true,data:{token:'t'.repeat(64),days:90}};
  const window={dispatchEvent:event=>events.push(event.type)};
  const context=vm.createContext({window,fetch:async(_,options)=>{bodies.push(JSON.parse(options.body));return {ok:true,json:async()=>reply};},crypto:{randomUUID},performance,AbortSignal,console:{info(){}},localStorage:local,sessionStorage:session,Event:class{constructor(type){this.type=type;}}});
  vm.runInContext(code,context);const api=window.HikaryApi;
  await api.login('hikary','pw',true);assert.equal(bodies[0].token,undefined);assert.equal(bodies[0].payload.password,'pw');assert.equal(local.map.get('hikary-session'),'t'.repeat(64));assert.equal(api.hasSession(),true);
  reply={ok:true,data:{entries:[]}};await api.request('list');assert.equal(bodies[1].token,'t'.repeat(64));
  reply={ok:false,error:'로그인이 필요해요.',auth:true};await assert.rejects(()=>api.request('list'),error=>error.auth===true);
  assert.equal(api.hasSession(),false);assert.deepEqual(events,['hikary-login']);
  reply={ok:true,data:{token:'s'.repeat(64),days:90}};await api.login('hikary','pw',false);assert.equal(session.map.get('hikary-session'),'s'.repeat(64));assert.equal(local.map.size,0,'로그인 유지를 끄면 브라우저를 닫을 때까지만');
  reply={ok:true,data:{loggedOut:true}};await api.logout();assert.equal(bodies.at(-1).action,'logout');assert.equal(api.hasSession(),false);
});
test('HTML 권한 오류를 성공으로 처리하지 않는다',async()=>{
  const env=client(async()=>({ok:true,json:async()=>{throw new Error('not json');}}));
  await assert.rejects(()=>env.api.request('status'),/접근 설정/);
});
test('v3.0.0 화면: 대시보드·콘텐츠·소재 찾기, ✎ 세부정보(기록 합침), 게시, 로그인을 갖는다',()=>{
  const html=fs.readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  for(const id of ['side','menuButton','tabsBar','scrim','dashboardView','contentView','findView','requestCount','latest','todo','upcoming','statContents','statPosted','statWeek','entries','search','filters','refresh','detailDialog','detailTitle','detailMeta','d-productName','d-category','d-sourceUrl','d-affiliateUrl','d-inpockNo','d-inpockTitle','d-inpockImage','d-inpockSave','d-script','d-youtubeTitle','d-youtubeCount','d-youtubeBody','d-instagram','d-kittyKeyword','d-kittyDm','d-tiktok','d-notes','detailDelete','detailCancel','places','sidePublish','sideAffiliate','sidePage','detailVideo','quotaLeft','quotaBar','finderSource','finderLoad','finderSearch','finderKeyword','finderResults','linkForm','linkUrl','linkResult','linkOut','linkHint','linkName','linkPage','linkClaude','linkAsk','publishDialog','publishForm','publishVideo','publishDate','publishTime','publishPlaces','publishCode','publishSubmit','loginView','loginForm','loginId','loginPassword','loginKeep','loginMessage','accountButton','accountMenu','logoutHere','logoutAll','modeList','modeCal','listBox','calendarBox','calPrev','calNext','calRange','calToday','calWeek','calMonth','calSlots','weekGrid','monthWrap','monthGrid','dayPanel','pickDialog','pickTitle','pickList','pickClose','coupangTotals','coupangBars','coupangAxis','coupangNote','coupangRange','ordersRange','clicksRange','clicksHead','monthTotals','monthNote','productClicks','recentOrders','askDraft','askDraftVideo','askDraftAt','d-coverPlay','settingsView','setTabTemplates','setTabGeneral','setTemplates','setGeneral','tplSettings','tplCount','setPublishTime','setIgType','setSaveBar','setDirty','setUndo','setSave','pickHint','cloudUsage','cloudUsageAt']) assert.ok(html.includes(`id="${id}"`),id);
  assert.doesNotMatch(html,/id="(uploadDialog|views|ledgerView|finderView|requestBox)"/,'v2 화면은 남기지 않는다');
  for(const site of ['link.inpock.co.kr/inpockhome','kittychat.ai','publish.buffer.com','console.cloudinary.com','partners.coupang.com','www.coupang.com','docs.google.com/spreadsheets']) assert.ok(html.includes(site),site);
  assert.equal((html.match(/class="s" href="https:[^"]+" target="_blank" rel="noopener noreferrer"/g)||[]).length,7,'바로가기 7개는 모두 새 창');
  assert.doesNotMatch(html,/id="(createTab|formatCarousel|analyzeButton|generateButton|carouselMount|referenceDialog)"/);
  assert.doesNotMatch(html,/(production|reference|carousel|image-analysis)\.js/);
  assert.doesNotMatch(html,/accessToken|APP_ACCESS_TOKEN/);assert.doesNotMatch(html,/AIza[A-Za-z0-9_-]{20,}/);
});
test('등록 도구는 보내기 전에 ID를 파일에 남기고 저장 후 revision을 기록한다',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-register-'));const file=path.join(dir,'entry.json');
  try{
    fs.writeFileSync(file,JSON.stringify({productName:'상품',category:'생활',sourceUrl:'https://www.coupang.com/vp/products/1',script:'대본'}));
    let sent,idOnDisk;
    await save(file,async(action,payload)=>{sent={action,payload};idOnDisk=JSON.parse(fs.readFileSync(file,'utf8')).id;return {id:payload.id,revision:'rev-1'};});
    const entry=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(sent.action,'save');assert.equal(sent.payload.format,undefined);assert.ok(entry.id);assert.equal(idOnDisk,entry.id);assert.equal(entry.revision,'rev-1');
    await save(file,async(_,payload)=>{assert.equal(payload.id,entry.id);assert.equal(payload.revision,'rev-1');return {id:payload.id,revision:'rev-2'};});
    assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).revision,'rev-2');
  }finally{fs.rmSync(dir,{recursive:true});}
});
const ffmpeg=spawnSync('ffmpeg',['-version']).status===0;
test('v2.3.0 등록 도구는 옆의 inpock.png를 45,000자 안의 JPEG 데이터로 보내고 파일 경로는 그대로 둔다',{skip:!ffmpeg&&'ffmpeg가 필요해요'},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-inpock-'));const file=path.join(dir,'entry.json');
  try{
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=1080x1080','-frames:v','1',path.join(dir,'inpock.png')]);
    fs.writeFileSync(file,JSON.stringify({productName:'상품',category:'생활',sourceUrl:'https://www.coupang.com/vp/products/1',script:'대본',inpockImage:'inpock.png'}));
    let sent;await save(file,async(_,payload)=>{sent=payload;return {id:payload.id,revision:'rev-1'};});
    assert.match(sent.inpockImage,/^data:image\/jpeg;base64,/);assert.ok(sent.inpockImage.length<=45000);
    assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).inpockImage,'inpock.png','파일에는 경로를 남긴다');
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('v3.7.0 스터디 결과 파일은 ## 분석·개선 방향·결정을 나눠 보내고, 상태만 줄 수도 있다',async()=>{
  const {studySections,studyWrite}=await import('../tools/register.mjs');
  assert.deepEqual(studySections('## 분석\n숙소 릴스 — 질문 훅\n· 컷 1초\n\n## 개선 방향\n컷을 2초로\r\n## 결정\n262에서 시험\n'),{result:'숙소 릴스 — 질문 훅\n· 컷 1초',direction:'컷을 2초로',decision:'262에서 시험'});
  assert.deepEqual(studySections('## 결정\n보류해요'),{decision:'보류해요'});
  assert.throws(()=>studySections('제목 없이 쓴 글'),/## 분석/);
  const sent=[];const send=async(action,payload)=>{sent.push([action,payload]);return {studies:[]};};
  await studyWrite('S12','반영',undefined,send);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'study-'));const file=path.join(dir,'결정.md');fs.writeFileSync(file,'## 결정\n투어 컷 2초로 가요');
  await studyWrite('S12',file,'반영',send);
  assert.deepEqual(sent,[['studyUpdate',{ids:['S12'],status:'반영'}],['studyUpdate',{ids:['S12'],decision:'투어 컷 2초로 가요',status:'반영'}]]);
  await assert.rejects(()=>studyWrite('S12',file,'의견있음',send),/상태는/);
  // v3.8.0 말머리: a ## 말머리 section (one word), or the word alone for one or several rows; 없음 empties it; anything else is refused.
  assert.deepEqual(studySections('## 말머리\n도구\n\n## 분석\n템플릿 쪽으로 다시 봤어요'),{topic:'도구',result:'템플릿 쪽으로 다시 봤어요'});
  assert.throws(()=>studySections('## 말머리\n개발\n## 분석\n글'),/말머리는/);
  sent.length=0;
  await studyWrite('S1, S2','도구',undefined,send); await studyWrite('S3','없음',undefined,send);
  assert.deepEqual(sent,[['studyUpdate',{ids:['S1','S2'],topic:'도구'}],['studyUpdate',{ids:['S3'],topic:''}]]);
  await assert.rejects(()=>studyWrite('S1','개발',undefined,send),/말머리는/);
  fs.rmSync(dir,{recursive:true});
});
test('v3.7.0 카톡 「나와의 채팅」 내보내기에서 링크·시각·같이 쓴 말을 뽑는다 (PC·휴대폰 모양)',async()=>{
  const {kakaoLinks}=await import('../tools/register.mjs');
  const pc='HIKARY 님과 카카오톡 대화\n저장한 날짜 : 2026-11-14 09:00:00\n\n--------------- 2026년 11월 3일 월요일 ---------------\n[나] [오후 11:02] https://www.instagram.com/reel/AAA/?igsh=x 한옥 컷 구성\n[나] [오후 11:05] 이건 메모만\n[나] [오전 9:10] 둘 https://youtu.be/b1 https://youtu.be/b1\n두 번째 줄 메모\n';
  assert.deepEqual(kakaoLinks(pc),[{url:'https://www.instagram.com/reel/AAA/?igsh=x',memo:'한옥 컷 구성',savedAt:'2026-11-03 23:02'},{url:'https://youtu.be/b1',memo:'둘\n두 번째 줄 메모',savedAt:'2026-11-03 09:10'}]);
  const phone='2026년 11월 4일 화요일\n2026년 11월 4일 오후 12:30, 나 : 자막 좋음 https://www.tiktok.com/@a/video/1).\n2026. 11. 5. 오전 7:05, 나 : https://brunch.co.kr/@b/2\n';
  assert.deepEqual(kakaoLinks(phone),[{url:'https://www.tiktok.com/@a/video/1',memo:'자막 좋음',savedAt:'2026-11-04 12:30'},{url:'https://brunch.co.kr/@b/2',memo:'',savedAt:'2026-11-05 07:05'}]);
});

test('v3.9.0 draft는 요청을 확인하고 휴대폰 크기 영상·커버를 hikary/drafts/<요청 id>에 올려 요청 줄에 남긴다',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-draft-test-'));
  fs.writeFileSync(path.join(dir,'motion-bgm.mp4'),'video');fs.writeFileSync(path.join(dir,'cover.png'),'png');
  const puts=[],sent=[];
  const send=async(action,payload)=>{sent.push([action,payload]);if(action==='requests')return {requests:[{id:'req-1',status:'진행'},{id:'req-2',status:'완료'}]};return {request:{id:payload.id,draftUrl:payload.draftUrl,draftAt:'2026-11-17 15:00'}};};
  const put=async(file,kind,publicId)=>{puts.push([path.basename(file),kind,publicId]);return {secure_url:`https://res.cloudinary.com/c/${kind}/upload/v1/${publicId}.${kind==='video'?'mp4':'png'}`,bytes:1,duration:17,width:540,height:960};};
  const shrink=(source,target)=>{assert.equal(path.basename(source),'motion-bgm.mp4');fs.writeFileSync(target,'small');return target;};
  const done=await draft('req-1',dir,{send,put,shrink});
  assert.deepEqual(puts,[['hikary-draft-req-1.mp4','video','hikary/drafts/req-1'],['cover.png','image','hikary/drafts/req-1-cover']]);
  assert.deepEqual(sent.at(-1),['requestUpdate',{id:'req-1',draft:true,draftUrl:'https://res.cloudinary.com/c/video/upload/v1/hikary/drafts/req-1.mp4',draftCover:'https://res.cloudinary.com/c/image/upload/v1/hikary/drafts/req-1-cover.png'}]);
  assert.equal(done.cover,true);assert.equal(fs.existsSync(path.join(os.tmpdir(),'hikary-draft-req-1.mp4')),false,'줄인 영상은 지운다');
  await assert.rejects(()=>draft('req-2',dir,{send,put,shrink}),/등록을 마친/);
  await assert.rejects(()=>draft('nope',dir,{send,put,shrink}),/찾지 못했어요/);
  await assert.rejects(()=>draft('../x',dir,{send,put,shrink}),/요청 id/);
  fs.rmSync(path.join(dir,'motion-bgm.mp4'));await assert.rejects(()=>draft('req-1',dir,{send,put,shrink}),/motion-bgm/);
  assert.equal(puts.length,2,'막힌 경우에는 아무것도 올리지 않는다');
  fs.rmSync(dir,{recursive:true,force:true});
});
test('v3.9.0 초안 영상은 가로 540으로 줄이고 소리를 남긴다',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-shrink-test-'));const source=path.join(dir,'in.mp4'),target=path.join(dir,'out.mp4');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc=size=1080x1920:rate=30:duration=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
  shrinkVideo(source,target);
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height','-of','json',target],{encoding:'utf8'})).streams;
  assert.deepEqual(streams.find(s=>s.codec_type==='video'),{codec_type:'video',width:540,height:960});assert.ok(streams.some(s=>s.codec_type==='audio'));
  fs.rmSync(dir,{recursive:true,force:true});
});

test('v3.18.0 video는 cover.png를 맨 앞 0.3초에 붙인 motion-cover.mp4를 올린다 — 원래 화면은 그대로, 두 번 돌려도 한 번만, 커버가 없으면 멈춘다',{skip:!ffmpeg&&'ffmpeg가 필요해요'},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-video-test-'));const at=name=>path.join(dir,name),entry=at('entry.json');
  const run=(tool,...args)=>execFileSync(tool,['-v','error',...args],{encoding:'utf8'});
  // As record.mjs makes it: JPEG frames → libx264 crf 18, sound aac.
  run('ffmpeg','-f','lavfi','-i','testsrc=size=1080x1920:rate=30:duration=1','-f','lavfi','-i','sine=frequency=440:duration=1','-pix_fmt','yuvj420p','-c:v','libx264','-preset','medium','-crf','18','-c:a','aac',at('motion-bgm.mp4'));
  run('ffmpeg','-f','lavfi','-i','color=red:size=1080x1920','-frames:v','1',at('cover.png'));
  fs.writeFileSync(entry,JSON.stringify({id:'row-1'}));
  const puts=[],saved=[];
  const send=async(action,payload)=>{if(action==='list')return {entries:[{id:'row-1',productName:'상품'}]};saved.push([action,payload]);return {revision:'r'+saved.length};};
  const put=async(file,kind,publicId)=>{puts.push([path.basename(file),kind,publicId]);return {secure_url:'https://res.cloudinary.com/c/video/upload/v1/hikary/row-1.mp4',bytes:1,duration:1.3,width:1080,height:1920};};
  const original=fs.readFileSync(at('motion-bgm.mp4'));
  const frames=name=>run('ffmpeg','-i',at(name),'-map','0:v','-f','framemd5','-').split('\n').filter(line=>/^0,/.test(line)).map(line=>line.split(',').at(-1).trim());
  const length=name=>Number(run('ffprobe','-show_entries','format=duration','-of','csv=p=0',at(name)));
  for(let time=1;time<=2;time++){
    const up=await video(entry,undefined,{send,put});
    assert.equal(up.name,'motion-cover.mp4');assert.deepEqual(puts.at(-1),['motion-cover.mp4','video','hikary/row-1']);
    assert.ok(Math.abs(length('motion-cover.mp4')-length('motion-bgm.mp4')-0.3)<0.05,'길이는 원본 + 0.3초');
    const before=frames('motion-bgm.mp4'),after=frames('motion-cover.mp4');
    assert.equal(after.length,before.length+9);assert.deepEqual(after.slice(9),before,'10번째 장면부터는 원본 그대로');
  }
  const [r,g,b]=execFileSync('ffmpeg',['-v','error','-i',at('motion-cover.mp4'),'-vf','scale=1:1','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-']);
  assert.ok(r>220&&g<30&&b<30,`첫 장면은 커버 (${r},${g},${b})`);
  assert.ok(original.equals(fs.readFileSync(at('motion-bgm.mp4'))),'motion-bgm.mp4는 고치지 않는다');
  assert.equal(saved.at(-1)[1].videoUrl,'https://res.cloudinary.com/c/video/upload/v1/hikary/row-1.mp4');assert.equal(JSON.parse(fs.readFileSync(entry,'utf8')).revision,'r2');
  await video(entry,'motion-bgm.mp4',{send,put});assert.equal(puts.at(-1)[0],'motion-bgm.mp4','이름을 적으면 그 파일 그대로');
  fs.rmSync(at('cover.png'));await assert.rejects(()=>video(entry,undefined,{send,put}),/cover\.png가 없어 영상을 올리지 않았어요/);
  assert.equal(puts.length,3,'커버가 없으면 올리지 않는다');assert.equal(saved.length,3);
  fs.rmSync(dir,{recursive:true,force:true});
});

test('v3.10.0 템플릿 순서는 설정을 templates.js 위에 덮는다 — 번호는 줄 그대로, 새 템플릿은 맨 끝에 보이기, 숨긴 건 기본값이 못 된다',()=>{
  const context={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../docs/js/templates.js',import.meta.url),'utf8'),context);
  const order=context.window.HIKARY_TEMPLATE_ORDER;const ids=list=>list.map(t=>`${t.no}${t.id}${t.shown?'':'(숨김)'}${t.isDefault?'*':''}`).join(' ');
  assert.equal(ids(order()),'1soda 2paper 3quiz 4photo 5tour 6vivid* 7vivid-line 8teardown 9vivid-mask 10vivid-mix','설정이 없으면 파일 순서와 파일 기본값');
  assert.equal(ids(order({order:['vivid','photo','tour'],hidden:['soda','paper','ghost'],default:'photo'})),'6vivid 4photo* 5tour 1soda(숨김) 2paper(숨김) 3quiz 7vivid-line 8teardown 9vivid-mask 10vivid-mix','모르는 id는 건너뛰고 설정에 없는 템플릿은 맨 끝');
  assert.equal(ids(order({order:['vivid','photo'],hidden:['vivid'],default:'vivid'})).split(' ').filter(s=>s.endsWith('*')).join(),'4photo*','숨긴 기본값 대신 보이는 첫 번째');
  assert.equal(ids(order({order:['soda','vivid'],hidden:[],default:'nope'})).split(' ').filter(s=>s.endsWith('*')).join(),'6vivid*','모르는 기본값이면 파일 기본값');
  for(const tpl of order()) assert.equal(typeof tpl.example,'string',`${tpl.id} example 자리`);
});
test('v3.10.0 등록 도구는 설정의 기본값을 읽고, 채팅 상품 요청에 그때의 템플릿·인스타 형식을 적는다',async()=>{
  const sent=[];let values={};const send=async(action,payload)=>{sent.push([action,payload]);return action==='status'?{settings:{values,revision:'r'}}:{request:{id:'new',...payload}};};
  assert.deepEqual(await defaults(send),{template:'vivid',templateName:'템플릿 6 생생',instagramType:'릴스',publishTime:'07:55'},'저장 전에는 templates.js 기본값 · 릴스 · 07:55');
  values={templates:{order:['photo','vivid'],hidden:['vivid'],default:'photo'},instagramType:'캐러셀',publishTime:'08:10'};
  assert.deepEqual(await defaults(send),{template:'photo',templateName:'템플릿 4 사진',instagramType:'캐러셀',publishTime:'08:10'});
  await requestAdd('https://trip.coupang.com/tp/products/1','강릉 펜션',send);
  assert.deepEqual(sent.at(-1),['request',{sourceUrl:'https://trip.coupang.com/tp/products/1',productName:'강릉 펜션',from:'채팅',template:'photo',instagramType:'캐러셀'}]);
  const puts=[];const put=async(...args)=>{puts.push(args);return {};};
  await template('vivid','frame.png',put);await template('vivid','clip.MP4',put);
  assert.deepEqual(puts,[['frame.png','image','hikary/templates/vivid'],['clip.MP4','video','hikary/templates/vivid-example']]);
  await assert.rejects(()=>template('../x','a.mp4',put),/템플릿 id/);
});

test('v3.11.0 바꾼 템플릿 이름·설명은 순서 위에 덮이고(번호·id 그대로, 원래 값은 fileName·fileNote), 등록 도구 기본값에도 보인다',async()=>{
  const context={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../docs/js/templates.js',import.meta.url),'utf8'),context);
  const list=context.window.HIKARY_TEMPLATE_ORDER({order:['vivid','photo'],hidden:[],default:'vivid',names:{vivid:'생생 온천',photo:'  '},notes:{vivid:'따뜻한 물 먼저'}});
  const vivid=list.find(t=>t.id==='vivid'),photo=list.find(t=>t.id==='photo');
  assert.deepEqual([vivid.no,vivid.id,vivid.name,vivid.note,vivid.fileName],[6,'vivid','생생 온천','따뜻한 물 먼저','생생']);
  assert.deepEqual([photo.name,photo.note===photo.fileNote],['사진',true],'빈 이름은 원래 이름');
  const send=async action=>action==='status'?{settings:{values:{templates:{order:['vivid'],hidden:[],default:'vivid',names:{vivid:'생생 온천'}}}}}:{};
  assert.equal((await defaults(send)).templateName,'템플릿 6 생생 온천');
});

// ── v3.12.0 (server 2.25.0) 롱폼 — 콘텐츠 숏폼 | 롱폼, the episode page, the md reader, the register commands.
test('v3.12.0 화면: 콘텐츠에 숏폼 | 롱폼 탭, 롱폼 목록, 편 페이지(소통 · 소재 · 정보) — 휴대폰 아래 탭은 4개 그대로', () => {
  const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  for (const id of ['contentTabs', 'shortBox', 'shortTools', 'longBox', 'longFilters', 'longforms', 'longFoot', 'longCount', 'longDot', 'longAt', 'longRefresh', 'longError',
    'longformView', 'epRefresh', 'epDrive', 'epMeta', 'epTitle', 'epLine', 'epTabs', 'epTalk', 'epFiles', 'epInfo']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /data-ctab="short"[^>]*>숏폼<\/button><button[^>]*data-ctab="long"[^>]*>롱폼/, '탭 이름은 HIKARY님 말 그대로');
  assert.match(html, /<script src="js\/md\.js\?v=3\.20\.1"><\/script><script src="js\/app\.js\?v=3\.20\.1">/);
  assert.equal((html.match(/<nav id="tabsBar"[\s\S]*?<\/nav>/)[0].match(/data-view=/g) || []).length, 4);
  assert.ok(html.includes('class="ep-back" href="#longform"'), '편 페이지의 ‹ 롱폼은 롱폼 탭으로');
  // HIKARY님: "동그라미 뱃지가 찌그러져있어" — the status dot is a fixed square box with round corners that never stretches.
  const css = fs.readFileSync(new URL('../docs/css/app.css', import.meta.url), 'utf8'); const dot = /\.sdot\{([^}]*)\}/.exec(css)[1];
  for (const rule of ['flex:0 0 auto', 'width:8px', 'height:8px', 'aspect-ratio:1', 'border-radius:50%']) assert.ok(dot.includes(rule), rule);
});
test('v3.12.0 md 읽기: 표 · 목록(안쪽 목록) · 굵게 · 코드 · 링크를 나누고, http(s)가 아닌 링크와 HTML은 글자로 남긴다', () => {
  const context = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL('../docs/js/md.js', import.meta.url), 'utf8'), context);
  const { parse, inline } = context.window.HIKARY_MD;
  const blocks = parse('# 05_루미_요청 (2026-12-01)\n\n첫 줄\n둘째 줄\n\n1. **제보 경위** — 확인\n   - 지금: 예시\n   - 기사: 예시\n2. 두 번째\n\n| 컷 | 장수 |\n| --- | --- |\n| 02 | 9 |\n\n> 인용\n\n```\n<b>그대로</b>\n```\n\n---\n\n4. 이어지는 번호');
  assert.deepEqual([...blocks.map(b => b.t)], ['h', 'p', 'ol', 'table', 'quote', 'code', 'hr', 'ol']);
  assert.deepEqual(JSON.parse(JSON.stringify(blocks[1].c)), [{ t: 'text', v: '첫 줄' }, { t: 'br' }, { t: 'text', v: '둘째 줄' }], '줄바꿈은 줄바꿈으로');
  assert.equal(blocks[2].items.length, 2); assert.equal(blocks[2].items[0].c[0].t, 'b'); assert.equal(blocks[2].items[0].sub[0].t, 'ul'); assert.equal(blocks[2].items[0].sub[0].items.length, 2);
  assert.equal(blocks[3].rows[0][1][0].v, '9'); assert.equal(blocks[5].v, '<b>그대로</b>'); assert.equal(blocks[7].start, 4, '빈 줄로 끊긴 번호는 이어서');
  const link = inline('[근거](https://example.com/a) · [나쁜](javascript:alert(1)) · ![그림](https://x.test/a.png) · https://example.com/b. 끝 · <img src=x>');
  assert.deepEqual(JSON.parse(JSON.stringify(link.filter(t => t.t === 'a').map(t => t.href))), ['https://example.com/a', 'https://x.test/a.png', 'https://example.com/b'], '그림도 링크로만 · 맨 끝 마침표는 빼요');
  assert.ok(link.some(t => t.t === 'text' && t.v.includes('[나쁜](javascript:alert(1')) && !link.some(t => t.t === 'a' && /javascript/i.test(t.href)), 'javascript: 링크는 글자');
  assert.ok(link.some(t => t.t === 'text' && t.v.includes('<img src=x>')), 'HTML은 글자');
  assert.deepEqual(JSON.parse(JSON.stringify(inline('**[굵은 링크](https://e.test/x)** 와 `코드`'))), [{ t: 'b', c: [{ t: 'a', href: 'https://e.test/x', c: [{ t: 'text', v: '굵은 링크' }] }] }, { t: 'text', v: ' 와 ' }, { t: 'code', v: '코드' }]);
});
test('v3.12.0 2단계 정보 고치기: 손댄 칸만 보내고, 그사이 다른 곳에서 바뀌면 손대지 않은 칸은 새 값을 받는다 · 단계 · 유튜브 모양은 서버와 같다', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../backend/Longform.js', import.meta.url), 'utf8');
  assert.equal(/const LONG_STAGES = (\[[^\]]*\])/.exec(app)[1], /var LONGFORM_STAGES = (\[[^\]]*\])/.exec(server)[1], '단계 칩 = 서버 단계');
  assert.equal(/const YOUTUBE_LINK = (\/.*\/i);/.exec(app)[1], /var YOUTUBE_LINK = (\/.*\/i);/.exec(server)[1], '링크 검사 = 서버 검사');
  const code = [/const editOf = .*\n/, /const editCells = .*\n/, /function epChanges\(edit, sheet\) \{[\s\S]*?\n  \}\n/, /function rebase\(.*\n/].map(re => re.exec(app)[0]).join('');
  const context = {}; vm.runInNewContext(`${code}this.f = { editOf, epChanges, rebase };`, context); const { editOf, epChanges, rebase } = context.f;
  const row = { publishAt: '2026-12-05 08:00', videoLink: '', shortsLink: '', memo: '세로 쇼츠도' };
  const edit = { draft: editOf(row), base: editOf(row) };
  assert.deepEqual({ ...epChanges(edit, row) }, {}, '손대지 않으면 보낼 것이 없어요');
  edit.draft.videoLink = ' https://youtu.be/abcdefghijk '; edit.draft.date = '2026-12-06';
  assert.deepEqual({ ...epChanges(edit, row) }, { publishAt: '2026-12-06 08:00', videoLink: 'https://youtu.be/abcdefghijk' });
  const later = { ...row, publishAt: '2026-12-05 09:00', memo: '루미가 도구로 고침' }; // 그사이 루미가 메모와 시각을 바꿈
  rebase(edit, later);
  assert.deepEqual([edit.draft.date, edit.draft.time, edit.draft.memo], ['2026-12-06', '09:00', '루미가 도구로 고침'], '내가 고친 날짜는 그대로, 손대지 않은 시각 · 메모는 새 값');
  assert.deepEqual({ ...epChanges(edit, later) }, { publishAt: '2026-12-06 09:00', videoLink: 'https://youtu.be/abcdefghijk' }, '루미가 바꾼 메모를 옛 값으로 덮지 않아요');
  edit.draft.date = ''; assert.equal(epChanges(edit, later).publishAt, '', '날짜를 지우면 시각이 남아도 공개일을 지워요');
  const css = fs.readFileSync(new URL('../docs/css/app.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.ep-edit input,.ep-edit textarea{font-size:16px}'), '휴대폰에서 칸을 눌러도 화면이 커지지 않게 (iOS는 16px 밑이면 확대)');
  assert.match(css, /\.ef-acts\{position:sticky;bottom:62px/, '휴대폰에서 저장 · 취소가 아래 탭 위에 붙어 있어요');
});
test('v3.12.1 롱폼 목록: 드라이브를 맨 먼저 읽기 시작하고, 읽는 동안은 「읽는 중」 · 실패면 이유 — 「아직 편이 없어요」는 읽은 뒤에만 · 편집 컷은 점선 칸', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8');
  const start = /async function start\(\) \{[\s\S]*?\n  \}/.exec(app)[0];
  assert.ok(start.indexOf('loadLongforms()') > 0 && start.indexOf('loadLongforms()') < start.indexOf('await load()'), '다른 목록을 다 받은 뒤가 아니라 같이 (기획팀: 10초 넘게 빈 목록)');
  const empty = /if \(!shown\.length\) \$\('longforms'\)\.append\(([\s\S]*?)\);\n/.exec(app)[1];
  assert.ok(empty.indexOf('longLoadError') < empty.indexOf('waitingBox') && empty.indexOf('waitingBox') < empty.indexOf('아직 편이 없어요'), '실패 → 읽는 중 → 정말 없음 순서');
  assert.match(app, /longLoaded = true; longLoadError = ''/);
  const css = fs.readFileSync(new URL('../docs/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.cut\.edit\{[^}]*dashed/); assert.match(app, /cut\.edit \? '편집'/);
  // HIKARY님: "가운데 정렬 수정해주고" — 소통 under its centred head on a wide screen; the phone card stays as it was
  assert.match(css, /@media\(min-width:641px\)\{[^@]*\.tr\.lf>\.lf-talk \.talk\{justify-content:center/);
  assert.match(css, /\.talk \.tk b\{[^}]*white-space:nowrap/, '점과 「조이 차례」는 한 덩어리');
});
test('v3.13.0 유튜브 공개 숫자: 목록 위 구독 ○○ / 1,000 · 공개일 칸에 본편 조회(크게) · 쇼츠(작게) · 정보 탭 링크 아래 조회 · 좋아요 · 댓글 — 공개 전은 「공개 전」', () => {
  const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="longChannel"'));
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /const YPP_SUBSCRIBERS = 1000;/); assert.match(app, /UCF0h5zdcpsJAx7m4wITKscA/);
  const ytLine = /function ytLine\(video\) \{[\s\S]*?\n  \}/.exec(app)[0];
  assert.ok(ytLine.includes("'공개 전'") && ytLine.includes("['views', '조회'], ['likes', '좋아요'], ['comments', '댓글']"), '쇼츠 「올린 곳」과 같은 말 · 순서');
  assert.match(app, /if \('videoLink' in changes \|\| 'shortsLink' in changes\) void loadLongforms\(\)/, '정보 탭에서 링크를 고치면 그 숫자를 바로 읽어요');
  const css = fs.readFileSync(new URL('../docs/css/app.css', import.meta.url), 'utf8');
  for (const rule of ['.long-ch{', '.yt-when{', '.yt-m{']) assert.ok(css.includes(rule), rule);
});
test('v3.13.1 소통 차례: 예약 · 공개한 편과 00(소통 안내)만 있는 편은 차례가 없다 — 목록 · 할 일 · 보기 칩 · 탭 점 · 아래 줄이 같은 규칙', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8');
  const code = [/const DONE_STAGES = .*\n/, /const turnOf = .*\n/].map(re => re.exec(app)[0]).join('');
  const context = {}; vm.runInNewContext(`${code}this.turnOf = turnOf;`, context); const { turnOf } = context;
  const rumi = { no: 5, from: '루미' }, anne = { no: 0, from: '루미' };
  assert.equal(turnOf(rumi, '조이', '그림'), '조이', '만드는 중이면 서버 차례 그대로');
  assert.equal(turnOf({ no: 6, from: '조이' }, '루미', '대본 컨펌'), '루미');
  for (const stage of ['예약', '공개']) assert.equal(turnOf(rumi, '조이', stage), '', `${stage}한 편은 차례 없음`);
  assert.equal(turnOf(anne, '조이', '공개'), '', 'EP02 꼴: 공개 + 00만'); assert.equal(turnOf(anne, '조이', '기획'), '', '00 안내만 있으면 요청이 아니에요');
  assert.equal(turnOf(null, '', ''), ''); assert.equal(turnOf(rumi, undefined, ''), '');
  // Every place that shows a turn goes through turnOf — no one reads the server's waiting by itself.
  assert.doesNotMatch(app, /\.waiting\s*[=!]==|if \(\S*\.waiting\)/, '서버 waiting을 바로 비교하지 않아요');
  assert.match(app, /'루미 차례': item => longTurn\(item\) === '루미', '조이 차례': item => longTurn\(item\) === '조이'/);
  assert.match(app, /freshLongs\(\)\.filter\(one => longTurn\(one\) === '루미'\)\) add\(/, '대시보드 할 일');
});
const browserStore = () => { const map = new Map(); return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) }; };
test('v3.20.0 지난 롱폼 목록은 세션과 같은 자리에만 남고, 로그아웃(이 기기 · 모든 기기) · 세션 끝 · 새 로그인에 지워진다', async () => {
  const LIST = 'hikary-longforms', list = { episodes: [{ ep: 13 }] };
  for (const keep of [true, false]) for (const end of ['here', 'all', 'offline', 'ended', 'login']) {
    const local = browserStore(), session = browserStore(), name = `${keep ? '로그인 유지' : '창 닫을 때까지'} · ${end}`; let reply = { ok: true, data: { token: 't'.repeat(64) } };
    const window = { dispatchEvent() {} }; const context = vm.createContext({ window, fetch: async () => { if (reply instanceof Error) throw reply; return { ok: true, json: async () => reply }; }, crypto: { randomUUID }, performance, AbortSignal, setTimeout, console: { info() {} }, localStorage: local, sessionStorage: session, Event: class {} });
    vm.runInContext(code, context); const api = window.HikaryApi;
    api.keepLongforms(list); assert.equal(local.map.size + session.map.size, 0, '로그인 전에는 남기지 않아요');
    await api.login('a', 'b', keep); api.keepLongforms(list); assert.deepEqual(JSON.parse(JSON.stringify(api.keptLongforms())), list, name); assert.equal((keep ? session : local).map.size, 0, name);
    if (end === 'ended') { reply = { ok: false, error: '로그인이 필요해요.', auth: true }; await assert.rejects(api.request('longforms')); }
    else if (end === 'login') await api.login('a', 'b', !keep);
    else { reply = end === 'offline' ? new TypeError('fetch failed') : { ok: true, data: {} }; await api.logout(end === 'all').catch(() => {}); }
    assert.equal(local.map.has(LIST) || session.map.has(LIST), false, name); assert.equal(api.keptLongforms(), null, name);
    api.keepLongforms(list); if (end !== 'login') assert.equal(local.map.size + session.map.size, 0, name + ' — 늦게 온 답도 남지 않아요');
  }
});
test('v3.20.0 옛 세션으로 보낸 읽기가 늦게 거절돼도 새 로그인은 그대로다', async () => {
  const local = browserStore(), events = []; let old; local.setItem('hikary-session', 'old');
  const window = { dispatchEvent: event => events.push(event.type) }; const context = vm.createContext({ window, fetch: async (_, options) => { const { action } = JSON.parse(options.body); const reply = action === 'login' ? { ok: true, data: { token: 'new' } } : { ok: false, error: '로그인이 필요해요.', auth: true }; if (action === 'longforms') await new Promise(done => { old = done; }); return { ok: true, json: async () => reply }; }, crypto: { randomUUID }, performance, AbortSignal, setTimeout, console: { info() {} }, localStorage: local, sessionStorage: browserStore(), Event: class { constructor(type) { this.type = type; } } });
  vm.runInContext(code, context); const api = window.HikaryApi;
  const late = assert.rejects(api.request('longforms'), error => error.auth === true); await assert.rejects(api.request('status')); assert.deepEqual(events, ['hikary-login']);
  await api.login('a', 'b', true); old(); await late; assert.equal(local.map.get('hikary-session'), 'new'); assert.deepEqual(events, ['hikary-login']);
});
test('v3.20.1 일하는 동안 숏폼 · 롱폼 탭과 롱폼 칩은 눌리고 나머지는 잠기며, 끝나면 그때 잠근 것만 풀린다', async () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'); const body = app.slice(app.indexOf('  async function task('), app.indexOf("  window.addEventListener('beforeunload'"));
  const control = (box, disabled = false) => ({ disabled, closest: list => list.split(',').includes(box) ? {} : null });
  const all = { tab: control('#contentTabs'), chip: control('#longFilters'), save: control('#detailForm'), input: control('#search'), off: control('#publishPlaces', true) };
  const look = () => Object.keys(all).filter(name => all[name].disabled);
  const task = new Function('document', 'notice', 'alert', `let busy = false, pressed = null, pressedAt = 0; ${body}; return task;`)({ querySelectorAll: () => Object.values(all), querySelector: () => null, contains: () => false }, () => {}, () => {});
  for (const fails of [false, true]) { let during; await task(async () => { during = look(); if (fails) throw new Error('실패'); }); assert.deepEqual(during, ['save', 'input', 'off']); assert.deepEqual(look(), ['off']); }
});
// The page's own loadLongforms with the screen taken away: what is on screen (longforms), when, and what is kept.
function longPage({ kept = null, answers }) {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'); const body = app.slice(app.indexOf('  async function loadLongforms('), app.indexOf('  const LONG_FILTERS'));
  const asked = [], saved = [], drawn = [];
  const api = { keptLongforms: () => kept, keepLongforms: data => saved.push(data), request: async (action, payload) => { asked.push(payload); const answer = await answers.shift(); if (answer instanceof Error) throw answer; return answer; } };
  const page = new Function('HikaryApi', 'drawn', `let longforms = [], longDriveError = '', longCheckedAt = '', longCall = 0, longLoaded = false, longLoading = false, longLoadError = '', longKept = false, longLater = Infinity, longYoutube, loadedAt = 1, view = '', ep = null;
    ${/const freshLongs = .*\n/.exec(app)[0]} const look = () => ({ eps: longforms.map(one => one.ep), fresh: freshLongs().map(one => one.ep), kept: longKept, error: longLoadError });
    const renderLong = () => drawn.push(look()), renderDashboard = () => {}, renderCalendar = () => {}, renderEp = () => {};
    ${body}; return { loadLongforms, look };`)(api, drawn);
  return { ...page, asked, saved, drawn };
}
test('v3.20.0 롱폼 목록은 지난번 것을 바로 보여 주고 새 답으로 바꾼다 — 「할 일」 · 캘린더는 새 답만 쓰고, 실패하면 지난 목록을 두고 알린다', async () => {
  const old = { episodes: [{ ep: 12 }] }, now = { episodes: [{ ep: 13 }, { ep: 12 }] };
  let page = longPage({ kept: old, answers: [now] }); const loading = page.loadLongforms();
  assert.deepEqual(page.drawn, [{ eps: [12], fresh: [], kept: true, error: '' }], '답이 오기 전에 이미 보여요'); await loading;
  assert.deepEqual(page.look(), { eps: [13, 12], fresh: [13, 12], kept: false, error: '' }); assert.deepEqual(page.saved, [now]);
  page = longPage({ kept: old, answers: [new Error('응답 시간이 초과됐어요.'), now] }); await assert.rejects(page.loadLongforms());
  assert.deepEqual(page.drawn.at(-1), { eps: [12], fresh: [], kept: true, error: '응답 시간이 초과됐어요.' }); assert.equal(page.saved.length, 0);
  await page.loadLongforms(); assert.deepEqual(page.look(), { eps: [13, 12], fresh: [13, 12], kept: false, error: '' }, '다시 읽으면 알림이 사라져요');
  page = longPage({ answers: [{ ...now, driveError: '드라이브를 읽지 못했어요.' }] }); await page.loadLongforms(); assert.equal(page.saved.length, 0, '드라이브를 못 읽은 목록으로 좋은 목록을 덮지 않아요');
});
test('v3.20.0 서버가 아직 못 읽은 공개 편이 있으면 줄어드는 동안만 이어서 묻는다', async () => {
  const left = later => ({ episodes: [], later }); const settle = () => new Promise(done => setTimeout(done, 5));
  let page = longPage({ answers: [left(5), left(3), left(0)] }); await page.loadLongforms(true); await settle(); assert.deepEqual(page.asked.map(one => !!one.refresh), [true, false, false], '이어 묻는 것은 ↻가 아니에요');
  page = longPage({ answers: [left(5), left(5), left(4)] }); await page.loadLongforms(); await settle(); assert.equal(page.asked.length, 2, '안 줄면 멈춰요');
  page = longPage({ answers: [{ episodes: [] }] }); await page.loadLongforms(); await settle(); assert.equal(page.asked.length, 1, '예전 서버(2.32.0)는 later가 없어요');
});
test('v3.12.0 등록 도구 longform:칸=값을 한국어 칸 이름으로 받고(대본컨펌 → 대본 컨펌), 썸네일은 hikary/longform/EP03에 올려 저장한다', async () => {
  const { longformChanges, longformThumb } = await import('../tools/register.mjs');
  assert.deepEqual(longformChanges('3', ['제목=난중일기', '단계=대본컨펌', '공개일=2026-12-05 08:00', '메모=a=b']), { ep: 3, title: '난중일기', stage: '대본 컨펌', publishAt: '2026-12-05 08:00', memo: 'a=b' });
  assert.throws(() => longformChanges('EP3', ['제목=x']), /EP 번호/); assert.throws(() => longformChanges('3', ['색=빨강']), /칸은/); assert.throws(() => longformChanges('3', []), /바꿀 칸/);
  const sent = []; const put = async (file, kind, id) => ({ secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.png`, width: 1280, height: 720, kind, file });
  const done = await longformThumb('3', 'thumb.png', async (action, payload) => { sent.push([action, payload]); return { episode: { ep: 3, thumbUrl: payload.thumbUrl } }; }, put);
  assert.deepEqual(sent, [['longformSave', { ep: 3, thumbUrl: 'https://res.cloudinary.com/demo/image/upload/v1/hikary/longform/EP03.png' }]]); assert.equal(done.uploaded.kind, 'image');
});
test('v3.16.0 등록 도구 longform-reserve: 단계=예약 · 공개일 · 최종본 폴더의 본편 썸네일(쇼츠 것 말고)을 한 번에, 썸네일이 없으면 단계 · 공개일만', async () => {
  const { longformReserve } = await import('../tools/register.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hikary-final-'));
  try {
    for (const [dir, files] of [['EP03-난중일기', ['EP03-난중일기-썸네일.png', 'EP03-난중일기-쇼츠-썸네일.png', 'EP03-난중일기.mp4']], ['EP13-다른편', ['EP13-다른편-썸네일.png']], ['EP04-오전7시', ['EP04-오전7시-쇼츠-썸네일.png']]]) {
      fs.mkdirSync(path.join(root, dir)); for (const name of files) fs.writeFileSync(path.join(root, dir, name), 'x');
    }
    const sent = [], put = async (file, kind, id) => { sent.push(['put', path.basename(file), kind, id]); return { secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.png` }; };
    const send = async (action, payload) => { sent.push([action, payload]); return { episode: payload }; };
    const three = await longformReserve('3', '2026-12-05 08:00', { send, put, root });
    assert.equal(path.basename(three.file), 'EP03-난중일기-썸네일.png');
    assert.deepEqual(sent, [['put', 'EP03-난중일기-썸네일.png', 'image', 'hikary/longform/EP03'], ['longformSave', { ep: 3, stage: '예약', publishAt: '2026-12-05 08:00', thumbUrl: 'https://res.cloudinary.com/demo/image/upload/v1/hikary/longform/EP03.png' }]]);
    sent.length = 0; const four = await longformReserve('4', '2026-12-08 08:00', { send, put, root });
    assert.equal(four.file, ''); assert.deepEqual(sent, [['longformSave', { ep: 4, stage: '예약', publishAt: '2026-12-08 08:00' }]], '쇼츠 썸네일만 있으면 못 찾음');
    for (const bad of ['2026-12-05', '12-05 08:00', '2026-12-05 8:00', undefined]) await assert.rejects(longformReserve('3', bad, { send, put, root }), /날짜와 시각/, String(bad));
    await assert.rejects(longformReserve('EP3', '2026-12-05 08:00', { send, put, root }), /EP 번호/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('v3.16.0 웹 예약 뱃지에 공개일: 「예약 12.05 08:00」, 공개일이 없거나 다른 단계면 그대로 · 목록과 EP 화면 둘 다', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8');
  const stageText = new Function(`${app.slice(app.indexOf('const stageText ='), app.indexOf('function stageChip('))}; return stageText;`)();
  assert.equal(stageText('예약', '2026-12-05 08:00'), '예약 12.05 08:00'); assert.equal(stageText('예약', '2026-12-05'), '예약 12.05');
  assert.equal(stageText('예약', ''), '예약'); assert.equal(stageText('공개', '2026-12-05 08:00'), '공개'); assert.equal(stageText('녹화'), '녹화');
  assert.match(app, /stageChip\(item\.sheet\?\.stage, item\.sheet\?\.publishAt\)/, '목록'); assert.match(app, /stageChip\(sheet\?\.stage, sheet\?\.publishAt\)/, 'EP 화면');
});
test('v3.14.0 등록 도구 plan: No.와 날짜를 짝지어(12-05 · 2026-12-05 · -) 모두 찾은 뒤에 저장하고, 같은 날 상품을 알려 준다', async () => {
  const { planPairs, plan } = await import('../tools/register.mjs');
  const now = new Date('2026-12-03T10:00:00+09:00');
  assert.deepEqual(planPairs(['283', '12-05', 'No.284', '2026-12-06', '285', '-', '286', '1-5'], now), [{ no: '283', day: '2026-12-05' }, { no: '284', day: '2026-12-06' }, { no: '285', day: '' }, { no: '286', day: '2027-01-05' }]);
  for (const bad of [[], ['283'], ['283', '13-01'], ['283', '2026-02-30'], ['283', '내일'], ['No', '12-05'], ['283', '12-05', '283', '12-06']]) assert.throws(() => planPairs(bad, now), undefined, bad.join(' '));
  const row = (no, extra = {}) => ({ id: 'id' + no, inpockNo: String(no), productName: '상품 ' + no, revision: 'r' + no, planDate: '', youtubeStatus: '미업로드', instagramStatus: '미업로드', tiktokStatus: '미업로드', ...extra });
  const entries = [row(282, { planDate: '2026-12-05' }), row(283), row(284), row(280, { planDate: '2026-12-05', youtubeStatus: '예약됨' })];
  const sent = []; const send = async (action, payload) => { sent.push([action, payload]); return action === 'list' ? { entries } : { id: payload.id, revision: 'new' }; };
  const done = await plan(['283', '12-05', '284', '-'], send, now);
  assert.deepEqual(sent.map(([action, payload]) => [action, payload?.id, payload?.planDate, payload?.revision]), [['list', undefined, undefined, undefined], ['save', 'id283', '2026-12-05', 'r283'], ['save', 'id284', '', 'r284']]);
  assert.deepEqual(done.map(item => [item.no, item.day, item.same]), [['283', '2026-12-05', ['No.282']], ['284', '', []]], '예약이 걸린 No.280은 같은 날로 세지 않는다');
  sent.length = 0;
  await assert.rejects(plan(['283', '12-05', '999', '12-06'], send, now), /No\.999를 운영대장에서 찾지 못했어요/);
  assert.deepEqual(sent.map(([action]) => action), ['list'], '하나라도 못 찾으면 아무것도 저장하지 않는다');
});
test('v3.14.0 웹 예정일: ✎ 칸이 저장되고, 예약·업로드가 시작되면 무시하며, 할 일의 예정 줄은 맨 위에 온다', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.match(html, /<input id="d-planDate" type="date"/); assert.match(html, /<p id="publishPlan"/);
  assert.match(app, /const TEXT_KEYS = \[[^\]]*'planDate'\]/);
  assert.match(app, /const planOf = row => \/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(row\.planDate \|\| ''\) && !outYet\(row\)/);
  const todo = app.slice(app.indexOf('function todoItems()'));
  assert.ok(todo.indexOf('planOf(row) <= soon') > 0 && todo.indexOf('planOf(row) <= soon') < todo.indexOf('if (bufferLimitedAt)'), '예정 줄이 Buffer · Cloudinary 줄보다 먼저');
});
test('v3.15.0 · v3.15.2 목록 정렬: 처음은 날짜 순 ▼ · 날짜 없는 줄은 어느 쪽이든 맨 위(최근 등록 먼저) · 「콘텐츠」(No.) ▼▲ · 「등록순」 · No. 없음은 맨 아래 · 1쪽으로 · 기억 안 함 · 요청 줄은 그대로 맨 위', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.match(html, /<div id="entriesHead" class="tr th"><span class="sort-cell"><button type="button" class="sort" data-sort="no">.*?<\/button><button type="button" class="sort reg" data-sort="reg">등록순<\/button><\/span>/);
  assert.match(html, /<button type="button" class="sort" data-sort="when"><span class="lg">게시·예약<\/span><span class="sm">날짜 순<\/span>/);
  // The comparator, run on its own: the same source as the page.
  const src = app.slice(app.indexOf('const sortOrder ='), app.indexOf('for (const head of $(\'entriesHead\')'));
  const sorter = (key, dir) => new Function('listSort', 'whenOf', 'noOf', `${src}; return byListSort;`)({ key, dir }, row => row.when || '', row => row.no ?? null);
  const run = (key, dir, list) => list.slice().sort(sorter(key, dir)).map(row => row.id);
  const list = [{ id: 'a', no: 281, when: '2026-12-08 07:55' }, { id: 'b', no: 286, when: '2026-12-13 07:55' }, { id: 'c', no: 287, when: '2026-12-14 07:55' }, { id: 'd', no: 290, when: '' }, { id: 'e', no: null, when: '2026-11-01' }, { id: 'f', no: 282, when: '2026-12-08 07:55' }, { id: 'g', no: 300, when: '' }];
  assert.deepEqual(run('when', -1, list), ['d', 'g', 'c', 'b', 'f', 'a', 'e'], '날짜 없음(최근 등록 먼저) → 늦은 날짜부터 · 같은 날은 큰 No.');
  assert.deepEqual(run('when', 1, list), ['d', 'g', 'e', 'a', 'f', 'b', 'c'], '거꾸로 해도 날짜 없음은 맨 위');
  assert.deepEqual(run('no', -1, list), ['g', 'd', 'c', 'b', 'f', 'a', 'e']); assert.deepEqual(run('no', 1, list), ['a', 'f', 'b', 'c', 'd', 'g', 'e'], 'No. 없음은 늘 맨 아래');
  assert.deepEqual(run('reg', -1, list), ['a', 'b', 'c', 'd', 'e', 'f', 'g'], '등록순 = 서버가 준 순서 그대로 (최근 등록이 위)');
  assert.match(app, /let listSort = \{ key: 'when', dir: -1 \};/, '열 때마다 날짜 순 ▼');
  assert.doesNotMatch(app, /hikary-content-sort/, '고른 정렬은 기억하지 않는다');
  assert.match(app, /const whenOf = row => scheduledOf\(row\) \|\| \(planOf\(row\) && `\$\{planOf\(row\)\} \$\{postTime\(\)\}`\) \|\| lastPosted\(row\);/);
  assert.match(app, /const scheduled = scheduledOf\(row\);/, '칸에 보이는 날짜와 같은 규칙');
  assert.match(app, /head\.dataset\.sort !== 'reg' \? -listSort\.dir : -1 \};\s*listPage = 0; renderList\(\);/, '같은 머리글은 뒤집기, 바꾸면 1쪽');
  assert.match(app, /\$\('entries'\)\.replaceChildren\(\.\.\.\(at === 0 \? reqs : \[\]\)\.map\(requestRow\)/, '요청 줄은 1쪽 맨 위');
});test('v3.17.0 threads 명령은 threads.md 글과 slide 사진을 검사한 뒤 차례대로 올리고 운영대장 스레드 칸에 넣는다',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-threads-'));const file=path.join(dir,'entry.json');const LINK='https://link.coupang.com/a/abc';
  const REPLY=`여기서 봐요 👇\n${LINK}\n\n이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`;
  try{
    fs.writeFileSync(path.join(dir,'threads.md'),`# 288\n\n## 본글\n\n\`\`\`\n대천항이 한눈에! 🌊\n\n#대천여행\n\`\`\`\n\n## 첫 답글\n\n\`\`\`text\n${REPLY}\n\`\`\`\n`);
    assert.deepEqual(threadsText(fs.readFileSync(path.join(dir,'threads.md'),'utf8')),{threads:'대천항이 한눈에! 🌊\n\n#대천여행',threadsReply:REPLY});
    for(const name of ['slide-10.png','slide-2.png','slide-1.png','cover.png'])fs.writeFileSync(path.join(dir,name),'x');
    assert.deepEqual(threadsFiles(dir).map(f=>path.basename(f)),['slide-1.png','slide-2.png','slide-10.png'],'slide만, 숫자 순서');
    assert.throws(()=>threadsCheck({threads:'글',threadsReply:REPLY.replace('쿠팡 파트너스','파트너스')},LINK),/고지/);
    assert.throws(()=>threadsCheck({threads:'글',threadsReply:REPLY},'https://link.coupang.com/a/other'),/파트너스 링크/);
    assert.throws(()=>threadsCheck({threads:'가'.repeat(498)+'🌊',threadsReply:REPLY},LINK),/502자/);
    fs.writeFileSync(file,JSON.stringify({id:'e1',affiliateUrl:LINK,revision:'r1'}));
    let row={id:'e1',threadsStatus:'미업로드',revision:'r1'};const put=[];const saves=[];
    const send=async(action,payload)=>{if(action==='list')return {entries:[row]};saves.push(payload);row={...payload,revision:'r2'};return {id:'e1',revision:'r2'};};
    const result=await threadsUpload(file,dir,{send,put:async(f,kind,id)=>{put.push([path.basename(f),kind,id]);return {secure_url:`https://res.cloudinary.com/c/image/upload/${id}.png`};}});
    assert.deepEqual(put,[['slide-1.png','image','hikary/threads/e1/01'],['slide-2.png','image','hikary/threads/e1/02'],['slide-10.png','image','hikary/threads/e1/03']]);
    assert.equal(saves[0].threadsImages.split('\n').length,3);assert.equal(saves[0].threadsReply,REPLY);assert.equal(result.links,1);
    assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).revision,'r2');
    row={...row,threadsStatus:'예약됨'};await assert.rejects(threadsUpload(file,dir,{send,put:async()=>assert.fail('올리면 안 된다')}),/이미 예약됨/);
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('v3.17.1 ✎ 스레드 칸은 카드뉴스가 있을 때만 커버 옆에 서고, 크게 보기는 SNS 탭 그림에서도 열리며, 영상 문구는 스레드를 빼고 센다',()=>{
  const html=fs.readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');const app=fs.readFileSync(new URL('../docs/js/app.js',import.meta.url),'utf8');
  assert.match(html,/<div id="d-threadsShot" class="shot th-shot" hidden><button id="d-threadsOpen" type="button"/);
  assert.match(html,/<dialog id="threadsView" class="lb"[^>]*><div id="threadsTrack" class="lb-track"><\/div>/);
  assert.match(app,/shot\.hidden = !list\.length; shot\.parentNode\.classList\.toggle\('three', list\.length > 0\);/,'그림이 없으면 두 칸 그대로');
  assert.match(app,/const open = button\('', \(\) => openThreadsView\(i\), ''\);/,'SNS 탭 그림은 type=button (✎ 폼을 보내지 않는다)');
  assert.match(app,/\{ ArrowLeft: -1, ArrowRight: 1 \}\[event\.key\]/);
  assert.match(app,/const allUp = publishOf\(row\)\.filter\(\(\[key\]\) => key !== 'threads'\)\.every/);
});
test('v3.17.2 월간 칸의 상품 줄은 ✎ 창(롱폼은 EP 화면)을 열고, 칸은 버튼 하나 그대로 그날을 고른다',()=>{
  const app=fs.readFileSync(new URL('../docs/js/app.js',import.meta.url),'utf8');
  assert.match(app,/const cell = button\('', click => \{ const mini = click\.target\.closest\('\.mini'\); selectedDay = day; renderCalendar\(\); mini\?\.open\(\); \}/);
  assert.match(app,/const mini = element\('span', `mini /,'줄은 span — 버튼 안에 버튼을 넣지 않는다');
  assert.match(app,/mini\.open = event\.long \? \(\) => \{ location\.hash = `#longform\/\$\{event\.long\.ep\}`; \} : \(\) => openDetail\(event\.row\);/);
});

// ── tools/longform-upload.mjs (2026-12-30): 말랑이 스토리 본편 · 쇼츠를 이 PC에서 유튜브로. 유튜브는 모두 가짜 응답이에요.
const MALANG = 'UCF0h5zdcpsJAx7m4wITKscA', EP13_AT = '2027-01-09 08:00', EP13_NOW = Date.parse('2027-01-07T10:00:00+09:00');
const EP13_CARD = { title: '열세 번째 이야기', description: '첫 줄\n둘째 줄', tags: ['말랑이 스토리', '실화'], shorts: { title: '열세 번째 이야기 #말랑이스토리', description: '본편에서 이어져요.', tags: ['실화'] } };
function longformDesk({ card = EP13_CARD, mainBytes = 3000 } = {}) { // a final folder and a ~/.hikary-youtube of its own
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hikary-longform-')), root = path.join(base, 'final'), home = path.join(base, 'home'), folder = path.join(root, 'EP13-시험');
  fs.mkdirSync(folder, { recursive: true }); fs.mkdirSync(home);
  for (const [name, bytes] of [['본편.mp4', mainBytes], ['쇼츠.mp4', 500], ['썸네일.png', 20], ['쇼츠-썸네일.png', 30]]) { const file = path.join(folder, 'EP13-시험-' + name); fs.writeFileSync(file, ''); fs.truncateSync(file, bytes); }
  if (card) fs.writeFileSync(path.join(folder, 'upload.json'), '\uFEFF' + JSON.stringify(card));
  fs.writeFileSync(path.join(home, 'client.json'), JSON.stringify({ installed: { client_id: 'cid', client_secret: 'SECRET-c' } })); fs.writeFileSync(path.join(home, 'token.json'), JSON.stringify({ refresh_token: 'SECRET-r' }));
  return { base, root, home, folder, state: () => JSON.parse(fs.readFileSync(path.join(home, 'EP13.json'), 'utf8')), done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
// YouTube as its docs say: a session holds the bytes it has, answers 308 + Range, and makes its one video with the last byte.
function longformTube({ channel = MALANG, onChannel = [], fault = () => {}, processing = 1 } = {}) {
  const tube = { sessions: {}, videos: {}, puts: [], calls: 0, polls: 0 };
  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  tube.fetcher = async (url, options = {}) => {
    tube.calls++; url = String(url); const range = options.headers?.['Content-Range'] || '';
    if (url.startsWith('https://oauth2.googleapis.com/token')) { tube.asked = Object.fromEntries(options.body); return json(tube.tokenAnswer || { access_token: 'SECRET-a', expires_in: 3600 }); }
    assert.equal(options.headers.Authorization, 'Bearer SECRET-a');
    if (url.includes('/youtube/v3/channels?')) return json({ items: [{ id: channel, snippet: { title: channel === MALANG ? '말랑이 스토리' : 'HikaryVibe' } }] });
    if (url.includes('/playlistItems?')) return json({ items: [...onChannel, ...Object.values(tube.videos)].map(video => ({ snippet: { title: video.snippet.title, resourceId: { videoId: video.id } }, status: { privacyStatus: 'private' } })) });
    if (url.includes('/thumbnails/set?')) { const id = new URL(url).searchParams.get('videoId'); tube.videos[id].thumb = options.body.size; return json({}); }
    if (url.includes('/youtube/v3/videos?part=')) { tube.polls++; return json({ items: Object.values(tube.videos).map(video => ({ ...video, processingDetails: { processingStatus: tube.polls > processing ? 'succeeded' : 'processing' } })) }); }
    if (url.includes('uploadType=resumable')) { const uri = 'https://www.googleapis.com/upload/session/SECRET-u' + (Object.keys(tube.sessions).length + 1); tube.sessions[uri] = { meta: JSON.parse(options.body), size: Number(options.headers['X-Upload-Content-Length']), has: 0 }; return json({}, 200, { location: uri }); }
    const session = tube.sessions[url]; assert.ok(session, '모르는 주소: ' + url); tube.puts.push(range);
    if (session.gone) return json({ error: { message: 'gone' } }, 404);
    const before = fault(tube.puts.length, session, 'before'); if (before) throw before;
    const part = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
    if (part) { assert.equal(Number(part[1]), session.has, '받은 데서부터 이어 보내요'); assert.equal(options.body.size, part[2] - part[1] + 1); assert.equal(Number(part[3]), session.size); session.has = Number(part[2]) + 1; } else assert.equal(range, `bytes */${session.size}`);
    if (session.has === session.size && !session.id) { session.id = 'video' + String(Object.keys(tube.videos).length + 1).padStart(6, '0'); tube.videos[session.id] = { id: session.id, ...session.meta, status: { ...session.meta.status, uploadStatus: 'uploaded' } }; }
    const after = fault(tube.puts.length, session, 'after'); if (after) throw after;
    return session.id ? json(tube.videos[session.id], 201) : json({}, 308, session.has ? { range: `bytes=0-${session.has - 1}` } : {});
  };
  return tube;
}
test('롱폼 올리기 준비: 비공개 · 예약 시각 · 교육 · 한국어 · 아동용 아님 · AI 아니요, 보내기 전에 막는 것들', async () => {
  const { prepare, tagsLength } = await import('../tools/longform-upload.mjs');
  const desk = longformDesk();
  try {
    const go = (ep = '13', at = EP13_AT, now = EP13_NOW) => prepare(ep, at, { root: desk.root, now }), card = path.join(desk.folder, 'upload.json');
    const plan = go(); assert.deepEqual(plan.parts.map(part => [part.key, path.basename(part.video), path.basename(part.thumb)]), [['main', 'EP13-시험-본편.mp4', 'EP13-시험-썸네일.png'], ['shorts', 'EP13-시험-쇼츠.mp4', 'EP13-시험-쇼츠-썸네일.png']]);
    assert.deepEqual(plan.parts[0].body, { snippet: { title: EP13_CARD.title, description: EP13_CARD.description, tags: EP13_CARD.tags, categoryId: '27', defaultLanguage: 'ko', defaultAudioLanguage: 'ko' }, status: { privacyStatus: 'private', publishAt: '2027-01-08T23:00:00.000Z', selfDeclaredMadeForKids: false, containsSyntheticMedia: false } });
    assert.equal(plan.parts[1].body.snippet.title, EP13_CARD.shorts.title);
    for (const ep of ['1', '12', '012']) assert.throws(() => go(ep), /이미 유튜브에 올라가 있어요/, ep);
    for (const ep of ['EP13', '0', '', undefined]) assert.throws(() => go(ep ?? 'x'), /편 번호/); assert.throws(() => go('14'), /폴더가 0개/);
    for (const at of ['2027-01-09', '01-09 08:00', '2027-01-09 8:00', '2027-02-30 08:00', '2027-01-09 25:00', '내일']) assert.throws(() => go('13', at), /공개일은/, at);
    assert.throws(() => prepare('13', undefined, { root: desk.root, now: EP13_NOW }), /공개일은/);
    assert.throws(() => go('13', '2027-01-07 09:59'), /지났거나/); assert.throws(() => go('13', '2027-01-07 10:29'), /30분도/); go('13', '2027-01-07 10:30');
    const wrong = (change, why) => { fs.writeFileSync(card, JSON.stringify({ ...EP13_CARD, ...change })); assert.throws(() => go(), why); };
    wrong({ title: '가'.repeat(101) }, /본편 제목이 100자/); wrong({ description: 'a <b>' }, /< >/); wrong({ tags: [] }, /tags를 채워/); wrong({ tags: '말랑이' }, /tags를 채워/); wrong({ shorts: undefined }, /쇼츠 title/);
    wrong({ tags: Array(60).fill('여덟글자태그예요') }, /500자/); wrong({ shorts: { ...EP13_CARD.shorts, title: EP13_CARD.title } }, /똑같아요/); assert.equal(tagsLength(['a b', 'cd']), 5 + 1 + 2);
    fs.writeFileSync(card, '{'); assert.throws(() => go(), /JSON 모양/); fs.rmSync(card); assert.throws(() => go(), /upload\.json이 없어요/); fs.writeFileSync(card, JSON.stringify(EP13_CARD));
    fs.rmSync(path.join(desk.folder, 'EP13-시험-쇼츠.mp4')); assert.throws(() => go(), /쇼츠\.mp4」이 0개/);
  } finally { desk.done(); }
});
async function longformRun(desk, tube, extra = {}) {
  const { prepare, upload } = await import('../tools/longform-upload.mjs');
  const logs = [], reserved = []; const plan = prepare('13', extra.at || EP13_AT, { root: desk.root, now: EP13_NOW });
  const run = upload(plan, { home: desk.home, fetcher: tube.fetcher, reserve: async (...args) => { reserved.push(args); return { file: 'x' }; }, pause: async () => {}, log: line => logs.push(line), ...extra });
  const result = await run.then(done => ({ done }), error => ({ error }));
  assert.doesNotMatch(logs.join('\n') + (result.error?.message || '') + JSON.stringify(result.done || ''), /SECRET/, '토큰 · 올리는 주소는 안 나와요');
  assert.ok(!fs.existsSync(path.join(desk.home, 'EP13.json.lock')), '자물쇠를 풀어요');
  return { ...result, logs, reserved };
}
test('롱폼 올리기: 본편 · 쇼츠 · 썸네일 · 롱폼 탭까지, 자리는 첫 바이트 전에 적고, 다시 돌려도 새로 올리지 않는다', async () => {
  const desk = longformDesk(); let first;
  const tube = longformTube({ processing: 2, fault: (n, session, when) => { if (n === 1 && when === 'before') first = desk.state(); } });
  try {
    const { done, reserved } = await longformRun(desk, tube);
    assert.equal(first.main.uri, 'https://www.googleapis.com/upload/session/SECRET-u1'); assert.equal(first.at, EP13_AT);
    assert.deepEqual(done, { videos: [{ name: '본편', id: 'video000001', thumb: true }, { name: '쇼츠', id: 'video000002', thumb: true }], problems: [] });
    assert.equal(tube.videos.video000001.thumb, 20); assert.equal(tube.videos.video000002.thumb, 30); assert.equal(tube.polls, 3, '쇼츠 썸네일은 처리가 끝난 뒤');
    assert.equal(tube.videos.video000001.status.publishAt, '2027-01-08T23:00:00.000Z'); assert.deepEqual(reserved, [['13', EP13_AT]]);
    assert.deepEqual(desk.state(), { main: { id: 'video000001', thumb: true }, shorts: { id: 'video000002', thumb: true }, at: EP13_AT });
    const again = await longformRun(desk, tube); assert.deepEqual(again.done, done); assert.equal(Object.keys(tube.sessions).length, 2); assert.equal(tube.puts.length, 2);
    const moved = await longformRun(desk, tube, { at: '2027-01-10 08:00' }); assert.match(moved.error.message, /이미 올렸어요.*스튜디오에서/); assert.equal(Object.keys(tube.sessions).length, 2);
  } finally { desk.done(); }
});
test('롱폼 올리기: 끊기면 받은 데서 잇고, 마지막 답을 잃거나 프로그램이 꺼져도 영상은 하나', async () => {
  const MB = 1024 * 1024, cut = new TypeError('fetch failed https://www.googleapis.com/upload/session/SECRET-u1');
  for (const [name, fault] of [['보내다가', (n, s, when) => n === 2 && when === 'before' && cut], ['마지막 답을 잃음', (n, s, when) => n === 2 && when === 'after' && cut]]) {
    const desk = longformDesk({ mainBytes: 40 * MB }), tube = longformTube({ fault });
    try {
      const { done } = await longformRun(desk, tube); assert.equal(done.problems.length, 0, name); assert.equal(Object.keys(tube.videos).length, 2, name); assert.equal(Object.keys(tube.sessions).length, 2, name);
      assert.deepEqual(tube.puts.slice(0, 3), [`bytes 0-${32 * MB - 1}/${40 * MB}`, `bytes ${32 * MB}-${40 * MB - 1}/${40 * MB}`, `bytes */${40 * MB}`], name);
    } finally { desk.done(); }
  }
  const desk = longformDesk({ mainBytes: 40 * MB }); let down = true; const tube = longformTube({ fault: (n, s, when) => down && n >= 2 && when === 'after' && cut });
  try {
    const { error } = await longformRun(desk, tube); assert.match(error.message, /연결이 끊겼어요.*이어서/); assert.ok(desk.state().main.uri);
    down = false; const { done } = await longformRun(desk, tube); assert.equal(done.videos[0].id, 'video000001'); assert.equal(Object.keys(tube.videos).length, 2, '꺼졌다 켜도 다시 올리지 않아요');
  } finally { desk.done(); }
});
test('롱폼 올리기: 다른 채널 · 이미 있는 제목 · 없어진 자리 · 돌고 있는 일이면 올리지 않고 멈춘다', async () => {
  let desk = longformDesk(), tube = longformTube({ channel: 'UCother' });
  try {
    const wrong = await longformRun(desk, tube); assert.match(wrong.error.message, /「말랑이 스토리」가 아니에요 \(HikaryVibe\)/); assert.equal(tube.calls, 2); assert.equal(wrong.reserved.length, 0); assert.ok(!fs.existsSync(path.join(desk.home, 'EP13.json')));
    tube = longformTube({ onChannel: [{ id: 'handmade001', snippet: { title: EP13_CARD.shorts.title } }] });
    const twin = await longformRun(desk, tube); assert.match(twin.error.message, /쇼츠: 제목이 똑같은 영상이 이미/); assert.equal(Object.keys(tube.sessions).length, 0, '본편도 안 올려요');
    // the session is gone and the channel does not show the video: stop, and only the next run starts anew
    const cut = new TypeError('fetch failed'); tube = longformTube({ fault: (n, session, when) => { if (n === 1 && when === 'before') { session.gone = true; return cut; } } });
    const gone = await longformRun(desk, tube); assert.match(gone.error.message, /자리가 없어졌고/); assert.equal(Object.keys(tube.sessions).length, 1);
    const anew = await longformRun(desk, tube); assert.equal(anew.done.problems.length, 0); assert.equal(Object.keys(tube.videos).length, 2);
  } finally { desk.done(); }
  desk = longformDesk();
  try { // gone, but it had finished: found by its title
    const cut = new TypeError('fetch failed'); tube = longformTube({ fault: (n, session, when) => { if (n === 1 && when === 'after') { session.gone = true; return cut; } } });
    const found = await longformRun(desk, tube); assert.equal(found.done.videos[0].id, 'video000001'); assert.equal(Object.keys(tube.sessions).length, 2);
  } finally { desk.done(); }
  desk = longformDesk();
  try {
    const { prepare, upload } = await import('../tools/longform-upload.mjs'), lock = path.join(desk.home, 'EP13.json.lock'), plan = prepare('13', EP13_AT, { root: desk.root, now: EP13_NOW }); tube = longformTube();
    fs.writeFileSync(lock, String(process.pid)); await assert.rejects(upload(plan, { home: desk.home, fetcher: tube.fetcher }), /이미 돌고 있어요/); assert.equal(tube.calls, 0); assert.ok(fs.existsSync(lock));
    fs.writeFileSync(lock, ''); assert.equal((await longformRun(desk, tube)).done.problems.length, 0, '꺼진 일이 남긴 자물쇠는 치워요');
  } finally { desk.done(); }
});
test('롱폼 올리기: 올린 뒤의 문제(롱폼 탭 · 썸네일 · 예약 시각)는 영상을 두고 알려 준다', async () => {
  const desk = longformDesk(), tube = longformTube({ processing: 0 }), real = tube.fetcher;
  tube.fetcher = async (url, options) => {
    if (String(url).includes('/thumbnails/set?')) return new Response(JSON.stringify({ error: { message: 'no permission', errors: [{ reason: 'forbidden' }] } }), { status: 403 });
    const answer = await real(url, options); if (!String(url).includes('/v3/videos?part=')) return answer;
    const body = await answer.json(); body.items[0].status = { ...body.items[0].status, privacyStatus: 'public', publishAt: undefined }; return new Response(JSON.stringify(body));
  };
  try {
    const { done } = await longformRun(desk, tube, { reserve: async () => { throw new Error('서버 오류'); } }); const text = done.problems.join('\n');
    assert.match(text, /롱폼 탭에 못 적었어요 \(서버 오류\).*longform-reserve 13 "2027-01-09 08:00"/); assert.match(text, /본편 썸네일이 안 들어갔어요 \(유튜브 오류: no permission \(forbidden\)\)/); assert.match(text, /본편: 비공개가 아니에요 \(public\) · 공개 예약이/);
    assert.equal(tube.polls, 1, '거절된 썸네일을 30분 기다리지 않아요'); assert.equal(desk.state().main.id, 'video000001');
  } finally { desk.done(); }
});
test('롱폼 허용(login): 이 PC로만 돌아오고(state · PKCE), 말랑이 스토리가 아니면 토큰을 남기지 않는다', async () => {
  const { login } = await import('../tools/longform-upload.mjs'); const desk = longformDesk(), token = path.join(desk.home, 'token.json'), given = path.join(desk.base, 'client_secret_x.json');
  const both = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly'; let page, asked, seen;
  const visit = (extra = {}) => url => { seen = answerIn(url, extra); }, answerIn = async (url, extra) => { asked = new URL(url).searchParams; const back = asked.get('redirect_uri'); assert.match(back, /^http:\/\/127\.0\.0\.1:\d+$/); assert.ok(new URL(back).port >= 49152, '브라우저가 막는 포트를 피해요'); assert.equal((await fetch(back + '/?code=c&state=other')).status, 404); page = await (await fetch(`${back}/?${new URLSearchParams({ code: 'c', state: asked.get('state'), ...extra })}`)).text(); };
  const run = async (tube, answer, open = visit()) => { tube.tokenAnswer = { access_token: 'SECRET-a', expires_in: 3600, refresh_token: 'SECRET-new', scope: both, ...answer }; return login(undefined, { home: desk.home, fetcher: tube.fetcher, open }); };
  try {
    fs.rmSync(token); fs.rmSync(path.join(desk.home, 'client.json')); await assert.rejects(login(undefined, { home: desk.home, open: assert.fail }), /클라이언트 JSON이 없어요/);
    fs.writeFileSync(given, JSON.stringify({ web: { client_id: 'w' } })); await assert.rejects(login(given, { home: desk.home, open: assert.fail }), /데스크톱 앱/); assert.ok(fs.existsSync(given));
    await assert.rejects(run(longformTube(), {}), /클라이언트 JSON이 없어요/);
    fs.writeFileSync(given, JSON.stringify({ installed: { client_id: 'cid', client_secret: 'SECRET-c' } }));
    const tube = longformTube({ onChannel: [{ id: 'handmade001', snippet: { title: 'EP12' } }] }); tube.tokenAnswer = { access_token: 'SECRET-a', expires_in: 3600, refresh_token: 'SECRET-new', scope: both };
    const uploads = await login(given, { home: desk.home, fetcher: tube.fetcher, open: visit() });
    assert.deepEqual(uploads, [{ id: 'handmade001', title: 'EP12', hidden: true }]); assert.ok(!fs.existsSync(given), '받은 파일은 옮겨요'); assert.equal(JSON.parse(fs.readFileSync(token, 'utf8')).refresh_token, 'SECRET-new');
    await seen; assert.match(page, /연결됐어요/); assert.doesNotMatch(page, /SECRET/); assert.equal(asked.get('scope'), both); assert.equal(asked.get('access_type'), 'offline'); assert.equal(asked.get('code_challenge_method'), 'S256');
    assert.equal(createHash('sha256').update(tube.asked.code_verifier).digest('base64url'), asked.get('code_challenge')); assert.equal(tube.asked.redirect_uri, asked.get('redirect_uri'));
    fs.rmSync(token);
    await assert.rejects(run(longformTube({ channel: 'UCother' }), {}), /말랑이 스토리」가 아니에요/); await assert.rejects(run(longformTube(), { scope: both.split(' ')[0] }), /모두 체크/); await assert.rejects(run(longformTube(), {}, visit({ code: '', error: 'access_denied' })), /access_denied/);
    await assert.rejects(login(undefined, { home: desk.home, open: () => {}, wait: 20 }), /끝나지 않아/); assert.ok(!fs.existsSync(token), '실패하면 토큰이 안 남아요');
  } finally { desk.done(); }
});
test('롱폼 열쇠(key): 서버가 읽는 모양 그대로 클립보드에만 담고, 화면에는 안 나오며, 어떻게 끝나도 비운다', async () => {
  const { key } = await import('../tools/longform-upload.mjs'); const desk = longformDesk(), logs = [], clips = [], opened = [], clasp = path.join(desk.base, 'clasp.json'); fs.writeFileSync(clasp, JSON.stringify({ scriptId: 'script-1' })); const go = (extra = {}) => key({ home: desk.home, clasp, open: url => opened.push(url), fetcher: longformTube().fetcher, clip: (...args) => clips.push(args), wait: async () => {}, log: line => logs.push(line), ...extra });
  try {
    await go(); const line = JSON.stringify({ client_id: 'cid', client_secret: 'SECRET-c', refresh_token: 'SECRET-r' });
    assert.deepEqual(clips, [['put', line], ['clear', line]]); assert.match(logs.join('\n'), /YOUTUBE_MALANG/); assert.doesNotMatch(logs.join('\n') + opened.join(), /SECRET/); assert.deepEqual(opened, ['https://script.google.com/home/projects/script-1/settings'], '맞는 프로젝트를 연다');
    clips.length = 0; await assert.rejects(go({ wait: async () => { throw new Error('닫힘'); } }), /닫힘/); assert.equal(clips.at(-1)[0], 'clear');
    clips.length = 0; await assert.rejects(go({ fetcher: longformTube({ channel: 'UCother' }).fetcher }), /말랑이 스토리」가 아니에요/); assert.deepEqual(clips, [], '다른 채널 열쇠는 담지 않는다');
    fs.rmSync(path.join(desk.home, 'token.json')); await assert.rejects(go(), /login/); assert.deepEqual(clips, []);
  } finally { desk.done(); }
});
test('v3.19.0 롱폼 「게시」 창의 처음 날짜: 먼저 예약된 것 → 적어 둔 공개일 → 앞 편 다음 화 · 토 08:00, 1시간 안쪽은 건너뛴다 · 예전 서버면 읽지 않고 쉬운 말로 알린다', () => {
  const app = fs.readFileSync(new URL('../docs/js/app.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), server = fs.readFileSync(new URL('../backend/LongformUpload.js', import.meta.url), 'utf8');
  const part = (from, to) => app.slice(app.indexOf(from), app.indexOf(to));
  const pick = (now, { last = '', publishAt = '', parts = {} } = {}) => { // the page's own code, at a given time
    class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return new Date(now).getTime(); } }
    const run = new Function('Date', 'today', 'publishText', 'DOW', `${part('const LONG_PARTS', 'const uploading')}${part('function longDefault', 'function openLongPublish')}; return longDefault;`)(Clock, () => now.slice(0, 10), text => text, ['일', '월', '화', '수', '목', '금', '토']);
    const [at, why] = run({ last, parts: { main: { state: '' }, shorts: { state: '' }, ...parts } }, publishAt); return [`${at.toLocaleDateString('sv-SE')} ${at.toTimeString().slice(0, 5)}`, why];
  };
  const now = '2026-12-30T14:00:00', last = '2027-01-05 08:00';
  assert.deepEqual(pick(now, { last }), ['2027-01-09 08:00', '앞 편 다음 토요일 08:00로 골라 뒀어요']); assert.equal(pick(now)[0], '2027-01-02 08:00', '앞 편 날짜가 없으면 오늘 다음'); assert.equal(pick('2027-01-01T10:00:00')[0], '2027-01-02 08:00');
  assert.match(pick(now, { last, publishAt: '2027-01-08 09:30' }).join(' '), /^2027-01-08 09:30 적어 둔 공개일/); assert.equal(pick(now, { last, publishAt: '2027-01-08' })[0], '2027-01-08 08:00');
  assert.equal(pick(now, { last, publishAt: '2026-12-30 14:30' })[0], '2027-01-09 08:00', '1시간 안쪽인 공개일은 쓰지 않는다');
  assert.match(pick(now, { last, publishAt: '2027-01-08 09:30', parts: { main: { state: '예약됨', at: '2027-01-12 08:00' } } }).join(' '), /^2027-01-12 08:00 먼저 예약된/, '쇼츠만 다시 올릴 때는 본편과 같은 시각');

  const old = version => new Function('serverVersion', `${part('const oldServer', 'async function loadUpload')}; return oldServer();`)(version);
  assert.deepEqual(['', '2.31.1', '2.32.0', '2.32.0 (mock)', '3.0.0', '1.9.0'].map(old), [false, true, false, false, false, true]); assert.match(app, /if \(oldServer\(\)\) \{ box\.append\(element\('p', 'hint', '서버를 새로 올리면/); assert.match(app, /if \(read && !oldServer\(\)/);

  for (const [name, from] of [['LONG_BY_HAND = 12', 'LONGFORM_BY_HAND = 12'], ['LONG_LEAD = 60 * 60e3', 'LONGFORM_LEAD_MS = 60 * 60e3']]) { assert.ok(app.includes(name)); assert.ok(server.includes(from), '웹과 서버가 같은 기준'); }
  for (const id of new Set([...app.matchAll(/\$\('(longPublish\w+)'\)/g)].map(match => match[1]))) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(app, /request\('longformPublish', \{ ep: ep\.no, at, parts, code: \$\('longPublishCode'\)\.value \}\)/); assert.match(app, /one\.upload\?\.error\)\) \{ add\(`\$\{epName\(item\.ep\)\} 유튜브 \$\{item\.upload\.text\}`/, '대시보드 할 일');
});
