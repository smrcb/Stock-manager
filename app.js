'use strict';
const $ = (s, r = document) => r.querySelector(s);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euros = n => n == null ? '' : n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const jour = t => t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const pluriel = (n, un, des) => n + ' ' + (n > 1 ? des || un + 's' : un);
const plat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isoLocal = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

let connexion = null, demo = false, etat = null, erreur = '', charge = false, vue = 'stock';
const filtreV = { origine: '', texte: '', mois: '', lieu: '', max: 60 };
const filtre = { texte: '', lieu: 'tout', marque: '', ignores: false };
let envoi = { codes: [], label: null, bon: null, note: '', cherche: '' };

const ICONES = {
  stock: '<path d="M3 8l9-4 9 4v9l-9 4-9-4zM3 8l9 4 9-4M12 12v9"/>',
  ecarts: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>',
  ventes: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/>',
  envoyer: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  activite: '<path d="M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>',
  reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/>'
};
const VUES = { stock: 'Stock', ecarts: 'Écarts', ventes: 'Ventes', envoyer: 'Envoyer', activite: 'Activité', reglages: 'Réglages' };

/* ── Serveur ── */
async function api(action, donnees = {}) {
  if (demo) return apiDemo(action, donnees);
  try { return await appelServeur(connexion, action, donnees); }
  catch (e) {
    if (e.serveur) throw e;
    throw new Error(navigator.onLine === false ? 'Pas de connexion internet.' : 'Le serveur ne répond pas. Actualise pour vérifier avant de recommencer.');
  }
}
function apiDemo(action, d) {
  if (action === 'etat') return donneesDemo();
  if (action === 'vendre') {
    const p = etat.paires.find(x => x.code === d.code); if (p) p.statut = 'vendue';
    etat.ecarts = etat.ecarts.filter(x => x.code !== d.code);
    etat.activite.unshift({ id: String(Date.now()), t: Date.now(), type: 'vente', titre: 'Vente inscrite : ' + d.code, texte: euros(d.prix) + ' HT', annulable: false });
  }
  if (action === 'ignorer') etat.ecarts.find(x => x.id === d.id).ignore = d.ignore;
  if (action === 'reglages') return { reglages: Object.assign(etat.reglages, d) };
  if (action === 'photos') return { faits: 0 };
  return {};
}
async function actualiser() {
  if (charge) return;
  charge = true; dessinerNav(); majTete();
  try {
    const e = await api('etat');
    etat = e; erreur = '';
    if (!demo) { await Memoire.ecrire('etat', e); if (e.activite[0]) await Memoire.ecrire('dernierVu', e.activite[0].t); }
  } catch (x) { erreur = x.message; }
  charge = false; dessiner();
}
function message(t, long) {
  const m = $('#message');
  m.textContent = t; m.classList.add('la');
  clearTimeout(message.t); message.t = setTimeout(() => m.classList.remove('la'), long ? 7000 : 3500);
}
async function pendant(bouton, texte, f) {
  const avant = bouton.textContent;
  bouton.disabled = true; bouton.textContent = texte;
  try { return await f(); }
  catch (e) { message(e.message, true); }
  finally { bouton.disabled = false; bouton.textContent = avant; }
}

/* ── Affichage ── */
const aTraiter = () => etat ? etat.ecarts.filter(e => !e.ignore && !e.attente) : [];

function dessinerNav() {
  document.body.classList.toggle('connecte', !!(connexion || demo));
  $('#nav').hidden = !(connexion || demo);
  $('#nav').style.display = $('#nav').hidden ? 'none' : '';
  const n = aTraiter().length;
  $('#nav').innerHTML = Object.keys(VUES).map(v => `<button data-vue="${v}" ${v === vue ? 'aria-current="page"' : ''}>
    <svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[v]}</svg>${VUES[v]}${v === 'ecarts' && n ? `<b aria-label="${n} à traiter">${n}</b>` : ''}</button>`).join('');
}
const heureMaj = () => charge ? 'Lecture des feuilles…' : etat ? 'Mis à jour à ' + new Date(etat.maj).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
function majTete() { const m = $('#maj'); if (m) m.textContent = heureMaj(); const b = $('[data-a=actualiser]'); if (b) b.disabled = charge; }
const tete = (titre, sous) => `<header class="tete"><div><h1>${titre}</h1><p class="gris">${sous || ''}</p></div>
  <div style="text-align:right"><button class="bouton" data-a="actualiser" ${charge ? 'disabled' : ''}>Actualiser</button><p class="gris petit" id="maj">${heureMaj()}</p></div></header>
  ${demo ? '<p class="alerte">Mode démo : données inventées, rien n\'est écrit ni envoyé. <button class="bouton lien" data-a="quitter-demo">Connecter mes feuilles</button></p>' : ''}
  ${erreur ? `<p class="alerte" role="alert">${E(erreur)}${etat ? ' Les données affichées datent de la dernière lecture.' : ''}</p>` : ''}`;

function dessiner() {
  dessinerNav();
  if (!connexion && !demo) return void ($('#vue').innerHTML = vueConnexion());
  if (!etat) return void ($('#vue').innerHTML = tete(VUES[vue]) + (erreur ? '<button class="bouton" data-vue="reglages-connexion" data-a="deconnecter">Modifier la connexion</button>' : '<p class="vide gris">Lecture de societe et de Stock. La première fois prend une dizaine de secondes.</p>'));
  $('#vue').innerHTML = { stock: vueStock, ecarts: vueEcarts, ventes: vueVentes, envoyer: vueEnvoyer, activite: vueActivite, reglages: vueReglages }[vue]();
}
function aller(v) { vue = VUES[v] ? v : 'stock'; history.replaceState(null, '', '#' + vue); dessiner(); scrollTo(0, 0); }

/* Stock */
const EN_STOCK = ['stock', 'transit', 'ailleurs'];
const ordreTaille = t => { const l = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'], k = (/\(([A-Z]+)\)/.exec(t) || [, t])[1]; if (l.includes(k)) return l.indexOf(k);
  const m = /^(\d+(?:\.\d+)?)(?:\s+(\d)\/(\d))?/.exec(t); return m ? Number(m[1]) + (m[2] ? m[2] / m[3] : 0) : 999; };
// Le défaut est écrit à la fin du nom dans Stock : REP BOX, BOX DAMAGED, USED…
const RX_DEFAUT = /\s*\(?\b(pas de box|no box|rep(?:lace(?:ment)?)? ?box|box|damaged|used|fake|bo[iî]te|d[ée]faut)(?![\wé]).*$/i;
const NOMS_DEFAUT = [[/^rep(lace(ment)?)? ?box$/i, 'Boîte de remplacement'], [/^(box damaged|damaged box)$/i, 'Boîte abîmée'], [/^no box$/i, 'Sans boîte'], [/^used$/i, 'Paire déjà portée'], [/^fake$/i, 'Signalée comme fausse']];
function defaut(p) {
  const m = RX_DEFAUT.exec(p.nom || '');
  if (!m) return '';
  const t = m[0].trim().replace(/^\(|\)$/g, ''), f = NOMS_DEFAUT.find(([x]) => x.test(t));
  return f ? `${f[1]} (${t})` : t;
}
// Une étiquette par taille et par emplacement.
const groupe = p => p.statut === 'transit' ? 'transit' : p.statut !== 'ailleurs' ? '' : /\bhome\b/.test(plat(p.loc)) ? 'home' : /\bselect\b/.test(plat(p.loc)) ? 'select' : 'ailleurs';
const RANG_GROUPE = ['', 'home', 'select', 'ailleurs', 'transit'];
function legende() {
  const l = pairesFiltrees(), g = new Set(l.map(groupe));
  const x = [[l.some(defaut), 'defaut', 'Défaut'], [g.has('home'), 'home', 'Home'], [g.has('select'), 'select', 'Select'], [g.has('transit') || g.has('ailleurs'), 'transit', g.has('ailleurs') ? 'Transit ou ailleurs' : 'Transit']].filter(y => y[0]);
  return x.length ? `<p class="legende petit"><span><i></i>Bon état</span>${x.map(y => `<span><i class="${y[1]}"></i>${y[2]}</span>`).join('')}</p>` : '';
}
function pairesFiltrees() {
  const mots = plat(filtre.texte).split(/\s+/).filter(Boolean);
  return etat.paires.filter(p => {
    if (filtre.lieu === 'tout' ? !EN_STOCK.includes(p.statut) : p.statut !== filtre.lieu) return false;
    if (filtre.marque && plat(p.marque) !== filtre.marque) return false;
    const h = plat([p.code, p.nom, p.marque, p.sku, p.taille, p.ordre, p.com].join(' '));
    return mots.every(m => h.includes(m));
  });
}
function listeModeles() {
  const g = new Map();
  pairesFiltrees().forEach(p => { const k = p.sku || p.modele; if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  if (!g.size) return `<div class="vide"><h2>Aucune paire ici</h2><p>Change la recherche ou le filtre.</p></div>`;
  return legende() + [...g].sort((a, b) => b[1].length - a[1].length || a[1][0].modele.localeCompare(b[1][0].modele)).map(([k, l]) => {
    const t = new Map();
    l.forEach(p => { const c = p.taille + '|' + groupe(p); if (!t.has(c)) t.set(c, []); t.get(c).push(p); });
    return `<article class="modele">${vignette(l[0].sku, l[0].marque)}
      <div class="entre"><div><h3>${E(l[0].modele.replace(RX_DEFAUT, ''))}</h3><p class="gris petit">${E(l[0].marque)} <span class="code">${E(l[0].sku)}</span></p></div><p class="code">${pluriel(l.length, 'paire')}</p></div>
      <div class="tailles">${[...t].sort((a, b) => ordreTaille(a[0].split('|')[0]) - ordreTaille(b[0].split('|')[0]) || RANG_GROUPE.indexOf(groupe(a[1][0])) - RANG_GROUPE.indexOf(groupe(b[1][0]))).map(([c, x]) => {
        // Blanche dès qu'une paire est en bon état ; orange si toutes ont un défaut.
        const g = groupe(x[0]), nd = x.filter(defaut).length, cl = [g === 'ailleurs' ? 'transit' : g, nd === x.length && !['home', 'select'].includes(g) ? 'defaut' : nd ? 'avec-defaut' : ''].join(' ');
        const lieu = { transit: ' en transit', home: ' à la maison', select: ' en select', ailleurs: ' hors Stock' }[g] || '';
        return `<button class="etiquette ${cl}" data-a="taille" data-k="${E(k)}" data-t="${E(x[0].taille)}" data-s="${g}" aria-label="Taille ${E(x[0].taille)}, ${pluriel(x.length, 'paire')}${lieu}${nd ? ', dont ' + nd + ' avec défaut' : ''}">
          <strong>${E((/\(([A-Z]+)\)/.exec(x[0].taille) || [, x[0].taille])[1] || '?')}</strong><span>${g ? g + (x.length > 1 ? ' ×' + x.length : '') : '×' + x.length}</span></button>`;
      }).join('')}</div></article>`;
  }).join('');
}
function vueStock() {
  const n = s => etat.paires.filter(p => p.statut === s).length;
  const dispo = EN_STOCK.reduce((a, s) => a + n(s), 0);
  const cout = etat.paires.filter(p => EN_STOCK.includes(p.statut)).reduce((a, p) => a + (p.cout || 0), 0);
  const marques = [...new Map(etat.paires.filter(p => p.marque).map(p => [plat(p.marque), p.marque])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const f = [['tout', 'Tout', dispo], ['stock', 'Sur place', n('stock')], ['transit', 'En transit', n('transit')], ['ailleurs', 'Ailleurs', n('ailleurs')], ['vendue', 'Vendues, à cocher dans Stock', n('vendue')], ['apart', 'Mises de côté', n('apart')]];
  return tete('Stock', `${pluriel(dispo, 'paire')}, ${Math.round(cout).toLocaleString('fr-FR')} € HT d'achat connus`) +
    `<div class="outils"><input type="search" id="recherche" placeholder="Modèle, code, SKU, taille" aria-label="Rechercher" value="${E(filtre.texte)}">
      <select id="marque" aria-label="Marque" style="width:auto;max-width:42vw"><option value="">Toutes</option>${marques.map(([k, m]) => `<option value="${E(k)}" ${k === filtre.marque ? 'selected' : ''}>${E(m)}</option>`).join('')}</select></div>
    <div class="filtres">${f.filter(x => x[2] || x[0] === 'tout').map(([k, t, c]) => `<button data-a="lieu" data-k="${k}" aria-pressed="${filtre.lieu === k}">${t} ${c}</button>`).join('')}</div>
    <div id="liste">${listeModeles()}</div>`;
}
function panneauTaille(k, taille, transit) {
  const l = pairesFiltrees().filter(p => (p.sku || p.modele) === k && p.taille === taille && groupe(p) === transit)
    .sort((a, b) => !!defaut(a) - !!defaut(b));
  ouvrir(E(l[0].modele.replace(RX_DEFAUT, '')) + ', ' + E(taille), l.map(p => {
    const i = etat.paires.indexOf(p), age = p.achat ? Math.floor((Date.now() - p.achat) / 864e5) : null;
    return `<div class="ligne"><h3 class="code">${E(p.code || 'Sans code')}</h3>
      ${defaut(p) ? `<p class="note-defaut">Défaut : ${E(defaut(p))}</p>` : ''}
      <p class="petit gris">${E(p.loc)}</p>${p.com && !plat(defaut(p)).includes(plat(p.com)) ? `<p class="petit">Commentaire : ${E(p.com)}</p>` : ''}
      <p class="petit">${p.achat ? `Achetée le ${jour(p.achat)}, il y a ${pluriel(age, 'jour')}` : 'Date d\'achat inconnue'}${p.cout != null ? `, ${euros(p.cout)} HT` : ''}</p>
      ${p.ordre ? `<p class="petit gris">Commande ${E(p.ordre)}</p>` : ''}
      ${p.statut === 'vendue' ? '<p class="petit">Déjà vendue dans societe, pas encore cochée dans Stock.</p>' : p.ligne ? '' : '<p class="petit rouge">Pas en INSTOCK dans societe : la vente ne peut pas être inscrite.</p>'}
      <div class="actions">${p.ligne ? `<button class="bouton fort" data-a="vendre" data-i="${i}">Inscrire la vente</button>` : ''}
        ${p.code ? `<button class="bouton" data-a="vers-envoi" data-c="${E(p.code)}">Envoyer le label</button><button class="bouton lien" data-a="copier" data-c="${E(p.code)}">Copier le code</button>` : ''}</div></div>`;
  }).join(''));
}
function ouvrir(titre, corps) {
  const d = $('#panneau');
  d.innerHTML = `<div class="entre" style="align-items:flex-start"><h2 id="titre-panneau">${titre}</h2><button class="bouton lien fermer" data-a="fermer">Fermer</button></div>${corps}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const fermer = () => $('#panneau').open && $('#panneau').close();

/* Vente */
let enVente = null;
function panneauVente(p) {
  enVente = p;
  ouvrir('Inscrire la vente', `<p class="code">${E(p.code)}</p><p class="gris">${E(p.nom)}, ${E(p.taille)}</p>
    <form id="f-vente"><div class="duo">
      <label class="champ">Prix de vente HT<input name="prix" inputmode="decimal" autocomplete="off" required placeholder="0,00" value="${p.prix != null ? String(p.prix).replace('.', ',') : ''}"></label>
      <label class="champ">Date de vente<input name="date" type="date" required max="${isoLocal(Date.now())}" value="${isoLocal(p.date || Date.now())}"></label></div>
      <label class="coche" style="margin-top:12px"><input type="checkbox" name="tva"> Remplir aussi le prix TTC (TVA 20 %)</label>
      <p id="marge" class="gris" aria-live="polite">${margeTexte(p, p.prix)}</p>
      ${p.lieu ? `<p class="petit gris">Prix repris de l'onglet Vente (${E(p.lieu)}).</p>` : ''}
      ${p.ambigu ? '<p class="petit rouge">Ce code a peut-être servi à une autre paire : vérifie le prix et la date.</p>' : ''}
      <div class="actions"><button class="bouton fort">Inscrire dans societe</button></div></form>`);
  $('#f-vente [name=prix]').focus();
}
const lirePrix = s => { const t = String(s).replace(/[\s€]/g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
function margeTexte(p, prix) {
  if (p.cout == null) return 'Prix d\'achat inconnu.';
  if (!(prix > 0)) return `Achetée ${euros(p.cout)} HT.`;
  const g = prix - p.cout;
  return `Achetée ${euros(p.cout)} HT. ${g >= 0 ? 'Bénéfice' : 'Perte'} : ${euros(Math.abs(g))} (${Math.round(g / p.cout * 100)} %).`;
}

/* Écarts */
const TYPES = [
  ['vendu_stock', 'Vendues dans Stock, pas dans societe', 'Il reste à inscrire la vente.'],
  ['code', 'Même paire, code différent', 'Même SKU et même taille. Vérifie le numéro de commande, puis corrige le code dans societe.'],
  ['absent_stock', 'Dans societe, introuvables dans Stock', 'Vendues, perdues, ou jamais ajoutées dans Stock.'],
  ['retour', 'Retour demandé dans Stock, INSTOCK dans societe', 'Passe la paire en RETURN dans societe si le retour est confirmé.'],
  ['taille', 'Taille différente', 'Même code, mais deux tailles. Regarde la boîte.'],
  ['doublon', 'Codes en double', 'Le même code désigne plusieurs paires.'],
  ['sans_code', 'Paires sans code', 'Impossible de les comparer.'],
  ['vendu_societe', 'Vendues dans societe, pas dans Stock', 'La case « Vendu ? » n\'est pas cochée dans Stock. Les ventes récentes ne déclenchent pas d\'alerte.']
];
function detailEcart(e) {
  switch (e.type) {
    case 'vendu_stock': return e.vente ? `Vendue ${euros(e.vente.prix)} HT${e.vente.lieu ? ' sur ' + e.vente.lieu : ''}${e.vente.date ? ', le ' + jour(e.vente.date) : ''}` : '';
    case 'code': return `societe : ${e.code}, Stock : ${e.codeStock}`;
    case 'taille': return `societe : ${e.taille}, Stock : ${e.tailleStock}`;
    case 'doublon': return `${e.ou}, lignes ${e.lignes.join(', ')}`;
    case 'sans_code': return 'Dans ' + e.ou;
    case 'vendu_societe': return `Vendue le ${jour(e.dateVente) || 'date inconnue'}${e.prix ? ', ' + euros(e.prix) + ' HT' : ''}`;
    default: return e.loc ? 'Localisation : ' + e.loc : '';
  }
}
function vueEcarts() {
  const ign = etat.ecarts.filter(e => e.ignore).length, l = etat.ecarts.filter(e => e.ignore === filtre.ignores);
  const n = aTraiter().length;
  let h = tete('Écarts', n ? pluriel(n, 'écart') + ' à traiter entre societe et Stock' : 'societe et Stock sont d\'accord');
  if (ign || filtre.ignores) h += `<div class="filtres"><button data-a="voir-ignores" data-k="" aria-pressed="${!filtre.ignores}">À traiter</button><button data-a="voir-ignores" data-k="1" aria-pressed="${filtre.ignores}">Ignorés ${ign}</button></div>`;
  if (!l.length) return h + `<div class="vide"><h2>${filtre.ignores ? 'Aucun écart ignoré' : 'Rien à corriger'}</h2><p>${filtre.ignores ? '' : 'Tu recevras une alerte au prochain écart.'}</p></div>`;
  return h + TYPES.map(([t, titre, aide]) => {
    const x = l.filter(e => e.type === t);
    return x.length ? `<section><h2>${titre} (${x.length})</h2><p class="gris">${aide}</p>${x.map(e => `<div class="ligne">
      <div class="entre"><h3 class="code">${E(e.code || e.nom)}</h3><span class="petit gris">${[e.ligneSociete && 'societe ligne ' + e.ligneSociete, e.ligneStock && 'Stock ligne ' + e.ligneStock].filter(Boolean).join(', ')}</span></div>
      <p class="petit">${E(e.nom)}, ${E(e.taille)}</p><p class="petit gris">${E(detailEcart(e))}</p>
      <div class="actions">${t === 'vendu_stock' ? `<button class="bouton fort" data-a="vendre-ecart" data-id="${E(e.id)}">Inscrire la vente</button>` : ''}
      ${t === 'code' ? `<button class="bouton" data-a="copier" data-c="${E(e.codeStock)}">Copier le code de Stock</button>` : ''}
      <button class="bouton lien" data-a="ignorer" data-id="${E(e.id)}">${e.ignore ? 'Ne plus ignorer' : 'Ignorer'}</button></div></div>`).join('')}</section>` : '';
  }).join('');
}

/* Ventes */
const nomMois = k => { const t = new Date(k + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const vignette = (sku, marque) => etat.photos[sku] ? `<img class="photo" src="${E(etat.photos[sku])}" data-ini="${E((marque || '?').slice(0, 2).toUpperCase())}" alt="" loading="lazy" referrerpolicy="no-referrer">`
  : `<div class="photo" aria-hidden="true">${E((marque || '?').slice(0, 2).toUpperCase())}</div>`;
function listeVentes() {
  const mots = plat(filtreV.texte).split(/\s+/).filter(Boolean);
  const l = (etat.ventes || []).filter(v => (!filtreV.origine || v.origine === filtreV.origine) && (!filtreV.mois || (v.date && isoLocal(v.date).slice(0, 7) === filtreV.mois)) && (!filtreV.lieu || plat(v.lieu) === filtreV.lieu)
    && mots.every(m => plat([v.code, v.nom, v.marque, v.sku, v.taille, v.lieu].join(' ')).includes(m)));
  if (!l.length) return '<div class="vide"><h2>Aucune vente ici</h2><p>Le détail remonte à 90 jours. Change la recherche ou les filtres.</p></div>';
  let j = '';
  return l.slice(0, filtreV.max).map(v => {
    const d = v.date ? new Date(v.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Date inconnue';
    const g = v.prix != null && v.cout != null ? v.prix - v.cout : null, t = d !== j ? `<h2 class="jour">${d}</h2>` : ''; j = d;
    return `${t}<article class="vente">${vignette(v.sku, v.marque)}<div><h3>${E(v.nom)}</h3><p class="petit"><span class="code">${E(v.code || 'Sans code')}</span></p>
      <p class="petit gris">Taille ${E(v.taille)}${v.lieu ? ', ' + E(v.lieu) : ''}${v.origine === 'moi' && !filtreV.origine ? ', mise à la main' : ''}</p>${v.ecart ? `<button class="bouton" style="margin-top:7px" data-a="vendre-ecart" data-id="${E(v.ecart)}">Inscrire dans societe</button>` : ''}</div>
      <div class="montant"><strong>${v.prix != null ? euros(v.prix) : 'Sans prix'}</strong>${g != null ? `<span class="petit ${g < 0 ? 'rouge' : 'vert'}">${g < 0 ? '−' : '+'}${euros(Math.abs(g))}</span>` : ''}</div></article>`;
  }).join('') + (l.length > filtreV.max ? `<div class="actions"><button class="bouton" data-a="plus-ventes">Afficher plus de ventes (${l.length - filtreV.max})</button></div>` : '');
}
function vueVentes() {
  const mois = etat.mois || [], m = mois.find(x => x.k === filtreV.mois);
  const lieux = [...new Map((etat.ventes || []).filter(v => v.lieu).map(v => [plat(v.lieu), v.lieu])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  return tete('Ventes', 'Montants HT, d\'après les paires SOLD de societe') +
    `<div class="outils trois"><input type="search" id="recherche-ventes" placeholder="Modèle, code, taille" aria-label="Rechercher une vente" value="${E(filtreV.texte)}">
      <select id="mois" aria-label="Mois"><option value="">90 derniers jours</option>${mois.map(x => `<option value="${x.k}" ${x.k === filtreV.mois ? 'selected' : ''}>${nomMois(x.k)}</option>`).join('')}</select>
      <select id="lieu-vente" aria-label="Lieu de vente"><option value="">Tous les sites</option>${lieux.map(([k, t]) => `<option value="${E(k)}" ${k === filtreV.lieu ? 'selected' : ''}>${E(t)}</option>`).join('')}</select></div>
    ${(etat.ventes || []).some(v => v.origine) ? `<div class="filtres" style="margin-top:6px">${[['', 'Toutes'], ['moi', 'Mises à la main'], ['vente', 'Prix de l\'onglet Vente']].map(([k, t]) => `<button data-a="origine" data-k="${k}" aria-pressed="${filtreV.origine === k}">${t}</button>`).join('')}</div>` : (etat.ventes || []).length || !etat.ventes ? '<p class="alerte" style="margin-top:10px">Pour séparer tes ventes de celles de l\'onglet Vente, mets à jour le script Google : colle le dernier Code.gs, puis publie une nouvelle version.</p>' : ''}
    ${m || !filtreV.mois ? bilanVentes(m) : ''}<div id="liste-ventes">${listeVentes()}</div>`;
}
const AIDE_ORIGINE = {
  '': 'Toutes les ventes de societe.',
  moi: 'Ventes mises à la main dans societe, sans montant dans l\'onglet Vente.',
  vente: 'Ventes dont le montant est dans l\'onglet Vente.'
};
function bilanVentes(mois) {
  let m;
  if (mois && mois.moi) {
    const t = filtreV.origine ? [mois[filtreV.origine]] : [mois.moi, mois.vente];
    m = t.reduce((a, x) => ({ n: a.n + x.n, ca: a.ca + x.ca, pnl: a.pnl + x.pnl, inconnus: a.inconnus + x.inconnus }), { n: 0, ca: 0, pnl: 0, inconnus: 0 });
  } else if (mois) m = mois;
  else {
    const l = (etat.ventes || []).filter(v => !v.ecart && (!filtreV.origine || v.origine === filtreV.origine)), c = l.filter(v => v.prix != null && v.cout != null);
    m = { n: l.length, ca: l.reduce((a, v) => a + (v.prix || 0), 0), pnl: c.reduce((a, v) => a + v.prix - v.cout, 0), inconnus: l.length - c.length };
  }
  return `<p class="bilan"><strong>${pluriel(m.n, 'vente')}</strong> <span>${euros(m.ca)} de ventes</span> <span class="${m.pnl < 0 ? 'rouge' : 'vert'}">${euros(m.pnl)} de bénéfice</span></p>
    <p class="petit gris">${AIDE_ORIGINE[filtreV.origine]} Tous sites confondus, sans les ventes à inscrire.${m.inconnus ? ` Bénéfice sans ${pluriel(m.inconnus, 'vente')} dont le prix d'achat ou de vente manque.` : ''}</p>`;
}

/* Envoi */
function resultatsEnvoi() {
  const mots = plat(envoi.cherche).split(/\s+/).filter(Boolean);
  if (!mots.length) return '';
  const vus = {}, l = etat.paires.concat(etat.ecarts.filter(e => e.type === 'vendu_stock')).filter(p => p.code && !vus[p.code] && (vus[p.code] = 1) && !envoi.codes.includes(p.code)
    && mots.every(m => plat([p.code, p.nom, p.sku, p.taille].join(' ')).includes(m))).slice(0, 30);
  return l.length ? l.map(p => `<button type="button" data-a="ajouter-code" data-c="${E(p.code)}"><span class="code">${E(p.code)}</span><br><span class="petit gris">${E(p.nom)}, ${E(p.taille)}</span></button>`).join('') : '<p class="ligne gris">Aucune paire trouvée.</p>';
}
const trouver = c => etat.paires.find(p => p.code === c) || etat.ecarts.find(p => p.code === c) || { code: c, nom: '', taille: '' };
const depot = (k, titre, aide) => `<label class="depot ${envoi[k] ? 'plein' : ''}" data-depot="${k}"><input type="file" accept="application/pdf,image/png,image/jpeg" data-fichier="${k}">
  <strong>${titre}</strong><br><span class="petit gris">${envoi[k] ? E(envoi[k].nom) + '. Clique pour le remplacer.' : aide}</span></label>${envoi[k] && k === 'bon' ? '<button type="button" class="bouton lien" data-a="retirer-bon">Retirer le bon de vente</button>' : ''}`;
function vueEnvoyer() {
  if (!etat.reglages.webhook) return tete('Envoyer') + `<div class="vide"><h2>Ajoute ton webhook</h2><p>L'app y enverra le code de la paire, le label et le bon de vente.</p><div class="actions"><button class="bouton fort" data-vue="reglages">Ouvrir les réglages</button></div></div>`;
  return tete('Envoyer', 'Le code, le label et le bon de vente partent dans ton webhook.') + `<form id="f-envoi" style="max-width:620px">
    <label class="champ">Paires<input type="search" id="cherche-code" autocomplete="off" placeholder="Code, modèle ou taille" value="${E(envoi.cherche)}"></label>
    <div class="resultats" id="resultats">${resultatsEnvoi()}</div>
    ${envoi.codes.length ? `<div class="choisis">${envoi.codes.map(c => `<button type="button" data-a="retirer-code" data-c="${E(c)}" aria-label="Retirer ${E(c)}"><span class="code">${E(c)}</span> ✕</button>`).join('')}</div>` : ''}
    ${depot('label', 'Label', 'PDF, PNG ou JPG. Clique ou dépose le fichier ici.')}
    ${depot('bon', 'Bon de vente (optionnel)', 'PDF, PNG ou JPG.')}
    <label class="champ">Note (optionnel)<input id="note" maxlength="500" value="${E(envoi.note)}"></label>
    <div class="actions"><button class="bouton fort" ${envoi.codes.length && envoi.label ? '' : 'disabled'}>Envoyer ${envoi.codes.length > 1 ? 'les ' + envoi.codes.length + ' codes' : 'le code'}</button></div>
    ${envoi.codes.length > 1 ? '<p class="petit gris">Un seul message, avec un label commun à ces paires.</p>' : ''}</form>`;
}
async function prendre(k, f) {
  if (!f) return;
  if (!/^(application\/pdf|image\/(png|jpeg))$/.test(f.type)) return message('Utilise un PDF, un PNG ou un JPG.', true);
  if (f.size > 8e6) return message('Fichier trop lourd : 8 Mo maximum.', true);
  const b64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = ko; r.readAsDataURL(f); });
  envoi[k] = { nom: f.name, type: f.type, b64 }; dessiner();
}

/* Activité */
function vueActivite() {
  return tete('Activité', 'Alertes, ventes inscrites et labels envoyés') + (etat.activite.length ? etat.activite.map(a => `<div class="ligne"><div class="entre"><h3>${E(a.titre)}</h3>
    <span class="petit gris">${new Date(a.t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
    <p class="petit gris" style="white-space:pre-line">${E(a.texte)}</p>${a.annulable ? `<div class="actions"><button class="bouton" data-a="annuler-vente" data-id="${E(a.id)}">Annuler cette vente</button></div>` : ''}</div>`).join('')
    : '<div class="vide"><h2>Rien pour l\'instant</h2><p>La première vérification sert de référence. Les alertes commencent à la suivante.</p></div>');
}

/* Réglages */
const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function vueReglages() {
  const r = etat.reglages, iphone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  return tete('Réglages') + `<div style="max-width:620px">
  <section style="margin-top:8px"><h2>Notifications</h2><p class="gris">${iphone ? 'Sur iPhone, ajoute d\'abord l\'app à l\'écran d\'accueil depuis Safari, puis ouvre-la depuis son icône.' : 'À activer sur chaque appareil. ' + pluriel(r.appareils, 'appareil') + ' pour l\'instant.'}</p>
    <div class="actions"><button class="bouton fort" data-a="push" ${pushPossible() && !demo ? '' : 'disabled'}>Activer sur cet appareil</button><button class="bouton lien" data-a="push-stop" ${pushPossible() && !demo ? '' : 'disabled'}>Désactiver ici</button></div></section>
  <section><h2>Alertes</h2>
    <label class="coche"><input type="checkbox" data-r="alerteEcarts" ${r.alerteEcarts ? 'checked' : ''}> Écart entre societe et Stock</label>
    <label class="coche"><input type="checkbox" data-r="alerteRupture" ${r.alerteRupture ? 'checked' : ''}> Produit plus en stock</label>
    <label class="champ">Un produit n'est plus en stock quand<select data-r="rupture"><option value="taille" ${r.rupture === 'taille' ? 'selected' : ''}>la dernière paire d'une taille est partie</option><option value="modele" ${r.rupture === 'modele' ? 'selected' : ''}>toutes les tailles du modèle sont parties</option></select></label></section>
  <section><h2>Photos et marques</h2><p class="gris">${r.kicks ? 'Clé KicksDB enregistrée. Les photos manquantes sont cherchées automatiquement, 15 modèles toutes les 15 minutes.' : 'Colle ta clé KicksDB pour compléter les photos et marques absentes de societe.'}${(etat.manquants || []).length ? ' ' + pluriel(etat.manquants.length, 'modèle') + ' à compléter.' : ''}</p>
    <form data-kicks><input name="u" type="password" placeholder="KICKS-…" aria-label="Clé KicksDB" autocomplete="off" required><div class="actions"><button class="bouton">Enregistrer</button>${r.kicks ? '<button type="button" class="bouton" data-a="photos">Chercher maintenant</button>' : ''}</div></form></section>
  <section><h2>Webhook des labels</h2><p class="gris">${r.webhook ? 'Un webhook est enregistré. Colles-en un autre pour le remplacer.' : 'Colle l\'adresse de ton webhook Discord ou de ton relais.'} L'adresse reste sur ton compte Google.</p>
    <form data-webhook="webhook"><input type="url" name="u" placeholder="https://" aria-label="Adresse du webhook des labels" autocomplete="off" required><div class="actions"><button class="bouton">Enregistrer</button></div></form></section>
  <section><h2>Alertes sur Discord (optionnel)</h2><p class="gris">${r.webhookAlertes ? 'Activé.' : 'Pour recevoir aussi les alertes dans un salon.'}</p>
    <form data-webhook="webhookAlertes"><input type="url" name="u" placeholder="https://" aria-label="Adresse du webhook des alertes" autocomplete="off" required><div class="actions"><button class="bouton">Enregistrer et tester</button>${r.webhookAlertes ? '<button type="button" class="bouton lien" data-a="couper-alertes">Désactiver</button>' : ''}</div></form></section>
  <section><h2>Connexion</h2><div class="actions"><button class="bouton" data-a="deconnecter">Déconnecter cet appareil</button></div></section></div>`;
}
function vueConnexion() {
  return `<div class="connexion"><h1>Connecte ton stock</h1><p class="gris" style="margin-top:8px">L'adresse et la clé viennent du script Google (étapes 1 et 2 du guide). Elles restent sur cet appareil.</p>
  ${erreur ? `<p class="alerte" role="alert" style="margin-top:14px">${E(erreur)}</p>` : ''}
  <form id="f-connexion"><label class="champ">Adresse de l'application Web<input name="url" type="url" required placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
  <label class="champ">Clé<input name="cle" type="password" required autocomplete="off"></label>
  <div class="actions"><button class="bouton fort">Connecter</button><button type="button" class="bouton" data-a="demo">Essayer avec des données de démo</button></div></form></div>`;
}
async function activerPush() {
  // La permission doit être demandée directement pendant le clic (obligatoire sur iPhone).
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications refusées. Autorise-les dans les réglages de ton appareil.');
  const reg = await navigator.serviceWorker.ready, brut = atob(etat.reglages.vapid.replace(/-/g, '+').replace(/_/g, '/'));
  const cle = Uint8Array.from(brut, c => c.charCodeAt(0));
  let s = await reg.pushManager.getSubscription();
  if (s) await s.unsubscribe();
  s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
  await api('abonner', { endpoint: s.endpoint });
  const { resultat } = await api('testPush');
  message(resultat.envoyes ? 'Notification de test envoyée.' : 'Appareil enregistré, mais le test n\'est pas parti. Regarde les journaux du script.', true);
  actualiser();
}

/* ── Actions ── */
const actions = {
  actualiser, fermer,
  lieu: b => { filtre.lieu = b.dataset.k; dessiner(); },
  taille: b => panneauTaille(b.dataset.k, b.dataset.t, b.dataset.s),
  vendre: b => panneauVente(etat.paires[b.dataset.i]),
  'vendre-ecart': b => { const e = etat.ecarts.find(x => x.id === b.dataset.id), v = e.vente || {};
    panneauVente({ code: e.code, nom: e.nom, taille: e.taille, cout: e.cout, ligne: e.ligneSociete, ordre: e.ordre, prix: v.prix, date: v.date, lieu: v.prix ? v.lieu : '', ambigu: e.ambigu }); },
  'vers-envoi': b => { if (!envoi.codes.includes(b.dataset.c)) envoi.codes.push(b.dataset.c); fermer(); aller('envoyer'); },
  copier: async b => { try { await navigator.clipboard.writeText(b.dataset.c); message('Code copié.'); } catch { message(b.dataset.c, true); } },
  'ajouter-code': b => { envoi.codes.push(b.dataset.c); envoi.cherche = ''; dessiner(); },
  'retirer-code': b => { envoi.codes = envoi.codes.filter(c => c !== b.dataset.c); dessiner(); },
  'retirer-bon': () => { envoi.bon = null; dessiner(); },
  'voir-ignores': b => { filtre.ignores = !!b.dataset.k; dessiner(); },
  ignorer: b => pendant(b, 'Un instant…', async () => { const e = etat.ecarts.find(x => x.id === b.dataset.id); await api('ignorer', { id: e.id, ignore: !e.ignore }); if (!demo) e.ignore = !e.ignore; dessiner(); }),
  'annuler-vente': b => confirm('Annuler cette vente ? La paire repassera INSTOCK dans societe.') && pendant(b, 'Annulation…', async () => { await api('annuler', { id: b.dataset.id }); message('Vente annulée.'); await actualiser(); }),
  push: b => pendant(b, 'Activation…', activerPush),
  'push-stop': b => pendant(b, 'Un instant…', async () => { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await api('desabonner', { endpoint: s.endpoint }); await s.unsubscribe(); } message('Notifications désactivées ici.'); actualiser(); }),
  'couper-alertes': b => pendant(b, 'Un instant…', async () => { etat.reglages = (await api('reglages', { webhookAlertes: '' })).reglages; dessiner(); }),
  photos: b => pendant(b, 'Recherche…', async () => {
    const r = await api('photos');
    message(r.avertissement || (r.faits ? `${pluriel(r.trouves, 'photo trouvée', 'photos trouvées')} sur ${pluriel(r.faits, 'modèle cherché', 'modèles cherchés')}.${r.restants ? ' Il en reste ' + r.restants + '.' : ''}` : 'Rien de nouveau à chercher.'), true);
    await actualiser();
  }),
  origine: b => { filtreV.origine = b.dataset.k; filtreV.max = 60; dessiner(); },
  'plus-ventes': () => { filtreV.max += 60; $('#liste-ventes').innerHTML = listeVentes(); },
  demo: async () => { demo = true; etat = null; await actualiser(); },
  'quitter-demo': () => { demo = false; etat = null; envoi = { codes: [], label: null, bon: null, note: '', cherche: '' }; dessiner(); },
  deconnecter: async () => { if (!demo && !confirm('Déconnecter cet appareil ? Tu devras recoller l\'adresse et la clé.')) return;
    if (!demo) { await Memoire.ecrire('connexion'); await Memoire.ecrire('etat'); } connexion = null; demo = false; etat = null; erreur = ''; dessiner(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-vue]');
  if (e.target === $('#panneau')) return fermer();
  if (!b) return;
  if (b.dataset.a) actions[b.dataset.a](b); else aller(b.dataset.vue);
});
document.addEventListener('input', e => {
  const c = e.target;
  if (c.id === 'recherche') { filtre.texte = c.value; $('#liste').innerHTML = listeModeles(); }
  if (c.id === 'recherche-ventes') { filtreV.texte = c.value; filtreV.max = 60; $('#liste-ventes').innerHTML = listeVentes(); }
  if (c.id === 'cherche-code') { envoi.cherche = c.value; $('#resultats').innerHTML = resultatsEnvoi(); }
  if (c.id === 'note') envoi.note = c.value;
  if (c.name === 'prix') $('#marge').textContent = margeTexte(enVente, lirePrix(c.value));
});
document.addEventListener('change', async e => {
  const c = e.target;
  if (c.id === 'marque') { filtre.marque = c.value; $('#liste').innerHTML = listeModeles(); }
  if (c.id === 'mois') { filtreV.mois = c.value; filtreV.max = 60; dessiner(); }
  if (c.id === 'lieu-vente') { filtreV.lieu = c.value; filtreV.max = 60; $('#liste-ventes').innerHTML = listeVentes(); }
  if (c.dataset.fichier) prendre(c.dataset.fichier, c.files[0]);
  if (c.dataset.r) try { etat.reglages = (await api('reglages', { [c.dataset.r]: c.type === 'checkbox' ? c.checked : c.value })).reglages; message('Réglage enregistré.'); } catch (x) { message(x.message, true); dessiner(); }
});
['dragover', 'dragleave', 'drop'].forEach(t => document.addEventListener(t, e => {
  const d = e.target.closest && e.target.closest('[data-depot]');
  if (t !== 'dragleave') e.preventDefault();
  if (!d) return;
  d.classList.toggle('sur', t === 'dragover');
  if (t === 'drop') prendre(d.dataset.depot, e.dataTransfer.files[0]);
}));
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, b = $('button:not([type=button])', f);
  if (f.id === 'f-vente') {
    const prix = lirePrix(f.prix.value), p = enVente;
    if (!(prix > 0)) return message('Indique un prix valide, par exemple 141,07.', true);
    pendant(b, 'Écriture dans societe…', async () => {
      const r = await api('vendre', { ligne: p.ligne, code: p.code, ordre: p.ordre, prix, date: f.date.value, ttc: f.tva.checked ? Math.round(prix * 120) / 100 : null });
      ouvrir('Vente inscrite', `<p style="margin-top:10px"><span class="code">${E(p.code)}</span>, ${euros(prix)} HT.</p>${r.avertissement ? `<p class="rouge">${E(r.avertissement)}</p>` : ''}
        <p class="gris petit">Tu peux l'annuler depuis Activité.</p><div class="actions"><button class="bouton fort" data-a="vers-envoi" data-c="${E(p.code)}">Envoyer le label</button><button class="bouton" data-a="fermer">Terminé</button></div>`);
      if (demo) dessiner(); else actualiser();
    });
  }
  if (f.id === 'f-envoi') pendant(b, 'Envoi…', async () => {
    await api('envoyer', { paires: envoi.codes.map(c => { const p = trouver(c); return { code: c, nom: p.nom, taille: p.taille }; }), label: envoi.label, bon: envoi.bon, note: envoi.note });
    envoi = { codes: [], label: null, bon: null, note: '', cherche: '' };
    message(demo ? 'Démo : rien n\'a été envoyé.' : 'Label envoyé.'); dessiner(); if (!demo) actualiser();
  });
  if ('kicks' in f.dataset) pendant(b, 'Enregistrement…', async () => {
    etat.reglages = (await api('reglages', { kicks: f.u.value.trim() })).reglages;
    message('Clé enregistrée.'); dessiner();
  });
  if (f.dataset.webhook) pendant(b, 'Enregistrement…', async () => {
    const k = f.dataset.webhook;
    etat.reglages = (await api('reglages', { [k]: f.u.value, testAlertes: k === 'webhookAlertes' })).reglages;
    message('Webhook enregistré.'); dessiner();
  });
  if (f.id === 'f-connexion') pendant(b, 'Connexion…', async () => {
    const c = { url: f.url.value.trim(), cle: f.cle.value.trim() };
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c.url)) throw new Error('L\'adresse doit commencer par https://script.google.com/macros/s/ et finir par /exec.');
    connexion = c;
    try { etat = await api('etat'); } catch (x) { connexion = null; throw x; }
    await Memoire.ecrire('connexion', c); await Memoire.ecrire('etat', etat);
    erreur = ''; aller('stock');
  });
});

// Une photo qui ne charge pas laisse place aux initiales de la marque.
document.addEventListener('error', e => {
  if (e.target.tagName !== 'IMG' || !e.target.dataset.ini) return;
  const d = document.createElement('div'); d.className = 'photo'; d.textContent = e.target.dataset.ini; e.target.replaceWith(d);
}, true);

/* ── Démarrage ── */
(async () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => { if (e.data.vue) { aller(e.data.vue); if (connexion) actualiser(); } });
  }
  if (VUES[location.hash.slice(1)]) vue = location.hash.slice(1);
  try { connexion = await Memoire.lire('connexion') || null; if (connexion) etat = await Memoire.lire('etat') || null; } catch (_) {}
  dessiner();
  if (connexion) actualiser();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && connexion && etat && Date.now() - etat.maj > 3e5 && !$('#panneau').open && vue !== 'envoyer') actualiser(); });
})();
