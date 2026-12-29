/* Données inventées pour essayer l'app sans la connecter. */
function donneesDemo() {
  const j = 864e5, t = Date.now(), paires = [];
  const m = [
    ['NYC cream cream', 'ASICS', '1203A739-100', 'NYCCC', 104, ['42', '42', '43.5', '44', '44.5', '44.5', '44.5', '45', '46', '48']],
    ['XT-6 Black Coffee', 'Salomon', 'L49306600', 'XT-6BC', 112.47, ['38', '38 2/3', '40', '40', '40', '42', '43 1/3', '45 1/3']],
    ['Mind 001 Slide Purple Smoke', 'Nike', 'HQ4307-500', 'MIND0SPS', 71.5, ['38.5', '40', '40', '42.5', '42.5', '46', '49.5']],
    ['LX Old Skool 36 Pearlized', 'Vans', 'VN000E8VYA6', 'LXOS3P', 58, ['36.5', '37', '38.5', '38.5', '39', '40', '42']],
    ['Goldenstar Clog Chestnut', 'UGG', '1180251-CHE', 'GOLDCC', 96, ['38', '39', '39', '40']],
    ['France 2026 Extérieur', 'Nike', 'IB5367-394', 'FRANCE2E', 62, ['M', 'M', 'L', 'XL', 'XL']]
  ];
  m.forEach(([modele, marque, sku, pre, cout, tailles], a) => tailles.forEach((taille, b) => paires.push({
    code: pre + '-' + taille.replace(/[^0-9A-Z]/g, '') + '-' + (tailles.slice(0, b).filter(x => x === taille).length + 1),
    nom: modele, modele, marque, sku, taille, cout, ligne: 100 + paires.length, ordre: '1030000000' + (1000 + paires.length),
    loc: (a + b) % 5 === 4 ? 'Transporteur' : 'Warehouse', statut: (a + b) % 5 === 4 ? 'transit' : 'stock',
    com: b === 1 && a === 1 ? 'REP BOX' : '', mini: null, achat: t - (a * 9 + b * 4 + 2) * j
  })));
  const regler = (i, o) => Object.assign(paires[i], o);
  regler(4, { statut: 'stock', loc: 'Warehouse', nom: 'NYC cream cream REP BOX', com: 'REP BOX' });
  regler(3, { nom: 'NYC cream cream BOX DAMAGED' });
  regler(8, { statut: 'ailleurs', loc: 'Home' }); regler(2, { statut: 'ailleurs', loc: 'Select' });
  regler(11, { com: '' });
  const e = (type, code, nom, taille, plus) => Object.assign({ id: type + '|' + code, type, code, nom, taille, sku: '', ignore: false }, plus);
  const ventes = [['NYC cream cream', 'NYCCC-415-16', '41.5', 121, 104, 'StockX', 1], ['Mind 001 Slide Purple Smoke', 'MIND0SPS-41-1', '41', 88.4, 71.5, 'Alias', 1], ['XT-6 Black Coffee', 'XT-6BC-3913-8', '39 1/3', 160.9, 112.47, 'Woovin', 3], ['LX Old Skool 36 Pearlized', 'LXOS3P-445-1', '44.5', 55, 58, 'StockX', 6]]
    .map(([nom, code, taille, prix, cout, lieu, d]) => ({ nom, code, taille, prix, cout, lieu, marque: '', sku: '', date: t - d * j, ligne: 1, origine: lieu === 'Woovin' ? 'moi' : 'vente' }));
  return {
    maj: t, paires, photos: {}, ventes, mois: [], manquants: [],
    ecarts: [
      e('vendu_stock', 'MIND0STB-44-3', 'Mind 001 Slide Triple Black', '44', { ligneSociete: 88, ordre: '', cout: 71.5, vente: { prix: 94.2, date: t - 2 * j, lieu: 'Alias' } }),
      e('code', 'XT-6BC-3823-17', 'XT-6 Black Coffee', '38 2/3', { ligneSociete: 90, codeStock: 'XT-6BC-3823-20', ligneStock: 40 }),
      e('absent_stock', 'PROGRIDO9M-43-1', 'ProGrid Omni 9 Microchip', '43', { ligneSociete: 91 }),
      e('taille', 'LOWMELS-39-4', 'Lowmel sand', '39', { ligneSociete: 92, tailleStock: '40' }),
      e('vendu_societe', 'NYCCC-415-16', 'NYC cream cream', '41.5', { ligneSociete: 93, ligneStock: 12, prix: 121, dateVente: t - j, attente: true })
    ],
    activite: [
      { id: 'a', t: t - 36e5, type: 'rupture', titre: 'Plus en stock', texte: 'Mind 001 Slide Triple Black en 44', notif: true },
      { id: 'b', t: t - 9e6, type: 'vente', titre: 'Vente inscrite : NYCCC-415-16', texte: 'NYC cream cream 41.5, 121,00 € HT', annulable: true }
    ],
    reglages: { rupture: 'taille', alerteEcarts: true, alerteRupture: true, webhook: true, kicks: false, webhookAlertes: false, vapid: '', appareils: 0 }
  };
}
