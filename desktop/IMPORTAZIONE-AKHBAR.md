Vedi anche [Raccolta ZIP e scaletta dalla 0.6.0](SCALETTA.md).

# Da /akhbar a AKhbar Studio 0.6.1

Chiedi a `/akhbar` il pacchetto ZIP in formato `akhbar-exchange-v1`, con `timeline.json` alla radice. Lascialo compresso. Nel menu **File**, sotto **ChatGPT Work**, trovi due comandi.

## Aggiungi ZIP alla timeline…

1. Seleziona lo ZIP della notizia. Puoi anche selezionarne più di uno tenendo premuto Ctrl. Studio li dispone in ordine di nome, per esempio `1.zip`, `2.zip`, `10.zip`.
2. Studio inserisce il nuovo materiale subito dopo la fine dell'ultima clip su tutte le tracce, anche se il cursore si trovava altrove. Il cursore si posiziona all'inizio della prima aggiunta. Premi Spazio per controllarla.
3. Puoi aggiungere altri ZIP nello stesso progetto, anche partendo da una timeline vuota. Con **Ctrl+Z** annulli l'ultima aggiunta completa. Con **Ctrl+S** salvi il montaggio.

Studio mantiene il formato, le clip e i segnalibri del progetto aperto, comprese le modifiche ancora da salvare. Se un pacchetto o una notizia sono incompleti, Studio elenca i problemi e conserva le notizie valide. Un pacchetto con titolo grafico mancante può essere recuperato senza quel livello. Controlla gli avvisi prima di esportare.

## Apri ZIP come nuovo progetto…

Usalo per iniziare una puntata separata a partire da un solo ZIP. Se ci sono modifiche da conservare, scegli **Salva** quando richiesto. Studio crea una cartella nella posizione indicata nelle impostazioni dei progetti e apre il nuovo montaggio Full HD 1920 × 1080. Se il nome esiste già, aggiunge un numero. Puoi riaprirlo da **File → Progetti recenti**.

## Materiali e segnalibri

L'audio montato occupa la traccia 1 e le immagini la traccia 2. Se la traccia 1 è silenziata, Studio usa un'altra traccia audio disponibile. Un segnalibro identifica l'inizio di ciascuna notizia. Per i pacchetti con `overlays`, Studio importa anche la grafica su una traccia superiore. Un esempio di campo facoltativo della notizia è `"overlays": [{"file":"01/grafica/titolo.png","start_ms":0,"end_ms":75000}]`. Gli intervalli sono locali alla singola notizia. Le scritte già presenti nei PNG restano parte delle immagini. L'importazione è locale e non richiede chiavi API.

Dopo il salvataggio, puoi spostare il progetto copiando la cartella che contiene sia il file `.creastudio` sia la sottocartella `Media`. Con il comando di aggiunta, i materiali estratti rimangono su disco anche se annulli la modifica. Se il montaggio è ancora senza nome, Studio li conserva nella cartella `Importazioni` dei progetti e li copia con i media al salvataggio.

## Prova rapida

Parti da una timeline vuota e scegli **Aggiungi ZIP alla timeline…**. Seleziona [esempi/Prova-50s.zip](esempi/Prova-50s.zip). Il progetto di prova usa soltanto colori pieni e toni sintetici. Porta il cursore a 49 secondi e premi Spazio a volume basso.

| Tempo | Immagine | Audio |
|---|---|---|
| Da 0 a 50 s | Rosso | 440 Hz |
| Da 50 a 50,64 s | Verde | 440 Hz |
| Da 50,64 a 51,84 s | Blu | 880 Hz |

Aggiungi lo stesso ZIP una seconda volta. La prima parte resta al suo posto e la seconda inizia a 51,84 secondi. La durata totale è 1 minuto e 43,68 secondi. Premi **Ctrl+Z** per tornare alla prima parte.

## Come preparare un pacchetto compatibile

I percorsi sono relativi alla radice dello ZIP e separati da `/`. Per ciascuna notizia usa i millisecondi interi dell'audio definitivo. Il primo `offset_ms` è zero. I successivi sono la somma delle durate precedenti. Ogni elenco di immagini riparte da zero e termina a `duration_ms`. L'istante `end_ms` è escluso. Studio rispetta gli intervalli indicati, compreso l'ultimo più breve di 50 secondi.

Esempio di `timeline.json` con una notizia di 75 secondi

```json
{
  "schema": "akhbar-exchange-v1",
  "tracks": [
    {
      "title": "السيارات",
      "offset_ms": 0,
      "duration_ms": 75000,
      "audio": "01/audio.mp3",
      "source": { "name": "Fonte di esempio", "url": null },
      "frames": [
        { "file": "01/immagini/001.png", "start_ms": 0, "end_ms": 50000, "kind": "screenshot" },
        { "file": "01/immagini/002.png", "start_ms": 50000, "end_ms": 75000, "kind": "illustration" }
      ]
    }
  ]
}
```

Usa MP3 o WAV e immagini PNG o JPEG. Sono ammessi fino a 1.000 clip complessive, 4.096 elementi nello ZIP, 2 MiB per il JSON, 64 MiB per immagine e 1 GiB per audio, per un massimo di 4 GiB di media decompressi. I file devono essere leggibili e senza password. Per la durata del contenitore audio Studio ammette una differenza di 150 ms rispetto alla durata dichiarata per tenere conto del riempimento MP3.

Per ripetere le verifiche nella cartella `desktop` dopo `npm ci`, esegui `node --test test/exchange.test.js` e `npm run test:exchange`. Il secondo comando avvia Electron.
