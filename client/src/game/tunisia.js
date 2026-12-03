// Escale en Tunisie: Sidi Bou Saïd by the sea. Real facts about Tunisia (verifiable, no invented
// quotes for real people) and the fictional locals you meet. Coordinates are local (origin
// [0, 400] in the world): z < -2 the white-and-blue village, then the beach, then the sea.

export const TN_ORIGIN = [0, 400];

export const TN_FACTS = [
  { id: "sidibou", kind: "culture", pos: [-14, -12], title: "Sidi Bou Saïd, en blanc et bleu",
    text: "Perché au-dessus du golfe de Tunis, le village est protégé depuis un décret de 1915. Ses murs blanchis à la chaux, ses portes et ses moucharabiehs bleus sont devenus un symbole de la Tunisie." },
  { id: "carthage", kind: "culture", pos: [16, -30], title: "Carthage, patrimoine de l'humanité",
    text: "Fondée selon la tradition au IXe siècle avant notre ère, Carthage fut une grande puissance de la Méditerranée. Son site archéologique est inscrit au patrimoine mondial de l'UNESCO depuis 1979." },
  { id: "csp", kind: "mindset", pos: [-16, -30], title: "Le Code du statut personnel (1956)",
    text: "Adopté en 1956, ce code abolit la polygamie, instaure le divorce judiciaire et fixe le consentement des deux époux au mariage. Il fait de la Tunisie un pionnier des droits des femmes dans le monde arabe." },
  { id: "quartet", kind: "figure", pos: [6, -36], title: "Le Quartet, prix Nobel de la paix 2015",
    text: "Quatre organisations de la société civile (le syndicat UGTT, le patronat UTICA, la Ligue des droits de l'homme et l'Ordre des avocats) ont mené le dialogue national. Elles reçoivent le prix Nobel de la paix 2015 pour leur rôle dans la transition démocratique." },
  { id: "mellouli", kind: "figure", pos: [-28, -4], title: "Oussama Mellouli, champion de nage",
    text: "Le nageur tunisien remporte l'or du 1500 m nage libre aux Jeux de Pékin en 2008, puis l'or du 10 km en eau libre aux Jeux de Londres en 2012 : un exploit dans deux disciplines très différentes." },
  { id: "jabeur", kind: "figure", pos: [24, -14], title: "Ons Jabeur, la ministre du bonheur",
    text: "En 2022, Ons Jabeur devient la première joueuse africaine et arabe à atteindre une finale de Grand Chelem, à Wimbledon. Son jeu créatif et son sourire lui valent ce surnom affectueux." },
  { id: "khaldoun", kind: "innovation", pos: [-6, -36], title: "Ibn Khaldoun, né à Tunis en 1332",
    text: "Historien et penseur, il écrit la Muqaddima, où il étudie comment les sociétés naissent, prospèrent et déclinent. Il est souvent considéré comme l'un des précurseurs de la sociologie." },
  { id: "couscous", kind: "culture", pos: [14, -20], title: "Couscous et jasmin",
    text: "En 2020, les savoirs et pratiques du couscous sont inscrits au patrimoine immatériel de l'UNESCO par l'Algérie, la Mauritanie, le Maroc et la Tunisie. Et l'été, on offre le machmoum, un petit bouquet de jasmin." },
  { id: "zarzis", kind: "mindset", pos: [10, 2], title: "Les sauveteurs de la mer",
    text: "Sur les côtes tunisiennes, comme à Zarzis, des pêcheurs et des sauveteurs ont porté secours à de nombreuses personnes en détresse en Méditerranée. Savoir nager et secourir, c'est aussi une affaire de solidarité." }
];

export const TN_PEOPLE = {
  amine: { name: "Amine", role: "Maître-nageur", pos: [8, -1], model: "engineer",
    hello: "Ahla bik ! Bienvenue à la plage. Je surveille la baignade... Attends : là-bas, quelqu'un est en difficulté ! Nage vite le chercher et ramène-le sur le sable !",
    during: "Vite ! Nage jusqu'à lui (Espace pour une brasse puissante), puis ramène-le vers la plage.",
    after: "Bravo, tu lui as sauvé la vie ! Un vrai sauveteur. Ici, on n'abandonne jamais personne à la mer." },
  sana: { name: "Coach Sana", role: "Entraîneuse de natation", pos: [-20, -1], model: "astronomer",
    hello: "Tu connais Oussama Mellouli ? Champion olympique du 10 km en mer à Londres, en 2012 ! Je te lance un défi : passe dans les huit bouées dans l'ordre, plus vite que mon nageur fantôme.",
    after: "Médaille d'or ! Mellouli serait fier de toi." },
  hedi: { name: "Am Hédi", role: "Patron du café", pos: [10, -22], model: "archivist",
    hello: "Marhba ! Pour le thé, il me manque du jasmin. Tu peux m'en cueillir dix fleurs dans le village ? Elles brillent dans les ruelles.",
    after: "Saha ! Voilà ton thé à la menthe avec des pignons, et un machmoum de jasmin pour l'oreille. Tu es d'ici, maintenant." }
};

// Race course: buoys in order (local x, z), then back to the start
export const TN_BUOYS = [[-14, 16], [-2, 24], [12, 30], [22, 42], [8, 52], [-10, 48], [-22, 36], [-20, 22]];
export const TN_SWIMMER = [16, 38];
export const TN_JASMINE = [[-6, -10], [-10, -18], [-18, -22], [-4, -27], [4, -14], [8, -30], [18, -26], [20, -8], [-22, -10], [-12, -34]];
