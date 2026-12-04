"""Where the other repositories and the game file are. Override with environment variables."""

import os
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
INGESTION = Path(os.getenv("INGESTION_REPO", PROJECT.parent / "virtual-museum-ingestion"))
RETRIEVAL = Path(os.getenv("RETRIEVAL_REPO", PROJECT.parent / "FrugalAI"))
NPCS_JSON = Path(os.getenv("NPCS_JSON", PROJECT / "data" / "npcs.json"))
BUILD = PROJECT / "pipeline" / "build"
POLICIES = BUILD / "npc_policies.json"
MODEL = Path(os.getenv("MODEL_PATH", RETRIEVAL / "models" / "multilingual-e5-small"))
# The revision the retrieval service requires; ingestion must embed with the same files.
MODEL_REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
COLLECTION = os.getenv("COLLECTION", "MuseumChunk")
