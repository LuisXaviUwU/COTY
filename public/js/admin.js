/**
 * Capibara Of The Year (COTY) — Admin Panel JS
 */

let adminKey = sessionStorage.getItem('coty_admin_key') || '';
let overviewData = null;

document.addEventListener('DOMContentLoaded', () => {
  const urlKey = new URLSearchParams(window.location.search).get('key');
  if (urlKey) {
    adminKey = urlKey;
    sessionStorage.setItem('coty_admin_key', adminKey);
  }

  bindAdminEvents();
  loadOverview();
});

function adminHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (adminKey) h['x-admin-key'] = adminKey;
  return h;
}

function bindAdminEvents() {
  document.getElementById('form-admin-key').addEventListener('submit', (e) => {
    e.preventDefault();
    adminKey = document.getElementById('input-admin-key').value.trim();
    sessionStorage.setItem('coty_admin_key', adminKey);
    loadOverview();
  });

  document.getElementById('form-settings').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      event_title: document.getElementById('set-title').value,
      event_year: document.getElementById('set-year').value,
      event_subtitle: document.getElementById('set-subtitle').value,
      voting_open: document.getElementById('set-voting-open').checked,
      show_live_results: document.getElementById('set-show-results').checked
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
      showToast('Categorías sincronizadas desde seed-categories.js');
      loadOverview();
    } else {
      showToast('Error al sincronizar categorías', true);
    }
  });

  document.getElementById('form-category').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rows = Array.from(document.querySelectorAll('.nominee-row'));
    const nominees = rows.map(row => ({
      id: row.dataset.nomId || '',
      name: row.querySelector('.nom-name').value.trim(),
      subtitle: row.querySelector('.nom-sub').value.trim(),
      image_url: row.querySelector('.nom-img').value.trim(),
      clip_url: row.querySelector('.nom-clip').value.trim()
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

async function loadOverview() {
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
  document.getElementById('stat-db').textContent = `${overviewData.db_mode.toUpperCase()} · OAuth: ${overviewData.twitch_oauth_configured ? 'ON' : 'DEV'}`;

  const s = overviewData.settings;
  document.getElementById('set-title').value = s.event_title || '';
  document.getElementById('set-year').value = s.event_year || '';
  document.getElementById('set-subtitle').value = s.event_subtitle || '';
  document.getElementById('set-voting-open').checked = Boolean(s.voting_open);
  document.getElementById('set-show-results').checked = Boolean(s.show_live_results);

  renderCategoriesList(overviewData.categories || []);
}

function renderCategoriesList(categories) {
  const container = document.getElementById('admin-categories-list');
  if (categories.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted);">No hay categorías creadas.</p>';
    return;
  }

  container.innerHTML = categories.map(cat => {
    const nomsHtml = (cat.nominees || [])
      .slice()
      .sort((a, b) => (b.votes || 0) - (a.votes || 0))
      .map(n => `
        <div style="display:flex; justify-content:space-between; font-size:0.86rem; padding:4px 0; border-bottom:1px solid rgba(255,255,255,0.04);">
          <span>${escapeHtml(n.name)}</span>
          <strong style="color: var(--gold-bright);">${n.votes || 0} votos (${n.percent || 0}%)</strong>
        </div>
      `).join('');

    return `
      <div class="cat-list-item">
        <div class="cat-list-head">
          <div>
            <strong>${escapeHtml(cat.icon)} ${escapeHtml(cat.title)}</strong>
            <span style="font-size:0.78rem; color:var(--text-muted); margin-left:8px;">
              (${cat.total_votes || 0} votos totales · ${cat.is_active ? 'Activa' : 'Oculta'})
            </span>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn-secondary btn-edit-cat" data-id="${escapeHtml(cat.id)}">Editar</button>
            <button type="button" class="btn-ghost-sm btn-del-cat" data-id="${escapeHtml(cat.id)}" style="color:#fda4af;">Eliminar</button>
          </div>
        </div>
        <div>${nomsHtml}</div>
      </div>
    `;
  }).join('');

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

function addNomineeRow(nom = {}) {
  const wrap = document.getElementById('nominees-editor');
  const row = document.createElement('div');
  row.className = 'nominee-row';
  row.dataset.nomId = nom.id || '';
  row.innerHTML = `
    <input type="text" class="input-field nom-name" placeholder="Nombre nominado" value="${escapeHtml(nom.name || '')}">
    <input type="text" class="input-field nom-sub" placeholder="Descripción corta" value="${escapeHtml(nom.subtitle || '')}">
    <input type="url" class="input-field nom-img" placeholder="URL imagen (opcional)" value="${escapeHtml(nom.image_url || '')}">
    <input type="url" class="input-field nom-clip" placeholder="URL clip (opcional)" value="${escapeHtml(nom.clip_url || '')}">
    <button type="button" class="btn-ghost-sm btn-rem-nom">✕</button>
  `;
  row.querySelector('.btn-rem-nom').addEventListener('click', () => row.remove());
  wrap.appendChild(row);
}

function loadCategoryIntoEditor(cat) {
  document.getElementById('editor-heading').textContent = `Editando: ${cat.title}`;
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
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetCategoryEditor() {
  document.getElementById('editor-heading').textContent = 'Crear / Editar Categoría';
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
