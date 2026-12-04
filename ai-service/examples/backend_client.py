"""How the main backend calls the AI service. Needs only httpx.

Retrieval stays in the backend: `retrieve` below is the part to replace with a call
to the retrieval service. The passages used here are real results from it.
"""

import asyncio
import os
import re

import httpx

AI_URL = os.getenv("AI_SERVICE_URL", "http://ai-service:8000")
# A little more than the service's own AI_REQUEST_TIMEOUT_S, so its error arrives first.
# A game with a shorter patience can lower it: hanging up also stops the generation.
TIMEOUT = httpx.Timeout(210.0, connect=3.0)


async def retrieve(npc_id: str, query: str) -> list[dict]:
    """Replace with your retrieval. Two shapes are accepted by the AI service:
    {"text", "source", "year"} or the retrieval service's results unchanged."""
    if "H1N1" in query:
        return [{
            "text": "Between spring 2009 and summer 2010, global public health infrastructures "
                    "underwent their first major test following the emergence of a novel "
                    "influenza A (H1N1) virus strain, identified in March and April 2009.",
            "source": "doc_mpc01_health_01",
            "year": 2010,
        }]
    if "Mellouli" in query:
        return [{
            "text": "Coach Sana dit : Tu connais Oussama Mellouli ? Champion olympique du "
                    "10 km en mer à Londres, en 2012 !",
            "source": "game_npc_sana",
            "year": 2026,
        }]
    return []


_FOLLOW_UP = re.compile(r"^\W*(et|mais|alors|donc)\b|\b(il|elle|ça|cela|c['’]était)\b", re.I)


def search_query(question: str, history: list[dict]) -> str:
    """Search a follow-up together with the previous question, or it finds nothing."""
    if len(question.split()) > 3 and not _FOLLOW_UP.search(question):
        return question
    previous = next((t["content"] for t in reversed(history) if t["role"] == "user"), "")
    return f"{previous} {question}".strip()


class AIUnavailable(Exception):
    """No answer: show one of the game's own backup lines."""


async def ask(client: httpx.AsyncClient, npc_id: str, question: str, history: list[dict]) -> dict:
    context = await retrieve(npc_id, search_query(question, history))
    try:
        reply = await client.post(
            "/api/v1/generate",
            json={"npc_id": npc_id, "question": question, "context": context,
                  "history": history, "language": "fr"},
        )
    except httpx.TimeoutException as error:
        raise AIUnavailable("timeout") from error
    except httpx.TransportError as error:
        raise AIUnavailable("service unreachable") from error
    if reply.status_code == 200:
        return reply.json()
    code = reply.json().get("error", {}).get("code", "unknown")
    if reply.status_code in (404, 422):
        raise ValueError(f"bad request to the AI service: {code}")  # a bug to fix, not retry
    raise AIUnavailable(code)  # 502, 503, 504


async def main() -> None:
    async with httpx.AsyncClient(base_url=AI_URL, timeout=TIMEOUT, trust_env=False) as client:
        for _ in range(180):  # at start-up the model takes a while to load
            if (await client.get("/ready")).status_code == 200:
                break
            await asyncio.sleep(2)
        else:
            raise SystemExit("the AI service never became ready")
        for npc_id, question in (
            ("dr_elias_morel", "Quand la grippe H1N1 est-elle apparue ?"),
            ("sana", "Qui est Oussama Mellouli ?"),
        ):
            history: list[dict] = []
            for text in (question, "Et c'était en quelle année ?"):
                data = await ask(client, npc_id, text, history)
                print(f"{npc_id} > {text}\n  {data['text']}\n  [{data['status']}, "
                      f"{data['latency_ms'] / 1000:.1f}s, cached={data['cached']}]", flush=True)
                history += [{"role": "user", "content": text},
                            {"role": "assistant", "content": data["text"]}]


if __name__ == "__main__":
    asyncio.run(main())
