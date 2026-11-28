# Family Feud — Live Event Game

A self-hosted, multi-device survey game for live events. Host controls are private; the audience sees a synchronized scoreboard and teams use separate mobile buzzer links.

## Install on Hostinger

1. Deploy the repository's main branch to a PHP 8.1+ website (PHP PDO MySQL enabled). No Node.js or build step.
2. Create a MySQL database and database user in hPanel. Import `database/schema.sql` using phpMyAdmin.
3. Copy `config.example.php` to `config.local.php` on the server only. Fill in the database settings and a long unique admin password. Do not commit local credentials.
4. Open the site's `index.php` and create a game using the admin password. The host page provides separate display and team buzzer links.
5. Open the display link on the LED wall, activate sound with the on-screen button, then use fullscreen. Open each team's unique buzzer link on a phone.

## Game controls

- Two teams; configurable names, 4 regular rounds (1x, 1x, 2x, 3x), 300-point goal.
- Face-off: first buzzer locks; reveal the first answer, then either accept control if it is the top answer or give the other team a chance to beat it. Host selects Play or Pass.
- Regular play: reveal valid answers, add strikes for wrong answers or expired timers. After 3 strikes, one steal attempt. Successful steal awards the bank (optionally including the steal answer's points). Failed steal awards the playing team. Round bank is transferred only once.
- Sudden death: if neither team reaches 300 after four rounds, the first team to identify the top answer wins the main game.
- Fast Money: host chooses two players from the winning team, asks five questions each (20 and 25 seconds), prevents duplicate answers, and reveals results. Combined 200 points wins.
- Built-in example questions use fictional survey data. The host can replace them with actual survey data in the question editor before beginning.
- Server-authoritative state, atomic buzzers, automatic persistence, configurable timer durations, undo for host actions, generated browser sound effects, responsive layout.
- Synchronization uses short polling (no WebSocket service required). Timer expiry is displayed; the host adjudicates strikes and answers. The first buzzer reaching the server wins; network latency can affect fairness.

## Security and deployment

Use HTTPS. Keep admin credentials private, share team links only with the relevant teams, and do not share the host browser session. The public display never receives unrevealed answers. Host authorization uses a server-side PHP session. Only the host can modify game settings or scores. Local configuration is excluded from Git. The database retains game sessions until deleted by an administrator. If PHP is not executing, do not expose the deployment.

This is an independent survey game implementation; sample content is illustrative and no official show media are included.


## RS8 event edition (v1.1)

The uploaded RS8 logo is used as a small compressed WebP asset, with a black, silver and racing red interface. Built-in questions and answers are in Filipino. Existing games using the exact original English examples are translated without changing indexes or scores; edited/custom questions are not replaced. Points are illustrative, not real survey results.

### Sound settings

Click **Sound: Off** to enable sound on the LED wall or host computer, then adjust the volume slider. Use just one audible device to avoid duplicate playback. The default original game-show cues are generated locally using Web Audio with a compressor and volume control; browser/device and speaker volume still apply. These are not official Family Feud recordings.

If you have permission to use other recordings, upload MP3 files to `assets/sounds/` using the hosting file manager. The website automatically detects these names and uses them instead of the corresponding original cue when decoded:

`buzz.mp3`, `correct.mp3`, `top.mp3`, `wrong.mp3`, `strike3.mp3`, `round.mp3`, `round_win.mp3`, `winner.mp3`, `fast_start.mp3`, `fast_result.mp3`, `jackpot.mp3`, `time.mp3`, `countdown.mp3`, `steal.mp3`.

Reload the device after uploading audio. Missing or unreadable audio falls back to the built-in sound. Do not commit licensed recordings without permission. Keep your existing `config.local.php` and database when deploying.
