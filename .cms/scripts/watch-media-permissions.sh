#!/usr/bin/env bash
# Keep piBrick image assets readable by Apache after browser-based CMS uploads.
# Requires: inotify-tools (inotifywait)
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CMS_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd -- "$CMS_ROOT/.." && pwd)"
IMG_ROOT="$PROJECT_ROOT/assets/img"

if [[ ! -d "$IMG_ROOT" ]]; then
  echo "Image directory not found: $IMG_ROOT" >&2
  exit 1
fi
if ! command -v inotifywait >/dev/null 2>&1; then
  echo "Missing dependency: inotifywait (install package inotify-tools)." >&2
  exit 1
fi

# Normalize existing image assets first.
find "$IMG_ROOT" -type d -exec chmod 0775 {} +
find "$IMG_ROOT" -type f -exec chmod 0664 {} +

echo "Watching $IMG_ROOT for new or modified files; files=0664, directories=0775"

# close_write runs after the browser closes its File System Access API writable.
# moved_to also covers files atomically moved into the image tree.
inotifywait --monitor --recursive --quiet \
  --event close_write,moved_to,create \
  --format '%w%f' "$IMG_ROOT" |
while IFS= read -r path; do
  if [[ -d "$path" ]]; then
    chmod 0775 "$path" 2>/dev/null || true
  elif [[ -f "$path" ]]; then
    chmod 0664 "$path" 2>/dev/null || true
  fi
done
