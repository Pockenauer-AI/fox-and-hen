export const reading = {
  advance: ['Your first move', 'Dein erster Zug'],
  advanceTask: [
    'Select the hen on A4, then move it one step forward to A3.',
    'Wähle die Henne auf A4 und ziehe sie einen Schritt vorwärts nach A3.',
  ],
  advanceWhy: [
    'The line connects A4 to an empty space closer to the top. Hens may also step sideways.',
    'Die Linie führt von A4 zu einem freien Feld weiter oben. Hennen dürfen auch seitwärts ziehen.',
  ],
  direction: ['Spot the forbidden step', 'Erkenne den verbotenen Zug'],
  directionTask: [
    'Try to move the hen from A4 to A5. See why it has to stay put.',
    'Versuche, die Henne von A4 nach A5 zu ziehen. Warum muss sie dort stehen bleiben?',
  ],
  directionWhy: [
    'A5 is behind the hen. Hens cannot retreat, even along a line. The board stays unchanged.',
    'A5 liegt hinter der Henne. Hennen dürfen auch entlang einer Linie nicht zurückziehen. Das Brett bleibt unverändert.',
  ],
  roam: ['A free fox', 'Ein freier Fuchs'],
  roamTask: ['Move the fox from C7 to D7.', 'Ziehe den Fuchs von C7 nach D7.'],
  roamWhy: [
    'There is no capture. Either fox can step along a line in any direction to an empty space.',
    'Es gibt keinen Schlag. Jeder Fuchs darf entlang einer Linie in jede Richtung auf ein freies Feld ziehen.',
  ],
  priority: ['A jump comes first', 'Schlagen geht vor'],
  priorityTask: [
    'Jump from C3 over B3 to A3. Look for the dashed ring.',
    'Springe von C3 über B3 nach A3. Achte auf den gestrichelten Ring.',
  ],
  priorityWhy: [
    'A jump was available. Neither fox was allowed a quiet step, and the hen on B3 was removed.',
    'Ein Sprung war möglich. Kein Fuchs durfte einfach ziehen. Die Henne auf B3 wurde entfernt.',
  ],
  chain: ['Follow the same fox', 'Mit demselben Fuchs weiter'],
  chainTask: [
    'Jump from C1 to E1, then to C3 with the same fox.',
    'Springe von C1 nach E1 und mit demselben Fuchs weiter nach C3.',
  ],
  chainWhy: [
    'In one turn the fox takes the hen on D1, then the one on D2. Keep jumping with that fox until no jump remains or the game ends. If several jumps are possible, you choose.',
    'Der Fuchs schlägt in einem Zug zuerst auf D1, dann auf D2. Springe mit ihm weiter, bis kein Sprung mehr möglich oder das Spiel vorbei ist. Bei mehreren Sprüngen hast du die Wahl.',
  ],
  material: ['Nine becomes eight', 'Aus neun werden acht'],
  materialTask: [
    'Capture the hen on D1 by jumping from C1 to E1.',
    'Schlage die Henne auf D1 durch einen Sprung von C1 nach E1.',
  ],
  materialWhy: [
    'Eight hens cannot fill nine spaces. The foxes win immediately, even if another jump could follow.',
    'Acht Hennen können neun Felder nicht füllen. Die Füchse gewinnen sofort, selbst wenn ein weiterer Sprung möglich wäre.',
  ],
  finishHouse: ['Fill the house', 'Fülle den Stall'],
  finishTask: [
    'Move the last hen from D4 to D3 to fill the house.',
    'Ziehe die letzte Henne von D4 nach D3, um den Stall zu füllen.',
  ],
  finishWhy: [
    'The hens occupy all nine red spaces. They win immediately.',
    'Die Hennen besetzen alle neun roten Felder. Sie gewinnen sofort.',
  ],
  block: ['Close the last escape', 'Den letzten Ausweg schließen'],
  blockTask: [
    'Move the hen from E4 to E3. Check both foxes’ exits.',
    'Ziehe die Henne von E4 nach E3. Prüfe die Auswege beider Füchse.',
  ],
  blockWhy: [
    'Neither fox has a step or a jump. A side that cannot move loses, even with spaces left in the house.',
    'Kein Fuchs kann ziehen oder springen. Wer nicht ziehen kann, verliert, auch bei freien Feldern im Stall.',
  ],
  lesson: ['Lesson {0} of 8', 'Lektion {0} von 8'],
  startLesson: ['Try the tutorial', 'Anleitung starten'],
  continueLesson: ['Continue tutorial', 'Weiterlernen'],
  nextLesson: ['Next lesson', 'Nächste Lektion'],
  resetLesson: ['Try again', 'Neu beginnen'],
  skipLesson: ['Skip', 'Überspringen'],
  chooseLesson: ['Choose lesson', 'Lektion wählen'],
  good: ['Well played!', 'Gut gemacht!'],
  otherMove: [
    'That move is legal. Try the route in the exercise.',
    'Dieser Zug ist erlaubt. Versuche den Weg aus der Aufgabe.',
  ],
  miss: [
    'Try the indicated piece and check the connecting lines.',
    'Versuche es mit der genannten Figur und prüfe die Linien.',
  ],
  firstGame: ['Play a beginner game', 'Einsteigerpartie spielen'],
  allDone: ['End of the tutorial', 'Ende der Anleitung'],
  how: ['How to play', 'So wird gespielt'],
  object: ['Twenty hens, two foxes', 'Zwanzig Hennen, zwei Füchse'],
  objectText: [
    'Hens move first. Take turns moving one piece along the lines. The nine red spaces form the henhouse.',
    'Die Hennen beginnen. Zieht abwechselnd eine Figur entlang der Linien. Die neun roten Felder bilden den Hühnerstall.',
  ],
  ruleHen: [
    'Fill the henhouse or trap both foxes. Move one step forward or sideways to a free space. Follow a diagonal only where a line connects the spaces. Hens never jump.',
    'Fülle den Stall oder sperre beide Füchse ein. Ziehe einen Schritt vorwärts oder seitwärts auf ein freies Feld. Diagonal geht es nur entlang einer Linie. Hennen springen nie.',
  ],
  ruleFox: [
    'Reduce the flock to eight or block all hens. Step in any direction. If either fox can jump over a hen to an empty space in a straight line, a capture is compulsory.',
    'Reduziere die Schar auf acht oder blockiere alle Hennen. Ziehe in jede Richtung. Kann einer der Füchse gerade über eine Henne auf ein freies Feld springen, muss geschlagen werden.',
  ],
  chains: [
    'Remove each jumped hen immediately. Keep jumping with that fox until it cannot capture again or the game ends. This counts as one turn.',
    'Entferne jede übersprungene Henne sofort. Springe mit diesem Fuchs weiter, bis kein Schlag mehr möglich oder das Spiel vorbei ist. Alles zählt als ein Zug.',
  ],
  endRule: [
    'Fewer than nine hens or a full house ends the game immediately. Otherwise the side without a legal move loses. Endless play is a draw. Repeating a position a finite number of times does not end a standard game.',
    'Weniger als neun Hennen oder ein voller Stall beenden das Spiel sofort. Sonst verliert die Seite ohne erlaubten Zug. Endloses Spiel ist remis. Eine endliche Anzahl von Wiederholungen beendet die Standardpartie nicht.',
  ],
  tactics: ['Ideas to try', 'Strategietipps'],
  guideHen: [
    'Advance in groups. Check whether a fox could land behind a leading hen. A sideways step may keep two entrances open or close a fox escape. Before sacrificing a hen, count the whole jump sequence.',
    'Rücke in Gruppen vor. Prüfe, ob ein Fuchs hinter einer vorgerückten Henne landen könnte. Ein Seitenschritt kann zwei Eingänge offen halten oder einen Fluchtweg schließen. Zähle vor einem Opfer die ganze Sprungfolge.',
  ],
  guideFox: [
    'Keep an exit for each fox. Use one to intercept and the other to guard a route. Compare where every compulsory sequence ends. A tempting jump may leave both foxes trapped. With nine hens left, one capture wins.',
    'Halte für jeden Fuchs einen Ausweg frei. Lass einen Fuchs Hennen abfangen und sichere mit dem anderen einen Weg. Vergleiche die Endfelder aller Pflichtfolgen. Ein verlockender Sprung kann beide Füchse einsperren. Bei neun Hennen genügt ein Schlag.',
  ],
  invariant: ['A proven formation', 'Eine bewiesene Formation'],
  topRow: [
    'Under standard rules, once hens fill C1, D1 and E1 they stay protected. No step out or straight jump through them is possible. This alone does not ensure a win.',
    'Unter Standardregeln bleiben Hennen auf C1, D1 und E1 geschützt, sobald alle drei Felder besetzt sind. Weder ein Wegziehen noch ein Überspringen ist möglich. Das allein sichert keinen Sieg.',
  ],
  science: ['The science behind Fox & Hen', 'Die Forschung hinter Fox & Hen'],
  question: ['With perfect play, who wins?', 'Wer gewinnt bei perfektem Spiel?'],
  open: ['Still unknown', 'Noch offen'],
  about: [
    'Two hunters can jump. Twenty hens can form a wall. Because the sides move and win in different ways, even this small board poses a difficult question. We are building a strong player that uses mathematical proofs wherever they exist.',
    'Zwei Jäger können springen. Zwanzig Hennen können eine Mauer bilden. Unterschiedliche Züge und Ziele machen selbst dieses kleine Brett zu einer kniffligen Aufgabe. Wir entwickeln ein starkes Spielprogramm, das mathematische Beweise nutzt, wo sie vorliegen.',
  ],
  endgames: ['Solved endgames', 'Gelöste Endspiele'],
  raw: ['Positions solved exactly', 'Exakt gelöste Stellungen'],
  canonical: ['Classes after reflection', 'Klassen nach Spiegelung'],
  draws: ['Proven draws', 'Bewiesene Remis'],
  domains: ['Complete domains', 'Vollständige Bereiche'],
  longest: ['Longest fox win in turns', 'Längster Fuchssieg in Zügen'],
  roots: ['Additional local proof roots', 'Weitere lokale Beweiswurzeln'],
  inventory: [
    'A tablebase lists the best outcome for every position in a defined set. Here the sets cover selected arrangements of nine or ten hens under standard rules. Reflections count as one class. The draw count uses both orientations.',
    'Eine Endspieldatenbank enthält das beste Ergebnis für jede Stellung eines festgelegten Bereichs. Hier geht es um bestimmte Anordnungen von neun oder zehn Hennen unter Standardregeln. Spiegelbilder bilden eine Klasse. Die Remiszahl zählt beide Ausrichtungen.',
  ],
  proofs: [
    'Independent checkers reconstruct legal replies and check the evidence before release. Local proofs cover individual positions separately. A position can satisfy the board rules without being reachable from the opening.',
    'Unabhängige Prüfprogramme rekonstruieren die erlaubten Antworten und prüfen die Belege vor der Freigabe. Lokale Beweise behandeln einzelne Stellungen separat. Eine gültige Brettstellung muss aus der Grundstellung nicht erreichbar sein.',
  ],
  perfect: [
    'Perfect play secures the best achievable result against any defence. When a win is forced, its distance assumes the winner finishes as quickly as possible and the defender delays as long as possible.',
    'Perfektes Spiel sichert das bestmögliche Ergebnis gegen jede Verteidigung. Bei einem erzwungenen Sieg zählt die kürzeste Dauer gegen die längstmögliche Verteidigung.',
  ],
  openText: [
    'From the standard opening, hens cannot force a win within 12 turns. Foxes cannot force one within 33. A turn is one side’s whole move. These bounds leave longer strategies open. Neither side has a proven win or even a proven way to avoid losing.',
    'Aus der Grundstellung können Hennen in 12 Zügen keinen Sieg erzwingen, Füchse in 33 Zügen ebenfalls nicht. Ein Zug umfasst den ganzen Spielzug einer Seite. Längere Strategien bleiben offen. Für keine Seite ist ein Sieg oder auch nur ein sicherer Weg zur Vermeidung einer Niederlage bewiesen.',
  ],
  drawText: [
    'A game that continues forever is drawn. A repeated position can still have an exit. Seeing it several times proves nothing about the final outcome.',
    'Eine unendliche Partie ist remis. Aus einer wiederholten Stellung kann es noch einen Ausweg geben. Mehrmaliges Auftreten beweist nichts über das Endergebnis.',
  ],
  path: ['Research timeline', 'Forschungsverlauf'],
  foundation: ['The rules', 'Die Regeln'],
  foundText: [
    'An audit compared the rules engine with an independent implementation. Each position records both sets of pieces and the side to move.',
    'Eine Prüfung verglich die Spielregeln mit einer unabhängigen Umsetzung. Jede Stellung erfasst beide Figurengruppen und die Seite am Zug.',
  ],
  structure: ['The mathematics', 'Die Mathematik'],
  structureText: [
    'Bounds on the number of positions and permanent formations helped isolate endgames. Certificates let a separate program check the results.',
    'Schranken für die Zahl der Stellungen und dauerhafte Formationen halfen beim Abgrenzen von Endspielen. Ein eigenes Programm prüft die Ergebnisse mit Zertifikaten.',
  ],
  tree: ['Looking ahead', 'Vorausdenken'],
  treeText: [
    'Minimax compares replies and alpha–beta skips branches that cannot improve a choice. Proof-number search targets missing arguments. Cyclic analysis separates forced wins from strategies that can avoid defeat.',
    'Minimax vergleicht Antworten und Alpha-Beta überspringt Zweige, die eine Wahl nicht verbessern können. Beweiszahlsuche prüft gezielt offene Fälle. Die Zyklusanalyse trennt erzwungene Siege von Strategien zur Vermeidung einer Niederlage.',
  ],
  models: ['Learning to play', 'Spielen lernen'],
  modelText: [
    'H5 learned from examples. H6 explored neural evaluation and converting advantages into wins. H7 used self-play and reinforcement learning to prioritize moves. A search estimate or opening book suggestion cannot certify a win.',
    'H5 lernte aus Beispielen. H6 untersuchte neuronale Bewertung und die Verwertung von Vorteilen. H7 nutzte Selbstspiel und bestärkendes Lernen zur Zugauswahl. Weder eine Schätzung noch ein Buchzug beweist einen Sieg.',
  ],
  match: [
    'In paired 500 ms games, H7 move ordering with H4 evaluation scored 55.73% against classic H4. The primary score tests passed. Limits on unfinished games, conversion and results by side were missed. Classic remains the reference. Strength against humans is untested.',
    'In gepaarten Partien mit 500 ms pro Zug erzielte die H7-Zugsortierung mit H4-Bewertung 55,73 % der Punkte gegen klassisches H4. Die Hauptkriterien waren erfüllt. Vorgaben zu offenen Partien, Verwertung und Ergebnissen je Seite wurden verfehlt. Klassisch bleibt die Referenz. Die Stärke gegen Menschen ist ungeprüft.',
  ],
  questions: ['Open questions', 'Offene Fragen'],
  further: [
    'Can better hen strategies change long games? Can the engine reliably turn distant advantages into wins? Solving the opening, testing against people and certifying perfect play everywhere remain future work.',
    'Können bessere Strategien der Hennen lange Partien verändern? Kann das Programm langfristige Vorteile zuverlässig verwerten? Die Lösung der Eröffnung, Tests gegen Menschen und der Nachweis perfekten Spiels in jeder Stellung bleiben offen.',
  ],
  tryTable: ['Explore a solved position', 'Gelöste Stellung erkunden'],
} as const
