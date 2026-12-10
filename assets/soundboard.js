'use strict';
// Independent soundboard controls: no gameplay revisions, score changes or timer changes.
(()=>{
    const lobby=view==='lobby';
    const manager=lobby||view==='host';
    if(!lobby&&(!['host','display'].includes(view)||!/^[A-F0-9]{10}$/.test(code)))return;
    const scope=lobby?'library':'game',roomCode=lobby?'':code;
    let panel=null,uploadDialog=null,clips=[],csrf='',busyBoard=false,polling=false,requestVersion=0,lastSeq=null;
    let activeSource=null,playGeneration=0,playingId=null,mutedStatus=false,loaded=false;
    let statusText='Connecting to soundboard…',statusError=false,listSignature='';
    const decoded=new Map(),pending=new Map();
    const MAX_BYTES=5*1024*1024,MAX_SECONDS=120;
    const isId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
    function url(action,extra={}){
        const u=new URL('soundboard.php',location.href);
        u.search=new URLSearchParams({action,code:roomCode,scope,...extra}).toString();return u;
    }
    async function request(action,data={}){
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),action==='upload'?45000:8000);
        try{
            let u=url('state',{view:view==='host'?'host':'public'});
            let options={credentials:'same-origin',cache:'no-store',signal:controller.signal};
            if(action!=='state'){
                const form=new FormData();
                form.append('action',action);form.append('code',roomCode);form.append('scope',scope);form.append('csrf',csrf);
                for(const [k,v] of Object.entries(data))form.append(k,v);
                u=url(action);
                options={...options,method:'POST',body:form};
            }
            const res=await fetch(u,options);
            let result;try{result=await res.json();}catch{throw new Error('Soundboard did not return JSON. Check deployment or PHP upload limits.');}
            if(!res.ok||result.error)throw new Error(result.error||'Soundboard request failed.');
            if(!result.event||!Number.isSafeInteger(result.event.seq))throw new Error('Invalid soundboard state.');
            return result;
        }finally{clearTimeout(timer);}
    }
    function status(message,error=false){
        statusText=message;statusError=error;
        const node=panel?.querySelector('[data-sb-status]');
        if(node){node.textContent=message;node.classList.toggle('sb-error',error);}
        const dialogStatus=uploadDialog?.querySelector('[data-sb-upload-status]');
        if(dialogStatus&&uploadDialog.open){dialogStatus.textContent=message;dialogStatus.classList.toggle('sb-error',error);}
    }
    function updateControls(){
        if(!panel)return;
        const locked=busyBoard||!csrf;
        panel.querySelectorAll('button,input').forEach(el=>el.disabled=locked);
        uploadDialog?.querySelectorAll('button,input').forEach(el=>el.disabled=el.hasAttribute('data-sb-cancel')?busyBoard:locked);
        panel.setAttribute('aria-busy',String(busyBoard));
        panel.querySelectorAll('[data-sb-play]').forEach(el=>el.classList.toggle('sb-playing',el.dataset.sbPlay===playingId));
        const count=panel.querySelector('[data-sb-count]');if(count)count.textContent=clips.length+' / 16';
        const output=panel.querySelector('[data-sb-output]');
        if(output)output.textContent=lobby?(sound?'Local preview':'Enable Sound On to preview'):(sound?'Host audio':'Audience audio · enable Sound On');
        if(lobby)syncControls();
    }
    function renderList(force=false){
        if(!panel)return;
        const signature=JSON.stringify(clips);
        if(!force&&signature===listSignature){updateControls();return;}
        listSignature=signature;
        const list=panel.querySelector('[data-sb-list]');
        list.innerHTML=clips.length?clips.map(c=>'<div class="sb-tile'+(lobby?'':' sb-tile-playonly')+'"><button type="button" class="sb-play" data-sb-play="'+esc(c.id)+'" title="'+(lobby?'Preview ':'Play ')+esc(c.label)+'"><span class="sb-play-icon" aria-hidden="true">▶</span><span>'+esc(c.label)+'</span></button>'+(lobby?'<button type="button" class="sb-delete ghost" data-sb-delete="'+esc(c.id)+'" aria-label="Delete '+esc(c.label)+'" title="Delete sound">×</button>':'')+'</div>').join(''):'<p class="muted sb-empty">'+(lobby?'No saved sounds yet. Upload sound effects once and reuse them in every game.':'No saved sounds. <a href="index.php">Open the lobby</a> to add sound effects.')+'</p>';
        updateControls();
    }
    function mount(){
        if(!manager||terminalError)return;
        const dock=app.querySelector(lobby?'#lobby-soundboard-dock':'#host-soundboard-dock');if(!dock)return;
        if(!panel){
            panel=document.createElement('section');panel.className='card soundboard-panel'+(lobby?' sb-library-panel':' sb-live-panel');panel.id='soundboard';
            panel.innerHTML='<div class="sb-heading"><div class="sb-title"><h2>'+(lobby?'Sound Library':'Soundboard')+'</h2><span class="tag" data-sb-count>0 / 16</span></div><div class="sb-toolbar"><span class="sb-output" data-sb-output></span><button type="button" class="ghost sb-stop" data-sb-stop>■ Stop</button>'+(lobby?'<button type="button" class="gold sb-add" data-sb-open-upload>+ Upload</button>':'')+'</div></div>'+(lobby?'<p class="sb-library-hint">Upload once. Your saved sounds will be ready to play in each new game on this browser.</p>':'')+'<div class="sb-grid" data-sb-list></div><p class="host-tips sb-status" data-sb-status role="status" aria-live="polite"></p>';
            panel.addEventListener('click',onClick);
            if(lobby){
            uploadDialog=document.createElement('dialog');
            uploadDialog.className='card sb-upload-dialog';
            uploadDialog.setAttribute('aria-labelledby','sb-upload-title');
            uploadDialog.innerHTML='<div class="sb-dialog-heading"><h2 id="sb-upload-title">Upload sound effect</h2><button type="button" class="ghost" data-sb-cancel aria-label="Close upload">×</button></div><form data-sb-upload><label>Audio file (MP3, WAV, OGG)<input type="file" name="audio" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg" required></label><label>Button name (optional)<input name="label" maxlength="80" placeholder="e.g. Applause"></label><p class="host-tips">Up to 5 MB and 2 minutes per clip. Hosting limits may be lower.</p><p class="host-tips sb-status" data-sb-upload-status role="status" aria-live="polite"></p><div class="actions sb-dialog-actions"><button type="button" class="ghost" data-sb-cancel>Cancel</button><button type="submit" class="gold">Upload sound</button></div></form>';
            uploadDialog.addEventListener('submit',onUpload);
            uploadDialog.addEventListener('click',e=>{if(e.target.closest('[data-sb-cancel]')&&!busyBoard)uploadDialog.close();});
            uploadDialog.addEventListener('cancel',e=>{if(busyBoard)e.preventDefault();});
            document.body.appendChild(uploadDialog);
            }
            renderList(true);
        }
        if(panel.parentNode!==dock)dock.appendChild(panel);
        status(statusText,statusError);updateControls();
    }
    function stopCustom(){
        ++playGeneration;
        const source=activeSource;activeSource=null;playingId=null;
        if(source){try{source.stop();}catch{}}
        updateControls();
    }
    function cache(id,buffer){
        decoded.delete(id);decoded.set(id,buffer);
        while(decoded.size>3)decoded.delete(decoded.keys().next().value);
        return buffer;
    }
    async function bufferFor(id){
        if(decoded.has(id)){const b=decoded.get(id);return cache(id,b);}
        if(pending.has(id))return pending.get(id);
        const promise=(async()=>{
            const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
            try{
                const res=await fetch(url('clip',{id}),{credentials:'same-origin',cache:'default',signal:controller.signal});
                if(!res.ok)throw new Error('Sound file unavailable.');
                const bytes=await res.arrayBuffer();
                if(!bytes.byteLength||bytes.byteLength>MAX_BYTES)throw new Error('Invalid sound file size.');
                const b=await audio.decodeAudioData(bytes);
                if(!Number.isFinite(b.duration)||b.duration>MAX_SECONDS)throw new Error('Sound effect is longer than two minutes.');
                return cache(id,b);
            }finally{clearTimeout(timer);}
        })();
        pending.set(id,promise);
        try{return await promise;}finally{pending.delete(id);}
    }
    async function playLocal(id){
        stopCustom();
        if(!sound||!audio||audio.state!=='running')return;
        const generation=playGeneration;playingId=id;updateControls();
        try{
            const buffer=await bufferFor(id);
            if(generation!==playGeneration||!sound||audio.state!=='running')return;
            const source=audio.createBufferSource();source.buffer=buffer;source.connect(limiter);activeSource=source;
            source.onended=()=>{source.disconnect();if(activeSource===source){activeSource=null;playingId=null;updateControls();}};
            source.start();
        }catch(e){if(generation===playGeneration){playingId=null;updateControls();if(manager)status('Cannot play sound: '+e.message,true);}}
    }
    function acceptEvent(event){
        if(!event||!Number.isSafeInteger(event.seq))return;
        if(lastSeq===null){lastSeq=event.seq;return;} // Do not replay an old command on reload or reconnect.
        if(event.seq<=lastSeq)return;
        lastSeq=event.seq;
        if(event.command==='stop'){stopCustom();return;}
        if(event.command==='play'&&isId(event.clipId)){
            if(sound&&Number.isFinite(event.serverNow)&&Number.isFinite(event.at)&&event.serverNow-event.at>=0&&event.serverNow-event.at<10000)void playLocal(event.clipId);
            else stopCustom();
        }
    }
    function applyResult(result){
        if(manager){
            if(typeof result.csrf==='string')csrf=result.csrf;
            if(Array.isArray(result.clips)){
                clips=result.clips.filter(c=>isId(c.id)&&typeof c.label==='string');
                const valid=new Set(clips.map(c=>c.id));for(const id of decoded.keys())if(!valid.has(id))decoded.delete(id);
                if(playingId&&!valid.has(playingId))stopCustom();
            }
            loaded=true;mount();renderList();
        }
        if(!lobby)acceptEvent(result.event);
    }
    async function poll(){
        if(polling||busyBoard||terminalError||(!lobby&&!state))return;
        if(view==='display'&&!sound){if(!mutedStatus){lastSeq=null;stopCustom();mutedStatus=true;}return;}
        mutedStatus=false;polling=true;
        const version=requestVersion;
        try{
            const result=await request('state');
            if(version!==requestVersion)return;
            const first=!loaded;
            applyResult(result);
            if(manager&&(first||statusError)&&!uploadDialog?.open)status(lobby?'Ready · saved sounds are reused across games.':'Ready · click a sound to play.');
        }catch(e){if(manager&&version===requestVersion)status(e.message,true);}
        finally{polling=false;}
    }
    async function perform(action,data={}){
        if(!manager||busyBoard||!csrf||!(lobby?['upload','delete']:['play','stop']).includes(action))return false;
        busyBoard=true;++requestVersion;updateControls();
        try{
            if(action==='upload')status('Uploading sound…');
            const result=await request(action,data);
            applyResult(result);
            status(action==='upload'?'Sound uploaded and ready.':action==='delete'?'Sound removed from library.':action==='stop'?'Custom sound stopped.':'Play command sent.');
            return true;
        }catch(e){status(e.message,true);return false;}
        finally{busyBoard=false;updateControls();void poll();}
    }
    async function onClick(e){
        const play=e.target.closest('[data-sb-play]'),del=e.target.closest('[data-sb-delete]'),stop=e.target.closest('[data-sb-stop]'),open=e.target.closest('[data-sb-open-upload]');
        if(!play&&!del&&!stop&&!open)return;
        if(busyBoard||!csrf)return;
        if(open&&lobby&&uploadDialog){
            const node=uploadDialog.querySelector('[data-sb-upload-status]');if(node){node.textContent='';node.classList.remove('sb-error');}
            if(typeof uploadDialog.showModal==='function'){if(!uploadDialog.open)uploadDialog.showModal();}
            else status('Use a browser that supports upload dialogs.',true);
        }else if(play&&isId(play.dataset.sbPlay)){
            if(lobby){
                if(!sound){status('Enable Sound On to preview your sounds.',true);return;}
                await playLocal(play.dataset.sbPlay);
            }else await perform('play',{id:play.dataset.sbPlay});
        }
        else if(stop){if(lobby)stopCustom();else await perform('stop');}
        else if(lobby&&del&&isId(del.dataset.sbDelete)){
            const clip=clips.find(c=>c.id===del.dataset.sbDelete);
            if(clip&&window.confirm('Delete "'+clip.label+'" from your soundboard library?'))await perform('delete',{id:clip.id});
        }
    }
    async function onUpload(e){
        if(!lobby||!e.target.matches('[data-sb-upload]'))return;
        e.preventDefault();if(busyBoard||!csrf)return;
        const form=e.target,fd=new FormData(form),file=fd.get('audio');
        if(!file||!file.size){status('Choose an audio file.',true);return;}
        if(file.size>MAX_BYTES){status('Audio must be 5 MB or smaller.',true);return;}
        // Decode before upload to reject corrupt or unsupported clips on this browser.
        busyBoard=true;updateControls();status('Checking sound file…');
        let buffer;
        try{
            initAudio();
            buffer=await audio.decodeAudioData(await file.arrayBuffer());
            if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>MAX_SECONDS)throw new Error('Choose a clip no longer than two minutes.');
        }catch(e){status(e.message||'This browser cannot decode the audio.',true);busyBoard=false;updateControls();return;}
        busyBoard=false;
        if(await perform('upload',{audio:file,label:String(fd.get('label')||'')})){form.reset();if(uploadDialog?.open)uploadDialog.close();}
    }
    window.feudSoundboard={
        mount,
        isBusy:()=>busyBoard,
        onGameReset(){stopCustom();},
        onSoundChange(enabled){
            if(!enabled){stopCustom();if(view==='display')lastSeq=null;}
            updateControls();void poll();
        }
    };
    mount();void poll();setInterval(poll,lobby?5000:view==='host'?1500:650);
})();
