#!/bin/bash

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SCENARIO_ROOT_DIR="${ROOT_DIR}/scenarios/${2}"
SETUP_DIR="${SCENARIO_ROOT_DIR}/setup"

usage () {
  echo "Usage: $0 bootstrap-up|bootstrap-down <scenario>"
  echo "       $0 run <scenario> <setup>"
  if [ -d "$SETUP_DIR" ]; then
    echo "Available setups for $2:"
    find "$SETUP_DIR" -name 'setup_*' -exec basename {} \; | sort -V | sed 's/^/  /'
  fi
  exit 1
}

if [ $# -lt 2 ]; then
  usage "$@"
fi

load_env () {
  local env_file="$1"
  if [ -f "$env_file" ]; then
    # shellcheck disable=SC1090
    source "$env_file"
  else
    echo "Missing environment file: $env_file"
    exit 1
  fi
}

load_env "${SCENARIO_ROOT_DIR}/.env"
load_env "${SETUP_DIR}/setup"

case "$1" in
  "bootstrap-up")
    echo "########################################"
    echo "Bootstrap up: $2"
    echo "########################################"

    k6 run "${ROOT_DIR}/packages/k6-tests/artifacts/_seeds-up-k6.js"
    ;;
  "bootstrap-down")
    echo "########################################"
    echo "Bootstrap down: $2"
    echo "########################################"

    k6 run "${ROOT_DIR}/packages/k6-tests/artifacts/_seeds-down-k6.js"
    ;;
  "run")
    SETUP_FILE="${SETUP_DIR}/${3}"
    if [[ "$3" != setup_* || ! -f "$SETUP_FILE" ]]; then
      echo "Missing or unknown setup: '$3'"
      usage "$@"
    fi

    RESULT_DIR="${SCENARIO_ROOT_DIR}/result"
    mkdir -p "$RESULT_DIR"

    echo "########################################"
    echo "# RUN: $2 - $3"
    echo "########################################"

    # shellcheck disable=SC1090
    source "$SETUP_FILE"

    k6 run "${ROOT_DIR}/packages/k6-tests/artifacts/koko-platform-000-mixed-ramping-k6.js" \
                          --summary-export "${RESULT_DIR}/${3}.json" \
                          --log-output file="${RESULT_DIR}/${3}.log"
    ;;
  *)
    usage "$@"
    ;;
esac
