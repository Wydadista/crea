# AKhbar Studio 0.6.0 · Montaggio della puntata

## Prima configurazione degli stacchetti

1. In un progetto di prova importa il video lungo e il suo eventuale audio. Seleziona le clip sulla timeline e usa **Transizioni → Salva selezione come stacchetto**. Chiamalo **Lungo**. Ripeti per **Normale** e, se serve, per il terzo. Serve almeno un video o un’immagine per ciascuno.
2. Apri il progetto della puntata. In **Importa ZIP → ⚙ Sigle e separatori** assegna i nomi salvati ai rispettivi campi. Lascia attiva **Chiudi con il normale**. I nomi dei preset vengono riproposti nei nuovi progetti. Premi **Applica alla scaletta**.
3. Se vuoi, scegli anche una sigla iniziale e finale. Per il logo e il sottofondo importa prima un’immagine e un file audio in Media. La musica riparte da capo se è più corta della puntata. Si abbassa durante le clip voce, con rampe di 250 ms. Anche le pause interne a una clip voce restano attenuate.

| Puntata | Sequenza con chiusura attiva |
| --- | --- |
| Una notizia | 1 → normale |
| Tre notizie | 1 → lungo → 2 → normale → 3 → normale |
| Quattro notizie | 1 → lungo → 2 → normale → 3 → lungo → 4 → normale |

La sigla iniziale precede la prima notizia. La sigla finale segue la chiusura. Conta la durata visiva dello stacchetto e la coda musicale può continuare sulla notizia successiva. Per sostituire uno stacco intermedio scegli **Modifica notizia** sulla scheda che lo precede. La sostituzione segue quella notizia. Le altre posizioni seguono l’alternanza. I comandi di scaletta rigenerano le clip automatiche. Modifica i preset per conservare i cambiamenti.

## Raccolta e scaletta

- **Importa ZIP** mette uno o più pacchetti nella raccolta. Il comando File → Aggiungi ZIP alla timeline continua a inserirli direttamente. Ogni voce di timeline.json diventa una notizia, anche nei pacchetti multipli. Gli ZIP precedenti restano validi. I progetti già montati prima della 0.6 conservano le vecchie clip senza ricostruire automaticamente le schede.
- Cerca e ordina i titoli nella raccolta. Il triangolo apre l’anteprima dei materiali. Trascina la scheda sulla timeline oppure usa **Aggiungi tutte**. I titoli uguali vengono segnalati, senza scartare automaticamente le edizioni aggiornate.
- In **Scaletta** trascina le schede o usa le frecce. Fai doppio clic sul titolo per raggiungere la notizia. Il lucchetto protegge la posizione nelle operazioni della scaletta. **Escludi** conserva il montaggio fuori dalla puntata. **Ripristina** lo reinserisce. Il meno rimuove dalla timeline. Il cestino elimina dalla raccolta dopo la rimozione dalla timeline.
- **Compatta** ed **Espandi** cambiano la vista. Fai doppio clic sulla clip per cambiare una sola notizia. Trascina un blocco compatto su un altro per cambiare posizione. **Riallinea** ricostruisce la sequenza dopo spostamenti manuali. Se le tracce sono occupate da clip esterne, spostale prima di riallineare.
- In dettaglio il corpo della clip sposta anche le altre clip collegate. I bordi e il tasto Canc intervengono sulla selezione. Usa 🔗 per scollegare una clip dagli spostamenti manuali. La scheda conserva l’appartenenza alla notizia per il riordino della scaletta. Per aggiungere una foto, inseriscila in una traccia libera e usa **Modifica notizia → Collega selezione**.
- In **Modifica notizia** scegli la distribuzione delle foto. La scelta viene applicata subito e richiamata quando modifichi la durata della voce. Con **Manuale** le durate restano indipendenti.
- I PNG con testo incorporato restano invariati. Per le foto pulite usa **Titolo modificabile** oppure attiva la creazione dei titoli in Regia. Puoi modificare testo e durata sulla traccia dedicata. Disattivare l’opzione conserva i titoli già inseriti.

## Prima dell’esportazione

**Uniforma voce** misura le singole clip con FFmpeg e regola il guadagno verso −16 LUFS, con tetto stimato di −1 dBTP e guadagno massimo 2×. Il risultato dipende dalla sorgente. Per confrontare, usa **Ascolta originale** e riproduci di nuovo. **Controlla progetto** analizza file, continuità e livelli delle clip. Il controllo non misura il mix finale e non verifica la corrispondenza semantica tra foto e parlato. Fai clic su un avviso per spostare il cursore.

**Copia capitoli YouTube** usa i tempi attuali della scaletta, inclusi gli stacchi precedenti. Verifica i requisiti di durata e numero dei capitoli prima della pubblicazione.
