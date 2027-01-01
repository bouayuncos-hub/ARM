/* =========================================================================
   A.R.M — CARTE DE MEMBRE ET CERTIFICAT D'ADHÉSION (PDF)
   Les PDF sont fabriqués dans le téléphone ou l'ordinateur : aucune donnée
   n'est envoyée à un service extérieur. Utilisé par membre.html et l'admin.
   m = { prenom, nom, numero, region, cercle, pays, valideLe, codeVerif,
         signature (image), president (nom), archive (vrai si l'adhésion n'est plus active) }
   ========================================================================= */
const ArmDocuments = (function () {
  'use strict';
  const SITE = 'https://arm-boua.vercel.app/';
  const VERT = [15, 122, 61], NUIT = [11, 60, 34], OR = [233, 168, 0], ROUGE = [193, 39, 45], ENCRE = [26, 31, 27], GRIS = [95, 107, 98];

  const charges = {};
  function script(src, integrity) {
    return charges[src] = charges[src] || new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src; s.integrity = integrity; s.crossOrigin = 'anonymous';
      s.onload = ok; s.onerror = () => { delete charges[src]; s.remove(); ko(new Error('Connexion insuffisante pour préparer le PDF')); };
      document.head.appendChild(s);
    });
  }
  const outils = () => Promise.all([
    script('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'),
    script('https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js', 'sha384-e9EFD6BGC90bkW9aDV5xbbBfzwN7G8YImHao2lfLVKV/hPB0E0go+H3I64h7oHtA')
  ]);

  function image(src) {
    return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Image illisible')); i.src = src; });
  }
  /* Recadre une image au format demandé (la carte garde un petit fichier) */
  async function recadrer(src, l, h, type, qualite) {
    const i = await image(src), c = document.createElement('canvas');
    c.width = l; c.height = h;
    const x = c.getContext('2d'), r = Math.max(l / i.width, h / i.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(i, (l - i.width * r) / 2, (h - i.height * r) / 2, i.width * r, i.height * r);
    return c.toDataURL(type || 'image/jpeg', qualite || .85);
  }
  let _logo;
  const logo = () => _logo = _logo || recadrer('icon-512.png', 360, 360, 'image/png');

  /* Texte : vectoriel si possible ; en image pour les lettres absentes des polices PDF (ɛ, ɔ, ŋ…) */
  function texte(doc, t, x, y, o) {
    o = Object.assign({ taille: 10, style: 'normal', police: 'helvetica', couleur: ENCRE, align: 'left', max: 0 }, o);
    t = String(t || '').trim(); if (!t) return;
    const mm = .3528;
    if (/^[\u0020-\u007e\u00a0-\u00ff\u0152\u0153\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]*$/.test(t)) {
      doc.setFont(o.police, o.style); doc.setTextColor(...o.couleur);
      let s = o.taille; doc.setFontSize(s);
      while (o.max && s > 4 && doc.getTextWidth(t) > o.max) doc.setFontSize(s -= .25);
      doc.text(t, x, y, { align: o.align });
      return;
    }
    const px = 96, c = document.createElement('canvas'), k = c.getContext('2d');
    const f = `${/italic/.test(o.style) ? 'italic ' : ''}${/bold/.test(o.style) ? '700 ' : ''}${px}px ${o.police === 'times' ? 'Georgia,"Noto Serif",serif' : 'Arial,"Noto Sans",sans-serif'}`;
    k.font = f; c.width = Math.ceil(k.measureText(t).width) + 8; c.height = Math.ceil(px * 1.4);
    k.font = f; k.fillStyle = `rgb(${o.couleur})`; k.fillText(t, 4, px);
    let h = o.taille * mm * 1.4, l = h * c.width / c.height;
    if (o.max && l > o.max) { h *= o.max / l; l = o.max; }
    doc.addImage(c.toDataURL('image/png'), 'PNG', o.align === 'center' ? x - l / 2 : o.align === 'right' ? x - l : x, y - h / 1.4, l, h, undefined, 'FAST');
  }
  function qr(doc, contenu, x, y, cote) {
    const q = qrcode(0, 'M'); q.addData(contenu); q.make();
    const n = q.getModuleCount(), marge = cote * .07, p = (cote - 2 * marge) / n;
    doc.setFillColor(255, 255, 255); doc.rect(x, y, cote, cote, 'F');
    doc.setFillColor(...NUIT);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) doc.rect(x + marge + c * p, y + marge + r * p, p + .02, p + .02, 'F');
  }
  function drapeau(doc, x, y, l, h) {
    [[20, 131, 63], [244, 180, 0], ROUGE].forEach((c, i) => { doc.setFillColor(...c); doc.rect(x + i * l / 3, y, l / 3 + .05, h, 'F'); });
  }
  async function signer(doc, m, x, y, l, hMax) {
    if (!/^data:image\/(png|jpeg);base64,/.test(m.signature || '')) return;
    const i = await image(m.signature); let h = l * i.height / i.width;
    if (h > hMax) { l *= hMax / h; h = hMax; }
    doc.addImage(m.signature, /png/.test(m.signature.slice(0, 20)) ? 'PNG' : 'JPEG', x - l / 2, y - h, l, h, 'signature', 'FAST');
  }
  const date = (v, long) => new Date(v).toLocaleDateString('fr-FR', long ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Bamako' } : { timeZone: 'Africa/Bamako' }).replace(/^1 /, '1er ');
  const lienVerif = m => SITE + 'membre.html#v=' + m.codeVerif;
  const nomFichier = (type, m) => `${type}-${m.numero}.pdf`;
  /* Copie d'archive : ne doit pas pouvoir servir de document valable */
  function tampon(doc, m, x, y, taille) {
    if (m.archive) texte(doc, 'ARCHIVE — ADHÉSION NON ACTIVE', x, y, { taille, style: 'bold', couleur: ROUGE, align: 'center' });
  }
  function controler(m) { if (!m || !m.numero || !m.codeVerif || !m.valideLe) throw new Error('Cette adhésion n\'est pas encore validée'); }

  /* ---------- Carte de membre : format carte bancaire, recto + verso ---------- */
  async function carte(m, photo) {
    controler(m); await outils();
    const L = 85.6, H = 54, doc = new jspdf.jsPDF({ unit: 'mm', format: [L, H], orientation: 'landscape', compress: true });
    doc.setProperties({ title: 'Carte de membre ' + m.numero, author: 'A.R.M' });
    const lg = await logo();
    // Recto
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, L, H, 'F');
    doc.setFillColor(...VERT); doc.rect(0, 0, L, 15.5, 'F'); drapeau(doc, 0, 15.5, L, 1.3);
    doc.addImage(lg, 'PNG', 3.5, 2.2, 11, 11, 'logo', 'FAST');
    texte(doc, 'ALLIANCE POUR LE RASSEMBLEMENT MALIEN', 17, 7, { taille: 8.4, style: 'bold', couleur: [255, 255, 255], max: L - 20.5 });
    texte(doc, 'Fraternité • Liberté • Égalité', 17, 11.4, { taille: 6.6, couleur: [255, 226, 140] });
    const xp = 4, yp = 20.5, lp = 21, hp = 26;
    if (photo) doc.addImage(await recadrer(photo, 420, 520), 'JPEG', xp, yp, lp, hp, 'photo', 'FAST');
    else {
      doc.setFillColor(241, 239, 230); doc.rect(xp, yp, lp, hp, 'F');
      texte(doc, (m.prenom.trim()[0] || '') + (m.nom.trim()[0] || ''), xp + lp / 2, yp + hp / 2 + 3, { taille: 24, style: 'bold', police: 'times', couleur: VERT, align: 'center', max: 18 });
    }
    doc.setDrawColor(...OR); doc.setLineWidth(.5); doc.rect(xp, yp, lp, hp);
    const x = 29, l = L - x - 4;
    texte(doc, 'CARTE DE MEMBRE', x, 23, { taille: 7.5, style: 'bold', couleur: VERT });
    texte(doc, m.nom.toLocaleUpperCase('fr-FR'), x, 28.6, { taille: 12, style: 'bold', max: l });
    texte(doc, m.prenom, x, 33.4, { taille: 10.5, max: l });
    texte(doc, 'N° ' + m.numero, x, 39.6, { taille: 10.5, style: 'bold', couleur: ROUGE, max: l });
    texte(doc, [m.region, m.cercle].filter(Boolean).join(' — ') || m.pays, x, 43.6, { taille: 7, couleur: GRIS, max: l });
    texte(doc, 'Membre depuis le ' + date(m.valideLe), x, 47.2, { taille: 7, couleur: GRIS, max: l });
    tampon(doc, m, L / 2, 50.6, 7.5);
    drapeau(doc, 0, H - 2, L, 2);
    // Verso
    doc.addPage([L, H], 'landscape');
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, L, H, 'F'); drapeau(doc, 0, 0, L, 2);
    qr(doc, lienVerif(m), 4, 7, 27);
    texte(doc, 'Scannez pour vérifier', 17.5, 37, { taille: 6, couleur: GRIS, align: 'center' });
    texte(doc, 'Cette carte est personnelle.', 35, 11, { taille: 7.5, style: 'bold' });
    texte(doc, 'Elle atteste de l\'adhésion de son titulaire à l\'A.R.M.', 35, 14.8, { taille: 6.6, couleur: GRIS, max: L - 39 });
    texte(doc, 'Le Président', 58, 20.5, { taille: 7.2, style: 'bold', align: 'center' });
    await signer(doc, m, 58, 34.5, 34, 13);
    texte(doc, m.president, 58, 38, { taille: 7.2, align: 'center', max: 46 });
    doc.setFillColor(...NUIT); doc.rect(0, 42, L, 12, 'F');
    texte(doc, 'Siège : Sebenikoro, Rue 530, Porte 245, Bamako, Mali', L / 2, 47, { taille: 6.8, couleur: [255, 255, 255], align: 'center', max: L - 8 });
    texte(doc, 'arm-boua.vercel.app', L / 2, 50.8, { taille: 6.8, style: 'bold', couleur: [255, 226, 140], align: 'center' });
    return { doc, nom: nomFichier('carte', m) };
  }

  /* ---------- Certificat d'adhésion : A4 paysage ---------- */
  async function certificat(m) {
    controler(m); await outils();
    const L = 297, H = 210, C = L / 2, doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
    doc.setProperties({ title: 'Certificat d\'adhésion ' + m.numero, author: 'A.R.M' });
    doc.setFillColor(253, 252, 247); doc.rect(0, 0, L, H, 'F');
    doc.setDrawColor(...VERT); doc.setLineWidth(2.2); doc.rect(9, 9, L - 18, H - 18);
    doc.setDrawColor(...OR); doc.setLineWidth(.6); doc.rect(12.5, 12.5, L - 25, H - 25);
    doc.addImage(await logo(), 'PNG', C - 14, 18, 28, 28, 'logo', 'FAST');
    texte(doc, 'ALLIANCE POUR LE RASSEMBLEMENT MALIEN', C, 54, { taille: 15, style: 'bold', couleur: VERT, align: 'center' });
    texte(doc, 'Fraternité • Liberté • Égalité', C, 60.5, { taille: 10.5, couleur: GRIS, align: 'center' });
    drapeau(doc, C - 30, 64.5, 60, 1.4);
    texte(doc, 'CERTIFICAT D\'ADHÉSION', C, 82, { taille: 32, style: 'bold', police: 'times', couleur: NUIT, align: 'center' });
    texte(doc, 'Le Président de l\'Alliance pour le Rassemblement Malien certifie que', C, 95, { taille: 13, align: 'center' });
    texte(doc, m.prenom.trim() + ' ' + m.nom.trim().toLocaleUpperCase('fr-FR'), C, 110, { taille: 28, style: 'bolditalic', police: 'times', couleur: VERT, align: 'center', max: 230 });
    doc.setDrawColor(...OR); doc.setLineWidth(.4); doc.line(C - 80, 114, C + 80, 114);
    texte(doc, 'est membre de l\'A.R.M depuis le ' + date(m.valideLe, true) + ',', C, 124, { taille: 13, align: 'center' });
    texte(doc, 'sous le numéro d\'adhésion', C, 131, { taille: 13, align: 'center' });
    texte(doc, m.numero, C, 141, { taille: 18, style: 'bold', couleur: ROUGE, align: 'center' });
    qr(doc, lienVerif(m), 24, 151, 30);
    texte(doc, 'Scannez pour vérifier', 39, 185, { taille: 8, couleur: GRIS, align: 'center' });
    texte(doc, 'Fait à Bamako, le ' + date(m.valideLe, true), 222, 153, { taille: 11.5, align: 'center' });
    texte(doc, 'Le Président', 222, 159.5, { taille: 11.5, style: 'bold', align: 'center' });
    await signer(doc, m, 222, 184, 62, 23);
    texte(doc, m.president, 222, 189.5, { taille: 12, style: 'bold', align: 'center', max: 90 });
    tampon(doc, m, 118, 175, 15);
    return { doc, nom: nomFichier('certificat', m) };
  }

  const TYPES = { carte, certificat };
  return {
    SITE, carte, certificat,
    async telecharger(type, m, photo) { const { doc, nom } = await TYPES[type](m, photo); doc.save(nom); return nom; }
  };
})();
