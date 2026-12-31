/* =========================================================================
   A.R.M — CONTRÔLE TOTAL DU TABLEAU DE BORD (chargé après admin.js)
   Ajoute ce qui manquait : créer / modifier adhésions et dons, rechercher,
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

  /* ---------- Dons ---------- */
  const champsDon = [
    { nom: 'montant', libelle: 'Montant en €', type: 'number', requis: true },
    { nom: 'methode', libelle: 'Méthode', options: [['mobile_money', 'Mobile Money'], ['virement_bms', 'Virement BMS'], ['carte', 'Carte']] },
    { nom: 'nom', libelle: 'Donateur', max: 80 }, { nom: 'contact', libelle: 'Téléphone ou email', max: 80 },
    { nom: 'reference', libelle: 'Référence', max: 40 }, { nom: 'statut', libelle: 'Statut (confirmé = argent reçu)', options: ['en attente', 'confirmé'] }
  ];
  const ajouterDon = () => fenetre('Ajouter un don', champsDon, { reference: 'DON-ADM-' + Date.now().toString(36).toUpperCase().slice(-6) }, async v => {
    if (v.statut === 'confirmé') v.confirmeLe = new Date().toISOString();
    const ok = await action(db.collection('dons').add(v), 'Don ajouté');
    if (ok) listeDons.rafraichir();
    return ok;
  });
  async function modifierDon(id) {
    const d = await lireFiche('dons', id);
    if (d) fenetre('Modifier le don', champsDon, d, async v => {
      if (v.statut !== d.statut) v.confirmeLe = v.statut === 'confirmé' ? new Date().toISOString() : null;
      const ok = await action(db.collection('dons').doc(id).update(v), 'Don modifié');
      if (ok) listeDons.rafraichir();
      return ok;
    });
  }

  /* ---------- Boutons ajoutés dans les tableaux ---------- */
  function completerLignes(corps, completer) {
    const passer = () => corps.querySelectorAll('tr[data-id]:not([data-plus])').forEach(tr => { tr.dataset.plus = '1'; completer(tr); });
    new MutationObserver(passer).observe(corps, { childList: true });
    passer();
  }
  essayer('adhésions', () => {
    completerLignes($('tblAdhesions'), tr => tr.lastElementChild.prepend(bouton('✎ Modifier', () => modifierAdhesion(tr.dataset.id), 'ap-lien')));
    const champ = el('input', { type: 'search', className: 'ap-champ', placeholder: 'Nom, prénom ou téléphone…', style: 'flex:1;min-width:180px' });
    const zone = el('div');
    let numero = 0;
    rechercher = async () => {
      const q = champ.value.replace(/[%*,()"\\]/g, ' ').trim(), n = ++numero;
      zone.replaceChildren();
      if (q.length < 2) return;
      const { data, error } = await _sb.from('adhesions').select('id,nom,prenom,tel,region,statut')
        .or(['nom', 'prenom', 'tel'].map(c => `${c}.ilike."%${q}%"`).join(',')).order('created_at', { ascending: false }).limit(50);
      if (n !== numero) return;
      if (error) { toast('Recherche impossible', 'erreur'); return; }
      zone.append(el('p', { className: 'text-sm font-bold my-2', textContent: data.length ? data.length + (data.length === 50 ? ' premiers résultats' : ' résultat(s)') : 'Aucun résultat' }));
      data.forEach(a => zone.append(el('div', { className: 'flex justify-between items-center gap-3 border-b py-2 text-sm' },
        el('span', { textContent: `${a.prenom} ${a.nom} · ${a.tel}${a.region ? ' · ' + a.region : ''} · ${a.statut}` }),
        bouton('✎ Modifier', () => modifierAdhesion(a.id), 'ap-lien'))));
    };
    let attente;
    champ.oninput = () => { clearTimeout(attente); attente = setTimeout(rechercher, 350); };
    $('tab-adhesions').prepend(el('div', { className: 'ap-barre' }, bouton('➕ Ajouter une adhésion', ajouterAdhesion, 'ap-btn ap-vert'), champ), zone);
  });
  essayer('dons', () => {
    completerLignes($('tblDons'), tr => tr.lastElementChild.prepend(bouton('✎ Modifier', () => modifierDon(tr.dataset.id), 'ap-lien')));
    $('tab-dons').prepend(el('div', { className: 'ap-barre' }, bouton('➕ Ajouter un don', ajouterDon, 'ap-btn ap-vert')));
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
  const SECTIONS = { programme: 'Programme', bureau: 'Bureau', dons: 'Dons', adhesion: 'Adhésion', actualites: 'Actualités', armtv: 'ARM TV', videos: 'Vidéothèque', chat: 'Chat', contact: 'Contact' };
  const TEXTES = [
    ['annonce', '📢 Annonce importante en haut du site (vide = aucune)', 200], ['annonceLien', 'Lien de l\'annonce (optionnel)', 500, 'url'],
    ['accroche', 'Petite ligne au-dessus du titre', 80], ['intro', 'Texte de présentation de l\'accueil', 400, 'long'], ['texteDons', 'Texte de la section Dons', 400, 'long'],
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
    const TABLES = ['adhesions', 'dons', 'messages', 'chat', 'actualites', 'armtv_videos', 'medias', 'contenu', 'armtv_config'];
    const b = bouton('💾 Télécharger la sauvegarde', async () => {
      b.disabled = true;
      try {
        const tout = { site: 'A.R.M', date: new Date().toISOString(), donnees: {} };
        for (const t of TABLES) tout.donnees[t] = (await db.collection(t).get()).docs.map(d => ({ id: d.id, ...d.data() }));
        const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(tout, null, 1)], { type: 'application/json' })), download: 'arm-sauvegarde-' + tout.date.slice(0, 10) + '.json' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('Sauvegarde téléchargée');
      } catch (e) { console.error(e); toast('Sauvegarde impossible', 'erreur'); }
      b.disabled = false;
    }, 'ap-btn ap-vert');
    $('tab-stats').append(el('div', { className: 'card p-4 md:col-span-4' }, el('h3', { className: 'font-bold mb-1', textContent: 'Sauvegarde complète' }),
      el('p', { className: 'text-xs text-gray-500 mb-3', textContent: 'Adhésions, dons, messages et contenus dans un seul fichier (les photos restent dans Supabase). Il contient des données personnelles : garde-le en lieu sûr.' }), b));
  });
})();
