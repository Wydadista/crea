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
