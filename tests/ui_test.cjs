'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8');
new Function(js);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const part=js.slice(js.indexOf('function timerMarkup'),js.indexOf('function shareLinks'));
const f=new Function('esc','phaseText',part+'\nreturn {answerBoard,fastBoard,score};')(esc,()=>'Team A is playing');
let n=0;function test(name,fn){fn();n++;console.log('PASS '+name);}
const s={phase:'play',round:2,question:'HOST_ONLY',answers:[],strikes:2,fastScores:[0,0],settings:{fastTarget:200},fastRows:[],fastVisible:[false,false],names:['<script>','Beta'],scores:[10,20],bank:35,multiplier:2,playing:0,winner:0,faceTurn:0};
const count=(v,r)=>(v.match(r)||[]).length;
for(const size of [3,4,5,6,7,8,9,10]){
 s.answers=Array.from({length:size},(_,i)=>({text:i===0?'Shown':'PRIVATE',points:10,shown:i===0,revealed:i===0,reviewed:false}));
 test('column-first board with '+size+' answers',()=>{
  const p=f.answerBoard(s,false),h=f.answerBoard(s,true);
  assert(p.includes('class="answers fixed-board"'));
  assert.equal(count(p,/class="answer /g),10);
  assert.equal(count(p,/class="answer empty-slot"/g),10-size);
  assert(!p.includes('single-column'));
  const cells=Array.from(p.matchAll(/<div class="answer ([^"]+)"(?: data-answer-index="(\d+)")?/g),m=>m[2]===undefined?null:Number(m[2]));
  assert.equal(cells.length,10);
  assert.equal(JSON.stringify(cells.slice(0,5)),JSON.stringify(Array.from({length:5},(_,i)=>i<size?i:null)));
  assert.equal(JSON.stringify(cells.slice(5)),JSON.stringify(Array.from({length:5},(_,i)=>i+5<size?i+5:null)));
  assert(!/HOST_ONLY|PRIVATE|stage-toolbar|FOUND|id="timer"/.test(p));
  assert(h.includes('HOST_ONLY'));assert.equal(count(h,/class="answer host-answer/g),size);
  const indices=Array.from(p.matchAll(/data-answer-index="(\d+)"/g),m=>Number(m[1]));
  assert.equal(indices.join(','),Array.from({length:size},(_,i)=>i).join(','));
  const fullyRevealed={...s,answers:s.answers.map(a=>({...a,shown:true,revealed:true}))};
  const revealed=f.answerBoard(fullyRevealed,false);
  assert(revealed.includes('class="answers fixed-board"'));
  assert.equal(count(revealed,/class="answer /g),10);
 });
}
test('setup always has ten blank slots',()=>{s.phase='setup';const p=f.answerBoard(s,false);assert.equal(count(p,/empty-slot/g),10);assert(p.includes('class="answers fixed-board"'));});
test('review is grayscale without label',()=>{s.phase='round_end';s.answers[1].shown=true;s.answers[1].reviewed=true;const p=f.answerBoard(s,false);assert(p.includes('reviewed unearned'));assert(!p.includes('NOT GUESSED'));assert(f.answerBoard(s,true).includes('data-act="review_reveal"'));});
test('team name escaped',()=>{assert(!f.score(s).includes('<script>'));assert(f.score(s).includes('&lt;script&gt;'));});
test('fast money questions private',()=>{s.fastRows=[{question:'FAST_SECRET',players:[{visible:false},{visible:false}]}];assert(!f.fastBoard(s,false).includes('FAST_SECRET'));assert(f.fastBoard(s,true).includes('FAST_SECRET'));});
test('network and control safeguards',()=>{assert(js.includes('new AbortController()'));assert(js.includes('syncControls()'));assert(js.includes("start?'configure_start':'configure'"));assert(js.includes('terminalError'));});
test('answer tiles omit visible rank but retain point values and host indices',()=>{
 s.phase='play';
 const p=f.answerBoard(s,false),h=f.answerBoard(s,true);
 assert(!p.includes('class="rank"'));assert(!h.includes('class="rank"'));
 assert(p.includes('class="points">10</span>'));assert(h.includes('data-index="0"'));
 assert.equal(count(p,/class="answer /g),10);
});
test('CSS enforces five rows and column-first placement at every viewport',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../assets/showtime.css'),'utf8');
 assert(/\.fixed-board\s*\{[^}]*grid-template-rows:repeat\(5,[^}]*grid-auto-flow:column/.test(css));
 assert(/\.fixed-board\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)[^}]*grid-template-rows:repeat\(5,[^}]*grid-auto-flow:column/.test(css));
 assert(!css.includes('.fixed-board.single-column'));
 assert(!css.includes('.fixed-board.split-columns'));
 assert(!css.includes('last-child:nth-child(odd)'));
});
test('passwordless lobby with optional cross-device recovery',()=>{
 const app={innerHTML:''};
 const lobby=js.slice(js.indexOf('function renderLobby()'),js.indexOf('let lastTimerDeadline'));
 new Function('app','connection',lobby+'\nrenderLobby();')(app,()=>{});
 const create=app.innerHTML.match(/<form id="create">([\s\S]*?)<\/form>/)[1];
 const recover=app.innerHTML.match(/<form id="recover">([\s\S]*?)<\/form>/)[1];
 assert(!create.includes('password'));
 assert(create.includes('Create game'));
 assert(recover.includes('<details>'));
 assert(!recover.includes('name="password" required'));
 assert(js.includes('const body={};'));
});
test('setup has no raw question editors and submits settings only',()=>{
 const source=js.slice(js.indexOf('function setup(s)'),js.indexOf('function controls(s)'));
 const markup=new Function('esc',source+'\nreturn setup;')(esc)({names:['Alpha','Beta'],settings:{target:300,answerSeconds:20,stealSeconds:15,fast1Seconds:20,fast2Seconds:25,fastTarget:200,stealExtra:false}});
 assert(!/textarea|Regular rounds \/ JSON|Fast Money \/ JSON/.test(markup));
 assert(markup.includes('Save &amp; start game'));
 assert(markup.includes('name="generate"'));
 assert(markup.includes('Generate Random Questions'));
 assert(markup.includes('Questions ready'));
 assert(js.includes("mutate('configure_generate',data)"));
 assert(js.includes("data={names:[fd.get('team0'),fd.get('team1')],settings}"));
});
test('host setup shows all generated questions and answers in a compact read-only preview',()=>{
 const src=js.slice(js.indexOf('function setup(s)'),js.indexOf('function controls(s)'));
 const render=new Function('esc',src+'\nreturn setup;')(esc);
 const rounds=Array.from({length:5},(_,i)=>({question:'Regular '+(i+1)+' <sample>',answers:[{text:'R'+i+' answer & more',points:60},{text:'R'+i+' other',points:40}]}));
 const fastQuestions=Array.from({length:5},(_,i)=>({question:'Fast '+(i+1),answers:[{text:'F'+i+' answer',points:70},{text:'F'+i+' other',points:30}]}));
 const config={names:['Alpha','Beta'],settings:{target:300,answerSeconds:20,stealSeconds:15,fast1Seconds:20,fast2Seconds:25,fastTarget:200,stealExtra:false},rounds,fastQuestions,questionSource:'bank'};
 const markup=render(config);
 assert(markup.includes('View Questions &amp; Answers'));
 assert(markup.includes('class="question-preview" open'));
 assert(markup.includes('Question Preview v5'));
 assert(markup.includes('marks all ten questions as used'));
 assert(markup.includes('data-reset-history'));
 assert(markup.includes('Reset Question History'));
 assert(markup.includes('Sudden Death'));
 assert(markup.includes('Private host preview'));
 assert.equal(count(markup,/class="preview-question"/g),10);
 assert.equal(count(markup,/class="preview-answers"/g),10);
 for(const q of [...rounds,...fastQuestions]){
    assert(markup.includes(esc(q.question)));
    for(const a of q.answers)assert(markup.includes('<span>'+esc(a.text)+'</span><strong>'+a.points+'</strong>'));
 }
 assert(markup.includes('class="preview-count">10'));
 assert(!markup.includes('<sample>'));
 assert(!/textarea|name="rounds"|name="fastQuestions"/.test(markup));
 assert(js.includes("const previewOpen=app.querySelector('#question-preview')?.open??true"));
 assert(js.includes("if(details)details.open=true"));
 const newer=render({...config,rounds:[{question:'Replacement set',answers:[{text:'Replacement answer',points:100}]}]});
 assert(newer.includes('Replacement set')&&!newer.includes('Regular 1 &lt;sample&gt;'));
});
test('reset button is available in lobby even without a game',()=>{
 const app={innerHTML:''};
 const lobby=js.slice(js.indexOf('function renderLobby()'),js.indexOf('let lastTimerDeadline'));
 new Function('app','connection',lobby+'\nrenderLobby();')(app,()=>{});
 assert(app.innerHTML.includes('Testing tools'));
 assert(app.innerHTML.includes('data-reset-history'));
 assert(app.innerHTML.includes('Reset Question History'));
 const confirmation=js.slice(js.indexOf('function confirmQuestionHistoryReset()'),js.indexOf('async function resetHistoryFromUI()'));
 assert(confirmation.includes('value="yes" class="danger">Yes</button>'));
 assert(confirmation.includes('value="cancel" class="ghost" autofocus>Cancel</button>'));
 assert(confirmation.includes("dialog.returnValue==='yes'"));
 assert(!confirmation.includes('password'));
 assert(!js.includes('requestHistoryResetPassword'));
 assert(js.includes('if(!await confirmQuestionHistoryReset())return;'));
 assert(js.includes("api('reset_history',{confirm:'RESET'})"));
 assert(js.includes("result.reset!==true||!Number.isInteger(result.cleared)"));
});
test('custom correct and wrong clips cover answer variants without overlapping',()=>{
 const mapping=js.split('\n').find(line=>line.startsWith('const answerSample='))+'\n';
 const functions=js.slice(js.indexOf('function stopAnswerSound()'),js.indexOf('function roundWinSoundAfter('));
 const correct={duration:3.3},wrong={duration:.86},played=[];
 const mockAudio={state:'running',createBufferSource(){const src={buffer:null,connect(){},disconnect(){},start(){played.push(src);},stop(){src.stopped=true;}};return src;}};
 const run=new Function('audio','audioBuffers','limiter','sound','tone','hit','bell','fanfare','let answerSource=null;'+mapping+functions+'return {effect,stopAnswerSound};')(mockAudio,new Map([['correct',correct],['wrong',wrong]]),{},true,()=>{},()=>{},()=>{},()=>{});
 assert.equal(run.effect('top'),3300);assert.equal(played[0].buffer,correct);
 run.effect('correct');assert(played[0].stopped);assert.equal(played[1].buffer,correct);
 run.effect('wrong');assert(played[1].stopped);assert.equal(played[2].buffer,wrong);
 run.effect('strike3');assert(played[2].stopped);assert.equal(played[3].buffer,wrong);
 run.stopAnswerSound();assert(played[3].stopped);
 assert(js.includes('duration+80'));
 assert(js.includes("new Set([...soundNames,'correct','wrong'])"));
});
console.log('All '+n+' UI checks passed.');
