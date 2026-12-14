/* Rapport du jour — © 2026, tous droits réservés. Reproduction interdite sans autorisation (voir LICENSE). */
/* Construction du HTML des écrans et des feuilles imprimables.
   Les feuilles (.feuille) servent à la fois à l'affichage et à l'impression. */
(function () {
  'use strict';
  const RDJ = (window.RDJ = window.RDJ || {});
  const V = (RDJ.vues = {});

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x) => Math.round(x * 100) + ' %';
  const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  V.esc = esc;

  function titreJour(iso) {
    return RDJ.jourSemaine(iso) + ' ' + RDJ.dateFr(iso);
  }
  function niveauTaux(t) {
    return t < 0.5 ? 'bas' : t < 0.8 ? 'moyen' : 'haut';
  }

  /* ================= FEUILLE : RAPPORT ================= */

  const TYPES_MODIF = [
    ['PAYE', 'PAYÉES'],
    ['RECOUCHE', 'RECOUCHES (au lieu de départ)'],
    ['DEPART', 'DÉPARTS (au lieu de recouche)'],
    ['PDJ', 'PETITS DÉJ. AJOUTÉS'],
    ['NOSHOW', 'NO SHOW'],
  ];

  function texteModifs(modifs, ajouts) {
    const parties = [];
    if (ajouts && ajouts.length) parties.push('CHAMBRES AJOUTÉES : ' + ajouts.map((a) => a.chambre).join(', '));
    for (const [type, lib] of TYPES_MODIF) {
      const ch = modifs.filter((m) => m.type === type).map((m) => m.chambre);
      if (ch.length) parties.push(lib + ' : ' + ch.join(', '));
    }
    return parties.length ? 'MODIFIÉ À LA MAIN : ' + parties.join('  ·  ') : '';
  }

  /* Rapport du jour, deux pages A4 paysage :
     page 1, la liste des chambres en deux colonnes (toute la page) ;
     page 2, « Caisse et chiffres » : à gauche ce qui reste à payer (départs à encaisser, groupes, autres non payées),
     à droite les chiffres de la nuit et un tableau par type (occupation, départs, disponibles, arrivées). */
  V.feuilleRapport = function (ctx) {
    const { nuit, chiffres: c, grille } = ctx;
    const demain = RDJ.jours(nuit, 1);
    // hauteur minimale des lignes : la liste tient sur la page 1 (environ 150 mm pour les lignes) ;
    // avec peu de chambres, la grille s'étire pour occuper toute la page (CSS .r-grille)
    const hLigne = Math.min(6.4, 150 / Math.max(grille.parBloc, 1));
    const petite = hLigne < 4.6;

    const bloc = (lignes) => `
      <table class="r-table${petite ? ' petite' : ''}">
        <thead><tr><th>Ch.</th><th>Client</th><th>Src</th><th>Pers.</th><th>Nuit</th><th>Départ</th><th>Statut</th><th>PDJ</th><th>Payé</th></tr></thead>
        <tbody>${lignes.map((l) => {
          // une seule information par signal : fond de ligne = départ à l'écran, petit déjeuner (hachures) sur papier ;
          // case « Payé » inversée = non payée
          // chambre en no show : ligne barrée, sans signal (ni départ, ni PDJ, ni « NON ») ; elle ne compte plus
          if (l.noShow) {
            return `<tr class="noshow" style="height:${hLigne}mm">
            <td class="ch clic modifie" data-modif="noshow" data-ch="${esc(l.chambre)}" title="No show : double-clic pour remettre la chambre">${esc(l.chambre)}</td>
            <td class="nom">${esc(l.nom)}</td>
            <td class="c src">${esc(l.source.code)}</td>
            <td class="c">${esc(l.pers)}</td><td class="c">${esc(l.nuitNo)}</td><td class="c">${esc(RDJ.dateCourte(l.depart))}</td>
            <td class="c statut" colspan="3"><b>NO SHOW</b></td>
          </tr>`;
          }
          const cls = [l.partDemain ? 'dep' : '', l.pdj ? 'pdj' : '', l.manuel ? 'ajout' : ''].join(' ').trim();
          const mod = (t) => (l.modifs.includes(t) ? ' modifie' : '');
          return `<tr class="${cls}" style="height:${hLigne}mm"${l.manuel ? ` data-modif="fiche" data-ch="${esc(l.chambre)}" title="Chambre ajoutée à la main : double-clic pour la modifier"` : ''}>
            <td class="ch${l.manuel ? '' : ' clic'}"${l.manuel ? '' : ` data-modif="noshow" data-ch="${esc(l.chambre)}" title="Double-clic : passer la chambre en no show"`}>${esc(l.chambre)}</td>
            <td class="nom">${esc(l.nom)}</td>
            <td class="c src" title="${esc(l.source.brut)}">${esc(l.source.code)}</td>
            <td class="c">${esc(l.pers)}</td>
            <td class="c">${esc(l.nuitNo)}</td>
            <td class="c">${esc(RDJ.dateCourte(l.depart))}</td>
            <td class="c statut clic${mod('RECOUCHE')}${mod('DEPART')}" data-modif="demain" data-ch="${esc(l.chambre)}">${l.depart ? (l.partDemain ? 'DÉPART' : 'Recouche') : ''}</td>
            <td class="c clic${mod('PDJ')}" data-modif="pdj" data-ch="${esc(l.chambre)}">${l.pdj ? 'Oui' : ''}</td>
            <td class="c clic${l.paye ? '' : l.groupe ? ' npg' : ' np'}${mod('PAYE')}" data-modif="paye" data-ch="${esc(l.chambre)}">${l.paye ? 'Oui' : l.groupe ? 'GRP' : 'NON'}</td>
          </tr>`;
        }).join('')}${
          // colonnes plus courtes complétées par des lignes vides : les lignes restent alignées d'une colonne à l'autre
          // et au moins 12 lignes par colonne, pour que les lignes ne deviennent pas immenses avec très peu de chambres
          // même hauteur que les autres lignes : sinon elles absorbent tout l'étirement de la colonne
          `<tr class="vide" style="height:${hLigne}mm"><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`.repeat(Math.max(0, Math.max(grille.parBloc, 12) - lignes.length))}</tbody>
      </table>`;

    const modifs = texteModifs(ctx.modifs, ctx.ajouts);
    const imp = !!ctx.imp;
    const nb = (n) => (imp ? n : '—');
    const tete = (titre, page) => `
      <header class="r-tete">
        <div>
          <h1>${titre}</h1>
          <div class="sous">Nuit du ${esc(RDJ.dateFr(nuit))} au ${esc(RDJ.dateFr(demain))}  ·  ${esc(ctx.cfg.hotel)}</div>
        </div>
        <div class="r-import">${ctx.imp ? 'Import : ' + esc(ctx.imp.fichier) + '<br>le ' + esc(RDJ.dateFr(ctx.imp.importeLe.slice(0, 10)) + ' à ' + ctx.imp.importeLe.slice(11, 16)) : 'Aucune donnée importée'}${ctx.soldes ? '<br>Départs : ' + esc(ctx.soldes.fichier) : ''}</div>
        <span class="r-page">${page}</span>
      </header>`;
    const titre = 'RAPPORT DU ' + esc(titreJour(demain).toUpperCase());

    /* --- Page 2 « Tableau de bord » : les chiffres de la nuit, un tableau par type, puis la caisse,
       le petit déjeuner et des lignes pour les remarques de la nuit --- */
    const tuile = (lib, v, cls) => `<div class="r-tuile${cls ? ' ' + cls : ''}"><span>${esc(lib)}</span><b>${v}</b></div>`;
    const tuiles = [
      tuile('Chambres occupées' + (imp ? '  (' + pct(c.taux) + ')' : ''), nb(c.chambres)),
      tuile('Clients', nb(c.clients)),
      tuile('Départs', nb(c.departs)),
      tuile('Recouches', nb(c.recouches)),
      tuile('Petits déj. (couverts)', nb(c.pdj)),
      tuile('Non payées', nb(c.nonPayees.length), imp && c.nonPayees.length ? 'alerte' : ''),
      tuile('Groupe non payées', nb(c.groupeNonPayees.length)),
    ].join('');

    // tableau par type : occupation, départs, disponibles et arrivées (rapport des arrivées)
    const types = ctx.cfg.typesChambre;
    const pt = ctx.parType || {};
    const T = (code) => pt[code] || { total: 0, occupees: 0, departs: 0, recouches: 0, libres: 0, aFaire: 0, dispo: 0 };
    const somme = (cle) => types.reduce((s, t) => s + T(t.code)[cle], 0) + (pt[''] ? pt[''][cle] : 0);
    const a = ctx.arrivees, prep = ctx.aPreparer || {};
    const NOM_COURT = { PMR: 'Accessible', '1K': 'Lit king', '1Q': 'Lit queen', '2S': 'Deux lits' };
    const ligneType = (cls, lib, cells, titre) => `<tr class="${cls}"${titre ? ` title="${esc(titre)}"` : ''}><td>${lib}</td>${cells.map((v) => `<td>${v}</td>`).join('')}</tr>`;
    const tauxDe = (occ, tot) => (imp && tot ? pct(occ / tot) : '—');
    const lignesTypes = types.map((t) => {
      const x = T(t.code), n = a ? a.parType[t.code] || 0 : null, p = prep[t.code];
      return ligneType('', `${esc(t.code)} · ${esc(NOM_COURT[t.code] || t.nom)}`, [x.total, nb(x.occupees), tauxDe(x.occupees, x.total), nb(x.libres),
        nb(x.departs), nb(x.recouches), nb(x.dispo), a ? n : '—', a ? (p ? p.aPreparer + (p.manque ? ' · manque ' + p.manque : '') : 0) : '—',
        a ? Math.max(0, x.dispo - n) : '—'], t.nom);
    }).join('');
    const totArr = a ? types.reduce((s, t) => s + (a.parType[t.code] || 0), 0) : 0;
    const totPrep = types.reduce((s, t) => s + (prep[t.code] ? prep[t.code].aPreparer : 0), 0);
    const totApres = a ? types.reduce((s, t) => s + Math.max(0, T(t.code).dispo - (a.parType[t.code] || 0)), 0) : 0;
    const totalCh = somme('total') || ctx.cfg.nbChambres;
    const tableau = `
      <table class="r2-types">
        <thead><tr><th>Type</th><th>Chambres</th><th>Occupées</th><th>Taux</th><th>Libres</th><th>Départs</th><th>Recouches</th><th>Dispo après départ</th><th>Arrivées</th><th>À préparer</th><th>Après arrivées</th></tr></thead>
        <tbody>${lignesTypes}
          ${ligneType('tot', 'Total', [totalCh, nb(c.chambres), tauxDe(c.chambres, totalCh), nb(somme('libres')), nb(c.departs), nb(c.recouches), nb(somme('dispo')),
            a ? totArr : '—', a ? totPrep : '—', a ? totApres : '—'])}
        </tbody>
      </table>`;
    const sources = c.parSource.filter((s) => s.chambres).map((s) => `${esc(s.nom)} ${s.chambres} (${pct(c.chambres ? s.chambres / c.chambres : 0)})`).join(' · ') || '—';

    // à encaisser : départs non payés, montant dû (ou ligne à remplir) et case « encaissé » à cocher au stylo
    const encaisser = c.aEncaisser.length
      ? `<ul class="${c.aEncaisser.length > 12 ? 'serre' : ''}">${c.aEncaisser.map((e) => `<li>
          <b class="no">${esc(e.chambre)}</b>
          <span class="nom">${esc(e.nom)}</span>
          <i class="src" title="${esc(e.source.brut)}">${esc(e.source.nom)}</i>
          <span class="du">${e.montant !== null ? esc(RDJ.formatMontant(e.montant)) : '<i class="a-remplir"></i>€'}</span>
          <span class="case" aria-hidden="true"></span>
        </li>`).join('')}</ul>`
      : '<p class="aucune">Aucun départ non payé</p>';
    const autresNonPayes = [
      ...c.groupes.map((g) => `<b>Groupe ${esc(g.id)}</b> : ${esc(g.chambres.join(', '))}`),
      ...(c.nonPayeesRestent.length ? [`<span class="d">restent : ${esc(c.nonPayeesRestent.join(', '))}</span>`] : []),
    ].join(' · ');

    // petit déjeuner : couverts, puis chaque produit cuit réparti en fournées (comme la cuisson PDJ)
    const cfg = ctx.cfg;
    const q = (p) => RDJ.quantitePdj(p, ctx.pdjNombre, ctx.pdjType, cfg.coefLoisir);
    const produitsPdj = cfg.produitsPdj.filter((p) => (p.groupe === 'cuisson' || p.id === 'crepes') && q(p) > 0);
    const lignesPdj = produitsPdj.map((p) => {
      const parts = p.viennoiserie ? RDJ.fournees(q(p), cfg.fournees.map((f) => f.part)) : cfg.fournees.map((f, i) => (i === 0 ? q(p) : null));
      return `<tr><td>${esc(p.nom)}</td>${parts.map((n) => `<td>${n === null ? '' : n || '—'}</td>`).join('')}</tr>`;
    }).join('');
    const nomType = { business: 'Business', loisir: 'Loisir', mixte: 'Mixte' }[ctx.pdjType] || '';

    // remarques de la nuit déjà connues : chambres passées en no show (double-clic sur le numéro), une par ligne
    const remarques = (ctx.noShows || []).slice().sort((x, y) => String(x).localeCompare(String(y), 'fr', { numeric: true }))
      .map((ch) => `<b>${esc(ch)}</b> — No show`);

    return `
    <div class="feuille paysage rapport r-p1">
      ${tete(titre, '1 / 2')}
      <div class="r-grille">${grille.blocs.map(bloc).join('')}</div>
      <div class="r-modifs">${esc(modifs)}</div>
      <footer class="r-legende">
        <b>Légende :</b>
        <span class="leg-ecran"><i class="ech"></i>Recouche</span>
        <span class="leg-ecran"><i class="ech dep"></i>Départ du jour</span>
        <span class="leg-papier"><i class="ech pdj"></i>Petit déjeuner</span>
        <span class="leg-papier"><b class="leg-dep">DÉPART</b>Départ du jour</span>
        <span><i class="ech np">NON</i>Non payée, à encaisser</span>
        <span><i class="ech npg">GRP</i>Groupe non payé, réglé en une fois</span>
        <span><i class="ech mod">Oui</i>Modifié à la main</span>
        <span><i class="ech aj">005</i>Chambre ajoutée à la main</span>
        <span class="r-suite">Tableau de bord et caisse : page 2</span>
      </footer>
    </div>
    <div class="feuille paysage rapport r-p2">
      ${tete(titre + ' · TABLEAU DE BORD', '2 / 2')}
      <div class="r-tuiles">${tuiles}</div>
      <section class="r2-bloc r2-types-bloc">
        <h3><span class="r2-tag">PAR TYPE DE CHAMBRE</span><small>taux d'occupation, départs${a ? ' et arrivées du ' + esc(RDJ.dateFr(a.date).slice(0, 5)) : ' (arrivées : rapport des arrivées non importé)'}</small></h3>
        ${tableau}
        <p class="r2-sources"><b>Sources :</b> ${sources}</p>
      </section>
      <div class="r2-bas">
        <section class="r2-bloc r2-enc">
          <h3><span class="r2-tag">À ENCAISSER</span> (${c.aEncaisser.length})<small>${c.totalDu !== null ? esc(RDJ.formatMontant(c.totalDu)) : ''}</small></h3>
          ${encaisser}
          ${autresNonPayes ? `<p class="r2-autres">${autresNonPayes}</p>` : ''}
        </section>
        <section class="r2-bloc r2-pdj">
          <h3><span class="r2-tag">PETIT DÉJEUNER</span><small>${esc(nomType)}</small></h3>
          <div class="r2-couverts"><b>${nb(ctx.pdjNombre)}</b> couverts</div>
          ${produitsPdj.length ? `<table class="r2-four"><thead><tr><th>Produit</th>${cfg.fournees.map((f) => `<th>${esc(f.heure)}</th>`).join('')}</tr></thead><tbody>${lignesPdj}</tbody></table>` : ''}
        </section>
        <section class="r2-bloc r2-notes">
          <h3><span class="r2-tag">REMARQUES DE LA NUIT</span></h3>
          <div class="r2-lignes">${remarques.map((t) => `<i class="ecrit">${t}</i>`).join('')}${'<i></i>'.repeat(Math.max(4, 14 - remarques.length))}</div>
        </section>
      </div>
    </div>`;
  };

  /* ================= FEUILLE : PLAN DES CHAMBRES ================= */

  const STATUTS_PLAN = [
    ['depart', 'Départ du jour'],
    ['recouche', 'Recouche'],
    ['libre', 'Libre'],
    ['sale', 'Sale (à faire)'],
    ['hs', 'Hors service'],
  ];

  // symbole d'architecte : mur interrompu, battant ouvert et arc d'ouverture
  const PORTE_SVG = `<svg viewBox="0 0 20 24" preserveAspectRatio="none" aria-hidden="true"><rect x=".6" y=".6" width="18.8" height="22.8" rx="2.5" class="fond"/>
    <path d="M10 1.5V6M10 18V22.5" class="mur"/><path d="M10 18L18 11" class="battant"/><path d="M18 11A10.6 10.6 0 0 0 10 7.4" class="arc"/></svg>`;

  /** comm : { avec: chambre communicante, cote: 'g' | 'd' (côté de la porte, si voisine dans la rangée) } */
  function caseChambre(no, s, comm, type) {
    const badgeType = type ? `<i class="pl-type t-${esc(type.code)}">${esc(type.code)}</i>` : '';
    // plan vierge : numéro (et type) seulement, case blanche à remplir à la main
    if (s.statut === 'vierge') {
      return `<div class="pl-ch s-vierge${comm && comm.cote ? ' comm-' + comm.cote : ''}"><div class="pl-haut"><b>${esc(no)}</b>${badgeType}</div></div>`;
    }
    const lib = STATUTS_PLAN.find(([k]) => k === s.statut)[1];
    const infos = [];
    if (s.pers) infos.push(s.pers + ' p.');
    if (s.pdj) infos.push('PDJ');
    // détail affiché au survol par une infobulle maison (app.js) : l'attribut title ne s'affiche pas partout
    const ligne = (l, v, cls) => (v ? `<div><span>${esc(l)}</span><b${cls ? ` class="${cls}"` : ''}>${esc(v)}</b></div>` : '');
    const bulle = `<header><b>Chambre ${esc(no)}</b><em class="s-${s.statut}">${esc(lib)}</em></header>
      ${ligne('Type', type ? type.nom : '')}${ligne('Client', s.nom)}${ligne('Source', s.source ? s.source.nom : '')}${ligne('Personnes', s.pers ? String(s.pers) : '')}
      ${ligne('Départ', s.depart ? RDJ.dateFr(s.depart) : '')}${ligne('Petit déj.', s.statut === 'depart' || s.statut === 'recouche' ? (s.pdj ? 'Oui' : 'Non') : '')}
      ${ligne('Groupe', s.groupe ? 'Oui' : '')}
      ${ligne('Paiement', (s.statut === 'depart' || s.statut === 'recouche') && !s.groupe ? (s.nonPaye ? 'NON PAYÉE' : 'Payée') : '', s.nonPaye ? 'non-paye' : '')}
      ${s.bloquee ? `<p class="non-paye">Bloquée (rapport de maintenance)${s.motif ? ' : ' + esc(s.motif) : ''}</p>` : ''}
      ${comm ? `<p>Communicante avec la ${esc(comm.avec)}</p>` : ''}
      ${s.manuel ? '<p>Ajoutée à la main</p>' : ''}${s.corrige && !s.sansClient ? '<p>Corrigée sur la feuille de chambre</p>' : ''}
      ${s.sansClient ? '<p class="astuce">Double-clic : libre → sale → hors service</p>' : ''}`;
    const cls = [s.manuel ? 'aj' : '', comm && comm.cote ? 'comm-' + comm.cote : '', s.sansClient ? 'clic' : ''].filter(Boolean).join(' ');
    return `<div class="pl-ch s-${s.statut}${cls ? ' ' + cls : ''}" data-bulle="${esc(bulle)}"${s.sansClient ? ` data-plan="${esc(no)}"` : ''}>
      <div class="pl-haut"><b>${esc(no)}</b>${comm && !comm.cote ? `<i class="pl-comm">⇄ ${esc(comm.avec)}</i>` : ''}${badgeType}</div>
      <span class="pl-nom">${s.statut === 'hs' ? 'HS' : s.statut === 'sale' ? 'SALE · à faire' : s.statut === 'libre' ? 'libre' : esc(s.nom)}</span>
      <span class="pl-info"><span>${esc(infos.join(' · '))}</span>${s.groupe ? '<i class="pl-grp">GRP</i>' : s.nonPaye ? '<i class="pl-np">€</i>' : ''}</span>
    </div>`;
  }

  /** opts.vierge : plan sans date ni statut, à remplir à la main. */
  V.feuillePlan = function (ctx, opts) {
    const vierge = !!(opts && opts.vierge);
    const { nuit } = ctx;
    const demain = RDJ.jours(nuit, 1);
    const etages = RDJ.planEtages(ctx.cfg.planFdc, ctx.cfg.dispositionEtages);
    const st = vierge ? {} : RDJ.statutsChambres(ctx.eff, ctx.etatsFdc, nuit);
    const tous = Object.values(st);
    const compte = (k) => tous.filter((s) => s.statut === k).length;
    const vide = vierge ? { statut: 'vierge' } : { statut: 'libre', pers: 0 };
    const comm = RDJ.communicantes(ctx.cfg.chambresCommunicantes);
    const typeDe = (n) => (ctx.cfg.types[n] ? ctx.cfg.typesChambre.find((t) => t.code === ctx.cfg.types[n]) || null : null);

    const aile = (a) => {
      const caseLocal = (l) => `<div class="pl-ch pl-local${l.petit ? ' petit' : ''}" style="grid-column: span ${l.largeur}"><b>${esc(l.local)}</b>${l.detail ? `<span>${esc(l.detail)}</span>` : ''}</div>`;
      const caseComm = (n, i, liste) => {
        const avec = comm[n];
        if (!avec) return null;
        return { avec, cote: liste[i + 1] === avec ? 'd' : liste[i - 1] === avec ? 'g' : '' };
      };
      // porte dessinée à cheval sur la séparation de deux chambres communicantes voisines
      const rang = (liste) => {
        let col = 1;
        const portes = [];
        const cases = liste.map((n, i) => {
          const debut = col;
          col += typeof n === 'string' ? 1 : n.largeur || 1;
          if (typeof n !== 'string') return caseLocal(n);
          const c = caseComm(n, i, liste);
          if (c && c.cote === 'd') portes.push(`<i class="pl-porte" style="grid-column:${debut} / span 2" title="Porte communicante ${esc(n)} ⇄ ${esc(c.avec)}">${PORTE_SVG}</i>`);
          return caseChambre(n, st[n] || vide, c, typeDe(n));
        });
        return `<div class="pl-rang">${cases.join('')}${portes.join('')}</div>`;
      };
      const cote = (lib) => (lib ? `<div class="pl-cote">${esc(lib)}</div>` : '');
      const cols = Math.max(RDJ.largeurRang(a.haut), RDJ.largeurRang(a.bas), 1);
      // coursives extérieures : chambres dos à dos (mur au milieu), une coursive de chaque côté
      if (ctx.cfg.couloirsExterieurs) {
        const coursive = (lib) => `<div class="pl-coursive"><span>Coursive extérieure${lib ? ' · <b>' + esc(lib) + '</b>' : ''}</span></div>`;
        const section = (haut, bas, libs, n) => `<div class="pl-aile ext" style="--cols:${n}">
            ${coursive(libs && a.hautLib)}${rang(haut)}<div class="pl-mur"></div>${rang(bas)}${coursive(libs && a.basLib)}
          </div>`;
        const [hautG, hautD] = RDJ.couperCage(a.haut);
        const [basG, basD] = RDJ.couperCage(a.bas);
        if (!hautD && !basD) return `<div class="pl-bloc">${section(a.haut, a.bas, true, cols)}</div>`;
        // cage d'escalier : même colonne sur tous les étages (colonnesAvantCage cases à gauche)
        const colsG = Math.max(ctx.cfg.colonnesAvantCage || 0, RDJ.largeurRang(hautG), RDJ.largeurRang(basG), 1);
        // locaux sur toute la hauteur (accueil, combles…) ou aile de chambres
        const zone = a.droite && a.droite.length
          ? `<div class="pl-zone" style="--cols:${RDJ.largeurRang(a.droite)}">${a.droite.map(caseLocal).join('')}</div>` : '';
        const droite = zone || ([...(hautD || []), ...(basD || [])].length
          ? section(hautD || [], basD || [], true, Math.max(RDJ.largeurRang(hautD || []), RDJ.largeurRang(basD || []), 1)) : '');
        return `<div class="pl-bloc pl-avec-cage">
          ${section(hautG, basG, true, colsG)}
          <div class="pl-cage" title="Cage d'escalier et ascenseur"><span>Escalier<br>Ascenseur</span></div>
          ${droite}
        </div>`;
      }
      return `<div class="pl-bloc">
        ${cote(a.hautLib)}
        <div class="pl-aile" style="--cols:${cols}">
          ${rang(a.haut)}
          <div class="pl-couloir"><span>Couloir</span></div>
          ${rang(a.bas)}
        </div>
        ${cote(a.basLib)}
      </div>`;
    };

    const etage = (e) => {
      const nos = RDJ.chambresEtage(e);
      const occ = nos.filter((n) => st[n] && (st[n].statut === 'depart' || st[n].statut === 'recouche')).length;
      return `<section class="pl-etage">
        <header><b>${esc(e.nom)}</b>${vierge ? `<span>${nos.length} chambres</span>` : `
          <span class="pl-taux ${niveauTaux(nos.length ? occ / nos.length : 0)}"><b>${pct(nos.length ? occ / nos.length : 0)}</b><i><i style="width:${nos.length ? Math.round((occ / nos.length) * 100) : 0}%"></i></i></span>
          <span>${occ} / ${nos.length} occupées</span>`}</header>
        <div class="pl-ailes">${e.ailes.map(aile).join('')}</div>
      </section>`;
    };

    const tuiles = [['Départs du jour', compte('depart'), 'depart'], ['Recouches', compte('recouche'), 'recouche'],
      ['Libres', compte('libre'), 'libre'], ['Sales', compte('sale'), 'sale'], ['Hors service', compte('hs'), 'hs']]
      .map(([l, v, k]) => `<div class="pl-tuile"><i class="pl-ech s-${k}"></i><span>${esc(l)}</span><b>${v}</b></div>`).join('');
    const legendeTypes = ctx.cfg.typesChambre
      .map((t) => `<span><i class="pl-type t-${esc(t.code)}">${esc(t.code)}</i>${esc(t.code === 'PMR' ? 'Adaptée PMR' : t.nom)}</span>`).join('');

    if (vierge) {
      return `
    <div class="feuille paysage plan vierge">
      <header class="r-tete">
        <div>
          <h1>PLAN DES CHAMBRES</h1>
          <div class="sous">${esc(ctx.cfg.hotel)}</div>
        </div>
        <div class="pl-date-vierge">Date : <i></i></div>
      </header>
      <div class="pl-etages">${etages.map(etage).join('')}</div>
      <footer class="r-legende">
        <b>Types de chambre :</b>
        <span class="leg-types">${legendeTypes}</span>
      </footer>
    </div>`;
    }

    return `
    <div class="feuille paysage plan">
      <header class="r-tete">
        <div>
          <h1>PLAN DES CHAMBRES</h1>
          <div class="sous">Nuit du ${esc(RDJ.dateFr(nuit))} au ${esc(RDJ.dateFr(demain))}  ·  ${esc(ctx.cfg.hotel)}  ·  statut de la feuille de chambre, corrections comprises</div>
        </div>
        <div class="pl-tuiles">${tuiles}</div>
      </header>
      <div class="pl-etages">${etages.map(etage).join('')}</div>
      <footer class="r-legende">
        <b>Légende :</b>
        ${STATUTS_PLAN.map(([k, l]) => `<span><i class="pl-ech s-${k}"></i>${esc(l)}</span>`).join('')}
        <span><i class="pl-np">€</i>Non payée</span>
        <span><i class="pl-grp">GRP</i>Client d'un groupe</span>
        <span><i class="pl-porte leg">${PORTE_SVG}</i>Porte communicante</span>
        <span class="leg-types">${legendeTypes}</span>
        <span><i class="pl-ech s-recouche aj"></i>Ajoutée à la main</span>
      </footer>
    </div>`;
  };

  /* ================= FEUILLE : FEMME DE CHAMBRE ================= */

  /** Triangle d'avertissement « ! » (état « À vérifier »), dessiné en SVG : net à l'impression, sans police d'icônes. */
  const TRIANGLE = '<svg class="tri-av" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L22.6 21 H1.4 Z" stroke-width="2.4" stroke-linejoin="round"/>'
    + '<rect x="10.7" y="8.6" width="2.6" height="7" rx="1"/><circle cx="12" cy="18.2" r="1.5"/></svg>';

  function texteCorrections(corrections) {
    const libelles = [['B', 'À BLANC'], ['R', 'RECOUCHE'], ['BR', 'BLANC RECOUCHE'], ['NPF', 'NE PAS FAIRE'], ['NPD', 'NE PAS DÉRANGER'], ['AV', 'À VÉRIFIER'], ['HS', 'HORS SERVICE'], ['X', 'NO SHOW']];
    const lignes = [];
    for (const [code, lib] of libelles) {
      const ch = Object.keys(corrections).filter((k) => corrections[k] === code).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
      if (ch.length) lignes.push(`<div>${code === 'AV' ? TRIANGLE : ''}<b>${lib} :</b> ${esc(ch.join(', '))}</div>`);
    }
    return lignes.length ? '<div class="f-corr-titre">CORRECTIONS DU JOUR</div>' + lignes.join('') : '';
  }

  /** Chambres bloquées par le rapport de maintenance, en HS sur la feuille (sans correction à la main),
      regroupées par motif : « Ménage (10) : 330, 333 à 335, 380 à 385 ». */
  /** Chambres bloquées par la maintenance et toujours hors service (non remises en service à la main). */
  const chambresBloquees = (ctx) =>
    Object.keys(ctx.etatsFdc).filter((k) => ctx.etatsFdc[k].bloquee && ctx.etatsFdc[k].etat === 'HS' && !ctx.etatsFdc[k].corrige);

  function texteBloquees(ctx) {
    const nos = chambresBloquees(ctx);
    if (!nos.length) return '';
    const groupes = RDJ.grouperBloquees(nos.map((k) => [k, ctx.etatsFdc[k].motif]));
    return `<div class="f-corr-titre">CHAMBRES BLOQUÉES (MAINTENANCE) · ${nos.length}</div>` +
      groupes.map((g) => `<div class="f-bloq"><b>${esc(g.motif)} (${g.chambres.length}) :</b> ${esc(RDJ.plagesChambres(g.chambres))}</div>`).join('');
  }

  /** opts.vierge : feuille sans date ni saisie, à remplir à la main. */
  V.feuilleFdc = function (ctx, opts) {
    const vierge = !!(opts && opts.vierge);
    const plan = ctx.cfg.planFdc;
    const nbLignes = Math.max(...plan.map((c) => c.length));
    const cpt = ctx.compteursFdc;
    const val = (n) => (vierge ? '' : n);
    // liste à cocher : par chambre N° · type · état en toutes lettres · case « Fait » · case « NV » ;
    // les chambres à faire à blanc (B, BR) ont le numéro et l'état hachurés
    const hLigne = Math.min(8.4, 124 / nbLignes);
    const ETATS = { B: 'BLANC', R: 'Recouche', BR: 'Blanc rec.', NPF: 'Ne pas faire', NPD: 'Ne pas déranger', AV: 'À vérifier', HS: 'HS' };
    const types = ctx.cfg.types || {};

    let corps = '';
    for (let i = 0; i < nbLignes; i++) {
      corps += `<tr style="height:${hLigne}mm">`;
      plan.forEach((col, ci) => {
        const cell = col[i];
        const sep = ci > 0 ? ' sep' : '';
        if (cell === undefined) { corps += `<td class="no${sep} vide"></td><td class="vide"></td><td class="vide"></td><td class="vide"></td><td class="vide"></td>`; return; }
        const no = typeof cell === 'string' ? cell : cell.no;
        const noire = typeof cell !== 'string' && cell.noir;
        const k = RDJ.normChambre(no);
        if (noire) { corps += `<td class="no${sep}">${esc(no)}</td><td class="noire"></td><td class="noire"></td><td class="noire"></td><td class="noire"></td>`; return; }
        const e = ctx.etatsFdc[k] || { etat: '', corrige: false };
        const etat = vierge ? '' : e.etat;
        const blanc = etat === 'B' || etat === 'BR';
        const nv = !vierge && ctx.fdc.nv[k];
        corps += `<td class="no${sep}${blanc ? ' blanc' : ''}"><b>${esc(no)}</b></td>` +
          `<td class="ty">${esc(types[k] || '')}</td>` +
          `<td class="etat clic${blanc ? ' blanc' : ''}${!vierge && e.corrige ? ' corrige' : ''}${etat === 'HS' ? ' hs' : ''}${etat === 'NPF' || etat === 'NPD' ? ' sans-menage' : ''}${etat === 'AV' ? ' verif' : ''}" data-fdc="etat" data-ch="${esc(k)}" title="${esc(ETATS[etat] || etat || 'libre')} : double-clic pour changer">${etat ? `${etat === 'AV' ? TRIANGLE : ''}<b>${esc(ETATS[etat] || etat)}</b>` : ''}</td>` +
          // « Fait » : rien à cocher pour une chambre hors service ou à ne pas faire (ne pas déranger : à faire plus tard)
          `<td class="fait">${vierge || (etat && etat !== 'HS' && etat !== 'NPF') ? '<i class="case"></i>' : ''}</td>` +
          `<td class="nv clic" data-fdc="nv" data-ch="${esc(k)}" title="Non vue : double-clic pour cocher"><i class="case${nv ? ' cochee' : ''}"></i></td>`;
      });
      corps += '</tr>';
    }
    const entetes = plan.map((_, ci) => `<th class="${ci > 0 ? 'sep' : ''}">N°</th><th>Type</th><th>État</th><th>Fait</th><th>NV</th>`).join('');
    // largeurs d'un bloc de 5 colonnes (en % du bloc), répétées pour chaque colonne du plan
    const larg = [19, 12, 45, 12, 12].map((p) => p / plan.length);
    const colonnes = plan.map(() => larg.map((p) => `<col style="width:${p}%">`).join('')).join('');

    return `
    <div class="feuille paysage fdc">
      <header class="f-tete">
        <div class="f-date">${vierge ? '' : esc(maj(titreJour(RDJ.jours(ctx.nuit, 1))))}</div>
        <div class="f-titre"><h1>FEUILLE DE CHAMBRE</h1><div>${esc(ctx.cfg.hotel)}</div></div>
        ${vierge ? '<div></div>' : (() => {
          // compteur : le TOTAL, puis seulement les états qui ne sont pas à 0
          const cols = [['TOTAL', cpt.total, ''], ['B', cpt.B, ''], ['R', cpt.R, ''], ['BR', cpt.BR, ''], ['NPF', cpt.NPF, 'Ne pas faire'],
            ['NPD', cpt.NPD, 'Ne pas déranger'], ['À VÉR.', cpt.AV, 'À vérifier'], ['HS', cpt.HS, '']].filter(([lib, n]) => lib === 'TOTAL' || n);
          return `<table class="f-cpt">
          <tr>${cols.map(([lib, , titre]) => `<th${titre ? ` title="${titre}"` : ''}>${lib}</th>`).join('')}</tr>
          <tr>${cols.map(([, n]) => `<td>${n}</td>`).join('')}</tr>
        </table>`;
        })()}
      </header>
      <table class="f-grille liste"><colgroup>${colonnes}</colgroup><thead><tr>${entetes}</tr></thead><tbody>${corps}</tbody></table>
      <div class="f-corr">
        <div class="f-corr-texte"><div class="f-corr-titre">REMARQUES</div>${vierge ? '' : texteCorrections(ctx.fdc.corrections) + texteBloquees(ctx)}</div>
        ${vierge ? '' : besoinsArrivees(ctx)}
      </div>
    </div>`;
  };

  /** Feuille de chambre, en bas à droite : chambres à préparer pour les arrivées du jour, par type
      (rapport des arrivées). Rien si le rapport n'est pas importé. */
  function besoinsArrivees(ctx) {
    const a = ctx.arrivees;
    if (!a) return '';
    // même présentation que le tableau des totaux en haut de la feuille ; les quatre types toujours présents (0 en grisé)
    const types = ctx.cfg.typesChambre;
    const nbAutres = Object.values(a.autres).reduce((s, n) => s + n, 0);
    // à préparer : départs du jour à faire pour loger les arrivées, une fois les chambres libres attribuées ;
    // manque : arrivées au-delà des libres et des départs (même calcul que la carte de l'accueil)
    const prep = ctx.aPreparer || {};
    const val = (code, cle) => (prep[code] ? prep[code][cle] : 0);
    const cols = [...types.map((t) => [t.code, a.parType[t.code] || 0]), ...(nbAutres ? [['Autre', nbAutres]] : [])];
    const totalPrep = cols.reduce((s, [c]) => s + val(c, 'aPreparer'), 0);
    const totalManque = cols.reduce((s, [c]) => s + val(c, 'manque'), 0);
    return `<div class="f-besoins">
        <div class="f-besoins-titre">Arrivées du ${esc(RDJ.dateFr(a.date).slice(0, 5))}</div>
        <table class="f-cpt f-arr">
          <tr><th>ARRIVÉES</th>${cols.map(([c]) => `<th>${esc(c)}</th>`).join('')}</tr>
          <tr><td>${a.total}</td>${cols.map(([, n]) => `<td${n ? '' : ' class="zero"'}>${n}</td>`).join('')}</tr>
          <tr class="prep" title="Départs du jour à préparer, une fois les chambres libres attribuées"><td>À PRÉPARER ${totalPrep}</td>${cols.map(([c]) => { const n = val(c, 'aPreparer'); return `<td${n ? '' : ' class="zero"'}>${c === 'Autre' ? '' : n}</td>`; }).join('')}</tr>
          ${totalManque ? `<tr class="manque"><td>MANQUE</td>${cols.map(([c]) => (val(c, 'manque') ? `<td class="oui">${val(c, 'manque')}</td>` : '<td></td>')).join('')}</tr>` : ''}
        </table>
      </div>`;
  }

  /* ================= FEUILLE : CUISSON PDJ ================= */

  V.feuillePdj = function (ctx) {
    const cfg = ctx.cfg;
    const q = (p) => RDJ.quantitePdj(p, ctx.pdjNombre, ctx.pdjType, cfg.coefLoisir);
    const cuisson = cfg.produitsPdj.filter((p) => p.groupe === 'cuisson');
    const autres = cfg.produitsPdj.filter((p) => p.groupe !== 'cuisson');
    // cuisson « 12 min · 180 °C »
    const fourneau = (p) => [p.cuisson, p.temp].filter(Boolean).map(esc).join(' · ');
    const parPlaque = cfg.piecesParPlaque;
    const pl = (n) => n + (n > 1 ? ' plaques' : ' plaque');
    // pièces d'une fournée en plaques : « 1 plaque + 4 », ou « 1 plaque » si elle n'est pas pleine
    const enPlaques = (n) => {
      const pleines = Math.floor(n / parPlaque), reste = n % parPlaque;
      return pleines === 0 ? pl(1) : pl(pleines) + (reste ? ' + ' + reste : '');
    };
    // une colonne par fournée, dans l'ordre de cuisson : viennoiseries réparties en fournées (chacune ses plaques) ;
    // autres produits en cuisson : tout pour la 1re fournée
    const parts = cuisson.map((p) => (p.viennoiserie
      ? RDJ.fournees(q(p), cfg.fournees.map((f) => f.part))
      : cfg.fournees.map((f, i) => (i === 0 ? q(p) : 0))));
    const derniere = cfg.fournees.length - 1;
    const sousTitre = (i) => (i === derniere ? 'seulement si le buffet baisse' : i === 0 ? '1re fournée' : (i + 1) + 'e fournée');
    const fournees = cfg.fournees.map((f, i) => {
      const items = cuisson.map((p, k) => ({ p, n: parts[k][i] })).filter((x) => x.n > 0);
      return `<section class="p-fo${i === derniere ? ' res' : ''}">
          <header><b>${esc(f.heure)}</b><span>${esc(sousTitre(i))}</span></header>
          <ul>${items.length ? items.map(({ p, n }) => `<li>
            <span class="pr">${esc(p.nom)}<small>${fourneau(p)}</small></span>
            <span class="qt"><b>${n}</b><small>${p.viennoiserie ? esc(enPlaques(n)) : n > 1 ? 'pièces' : 'pièce'}</small></span>
          </li>`).join('') : '<li class="rien">Rien à cuire</li>'}</ul>
          <footer><span>${items.length} produit${items.length > 1 ? 's' : ''}</span><span>Sorti <i class="case"></i></span></footer>
        </section>`;
    }).join('');
    return `
    <div class="feuille portrait pdj">
      <header class="p-tete">
        <div>
          <h1>CUISSON PDJ</h1>
          <div class="sous">${esc(cfg.hotel)}</div>
        </div>
      </header>

      <div class="p-entree">
        <div class="p-chiffre"><span>Petits déjeuners</span><b>${ctx.pdjNombre}</b><small>couverts</small></div>
        <div><span>Type de clientèle</span><b>${esc(maj(ctx.pdjType))}</b></div>
        <div><span>Pour la journée du</span><b>${esc(RDJ.dateFr(ctx.mep))}</b></div>
      </div>

      <h2 class="p-section"><i>1</i>Au four, par fournée</h2>
      <div class="p-four" style="grid-template-columns:repeat(${cfg.fournees.length}, 1fr)">${fournees}</div>
      <p class="p-fournees">Viennoiseries (plaque de ${parPlaque}) : ${cfg.fournees.slice(0, -1).map((f) => `${f.part} % à ${esc(f.heure)}`).join(', ')} ;
        <b>réserve (${cfg.fournees[derniere].part} %) à cuire seulement si le buffet baisse.</b></p>

      <h2 class="p-section"><i>2</i>Autres produits <small>pour ${esc(cfg.fournees[0].heure)}</small></h2>
      <div class="p-autres-liste">${autres.map((p) => `<div>
          <i class="case"></i>
          <span class="pr">${esc(p.nom)}${p.miseEnPlace || p.reco ? `<small>${esc([p.miseEnPlace, p.reco].filter(Boolean).join(' · '))}</small>` : ''}</span>
          <b>${q(p)}</b>
        </div>`).join('')}</div>

      <div class="p-note"><h3>Mise en place de la brioche</h3><p>${esc(cfg.noteBrioche)}</p></div>
      <p class="p-pied">Quantités = base pour 100 PDJ × nombre de PDJ, ajustées selon le type de clientèle (loisir +25 %, business réduit), arrondies au supérieur ; viennoiseries arrondies à la plaque entière.</p>
    </div>`;
  };

  /* ================= FEUILLE : RÉCAP ================= */

  /** Même présentation que la Cuisson PDJ : en-tête, chiffres encadrés, section numérotée, tableau arrondi.
      Une seule page A4 : les 31 dernières nuits, la plus récente en haut (tout l'historique : export .csv). */
  V.feuilleRecap = function (ctx) {
    const MAX = 31;
    const toutes = ctx.etat.recap;
    const n = toutes.length;
    const lignes = toutes.slice(-MAX).reverse();
    const sources = RDJ.colonnesSourcesRecap(ctx.cfg.sourcesReservation, lignes);
    const moy = (f) => (lignes.length ? lignes.reduce((s, l) => s + (f(l) || 0), 0) / lignes.length : 0);
    const arrondi = (x) => Math.round(x).toLocaleString('fr-FR');
    const periode = lignes.length
      ? (lignes.length > 1 ? 'du ' + RDJ.dateFr(lignes[lignes.length - 1].date) + ' au ' + RDJ.dateFr(lignes[0].date) : 'le ' + RDJ.dateFr(lignes[0].date))
      : '—';
    const nbCol = 7 + sources.length;
    const cellSrc = (l) => sources.map((s) => `<td class="src">${l.sources ? (l.sources[s.code] || 0) : '—'}</td>`).join('');
    return `
    <div class="feuille portrait recap">
      <header class="p-tete">
        <div>
          <h1>HISTORIQUE DES NUITS</h1>
          <div class="sous">${esc(ctx.cfg.hotel)}</div>
        </div>
      </header>

      <div class="p-entree">
        <div class="p-chiffre"><span>Nuits sur cette feuille</span><b>${lignes.length}</b><small>${n > MAX ? 'sur ' + n + ' enregistrées' : 'nuits'}</small></div>
        <div><span>Taux d'occupation moyen</span><b>${pct(moy((l) => l.taux))}</b></div>
        <div><span>Période</span><b class="petit">${esc(periode)}</b></div>
      </div>

      <h2 class="p-section"><i>1</i>Nuit par nuit <small>la plus récente en haut</small></h2>
      <table class="p-table h-nuits">
        <thead><tr><th class="g">Nuit du</th><th>Chambres</th><th>Clients</th><th>Départs</th><th>Recouches</th><th>PDJ</th><th>Occupation</th>
          ${sources.map((s) => `<th class="src">${esc(s.code.slice(0, 5))}</th>`).join('')}</tr></thead>
        <tbody>${lignes.length ? lignes.map((l) => `<tr>
          <td class="g">${esc(maj(l.jour.slice(0, 3)))}. ${esc(RDJ.dateFr(l.date))}</td>
          <td>${l.chambres}</td><td>${l.clients}</td><td>${l.departs}</td><td>${l.recouches}</td><td>${l.pdj}</td>
          <td class="taux"><b>${pct(l.taux)}</b></td>${cellSrc(l)}
        </tr>`).join('') : `<tr><td colspan="${nbCol}" class="vide">Aucune nuit enregistrée.</td></tr>`}</tbody>
        ${lignes.length > 1 ? `<tfoot><tr><td class="g">Moyenne</td><td>${arrondi(moy((l) => l.chambres))}</td><td>${arrondi(moy((l) => l.clients))}</td>
          <td>${arrondi(moy((l) => l.departs))}</td><td>${arrondi(moy((l) => l.recouches))}</td><td>${arrondi(moy((l) => l.pdj))}</td>
          <td class="taux"><b>${pct(moy((l) => l.taux))}</b></td>${sources.map(() => '<td></td>').join('')}</tr></tfoot>` : ''}
      </table>
      <p class="p-pied">Une ligne par nuit importée. Chambres par source de réservation : ${sources.map((s) => esc(s.code.slice(0, 5)) + ' = ' + esc(s.nom)).join(', ')} (« — » : non enregistrée cette nuit-là).
        ${n > MAX ? 'Les nuits plus anciennes sont dans l\'export pour Excel (.csv).' : ''}</p>
    </div>`;
  };

  /* ================= DESSIN DE L'HÔTEL (en-tête de l'accueil) =================
     Illustration originale : hôtel de nuit à deux ailes autour d'un campanile. */
  function dessinHotel() {
    const TOIT = '#1c2a48';
    const fenetres = (x0, n, lignes) => lignes.map((motif, li) =>
      Array.from({ length: n }, (_, i) => {
        const allumee = motif[i % motif.length] === '1';
        return `<rect x="${x0 + i * 20}" y="${96 + li * 24}" width="12" height="14" rx="1.5" fill="${allumee ? '#ffd36b' : '#ead8c6'}" stroke="${TOIT}" stroke-opacity=".35" stroke-width=".8"/>` +
          `<line x1="${x0 + i * 20 + 6}" y1="${96 + li * 24}" x2="${x0 + i * 20 + 6}" y2="${110 + li * 24}" stroke="${TOIT}" stroke-opacity=".25" stroke-width=".8"/>`;
      }).join('')).join('');
    return `
    <svg viewBox="0 0 300 172" aria-hidden="true">
      <defs>
        <mask id="croissant"><circle cx="262" cy="30" r="13" fill="#fff"/><circle cx="269" cy="25" r="11" fill="#000"/></mask>
        <linearGradient id="mur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf1e4"/><stop offset="1" stop-color="#fbf1e4"/></linearGradient>
      </defs>
      <circle cx="262" cy="30" r="13" fill="#fff4dc" mask="url(#croissant)"/>
      <g fill="#fff">
        <circle cx="210" cy="18" r="1.3" opacity=".85"/><circle cx="236" cy="52" r="1" opacity=".7"/>
        <circle cx="286" cy="58" r="1.2" opacity=".8"/><circle cx="188" cy="40" r=".9" opacity=".6"/>
        <circle cx="40" cy="30" r="1.1" opacity=".7"/><circle cx="84" cy="14" r=".9" opacity=".6"/>
      </g>
      <ellipse cx="150" cy="158" rx="146" ry="12" fill="#5e0b14" opacity=".28"/>

      <!-- aile gauche -->
      <rect x="18" y="86" width="96" height="66" fill="url(#mur)"/>
      <polygon points="10,88 66,60 122,88" fill="${TOIT}"/>
      ${fenetres(28, 4, ['1011', '0110'])}

      <!-- aile droite -->
      <rect x="170" y="86" width="112" height="66" fill="url(#mur)"/>
      <polygon points="162,88 226,60 290,88" fill="${TOIT}"/>
      ${fenetres(180, 5, ['10110', '01101'])}

      <!-- campanile central -->
      <rect x="116" y="44" width="52" height="108" fill="url(#mur)"/>
      <polygon points="108,46 142,8 176,46" fill="${TOIT}"/>
      <path d="M131 70 v-9 a11 11 0 0 1 22 0 v9 z" fill="${TOIT}"/>
      <circle cx="142" cy="64" r="3.4" fill="#ffd36b"/>
      <rect x="125" y="86" width="34" height="12" rx="2" fill="#157f77"/>
      <text x="142" y="94.6" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="700" fill="#fff" letter-spacing=".8">HÔTEL</text>
      <rect x="124" y="112" width="36" height="6" rx="2" fill="#157f77"/>
      <path d="M131 152 v-20 a11 11 0 0 1 22 0 v20 z" fill="#ffd36b" stroke="${TOIT}" stroke-width="1.6"/>
      <line x1="142" y1="122" x2="142" y2="152" stroke="${TOIT}" stroke-width="1" opacity=".5"/>

      <!-- arbustes -->
      <g fill="${TOIT}" opacity=".55">
        <ellipse cx="22" cy="150" rx="14" ry="9"/><ellipse cx="112" cy="151" rx="9" ry="6"/>
        <ellipse cx="172" cy="151" rx="9" ry="6"/><ellipse cx="284" cy="150" rx="15" ry="9"/>
      </g>
    </svg>`;
  }

  /* ================= ÉCRANS ================= */

  const ICONE_IMPRIMANTE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>';
  // feuilles possibles pour « Imprimer tout » (Réglages → Impressions de la nuit)
  const FEUILLES_NUIT = [
    ['rapport', 'Rapport du jour'],
    ['fdc', 'Feuille de chambre'],
    ['pdj', 'Cuisson PDJ'],
    ['plan', 'Plan de chambre'],
    ['recap', 'Historique'],
  ];
  /** « Rapport ×1 · feuille de chambre ×5 · … » selon les feuilles cochées ('' si aucune). */
  function texteImpressionNuit(cfg, sansQuantites) {
    const nb = { rapport: 1, fdc: cfg.nbExemplairesFdc, pdj: 1, plan: 1, recap: 1 };
    const noms = { rapport: 'Rapport', fdc: 'feuille de chambre', pdj: 'cuisson PDJ', plan: 'plan de chambre', recap: 'historique' };
    // recto verso : les feuilles de chambre passent en dernier, chacune seule sur sa feuille (voir app.js)
    const ordre = cfg.rectoVerso ? [...FEUILLES_NUIT.filter(([k]) => k !== 'fdc'), ...FEUILLES_NUIT.filter(([k]) => k === 'fdc')] : FEUILLES_NUIT;
    const texte = ordre.filter(([k]) => cfg.impressionNuit[k]).map(([k]) => noms[k] + (sansQuantites ? '' : ' ×' + nb[k])).join(' · ');
    return texte && cfg.rectoVerso ? texte + ' · recto verso' : texte;
  }

  /** Accueil, sous l'en-tête : carte « Nouvelle version disponible » (js/maj.js), ouverte par la pastille de la
      barre du haut ou par « Mettre à jour ». Une ligne par version, avec le type de ses changements ;
      le détail du Change log se déplie. */
  const TYPES_MAJ = { correction: 'Correction', nouveau: 'Nouveau', amelioration: 'Amélioration' };
  function carteMaj(ctx) {
    const m = ctx.maj;
    if (!m || m.etat !== 'dispo' || !m.ouvert) return '';
    const etiquette = (t) => `<span class="mc-tag mc-${esc(t)}">${esc(TYPES_MAJ[t] || t)}</span>`;
    const lignes = m.nouveautes.map((v) => {
      const types = Object.keys(TYPES_MAJ).filter((t) => (v.changements || []).some(([x]) => x === t));
      return `<li>
          <div class="mc-ligne"><b class="mc-version">${esc(v.version)}</b>${types.map(etiquette).join('')}<span>${esc(v.titre)}</span></div>
          ${(v.changements || []).length ? `<details><summary>Détail</summary><ul>${v.changements.map(([t, x]) => `<li>${etiquette(t)}${esc(x)}</li>`).join('')}</ul></details>` : ''}
        </li>`;
    }).join('');
    return `
      <section class="maj-carte" aria-label="Nouvelle version disponible">
        <header class="mc-tete">
          <span class="mc-etoile" aria-hidden="true">✦</span>
          <h2>Nouvelle version disponible</h2>
          <span class="mc-versions">${esc(RDJ.VERSION || '')} → ${esc(m.version)}</span>
        </header>
        <ol class="mc-liste">${lignes}</ol>
        <footer class="mc-pied">
          <span class="mc-rassure">Vos données et le dossier « save » ne sont pas touchés · retour en arrière possible</span>
          <button class="btn" data-action="maj-plus-tard">Plus tard</button>
          <button class="btn primaire" data-action="maj-installer">Installer la ${esc(m.version)}</button>
        </footer>
      </section>`;
  }

  /* ---------- Accueil : les six cartes des chiffres (deux rangées de trois) ----------
     Même squelette partout : bandeau de couleur (titre + repère), grand chiffre et contexte, barre de
     répartition, petit tableau de quatre lignes aligné en bas. Rangée du haut : les chambres (Occupation,
     Disponibles après départ, Arrivées) ; rangée du bas : Mouvements, Petits déjeuners, Paiements.
     Un clic sur une carte ouvre l'onglet correspondant. */
  const plur = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const pctBarre = (n, total) => (total > 0 ? Math.max(0, Math.min(100, (n / total) * 100)).toFixed(1) : 0);

  /** Une carte. o : { cle, vue, titre, repere, info, nombre, nombreCls, texte, barre, legende, entetes, lignes }
      lignes : [{ cellules: [html…], cls, titre }] ; barre : [[pourcentage, n° de teinte 1 à 4]]. */
  function carteAccueil(o) {
    const lien = o.vue ? ` role="link" tabindex="0" data-vue-aller="${o.vue}"` : '';
    return `
      <section class="ac ac-${o.cle}"${lien} title="${esc(o.info || '')}">
        <header class="ac-tete"><span>${esc(o.titre)}</span>${o.repere ? `<em>${o.repere}</em>` : ''}</header>
        <div class="ac-corps">
          <div class="ac-hero"><b class="${o.nombreCls || ''}">${o.nombre}</b><span>${o.texte || ''}</span></div>
          ${o.legende ? `<div class="ac-legende">${o.legende}</div>` : ''}
          <div class="ac-barre">${(o.barre || []).map(([p, t]) => `<i class="t${t}" style="width:${p}%"></i>`).join('')}</div>
          <table class="ac-tab">
            ${o.entetes ? `<thead><tr>${o.entetes.map((e) => `<th>${e}</th>`).join('')}</tr></thead>` : ''}
            <tbody>${o.lignes.map((l) => `<tr${l.cls ? ` class="${l.cls}"` : ''}${l.titre ? ` title="${esc(l.titre)}"` : ''}>${l.cellules.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      </section>`;
  }

  function cartesAccueil(ctx) {
    const c = ctx.chiffres;
    const imp = !!ctx.imp;
    const types = ctx.cfg.typesChambre;
    const pt = ctx.parType || {};
    const T = (code) => pt[code] || { total: 0, occupees: 0, departs: 0, recouches: 0, libres: 0, aFaire: 0, dispo: 0 };
    const somme = (cle) => types.reduce((s, t) => s + T(t.code)[cle], 0) + (pt[''] ? pt[''][cle] : 0);
    const d = (n) => `<span class="d">${n}</span>`;
    const nb = (n) => (imp ? n : '—');
    const totalPlan = ctx.cfg.nbChambres;

    // 1. Occupation
    const occupation = carteAccueil({
      cle: 'occ', vue: 'plan', titre: 'Occupation', repere: imp ? Math.round(c.taux * 100) + ' %' : 'en attente',
      info: 'Chambres occupées cette nuit, par type — ouvrir le plan de chambre',
      nombre: nb(c.chambres),
      texte: `/ ${totalPlan} chambres${imp ? ` · ${plur(c.clients, 'client')} · ${plur(chambresBloquees(ctx).length, 'bloquée')}` : ''}`,
      barre: types.map((t, i) => [pctBarre(T(t.code).occupees, totalPlan), i + 1]),
      entetes: ['Type', 'Occupées', 'Libres'],
      lignes: types.map((t) => ({ titre: t.nom, cellules: [esc(t.code), imp ? `${T(t.code).occupees} ${d('/ ' + T(t.code).total)}` : d('— / ' + T(t.code).total), d(nb(T(t.code).libres))] })),
    });

    // 2. Disponibles après départ : chambres libres + départs (et chambres sales), par type
    const dispo = somme('dispo'), libres = somme('libres'), aFaire = somme('aFaire');
    const disponibles = carteAccueil({
      cle: 'dispo', vue: 'fdc', titre: 'Disponibles après départ', repere: imp ? dispo + ' ch.' : '',
      info: 'Chambres disponibles une fois les départs faits : libres + départs du jour (et chambres sales), sans recouches ni hors service — ouvrir la feuille de chambre',
      nombre: nb(dispo), texte: 'chambres libres une fois les départs faits',
      legende: '<span><i class="t4"></i>déjà libres</span><span><i class="t1"></i>départs</span>',
      barre: [[pctBarre(libres, dispo), 4], [pctBarre(aFaire, dispo), 1]],
      entetes: ['Type', 'Libres', 'Départs', 'Dispo'],
      lignes: types.map((t) => ({ titre: t.nom, cellules: [esc(t.code), d(nb(T(t.code).libres)), d(nb(T(t.code).aFaire)), nb(T(t.code).dispo)] })),
    });

    // 3. Arrivées (rapport des arrivées) : arrivées, disponibles et départs à préparer par type
    const a = ctx.arrivees, prep = ctx.aPreparer || {};
    const manqueTotal = a ? types.reduce((s, t) => s + (prep[t.code] ? prep[t.code].manque : 0), 0) : 0;
    const prepTotal = a ? types.reduce((s, t) => s + (prep[t.code] ? prep[t.code].aPreparer : 0), 0) : 0;
    const typesManque = a ? types.filter((t) => prep[t.code] && prep[t.code].manque).map((t) => `${prep[t.code].manque} en ${t.code}`) : [];
    const nbAutres = a ? Object.values(a.autres).reduce((s, n) => s + n, 0) : 0;
    const resteApres = a ? types.reduce((s, t) => s + Math.max(0, T(t.code).dispo - (a.parType[t.code] || 0)), 0) : 0;
    const arrivees = carteAccueil({
      cle: 'arr', vue: 'fdc', titre: a ? `Arrivées du ${RDJ.dateFr(a.date).slice(0, 5)}` : 'Arrivées',
      repere: a ? `${prepTotal} à préparer` : 'à importer',
      info: a ? `Arrivées du ${titreJour(a.date)} : les chambres libres d'abord, puis les départs à préparer — ouvrir la feuille de chambre` : 'Importer le rapport des arrivées pour voir les chambres à préparer',
      nombre: a ? a.total : '—', texte: a
        ? `${a.total > 1 ? 'chambres' : 'chambre'} · ${resteApres} encore dispo après${typesManque.length ? ` · <b class="rouge">manque ${esc(typesManque.join(', '))}</b>` : ''}${nbAutres ? ` · ${nbAutres} de type inconnu` : ''}`
        : 'rapport des arrivées non importé',
      barre: a ? [[pctBarre(a.total - nbAutres - manqueTotal, dispo || 1), 2], [pctBarre(manqueTotal, dispo || 1), 'r']] : [],
      // « Après arr. » : chambres encore disponibles une fois les arrivées logées (0 s'il en manque)
      entetes: ['Type', 'Arrivées', 'Dispo', 'À préparer', '<span title="Chambres encore disponibles après les arrivées">Après arr.</span>'],
      lignes: types.map((t) => {
        const p = prep[t.code];
        if (!a) return { titre: t.nom, cellules: [esc(t.code), d('—'), d(nb(T(t.code).dispo)), d('—'), d(nb(T(t.code).dispo))] };
        const n = a.parType[t.code] || 0;
        const reste = Math.max(0, T(t.code).dispo - n);
        return {
          cls: p && p.manque ? 'manque' : '',
          titre: `${t.nom} : ${plur(n, 'arrivée')}, ${plur(T(t.code).dispo, 'chambre')} disponible${T(t.code).dispo > 1 ? 's' : ''}${p ? `, ${p.aPreparer} départ${p.aPreparer > 1 ? 's' : ''} à préparer${p.manque ? ', manque ' + p.manque : ''}` : ''}, ${reste} encore disponible${reste > 1 ? 's' : ''} après les arrivées`,
          cellules: [esc(t.code), String(n), d(T(t.code).dispo), p ? (p.manque ? `${p.aPreparer} · manque ${p.manque}` : String(p.aPreparer)) : '0', String(reste)],
        };
      }),
    });

    // 4. Départs : départs du jour et recouches par type
    const departs = carteAccueil({
      cle: 'mvt', vue: 'fdc', titre: 'Départs', repere: imp ? plur(c.recouches, 'recouche') : '',
      info: 'Départs du jour et recouches, par type — ouvrir la feuille de chambre',
      nombre: nb(c.departs), texte: imp ? `départ${c.departs > 1 ? 's' : ''} · ${plur(c.recouches, 'recouche')}` : 'départs',
      barre: [[pctBarre(c.departs, c.chambres), 1], [pctBarre(c.recouches, c.chambres), 4]],
      entetes: ['Type', 'Départs', 'Recouches'],
      lignes: types.map((t) => ({ titre: t.nom, cellules: [esc(t.code), nb(T(t.code).departs), d(nb(T(t.code).recouches))] })),
    });

    // 5. Petits déjeuners : couverts, viennoiseries et pains à cuire
    const cfg = ctx.cfg;
    const q = (id) => { const p = cfg.produitsPdj.find((x) => x.id === id); return p ? RDJ.quantitePdj(p, ctx.pdjNombre, ctx.pdjType, cfg.coefLoisir) : 0; };
    const plaques = cfg.produitsPdj.filter((p) => p.viennoiserie).reduce((s, p) => s + RDJ.plaques(RDJ.quantitePdj(p, ctx.pdjNombre, ctx.pdjType, cfg.coefLoisir), cfg.piecesParPlaque), 0);
    const nomType = { business: 'Business', loisir: 'Loisir', mixte: 'Mixte' }[ctx.pdjType] || '';
    const pdj = carteAccueil({
      cle: 'pdj', vue: 'pdj', titre: 'Petits déjeuners', repere: esc(nomType),
      info: 'Couverts du petit déjeuner et quantités à cuire — ouvrir la cuisson PDJ',
      nombre: nb(ctx.pdjNombre), texte: `couvert${ctx.pdjNombre > 1 ? 's' : ''}${ctx.pdjManuel ? ' (saisis à la main)' : ''} · ${plur(plaques, 'plaque')} de viennoiseries`,
      barre: cfg.fournees.map((f, i) => [f.part, i + 1]),
      lignes: [['Croissants', q('croissant')], ['Pains au chocolat', q('painchoc')], ['Baguettes signature', q('baguette')], ['Mini-crêpes', q('crepes')]]
        .map(([lib, n]) => ({ cellules: [esc(lib), nb(n)] })),
    });

    // 6. Paiements : chambres non payées et montants à encaisser
    const nonPayees = c.nonPayees.length + c.groupeNonPayees.length;
    const paiements = carteAccueil({
      cle: 'pay', vue: 'rapport', titre: 'Paiements', repere: c.totalDu !== null ? esc(RDJ.formatMontant(c.totalDu)) + ' dus' : '',
      info: 'Chambres non payées et départs à encaisser — ouvrir le rapport du jour',
      nombre: nb(nonPayees), nombreCls: imp ? (nonPayees ? 'rouge' : 'vert') : '',
      texte: `chambre${nonPayees > 1 ? 's' : ''} non payée${nonPayees > 1 ? 's' : ''}`,
      barre: [[pctBarre(nonPayees, c.chambres), 'r']],
      lignes: [
        ['Départs à encaisser', c.aEncaisser.length],
        ['Restent (recouches)', c.nonPayeesRestent.length],
        [`Groupes (${plur(c.groupeNonPayees.length, 'chambre')})`, c.groupes.length],
        ['Total dû', c.totalDu !== null ? esc(RDJ.formatMontant(c.totalDu)) : (imp ? '<span class="d">rapport des départs</span>' : '—')],
      ].map(([lib, n]) => ({ cellules: [esc(lib), imp ? n : '—'] })),
    });

    // rangée du haut : Occupation, Départs, Disponibles après départ ; rangée du bas : Arrivées, Petits déjeuners, Paiements
    return `<div class="acc-cartes">${occupation}${departs}${disponibles}${arrivees}${pdj}${paiements}</div>`;
  }

  V.ecranAccueil = function (ctx) {
    const c = ctx.chiffres;
    const imp = ctx.imp;
    const tuile = (lib, v, mod) => `<div class="tuile${mod ? ' ' + mod : ''}"><span>${esc(lib)}</span><b>${v}</b></div>`;
    const sauv = ctx.etat.derniereSauvegarde;
    const joursSansSauv = sauv ? RDJ.ecartJours(RDJ.aujourdhui(), sauv.slice(0, 10)) : null;
    const alerteSauv = ctx.etat.recap.length > 0 && (sauv === null || joursSansSauv >= 7);

    const demain = RDJ.jours(ctx.nuit, 1);
    const taux = Math.min(1, c.taux);
    const CIRC = 2 * Math.PI * 52;

    // zone de dépôt unique : les trois rapports d'un coup (ou un seul), reconnus tout seuls ;
    // une pastille par rapport : importé (menthe), à importer (beurre), facultatif absent (pointillé)
    const heure = (r) => `${esc(RDJ.dateFr(r.importeLe.slice(0, 10)))} à ${esc(r.importeLe.slice(11, 16))}`;
    const nbBloquees = chambresBloquees(ctx).length;
    const pastilleImport = (fait, nom, detail, titre, obligatoire) => `<span class="dz-pastille ${fait ? 'fait' : obligatoire ? 'manque' : 'option'}"${titre ? ` title="${titre}"` : ''}>${fait ? '✓ ' : ''}${esc(nom)} · ${detail}</span>`;
    // à partir de 23 h, les rapports importés avant ne s'affichent plus dans la zone (nouveau service de nuit)
    const duService = (r) => (RDJ.importDuService(r) ? r : null);
    const zImp = duService(imp), zSoldes = duService(ctx.soldes), zMaint = duService(ctx.maintenance), zArr = duService(ctx.arrivees);
    const zoneImport = `
      <button type="button" class="acc-depot-zone${zImp ? ' rempli' : ''}" data-action="importer">
        <span class="dz-icone" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg></span>
        <b class="dz-titre">${zImp ? 'Déposez de nouveaux rapports ici pour mettre à jour, ou cliquez pour les choisir' : 'Déposez les rapports de la nuit ici, ou cliquez pour les choisir'}</b>
        <span class="dz-aide">Rapport clients présents, des départs, de maintenance et des arrivées, exportés en français ou en anglais : un seul ou plusieurs à la fois, ils sont reconnus tout seuls.</span>
        <span class="dz-pastilles">
          ${pastilleImport(zImp, 'Clients présents', zImp ? `${zImp.reservations.length} ch. · ${heure(zImp)}` : 'à importer', zImp ? esc(zImp.fichier) : '', true)}
          ${pastilleImport(zSoldes, 'Départs', zSoldes ? (c.totalDu !== null ? esc(RDJ.formatMontant(c.totalDu)) + ' dus' : 'importé ' + heure(zSoldes)) : 'facultatif', zSoldes ? esc(zSoldes.fichier) : '')}
          ${pastilleImport(zMaint, 'Maintenance', zMaint ? `${nbBloquees} bloquée${nbBloquees > 1 ? 's' : ''}` : 'facultatif', zMaint ? esc(zMaint.fichier) : '')}
          ${pastilleImport(zArr, 'Arrivées', zArr ? `${zArr.total} le ${esc(RDJ.dateFr(zArr.date))}` : 'facultatif', zArr ? esc(zArr.fichier) : '')}
        </span>
      </button>`;
    return `
    <section class="ecran accueil">
      <header class="hero ${imp ? niveauTaux(c.taux) : 'attente'}">
        <div class="hero-texte">
          <div class="hero-hotel">${esc(ctx.cfg.hotel)}</div>
          <h1 class="hero-date">${esc(maj(RDJ.dateLongue(demain)))}</h1>
          <div class="hero-sous">Nuit du ${esc(RDJ.dateFr(ctx.nuit))} au ${esc(RDJ.dateFr(demain))}</div>
          <div class="hero-pastilles">
            <span class="pastille">${imp
              ? `<i class="point ok"></i>Import du ${esc(RDJ.dateFr(imp.importeLe.slice(0, 10)))} à ${esc(imp.importeLe.slice(11, 16))}<em>${esc(imp.fichier)}</em>`
              : '<i class="point"></i>Aucune donnée importée'}</span>
            ${ctx.dateManuelle ? '<button class="pastille bouton" data-action="date-auto">↺ Date automatique</button>' : ''}
          </div>
        </div>
        <div class="hero-dessin">${dessinHotel()}</div>
        <div class="hero-anneau" role="img" aria-label="Taux d'occupation ${pct(c.taux)}">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" class="anneau-fond"></circle>
            <circle cx="60" cy="60" r="52" class="anneau-val" stroke-dasharray="${(taux * CIRC).toFixed(1)} ${CIRC.toFixed(1)}" transform="rotate(-90 60 60)"></circle>
          </svg>
          <div class="anneau-texte"><b>${pct(c.taux)}</b><span>${c.chambres} / ${ctx.cfg.nbChambres} ch.</span></div>
          <div class="anneau-lib">${imp ? 'Occupation ' + { haut: 'forte', moyen: 'moyenne', bas: 'faible' }[niveauTaux(c.taux)] : 'En attente'}</div>
        </div>
      </header>

      ${carteMaj(ctx)}

      <!-- impressions de la nuit juste sous l'en-tête, pour y accéder tout de suite -->
      <section class="acc-impr" aria-label="Impressions de la nuit">
        <div class="acc-impr-pastilles">
          <button type="button" class="impr-tout" data-action="imprimer-tout" title="${esc(texteImpressionNuit(ctx.cfg, true) || 'Aucune feuille choisie : voir Réglages')}">
            ${ICONE_IMPRIMANTE}<b>Tout imprimer</b><small>${esc(texteImpressionNuit(ctx.cfg, true) || 'aucune feuille choisie')}</small>
          </button>
          ${FEUILLES_NUIT.map(([k, lib]) => `<button type="button" class="impr-feuille f-${k}" data-action="apercu-${k}" title="Aperçu puis impression : ${esc(lib)}">${esc(lib)}${k === 'fdc' ? ' ×' + ctx.cfg.nbExemplairesFdc : ''}</button>`).join('')}
        </div>
      </section>

      ${zoneImport}

      ${cartesAccueil(ctx)}

      ${alerteSauv ? `<div class="bandeau-sauv">Les données sont gardées dans ce navigateur. ${sauv ? 'Dernière sauvegarde il y a ' + joursSansSauv + ' jours.' : 'Aucune sauvegarde faite pour l\'instant.'}
        <button class="btn" data-action="sauvegarder">Sauvegarder (.json)</button></div>` : ''}

      <details class="me-bloc"${V.modeEmploiReduit ? '' : ' open'}>
        <summary><h3>Mode d'emploi</h3><span class="me-bascule"></span></summary>
        <div class="me-grille">
          <div class="me-colonne">
            <h4>Chaque nuit</h4>
            <ol class="me-etapes">
              <li><i>1</i><div><b>Importer les rapports de la nuit</b><span>Déposez-les dans la zone de l'accueil (ou n'importe où dans la fenêtre), ou cliquez sur la zone pour les choisir : un seul ou les trois à la fois, dans n'importe quel ordre. Les exports en français comme en anglais sont reconnus.</span></div></li>
              <li><i>2</i><div><b>Rapports facultatifs</b><span>Rapport des départs : le montant dû s'affiche dans l'encadré « À encaisser » du rapport. Rapport de maintenance : les chambres bloquées passent hors service sur le plan et la feuille de chambre. Rapport des arrivées : le nombre d'arrivées par type de chambre s'affiche sur l'accueil.</span></div></li>
              <li><i>3</i><div><b>Vérifier et corriger</b><span>Rapport, feuille de chambre, plan, cuisson PDJ et historique se mettent à jour et sont enregistrés tout seuls.</span></div></li>
              <li><i>4</i><div><b>Imprimer</b><span>Depuis chaque onglet, ou avec les pastilles d'impression de l'accueil : « Tout imprimer » ou une seule feuille. Pour un PDF : imprimante « Enregistrer au format PDF ».</span></div></li>
            </ol>
          </div>
          <div class="me-colonne">
            <h4>Corrections au double-clic</h4>
            <ul class="me-astuces">
              <li><b>Rapport</b><span>sur « Statut », « PDJ » ou « Payé » d'une chambre ; sur le numéro de chambre pour la passer en no show ; « + Ajouter une chambre » pour une arrivée après l'export.</span></li>
              <li><b>Feuille de chambre</b><span>sur la case d'une chambre : vide → B → R → BR → Ne pas faire → Ne pas déranger → À vérifier → HS → vide ; sur NV pour cocher.</span></li>
              <li><b>Plan de chambre</b><span>sur une chambre libre : libre → sale → hors service → libre.</span></li>
            </ul>
            <p class="me-sauv"><b>Sauvegarde</b> Les données restent dans ce navigateur, sur ce poste : faites régulièrement une sauvegarde (Réglages → « Sauvegarder (.json) », rangée dans le dossier « save » de l'appli).</p>
          </div>
        </div>
      </details>

      <footer class="acc-pied">
        <span class="acc-pied-logo"><img src="img/logo-campanile.png" alt="Campanile"></span>
        <ul class="acc-horaires" aria-label="Horaires clés">
          ${ctx.cfg.horaires.filter((h) => ctx.cfg.horairesValeurs[h.id]).map((h) => `
            <li><span>${esc(h.nom)}</span><b>${esc(ctx.cfg.horairesValeurs[h.id])}</b></li>`).join('')}
        </ul>
        <span class="acc-pied-version"><span title="Reproduction, modification ou diffusion interdites sans autorisation (fichier LICENSE)">© 2026 · tous droits réservés</span> · version ${esc(RDJ.VERSION || '')}${RDJ.maj && RDJ.maj.possible()
          ? ` <button class="acc-pied-retour" data-action="maj-revenir" title="Remettre la version gardée avant la dernière mise à jour">Version précédente</button>` : ''}</span>
      </footer>
    </section>`;
  };
  // mode d'emploi de l'accueil replié ou non (retenu sur ce poste, voir app.js)
  try { V.modeEmploiReduit = localStorage.getItem('rdj.modeEmploi') === 'reduit'; } catch (e) { V.modeEmploiReduit = false; }

  const papier = (html) => `<div class="papier">${html}</div>`;

  /** En-tête commun des onglets : titre, sous-titre (nuit / aide) et boutons. */
  const teteEcran = (couleur, titre, sous, aide, boutons) => `
      <header class="ecran-tete et-${couleur}">
        <div class="et-texte">
          <h2>${esc(titre)}</h2>
          ${sous ? `<p class="et-sous">${sous}</p>` : ''}
          ${aide ? `<p class="et-aide">${aide}</p>` : ''}
        </div>
        <div class="outils">${boutons || ''}</div>
      </header>`;
  const nuitTexte = (ctx) => `Nuit du ${esc(RDJ.dateFr(ctx.nuit))} au ${esc(RDJ.dateFr(RDJ.jours(ctx.nuit, 1)))}`;

  V.ecranRapport = (ctx) => `
    <section class="ecran">
      ${teteEcran('rapport', 'Rapport du jour', nuitTexte(ctx),
        'Double-clic sur <b>Statut</b>, <b>PDJ</b> ou <b>Payé</b> d\'une chambre pour la modifier, ou sur une chambre ajoutée pour rouvrir sa fiche.', `
        <button class="btn primaire" data-action="apercu-rapport">Imprimer le rapport</button>
        <button class="btn" data-action="ajouter-chambre" ${ctx.raw.length ? '' : 'disabled'}>+ Ajouter une chambre</button>
        <button class="btn" data-action="annuler-modifs" ${ctx.modifs.length || ctx.ajouts.length ? '' : 'disabled'}>Annuler les modifications</button>`)}
      ${papier(V.feuilleRapport(ctx))}
    </section>`;

  V.ecranPlan = (ctx) => `
    <section class="ecran">
      ${teteEcran('plan', 'Plan de chambre', nuitTexte(ctx),
        'Double-clic sur une chambre libre : libre → <b>sale</b> → <b>hors service</b> → libre, reporté aussitôt sur la feuille de chambre. Survol d\'une chambre : détail.', `
        <button class="btn primaire" data-action="apercu-plan">Imprimer le plan</button>
        <button class="btn" data-action="apercu-plan-vierge">Plan vierge</button>`)}
      ${ctx.raw.length ? '' : '<div class="bandeau-sauv">Aucune donnée importée : toutes les chambres apparaissent libres.</div>'}
      ${papier(V.feuillePlan(ctx))}
    </section>`;

  V.ecranFdc = (ctx) => `
    <section class="ecran">
      ${teteEcran('fdc', 'Feuille de chambre', nuitTexte(ctx),
        'Double-clic sur la case d\'une chambre : vide → B → R → BR → Ne pas faire → Ne pas déranger → À vérifier → HS → vide.', `
        <button class="btn primaire" data-action="apercu-fdc">Imprimer la feuille (${ctx.cfg.nbExemplairesFdc} ex.)</button>
        <button class="btn" data-action="apercu-fdc-vierge">Feuille vierge</button>
        <button class="btn" data-action="annuler-corrections" ${Object.keys(ctx.fdc.corrections).length ? '' : 'disabled'}>Annuler les corrections</button>`)}
      ${ctx.horsPlan.length ? `<div class="bandeau-sauv">Chambres de l'import absentes de la feuille : ${esc(ctx.horsPlan.join(', '))}</div>` : ''}
      ${papier(V.feuilleFdc(ctx))}
    </section>`;

  /** Feuille « Buffet PDJ » : croquis du buffet vu de dessus (js/buffet.js), A4 paysage. */
  V.feuilleBuffet = (ctx) => `
    <div class="feuille paysage buffet">
      <header class="b-tete">
        <div><h1>BUFFET PDJ</h1><div class="sous">Disposition du buffet du petit déjeuner, vue de dessus</div></div>
      </header>
      <div class="b-plan">${RDJ.svgBuffet(ctx.buffet)}</div>
    </div>`;

  /** Buffet PDJ en mode modification (disposition A) : barre d'outils, dessin à gauche, réglages de
      l'élément sélectionné à droite. Le dessin se met à jour seul pendant les glissements (app.js). */
  function editeurBuffet(ctx) {
    const els = ctx.buffet;
    const e = els.find((x) => x.id === ctx.buffetSel);
    const produit = e && ['rect', 'rond', 'num', 'struct'].includes(e.t);
    const champ = (lib, html) => `<label class="be-champ">${esc(lib)}${html}</label>`;
    const zones = [...new Set([...RDJ.BUFFET_ZONES.map((z) => z.titre), ...els.map((x) => x.z).filter(Boolean)])];
    const TYPES = { ilot: 'Îlot', fond: 'Fond de zone', struct: 'Structure centrale', bols: 'Rangée de bols', table: 'Table', rect: 'Rectangle', rond: 'Rond', num: 'Numéro seul', texte: 'Titre de zone' };
    // icônes de la barre et du panneau, toutes au même trait
    const ico = (d) => `<svg class="be-ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const I = {
      rect: ico('<rect x="4" y="6" width="16" height="12" rx="2"/>'),
      rond: ico('<circle cx="12" cy="12" r="7"/>'),
      table: ico('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16"/>'),
      titre: ico('<path d="M6 6h12M12 6v13"/>'),
      dupliquer: ico('<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>'),
      supprimer: ico('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'),
      annuler: ico('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
      retablir: ico('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
      aimant: ico('<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/>'),
      origine: ico('<path d="M4 4v6h6"/><path d="M4.5 10A8 8 0 1 1 6 17"/>'),
    };
    const panneau = !e ? `<p class="be-aide">Cliquez un élément du dessin pour le régler.<br><br>Glissez-le pour le déplacer, tirez le carré vert du coin pour l'agrandir. Flèches du clavier : 1 cm (Maj : 5 cm) · Suppr : supprimer · Ctrl+Z : annuler.</p>`
      : `<h3>${esc(TYPES[e.t] || e.t)}${e.n !== null && e.n !== undefined && e.n !== '' ? ' n° ' + esc(e.n) : ''}</h3>
        ${produit ? champ('Nom (légende)', `<input type="text" data-buf="nom" value="${esc(e.nom)}" maxlength="60">`) : ''}
        ${e.t === 'texte' ? champ('Texte', `<input type="text" data-buf="txt" value="${esc(e.txt)}" maxlength="60">`) : ''}
        ${produit ? `<div class="be-deux">${champ('N° légende', `<input type="number" data-buf="n" value="${esc(e.n ?? '')}" min="1" max="99">`)}
          ${['rect', 'rond'].includes(e.t) ? champ('Forme', `<select data-buf="t"><option value="rect"${e.t === 'rect' ? ' selected' : ''}>Rectangle</option><option value="rond"${e.t === 'rond' ? ' selected' : ''}>Rond</option></select>`) : '<span></span>'}</div>` : ''}
        ${['rect', 'rond', 'num'].includes(e.t) ? `<div class="be-champ">Famille (couleur)<div class="be-fams">${Object.entries(RDJ.BUFFET_FAMILLES).map(([f, c]) =>
          `<button type="button" class="${e.f === f && !e.c ? 'sel' : ''}" style="background:${c}" data-action="buf-famille" data-f="${f}" title="${esc(RDJ.BUFFET_NOMS_FAMILLES[f])}" aria-label="${esc(RDJ.BUFFET_NOMS_FAMILLES[f])}"></button>`).join('')}</div></div>` : ''}
        ${produit ? champ('Zone (légende)', `<select data-buf="z">${zones.map((z) => `<option${z === e.z ? ' selected' : ''}>${esc(z)}</option>`).join('')}</select>`) : ''}
        ${e.t === 'texte' ? champ('Sens', `<select data-buf="rot"><option value="0"${!e.rot ? ' selected' : ''}>Horizontal</option><option value="-90"${e.rot ? ' selected' : ''}>Vertical</option></select>`) : ''}
        ${RDJ.buffetRedimensionnable(e) ? `<div class="be-deux">${champ(e.t === 'rond' ? 'Diamètre (cm)' : 'Largeur (cm)', `<input type="number" data-buf="w" value="${e.w}" min="4" max="400">`)}
          ${e.t === 'rond' ? '<span></span>' : champ('Profondeur (cm)', `<input type="number" data-buf="h" value="${e.h}" min="4" max="300">`)}</div>` : ''}
        <label class="be-fige"><input type="checkbox" data-buf="v"${e.v ? ' checked' : ''}> Figé (ne bouge pas en glissant)</label>
        <div class="be-seg be-actions"><button type="button" class="be-btn" data-action="buf-dupliquer">${I.dupliquer}<span>Dupliquer</span></button><button type="button" class="be-btn" data-danger data-action="buf-supprimer">${I.supprimer}<span>Supprimer</span></button></div>`;
    // barre d'outils : groupes nommés, boutons de même forme
    const bouton = (action, icone, lib, attrs) => `<button type="button" class="be-btn" data-action="${action}"${attrs || ''}>${icone}<span>${lib}</span></button>`;
    const AIMANTS = [[0, 'Libre'], [1, '1 cm'], [5, '5 cm'], [10, '10 cm']];
    return `
      <div class="be-barre">
        <div class="be-groupe"><span class="be-lib">Ajouter</span><div class="be-seg">
          ${bouton('buf-ajouter', I.rect, 'Rectangle', ' data-t="rect"')}${bouton('buf-ajouter', I.rond, 'Rond', ' data-t="rond"')}${bouton('buf-ajouter', I.table, 'Table', ' data-t="table"')}${bouton('buf-ajouter', I.titre, 'Titre', ' data-t="texte" title="Titre de zone"')}
        </div></div>
        <div class="be-groupe"><span class="be-lib">Élément</span><div class="be-seg">
          ${bouton('buf-dupliquer', I.dupliquer, 'Dupliquer', e ? '' : ' disabled')}${bouton('buf-supprimer', I.supprimer, 'Supprimer', (e ? '' : ' disabled') + ' data-danger')}
        </div></div>
        <div class="be-groupe"><span class="be-lib">Historique</span><div class="be-seg">
          ${bouton('buf-annuler', I.annuler, 'Annuler', (ctx.buffetPeutAnnuler ? '' : ' disabled') + ' title="Ctrl+Z"')}${bouton('buf-retablir', I.retablir, 'Rétablir', (ctx.buffetPeutRetablir ? '' : ' disabled') + ' title="Ctrl+Maj+Z"')}
        </div></div>
        <div class="be-groupe"><span class="be-lib">Aimant</span><div class="be-seg be-aimant" role="radiogroup" aria-label="Aimant">
          ${I.aimant}${AIMANTS.map(([v, lib]) => `<button type="button" class="be-btn${ctx.buffetAimant === v ? ' actif' : ''}" role="radio" aria-checked="${ctx.buffetAimant === v}" data-action="buf-aimant" data-aimant="${v}" title="${v ? 'Aligner tous les ' + lib : 'Déplacer librement, au demi-centimètre'}"><span>${lib}</span></button>`).join('')}
        </div></div>
        <div class="be-groupe"><span class="be-lib">Réinitialiser</span>
          <button type="button" class="be-btn be-reset" data-action="buf-origine" title="Remettre le buffet d'origine (avec confirmation)">${I.origine}<span>Remettre l'origine</span></button>
        </div>
      </div>
      <div class="be-deux-col">
        <div class="be-toile" id="buffet-toile">${RDJ.svgBuffet(els, { edition: true, sel: ctx.buffetSel })}</div>
        <aside class="be-panneau">${panneau}</aside>
      </div>`;
  }

  /* ================= FEUILLE : COMMANDE PDJ ================= */

  /** Familles de produits de la feuille Commande, dans l'ordre d'impression. */
  V.FAMILLES_COMMANDE = [['v', 'Viennoiseries et pains'], ['f', 'Fruits et jus'], ['l', 'Laitiers et fromages'], ['o', 'Salé et œufs'],
    ['c', 'Céréales'], ['s', 'Sucré à tartiner'], ['m', 'Consommables'], ['a', 'Autres produits']];
  const JOURS_LIVRAISON = ['Mardi', 'Vendredi'];

  /** Liste des produits du buffet à imprimer pour chiffrer la commande, une colonne par jour de livraison.
      opts.edition : à l'écran, bouton × pour retirer un produit (jamais imprimé). */
  V.feuilleCommande = function (ctx, opts) {
    const edition = !!(opts && opts.edition);
    const produits = (ctx.etat.commande && ctx.etat.commande.produits) || RDJ.commandeParDefaut();
    const familles = V.FAMILLES_COMMANDE.map(([f, lib]) => [f, lib, produits.map((p, i) => ({ ...p, i })).filter((p) => (p.f || 'a') === f)]).filter(([, , ps]) => ps.length);
    // hauteur des lignes : la page tient sur un A4, même avec des produits ajoutés (2 lignes vides pour la main)
    const nbLignes = produits.length + familles.length + 3;
    const hLigne = Math.max(4.6, Math.min(7.5, 226 / nbLignes));
    const ligne = (p) => `<tr style="height:${hLigne}mm">
        <td class="n">${p.n ? `<span class="c-num">${esc(p.n)}</span>` : ''}</td>
        <td class="nom">${esc(p.nom)}${edition ? `<button type="button" class="c-retirer" data-action="cmd-retirer" data-i="${p.i}" title="Retirer « ${esc(p.nom)} » de la liste">×</button>` : ''}</td>
        ${JOURS_LIVRAISON.map(() => '<td class="j"></td>').join('')}
      </tr>`;
    const nbCol = 2 + JOURS_LIVRAISON.length;
    return `
    <div class="feuille portrait commande">
      <header class="c-tete">
        <div><h1>COMMANDE PDJ</h1><div class="sous">${esc(ctx.cfg.hotel)} · produits du buffet · livraison mardi et vendredi</div></div>
        <div class="c-champs"><span>Semaine du</span><i></i><span>Fournisseur</span><i></i><span>Commandé par</span><i></i></div>
      </header>
      <table class="c-table">
        <colgroup><col style="width:10mm"><col>${JOURS_LIVRAISON.map(() => '<col style="width:38mm">').join('')}</colgroup>
        <thead><tr><th>N°</th><th class="g">Produit</th>${JOURS_LIVRAISON.map((j) => `<th>${j}</th>`).join('')}</tr></thead>
        <tbody>${familles.map(([, lib, ps]) => `<tr class="fam"><th colspan="${nbCol}">${esc(lib)}</th></tr>${ps.map(ligne).join('')}`).join('')}
          <tr class="fam"><th colspan="${nbCol}">À ajouter à la main</th></tr>
          ${`<tr style="height:${hLigne}mm"><td class="n"></td><td class="nom"></td>${JOURS_LIVRAISON.map(() => '<td class="j"></td>').join('')}</tr>`.repeat(2)}
        </tbody>
      </table>
      <p class="c-pied">Numéros du croquis du buffet (onglet PDJ → Buffet PDJ). Écrire la quantité à commander sous le jour de livraison.</p>
    </div>`;
  };

  /** Onglet PDJ : trois sous-onglets, Cuisson PDJ (quantités), Buffet PDJ (croquis) et Commande (liste à chiffrer). */
  V.ecranPdj = (ctx) => {
    const sous = ['buffet', 'commande'].includes(ctx.pdjSous) ? ctx.pdjSous : 'cuisson';
    const sousOnglets = `
      <nav class="sous-onglets" role="tablist" aria-label="PDJ">
        <button type="button" role="tab" class="${sous === 'cuisson' ? 'actif' : ''}" aria-selected="${sous === 'cuisson'}" data-action="pdj-cuisson">Cuisson PDJ</button>
        <button type="button" role="tab" class="${sous === 'buffet' ? 'actif' : ''}" aria-selected="${sous === 'buffet'}" data-action="pdj-buffet">Buffet PDJ</button>
        <button type="button" role="tab" class="${sous === 'commande' ? 'actif' : ''}" aria-selected="${sous === 'commande'}" data-action="pdj-commande">Commande</button>
      </nav>`;
    if (sous === 'commande') {
      return `
    <section class="ecran">
      ${sousOnglets}
      ${teteEcran('pdj', 'Commande', 'Produits du buffet, livraison mardi et vendredi',
        'Imprimez la liste pour écrire les quantités à commander. Ajoutez ou retirez des produits ici : la liste est gardée sur ce poste.', `
        <button class="btn primaire" data-action="apercu-commande">Imprimer la commande</button>`)}
      <div class="c-edition">
        <label>Ajouter un produit <input type="text" id="cmd-nom" maxlength="60" placeholder="Nom du produit" autocomplete="off"></label>
        <label>Famille <select id="cmd-famille">${V.FAMILLES_COMMANDE.map(([f, lib]) => `<option value="${f}"${f === 'a' ? ' selected' : ''}>${esc(lib)}</option>`).join('')}</select></label>
        <label class="c-num-saisie">N° du buffet <input type="number" id="cmd-num" min="1" max="99" placeholder="—"></label>
        <button class="btn primaire" data-action="cmd-ajouter">Ajouter</button>
        <span class="c-espace"></span>
        ${ctx.etat.commande ? '<button class="btn" data-action="cmd-defaut">Revenir à la liste du buffet</button>' : ''}
      </div>
      ${papier(V.feuilleCommande(ctx, { edition: true }))}
    </section>`;
    }
    if (sous === 'buffet') {
      return `
    <section class="ecran">
      ${sousOnglets}
      ${ctx.buffetEdition
        ? `${teteEcran('pdj', 'Buffet PDJ', 'Mode modification · enregistré au fur et à mesure',
          'Tout le buffet se modifie : îlot, tables, zones et produits. Les éléments « figés » (la structure) ne bougent pas en glissant.', `
          <button class="btn" data-action="apercu-buffet">Imprimer le buffet</button>
          <button class="btn primaire" data-action="buf-terminer">✓ Terminer</button>`)}
          ${editeurBuffet(ctx)}`
        : `${teteEcran('pdj', 'Buffet PDJ', 'Disposition du buffet, vue de dessus' + (ctx.etat.buffet ? ' · modifiée' : ''),
          'Chaque élément porte un numéro, repris dans la légende.', `
          <button class="btn" data-action="buf-modifier">Modifier le buffet</button>
          <button class="btn primaire" data-action="apercu-buffet">Imprimer le buffet</button>`)}
          ${papier(V.feuilleBuffet(ctx))}`}
    </section>`;
    }
    return `
    <section class="ecran">
      ${sousOnglets}
      ${teteEcran('pdj', 'Cuisson PDJ', 'Matin du ' + esc(titreJour(ctx.mep)),
        'Les quantités se recalculent dès qu\'un chiffre change.', `
        <button class="btn primaire" data-action="apercu-pdj">Imprimer la cuisson PDJ</button>`)}
      <div class="cuisson-saisie">
        <section class="cs-carte cs-couverts">
          <h3>Petits déjeuners</h3>
          <div class="cs-compteur">
            <button class="cs-pas" data-pas="-1" data-pour="#pdj-nombre" aria-label="Un de moins">−</button>
            <input type="number" min="0" step="1" id="pdj-nombre" value="${ctx.pdjNombre}" aria-label="Nombre de couverts">
            <button class="cs-pas" data-pas="1" data-pour="#pdj-nombre" aria-label="Un de plus">+</button>
          </div>
          <p class="cs-note">couverts ${ctx.pdjManuel
            ? `· <b class="cs-modifie">modifié</b> <button class="btn lien" data-action="pdj-auto">reprendre le rapport (${ctx.chiffres.pdj})</button>`
            : '· <span class="cs-auto">repris du rapport</span>'}</p>
        </section>

        <section class="cs-carte cs-clientele">
          <h3>Type de clientèle</h3>
          <div class="cs-segments" role="radiogroup" aria-label="Type de clientèle">
            ${[['business', 'Business', 'semaine, travail'], ['loisir', 'Loisir', 'week-end, vacances'], ['mixte', 'Mixte', 'entre les deux']].map(([v, l, d]) => `
              <label class="${v === ctx.pdjType ? 'actif' : ''}"><input type="radio" name="pdj-type" value="${v}" ${v === ctx.pdjType ? 'checked' : ''}><b>${l}</b><small>${d}</small></label>`).join('')}
          </div>
        </section>
      </div>
      ${papier(V.feuillePdj(ctx))}
    </section>`;
  };

  /* Écran Historique : moyennes, graphique du taux d'occupation, tableau des nuits (le plus récent en haut).
     La feuille imprimable (feuilleRecap) reste celle de l'aperçu. */
  /** Chemin SVG lissé passant par les points [[x, y], …] (cubique monotone : pas de cassure,
      et la courbe ne dépasse jamais les valeurs réelles entre deux nuits). */
  function courbeLisse(p) {
    const n = p.length;
    if (!n) return '';
    if (n === 1) return `M0 ${p[0][1]}H1000`;
    const f = (v) => Math.round(v * 10) / 10;
    const pente = [];
    for (let i = 0; i < n - 1; i++) pente.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    const t = p.map((_, i) => {
      if (i === 0) return pente[0];
      if (i === n - 1) return pente[n - 2];
      const a = pente[i - 1], b = pente[i];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);  // moyenne harmonique : pas de bosse entre deux points
    });
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 0; i < n - 1; i++) {
      const h = (p[i + 1][0] - p[i][0]) / 3;
      d += `C${f(p[i][0] + h)} ${f(p[i][1] + h * t[i])} ${f(p[i + 1][0] - h)} ${f(p[i + 1][1] - h * t[i + 1])} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`;
    }
    return d;
  }

  V.ecranRecap = (ctx) => {
    const lignes = ctx.etat.recap;
    const n = lignes.length;
    const arrondi = (x) => Math.round(x).toLocaleString('fr-FR');
    const sources = RDJ.colonnesSourcesRecap(ctx.cfg.sourcesReservation, lignes);
    const avecSources = lignes.filter((l) => l.sources);
    const recentes = lignes.slice(-31);

    // graphique des sources : une courbe lissée par source (chambres par nuit, mêmes nuits), couleur fixe par source
    const COULEURS_SOURCES = { DIR: '#119a8d', BKG: '#4a5fd0', EXP: '#e0a43a', AGO: '#d9604f', GRP: '#a35bc4' };
    const couleurSource = (code) => COULEURS_SOURCES[code] || '#9aa5b1';
    const recentesSrc = recentes.filter((l) => l.sources);
    const totSrc = (code) => recentesSrc.reduce((s, l) => s + (l.sources[code] || 0), 0);
    const totChSrc = recentesSrc.reduce((s, l) => s + sources.reduce((t, so) => t + (l.sources[so.code] || 0), 0), 0);
    const sourcesVues = sources.filter((s) => totSrc(s.code));
    const maxSrc = Math.max(10, Math.ceil(Math.max(0, ...recentesSrc.flatMap((l) => sourcesVues.map((s) => l.sources[s.code] || 0))) / 10) * 10);
    const LG = 1000, HT = 160;  // repère du SVG (étiré en largeur, traits d'épaisseur constante)
    // un point au milieu de chaque nuit, et la courbe prolongée à plat jusqu'aux deux bords du graphique
    const ptsSource = (code) => {
      const p = recentesSrc.map((l, i) => [((i + 0.5) / recentesSrc.length) * LG, HT - 4 - ((l.sources[code] || 0) / maxSrc) * (HT - 8)]);
      return p.length > 1 ? [[0, p[0][1]], ...p, [LG, p[p.length - 1][1]]] : p;
    };
    const grapheSources = recentesSrc.length && totChSrc ? `
      <ul class="hi-legende">
        ${sourcesVues.map((s) => `<li><i style="background:${couleurSource(s.code)}"></i>${esc(s.nom)}<b>${pct(totSrc(s.code) / totChSrc)}</b><small>${totSrc(s.code)} ch.</small></li>`).join('')}
      </ul>
      <div class="hi-graphe hi-graphe-src" role="img" aria-label="Chambres par source de réservation, ${recentesSrc.length} dernières nuits">
        <div class="hi-axe"><span>${maxSrc}</span><span>${maxSrc / 2}</span><span>0</span></div>
        <div class="hi-courbes">
          <svg viewBox="0 0 ${LG} ${HT}" preserveAspectRatio="none" aria-hidden="true">
            ${[0.5, 1].map((f) => `<line x1="0" x2="${LG}" y1="${HT - 4 - f * (HT - 8)}" y2="${HT - 4 - f * (HT - 8)}" class="grille"/>`).join('')}
            <line x1="0" x2="${LG}" y1="${HT - 4}" y2="${HT - 4}" class="base"/>
            ${sourcesVues.slice().reverse().map((s) => `<path d="${courbeLisse(ptsSource(s.code))}" stroke="${couleurSource(s.code)}"/>`).join('')}
          </svg>
          <div class="hi-colonnes" style="--n:${recentesSrc.length}">
            ${recentesSrc.map((l) => {
              const tot = sources.reduce((t, so) => t + (l.sources[so.code] || 0), 0);
              const detail = sourcesVues.map((s) => s.nom + ' ' + (l.sources[s.code] || 0)).join(' · ');
              return `<div title="${esc(maj(l.jour))} ${esc(RDJ.dateFr(l.date))} : ${tot} ch.\n${esc(detail)}"><span>${esc(l.date.slice(8, 10))}<small>${esc(l.jour.slice(0, 3))}</small></span></div>`;
            }).join('')}
          </div>
        </div>
      </div>` : '';

    const total = (cle) => lignes.reduce((s, l) => s + (l[cle] || 0), 0);
    const derniere = n ? lignes[n - 1].date : ctx.nuit;
    const jj = (d) => RDJ.dateFr(d).slice(0, 5);

    /* --- Vue d'ensemble : période choisie (7, 30, 90 nuits ou tout), comparée à autant de nuits d'avant --- */
    const choixP = ['7', '30', '90', 'tout'].includes(ctx.histoPeriode) ? ctx.histoPeriode : '30';
    const per = RDJ.periodeNuits(lignes, derniere, choixP);
    const P = RDJ.statsPeriode(lignes, per.a[0], per.a[1]);
    const Q = per.b ? RDJ.statsPeriode(lignes, per.b[0], per.b[1]) : { nuits: 0 };
    const lignesP = lignes.filter((l) => l.date >= per.a[0] && l.date <= per.a[1]);
    const nomAvant = choixP === 'tout' ? '' : `${per.nb} nuits d'avant`;
    const parNuit = (s, cle) => (s.nuits ? s[cle] / s.nuits : 0);
    // écart affiché seulement si la période d'avant a des nuits
    const ecart = (v, ref, unite, inverse) => {
      if (choixP === 'tout') return `<span class="hi-ecart">depuis le ${esc(RDJ.dateFr(per.a[0]))}</span>`;
      if (!Q.nuits) return '<span class="hi-ecart">pas de période d\'avant à comparer</span>';
      const r = Math.round((v - ref) * (unite === ' pts' ? 100 : 1));
      if (!r) return `<span class="hi-ecart">=</span> vs ${nomAvant}`;
      return `<span class="hi-ecart ${(r > 0) !== !!inverse ? 'up' : 'down'}">${r > 0 ? '▲ +' : '▼ −'}${Math.abs(r)}${unite || ''}</span> vs ${nomAvant}`;
    };
    // mini-courbe d'une valeur par nuit sur la période (aire claire, trait vert)
    const sparkline = (cle) => {
      const v = lignesP.map((l) => l[cle] || 0);
      if (v.length < 2) return '';
      const W = 300, H = 34, mn = Math.min(...v), mx = Math.max(...v);
      const p = v.map((x, i) => [(i / (v.length - 1)) * W, H - 3 - ((x - mn) / (mx - mn || 1)) * (H - 6)]);
      const d = p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
      return `<svg class="hi-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${W} ${H}L0 ${H}Z" class="aire"/><path d="${d}" class="trait"/></svg>`;
    };
    const kpi = (titre, valeur, detail, cle, cls) => `<div class="hi-kpi ${cls || ''}"><span>${esc(titre)}</span><b>${valeur}</b><small>${detail}</small>${sparkline(cle)}</div>`;
    const tuiles = `
      <div class="hi-kpis">
        ${kpi(`Taux moyen · ${P.nuits} nuit${P.nuits > 1 ? 's' : ''}`, pct(P.taux), ecart(P.taux, Q.taux, ' pts'), 'taux', 'taux ' + niveauTaux(P.taux))}
        ${kpi('Chambres par nuit', arrondi(parNuit(P, 'chambres')), ecart(parNuit(P, 'chambres'), parNuit(Q, 'chambres')) + (P.meilleure ? ` · record ${P.meilleure.chambres} (${esc(P.meilleure.jour.slice(0, 3))}. ${esc(jj(P.meilleure.date))})` : ''), 'chambres')}
        ${kpi('Petits déjeuners par nuit', arrondi(parNuit(P, 'pdj')), ecart(parNuit(P, 'pdj'), parNuit(Q, 'pdj')), 'pdj')}
        ${kpi('Départs par nuit', arrondi(parNuit(P, 'departs')), `recouches ${arrondi(parNuit(P, 'recouches'))} par nuit`, 'departs')}
      </div>`;

    // courbe du taux : la période (trait plein), celle d'avant en pointillé, mêmes positions ; coupée là où une nuit manque
    const NB = per.nb;
    const serie = (deb) => Array.from({ length: NB }, (_, i) => {
      const l = lignes.find((x) => x.date === RDJ.jours(deb, i));
      return l ? l.taux : null;
    });
    const sA = serie(per.a[0]), sB = per.b ? serie(per.b[0]) : null;
    const LGc = 1000, HTc = 170;
    const yT = (t) => HTc - 6 - Math.min(1, t) * (HTc - 12);
    const pointsSerie = (s) => s.map((t, i) => (t === null ? null : [((i + 0.5) / NB) * LGc, yT(t)]));
    const trace = (pts) => {
      const morceaux = [];
      let cur = [];
      for (const p of pts) { if (p) cur.push(p); else if (cur.length) { morceaux.push(cur); cur = []; } }
      if (cur.length) morceaux.push(cur);
      return morceaux.map((m) => (m.length > 1 ? courbeLisse(m) : `M${m[0][0] - 4},${m[0][1]}h8`)).join(' ');
    };
    const pasEtiq = Math.max(1, Math.round(NB / 7));
    const courbeTaux = `
      <ul class="hi-legende"><li><i style="background:var(--accent)"></i>${choixP === 'tout' ? 'Toutes les nuits' : `${NB} dernières nuits`}<small>${esc(jj(per.a[0]))} → ${esc(jj(per.a[1]))}</small></li>
        ${per.b ? `<li><i class="pointille"></i>${esc(nomAvant)}<small>${esc(jj(per.b[0]))} → ${esc(jj(per.b[1]))}</small></li>` : ''}</ul>
      <div class="hi-graphe hi-graphe-src" role="img" aria-label="Taux d'occupation de la période${per.b ? ' et de la précédente' : ''}">
        <div class="hi-axe"><span>100 %</span><span>50 %</span><span>0 %</span></div>
        <div class="hi-courbes">
          <svg viewBox="0 0 ${LGc} ${HTc}" preserveAspectRatio="none" aria-hidden="true">
            ${[0.5, 1].map((f) => `<line x1="0" x2="${LGc}" y1="${yT(f)}" y2="${yT(f)}" class="grille"/>`).join('')}
            <line x1="0" x2="${LGc}" y1="${yT(0)}" y2="${yT(0)}" class="base"/>
            ${sB ? `<path d="${trace(pointsSerie(sB))}" stroke="#9aa3b5" class="avant"/>` : ''}
            <path d="${trace(pointsSerie(sA))}" stroke="var(--accent)"/>
          </svg>
          <div class="hi-colonnes" style="--n:${NB}">
            ${sA.map((t, i) => {
              const d = RDJ.jours(per.a[0], i);
              return `<div title="${esc(maj(RDJ.jourSemaine(d)))} ${esc(RDJ.dateFr(d))} : ${t === null ? 'pas de nuit' : pct(t)}${sB && sB[i] !== null ? ` · ${esc(nomAvant)} : ${pct(sB[i])}` : ''}">${i % pasEtiq === 0 || i === NB - 1 ? `<span>${esc(NB > 31 ? jj(d) : d.slice(8, 10))}<small>${esc(RDJ.jourSemaine(d).slice(0, 3))}</small></span>` : ''}</div>`;
            }).join('')}
          </div>
        </div>
      </div>`;
    // moyenne par jour de la semaine, sur la période
    const parJour = RDJ.moyenneParJour(lignesP);
    const barresJours = `<div class="hi-jours">${parJour.map((j) => `<div title="${esc(maj(j.jour))} : ${j.nuits} nuit${j.nuits > 1 ? 's' : ''}">
        <span>${esc(maj(j.jour))}</span><i><b class="${j.taux === null ? '' : niveauTaux(j.taux)}" style="width:${j.taux === null ? 0 : Math.round(Math.min(1, j.taux) * 100)}%"></b></i><em>${j.taux === null ? '—' : pct(j.taux)}</em></div>`).join('')}</div>`;
    // sources de la période : barre empilée et parts
    const srcP = sources.filter((s) => P.sources.tot && P.sources.tot[s.code]);
    const sourcesBarre = P.sources.chambres ? `
      <div class="hi-pile">${srcP.map((s) => `<i style="width:${(P.sources.tot[s.code] / P.sources.chambres * 100).toFixed(2)}%;background:${couleurSource(s.code)}" title="${esc(s.nom)} : ${P.sources.tot[s.code]} ch."></i>`).join('')}</div>
      <ul class="hi-legende hi-legende-pile">${srcP.map((s) => `<li><i style="background:${couleurSource(s.code)}"></i>${esc(s.nom)} <b>${pct(P.sources.tot[s.code] / P.sources.chambres)}</b><small>${P.sources.tot[s.code]} ch.</small></li>`).join('')}</ul>`
      : '<p class="hi-note">Pas de source enregistrée sur cette période.</p>';
    // part des clients qui prennent le petit déjeuner
    const partPdj = (s) => (s.clients ? s.pdj / s.clients : 0);
    const pdjPris = P.clients ? `
      <div class="hi-pdj"><i><b style="width:${Math.round(Math.min(1, partPdj(P)) * 100)}%"></b></i><em>${pct(partPdj(P))}</em></div>
      <p class="hi-note">${arrondi(parNuit(P, 'pdj'))} PDJ pour ${arrondi(parNuit(P, 'clients'))} clients par nuit · ${ecart(partPdj(P), Q.clients ? partPdj(Q) : 0, ' pts')}</p>`
      : '<p class="hi-note">Pas de client enregistré sur cette période.</p>';

    /* --- Calendrier : un mois, chaque nuit colorée selon son taux ; clic = détail de la nuit --- */
    const moisMin = n ? lignes[0].date.slice(0, 7) : derniere.slice(0, 7), moisMax = derniere.slice(0, 7);
    const mois = ctx.histoMois && ctx.histoMois >= moisMin && ctx.histoMois <= moisMax ? ctx.histoMois : moisMax;
    const cal = RDJ.calendrierMois(lignes, mois);
    const nuitsMois = cal.jours.filter((j) => j.ligne).map((j) => j.ligne);
    const choisie = nuitsMois.find((l) => l.date === ctx.histoNuit) || nuitsMois[nuitsMois.length - 1] || null;
    const niveauCal = (t) => (t >= 0.9 ? 'plein' : t >= 0.7 ? 'haut' : t >= 0.5 ? 'moyen' : 'bas');
    const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    const nomMois = (m) => maj(NOMS_MOIS[+m.slice(5, 7) - 1]) + ' ' + m.slice(0, 4);
    const grille = `
      <div class="hi-cal">
        ${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((j) => `<div class="hc-j">${j}</div>`).join('')}
        ${'<div></div>'.repeat(cal.decalage)}
        ${cal.jours.map((j) => {
          if (!j.ligne) return `<div class="hc-c ${j.date > derniere ? 'avenir' : 'sans'}"><span>${j.jour}</span><small>${j.date > derniere ? '' : 'pas de nuit'}</small></div>`;
          const l = j.ligne;
          return `<button type="button" class="hc-c ${niveauCal(l.taux)}${choisie && choisie.date === l.date ? ' choisie' : ''}" data-action="hi-nuit" data-date="${esc(l.date)}"
            title="${esc(maj(l.jour))} ${esc(RDJ.dateFr(l.date))} : ${pct(l.taux)} · ${l.chambres} ch. · ${l.pdj} PDJ"><span>${j.jour}</span><b>${pct(l.taux)}</b><small>${l.chambres} ch.</small></button>`;
        }).join('')}
      </div>
      <div class="hi-echelle">Taux : <i class="bas"></i>moins de 50 % <i class="moyen"></i>50 à 70 % <i class="haut"></i>70 à 90 % <i class="plein"></i>90 % et plus</div>`;
    const M = RDJ.statsPeriode(lignes, mois + '-01', mois + '-31');
    const moisAvant = (+mois.slice(0, 4) - 1) + mois.slice(4);
    const M1 = RDJ.statsPeriode(lignes, moisAvant + '-01', moisAvant + '-31');
    const calme = nuitsMois.length ? nuitsMois.reduce((a, b) => (b.taux < a.taux ? b : a)) : null;
    const kv = (k, v) => `<div class="hi-kv"><span>${k}</span><b>${v}</b></div>`;
    const ecartMois = M1.nuits ? (() => {
      const r = Math.round((M.taux - M1.taux) * 100);
      return r ? ` <span class="hi-ecart ${r > 0 ? 'up' : 'down'}">${r > 0 ? '▲ +' : '▼ −'}${Math.abs(r)} pts</span>` : ' <span class="hi-ecart">=</span>';
    })() : '';
    const jourCourt = (l) => `${esc(l.jour.slice(0, 3))}. ${+l.date.slice(8, 10)}`;
    const resumeMois = M.nuits ? `
      <h3>${esc(nomMois(mois))} <small>${M.nuits} nuit${M.nuits > 1 ? 's' : ''}${M1.nuits ? ` · écart : ${esc(nomMois(moisAvant).toLowerCase())}` : ''}</small></h3>
      ${kv('Taux moyen', pct(M.taux) + ecartMois)}
      ${kv('Chambres vendues', arrondi(M.chambres))}
      ${kv('Petits déjeuners', arrondi(M.pdj))}
      ${kv('Meilleure nuit', `${jourCourt(M.meilleure)} · ${pct(M.meilleure.taux)}`)}
      ${kv('Plus calme', `${jourCourt(calme)} · ${pct(calme.taux)}`)}`
      : `<h3>${esc(nomMois(mois))}</h3><p class="hi-note">Aucune nuit enregistrée ce mois-ci.</p>`;
    const detailNuit = choisie ? `
      <h3>Nuit du ${esc(jj(choisie.date))} <small>${esc(choisie.jour)} · clic sur une case</small></h3>
      ${kv('Occupation', pct(choisie.taux))}
      ${kv('Chambres', `${choisie.chambres} / ${ctx.cfg.nbChambres}`)}
      ${kv('Clients', choisie.clients)}
      ${kv('Départs · recouches', `${choisie.departs} · ${choisie.recouches}`)}
      ${kv('Petits déjeuners', choisie.pdj)}
      ${choisie.sources ? kv(sources.filter((s) => choisie.sources[s.code]).map((s) => esc(s.nom)).join(' · ') || 'Sources', sources.filter((s) => choisie.sources[s.code]).map((s) => choisie.sources[s.code]).join(' · ') || '—') : ''}`
      : '';
    const navMois = `<span class="hi-mois">
        <button type="button" class="hi-mois-pas" data-action="hi-mois" data-d="-1" ${mois <= moisMin ? 'disabled' : ''} aria-label="Mois précédent">‹</button>
        <b>${esc(nomMois(mois))}</b>
        <button type="button" class="hi-mois-pas" data-action="hi-mois" data-d="1" ${mois >= moisMax ? 'disabled' : ''} aria-label="Mois suivant">›</button></span>`;

    /* --- C. Comparer deux périodes --- */
    const hc = ctx.histoComp;
    const A = RDJ.statsPeriode(lignes, hc.a[0], hc.a[1]), B = RDJ.statsPeriode(lignes, hc.b[0], hc.b[1]);
    const periode = (p, lettre) => `<span class="hi-periode p-${lettre}">
        <input type="date" data-hc="${lettre}0" value="${esc(p[0])}" aria-label="Début de la période ${lettre.toUpperCase()}"> →
        <input type="date" data-hc="${lettre}1" value="${esc(p[1])}" aria-label="Fin de la période ${lettre.toUpperCase()}"></span>`;
    const raccourci = (r, lib) => `<button type="button" class="hi-racc${hc.raccourci === r ? ' actif' : ''}" data-action="hc-raccourci" data-r="${r}">${esc(lib)}</button>`;
    // ligne du tableau : valeur A, valeur B, écart (en points pour les taux / parts)
    const ligneComp = (lib, va, vb, fmt, pts) => {
      const ok = A.nuits && B.nuits;
      const d = ok ? (pts ? Math.round((va - vb) * 100) : Math.round(va - vb)) : 0;
      return `<tr><td>${esc(lib)}</td><td>${A.nuits ? fmt(va) : '—'}</td><td>${B.nuits ? fmt(vb) : '—'}</td>
        <td class="${ok && d ? (d > 0 ? 'up' : 'down') : ''}">${ok ? (d ? (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString('fr-FR') + (pts ? ' pts' : '') : '=') : '—'}</td></tr>`;
    };
    const part = (s, code) => (s.sources.chambres ? (s.sources.tot[code] || 0) / s.sources.chambres : 0);
    const sourcesComp = sources.filter((s) => A.sources.tot[s.code] || B.sources.tot[s.code]);
    const lib = (s) => `${RDJ.dateFr(s.deb).slice(0, 5)} → ${RDJ.dateFr(s.fin).slice(0, 5)}`;
    // occupation par type : chambres occupées / (chambres du type × nuits qui ont le détail)
    const typesComp = ctx.cfg.typesChambre.map((t) => {
      const tot = (ctx.parType && ctx.parType[t.code] ? ctx.parType[t.code].total : 0);
      const taux = (s) => (s.types.nuits && tot ? (s.types.tot[t.code] || 0) / (tot * s.types.nuits) : null);
      return { t, tot, a: taux(A), b: taux(B) };
    });
    const avecTypes = A.types.nuits || B.types.nuits;
    const comparaison = `
      <div class="hi-choix">
        <span>Comparer</span>${periode(hc.a, 'a')}<span>avec</span>${periode(hc.b, 'b')}
        <span class="hi-raccs">${raccourci('semaine', 'Semaine précédente')}${raccourci('mois', '30 nuits précédentes')}${raccourci('an', 'Même période l\'an dernier')}</span>
      </div>
      <div class="hi-comp">
        <table class="hi-table hi-table-comp">
          <thead><tr><th></th><th><i class="pa"></i>${esc(lib(A))}<small>${A.nuits} nuit${A.nuits > 1 ? 's' : ''}</small></th><th><i class="pb"></i>${esc(lib(B))}<small>${B.nuits} nuit${B.nuits > 1 ? 's' : ''}</small></th><th>Écart</th></tr></thead>
          <tbody>
            ${ligneComp("Taux d'occupation moyen", A.taux, B.taux, pct, true)}
            ${ligneComp('Chambres vendues', A.chambres, B.chambres, arrondi)}
            ${ligneComp('Clients', A.clients, B.clients, arrondi)}
            ${ligneComp('Petits déjeuners', A.pdj, B.pdj, arrondi)}
            ${ligneComp('Départs', A.departs, B.departs, arrondi)}
            ${sourcesComp.map((s) => ligneComp('Part ' + s.nom, part(A, s.code), part(B, s.code), pct, true)).join('')}
          </tbody>
        </table>
        <div class="hi-types">
          <h4>Occupation par type de chambre</h4>
          ${avecTypes ? typesComp.map((x) => `<div class="hi-type">
              <span>${esc(x.t.code)} <small>(${x.tot})</small></span>
              <i><b class="pa" style="width:${x.a === null ? 0 : Math.round(Math.min(1, x.a) * 100)}%"></b></i><em>${x.a === null ? '—' : pct(x.a)}</em>
              <span></span>
              <i><b class="pb" style="width:${x.b === null ? 0 : Math.round(Math.min(1, x.b) * 100)}%"></b></i><em class="d">${x.b === null ? '—' : pct(x.b)}</em>
            </div>`).join('') : '<p class="hi-note">Le détail par type est enregistré à chaque import à partir de cette version : il apparaîtra ici au fil des nuits.</p>'}
        </div>
      </div>`;

    const sous = ['ensemble', 'calendrier', 'comparer', 'nuits'].includes(ctx.histoSous) ? ctx.histoSous : 'ensemble';
    const ongletH = (s, lib) => `<button type="button" role="tab" class="${sous === s ? 'actif' : ''}" aria-selected="${sous === s}" data-action="hi-sous" data-s="${s}">${lib}</button>`;
    const choixPeriode = `<span class="hi-per" role="group" aria-label="Période">${[['7', '7 nuits'], ['30', '30 nuits'], ['90', '90 nuits'], ['tout', 'Tout']].map(([p, lib]) =>
      `<button type="button" class="${choixP === p ? 'actif' : ''}" aria-pressed="${choixP === p}" data-action="hi-periode" data-p="${p}">${lib}</button>`).join('')}</span>`;
    const boutons = `
        ${n && sous === 'ensemble' ? choixPeriode : ''}${n && sous === 'calendrier' ? navMois : ''}
        <button class="btn primaire" data-action="apercu-recap" ${n ? '' : 'disabled'}>Imprimer l'historique</button>
        <button class="btn" data-action="recap-csv" ${n ? '' : 'disabled'}>Exporter pour Excel (.csv)</button>`;
    const AIDES = {
      ensemble: 'Chiffres moyens de la période choisie, comparés à autant de nuits juste avant.',
      calendrier: 'Chaque nuit colorée selon son taux d\'occupation ; cliquez sur une nuit pour son détail.',
      comparer: 'Choisissez deux périodes, ou un raccourci.',
      nuits: 'Une ligne par nuit, ajoutée ou mise à jour à chaque import.',
    };

    const contenu = {
      ensemble: () => `
      ${tuiles}
      <div class="hi-deux">
        <section class="hi-bloc">
          <h3>Taux d'occupation <small>${per.b ? `pointillé : les ${esc(nomAvant)}` : 'toutes les nuits enregistrées'}</small></h3>
          ${courbeTaux}
        </section>
        <section class="hi-bloc">
          <h3>Par jour de la semaine <small>${P.nuits} nuit${P.nuits > 1 ? 's' : ''}</small></h3>
          ${barresJours}
        </section>
      </div>
      <div class="hi-deux egal">
        <section class="hi-bloc"><h3>Sources des chambres</h3>${sourcesBarre}</section>
        <section class="hi-bloc"><h3>Petits déjeuners pris <small>part des clients</small></h3>${pdjPris}</section>
      </div>`,
      calendrier: () => `
      <div class="hi-deux hi-deux-cal">
        <section class="hi-bloc">${grille}</section>
        <div>
          <section class="hi-bloc">${resumeMois}</section>
          ${detailNuit ? `<section class="hi-bloc">${detailNuit}</section>` : ''}
        </div>
      </div>`,
      comparer: () => `
      <section class="hi-bloc">
        <h3>Comparer deux périodes</h3>
        ${comparaison}
      </section>`,
      nuits: () => `
      ${grapheSources ? `<section class="hi-bloc">
        <h3>Sources des chambres par nuit ${recentesSrc.length < avecSources.length ? `<small>${recentesSrc.length} dernières nuits</small>` : ''}</h3>
        ${grapheSources}
      </section>` : ''}
      <section class="hi-bloc">
        <h3>Détail des nuits <small>la plus récente en haut</small></h3>
        <div class="hi-table-conteneur">
          <table class="hi-table">
            <thead><tr><th>Nuit du</th><th>Chambres</th><th>Clients</th><th>Départs</th><th>Recouches</th><th>PDJ</th><th>Occupation</th>
              ${sources.map((s) => `<th class="src">${esc(s.nom)}</th>`).join('')}</tr></thead>
            <tbody>${lignes.slice().reverse().map((l) => `<tr>
              <td class="date"><b>${esc(RDJ.dateFr(l.date))}</b><small>${esc(l.jour)}</small></td>
              <td>${l.chambres}</td><td>${l.clients}</td><td>${l.departs}</td><td>${l.recouches}</td><td>${l.pdj}</td>
              <td class="occ"><span class="hi-jauge ${niveauTaux(l.taux)}"><i style="width:${Math.round(Math.min(1, l.taux) * 100)}%"></i></span><b>${pct(l.taux)}</b></td>
              ${sources.map((s) => `<td class="src">${l.sources ? l.sources[s.code] || 0 : '—'}</td>`).join('')}
            </tr>`).join('')}</tbody>
          </table>
        </div>
      </section>`,
    };

    return `
    <section class="ecran historique">
      <nav class="sous-onglets" role="tablist" aria-label="Historique">
        ${ongletH('ensemble', 'Vue d\'ensemble')}${ongletH('calendrier', 'Calendrier')}${ongletH('comparer', 'Comparer')}${ongletH('nuits', 'Toutes les nuits')}
      </nav>
      ${teteEcran('historique', 'Historique', n ? n + ' nuit' + (n > 1 ? 's' : '') + ' enregistrée' + (n > 1 ? 's' : '') + ` · ${arrondi(total('clients'))} clients` : 'Aucune nuit enregistrée',
        AIDES[sous], boutons)}
      ${n ? contenu[sous]() : `
      <div class="hi-vide"><b>Aucune nuit enregistrée pour l'instant.</b><span>Chaque import du rapport clients présents ajoute sa nuit à l'historique.</span></div>`}
    </section>`;
  };

  /** Réglages verrouillés : le code est demandé avant d'ouvrir Paramètres et Change log. */
  V.ecranVerrou = () => `
    <section class="ecran reglages">
      ${teteEcran('reglages', 'Réglages', 'Accès réservé', 'Les Réglages et le Change log sont protégés par un code sur ce poste.', '')}
      <section class="carte rg-carte rg-verrou">
        <div class="rg-verrou-icone" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
        <label for="pin-saisie">Code d'accès</label>
        <input type="password" id="pin-saisie" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="••••" autofocus>
        <button class="btn primaire" data-action="deverrouiller">Ouvrir les Réglages</button>
        <button class="btn lien" data-action="pin-oublie">Code oublié ?</button>
      </section>
    </section>`;

  /** Onglet Réglages : deux sous-onglets, Paramètres et Change log (même présentation que l'onglet PDJ). */
  const sousReglages = (ctx) => {
    const s = ctx && ctx.reglagesSous === 'changelog' ? 'changelog' : 'parametres';
    return `
      <nav class="sous-onglets" role="tablist" aria-label="Réglages">
        <button type="button" role="tab" class="${s === 'parametres' ? 'actif' : ''}" aria-selected="${s === 'parametres'}" data-action="reglages-parametres">Paramètres</button>
        <button type="button" role="tab" class="${s === 'changelog' ? 'actif' : ''}" aria-selected="${s === 'changelog'}" data-action="reglages-changelog">Change log</button>
      </nav>`;
  };

  V.ecranChangelog = (ctx) => {
    const TYPES = { nouveau: 'Nouveau', amelioration: 'Amélioration', correction: 'Correction' };
    const versions = RDJ.CHANGELOG || [];
    return `
    <section class="ecran changelog">
      ${sousReglages(ctx)}
      ${teteEcran('changelog', 'Change log', 'Version actuelle : ' + esc(RDJ.VERSION || ''), 'Toutes les modifications de l\'application, de la plus récente à la plus ancienne.', '')}
      <ol class="cl-liste">
        ${versions.map((v, i) => `
          <li class="cl-version${i === 0 ? ' actuelle' : ''}">
            <div class="cl-repere"><span>${esc(v.version)}</span></div>
            <div class="cl-carte">
              <div class="cl-tete">
                <h3>Version ${esc(v.version)} · ${esc(v.titre)}</h3>
                ${i === 0 ? '<span class="cl-date"><em>version actuelle</em></span>' : ''}
              </div>
              <ul>
                ${v.changements.map(([type, texte]) => `<li><span class="cl-type ${esc(type)}">${TYPES[type] || esc(type)}</span>${esc(texte)}</li>`).join('')}
              </ul>
            </div>
          </li>`).join('')}
      </ol>
    </section>`;
  };

  /** Carte « Chambres » des réglages : une case par chambre, rangée par étage et colorée selon son type ;
      un clic sur la case ouvre la liste des types (menu invisible posé sur la case). */
  function typesChambresReglages(ctx) {
    const types = ctx.cfg.typesChambre;
    const t = ctx.cfg.types;
    const etages = RDJ.planEtages(ctx.cfg.planFdc, ctx.cfg.dispositionEtages);
    const tri = (a, b) => a.localeCompare(b, 'fr', { numeric: true });
    const sans = etages.flatMap((e) => RDJ.chambresEtage(e)).filter((n) => !t[n]).sort(tri);
    const compte = types.map((x) => `<span title="${esc(x.nom)}"><i class="tc-${esc(x.code)}"></i><b>${esc(x.code)}</b> ${Object.values(t).filter((v) => v === x.code).length}</span>`).join('');
    return `
      <section class="carte rg-carte rg-chambres">
        ${teteCarte('🛏', 'Chambres', 'menthe', `<label class="tc-nombre" title="Sert au calcul du taux d'occupation"><input type="number" min="1" data-reglage="nbChambres" value="${ctx.cfg.nbChambres}" aria-label="Nombre de chambres de l'hôtel"> chambres</label>`)}
        <p class="aide">Cliquez sur une chambre pour changer son type.</p>
        <div class="tc-etages">
          ${etages.map((e) => `
            <div class="tc-etage">
              <span class="tc-nom">${esc(e.nom.replace(' étage', '').replace('Rez-de-chaussée', 'RDC'))}</span>
              <div class="tc-grille">${RDJ.chambresEtage(e).slice().sort(tri).map((n) => `
                <label class="tc${t[n] ? ' tc-' + esc(t[n]) : ' tc-vide'}" title="Chambre ${esc(n)} : ${t[n] ? esc(t[n]) : 'sans type'}"><span>${esc(n)}</span><select data-type-chambre="${esc(n)}" aria-label="Type de la chambre ${esc(n)}">
                    <option value="">—</option>${types.map((x) => `<option value="${esc(x.code)}" ${t[n] === x.code ? 'selected' : ''}>${esc(x.code)} · ${esc(x.nom)}</option>`).join('')}
                  </select></label>`).join('')}
              </div>
            </div>`).join('')}
        </div>
        <div class="tc-compte">${compte}${sans.length ? `<span class="tc-sans" title="${esc(sans.join(', '))}">${sans.length} chambre${sans.length > 1 ? 's' : ''} sans type</span>` : ''}</div>
      </section>`;
  }

  /** En-tête d'une carte des réglages : icône de couleur, titre, puis à droite un voyant ou un champ. */
  const teteCarte = (icone, titre, couleur, droite) => `
        <header class="rg-tete"><span class="rg-ico rg-${couleur}" aria-hidden="true">${icone}</span><h3>${esc(titre)}</h3>${droite ? `<span class="rg-droite">${droite}</span>` : ''}</header>`;

  V.ecranReglages = (ctx) => {
    const r = ctx.cfg;
    const sauv = ctx.etat.derniereSauvegarde;
    // voyant de la sauvegarde : vert si elle a moins de 7 jours
    const joursSauv = sauv ? RDJ.ecartJours(RDJ.aujourdhui(), sauv.slice(0, 10)) : null;
    const quandSauv = !sauv ? 'jamais' : joursSauv === 0 ? 'aujourd\'hui à ' + sauv.slice(11, 16).replace(':', 'h')
      : joursSauv === 1 ? 'hier à ' + sauv.slice(11, 16).replace(':', 'h') : 'le ' + RDJ.dateFr(sauv.slice(0, 10)).slice(0, 5);
    const voyantSauv = `<span class="rg-voyant ${sauv && joursSauv < 7 ? 'ok' : 'att'}">${sauv && joursSauv < 7 ? '✓ ' : ''}${esc(quandSauv)}</span>`;
    const voyantCode = `<span class="rg-voyant ${ctx.pinDefini ? 'ok' : 'non'}">${ctx.pinDefini ? '✓ activé' : 'pas de code'}</span>`;
    const dossier = !RDJ.dossierSauv.possible
      ? '<b>Téléchargements</b><small class="rg-note">Ce navigateur ne permet pas de choisir un dossier : pour enregistrer dans le dossier « save » de l\'appli, ouvrez-la avec Chrome ou Edge.</small>'
      : RDJ.dossierSauv.nom
        ? `<b>${esc(RDJ.dossierSauv.nom.toLowerCase() === 'save' ? RDJ.dossierSauv.nom : RDJ.dossierSauv.nom + '/save')}</b> <small>· ${RDJ.dossierSauv.GARDER} dernières gardées</small>`
        : '<b>pas encore choisi</b> <small>(demandé à la première sauvegarde)</small>';
    return `
    <section class="ecran reglages">
      ${sousReglages(ctx)}
      ${teteEcran('reglages', 'Réglages', 'Version ' + esc(RDJ.VERSION || ''),
        'Les changements sont enregistrés tout de suite.', '')}

      <div class="rg-colonnes">
        <div class="rg-col">
          <section class="carte rg-carte">
            ${teteCarte('🏨', 'Hôtel', 'sauge')}
            <label>Nom de l'hôtel <input type="text" data-reglage="hotel" value="${esc(r.hotel)}"></label>
            <p class="aide">Pied de page de l'accueil : horaires clés (case vide = non affiché).</p>
            <div class="rg-horaires-grille">
              ${r.horaires.map((h) => `<label>${esc(h.nom)}<input type="text" data-reglage="horaire-${h.id}" value="${esc(r.horairesValeurs[h.id])}" placeholder="non affiché"></label>`).join('')}
            </div>
          </section>

          <section class="carte rg-carte rg-impressions">
            ${teteCarte('🖨', 'Impressions de la nuit', 'ciel')}
            <p class="aide">Feuilles imprimées par « Tout imprimer » sur l'accueil, dans cet ordre.</p>
            <div class="rg-feuilles">
              ${FEUILLES_NUIT.map(([k, lib]) => `
                <div class="rg-feuille f-${k}${r.impressionNuit[k] ? ' coche' : ''}">
                  <label><input type="checkbox" data-reglage="impression-${k}"${r.impressionNuit[k] ? ' checked' : ''}>${esc(lib)}</label>
                  ${k === 'fdc' ? `<label class="rg-ex">× <input type="number" min="1" max="50" data-reglage="nbExemplairesFdc" value="${r.nbExemplairesFdc}" aria-label="Exemplaires de la feuille de chambre"></label>` : ''}
                </div>`).join('')}
            </div>
            <label class="rg-case"><input type="checkbox" data-reglage="rectoVerso"${r.rectoVerso ? ' checked' : ''}>
              <span><b>L'imprimante imprime en recto verso</b><small>Chaque feuille de chambre reste seule sur sa feuille (une page blanche est ajoutée derrière). Le rapport tient sur les deux faces d'une feuille ; la cuisson PDJ, le plan et l'historique se suivent ensuite.</small></span></label>
          </section>

          <section class="carte rg-carte">
            ${teteCarte('🥐', 'Cuisson PDJ', 'beurre')}
            <p class="aide">Croissants et pains au chocolat : quantité arrondie à la plaque entière, puis répartie en fournées.</p>
            <div class="rg-horaires-grille rg-trois">
              <label>Pièces par plaque<input type="number" min="1" max="60" data-reglage="piecesParPlaque" value="${r.piecesParPlaque}"></label>
              <label>Fournée de ${esc(r.fournees[0].heure)} (%)<input type="number" min="0" max="100" data-reglage="fournee1" value="${r.fournees[0].part}"></label>
              <label>Fournée de ${esc(r.fournees[1].heure)} (%)<input type="number" min="0" max="100" data-reglage="fournee2" value="${r.fournees[1].part}"></label>
            </div>
            <p class="aide rg-sous">Réserve : ${r.fournees[2].part} %, cuite seulement si le buffet baisse.</p>
          </section>
        </div>

        <div class="rg-col">
          ${typesChambresReglages(ctx)}

          <section class="carte rg-carte">
            ${teteCarte('💾', 'Sauvegarde', 'lilas', voyantSauv)}
            <p class="rg-etat">Données enregistrées dans ce navigateur, sur ce poste${RDJ.store.disponible ? '' : ' — <b class="rouge">stockage indisponible : les données seront perdues à la fermeture</b>'}. Dossier : ${dossier}</p>
            <div class="boutons">
              <button class="btn primaire" data-action="sauvegarder">Sauvegarder (.json)</button>
              <button class="btn" data-action="restaurer">Restaurer…</button>
              ${RDJ.dossierSauv.possible ? '<button class="btn" data-action="dossier-sauv">Changer de dossier…</button>' : ''}
            </div>
            <label class="rg-case"><input type="checkbox" data-reglage="sauvegardeHebdo"${ctx.etat.reglages.sauvegardeHebdo ? ' checked' : ''}>
              <span><b>Sauvegarde hebdomadaire automatique</b><small>À l'ouverture, une sauvegarde est faite si la dernière date de 7 jours ou plus.</small></span></label>
            <p class="aide rg-sous"><b>Deux ordinateurs ?</b> Choisissez sur chacun le même dossier (celui de l'appli, par le réseau sur l'autre poste) : les données se synchronisent toutes seules (historique compris). Dans Chrome, répondez « Autoriser à chaque visite » quand il demande l'accès.</p>
          </section>

          <section class="carte rg-carte rg-code">
            ${teteCarte('🔒', 'Code d\'accès', 'peche', voyantCode)}
            ${ctx.pinDefini ? `
            <p class="aide">Les Réglages et le Change log se reverrouillent seuls après 10 minutes sans action, ou à la fermeture de l'appli.</p>
            <div class="rg-code-ligne">
              <button class="btn primaire" data-action="verrouiller-reglages">Verrouiller maintenant</button>
              <button class="btn danger" data-action="pin-supprimer">Supprimer le code</button>
            </div>
            <div class="rg-code-ligne">
              <label>Nouveau code<input type="password" id="pin-nouveau" inputmode="numeric" autocomplete="new-password" maxlength="8" placeholder="4 à 8 chiffres"></label>
              <label>Confirmer<input type="password" id="pin-confirme" inputmode="numeric" autocomplete="new-password" maxlength="8"></label>
              <button class="btn" data-action="pin-definir">Changer le code</button>
            </div>` : `
            <p class="aide">Réservez les Réglages et le Change log : un code de 4 à 8 chiffres sera demandé à chaque ouverture, sur ce poste.</p>
            <div class="rg-code-ligne">
              <label>Code<input type="password" id="pin-nouveau" inputmode="numeric" autocomplete="new-password" maxlength="8" placeholder="4 à 8 chiffres"></label>
              <label>Confirmer<input type="password" id="pin-confirme" inputmode="numeric" autocomplete="new-password" maxlength="8"></label>
              <button class="btn primaire" data-action="pin-definir">Protéger les Réglages</button>
            </div>`}
          </section>

          <section class="carte rg-carte danger">
            ${teteCarte('⚠️', 'Supprimer toutes les données', 'rose')}
            <p class="aide">Efface les données importées, tout l'historique des nuits, les corrections et les saisies. Une sauvegarde est faite juste avant.</p>
            <button class="btn danger" data-action="tout-supprimer">Supprimer toutes les données…</button>
          </section>
        </div>
      </div>
    </section>`;
  };
})();
