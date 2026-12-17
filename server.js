/**
 * Capibara Of The Year (COTY) — Backend Server
 * Plataforma de Votaciones estilo GOTY con Twitch OAuth 2.0 + Firebase Firestore / SQLite
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const http = require('http');
const db = require('./db');
const seedCategories = require('./seed-categories');

const app = express();
app.set('trust proxy', 1);

const PORT = process.env.PORT || 3002;
const STREAMER_LOGIN = (process.env.STREAMER_LOGIN || 'yocapi_pr').toLowerCase();
const TWITCH_CLIENT_ID = (process.env.TWITCH_CLIENT_ID || '').trim();
const TWITCH_CLIENT_SECRET = (process.env.TWITCH_CLIENT_SECRET || '').trim();
const TWITCH_OAUTH_CONFIGURED = Boolean(
    TWITCH_CLIENT_ID &&
    TWITCH_CLIENT_SECRET &&
    !TWITCH_CLIENT_ID.startsWith('tu_') &&
    !TWITCH_CLIENT_SECRET.startsWith('tu_')
);
const ALLOW_DEV_LOGIN = process.env.ALLOW_DEV_LOGIN === 'true' || (!TWITCH_OAUTH_CONFIGURED && process.env.NODE_ENV !== 'production');
const ADMIN_KEY = process.env.ADMIN_KEY || 'coty_admin_2026';
const SESSION_SECRET = process.env.SESSION_SECRET || TWITCH_CLIENT_SECRET || ADMIN_KEY || 'coty_session_secret_2026';
const ADMIN_TWITCH_LOGINS = (process.env.ADMIN_TWITCH_LOGINS || STREAMER_LOGIN)
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);

const DEFAULT_SETTINGS = {
    event_title: 'Capibara Of The Year',
    event_short: 'COTY',
    event_year: '2026',
    event_subtitle: 'Primera edición de los COTY de la comunidad de yocapi_pr.',
    voting_open: true,
    show_live_results: false
};

let appSettings = { ...DEFAULT_SETTINGS };

// Caché en memoria para reducir lecturas en Firestore en >99%
const dataCache = {
    categories: null,
    votes: null,
    usersCount: null,
    dbCooldownUntil: 0,
    dataVersion: 1
};
const sessionsCache = new Map(); // token -> { session, cachedAt }
const SESSION_CACHE_TTL_MS = 15 * 60 * 1000;

function markDbQuotaCooldown(err) {
    if (String(err?.message || '').includes('RESOURCE_EXHAUSTED')) {
        dataCache.dbCooldownUntil = Date.now() + 60_000;
    }
}

function isDbInCooldown() {
    return Date.now() < dataCache.dbCooldownUntil;
}

async function getCachedCategories({ includeInactive = false } = {}) {
    if (!dataCache.categories) {
        if (isDbInCooldown()) {
            return includeInactive ? seedCategories : seedCategories.filter(c => c.is_active !== false);
        }
        try {
            const dbCats = await db.getCategories({ includeInactive: true });
            if (dbCats && dbCats.length > 0) {
                dataCache.categories = dbCats;
            } else {
                return includeInactive ? seedCategories : seedCategories.filter(c => c.is_active !== false);
            }
        } catch (err) {
            markDbQuotaCooldown(err);
            console.warn('⚠️ [Cache] Usando respaldo local seed-categories:', err.message);
            return includeInactive ? seedCategories : seedCategories.filter(c => c.is_active !== false);
        }
    }
    if (includeInactive) return dataCache.categories;
    return dataCache.categories.filter(c => c.is_active !== false);
}

async function getCachedVotes() {
    if (!dataCache.votes) {
        if (isDbInCooldown()) return [];
        try {
            dataCache.votes = await db.getAllVotes();
        } catch (err) {
            markDbQuotaCooldown(err);
            throw err;
        }
    }
    return dataCache.votes;
}

async function getCachedUsersCount() {
    if (dataCache.usersCount === null) {
        if (isDbInCooldown()) return 0;
        try {
            dataCache.usersCount = await db.getAllUsersCount();
        } catch (err) {
            markDbQuotaCooldown(err);
            return 0;
        }
    }
    return dataCache.usersCount;
}

function getCachedUserVotesMap(votes, twitchId) {
    const tid = String(twitchId);
    const map = {};
    for (const v of votes) {
        if (String(v.twitch_id) === tid) {
            map[v.category_id] = v.nominee_id;
        }
    }
    return map;
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use('/img', express.static(path.join(__dirname, 'public', 'img'), { maxAge: '1d' }));
app.use('/video', express.static(path.join(__dirname, 'public', 'video'), { maxAge: '1d' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getBaseUrl(req) {
    if (process.env.APP_URL) {
        return process.env.APP_URL.replace(/\/+$/, '');
    }
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    return `${proto}://${host}`;
}

function slugify(text) {
    return String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || ('cat-' + Date.now());
}

function isCookieSecure(req) {
    return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function createSignedSessionToken(user, ttlDays = 14) {
    const payload = {
        tid: String(user.twitch_id),
        u: String(user.username).toLowerCase(),
        dn: user.display_name || user.username,
        img: user.profile_image || '',
        exp: Date.now() + ttlDays * 86400_000
    };
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
    return `${body}.${sig}`;
}

function verifySignedSessionToken(token) {
    if (!token || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    try {
        const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        if (!p?.tid || !p?.exp || Date.now() > p.exp) return null;
        return {
            twitch_id: p.tid,
            username: p.u,
            display_name: p.dn,
            profile_image: p.img || '',
            expires_at: new Date(p.exp).toISOString()
        };
    } catch (_) {
        return null;
    }
}

function setSessionCookie(req, res, token) {
    res.cookie('coty_session', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isCookieSecure(req),
        maxAge: 14 * 86400 * 1000
    });
}

async function getAuthenticatedUser(req) {
    const token = req.cookies?.coty_session || req.headers.authorization?.replace('Bearer ', '').trim();
    if (!token) return null;

    // 1. Verificar token firmado (0 lecturas a Firestore)
    const signedSession = verifySignedSessionToken(token);
    if (signedSession) return signedSession;

    // 2. Fallback para sesiones antiguas guardadas en BD/caché
    const cached = sessionsCache.get(token);
    if (cached && (Date.now() - cached.cachedAt) < SESSION_CACHE_TTL_MS) {
        if (new Date(cached.session.expires_at) > new Date()) {
            return cached.session;
        }
        sessionsCache.delete(token);
    }

    if (isDbInCooldown()) return null;
    try {
        const session = await db.getSession(token);
        if (session) {
            sessionsCache.set(token, { session, cachedAt: Date.now() });
        }
        return session;
    } catch (err) {
        markDbQuotaCooldown(err);
        return null;
    }
}

async function requireAuth(req, res, next) {
    try {
        const user = await getAuthenticatedUser(req);
        if (!user) {
            return res.status(401).json({ error: 'Debes conectar tu cuenta de Twitch para votar.' });
        }
        req.user = user;
        next();
    } catch (err) {
        console.error('Error en requireAuth:', err);
        res.status(401).json({ error: 'Sesión inválida o expirada.' });
    }
}

async function requireAdmin(req, res, next) {
    const key = req.headers['x-admin-key'] || req.query.key || '';
    if (key && key === ADMIN_KEY) {
        return next();
    }
    const user = await getAuthenticatedUser(req);
    if (user && ADMIN_TWITCH_LOGINS.includes(user.username.toLowerCase())) {
        req.user = user;
        return next();
    }
    return res.status(403).json({ error: 'Acceso denegado. Se requiere clave de administrador o cuenta autorizada.' });
}

function computeResults(categories, votes) {
    const countsByCategory = {};
    for (const v of votes) {
        if (!countsByCategory[v.category_id]) countsByCategory[v.category_id] = {};
        countsByCategory[v.category_id][v.nominee_id] = (countsByCategory[v.category_id][v.nominee_id] || 0) + 1;
    }

    return categories.map(cat => {
        const catCounts = countsByCategory[cat.id] || {};
        const totalVotes = Object.values(catCounts).reduce((sum, n) => sum + n, 0);
        const nominees = (cat.nominees || []).map(nom => {
            const count = catCounts[nom.id] || 0;
            const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 1000) / 10 : 0;
            return { ...nom, votes: count, percent };
        });
        return {
            ...cat,
            total_votes: totalVotes,
            nominees
        };
    });
}

// ─── Health Check (Render) ───────────────────────────────────────────────────

app.get(['/health', '/ping', '/api/health'], (req, res) => {
    res.json({
        status: 'ok',
        service: 'capibara-of-the-year',
        db_mode: db.getMode(),
        twitch_oauth: TWITCH_OAUTH_CONFIGURED
    });
});

// ─── Twitch OAuth 2.0 ────────────────────────────────────────────────────────

app.get('/auth/twitch', (req, res) => {
    if (!TWITCH_OAUTH_CONFIGURED) {
        return res.status(503).send(
            'Twitch OAuth no está configurado. Define TWITCH_CLIENT_ID y TWITCH_CLIENT_SECRET en tus variables de entorno.'
        );
    }

    const state = crypto.randomBytes(16).toString('hex');
    res.cookie('coty_oauth_state', state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isCookieSecure(req),
        maxAge: 10 * 60 * 1000
    });

    const redirectUri = `${getBaseUrl(req)}/auth/twitch/callback`;
    const params = new URLSearchParams({
        client_id: TWITCH_CLIENT_ID,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: '',
        state
    });

    res.redirect(`https://id.twitch.tv/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/twitch/callback', async (req, res) => {
    try {
        const { code, state, error, error_description } = req.query;
        if (error) {
            return res.redirect('/?auth_error=' + encodeURIComponent(error_description || error));
        }

        const expectedState = req.cookies?.coty_oauth_state;
        res.clearCookie('coty_oauth_state');

        if (!code || !state || !expectedState || state !== expectedState) {
            return res.redirect('/?auth_error=' + encodeURIComponent('Estado OAuth inválido. Intenta conectar de nuevo.'));
        }

        const redirectUri = `${getBaseUrl(req)}/auth/twitch/callback`;

        // 1. Intercambiar code por access_token
        const tokenRes = await fetch('https://id.twitch.tv/oauth2/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: TWITCH_CLIENT_ID,
                client_secret: TWITCH_CLIENT_SECRET,
                code: String(code),
                grant_type: 'authorization_code',
                redirect_uri: redirectUri
            })
        });

        if (!tokenRes.ok) {
            const errText = await tokenRes.text();
            console.error('[Twitch OAuth] Error token:', errText);
            return res.redirect('/?auth_error=' + encodeURIComponent('No se pudo validar el acceso con Twitch.'));
        }

        const tokenData = await tokenRes.json();

        // 2. Obtener perfil del usuario desde Twitch Helix
        const userRes = await fetch('https://api.twitch.tv/helix/users', {
            headers: {
                'Client-Id': TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${tokenData.access_token}`
            }
        });

        if (!userRes.ok) {
            const errText = await userRes.text();
            console.error('[Twitch OAuth] Error helix/users:', errText);
            return res.redirect('/?auth_error=' + encodeURIComponent('No se pudo obtener tu perfil de Twitch.'));
        }

        const userData = await userRes.json();
        const twitchUser = userData?.data?.[0];
        if (!twitchUser) {
            return res.redirect('/?auth_error=' + encodeURIComponent('Perfil de Twitch vacío.'));
        }

        const savedUser = await db.upsertUser({
            twitch_id: twitchUser.id,
            username: twitchUser.login,
            display_name: twitchUser.display_name,
            profile_image: twitchUser.profile_image_url
        });
        if (savedUser._isNew && dataCache.usersCount !== null) {
            dataCache.usersCount++;
        }

        const sessionToken = createSignedSessionToken(savedUser);
        setSessionCookie(req, res, sessionToken);

        res.redirect('/');
    } catch (err) {
        console.error('[Twitch OAuth] Callback error:', err);
        res.redirect('/?auth_error=' + encodeURIComponent('Error interno conectando con Twitch.'));
    }
});

// Modo de prueba local (solo activo cuando ALLOW_DEV_LOGIN=true)
app.post('/auth/dev-login', async (req, res) => {
    if (!ALLOW_DEV_LOGIN) {
        return res.status(403).json({ error: 'El modo de prueba local está deshabilitado.' });
    }
    const rawUsername = String(req.body?.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (rawUsername.length < 2) {
        return res.status(400).json({ error: 'Ingresa un nombre de usuario válido (mínimo 2 caracteres).' });
    }

    const savedUser = await db.upsertUser({
        twitch_id: 'dev_' + rawUsername,
        username: rawUsername,
        display_name: req.body?.display_name?.trim() || rawUsername,
        profile_image: ''
    });
    if (savedUser._isNew && dataCache.usersCount !== null) {
        dataCache.usersCount++;
    }

    const sessionToken = createSignedSessionToken(savedUser);
    setSessionCookie(req, res, sessionToken);

    res.json({ ok: true, user: savedUser });
});

app.post('/auth/logout', async (req, res) => {
    const token = req.cookies?.coty_session;
    if (token && !token.includes('.')) {
        sessionsCache.delete(token);
        await db.deleteSession(token).catch(() => {});
    }
    res.clearCookie('coty_session');
    res.json({ ok: true });
});

// ─── API Pública y de Votación ───────────────────────────────────────────────

app.get('/api/config', (req, res) => {
    res.json({
        ...appSettings,
        streamer_login: STREAMER_LOGIN,
        twitch_oauth_configured: TWITCH_OAUTH_CONFIGURED,
        allow_dev_login: ALLOW_DEV_LOGIN,
        data_version: dataCache.dataVersion
    });
});

app.get('/api/me', async (req, res) => {
    try {
        const user = await getAuthenticatedUser(req);
        if (!user) {
            return res.json({ authenticated: false, user: null, votes: {} });
        }
        const allVotes = await getCachedVotes();
        const votes = getCachedUserVotesMap(allVotes, user.twitch_id);
        res.json({
            authenticated: true,
            user: {
                twitch_id: user.twitch_id,
                username: user.username,
                display_name: user.display_name,
                profile_image: user.profile_image,
                is_admin: ADMIN_TWITCH_LOGINS.includes(user.username.toLowerCase())
            },
            votes
        });
    } catch (err) {
        console.error('Error en /api/me:', err);
        res.status(500).json({ error: 'Error cargando sesión' });
    }
});

app.get('/api/categories', async (req, res) => {
    try {
        const categories = await getCachedCategories({ includeInactive: false });
        const needsResults = appSettings.show_live_results || categories.some(c => c.winner_revealed);
        if (!needsResults) {
            return res.json({ categories });
        }
        let votes = [];
        try {
            votes = await getCachedVotes();
        } catch (err) {
            console.warn('⚠️ [Cache] No se pudieron leer votos (' + err.message + ').');
            return res.json({ categories });
        }
        const withResults = computeResults(categories, votes);
        const filtered = withResults.map(cat => {
            if (appSettings.show_live_results || cat.winner_revealed) {
                return cat;
            }
            // Ocultar conteos si esta categoría aún no revela ganador
            return {
                ...cat,
                total_votes: undefined,
                nominees: (cat.nominees || []).map(({ votes: _v, percent: _p, ...rest }) => rest)
            };
        });
        res.json({ categories: filtered });
    } catch (err) {
        console.error('Error en /api/categories:', err);
        res.status(500).json({ error: 'Error cargando categorías' });
    }
});

app.post('/api/vote', requireAuth, async (req, res) => {
    try {
        if (!appSettings.voting_open) {
            return res.status(403).json({ error: 'Las votaciones están cerradas en este momento.' });
        }

        const { category_id, nominee_id } = req.body || {};
        if (!category_id || !nominee_id) {
            return res.status(400).json({ error: 'Falta category_id o nominee_id.' });
        }

        const categories = await getCachedCategories({ includeInactive: true });
        const category = categories.find(c => c.id === category_id);
        if (!category || !category.is_active) {
            return res.status(404).json({ error: 'La categoría no existe o no está activa.' });
        }
        if (category.voting_closed) {
            return res.status(403).json({ error: 'Las votaciones para esta categoría ya fueron cerradas.' });
        }

        const nomineeExists = (category.nominees || []).some(n => n.id === nominee_id);
        if (!nomineeExists) {
            return res.status(400).json({ error: 'El nominado seleccionado no pertenece a esta categoría.' });
        }

        const allVotes = await getCachedVotes();
        const existingVotes = getCachedUserVotesMap(allVotes, req.user.twitch_id);
        if (existingVotes[category_id]) {
            return res.status(403).json({ error: 'Ya emitiste tu voto definitivo en esta categoría y no puede modificarse.' });
        }

        const vote = await db.castVote({
            twitch_id: req.user.twitch_id,
            username: req.user.username,
            category_id,
            nominee_id
        });
        if (dataCache.votes) {
            dataCache.votes.push(vote);
        }
        dataCache.dataVersion++;

        const userVotes = getCachedUserVotesMap(await getCachedVotes(), req.user.twitch_id);
        res.json({ ok: true, vote, votes: userVotes });
    } catch (err) {
        console.error('Error en /api/vote:', err);
        res.status(500).json({ error: 'No se pudo registrar tu voto.' });
    }
});

app.get('/api/results', async (req, res) => {
    if (!appSettings.show_live_results) {
        return res.status(403).json({ error: 'Los resultados están ocultos hasta la ceremonia.' });
    }
    const categories = await getCachedCategories({ includeInactive: false });
    const votes = await getCachedVotes();
    res.json({ results: computeResults(categories, votes) });
});

// ─── API de Administración (/admin) ──────────────────────────────────────────

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    try {
        const [categories, votes, totalUsers] = await Promise.all([
            getCachedCategories({ includeInactive: true }),
            getCachedVotes(),
            getCachedUsersCount()
        ]);

        const uniqueVoters = new Set(votes.map(v => v.twitch_id)).size;

        res.json({
            db_mode: db.getMode(),
            twitch_oauth_configured: TWITCH_OAUTH_CONFIGURED,
            settings: appSettings,
            usage: db.getUsageStats(),
            stats: {
                total_users: totalUsers,
                unique_voters: uniqueVoters,
                total_votes: votes.length,
                total_categories: categories.length
            },
            categories: computeResults(categories, votes),
            votes
        });
    } catch (err) {
        console.error('Error en /api/admin/overview:', err);
        res.status(500).json({ error: 'Error cargando panel de administración.' });
    }
});

app.get('/api/admin/ceremony-preview', requireAdmin, async (req, res) => {
    try {
        const [categories, votes] = await Promise.all([
            getCachedCategories({ includeInactive: false }),
            getCachedVotes()
        ]);
        const previewCategories = computeResults(categories, votes).map(cat => ({
            ...cat,
            winner_revealed: true
        }));
        res.json({ categories: previewCategories });
    } catch (err) {
        console.error('Error en /api/admin/ceremony-preview:', err);
        res.status(500).json({ error: 'Error cargando ensayo privado.' });
    }
});

app.post('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const updated = {
            ...appSettings,
            event_title: body.event_title !== undefined ? String(body.event_title).trim() : appSettings.event_title,
            event_short: body.event_short !== undefined ? String(body.event_short).trim() : appSettings.event_short,
            event_year: body.event_year !== undefined ? String(body.event_year).trim() : appSettings.event_year,
            event_subtitle: body.event_subtitle !== undefined ? String(body.event_subtitle).trim() : appSettings.event_subtitle,
            voting_open: body.voting_open !== undefined ? Boolean(body.voting_open) : appSettings.voting_open,
            show_live_results: body.show_live_results !== undefined ? Boolean(body.show_live_results) : appSettings.show_live_results
        };
        appSettings = updated;
        await db.saveAppSettings(appSettings);
        dataCache.dataVersion++;
        res.json({ ok: true, settings: appSettings });
    } catch (err) {
        console.error('Error en /api/admin/settings:', err);
        res.status(500).json({ error: 'Error guardando configuración.' });
    }
});

app.post('/api/admin/categories', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        if (!body.title || !String(body.title).trim()) {
            return res.status(400).json({ error: 'El título de la categoría es obligatorio.' });
        }

        const id = body.id ? slugify(body.id) : slugify(body.title);
        const nominees = Array.isArray(body.nominees)
            ? body.nominees
                .filter(n => n && String(n.name || '').trim())
                .map((n, idx) => ({
                    id: n.id ? slugify(n.id) : `${id}-nom-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
                    name: String(n.name).trim(),
                    author: String(n.author || '').trim(),
                    subtitle: String(n.subtitle || '').trim(),
                    image_url: String(n.image_url || '').trim(),
                    artwork_url: String(n.artwork_url || '').trim(),
                    video_url: String(n.video_url || '').trim(),
                    clip_url: String(n.clip_url || '').trim()
                }))
            : [];

        const existingCat = await db.getCategoryById(id);
        const saved = await db.saveCategory({
            id,
            title: body.title,
            subtitle: body.subtitle || '',
            icon: body.icon || '🏆',
            sort_order: Number(body.sort_order ?? 0),
            is_active: body.is_active !== false,
            voting_closed: body.voting_closed !== undefined ? Boolean(body.voting_closed) : Boolean(existingCat?.voting_closed),
            winner_revealed: body.winner_revealed !== undefined ? Boolean(body.winner_revealed) : Boolean(existingCat?.winner_revealed),
            nominees
        });
        dataCache.categories = null;
        dataCache.dataVersion++;
        res.json({ ok: true, category: saved });
    } catch (err) {
        console.error('Error en /api/admin/categories:', err);
        res.status(500).json({ error: 'Error guardando categoría.' });
    }
});

app.post('/api/admin/category-control', requireAdmin, async (req, res) => {
    try {
        const { category_id, voting_closed, winner_revealed } = req.body || {};
        if (!category_id) {
            return res.status(400).json({ error: 'Falta category_id.' });
        }
        const cat = await db.getCategoryById(category_id);
        if (!cat) {
            return res.status(404).json({ error: 'Categoría no encontrada.' });
        }
        const saved = await db.saveCategory({
            ...cat,
            voting_closed: voting_closed !== undefined ? Boolean(voting_closed) : Boolean(cat.voting_closed),
            winner_revealed: winner_revealed !== undefined ? Boolean(winner_revealed) : Boolean(cat.winner_revealed)
        });
        dataCache.categories = null;
        dataCache.dataVersion++;
        res.json({ ok: true, category: saved });
    } catch (err) {
        console.error('Error en /api/admin/category-control:', err);
        res.status(500).json({ error: 'Error actualizando control de categoría.' });
    }
});

app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    try {
        await db.deleteCategory(req.params.id);
        dataCache.categories = null;
        dataCache.votes = null;
        dataCache.dataVersion++;
        res.json({ ok: true });
    } catch (err) {
        console.error('Error en DELETE /api/admin/categories:', err);
        res.status(500).json({ error: 'Error eliminando categoría.' });
    }
});

app.delete('/api/admin/votes/:id', requireAdmin, async (req, res) => {
    try {
        const voteId = req.params.id;
        await db.deleteVote(voteId);
        if (dataCache.votes) {
            dataCache.votes = dataCache.votes.filter(v => v.id !== voteId);
        }
        dataCache.dataVersion++;
        res.json({ ok: true });
    } catch (err) {
        console.error('Error en DELETE /api/admin/votes:', err);
        res.status(500).json({ error: 'Error eliminando voto.' });
    }
});

app.post('/api/admin/seed-reset', requireAdmin, async (req, res) => {
    try {
        const existing = await db.getCategories({ includeInactive: true });
        for (const cat of existing) {
            await db.deleteCategory(cat.id);
        }
        for (const cat of seedCategories) {
            await db.saveCategory(cat);
        }
        dataCache.categories = null;
        dataCache.votes = null;
        dataCache.dataVersion++;
        res.json({ ok: true, count: seedCategories.length });
    } catch (err) {
        console.error('Error en /api/admin/seed-reset:', err);
        res.status(500).json({ error: 'Error restaurando categorías.' });
    }
});

app.get('/api/admin/export-backup', requireAdmin, async (req, res) => {
    try {
        const backup = await db.exportAllData();
        res.setHeader('Content-Disposition', 'attachment; filename="coty-backup.json"');
        res.json(backup);
    } catch (err) {
        console.error('Error en /api/admin/export-backup:', err);
        res.status(500).json({ error: 'Error exportando respaldo.' });
    }
});

app.post('/api/admin/import-backup', requireAdmin, async (req, res) => {
    try {
        const result = await db.importAllData(req.body);
        dataCache.categories = null;
        dataCache.votes = null;
        dataCache.usersCount = null;
        if (req.body?.settings) {
            appSettings = { ...DEFAULT_SETTINGS, ...req.body.settings };
        }
        dataCache.dataVersion++;
        res.json({ ok: true, imported: result });
    } catch (err) {
        console.error('Error en /api/admin/import-backup:', err);
        res.status(500).json({ error: 'Error importando respaldo.' });
    }
});

// ─── Arranque del Servidor ───────────────────────────────────────────────────

process.on('unhandledRejection', (err) => {
    console.error('⚠️ UnhandledRejection:', err?.message || err);
});

process.on('uncaughtException', (err) => {
    console.error('⚠️ UncaughtException:', err?.message || err);
});

async function warmupCache() {
    try {
        const storedSettings = await db.getAppSettings();
        if (storedSettings) {
            appSettings = { ...DEFAULT_SETTINGS, ...storedSettings };
            dataCache.dataVersion++;
        } else {
            await db.saveAppSettings(appSettings);
        }
    } catch (err) {
        markDbQuotaCooldown(err);
        console.error('⚠️ Error cargando appSettings:', err.message);
    }

    try {
        const existingCats = await db.getCategories({ includeInactive: true });
        if (existingCats.length === 0) {
            console.log('🌱 [Seed] Base de datos sin categorías. Creando categorías de ejemplo...');
            for (const cat of seedCategories) {
                await db.saveCategory(cat);
            }
            dataCache.categories = [...seedCategories];
        } else {
            // Sincronizar nombres/títulos de seed-categories.js sin tocar votos ni estados
            const seedMap = new Map(seedCategories.map(s => [s.id, s]));
            const synced = [];
            for (const existing of existingCats) {
                const seedCat = seedMap.get(existing.id);
                if (!seedCat) {
                    synced.push(existing);
                    continue;
                }
                const seedNomMap = new Map((seedCat.nominees || []).map(n => [n.id, n]));
                let changed = existing.title !== seedCat.title
                    || existing.subtitle !== seedCat.subtitle
                    || existing.icon !== seedCat.icon
                    || Number(existing.sort_order) !== Number(seedCat.sort_order);

                const updatedNominees = (existing.nominees || []).map(nom => {
                    const sNom = seedNomMap.get(nom.id);
                    if (!sNom) return nom;
                    if (
                        nom.name !== sNom.name
                        || (nom.author || '') !== (sNom.author || '')
                        || (nom.image_url || '') !== (sNom.image_url || '')
                        || (nom.artwork_url || '') !== (sNom.artwork_url || '')
                    ) {
                        changed = true;
                        return {
                            ...nom,
                            name: sNom.name,
                            author: sNom.author || '',
                            image_url: sNom.image_url || nom.image_url,
                            artwork_url: sNom.artwork_url || ''
                        };
                    }
                    return nom;
                });

                const existingNomIds = new Set(updatedNominees.map(n => n.id));
                for (const sNom of (seedCat.nominees || [])) {
                    if (!existingNomIds.has(sNom.id)) {
                        updatedNominees.push(sNom);
                        changed = true;
                    }
                }

                if (changed) {
                    const updatedCat = await db.saveCategory({
                        ...existing,
                        title: seedCat.title,
                        subtitle: seedCat.subtitle,
                        icon: seedCat.icon,
                        sort_order: seedCat.sort_order,
                        nominees: updatedNominees
                    });
                    synced.push(updatedCat);
                    console.log(`🔄 [Sync] Categoría actualizada sin perder votos: ${updatedCat.id} -> ${updatedCat.title}`);
                } else {
                    synced.push(existing);
                }
            }
            // Insertar categorías nuevas agregadas en seed-categories.js sin borrar votos existentes
            const existingIds = new Set(existingCats.map(c => c.id));
            for (const seedCat of seedCategories) {
                if (!existingIds.has(seedCat.id)) {
                    const createdCat = await db.saveCategory(seedCat);
                    synced.push(createdCat);
                    console.log(`🌱 [Sync] Nueva categoría agregada sin perder votos: ${createdCat.id}`);
                }
            }
            synced.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
            dataCache.categories = synced;
        }
        dataCache.dataVersion++;
    } catch (err) {
        markDbQuotaCooldown(err);
        console.error('⚠️ Error en seed/warmup de categorías:', err.message);
    }
}

async function start() {
    db.initDatabase();

    app.listen(PORT, () => {
        console.log(`🏆 Capibara Of The Year (COTY) activo en http://localhost:${PORT}`);
        console.log(`   Modo DB: ${db.getMode().toUpperCase()} | Twitch OAuth: ${TWITCH_OAUTH_CONFIGURED ? 'ACTIVO' : 'NO CONFIGURADO (Dev Login: ' + ALLOW_DEV_LOGIN + ')'}`);

        // Precargar caché sin bloquear el arranque / healthcheck de Render
        warmupCache();

        // Anti-Sleep Keep-Alive para Render (ping cada 8 min para evitar que Render lo apague)
        const rawTargetUrl = process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || '';
        if (rawTargetUrl && rawTargetUrl.startsWith('http') && !rawTargetUrl.includes('localhost')) {
            const pingUrl = `${rawTargetUrl.replace(/\/$/, '')}/ping`;
            console.log(`[Keep-Alive] ⏰ Anti-sleep activo para Render: ping cada 8 min a ${pingUrl}`);
            setInterval(() => {
                try {
                    const client = pingUrl.startsWith('https') ? https : http;
                    const req = client.get(pingUrl, { timeout: 10000 }, () => {});
                    req.on('error', () => {});
                    req.on('timeout', () => { req.destroy(); });
                } catch (_) {}
            }, 8 * 60 * 1000);
        }
    });
}

start();
