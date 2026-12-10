# Family Feud — Live Event Game

A self-hosted, multi-device survey game for live events. Host controls are private; the audience sees a synchronized scoreboard and the host uses external physical buzzers.

## Install on Hostinger

1. Deploy the repository's main branch to a PHP 8.1+ website (PHP PDO MySQL enabled). No Node.js or build step.
2. Create a MySQL database and database user in hPanel. Import `database/schema.sql` using phpMyAdmin.
3. Copy `config.example.php` to `config.local.php` on the server only. Fill in the database settings. A long unique admin password is optional and used only for recovery on another browser. Do not commit local credentials.
4. Open the site's `index.php` and click Create game (no password required). The host page provides the audience display link.
5. Open the display link on the LED wall, activate sound with the on-screen button, then use fullscreen. Use an independent physical buzzer and select the first team on the host panel.

## Game controls

- Two teams; configurable names, 4 regular rounds (1x, 1x, 2x, 3x), 300-point goal.
- Face-off: host selects the first team according to the physical buzzer; reveal the first answer, then either accept control if it is the top answer or give the other team a chance to beat it. Host selects Play or Pass.
- Regular play: reveal valid answers, add strikes for wrong answers or expired timers. After 3 strikes, one steal attempt. Successful steal awards the bank (optionally including the steal answer's points). Failed steal awards the playing team. Round bank is transferred only once.
- Sudden death: if neither team reaches 300 after four rounds, the first team to identify the top answer wins the main game.
- Fast Money: host chooses two players from the winning team, asks five questions each (20 and 25 seconds), prevents duplicate answers, and reveals results. Combined 200 points wins.
- Built-in example questions use fictional survey data. Game setup uses the saved question sets automatically; the raw JSON editors are no longer shown. Previously customized games retain their saved questions.
- Server-authoritative state, manual face-off selection, automatic persistence, configurable timer durations, undo for host actions, generated browser sound effects, responsive layout.
- Synchronization uses short polling (no WebSocket service required). Regular round timers are manually started/stopped. Expiry automatically applies a wrong answer; the host adjudicates other answers. External buzzers are independent hardware; the host records the winner manually.

## Security and deployment

Use HTTPS. Anyone who can reach the site can create their own game; restrict site access or apply hosting rate limits if needed. Keep optional recovery credentials private and do not share the host browser session. Resume an existing game without a password in its original authenticated browser session; another device or an expired session requires the optional configured recovery password. The public display never receives unrevealed answers. Host authorization uses a server-side PHP session. Only the host can modify game settings or scores. Local configuration is excluded from Git. The database retains game sessions until deleted by an administrator. If PHP is not executing, do not expose the deployment.

This is an independent survey game implementation; sample content is illustrative and no official show media are included.


## RS8 event edition (v1.1)

The uploaded RS8 logo is used as a small compressed WebP asset, with a black, silver and racing red interface. Built-in questions and answers are in Filipino. Existing games using the exact original English examples are translated without changing indexes or scores; edited/custom questions are not replaced. Points are illustrative, not real survey results.

### Sound settings

Click **Sound: Off** to enable sound on the LED wall or host computer, then adjust the volume slider. Use just one audible device to avoid duplicate playback. The default original game-show cues are generated locally using Web Audio with a compressor and volume control; browser/device and speaker volume still apply. These are not official Family Feud recordings.

If you have permission to use other recordings, upload MP3 files to `assets/sounds/` using the hosting file manager. The website automatically detects these names and uses them instead of the corresponding original cue when decoded:

`buzz.mp3`, `correct.mp3`, `top.mp3`, `wrong.mp3`, `strike3.mp3`, `round.mp3`, `round_win.mp3`, `winner.mp3`, `fast_start.mp3`, `fast_result.mp3`, `jackpot.mp3`, `time.mp3`, `countdown.mp3`, `steal.mp3`.

Install the supplied answer sounds with these exact filenames: `assets/sounds/correct.mp3` and `assets/sounds/wrong.mp3`. Correct and top answers (including successful steals) use correct.mp3; wrong answers, automatic strikes, and the third strike use wrong.mp3. A new answer cue stops the previous answer clip; round-win fanfare waits until the clip finishes. Reload the device and enable Sound. Missing or unreadable audio falls back to the built-in sound and displays a warning when Sound is enabled. Do not commit licensed recordings without permission. Keep your existing `config.local.php` and database when deploying.


## External buzzer and controlled round review (v1.2)

The mobile buzzer screens and public buzzer mutation are disabled. Old buzzer URLs open the audience display instead. Connect your physical buzzer independently; the host selects the first team with the A/B buttons or keyboard shortcuts. No direct USB or serial integration is required.

When a round ends, the host sees all answer texts, while the audience sees only guessed answers. Click an individual hidden answer or **Reveal all remaining** to show additional survey answers. These tiles use a grayscale style and do not change team scores, bank, strikes, or winner. Undo can reverse the most recent reveal. Next round can be selected even if some answers remain hidden. Existing sessions are supported without a database migration; Fast Money mechanics are unchanged.


## Manual countdown and audience strikes (v1.3)

- After selecting the face-off team, Play/Pass, or recording an answer/strike, the regular countdown waits in READY state. Click Start Time (or Space) when the host is ready. Stop Time (or Space) cancels without a strike and returns to the full configured duration.
- On expiry, a regular playing team's strike count advances once. Third strike opens the steal turn, which waits for its own Start Time. Face-off expiry gives the other team a chance (no regular-round strike accumulation); steal expiry fails the steal and awards the playing team.
- The server settles expired deadlines on the next state poll or authenticated host action. A database row lock prevents duplicate strikes from multiple displays. If all screens are offline, settlement happens when a screen reconnects. No background process is required.
- The audience sees a large X, XX, or XXX popup (with the answering team and TIME'S UP for automatic strikes) for approximately 1.8 seconds. Manual wrong answers use the same overlay. Fast Money countdown and score entry are unchanged.
- Existing game timers are stopped once during the upgrade to avoid surprise strikes. Existing scores, round data and manual reveal behavior remain unchanged. No database migration is needed.


## RS8 Showtime (v1.5)

The audience view has a brighter, celebratory RS8 stage: warm marquee lighting, chrome and racing-red team panels, illuminated survey cards, distinct grayscale review answers, an illuminated round bank, and a single round-winner ribbon. Odd answer counts are centered on wide screens; narrow screens keep all answers stacked. Fresh reveals and score changes animate only when game state changes. Round wins and successful Fast Money endings trigger a short lightweight confetti animation; the audience strike overlay stays on top. Fullscreen hides the utility header; Esc restores it. Reduced-motion preferences disable celebration animations. Existing API, database, scores, timer, external buzzer, sounds and manual review rules are unchanged.

## Audience answer-only board (v1.6)

The regular audience board always shows ten equal slots in two columns and five rows, with unused slots completely blank and inert. Only the host sees the regular survey question, round toolbar, answer count and regular countdown. Team scores, strike indicators, winner ribbons, automatic timeout strikes, countdown audio and review behavior remain intact. Fast Money keeps its two-player answers and timer, but only the host sees the actual questions. The public API omits both regular and Fast Money question text. No database migration is required; the supported number of real answers per regular question remains unchanged (3–8).

## Reliability review (v1.7)

Configuration and start are saved in a single transaction. Host controls are disabled while a request is pending or the connection is unavailable; timeouts require an authoritative refresh instead of automatically repeating a potentially committed action. Expired host sessions show recovery instructions. Undo restores the original Fast Money deadline (without adding time); regular turns return to READY. Public state uses an explicit field allowlist. API validates input shapes and enables PHP strict session mode. The ten-slot audience board, scoring, manual timer/steal/review and external buzzer rules remain unchanged. Fast Money still allows the host to enter previously spoken answers after the countdown expires, as documented.

Run the engine regression suite with `php tests/game_test.php` and the frontend rendering suite with `node tests/ui_test.cjs`. These are isolated tests, not a replacement for a multi-device PHP/MySQL deployment test.

## Adaptive answer board

The audience always uses ten equal slots in two columns of five rows, filled down the left first, then down the right. For five or fewer answers, the right column remains completely blank. With six or more, the sixth and later answers fill the right column from the top. Unused slots are blank and inert; setup displays ten blank slots. The layout does not change as answers are revealed. Rank badges stay removed, point values and grayscale review tiles remain, and host controls and scoring are unchanged. The existing regular-question limit is still eight real answers; the stage can render up to ten slots.


## Random questions for new games

Every new game automatically selects five regular/sudden-death questions and five Fast Money questions from a 100-question Filipino bank. Previously started games are excluded across all browsers and devices using the permanent database question history. Existing games retain their saved questions. During Game Setup, the host can click Generate Random Questions to replace the current set with another five regular/sudden-death and five Fast Money questions, preferentially avoiding the unstarted current question texts as well as strictly excluding previously used questions. The button saves the current team names and timer settings, shows the actual source (Live AI or Random question bank), and is unavailable after starting. Click **View Questions & Answers** within the generator to privately inspect all ten saved questions and their ranked answers and points before starting. The read-only preview is open by default, opens automatically after successful regeneration, and never appears on the audience screen. The generator displays Question Preview v5 to identify the updated client. If that label is missing, verify that Hostinger has deployed the latest main branch to the site's document root; index.php and assets/app.js must both be updated. Answer scores are illustrative, not actual survey data.

Optional live AI: enable PHP cURL and add the following to your existing server-only config.local.php array (do not replace database settings):

- ai_questions_enabled => true
- openai_api_key => your API key
- openai_model => gpt-4o-mini
- ai_cooldown_seconds => 300

API billing is separate from ChatGPT. Public game creation can spend API credits when enabled; restrict access at hosting level and set project spending/rate controls. A server-local cooldown limits generation attempts; requests time out after eight seconds and invalid responses or cooldowns use the offline bank. Never put a real API key in GitHub or browser JavaScript. AI is disabled by default. The server rejects previously used normalized question text (including case and punctuation changes); AI paraphrases with different wording are not guaranteed to be semantically unique.


### Permanent no-repeat history

The API creates feud_question_history if needed and backfills selected questions from retained previously started games on first create, regenerate or start. If CREATE permission is unavailable, import the updated database/schema.sql using phpMyAdmin; both tables use CREATE TABLE IF NOT EXISTS. No existing game records are deleted. All ten selected regular, sudden-death and Fast Money questions are recorded atomically on Save & Start Game (including questions that may not be reached during play). Previewing, regeneration and Save configuration alone do not consume questions. Refreshing, undoing, or deleting games does not release history entries. Only an explicitly confirmed authorized Reset Question History operation clears those entries. Concurrent starts with overlapping sets are rejected; regenerate before trying again. Older unstarted drafts may contain questions that have since been used and will be blocked at start. Historical games removed before the migration, or old starts no longer represented in saved state, cannot be recovered.

The offline bank contains 50 regular and 50 Fast Money questions (up to ten complete offline games before prior usage is counted). If insufficient unused questions remain and live AI is unavailable or returns duplicates, creation/regeneration refuses to recycle used questions. Add new bank questions or enable live AI; history is not automatically reset. Use the confirmed manual reset during testing if you intentionally want to make old questions available again. Question uniqueness is based on normalized text, not semantic similarity. Back up the history table along with the game table.

### Reset question history during testing

Expand **Testing tools** in the main lobby and click **Reset Question History** (available even if the question bank is exhausted). A single Yes/Cancel dialog confirms the reset, without an administrator password. Cancel makes no changes. Yes clears all used-question records except the migration marker so previous games are not re-imported. Existing games, selected questions, scores, settings and the question bank itself remain unchanged. After a successful reset, Generate Random Questions or Create Game normally. The reset reports how many history entries were cleared.

The default setting is `'question_history_reset_mode' => 'testing',` (confirmation only). The previous `'admin'` setting is treated as a legacy alias for testing mode, so existing installations do not need a config edit. Anyone who can reach the site can confirm a reset in this mode; restrict access during testing and set `'question_history_reset_mode' => 'disabled',` in the existing server-only config.local.php array before the live event. Disabled mode is enforced by the API. The administrator password for optional cross-device game recovery is unchanged. The database user needs DELETE permission on feud_question_history in addition to its existing permissions. Resetting is intentional and cannot be undone; it does not reset games.

## Host soundboard (manual hype effects)

The main lobby now contains a reusable **Sound Library**, below the Family Feud branding. Click **+ Upload** there, select a valid MP3/WAV/OGG file, optionally enter its button name, and click **Upload sound**. Enable Sound On to preview a clip in the lobby; use Stop to end the preview. Deleting a clip in the lobby removes it from all games linked to that library.

New games automatically link to the saved library, without copying or reuploading files. The live host console shows playback buttons and Stop only; upload and deletion are restricted to the lobby. The same browser keeps its private library using the existing PHP session and a server-issued, HttpOnly library cookie valid for 180 days. Existing game rooms retain their original audio library. Explicitly recovering an older game restores its library as the active lobby library; polling other games does not switch it. If the browser's site data is cleared or its cookie expires, recover an existing hosted game to restore its linked sounds. Libraries are private to the owning browser or recovered host, not shared globally among unrelated visitors. No existing audio files, game records or database tables are reset.

The audience Open/Copy controls remain in the host toolbar. Sound tiles wrap into compact rows without an internal scrollbar during gameplay. Clicking a new clip replaces the previous custom clip; automatic correct/wrong answer sounds remain unchanged.

To play on the LED wall, turn **Sound On** on its audience display and leave the host muted. Alternatively, turn Sound On on the host if that computer is connected to the PA. Only one audible device should have Sound On. The manual command is synchronized through the game's independent soundboard channel; first playback may take longer while the audio downloads and decodes. Old commands are not replayed when opening a display. If clicks arrive faster than polling, the latest play/stop command wins.

The library accepts up to 16 clips, 5 MiB per clip, and 48 MiB total per host library (192 MiB across the installation). Browser validation limits each clip to two minutes and verifies that the audio decodes. MP3 is recommended for widest TV compatibility. PHP must have fileinfo and PDO MySQL enabled; set upload_max_filesize, post_max_size and MySQL max_allowed_packet high enough for the desired upload size. Actual hosting limits can be smaller than the application limits. The three existing soundboard tables are created if missing on the first lobby or host access if the database user has CREATE permission, or can be installed with database/schema.sql; SELECT, INSERT, UPDATE and DELETE permissions are required. No existing game records are modified. Set 'soundboard_enabled' => false in config.local.php to disable the feature. Upload only event-safe audio you have permission to play, since the audience display can fetch sound clips associated with its game.

## Previous three-round points competition (saved games)

Saved three-round games use three regular questions, each worth up to 100 points at ×1. No early victory target or Fast Money. Both teams face off each round; the higher answer controls Play/Pass. A correct answer adds its survey points to the current round bank. Three strikes give the opponent one steal attempt. Successful steal includes the answer's value and awards the current bank to the stealing team; failed steal awards the bank to the playing team. Points from earlier rounds are never stolen. Answer and steal countdowns have the same duration, 10 seconds by default, configurable before starting. The host starts the countdown for each attempt. Review reveals never score.

After Round 3 the greater cumulative total wins. If tied, play one reserved sudden-death question: the first team to find its unique top answer wins, with totals unchanged. If both miss, rearm the buzzer. A normal or tie-break winner is the final result, not a bonus-round qualifier. The audience and host show the actual overall winner even if the opposing team won Round 3. Existing saved games, including existing drafts, retain their legacy rules.

Three-round games randomly select three scoring questions and one tie-break reserve from the combined 100-question bank, or optional validated AI generation. All four are reserved in persistent no-repeat history at Save & Start, even if the tie-break is not played, rather than consuming ten questions. With a fresh history the offline pool supports 25 complete selected sets; previously reserved questions reduce availability. The same testing reset remains available. Sound library and uploaded sounds are unchanged.


## Current format: flexible one-question knockout

Choose 2, 4, 6, or 8 teams in the lobby, or Custom for any whole number from 2 to 32. Enter distinct team names. The bracket is generated once on creation and remains fixed when names or question sets are edited before starting. A power-of-two team count uses the entered pairing order (draw lots externally if desired). Other counts use a random draw with first-stage byes distributed across the bracket. A bye advances its team automatically without a question or score.

Every tournament requires exactly N-1 actual matches and N-1 unique questions. Save & Start reserves all selected questions in persistent history. For example, 6 teams have 2 quarterfinals, 2 semifinals and a championship, with 2 teams receiving first-stage byes. Eight teams play 4 quarterfinals, 2 semifinals and a championship. Two teams play one match. Each new matchup resets scores, timer, answers and strikes. The winner alone advances; the last match determines the champion. The host uses the next-stage button and the same audience link throughout. The bracket preview identifies advancing teams, byes, match results and the champion.

Existing physical buzzer face-off, Play/Pass, three strikes, one steal, equal answer time (10 seconds default), audio effects, and non-scoring review reveals are retained. No Fast Money or bonus rounds. Each match has a 100-point question and its winner takes the round bank. Optional AI generation is attempted for brackets with up to eight actual matches; larger brackets use the offline bank. The bank must have enough unused questions to reserve the entire tournament; no repeats are silently introduced. Testing history reset is unchanged.

Previously saved two/four-team brackets are reconstructed in their original pairing order when needed; older non-knockout formats remain unchanged. No database schema changes or sound library resets are required.

### Reset a finished game without repeating questions

After a single match or the entire knockout tournament finishes, click **Reset Game** in the host control deck and confirm Yes. The same game code and audience URL remain active, so the LED wall automatically returns to setup. Teams, format, timing settings and sound library are retained. A fresh bracket is generated (including a new random BYE draw when applicable), scores and play state are cleared, and a new unused question set is available for review. Click Save & Start Game to reserve that new set. The previous completed result is stored in the private Previous results panel, including all match results; reset does not undo or reopen that run. If generation fails or too few unused questions remain, the completed game is unchanged. The history reservation check also prevents previous-run questions from being reused under the same game code, including via older clients submitting question arrays. Undo is limited to the current run.

**Reset Question History** is a separate testing operation available only in the main lobby (Testing tools). That operation alone clears the global history and allows previously used question texts again. Reset Game never clears the history, even after several successive resets. No schema change is required.
