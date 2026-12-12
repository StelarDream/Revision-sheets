# Fiches de révision

Une frise du cours par matière, avec des fiches, des quiz et des examens blancs.
Tout le contenu est écrit en **TOML**, dans `matieres/`. Le site lit ces fichiers directement : on modifie, on recharge la page.

## Lancer le site

Le site doit être ouvert **avec un serveur** (le navigateur refuse de lire les fichiers TOML sinon).

- **VS Code :** extension *Live Server*, puis clic droit sur `index.html` › *Open with Live Server*.
- **GitHub Pages :** publier la branche principale, sans rien d'autre à faire.
- **Terminal :** `python -m http.server`, puis ouvrir <http://localhost:8000>.

La progression est gardée **dans le navigateur** (localStorage), séparément pour chaque matière.
Pour changer d'ordinateur : ⚙ Réglages › Sauvegarde › Exporter, puis Importer de l'autre côté.

## Organisation

```
index.html                 la page (liste des matières, ou une matière avec ?m=<dossier>)
app/                       le moteur : ne pas toucher pour ajouter du contenu
matieres/
  index.toml               la liste des matières de la page d'accueil
  meca-analytique/
    matiere.toml           titre, sous-titre, liste des chapitres
    chapitres/01-….toml    un fichier par chapitre
schema/                    les schémas (autocomplétion et erreurs dans VS Code)
tools/                     scripts annexes
```

## Ajouter une matière

1. Créer un dossier `matieres/ma-matiere/`.
2. Y mettre un `matiere.toml` et un dossier `chapitres/` (voir les exemples ci-dessous).
3. Ajouter `'ma-matiere'` dans la liste de `matieres/index.toml`.

## Le format

Conseil : installer l'extension VS Code **Even Better TOML**. Grâce à la ligne `#:schema …` en haut des fichiers,
elle propose les champs, explique chacun au survol et souligne les erreurs.

### `matiere.toml`

```toml
#:schema ../../schema/matiere.schema.json
id = 'ma-matiere'          # nom de stockage de la progression : ne plus le changer
title = 'Ma matière'
subtitle = 'L3 PFA'

chapters = [               # dans l'ordre de la frise
  'chapitres/01-intro.toml',
  'chapitres/02-suite.toml',
]
```

### Un chapitre

```toml
#:schema ../../../schema/chapitre.schema.json
id = '1'                   # ne plus le changer (historique du « Quiz du chapitre »)
title = 'Introduction'
# kicker = 'Chapitre 1'    # optionnel : texte au-dessus du titre
# extra = true             # optionnel : colonne « complément » (cadre pointillé)

[[concept]]
id = '1-exemple'           # unique dans la matière ; ne plus le changer
label = 'Un exemple $E = mc^2$'
sheet = '''
Du **Markdown**, avec des maths : $x^2$ en ligne, et en bloc :

$$\int_0^1 x\,dx = \tfrac12$$

> [!retenir]
> Un encadré « à retenir ».

> [!piege]
> Un encadré « piège ».
'''
annexe = '''
Optionnel : un onglet Annexe pour les calculs longs.
'''

[[concept.question]]
id = 'a'                   # unique dans le concept ; ne plus le changer
type = 'mcq'
text = 'Que vaut $1 + 1$ ?'
options = ['$2$', '$3$', '$11$']
answer = [1]               # numéros des bonnes options, à partir de 1 ([1, 3] s'il y en a plusieurs)
hint = 'Compte sur tes doigts.'
explain = '$1 + 1 = 2$.'
```

### Les types de questions

| `type`    | `answer`                                   | Autres champs                          |
|-----------|--------------------------------------------|----------------------------------------|
| `mcq`     | `[2]` ou `[1, 3]` : numéros des bonnes options | `options` (obligatoire), `fixed_order = true` pour ne pas mélanger les choix |
| `tf`      | `true` ou `false`                          |                                        |
| `numeric` | un nombre, ex. `-2` ou `0.5`               | `tolerance = 0.01` (optionnel)         |
| `fill`    | `['holonome', 'holonomes']` : réponses acceptées | accents, majuscules et espaces ignorés |

`hint` (indice) et `explain` (explication) sont optionnels pour tous les types.

### Écrire du texte

- Toujours utiliser des **apostrophes** `'…'` ou `'''…'''` (chaînes « littérales ») : le LaTeX s'écrit alors tel quel, sans doubler les `\`.
- Si le texte contient une apostrophe, utiliser `'''…'''` (même sur une ligne).
- Lien vers l'onglet Annexe depuis une fiche ou une explication : `[Voir l'annexe : le calcul →](#annexe)`.

### Les ids : ne pas les changer

Les `id` (matière, chapitres, concepts, questions) servent à retenir ta progression et ton historique.
- Renommer un titre ou une question : sans problème.
- Changer un `id` : l'historique lié est perdu.
- Changer le **sens** d'une question : mieux vaut lui donner un **nouvel** `id`, pour que ses anciens résultats ne comptent pas pour la nouvelle version.

Si un fichier a une erreur, la page l'affiche avec le nom du fichier et l'endroit.

## Crédits

Bibliothèques incluses dans `app/vendor/` : [marked](https://github.com/markedjs/marked) (MIT) et [smol-toml](https://github.com/squirrelchat/smol-toml) (BSD-3-Clause).
Les maths sont rendues par [KaTeX](https://katex.org).
