/* A.R.M — Espace membre.
   membre.html#code=…  : espace privé du membre (carte et certificat)
   membre.html#v=…     : contrôle d'une carte (QR code)
   Le code est placé après « # » : il n'est jamais transmis à l'hébergeur du site. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), zone = $('vueResultat');
  let demande = 0;
  const jour = v => new Date(v).toLocaleDateString('fr-FR', { timeZone: 'Africa/Bamako' });

  async function appeler(fonction, code) {
    const { data, error } = await _sb.rpc(fonction, { p_code: code });
    if (error) throw error;
    return data;
  }
  function bloc(html) { zone.innerHTML = '<div class="bloc">' + html + '</div>'; }
  function panne(e) {
    console.error(e);
    bloc('<p class="err">Impossible de se connecter pour le moment.</p><p class="gris">Vérifiez votre connexion, puis réessayez.</p>');
  }

  async function ouvrir(code) {
    const n = ++demande;
    code = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
    $('vueCode').hidden = false; $('code').value = code.replace(/(.{4})(?=.)/g, '$1-');
    if (code.length !== 16) { bloc('<p class="err">Le code doit contenir 16 caractères.</p>'); return; }
    bloc('<p>Recherche…</p>');
    let m;
    try { m = await appeler('espace_membre', code); } catch (e) { if (n === demande) panne(e); return; }
    if (n !== demande) return;
    if (m.etat === 'inconnu') { bloc('<p class="err">Code inconnu.</p><p class="gris">Vérifiez chaque caractère, ou contactez l\'A.R.M.</p>'); return; }
    if (m.etat === 'en attente' || m.etat === 'validé') {
      const connu = EspacesMembre.lire().find(e => e.code === code);
      EspacesMembre.garder(code, m.nom ? m.prenom + ' ' + m.nom : connu ? connu.nom : m.prenom);
    }
    if (m.etat === 'en attente') { bloc(`<p class="nom">Bonjour ${esc(m.prenom)}</p><p>⏳ Votre demande est <b>en cours d'examen</b>. Revenez ici avec le même code après sa validation.</p>`); return; }
    if (m.etat !== 'validé') { bloc('<p>Cette adhésion n\'est pas active. Contactez l\'A.R.M pour en savoir plus.</p>'); return; }

    $('vueCode').hidden = true;
    bloc(`<p class="gris">Membre de l'A.R.M depuis le ${esc(jour(m.valideLe))}</p>
      <p class="nom">${esc(m.prenom)} ${esc(m.nom)}</p><p class="numero">${esc(m.numero)}</p>
      <div style="margin-top:16px"><label for="photo">📷 Votre photo sur la carte (optionnel)</label>
      <div class="ligne"><img id="apercu" alt="Votre photo" hidden><input type="file" id="photo" accept="image/*"></div>
      <p class="gris">Elle reste sur votre appareil : elle n'est pas envoyée à l'A.R.M.</p></div>
      <button type="button" class="btn" data-doc="carte">🪪 Télécharger ma carte (PDF)</button>
      <button type="button" class="btn or" data-doc="certificat">📜 Télécharger mon certificat (PDF)</button>
      <p id="etat" role="status" class="gris"></p>
      <button type="button" class="btn clair" id="quitter">Fermer mon espace</button>
      <button type="button" class="btn clair" id="oublier">Ne plus garder mon espace sur cet appareil</button>
      <p class="gris">🔒 Ne partagez pas ce lien : il donne accès à votre carte.</p>`);
    let photo = null;
    $('photo').onchange = () => {
      const f = $('photo').files[0]; if (photo) URL.revokeObjectURL(photo);
      photo = f ? URL.createObjectURL(f) : null;
      $('apercu').hidden = !photo; if (photo) $('apercu').src = photo;
      $('apercu').onerror = () => { photo = null; $('apercu').hidden = true; $('photo').value = ''; $('etat').textContent = 'Cette photo ne peut pas être lue. Choisissez une image JPG ou PNG.'; };
    };
    zone.querySelectorAll('[data-doc]').forEach(b => b.onclick = async () => {
      b.disabled = true; $('etat').textContent = 'Préparation du PDF…';
      try {
        $('etat').textContent = '✅ ' + await ArmDocuments.telecharger(b.dataset.doc, m, photo) + ' téléchargé';
        // Noté dans le registre de l'A.R.M ; sans effet sur le téléchargement si la connexion manque
        _sb.rpc('noter_telechargement', { p_code: code, p_type: b.dataset.doc }).then(r => r.error && console.warn(r.error.message), () => {});
      }
      catch (e) { console.error(e); $('etat').textContent = '⚠ ' + (e.message || 'Téléchargement impossible'); }
      b.disabled = false;
    });
    const fermer = () => { history.replaceState(null, '', location.pathname); accueil(); };
    $('quitter').onclick = fermer;
    $('oublier').onclick = () => { EspacesMembre.oublier(code); fermer(); };
  }

  async function verifier(code) {
    const n = ++demande;
    $('vueCode').hidden = true; bloc('<p>Vérification…</p>');
    let r;
    try { r = await appeler('verifier_membre', code); } catch (e) { if (n === demande) panne(e); return; }
    if (n !== demande) return;
    bloc(r.valide
      ? `<h1>✅ Carte valide</h1><p class="nom">${esc(r.prenom)} ${esc(r.initiale)}.</p><p class="numero">${esc(r.numero)}</p><p>Membre de l'A.R.M depuis le ${esc(jour(r.depuis))}.</p><p class="gris">Comparez le nom et le numéro avec la carte présentée.</p>`
      : '<h1>❌ Carte non valide</h1><p>Aucun membre actif ne correspond à ce code.</p>');
  }

  function accueil() { demande++; $('vueCode').hidden = false; $('code').value = ''; zone.innerHTML = ''; montrerGardes(); }
  function montrerGardes() {
    const l = EspacesMembre.lire(), z = $('gardes');
    z.hidden = !l.length;
    z.innerHTML = '<p style="margin-top:0;font-weight:700">Sur cet appareil</p>' + l.map(e => `<button type="button" class="btn" data-code="${esc(e.code)}">🪪 ${esc(e.nom || 'Mon espace membre')}</button>`).join('');
    z.querySelectorAll('[data-code]').forEach(b => b.onclick = () => ouvrir(b.dataset.code));
  }
  function lire() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('v')) verifier(p.get('v')); else if (p.get('code')) ouvrir(p.get('code')); else accueil();
  }
  $('formCode').onsubmit = e => { e.preventDefault(); ouvrir($('code').value); };
  addEventListener('hashchange', lire);
  lire();
})();
