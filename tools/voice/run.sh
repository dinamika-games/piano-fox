#!/bin/sh
# `npm run voice`: make.py with the Python and the voice from $PIANO_FOX_VOICE, see there.
set -e
folder="${PIANO_FOX_VOICE:-$HOME/.cache/piano-fox-development/voice}"
exec "$folder/venv/bin/python" "$(dirname "$0")/make.py" --model "$folder" "$@"
