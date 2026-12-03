// Real archive footage: photos and films of the actual events, all from Wikimedia Commons
// under public domain or Creative Commons licences (author and licence are always shown).
// Bundled in public/media (falls back to streaming from Wikimedia for any missing file).
// 2030 and 2034 are imagined eras: their images are real present-day examples of the ideas.

import { FOOTAGE_URLS } from "./footageUrls.js";
import { LOCAL_MEDIA } from "./footageLocal.js";

export const localName = (f) => f.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9.]+/g, "_");

const FILE = "https://commons.wikimedia.org/wiki/Special:FilePath/";
// Direct upload.wikimedia.org URL (CORS-enabled, usable as a WebGL texture), ~960px or ~1920px
export const mediaUrl = (file, width) => {
  const local = localName(file);
  if (LOCAL_MEDIA.has(local)) return `/media/${local}`; // bundled copy
  const u = FOOTAGE_URLS[file];
  if (u) return u.length === 1 ? u[0] : u[width && width > 1000 ? 1 : 0];
  return `${FILE}${encodeURIComponent(file)}${width ? `?width=${width}` : ""}`;
};
export const sourceUrl = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;

const img = (file, caption, credit, license) => ({ type: "image", file, caption, credit, license });
const vid = (file, caption, credit, license) => ({ type: "video", file, caption, credit, license });

const M = {
  fermilab: img("Photo of the Week- July 6, 2012 (7652236802).jpg", "4 juillet 2012, 2 h du matin : plus de 200 chercheurs du Fermilab (États-Unis) suivent en direct l'annonce du CERN. Ils applaudissent quand le directeur déclare : « Je pense que nous l'avons. »", "Fermilab / U.S. Department of Energy", "Domaine public"),
  lhc: img("Views of the LHC tunnel sector 3-4, tirage 2.jpg", "Le tunnel du Grand collisionneur de hadrons (LHC) : 27 km d'aimants supraconducteurs sous la frontière franco-suisse.", "Maximilien Brice (CERN)", "CC BY-SA 3.0"),
  atlas: img("CERN ATLAS Detector.jpg", "Le détecteur ATLAS, haut comme un immeuble de huit étages, l'un des deux instruments qui ont observé le boson.", "Simon Waldherr", "CC BY-SA 4.0"),
  gianotti: img("Fabiola Gianotti Royal Society.jpg", "Fabiola Gianotti, porte-parole d'ATLAS en 2012, puis directrice générale du CERN.", "Duncan Hull", "CC BY-SA 4.0"),
  higgs: img("François Englert and Peter Higgs.jpg", "François Englert et Peter Higgs, prix Nobel de physique 2013.", "Gert-Martin Greuel, Pnicolet, César (Wikimedia Commons)", "CC BY-SA 3.0"),
  msl: img("HiRISE image of MSL during EDL.png", "Août 2012 : photographié depuis l'orbite par la sonde MRO, Curiosity descend sous son parachute vers Mars.", "NASA/JPL/University of Arizona", "Domaine public"),
  mslLanded: img("MRO sees Curiosity landing.jpg", "Les traces de l'atterrissage de Curiosity vues depuis l'orbite martienne.", "NASA/JPL-Caltech/Univ. of Arizona", "Domaine public"),
  lumia: img("Nokia Lumia 610-01.JPG", "Un smartphone de 2012 : écran tactile, appareil photo, GPS et Internet dans la poche.", "Maher27777", "Domaine public"),
  ligo: img("LIGO Hanford aerial 05.jpg", "L'observatoire LIGO de Hanford (États-Unis) : deux bras de 4 km en forme de L.", "LIGO Laboratory", "Domaine public"),
  chirp: vid("The Sound of Two Black Holes Colliding.webm", "Le « chirp » de 2015 : le signal de deux trous noirs qui fusionnent, converti en son.", "LIGO Lab Caltech / MIT", "CC BY 3.0"),
  lensing: vid("BBH gravitational lensing of gw150914.webm", "Simulation de la fusion des deux trous noirs de GW150914 : la lumière des étoiles est déformée par la gravité.", "Simulating eXtreme Spacetimes (SXS)", "CC BY-SA 4.0"),
  thorne: img("Kip Thorne at Caltech.jpg", "Kip Thorne, physicien théoricien, prix Nobel 2017 pour LIGO.", "Keenan Pepper", "CC BY-SA 3.0"),
  weiss: img("Rainer Weiss EM1B8841 (24027015857).jpg", "Rainer Weiss, pionnier de l'interféromètre de LIGO, prix Nobel 2017.", "Bengt Nyman", "CC BY 2.0"),
  cop21: img("Secretary Kerry Joins Plenary Session of the COP21 Climate Change Conference (23581886671).jpg", "Décembre 2015, salle plénière de la COP21 au Bourget : les délégations du monde entier négocient l'Accord de Paris.", "U.S. Department of State", "Domaine public"),
  pluto: img("Pluto in True Color - High-Res.jpg", "Pluton en vraies couleurs, photographiée par New Horizons le 14 juillet 2015, avec sa plaine glacée en forme de cœur.", "NASA/JHUAPL/SwRI", "Domaine public"),
  plutoFly: vid("Pluto Flyover from New Horizons.webm", "Survol de Pluton reconstitué à partir des vraies images de New Horizons.", "NASA/JHUAPL/SwRI/LPI", "CC BY 3.0"),
  crispr: img("Emmanuelle Charpentier and Jennifer Doudna.jpg", "Emmanuelle Charpentier et Jennifer Doudna, inventrices de CRISPR-Cas9, prix Nobel de chimie 2020.", "Bianca Fioretti (Hallbauer & Fioretti) ; Duncan Hull / The Royal Society", "CC BY-SA 4.0"),
  repair: img("Repair Cafe by Ilvy Njiokiktjien.jpg", "Un vrai Repair Café aux Pays-Bas, là où le mouvement est né en 2009.", "Ilvy Njiokiktjien", "CC BY-SA 3.0"),
  solar: img("Rooftop solar panels in Caldicot - geograph.org.uk - 6388281.jpg", "Des panneaux solaires sur les toits d'une rue au Pays de Galles : la transition commence déjà aujourd'hui.", "Jaggery", "CC BY-SA 2.0"),
  garden: img("New-York VIA-VERDE community-garden (12222069676).jpg", "Le jardin partagé sur les toits de Via Verde, à New York.", "U.S. Environmental Protection Agency", "Domaine public"),
  radio: img("Amateur radio field day station - geograph.org.uk - 280287.jpg", "Une station de radioamateurs installée en plein air, capable de communiquer sans aucun réseau.", "Steve F", "CC BY-SA 2.0"),
  library: img("People studying in the Wolfson Reading Room of Manchester Central Library 01.jpg", "La salle de lecture de la bibliothèque centrale de Manchester : le savoir partagé, ouvert à tous.", "Ridiculopathy", "CC0"),
  vault: img("Entrance to Svalbard Global Seed Vault in 2008.jpg", "L'entrée de la réserve mondiale de semences du Svalbard, au lendemain de son ouverture en 2008.", "Dag Endresen", "CC BY")
};

// Footage for each discovery (era:id) and the opening reel of each era
export const DISCOVERY_FOOTAGE = {
  "0:webcast": [M.fermilab, M.atlas], "0:gianotti": [M.gianotti], "0:higgs": [M.higgs], "0:curiosity": [M.msl, M.mslLanded],
  "0:smartphone": [M.lumia], "0:openmind": [M.lhc],
  "1:ligo": [M.ligo, M.chirp], "1:thorne": [M.weiss, M.thorne], "1:cop21": [M.cop21], "1:pluto": [M.pluto, M.plutoFly], "1:crispr": [M.crispr],
  "2:repair": [M.repair], "2:solar": [M.solar], "2:garden": [M.garden], "2:coop": [M.solar], "2:humanloop": [M.repair],
  "3:hamradio": [M.radio], "3:library": [M.library], "3:seedvault": [M.vault], "3:copies": [M.library], "3:mutualaid": [M.radio]
};

export const ERA_REELS = [
  { title: "ARCHIVES FILMÉES  |  2012", shots: [M.lhc, M.atlas, M.fermilab, M.msl] },
  { title: "ARCHIVES FILMÉES  |  2015", shots: [M.ligo, M.chirp, M.pluto, M.cop21] },
  { title: "LE FUTUR SE PRÉPARE DÉJÀ  |  2030", shots: [M.solar, M.repair, M.garden] },
  { title: "CE QUI TIENT QUAND TOUT S'ÉTEINT  |  2034", shots: [M.radio, M.library, M.vault] }
];
