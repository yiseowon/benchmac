#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

project_dir="$PWD"
agent_dir="$HOME/Library/LaunchAgents"
agent_file="$agent_dir/com.benchmac.runner.plist"
log_dir="$project_dir/work/logs"
mkdir -p "$agent_dir" "$log_dir"

python_bin="$(command -v python3)"
cat > "$agent_file" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.benchmac.runner</string>
  <key>ProgramArguments</key><array>
    <string>$python_bin</string><string>$project_dir/benchmarks/run.py</string><string>--cycle</string><string>--publish</string>
  </array>
  <key>WorkingDirectory</key><string>$project_dir</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>15</integer></dict>
  <key>StandardOutPath</key><string>$log_dir/runner.log</string>
  <key>StandardErrorPath</key><string>$log_dir/runner-error.log</string>
</dict></plist>
EOF
plutil -lint "$agent_file"
launchctl bootout "gui/$(id -u)/com.benchmac.runner" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$agent_file"
echo "BenchMac will benchmark one curated model daily at 03:15."
