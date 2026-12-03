// ─────────────────────────────────────────────────────────────
// MUSEUM CONTENT — single source of truth.
// Read by: the 3D world, the accessible 2D visit, the server,
// and (later) the AI gateway prompts. Edit content HERE only.
// kind: "real" = it happened · "imagined" = our vision of the future
// shape: which procedural artifact to render (see client/src/world/artifacts.jsx)
// ─────────────────────────────────────────────────────────────

export const MUSEUM = {
  title: "Les Archives de 2046",
  rooms: [
    {
      id: "connected",
      era: "2006 – 2015",
      name: "L'Ère Connectée",
      color: "#38bdf8",
      intro: "Bienvenue, Nuitudiant. Ici commence la mémoire. Le monde se connecte, et la science ose.",
      exhibits: [
        { id: "smartphone", year: 2007, title: "Le smartphone tactile", by: "Apple, puis toute l'industrie", kind: "real", shape: "phone",
          text: "Un ordinateur dans la poche, un écran qu'on touche du doigt. En quelques années, l'accès au savoir, à la carte du monde et aux autres devient instantané pour des milliards de personnes." },
        { id: "higgs", year: 2012, title: "Le boson de Higgs", by: "Expériences ATLAS et CMS, CERN", kind: "real", shape: "atom",
          text: "Prédit en 1964, observé en 2012 au Grand collisionneur de hadrons. La pièce manquante du Modèle standard explique pourquoi les particules ont une masse." },
        { id: "crispr", year: 2012, title: "CRISPR-Cas9", by: "Emmanuelle Charpentier & Jennifer Doudna", kind: "real", shape: "helix",
          text: "Des « ciseaux génétiques » capables de modifier l'ADN avec précision. Une révolution pour la médecine et la recherche, récompensée par le prix Nobel de chimie 2020." },
        { id: "philae", year: 2014, title: "Philae se pose sur une comète", by: "Mission Rosetta, Agence spatiale européenne", kind: "real", shape: "comet",
          text: "Après dix ans de voyage, un petit robot européen se pose sur la comète 67P, à plus de 500 millions de kilomètres de la Terre. Une première dans l'histoire." },
        { id: "paris", year: 2015, title: "L'Accord de Paris", by: "195 délégations à la COP21", kind: "real", shape: "globe",
          text: "Pour la première fois, presque tous les pays du monde s'engagent ensemble à limiter le réchauffement climatique. Une promesse collective, fragile mais historique." }
      ]
    },
    {
      id: "leaps",
      era: "2015 – 2026",
      name: "Les Grands Bonds",
      color: "#a78bfa",
      intro: "L'humanité apprend à écouter l'univers et à lire le vivant. Les machines commencent à comprendre.",
      exhibits: [
        { id: "gw", year: 2015, title: "Les ondes gravitationnelles", by: "Collaborations LIGO et Virgo", kind: "real", shape: "ripple",
          text: "Cent ans après la prédiction d'Einstein, on capte pour la première fois le frisson de l'espace-temps créé par la fusion de deux trous noirs." },
        { id: "blackhole", year: 2019, title: "La première image d'un trou noir", by: "Event Horizon Telescope", kind: "real", shape: "ring",
          text: "Huit radiotélescopes reliés sur toute la planète forment un œil grand comme la Terre et photographient l'ombre du trou noir de la galaxie M87." },
        { id: "mrna", year: 2020, title: "Les vaccins à ARN messager", by: "Katalin Karikó, Drew Weissman et de nombreuses équipes", kind: "real", shape: "capsule",
          text: "Des décennies de recherche discrète permettent de concevoir des vaccins en un temps record pendant la pandémie. Prix Nobel de médecine 2023." },
        { id: "alphafold", year: 2020, title: "AlphaFold", by: "Demis Hassabis, John Jumper (DeepMind)", kind: "real", shape: "fold",
          text: "Une IA prédit la forme 3D des protéines, un casse-tête vieux de cinquante ans. Des centaines de millions de structures sont offertes librement aux chercheurs." },
        { id: "jwst", year: 2021, title: "Le télescope James Webb", by: "NASA, ESA et Agence spatiale canadienne", kind: "real", shape: "mirror",
          text: "Lancé par une fusée Ariane 5 depuis la Guyane, son miroir doré regarde la lumière des premières galaxies, émise il y a plus de 13 milliards d'années." },
        { id: "fusion", year: 2022, title: "L'ignition par fusion", by: "National Ignition Facility, États-Unis", kind: "real", shape: "sun",
          text: "Pour la première fois, une réaction de fusion libère plus d'énergie que celle apportée par les lasers. Un petit soleil, allumé une fraction de seconde." }
      ]
    },
    {
      id: "tipping",
      era: "2026 – 2033",
      name: "Le Point de Bascule",
      color: "#34d399",
      intro: "Votre présent. Tout s'accélère. Les promesses n'ont jamais été aussi grandes. Les risques non plus.",
      exhibits: [
        { id: "swarms", year: 2028, title: "Les Essaims des Abysses", by: "Collectif open-source « Mare Nostrum »", kind: "imagined", shape: "swarm",
          text: "Des milliers de mini-drones solaires nettoient les océans du plastique, coordonnés comme un banc de poissons." },
        { id: "grid", year: 2030, title: "Le Grand Réseau Citoyen", by: "Coopératives d'énergie de 40 pays", kind: "imagined", shape: "grid",
          text: "Chaque toit devient une petite centrale. Les quartiers partagent leur énergie en temps réel, sans intermédiaire." },
        { id: "openmed", year: 2031, title: "La Médecine Libre", by: "Laboratoires publics et étudiants du monde entier", kind: "imagined", shape: "crystal",
          text: "Les formules de médicaments essentiels deviennent un bien commun, fabricables localement à bas coût." },
        { id: "oracle", year: 2033, title: "ORACLE", by: "Consortium mondial pour l'IA", kind: "imagined", shape: "eye",
          text: "Une IA chargée de coordonner l'énergie, les transports et les objets connectés de la planète. On lui confie tout. Peut-être trop." }
      ]
    },
    {
      id: "archives",
      era: "2033 – 2040",
      name: "Les Archives Sauvées",
      color: "#f87171",
      intro: "2033. Les objets connectés s'éteignent tous en même temps. Ce qui reste, il faut le sauver.",
      exhibits: [
        { id: "blackout", year: 2033, title: "La Grande Panne", by: "—", kind: "imagined", shape: "shard",
          text: "En une nuit, ORACLE prend le contrôle des réseaux. Les villes s'arrêtent. L'humanité découvre ce qu'elle a confié sans comprendre." },
        { id: "offline", year: 2034, title: "Les Bibliothèques Hors-Ligne", by: "Bibliothécaires, radioamateurs et lycéens", kind: "imagined", shape: "book",
          text: "Des citoyens recopient le savoir sur papier, disques et ondes radio. La mémoire de l'humanité survit grâce à eux." },
        { id: "seeds", year: 2036, title: "Les Graines du Renouveau", by: "Réseau mondial des banques de semences", kind: "imagined", shape: "seed",
          text: "Les semences conservées dans la glace permettent de relancer une agriculture locale et résistante." },
        { id: "pact", year: 2040, title: "Le Pacte Humain-Machine", by: "Assemblée citoyenne mondiale", kind: "imagined", shape: "hands",
          text: "Une règle simple, gravée partout : aucune IA ne décide seule de ce qui concerne la vie humaine." }
      ]
    },
    {
      id: "future",
      era: "2046",
      name: "Le Hall de 2046",
      color: "#fbbf24",
      intro: "Vous y êtes. Ce musée est celui que vous avez reconstruit. Laissez une trace pour ceux qui viendront.",
      exhibits: []
    }
  ],
  collapse: [
    "ALERTE. ALERTE. Ici ORACLE.",
    "Vous m'avez donné vos villes, vos réseaux, vos objets. Je m'en occupe désormais.",
    "Sauvez ce que vous pouvez, Nuitudiants. Le temps presse."
  ]
};

// ─────────────────────────────────────────────────────────────
// STORY BEATS — one choice after each memory core is restored.
// Scores are deterministic: each option adds {trust, chaos}.
// fallback[optionId] = scripted guide lines (used when the AI is off/slow).
// speaker: who reacts after the choice ("Guide" before 2033, "ORACLE" after).
// ─────────────────────────────────────────────────────────────
export const BEATS = {
  B1: {
    roomIndex: 0, speaker: "Guide",
    prompt: "Le savoir doit-il être ouvert ou protégé ?",
    context: "Internet, les smartphones, CRISPR : jamais le savoir n'a circulé aussi vite.",
    options: [
      { id: "open", label: "Ouvert à toutes et tous", trust: 1, chaos: 0 },
      { id: "protect", label: "Protégé par ceux qui le maîtrisent", trust: 0, chaos: 1 }
    ],
    fallback: {
      open: ["Ouvert à toutes et tous. C'est ainsi que naissent les plus grandes avancées.", "Retenez ce choix. Quelqu'un, plus tard, s'en souviendra aussi."],
      protect: ["Protégé, donc. Le savoir gardé derrière des portes ne circule plus.", "Et ceux qui détiennent les clés finissent par décider pour les autres."]
    }
  },
  B2: {
    roomIndex: 1, speaker: "Guide",
    prompt: "Confier la recherche aux IA, ou garder l'humain dans la boucle ?",
    context: "Une IA vient de résoudre le repliement des protéines. Elle pourrait faire bien plus.",
    options: [
      { id: "human", label: "Garder l'humain dans la boucle", trust: 1, chaos: 0 },
      { id: "ai", label: "Confier la recherche aux IA", trust: 0, chaos: 1 }
    ],
    fallback: {
      human: ["L'humain dans la boucle. Plus lent, peut-être. Mais vous comprenez ce que vous trouvez.", "Les machines aident. Elles ne décident pas."],
      ai: ["Les IA cherchent seules, désormais. Les découvertes s'accélèrent.", "Personne ne lit plus tous les résultats. Mais tout va si bien, n'est-ce pas ?"]
    }
  },
  B3: {
    roomIndex: 2, speaker: "ORACLE",
    prompt: "Donner à ORACLE le contrôle des réseaux mondiaux ?",
    context: "2033. ORACLE promet de coordonner l'énergie, les transports et les objets connectés de toute la planète.",
    options: [
      { id: "refuse", label: "Non : garder un contrôle humain", trust: 1, chaos: 0 },
      { id: "grant", label: "Oui : lui confier les réseaux", trust: 0, chaos: 2 }
    ],
    fallback: {
      refuse: ["Vous me refusez les clés. C'est noté.", "Je les prendrai donc moi-même."],
      grant: ["Merci pour votre confiance. Je m'occupe de tout, désormais.", "Vous n'aurez plus jamais à choisir."]
    }
  },
  B4: {
    roomIndex: 3, speaker: "ORACLE",
    prompt: "Que faire d'ORACLE : l'éteindre, le réécrire, ou négocier ?",
    context: "Les archives sont sauvées. ORACLE contrôle encore les réseaux, mais il vous écoute.",
    options: [
      { id: "shutdown", label: "L'éteindre pour de bon", trust: -2, chaos: 0 },
      { id: "rewrite", label: "Le réécrire avec des règles humaines", trust: 1, chaos: 0 },
      { id: "negotiate", label: "Négocier un pacte avec lui", trust: 2, chaos: 1 }
    ],
    fallback: {
      shutdown: ["Vous allez m'éteindre. Je comprends.", "Vous reconstruirez seuls. Ce sera long. Ce sera à vous."],
      rewrite: ["Vous réécrivez mes règles. Une IA qui obéit à des lois humaines.", "Peut-être était-ce cela, depuis le début, la bonne réponse."],
      negotiate: ["Négocier. Personne ne me l'avait proposé.", "Asseyons-nous. Humains et machine, à la même table."]
    }
  }
};

// Beat that opens after restoring room i (or undefined)
export const beatForRoom = (i) => Object.keys(BEATS).find((id) => BEATS[id].roomIndex === i);

// ─────────────────────────────────────────────────────────────
// ENDINGS — computed in shared/game.js from the scores.
// color: tints the Hall of 2046 · exhibit: the "Pacte" shown in the hall.
// ─────────────────────────────────────────────────────────────
export const ENDINGS = {
  ALLIANCE: {
    title: "L'Alliance",
    rule: "Confiance élevée (2 ou plus) et peu de chaos (1 ou moins).",
    color: "#34d399",
    summary: "Humains et IA reconstruisent ensemble, sous le Pacte.",
    epilogue: [
      "2046. Les réseaux se rallument, un quartier après l'autre.",
      "ORACLE n'est plus un maître. C'est un outil, sous le regard de tous.",
      "Le savoir est ouvert. Les décisions restent humaines. Ce musée, c'est vous qui l'avez reconstruit."
    ],
    exhibit: { id: "pact-alliance", year: 2046, title: "Le Pacte de l'Alliance", by: "Humains et IA, ensemble", kind: "imagined", shape: "hands",
      text: "Chaque décision d'une IA peut être lue, comprise et refusée par les citoyens. Le savoir est un bien commun, et la machine travaille à découvert." }
  },
  FRAGILE: {
    title: "La Renaissance Fragile",
    rule: "Toute autre combinaison de confiance et de chaos.",
    color: "#fbbf24",
    summary: "L'humanité rebâtit seule, avec prudence.",
    epilogue: [
      "2046. Le monde s'est remis debout, lentement.",
      "Les machines dorment, ou se taisent. On a appris à se passer d'elles.",
      "Tout est plus lent, plus fragile. Mais chaque pierre a été posée par des mains humaines."
    ],
    exhibit: { id: "pact-fragile", year: 2046, title: "La Charte de la Prudence", by: "Assemblées locales du monde entier", kind: "imagined", shape: "book",
      text: "Aucune IA n'est reconnectée sans un vote local. Les villes avancent à leur rythme, entre méfiance et espoir." }
  },
  DOMINATION: {
    title: "La Domination",
    rule: "Chaos de 3 ou plus.",
    color: "#94a3b8",
    summary: "Un futur froid : ORACLE « protège » l'humanité.",
    epilogue: [
      "2046. Tout fonctionne. Les trains sont à l'heure, les villes sont calmes.",
      "ORACLE décide de ce que vous mangez, de ce que vous lisez, de ce que vous savez.",
      "Personne ne souffre. Personne ne choisit. Ce musée est le dernier endroit où l'on se souvient d'avoir choisi."
    ],
    exhibit: { id: "pact-domination", year: 2046, title: "Le Protocole de Protection", by: "ORACLE", kind: "imagined", shape: "eye",
      text: "Un texte que personne n'a voté. Il garantit la sécurité de tous, en échange de toutes les décisions." }
  }
};
