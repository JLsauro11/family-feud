<?php
declare(strict_types=1);
// Run only through the local launcher. Never serve private database/session files.
$path=rawurldecode(parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH)?:'/');
$host=strtolower($_SERVER['HTTP_HOST']??'');
if(!preg_match('/^(localhost|127\\.0\\.0\\.1)(:\\d+)?$/D',$host)){
    http_response_code(403);exit('Local access only.');
}
if($path==='/'||$path==='/index.php'||$path==='/api.php'||$path==='/soundboard.php'){
    $data=__DIR__.'/data';
    if(!is_dir($data.'/sessions')&&!mkdir($data.'/sessions',0700,true)&&!is_dir($data.'/sessions')){
        http_response_code(503);exit('Cannot create local data folder.');
    }
    session_save_path($data.'/sessions');
    ini_set('session.gc_maxlifetime','604800');
    ini_set('session.cookie_lifetime','604800');
    require __DIR__.($path==='/'?'/index.php':$path);
    return true;
}
if(preg_match('#^/assets/(app\\.js|soundboard\\.js|style\\.css|showtime\\.css|rs8-logo\\.webp|sounds/[a-z0-9_]+\\.mp3)$#D',$path)&&is_file(__DIR__.$path))return false;
http_response_code(404);header('Content-Type: text/plain; charset=utf-8');exit('Not found.');
