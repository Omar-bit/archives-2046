"""End to end on real retrieval: python -m pipeline.demo (the service must be running)."""

from __future__ import annotations

import asyncio

import museum_llm
from museum_llm import GenerationParams

from .link import ask, close

QUESTIONS = (
    ("dr_elias_morel", "Bonjour ! Vous avez peur de vous tromper ?"),
    ("dr_elias_morel", "Qu'allez-vous annoncer le 4 juillet 2012 ?"),
    ("dr_elias_morel", "Que savez-vous de la grippe H1N1 ?"),
    ("dr_elias_morel", "Parle-moi de la pandémie de COVID-19."),
    ("nora_benali", "Quelles sont les épreuves à faire ici ?"),
    ("dr_aicha_diallo", "À quoi ressemble le signal ?"),
    ("tomas_vega", "Pourquoi faut-il deux stations ?"),
    ("ines_okafor", "Pourquoi la clinique manque-t-elle d'électricité ?"),
    ("malik_sow", "Que risque le quartier ?"),
    ("gabriel_laurent", "Que reste-t-il au refuge ?"),
    ("leila_haddad", "Comment aider sans aggraver la situation ?"),
    ("sana", "Qui est Oussama Mellouli ?"),
    ("sana", "Parle-moi de la pandémie de COVID-19."),
    ("amine", "Que dois-je faire si quelqu'un se noie ?"),
    ("hedi", "Que me proposez-vous à boire ?"),
    ("hedi", "Qui a gagné la Coupe du monde de football 1998 ?"),
)


async def main() -> None:
    llm = museum_llm.get_llm()
    await llm.warmup()
    # Fixed settings so two runs can be compared.
    params = GenerationParams(temperature=0.0, max_output_tokens=160, seed=42)
    for npc_id, question in QUESTIONS:
        result = await ask(npc_id, question, params=params)
        r = result.response
        sources = ", ".join(dict.fromkeys(r.sources)) or "none"
        print(f"\n{npc_id} > {question}\n  {r.text}\n  [{r.status} | "
              f"{r.metrics.total_ms / 1000:.1f}s | {r.metrics.input_tokens} in | {sources}]")
    await close()
    await museum_llm.close()


if __name__ == "__main__":
    asyncio.run(main())
