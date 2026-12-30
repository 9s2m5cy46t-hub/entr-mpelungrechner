/* =============================================================================
 * app.js — Formular auslesen, prüfen, Ergebnis anzeigen
 * Nutzt berechnePreis() aus pricing.js und erstellePDF() aus pdf.js.
 * ========================================================================== */

(function () {
  'use strict';

  const formular = document.getElementById('rechner-formular');
  const artAuswahl = document.getElementById('auftragsart');
  const artHinweis = document.getElementById('art-hinweis');
  const ergebnisBereich = document.getElementById('ergebnis');
  const ergebnisArt = document.getElementById('ergebnis-art');
  const preisAnzeige = document.getElementById('preis-anzeige');
  const richtwertAnzeige = document.getElementById('richtwert-anzeige');
  const planStunden = document.getElementById('plan-stunden');
  const planDauer = document.getElementById('plan-dauer');
  const planDauerLabel = document.getElementById('plan-dauer-label');
  const planSlot = document.getElementById('plan-slot');
  const planFahrten = document.getElementById('plan-fahrten');
  const zoneAuswahl = document.getElementById('zone');
  const feldKilometer = document.getElementById('feld-kilometer');
  const volumenHinweis = document.getElementById('volumen-hinweis');
  const volumenFeld = document.getElementById('volumen');
  const teamKasten = document.getElementById('team-kasten');
  const teamVergleich = document.getElementById('team-vergleich');
  const teamTabelle = document.getElementById('team-tabelle-koerper');
  const teamVergleichHinweis = document.getElementById('team-vergleich-hinweis');
  const spanneHinweis = document.getElementById('spanne-hinweis');
  const dauerFeld = document.getElementById('dauer');
  const gartenKasten = document.getElementById('garten-schaetzung');
  const ergebnisReferenz = document.getElementById('ergebnis-referenz');
  const importKarte = document.getElementById('import-karte');
  const importText = document.getElementById('import-text');
  const importKnopf = document.getElementById('import-knopf');
  const importBericht = document.getElementById('import-bericht');
  const bildEingabe = document.getElementById('import-bild');
  const bildVorschau = document.getElementById('bild-vorschau');
  const bildAnzeige = document.getElementById('bild-anzeige');
  const bildInsPdf = document.getElementById('bild-ins-pdf');
  const bildEntfernen = document.getElementById('bild-entfernen');
  const aufschluesselungListe = document.getElementById('aufschluesselung');
  const pdfKnopf = document.getElementById('pdf-knopf');
  const blitzKnopf = document.getElementById('blitz-knopf');
  const blitzRueckmeldung = document.getElementById('blitz-rueckmeldung');
  const blitzText = document.getElementById('blitz-text');
  const pdfFehler = document.getElementById('pdf-fehler');
  const neuKnopf = document.getElementById('neu-knopf');

  // Letzte Kalkulation, damit der PDF-Knopf sie verwenden kann.
  // Bleibt nur im Arbeitsspeicher — nichts wird gespeichert oder gesendet.
  let letzteEingaben = null;
  let letztesErgebnis = null;

  /*
   * Letzter Stundenvorschlag für den Garten. Daran erkennt das Werkzeug, ob
   * im Feld "Dauer" noch sein eigener Vorschlag steht oder eine Zahl, die
   * jemand selbst eingetragen hat — eine eigene Zahl wird nie überschrieben.
   */
  let letzterVorschlag = null;

  // Aus der Website-Anfrage übernommen. Nur im Arbeitsspeicher.
  let referenz = '';
  /*
   * Volumen-Spanne aus der Anfrage (z. B. 22–42 m³). Sie hat kein eigenes
   * Formularfeld, bestimmt aber die Preisspanne. Sobald jemand das Feld
   * "Volumen" von Hand ändert, passt die Spanne nicht mehr dazu und wird
   * verworfen – dann gilt wieder ±20 %.
   */
  let volumenSpanne = null;
  let screenshotDatenUrl = null;

  // Kurzer Hinweis unter dem Dropdown, damit klar ist, wie gerechnet wird
  const ART_HINWEISE = {
    entruempelung: 'Preis nach Volumen, wenn eines angegeben ist – sonst nach Wohnfläche und Vermüllungsgrad.',
    garten: 'Preis nach geschätzter Arbeitszeit, plus Grünschnitt.',
    abbruch: 'Preis nach geschätzter Arbeitszeit und Entsorgung.',
    bau: 'Preis nach geschätzter Arbeitszeit plus Material.',
    sonstiges: 'Preis nach geschätzter Arbeitszeit.',
  };

  /* ---------------------------------------------------------------------------
   * Felder der gewählten Auftragsart einblenden, die anderen ausblenden
   * ------------------------------------------------------------------------ */
  function aktuellesModell() {
    const art = artAuswahl.value;
    return (AUFTRAGSARTEN[art] || AUFTRAGSARTEN.entruempelung).modell;
  }

  /*
   * Das Preisfeld gehört nur zum Container-Weg. Bei der Sperrmüllabholung
   * zahlt der Kunde direkt bei ALBA – dort gibt es für uns nichts
   * einzutragen.
   */
  function zeigeContainerfeld() {
    const feld = document.getElementById('feld-containerpreis');
    if (!feld) return;
    const gewaehlt = document.querySelector('input[name="entsorgungsweg"]:checked');
    const container = gewaehlt && gewaehlt.value === 'container';
    feld.hidden = !container;
    if (!container) zeigeFehler('containerpreis', '');
  }

  function zeigeKilometerfeld() {
    const brauchtKm = zoneAuswahl.value === 'zone4';
    feldKilometer.hidden = !brauchtKm;
    if (!brauchtKm) zeigeFehler('kilometer', '');
  }

  function zeigePassendeFelder() {
    const modell = aktuellesModell();
    const art = artAuswahl.value;
    document.querySelectorAll('[data-modell]').forEach(function (gruppe) {
      gruppe.hidden = gruppe.dataset.modell !== modell;
    });
    // Felder, die nur zu einer bestimmten Auftragsart gehören — bisher nur
    // der Gartenblock. Umgekehrt data-art-nicht: Material gibt es im Garten
    // nicht zu kaufen.
    document.querySelectorAll('[data-art]').forEach(function (gruppe) {
      gruppe.hidden = gruppe.dataset.art !== art;
    });
    document.querySelectorAll('[data-art-nicht]').forEach(function (gruppe) {
      gruppe.hidden = gruppe.dataset.artNicht === art;
    });
    /*
     * Ein ausgeblendetes Feld darf nicht weiterrechnen. Im Garten gibt es
     * keine Etage, also zurück aufs Erdgeschoss — sonst schlägt ein "3.
     * Etage ohne Aufzug" aus einer vorigen Kalkulation unsichtbar 45 % auf
     * die Arbeit.
     */
    if (art === 'garten') {
      const etage = document.getElementById('etage');
      if (etage) etage.value = 'eg';
    }
    artHinweis.textContent = ART_HINWEISE[artAuswahl.value] || '';
    volumenHinweis.textContent = modell === 'flaeche'
      ? 'Bestimmt den Preis, wenn es ausgefüllt ist. Leer lassen – dann wird über die Wohnfläche gerechnet.'
      : 'Grob schätzen: ein voller Anhänger sind etwa 4 m³. Leer lassen, wenn nichts weggefahren werden muss.';
    // Fehlermeldungen ausgeblendeter Felder zurücksetzen
    ['wohnflaeche', 'zimmer', 'dauer'].forEach(function (name) {
      const feld = document.getElementById(name);
      if (feld && feld.closest('[data-modell]').hidden) zeigeFehler(name, '');
    });
    aktualisiereSchaetzung(true);
  }

  /* ---------------------------------------------------------------------------
   * Stundenvorschlag für Gartenaufträge
   * -----------------------------------------------------------------------------
   * Füllt das Feld "Dauer vor Ort" aus den Gartenangaben und schreibt in den
   * Kasten darüber, woraus der Vorschlag entstanden ist.
   *
   * Drei Fälle, und keiner davon rät:
   *   - noch keine Arbeit angekreuzt  → Kasten bleibt leer
   *   - Zahlen fehlen in PREISE.garten → Kasten sagt welche, Dauer selbst eintragen
   *   - alles da                       → Vorschlag steht im Feld, überschreibbar
   *
   * Eine selbst eingetragene Dauer wird NIE überschrieben. Der Vorschlag
   * steht dann nur im Kasten, damit man beides nebeneinander sieht.
   * ------------------------------------------------------------------------ */
  function kastenFuellen(titel, zeilen, klasse) {
    gartenKasten.replaceChildren();
    const block = berichtAbschnitt(titel, zeilen, klasse);
    if (block) gartenKasten.append(block);
    gartenKasten.hidden = !block;
  }

  /* ---------------------------------------------------------------------------
   * Arbeitskraft-Empfehlung
   * -----------------------------------------------------------------------------
   * Schlägt die Teamgröße vor, die zum eingetragenen Auftrag passt, und sagt
   * warum. Die Auswahl wird NICHT überschrieben: Wer bewusst allein fährt,
   * soll das tun können. Der Kasten zeigt dann beides nebeneinander.
   * ------------------------------------------------------------------------ */
  function aktualisiereTeamvorschlag() {
    if (!teamKasten) return;

    const eingaben = leseFormular();
    // Ohne Mengenangabe gibt es nichts zu empfehlen – die Empfehlung hinge
    // sonst allein an der Grundpauschale.
    const hatGrundlage = aktuellesModell() === 'flaeche'
      ? (eingaben.volumen > 0 || eingaben.wohnflaeche > 0)
      : eingaben.dauer > 0;
    if (!hatGrundlage) {
      teamKasten.hidden = true;
      teamKasten.replaceChildren();
      return;
    }

    const rat = empfehlePersonen(eingaben);
    const gewaehlt = eingaben.personen;
    const zeilen = rat.gruende.slice();

    let titel;
    let klasse;
    if (gewaehlt === rat.personen) {
      titel = 'Passt: ' + rat.personen + (rat.personen === 1 ? ' Person' : ' Personen');
      klasse = 'bericht-ok';
    } else if (gewaehlt < rat.personen) {
      titel = 'Vorschlag: ' + rat.personen + ' Personen (gewählt: ' + gewaehlt + ')';
      klasse = 'bericht-warnung';
      zeilen.push('Oben steht ' + gewaehlt + ' – wer das so lässt, sollte wissen, ' +
        'warum. Der Vergleich nach dem Rechnen zeigt, was beides kostet.');
    } else {
      titel = 'Mehr als nötig: ' + gewaehlt + ' gewählt, ' + rat.personen + ' würden reichen';
      klasse = 'bericht-warnung';
      zeilen.push('Mehr Leute als nötig verteilen die Arbeit auf mehr ' +
        'Schultern – unter der Mindestzeit von ' +
        formatStunden(PREISE.mindeststundenProPerson) + ' je Person wird ' +
        'der Auftrag dadurch teurer.');
    }

    rat.warnungen.forEach(function (w) { zeilen.push(w); });

    teamKasten.replaceChildren();
    const block = berichtAbschnitt(titel, zeilen, klasse);
    if (block) teamKasten.append(block);
    teamKasten.hidden = !block;
  }

  function aktualisiereSchaetzung(darfSchreiben) {
    if (!gartenKasten) return;

    if (artAuswahl.value !== 'garten') {
      gartenKasten.hidden = true;
      gartenKasten.replaceChildren();
      return;
    }

    const daten = new FormData(formular);
    const schaetzung = schaetzeGartenstunden({
      gartenArbeiten: daten.getAll('gartenArbeiten'),
      gartenGroesse: daten.get('gartenGroesse'),
      gartenZustand: daten.get('gartenZustand'),
      personen: Number(daten.get('personen')) || 1,
    });

    if (schaetzung.ohneArbeiten) {
      /*
       * Ohne Zahlen kann auch nach dem Ankreuzen kein Vorschlag kommen – das
       * darf der Kasten nicht versprechen, sondern muss sagen, was fehlt.
       */
      const fehlend = fehlendeGartenwerte();
      if (fehlend.length) {
        kastenFuellen('Kein Vorschlag möglich: Zeitwerte fehlen',
          fehlend.concat([
            'Fehlt in js/pricing.js unter PREISE.garten. Bis dahin die Dauer unten selbst schätzen – gerechnet wird trotzdem normal.',
          ]),
          'bericht-warnung');
        return;
      }
      kastenFuellen('Dauer wird vorgeschlagen',
        ['Kreuzt oben an, was gemacht werden soll – dann steht hier ein Vorschlag für die Dauer.'],
        'bericht-ok');
      return;
    }

    if (!schaetzung.stunden) {
      kastenFuellen('Kein Vorschlag möglich',
        schaetzung.fehlt.concat([
          'Fehlt in js/pricing.js unter PREISE.garten. Bis dahin die Dauer unten selbst schätzen – gerechnet wird trotzdem normal.',
        ]),
        'bericht-warnung');
      return;
    }

    const vorhanden = dauerFeld.value.trim();
    const eigeneZahl = vorhanden !== '' && Number(vorhanden) !== letzterVorschlag;

    /*
     * Während des Tippens wird nichts geschrieben. Sonst springt der
     * Vorschlag in das Feld zurück, sobald man es leert, um eine eigene
     * Zahl einzugeben — und man tippt hinter eine fremde Zahl.
     */
    if (eigeneZahl || !darfSchreiben) {
      kastenFuellen('Vorschlag: ' + formatStunden(schaetzung.stunden),
        schaetzung.teile.concat([
          vorhanden === ''
            ? 'Das Feld unten ist leer – einmal hineinklicken und wieder heraus, dann steht der Vorschlag darin.'
            : 'Im Feld unten steht ' + formatStunden(Number(vorhanden)) +
                ' – eure eigene Zahl bleibt stehen. Zum Übernehmen das Feld leeren und herausklicken.',
        ]),
        'bericht-ok');
      return;
    }

    dauerFeld.value = String(schaetzung.stunden);
    dauerFeld.classList.add('uebernommen');
    letzterVorschlag = schaetzung.stunden;
    zeigeFehler('dauer', '');

    kastenFuellen('Vorschlag: ' + formatStunden(schaetzung.stunden),
      schaetzung.teile.concat(['Steht unten im Feld – bitte prüfen und notfalls überschreiben.']),
      'bericht-ok');
  }

  /* ---------------------------------------------------------------------------
   * Formular auslesen
   * ------------------------------------------------------------------------ */
  function leseFormular() {
    const daten = new FormData(formular);
    return {
      auftragsart: daten.get('auftragsart'),
      beschreibung: (daten.get('beschreibung') || '').trim(),
      // Entrümpelung
      wohnflaeche: Number(daten.get('wohnflaeche')),
      zimmer: Number(daten.get('zimmer')),
      vermuellungsgrad: daten.get('vermuellungsgrad'),
      kellerabteil: daten.get('kellerabteil') === 'ja',
      // nur Gartenarbeiten — füttern die Stundenschätzung
      gartenArbeiten: daten.getAll('gartenArbeiten'),
      gartenGroesse: daten.get('gartenGroesse'),
      gartenZustand: daten.get('gartenZustand'),
      // Stundenauftrag
      dauer: Number(daten.get('dauer')),
      erschwernis: daten.get('erschwernis'),
      material: Number(daten.get('material')) || 0,
      // alle Auftragsarten
      personen: Number(daten.get('personen')) || 1,
      etage: daten.get('etage'),
      aufzug: daten.get('aufzug') === 'ja',
      volumen: Number(daten.get('volumen')) || 0,
      volumenMin: volumenSpanne ? volumenSpanne.min : 0,
      volumenMax: volumenSpanne ? volumenSpanne.max : 0,
      schwerlast: daten.get('schwerlast') === 'ja',
      entsorgungsweg: daten.get('entsorgungsweg') || 'keine',
      containerpreis: Number(daten.get('containerpreis')) || 0,
      gruenabfallsaecke: Number(daten.get('gruenabfallsaecke')) || 0,
      zone: daten.get('zone'),
      kilometer: Number(daten.get('kilometer')) || 0,
      abfallarten: daten.getAll('abfallarten'),
      zusatzkosten: Number(daten.get('zusatzkosten')) || 0,
      // Kundendaten (nur fürs PDF)
      kundenname: (daten.get('kundenname') || '').trim(),
      adresse: (daten.get('adresse') || '').trim(),
      telefon: (daten.get('telefon') || '').trim(),
      // aus der Website-Anfrage, nicht aus dem Formular
      referenz: referenz,
      screenshot: (screenshotDatenUrl && bildInsPdf.checked) ? screenshotDatenUrl : null,
    };
  }

  /* ---------------------------------------------------------------------------
   * Prüfung — je Auftragsart sind andere Felder Pflicht.
   * Kundendaten sind nie Pflicht, die braucht nur das PDF.
   * ------------------------------------------------------------------------ */
  function zeigeFehler(feldName, text) {
    const meldung = document.querySelector('[data-fehler-fuer="' + feldName + '"]');
    const feld = document.getElementById(feldName);
    if (meldung) {
      meldung.textContent = text;
      meldung.hidden = !text;
    }
    if (feld) {
      if (text) feld.setAttribute('aria-invalid', 'true');
      else feld.removeAttribute('aria-invalid');
    }
  }

  function pruefe(eingaben) {
    let ersterFehler = null;

    function pruefeFeld(name, bedingung, text) {
      if (bedingung) {
        zeigeFehler(name, text);
        ersterFehler = ersterFehler || name;
      } else {
        zeigeFehler(name, '');
      }
    }

    if (aktuellesModell() === 'flaeche') {
      /*
       * Gerechnet wird entweder über das Volumen oder über die Wohnfläche –
       * eines von beiden muss da sein, nicht beides. Eine Anfrage aus der
       * Website nennt oft nur die Menge („etwa 18–33 m³“) und keine Fläche;
       * sie darf deshalb nicht an der Pflichtprüfung hängen bleiben.
       */
      const hatVolumen = eingaben.volumen > 0;
      pruefeFeld('wohnflaeche',
        !hatVolumen && (!eingaben.wohnflaeche || eingaben.wohnflaeche < 1),
        'Bitte die Wohnfläche in m² eintragen – oder oben das Volumen in m³.');
      pruefeFeld('zimmer',
        !hatVolumen && (!eingaben.zimmer || eingaben.zimmer < 1),
        'Bitte die Anzahl der Zimmer eintragen.');
    } else {
      pruefeFeld('dauer',
        !eingaben.dauer || eingaben.dauer <= 0,
        'Bitte schätzen, wie lange die Arbeit dauert.');
    }

    if (eingaben.zone === 'zone4') {
      pruefeFeld('kilometer',
        !eingaben.kilometer || eingaben.kilometer <= 0,
        'Bitte die Entfernung in Kilometern angeben.');
    } else {
      zeigeFehler('kilometer', '');
    }

    if (ersterFehler) {
      const feld = document.getElementById(ersterFehler);
      if (feld) {
        feld.focus();
        feld.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return false;
    }
    return true;
  }

  /* ---------------------------------------------------------------------------
   * Aufschlüsselung rendern
   * ------------------------------------------------------------------------ */
  function zeile(bezeichnung, wert, istSumme) {
    const li = document.createElement('li');
    if (istSumme) li.className = 'summe';
    const links = document.createElement('span');
    links.textContent = bezeichnung;
    const rechts = document.createElement('span');
    rechts.textContent = wert;
    li.append(links, rechts);
    return li;
  }

  /* ---------------------------------------------------------------------------
   * Was kostet welche Teamgröße?
   * -----------------------------------------------------------------------------
   * Verglichen wird bei gleicher Arbeit (siehe vergleicheTeamgroessen). Die
   * empfohlene Zeile ist hervorgehoben, die gewählte markiert — entschieden
   * wird hier nichts, das bleibt am Tisch.
   * ------------------------------------------------------------------------ */
  /*
   * Was beim Rechnen aufgefallen ist – etwa ein Container ohne Preis.
   * Steht im Ergebnis, nicht im PDF: Das sind unsere Fragen, nicht die des
   * Kunden.
   */
  function zeigeRechenhinweise(ergebnis) {
    const kasten = document.getElementById('rechen-hinweise');
    if (!kasten) return;
    kasten.replaceChildren();
    const block = ergebnis.hinweise.length
      ? berichtAbschnitt('Bitte prüfen', ergebnis.hinweise, 'bericht-warnung')
      : null;
    if (block) kasten.append(block);
    kasten.hidden = !block;
  }

  function zeigeTeamvergleich(eingaben, ergebnis) {
    if (!teamVergleich) return;

    const zeilen = vergleicheTeamgroessen(eingaben);
    const rat = empfehlePersonen(eingaben);
    teamTabelle.replaceChildren();

    zeilen.forEach(function (z) {
      const tr = document.createElement('tr');
      if (z.personen === rat.personen) tr.classList.add('empfohlen');
      if (z.personen === ergebnis.personen) tr.classList.add('gewaehlt');
      [
        z.personen === 1 ? 'Allein' : z.personen + ' Personen',
        formatStunden(z.ergebnis.dauerVorOrt),
        formatZeitslotKurz(z.ergebnis.zeitslot),
        // Ganze Euro: In einer Vergleichstabelle sind Cent Rauschen, und
        // die Spalte passt sonst nicht aufs Handy.
        formatEuro(z.ergebnis.kalkulationspreis),
      ].forEach(function (wert) {
        const td = document.createElement('td');
        td.textContent = wert;
        tr.append(td);
      });
      teamTabelle.append(tr);
    });

    /*
     * Der Unterschied in Worten. Ohne eigenes Fahrzeug gibt es keine
     * Fahrzeit mehr, die doppelt zählt: Die zweite Person teilt die Arbeit
     * und macht den Auftrag damit nicht teurer – nur schneller. Greift die
     * Mindestzeit, kann sie den Preis allerdings anheben, weil sie je
     * Person gilt.
     */
    const allein = zeilen[0];
    const zuZweit = zeilen[zeilen.length - 1];
    if (allein && zuZweit && zuZweit.personen > allein.personen) {
      const mehrkosten = zuZweit.ergebnis.kalkulationspreis - allein.ergebnis.kalkulationspreis;
      const zeitgewinn = allein.ergebnis.dauerVorOrt - zuZweit.ergebnis.dauerVorOrt;
      teamVergleichHinweis.textContent =
        'Zu zweit: ' + formatStunden(zeitgewinn) + ' früher fertig, dafür ' +
        formatEuroCent(Math.abs(mehrkosten)) +
        (mehrkosten >= 0 ? ' teurer' : ' günstiger') +
        '.';
    } else {
      teamVergleichHinweis.textContent = '';
    }

    teamVergleich.hidden = false;
  }

  function zeigeAufschluesselung(ergebnis) {
    aufschluesselungListe.replaceChildren();
    ergebnis.positionen.forEach(function (pos) {
      aufschluesselungListe.append(zeile(pos.label, formatEuroCent(pos.betrag)));
    });
    aufschluesselungListe.append(
      zeile('Interner Richtwert', formatEuroCent(ergebnis.kalkulationspreis), true));
    aufschluesselungListe.append(
      zeile(ergebnis.spanneHerkunft === 'volumenspanne'
        ? 'Kundenspanne (aus der Mengenspanne)' : 'Kundenspanne (±20 %)',
        formatZahl(ergebnis.spanneVon) + '–' + formatEuro(ergebnis.spanneBis), true));
  }

  /* ---------------------------------------------------------------------------
   * Absenden
   * ------------------------------------------------------------------------ */
  formular.addEventListener('submit', function (event) {
    event.preventDefault();

    const eingaben = leseFormular();
    if (!pruefe(eingaben)) return;

    letzteEingaben = eingaben;
    letztesErgebnis = berechnePreis(eingaben);

    ergebnisArt.textContent = letztesErgebnis.auftragsartLabel;
    ergebnisReferenz.textContent = referenz ? 'Anfrage ' + referenz : '';
    ergebnisReferenz.hidden = !referenz;
    preisAnzeige.textContent = letztesErgebnis.spanneText;
    // exakter Kalkulationspreis — nur intern, steht nicht im PDF
    richtwertAnzeige.textContent = formatEuroCent(letztesErgebnis.kalkulationspreis);

    planStunden.textContent = formatStunden(letztesErgebnis.personenstunden);
    planDauerLabel.textContent = 'Dauer vor Ort (' + letztesErgebnis.personen + ' Pers.)';
    planDauer.textContent = formatStunden(letztesErgebnis.dauerVorOrt);
    if (letztesErgebnis.spanneHerkunft === 'volumenspanne') {
      spanneHinweis.textContent =
        'Spanne aus der genannten Menge (' + formatVolumen(letztesErgebnis.spanneVolumenMin) +
        ' bis ' + formatVolumen(letztesErgebnis.spanneVolumenMax) +
        '), nicht aus pauschalen ±20 %. Gerechnet ist die Mitte.';
      spanneHinweis.hidden = false;
    } else {
      spanneHinweis.hidden = true;
    }

    planSlot.textContent = letztesErgebnis.zeitslotText;
    /*
     * Wo der Abfall hingeht, statt der früheren Fahrtenzahl: Gefahren wird
     * nichts mehr selbst.
     */
    const wege = {
      sperrmuell: 'Kunde bestellt bei ALBA',
      container: 'Container',
      keine: 'nichts zu entsorgen',
    };
    document.getElementById('plan-fahrten-label').textContent =
      letztesErgebnis.volumen > 0
        ? 'Entsorgung von ' + formatVolumen(letztesErgebnis.volumen)
        : 'Entsorgung';
    planFahrten.textContent = wege[letztesErgebnis.entsorgungsweg] || '\u2013';

    zeigeRechenhinweise(letztesErgebnis);
    zeigeTeamvergleich(letzteEingaben, letztesErgebnis);
    zeigeAufschluesselung(letztesErgebnis);

    pdfFehler.hidden = true;
    blitzRueckmeldung.textContent = '';
    blitzText.hidden = true;
    ergebnisBereich.hidden = false;
    ergebnisBereich.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ---------------------------------------------------------------------------
   * Auftragsart wechseln
   * ------------------------------------------------------------------------ */
  zoneAuswahl.addEventListener('change', function () {
    zeigeKilometerfeld();
  zeigeContainerfeld();
    zeigeContainerfeld();
    ergebnisBereich.hidden = true;
    letztesErgebnis = null;
  });

  artAuswahl.addEventListener('change', function () {
    // Beim Wechseln der Auftragsart ist ein alter Vorschlag nichts mehr wert
    letzterVorschlag = null;
    zeigePassendeFelder();
    ergebnisBereich.hidden = true;
    letztesErgebnis = null;
  });

  /* ---------------------------------------------------------------------------
   * Gartenangaben geändert → Dauer neu vorschlagen
   * ------------------------------------------------------------------------ */
  formular.addEventListener('change', function (event) {
    const name = event.target && event.target.name;
    if (name === 'gartenArbeiten' || name === 'gartenGroesse' ||
        name === 'gartenZustand' || name === 'personen') {
      aktualisiereSchaetzung(true);
    }
  });

  /*
   * Wer selbst in die Dauer tippt, hat das letzte Wort: die Markierung
   * "übernommen" verschwindet, und der Kasten stellt den Vorschlag nur noch
   * daneben, statt die Zahl zu ersetzen.
   */
  dauerFeld.addEventListener('input', function () {
    dauerFeld.classList.remove('uebernommen');
    if (artAuswahl.value === 'garten') aktualisiereSchaetzung(false);
  });

  // Leeres Feld verlassen = Vorschlag darf wieder hinein
  dauerFeld.addEventListener('blur', function () {
    if (artAuswahl.value === 'garten') aktualisiereSchaetzung(true);
  });

  /* ---------------------------------------------------------------------------
   * Wird das Volumen von Hand geändert, passt die Spanne aus der Anfrage
   * nicht mehr dazu. Sie wird dann verworfen – ab da gilt wieder ±20 %.
   *
   * setzeFeld() schreibt beim Import direkt in .value und löst kein
   * "input" aus; dieser Weg greift also nur bei echter Eingabe.
   * ------------------------------------------------------------------------ */
  if (volumenFeld) {
    volumenFeld.addEventListener('input', function () {
      if (volumenSpanne) {
        volumenSpanne = null;
        volumenFeld.classList.remove('uebernommen');
      }
    });
  }

  /* ---------------------------------------------------------------------------
   * Ergebnis verstecken, sobald eine Eingabe geändert wird
   * (sonst steht dort eine Zahl, die nicht mehr zu den Feldern passt)
   * ------------------------------------------------------------------------ */
  // Die Empfehlung hängt an fast jedem Feld (Menge, Etage, Aufzug, Dauer,
  // Schwerlast, Personen) – deshalb bei jeder Änderung neu rechnen.
  formular.addEventListener('input', aktualisiereTeamvorschlag);
  formular.addEventListener('change', aktualisiereTeamvorschlag);
  formular.addEventListener('change', zeigeContainerfeld);

  formular.addEventListener('input', function () {
    if (!ergebnisBereich.hidden) {
      ergebnisBereich.hidden = true;
      letztesErgebnis = null;
    }
  });

  /* ---------------------------------------------------------------------------
   * Anfrage aus der Website übernehmen
   * ------------------------------------------------------------------------ */

  /** Setzt ein Feld und hebt es kurz hervor, damit man sieht, was sich ändert. */
  function setzeFeld(id, wert) {
    const feld = document.getElementById(id);
    if (!feld || wert === undefined || wert === null || wert === '') return;
    feld.value = wert;
    feld.classList.add('uebernommen');
  }

  function setzeRadio(name, wert) {
    const feld = document.querySelector('input[name="' + name + '"][value="' + wert + '"]');
    if (feld) feld.checked = true;
  }

  function berichtAbschnitt(titel, zeilen, klasse) {
    if (!zeilen.length) return null;
    const block = document.createElement('div');
    block.className = 'bericht-block ' + klasse;
    const h = document.createElement('p');
    h.className = 'bericht-titel';
    h.textContent = titel;
    const ul = document.createElement('ul');
    zeilen.forEach(function (zeile) {
      const li = document.createElement('li');
      li.textContent = zeile;
      ul.append(li);
    });
    block.append(h, ul);
    return block;
  }

  importKnopf.addEventListener('click', function () {
    const text = importText.value.trim();
    importBericht.replaceChildren();

    if (!text) {
      importBericht.append(berichtAbschnitt('Nichts einzufügen',
        ['Bitte zuerst den Text der Benachrichtigungsmail einfügen.'], 'bericht-warnung'));
      importBericht.hidden = false;
      return;
    }

    // frühere Hervorhebungen zurücksetzen
    document.querySelectorAll('.uebernommen').forEach(function (f) {
      f.classList.remove('uebernommen');
    });

    const ergebnis = leseAnfrage(text);
    const f = ergebnis.felder;

    /*
     * Eine neue Anfrage beginnt mit einem leeren Formular. Sonst rechnet, was
     * die neue Mail nicht nennt, still mit den Werten der vorigen weiter –
     * etwa deren Volumen, das den Flächenweg aussticht.
     */
    formular.reset();

    referenz = f.referenz || '';

    if (f.auftragsart) {
      artAuswahl.value = f.auftragsart;
      artAuswahl.classList.add('uebernommen');
    }
    zeigePassendeFelder();
    if (f.zone) {
      zoneAuswahl.value = f.zone;
      zoneAuswahl.classList.add('uebernommen');
    }
    zeigeKilometerfeld();
    zeigeContainerfeld();

    setzeFeld('wohnflaeche', f.wohnflaeche);
    setzeFeld('zimmer', f.zimmer);
    setzeFeld('volumen', f.volumen);
    volumenSpanne = (f.volumenMin && f.volumenMax) ? { min: f.volumenMin, max: f.volumenMax } : null;
    setzeFeld('personen', f.personen);
    setzeFeld('etage', f.etage);
    setzeFeld('beschreibung', f.beschreibung);
    setzeFeld('kundenname', f.kundenname);
    setzeFeld('adresse', f.adresse);
    setzeFeld('telefon', f.telefon);

    if (f.vermuellungsgrad) setzeRadio('vermuellungsgrad', f.vermuellungsgrad);
    const schwerFeld = document.getElementById('schwerlast');
    if (schwerFeld) {
      schwerFeld.checked = f.schwerlast === true;
      if (f.schwerlast) schwerFeld.classList.add('uebernommen');
    }
    if (typeof f.aufzug === 'boolean') setzeRadio('aufzug', f.aufzug ? 'ja' : 'nein');
    if (f.gartenGroesse) setzeRadio('gartenGroesse', f.gartenGroesse);
    if (f.gartenZustand) setzeRadio('gartenZustand', f.gartenZustand);
    if (f.gartenArbeiten) {
      document.querySelectorAll('input[name="gartenArbeiten"]').forEach(function (box) {
        box.checked = f.gartenArbeiten.indexOf(box.value) !== -1;
      });
    }
    if (f.abfallarten) {
      document.querySelectorAll('input[name="abfallarten"]').forEach(function (box) {
        box.checked = f.abfallarten.indexOf(box.value) !== -1;
      });
    }

    // Ein Vorschlag aus der vorigen Anfrage gilt nicht mehr
    letzterVorschlag = null;
    dauerFeld.value = '';
    aktualisiereSchaetzung(true);

    const uebernommen = berichtAbschnitt('Übernommen', ergebnis.notizen, 'bericht-ok');
    const pruefen = berichtAbschnitt('Bitte prüfen', ergebnis.warnungen, 'bericht-warnung');
    if (uebernommen) importBericht.append(uebernommen);
    if (pruefen) importBericht.append(pruefen);
    importBericht.hidden = false;

    aktualisiereTeamvorschlag();

    // Ergebnis verwerfen, das Formular hat sich geändert
    ergebnisBereich.hidden = true;
    letztesErgebnis = null;
  });

  /* ---------------------------------------------------------------------------
   * Screenshot als Beleg
   * -----------------------------------------------------------------------------
   * Wird auf 1000 px verkleinert und als JPEG gespeichert, sonst bläht ein
   * Handy-Screenshot das PDF auf mehrere Megabyte auf. Bleibt im
   * Arbeitsspeicher, wird nirgendwo hochgeladen.
   * ------------------------------------------------------------------------ */
  bildEingabe.addEventListener('change', function () {
    const datei = bildEingabe.files && bildEingabe.files[0];
    if (!datei) return;

    const leser = new FileReader();
    leser.onload = function () {
      const bild = new Image();
      bild.onload = function () {
        const maxBreite = 1000;
        const faktor = Math.min(1, maxBreite / bild.width);
        const leinwand = document.createElement('canvas');
        leinwand.width = Math.round(bild.width * faktor);
        leinwand.height = Math.round(bild.height * faktor);
        const stift = leinwand.getContext('2d');
        // weißer Grund, damit dunkle Screenshots im PDF nicht ausfransen
        stift.fillStyle = '#ffffff';
        stift.fillRect(0, 0, leinwand.width, leinwand.height);
        stift.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
        screenshotDatenUrl = leinwand.toDataURL('image/jpeg', 0.85);
        bildAnzeige.src = screenshotDatenUrl;
        bildVorschau.hidden = false;
      };
      bild.onerror = function () {
        importBericht.replaceChildren(berichtAbschnitt('Bild nicht lesbar',
          ['Die Datei konnte nicht geöffnet werden. Bitte ein anderes Bild wählen.'],
          'bericht-warnung'));
        importBericht.hidden = false;
      };
      bild.src = leser.result;
    };
    leser.readAsDataURL(datei);
  });

  bildEntfernen.addEventListener('click', function () {
    screenshotDatenUrl = null;
    bildEingabe.value = '';
    bildInsPdf.checked = false;
    bildAnzeige.removeAttribute('src');
    bildVorschau.hidden = true;
  });

  /* ---------------------------------------------------------------------------
   * PDF-Knopf
   * ------------------------------------------------------------------------ */
  pdfKnopf.addEventListener('click', function () {
    if (!letztesErgebnis) return;
    pdfFehler.hidden = true;
    try {
      erstellePDF(letzteEingaben, letztesErgebnis);
    } catch (fehler) {
      pdfFehler.textContent =
        'Das PDF konnte nicht erstellt werden. Bitte Internetverbindung prüfen ' +
        'und die Seite neu laden – oder die Seite über das Browser-Menü drucken.';
      pdfFehler.hidden = false;
      console.error(fehler);
    }
  });

  /* ---------------------------------------------------------------------------
   * Für Blitzangebot kopieren
   * -----------------------------------------------------------------------------
   * Legt die Mengen als Text in die Zwischenablage. Preise stehen bewusst
   * nicht darin — die kommen in Blitzangebot aus dem eigenen Preisbuch.
   *
   * navigator.clipboard braucht einen sicheren Kontext (HTTPS oder
   * localhost) und die Erlaubnis des Browsers. Klappt es nicht, erscheint
   * der Text markiert im Feld darunter und lässt sich von Hand kopieren —
   * lieber ein Umweg als ein Knopf, der nichts tut.
   * ------------------------------------------------------------------------ */
  function zeigeRueckmeldung(text) {
    blitzRueckmeldung.textContent = text;
  }

  function textZumKopierenZeigen(text) {
    blitzText.value = text;
    blitzText.hidden = false;
    blitzText.focus();
    blitzText.select();
  }

  blitzKnopf.addEventListener('click', function () {
    // Wirkt erst nach einer Berechnung: ohne Ergebnis gibt es keine Mengen.
    if (!letztesErgebnis) {
      zeigeRueckmeldung('Bitte zuerst kalkulieren.');
      return;
    }

    const text = baueBlitzangebotText(letzteEingaben, letztesErgebnis);

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          zeigeRueckmeldung('Kopiert.');
          blitzText.hidden = true;
        },
        function () {
          zeigeRueckmeldung('Kopieren hat nicht geklappt – der Text steht unten, ' +
            'er ist schon markiert.');
          textZumKopierenZeigen(text);
        }
      );
    } else {
      zeigeRueckmeldung('Dieser Browser gibt die Zwischenablage nicht frei – ' +
        'der Text steht unten, er ist schon markiert.');
      textZumKopierenZeigen(text);
    }
  });

  /* ---------------------------------------------------------------------------
   * Nächste Kalkulation
   * ------------------------------------------------------------------------ */
  neuKnopf.addEventListener('click', function () {
    ergebnisBereich.hidden = true;
    letztesErgebnis = null;
    if (teamVergleich) teamVergleich.hidden = true;
    if (teamKasten) { teamKasten.hidden = true; teamKasten.replaceChildren(); }
    formular.reset();
    referenz = '';
    volumenSpanne = null;
    blitzRueckmeldung.textContent = '';
    blitzText.hidden = true;
    ergebnisReferenz.hidden = true;
    importText.value = '';
    importBericht.hidden = true;
    importBericht.replaceChildren();
    if (importKarte) importKarte.open = false;
    document.querySelectorAll('.uebernommen').forEach(function (f) {
      f.classList.remove('uebernommen');
    });
    ['wohnflaeche', 'zimmer', 'dauer', 'kilometer'].forEach(function (n) { zeigeFehler(n, ''); });
    letzterVorschlag = null;
    zeigePassendeFelder();
    zeigeKilometerfeld();
    zeigeContainerfeld();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    artAuswahl.focus();
  });

  // Startzustand herstellen
  zeigePassendeFelder();
  zeigeKilometerfeld();
  zeigeContainerfeld();
})();
