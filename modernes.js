/* =========================================================================
   A.R.M — NOUVELLES FONCTIONS (chargé en dernier, après app.js et videos.js)
   Chaque fonction est isolée : si l'une échoue, le reste du site continue.
   Aucune donnée supplémentaire n'est envoyée à la base.
   ========================================================================= */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const racine = document.documentElement;
  const memo = {
    lire: c => { try { return localStorage.getItem(c); } catch (e) { return null; } },
    ecrire: (c, v) => { try { localStorage.setItem(c, v); } catch (e) {} }
  };
  const ADRESSE = 'https://arm-boua.vercel.app/';
  const TEXTE = 'Rejoignez l\'A.R.M — Alliance pour le Rassemblement Malien';
  const essayer = (nom, f) => { try { f(); } catch (e) { console.warn('Nouveauté « ' + nom + ' » :', e); } };

  function bouton(texte, action, classe) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = classe || 'arm-mini'; b.textContent = texte;
    if (action) b.addEventListener('click', action);
    return b;
  }

  async function copier(texte, message) {
    try { await navigator.clipboard.writeText(texte); }
    catch (e) {
      const t = document.createElement('textarea');
      t.value = texte; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      const ok = document.execCommand('copy'); t.remove();
      if (!ok) { toast('Copie impossible sur cet appareil.', 'erreur'); return; }
    }
    toast(message || '✅ Copié');
  }

  /* ---------- Touche Retour d'Android : ferme la fenêtre au lieu de quitter ---------- */
  const fenetres = [];
  function suivreFenetre(el, fermer) {
    let ouverte = false;
    const estOuverte = () => !el.classList.contains('hidden') && !el.hidden;
    const f = { fermer, estOuverte };
    fenetres.push(f);
    new MutationObserver(() => {
      const o = estOuverte();
      if (o === ouverte) return;
      ouverte = o;
      if (o) history.pushState({ armFenetre: true }, '');
      else if (history.state && history.state.armFenetre) history.back();
    }).observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  window.addEventListener('popstate', () => fenetres.forEach(f => { if (f.estOuverte()) f.fermer(); }));
  essayer('retour Android', () => suivreFenetre($('videoModal'), () => $('videoModalFermer').click()));

  /* ---------- Partage du site : QR code, WhatsApp, partage du téléphone ---------- */
  function creerFeuille(id, titre) {
    const fond = document.createElement('div');
    fond.id = id; fond.className = 'arm-fond'; fond.hidden = true;
    fond.setAttribute('role', 'dialog'); fond.setAttribute('aria-modal', 'true'); fond.setAttribute('aria-labelledby', id + 'Titre');
    fond.innerHTML = `<div class="arm-feuille"><h2 id="${id}Titre" class="font-bold text-xl text-center">${titre}</h2></div>`;
    const feuille = fond.firstChild;
    let retourFocus = null;
    const fermer = () => { fond.hidden = true; if (retourFocus) retourFocus.focus({ preventScroll: true }); };
    const x = bouton('Fermer', fermer, 'btn btn-ghost');
    fond.addEventListener('click', e => { if (e.target === fond) fermer(); });
    document.addEventListener('keydown', e => {
      if (fond.hidden) return;
      if (e.key === 'Escape') return fermer();
      if (e.key !== 'Tab') return;
      const l = feuille.querySelectorAll('a,button,summary'), a = document.activeElement;
      if (e.shiftKey && a === l[0]) { e.preventDefault(); l[l.length - 1].focus(); }
      else if (!e.shiftKey && a === l[l.length - 1]) { e.preventDefault(); l[0].focus(); }
    });
    document.body.appendChild(fond);
    suivreFenetre(fond, fermer);
    return {
      feuille, terminer: () => feuille.appendChild(x), fermer,
      ouvrir: () => { retourFocus = document.activeElement; fond.hidden = false; feuille.scrollTop = 0; x.focus({ preventScroll: true }); }
    };
  }
  let ouvrirPartage = () => {};
  essayer('partage', () => {
    const { feuille, ouvrir, terminer } = creerFeuille('armPartage', 'Partager le site A.R.M');
    feuille.insertAdjacentHTML('beforeend', '<img src="partage-qr.png" loading="lazy" width="190" height="190" alt="QR code vers le site arm-boua.vercel.app">'
      + '<p class="text-sm muted text-center">Faites scanner ce code pour ouvrir le site.</p>');
    if (navigator.share) feuille.appendChild(bouton('📤 Partager avec mon téléphone', () => navigator.share({ title: 'A.R.M', text: TEXTE, url: ADRESSE }).catch(() => {}), 'btn btn-primary'));
    const wa = document.createElement('a');
    wa.className = 'btn btn-or'; wa.textContent = '💬 Envoyer sur WhatsApp'; wa.target = '_blank'; wa.rel = 'noopener';
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(TEXTE + ' : ' + ADRESSE);
    feuille.append(wa, bouton('🔗 Copier le lien', () => copier(ADRESSE, '✅ Lien copié'), 'btn btn-ghost'));
    terminer();
    ouvrirPartage = ouvrir;
  });

  /* ---------- Outils : partage + texte plus grand (menu du téléphone et pied de page) ---------- */
  essayer('outils', () => {
    const boutonsTexte = [];
    const appliquer = grand => {
      racine.classList.toggle('texte-grand', grand);
      boutonsTexte.forEach(b => { b.textContent = grand ? '🔠 Texte normal' : '🔠 Texte plus grand'; b.setAttribute('aria-pressed', grand); });
    };
    const basculer = () => { const g = !racine.classList.contains('texte-grand'); memo.ecrire('arm-texte', g ? 'grand' : 'normal'); appliquer(g); };
    const outils = classe => [bouton('📤 Partager le site', () => ouvrirPartage(), classe), bouton('', basculer, classe)];
    const menu = outils('chip text-center'), pied = outils();
    boutonsTexte.push(menu[1], pied[1]);
    $('mobileMenu').append(...menu);
    const zone = document.createElement('div');
    zone.className = 'arm-pied'; zone.append(...pied);
    $('siegeFooter').after(zone);
    appliquer(memo.lire('arm-texte') === 'grand');
  });

  /* ---------- Installer l'application : bouton visible sur tous les appareils ----------
     - Chrome, Edge, Samsung Internet, Opera, Brave… : un clic, le navigateur demande confirmation.
     - Firefox, Facebook, Instagram… : un clic ouvre le site dans Chrome (Android) ou Edge (Windows),
       qui propose aussitôt l'installation (adresse ?installer=1).
     - iPhone / iPad et Safari sur Mac : Apple n'autorise aucun site à s'installer seul → guide. */
  essayer('installation', () => {
    const enApp = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia('(display-mode: ' + m + ')').matches);
    const dansApp = enApp();                               // ouvert depuis l'application : on propose les autres appareils
    const ua = navigator.userAgent;
    const iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    const integre = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Line\/|; wv\)/i.test(ua);
    const mac = !iphone && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);

    const { feuille, ouvrir, terminer, fermer } = creerFeuille('armInstaller', dansApp ? '📲 Installer sur un autre appareil' : '📲 Installer l\'application A.R.M');
    if (dansApp) feuille.insertAdjacentHTML('beforeend', '<p class="arm-alerte text-center">✅ L\'application est déjà installée ici.<br>Scannez ce code avec un autre téléphone :</p><img src="partage-qr.png" loading="lazy" width="190" height="190" alt="QR code vers le site arm-boua.vercel.app">');
    const GUIDES = [
      ['android', '🤖 Téléphone ou tablette Android', [
        'Ouvrez le site dans <b>Chrome</b>.', 'Touchez le menu <b>⋮</b> en haut à droite (<b>☰</b> en bas avec Samsung Internet).',
        'Choisissez <b>Installer l\'application</b> ou <b>Ajouter à l\'écran d\'accueil</b>.', 'Confirmez avec <b>Installer</b> ou <b>Ajouter</b>.']],
      ['iphone', '🍎 iPhone ou iPad', [
        'Ouvrez le site dans <b>Safari</b>.', 'Touchez le bouton <b>Partager</b> <svg class="arm-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>. S\'il n\'est pas visible, touchez d\'abord <b>•••</b>.',
        'Faites défiler et choisissez <b>Sur l\'écran d\'accueil</b>.', 'Touchez <b>Ajouter</b>.']],
      ['ordinateur', '💻 Ordinateur', [
        '<b>Chrome ou Edge :</b> cliquez sur l\'icône d\'installation à droite de la barre d\'adresse, puis sur <b>Installer</b>.',
        '<b>Safari sur Mac :</b> menu <b>Fichier</b>, puis <b>Ajouter au Dock</b>.', '<b>Autre navigateur :</b> ouvrez le site dans Chrome ou Edge.']]
    ];
    const appareil = iphone ? 'iphone' : android ? 'android' : 'ordinateur';
    const sait = 'onbeforeinstallprompt' in window && !integre;   // navigateur capable d'installer en un clic
    const cible = 'arm-boua.vercel.app/?installer=1';
    // Pont vers un navigateur qui sait installer
    const pont = dansApp || sait ? null
      : android ? ['Chrome', 'intent://' + cible + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome') + ';end']
      : iphone && integre ? ['Safari', 'x-safari-https://' + cible]
      : /Windows/.test(ua) ? ['Edge', 'microsoft-edge:https://' + cible] : null;
    const direct = bouton('📲 Installer maintenant', () => { fermer(); entete.click(); }, 'btn btn-primary');
    direct.id = 'armDirect'; direct.hidden = true; feuille.appendChild(direct);
    if (pont) {
      feuille.insertAdjacentHTML('beforeend', '<p class="arm-alerte">' + (integre ? 'Vous êtes dans une autre application (Facebook, Instagram…).' : 'Ce navigateur ne sait pas installer d\'application.') + ' Ouvrez le site dans <b>' + pont[0] + '</b> pour l\'installer.</p>');
      const l = document.createElement('a');
      l.id = 'armPont'; l.className = 'btn btn-primary'; l.href = pont[1]; l.textContent = '↗ Ouvrir dans ' + pont[0];
      feuille.appendChild(l);
    }
    GUIDES.sort((a, b) => (b[0] === appareil) - (a[0] === appareil)).forEach(([id, nom, etapes]) => feuille.insertAdjacentHTML('beforeend',
      `<details class="arm-guide" data-guide="${id}"${id === appareil ? ' open' : ''}><summary>${nom}</summary><ol>${etapes.map(e => '<li>' + e + '</li>').join('')}</ol></details>`));
    if (mac) feuille.querySelector('[data-guide="ordinateur"] ol').prepend(feuille.querySelector('[data-guide="ordinateur"] li:nth-child(2)'));
    feuille.append(bouton('🔗 Copier le lien du site', () => copier(ADRESSE, '✅ Lien copié'), 'btn btn-or'));
    terminer();

    const entete = $('installBtn');
    if (!deferredPrompt && window.armInvite) deferredPrompt = window.armInvite;   // reçue avant le chargement d'app.js
    const pret = () => !!deferredPrompt;
    const montrerDirect = () => { direct.hidden = !pret(); };
    addEventListener('beforeinstallprompt', () => setTimeout(montrerDirect, 0));
    const guide = () => { montrerDirect(); ouvrir(); };
    let attente = false;
    async function lancer() {
      if (pret()) { entete.click(); return; }                // app.js affiche la demande du navigateur
      if (attente) return;
      if (sait && !dansApp) {
        // Juste après l'ouverture du site, le navigateur a besoin de quelques secondes pour se préparer.
        const fin = Math.min(performance.now() + 2500, 7000);
        attente = true;
        if (performance.now() < fin) toast('⏳ Préparation de l\'installation…');
        while (!pret() && performance.now() < fin) await new Promise(r => setTimeout(r, 100));
        attente = false;
        if (pret()) { entete.click(); return; }
      }
      guide();
      if (pont && !iphone) location.href = pont[1];          // un seul clic : on ouvre directement l'autre navigateur
    }
    // app.js traite déjà le clic quand l'installation directe est possible.
    entete.addEventListener('click', () => { if (!pret()) lancer(); });
    const libelle = dansApp ? '📲 Installer sur un autre appareil' : '📲 Installer l\'application';
    const heros = bouton(libelle, lancer, 'btn arm-installer');
    document.querySelector('#accueil a[href="#adhesion"]').after(heros);
    const menu = bouton('📲 Installer', lancer, 'chip text-center'), pied = bouton(libelle, lancer);
    $('mobileMenu').prepend(menu);
    document.querySelector('.arm-pied').prepend(pied);

    // Toujours visible : app.js masque le bouton de l'en-tête après un clic, on le réaffiche.
    const maj = () => { if (entete.classList.contains('hidden')) entete.classList.remove('hidden'); };
    new MutationObserver(maj).observe(entete, { attributes: true, attributeFilter: ['class'] });
    addEventListener('appinstalled', () => { fermer(); toast('✅ Application A.R.M installée'); });
    maj();

    // Déjà installée ? (Chrome Android sait le dire)
    if (!dansApp && navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then(l => {
      if (l.length) feuille.querySelector('h2').insertAdjacentHTML('afterend', '<p class="arm-alerte text-center">✅ L\'application est déjà installée : ouvrez-la avec l\'icône A.R.M de votre écran d\'accueil.</p>');
    }).catch(() => {});

    // Arrivée depuis un autre navigateur : l'installation est proposée tout de suite
    const p = new URLSearchParams(location.search);
    if (p.has('installer')) {
      p.delete('installer');
      history.replaceState(history.state, '', location.pathname + (p.size ? '?' + p : '') + location.hash);
      if (!dansApp) guide();
    }
  });

  /* ---------- Barre de navigation en bas (téléphones) ---------- */
  let pointActu = null;
  essayer('barre du bas', () => {
    const barre = document.createElement('nav');
    barre.className = 'arm-barre'; barre.setAttribute('aria-label', 'Navigation rapide');
    barre.innerHTML = [['accueil', '🏠', 'Accueil'], ['actualites', '📰', 'Actus'], ['adhesion', '🤝', 'Adhérer'], ['videos', '📷', 'Médias'], ['contact', '✉️', 'Contact']]
      .map(([id, ic, t]) => `<a href="#${id}"><span aria-hidden="true">${ic}</span><span>${t}</span>${id === 'actualites' ? '<i class="arm-point" hidden></i>' : ''}</a>`).join('');
    document.body.appendChild(barre);
    racine.classList.add('avec-barre');
    pointActu = barre.querySelector('.arm-point');

    const liens = [...barre.querySelectorAll('a')];
    const suivi = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) liens.forEach(a => {
        const actif = a.hash === '#' + e.target.id;
        a.classList.toggle('actif', actif);
        if (actif) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }), { rootMargin: '-45% 0px -54% 0px' });
    document.querySelectorAll('section[id]').forEach(s => suivi.observe(s));

    // Le clavier Android prend déjà la moitié de l'écran : la barre s'efface pendant la saisie.
    const champ = el => el && el.matches && el.matches('input:not([type=checkbox]),textarea');
    document.addEventListener('focusin', e => racine.classList.toggle('saisie', !!champ(e.target)));
    document.addEventListener('focusout', () => setTimeout(() => racine.classList.toggle('saisie', !!champ(document.activeElement)), 50));
  });

  /* ---------- Raccourcis de l'icône (appui long) : revenir à la bonne section après chargement ---------- */
  essayer('raccourcis', () => {
    if (!/^#[a-z]+$/.test(location.hash)) return;
    let touche = false;
    ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(ev => addEventListener(ev, () => { touche = true; }, { once: true, passive: true }));
    [600, 1800].forEach(ms => setTimeout(() => {
      const s = document.querySelector(location.hash);
      if (!touche && s) s.scrollIntoView({ behavior: 'instant' });
    }, ms));
  });

  /* ---------- Barre d'état Android assortie au thème ---------- */
  essayer('couleur du thème', () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const maj = () => { meta.content = racine.getAttribute('data-theme') === 'dark' ? '#0c1410' : '#0f7a3d'; };
    new MutationObserver(maj).observe(racine, { attributes: true, attributeFilter: ['data-theme'] });
    maj();
  });

  /* ---------- Bandeau « hors connexion » ---------- */
  essayer('hors connexion', () => {
    const b = document.createElement('div');
    b.id = 'armHorsLigne'; b.setAttribute('role', 'status'); b.hidden = true;
    b.textContent = '📡 Pas de connexion : attendez le retour du réseau avant d\'envoyer un formulaire.';
    document.body.appendChild(b);
    addEventListener('offline', () => { b.hidden = false; });
    addEventListener('online', () => { if (!b.hidden) { b.hidden = true; toast('✅ Connexion rétablie'); } });
    b.hidden = navigator.onLine !== false;
  });

  /* ---------- Formulaires : bon clavier Android + brouillon d'adhésion ---------- */
  essayer('clavier', () => {
    const regles = {
      aNom: { autocomplete: 'family-name', autocapitalize: 'words' }, aPrenom: { autocomplete: 'given-name', autocapitalize: 'words' },
      aTel: { autocomplete: 'tel', inputmode: 'tel' }, aEmail: { autocomplete: 'email', inputmode: 'email' },
      aPays: { autocomplete: 'country-name' }, 
      cNom: { autocomplete: 'name', autocapitalize: 'words' }, cEmail: { autocomplete: 'email', inputmode: 'email' },
      chatMsg: { enterkeyhint: 'send', autocomplete: 'off' },
      rechercheActu: { enterkeyhint: 'search' }, rechercheBureau: { enterkeyhint: 'search' }
    };
    Object.entries(regles).forEach(([id, r]) => Object.entries(r).forEach(([k, v]) => $(id).setAttribute(k, v)));
  });
  essayer('brouillon', () => {
    // sessionStorage : effacé à la fermeture, pour ne rien laisser sur un téléphone partagé.
    const CLE = 'arm-brouillon-adhesion', form = $('formAdhesion');
    const ids = ['aNom', 'aPrenom', 'aTel', 'aEmail', 'aProfession', 'aRegion', 'aCercle', 'aPays', 'aQuartier', 'aMessage'];
    let d = null;
    try { d = JSON.parse(sessionStorage.getItem(CLE)); } catch (e) {}
    if (d) ids.forEach(id => {
      if (!d[id] || $(id).value) return;
      $(id).value = d[id];
      if (id === 'aRegion') $(id).dispatchEvent(new Event('change'));
    });
    const sauver = () => { try { sessionStorage.setItem(CLE, JSON.stringify(Object.fromEntries(ids.map(id => [id, $(id).value])))); } catch (e) {} };
    form.addEventListener('input', sauver);
    form.addEventListener('change', sauver);
    form.addEventListener('reset', () => { try { sessionStorage.removeItem(CLE); } catch (e) {} });
  });

  /* ---------- Actualités : écouter, agenda, compte à rebours, point « nouveau » ---------- */
  const synthese = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window ? window.speechSynthesis : null;
  let lecture = null;
  function arreterLecture() {
    if (!lecture) return;
    const b = lecture; lecture = null;
    synthese.cancel(); b.textContent = '🔊 Écouter';
  }
  function boutonEcouter(texte) {
    const b = bouton('🔊 Écouter', () => {
      const reprise = lecture === b;
      arreterLecture();
      if (reprise) return;
      lecture = b; b.textContent = '⏹ Arrêter';
      // Phrases courtes : Chrome Android coupe les textes trop longs.
      const morceaux = texte.replace(/\s+/g, ' ').match(/[^.!?…]{1,180}(?:[.!?…]+|\s|$)|\S{1,180}/g) || [];
      const voix = synthese.getVoices().find(v => /^fr/i.test(v.lang));
      morceaux.forEach((m, i) => {
        const u = new SpeechSynthesisUtterance(m.trim());
        u.lang = 'fr-FR'; if (voix) u.voice = voix;
        if (i === morceaux.length - 1) u.onend = () => { if (lecture === b) arreterLecture(); };
        u.onerror = () => { if (lecture === b) { arreterLecture(); toast('Lecture vocale indisponible sur cet appareil.', 'erreur'); } };
        synthese.speak(u);
      });
    });
    return b;
  }
  if (synthese) addEventListener('pagehide', arreterLecture);

  function joursAvant(date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    if (!m) return null;
    const n = new Date();
    return Math.round((Date.UTC(+m[1], m[2] - 1, +m[3]) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  }
  function lienAgenda(a) {
    const [y, m, j] = a.date.split('-').map(Number);
    const compact = d => d.toISOString().slice(0, 10).replace(/-/g, '');
    const p = new URLSearchParams({
      action: 'TEMPLATE', text: (a.titre || 'Événement') + ' — A.R.M',
      dates: compact(new Date(Date.UTC(y, m - 1, j))) + '/' + compact(new Date(Date.UTC(y, m - 1, j + 1))),
      details: String(a.contenu || '').slice(0, 600) + (/^https?:/i.test(a.lienVisio || '') ? '\nVisio : ' + a.lienVisio : ''),
      location: a.lieu || ''
    });
    return 'https://calendar.google.com/calendar/render?' + p;
  }
  essayer('actualités', () => {
    const grille = $('actualitesGrid');
    let vues = +memo.lire('arm-actus-vues');
    if (!vues) { vues = Date.now(); memo.ecrire('arm-actus-vues', vues); }
    let visible = false;
    const marquer = () => {
      const recent = Math.max(0, ...actusChargees.map(x => +x.a.createdAt || 0));
      if (visible) { vues = Math.max(vues, recent); memo.ecrire('arm-actus-vues', vues); }
      if (pointActu) pointActu.hidden = !(recent > vues);
    };
    const enrichir = () => {
      if (lecture && !lecture.isConnected) arreterLecture();
      grille.querySelectorAll('article:not([data-enrichi])').forEach(art => {
        art.dataset.enrichi = '1';
        const item = actusChargees.find(x => 'actu-' + x.id === art.id);
        if (!item) return;
        const a = item.a, zone = document.createElement('div');
        zone.className = 'arm-outils';
        if (synthese) zone.appendChild(boutonEcouter([a.titre, a.contenu].filter(Boolean).join('. ')));
        const j = joursAvant(a.date);
        if (j !== null && j >= 0) {
          const e = document.createElement('span');
          e.className = 'arm-bientot';
          e.textContent = j === 0 ? '📅 Aujourd\'hui' : j === 1 ? '📅 Demain' : '📅 Dans ' + j + ' jours';
          const titre = art.querySelector('h3');
          const ligne = document.createElement('div'); ligne.appendChild(e); titre.before(ligne);
          const l = document.createElement('a');
          l.className = 'arm-mini'; l.textContent = '📅 Agenda'; l.target = '_blank'; l.rel = 'noopener'; l.href = lienAgenda(a);
          zone.appendChild(l);
        }
        if (zone.children.length) art.querySelector('.mt-auto').before(zone);
      });
      marquer();
    };
    new MutationObserver(enrichir).observe(grille, { childList: true });
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; marquer(); }).observe(grille);
    enrichir();

    // Actualité ouverte par un lien partagé (?actu=…)
    const fenetreActu = () => {
      const f = $('actuPartagee');
      if (!synthese || !f || f.dataset.enrichi) return;
      f.dataset.enrichi = '1';
      const h = f.querySelector('h2'), corps = f.querySelector('p[style*="pre-line"]');
      const z = document.createElement('div'); z.className = 'arm-outils'; z.style.margin = '0 0 16px';
      z.appendChild(boutonEcouter(h.textContent + '. ' + corps.textContent)); h.after(z);
    };
    new MutationObserver(() => { fenetreActu(); if (lecture && !lecture.isConnected) arreterLecture(); }).observe(document.body, { childList: true });
    fenetreActu();
  });
  /* ---------- Réglages de l'administrateur : annonce, textes, réseaux, sections ---------- */
  essayer('réglages du site', () => {
    const origine = { heroAccroche: $('heroAccroche').textContent, heroIntro: $('heroIntro').textContent };
    const annonce = document.createElement('div');
    annonce.id = 'armAnnonce'; annonce.hidden = true;
    document.querySelector('header').after(annonce);
    const reseaux = document.createElement('div');
    reseaux.id = 'armReseaux'; reseaux.className = 'arm-pied';
    document.querySelector('.arm-pied').before(reseaux);
    const NOMS = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', x: 'X', whatsapp: 'WhatsApp' };
    const lien = (url, texte) => { const a = document.createElement('a'); a.href = url; a.textContent = texte; a.target = '_blank'; a.rel = 'noopener'; return a; };
    const sur = u => /^https:\/\//i.test(u || '');
    db.collection('contenu').doc('site').onSnapshot(doc => {
      const d = doc.data() || {};
      Object.entries({ heroAccroche: d.accroche, heroIntro: d.intro }).forEach(([id, v]) => { $(id).textContent = v || origine[id]; });
      annonce.replaceChildren(); annonce.hidden = !d.annonce;
      if (d.annonce) annonce.append('📢 ', sur(d.annonceLien) ? lien(d.annonceLien, d.annonce) : d.annonce);
      reseaux.replaceChildren(...Object.keys(NOMS).filter(k => sur(d[k])).map(k => { const a = lien(d[k], NOMS[k]); a.className = 'arm-mini'; return a; }));
      const masquees = Array.isArray(d.masquees) ? d.masquees : [];
      document.querySelectorAll('section[id]').forEach(s => { if (s.id !== 'accueil') s.classList.toggle('arm-masque', masquees.includes(s.id)); });
      document.querySelectorAll('a[href^="#"]').forEach(a => { if (a.hash.length > 1) a.classList.toggle('arm-masque', masquees.includes(a.hash.slice(1))); });
    }, e => console.warn('réglages :', e.message));
  });
})();
