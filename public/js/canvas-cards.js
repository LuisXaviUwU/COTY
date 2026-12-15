/**
 * Capibara Of The Year (COTY) — Generador de Tarjetas en Canvas (PNG)
 * 1. Canvas de Participación (Nominado por categorías + Boleta del votante)
 * 2. Canvas de Ganadores (Póster oficial de ganador)
 */

window.COTYCanvas = (function () {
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

  function drawStageBackground(ctx, w, h) {
    // Fondo negro gala
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, w, h);

    // Resplandor dorado superior
    const g1 = ctx.createRadialGradient(w * 0.5, h * 0.05, 20, w * 0.5, h * 0.12, w * 0.75);
    g1.addColorStop(0, 'rgba(201, 164, 92, 0.24)');
    g1.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    // Resplandor Twitch inferior
    const g2 = ctx.createRadialGradient(w * 0.85, h * 0.95, 20, w * 0.85, h * 0.95, w * 0.55);
    g2.addColorStop(0, 'rgba(145, 70, 255, 0.14)');
    g2.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Marco arquitectónico dorado
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(40, 40, w - 80, h - 80);
  }

  function drawCircularImage(ctx, img, cx, cy, radius, borderColor = '#e8c782', bgFill = '#101016') {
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
    ctx.lineWidth = 4;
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
    drawCircularImage(ctx, logo, 108, 106, 40, '#e8c782', '#ffffff');

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8c782';
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    ctx.fillText(subtitleTag.toUpperCase(), 168, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Barlow Condensed", sans-serif';
    ctx.fillText(`${eventTitle || 'CAPIBARA OF THE YEAR'} ${eventYear || '2026'}`.toUpperCase(), 168, 130);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(64, 168);
    ctx.lineTo(w - 64, 168);
    ctx.stroke();
  }

  /**
   * Canvas 1A: Tarjeta de Participación de Nominado (muestra en qué categorías participa)
   */
  async function renderNomineeParticipationCanvas(canvas, { nomineeName, avatarUrl, categoriesList, eventTitle, eventYear }) {
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h);
    await drawHeader(ctx, w, eventTitle, eventYear, 'NOMINACIÓN OFICIAL · YOCAPI_PR');

    const avatar = await loadImageSafe(avatarUrl);
    drawCircularImage(ctx, avatar, w / 2, 330, 122, '#e8c782', '#101016');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9a45c';
    ctx.font = '700 24px "Barlow Condensed", sans-serif';
    ctx.fillText('PARTICIPA EN LA PRIMERA EDICIÓN COMO NOMINADO', w / 2, 498);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 64px "Barlow Condensed", sans-serif';
    ctx.fillText(String(nomineeName || 'NOMINADO').toUpperCase(), w / 2, 565);

    // Lista de categorías en las que participa
    const startY = 630;
    const boxW = w - 160;
    const boxH = 84;
    const gap = 16;

    const visibleCats = (categoriesList || []).slice(0, 6);
    visibleCats.forEach((cat, idx) => {
      const y = startY + idx * (boxH + gap);
      ctx.fillStyle = '#101016';
      ctx.fillRect(80, y, boxW, boxH);
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(80, y, boxW, boxH);

      ctx.fillStyle = '#e8c782';
      ctx.fillRect(80, y, 6, boxH);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '700 18px "Barlow Condensed", sans-serif';
      ctx.fillText(`CATEGORÍA ${String(cat.num || idx + 1).padStart(2, '0')}`, 108, y + 32);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px "Barlow Condensed", sans-serif';
      ctx.fillText(String(cat.title || '').toUpperCase(), 108, y + 66);
    });

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717a';
    ctx.font = '600 20px "Inter", sans-serif';
    ctx.fillText('VOTA CON TU CUENTA DE TWITCH · COMUNIDAD YOCAPI_PR', w / 2, h - 72);
  }

  /**
   * Canvas 1B: Boleta de Participación del Votante (sus elecciones en cada categoría)
   */
  async function renderBallotCanvas(canvas, { user, categories, votes, eventTitle, eventYear }) {
    const w = 1080;
    const h = 1350;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h);
    await drawHeader(ctx, w, eventTitle, eventYear, 'MI BOLETA OFICIAL · YOCAPI_PR');

    const avatar = await loadImageSafe(user?.profile_image || '/img/coty-logo.jpg');
    drawCircularImage(ctx, avatar, 126, 250, 54, '#9146ff', '#101016');

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 20px "Inter", sans-serif';
    ctx.fillText('VOTANTE VERIFICADO DE TWITCH', 202, 236);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 46px "Barlow Condensed", sans-serif';
    ctx.fillText(String(user?.display_name || user?.username || 'INVITADO').toUpperCase(), 202, 282);

    const startY = 345;
    const boxW = w - 128;
    const boxH = 110;
    const gap = 14;

    const list = (categories || []).slice(0, 7);
    list.forEach((cat, idx) => {
      const y = startY + idx * (boxH + gap);
      const nomId = votes?.[cat.id];
      const nom = (cat.nominees || []).find(n => n.id === nomId);

      ctx.fillStyle = '#101016';
      ctx.fillRect(64, y, boxW, boxH);
      ctx.strokeStyle = nom ? 'rgba(232, 199, 130, 0.65)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(64, y, boxW, boxH);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#c9a45c';
      ctx.font = '700 20px "Barlow Condensed", sans-serif';
      ctx.fillText(`${String(idx + 1).padStart(2, '0')} · ${String(cat.title).toUpperCase()}`, 88, y + 38);

      ctx.fillStyle = nom ? '#ffffff' : '#71717a';
      ctx.font = '700 34px "Barlow Condensed", sans-serif';
      const pickText = nom
        ? (nom.author ? `${nom.name} (${nom.author})` : nom.name)
        : 'SIN VOTO';
      ctx.fillText(pickText.toUpperCase(), 88, y + 82);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717a';
    ctx.font = '600 20px "Inter", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR 2026 · COMUNIDAD YOCAPI_PR', w / 2, h - 68);
  }

  /**
   * Canvas 2: Póster Oficial de Ganador (1080 x 1080)
   */
  async function renderWinnerCanvas(canvas, { categoryTitle, winnerName, winnerAuthor, winnerImage, votes, percent, showStats, eventTitle, eventYear }) {
    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    drawStageBackground(ctx, w, h);

    // Resplandor central extra para ganador
    const wg = ctx.createRadialGradient(w / 2, 480, 40, w / 2, 480, 340);
    wg.addColorStop(0, 'rgba(232, 199, 130, 0.25)');
    wg.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, w, h);

    await drawHeader(ctx, w, eventTitle, eventYear, 'GANADOR OFICIAL · CEREMONIA EN VIVO');

    // Título de Categoría
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9a45c';
    ctx.font = '700 26px "Barlow Condensed", sans-serif';
    ctx.fillText('CATEGORÍA', w / 2, 224);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 50px "Barlow Condensed", sans-serif';
    wrapText(ctx, String(categoryTitle || '').toUpperCase(), w / 2, 276, w - 160, 52);

    // Foto del Ganador
    const winnerImg = await loadImageSafe(winnerImage || '/img/coty-logo.jpg');
    drawCircularImage(ctx, winnerImg, w / 2, 515, 165, '#e8c782', '#101016');

    // Cinta GANADOR
    const badgeW = 240;
    const badgeH = 44;
    ctx.fillStyle = '#e8c782';
    ctx.fillRect(w / 2 - badgeW / 2, 658, badgeW, badgeH);
    ctx.fillStyle = '#050507';
    ctx.font = '800 24px "Barlow Condensed", sans-serif';
    ctx.fillText('GANADOR 2026', w / 2, 688);

    // Nombre del Ganador
    const displayName = winnerAuthor ? winnerAuthor : winnerName;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 68px "Barlow Condensed", sans-serif';
    ctx.fillText(String(displayName || 'GANADOR').toUpperCase(), w / 2, 774);

    if (winnerAuthor && winnerName && winnerName !== winnerAuthor) {
      ctx.fillStyle = '#c9a45c';
      ctx.font = '600 26px "Inter", sans-serif';
      ctx.fillText(winnerName, w / 2, 818);
    }

    if (showStats && typeof votes === 'number') {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 24px "Inter", sans-serif';
      ctx.fillText(`${votes} votos · ${percent || 0}% de la comunidad`, w / 2, 874);
    }

    ctx.fillStyle = '#71717a';
    ctx.font = '600 20px "Inter", sans-serif';
    ctx.fillText('CAPIBARA OF THE YEAR · COMUNIDAD YOCAPI_PR', w / 2, h - 68);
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
    downloadCanvas
  };
})();
