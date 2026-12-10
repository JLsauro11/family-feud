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
 assert(js.includes("data={names:Array.from({length:count},(_,i)=>fd.get('team'+i)),settings}"));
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
 assert(markup.includes('Question Preview v7'));
 assert(markup.includes('marks all ten questions as used'));
 assert(!markup.includes('data-reset-history'));
 assert(markup.includes('return to the main lobby'));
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
 const confirmation=js.slice(js.indexOf('function confirmResetDialog('),js.indexOf('function confirmQuestionHistoryReset()'));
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
test('soundboard is docked above gameplay and uses separate requests',()=>{
 const sb=fs.readFileSync(path.join(__dirname,'../assets/soundboard.js'),'utf8');
 const index=fs.readFileSync(path.join(__dirname,'../index.php'),'utf8');
 new Function(sb);
 assert(index.includes('assets/soundboard.js?v='));
 assert(js.includes('window.feudSoundboard?.mount()'));
 assert(js.includes('window.feudSoundboard?.onSoundChange(sound)'));
 assert(sb.includes("if(!manager||terminalError)return;"));
 assert(sb.includes("dock.appendChild(panel)"));
 assert(js.includes('id="host-soundboard-dock"'));
 assert(js.indexOf('id="host-soundboard-dock"')<js.indexOf('class="host-grid"'));
 assert(sb.includes('data-sb-open-upload'));
 assert(sb.includes("document.body.appendChild(uploadDialog)"));
 assert(sb.includes("uploadDialog.showModal()"));
 assert(sb.includes("uploadDialog.close()"));
 const panelMarkup=sb.slice(sb.indexOf("panel.innerHTML="),sb.indexOf("panel.addEventListener('click'"));
 assert(!panelMarkup.includes('type="file"'));
 assert(panelMarkup.includes('data-sb-open-upload'));
 assert(js.includes('id="lobby-soundboard-dock"'));
 assert(sb.includes("const scope=lobby?'library':'game'"));
 assert(sb.includes("form.append('scope',scope)"));
 assert(sb.includes("if(!lobby||!e.target.matches('[data-sb-upload]'))return;"));
 assert(sb.includes("!(lobby?['upload','delete']:['play','stop']).includes(action)"));
 assert(sb.includes('data-sb-upload'));
 assert(sb.includes('data-sb-play'));
 assert(sb.includes('data-sb-delete'));
 assert(sb.includes('data-sb-stop'));
 assert(sb.includes("new URL('soundboard.php',location.href)"));
 assert(sb.includes("form.append('csrf',csrf)"));
 assert(sb.includes('source.connect(limiter)'));
 assert(!sb.includes("mutate("));
});
test('soundboard plays each new live command once and ignores stale commands',()=>{
 const sb=fs.readFileSync(path.join(__dirname,'../assets/soundboard.js'),'utf8');
 const source=sb.slice(sb.indexOf('function acceptEvent(event)'),sb.indexOf('function applyResult(result)'));
 const heard=[];let stopped=0;
 const run=new Function('playLocal','stopCustom','isId','let lastSeq=null,sound=true;'+source+'return {acceptEvent,setSound:v=>{sound=v}};')(id=>heard.push(id),()=>stopped++,id=>/^[a-f0-9]{32}$/.test(id));
 const id='a'.repeat(32);
 const event=(seq,command='play',at=9999)=>({seq,command,clipId:id,serverNow:10000,at});
 run.acceptEvent(event(1));assert.equal(heard.length,0);
 run.acceptEvent(event(2));run.acceptEvent(event(2));assert.equal(heard.length,1);
 run.acceptEvent(event(3,'stop'));assert.equal(stopped,1);
 run.acceptEvent(event(4,'play',0));assert.equal(heard.length,1);assert.equal(stopped,2);
 run.setSound(false);run.acceptEvent(event(5));assert.equal(heard.length,1);assert.equal(stopped,3);
 run.setSound(true);run.acceptEvent(event(6));assert.equal(heard.length,2);
 run.acceptEvent(event(5));assert.equal(heard.length,2);
});
test('compact host styles expose all sound tiles and keep audience styling isolated',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../assets/showtime.css'),'utf8');
 const compact=css.slice(css.indexOf('/* Compact host workspace v2.'));
 assert(compact.includes('body.host .soundboard-panel .sb-grid'));
 assert(compact.includes('max-height:none;overflow:visible'));
 assert(compact.includes('body.host #app.host-live .host-grid'));
 assert(compact.includes('body.host .sb-upload-dialog::backdrop'));
 assert(!/overflow-y:\s*hidden/.test(compact));
 const render=js.slice(js.indexOf('function renderHost(s)'),js.indexOf('function renderDisplay(s)'));
 assert(render.includes('host-session-tools'));
 assert(render.includes('shareLinks(s)'));
 assert(!render.includes('Stage output'));
 assert(render.includes("app.classList.toggle('host-live',s.phase!=='setup')"));
});
test('lobby manages saved clips; game shows only playback controls',()=>{
 const sb=fs.readFileSync(path.join(__dirname,'../assets/soundboard.js'),'utf8');
 const source=sb.slice(sb.indexOf('    function renderList('),sb.indexOf('    function stopCustom()'));
 for(const role of ['lobby','host','display']){
  let dock={appendChild(el){this.child=el;el.parentNode=this;}},dialogCount=0;
  const make=tag=>({tagName:tag,innerHTML:'',setAttribute(){},addEventListener(){},querySelector(){return this.list||(this.list={innerHTML:''});}});
  const doc={createElement:make,body:{appendChild(el){if(el.tagName==='dialog')dialogCount++;}}};
  const app={querySelector(selector){assert.equal(selector,role==='lobby'?'#lobby-soundboard-dock':'#host-soundboard-dock');return dock;}};
  const clips=[{id:'a'.repeat(32),label:'Opening'},{id:'b'.repeat(32),label:'Clap'}];
  const run=new Function('document','app','esc','clips','updateControls','status','onClick','onUpload','role','let lobby=role==="lobby",manager=role!=="display",terminalError=false,panel=null,uploadDialog=null,busyBoard=false,statusText="",statusError=false,listSignature="";'+source+'return {mount,getPanel:()=>panel};')(doc,app,esc,clips,()=>{},()=>{},()=>{},()=>{},role);
  run.mount();
  const panel=run.getPanel();
  if(role==='display'){assert.equal(panel,null);assert.equal(dialogCount,0);continue;}
  assert(panel.innerHTML.includes('data-sb-stop'));
  assert(panel.list.innerHTML.includes('Opening'));
  assert(panel.list.innerHTML.includes('Clap'));
  assert.equal(panel.innerHTML.includes('data-sb-open-upload'),role==='lobby');
  assert.equal(panel.list.innerHTML.includes('data-sb-delete'),role==='lobby');
  assert.equal(dialogCount,role==='lobby'?1:0);
  assert.equal(panel.list.innerHTML.includes('sb-tile-playonly'),role==='host');
  run.mount();assert.equal(dialogCount,role==='lobby'?1:0);
 }
});
test('library management requests are distinct from game playback requests',()=>{
 const sb=fs.readFileSync(path.join(__dirname,'../assets/soundboard.js'),'utf8');
 const php=fs.readFileSync(path.join(__dirname,'../soundboard.php'),'utf8');
 assert(php.includes("$lobby?['upload','delete']:['play','stop']"));
 assert(php.includes("if(!$lobby&&empty($_SESSION['host'][$code]))"));
 assert(php.includes("hash_equals($csrf,$_POST['csrf'])"));
 assert(php.includes('sbKnownBrowserLibrary($pdo)'));
 assert(php.includes("$_COOKIE[SB_LIBRARY_COOKIE]"));
 assert(php.includes("'httponly'=>true"));
 assert(php.includes("sbRememberLibrary($recover||$known===null?$room['library_id']:$known)"));
 assert(sb.includes("if(!lobby)acceptEvent(result.event)"));
 assert(js.includes("window.feudSoundboard?.isBusy?.()"));
});
test('new setup shows three scoring questions and one reserve, not Fast Money',()=>{
 const setupSrc=js.slice(js.indexOf('function setup(s)'),js.indexOf('function controls(s)'));
 const render=new Function('esc',setupSrc+'\nreturn setup;')(esc);
 const q={question:'Question',answers:[{text:'Answer',points:100}]};
 const h=render({mode:'three_round',names:['Alpha','Beta'],rounds:[q,q,q,q],fastQuestions:[],settings:{answerSeconds:10}});
 assert(h.includes('3 scoring questions'));
 assert(h.includes('Sudden Death'));
 assert(h.includes('all four selected questions'));
 assert(h.includes('value="10"'));
 assert.equal(count(h,/class="preview-question"/g),4);
 assert(!h.includes('Fast Money'));
 assert(!h.includes('name="target"'));
 assert(!h.includes('name="stealExtra"'));
});
test('new game results display overall winner even if the other team won the last round',()=>{
 const src=js.slice(js.indexOf('function button('),js.indexOf('function renderHost(s)'));
 const display=js.slice(js.indexOf('function renderDisplay(s)'),js.indexOf('function renderLobby()'));
 const app={innerHTML:''};
 const r=new Function('esc','app',src+'\n'+display+'\nreturn {renderDisplay,controls,roundLabel};')(esc,app);
 const result={...s,mode:'three_round',phase:'round_end',round:2,names:['Alpha','Beta'],winner:0,roundWinner:1,scores:[200,100],bank:100,multiplier:1,canUndo:true};
 r.renderDisplay(result);
 assert(app.innerHTML.includes('GAME WINNER</span><strong>Alpha</strong>'));
 assert(app.innerHTML.includes('200 TOTAL PTS'));
 assert(r.controls(result).includes('GAME WINNER: Alpha'));
 assert(!r.controls(result).includes('Go to Fast Money'));
 assert(!r.controls(result).includes('data-act="next"'));
 const tie={...result,winner:null,scores:[100,100]};
 r.renderDisplay(tie);
 assert(app.innerHTML.includes('TIED · SUDDEN DEATH NEXT'));
 assert(r.controls(tie).includes('Start Sudden Death'));
 assert(r.roundLabel({...tie,round:3}).includes('TOP ANSWER'));
 r.renderDisplay({...tie,round:3,winner:1,roundWinner:1,bank:0});
 assert(app.innerHTML.includes('WON TIE-BREAK'));
});
test('lobby offers presets and a custom 2–32 team count',()=>{
 const app={innerHTML:''};
 const lobby=js.slice(js.indexOf('function renderLobby()'),js.indexOf('let lastTimerDeadline'));
 new Function('app','connection',lobby+'\nrenderLobby();')(app,()=>{});
 for(const n of [2,4,6,8])assert(app.innerHTML.includes('<option value="'+n+'">'));
 assert(app.innerHTML.includes('value="custom"'));
 assert(app.innerHTML.includes('id="custom-team-wrap" hidden'));
 assert(app.innerHTML.includes('min="2" max="32"'));
 const source=js.slice(js.indexOf('function selectedTeamCount(form)'),js.indexOf('const lobbyTeamDrafts='));
 const choose=new Function(source+'return selectedTeamCount;')();
 for(let n=2;n<=32;n++)assert.equal(choose(new Map([['teamCount','custom'],['customCount',String(n)]])),n);
 for(const bad of ['1','33','2.5','','abc']){
  let failed=false;try{choose(new Map([['teamCount','custom'],['customCount',bad]]));}catch{failed=true;}
  assert(failed,'invalid custom team count accepted');
 }
 assert(js.includes("body.names=Array.from({length:count}"));
 assert(js.includes("data={names:Array.from({length:count}"));
});
test('knockout setup reserves only the actual match questions',()=>{
 const setupSrc=js.slice(js.indexOf('function setup(s)'),js.indexOf('function controls(s)'));
 const render=new Function('esc',setupSrc+'\nreturn setup;')(esc);
 const q={question:'Question',answers:[{text:'Answer',points:100}]};
 for(const size of [2,4]){
  const teams=['A','B','C','D'].slice(0,size);
  const h=render({mode:'knockout',names:teams.slice(0,2),teams,rounds:Array(size===4?3:1).fill(q),fastQuestions:[],settings:{answerSeconds:10}});
  assert.equal(count(h,/class="preview-question"/g),size===4?3:1);
  assert.equal(h.includes('name="team3"'),size===4);
  assert.equal(h.includes('Championship'),size===4);
  assert(!h.includes('Fast Money')&&!h.includes('Sudden Death')&&!h.includes('name="target"'));
 }
});
test('knockout semifinal advances winner and final shows champion',()=>{
 const src=js.slice(js.indexOf('function button('),js.indexOf('function renderHost(s)'));
 const display=js.slice(js.indexOf('function renderDisplay(s)'),js.indexOf('function renderLobby()'));
 const app={innerHTML:''};
 const r=new Function('esc','app',src+'\n'+display+'\nreturn {renderDisplay,controls,roundLabel,bracketSummary,score};')(esc,app);
 const result={...s,mode:'knockout',phase:'round_end',round:0,teams:['Alpha','Beta','Gamma','Delta'],names:['Alpha','Beta'],participants:[0,1],champion:null,winner:null,roundWinner:1,scores:[0,60],bank:60,multiplier:1,canUndo:true,matchResults:[{participants:[0,1],winner:1,scores:[0,60]}]};
 r.renderDisplay(result);
 assert(app.innerHTML.includes('ADVANCES TO FINAL</span><strong>Beta</strong>'));
 assert(r.controls(result).includes('Start Semifinal 2'));
 assert(r.bracketSummary(result).includes('Beta vs TBD'));
 const sf2={...result,round:1,names:['Gamma','Delta'],participants:[2,3],roundWinner:0,scores:[80,0],bank:80,matchResults:[...result.matchResults,{participants:[2,3],winner:2,scores:[80,0]}]};
 assert(r.controls(sf2).includes('Start Championship'));
 assert(r.bracketSummary(sf2).includes('Beta vs Gamma'));
 const final={...sf2,round:2,names:['Beta','Gamma'],participants:[1,2],champion:1,winner:0,roundWinner:0,scores:[45,0],bank:45,matchResults:[...sf2.matchResults,{participants:[1,2],winner:1,scores:[45,0]}]};
 r.renderDisplay(final);
 assert(app.innerHTML.includes('CHAMPION</span><strong>Beta</strong>'));
 assert(r.bracketSummary(final).includes('CHAMPION · Beta'));
 assert(!r.controls(final).includes('data-act="next"'));
 assert(r.score(final).includes('CHAMPIONSHIP'));
 const single={...final,teams:['A','B'],names:['A','B'],round:0,champion:0,winner:0,roundWinner:0};
 r.renderDisplay(single);
 assert(app.innerHTML.includes('MATCH WINNER</span><strong>A</strong>'));
 assert(!r.controls(single).includes('data-act="next"'));
});
test('six-team bracket displays byes, next stage and championship',()=>{
 const src=js.slice(js.indexOf('function button('),js.indexOf('function renderHost(s)'));
 const display=js.slice(js.indexOf('function renderDisplay(s)'),js.indexOf('function renderLobby()'));
 const app={innerHTML:''};
 const r=new Function('esc','app',src+'\n'+display+'\nreturn {renderDisplay,controls,bracketSummary,setup};')(esc,app);
 const teams=['A','B','C','D','E','F'];
 const matches=[
  {label:'QUARTERFINAL 1',stage:'QUARTERFINAL',sources:[{team:2},{team:3}]},
  {label:'QUARTERFINAL 2',stage:'QUARTERFINAL',sources:[{team:4},{team:5}]},
  {label:'SEMIFINAL 1',stage:'SEMIFINAL',sources:[{team:0},{winner:0}]},
  {label:'SEMIFINAL 2',stage:'SEMIFINAL',sources:[{team:1},{winner:1}]},
  {label:'CHAMPIONSHIP',stage:'CHAMPIONSHIP',sources:[{winner:2},{winner:3}]}
 ];
 const q={question:'Question',answers:[{text:'Answer',points:100}]};
 const g={...s,mode:'knockout',phase:'round_end',round:0,teams,names:['C','D'],participants:[2,3],champion:null,winner:null,roundWinner:0,scores:[60,0],bank:60,matchResults:[{winner:2,scores:[60,0]}],bracket:{matches,byes:[0,1]},rounds:Array(5).fill(q),fastQuestions:[],settings:{answerSeconds:10}};
 r.renderDisplay(g);
 assert(app.innerHTML.includes('ADVANCES TO SEMIFINAL</span><strong>C</strong>'));
 assert(r.controls(g).includes('Start Quarterfinal 2'));
 const bracket=r.bracketSummary(g);
 assert(bracket.includes('FIRST STAGE BYES · RANDOM DRAW'));
 assert(bracket.includes('A, B'));
 assert(bracket.includes('1/5 finished'));
 assert(bracket.includes('A vs C'));
 const setup=r.setup(g);
 assert.equal(count(setup,/class="preview-question"/g),5);
 assert(setup.includes('name="team5"'));
 assert(setup.includes('5 matches'));
 assert(setup.includes('all 5 match questions'));
});
test('reset game is shown only after the complete match or tournament',()=>{
 const src=js.slice(js.indexOf('function button('),js.indexOf('function renderHost(s)'));
 const r=new Function('esc',src+'\nreturn {controls,completedRunsSummary};')(esc);
 const final={...s,mode:'knockout',phase:'round_end',teams:['Alpha','Beta','Gamma','Delta'],names:['Alpha','Gamma'],round:2,champion:0,winner:0,roundWinner:0,scores:[75,0],matchResults:[],canUndo:true};
 const complete=r.controls(final);
 assert(complete.includes('data-act="reset_game"'));
 assert(complete.includes('Reset Game'));
 assert(!complete.includes('data-reset-history'));
 const semi={...final,round:0,champion:null,winner:null};
 assert(!r.controls(semi).includes('data-act="reset_game"'));
 assert(!r.controls({...final,phase:'play',champion:null,winner:null}).includes('data-act="reset_game"'));
 assert(r.controls({...final,mode:'legacy',phase:'complete'}).includes('data-act="reset_game"'));
 const previous=r.completedRunsSummary({completedRuns:[{run:1,teams:['A','B','C','D'],winner:2,finalScores:[0,75],matchResults:[{participants:[0,2],scores:[0,75]}]}]});
 assert(previous.includes('C wins')&&previous.includes('A 0 · C 75'));
 assert(js.includes("mutate('reset_game',{confirm:'RESET_GAME'})"));
 assert(js.includes("if(busy||view!=='lobby')return;"));
 assert(js.includes("prior.runNumber??1"));
});
console.log('All '+n+' UI checks passed.');
