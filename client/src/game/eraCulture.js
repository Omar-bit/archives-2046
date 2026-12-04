// What it felt like to live in each era: culture, key figures, innovations and the mindset of
// the time. Each era has explorable discoveries (an object in the street you inspect with E) and
// passers-by whose chatter carries the mood of the moment. Real people are described with
// verifiable facts only (no invented quotes); the passers-by are fictional.
// pos: [x, z] relative to the expedition origin (clear of the road, buildings and stations).

export const KINDS = {
  culture: { label: "Culture", color: "#f472b6" },
  figure: { label: "Personnalité", color: "#fbbf24" },
  innovation: { label: "Innovation", color: "#22d3ee" },
  mindset: { label: "Mentalité", color: "#a3e635" },
  fun: { label: "Insolite", color: "#fb7185" },
  drama: { label: "Drame et courage", color: "#f59e0b" },
  environment: { label: "Environnement", color: "#34d399" }
};

export const ERA_CULTURE = [
  // ── 2012 ─────────────────────────────────────────────
  {
    zeitgeist: "Le monde entier passe dans la poche : smartphones, réseaux sociaux, et la science qui s'annonce en direct.",
    discoveries: [
      { id: "smartphone", kind: "innovation", prop: "phone", pos: [-11, -10], title: "Le smartphone devient la norme",
        text: "En 2012, le smartphone dépasse un milliard d'utilisateurs dans le monde. Photo, GPS, messagerie et Internet tiennent dans une seule main : on vit désormais connecté en permanence." },
      { id: "webcast", kind: "culture", prop: "screen", pos: [11, 10], title: "La science en direct",
        text: "Le 4 juillet 2012, l'annonce de la découverte d'une nouvelle particule compatible avec le boson de Higgs est retransmise en direct sur le web. Des milliers de curieux suivent un séminaire de physique comme un événement mondial." },
      { id: "gianotti", kind: "figure", prop: "bust", pos: [-16, 16], title: "Fabiola Gianotti",
        text: "Physicienne italienne, porte-parole de l'expérience ATLAS lors de l'annonce de 2012. Elle deviendra en 2016 la première femme directrice générale du CERN." },
      { id: "higgs", kind: "figure", prop: "bust", pos: [16, -14], title: "Peter Higgs et François Englert",
        text: "En 1964, ils proposent indépendamment (Englert avec Robert Brout) le mécanisme qui donne leur masse aux particules. Il faudra 48 ans pour le confirmer. Prix Nobel de physique 2013." },
      { id: "curiosity", kind: "innovation", prop: "rover", pos: [-17, -4], title: "Curiosity se pose sur Mars",
        text: "Août 2012 : le rover Curiosity de la NASA atterrit sur Mars grâce à une « grue céleste ». Des millions de personnes suivent les « sept minutes de terreur » en ligne." },
      { id: "openmind", kind: "mindset", prop: "kiosk", pos: [18, 20], title: "Partager pour avancer",
        text: "C'est l'époque de l'open source, de Wikipédia et des premiers financements participatifs. L'idée dominante : le savoir progresse plus vite quand il circule librement." }
    ],
    crowd: [
      "T'as vu ? Ils vont annoncer un truc énorme au CERN, c'est en direct sur Internet !",
      "Je viens de poster la photo du détecteur. Douze likes déjà !",
      "Mon téléphone a plus de puissance que les ordinateurs d'Apollo. C'est fou, non ?",
      "Le boson de quoi ? Bon, si ça explique pourquoi j'ai une masse, je suis preneur.",
      "Paraît qu'un robot vient d'atterrir sur Mars. On vit dans le futur.",
      "Moi je préfère encore le papier. Mais bon, je lis tout sur mon écran maintenant."
    ]
  },
  // ── 2015 ─────────────────────────────────────────────
  {
    zeitgeist: "On écoute l'Univers, on négocie pour le climat, et chaque instant se partage en image.",
    discoveries: [
      { id: "ligo", kind: "innovation", prop: "dish", pos: [-11, -10], title: "Entendre les ondes gravitationnelles",
        text: "Le 14 septembre 2015, les détecteurs LIGO captent pour la première fois une onde gravitationnelle, née de la fusion de deux trous noirs à plus d'un milliard d'années-lumière. Les bras de 4 km varient d'une fraction de la taille d'un proton." },
      { id: "thorne", kind: "figure", prop: "bust", pos: [16, -14], title: "Weiss, Barish et Thorne",
        text: "Rainer Weiss, Barry Barish et Kip Thorne reçoivent le prix Nobel de physique 2017 pour LIGO. Derrière eux, plus de mille chercheurs de nombreux pays : une découverte collective." },
      { id: "cop21", kind: "mindset", prop: "kiosk", pos: [18, 20], title: "L'Accord de Paris",
        text: "Décembre 2015, COP21 : 195 délégations adoptent l'Accord de Paris pour contenir le réchauffement bien en dessous de 2 °C. Le climat devient une affaire de tous." },
      { id: "pluto", kind: "innovation", prop: "rover", pos: [-17, -4], title: "Pluton en haute définition",
        text: "Juillet 2015 : la sonde New Horizons survole Pluton après neuf ans de voyage et révèle une plaine glacée en forme de cœur. Les images font le tour du monde en quelques heures." },
      { id: "selfie", kind: "culture", prop: "phone", pos: [11, 10], title: "L'ère du selfie et de l'emoji",
        text: "En 2015, le dictionnaire Oxford choisit un emoji comme « mot » de l'année. Le streaming, les stories et les perches à selfie changent la façon de raconter sa vie." },
      { id: "crispr", kind: "innovation", prop: "screen", pos: [-16, 16], title: "CRISPR, les ciseaux génétiques",
        text: "Décrite en 2012 par Emmanuelle Charpentier et Jennifer Doudna (Nobel de chimie 2020), la technique CRISPR-Cas9 se répand en 2015 dans les laboratoires du monde entier et lance un grand débat éthique." }
    ],
    crowd: [
      "Il paraît qu'on peut entendre deux trous noirs qui se percutent. Entendre !",
      "Tu as vu Pluton ? Elle a un cœur. Littéralement.",
      "À Paris, ils ont signé un accord pour le climat. Enfin quelque chose de concret ?",
      "Je travaille de nuit ici depuis trois ans. Ce soir, je sens que c'est différent.",
      "Tout le monde filme tout. Plus personne ne regarde vraiment, si ?",
      "Un signal de plus d'un milliard d'années. Et c'est nous qui avons la chance de l'écouter."
    ]
  },
  // ── 2030 (imagined) ─────────────────────────────────
  {
    zeitgeist: "Futur imaginé : l'énergie se produit et se partage entre voisins ; on répare plutôt que de jeter.",
    discoveries: [
      { id: "coop", kind: "mindset", prop: "kiosk", pos: [18, 20], title: "La coopérative de quartier",
        text: "Scénario imaginé à partir de tendances réelles : les communautés énergétiques citoyennes existent déjà en Europe. En 2030, les habitants possèdent ensemble leurs panneaux et votent leurs priorités." },
      { id: "repair", kind: "culture", prop: "workbench", pos: [-11, -10], title: "Le café de la réparation",
        text: "Les repair cafés nés en 2009 aux Pays-Bas se sont multipliés. Ici, on apporte sa lampe, son vélo ou son téléphone : réparer devient un loisir, une fierté et une façon de se rencontrer." },
      { id: "solar", kind: "innovation", prop: "panel", pos: [-17, -4], title: "Toits solaires et batteries partagées",
        text: "Le coût des panneaux solaires a chuté d'environ 90 % entre 2010 et 2020. Dans ce futur imaginé, chaque toit produit, et des batteries de quartier stockent le surplus pour la nuit." },
      { id: "assembly", kind: "mindset", prop: "screen", pos: [11, 10], title: "Les assemblées citoyennes",
        text: "Inspirées de conventions citoyennes réelles (comme celle sur le climat en France, 2019-2020), des habitants tirés au sort débattent et proposent des décisions pour leur quartier." },
      { id: "garden", kind: "culture", prop: "pot", pos: [-16, 16], title: "Les jardins sur les toits",
        text: "L'agriculture urbaine nourrit une partie du quartier et rafraîchit la ville. Les enfants y apprennent les saisons ; les anciens y transmettent leurs gestes." },
      { id: "humanloop", kind: "figure", prop: "bust", pos: [16, -14], title: "L'humain dans la boucle",
        text: "Ici, la « personnalité » de l'époque est collective : ingénieures, jardiniers, élus de quartier. Les IA assistent, mais chaque décision importante reste validée par des humains." }
    ],
    crowd: [
      "Mon toit a produit plus qu'il ne consomme ce mois-ci. La batterie du quartier me dit merci !",
      "Ce soir assemblée : on vote pour la nouvelle serre ou pour l'atelier vélo.",
      "J'ai réparé mon grille-pain au café du coin. Il a vingt ans, il ne mourra jamais.",
      "Les IA proposent, mais c'est nous qui décidons. C'est la règle ici.",
      "Tu sens ? Les tomates du toit. Meilleures que celles du supermarché.",
      "Mon grand-père disait que l'avenir faisait peur. Ici, il se construit à plusieurs."
    ]
  },
  // ── 2034 (imagined) ─────────────────────────────────
  {
    zeitgeist: "Futur imaginé : après le grand blackout, ce qui tient, ce sont les liens humains et le savoir partagé.",
    discoveries: [
      { id: "hamradio", kind: "innovation", prop: "radio", pos: [-11, -10], title: "La radio amateur",
        text: "Quand les réseaux tombent, la radio amateur fonctionne encore : c'est déjà le cas lors de catastrophes réelles. Dans le refuge, chaque soir, on écoute les autres communautés." },
      { id: "library", kind: "culture", prop: "books", pos: [11, 10], title: "La bibliothèque-refuge",
        text: "Les bibliothèques deviennent des abris : électricité de secours, livres papier, cartes, conseils médicaux. Le papier, qu'on croyait dépassé, ne tombe jamais en panne." },
      { id: "seedvault", kind: "innovation", prop: "crate", pos: [-17, -4], title: "La réserve de semences",
        text: "Inspirée de la réserve mondiale de semences du Svalbard (ouverte en 2008), chaque refuge garde des graines et les méthodes pour les cultiver. Une seule copie, c'est déjà une perte." },
      { id: "mutualaid", kind: "mindset", prop: "kiosk", pos: [18, 20], title: "L'entraide avant tout",
        text: "Après une catastrophe, ce sont les voisins qui sauvent les premiers. La mentalité du refuge : chacun apporte ce qu'il sait faire, et personne n'est laissé seul." },
      { id: "copies", kind: "mindset", prop: "screen", pos: [-16, 16], title: "Copier, vérifier, distribuer",
        text: "La leçon du blackout : ne jamais confier tout le savoir à un seul système. Les archives existent en plusieurs exemplaires, sur plusieurs supports, dans plusieurs lieux." },
      { id: "rescuers", kind: "figure", prop: "bust", pos: [16, -14], title: "Les secouristes anonymes",
        text: "Les héros de cette époque n'ont pas de statue : bénévoles, infirmières, radioamateurs, bibliothécaires. Leur nom est inscrit à la craie sur le mur du refuge." }
    ],
    crowd: [
      "Trois jours sans réseau. Et pourtant, on ne s'est jamais autant parlé.",
      "Le canal 7 répond ! Il y a d'autres refuges, on n'est pas seuls.",
      "J'avais oublié comment on lit une carte papier. Ma fille m'a appris.",
      "On fait deux copies de tout. Plus jamais un seul exemplaire.",
      "Les graines, c'est notre avenir. On en donne à chaque convoi.",
      "ORACLE est tombée. Nous, on est encore debout."
    ]
  }
];

export const CULTURE_TOTAL = ERA_CULTURE.reduce((n, e) => n + e.discoveries.length, 0);
