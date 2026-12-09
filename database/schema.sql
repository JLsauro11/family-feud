CREATE TABLE IF NOT EXISTS feud_games (
    code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    state LONGTEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Retains every question selected by a successfully started game.
-- The migration marker and old-game backfill are initialized by the API.
CREATE TABLE IF NOT EXISTS feud_question_history (
    question_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    question_text TEXT NOT NULL,
    game_code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    used_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reusable host soundboard library, per-game playback state and bounded audio storage.
CREATE TABLE IF NOT EXISTS feud_soundboard_libraries (
    id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS feud_soundboard_clips (
    id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    library_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    label VARCHAR(80) NOT NULL, mime VARCHAR(32) NOT NULL,
    bytes INT UNSIGNED NOT NULL, audio_data MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX library_idx(library_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS feud_soundboard_rooms (
    code CHAR(10) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    library_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    seq BIGINT UNSIGNED NOT NULL DEFAULT 0,
    command VARCHAR(8) NOT NULL DEFAULT 'stop',
    clip_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
    event_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
    INDEX library_idx(library_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
