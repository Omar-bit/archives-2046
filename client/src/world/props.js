// Set dressing per era: one list of props per room, coordinates relative to the room centre
// (x across, z along: negative z = toward the far wall). Each prop is also a collider (cover),
// unless solid: false. Keep clear: the centre aisle (|x| < 2.5), the exhibits (|x| ≈ 9.4,
// z = -8/0/8), their live-scene spots (|x| ≈ 6), the core (0,0) and the puzzle spots.
export const PROPS = [
  // 0 — L'Ère Connectée: a 2010s tech lab
  [
    { type: "rack", x: -11.2, z: -4, w: 0.9, d: 1.8, h: 2.4 },
    { type: "rack", x: -11.2, z: 4, w: 0.9, d: 1.8, h: 2.4 },
    { type: "rack", x: 11.2, z: -4, w: 0.9, d: 1.8, h: 2.4 },
    { type: "rack", x: 11.2, z: 4, w: 0.9, d: 1.8, h: 2.4 },
    { type: "desk", x: -4.2, z: 4.2, w: 2.2, d: 1, h: 0.8 },
    { type: "desk", x: 4.2, z: -4.2, w: 2.2, d: 1, h: 0.8 },
    { type: "desk", x: 4.2, z: 11.5, w: 2.2, d: 1, h: 0.8 },
    { type: "rack", x: -11.2, z: 12, w: 0.9, d: 1.8, h: 2.4 },
    { type: "rack", x: 11.2, z: -12, w: 0.9, d: 1.8, h: 2.4 },
    { type: "cables", x: 0, z: 0, solid: false }
  ],
  // 1 — Les Grands Bonds: an observatory
  [
    { type: "dish", x: -4.2, z: 4.2, w: 1.4, d: 1.4, h: 1.2 },
    { type: "dish", x: 4.2, z: -4.2, w: 1.4, d: 1.4, h: 1.2 },
    { type: "console", x: -11.2, z: -4, w: 0.9, d: 2, h: 1.1 },
    { type: "console", x: 11.2, z: 4, w: 0.9, d: 2, h: 1.1 },
    { type: "telescope", x: 11, z: -4, w: 1.2, d: 1.2, h: 2.2 },
    { type: "telescope", x: -11, z: 4, w: 1.2, d: 1.2, h: 2.2 },
    { type: "stars", x: 0, z: 0, solid: false }
  ],
  // 2 — Le Point de Bascule: green tech under ORACLE's eye
  [
    { type: "solar", x: -11, z: -4, w: 1.6, d: 3, h: 1.3 },
    { type: "solar", x: 11, z: 4, w: 1.6, d: 3, h: 1.3 },
    { type: "solar", x: 11, z: -4, w: 1.6, d: 3, h: 1.3 },
    { type: "tree", x: -4.2, z: 4.2, w: 1.3, d: 1.3, h: 3 },
    { type: "tree", x: 4.2, z: -4.2, w: 1.3, d: 1.3, h: 3 },
    { type: "tree", x: -11, z: 4, w: 1.3, d: 1.3, h: 3 },
    { type: "holo", x: 0, z: 0, solid: false },
    { type: "eye", x: 0, z: 0, solid: false }
  ],
  // 3 — Les Archives Sauvées: a ruined server room after the collapse
  [
    { type: "fallen", x: -3.8, z: -4.5, w: 2.6, d: 0.9, h: 1, rot: 0.25 },
    { type: "fallen", x: 3.8, z: 4.5, w: 2.6, d: 0.9, h: 1, rot: -0.3 },
    { type: "debris", x: 11, z: -4, w: 1.4, d: 1.4, h: 0.8 },
    { type: "debris", x: -11, z: 4, w: 1.4, d: 1.4, h: 0.8 },
    { type: "rack", x: -11.2, z: -4, w: 0.9, d: 1.8, h: 2.4, broken: true },
    { type: "rack", x: 11.2, z: 12, w: 0.9, d: 1.8, h: 2.4, broken: true },
    { type: "beacon", x: 0, z: 0, solid: false }
  ],
  // 4 — Le Hall de 2046
  [
    { type: "column", x: -5, z: -11, w: 0.9, d: 0.9, h: 7 },
    { type: "column", x: 5, z: -11, w: 0.9, d: 0.9, h: 7 },
    { type: "column", x: -5, z: 11, w: 0.9, d: 0.9, h: 7 },
    { type: "column", x: 5, z: 11, w: 0.9, d: 0.9, h: 7 }
  ]
];
