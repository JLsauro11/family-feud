<?php
declare(strict_types=1);
function offlineSchema(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS feud_games (
        code TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS feud_question_history (
        question_key TEXT PRIMARY KEY NOT NULL, question_text TEXT NOT NULL,
        game_code TEXT NOT NULL, used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS feud_soundboard_libraries (id TEXT PRIMARY KEY NOT NULL);
    CREATE TABLE IF NOT EXISTS feud_soundboard_clips (
        id TEXT PRIMARY KEY NOT NULL, library_id TEXT NOT NULL,
        label TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
        audio_data BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS feud_clips_library_idx ON feud_soundboard_clips(library_id);
    CREATE TABLE IF NOT EXISTS feud_soundboard_rooms (
        code TEXT PRIMARY KEY NOT NULL, library_id TEXT NOT NULL,
        seq INTEGER NOT NULL DEFAULT 0, command TEXT NOT NULL DEFAULT 'stop',
        clip_id TEXT, event_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS feud_rooms_library_idx ON feud_soundboard_rooms(library_id);");
}
function offlineDatabase(array $cfg): PDO {
    $pdo=new PDO($cfg['dsn'],null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_TIMEOUT=>5]);
    $pdo->exec('PRAGMA busy_timeout=5000');
    $pdo->exec('PRAGMA journal_mode=WAL');
    $pdo->exec('PRAGMA synchronous=FULL');
    offlineSchema($pdo);
    return $pdo;
}
