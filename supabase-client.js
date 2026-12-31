/* =========================================================================
   CONNEXION SUPABASE (base de données, temps réel, connexion admin, photos)
   =========================================================================
   Donne au reste du site une petite interface simple :
     db.collection('chat').orderBy(...).limit(...).get() / .onSnapshot(...)
     db.collection('adhesions').add({...}) / .doc(id).update / .delete
     auth.* (administrateur) et storage.* (photos)
   La sécurité est dans Supabase (règles RLS, voir supabase-schema.sql) :
   la clé "publishable" de data.js est faite pour être publique.
   Côté base les colonnes sont en snake_case (created_at) ; côté site en
   camelCase (createdAt, en millisecondes). La conversion se fait ici.
   ========================================================================= */
const _estAdmin = !!document.getElementById('loginForm');
const _sb = supabase.createClient(SUPABASE_URL, SUPABASE_CLE_PUBLIQUE, {
  // Le site public reste toujours un simple visiteur ; seul admin.html garde une session
  auth: { persistSession: _estAdmin, autoRefreshToken: _estAdmin, detectSessionInUrl: false }
});

const _snake = k => k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const _camel = k => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const _TABLES_JSON = ['contenu', 'documents_prives'];           // un document = { id, donnees }

function _versBase(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (k !== 'createdAt' && v !== undefined) r[_snake(k)] = v;
  return r;                                                  // la date est posée par la base
}
function _depuisBase(table, ligne) {
  if (!ligne) return undefined;
  if (_TABLES_JSON.includes(table)) return ligne.donnees || {};
  const r = {};
  for (const [k, v] of Object.entries(ligne)) if (k !== 'id') r[_camel(k)] = k === 'created_at' ? Date.parse(v) : v;
  return r;
}
function _doc(table, id, ligne) {
  return { id, exists: !!ligne, data: () => _depuisBase(table, ligne), _brut: ligne };
}
function _verifier(error) {
  if (!error) return;
  const e = new Error(error.message || 'Erreur Supabase');
  e.code = error.code; e.status = error.status;
  throw e;
}

/* ---- Temps réel : un seul canal par table, avec repli si la connexion échoue ---- */
const _canaux = {};
function _ecouterTable(table, recharger) {
  let c = _canaux[table];
  if (!c) {
    c = _canaux[table] = { abonnes: new Set(), minuterie: null, repli: null };
    const prevenir = () => {
      clearTimeout(c.minuterie);
      c.minuterie = setTimeout(() => c.abonnes.forEach(f => f()), 120);
    };
    c.surRetour = () => { if (!document.hidden) prevenir(); };
    document.addEventListener('visibilitychange', c.surRetour);
    let dejaConnecte = false;
    c.canal = _sb.channel('table-' + table)
      .on('postgres_changes', { event: '*', schema: 'public', table }, prevenir)
      .subscribe(etat => {
        if (etat === 'SUBSCRIBED') {
          clearInterval(c.repli); c.repli = null;
          if (dejaConnecte) prevenir();                      // rattrape ce qui a été manqué
          dejaConnecte = true;
        } else if (!c.repli && (etat === 'CHANNEL_ERROR' || etat === 'TIMED_OUT')) {
          c.repli = setInterval(() => { if (!document.hidden) prevenir(); }, 30000);
        }
      });
  }
  c.abonnes.add(recharger);
  return () => {
    c.abonnes.delete(recharger);
    if (c.abonnes.size) return;
    clearInterval(c.repli); clearTimeout(c.minuterie);
    document.removeEventListener('visibilitychange', c.surRetour);
    _sb.removeChannel(c.canal);
    delete _canaux[table];
  };
}
function _suivre(table, lire, cb, surErreur) {
  let actif = true, numero = 0;
  const recharger = async () => {
    const n = ++numero;
    try { const r = await lire(); if (actif && n === numero) cb(r); }
    catch (e) { if (actif && n === numero) (surErreur || console.warn)(e); }
  };
  recharger();
  const arreter = _ecouterTable(table, recharger);
  return () => { actif = false; arreter(); };
}

/* ---- Un document ---- */
function _document(table, id) {
  const json = _TABLES_JSON.includes(table);
  const lire = async () => {
    const { data, error } = await _sb.from(table).select('*').eq('id', id).maybeSingle();
    if (error && error.code === '22P02') return _doc(table, id, null);   // identifiant mal formé
    _verifier(error);
    return _doc(table, id, data);
  };
  return {
    get: lire,
    onSnapshot: (cb, err) => _suivre(table, lire, cb, err),
    async set(valeurs, options = {}) {
      if (!json) throw new Error('set() est réservé au contenu du site');
      const base = options.merge ? (await lire()).data() || {} : {};
      const { error } = await _sb.from(table).upsert({ id, donnees: { ...base, ...valeurs } });
      _verifier(error);
    },
    async update(valeurs) {
      const { data, error } = await _sb.from(table).update(_versBase(valeurs)).eq('id', id).select('id');
      _verifier(error);
      if (!data.length) throw new Error('modification refusée (reconnecte-toi en administrateur)');
    },
    async delete() {
      const { data, error } = await _sb.from(table).delete().eq('id', id).select('id');
      _verifier(error);
      if (!data.length) throw new Error('suppression refusée (reconnecte-toi en administrateur)');
    }
  };
}

/* ---- Une liste ---- */
function _requete(table, o = {}) {
  const avec = p => _requete(table, { ...o, ...p });
  const lire = async () => {
    const max = o.derniers || o.limite || Infinity;
    // "les N derniers" : on lit à l'envers puis on remet dans l'ordre
    const croissant = (o.sens !== 'desc') !== !!o.derniers;
    let lignes = [];
    // Supabase renvoie 1000 lignes au plus par appel : on enchaîne si besoin (exports)
    for (let debut = 0; lignes.length < max; debut += 1000) {
      let q = _sb.from(table).select('*');
      (o.filtres || []).forEach(([champ, valeur]) => { q = q.eq(_snake(champ), valeur); });
      if (o.champ) q = q.order(_snake(o.champ), { ascending: croissant });
      q = q.order('id', { ascending: o.champ ? croissant : true });
      if (o.apres) {
        const col = _snake(o.champ), op = croissant ? 'gt' : 'lt', v = o.apres._brut[col];
        q = q.or(`${col}.${op}."${v}",and(${col}.eq."${v}",id.${op}.${o.apres.id})`);
      }
      const taille = Math.min(1000, max - lignes.length);
      const { data, error } = await q.range(debut, debut + taille - 1);
      _verifier(error);
      lignes = lignes.concat(data);
      if (data.length < taille) break;
    }
    if (o.derniers) lignes.reverse();
    const docs = lignes.map(l => _doc(table, l.id, l));
    return { docs, empty: !docs.length, size: docs.length, forEach: f => docs.forEach(f) };
  };
  return {
    where: (champ, _egal, valeur) => avec({ filtres: [...(o.filtres || []), [champ, valeur]] }),
    orderBy: (champ, sens = 'asc') => avec({ champ, sens }),
    limit: n => avec({ limite: n }),
    limitToLast: n => avec({ derniers: n }),
    startAfter: doc => avec({ apres: doc }),
    get: lire,
    onSnapshot: (cb, err) => _suivre(table, lire, cb, err)
  };
}
const db = {
  collection: table => ({
    ..._requete(table),
    doc: id => _document(table, id),
    async add(valeurs) {
      // Pas de relecture : un visiteur peut envoyer une adhésion, pas la lire
      const { error } = await _sb.from(table).insert(_versBase(valeurs));
      _verifier(error);
    }
  })
};

/* ---- Administrateur ---- */
const auth = {
  onAuthStateChanged(cb) {
    let precedent;
    const signaler = session => {
      const id = session && session.user ? session.user.id : null;
      if (id !== precedent) { precedent = id; setTimeout(() => cb(session ? session.user : null), 0); }
    };
    _sb.auth.onAuthStateChange((_evt, session) => signaler(session));
  },
  async signIn(motDePasse) {
    const { error } = await _sb.auth.signInWithPassword({ email: ADMIN_EMAIL_FIXE, password: motDePasse });
    _verifier(error);
  },
  async signOut() { await _sb.auth.signOut({ scope: 'local' }); },
  async changerMotDePasse(actuel, nouveau) {
    await auth.signIn(actuel);                               // vérifie l'ancien mot de passe
    const { error } = await _sb.auth.updateUser({ password: nouveau });
    _verifier(error);
    await _sb.auth.signOut({ scope: 'others' });             // déconnecte les autres appareils
  }
};

/* ---- Photos (bucket public "medias", envoi réservé à l'administrateur) ---- */
const storage = {
  ref: chemin => ({
    async put(fichier, { contentType } = {}) {
      const { error } = await _sb.storage.from('medias').upload(chemin, fichier, { contentType, cacheControl: '31536000' });
      _verifier(error);
    },
    getDownloadURL: async () => _sb.storage.from('medias').getPublicUrl(chemin).data.publicUrl,
    async delete() {
      const { error } = await _sb.storage.from('medias').remove([chemin]);
      _verifier(error);
    }
  })
};
