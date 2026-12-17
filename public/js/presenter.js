/**
 * Capibara Of The Year (COTY) — Presentador Capibara Broadcast (Ventana Emergente)
 * Escenario teatral con reflectores, subtítulos tipo transmisión en vivo,
 * ecualizador simétrico, tamboras intensas y lluvia de confeti dorado al anunciar.
 */

window.COTYPresenter = (function () {
  let audioEl = null;
  let applauseEl = null;
  let audioCtx = null;
  let drumTimer = null;
  let typewriterTimer = null;
  let queue = [];
  let queueIndex = 0;
  let currentCat = null;
  let currentWinner = null;
  let onRevealCallback = null;

  function encodeAudioPath(folder, filename) {
    return `/audio/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;
  }

  function extractClipNumber(nominee, fallbackIndex = 0) {
    const match = String(nominee?.name || '').match(/#(\d+)/);
    if (match) return parseInt(match[1], 10);
    return fallbackIndex + 1;
  }

  const CLIP_CAPTIONS = {
    1: '¡capi_emi_zaza con su clip de GTA V!',
    2: '¡CapiBartoFusi con su clip de la trompeta!',
    3: '¡CapiBartoFusi con su clip cuando a Yocapi se le cayó la cámara!',
    4: '¡CapiLuisXaviHDX con su clip cuando Yocapi reinició el Five Nights at Freddy\'s!',
    5: '¡Feru1416 con su clip asustando a Yocapi!',
    6: '¡tolmenta_zuki con su clip cuando Yocapi se pelea con su cama!'
  };

  const CATEGORY_AUDIO_CONFIG = {
    'clip-del-ano': {
      folder: 'año',
      mode: 'clip_num',
      intro1: 'Empezamos con la categoría número uno en esta noche, llamada: ¡Clip del Año!'
    },
    'mejor-generador-conversacion': {
      folder: 'conversación',
      mode: 'name',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Mejor Generador de Conversación!'
    },
    'mejor-og-activo': {
      folder: 'og',
      mode: 'name',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Mejor OG Activo!'
    },
    'mejor-creador-clips': {
      folder: 'creadorclips',
      mode: 'name',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Mejor Creador de Clips!'
    },
    'fail-del-ano': {
      folder: 'fail',
      mode: 'clip_num',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Fail del Año!'
    },
    'mejor-oportunista-blerp': {
      folder: 'blerp',
      mode: 'name',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Mejor Oportunista de Blerp!'
    },
    'mejor-artista': {
      folder: 'artista',
      mode: 'name',
      intro1: 'Continuando con la siguiente categoría llamada: ¡Mejor Artista!'
    },
    'mejor-mod-del-ano': {
      folder: 'mod',
      mode: 'name',
      intro1: 'Y para finalizar con la siguiente categoría llamada: ¡Moderador del Año!'
    }
  };

  function buildTracksForCategory(cat, winner, winnerIdx) {
    const catTitle = cat?.title || 'esta categoría';
    const cfg = CATEGORY_AUDIO_CONFIG[cat?.id];

    if (cfg) {
      let winnerFilename = '';
      let winnerCaption = '';

      if (cfg.mode === 'clip_num') {
        const clipNum = extractClipNumber(winner, winnerIdx);
        winnerFilename = `#${clipNum}.mp3`;
        if (cat.id === 'clip-del-ano' && CLIP_CAPTIONS[clipNum]) {
          winnerCaption = CLIP_CAPTIONS[clipNum];
        } else {
          const authorText = winner?.author ? `${winner.author} (${winner.name})` : (winner?.name || `Fail #${clipNum}`);
          winnerCaption = `👑 ¡${authorText}!`;
        }
      } else {
        const rawName = String(winner?.author || winner?.name || '').trim();
        winnerFilename = `${rawName}.mp3`;
        winnerCaption = `👑 ¡El ganador de ${catTitle} es ${rawName}!`;
      }

      return [
        {
          type: 'audio',
          stepLabel: 'INTRODUCCIÓN',
          url: encodeAudioPath(cfg.folder, '1.mp3'),
          caption: cfg.intro1,
          revealWinner: false
        },
        {
          type: 'audio',
          stepLabel: 'EL ANUNCIO',
          url: encodeAudioPath(cfg.folder, '2.mp3'),
          caption: '¡Y el ganador es...!',
          revealWinner: false
        },
        {
          type: 'drumroll',
          stepLabel: 'SUSPENSO',
          durationMs: 2500,
          caption: '🥁 *Redoble de tambores*',
          revealWinner: false
        },
        {
          type: 'audio',
          stepLabel: 'GANADOR OFICIAL',
          url: encodeAudioPath(cfg.folder, winnerFilename),
          caption: winnerCaption,
          revealWinner: true
        }
      ];
    }

    return [
      {
        type: 'drumroll',
        stepLabel: 'SUSPENSO',
        durationMs: 2500,
        caption: `🥁 ¡Redoble de tambores! El ganador de ${catTitle} está a punto de revelarse...`,
        revealWinner: false
      }
    ];
  }

  // ─── Síntesis de Tamboras + Platillo con Web Audio API ─────────────────────
  function playDrumroll(durationMs = 2500) {
    return new Promise((resolve) => {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
          drumTimer = setTimeout(resolve, durationMs);
          return;
        }
        if (!audioCtx) audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }

        const now = audioCtx.currentTime;
        const totalSec = durationMs / 1000;
        const sampleRate = audioCtx.sampleRate;
        const noiseLen = Math.floor(sampleRate * 0.12);
        const noiseBuffer = audioCtx.createBuffer(1, noiseLen, sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) {
          output[i] = Math.random() * 2 - 1;
        }

        const hits = 36;
        for (let i = 0; i < hits; i++) {
          const progress = i / hits;
          const t = now + progress * (totalSec - 0.25);
          const vol = 0.08 + Math.pow(progress, 1.5) * 0.48;

          const src = audioCtx.createBufferSource();
          src.buffer = noiseBuffer;

          const filter = audioCtx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 900 + progress * 550;
          filter.Q.value = 1.2;

          const gain = audioCtx.createGain();
          gain.gain.setValueAtTime(vol, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(audioCtx.destination);
          src.start(t);

          if (i % 4 === 0) {
            const osc = audioCtx.createOscillator();
            const kGain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(125, t);
            osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
            kGain.gain.setValueAtTime(0.3 + progress * 0.35, t);
            kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
            osc.connect(kGain);
            kGain.connect(audioCtx.destination);
            osc.start(t);
            osc.stop(t + 0.16);
          }
        }

        // Platillo brillante al momento del anuncio
        const crashTime = now + totalSec - 0.12;
        const crashLen = Math.floor(sampleRate * 1.15);
        const crashBuffer = audioCtx.createBuffer(1, crashLen, sampleRate);
        const crashData = crashBuffer.getChannelData(0);
        for (let i = 0; i < crashLen; i++) {
          crashData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.34));
        }
        const crashSrc = audioCtx.createBufferSource();
        crashSrc.buffer = crashBuffer;
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3200;
        const cGain = audioCtx.createGain();
        cGain.gain.setValueAtTime(0.45, crashTime);
        cGain.gain.exponentialRampToValueAtTime(0.001, crashTime + 1.05);
        crashSrc.connect(hp);
        hp.connect(cGain);
        cGain.connect(audioCtx.destination);
        crashSrc.start(crashTime);

        drumTimer = setTimeout(resolve, durationMs);
      } catch (_) {
        drumTimer = setTimeout(resolve, durationMs);
      }
    });
  }

  function playApplause() {
    try {
      if (applauseEl) {
        applauseEl.pause();
        applauseEl = null;
      }
      applauseEl = new Audio('/audio/aplausos.mp3');
      applauseEl.volume = 0.9;
      applauseEl.play().catch(() => {});
    } catch (_) {}
  }

  // ─── Confeti Dorado Ligero en Canvas ───────────────────────────────────────
  function launchGoldConfetti() {
    const canvas = document.getElementById('pres-confetti');
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width || 540;
    canvas.height = rect.height || 520;
    const ctx = canvas.getContext('2d');

    const colors = ['#e8c782', '#ffffff', '#c9a45c', '#fde68a', '#9146ff'];
    const particles = Array.from({ length: 70 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 9 - 2,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 12
    }));

    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.rot += p.vRot;
        if (p.y < canvas.height + 20) alive = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }
      frame++;
      if (alive && frame < 140) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    tick();
  }

  function typewriteCaption(text) {
    if (typewriterTimer) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
    const el = document.getElementById('pres-speech');
    if (!el) return;
    const full = String(text || '');
    el.textContent = '';
    let i = 0;
    typewriterTimer = setInterval(() => {
      i += 2;
      el.textContent = full.slice(0, i);
      if (i >= full.length) {
        clearInterval(typewriterTimer);
        typewriterTimer = null;
      }
    }, 22);
  }

  function ensureDOM() {
    if (document.getElementById('capibara-presenter')) return;
    const el = document.createElement('div');
    el.id = 'capibara-presenter';
    el.className = 'modal-backdrop presenter-modal-backdrop';
    el.style.display = 'none';
    el.innerHTML = `
      <div class="modal-card presenter-modal-card">
        <div class="pres-spotlight pres-spot-left" aria-hidden="true"></div>
        <div class="pres-spotlight pres-spot-right" aria-hidden="true"></div>
        <canvas id="pres-confetti" class="pres-confetti-canvas" aria-hidden="true"></canvas>

        <button type="button" class="modal-close" id="pres-close" aria-label="Cerrar presentador" style="z-index:5;">✕</button>

        <div class="presenter-broadcast-bar">
          <span class="pres-live-pill"><span class="pres-live-dot"></span> TRANSMISIÓN EN VIVO</span>
          <span class="pres-step-badge" id="pres-step-badge">CEREMONIA</span>
        </div>

        <div class="presenter-modal-header">
          <div class="presenter-cat" id="pres-cat">CATEGORÍA</div>
        </div>

        <div class="presenter-center-stage">
          <div class="presenter-avatar-wrap" id="pres-avatar-wrap">
            <span class="pres-ring ring-1"></span>
            <span class="pres-ring ring-2"></span>
            <img src="/img/coty-logo.jpg" alt="Capibara Presentador" class="presenter-avatar">
            <span class="pres-mic-badge" aria-hidden="true">🎙️</span>
          </div>

          <div class="pres-eq-wide" id="pres-eq" aria-hidden="true">
            <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
          </div>

          <div class="presenter-subtitle-box">
            <span class="pres-sub-speaker">CAPIBARA HOST</span>
            <p class="presenter-speech-text" id="pres-speech">Preparando escenario...</p>
          </div>
        </div>

        <div class="presenter-winner-spot" id="pres-winner-spot" style="display: none;">
          <img src="/img/coty-logo.jpg" alt="Ganador" id="pres-winner-img" class="pres-winner-img">
          <div class="pres-winner-meta">
            <span class="pres-winner-label">👑 GANADOR OFICIAL · COTY 2026</span>
            <strong id="pres-winner-name">-</strong>
          </div>
        </div>

        <div class="presenter-controls">
          <button type="button" class="tga-btn tga-btn-gold" id="pres-play-btn">▶ REPRODUCIR</button>
          <button type="button" class="tga-btn tga-btn-outline" id="pres-replay-btn">↻ REPETIR</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);

    document.getElementById('pres-close').addEventListener('click', stopAndClose);
    el.addEventListener('click', (e) => {
      if (e.target.id === 'capibara-presenter') stopAndClose();
    });
    document.getElementById('pres-play-btn').addEventListener('click', togglePlayPause);
    document.getElementById('pres-replay-btn').addEventListener('click', () => {
      if (currentCat && currentWinner) {
        present(currentCat, currentWinner, 0, { onReveal: onRevealCallback });
      }
    });
  }

  function setSpeakingState(speaking, isDrum = false) {
    const wrap = document.getElementById('pres-avatar-wrap');
    const eq = document.getElementById('pres-eq');
    const btn = document.getElementById('pres-play-btn');
    const card = document.querySelector('.presenter-modal-card');
    if (wrap) {
      wrap.classList.toggle('is-speaking', speaking);
      wrap.classList.toggle('is-drumroll', isDrum);
    }
    if (eq) eq.classList.toggle('is-speaking', speaking);
    if (card) card.classList.toggle('is-drum-flash', isDrum);
    if (btn) btn.textContent = speaking ? '⏸ PAUSAR' : '▶ REPRODUCIR';
  }

  function showWinnerSpot(show) {
    const spot = document.getElementById('pres-winner-spot');
    if (!spot) return;
    if (!show || !currentWinner) {
      spot.style.display = 'none';
      return;
    }
    const alreadyShown = spot.style.display === 'flex';
    const imgEl = document.getElementById('pres-winner-img');
    const nameEl = document.getElementById('pres-winner-name');
    imgEl.src = currentWinner.image_url || '/img/coty-logo.jpg';
    nameEl.textContent = currentWinner.author
      ? `${currentWinner.name} (${currentWinner.author})`
      : currentWinner.name;
    spot.style.display = 'flex';

    if (!alreadyShown) {
      launchGoldConfetti();
    }

    if (typeof onRevealCallback === 'function' && currentCat) {
      const cb = onRevealCallback;
      onRevealCallback = null;
      cb(currentCat.id);
    }
  }

  async function playTrackAt(idx) {
    if (idx >= queue.length) {
      setSpeakingState(false, false);
      showWinnerSpot(true);
      playApplause();
      document.getElementById('pres-step-badge').textContent = 'FINALIZADO';
      if (currentWinner) {
        const label = currentWinner.author ? `${currentWinner.name} (${currentWinner.author})` : currentWinner.name;
        typewriteCaption(`👏 ¡Un aplauso enorme para ${label}!`);
      }
      return;
    }

    queueIndex = idx;
    const track = queue[idx];
    document.getElementById('pres-step-badge').textContent = `${track.stepLabel} (${idx + 1}/${queue.length})`;
    typewriteCaption(track.caption);

    if (track.revealWinner) {
      showWinnerSpot(true);
    }

    if (track.type === 'drumroll') {
      setSpeakingState(true, true);
      await playDrumroll(track.durationMs || 2500);
      const modal = document.getElementById('capibara-presenter');
      if (modal && modal.style.display !== 'none') {
        playTrackAt(idx + 1);
      }
      return;
    }

    if (audioEl) {
      audioEl.pause();
      audioEl = null;
    }
    if (applauseEl) {
      applauseEl.pause();
      applauseEl = null;
    }

    audioEl = new Audio(track.url);
    audioEl.volume = 0.95;

    audioEl.onended = () => {
      playTrackAt(idx + 1);
    };

    audioEl.onerror = () => {
      playTrackAt(idx + 1);
    };

    audioEl.play()
      .then(() => setSpeakingState(true, false))
      .catch(() => {
        setSpeakingState(false, false);
        typewriteCaption('Haz clic en ▶ REPRODUCIR para iniciar la ceremonia con audio.');
      });
  }

  function togglePlayPause() {
    if (!audioEl) {
      if (queue.length > 0) {
        playTrackAt(queueIndex < queue.length ? queueIndex : 0);
      }
      return;
    }
    if (audioEl.paused) {
      audioEl.play().then(() => setSpeakingState(true, false)).catch(() => {});
    } else {
      audioEl.pause();
      setSpeakingState(false, false);
    }
  }

  function stopAndClose() {
    if (drumTimer) {
      clearTimeout(drumTimer);
      drumTimer = null;
    }
    if (typewriterTimer) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
    if (audioEl) {
      audioEl.pause();
      audioEl = null;
    }
    if (applauseEl) {
      applauseEl.pause();
      applauseEl = null;
    }
    setSpeakingState(false, false);
    const modal = document.getElementById('capibara-presenter');
    if (modal) modal.style.display = 'none';
  }

  function present(category, winnerNominee, winnerIndex = 0, options = {}) {
    ensureDOM();
    stopAndClose();

    document.querySelectorAll('video').forEach(v => {
      if (!v.paused) v.pause();
    });

    currentCat = category;
    currentWinner = winnerNominee;
    onRevealCallback = typeof options?.onReveal === 'function' ? options.onReveal : null;
    queue = buildTracksForCategory(category, winnerNominee, winnerIndex);
    queueIndex = 0;

    document.getElementById('capibara-presenter').style.display = 'grid';
    document.getElementById('pres-cat').textContent = String(category?.title || 'CATEGORÍA').toUpperCase();
    showWinnerSpot(false);

    playTrackAt(0);
  }

  return {
    present,
    stopAndClose
  };
})();
