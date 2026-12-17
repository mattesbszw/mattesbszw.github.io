# Heinzing! – Prototyp 0.93

Didaktisch reduzierter, statischer Schaltungseditor für den IT-Technik-Unterricht.

## Starten

Den Ordner entpacken und `index.html` in einem aktuellen Browser öffnen. Es werden weder Backend noch externe Bibliotheken, Build-Schritte oder Internetzugriff benötigt.

Für GitHub Pages die acht Anwendungsdateien (`index.html`, `style.css`, `components.js`, `wiring.js`, `placement.js`, `projects.js`, `export.js`, `editor.js`) gemeinsam in den Veröffentlichungsordner des Repositorys kopieren. Pfade sind relativ, daher ist auch ein Projekt-Unterpfad geeignet.

## Aktueller Funktionsumfang

- Ein bis mehrere ESP32 Dev Module (38 Pins), Breadboards mit 30 Reihen, LEDs, NeoPixel, Taster, DHT11, DS18B20, HC-SR04, HC-SR501, LCD1602, OLED und Widerstände platzieren
- LED-Farbe wählen (Rot, Gelb, Grün, Blau, Weiß), NeoPixel-Bauform zwischen 8er-Streifen und 12er-Ring umschalten und kleine Bauteile direkt auf Breadboard-Kontakte stecken
- Beide Widerstandsbeinchen individuell verlängern; jede der drei Fühleradern frei verlegen
- Hinzufügen per Klick oder Drag-and-drop
- Auswahl, Rahmen-Mehrfachauswahl, gemeinsames Verschieben im Raster und Löschen; Drehen um 90° und Duplizieren einzelner Bauteile
- Eigenschaften und Pinbelegung anzeigen; Instanzbezeichnung und Position ändern
- Zoom und Einpassen aller Bauteile in die Arbeitsfläche
- Kontaktgruppen eines Breadboards beim Überfahren mit der Maus hervorheben
- ESP32-Pin-Hover mit großer Beschriftung und Instanzname
- Jumper-Kabel in zehn Basisfarben erstellen, umfärben, auswählen, umstecken, löschen und über Knickpunkte führen
- Verschieben der Ansicht: mittlere Maustaste oder Umschalt + Ziehen auf freier Fläche

- Schaltungen als versionierte `.heinz`-Dateien (JSON-Inhalt) speichern und laden
- Komponentennamen über „Beschriftungen anzeigen“ in der Werkzeugleiste für Arbeitsfläche und PNG-Export ein- und ausblenden
- Gesamte Schaltung als transparentes PNG exportieren

Der Prototyp startet zum Ausprobieren mit einer einzelnen ESP32-Instanz. Keine Simulation, kein Code-Editor.

## ESP32-Pinbelegung

Es gilt die benutzerseitig vorgegebene Orientierung: Micro-USB unten. Rechts ist die ursprüngliche Angabe von unten nach oben für die Darstellung umgekehrt. Beschriftungen sind unverändert übernommen. Jeder Pin hat einen stabilen geometrischen Anschlusspunkt und eine eindeutige ID, auch bei mehrfachem GND. Die Platinenoptik ist eine didaktisch abstrahierte Illustration; Maße und zusätzliche sichtbare Hardwaremerkmale sind nicht als exakte Reproduktion verifiziert.

| Links (oben → unten) | Rechts (oben → unten) |
| --- | --- |
| 3V3 | GND |
| EN | G23 |
| SP | G22 |
| SN | TXD |
| G34 | RXD |
| G35 | G21 |
| G32 | GND |
| G33 | G19 |
| G25 | G18 |
| G26 | G5 |
| G27 | G17 |
| G14 | G16 |
| G12 | G4 |
| GND | G0 |
| G13 | G2 |
| SD2 | G15 |
| SD3 | SD1 |
| CMD | SD0 |
| V5 | CLK |

## Breadboards

| Variante | Nummerierte Reihen | Kontakte a–j | Kontakte in 4 Stromschienen | Gesamt | Getrennte Kontaktgruppen |
| --- | ---: | ---: | ---: | ---: | ---: |
| Breadboard 30 | 30 | 300 | 120 | 420 | 64 |

In jeder Reihe sind a–e und f–j jeweils intern verbunden, voneinander jedoch getrennt. Jede der vier seitlichen Stromschienen (+/− links und +/− rechts) ist durchgängig und unabhängig von den anderen Schienen. Die Kontaktmodelle enthalten stabile Pin-IDs und die internen Kontaktgruppen pro Bauteildefinition; bei mehreren Breadboards bleiben die Instanzen voneinander getrennt. Die Kontaktabstände orientieren sich am 20-Einheiten-Raster. Die Optik ist eine didaktische Darstellung, keine maßstäbliche Kopie.

Die Zeichen + und − sind Markierungen. Eine elektrische Versorgung entsteht nicht automatisch.

## LEDs und Widerstände

- **LED:** ein Bauteil mit fünf auswählbaren Farben (Rot, Gelb, Grün, Blau, Weiß). Die Farbe wird in den Eigenschaften geändert, beim Duplizieren übernommen und in der Projektdatei gespeichert. Anode (+) und Kathode (−) sind eindeutig beschriftet und als A/K modelliert.
- **Widerstände:** 220 Ω (Rot, Rot, Braun, Gold) und 4,7 kΩ (Gelb, Violett, Rot, Gold), je zwei nicht polarisierte Anschlüsse. Die goldenen Toleranzringe sind eine Darstellungskonvention; die konkreten realen Bauteile wurden nicht vermessen.
- Beide Bauteile können mit Jumper-Kabeln direkt verbunden oder auf ein Breadboard gezogen werden. Liegen beide Anschlusspunkte exakt auf Kontaktlöchern desselben Breadboards, erkennt der Editor diese als gesteckt. Die Zuordnung ist in den Eigenschaften sichtbar und wird aus den gespeicherten Positionen und der Drehung erneut abgeleitet.
- Wird ein Breadboard verschoben oder gedreht, bewegen sich die aufgesteckten Bauteile mit. Beim Entfernen des Breadboards bleiben die kleinen Bauteile auf der Arbeitsfläche. Es findet keine automatische elektrische Prüfung statt, auch keine Prüfung auf mehrfach belegte Kontaktlöcher.

## Taster und Sensoren

Alle Anschlusspunkte liegen im Breadboard-Raster, sind per Hover lesbar und können auch mit Jumpern verbunden werden.

| Bauteil | Anschlüsse in Grundorientierung | Besonderheit |
| --- | --- | --- |
| Push-Button | L1, L2 links; R1, R2 rechts | Vier Beinchen über dem Mittelsteg e/f; angenommenes übliches 4-Pin-Schließer-Modell: je zwei Kontakte einer Seite intern verbunden |
| DHT11, Trägerplatine | GND, DATA, VCC (links → rechts) | Pinleiste unten; Gehäuse der DHT11-Komponente auf der Platine um 180° gedreht, nach Benutzervorgabe |
| DHT11, ohne Trägerplatine | VCC, DATA, UNUSED, GND (links → rechts) | Anschlussbeine unten; UNUSED (in der kleinen Beschriftung NC) nicht verwendet |
| DS18B20, TO-92 | GND, DQ, VDD (links → rechts) | Flache Gehäuseseite vorne, Beine unten |
| DS18B20, Edelstahlfühler | GND (schwarz), VCC (rot), DQ (gelb) | Zylindrische Hülse, schwarzer Kabelmantel und drei farbige Adern nach Benutzervorgabe; Kabellänge symbolisch verkürzt |

Für das direkte Stecken linear angeordneter Sensorpins ggf. das Bauteil um 90° drehen, so dass die Anschlüsse auf unterschiedlichen nummerierten Reihen liegen. Die aktuelle Zuordnung der physischen Pinpositionen zu Breadboard-Kontakten wird wie bei LED und Widerstand angezeigt. Die Bauteilbilder sind eigene didaktische Illustrationen, nicht nach realen Abmessungen oder Fotos vermessen. Das Tastermodell simuliert keine Schaltzustände.

Quelle zur TO-92-Pinbelegung des DS18B20: Analog Devices / Maxim Integrated, [DS18B20-Datenblatt](https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf), Pin Configuration und Pin Description. Die DHT11-Pinbelegungen stammen aus der Benutzervorgabe.

## PIR-Bewegungsmelder HC-SR501 (Version 0.92)

Didaktische Frontansicht mit grüner Leiterplatte und weißer facettierter Fresnel-Linse. Die Anschlussstifte liegen unten, im Breadboard-Raster. Mit Blick auf die Linsenseite von links nach rechts: **GND, OUT, VCC**. Das [Herstellerdatenblatt von HaiWang, S. 3](https://www.datocms-assets.com/28969/1662716328-hc-sr501.pdf) zeigt die gegenüberliegende Platinenansicht mit VCC, OUT, GND; die [AZ-Delivery-Dokumentation, S. 9](https://mysii.gorriens.net/arduino/pdf/hc-sr501_pir_sensor_eng.pdf) zeigt die Linsenseite mit den drei Anschlusslabels. Die Darstellung ist entsprechend orientiert und ist keine maßstäbliche Kopie. Die drei Anschlüsse können verkabelt oder auf das Breadboard gesteckt werden.

## NeoPixel (Version 0.92)

Die gemeinsame Bibliothekskarte **NeoPixel** enthält zwei Bauformen. Ein neu platziertes Bauteil beginnt als Streifen. In den Eigenschaften unter **Bauform** zwischen **8-LED-Streifen** und **12-LED-Ring** wählen.

| Bauform | Anschlüsse (Benutzervorgabe) |
|---|---|
| 8-LED-Streifen | Links oben → unten: VCC, DI, GND. Rechts oben → unten: VCC, DO, GND. |
| 12-LED-Ring | Unten links → rechts: VCC, DI, DO, GND. |

Die inaktiven RGB-LED-Gehäuse sind als eigene schematische Vektorgrafiken dargestellt; die Leiterplattenfarbe (dunkel) wurde als Darstellungsvariante gewählt. Der Ring hat eine transparente Mitte. Es gibt keine LED-Simulation.

Alle bestehenden Jumper bleiben beim Wechsel erhalten. DI und DO folgen den jeweiligen Datenkontakten. Die doppelten Stromkontakte VCC und GND des Streifens werden im Ring jeweils auf denselben sichtbaren Stromkontakt zusammengeführt. Beim Rückwechsel zur Streifenform landen die zuvor am rechten Stromkontakt angeschlossenen Jumper wieder rechts; neu am Ring angelegte Kabel verwenden beim Rückwechsel die linken Stromkontakte. Beide Formen und diese Anschlusszuordnungen werden in der Projektdatei gespeichert. Beim Wechsel der Form kann sich die geometrische Breadboard-Steckzuordnung ändern.

## Ultraschallsensor (Version 0.091)

Der HC-SR04 ist als vereinfachte Frontansicht mit blauer Platine und zwei Schallwandlern vorhanden. Die vier Anschlussstifte unten sind von links nach rechts VCC, TRIG, ECHO, GND (siehe [HC-SR04-Datenblatt](https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf)). Die vier Pins liegen im Breadboard-Raster. Der Sensor kann frei stehen und mit Jumpern angeschlossen oder um 90° gedreht direkt in die Steckplatine gesetzt werden. Keine Simulation.

Die erste, korrigierte Ausgabe 0.091 ersetzt damit den irrtümlich aufgenommenen HC-SR03. Projektdateien, die diesen falschen Bauteiltyp enthalten, sind in der korrigierten Ausgabe nicht ladbar; andere Projektdaten bleiben unverändert kompatibel.

## Displays (Version 0.9)

| Modul | Pinbelegung links (oben → unten) | Darstellung |
|---|---|---|
| LCD1602 · I²C | GND, VCC, SDA, SCL | Grüne Platine und leeres blaues 16×2-Zeichenfeld. 16 sichtbare Lötstellen oberhalb des Displays für das rückseitige I²C-Modul; diese sind keine zusätzlichen Anschlusspunkte. |
| OLED · 128×32 · I²C | SDA, SCK, VCC, GND | Blaue Platine, schwarzes Display (Seitenverhältnis 4:1), oranges Flexband rechts. |

Pinbelegungen und sichtbare Hardwaremerkmale nach Benutzervorgabe, Reihenfolge von oben nach unten angenommen. Didaktische Illustrationen, keine Maßzeichnung; es wird kein Displayinhalt simuliert. Die vier Pins sind wie alle anderen Anschlüsse verkabelbar.

## Widerstandsbeinchen und flexible Aderführung (Version 0.9)

Bei den Widerständen mit 220 Ω und 4,7 kΩ bleibt die individuelle, geradlinige Verlängerung wie in Version 0.8 erhalten. Bauteil auswählen und blaue gestrichelte Griffe ziehen oder unter **Anschlusslängen** je Anschluss einen Wert von 0 bis 30 zusätzlichen Rasterabständen einstellen.

Beim DS18B20-Edelstahlfühler können die drei Adern unabhängig und in alle Richtungen geführt werden:

1. Fühler auswählen. Das Anschlussende an einem gestrichelten blauen Ring frei ziehen; es rastet im Breadboard-Raster (20 Einheiten) ein.
2. Direkt an einer farbigen Ader ziehen, um einen zusätzlichen Knickpunkt im 10er-Raster zu setzen. Die kleinen runden Griffe der Knickpunkte verschieben.
3. Rechtsklick auf einen Knickpunkt entfernt ihn. Unter **Aderführung** lässt sich jede Ader einzeln auf ihre ursprüngliche Führung zurücksetzen.

Die Farben Schwarz (GND), Rot (VCC) und Gelb (DQ) sind fest zugeordnet. Am Fühler angebrachte Jumper folgen den variablen Anschlusspositionen. Die Aderführung wird relativ zum Fühler gespeichert. Seit Version 0.091 bleiben beim einzelnen Verschieben oder Drehen der Hülse alle Aderenden und Knickpunkte ortsfest; der erste Abschnitt zum Kabelmantel verändert sich. Eingesteckte Aderenden wandern beim Verschieben oder Drehen ihres Breadboards mit (auch bei nur teilweise gestecktem Fühler), der Fühlerkörper bleibt dabei am Platz. Bei einer Mehrfachauswahl können Hülse und freie Aderführung gemeinsam bewegt werden; an nicht mitbewegten Boards gesteckte Enden bleiben dort. Die Führung wird beim Einpassen, bei der Mehrfachauswahl und beim transparenten PNG-Export vollständig berücksichtigt. Die Eigenschaften zeigen pro Ader eine mögliche Steckzuordnung. Eine elektrische Simulation findet nicht statt.

Alte Projektdateien bleiben lesbar: die in Version 0.8 gespeicherten Aderverlängerungen werden in die entsprechende neue Endposition umgerechnet. Dateien ohne Ader-Eigenschaften erhalten die Standardführung.

## Mehrfachauswahl (Version 0.7)

- Auf der **freien Arbeitsfläche mit gedrückter linker Maustaste einen Rahmen ziehen**. Alle vollständig vom Rahmen umfassten Bauteile werden markiert, nicht bloß angeschnittene.
- Mit der Werkzeugleisten-Schaltfläche **Rahmen** lässt sich auch direkt über einem Breadboard oder anderen Bauteilen ein Auswahlrahmen ziehen. Nach Abschluss kehrt der Editor in den Bearbeitungsmodus zurück.
- Umschalt (Shift) + Klick fügt einzelne Bauteile zur Auswahl hinzu oder entfernt sie daraus.
- Ziehe ein beliebiges markiertes Bauteil oder verwende die Pfeiltasten, um alle markierten Bauteile gemeinsam zu verschieben. Dabei folgen auch starr gesteckte Bauteile ausgewählter Breadboards; jedes wird genau einmal bewegt. Flexible Fühleradern folgen ihren jeweiligen Steckkontakten unabhängig von der Fühlerhülse.
- Mit Entf oder „Entfernen“ alle explizit markierten Bauteile samt daran angeschlossenen Jumper-Kabeln löschen. Nicht markierte, eingesteckte Bauteile bleiben erhalten, wenn lediglich ihr Breadboard gelöscht wird.
- Sind mehrere Bauteile ausgewählt, zeigen die Eigenschaften eine Liste der Auswahl. Drehen und Duplizieren bleiben Einzelaktionen. Esc oder Klick auf die freie Fläche hebt die Auswahl auf.

## Jumper-Kabel

Die zehn Farben sind Schwarz, Braun, Rot, Orange, Gelb, Grün, Blau, Violett, Grau und Weiß. Die Stecker-Geschlechter werden bewusst nicht berücksichtigt.

1. In der Bauteilbibliothek **Verkabeln** auswählen oder direkt eine Farbe anklicken.
2. Startanschluss anklicken.
3. Optional weitere Stellen auf der Arbeitsfläche anklicken, um Knickpunkte anzulegen.
4. Zielanschluss anklicken; das Kabel wird fertiggestellt. Der Verdrahtungsmodus bleibt aktiv.
5. Mit **Verkabeln beenden** den Bearbeitungsmodus wieder aktivieren.

Mit Esc kann ein begonnenes Kabel abgebrochen werden. Ein weiteres Esc verlässt den Kabelmodus. Backspace entfernt während der Bearbeitung eines offenen Kabels dessen letzten Knickpunkt. Ein fertiges Kabel auswählen, um es über die Farbpalette (oder das Eigenschaftenfeld) umzufärben, über die sichtbaren Knickpunkt-Griffe zu justieren oder mit Entf zu löschen.

**Umstecken (Version 0.091):** Ein fertiges Kabel auswählen, dann einen der blauen Endgriffe anklicken oder die Schaltfläche **Umstecken** in den Eigenschaften verwenden. Den neuen Zielpin anklicken; alternativ Endgriff direkt auf den neuen Pin ziehen. Die andere Verbindung, Farbe, ID und vorhandene Knickpunkte bleiben erhalten. Während des Umsteckens können wie gewohnt zusätzliche Knickpunkte angelegt oder per Backspace die letzten Knickpunkte der Vorschau entfernt werden. Mit Esc oder „Verkabeln beenden“ wird die ursprüngliche Verbindung vollständig wiederhergestellt. Es wird erst beim Einstecken am Zielpin geändert; lose, noch nicht wieder eingesteckte Kabel sind kein eigener gespeicherter Zustand.

Alle Enden referenzieren Bauteilinstanz und eindeutige Pin-ID. Sie bleiben beim Drehen und Verschieben an den jeweiligen Anschlüssen befestigt. Bereits platzierte Knickpunkte bleiben ortsfest, wenn nur ein Kabelende verschoben wird. Bewegen sich beide Kabelenden gemeinsam, verschieben sich auch alle Knickpunkte um denselben Betrag. Beim Löschen eines Bauteils werden seine Kabel mit entfernt. Es gibt keine Simulation oder automatische elektrische Fehlerprüfung. Mehrere Kabel können denselben Anschluss referenzieren; die digitale Darstellung ist keine Aussage über die physische Steckbarkeit.

## Projektdateien und PNG-Export

- Der Projektname kann oben eingegeben werden.
- **Speichern** (auch Strg/Cmd + S) startet den Download einer `.heinz`-Datei. Die Datei enthält ausschließlich Projektname, Bauteilinstanzen mit Position, Drehung, eindeutigen IDs und ggf. LED-Farbe, NeoPixel-Bauform, Anschlussverlängerungen bzw. Aderführungen sowie Kabel mit Farbe, beiden Anschlüssen und Knickpunkten. Der Inhalt bleibt JSON, das Format bleibt `cps-circuit-editor`, Schema-Version 1. Projekte aus den Versionen 0.4 bis 0.92 bleiben im bisherigen Umfang kompatibel.
- **Laden** öffnet die Dateiauswahl für `.heinz`-Projektdateien. Ungültige Dateien, unbekannte Bauteile, doppelte IDs oder fehlende Anschlüsse werden abgelehnt, bevor bestehende Daten ersetzt werden. Bei ungespeicherten Änderungen wird nachgefragt.
- **Beschriftungen anzeigen** ist standardmäßig aktiviert. Wird das Häkchen entfernt, verschwinden die Komponentennamen auf der Arbeitsfläche und im PNG-Export; die Aufdrucke und Pinbeschriftungen der Bauteile bleiben sichtbar. Die Anzeigeoption ändert keine Projektdaten.
- **PNG** exportiert alle Bauteile und fertigen Kabel unabhängig von Ausschnitt und Zoom, zugeschnitten mit transparentem Rand. Raster, Hintergrund, Auswahlrahmen und Hover-Hervorhebungen fehlen im Bild. Die Rasterung erfolgt normalerweise mit doppelter Auflösung (bei außergewöhnlich großen Schaltungen begrenzt auf 8192 Pixel pro Seite und ca. 30 Megapixel).
- Begonnene oder gelöste, aber noch nicht wieder eingesteckte Kabel müssen vor dem Speichern oder Exportieren abgeschlossen oder abgebrochen werden.

Dateien werden ausschließlich im Browser verarbeitet. Es gibt keinen Upload zu einem Server. Änderungen werden nicht automatisch gespeichert; beim Verlassen der Seite wird ggf. gewarnt.

## Architektur

- `components.js`: Bauteildefinitionen, SVG-Rendering, eindeutige Pin-IDs und relative Anschlusspunkte.
- `wiring.js`: Kabelfarben, Berechnung der Pinpositionen in Weltkoordinaten, Verbindungspfade.
- `placement.js`: Steckkontaktzuordnung, Ebenenreihenfolge und gemeinsame Transformation von Breadboard und aufgesteckten Kleinteilen.
- `projects.js`: Projektformat, Serialisierung, Validierung und Dateinamen.
- `export.js`: separate SVG-Darstellung und transparente PNG-Rasterung.
- `editor.js`: Instanzen, Kabel, Arbeitsfläche, Auswahl, Interaktionen. Position und Drehung werden getrennt von der Bauteildefinition gespeichert.
- `index.html` / `style.css`: Bedienoberfläche.

Die Bibliothek kann im nächsten Schritt gezielt um weitere Unterrichtsbauteile ergänzt werden.

## Automatisierte Tests (optional)

In der Entwicklung lassen sich die Tests ohne zusätzliche Node.js-Pakete ausführen:

```sh
node tests/pinout.test.cjs
node tests/breadboards.test.cjs
node tests/wiring.test.cjs
node tests/small-parts.test.cjs
node tests/sensors-switch.test.cjs
node tests/selection.test.cjs
node tests/extensions.test.cjs
node tests/projects.test.cjs
node tests/export.test.cjs
node tests/editor-smoke.test.cjs
```

Der Smoke-Test nutzt eine kleine DOM-Nachbildung und ersetzt keinen echten Browser-Funktionstest. Zum manuellen Testen im Browser: Breadboard hinzufügen, frei verschieben, drehen, duplizieren und löschen; a–e/f–j sowie alle vier Stromschienen überfahren; Ansicht einpassen; ESP32-Pins überfahren; farbige Kabel anlegen, beide Enden per Griff oder Eigenschaft umstecken und mit Esc abbrechen, Knickpunkte ziehen, Bauteile verschieben und drehen, Kabel umfärben und löschen; LED-Farbe wechseln, LED und Widerstand in Steckkontakte setzen, Taster über dem Mittelsteg platzieren, Sensoren drehen und Pinbelegung prüfen, Breadboard drehen, Mehrfachauswahl ziehen, Gruppe verschieben und löschen, Widerstandsbeinchen einzeln verlängern, Fühleradern frei ziehen und Knickpunkte setzen/entfernen, Hülse unabhängig verschieben und drehen, teilweise gesteckte Adern beim Board-Verschieben prüfen, Ultraschallsensor und PIR auf Board und frei platzieren, NeoPixel zwischen Streifen und Ring umschalten und Jumperzuordnungen prüfen, Displays hinzufügen und Pinbelegung prüfen; Beschriftungen aus- und wieder einblenden, .heinz speichern, neu laden und PNG jeweils mit und ohne Komponentennamen exportieren. Der Export-Test prüft die SVG-Struktur und, falls das optionale Paket sharp installiert ist, den Alpha-Kanal des gerasterten PNG.
