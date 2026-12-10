<?php
declare(strict_types=1);
function fail(string $msg,int $status=400): never { http_response_code($status); echo json_encode(['error'=>$msg],JSON_UNESCAPED_UNICODE); exit; }
function send(array $data): never { echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function nowms(): int { return (int)floor(microtime(true)*1000); }
function insist(bool $test,string $msg): void { if(!$test) throw new DomainException($msg); }
function intRange(mixed $v,int $min,int $max,string $label): int {
    insist(is_int($v) && $v >= $min && $v <= $max,$label.' must be an integer from '.$min.' to '.$max);
    return $v;
}
function cleanText(mixed $v,int $max): string {
    insist(is_string($v),'Text required.');
    $v=trim($v); insist($v!=='' && strlen($v)<=$max,'Text is empty or too long.');
    return $v;
}
function validateQuestions(mixed $qs,int $count,bool $fast=false): array {
    insist(is_array($qs)&&array_is_list($qs)&&count($qs)===$count,"Exactly $count questions required.");
    $out=[];
    foreach($qs as $q){
        insist(is_array($q)&&isset($q['question'],$q['answers'])&&is_array($q['answers'])&&array_is_list($q['answers']),'Invalid question.');
        $a=$q['answers']; insist(count($a)>=($fast?2:3)&&count($a)<=8,'Each question needs 2–8 Fast Money answers or 3–8 regular answers.');
        $answers=[];$total=0;$seen=[];
        foreach($a as $item){
            insist(is_array($item)&&isset($item['text'],$item['points']),'Invalid answer.');
            $t=cleanText($item['text'],180);$p=intRange($item['points'],1,100,'Points');
            $key=strtolower($t);insist(!isset($seen[$key]),'Duplicate answer.');$seen[$key]=true;$total+=$p;
            $answers[]=['text'=>$t,'points'=>$p];
        }
        insist($total<=100,'Survey points must not exceed 100 per question.');
        usort($answers,fn($x,$y)=>$y['points']<=>$x['points']);
        $out[]=['question'=>cleanText($q['question'],400),'answers'=>$answers];
    }
    return $out;
}
function legacySamples(): array {
    $make=fn($q,$a)=>['question'=>$q,'answers'=>array_map(fn($t,$p)=>['text'=>$t,'points'=>$p],array_keys($a),array_values($a))];
    return [
      'rounds'=>[
        $make('Name something people do right after waking up.',['Brush teeth'=>35,'Check phone'=>25,'Take a bath'=>15,'Drink coffee'=>12,'Eat breakfast'=>8,'Make the bed'=>5]),
        $make('Name something people bring to a Christmas party.',['Food'=>32,'Gifts'=>26,'Drinks'=>20,'Camera / phone'=>12,'Games'=>7,'Decorations'=>3]),
        $make('Name a reason someone is late for work.',['Traffic'=>40,'Overslept'=>30,'Vehicle trouble'=>13,'Bad weather'=>9,'Forgot something'=>8]),
        $make('Name something you see at a Filipino fiesta.',['Lechon'=>34,'Food stalls'=>24,'Music'=>19,'Games'=>13,'Decorations'=>10]),
        $make('Name a popular breakfast drink.',['Coffee'=>55,'Milk'=>22,'Juice'=>15,'Tea'=>8])
      ],
      'fast'=>[
        $make('Name a fruit.',['Mango'=>38,'Banana'=>25,'Apple'=>20,'Orange'=>12,'Pineapple'=>5]),
        $make('Name a common pet.',['Dog'=>42,'Cat'=>30,'Fish'=>15,'Bird'=>10,'Rabbit'=>3]),
        $make('Name a hot drink.',['Coffee'=>40,'Tea'=>30,'Hot chocolate'=>20,'Milk'=>10]),
        $make('Name a school subject.',['Math'=>35,'English'=>25,'Science'=>20,'History'=>12,'PE'=>8]),
        $make('Name a way to travel to work.',['Motorcycle'=>34,'Car'=>28,'Jeepney'=>22,'Bus'=>12,'Walk'=>4])
      ]
    ];
}
function samples(): array {
    $make=fn($q,$a)=>['question'=>$q,'answers'=>array_map(fn($t,$p)=>['text'=>$t,'points'=>$p],array_keys($a),array_values($a))];
    return [
      'rounds'=>[
        $make('Magbanggit ng ginagawa agad ng tao pagkagising.',['Nagsisipilyo'=>35,'Tinitingnan ang cellphone'=>25,'Naliligo'=>15,'Umiinom ng kape'=>12,'Kumakain ng almusal'=>8,'Inaayos ang kama'=>5]),
        $make('Magbanggit ng karaniwang dinadala sa Christmas party.',['Pagkain'=>32,'Regalo'=>26,'Inumin'=>20,'Camera / cellphone'=>12,'Palaro'=>7,'Dekorasyon'=>3]),
        $make('Magbanggit ng dahilan kung bakit nahuhuli sa trabaho ang isang tao.',['Trapik'=>40,'Napahaba ang tulog'=>30,'Sira ang sasakyan'=>13,'Masamang panahon'=>9,'May nakalimutan'=>8]),
        $make('Magbanggit ng karaniwang makikita sa piyesta.',['Lechon'=>34,'Tindahan ng pagkain'=>24,'Musika'=>19,'Palaro'=>13,'Palamuti'=>10]),
        $make('Magbanggit ng karaniwang inumin sa almusal.',['Kape'=>55,'Gatas'=>22,'Juice'=>15,'Tsaa'=>8])
      ],
      'fast'=>[
        $make('Magbanggit ng isang prutas.',['Mangga'=>38,'Saging'=>25,'Mansanas'=>20,'Dalandan / orange'=>12,'Pinya'=>5]),
        $make('Magbanggit ng karaniwang alagang hayop.',['Aso'=>42,'Pusa'=>30,'Isda'=>15,'Ibon'=>10,'Kuneho'=>3]),
        $make('Magbanggit ng isang mainit na inumin.',['Kape'=>40,'Tsaa'=>30,'Tsokolate'=>20,'Gatas'=>10]),
        $make('Magbanggit ng asignatura sa paaralan.',['Matematika'=>35,'Ingles'=>25,'Agham'=>20,'Kasaysayan'=>12,'PE'=>8]),
        $make('Magbanggit ng paraan ng pagpasok sa trabaho.',['Motorsiklo'=>34,'Kotse'=>28,'Jeepney'=>22,'Bus'=>12,'Paglalakad'=>4])
      ]
    ];
}
require_once __DIR__.'/question_bank.php';
require_once __DIR__.'/question_history.php';
function questionKey(string $text): string {
    $normalized=trim(preg_replace('/[^\p{L}\p{N}]+/u',' ',$text)??$text);
    return function_exists('mb_strtolower')?mb_strtolower($normalized,'UTF-8'):strtolower($normalized);
}
function isThreeRound(array $s): bool {return ($s['mode']??'legacy')==='three_round';}
function isKnockout(array $s): bool {return ($s['mode']??'legacy')==='knockout';}
function isPointsMode(array $s): bool {return isThreeRound($s)||isKnockout($s);}
const MAX_KNOCKOUT_TEAMS=32;
function matchCount(array $s): int {return count($s['teams'])-1;}
function knockoutSize(int $count): int {
    $size=2;while($size<$count)$size*=2;return $size;
}
// First-round byes are spread through the bracket using standard seed positions.
// For non-power-of-two games, the seed order is randomly drawn once on creation.
function buildKnockoutPlan(int $count,array $draw): array {
    insist($count>=2&&$count<=MAX_KNOCKOUT_TEAMS,'Choose 2 to 32 teams.');
    $size=knockoutSize($count);
    $seeds=[1,2];
    for($n=4;$n<=$size;$n*=2){
        $next=[];foreach($seeds as $seed){$next[]=$seed;$next[]=$n+1-$seed;}$seeds=$next;
    }
    if($count===$size)$seeds=range(1,$size); // Preserve user-entered pairing order.
    $nodes=array_map(fn($seed)=>$seed<=$count?['team'=>$draw[$seed-1]]:null,$seeds);
    $matches=[];$byes=[];
    for($width=$size;$width>=2;$width=intdiv($width,2)){
        $stage=$width===2?'CHAMPIONSHIP':($width===4?'SEMIFINAL':($width===8?'QUARTERFINAL':'ROUND OF '.$width));
        if($count===2)$stage='SINGLE MATCH';
        $next=[];$number=0;
        for($i=0;$i<$width;$i+=2){
            $left=$nodes[$i];$right=$nodes[$i+1];
            if($left===null||$right===null){
                $survivor=$left??$right;
                if($survivor!==null&&$width===$size)$byes[]=$survivor['team'];
                $next[]=$survivor;continue;
            }
            $index=count($matches);++$number;
            $label=$width===2?$stage:$stage.' '.$number;
            $matches[]=['index'=>$index,'stage'=>$stage,'label'=>$label,'sources'=>[$left,$right]];
            $next[]=['winner'=>$index];
        }
        $nodes=$next;
    }
    insist(count($matches)===$count-1,'Invalid tournament bracket.');
    return ['matches'=>$matches,'byes'=>$byes];
}
function knockoutPlan(array $s): array {
    // Previously saved two/four-team games did not store a plan. Their original
    // sequential pairing order can be reconstructed without changing results.
    return $s['bracket']??buildKnockoutPlan(count($s['teams']),range(0,count($s['teams'])-1));
}
function knockoutParticipants(array $s,int $round): array {
    $match=knockoutPlan($s)['matches'][$round];
    $ids=[];
    foreach($match['sources'] as $source){
        if(isset($source['team']))$ids[]=$source['team'];
        else{
            $index=$source['winner'];
            insist(isset($s['matchResults'][$index]['winner']),'Finish the preceding match first.');
            $ids[]=$s['matchResults'][$index]['winner'];
        }
    }
    insist(count($ids)===2&&$ids[0]!==$ids[1],'Invalid match participants.');
    return $ids;
}
function isSuddenDeath(array $s): bool {return !isKnockout($s)&&$s['round']===(isThreeRound($s)?3:4);}
function validateTeamNames(mixed $names,?int $count=null): array {
    insist(is_array($names)&&array_is_list($names)&&count($names)>=2&&count($names)<=MAX_KNOCKOUT_TEAMS&&($count===null||count($names)===$count),'Choose 2 to 32 team names.');
    $out=array_map(fn($name)=>cleanText($name,80),$names);
    $keys=array_map(fn($name)=>function_exists('mb_strtolower')?mb_strtolower(trim(preg_replace('/\\s+/u',' ',$name)??$name),'UTF-8'):strtolower(trim(preg_replace('/\\s+/u',' ',$name)??$name)),$out);
    insist(count(array_unique($keys))===count($out),'Team names must be distinct.');
    return $out;
}
function validateThreeRoundQuestions(mixed $questions,int $count=4): array {
    $out=validateQuestions($questions,$count);
    $keys=[];
    foreach($out as $q){
        $points=array_column($q['answers'],'points');
        insist(array_sum($points)===100&&$points[0]>$points[1],'Each question must have 100 total points and a unique top answer.');
        $keys[]=questionKey($q['question']);
    }
    insist(count(array_unique($keys))===$count&&!in_array('',$keys,true),$count.' distinct questions required.');
    return $out;
}
function randomizedQuestions(array $recent=[],array $avoid=[],bool $three=false,int $matches=0): array {
    $bank=feudQuestionBank();$out=[];
    if($three)$bank=['rounds'=>array_values(array_filter(array_merge($bank['rounds'],$bank['fast']),function($q){
        $p=array_column($q['answers'],'points');return count($p)>=3&&count($p)<=8&&array_sum($p)===100&&$p[0]>$p[1];
    }))];
    $count=$matches>0?$matches:($three?4:5);
    // Started questions are always excluded; unstarted previews are only a preference.
    $used=array_fill_keys($recent,true);$draft=array_fill_keys($avoid,true);
    foreach($bank as $type=>$pool){
        shuffle($pool);
        usort($pool,fn($a,$b)=>(int)isset($draft[questionKey($a['question'])])<=>(int)isset($draft[questionKey($b['question'])]));
        $selected=[];
        foreach($pool as $q){
            $key=questionKey($q['question']);
            if(isset($used[$key]))continue;
            $used[$key]=true;$selected[]=$q;if(count($selected)===$count)break;
        }
        insist(count($selected)===$count,'Not enough unused questions to build a complete game. Add new questions to the bank or enable live AI and try again. Used questions will not be recycled.');
        $out[$type]=$three?validateThreeRoundQuestions($selected,$count):validateQuestions($selected,5,$type==='fast');
    }
    if($three)$out['fast']=[];
    return $out;
}
function generatedQuestions(array $cfg,array $recent,bool $three=false,int $matches=0): ?array {
    // Larger brackets use the offline bank to avoid oversized AI responses/timeouts.
    if($matches>8)return null;
    // Public game creation never incurs API costs unless the server owner opts in.
    $key=$cfg['openai_api_key']??'';
    if(($cfg['ai_questions_enabled']??false)!==true||!is_string($key)||$key===''||!function_exists('curl_init'))return null;
    // Global per-server cooldown prevents rapid public requests from spending API credits.
    $lock=@fopen(sys_get_temp_dir().'/feud-ai-'.hash('sha256',__DIR__).'.lock','c+');
    if(!$lock)return null;
    try {
        if(!flock($lock,LOCK_EX|LOCK_NB))return null;
        rewind($lock);$last=(int)stream_get_contents($lock);
        $cooldown=max(60,(int)($cfg['ai_cooldown_seconds']??300));
        if(time()-$last<$cooldown)return null;
        ftruncate($lock,0);rewind($lock);fwrite($lock,(string)time());fflush($lock);
        $prompt='Create a family-friendly Filipino Family Feud game with exactly five regular survey-style questions (the fifth is sudden death) and five distinct Fast Money questions. All questions and answers in natural Tagalog or common Filipino English. Mix daily life, food, work, family, travel and occasional motorcycle topics. Avoid controversial, personal, or adult topics. Give 4–6 distinct plausible answers per question with positive integer illustrative popularity points summing to exactly 100; no tie for top answer. These are fictional estimates, not actual survey results. Return only a JSON object {"rounds":[{"question":"...","answers":[{"text":"...","points":40}]}],"fast":[...]}. Avoid these normalized recent question texts: '.json_encode(array_slice($recent,0,100),JSON_UNESCAPED_UNICODE);
        if($three)$prompt='Create exactly four distinct, family-friendly Filipino Family Feud survey questions, three scoring rounds and one sudden-death reserve. Natural Tagalog or Filipino English. For every question give 3–8 distinct plausible answers with positive integer illustrative points summing to exactly 100 and a unique highest-ranked answer. No personal, controversial or adult topics. These are fictional estimates, not survey data. Return JSON only: {"rounds":[{"question":"...","answers":[{"text":"...","points":40}]}],"fast":[]}. Avoid these question texts: '.json_encode(array_slice($recent,0,100),JSON_UNESCAPED_UNICODE);
        if($matches>0)$prompt='Create exactly '.$matches.' distinct family-friendly Filipino Family Feud survey questions for separate single-question knockout matches. Each question needs 4–6 plausible distinct answers, positive integer illustrative popularity points summing to exactly 100 and a unique highest-ranked answer. Use natural Tagalog or Filipino English, comparable difficulty, no sensitive topics. These are fictional estimates, not survey results. Return JSON only: {"rounds":[{"question":"...","answers":[{"text":"...","points":40}]}],"fast":[]}. Avoid these normalized question texts: '.json_encode(array_slice($recent,0,100),JSON_UNESCAPED_UNICODE);
        $body=['model'=>(string)($cfg['openai_model']??'gpt-4o-mini'),'messages'=>[['role'=>'system','content'=>'Return valid JSON only. Create safe Filipino survey game questions.'],['role'=>'user','content'=>$prompt]],'response_format'=>['type'=>'json_object'],'max_completion_tokens'=>3000];
        $ch=curl_init('https://api.openai.com/v1/chat/completions');
        if(!$ch)return null;
        try {
            curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>8,CURLOPT_HTTPHEADER=>['Content-Type: application/json','Authorization: Bearer '.$key],CURLOPT_POSTFIELDS=>json_encode($body,JSON_THROW_ON_ERROR)]);
            $raw=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);
        }finally{curl_close($ch);}
        if(!is_string($raw)||$status!==200)return null;
        $res=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
        $data=json_decode($res['choices'][0]['message']['content']??'',true,64,JSON_THROW_ON_ERROR);
        $out=$three?['rounds'=>validateThreeRoundQuestions($data['rounds']??null,$matches>0?$matches:4),'fast'=>[]]:['rounds'=>validateQuestions($data['rounds']??null,5),'fast'=>validateQuestions($data['fast']??null,5,true)];
        $seen=array_fill_keys($recent,true);
        foreach(array_merge($out['rounds'],$out['fast']) as $q){
            $id=questionKey($q['question']);if(isset($seen[$id])||$id==='')return null;$seen[$id]=true;
            $points=array_column($q['answers'],'points');
            if(array_sum($points)!==100||$points[0]<=$points[1])return null;
        }
        return $out;
    }catch(Throwable $e){return null;}
    finally{flock($lock,LOCK_UN);fclose($lock);}
}
function replaceQuestionSet(array &$s,array $cfg,array $recent=[],array $avoid=[]): void {
    $three=isPointsMode($s);$matches=isKnockout($s)?matchCount($s):0;
    $ai=generatedQuestions($cfg,array_values(array_unique(array_merge($avoid,$recent))),$three,$matches);
    $set=$ai??randomizedQuestions($recent,$avoid,$three,$matches);
    $s['rounds']=$set['rounds'];$s['fastQuestions']=$set['fast'];
    $s['questionSource']=$ai!==null?'ai':'bank';
    $s['questionGeneration']=(int)($s['questionGeneration']??0)+1;
}
function translateLegacySamples(array &$s): void {
    // Translate only exact, unchanged original examples. Preserve answer order,
    // revealed indexes, scores, saved game history, and all custom questions.
    $legacy=legacySamples();$tagalog=samples();
    foreach(['rounds'=>'rounds','fastQuestions'=>'fast'] as $field=>$source){
        foreach($s[$field]??[] as $i=>$q){
            if(isset($legacy[$source][$i])&&$q===$legacy[$source][$i]){
                $s[$field][$i]=$tagalog[$source][$i];
            }
        }
    }
    if(isset($s['undo'])&&is_array($s['undo'])) translateLegacySamples($s['undo']);
}
function fresh(array $names,bool $three=false): array {
    $sample=samples();
    return [
      'mode'=>$three?'three_round':'legacy','names'=>$names,'scores'=>[0,0],'phase'=>'setup','round'=>0,'playing'=>null,'control'=>null,
      'buzz'=>null,'faceFirst'=>null,'faceTurn'=>null,'faceRank'=>null,'strikes'=>0,'revealed'=>[],'reviewRevealed'=>[],
      'bank'=>0,'roundWinner'=>null,'winner'=>null,'deadline'=>null,'timerVersion'=>2,'strikePopup'=>null,'revision'=>0,'event'=>'none',
      'runNumber'=>1,'reservedQuestionKeys'=>[],'completedRuns'=>[],
      'rounds'=>$three?array_slice($sample['rounds'],0,4):$sample['rounds'],'fastQuestions'=>$three?[]:$sample['fast'],
      'fastPicks'=>[array_fill(0,5,null),array_fill(0,5,null)],'fastVisible'=>[false,false],
      'settings'=>['target'=>300,'answerSeconds'=>$three?10:5,'stealSeconds'=>$three?10:15,'stealExtra'=>$three,'fast1Seconds'=>20,'fast2Seconds'=>25,'fastTarget'=>200]
    ];
}
function freshKnockout(array $teams): array {
    $teams=validateTeamNames($teams);
    $s=fresh(array_slice($teams,0,2),true);
    $s['mode']='knockout';$s['teams']=$teams;
    $s['matchResults']=[];$s['champion']=null;
    $draw=range(0,count($teams)-1);
    if(knockoutSize(count($teams))!==count($teams))shuffle($draw);
    $s['bracket']=buildKnockoutPlan(count($teams),$draw);
    $s['participants']=knockoutParticipants($s,0);
    $s['names']=array_map(fn($id)=>$teams[$id],$s['participants']);
    $count=matchCount($s);
    $s['rounds']=$count<=4?array_slice($s['rounds'],0,$count):randomizedQuestions([],[],true,$count)['rounds'];
    return $s;
}
function gameFinished(array $s): bool {
    if(isKnockout($s))return $s['phase']==='round_end'&&$s['champion']!==null;
    if(isThreeRound($s))return $s['phase']==='round_end'&&$s['winner']!==null;
    return $s['phase']==='complete';
}
function resetFinishedGame(array &$s,array $cfg,array $usedQuestions): void {
    insist(gameFinished($s),'Finish the entire game or tournament before resetting.');
    $teams=isKnockout($s)?$s['teams']:$s['names'];
    $previous=[
        'run'=>(int)($s['runNumber']??1),'teams'=>$teams,'mode'=>$s['mode']??'legacy',
        'winner'=>isKnockout($s)?$s['champion']:$s['winner'],
        'finalScores'=>$s['scores'],'matchResults'=>$s['matchResults']??[],
        'resetAt'=>nowms()
    ];
    if(!isPointsMode($s))$previous['fastScores']=[fastScore($s,0),fastScore($s,1)];
    $next=isKnockout($s)?freshKnockout($teams):fresh($teams,isThreeRound($s));
    $next['settings']=$s['settings'];
    $next['runNumber']=$previous['run']+1;
    $next['completedRuns']=array_merge($s['completedRuns']??[],[$previous]);
    $next['revision']=$s['revision'];
    $next['questionGeneration']=(int)($s['questionGeneration']??0);
    // Never clear history here. Select from the global unused pool.
    // The old questions are also a preference to avoid after an explicit lobby history reset.
    replaceQuestionSet($next,$cfg,$usedQuestions,questionSetKeys($s));
    $next['event']='game_reset';
    // Assignment happens only after a complete replacement set has been generated.
    // Failed/exhausted generation leaves the completed state intact.
    $s=$next;
}
function multiplier(array $s): int { return isPointsMode($s)?1:[1,1,2,3,3][$s['round']]; }
function question(array $s): array { return $s['rounds'][$s['round']]; }
function alarm(array &$s,int $seconds): void { $s['deadline']=nowms()+1000*$seconds; }
function regularTimerAvailable(array $s): bool {
    return in_array($s['phase'],['play','steal'],true)||($s['phase']==='faceoff'&&$s['faceTurn']!==null);
}
function timerSeconds(array $s): int {
    return $s['phase']==='steal'?$s['settings']['stealSeconds']:$s['settings']['answerSeconds'];
}
function readyTimer(array &$s): void { $s['deadline']=null; }
function normalizeTimer(array &$s): void {
    if(($s['timerVersion']??0)===2)return;
    // Legacy sessions had automatic deadlines; never charge a surprise strike on upgrade.
    if(regularTimerAvailable($s))readyTimer($s);
    $s['timerVersion']=2;$s['strikePopup']=null;
}
function strikePopup(array &$s,int $team,int $count,bool $timeout=false): void {
    $s['strikePopup']=['id'=>$s['revision']+1,'team'=>$team,'count'=>$count,'reason'=>$timeout?'timeout':'wrong','at'=>nowms()];
}
function timerDue(array $s): bool {
    return ($s['timerVersion']??0)===2&&regularTimerAvailable($s)&&is_int($s['deadline'])&&$s['deadline']<=nowms();
}
function startRound(array &$s,int $round): void {
    if(isKnockout($s)){
        $count=matchCount($s);
        insist($round>=0&&$round<$count&&$s['champion']===null,'Tournament is finished.');
        insist(count($s['matchResults'])===$round,'Finish the preceding match first.');
        if($round===0)$s['rounds']=validateThreeRoundQuestions($s['rounds'],$count);
        $s['fastQuestions']=[];
        $ids=knockoutParticipants($s,$round);
        $s['participants']=$ids;$s['names']=[$s['teams'][$ids[0]],$s['teams'][$ids[1]]];
        $s['scores']=[0,0];$s['winner']=null;
    }elseif(isThreeRound($s)){
        insist($round>=0&&$round<=3,'Only three scoring rounds and a tie-breaker are available.');
        if($round===0){$s['rounds']=validateThreeRoundQuestions($s['rounds']);$s['fastQuestions']=[];}
        if($round===3)insist($s['scores'][0]===$s['scores'][1]&&$s['winner']===null,'Tie-breaker requires equal scores.');
    }
    $s['round']=$round;$s['phase']='faceoff';$s['playing']=null;$s['control']=null;
    $s['buzz']=null;$s['faceFirst']=null;$s['faceTurn']=null;$s['faceRank']=null;
    $s['strikes']=0;$s['revealed']=[];$s['reviewRevealed']=[];$s['bank']=0;$s['roundWinner']=null;$s['deadline']=null;$s['strikePopup']=null;
    $s['event']='round';
}
function reveal(array &$s,int $index): void {
    insist(isset(question($s)['answers'][$index]),'Invalid answer.');
    insist(!in_array($index,$s['revealed'],true),'Answer already revealed.');
    $s['revealed'][]=$index;
    if(!(isThreeRound($s)&&isSuddenDeath($s)))$s['bank']+=question($s)['answers'][$index]['points']*multiplier($s);
    $s['event']=$index===0?'top':'correct';
}
function complete(array &$s,int $team): void {
    $s['roundWinner']=$team;$s['deadline']=null;
    $s['phase']='round_end';$s['event']='round_win';
    if(isKnockout($s)){
        insist($s['bank']>0&&count($s['matchResults'])===$s['round'],'Invalid match result.');
        $s['scores'][$team]+=$s['bank'];
        $id=$s['participants'][$team];
        $s['matchResults'][]=['match'=>$s['round'],'participants'=>$s['participants'],'scores'=>$s['scores'],'winner'=>$id];
        if($s['round']===matchCount($s)-1){$s['winner']=$team;$s['champion']=$id;}
    }elseif(isThreeRound($s)){
        if(isSuddenDeath($s)){$s['winner']=$team;return;}
        $s['scores'][$team]+=$s['bank'];
        if($s['round']===2&&$s['scores'][0]!==$s['scores'][1])$s['winner']=$s['scores'][0]>$s['scores'][1]?0:1;
    }else{
        $s['scores'][$team]+=$s['bank'];
        if($s['round']===4||$s['scores'][$team]>=$s['settings']['target'])$s['winner']=$team;
    }
}
function control(array &$s,int $team): void {
    $s['control']=$team;$s['phase']='choose';$s['faceTurn']=null;$s['deadline']=null;$s['event']='control';
}
function faceAnswer(array &$s,?int $index,bool $timeout=false): void {
    insist($s['phase']==='faceoff'&&$s['faceTurn']!==null,'Wait for a buzzer.');
    $team=$s['faceTurn'];$first=$s['faceFirst'];readyTimer($s);
    if(isSuddenDeath($s)){
        if($index===0){reveal($s,0);complete($s,$team);return;}
        $s['event']='wrong';strikePopup($s,$team,1,$timeout);
        if($team===$first){$s['faceTurn']=1-$team;readyTimer($s);}
        else{$s['buzz']=null;$s['faceTurn']=null;$s['faceFirst']=null;$s['deadline']=null;}
        return;
    }
    if($index!==null){
        insist(!in_array($index,$s['revealed'],true),'Answer already revealed.');
        reveal($s,$index);
    } else { $s['event']='wrong';strikePopup($s,$team,1,$timeout); }
    if($index===0){control($s,$team);return;}
    if($team===$first){
        $s['faceRank']=$index;$s['faceTurn']=1-$team;readyTimer($s);return;
    }
    $rank=$s['faceRank'];
    if($index===null&&$rank===null){$s['buzz']=null;$s['faceFirst']=null;$s['faceTurn']=null;$s['deadline']=null;return;}
    control($s,($index!==null&&($rank===null||question($s)['answers'][$index]['points']>question($s)['answers'][$rank]['points']))?$team:$first);
}
function buzzer(array &$s,int $team): void {
    insist($s['phase']==='faceoff'&&$s['buzz']===null&&$s['faceTurn']===null,'Buzzer locked.');
    $s['buzz']=$team;$s['faceFirst']=$team;$s['faceTurn']=$team;$s['faceRank']=null;
    readyTimer($s);$s['event']='buzz';
}
function fastScore(array $s,int $p): int {
    $sum=0;foreach($s['fastPicks'][$p] as $i=>$pick) if($pick!==null) $sum+=$s['fastQuestions'][$i]['answers'][$pick]['points'];
    return $sum;
}
function hostAction(array &$s,string $action,array $b,array $serverCfg=[],array $usedQuestions=[]): void {
    $phase=$s['phase'];
    switch($action){
      case 'reset_game':
        insist(($b['confirm']??null)==='RESET_GAME','Explicit game reset confirmation required.');
        resetFinishedGame($s,$serverCfg,$usedQuestions);
        break;
      case 'configure':
      case 'configure_generate':
      case 'configure_start':
        insist($phase==='setup','Configuration is locked after game start.');
        $names=$b['names']??null;
        if(isKnockout($s)){
            $s['teams']=validateTeamNames($names,count($s['teams']));
            $s['names']=array_map(fn($id)=>$s['teams'][$id],$s['participants']);
        }else{
            insist(is_array($names)&&array_is_list($names)&&count($names)===2,'Two teams required.');
            $s['names']=[cleanText($names[0]??null,80),cleanText($names[1]??null,80)];
        }
        // The streamlined setup no longer submits question data.
        // Preserve existing questions, including previously customized games.
        // Older clients may still submit question arrays; validate them as before.
        if($action!=='configure_generate'){
            if(array_key_exists('rounds',$b))$s['rounds']=isPointsMode($s)?validateThreeRoundQuestions($b['rounds'],isKnockout($s)?matchCount($s):4):validateQuestions($b['rounds'],5);
            if(!isPointsMode($s)&&array_key_exists('fastQuestions',$b))$s['fastQuestions']=validateQuestions($b['fastQuestions'],5,true);
        }
        $cfg=$b['settings']??[];insist(is_array($cfg),'Invalid settings.');
        if(isPointsMode($s)){
            $s['settings']['answerSeconds']=intRange($cfg['answerSeconds']??null,3,60,'Answer seconds');
            $s['settings']['stealSeconds']=$s['settings']['answerSeconds'];
            $s['settings']['stealExtra']=true;
        }else{
            foreach(['target'=>[100,500],'answerSeconds'=>[3,60],'stealSeconds'=>[5,60],'fast1Seconds'=>[10,120],'fast2Seconds'=>[10,120],'fastTarget'=>[50,400]] as $key=>$range)
                $s['settings'][$key]=intRange($cfg[$key]??null,$range[0],$range[1],$key);
            $s['settings']['stealExtra']=($cfg['stealExtra']??false)===true;
        }
        $s['event']='none';
        if($action==='configure_generate'){
            $recent=questionSetKeys($s);
            replaceQuestionSet($s,$serverCfg,$usedQuestions,$recent);
        }
        if($action==='configure_start')startRound($s,0);
        break;
      case 'start':
        insist($phase==='setup','Game already started.');startRound($s,0);break;
      case 'manual_buzz':
        buzzer($s,intRange($b['team']??null,0,1,'Team'));break;
      case 'answer':
        $i=intRange($b['index']??null,0,count(question($s)['answers'])-1,'Answer');
        if($phase==='faceoff'){faceAnswer($s,$i);break;}
        if($phase==='steal'){
            insist(!in_array($i,$s['revealed'],true),'Answer already revealed.');
            if(isPointsMode($s)||$s['settings']['stealExtra']) reveal($s,$i);else $s['revealed'][]=$i;
            complete($s,1-$s['playing']);break;
        }
        insist($phase==='play','Answers not accepted now.');
        reveal($s,$i);
        if(count($s['revealed'])===count(question($s)['answers'])) complete($s,$s['playing']);
        else readyTimer($s);
        break;
      case 'wrong':
        $timeout=($b['timeout']??false)===true;
        if($phase==='faceoff'){faceAnswer($s,null,$timeout);break;}
        if($phase==='steal'){strikePopup($s,1-$s['playing'],1,$timeout);complete($s,$s['playing']);break;}
        insist($phase==='play','No active team turn.');
        $s['strikes']++;$s['event']='wrong';strikePopup($s,$s['playing'],$s['strikes'],$timeout);
        if($s['strikes']===3){$s['phase']='steal';readyTimer($s);$s['event']='strike3';}
        else readyTimer($s);
        break;
      case 'choose':
        insist($phase==='choose','No play/pass decision pending.');
        insist(in_array($b['choice']??null,['play','pass'],true),'Invalid choice.');
        $s['playing']=$b['choice']==='play'?$s['control']:1-$s['control'];$s['phase']='play';$s['event']='play';
        if(count($s['revealed'])===count(question($s)['answers']))complete($s,$s['playing']);
        else readyTimer($s);break;
      case 'review_reveal':
      case 'review_all':
        insist($phase==='round_end','Remaining answers can only be revealed after the round ends.');
        $review=$s['reviewRevealed']??[];
        if($action==='review_reveal'){
            $i=intRange($b['index']??null,0,count(question($s)['answers'])-1,'Answer');
            insist(!in_array($i,$s['revealed'],true)&&!in_array($i,$review,true),'Answer already shown.');
            $review[]=$i;
        }else{
            $remaining=array_values(array_diff(array_keys(question($s)['answers']),$s['revealed'],$review));
            insist(count($remaining)>0,'All answers are already shown.');
            $review=array_merge($review,$remaining);
        }
        // Presentation-only reveal: never change round bank, scores, strikes or winner.
        $s['reviewRevealed']=$review;$s['event']='review_reveal';break;
      case 'next':
        insist($phase==='round_end','Finish the current round first.');
        if(isKnockout($s)){
            insist($s['champion']===null&&$s['round']<matchCount($s)-1,'The tournament is finished.');
            startRound($s,$s['round']+1);
        }elseif(isThreeRound($s)){
            insist($s['winner']===null&&$s['round']<3,'The game is finished.');
            startRound($s,$s['round']+1);
        }elseif($s['winner']!==null){$s['phase']='fast_ready1';$s['deadline']=null;$s['event']='winner';}
        else startRound($s,$s['round']+1);break;
      case 'timer':
        insist(regularTimerAvailable($s),'Select the answering team first.');
        if(($b['stop']??false)===true){
            insist($s['deadline']!==null,'Timer is already stopped.');
            readyTimer($s);
        }else{
            insist($s['deadline']===null,'Timer is already running.');
            alarm($s,timerSeconds($s));
        }
        $s['event']='none';break;
      case 'fast_start':
        insist(in_array($phase,['fast_ready1','fast_ready2'],true),'Fast Money not ready.');
        $p=$phase==='fast_ready1'?0:1;$s['phase']=$p===0?'fast1':'fast2';
        alarm($s,$s['settings'][$p===0?'fast1Seconds':'fast2Seconds']);$s['event']='fast_start';break;
      case 'fast_pick':
        insist(in_array($phase,['fast1','fast2'],true),'Start the player first.');
        $p=$phase==='fast1'?0:1;$q=intRange($b['q']??null,0,4,'Question');
        insist(array_key_exists('pick',$b),'Answer or pass is required.');
        $pick=$b['pick'];
        if($pick!==null){
            $pick=intRange($pick,0,count($s['fastQuestions'][$q]['answers'])-1,'Answer');
            insist($p===0||$pick!==$s['fastPicks'][0][$q],'Duplicate of Player 1. Ask for another answer.');
        }
        $s['fastPicks'][$p][$q]=$pick;$s['event']='none';break;
      case 'fast_finish':
        insist(in_array($phase,['fast1','fast2'],true),'Start the player first.');
        $p=$phase==='fast1'?0:1;$s['fastVisible'][$p]=true;$s['deadline']=null;
        $s['phase']=$p===0?'fast_ready2':'complete';$s['event']=$p===0?'fast_result':(fastScore($s,0)+fastScore($s,1)>=$s['settings']['fastTarget']?'jackpot':'fast_result');break;
      default:throw new DomainException('Unknown action.');
    }
}
function undoAction(array &$s): void {
    insist(isset($s['undo']),'Nothing to undo.');
    $revision=$s['revision'];$reserved=$s['reservedQuestionKeys']??null;$s=$s['undo'];
    // Undoing a start may re-enter setup. Preserve only this run's already
    // reserved keys so a retry is legal but previous completed runs stay blocked.
    if($reserved!==null)$s['reservedQuestionKeys']=$reserved;
    normalizeTimer($s);$s['revision']=$revision;
    // Regular turns return to READY; Fast Money keeps its original absolute deadline.
    // Undo must never grant extra time or leave an active bonus round without a timer.
    if(!in_array($s['phase'],['fast1','fast2'],true))$s['deadline']=null;
    $s['strikePopup']=null;$s['event']='undo';
}
function expireTimer(array &$s): bool {
    if(!timerDue($s))return false;
    $old=$s;unset($old['undo']);
    // The exact same rule as a manual wrong answer; readyTimer prevents repeat expiry.
    hostAction($s,'wrong',['timeout'=>true]);
    $s['undo']=$old;$s['revision']++;
    return true;
}
function storeState(PDO $pdo,string $code,array $s): void {
    $stmt=$pdo->prepare('UPDATE feud_games SET state=? WHERE code=?');
    $stmt->execute([json_encode($s,JSON_THROW_ON_ERROR),$code]);
}
function publicView(array $s,bool $host): array {
    normalizeTimer($s);
    translateLegacySamples($s);
    $q=question($s);$review=$s['reviewRevealed']??[];
    // Explicit allowlist: never expose private question banks, undo snapshots or old tokens.
    $out=array_intersect_key($s,array_flip(['names','scores','phase','round','playing','control','faceTurn','strikes','bank','roundWinner','winner','deadline','revision','event','strikePopup','fastVisible']));
    $out['mode']=isKnockout($s)?'knockout':(isThreeRound($s)?'three_round':'legacy');
    $out['runNumber']=(int)($s['runNumber']??1);
    if(isKnockout($s)){
        foreach(['teams','participants','matchResults','champion'] as $field)$out[$field]=$s[$field];
        $out['bracket']=knockoutPlan($s);
    }
    $out['strikePopup']=$s['strikePopup']??null;
    $out['settings']=['fastTarget'=>$s['settings']['fastTarget']];
    if($host)$out['settings']=$s['settings'];
    $out['question']=$host?$q['question']:null;$out['multiplier']=multiplier($s);
    $out['timerAvailable']=regularTimerAvailable($s);$out['timerSeconds']=timerSeconds($s);
    $out['answers']=array_map(function($a,$i)use($s,$host,$review){
        $guessed=in_array($i,$s['revealed'],true);
        $reviewed=in_array($i,$review,true);
        $shown=$guessed||$reviewed;
        return ['text'=>$host||$shown?$a['text']:null,'points'=>$host||$shown?$a['points']:null,'revealed'=>$guessed,'reviewed'=>$reviewed,'shown'=>$shown];
    },$q['answers'],array_keys($q['answers']));
    $out['fastRows']=[];
    foreach($s['fastQuestions'] as $i=>$fq){
        $row=['question'=>$host?$fq['question']:null,'players'=>[]];
        foreach([0,1] as $p){
            $pick=$s['fastPicks'][$p][$i];$visible=$host||$s['fastVisible'][$p];
            $row['players'][]=['text'=>$visible&&$pick!==null?$fq['answers'][$pick]['text']:null,'points'=>$visible&&$pick!==null?$fq['answers'][$pick]['points']:0,'visible'=>$visible];
        }
        $out['fastRows'][]=$row;
    }
    $out['fastScores']=array_map(fn($p)=>($host||$s['fastVisible'][$p])?fastScore($s,$p):0,[0,1]);
    $out['serverNow']=nowms();
    if($host){$out['completedRuns']=$s['completedRuns']??[];$out['rounds']=$s['rounds'];$out['fastQuestions']=$s['fastQuestions'];$out['fastPicks']=$s['fastPicks'];$out['canUndo']=isset($s['undo']);$out['questionSource']=$s['questionSource']??'saved';$out['questionGeneration']=(int)($s['questionGeneration']??0);}
    return $out;
}
// The CLI-only guard permits real engine regression tests without a web session or database.
if(PHP_SAPI==='cli' && defined('FEUD_TEST_MODE') && FEUD_TEST_MODE===true)return;
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
ini_set('display_errors','0');
ini_set('session.use_strict_mode','1');
ini_set('session.use_only_cookies','1');
session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off','samesite'=>'Strict','path'=>'/']);
if(!session_start())fail('Unable to open server session. Check PHP session configuration.',503);
try {
    $configFile=__DIR__.'/config.local.php';
    if(!is_file($configFile)) fail('Server setup required. See README.md.',503);
    $cfg=require $configFile;
    if(!is_array($cfg)||!is_string($cfg['dsn']??null)||!is_string($cfg['user']??null)||!is_string($cfg['password']??null)) fail('Configure the database connection.',503);
    $pdo=new PDO($cfg['dsn'],$cfg['user'],$cfg['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    $method=$_SERVER['REQUEST_METHOD'];$b=[];
    if($method==='POST'){
        if(!str_starts_with(strtolower($_SERVER['CONTENT_TYPE']??''),'application/json'))fail('JSON required.',415);
        $raw=file_get_contents('php://input',false,null,0,262145);
        if(strlen($raw)>262144)fail('Request too large.',413);
        $b=json_decode($raw,true,64,JSON_THROW_ON_ERROR);if(!is_array($b)||array_is_list($b))fail('Invalid request.');
    } elseif($method!=='GET')fail('Method not allowed.',405);
    $action=$method==='GET'?'state':($b['action']??'');
    $rawCode=$b['code']??$_GET['code']??'';
    if(!is_string($action)||!is_string($rawCode))fail('Invalid action or game code.');
    $code=strtoupper(trim($rawCode));
    // Confirmation-only testing operation, also available when the bank is exhausted.
    // The server owner can disable global history resets before the live event.
    if($action==='reset_history'){
        if($method!=='POST')fail('POST required.',405);
        if($code!=='')fail('Reset Question History is available only from the main lobby.',400);
        if(($b['confirm']??null)!=='RESET')fail('Explicit reset confirmation required.',400);
        if(questionHistoryResetAccess($cfg)!=='allowed'){
            session_write_close();
            fail('Question history reset is disabled on this server.',403);
        }
        session_write_close();
        $cleared=resetQuestionHistory($pdo);
        send(['reset'=>true,'cleared'=>$cleared]);
    }
    if(in_array($action,['create','recover'],true)){
        if($method!=='POST')fail('POST required.',405);
        // Creating a new game grants host rights only to this browser's session.
        // A public audience code never grants rights to an existing game.
        if($action==='create'){
            $names=$b['names']??['Team A','Team B'];
            $s=freshKnockout(validateTeamNames($names));
            ensureQuestionHistory($pdo);
            replaceQuestionSet($s,$cfg,usedQuestionKeys($pdo));

            $code=strtoupper(bin2hex(random_bytes(5)));
            $payload=json_encode($s,JSON_THROW_ON_ERROR);
            try {
                $stmt=$pdo->prepare('INSERT INTO feud_games(code,state) VALUES (?,?)');
                $stmt->execute([$code,$payload]);
            } catch(PDOException $e) {
                // Initialize the schema only if the table does not already exist.
                // Never overwrite existing data.
                if((int)($e->errorInfo[1]??0)!==1146 && (string)$e->getCode()!=='42S02') throw $e;
                $pdo->exec("CREATE TABLE IF NOT EXISTS feud_games (
                    code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
                    state LONGTEXT NOT NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
                $stmt=$pdo->prepare('INSERT INTO feud_games(code,state) VALUES (?,?)');
                $stmt->execute([$code,$payload]);
            }
        }else{
            insist(preg_match('/^[A-F0-9]{10}$/D',$code)===1,'Invalid game code.');
            // Existing host sessions resume without a password. Other browsers
            // must prove admin access using the optional configured recovery password.
            if(empty($_SESSION['host'][$code])){
                $pass=$b['password']??null;
                $admin=$cfg['admin_password']??null;
                if(!is_string($admin)||strlen($admin)<16||$admin==='REPLACE_WITH_A_LONG_RANDOM_PASSWORD'||!is_string($pass)||!hash_equals($admin,$pass)){
                    session_write_close();usleep(400000);
                    fail('Use the original host browser, or open the optional recovery section and enter the configured admin password.',403);
                }
            }
            $stmt=$pdo->prepare('SELECT code FROM feud_games WHERE code=?');$stmt->execute([$code]);if(!$stmt->fetchColumn())fail('Game not found.',404);
        }
        if(empty($_SESSION['host'][$code])){
            if(!session_regenerate_id(true))fail('Unable to secure host session. Please try again.',503);
            $_SESSION['host'][$code]=true;
        }
        if($action==='recover')$_SESSION['soundboard_recover_code']=$code;
        else unset($_SESSION['soundboard_recover_code']);
        session_write_close();send(['code'=>$code]);
    }
    if(!preg_match('/^[A-F0-9]{10}$/D',$code))fail('Invalid game code.');
    $host=!empty($_SESSION['host'][$code]);session_write_close();
    if($method==='GET'){
        $stmt=$pdo->prepare('SELECT state FROM feud_games WHERE code=?');$stmt->execute([$code]);$raw=$stmt->fetchColumn();
        if(!$raw)fail('Game not found.',404);
        $requestedHost=($_GET['view']??'')==='host';
        if($requestedHost&&!$host)fail('Host login required. Recover from the lobby.',403);
        $s=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
        // Ordinary polling is read-only. Only upgrade or a due deadline requires a row lock.
        if(($s['timerVersion']??0)!==2||timerDue($s)){
            $pdo->beginTransaction();
            $stmt=$pdo->prepare('SELECT state FROM feud_games WHERE code=? FOR UPDATE');$stmt->execute([$code]);$raw=$stmt->fetchColumn();
            if(!$raw){$pdo->rollBack();fail('Game not found.',404);}
            $s=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
            $legacy=($s['timerVersion']??0)!==2;
            normalizeTimer($s);
            if($legacy)$s['revision']++;
            $expired=expireTimer($s);
            if($legacy||$expired)storeState($pdo,$code,$s);
            $pdo->commit();
        }
        send(publicView($s,$requestedHost&&$host));
    }
    if($action==='buzz')fail('Mobile buzzers are disabled. Use the external buzzer and host controls.',410);
    if(!$host)fail('Host login required.',403);
    // Initialize/backfill outside the game transaction; never run schema DDL under a game lock.
    if(in_array($action,['configure_generate','configure_start','start','reset_game'],true))ensureQuestionHistory($pdo);
    $pdo->beginTransaction();
    $stmt=$pdo->prepare('SELECT state FROM feud_games WHERE code=? FOR UPDATE');$stmt->execute([$code]);$raw=$stmt->fetchColumn();
    if(!$raw){$pdo->rollBack();fail('Game not found.',404);}
    $s=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
    translateLegacySamples($s);
    normalizeTimer($s);
    // Settle an expired timer before accepting a late answer or a second manual strike.
    // The row is locked, so competing screens cannot record the same expiry twice.
    if(expireTimer($s)){
        storeState($pdo,$code,$s);$pdo->commit();
        fail('Time is up. The automatic strike has already been recorded.',409);
    }
    // All game-changing actions require the authenticated host session.
    insist(($b['revision']??null)===$s['revision'],'Game changed. Refresh and try again.');
    $starting=in_array($action,['configure_start','start'],true);
    $usedQuestions=in_array($action,['configure_generate','reset_game'],true)?usedQuestionKeys($pdo):[];
    if($action==='reset_game'){
        // Reset is a new run under the same session code. Never create an undo
        // snapshot across the run boundary; prior results are archived instead.
        hostAction($s,$action,$b,$cfg,$usedQuestions);
    }elseif($action==='undo'){
        undoAction($s);
    }else{
        // Timer controls do not replace the last gameplay undo point.
        if($action==='timer')hostAction($s,$action,$b);
        else{$old=$s;unset($old['undo']);unset($b['timeout']);hostAction($s,$action,$b,$action==='configure_generate'?$cfg:[],$usedQuestions);$s['undo']=$old;}
    }
    // Claim the selected questions atomically with the game start. A competing game
    // using any of them rolls back in full; preview/save/undo never frees a claim.
    if($starting)reserveStartedQuestions($pdo,$code,$s);
    $s['revision']++;
    storeState($pdo,$code,$s);$pdo->commit();
    send(publicView($s,true));
} catch(DomainException $e){
    if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();fail($e->getMessage(),409);
} catch(JsonException $e){
    if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();fail('Invalid JSON.',400);
} catch(PDOException $e){
    if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();
    // Keep connection strings, usernames and raw database messages out of HTTP responses.
    $driver=(int)($e->errorInfo[1]??0);
    $sqlstate=(string)($e->errorInfo[0]??$e->getCode());
    error_log('Family Feud database error: SQLSTATE '.$sqlstate.' / driver '.$driver);
    $message=match($driver){
        1044 => 'Database access denied (1044). Assign the MySQL user to the correct database in Hostinger.',
        1045,1698 => 'Database login rejected ('.$driver.'). Check the exact MySQL username and password in config.local.php.',
        1046,1049 => 'Database not found ('.$driver.'). Check the complete database name in config.local.php.',
        2002,2003,2005,2006,2013 => 'Database connection unavailable ('.$driver.'). Check the MySQL host and server availability.',
        1142,1143,1227 => 'Database permission denied ('.$driver.'). Grant SELECT, INSERT, UPDATE and CREATE permissions (DELETE is also required for question history reset), or import database/schema.sql manually.',
        1146 => 'Game table missing (1146). Import database/schema.sql in phpMyAdmin, then create a game.',
        1054,1136,1364 => 'Database schema mismatch ('.$driver.'). Check that the game and question history tables match database/schema.sql. Do not delete existing games.',
        default => $sqlstate==='42S02'?'Game table missing. Import database/schema.sql in phpMyAdmin.':
            (str_contains(strtolower($e->getMessage()),'could not find driver')?'PDO MySQL driver is missing. Enable pdo_mysql in the PHP configuration.':'Database operation failed (SQLSTATE '.$sqlstate.', code '.$driver.'). Check the Hostinger PHP error log.')
    };
    fail($message,503);
} catch(Throwable $e){
    if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();
    error_log('Family Feud runtime error: '.get_class($e).' at '.basename($e->getFile()).':'.$e->getLine());
    fail('PHP runtime error. Check the PHP error log and confirm PHP 8.1+ is enabled.',500);
}
