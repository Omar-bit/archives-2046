"""Talk to a character from the terminal (the retrieval service must be running).

    python -m pipeline.chat sana "Qui est Oussama Mellouli ?"
    python -m pipeline.chat sana          # keeps asking until an empty line
"""

from __future__ import annotations

import argparse
import asyncio

import museum_llm

from .link import RETRIEVAL_URL, ask, close


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("npc_id")
    parser.add_argument("question", nargs="?")
    args = parser.parse_args()
    llm = museum_llm.get_llm()
    llm.npcs.get(args.npc_id)
    await llm.warmup()
    history: list[dict] = []
    try:
        while True:
            question = args.question or input("\n> ").strip()
            if not question:
                break
            result = await ask(args.npc_id, question, history)
            print(f"\n{llm.npcs.get(args.npc_id).name}: {result.response.text}")
            sources = [
                f"{c['source']['source_id']} ({c['distance']:.2f})" for c in result.chunks
            ]
            print(f"[{result.response.status} | passages: {', '.join(sources) or 'none'}]")
            if result.retrieval_status == "unavailable":
                print(f"(no search: is the service running at {RETRIEVAL_URL}?)")
            if args.question:
                break
            history += [
                {"role": "user", "content": question},
                {"role": "assistant", "content": result.response.text},
            ]
    except (EOFError, KeyboardInterrupt):
        pass
    finally:
        await close()
        await museum_llm.close()


if __name__ == "__main__":
    asyncio.run(main())
