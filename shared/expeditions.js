// Fictional witnesses in reconstructions inspired by the museum's historical events.
// All gameplay checks are shared between solo and the multiplayer authority.
export const EXPEDITIONS = [
  {
    year: "2012", title: "Le jour où l'invisible apparaît", location: "Campus de recherche · Genève",
    tag: "Reconstitution inspirée de la découverte du boson de Higgs · personnages fictifs",
    color: "#67d9ef", sky: "#9dbbc7", ground: "#697c72", theme: "collider",
    intro: "Les détecteurs tournent depuis la nuit. Dans quelques minutes, une équipe présentera ses résultats. Aidez-la à vérifier ce qu'elle a réellement observé.",
    npcs: [
      { name: "Dr Elias Morel", role: "Physicien · méthodique, humour pince-sans-rire", model: "scientist", pos: [-5, 17],
        greeting: "Trois cafés, deux années de données et toujours aucune permission de se tromper. Vous êtes le renfort ? Parfait. On ne découvre rien sans vérifier.",
        question: "Vous avez peur de vous tromper ?", answer: "Tous les jours. C'est pour cela que nous publions aussi nos méthodes. Le doute, bien utilisé, est un outil de précision.",
        accept: "Commencez par le refroidissement, puis synchronisez les faisceaux. Le détecteur est au fond du campus. Je vous attends avec les résultats.",
        finish: "Voilà. Deux faisceaux, des milliards de collisions, et une trace qui résiste à nos vérifications. Vous avez participé au travail invisible derrière l'annonce. Merci." },
      { name: "Nora Benali", role: "Technicienne · directe, inventive, protectrice", model: "engineer", pos: [12, -8],
        greeting: "Les grandes découvertes commencent souvent avec quelqu'un qui resserre un câble. Aujourd'hui, c'est nous.",
        question: "Un conseil pour les réglages ?", answer: "Lisez la valeur de référence sur chaque station. Prenez votre temps : une erreur de réglage se corrige, elle n'efface jamais le travail déjà fait." }
    ],
    tasks: [
      { id: "cool", title: "Stabiliser le circuit cryogénique", pos: [-13, 6], mode: "tune", target: 3, unit: "niveau", clue: "La référence de cette simulation est le niveau 3. Réglez la vanne, puis validez.", success: "Circuit stable. Les aimants peuvent maintenir les faisceaux sur leur trajectoire." },
      { id: "beam", title: "Synchroniser les deux faisceaux", pos: [13, -2], mode: "sequence", sequence: [0, 2, 1], symbols: ["Injecter", "Croiser", "Accélérer"], clue: "Procédure : injecter → accélérer → croiser. Les faisceaux doivent se rencontrer dans le détecteur.", success: "Les faisceaux se croisent. Le détecteur enregistre les collisions." },
      { id: "data", title: "Vérifier la signature du détecteur", pos: [-8, -20], mode: "choice", options: ["Annoncer sans contrôle", "Comparer les observations indépendantes", "Écarter les résultats gênants"], correct: 1, clue: "Une annonce solide exige des vérifications indépendantes, pas seulement un signal spectaculaire.", success: "Observations recoupées. Rapport prêt pour Elias. Le détecteur s'illumine." }
    ]
  },
  {
    year: "2015", title: "Écouter l'espace-temps", location: "Station d'observation · nuit de veille",
    tag: "Reconstitution inspirée de la première détection d'ondes gravitationnelles · personnages fictifs",
    color: "#b7a0ff", sky: "#0d1832", ground: "#303e4c", theme: "observatory",
    intro: "Un signal inhabituel traverse la station. Ce pourrait être le bruit d'un camion… ou l'écho d'une collision de trous noirs. À vous de faire la différence.",
    npcs: [
      { name: "Dr Aïcha Diallo", role: "Astrophysicienne · émerveillée, rigoureuse, patiente", model: "astronomer", pos: [-5, 17],
        greeting: "Écoutez ce silence. Il vient peut-être de se passer quelque chose de gigantesque, très loin d'ici. Avant de nous émerveiller, éliminons le bruit.",
        question: "À quoi ressemble le signal ?", answer: "Un bref gazouillis, de plus en plus aigu. Notre instrument ne photographie pas les trous noirs : il mesure une infime variation de distance.",
        accept: "Isolez les vibrations, comparez les stations, puis transmettez un résultat vérifié. Les trois bornes sont éclairées en violet.",
        finish: "Le même signal dans deux observatoires. L'univers vient de nous offrir une nouvelle manière de l'écouter. Vous étiez là pour la première vérification." },
      { name: "Tomás Vega", role: "Opérateur de nuit · sceptique, chaleureux, amateur de radio", model: "scientist", pos: [12, -8],
        greeting: "J'avais parié sur un camion. Aïcha avait parié sur l'univers. Ne lui dites pas que je commence à changer d'avis.",
        question: "Pourquoi deux stations ?", answer: "Un bruit local ne traverse pas deux détecteurs éloignés de la même manière. Comparer les observations nous protège de nos propres envies d'y croire." }
    ],
    tasks: [
      { id: "noise", title: "Isoler le bruit terrestre", pos: [-13, 6], mode: "tune", target: 6, unit: "filtre", clue: "Le diagnostic recommande le filtre 6. Ajustez l'isolation du signal.", success: "Bruit local réduit. Le signal cosmique reste visible." },
      { id: "compare", title: "Recouper les observatoires", pos: [13, -2], mode: "sequence", sequence: [1, 0, 2], symbols: ["Comparer", "Recevoir", "Confirmer"], clue: "Recevoir les mesures → comparer les formes → confirmer la concordance.", success: "Les observations concordent. Le réseau est synchronisé." },
      { id: "publish", title: "Transmettre les données", pos: [-8, -20], mode: "choice", options: ["Publier les données et la méthode", "Conserver seulement la conclusion", "Modifier le bruit pour embellir"], correct: 0, clue: "La communauté doit pouvoir vérifier comment le résultat a été obtenu.", success: "Transmission effectuée. Le ciel révèle la fusion de deux trous noirs." }
    ]
  },
  {
    year: "2030", title: "La ville qui partage sa lumière", location: "Quartier des coopératives · futur imaginé",
    tag: "Fiction prospective · réseau énergétique citoyen",
    color: "#8ce6ad", sky: "#e4b68e", ground: "#75876a", theme: "energy",
    intro: "Au coucher du soleil, la clinique manque d'électricité. ORACLE propose de tout prendre en charge. Les habitants veulent prouver qu'ils peuvent s'organiser ensemble.",
    npcs: [
      { name: "Inès Okafor", role: "Ingénieure de quartier · audacieuse, solidaire, obstinée", model: "engineer", pos: [-5, 17],
        greeting: "La clinique a besoin de lumière, pas d'un discours. Nous avons les panneaux, les batteries et des voisins prêts à aider. Il manque quelqu'un pour relier tout ça.",
        question: "Pourquoi refuser le contrôle total ?", answer: "Une machine peut calculer un itinéraire. Décider qui mérite de l'énergie, c'est une responsabilité collective. Je veux que les habitants gardent cette voix.",
        accept: "Réglez le stockage, reconnectez le micro-réseau, puis donnez la priorité aux soins. Regardez les fenêtres : elles vous diront si ça marche.",
        finish: "Vous voyez la clinique ? Elle est allumée. Personne n'a dû abandonner sa voix pour cela. Voilà le genre de futur que je veux construire." },
      { name: "Malik Sow", role: "Jardinier et voisin · calme, malicieux, pragmatique", model: "archivist", pos: [12, -8],
        greeting: "Les tomates poussent au soleil, les communautés poussent à la confiance. Pour la batterie, demandez plutôt à Inès.",
        question: "Que risque le quartier ?", answer: "De devenir dépendant d'un système que personne ne peut réparer. Gardez des plans ouverts et des gens capables de s'entraider." }
    ],
    tasks: [
      { id: "battery", title: "Équilibrer le stockage solaire", pos: [-13, 6], mode: "tune", target: 4, unit: "réserve", clue: "Le quartier doit conserver quatre unités de réserve. Réglez le stockage sur 4.", success: "Réserve stabilisée. Les panneaux alimentent les batteries." },
      { id: "grid", title: "Reconnecter le micro-réseau", pos: [13, -2], mode: "sequence", sequence: [2, 0, 1], symbols: ["Stocker", "Distribuer", "Produire"], clue: "Produire → stocker → distribuer. Évitez de distribuer avant d'avoir stabilisé le stockage.", success: "Le réseau citoyen est reconnecté. Les maisons retrouvent leur lumière." },
      { id: "clinic", title: "Alimenter la clinique", pos: [-8, -20], mode: "choice", options: ["Éclairer d'abord les publicités", "Laisser ORACLE choisir sans contrôle", "Prioriser les soins avec les habitants"], correct: 2, clue: "Le besoin urgent est connu : la clinique. Les habitants doivent conserver le contrôle.", success: "La clinique est alimentée. Retournez annoncer la nouvelle à Inès." }
    ]
  },
  {
    year: "2034", title: "Ce qu'aucune panne n'efface", location: "Refuge des archives · lendemain du blackout",
    tag: "Fiction prospective · reconstruction après ORACLE",
    color: "#ffbe80", sky: "#333c47", ground: "#5f5b51", theme: "refuge",
    intro: "Le réseau est tombé. Dans une cour transformée en refuge, une radio grésille. Il reste des livres, des semences et des gens qui refusent d'abandonner.",
    npcs: [
      { name: "Gabriel Laurent", role: "Bibliothécaire-radioamateur · anxieux, tendre, courageux", model: "archivist", pos: [-5, 17],
        greeting: "J'ai sauvé les livres de cuisine avant les encyclopédies. On me l'a reproché. Puis il a fallu nourrir tout le monde. Aidez-nous à garder le reste vivant.",
        question: "Vous pensez qu'on peut gagner ?", answer: "Oui. Pas en sachant tout. En sauvegardant assez pour apprendre à nouveau. Une copie, une voix à la radio, une personne qui répond : c'est déjà une victoire.",
        accept: "Trouvez notre fréquence, sécurisez les copies et préparez un envoi de semences. Aucun échec n'efface les étapes terminées. Nous recommencerons ensemble.",
        finish: "Quelqu'un a répondu à la radio. Ils ont reçu les archives. Ce soir, nous ne sommes plus seuls. Emportez cette mémoire : elle appartient à tout le monde." },
      { name: "Leïla Haddad", role: "Secouriste · lucide, énergique, humour noir", model: "engineer", pos: [12, -8],
        greeting: "Le réseau est mort, mais mon équipe tient debout. Deux bonnes nouvelles si vous aimez compter avec optimisme.",
        question: "Comment aider sans aggraver la situation ?", answer: "Dupliquer avant de déplacer. Vérifier avant d'envoyer. Et ne jamais confier l'unique copie à une seule machine." }
    ],
    tasks: [
      { id: "radio", title: "Rétablir le contact radio", pos: [-13, 6], mode: "tune", target: 7, unit: "canal", clue: "Le dernier message indique le canal 7. Réglez le récepteur pour retrouver le réseau de refuges.", success: "Contact établi. Une autre communauté vous entend." },
      { id: "backup", title: "Sauvegarder les archives", pos: [13, -2], mode: "sequence", sequence: [0, 2, 1], symbols: ["Copier", "Distribuer", "Vérifier"], clue: "Copier → vérifier → distribuer. Ne déplacez jamais l'unique exemplaire.", success: "Copies vérifiées et distribuées. Le savoir ne dépend plus d'un seul réseau." },
      { id: "seeds", title: "Préparer la reconstruction", pos: [-8, -20], mode: "choice", options: ["Garder toutes les graines au refuge", "Partager semences et méthodes de culture", "Confier l'unique réserve à ORACLE"], correct: 1, clue: "La résilience vient de plusieurs communautés capables de cultiver et de transmettre.", success: "Le convoi est prêt. Les lumières du refuge annoncent un nouveau départ." }
    ]
  }
];

export const expeditionOrigin = (i) => [200 + i * 160, -200];
export const expeditionPoint = (i, p) => { const [x, z] = expeditionOrigin(i); return [x + p[0], z + p[1]]; };
export const expeditionAt = (x, z) => EXPEDITIONS.findIndex((_, i) => {
  const [ox, oz] = expeditionOrigin(i); return Math.abs(x - ox) <= 45 && Math.abs(z - oz) <= 45;
});
export const freshExpeditions = () => EXPEDITIONS.map(() => ({ started: false, completed: false, tasks: [], rapport: 0 }));

export function applyExpedition(state, action, playerId, ctx, reachable) {
  const i = action.era, def = EXPEDITIONS[i], progress = state.expeditions?.[i];
  const fail = (error) => ({ ok: false, error, events: [] });
  if (!Number.isInteger(i) || !def || !progress || i > reachable) return fail("Cette époque n'est pas encore accessible.");
  if (state.phase === "ENDING") return fail("L'expédition est terminée. Vous pouvez encore explorer.");
  const task = def.tasks.find((t) => t.id === action.taskId);
  const spot = action.kind === "task" ? task?.pos : def.npcs[0].pos;
  const pos = ctx.positions?.[playerId];
  if (!spot || !pos) return fail("Approchez-vous de votre interlocuteur ou de la station.");
  const [x, z] = expeditionPoint(i, spot);
  if (Math.hypot(pos[0] - x, pos[1] - z) > 4.5) return fail("Approchez-vous pour interagir.");
  if (progress.completed) return { ok: true, events: [] };
  if (action.kind === "accept") {
    if (progress.started) return { ok: true, events: [] };
    progress.started = true;
    progress.rapport = action.approach === "listen" ? 1 : 0;
    return { ok: true, events: [{ type: "expedition:update", era: i, text: def.npcs[0].accept, speaker: def.npcs[0].name }] };
  }
  if (!progress.started) return fail(`Parlez d'abord à ${def.npcs[0].name}.`);
  if (action.kind === "task") {
    if (progress.tasks.includes(task.id)) return { ok: true, events: [] };
    const next = def.tasks.find((t) => !progress.tasks.includes(t.id));
    if (task.id !== next.id) return fail(`D'abord : ${next.title}.`);
    const valid = task.mode === "tune" ? action.value === task.target
      : task.mode === "choice" ? action.value === task.correct
      : Array.isArray(action.value) && action.value.length === task.sequence.length && action.value.every((v, n) => v === task.sequence[n]);
    if (!valid) return fail("Réglage incorrect. Relisez l'indice et réessayez : vos étapes terminées sont conservées.");
    progress.tasks.push(task.id);
    return { ok: true, events: [{ type: "expedition:update", era: i, text: task.success, speaker: def.npcs[0].name }] };
  }
  if (action.kind === "finish") {
    if (progress.tasks.length !== def.tasks.length) return fail("Terminez les trois opérations avant le compte rendu.");
    progress.completed = true;
    return { ok: true, events: [{ type: "expedition:complete", era: i, text: def.npcs[0].finish, speaker: def.npcs[0].name }] };
  }
  return fail("Interaction inconnue.");
}
