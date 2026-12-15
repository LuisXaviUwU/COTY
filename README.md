# 🏆 Capibara Of The Year (COTY)

Plataforma de votaciones estilo **The Game Awards (GOTY)** con autenticación oficial mediante **Twitch OAuth 2.0**, diseñada para desplegarse en **Render** conectado a **GitHub** y con persistencia en **Firebase Firestore** (o **SQLite** local automático para desarrollo).

---

## ✨ Estructura Base Incluida

1. **Conexión con Twitch OAuth 2.0 (`/auth/twitch` y `/auth/twitch/callback`):**
   - Cada usuario conecta su cuenta real de Twitch y recibe una sesión segura en cookie `HttpOnly`.
   - Se garantiza **1 voto por cuenta de Twitch (`twitch_id`) y por categoría** (con posibilidad de cambiar de voto mientras las votaciones sigan abiertas).
   - Incluye **Modo Prueba Local (`ALLOW_DEV_LOGIN=true`)** para probar todo el flujo sin haber creado todavía la app en Twitch Developer Console.
2. **Persistencia Dual (`db.js`):**
   - **Firebase Firestore** en la nube (vía `FIREBASE_SERVICE_ACCOUNT`) para que los votos y categorías sobrevivan a cualquier redeploy en Render.
   - **SQLite nativo (`node:sqlite`)** automático en local (`data/coty.db`) si no hay credenciales de Firebase.
3. **Interfaz de Votación estilo GOTY (`/`):**
   - Navegación por categorías, barra de progreso de votación, vista de nominados con imagen/clip y resumen en **Mi Boleta**.
4. **Panel de Administración (`/admin`):**
   - Control de apertura/cierre de votaciones (`voting_open`) y visibilidad de resultados (`show_live_results`).
   - Creación, edición y eliminación de categorías y nominados en vivo, además de conteo de votos en tiempo real.

---

## 🚀 Cómo conectar Twitch OAuth y Desplegar en Render

### 1. Crear aplicación en Twitch Developer Console
1. Ve a [dev.twitch.tv/console](https://dev.twitch.tv/console) e inicia sesión.
2. Crea una nueva aplicación (ej. `Capibara Of The Year`).
3. En **OAuth Redirect URLs**, agrega:
   - Local: `http://localhost:3002/auth/twitch/callback`
   - Producción (Render): `https://tu-servicio.onrender.com/auth/twitch/callback`
4. Copia tu **Client ID** y genera un **Client Secret**.

### 2. Despliegue en Render (GitHub vinculado)
1. Sube la carpeta `CapibaraOfTheYear` a tu repositorio de GitHub.
2. En Render, crea un **Web Service** conectado al repositorio (puedes usar `render.yaml` o configurar manualmente: `npm install` y `npm start`).
3. Configura las variables de entorno en Render:
   - `APP_URL`: `https://tu-servicio.onrender.com`
   - `TWITCH_CLIENT_ID`: tu Client ID de Twitch
   - `TWITCH_CLIENT_SECRET`: tu Client Secret de Twitch
   - `ALLOW_DEV_LOGIN`: `false`
   - `ADMIN_KEY`: tu clave secreta para `/admin`
   - `ADMIN_TWITCH_LOGINS`: `yocapi_pr` (nicks con acceso admin directo al conectar Twitch)
   - `FIREBASE_SERVICE_ACCOUNT`: el JSON completo de tu cuenta de servicio de Firebase
