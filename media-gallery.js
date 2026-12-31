/* =========================================================================
   MODULE : GALERIE MÉDIAS — UPLOAD AVEC COMPRESSION CÔTÉ CLIENT
   =========================================================================
   Pourquoi compresser côté client ?
   - On évite d'envoyer des photos de téléphone à 4-8 Mo vers Supabase
     Storage : moins de coût de stockage/bande passante, upload quasi
     instantané, et affichage plus rapide côté visiteurs (images déjà
     redimensionnées à une taille d'affichage réaliste).
   - La compression se fait via un <canvas> (redimensionnement + ré-encodage
     JPEG à qualité réglable) : aucune librairie externe nécessaire.

   Flux :
   1. L'utilisateur choisit un ou plusieurs fichiers.
   2. Chaque image est redimensionnée (largeur max 1600px) et compressée
      (qualité 0.75) avant l'envoi → Blob JPEG optimisé.
   3. Upload vers Supabase Storage (bucket "medias").
   4. L'URL publique + métadonnées sont enregistrées dans la table
      (`medias`), ce qui permet un affichage en défilement infini (voir
      infinite-scroll.js) au lieu de tout charger d'un coup.
   ========================================================================= */

function compresserImage(fichier, { largeurMax = 1600, qualite = 0.75 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = (e) => { img.src = e.target.result; };
    reader.onerror = reject;
    img.onload = () => {
      const ratio = Math.min(1, largeurMax / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = img.width * ratio;
      canvas.height = img.height * ratio;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => resolve(blob), 'image/jpeg', qualite);
    };
    img.onerror = reject;
    reader.readAsDataURL(fichier);
  });
}

function initGalerieMedias({ db, storage, inputEl, progressEl, gridEl, sentinelEl }) {
  /* ---- Upload ---- */
  inputEl.addEventListener('change', async () => {
    const fichiers = Array.from(inputEl.files || []);
    if (!fichiers.length) return;
    progressEl.classList.remove('hidden');

    for (let i = 0; i < fichiers.length; i++) {
      const f = fichiers[i];
      progressEl.textContent = `Compression et envoi ${i + 1}/${fichiers.length} — ${f.name}`;
      try {
        const blobCompresse = await compresserImage(f);
        const chemin = `${Date.now()}_${f.name.replace(/[^a-zA-Z0-9._-]/g, '').replace(/\.[^.]*$/, '') || 'photo'}.jpg`;
        const ref = storage.ref(chemin);
        await ref.put(blobCompresse, { contentType: 'image/jpeg' });
        const url = await ref.getDownloadURL();
        const fiche = { url, chemin, nom: f.name, tailleOriginale: f.size, tailleCompressee: blobCompresse.size };
        const choix = document.getElementById('galeriePublier');
        try { await db.collection('medias').add({ ...fiche, publie: !!(choix && choix.checked) }); }
        catch (e) { if (e.code !== 'PGRST204') throw e; await db.collection('medias').add(fiche); }
      } catch (err) {
        console.error('Erreur upload média :', err);
        toast(`Échec de l'envoi de ${f.name}`, 'erreur');
      }
    }
    progressEl.classList.add('hidden');
    inputEl.value = '';
    listeGalerie.rafraichir();
  });

  /* ---- Affichage en défilement infini ---- */
  gridEl.innerHTML = '';
  const listeGalerie = creerDefilementInfini({
    collection: db.collection('medias'),
    orderBy: ['createdAt', 'desc'],
    pageSize: 12,
    sentinel: sentinelEl,
    onPage: (docs, estPremierePage) => {
      if (estPremierePage) gridEl.innerHTML = '';
      docs.forEach(doc => {
        const m = doc.data();
        const ko = m.tailleCompressee ? Math.round(m.tailleCompressee / 1024) : '?';
        const div = document.createElement('div');
        div.className = 'card overflow-hidden relative';
        let publie = m.publie === true, legende = m.legende || '';
        div.innerHTML = `
          <img src="${safeUrl(m.url)}" alt="" class="w-full h-32 object-cover" loading="lazy">
          <div class="p-2 text-[11px] text-gray-500 flex justify-between items-center gap-2">
            <span>${ko} Ko</span>
            <span class="whitespace-nowrap">
              <button type="button" class="font-bold text-green-700 mr-1" data-act="copier" title="Copier le lien de l'image">📋 Lien</button>
              <button type="button" class="font-bold text-red-600" data-act="supprimer" title="Supprimer">🗑</button>
            </span>
          </div>
          <div class="px-2 pb-2 text-xs flex flex-wrap gap-x-3 gap-y-1">
            <button type="button" class="font-bold" data-act="publier"></button>
            <button type="button" class="font-bold text-gray-700" data-act="legende">✎ Légende</button>
            <p class="w-full text-gray-500 break-words" data-legende></p>
          </div>`;
        const bPub = div.querySelector('[data-act="publier"]');
        const maj = () => { bPub.textContent = publie ? '✅ Sur le site' : '🚫 Non publiée'; bPub.style.color = publie ? '#0f7a3d' : '#b45309'; bPub.title = publie ? 'Retirer du site' : 'Publier sur le site'; div.querySelector('[data-legende]').textContent = legende; };
        maj();
        bPub.onclick = async () => {
          bPub.disabled = true;
          try { await db.collection('medias').doc(doc.id).update({ publie: !publie }); publie = !publie; maj(); toast(publie ? 'Photo visible dans Médias' : 'Photo retirée du site'); }
          catch (e) { console.error(e); toast('Action impossible', 'erreur'); }
          bPub.disabled = false;
        };
        div.querySelector('[data-act="legende"]').onclick = async () => {
          const t = prompt('Légende de la photo (200 caractères maximum) :', legende); if (t === null) return;
          try { const v = t.trim().slice(0, 200); await db.collection('medias').doc(doc.id).update({ legende: v }); legende = v; maj(); toast('Légende enregistrée'); }
          catch (e) { console.error(e); toast('Action impossible', 'erreur'); }
        };
        div.querySelector('[data-act="copier"]').onclick = async () => {
          try { await navigator.clipboard.writeText(m.url); toast('Lien copié : colle-le dans une actualité ou une miniature'); }
          catch (e) { prompt('Copie ce lien :', m.url); }
        };
        div.querySelector('[data-act="supprimer"]').onclick = async () => {
          if (!confirm('Supprimer cette image ?')) return;
          try { await storage.ref(m.chemin).delete(); } catch (e) {}
          try { await db.collection('medias').doc(doc.id).delete(); div.remove(); toast('Image supprimée'); }
          catch (e) { toast('Suppression impossible', 'erreur'); }
        };
        gridEl.appendChild(div);
      });
    }
  });
  listeGalerie.demarrer();
  return listeGalerie;
}
