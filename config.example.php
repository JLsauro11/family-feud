<?php
declare(strict_types=1);
return [
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
    'user' => 'YOUR_DATABASE_USER',
    'password' => 'YOUR_DATABASE_PASSWORD',
    'soundboard_enabled' => true, // Set false to disable uploads and manual soundboard playback.
    'ai_questions_enabled' => false,
    'openai_api_key' => '', // Server only; never commit a real key.
    'openai_model' => 'gpt-4o-mini',
    'ai_cooldown_seconds' => 300,
    // testing = confirmation-only reset; disabled = no resets (recommended for live events).
    'question_history_reset_mode' => 'testing',
    'admin_password' => 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD',
];
