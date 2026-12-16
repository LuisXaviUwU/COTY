/**
 * Capibara Of The Year (COTY) — Capa de Persistencia Dual
 * Soporta:
 *  1. Firebase Firestore (Modo Cloud en Render mediante FIREBASE_SERVICE_ACCOUNT)
 *  2. SQLite nativo (node:sqlite, Fallback local automático para desarrollo)
 */

const fs = require('fs');
const path = require('path');

let mode = 'sqlite';
let firestoreDb = null;
let sqliteDb = null;

const usageStats = {
    reads: 0,
    writes: 0,
    deletes: 0,
    since: new Date().toISOString(),
    daily_read_limit: 50000,
    daily_write_limit: 20000
};

function trackRead(count = 1) {
    usageStats.reads += Math.max(1, Number(count) || 1);
}

function trackWrite(count = 1) {
    usageStats.writes += Math.max(1, Number(count) || 1);
}

function trackDelete(count = 1) {
    usageStats.deletes += Math.max(1, Number(count) || 1);
}

function getUsageStats() {
    return { ...usageStats };
}

function initDatabase() {
    // 1. Intentar Firebase Firestore si está configurado
    try {
        const admin = require('firebase-admin');
        let serviceAccount = null;

        if (process.env.FIREBASE_SERVICE_ACCOUNT) {
            let raw = process.env.FIREBASE_SERVICE_ACCOUNT.trim();
            if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) {
                raw = raw.slice(1, -1);
            }
            if (!raw.startsWith('{')) {
                try {
                    const decoded = Buffer.from(raw, 'base64').toString('utf8');
                    if (decoded.trim().startsWith('{')) raw = decoded;
                } catch (_) {}
            }
            serviceAccount = JSON.parse(raw);
        } else if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
            const keyPath = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
            if (fs.existsSync(keyPath)) {
                serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
            }
        } else {
            const defaultKey = path.join(__dirname, 'firebase-key.json');
            if (fs.existsSync(defaultKey)) {
                serviceAccount = JSON.parse(fs.readFileSync(defaultKey, 'utf8'));
            }
        }

        if (serviceAccount && !admin.apps.length) {
            if (serviceAccount.private_key && typeof serviceAccount.private_key === 'string') {
                serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
            }
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
            firestoreDb = admin.firestore();
            mode = 'firestore';
            console.log('🔥 [DB] Conectado a Firebase Firestore (Modo Cloud)');
            return;
        }
    } catch (e) {
        console.log('[DB] Firebase no configurado (' + e.message + '). Usando SQLite local.');
    }

    // 2. Fallback: SQLite nativo (Node >= 22)
    const { DatabaseSync } = require('node:sqlite');
    const dataDir = path.join(__dirname, 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

    const dbPath = path.join(dataDir, 'coty.db');
    sqliteDb = new DatabaseSync(dbPath);

    sqliteDb.exec(`
        CREATE TABLE IF NOT EXISTS users (
            twitch_id       TEXT PRIMARY KEY,
            username        TEXT NOT NULL,
            display_name    TEXT NOT NULL,
            profile_image   TEXT DEFAULT '',
            created_at      TEXT NOT NULL,
            last_login_at   TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token           TEXT PRIMARY KEY,
            twitch_id       TEXT NOT NULL,
            username        TEXT NOT NULL,
            display_name    TEXT NOT NULL,
            profile_image   TEXT DEFAULT '',
            created_at      TEXT NOT NULL,
            expires_at      TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
            id              TEXT PRIMARY KEY,
            title           TEXT NOT NULL,
            subtitle        TEXT DEFAULT '',
            icon            TEXT DEFAULT '🏆',
            sort_order      INTEGER DEFAULT 0,
            is_active       INTEGER DEFAULT 1,
            voting_closed   INTEGER DEFAULT 0,
            winner_revealed INTEGER DEFAULT 0,
            nominees_json   TEXT NOT NULL DEFAULT '[]',
            created_at      TEXT NOT NULL,
            updated_at      TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS votes (
            id              TEXT PRIMARY KEY,
            twitch_id       TEXT NOT NULL,
            username        TEXT NOT NULL,
            category_id     TEXT NOT NULL,
            nominee_id      TEXT NOT NULL,
            voted_at        TEXT NOT NULL,
            updated_at      TEXT NOT NULL,
            UNIQUE(twitch_id, category_id)
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            key             TEXT PRIMARY KEY,
            value           TEXT NOT NULL,
            updated_at      TEXT NOT NULL
        );
    `);

    try { sqliteDb.exec('ALTER TABLE categories ADD COLUMN voting_closed INTEGER DEFAULT 0;'); } catch (_) {}
    try { sqliteDb.exec('ALTER TABLE categories ADD COLUMN winner_revealed INTEGER DEFAULT 0;'); } catch (_) {}

    console.log('💾 [DB] Conectado a SQLite local en', dbPath);
}

function getMode() {
    return mode;
}

// ─── Usuarios (vinculados por twitch_id) ─────────────────────────────────────

async function upsertUser({ twitch_id, username, display_name, profile_image }) {
    const now = new Date().toISOString();
    const id = String(twitch_id);
    const cleanUser = String(username).toLowerCase();

    if (mode === 'firestore') {
        const ref = firestoreDb.collection('coty_users').doc(id);
        const snap = await ref.get();
        trackRead(1);
        const existing = snap.exists ? snap.data() : null;
        const changed = !existing
            || existing.username !== cleanUser
            || existing.display_name !== (display_name || cleanUser)
            || existing.profile_image !== (profile_image || '');
        const data = {
            twitch_id: id,
            username: cleanUser,
            display_name: display_name || cleanUser,
            profile_image: profile_image || '',
            last_login_at: now
        };
        if (!snap.exists) data.created_at = now;
        if (changed) {
            await ref.set(data, { merge: true });
            trackWrite(1);
        }
        return { ...(existing || {}), ...data, _isNew: !snap.exists };
    }

    const existing = sqliteDb.prepare('SELECT * FROM users WHERE twitch_id = ?').get(id);
    if (existing) {
        sqliteDb.prepare(`
            UPDATE users SET username = ?, display_name = ?, profile_image = ?, last_login_at = ?
            WHERE twitch_id = ?
        `).run(cleanUser, display_name || cleanUser, profile_image || '', now, id);
    } else {
        sqliteDb.prepare(`
            INSERT INTO users (twitch_id, username, display_name, profile_image, created_at, last_login_at)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, cleanUser, display_name || cleanUser, profile_image || '', now, now);
    }
    return sqliteDb.prepare('SELECT * FROM users WHERE twitch_id = ?').get(id);
}

async function getAllUsersCount() {
    if (mode === 'firestore') {
        const agg = await firestoreDb.collection('coty_users').count().get();
        trackRead(1);
        return agg.data().count || 0;
    }
    const row = sqliteDb.prepare('SELECT COUNT(*) as total FROM users').get();
    return row ? row.total : 0;
}

// ─── Sesiones ────────────────────────────────────────────────────────────────

async function createSession(token, user, ttlDays = 14) {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlDays * 86400_000);
    const session = {
        token,
        twitch_id: String(user.twitch_id),
        username: String(user.username).toLowerCase(),
        display_name: user.display_name || user.username,
        profile_image: user.profile_image || '',
        created_at: now.toISOString(),
        expires_at: expires.toISOString()
    };

    if (mode === 'firestore') {
        await firestoreDb.collection('coty_sessions').doc(token).set(session);
        return session;
    }

    sqliteDb.prepare(`
        INSERT INTO sessions (token, twitch_id, username, display_name, profile_image, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
        session.token,
        session.twitch_id,
        session.username,
        session.display_name,
        session.profile_image,
        session.created_at,
        session.expires_at
    );
    return session;
}

async function getSession(token) {
    if (!token) return null;
    let session = null;

    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_sessions').doc(token).get();
        if (snap.exists) session = snap.data();
    } else {
        session = sqliteDb.prepare('SELECT * FROM sessions WHERE token = ?').get(token) || null;
    }

    if (!session) return null;
    if (new Date(session.expires_at) <= new Date()) {
        await deleteSession(token);
        return null;
    }
    return session;
}

async function deleteSession(token) {
    if (!token) return;
    if (mode === 'firestore') {
        await firestoreDb.collection('coty_sessions').doc(token).delete();
        return;
    }
    sqliteDb.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// ─── Categorías y Nominados ──────────────────────────────────────────────────

async function getCategories({ includeInactive = false } = {}) {
    let list = [];
    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_categories').get();
        trackRead(snap.size || 1);
        list = snap.docs.map(d => d.data());
    } else {
        const rows = sqliteDb.prepare('SELECT * FROM categories').all();
        list = rows.map(r => ({
            id: r.id,
            title: r.title,
            subtitle: r.subtitle,
            icon: r.icon,
            sort_order: r.sort_order,
            is_active: Boolean(r.is_active),
            voting_closed: Boolean(r.voting_closed),
            winner_revealed: Boolean(r.winner_revealed),
            nominees: JSON.parse(r.nominees_json || '[]'),
            created_at: r.created_at,
            updated_at: r.updated_at
        }));
    }

    if (!includeInactive) {
        list = list.filter(c => c.is_active !== false);
    }
    list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    return list;
}

async function getCategoryById(id) {
    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_categories').doc(id).get();
        trackRead(1);
        return snap.exists ? snap.data() : null;
    }
    const r = sqliteDb.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!r) return null;
    return {
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        icon: r.icon,
        sort_order: r.sort_order,
        is_active: Boolean(r.is_active),
        voting_closed: Boolean(r.voting_closed),
        winner_revealed: Boolean(r.winner_revealed),
        nominees: JSON.parse(r.nominees_json || '[]'),
        created_at: r.created_at,
        updated_at: r.updated_at
    };
}

async function saveCategory(cat) {
    const now = new Date().toISOString();
    const payload = {
        id: String(cat.id),
        title: String(cat.title).trim(),
        subtitle: String(cat.subtitle || '').trim(),
        icon: String(cat.icon || '🏆').trim(),
        sort_order: Number(cat.sort_order ?? 0),
        is_active: cat.is_active !== false,
        voting_closed: Boolean(cat.voting_closed),
        winner_revealed: Boolean(cat.winner_revealed),
        nominees: Array.isArray(cat.nominees) ? cat.nominees : [],
        created_at: cat.created_at || now,
        updated_at: now
    };

    if (mode === 'firestore') {
        await firestoreDb.collection('coty_categories').doc(payload.id).set(payload, { merge: true });
        trackWrite(1);
        return payload;
    }

    const existing = sqliteDb.prepare('SELECT id, created_at FROM categories WHERE id = ?').get(payload.id);
    if (existing) {
        payload.created_at = existing.created_at;
        sqliteDb.prepare(`
            UPDATE categories
            SET title = ?, subtitle = ?, icon = ?, sort_order = ?, is_active = ?, voting_closed = ?, winner_revealed = ?, nominees_json = ?, updated_at = ?
            WHERE id = ?
        `).run(
            payload.title,
            payload.subtitle,
            payload.icon,
            payload.sort_order,
            payload.is_active ? 1 : 0,
            payload.voting_closed ? 1 : 0,
            payload.winner_revealed ? 1 : 0,
            JSON.stringify(payload.nominees),
            payload.updated_at,
            payload.id
        );
    } else {
        sqliteDb.prepare(`
            INSERT INTO categories (id, title, subtitle, icon, sort_order, is_active, voting_closed, winner_revealed, nominees_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            payload.id,
            payload.title,
            payload.subtitle,
            payload.icon,
            payload.sort_order,
            payload.is_active ? 1 : 0,
            payload.voting_closed ? 1 : 0,
            payload.winner_revealed ? 1 : 0,
            JSON.stringify(payload.nominees),
            payload.created_at,
            payload.updated_at
        );
    }
    return payload;
}

async function deleteCategory(id) {
    if (mode === 'firestore') {
        await firestoreDb.collection('coty_categories').doc(id).delete();
        trackDelete(1);
        // Limpiar votos de esa categoría
        const votesSnap = await firestoreDb.collection('coty_votes').where('category_id', '==', id).get();
        trackRead(votesSnap.size || 1);
        const batch = firestoreDb.batch();
        votesSnap.forEach(doc => batch.delete(doc.ref));
        if (!votesSnap.empty) {
            await batch.commit();
            trackDelete(votesSnap.size);
        }
        return;
    }
    sqliteDb.prepare('DELETE FROM categories WHERE id = ?').run(id);
    sqliteDb.prepare('DELETE FROM votes WHERE category_id = ?').run(id);
}

// ─── Votos (1 voto por twitch_id y category_id) ──────────────────────────────

async function castVote({ twitch_id, username, category_id, nominee_id }) {
    const now = new Date().toISOString();
    const tid = String(twitch_id);
    const voteId = `${tid}_${category_id}`;

    if (mode === 'firestore') {
        const ref = firestoreDb.collection('coty_votes').doc(voteId);
        const data = {
            id: voteId,
            twitch_id: tid,
            username: String(username).toLowerCase(),
            category_id,
            nominee_id,
            voted_at: now,
            updated_at: now
        };
        await ref.set(data);
        trackWrite(1);
        return data;
    }

    const existing = sqliteDb.prepare('SELECT voted_at FROM votes WHERE id = ?').get(voteId);
    if (existing) {
        sqliteDb.prepare(`
            UPDATE votes SET nominee_id = ?, username = ?, updated_at = ?
            WHERE id = ?
        `).run(nominee_id, String(username).toLowerCase(), now, voteId);
    } else {
        sqliteDb.prepare(`
            INSERT INTO votes (id, twitch_id, username, category_id, nominee_id, voted_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(voteId, tid, String(username).toLowerCase(), category_id, nominee_id, now, now);
    }
    return sqliteDb.prepare('SELECT * FROM votes WHERE id = ?').get(voteId);
}

async function getUserVotes(twitch_id) {
    const tid = String(twitch_id);
    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_votes').where('twitch_id', '==', tid).get();
        const map = {};
        snap.forEach(doc => {
            const v = doc.data();
            map[v.category_id] = v.nominee_id;
        });
        return map;
    }
    const rows = sqliteDb.prepare('SELECT category_id, nominee_id FROM votes WHERE twitch_id = ?').all(tid);
    const map = {};
    for (const r of rows) {
        map[r.category_id] = r.nominee_id;
    }
    return map;
}

async function getAllVotes() {
    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_votes').get();
        trackRead(snap.size || 1);
        return snap.docs.map(d => d.data());
    }
    return sqliteDb.prepare('SELECT * FROM votes').all();
}

async function deleteVote(voteId) {
    const id = String(voteId);
    if (mode === 'firestore') {
        await firestoreDb.collection('coty_votes').doc(id).delete();
        trackDelete(1);
        return;
    }
    sqliteDb.prepare('DELETE FROM votes WHERE id = ?').run(id);
}

// ─── Configuración Global (app_settings) ─────────────────────────────────────

async function getAppSettings() {
    if (mode === 'firestore') {
        const snap = await firestoreDb.collection('coty_settings').doc('global').get();
        trackRead(1);
        return snap.exists ? snap.data() : null;
    }
    const row = sqliteDb.prepare('SELECT value FROM app_settings WHERE key = ?').get('global');
    return row ? JSON.parse(row.value) : null;
}

async function saveAppSettings(settings) {
    const now = new Date().toISOString();
    if (mode === 'firestore') {
        await firestoreDb.collection('coty_settings').doc('global').set({ ...settings, updated_at: now }, { merge: true });
        trackWrite(1);
        return;
    }
    const json = JSON.stringify(settings);
    const existing = sqliteDb.prepare('SELECT key FROM app_settings WHERE key = ?').get('global');
    if (existing) {
        sqliteDb.prepare('UPDATE app_settings SET value = ?, updated_at = ? WHERE key = ?').run(json, now, 'global');
    } else {
        sqliteDb.prepare('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)').run('global', json, now);
    }
}

// ─── Respaldo / Migración (Export / Import) ─────────────────────────────────

async function exportAllData() {
    let users = [];
    if (mode === 'firestore') {
        const uSnap = await firestoreDb.collection('coty_users').get();
        users = uSnap.docs.map(d => d.data());
    } else {
        users = sqliteDb.prepare('SELECT * FROM users').all();
    }
    const categories = await getCategories({ includeInactive: true });
    const votes = await getAllVotes();
    const settings = await getAppSettings();
    return {
        exported_at: new Date().toISOString(),
        users,
        categories,
        votes,
        settings
    };
}

async function importAllData(data) {
    const users = Array.isArray(data?.users) ? data.users : [];
    const categories = Array.isArray(data?.categories) ? data.categories : [];
    const votes = Array.isArray(data?.votes) ? data.votes : [];
    const settings = data?.settings || null;

    if (mode === 'firestore') {
        // Escribir en lotes de 400 (límite Firestore batch = 500)
        const ops = [];
        for (const u of users) {
            if (!u?.twitch_id) continue;
            ops.push({ ref: firestoreDb.collection('coty_users').doc(String(u.twitch_id)), data: u });
        }
        for (const c of categories) {
            if (!c?.id) continue;
            ops.push({ ref: firestoreDb.collection('coty_categories').doc(String(c.id)), data: c });
        }
        for (const v of votes) {
            if (!v?.id) continue;
            ops.push({ ref: firestoreDb.collection('coty_votes').doc(String(v.id)), data: v });
        }
        for (let i = 0; i < ops.length; i += 400) {
            const batch = firestoreDb.batch();
            ops.slice(i, i + 400).forEach(op => batch.set(op.ref, op.data, { merge: true }));
            await batch.commit();
        }
        if (settings) {
            await saveAppSettings(settings);
        }
        return { users: users.length, categories: categories.length, votes: votes.length };
    }

    for (const u of users) {
        if (u?.twitch_id) await upsertUser(u);
    }
    for (const c of categories) {
        if (c?.id) await saveCategory(c);
    }
    for (const v of votes) {
        if (v?.twitch_id && v?.category_id && v?.nominee_id) await castVote(v);
    }
    if (settings) await saveAppSettings(settings);
    return { users: users.length, categories: categories.length, votes: votes.length };
}

module.exports = {
    initDatabase,
    getMode,
    getUsageStats,
    upsertUser,
    getAllUsersCount,
    createSession,
    getSession,
    deleteSession,
    getCategories,
    getCategoryById,
    saveCategory,
    deleteCategory,
    castVote,
    getUserVotes,
    getAllVotes,
    deleteVote,
    getAppSettings,
    saveAppSettings,
    exportAllData,
    importAllData
};
