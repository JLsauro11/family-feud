'use strict';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const legacyBuzzer=params.get('view')==='buzzer';
const view=legacyBuzzer?'display':['host','display'].includes(params.get('view'))?params.get('view'):'lobby';
const code=(params.get('code')||'').toUpperCase();
if(legacyBuzzer){const clean=new URL(location.href);clean.search=new URLSearchParams({view:'display',code}).toString();history.replaceState(null,'',clean);}
const app=$('app');
document.body.classList.add(view === 'lobby' ? 'page-lobby' : view);
let state=null,clockOffset=0,busy=false,online=false,lastRevision=-1,toastTimer=null,audio=null,sound=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=encodeURIComponent;
const gameURL=(role,more={})=>{const u=new URL('index.php',location.href);u.search=new URLSearchParams({view:role,code,...more}).toString();return u.href;};
const formValue=(form,name)=>new FormData(form).get(name);
function toast(msg,error=false){const el=$('toast');el.textContent=msg;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4000);}
function connection(ok,label){online=ok;const el=$('connection');el.textContent=label||(ok?'● Live':'● Reconnecting');el.className='connection '+(ok?'online':'offline');syncControls();}
function syncControls(){
    const locked=busy||(view==='host'&&!online)||(view==='lobby'&&window.feudSoundboard?.isBusy?.());
    app.setAttribute('aria-busy',String(busy));
    app.querySelectorAll('button[data-act],select[data-fast-q],#configure input,#configure textarea,#configure button,#create button,#recover button,button[data-reset-history]').forEach(el=>{
        if(locked&&!el.disabled){el.disabled=true;el.dataset.requestLocked='1';}
        else if(!locked&&el.dataset.requestLocked==='1'){el.disabled=false;delete el.dataset.requestLocked;}
    });
}
async function api(action,data={}){
    const u=new URL('api.php',location.href);
    let opt={cache:'no-store',credentials:'same-origin'};
    if(action==='state'){u.search=new URLSearchParams({code,view:view==='host'?'host':'public'}).toString();}
    else{opt={...opt,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code,...data})};}
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),action==='state'?8000:12000);
    try{
        const res=await fetch(u,{...opt,signal:controller.signal});
        let result;try{result=await res.json();}catch(e){if(controller.signal.aborted)throw e;const error=new Error('Server did not return JSON. Check PHP deployment.');error.status=res.status;throw error;}
        if(!result||typeof result!=='object'||Array.isArray(result))throw new Error('Invalid server response.');
        if(!res.ok||result.error){const error=new Error(result.error||'Request failed.');error.status=res.status;throw error;}
        if(action==='reset_history'&&(result.reset!==true||!Number.isInteger(result.cleared)||result.cleared<0))throw new Error('Invalid history reset response.');
        if(action!=='create'&&action!=='recover'&&action!=='reset_history'&&(!Number.isInteger(result.revision)||!Array.isArray(result.answers)||!Array.isArray(result.scores)||!Array.isArray(result.names)||!Number.isFinite(result.serverNow)))throw new Error('Incomplete game state. Reconnect to the server.');
        return result;
    }catch(e){
        if(controller.signal.aborted)throw new Error(action==='state'?'Connection timed out. Reconnecting…':'Request timed out. It may already be saved; reconnecting before another action.');
        throw e;
    }finally{clearTimeout(timeout);}
}
let master=null,limiter=null,volume=.9;
const audioBuffers=new Map();
let answerSource=null,answerAudioReady=null;
const answerSample=name=>name==='top'||name==='correct'?'correct':name==='wrong'||name==='strike3'?'wrong':null;
const soundNames=JSON.parse(app.dataset.sounds||'[]');
let lastCountdown=-1,lastCountdownRevision=-1;
const savedVolume=()=>{try{const v=localStorage.getItem('rs8-feud-volume');return v===null?90:Math.min(100,Math.max(0,Number(v)||0));}catch{return 90;}};
$('volume').value=savedVolume();
volume=Number($('volume').value)/100;
$('volume-value').textContent=Math.round(volume*100)+'%';
$('volume').addEventListener('input',()=>{
    volume=Number($('volume').value)/100;$('volume-value').textContent=Math.round(volume*100)+'%';
    if(master)master.gain.setTargetAtTime(volume,audio.currentTime,.025);
    try{localStorage.setItem('rs8-feud-volume',String(Math.round(volume*100)));}catch{}
});
function initAudio(){
    if(audio)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)throw new Error('Audio is unsupported in this browser.');
    audio=new AC();
    master=audio.createGain();master.gain.value=volume;
    limiter=audio.createDynamicsCompressor();
    limiter.threshold.value=-8;limiter.knee.value=8;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.16;
    limiter.connect(master);master.connect(audio.destination);
    const loads=new Map();
    // Try the two answer files even on a cached page where the server's file list is stale.
    for(const name of new Set([...soundNames,'correct','wrong'])){
        const load=fetch('assets/sounds/'+encodeURIComponent(name)+'.mp3',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();}).then(b=>audio.decodeAudioData(b)).then(b=>audioBuffers.set(name,b)).catch(()=>{});
        loads.set(name,load);
    }
    answerAudioReady=Promise.all([loads.get('correct'),loads.get('wrong')]);
}
function tone(freq,offset,duration,type='sine',peak=.32,endFreq=null){
    if(!sound||!audio||audio.state!=='running')return;
    const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+offset;
    o.type=type;o.frequency.setValueAtTime(freq,t);
    if(endFreq)o.frequency.exponentialRampToValueAtTime(endFreq,t+duration);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g);g.connect(limiter);o.start(t);o.stop(t+duration+.015);
    o.onended=()=>{o.disconnect();g.disconnect();};
}
function hit(offset=0){tone(135,offset,.22,'sawtooth',.42,78);tone(220,offset,.19,'square',.13,120);tone(58,offset,.20,'sine',.48,45);}
function bell(freq=900,offset=0){tone(freq,offset,.34,'sine',.43);tone(freq*2.01,offset,.24,'sine',.16);tone(freq*3.02,offset,.10,'triangle',.07);}
function fanfare(big=false){const notes=big?[392,523,659,784,1047]:[440,587,740,880];notes.forEach((f,i)=>{tone(f,i*.12,.34,'triangle',.30);tone(f/2,i*.12,.30,'sine',.18);});tone(big?131:147,.02,.46,'sine',.35);}
function stopAnswerSound(){
    const source=answerSource;answerSource=null;
    if(source){try{source.stop();}catch{}}
}
function effect(name){
    if(!sound||!audio||audio.state!=='running'||name==='none'||name==='undo')return 0;
    const sample=answerSample(name);
    if(sample)stopAnswerSound();
    const buffer=(sample&&audioBuffers.get(sample))||audioBuffers.get(name);
    if(buffer){
        const source=audio.createBufferSource();source.buffer=buffer;source.connect(limiter);
        if(sample)answerSource=source;
        source.onended=()=>{if(answerSource===source)answerSource=null;source.disconnect();};
        source.start();
        return Math.ceil(buffer.duration*1000);
    }
    switch(name){
        case 'wrong':hit();break;
        case 'strike3':hit();hit(.32);hit(.64);break;
        case 'buzz':tone(620,0,.20,'square',.19,290);tone(155,0,.20,'sine',.33);break;
        case 'review_reveal':bell(760);break;
        case 'correct':bell(860);bell(1180,.09);break;
        case 'top':bell(760);bell(1020,.08);bell(1520,.17);tone(196,0,.3,'triangle',.21);break;
        case 'control':bell(1000);break;
        case 'round_win':case 'fast_result':fanfare();break;
        case 'winner':case 'jackpot':fanfare(true);break;
        case 'round':tone(196,0,.22,'triangle',.30);tone(392,.10,.23,'triangle',.25);tone(587,.22,.30,'triangle',.23);break;
        case 'fast_start':tone(196,0,.22,'triangle',.30);tone(294,.11,.22,'triangle',.25);tone(440,.22,.25,'triangle',.25);break;
        case 'steal':tone(220,0,.24,'triangle',.30,165);tone(330,.17,.35,'triangle',.25,240);break;
        case 'countdown':tone(700,0,.09,'sine',.22);break;
        case 'time':tone(330,0,.22,'square',.13,220);tone(165,.18,.35,'sawtooth',.20,110);break;
    }
    return 0;
}
function roundWinSoundAfter(delay,revision){
    setTimeout(()=>{if(sound&&state?.revision===revision&&state.phase==='round_end')effect((state.mode==='three_round'||state.mode==='knockout')&&state.winner!==null?'winner':'round_win');},delay);
}
$('sound').addEventListener('click',async()=>{
    const button=$('sound');button.disabled=true;
    try{
        if(sound){sound=false;stopAnswerSound();}
        else{
            initAudio();await audio.resume();
            // Preload before the first answer so the selected MP3 takes priority.
            await Promise.race([answerAudioReady||Promise.resolve(),new Promise(resolve=>setTimeout(resolve,3500))]);
            sound=true;
            if(!audioBuffers.has('correct')||!audioBuffers.has('wrong'))toast('Custom answer MP3 missing or not loaded. Built-in sounds remain available.',true);
        }
        button.textContent='Sound: '+(sound?'On':'Off');
        button.setAttribute('aria-pressed',String(sound));
        window.feudSoundboard?.onSoundChange(sound);
    }catch(e){toast(e.message||'Sound could not be enabled.',true);}
    finally{button.disabled=false;}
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
        case 'faceoff':return (s.mode==='three_round'&&s.round===3?'Tie-break · Top answer only · ':'')+(s.faceTurn===null?'Face-off · External buzzer ready':n(s.faceTurn)+' · Give your answer');
        case 'choose':return n(s.control)+' wins the face-off · Play or Pass?';
        case 'play':return n(s.playing)+' is playing';
        case 'steal':return n(1-s.playing)+' has one chance to steal!';
        case 'round_end':return s.mode==='knockout'?(s.champion!==null?n(s.roundWinner)+(s.teams.length>2?' is the champion!':' wins the match!'):n(s.roundWinner)+' advances to '+advanceLabel(s).toLowerCase()):s.mode==='three_round'?(s.winner!==null?n(s.winner)+' wins the game!':s.round===2?'Scores tied · Sudden death next':n(s.roundWinner)+' wins the round'):n(s.roundWinner)+' wins the round';
        case 'fast_ready1':return n(s.winner)+' wins the main game · Fast Money';
        case 'fast1':return 'Fast Money · Player 1';
        case 'fast_ready2':return 'Player 1 finished · Bring in Player 2';
        case 'fast2':return 'Fast Money · Player 2';
        case 'complete':return s.fastScores[0]+s.fastScores[1]>=s.settings.fastTarget?'Grand prize winner!':'Fast Money complete';
        default:return '';
    }
}
function timerMarkup(){return '<div class="timer-wrap"><span class="timer-state" id="timer-state"></span><span class="timer" id="timer" aria-label="Remaining time">—</span></div>';}
function score(s){
    const active=(s.mode==='three_round'||s.mode==='knockout')&&s.winner!==null?s.winner:s.phase==='faceoff'?s.faceTurn:s.phase==='choose'?s.control:s.phase==='steal'?1-s.playing:s.phase==='play'?s.playing:s.roundWinner;
    return '<div class="scoreboard show-scores">'+[0,1].map((i)=>'<div class="score team'+i+(active===i?' active':'')+'" data-score-team="'+i+'"><div class="team-heading"><span class="team-letter">'+(i===0?'A':'B')+'</span><span class="team-name">'+esc(s.names[i])+'</span>'+(active===i?'<span class="team-indicator" aria-label="Active team"></span>':'')+'</div><div class="number">'+s.scores[i]+'</div><small>'+(s.mode==='knockout'?'MATCH POINTS':'TOTAL POINTS')+'</small></div>').join('<div class="bank"><small>'+(s.mode==='three_round'&&s.round===3?'TIE-BREAK':'ROUND BANK')+'</small><div class="number">'+(s.mode==='three_round'&&s.round===3?'—':s.bank)+'</div><small class="multiplier-badge">'+(s.mode==='knockout'?roundLabel(s):s.mode==='three_round'?(s.round===3?'TOP ANSWER':'ROUND '+(s.round+1)+'/3'):'×'+s.multiplier)+'</small></div>')+'</div>';
}
function matchLabel(s,index=s.round){
    if(s.bracket?.matches?.[index])return s.bracket.matches[index].label;
    return s.teams.length===2?'SINGLE MATCH':index===2?'CHAMPIONSHIP':'SEMIFINAL '+(index+1);
}
function advanceLabel(s){
    const target=s.bracket?.matches?.find(m=>m.sources.some(src=>src.winner===s.round));
    return target?(target.stage==='CHAMPIONSHIP'?'FINAL':target.stage):'FINAL';
}
function roundLabel(s){return s.mode==='knockout'?matchLabel(s):s.mode==='three_round'?(s.round===3?'SUDDEN DEATH · TOP ANSWER':'ROUND '+(s.round+1)+' OF 3 · ×1'):s.round===4?'SUDDEN DEATH':'ROUND '+(s.round+1)+' · '+['SINGLE','SINGLE','DOUBLE','TRIPLE'][s.round];}
function answerBoard(s,host=false){
    const visible=host||s.phase!=='setup';
    const answers=s.answers.map((a,i)=>{
        const shown=host||a.shown;
        const text=shown?esc(a.text):'<span class="mystery-lights" aria-label="Hidden answer"><i></i><i></i><i></i><i></i><i></i></span>';
        const note=host&&s.phase==='round_end'&&!a.shown?'<small class="review-note">CLICK TO REVEAL</small>':'';
        const inner='<span class="answer-text">'+text+note+'</span><span class="points">'+(shown?a.points:'—')+'</span>';
        const cls='answer '+(host?'host-answer ':'')+(a.revealed?'revealed':a.reviewed?'reviewed unearned':'hidden');
        if(host){
            const review=s.phase==='round_end'&&!a.shown;
            const valid=review||((s.phase==='play'||s.phase==='steal'||(s.phase==='faceoff'&&s.faceTurn!==null))&&!a.revealed);
            return '<button type="button" class="'+cls+(review?' review-pending':'')+'" data-act="'+(review?'review_reveal':'answer')+'" data-index="'+i+'" '+(valid?'':'disabled')+'>'+inner+'</button>';
        }
        return '<div class="'+cls+'" data-answer-index="'+i+'">'+inner+'</div>';
    }).join('');
    if(!host){
        // Presentation slots are never real survey answers or scoring controls.
        const count=visible?s.answers.length:0;
        // Always show ten slots, filled vertically: 1–5 left, 6–10 right.
        const blanks=Array.from({length:Math.max(0,10-count)},()=>'<div class="answer empty-slot" aria-hidden="true"></div>').join('');
        return '<section class="card quiz-stage audience-answer-stage" aria-label="Survey answer board"><div class="answers fixed-board">'+(visible?answers:'')+blanks+'</div></section>';
    }
    const found=s.answers.filter(a=>a.revealed).length;
    const progress=visible?'<span class="answer-progress">'+found+' / '+s.answers.length+' FOUND</span>':'';
    const ended=!host&&s.phase==='round_end';
    return '<section class="card quiz-stage'+(s.phase==='setup'?' waiting-stage':'')+'"><div class="roundbar stage-toolbar"><div class="round-info"><span class="tag">'+esc(roundLabel(s))+'</span>'+progress+'</div>'+timerMarkup()+'</div><div class="stage-question"><div class="question-label">'+(s.phase==='setup'?'WELCOME':'SURVEY SAYS...')+'</div><div class="question">'+(visible?esc(s.question):'Get ready to play!')+'</div></div><div class="'+(host?'host-answers':'answers rows-'+Math.ceil(s.answers.length/2))+'">'+(visible?answers:'')+'</div><div class="stage-footer"><div class="strikes" aria-label="'+s.strikes+' strikes">'+[0,1,2].map(i=>'<span class="strike '+(i<s.strikes?'on':'')+'">✕</span>').join('')+'</div>'+(!ended?'<div class="status-line">'+esc(phaseText(s))+'</div>':'')+'</div></section>';
}
function fastBoard(s,host=false){
    const sum=s.fastScores[0]+s.fastScores[1],target=s.settings.fastTarget;
    const rows=s.fastRows.map((row,i)=>{
        const cells=row.players.map(p=>'<div class="fast-cell"><span>'+esc(p.visible?(p.text||'Pass'):'—')+'</span><strong>'+(p.visible?p.points:'—')+'</strong></div>').join('');
        return '<div class="fast-row"><div class="fq">'+(host?(i+1)+'. '+esc(row.question):String(i+1))+'</div>'+cells+'</div>';
    }).join('');
    return '<section class="card quiz-stage fast-stage"><div class="roundbar stage-toolbar"><span class="tag">FAST MONEY · TARGET '+target+'</span>'+timerMarkup()+'</div><div class="stage-question"><div class="question-label">THE FINAL CHALLENGE</div><div class="question">'+esc(s.names[s.winner])+' · Fast Money</div></div><div class="status-line">'+esc(phaseText(s))+'</div><div class="fast-row"><div class="fq">'+(host?'QUESTION':'NO.')+'</div><strong>PLAYER 1</strong><strong>PLAYER 2</strong></div><div class="fast-rows">'+rows+'</div><div class="fast-summary">'+[s.fastScores[0],s.fastScores[1],sum].map((v,i)=>'<div class="score"><small>'+['PLAYER 1','PLAYER 2','COMBINED'][i]+'</small><div class="number">'+v+(i===2?' / '+target:'')+'</div></div>').join('')+'</div>'+(s.phase==='complete'?'<div class="big-message">'+(sum>=target?'GRAND PRIZE WINNER!':'THANK YOU FOR PLAYING!')+'</div>':'')+'</section>';
}
function shareLinks(s){
    const links=[['LED wall / audience',gameURL('display')]];
    return '<div class="links">'+links.map(([label,url])=>'<div class="link-row"><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a><a class="tag" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open ↗</a><button class="ghost tiny" type="button" data-copy="'+esc(url)+'">Copy</button></div>').join('')+'</div>';
}
function setup(s){
    const source=s.questionSource==='ai'?'Live AI':s.questionSource==='bank'?'Random question bank':'Saved question set';
    const knockout=s.mode==='knockout',three=s.mode==='three_round',pointsMode=three||knockout;
    const teams=knockout?s.teams:s.names;
    const ready=knockout?(teams.length-1)+' '+(teams.length===2?'match · 1 question':'matches · 1 question per match'):three?'3 scoring questions · 1 tie-breaker (only if tied)':(Array.isArray(s.rounds)?s.rounds.length:5)+' regular / sudden-death questions · '+(Array.isArray(s.fastQuestions)?s.fastQuestions.length:5)+' Fast Money questions';
    const regular=Array.isArray(s.rounds)?s.rounds:[],fast=Array.isArray(s.fastQuestions)?s.fastQuestions:[];
    const previewGroup=(items,title,roundLabel)=>'<section class="preview-group"><h4>'+esc(title)+'</h4>'+items.map((q,i)=>'<article class="preview-question"><div class="preview-round">'+esc(roundLabel(i))+'</div><p class="preview-prompt">'+esc(q.question)+'</p><div class="preview-answer-heading"><span>Answer</span><span>Points</span></div><ol class="preview-answers">'+(Array.isArray(q.answers)?q.answers:[]).map(a=>'<li><span>'+esc(a.text)+'</span><strong>'+esc(a.points)+'</strong></li>').join('')+'</ol></article>').join('')+'</section>';
    const preview='<details id="question-preview" class="question-preview" open><summary>View Questions &amp; Answers <span class="preview-count">'+(regular.length+fast.length)+'</span></summary><div class="question-preview-content"><p class="host-tips preview-private">Private host preview · These answers and points are not shown on the audience display.</p>'+((regular.length||fast.length)?previewGroup(regular,knockout?'Match questions':'Regular rounds',i=>knockout?(s.bracket?.matches?.[i]?.label??(teams.length===2?'Single Match':i===2?'Championship':'Semifinal '+(i+1))):i===(three?3:4)?'Sudden Death':'Round '+(i+1))+(pointsMode?'':previewGroup(fast,'Fast Money',i=>'Question '+(i+1))):'<p class="muted">Question preview is unavailable. Reconnect to the server and try again.</p>')+'</div></details>';
    const field=(key,label,min,max)=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" required name="'+key+'" value="'+s.settings[key]+'"></label>';
    return '<section class="card"><div class="eyebrow">01 / Game setup</div><h2>Customize your game</h2><form id="configure"><div class="form-grid'+(knockout?' team-entry-grid':'')+'">'+teams.map((name,i)=>'<label>Team '+(i<26?String.fromCharCode(65+i):String(i+1))+'<input required maxlength="80" name="team'+i+'" value="'+esc(name)+'"></label>').join('')+'</div><div class="settings">'+(pointsMode?field('answerSeconds','Seconds per answer (both teams)',3,60):field('target','Winning score',100,500)+field('answerSeconds','Answer seconds',3,60)+field('stealSeconds','Steal seconds',5,60)+field('fast1Seconds','Fast Money P1 seconds',10,120)+field('fast2Seconds','Fast Money P2 seconds',10,120)+field('fastTarget','Fast Money target',50,400))+'</div>'+(knockout?'<div class="notice"><strong>Single-elimination · One question per match</strong><br>'+(teams.length>2?'Winners advance through the bracket. '+(s.bracket?.byes?.length?'Randomly drawn BYEs advance without playing. ':'')+'Every match starts at zero.':'Two teams, one question, one winner.')+' Each board has 100 points at ×1. Three strikes allow one steal; a successful steal wins the current bank including its answer points. Same answer time for both teams. No bonus rounds.</div>':three?'<div class="notice"><strong>Three-round points competition</strong><br>All 3 questions are worth up to 100 points each. Both teams face off each round, with equal answer and steal time. Three strikes allow one steal; a successful steal includes its answer points. Highest total after Round 3 wins. Sudden death only for a tie.</div>':'<label class="check"><input type="checkbox" name="stealExtra" '+(s.settings.stealExtra?'checked':'')+'> Include the successful steal answer in the bank</label>')+'<div class="notice question-generator"><div class="eyebrow">02 / Question generator</div><h3>Random questions</h3><p class="host-tips question-build">Question Preview v7 · New game reset</p><p><strong>Questions ready</strong> · '+esc(source)+'</p><p class="muted">'+esc(ready)+'</p><p class="host-tips">Generate another complete set before starting. Save &amp; Start Game marks '+(knockout?(teams.length>2?'all '+(teams.length-1)+' match questions':'the selected match question'):three?'all four selected questions (including the reserve)':'all ten questions')+' as used across every device until an authorized reset. Previewing or saving configuration alone does not consume questions. AI is used when available; otherwise unused questions come from the random bank.</p><button type="submit" name="generate" value="1" class="ghost">⟳ Generate Random Questions</button><p class="host-tips">To clear used-question history during testing, return to the main lobby.</p>'+preview+'</div><div class="actions"><button type="submit">Save configuration</button><button type="submit" name="start" value="1" class="gold">Save &amp; start game</button></div></form></section>';
}
function resetGameControls(){
    return '<div class="actions reset-game-actions">'+button('⟳ Reset Game','reset_game','gold')+'<a class="reset-lobby-link" href="index.php">Return to lobby ↗</a></div><p class="host-tips reset-game-hint">Start a new game with unused questions. Same game code, teams and audience link.</p>';
}
function controls(s){
    let html='';
    switch(s.phase){
        case 'faceoff':
            if(s.faceTurn===null)html='<div class="notice"><strong>External buzzer mode.</strong> Select the team that pressed your physical buzzer first.</div><div class="actions">'+button(s.names[0]+' first (A)','manual_buzz','ghost','data-team="0"')+button(s.names[1]+' first (B)','manual_buzz','danger','data-team="1"')+'</div>';
            else html='<div class="notice"><strong>'+esc(s.names[s.faceTurn])+'</strong> is answering. Select the correct answer from the board or mark wrong.</div><div class="actions">'+button('✕ Wrong answer','wrong','danger')+'</div>';
            break;
        case 'choose':html='<p>'+esc(s.names[s.control])+' controls the board.</p><div class="actions">'+button('Play','choose','success','data-choice="play"')+button('Pass','choose','ghost','data-choice="pass"')+'</div>';break;
        case 'play':html='<p>Click a correct answer on the private answer board or mark a strike.</p><div class="actions">'+button('✕ Wrong answer','wrong','danger')+'</div>';break;
        case 'steal':html='<p>'+esc(s.names[1-s.playing])+' gets one final answer. Click an unrevealed answer for a successful steal.</p><div class="actions">'+button('✕ Failed steal','wrong','danger')+'</div>';break;
        case 'round_end':{
            const remaining=s.answers.filter(a=>!a.shown).length;
            const knockout=s.mode==='knockout',three=s.mode==='three_round';
            const result=three&&s.round===3?'<strong>'+esc(s.names[s.roundWinner])+'</strong> wins the tie-breaker. Final scores stay unchanged.':'<strong>'+esc(s.names[s.roundWinner])+'</strong> earns '+s.bank+' points. Scores are final for this round.';
            html='<div class="notice">'+result+'</div>'+(knockout?'<div class="notice"><strong>'+(s.champion!==null?(s.teams.length>2?'CHAMPION: ':'MATCH WINNER: '):'ADVANCES TO '+advanceLabel(s)+': ')+esc(s.names[s.roundWinner])+'</strong><br>Match score: '+s.scores[0]+' – '+s.scores[1]+'</div>':three&&s.winner!==null?'<div class="notice"><strong>GAME WINNER: '+esc(s.names[s.winner])+'</strong><br>Final score: '+s.scores[0]+' – '+s.scores[1]+'</div>':three&&s.round===2?'<div class="notice">Scores are tied. First top answer in sudden death wins.</div>':'')+'<div class="notice review-status"><strong>'+remaining+' unrevealed answer'+(remaining===1?'':'s')+'</strong><br>Click any hidden answer on the private board to reveal it to the audience without awarding points.</div>';
            if(remaining)html+='<div class="actions">'+button('Reveal all remaining ('+remaining+')','review_all','ghost')+'</div>';
            if((knockout&&s.champion!==null)||(three&&s.winner!==null))html+='<div class="notice">Game complete. Results are saved.</div>'+resetGameControls();
            else html+='<div class="actions">'+button(knockout?'Start '+matchLabel(s,s.round+1).toLowerCase().replace(/\b\w/g,x=>x.toUpperCase()):three?(s.round===2?'Start Sudden Death':'Next round'):(s.winner!==null?'Go to Fast Money':s.round===3?'Start Sudden Death':'Next round'),'next','gold')+'</div>';
            break;}

        case 'fast_ready1':case 'fast_ready2':html='<p>'+(s.phase==='fast_ready1'?'Keep Player 2 isolated.':'Bring Player 2 in. Repeated answers are not accepted.')+'</p><div class="actions">'+button('Start Player '+(s.phase==='fast_ready1'?'1':'2'),'fast_start','gold')+'</div>';break;
        case 'fast1':case 'fast2':{
            const p=s.phase==='fast1'?0:1;
            html='<p>Ask the questions in order. Choose the matching survey answer (or Pass / No match). Scores are revealed when the player is finished.</p><div class="stack">'+s.fastQuestions.map((q,i)=>'<label>'+esc((i+1)+'. '+q.question)+'<select data-fast-q="'+i+'"><option value="">Pass / No match</option>'+q.answers.map((a,j)=>'<option value="'+j+'" '+(s.fastPicks[p][i]===j?'selected':'')+' '+(p===1&&s.fastPicks[0][i]===j?'disabled':'')+'>'+esc(a.text)+' · '+a.points+(p===1&&s.fastPicks[0][i]===j?' (duplicate)':'')+'</option>').join('')+'</select></label>').join('')+'</div><div class="actions">'+button('Finish & reveal Player '+(p+1),'fast_finish','gold')+'</div><div class="notice">Host adjudicates the time limit; answer entries remain available after timeout so the host can record answers already given.</div>';
            break;}
        case 'complete':html='<div class="notice">Game complete. Results are saved.</div>'+resetGameControls();break;
    }
    if(s.timerAvailable){
        const running=s.deadline!==null;
        html='<div class="timer-panel"><div class="control-label">Answer countdown · '+s.timerSeconds+' seconds</div><div class="actions">'+button('▶ Start Time','timer','success',running?'disabled':'data-stop="0"')+button('■ Stop Time','timer','ghost',running?'data-stop="1"':'disabled')+'</div><p class="host-tips timer-help">Time up records a wrong answer. Start again for the next turn.</p></div>'+html;
    }
    return '<section class="card host-controls"><div class="eyebrow">Show control deck</div><h2>'+esc(phaseText(s))+'</h2>'+html+'<div class="actions">'+button('↶ Undo last host action','undo','ghost',s.canUndo?'':'disabled')+'</div><div class="host-tips compact-keys">Keys: A/B · Space = timer · 1–8 = reveal · X = wrong.<span class="review-hint"> Review reveals earn no points.</span></div></section>';
}
function isFast(s){return s.phase.startsWith('fast')||s.phase==='complete';}
function bracketSummary(s){
    if(s.mode!=='knockout'||s.teams.length<=2)return '';
    const name=i=>esc(s.teams[i]);
    // Fallback preserves rendering of the previously saved four-team format.
    const plan=s.bracket?.matches??[
        {label:'SEMIFINAL 1',sources:[{team:0},{team:1}]},
        {label:'SEMIFINAL 2',sources:[{team:2},{team:3}]},
        {label:'CHAMPIONSHIP',sources:[{winner:0},{winner:1}]}
    ];
    const resolve=src=>src.team!==undefined?src.team:s.matchResults[src.winner]?.winner??null;
    const line=(match,i)=>{
        const result=s.matchResults[i],ids=match.sources.map(resolve);
        return '<div class="bracket-line'+(s.phase!=='setup'&&s.round===i?' bracket-active':'')+'"><span>'+esc(match.label)+'</span><strong>'+ids.map(id=>id===null?'TBD':name(id)).join(' vs ')+'</strong><small>'+(result?name(result.winner)+' wins · '+result.scores.join(' – '):s.round===i&&s.phase!=='setup'?'In progress':'Pending')+'</small></div>';
    };
    const byes=s.bracket?.byes??[];
    return '<details class="card bracket-summary"'+(s.phase==='setup'?' open':'')+'><summary>'+s.teams.length+'-team bracket · '+s.matchResults.length+'/'+plan.length+' finished</summary><div class="bracket-scroll">'+(byes.length?'<div class="bracket-line bracket-byes"><span>FIRST STAGE BYES · RANDOM DRAW</span><strong>'+byes.map(name).join(', ')+'</strong><small>Advance automatically · no question or points</small></div>':'')+plan.map(line).join('')+(s.champion===null?'':'<div class="bracket-champion">CHAMPION · '+name(s.champion)+'</div>')+'</div></details>';
}
function completedRunsSummary(s){
    const runs=s.completedRuns??[];
    if(!runs.length)return '';
    const rows=runs.slice().reverse().map(run=>{
        const winner=run.teams[run.winner]??'—';
        const last=run.matchResults?.[run.matchResults.length-1];
        const names=last?last.participants.map(id=>run.teams[id]):run.teams.slice(0,2);
        const scores=last?.scores??run.finalScores;
        return '<div class="bracket-line"><span>GAME '+run.run+'</span><strong>'+esc(winner)+' wins</strong><small>'+names.map((name,i)=>esc(name)+' '+esc(scores[i])).join(' · ')+'</small></div>';
    }).join('');
    return '<details class="card bracket-summary previous-runs"><summary>Previous results ('+runs.length+')</summary><div class="bracket-scroll">'+rows+'</div></details>';
}
function renderHost(s){
    const previewOpen=app.querySelector('#question-preview')?.open??true;
    const previewScroll=app.querySelector('.question-preview-content')?.scrollTop||0;
    const bracketOpen=s.event==='game_reset'?true:(app.querySelector('.bracket-summary:not(.previous-runs)')?.open??s.phase==='setup');
    const previousRunsOpen=app.querySelector('.previous-runs')?.open??false;
    app.classList.toggle('host-live',s.phase!=='setup');
    app.innerHTML='<div class="roundbar host-session-bar"><div class="host-session-id"><span class="eyebrow">Private host console</span><h2>Game '+esc(code)+'</h2></div><div class="host-session-tools">'+shareLinks(s)+'<a class="host-lobby-link" href="index.php">Lobby ↗</a></div></div>'+score(s)+'<div id="host-soundboard-dock"></div><div class="host-grid"><div class="stack">'+(s.phase==='setup'?setup(s):isFast(s)?fastBoard(s,true):answerBoard(s,true))+'</div><aside class="sidebar stack">'+(s.phase==='setup'?'<section class="card"><h2>Ready to play?</h2><p class="muted">Review the questions, then use Save &amp; start game. Open the LED wall from the toolbar. Enable sound on only one device.</p></section>':controls(s))+bracketSummary(s)+completedRunsSummary(s)+'</aside></div>';
    const details=app.querySelector('#question-preview'),content=app.querySelector('.question-preview-content');
    if(details)details.open=previewOpen;
    if(content&&previewOpen)content.scrollTop=previewScroll;
    const bracket=app.querySelector('.bracket-summary:not(.previous-runs)');if(bracket)bracket.open=bracketOpen;
    const previousRuns=app.querySelector('.previous-runs');if(previousRuns)previousRuns.open=previousRunsOpen;
    window.feudSoundboard?.mount();
}
function renderDisplay(s){
    const fast=isFast(s);
    const knockout=s.mode==='knockout';
    const overall=s.winner!==null;
    const tied=s.mode==='three_round'&&s.round===2&&!overall;
    const result=s.phase==='round_end'?'<div class="big-message winner-ribbon"><span class="winner-star" aria-hidden="true">★</span><span class="winner-caption">'+(knockout?(s.champion!==null?(s.teams.length>2?'CHAMPION':'MATCH WINNER'):'ADVANCES TO '+advanceLabel(s)):overall?'GAME WINNER':tied?'TIED · SUDDEN DEATH NEXT':'ROUND WINNER')+'</span><strong>'+esc(tied?s.scores[0]+' – '+s.scores[1]:s.names[overall?s.winner:s.roundWinner])+'</strong><span class="winner-points">'+(knockout?s.scores[s.roundWinner]+' PTS':overall&&s.mode==='three_round'?(s.round===3?'WON TIE-BREAK':s.scores[s.winner]+' TOTAL PTS'):tied?'AFTER ROUND 3':'+'+s.bank+' PTS')+'</span><span class="winner-star" aria-hidden="true">★</span></div>':'';
    const roundStatus=!fast&&s.phase!=='setup'?'<div class="audience-round-status"><div class="strikes" aria-label="'+s.strikes+' strikes">'+[0,1,2].map(i=>'<span class="strike '+(i<s.strikes?'on':'')+'">✕</span>').join('')+'</div>'+(s.phase!=='round_end'?'<div class="status-line">'+esc(phaseText(s))+'</div>':'')+'</div>':'';
    app.innerHTML='<div class="display-layout party-stage'+(fast?' party-fast':'')+'"><div class="show-masthead"><h1 class="show-wordmark"><span class="show-rs8">RS8</span> <span>Family</span> <b>Feud</b></h1></div>'+score(s)+(fast?fastBoard(s):answerBoard(s))+roundStatus+result+'</div>';
}
function renderLobby(){
    connection(true,'Game lobby');
    app.innerHTML='<div class="lobby"><section class="hero"><div class="eyebrow">Live event edition</div><h1><span class="hero-rs8">RS8</span> Family <span>Feud</span></h1><p class="muted">Isang question bawat laban. Hulaan ang pinakasikat na sagot at umabante hanggang championship! Gumawa ng game session, ikonekta ang LED wall, at gamitin ang inyong external buzzers.</p><div class="actions"><span class="tag">2–32 TEAMS</span><span class="tag">EXTERNAL BUZZER</span><span class="tag">1 QUESTION / MATCH</span></div><div id="lobby-soundboard-dock"></div></section><div class="card"><div class="eyebrow">New session</div><h2>Create a game</h2><form id="create"><label>Number of teams<select name="teamCount" id="team-count"><option value="2">2 teams · Single match</option><option value="4">4 teams · Knockout tournament</option><option value="6">6 teams · Knockout tournament</option><option value="8">8 teams · Knockout tournament</option><option value="custom">Custom number of teams</option></select></label><label id="custom-team-wrap" hidden>Custom team count (2–32)<input type="number" name="customCount" id="custom-team-count" min="2" max="32" step="1" value="10" required disabled></label><div class="form-grid team-entry-grid" id="team-fields"><label>Team A<input name="team0" maxlength="80" value="Team A" required></label><label>Team B<input name="team1" maxlength="80" value="Team B" required></label></div><p class="host-tips" id="match-format-hint">One question. Match winner is final.</p><button type="submit" class="gold">Create game</button></form><details class="history-testing"><summary>Testing tools</summary><p class="host-tips">Reset used questions even when the bank is exhausted. Existing games and scores are kept.</p><button type="button" class="ghost" data-reset-history>Reset Question History</button><p class="host-tips history-reset-status" data-history-reset-status aria-live="polite"></p></details><hr><h2>Resume a game</h2><form id="recover"><label>Game code<input name="gameCode" required maxlength="10" pattern="[A-Fa-f0-9]{10}" placeholder="10-character code"></label><details><summary class="muted">Recover on another device (optional)</summary><label>Recovery password<input type="password" name="password" autocomplete="current-password"></label></details><button type="submit" class="ghost">Recover host session</button></form><hr><h2>Watch a game</h2><form id="watch"><label>Game code<input name="gameCode" maxlength="10" required pattern="[A-Fa-f0-9]{10}"></label><button type="submit" class="ghost">Open audience display</button></form></div></div>';
}
let lastTimerDeadline=null,timeoutSoundFor=null,lastPopupId=null,popupTimeout=null;
function hideStrikePopup(){
    const popup=$('strike-popup');
    if(popup){popup.hidden=true;popup.classList.remove('show');}
    clearTimeout(popupTimeout);
}
function displayStrikePopup(s,p){
    if(view!=='display')return;
    const popup=$('strike-popup');
    if(!popup)return;
    clearTimeout(popupTimeout);
    $('strike-popup-team').textContent=s.names[p.team]||'TEAM';
    $('strike-popup-marks').textContent=Array.from({length:Math.min(3,Math.max(1,p.count))},()=> '✕').join(' ');
    $('strike-popup-message').textContent=p.reason==='timeout'?"TIME'S UP":p.count===3?'THREE STRIKES':p.count===2?'TWO STRIKES':'STRIKE';
    popup.hidden=false;popup.classList.remove('show');
    // Re-trigger the entrance animation for rapid consecutive wrong answers.
    void popup.offsetWidth;popup.classList.add('show');
    popupTimeout=setTimeout(hideStrikePopup,1800);
}
function tick(){
    if(!state)return;
    const el=$('timer'),status=$('timer-state');
    if(state.deadline===null){
        if(el){el.textContent=state.timerAvailable?state.timerSeconds+'s':'—';el.classList.remove('expired','running');}
        if(status)status.textContent=state.timerAvailable?'READY':'';
        lastTimerDeadline=null;
        return;
    }
    const seconds=Math.max(0,Math.ceil((state.deadline-(Date.now()+clockOffset))/1000));
    if(el){el.textContent=seconds+'s';el.classList.toggle('expired',seconds===0);el.classList.toggle('running',seconds>0);}
    if(status)status.textContent=seconds===0?"TIME'S UP":'RUNNING';
    if(lastTimerDeadline!==state.deadline){lastTimerDeadline=state.deadline;lastCountdown=-1;timeoutSoundFor=null;}
    if(seconds>0&&seconds<=3&&(lastCountdown===-1||seconds<lastCountdown)){lastCountdown=seconds;effect('countdown');}
    // Regular rounds receive the server-authoritative strike sound instead of two overlapping sounds.
    if(seconds===0&&!state.timerAvailable&&timeoutSoundFor!==state.deadline){timeoutSoundFor=state.deadline;effect('time');}
}
let celebrationTimeout=null,celebrationDelay=null;
function stopCelebration(){
    clearTimeout(celebrationTimeout);clearTimeout(celebrationDelay);
    const fx=$('show-celebration');if(fx){fx.hidden=true;fx.replaceChildren();}
}
function celebrate(delay=0){
    if(view!=='display'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    stopCelebration();
    celebrationDelay=setTimeout(()=>{
        const fx=$('show-celebration');if(!fx)return;
        const frag=document.createDocumentFragment();
        for(let i=0;i<28;i++){const piece=document.createElement('i');piece.className='confetti-piece confetti-'+i;frag.appendChild(piece);}
        fx.replaceChildren(frag);fx.hidden=false;
        celebrationTimeout=setTimeout(stopCelebration,3000);
    },delay);
}
function animateShow(prior,next){
    if(view!=='display'||!prior)return;
    if(next.event==='undo'||prior.round!==next.round){stopCelebration();return;}
    if(prior.phase==='round_end'&&next.phase!=='round_end')stopCelebration();
    if(!isFast(next)){
        next.answers.forEach((a,i)=>{
            if(a.shown&&!prior.answers[i]?.shown)app.querySelector('[data-answer-index="'+i+'"]')?.classList.add('fresh-answer');
        });
    }
    [0,1].forEach(i=>{
        if(next.scores[i]!==prior.scores[i])app.querySelector('[data-score-team="'+i+'"]')?.classList.add('score-bump');
    });
    if(next.bank!==prior.bank)app.querySelector('.show-scores .bank')?.classList.add('score-bump');
    if(next.phase==='round_end'&&prior.phase!=='round_end'){
        app.querySelector('.winner-ribbon')?.classList.add('winner-arrival');
        celebrate(next.strikePopup&&next.strikePopup.id!==prior.strikePopup?.id?1850:0);
    }
    if(next.phase==='complete'&&prior.phase!=='complete'&&next.fastScores[0]+next.fastScores[1]>=next.settings.fastTarget)celebrate();
}
function apply(next){
    if(next.revision<lastRevision||(state&&next.revision===lastRevision&&next.serverNow<state.serverNow))return;
    const prior=state;
    clockOffset=next.serverNow-Date.now();state=next;
    if(next.revision!==lastRevision){
        const previous=lastRevision;lastRevision=next.revision;
        if(prior&&(prior.runNumber??1)!==(next.runNumber??1)){
            hideStrikePopup();stopAnswerSound();window.feudSoundboard?.onGameReset?.();
        }
        if(view==='host'){renderHost(next);syncControls();}else if(view==='display'){renderDisplay(next);animateShow(prior,next);}
        if(next.event==='undo'||(prior&&prior.round!==next.round))hideStrikePopup();
        const p=next.strikePopup;
        const newPopup=p&&p.id!==lastPopupId;
        if(newPopup){
            lastPopupId=p.id;
            if(next.serverNow-p.at<3000){
                displayStrikePopup(next,p);
                if(previous!==-1){
                    const duration=effect(p.count===3?'strike3':'wrong');
                    if(next.event==='round_win')roundWinSoundAfter(Math.max(850,duration+80),next.revision);
                }
            }
        }else if(previous!==-1){
            const newAnswers=prior&&prior.round===next.round?next.answers.map((a,i)=>a.revealed&&!prior.answers[i]?.revealed?i:-1).filter(i=>i>=0):[];
            if(newAnswers.length&&['control','round_win'].includes(next.event)){
                const duration=effect(newAnswers.includes(0)?'top':'correct');
                if(next.event==='round_win')roundWinSoundAfter(Math.max(470,duration+80),next.revision);
            }else if(next.event==='round_win'&&prior?.phase==='steal'&&next.roundWinner!==prior.playing){const duration=effect('correct');roundWinSoundAfter(Math.max(420,duration+80),next.revision);}
            else effect(next.event==='round_win'&&(next.mode==='three_round'||next.mode==='knockout')&&next.winner!==null?'winner':next.event);
        }
    }
    tick();
}
let pollRunning=false,terminalError=false;
function sessionError(e){
    terminalError=true;state=null;
    window.feudSoundboard?.onSoundChange(false);
    connection(false,e.status===403?'Host session expired':'Game unavailable');
    app.innerHTML='<section class="card"><h2>Unable to open game</h2><p>'+esc(e.message)+'</p><a href="index.php">Return to lobby / recover game ↗</a></section>';
}
async function refresh(){
    if(busy||pollRunning||terminalError)return;
    pollRunning=true;
    try{const next=await api('state');apply(next);connection(true);}
    catch(e){
        if(e.status===403||e.status===404){sessionError(e);}
        else{connection(false);if(!state){app.innerHTML='<section class="card"><h2>Reconnecting to game</h2><p>'+esc(e.message)+'</p><a href="index.php">Return to lobby ↗</a></section>';}}
    }
    finally{pollRunning=false;}
}
async function mutate(action,data={}){
    if(busy||!state||!online||terminalError){if(!busy)toast('Wait for the live connection before continuing.',true);return false;}
    busy=true;syncControls();
    try{
        const next=await api(action,{...data,revision:state.revision});
        apply(next);connection(true);return true;
    }catch(e){
        toast(e.message,true);
        if(e.status===403||e.status===404)sessionError(e);
        else connection(false); // Re-read authoritative state even if a write response was lost.
        return false;
    }
    finally{busy=false;syncControls();refresh();}
}
function confirmResetDialog(title,message){
    return new Promise(resolve=>{
        const dialog=document.createElement('dialog');
        dialog.className='card history-reset-dialog';
        dialog.setAttribute('aria-labelledby','history-reset-title');
        dialog.setAttribute('aria-describedby','history-reset-description');
        dialog.innerHTML='<form method="dialog"><h2 id="history-reset-title">'+esc(title)+'</h2><p id="history-reset-description" class="muted">'+esc(message)+'</p><div class="actions history-reset-actions"><button type="submit" value="cancel" class="ghost" autofocus>Cancel</button><button type="submit" value="yes" class="danger">Yes</button></div></form>';
        dialog.returnValue='cancel';
        dialog.addEventListener('close',()=>{
            const confirmed=dialog.returnValue==='yes';
            dialog.remove();resolve(confirmed);
        },{once:true});
        document.body.appendChild(dialog);
        if(typeof dialog.showModal!=='function'){dialog.remove();resolve(window.confirm(message));return;}
        dialog.showModal();
    });
}
function confirmQuestionHistoryReset(){
    return confirmResetDialog('Reset Question History?','Reset the used-question history? Previously used questions will become available again. Existing games and scores will not be deleted.');
}
let gameResetPending=false;
async function resetGameFromUI(){
    if(busy||gameResetPending||view!=='host'||!state||!online)return;
    const revision=state.revision;gameResetPending=true;
    try{
        if(!await confirmResetDialog('Reset Game?','Start a new game with unused questions and zero scores? Previous results and the question history will be kept.'))return;
        if(state?.revision!==revision){toast('Game changed. Review the result and try again.',true);return;}
        if(await mutate('reset_game',{confirm:'RESET_GAME'}))toast('New game ready · review the fresh questions.');
    }finally{gameResetPending=false;}
}
async function resetHistoryFromUI(){
    if(busy||view!=='lobby')return;
    busy=true;syncControls();
    try{
        if(!await confirmQuestionHistoryReset())return;
        const result=await api('reset_history',{confirm:'RESET'});
        const message='Question history reset. '+result.cleared+' used question'+(result.cleared===1?'':'s')+' cleared. Generate questions or create a new game.';
        app.querySelectorAll('[data-history-reset-status]').forEach(el=>el.textContent=message);
        toast(message);
    }catch(e){toast(e.message,true);}
    finally{busy=false;syncControls();if(view==='host')refresh();}
}
document.addEventListener('click',async e=>{
    const reset=e.target.closest('button[data-reset-history]');
    if(reset){if(!reset.disabled)await resetHistoryFromUI();return;}
    const copy=e.target.closest('[data-copy]');
    if(copy){try{await navigator.clipboard.writeText(copy.dataset.copy);toast('Link copied.');}catch{window.prompt('Copy this link:',copy.dataset.copy);}return;}
    const btn=e.target.closest('button[data-act]');if(!btn||btn.disabled)return;
    const act=btn.dataset.act,data={};
    if(act==='reset_game'){await resetGameFromUI();return;}
    if(act==='answer'||act==='review_reveal')data.index=Number(btn.dataset.index);
    if(act==='manual_buzz')data.team=Number(btn.dataset.team);
    if(act==='choose')data.choice=btn.dataset.choice;
    if(act==='timer')data.stop=btn.dataset.stop==='1';
    await mutate(act,data);
});
function selectedTeamCount(form){
    const mode=form.get('teamCount');
    const n=Number(mode==='custom'?form.get('customCount'):mode);
    if(!Number.isInteger(n)||n<2||n>32)throw Error('Choose 2 to 32 teams.');
    return n;
}
const lobbyTeamDrafts=new Map();
function updateTeamFields(){
    const select=$('team-count'),custom=$('custom-team-count'),wrap=$('custom-team-wrap'),grid=$('team-fields'),hint=$('match-format-hint');
    if(!select||!custom||!wrap||!grid)return;
    const isCustom=select.value==='custom';wrap.hidden=!isCustom;custom.disabled=!isCustom;
    for(const input of grid.querySelectorAll('input[name^="team"]'))lobbyTeamDrafts.set(input.name,input.value);
    let n;
    try{n=selectedTeamCount(new FormData($('create')));}
    catch{if(hint)hint.textContent='Enter a whole number from 2 to 32.';return;}
    grid.innerHTML=Array.from({length:n},(_,i)=>{
        const key='team'+i,label='Team '+(i<26?String.fromCharCode(65+i):String(i+1));
        return '<label>'+label+'<input name="'+key+'" maxlength="80" value="'+esc(lobbyTeamDrafts.get(key)??label)+'" required></label>';
    }).join('');
    const size=2**Math.ceil(Math.log2(n)),byes=size-n;
    if(hint)hint.textContent=n===2?'One question. Match winner is final.':(n-1)+' matches · '+(n-1)+' unique questions · '+(byes?byes+' random first-stage BYE'+(byes===1?'':'s'):'No byes · pairs follow the entered order')+'.';
    syncControls();
}
document.addEventListener('input',e=>{
    if(e.target.id==='custom-team-count')updateTeamFields();
});
document.addEventListener('change',e=>{
    if(e.target.id==='team-count'){updateTeamFields();return;}
    const el=e.target.closest('select[data-fast-q]');
    if(el)mutate('fast_pick',{q:Number(el.dataset.fastQ),pick:el.value===''?null:Number(el.value)}).then(ok=>{if(!ok&&state&&!terminalError){renderHost(state);syncControls();}});
});
document.addEventListener('keydown',e=>{
    if(view!=='host'||!state||!online||busy||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target?.isContentEditable||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target?.tagName||''))return;
    if(/^[1-8]$/.test(e.key)){const i=Number(e.key)-1;const b=app.querySelector('[data-act="answer"][data-index="'+i+'"],[data-act="review_reveal"][data-index="'+i+'"]');if(b&&!b.disabled){e.preventDefault();b.click();}}
    else if(/^[ab]$/i.test(e.key)&&state.phase==='faceoff'&&state.faceTurn===null){const b=app.querySelector('[data-act="manual_buzz"][data-team="'+(e.key.toLowerCase()==='a'?0:1)+'"]');if(b&&!b.disabled){e.preventDefault();b.click();}}
    else if(e.code==='Space'&&state.timerAvailable){const b=app.querySelector('[data-act="timer"]:not(:disabled)');if(b){e.preventDefault();b.click();}}
    else if(e.key.toLowerCase()==='x'){const b=app.querySelector('[data-act="wrong"]');if(b&&!b.disabled){e.preventDefault();b.click();}}
});
document.addEventListener('submit',async e=>{
    const f=e.target;if(!['create','recover','watch','configure'].includes(f.id))return;
    e.preventDefault();if(busy)return;
    if(view==='lobby'&&f.id!=='watch'&&window.feudSoundboard?.isBusy?.()){toast('Finish the sound library upload first.',true);return;}
    if(f.id==='watch'){location.href='index.php?'+new URLSearchParams({view:'display',code:String(formValue(f,'gameCode')).toUpperCase()});return;}
    if(f.id==='configure'){
        const start=e.submitter?.name==='start',generate=e.submitter?.name==='generate';
        let data;try{
            const fd=new FormData(f),settings={};
            for(const k of ['target','answerSeconds','stealSeconds','fast1Seconds','fast2Seconds','fastTarget'])if(fd.has(k))settings[k]=Number(fd.get(k));
            settings.stealExtra=fd.has('stealExtra');
            const count=state?.mode==='knockout'?state.teams.length:2;
            data={names:Array.from({length:count},(_,i)=>fd.get('team'+i)),settings};
        }catch{toast('Unable to read game settings. Please try again.',true);return;}
        if(generate){
            const btn=e.submitter,original=btn.textContent;
            btn.textContent='Generating questions…';
            try{
                if(await mutate('configure_generate',data)){
                    const details=app.querySelector('#question-preview'),content=app.querySelector('.question-preview-content');
                    if(details)details.open=true;
                    if(content)content.scrollTop=0;
                    toast('New question set ready · '+(state.questionSource==='ai'?'Live AI':'Random question bank'));
                }
            }finally{if(btn.isConnected)btn.textContent=original;}
        }else if(await mutate(start?'configure_start':'configure',data))toast(start?'Game started.':'Configuration saved.');
        return;
    }
    const fd=new FormData(f);
    busy=true;syncControls();try{
        const body={};
        if(f.id==='create'){
            const count=selectedTeamCount(fd);
            body.names=Array.from({length:count},(_,i)=>fd.get('team'+i));
        }
        else {body.code=String(fd.get('gameCode')).toUpperCase();if(fd.get('password'))body.password=fd.get('password');}
        const result=await api(f.id,body);
        location.href='index.php?'+new URLSearchParams({view:'host',code:result.code});
    }catch(err){toast(err.message,true);}finally{busy=false;syncControls();}
});
if(view==='lobby')renderLobby();else if(!/^[A-F0-9]{10}$/.test(code)){
    connection(false,'Invalid game');app.innerHTML='<section class="card"><h2>Invalid game code</h2><a href="index.php">Return to lobby ↗</a></section>';
}else{refresh();setInterval(refresh,650);setInterval(tick,150);}
