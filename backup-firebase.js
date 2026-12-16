/**
 * Script para extraer un respaldo completo de Firebase Firestore a coty-backup.json
 * Uso:
 *   1. Guarda el JSON de tu proyecto viejo de Firebase como "firebase-old.json" en esta carpeta
 *      (o define FIREBASE_SERVICE_ACCOUNT en .env).
 *   2. Ejecuta: node backup-firebase.js
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

async function main() {
    const oldKeyPath = path.join(__dirname, 'firebase-old.json');
    const defaultKeyPath = path.join(__dirname, 'firebase-key.json');

    let serviceAccount = null;
    if (fs.existsSync(oldKeyPath)) {
        serviceAccount = JSON.parse(fs.readFileSync(oldKeyPath, 'utf8'));
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    } else if (fs.existsSync(defaultKeyPath)) {
        serviceAccount = JSON.parse(fs.readFileSync(defaultKeyPath, 'utf8'));
    } else {
        console.error('❌ No se encontró firebase-old.json ni firebase-key.json en esta carpeta.');
        process.exit(1);
    }

    if (serviceAccount.private_key) {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });

    const db = admin.firestore();
    console.log('🔥 Conectado a proyecto Firebase:', serviceAccount.project_id);

    try {
        const [usersSnap, catsSnap, votesSnap, settingsSnap] = await Promise.all([
            db.collection('coty_users').get(),
            db.collection('coty_categories').get(),
            db.collection('coty_votes').get(),
            db.collection('coty_settings').doc('global').get()
        ]);

        const backup = {
            exported_at: new Date().toISOString(),
            project_id: serviceAccount.project_id,
            users: usersSnap.docs.map(d => d.data()),
            categories: catsSnap.docs.map(d => d.data()),
            votes: votesSnap.docs.map(d => d.data()),
            settings: settingsSnap.exists ? settingsSnap.data() : null
        };

        const outPath = path.join(__dirname, 'coty-backup.json');
        fs.writeFileSync(outPath, JSON.stringify(backup, null, 2), 'utf8');
        console.log(`✅ Respaldo guardado en: ${outPath}`);
        console.log(`   Usuarios: ${backup.users.length} | Categorías: ${backup.categories.length} | Votos: ${backup.votes.length}`);
    } catch (err) {
        if (String(err.message).includes('RESOURCE_EXHAUSTED')) {
            console.error('❌ La cuota diaria de este proyecto de Firebase sigue agotada.');
            console.error('   Vuelve a ejecutar "node backup-firebase.js" después de las 2:00 AM (CDMX) cuando Firebase reinicie la cuota.');
        } else {
            console.error('❌ Error extrayendo datos:', err.message);
        }
        process.exit(1);
    }
}

main();
