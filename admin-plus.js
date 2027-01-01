/* =========================================================================
   A.R.M — CONTRÔLE TOTAL DU TABLEAU DE BORD (chargé après admin.js)
   Ajoute ce qui manquait : créer / modifier une adhésion, rechercher,
   répondre, choisir une photo, textes de l'accueil, réseaux sociaux,
   sections masquées, sauvegarde complète.
   Les droits restent ceux de la base : seul le compte administrateur peut agir.
   ========================================================================= */
(function () {
  'use strict';
  const essayer = (nom, f) => { try { f(); } catch (e) { console.warn('Admin « ' + nom + ' » :', e); } };
  function el(balise, props, ...enfants) {
    const n = Object.assign(document.createElement(balise), props || {});
    n.append(...enfants);
    return n;
  }
  const bouton = (texte, action, classe = 'ap-btn') => el('button', { type: 'button', className: classe, textContent: texte, onclick: action });

  /* ---------- Fenêtre de saisie générique ---------- */
  function fenetre(titre, champs, valeurs, enregistrer) {
    const d = el('dialog', { className: 'ap' }), form = el('form'), grille = el('div', { className: 'ap-grille' });
    form.append(el('h3', { className: 'font-bold text-lg', textContent: titre }), grille);
    const saisies = {};
    champs.forEach(c => {
      const s = el(c.type === 'long' ? 'textarea' : c.options ? 'select' : 'input', { className: 'ap-champ', name: c.nom });
      if (c.options) {
        const v = valeurs[c.nom] ?? '';
        const opts = c.options.map(o => Array.isArray(o) ? o : [o, o]);
        if (v && !opts.some(o => o[0] === v)) opts.push([v, v]);
        opts.forEach(([val, lib]) => s.append(new Option(lib, val)));
      } else if (c.type === 'long') s.rows = 3;
      else s.type = c.type || 'text';
      if (c.max) s.maxLength = c.max;
      if (c.type === 'number') { s.min = '0.01'; s.max = '100000'; s.step = '0.01'; }
      s.required = !!c.requis;
      s.value = valeurs[c.nom] ?? (c.options ? s.options[0].value : '');
      saisies[c.nom] = s;
      const l = el('label', {}, c.libelle + (c.requis ? ' *' : ''), s);
      if (c.large || c.type === 'long') l.className = 'ap-large';
      grille.append(l);
    });
    const ok = el('button', { type: 'submit', className: 'ap-btn ap-vert', textContent: 'Enregistrer' });
    form.append(el('div', { className: 'ap-pied' }, bouton('Annuler', () => d.close()), ok));
    form.onsubmit = async e => {
      e.preventDefault();
      const v = {};
      champs.forEach(c => { v[c.nom] = c.type === 'number' ? parseFloat(saisies[c.nom].value) : saisies[c.nom].value.trim(); });
      ok.disabled = true;
      if (await enregistrer(v)) d.close(); else ok.disabled = false;
    };
    d.append(form); d.onclose = () => d.remove();
    document.body.append(d); d.showModal();
  }
  async function lireFiche(table, id) {
    try { const doc = await db.collection(table).doc(id).get(); if (doc.exists) return doc.data(); } catch (e) { console.error(e); }
    toast('Fiche introuvable. Recharge la page.', 'erreur');
    return null;
  }

  /* ---------- Adhésions ---------- */
  const champsAdhesion = [
    { nom: 'prenom', libelle: 'Prénom', requis: true, max: 80 }, { nom: 'nom', libelle: 'Nom', requis: true, max: 80 },
    { nom: 'tel', libelle: 'Téléphone', type: 'tel', requis: true, max: 30 }, { nom: 'email', libelle: 'Email', type: 'email', max: 120 },
    { nom: 'profession', libelle: 'Profession', max: 80 }, { nom: 'pays', libelle: 'Pays de résidence', max: 60 },
    { nom: 'region', libelle: 'Région', options: [['', '—'], ...Object.keys(REGIONS_MALI)] }, { nom: 'cercle', libelle: 'Cercle / Commune', max: 60 },
    { nom: 'quartier', libelle: 'Quartier / Ville', max: 80 }, { nom: 'statut', libelle: 'Statut', options: ['en attente', 'validé', 'refusé'] },
    { nom: 'message', libelle: 'Message', type: 'long', max: 1000 }
  ];
  let rechercher = () => {};
  const ajouterAdhesion = () => fenetre('Ajouter une adhésion', champsAdhesion, { statut: 'validé' }, async v => {
    const ok = await action(db.collection('adhesions').add(v), 'Adhésion ajoutée');
    if (ok) listeAdhesions.rafraichir();
    return ok;
  });
  async function modifierAdhesion(id) {
    const a = await lireFiche('adhesions', id);
    if (a) fenetre('Modifier l\'adhésion', champsAdhesion, a, async v => {
      const ok = await action(db.collection('adhesions').doc(id).update(v), 'Adhésion modifiée');
      if (ok) { listeAdhesions.rafraichir(); rechercher(); }
      return ok;
    });
  }

  /* ---------- Carte, certificat et lien privé du membre ---------- */
  async function documentMembre(id, type) {
    try {
      const [a, s] = await Promise.all([lireFiche('adhesions', id), db.collection('documents_prives').doc('signature').get()]);
      if (!a) return;
      const sig = s.data() || {};
      if (!sig.image) toast('Aucune signature enregistrée : ajoute-la dans « Contenu du site »', 'erreur');
      toast('📄 ' + await ArmDocuments.telecharger(type, { ...a, signature: sig.image, president: sig.nom }) + ' téléchargé');
    } catch (e) { console.error(e); toast(e.message || 'PDF impossible', 'erreur'); }
  }
  /* ---------- Registre des cartes et certificats ---------- */
  const absente = e => ['PGRST205', '42P01'].includes(e && e.code);          // fichier SQL pas encore exécuté
  async function lireRegistre() {                                            // tout le registre, par paquets
    const tout = [];
    for (;;) {
      const { data, error } = await _sb.from('registre_membres').select('*').order('numero').range(tout.length, tout.length + 499);
      if (error) throw error;
      tout.push(...data);
      if (data.length < 500) return tout;
    }
  }
  essayer('registre', () => {
    const liste = $('registreListe'), total = $('registreTotal'), PAS = 30;
    const champ = el('input', { type: 'search', className: 'ap-champ', placeholder: 'Nom ou numéro ARM…', style: 'flex:1;min-width:180px' });
    champ.setAttribute('aria-label', 'Chercher dans le registre');
    const filtre = el('select', { className: 'ap-champ', style: 'width:auto' });
    filtre.setAttribute('aria-label', 'Filtrer le registre');
    [['', 'Tous'], ['actif', 'Actifs'], ['jamais', 'Jamais téléchargés'], ['archive', 'Archives']].forEach(([v, t]) => filtre.append(new Option(t, v)));
    const quand = v => new Date(v).toLocaleDateString('fr-FR', { timeZone: 'Africa/Bamako' });
    const suivi = (nom, nb, le) => nb ? `${nom} : ${nb} fois, dernier le ${quand(le)}` : `${nom} : pas encore`;
    let numero = 0;

    async function pdf(r, type, b) {
      b.disabled = true;
      try {
        const s = (await db.collection('documents_prives').doc('signature').get()).data() || {};
        if (!s.image) toast('Aucune signature enregistrée : ajoute-la dans « Contenu du site »', 'erreur');
        toast('📄 ' + await ArmDocuments.telecharger(type, { ..._depuisBase('registre_membres', r), archive: r.etat !== 'actif', signature: s.image, president: s.nom }) + ' téléchargé');
      } catch (e) { console.error(e); toast(e.message || 'PDF impossible', 'erreur'); }
      b.disabled = false;
    }
    function ligne(r) {
      const actions = el('div', { className: 'reg-actions' });
      [['🪪 Carte', 'carte'], ['📜 Certificat', 'certificat']].forEach(([t, type]) => { const b = bouton(t, () => pdf(r, type, b), 'ap-lien'); actions.append(b); });
      if (r.etat === 'actif') actions.append(bouton('💬 Envoyer le lien', () => envoyerLien(r.adhesion_id), 'ap-lien'));
      if (r.etat === 'supprimé') actions.append(bouton('🗑 Effacer l\'archive', async () => {
        if (!confirm('Effacer définitivement l\'archive ' + r.numero + ' ?')) return;
        const ok = await action(_sb.from('registre_membres').delete().eq('numero', r.numero).select('numero').then(x => { if (x.error) throw x.error; if (!x.data.length) throw new Error('reconnecte-toi en administrateur'); }), 'Archive effacée');
        if (ok) charger();
      }, 'ap-lien reg-suppr'));
      const infos = el('div', {}, el('b', { textContent: r.prenom + ' ' + r.nom }), ' ', el('span', { className: 'reg-num', textContent: r.numero }),
        r.etat === 'actif' ? '' : el('span', { className: 'pill bg-red-100 text-red-700 ml-2 inline-block whitespace-nowrap', textContent: r.etat === 'suspendu' ? 'adhésion suspendue' : 'adhésion supprimée' }),
        el('div', { className: 'text-gray-500', textContent: ['Validé le ' + quand(r.valide_le), r.region || r.pays].filter(Boolean).join(' · ') }),
        el('div', { className: 'text-xs text-gray-500', textContent: 'Téléchargé par le membre — ' + suivi('carte', r.carte_nb, r.carte_le) + ' ; ' + suivi('certificat', r.certificat_nb, r.certificat_le) }));
      return el('div', { className: 'reg-ligne' }, infos, actions);
    }
    async function charger(debut = 0) {
      const n = ++numero, q = champ.value.replace(/[%*,()"\\]/g, ' ').trim();
      let r = _sb.from('registre_membres').select('*', { count: 'exact' });
      if (q) q.split(/\s+/).forEach(mot => { r = r.or(['nom', 'prenom', 'numero'].map(c => `${c}.ilike."%${mot}%"`).join(',')); });
      if (filtre.value === 'actif') r = r.eq('etat', 'actif');
      if (filtre.value === 'jamais') r = r.eq('etat', 'actif').eq('carte_nb', 0).eq('certificat_nb', 0);
      if (filtre.value === 'archive') r = r.neq('etat', 'actif');
      const { data, error, count } = await r.order('valide_le', { ascending: false }).order('numero', { ascending: false }).range(debut, debut + PAS - 1);
      if (n !== numero) return;
      if (error) { console.warn(error.message); total.textContent = absente(error) ? '⚠ Registre pas encore activé : exécute le fichier « activer-registre.sql » dans Supabase.' : '⚠ Registre non chargé. Vérifie ta connexion.'; if (!debut) liste.replaceChildren(); return; }
      if (!debut) liste.replaceChildren();
      const plus = liste.querySelector('.reg-plus'); if (plus) plus.remove();
      const nb = count ?? debut + data.length;
      total.textContent = nb ? nb + (nb > 1 ? ' membres' : ' membre') : q || filtre.value ? 'Aucun résultat' : 'Aucun membre validé pour le moment.';
      data.forEach(x => liste.append(ligne(x)));
      if (count == null ? data.length === PAS : debut + data.length < count) liste.append(bouton('Afficher la suite', () => charger(debut + data.length), 'ap-btn w-full reg-plus'));
    }
    let attente;
    champ.oninput = () => { clearTimeout(attente); attente = setTimeout(charger, 350); };
    filtre.onchange = () => charger();
    const csv = bouton('⬇️ Exporter en CSV (Excel)', async () => {
      csv.disabled = true;
      try {
        const C = ['numero', 'nom', 'prenom', 'region', 'cercle', 'pays', 'etat', 'valide_le', 'carte_nb', 'carte_le', 'certificat_nb', 'certificat_le'];
        const l = (await lireRegistre()).map(r => C.map(c => celluleCsv(/_le$/.test(c) ? r[c] && quand(r[c]) : r[c])).join(';'));
        const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + [C.join(';'), ...l].join('\r\n')], { type: 'text/csv;charset=utf-8' })), download: 'arm-registre-' + new Date().toISOString().slice(0, 10) + '.csv' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } catch (e) { console.error(e); toast('Export impossible', 'erreur'); }
      csv.disabled = false;
    });
    $('registreBarre').append(champ, filtre, bouton('🔄 Actualiser', () => charger()), csv);
    document.querySelector('[data-tab="registre"]').addEventListener('click', () => charger());
  });

  async function envoyerLien(id) {
    const f = window.open('', '_blank');                     // ouvert tout de suite, sinon le téléphone bloque la fenêtre
    const a = await lireFiche('adhesions', id);
    if (!a || !a.codeSuivi) { if (f) f.close(); return; }
    let tel = a.tel.replace(/[^\d+]/g, '').replace(/^(\+|00)/, '');
    if (tel.length === 8) tel = '223' + tel;                 // numéro malien sans indicatif
    const t = `Bonjour ${a.prenom}, votre adhésion à l'A.R.M est validée. Votre numéro : ${a.numero}.\nTéléchargez votre carte de membre et votre certificat ici (lien personnel, ne le partagez pas) :\n${ArmDocuments.SITE}membre.html#code=${a.codeSuivi}`;
    const u = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(t);
    if (f) { f.opener = null; f.location = u; } else location.href = u;
  }

  /* ---------- Signature du président (gardée dans la base privée) ---------- */
  essayer('signature', () => {
    const nom = el('input', { className: 'ap-champ', maxLength: 80, placeholder: 'Nom du président', required: true });
    const img = el('img', { alt: 'Signature actuelle', style: 'max-height:110px;max-width:100%;background:#fff;border-radius:8px;padding:6px' });
    const fichier = el('input', { type: 'file', accept: 'image/png,image/jpeg', className: 'text-sm' });
    let image = '';
    const montrer = () => { img.style.display = image ? '' : 'none'; if (image) img.src = image; };
    fichier.onchange = () => {
      const f = fichier.files[0]; if (!f) return;
      const u = URL.createObjectURL(f), i = new Image();
      i.onload = () => { const r = Math.min(1, 900 / i.width), c = el('canvas', { width: Math.round(i.width * r), height: Math.round(i.height * r) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); image = c.toDataURL('image/png'); URL.revokeObjectURL(u); montrer(); };
      i.onerror = () => toast('Image illisible', 'erreur');
      i.src = u;
    };
    const form = el('form', { className: 'card p-4', id: 'formSignature' }, el('h3', { className: 'font-bold mb-1', textContent: '✍️ Signature des cartes et certificats' }),
      el('p', { className: 'text-xs text-gray-500 mb-3', textContent: 'Elle apparaît uniquement sur les documents des membres validés. Pour la changer, choisis une image PNG à fond transparent.' }),
      img, el('div', { className: 'grid md:grid-cols-2 gap-3 my-3' }, nom, fichier), el('button', { className: 'ap-btn ap-vert w-full', textContent: 'Enregistrer' }));
    form.onsubmit = e => { e.preventDefault(); if (!image) { toast('Choisis une image de signature', 'erreur'); return; } action(db.collection('documents_prives').doc('signature').set({ nom: nom.value.trim(), image }), 'Signature enregistrée'); };
    $('formInfo').closest('.card').after(form);
    let lu = false;
    const charger = async () => {
      if (lu || $('dashboard').classList.contains('hidden')) return; lu = true;
      try { const d = (await db.collection('documents_prives').doc('signature').get()).data() || {}; if (!nom.value) nom.value = d.nom || ''; if (!image) { image = d.image || ''; montrer(); } } catch (e) { console.warn('signature :', e.message); }
    };
    montrer(); new MutationObserver(charger).observe($('dashboard'), { attributes: true, attributeFilter: ['class'] }); charger();
  });

  /* ---------- Vidéo envoyée depuis l'appareil ---------- */
  essayer('vidéo', () => {
    const champ = $('tvFichier'), msg = $('tvDetection');
    champ.onchange = async () => {
      const f = champ.files[0]; if (!f) return;
      const ext = { 'video/mp4': 'mp4', 'video/webm': 'webm' }[f.type];
      if (!ext) { toast('Format non accepté : choisis une vidéo MP4 ou WebM', 'erreur'); champ.value = ''; return; }
      if (f.size > 50 * 1024 * 1024) { toast('Vidéo trop lourde (50 Mo maximum) : publie-la plutôt sur YouTube, puis colle le lien', 'erreur'); champ.value = ''; return; }
      const boutons = $('formVideos').querySelectorAll('button'); boutons.forEach(b => { b.disabled = true; });
      msg.textContent = '⏳ Envoi de la vidéo… garde cette page ouverte.';
      const chemin = Date.now() + '_video.' + ext;
      const { error } = await _sb.storage.from('videos').upload(chemin, f, { contentType: f.type, cacheControl: '31536000' });
      boutons.forEach(b => { b.disabled = false; }); champ.value = '';
      if (error) { console.error(error); msg.textContent = '⚠ Envoi impossible. Vérifie ta connexion et réessaie.'; return; }
      $('tvUrlVideo').value = _sb.storage.from('videos').getPublicUrl(chemin).data.publicUrl;
      majDetection(); toast('Vidéo envoyée : donne-lui un titre, puis publie');
    };
  });

  /* ---------- Boutons ajoutés dans les tableaux ---------- */
  function completerLignes(corps, completer) {
    const passer = () => corps.querySelectorAll('tr[data-id]:not([data-plus])').forEach(tr => { tr.dataset.plus = '1'; completer(tr); });
    new MutationObserver(passer).observe(corps, { childList: true });
    passer();
  }
  essayer('adhésions', () => {
    completerLignes($('tblAdhesions'), tr => {
      const c = tr.lastElementChild;
      c.prepend(bouton('✎ Modifier', () => modifierAdhesion(tr.dataset.id), 'ap-lien'));
      if (!tr.dataset.membre) return;
      const l = el('div', { className: 'ap-membre' });
      [['🪪 Carte', 'carte'], ['📜 Certificat', 'certificat']].forEach(([t, type]) => {
        const b = bouton(t, async () => { b.disabled = true; await documentMembre(tr.dataset.id, type); b.disabled = false; }, 'ap-lien');
        l.append(b);
      });
      l.append(bouton('💬 Envoyer le lien', () => envoyerLien(tr.dataset.id), 'ap-lien'));
      c.append(l);
    });
    const champ = el('input', { type: 'search', className: 'ap-champ', placeholder: 'Nom, téléphone ou numéro ARM…', style: 'flex:1;min-width:180px' });
    const zone = el('div');
    let numero = 0;
    rechercher = async () => {
      const q = champ.value.replace(/[%*,()"\\]/g, ' ').trim(), n = ++numero;
      zone.replaceChildren();
      if (q.length < 2) return;
      const chercher = cols => _sb.from('adhesions').select('*')
        .or(cols.map(c => `${c}.ilike."%${q}%"`).join(',')).order('created_at', { ascending: false }).limit(50);
      let { data, error } = await chercher(['nom', 'prenom', 'tel', 'numero']);
      if (error && error.code === '42703') ({ data, error } = await chercher(['nom', 'prenom', 'tel']));
      if (n !== numero) return;
      if (error) { toast('Recherche impossible', 'erreur'); return; }
      zone.append(el('p', { className: 'text-sm font-bold my-2', textContent: data.length ? data.length + (data.length === 50 ? ' premiers résultats' : ' résultat(s)') : 'Aucun résultat' }));
      data.forEach(a => zone.append(el('div', { className: 'flex justify-between items-center gap-3 border-b py-2 text-sm' },
        el('span', { textContent: `${a.numero ? a.numero + ' · ' : ''}${a.prenom} ${a.nom} · ${a.tel}${a.region ? ' · ' + a.region : ''} · ${a.statut}` }),
        bouton('✎ Modifier', () => modifierAdhesion(a.id), 'ap-lien'))));
    };
    let attente;
    champ.oninput = () => { clearTimeout(attente); attente = setTimeout(rechercher, 350); };
    $('tab-adhesions').prepend(el('div', { className: 'ap-barre' }, bouton('➕ Ajouter une adhésion', ajouterAdhesion, 'ap-btn ap-vert'), champ), zone);
  });
  essayer('messages', () => completerLignes($('tblMessages'), tr => {
    const c = tr.children, mail = c[1].textContent.trim();
    if (!mail) return;
    c[5].prepend(el('a', { className: 'ap-lien', textContent: '↩ Répondre',
      href: 'mailto:' + encodeURIComponent(mail) + '?subject=' + encodeURIComponent('Re : ' + (c[2].textContent.trim() || 'votre message à l\'A.R.M')) }));
  }));
  essayer('chat', () => {
    const t = el('input', { className: 'ap-champ', maxLength: 500, required: true, placeholder: 'Écrire dans le chat au nom de l\'A.R.M…', style: 'flex:1;min-width:180px' });
    const f = el('form', { className: 'ap-barre' }, t, el('button', { className: 'ap-btn ap-vert', textContent: 'Publier' }));
    f.onsubmit = async e => {
      e.preventDefault();
      if (t.value.trim() && await action(db.collection('chat').add({ nom: 'A.R.M (officiel)', message: t.value.trim() }), 'Message publié')) { t.value = ''; $('sentinelChat').dispatchEvent(new Event('ap-rafraichir')); }
    };
    $('tab-chat').prepend(f);
    // Le tableau du chat n'expose pas sa liste : on ajoute la ligne en tête dès que la base l'a enregistrée.
    $('sentinelChat').addEventListener('ap-rafraichir', async () => {
      const s = await db.collection('chat').orderBy('createdAt', 'desc').limit(1).get();
      const doc = s.docs[0];
      if (!doc || $('tblChat').querySelector(`[data-id="${doc.id}"]`)) return;
      const c = doc.data();
      $('tblChat').insertAdjacentHTML('afterbegin', `<tr data-id="${doc.id}"><td><b>${esc(c.nom)}</b></td><td>${esc(c.message)}</td><td class="whitespace-nowrap text-gray-500">${esc(formatDate(c.createdAt))}</td><td><button class="text-red-600 font-bold" data-act="supprimer">🗑</button></td></tr>`);
    });
  });

  /* ---------- Photos : choisir dans la galerie ou envoyer depuis le téléphone ---------- */
  function choisirPhoto(cible) {
    const d = el('dialog', { className: 'ap' }), grille = el('div', { className: 'ap-photos' }), info = el('p', { className: 'text-sm', textContent: 'Chargement…' });
    const prendre = url => { cible.value = url; cible.dispatchEvent(new Event('input', { bubbles: true })); d.close(); };
    const fichier = el('input', { type: 'file', accept: 'image/*', className: 'text-sm' });
    fichier.onchange = async () => {
      const f = fichier.files[0]; if (!f) return;
      fichier.disabled = true; info.textContent = 'Compression et envoi…';
      try {
        const blob = await compresserImage(f);
        const chemin = Date.now() + '_' + (f.name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '') || 'photo') + '.jpg';
        const ref = storage.ref(chemin);
        await ref.put(blob, { contentType: 'image/jpeg' });
        const url = await ref.getDownloadURL();
        await db.collection('medias').add({ url, chemin, nom: f.name, tailleOriginale: f.size, tailleCompressee: blob.size });
        prendre(url); toast('Photo ajoutée');
      } catch (e) { console.error(e); info.textContent = 'Envoi impossible. Réessaie.'; fichier.disabled = false; }
    };
    d.append(el('form', { onsubmit: e => e.preventDefault() }, el('h3', { className: 'font-bold text-lg', textContent: 'Choisir une photo' }),
      el('label', {}, 'Envoyer une photo de cet appareil', fichier), info, grille, el('div', { className: 'ap-pied' }, bouton('Fermer', () => d.close()))));
    d.onclose = () => d.remove();
    document.body.append(d); d.showModal();
    db.collection('medias').orderBy('createdAt', 'desc').limit(60).get().then(s => {
      info.textContent = s.empty ? 'La galerie est vide.' : 'Ou touche une photo de la galerie :';
      s.docs.forEach(x => { const m = x.data(); if (safeUrl(m.url)) grille.append(el('button', { type: 'button', title: m.nom || 'Photo', onclick: () => prendre(m.url) }, el('img', { src: m.url, alt: m.nom || '', loading: 'lazy' }))); });
    }).catch(() => { info.textContent = 'Galerie indisponible.'; });
  }
  essayer('photos', () => {
    $('actuImage').after(bouton('🖼 Choisir une photo', () => choisirPhoto($('actuImage')), 'ap-btn md:col-span-2'));
    $('tvMiniature').after(bouton('🖼 Choisir une photo', () => choisirPhoto($('tvMiniature')), 'ap-btn mt-2'));
  });

  /* ---------- Actualités : annuler une modification ---------- */
  essayer('annuler actualité', () => {
    const submit = $('actuBtnSubmit');
    const b = bouton('Annuler la modification', () => { actuEnEdition = null; submit.textContent = 'Publier'; $('formActu').reset(); }, 'ap-btn md:col-span-2');
    submit.after(b);
    const maj = () => { b.style.display = submit.textContent.trim() === 'Publier' ? 'none' : ''; };
    new MutationObserver(maj).observe(submit, { childList: true, characterData: true, subtree: true });
    maj();
  });

  /* ---------- Accueil, annonce, réseaux sociaux, sections ---------- */
  const SECTIONS = { programme: 'Programme', bureau: 'Bureau', adhesion: 'Adhésion', actualites: 'Actualités', videos: 'Médias', chat: 'Chat', contact: 'Contact' };
  const TEXTES = [
    ['annonce', '📢 Annonce importante en haut du site (vide = aucune)', 200], ['annonceLien', 'Lien de l\'annonce (optionnel)', 500, 'url'],
    ['accroche', 'Petite ligne au-dessus du titre', 80], ['intro', 'Texte de présentation de l\'accueil', 400, 'long'],
    ['facebook', 'Facebook', 300, 'url'], ['instagram', 'Instagram', 300, 'url'], ['youtube', 'YouTube', 300, 'url'], ['tiktok', 'TikTok', 300, 'url'], ['x', 'X (Twitter)', 300, 'url'],
    ['whatsapp', 'WhatsApp : lien de groupe / chaîne', 300, 'url']
  ];
  essayer('accueil', () => {
    const form = el('form', { className: 'card p-4', id: 'formSite' });
    const grille = el('div', { className: 'grid md:grid-cols-2 gap-3' }), champs = {}, cases = {};
    TEXTES.forEach(([nom, lib, max, type]) => {
      const s = el(type === 'long' ? 'textarea' : 'input', { className: 'ap-champ', maxLength: max, id: 'site-' + nom, placeholder: type === 'url' ? 'https://…' : '' });
      champs[nom] = s;
      grille.append(el('label', { className: 'text-xs font-semibold text-gray-500' + (type === 'long' ? ' md:col-span-2' : '') }, lib, s));
    });
    const zone = el('div', { className: 'flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold' });
    Object.entries(SECTIONS).forEach(([id, lib]) => {
      const c = el('input', { type: 'checkbox', checked: true, id: 'section-' + id, className: 'w-5 h-5' });
      cases[id] = c; zone.append(el('label', { className: 'flex items-center gap-2 py-1' }, c, lib));
    });
    const envoyer = el('button', { className: 'ap-btn ap-vert w-full mt-4', textContent: 'Enregistrer', disabled: true });
    form.append(el('h3', { className: 'font-bold mb-1', textContent: '🏠 Accueil, annonce et réseaux sociaux' }),
      el('p', { className: 'text-xs text-gray-500 mb-3', textContent: 'Un champ vide garde le texte d\'origine ou masque le lien.' }), grille,
      el('p', { className: 'font-bold text-sm mt-4 mb-2', textContent: 'Sections visibles sur le site (décoche pour masquer)' }), zone, envoyer);
    $('formInfo').closest('.card').after(form);
    let modifie = false;
    form.addEventListener('input', () => { modifie = true; });
    form.onsubmit = async e => {
      e.preventDefault();
      const v = {};
      for (const [nom, lib, , type] of TEXTES) {
        v[nom] = champs[nom].value.trim();
        if (type === 'url' && v[nom] && !/^https:\/\//i.test(v[nom])) { toast(lib + ' : le lien doit commencer par https://', 'erreur'); champs[nom].focus(); return; }
      }
      v.masquees = Object.keys(cases).filter(id => !cases[id].checked);
      envoyer.disabled = true;
      if (await action(db.collection('contenu').doc('site').set(v), 'Accueil mis à jour — visible sur le site')) modifie = false;
      envoyer.disabled = false;
    };
    let lance = false;
    const demarrer = () => {
      if (lance || $('dashboard').classList.contains('hidden')) return;
      lance = true;
      listesActives.push({ arreter: db.collection('contenu').doc('site').onSnapshot(doc => {
        envoyer.disabled = false;
        if (modifie) return;                       // ne jamais écraser une saisie en cours
        const d = doc.data() || {};
        Object.keys(champs).forEach(n => { champs[n].value = d[n] || ''; });
        Object.keys(cases).forEach(id => { cases[id].checked = !(d.masquees || []).includes(id); });
      }, err => { console.warn(err.message); toast('Réglages de l\'accueil non chargés. Recharge la page.', 'erreur'); }) });
    };
    new MutationObserver(demarrer).observe($('dashboard'), { attributes: true, attributeFilter: ['class'] });
    demarrer();
  });

  /* ---------- Sauvegarde complète ---------- */
  essayer('sauvegarde', () => {
    const TABLES = ['adhesions', 'messages', 'chat', 'actualites', 'armtv_videos', 'medias', 'contenu'];
    const b = bouton('💾 Télécharger la sauvegarde', async () => {
      b.disabled = true;
      try {
        const tout = { site: 'A.R.M', date: new Date().toISOString(), donnees: {} };
        for (const t of TABLES) tout.donnees[t] = (await db.collection(t).get()).docs.map(d => ({ id: d.id, ...d.data() }));
        try { tout.donnees.registre_membres = await lireRegistre(); } catch (e) { if (!absente(e)) throw e; }
        const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(tout, null, 1)], { type: 'application/json' })), download: 'arm-sauvegarde-' + tout.date.slice(0, 10) + '.json' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('Sauvegarde téléchargée');
      } catch (e) { console.error(e); toast('Sauvegarde impossible', 'erreur'); }
      b.disabled = false;
    }, 'ap-btn ap-vert');
    $('tab-stats').append(el('div', { className: 'card p-4 md:col-span-3' }, el('h3', { className: 'font-bold mb-1', textContent: 'Sauvegarde complète' }),
      el('p', { className: 'text-xs text-gray-500 mb-3', textContent: 'Adhésions, messages et contenus dans un seul fichier (les photos restent dans Supabase). Il contient des données personnelles : garde-le en lieu sûr.' }), b));
  });
})();
