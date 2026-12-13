#!/bin/sh
# Home Assistant app: the Supervisor writes /data/options.json. Run the app
# entry point, which reads it (as root, like other Home Assistant apps, since
# the Supervisor owns /data).
# Plain Docker: drop to the unprivileged node user and run the given command.
set -e
if [ -f /data/options.json ] && [ -n "$SUPERVISOR_TOKEN" ]; then
  exec node /app/src/ha/start.js
fi
exec su-exec node "$@"
