"""Conversion unique : l'ancienne page HTML (fil_du_cours_quiz.html) -> fichiers TOML.

Usage : python tools/convert_html.py <page.html> <dossier-matière>
Les ids (concepts, questions, chapitres) sont gardés tels quels : l'historique reste valide.
"""
import re
import sys
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString, Tag


def inline_md(node):
    """HTML en ligne -> Markdown (gras, italique, liens vers l'annexe). Le LaTeX reste tel quel."""
    out = []
    for c in node.children:
        if isinstance(c, NavigableString):
            out.append(str(c))
        elif c.name == 'b' or c.name == 'strong':
            out.append('**' + inline_md(c).strip() + '**')
        elif c.name == 'i' or c.name == 'em':
            out.append('*' + inline_md(c).strip() + '*')
        elif c.name == 'button' and 'goto-annexe' in (c.get('class') or []):
            out.append('[' + c.get_text().strip() + '](#annexe)')
        elif c.name == 'br':
            out.append('  \n')
        else:
            out.append(inline_md(c))
    return re.sub(r'[ \t]*\n[ \t]*', ' ', ''.join(out)).strip()


CALLOUTS = {'retenir', 'piege'}


def block_md(container):
    """Bloc HTML (fiche, annexe) -> Markdown. Les encadrés deviennent > [!retenir] / > [!piege]."""
    parts = []
    for c in container.children:
        if isinstance(c, NavigableString):
            t = str(c).strip()
            if t:  # $$...$$ posés directement dans le bloc
                parts.append(t)
            continue
        cls = set(c.get('class') or [])
        if c.name == 'p':
            text = inline_md(c)
            kind = next(iter(cls & CALLOUTS), None)
            parts.append(f'> [!{kind}]\n> ' + text if kind else text)
        elif c.name in ('ul', 'ol'):
            mark = '-' if c.name == 'ul' else '1.'
            parts.append('\n'.join(f'{mark} ' + inline_md(li) for li in c.find_all('li', recursive=False)))
        elif c.name == 'button' and 'goto-annexe' in cls:
            parts.append('[' + c.get_text().strip() + '](#annexe)')
        else:
            raise SystemExit(f'Balise non prévue dans une fiche : <{c.name} class="{" ".join(cls)}">')
    return '\n\n'.join(parts)


def lit(s, multi=False):
    """Chaîne TOML littérale (pas d'échappement : le LaTeX passe tel quel)."""
    if multi or '\n' in s or "'" in s:
        if "'''" in s:
            raise SystemExit("Texte contenant ''' : à traiter à la main")
        return "'''\n" + s + "\n'''" if '\n' in s else "'''" + s + "'''"
    return "'" + s + "'"


def question_toml(q, cid):
    qid = q['data-qid']
    assert qid.startswith(cid + '.'), qid
    typ = q['data-type']
    lines = ['[[concept.question]]', f'id = {lit(qid[len(cid) + 1:])}', f'type = {lit(typ)}',
             f'text = {lit(inline_md(q.find(class_="q-text")))}']
    if typ == 'mcq':
        opts = [inline_md(li) for li in q.find(class_='q-options').find_all('li', recursive=False)]
        lines.append('options = [\n' + ''.join(f'  {lit(o)},\n' for o in opts) + ']')
        lines.append('answer = [' + ', '.join(a.strip() for a in q['data-answer'].split(',')) + ']')
    elif typ == 'tf':
        lines.append('answer = ' + ('true' if q['data-answer'] == 'true' else 'false'))
    elif typ == 'numeric':
        lines.append('answer = ' + q['data-answer'])
        if q.get('data-tolerance'):
            lines.append('tolerance = ' + q['data-tolerance'])
    elif typ == 'fill':
        lines.append('answer = [' + ', '.join(lit(a) for a in q['data-answer'].split('|')) + ']')
    if q.get('data-fixed') is not None:
        lines.append('fixed_order = true')
    for key, cls in (('hint', 'q-hint'), ('explain', 'q-explain')):
        el = q.find(class_=cls)
        if el:
            lines.append(f'{key} = {lit(inline_md(el))}')
    return '\n'.join(lines)


def slug(s):
    import unicodedata
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:30]


def main(src, out_dir):
    soup = BeautifulSoup(Path(src).read_text(encoding='utf-8'), 'html.parser')
    out = Path(out_dir)
    (out / 'chapitres').mkdir(parents=True, exist_ok=True)
    files = []
    for i, sec in enumerate(soup.select('section.chapter'), 1):
        card = sec.select_one('.chapter-card')
        kicker = card.select_one('.kicker').get_text().strip()
        title = card.select_one('.chapter-title').get_text().strip()
        extra = 'extra' in sec['class']
        head = [f'id = {lit(str(i))}            # sert à retenir l\'historique du « Quiz du chapitre » : ne plus le changer',
                f'kicker = {lit(kicker)}', f'title = {lit(title)}']
        if extra:
            head.append('extra = true          # colonne « complément » (cadre pointillé)')
        body = []
        for art in sec.select('article.concept'):
            cid = art['data-id']
            blk = ['[[concept]]', f'id = {lit(cid)}', f'label = {lit(inline_md(art.select_one("button.open")))}',
                   'sheet = ' + lit(block_md(art.select_one('div.detail')), multi=True)]
            ann = art.select_one('div.annexe')
            if ann:
                blk.append('annexe = ' + lit(block_md(ann), multi=True))
            body.append('\n'.join(blk))
            for q in art.select('div.quiz > div.q'):
                body.append(question_toml(q, cid))
        name = f'{i:02d}-{slug(title)}.toml'
        (out / 'chapitres' / name).write_text('\n'.join(head) + '\n\n' + '\n\n'.join(body) + '\n', encoding='utf-8')
        files.append('chapitres/' + name)
    title = soup.select_one('header h1').get_text().split('—')[0].strip()
    sub = soup.select_one('header .subtitle').get_text().strip()
    (out / 'matiere.toml').write_text(
        f"id = 'meca-analytique'      # nom de stockage de la progression : ne plus le changer\n"
        f"title = {lit(title)}\nsubtitle = {lit(sub)}\n\n# Les chapitres, dans l'ordre de la frise\nchapters = [\n"
        + ''.join(f"  '{f}',\n" for f in files) + ']\n', encoding='utf-8')
    print('ok :', len(files), 'chapitres')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
