# Laboratorio coach – release beta 3.2.0
Il codice è una release beta sperimentale, non un modello fisiologico validato. Non usare dati API Strava, dati derivati da essi, token o modelli generativi come input al coach. Il profilo è dichiarato dall'atleta; il feedback è facoltativo e dichiarato direttamente.

## Logiche in sperimentazione
- Valutazione separata di base settimanale, frequenza, lungo abituale e velocità. Un atleta veloce non è necessariamente pronto a un grande volume.
- Progressione limitata alla base, alleggerimenti periodici, una seduta di qualità al massimo per settimana nel caso ordinario a tre uscite. Non esiste una percentuale di crescita universalmente sicura; i fattori del codice sono euristiche da validare e da correggere in funzione del recupero.
- Sedute frazionate con riscaldamento, lavoro, recuperi e defaticamento dentro la distanza totale.
- Riferimenti di passo: RPE e conversazione hanno precedenza. Solo un test/gara recente dichiarato come tale abilita un'equivalenza di prestazione, usando T2=T1*(D2/D1)^1.07. Le fasce di passo sono euristiche ampie, non soglie misurate; ritmi gara e tempo non sono garantiti. I normali allenamenti non equivalgono a prestazioni massimali.
- Feedback sulla seduta: esito, RPE, recupero, distanza effettiva facoltativa. Una o più difficoltà inducono cautela o una proposta per ridurre i successivi 7 giorni. Un'interruzione segnalata non deve essere interpretata come risolta con il passare del tempo. Il coach non diagnostica né autorizza il ritorno alla corsa. Nessuna modifica senza conferma e nessun aumento extra automatico per feedback positivi.
- Le settimane successive all'adattamento restano indicative; da sviluppare una revisione progressiva dell'intero calendario ; i giorni preferiti e il giorno del lungo sono ora disponibili.
- Prima metà maratona / 5-10 km su strada soltanto. Maratona e trail richiedono logiche specifiche ancora da sviluppare.
- Il profilo e il feedback saranno conservati solo nell'account; non inserire diagnosi. Prima di un lancio pubblico oltre la beta: completare informativa privacy, verifica end-to-end con account fittizio e test di usabilità. I test su profili sintetici sono automatici.

## Fonti metodologiche
- World Athletics, Half Marathon: https://worldathletics.org/disciplines/road-races/half-marathon
- World Athletics Riga, Training: https://www.worldathletics.org/en/competitions/world-athletics-road-running-championships/world-athletics-road-running-championships-7174065/for-participants/training
- Vickers & Vertosick, *An empirical study of race times in recreational endurance runners* (2016): https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/
- Saw et al., *Monitoring the athlete training response: subjective self-reported measures trump commonly used objective measures: a systematic review* (2016): https://pmc.ncbi.nlm.nih.gov/articles/PMC4789708/
- *Effects of tapering on performance in endurance athletes: A systematic review and meta-analysis*: https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/

Le fonti guidano il metodo, non validano automaticamente le soglie o le fasce di questo software. Il codice non replica piani pubblicati.

## Estensione: profili internazionali, età e massa corporea
- Riferimenti aggregati: RunRepeat, *The State of Running 2019*, 107,9 milioni di risultati (1986–2018), attribuzione richiesta dal report; https://runrepeat.com/state-of-running. Non abbiamo scaricato il dataset individuale e non si tratta di 107,9 milioni di atleti unici.
- Scientific Reports: https://pmc.ncbi.nlm.nih.gov/articles/PMC13389287/ — 152.943 registrazioni su quattro distanze da 1999 a 2024, campione selezionato (mezza entro 1h40); non rappresenta la popolazione amatoriale intera.
- Mezza di Göteborg: https://pubmed.ncbi.nlm.nih.gov/29067854/ — 138.616 partecipanti, associazioni fra età e prestazione; niente coefficienti individuali basati sulle medie di gruppo.
- Fokkema et al.: https://pubmed.ncbi.nlm.nih.gov/32421886/ — 556 mezze e 441 maratone, associazione del volume e del lungo con prestazione; indica di considerare entrambi e non forzare soglie.
- Vienna: https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2023.1273451/full — distribuzione del ritmo su 208.760 risultati; consiglio di distribuire lo sforzo, senza perseguire un ritmo obiettivo irrealistico.
- Willy et al.: https://pubmed.ncbi.nlm.nih.gov/30601395/ e revisioni https://pubmed.ncbi.nlm.nih.gov/34478518/ e https://pubmed.ncbi.nlm.nih.gov/32535271/. Le variazioni legate all'età e le associazioni con massa corporea non consentono di prescrivere una percentuale individuale universale. Il prodotto mantiene le fasce di ritmo da riferimento prestativo verificato. Il peso è un dato facoltativo di contesto della tolleranza al carico, senza stime di peso ideale, BMI, calorie o dimagrimento. Un cambiamento del peso associato a maggiore fatica riferita conduce a una variante prudente; stesso livello e recupero => stesso piano indipendentemente dal peso.
- La soglia anagrafica 50 anni per chiedere conferma del recupero prima di aumentare la qualità è un'euristica del prototipo, **non** una soglia clinica. Un master con recupero normale mantiene le stesse opportunità di qualità. Il coach specifico rimane per adulti; per un minorenne dichiarato non genera un piano adulto.
- Dataset individuali individuati ma non importati: GoldenCheetah OpenData (licenza/provenienza dei singoli file da verificare), PMData (CC BY-NC, non per un prodotto commerciale), Zenodo Marathon Data 2000–2019 (maratone statunitensi, nessuna storia di allenamento e condizioni della licenza non confermate). Nessun uso di dati Strava o di piani proprietari. I test su profili sintetici non dimostrano l'efficacia clinica o sportiva.
