export interface Line {
  id: string;
  name: string;
  /** Moves in SAN, both sides, separated by spaces. */
  moves: string;
  /** The opponent goes wrong on purpose in this line. */
  trap?: boolean;
}

export interface Opening {
  id: string;
  name: string;
  side: 'white' | 'black';
  /** Half-moves that define the opening, used for the preview board. */
  signature: number;
  tagline: string;
  /** What to remember when the memorised moves run out. */
  plan: string[];
  lines: Line[];
  /**
   * Explanations keyed by the moves played so far, so lines that share
   * their first moves also share the comments.
   */
  notes: Record<string, string>;
}

export const OPENINGS: Opening[] = [
  {
    id: 'italiana',
    name: 'Italiana',
    side: 'white',
    signature: 5,
    tagline: 'Sviluppo rapido, arrocco e pressione su f7.',
    plan: [
      'Arrocca presto: il re al centro è il bersaglio numero uno.',
      'Prepara d4 con c3 per conquistare il centro.',
      "Tieni d'occhio f7: all'inizio lo difende solo il re.",
    ],
    lines: [
      { id: 'pianissimo', name: 'Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3 a6 Bb3' },
      { id: 'centro', name: 'Attacco al centro', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 O-O' },
      { id: 'due-cavalli', name: 'Contro i due cavalli', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3' },
      { id: 'legal', name: 'Trappola di Légal', trap: true, moves: 'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#' },
    ],
    notes: {
      'e4': 'Occupi il centro e apri la strada a donna e alfiere.',
      'e4 e5 Nf3': 'Sviluppi un pezzo e attacchi subito il pedone e5.',
      'e4 e5 Nf3 Nc6 Bc4': "Ecco l'Italiana: l'alfiere punta f7, difeso solo dal re.",
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O': 'Re al sicuro e torre in gioco con una sola mossa.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3': "Difendi e4 e apri la diagonale all'alfiere di c1.",
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3': "Prepari d4 e dai all'alfiere una casa di ritirata in c2.",
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3': 'Impedisci Bg4, che inchioderebbe il cavallo alla donna.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O h3 a6 Bb3': "Togli l'alfiere dalla portata di b5 e Na5. Ora puoi portare la torre in e1 e il cavallo da b1 verso g3.",
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3': 'Prepari subito d4 per costruire un centro di pedoni.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4': "Colpisci al centro guadagnando tempo sull'alfiere.",
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4': 'Due pedoni affiancati al centro: era il tuo obiettivo.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2': 'Pari lo scacco sviluppando un pezzo e proponi il cambio.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2': 'Riprendi con il cavallo di b1: lo sviluppi e difendi e4.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5': 'La reazione corretta: il Nero rompe il tuo centro.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5': 'Cambi: il pedone e4 e il tuo alfiere erano attaccati insieme.',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 O-O': 'Arrocchi con i pezzi attivi. Il pedone d4 è isolato, ma ti dà spazio e la casa e5.',
      'e4 e5 Nf3 Nc6 Bc4 Nf6': 'Il Nero attacca subito e4.',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3': 'Difendi e4 con calma, evitando le complicazioni di Ng5.',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O': 'Stessa ricetta: prima il re al sicuro.',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1': 'La torre rinforza e4 e libera f1 per il cavallo di b1.',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3': "Di nuovo c3: prepari d4 e dai spazio all'alfiere.",
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3': 'Sviluppi e controlli d5, una casa che tra poco sarà decisiva.',
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3': "Chiedi all'alfiere cosa vuole fare.",
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5': "L'errore: l'alfiere mantiene l'inchiodatura, ma in h5 nessuno lo protegge.",
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5': 'Il colpo! Se Nxe5, riprendi con Qxh5 e resti con un pedone in più.',
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1': 'Prende la donna... e perde la partita.',
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+': 'Il re ha una sola casa.',
      'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#': 'Scacco matto con tre pezzi leggeri!',
    },
  },
  {
    id: 'vienna',
    name: 'Vienna',
    side: 'white',
    signature: 3,
    tagline: 'Un gambetto di re migliorato: attacchi con f4 dopo aver sviluppato.',
    plan: [
      'La spinta chiave è f4: apre la colonna f verso il re nero.',
      'Se il Nero prende in f4, spingi e5 e fai scappare il cavallo.',
      'Sviluppa in fretta: il tuo vantaggio è il tempo, non il materiale.',
    ],
    lines: [
      { id: 'accettato', name: 'Gambetto accettato', moves: 'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4 dxe5 Qe2' },
      { id: 'rifiutato', name: 'Gambetto rifiutato (d5)', moves: 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3' },
      { id: 'nc6', name: 'Contro Nc6', moves: 'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bc5 f4 d6 Nf3' },
      { id: 'trappola-donna', name: 'Trappola della donna', trap: true, moves: 'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5 Qd8 Nxc7+ Qxc7 exd6+ Be7 dxc7' },
    ],
    notes: {
      'e4': "Stessa prima mossa dell'Italiana: puoi scegliere dopo.",
      'e4 e5 Nc3': 'La Vienna: difendi e4 e tieni libero il pedone f.',
      'e4 e5 Nc3 Nf6 f4': "Il gambetto! Attacchi e5 e apri la colonna f.",
      'e4 e5 Nc3 Nf6 f4 exf4': 'La risposta più comune ai livelli bassi, ed è proprio quella che vuoi.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5': 'Il cavallo è attaccato e non ha case buone.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8': 'Torna a casa: il Nero ha sprecato due mosse.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3': 'Sviluppi e togli la donna nera da h4, da dove darebbe scacco.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4': 'Sostieni e5 e attacchi il pedone f4 con l’alfiere.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4 dxe5 Qe2': 'Inchiodi il pedone e5 al re: lo riprenderai con i pezzi già in gioco.',
      'e4 e5 Nc3 Nf6 f4 d5': 'La risposta migliore: il Nero reagisce al centro.',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5': 'Prendi e attacchi il cavallo. Non prendere in d5: lasceresti al Nero un ottimo gioco.',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3': 'Sviluppi e impedisci lo scacco di donna in h4.',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4': 'Rinforzi e5 e apri la diagonale all’alfiere.',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3': 'Attacchi il cavallo in e4 e punti verso h7. Poi arrocca: la colonna f è tua.',
      'e4 e5 Nc3 Nc6 Bc4': 'Senza cavallo in f6, metti prima l’alfiere sulla diagonale di f7.',
      'e4 e5 Nc3 Nc6 Bc4 Nf6 d3': 'Difendi e4 e prepari f4 con calma.',
      'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bc5 f4': 'La spinta tematica arriva comunque.',
      'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bc5 f4 d6 Nf3': 'Sviluppo completo. Un piano utile è Na4, per cambiare l’alfiere di c5 e poter arroccare.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7': 'Il Nero inchioda il pedone e5 al tuo re.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2': 'Difendi e5 e metti la tua donna di fronte alla sua: sarà importante.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3': 'Sviluppo naturale, con un veleno nascosto.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6': "L'errore: sembra logico, ma apre la colonna e.",
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5': 'Attacchi la donna e la casa c7.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5 Qd8 Nxc7+': 'Sacrifichi il cavallo per attirare la donna in c7.',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5 Qd8 Nxc7+ Qxc7 exd6+': 'Scacco di scoperta della donna, e il pedone attacca la donna nera!',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 Qe7 Qe2 Ng8 Nf3 d6 Nd5 Qd8 Nxc7+ Qxc7 exd6+ Be7 dxc7': 'Donna conquistata.',
    },
  },
  {
    id: 'gambetto-donna',
    name: 'Gambetto di donna',
    side: 'white',
    signature: 3,
    tagline: 'Attacchi il centro dal lato: solido, con un vantaggio duraturo.',
    plan: [
      'Il pedone c4 non è un vero regalo: quasi sempre lo riprendi.',
      'Sviluppa entrambi i cavalli e arrocca corto.',
      'Le tue torri vivono sulle colonne c e d.',
    ],
    lines: [
      { id: 'rifiutato', name: 'Rifiutato (e6)', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3' },
      { id: 'accettato', name: 'Accettato', moves: 'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6 a4' },
      { id: 'slava', name: 'Contro la Slava', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O' },
      { id: 'avido', name: 'Punisci chi tiene il pedone', trap: true, moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3 Nc6 Qxc6+' },
    ],
    notes: {
      'd4': 'Occupi il centro con un pedone già difeso dalla donna.',
      'd4 d5 c4': 'Attacchi d5: vuoi scambiare un pedone laterale con uno centrale.',
      'd4 d5 c4 e6': 'Il Nero difende d5, ma chiude il suo alfiere di c8.',
      'd4 d5 c4 e6 Nc3': 'Aumenti la pressione su d5.',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5': 'Inchiodi il cavallo, uno dei difensori di d5.',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3': "Sostieni d4 e apri l'alfiere di f1. Quello di c1 è già fuori, quindi non resta chiuso.",
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3': 'Sviluppo naturale: manca poco all’arrocco.',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1': 'La torre va dove si aprirà il gioco: la colonna c.',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3': 'Punti h7 e sei pronto ad arroccare.',
      'd4 d5 c4 dxc4': 'Il Nero accetta, ma cede il centro.',
      'd4 d5 c4 dxc4 e3': "Apri l'alfiere, che riprenderà in c4.",
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4': 'Pedone ripreso, con un alfiere molto attivo.',
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3': 'Completi lo sviluppo del lato di re.',
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O': 'Prima il re al sicuro, poi il centro.',
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6 a4': "Fermi b5, che scaccerebbe l'alfiere e darebbe spazio al Nero.",
      'd4 d5 c4 c6': 'La Slava: difende d5 senza chiudere l’alfiere. È anche la tua difesa col Nero!',
      'd4 d5 c4 c6 Nf3': 'Sviluppi e controlli e5.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3': 'Altra pressione su d5.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4': 'Impedisci b5: così il pedone c4 resta debole.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3': "L'alfiere si prepara a riprendere.",
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4': 'Materiale pari, pezzi attivi.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O': 'Arrocco. Il prossimo obiettivo è spingere e4.',
      'd4 d5 c4 dxc4 e3 b5': "L'errore: il Nero prova a tenersi il pedone.",
      'd4 d5 c4 dxc4 e3 b5 a4': 'Colpisci subito la catena di pedoni.',
      'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5': 'Apri la diagonale verso a8.',
      'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3': 'La torre in a8 è attaccata e non può scappare!',
      'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3 Nc6 Qxc6+': 'Guadagni un pezzo intero, con scacco.',
    },
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann',
    side: 'black',
    signature: 2,
    tagline: 'Contro 1.e4: solida, con l’alfiere di c8 libero di uscire.',
    plan: [
      "Fai uscire l'alfiere di c8 prima di giocare e6.",
      'Nella variante di spinta attacca il centro bianco con c5.',
      'La tua struttura è solida: non avere fretta, il finale ti piace.',
    ],
    lines: [
      { id: 'spinta', name: 'Variante di spinta', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 O-O Nbc6' },
      { id: 'cambio', name: 'Variante di cambio', moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6' },
      { id: 'classica', name: 'Variante classica', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6' },
      { id: 'fantasia', name: 'Trappola nella Fantasia', trap: true, moves: 'e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1' },
    ],
    notes: {
      'e4 c6': 'Prepari d5 con un pedone pronto a riprendere.',
      'e4 c6 d4 d5': 'Sfidi subito il pedone e4.',
      'e4 c6 d4 d5 e5': 'Il Bianco guadagna spazio e chiude il centro.',
      'e4 c6 d4 d5 e5 Bf5': "L'alfiere esce prima di e6: è tutto il senso della Caro-Kann.",
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6': 'Ora sì: l’alfiere è già fuori.',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5': 'Attacchi la base della catena di pedoni bianca.',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4': 'Sciogli il centro: e5 perde il suo sostegno.',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7': 'Il cavallo difende f5 e lascia libera la strada all’arrocco.',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 O-O Nbc6': 'Pezzi attivi e pressione su d4 ed e5.',
      'e4 c6 d4 d5 exd5 cxd5': 'Riprendi verso il centro: struttura simmetrica e sana.',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6': 'Sviluppi e attacchi d4.',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6': 'Controlli e4 e prepari l’arrocco.',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4': "Anche qui l'alfiere esce prima di e6.",
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7': 'Difendi b7 e tieni tutto collegato.',
      'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6': 'Solido. Continuerai con Bd6 e arrocco.',
      'e4 c6 d4 d5 Nc3 dxe4': 'Cambi in e4 per liberare i tuoi pezzi.',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5': 'Sviluppi attaccando il cavallo.',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6': "Conservi l'alfiere su una buona diagonale.",
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6': "Attento: il Bianco minacciava h5 intrappolando l'alfiere. Gli dai h7.",
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7': 'Sviluppi e impedisci al cavallo di saltare in e5.',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7': 'La casa di fuga era pronta.',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3': 'Cambi volentieri: hai meno spazio, i cambi ti aiutano.',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6': 'Posizione solida, senza debolezze. Poi Ngf6, Be7 e arrocco.',
      'e4 c6 d4 d5 f3': 'La Fantasia: il Bianco difende e4 ma scopre il proprio re.',
      'e4 c6 d4 d5 f3 dxe4': 'Prendi: vuoi aprire la diagonale verso il re.',
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5': 'Il colpo! Il pedone d4 è attaccato e la donna può arrivare in h4.',
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5': "L'errore più naturale del mondo.",
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5 Qh4+': 'Scacco! Il Bianco non ha una buona risposta.',
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5 Qh4+ g3 Qxe4+': 'Doppio attacco: re in e1 e torre in h1.',
      'e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1': 'Torre conquistata.',
    },
  },
  {
    id: 'siciliana',
    name: 'Siciliana',
    side: 'black',
    signature: 2,
    tagline: 'Contro 1.e4: asimmetrica e combattiva, con il Dragone accelerato.',
    plan: [
      "L'alfiere in g7 è il tuo pezzo migliore: tieni aperta la diagonale.",
      'Cambi un pedone laterale (c) con uno centrale (d).',
      'Il tuo gioco è sul lato di donna, lungo la colonna c.',
    ],
    lines: [
      { id: 'dragone', name: 'Dragone accelerato', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O Bb3 d6' },
      { id: 'alapin', name: 'Contro c3 (Alapin)', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6' },
      { id: 'alfiere', name: 'Contro Bc4', moves: 'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6' },
      { id: 'grand-prix', name: 'Contro il Grand Prix', moves: 'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 O-O Nge7 d3 d5' },
    ],
    notes: {
      'e4 c5': 'Controlli d4 senza copiare il Bianco: la partita sarà asimmetrica.',
      'e4 c5 Nf3 Nc6': 'Sviluppi e tieni sotto controllo d4.',
      'e4 c5 Nf3 Nc6 d4 cxd4': 'Pedone laterale contro pedone centrale: un buon affare.',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6': "Prepari l'alfiere in g7, il cuore del Dragone.",
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7': 'La grande diagonale: attacchi subito d4.',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6': 'Sviluppi, attacchi e4 e prepari l’arrocco.',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O': 'Re al sicuro prima di iniziare il gioco attivo.',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O Bb3 d6': "Apri l'alfiere di c8. Poi Bd7, Rc8 e pressione sulla colonna c.",
      'e4 c5 c3': "L'Alapin: il Bianco prepara d4 per avere due pedoni al centro.",
      'e4 c5 c3 Nf6': 'Attacchi e4: il cavallo di b1 non può difenderlo, perché c3 è occupata.',
      'e4 c5 c3 Nf6 e5 Nd5': 'Il cavallo si piazza bene al centro.',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4': 'Cambi prima che il centro diventi troppo forte.',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6': 'Sviluppo e pressione su d4 ed e5.',
      'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6': 'Attacchi e5: il centro bianco va smontato.',
      'e4 c5 Bc4': 'Molto comune ai livelli bassi, ma non è la casa ideale per l’alfiere.',
      'e4 c5 Bc4 e6': "Chiudi la diagonale: l'alfiere in c4 ora guarda un muro.",
      'e4 c5 Bc4 e6 Nf3 d5': "Prendi il centro guadagnando tempo sull'alfiere.",
      'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5': 'Riprendi e apri la strada all’alfiere di c8.',
      'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Bd7': 'Pari lo scacco sviluppando.',
      'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Bd7 Bxd7+ Qxd7': 'La donna riprende e difende d5.',
      'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6': 'Hai spazio al centro e uno sviluppo comodo.',
      'e4 c5 Nc3 Nc6': 'Sviluppi e controlli d4.',
      'e4 c5 Nc3 Nc6 f4': 'Il Grand Prix: il Bianco vuole attaccare sul lato di re.',
      'e4 c5 Nc3 Nc6 f4 g6': "Di nuovo l'alfiere va in g7: stesso schema, meno da ricordare.",
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7': 'Controlli d4 ed e5.',
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6': "Spegni l'alfiere di c4 e prepari d5.",
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 O-O Nge7': 'In e7 il cavallo sostiene d5 e controlla f5.',
      'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 O-O Nge7 d3 d5': 'Il centro è tuo e l’attacco bianco si è fermato.',
    },
  },
  {
    id: 'slava',
    name: 'Slava',
    side: 'black',
    signature: 4,
    tagline: 'Contro 1.d4: la cugina della Caro-Kann, solida e facile da capire.',
    plan: [
      'c6 sostiene d5 e lascia libero l’alfiere di c8.',
      'Porta l’alfiere in f5 o g4 prima di chiudere con e6.',
      'Contro la Londra rispondi con c5: non lasciargli il centro gratis.',
    ],
    lines: [
      { id: 'principale', name: 'Linea principale', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O' },
      { id: 'cambio', name: 'Variante di cambio', moves: 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6 Bd3 Bxd3 Qxd3 Bd6' },
      { id: 'tranquilla', name: 'Contro e3', moves: 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Bb4' },
      { id: 'londra', name: 'Contro la Londra', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6' },
    ],
    notes: {
      'd4 d5': 'Occupi il centro e impedisci e4.',
      'd4 d5 c4 c6': 'Difendi d5 senza chiudere l’alfiere di c8.',
      'd4 d5 c4 c6 Nf3 Nf6': 'Sviluppi e controlli e4.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4': 'Prendi ora: il Bianco dovrà spendere tempo per riprendere.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5': "L'alfiere esce e controlla e4.",
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6': "L'alfiere è fuori: ora puoi chiudere.",
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4': 'Usi la casa b4, indebolita dalla mossa a4.',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O': 'Sviluppo completo e posizione equilibrata.',
      'd4 d5 c4 c6 cxd5 cxd5': 'Riprendi verso il centro: struttura simmetrica.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6': 'Difendi d5 sviluppando.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6': 'Copi lo sviluppo del Bianco, senza rischi.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5': 'Sempre lui: fuori prima di e6.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6': 'Struttura solida.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6 Bd3 Bxd3': 'Cambi un pezzo e semplifichi.',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3 Bf5 Nf3 e6 Bd3 Bxd3 Qxd3 Bd6': 'Proponi un altro cambio: posizione pari.',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5': 'Il Bianco ha chiuso il suo alfiere, tu no.',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6': 'Sostieni d5.',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3': "Cambi l'alfiere attivo del Bianco.",
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7': 'Prepari la spinta liberatrice e5 o c5.',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Bd3 Bxd3 Qxd3 Nbd7 O-O Bb4': 'Metti pressione sul cavallo che sostiene e4. Poi arrocca.',
      'd4 d5 Bf4': 'La Londra: la incontrerai spessissimo online.',
      'd4 d5 Bf4 Nf6': 'Sviluppo naturale.',
      'd4 d5 Bf4 Nf6 e3 c5': 'Attacchi d4: è il modo migliore per dare fastidio alla Londra.',
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6': 'Altra pressione su d4.',
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6': 'Sostieni il centro e apri l’alfiere di f8.',
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6': "Contesti l'alfiere più forte del Bianco.",
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O': 'Re al sicuro.',
      'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6': 'Difendi c5 e prepari l’alfiere in b7.',
    },
  },
];

/** Tempting moves that the lines do not play, and why. Keyed like the notes, by the moves played before. */
export interface Alternative {
  move: string;
  why: string;
}

export const ALTERNATIVES: Record<string, Record<string, Alternative[]>> = {
  italiana: {
    'e4 e5': [
      { move: 'Qh5', why: 'Attacchi e5 con la donna, ma dopo Nc6 e poi g6 o Nf6 dovrai rimuoverla, e il Nero si sviluppa gratis.' },
      { move: 'Bc4', why: 'Giocabile, ma Nf3 è più attiva: sviluppa e attacca subito e5, quindi il Nero deve reagire.' },
    ],
    'e4 e5 Nf3 Nc6': [
      { move: 'Nxe5', why: 'Il pedone e5 è difeso dal cavallo: dopo Nxe5 hai dato un cavallo per un pedone.' },
      { move: 'Bb5', why: 'È la Spagnola: fortissima, ma con molta più teoria da ricordare. L’Italiana è più immediata.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 Bc5': [
      { move: 'Ng5', why: 'Vorresti f7, ma la donna in d8 vede g5: Qxg5 e perdi il cavallo.' },
      { move: 'Nxe5', why: 'e5 è ancora difeso: Nxe5 e resti con un pezzo in meno.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 Nf6': [
      { move: 'Ng5', why: 'Attacca f7 ed è giocabile, ma dopo d5 la partita diventa molto tattica. Con d3 hai una posizione più facile da gestire.' },
      { move: 'Nc3', why: 'Naturale, ma permette il trucco Nxe4: se riprendi, d5 attacca insieme cavallo e alfiere.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4': [
      { move: 'e5', why: 'Attacca il cavallo, ma il Nero risponde d5 e attacca il tuo alfiere. Con cxd4 ottieni il centro senza complicazioni.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+': [
      { move: 'Nc3', why: 'Si gioca, ma dopo Nxe4 devi sacrificare materiale per l’attacco. Bd2 è più solida.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5': [
      { move: 'g4', why: 'Scaccia l’alfiere e va bene, ma qui c’è di molto meglio: guarda f7 e la casa d5.' },
    ],
    'e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1': [
      { move: 'Nxd1', why: 'Riprendi un alfiere per una donna: troppo poco. Prima di riprendere, controlla sempre gli scacchi.' },
    ],
  },
  vienna: {
    'e4 e5': [
      { move: 'Nf3', why: 'È la strada dell’Italiana, ottima. Nella Vienna però vuoi il pedone f libero di avanzare.' },
      { move: 'f4', why: 'È il gambetto di re: giocabile, ma scopri il re prima di aver sviluppato un pezzo.' },
    ],
    'e4 e5 Nc3 Nf6 f4 exf4': [
      { move: 'Nf3', why: 'Sviluppa, ma lascia tranquillo il cavallo in f6. Con e5 lo scacci subito e guadagni tempo.' },
      { move: 'd4', why: 'Occupa il centro, ma dopo Bb4 il pedone e4 va in difficoltà. Prima caccia via il cavallo.' },
    ],
    'e4 e5 Nc3 Nf6 f4 d5': [
      { move: 'exd5', why: 'Cambi un pedone senza guadagnare nulla. Con fxe5 invece attacchi subito il cavallo.' },
    ],
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4': [
      { move: 'Nxe4', why: 'Dopo dxe4 il pedone nero ti toglie f3, la casa naturale del cavallo.' },
    ],
  },
  'gambetto-donna': {
    'd4 d5': [
      { move: 'Nc3', why: 'Blocca il pedone c, che ti serve proprio per attaccare d5 con c4.' },
      { move: 'e4', why: 'dxe4 e hai un pedone in meno. È un vero gambetto, molto più rischioso.' },
    ],
    'd4 d5 c4 dxc4': [
      { move: 'Qa4+', why: 'Riprendi il pedone, ma esponi presto la donna. Con e3 lo riprende l’alfiere, che così si sviluppa.' },
      { move: 'e4', why: 'Ambiziosa e forte, ma il grande centro va difeso con precisione. e3 è più semplice.' },
    ],
    'd4 d5 c4 e6 Nc3 Nf6': [
      { move: 'cxd5', why: 'È la variante di cambio: buona, ma dopo exd5 liberi l’alfiere di c8. Qui mantieni la pressione.' },
      { move: 'c5', why: 'Togli pressione da d5: il Nero è tranquillo e colpirà la tua catena con b6 o e5.' },
    ],
    'd4 d5 c4 dxc4 e3 b5': [
      { move: 'Nc3', why: 'Sviluppa, ma dà al Nero il tempo di consolidare. a4 colpisce la catena prima che sia pronta.' },
    ],
  },
  'caro-kann': {
    'e4': [
      { move: 'e5', why: 'Ottima mossa, ma porta ad aperture come l’Italiana. Qui alleni la Caro-Kann.' },
      { move: 'd5', why: 'Dopo exd5 Qxd5 Nc3 la tua donna viene attaccata. c6 prepara d5 proprio per riprendere di pedone.' },
    ],
    'e4 c6 d4 d5 e5': [
      { move: 'e6', why: 'Chiudi in casa l’alfiere di c8. Prima fallo uscire in f5, poi gioca e6.' },
    ],
    'e4 c6 d4 d5 exd5': [
      { move: 'Qxd5', why: 'La donna esce presto e Nc3 la attacca guadagnando tempo. Il pedone c6 è lì apposta per riprendere.' },
    ],
    'e4 c6 d4 d5 Nc3': [
      { move: 'Nf6', why: 'Il Bianco spinge e5 e il tuo cavallo deve muoversi di nuovo.' },
      { move: 'e6', why: 'Diventa una Francese con un tempo in meno, e l’alfiere di c8 resta chiuso.' },
    ],
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4': [
      { move: 'e6', why: 'Dopo h5 l’alfiere in g6 non ha una casa sicura e lo perdi.' },
    ],
    'e4 c6 d4 d5 f3 dxe4 fxe4': [
      { move: 'Nf6', why: 'Attacca e4, ma il Bianco può spingere e5. Con e5 colpisci tu il centro e apri la strada alla donna.' },
    ],
  },
  siciliana: {
    'e4': [
      { move: 'e5', why: 'Ottima mossa, ma la partita resta simmetrica. Con c5 cerchi un gioco più sbilanciato.' },
    ],
    'e4 c5 Nf3 Nc6 d4': [
      { move: 'Nxd4', why: 'Dopo Nxd4 cxd4 Qxd4 la donna bianca domina il centro e non hai più un cavallo per scacciarla.' },
    ],
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4': [
      { move: 'e5', why: 'Attacchi il cavallo, ma nessun tuo pedone potrà più controllare d5: una debolezza che resta.' },
      { move: 'Nxd4', why: 'Porti la donna bianca al centro e non hai più il cavallo di c6 per attaccarla.' },
    ],
    'e4 c5 c3': [
      { move: 'Nc6', why: 'Gli lasci costruire il centro con d4. Nf6 attacca subito e4, che il cavallo di b1 non può difendere.' },
    ],
    'e4 c5 c3 Nf6 e5': [
      { move: 'Ng8', why: 'Hai mosso il cavallo due volte per tornare a casa. In d5 è al centro e lavora.' },
      { move: 'Ne4', why: 'In e4 il cavallo è in trappola: d3 lo attacca e non ha case sicure.' },
    ],
    'e4 c5 Bc4': [
      { move: 'Nc6', why: 'Giocabile, ma e6 toglie subito ogni mira all’alfiere in c4 e prepara d5.' },
    ],
  },
  slava: {
    'd4 d5 c4': [
      { move: 'dxc4', why: 'Accetti il gambetto: giocabile, ma cedi il centro al Bianco.' },
      { move: 'Nf6', why: 'Dopo cxd5 Nxd5 il Bianco prende il centro con e4, guadagnando tempo sul cavallo.' },
      { move: 'e6', why: 'Solida, ma chiude l’alfiere di c8. Con c6 resta libero.' },
    ],
    'd4 d5 c4 c6 Nf3 Nf6 Nc3': [
      { move: 'Bf5', why: 'Sembra naturale, ma dopo cxd5 e Qb3 il Bianco attacca insieme b7 e d5.' },
      { move: 'e6', why: 'È la Semi-Slava: valida, ma chiude l’alfiere di c8 e ha molta teoria.' },
    ],
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4': [
      { move: 'b5', why: 'Vorresti tenere il pedone, ma axb5 cxb5 Nxb5 smonta la catena.' },
    ],
    'd4 d5 c4 c6 cxd5': [
      { move: 'Qxd5', why: 'Nc3 attacca la donna e il Bianco guadagna un tempo. Riprendi di pedone.' },
    ],
    'd4 d5 Bf4 Nf6 e3': [
      { move: 'e6', why: 'Solida ma passiva. c5 attacca subito d4 e mette pressione alla Londra.' },
    ],
  },
};

export const alternativesAt = (opening: Opening, played: string[]): Alternative[] =>
  ALTERNATIVES[opening.id]?.[played.join(' ')] ?? [];

export const findOpening = (id: string) => OPENINGS.find((opening) => opening.id === id);

export const lineMoves = (line: Line) => line.moves.split(' ');

/** Explanation for the position reached after `count` half-moves of a line. */
export const noteAt = (opening: Opening, line: Line, count: number): string | undefined =>
  opening.notes[lineMoves(line).slice(0, count).join(' ')];

export const isPlayerMove = (opening: Opening, index: number) => (index % 2 === 0) === (opening.side === 'white');
