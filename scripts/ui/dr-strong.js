/* ════════════════════════════════════════════════════════════════
   ui/dr-strong.js – Stop-Motion-Animation fuer Dr. Strong

   Frame-per-Frame-Animation des Charakters mit event-getriebener
   Sequenz-Steuerung. Wechsel zwischen Sequenzen via API-Aufruf
   ODER automatisch beim Screen-Wechsel (siehe SCREEN_SEQUENZEN).


   ═══════════════════════════════════════════════════════════════════
   FRAME-DATEIEN
   ═══════════════════════════════════════════════════════════════════

   Standard-Konvention:
     assets/images/drstrong/{sequenz-name}/01.png, 02.png ...

   Mit erweiterter Konvention (siehe filePrefix / padding / startFrame):
     assets/images/drstrong/quiz/frame_009.png, frame_010.png ...


   ═══════════════════════════════════════════════════════════════════
   SEQUENZ-FELDER
   ═══════════════════════════════════════════════════════════════════

     frames        Anzahl Frame-Dateien
     fps           Geschwindigkeit als Default (nur wenn kein delays da)
     delays        Optional: Array mit ms pro Frame (Laenge = frames)
     loop          true = wiederholt sich endlos
     danach        Optional: naechste Sequenz nach One-Shot-Ende

     filePrefix    Optional: Prefix vor der Nummer (default: '')
                   z.B. 'frame_' -> "frame_09.png"
     padding       Optional: Ziffern-Anzahl (default: 2)
                   z.B. 3 -> "009.png"
     startFrame    Optional: erste Frame-Nummer (default: 1)
                   z.B. 9 -> beginnt bei 09.png (frames zaehlt weiter)

     pfadOverride  Optional: statischer Bildpfad (fuer Mock)


   ═══════════════════════════════════════════════════════════════════
   PUBLIC API
   ═══════════════════════════════════════════════════════════════════

   DrStrong.spiele('idle')
   DrStrong.spiele('quiz_success', { amEnde: function() {} })
   DrStrong.stoppe()
   DrStrong.aktuelleSequenz()
══════════════════════════════════════════════════════════════════ */

window.DrStrong = (function () {
  'use strict';


  /* ════════════════════════════════════════════════════════════════
     SEQUENZEN-KONFIGURATION
  ══════════════════════════════════════════════════════════════════ */
  var SEQUENZEN = {

    'idle': {
      // Nicht-durchgehende Frame-Liste (mit Luecken)
      // Dateien: DrSTRONG_atmen000.png ... DrSTRONG_atmen120.png (Auswahl)
      frameList: [
        0, 15, 17, 20, 21, 22, 23,
        29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
        40, 41, 42, 43, 44, 45, 46,
        60, 61, 62, 63, 64, 65, 66, 67, 68, 69,
        91, 92, 93, 94, 98, 99,
        100, 106, 107,
        112, 115, 116, 118, 119, 120
      ],
      fps: 24,
      loop: true,
      filePrefix: 'DrSTRONG_atmen',
      padding: 3
    },

    'quiz_intro': {
      // Intro: Frame 009 bis 086 (78 Frames), laeuft einmal durch
      // Danach automatisch in quiz_loop wechseln
      frames: 78,
      fps: 24,
      loop: false,
      danach: 'quiz_loop',
      ordner: 'quiz',            // teilen sich den quiz/-Ordner mit quiz_loop
      filePrefix: 'frame_',
      padding: 3,
      startFrame: 9
    },

    'quiz_loop': {
      // Loop: Frame 076 bis 086 (11 Frames), wiederholt sich endlos
      frames: 11,
      fps: 24,
      loop: true,
      ordner: 'quiz',            // gleicher Ordner wie quiz_intro
      filePrefix: 'frame_',
      padding: 3,
      startFrame: 76
    }

    // Weitere Sequenzen als Vorlage:
    //
    // 'point': {
    //   frames: 6, fps: 10, loop: false, danach: 'idle',
    //   delays: [100, 80, 80, 300, 200, 150]
    // },
    //
    // 'quiz_success': {
    //   frames: 12, fps: 8, loop: false, danach: 'idle'
    // }

  };


  /* ════════════════════════════════════════════════════════════════
     SCREEN → SEQUENZ MAPPING
     ──────────────────────────────────────────────────────────────
     Beim Screen-Wechsel wechselt Dr Strong automatisch die Sequenz.
     Fehlt ein Screen hier -> Fallback auf 'idle'.
  ══════════════════════════════════════════════════════════════════ */
  var SCREEN_SEQUENZEN = {
    'quiz': 'quiz_intro'   // Screen "quiz" startet mit Intro,
                           // das automatisch in quiz_loop wechselt (siehe danach)
    // 'stack':  'stack',
    // 'wissen': 'wissen'
  };


  /* ════════════════════════════════════════════════════════════════
     STATE (privat)
  ══════════════════════════════════════════════════════════════════ */
  var $img            = null;
  var aktuelleSeq     = null;
  var aktuellerFrame  = 0;   /* 1-basiert */
  var timerId         = null;
  var endeCallback    = null;
  var preloadedSeq    = {};


  /* ════════════════════════════════════════════════════════════════
     HELPER – wie viele Frames hat eine Sequenz?
     Nutzt frameList.length falls gesetzt, sonst seq.frames.
  ══════════════════════════════════════════════════════════════════ */
  function anzahlFrames(seq) {
    if (Array.isArray(seq.frameList)) return seq.frameList.length;
    return seq.frames || 0;
  }


  /* ════════════════════════════════════════════════════════════════
     HELPER – Frame-Pfad bestimmen
     ──────────────────────────────────────────────────────────────
     Zwei Modi:
     - frameList gesetzt: Datei-Nummer kommt aus dem Array
       (z.B. [0, 15, 17, 20, ...] fuer nicht-durchgehende Frames)
     - sonst: Standard-Zaehlung mit startFrame + Offset
  ══════════════════════════════════════════════════════════════════ */
  function framePfad(seqName, frameNr) {
    var seq = SEQUENZEN[seqName];
    if (!seq) return null;

    if (seq.pfadOverride) return seq.pfadOverride;

    var ordner  = seq.ordner || seqName;
    var prefix  = seq.filePrefix || '';
    var padding = seq.padding    || 2;

    // Tatsaechliche Datei-Nummer bestimmen
    var dateiNr;
    if (Array.isArray(seq.frameList)) {
      // frameNr ist 1-basiert -> Array 0-basiert
      dateiNr = seq.frameList[frameNr - 1];
    } else {
      var offset = (seq.startFrame || 1) - 1;
      dateiNr = frameNr + offset;
    }

    // Padding via String
    var nr = String(dateiNr);
    while (nr.length < padding) nr = '0' + nr;

    return 'assets/images/drstrong/' + ordner + '/' + prefix + nr + '.png';
  }


  /* ════════════════════════════════════════════════════════════════
     HELPER – Delay bis zum naechsten Frame
  ══════════════════════════════════════════════════════════════════ */
  function naechsterDelay() {
    var seq = SEQUENZEN[aktuelleSeq];
    if (!seq) return 1000;

    var n = anzahlFrames(seq);
    if (Array.isArray(seq.delays)) {
      if (seq.delays.length !== n) {
        console.warn(
          'DrStrong: delays von "' + aktuelleSeq + '" hat ' +
          seq.delays.length + ' Eintraege, sollte ' + n +
          ' haben. Falle auf fps zurueck.'
        );
      } else {
        var d = seq.delays[aktuellerFrame - 1];
        if (typeof d === 'number' && d > 0) return d;
      }
    }
    return 1000 / (seq.fps || 6);
  }


  function planeNaechstenTick() {
    timerId = setTimeout(tick, naechsterDelay());
  }


  /* ════════════════════════════════════════════════════════════════
     PRELOAD – alle Frames einer Sequenz vorab in Browser-Cache
  ══════════════════════════════════════════════════════════════════ */
  function preload(seqName) {
    if (preloadedSeq[seqName]) return;
    var seq = SEQUENZEN[seqName];
    if (!seq) return;
    var n = anzahlFrames(seq);
    for (var i = 1; i <= n; i++) {
      var tmp = new Image();
      tmp.src = framePfad(seqName, i);
    }
    preloadedSeq[seqName] = true;
  }


  /* ════════════════════════════════════════════════════════════════
     TICK – schaltet auf naechsten Frame
  ══════════════════════════════════════════════════════════════════ */
  function tick() {
    var seq = SEQUENZEN[aktuelleSeq];
    if (!seq) return;

    aktuellerFrame++;

    if (aktuellerFrame > anzahlFrames(seq)) {
      if (seq.loop) {
        aktuellerFrame = 1;
      } else {
        var cb = endeCallback;
        endeCallback = null;
        if (typeof cb === 'function') cb();

        if (seq.danach) {
          spiele(seq.danach);
        } else {
          stoppe();
        }
        return;
      }
    }

    $img.src = framePfad(aktuelleSeq, aktuellerFrame);
    planeNaechstenTick();
  }


  /* ════════════════════════════════════════════════════════════════
     PUBLIC: spiele()
  ══════════════════════════════════════════════════════════════════ */
  function spiele(seqName, opts) {
    if (!$img) {
      console.warn('DrStrong: <img class="dr-strong"> nicht im DOM');
      return;
    }
    var seq = SEQUENZEN[seqName];
    if (!seq) {
      console.warn('DrStrong: Sequenz "' + seqName + '" nicht definiert');
      return;
    }

    // Wenn die Sequenz eh schon laeuft: nichts tun (verhindert Restart-Flackern)
    if (aktuelleSeq === seqName && timerId !== null) return;

    stoppe();

    preload(seqName);
    aktuelleSeq    = seqName;
    aktuellerFrame = 1;
    endeCallback   = (opts && opts.amEnde) ? opts.amEnde : null;

    $img.src = framePfad(seqName, 1);

    if (anzahlFrames(seq) <= 1) {
      if (endeCallback) {
        var cb = endeCallback;
        endeCallback = null;
        setTimeout(cb, 0);
      }
      return;
    }

    planeNaechstenTick();
  }


  /* ════════════════════════════════════════════════════════════════
     PUBLIC: stoppe()
  ══════════════════════════════════════════════════════════════════ */
  function stoppe() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }


  /* ════════════════════════════════════════════════════════════════
     PUBLIC: init()
     ──────────────────────────────────────────────────────────────
     - Findet das <img>-Element
     - Startet Idle-Loop
     - Horcht auf Screen-Wechsel (v3:screenWechsel-Event)
  ══════════════════════════════════════════════════════════════════ */
  function init() {
    $img = document.querySelector('.dr-strong');
    if (!$img) {
      console.warn('DrStrong.init: <img class="dr-strong"> nicht gefunden');
      return;
    }

    // Screen-Wechsel-Hook: passende Sequenz starten
    document.addEventListener('v3:screenWechsel', function (ev) {
      var screen = ev && ev.detail && ev.detail.screen;
      var seq = SCREEN_SEQUENZEN[screen] || 'idle';
      spiele(seq);
    });

    // Initial: Idle-Loop starten
    spiele('idle');
    console.log('✓ DrStrong bereit (Sequenz: idle)');
  }


  /* ════════════════════════════════════════════════════════════════
     EXPORT
  ══════════════════════════════════════════════════════════════════ */
  return {
    init:             init,
    spiele:           spiele,
    stoppe:           stoppe,
    aktuelleSequenz:  function () { return aktuelleSeq; }
  };

})();
