/* ════════════════════════════════════════════════════════════════
   ui/dr-strong.js – Stop-Motion-Animation fuer Dr. Strong

   RESET-STAND (Neustart mit 16:9-Format):
   Nur EINE Sequenz aktiv (idle als statisches Test-Bild).
   Sobald die neuen Frame-Sets fertig sind, hier ergaenzen.


   ═══════════════════════════════════════════════════════════════════
   FRAME-DATEIEN – Konvention
   ═══════════════════════════════════════════════════════════════════

   Standard: assets/images/drstrong/{sequenz-name}/01.png, 02.png ...
   Erweitert: filePrefix / padding / startFrame anpassen


   ═══════════════════════════════════════════════════════════════════
   SEQUENZ-FELDER
   ═══════════════════════════════════════════════════════════════════

     frames        Anzahl Frames (ODER frameList fuer nicht-durchgehende)
     frameList     Array mit expliziten Frame-Nummern (z.B. [0, 15, 17, ...])
     fps           Geschwindigkeit als Default (wenn keine delays)
     delays        Optional: Array mit ms pro Frame
     loop          true = wiederholt sich endlos
     danach        Optional: naechste Sequenz nach One-Shot-Ende
     filePrefix    Optional: Prefix vor der Nummer (default: '')
     padding       Optional: Ziffern-Anzahl (default: 2)
     startFrame    Optional: erste Frame-Nummer (default: 1)
     ordner        Optional: Ordner-Name (default: Sequenz-Name)
     pfadOverride  Optional: statischer Bildpfad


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
     SEQUENZEN-KONFIGURATION (aktuell nur Mock-idle)
  ══════════════════════════════════════════════════════════════════ */
  var SEQUENZEN = {

    'idle': {
      // 40 Frames (frame_000.png bis frame_039.png), endloser Loop
      frames: 40,
      fps: 10,
      loop: true,
      filePrefix: 'frame_',
      padding: 3,
      startFrame: 0
    }

  };


  /* ════════════════════════════════════════════════════════════════
     SCREEN → SEQUENZ MAPPING (aktuell leer, fallback auf 'idle')
  ══════════════════════════════════════════════════════════════════ */
  var SCREEN_SEQUENZEN = {
    // 'quiz':   'quiz_intro',
    // 'stack':  'stack',
    // 'wissen': 'wissen'
  };


  /* ════════════════════════════════════════════════════════════════
     STATE (privat)
  ══════════════════════════════════════════════════════════════════ */
  var $img            = null;
  var aktuelleSeq     = null;
  var aktuellerFrame  = 0;
  var timerId         = null;
  var endeCallback    = null;
  var preloadedSeq    = {};


  /* ════════════════════════════════════════════════════════════════
     HELPER
  ══════════════════════════════════════════════════════════════════ */
  function anzahlFrames(seq) {
    if (Array.isArray(seq.frameList)) return seq.frameList.length;
    return seq.frames || 0;
  }

  function framePfad(seqName, frameNr) {
    var seq = SEQUENZEN[seqName];
    if (!seq) return null;
    if (seq.pfadOverride) return seq.pfadOverride;

    var ordner  = seq.ordner || seqName;
    var prefix  = seq.filePrefix || '';
    var padding = seq.padding || 2;

    var dateiNr;
    if (Array.isArray(seq.frameList)) {
      dateiNr = seq.frameList[frameNr - 1];
    } else {
      var offset = (seq.startFrame || 1) - 1;
      dateiNr = frameNr + offset;
    }

    var nr = String(dateiNr);
    while (nr.length < padding) nr = '0' + nr;

    return 'assets/images/drstrong/' + ordner + '/' + prefix + nr + '.png';
  }

  function naechsterDelay() {
    var seq = SEQUENZEN[aktuelleSeq];
    if (!seq) return 1000;
    var n = anzahlFrames(seq);
    if (Array.isArray(seq.delays)) {
      if (seq.delays.length !== n) {
        console.warn('DrStrong: delays-Laenge passt nicht zu frames');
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
     PUBLIC API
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

  function stoppe() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function init() {
    $img = document.querySelector('.dr-strong');
    if (!$img) {
      console.warn('DrStrong.init: <img class="dr-strong"> nicht gefunden');
      return;
    }
    // Screen-Wechsel-Hook (aktuell inaktiv weil SCREEN_SEQUENZEN leer)
    document.addEventListener('v3:screenWechsel', function (ev) {
      var screen = ev && ev.detail && ev.detail.screen;
      var seq = SCREEN_SEQUENZEN[screen] || 'idle';
      spiele(seq);
    });
    spiele('idle');
    console.log('✓ DrStrong bereit (Sequenz: idle)');
  }


  return {
    init:             init,
    spiele:           spiele,
    stoppe:           stoppe,
    aktuelleSequenz:  function () { return aktuelleSeq; }
  };

})();
