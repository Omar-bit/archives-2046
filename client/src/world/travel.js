// Free travel between worlds (the "Voyager" menu): jump straight to the museum, any era or any
// stopover without replaying the story in order. Entering an era that the story hasn't unlocked
// yet is a free visit: discoveries and activities work, the shared mission stays as it is.
import { useStore } from "../state/store.js";
import { sfx } from "../audio/sfx.js";
import { playCinematic } from "./cinematic.js";

export const DESTINATIONS = [
  { id: "museum", label: "Menu des mondes", sub: "Toutes les cartes, filtrées par année", kind: "museum" },
  { section: "LES ARCHIVES  |  2006 - 2026" },
  { id: "timeline", hidden: true, year: 2006, yearLabel: "2006 - 2026", color: "#a78bfa", label: "La Grande Frise 2006 - 2026", sub: "Vingt ans d'histoire : science, politique, pandémie de Covid-19", kind: "escale", cine: "timeline" },
  { id: "era0", year: 2012, yearLabel: "2012", color: "#38bdf8", label: "2012 : Genève", sub: "Le boson de Higgs en direct, Curiosity, Stratos", kind: "era", era: 0 },
  { id: "era1", year: 2015, yearLabel: "2015", color: "#818cf8", label: "2015 : Hanford", sub: "Les ondes gravitationnelles, Pluton, la COP21", kind: "era", era: 1 },
  { section: "SAUVER LE MONDE  |  2027 - 2046" },
  { id: "finale", hidden: true, year: 2033, yearLabel: "2033", color: "#f43f5e", label: "2033 : L'Effacement", sub: "ORACLE efface les Archives. Sauvez vingt ans de mémoire !", kind: "escale", cine: "finale" },
  { id: "era2", hidden: true, year: 2030, yearLabel: "2030", color: "#34d399", label: "2030 : quartier solaire", sub: "Futur imaginé : réparer, partager, produire", kind: "era", era: 2 },
  { id: "era3", hidden: true, year: 2034, yearLabel: "2034", color: "#f59e0b", label: "2034 : le refuge", sub: "Futur imaginé : après le grand blackout", kind: "era", era: 3 },
  { section: "ESCALES" },
  { id: "concert", year: 2009, yearLabel: "2009", color: "#e879f9", label: "Concert hommage, juillet 2009", sub: "La pop et le moonwalk : dansez en rythme", kind: "escale", cine: "concert" },
  { id: "tn", year: 2026, yearLabel: "Aujourd'hui", color: "#e70013", label: "Escale : Sidi Bou Saïd", sub: "Nager, sauver, plonger, le jasmin", kind: "escale", cine: "tunisia" },
  { id: "moon", hidden: true, year: 1969, yearLabel: "1969", color: "#cbd5e1", label: "Escale : la Lune, 20 juillet 1969", sub: "Apollo 11 : premier pas, drapeau, expériences, gravité lunaire", kind: "escale", cine: "moon" },
  { id: "berlin", year: 2006, yearLabel: "2006", color: "#22c55e", label: "Escale : Berlin, 9 juillet 2006", sub: "La finale de la Coupe du monde, tirs au but", kind: "escale", cine: "berlin" }
];

export function travelTo(id) {
  const d = DESTINATIONS.find((x) => x.id && x.id === id && !x.hidden);
  if (!d) return;
  const st = useStore.getState();
  useStore.setState({ showTravel: false, cinematic: null, discovery: null, reel: null, encounter: null, plaque: null, puzzlePanel: null, tnFact: null });
  sfx("portal");
  if (d.kind === "museum") return useStore.setState({ escale: false, expedition: null, interior: null });
  if (d.kind === "escale") { useStore.setState({ expedition: null, escale: d.id }); return playCinematic(d.cine, {}); }
  useStore.setState({ escale: false, expedition: d.era });
  playCinematic("arrival", { era: d.era }, () => st.say?.("Visite libre : explorez l'époque, ses découvertes et ses activités.", "Voyage"));
}
