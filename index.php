<?php
declare(strict_types=1);
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: SAMEORIGIN');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#081021">
<title>Family Feud | Live Game</title>
<link rel="stylesheet" href="assets/style.css?v=<?= (int) filemtime(__DIR__ . '/assets/style.css') ?>">
<script defer src="assets/app.js?v=<?= (int) filemtime(__DIR__ . '/assets/app.js') ?>"></script>
</head><body>
<header id="top"><a class="brand" href="index.php"><span class="mark">FF</span><span>FAMILY <b>FEUD</b><small>LIVE SURVEY GAME</small></span></a><div class="top-actions"><span id="connection" class="connection">Connecting…</span><button id="sound" class="ghost" type="button">Sound: Off</button><button id="fullscreen" class="ghost" type="button">Fullscreen</button></div></header>
<main id="app" aria-live="off"><section class="loading"><h1>Family Feud</h1><p>Loading game…</p></section></main>
<div id="toast" role="status" aria-live="polite"></div>
<noscript><p>Enable JavaScript to play.</p></noscript>
</body></html>
