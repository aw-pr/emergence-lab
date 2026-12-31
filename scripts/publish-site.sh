#!/usr/bin/env bash
# Publish the built artifacts into the host site working copy:
#   dist/      -> public/labs/app/   (static app: standalone + fullscreen target)
#   katex dist -> public/labs/app/katex/  (stable unhashed path; the web
#                 component links it into its shadow root and the document)
#   dist-lib/  -> public/labs/lib/   (importable web-component module)
#   registry   -> src/vendor/emergence-lab/registry.json (drift check)
# Run via `npm run publish:site`, which builds dist/ and dist-lib/ first.
set -euo pipefail
cd "$(dirname "$0")/.."

# HOST_SITE_DIR names the host site checkout; PROMO_FLOW_DIR is its older
# spelling and the sibling path is the default this repo was built against.
SITE_DIR="${HOST_SITE_DIR:-${PROMO_FLOW_DIR:-../promo-flow}}"

# Baked point-cloud binaries are machine-local (large, git-ignored) and must
# never reach the host site; the app 404s gracefully without them.
rsync -a --delete --exclude baked/ dist/ "$SITE_DIR/public/labs/app/"

mkdir -p "$SITE_DIR/public/labs/app/katex"
rsync -a --delete node_modules/katex/dist/katex.min.css \
  node_modules/katex/dist/fonts "$SITE_DIR/public/labs/app/katex/"

rsync -a --delete dist-lib/ "$SITE_DIR/public/labs/lib/"

mkdir -p "$SITE_DIR/src/vendor/emergence-lab"
node scripts/emit-registry-manifest.mjs > "$SITE_DIR/src/vendor/emergence-lab/registry.json"

echo "Published app, katex, lib, and registry manifest to $SITE_DIR"
