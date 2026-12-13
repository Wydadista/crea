# Da /akhbar a AKhbar Studio 0.5.3

1. Chiedi a `/akhbar` il pacchetto ZIP in formato `akhbar-exchange-v1`, con `timeline.json` alla radice.
2. In Studio scegli **File → Importa progetto ChatGPT Work…** e apri lo ZIP direttamente. Se il progetto attuale ha modifiche da salvare, scegli **Salva**.
3. Studio crea una cartella nella posizione indicata nelle impostazioni dei progetti e apre il nuovo montaggio. Se il nome esiste già, aggiunge un numero. Puoi riaprirlo da **File → Progetti recenti**.
4. Controlla il risultato e modifica le clip come in qualsiasi altro montaggio. Per spostare il progetto, copia la cartella che contiene sia il file `.creastudio` sia la sottocartella `Media`.

L'audio montato occupa la traccia 1. Le immagini sono clip sulla traccia 2. Il progetto è Full HD 1920 × 1080. Un segnalibro identifica l'inizio di ciascuna notizia. La skill prepara le immagini complete di titolo e fonte. Le scritte già presenti nei PNG restano parte delle immagini. L'importazione è locale e non richiede chiavi API.

## Prova rapida

Apri [esempi/Prova-50s.zip](esempi/Prova-50s.zip) con il nuovo comando. Il progetto di prova usa soltanto colori pieni e toni sintetici. Porta il cursore a 49 secondi e premi Spazio a volume basso.

| Tempo | Immagine | Audio |
|---|---|---|
| Da 0 a 50 s | Rosso | 440 Hz |
| Da 50 a 50,64 s | Verde | 440 Hz |
| Da 50,64 a 51,84 s | Blu | 880 Hz |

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
