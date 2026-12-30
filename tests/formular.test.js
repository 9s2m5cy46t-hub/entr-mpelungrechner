/**
 * Der Weg Mail → Formular → Ergebnis, mit dem echten index.html und app.js.
 * Gerechnet wird nur, was im Formular ankommt – genau das prüft import.test.js
 * nicht.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./laden.js");
const { ladeSeite } = require("./dom-attrappe.js");

function importiert(name) {
  const seite = ladeSeite();
  seite.importiere(fixture(name));
  return seite;
}

function ergebnis(seite) {
  seite.rechne();
  assert.equal(seite.feld("ergebnis").hidden, false, "es muss ein Ergebnis geben");
  return {
    richtwert: seite.feld("richtwert-anzeige").textContent,
    spanne: seite.feld("preis-anzeige").textContent,
    spannenZeile: seite.feld("aufschluesselung").kinder.at(-1).text,
  };
}

test("Fixture 1 im Formular: 2 Personen, Handrechnung stimmt", () => {
  const seite = importiert("1-wohnung-gross.txt");
  assert.equal(seite.feld("personen").value, "2");
  assert.equal(seite.feld("etage").value, "3");
  assert.equal(seite.feld("volumen").value, "32");
  const r = ergebnis(seite);
  // 32 m³ × 7,00 € = 224,00 €; 3. Etage ohne Aufzug +45 % = 324,80 €.
  // Keine Grundpauschale, keine Fahrten, Zone 1 kostet nichts.
  assert.equal(r.richtwert, "324,80 €");
  // Spanne aus 22–42 m³: 22 × 7 × 1,45 = 223,30 -> 220; 42 × 7 × 1,45 = 426,30 -> 430
  assert.equal(r.spanne, "ca. 220–430 € VB");
});

test("ALLEIN kommt als 1 Person im Formular an, nicht als Vorbelegung 2", () => {
  const seite = importiert("2-wohnung-mittel.txt");
  assert.equal(seite.feld("personen").value, "1");
  // 14 m³ × 7,00 € = 98,00 €; 2. Etage ohne Aufzug +30 % = 127,40 €.
  // Mindestzeit greift nicht: allein wären das 2 Std. × 35 € = 70 € < 98 €.
  assert.equal(ergebnis(seite).richtwert, "127,40 €");

  const alt = importiert("5-alte-mail-ohne-bereich.txt");
  assert.equal(alt.feld("personen").value, "1");
  // 11 m³ × 7,00 € = 77,00 €, Erdgeschoss, Zone 1 – sonst nichts.
  assert.equal(ergebnis(alt).richtwert, "77,00 €");
});

test("Fixture 3 rechnet ohne Fläche und Zimmer", () => {
  // 25,5 m³ × 7,00 € = 178,50 € + 60 € Sondermüll + 45 € Zone 3 = 283,50 €
  assert.equal(ergebnis(importiert("3-haus-ohne-zimmer.txt")).richtwert, "283,50 €");
});

test("Die Spannen-Zeile nennt die Herkunft richtig", () => {
  const seite = importiert("1-wohnung-gross.txt");
  assert.ok(ergebnis(seite).spannenZeile.includes("aus der Mengenspanne"));

  seite.feld("volumen").value = "30";
  seite.feld("volumen").ausloesen("input");
  const vonHand = ergebnis(seite);
  assert.ok(vonHand.spannenZeile.includes("±20 %"), "von Hand geändert: Spanne verworfen");
  // 30 m³ × 7,00 € × 1,45 = 304,50 €; ±20 % ergibt 243,60 und 365,40
  assert.equal(vonHand.spanne, "ca. 240–370 € VB");
});

test("Eine zweite Mail erbt nichts von der ersten", () => {
  const seite = importiert("1-wohnung-gross.txt");
  seite.importiere(
    "Bereich: Entrümpelung\nName: Beispielperson Folge\nOrt: Melverode\n" +
    "Was: Eine Wohnung\nWie voll: Normal möbliert\nEtage: Erdgeschoss",
  );
  assert.equal(seite.feld("volumen").value, "", "das Volumen der ersten Mail ist weg");
  assert.equal(seite.feld("wohnflaeche").value, "");
  seite.rechne();
  assert.equal(seite.feld("ergebnis").hidden, true, "ohne Grundlage kein Preis");
  assert.ok(seite.feld("import-bericht").text.includes("KEINE GRUNDLAGE"));
});

test("Block-Mail füllt auch die Kundendaten", () => {
  const seite = importiert("6-rechner-daten.txt");
  assert.equal(seite.feld("kundenname").value, "Beispielperson Sechs");
  assert.equal(ergebnis(seite).richtwert, "324,80 €");
});

test("Garten: das Formular nennt die fehlenden Zeitwerte auch ohne Auswahl", () => {
  const seite = ladeSeite();
  seite.feld("auftragsart").value = "garten";
  seite.feld("auftragsart").ausloesen("change");
  const kasten = seite.feld("garten-schaetzung");
  assert.equal(kasten.hidden, false);
  assert.ok(kasten.text.includes("Kein Vorschlag möglich"));
  assert.ok(kasten.text.includes("Rasen mähen oder kürzen"));

  const garten = importiert("4-garten.txt");
  assert.ok(garten.feld("garten-schaetzung").text.includes("Rasen mähen oder kürzen"));
  assert.equal(garten.feld("dauer").value, "", "keine erfundene Dauer");
});
