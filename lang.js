// All the text of the Italian version.
const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const months = k => k === 1 ? 'un mese' : `${['due', 'tre', 'quattro', 'cinque', 'sei'][k - 2]} mesi`;
export const L = {
  locale: 'it-IT', alwaysComma: true, db: 'expenses-tracker', prefix: 'expenses.', fileName: 'GP7 Spese',
  tabs: { overview: 'Overview', expense: 'Spese', income: 'Entrate' },
  cats: { groceries: 'Supermercato', 'eating-out': 'Ristoranti e bar', home: 'Casa e bollette', transport: 'Trasporti', health: 'Salute', shopping: 'Shopping', fun: 'Svago', subscriptions: 'Abbonamenti', work: 'Lavoro', other: 'Altro', salary: 'Stipendio', freelance: 'Lavori extra', refunds: 'Rimborsi', gifts: 'Regali', 'income-other': 'Altro' },
  today: 'Oggi', yesterday: 'Ieri', prevMonth: 'Mese precedente', nextMonth: 'Mese successivo', goNow: 'Vai al mese corrente', search: 'Cerca', settings: 'Impostazioni',
  done: 'Fine', cancel: 'Annulla', undo: 'Annulla', back: 'Indietro', save: 'Salva', add: 'Aggiungi', later: 'Più tardi',
  // Overview
  income: 'Entrate', spent: 'Uscite', spentShare: p => `${p} delle entrate speso`, left: m => `Restano ${m}`, over: m => `${m} oltre le entrate`,
  barLabel: 'Quota delle entrate spesa',
  growth: 'Sul patrimonio', savedNow: 'Risparmiati questo mese', savedThen: 'Risparmiati nel mese',
  wealthBefore: 'Patrimonio prima', wealthAfter: 'Patrimonio dopo', setWealth: 'Imposta il patrimonio',
  byCategory: 'Spese per categoria', nothingSpent: m => `Nessuna spesa in ${m}.`,
  usual: 'Rispetto al solito', asUsual: 'Come al solito', usualLine: (a, b, d) => `${a} spesi${d ? ` entro il giorno ${d}` : ''}, di solito ${b}`, usually: (m, d) => `Di solito ${m}${d ? ` entro il giorno ${d}` : ''}`,
  othersSame: k => k === 1 ? "Un'altra categoria come al solito" : `Altre ${k} categorie come al solito`, others: k => k === 1 ? "Un'altra categoria" : `Altre ${k} categorie`, averageOf: m => `Media di ${m}`,
  // Trends
  trends: 'Andamento', noTrends: 'Ancora nessun dato da mostrare.', pace: 'Ritmo del mese', paceLine: (by, m) => `${by ? `entro il ${by} · ` : ''}di solito ${m}`, soFar: 'finora', wholeMonth: 'nel mese', thisMonth: 'Questo mese', forecast: 'Previsione', typical: 'Di solito',
  savedOver: 'Risparmi nel tempo', onAverage: 'al mese in media', savedIn: (m, k) => `${m} risparmiati in ${months(k)}`, lostIn: (m, k) => `${m} spesi oltre le entrate in ${months(k)}`, inProgress: 'Mese ancora in corso',
  // Money to get back
  toGetBack: 'Da riavere', backFrom: 'Da chi', received: 'Ricevuto', totalOwed: 'Totale', nobody: 'Senza nome', ofTotal: m => `su ${m}`, gotSome: m => `${m} già ricevuti`, amountGot: 'Importo ricevuto', whichIncome: 'Quale entrata è?', addRefund: 'Aggiungi ai rimborsi', gotBack: m => `Ricevuti: ${m}`, badBack: m => `Inserisci un importo da riavere fino a ${m}.`,
  // Projects
  projects: 'Progetti', newOne: 'Nuovo', edit: 'Modifica', trips: 'Viaggi', otherProjects: 'Altri progetti', trip: 'Viaggio', project: 'Progetto', kindOfProject: 'Tipo', noProjects: 'Ancora nessun progetto.', tripName: 'Lisbona', projectName: 'NAS', planned: 'Importo previsto', choose: 'Scegli le spese', removeProject: 'Elimina progetto', projectRemoved: 'Progetto eliminato, le spese restano',
  inDays: k => k === 1 ? 'domani' : `tra ${k} giorni`, underway: 'in corso', since: m => `Da ${m}`, aDay: m => `${m} al giorno`, ofPlan: m => `su ${m} previsti`, leftPlan: m => `restano ${m}`, overPlan: m => `${m} in più`,
  byDay: 'Giorno per giorno', byWeek: 'Settimana per settimana', byYear: 'Anno per anno', before: 'Prima', after: 'Dopo', whereWent: 'Per categoria', biggestFirst: 'Dalla più cara',
  noLimit: 'Facoltativo', selected: k => n(k, 'selezionata', 'selezionate'), inThis: 'Già nel progetto', alreadyIn: name => `Già in ${name}`, showMore: 'Mostra altre', nothingHere: 'Nessun risultato.',
  // Year in review
  yourYear: y => `Il tuo ${y}`, yearTitle: 'Il tuo anno', soFarYear: y => `${y} finora`, prevYear: 'Anno precedente', nextYear: 'Anno successivo', monthsOf: k => `${n(k, 'mese', 'mesi')} su 12`, savedYear: 'Risparmiati', earned: 'Entrate', spentYear: 'Uscite', byMonth: 'Mese per mese', best: 'Migliore', worst: 'Più difficile', topCats: 'Categorie principali', mostVisited: 'I più visitati', times: k => n(k, 'volta', 'volte'), biggest: 'Spesa più grande', perDay: 'Media al giorno',
  // Total savings
  wealth: 'Patrimonio', wealthTitle: 'Patrimonio iniziale', wealthMonth: "All'inizio di", wealthRemove: 'Rimuovi patrimonio', notSet: 'Non impostato', wealthSaved: 'Patrimonio salvato',
  // Entries
  kinds: {
    expense: { count: k => n(k, 'spesa', 'spese'), empty: m => `Nessuna spesa in ${m}.`, none: 'Nessuna spesa trovata.', new: 'Nuova spesa', edit: 'Modifica spesa', remove: 'Elimina spesa', removed: 'Spesa eliminata', addLabel: 'Aggiungi spesa', cats: 'Categorie delle spese', type: 'Uscita' },
    income: { count: k => n(k, 'entrata', 'entrate'), empty: m => `Nessuna entrata in ${m}.`, none: 'Nessuna entrata trovata.', new: 'Nuova entrata', edit: 'Modifica entrata', remove: 'Elimina entrata', removed: 'Entrata eliminata', addLabel: 'Aggiungi entrata', cats: 'Categorie delle entrate', type: 'Entrata' },
  },
  amount: 'Importo', category: 'Categoria', note: 'Nota', optional: 'Facoltativa', date: 'Data', badAmount: a => `Inserisci un importo maggiore di zero, ad esempio ${a}.`, badDate: 'Scegli una data.',
  saved: 'Modifiche salvate', added: m => `Aggiunta: ${m}`, saveFailed: 'Salvataggio non riuscito. Non è cambiato nulla: riprova.', undoFailed: 'Impossibile annullare.',
  // Subscriptions
  subs: 'Abbonamenti', perMonth: 'Ogni mese', perYear: 'Ogni anno', often: 'Frequenza', monthly: 'Mensile', yearly: 'Annuale', renewal: 'Prossimo rinnovo', addSub: 'Aggiungi abbonamento', newSub: 'Nuovo abbonamento', editSub: 'Modifica abbonamento', stopSub: 'Interrompi abbonamento', subStopped: 'Abbonamento interrotto', payDay: d => `Il giorno ${d}`, startsIn: m => `da ${m}`, dayOfMonth: 'Giorno del mese', startMonth: 'A partire da',
  // Bank movements
  interest: 'Interessi Revolut', ownTransfer: 'Tra i tuoi conti', otherCoin: k => `${k} in un'altra valuta`, odd: k => `${k} da controllare: non tornano col saldo`,
  bankTitle: 'Importa movimenti', importN: k => k ? `Importa ${k}` : 'Importa', imported: k => `Importati: ${k}`, already: (name, m) => `Già presente: ${name} · ${m}`, skippedBefore: "Escluso l'ultima volta",
  known: k => `${k} già importati`, pending: k => `${k} non ancora contabilizzati`, unreadable: k => `${k} illeggibili`, nothingNew: k => k ? `Niente di nuovo: ${k} già importati` : 'Nessun movimento in questo file.',
  notBank: 'Questo file non è una lista movimenti di Isybank né un estratto conto Revolut.', bankFailed: 'Importazione non riuscita.',
  // Categories
  addCat: 'Aggiungi categoria', newCat: 'Nuova categoria', editCat: 'Modifica categoria', name: 'Nome', icon: 'Icona', catName: 'Nome della categoria', noName: 'Inserisci un nome.', nameTaken: 'Esiste già una categoria con questo nome.', removeCat: 'Rimuovi categoria', moveAndRemove: (what, to) => `Sposta ${what} in ${to} e rimuovi`,
  // Data
  data: 'I tuoi dati', backup: 'Fai un backup…', restore: 'Ripristina un backup…', currency: 'Valuta',
  dataNote: (k, last) => `${n(k, 'voce', 'voci')} · ${last ? `Ultimo backup: ${last}` : 'Nessun backup'}`,
  backupNow: 'Fai backup', backupTitle: 'Fai un backup dei tuoi dati', lastBackup: d => `Ultimo backup: ${d}`, backupDone: 'Backup creato', backupFailed: 'Impossibile creare il backup.',
  restored: (a, u, s) => `Backup ripristinato. Aggiunte: ${a}, aggiornate: ${u}` + (s ? `, illeggibili: ${s}` : ''), restoreFailed: 'Ripristino non riuscito. Non è cambiato nulla.', notBackup: 'Questo file non è un backup di GP7 - Spese.', newerBackup: "Questo backup viene da una versione più recente dell'app. Prima aggiorna l'app.",
  // Backup sheet
  backupSheet: 'Backup', create: 'Crea', importBtn: 'Importa un backup', period: 'Periodo', from: 'Dal', to: 'Al', last3: 'Ultimi 3 mesi', thisYear: "Quest'anno", all: 'Tutto', found: (k, inc, out) => `${n(k, 'voce', 'voci')} · Entrate ${inc} · Uscite ${out}`, badPeriod: 'La data finale viene prima di quella iniziale.', emptyPeriod: 'Nessuna voce in questo periodo.',
  openFailed: "Impossibile aprire i tuoi dati. Chiudi del tutto l'app e riaprila. Può succedere anche con la navigazione privata.",
};
