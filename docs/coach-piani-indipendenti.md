# Release 3.3.0: Allenatore libero e Allenatore gara

## Flusso
- Allenatore: obiettivo libero, data termine scelta, impostazioni proprie e piano libero.
- Allenatore gara: lista delle gare, prossime prima e passate dopo; lo stato e il progresso sono calcolati per il singolo piano. Si possono aprire i piani già salvati anche dopo la gara.
- Gare: anagrafica delle competizioni. Aggiungere una gara genera il suo piano quando il profilo lo consente; se non è sufficiente o le impostazioni sono incomplete, la gara rimane salvata e si può configurare in seguito.
- Ogni gara mantiene piano, feedback, progresso e bozza dei propri giorni di allenamento. Il profilo atleta dichiarato è condiviso, ma i piani già generati mantengono lo snapshot originale.
- Piani con periodi sovrapposti sono proposte alternative, non un programma cumulativo. Viene mostrato un avviso per evitare di sommare le sedute. Una segnalazione di interruzione blocca generazione ed esportazione anche negli altri piani; resta possibile consultarli e modificare feedback sulle sedute passate.

## Compatibilità dati
Il JSON del database conserva le chiavi esistenti: trainingPlan e goalConfig rappresentano il piano libero; races[].plan rappresenta il piano della gara; races[].coachGoal è una nuova chiave facoltativa per la configurazione individuale. Nessuna migrazione SQL. All'apertura di un account della 3.2.0, l'eventuale ultimo piano gara memorizzato anche in trainingPlan viene recuperato nella gara corrispondente; se manca il record della gara, viene ricostruito dal piano. L'eventuale piano libero già sostituito dalle versioni precedenti non può essere ricostruito se non esiste più. La conversione avviene lato client e viene salvata alla prima modifica dell'account.

## Verifiche
80 test automatici: 74 preesistenti e 6 specifici per coesistenza dei piani, migrazione, configurazioni separate, feedback, sovrapposizioni e recupero dei record. Build di produzione riuscito. Non eseguito il collaudo visuale end-to-end con login reale: il binario Chromium locale non è disponibile. La release non richiede configurazioni nuove in Supabase, Strava o Vercel.
