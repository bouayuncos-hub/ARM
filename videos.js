/* =========================================================================
   VIDÉOTHÈQUE (site public)
   Vidéos publiées par l'administrateur (statut 'approuvé'), plus récentes
   d'abord. Chaque vidéo peut venir de YouTube, Facebook, Instagram, TikTok,
   X ou d'un fichier direct (voir video-embed.js).
   La table de la base garde son nom d'origine : armtv_videos.
   ========================================================================= */

let videotheque = [];
let videoFiltre = 'toutes';
let videoOuverte = null;

function vignette(v, info, hauteur) {
  const mini = miniatureVideo(v, info);
  const p = PLATEFORMES[info.plateforme] || PLATEFORMES.fichier;
  return mini
    ? `<img src="${esc(mini)}" alt="" loading="lazy" class="w-full ${hauteur} object-cover">`
    : `<div class="w-full ${hauteur} flex items-center justify-center text-3xl text-white" style="background:linear-gradient(135deg,${p.couleur},#071510)">${p.icone}</div>`;
}

/* ------------------------- VIDÉOTHÈQUE ------------------------- */
function videothequeRenderFiltres() {
  const presentes = new Set(videotheque.map(v => analyserVideo(v.urlVideo).plateforme));
  const filtres = [['toutes', 'Toutes']].concat(
    Object.keys(PLATEFORMES).filter(k => presentes.has(k)).map(k => [k, PLATEFORMES[k].nom]));
  document.getElementById('videoFiltres').innerHTML = filtres.length > 2 ? filtres.map(([k, n]) =>
    `<button type="button" class="chip ${k === videoFiltre ? 'actif' : ''}" data-filtre="${k}">${esc(n)}</button>`).join('') : '';
}

function videothequeRender() {
  const grid = document.getElementById('videoGrid');
  const liste = videotheque.filter(v => videoFiltre === 'toutes' || analyserVideo(v.urlVideo).plateforme === videoFiltre);
  document.getElementById('videoVide').classList.toggle('hidden', videotheque.length > 0);
  grid.innerHTML = liste.map(v => {
    const info = analyserVideo(v.urlVideo);
    return `
    <button type="button" class="card overflow-hidden text-left group fade-in" data-video="${esc(v.__id)}">
      <div class="relative aspect-video bg-black overflow-hidden">
        ${vignette(v, info, 'h-full')}
        <span class="absolute inset-0 flex items-center justify-center">
          <span class="w-14 h-14 rounded-full bg-black/55 text-white text-2xl flex items-center justify-center group-hover:scale-110 transition">▶</span>
        </span>
        <span class="absolute top-2 left-2">${badgePlateforme(info.plateforme || 'fichier')}</span>
      </div>
      <div class="p-4">
        <p class="text-[11px] font-bold uppercase tracking-wider mb-1" style="color:var(--vert)">${esc(v.theme)}</p>
        <h3 class="serif font-bold text-lg leading-snug line-clamp-2">${esc(v.titre)}</h3>
        ${v.description ? `<p class="text-sm muted line-clamp-2 mt-1">${esc(v.description)}</p>` : ''}
      </div>
    </button>`;
  }).join('');
  if (typeof observerFadeIn === 'function') observerFadeIn(grid);
}

function ouvrirVideo(id) {
  const v = videotheque.find(x => x.__id === id);
  if (!v) return;
  const info = analyserVideo(v.urlVideo);
  if (info.erreur) return;
  videoOuverte = v;
  document.getElementById('videoModalTitre').textContent = v.titre || '';
  document.getElementById('videoModalBadge').innerHTML = badgePlateforme(info.plateforme);
  document.getElementById('videoModalDesc').textContent = v.description || '';
  const lien = document.getElementById('videoModalLien');
  if (info.plateforme !== 'fichier') { lien.href = v.urlVideo; lien.textContent = 'Voir sur ' + info.nom + ' ↗'; lien.classList.remove('hidden'); }
  else lien.classList.add('hidden');
  document.getElementById('videoModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  monterLecteur(document.getElementById('videoModalStage'), info, { autoplay: true, poster: miniatureVideo(v, info) });
  document.getElementById('videoModalFermer').focus();
}

function fermerVideo() {
  demonterLecteur(document.getElementById('videoModalStage'));
  document.getElementById('videoModal').classList.add('hidden');
  document.body.style.overflow = '';
  videoOuverte = null;
}

/* --------------------------- DÉMARRAGE --------------------------- */
async function videosInit() {
  document.getElementById('videoGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-video]'); if (b) ouvrirVideo(b.dataset.video);
  });
  document.getElementById('videoFiltres').addEventListener('click', e => {
    const b = e.target.closest('[data-filtre]'); if (!b) return;
    videoFiltre = b.dataset.filtre;
    videothequeRenderFiltres(); videothequeRender();
  });
  document.getElementById('videoModalFermer').onclick = fermerVideo;
  document.getElementById('videoModal').addEventListener('click', e => { if (e.target.id === 'videoModal') fermerVideo(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && videoOuverte) fermerVideo(); });
  document.getElementById('videoModalPartager').onclick = async () => {
    if (!videoOuverte) return;
    const url = /^https?:\/\//i.test(videoOuverte.urlVideo) ? videoOuverte.urlVideo : location.href;
    const titre = (videoOuverte.titre || 'Vidéo') + ' — A.R.M';
    if (navigator.share) { try { await navigator.share({ title: titre, url }); } catch (err) {} }
    else window.open('https://wa.me/?text=' + encodeURIComponent(titre + ' ' + url), '_blank', 'noopener');
  };

  let publiees = [];
  try {
    const snap = await db.collection('armtv_videos').where('statut', '==', 'approuvé').limit(500).get();
    publiees = snap.docs.map(d => Object.assign({ __id: d.id }, d.data()))
      .filter(v => !analyserVideo(v.urlVideo).erreur);
  } catch (err) { console.warn('Vidéos :', err.message); }

  videotheque = publiees
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  videothequeRenderFiltres();
  videothequeRender();
}

const videosPretes = videosInit();
