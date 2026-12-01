#!/usr/bin/env python3
"""R91 - Gera app/portal/r91-vidro-auto.css: a camada de cores do tema "vidro" escuro da Rocha.

Por que gerado: o portal tem ~200 KB de CSS com cores escritas à mão. Em vez de reescrever cada
tela, este script lê o CSS atual e cria uma regra de sobrescrita para cada seletor que usa:
  - fundo claro        -> vidro (branco translúcido) ou a mesma cor em tom translúcido;
  - texto escuro       -> texto claro, mantendo o tom (verde continua verde, âmbar continua âmbar);
  - borda clara        -> borda branca translúcida.
Fica tudo dentro de @media screen: a impressão (proposta do simulador) continua em papel branco.

Rode de novo sempre que mudar o CSS do portal:  python3 scripts/gerar-tema-vidro.py
O acabamento manual (menu, topo, cabeçalho, fundo com foto) fica em app/portal/r91-vidro.css.
"""
import colorsys
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ARQUIVOS = [
    'app/portal/portal.css', 'app/portal/r83-tema.css', 'app/portal/r83-shell.css', 'app/portal/ui/ui.css',
    'app/portal/r84-shell.css', 'app/portal/r84-inicio.css', 'app/portal/r85-acesso.css',
    'app/portal/ajuda/ajuda.css', 'app/portal/ajuda/componentes.css', 'app/portal/atualizar/atualizar.css',
    'app/portal/central/central.css', 'app/portal/corretores/corretores.css', 'app/portal/equipe/equipe.css',
    'app/portal/simulador/simulador-entrada.css', 'app/portal/tarefas/tarefas.css',
    'app/portal/ui/../ajuda/componentes.css',
]
SAIDA = RAIZ / 'app/portal/r91-vidro-auto.css'
# Seletores que NÃO mudam: login (tem visual próprio), folha impressa, espelho (já é escuro), sidebar (feita à mão).
PULAR = re.compile(r'login|print|r85-bloqueado|esp-|r83-sidebar|r79-sidebar|r83-pular')

COR = re.compile(r'#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|rgba?\([^)]*\)|\bwhite\b')


def rgb(texto):
    t = texto.strip().lower()
    if t == 'white':
        return (1.0, 1.0, 1.0, 1.0)
    if t.startswith('#'):
        h = t[1:]
        if len(h) in (3, 4):
            h = ''.join(c * 2 for c in h)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)
    nums = re.findall(r'[\d.]+%?', t)
    if len(nums) < 3:
        return None
    def canal(n):
        return float(n[:-1]) / 100 if n.endswith('%') else float(n) / 255
    a = float(nums[3]) if len(nums) > 3 else 1.0
    return (canal(nums[0]), canal(nums[1]), canal(nums[2]), a)


def luz(c):
    r, g, b, _ = c
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def hexa(r, g, b):
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(v * 255))) for v in (r, g, b))


def texto_claro(c):
    """Texto escuro vira claro mantendo o tom."""
    r, g, b, _ = c
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < 0.18:
        return '#f5f2f2' if l < 0.2 else 'rgba(245,242,242,.78)'
    nr, ng, nb = colorsys.hls_to_rgb(h, 0.76, min(1.0, s + 0.1))
    return hexa(nr, ng, nb)


def fundo_vidro(c):
    """Fundo claro vira vidro. Fundo levemente colorido (selo verde/âmbar) vira o mesmo tom translúcido."""
    r, g, b, a = c
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if s < 0.25 or l > 0.985:
        return 'rgba(255,255,255,.07)' if a > 0.5 else 'rgba(255,255,255,.04)'
    nr, ng, nb = colorsys.hls_to_rgb(h, 0.55, min(1.0, s + 0.2))
    return 'rgba(%d,%d,%d,.18)' % (round(nr * 255), round(ng * 255), round(nb * 255))


def converter_decl(prop, valor):
    p = prop.strip().lower()
    v = valor.strip()
    if 'var(' in v:
        return None  # já segue os tokens do tema (r91-vidro.css)
    importante = ' !important' if '!important' in v else ''
    v = v.replace('!important', '').strip()
    if p in ('background', 'background-color'):
        if 'url(' in v or 'gradient' in v:
            return None
        m = COR.search(v)
        if not m:
            return None
        c = rgb(m.group(0))
        if not c or c[3] < 0.05:
            return None
        if luz(c) > 0.78:
            return ('background-color' if p == 'background-color' else 'background', fundo_vidro(c) + importante)
        return None
    if p == 'color':
        m = COR.fullmatch(v) or COR.search(v)
        if not m:
            return None
        c = rgb(m.group(0))
        if c and luz(c) < 0.42:
            return ('color', texto_claro(c) + importante)
        return None
    if p in ('border', 'border-color', 'border-top', 'border-bottom', 'border-left', 'border-right', 'outline-color',
             'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color'):
        def troca(m):
            c = rgb(m.group(0))
            if c and luz(c) > 0.72:
                return 'rgba(255,255,255,.16)'
            return m.group(0)
        novo = COR.sub(troca, v)
        return (p, novo + importante) if novo != v else None
    if p == 'fill' or p == 'stroke':
        return None
    return None


def blocos(css):
    """Lê o CSS em (prelúdio, corpo) respeitando chaves; devolve regras e @media."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            return
        pre = css[i:j].strip()
        prof, k = 1, j + 1
        while k < n and prof:
            if css[k] == '{':
                prof += 1
            elif css[k] == '}':
                prof -= 1
            k += 1
        yield pre, css[j + 1:k - 1]
        i = k


def prefixar(sel):
    sel = sel.strip()
    if not sel or PULAR.search(sel):
        return None
    if sel.startswith(('html', ':root', 'body')):
        return None
    if '.rocha-portal' in sel:
        return 'html ' + sel
    return 'html .rocha-portal ' + sel


def processar(css, saida, media=None):
    for pre, corpo in blocos(css):
        if pre.startswith('@media'):
            if 'print' in pre:
                continue
            processar(corpo, saida, pre)
            continue
        if pre.startswith('@'):
            continue
        decls = []
        for d in corpo.split(';'):
            if ':' not in d:
                continue
            prop, valor = d.split(':', 1)
            r = converter_decl(prop, valor)
            if r:
                decls.append('%s:%s' % r)
        if not decls:
            continue
        seletores = [s for s in (prefixar(x) for x in pre.split(',')) if s]
        if not seletores:
            continue
        regra = '%s{%s}' % (','.join(seletores), ';'.join(decls))
        saida.append((media, regra))


def main():
    saida = []
    vistos = set()
    for arq in ARQUIVOS:
        caminho = (RAIZ / arq).resolve()
        if caminho in vistos or not caminho.exists():
            continue
        vistos.add(caminho)
        processar(caminho.read_text(encoding='utf-8'), saida)
    linhas = ['/* GERADO por scripts/gerar-tema-vidro.py - não edite à mão; rode o script de novo. */', '@media screen {']
    for media, regra in saida:
        if media:
            cond = media.replace('@media', '').strip()
            linhas.append('@media %s{%s}' % (cond, regra))
        else:
            linhas.append(regra)
    linhas.append('}')
    SAIDA.write_text('\n'.join(linhas) + '\n', encoding='utf-8')
    print('regras:', len(saida), '->', SAIDA.relative_to(RAIZ))


if __name__ == '__main__':
    main()
