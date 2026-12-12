// État partagé du moteur : tout ce qui change pendant que la page tourne.
// Un seul objet, S, importé par les modules qui en ont besoin (S.run, S.store…).
// Les valeurs sont posées au démarrage par main.js (start).

export const S = {
  store: undefined,   // statuts des fiches : { idConcept: 'done' | 'review' } (enregistré)
  log: undefined,   // toutes les tentatives : { attempts: [...] } (enregistré ; le reste en est calculé)
  qstore: undefined,   // vues calculées : historique par concept / chapitre / test (quiz + examens)
  estore: undefined,   // vues calculées : pareil, examens seuls
  viewsDirty: undefined,   // true quand les vues doivent être recalculées
  paused: undefined,   // tests commencés puis mis de côté : { clé: run }
  opts: undefined,   // réglages : seuils, temps, thème, réglages « Prêt ? »… (enregistré)
  GROUPS: undefined,   // cache : questions de chaque concept / chapitre / test complet
  current: undefined,   // la carte (concept) ouverte dans le panneau, ou null
  opener: undefined,   // l'élément qui a ouvert le panneau (pour lui rendre le focus)
  originEl: undefined,   // l'élément d'où part l'animation d'ouverture
  tab: undefined,   // onglet affiché : 'fiche' | 'quiz' | 'annexe'
  mode: undefined,   // contenu du panneau : 'concept' | 'chapter' (chapitre, test complet, sur mesure) | 'settings' | 'builder'
  run: undefined,   // le test affiché : questions, réponses, chrono, réglages… ou null
  modalState: undefined,   // la fenêtre de confirmation ouverte, ou null
};
