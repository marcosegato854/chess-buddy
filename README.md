# Chess Buddy

Un compagno di allenamento per gli scacchi, pensato per chi è intorno ai 700 di Elo. Funziona nel browser, su PC e telefono, e dopo la prima visita anche offline.

- **Puzzle**: ogni volta una posizione nuova, in quattro passi: i tuoi pezzi in presa, i bersagli, la minaccia avversaria, la mossa migliore. Un cronometro misura il tempo di riflessione e si ferma mentre leggi le spiegazioni.
- **Aperture**: Italiana, Vienna e Gambetto di donna col Bianco; Caro-Kann, Siciliana e Slava col Nero. Ogni mossa è spiegata, comprese le alternative più tentanti.
- **Partita**: una partita intera contro Stockfish, su quattro livelli, con un voto e una spiegazione per ogni mossa e un riepilogo finale. Con *Prova* esplori le varianti senza toccare la partita.
- **Analizza**: importa le tue partite da Chess.com (basta il nome utente) o da un PGN. Ogni mossa riceve un voto, con grafico, precisione e momenti chiave.
- **Componi**: crea una posizione qualsiasi, con la barra di valutazione, poi analizzala o giocala contro Stockfish.
- **Esplora**: muovi entrambi i colori, con il nome dell'apertura, le mosse migliori, le risposte di teoria e tutte le varianti provate.

Su PC le frecce `←` e `→` scorrono le mosse. Con il tasto destro disegni frecce (trascinando) ed evidenzi caselle (con un clic); `Shift`, `Alt` e `Ctrl` cambiano colore e un clic sinistro cancella tutto.

Bao, il panda, fa da coach in tutte le sezioni.

I progressi restano sul dispositivo. Quelli delle aperture si spostano con Esporta/Importa.

## Comandi

```
npm install
npm run dev             # sviluppo
npm test                # test
npm run build           # sito statico in dist/
npm run build:cases     # rigenera le posizioni (circa 10 minuti)
npm run build:book      # rigenera i nomi delle aperture
npm run check:openings  # controlla il repertorio con Stockfish
```

Le aperture sono in `src/openings.ts`. Dopo una modifica, `npm test` verifica che le mosse siano legali e commentate.

## Pubblicazione su GitHub Pages

1. Crea un repository su GitHub e carica il progetto sul branch `main`.
2. In **Settings > Pages** scegli **GitHub Actions** come sorgente.
3. A ogni push il workflow esegue i test e pubblica il sito.

## Crediti e licenza

Posizioni dal [database dei puzzle di Lichess](https://database.lichess.org/) e nomi delle aperture da [chess-openings](https://github.com/lichess-org/chess-openings) (CC0), scacchiera [Chessground](https://github.com/lichess-org/chessground) e motore [Stockfish.js](https://github.com/nmrugg/stockfish.js) (entrambi GPL-3), carattere [Nunito](https://fontsource.org/fonts/nunito) (OFL). Il progetto è distribuito con licenza GPL-3.0-or-later.
