# AKhbar studio 0.4.19 — Selezione e allineamento tra tracce

## Selezione dallo spazio superiore

Il rettangolo di selezione si può iniziare anche nello spazio vuoto tra il righello e la traccia più alta. Funziona con una sola traccia e con più tracce; rimane disponibile anche nelle parti vuote delle tracce. Il righello continua a controllare la testina, mentre clip e maniglie conservano i propri trascinamenti. Ctrl mantiene la selezione iniziale durante la selezione a rettangolo.

## Aggancio tra tracce

Durante lo spostamento gli estremi degli elementi si agganciano anche agli estremi delle clip su altre tracce: inizio con inizio, fine con fine e bordi opposti. Si possono quindi allineare foto, testi e audio con il video sottostante. L'aggancio di posizione resta sempre attivo, come nella versione precedente, ed è distinto dalla calamita che chiude gli spazi della stessa sorgente.

La distanza di aggancio è misurata in pixel e rimane utilizzabile ai diversi zoom. Il rilascio e il mantenimento dell'aggancio seguono le soglie esistenti. Le clip coinvolte nello stesso spostamento non si agganciano tra loro e continuano a mantenere le distanze relative. Le collisioni sulla stessa traccia restano vietate. Le altre tracce non vengono spostate.

Anche l'aggancio già disponibile durante il trascinamento di un media dalla libreria considera ora i bordi sulle altre tracce. Non sono cambiati la chiusura degli spazi, l'esportazione o il contenuto dei media.

## Verifiche

- Prova grafica Electron superata: selezione iniziata nello spazio superiore con una e due tracce; rettangolo visibile durante il trascinamento e nascosto al rilascio.
- Trascinamenti reali di foto, audio e testo sulla traccia superiore: inizio allineato esattamente alla clip sottostante; posizione e traccia della clip di riferimento invariate; Annulla/Ripristina superati.
- Nuovi test del modello: quattro combinazioni di estremi tra tracce, diversi livelli di zoom, aggancio disabilitato, esclusione degli elementi spostati e collisioni sulla stessa traccia.
- Nove file di test mirati superati, comprendenti montaggio, tracce esclusive, gruppi, calamita della sorgente, stacchetti e timeline. Alcune verifiche comprendono esportazioni brevi.

Ogni comando di test è limitato a 170 secondi. Nessun EXE creato. Le prove grafiche sono eseguite su Linux: resta utile la verifica finale sul PC Windows.
