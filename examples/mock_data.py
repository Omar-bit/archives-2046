"""Stand-in for the retrieval pipeline until the real one exists."""

from pathlib import Path

from museum_llm import Document, NPCRegistry

# Mock cases use short names; the personalities live in the NPC files.
NPC_IDS = {"lina": "npc_2006", "karim": "npc_2011", "sofia": "npc_2020"}
# Test characters with one observable habit each; the game's own are in the package.
PLACEHOLDER_NPCS = Path(__file__).with_name("placeholder_npcs")
_registry = NPCRegistry(PLACEHOLDER_NPCS)
NPCS = {short: _registry.get(npc_id) for short, npc_id in NPC_IDS.items()}

DOCS = {
    "iphone_en": Document(
        "Apple chief executive Steve Jobs unveiled the first iPhone on 9 January 2007 at "
        "Macworld in San Francisco. It went on sale in the United States on 29 June 2007. "
        "It had a 3.5-inch multi-touch screen and no physical keyboard.",
        source="tech/iphone",
        year=2007,
    ),
    "twitter_fr": Document(
        "Twitter a été créé en 2006 à San Francisco. Jack Dorsey a envoyé le premier "
        "message le 21 mars 2006. Au départ, un message était limité à 140 caractères.",
        source="web/twitter",
        year=2006,
    ),
    "bouazizi_ar": Document(
        "في 17 ديسمبر 2010 أضرم الشاب محمد البوعزيزي النار في نفسه في مدينة سيدي بوزيد "
        "بتونس. أشعلت الحادثة احتجاجات واسعة، وغادر الرئيس زين العابدين بن علي البلاد "
        "في 14 جانفي 2011.",
        source="history/tunisia",
        year=2010,
    ),
    "higgs_fr": Document(
        "Le 4 juillet 2012, le CERN a annoncé à Genève la découverte d'une particule "
        "compatible avec le boson de Higgs, grâce au Grand collisionneur de hadrons (LHC).",
        source="science/higgs",
        year=2012,
    ),
    "paris_en": Document(
        "The Paris Agreement on climate change was adopted on 12 December 2015. It aims to "
        "keep global warming well below 2 degrees Celsius and to pursue efforts to limit "
        "it to 1.5 degrees Celsius.",
        source="climate/paris",
        year=2015,
    ),
    "covid_fr": Document(
        "L'Organisation mondiale de la Santé a qualifié la COVID-19 de pandémie le 11 mars "
        "2020. De nombreux pays ont ensuite imposé des confinements.",
        source="health/covid",
        year=2020,
    ),
    "chatgpt_en": Document(
        "OpenAI released ChatGPT to the public on 30 November 2022. It reached millions of "
        "users within a few weeks and started a wave of interest in generative AI.",
        source="tech/chatgpt",
        year=2022,
    ),
}


def retrieve(*keys: str) -> list[Document]:
    return [DOCS[key] for key in keys]
