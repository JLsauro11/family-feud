<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
define('FEUD_TEST_MODE',true);
require __DIR__.'/../api.php';
$n=0;
function ok(bool $v,string $label): void {global $n;if(!$v)throw new RuntimeException($label);$n++;echo "PASS $label\n";}
function reject(callable $fn,string $label): void {try{$fn();}catch(DomainException $e){ok(true,$label);return;}ok(false,$label);}
function action(array &$s,string $a,array $b=[]): void {$old=$s;unset($old['undo']);hostAction($s,$a,$b);if($a!=='timer')$s['undo']=$old;$s['revision']++;}
function begin(int $round=0): array {$s=fresh(['Alpha','Beta']);startRound($s,$round);return $s;}
function playing(int $round=0,bool $pass=false): array {$s=begin($round);action($s,'manual_buzz',['team'=>0]);action($s,'answer',['index'=>0]);action($s,'choose',['choice'=>$pass?'pass':'play']);return $s;}
$s=fresh(['Alpha','Beta']);ok($s['phase']==='setup'&&$s['scores']===[0,0],'fresh game');
$bank=feudQuestionBank();
ok(count($bank['rounds'])===50&&count($bank['fast'])===50,'100 question bank entries');
foreach(['rounds','fast'] as $type)foreach($bank[$type] as $entry)validateQuestions([$entry],1,$type==='fast');
$first=randomizedQuestions();
$recent=array_map(fn($q)=>questionKey($q['question']),array_merge($first['rounds'],$first['fast']));
$second=randomizedQuestions($recent);
$next=array_map(fn($q)=>questionKey($q['question']),array_merge($second['rounds'],$second['fast']));
ok(count(array_unique($next))===10&&!array_intersect($recent,$next),'next game avoids previous questions');
ok(generatedQuestions([],[])===null,'AI disabled by default');
ok(questionHistoryResetAccess([])==='allowed','default testing reset needs no password');
ok(questionHistoryResetAccess(['question_history_reset_mode'=>'testing'])==='allowed','testing mode permits confirmed reset');
ok(questionHistoryResetAccess(['question_history_reset_mode'=>'admin'])==='allowed','legacy admin mode uses confirmation only');
ok(questionHistoryResetAccess(['question_history_reset_mode'=>'disabled'])==='disabled','explicitly disabled reset remains blocked');
ok(questionHistoryResetAccess(['question_history_reset_mode'=>'invalid'])==='disabled','unknown reset mode fails closed');

$used=[];
for($gameNo=0;$gameNo<10;$gameNo++){
    $set=randomizedQuestions($used);
    $keys=questionSetKeys(['rounds'=>$set['rounds'],'fastQuestions'=>$set['fast']]);
    ok(count($keys)===10&&count(array_unique($keys))===10&&!array_intersect($used,$keys),'game '.($gameNo+1).' has ten unused questions');
    $used=array_merge($used,$keys);
}
ok(count(array_unique($used))===100,'entire offline bank used once');
reject(fn()=>randomizedQuestions($used),'exhausted bank refuses to recycle questions');
$draft=randomizedQuestions();
$draftKeys=questionSetKeys(['rounds'=>$draft['rounds'],'fastQuestions'=>$draft['fast']]);
$another=randomizedQuestions([],$draftKeys);
ok(!array_intersect($draftKeys,questionSetKeys(['rounds'=>$another['rounds'],'fastQuestions'=>$another['fast']])),'unstarted drafts avoided when alternatives exist');
ok(questionKey(' MAGBANGGIT ng Bagay?! ')===questionKey('Magbanggit ng bagay'),'history key normalizes case and punctuation');
$reroll=fresh(['Alpha','Beta']);
$previous=array_map(fn($q)=>questionKey($q['question']),array_merge($reroll['rounds'],$reroll['fastQuestions']));
$settings=$reroll['settings'];$settings['answerSeconds']=10;
action($reroll,'configure_generate',['names'=>['New A','New B'],'settings'=>$settings]);
$replacement=array_map(fn($q)=>questionKey($q['question']),array_merge($reroll['rounds'],$reroll['fastQuestions']));
ok(count(array_unique($replacement))===10&&!array_intersect($previous,$replacement),'regenerate excludes current questions');
ok($reroll['phase']==='setup'&&$reroll['scores']===[0,0]&&$reroll['settings']['answerSeconds']===10&&$reroll['names']===['New A','New B'],'regeneration preserves setup and saves settings');
ok(publicView($reroll,true)['questionSource']==='bank'&&!isset(publicView($reroll,false)['questionSource']),'question source private to host');
action($reroll,'configure_start',['names'=>$reroll['names'],'settings'=>$settings]);
reject(fn()=>hostAction($reroll,'configure_generate',['names'=>$reroll['names'],'settings'=>$settings]),'cannot regenerate after start');
$q=samples();ok(count(validateQuestions($q['rounds'],5))===5&&count(validateQuestions($q['fast'],5,true))===5,'default question validation');
$bad=$q['rounds'];$bad[0]['answers'][1]['text']=$bad[0]['answers'][0]['text'];reject(fn()=>validateQuestions($bad,5),'duplicate answers rejected');
$bad=$q['rounds'];$bad[0]['answers'][0]['points']=100;reject(fn()=>validateQuestions($bad,5),'over 100 survey points rejected');
$bad=$q['rounds'];$bad[0]['answers'][0]['points']='35';reject(fn()=>validateQuestions($bad,5),'noninteger points rejected');
$preserved=fresh(['Alpha','Beta']);
$preserved['rounds'][0]['question']='Previously customized regular question';
$preserved['fastQuestions'][0]['question']='Previously customized fast question';
$before=[$preserved['rounds'],$preserved['fastQuestions']];
$minimal=['names'=>['A','B'],'settings'=>$preserved['settings']];
action($preserved,'configure',$minimal);
ok([$preserved['rounds'],$preserved['fastQuestions']]===$before,'settings-only save preserves both question sets');
action($preserved,'configure_start',$minimal);
ok($preserved['phase']==='faceoff'&&[$preserved['rounds'],$preserved['fastQuestions']]===$before,'settings-only start preserves both question sets');
$config=['names'=>['A','B'],'rounds'=>$q['rounds'],'fastQuestions'=>$q['fast'],'settings'=>$s['settings']];
action($s,'configure_start',$config);ok($s['phase']==='faceoff'&&$s['deadline']===null,'atomic configure and start');
reject(fn()=>hostAction($s,'configure',$config),'cannot reconfigure live game');
action($s,'manual_buzz',['team'=>0]);ok($s['faceTurn']===0&&$s['deadline']===null,'external buzzer manual selection');
reject(fn()=>hostAction($s,'manual_buzz',['team'=>1]),'second buzzer rejected');
action($s,'answer',['index'=>2]);ok($s['faceTurn']===1&&$s['bank']===15,'non-top faceoff answer');
action($s,'answer',['index'=>1]);ok($s['control']===1&&$s['bank']===40,'higher answer wins faceoff');
action($s,'choose',['choice'=>'pass']);ok($s['playing']===0,'pass selects opponent');
$s=begin();action($s,'manual_buzz',['team'=>0]);action($s,'wrong');action($s,'wrong');ok($s['faceTurn']===null&&$s['buzz']===null&&$s['strikes']===0,'both faceoff misses rearm without team strikes');
$s=playing();ok($s['bank']===35&&$s['deadline']===null,'play starts with bank and ready timer');
reject(fn()=>hostAction($s,'answer',['index'=>0]),'duplicate reveal rejected');
reject(fn()=>hostAction($s,'answer',['index'=>99]),'out of range reveal rejected');
reject(fn()=>hostAction($s,'review_all',[]),'review blocked during play');
action($s,'timer',['stop'=>false]);ok($s['deadline']>nowms(),'start timer');
reject(fn()=>hostAction($s,'timer',['stop'=>false]),'double start rejected');
action($s,'timer',['stop'=>true]);ok($s['deadline']===null&&$s['strikes']===0,'stop without strike');
$s['deadline']=nowms()-1;ok(expireTimer($s)&&$s['strikes']===1&&$s['strikePopup']['reason']==='timeout','timeout adds one strike');
ok(!expireTimer($s)&&$s['strikes']===1,'repeat expiry cannot double strike');
action($s,'wrong');ok($s['strikes']===2&&$s['strikePopup']['count']===2,'second strike popup');
action($s,'wrong');ok($s['phase']==='steal'&&$s['strikes']===3&&$s['deadline']===null,'third strike switches to steal');
action($s,'answer',['index'=>1]);ok($s['phase']==='round_end'&&$s['scores']===[0,35]&&$s['bank']===35,'successful steal without extra points');
$pub=publicView($s,false);ok($pub['answers'][2]['text']===null&&$pub['question']===null&&!isset($pub['rounds'],$pub['undo'],$pub['fastQuestions']),'public hidden answer and question privacy');
action($s,'review_reveal',['index'=>2]);ok($s['scores']===[0,35]&&$s['bank']===35&&publicView($s,false)['answers'][2]['reviewed'],'review reveal does not score');
action($s,'review_all');ok(count($s['reviewRevealed'])===4&&$s['scores']===[0,35],'reveal all remaining without points');
reject(fn()=>hostAction($s,'review_all',[]),'duplicate review rejected');
undoAction($s);ok(count($s['reviewRevealed'])===1&&$s['scores']===[0,35],'undo reveal all');
action($s,'next');ok($s['round']===1&&$s['bank']===0&&$s['reviewRevealed']===[]&&$s['strikes']===0,'next round resets board');
$s=playing(2);$s['settings']['stealExtra']=true;foreach([1,2,3] as $_)action($s,'wrong');action($s,'answer',['index'=>1]);ok($s['scores']===[0,140]&&$s['bank']===140,'double multiplier and steal extra');
$s=playing(3);foreach([1,2,3] as $_)action($s,'wrong');$s['deadline']=nowms()-1;ok(expireTimer($s)&&$s['scores']===[102,0]&&$s['phase']==='round_end','triple multiplier and failed steal timeout');
$s=playing();for($i=1;$i<count(question($s)['answers']);$i++)action($s,'answer',['index'=>$i]);ok($s['scores']===[100,0]&&$s['phase']==='round_end','clear board awards once');
reject(fn()=>hostAction($s,'answer',['index'=>1]),'completed round cannot score twice');
$s=begin(4);action($s,'manual_buzz',['team'=>0]);action($s,'answer',['index'=>1]);ok($s['faceTurn']===1&&$s['bank']===0,'sudden death rejects lower answer');action($s,'answer',['index'=>0]);ok($s['winner']===1&&$s['scores']===[0,165],'sudden death top answer wins');
action($s,'next');ok($s['phase']==='fast_ready1','fast money ready');action($s,'fast_start');$deadline=$s['deadline'];ok($deadline>nowms(),'fast money timer starts');
action($s,'fast_pick',['q'=>0,'pick'=>0]);ok(fastScore($s,0)===38,'fast money score');
$pub=publicView($s,false);ok($pub['fastRows'][0]['question']===null&&$pub['fastRows'][0]['players'][0]['text']===null,'fast money question and unrevealed answer private');
undoAction($s);ok($s['deadline']===$deadline&&fastScore($s,0)===0,'fast money undo preserves deadline');
foreach(range(0,4) as $i)action($s,'fast_pick',['q'=>$i,'pick'=>0]);action($s,'fast_finish');ok($s['phase']==='fast_ready2'&&publicView($s,false)['fastScores'][0]>0,'player one reveal');
action($s,'fast_start');reject(fn()=>hostAction($s,'fast_pick',['q'=>0,'pick'=>0]),'duplicate player two answer rejected');
reject(fn()=>hostAction($s,'fast_pick',['q'=>0]),'missing fast pick rejected');
foreach(range(0,4) as $i)action($s,'fast_pick',['q'=>$i,'pick'=>1]);$d=$s['deadline'];action($s,'fast_finish');ok($s['phase']==='complete'&&$s['event']==='jackpot','combined fast money jackpot');
undoAction($s);ok($s['phase']==='fast2'&&$s['deadline']===$d,'undo fast finish keeps timer');
$s=playing();$s['timerVersion']=1;$s['deadline']=nowms()-10000;normalizeTimer($s);ok($s['deadline']===null&&!expireTimer($s),'legacy timer no surprise strike');
$s=fresh(['A','B']);$s['rounds']=legacySamples()['rounds'];$s['fastQuestions']=legacySamples()['fast'];translateLegacySamples($s);ok($s['rounds']===samples()['rounds'],'legacy default translation');
$s['rounds'][0]['question']='CUSTOM';translateLegacySamples($s);ok($s['rounds'][0]['question']==='CUSTOM','custom question retained');
require __DIR__.'/../soundboard.php';
ok(sbMime('<html>invalid upload</html>')===null,'soundboard rejects non-audio');
ok(sbMime((string)file_get_contents(__DIR__.'/../assets/sounds/correct.mp3'))==='audio/mpeg','soundboard recognizes supplied correct MP3');
ok(sbMime((string)file_get_contents(__DIR__.'/../assets/sounds/wrong.mp3'))==='audio/mpeg','soundboard recognizes supplied wrong MP3');
ok(sbLabel('', 'Applause.mp3')==='Applause','soundboard derives button label from filename');
ok(sbLabel("Test\ncheer",'ignored.mp3')==='Test cheer','soundboard sanitizes label control characters');
ok(sbClipId(str_repeat('a',32))===str_repeat('a',32),'soundboard validates clip identifier');
reject(fn()=>sbClipId('../config.local.php'),'soundboard rejects path traversal identifiers');
ok(sbEvent(null)['seq']===0&&sbEvent(null)['command']==='stop','empty soundboard has no active command');
ok(sbValidLibraryId(str_repeat('a',32)),'soundboard accepts private library identifier');
ok(!sbValidLibraryId(str_repeat('0',32)),'soundboard rejects quota marker as a library identifier');
ok(!sbValidLibraryId('../config.local.php')&&!sbValidLibraryId(null),'soundboard rejects invalid browser library identifiers');
// Three-round mode keeps the classic controls but has fixed equal scoring and no bonus game.
function threePlay(array &$g,int $team): void {
    action($g,'manual_buzz',['team'=>$team]);action($g,'answer',['index'=>0]);action($g,'choose',['choice'=>'play']);
}
function threeSweep(array &$g,int $team): void {
    threePlay($g,$team);
    for($i=1;$i<count(question($g)['answers']);$i++)action($g,'answer',['index'=>$i]);
}
function threeEndBank(array &$g): void {
    for($i=0;$i<3;$i++)action($g,'wrong');
    action($g,'wrong'); // failed steal
}
$g=fresh(['Alpha','Beta'],true);
ok(count($g['rounds'])===4&&$g['fastQuestions']===[]&&$g['settings']['answerSeconds']===10,'new three-round game has four reserved questions and common timer');
$cfg=['names'=>['Alpha','Beta'],'settings'=>['answerSeconds'=>12,'target'=>100,'stealSeconds'=>60,'stealExtra'=>false]];
action($g,'configure_start',$cfg);
ok($g['settings']['answerSeconds']===12&&$g['settings']['stealSeconds']===12&&$g['settings']['stealExtra'],'new mode enforces equal time and full steal scoring');
threeSweep($g,0);ok($g['scores']===[100,0]&&$g['winner']===null,'no early winner after first round');
action($g,'next');threeSweep($g,0);ok($g['scores']===[200,0]&&$g['winner']===null,'no early winner after second round');
action($g,'next');ok(multiplier($g)===1&&$g['round']===2,'third round has equal multiplier');
threeSweep($g,1);ok($g['scores']===[200,100]&&$g['roundWinner']===1&&$g['winner']===0,'overall highest score wins even if opponent wins last round');
reject(fn()=>hostAction($g,'next',[]),'finished three-round game cannot advance');
reject(fn()=>hostAction($g,'fast_start',[]),'no fast money in new mode');
ok(publicView($g,false)['mode']==='three_round'&&publicView($g,false)['winner']===0,'audience receives actual final winner');
$g=fresh(['Alpha','Beta'],true);action($g,'start');
threePlay($g,0);action($g,'answer',['index'=>1]);threeEndBank($g);
ok($g['scores']===[60,0],'failed steal leaves revealed bank with playing team');
action($g,'next');threeSweep($g,1);action($g,'next');threePlay($g,0);threeEndBank($g);
ok($g['scores']===[100,100]&&$g['winner']===null,'equal totals require tie-breaker');
action($g,'next');ok($g['round']===3&&isSuddenDeath($g),'tie-breaker available only after third question');
action($g,'manual_buzz',['team'=>0]);action($g,'answer',['index'=>1]);ok($g['faceTurn']===1&&$g['bank']===0,'tie-breaker rejects lower-ranked answer');
action($g,'answer',['index'=>0]);ok($g['scores']===[100,100]&&$g['winner']===1&&$g['bank']===0,'top answer wins tie without changing scores');
reject(fn()=>hostAction($g,'next',[]),'tie-break winner cannot advance');
$g=fresh(['Alpha','Beta'],true);action($g,'start');threePlay($g,0);
for($i=0;$i<3;$i++)action($g,'wrong');
action($g,'answer',['index'=>1]);ok($g['scores']===[0,60]&&$g['bank']===60,'successful steal includes own answer and current bank only');
action($g,'review_all');ok($g['scores']===[0,60],'review never awards points in new mode');
$g=fresh(['Alpha','Beta'],true);action($g,'configure_generate',['names'=>$g['names'],'settings'=>['answerSeconds'=>10]]);
ok(count(questionSetKeys($g))===4&&count(array_unique(questionSetKeys($g)))===4,'new mode selects four distinct questions');
$used=[];
for($i=0;$i<25;$i++){
    $set=randomizedQuestions($used,[],true);
    $keys=array_map(fn($q)=>questionKey($q['question']),$set['rounds']);
    ok(count($keys)===4&&!array_intersect($used,$keys)&&$set['fast']===[],'new mode unused set '.($i+1));
    $used=array_merge($used,$keys);
}
ok(count(array_unique($used))===100,'new mode uses both question pools');
reject(fn()=>randomizedQuestions($used,[],true),'exhausted new-mode bank refuses duplicates');
// Knockout: exactly one question per match, no score carry-over or bonus rounds.
reject(fn()=>freshKnockout(['A']),'one-team tournament rejected');
reject(fn()=>freshKnockout(array_map(fn($i)=>'Team '.$i,range(1,33))),'over-limit tournament rejected');
reject(fn()=>freshKnockout(['Alpha',' alpha ']),'duplicate team names rejected');
$g=freshKnockout(['Alpha','Beta']);
ok(isKnockout($g)&&matchCount($g)===1&&count(questionSetKeys($g))===1,'single match selects one question');
action($g,'configure_start',['names'=>$g['teams'],'settings'=>['answerSeconds'=>10]]);
threeSweep($g,1);
ok($g['champion']===1&&$g['winner']===1&&$g['scores']===[0,100]&&count($g['matchResults'])===1,'single question determines winner');
reject(fn()=>hostAction($g,'next',[]),'single match cannot advance');
reject(fn()=>hostAction($g,'fast_start',[]),'knockout cannot start fast money');
$g=freshKnockout(['Alpha','Beta','Gamma','Delta']);
ok(matchCount($g)===3&&count(questionSetKeys($g))===3,'four teams select exactly three questions');
reject(fn()=>hostAction($g,'configure',['names'=>['A','B'],'settings'=>['answerSeconds'=>10]]),'cannot silently change tournament size');
action($g,'configure_start',['names'=>$g['teams'],'settings'=>['answerSeconds'=>8,'stealSeconds'=>60,'stealExtra'=>false]]);
ok($g['settings']['stealSeconds']===8&&$g['settings']['stealExtra']&&$g['participants']===[0,1],'equal time and forced steal scoring');
reject(fn()=>hostAction($g,'next',[]),'cannot skip unfinished semifinal');
threePlay($g,0);for($i=0;$i<3;$i++)action($g,'wrong');action($g,'answer',['index'=>1]);
ok($g['matchResults'][0]['winner']===1&&$g['scores']===[0,60]&&$g['champion']===null,'semifinal steal advances correct team');
action($g,'review_all');ok($g['matchResults'][0]['scores']===[0,60],'review cannot modify semifinal results');
action($g,'next');
ok($g['round']===1&&$g['participants']===[2,3]&&$g['names']===['Gamma','Delta']&&$g['scores']===[0,0]&&$g['bank']===0&&$g['revealed']===[]&&$g['strikes']===0,'second semifinal resets board and scores');
undoAction($g);
ok($g['round']===0&&$g['phase']==='round_end'&&count($g['matchResults'])===1&&$g['scores']===[0,60],'undo restores previous match and bracket');
action($g,'next');threeSweep($g,0);
ok($g['matchResults'][1]['winner']===2&&$g['champion']===null,'second semifinal records global team identity');
action($g,'next');
ok($g['round']===2&&$g['participants']===[1,2]&&$g['names']===['Beta','Gamma']&&$g['scores']===[0,0]&&multiplier($g)===1&&!isSuddenDeath($g),'only semifinal winners enter final at zero');
$public=publicView($g,false);
ok($public['participants']===[1,2]&&$public['champion']===null&&!isset($public['rounds'])&&$public['question']===null,'public tournament state contains bracket without hidden questions');
threePlay($g,0);threeEndBank($g);
ok($g['champion']===1&&$g['winner']===0&&$g['scores']===[40,0]&&count($g['matchResults'])===3,'final winner determined solely by championship question');
reject(fn()=>hostAction($g,'next',[]),'champion cannot play another match');
undoAction($g);ok($g['champion']===null&&count($g['matchResults'])===2&&$g['phase']==='steal','undo final result rolls back champion and bracket');
action($g,'answer',['index'=>1]);ok($g['champion']===2&&$g['winner']===1,'corrected final steal changes champion');
$used=[];
for($i=0;$i<33;$i++){
    $set=randomizedQuestions($used,[],true,3);
    $keys=array_map(fn($q)=>questionKey($q['question']),$set['rounds']);
    ok(count($keys)===3&&!array_intersect($used,$keys)&&count(array_unique($keys))===3,'unique tournament set '.($i+1));
    $used=array_merge($used,$keys);
}
reject(fn()=>randomizedQuestions($used,[],true,3),'no tournament duplicates when fewer than three unused questions remain');
$last=randomizedQuestions($used,[],true,1);
ok(count($last['rounds'])===1&&!in_array(questionKey($last['rounds'][0]['question']),$used,true),'remaining single question usable in two-team match');
// Every supported count plays exactly N-1 matches. A BYE never consumes a question.
for($count=2;$count<=32;$count++){
    $names=array_map(fn($i)=>'Team '.$i,range(1,$count));
    $g=freshKnockout($names);
    $plan=knockoutPlan($g);
    ok(count($plan['matches'])===$count-1&&count($plan['byes'])===knockoutSize($count)-$count,'correct bracket size '.$count);
    ok(count(questionSetKeys($g))===$count-1,'exact question allocation '.$count);
    $g['rounds']=randomizedQuestions([],[],true,$count-1)['rounds'];
    action($g,'configure_start',['names'=>$names,'settings'=>['answerSeconds'=>10]]);
    $eliminated=[];
    for($i=0;$i<$count-1;$i++){
        $ids=$g['participants'];
        ok($g['round']===$i&&$g['scores']===[0,0]&&$g['bank']===0&&$ids[0]!==$ids[1]&&!array_intersect($ids,$eliminated),'fresh legal matchup '.$count.'/'.$i);
        $winner=$i%2;
        threeSweep($g,$winner);
        $eliminated[]=$ids[1-$winner];
        ok($g['matchResults'][$i]['winner']===$ids[$winner]&&$g['scores'][$winner]===100,'correct winner '.$count.'/'.$i);
        if($i<$count-2){
            ok($g['champion']===null,'no premature champion');
            action($g,'next');
        }
    }
    ok(count(array_unique($eliminated))===$count-1&&!in_array($g['champion'],$eliminated,true)&&count($g['matchResults'])===$count-1,'single surviving champion '.$count);
    reject(fn()=>hostAction($g,'next',[]),'completed tournament locked '.$count);
}
$g=freshKnockout(['A','B','C','D','E','F']);$before=$g['bracket'];
action($g,'configure_generate',['names'=>$g['teams'],'settings'=>['answerSeconds'=>10]]);
ok($g['bracket']===$before&&count(questionSetKeys($g))===5,'regeneration preserves random draw and five match questions');
$legacy=freshKnockout(['A','B','C','D']);unset($legacy['bracket']);
ok(knockoutParticipants($legacy,0)===[0,1],'previous four-team format preserved');
// Reset is a new game run, not a deletion of used-question history.
$g=freshKnockout(['Alpha','Beta']);action($g,'start');threeSweep($g,0);
$old=$g;$used=questionSetKeys($g);
$g['reservedQuestionKeys']=$used;
$revision=$g['revision'];
reject(fn()=>hostAction($g,'reset_game',[]),'game reset requires confirmation');
$exhausted=array_map(fn($q)=>questionKey($q['question']),array_merge($bank['rounds'],$bank['fast']));
reject(fn()=>hostAction($g,'reset_game',['confirm'=>'RESET_GAME'],[],$exhausted),'exhausted bank blocks reset');
ok($g['champion']===0&&$g['phase']==='round_end','failed reset preserves completed result');
hostAction($g,'reset_game',['confirm'=>'RESET_GAME'],[],$used);
ok($g['phase']==='setup'&&$g['scores']===[0,0]&&$g['champion']===null&&$g['bank']===0&&$g['matchResults']===[],'reset starts a clean setup');
ok($g['teams']===$old['teams']&&$g['settings']===$old['settings']&&$g['revision']===$revision,'reset preserves teams settings and revision');
ok($g['runNumber']===2&&count($g['completedRuns'])===1&&$g['completedRuns'][0]['winner']===0&&!isset($g['undo']),'reset archives result and clears undo');
ok(!array_intersect($used,questionSetKeys($g))&&$g['reservedQuestionKeys']===[],'reset selects new questions and clears same-run retry keys');
ok(!allowExistingQuestionReservation($g,$used[0]),'same game code cannot reclaim previous-run questions');
$g['reservedQuestionKeys']=questionSetKeys($g);
ok(allowExistingQuestionReservation($g,questionSetKeys($g)[0]),'same-run reservation can be retried');
reject(fn()=>hostAction($g,'reset_game',['confirm'=>'RESET_GAME'],[],$used),'unfinished game cannot reset');
ok(!isset(publicView($g,false)['completedRuns'])&&publicView($g,true)['runNumber']===2,'archive private and new run visible');
$g=freshKnockout(['A','B','C','D']);action($g,'start');threeSweep($g,0);
reject(fn()=>hostAction($g,'reset_game',['confirm'=>'RESET_GAME'],[],questionSetKeys($g)),'semifinal cannot reset before championship');
action($g,'next');threeSweep($g,1);action($g,'next');threeSweep($g,0);
$used=questionSetKeys($g);hostAction($g,'reset_game',['confirm'=>'RESET_GAME'],[],$used);
ok(count(questionSetKeys($g))===3&&!array_intersect($used,questionSetKeys($g))&&count($g['completedRuns'][0]['matchResults'])===3,'full tournament reset archives all matches and uses three new questions');
echo "All $n engine checks passed.\n";
