"""Master runner executing Phase 2 ML pipelines 02 -> 07 sequentially."""
from __future__ import annotations

import subprocess
import sys
import time

SCRIPTS = [
    "d:/Hackhathon/ml/pipelines/02_generate_embeddings.py",
    "d:/Hackhathon/ml/pipelines/03_train_salary_shap.py",
    "d:/Hackhathon/ml/pipelines/04_cluster_market_umap.py",
    "d:/Hackhathon/ml/pipelines/05_forecast_skill_trends.py",
    "d:/Hackhathon/ml/pipelines/06_build_skill_graph.py",
    "d:/Hackhathon/ml/pipelines/07_aggregate_evaluations.py",
]


def main() -> None:
    t_all = time.perf_counter()
    for script in SCRIPTS:
        print(f"\n{'=' * 72}\nRunning {script}\n{'=' * 72}")
        res = subprocess.run([sys.executable, script], check=False)
        if res.returncode != 0:
            print(f"FAILED at {script} (exit code {res.returncode})")
            sys.exit(res.returncode)
    print(f"\nAll 6 ML pipelines completed successfully in {time.perf_counter() - t_all:.1f}s!")


if __name__ == "__main__":
    main()
