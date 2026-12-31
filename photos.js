/* A.R.M — Rubrique Médias : onglets Photos / Vidéos et galerie publique.
   Seules les photos publiées par l'administrateur sont lisibles. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), PAGE = 24;
  const grille = $('photoGrid'), plus = $('photoPlus');
  let photos = [], index = 0, choisi = false;

  function onglet(nom) {
    document.querySelectorAll('[data-media]').forEach(b => { const a = b.dataset.media === nom; b.classList.toggle('actif', a); b.setAttribute('aria-pressed', a); });
    $('panneauPhotos').classList.toggle('hidden', nom !== 'photos');
    $('panneauVideos').classList.toggle('hidden', nom !== 'videos');
  }
  document.querySelectorAll('[data-media]').forEach(b => b.onclick = () => { choisi = true; onglet(b.dataset.media); });

  const vue = document.createElement('dialog');
  vue.className = 'arm-photo'; vue.setAttribute('aria-label', 'Photo');
  vue.innerHTML = '<button type="button" data-a="x" aria-label="Fermer">×</button><button type="button" data-a="-1" aria-label="Photo précédente">‹</button><figure><img alt=""><figcaption></figcaption></figure><button type="button" data-a="1" aria-label="Photo suivante">›</button>';
  document.body.appendChild(vue);
  function montrer(i) {
    index = (i + photos.length) % photos.length;
    const p = photos[index], im = vue.querySelector('img');
    im.src = p.url; im.alt = p.legende || 'Photo de l\'A.R.M';
    vue.querySelector('figcaption').textContent = p.legende || '';
    vue.querySelectorAll('[data-a="-1"],[data-a="1"]').forEach(b => { b.hidden = photos.length < 2; });
    if (!vue.open) vue.showModal();
  }
  vue.addEventListener('click', e => {
    const a = e.target.dataset.a;
    if (a === 'x' || e.target === vue || e.target.tagName === 'FIGURE') vue.close(); else if (a) montrer(index + Number(a));
  });
  vue.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') montrer(index - 1); if (e.key === 'ArrowRight') montrer(index + 1); });
  let x0 = null;
  vue.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  vue.addEventListener('touchend', e => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 60 && photos.length > 1) montrer(index + (d < 0 ? 1 : -1)); x0 = null; });
  grille.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) montrer(+b.dataset.i); });

  async function charger() {
    plus.disabled = true;
    const { data, error } = await _sb.from('medias').select('id,url,legende,created_at').eq('publie', true)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(photos.length, photos.length + PAGE - 1);
    plus.disabled = false;
    if (error) { console.warn('Photos :', error.message); }
    const debut = photos.length, liste = (data || []).filter(p => safeUrl(p.url));
    photos = photos.concat(liste);
    grille.insertAdjacentHTML('beforeend', liste.map((p, i) => `<button type="button" class="arm-vignette" data-i="${debut + i}"><img src="${safeUrl(p.url)}" alt="${esc(p.legende || 'Photo de l\'A.R.M')}" loading="lazy">${p.legende ? `<span>${esc(p.legende)}</span>` : ''}</button>`).join(''));
    plus.classList.toggle('hidden', !data || data.length < PAGE);
    $('photoVide').classList.toggle('hidden', photos.length > 0);
  }
  plus.onclick = charger;
  onglet('photos');
  Promise.all([charger(), videosPretes]).then(() => { if (!choisi && !photos.length && videotheque.length) onglet('videos'); });
})();
