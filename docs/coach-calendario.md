# Release 3.4.0 — calendario, priorità e prestazioni

Aggiornamento della beta approvato. Interfaccia italiana, stesso tema e navigazione, una sola nuova scheda principale.

## Esperienza

- **Dashboard:** una scheda Allenamento di oggi, collegata al calendario.
- **Calendario:** giorno, settimana (predefinita) e mese; scelta del piano da seguire; date gara e sedute; eventuali altri piani come alternative su richiesta. Una priorità A può suggerire il piano, ma non lo cambia automaticamente. Si può consultare un programma passato senza riscriverlo.
- **Gare:** priorità facoltativa A (principale), B (secondaria), C (preparazione). Nessuna nuova configurazione obbligatoria. I piani rimangono separati.
- **Sedute:** dettaglio, collegamento alla settimana del piano, feedback manuale, numero di sedute completate e confronto dei km previsti/effettivi sulle sole sedute che hanno un dato effettivo dichiarato. Spostamento di una seduta non svolta solo su un giorno di riposo compatibile nella medesima settimana di piano, senza spostare gare, aumentare il carico o aggirare il recupero.
- **Recupero:** proposta prudente già esistente sui prossimi sette giorni, accessibile dal calendario, con applicazione espressa. Le segnalazioni di interruzione rimangono valide per tutti i piani.
- **Allenatore:** sezione facoltativa e richiudibile Record e test personali (5 km, 10 km, mezza, maratona). Risultati dichiarati e confermati indipendentemente da Strava; scelta esplicita di una gara/test di 5 o 10 km negli ultimi 56 giorni quale riferimento di ritmo per piani futuri. Non modifica retroattivamente i piani salvati.

## Dati e compatibilità

`calendarPlanKey`, `races[].priority` e `performanceRecords` sono campi opzionali del documento account esistente, validati con `cleanAccountState`. Nessuna migrazione SQL aggiuntiva. Nessun prelievo/elaborazione Strava per il coach, né invio dei dati a un nuovo servizio. I record non costituiscono rilevamento automatico dei PB.

Non si tratta ancora di fusione intelligente dei programmi gara sovrapposti, ricalcolo completo del ciclo in base ai feedback, PWA o notifiche. Le prossime iterazioni potranno affrontare quei temi senza aggiungere schermate superflue.

## Verifiche

`npm test` include test di date, piani multipli, persistenza, sedute, feedback e prestazioni. `npm run build` verifica il bundle. La verifica grafica e l'accesso autenticato sul dispositivo dell'utente saranno da completare durante il collaudo della beta. L'installazione su smartphone è rinviata.
