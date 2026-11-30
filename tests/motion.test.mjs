import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
const recorder=fileURLToPath(new URL('../tools/motion/record.mjs',import.meta.url));
const sfx=fileURLToPath(new URL('../tools/motion/sfx.mjs',import.meta.url));
const bgm=fileURLToPath(new URL('../tools/motion/bgm.mjs',import.meta.url));
const audio=file=>execFileSync('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=codec_type','-of','csv=p=0',file],{encoding:'utf8'}).trim()==='audio';
const chrome=[process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].some(p=>p&&fs.existsSync(p));
const ffmpeg=spawnSync('ffmpeg',['-version']).status===0;
// Brightness (0–255) of one frame, from a 1×1 downscale.
const luma=(file,frame)=>execFileSync('ffmpeg',['-v','error','-i',file,'-vf',`select=eq(n\\,${frame}),scale=1:1`,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-'])[0];
test('모션 녹화는 CSS 애니메이션을 프레임 시각에 맞춰 찍는다',{skip:!(chrome&&ffmpeg)&&'Chrome·ffmpeg가 필요해요'},()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-motion-'));
  try{
    const page=path.join(dir,'motion.html');
    fs.writeFileSync(page,'<!doctype html><style>body{margin:0;height:100vh;animation:fade 1s linear both}@keyframes fade{from{background:#000}to{background:#fff}}</style><body data-duration="1"></body>');
    execFileSync(process.execPath,[recorder,page],{stdio:'ignore'});
    const video=path.join(dir,'motion.mp4');
    assert.ok(luma(video,0)<30,'첫 프레임은 검정');assert.ok(luma(video,29)>220,'마지막 프레임은 거의 흰색');
    assert.ok(!audio(video),'효과음 목록이 없으면 소리를 넣지 않는다');
    const withMusic=path.join(dir,'motion-bgm.mp4');
    assert.ok(audio(withMusic),'배경음악 버전은 효과음이 없어도 만든다');assert.ok(luma(withMusic,29)>220,'배경음악 버전도 영상은 그대로');
    fs.rmSync(withMusic);
    fs.writeFileSync(page,fs.readFileSync(page,'utf8').replace('data-duration="1"','data-duration="1" data-sfx="0.1 pop, 0.5 whoosh .4"'));
    execFileSync(process.execPath,[sfx,page],{stdio:'ignore'});
    assert.ok(audio(video),'효과음 목록이 있으면 소리가 들어간다');assert.ok(luma(video,29)>220,'영상은 그대로');
    assert.ok(audio(withMusic),'효과음을 다시 넣으면 배경음악 버전도 다시 만든다');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('2.5D 표시(img data-depth)는 만들어 둔 프레임을 프레임마다 끼워 찍는다',{skip:!(chrome&&ffmpeg)&&'Chrome·ffmpeg가 필요해요'},async()=>{
  const {depthJob}=await import(new URL('../tools/motion/depth.mjs',import.meta.url).href);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-depth-'));
  try{
    const page=path.join(dir,'motion.html'),color=(c,file)=>execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=${c}:s=1080x1920`,'-frames:v','1',file]);
    color('gray',path.join(dir,'photo.jpg'));
    fs.writeFileSync(page,'<!doctype html><style>body{margin:0}img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}</style><body data-duration="1"><img src="photo.jpg" data-depth="in" style="--at:0s;--len:1s"></body>');
    const info={src:'photo.jpg',move:'in',strength:'1',position:'50% 50%',at:'0s',len:'1s',width:1080,height:1920};
    const job=depthJob(page,info,30);
    assert.equal(job.frames,30);
    assert.throws(()=>depthJob(page,{...info,move:'zoom'},30),/data-depth/);
    assert.throws(()=>depthJob(page,{...info,position:'10px 0px'},30),/object-position/);
    // Frames made in advance (black, then white) — the depth tool is not needed; the recorder only swaps them in.
    fs.mkdirSync(job.out,{recursive:true});
    color('black',path.join(dir,'black.jpg'));color('white',path.join(dir,'white.jpg'));
    for(let i=0;i<30;i++) fs.copyFileSync(path.join(dir,i<15?'black.jpg':'white.jpg'),path.join(job.out,`${String(i).padStart(4,'0')}.jpg`));
    execFileSync(process.execPath,[recorder,page],{stdio:'ignore'});
    const video=path.join(dir,'motion.mp4');
    assert.ok(luma(video,0)<30,'첫 프레임은 검은 그림');assert.ok(luma(video,29)>220,'마지막 프레임은 흰 그림');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('배경음악은 폴더 이름으로 고르고, 같은 이름이면 같은 곡이다',async()=>{
  const {musicSeed,makeMusic}=await import(pathToFileURL(bgm).href);
  assert.equal(musicSeed('contents/261107_서울랜드/motion.html','<body data-duration="25">'),'261107_서울랜드');
  assert.equal(musicSeed('contents/a/motion.html','<body data-duration="25" data-bgm="다시">'),'다시');
  assert.equal(musicSeed('contents/a/motion.html','<body data-bgm="off">'),null);
  const a=makeMusic('261106_코엑스아쿠아리움',2),b=makeMusic('261107_서울랜드',2);
  assert.ok(a.wav.equals(makeMusic('261106_코엑스아쿠아리움',2).wav),'같은 이름이면 같은 곡');
  assert.notDeepEqual(a.picks,b.picks,'다른 이름이면 다른 곡');
  assert.equal(a.wav.length,44+2*44100*4,'2초 스테레오 WAV');
});
test('--find는 그 빠르기 곡이 나오는 씨앗만 찾는다 (사진 템플릿 훅은 108bpm)',async()=>{
  const {findSeeds,makeMusic}=await import(pathToFileURL(bgm).href);
  const found=findSeeds(108,'hanok');
  assert.ok(found.some(f=>f.seed==='hanok40'),'No.256에 쓴 씨앗');
  for(const {seed} of found) assert.equal(makeMusic(seed,0.05).picks.bpm,108);
});
test('색 대비는 WCAG 계산을 따른다',async()=>{
  const {contrast}=await import(new URL('../tools/colors.mjs',import.meta.url).href);
  assert.equal(Math.round(contrast('#ffffff','#000000')),21);
  assert.equal(contrast('#777777','#ffffff').toFixed(2),'4.48');
  assert.equal(contrast('#e3b04b','#171717'),contrast('#171717','#e3b04b'),'순서와 상관없다');
});
test('효과음 목록은 「초 소리 [크기]」만 받는다',async()=>{
  const {parseCues}=await import(pathToFileURL(sfx).href);
  assert.deepEqual(parseCues('0.12 pop .5, 1.9 whoosh'),[[0.12,'pop',0.5],[1.9,'whoosh',0.6]]);
  assert.deepEqual(parseCues(''),[]);
  assert.throws(()=>parseCues('1 boom'),/효과음/);
  assert.throws(()=>parseCues('-1 pop'),/효과음/);
});
test('나레이션 대본은 「| 시작–끝 | 화면 | 나레이션 |」 줄만 읽는다',async()=>{
  const {parseNarration}=await import(new URL('../tools/motion/voice.mjs',import.meta.url).href);
  const md='# 나레이션 대본\n\n| 시간 | 화면 | 나레이션 |\n| --- | --- | --- |\n| 0.15–3.7 | 훅 | 크리스마스 분위기, 미리 느낄 곳? |\n| 3.85-6.3 | 후기 | 후기, 요약해 봤어요. |\n';
  assert.deepEqual(parseNarration(md,25),[{at:0.15,end:3.7,text:'크리스마스 분위기, 미리 느낄 곳?',seed:1},{at:3.85,end:6.3,text:'후기, 요약해 봤어요.',seed:101}]);
  assert.deepEqual(parseNarration('대본 없음',25),[]);
  assert.throws(()=>parseNarration('| 1–3 | a |\n| 2–4 | b |',25),/나레이션/,'앞줄과 겹치면 안 된다');
  assert.throws(()=>parseNarration('| 20–26 | a |',25),/나레이션/,'영상 길이를 넘으면 안 된다');
  assert.throws(()=>parseNarration('| 3–1 | a |',25),/나레이션/,'끝이 시작보다 늦어야 한다');
  assert.throws(()=>parseNarration('| 1–3 |  |',25),/나레이션/,'읽을 문장이 있어야 한다');
});
test('data-voice는 모델 뒤에 말투 — 없으면 0.6B, 말투는 1.7B만',async()=>{
  const {voiceOf}=await import(new URL('../tools/motion/voice.mjs',import.meta.url).href);
  assert.equal(voiceOf('<!-- <body data-voice> --><body data-duration="24">'),null);
  assert.deepEqual(voiceOf('<body data-duration="24" data-voice="1.7B 밝고 활기차게, 광고처럼">'),{size:'1.7b',instruct:'밝고 활기차게, 광고처럼'});
  assert.deepEqual(voiceOf('<body data-voice="1.7b">'),{size:'1.7b',instruct:''});
  assert.throws(()=>voiceOf('<body data-voice="0.6b 밝게">'),/1\.7b만/);
  assert.throws(()=>voiceOf('<body data-voice="3b">'),/data-voice/);
  assert.deepEqual(voiceOf('<body data-voice="clone 혜경">'),{clone:'혜경'},'롱폼 복제 목소리 (2026-11-24)');
  assert.throws(()=>voiceOf('<body data-voice="clone">'),/clone 혜경/,'목소리 이름이 있어야 한다');
});
test('2026-11-24 복제 목소리는 0.5초 안으로 붙은 줄을 3줄까지 묶어 이어 읽는다 — 조용한 틈에서 끊는다',async()=>{
  const {groupLines}=await import(new URL('../tools/motion/voice.mjs',import.meta.url).href);
  const lines=[[0.2,3.4],[3.6,6.2],[6.4,9.4],[12.1,15],[15.2,18.8],[19,23.4],[23.6,26],[26.2,29.8]].map(([at,end],i)=>({at,end,no:i+1})); // 30초 시험본
  const nos=groups=>groups.map(g=>g.map(l=>l.no));
  assert.deepEqual(nos(groupLines(lines)),[[1,2,3],[4,5,6],[7,8]],'틈(9.4~12.1) 앞뒤를 가르고, 5줄은 3+2');
  assert.deepEqual(nos(groupLines(lines.slice(3,7))),[[4,5],[6,7]],'4줄은 2+2');
  assert.deepEqual(nos(groupLines([{at:0,end:14.7,no:1},{at:15.2,end:16,no:2},{at:16.6,end:17,no:3}])),[[1,2],[3]],'0.5초는 같은 묶음, 0.6초는 새 묶음');
});
const voicePython=path.join(os.homedir(),'.hikary-voice','venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
test('2026-11-24 목소리 폴더 이름이 한글(voices/혜경)이어도 ffmpeg·음성 파이썬이 읽는다',{skip:!ffmpeg&&'ffmpeg가 필요해요'},()=>{
  const dir=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'hikary-voices-')),'혜경');
  try{
    fs.mkdirSync(dir);const ref=path.join(dir,'ref.wav'),copy=path.join(dir,'다시.wav');
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=f=220:d=0.5','-ar','24000',ref]);
    execFileSync('ffmpeg',['-v','error','-y','-i',ref,copy]); // voice_clone.py의 빨리 읽기(atempo)와 같은 길
    assert.ok(fs.statSync(copy).size>20000);
    if(fs.existsSync(voicePython)){ // qwen-tts는 참조를 librosa(soundfile)로 연다
      const read=spawnSync(voicePython,['-I','-c','import sys, soundfile; print(soundfile.info(sys.argv[1]).samplerate)',ref],{encoding:'utf8'});
      assert.equal(read.stdout.trim(),'24000',read.stderr);
    }
  }finally{fs.rmSync(path.dirname(dir),{recursive:true,force:true});}
});
test('2026-11-30 롱폼 나레이션은 앞이 조용해도 첫 줄부터 -13 LUFS — 한 번에 같은 크기로 키운다',{skip:!ffmpeg&&'ffmpeg가 필요해요'},()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hikary-clone-level-'));
  try{
    const home=path.join(root,'home'),ref=path.join(home,'.hikary-voice','voices','테스트'),dir=path.join(root,'ep'),voice=path.join(dir,'voice');
    fs.mkdirSync(ref,{recursive:true});fs.mkdirSync(voice,{recursive:true});
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=f=220:d=0.5','-ar','24000',path.join(ref,'ref.wav')]);fs.writeFileSync(path.join(ref,'ref.txt'),'참조');
    const page=path.join(dir,'motion.html');fs.writeFileSync(page,'<body data-duration="20" data-voice="clone 테스트">');
    fs.writeFileSync(path.join(dir,'narration.md'),'| 9–11 | a | 하나. |\n| 11.2–13 | b | 둘. |\n| 16–18 | c | 셋. |\n'); // 9초까지 조용함 (EP02처럼)
    // 받아 둔 소리 — 이름은 voice.mjs cloneTakes와 같은 규칙. 없으면 음성 도구를 찾다가 멈춘다 (여기엔 없다).
    const sha=(...parts)=>parts.reduce((h,p)=>h.update(p),crypto.createHash('sha1')).digest('hex');
    const refKey=sha(fs.readFileSync(path.join(ref,'ref.wav')),fs.readFileSync(path.join(ref,'ref.txt')));
    for(const [seed,group] of [[1,[['하나.','2.00'],['둘.','1.80']]],[201,[['셋.','2.00']]]]){
      const key=sha(JSON.stringify(['clone',refKey,seed,group])).slice(0,12);
      group.forEach((_,i)=>execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=f=330:d=1.8','-af','volume=-20dB','-ar','24000',path.join(voice,`${key}-${i+1}.wav`)]));
    }
    const url=new URL('../tools/motion/voice.mjs',import.meta.url).href;
    execFileSync(process.execPath,['--input-type=module','-e',`const {voiceTrack}=await import(${JSON.stringify(url)});voiceTrack(${JSON.stringify(page)});`],{env:{...process.env,USERPROFILE:home,HOME:home},stdio:'pipe'});
    const lufs=(at,len)=>Number([...spawnSync('ffmpeg',['-hide_banner','-nostats','-ss',String(at),'-t',String(len),'-i',path.join(voice,'track.wav'),'-af','ebur128=framelog=quiet','-f','null','-'],{encoding:'utf8'}).stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)[1]);
    const first=lufs(9.2,1.6),last=lufs(16.2,1.6);
    assert.ok(Math.abs(first+13)<1,`첫 줄 ${first} LUFS — 조용한 앞부분 뒤라도 -13 근처`);assert.ok(Math.abs(first-last)<1,`첫 줄 ${first} · 끝 줄 ${last}`);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('2026-11-16 불빛 반짝임은 사진에 있는 밝은 점에만 — 어두운 바탕의 점 둘은 찾고, 빈 곳에는 찍지 않는다',async()=>{
  const {findLights,lightsHtml}=await import(pathToFileURL(fileURLToPath(new URL('../tools/motion/lights.mjs',import.meta.url))).href);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lights-'));const photo=path.join(dir,'night.png');
  try{
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x101830:s=1400x1920','-vf','drawbox=x=497:y=497:w=6:h=6:color=white:t=fill,drawbox=x=1097:y=1397:w=6:h=6:color=white:t=fill,drawbox=x=100:y=300:w=4:h=4:color=0xa0a0a0:t=fill','-frames:v','1',photo]);
    const points=findLights(photo,1400,1920,300,{sky:1000});
    assert.deepEqual(points.map(p=>[p.kind,Math.round(p.x/10),Math.round(p.y/10)]),[['light',50,50],['light',110,140]],'보이는 부분(300~1380)의 밝은 점 둘만, .cam 좌표로');
    assert.match(lightsHtml(points),/^<div class="lights"><i style="--x:49\dpx;--y:49\dpx;[^"]*"><\/i><i style="--x:109\dpx;--y:139\dpx;/);
    assert.equal(findLights(photo,1400,1920,300,{lights:0,stars:5}).length,0,'별은 어두운 하늘의 점만 — 보이는 부분 밖의 회색 점은 안 찍는다');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
