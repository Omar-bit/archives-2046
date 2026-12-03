// Free travel between worlds (the "Voyager" menu): jump straight to the museum, any era or any
// stopover without replaying the story in order. Entering an era that the story hasn't unlocked
// yet is a free visit: discoveries and activities work, the shared mission stays as it is.
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { playCinematic } from "./cinematic.js";

export const DESTINATIONS = [
  { id: "museum", label: "Le Musée des Archives", sub: "L'atrium et les salles", kind: "museum" },
  { section: "LES ARCHIVES  |  2006 - 2026" },
  { id: "timeline", label: "La Grande Frise 2006 - 2026", sub: "Vingt ans d'histoire : science, politique, pandémie de Covid-19", kind: "escale", cine: "timeline" },
  { id: "era0", label: "2012 : Genève", sub: "Le boson de Higgs en direct, Curiosity, Stratos", kind: "era", era: 0 },
  { id: "era1", label: "2015 : Hanford", sub: "Les ondes gravitationnelles, Pluton, la COP21", kind: "era", era: 1 },
  { section: "SAUVER LE MONDE  |  2027 - 2046" },
  { id: "finale", label: "2033 : L'Effacement", sub: "ORACLE efface les Archives. Sauvez vingt ans de mémoire !", kind: "escale", cine: "finale" },
  { id: "era2", label: "2030 : quartier solaire", sub: "Futur imaginé : réparer, partager, produire", kind: "era", era: 2 },
  { id: "era3", label: "2034 : le refuge", sub: "Futur imaginé : après le grand blackout", kind: "era", era: 3 },
  { section: "ESCALES" },
  { id: "concert", label: "Concert hommage, juillet 2009", sub: "La pop et le moonwalk : dansez en rythme", kind: "escale", cine: "concert" },
  { id: "tn", label: "Escale : Sidi Bou Saïd", sub: "Nager, sauver, plonger, le jasmin", kind: "escale", cine: "tunisia" },
  { id: "moon", label: "Escale : la Lune, 20 juillet 1969", sub: "Apollo 11 : premier pas, drapeau, expériences, gravité lunaire", kind: "escale", cine: "moon" },
  { id: "berlin", label: "Escale : Berlin, 9 juillet 2006", sub: "La finale de la Coupe du monde, tirs au but", kind: "escale", cine: "berlin" }
];

export function travelTo(id) {
  const d = DESTINATIONS.find((x) => x.id && x.id === id);
  if (!d) return;
  const st = useStore.getState();
  useStore.setState({ showTravel: false, cinematic: null, discovery: null, reel: null, encounter: null, plaque: null, puzzlePanel: null, tnFact: null });
  sfx("portal");
  if (d.kind === "museum") return useStore.setState({ escale: false, expedition: null });
  if (d.kind === "escale") { useStore.setState({ expedition: null, escale: d.id }); return playCinematic(d.cine, {}); }
  useStore.setState({ escale: false, expedition: d.era });
  playCinematic("arrival", { era: d.era }, () => st.say?.("Visite libre : explorez l'époque, ses découvertes et ses activités.", "Voyage"));
}
