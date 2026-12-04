<?php
declare(strict_types=1);
return [
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
    'user' => 'YOUR_DATABASE_USER',
    'password' => 'YOUR_DATABASE_PASSWORD',
    'ai_questions_enabled' => false,
    'openai_api_key' => '', // Server only; never commit a real key.
    'openai_model' => 'gpt-4o-mini',
    'ai_cooldown_seconds' => 300,
    // admin = password-protected, testing = passwordless on restricted sites, disabled = no resets.
    'question_history_reset_mode' => 'admin',
    'admin_password' => 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD',
];
