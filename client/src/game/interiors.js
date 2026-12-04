// Houses you can enter. Each interior has a host who welcomes you and talks about how people live
// there (culture) and about the land and the sea around them (environment), plus objects to inspect
// (E) that open a short, verifiable card. Hosts are fictional characters; facts about real places,
// traditions and agreements are checked and dated. Futures (2030, 2034) are labelled as imagined.
//   pos: [x, z] inside the room (room is ROOM.w x ROOM.d, door on the +z wall)

export const ROOM = { w: 12, d: 10, h: 4.2 };

export const INTERIORS = {
  // ── Sidi Bou Saïd ─────────────────────────────────────
  "tn-dar": {
    title: "Dar Zohra", theme: "tn", model: "astronomer", host: "Lella Zohra, grand-mère du village",
    hello: [
      "Ahla bik ! Entre, entre, tu es chez toi. Ici, c'est le west ed-dar, le cœur de la maison : toutes les pièces s'ouvrent sur le patio.",
      "Tu sens la fraîcheur ? Les murs sont épais et blanchis à la chaux : ils renvoient le soleil. Même en août, on dort au frais sans climatiseur.",
      "Et regarde le toit : la pluie y est recueillie jusqu'à la citerne, le majel. Ici, l'eau est précieuse, on n'en perd pas une goutte."
    ],
    items: [
      { id: "patio", kind: "culture", prop: "fountain", pos: [0, -0.5], title: "Le patio, cœur de la maison",
        text: "La maison traditionnelle tunisienne (dar) se tourne vers l'intérieur : les pièces s'ouvrent sur un patio à ciel ouvert. Il apporte lumière et fraîcheur tout en préservant l'intimité de la famille. Les murs sont souvent ornés de carreaux de faïence colorés." },
      { id: "majel", kind: "environment", prop: "jar", pos: [-4.6, -3.4], title: "Le majel, la citerne de pluie",
        text: "Dans les maisons anciennes, la pluie des toits et des terrasses est conduite vers une citerne souterraine, le majel. La Tunisie est en situation de stress hydrique : chaque habitant dispose de bien moins d'eau douce renouvelable que la moyenne mondiale. Économiser l'eau y est une tradition autant qu'une nécessité." },
      { id: "chechia", kind: "culture", prop: "tea", pos: [4.2, -2.6], title: "Thé aux pignons et chéchia",
        text: "Le thé à la menthe, servi avec des pignons, accompagne l'accueil des invités. La chéchia, bonnet de laine rouge feutrée, est fabriquée à Tunis depuis le XVIIe siècle par les artisans chaouachis, dans le souk qui porte leur nom." }
    ]
  },
  "tn-atelier": {
    title: "L'atelier de Si Mokhtar", theme: "tn", model: "archivist", host: "Si Mokhtar, potier et tisserand",
    hello: [
      "Bienvenue dans l'atelier ! L'argile vient de la terre, la laine de nos moutons, et les couleurs des plantes.",
      "Un bon artisan ne gaspille rien. Un pot fêlé, on le répare. Un objet bien fait dure toute une vie, et parfois deux.",
      "Les gestes, on ne les apprend pas dans les livres : on les regarde, on les répète. C'est ça, notre patrimoine."
    ],
    items: [
      { id: "sejnane", kind: "culture", prop: "pottery", pos: [-4.4, -3.4], title: "Les potières de Sejnane",
        text: "Nabeul, au cap Bon, est la grande ville tunisienne de la céramique. Dans le nord-ouest, à Sejnane, des femmes façonnent à la main, sans tour, une poterie décorée de motifs anciens. Ce savoir-faire est inscrit au patrimoine culturel immatériel de l'UNESCO depuis 2018." },
      { id: "mergoum", kind: "culture", prop: "loom", pos: [4.4, -3.6], title: "Tapis de Kairouan et mergoums",
        text: "Kairouan est célèbre pour ses tapis noués, et la Tunisie pour ses mergoums, tapis tissés aux motifs géométriques. Chaque région a ses motifs et ses couleurs, et le métier se transmet souvent de mère en fille." },
      { id: "alfa", kind: "environment", prop: "basket", pos: [0, -1.2], title: "L'alfa, l'herbe des steppes",
        text: "Dans les steppes du centre de la Tunisie, l'alfa, une grande herbe, retient le sol contre le vent et l'érosion. On la tresse en couffins et en nattes. La surexploitation et les sécheresses fragilisent ces steppes, en première ligne contre la désertification." }
    ]
  },
  "tn-peche": {
    title: "La maison d'Am Salah", theme: "tn", model: "scientist", host: "Am Salah, pêcheur",
    hello: [
      "Assieds-toi, mon fils. Toute ma vie, la mer m'a nourri. Mon père pêchait déjà sur cette côte.",
      "Mais elle change, tu sais. Moins de poissons qu'avant, plus de plastique dans les filets, et l'eau est plus chaude chaque été.",
      "La Méditerranée se réchauffe plus vite que la moyenne des océans. Alors on apprend à la respecter : on pêche moins, mais mieux."
    ],
    items: [
      { id: "charfia", kind: "culture", prop: "net", pos: [-4.4, -3.2], title: "La charfia des îles Kerkennah",
        text: "Aux îles Kerkennah, les pêcheurs pratiquent la charfia : des palmes plantées dans les hauts-fonds guident les poissons vers des pièges, sans moteur ni filet traînant. Cette pêche respecte les saisons. Elle est inscrite au patrimoine culturel immatériel de l'UNESCO depuis 2020." },
      { id: "posidonie", kind: "environment", prop: "aquarium", pos: [4.4, -3.4], title: "La posidonie, poumon de la Méditerranée",
        text: "La posidonie est une plante marine (pas une algue) qui forme de vastes prairies sous-marines. Elle abrite les poissons, produit de l'oxygène, stocke du carbone et protège les plages de l'érosion. Ses feuilles mortes échouées sur le sable font partie de la plage." },
      { id: "caouanne", kind: "environment", prop: "turtle", pos: [0, -1.4], title: "Les tortues caouannes",
        text: "Les tortues caouannes viennent pondre sur quelques plages tunisiennes, notamment aux îles Kuriat, au large de Monastir, où des volontaires surveillent les nids. Les filets perdus et les sacs plastiques, qu'elles confondent avec des méduses, font partie de leurs plus grands dangers." }
    ]
  },
  // ── the eras ───────────────────────────────────────
  "era-0": {
    title: "Chez Nora, 2012", theme: "e2012", model: "engineer", host: "Nora Benali",
    hello: [
      "Ah, tu as trouvé mon appart ! Pardon pour le désordre, entre deux nuits au labo, je ne range pas grand-chose.",
      "Regarde : télé, ordinateur, téléphone, tablette. En 2012, on vit au milieu des écrans, et on commence à se demander ce que ça coûte à la planète.",
      "Cette année, le monde s'est retrouvé à Rio, vingt ans après le Sommet de la Terre. Beaucoup de promesses. On verra ce qu'on en fait."
    ],
    items: [
      { id: "screens", kind: "culture", prop: "tv", pos: [0, -4.2], title: "Le salon multi-écrans",
        text: "Au début des années 2010, le salon devient multi-écrans : on regarde une émission tout en la commentant en direct sur les réseaux sociaux depuis son téléphone. La télévision, l'ordinateur et le smartphone se partagent l'attention de la famille." },
      { id: "rio20", kind: "environment", prop: "globe", pos: [-4.4, -3.2], title: "Rio+20",
        text: "En juin 2012, la conférence des Nations unies Rio+20 réunit les pays du monde vingt ans après le Sommet de la Terre de 1992. Elle lance la préparation des objectifs de développement durable, adoptés en 2015 pour l'horizon 2030." },
      { id: "bulb", kind: "environment", prop: "lamp", pos: [4.4, -3.2], title: "Adieu l'ampoule à incandescence",
        text: "En septembre 2012, l'Union européenne achève le retrait progressif des ampoules à incandescence classiques, qui transformaient l'essentiel de leur énergie en chaleur. Les ampoules basse consommation, puis les LED, les remplacent." }
    ]
  },
  "era-1": {
    title: "Chez Tomás, 2015", theme: "e2015", model: "scientist", host: "Tomás Vega",
    hello: [
      "Entre, mais doucement : la radio est allumée. La nuit, j'écoute le monde entier avec une simple antenne.",
      "Tu vois les étoiles par la fenêtre ? Pas en ville. Il y a tellement de lumière la nuit que la plupart des gens n'ont jamais vu la Voie lactée.",
      "Cette année, à Paris, presque tous les pays du monde ont signé un accord sur le climat. Moi, je suis sceptique. Mais je veux bien qu'on me donne tort."
    ],
    items: [
      { id: "cop21", kind: "environment", prop: "globe", pos: [-4.4, -3.2], title: "L'accord de Paris (COP21)",
        text: "Le 12 décembre 2015, à la COP21, les pays adoptent l'accord de Paris : contenir le réchauffement nettement en dessous de 2 °C par rapport à l'ère préindustrielle, en poursuivant l'effort pour le limiter à 1,5 °C." },
      { id: "darksky", kind: "environment", prop: "telescope", pos: [4.4, -3.0], title: "La nuit qui disparaît",
        text: "L'éclairage artificiel cache les étoiles à une grande partie de l'humanité. Il perturbe aussi les animaux nocturnes : oiseaux migrateurs désorientés, insectes attirés par les lampadaires. Éteindre les lumières inutiles protège à la fois le ciel et la biodiversité." },
      { id: "hamradio", kind: "culture", prop: "radio", pos: [0, -4.2], title: "Les radioamateurs",
        text: "Les radioamateurs communiquent d'un continent à l'autre avec des antennes simples, sans Internet ni réseau mobile. Lors de catastrophes, quand les réseaux tombent, ils aident souvent à transmettre les messages d'urgence." }
    ]
  },
  "era-2": {
    title: "Chez Malik, 2030 (futur imaginé)", theme: "e2030", model: "archivist", host: "Malik Sow",
    hello: [
      "Bienvenue chez moi ! Les plantes d'abord, les meubles ensuite. C'est ma règle.",
      "Ici, on répare au lieu de jeter, on composte, et le toit solaire est partagé par tout l'immeuble. Rien de magique : juste des voisins qui s'organisent.",
      "Ce futur-là, personne ne nous l'a donné. On l'a construit, un balcon après l'autre."
    ],
    items: [
      { id: "odd", kind: "mindset", prop: "plant", pos: [-4.4, -3.2], title: "L'horizon 2030",
        text: "En 2015, les 193 États membres de l'ONU ont adopté 17 objectifs de développement durable à atteindre d'ici 2030 : éliminer la pauvreté, accès à l'eau et à une énergie propre, lutte contre le changement climatique, protection de la vie terrestre et marine. Ce salon imagine un quartier qui les prend au sérieux." },
      { id: "compost", kind: "environment", prop: "compost", pos: [4.4, -3.2], title: "Le compost",
        text: "Les épluchures et restes de repas représentent une grande part de nos poubelles. Compostés, ils deviennent un engrais pour le jardin au lieu d'être brûlés ou enfouis. En France, le tri à la source des biodéchets est obligatoire depuis le 1er janvier 2024." },
      { id: "repair", kind: "mindset", prop: "workbench", pos: [0, -4.2], title: "Réparer plutôt que jeter",
        text: "Fabriquer un objet électronique consomme souvent plus de ressources que son utilisation. Le faire durer est donc l'un des gestes les plus utiles. En France, un indice de réparabilité est affiché sur certains appareils depuis 2021, et des repair cafés invitent chacun à réparer avec des bénévoles." }
    ]
  },
  "era-3": {
    title: "Le refuge de Gabriel, 2034 (futur imaginé)", theme: "e2034", model: "archivist", host: "Gabriel Laurent",
    hello: [
      "Oh ! Entrez, entrez. Pardon, je sursaute à chaque bruit depuis la panne.",
      "Ici, tout fonctionne sans réseau : des livres, des bougies, une radio à manivelle, et des graines. Beaucoup de graines.",
      "Le blackout m'a appris une chose : ce qu'on garde sur papier, et dans la tête des gens, aucune panne ne l'efface."
    ],
    items: [
      { id: "paper", kind: "mindset", prop: "books", pos: [0, -4.2], title: "Le savoir sur papier",
        text: "Un papier de bonne qualité, sans acide, peut se conserver plusieurs siècles. Les supports numériques, eux, doivent être recopiés régulièrement et lus avec des machines qui deviennent obsolètes. Les archivistes multiplient donc les copies, sur des supports différents et dans des lieux différents." },
      { id: "svalbard", kind: "environment", prop: "seeds", pos: [-4.4, -3.2], title: "La réserve mondiale de semences",
        text: "Sur l'archipel norvégien du Svalbard, une chambre forte creusée dans la montagne conserve depuis 2008 des doubles de graines du monde entier. Si une banque de semences est détruite par une guerre ou une catastrophe, ses variétés peuvent être retrouvées." },
      { id: "lowtech", kind: "mindset", prop: "candle", pos: [4.4, -3.2], title: "La sobriété, une force",
        text: "Une radio à manivelle, une lampe solaire, un filtre à eau, un jardin : des outils simples, réparables et sans réseau. Ce refuge imagine comment ces « basses technologies » rendent une communauté capable de tenir quand les systèmes complexes s'arrêtent." }
    ]
  }
};
