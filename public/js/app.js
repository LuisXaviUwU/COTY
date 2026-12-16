/**
 * Capibara Of The Year (COTY) — Frontend Voting App (The Game Awards Style)
 */

const state = {
  config: null,
  user: null,
  votes: {}, // { [category_id]: nominee_id }
  categories: [],
  activeIndex: 0,
  currentView: 'voting',
  lastSyncHash: '',
  pendingVote: null,
  canvasMode: 'nominee',
  selectedCanvasNominee: '',
  selectedCanvasWinnerCat: '',
  canvasSearch: ''
};

// ─── Init ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  checkUrlErrors();
  await Promise.all([loadConfig(), loadMe(), loadCategories()]);
  state.lastSyncHash = computeSyncHash();
  renderAll();
  startLiveSync();
});

function computeSyncHash() {
  return JSON.stringify({ c: state.config, cats: state.categories });
}

function startLiveSync() {
  setInterval(async () => {
    try {
      const prevVersion = state.config?.data_version;
      await loadConfig();
      const nextVersion = state.config?.data_version;
      if (nextVersion && prevVersion && nextVersion === prevVersion) {
        return;
      }
      await loadCategories();
      const nextHash = computeSyncHash();
      if (nextHash !== state.lastSyncHash) {
        state.lastSyncHash = nextHash;
        // No interrumpir si un video está reproduciéndose en la vista actual
        const activeVideoPlaying = Array.from(document.querySelectorAll('#active-category-stage video'))
          .some(v => !v.paused && !v.ended);
        renderConfig();
        renderProgress();
        if (state.currentView === 'winners') renderWinners();
        if (state.currentView === 'ballot') renderBallot();
        if (!activeVideoPlaying) {
          renderVotingStage();
        }
      }
    } catch (_) {}
  }, 25000);
}

function checkUrlErrors() {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');
  if (authError) {
    showToast(authError, true);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

function bindEvents() {
  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.addEventListener('click', () => {
      state.currentView = btn.dataset.view;
      document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('view-voting').style.display = state.currentView === 'voting' ? '' : 'none';
      document.getElementById('view-winners').style.display = state.currentView === 'winners' ? 'block' : 'none';
      document.getElementById('view-ballot').style.display = state.currentView === 'ballot' ? 'block' : 'none';
      document.getElementById('view-canvas').style.display = state.currentView === 'canvas' ? 'block' : 'none';
      if (state.currentView === 'winners') renderWinners();
      if (state.currentView === 'ballot') renderBallot();
      if (state.currentView === 'canvas') renderCanvasStudio();
    });
  });

  document.querySelectorAll('.canvas-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.canvasMode = btn.dataset.mode;
      renderCanvasStudio();
    });
  });

  document.getElementById('input-canvas-search').addEventListener('input', (e) => {
    state.canvasSearch = e.target.value.trim().toLowerCase();
    renderCanvasStudio();
  });
  document.getElementById('btn-download-canvas').addEventListener('click', () => {
    const canvas = document.getElementById('coty-canvas-preview');
    const name = `coty-2026-${state.canvasMode}.png`;
    window.COTYCanvas.downloadCanvas(canvas, name);
  });

  document.getElementById('btn-prev-cat').addEventListener('click', () => {
    if (state.activeIndex > 0) {
      state.activeIndex--;
      renderVotingStage();
      scrollToStageOnMobile();
    }
  });

  document.getElementById('btn-next-cat').addEventListener('click', () => {
    if (state.activeIndex < state.categories.length - 1) {
      state.activeIndex++;
      renderVotingStage();
      scrollToStageOnMobile();
    }
  });

  document.getElementById('btn-close-modal').addEventListener('click', closeAuthModal);
  document.getElementById('auth-modal').addEventListener('click', (e) => {
    if (e.target.id === 'auth-modal') closeAuthModal();
  });

  document.getElementById('btn-close-confirm').addEventListener('click', closeConfirmModal);
  document.getElementById('btn-cancel-vote').addEventListener('click', closeConfirmModal);
  document.getElementById('vote-confirm-modal').addEventListener('click', (e) => {
    if (e.target.id === 'vote-confirm-modal') closeConfirmModal();
  });
  document.getElementById('btn-confirm-vote').addEventListener('click', async () => {
    if (!state.pendingVote) return;
    const { categoryId, nomineeId } = state.pendingVote;
    const confirmBtn = document.getElementById('btn-confirm-vote');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'ENVIANDO...';
    await castVote(categoryId, nomineeId);
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'CONFIRMAR VOTO';
    closeConfirmModal();
  });

  document.getElementById('form-dev-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('dev-username').value.trim();
    if (!username) return;
    try {
      const res = await fetch('/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error iniciando sesión');
      closeAuthModal();
      await loadMe();
      renderAll();
      showToast(`Conectado como ${data.user.display_name}`);
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

function scrollToStageOnMobile() {
  if (window.innerWidth <= 960) {
    document.getElementById('active-category-stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ─── API Calls ───────────────────────────────────────────────────────────────

async function loadConfig() {
  const res = await fetch('/api/config');
  if (!res.ok) return;
  state.config = await res.json();
}

async function loadMe() {
  const res = await fetch('/api/me');
  if (!res.ok) return;
  const data = await res.json();
  state.user = data.authenticated ? data.user : null;
  state.votes = data.votes || {};
}

async function loadCategories() {
  const res = await fetch('/api/categories');
  if (!res.ok) return;
  const data = await res.json();
  state.categories = data.categories || [];
}

function requestVoteConfirmation(categoryId, nomineeId) {
  if (!state.user) {
    openAuthModal();
    return;
  }
  if (state.votes[categoryId]) {
    showToast('Ya emitiste tu voto definitivo en esta categoría.', true);
    return;
  }
  const cat = state.categories.find(c => c.id === categoryId);
  const nom = (cat?.nominees || []).find(n => n.id === nomineeId);
  if (!cat || !nom) return;

  state.pendingVote = { categoryId, nomineeId };
  document.getElementById('confirm-category-name').textContent = cat.title;
  document.getElementById('confirm-nominee-box').innerHTML = `
    ${nom.image_url ? `<img src="${escapeHtml(nom.image_url)}" alt="${escapeHtml(nom.name)}" class="confirm-nominee-img">` : ''}
    <div>
      <div class="confirm-nominee-title">${escapeHtml(nom.name)}</div>
      ${nom.author ? `<div class="confirm-nominee-author">Autor: ${escapeHtml(nom.author)}</div>` : ''}
    </div>
  `;
  document.getElementById('vote-confirm-modal').style.display = 'grid';
}

function closeConfirmModal() {
  state.pendingVote = null;
  document.getElementById('vote-confirm-modal').style.display = 'none';
}

async function castVote(categoryId, nomineeId) {
  if (!state.user) {
    openAuthModal();
    return;
  }

  try {
    const res = await fetch('/api/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category_id: categoryId, nominee_id: nomineeId })
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) {
        openAuthModal();
        return;
      }
      throw new Error(data.error || 'Error al votar');
    }

    state.votes = data.votes || {};
    if (state.config?.show_live_results || state.categories.some(c => c.winner_revealed)) {
      await loadCategories();
    }
    state.lastSyncHash = computeSyncHash();
    renderAll();
    showToast('¡Voto registrado!');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function logout() {
  await fetch('/auth/logout', { method: 'POST' });
  state.user = null;
  state.votes = {};
  renderAll();
  showToast('Sesión cerrada');
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function renderAll() {
  renderConfig();
  renderAuthBar();
  renderProgress();
  renderVotingStage();
  if (state.currentView === 'winners') renderWinners();
  if (state.currentView === 'ballot') renderBallot();
  if (state.currentView === 'canvas') renderCanvasStudio();
}

function renderConfig() {
  const c = state.config;
  if (!c) return;

  document.getElementById('nav-event-title').textContent = `${c.event_short || 'COTY'} ${c.event_year || ''}`;
  document.getElementById('nav-streamer-sub').textContent = String(c.streamer_login || 'YOCAPI_PR').toUpperCase();
  document.getElementById('hero-event-title').textContent = c.event_title;
  document.getElementById('hero-event-year').textContent = c.event_year || '';
  document.getElementById('hero-event-subtitle').textContent = c.event_subtitle;

  const pill = document.getElementById('voting-status-pill');
  const pillText = document.getElementById('voting-status-text');
  pill.classList.toggle('closed', !c.voting_open);
  pillText.textContent = c.voting_open ? 'VOTACIONES ABIERTAS · EDICIÓN OFICIAL' : 'VOTACIONES CERRADAS';

  document.getElementById('twitch-oauth-section').style.display = c.twitch_oauth_configured ? 'block' : 'none';
  document.getElementById('dev-login-section').style.display = c.allow_dev_login ? 'block' : 'none';
}

function renderAuthBar() {
  const bar = document.getElementById('auth-bar');
  if (state.user) {
    const avatar = state.user.profile_image || 'https://static-cdn.jtvnw.net/user-default-pictures-uv/de130ab0-def7-11e9-b668-784f43822e80-profile_image-300x300.png';
    bar.innerHTML = `
      <div class="user-pill">
        <img src="${escapeHtml(avatar)}" alt="${escapeHtml(state.user.display_name)}" class="user-avatar">
        <span class="user-name">${escapeHtml(state.user.display_name)}</span>
        <button type="button" class="btn-ghost-sm" id="btn-logout">Salir</button>
      </div>
    `;
    document.getElementById('btn-logout').addEventListener('click', logout);
  } else {
    bar.innerHTML = `
      <button type="button" class="tga-btn tga-btn-twitch" id="btn-open-auth" style="padding: 8px 14px; font-size: 0.85rem;">
        Conectar Twitch
      </button>
    `;
    document.getElementById('btn-open-auth').addEventListener('click', openAuthModal);
  }
}

function renderProgress() {
  const total = state.categories.length;
  const votedCount = state.categories.filter(c => Boolean(state.votes[c.id])).length;
  document.getElementById('ballot-count').textContent = votedCount;

  const railCounter = document.getElementById('rail-counter');
  if (railCounter) {
    railCounter.textContent = `${votedCount} / ${total}`;
  }

  const panel = document.getElementById('voter-progress-panel');
  if (!state.user || total === 0) {
    panel.style.display = 'none';
    return;
  }

  panel.style.display = 'block';
  document.getElementById('progress-count').textContent = `${votedCount} / ${total} CATEGORÍAS`;
  const pct = total > 0 ? Math.round((votedCount / total) * 100) : 0;
  document.getElementById('progress-fill').style.width = `${pct}%`;
}

function getCategoryWinnerVotes(cat) {
  const noms = cat.nominees || [];
  const maxVotes = Math.max(0, ...noms.map(n => n.votes || 0));
  return maxVotes;
}

function renderVotingStage() {
  const chipsEl = document.getElementById('category-chips');
  const stageEl = document.getElementById('active-category-stage');
  const navEl = document.getElementById('stage-nav');

  if (state.categories.length === 0) {
    chipsEl.innerHTML = '';
    navEl.style.display = 'none';
    stageEl.innerHTML = `<div class="loading-box">Aún no hay categorías activas.</div>`;
    return;
  }

  if (state.activeIndex >= state.categories.length) state.activeIndex = 0;

  // Rail de categorías numerado estilo TGA
  chipsEl.innerHTML = state.categories.map((cat, idx) => {
    const isVoted = Boolean(state.votes[cat.id]);
    const isActive = idx === state.activeIndex;
    const num = String(idx + 1).padStart(2, '0');
    const indicator = cat.winner_revealed ? '👑' : isVoted ? '✓' : '';
    return `
      <button type="button" class="cat-chip ${isActive ? 'active' : ''} ${isVoted ? 'voted' : ''}" data-idx="${idx}">
        <span class="cat-num">${num}</span>
        <span class="cat-label">${escapeHtml(cat.title)}</span>
        ${indicator ? `<span class="chip-check">${indicator}</span>` : ''}
      </button>
    `;
  }).join('');

  chipsEl.querySelectorAll('.cat-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeIndex = Number(btn.dataset.idx);
      renderVotingStage();
    });
  });

  // Categoría Activa
  const cat = state.categories[state.activeIndex];
  const selectedNomineeId = state.votes[cat.id];
  const hasVotedCategory = Boolean(selectedNomineeId);
  const votingOpen = state.config?.voting_open !== false && !cat.voting_closed;
  const showResults = Boolean(state.config?.show_live_results || cat.winner_revealed);
  const topVotes = showResults ? getCategoryWinnerVotes(cat) : 0;
  const hasVideos = (cat.nominees || []).some(n => Boolean(n.video_url));
  const catNum = String(state.activeIndex + 1).padStart(2, '0');
  const totalCats = String(state.categories.length).padStart(2, '0');

  const nomineesHtml = (cat.nominees || []).map(nom => {
    const isSelected = selectedNomineeId === nom.id;
    const isWinner = showResults && topVotes > 0 && nom.votes === topVotes;
    const hasVideo = Boolean(nom.video_url);
    const mediaHtml = hasVideo
      ? `<video src="${escapeHtml(nom.video_url)}" controls preload="metadata" playsinline></video>`
      : nom.image_url
        ? `<img src="${escapeHtml(nom.image_url)}" alt="${escapeHtml(nom.name)}">`
        : `<div class="nominee-placeholder">${escapeHtml(cat.icon || '🏆')}</div>`;

    const authorHtml = hasVideo && nom.author
      ? `
        <div class="clip-author-row">
          ${nom.image_url ? `<img src="${escapeHtml(nom.image_url)}" alt="${escapeHtml(nom.author)}" class="clip-author-avatar">` : ''}
          <div class="clip-author-meta">
            <span class="clip-author-label">Autor del clip</span>
            <span class="clip-author-name">${escapeHtml(nom.author)}</span>
          </div>
        </div>
      `
      : '';

    const resultBarHtml = showResults && typeof nom.votes === 'number'
      ? `
        <div class="result-bar-wrap">
          <div class="result-bar-label">
            <span>${nom.votes} votos</span>
            <span>${nom.percent || 0}%</span>
          </div>
          <div class="result-bar-track">
            <div class="result-bar-fill" style="width: ${nom.percent || 0}%"></div>
          </div>
        </div>
      `
      : '';

    const clipHtml = nom.clip_url
      ? `<a href="${escapeHtml(nom.clip_url)}" target="_blank" rel="noopener noreferrer" class="clip-link">Ver referencia ↗</a>`
      : '';

    const btnLabel = !votingOpen
      ? 'Cerrado'
      : isSelected
        ? '✓ Voto Confirmado'
        : hasVotedCategory
          ? 'Ya votaste'
          : 'Votar';

    const btnDisabled = !votingOpen || hasVotedCategory;

    const subtitleHtml = nom.subtitle && nom.subtitle.trim()
      ? `<p class="nominee-sub">${escapeHtml(nom.subtitle)}</p>`
      : '';

    return `
      <article class="nominee-card ${isSelected ? 'selected' : ''} ${isWinner ? 'is-winner' : ''} ${hasVideo ? 'is-video' : ''}">
        <div class="nominee-media ${hasVideo ? 'is-video' : ''}">
          ${mediaHtml}
          ${isWinner ? '<span class="winner-badge">👑 Ganador</span>' : ''}
          ${isSelected ? '<span class="voted-badge">Tu voto</span>' : ''}
        </div>
        <div class="nominee-body">
          <h3 class="nominee-name">${escapeHtml(nom.name)}</h3>
          ${authorHtml}
          ${subtitleHtml}
          ${resultBarHtml}
          <div class="nominee-actions">
            <button type="button"
              class="btn-vote-card ${isSelected ? 'is-voted' : ''} btn-vote"
              data-cat="${escapeHtml(cat.id)}"
              data-nom="${escapeHtml(nom.id)}"
              ${btnDisabled ? 'disabled' : ''}>
              ${btnLabel}
            </button>
            ${clipHtml}
          </div>
        </div>
      </article>
    `;
  }).join('');

  const authHintHtml = !state.user && votingOpen && (cat.nominees || []).length > 0
    ? `
      <div class="auth-hint-banner">
        <span>Conecta tu cuenta de Twitch para emitir y guardar tu voto en cada categoría.</span>
        <button type="button" class="tga-btn tga-btn-twitch" id="btn-banner-auth" style="padding: 7px 14px; font-size: 0.82rem;">Conectar Twitch</button>
      </div>
    `
    : '';

  stageEl.innerHTML = `
    <div class="category-header">
      <div>
        <div class="category-kicker">
          CATEGORÍA ${catNum} / ${totalCats}
          ${cat.winner_revealed ? ' · 👑 GANADOR REVELADO' : !votingOpen ? ' · VOTACIÓN CERRADA' : ''}
        </div>
        <h2 class="category-title">${escapeHtml(cat.title)}</h2>
        ${cat.subtitle ? `<p class="category-subtitle">${escapeHtml(cat.subtitle)}</p>` : ''}
      </div>
    </div>
    ${authHintHtml}
    <div class="nominees-grid ${hasVideos ? 'video-grid' : ''}">
      ${nomineesHtml || `
        <div class="empty-nominees-box">
          <strong>NOMINADOS POR CONFIRMAR</strong>
          <span>Pronto se revelarán los nominados oficiales de esta categoría.</span>
        </div>
      `}
    </div>
  `;

  const bannerAuthBtn = document.getElementById('btn-banner-auth');
  if (bannerAuthBtn) {
    bannerAuthBtn.addEventListener('click', openAuthModal);
  }

  stageEl.querySelectorAll('.btn-vote').forEach(btn => {
    btn.addEventListener('click', () => requestVoteConfirmation(btn.dataset.cat, btn.dataset.nom));
  });

  const videos = stageEl.querySelectorAll('video');
  videos.forEach(vid => {
    vid.addEventListener('play', () => {
      videos.forEach(other => {
        if (other !== vid && !other.paused) other.pause();
      });
    });
  });

  navEl.style.display = state.categories.length > 1 ? 'flex' : 'none';
  document.getElementById('btn-prev-cat').disabled = state.activeIndex === 0;
  document.getElementById('btn-next-cat').disabled = state.activeIndex === state.categories.length - 1;
}

function renderWinners() {
  const grid = document.getElementById('winners-grid');
  const showAll = Boolean(state.config?.show_live_results);

  grid.innerHTML = state.categories.map((cat, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const isRevealed = showAll || Boolean(cat.winner_revealed);
    const noms = (cat.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
    const winner = isRevealed && noms[0] && (noms[0].votes || 0) > 0 ? noms[0] : null;

    return `
      <div class="ballot-card ${winner ? 'voted' : ''}">
        <div class="ballot-cat">${num} · ${escapeHtml(cat.title)}</div>
        ${winner
          ? `
            <div style="display:flex; align-items:center; gap:12px;">
              ${winner.image_url ? `<img src="${escapeHtml(winner.image_url)}" alt="${escapeHtml(winner.name)}" style="width:46px; height:46px; object-fit:cover; border:1px solid var(--gold-bright);">` : ''}
              <div>
                <div class="ballot-pick">👑 ${escapeHtml(winner.author ? `${winner.name} (${winner.author})` : winner.name)}</div>
                <div style="font-size:0.78rem; color:var(--text-secondary);">${winner.votes} votos (${winner.percent || 0}%)</div>
              </div>
            </div>
          `
          : `<div class="ballot-empty">${isRevealed ? 'Sin votos registrados aún' : 'Por revelar en la ceremonia'}</div>`
        }
        <div>
          <button type="button" class="btn-ghost-sm btn-go-cat-win" data-idx="${idx}">Ver categoría</button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.btn-go-cat-win').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeIndex = Number(btn.dataset.idx);
      document.querySelector('.nav-link[data-view="voting"]').click();
      renderVotingStage();
    });
  });
}

function renderBallot() {
  const grid = document.getElementById('ballot-grid');
  if (!state.user) {
    grid.innerHTML = `
      <div class="ballot-card" style="grid-column: 1 / -1; text-align: center; padding: 36px;">
        <p style="color: var(--text-secondary); margin-bottom: 14px;">Conecta tu cuenta de Twitch para ver y guardar tu boleta oficial.</p>
        <div><button type="button" class="tga-btn tga-btn-twitch" id="btn-ballot-auth">Conectar Twitch</button></div>
      </div>
    `;
    document.getElementById('btn-ballot-auth').addEventListener('click', openAuthModal);
    return;
  }

  grid.innerHTML = state.categories.map((cat, idx) => {
    const nomId = state.votes[cat.id];
    const nom = (cat.nominees || []).find(n => n.id === nomId);
    const num = String(idx + 1).padStart(2, '0');
    return `
      <div class="ballot-card ${nom ? 'voted' : ''}">
        <div class="ballot-cat">${num} · ${escapeHtml(cat.title)}</div>
        ${nom
          ? `<div class="ballot-pick">${escapeHtml(nom.author ? `${nom.name} (${nom.author})` : nom.name)}</div>`
          : `<div class="ballot-empty">Pendiente por votar</div>`
        }
        <div>
          <button type="button" class="btn-ghost-sm btn-go-cat" data-idx="${idx}">
            ${nom ? 'Voto confirmado ✓' : 'Ir a votar'}
          </button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.btn-go-cat').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeIndex = Number(btn.dataset.idx);
      document.querySelector('.nav-link[data-view="voting"]').click();
      renderVotingStage();
    });
  });
}

// ─── Generador de Canvas ─────────────────────────────────────────────────────

function getParticipantsIndex() {
  const map = new Map();
  state.categories.forEach((cat, idx) => {
    (cat.nominees || []).forEach(nom => {
      const personName = (nom.author || nom.name || '').trim();
      if (!personName) return;
      const key = personName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: personName,
          image_url: nom.image_url || '',
          categories: []
        });
      }
      const entry = map.get(key);
      if (!entry.image_url && nom.image_url) entry.image_url = nom.image_url;
      if (!entry.categories.some(c => c.id === cat.id)) {
        entry.categories.push({ id: cat.id, title: cat.title, num: idx + 1 });
      }
    });
  });
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function renderCanvasStudio() {
  document.querySelectorAll('.canvas-mode-btn').forEach(btn => {
    const active = btn.dataset.mode === state.canvasMode;
    btn.classList.toggle('tga-btn-gold', active);
    btn.classList.toggle('tga-btn-outline', !active);
  });

  document.getElementById('canvas-ctrl-nominee').style.display = state.canvasMode === 'nominee' ? 'flex' : 'none';
  document.getElementById('canvas-ctrl-ballot').style.display = state.canvasMode === 'ballot' ? 'flex' : 'none';
  document.getElementById('canvas-ctrl-winner').style.display = state.canvasMode === 'winner' ? 'flex' : 'none';

  // Poblar selector táctil de nominados
  const nomPicker = document.getElementById('canvas-nominee-picker');
  const allParticipants = getParticipantsIndex();
  const filtered = state.canvasSearch
    ? allParticipants.filter(p => p.name.toLowerCase().includes(state.canvasSearch))
    : allParticipants;

  if (!state.selectedCanvasNominee || !allParticipants.some(p => p.name === state.selectedCanvasNominee)) {
    state.selectedCanvasNominee = allParticipants[0]?.name || '';
  }

  nomPicker.innerHTML = filtered.length
    ? filtered.map(p => {
        const active = p.name === state.selectedCanvasNominee;
        return `
          <button type="button" class="canvas-pick-item ${active ? 'active' : ''}" data-name="${escapeHtml(p.name)}">
            ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" class="canvas-pick-avatar">` : ''}
            <span class="canvas-pick-name">${escapeHtml(p.name)}</span>
            <span class="canvas-pick-count">${p.categories.length} cat.</span>
          </button>
        `;
      }).join('')
    : '<p class="canvas-hint">Sin resultados para esa búsqueda.</p>';

  nomPicker.querySelectorAll('.canvas-pick-item').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedCanvasNominee = btn.dataset.name;
      nomPicker.querySelectorAll('.canvas-pick-item').forEach(b => b.classList.toggle('active', b === btn));
      drawCurrentCanvas();
    });
  });

  // Poblar selector táctil de ganadores revelados
  const winPicker = document.getElementById('canvas-winner-picker');
  const showAll = Boolean(state.config?.show_live_results);
  const revealedCats = state.categories.filter(cat => {
    if (!showAll && !cat.winner_revealed) return false;
    return (cat.nominees || []).some(n => (n.votes || 0) > 0);
  });

  if (!state.selectedCanvasWinnerCat || !revealedCats.some(c => c.id === state.selectedCanvasWinnerCat)) {
    state.selectedCanvasWinnerCat = revealedCats[0]?.id || '';
  }

  winPicker.innerHTML = revealedCats.length
    ? revealedCats.map(c => {
        const active = c.id === state.selectedCanvasWinnerCat;
        return `
          <button type="button" class="canvas-pick-item ${active ? 'active' : ''}" data-cat-id="${escapeHtml(c.id)}">
            <span class="canvas-pick-name">👑 ${escapeHtml(c.title)}</span>
          </button>
        `;
      }).join('')
    : '<p class="canvas-hint">Aún no hay ganadores revelados.</p>';

  winPicker.querySelectorAll('.canvas-pick-item').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedCanvasWinnerCat = btn.dataset.catId;
      winPicker.querySelectorAll('.canvas-pick-item').forEach(b => b.classList.toggle('active', b === btn));
      drawCurrentCanvas();
    });
  });

  drawCurrentCanvas();
}

async function drawCurrentCanvas() {
  const canvas = document.getElementById('coty-canvas-preview');
  const eventTitle = state.config?.event_title || 'Capibara Of The Year';
  const eventYear = state.config?.event_year || '2026';

  if (state.canvasMode === 'nominee') {
    const person = getParticipantsIndex().find(p => p.name === state.selectedCanvasNominee);
    if (!person) return;
    await window.COTYCanvas.renderNomineeParticipationCanvas(canvas, {
      nomineeName: person.name,
      avatarUrl: person.image_url,
      categoriesList: person.categories,
      eventTitle,
      eventYear
    });
    return;
  }

  if (state.canvasMode === 'ballot') {
    await window.COTYCanvas.renderBallotCanvas(canvas, {
      user: state.user,
      categories: state.categories,
      votes: state.votes,
      eventTitle,
      eventYear
    });
    return;
  }

  if (state.canvasMode === 'winner') {
    const cat = state.categories.find(c => c.id === state.selectedCanvasWinnerCat);
    if (!cat) {
      await window.COTYCanvas.renderWinnerCanvas(canvas, {
        categoryTitle: 'POR REVELAR',
        winnerName: 'ESPERANDO ANUNCIO',
        winnerImage: '/img/coty-logo.jpg',
        showStats: false,
        eventTitle,
        eventYear
      });
      return;
    }
    const sorted = (cat.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
    const winner = sorted[0];
    await window.COTYCanvas.renderWinnerCanvas(canvas, {
      categoryTitle: cat.title,
      winnerName: winner?.name || 'Ganador',
      winnerAuthor: winner?.author || '',
      winnerImage: winner?.image_url || '/img/coty-logo.jpg',
      votes: winner?.votes,
      percent: winner?.percent,
      showStats: true,
      eventTitle,
      eventYear
    });
  }
}

// ─── Modal & Toast ───────────────────────────────────────────────────────────

function openAuthModal() {
  document.getElementById('auth-modal').style.display = 'grid';
}

function closeAuthModal() {
  document.getElementById('auth-modal').style.display = 'none';
}

function showToast(msg, isError = false) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
