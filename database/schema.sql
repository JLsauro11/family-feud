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
