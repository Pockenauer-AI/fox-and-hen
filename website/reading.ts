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
    'Fewer than nine hens or a full house ends the game immediately. Otherwise the side without a legal move loses. The third occurrence of the same pieces on the same spaces with the same side to move is a draw. Count the starting position and each complete turn. Classic D allows repetition.',
    'Weniger als neun Hennen oder ein voller Stall beenden das Spiel sofort. Sonst verliert die Seite ohne erlaubten Zug. Stehen alle Figuren zum dritten Mal gleich und ist dieselbe Seite am Zug, endet die Partie unentschieden. Die Anfangsstellung und jeder vollständige Zug zählen. Klassisch D erlaubt Wiederholungen.',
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
  domains: ['Checked regions', 'Geprüfte Bereiche'],
  longest: ['Longest fox win in turns', 'Längster Fuchssieg in Zügen'],
  roots: ['Additional local proof roots', 'Weitere lokale Beweiswurzeln'],
  inventory: [
    'These tables cover selected Classic D endgames with nine to thirteen hens. We count each position once, including whose turn it is. Reflections share a class. The game loads extra tables only as needed.',
    'Die Tabellen umfassen ausgewählte Endspiele mit neun bis dreizehn Hennen in Klassisch D. Wir zählen jede Stellung zusammen mit der Seite am Zug nur einmal. Spiegelbilder bilden eine Klasse. Weitere Tabellen lädt das Spiel bei Bedarf.',
  ],
  proofs: [
    'W12 adds 447,393,690 verified positions across 363 regions. The game checks the current history before using a winning line in Standard play. Local proofs count separately. Some positions may be unreachable from the opening.',
    'W12 ergänzt 447.393.690 geprüfte Stellungen in 363 Bereichen. Im Standardspiel prüft das Spiel die bisherige Zugfolge, bevor es einen Gewinnweg nutzt. Lokale Beweise zählen separat. Manche Stellungen sind aus der Grundstellung eventuell unerreichbar.',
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
    'The endgame tables use Classic D. Endless play is drawn there. In Standard play, a third occurrence ends the game, so earlier visits can change the best result.',
    'Die Endspieltabellen gelten für Klassisch D. Endloses Spiel ist dort remis. Im Standardspiel endet die Partie, wenn dieselbe Stellung zum dritten Mal auftritt. Frühere Stellungen können das beste Ergebnis verändern.',
  ],
  path: ['Research timeline', 'Forschungsverlauf'],
  foundation: ['The rules', 'Die Regeln'],
  foundText: [
    'An audit compared the rules engine with an independent implementation. Each position records both sets of pieces and the side to move.',
    'Eine Prüfung verglich die Spielregeln mit einer unabhängigen Umsetzung. Jede Stellung erfasst beide Figurengruppen und die Seite am Zug.',
  ],
  structure: ['The mathematics', 'Die Mathematik'],
  structureText: [
    'Some groups of hens can never leave their part of the board. That makes it possible to solve whole families of endgames. Offline, we verified 2,844,323,616 Classic D positions. The figures above cover the smaller set available during play.',
    'Manche Hennengruppen können ihren Bereich auf dem Brett nie verlassen. So lassen sich ganze Gruppen von Endspielen lösen. Offline haben wir 2.844.323.616 Stellungen für Klassisch D geprüft. Die Zahlen oben beziehen sich auf die kleinere Auswahl, die im Spiel verfügbar ist.',
  ],
  tree: ['Looking ahead', 'Vorausdenken'],
  treeText: [
    'Minimax compares replies and alpha–beta skips branches that cannot improve a choice. Proof-number search targets missing arguments. Cyclic analysis separates forced wins from strategies that can avoid defeat.',
    'Minimax vergleicht Antworten und Alpha-Beta überspringt Zweige, die eine Wahl nicht verbessern können. Beweiszahlsuche prüft gezielt offene Fälle. Die Zyklusanalyse trennt erzwungene Siege von Strategien zur Vermeidung einer Niederlage.',
  ],
  models: ['Learning to play', 'Spielen lernen'],
  modelText: [
    'In more than 400,000 training games, the foxes faced opponents that rushed for the house, set traps or tried to block both foxes. To compare two versions, we give them the same starting positions and opponents. A game still in progress at the turn limit counts as unfinished.',
    'In über 400.000 Trainingspartien trafen die Füchse auf Gegner, die zum Stall drängten, Fallen stellten oder beide Füchse einsperren wollten. Wir vergleichen zwei Versionen mit denselben Startstellungen und Gegnern. Läuft eine Partie beim Erreichen der Zuggrenze noch, bleibt sie in der Wertung offen.',
  ],
  forkExample: ['One jump or two?', 'Ein Sprung oder zwei?'],
  forkText: [
    'Eleven hens remain. The fox on E3 can take two of them, but leaving E3 lets the hens fill the house. The fox on A4 can take just one. Can you see how the foxes win after either reply?',
    'Noch elf Hennen sind auf dem Brett. Der Fuchs auf E3 kann zwei schlagen, gibt damit aber das letzte Feld im Stall frei. Der Fuchs auf A4 kann eine Henne schlagen. Siehst du, wie die Füchse nach jeder der beiden Antworten gewinnen?',
  ],
  forkLink: ['Explore the capture choices', 'Die Schlagzüge untersuchen'],
  quietExample: ['Seven moves, one win', 'Sieben Züge, ein Gewinnweg'],
  quietText: [
    'Nine hens remain. The foxes need just one capture, but neither can jump yet. Six of their seven moves let the hens hold a draw. Which move forces a win within thirteen turns?',
    'Neun Hennen sind noch im Spiel. Ein einziger Schlag würde den Füchsen reichen, aber noch kann keiner springen. Nach sechs der sieben möglichen Züge können die Hennen ein Remis halten. Welcher Zug erzwingt den Sieg in höchstens 13 Zügen?',
  ],
  quietLink: ['Find the winning move', 'Den Gewinnzug finden'],
  match: [
    'Choose a difficulty and the computer takes care of the strategy. It can risk a draw to play for a win. Hints and Analysis evaluate the position independently, so their suggestions can differ from the move you saw in a game.',
    'Du wählst die Spielstärke, der Computer übernimmt die Strategie. Er kann ein sicheres Remis riskieren, um auf Sieg zu spielen. Tipps und Analyse bewerten die Stellung unabhängig davon. Ihre Vorschläge können deshalb vom gespielten Zug abweichen.',
  ],
  questions: ['Open questions', 'Offene Fragen'],
  further: [
    'In a studied blockade with foxes on D1 and D5, the hens can avoid losing whichever side moves first. A forced win remains an open question. The computer may choose a different plan from the independently checked defense.',
    'In einer untersuchten Blockade mit Füchsen auf D1 und D5 können die Hennen eine Niederlage vermeiden, egal wer beginnt. Ob sie gewinnen können, wenn sich die Füchse optimal verteidigen, bleibt offen. Der Computer kann von der unabhängig geprüften Verteidigung abweichen.',
  ],
  tryTable: ['Explore a solved position', 'Gelöste Stellung erkunden'],
} as const
