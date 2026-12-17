/**
 * Capibara Of The Year (COTY) — Generador de Tarjetas en Canvas (PNG)
 * Diseño editorial de gala sin emojis (iconos vectoriales), tipografías Cinzel + Montserrat,
 * partículas doradas y paletas de color ricas por categoría.
 */

window.COTYCanvas = (function () {
  async function ensureFonts() {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_) {}
  }

  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (/^https?:\/\//i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawVectorCrown(ctx, cx, cy, size, color = '#f6dfa4') {
    ctx.save();
    ctx.translate(cx, cy);
    const w = size;
    const h = size * 0.72;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, h * 0.45);
    ctx.lineTo(-w * 0.56, -h * 0.25);
    ctx.lineTo(-w * 0.22, h * 0.08);
    ctx.lineTo(0, -h * 0.48);
    ctx.lineTo(w * 0.22, h * 0.08);
    ctx.lineTo(w * 0.56, -h * 0.25);
    ctx.lineTo(w * 0.5, h * 0.45);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    // Base de la corona
    ctx.fillRect(-w * 0.5, h * 0.52, w, h * 0.14);
    ctx.restore();
  }

  function drawStageBackground(ctx, w, h, accentColor = 'rgba(145, 70, 255, 0.22)') {
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#07070d');
    bgGrad.addColorStop(0.5, '#0b0a14');
    bgGrad.addColorStop(1, '#050509');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Reflectores teatrales cruzados (oro + color de acento)
    ctx.save();
    const beam1 = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.75);
    beam1.addColorStop(0, 'rgba(246, 223, 164, 0.18)');
    beam1.addColorStop(1, 'rgba(246, 223, 164, 0)');
    ctx.fillStyle = beam1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.45, 0);
    ctx.lineTo(w * 0.9, h * 0.8);
    ctx.lineTo(w * 0.1, h * 0.8);
    ctx.closePath();
    ctx.fill();

    const beam2 = ctx.createLinearGradient(w, 0, w * 0.3, h * 0.75);
    beam2.addColorStop(0, accentColor);
    beam2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beam2;
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w * 0.55, 0);
    ctx.lineTo(w * 0.1, h * 0.8);
    ctx.lineTo(w * 0.9, h * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Brillo radial inferior-derecho y superior-central
    const gTop = ctx.createRadialGradient(w * 0.5, h * 0.06, 20, w * 0.5, h * 0.12, w * 0.8);
    gTop.addColorStop(0, 'rgba(232, 199, 130, 0.25)');
    gTop.addColorStop(1, 'rgba(7, 7, 13, 0)');
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, w, h);

    // Patrón sutil de cuadrícula editorial
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.lineWidth = 1;
    for (let x = 60; x < w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x, h - 40);
      ctx.stroke();
    }
    for (let y = 60; y < h; y += 60) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 40, y);
      ctx.stroke();
    }

    // Partículas bokeh doradas determinísticas
    for (let i = 0; i < 36; i++) {
      const px = ((i * 197 + 43) % (w - 120)) + 60;
      const py = ((i * 263 + 89) % (h - 120)) + 60;
      const r = 1.5 + (i % 4) * 1.1;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(192, 132, 252, 0.35)' : 'rgba(246, 223, 164, 0.35)';
      ctx.fill();
    }

    // Marco doble arquitectónico + esquinas doradas
    ctx.strokeStyle = 'rgba(232, 199, 130, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(38, 38, w - 76, h - 76);

    const cLen = 36;
    ctx.strokeStyle = '#f6dfa4';
    ctx.lineWidth = 4;
    [
      [26, 26, 1, 1],
      [w - 26, 26, -1, 1],
      [26, h - 26, 1, -1],
      [w - 26, h - 26, -1, -1]
    ].forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * cLen, cy);
      ctx.stroke();
    });
  }

  function drawCircularImage(ctx, img, cx, cy, radius, borderColor = '#f6dfa4', bgFill = '#101016', lineWidth = 4) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = bgFill;
    ctx.fill();
    ctx.clip();

    if (img) {
      const scale = Math.max((radius * 2) / img.width, (radius * 2) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text || '').split(' ');
    let line = '';
    let currY = y;
    for (let i = 0; i < words.length; i++) {
      const testLine = line + words[i] + ' ';
      if (ctx.measureText(testLine).width > maxWidth && i > 0) {
        ctx.fillText(line.trim(), x, currY);
        line = words[i] + ' ';
        currY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line.trim()) {
      ctx.fillText(line.trim(), x, currY);
      currY += lineHeight;
    }
    return currY;
  }

  async function drawHeader(ctx, w, eventTitle, eventYear, subtitleTag) {
    const logo = await loadImageSafe('/img/coty-logo.jpg');
    drawCircularImage(ctx, logo, 108, 106, 40, '#f6dfa4', '#ffffff', 3.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8c782';
    ctx.font = '700 18px "Montserrat", sans-serif';
    ctx.fillText(subtitleTag.toUpperCase(), 168, 94);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px "Cinzel", serif';
    ctx.fillText(`${eventTitle || 'CAPIBARA OF THE YEAR'} ${eventYear || '2026'}`.toUpperCase(), 168, 132);

    const lineGrad = ctx.createLinearGradient(64, 0, w - 64, 0);
    lineGrad.addColorStop(0, 'rgba(246, 223, 164, 0.7)');
    lineGrad.addColorStop(0.5, 'rgba(145, 70, 255, 0.35)');
    lineGrad.addColorStop(1, 'rgba(246, 223, 164, 0.7)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(64, 168);
    ctx.lineTo(w - 64, 168);
    ctx.stroke();
  }

  /**
   * Canvas 1A: Tarjeta de Participación de Nominado (1080 x 1350)
   */
  async function renderNomineeParticipationCanvas(canvas, { nomineeName, avatarUrl, categoriesList, eventTitle, eventYear }) {
    await ensureFonts();
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h, 'rgba(145, 70, 255, 0.22)');
    await drawHeader(ctx, w, eventTitle, eventYear, 'NOMINACIÓN OFICIAL · YOCAPI_PR');

    const avatar = await loadImageSafe(avatarUrl);
    ctx.beginPath();
    ctx.arc(w / 2, 330, 140, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(246, 223, 164, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCircularImage(ctx, avatar, w / 2, 330, 122, '#f6dfa4', '#101016', 5);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8c782';
    ctx.font = '700 19px "Montserrat", sans-serif';
    ctx.fillText('PARTICIPA EN LA PRIMERA EDICIÓN COMO NOMINADO', w / 2, 502);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Cinzel", serif';
    ctx.fillText(String(nomineeName || 'NOMINADO').toUpperCase(), w / 2, 568, w - 120);

    const startY = 626;
    const boxW = w - 160;
    const boxH = 86;
    const gap = 16;

    const visibleCats = (categoriesList || []).slice(0, 6);
    visibleCats.forEach((cat, idx) => {
      const y = startY + idx * (boxH + gap);
      roundRectPath(ctx, 80, y, boxW, boxH, 10);
      ctx.fillStyle = 'rgba(18, 17, 28, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 199, 130, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f6dfa4';
      ctx.fillRect(80, y + 12, 6, boxH - 24);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#c9a45c';
      ctx.font = '700 15px "Montserrat", sans-serif';
      ctx.fillText(`CATEGORÍA ${String(cat.num || idx + 1).padStart(2, '0')}`, 108, y + 32);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 28px "Montserrat", sans-serif';
      ctx.fillText(String(cat.title || '').toUpperCase(), 108, y + 66, boxW - 50);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 17px "Montserrat", sans-serif';
    ctx.fillText('VOTA CON TU CUENTA DE TWITCH · COMUNIDAD YOCAPI_PR', w / 2, h - 64);
  }

  /**
   * Canvas 1B: Boleta de Participación del Votante (1080 x 1350)
   */
  async function renderBallotCanvas(canvas, { user, categories, votes, eventTitle, eventYear }) {
    await ensureFonts();
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h, 'rgba(145, 70, 255, 0.25)');
    await drawHeader(ctx, w, eventTitle, eventYear, 'MI BOLETA OFICIAL · YOCAPI_PR');

    const avatar = await loadImageSafe(user?.profile_image || '/img/coty-logo.jpg');
    drawCircularImage(ctx, avatar, 126, 250, 54, '#a855f7', '#101016', 4);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#c4b5fd';
    ctx.font = '700 16px "Montserrat", sans-serif';
    ctx.fillText('VOTANTE VERIFICADO DE TWITCH', 202, 236);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Cinzel", serif';
    ctx.fillText(String(user?.display_name || user?.username || 'INVITADO').toUpperCase(), 202, 282, w - 260);

    const list = (categories || []).slice(0, 8);
    const startY = 340;
    const boxW = w - 128;
    const boxH = list.length > 7 ? 98 : 110;
    const gap = list.length > 7 ? 11 : 14;
    list.forEach((cat, idx) => {
      const y = startY + idx * (boxH + gap);
      const nomId = votes?.[cat.id];
      const nom = (cat.nominees || []).find(n => n.id === nomId);

      roundRectPath(ctx, 64, y, boxW, boxH, 10);
      ctx.fillStyle = 'rgba(18, 17, 28, 0.92)';
      ctx.fill();
      ctx.strokeStyle = nom ? 'rgba(232, 199, 130, 0.65)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8c782';
      ctx.font = '700 17px "Montserrat", sans-serif';
      ctx.fillText(`${String(idx + 1).padStart(2, '0')} · ${String(cat.title).toUpperCase()}`, 88, y + 38, boxW - 50);

      ctx.fillStyle = nom ? '#ffffff' : '#71717a';
      ctx.font = '800 30px "Montserrat", sans-serif';
      const pickText = nom
        ? (nom.author ? `${nom.name} (${nom.author})` : nom.name)
        : 'SIN VOTO';
      ctx.fillText(pickText.toUpperCase(), 88, y + 82, boxW - 50);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 17px "Montserrat", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR 2026 · COMUNIDAD YOCAPI_PR', w / 2, h - 62);
  }

  /**
   * Canvas 2: Póster Oficial de Ganador Individual (1080 x 1080) — SIN EMOJIS
   */
  async function renderWinnerCanvas(canvas, { categoryTitle, winnerName, winnerAuthor, winnerImage, votes, percent, showStats, eventTitle, eventYear }) {
    await ensureFonts();
    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h, 'rgba(168, 85, 247, 0.24)');

    // Halo multicolor detrás del ganador (oro + violeta + turquesa sutil)
    const wg1 = ctx.createRadialGradient(w / 2, 500, 30, w / 2, 500, 370);
    wg1.addColorStop(0, 'rgba(246, 223, 164, 0.36)');
    wg1.addColorStop(0.5, 'rgba(168, 85, 247, 0.14)');
    wg1.addColorStop(1, 'rgba(7, 7, 13, 0)');
    ctx.fillStyle = wg1;
    ctx.fillRect(0, 0, w, h);

    await drawHeader(ctx, w, eventTitle, eventYear, 'GANADOR OFICIAL · CEREMONIA EN VIVO');

    // Kicker + Título de Categoría con tipografía Cinzel
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8c782';
    ctx.font = '700 18px "Montserrat", sans-serif';
    ctx.fillText('CATEGORÍA OFICIAL', w / 2, 214);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px "Cinzel", serif';
    wrapText(ctx, String(categoryTitle || '').toUpperCase(), w / 2, 266, w - 160, 50);

    // Anillos concéntricos luminosos
    const cy = 500;
    ctx.beginPath();
    ctx.arc(w / 2, cy, 198, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w / 2, cy, 182, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(246, 223, 164, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const winnerImg = await loadImageSafe(winnerImage || '/img/coty-logo.jpg');
    drawCircularImage(ctx, winnerImg, w / 2, cy, 166, '#f6dfa4', '#101016', 6);

    // Corona vectorial dorada arriba de la cinta (cero emojis)
    drawVectorCrown(ctx, w / 2, 624, 34, '#f6dfa4');

    // Cinta metálica GANADOR 2026
    const badgeW = 300;
    const badgeH = 46;
    const badgeX = w / 2 - badgeW / 2;
    const badgeY = 648;
    const goldGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
    goldGrad.addColorStop(0, '#b88934');
    goldGrad.addColorStop(0.5, '#fae5a8');
    goldGrad.addColorStop(1, '#b88934');
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 6);
    ctx.fillStyle = goldGrad;
    ctx.fill();

    ctx.fillStyle = '#07070d';
    ctx.font = '900 22px "Montserrat", sans-serif';
    ctx.fillText(`GANADOR ${eventYear || '2026'}`, w / 2, badgeY + 31);

    // Nombre del Ganador con Cinzel + sombra dramática
    const displayName = winnerAuthor ? winnerAuthor : winnerName;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px "Cinzel", serif';
    ctx.fillText(String(displayName || 'GANADOR').toUpperCase(), w / 2, 768, w - 120);
    ctx.restore();

    if (winnerAuthor && winnerName && winnerName !== winnerAuthor) {
      ctx.fillStyle = '#e8c782';
      ctx.font = '700 23px "Montserrat", sans-serif';
      ctx.fillText(winnerName.toUpperCase(), w / 2, 810, w - 160);
    }

    if (showStats && typeof votes === 'number') {
      const pillW = 460;
      const pillH = 44;
      const px = w / 2 - pillW / 2;
      const py = 842;
      const statGrad = ctx.createLinearGradient(px, py, px + pillW, py);
      statGrad.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
      statGrad.addColorStop(0.5, 'rgba(232, 199, 130, 0.16)');
      statGrad.addColorStop(1, 'rgba(168, 85, 247, 0.22)');
      roundRectPath(ctx, px, py, pillW, pillH, 22);
      ctx.fillStyle = statGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 223, 164, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fae5a8';
      ctx.font = '700 19px "Montserrat", sans-serif';
      ctx.fillText(`${votes} VOTOS  ·  ${percent || 0}% DE LA COMUNIDAD`, w / 2, py + 29);
    }

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 17px "Montserrat", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR · COMUNIDAD YOCAPI_PR', w / 2, h - 60);
  }

  /**
   * Canvas 3: Póster Resumen "Todos los Ganadores" estilo GOTY Past Winners (1080 x 1350) — SIN EMOJIS
   */
  async function renderAllWinnersCanvas(canvas, { categories, eventTitle, eventYear }) {
    await ensureFonts();
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h, 'rgba(14, 165, 233, 0.2)');

    // Encabezado estilo póster editorial GOTY
    const logo = await loadImageSafe('/img/coty-logo.jpg');
    drawCircularImage(ctx, logo, w - 122, 114, 54, '#f6dfa4', '#ffffff', 4);

    // Píldora dorada del título principal
    const pillGrad = ctx.createLinearGradient(64, 56, 780, 126);
    pillGrad.addColorStop(0, '#fae5a8');
    pillGrad.addColorStop(0.5, '#e8c782');
    pillGrad.addColorStop(1, '#c99438');
    roundRectPath(ctx, 64, 56, 710, 68, 34);
    ctx.fillStyle = pillGrad;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#07070d';
    ctx.font = '900 38px "Cinzel", serif';
    ctx.fillText(String(eventTitle || 'CAPIBARA OF THE YEAR').toUpperCase(), 96, 104);

    ctx.fillStyle = '#f6dfa4';
    ctx.font = '800 28px "Montserrat", sans-serif';
    ctx.fillText(`GANADORES OFICIALES  ·  EDICIÓN ${eventYear || '2026'}`, 70, 166);

    const list = (categories || []).slice(0, 8);
    const startY = 198;
    const availH = h - startY - 82;
    const gap = list.length > 7 ? 12 : 16;
    const rowH = Math.min(136, Math.floor((availH - gap * (list.length - 1)) / Math.max(1, list.length)));

    const pillW = 190;
    const barX = 64 + pillW + 18;
    const barW = w - barX - 64;

    // Paleta vibrante y distinta por categoría
    const themes = [
      { left: '#1a1230', right: '#5b21b6', accent: '#c4b5fd', pillBg: 'rgba(139, 92, 246, 0.18)' },
      { left: '#0f2537', right: '#0369a1', accent: '#7dd3fc', pillBg: 'rgba(14, 165, 233, 0.18)' },
      { left: '#2a1c0b', right: '#92400e', accent: '#fde68a', pillBg: 'rgba(245, 158, 11, 0.18)' },
      { left: '#0f2922', right: '#047857', accent: '#6ee7b7', pillBg: 'rgba(16, 185, 129, 0.18)' },
      { left: '#33111d', right: '#be123c', accent: '#fda4af', pillBg: 'rgba(244, 63, 94, 0.18)' },
      { left: '#1e1635', right: '#6d28d9', accent: '#d8b4fe', pillBg: 'rgba(168, 85, 247, 0.18)' },
      { left: '#261b09', right: '#a16207', accent: '#fef08a', pillBg: 'rgba(234, 179, 8, 0.18)' }
    ];

    for (let idx = 0; idx < list.length; idx++) {
      const cat = list[idx];
      const theme = themes[idx % themes.length];
      const y = startY + idx * (rowH + gap);
      const sorted = (cat.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
      const winner = sorted[0] && (sorted[0].votes || 0) > 0 ? sorted[0] : null;

      // 1. Píldora izquierda con acento de color de esa categoría
      roundRectPath(ctx, 64, y + 14, pillW, rowH - 28, (rowH - 28) / 2);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 40px "Cinzel", serif';
      ctx.fillText(`0${idx + 1}`, 64 + pillW / 2, y + 68);

      ctx.fillStyle = theme.accent;
      ctx.font = '700 13px "Montserrat", sans-serif';
      ctx.fillText('CATEGORÍA', 64 + pillW / 2, y + 96);

      // 2. Barra horizontal con gradiente colorido + imagen difuminada a la derecha
      ctx.save();
      roundRectPath(ctx, barX, y, barW, rowH, 18);
      ctx.clip();

      const barGrad = ctx.createLinearGradient(barX, y, barX + barW, y);
      barGrad.addColorStop(0, theme.left);
      barGrad.addColorStop(1, theme.right);
      ctx.fillStyle = barGrad;
      ctx.fillRect(barX, y, barW, rowH);

      if (winner?.image_url) {
        const wImg = await loadImageSafe(winner.image_url);
        if (wImg) {
          const imgAreaW = 280;
          const imgX = barX + barW - imgAreaW;
          const scale = Math.max(imgAreaW / wImg.width, rowH / wImg.height);
          const dw = wImg.width * scale;
          const dh = wImg.height * scale;
          ctx.drawImage(wImg, imgX + (imgAreaW - dw) / 2, y + (rowH - dh) / 2, dw, dh);

          const fade = ctx.createLinearGradient(imgX - 35, y, imgX + 130, y);
          fade.addColorStop(0, theme.left);
          fade.addColorStop(0.35, theme.left);
          fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fade;
          ctx.fillRect(imgX - 35, y, 175, rowH);
        }
      }
      ctx.restore();

      // Borde con brillo de categoría
      roundRectPath(ctx, barX, y, barW, rowH, 18);
      ctx.strokeStyle = winner ? theme.accent : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Textos profesionales dentro de la barra (sin emojis)
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.accent;
      ctx.font = '700 16px "Montserrat", sans-serif';
      ctx.fillText(String(cat.title || '').toUpperCase(), barX + 26, y + Math.round(rowH * 0.28), barW - 250);

      const winLabel = winner
        ? (winner.author ? winner.author : winner.name)
        : 'POR REVELAR';

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = winner ? '#ffffff' : '#71717a';
      ctx.font = '800 32px "Cinzel", serif';
      ctx.fillText(winLabel.toUpperCase(), barX + 26, y + Math.round(rowH * 0.63), barW - 255);
      ctx.restore();

      if (winner) {
        const statsY = y + Math.round(rowH * 0.86);
        drawVectorCrown(ctx, barX + 35, statsY - 6, 15, '#fae5a8');
        ctx.fillStyle = '#f4f4f5';
        ctx.font = '700 15px "Montserrat", sans-serif';
        ctx.fillText(`${winner.votes || 0} VOTOS  ·  ${winner.percent || 0}%`, barX + 54, statsY);
      }
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 17px "Montserrat", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR 2026 · COMUNIDAD YOCAPI_PR', w / 2, h - 50);
  }

  /**
   * Canvas 4: Gráfica de Todos los Nominados por Categoría (Top 3 marcado) — 1080 x 1350
   */
  async function renderCategoryChartCanvas(canvas, { category, eventTitle, eventYear }) {
    await ensureFonts();
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h, 'rgba(139, 92, 246, 0.22)');

    // Encabezado con píldora dorada estilo GOTY
    const logo = await loadImageSafe('/img/coty-logo.jpg');
    drawCircularImage(ctx, logo, w - 122, 114, 54, '#f6dfa4', '#ffffff', 4);

    const pillGrad = ctx.createLinearGradient(64, 56, 780, 126);
    pillGrad.addColorStop(0, '#fae5a8');
    pillGrad.addColorStop(0.5, '#e8c782');
    pillGrad.addColorStop(1, '#c99438');
    roundRectPath(ctx, 64, 56, 710, 68, 34);
    ctx.fillStyle = pillGrad;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#07070d';
    ctx.font = '900 34px "Cinzel", serif';
    ctx.fillText(String(category?.title || 'CATEGORÍA').toUpperCase(), 96, 102, 650);

    const totalVotes = category?.total_votes ?? (category?.nominees || []).reduce((s, n) => s + (n.votes || 0), 0);
    ctx.fillStyle = '#f6dfa4';
    ctx.font = '800 24px "Montserrat", sans-serif';
    ctx.fillText(`${String(eventTitle || 'CAPIBARA OF THE YEAR').toUpperCase()} ${eventYear || '2026'}  ·  ${totalVotes} VOTOS TOTALES`, 70, 166, 740);

    const sorted = (category?.nominees || []).slice().sort((a, b) => (b.votes || 0) - (a.votes || 0));
    const maxVotes = Math.max(1, sorted[0]?.votes || 0);

    const startY = 198;
    const availH = h - startY - 82;
    const count = Math.max(1, sorted.length);
    const gap = count > 8 ? 8 : count > 5 ? 12 : 16;
    const rowH = Math.min(138, Math.floor((availH - gap * (count - 1)) / count));

    const pillW = 148;
    const barX = 64 + pillW + 16;
    const barW = w - barX - 64;

    const podiumThemes = [
      { left: '#2a1d08', right: '#854d0e', accent: '#fae5a8', bar: '#f6dfa4', pillBg: 'rgba(246, 223, 164, 0.22)', tag: '1ER LUGAR' },
      { left: '#1a202c', right: '#475569', accent: '#e2e8f0', bar: '#cbd5e1', pillBg: 'rgba(226, 232, 240, 0.16)', tag: '2DO LUGAR' },
      { left: '#29150b', right: '#9a3412', accent: '#fdba74', bar: '#fb923c', pillBg: 'rgba(251, 146, 60, 0.16)', tag: '3ER LUGAR' }
    ];
    const defaultTheme = { left: '#11111a', right: '#1d1d2b', accent: '#71717a', bar: '#52525b', pillBg: 'rgba(255, 255, 255, 0.04)', tag: 'POSICIÓN' };

    for (let idx = 0; idx < sorted.length; idx++) {
      const nom = sorted[idx];
      const isTop3 = idx < 3;
      const theme = isTop3 ? podiumThemes[idx] : defaultTheme;
      const y = startY + idx * (rowH + gap);

      // 1. Píldora izquierda con puesto
      roundRectPath(ctx, 64, y + Math.min(12, rowH * 0.12), pillW, rowH - Math.min(24, rowH * 0.24), 24);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = isTop3 ? 2.2 : 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = isTop3 ? '#ffffff' : '#a1a1aa';
      ctx.font = `900 ${rowH < 90 ? 28 : 36}px "Cinzel", serif`;
      ctx.fillText(`#${String(idx + 1).padStart(2, '0')}`, 64 + pillW / 2, y + rowH * 0.52);

      if (rowH >= 74) {
        ctx.fillStyle = theme.accent;
        ctx.font = `700 ${rowH < 95 ? 11 : 13}px "Montserrat", sans-serif`;
        ctx.fillText(theme.tag, 64 + pillW / 2, y + rowH * 0.78);
      }

      // 2. Barra principal con foto difuminada a la derecha + barra gráfica proporcional
      ctx.save();
      roundRectPath(ctx, barX, y, barW, rowH, 14);
      ctx.clip();

      // Fondo base oscuro
      const bgGrad = ctx.createLinearGradient(barX, y, barX + barW, y);
      bgGrad.addColorStop(0, theme.left);
      bgGrad.addColorStop(1, '#0b0b12');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(barX, y, barW, rowH);

      // Relleno proporcional de la gráfica según cantidad de votos
      const ratio = totalVotes > 0 ? (nom.votes || 0) / maxVotes : 0;
      const fillW = Math.max(ratio > 0 ? 24 : 0, Math.round((barW - 140) * ratio));
      if (fillW > 0) {
        const fillGrad = ctx.createLinearGradient(barX, y, barX + fillW, y);
        fillGrad.addColorStop(0, isTop3 ? theme.right : 'rgba(139, 92, 246, 0.45)');
        fillGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
        ctx.globalAlpha = isTop3 ? 0.55 : 0.35;
        ctx.fillStyle = fillGrad;
        ctx.fillRect(barX, y, fillW, rowH);
        ctx.globalAlpha = 1;
      }

      // Foto difuminada a la derecha
      if (nom.image_url) {
        const nImg = await loadImageSafe(nom.image_url);
        if (nImg) {
          const imgAreaW = Math.min(220, Math.round(rowH * 1.9));
          const imgX = barX + barW - imgAreaW;
          const scale = Math.max(imgAreaW / nImg.width, rowH / nImg.height);
          const dw = nImg.width * scale;
          const dh = nImg.height * scale;
          ctx.drawImage(nImg, imgX + (imgAreaW - dw) / 2, y + (rowH - dh) / 2, dw, dh);

          const fade = ctx.createLinearGradient(imgX - 30, y, imgX + imgAreaW * 0.55, y);
          fade.addColorStop(0, theme.left);
          fade.addColorStop(0.35, theme.left);
          fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fade;
          ctx.fillRect(imgX - 30, y, imgAreaW * 0.65 + 30, rowH);
        }
      }
      ctx.restore();

      // Borde
      roundRectPath(ctx, barX, y, barW, rowH, 14);
      ctx.strokeStyle = isTop3 ? theme.accent : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = isTop3 ? 2 : 1.2;
      ctx.stroke();

      // Textos y barra de porcentaje visible
      const label = nom.author && nom.name !== nom.author ? `${nom.author} (${nom.name})` : nom.name;
      ctx.textAlign = 'left';

      if (idx === 0) {
        drawVectorCrown(ctx, barX + 34, y + rowH * 0.38, rowH < 85 ? 16 : 20, '#fae5a8');
      }

      ctx.fillStyle = isTop3 ? '#ffffff' : '#e4e4e7';
      const nameFontSize = rowH < 80 ? 22 : rowH < 105 ? 26 : 30;
      ctx.font = `800 ${nameFontSize}px "Cinzel", serif`;
      const nameX = idx === 0 ? barX + 54 : barX + 24;
      ctx.fillText(String(label || '').toUpperCase(), nameX, y + rowH * 0.45, barW - 220);

      // Barra de progreso inferior + votos
      const trackX = barX + 24;
      const trackY = y + rowH * 0.64;
      const trackW = barW - 260;
      const trackH = rowH < 85 ? 6 : 8;

      roundRectPath(ctx, trackX, trackY, trackW, trackH, 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();

      const barFillW = Math.round(trackW * ratio);
      if (barFillW > 0) {
        roundRectPath(ctx, trackX, trackY, Math.max(8, barFillW), trackH, 4);
        ctx.fillStyle = theme.bar;
        ctx.fill();
      }

      ctx.fillStyle = isTop3 ? theme.accent : '#a1a1aa';
      ctx.font = `700 ${rowH < 85 ? 14 : 16}px "Montserrat", sans-serif`;
      ctx.fillText(`${nom.votes || 0} VOTOS  ·  ${nom.percent || 0}%`, trackX, y + rowH * 0.89);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 17px "Montserrat", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR 2026 · COMUNIDAD YOCAPI_PR', w / 2, h - 50);
  }

  function downloadCanvas(canvas, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return {
    renderNomineeParticipationCanvas,
    renderBallotCanvas,
    renderWinnerCanvas,
    renderAllWinnersCanvas,
    renderCategoryChartCanvas,
    downloadCanvas
  };
})();
