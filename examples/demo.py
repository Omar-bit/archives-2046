"""End-to-end example with mocked retrieval: python examples/demo.py"""

import asyncio

from mock_data import retrieve

import museum_llm
from museum_llm import generate_response, stream_response

NPC = "dr_elias_morel"


async def main() -> None:
    await museum_llm.get_llm().warmup()
    history: list[dict] = []

    # Small talk needs no passage.
    question = "Bonjour ! Vous avez peur de vous tromper ?"
    response = await generate_response(npc_id=NPC, question=question)
    print(f"> {question}\n{response.text}")
    m = response.metrics
    print(
        f"[{response.execution} {response.model} | {m.total_ms:.0f} ms | "
        f"{m.input_tokens} in / {m.output_tokens} out | cached={response.cached}]\n"
    )
    history += [
        {"role": "user", "content": question},
        {"role": "assistant", "content": response.text},
    ]

    # Historical facts come from the retrieved passages.
    question = "Qu'est-ce que le CERN a annoncé ?"
    print(f"> {question}")
    async for chunk in stream_response(
        npc_id=NPC, question=question, context=retrieve("higgs_fr"), history=history
    ):
        print(chunk.delta, end="", flush=True)
        if chunk.response:
            print(f"\n[TTFT {chunk.response.metrics.ttft_ms:.0f} ms]\n")

    # A puzzle hint is passed only when the player asks for help.
    question = "Je bloque sur le refroidissement, une idée ?"
    hint = {"text": "La référence de cette simulation est le niveau 3. Réglez la vanne, "
                    "puis validez.", "source": "indice"}
    response = await generate_response(npc_id="nora_benali", question=question, context=[hint])
    print(f"> {question}\n{response.text}\n[{response.status}]")
    await museum_llm.close()


if __name__ == "__main__":
    asyncio.run(main())
