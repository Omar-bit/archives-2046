// The Archives cover 2006 -> 2026: one station per year on the Grande Frise, real events only
// (science, innovation, politics, health, society). Neutral, verifiable wording; no quotes.
// kind: culture | figure | innovation | mindset (colour of the marker, from eraCulture KINDS)

export const TIMELINE = [
  { year: 2006, color: "#a78bfa", icon: "planet", facts: [
    { id: "pluton", kind: "innovation", title: "Pluton devient planète naine", text: "En août 2006, l'Union astronomique internationale définit ce qu'est une planète. Pluton est reclassée « planète naine » : le Système solaire compte désormais huit planètes." },
    { id: "twitter", kind: "culture", title: "Naissance de Twitter", text: "Le service de messages courts est lancé en 2006. Les réseaux sociaux vont transformer la manière de s'informer, de débattre et de se mobiliser." }] },
  { year: 2007, color: "#e5e7eb", icon: "phone", facts: [
    { id: "iphone", kind: "innovation", title: "Le premier iPhone", text: "Présenté en janvier 2007, le premier iPhone réunit téléphone, Internet et musique sur un écran tactile. Il lance l'ère des smartphones et des applications." }] },
  { year: 2008, color: "#ef4444", icon: "chart", facts: [
    { id: "crise", kind: "mindset", title: "La crise financière mondiale", text: "En septembre 2008, la banque Lehman Brothers fait faillite. La crise des prêts immobiliers se propage au monde entier : récession, chômage, plans de sauvetage des banques." },
    { id: "lhc", kind: "innovation", title: "Le LHC démarre", text: "Le Grand collisionneur de hadrons du CERN, anneau de 27 km sous la frontière franco-suisse, fait circuler ses premiers faisceaux en septembre 2008." }] },
  { year: 2009, color: "#38bdf8", icon: "podium", facts: [
    { id: "obama", kind: "figure", title: "Barack Obama investi président", text: "En janvier 2009, Barack Obama devient le premier président afro-américain des États-Unis. Il recevra le prix Nobel de la paix la même année." },
    { id: "h1n1", kind: "mindset", title: "La grippe H1N1", text: "En juin 2009, l'Organisation mondiale de la santé déclare la pandémie de grippe H1N1. Une répétition, à plus petite échelle, des défis sanitaires à venir." }] },
  { year: 2010, color: "#f97316", icon: "quake", facts: [
    { id: "haiti", kind: "mindset", title: "Le séisme d'Haïti", text: "Le 12 janvier 2010, un séisme frappe Haïti et fait plus de 200 000 morts selon les estimations. Une immense chaîne de solidarité internationale se met en place." },
    { id: "sidibouzid", kind: "figure", title: "Sidi Bouzid, 17 décembre 2010", text: "En Tunisie, l'immolation de Mohamed Bouazizi, jeune vendeur ambulant, déclenche un mouvement de protestation dans tout le pays." }] },
  { year: 2011, color: "#e70013", icon: "flag", facts: [
    { id: "revolution", kind: "mindset", title: "La révolution tunisienne", text: "Le 14 janvier 2011, le président Ben Ali quitte le pouvoir. La révolution tunisienne inspire d'autres soulèvements dans le monde arabe : on parle du « Printemps arabe »." },
    { id: "fukushima", kind: "innovation", title: "Fukushima", text: "Le 11 mars 2011, un séisme et un tsunami frappent le Japon et provoquent un accident nucléaire à la centrale de Fukushima Daiichi. Le débat sur l'énergie nucléaire est relancé dans le monde." }] },
  { year: 2012, color: "#67d9ef", icon: "atom", facts: [
    { id: "higgs", kind: "innovation", title: "Le boson de Higgs", text: "Le 4 juillet 2012, le CERN annonce la découverte d'une particule compatible avec le boson de Higgs, prédit depuis 1964. (Vivez cette époque au musée !)" },
    { id: "curiosity", kind: "innovation", title: "Curiosity sur Mars", text: "En août 2012, le rover Curiosity de la NASA se pose dans le cratère Gale pour étudier si Mars a pu abriter la vie." }] },
  { year: 2013, color: "#94a3b8", icon: "eye", facts: [
    { id: "snowden", kind: "mindset", title: "Les révélations sur la surveillance", text: "En juin 2013, des documents transmis à la presse par Edward Snowden révèlent l'ampleur de la surveillance de masse des communications. Le débat sur la vie privée devient mondial." }] },
  { year: 2014, color: "#84cc16", icon: "comet", facts: [
    { id: "philae", kind: "innovation", title: "Un atterrisseur sur une comète", text: "En novembre 2014, le robot Philae de la mission européenne Rosetta se pose sur la comète 67P : une première dans l'histoire." },
    { id: "ebola", kind: "mindset", title: "L'épidémie d'Ebola", text: "De 2014 à 2016, l'épidémie d'Ebola en Afrique de l'Ouest fait plus de 11 000 morts. Soignants et communautés locales sont en première ligne." }] },
  { year: 2015, color: "#c084fc", icon: "wave", facts: [
    { id: "ligo", kind: "innovation", title: "Les ondes gravitationnelles", text: "Le 14 septembre 2015, LIGO détecte pour la première fois des ondes gravitationnelles, cent ans après leur prédiction par Einstein. (Vivez cette époque au musée !)" },
    { id: "paris", kind: "mindset", title: "L'Accord de Paris", text: "En décembre 2015, lors de la COP21, les pays du monde adoptent l'Accord de Paris pour limiter le réchauffement climatique." }] },
  { year: 2016, color: "#facc15", icon: "go", facts: [
    { id: "alphago", kind: "innovation", title: "AlphaGo bat un champion de go", text: "En mars 2016, le programme AlphaGo de DeepMind bat Lee Sedol, l'un des meilleurs joueurs de go au monde. L'apprentissage profond fait la une." },
    { id: "brexit", kind: "mindset", title: "Le vote du Brexit", text: "En juin 2016, les électeurs du Royaume-Uni votent par référendum pour quitter l'Union européenne. La sortie sera effective en janvier 2020." }] },
  { year: 2017, color: "#f472b6", icon: "voice", facts: [
    { id: "metoo", kind: "mindset", title: "Le mouvement #MeToo", text: "À partir d'octobre 2017, des millions de personnes témoignent sur les réseaux sociaux des violences sexuelles subies. Le mouvement change le regard de la société." }] },
  { year: 2018, color: "#22c55e", icon: "leaf", facts: [
    { id: "greta", kind: "figure", title: "Les grèves pour le climat", text: "En août 2018, la jeune Suédoise Greta Thunberg commence une grève scolaire pour le climat devant le Parlement de Stockholm. Des millions de jeunes la suivront dans les « Fridays for Future »." }] },
  { year: 2019, color: "#fb923c", icon: "blackhole", facts: [
    { id: "eht", kind: "innovation", title: "La première image d'un trou noir", text: "En avril 2019, l'Event Horizon Telescope, un réseau de radiotélescopes répartis sur toute la Terre, publie la première image d'un trou noir, au cœur de la galaxie M87." },
    { id: "notredame", kind: "culture", title: "L'incendie de Notre-Dame", text: "Le 15 avril 2019, la cathédrale Notre-Dame de Paris est gravement endommagée par un incendie. Elle rouvre au public en décembre 2024 après cinq ans de travaux." }] },
  { year: 2020, color: "#f43f5e", icon: "virus", facts: [
    { id: "covid", kind: "mindset", title: "La pandémie de Covid-19", text: "Le 11 mars 2020, l'OMS qualifie de pandémie la maladie Covid-19. Confinements, masques, écoles fermées : une grande partie de l'humanité vit la même épreuve en même temps." },
    { id: "soignants", kind: "figure", title: "Les soignants applaudis", text: "Pendant les confinements, dans de nombreux pays, les habitants applaudissent chaque soir à leur fenêtre pour remercier soignants et travailleurs essentiels." },
    { id: "arnm", kind: "innovation", title: "Les vaccins à ARN messager", text: "Fin 2020, moins d'un an après l'identification du virus, les premiers vaccins à ARN messager sont autorisés. Une prouesse rendue possible par des décennies de recherche." }] },
  { year: 2021, color: "#eab308", icon: "telescope", facts: [
    { id: "perseverance", kind: "innovation", title: "Perseverance et Ingenuity", text: "En février 2021, le rover Perseverance se pose sur Mars. Son petit hélicoptère Ingenuity réalise en avril le premier vol motorisé sur une autre planète." },
    { id: "webb", kind: "innovation", title: "Le lancement de James Webb", text: "Le 25 décembre 2021, le télescope spatial James Webb décolle de Kourou, en Guyane, à bord d'une fusée Ariane 5." }] },
  { year: 2022, color: "#10b981", icon: "chat", facts: [
    { id: "jwst", kind: "innovation", title: "Les premières images de Webb", text: "En juillet 2022, James Webb dévoile ses premières images : des galaxies lointaines d'une netteté jamais vue." },
    { id: "chatgpt", kind: "innovation", title: "L'IA générative grand public", text: "En novembre 2022, ChatGPT est ouvert au public. Des millions de personnes découvrent les assistants conversationnels, avec leurs promesses et leurs risques." },
    { id: "ukraine", kind: "mindset", title: "La guerre en Ukraine", text: "Le 24 février 2022, la Russie lance une invasion à grande échelle de l'Ukraine. La guerre provoque des millions de déplacés et bouleverse l'Europe." }] },
  { year: 2023, color: "#60a5fa", icon: "dna", facts: [
    { id: "kariko", kind: "figure", title: "Nobel pour l'ARN messager", text: "Le prix Nobel de médecine 2023 récompense Katalin Karikó et Drew Weissman, dont les travaux ont permis les vaccins à ARN messager contre la Covid-19." }] },
  { year: 2024, color: "#fbbf24", icon: "rings", facts: [
    { id: "paris2024", kind: "culture", title: "Les Jeux olympiques de Paris", text: "À l'été 2024, Paris accueille les Jeux olympiques et paralympiques, avec une cérémonie d'ouverture sur la Seine." }] },
  { year: 2025, color: "#34d399", icon: "leaf", facts: [
    { id: "cop30", kind: "mindset", title: "La COP30 en Amazonie", text: "En novembre 2025, la conférence de l'ONU sur le climat se tient à Belém, au Brésil, aux portes de la forêt amazonienne, dix ans après l'Accord de Paris." }] },
  { year: 2026, color: "#22d3ee", icon: "archive", facts: [
    { id: "today", kind: "culture", title: "Ici s'arrêtent les Archives", text: "2026 : la Coupe du monde de football se joue aux États-Unis, au Canada et au Mexique, et des étudiants passent une nuit entière à coder pour la Nuit de l'Info. Après cette date, l'histoire reste à écrire : de 2027 à 2046, c'est à vous de sauver le monde." }] }
];
export const TIMELINE_FACTS = TIMELINE.reduce((n, y) => n + y.facts.length, 0);
