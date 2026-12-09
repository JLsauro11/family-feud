<?php
declare(strict_types=1);
// Host-owned, reusable audio library. Audio bytes never enter the game-state JSON.
const SB_MAX_BYTES=5*1024*1024;
const SB_MAX_CLIPS=16;
const SB_LIBRARY_BYTES=48*1024*1024;
const SB_TOTAL_BYTES=192*1024*1024;
function sbFail(string $message,int $status=400): never {
    http_response_code($status);header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error'=>$message],JSON_INVALID_UTF8_SUBSTITUTE);exit;
}
function sbSend(array $value): never {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($value,JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR);exit;
}
function sbNow(): int {return (int)floor(microtime(true)*1000);}
function sbMissing(PDOException $e): bool {return (int)($e->errorInfo[1]??0)===1146||(string)$e->getCode()==='42S02';}
function sbSchema(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS feud_soundboard_libraries (
        id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY
    ) ENGINE=InnoDB");
    $pdo->exec("CREATE TABLE IF NOT EXISTS feud_soundboard_clips (
        id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        library_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        label VARCHAR(80) NOT NULL, mime VARCHAR(32) NOT NULL,
        bytes INT UNSIGNED NOT NULL, audio_data MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX library_idx(library_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS feud_soundboard_rooms (
        code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        library_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        seq BIGINT UNSIGNED NOT NULL DEFAULT 0,
        command VARCHAR(8) NOT NULL DEFAULT 'stop',
        clip_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
        event_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
        INDEX library_idx(library_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function sbRoom(PDO $pdo,string $code): ?array {
    $q=$pdo->prepare('SELECT * FROM feud_soundboard_rooms WHERE code=?');$q->execute([$code]);
    $r=$q->fetch(PDO::FETCH_ASSOC);return $r===false?null:$r;
}
// A private, unguessable browser capability. Never include this ID in public JSON.
const SB_LIBRARY_COOKIE='rs8_feud_sound_library';
function sbValidLibraryId(mixed $id): bool {
    return is_string($id)&&preg_match('/^[a-f0-9]{32}$/D',$id)===1&&$id!==str_repeat('0',32);
}
function sbRememberLibrary(string $library): void {
    $_SESSION['soundboard_library']=$library;
    if(($_COOKIE[SB_LIBRARY_COOKIE]??null)!==$library){
        setcookie(SB_LIBRARY_COOKIE,$library,[
            'expires'=>time()+180*86400,'path'=>'/','httponly'=>true,
            'secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','samesite'=>'Strict'
        ]);
    }
}
function sbKnownBrowserLibrary(PDO $pdo): ?string {
    // Prefer the existing session library to migrate uploaded clips unchanged.
    foreach([$_SESSION['soundboard_library']??null,$_COOKIE[SB_LIBRARY_COOKIE]??null] as $candidate){
        if(!sbValidLibraryId($candidate))continue;
        $q=$pdo->prepare('SELECT id FROM feud_soundboard_libraries WHERE id=?');$q->execute([$candidate]);
        if($q->fetchColumn()!==false)return $candidate;
    }
    return null;
}
function sbBrowserLibrary(PDO $pdo): string {
    try{$q=$pdo->prepare('SELECT id FROM feud_soundboard_libraries WHERE id=?');$q->execute([str_repeat('0',32)]);}
    catch(PDOException $e){if(!sbMissing($e))throw $e;sbSchema($pdo);}
    $known=sbKnownBrowserLibrary($pdo);
    if($known!==null){sbRememberLibrary($known);return $known;}
    $library=bin2hex(random_bytes(16));
    $q=$pdo->prepare('INSERT IGNORE INTO feud_soundboard_libraries(id) VALUES (?)');
    $q->execute([str_repeat('0',32)]);$q->execute([$library]);
    sbRememberLibrary($library);
    return $library;
}
function sbHostRoom(PDO $pdo,string $code): array {
    try{$room=sbRoom($pdo,$code);}
    catch(PDOException $e){if(!sbMissing($e))throw $e;sbSchema($pdo);$room=sbRoom($pdo,$code);}
    if($room===null){
        // Link a new game to the existing lobby library; no audio is copied.
        $library=sbBrowserLibrary($pdo);
        $q=$pdo->prepare('INSERT IGNORE INTO feud_soundboard_rooms(code,library_id) VALUES (?,?)');$q->execute([$code,$library]);
        $room=sbRoom($pdo,$code);
    }
    if(!$room)throw new RuntimeException('Soundboard room could not be opened.');
    // Recovering a game explicitly restores its library; ordinary polling of
    // other open games must not change the lobby's chosen library.
    $recover=($_SESSION['soundboard_recover_code']??null)===$code;
    if($recover)unset($_SESSION['soundboard_recover_code']);
    $known=sbKnownBrowserLibrary($pdo);
    sbRememberLibrary($recover||$known===null?$room['library_id']:$known);
    return $room;
}
function sbEvent(?array $room): array {
    return ['seq'=>(int)($room['seq']??0),'command'=>$room['command']??'stop','clipId'=>$room['clip_id']??null,'at'=>(int)($room['event_at']??0),'serverNow'=>sbNow()];
}
function sbClips(PDO $pdo,string $library): array {
    $q=$pdo->prepare('SELECT id,label,mime,bytes FROM feud_soundboard_clips WHERE library_id=? ORDER BY created_at,id');$q->execute([$library]);
    return array_map(fn($r)=>['id'=>$r['id'],'label'=>$r['label'],'mime'=>$r['mime'],'bytes'=>(int)$r['bytes']],$q->fetchAll(PDO::FETCH_ASSOC));
}
function sbResult(PDO $pdo,string $code,string $library,string $csrf): array {
    return ['event'=>sbEvent($code===''?null:sbRoom($pdo,$code)),'clips'=>sbClips($pdo,$library),'csrf'=>$csrf,'maxBytes'=>SB_MAX_BYTES,'maxClips'=>SB_MAX_CLIPS];
}
function sbLock(PDO $pdo,string $id): void {
    $q=$pdo->prepare('SELECT id FROM feud_soundboard_libraries WHERE id=? FOR UPDATE');$q->execute([$id]);
    if($q->fetchColumn()===false)throw new RuntimeException('Soundboard library unavailable.');
}
function sbMime(string $data): ?string {
    if(strlen($data)<16||!class_exists('finfo'))return null;
    $mime=(new finfo(FILEINFO_MIME_TYPE))->buffer($data);
    if($mime==='audio/mpeg'&&(substr($data,0,3)==='ID3'||(ord($data[0])===255&&(ord($data[1])&224)===224)))return 'audio/mpeg';
    if(in_array($mime,['audio/wav','audio/x-wav','audio/vnd.wave'],true)&&substr($data,0,4)==='RIFF'&&substr($data,8,4)==='WAVE')return 'audio/wav';
    if(in_array($mime,['audio/ogg','application/ogg'],true)&&substr($data,0,4)==='OggS'&&(strpos(substr($data,0,4096),'OpusHead')!==false||strpos(substr($data,0,4096),"\x01vorbis")!==false))return 'audio/ogg';
    return null;
}
function sbLabel(mixed $value,string $filename): string {
    if(!is_string($value))$value='';
    $label=trim($value)!==''?$value:pathinfo(basename($filename),PATHINFO_FILENAME);
    if(!preg_match('//u',$label))$label='Sound effect';
    $label=trim(preg_replace('/[\p{Cc}\p{Cf}]+/u',' ',$label)??'');
    preg_match('/^.{0,80}/us',$label,$m);
    return trim($m[0]??'')?:'Sound effect';
}
function sbClipId(mixed $id): string {
    if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))throw new DomainException('Invalid sound effect.');
    return $id;
}
function sbCommand(PDO $pdo,string $code,string $command,?string $id): void {
    $q=$pdo->prepare('UPDATE feud_soundboard_rooms SET seq=seq+1,command=?,clip_id=?,event_at=? WHERE code=?');
    $q->execute([$command,$id,sbNow(),$code]);
}
// Allow the existing CLI-only test suite to exercise validation without a web request.
if(PHP_SAPI==='cli'&&defined('FEUD_TEST_MODE')&&FEUD_TEST_MODE===true)return;
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; sandbox");
ini_set('display_errors','0');
try{
    $method=$_SERVER['REQUEST_METHOD']??'GET';
    if(!in_array($method,['GET','POST'],true))sbFail('Method not allowed.',405);
    $action=$method==='POST'?($_POST['action']??''):($_GET['action']??'state');
    $code=$method==='POST'?($_POST['code']??''):($_GET['code']??'');
    $scope=$method==='POST'?($_POST['scope']??'game'):($_GET['scope']??'game');
    $lobby=$scope==='library';
    if(!is_string($action)||!is_string($code)||!in_array($scope,['game','library'],true)||($lobby?$code!=='':!preg_match('/^[A-F0-9]{10}$/D',$code))){
        if($method==='POST'&&(int)($_SERVER['CONTENT_LENGTH']??0)>SB_MAX_BYTES)sbFail('Upload exceeds the hosting upload limit.',413);
        sbFail('Invalid soundboard request.');
    }
    $host=$method==='POST'||($_GET['view']??'')==='host';
    $private=$lobby||$host;
    if($private){
        ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
        session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','samesite'=>'Strict','path'=>'/']);
        if(!session_start())sbFail('Unable to open host session.',503);
        if(!$lobby&&empty($_SESSION['host'][$code]))sbFail('Host session required.',403);
        if(!isset($_SESSION['soundboard_csrf'])||!is_string($_SESSION['soundboard_csrf']))$_SESSION['soundboard_csrf']=bin2hex(random_bytes(32));
        $csrf=$_SESSION['soundboard_csrf'];
        if($method==='POST'&&(!is_string($_POST['csrf']??null)||!hash_equals($csrf,$_POST['csrf'])))sbFail('Refresh the soundboard and try again.',403);
    }
    $file=__DIR__.'/config.local.php';if(!is_file($file))sbFail('Server setup required.',503);
    $cfg=require $file;
    if(($cfg['soundboard_enabled']??true)!==true)sbFail('Soundboard is disabled on this server.',403);
    $pdo=new PDO($cfg['dsn'],$cfg['user'],$cfg['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    if($lobby){
        $library=sbBrowserLibrary($pdo);$room=null;session_write_close();
    }elseif($host){
        $q=$pdo->prepare('SELECT code FROM feud_games WHERE code=?');$q->execute([$code]);
        if(!$q->fetchColumn())sbFail('Game not found.',404);
        $room=sbHostRoom($pdo,$code);$library=$room['library_id'];session_write_close();
    }else{
        try{$room=sbRoom($pdo,$code);}
        catch(PDOException $e){if(!sbMissing($e))throw $e;$room=null;}
    }
    if($method==='GET'){
        if($action==='state'){
            if($private)sbSend(sbResult($pdo,$code,$library,$csrf));
            sbSend(['event'=>sbEvent($room)]);
        }
        if($action==='clip'){
            if(!$lobby&&!$room)sbFail('Sound not found.',404);
            $id=sbClipId($_GET['id']??null);
            $q=$pdo->prepare('SELECT mime,bytes,audio_data FROM feud_soundboard_clips WHERE id=? AND library_id=?');
            $q->execute([$id,$lobby?$library:$room['library_id']]);$clip=$q->fetch(PDO::FETCH_ASSOC);
            if(!$clip)sbFail('Sound not found.',404);
            if(!in_array($clip['mime'],['audio/mpeg','audio/wav','audio/ogg'],true))sbFail('Invalid sound.',404);
            header('Content-Type: '.$clip['mime']);header('Content-Length: '.(int)$clip['bytes']);
            header('Content-Disposition: inline; filename="sound-effect"');
            // Clip IDs are immutable. Keep private browser caching for instant repeat playback.
            header('Cache-Control: private, max-age=86400, immutable');echo $clip['audio_data'];exit;
        }
        sbFail('Unknown soundboard action.',404);
    }
    // Management is lobby-only; the live game accepts only playback commands.
    if(!in_array($action,$lobby?['upload','delete']:['play','stop'],true))sbFail($lobby?'Use the host console for live playback.':'Manage sound uploads and deletion in the lobby.',405);
    // Validate and read the uploaded audio before acquiring database locks.
    if($action==='upload'){
        $f=$_FILES['audio']??null;
        if(!is_array($f)||($f['error']??null)!==UPLOAD_ERR_OK)sbFail('Choose an audio file within the PHP upload limit.',400);
        if(!is_string($f['tmp_name']??null)||!is_uploaded_file($f['tmp_name']))sbFail('Invalid upload.');
        $size=filesize($f['tmp_name']);
        if(!$size||$size>SB_MAX_BYTES)sbFail('Audio must be 5 MB or smaller.',413);
        $data=file_get_contents($f['tmp_name']);
        if(!is_string($data)||strlen($data)!==$size)sbFail('Could not read the audio.');
        $mime=sbMime($data);if(!$mime)sbFail('Use a valid MP3, WAV or OGG audio file.',415);
        $label=sbLabel($_POST['label']??'',is_string($f['name']??null)?$f['name']:'Sound effect');
    }
    $pdo->beginTransaction();
    if($action==='upload'){
        // The global quota row serializes uploads across libraries; bounded storage
        // even on the passwordless event site. Store only validated audio bytes.
        sbLock($pdo,str_repeat('0',32));sbLock($pdo,$library);
        $q=$pdo->prepare('SELECT COUNT(*) AS n,COALESCE(SUM(bytes),0) AS size FROM feud_soundboard_clips WHERE library_id=?');$q->execute([$library]);$usage=$q->fetch(PDO::FETCH_ASSOC);
        $total=(int)$pdo->query('SELECT COALESCE(SUM(bytes),0) FROM feud_soundboard_clips')->fetchColumn();
        if((int)$usage['n']>=SB_MAX_CLIPS||(int)$usage['size']+$size>SB_LIBRARY_BYTES||$total+$size>SB_TOTAL_BYTES)throw new DomainException('Soundboard storage is full. Delete an unused clip or ask the site administrator.');
        $q=$pdo->prepare('INSERT INTO feud_soundboard_clips(id,library_id,label,mime,bytes,audio_data) VALUES (?,?,?,?,?,?)');
        $q->bindValue(1,bin2hex(random_bytes(16)));$q->bindValue(2,$library);$q->bindValue(3,$label);$q->bindValue(4,$mime);$q->bindValue(5,$size,PDO::PARAM_INT);$q->bindValue(6,$data,PDO::PARAM_LOB);$q->execute();
    }else{
        sbLock($pdo,$library);
        if($action==='stop')sbCommand($pdo,$code,'stop',null);
        else{
            $id=sbClipId($_POST['id']??null);
            $q=$pdo->prepare('SELECT id FROM feud_soundboard_clips WHERE id=? AND library_id=?');$q->execute([$id,$library]);
            if(!$q->fetchColumn())throw new DomainException('Sound effect no longer exists.');
            if($action==='play')sbCommand($pdo,$code,'play',$id);
            else{
                $q=$pdo->prepare("UPDATE feud_soundboard_rooms SET seq=seq+1,command='stop',clip_id=NULL,event_at=? WHERE library_id=? AND clip_id=?");
                $q->execute([sbNow(),$library,$id]);
                $q=$pdo->prepare('DELETE FROM feud_soundboard_clips WHERE id=? AND library_id=?');$q->execute([$id,$library]);
            }
        }
    }
    $pdo->commit();sbSend(sbResult($pdo,$code,$library,$csrf));
}catch(DomainException $e){if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();sbFail($e->getMessage(),409);}
catch(Throwable $e){if(isset($pdo)&&$pdo->inTransaction())$pdo->rollBack();error_log('Soundboard error: '.get_class($e).' at '.basename($e->getFile()).':'.$e->getLine());sbFail('Soundboard unavailable. Check PHP upload limits, fileinfo, and database permissions.',503);}
