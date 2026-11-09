# AKhbar studio 0.4.18

## Registratore sempre in primo piano

La finestra mantiene il livello in primo piano anche prima di iniziare una registrazione e dopo Stop o Scarta. Ridurla a icona continua a funzionare: gli aggiornamenti dell'indicatore audio non la fanno riapparire. Ripristinandola, torna in primo piano. Il mantenimento del livello non usa focus(), show() o restore() per sottrarre il controllo al browser.

Questa modifica non dimostra da sola la risoluzione della cattura intermittente della barra di Windows: il caso va verificato sul PC Windows con browser in F11. La procedura di acquisizione dello schermo non è cambiata.

## Stacchetti alla fine della clip

- Inserisci usa la fine della clip selezionata sulla traccia attiva; per elementi uniti usa la fine dell'intera sequenza, anche se la testina è su un taglio interno.
- Senza selezione usa la clip sotto la testina; in uno spazio vuoto usa la fine della clip precedente sulla stessa traccia.
- Trascinando uno stacchetto sulla timeline, la linea di inserimento mostra la fine della clip sotto il mouse o dell'intera sequenza unita. I tagli interni non sono punti di inserimento.
- Una traccia senza clip di riferimento non riceve inserimenti arbitrari: viene richiesto di selezionare una clip. Un progetto completamente vuoto consente il primo stacchetto a zero.
- Gli elementi successivi continuano a spostarsi della durata visiva dello stacchetto. La coda musicale conserva la durata originale e può sovrapporsi alla notizia seguente.

## Verifiche

Test mirati superati: permanenza in primo piano anche nello stato inattivo, pausa, Stop, riduzione a icona e ripristino; fine clip e sequenza unita, punti interni, selezione e spazi vuoti; inserimento ed esportazione breve di stacchetti con audio più lungo del video.

Prova grafica Electron superata: inserimento a fine clip, coda musicale, spostamento, Annulla/Ripristina, segnalibri e fermo immagine.

Suite generale: 38 file superati su 39 nella prima esecuzione; il test audio restante ha superato il proprio limite interno durante l'esecuzione concorrente. Rieseguito isolatamente: entrambi i casi superati in meno di un secondo.

Ogni comando di test è limitato a 170 secondi. Nessun EXE creato. La verifica finale del comportamento delle finestre su Windows resta da eseguire sul PC dell'utente.
