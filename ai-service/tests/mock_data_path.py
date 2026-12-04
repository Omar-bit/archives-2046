"""Makes examples/mock_data.py importable from the tests."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "examples"))

from mock_data import DOCS, NPCS, PLACEHOLDER_NPCS  # noqa: E402

__all__ = ["DOCS", "NPCS", "PLACEHOLDER_NPCS"]
