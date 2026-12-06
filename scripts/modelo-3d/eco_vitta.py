"""Gera a maquete realista de um bloco do Eco Vittá a partir dos renders e da implantação da Rocha.

python3 scripts/modelo-3d/eco_vitta.py

Não precisa de Blender: o GLB é escrito direto (Python 3 + numpy + Pillow).

Referências (galeria do empreendimento e pasta do book no Drive):
- Implantação: cada bloco tem 8 apartamentos por andar em duas metades de 4,
  desencontradas lateralmente (planta em "catavento"), térreo + 4 pavimentos.
- Fachada do estacionamento: moldura grafite em "L" na quina e na platibanda,
  painéis claros e cinza, painel emoldurado em branco, pilastra branca alta
  junto à circulação e varandas no encontro das metades.
- Guarita/portaria: varandas recuadas nas quinas das empenas, empena lisa no meio.
Medidas relativas ao card do portal, sem escala de projeto. Frente do bloco em +z.
"""
from collections import defaultdict
from io import BytesIO
from math import cos, sin, pi
from pathlib import Path
from random import Random
import json
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rng = Random(31)

# Cor sRGB, rugosidade, opções. Os acabamentos ficam editáveis por material.
ACABAMENTOS = {
    'Reboco cinza': ('a9a5ab', .88, {}),
    'Reboco claro': ('d8d4d8', .86, {}),
    'Reboco empena': ('cfc8c3', .88, {}),
    'Painel emoldurado': ('aeaab0', .86, {}),
    'Branco': ('eeedf0', .8, {}),
    'Grafite': ('3d4651', .78, {}),
    'Cobertura': ('8f9196', .92, {}),
    'Laje': ('e7e5e8', .82, {}),
    'Guarda-corpo': ('b9d0dc', .12, {'alfa': .32}),
    'Janela acesa': ('ffffff', .45, {'textura': 'acesa', 'brilho': 'acesa-brilho'}),
    'Janela apagada': ('ffffff', .35, {'textura': 'apagada'}),
    'Piso': ('ffffff', .95, {'textura': 'piso'}),
    'Calçada': ('c9c6c1', .93, {}),
    'Meio-fio': ('b7b4ae', .9, {}),
    'Faixa amarela': ('e2b93b', .7, {}),
    'Grama': ('6f8a45', .98, {}),
    'Cerca viva': ('4c6a33', .95, {}),
    'Cerca viva clara': ('6a8640', .95, {}),
    'Folha': ('56733a', .9, {}),
    'Folha clara': ('86964c', .9, {}),
    'Tronco': ('6b5745', .9, {}),
    'Pneu': ('1e1f22', .85, {}),
    'Vidro carro': ('1f2a35', .15, {}),
    'Lanterna': ('d0262b', .4, {'emissao': 1.2}),
    'Farol': ('fff4d6', .4, {'emissao': .6}),
    'Carro marinho': ('1d2a44', .3, {}),
    'Carro vermelho': ('8e1b20', .3, {}),
    'Carro grafite': ('5c5d61', .3, {}),
    'Carro branco': ('e6e7ea', .3, {}),
    'Carro azul': ('3f5874', .3, {}),
    'Carro preto': ('242528', .3, {}),
}
CARROS = ['Carro marinho', 'Carro vermelho', 'Carro grafite', 'Carro branco', 'Carro azul', 'Carro preto']
ESCURECER = {'Reboco cinza', 'Reboco claro', 'Reboco empena', 'Painel emoldurado', 'Branco', 'Grafite'}

posicoes = defaultdict(list)
normais = defaultdict(list)
uvs = defaultdict(list)
indices = defaultdict(list)

PAV = 0.112                 # altura do pavimento
BASE = 0.022                # topo da calçada
ANDARES = 5                 # térreo + 4
TOPO = BASE + PAV * ANDARES
PLAT = 0.07                 # platibanda grafite
L = 0.868                   # comprimento de cada metade
W = 0.62                    # largura do bloco
DESLOCAMENTO = 0.14         # desencontro entre as metades
LOGGIA = (0.07, 0.13)       # varanda de quina: largura na fachada longa, profundidade na empena
RECUO = 0.06                # recuo das varandas no encontro das metades

GIRO = [1]                  # 1 = metade A; -1 = metade B (A girada 180° no centro do bloco)


def T(p):
    return (p[0] * GIRO[0], p[1], p[2] * GIRO[0])


def adicionar(mat, pontos, normal, uv):
    normal = np.array(normal, float)
    normal = normal / np.linalg.norm(normal)
    base = len(posicoes[mat])
    posicoes[mat].extend(pontos)
    normais[mat].extend([normal] * len(pontos))
    uvs[mat].extend(uv)
    for i in range(1, len(pontos) - 1):
        indices[mat].extend([base, base + i, base + i + 1])


def caixa(mat, centro, dim, girar=True, uv_escala=None):
    """Caixa alinhada aos eixos com normais por face (sombreamento chapado)."""
    c = np.array(T(centro) if girar else centro, float)
    d = np.array(dim, float) / 2
    for eixo in range(3):
        for sinal in (-1, 1):
            n = np.zeros(3)
            n[eixo] = sinal
            u, v = [a for a in range(3) if a != eixo]
            cantos = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = c.copy()
                p[eixo] += sinal * d[eixo]
                p[u] += su * d[u]
                p[v] += sv * d[v]
                cantos.append(p)
            if np.dot(np.cross(cantos[1] - cantos[0], cantos[2] - cantos[0]), n) < 0:
                cantos = cantos[::-1]
            uv = [((p[0]) / uv_escala, (p[2]) / uv_escala) for p in cantos] if uv_escala else [(0, 0)] * 4
            adicionar(mat, cantos, n, uv)


CELULAS = {'J': 0, 'P': 1, 'B': 2, 'V': 3}


def janela(mat_tipo, cx, cy, cz, larg, alt, normal, acesa):
    """Quadro texturizado (esquadria + vidro + cortina) com peitoril branco."""
    nx, nz = normal
    n = np.array(T((nx, 0, nz)), float)
    direita = np.cross((0, 1, 0), n)
    centro = np.array(T((cx, cy, cz)), float) + n * 0.0015
    k = CELULAS[mat_tipo]
    u0, u1 = k / 4 + .004, (k + 1) / 4 - .004
    meio_l, meio_a = direita * larg / 2, np.array((0, alt / 2, 0))
    pontos = [centro - meio_l - meio_a, centro + meio_l - meio_a, centro + meio_l + meio_a, centro - meio_l + meio_a]
    adicionar('Janela acesa' if acesa else 'Janela apagada', pontos, n, [(u0, 1), (u1, 1), (u1, 0), (u0, 0)])
    # Peitoril saliente.
    p = np.array((cx, cy - alt / 2 - 0.003, cz)) + np.array((nx, 0, nz)) * 0.004
    dim = (larg + 0.01, 0.005, 0.01) if nx == 0 else (0.01, 0.005, larg + 0.01)
    caixa('Branco', p, dim)


def sorteio_luz():
    return rng.random() < 0.62


def faixa_z(zf, s, prot, prof):
    """Centro e espessura em z de um elemento que sai `prot` da fachada em zf."""
    return zf + s * (prot - prof / 2), prof


# --------------------------------------------------------------------------- bloco
ZC = DESLOCAMENTO / 2
ZF, ZB = ZC + W / 2, ZC - W / 2
X0 = -L
LW, LD = LOGGIA

FRENTE = [('grafite', .04), ('claro', .08, 'J'), ('cego', .07), ('claro', .088, 'P'), ('moldura', .18),
          ('claro', .09, 'P'), ('pilastra', .13), ('varanda', .12)]
FUNDOS = [('grafite', .04), ('claro', .08, 'J'), ('moldura', .18), ('claro', .088, 'P'), ('cego', .06),
          ('pilastra', .13), ('varanda', .12), ('liso', .10)]


def intervalos(segmentos):
    x = X0 + LW
    saida = []
    for seg in segmentos:
        saida.append((seg, x, x + seg[1]))
        x += seg[1]
    return saida


def volume():
    """Corpo da metade A como fatias em x, com os recortes das varandas."""
    cortes = {X0, X0 + LW, 0.0}
    recuos = []
    for lado, segs in ((1, FRENTE), (-1, FUNDOS)):
        for seg, a, b in intervalos(segs):
            cortes.update((round(a, 6), round(b, 6)))
            if seg[0] == 'varanda':
                recuos.append((lado, a, b))
    xs = sorted(cortes)
    for a, b in zip(xs, xs[1:]):
        if b - a < 1e-6:
            continue
        zmin, zmax = ZB, ZF
        if b <= X0 + LW + 1e-6:
            zmin, zmax = ZB + LD, ZF - LD
        for lado, ra, rb in recuos:
            if a >= ra - 1e-6 and b <= rb + 1e-6:
                if lado > 0:
                    zmax = ZF - RECUO
                else:
                    zmin = ZB + RECUO
        caixa('Reboco cinza', ((a + b) / 2, BASE + PAV * ANDARES / 2, (zmin + zmax) / 2),
              (b - a, PAV * ANDARES, zmax - zmin))


def y_andar(i, desloc=0.062):
    return BASE + PAV * i + desloc


def fachada_longa(zf, s, segmentos, variante):
    n = (0, s)
    for seg, a, b in intervalos(segmentos):
        tipo, larg = seg[0], b - a
        cx = (a + b) / 2
        if tipo == 'grafite':
            caixa('Grafite', (cx, BASE + (PAV * ANDARES + PLAT) / 2, faixa_z(zf, s, .007, .014)[0]),
                  (larg, PAV * ANDARES + PLAT, .014))
        elif tipo == 'claro':
            z, e = faixa_z(zf, s, .005, .01)
            caixa('Reboco claro', (cx, BASE + PAV * ANDARES / 2, z), (larg, PAV * ANDARES, e))
            for i in range(ANDARES):
                forma = seg[2] if (i + variante) % 4 else ('J' if seg[2] == 'P' else 'P')
                alt, dy = (.074, .052) if forma == 'P' else (.05, .064)
                janela(forma, cx, y_andar(i, dy), zf + s * .005, .05, alt, n, sorteio_luz())
        elif tipo == 'moldura':
            z, e = faixa_z(zf, s, .012, .02)
            caixa('Painel emoldurado', (cx, BASE + (PAV * ANDARES - .006) / 2, z), (larg - .012, PAV * ANDARES - .006, e))
            for borda in (a + .006, b - .006):
                caixa('Branco', (borda, BASE + PAV * ANDARES / 2, faixa_z(zf, s, .014, .022)[0]), (.012, PAV * ANDARES, .022))
            caixa('Branco', (cx, TOPO - .009, faixa_z(zf, s, .014, .022)[0]), (larg, .014, .022))
            for i in range(ANDARES):
                for fx in (a + larg * .3, b - larg * .3):
                    janela('J', fx, y_andar(i), zf + s * .012, .05, .05, n, sorteio_luz())
        elif tipo == 'pilastra':
            altura = PAV * ANDARES + PLAT + .014
            zb_, eb = faixa_z(zf, s, .022, .03)
            for borda in (a + .009, b - .009):
                caixa('Branco', (borda, BASE + altura / 2, zb_), (.018, altura, eb))
            caixa('Branco', (cx, BASE + altura - .009, zb_), (larg, .018, eb))
            zi, ei = faixa_z(zf, s, .016, .024)
            caixa('Reboco claro', (cx, BASE + (altura - .018) / 2, zi), (larg - .036, altura - .018, ei))
            for i in range(ANDARES):
                janela('J', cx, y_andar(i), zf + s * .016, .052, .05, n, sorteio_luz())
        elif tipo == 'varanda':
            recuado = zf - s * RECUO
            for i in range(ANDARES):
                janela('V', cx, y_andar(i, .05), recuado, .07, .085, n, sorteio_luz())
                if i:
                    y = BASE + PAV * i
                    caixa('Laje', (cx, y + .005, (recuado + zf + s * .014) / 2), (larg, .01, RECUO + .014))
                    caixa('Guarda-corpo', (cx, y + .03, zf + s * .012), (larg - .004, .04, .003))
                    caixa('Branco', (cx, y + .051, zf + s * .012), (larg - .004, .003, .006))
            # Parede lateral da varanda com a janela estreita da cozinha.
            caixa('Branco', (b - .002 if s > 0 else a + .002, BASE + PAV * ANDARES / 2, (recuado + zf) / 2),
                  (.004, PAV * ANDARES, RECUO))
        elif tipo == 'liso':
            for i in range(ANDARES):
                janela('B', cx, y_andar(i, .07), zf, .022, .045, n, sorteio_luz())


def loggias():
    """Varandas recuadas nas quatro quinas da empena (frente e fundos), como na vista da portaria."""
    for s, zf in ((1, ZF), (-1, ZB)):
        zfundo = zf - s * LD
        xc = X0 + LW / 2
        for i in range(ANDARES):
            janela('V', xc, y_andar(i, .05), zfundo, .062, .085, (0, s), sorteio_luz())
            janela('J', X0 + LW, y_andar(i), zf - s * LD / 2, .05, .05, (-1, 0), sorteio_luz())
            if i:
                y = BASE + PAV * i
                caixa('Laje', (xc - .006, y + .005, zf - s * (LD / 2 - .007)), (LW + .012, .01, LD + .014))
                caixa('Guarda-corpo', (X0 - .01, y + .03, zf - s * LD / 2), (.003, .04, LD))
                caixa('Guarda-corpo', (xc - .005, y + .03, zf + s * .012), (LW + .01, .04, .003))
                caixa('Branco', (X0 - .01, y + .051, zf - s * LD / 2), (.006, .003, LD))
                caixa('Branco', (xc - .005, y + .051, zf + s * .012), (LW + .01, .003, .006))
    # Empena lisa entre as varandas.
    caixa('Reboco empena', (X0 - .004, BASE + PAV * ANDARES / 2, ZC), (.008, PAV * ANDARES, W - 2 * LD))


def cobertura():
    altura = TOPO + PLAT / 2
    e = .014
    xs, xe = X0 - .006, 0
    zs, ze = ZB - .006, ZF + .006
    caixa('Grafite', ((xs + xe) / 2, altura, zs + e / 2), (xe - xs, PLAT, e))
    caixa('Grafite', ((xs + xe) / 2, altura, ze - e / 2), (xe - xs, PLAT, e))
    caixa('Grafite', (xs + e / 2, altura, ZC), (e, PLAT, ze - zs))
    caixa('Cobertura', ((xs + xe) / 2, TOPO + .02, ZC), (xe - xs - .01, .04, ze - zs - .01))
    # Laje sobre as varandas recuadas e sobre as quinas.
    caixa('Grafite', ((xs + xe) / 2, TOPO + .004, ZC), (xe - xs, .008, ze - zs))


def metade(giro):
    GIRO[0] = giro
    volume()
    fachada_longa(ZF, 1, FRENTE, 0 if giro > 0 else 2)
    fachada_longa(ZB, -1, FUNDOS, 1 if giro > 0 else 3)
    loggias()
    cobertura()
    GIRO[0] = 1


metade(1)
metade(-1)
# Caixa-d'água e casa de máquinas sobre a circulação.
caixa('Cobertura', (0, TOPO + .075, 0), (.2, .07, .12))
caixa('Grafite', (0, TOPO + .113, 0), (.21, .008, .13))


# --------------------------------------------------------------------------- entorno
def icosfera(mat, centro, raio, achatar=1.0, ruido=0.12):
    t = (1 + 5 ** .5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
         (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6),
         (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [np.array(p) / np.linalg.norm(p) for p in v]
    meio = {}

    def ponto_medio(a, b):
        chave = (min(a, b), max(a, b))
        if chave not in meio:
            p = v[a] + v[b]
            v.append(p / np.linalg.norm(p))
            meio[chave] = len(v) - 1
        return meio[chave]

    novas = []
    for a, b, c in f:
        ab, bc, ca = ponto_medio(a, b), ponto_medio(b, c), ponto_medio(c, a)
        novas += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
    escala = [1 + rng.uniform(-ruido, ruido) for _ in v]
    c = np.array(centro)
    pts = [c + p * raio * e * np.array((1, achatar, 1)) for p, e in zip(v, escala)]
    for a, b, cc in novas:
        tri = [pts[a], pts[b], pts[cc]]
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        if np.dot(n, tri[0] - c) < 0:
            tri = tri[::-1]
            n = -n
        adicionar(mat, tri, n, [(0, 0)] * 3)


def cilindro(mat, centro, raio, comprimento, eixo='x', lados=10):
    c = np.array(centro, float)

    def p(a, s):
        if eixo == 'x':
            return c + np.array((s * comprimento / 2, raio * sin(a), raio * cos(a)))
        return c + np.array((raio * cos(a), s * comprimento / 2, raio * sin(a)))

    for i in range(lados):
        a0, a1 = 2 * pi * i / lados, 2 * pi * (i + 1) / lados
        m = (a0 + a1) / 2
        n = np.array((0, sin(m), cos(m)) if eixo == 'x' else (cos(m), 0, sin(m)))
        quad = [p(a0, -1), p(a1, -1), p(a1, 1), p(a0, 1)]
        if np.dot(np.cross(quad[1] - quad[0], quad[2] - quad[0]), n) < 0:
            quad = quad[::-1]
        adicionar(mat, quad, n, [(0, 0)] * 4)
        for s in (-1, 1):
            nn = np.array((s, 0, 0) if eixo == 'x' else (0, s, 0), float)
            tampa = [c + nn * comprimento / 2, p(a0, s), p(a1, s)]
            if np.dot(np.cross(tampa[1] - tampa[0], tampa[2] - tampa[0]), nn) < 0:
                tampa = tampa[::-1]
            adicionar(mat, tampa, nn, [(0, 0)] * 3)


def carro(x, z, cor, giro=0):
    """Carro estacionado de ré para a câmera, com lanternas acesas."""
    comp, larg = .17, .072
    y = BASE + .001
    caixa(cor, (x, y + .026, z), (larg, .028, comp), girar=False)
    caixa(cor, (x, y + .047, z + .012), (larg - .006, .018, comp * .55), girar=False)
    caixa('Vidro carro', (x, y + .05, z + .012), (larg - .004, .013, comp * .5), girar=False)
    for dx in (-1, 1):
        for dz in (-.055, .055):
            cilindro('Pneu', (x + dx * (larg / 2 - .008), y + .013, z + dz), .013, .016, 'x')
        caixa('Lanterna', (x + dx * (larg / 2 - .012), y + .032, z + comp / 2 + .001), (.016, .006, .003), girar=False)
        caixa('Farol', (x + dx * (larg / 2 - .012), y + .03, z - comp / 2 - .001), (.014, .006, .003), girar=False)


def arvore(x, z, escala=1.0):
    cilindro('Tronco', (x, BASE + .07 * escala, z), .006 * escala, .14 * escala, 'y', 7)
    for i in range(5):
        a = rng.uniform(0, 2 * pi)
        r = rng.uniform(0, .03) * escala
        icosfera('Folha' if i % 2 else 'Folha clara',
                 (x + cos(a) * r, BASE + (.15 + rng.uniform(0, .07)) * escala, z + sin(a) * r),
                 rng.uniform(.035, .05) * escala, .85)


def cerca_viva(x0, x1, z, altura=.032):
    x = x0
    while x < x1:
        raio = rng.uniform(.018, .026)
        icosfera('Cerca viva' if rng.random() < .6 else 'Cerca viva clara', (x, BASE + altura * .55, z + rng.uniform(-.006, .006)),
                 raio, .8, .18)
        x += raio * 1.2


FRENTE_A, FRENTE_B = ZF, -ZB  # fachadas frontais das duas metades (B está recuada)
XMIN, XMAX = -L - .08, L + .08
ZPARK0 = FRENTE_A + .12
caixa('Piso', (0, BASE / 2, .2), (2.16, BASE, 1.44), girar=False, uv_escala=.18)
# Calçada em volta do bloco.
for giro in (1, -1):
    GIRO[0] = giro
    caixa('Calçada', (-L / 2 - .02, BASE + .002, ZC), (L + .11, .004, W + .1))
GIRO[0] = 1
# Jardim na frente do bloco, cerca viva e meio-fio do estacionamento.
caixa('Grama', (-L / 2 - .02, BASE + .003, FRENTE_A + .085), (L + .1, .006, .07), girar=False)
caixa('Grama', (L / 2 + .02, BASE + .003, FRENTE_B + .12), (L + .1, .006, .14), girar=False)
cerca_viva(-L + .02, -.02, FRENTE_A + .085)
cerca_viva(.04, L - .02, FRENTE_B + .1)
caixa('Meio-fio', (0, BASE + .006, ZPARK0 - .002), (2.1, .012, .012), girar=False)
# Vagas com faixas amarelas e carros.
for i in range(19):
    x = -.9 + i * .1
    caixa('Faixa amarela', (x, BASE + .0012, ZPARK0 + .1), (.006, .002, .19), girar=False)
vagas = [i for i in range(18) if rng.random() < .55]
cores = (CARROS * 4)[:len(vagas)]
rng.shuffle(cores)
for i, cor in zip(vagas, cores):
    carro(-.85 + i * .1, ZPARK0 + .1 + rng.uniform(-.008, .008), cor)
caixa('Faixa amarela', (0, BASE + .0012, ZPARK0 + .29), (1.9, .002, .005), girar=False)
# Gramado e árvores atrás e nas laterais.
caixa('Grama', (0, BASE + .003, -.48), (2.1, .006, .16), girar=False)
for x, z, e in ((-1.0, .38, 1.1), (1.0, .3, 1.0), (-.98, -.44, .95), (-.35, -.5, .85), (.35, -.5, .9), (1.0, -.46, 1.05),
                (-1.02, -.05, .9), (1.02, -.08, .95)):
    arvore(x, z, e)


# --------------------------------------------------------------------------- texturas
def png(imagem, formato='PNG'):
    saida = BytesIO()
    imagem.save(saida, formato, **({'quality': 88} if formato == 'JPEG' else {'optimize': True}))
    return saida.getvalue()


def atlas_janelas():
    """Quatro esquadrias lado a lado (J, P, B, V) em três versões: acesa, brilho e apagada."""
    W_, H_ = 512, 128
    acesa = Image.new('RGB', (W_, H_))
    brilho = Image.new('RGB', (W_, H_))
    apagada = Image.new('RGB', (W_, H_))
    for k, tipo in enumerate('JPBV'):
        x0 = k * 128
        for img, modo in ((acesa, 'acesa'), (brilho, 'brilho'), (apagada, 'apagada')):
            d = ImageDraw.Draw(img)
            moldura = (0, 0, 0) if modo == 'brilho' else (243, 243, 245)
            d.rectangle((x0, 0, x0 + 127, H_ - 1), fill=moldura)
            m = 9
            vx0, vy0, vx1, vy1 = x0 + m, m, x0 + 127 - m, H_ - 1 - m
            for yy in range(vy0, vy1 + 1):
                f = (yy - vy0) / (vy1 - vy0)
                if modo == 'apagada':
                    cor = (int(52 + 40 * (1 - f)), int(66 + 44 * (1 - f)), int(82 + 46 * (1 - f)))
                elif modo == 'acesa':
                    cor = (255, int(236 - 22 * f), int(196 - 40 * f))
                else:
                    cor = (int(235 - 30 * f), int(196 - 30 * f), int(130 - 30 * f))
                d.line((vx0, yy, vx1, yy), fill=cor)
            if modo != 'brilho':
                # Cortinas nas laterais e sombra do forro.
                cortina = (246, 232, 206) if modo == 'acesa' else (150, 158, 168)
                for lado in (0, 1):
                    cx = vx0 if lado == 0 else vx1 - 16
                    for dobra in range(4):
                        tom = tuple(max(0, c - (dobra % 2) * 14) for c in cortina)
                        d.rectangle((cx + dobra * 4, vy0, cx + dobra * 4 + 3, vy1), fill=tom)
                d.rectangle((vx0, vy0, vx1, vy0 + 5), fill=(205, 170, 120) if modo == 'acesa' else (40, 50, 62))
            # Montantes e travessas.
            meio = (vx0 + vx1) // 2
            d.rectangle((meio - 3, vy0, meio + 3, vy1), fill=moldura)
            if tipo in 'PV':
                ty = vy0 + int((vy1 - vy0) * (.66 if tipo == 'P' else .72))
                d.rectangle((vx0, ty - 3, vx1, ty + 3), fill=moldura)
                if tipo == 'P' and modo != 'brilho':
                    d.rectangle((vx0, ty + 4, vx1, vy1), fill=(222, 222, 226) if modo == 'acesa' else (70, 82, 96))
            if tipo == 'B':
                for t in range(1, 3):
                    ty = vy0 + (vy1 - vy0) * t // 3
                    d.rectangle((vx0, ty - 2, vx1, ty + 2), fill=moldura)
            d.rectangle((x0 + m - 2, m - 2, x0 + 127 - m + 2, H_ - m + 1), outline=(0, 0, 0) if modo == 'brilho' else (200, 200, 206), width=2)
    return acesa, brilho, apagada


def piso_intertravado():
    tam = 256
    img = Image.new('RGB', (tam, tam), (150, 148, 146))
    d = ImageDraw.Draw(img)
    r = Random(7)
    bloco_l, bloco_a = 32, 16
    for linha in range(tam // bloco_a):
        desloc = (linha % 2) * bloco_l // 2
        for coluna in range(-1, tam // bloco_l + 1):
            x = coluna * bloco_l + desloc
            y = linha * bloco_a
            tom = r.randint(176, 202)
            d.rectangle((x + 1, y + 1, x + bloco_l - 2, y + bloco_a - 2), fill=(tom, tom - 2, tom - 6))
    return img.filter(ImageFilter.GaussianBlur(.6))


acesa, brilho, apagada = atlas_janelas()
IMAGENS = {
    'acesa': (png(acesa, 'JPEG'), 'image/jpeg'),
    'acesa-brilho': (png(brilho, 'JPEG'), 'image/jpeg'),
    'apagada': (png(apagada, 'JPEG'), 'image/jpeg'),
    'piso': (png(piso_intertravado(), 'JPEG'), 'image/jpeg'),
}


# --------------------------------------------------------------------------- exportação
def linear(canal):
    return canal / 12.92 if canal <= 0.04045 else ((canal + 0.055) / 1.055) ** 2.4


def exportar(destino):
    binario = bytearray()
    vistas, acessores, materiais, primitivas, imagens, texturas = [], [], [], [], [], []
    indice_textura = {}

    def alinhar():
        while len(binario) % 4:
            binario.append(0)

    def vista(dados, alvo=None):
        alinhar()
        v = {'buffer': 0, 'byteOffset': len(binario), 'byteLength': len(dados)}
        if alvo:
            v['target'] = alvo
        vistas.append(v)
        binario.extend(dados)
        return len(vistas) - 1

    def acessor(dados, alvo, componente, tipo, contagem, extra=None):
        a = {'bufferView': vista(dados, alvo), 'componentType': componente, 'count': contagem, 'type': tipo}
        a.update(extra or {})
        acessores.append(a)
        return len(acessores) - 1

    def textura(nome):
        if nome not in indice_textura:
            dados, mime = IMAGENS[nome]
            imagens.append({'bufferView': vista(dados), 'mimeType': mime})
            texturas.append({'sampler': 0, 'source': len(imagens) - 1})
            indice_textura[nome] = len(texturas) - 1
        return indice_textura[nome]

    for nome, (cor, rugosidade, opcoes) in ACABAMENTOS.items():
        if not posicoes[nome]:
            continue
        rgb = [linear(int(cor[i:i + 2], 16) / 255) for i in (0, 2, 4)]
        pbr = {'baseColorFactor': [*rgb, opcoes.get('alfa', 1.0)], 'metallicFactor': 0.0, 'roughnessFactor': rugosidade}
        material = {'name': nome, 'pbrMetallicRoughness': pbr}
        if 'textura' in opcoes:
            pbr['baseColorTexture'] = {'index': textura(opcoes['textura'])}
        if 'brilho' in opcoes:
            material['emissiveTexture'] = {'index': textura(opcoes['brilho'])}
            material['emissiveFactor'] = [1, 1, 1]
        if 'emissao' in opcoes:
            material['emissiveFactor'] = [c * opcoes['emissao'] for c in rgb]
        if 'alfa' in opcoes:
            material['alphaMode'] = 'BLEND'
            material['doubleSided'] = True
        materiais.append(material)

        p = np.array(posicoes[nome], np.float32)
        n = np.array(normais[nome], np.float32)
        i = np.array(indices[nome], np.uint32)
        atributos = {
            'POSITION': acessor(p.tobytes(), 34962, 5126, 'VEC3', len(p), {'min': p.min(0).tolist(), 'max': p.max(0).tolist()}),
            'NORMAL': acessor(n.tobytes(), 34962, 5126, 'VEC3', len(n)),
        }
        if 'textura' in opcoes:
            atributos['TEXCOORD_0'] = acessor(np.array(uvs[nome], np.float32).tobytes(), 34962, 5126, 'VEC2', len(p))
        if nome in ESCURECER:
            # Oclusão suave: a base do prédio fica um pouco mais escura que a platibanda.
            fator = 0.8 + 0.2 * np.clip((p[:, 1] - BASE) / (TOPO - BASE), 0, 1)
            cores = np.stack([fator, fator, fator], 1).astype(np.float32)
            atributos['COLOR_0'] = acessor(cores.tobytes(), 34962, 5126, 'VEC3', len(p))
        primitivas.append({'attributes': atributos,
                           'indices': acessor(i.tobytes(), 34963, 5125, 'SCALAR', len(i)),
                           'material': len(materiais) - 1})

    alinhar()
    gltf = {
        'asset': {'version': '2.0', 'generator': 'scripts/modelo-3d/eco_vitta.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'name': 'Eco Vittá', 'mesh': 0}],
        'meshes': [{'name': 'Bloco', 'primitives': primitivas}],
        'materials': materiais, 'accessors': acessores, 'bufferViews': vistas,
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
        'images': imagens, 'textures': texturas,
        'buffers': [{'byteLength': len(binario)}],
    }
    texto = json.dumps(gltf, separators=(',', ':')).encode()
    texto += b' ' * (-len(texto) % 4)
    total = 12 + 8 + len(texto) + 8 + len(binario)
    with open(destino, 'wb') as saida:
        saida.write(struct.pack('<III', 0x46546C67, 2, total))
        saida.write(struct.pack('<II', len(texto), 0x4E4F534A) + texto)
        saida.write(struct.pack('<II', len(binario), 0x004E4942) + bytes(binario))
    triangulos = sum(len(v) for v in indices.values()) // 3
    print(f'{destino} · {total / 1024:.0f} KB · {triangulos} triângulos')


exportar(Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/eco-vitta.glb')
