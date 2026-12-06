"""Gera a maquete realista de um bloco do Eco Vittá a partir dos renders e da implantação da Rocha.

python3 scripts/modelo-3d/eco_vitta.py

Não precisa de Blender: o GLB é escrito direto (Python 3 + numpy + Pillow), com as texturas
desenhadas aqui mesmo (reboco, telha de fibrocimento, grama, piso intertravado, calçada,
folhagem, coqueiro e esquadrias acesas e apagadas).

Referências (galeria do empreendimento e pasta do book no Drive):
- Implantação: cada bloco tem 8 apartamentos por andar em duas metades de 4,
  desencontradas lateralmente (planta em "catavento"), térreo + 4 pavimentos,
  cobertura em telha de fibrocimento escondida pela platibanda.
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

DESTINO = Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/eco-vitta.glb'
rng = Random(31)

PAV = 0.112                 # altura do pavimento
M = PAV / 2.9               # um metro real nas unidades da maquete
BASE = 0.022                # nível do chão
ANDARES = 5                 # térreo + 4
TOPO = BASE + PAV * ANDARES
PLAT = 0.07                 # platibanda grafite
L = 0.868                   # comprimento de cada metade
W = 0.62                    # largura do bloco
DESLOCAMENTO = 0.14         # desencontro entre as metades
LW, LD = 0.07, 0.13         # varanda de quina: largura na fachada longa, profundidade na empena
RECUO = 0.06                # recuo das varandas no encontro das metades
LUZES = 0.58                # parte das janelas acesas
DECALQUE = BASE + .0052     # altura das sombras e halos desenhados no chão

# Acabamentos: cor sRGB e opções do material. A ordem dos transparentes define a ordem de desenho.
ACABAMENTOS = {
    # Prédio
    'Reboco cinza': {'cor': 'a9a7b0', 'rug': .9, 'textura': 'reboco', 'escala': .3},
    'Reboco claro': {'cor': 'dfdde3', 'rug': .88, 'textura': 'reboco', 'escala': .3},
    'Reboco empena': {'cor': 'd6d1cf', 'rug': .9, 'textura': 'reboco', 'escala': .3},
    'Painel emoldurado': {'cor': 'b3b1b9', 'rug': .88, 'textura': 'reboco', 'escala': .3},
    'Grafite': {'cor': '4b5564', 'rug': .82, 'textura': 'reboco', 'escala': .3},
    'Concreto': {'cor': 'a7a6a3', 'rug': .93, 'textura': 'reboco', 'escala': .3},
    'Branco': {'cor': 'f1f0f3', 'rug': .78},
    'Laje': {'cor': 'ebe9ec', 'rug': .84},
    'Telha': {'cor': 'ffffff', 'rug': .88, 'textura': 'telha', 'escala': .06},
    'Janela acesa': {'cor': 'ffffff', 'rug': .25, 'textura': 'janelas-acesas', 'brilho': 'janelas-brilho'},
    'Janela apagada': {'cor': 'ffffff', 'rug': .1, 'textura': 'janelas-apagadas'},
    'Esquadria escura': {'cor': '2c2f33', 'rug': .5, 'metal': .3},
    # Chão e entorno
    'Base': {'cor': '2f2e2c', 'rug': .95},
    'Grama': {'cor': 'ffffff', 'rug': 1, 'textura': 'grama', 'escala': .22},
    'Piso intertravado': {'cor': 'ffffff', 'rug': .95, 'textura': 'piso', 'escala': .16},
    'Calçada': {'cor': 'ffffff', 'rug': .93, 'textura': 'calcada', 'escala': .06},
    'Meio-fio': {'cor': 'c2bfb9', 'rug': .9},
    'Faixa amarela': {'cor': 'e2b532', 'rug': .7},
    'Muro': {'cor': 'ddd3c6', 'rug': .9, 'textura': 'reboco', 'escala': .3},
    # Vegetação
    'Folhagem': {'cor': 'ffffff', 'rug': .8, 'textura': 'folhagem', 'mascara': .5},
    'Folhagem clara': {'cor': 'ffffff', 'rug': .8, 'textura': 'folhagem-clara', 'mascara': .5},
    'Folhagem florida': {'cor': 'ffffff', 'rug': .8, 'textura': 'flores', 'mascara': .5},
    'Copa interna': {'cor': '2c4021', 'rug': .95},
    'Arbusto': {'cor': 'ffffff', 'rug': .95, 'textura': 'arbusto', 'escala': .07},
    'Coqueiro': {'cor': 'ffffff', 'rug': .75, 'textura': 'palmeira', 'mascara': .4},
    'Tronco': {'cor': '6b5848', 'rug': .95},
    'Estipe': {'cor': '8d7f6a', 'rug': .95},
    # Carros
    'Pneu': {'cor': '1b1c1f', 'rug': .9},
    'Roda': {'cor': 'a9abaf', 'rug': .3, 'metal': .85},
    'Vidro carro': {'cor': '141c25', 'rug': .06},
    'Lanterna': {'cor': 'c81d25', 'rug': .4, 'emissao': 1.8},
    'Farol': {'cor': 'f5f0e2', 'rug': .3, 'emissao': .9},
    'Placa': {'cor': 'ececec', 'rug': .6},
    'Carro marinho': {'cor': '1b2742', 'rug': .3, 'metal': .5},
    'Carro vermelho': {'cor': '8f1a20', 'rug': .3, 'metal': .5},
    'Carro grafite': {'cor': '5b5c60', 'rug': .32, 'metal': .55},
    'Carro branco': {'cor': 'e7e8eb', 'rug': .3, 'metal': .2},
    'Carro azul': {'cor': '3d5675', 'rug': .3, 'metal': .55},
    'Carro preto': {'cor': '232428', 'rug': .28, 'metal': .5},
    'Carro prata': {'cor': 'a7a9ae', 'rug': .3, 'metal': .7},
    # Iluminação
    'Poste': {'cor': '3a3d42', 'rug': .55, 'metal': .4},
    'Lâmpada': {'cor': 'ffe0ad', 'rug': .5, 'emissao': 2.4},
    # Transparentes: sombras de contato primeiro, luz no piso, guarda-corpo por último.
    'Sombra radial': {'cor': '000000', 'rug': 1, 'textura': 'radial', 'alfa': .5},
    'Sombra de contato': {'cor': '000000', 'rug': 1, 'textura': 'gradiente', 'alfa': .45},
    'Sombra na parede': {'cor': '000000', 'rug': 1, 'textura': 'gradiente', 'alfa': .3},
    'Luz no piso': {'cor': 'ffc983', 'rug': 1, 'textura': 'radial', 'alfa': .32, 'emissao': .4},
    'Guarda-corpo': {'cor': 'd3e6ec', 'rug': .05, 'alfa': .26},
}
CARROS = ['Carro branco', 'Carro prata', 'Carro vermelho', 'Carro marinho', 'Carro grafite', 'Carro azul', 'Carro preto',
          'Carro branco', 'Carro prata']
ESCURECER = {'Reboco cinza', 'Reboco claro', 'Reboco empena', 'Painel emoldurado', 'Branco', 'Grafite', 'Laje'}


# --------------------------------------------------------------------------- geometria
geo = defaultdict(lambda: {'p': [], 'n': [], 'uv': [], 'i': []})
GIRO = [1]                  # 1 = metade A; -1 = metade B (A girada 180° no centro do bloco)


def T(p):
    g = GIRO[0]
    return np.array((p[0] * g, p[1], p[2] * g), float)


def uv_auto(mat, pts, n):
    escala = ACABAMENTOS[mat].get('escala')
    if not escala:
        return [(0.0, 0.0)] * len(pts)
    eixo = int(np.argmax(np.abs(n)))
    if eixo == 1:
        return [(p[0] / escala, p[2] / escala) for p in pts]
    if eixo == 0:
        return [(p[2] / escala, -p[1] / escala) for p in pts]
    return [(p[0] / escala, -p[1] / escala) for p in pts]


def adicionar(mat, pontos, normal, uv=None):
    """Polígono convexo (leque). Com uma normal só, a ordem dos vértices é corrigida para fora."""
    g = geo[mat]
    pts = [np.asarray(p, float) for p in pontos]
    nrm = np.asarray(normal, float)
    face = np.cross(pts[1] - pts[0], pts[2] - pts[0])
    if nrm.ndim == 1:
        nrm = nrm / np.linalg.norm(nrm)
        if np.dot(face, nrm) < 0:
            pts = pts[::-1]
            uv = None if uv is None else list(uv)[::-1]
        nrms = [nrm] * len(pts)
        face = nrm
    else:
        nrms = [v / np.linalg.norm(v) for v in nrm]
    if uv is None:
        uv = uv_auto(mat, pts, face)
    base = len(g['p'])
    g['p'].extend(pts)
    g['n'].extend(nrms)
    g['uv'].extend(uv)
    for k in range(1, len(pts) - 1):
        g['i'].extend((base, base + k, base + k + 1))


def dupla_face(mat, pontos, normais, uv):
    """Cartão de folhagem visível dos dois lados, com as mesmas normais (luz macia de copa)."""
    adicionar(mat, pontos, normais, uv)
    adicionar(mat, pontos[::-1], normais[::-1], uv[::-1])


def caixa(mat, centro, dim, chanfro=0.0):
    """Caixa alinhada aos eixos; com chanfro, as arestas pegam luz como nas maquetes físicas."""
    c = T(centro)
    d = np.abs(np.array(dim, float)) / 2
    k = min(chanfro, *(d * 0.45)) if chanfro > 0 else 0.0
    for e in range(3):
        u, v = [a for a in range(3) if a != e]
        for s in (-1, 1):
            n = np.zeros(3)
            n[e] = s
            cantos = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                o = np.zeros(3)
                o[e], o[u], o[v] = s * d[e], su * (d[u] - k), sv * (d[v] - k)
                cantos.append(c + o)
            adicionar(mat, cantos, n)
    if not k:
        return
    for a, b in ((0, 1), (0, 2), (1, 2)):
        t = 3 - a - b
        for sa in (-1, 1):
            for sb in (-1, 1):
                n = np.zeros(3)
                n[a], n[b] = sa, sb
                pts = []
                for st in (-1, 1):
                    o = np.zeros(3)
                    o[a], o[b], o[t] = sa * d[a], sb * (d[b] - k), st * (d[t] - k)
                    pts.append(c + o)
                for st in (1, -1):
                    o = np.zeros(3)
                    o[a], o[b], o[t] = sa * (d[a] - k), sb * d[b], st * (d[t] - k)
                    pts.append(c + o)
                adicionar(mat, pts, n)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = np.array((sx, sy, sz), float)
                pts = []
                for e in range(3):
                    o = s * (d - k)
                    o[e] = s[e] * d[e]
                    pts.append(c + o)
                adicionar(mat, pts, s)


def quad(mat, pontos, normal, uv=None):
    """Polígono nas coordenadas da metade atual."""
    adicionar(mat, [T(p) for p in pontos], T(normal), uv)


def tubo(mat, p0, p1, r0, r1, lados=8, tampas=False):
    """Cilindro (ou tronco de cone) liso entre dois pontos."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    eixo = p1 - p0
    eixo /= np.linalg.norm(eixo)
    ref = np.array((0, 1, 0)) if abs(eixo[1]) < .9 else np.array((1, 0, 0))
    a = np.cross(eixo, ref)
    a /= np.linalg.norm(a)
    b = np.cross(eixo, a)
    for i in range(lados):
        t0, t1 = 2 * pi * i / lados, 2 * pi * (i + 1) / lados
        r_0, r_1 = a * cos(t0) + b * sin(t0), a * cos(t1) + b * sin(t1)
        adicionar(mat, [p0 + r_0 * r0, p0 + r_1 * r0, p1 + r_1 * r1, p1 + r_0 * r1], [r_0, r_1, r_1, r_0])
        if tampas:
            adicionar(mat, [p1, p1 + r_0 * r1, p1 + r_1 * r1], eixo)
            adicionar(mat, [p0, p0 + r_1 * r0, p0 + r_0 * r0], -eixo)


def icosfera(mat, centro, raio, achatar=1.0, ruido=0.12):
    t = (1 + 5 ** .5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
         (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6),
         (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [np.array(p) / np.linalg.norm(p) for p in v]
    meio = {}

    def ponto_medio(i, j):
        chave = (min(i, j), max(i, j))
        if chave not in meio:
            p = v[i] + v[j]
            v.append(p / np.linalg.norm(p))
            meio[chave] = len(v) - 1
        return meio[chave]

    novas = []
    for i, j, k in f:
        ij, jk, ki = ponto_medio(i, j), ponto_medio(j, k), ponto_medio(k, i)
        novas += [(i, ij, ki), (j, jk, ij), (k, ki, jk), (ij, jk, ki)]
    c = np.array(centro, float)
    pts = [c + p * raio * (1 + rng.uniform(-ruido, ruido)) * np.array((1, achatar, 1)) for p in v]
    for i, j, k in novas:
        tri = [pts[i], pts[j], pts[k]]
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        adicionar(mat, tri, n if np.dot(n, tri[0] - c) > 0 else -n)


def poligono_estrela(mat, anel, normal):
    """Polígono em estrela (perfil de carro) triangulado a partir do centroide."""
    anel = [np.asarray(p, float) for p in anel]
    centro = sum(anel) / len(anel)
    for i in range(len(anel)):
        adicionar(mat, [centro, anel[i], anel[(i + 1) % len(anel)]], normal)


# --------------------------------------------------------------------------- texturas
def ruido_periodico(tam, expoente, semente):
    """Ruído que emenda nas bordas (filtrado na frequência), para as texturas repetirem sem costura."""
    r = np.random.default_rng(semente)
    branco = r.standard_normal((tam, tam))
    fx = np.fft.fftfreq(tam)[:, None]
    fy = np.fft.fftfreq(tam)[None, :]
    f = np.sqrt(fx ** 2 + fy ** 2)
    f[0, 0] = 1
    espectro = np.fft.fft2(branco) / f ** expoente
    espectro[0, 0] = 0
    campo = np.real(np.fft.ifft2(espectro))
    return (campo - campo.mean()) / campo.std()


def imagem_rgb(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')


def textura_reboco():
    lum = 243 + 4.5 * ruido_periodico(256, 1.25, 1) + 2.2 * ruido_periodico(256, .2, 2)
    return imagem_rgb(np.repeat(lum[:, :, None], 3, 2))


def textura_telha():
    tam = 128
    x = np.arange(tam)
    onda = .5 + .5 * np.sin(2 * pi * 8 * x / tam)
    base = np.array((150, 153, 156)) + np.outer(onda ** .8, np.array((48, 47, 46)))
    img = np.repeat(base[None, :, :], tam, 0).astype(float)
    img += ruido_periodico(tam, 1.1, 3)[:, :, None] * 6 + ruido_periodico(tam, .3, 4)[:, :, None] * 3
    img[0:2] -= 28   # sobreposição das placas
    return imagem_rgb(img)


def textura_grama():
    g = ruido_periodico(256, 1.15, 5)
    mistura = 1 / (1 + np.exp(-g * 1.4))
    escura, clara = np.array((78, 106, 46)), np.array((126, 152, 70))
    img = escura + mistura[:, :, None] * (clara - escura)
    img += ruido_periodico(256, .1, 6)[:, :, None] * 9
    return imagem_rgb(img)


def textura_piso():
    tam = 256
    img = Image.new('RGB', (tam, tam), (122, 120, 117))
    d = ImageDraw.Draw(img)
    r = Random(7)
    bl, ba = 32, 16
    for linha in range(tam // ba):
        desloc = (linha % 2) * bl // 2
        for coluna in range(-1, tam // bl + 1):
            x, y = coluna * bl + desloc, linha * ba
            tom = r.randint(168, 198)
            quente = r.choice((0, 0, 0, 6))
            d.rectangle((x + 1, y + 1, x + bl - 2, y + ba - 2), fill=(tom + quente, tom - 1, tom - 6))
    arr = np.asarray(img, float) + ruido_periodico(tam, .4, 8)[:, :, None] * 4
    return imagem_rgb(arr).filter(ImageFilter.GaussianBlur(.5))


def textura_calcada():
    tam = 256
    arr = 204 + 5 * ruido_periodico(tam, 1.0, 9) + 3 * ruido_periodico(tam, .2, 10)
    arr = np.repeat(arr[:, :, None], 3, 2) * np.array((1, .99, .965))
    arr[:2, :] -= 45
    arr[:, :2] -= 45
    return imagem_rgb(arr)


def sangrar_cores(img):
    """Espalha a cor das folhas nos pixels transparentes, para não aparecer contorno escuro de longe."""
    arr = np.asarray(img, float)
    alfa = arr[:, :, 3:4] / 255
    soma = Image.fromarray(np.clip(arr[:, :, :3] * alfa, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
    peso = Image.fromarray((alfa[:, :, 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
    peso_arr = np.maximum(np.asarray(peso, float)[:, :, None] / 255, 1e-3)
    preenchido = np.asarray(soma, float) / peso_arr
    rgb = np.where(alfa > .5, arr[:, :, :3], preenchido)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), arr[:, :, 3]]).astype(np.uint8), 'RGBA')


def folha(d, cx, cy, comp, larg, rot, cor):
    pts = []
    for t in np.linspace(0, 2 * pi, 10)[:-1]:
        lx, ly = comp / 2 * cos(t), larg / 2 * sin(t)
        pts.append((cx + cos(rot) * lx - sin(rot) * ly, cy + sin(rot) * lx + cos(rot) * ly))
    d.polygon(pts, fill=cor)


def textura_folhagem(cores, semente, flores=False):
    tam = 256
    img = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = Random(semente)
    for _ in range(1150):
        ang = r.uniform(0, 2 * pi)
        dist = (r.random() ** .6) * 116
        cx, cy = 128 + cos(ang) * dist, 128 + sin(ang) * dist * .92
        luz = .66 + .42 * (1 - cy / tam) + r.uniform(-.13, .13)
        base = cores[r.randrange(len(cores))]
        folha(d, cx, cy, r.uniform(10, 18), r.uniform(4.5, 8), r.uniform(0, pi),
              tuple(int(min(255, c * luz)) for c in base) + (255,))
    if flores:
        rosas = [(214, 66, 146), (186, 48, 124), (233, 108, 168), (165, 58, 140)]
        for _ in range(26):
            ang, dist = r.uniform(0, 2 * pi), r.random() ** .7 * 100
            ox, oy = 128 + cos(ang) * dist, 128 + sin(ang) * dist
            for _ in range(14):
                x, y, raio = ox + r.gauss(0, 7), oy + r.gauss(0, 7), r.uniform(2, 3.6)
                d.ellipse((x - raio, y - raio, x + raio, y + raio), fill=r.choice(rosas) + (255,))
    return sangrar_cores(img)


def textura_arbusto():
    tam = 256
    img = Image.new('RGB', (tam, tam), (34, 52, 26))
    d = ImageDraw.Draw(img)
    r = Random(12)
    cores = [(64, 96, 42), (82, 116, 50), (52, 82, 36), (98, 128, 58)]
    for _ in range(2600):
        cx, cy = r.uniform(0, tam), r.uniform(0, tam)
        luz = .8 + r.uniform(-.2, .25)
        cor = tuple(int(min(255, c * luz)) for c in r.choice(cores))
        comp, larg, rot = r.uniform(8, 14), r.uniform(4, 7), r.uniform(0, pi)
        for dx in (-tam, 0, tam):
            for dy in (-tam, 0, tam):
                if -20 < cx + dx < tam + 20 and -20 < cy + dy < tam + 20:
                    folha(d, cx + dx, cy + dy, comp, larg, rot, cor)
    return img


def textura_palmeira():
    larg, alt = 256, 64
    img = Image.new('RGBA', (larg, alt), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = Random(13)
    for x in range(2, 250, 3):
        t = x / 255
        comp = (1 - t) ** .55 * 29 + 3
        for lado in (-1, 1):
            tom = r.uniform(.85, 1.15)
            d.line((x, 32, x + comp * .55, 32 + lado * comp), fill=(int(88 * tom), int(124 * tom), int(46 * tom), 255), width=2)
    d.line((0, 32, 255, 32), fill=(150, 138, 82, 255), width=3)
    return sangrar_cores(img)


def textura_gradiente():
    alfa = np.linspace(1, 0, 64) ** 1.6
    arr = np.zeros((64, 4, 4), np.uint8)
    arr[:, :, :3] = 255
    arr[:, :, 3] = (alfa[:, None] * 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')


def textura_radial():
    tam = 64
    y, x = np.mgrid[0:tam, 0:tam]
    dist = np.sqrt((x - 31.5) ** 2 + (y - 31.5) ** 2) / 31.5
    alfa = np.clip(1 - dist, 0, 1) ** 1.8
    arr = np.zeros((tam, tam, 4), np.uint8)
    arr[:, :, :3] = 255
    arr[:, :, 3] = (alfa * 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')


# Esquadrias: cada tipo com a proporção real, em duas variações (cortinas e luz diferentes).
TAM_JANELA = {'J': (128, 124), 'P': (128, 184), 'B': (54, 112), 'V': (172, 210)}
ATLAS = (1024, 256)
CELULAS = {}
_x = 0
for _tipo in 'JPBV':
    for _var in (0, 1):
        CELULAS[(_tipo, _var)] = (_x, *TAM_JANELA[_tipo])
        _x += TAM_JANELA[_tipo][0] + 4


def uv_celula(tipo, var):
    x, w, h = CELULAS[(tipo, var)]
    return (x + 1) / ATLAS[0], 1 / ATLAS[1], (x + w - 1) / ATLAS[0], (h - 1) / ATLAS[1]


def gradiente_vertical(d, area, topo, fundo):
    x0, y0, x1, y1 = area
    for y in range(y0, y1 + 1):
        f = (y - y0) / max(1, y1 - y0)
        d.line((x0, y, x1, y), fill=tuple(int(a + (b - a) * f) for a, b in zip(topo, fundo)))


def desenhar_vidro(d, modo, var, area, tipo):
    x0, y0, x1, y1 = area
    larg = x1 - x0
    if tipo == 'B':  # vidro canelado do banheiro
        cor = {'acesa': (238, 228, 206), 'apagada': (146, 155, 166), 'brilho': (176, 158, 120)}[modo]
        gradiente_vertical(d, area, cor, tuple(int(c * .93) for c in cor))
        return
    if modo == 'apagada':
        topo, fundo = ((104, 126, 152), (36, 46, 59)) if var == 0 else ((70, 74, 82), (30, 32, 37))
        gradiente_vertical(d, area, topo, fundo)
        reflexo = (132, 154, 178) if var == 0 else (98, 104, 114)
        for k in range(0, larg // 3):
            d.line((x0 + larg * .25 + k, y0, x0 + k, y1), fill=reflexo)
        cortina = (128, 133, 142) if var == 0 else (156, 154, 152)
    else:
        if var == 0:
            topo, fundo, cortina = (255, 228, 176), (246, 200, 140), (244, 228, 200)
        else:
            topo, fundo, cortina = (252, 245, 228), (236, 222, 198), (250, 246, 238)
        if modo == 'brilho':
            topo, fundo, cortina = [tuple(int(c * f) for c in cor) for cor, f in ((topo, .97), (fundo, .9), (cortina, .78))]
        gradiente_vertical(d, area, topo, fundo)
        d.rectangle((x0, y0, x1, y0 + max(3, (y1 - y0) // 12)), fill=tuple(int(c * .72) for c in topo))
    faixa = max(6, int(larg * (.2 if var == 0 else .34)))
    for lado in ((0, 1) if var == 0 else (0,)):
        cx = x0 if lado == 0 else x1 - faixa
        for dobra in range(0, faixa, 4):
            tom = tuple(max(0, c - (dobra // 4 % 2) * 16) for c in cortina)
            d.rectangle((cx + dobra, y0, min(cx + dobra + 3, cx + faixa), y1), fill=tom)


def desenhar_janela(img, modo, tipo, var):
    x0, w, h = CELULAS[(tipo, var)]
    d = ImageDraw.Draw(img)
    escuro = modo == 'brilho'
    moldura = (0, 0, 0) if escuro else (246, 246, 248)
    f = max(5, round(min(w, h) * .075))
    d.rectangle((x0, 0, x0 + w - 1, h - 1), fill=moldura)
    gx0, gy0, gx1, gy1 = x0 + f, f, x0 + w - 1 - f, h - 1 - f
    corte = gy0 + int((gy1 - gy0) * .68) if tipo == 'P' else gy1
    desenhar_vidro(d, modo, var, (gx0, gy0, gx1, corte), tipo)
    if tipo == 'P':  # painel fixo inferior
        cor = {'acesa': (226, 216, 198), 'apagada': (82, 92, 104), 'brilho': (120, 104, 78)}[modo]
        gradiente_vertical(d, (gx0, corte, gx1, gy1), cor, tuple(int(c * .9) for c in cor))
        d.rectangle((gx0, corte - 2, gx1, corte + 2), fill=moldura)
    if tipo in 'JPV':
        meio = (gx0 + gx1) // 2
        d.rectangle((meio - max(2, f // 3), gy0, meio + max(2, f // 3), corte), fill=moldura)
    if tipo == 'B':
        for t in (1, 2):
            y = gy0 + (gy1 - gy0) * t // 3
            d.rectangle((gx0, y - 2, gx1, y + 2), fill=moldura)
    sombra = (0, 0, 0) if escuro else (188, 188, 194)
    d.line((gx0, gy0, gx1, gy0), fill=sombra, width=2)
    d.line((gx0, gy0, gx0, gy1), fill=sombra, width=2)


def atlas_janelas():
    imagens = {}
    for modo in ('acesa', 'brilho', 'apagada'):
        img = Image.new('RGB', ATLAS, (0, 0, 0) if modo == 'brilho' else (246, 246, 248))
        for tipo in 'JPBV':
            for var in (0, 1):
                desenhar_janela(img, modo, tipo, var)
        imagens[modo] = img
    return imagens


def codificar(img, formato):
    saida = BytesIO()
    if formato == 'JPEG':
        img.convert('RGB').save(saida, 'JPEG', quality=88, optimize=True)
        return saida.getvalue(), 'image/jpeg'
    img.save(saida, 'PNG', optimize=True)
    return saida.getvalue(), 'image/png'


janelas = atlas_janelas()
VERDES = [(62, 98, 40), (78, 114, 46), (96, 128, 52), (54, 86, 36)]
VERDES_CLAROS = [(104, 136, 56), (122, 148, 62), (90, 124, 50), (136, 156, 70)]
IMAGENS = {
    'reboco': codificar(textura_reboco(), 'JPEG'),
    'telha': codificar(textura_telha(), 'JPEG'),
    'grama': codificar(textura_grama(), 'JPEG'),
    'piso': codificar(textura_piso(), 'JPEG'),
    'calcada': codificar(textura_calcada(), 'JPEG'),
    'arbusto': codificar(textura_arbusto(), 'JPEG'),
    'folhagem': codificar(textura_folhagem(VERDES, 21), 'PNG'),
    'folhagem-clara': codificar(textura_folhagem(VERDES_CLAROS, 22), 'PNG'),
    'flores': codificar(textura_folhagem(VERDES, 23, flores=True), 'PNG'),
    'palmeira': codificar(textura_palmeira(), 'PNG'),
    'gradiente': codificar(textura_gradiente(), 'PNG'),
    'radial': codificar(textura_radial(), 'PNG'),
    'janelas-acesas': codificar(janelas['acesa'], 'JPEG'),
    'janelas-brilho': codificar(janelas['brilho'], 'JPEG'),
    'janelas-apagadas': codificar(janelas['apagada'], 'JPEG'),
}


# --------------------------------------------------------------------------- bloco
ZC = DESLOCAMENTO / 2
ZF, ZB = ZC + W / 2, ZC - W / 2
X0 = -L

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


def y_andar(i, desloc=.062):
    return BASE + PAV * i + desloc


def janela(forma, cx, cy, cz, larg, alt, normal, acesa=None):
    """Esquadria texturizada com peitoril branco. normal = (nx, nz) da parede."""
    acesa = rng.random() < LUZES if acesa is None else acesa
    nx, nz = normal
    n = T((nx, 0, nz))
    direita = np.cross((0, 1, 0), n)
    centro = T((cx, cy, cz)) + n * .0016
    u0, v0, u1, v1 = uv_celula(forma, rng.randrange(2))
    ml, ma = direita * larg / 2, np.array((0, alt / 2, 0))
    adicionar('Janela acesa' if acesa else 'Janela apagada',
              [centro - ml - ma, centro + ml - ma, centro + ml + ma, centro - ml + ma], n,
              [(u0, v1), (u1, v1), (u1, v0), (u0, v0)])
    p = (cx + nx * .0045, cy - alt / 2 - .0028, cz + nz * .0045)
    caixa('Branco', p, (larg + .01, .0045, .009) if nx == 0 else (.009, .0045, larg + .01))


def sombra_parede(x0, x1, y_topo, altura, plano, s, eixo='z', de_baixo=False):
    """Faixa escura em degradê junto a uma laje ou ao chão (oclusão de ambiente)."""
    afasta = plano + s * .0009
    y0, y1 = y_topo - altura, y_topo
    if eixo == 'z':
        pts = [(x0, y0, afasta), (x1, y0, afasta), (x1, y1, afasta), (x0, y1, afasta)]
        normal = (0, 0, s)
    else:
        pts = [(afasta, y0, x0), (afasta, y0, x1), (afasta, y1, x1), (afasta, y1, x0)]
        normal = (s, 0, 0)
    uv = [(0, 0), (1, 0), (1, 1), (0, 1)] if de_baixo else [(0, 1), (1, 1), (1, 0), (0, 0)]
    quad('Sombra na parede', pts, normal, uv)


def volume():
    """Corpo da metade A em fatias ao longo de x, com os recortes das varandas."""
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
        for z, s in ((zmax, 1), (zmin, -1)):
            sombra_parede(a, b, BASE + .03, .03, z + s * .02, s, de_baixo=True)


def fachada_longa(zf, s, segmentos, variante, entrada=False):
    n = (0, s)
    for seg, a, b in intervalos(segmentos):
        tipo, larg = seg[0], b - a
        cx = (a + b) / 2
        if tipo == 'grafite':
            caixa('Grafite', (cx, BASE + (PAV * ANDARES + PLAT) / 2, zf + s * .007), (larg, PAV * ANDARES + PLAT, .014))
        elif tipo == 'claro':
            caixa('Reboco claro', (cx, BASE + PAV * ANDARES / 2, zf + s * .005), (larg, PAV * ANDARES, .01), .0015)
            caixa('Branco', (cx, TOPO - .006, zf + s * .007), (larg, .012, .014), .002)
            for i in range(ANDARES):
                forma = seg[2] if (i + variante) % 4 else ('J' if seg[2] == 'P' else 'P')
                alt, dy = (.074, .052) if forma == 'P' else (.05, .064)
                janela(forma, cx, y_andar(i, dy), zf + s * .01, .052, alt, n)
        elif tipo == 'moldura':
            caixa('Painel emoldurado', (cx, BASE + (PAV * ANDARES - .006) / 2, zf + s * .01), (larg - .012, PAV * ANDARES - .006, .02))
            for borda in (a + .006, b - .006):
                caixa('Branco', (borda, BASE + PAV * ANDARES / 2, zf + s * .011), (.012, PAV * ANDARES, .022), .002)
            caixa('Branco', (cx, TOPO - .009, zf + s * .011), (larg, .014, .022), .002)
            for i in range(ANDARES):
                for fx in (a + larg * .3, b - larg * .3):
                    janela('J', fx, y_andar(i), zf + s * .02, .052, .05, n)
        elif tipo == 'pilastra':
            altura = PAV * ANDARES + PLAT + .014
            for borda in (a + .009, b - .009):
                caixa('Branco', (borda, BASE + altura / 2, zf + s * .015), (.018, altura, .03), .0025)
            caixa('Branco', (cx, BASE + altura - .009, zf + s * .015), (larg, .018, .03), .0025)
            caixa('Painel emoldurado', (cx, BASE + (altura - .018) / 2, zf + s * .012), (larg - .036, altura - .018, .024))
            for i in range(ANDARES):
                janela('J', cx, y_andar(i), zf + s * .024, .052, .05, n)
        elif tipo == 'varanda':
            recuado = zf - s * RECUO
            for i in range(ANDARES):
                janela('V', cx, y_andar(i, .05), recuado, .07, .085, n)
                if i:
                    y = BASE + PAV * i
                    caixa('Laje', (cx, y + .005, (recuado + zf + s * .014) / 2), (larg, .01, RECUO + .014), .0015)
                    caixa('Guarda-corpo', (cx, y + .03, zf + s * .012), (larg - .004, .04, .003))
                    caixa('Branco', (cx, y + .051, zf + s * .012), (larg - .004, .003, .006))
                sombra_parede(a, b, BASE + PAV * (i + 1), .028, recuado, s)
            parede_x = b - .002 if s > 0 else a + .002
            caixa('Branco', (parede_x, BASE + PAV * ANDARES / 2, (recuado + zf) / 2), (.004, PAV * ANDARES, RECUO))
        elif tipo == 'liso':
            for i in range(ANDARES):
                if i == 0 and entrada:
                    entrada_do_bloco(cx, zf, s)
                else:
                    janela('B', cx, y_andar(i, .07), zf, .022, .045, n)


def entrada_do_bloco(cx, zf, s):
    """Porta de vidro do hall com marquise e arandela."""
    caixa('Esquadria escura', (cx, BASE + .042, zf + s * .002), (.074, .084, .004))
    janela('V', cx, BASE + .042, zf + s * .003, .066, .078, (0, s), acesa=True)
    caixa('Laje', (cx, BASE + .092, zf + s * .025), (.11, .008, .05), .002)
    caixa('Lâmpada', (cx, BASE + .0875, zf + s * .03), (.02, .002, .008))


def loggias():
    """Varandas recuadas nas quatro quinas das empenas, como na vista da portaria."""
    for s, zf in ((1, ZF), (-1, ZB)):
        zfundo = zf - s * LD
        xc = X0 + LW / 2
        for i in range(ANDARES):
            janela('V', xc, y_andar(i, .05), zfundo, .062, .085, (0, s))
            janela('J', X0 + LW, y_andar(i), zf - s * LD / 2, .05, .05, (-1, 0))
            if i:
                y = BASE + PAV * i
                caixa('Laje', (xc - .006, y + .005, zf - s * (LD / 2 - .007)), (LW + .012, .01, LD + .014), .0015)
                caixa('Guarda-corpo', (X0 - .01, y + .03, zf - s * LD / 2), (.003, .04, LD))
                caixa('Guarda-corpo', (xc - .005, y + .03, zf + s * .012), (LW + .01, .04, .003))
                caixa('Branco', (X0 - .01, y + .051, zf - s * LD / 2), (.006, .003, LD))
                caixa('Branco', (xc - .005, y + .051, zf + s * .012), (LW + .01, .003, .006))
            topo = BASE + PAV * (i + 1)
            sombra_parede(X0, X0 + LW, topo, .028, zfundo, s)
            sombra_parede(zf - s * LD, zf, topo, .028, X0 + LW, -1, eixo='x')
    caixa('Reboco empena', (X0 - .004, BASE + PAV * ANDARES / 2, ZC), (.008, PAV * ANDARES, W - 2 * LD))
    sombra_parede(ZB + LD, ZF - LD, BASE + .03, .03, X0 - .008, -1, eixo='x', de_baixo=True)


def cobertura():
    """Platibanda grafite com face interna em concreto e telhado de fibrocimento em duas águas."""
    e = .014
    xs, xe = X0 - .006, 0.0
    zs, ze = ZB - .006, ZF + .006
    meio_y = TOPO + PLAT / 2
    caixa('Grafite', ((xs + xe) / 2, meio_y, zs + e / 2), (xe - xs, PLAT, e))
    caixa('Grafite', ((xs + xe) / 2, meio_y, ze - e / 2), (xe - xs, PLAT, e))
    caixa('Grafite', (xs + e / 2, meio_y, ZC), (e, PLAT, ze - zs))
    forro = PLAT - .012
    caixa('Concreto', ((xs + xe) / 2, TOPO + forro / 2 + .006, zs + e + .002), (xe - xs, forro, .004))
    caixa('Concreto', ((xs + xe) / 2, TOPO + forro / 2 + .006, ze - e - .002), (xe - xs, forro, .004))
    caixa('Concreto', (xs + e + .002, TOPO + forro / 2 + .006, ZC), (.004, forro, ze - zs - 2 * e))
    caixa('Laje', ((xs + xe) / 2 + .002, TOPO + .004, ZC), (xe - xs - .004, .008, ze - zs - .008))
    beiral, cumeeira = TOPO + .014, TOPO + .046
    xa, xb = xs + e + .004, xe
    for z_borda in (zs + e + .004, ze - e - .004):
        pts = [(xa, beiral, z_borda), (xb, beiral, z_borda), (xb, cumeeira, ZC), (xa, cumeeira, ZC)]
        n = np.cross(np.subtract(pts[1], pts[0]), np.subtract(pts[3], pts[0]))
        quad('Telha', pts, n if n[1] > 0 else -n)
    for x, sx in ((xa, -1), (xb, 1)):
        quad('Concreto', [(x, beiral, zs + e + .004), (x, beiral, ze - e - .004), (x, cumeeira, ZC)], (sx, 0, 0))
    caixa('Concreto', ((xa + xb) / 2, cumeeira + .002, ZC), (xb - xa, .005, .012), .0015)


def metade(giro):
    GIRO[0] = giro
    volume()
    fachada_longa(ZF, 1, FRENTE, 0 if giro > 0 else 2)
    fachada_longa(ZB, -1, FUNDOS, 1 if giro > 0 else 3, entrada=True)
    loggias()
    cobertura()
    GIRO[0] = 1


metade(1)
metade(-1)
# Caixa-d'água e casa de máquinas sobre a circulação.
caixa('Concreto', (0, TOPO + .078, 0), (.2, .076, .12), .002)
caixa('Grafite', (0, TOPO + .119, 0), (.212, .008, .132), .002)
caixa('Concreto', (.05, TOPO + .127, .02), (.03, .008, .03), .001)


# --------------------------------------------------------------------------- entorno
FRENTE_A, FRENTE_B = ZF, -ZB          # fachadas frontais das duas metades (B está recuada)
FUNDO_B = -ZF
ZCURVA = FRENTE_A + .09                # meio-fio do estacionamento
ZFIM = ZCURVA + .35                    # fim do pátio de manobra
XLIM = 1.04
ZTRAS = FUNDO_B - .15
UV_DEGRADE = {  # 'gradiente' tem alfa 1 em v=0; a chave diz para que lado a sombra some
    '+z': [(0, 0), (1, 0), (1, 1), (0, 1)], '-z': [(0, 1), (1, 1), (1, 0), (0, 0)],
    '+x': [(0, 0), (0, 1), (0, 1), (0, 0)], '-x': [(0, 1), (0, 0), (0, 0), (0, 1)],
}


def chao(mat, x0, x1, z0, z1, altura):
    caixa(mat, ((x0 + x1) / 2, BASE + altura / 2 - .004, (z0 + z1) / 2), (x1 - x0, altura + .008, z1 - z0))


def sombra_chao(x0, x1, z0, z1, direcao):
    """Degradê de oclusão no chão junto à base do prédio."""
    y = DECALQUE
    adicionar('Sombra de contato', [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0), UV_DEGRADE[direcao])


def sombra_radial(x, z, rx, rz, mat='Sombra radial'):
    y = DECALQUE + (.0004 if mat != 'Sombra radial' else 0)
    adicionar(mat, [(x - rx, y, z - rz), (x + rx, y, z - rz), (x + rx, y, z + rz), (x - rx, y, z + rz)], (0, 1, 0),
              [(0, 0), (1, 0), (1, 1), (0, 1)])


# Base da maquete e camadas do terreno.
caixa('Base', (0, (BASE - .006) / 2, (ZTRAS + ZFIM + .07) / 2), (2 * XLIM, BASE - .006, ZFIM + .07 - ZTRAS))
chao('Grama', -XLIM, XLIM, ZTRAS, ZFIM + .07, .002)
chao('Piso intertravado', -XLIM + .04, XLIM - .04, ZCURVA, ZFIM, .003)
for giro in (1, -1):
    GIRO[0] = giro
    caixa('Calçada', (-L / 2 - .02, BASE, ZC), (L + .11, .008, W + .09))
GIRO[0] = 1
chao('Calçada', .015, .085, FRENTE_B + .03, ZCURVA, .004)        # acesso do hall ao estacionamento
chao('Calçada', -XLIM + .04, XLIM - .04, ZFIM, ZFIM + .03, .004)   # passeio junto aos postes
caixa('Meio-fio', (0, BASE + .006, ZCURVA), (2 * XLIM - .08, .012, .01))

# Oclusão no chão em volta do bloco.
for giro in (1, -1):
    GIRO[0] = giro
    xs = sorted((T((X0, 0, 0))[0], T((0, 0, 0))[0]))
    for z, desl, direcao in ((ZF, .045, '+z'), (ZB, -.045, '-z')):
        z0, z1 = sorted((T((0, 0, z))[2], T((0, 0, z + desl))[2]))
        sombra_chao(xs[0], xs[1], z0, z1, direcao if giro > 0 else ('-z' if direcao == '+z' else '+z'))
    xe = T((X0, 0, 0))[0]
    zz = sorted((T((0, 0, ZB))[2], T((0, 0, ZF))[2]))
    if giro > 0:
        sombra_chao(xe - .045, xe, zz[0], zz[1], '-x')
    else:
        sombra_chao(xe, xe + .045, zz[0], zz[1], '+x')
GIRO[0] = 1


def cartao_folhagem(mat, posicao, centro_copa, tamanho, escala_normal=(1, 1, 1)):
    direcao = posicao - centro_copa
    if np.linalg.norm(direcao) < 1e-6:
        direcao = np.array((0, 1, 0.))
    direcao = direcao / np.linalg.norm(direcao)
    normal = direcao + np.array([rng.uniform(-.7, .7) for _ in range(3)])
    normal /= np.linalg.norm(normal)
    a = np.cross(normal, (0, 1, 0) if abs(normal[1]) < .95 else (1, 0, 0))
    a /= np.linalg.norm(a)
    b = np.cross(normal, a)
    giro = rng.uniform(0, 2 * pi)
    a, b = a * cos(giro) + b * sin(giro), b * cos(giro) - a * sin(giro)
    h = tamanho / 2
    pts = [posicao - a * h - b * h, posicao + a * h - b * h, posicao + a * h + b * h, posicao - a * h + b * h]
    escala = np.array(escala_normal, float)
    normais = []
    for p in pts:
        v = (p - centro_copa) / escala
        normais.append(v / np.linalg.norm(v) if np.linalg.norm(v) > 1e-6 else np.array((0, 1, 0.)))
    dupla_face(mat, pts, normais, [(0, 1), (1, 1), (1, 0), (0, 0)])


def cerca_viva(x0, x1, z, prof=.026, altura=.03):
    caixa('Arbusto', ((x0 + x1) / 2, BASE + altura / 2, z), (x1 - x0, altura, prof), .006)
    x = x0 + .01
    while x < x1 - .008:
        for _ in range(2):
            c = np.array((x + rng.uniform(-.006, .006), BASE + altura + rng.uniform(-.004, .002), z + rng.uniform(-.01, .01)))
            cartao_folhagem('Folhagem' if rng.random() < .7 else 'Folhagem clara', c, c - np.array((0, .02, 0)), rng.uniform(.022, .03))
        x += .016
    sombra_radial((x0 + x1) / 2, z, (x1 - x0) / 2 + .02, .03)


def arvore(x, z, altura=.2, raio=.07, florida=False, clara=False):
    """Árvore de copa arredondada: tronco, galhos, miolo escuro e cartões de folhagem com alfa."""
    topo_tronco = np.array((x + rng.uniform(-.008, .008), BASE + altura * .62, z + rng.uniform(-.008, .008)))
    tubo('Tronco', (x, BASE, z), topo_tronco, .0055 * altura / .2, .0035 * altura / .2, 7)
    for _ in range(3):
        ang = rng.uniform(0, 2 * pi)
        ponta = topo_tronco + np.array((cos(ang) * raio * .5, raio * .45, sin(ang) * raio * .5))
        tubo('Tronco', topo_tronco - np.array((0, .02, 0)), ponta, .0028, .0012, 5)
    escala = np.array((1, .82, 1))
    centro = np.array((x, BASE + altura - raio * .82, z))
    icosfera('Copa interna', centro, raio * .74, .82, .08)
    for _ in range(int(70 * (raio / .07) ** 2)):
        d = np.array([rng.gauss(0, 1) for _ in range(3)])
        d /= np.linalg.norm(d)
        p = centro + d * raio * rng.uniform(.6, 1.0) * escala
        if florida and rng.random() < .45:
            mat = 'Folhagem florida'
        elif (clara or d[1] > .4) and rng.random() < .6:
            mat = 'Folhagem clara'
        else:
            mat = 'Folhagem'
        cartao_folhagem(mat, p, centro, rng.uniform(.042, .06) * raio / .07, escala)
    sombra_radial(x, z, raio * 1.25, raio * 1.25)


def coqueiro(x, z, altura=.32, inclina=(.03, .01)):
    """Coqueiro: estipe curva e folhas arqueadas com folíolos em textura."""
    pontos = [np.array((x + inclina[0] * t * t, BASE + altura * t, z + inclina[1] * t * t)) for t in np.linspace(0, 1, 8)]
    for k in range(len(pontos) - 1):
        r0 = .0062 - .0018 * k / 7
        tubo('Estipe', pontos[k], pontos[k + 1], r0, r0 - .00026, 8)
    topo = pontos[-1]
    icosfera('Tronco', topo + np.array((0, -.004, 0)), .009, 1.1, .1)
    folhas = 12
    for k in range(folhas):
        az = 2 * pi * k / folhas + rng.uniform(-.18, .18)
        ang = rng.uniform(.35, .85) if k % 2 else rng.uniform(.05, .45)
        comp = rng.uniform(.105, .135)
        horizontal = np.array((cos(az), 0, sin(az)))
        lateral = np.array((-sin(az), 0, cos(az)))
        ponto = topo.copy()
        trilha = [ponto]
        segs = 5
        for _ in range(segs):
            ang -= .3
            ponto = ponto + (horizontal * cos(ang) + np.array((0, sin(ang), 0))) * comp / segs
            trilha.append(ponto)
        for sgm in range(segs):
            a, b = trilha[sgm], trilha[sgm + 1]
            l0, l1 = .026 * (1 - sgm / segs * .55), .026 * (1 - (sgm + 1) / segs * .55)
            u0, u1 = sgm / segs, (sgm + 1) / segs
            for lado, v in ((-1, 0.0), (1, 1.0)):
                caida = np.array((0, -.45, 0))
                pa = a + lateral * lado * l0 + caida * l0
                pb = b + lateral * lado * l1 + caida * l1
                normal = np.cross(b - a, lateral * lado)
                if normal[1] < 0:
                    normal = -normal
                normal = normal / np.linalg.norm(normal) + np.array((0, .8, 0))
                dupla_face('Coqueiro', [a, b, pb, pa], [normal] * 4, [(u0, .5), (u1, .5), (u1, v), (u0, v)])
    sombra_radial(x + inclina[0], z + inclina[1], .1, .1)


ESTILOS_CARRO = {
    'hatch': ([(-2.02, .34), (-2.05, .62), (-1.94, .8), (-1.18, .93), (1.55, .98), (1.97, .94), (2.02, .62), (1.96, .34)],
              [(-1.18, .93), (-.32, 1.43), (1.2, 1.46), (1.6, .98)], 1.25, .31, .88),
    'seda': ([(-2.2, .34), (-2.22, .62), (-2.1, .8), (-1.25, .94), (1.9, .99), (2.18, .93), (2.2, .62), (2.15, .34)],
             [(-1.25, .94), (-.42, 1.43), (.88, 1.45), (1.66, .99)], 1.35, .32, .9),
    'suv': ([(-2.3, .4), (-2.32, .76), (-2.2, .96), (-1.45, 1.06), (2.05, 1.12), (2.28, 1.06), (2.3, .76), (2.25, .4)],
            [(-1.45, 1.06), (-.6, 1.64), (1.84, 1.64), (2.1, 1.12)], 1.42, .37, .95),
}


def carro(x, z, cor):
    """Carro de ré para a câmera (frente voltada para o prédio), com silhueta de hatch, sedã ou SUV."""
    inferior, cabine, eixo, roda, meia = ESTILOS_CARRO[rng.choice(list(ESTILOS_CARRO))]

    def P(px, zz, yy):
        return np.array((x + px * M, BASE + yy * M, z + zz * M))

    def extrusao(perfil, meia_larg, mat_lados, mats_bordas):
        for lado in (-1, 1):
            poligono_estrela(mat_lados, [P(lado * meia_larg, zz, yy) for zz, yy in perfil], (lado, 0, 0))
        centro = np.mean(perfil, 0)
        for k in range(len(perfil)):
            (za, ya), (zb, yb) = perfil[k], perfil[(k + 1) % len(perfil)]
            nz, ny = (yb - ya), -(zb - za)
            if nz * ((za + zb) / 2 - centro[0]) + ny * ((ya + yb) / 2 - centro[1]) < 0:
                nz, ny = -nz, -ny
            adicionar(mats_bordas[k], [P(-meia_larg, za, ya), P(meia_larg, za, ya), P(meia_larg, zb, yb), P(-meia_larg, zb, yb)],
                      (0, ny, nz))

    extrusao(inferior, meia, cor, [cor] * len(inferior))
    extrusao(cabine, meia * .86, cor, ['Vidro carro', cor, 'Vidro carro', cor])
    centro_cab = np.mean(cabine, 0)
    lateral = [(centro_cab[0] + (zz - centro_cab[0]) * .84, centro_cab[1] + (yy - centro_cab[1]) * .78) for zz, yy in cabine]
    for lado in (-1, 1):
        poligono_estrela('Vidro carro', [P(lado * (meia * .86 + .006), zz, yy) for zz, yy in lateral], (lado, 0, 0))
    for dz in (-eixo, eixo):
        for lado in (-1, 1):
            cubo = P(lado * (meia - .1), dz, roda)
            tubo('Pneu', cubo - np.array((lado * .11 * M, 0, 0)), cubo + np.array((lado * .11 * M, 0, 0)), roda * M, roda * M, 12, True)
            tubo('Roda', cubo + np.array((lado * .1 * M, 0, 0)), cubo + np.array((lado * .125 * M, 0, 0)), roda * .62 * M, roda * .6 * M, 10, True)
    traseira = max(zz for zz, _ in inferior)
    frente = min(zz for zz, _ in inferior)
    for lado in (-1, 1):
        caixa('Lanterna', P(lado * (meia - .2), traseira + .01, .86), (.3 * M, .1 * M, .03 * M))
        caixa('Farol', P(lado * (meia - .22), frente - .01, .74), (.28 * M, .09 * M, .03 * M))
    caixa('Placa', P(0, traseira + .012, .56), (.42 * M, .13 * M, .02 * M))
    sombra_radial(x, z, (meia + .3) * M, (traseira + .35) * M)


def poste(x, z):
    """Poste de LED com braço voltado para o estacionamento e o halo de luz no piso."""
    alto = BASE + .2
    tubo('Poste', (x, BASE, z), (x, alto, z), .0026, .0019, 7)
    caixa('Poste', (x, alto, z - .012), (.005, .004, .026))
    caixa('Poste', (x, alto - .002, z - .026), (.014, .006, .02), .0015)
    adicionar('Lâmpada', [(x - .006, alto - .0052, z - .034), (x + .006, alto - .0052, z - .034),
                         (x + .006, alto - .0052, z - .018), (x - .006, alto - .0052, z - .018)], (0, -1, 0))
    sombra_radial(x, z - .07, .12, .12, 'Luz no piso')


# Jardim da frente, cerca viva e acesso.
cerca_viva(X0 + .02, -.03, FRENTE_A + .052)
cerca_viva(.1, L - .03, FRENTE_B + .07)
cerca_viva(.1, L - .03, FRENTE_B + .13)
# Estacionamento com vagas de 90° em frente ao bloco, como no render.
for i in range(19):
    caixa('Faixa amarela', (-.9 + i * .1, BASE + .0035, ZCURVA + .1), (.006, .002, .18))
caixa('Faixa amarela', (0, BASE + .0035, ZCURVA + .27), (2 * XLIM - .16, .002, .005))
vagas = [i for i in range(18) if rng.random() < .62 and abs(-.85 + i * .1 - .05) > .06]
cores = (CARROS * 4)[:len(vagas)]
rng.shuffle(cores)
for i, cor in zip(vagas, cores):
    carro(-.85 + i * .1, ZCURVA + .098 + rng.uniform(-.006, .006), cor)
for x in (-.84, -.28, .28, .84):
    poste(x, ZFIM + .015)
# Muro do condomínio nos fundos.
caixa('Muro', (0, BASE + .04, ZTRAS + .012), (2 * XLIM - .06, .08, .012))
caixa('Branco', (0, BASE + .082, ZTRAS + .012), (2 * XLIM - .05, .004, .018))
cerca_viva(-XLIM + .06, XLIM - .06, ZTRAS + .045, .022, .026)
# Árvores e coqueiros (Maceió).
for x, z, alt, raio, extra in ((-.95, FRENTE_A + .035, .2, .058, {'clara': True}), (.96, .2, .19, .055, {'clara': True}),
                               (-.95, -.2, .26, .075, {}), (.95, -.33, .24, .072, {'florida': True}),
                               (-.42, ZTRAS + .08, .22, .07, {}), (.42, ZTRAS + .08, .23, .072, {'florida': True})):
    arvore(x, z, alt, raio, **extra)
coqueiro(-.97, FRENTE_A - .2, .33, (.03, .015))
coqueiro(.98, -.02, .36, (-.025, .02))
coqueiro(-.05, ZTRAS + .07, .3, (.01, .03))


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
            imagens.append({'bufferView': vista(dados), 'mimeType': mime, 'name': nome})
            texturas.append({'sampler': 0, 'source': len(imagens) - 1})
            indice_textura[nome] = len(texturas) - 1
        return indice_textura[nome]

    for nome, op in ACABAMENTOS.items():
        g = geo.get(nome)
        if not g or not g['p']:
            continue
        cor = op['cor']
        rgb = [linear(int(cor[i:i + 2], 16) / 255) for i in (0, 2, 4)]
        pbr = {'baseColorFactor': [*rgb, op.get('alfa', 1.0)], 'metallicFactor': op.get('metal', 0.0), 'roughnessFactor': op['rug']}
        material = {'name': nome, 'pbrMetallicRoughness': pbr}
        if 'textura' in op:
            pbr['baseColorTexture'] = {'index': textura(op['textura'])}
        if 'brilho' in op:
            material['emissiveTexture'] = {'index': textura(op['brilho'])}
            material['emissiveFactor'] = [1, 1, 1]
        if 'emissao' in op:
            material['emissiveFactor'] = [min(1.0, c * op['emissao']) for c in rgb]
        if 'alfa' in op:
            material['alphaMode'] = 'BLEND'
            material['doubleSided'] = True
        if 'mascara' in op:
            material['alphaMode'] = 'MASK'
            material['alphaCutoff'] = op['mascara']
        materiais.append(material)

        p = np.array(g['p'], np.float32)
        n = np.array(g['n'], np.float32)
        curto = len(p) < 65536
        i = np.array(g['i'], np.uint16 if curto else np.uint32)
        atributos = {
            'POSITION': acessor(p.tobytes(), 34962, 5126, 'VEC3', len(p), {'min': p.min(0).tolist(), 'max': p.max(0).tolist()}),
            'NORMAL': acessor(n.tobytes(), 34962, 5126, 'VEC3', len(n)),
        }
        if 'textura' in op:
            atributos['TEXCOORD_0'] = acessor(np.array(g['uv'], np.float32).tobytes(), 34962, 5126, 'VEC2', len(p))
        if nome in ESCURECER:
            # Oclusão suave: a base do prédio fica um pouco mais escura que a platibanda.
            fator = .84 + .16 * np.clip((p[:, 1] - BASE) / (TOPO - BASE), 0, 1)
            atributos['COLOR_0'] = acessor(np.repeat(fator[:, None], 3, 1).astype(np.float32).tobytes(), 34962, 5126, 'VEC3', len(p))
        primitivas.append({'attributes': atributos,
                           'indices': acessor(i.tobytes(), 34963, 5123 if curto else 5125, 'SCALAR', len(i)),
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
    texto = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode()
    texto += b' ' * (-len(texto) % 4)
    total = 12 + 8 + len(texto) + 8 + len(binario)
    with open(destino, 'wb') as saida:
        saida.write(struct.pack('<III', 0x46546C67, 2, total))
        saida.write(struct.pack('<II', len(texto), 0x4E4F534A) + texto)
        saida.write(struct.pack('<II', len(binario), 0x004E4942) + bytes(binario))
    triangulos = sum(len(g['i']) for g in geo.values()) // 3
    peso_img = sum(len(d) for d, _ in IMAGENS.values())
    print(f'{destino.name} · {total / 1024:.0f} KB (texturas {peso_img / 1024:.0f} KB) · {triangulos} triângulos')


exportar(DESTINO)
