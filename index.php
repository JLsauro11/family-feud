<?php
declare(strict_types=1);
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: SAMEORIGIN');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="fil"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080809">
<title>RS8 Family Feud | Live Game</title>
<link rel="stylesheet" href="assets/style.css?v=<?= (int) filemtime(__DIR__ . '/assets/style.css') ?>">
<link rel="stylesheet" href="assets/showtime.css?v=<?= (int) filemtime(__DIR__ . '/assets/showtime.css') ?>">
<script defer src="assets/app.js?v=<?= (int) filemtime(__DIR__ . '/assets/app.js') ?>"></script>
</head><body>
<header id="top"><a class="brand" href="index.php"><img class="brand-logo" src="assets/rs8-logo.webp" width="144" height="48" alt="RS8 Taiwan Speed Factory"><span>FAMILY <b>FEUD</b><small>RS8 LIVE GAME SHOW</small></span></a><div class="top-actions"><span id="connection" class="connection">Connecting…</span><button id="sound" class="ghost" type="button">Sound: Off</button><label class="volume-control" for="volume">Volume <input id="volume" type="range" min="0" max="100" value="90" aria-label="Sound volume"><output id="volume-value" for="volume">90%</output></label><button id="fullscreen" class="ghost" type="button">Fullscreen</button></div></header>
<main id="app" aria-live="off" data-sounds="<?= htmlspecialchars(json_encode(array_values(array_filter(['buzz','correct','top','wrong','strike3','round','round_win','winner','fast_start','fast_result','jackpot','time','countdown','steal'], fn($name)=>is_file(__DIR__.'/assets/sounds/'.$name.'.mp3')))), ENT_QUOTES, 'UTF-8') ?>"><section class="loading"><h1>Family Feud</h1><p>Loading game…</p></section></main>
<div id="show-celebration" class="show-celebration" hidden aria-hidden="true"></div>
<div id="strike-popup" class="strike-popup" hidden role="status" aria-live="assertive">
  <div class="strike-popup-card">
    <div id="strike-popup-team" class="strike-popup-team"></div>
    <div id="strike-popup-marks" class="strike-popup-marks"></div>
    <div id="strike-popup-message" class="strike-popup-message"></div>
  </div>
</div>
<div id="toast" role="status" aria-live="polite"></div>
<noscript><p>Enable JavaScript to play.</p></noscript>
</body></html>
