# RunCoach AI 3.9.0 – beta multiutente
La release mantiene il frontend React/Vite e l'OAuth Strava. La produzione deve restare sulla versione precedente finché il database e i controlli reali non sono pronti.

## Configurazione (Supabase)
1. Creare un progetto e un ruolo PostgreSQL di login **runcoach_app** con password casuale privata, senza privilegi amministrativi. Non usare il ruolo postgres per il runtime.
2. In SQL Editor eseguire il file `supabase/migrations/003_multiuser.sql`. È idempotente e non contiene password. Crea schema privato, tabella e policy RLS per atleta.
3. In Vercel > Settings > Environment Variables impostare `DATABASE_URL` come Secret, ambiente Production. Usare la URI **Shared transaction pooler**, username `runcoach_app.<project-ref>`, password del ruolo tecnico, host copiato dalla dashboard, port 6543. Il server impone TLS con verifica del certificato. Non aggiungere la URI a GitHub.
4. Verificare che siano presenti STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REDIRECT_URI, APP_ORIGIN, SESSION_SECRET. Ruotare le credenziali precedentemente condivise prima di invitare utenti. Il callback rimane https://runcoach-ai-release-20.vercel.app/api/strava/callback.
5. Gemini è disattivato: rimuovere GEMINI_API_KEY dal progetto se non serve altrove. Il coach locale usa esclusivamente le corse indipendenti; le attività Strava e le scarpe Strava sono ricaricate in memoria per l'atleta e non archiviate nel database. Non inviamo dati API a modelli AI. Le statistiche aggregate sono sulle corse indipendenti (manuali e file originali del dispositivo), mai sulle API Strava.
6. Dopo il merge in produzione, verificare /api/health (version 3.9.0; databaseConfigured true; stravaConfigured true; geminiConfigured false). Il controllo segnala presenza della configurazione, non connettività: accedere al profilo e salvare una gara per il test reale.
7. Testare con due account, in due profili browser diversi: aggiungere dati distinti, ricaricare su altro dispositivo, uscire e rientrare; controllare che ogni atleta veda soltanto i propri dati. Verificare la funzione di cancellazione con dati di prova.

## Migrazione 2.1
La vecchia app salvava dati nel browser senza un identificativo atleta verificato. Se il nome della sessione corrisponde a quello del vecchio browser e il profilo cloud è vuoto, viene offerta un'importazione esplicita, limitata a gare, attività manuali e scarpe manuali. I vecchi piani derivati da Strava/Gemini e i dati importati da Strava non vengono migrati: risincronizzare e rigenerare. Non cancellare i dati locali prima della verifica della migrazione. Le attività Strava sono visibili nella sessione; la soglia scarpe Strava modificata localmente non persiste tra sessioni. L'importazione/esportazione JSON comprende solo attività indipendenti.

## Novità 3.9.0 — Coach flessibile

- Calendario e piano: «Sposta data» su ogni seduta (anche già registrata), scegliendo una data nel periodo del piano; non è più limitato alla stessa settimana. Scambio di due sedute non sovrascrive i feedback. Le gare restano fisse e non si spostano sedute registrate nel futuro; si proteggono il recupero e lo scarico delle gare quando si pianifica in anticipo.
- «Registra allenamento» permette di dichiarare il tipo effettivo, esito, km, RPE e recupero; nei giorni di riposo si può registrare un'uscita extra senza cancellare il riposo originariamente previsto.
- «Salva e aggiorna piano» applica, quando indicato, modifiche conservative alle sedute successive entro sette giorni. Se cambia una seduta non significa che si debba riscrivere tutto il piano; nessun aumento automatico, nessun recupero forzato delle sedute perse. Dopo il periodo di recupero si rivaluta con nuovi feedback. La scheda mostra il volume prima/dopo e le sedute interessate.
- Solo dati dichiarati dall'atleta; nessuna elaborazione delle attività Strava. Storico, obiettivi e altri piani sono preservati. La nuova informazione si salva nel JSON cloud corrente, senza migrazioni SQL. 

## Correzione 3.8.2

- Rimosso il menu Paio da sostituire: il consulente funziona anche senza paia registrati e usa profilo, obiettivi e preferenze. Le scarpe Strava rimangono nel monitoraggio usura, non nell'analisi dei suggerimenti.
- Ogni modello del catalogo ha un'anteprima fotografica remota con collegamento alla fonte originale; se non carica, resta disponibile il collegamento. Le immagini non sono copiate sul server. L'autorizzazione al riuso commerciale delle foto editoriali non è verificata; per un'integrazione commerciale stabile usare un feed autorizzato.
- I piani già salvati non cambiano aggiornando il profilo.

## Novità 3.8.0 — Profilo atleta e consulente scarpe

- Account → Profilo atleta: data di nascita facoltativa, età calcolata automaticamente, altezza, peso e abitudini. Il profilo condiviso vive nel JSON cloud già esistente; nessuna migrazione SQL. I piani precedenti mantengono le impostazioni originali.
- Le mie scarpe → Consulente: cinque modelli compatibili (oppure meno se i vincoli non lo consentono), 27 modelli con fonti, fasce indicative e date di rilevazione.
- Uso automatico delle attività indipendenti solo con corse presenti in ciascuna delle ultime quattro settimane. Se manca lo storico, si usa il profilo dichiarato. Il consulente non analizza attività, scarpe o dati personali provenienti da Strava.
- Prezzi iniziali rilevati online il 22/12/2026, non offerte in tempo reale. Le schede mostrano le anteprime delle foto presso la fonte originale o le immagini del feed autorizzato.
- Feed opzionale (nessun dato atleta in uscita): impostare `SHOE_MARKET_FEED_URL` (HTTPS), `SHOE_MARKET_FEED_TOKEN` se necessario, e `SHOE_MARKET_IMAGES_AUTHORIZED=true` solo se autorizzati a visualizzare le fotografie. Il feed deve restituire JSON con `currency: "EUR"`, `checkedAt: "YYYY-MM-DD"` e `items` con `id, min, max, priceSource, imageSource, imageUrl`. Si accettano solo ID già presenti nel catalogo editoriale, date recenti e URL HTTPS; senza feed valido si usano i riferimenti editoriali. Le nuove scarpe richiedono ancora verifica e classificazione delle caratteristiche.

## Novità 3.7.0 — Strategia di gara
- Apri la strategia dalla singola scheda Gare. Non serve avere un piano di allenamento.
- Imposta tempo finale o passo medio, scegli ritmo regolare o partenza controllata. Intertempi teorici sulla distanza ufficiale (5 km, 10 km, 21,0975 km, 42,195 km); nessuna previsione di prestazione. Per trail o distanze non definite, solo indicazioni per sforzo e checklist.
- Consigli di gara e checklist, salvati con la configurazione della singola gara nell'attuale stato account. Non modifica il target del calendario o il piano. Nessun dato Strava/Gemini, nessuna migrazione SQL o variabile aggiuntiva.
- Al rilascio, verificare la scheda su iPhone e PC e il salvataggio/ricaricamento con lo stesso account.

## Novità 3.6.0 — Mobile Edition
- PWA installabile su iPhone da Safari: Condividi → Aggiungi alla schermata Home → Apri come app web (se presente) → Aggiungi. Android e desktop usano la medesima applicazione.
- Sotto 768 px: navigazione fissa a cinque destinazioni, accesso al piano libero e ai piani gara, menu di gare/scarpe/account. Allenamento di oggi in primo piano e moduli adattati al touch e alle aree sicure iOS.
- Un solo account e database, nessuna migrazione o nuova variabile. La sessione Safari può essere distinta dalla web app installata: accedere di nuovo se richiesto.
- Il service worker gestisce soltanto l'errore di rete della navigazione iniziale senza cache di API, login, attività, piani o asset. Non è previsto uso offline dei dati, notifiche push o pubblicazione App Store. La versione desktop resta disponibile sullo stesso URL.
- Test reale su iPhone: verificare accesso OAuth nel contesto installato, calendario, coach, aggiunta gara, input/date picker, importazione file e salvataggio/ricaricamento incrociato PC-iPhone prima di promuovere la bozza.

## Novità 3.5.0 — Season Planner
- Inserimento gare disaccoppiato dai piani, elenco cronologico e salto alla data dal calendario.
- Allenatore gara: prepara la prossima gara, configura un evento specifico o scegli più gare per la stagione.
- Piano stagionale indipendente: blocchi che terminano nelle gare A e alla data finale, gare B/C integrate senza sommare carichi, scarico e recupero protetti.
- Motore stagionale sperimentale per 5 km, 10 km e mezza maratona su strada. Distanza maggiore di ogni blocco come riferimento, profilo dichiarato senza presumere miglioramenti futuri; date ravvicinate incompatibili vengono escluse dalla generazione, non dal calendario.
- Un unico piano di riferimento nel calendario. Il piano stagionale salva uno snapshot degli eventi; per modificare una gara inclusa, aggiornare o eliminare il piano prima di rimuovere l'evento.
- Nessuna nuova configurazione SQL o API esterna; le altre gare e i piani salvati restano indipendenti.

## Novità 3.4.0
- Calendario giornaliero, settimanale e mensile; scheda Allenamento di oggi nella dashboard.
- Un solo piano da seguire alla volta, con altre sedute consultabili come alternative e gare con priorità facoltativa A/B/C.
- Spostamenti compatibili anche tra settimane e correzioni storiche, feedback e adattamento delle sedute successive accessibili dal calendario.
- Archivio facoltativo di record personali e riferimenti manuali recenti per il coach.
- Campi opzionali nel documento account esistente; nessuna nuova migrazione SQL. Nessun dato Strava elaborato per il coach.
- PWA, notifiche e coordinamento automatico tra programmi gara non inclusi.

## Novità 3.3.0
- Allenatore: piano libero e data finale scelta, indipendenti dalle gare.
- Allenatore gara: elenco delle competizioni con stato, progressi e apertura del singolo programma.
- Ogni gara mantiene piano, feedback, configurazione e calendario distinti; il profilo atleta dichiarato è condiviso.
- Recupero compatibile dei piani gara salvati nella 3.2.0. Nessuna nuova migrazione SQL.
- Avviso per piani sovrapposti, non da sommare; interruzioni segnalate valgono per tutti i piani.

## Novità 3.2.0
- Coach per 5K, 10K e mezza maratona su strada: profilo atleta dichiarato, ritmi prudenziali, fasi, lunghi, sedute variate, scarico, feedback e proposte di recupero.
- Giorni preferiti e lungo personalizzabile; riepilogo settimanale, ritmi, guida e passaggi teorici in gara. Esempio non salvato.
- Le indicazioni sono sperimentali e non una validazione clinica o una garanzia di prestazione. Nessuna API AI o uso dei dati Strava nei calcoli del coach. Nessuna nuova migrazione database.
- Per maratona e trail resta la logica conservativa precedente.

## Novità 3.1.2
- Passo medio di periodo espresso dal riepilogo ufficiale Strava (tempo in movimento / distanza). Non vengono aggregate le singole attività. La FC media del periodo non è fornita dal riepilogo e viene indicata come non disponibile; la FC delle singole corse rimane nei grafici.
- Periodo personalizzato con due date e applicazione esplicita, richiesta di pagina limitata a 100 attività nell'intervallo. I preset filtrano i grafici sulle attività già caricate; eventuali totali non disponibili non vengono sostituiti dall'ultima corsa. Il periodo personalizzato non dispone di totali ufficiali. Il filtro mantiene i dati Strava nella sola sessione, senza persisterli né inviarli a modelli AI.
- Le date sono inclusive nel fuso del browser; gli intervalli troppo estesi possono richiedere selezioni più brevi, senza accodare un archivio.

## Novità 3.1.1
- La dashboard mostra immediatamente le corse sincronizzate, con grafici per singola attività (distanza, passo visualizzato dalla velocità media API, FC media, dislivello). Nessuna somma, media tra attività o indice di carico è calcolato usando dati Strava.
- Riepiloghi ufficiali forniti direttamente da `GET /athletes/{id}/stats` per l'atleta della sessione: ultime quattro settimane, anno corrente e storico. La documentazione Strava specifica che questi totali includono solo attività con visibilità Tutti. Se l'endpoint non è disponibile, si mostrano i valori dell'ultima corsa e i grafici per singola attività. Dati mancanti non vengono trasformati in zero.
- I dati Strava restano in memoria e non confluiscono nel database o nel coach. La visualizzazione si limita ai valori originali API e conversioni di unità; la sezione indipendente resta opzionale. Verificare l'accesso e la compatibilità con Strava prima della distribuzione pubblica.

## Novità 3.1
- Dashboard: ultimi tre riepiloghi personali Strava, con link alla corsa originale. Se non ci sono corse indipendenti, mostra istruzioni al posto di grafici a zero.
- Importazione multipla di file FIT, TCX e GPX originali del dispositivo (o da fonte che autorizza l’uso in RunCoach, non esportazioni Strava). Conferma esplicita di provenienza; massimo 30 file alla volta, 15 MB per file, 2000 attività indipendenti totali. FIT supporta sessioni Running con riepilogo standard; GPX richiede traccia con timestamp e usa distanza GPS e tempo trascorso stimati; TCX usa riepiloghi Running dei lap. Non tutte le varianti proprietarie o attività multisport sono supportate. Il parser verifica CRC FIT, dati XML e metriche, conserva solo i riepiloghi (non i tracciati, seriali, coordinate né file originali).
- Identificativi deterministici per ridurre doppioni, filtri per fonte e salvataggio cloud dei file riepilogati nel JSON già esistente; nessuna nuova migrazione SQL. Corse indipendenti presenti anche su Strava sono mostrate separatamente e non sommate nelle statistiche.
- Le statistiche calcolate e il coach locale usano solo attività indipendenti. Nessuna FC inventata; TRIMP e fasce FC sono approssimazioni, non misure in zona o valutazioni mediche. GPX con tempo trascorso è escluso dal carico basato su FC.
- L'accesso resta via Strava. L'AI esterna non viene riattivata finché non è chiarita con Strava la compatibilità di un'app che integra entrambe le funzioni. Il pianificatore locale è personalizzato usando lo storico indipendente, non un modello generativo.


## Sicurezza e privacy
- L'identità proviene dalla sessione OAuth cifrata e non da un campo della richiesta. L'header di controllo account impedisce scritture da una scheda con identità non corrispondente alla sessione.
- Le query usano parametri e una transazione con contesto atleta locale; RLS limita SELECT/INSERT/UPDATE/DELETE alle righe del proprio atleta. La revisione impedisce sovrascritture concorrenti; in caso di conflitto ricaricare i dati dopo avere annotato le modifiche non salvate.
- Le richieste POST controllano Origin. Il ruolo non possiede la tabella e non può accedere attraverso le API pubbliche anon/authenticated.
- La cancellazione rimuove il record personale cloud e termina la sessione di RunCoach; la revoca dell'autorizzazione Strava si fa nelle impostazioni Strava.
- Prima della beta pubblica: predisporre l'informativa privacy completa con titolare e contatto effettivo, verificare obblighi Strava (inclusa gestione revoche esterne e cancellazioni, policy su visualizzazione, branding e limiti), configurare la gestione di eventi di deautorizzazione e confermare con Strava la compatibilità del prodotto. Non dichiarare conformità senza questa verifica. Non introdurre AI con dati Strava.
- Strava conserva la capacità e approvazione nel suo pannello: non aggiungere utenti oltre la capacità autorizzata.

## Test e sviluppo
```sh
npm ci
npm test
npm run build
```
I test HTTP usano due account simulati e il test PostgreSQL via PGlite verifica la policy RLS e la concorrenza. Nessun test necessita credenziali reali. Lo sviluppo locale richiede un database separato di test e variabili .env proprie. Per Windows, npm run dev; il backend Express non è destinato alla produzione. Non pubblicare la beta finché la migrazione SQL e i test reali non sono completati.

### Diagnosi connessione
Se il profilo non si carica, la 3.1.2 mostra un codice DB_* sanitizzato. DB_AUTH: password del ruolo tecnico; DB_TENANT: host e username; DB_SCHEMA/DB_PERMISSION: migrazione; DB_TLS: scaricare il certificato CA ufficiale dal progetto Supabase e configurarlo in DATABASE_CA_CERT su Vercel. Il runtime verifica sempre il certificato TLS. Non pubblicare credenziali o stringhe complete.
