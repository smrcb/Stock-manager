/* Petite mémoire partagée entre l'app et ses notifications (IndexedDB). */
const Memoire = {
  ouvrir() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open('stock', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  },
  async lire(cle) {
    const db = await this.ouvrir();
    return new Promise((ok, ko) => {
      const r = db.transaction('kv').objectStore('kv').get(cle);
      r.onsuccess = () => { db.close(); ok(r.result); };
      r.onerror = () => { db.close(); ko(r.error); };
    });
  },
  async ecrire(cle, valeur) {
    const db = await this.ouvrir();
    return new Promise((ok, ko) => {
      const t = db.transaction('kv', 'readwrite');
      valeur === undefined ? t.objectStore('kv').delete(cle) : t.objectStore('kv').put(valeur, cle);
      t.oncomplete = () => { db.close(); ok(); };
      t.onerror = () => { db.close(); ko(t.error); };
    });
  }
};
async function appelServeur(connexion, action, donnees) {
  // text/plain : évite la requête préalable CORS, qu'Apps Script ne gère pas.
  const r = await fetch(connexion.url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({}, donnees, { action, cle: connexion.cle }))
  });
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.erreur || 'Erreur du serveur'), { code: j.code, serveur: true });
  return j;
}
