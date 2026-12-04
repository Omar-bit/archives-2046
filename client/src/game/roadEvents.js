// Roadside history: signs along each era's street. Drive (or walk) past one and the car radio
// tells what happened that year. 2012 and 2015 are real, dated events. 2030 and 2034 mix real
// targets with the game's imagined future, and every imagined event says so.
//   side: -1 left of the road, 1 right; z: along the street (local coordinates)

export const ROAD_EVENTS = [
  [ // 2012
    { id: "higgs", side: 1, z: 26, date: "4 juillet 2012", title: "Un nouveau boson au CERN",
      text: "Le 4 juillet 2012, au CERN, près de Genève, les expériences ATLAS et CMS annoncent l'observation d'une nouvelle particule : le boson de Higgs, prédit près de cinquante ans plus tôt." },
    { id: "london", side: -1, z: 21, date: "27 juillet 2012", title: "Les Jeux olympiques de Londres",
      text: "Le 27 juillet 2012 s'ouvrent les Jeux olympiques de Londres. Pour la première fois, chaque pays participant envoie au moins une athlète femme." },
    { id: "curiosity", side: 1, z: 8, date: "6 août 2012", title: "Curiosity se pose sur Mars",
      text: "Le 6 août 2012, le rover Curiosity de la NASA se pose dans le cratère Gale, sur Mars, suspendu sous une grue volante. Il y cherche les traces d'un environnement autrefois habitable." },
    { id: "arctic", side: -1, z: -4, date: "16 septembre 2012", title: "La banquise arctique au plus bas",
      text: "Mi-septembre 2012, la banquise de l'Arctique atteint sa plus petite surface jamais mesurée par satellite, environ 3,4 millions de kilomètres carrés. Un signal fort du réchauffement." },
    { id: "nobel-eu", side: 1, z: -12, date: "12 octobre 2012", title: "Le prix Nobel de la paix à l'Union européenne",
      text: "Le 12 octobre 2012, le prix Nobel de la paix est attribué à l'Union européenne, pour six décennies de contribution à la paix et à la réconciliation sur le continent." }
  ],
  [ // 2015
    { id: "pluto", side: 1, z: 26, date: "14 juillet 2015", title: "New Horizons survole Pluton",
      text: "Le 14 juillet 2015, la sonde New Horizons passe à 12 500 kilomètres de Pluton, après neuf ans de voyage. On découvre des montagnes de glace et une immense plaine en forme de cœur." },
    { id: "ligo", side: -1, z: 21, date: "14 septembre 2015", title: "Les ondes gravitationnelles captées",
      text: "Le 14 septembre 2015, les deux détecteurs LIGO, aux États-Unis, captent pour la première fois des ondes gravitationnelles, nées de la fusion de deux trous noirs. La découverte est annoncée en février 2016." },
    { id: "quartet", side: 1, z: 8, date: "9 octobre 2015", title: "Le Nobel de la paix pour la Tunisie",
      text: "Le 9 octobre 2015, le prix Nobel de la paix est décerné au Quartet du dialogue national tunisien, pour son rôle décisif dans la construction d'une démocratie pluraliste après la révolution de 2011." },
    { id: "paris", side: -1, z: -4, date: "12 décembre 2015", title: "L'accord de Paris sur le climat",
      text: "Le 12 décembre 2015, à la COP21, 195 délégations adoptent l'accord de Paris : contenir le réchauffement nettement en dessous de 2 °C et poursuivre l'effort pour le limiter à 1,5 °C." },
    { id: "landing", side: 1, z: -12, date: "21 décembre 2015", title: "Une fusée revient se poser",
      text: "Le 21 décembre 2015, le premier étage d'une fusée Falcon 9 revient se poser à la verticale en Floride après avoir lancé des satellites : une première pour un lanceur orbital, qui ouvre la voie aux fusées réutilisables." }
  ],
  [ // 2030 (imagined, with real targets)
    { id: "sdg", side: 1, z: 26, date: "2030 (échéance réelle)", title: "L'échéance des 17 objectifs de l'ONU",
      text: "2030 est l'échéance fixée en 2015 par l'ONU pour ses 17 objectifs de développement durable : faim zéro, eau propre, énergie propre, action pour le climat. Dans ce futur imaginé, le quartier fait ses comptes." },
    { id: "eu55", side: -1, z: 21, date: "2030 (objectif réel)", title: "L'Europe vise moins 55 %",
      text: "L'Union européenne s'est fixé de réduire d'au moins 55 % ses émissions nettes de gaz à effet de serre d'ici 2030 par rapport à 1990. Cet objectif est réel ; la suite de cette rue est imaginée." },
    { id: "street", side: 1, z: 8, date: "Futur imaginé", title: "La rue rendue aux enfants",
      text: "Futur imaginé : la rue principale devient une rue apaisée. Les voitures roulent au pas, les vélos-cargos livrent le marché, et les enfants jouent de nouveau dehors." },
    { id: "clinic", side: -1, z: -4, date: "Futur imaginé", title: "Le soleil alimente la clinique",
      text: "Futur imaginé : la coopérative solaire du quartier relie ses batteries partagées à la clinique. Les habitants décident ensemble de ce qui passe en premier : les soins." },
    { id: "assembly", side: 1, z: -12, date: "Futur imaginé", title: "L'assemblée vote son budget",
      text: "Futur imaginé : tirés au sort, des habitants débattent puis votent une partie du budget du quartier. Les assemblées citoyennes existent déjà dans plusieurs pays, comme la Convention citoyenne pour le climat en France en 2019 et 2020." }
  ],
  [ // 2034 (imagined)
    { id: "blackout", side: 1, z: 26, date: "Futur imaginé", title: "Le grand blackout",
      text: "Futur imaginé : quand les réseaux tombent, les écrans s'éteignent d'un coup. Ce que les gens savent faire de leurs mains et ce qu'ils ont gardé sur papier devient précieux." },
    { id: "radio", side: -1, z: 21, date: "Futur imaginé", title: "Les radioamateurs relient les refuges",
      text: "Futur imaginé : sans Internet ni téléphone, les radioamateurs relient les refuges entre eux. Aujourd'hui déjà, ils aident souvent à transmettre les messages d'urgence lors des catastrophes." },
    { id: "library", side: 1, z: 8, date: "Futur imaginé", title: "La bibliothèque devient abri",
      text: "Futur imaginé : la bibliothèque de quartier ouvre ses portes jour et nuit. On y dort, on y soigne, on y recopie les livres qui permettront de reconstruire." },
    { id: "seeds", side: -1, z: -4, date: "Futur imaginé", title: "Les semences circulent",
      text: "Futur imaginé : les communautés échangent graines et méthodes de culture. Dans le monde réel, la réserve mondiale de semences du Svalbard conserve depuis 2008 des doubles de graines de presque tous les pays." },
    { id: "lights", side: 1, z: -12, date: "Futur imaginé", title: "Les lumières se rallument",
      text: "Futur imaginé : panneau après panneau, batterie après batterie, le refuge rallume ses lumières. Personne ne l'a fait seul." }
  ]
];
