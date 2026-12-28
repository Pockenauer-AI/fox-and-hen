import { Analytics } from './Analytics.tsx'
import { type ReactNode } from 'react'
import { useText } from './language.ts'
import { identified, publisher } from './publisher.ts'
export const consentKey = 'fox-hen.save.v1'
export function remembers() {
  try {
    return localStorage.getItem(consentKey) === 'yes'
  } catch {
    return false
  }
}
export const notices = ['privacy', 'legalNotice', 'credits'] as const
export function Storage({ active, change }: { active: boolean; change: (on: boolean) => void }) {
  const t = useText()
  return (
    <>
      <section className="stack storage">
        <h2>{t('onDevice')}</h2>
        <p>{t(active ? 'saved' : 'sessionOnly')}</p>
        <p>
          {t('savePurpose')} <a href="#privacy">{t('privacy')}</a>
        </p>
        <div className="actions">
          {!active && <button onClick={() => change(true)}>{t('optIn')}</button>}
          <button onClick={() => change(false)}>{t(active ? 'optOut' : 'eraseOld')}</button>
        </div>
      </section>
      <Analytics />
    </>
  )
}
export function Legal({
  page,
  lang,
  storage,
}: {
  page: (typeof notices)[number]
  lang: string
  storage: ReactNode
}) {
  const t = useText(),
    de = lang === 'de'
  const contact = identified ? (
    <p>
      {publisher.name}
      <br />
      {publisher.municipality}, {de ? 'Österreich' : 'Austria'}
      <br />
      <a href={'mailto:' + publisher.email}>{publisher.email}</a>
    </p>
  ) : (
    <p role="status">
      {de
        ? 'Entwurf · Angaben zur verantwortlichen Person stehen noch aus.'
        : 'Draft · Publisher and controller details awaiting confirmation.'}
    </p>
  )
  return (
    <main className="paper science disclosure" tabIndex={-1}>
      <div className="intro">
        <h1>{t(page)}</h1>
      </div>
      {page === 'legalNotice' ? (
        <section className="stack">
          <h2>
            {de
              ? 'Medieninhaber und Kontakt (§ 25 MedienG)'
              : 'Media owner and contact (§ 25 Austrian Media Act)'}
          </h2>
          {contact}
          <h2>{de ? 'Grundlegende Richtung' : 'Editorial purpose'}</h2>
          <p>
            {de
              ? 'Dieses private, nicht kommerzielle Projekt macht das Brettspiel Fox & Hen kostenlos spielbar. Es erklärt die Regeln und berichtet über eigene Untersuchungen zu Spielstrategien und mathematischen Beweisen.'
              : 'This private, noncommercial project makes Fox & Hen free to play. It explains the rules and reports on the project’s own research into strategy and mathematical proofs.'}
          </p>
          {identified && (
            <p>
              {de
                ? 'Eine Privatperson ist alleinige Medieninhaberin und Betreiberin. Es gibt keine weiteren Beteiligten. Die Person betreibt keine anderen Medienunternehmen oder Mediendienste und ist an keinen beteiligt.'
                : 'One individual owns and operates the site. There are no other participants. The owner operates no other media enterprises or services and holds no interests in them.'}
            </p>
          )}
        </section>
      ) : page === 'credits' ? (
        <section className="stack">
          <h2>Fox &amp; Hen</h2>
          <p>
            {de
              ? 'Spiel, Illustrationen, Analysen und Spieldaten stammen aus dem Projekt Fox & Hen. Der Urheber behält die Rechte an den eigenen Inhalten. Die öffentliche Bereitstellung erteilt keine allgemeine Weiterverbreitungslizenz. Die folgenden Lizenzen gelten jeweils für die genannten Komponenten.'
              : 'The game, illustrations, analysis and game data are part of the Fox & Hen project. The creator retains the rights to original work. Public availability grants no general redistribution licence. The licences below apply to the named components.'}
          </p>
          <p>React · React DOM · Scheduler · Vite · Rollup — MIT</p>
          <p>DM Sans · Fraunces — SIL Open Font License 1.1</p>
          <a href="./licences.txt">
            {de
              ? 'Urhebervermerke, Quellen und vollständige Lizenztexte'
              : 'Copyright notices, sources and full licence texts'}
          </a>
        </section>
      ) : (
        <>
          <section className="stack">
            <h2>{de ? 'Verantwortliche Person' : 'Data controller'}</h2>
            {contact}
            <p>
              {de
                ? 'Einzelspiel, Rätsel und KI laufen im Browser. Wir sammeln keine Trainingsdaten und verwenden keine Werbung oder externen Schriftarten. Geteilte Analyselinks enthalten Stellung, Regelvariante, Formatversion und gegebenenfalls Wiederholungszahlen nach dem #. Wer den Link bekommt, sieht diese Stellungen.'
                : 'Solo play, puzzles and computer decisions run in your browser. We do not collect training data or use advertising or remote fonts. Shared analysis links include the position, rules, format version and any repetition counts after the #. Anyone with the link can see these positions.'}
            </p>
          </section>
          {storage}
          <section className="stack">
            <h2>{de ? 'Private Spielräume' : 'Private rooms'}</h2>
            <p>
              {de
                ? 'Zur Durchführung der gewünschten Partie und zur Missbrauchsabwehr (berechtigte Interessen, Art. 6 Abs. 1 lit. f DSGVO) verarbeitet Cloudflare auch die IP für kurzzeitige Anfragelimits. Nur beim Online-Spiel überträgt dein Browser Züge, Status und einen zufälligen Sitznachweis an Cloudflare. Beide Spieler sehen die Partie. Einladungen enthalten nur den Raumcode. Teile ihn vertraulich. Für die ausdrücklich gewünschte Synchronisierung und Wiederverbindung speichern wir im Raum den Zugverlauf und Prüfsummen der Sitznachweise. Nach spätestens 24 Stunden ab Erstellung endet der Zugriff und die automatische Löschung wird fällig. Bei Dienstausfällen kann sie sich verzögern. Dein Browser speichert den Sitzschlüssel bis zum Verlassen oder zur Bereinigung beim nächsten Öffnen des Online-Bereichs nach Ablauf. Cloudflare beschreibt für SQLite eine Wiederherstellung aus Sicherungen der letzten 30 Tage.'
                : 'Our legitimate interests (GDPR Art. 6(1)(f)) are providing requested matches and preventing abuse. Cloudflare also uses IPs for short rate limits. Only online matches transmit moves, status and a random seat credential to Cloudflare. Both players see the match. Invitations contain the room code only. Share it privately. For requested synchronisation and reconnection the room stores moves and seat digests. Access ends and automatic removal falls due 24 hours after creation. Outages can delay cleanup. Your browser keeps the seat key until you leave or reopen Online after expiry. Cloudflare documents a 30-day recovery window for SQLite backups.'}
            </p>
            <p>
              {de
                ? 'Der Raum speichert auch die Seitenverteilung, Angebote und Ergebnisse. Das Verlassen löscht deinen lokalen Schlüssel. Für alle anderen Spielarten brauchst du keinen Raum.'
                : 'The room also stores side assignments, offers and results. Leaving deletes your local key. All other modes work without a room.'}
            </p>
          </section>
          <section className="stack">
            <h2>{de ? 'Speicherung und Widerruf' : 'Local storage and withdrawal'}</h2>
            <p>
              {de
                ? 'Das Speichern von Partien und Rätseln ist freiwillig. Der Raumzugang wird getrennt gespeichert. Erst mit Einwilligung lesen und speichern wir die lokalen Spieldaten (Art. 6 Abs. 1 lit. a DSGVO, soweit personenbezogen). Du kannst jederzeit hier oder in den Einstellungen widerrufen. Der Widerruf gilt für die Zukunft und löscht die so gespeicherten Daten. Die laufende Sitzung bleibt bis zum Neuladen erhalten. Exportierte Dateien und der Browserverlauf bleiben getrennt.'
                : 'Saving your games and puzzles is optional. Room access uses separate storage. Optional saving relies on consent (GDPR Art. 6(1)(a) where personal data is involved). Withdraw here or in Settings at any time. This stops future saving and deletes these data without affecting prior lawful processing. The current session lasts until reload. Downloads and browser history are separate.'}
            </p>
            <h2>{de ? 'Auslieferung und Sicherheit' : 'Hosting and security'}</h2>
            <p>
              {de
                ? 'Für die sichere Auslieferung verarbeitet Cloudflare mit seinen Dienstleistern IP-Adresse, Zeitpunkt, angeforderte Dateien, Browser- und Verbindungsdaten. Ohne diese Anfragen ist das Spiel nicht abrufbar. Unser berechtigtes Interesse ist der zuverlässige Betrieb und die Abwehr von Angriffen (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare kann technisch notwendige Sicherheitscookies setzen.'
                : 'Cloudflare and its service providers process IP address, time, requested files, browser and connection data to deliver the site. These requests are necessary to access it. We rely on our legitimate interest in reliable delivery and protection against attacks (GDPR Art. 6(1)(f)). Cloudflare may use essential security cookies.'}
            </p>
            <p>
              {de
                ? 'Wir führen kein eigenes Zugriffsprotokoll. Cloudflare bewahrt Daten nach betrieblichem Bedarf, Sicherheitszweck und gesetzlichen Pflichten auf. Für Pages ist uns keine einheitliche Frist bekannt. Daten können auch außerhalb des EWR verarbeitet werden, etwa in den USA. Je nach Übermittlung gelten Angemessenheitsbeschlüsse (einschließlich EU-US Data Privacy Framework) oder EU-Standardvertragsklauseln. Kopien der Garantien sind über den Kontakt oben erhältlich.'
                : 'We keep no separate access log. Cloudflare retains data according to operational needs, security purposes and legal obligations. We know of no single Pages retention period. Processing may occur outside the EEA, including the US. Depending on the transfer, safeguards include adequacy decisions (including the EU-US Data Privacy Framework) or EU standard contractual clauses. Request a copy using the contact above.'}
            </p>
            <p>
              <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare Privacy Policy</a> ·{' '}
              <a href="https://www.cloudflare.com/cloudflare-customer-dpa/">Cloudflare DPA</a>
            </p>
            <h2>{de ? 'Deine Rechte' : 'Your rights'}</h2>
            <p>
              <strong>
                {de
                  ? 'Du kannst aus Gründen deiner besonderen Situation der Verarbeitung auf Basis berechtigter Interessen widersprechen.'
                  : 'You may object on grounds relating to your particular situation to processing based on legitimate interests.'}
              </strong>
            </p>
            <p>
              {de
                ? 'Für Auskunft, Berichtigung, Löschung, Einschränkung oder Datenübertragbarkeit, soweit anwendbar, nutze den Kontakt oben. Du kannst dich bei einer Aufsichtsbehörde beschweren, etwa bei der '
                : 'For access, correction, erasure, restriction or portability where applicable, use the contact above. You can complain to a supervisory authority such as the '}
              <a href="https://dsb.gv.at/">
                {de ? 'österreichischen Datenschutzbehörde' : 'Austrian Data Protection Authority'}
              </a>
              .
            </p>
          </section>
        </>
      )}
      <a href="#play">{t('back')}</a>
    </main>
  )
}
