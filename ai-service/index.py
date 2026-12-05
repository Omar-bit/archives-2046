# Vercel entry point: serves the FastAPI app from src/ as a Python function.
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))
from museum_llm.api import app  # noqa: E402,F401
