'use strict';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const view=['host','display','buzzer'].includes(params.get('view'))?params.get('view'):'lobby';
const code=(params.get('code')||'').toUpperCase();
const team=params.get('team')==='1'?1:0;
const token=params.get('token')||'';
const app=$('app');
document.body.classList.add(view === 'lobby' ? 'page-lobby' : view);
let state=null,clockOffset=0,busy=false,online=false,lastRevision=-1,toastTimer=null,audio=null,sound=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=encodeURIComponent;
const gameURL=(role,more={})=>{const u=new URL('index.php',location.href);u.search=new URLSearchParams({view:role,code,...more}).toString();return u.href;};
const formValue=(form,name)=>new FormData(form).get(name);
function toast(msg,error=false){const el=$('toast');el.textContent=msg;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4000);}
function connection(ok,label){online=ok;const el=$('connection');el.textContent=label||(ok?'● Live':'● Reconnecting');el.className='connection '+(ok?'online':'offline');}
async function api(action,data={}){
    const u=new URL('api.php',location.href);
    let opt={cache:'no-store',credentials:'same-origin'};
    if(action==='state'){u.search=new URLSearchParams({code,view:view==='host'?'host':'public'}).toString();}
    else{opt={...opt,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code,...data})};}
    const res=await fetch(u,opt);
    let result;try{result=await res.json();}catch{throw new Error('Server did not return JSON. Check PHP deployment.');}
    if(!res.ok||result.error){const error=new Error(result.error||'Request failed.');error.status=res.status;throw error;}
    return result;
}
function tone(freq,offset,duration,type='sine',volume=.12){
    if(!sound||!audio||audio.state!=='running')return;
    const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+offset;
    o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration+.02);
}
function effect(name){
    if(!sound)return;
    if(name==='wrong'||name==='strike3'){for(let i=0;i<(name==='strike3'?3:1);i++)tone(110,i*.18,.15,'sawtooth',.08);}
    else if(name==='buzz'){tone(450,0,.16,'square',.05);}
    else if(name==='correct'||name==='top'||name==='control'){tone(660,0,.17);tone(880,.13,.25);}
    else if(['round_win','winner','jackpot','fast_result'].includes(name)){[523,659,784,1047].forEach((f,i)=>tone(f,i*.1,.32,'triangle'));}
    else if(name==='round'||name==='fast_start'){tone(330,0,.12);tone(440,.12,.2);}
    else if(name==='time'){tone(330,0,.2,'square',.04);tone(220,.2,.3,'square',.04);}
}
$('sound').addEventListener('click',async()=>{
    if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC){toast('Audio is unsupported in this browser.',true);return;}audio=new AC();}
    try{await audio.resume();sound=!sound;$('sound').textContent='Sound: '+(sound?'On':'Off');if(sound)effect('correct');}catch{toast('Sound could not be enabled.',true);}
});
$('fullscreen').addEventListener('click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('Use browser fullscreen mode.');}
    catch{toast('Fullscreen is unavailable on this device.',true);}
});
function button(label,act,cls='',extra=''){return '<button type="button" class="'+cls+'" data-act="'+act+'" '+extra+'>'+esc(label)+'</button>';}
function phaseText(s){
    const n=i=>s.names[i]||'Team';
    switch(s.phase){
        case 'setup':return 'Waiting for the host to start';
        case 'faceoff':return s.faceTurn===null?'Face-off · Buzz when ready':n(s.faceTurn)+' · Give your answer';
        case 'choose':return n(s.control)+' wins the face-off · Play or Pass?';
        case 'play':return n(s.playing)+' is playing';
        case 'steal':return n(1-s.playing)+' has one chance to steal!';
        case 'round_end':return n(s.roundWinner)+' wins the round';
        case 'fast_ready1':return n(s.winner)+' wins the main game · Fast Money';
        case 'fast1':return 'Fast Money · Player 1';
        case 'fast_ready2':return 'Player 1 finished · Bring in Player 2';
        case 'fast2':return 'Fast Money · Player 2';
        case 'complete':return s.fastScores[0]+s.fastScores[1]>=s.settings.fastTarget?'Grand prize winner!':'Fast Money complete';
        default:return '';
    }
}
function timerMarkup(){return '<span class="timer" id="timer" aria-label="Remaining time">—</span>';}
function score(s){
    const active=s.phase==='faceoff'?s.faceTurn:s.phase==='choose'?s.control:s.phase==='steal'?1-s.playing:s.phase==='play'?s.playing:s.roundWinner;
    return '<div class="scoreboard">'+[0,1].map((i)=>'<div class="score team'+i+(active===i?' active':'')+'"><div class="team-name">'+esc(s.names[i])+'</div><div class="number">'+s.scores[i]+'</div><small>TOTAL POINTS</small></div>').join('<div class="bank"><small>ROUND BANK</small><div class="number">'+s.bank+'</div><small>×'+s.multiplier+'</small></div>')+'</div>';
}
function roundLabel(s){return s.round===4?'SUDDEN DEATH':'ROUND '+(s.round+1)+' · '+['SINGLE','SINGLE','DOUBLE','TRIPLE'][s.round];}
function answerBoard(s,host=false){
    const visible=host||s.phase!=='setup';
    const answers=s.answers.map((a,i)=>{
        const shown=host||a.shown;
        const text=shown?esc(a.text):'•••••';
        const inner='<span class="rank">'+(i+1)+'</span><span class="answer-text">'+text+'</span><span class="points">'+(shown?a.points:'—')+'</span>';
        const cls='answer '+(host?'host-answer ':'')+(a.revealed?'revealed':a.shown?'unearned':'hidden');
        if(host){
            const valid=(s.phase==='play'||s.phase==='steal'||(s.phase==='faceoff'&&s.faceTurn!==null))&&!a.revealed;
            return '<button type="button" class="'+cls+'" data-act="answer" data-index="'+i+'" '+(valid?'':'disabled')+'>'+inner+'</button>';
        }
        return '<div class="'+cls+'">'+inner+'</div>';
    }).join('');
    return '<section class="card"><div class="roundbar"><span class="tag">'+esc(roundLabel(s))+'</span>'+timerMarkup()+'</div><div class="question">'+(visible?esc(s.question):'Get ready to play!')+'</div><div class="'+(host?'host-answers':'answers')+'">'+(visible?answers:'')+'</div><div class="strikes" aria-label="'+s.strikes+' strikes">'+[0,1,2].map(i=>'<span class="strike '+(i<s.strikes?'on':'')+'">✕</span>').join('')+'</div><div class="status-line">'+esc(phaseText(s))+'</div></section>';
}
function fastBoard(s,host=false){
    const sum=s.fastScores[0]+s.fastScores[1],target=s.settings.fastTarget;
    const rows=s.fastRows.map((row,i)=>{
        const cells=row.players.map(p=>'<div class="fast-cell"><span>'+esc(p.visible?(p.text||'Pass'):'—')+'</span><strong>'+(p.visible?p.points:'—')+'</strong></div>').join('');
        return '<div class="fast-row"><div class="fq">'+(i+1)+'. '+esc(host||s.fastVisible[0]?row.question:'Question '+(i+1))+'</div>'+cells+'</div>';
    }).join('');
    return '<section class="card"><div class="roundbar"><span class="tag">FAST MONEY · TARGET '+target+'</span>'+timerMarkup()+'</div><div class="question">'+esc(s.names[s.winner])+' · Fast Money</div><div class="status-line">'+esc(phaseText(s))+'</div><div class="fast-row"><div class="fq">QUESTION</div><strong>PLAYER 1</strong><strong>PLAYER 2</strong></div><div class="fast-rows">'+rows+'</div><div class="fast-summary">'+[s.fastScores[0],s.fastScores[1],sum].map((v,i)=>'<div class="score"><small>'+['PLAYER 1','PLAYER 2','COMBINED'][i]+'</small><div class="number">'+v+(i===2?' / '+target:'')+'</div></div>').join('')+'</div>'+(s.phase==='complete'?'<div class="big-message">'+(sum>=target?'GRAND PRIZE WINNER!':'THANK YOU FOR PLAYING!')+'</div>':'')+'</section>';
}
function shareLinks(s){
    const links=[['LED wall / audience',gameURL('display')],['Buzzer · '+s.names[0],gameURL('buzzer',{team:0,token:s.tokens[0]})],['Buzzer · '+s.names[1],gameURL('buzzer',{team:1,token:s.tokens[1]})]];
    return '<div class="links">'+links.map(([label,url])=>'<div class="link-row"><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a><a class="tag" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open ↗</a><button class="ghost tiny" type="button" data-copy="'+esc(url)+'">Copy</button></div>').join('')+'</div>';
}
function setup(s){
    const field=(key,label,min,max)=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" required name="'+key+'" value="'+s.settings[key]+'"></label>';
    return '<section class="card"><div class="eyebrow">01 / Game setup</div><h2>Customize your game</h2><form id="configure"><div class="form-grid"><label>Team A<input required maxlength="80" name="team0" value="'+esc(s.names[0])+'"></label><label>Team B<input required maxlength="80" name="team1" value="'+esc(s.names[1])+'"></label></div><div class="settings">'+field('target','Winning score',100,500)+field('answerSeconds','Answer seconds',3,60)+field('stealSeconds','Steal seconds',5,60)+field('fast1Seconds','Fast Money P1 seconds',10,120)+field('fast2Seconds','Fast Money P2 seconds',10,120)+field('fastTarget','Fast Money target',50,400)+'</div><label class="check"><input type="checkbox" name="stealExtra" '+(s.settings.stealExtra?'checked':'')+'> Include the successful steal answer in the bank</label><div class="notice"><strong>Question editor.</strong> Sample survey points are fictional. Keep exactly 5 regular questions (four rounds + sudden death) and 5 Fast Money questions. Enter answers as text and points; each question totals at most 100. Highest points are automatically ranked first.</div><label>Regular rounds / JSON<textarea name="rounds" rows="13" required spellcheck="false">'+esc(JSON.stringify(s.rounds,null,2))+'</textarea></label><label>Fast Money / JSON<textarea name="fastQuestions" rows="13" required spellcheck="false">'+esc(JSON.stringify(s.fastQuestions,null,2))+'</textarea></label><div class="actions"><button type="submit">Save configuration</button><button type="submit" name="start" value="1" class="gold">Save &amp; start game</button></div></form></section>';
}
function controls(s){
    let html='';
    switch(s.phase){
        case 'faceoff':
            if(s.faceTurn===null)html='<p class="muted">Wait for a mobile buzzer, or select the first player manually.</p><div class="actions">'+button(s.names[0],'manual_buzz','', 'data-team="0"')+button(s.names[1],'manual_buzz','danger','data-team="1"')+'</div>';
            else html='<div class="notice"><strong>'+esc(s.names[s.faceTurn])+'</strong> is answering. Select the correct answer from the board or mark wrong.</div><div class="actions">'+button('Wrong / Time expired','wrong','danger')+'</div>';
            break;
        case 'choose':html='<p>'+esc(s.names[s.control])+' controls the board.</p><div class="actions">'+button('Play','choose','success','data-choice="play"')+button('Pass','choose','ghost','data-choice="pass"')+'</div>';break;
        case 'play':html='<p>Click a correct answer on the private answer board or mark a strike.</p><div class="actions">'+button('✕ Wrong / Time expired','wrong','danger')+'</div>';break;
        case 'steal':html='<p>'+esc(s.names[1-s.playing])+' gets one final answer. Click an unrevealed answer for a successful steal.</p><div class="actions">'+button('Failed steal / Time expired','wrong','danger')+'</div>';break;
        case 'round_end':html='<div class="notice"><strong>'+esc(s.names[s.roundWinner])+'</strong> earns '+s.bank+' points.</div><div class="actions">'+button(s.winner!==null?'Go to Fast Money':s.round===3?'Start Sudden Death':'Next round','next','gold')+'</div>';break;
        case 'fast_ready1':case 'fast_ready2':html='<p>'+(s.phase==='fast_ready1'?'Keep Player 2 isolated.':'Bring Player 2 in. Repeated answers are not accepted.')+'</p><div class="actions">'+button('Start Player '+(s.phase==='fast_ready1'?'1':'2'),'fast_start','gold')+'</div>';break;
        case 'fast1':case 'fast2':{
            const p=s.phase==='fast1'?0:1;
            html='<p>Ask the questions in order. Choose the matching survey answer (or Pass / No match). Scores are revealed when the player is finished.</p><div class="stack">'+s.fastQuestions.map((q,i)=>'<label>'+esc((i+1)+'. '+q.question)+'<select data-fast-q="'+i+'"><option value="">Pass / No match</option>'+q.answers.map((a,j)=>'<option value="'+j+'" '+(s.fastPicks[p][i]===j?'selected':'')+' '+(p===1&&s.fastPicks[0][i]===j?'disabled':'')+'>'+esc(a.text)+' · '+a.points+(p===1&&s.fastPicks[0][i]===j?' (duplicate)':'')+'</option>').join('')+'</select></label>').join('')+'</div><div class="actions">'+button('Finish & reveal Player '+(p+1),'fast_finish','gold')+'</div><div class="notice">Host adjudicates the time limit; answer entries remain available after timeout so the host can record answers already given.</div>';
            break;}
        case 'complete':html='<div class="notice">Game complete. The results are saved. Create another game in the lobby.</div><a href="index.php">Return to lobby ↗</a>';break;
    }
    const hasTimer=['faceoff','play','steal'].includes(s.phase)&&!(s.phase==='faceoff'&&s.faceTurn===null);
    if(hasTimer)html+='<div class="actions">'+button('Restart timer','timer','ghost')+button('Stop timer','timer','ghost','data-stop="1"')+'</div>';
    return '<section class="card host-controls"><div class="eyebrow">Live controls</div><h2>'+esc(phaseText(s))+'</h2>'+html+'<div class="actions">'+button('↶ Undo last host action','undo','ghost',s.canUndo?'':'disabled')+'</div><div class="host-tips">Keyboard: 1–8 reveal an answer · X marks wrong. Host decides synonyms, expired answers and disputed calls.</div></section>';
}
function isFast(s){return s.phase.startsWith('fast')||s.phase==='complete';}
function renderHost(s){
    app.innerHTML='<div class="roundbar"><div><span class="eyebrow">Private host console</span><h2>Game '+esc(code)+'</h2></div><a href="index.php">Lobby ↗</a></div>'+score(s)+'<div class="host-grid"><div class="stack">'+(s.phase==='setup'?setup(s):isFast(s)?fastBoard(s,true):answerBoard(s,true))+'</div><aside class="sidebar stack"><section class="card"><div class="eyebrow">Device links</div><h2>Connect your screens</h2>'+shareLinks(s)+'<p class="host-tips">Open display on the TV; send each team only its own mobile buzzer link. Activate sound on the display.</p></section>'+(s.phase==='setup'?'<section class="card"><h2>Ready to play?</h2><p class="muted">Use Save &amp; start game to begin with the selected settings. The public display will update automatically.</p></section>':controls(s))+'</aside></div>';
}
function renderDisplay(s){
    app.innerHTML='<div class="display-layout">'+score(s)+(isFast(s)?fastBoard(s):answerBoard(s))+(s.phase==='round_end'?'<div class="big-message">'+esc(s.names[s.roundWinner])+' WINS '+s.bank+' POINTS'+(s.winner!==null?' · GAME WINNER':'')+'</div>':'')+'</div>';
}
function renderBuzzer(s){
    const enabled=s.phase==='faceoff'&&s.buzz===null&&s.faceTurn===null&&token;
    let msg=enabled?'READY — TAP TO BUZZ':s.phase==='faceoff'&&s.buzz===team?'YOU BUZZED FIRST!':s.phase==='faceoff'&&s.buzz!==null?esc(s.names[s.buzz])+' buzzed first':'Wait for the next face-off';
    if(!token)msg='Invalid team link. Ask the host for your link.';
    app.innerHTML='<div class="buzzer-shell"><section class="card"><span class="eyebrow">Team buzzer · Game '+esc(code)+'</span><h1>'+esc(s.names[team])+'</h1>'+score(s)+'<div class="question">'+esc(s.phase==='setup'?'Game not started':s.question)+'</div><div class="buzzer-status">'+msg+'</div><button type="button" class="buzzer-button '+(team===0?'blue':'')+'" data-act="buzz" '+(enabled?'':'disabled')+'>BUZZ!</button><p class="muted">'+esc(phaseText(s))+'</p>'+timerMarkup()+'</section><div class="notice">Keep this screen open. The first valid buzzer request received by the server locks both buttons. Network latency may affect timing.</div></div>';
}
function renderLobby(){
    connection(true,'Game lobby');
    app.innerHTML='<div class="lobby"><section class="hero"><div class="eyebrow">Live event edition</div><h1>Family <span>Feud.</span></h1><p class="muted">Two teams. One survey. A room full of energy. Create a live game, control the board privately and connect the audience screen and team buzzers.</p><div class="actions"><span class="tag">2 TEAMS</span><span class="tag">LIVE BUZZERS</span><span class="tag">FAST MONEY</span></div></section><div class="card"><div class="eyebrow">New session</div><h2>Create a game</h2><form id="create"><div class="form-grid"><label>Team A<input name="team0" maxlength="80" value="Team A" required></label><label>Team B<input name="team1" maxlength="80" value="Team B" required></label></div><label>Administrator password<input type="password" name="password" required autocomplete="current-password"></label><button type="submit" class="gold">Create game</button></form><hr><h2>Resume a game</h2><form id="recover"><label>Game code<input name="gameCode" required maxlength="10" pattern="[A-Fa-f0-9]{10}" placeholder="10-character code"></label><label>Administrator password<input type="password" name="password" required autocomplete="current-password"></label><button type="submit" class="ghost">Recover host session</button></form><hr><h2>Watch a game</h2><form id="watch"><label>Game code<input name="gameCode" maxlength="10" required pattern="[A-Fa-f0-9]{10}"></label><button type="submit" class="ghost">Open audience display</button></form></div></div>';
}
let expiredRevision=-1;
function tick(){
    const el=$('timer');if(!el||!state)return;
    if(state.deadline===null){el.textContent='—';el.classList.remove('expired');return;}
    const seconds=Math.max(0,Math.ceil((state.deadline-(Date.now()+clockOffset))/1000));
    el.textContent=seconds+'s';el.classList.toggle('expired',seconds===0);
    if(seconds===0&&expiredRevision!==state.revision){expiredRevision=state.revision;effect('time');}
}
function apply(next){
    if(next.revision<lastRevision)return;
    clockOffset=next.serverNow-Date.now();state=next;
    if(next.revision!==lastRevision){
        const previous=lastRevision;lastRevision=next.revision;expiredRevision=-1;
        if(previous!==-1)effect(next.event);
        if(view==='host')renderHost(next);else if(view==='display')renderDisplay(next);else if(view==='buzzer')renderBuzzer(next);
    }
    tick();
}
let pollRunning=false;
async function refresh(){
    if(busy||pollRunning)return;
    pollRunning=true;
    try{const next=await api('state');connection(true);apply(next);}
    catch(e){connection(false);if(!state){app.innerHTML='<section class="card"><h2>Unable to open game</h2><p>'+esc(e.message)+'</p><a href="index.php">Return to lobby ↗</a></section>';}}
    finally{pollRunning=false;}
}
async function mutate(action,data={}){
    if(busy||!state)return false;
    busy=true;
    try{
        const next=await api(action,{...data,revision:state.revision});
        connection(true);apply(next);return true;
    }catch(e){toast(e.message,true);return false;}
    finally{busy=false;refresh();}
}
document.addEventListener('click',async e=>{
    const copy=e.target.closest('[data-copy]');
    if(copy){try{await navigator.clipboard.writeText(copy.dataset.copy);toast('Link copied.');}catch{window.prompt('Copy this link:',copy.dataset.copy);}return;}
    const btn=e.target.closest('button[data-act]');if(!btn||btn.disabled)return;
    const act=btn.dataset.act,data={};
    if(act==='answer')data.index=Number(btn.dataset.index);
    if(act==='manual_buzz')data.team=Number(btn.dataset.team);
    if(act==='choose')data.choice=btn.dataset.choice;
    if(act==='timer')data.stop=btn.dataset.stop==='1';
    if(act==='buzz'){data.team=team;data.token=token;if(!online){toast('Disconnected. Wait for live connection.',true);return;}}
    await mutate(act,data);
});
document.addEventListener('change',e=>{
    const el=e.target.closest('select[data-fast-q]');
    if(el)mutate('fast_pick',{q:Number(el.dataset.fastQ),pick:el.value===''?null:Number(el.value)}).then(ok=>{if(!ok&&state)renderHost(state);});
});
document.addEventListener('keydown',e=>{
    if(view!=='host'||!state||e.repeat||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName))return;
    if(/^[1-8]$/.test(e.key)){const b=app.querySelector('[data-act="answer"][data-index="'+(Number(e.key)-1)+'"]');if(b&&!b.disabled){e.preventDefault();b.click();}}
    else if(e.key.toLowerCase()==='x'){const b=app.querySelector('[data-act="wrong"]');if(b&&!b.disabled){e.preventDefault();b.click();}}
});
document.addEventListener('submit',async e=>{
    const f=e.target;if(!['create','recover','watch','configure'].includes(f.id))return;
    e.preventDefault();if(busy)return;
    if(f.id==='watch'){location.href='index.php?'+new URLSearchParams({view:'display',code:String(formValue(f,'gameCode')).toUpperCase()});return;}
    if(f.id==='configure'){
        const start=e.submitter?.name==='start';
        let data;try{
            const fd=new FormData(f),settings={};
            for(const k of ['target','answerSeconds','stealSeconds','fast1Seconds','fast2Seconds','fastTarget'])settings[k]=Number(fd.get(k));
            settings.stealExtra=fd.has('stealExtra');
            data={names:[fd.get('team0'),fd.get('team1')],rounds:JSON.parse(fd.get('rounds')),fastQuestions:JSON.parse(fd.get('fastQuestions')),settings};
        }catch{toast('Invalid JSON in the question editor. Check brackets, commas and quotes.',true);return;}
        if(await mutate('configure',data)){if(start)await mutate('start');else toast('Configuration saved.');}return;
    }
    busy=true;try{
        const fd=new FormData(f);
        const body={password:fd.get('password')};
        if(f.id==='create')body.names=[fd.get('team0'),fd.get('team1')];
        else body.code=String(fd.get('gameCode')).toUpperCase();
        const result=await api(f.id,body);
        location.href='index.php?'+new URLSearchParams({view:'host',code:result.code});
    }catch(err){toast(err.message,true);}finally{busy=false;}
});
if(view==='lobby')renderLobby();else if(!/^[A-F0-9]{10}$/.test(code)){
    connection(false,'Invalid game');app.innerHTML='<section class="card"><h2>Invalid game code</h2><a href="index.php">Return to lobby ↗</a></section>';
}else{refresh();setInterval(refresh,650);setInterval(tick,150);}
