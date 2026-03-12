#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
VENV="$ROOT/backend/.venv"
SESSION="kit-dev"

# --- Kill previous session if still running ---
tmux kill-session -t "$SESSION" 2>/dev/null || true

# --- Create venv if missing ---
if [ ! -d "$VENV" ]; then
  echo "Creating backend venv..."
  python3 -m venv "$VENV"
fi

# --- Install deps ---
echo "Installing backend dependencies..."
"$VENV/bin/pip" install -q -r "$ROOT/backend/requirements-dev.txt"

echo "Installing mobile dependencies..."
cd "$ROOT/mobile" && npm install --silent

# --- Kill anything on port 8000 ---
lsof -ti:8000 | xargs -r kill -9 2>/dev/null || true

# --- Create tmux session with two panes ---
tmux new-session -d -s "$SESSION" -n dev -c "$ROOT/backend" \
  "source '$VENV/bin/activate' && echo '=== KIT Backend (FastAPI) ===' && python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000; exec bash"

tmux split-window -h -t "$SESSION:dev" -c "$ROOT/mobile" \
  "echo '=== KIT Mobile (Expo) ===' && npx expo start; exec bash"

echo "Attaching to tmux session '$SESSION' (Ctrl-B then D to detach)"
tmux attach -t "$SESSION"
