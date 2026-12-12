#!/usr/bin/env bash
# Cybersertex PC Health Check - read-only macOS/Linux diagnostic.
#
# Collects hardware, storage, battery, load and security signals, then writes a
# CSV file and a readable HTML report. No settings are changed, nothing is
# uploaded and administrator rights are not required. Optional tools such as
# smartctl and lm-sensors unlock a few extra rows.
#
# Usage:
#   bash Cybersertex-HealthCheck.sh
#   bash Cybersertex-HealthCheck.sh --output ~/Desktop --open
#   bash Cybersertex-HealthCheck.sh --skip-network
#
# Compatible with macOS (including the system bash 3.2) and Linux.

set -u

OUTPUT_DIR=""
OPEN_REPORT=0
SKIP_NETWORK=0

usage() {
  cat <<'USAGE'
Cybersertex PC Health Check (read-only)

Options:
  -o, --output DIR    Folder for the CSV and HTML reports
  --open              Open the HTML report when the scan finishes
  --skip-network      Skip the HTTPS reachability test
  -h, --help          Show this help
USAGE
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -o|--output)
      if [ "$#" -lt 2 ]; then
        echo "Missing value for $1" >&2
        exit 2
      fi
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --open)
      OPEN_REPORT=1
      shift
      ;;
    --skip-network)
      SKIP_NETWORK=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [ -z "$OUTPUT_DIR" ]; then
  if [ -d "$HOME/Desktop" ]; then
    OUTPUT_DIR="$HOME/Desktop"
  else
    OUTPUT_DIR="$HOME"
  fi
fi

if ! mkdir -p "$OUTPUT_DIR"; then
  echo "Could not create the output folder: $OUTPUT_DIR" >&2
  exit 1
fi

STAMP="$(date '+%Y%m%d-%H%M%S')"
SCAN_TIME="$(date '+%Y-%m-%d %H:%M:%S')"
CSV_FILE="$OUTPUT_DIR/cybersertex-health-$STAMP.csv"
HTML_FILE="$OUTPUT_DIR/cybersertex-health-$STAMP.html"
RESULTS="$(mktemp "${TMPDIR:-/tmp}/cybersertex-health.XXXXXX")" || exit 1
trap 'rm -f "$RESULTS"' EXIT

clean_value() {
  printf '%s' "$1" | tr '\t\r\n' '   ' | tr '"' "'"
}

add_result() {
  label="$(clean_value "$1")"
  value="$(clean_value "$2")"
  printf '%s\t%s\n' "$label" "$value" >> "$RESULTS"
}

html_escape() {
  printf '%s' "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g'
}

platform_name() {
  system="$(uname -s 2>/dev/null || echo Unknown)"
  case "$system" in
    Darwin)
      version="$(sw_vers -productVersion 2>/dev/null || echo '')"
      printf 'macOS %s' "$version"
      ;;
    Linux)
      if [ -r /etc/os-release ]; then
        # shellcheck disable=SC1091
        . /etc/os-release 2>/dev/null
        printf '%s' "${PRETTY_NAME:-Linux}"
      else
        printf 'Linux'
      fi
      ;;
    *)
      printf '%s' "$system"
      ;;
  esac
}

cpu_model() {
  if [ "$(uname -s)" = "Darwin" ]; then
    sysctl -n machdep.cpu.brand_string 2>/dev/null
  elif [ -r /proc/cpuinfo ]; then
    awk -F ': ' '/model name|Hardware|Processor/ { print $2; exit }' /proc/cpuinfo
  fi
}

cpu_cores() {
  if [ "$(uname -s)" = "Darwin" ]; then
    sysctl -n hw.ncpu 2>/dev/null
  else
    nproc 2>/dev/null || grep -c '^processor' /proc/cpuinfo 2>/dev/null
  fi
}

memory_total() {
  if [ "$(uname -s)" = "Darwin" ]; then
    mem_bytes="$(sysctl -n hw.memsize 2>/dev/null)"
    if [ -n "$mem_bytes" ]; then
      awk -v bytes="$mem_bytes" 'BEGIN { printf "%.1f GB", bytes / 1073741824 }'
    fi
  elif [ -r /proc/meminfo ]; then
    mem_kb="$(awk '/MemTotal/ { print $2; exit }' /proc/meminfo)"
    if [ -n "$mem_kb" ]; then
      awk -v kb="$mem_kb" 'BEGIN { printf "%.1f GB", kb / 1048576 }'
    fi
  fi
}

load_average() {
  if [ "$(uname -s)" = "Darwin" ]; then
    sysctl -n vm.loadavg 2>/dev/null | tr -d '{}'
  elif [ -r /proc/loadavg ]; then
    cut -d ' ' -f 1-3 /proc/loadavg 2>/dev/null
  fi
}

battery_status() {
  if [ "$(uname -s)" = "Darwin" ]; then
    pmset -g batt 2>/dev/null | awk 'NR==2 { print }'
    return
  fi

  for battery in /sys/class/power_supply/BAT*; do
    [ -d "$battery" ] || continue
    capacity="$(cat "$battery/capacity" 2>/dev/null)"
    state="$(cat "$battery/status" 2>/dev/null)"
    printf '%s%% (%s)' "$capacity" "$state"
    return
  done

  printf 'No battery detected'
}

smart_summary() {
  if command -v smartctl >/dev/null 2>&1; then
    devices="$(smartctl --scan 2>/dev/null | awk '{ print $1 }' | head -n 3)"
    if [ -z "$devices" ]; then
      printf 'No SMART devices exposed'
      return
    fi
    # Intentional word splitting: smartctl prints one device per line.
    for device in $devices; do
      health="$(smartctl -H "$device" 2>/dev/null | awk -F ': ' '/SMART overall-health|SMART Health Status/ { print $2; exit }')"
      printf '%s: %s; ' "$device" "${health:-status unavailable}"
    done
  else
    printf 'smartctl not installed (optional)'
  fi
}

thermal_summary() {
  if [ "$(uname -s)" = "Darwin" ]; then
    pmset -g therm 2>/dev/null | awk 'NR > 1 { print }' | head -n 3 | tr '\n' '; '
  elif command -v sensors >/dev/null 2>&1; then
    sensors 2>/dev/null | awk '/Package id|Tctl|Core 0|Composite/ { print; exit }'
  else
    printf 'lm-sensors not installed (optional)'
  fi
}

top_processes() {
  if [ "$(uname -s)" = "Darwin" ]; then
    ps -Ao pid,comm,%cpu,%mem -r 2>/dev/null | head -n 6
  else
    ps -Ao pid,comm,%cpu,%mem --sort=-%cpu 2>/dev/null | head -n 6
  fi
}

security_rows() {
  if [ "$(uname -s)" = "Darwin" ]; then
    add_result "FileVault" "$(fdesetup status 2>/dev/null | head -n 1)"
    add_result "System Integrity Protection" "$(csrutil status 2>/dev/null)"
    add_result "Gatekeeper" "$(spctl --status 2>/dev/null)"
    add_result "Application firewall" "$(/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate 2>/dev/null)"
  else
    if command -v ufw >/dev/null 2>&1; then
      add_result "Firewall (ufw)" "$(ufw status 2>/dev/null | head -n 1)"
    elif command -v firewall-cmd >/dev/null 2>&1; then
      add_result "Firewall (firewalld)" "$(firewall-cmd --state 2>/dev/null)"
    elif command -v nft >/dev/null 2>&1; then
      add_result "Firewall (nftables)" "$(nft list ruleset 2>/dev/null | head -n 1)"
    else
      add_result "Firewall" "No ufw, firewalld or nftables command detected"
    fi

    if command -v lsblk >/dev/null 2>&1; then
      if lsblk -o FSTYPE 2>/dev/null | grep -q 'crypto_LUKS'; then
        add_result "Disk encryption" "LUKS volume detected"
      else
        add_result "Disk encryption" "No LUKS volume detected by lsblk"
      fi
    fi
  fi
}

add_result "Platform" "$(platform_name)"
add_result "Kernel" "$(uname -r 2>/dev/null) $(uname -m 2>/dev/null)"
add_result "Hostname" "$(hostname 2>/dev/null || echo unknown)"
add_result "Uptime" "$(uptime 2>/dev/null | sed 's/^ *//')"
add_result "CPU" "$(cpu_model)"
add_result "CPU threads" "$(cpu_cores)"
add_result "Memory" "$(memory_total)"
add_result "Load average (1m 5m 15m)" "$(load_average)"
add_result "Root disk" "$(df -h / 2>/dev/null | awk 'NR == 2 { print $2 " total, " $4 " free (" $5 " used)" }')"
add_result "Battery" "$(battery_status)"
add_result "SMART" "$(smart_summary)"
add_result "Thermals" "$(thermal_summary)"
add_result "Top processes (PID, name, CPU, memory)" "$(top_processes)"
security_rows

if [ "$SKIP_NETWORK" -eq 0 ] && command -v curl >/dev/null 2>&1; then
  latency="$(curl -o /dev/null -s -w '%{time_total}' --max-time 6 https://www.cloudflare.com/cdn-cgi/trace 2>/dev/null)"
  if [ -n "$latency" ]; then
    add_result "HTTPS reachability" "Cloudflare reachable in ${latency}s"
  else
    add_result "HTTPS reachability" "Could not reach Cloudflare within 6 seconds"
  fi
else
  add_result "HTTPS reachability" "Skipped"
fi

ROW_COUNT="$(wc -l < "$RESULTS" | tr -d ' ')"

{
  printf '"%s","%s"\n' "Cybersertex PC health check" "$SCAN_TIME"
  printf '"%s","%s"\n' "Report generated by" "Cybersertex-HealthCheck.sh"
  printf '"%s","%s"\n' "Check" "Result"
  while IFS="$(printf '\t')" read -r label value; do
    printf '"%s","%s"\n' "$label" "$value"
  done < "$RESULTS"
  printf '"%s","%s"\n' "Note" "Read-only local scan. Nothing was uploaded or changed."
} > "$CSV_FILE"

{
  cat <<'HTML'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Cybersertex PC Health Check</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 20px; background: #05080e; color: #e0eeff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  main { width: min(920px, 100%); margin: 0 auto; padding: 32px; border: 1px solid #223245; border-radius: 22px; background: #0a111a; }
  .eyebrow { margin: 0 0 8px; color: #b9e1ff; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
  h1 { margin: 0; font-size: clamp(28px, 5vw, 42px); letter-spacing: -.04em; }
  p.lede { color: #8b9bb0; line-height: 1.7; }
  table { width: 100%; margin-top: 24px; border-collapse: collapse; }
  th, td { padding: 10px 12px; border-bottom: 1px solid #1d2b3c; text-align: left; font-size: 13px; vertical-align: top; }
  th { color: #b9e1ff; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }
  td:first-child { width: 34%; color: #a8b6cb; }
  .note { margin-top: 22px; color: #5c6c82; font-size: 11px; line-height: 1.7; }
</style>
</head>
<body>
<main>
  <p class="eyebrow">Cybersertex · Read-only local report</p>
  <h1>PC Health Check</h1>
  <p class="lede">Generated on <span id="scanTime"></span>. Nothing was uploaded and no setting was changed.</p>
  <table>
    <thead><tr><th>Check</th><th>Result</th></tr></thead>
    <tbody>
HTML
  while IFS="$(printf '\t')" read -r label value; do
    printf '<tr><td>%s</td><td>%s</td></tr>\n' "$(html_escape "$label")" "$(html_escape "$value")"
  done < "$RESULTS"
  cat <<'HTML'
    </tbody>
  </table>
  <p class="note">Send this HTML file or the matching CSV to Cybersertex for a reviewed diagnosis. Some rows can show "not installed" or "unavailable" depending on the device and permissions.</p>
</main>
</body>
</html>
HTML
} > "$HTML_FILE"

# Put the scan time into the HTML without a second template language.
sed "s|<span id=\"scanTime\"></span>|<span id=\"scanTime\">$SCAN_TIME</span>|" "$HTML_FILE" > "$HTML_FILE.tmp"
mv "$HTML_FILE.tmp" "$HTML_FILE"

if [ "$OPEN_REPORT" -eq 1 ]; then
  if [ "$(uname -s)" = "Darwin" ]; then
    open "$HTML_FILE" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$HTML_FILE" >/dev/null 2>&1 || true
  fi
fi

echo "Cybersertex PC Health Check"
echo "Rows collected: $ROW_COUNT"
echo "CSV:  $CSV_FILE"
echo "HTML: $HTML_FILE"
echo "Nothing was uploaded or changed."
