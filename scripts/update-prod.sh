#!/usr/bin/env bash
set -euo pipefail

# Update running VM deployment to the latest code on disk using a new timestamped tag.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TAG="${1:-$(date -u +%Y%m%dT%H%M%SZ)}"

exec "${ROOT_DIR}/scripts/deploy-prod.sh" "$TAG"
