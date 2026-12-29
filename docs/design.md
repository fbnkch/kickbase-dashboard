# Gestaltung von Kadercheck

Leitgedanke: Gleiches sieht überall gleich aus und sitzt an derselben Stelle. Wer eine Ansicht kennt, kennt alle.

Die Werte stehen in `:root` in `styles.css`. `tests/design.test.cjs` schlägt an, wenn ein Abstand, eine Ecke, eine Linie, eine Bedienhöhe oder eine Schriftgröße davon abweicht.

## Maße

| Token | Wert | Wofür |
|---|---|---|
| `--inset` | 20 px, bis 760 px Fensterbreite 12 px | Innenabstand jeder Fläche, linke Kante aller Inhalte |
| `--gap` | 20 px, bis 760 px 12 px | Abstand zwischen Flächen |
| `--control` | 36 px | Höhe von Buttons, Auswahlfeldern und Eingaben |
| `--row` | 64 px | Mindesthöhe einer Spielerzeile |
| `--face` | 44 px, bis 760 px 36 px | Spielerbild in Listen |

Alle übrigen Abstände kommen aus 2, 4, 8, 12, 16, 20, 24, 28, 32, 40 und 48 px. Was zusammengehört, steht 4 bis 8 px auseinander, getrennte Gruppen 16 bis 24 px.

## Schrift

Hanken Grotesk in fünf Größen. Eine sechste gibt es nicht: Reicht der Platz nicht, wird der Text kürzer oder die Spalte breiter.

| Token | Wert | Bis 760 px | Wofür |
|---|---|---|---|
| `--t1` | 13 px | 12 px | Beschriftungen, Tabellenköpfe, Nebenangaben |
| `--t2` | 15 px | 14 px | Text, Namen, Werte |
| `--t3` | 17 px | 16 px | Überschrift einer Fläche |
| `--t4` | 24 px | 20 px | Titel der Ansicht, wichtige Zahlen |
| `--t5` | 40 px | 26 px | der eine große Wert oder Name einer Ansicht |

Bis 390 px sinken `--t1` bis `--t3` auf 11, 13 und 15 px. Eigene Größen haben nur Logo, Statuszeichen und die Beschriftung im Punkteprofil.

## Icons

Alle Bedienzeichen stammen aus [Lucide](https://lucide.dev), 16 px groß, Strichstärke 1,75. Sie stehen als `<i class="ico ico-name" aria-hidden="true"></i>` im Markup, die Zeichnungen liegen gesammelt in `styles.css`. Sie nehmen die Farbe des Textes an. Pfeile aus der Schrift werden nicht verwendet. Die Lizenz liegt in `assets/icons/LICENSE-Lucide.txt`.

Statuszeichen gehören nicht zu diesem Satz und behalten ihre eigene Form.

## Ecken und Linien

- `--r` (16 px) für Flächen, Spielerkarten und Dialoge, `--rs` (10 px) für Bedienelemente, Bilder und Spielfelder, `--rx` (6 px) für Marken und die Segmente in Umschaltern, `--pill` für die Navigation und Knöpfe in Kopfzeilen. In Diagrammen 2 oder 4 px.
- Linien sind 1 px stark. `--line` trennt Zeilen und Abschnitte, `--rule` dient als Achse. Die gewählte Ansicht in der Navigation ist weiß gefüllt.
- Flächen heben sich durch Helligkeit ab, ohne Rahmen, Schatten und Farbverläufe. Nur die schwebende Kontoleiste trägt eine Linie.

## Bausteine

**Fläche.** `--panel`, Innenabstand `--inset`. Die Kopfzeile ist so hoch wie ein Bedienelement. Dadurch stehen Überschriften nebeneinanderliegender Flächen auf einer Linie.

**Liste.** Texte beginnen an der Kante der Überschrift. Trennlinien, Hover und Auswahl laufen über die ganze Flächenbreite. Nach der letzten Zeile folgt keine Linie.

**Spielerkarte.** Der eigene Kader steht als Karten: Porträt auf `--stage`, darunter Name, Verein, Wert, Kennzahlen, Form und Gegner. Ein einzelner Spieler einer Position liegt flach über die ganze Breite. Märkte und lange Listen bleiben Zeilen.

**Spielfeld.** Grün (`--turf`), damit es sich von den grauen Flächen abhebt. Spieler stehen im Kreis auf `--disc`, der Name frei darunter, ohne Kasten. Leere Plätze haben einen gestrichelten Kreis.

**Trikot.** Fotos haben immer Vorrang. Fehlt eins, steht dort ein Trikot in den zwei Vereinsfarben mit den Initialen. Die Farben liegen als `[data-club]` in `styles.css`. Die öffentliche Version enthält keine Fotos und zeigt überall Trikots.

**Zeilenaktion.** Rechts in der Zeile, 32 px hoch, immer mit Hintergrund. Ein Zeichen ohne Hintergrund liest sich wie ein Wert.

**Rating.** Eine Zahl von 1 bis 99 in den fünf Stufenfarben (`.worth` mit `.f1` bis `.f5`). Sie sieht in Kader, Transfers, Profil und Liste gleich aus. Ausgeschrieben heißen die Stufen Lohnt sich, Günstig, Fair, Teuer, Überteuert.

**Statuszeichen.** ✓ sicher, ^ wahrscheinlich, ? unsicher und × spielt nicht stehen direkt neben dem Namen und am Spielerbild auf dem Feld. Sie bleiben Zeichen und werden nicht durch Wörter ersetzt.

**Buttons.** Weiß gefüllt ist die eine Hauptaktion einer Ansicht. Alles andere liegt auf `--raised`.

**Umschalter.** 36 px hoch mit 4 px Rand und 28 px hohen Segmenten. Er wechselt die Ansicht derselben Daten. Reiter mit Unterstrich wechseln den Inhalt und bleiben beim Umschalten an ihrem Platz.

## Farbe

Grundton ist Schwarz und neutrales Grau, Farbe steht nur für Daten, Spielfeld und Vereine. Kreideweiß zeigt Auswahl und Aktion. Grün und Rot stehen nur für gut und schlecht, Bernstein für Hinweise.

Die Flächen steigen in klaren Stufen auf: `--bg`, `--strip` (Tabellenkopf), `--panel`, `--raised` (Bedienelement), `--selected`. Text hat drei Stufen: `--white` für Werte und Namen, `--sub` für Beschriftungen, `--muted` für Unwichtiges. Auf `--panel` erreicht jede Textfarbe mindestens 4,5:1, auch auf einer Tönung.

## Rangordnung

Was wichtig ist, bekommt eine Fläche. Die Regeln stehen in `signal.css`, das nach allen anderen Dateien lädt.

- **Marke.** Ein Zustand oder Wert, der auffallen soll: getönte Fläche `--good`, `--bad` oder `--open`, Schrift in der passenden Farbe, 600. Beispiele: Restzeit unter drei Stunden, eigenes Gebot, Ausfall.
- **Meldung.** Verlangt eine Reaktion: getönte Fläche, weiße Schrift, 8 px und 12 px Innenabstand.
- **Schwierigkeit.** 1 und 5 sind voll gefüllt, 2 und 4 getönt, 3 bleibt grau.
- **Zahlen.** Der entscheidende Wert einer Zeile steht in 600, die übrigen in `--sub`.
- **Geplant.** Ein geplanter Transfer trägt einen weiß gefüllten Knopf mit dem Betrag.

Marken bleiben die Ausnahme: Trägt jeder Wert eine Fläche, fällt keiner mehr auf. In schmalen Listen entfällt die Fläche, Farbe und Gewicht bleiben.

## Sprache

- So wenig Text wie möglich. Ein Knopf mit eindeutigem Bild bekommt nur das Bild, der Name steht im Hinweis (`title` und `aria-label`). Wörter bleiben, wo kein Bild eindeutig ist: „Auffüllen“, „Planen“.
- Werte statt Sätze: „Ø 1.015 Punkte, +65 zur Liga“. Erklärung und Zeitraum stehen im Hinweis.
- Kein Seitentitel, der den Reiter wiederholt. Für Vorleseprogramme bleibt er als `.sr` erhalten.
- Hinweise zeigt `tips.js` nach 350 ms, auch bei Tastaturfokus. Was man zum Entscheiden braucht, steht nie nur dort.
- Ein Button sagt, was passiert: „Rückgängig“ nimmt einen Schritt zurück, „Zurück“ wechselt die Ansicht.
- Die Schwierigkeit eines Gegners steht als `2/5` da, wo keine Erklärung daneben steht.
- Zwischen Begriffen steht Abstand oder ein Komma, kein Trennpunkt.
