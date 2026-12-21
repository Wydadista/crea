# AKhbar Studio 0.7.1 · Montaggio della puntata

[Modifica le foto in timeline, controlla i doppioni e attiva la lettura intelligente](RELEASE-NOTES.md)

## Montaggio rapido

1. Apri **Importa ZIP → ZIP → Timeline** e seleziona i pacchetti della puntata. Il programma usa l’ordine numerico dei nomi. Verifica eventuali avvisi sui file scartati. Se un pacchetto è già in raccolta, usa **Aggiungi tutte** per inserire le notizie disponibili senza una seconda importazione.
2. Il bordo verde segnala le notizie in timeline. Per allargare la raccolta usa ⤢. Le opzioni di una notizia sono nel menu ⋯ della sua riga. Il menu ⋯ in alto contiene i comandi della puntata. In **Media** il pulsante ≡ attiva l’elenco compatto.
3. **Adatta tracce** regola l’altezza delle righe, fino al minimo di 32 pixel. **Adatta durata** regola lo zoom orizzontale. Usa **↕** per ridurre il pannello della timeline e ripristinarlo.
4. Se cambi la velocità della voce di una notizia collegata, le notizie successive scorrono e gli stacchetti si riposizionano. Le foto vengono adattate in proporzione se non hai scelto una modalità diversa. Con **Manuale** conservi le durate delle foto. Una grafica a tutta durata segue la voce. Con Ctrl+Z puoi annullare.
5. I vecchi progetti mantengono le clip esistenti. Per recuperare una grafica che la 0.6.0 aveva ignorato, importa lo ZIP originale in una nuova puntata o sostituisci la singola notizia.

## Prima configurazione degli stacchetti

1. In un progetto di prova importa il video lungo e il suo eventuale audio. Seleziona le clip sulla timeline e usa **Transizioni → Salva selezione come stacchetto**. Chiamalo **Lungo**. Ripeti per **Normale** e, se serve, per il terzo. Serve almeno un video o un’immagine per ciascuno.
2. In **Notizie → Scaletta**, metti i titoli come prima voce e aggiungi i video in ordine. Premi **Inserisci stacchetti automatici**. La prima volta scegli **Lungo** e **Normale** e premi **Applica alla scaletta**. Per cambiare le scelte apri **⋯ → Regia automatica**.
3. Con quattro video avrai titoli → lungo → video 1 → normale → video 2 → lungo → video 3 → normale → video 4 → normale. La musica finisce entro il termine dello stacchetto.

Seleziona il suono o l’immagine e premi **Canc** per eliminare l’intero stacchetto. Trascina un bordo per modificarne la durata. Le clip successive si spostano insieme. **Riallinea** conserva tagli ed eliminazioni degli stacchetti automatici. **Inserisci stacchetti automatici** ricrea invece la sequenza completa con le durate originali, sostituendo gli stacchetti automatici precedenti. Quelli inseriti a mano restano indipendenti. Nei vecchi progetti salva prima una copia.

## Raccolta e scaletta

- **Importa ZIP → ＋ ZIP** mette uno o più pacchetti nella raccolta. Il comando File → Aggiungi ZIP alla timeline continua a inserirli direttamente. Ogni voce di timeline.json diventa una notizia, anche nei pacchetti multipli. Gli ZIP precedenti restano validi. I progetti già montati prima della 0.6 conservano le vecchie clip senza ricostruire automaticamente le schede.
- Cerca e ordina i titoli nella raccolta. Clicca sulla miniatura per vedere l’anteprima delle notizie disponibili o per raggiungere quelle in timeline. Usa ⋯ per le altre azioni. Trascina la scheda sulla timeline oppure usa **Aggiungi tutte**. I titoli uguali vengono segnalati, senza scartare automaticamente le edizioni aggiornate.
- In **Scaletta** trascina le schede o usa le frecce. Fai clic sul titolo per raggiungere la notizia. Il lucchetto protegge la posizione nelle operazioni della scaletta. **Escludi** conserva il montaggio fuori dalla puntata. **Ripristina** lo reinserisce. Scegli **⋯ → Togli dalla timeline** per conservare la notizia in raccolta. A quel punto puoi anche eliminarla dalla raccolta.
- **Compatta** ed **Espandi** cambiano la vista. Fai doppio clic sulla clip per cambiare una sola notizia. Trascina un blocco compatto su un altro per cambiare posizione. **Riallinea** ricostruisce la sequenza dopo spostamenti manuali. In caso di conflitti il programma cerca una traccia libera per la notizia, lasciando ferme le clip esterne.
- In dettaglio il corpo della clip sposta anche le altre clip collegate. I bordi e il tasto Canc intervengono sulla selezione. Usa 🔗 per scollegare una clip dagli spostamenti manuali. La scheda conserva l’appartenenza alla notizia per il riordino della scaletta. Per aggiungere una foto, inseriscila in una traccia libera e usa **Modifica notizia → Collega selezione**.
- In **Modifica notizia** scegli la distribuzione delle foto. La scelta viene applicata subito e richiamata quando modifichi la durata della voce. Con **Manuale** le durate restano indipendenti.
- I PNG con testo incorporato restano invariati. Per le foto pulite usa **Titolo modificabile**. Puoi modificare testo e durata sulla traccia dedicata. Disattivare l’opzione conserva i titoli già inseriti.

## Prima dell’esportazione

**Uniforma voce** misura le singole clip con FFmpeg e regola il guadagno verso −16 LUFS, con tetto stimato di −1 dBTP e guadagno massimo 2×. Il risultato dipende dalla sorgente. Per confrontare, usa **Ascolta originale** e riproduci di nuovo. **Controlla progetto** analizza file, continuità e livelli delle clip. Il controllo non misura il mix finale e non verifica la corrispondenza semantica tra foto e parlato. Fai clic su un avviso per spostare il cursore.

**Copia capitoli YouTube** usa i tempi attuali della scaletta, inclusi gli stacchi precedenti. Verifica i requisiti di durata e numero dei capitoli prima della pubblicazione.

## Allineare le foto alla voce

Trascina il bordo destro di una foto verso la fine dell’audio. Entro 12 pixel compare una guida verde e il bordo si aggancia, anche con poco zoom. Il bordo sinistro si aggancia all’inizio. Per le foto di una notizia viene considerato l’audio della stessa notizia.

Per evitare il trascinamento, fai clic destro sulla foto e scegli **Fino alla fine dell’audio**. Il comando usa l’audio presente all’inizio della foto e rispetta lo spazio occupato dalle altre clip.

Tra due foto adiacenti della stessa notizia o due foto manuali sulla stessa traccia, sposta il confine per allungarne una e accorciare l’altra. Tieni premuto **Alt** fino al rilascio per modificare un solo bordo senza calamita. **Ctrl+Z** annulla la modifica.

## Importazione intelligente 0.6.3

Apri **Notizie → ⚡ Importa**. Scegli **Audio e immagini** oppure **Importa cartella**. Puoi anche trascinare audio e immagini insieme sulla timeline. Per importarli come file separati tieni premuto Maiusc durante il rilascio.

Ogni importazione crea una notizia. La cartella viene letta solo al primo livello. In presenza di più voci scegli quella da usare. Le foto vengono ordinate per nome e numero. Usa le frecce per cambiare la sequenza. Il programma riconosce nomi come titolo.png e title.png. Con **Titolo** puoi scegliere un'altra grafica. Se una foto è illeggibile, controlla l'avviso e usa **Aggiungi file** per caricarne una copia valida. Puoi procedere anche con il solo audio.

Per usare direttamente il montaggio seleziona gli spezzoni audio o video e scegli **Trasforma in notizia**. Puoi anche usare **Notizie → ⚡ Importa → Crea da registrazione…**. Per aggiungere foto a una singola clip audio, fai clic destro sulla voce e scegli **Distribuisci immagini…**. Le immagini già presenti rimangono e possono essere coperte dalle nuove.

I file restano nelle loro cartelle originali. Per trasferirli insieme al progetto usa il salvataggio portatile.
