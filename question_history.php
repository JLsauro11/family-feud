<?php
declare(strict_types=1);

// One permanent, shared history. No FK: deleting a game must not free its questions.
function questionHistoryDDL(): string {
    return "CREATE TABLE IF NOT EXISTS feud_question_history (
        question_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        question_text TEXT NOT NULL,
        game_code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        used_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
}
function questionSetKeys(array $s): array {
    $keys=[];
    foreach(['rounds','fastQuestions'] as $field){
        foreach($s[$field]??[] as $q){
            if(is_array($q)&&is_string($q['question']??null)){
                $key=questionKey($q['question']);if($key!=='')$keys[]=$key;
            }
        }
    }
    return $keys;
}
function questionHistoryMissing(PDOException $e): bool {
    return (int)($e->errorInfo[1]??0)===1146||(string)$e->getCode()==='42S02';
}
function insertHistoryKey(PDO $pdo,string $key,string $code,bool $strict,bool $allowSameOwner=true): void {
    $hash=hash('sha256',$key);
    $stmt=$pdo->prepare('INSERT INTO feud_question_history(question_key,question_text,game_code) VALUES (?,?,?)');
    try{$stmt->execute([$hash,$key,$code]);}
    catch(PDOException $e){
        if((int)($e->errorInfo[1]??0)!==1062)throw $e;
        if(!$strict)return; // Historical duplicates keep their first recorded owner.
        $owner=$pdo->prepare('SELECT game_code FROM feud_question_history WHERE question_key=? FOR UPDATE');
        $owner->execute([$hash]);
        insist($allowSameOwner&&$owner->fetchColumn()===$code,'A question in this set was already used in a previous game. Generate Random Questions and review the new set before starting.');
    }
}
function ensureQuestionHistory(PDO $pdo): void {
    // This migration runs outside the gameplay transaction. Its marker and
    // backfill commit together. Concurrent migrations serialize on the marker.
    $marker=str_repeat('0',64);
    try{
        $stmt=$pdo->prepare('SELECT question_key FROM feud_question_history WHERE question_key=?');
        $stmt->execute([$marker]);
        if($stmt->fetchColumn()!==false)return;
    }catch(PDOException $e){
        if(!questionHistoryMissing($e))throw $e;
        $pdo->exec(questionHistoryDDL());
    }
    $pdo->beginTransaction();
    try{
        $stmt=$pdo->prepare('INSERT INTO feud_question_history(question_key,question_text,game_code) VALUES (?,?,?)');
        try{$stmt->execute([$marker,'','0000000000']);}
        catch(PDOException $e){
            if((int)($e->errorInfo[1]??0)!==1062)throw $e;
            $pdo->commit();return;
        }
        $games=[];
        try{$games=$pdo->query('SELECT code,state FROM feud_games')->fetchAll(PDO::FETCH_ASSOC);}
        catch(PDOException $e){if(!questionHistoryMissing($e))throw $e;}
        foreach($games as $row){
            $s=json_decode($row['state'],true,64,JSON_THROW_ON_ERROR);
            if(!is_array($s))throw new RuntimeException('Invalid saved game state during question history migration.');
            // Unstarted drafts were never played. An old undo snapshot can also
            // show a started game; record both original and translated wording.
            foreach([$s,$s['undo']??null] as $old){
                if(!is_array($old)||!isset($old['phase'])||$old['phase']==='setup')continue;
                $keys=questionSetKeys($old);
                translateLegacySamples($old);
                $keys=array_unique(array_merge($keys,questionSetKeys($old)));
                sort($keys,SORT_STRING);
                foreach($keys as $key)insertHistoryKey($pdo,$key,$row['code'],false);
            }
        }
        $pdo->commit();
    }catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
function usedQuestionKeys(PDO $pdo): array {
    $stmt=$pdo->prepare('SELECT question_text FROM feud_question_history WHERE question_key<>? ORDER BY used_at DESC');
    $stmt->execute([str_repeat('0',64)]);
    return $stmt->fetchAll(PDO::FETCH_COLUMN);
}
// Testing reset is confirmation-only. Honor an explicit disabled setting.
// Accept the previous admin mode as an alias so existing deployments need no config edit.
function questionHistoryResetAccess(array $cfg): string {
    $mode=$cfg['question_history_reset_mode']??'testing';
    return in_array($mode,['testing','admin'],true)?'allowed':'disabled';
}
function lockQuestionHistory(PDO $pdo): void {
    if(!$pdo->inTransaction())throw new LogicException('History lock requires a transaction.');
    $stmt=$pdo->prepare('SELECT question_key FROM feud_question_history WHERE question_key=? FOR UPDATE');
    $stmt->execute([str_repeat('0',64)]);
    if($stmt->fetchColumn()===false)throw new RuntimeException('Question history migration marker missing.');
}
function resetQuestionHistory(PDO $pdo): int {
    ensureQuestionHistory($pdo);
    $pdo->beginTransaction();
    try{
        // Serialize resets with game starts. Never remove the migration marker:
        // previously played games must not be backfilled after a deliberate reset.
        lockQuestionHistory($pdo);
        $stmt=$pdo->prepare('DELETE FROM feud_question_history WHERE question_key<>?');
        $stmt->execute([str_repeat('0',64)]);
        $count=$stmt->rowCount();
        $pdo->commit();
        return $count;
    }catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
function allowExistingQuestionReservation(array $s,string $key): bool {
    // Old saved games may predate this field. New runs can retry only the keys
    // reserved in that specific run, not all keys with the shared session code.
    return !array_key_exists('reservedQuestionKeys',$s)||in_array($key,$s['reservedQuestionKeys'],true);
}
function reserveStartedQuestions(PDO $pdo,string $code,array &$s): void {
    if(!$pdo->inTransaction())throw new LogicException('Question history must be saved with the game start.');
    lockQuestionHistory($pdo);
    $keys=questionSetKeys($s);
    $expected=isKnockout($s)?matchCount($s):(isThreeRound($s)?4:10);
    insist(count($keys)===$expected&&count(array_unique($keys))===$expected,'The selected set must contain '.$expected.' distinct questions. Generate Random Questions before starting.');
    // Consistent insertion order reduces deadlocks on overlapping sets.
    sort($keys,SORT_STRING);
    foreach($keys as $key)insertHistoryKey($pdo,$key,$code,true,allowExistingQuestionReservation($s,$key));
    $s['reservedQuestionKeys']=$keys;
}
