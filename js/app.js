/* Rapport du jour — © 2026, tous droits réservés. Reproduction interdite sans autorisation (voir LICENSE). */
/* Application : état, navigation, actions des boutons, impression. */
(function () {
  'use strict';
  const RDJ = (window.RDJ = window.RDJ || {});
  const $ = (sel) => document.querySelector(sel);

  let etat = RDJ.store.charger();
  let vue = 'accueil';
  try { vue = sessionStorage.getItem('rdj.vue') || 'accueil'; } catch (e) { /* sans importance */ }
  // sous-onglet de l'onglet PDJ : 'cuisson', 'buffet' ou 'commande' (retenu pendant la session)
  let pdjSous = 'cuisson';
  try { pdjSous = sessionStorage.getItem('rdj.pdjSous') || 'cuisson'; } catch (e) { /* sans importance */ }
  function choisirPdj(s) {
    pdjSous = s;
    try { sessionStorage.setItem('rdj.pdjSous', s); } catch (e) { /* sans importance */ }
    afficher();
  }
  /* ---------- Code d'accès aux Réglages ----------
     Protection dissuasive (l'appli n'a pas de serveur) : le code n'est jamais gardé, seulement son empreinte
     SHA-256 salée, dans ce navigateur (clé à part : pas dans les sauvegardes .json). Une fois déverrouillés,
     les Réglages restent ouverts 10 minutes après la dernière action, et se referment avec l'onglet du navigateur. */
  const PIN_CLE = 'rdj.pin', OUVERT_CLE = 'rdj.reglagesOuverts', DUREE_OUVERT = 10 * 60 * 1000;
  let essaisRates = 0, bloqueJusqua = 0;
  function pinInfo() {
    try { return JSON.parse(localStorage.getItem(PIN_CLE) || 'null'); } catch (e) { return null; }
  }
  const empreinte = (sel, code) => RDJ.sha256(sel + ':' + code);
  function reglagesOuverts() {
    if (!pinInfo()) return true;
    try { return Date.now() - (+sessionStorage.getItem(OUVERT_CLE) || 0) < DUREE_OUVERT; } catch (e) { return false; }
  }
  function prolongerReglages() {
    try { sessionStorage.setItem(OUVERT_CLE, String(Date.now())); } catch (e) { /* sans importance */ }
  }
  function verrouillerReglages() {
    try { sessionStorage.removeItem(OUVERT_CLE); } catch (e) { /* sans importance */ }
  }
  function aleatoire(n, alphabet) {
    const t = new Uint32Array(n);
    crypto.getRandomValues(t);
    return Array.from(t, (x) => alphabet[x % alphabet.length]).join('');
  }

  // sous-onglet de l'onglet Réglages : 'parametres' ou 'changelog' (le Change log n'a plus d'onglet à lui)
  let reglagesSous = 'parametres';
  try { reglagesSous = sessionStorage.getItem('rdj.reglagesSous') || 'parametres'; } catch (e) { /* sans importance */ }
  if (vue === 'changelog') { vue = 'reglages'; reglagesSous = 'changelog'; }
  function choisirReglages(s) {
    reglagesSous = s;
    try { sessionStorage.setItem('rdj.reglagesSous', s); } catch (e) { /* sans importance */ }
    afficher();
  }

  /* ---------- Contexte calculé ---------- */

  function config() {
    const cfg = { ...RDJ.CONFIG_DEFAUT };
    const r = etat.reglages || {};
    if (r.hotel) cfg.hotel = r.hotel;
    if (r.nbChambres > 0) cfg.nbChambres = r.nbChambres;
    if (r.nbExemplairesFdc > 0) cfg.nbExemplairesFdc = r.nbExemplairesFdc;
    cfg.types = RDJ.typesChambres(cfg.typesChambresDefaut, r.typesChambres);
    // cuisson PDJ : pièces par plaque, parts des deux premières fournées (réserve = reste)
    if (r.piecesParPlaque > 0) cfg.piecesParPlaque = r.piecesParPlaque;
    const parts = cfg.fournees.map((f) => f.part);
    if (Number.isFinite(r.fournee1)) parts[0] = r.fournee1;
    if (Number.isFinite(r.fournee2)) parts[1] = r.fournee2;
    parts[2] = Math.max(0, 100 - parts[0] - parts[1]);
    cfg.fournees = cfg.fournees.map((f, i) => ({ ...f, part: parts[i] }));
    // feuilles de « Imprimer tout » (Réglages) : rapport, feuille de chambre et cuisson PDJ par défaut
    cfg.rectoVerso = !!r.rectoVerso;
    cfg.impressionNuit = { rapport: true, fdc: true, pdj: true, plan: false, recap: false, ...(r.impressionNuit || {}) };
    // horaires clés (pied de page de l'accueil) : valeur saisie dans Réglages, sinon valeur de départ ; '' = masqué
    cfg.horairesValeurs = Object.fromEntries(cfg.horaires.map((h) => [h.id, (r.horaires && h.id in r.horaires) ? r.horaires[h.id] : h.defaut]));
    return cfg;
  }

  function contexte() {
    const cfg = config();
    // nouveau service de nuit à 23 h : le rapport clients importé avant ne s'affiche plus nulle part (il reste
    // dans l'historique) ; tant que rien n'est importé, la nuit affichée est celle qui a commencé à 23 h
    const imp = RDJ.importDuService(etat.import) ? etat.import : null;
    const brut = imp ? imp.reservations : [];
    const nuit = (imp && etat.dateRapportManuelle) || (brut.length ? RDJ.dateRapportAuto(brut) : RDJ.debutService().slice(0, 10));
    // montants dus du rapport des soldes, s'il a été importé pour cette nuit
    const soldes = etat.soldes && etat.soldes.nuit === nuit ? etat.soldes : null;
    const raw = RDJ.appliquerSoldes(brut, soldes);
    const memeNuit = etat.modifs.nuit === nuit;
    const modifs = memeNuit ? etat.modifs.liste : [];
    const ajouts = memeNuit ? RDJ.nettoyerAjouts(raw, etat.modifs.ajouts).gardes : [];
    const base = RDJ.avecAjouts(raw, ajouts, nuit);
    // toutes : avec les chambres passées en no show (barrées dans la grille du rapport) ; eff : celles qui comptent
    const toutes = RDJ.appliquerModifs(base, modifs, nuit);
    const eff = RDJ.sansNoShow(toutes);
    const chiffres = RDJ.chiffres(eff, nuit, cfg.nbChambres);
    const fdc = etat.fdc.nuit === nuit ? etat.fdc : { corrections: {}, nv: {} };
    // chambres bloquées du rapport de maintenance, s'il a été importé pour cette nuit
    const maintenance = etat.maintenance && etat.maintenance.nuit === nuit ? etat.maintenance : null;
    const etatsFdc = RDJ.etatsFdc(cfg.planFdc, eff, nuit, fdc.corrections, maintenance && maintenance.chambres);
    // nombre de couverts saisi à la main : seulement pour la nuit où il a été saisi
    const pdjManuel = etat.pdj.nombre !== null && etat.pdj.nombre !== undefined && etat.pdj.nuit === nuit;
    // rapport des arrivées : importé pendant ce service, ou pour un jour d'arrivée après le lendemain de la nuit
    const arrivees = etat.arrivees && etat.arrivees.date
      && (etat.arrivees.date > RDJ.jours(nuit, 1) || (RDJ.importDuService(etat.arrivees) && etat.arrivees.date >= nuit)) ? etat.arrivees : null;
    return {
      etat, cfg, imp, raw, nuit, modifs, soldes, maintenance, arrivees, ajouts, base, eff, chiffres, fdc, etatsFdc,
      disponibles: RDJ.disponiblesParType(etatsFdc, cfg.types),
      // Buffet PDJ : éléments du croquis (modifiés, sinon d'origine) et état de l'éditeur
      buffet: buffetElements(),
      buffetEdition: buf.edition,
      buffetSel: buf.sel,
      buffetAimant: buf.aimant,
      buffetPeutAnnuler: buf.passe.length > 0,
      buffetPeutRetablir: buf.futur.length > 0,
      // cartes de l'accueil : occupées, libres, départs, recouches et disponibles par type de chambre
      parType: RDJ.tableauParType(etatsFdc, cfg.types, eff, nuit),
      aPreparer: arrivees ? RDJ.aPreparerParType(etatsFdc, cfg.types, arrivees.parType) : {},
      chambresLibres: RDJ.chambresLibres(cfg.planFdc, base),
      dateManuelle: !!etat.dateRapportManuelle,
      grille: RDJ.grilleRapport(toutes, nuit),
      noShows: toutes.filter((r) => r.noShow).map((r) => r.chambre),
      compteursFdc: RDJ.compteursFdc(etatsFdc, fdc.nv),
      horsPlan: RDJ.chambresHorsPlan(cfg.planFdc, raw),
      mep: RDJ.dateMep(imp && imp.importeLe, nuit),
      pdjManuel,
      pdjNombre: pdjManuel ? etat.pdj.nombre : chiffres.pdj,
      pdjType: etat.pdj.type || 'business',
      pdjSous,
      reglagesSous,
      pinDefini: !!pinInfo(),
      reglagesOuverts: reglagesOuverts(),
      maj,
      histoSous, histoPeriode, histoMois, histoNuit,
      // Historique : deux périodes à comparer (par défaut, les 7 dernières nuits et les 7 d'avant)
      histoComp: histoComp || (etat.recap.length
        ? { ...RDJ.periodesComparees(etat.recap[etat.recap.length - 1].date, 'semaine'), raccourci: 'semaine' }
        : { a: [nuit, nuit], b: [nuit, nuit], raccourci: null }),
    };
  }

  /** Enregistre l'état dans ce navigateur, puis, un peu après, dans le fichier commun du dossier « save »
      (partage avec l'autre poste). sansPartage : données reprises de l'autre poste, gardées telles quelles. */
  function enregistrer(sansPartage) {
    if (!sansPartage) etat.modifieLe = new Date().toISOString();
    if (!RDJ.store.enregistrer(etat)) {
      notice("Impossible d'enregistrer dans ce navigateur (stockage plein ou désactivé). Téléchargez une sauvegarde.", 'erreur');
    }
    if (!sansPartage) {
      clearTimeout(minuteriePartage);
      minuteriePartage = setTimeout(() => { RDJ.dossierSauv.ecrirePartage(etat).catch(() => { /* dossier injoignable : la prochaine fois */ }); }, 2000);
    }
  }
  let minuteriePartage = null;

  /* ---------- Partage avec l'autre poste (automatique) ----------
     À l'ouverture, à chaque retour sur la fenêtre et toutes les minutes, l'appli lit le fichier commun du dossier
     « save » ; si l'autre poste a des données plus récentes, elles sont reprises aussitôt, sans rien demander
     (historique : les nuits des deux postes). Les données d'ici sont d'abord copiées dans
     save/RapportDuJour_avant_reprise.json. Si le navigateur doit redonner l'accès au dossier, il le demande
     au premier clic ou à la première touche (le navigateur n'accepte de le demander que pendant une action). */
  let partageVerifie = 0, partageEnCours = false, accesAuPremierGeste = false;
  async function verifierPartage(demander) {
    if (!RDJ.dossierSauv.possible || !RDJ.dossierSauv.nom || partageEnCours) return;
    partageEnCours = true;
    partageVerifie = Date.now();
    try {
      let res;
      try { res = await RDJ.dossierSauv.lirePartage(demander); } catch (e) { return; }
      if (res.dossier && !res.acces) {
        if (demander) notice("Le navigateur n'a pas donné l'accès au dossier « save » : les données de l'autre poste ne sont pas reprises. Rechargez l'appli pour réessayer.", 'alerte');
        else accesAuPremierGeste = true;
        return;
      }
      if (RDJ.partageAProposer(etat, res, RDJ.dossierSauv.poste(), null)) await reprendrePartage(res.etat);
    } finally { partageEnCours = false; }
  }
  async function reprendrePartage(distant) {
    // une modification en cours (glisser dans le buffet, fenêtre ouverte) : on reprendra au prochain passage
    if (buf.glisse || $('#dialogue').open) return;
    try { await RDJ.dossierSauv.ecrireFichier('RapportDuJour_avant_reprise.json', etat); } catch (e) { /* tant pis : l'historique est fusionné */ }
    const avant = new Set(etat.recap.map((l) => l.date));
    etat = RDJ.store.completer(RDJ.fusionnerEtats(etat, distant));
    enregistrer(true);  // même date que l'autre poste : rien n'est renvoyé en retour
    if ($('#apercu').hidden) afficher();
    const nouvelles = etat.recap.filter((l) => !avant.has(l.date)).length;
    notice("Données de l'autre poste reprises automatiquement" + (nouvelles ? ' (' + nouvelles + ' nuit' + (nouvelles > 1 ? 's' : '') + " de plus dans l'historique)" : '') + '.', 'info');
  }
  function partageAuRetour() {
    if (document.visibilityState === 'visible' && Date.now() - partageVerifie > 15000) verifierPartage(false);
  }
  document.addEventListener('visibilitychange', partageAuRetour);
  window.addEventListener('focus', partageAuRetour);
  setInterval(() => { if (document.visibilityState === 'visible') verifierPartage(false); }, 60000);
  // accès à redonner : demandé pendant le premier clic ou la première touche
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, () => {
    if (!accesAuPremierGeste) return;
    accesAuPremierGeste = false;
    verifierPartage(true);
  }, true));

  /* ---------- Affichage ---------- */

  const ECRANS = {
    accueil: RDJ.vues.ecranAccueil,
    rapport: RDJ.vues.ecranRapport,
    fdc: RDJ.vues.ecranFdc,
    plan: RDJ.vues.ecranPlan,
    pdj: RDJ.vues.ecranPdj,
    recap: RDJ.vues.ecranRecap,
    reglages: (ctx) => (!ctx.reglagesOuverts ? RDJ.vues.ecranVerrou(ctx)
      : ctx.reglagesSous === 'changelog' ? RDJ.vues.ecranChangelog(ctx) : RDJ.vues.ecranReglages(ctx)),
  };

  function afficher() {
    if (!ECRANS[vue]) vue = 'accueil';
    // Réglages ouverts : chaque affichage (clic, saisie) repousse le reverrouillage de 10 minutes
    if (vue === 'reglages' && pinInfo() && reglagesOuverts()) prolongerReglages();
    const ctx = contexte();
    $('#vue').innerHTML = ECRANS[vue](ctx);
    document.querySelectorAll('#onglets button').forEach((b) => b.classList.toggle('actif', b.dataset.vue === vue));
    document.title = 'Rapport du jour · ' + RDJ.dateFr(ctx.nuit);
    ajusterFeuilles();
  }

  /* ---------- Taille des feuilles à l'écran ----------
     Les feuilles ont la taille d'un A4 (en mm). À l'écran on les agrandit ou réduit selon la fenêtre
     (portable, Full HD, ultra-large) ; l'impression n'est pas concernée.
     largeur (par défaut) : toute la largeur de la fenêtre · un nombre (50 à 250) : zoom choisi au curseur, en %.
     L'ancien mode « ajuster » (retiré en 3.46) devient « largeur ». */
  const ZOOM_MIN = 50, ZOOM_MAX = 250, ZOOM_PAS = 5;
  function modeAffichage() {
    let m = null;
    try { m = localStorage.getItem('rdj.affichage'); } catch (e) { /* sans importance */ }
    return /^\d+$/.test(m || '') ? m : 'largeur';
  }
  function choisirAffichage(m) {
    try { localStorage.setItem('rdj.affichage', String(m)); } catch (e) { /* sans importance */ }
    ajusterFeuilles();
  }

  /** Choix de taille dans la barre du haut, commun à tous les onglets :
      « Largeur » (toute la fenêtre), curseur de zoom avec − / +. */
  function ajouterChoixAffichage() {
    const d = document.getElementById('choix-affichage');
    if (!d || d.childElementCount) return;
    d.title = 'Taille de l’affichage, pour tous les onglets';
    d.innerHTML = `<span class="ca-lib">Taille</span>
      <button type="button" class="ca-mode" data-action="zoom-largeur" title="Toute la largeur de la fenêtre">Largeur</button>
      <button type="button" class="ca-pas" data-action="zoom-moins" aria-label="Réduire">−</button>
      <input type="range" id="zoom-feuille" min="${ZOOM_MIN}" max="${ZOOM_MAX}" step="${ZOOM_PAS}" aria-label="Taille de la page à l'écran">
      <button type="button" class="ca-pas" data-action="zoom-plus" aria-label="Agrandir">+</button>
      <output class="ca-valeur" for="zoom-feuille"></output>`;
  }

  /** Zoom de la page affichée (en %) : la feuille, ou l'écran entier sur les onglets sans feuille
      (accueil, historique, réglages), pour partir de la taille actuelle avec − / + ou le curseur. */
  const zoomActuel = () => {
    const el = document.querySelector('#vue .papier .feuille') || document.querySelector('#vue .ecran');
    return el ? Math.round((parseFloat(el.style.zoom) || 1) * 100) : 100;
  };

  /** Onglets sans feuille (accueil, historique, réglages) : l'écran occupe toujours toute la largeur de la fenêtre.
      « Largeur » le garde à 100 %, un nombre l'agrandit ou le réduit (en %). */
  function ajusterEcran(e, mode) {
    const v = $('#vue'), cs = getComputedStyle(v);
    const dispoL = v.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    e.classList.add('pleine-largeur');
    e.style.zoom = 1;
    e.style.maxWidth = dispoL + 'px';
    let z = 1;
    if (/^\d+$/.test(mode)) z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, +mode)) / 100;
    e.style.zoom = z.toFixed(3);
    e.style.maxWidth = Math.floor(dispoL / z) + 'px';
  }
  const pasZoom = (sens) => {
    const z = Math.round(zoomActuel() / ZOOM_PAS) * ZOOM_PAS + sens * ZOOM_PAS * 2;
    choisirAffichage(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z)));
  };

  function ajusterFeuilles() {
    const mode = modeAffichage();
    document.querySelectorAll('#vue .papier').forEach((p) => {
      // toutes les pages de la feuille (le rapport en a deux) à la même taille, calculée sur la première
      const fs = p.querySelectorAll('.feuille');
      const f = fs[0];
      if (!f) return;
      fs.forEach((x) => { x.style.zoom = 1; });
      let z;
      if (/^\d+$/.test(mode)) z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, +mode)) / 100;
      else {
        // « Largeur » : la feuille occupe toute la largeur de la fenêtre
        const cs = getComputedStyle(p);
        z = Math.max(0.5, Math.min(3, (p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4) / f.offsetWidth));
      }
      fs.forEach((x) => { x.style.zoom = z.toFixed(3); });
    });
    // bandeaux du haut (en-tête, sous-onglets, réglages) à la largeur de la feuille affichée :
    // toute la largeur en mode « Largeur », la largeur de la feuille en mode « Ajuster » ou au curseur
    const ecran = document.querySelector('#vue .ecran');
    const feuille = document.querySelector('#vue .papier .feuille');
    if (ecran && !document.querySelector('#vue .papier')) ajusterEcran(ecran, mode);
    if (ecran && feuille) ecran.style.setProperty('--largeur-bandeaux', Math.max(720, Math.round(feuille.getBoundingClientRect().width)) + 'px');
    // la barre suit la taille réelle, même en mode automatique
    const z = zoomActuel();
    const curseur = document.getElementById('zoom-feuille');
    if (curseur) curseur.value = z;
    const val = document.querySelector('.choix-affichage .ca-valeur');
    if (val) val.textContent = z + ' %';
    document.querySelectorAll('.choix-affichage .ca-mode').forEach((b) => {
      const actif = b.dataset.action === 'zoom-' + mode;
      b.classList.toggle('actif', actif);
      b.setAttribute('aria-pressed', actif ? 'true' : 'false');
    });
  }

  let minuterieTaille = null;
  window.addEventListener('resize', () => {
    clearTimeout(minuterieTaille);
    minuterieTaille = setTimeout(ajusterFeuilles, 120);
  });

  function aller(v) {
    vue = v;
    try { sessionStorage.setItem('rdj.vue', v); } catch (e) { /* sans importance */ }
    afficher();
    window.scrollTo(0, 0);
  }

  /* ---------- Sauvegarde .json ----------
     Dans le sous-dossier « save » du dossier de l'appli quand il a été choisi (Chrome / Edge, 30 dernières gardées),
     sinon téléchargée. demander : true pendant un clic (le navigateur peut redemander l'accès au dossier). */
  async function sauverEtat(suffixe, demander) {
    let ou = null;
    try { ou = await RDJ.dossierSauv.ecrire(etat, suffixe, demander); } catch (e) { ou = null; }
    if (ou) return ou;
    RDJ.store.exporter(etat, suffixe);
    return 'dossier Téléchargements';
  }

  async function choisirDossierSauv() {
    const ok = await dialogue({
      titre: 'Dossier des sauvegardes',
      message: "Choisissez le dossier de l'application, celui qui contient index.html.\nLes sauvegardes iront dans son sous-dossier « save » (créé s'il n'existe pas) ; seules les " + RDJ.dossierSauv.GARDER + ' dernières sont gardées.',
      ok: 'Choisir le dossier',
    });
    if (!ok) return false;
    try { await RDJ.dossierSauv.choisir(); return true; } catch (e) {
      notice("Aucun dossier choisi : rien n'a été sauvegardé.", 'alerte');
      return false;
    }
  }

  /* ---------- Buffet PDJ : éditeur ----------
     etat.buffet = { elements } quand le croquis a été modifié (null = croquis d'origine).
     buf : état de l'éditeur pendant la session (mode, sélection, aimant, historique pour Annuler / Rétablir). */
  // aimant : pas d'alignement en cm (0 = libre, au demi-centimètre), retenu sur ce poste
  let aimantGarde = 5;
  try { const a = parseInt(localStorage.getItem('rdj.aimant'), 10); if ([0, 1, 5, 10].includes(a)) aimantGarde = a; } catch (e) { /* sans importance */ }
  const buf = { edition: false, sel: null, aimant: aimantGarde, passe: [], futur: [], glisse: null };
  const buffetElements = () => (etat.buffet && etat.buffet.elements) || RDJ.buffetParDefaut();
  const aimanter = (v) => (buf.aimant ? Math.round(v / buf.aimant) * buf.aimant : Math.round(v * 2) / 2);
  /** Enregistre une nouvelle version des éléments (l'ancienne va dans l'historique d'Annuler). */
  function buffetChanger(nouveaux, avant) {
    buf.passe.push(JSON.stringify(avant || buffetElements()));
    if (buf.passe.length > 80) buf.passe.shift();
    buf.futur = [];
    etat.buffet = { elements: nouveaux };
    enregistrer();
  }
  /** Modifie l'élément sélectionné (copie de la liste), puis réaffiche. */
  function buffetModifierSel(f) {
    const els = buffetElements().map((e) => ({ ...e }));
    const e = els.find((x) => x.id === buf.sel);
    if (!e) return;
    f(e);
    buffetChanger(els);
    afficher();
  }
  /** Dessin seul (pendant un glissement : pas de réaffichage complet). */
  function buffetRedessiner(els) {
    const t = $('#buffet-toile');
    if (t) t.innerHTML = RDJ.svgBuffet(els, { edition: true, sel: buf.sel });
  }
  // coordonnées de la souris dans le repère du dessin (cm)
  function pointBuffet(ev) {
    const svg = $('#buffet-toile svg');
    if (!svg) return null;
    const p = svg.createSVGPoint();
    p.x = ev.clientX; p.y = ev.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  // le dessin occupe x 26 → 428 (la légende est à droite) et y 42 → 284 (les familles sont en dessous)
  const ZONE_DESSIN = { x0: 26, x1: 428, y0: 42, y1: 284 };
  const borner = (e) => {
    e.x = Math.max(ZONE_DESSIN.x0, Math.min(ZONE_DESSIN.x1 - e.w, e.x));
    e.y = Math.max(ZONE_DESSIN.y0, Math.min(ZONE_DESSIN.y1 - e.h, e.y));
  };
  document.addEventListener('pointerdown', (ev) => {
    if (!buf.edition) return;
    const toile = ev.target.closest && ev.target.closest('#buffet-toile');
    if (!toile) return;
    const poignee = ev.target.closest('[data-poignee]');
    const g = ev.target.closest('[data-el]');
    const id = poignee ? poignee.dataset.poignee : g ? g.dataset.el : null;
    if (!id) { if (buf.sel) { buf.sel = null; afficher(); } return; }
    const els = buffetElements().map((e) => ({ ...e }));
    const e = els.find((x) => x.id === id);
    if (!e) return;
    ev.preventDefault();
    const changeSel = buf.sel !== id;
    buf.sel = id;
    const p = pointBuffet(ev);
    if (!p || (e.v && !poignee)) { if (changeSel) afficher(); return; }
    buf.glisse = { id, mode: poignee ? 'taille' : 'deplacer', x0: p.x, y0: p.y, orig: { ...e }, els, avant: JSON.stringify(buffetElements()), bouge: false, changeSel };
    try { toile.setPointerCapture(ev.pointerId); } catch (err) { /* sans importance */ }
    buffetRedessiner(els);
  });
  document.addEventListener('pointermove', (ev) => {
    const gl = buf.glisse;
    if (!gl) return;
    const p = pointBuffet(ev);
    if (!p) return;
    const dx = p.x - gl.x0, dy = p.y - gl.y0;
    if (!gl.bouge && Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    gl.bouge = true;
    const e = gl.els.find((x) => x.id === gl.id);
    if (gl.mode === 'deplacer') {
      e.x = aimanter(gl.orig.x + dx); e.y = aimanter(gl.orig.y + dy);
      borner(e);
    } else {
      e.w = Math.max(4, aimanter(gl.orig.w + dx));
      e.h = e.t === 'rond' ? e.w : Math.max(4, aimanter(gl.orig.h + dy));
      e.w = Math.min(e.w, ZONE_DESSIN.x1 - e.x); e.h = Math.min(e.h, ZONE_DESSIN.y1 - e.y);
    }
    buffetRedessiner(gl.els);
  });
  document.addEventListener('pointerup', () => {
    const gl = buf.glisse;
    if (!gl) return;
    buf.glisse = null;
    if (gl.bouge) buffetChanger(gl.els, JSON.parse(gl.avant));
    if (gl.bouge || gl.changeSel) afficher();
  });
  // panneau de l'élément : champs data-buf (nom, numéro, forme, zone, taille, texte, sens, figé)
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!t.dataset || !t.dataset.buf || !buf.edition) return;
    const cle = t.dataset.buf;
    buffetModifierSel((e) => {
      if (cle === 'v') e.v = t.checked;
      else if (cle === 'n') { const n = parseInt(t.value, 10); e.n = n > 0 ? n : null; }
      else if (cle === 'w' || cle === 'h') {
        const v = Math.max(4, Math.min(400, parseFloat(String(t.value).replace(',', '.')) || e[cle]));
        e[cle] = v;
        if (e.t === 'rond') { e.w = v; e.h = v; }
        borner(e);
      } else if (cle === 'rot') e.rot = parseInt(t.value, 10) || 0;
      else if (cle === 't') { e.t = t.value; if (e.t === 'rond') { const d = Math.min(e.w, e.h); e.w = d; e.h = d; } }
      else e[cle] = t.value;
    });
  });
  // clavier en mode modification : flèches (1 cm, Maj : 5 cm), Suppr, Ctrl+Z / Ctrl+Maj+Z, Échap
  document.addEventListener('keydown', (ev) => {
    if (!buf.edition || vue !== 'pdj' || /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) || $('#dialogue').open) return;
    const ctrl = ev.ctrlKey || ev.metaKey;
    if (ctrl && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return ACTIONS[ev.shiftKey ? 'buf-retablir' : 'buf-annuler'](); }
    if (ctrl && ev.key.toLowerCase() === 'y') { ev.preventDefault(); return ACTIONS['buf-retablir'](); }
    if (!buf.sel) return;
    if (ev.key === 'Escape') { buf.sel = null; return afficher(); }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); return ACTIONS['buf-supprimer'](); }
    const fl = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!fl) return;
    ev.preventDefault();
    const pas = ev.shiftKey ? 5 : 1;
    buffetModifierSel((e) => { e.x += fl[0] * pas; e.y += fl[1] * pas; borner(e); });
  });

  /** Produits de la feuille Commande (copie modifiable) : liste enregistrée, sinon celle du buffet. */
  const listeCommande = () => ((etat.commande && etat.commande.produits) || RDJ.commandeParDefaut()).map((p) => ({ ...p }));

  /* ---------- Mise à jour depuis GitHub ----------
     Pastille « 3.30 disponible » dans la barre du haut (tous les onglets) ; un clic ouvre la carte
     « Nouvelle version » en haut de l'accueil ; « Installer » ouvre la fenêtre d'installation guidée.
     maj : null, { etat: 'verif' } pendant la recherche, ou { etat: 'dispo', version, nouveautes, ouvert } */
  let maj = null;
  // Historique : périodes comparées (null = par défaut), gardées pendant la session
  let histoComp = null;
  /* Historique : sous-onglet ('ensemble', 'calendrier', 'comparer', 'nuits') et période de la vue d'ensemble
     ('7', '30', '90', 'tout'), retenus pendant la session ; mois du calendrier (« AAAA-MM ») et nuit choisie
     (null = mois et nuit de la dernière nuit enregistrée). */
  const lireSession = (cle, def) => { try { return sessionStorage.getItem(cle) || def; } catch (e) { return def; } };
  const ecrireSession = (cle, v) => { try { sessionStorage.setItem(cle, v); } catch (e) { /* sans importance */ } };
  let histoSous = lireSession('rdj.histoSous', 'ensemble');
  let histoPeriode = lireSession('rdj.histoPeriode', '30');
  let histoMois = null, histoNuit = null;

  /** Pastille de la barre du haut : visible tant qu'une nouvelle version attend d'être installée. */
  /** Bouton de la barre du haut : « Mettre à jour » (chercher), « Recherche… », ou « 3.45 disponible » (voir et installer). */
  function majPastille() {
    const p = $('#pastille-maj');
    if (!p) return;
    p.hidden = !RDJ.maj.possible();
    const dispo = !!(maj && maj.etat === 'dispo');
    const cherche = !!(maj && maj.etat === 'verif');
    p.classList.toggle('neutre', !dispo);
    p.classList.toggle('vue', dispo && !!maj.ouvert);
    p.disabled = cherche;
    p.dataset.action = dispo ? 'maj-ouvrir' : 'maj-verifier';
    p.querySelector('span').textContent = dispo ? maj.version + ' disponible' : cherche ? 'Recherche…' : 'Mettre à jour';
    p.title = dispo ? 'Nouvelle version ' + maj.version + ' : voir les nouveautés et installer'
      : 'Version ' + RDJ.VERSION + ' installée : chercher sur GitHub si une nouvelle version existe (Internet nécessaire)';
  }

  async function majVerifier(silencieux) {
    if (!silencieux) { maj = { etat: 'verif' }; majPastille(); if (vue === 'accueil') afficher(); }
    try {
      const r = await RDJ.maj.verifier();
      try { localStorage.setItem('rapportDuJour.majVerifiee', new Date().toISOString()); } catch (e) { /* sans importance */ }
      if (r.nouveautes.length) {
        // recherche à la main : la carte s'ouvre ; vérification automatique : seulement la pastille
        maj = { etat: 'dispo', version: r.version, nouveautes: r.nouveautes, ref: r.ref, ouvert: !silencieux };
      } else {
        maj = null;
        if (!silencieux) notice("L'application est à jour (version " + RDJ.VERSION + ').', 'ok');
      }
    } catch (e) {
      maj = null;
      if (!silencieux) notice(e.message, 'erreur');
    }
    majPastille();
    if (vue === 'accueil') afficher();
  }

  /* Fenêtre d'installation guidée : étapes cochées une à une et barre de progression. */
  const ETAPES_MAJ = [
    ['sauvegarde', 'Sauvegarde des données'],
    ['telechargement', 'Téléchargement de la nouvelle version'],
    ['copie', 'Copie de la version actuelle'],
    ['installation', 'Installation et redémarrage'],
  ];
  function fenetreMaj(version, phase, i, n, erreur) {
    const d = $('#maj-fenetre');
    const esc = RDJ.vues.esc;
    const rang = ETAPES_MAJ.findIndex(([p]) => p === phase);
    // progression : chaque étape compte pour un quart, au prorata des fichiers traités
    const pct = Math.round(((rang + (n ? i / n : 0)) / ETAPES_MAJ.length) * 100);
    d.innerHTML = `
      <div class="mf">
        <h2>Installation de la version ${esc(version)}</h2>
        <ol class="mf-etapes">${ETAPES_MAJ.map(([p, lib], k) => {
          const etat = k < rang ? 'faite' : k === rang ? (erreur ? 'erreur' : 'encours') : 'attente';
          const detail = k === rang && n && !erreur ? ` · ${Math.min(i + 1, n)} / ${n} fichiers` : '';
          return `<li class="${etat}"><i aria-hidden="true"></i>${esc(lib)}${detail}</li>`;
        }).join('')}</ol>
        ${erreur
          ? `<p class="mf-erreur">${esc(erreur)}</p><p class="mf-note">${phase === 'installation'
              ? "Installation incomplète : rechargez l'application, puis, si elle ne s'ouvre plus correctement, « Revenir à la version précédente » (pied de page de l'accueil)."
              : "Aucun fichier de l'application n'a été remplacé : elle reste utilisable telle quelle."}</p>
             <div class="boutons"><button class="btn primaire" data-action="maj-fenetre-fermer">Fermer</button></div>`
          : `<div class="mf-barre"><div style="width:${pct}%"></div></div>
             <p class="mf-note">Ne fermez pas l'application pendant l'installation.</p>`}
      </div>`;
    if (!d.open) d.showModal();
  }

  /** Dossier de l'appli pour la mise à jour : celui des sauvegardes, s'il contient index.html ; sinon on le redemande. */
  async function majRacine() {
    let h = await RDJ.maj.racineAppli();
    if (h) return h;
    const ok = await dialogue({
      titre: "Dossier de l'application",
      message: "Pour se mettre à jour, l'application doit pouvoir écrire dans son dossier.\nChoisissez le dossier qui contient index.html (les sauvegardes iront dans son sous-dossier « save »).",
      ok: 'Choisir le dossier',
    });
    if (!ok) return null;
    try { await RDJ.dossierSauv.choisir(); } catch (e) {
      if (e && e.name !== 'AbortError') notice('Choix du dossier impossible : ' + e.message, 'erreur');
      return null;
    }
    h = await RDJ.maj.racineAppli();
    if (!h) notice("Ce dossier ne contient pas index.html : choisissez le dossier de l'application.", 'erreur');
    return h;
  }

  /** Vérification automatique à l'ouverture, au plus une fois par jour ; sans Internet, rien n'est signalé. */
  /** Vérification automatique : à l'ouverture puis toutes les heures, au plus une fois par heure
      (une version envoyée dans la journée est annoncée sans attendre le lendemain). Sans Internet, rien. */
  function majAuto() {
    if (!RDJ.maj.possible() || !navigator.onLine || (maj && maj.etat === 'dispo')) return;
    let deja = 0;
    try { deja = Date.parse(localStorage.getItem('rapportDuJour.majVerifiee')) || 0; } catch (e) { /* sans importance */ }
    if (Date.now() - deja > 55 * 60 * 1000) majVerifier(true);
  }

  let minuterie = null;
  function notice(texte, type) {
    const n = $('#notice');
    n.className = 'notice ' + (type || 'info');
    n.innerHTML = RDJ.vues.esc(texte).replace(/\n/g, '<br>') + '<button class="fermer" aria-label="Fermer">×</button>';
    n.hidden = false;
    clearTimeout(minuterie);
    // les messages (dont le bilan d'import) s'effacent après 5 s ; les erreurs restent jusqu'au clic sur ×
    if (type !== 'erreur') minuterie = setTimeout(() => { n.hidden = true; }, 5000);
  }

  /* ---------- Boîte de dialogue ----------
     Remplace confirm() / prompt(), bloqués dans certains navigateurs (ils répondent « non »
     sans rien afficher). Renvoie true/false, ou le texte saisi / null si opts.saisie. */
  function dialogue(opts) {
    return new Promise((resolve) => {
      const d = $('#dialogue');
      const esc = RDJ.vues.esc;
      d.innerHTML = `
        <form method="dialog">
          <h2>${esc(opts.titre)}</h2>
          <p>${esc(opts.message || '').replace(/\n/g, '<br>')}</p>
          ${opts.saisie !== undefined ? `<input type="${opts.type || 'text'}" value="${esc(opts.saisie)}" ${opts.type === 'number' ? 'min="1" max="50"' : ''} autocomplete="off">` : ''}
          <div class="boutons">
            ${opts.info ? '' : `<button value="non" class="btn">${esc(opts.annuler || 'Annuler')}</button>`}
            <button value="oui" class="btn ${opts.danger ? 'danger-plein' : 'primaire'}">${esc(opts.ok || 'Confirmer')}</button>
          </div>
        </form>`;
      const champ = d.querySelector('input');
      if (champ) {
        champ.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); d.close('oui'); }
        });
      }
      d.returnValue = '';
      d.addEventListener('close', () => {
        const oui = d.returnValue === 'oui';
        resolve(champ ? (oui ? champ.value : null) : oui);
      }, { once: true });
      d.showModal();
      (champ || d.querySelector('button[value=oui]')).focus();
      if (champ) champ.select();
    });
  }

  /* ---------- Import ---------- */

  /** Fin d'un import : message et onglet, ou bilan seul quand plusieurs fichiers sont importés ensemble. */
  function finImport(bilan, niveau, vue, silencieux) {
    if (silencieux) return { bilan, niveau };
    return sauvegardeApresImport().then((ou) => {
      aller(vue);
      notice(bilan + (ou ? '\nSauvegarde automatique : ' + ou + '.' : ''), niveau);
      return true;
    });
  }

  /** Sauvegarde automatique après chaque import, dans le dossier « save » de l'appli quand il a été choisi
      (Chrome / Edge) et que le navigateur y donne accès. Jamais de téléchargement : sans dossier, rien n'est fait.
      Renvoie le chemin écrit, ou null. */
  async function sauvegardeApresImport() {
    if (!RDJ.dossierSauv.possible || !RDJ.dossierSauv.nom) return null;
    let ou = null;
    try { ou = await RDJ.dossierSauv.ecrire(etat, null, true); } catch (e) { ou = null; }
    // l'accès au dossier vient d'être donné : enregistrer() met aussi à jour le fichier commun de l'autre poste
    if (ou) { etat.derniereSauvegarde = RDJ.maintenantLocal(); enregistrer(); }
    return ou;
  }

  /** opts.lignes : fichier déjà lu ; opts.silencieux : renvoie { bilan, niveau } sans message (import groupé). */
  async function importer(fichier, opts) {
    const silencieux = !!(opts && opts.silencieux);
    let lignes = opts && opts.lignes;
    if (!lignes) {
      try {
        lignes = await RDJ.lireFichierTableur(fichier);
      } catch (err) {
        notice('Import impossible : ' + err.message, 'erreur');
        return false;
      }
    }
    const lu = RDJ.lireExport(lignes);
    // pas le rapport clients présents mais un rapport des soldes ou de maintenance (glisser-déposer) : on l'importe comme tel
    if (lu.manquants.length && RDJ.lireSoldes(lignes).lignes) return enregistrerSoldes(fichier, RDJ.lireSoldes(lignes), silencieux);
    if (lu.manquants.length && RDJ.lireArrivees(lignes).lignes) return enregistrerArrivees(fichier, RDJ.lireArrivees(lignes, config().typesChambre), silencieux);
    if (lu.manquants.length && RDJ.lireMaintenance(lignes, contexte().nuit, true).lignes) {
      return enregistrerMaintenance(fichier, RDJ.lireMaintenance(lignes, contexte().nuit, true), silencieux);
    }
    if (lu.manquants.length) {
      notice('Ce fichier ne ressemble pas au rapport du jour.\nColonnes introuvables : ' + lu.manquants.join(', '), 'erreur');
      return false;
    }

    etat.import = { fichier: fichier.name, importeLe: RDJ.maintenantLocal(), reservations: lu.reservations };
    etat.dateRapportManuelle = null;
    etat.pdj.nombre = null;
    const nuit = RDJ.dateRapportAuto(lu.reservations);

    // départs / maintenance importés juste avant (dans le désordre) : rattachés à cette nuit
    const maintenant = RDJ.maintenantLocal();
    const rattaches = [];
    for (const [cle, nom] of [['soldes', 'rapport des départs'], ['maintenance', 'rapport de maintenance']]) {
      const r = RDJ.rattacherNuit(etat[cle], nuit, maintenant);
      if (r !== etat[cle]) { etat[cle] = r; rattaches.push(nom); }
    }

    // modifications, ajouts et corrections : gardés si l'on réimporte la même nuit, oubliés sinon ;
    // une chambre ajoutée à la main qui arrive dans l'import est remplacée par celle de l'import
    let ajoutsRetires = [];
    if (etat.modifs.nuit === nuit) {
      const aj = RDJ.nettoyerAjouts(lu.reservations, etat.modifs.ajouts);
      ajoutsRetires = aj.retires.map((a) => a.chambre);
      etat.modifs.ajouts = aj.gardes;
      const base = RDJ.avecAjouts(lu.reservations, aj.gardes, nuit);
      etat.modifs.liste = RDJ.nettoyerModifs(base, etat.modifs.liste, nuit);
    } else etat.modifs = { nuit, liste: [], ajouts: [] };
    if (etat.fdc.nuit !== nuit) etat.fdc = { nuit, corrections: {}, nv: {} };
    if (etat.pdj.nuit !== nuit) { etat.pdj.nuit = nuit; etat.pdj.complements = {}; }

    const ctx = contexte();
    etat.recap = RDJ.majRecap(etat.recap, RDJ.ligneRecap(nuit, ctx.chiffres, ctx.parType));
    enregistrer();

    let bilan = lu.reservations.length + ' chambres importées (nuit du ' + RDJ.dateFr(nuit) + ').\n' +
      'Feuille de chambre : ' + ctx.compteursFdc.B + ' B et ' + ctx.compteursFdc.R + ' R.  Nuit enregistrée dans l\'historique.';
    if (lu.ignorees) bilan += '\nAttention : ' + lu.ignorees + ' lignes au-delà de 300 ont été ignorées.';
    if (ctx.horsPlan.length) bilan += '\nChambres absentes de la feuille de chambre : ' + ctx.horsPlan.join(', ');
    if (ajoutsRetires.length) bilan += '\nChambres ajoutées à la main désormais dans l\'import (ajout retiré) : ' + ajoutsRetires.join(', ');
    if (ctx.ajouts.length) bilan += '\nChambres ajoutées à la main conservées : ' + ctx.ajouts.map((a) => a.chambre).join(', ');
    if (rattaches.length) {
      const s = rattaches.length > 1 ? 's' : '';
      bilan += '\n' + maj1(rattaches.join(' et ')) + ' importé' + s + ' juste avant : rattaché' + s + ' à cette nuit.';
    }
    return finImport(bilan, ctx.horsPlan.length || lu.ignorees || ajoutsRetires.length ? 'alerte' : 'ok', 'rapport', silencieux);
  }
  const maj1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** Plusieurs fichiers d'un coup (glisser-déposer ou bouton Importer) : chacun est reconnu puis importé
      dans l'ordre rapport clients -> départs -> maintenance (la nuit vient du rapport clients), avec un seul message. */
  const NOMS_RAPPORTS = { clients: 'rapport clients présents', departs: 'rapport des départs', maintenance: 'rapport de maintenance', arrivees: 'rapport des arrivées' };
  async function importerPlusieurs(fichiers) {
    fichiers = Array.from(fichiers || []);
    if (fichiers.length <= 1) return fichiers.length ? importer(fichiers[0]) : false;
    const lus = [], refuses = [];
    for (const f of fichiers) {
      try {
        const lignes = await RDJ.lireFichierTableur(f);
        const type = RDJ.typeRapport(lignes);
        if (!type) refuses.push(f.name + ' (pas un rapport reconnu)');
        else if (lus.some((l) => l.type === type)) refuses.push(f.name + ' (deuxième ' + NOMS_RAPPORTS[type] + ')');
        else lus.push({ f, lignes, type });
      } catch (err) {
        refuses.push(f.name + ' (' + err.message + ')');
      }
    }
    lus.sort((a, b) => RDJ.ORDRE_RAPPORTS.indexOf(a.type) - RDJ.ORDRE_RAPPORTS.indexOf(b.type));
    const bilans = [];
    let niveau = refuses.length ? 'alerte' : 'ok';
    for (const l of lus) {
      const r = l.type === 'clients' ? await importer(l.f, { lignes: l.lignes, silencieux: true })
        : l.type === 'departs' ? enregistrerSoldes(l.f, RDJ.lireSoldes(l.lignes), true)
          : l.type === 'arrivees' ? enregistrerArrivees(l.f, RDJ.lireArrivees(l.lignes, config().typesChambre), true)
            : enregistrerMaintenance(l.f, RDJ.lireMaintenance(l.lignes, contexte().nuit, true), true);
      bilans.push(r.bilan);
      if (r.niveau !== 'ok' && niveau !== 'erreur') niveau = r.niveau;
    }
    if (refuses.length) bilans.push('Non importé : ' + refuses.join(', ') + '.');
    const ou = lus.length ? await sauvegardeApresImport() : null;
    if (ou) bilans.push('Sauvegarde automatique : ' + ou + '.');
    aller('rapport');
    notice(lus.length + ' fichier(s) importé(s) sur ' + fichiers.length + ', dans l\'ordre : ' +
      lus.map((l) => NOMS_RAPPORTS[l.type]).join(', ') + '.\n\n' + bilans.join('\n\n'), lus.length ? niveau : 'erreur');
    return lus.length > 0;
  }
  RDJ.importerFichiers = importerPlusieurs; // utilisé par les tests
  RDJ.importerFichier = importer; // utilisé par les tests

  /* ---------- Import du rapport des soldes (montant dû des départs) ---------- */

  async function importerSoldes(fichier) {
    let lignes;
    try {
      lignes = await RDJ.lireFichierTableur(fichier);
    } catch (err) {
      notice('Import impossible : ' + err.message, 'erreur');
      return false;
    }
    const s = RDJ.lireSoldes(lignes);
    if (!s.lignes) {
      notice("Ce fichier ne ressemble pas au rapport des départs.\nIl faut une colonne de montant (Solde, Montant dû, Reste à payer, Balance…) et une colonne Chambre ou Réservation.", 'erreur');
      return false;
    }
    return enregistrerSoldes(fichier, s);
  }
  RDJ.importerSoldes = importerSoldes; // utilisé par les tests

  function enregistrerSoldes(fichier, s, silencieux) {
    const nuit = contexte().nuit;
    etat.soldes = { fichier: fichier.name, importeLe: RDJ.maintenantLocal(), nuit, chambres: s.chambres, resas: s.resas };
    enregistrer();
    const ctx = contexte();
    const avecMontant = ctx.chiffres.aEncaisser.filter((e) => e.montant !== null).length;
    return finImport('Rapport des départs importé : ' + s.lignes + ' ligne(s) de montant dû (' + fichier.name + ').\n' +
      (ctx.raw.length
        ? avecMontant + ' / ' + ctx.chiffres.aEncaisser.length + ' départ(s) non payé(s) ont maintenant leur montant dû' +
          (ctx.chiffres.totalDu !== null ? ' · total dû ' + RDJ.formatMontant(ctx.chiffres.totalDu) : '') + '.'
        : "Importez aussi le rapport clients présents pour voir les montants sur le rapport."),
      ctx.raw.length && avecMontant < ctx.chiffres.aEncaisser.length ? 'alerte' : 'ok', 'rapport', silencieux);
  }

  /* ---------- Import du rapport de maintenance (chambres bloquées, facultatif) ----------
     Les chambres bloquées passent en HS sur la feuille de chambre et le plan, pour la nuit en cours. */

  async function importerMaintenance(fichier) {
    let lignes;
    try {
      lignes = await RDJ.lireFichierTableur(fichier);
    } catch (err) {
      notice('Import impossible : ' + err.message, 'erreur');
      return false;
    }
    const m = RDJ.lireMaintenance(lignes, contexte().nuit, false);
    if (!m.lignes) {
      notice("Ce fichier ne ressemble pas au rapport de maintenance.\nIl faut une colonne Chambre (avec, si possible, le motif et les dates du blocage).", 'erreur');
      return false;
    }
    return enregistrerMaintenance(fichier, m);
  }
  RDJ.importerMaintenance = importerMaintenance; // utilisé par les tests

  function enregistrerMaintenance(fichier, m, silencieux) {
    const nuit = contexte().nuit;
    etat.maintenance = { fichier: fichier.name, importeLe: RDJ.maintenantLocal(), nuit, chambres: m.chambres };
    enregistrer();
    const ctx = contexte();
    const nos = Object.keys(m.chambres).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const horsPlan = nos.filter((k) => !(k in ctx.etatsFdc));
    const occupees = nos.filter((k) => ctx.etatsFdc[k] && ctx.etatsFdc[k].base !== 'HS');
    const hs = nos.filter((k) => ctx.etatsFdc[k] && ctx.etatsFdc[k].base === 'HS');
    let bilan = 'Rapport de maintenance importé (' + fichier.name + ').\n' +
      (hs.length ? hs.length + ' chambre(s) bloquée(s), hors service sur la feuille de chambre et le plan : ' + hs.join(', ') + '.' : 'Aucune chambre bloquée pour cette nuit.');
    if (occupees.length) bilan += '\nBloquées mais occupées d\'après le rapport clients présents (laissées telles quelles) : ' + occupees.join(', ');
    if (horsPlan.length) bilan += '\nChambres inconnues du plan : ' + horsPlan.join(', ');
    if (m.terminees.length) bilan += '\nBlocage déjà terminé (ignorées) : ' + m.terminees.join(', ');
    return finImport(bilan, occupees.length || horsPlan.length ? 'alerte' : 'ok', 'plan', silencieux);
  }

  /* ---------- Import du rapport des arrivées (facultatif) ----------
     Nombre d'arrivées par type de chambre, affiché sur l'accueil avec les chambres disponibles de chaque type. */

  async function importerArrivees(fichier) {
    let lignes;
    try {
      lignes = await RDJ.lireFichierTableur(fichier);
    } catch (err) {
      notice('Import impossible : ' + err.message, 'erreur');
      return false;
    }
    const a = RDJ.lireArrivees(lignes, config().typesChambre);
    if (!a.lignes) {
      notice("Ce fichier ne ressemble pas au rapport des arrivées.\nIl faut une colonne Arrivée (date) et une colonne Description ou Type de chambre.", 'erreur');
      return false;
    }
    return enregistrerArrivees(fichier, a);
  }
  RDJ.importerArrivees = importerArrivees; // utilisé par les tests

  function enregistrerArrivees(fichier, a, silencieux) {
    etat.arrivees = { fichier: fichier.name, importeLe: RDJ.maintenantLocal(), date: a.date, total: a.total, parType: a.parType, autres: a.autres };
    enregistrer();
    const types = config().typesChambre;
    const detail = [...types.filter((t) => a.parType[t.code]).map((t) => t.code + ' ' + a.parType[t.code]),
      ...Object.keys(a.autres).map((d) => d + ' ' + a.autres[d])].join(' · ');
    const inconnus = Object.keys(a.autres).length;
    return finImport('Rapport des arrivées importé (' + fichier.name + ') : ' + a.total + ' arrivée(s) le ' + RDJ.dateFr(a.date) +
      (detail ? ' — ' + detail : '') + '.' + (inconnus ? '\nType non reconnu pour : ' + Object.keys(a.autres).join(', ') : ''),
      inconnus ? 'alerte' : 'ok', 'accueil', silencieux);
  }

  /* ---------- Modifications du rapport (double-clic) ---------- */

  async function modifierRapport(col, chambre) {
    const ctx = contexte();
    const nuit = ctx.nuit;
    // chambre ajoutée à la main : on rouvre sa fiche (les cases se changent dans la fiche)
    if (ctx.ajouts.some((a) => a.chambre === chambre)) return editerAjout(chambre);
    const raw = ctx.raw.find((r) => r.chambre === chambre);
    const eff = ctx.eff.find((r) => r.chambre === chambre);
    if (!raw) return;
    if (etat.modifs.nuit !== nuit) etat.modifs = { nuit, liste: [], ajouts: [] };
    const liste = etat.modifs.liste;
    const trouver = (types) => liste.findIndex((m) => m.chambre === chambre && types.includes(m.type));

    // numéro de chambre : passer la chambre en no show (avec confirmation), ou la remettre
    if (col === 'noshow') {
      const i = trouver(['NOSHOW']);
      if (i >= 0) {
        liste.splice(i, 1);
        notice('Chambre ' + chambre + ' remise : elle compte de nouveau.', 'ok');
      } else {
        const ok = await dialogue({
          titre: 'No show · chambre ' + chambre,
          message: 'Annuler la chambre ' + chambre + (raw.nomClient ? ' (' + raw.nomClient + ')' : '') + ' : le client n\'est pas venu.\n' +
            'Elle restera barrée dans le rapport, mais ne comptera plus (chiffres, feuille de chambre, PDJ, historique).\nDouble-cliquez de nouveau sur le numéro pour l\'annuler.',
          ok: 'Passer en no show', danger: true,
        });
        if (!ok) return;
        if (trouver(['NOSHOW']) < 0) liste.push({ chambre, type: 'NOSHOW' });  // jamais deux fois la même chambre
        notice('Chambre ' + chambre + ' passée en no show.', 'ok');
      }
      return apresModifRapport();
    }
    if (!eff) return notice('La chambre ' + chambre + ' est en no show : double-cliquez sur son numéro pour la remettre avant de la modifier.', 'alerte');

    if (col === 'paye') {
      const i = trouver(['PAYE']);
      if (i >= 0) liste.splice(i, 1);
      else if (RDJ.modifUtile(raw, 'PAYE', nuit)) liste.push({ chambre, type: 'PAYE' });
      else return notice('La chambre ' + chambre + " est déjà payée dans l'import.");
    } else if (col === 'pdj') {
      if (RDJ.avecPdj(eff.mealPlan)) {
        return notice(trouver(['PDJ']) >= 0
          ? 'Le petit déjeuner de la chambre ' + chambre + " a été ajouté à la main : utilisez « Annuler les modifications du jour » pour le retirer."
          : 'Le petit déjeuner est déjà inclus pour la chambre ' + chambre + ' : il ne peut pas être retiré.');
      }
      liste.push({ chambre, type: 'PDJ' });
    } else if (col === 'demain') {
      const i = trouver(['RECOUCHE', 'DEPART']);
      if (i >= 0) liste.splice(i, 1);
      else if (raw.depart) liste.push({ chambre, type: RDJ.modifUtile(raw, 'RECOUCHE', nuit) ? 'RECOUCHE' : 'DEPART' });
    }
    apresModifRapport();
  }

  /* ---------- Chambres ajoutées à la main ---------- */

  /** Fiche d'ajout / modification. Renvoie la saisie, 'retirer', ou null (annulé). */
  function ficheAjout(ctx, ajout) {
    return new Promise((resolve) => {
      const esc = RDJ.vues.esc;
      const d = $('#dialogue');
      const a = ajout || { chambre: '', nom: '', nbClients: 1, depart: RDJ.jours(ctx.nuit, 1), pdj: false, paye: false, montantDu: null };
      const choix = ajout ? [ajout.chambre, ...ctx.chambresLibres].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true })) : ctx.chambresLibres;
      d.innerHTML = `
        <form method="dialog" class="fiche-ajout">
          <h2>${ajout ? 'Chambre ajoutée ' + esc(ajout.chambre) : 'Ajouter une chambre'}</h2>
          <p>Nuit du ${esc(RDJ.dateFr(ctx.nuit))} au ${esc(RDJ.dateFr(RDJ.jours(ctx.nuit, 1)))}. Comptée partout (rapport, feuille de chambre, PDJ, historique) jusqu'au prochain import qui la contient.</p>
          <div class="champs">
            <label>Chambre
              <select name="chambre" required>
                ${ajout ? '' : '<option value="">— choisir —</option>'}
                ${choix.map((c) => `<option ${c === a.chambre ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </label>
            <label>Personnes <input name="nbClients" type="number" min="1" max="20" value="${esc(a.nbClients)}" required></label>
            <label>Nom du client <input name="nom" type="text" value="${esc(a.nom)}" autocomplete="off"></label>
            <label>Source
              <select name="canal">
                ${ctx.cfg.sourcesReservation.map((s) => `<option value="${esc(s.motifs[0])}" ${RDJ.sourceReservation(a.canal || 'DIRECT').code === s.code ? 'selected' : ''}>${esc(s.nom)}</option>`).join('')}
              </select>
            </label>
            <label>Départ <input name="depart" type="date" min="${esc(RDJ.jours(ctx.nuit, 1))}" value="${esc(a.depart)}" required></label>
            <label>Montant dû <input name="montantDu" type="text" inputmode="decimal" placeholder="facultatif" value="${a.montantDu !== null && a.montantDu !== undefined ? esc(String(a.montantDu).replace('.', ',')) : ''}" autocomplete="off"></label>
            <label class="case"><input name="pdj" type="checkbox" ${a.pdj ? 'checked' : ''}> Petit déjeuner</label>
            <label class="case"><input name="paye" type="checkbox" ${a.paye ? 'checked' : ''}> Payée</label>
          </div>
          <p class="erreur-fiche" hidden></p>
          <div class="boutons">
            ${ajout ? '<button value="retirer" class="btn danger" formnovalidate style="margin-right:auto">Retirer la chambre</button>' : ''}
            <button value="non" class="btn" formnovalidate>Annuler</button>
            <button value="oui" class="btn primaire">${ajout ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </form>`;
      const f = d.querySelector('form');
      if (!choix.length && !ajout) {
        f.querySelector('.erreur-fiche').textContent = 'Toutes les chambres du plan sont déjà occupées.';
        f.querySelector('.erreur-fiche').hidden = false;
        f.querySelector('button[value=oui]').disabled = true;
      }
      d.returnValue = '';
      d.addEventListener('close', () => {
        const rep = d.returnValue;
        if (rep === 'retirer') return resolve('retirer');
        if (rep !== 'oui') return resolve(null);
        const v = (n) => f.elements[n].value;
        resolve({
          chambre: v('chambre'),
          nom: v('nom').trim(),
          canal: v('canal'),
          nbClients: Math.max(1, parseInt(v('nbClients'), 10) || 1),
          depart: /^\d{4}-\d{2}-\d{2}$/.test(v('depart')) && v('depart') > ctx.nuit ? v('depart') : RDJ.jours(ctx.nuit, 1),
          pdj: f.elements.pdj.checked,
          paye: f.elements.paye.checked,
          montantDu: RDJ.lireMontant(v('montantDu')),
        });
      }, { once: true });
      d.showModal();
      (ajout ? f.elements.nom : f.elements.chambre).focus();
    });
  }

  async function ajouterChambre() {
    const ctx = contexte();
    if (!ctx.raw.length) return notice("Importez d'abord le rapport du jour : les chambres s'ajoutent à l'import.", 'alerte');
    const saisie = await ficheAjout(ctx, null);
    if (!saisie || saisie === 'retirer' || !saisie.chambre) return;
    if (etat.modifs.nuit !== ctx.nuit) etat.modifs = { nuit: ctx.nuit, liste: [], ajouts: [] };
    etat.modifs.ajouts = [...(etat.modifs.ajouts || []).filter((a) => a.chambre !== saisie.chambre), saisie];
    apresModifRapport();
    notice('Chambre ' + saisie.chambre + ' ajoutée. Double-clic sur sa ligne pour la modifier ou la retirer.', 'ok');
  }

  async function editerAjout(chambre) {
    const ctx = contexte();
    const ajout = ctx.ajouts.find((a) => a.chambre === chambre);
    if (!ajout) return;
    const saisie = await ficheAjout(ctx, ajout);
    if (!saisie) return;
    const autres = (etat.modifs.ajouts || []).filter((a) => a.chambre !== chambre);
    if (saisie === 'retirer') {
      etat.modifs.ajouts = autres;
      notice('Chambre ' + chambre + ' retirée du rapport.', 'ok');
    } else {
      etat.modifs.ajouts = [...autres.filter((a) => a.chambre !== saisie.chambre), saisie];
    }
    apresModifRapport();
  }

  function apresModifRapport() {
    const ctx = contexte();
    if (ctx.raw.length) etat.recap = RDJ.majRecap(etat.recap, RDJ.ligneRecap(ctx.nuit, ctx.chiffres, ctx.parType));
    enregistrer();
    afficher();
  }

  /* ---------- Feuille femme de chambre (double-clic) ---------- */

  function modifierFdc(type, chambre) {
    const ctx = contexte();
    if (etat.fdc.nuit !== ctx.nuit) etat.fdc = { nuit: ctx.nuit, corrections: {}, nv: {} };
    if (type === 'nv') {
      if (etat.fdc.nv[chambre]) delete etat.fdc.nv[chambre];
      else etat.fdc.nv[chambre] = true;
    } else {
      const e = ctx.etatsFdc[chambre];
      if (!e) return;
      const corr = RDJ.correctionApres(RDJ.etatSuivant(e.etat), e.base);
      if (corr === null) delete etat.fdc.corrections[chambre];
      else etat.fdc.corrections[chambre] = corr;
    }
    enregistrer();
    afficher();
  }

  /* ---------- Plan de chambre (double-clic sur une chambre sans client) ----------
     libre -> sale -> hors service -> libre ; enregistré comme correction de la feuille de chambre
     (sale = B, hors service = HS), donc visible aussitôt sur la feuille. */
  function modifierPlan(chambre) {
    const ctx = contexte();
    const e = ctx.etatsFdc[chambre];
    if (!e) return;
    if (ctx.eff.some((r) => RDJ.normChambre(r.chambre) === chambre)) {
      return notice('La chambre ' + chambre + " est occupée : son statut suit l'import. Pour la corriger, double-cliquez sa case sur la feuille de chambre.");
    }
    if (etat.fdc.nuit !== ctx.nuit) etat.fdc = { nuit: ctx.nuit, corrections: {}, nv: {} };
    const corr = RDJ.correctionApres(RDJ.etatSuivantPlan(e.etat), e.base);
    if (corr === null) delete etat.fdc.corrections[chambre];
    else etat.fdc.corrections[chambre] = corr;
    enregistrer();
    afficher();
    const b = document.getElementById('infobulle');
    if (b) b.hidden = true;
  }

  /* ---------- Impression ---------- */

  function imprimer(feuilles) {
    $('#impression').innerHTML = feuilles.join('');
    window.print();
  }
  window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
  const repeter = (html, n) => Array.from({ length: n }, () => html);

  /* Recto verso (Réglages) : le navigateur ne choisit pas le recto verso, c'est l'imprimante.
     Quand elle imprime des deux côtés, chaque feuille de chambre doit rester seule sur sa feuille :
     elle commence sur un recto et son verso est une page blanche. Les autres feuilles se suivent. */
  const PAGE_BLANCHE = '<div class="feuille portrait page-blanche"></div>';
  function rectoSeul(feuilles, dejaImprimees) {
    const res = [];
    if ((dejaImprimees || 0) % 2 === 1) res.push(PAGE_BLANCHE); // commencer sur un recto
    feuilles.forEach((f, i) => { res.push(f); if (i < feuilles.length - 1) res.push(PAGE_BLANCHE); }); // pas de page blanche tout à la fin
    return res;
  }
  const rectoVerso = () => !!(etat.reglages && etat.reglages.rectoVerso);
  /** Exemplaires de la feuille de chambre, avec un verso blanc si l'imprimante est en recto verso. */
  const copiesFdc = (html, n) => (rectoVerso() ? rectoSeul(repeter(html, n)) : repeter(html, n));

  /* ---------- Aperçu avant impression ----------
     Montre la feuille telle qu'elle sortira (noir et blanc, A4), réduite pour tenir dans la fenêtre. */
  let apercuImprimer = null;

  function apercu(titre, feuille, copies, rectoSeulFdc) {
    const esc = RDJ.vues.esc;
    const paysage = feuille.includes('feuille paysage');
    const nbPages = feuille.split('class="feuille ').length - 1;  // le rapport en a deux
    const a = $('#apercu');
    a.innerHTML = `
      <div class="apercu-barre">
        <div class="apercu-titre">
          <b>Aperçu avant impression · ${esc(titre)}</b>
          <span>A4 ${paysage ? 'paysage' : 'portrait'} · noir et blanc${nbPages > 1 ? ' · ' + nbPages + ' pages' : ''} · ${copies} exemplaire${copies > 1 ? 's' : ''}${rectoSeulFdc && rectoVerso() ? ' · recto seul (verso blanc)' : ''}</span>
        </div>
        <div class="apercu-boutons">
          <button class="btn" data-action="apercu-fermer">Fermer</button>
          <button class="btn primaire" data-action="apercu-imprimer">Imprimer${copies > 1 ? ' (' + copies + ' ex.)' : ''}</button>
        </div>
      </div>
      <div class="apercu-zone"><div class="apercu-page nb">${feuille}</div></div>`;
    apercuImprimer = () => imprimer(rectoSeulFdc ? copiesFdc(feuille, copies) : repeter(feuille, copies));
    a.hidden = false;
    document.body.classList.add('apercu-ouvert');
    ajusterApercu();
    a.querySelector('[data-action=apercu-imprimer]').focus();
  }

  function ajusterApercu() {
    const a = $('#apercu');
    if (a.hidden) return;
    const zone = a.querySelector('.apercu-zone');
    const page = a.querySelector('.apercu-page');
    const f = page.querySelector('.feuille');
    page.style.zoom = 1;
    const echelle = Math.min((zone.clientWidth - 48) / f.offsetWidth, (zone.clientHeight - 48) / f.offsetHeight, 1);
    page.style.zoom = Math.max(0.2, echelle).toFixed(3);
  }

  function fermerApercu() {
    $('#apercu').hidden = true;
    $('#apercu').innerHTML = '';
    apercuImprimer = null;
    document.body.classList.remove('apercu-ouvert');
  }

  window.addEventListener('resize', ajusterApercu);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('#apercu').hidden) fermerApercu(); });

  /* ---------- Actions des boutons ---------- */

  const ACTIONS = {
    'zoom-largeur': () => choisirAffichage('largeur'),
    'zoom-moins': () => pasZoom(-1),
    'zoom-plus': () => pasZoom(1),
    // zone de dépôt de l'accueil : un ou plusieurs rapports, reconnus tout seuls
    importer: () => $('#fichier-import').click(),
    'ajouter-chambre': ajouterChambre,
    'types-depuis-import': () => {
      const ctx = contexte();
      const ajouts = RDJ.completerTypes(ctx.cfg.types, ctx.raw, ctx.cfg.typesChambre);
      const n = Object.keys(ajouts).length;
      if (!n) return notice("Aucune chambre à compléter : elles ont déjà un type, ou la catégorie de l'export ne l'indique pas.");
      etat.reglages.typesChambres = { ...(etat.reglages.typesChambres || {}), ...ajouts };
      enregistrer();
      afficher();
      notice(n + ' chambre(s) complétée(s) depuis l\'import. Vérifiez et corrigez si besoin.', 'ok');
    },
    'date-auto': () => { etat.dateRapportManuelle = null; enregistrer(); afficher(); },
    'pdj-auto': () => { etat.pdj.nombre = null; enregistrer(); afficher(); },

    'imprimer-tout': () => {
      const ctx = contexte();
      const choix = ctx.cfg.impressionNuit;
      const fdc = choix.fdc ? repeter(RDJ.vues.feuilleFdc(ctx), ctx.cfg.nbExemplairesFdc) : [];
      const autres = [
        ...(choix.rapport ? [RDJ.vues.feuilleRapport(ctx)] : []),
        ...(choix.pdj ? [RDJ.vues.feuillePdj(ctx)] : []),
        ...(choix.plan ? [RDJ.vues.feuillePlan(ctx)] : []),
        ...(choix.recap ? [RDJ.vues.feuilleRecap(ctx)] : []),
      ];
      // recto verso : rapport (ses deux pages sur une feuille), cuisson, plan et historique d'abord,
      // puis chaque feuille de chambre seule sur sa feuille (on compte les pages, pas les feuilles)
      const pages = autres.join('').split('class="feuille ').length - 1;
      const feuilles = rectoVerso()
        ? [...autres, ...rectoSeul(fdc, pages)]
        : [...autres.slice(0, choix.rapport ? 1 : 0), ...fdc, ...autres.slice(choix.rapport ? 1 : 0)];
      if (!feuilles.length) return notice('Aucune feuille cochée pour les impressions de la nuit (onglet Réglages).', 'alerte');
      imprimer(feuilles);
    },
    'apercu-rapport': () => apercu('Rapport du jour', RDJ.vues.feuilleRapport(contexte()), 1),
    'apercu-fdc': () => { const ctx = contexte(); apercu('Feuille de chambre', RDJ.vues.feuilleFdc(ctx), ctx.cfg.nbExemplairesFdc, true); },
    'apercu-pdj': () => apercu('Cuisson PDJ', RDJ.vues.feuillePdj(contexte()), 1),
    'apercu-buffet': () => apercu('Buffet PDJ', RDJ.vues.feuilleBuffet(contexte()), 1),
    'apercu-commande': () => apercu('Commande PDJ', RDJ.vues.feuilleCommande(contexte()), 1),

    // Buffet PDJ : éditeur (protégé par le code des Réglages s'il y en a un)
    'buf-modifier': async () => {
      const p = pinInfo();
      if (p && !reglagesOuverts()) {
        if (Date.now() < bloqueJusqua) return notice('Trop d\'essais : réessayez dans ' + Math.ceil((bloqueJusqua - Date.now()) / 1000) + ' secondes.', 'alerte');
        const code = await dialogue({ titre: 'Modifier le buffet', message: 'Code d\'accès des Réglages :', saisie: '', type: 'password', ok: 'Ouvrir' });
        if (code === null) return;
        if (empreinte(p.sel, code.trim()) !== p.empreinte) {
          essaisRates++;
          if (essaisRates >= 5) { bloqueJusqua = Date.now() + 30000; essaisRates = 0; }
          return notice('Code incorrect.', 'erreur');
        }
        essaisRates = 0;
        prolongerReglages();
      }
      buf.edition = true;
      buf.sel = null;
      afficher();
    },
    'buf-terminer': () => { buf.edition = false; buf.sel = null; afficher(); notice('Buffet enregistré.', 'ok'); },
    'buf-aimant': (el) => {
      const v = parseInt(el.dataset.aimant, 10);
      buf.aimant = [0, 1, 5, 10].includes(v) ? v : 5;
      try { localStorage.setItem('rdj.aimant', String(buf.aimant)); } catch (e) { /* sans importance */ }
      afficher();
    },
    'buf-ajouter': (el) => {
      const t = el.dataset.t;
      const els = buffetElements().map((e) => ({ ...e }));
      const prochain = Math.max(0, ...els.map((e) => +e.n || 0)) + 1;
      const id = 'a' + Date.now().toString(36);
      const base = { id, rx: 2, v: false, n: null, nom: '', z: '', f: null };
      const nouveau = t === 'table' ? { ...base, t: 'table', x: 180, y: 100, w: 70, h: 70, rx: 3, nom: 'Table' }
        : t === 'texte' ? { ...base, t: 'texte', x: 140, y: 100, w: 100, h: 8, txt: 'Nouvelle zone', nom: 'Titre' }
          : { ...base, t, x: 185, y: 110, w: 30, h: 30, n: prochain, nom: 'Nouvel élément', z: RDJ.BUFFET_ZONES[1].titre, f: 'm' };
      els.push(nouveau);
      buffetChanger(els);
      buf.sel = id;
      afficher();
    },
    'buf-dupliquer': () => {
      const els = buffetElements().map((e) => ({ ...e }));
      const e = els.find((x) => x.id === buf.sel);
      if (!e) return;
      const copie = { ...e, id: 'a' + Date.now().toString(36), x: e.x + 6, y: e.y + 6, v: false };
      borner(copie);
      els.push(copie);
      buffetChanger(els);
      buf.sel = copie.id;
      afficher();
    },
    'buf-supprimer': () => {
      const els = buffetElements();
      const e = els.find((x) => x.id === buf.sel);
      if (!e) return;
      buffetChanger(els.filter((x) => x.id !== buf.sel));
      buf.sel = null;
      afficher();
      notice((e.nom || e.txt || 'Élément') + ' supprimé. « Annuler » le remet.', 'ok');
    },
    'buf-annuler': () => {
      if (!buf.passe.length) return;
      buf.futur.push(JSON.stringify(buffetElements()));
      etat.buffet = { elements: JSON.parse(buf.passe.pop()) };
      enregistrer();
      afficher();
    },
    'buf-retablir': () => {
      if (!buf.futur.length) return;
      buf.passe.push(JSON.stringify(buffetElements()));
      etat.buffet = { elements: JSON.parse(buf.futur.pop()) };
      enregistrer();
      afficher();
    },
    'buf-famille': (el) => buffetModifierSel((e) => { e.f = el.dataset.f; delete e.c; }),
    'buf-origine': async () => {
      if (!etat.buffet) return notice('Le buffet est déjà celui d\'origine.', 'info');
      const d = RDJ.ecartBuffet(buffetElements());
      const pl = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
      const ok = await dialogue({
        titre: 'Remettre le buffet d\'origine ?',
        message: 'Tous les déplacements, ajouts, suppressions et changements seront remplacés par le croquis d\'origine.\n'
          + [pl(d.modifies, 'élément modifié').replace('élément modifiés', 'éléments modifiés'), pl(d.ajoutes, 'ajouté'), pl(d.supprimes, 'supprimé')].join(', ') + '.\n\n'
          + 'Le buffet actuel est gardé de côté : « Annuler » juste après le remet.',
        ok: 'Remettre l\'origine', annuler: 'Garder mon buffet', danger: true,
      });
      if (!ok) return;
      buf.passe.push(JSON.stringify(buffetElements()));
      buf.futur = [];
      etat.buffet = null;
      buf.sel = null;
      enregistrer();
      afficher();
      notice('Buffet d\'origine remis.', 'ok');
    },
    // feuille Commande : la liste du buffet sert de départ ; ajouts et retraits gardés dans etat.commande
    'cmd-ajouter': () => {
      const nom = ($('#cmd-nom').value || '').trim();
      if (!nom) { $('#cmd-nom').focus(); return notice('Écrivez le nom du produit à ajouter.', 'alerte'); }
      const n = parseInt($('#cmd-num').value, 10);
      const produits = listeCommande();
      produits.push({ n: n > 0 ? n : null, f: $('#cmd-famille').value || 'a', nom });
      etat.commande = { produits };
      enregistrer();
      afficher();
      notice('« ' + nom + ' » ajouté à la commande.', 'ok');
      const champ = $('#cmd-nom');
      if (champ) champ.focus();
    },
    'cmd-retirer': (el) => {
      const produits = listeCommande();
      const i = parseInt(el.dataset.i, 10);
      if (!produits[i]) return;
      const [retire] = produits.splice(i, 1);
      etat.commande = { produits };
      enregistrer();
      afficher();
      notice('« ' + retire.nom + ' » retiré de la commande.', 'ok');
    },
    'cmd-defaut': async () => {
      const ok = await dialogue({ titre: 'Revenir à la liste du buffet', message: 'Les produits ajoutés à la main seront retirés et les produits du buffet remis.', ok: 'Revenir à la liste', danger: true });
      if (!ok) return;
      etat.commande = null;
      enregistrer();
      afficher();
    },
    'pdj-cuisson': () => choisirPdj('cuisson'),
    'pdj-buffet': () => choisirPdj('buffet'),
    'pdj-commande': () => choisirPdj('commande'),
    'reglages-parametres': () => choisirReglages('parametres'),
    'reglages-changelog': () => choisirReglages('changelog'),

    // code d'accès aux Réglages
    deverrouiller: () => {
      const p = pinInfo();
      const champ = $('#pin-saisie');
      if (!p || !champ) return;
      if (Date.now() < bloqueJusqua) {
        return notice('Trop d\'essais : réessayez dans ' + Math.ceil((bloqueJusqua - Date.now()) / 1000) + ' secondes.', 'alerte');
      }
      if (empreinte(p.sel, champ.value.trim()) === p.empreinte) {
        essaisRates = 0;
        prolongerReglages();
        afficher();
        return;
      }
      essaisRates++;
      champ.value = '';
      champ.focus();
      if (essaisRates >= 5) { bloqueJusqua = Date.now() + 30000; essaisRates = 0; }
      notice(Date.now() < bloqueJusqua ? 'Code incorrect. Trop d\'essais : attendez 30 secondes.' : 'Code incorrect.', 'erreur');
    },
    'verrouiller-reglages': () => { verrouillerReglages(); afficher(); notice('Réglages verrouillés.', 'ok'); },
    'pin-definir': async () => {
      const n = $('#pin-nouveau'), c = $('#pin-confirme');
      const code = n ? n.value.trim() : '', conf = c ? c.value.trim() : '';
      if (!RDJ.codeValide(code)) return notice('Le code doit faire de 4 à 8 chiffres.', 'erreur');
      if (code !== conf) return notice('Les deux codes ne sont pas identiques.', 'erreur');
      const secours = aleatoire(4, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789') + '-' + aleatoire(4, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
      const sel = aleatoire(16, '0123456789abcdef');
      const avait = !!pinInfo();
      try {
        localStorage.setItem(PIN_CLE, JSON.stringify({ sel, empreinte: empreinte(sel, code), secours: empreinte(sel, secours) }));
      } catch (e) {
        return notice("Impossible d'enregistrer le code dans ce navigateur.", 'erreur');
      }
      prolongerReglages();
      afficher();
      await dialogue({
        titre: avait ? 'Code changé' : 'Réglages protégés',
        message: 'Les Réglages demandent maintenant ce code.\n\nNotez ce code de secours et gardez-le à part : il permet de choisir un nouveau code si vous oubliez le vôtre.\n\n' +
          secours + '\n\nIl ne sera plus affiché.',
        ok: 'C\'est noté', info: true,
      });
    },
    'pin-supprimer': async () => {
      if (!await dialogue({ titre: 'Supprimer le code', message: 'Les Réglages ne seront plus protégés : tout le monde pourra les ouvrir sur ce poste.', ok: 'Supprimer le code', danger: true })) return;
      try { localStorage.removeItem(PIN_CLE); } catch (e) { /* sans importance */ }
      verrouillerReglages();
      afficher();
      notice('Code supprimé : les Réglages ne sont plus protégés.', 'ok');
    },
    'pin-oublie': async () => {
      const p = pinInfo();
      if (!p) return;
      const rep = await dialogue({ titre: 'Code oublié', message: 'Entrez le code de secours donné quand le code a été choisi (8 caractères, par exemple ABCD-2345) :', saisie: '', ok: 'Valider' });
      if (rep === null) return;
      const s = rep.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (s.length === 8 && empreinte(p.sel, s.slice(0, 4) + '-' + s.slice(4)) === p.secours) {
        try { localStorage.removeItem(PIN_CLE); } catch (e) { /* sans importance */ }
        afficher();
        notice('Code de secours accepté : choisissez un nouveau code dans la carte « Code d\'accès ».', 'ok');
      } else notice('Code de secours incorrect.', 'erreur');
    },
    'apercu-recap': () => apercu('Historique', RDJ.vues.feuilleRecap(contexte()), 1),
    'apercu-fdc-vierge': async () => {
      const rep = await dialogue({ titre: 'Feuille vierge', message: "Nombre d'exemplaires de la feuille vierge :", saisie: '1', type: 'number', ok: 'Voir l\'aperçu' });
      const n = parseInt(rep, 10);
      if (!(n >= 1 && n <= 50)) return;
      apercu('Feuille de chambre vierge', RDJ.vues.feuilleFdc(contexte(), { vierge: true }), n, true);
    },
    'apercu-plan': () => apercu('Plan de chambre', RDJ.vues.feuillePlan(contexte()), 1),
    'imprimer-plan': () => imprimer([RDJ.vues.feuillePlan(contexte())]),
    'apercu-plan-vierge': () => apercu('Plan de chambre vierge', RDJ.vues.feuillePlan(contexte(), { vierge: true }), 1),
    'imprimer-plan-vierge': async () => {
      const rep = await dialogue({ titre: 'Plan vierge', message: "Nombre d'exemplaires du plan vierge à imprimer :", saisie: '1', type: 'number', ok: 'Imprimer' });
      const n = parseInt(rep, 10);
      if (!(n >= 1 && n <= 50)) return;
      imprimer(repeter(RDJ.vues.feuillePlan(contexte(), { vierge: true }), n));
    },
    'apercu-fermer': fermerApercu,
    'apercu-imprimer': () => { const f = apercuImprimer; fermerApercu(); if (f) f(); },

    'imprimer-rapport': () => imprimer([RDJ.vues.feuilleRapport(contexte())]),
    'imprimer-fdc': () => { const ctx = contexte(); imprimer(copiesFdc(RDJ.vues.feuilleFdc(ctx), ctx.cfg.nbExemplairesFdc)); },
    'imprimer-fdc-vierge': async () => {
      const rep = await dialogue({ titre: 'Feuille vierge', message: "Nombre d'exemplaires de la feuille vierge à imprimer :", saisie: '1', type: 'number', ok: 'Imprimer' });
      const n = parseInt(rep, 10);
      if (!(n >= 1 && n <= 50)) return;
      imprimer(copiesFdc(RDJ.vues.feuilleFdc(contexte(), { vierge: true }), n));
    },
    'imprimer-pdj': () => imprimer([RDJ.vues.feuillePdj(contexte())]),
    'imprimer-recap': () => imprimer([RDJ.vues.feuilleRecap(contexte())]),

    'annuler-modifs': async () => {
      const nbAj = contexte().ajouts.length;
      if (!await dialogue({ titre: 'Rapport', message: 'Annuler toutes les modifications faites à la main sur le rapport pour ce jour ?' + (nbAj ? '\nLes ' + nbAj + ' chambre(s) ajoutée(s) à la main seront retirées.' : ''), ok: 'Annuler les modifications' })) return;
      etat.modifs.liste = [];
      etat.modifs.ajouts = [];
      apresModifRapport();
      notice("Modifications annulées : le rapport reprend les données de l'import.", 'ok');
    },
    'annuler-corrections': async () => {
      if (!await dialogue({ titre: 'Feuille de chambre', message: "Annuler toutes les corrections de la feuille de chambre pour ce jour ?\nLa feuille reprend les données de l'import.", ok: 'Annuler les corrections' })) return;
      etat.fdc.corrections = {};
      enregistrer();
      afficher();
      notice("Corrections annulées : la feuille reprend les données de l'import.", 'ok');
    },

    'recap-csv': () => {
      const sources = RDJ.colonnesSourcesRecap(config().sourcesReservation, etat.recap);
      const lignes = [['Nuit du', 'Jour', 'Chambres occupées', 'Clients', 'Départ', 'Recouches', 'Petits déj. (couverts)', "Taux d'occupation", ...sources.map((s) => s.nom)]];
      for (const l of etat.recap) {
        lignes.push([RDJ.dateFr(l.date), l.jour, l.chambres, l.clients, l.departs, l.recouches, l.pdj, String(Math.round(l.taux * 1000) / 10).replace('.', ',') + ' %',
          ...sources.map((s) => (l.sources ? l.sources[s.code] || 0 : ''))]);
      }
      const csv = '﻿' + lignes.map((l) => l.join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'Historique_rapport_du_jour.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },

    sauvegarder: async () => {
      if (RDJ.dossierSauv.possible && !RDJ.dossierSauv.nom && !await choisirDossierSauv()) return;
      etat.derniereSauvegarde = RDJ.maintenantLocal();
      const ou = await sauverEtat(null, true);
      enregistrer();
      afficher();
      notice('Sauvegarde enregistrée (' + ou + ').', 'ok');
    },
    'dossier-sauv': async () => {
      if (await choisirDossierSauv()) {
        afficher();
        notice('Dossier des sauvegardes : ' + RDJ.dossierSauv.nom + '/save', 'ok');
        verifierPartage(false);  // même dossier que l'autre poste : ses données sont proposées tout de suite
      }
    },
    restaurer: () => $('#fichier-restaurer').click(),

    'hi-sous': (el) => { histoSous = el.dataset.s; ecrireSession('rdj.histoSous', histoSous); afficher(); },
    'hi-periode': (el) => { histoPeriode = el.dataset.p; ecrireSession('rdj.histoPeriode', histoPeriode); afficher(); },
    'hi-mois': (el) => {
      const derniere = etat.recap.length ? etat.recap[etat.recap.length - 1].date : contexte().nuit;
      histoMois = RDJ.moisVoisin(histoMois || derniere.slice(0, 7), +el.dataset.d);
      histoNuit = null;
      afficher();
    },
    'hi-nuit': (el) => { histoNuit = el.dataset.date; afficher(); },
    'hc-raccourci': (el) => {
      if (!etat.recap.length) return;
      const r = el.dataset.r;
      histoComp = { ...RDJ.periodesComparees(etat.recap[etat.recap.length - 1].date, r), raccourci: r };
      afficher();
    },
    'maj-verifier': () => majVerifier(false),
    'maj-ouvrir': () => {
      if (!maj || maj.etat !== 'dispo') return;
      maj.ouvert = true;
      majPastille();
      aller('accueil');
    },
    'maj-plus-tard': () => {
      if (maj) maj.ouvert = false;
      majPastille();
      afficher();
    },
    'maj-fenetre-fermer': () => $('#maj-fenetre').close(),
    'maj-installer': async (el) => {
      if (!maj || maj.etat !== 'dispo') return notice('Cherchez d\'abord la nouvelle version avec « Mettre à jour ».', 'alerte');
      if (el) el.disabled = true;  // pas de double clic pendant la préparation
      let racine;
      try { racine = await majRacine(); } catch (e) {
        if (el) el.disabled = false;
        return notice("Accès au dossier de l'application impossible : " + e.message, 'erreur');
      }
      if (el) el.disabled = false;
      if (!racine) return notice("Mise à jour annulée : pas d'accès au dossier de l'application.", 'alerte');
      const version = maj.version;
      let phase = 'sauvegarde';
      try {
        fenetreMaj(version, phase, 0, 0);
        // sauvegarde des données juste avant, par prudence
        etat.derniereSauvegarde = RDJ.maintenantLocal();
        await sauverEtat(null, true);
        enregistrer();
        await RDJ.maj.installer(racine, (p, i, n) => { phase = p; fenetreMaj(version, p, i, n); }, maj.ref);
      } catch (e) {
        try { fenetreMaj(version, phase, 0, 0, 'Mise à jour interrompue : ' + e.message); } catch (e2) { notice('Mise à jour interrompue : ' + e.message, 'erreur'); }
        return;
      }
      try { sessionStorage.setItem('rdj.majFaite', version); } catch (e) { /* sans importance */ }
      setTimeout(() => location.reload(), 600);
    },
    'maj-revenir': async () => {
      const ok = await dialogue({
        titre: 'Revenir à la version précédente',
        message: "Les fichiers de l'application vont être remplacés par la dernière copie gardée dans « " + RDJ.maj.ANCIENNES + " ».\nVos données ne sont pas touchées. L'application se recharge ensuite.",
        ok: 'Revenir', danger: true,
      });
      if (!ok) return;
      const racine = await majRacine();
      if (!racine) return notice("Pas d'accès au dossier de l'application : rien n'a été changé.", 'alerte');
      let nom;
      try { nom = await RDJ.maj.revenir(racine); } catch (e) { return notice('Retour impossible : ' + e.message, 'erreur'); }
      if (!nom) return notice("Aucune version précédente gardée dans « " + RDJ.maj.ANCIENNES + " ».", 'alerte');
      try { sessionStorage.setItem('rdj.majFaite', 'retour'); } catch (e) { /* sans importance */ }
      location.reload();
    },

    'tout-supprimer': async () => {
      const rep = await dialogue({
        titre: 'Supprimer toutes les données',
        message: 'Toutes les données vont être supprimées (import, historique des nuits, corrections).\nUne sauvegarde sera faite juste avant.\n\nTapez SUPPRIMER pour confirmer :',
        saisie: '', ok: 'Supprimer', danger: true,
      });
      if (rep === null) return;
      if (rep.trim().toUpperCase() !== 'SUPPRIMER') return notice("Confirmation incorrecte : rien n'a été supprimé.", 'alerte');
      const ou = await sauverEtat('avant_suppression_' + RDJ.maintenantLocal().replace('T', '_').replace(':', 'h'), true);
      const reglages = etat.reglages;
      etat = RDJ.etatVide();
      etat.reglages = reglages;
      enregistrer();
      aller('accueil');
      notice('Toutes les données ont été supprimées (sauvegarde faite juste avant : ' + ou + ').', 'ok');
    },
  };

  // cartes de l'accueil (role="link") : Entrée ou Espace ouvre l'onglet, comme un clic
  document.addEventListener('keydown', (ev) => {
    const carte = ev.target.closest && ev.target.closest('[role="link"][data-vue-aller]');
    if (carte && ev.target === carte && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); aller(carte.dataset.vueAller); }
  });
  // code d'accès : Entrée valide le code ; Réglages ouverts mais inactifs depuis 10 minutes -> écran de verrouillage
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target) return;
    if (ev.target.id === 'pin-saisie') { ev.preventDefault(); ACTIONS.deverrouiller(); }
    else if (ev.target.id === 'pin-confirme') { ev.preventDefault(); ACTIONS['pin-definir'](); }
  });
  setInterval(() => { if (vue === 'reglages' && pinInfo() && !reglagesOuverts() && !$('#pin-saisie')) afficher(); }, 30000);
  // à 23 h, nouveau service de nuit : tous les écrans repartent à vide (rapports de la nuit précédente
  // dans l'historique) ; on réaffiche l'écran ouvert, sauf si une fenêtre ou l'aperçu est ouvert
  let serviceAffiche = RDJ.debutService();
  setInterval(() => {
    const s = RDJ.debutService();
    if (s === serviceAffiche) return;
    serviceAffiche = s;
    if ($('#dialogue').open || !$('#apercu').hidden) return;
    afficher();
    if (etat.import) notice('Nouvelle nuit : les écrans repartent à vide. La nuit précédente reste dans l\'historique.', 'info');
  }, 30000);

  /* ---------- Événements ---------- */

  document.addEventListener('click', (ev) => {
    const onglet = ev.target.closest('#onglets button');
    if (onglet) return aller(onglet.dataset.vue);
    const raccourci = ev.target.closest('[data-vue-aller]');
    // un lien dans une carte (ex. détail) garde son propre comportement
    if (raccourci && !ev.target.closest('a, button:not([data-vue-aller]), summary')) return aller(raccourci.dataset.vueAller);
    if (ev.target.closest('#notice .fermer')) { $('#notice').hidden = true; return; }
    // boutons − / + des compteurs (cuisson PDJ)
    const pas = ev.target.closest('[data-pas]');
    if (pas) {
      const champ = document.querySelector('#vue ' + pas.dataset.pour);
      if (!champ) return;
      champ.value = Math.max(0, (parseInt(champ.value, 10) || 0) + parseInt(pas.dataset.pas, 10));
      champ.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const el = ev.target.closest('[data-action]');
    if (el && !el.disabled && ACTIONS[el.dataset.action]) ACTIONS[el.dataset.action](el);
  });

  document.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.id === 'zone-import') { ev.preventDefault(); ACTIONS.importer(); }
    // feuille Commande : Entrée dans le nom ou le numéro ajoute le produit
    if (ev.key === 'Enter' && (ev.target.id === 'cmd-nom' || ev.target.id === 'cmd-num')) { ev.preventDefault(); ACTIONS['cmd-ajouter'](); }
  });

  document.addEventListener('dblclick', (ev) => {
    if (!ev.target.closest('#vue')) return;
    const m = ev.target.closest('[data-modif]');
    if (m) { ev.preventDefault(); window.getSelection().removeAllRanges(); return modifierRapport(m.dataset.modif, m.dataset.ch); }
    const f = ev.target.closest('[data-fdc]');
    if (f) { ev.preventDefault(); window.getSelection().removeAllRanges(); return modifierFdc(f.dataset.fdc, f.dataset.ch); }
    const p = ev.target.closest('[data-plan]');
    if (p) { ev.preventDefault(); window.getSelection().removeAllRanges(); return modifierPlan(p.dataset.plan); }
  });

  // curseur de taille des feuilles : la feuille suit le glissement en direct
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'zoom-feuille') choisirAffichage(ev.target.value);
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id === 'zoom-feuille') return; // déjà appliqué pendant le glissement (événement input)
    // Historique, « Comparer deux périodes » : dates choisies à la main (non enregistrées)
    if (t.dataset && t.dataset.hc) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.value)) return;
      const hc = contexte().histoComp;
      const [p, i] = [t.dataset.hc[0], +t.dataset.hc[1]];
      hc[p][i] = t.value;
      if (hc[p][0] > hc[p][1]) hc[p] = [hc[p][1], hc[p][0]];
      histoComp = { ...hc, raccourci: null };
      return afficher();
    }
    if (t.id === 'date-rapport') {
      etat.dateRapportManuelle = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : null;
    } else if (t.id === 'pdj-nombre') {
      const n = parseInt(t.value, 10);
      etat.pdj.nombre = n >= 0 ? n : null;
      etat.pdj.nuit = contexte().nuit;
    } else if (t.id === 'pdj-type' || t.name === 'pdj-type') {
      etat.pdj.type = t.value;
    } else if (t.dataset.typeChambre) {
      etat.reglages.typesChambres = { ...(etat.reglages.typesChambres || {}), [t.dataset.typeChambre]: t.value };
    } else if (t.dataset.reglage) {
      const k = t.dataset.reglage;
      if (k === 'hotel') etat.reglages.hotel = t.value.trim() || undefined;
      else if (k === 'sauvegardeHebdo') etat.reglages.sauvegardeHebdo = t.checked || undefined;
      else if (k === 'rectoVerso') etat.reglages.rectoVerso = t.checked || undefined;
      else if (k.startsWith('horaire-')) etat.reglages.horaires = { ...(etat.reglages.horaires || {}), [k.slice(8)]: t.value.trim() };
      else if (k.startsWith('impression-')) etat.reglages.impressionNuit = { ...(etat.reglages.impressionNuit || {}), [k.slice(11)]: t.checked };
      else if (k === 'fournee1' || k === 'fournee2') {
        // pourcentages : 0 permis ; les deux fournées ensemble ne dépassent pas 100 %
        const n = parseInt(t.value, 10);
        let v = n >= 0 ? Math.min(n, 100) : undefined;
        if (v !== undefined) {
          const autre = k === 'fournee1' ? 'fournee2' : 'fournee1';
          const pAutre = Number.isFinite(etat.reglages[autre]) ? etat.reglages[autre] : RDJ.CONFIG_DEFAUT.fournees[autre === 'fournee1' ? 0 : 1].part;
          v = Math.min(v, 100 - pAutre);
        }
        etat.reglages[k] = v;
      }
      else { const n = parseInt(t.value, 10); etat.reglages[k] = n > 0 ? n : undefined; }
    } else if (t.id === 'fichier-import') {
      const fs = Array.from(t.files);
      t.value = '';
      if (fs.length) importerPlusieurs(fs);
      return;
    } else if (t.id === 'fichier-restaurer') {
      const f = t.files[0];
      t.value = '';
      if (f) restaurer(f);
      return;
    } else return;
    enregistrer();
    afficher();
  });

  async function restaurer(fichier) {
    try {
      const nouvel = await RDJ.store.lireSauvegarde(fichier);
      if (!await dialogue({ titre: 'Restaurer une sauvegarde', message: 'Remplacer toutes les données actuelles par cette sauvegarde ?\n(' + nouvel.recap.length + ' nuits dans l\'historique)', ok: 'Restaurer', danger: true })) return;
      etat = nouvel;
      enregistrer();
      aller('accueil');
      notice('Sauvegarde restaurée.', 'ok');
    } catch (err) {
      notice(err.message, 'erreur');
    }
  }

  // Glisser-déposer d'un fichier n'importe où dans la fenêtre
  ['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (ev) => {
    if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types).includes('Files')) return;
    ev.preventDefault();
    document.body.classList.add('depot');
  }));
  ['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (ev) => {
    if (t === 'dragleave' && ev.relatedTarget) return;
    document.body.classList.remove('depot');
  }));
  document.addEventListener('drop', (ev) => {
    if (!ev.dataTransfer || !ev.dataTransfer.files.length) return;
    ev.preventDefault();
    importerPlusieurs(ev.dataTransfer.files);
  });

  // Infobulle du plan de chambre (survol d'une case [data-bulle])
  const bulle = document.createElement('div');
  bulle.id = 'infobulle';
  bulle.hidden = true;
  document.body.appendChild(bulle);
  let caseSurvolee = null;
  document.addEventListener('mouseover', (ev) => {
    const c = ev.target.closest && ev.target.closest('[data-bulle]');
    if (c === caseSurvolee) return;
    caseSurvolee = c;
    if (!c) { bulle.hidden = true; return; }
    bulle.innerHTML = c.dataset.bulle;
    bulle.hidden = false;
    const r = c.getBoundingClientRect();
    const b = bulle.getBoundingClientRect();
    let x = r.left + r.width / 2 - b.width / 2;
    x = Math.max(8, Math.min(x, window.innerWidth - b.width - 8));
    let y = r.top - b.height - 8;
    if (y < 8) y = r.bottom + 8;
    bulle.style.left = x + 'px';
    bulle.style.top = y + 'px';
  });
  document.addEventListener('scroll', () => { bulle.hidden = true; caseSurvolee = null; }, true);

  document.addEventListener('toggle', (ev) => {
    // accueil : mode d'emploi replié / déplié, retenu sur ce poste
    if (ev.target.classList && ev.target.classList.contains('me-bloc')) {
      RDJ.vues.modeEmploiReduit = !ev.target.open;
      try { localStorage.setItem('rdj.modeEmploi', ev.target.open ? 'ouvert' : 'reduit'); } catch (e) { /* sans importance */ }
    }
  }, true);

  // Synchronisation si l'application est ouverte dans deux onglets
  window.addEventListener('storage', () => { etat = RDJ.store.charger(); afficher(); });

  // une erreur imprévue dans un bouton (mise à jour, sauvegarde…) s'affiche au lieu de ne rien faire
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    if (r && r.name === 'AbortError') return;  // fenêtre de choix fermée par l'utilisateur
    console.error(r);
    notice('Erreur inattendue : ' + ((r && r.message) || r), 'erreur');
  });

  ajouterChoixAffichage();
  afficher();

  // Sauvegarde hebdomadaire (Réglages, désactivée par défaut) : à l'ouverture, si la dernière date de 7 jours ou plus
  async function sauvegardeHebdo() {
    if (!etat.reglages.sauvegardeHebdo || !RDJ.store.disponible) return;
    if (!etat.recap.length && !etat.import) return;
    const sauv = etat.derniereSauvegarde;
    if (sauv && RDJ.ecartJours(RDJ.aujourdhui(), sauv.slice(0, 10)) < 7) return;
    etat.derniereSauvegarde = RDJ.maintenantLocal();
    const ou = await sauverEtat(null, false);
    enregistrer();
    afficher();
    notice('Sauvegarde hebdomadaire enregistrée (' + ou + ').', 'ok');
  }
  // le nom du dossier des sauvegardes (Réglages) est lu dans IndexedDB, puis la sauvegarde hebdomadaire
  RDJ.dossierSauv.init().then(() => { if (vue === 'reglages') afficher(); }).finally(() => { sauvegardeHebdo(); verifierPartage(false); });
  if (!RDJ.store.disponible) notice('Le stockage du navigateur est désactivé : les données ne seront pas conservées.', 'erreur');

  // fenêtre d'installation : Échap ne la ferme pas tant que l'installation tourne (seulement après une erreur)
  $('#maj-fenetre').addEventListener('cancel', (ev) => { if (!$('#maj-fenetre .mf-erreur')) ev.preventDefault(); });

  // après une mise à jour (ou un retour en arrière), l'appli vient d'être rechargée
  let majFaite = null;
  try { majFaite = sessionStorage.getItem('rdj.majFaite'); sessionStorage.removeItem('rdj.majFaite'); } catch (e) { /* sans importance */ }
  if (majFaite) notice(majFaite === 'retour' ? 'Version précédente remise : version ' + RDJ.VERSION + '.' : 'Mise à jour installée : version ' + RDJ.VERSION + '.', 'ok');
  else setTimeout(majAuto, 3000);
  setInterval(majAuto, 60 * 60 * 1000);
  majPastille();
})();
