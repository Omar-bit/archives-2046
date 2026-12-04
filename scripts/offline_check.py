"""Prove generation works with no internet access.

First confirms that outside hosts are unreachable, then asks one game character
three questions. Exits non-zero if the internet is reachable or a generation fails.
"""

import asyncio
import socket
import sys

from museum_llm import MuseumLLM, Settings

NPC_ID = "dr_elias_morel"  # resolved from the files shipped in the package
CHECKS = (  # the game answers in French
    ("Qu'est-ce que le CERN a annoncé en 2012 ?",
     "Le 4 juillet 2012, le CERN a annoncé une particule compatible avec le boson de Higgs.",
     "Higgs"),
    ("En quelle année le premier iPhone a-t-il été présenté ?",
     "Le premier iPhone a été présenté le 9 janvier 2007.", "2007"),
    ("Quand le premier message Twitter a-t-il été envoyé ?",
     "Le premier message Twitter a été envoyé le 21 mars 2006.", "2006"),
)


def internet_reachable() -> bool:
    for target in (("1.1.1.1", 443), ("8.8.8.8", 53), ("registry.ollama.ai", 443)):
        try:
            with socket.create_connection(target, timeout=3):
                return True
        except OSError:
            continue
    return False


async def main() -> int:
    if internet_reachable():
        print("FAIL: the internet is reachable, this run proves nothing")
        return 2
    print("internet: unreachable")
    failures = 0
    async with MuseumLLM(Settings.from_env()) as llm:
        print(f"mode: {llm.settings.mode}  model: {llm.settings.local_model}")
        for question, fact, expected in CHECKS:
            response = await llm.generate(question, [fact], npc_id=NPC_ID)
            ok = expected in response.text and response.execution == "local"
            failures += not ok
            print(
                f"[{'ok' if ok else 'FAIL'}] {response.metrics.total_ms / 1000:.1f}s "
                f"{response.metrics.tokens_per_second or 0:.1f} tok/s: {response.text}"
            )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
