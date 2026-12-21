# AKhbar Studio 0.7.1

## Modificare le foto in timeline

Fai clic destro sulla foto o sullo screenshot nella timeline espansa. Le opzioni compaiono in cima al menu. Seleziona l’immagine della notizia, lasciando il titolo sulla sua traccia.

- **Sostituisci foto…** conserva posizione, durata, effetti e collegamenti.
- **Aggiungi foto prima…** e **Aggiungi foto dopo…** dividono a metà il tempo della foto selezionata.
- **Inserisci più foto dopo…** ordina i file per nome e divide il tempo in parti uguali. Se la foto dura 12 secondi e ne aggiungi due, ottieni tre foto da 4 secondi.
- **Elimina foto e riempi lo spazio** allunga prima la foto precedente o, se manca, la successiva. Serve una foto adiacente sulla stessa traccia, nella stessa notizia e senza un cambio di titolo fra le due. Se è l’unica foto del tema, usa **Sostituisci foto…**.

La voce, il titolo e la notizia successiva restano fermi. **Ctrl+Z** annulla l’intera operazione. Per le clip unite puoi sostituire la foto. Per cambiare il numero di foto separa prima le clip unite.

## Avviso sui doppioni

Aggiungendo una notizia il programma la confronta con quelle già in timeline e con quelle appena accettate nello stesso gruppo. L’avviso indica il motivo e, quando disponibile, il minuto della prima copia. Controlla il titolo, l’articolo di origine, l’identità in archivio e i tratti in comune di una registrazione. Per i file audio importati dalla 0.7.1 confronta anche il contenuto del file, così un cambio di nome non nasconde il doppione.

Puoi scegliere **Inserisci comunque**. Negli inserimenti multipli **Salta questa** lascia passare le altre notizie e **Esc** annulla tutto il gruppo. Se trascini dalla raccolta una notizia già presente, puoi raggiungerla o spostarla. Un titolo uguale può riferirsi a due servizi diversi, perciò la scelta resta a te.

## Mouse naturale con lettura intelligente

1. Sopra la timeline apri **Mouse naturale**. In **Mostra su** scegli **Solo screenshot** o **Tutte le immagini**.
2. Attiva **Lettura intelligente** e, se vuoi, **Evidenzia la riga in lettura**. Premi **Applica**. Nei vecchi progetti applica le impostazioni una volta per passare alla nuova analisi.
3. Al termine controlla il riepilogo delle righe, delle cifre e delle aree fotografiche. Con **Genera nuovo movimento** puoi variare percorso e pause.

Il riconoscimento del testo italiano avviene sul computer. Il progetto conserva coordinate e parametri del movimento senza salvare la trascrizione. Il mouse segue la colonna principale, rallenta sulle cifre e visita le foto individuate. Si basa sull’immagine, senza interpretare il parlato. Le immagini aggiunte con la funzione attiva vengono analizzate automaticamente. La qualità dipende da risoluzione e impaginazione.

**Evita i cursori già presenti** cerca la classica freccia bianca con bordo scuro. Nei video controlla tre fotogrammi dei tratti usati. Una freccia visibile per poco tempo o con un aspetto diverso può sfuggire. L’effetto si applica alle immagini. Una registrazione video da sola mantiene il suo cursore originale.

Per le verifiche automatiche con un display disponibile usa `npm run test:photos` e `npm run test:exchange` nella cartella `desktop`.

# AKhbar Studio 0.7.0

## Trasforma in notizia

Seleziona una clip audio, un video o più spezzoni della stessa notizia. Per selezionare più clip tieni premuto Ctrl mentre fai clic. Usa **Trasforma in notizia** sopra la timeline o nel menu del tasto destro, inserisci il nome e premi **Invio**. Con **Esc** chiudi senza modificare il montaggio.

Una registrazione dello schermo mantiene immagini e audio nello stesso video. Anche una registrazione solo audio può diventare una notizia senza foto. Il nome identifica la scheda in **Notizie** e il segnalibro della puntata. Il comando conserva tempi, tagli, volumi, velocità, effetti e tracce. Non genera una grafica sul video.

Le clip unite o raggruppate entrano insieme nella notizia. Le notizie già presenti e gli stacchetti sono protetti da una seconda assegnazione. Puoi annullare l'intera conversione con **Ctrl+Z**.

Se preferisci partire dalla raccolta, usa **Notizie → ⚡ Importa → Crea da registrazione…**. Senza una selezione attiva puoi scegliere una registrazione libera della timeline.

Per le verifiche automatiche della conversione esegui `npm run test:convert` nella cartella `desktop` con le dipendenze installate e un display disponibile.

# AKhbar Studio 0.6.6

## Riascolto e tagli

Scegli **Ascolto → 2,5×** sopra la timeline. La velocità della clip nelle proprietà continua a modificare il montaggio. Il selettore Ascolto cambia solo l’anteprima.

- **F8** torna indietro di cinque secondi della puntata e riproduce a 1× con la forma d’onda ingrandita.
- Trascina sul righello o sulla voce per evidenziare l’errore. Controlla la durata sul pulsante **Taglia**. Con **Invio** confermi il taglio e riparti da lì. Con **Esc** riparti dal punto in cui hai premuto F8. Entrambi ripristinano velocità e zoom.
- Fuori dalla revisione puoi tenere premuto Maiusc e trascinare sul righello, poi scegliere **Taglia intervallo**.
- Il taglio deve interessare la voce di almeno una notizia collegata. Il comando aggiorna la voce, i titoli, le foto, gli stacchetti e gli elementi della regia automatica. Le clip indipendenti restano ferme. In caso di conflitto il programma annulla l’operazione. Se un gruppo unito attraversa il taglio, separalo prima.
- **Annulla** e **Ripeti** agiscono sull’intera operazione. Quando importi uno ZIP, due occorrenze contigue dello stesso PNG di titolo diventano una sola clip.

## Mouse naturale

Apri **Mouse naturale** e scegli tutte le immagini o solo gli screenshot. Il programma legge il campo `kind` dei fotogrammi nello ZIP. In assenza del campo usa il nome del file per riconoscere gli screenshot. I titoli e il logo della regia sono esclusi.

Regola velocità, dimensione e frequenza delle pause. **Genera nuovo movimento** applica subito un percorso diverso. Il progetto salva il seme del percorso, le impostazioni e gli eventuali punti di interesse. Dopo un taglio, anteprima ed esportazione ricostruiscono lo stesso movimento sui nuovi intervalli.

**Privilegia le zone ricche di dettagli** usa il contrasto locale. È una stima visiva, senza riconoscimento del testo o del significato delle cifre. La freccia resta nella zona centrale per lasciare liberi gli spazi abituali del logo e del titolo in basso. Per grafiche in posizioni diverse conviene verificare l’anteprima.

## Verifiche

Da `desktop`, con le dipendenze installate, esegui `npm run test:episode` per i test di montaggio e di interfaccia. Il test Electron richiede un display. La prova video usa foto a tinta unita e due fasce di colore diverso per verificare il cambio contemporaneo di foto e titolo nel file MP4.

# AKhbar Studio 0.6.1

- La raccolta ZIP mostra foto e titolo con un menu ⋯ per riga. Puoi allargarla oppure importare direttamente in timeline.
- I titoli PNG separati vengono importati come grafica. L’importazione recupera le notizie valide delle selezioni miste e segnala gli scarti.
- Il cambio di velocità delle notizie collegate riallinea la scaletta. Il montaggio cerca spazio senza spostare le clip estranee.
- [Guida ai comandi](SCALETTA.md)

# AKhbar studio 0.6.0

Nuova raccolta ZIP e scaletta, notizie collegate, adattamento foto, regia con stacchetti alternati, controllo progetto, livelli voce e capitoli. [Guida pratica](SCALETTA.md).

# AKhbar studio 0.5.6

Aggiornato electron-builder a 26.18.0. Il file package.json fissa con overrides le versioni di tar, @electron/asar, glob e minimatch (per i rami da 7 in poi). Conservare package-lock.json. Al prossimo aggiornamento di electron-builder verificare se si possono rimuovere questi vincoli e ripetere npm ci, npm audit --include=dev, npm test e npm run build:win.

# AKhbar studio 0.3.5

Libreria: clic seleziona, doppio clic apre la sorgente; trascinamento e pulsante + conservati. Copia/incolla di selezioni multiple dal menu o con Ctrl+C/Ctrl+V, con proprietà e disposizione relative conservate e conflitti rifiutati senza modifiche parziali. Le copie hanno una provenienza distinta dagli originali.

Aggancio durante il trascinamento sempre attivo, anche tra file diversi. Calamita dedicata alla chiusura degli spazi della singola clip inserita, dopo eliminazione e dopo accorciamento di entrambi i bordi, al rilascio. Gruppi separati per inserimento e adiacenza reale, mantenendo i tagli visibili. Corretta la zona di trascinamento delle clip molto strette.

Esportazione compatta fino a 900 px, due colonne, qualità personalizzata condizionale, avanzate e diagnostica richiudibili, nome e cartella raggruppati, progressi e risultato riutilizzati, barra inferiore sempre raggiungibile. Preferenze conservate, motore di rendering invariato. Icona configurata anche nelle risorse dell’eseguibile, nei collegamenti e nell’installer; identificazione Windows della finestra.

Prove brevi e limiti: [VERIFICA-0.3.5.md](VERIFICA-0.3.5.md). DPI nativi, icona, installer e prove lunghe affidati al PC dell’utente.

# AKhbar studio 0.3.4

Aggancio dei bordi con tolleranza in pixel, riconoscimento degli attraversamenti rapidi, mantenimento dell’aggancio e nuovo controllo al rilascio; precedenza alla traccia iniziale e calamita separata dalla chiusura degli spazi. Velocità e ripristino limitati alla selezione, rifiuto atomico dei conflitti senza ricollocare clip su altre tracce; comando separato per la sorgente intera. Gruppi consecutivi con colore uniforme, contorno esterno e tagli grigi, separati anche da vuoti di 0,1 s; collegamento tra tracce disponibile esplicitamente. Righello da 24 px con etichette misurate e limitate all’area visibile. Invio applica le proprietà e le impostazioni; i campi multilinea conservano il ritorno a capo.

Separazione audio dal menu della clip: nuova traccia subito sopra, stessi tagli/tempo/velocità, trasferimento delle proprietà audio, video silenziato e protezione contro duplicati. Audio indipendente anche per spostamento, taglio, silenziamento ed eliminazione. Slider Altezza tracce con pulsanti −/+: minimo 32 px contro gli 80 precedenti (−60%), geometria e forme d’onda adeguate, ridimensionamento individuale e salvataggio.

Registrazione riordinata in Sorgente, Qualità e Audio, senza Modalità; opzioni secondarie in Altre impostazioni. Profilo Schermo e testo, bitrate calcolato sui pixel reali, ridimensionamento unico di qualità elevata fuori dal thread dell’interfaccia quando supportato; nessuna maschera di nitidezza. A risoluzione invariata resta il percorso diretto. Indicatore microfono in dBFS a 30 Hz nominali con attacco/rilascio, picchi e avvisi; misura per canale senza cancellazione di fase. Guadagno e AGC separati e dichiarati, nessun aumento del volume per far salire il misuratore.

**Verifiche e limiti, inclusi confronto sintetico registrazioni e FPS effettivi nel cloud:** [VERIFICA-0.3.4.md](VERIFICA-0.3.4.md). Nessuna build Windows, misura con microfono reale/RTX 2060 o prova lunga in questa revisione: affidate al PC dell’utente.

# AKhbar studio 0.3.3

Anteprima aggiornata durante il trascinamento del cursore sulla timeline e della barra di navigazione: una ricerca video alla volta, destinazione intermedia sostituita dall’ultima richiesta, aggiornamenti accorpati al ridisegno dello schermo. Ogni fotogramma decodificato viene pubblicato prima di cercare il successivo. Durante le attese resta visibile l’ultimo fotogramma disponibile; i veri spazi vuoti della timeline rimangono neri. Risoluzione di anteprima temporaneamente limitata a 640 pixel di larghezza durante il movimento, con ripristino della qualità selezionata alla pausa o al rilascio. Cache e lettori inattivi limitati per contenere la memoria. Il video sorgente e l’esportazione conservano risoluzione e impostazioni.

Verifiche brevi: test automatici del gestore delle ricerche (raffiche, inversioni, metadata tardivi, limiti del file e cancellazione dei lettori); Electron su Linux con video sintetico di 18 secondi a 960×540, 12 FPS, GOP di 120 fotogrammi e GPU disabilitata. La prova iniziale con 721 richieste ha rilevato 68 campioni visualizzati, 0 campioni neri e 13 ricerche video; cambio di immagini durante il movimento e posizione finale 8,25 s corretti. Verificati trascinamento reale del cursore con il mouse, ripresa della riproduzione, mantenimento dell’immagine in attesa, veri spazi vuoti e ultimi secondi. Passate anche le verifiche delle funzioni della versione precedente (velocità, libreria, anteprima sorgente ed eliminazione tracce). Comando per ripetere la verifica: `npm run test:scrub` (richiede una sessione grafica). Nessun benchmark su video lunghi o collaudo Windows in questa revisione; verifica sul PC dell’utente.

# AKhbar studio 0.3.2

Ripristinato il controllo Velocità nel pannello destro; aggiunto al menu della clip con valore corrente e finestra di modifica, mantenendo Ripristina. Libreria con un’unica barra Importa/Griglia/Elenco e colonne −/+: minimo 1, valore iniziale 3, scelta memorizzata. Il pulsante Importa accetta anche il trascinamento dei file. Anteprima sorgente in un riquadro compatto, centrata con proporzioni conservate: scala iniziale massima 30%, ridotta quando necessario e aggiornata al ridimensionamento. Nessuna modifica alla risoluzione del montaggio o dell’esportazione.

Timeline più bassa (220 px iniziali), comando Compatta/Espandi e bordo superiore trascinabile fino a 180 px. Clic destro sull’intestazione o su uno spazio libero della traccia: Elimina traccia. Per tracce occupate viene chiesta conferma. Le altre clip conservano i loro tempi; i materiali rimangono nella libreria. Eliminazione annullabile e salvata nel progetto; rimane sempre una traccia vuota disponibile.

Verifiche brevi completate su Linux/Electron: velocità dai due controlli, Ripristina e Annulla; importazione da pulsante e trascinamento reale di un file; barre compatte, colonne 1–6 e griglia 3×3; video sintetici orizzontali, verticali e quadrati al ridimensionamento; eliminazione tracce vuote/occupate, annullamento e ripristino; salvataggi portabili e recenti. Nessun benchmark lungo o build Windows in questa revisione. Collaudo Windows affidato all’utente.

# AKhbar studio 0.3.1

Corretto l’avvio audio con residui numerici negativi. Menu File con progetti recenti, Salva con nome e conferma delle modifiche non salvate. Griglia Media con 2–5 colonne persistenti; elementi trascinabili su una nuova traccia, guide di allineamento e comandi di centratura. Impostazioni unificate per cartelle, durata decimale delle immagini e dei fermi immagine, colore del righello e scorciatoie multiple. Interfaccia delle proprietà semplificata. Le cartelle configurate vengono usate senza chiedere nuovamente la destinazione a ogni registrazione o esportazione.

Verifiche brevi: test audio con offset negativo infinitesimale e inserimento tracce; verifica Electron di griglia 3×3, durate decimali, trascinamento senza spostamento delle clip esistenti, centratura, annullamento/scarto, salvataggio portabile, Salva con nome, recenti e scorciatoie multiple. Nessun benchmark lungo o collaudo Windows in questa revisione: verifiche sul PC dell’utente. Percorso di rendering della versione precedente conservato.

# AKhbar studio 0.3

Percorso export diretto e una sola codifica video nei montaggi, fermo immagine, registrazione frase, cattura progressiva, preferenze dispositivi e cartelle, barra flottante, Media separati dagli effetti, griglia e anteprima sorgente, nomi numerati, progetti portabili, chiusura spazi per singola aggiunta, mono predefinito, denoise moderato con confronto, miniature per segmento, zoom adattivo e navigazione globale.

Dettagli: [README.md](README.md). Prove completate, interrotte e da eseguire: [PERFORMANCE.md](PERFORMANCE.md). Le verifiche finali sul PC sono affidate all’utente come richiesto; non è dichiarata equivalenza con Camtasia.
