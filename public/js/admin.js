/**
 * Capibara Of The Year (COTY) — Admin Ceremony Control JS
 */

let adminKey = sessionStorage.getItem('coty_admin_key') || '';
let overviewData = null;
let autoRefreshTimer = null;

document.addEventListener('DOMContentLoaded', () => {
  const urlKey = new URLSearchParams(window.location.search).get('key');
  if (urlKey) {
    adminKey = urlKey;
    sessionStorage.setItem('coty_admin_key', adminKey);
  }

  bindAdminEvents();
  loadOverview();
  startAutoRefresh();
});

function adminHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (adminKey) h['x-admin-key'] = adminKey;
  return h;
}

function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    const chk = document.getElementById('chk-auto-refresh');
    if (chk && chk.checked && document.getElementById('admin-content').style.display !== 'none') {
      loadOverview(true);
    }
  }, 10000);
}

function bindAdminEvents() {
  document.getElementById('form-admin-key').addEventListener('submit', (e) => {
    e.preventDefault();
    adminKey = document.getElementById('input-admin-key').value.trim();
    sessionStorage.setItem('coty_admin_key', adminKey);
    loadOverview();
  });

  document.getElementById('btn-refresh-now').addEventListener('click', () => loadOverview());
  document.getElementById('input-search-votes').addEventListener('input', () => {
    if (overviewData) renderVotesList(overviewData.votes || [], overviewData.categories || []);
  });

  document.getElementById('btn-toggle-global-voting').addEventListener('click', async () => {
    if (!overviewData) return;
    const nextOpen = !overviewData.settings.voting_open;
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ voting_open: nextOpen })
    });
    if (res.ok) {
      showToast(nextOpen ? 'Votaciones abiertas en vivo' : 'Votaciones cerradas en tiempo real');
      loadOverview();
    }
  });

  document.getElementById('btn-toggle-global-results').addEventListener('click', async () => {
    if (!overviewData) return;
    const nextReveal = !overviewData.settings.show_live_results;
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ show_live_results: nextReveal })
    });
    if (res.ok) {
      showToast(nextReveal ? 'Ganadores revelados al público' : 'Resultados ocultos al público');
      loadOverview();
    }
  });

  document.getElementById('btn-private-rehearsal').addEventListener('click', () => {
    const url = adminKey
      ? `/?ceremony_preview=1&key=${encodeURIComponent(adminKey)}`
      : '/?ceremony_preview=1';
    window.open(url, '_blank', 'noopener');
  });

  document.getElementById('form-settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      event_title: document.getElementById('set-title').value,
      event_year: document.getElementById('set-year').value,
      event_subtitle: document.getElementById('set-subtitle').value
    };
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast('Configuración guardada');
      loadOverview();
    } else {
      showToast('Error guardando configuración', true);
    }
  });

  document.getElementById('btn-add-nominee').addEventListener('click', () => addNomineeRow());
  document.getElementById('btn-reset-editor').addEventListener('click', resetCategoryEditor);

  document.getElementById('btn-seed-reset').addEventListener('click', async () => {
    if (!confirm('¿Reemplazar las categorías actuales con las de seed-categories.js? Se reiniciarán los votos.')) return;
    const res = await fetch('/api/admin/seed-reset', { method: 'POST', headers: adminHeaders() });
    if (res.ok) {
      showToast('Categorías sincronizadas');
      loadOverview();
    } else {
      showToast('Error al sincronizar categorías', true);
    }
  });

  document.getElementById('btn-all-winners-png').addEventListener('click', async () => {
    if (!overviewData) return;
    const canvas = document.getElementById('admin-hidden-canvas');
    await window.COTYCanvas.renderAllWinnersCanvas(canvas, {
      categories: overviewData.categories || [],
      eventTitle: overviewData.settings?.event_title || 'Capibara Of The Year',
      eventYear: overviewData.settings?.event_year || '2026'
    });
    window.COTYCanvas.downloadCanvas(canvas, 'coty-2026-todos-los-ganadores.png');
    showToast('PNG de todos los ganadores descargado');
  });

  document.getElementById('btn-export-backup').addEventListener('click', async () => {
    const res = await fetch('/api/admin/export-backup', { headers: adminHeaders() });
    if (!res.ok) {
      showToast('Error exportando respaldo', true);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `coty-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo descargado');
  });

  document.getElementById('input-import-backup').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/admin/import-backup', {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(json)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error importando');
      showToast(`Importados: ${data.imported.users} usuarios, ${data.imported.votes} votos`);
      loadOverview();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('form-category').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rows = Array.from(document.querySelectorAll('.nominee-row'));
    const nominees = rows.map(row => ({
      id: row.dataset.nomId || '',
      name: row.querySelector('.nom-name').value.trim(),
      author: row.querySelector('.nom-author').value.trim(),
      subtitle: row.querySelector('.nom-sub').value.trim(),
      image_url: row.querySelector('.nom-img').value.trim(),
      video_url: row.querySelector('.nom-video').value.trim()
    })).filter(n => n.name);

    const payload = {
      id: document.getElementById('cat-id').value.trim() || undefined,
      title: document.getElementById('cat-title').value.trim(),
      icon: document.getElementById('cat-icon').value.trim() || '🏆',
      sort_order: Number(document.getElementById('cat-order').value || 0),
      subtitle: document.getElementById('cat-subtitle').value.trim(),
      is_active: document.getElementById('cat-active').checked,
      nominees
    };

    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      showToast('Categoría guardada');
      resetCategoryEditor();
      loadOverview();
    } else {
      showToast(data.error || 'Error guardando categoría', true);
    }
  });

  addNomineeRow();
  addNomineeRow();
}

async function loadOverview(silent = false) {
  const res = await fetch('/api/admin/overview', { headers: adminHeaders() });
  if (res.status === 403) {
    document.getElementById('admin-auth-gate').style.display = 'block';
    document.getElementById('admin-content').style.display = 'none';
    return;
  }

  overviewData = await res.json();
  document.getElementById('admin-auth-gate').style.display = 'none';
  document.getElementById('admin-content').style.display = 'block';

  document.getElementById('stat-voters').textContent = overviewData.stats.unique_voters;
  document.getElementById('stat-votes').textContent = overviewData.stats.total_votes;
  document.getElementById('stat-cats').textContent = overviewData.stats.total_categories;
  document.getElementById('stat-db').textContent = `${overviewData.db_mode.toUpperCase()} · OAuth ${overviewData.twitch_oauth_configured ? 'ON' : 'DEV'}`;

  if (overviewData.usage) {
    const u = overviewData.usage;
    const pct = Math.min(100, Math.round((u.reads / (u.daily_read_limit || 50000)) * 1000) / 10);
    document.getElementById('stat-reads').textContent = `${u.reads.toLocaleString()} (${pct}%)`;
    document.getElementById('stat-reads-sub').textContent = `${u.writes} escrituras · ${u.deletes} borrados · límite 50k/día`;
  }

  const s = overviewData.settings;
  renderCeremonyControls(s);

  if (!silent) {
    document.getElementById('set-title').value = s.event_title || '';
    document.getElementById('set-year').value = s.event_year || '';
    document.getElementById('set-subtitle').value = s.event_subtitle || '';
  }

  renderCategoriesList(overviewData.categories || []);
  renderVotesList(overviewData.votes || [], overviewData.categories || []);
}

function renderCeremonyControls(s) {
  const votingStatus = document.getElementById('global-voting-status');
  const votingBtn = document.getElementById('btn-toggle-global-voting');
  if (s.voting_open) {
    votingStatus.innerHTML = '<span class="dot-live"></span> VOTACIONES ABIERTAS';
    votingBtn.textContent = 'CERRAR TODAS LAS VOTACIONES';
    votingBtn.className = 'tga-btn tga-btn-danger tga-btn-full';
  } else {
    votingStatus.innerHTML = '<span class="dot-closed"></span> VOTACIONES CERRADAS';
    votingBtn.textContent = 'REABRIR VOTACIONES';
    votingBtn.className = 'tga-btn tga-btn-emerald tga-btn-full';
  }

  const resultsStatus = document.getElementById('global-results-status');
  const resultsBtn = document.getElementById('btn-toggle-global-results');
  if (s.show_live_results) {
    resultsStatus.innerHTML = '<span class="dot-gold"></span> GANADORES VISIBLES AL PÚBLICO';
    resultsBtn.textContent = 'OCULTAR RESULTADOS GLOBALES';
    resultsBtn.className = 'tga-btn tga-btn-outline tga-btn-full';
  } else {
    resultsStatus.innerHTML = '<span class="dot-closed"></span> RESULTADOS GLOBALES OCULTOS';
    resultsBtn.textContent = 'REVELAR TODOS LOS GANADORES';
    resultsBtn.className = 'tga-btn tga-btn-gold tga-btn-full';
  }
}

function renderCategoriesList(categories) {
  const container = document.getElementById('admin-categories-list');
  if (categories.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted);">No hay categorías creadas.</p>';
    return;
  }

  container.innerHTML = categories.map(cat => {
    const sorted = (cat.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
    const topVotes = sorted[0]?.votes || 0;

    const nomsHtml = sorted.map((n, idx) => {
      const isLeader = topVotes > 0 && n.votes === topVotes;
      const label = n.author ? `${n.name} (${n.author})` : n.name;
      return `
        <div class="nom-rank-row ${isLeader ? 'is-leader' : ''}">
          <span class="nom-rank-pos">${isLeader ? '👑' : `#${idx + 1}`}</span>
          <span class="nom-rank-name">${escapeHtml(label)}</span>
          <div class="rank-bar-track"><div class="rank-bar-fill" style="width:${n.percent || 0}%"></div></div>
          <span style="text-align:right; font-weight:700;">${n.votes || 0} (${n.percent || 0}%)</span>
        </div>
      `;
    }).join('');

    return `
      <div class="cat-result-card ${cat.winner_revealed ? 'is-revealed' : ''}">
        <div class="cat-result-head">
          <div>
            <div class="cat-result-title">${escapeHtml(cat.title)}</div>
            <div style="font-size:0.78rem; color:var(--text-muted);">
              ${cat.total_votes || 0} votos ·
              ${cat.voting_closed ? '<span style="color:var(--rose);">Votación cerrada</span>' : '<span style="color:var(--emerald);">Votación abierta</span>'} ·
              ${cat.winner_revealed ? '<span style="color:var(--gold-bright);">Ganador revelado al público</span>' : 'Ganador oculto'}
            </div>
          </div>
          <div class="cat-controls">
            <button type="button" class="tga-btn ${cat.voting_closed ? 'tga-btn-emerald' : 'tga-btn-outline'} tga-btn-sm btn-cat-close"
              data-id="${escapeHtml(cat.id)}" data-closed="${cat.voting_closed ? '1' : '0'}">
              ${cat.voting_closed ? 'Reabrir Votos' : 'Cerrar Votos'}
            </button>
            <button type="button" class="tga-btn ${cat.winner_revealed ? 'tga-btn-outline' : 'tga-btn-gold'} tga-btn-sm btn-cat-reveal"
              data-id="${escapeHtml(cat.id)}" data-revealed="${cat.winner_revealed ? '1' : '0'}">
              ${cat.winner_revealed ? 'Ocultar Ganador' : '👑 Revelar Ganador'}
            </button>
            <button type="button" class="tga-btn tga-btn-outline tga-btn-sm btn-cat-png" data-id="${escapeHtml(cat.id)}">📥 PNG Ganador</button>
            <button type="button" class="tga-btn tga-btn-outline tga-btn-sm btn-cat-chart-png" data-id="${escapeHtml(cat.id)}">📊 PNG Gráfica</button>
            <button type="button" class="tga-btn tga-btn-outline tga-btn-sm btn-edit-cat" data-id="${escapeHtml(cat.id)}">Editar</button>
            <button type="button" class="tga-btn tga-btn-outline tga-btn-sm btn-del-cat" data-id="${escapeHtml(cat.id)}" style="color:var(--rose);">✕</button>
          </div>
        </div>
        <div>${nomsHtml || '<p style="color:var(--text-muted); font-size:0.84rem;">Sin nominados.</p>'}</div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.btn-cat-close').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nextClosed = btn.dataset.closed !== '1';
      await updateCategoryControl(btn.dataset.id, { voting_closed: nextClosed });
      showToast(nextClosed ? 'Votación cerrada para esta categoría' : 'Votación reabierta');
    });
  });

  container.querySelectorAll('.btn-cat-reveal').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nextReveal = btn.dataset.revealed !== '1';
      // Al revelar el ganador de una categoría, cerramos su votación automáticamente si estaba abierta
      const payload = nextReveal
        ? { winner_revealed: true, voting_closed: true }
        : { winner_revealed: false };
      await updateCategoryControl(btn.dataset.id, payload);
      showToast(nextReveal ? '👑 Ganador revelado al público' : 'Ganador oculto');
    });
  });

  container.querySelectorAll('.btn-cat-png').forEach(btn => {
    btn.addEventListener('click', async () => {
      const cat = categories.find(c => c.id === btn.dataset.id);
      if (!cat) return;
      const sorted = (cat.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
      const winner = sorted[0];
      if (!winner) {
        showToast('Esta categoría no tiene nominados aún', true);
        return;
      }
      const canvas = document.getElementById('admin-hidden-canvas');
      await window.COTYCanvas.renderWinnerCanvas(canvas, {
        categoryTitle: cat.title,
        winnerName: winner.name,
        winnerAuthor: winner.author || '',
        winnerImage: winner.image_url || '/img/coty-logo.jpg',
        votes: winner.votes || 0,
        percent: winner.percent || 0,
        showStats: true,
        eventTitle: overviewData.settings?.event_title || 'Capibara Of The Year',
        eventYear: overviewData.settings?.event_year || '2026'
      });
      window.COTYCanvas.downloadCanvas(canvas, `ganador-${cat.id}.png`);
      showToast('PNG de ganador descargado');
    });
  });

  container.querySelectorAll('.btn-cat-chart-png').forEach(btn => {
    btn.addEventListener('click', async () => {
      const cat = categories.find(c => c.id === btn.dataset.id);
      if (!cat) return;
      const canvas = document.getElementById('admin-hidden-canvas');
      await window.COTYCanvas.renderCategoryChartCanvas(canvas, {
        category: cat,
        eventTitle: overviewData.settings?.event_title || 'Capibara Of The Year',
        eventYear: overviewData.settings?.event_year || '2026'
      });
      window.COTYCanvas.downloadCanvas(canvas, `grafica-${cat.id}.png`);
      showToast('PNG de gráfica descargado');
    });
  });

  container.querySelectorAll('.btn-edit-cat').forEach(btn => {
    btn.addEventListener('click', () => {
      const cat = categories.find(c => c.id === btn.dataset.id);
      if (cat) loadCategoryIntoEditor(cat);
    });
  });

  container.querySelectorAll('.btn-del-cat').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta categoría y sus votos?')) return;
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'DELETE',
        headers: adminHeaders()
      });
      if (res.ok) {
        showToast('Categoría eliminada');
        loadOverview();
      }
    });
  });
}

function renderVotesList(votes, categories) {
  const container = document.getElementById('admin-votes-list');
  if (!container) return;

  const query = (document.getElementById('input-search-votes')?.value || '').trim().toLowerCase();
  const catMap = new Map(categories.map(c => [c.id, c]));

  const enriched = votes
    .slice()
    .sort((a, b) => String(b.voted_at || '').localeCompare(String(a.voted_at || '')))
    .map(v => {
      const cat = catMap.get(v.category_id);
      const nom = (cat?.nominees || []).find(n => n.id === v.nominee_id);
      return {
        ...v,
        catTitle: cat?.title || v.category_id,
        nomName: nom ? (nom.author ? `${nom.name} (${nom.author})` : nom.name) : v.nominee_id
      };
    })
    .filter(v => {
      if (!query) return true;
      return (
        v.username.toLowerCase().includes(query) ||
        v.catTitle.toLowerCase().includes(query) ||
        v.nomName.toLowerCase().includes(query)
      );
    });

  if (enriched.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); font-size:0.86rem;">No hay votos que coincidan.</p>';
    return;
  }

  container.innerHTML = enriched.map(v => `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 12px; border-bottom:1px solid rgba(255,255,255,0.06); flex-wrap:wrap;">
      <div style="font-size:0.86rem;">
        <strong style="color:var(--gold-bright);">@${escapeHtml(v.username)}</strong>
        <span style="color:var(--text-muted); margin:0 6px;">→</span>
        <span>${escapeHtml(v.catTitle)}</span>
        <span style="color:var(--text-muted); margin:0 6px;">·</span>
        <strong style="color:#fff;">${escapeHtml(v.nomName)}</strong>
      </div>
      <button type="button" class="tga-btn tga-btn-outline tga-btn-sm btn-del-vote" data-id="${escapeHtml(v.id)}" style="color:var(--rose);">
        🗑 Borrar voto
      </button>
    </div>
  `).join('');

  container.querySelectorAll('.btn-del-vote').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('¿Borrar este voto? El usuario podrá volver a votar en esa categoría.')) return;
      const res = await fetch(`/api/admin/votes/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'DELETE',
        headers: adminHeaders()
      });
      if (res.ok) {
        showToast('Voto eliminado. El usuario ya puede volver a votar.');
        loadOverview();
      } else {
        showToast('Error eliminando voto', true);
      }
    });
  });
}

async function updateCategoryControl(categoryId, partial) {
  const res = await fetch('/api/admin/category-control', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ category_id: categoryId, ...partial })
  });
  if (res.ok) loadOverview();
}

function addNomineeRow(nom = {}) {
  const wrap = document.getElementById('nominees-editor');
  const row = document.createElement('div');
  row.className = 'nominee-row';
  row.dataset.nomId = nom.id || '';
  row.innerHTML = `
    <input type="text" class="input-field nom-name" placeholder="Nombre" value="${escapeHtml(nom.name || '')}">
    <input type="text" class="input-field nom-author" placeholder="Autor (si es clip)" value="${escapeHtml(nom.author || '')}">
    <input type="text" class="input-field nom-sub" placeholder="Descripción (opcional)" value="${escapeHtml(nom.subtitle || '')}">
    <input type="text" class="input-field nom-img" placeholder="URL imagen (/img/...)" value="${escapeHtml(nom.image_url || '')}">
    <input type="text" class="input-field nom-video" placeholder="URL video (/video/...)" value="${escapeHtml(nom.video_url || '')}">
    <button type="button" class="btn-ghost-sm btn-rem-nom">✕</button>
  `;
  row.querySelector('.btn-rem-nom').addEventListener('click', () => row.remove());
  wrap.appendChild(row);
}

function loadCategoryIntoEditor(cat) {
  document.getElementById('editor-heading').textContent = `EDITANDO: ${cat.title}`;
  document.getElementById('cat-id').value = cat.id;
  document.getElementById('cat-title').value = cat.title;
  document.getElementById('cat-icon').value = cat.icon || '🏆';
  document.getElementById('cat-order').value = cat.sort_order ?? 0;
  document.getElementById('cat-subtitle').value = cat.subtitle || '';
  document.getElementById('cat-active').checked = cat.is_active !== false;

  const wrap = document.getElementById('nominees-editor');
  wrap.innerHTML = '';
  (cat.nominees || []).forEach(n => addNomineeRow(n));
  if ((cat.nominees || []).length === 0) addNomineeRow();
  document.getElementById('form-category').scrollIntoView({ behavior: 'smooth' });
}

function resetCategoryEditor() {
  document.getElementById('editor-heading').textContent = 'CREAR / EDITAR CATEGORÍA';
  document.getElementById('form-category').reset();
  document.getElementById('cat-id').value = '';
  document.getElementById('cat-icon').value = '🏆';
  document.getElementById('cat-order').value = '1';
  document.getElementById('cat-active').checked = true;
  document.getElementById('nominees-editor').innerHTML = '';
  addNomineeRow();
  addNomineeRow();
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
