#!/usr/bin/env bash
# Run estimate_v8b.py with a recorded lattice-estimator commit inside the SageMath container.
#   docker run --rm -v "<this folder>:/work" sagemath/sagemath:10.4 bash /work/run_estimate.sh [COMMIT]
# COMMIT is a lattice-estimator commit to pin. With no argument (or "latest") the current main branch is used; the
# script has not been run yet, so no estimate_v8b.json exists to pin against. ESTIMATOR_VERSION.txt records the commit.
# Writes /work/estimate_v8b.json, /work/estimate_v8b.log and /work/ESTIMATOR_VERSION.txt.
set -euo pipefail
COMMIT="${1:-}"
cd /tmp
git clone --quiet https://github.com/malb/lattice-estimator.git
cd lattice-estimator
if [ -n "$COMMIT" ] && [ "$COMMIT" != "latest" ]; then git checkout --quiet "$COMMIT"; fi
{
  echo "lattice-estimator $(git rev-parse HEAD) ($(git log -1 --format=%cs))"
  sage --version
} | tee /work/ESTIMATOR_VERSION.txt
export PYTHONPATH="/tmp/lattice-estimator:${PYTHONPATH:-}"
sage -python /work/estimate_v8b.py /work/estimate_v8b.json 2>&1 | tee /work/estimate_v8b.log
