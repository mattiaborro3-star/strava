# RunCoach AI – Strava Sync 2.1.1 (Vercel)
 
Release 2.1.1: calendario fine preparazione con durata calcolata automaticamente, sincronizzazione scarpe dalle corse Strava e piano gara automatico. Inoltre: diagnosi sicura degli errori OAuth, rimozione degli spazi esterni dal Client Secret, interfaccia invariata, API con percorsi espliciti, configurazione Vercel inclusa, gestione più chiara degli errori HTTP e test OAuth con Strava simulato. Il backend è nella cartella `api/`, al livello di `package.json`, e condivide il codice in `server/`. Vercel deve compilare il **progetto sorgente**, non la sola cartella `dist`.

## Pubblicazione su Vercel

1. Collega il repository GitHub al progetto Vercel (Settings → Git). Se è già collegato, usa il branch di produzione `main`.
2. Settings → Build and Deployment: Framework Preset **Vite**, Root Directory **.** (radice del repository), Build Command **npm run build**, Output Directory **dist**, Node.js **24.x**. Il file `vercel.json` imposta framework e build.
3. In Settings → Environment Variables, ambiente Production:

| Variabile | Valore |
|---|---|
| STRAVA_CLIENT_ID | Client ID dell'app Strava |
| STRAVA_CLIENT_SECRET | Nuovo Client Secret (non inserirlo in GitHub) |
| STRAVA_REDIRECT_URI | https://runcoach-ai-release-20.vercel.app/api/strava/callback |
| APP_ORIGIN | https://runcoach-ai-release-20.vercel.app |
| SESSION_SECRET | Valore casuale privato di almeno 32 caratteri |
| GEMINI_API_KEY | Facoltativa; chiave Gemini server-side |

Se l'URL Production effettivo è diverso, sostituiscilo in APP_ORIGIN e STRAVA_REDIRECT_URI.
Se una credenziale è stata condivisa, rigenerala prima del deploy. Per creare un nuovo SESSION_SECRET:

    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

4. Su https://www.strava.com/settings/api imposta Website sull'indirizzo HTTPS del sito e Authorization Callback Domain sul suo hostname (senza https, slash o percorsi).
5. Distribuisci un deployment di produzione dal **nuovo commit**; un Redeploy di un commit precedente non include questa release. Dopo aver modificato le variabili, esegui un nuovo deployment.
6. Apri https://runcoach-ai-release-20.vercel.app/api/health. Atteso (se tutte le variabili Strava sono valide):

    {"ok":true,"version":"2.1.1","stravaConfigured":true,"missing":[],"invalid":[],"geminiConfigured":false,"platform":"vercel"}

   Se `stravaConfigured` è false, le liste `missing` e `invalid` indicano le variabili da correggere, senza mostrarne il valore. Se è 404, controlla il commit di produzione, la Root Directory e l'elenco Functions del deployment.
7. Apri l'app sul dominio di produzione e premi **Connetti Strava**.

## Avvio locale (Windows)

Richiede Node.js 24 LTS. Apri CMD direttamente nella cartella contenente package.json:

    npm ci
    copy .env.example .env
    npm run dev

Per collegarti a Strava in locale, modifica .env con APP_ORIGIN=http://localhost:5173 e STRAVA_REDIRECT_URI=http://localhost:8787/api/strava/callback. Strava deve avere il dominio callback compatibile. Lo sviluppo locale usa ancora il server Express in server/index.js, con proxy Vite. Non usare il server di sviluppo per produzione.

## Verifiche

    npm test
    npm run build

I test HTTP avviano le funzioni esplicite localmente, utilizzano iron-session e simulano i server Strava/Gemini. Non eseguono login esterni e non richiedono credenziali reali. Il deploy Vercel e il login OAuth reale devono essere verificati separatamente.

## Sicurezza e limiti

- Client Secret e GEMINI_API_KEY restano nelle variabili server-side, mai nel repository o in variabili VITE_*. Il cookie OAuth è cifrato, HttpOnly e Secure, e ha durata di 30 giorni.
- Il callback controlla lo state (scadenza 15 minuti) e i permessi di lettura delle attività. Il rinnovo token viene salvato nella sessione.
- L'Allenatore AI online richiede una sessione Strava per non lasciare accesso anonimo alla chiave Gemini; per l'utilizzo da parte di più utenti occorrono anche quote e limiti per utente. Il modello Gemini è quello configurato dalla release precedente: la disponibilità effettiva non è verificata dai test.
- La sincronizzazione importa fino a 100 attività recenti; filtra le corse/TrailRun nel frontend. Al primo sync vengono rimosse le corse dimostrative, mentre importazioni e inserimenti manuali restano salvati.
- Gare, scarpe, attività e piani restano nel localStorage del browser: non sono sincronizzati su più dispositivi e non sono separati per account. Non utilizzare lo stesso browser/profilo con account diversi se vuoi tenere i dati separati.
- Le soglie delle scarpe e gli allenamenti sono indicativi; non costituiscono valutazioni mediche.

## Scarpe da Strava e gare automatiche

- Il sincronizzatore delle attività usa anche gli identificativi delle scarpe delle corse (Run, TrailRun, VirtualRun); il server richiede ogni paio una sola volta tramite l'API Gear di Strava. Il totale dei km restituito da Strava comprende lo storico del paio, non solo le ultime 100 attività. In caso di errore, il sync delle corse prosegue: la scarpa mostra un totale parziale oppure l'ultimo totale disponibile, indicati chiaramente.
- Le scarpe Strava sono identificate per ID, non per modello. I paia manuali rimangono separati; le corse locali associate a una scarpa Strava sono conteggiate a parte. Se la stessa corsa è registrata manualmente e poi sincronizzata da Strava, rimuovere la copia manuale per evitare doppi conteggi. La soglia iniziale di 700 km è una stima generica modificabile, non una durata verificata per modello.
- Salvare una gara apre immediatamente un piano automatico per ogni giorno fino alla data della competizione. Il generatore locale usa lo storico recente effettivo, rest e tapering prudente; funziona senza chiave Gemini, non invia dati a Gemini e non stima tempi gara non verificabili. Ogni gara conserva il proprio piano, aggiornabile manualmente. Il piano libero Gemini esistente resta separato.
- Date del piano automatico ed esportazione ICS coincidono con le date effettive. Non è un piano clinico o un programma di progressione specialistico; non garantisce preparazione o risultato.
