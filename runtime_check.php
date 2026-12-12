<?php
exit(PHP_VERSION_ID >= 80100 && extension_loaded('pdo_sqlite') && extension_loaded('fileinfo') ? 0 : 1);
