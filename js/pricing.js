/* =============================================================================
 * pricing.js — Kalkulationslogik Klar Schiff
 * -----------------------------------------------------------------------------
 * Deckt alle Auftragsarten im Bau- und Entrümpelungsbereich ab.
 * Hier stehen ALLE Preise und die komplette Rechenlogik.
 * Ändern sich Preise, wird NUR unten in PREISE etwas angepasst.
 * Keine Abhängigkeiten, läuft direkt im Browser (kein Build, kein npm).
 * ========================================================================== */

/* -----------------------------------------------------------------------------
 * 1) PREIS-KONSTANTEN  ← hier anpassen
 * -------------------------------------------------------------------------- */
const PREISE = {
  /* --- Gilt für jeden Auftrag --------------------------------------------- */

  // Grundpauschale (in Euro).
  //
  // Steht auf 0: Es gibt kein eigenes Fahrzeug, also auch keine Fahrzeug-
  // und Anfahrtskosten, die eine Pauschale decken müsste. Was die Fahrt zum
  // Kunden kostet, steckt in den Anfahrtszonen weiter unten.
  //
  // Dass hier 0 steht, heißt NICHT, dass kleine Aufträge nichts kosten:
  // Dafür gibt es die Mindestzeit (mindeststundenProPerson).
  grundpauschale: 0,

  /* --- Stundensätze je Person und Stunde (in Euro) ------------------------
   * Entscheidung des Inhabers vom Dezember 2026.
   *
   * Gartenarbeiten haben einen EIGENEN, niedrigeren Satz. Früher stand hier
   * der Grundsatz, es dürfe keinen eigenen Garten-Satz geben, damit dieselbe
   * Arbeit nicht je nach gewählter Auftragsart unterschiedlich kostet. Das
   * gilt nicht mehr: Gartenarbeit ist körperlich leichter und wird am Markt
   * niedriger bezahlt als eine Entrümpelung. Der Unterschied ist gewollt.
   *
   * Wer hier etwas ändert, muss nichts weiter anfassen: Die Entrümpelungs-
   * Formel (proQuadratmeter) wird weiter unten daraus ABGELEITET.
   * ---------------------------------------------------------------------- */
  stundensaetze: {
    entruempelung: 35,
    abbruch: 35,
    sonstiges: 35,
    garten: 28,

    // NICHT vom Inhaber entschieden – hier steht vorläufig derselbe Satz wie
    // bei Abbruch und Sonstiges. Genannt wurden nur Entrümpelung, Abbruch,
    // Sonstiges (35 €) und Garten (28 €); Bau/Montage fehlte in der Liste.
    // Bitte festlegen und diesen Hinweis dann löschen.
    bau: 35,
  },

  /* --- Mindestzeit ---------------------------------------------------------
   * Kleinster abgerechneter Arbeitsanteil: 2 Stunden JE EINGESETZTER PERSON.
   * Zu zweit sind das also 4 Personenstunden.
   *
   * Greift auf den Arbeitsanteil (Räum- bzw. Stundenanteil samt Kellerabteil
   * und Erschwernis), nicht auf Container, Säcke, Material oder Anfahrt:
   * Die Mindestzeit schützt EURE Zeit, nicht die Auslagen.
   * ---------------------------------------------------------------------- */
  mindeststundenProPerson: 2,

  // Aufschlag, wenn KEIN Aufzug vorhanden ist: 15 % pro Etage über dem EG.
  //
  // WICHTIG: Der Aufschlag wirkt nur auf die Arbeit VOR ORT (Räum- bzw.
  // Stundenanteil, Kellerabteil). Nicht auf Container, Grünabfallsäcke,
  // Material, Anfahrtszone oder Zusatzkosten — ein Container wird nicht
  // teurer, nur weil die Wohnung im 3. Stock liegt.
  etagenaufschlagOhneAufzug: 0.15,

  /* --- Umsatzsteuer ------------------------------------------------------- */
  umsatzsteuer: {
    // true = Kleinunternehmerregelung nach § 19 UStG: die berechneten Preise
    // sind Endpreise, im PDF steht ein entsprechender Hinweis.
    //
    // Sobald ihr über die Umsatzgrenze kommt (derzeit 25.000 € im Vorjahr),
    // hier auf false stellen: dann weist das PDF Netto, Umsatzsteuer und
    // Bruttopreis aus. Die berechneten Preise gelten dann als NETTO — ihr
    // müsst euch also entscheiden, ob ihr sie um 19 % anhebt (dann zahlt
    // der Kunde mehr) oder nicht (dann bleibt euch weniger).
    kleinunternehmer: true,
    satz: 0.19,
  },

  /* --- Anfahrt: Zonen um die Kleiststraße, Braunschweig-Stöckheim ---------
   * Braunschweig und Wolfenbüttel kosten nichts extra – das ist das eigene
   * Einzugsgebiet, und ein Zuschlag dort kostet eher Aufträge, als dass er
   * etwas deckt. Erst weiter draußen wird die Fahrt berechnet.
   * ---------------------------------------------------------------------- */
  anfahrt: {
    zonen: {
      zone1: { zuschlag: 0 },
      zone2: { zuschlag: 0 },
      zone3: { zuschlag: 45 },
      // Zone 4 rechnet zusätzlich die Kilometer über der Freigrenze,
      // Hin- und Rückfahrt gezählt.
      zone4: { zuschlag: 45, freieKilometer: 25, proKilometer: 0.6 },
    },
  },

  /* --- Entsorgung ----------------------------------------------------------
   * Es gibt weder Pkw-Anhänger noch Zugang zum Wertstoffhof – der nimmt nur
   * Privatanlieferer. Deshalb wird NICHT mehr über Fahrten gerechnet. Statt
   * dessen zwei Wege, die im Formular gewählt werden:
   *
   *   sperrmuell  Der KUNDE bestellt die Sperrmüllabholung bei ALBA.
   *               Kostet uns nichts und erscheint deshalb in keiner unserer
   *               Positionen – nur als Hinweis im PDF, damit der Kunde weiß,
   *               was er bestellen muss. Das Raustragen an die Straße steckt
   *               in der normalen Arbeitszeit.
   *   container   Wir bestellen einen Container. Der Preis wird von Hand
   *               eingetragen (er hängt an Größe, Abfallart und Standzeit)
   *               und bekommt einen Organisationsaufschlag.
   *
   * Grünabfallsäcke werden stückweise berechnet.
   * ---------------------------------------------------------------------- */
  entsorgung: {
    // Sperrmüllabholung ALBA: Preis je angefangene Mengeneinheit, den der
    // KUNDE zahlt. Steht hier nur, um ihm im PDF zu sagen, womit er rechnen
    // muss – in unsere Rechnung geht davon nichts ein.
    sperrmuellAlba: {
      euroJeEinheit: 20,
      kubikmeterJeEinheit: 5,
    },

    // Aufschlag auf den von Hand eingetragenen Containerpreis, für
    // Bestellen, Termin abstimmen und Abholung nachhalten.
    containerAufschlag: 0.1,

    // Grünabfallsack, je Stück (in Euro)
    gruenabfallsackEuro: 5,
  },

  // Zeitpuffer für den Kalender: 30 % auf die geschätzte Dauer vor Ort
  zeitpuffer: 0.3,

  // Stunden je Arbeitstag — nur für die Anzeige: längere Slots werden
  // in Tage umgerechnet, weil "21 Std." als Kalendereintrag nichts hilft
  arbeitstagStunden: 8,

  // Angezeigte Kundenspanne: ±20 % auf den internen Richtwert,
  // gerundet auf volle 10 Euro
  spanneProzent: 0.2,
  rundungSpanne: 10,

  /* --- Wer arbeitet ------------------------------------------------------
   * Zurzeit sind das drei Leute: Just, Luis und Fabio. Mehr gibt es nicht, also
   * empfiehlt das Werkzeug auch nie mehr. Kommt jemand dazu, hier erhöhen –
   * die Empfehlung rechnet dann von selbst damit.
   *
   * Die Schwellen sagen, ab wann sich eine zweite Person lohnt. Sie sind
   * Erfahrungswerte und gehören nach den ersten Aufträgen nachgezogen: Wenn
   * ihr regelmäßig zu zweit losfahrt, obwohl hier „allein" steht, sind sie
   * zu hoch angesetzt.
   * ---------------------------------------------------------------------- */
  team: {
    // Wie viele Personen überhaupt zur Verfügung stehen
    verfuegbar: 3,

    // Ab dieser Menge lohnt die zweite Person bei einer Entrümpelung (m³)
    zweitePersonAbKubikmeter: 12,

    // Ab dieser Etage ohne Aufzug trägt man besser zu zweit …
    zweitePersonAbEtageOhneAufzug: 2,
    // … aber erst ab dieser Menge; für drei Kisten lohnt es nicht (m³)
    etageErstAbKubikmeter: 6,

    // Was eine Person an einem Arbeitstag schafft (Personenstunden).
    // Geht ein Auftrag allein darüber hinaus, wird er mehrtägig – dann ist
    // die zweite Person meist die günstigere Lösung.
    stundenProTagUndPerson: 8,
  },

  /* --- Nur Entrümpelung --------------------------------------------------- */
  entruempelung: {
    // proQuadratmeter steht NICHT hier: Der Preis je m² wird aus dem
    // Stundensatz abgeleitet (siehe 1b), damit beide immer zueinander
    // passen. 35 € je Personenstunde ÷ 15 m² je Stunde = 2,33 € je m².

    // Multiplikator nach Vermüllungsgrad (wirkt auf Pauschale + Fläche)
    vermuellung: { leicht: 1.0, mittel: 1.3, stark: 1.7 },

    // Kellerabteil zusätzlich entrümpeln: Pauschale (in Euro)
    kellerabteil: 50,

    // Aufwandsschätzung: 1 Personenstunde je 15 m² bei "leicht".
    // Wird mit demselben Vermüllungs-Multiplikator hochgerechnet.
    quadratmeterProStunde: 15,

    // Müllmenge je Quadratmeter Wohnfläche bei "leicht", in m³.
    // Grundlage: eine normal möblierte 60-m²-Wohnung ergibt etwa 20 m³.
    // Skaliert mit demselben Vermüllungs-Multiplikator.
    // NACH DEN ERSTEN ZWEI ENTRÜMPELUNGEN PRÜFEN: Zahl der tatsächlichen
    // Fahrten mit der berechneten vergleichen und hier nachziehen.
    kubikmeterProQuadratmeter: 20 / 60,

    // Zuschlag auf die Personenstunden, wenn kein Aufzug vorhanden ist
    zusatzstundenOhneAufzug: 0.5,

    // Nur für den Import aus der Website-Anfrage: dort steht die Zahl der
    // Zimmer, aber keine Wohnfläche. Grobe Umrechnung, damit das Formular
    // nicht leer bleibt — die Fläche ist danach IMMER zu prüfen.
    // 2 Zimmer ergeben damit 50 m², was für eine Zweizimmerwohnung
    // eher am unteren Rand liegt.
    quadratmeterProZimmer: 25,
  },

  /* --- Nur Aufträge auf Stundenbasis (Abbruch, Bau, Sonstiges) ------------ */
  stundenAuftrag: {
    // Erschwernis-Multiplikator auf die Arbeitszeit.
    //
    // Bewusst niedriger als die Vermüllungsgrade: bei der Entrümpelung
    // schätzt die Formel die Stunden selbst und der Faktor muss das ganze
    // Mehrvolumen abbilden. Hier gibt man die Stunden schon selbst an —
    // der Faktor deckt also nur zusätzliche Erschwernis (enger Zugang,
    // Altbau, Arbeiten über Kopf, Winterbaustelle).
    erschwernis: { einfach: 1.0, mittel: 1.2, schwer: 1.5 },

    // Aufschlag auf eingekauftes Material für Beschaffung und Transport.
    // Auf 0 setzen, wenn Material zum Einkaufspreis durchgereicht wird.
    materialAufschlag: 0.1,
  },

  /* --- Nur Gartenarbeiten: Stunden schätzen ------------------------------
   * Gartenaufträge rechnen über dasselbe Stundenmodell wie Abbruch und Bau:
   * derselbe Stundensatz, dieselbe Grundpauschale, dieselbe Anfahrt. Ein
   * eigener Garten-Stundensatz stünde hier bewusst NICHT — er würde mit der
   * Zeit vom Satz oben abweichen, und dann kostet dieselbe Arbeit je nach
   * gewählter Auftragsart unterschiedlich viel.
   *
   * Die Zahlen hier dienen einem einzigen Zweck: aus den Angaben des Kunden
   * die DAUER vor Ort zu schätzen, damit man sie nicht jedes Mal im Kopf
   * überschlagen muss. Der Vorschlag landet im Feld "Dauer vor Ort" und ist
   * dort überschreibbar.
   *
   * Solange ein gebrauchter Wert auf null steht, schätzt das Werkzeug NICHT.
   * Es sagt dann, welche Zahl fehlt, und die Dauer wird wie bei Abbruch und
   * Bau selbst eingetragen. Geraten wird nichts — eine Schätzung aus
   * erfundenen Zahlen wäre schlimmer als keine.
   *
   * WOHER DIE ZAHLEN KOMMEN SOLLEN: beim nächsten Gartenauftrag mitschreiben,
   * wie lange eine Person für jede Arbeit gebraucht hat, und hier eintragen.
   * Nach zwei oder drei Aufträgen stimmen sie ungefähr; danach nur noch
   * nachziehen, wenn die geplante Zeit regelmäßig nicht reicht.
   */
  garten: {
    // Personenstunden für die Arbeit, bevor Größe und Zustand wirken —
    // also wie lange EINE Person dafür braucht. Wie viele Leute hinfahren,
    // steht weiter unten im Formular und wird davon abgezogen.
    basisstunden: {
      rasen: null,
      hecke: null,
      laub: null,
      gruenschnitt_weg: null,
      instandsetzung: null,
      aufloesung: null,
      sonstiges: null,
    },

    // Multiplikatoren auf die Summe der Basisstunden.
    //
    // Praktisch ist, eine Stufe auf 1,0 zu setzen — die Basisstunden oben
    // sind dann genau die Stunden für diese Stufe, und die anderen Stufen
    // sagen, wie viel mehr oder weniger es dort ist.
    faktorGroesse: { klein: null, mittel: null, gross: null },
    faktorZustand: { gepflegt: null, leicht: null, stark: null },
  },

  /* --- Zuschläge je Abfallart ---------------------------------------------
   * Der normale Entsorgungsaufwand steckt jetzt im Transport (Fahrten ×
   * Anlieferungspreis). Hier stehen nur noch ZUSÄTZLICHE Kosten für Arten,
   * die nicht einfach mit auf den Anhänger dürfen.
   *
   * 0 € heißt: im Anlieferungspreis enthalten, die Art wird nur im PDF
   * vermerkt. Wer für Bauschutt am Hof extra zahlt, trägt es hier ein.
   * ---------------------------------------------------------------------- */
  abfallarten: {
    sperrmuell: 0,
    elektroschrott: 0,   // am Wertstoffhof üblicherweise kostenlos
    sondermuell: 60,     // gesonderte Annahmestelle, nicht mit auf den Anhänger
    bauschutt: 0,        // prüfen: wird Bauschutt bei euch extra berechnet?
    altholz: 0,
    gruenschnitt: 0,     // prüfen: nimmt euch der Hof Grünschnitt kostenlos ab?
  },
};

/* -----------------------------------------------------------------------------
 * 1b) ABGELEITETE KONSTANTEN
 * -----------------------------------------------------------------------------
 * Diese Werte werden NICHT frei gesetzt, sondern aus den Zahlen oben
 * errechnet. Damit kostet dieselbe Arbeit gleich viel, egal ob sie über die
 * Wohnfläche, über ein angegebenes Volumen oder über Stunden gerechnet wird –
 * sonst würde eine importierte Anfrage anders bepreist als dieselbe Wohnung
 * von Hand.
 *
 * Wer oben am Stundensatz, an quadratmeterProStunde oder an
 * kubikmeterProQuadratmeter dreht, muss hier nichts anfassen.
 * -------------------------------------------------------------------------- */

// Preis je Quadratmeter Wohnfläche: 35 € je Personenstunde geteilt durch
// 15 m², die eine Person in der Stunde schafft, ergibt 2,33 € je m².
PREISE.entruempelung.proQuadratmeter =
  PREISE.stundensaetze.entruempelung / PREISE.entruempelung.quadratmeterProStunde;

// Wie viele Kubikmeter eine Person in einer Stunde schafft: 15 m² je Stunde
// mal 0,333 m³ je m² ergibt 5 m³ je Personenstunde.
PREISE.entruempelung.kubikmeterProPersonenstunde =
  PREISE.entruempelung.quadratmeterProStunde * PREISE.entruempelung.kubikmeterProQuadratmeter;

// Preis je Kubikmeter Räumgut: 35 € je Personenstunde geteilt durch 5 m³,
// die eine Person in der Stunde schafft, ergibt 7,00 € je m³.
//
// Bewusst aus dem Stundensatz abgeleitet und NICHT aus proQuadratmeter:
// 35/15 lässt sich nicht glatt schreiben, und der Rundungsrest würde sich
// über den Umweg fortpflanzen. So bleiben beide Wege exakt bei 35 € je
// Personenstunde.
PREISE.entruempelung.preisProKubikmeter =
  PREISE.stundensaetze.entruempelung / PREISE.entruempelung.kubikmeterProPersonenstunde;

/**
 * Der Stundensatz für eine Auftragsart, in Euro je Person und Stunde.
 * Unbekannte Arten bekommen den Entrümpelungs-Satz – das ist der Satz für
 * die Hauptleistung und damit die sicherste Annahme.
 */
function stundensatzFuer(auftragsart) {
  const satz = PREISE.stundensaetze[auftragsart];
  return typeof satz === 'number' ? satz : PREISE.stundensaetze.entruempelung;
}

/* -----------------------------------------------------------------------------
 * 2) AUFTRAGSARTEN
 * -----------------------------------------------------------------------------
 * "modell" bestimmt, wie gerechnet wird:
 *   "flaeche" → Preis aus Wohnfläche und Vermüllungsgrad (Entrümpelung)
 *   "stunden" → Preis aus geschätzter Arbeitszeit, Material und Entsorgung
 *
 * Neue Auftragsart hinzufügen: hier einen Eintrag ergänzen. Nutzt sie das
 * Modell "stunden", funktioniert sie ohne weitere Änderungen an der Logik —
 * nur im Dropdown in index.html muss sie noch auftauchen.
 * -------------------------------------------------------------------------- */
const AUFTRAGSARTEN = {
  entruempelung: { label: 'Entrümpelung', modell: 'flaeche' },
  garten: { label: 'Gartenarbeiten', modell: 'stunden' },
  abbruch: { label: 'Abbruch / Rückbau', modell: 'stunden' },
  bau: { label: 'Bau / Montage', modell: 'stunden' },
  sonstiges: { label: 'Sonstiges', modell: 'stunden' },
};

/* -----------------------------------------------------------------------------
 * 3) TEXTE zu den Auswahlmöglichkeiten
 *    Werden im Formular UND im PDF genutzt, damit beides dieselbe
 *    Bezeichnung verwendet.
 * -------------------------------------------------------------------------- */
const LABELS = {
  vermuellung: { leicht: 'Leicht', mittel: 'Mittel', stark: 'Stark' },
  erschwernis: { einfach: 'Einfach', mittel: 'Mittel', schwer: 'Schwer' },
  zonen: {
    zone1: 'Stöckheim, Melverode, Leiferde, Rüningen',
    zone2: 'Braunschweig, übriges Stadtgebiet',
    zone3: 'Umland bis ca. 25 km (Wolfenbüttel, Vechelde, Cremlingen, Salzgitter-Lebenstedt)',
    zone4: 'Weiter als 25 km',
  },
  zonenKurz: {
    zone1: 'Stöckheim und direkte Nachbarschaft',
    zone2: 'Braunschweig Stadtgebiet',
    zone3: 'Umland bis ca. 25 km',
    zone4: 'über 25 km',
  },
  abfallarten: {
    sperrmuell: 'Sperrmüll (Möbel, Matratzen)',
    elektroschrott: 'Elektroschrott (Geräte, Fernseher)',
    sondermuell: 'Sondermüll (Farben, Chemikalien)',
    bauschutt: 'Bauschutt-Container',
    altholz: 'Altholz / Bauholz',
    gruenschnitt: 'Grünschnitt',
  },
  /*
   * Garten: WORTGLEICH mit den Antwortmöglichkeiten im Chat der Website
   * (src/lib/auftrag.ts, schritteGarten). Das ist Absicht — so muss beim
   * Übertragen einer Anfrage nichts gedeutet werden, und im PDF steht
   * dasselbe, was der Kunde angeklickt hat.
   */
  gartenArbeiten: {
    rasen: 'Rasen mähen oder kürzen',
    hecke: 'Hecke oder Sträucher schneiden',
    laub: 'Laub, Unkraut, Beete',
    gruenschnitt_weg: 'Grünschnitt wegfahren',
    instandsetzung: 'Garten wieder in Ordnung bringen',
    aufloesung: 'Gartenauflösung (Schuppen, Möbel, Geräte)',
    sonstiges: 'Etwas anderes / eigene Idee',
  },
  gartenGroesse: {
    klein: 'Klein (bis etwa 100 m\u00b2)',
    mittel: 'Mittel (etwa 100\u2013300 m\u00b2)',
    gross: 'Groß (über 300 m\u00b2)',
  },
  gartenZustand: {
    gepflegt: 'Gepflegt',
    leicht: 'Etwas verwildert',
    stark: 'Stark verwildert',
  },
  etage: {
    eg: 'Erdgeschoss',
    1: '1. Etage', 2: '2. Etage', 3: '3. Etage',
    4: '4. Etage', 5: '5. Etage',
    hoeher: '6. Etage oder höher',
  },
};

/* -----------------------------------------------------------------------------
 * 4) HILFSFUNKTIONEN
 * -------------------------------------------------------------------------- */

/** Etagen über dem Erdgeschoss als Zahl. "hoeher" wird als 6 gerechnet. */
function etagenAlsZahl(etage) {
  if (etage === 'eg') return 0;
  if (etage === 'hoeher') return 6;
  const n = parseInt(etage, 10);
  return Number.isFinite(n) ? n : 0;
}

/** Rundet auf das nächste Vielfache von `schritt`. */
function rundeAuf(betrag, schritt) {
  return Math.round(betrag / schritt) * schritt;
}

/** Rundet auf die nächste halbe Stunde AUF. */
function aufHalbeStundenAufrunden(stunden) {
  return Math.ceil(stunden * 2) / 2;
}

/** Deutsche Zahl ohne Nachkommastellen, z. B. "1.240". */
function formatZahl(betrag) {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(betrag);
}

/** Euro-Betrag ohne Cent, z. B. "1.240 €". */
function formatEuro(betrag) {
  return formatZahl(betrag) + ' €';
}

/** Euro-Betrag mit Cent, z. B. "1.240,65 €" (interne Kalkulation). */
function formatEuroCent(betrag) {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(betrag) + ' €';
}

/** Rechnet eine Slot-Länge in einen brauchbaren Kalendertext um. */
function formatZeitslot(stunden) {
  if (stunden <= PREISE.arbeitstagStunden) return formatStunden(stunden);
  const tage = stunden / PREISE.arbeitstagStunden;
  const gerundet = Math.ceil(tage * 2) / 2; // auf halbe Tage aufrunden
  return formatZahl(stunden) + ' Std. \u2248 ' +
    String(gerundet).replace('.', ',') + ' Tage (' +
    PREISE.arbeitstagStunden + ' Std./Tag)';
}

/** Volumenangabe, z. B. "26 m³". */
function formatVolumen(kubikmeter) {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 0, maximumFractionDigits: 1,
  }).format(kubikmeter) + ' m\u00b3';
}

/**
 * Kurzform der Slot-Länge für enge Stellen wie die Vergleichstabelle:
 * nur Stunden oder nur Tage, ohne die Erklärung dahinter. Die ausführliche
 * Fassung steht weiter oben in der Zeitplanung.
 */
function formatZeitslotKurz(stunden) {
  if (stunden <= PREISE.arbeitstagStunden) return formatStunden(stunden);
  const tage = Math.ceil((stunden / PREISE.arbeitstagStunden) * 2) / 2;
  return String(tage).replace('.', ',') + ' Tage';
}

/** Stundenangabe, z. B. "4,5 Std." */
function formatStunden(stunden) {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(stunden) + ' Std.';
}

/* -----------------------------------------------------------------------------
 * 4b) STUNDEN SCHÄTZEN FÜR GARTENAUFTRÄGE
 * -----------------------------------------------------------------------------
 * Setzt VOR der Preisrechnung an und beantwortet nur eine Frage: Wie lange
 * sind wir dort? Das Ergebnis füllt das Feld "Dauer vor Ort". Danach rechnet
 * berechnePreis() ganz normal weiter — an der Preisrechnung ändert sich
 * nichts, weder für Garten noch für die anderen Auftragsarten.
 *
 *   Summe der Basisstunden der angekreuzten Arbeiten   (Personenstunden)
 *     × Faktor Gartengröße
 *     × Faktor Zustand
 *     ÷ Anzahl Personen
 *     = Dauer vor Ort, auf die nächste halbe Stunde aufgerundet
 *
 * Das Teilen durch die Personen ist wichtig: Die Basisstunden sind die
 * Arbeit, die anfällt — "Dauer vor Ort" ist dagegen die Zeit, die man dort
 * steht. Zwei Leute sind halb so lange da. Ohne das Teilen würde
 * berechnePreis() die Arbeit anschließend noch einmal mit den Personen
 * multiplizieren und damit doppelt zählen.
 *
 * Dass zwei Leute genau doppelt so schnell sind, ist eine Vereinfachung —
 * aber dieselbe, mit der das Werkzeug auch bei Abbruch und Bau rechnet.
 *
 * Rückgabe:
 *   stunden   Zahl, oder null wenn nicht geschätzt werden kann
 *   fehlt     welche Zahlen in PREISE.garten dafür fehlen
 *   teile     Klartext, woraus sich die Schätzung zusammensetzt
 *
 * stunden === null ist kein Fehler: dann wird die Dauer selbst eingetragen.
 *
 * fehlendeGartenwerte() listet unabhängig von der Auswahl alle Zahlen auf, die
 * in PREISE.garten noch auf null stehen – je Gruppe eine Zeile fürs Formular.
 * -------------------------------------------------------------------------- */
function fehlendeGartenwerte() {
  const g = PREISE.garten;
  function offen(zahlen, texte) {
    return Object.keys(zahlen).filter(function (k) {
      return typeof zahlen[k] !== 'number';
    }).map(function (k) { return texte[k]; });
  }
  const gruppen = [
    ['Basisstunden fehlen für: ', offen(g.basisstunden, LABELS.gartenArbeiten)],
    ['Faktor Gartengröße fehlt für: ', offen(g.faktorGroesse, LABELS.gartenGroesse)],
    ['Faktor Zustand fehlt für: ', offen(g.faktorZustand, LABELS.gartenZustand)],
  ];
  return gruppen.filter(function (gruppe) { return gruppe[1].length; })
    .map(function (gruppe) { return gruppe[0] + gruppe[1].join(', '); });
}

function schaetzeGartenstunden(eingaben) {
  const g = PREISE.garten;
  const arbeiten = Array.isArray(eingaben.gartenArbeiten) ? eingaben.gartenArbeiten : [];
  const fehlt = [];
  const teile = [];

  if (!arbeiten.length) {
    return { stunden: null, fehlt: [], teile: [], ohneArbeiten: true };
  }

  let summe = 0;
  arbeiten.forEach(function (schluessel) {
    const wert = g.basisstunden[schluessel];
    if (typeof wert !== 'number') {
      fehlt.push('Basisstunden für \u201e' +
        (LABELS.gartenArbeiten[schluessel] || schluessel) + '\u201c');
      return;
    }
    summe += wert;
  });

  const groesseKey = g.faktorGroesse.hasOwnProperty(eingaben.gartenGroesse)
    ? eingaben.gartenGroesse : null;
  const zustandKey = g.faktorZustand.hasOwnProperty(eingaben.gartenZustand)
    ? eingaben.gartenZustand : null;

  if (!groesseKey) {
    fehlt.push('Gartengröße ist nicht ausgewählt');
  } else if (typeof g.faktorGroesse[groesseKey] !== 'number') {
    fehlt.push('Faktor für Gartengröße \u201e' + LABELS.gartenGroesse[groesseKey] + '\u201c');
  }

  if (!zustandKey) {
    fehlt.push('Zustand ist nicht ausgewählt');
  } else if (typeof g.faktorZustand[zustandKey] !== 'number') {
    fehlt.push('Faktor für Zustand \u201e' + LABELS.gartenZustand[zustandKey] + '\u201c');
  }

  // Eine einzige fehlende Zahl genügt, um nicht zu schätzen.
  if (fehlt.length) return { stunden: null, fehlt: fehlt, teile: [] };

  const faktorGroesse = g.faktorGroesse[groesseKey];
  const faktorZustand = g.faktorZustand[zustandKey];
  const personen = Math.max(1, Number(eingaben.personen) || 1);
  const personenstunden = summe * faktorGroesse * faktorZustand;

  teile.push(arbeiten.length + (arbeiten.length === 1 ? ' Arbeit' : ' Arbeiten') +
    ' \u2192 ' + formatStunden(summe) + ' Arbeit');
  if (faktorGroesse !== 1) {
    teile.push(LABELS.gartenGroesse[groesseKey] + ' (\u00d7' +
      String(faktorGroesse).replace('.', ',') + ')');
  }
  if (faktorZustand !== 1) {
    teile.push(LABELS.gartenZustand[zustandKey] + ' (\u00d7' +
      String(faktorZustand).replace('.', ',') + ')');
  }

  if (personenstunden !== summe) {
    teile.push('zusammen ' + formatStunden(personenstunden) + ' Arbeit');
  }
  if (personen > 1) {
    teile.push('verteilt auf ' + personen + ' Personen');
  }

  return {
    stunden: aufHalbeStundenAufrunden(personenstunden / personen),
    personenstunden: personenstunden,
    fehlt: [],
    teile: teile,
  };
}

/* =============================================================================
 * Arbeitskraft-Empfehlung
 * -----------------------------------------------------------------------------
 * Beantwortet eine Frage, die sonst jedes Mal im Kopf beantwortet wird:
 * Fahren wir zu zweit hin oder reicht einer?
 *
 * Die Empfehlung geht nie über PREISE.team.verfuegbar hinaus – es nützt
 * nichts, drei Leute zu empfehlen, wenn es nur zwei gibt. Reicht auch die
 * zweite Person nicht, steht das als Warnung da, statt eine dritte zu
 * erfinden.
 * ========================================================================== */

/**
 * Welche Teamgröße passt zu diesem Auftrag?
 *
 * @returns {{personen:number, gruende:string[], warnungen:string[]}}
 */
function empfehlePersonen(eingaben) {
  const t = PREISE.team;
  const gruende = [];
  const warnungen = [];
  let personen = 1;

  function brauchtZwei(grund) {
    personen = Math.max(personen, 2);
    gruende.push(grund);
  }

  const art = AUFTRAGSARTEN[eingaben.auftragsart] ? eingaben.auftragsart : 'entruempelung';
  const modell = AUFTRAGSARTEN[art].modell;

  /* --- Schweres Einzelstück: nicht verhandelbar ------------------------- */
  // Ein Klavier oder ein Tresor ist keine Frage der Zeit, sondern des
  // Rückens. Das gilt unabhängig von Menge und Etage.
  if (eingaben.schwerlast) {
    brauchtZwei('Schweres Einzelstück dabei – zu zweit tragen, nicht allein');
  }

  /* --- Menge -------------------------------------------------------------- */
  // Für die Schätzung wird dasselbe Volumen benutzt, mit dem auch gerechnet
  // wird: angegeben, sonst aus der Wohnfläche.
  const e = PREISE.entruempelung;
  const faktor = e.vermuellung[eingaben.vermuellungsgrad] || 1;
  const volumen = Number(eingaben.volumen) > 0
    ? Number(eingaben.volumen)
    : (Number(eingaben.wohnflaeche) || 0) * e.kubikmeterProQuadratmeter * faktor;

  if (modell === 'flaeche' && volumen >= t.zweitePersonAbKubikmeter) {
    brauchtZwei('Ab ' + formatVolumen(t.zweitePersonAbKubikmeter) +
      ' lohnt die zweite Person – hier sind es ' + formatVolumen(volumen));
  }

  /* --- Tragen ohne Aufzug ------------------------------------------------- */
  const etagen = etagenAlsZahl(eingaben.etage);
  if (!eingaben.aufzug &&
      etagen >= t.zweitePersonAbEtageOhneAufzug &&
      volumen >= t.etageErstAbKubikmeter) {
    brauchtZwei(etagen + '. Etage ohne Aufzug bei ' + formatVolumen(volumen) +
      ' – allein wird das ein langer Tag');
  }

  /* --- Länger als ein Arbeitstag ------------------------------------------
   * Entscheidend ist die DAUER VOR ORT, nicht die Summe der Personenstunden:
   * Ein Arbeitstag ist ein Tag am Stück, und die Fahrten zum Wertstoffhof
   * zählen voll dazu. Sie sind der Grund, warum sich die Zeit mit einer
   * zweiten Person nicht halbiert – gefahren wird gemeinsam, nur das Räumen
   * teilt sich.
   *
   * Die Dauer kommt aus der Hauptrechnung selbst, damit hier keine zweite,
   * stillschweigend abweichende Formel entsteht.
   * -------------------------------------------------------------------- */
  const vergleich = vergleicheTeamgroessen(eingaben);
  const dauerAllein = vergleich[0] ? vergleich[0].ergebnis.dauerVorOrt : 0;

  if (dauerAllein > t.stundenProTagUndPerson) {
    brauchtZwei('Allein wären das ' + formatStunden(dauerAllein) +
      ' vor Ort – mehr als ein Arbeitstag');
  }

  /* --- Reicht die empfohlene Mannschaft für einen Tag? --------------------
   * Wenn nicht, kommt die nächste Person dazu – solange es eine gibt. Ohne
   * diesen Schritt wäre die dritte Person nie erreichbar: Die Regeln oben
   * kennen nur „zu zweit", weil es lange nur zwei gab.
   *
   * Dass mehr Leute hier nicht einfach immer besser sind, dafür sorgt die
   * Mindestzeit: Sie gilt je Person und macht einen kleinen Auftrag mit zu
   * großer Mannschaft teurer.
   * -------------------------------------------------------------------- */
  personen = Math.min(personen, t.verfuegbar);
  const dauerBei = function (n) {
    const zeile = vergleich.find(function (z) { return z.personen === n; });
    return zeile ? zeile.ergebnis.dauerVorOrt : dauerAllein;
  };

  while (personen < t.verfuegbar && dauerBei(personen) > t.stundenProTagUndPerson) {
    personen += 1;
    gruende.push('Zu ' + (personen - 1) + ' wäre das mehr als ein Arbeitstag – ' +
      'mit ' + personen + ' passt es an einen Tag');
  }

  const dauerEmpfohlen = dauerBei(personen);
  if (dauerEmpfohlen > t.stundenProTagUndPerson) {
    const tage = Math.ceil((dauerEmpfohlen / t.stundenProTagUndPerson) * 2) / 2;
    warnungen.push('Auch zu ' + personen + ' sind das ' +
      formatStunden(dauerEmpfohlen) + ' vor Ort, also etwa ' +
      String(tage).replace('.', ',') + ' Arbeitstage. Mehr Leute gibt es ' +
      'nicht – entweder auf mehrere Tage legen oder jemanden dazuholen.');
  }

  if (!gruende.length) {
    gruende.push('Kleiner Auftrag – allein zu schaffen');
  }

  return { personen: personen, gruende: gruende, warnungen: warnungen };
}

/**
 * Was kostet welche Teamgröße, und wie lange dauert sie?
 *
 * Verglichen wird bei GLEICHER ARBEIT, nicht bei gleicher Eingabe. Das ist
 * der Knackpunkt beim Stundenauftrag: Dort gibt man die Dauer vor Ort ein,
 * und mit zwei Leuten ist dieselbe Arbeit in der halben Zeit erledigt. Würde
 * man einfach die Personenzahl hochsetzen und die Dauer stehen lassen,
 * verdoppelte sich der Preis – das wäre keine Entscheidungshilfe, sondern
 * eine Falle.
 *
 * Bei der Entrümpelung kommt die Arbeitszeit ohnehin aus der Menge und ist
 * von der Teamgröße unabhängig; dort ist nichts umzurechnen.
 *
 * @returns {{personen:number, ergebnis:object}[]} eine Zeile je Teamgröße
 */
function vergleicheTeamgroessen(eingaben) {
  const modell = AUFTRAGSARTEN[eingaben.auftragsart]
    ? AUFTRAGSARTEN[eingaben.auftragsart].modell
    : 'flaeche';
  const gewaehlt = Math.max(1, Number(eingaben.personen) || 1);
  const personenstunden = (Number(eingaben.dauer) || 0) * gewaehlt;

  const zeilen = [];
  for (let n = 1; n <= PREISE.team.verfuegbar; n++) {
    const angepasst = Object.assign({}, eingaben, { personen: n });
    if (modell === 'stunden') {
      // Gleiche Arbeit, auf n Leute verteilt
      angepasst.dauer = personenstunden / n;
    }
    zeilen.push({ personen: n, ergebnis: berechnePreis(angepasst) });
  }
  return zeilen;
}

/* -----------------------------------------------------------------------------
 * 5) HAUPTBERECHNUNG
 * -----------------------------------------------------------------------------
 * Aufbau, für beide Auftragsarten gleich:
 *
 *   ARBEIT VOR ORT  (bekommt den Etagenaufschlag, falls kein Aufzug)
 *     Grundpauschale
 *     + Entrümpelung: Volumen × Preis pro m³, ohne Volumen stattdessen
 *       Wohnfläche × Preis pro m², mal Vermüllungsgrad
 *       Stundenauftrag: Dauer × Personen × Stundensatz, mal Erschwernis
 *     + Kellerabteil (nur Entrümpelung)
 *
 *   NEBENKOSTEN  (ohne Etagenaufschlag — eine Deponiefahrt wird nicht
 *                 teurer, weil die Wohnung im 3. Stock liegt)
 *     + Fahrzeit zur Entsorgung (Fahrten × Dauer × Personen × Stundensatz)
 *     + Anlieferungsgebühren (Fahrten × Preis pro Anlieferung)
 *     + Zuschläge für Abfallarten, die extra kosten (z. B. Sondermüll)
 *     + Material samt Beschaffungsaufschlag (nur Stundenauftrag)
 *     + Anfahrtszone
 *     + Zusatzkosten (Anhängermiete, Werkzeug, Halteverbotszone)
 *
 *   Richtwert = Arbeit × (1 + Etagen über EG × 15 %) + Nebenkosten
 *   Kundenspanne = Preis bei Volumen min bis max, ohne Spanne Richtwert ±20 %,
 *                  auf 10 € gerundet
 *
 * Anzahl Fahrten: Volumen ÷ Kapazität pro Fahrt, aufgerundet. Das Volumen
 * ist angegeben; nur bei der Entrümpelung ohne Angabe kommt es aus der
 * Wohnfläche.
 *
 * Rückgabe: Richtwert, Kundenspanne, Personenstunden, Dauer vor Ort,
 * Kalender-Zeitslot, Volumen, Fahrten und die Aufschlüsselung als Liste.
 * -------------------------------------------------------------------------- */
function berechnePreis(eingaben) {
  const art = AUFTRAGSARTEN[eingaben.auftragsart] ? eingaben.auftragsart : 'entruempelung';
  const modell = AUFTRAGSARTEN[art].modell;
  const personen = Math.max(1, Number(eingaben.personen) || 1);

  // Zwei Töpfe: "arbeit" bekommt den Etagenaufschlag, "neben" nicht.
  const positionen = [];
  let arbeit = 0;
  let neben = 0;

  /*
   * Jede Position wird auf Cent gerundet, bevor sie in die Summe geht.
   * Ohne das schleppt eine Zwischenrechnung wie 35/15 ihren Rundungsrest
   * durch den ganzen Preis (224,00000000000003 statt 224,00) – was in
   * keiner Anzeige auffällt, aber jeden exakten Vergleich kaputt macht.
   */
  function aufCent(betrag) {
    return Math.round(betrag * 100) / 100;
  }
  function zurArbeit(label, betrag) {
    const wert = aufCent(betrag);
    positionen.push({ label: label, betrag: wert });
    arbeit += wert;
  }
  function zuNeben(label, betrag) {
    const wert = aufCent(betrag);
    positionen.push({ label: label, betrag: wert });
    neben += wert;
  }

  // Steht die Grundpauschale auf 0, erscheint sie auch nicht als Position:
  // eine Zeile mit 0,00 € ist nur Rauschen.
  if (PREISE.grundpauschale > 0) {
    zurArbeit('Grundpauschale', PREISE.grundpauschale);
  }

  let arbeitsstunden = 0;   // Personenstunden vor Ort
  let volumen = 0;          // zu entsorgendes Volumen in m³
  let volumenHerkunft = 'angegeben';   // "angegeben" oder "geschätzt"

  // Interne Hinweise (für den Bericht) und Hinweise AN DEN KUNDEN (fürs PDF)
  const hinweise = [];
  const kundenhinweise = [];
  let mindestzeitGegriffen = false;

  if (modell === 'flaeche') {
    /* ---------- Entrümpelung ---------------------------------------------
     * Zwei Wege, die bei gleicher Menge dasselbe ergeben:
     *
     *   Volumen angegeben → Arbeit und Stunden kommen aus dem Volumen.
     *                       Der Vermüllungsgrad wird dann NICHT noch einmal
     *                       aufgeschlagen: Wer 30 m³ nennt, hat den vollen
     *                       Schrank schon mitgezählt. Sonst zählte die
     *                       Vermüllung doppelt.
     *   kein Volumen      → wie bisher aus der Wohnfläche, mit Vermüllungsgrad.
     *
     * Probe: 60 m², leicht, 20 m³ ergibt in beiden Wegen 290 € Arbeit und
     * 4 Personenstunden (siehe tests/import.test.js).
     * ------------------------------------------------------------------- */
    const e = PREISE.entruempelung;
    const wohnflaeche = Math.max(0, Number(eingaben.wohnflaeche) || 0);
    const grad = e.vermuellung[eingaben.vermuellungsgrad] ? eingaben.vermuellungsgrad : 'leicht';
    const faktor = e.vermuellung[grad];
    const angegeben = Math.max(0, Number(eingaben.volumen) || 0);

    if (angegeben > 0) {
      /* --- Weg über das Volumen --- */
      volumen = angegeben;
      volumenHerkunft = 'angegeben';

      zurArbeit(
        'Räumvolumen (' + formatVolumen(volumen) + ' \u00d7 ' + formatEuroCent(e.preisProKubikmeter) + ')',
        volumen * e.preisProKubikmeter
      );

      if (eingaben.kellerabteil) zurArbeit('Kellerabteil', e.kellerabteil);

      arbeitsstunden = volumen / e.kubikmeterProPersonenstunde;
      if (!eingaben.aufzug) arbeitsstunden += e.zusatzstundenOhneAufzug;

    } else {
      /* --- Weg über die Wohnfläche (unverändert) --- */
      const flaechenpreis = wohnflaeche * e.proQuadratmeter;
      zurArbeit(
        'Wohnfläche (' + formatZahl(wohnflaeche) + ' m\u00b2 \u00d7 ' + formatEuroCent(e.proQuadratmeter) + ')',
        flaechenpreis
      );

      if (faktor !== 1) {
        // Der Vermüllungsgrad wirkt auf Grundpauschale und Flächenanteil,
        // nicht auf Gebühren und Nebenkosten.
        const zuschlag = (PREISE.grundpauschale + flaechenpreis) * (faktor - 1);
        zurArbeit(
          'Vermüllungsgrad ' + LABELS.vermuellung[grad] + ' (\u00d7' + String(faktor).replace('.', ',') + ')',
          zuschlag
        );
      }

      if (eingaben.kellerabteil) zurArbeit('Kellerabteil', e.kellerabteil);

      arbeitsstunden = (wohnflaeche / e.quadratmeterProStunde) * faktor;
      if (!eingaben.aufzug) arbeitsstunden += e.zusatzstundenOhneAufzug;

      volumen = wohnflaeche * e.kubikmeterProQuadratmeter * faktor;
      volumenHerkunft = 'geschätzt';
    }

  } else {
    /* ---------- Stundenauftrag (Abbruch, Bau, Sonstiges) ----------------- */
    const st = PREISE.stundenAuftrag;
    const dauer = Math.max(0, Number(eingaben.dauer) || 0);
    const grad = st.erschwernis[eingaben.erschwernis] ? eingaben.erschwernis : 'einfach';
    const faktor = st.erschwernis[grad];

    arbeitsstunden = dauer * personen;
    const satz = stundensatzFuer(art);
    const arbeitskosten = arbeitsstunden * satz;
    zurArbeit(
      'Arbeitszeit (' + formatStunden(arbeitsstunden) + ' \u00d7 ' + formatEuroCent(satz) + ')',
      arbeitskosten
    );

    if (faktor !== 1) {
      zurArbeit(
        'Erschwernis ' + LABELS.erschwernis[grad] + ' (\u00d7' + String(faktor).replace('.', ',') + ')',
        arbeitskosten * (faktor - 1)
      );
    }

    const material = Math.max(0, Number(eingaben.material) || 0);
    if (material > 0) {
      zuNeben('Material', material);
      if (st.materialAufschlag > 0) {
        zuNeben(
          'Materialbeschaffung (' + Math.round(st.materialAufschlag * 100) + ' %)',
          material * st.materialAufschlag
        );
      }
    }

    volumen = Math.max(0, Number(eingaben.volumen) || 0);
    volumenHerkunft = 'angegeben';
  }

  /* ---------- Mindestzeit --------------------------------------------------
   * Kleinster abgerechneter Arbeitsanteil: mindeststundenProPerson je Person.
   * Gerechnet wird gegen den Arbeitsanteil, nicht gegen den Gesamtpreis –
   * Container und Säcke sind Auslagen und sollen die Mindestzeit nicht
   * auffüllen.
   * ---------------------------------------------------------------------- */
  const mindestbetrag = PREISE.mindeststundenProPerson * personen * stundensatzFuer(art);
  if (arbeit < mindestbetrag) {
    zurArbeit(
      'Mindestzeit (' + formatStunden(PREISE.mindeststundenProPerson) + ' \u00d7 ' +
        personen + ' Pers. \u00d7 ' + formatEuroCent(stundensatzFuer(art)) + ')',
      mindestbetrag - arbeit
    );
    mindestzeitGegriffen = true;
  }

  /* ---------- Entsorgung ---------------------------------------------------
   * Kein eigenes Fahrzeug, kein Wertstoffhof: Entweder der Kunde bestellt
   * die Sperrmüllabholung bei ALBA (kostet uns nichts), oder wir bestellen
   * einen Container (Preis von Hand, plus Organisationsaufschlag).
   * ---------------------------------------------------------------------- */
  const ent = PREISE.entsorgung;
  const weg = eingaben.entsorgungsweg === 'container' ||
              eingaben.entsorgungsweg === 'sperrmuell'
    ? eingaben.entsorgungsweg : 'keine';

  if (weg === 'container') {
    const containerpreis = Math.max(0, Number(eingaben.containerpreis) || 0);
    if (containerpreis > 0) {
      zuNeben('Container', containerpreis);
      if (ent.containerAufschlag > 0) {
        zuNeben(
          'Container organisieren (' + Math.round(ent.containerAufschlag * 100) + ' %)',
          containerpreis * ent.containerAufschlag
        );
      }
    } else {
      hinweise.push('Container gewählt, aber kein Preis eingetragen – ' +
        'beim Entsorger erfragen und oben eintragen.');
    }
  } else if (weg === 'sperrmuell') {
    /*
     * Die Abholung bestellt und bezahlt der KUNDE. Deshalb KEINE Position:
     * Was wir nicht auslegen, dürfen wir nicht berechnen. Er soll aber
     * wissen, womit er rechnen muss – das steht als Hinweis im PDF.
     */
    const einheiten = volumen > 0
      ? Math.ceil(volumen / ent.sperrmuellAlba.kubikmeterJeEinheit)
      : 0;
    if (einheiten > 0) {
      kundenhinweise.push(
        'Sperrmüllabholung bitte selbst bei ALBA bestellen: bei etwa ' +
        formatVolumen(volumen) + ' sind das ' + einheiten + ' \u00d7 ' +
        formatEuroCent(ent.sperrmuellAlba.euroJeEinheit) + ' = ' +
        formatEuroCent(einheiten * ent.sperrmuellAlba.euroJeEinheit) +
        ', direkt an ALBA. Das Heraustragen an die Straße übernehmen wir.'
      );
    } else {
      kundenhinweise.push(
        'Sperrmüllabholung bitte selbst bei ALBA bestellen (' +
        formatEuroCent(ent.sperrmuellAlba.euroJeEinheit) + ' je angefangene ' +
        ent.sperrmuellAlba.kubikmeterJeEinheit + ' m\u00b3). Das Heraustragen ' +
        'an die Straße übernehmen wir.'
      );
    }
  }

  /* ---------- Grünabfallsäcke --------------------------------------------- */
  const saecke = Math.max(0, Math.round(Number(eingaben.gruenabfallsaecke) || 0));
  if (saecke > 0) {
    zuNeben(
      'Grünabfallsäcke (' + saecke + ' \u00d7 ' + formatEuroCent(ent.gruenabfallsackEuro) + ')',
      saecke * ent.gruenabfallsackEuro
    );
  }

  /* ---------- Zuschläge für besondere Abfallarten ------------------------- */
  const arten = Array.isArray(eingaben.abfallarten) ? eingaben.abfallarten : [];
  arten.forEach(function (key) {
    const betrag = PREISE.abfallarten[key];
    if (betrag > 0) zuNeben(LABELS.abfallarten[key], betrag);
  });

  /* ---------- Anfahrtszone ------------------------------------------------ */
  const zoneKey = PREISE.anfahrt.zonen[eingaben.zone] ? eingaben.zone : 'zone1';
  const zone = PREISE.anfahrt.zonen[zoneKey];
  let zonenzuschlag = zone.zuschlag;
  if (zone.proKilometer) {
    // Kilometer über der Freigrenze, Hin- und Rückfahrt gezählt
    const km = Math.max(0, Number(eingaben.kilometer) || 0);
    const extraKm = Math.max(0, km - zone.freieKilometer) * 2;
    zonenzuschlag += extraKm * zone.proKilometer;
  }
  if (zonenzuschlag > 0) zuNeben('Anfahrt: ' + LABELS.zonenKurz[zoneKey], zonenzuschlag);

  /* ---------- Zusatzkosten ----------------------------------------------- */
  const zusatz = Math.max(0, Number(eingaben.zusatzkosten) || 0);
  if (zusatz > 0) zuNeben('Zusatzkosten (Miete, Werkzeug)', zusatz);

  /* ---------- Etagenaufschlag auf die Arbeit vor Ort --------------------- */
  const etagen = etagenAlsZahl(eingaben.etage);
  const aufschlagFaktor = eingaben.aufzug ? 0 : etagen * PREISE.etagenaufschlagOhneAufzug;
  let etagenZuschlag = 0;
  if (aufschlagFaktor > 0) {
    etagenZuschlag = arbeit * aufschlagFaktor;
    positionen.push({
      label: 'Kein Aufzug, ' + etagen + '. Etage (+' + Math.round(aufschlagFaktor * 100) + ' % auf die Arbeit)',
      betrag: etagenZuschlag,
    });
  }

  const kalkulationspreis = Math.round((arbeit + etagenZuschlag + neben) * 100) / 100;

  /* ---------- Kundenspanne -----------------------------------------------
   * Nennt die Anfrage eine Volumen-SPANNE (z. B. „etwa 22–42 m³"), dann
   * entsteht die Preisspanne aus dieser Spanne statt aus pauschalen ±20 %:
   * Die Rechnung läuft dann noch zweimal, einmal mit der unteren und einmal
   * mit der oberen Menge.
   *
   * RICHTWERT IST DIE MITTE, nicht die Obergrenze. Die Obergrenze ist das
   * „bis" der Kundenspanne. Wer den Richtwert an die Obergrenze legt, nennt
   * dem Kunden im Schnitt zu viel und verliert Aufträge, die sich gelohnt
   * hätten – und die Obergrenze steht ja ohnehin daneben.
   *
   * Die beiden Zusatzläufe bekommen die Spanne geleert mitgegeben, damit
   * sie sich nicht endlos selbst aufrufen.
   * -------------------------------------------------------------------- */
  const spanneMin = Math.max(0, Number(eingaben.volumenMin) || 0);
  const spanneMax = Math.max(0, Number(eingaben.volumenMax) || 0);
  const ausVolumenspanne =
    modell === 'flaeche' && spanneMin > 0 && spanneMax > spanneMin;

  let von;
  let bis;
  if (ausVolumenspanne) {
    const ohneSpanne = { volumenMin: 0, volumenMax: 0 };
    const unten = berechnePreis(Object.assign({}, eingaben, ohneSpanne, { volumen: spanneMin }));
    const oben = berechnePreis(Object.assign({}, eingaben, ohneSpanne, { volumen: spanneMax }));
    von = rundeAuf(unten.kalkulationspreis, PREISE.rundungSpanne);
    bis = rundeAuf(oben.kalkulationspreis, PREISE.rundungSpanne);
  } else {
    von = rundeAuf(kalkulationspreis * (1 - PREISE.spanneProzent), PREISE.rundungSpanne);
    bis = rundeAuf(kalkulationspreis * (1 + PREISE.spanneProzent), PREISE.rundungSpanne);
  }

  // Ohne eigenes Fahrzeug gibt es keine Fahrzeit mehr: Die Personenstunden
  // sind genau die Arbeitszeit vor Ort.
  const personenstunden = arbeitsstunden;
  const dauerVorOrt = personenstunden / personen;
  const zeitslot = aufHalbeStundenAufrunden(dauerVorOrt * (1 + PREISE.zeitpuffer));

  return {
    auftragsart: art,
    auftragsartLabel: AUFTRAGSARTEN[art].label,
    modell: modell,
    kalkulationspreis: kalkulationspreis,
    spanneVon: von,
    spanneBis: bis,
    spanneText: 'ca. ' + formatZahl(von) + '\u2013' + formatEuro(bis) + ' VB',
    personen: personen,
    personenstunden: personenstunden,
    arbeitsstunden: arbeitsstunden,
    dauerVorOrt: dauerVorOrt,
    zeitslot: zeitslot,
    zeitslotText: formatZeitslot(zeitslot),
    volumen: volumen,
    volumenHerkunft: volumenHerkunft,
    // Arbeit vor Ort vor dem Etagenaufschlag. Nützlich zum Nachvollziehen
    // und für Tests, die nicht an Beschriftungen hängen sollen.
    arbeitVorEtage: arbeit,
    etagenZuschlag: etagenZuschlag,
    nebenkosten: neben,
    // "volumenspanne" = aus der genannten Mengenspanne, sonst "prozent"
    spanneHerkunft: ausVolumenspanne ? 'volumenspanne' : 'prozent',
    spanneVolumenMin: ausVolumenspanne ? spanneMin : 0,
    spanneVolumenMax: ausVolumenspanne ? spanneMax : 0,
    // Hinweise für den internen Bericht und für das Kunden-PDF
    hinweise: hinweise,
    kundenhinweise: kundenhinweise,
    mindestzeitGegriffen: mindestzeitGegriffen,
    entsorgungsweg: weg,
    zone: zoneKey,
    positionen: positionen,
  };
}
