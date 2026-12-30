/**
 * Tests der Arbeitskraft-Empfehlung.
 *
 * Lauf: node --test   (findet tests/ von selbst)
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const { ladeBrowserDateien } = require("./laden.js");

const G = ladeBrowserDateien(
  ["js/pricing.js"],
  ["PREISE", "empfehlePersonen", "vergleicheTeamgroessen", "berechnePreis", "formatStunden"],
);

/** Entrümpelung im Erdgeschoss, alles Weitere je Fall. */
function auftrag(extra = {}) {
  return Object.assign(
    {
      auftragsart: "entruempelung",
      wohnflaeche: 0,
      volumen: 0,
      vermuellungsgrad: "leicht",
      kellerabteil: false,
      dauer: 0,
      erschwernis: "einfach",
      material: 0,
      personen: 1,
      etage: "eg",
      aufzug: true,
      zone: "zone1",
      abfallarten: [],
      zusatzkosten: 0,
      schwerlast: false,
    },
    extra,
  );
}

/* =========================================================================
 * Die Empfehlung kennt die Grenzen des Betriebs
 * ====================================================================== */

test("es gibt drei Leute, also empfiehlt das Werkzeug nie mehr", () => {
  // Just, Luis und Fabio
  assert.equal(G.PREISE.team.verfuegbar, 3);

  // Ein Auftrag, der jede Schwelle reißt
  const riesig = auftrag({ volumen: 200, etage: "5", aufzug: false, schwerlast: true });
  const rat = G.empfehlePersonen(riesig);
  assert.equal(rat.personen, 3, "mehr Leute gibt es nicht");
  assert.ok(
    rat.warnungen.some((w) => w.includes("Mehr Leute gibt es nicht")),
    "stattdessen muss es gesagt werden: " + JSON.stringify(rat.warnungen),
  );
});

test("kleiner Auftrag: allein", () => {
  const rat = G.empfehlePersonen(auftrag({ volumen: 5 }));
  assert.equal(rat.personen, 1);
  assert.ok(rat.gruende[0].includes("allein"), rat.gruende.join(" | "));
  // Länge statt deepEqual: Arrays aus dem vm-Kontext haben andere
  // Prototypen, die deepEqual mitvergleicht (siehe tests/laden.js).
  assert.equal(rat.warnungen.length, 0);
});

/* =========================================================================
 * Die einzelnen Gründe
 * ====================================================================== */

test("Schwerlast zwingt zu zweit, unabhängig von Menge und Etage", () => {
  const rat = G.empfehlePersonen(auftrag({ volumen: 2, schwerlast: true }));
  assert.equal(rat.personen, 2);
  assert.ok(
    rat.gruende.some((g) => g.includes("Schweres Einzelstück")),
    rat.gruende.join(" | "),
  );
});

test("ab der Mengenschwelle die zweite Person", () => {
  const schwelle = G.PREISE.team.zweitePersonAbKubikmeter;
  assert.equal(G.empfehlePersonen(auftrag({ volumen: schwelle - 1 })).personen, 1);
  assert.equal(G.empfehlePersonen(auftrag({ volumen: schwelle })).personen, 2);
});

test("Tragen ohne Aufzug zählt erst ab einer Menge, die sich lohnt", () => {
  const t = G.PREISE.team;
  // Hohe Etage, aber nur ein paar Kisten: allein
  const wenig = auftrag({ volumen: t.etageErstAbKubikmeter - 1, etage: "3", aufzug: false });
  assert.equal(G.empfehlePersonen(wenig).personen, 1, "für drei Kisten lohnt es nicht");

  // Dieselbe Etage mit genug Menge: zu zweit
  const genug = auftrag({ volumen: t.etageErstAbKubikmeter, etage: "3", aufzug: false });
  const rat = G.empfehlePersonen(genug);
  assert.equal(rat.personen, 2);
  assert.ok(rat.gruende.some((g) => g.includes("ohne Aufzug")), rat.gruende.join(" | "));
});

test("mit Aufzug zählt die Etage nicht", () => {
  const t = G.PREISE.team;
  const mitLift = auftrag({ volumen: t.etageErstAbKubikmeter, etage: "4", aufzug: true });
  assert.equal(G.empfehlePersonen(mitLift).personen, 1);
});

test("die Tagesregel zählt nur noch die Arbeit vor Ort", () => {
  /*
   * Früher kamen zu 20 m³ (= 4 Personenstunden Räumen) noch 5 Fahrten à
   * 0,75 Std. dazu, zusammen 7,75 Std. Ohne eigenes Fahrzeug gibt es diese
   * Fahrzeit nicht mehr: 20 m³ ÷ 5 m³ je Personenstunde = 4 Std. allein.
   */
  const allein = G.berechnePreis(auftrag({ volumen: 20, personen: 1 }));
  assert.equal(allein.dauerVorOrt, 4, "nur noch die Arbeit, keine Fahrten");

  // Über einen Arbeitstag kommt man allein erst ab 8 Std. = 40 m³.
  const knapp = G.berechnePreis(auftrag({ volumen: 40, personen: 1 }));
  assert.equal(knapp.dauerVorOrt, 8);
  const drueber = G.berechnePreis(auftrag({ volumen: 45, personen: 1 }));
  assert.equal(drueber.dauerVorOrt, 9);
  const rat = G.empfehlePersonen(auftrag({ volumen: 45, personen: 1 }));
  assert.ok(rat.gruende.some((g) => g.includes("Arbeitstag")), rat.gruende.join(" | "));
});

test("Gartenauftrag: die Dauer entscheidet", () => {
  const kurz = auftrag({ auftragsart: "garten", dauer: 3, personen: 1 });
  assert.equal(G.empfehlePersonen(kurz).personen, 1);

  const lang = auftrag({ auftragsart: "garten", dauer: 10, personen: 1 });
  const rat = G.empfehlePersonen(lang);
  assert.equal(rat.personen, 2);
  assert.ok(rat.gruende.some((g) => g.includes("Arbeitstag")), rat.gruende.join(" | "));
});

/* =========================================================================
 * Der Vergleich rechnet bei GLEICHER Arbeit
 * ====================================================================== */

test("Entrümpelung: die Arbeitszeit hängt nicht an der Teamgröße", () => {
  const zeilen = G.vergleicheTeamgroessen(auftrag({ volumen: 32 }));
  assert.equal(zeilen.length, 3, "eine Zeile je verfügbarer Person");
  assert.equal(
    zeilen[0].ergebnis.arbeitsstunden,
    zeilen[1].ergebnis.arbeitsstunden,
    "32 m³ zu räumen bleibt dieselbe Arbeit, egal wer sie tut",
  );
});

test("Stundenauftrag: dieselbe Arbeit wird aufgeteilt, nicht verdoppelt", () => {
  /*
   * Der Knackpunkt: Beim Stundenauftrag gibt man die Dauer VOR ORT ein.
   * Würde der Vergleich nur die Personenzahl hochsetzen, verdoppelte sich
   * die Arbeitszeit — und der Vergleich wäre eine Falle statt einer Hilfe.
   */
  const acht = auftrag({ auftragsart: "garten", dauer: 8, personen: 1 });
  const zeilen = G.vergleicheTeamgroessen(acht);
  assert.equal(zeilen[0].ergebnis.arbeitsstunden, 8, "allein: 8 Std.");
  assert.equal(zeilen[1].ergebnis.arbeitsstunden, 8, "zu zweit: dieselben 8 Personenstunden");
  assert.equal(zeilen[1].ergebnis.dauerVorOrt, 4, "aber in der halben Zeit");
});

test("Stundenauftrag: der Vergleich geht von der aktuellen Auswahl aus", () => {
  // 4 Std. mit 2 Personen sind 8 Personenstunden – allein also 8 Std.
  const zweiLeute = auftrag({ auftragsart: "garten", dauer: 4, personen: 2 });
  const zeilen = G.vergleicheTeamgroessen(zweiLeute);
  assert.equal(zeilen[0].ergebnis.dauerVorOrt, 8, "allein doppelt so lang");
  assert.equal(zeilen[1].ergebnis.dauerVorOrt, 4);
});

test("die zweite Person spart Zeit und kostet nichts extra", () => {
  /*
   * Das war früher anders: Solange beide zum Wertstoffhof mitfuhren, zählte
   * die Fahrzeit doppelt und die zweite Person machte den Auftrag teurer.
   * Ohne eigenes Fahrzeug gibt es keine Fahrzeit mehr – dieselbe Arbeit,
   * auf mehr Schultern verteilt, kostet gleich viel und geht schneller.
   *
   * 32 m³ ÷ 5 m³ je Personenstunde = 6,4 Std.; dazu 0,5 Std. fürs Tragen
   * ohne Aufzug = 6,9 Personenstunden. Allein 6,9 Std. vor Ort, zu zweit
   * 3,45 Std. Preis beide Male 32 m³ × 7 € = 224 €, plus 45 % Etagen-
   * aufschlag = 324,80 €.
   */
  const zeilen = G.vergleicheTeamgroessen(auftrag({ volumen: 32, etage: "3", aufzug: false }));
  const allein = zeilen[0].ergebnis;
  const zuZweit = zeilen[1].ergebnis;

  assert.equal(allein.dauerVorOrt, 6.9);
  assert.equal(zuZweit.dauerVorOrt, 3.45, "zu zweit halb so lang");
  assert.equal(allein.kalkulationspreis, 324.8);
  assert.equal(
    zuZweit.kalkulationspreis, allein.kalkulationspreis,
    "gleiche Arbeit, gleicher Preis – die Fahrzeit fällt weg",
  );
});

test("unter der Mindestzeit hebt jede weitere Person den Preis", () => {
  /*
   * Die Ausnahme zur Regel darüber: Die Mindestzeit gilt JE PERSON.
   * 8 m³ sind 1,6 Personenstunden = 56 €. Allein greift die Mindestzeit
   * mit 2 Std. × 35 € = 70 €, zu zweit mit 2 × 2 Std. × 35 € = 140 €.
   */
  const zeilen = G.vergleicheTeamgroessen(auftrag({ volumen: 8 }));
  assert.equal(zeilen[0].ergebnis.kalkulationspreis, 70);
  assert.equal(zeilen[1].ergebnis.kalkulationspreis, 140);
});

/* =========================================================================
 * Ohne Grundlage keine Empfehlung
 * ====================================================================== */

test("ohne Menge und ohne Dauer wird nichts empfohlen", () => {
  const leer = G.empfehlePersonen(auftrag());
  assert.equal(leer.personen, 1, "Grundzustand, keine erfundene Empfehlung");
  assert.ok(leer.gruende[0].includes("Kleiner Auftrag"));
});
