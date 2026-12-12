RS8 FAMILY FEUD | STANDALONE OFFLINE EDITION
===========================================
Windows 10/11 x64. No Hostinger, MySQL, XAMPP server, OpenAI API,
npm, or internet connection is required during gameplay.

1. Extract the complete ZIP to a local writable folder (not inside the ZIP).
2. If PHP 8.1+ CLI with SQLite and fileinfo is already installed, simply
   double-click START_FAMILY_FEUD.bat. The launcher also detects C:\xampp\php\php.exe
   without starting Apache or MySQL.
3. If not, run PREPARE_PHP_ONCE.bat while internet is available. This downloads
   the official portable PHP Windows runtime to runtime/php. Alternatively,
   download PHP 8.4 x64 Non Thread Safe ZIP from https://windows.php.net/download/
   and extract so runtime/php/php.exe exists. Microsoft Visual C++ 2015-2022
   x64 runtime may be needed on a fresh PC. Copy this prepared whole folder
   to other compatible Windows PCs for offline use.
4. Disconnect the internet, double-click START_FAMILY_FEUD.bat, and open the local address printed in the launcher (normally
   http://127.0.0.1:8099/). It automatically selects an available port from
   8099 to 8199 if the preferred port is occupied. Use that same address in
   both host and audience windows. Run only one launcher per project folder.
5. Create a game, choose teams, preview random questions, and start as usual.
   Open Audience Display in a second window, move it to the LED/extended monitor,
   and use the original Fullscreen and Sound controls.
6. Keep the server window open. Record the 10-character game code.
   To resume after a restart, open the address printed by the launcher, use Resume a game, and
   enter the code. Localhost recovery does not need a password.
7. Backup: close the server with Ctrl+C, then copy the entire data folder.
   Local SQLite games, question history and uploaded sound clips are stored in
   data/family-feud.sqlite; browser sessions are in data/sessions/.
   Never delete the data folder during the event. If restoring, stop the server
   first and restore the entire backup folder including any -wal/-shm files.

QUESTION BANK
100 existing Filipino questions with illustrative points (not survey results).
50 regular + 50 Fast Money; compatible questions are combined for knockout.
All existing question reservation / reset behavior remains unchanged. A game
reserves its entire question set when started, not after each match. Used
questions do not recur across game resets or new games; the explicitly
confirmed Reset Question History testing tool clears that record only.
The bank will refuse to recycle questions when exhausted.

NOTES
The UI layout, CSS, images, stock audio, soundboard and game engine remain
the same as the original version. Only an explanatory sentence changes to
describe offline questions. The server listens on loopback by design: the
host and audience screens must use the same computer (extended display).
No remote device is needed. Do not expose this server to public networks.
Local games start with an empty database; existing online game data is not
automatically imported. Imported online files are not necessary for a new game.
