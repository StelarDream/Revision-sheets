# Idées pour plus tard

Des idées discutées, pas encore construites. Rien ici ne marche encore.

## 1. Désigner une option par sa place : `{option.N}`

Les options d'un QCM sont mélangées. « La deuxième proposition » peut donc
désigner la mauvaise (voir la règle dans le README).

Idée : un marqueur dans `explain` ou `hint`, remplacé à l'affichage.

- `{option.2}` : le **texte** de l'option 2 (numéro dans le TOML).
  Pas de souci de grammaire, et c'est le plus clair pour le lecteur.
- `la {option.2:f} proposition` : sa **place à l'écran**, accordée
  (« première », « deuxième »…). `:m` pour le masculin (« premier »).

Le moteur connaît l'ordre mélangé (`st.order`) quand il affiche l'explication.

## 2. Nouveau type de question : `expr` (expression)

L'élève écrit le membre de droite d'une égalité. Le membre de gauche est
affiché au-dessus de la case :

$$H(q, p) = \boxed{\phantom{xx}}$$

```toml
[[concept.question]]
id = 'b'
type = 'expr'
text = 'Pour $L = \frac12 m\dot q^2 - V(q)$, écrire $H$.'
lhs = 'H(q, p)'
answer = 'p^2/(2m) + V(q)'
vars = { q = '[-2, 2]', p = '[-2, 2]', m = ']0, 3]' }
funcs = ['V']
forbid = []          # optionnel, pour les cas particuliers
```

### Saisie

- Deux modes : **Unicode** (`p²/2m + V(q)`) et **LaTeX** (`\frac{p^2}{2m} + V(q)`).
- Un bouton à gauche de la case passe d'un mode à l'autre.
- Un **aperçu KaTeX** au-dessus montre comment l'entrée a été comprise,
  avant de valider. Exemple : `p²/2m` doit s'afficher $\frac{p^2}{2m}$.
- **Fait** pour `numeric` et `fill` (`core/mathparse.js`, `quiz/mathinput.js`).
  Reste le type `expr` lui-même : déclarer les symboles et vérifier en des points au hasard.
- Décidé avec la page d'essai : bouton de mode à droite (icône α ou { }),
  touches de forme en bleu et symboles en gris, menu « Symboles » replié,
  pas de valeur ≈ dans l'aperçu (sinon la case devient une calculatrice).

### Lecture de l'expression

- On reconnaît des **symboles**, pas des lettres seules.
  Seuls les symboles déclarés (`vars`, `funcs`) sont connus.
- On cherche le **plus long symbole déclaré**. Si `m` et `q` sont déclarés
  mais pas `mq`, alors `2mq` se lit $2 \cdot m \cdot q$.
- Un symbole inconnu rejette la réponse avec un message :
  « symbole inconnu : $\dot q$ ». Donc `forbid` sert seulement aux cas
  particuliers (un symbole permis mais pas voulu dans cette réponse).
- Les fonctions sont déclarées dans `funcs`, sinon `m(q + p)` et `V(q)`
  se ressemblent.
- Règle à fixer : la multiplication implicite passe avant `/`
  (`p²/2m` = $\frac{p^2}{2m}$, comme l'écrivent les physiciens).

### Vérification

- **Numérique, par points au hasard** : on tire une vingtaine de valeurs
  des variables dans leurs intervalles. On calcule la réponse et l'entrée
  de l'élève. Elles doivent être égales partout (à une tolérance près).
- Pas besoin d'un calcul formel complet pour tester une égalité
  (WeBWorK et STACK font pareil).
- Intervalles en notation française : `']0, 3]'` exclut 0 et inclut 3.
  Sans intervalle : `[-2, 2]` par défaut.
- Domaines : $\sqrt{\ }$ et $\log$ demandent des intervalles positifs.
- Fonctions de `funcs` : à chaque point de test, $V$ devient une fonction
  lisse au hasard. C'est **la même** pour la réponse et pour l'élève.
- Les contrôles de **forme** (factorisé, pas de $\dot q$…) viennent des
  symboles connus et de `forbid`, pas d'un moteur formel.

### Bibliothèques possibles

- math.js (~170 ko) : lecture et calcul d'expressions.
- MathLive : éditeur visuel, plus agréable sur téléphone, mais plus lourd.
- Un moteur formel complet (≥ 1 Mo) : seulement si on en a vraiment besoin.

## 3. Table des variables (glossaire de symboles)

Idée : chaque concept déclare ses symboles, une fois, avec leur sens.
Une fiche ou une question peut alors les rappeler, sans tout réécrire.

```toml
[[concept.symbole]]
tex = '\Upsilon(\vec r, t)'
sens = '''l'inconnue : le potentiel cherché'''

[[concept.symbole]]
tex = '\xi(\vec r, t)'
sens = 'le terme de source : charges ou courants'
```

- **Dans la fiche** : un encadré « Notations » repliable, rempli depuis cette table.
- **Entre les cartes** : un symbole défini dans une carte précédente est reconnu
  plus loin (même `tex`). Survol ou clic sur le symbole → rappel de son sens et
  de la carte où il est défini.
- **Pendant un quiz** : un bouton « Rappel des notations » montre la table du concept,
  sans coûter de points (ce n'est pas un indice).
- **Contrôle** : `validate.py` peut signaler un même `tex` défini avec deux sens différents
  dans la matière (ex. $\phi$ pour une jauge et pour un angle).
