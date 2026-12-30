from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd


LADE_LICENSE_NOTE = (
    "Cainiao-AI/LaDe (https://huggingface.co/datasets/Cainiao-AI/LaDe) is an urban last-mile "
    "delivery/pickup dataset. Kept strictly isolated from Tamil Nadu regional freight validation; "
    "never invent missing promised deadlines."
)


def inspect_external_lade_csv(path: str | Path) -> dict[str, Any]:
    p = Path(path)
    if not p.exists():
        return {
            "available": False,
            "path": str(p),
            "note": LADE_LICENSE_NOTE,
            "message": "Optional external LaDe extract not present locally; synthetic + local TN generator used.",
        }
    df = pd.read_csv(p, nrows=1000)
    return {
        "available": True,
        "path": str(p),
        "columns": list(df.columns),
        "sample_rows": len(df),
        "note": LADE_LICENSE_NOTE,
    }
