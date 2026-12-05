"""Gera a maquete ilustrativa de um bloco do Eco Vittá a partir da perspectiva da fachada.

python3 scripts/modelo-3d/eco_vitta.py

Não precisa de Blender: o GLB é escrito direto (Python 3 + numpy).
Térreo + 4 pavimentos, duas alas desencontradas ligadas pela circulação,
moldura grafite em "L", pilastras brancas e varandas nas laterais.
Medidas relativas ao card do portal, sem escala de projeto. Frente do bloco em +z.
"""
from collections import defaultdict
from pathlib import Path
import json
import struct

import numpy as np

# Cor sRGB, rugosidade, brilho próprio.
ACABAMENTOS = {
    'Reboco lilás': ('b3adb9', .86, 0),
    'Reboco claro': ('d6d2db', .86, 0),
    'Pilastra branca': ('ecebef', .8, 0),
    'Grafite': ('4a4c52', .74, 0),
    'Cobertura': ('9b9da3', .9, 0),
    'Esquadria': ('f2f2f4', .5, 0),
    'Vidro frio': ('5f7388', .2, 0),
    'Vidro escuro': ('34414f', .2, 0),
    'Vidro aceso': ('f0cf96', .45, .55),
    'Vidro quente': ('e8b878', .45, .35),
    'Guarda-corpo': ('a9c2cf', .18, 0),
    'Laje': ('e4e2e6', .82, 0),
    'Calçada': ('8d9096', .93, 0),
    'Faixa': ('d8c27a', .8, 0),
    'Grama': ('5b7247', .98, 0),
    'Cerca viva': ('3f5a34', .95, 0),
    'Folha': ('4f6b3a', .9, 0),
    'Tronco': ('6a5643', .9, 0),
}
VIDROS = ['Vidro aceso', 'Vidro frio', 'Vidro quente', 'Vidro aceso', 'Vidro frio', 'Vidro aceso', 'Vidro escuro', 'Vidro quente']

posicoes = defaultdict(list)
normais = defaultdict(list)
indices = defaultdict(list)

PAV = 0.112      # altura do pavimento
BASE = 0.03      # topo da calçada
ANDARES = 5      # térreo + 4
TOPO = BASE + PAV * ANDARES
PLATIBANDA = 0.05


def caixa(mat, centro, dim):
    """Caixa alinhada aos eixos com normais por face (sombreamento chapado)."""
    c = np.array(centro, float)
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
            # Garante a ordem anti-horária vista de fora.
            if np.dot(np.cross(cantos[1] - cantos[0], cantos[2] - cantos[0]), n) < 0:
                cantos = cantos[::-1]
            base = len(posicoes[mat])
            posicoes[mat].extend(cantos)
            normais[mat].extend([n] * 4)
            indices[mat].extend([base, base + 1, base + 2, base, base + 2, base + 3])


def janela(x, y, z, larg, alt, vidro, sentido, eixo='z', peitoril=False):
    """Esquadria branca com vidro rebaixado. sentido = +1/-1 indica a face para onde olha."""
    def pos(dx, prof):
        return (x + dx, y, z + prof * sentido) if eixo == 'z' else (x + prof * sentido, y, z + dx)

    def dim(l, a, e):
        return (l, a, e) if eixo == 'z' else (e, a, l)

    caixa('Esquadria', pos(0, 0.002), dim(larg + 0.008, alt + 0.008, 0.006))
    caixa(vidro, pos(0, 0.004), dim(larg, alt, 0.004))
    caixa('Esquadria', pos(0, 0.0065), dim(0.003, alt, 0.002))
    if peitoril:  # janela de piso com guarda-corpo branco
        caixa('Esquadria', pos(0, 0.0075), dim(larg + 0.004, alt * 0.32, 0.003))
        caixa('Esquadria', (pos(0, 0.0075)[0], y - alt / 2 + alt * 0.33, pos(0, 0.0075)[2]), dim(larg + 0.012, 0.004, 0.012))


def fachada(x0, x1, zf, sentido, colunas, variante, pilastra_direita=True):
    """Fachada longa de uma ala: painéis claros atrás das janelas, faixa grafite e pilastra."""
    largura = x1 - x0
    passo = largura / len(colunas)
    for i, tipo in enumerate(colunas):
        cx = x0 + passo * (i + .5)
        if tipo == 'claro':
            caixa('Reboco claro', (cx, BASE + PAV * ANDARES / 2, zf + 0.003 * sentido), (passo * .78, PAV * ANDARES, 0.006))
        for andar in range(ANDARES):
            y = BASE + PAV * andar + PAV * .52
            vidro = VIDROS[(andar * 3 + i * 5 + variante) % len(VIDROS)]
            if tipo == 'claro':
                janela(cx, y, zf + 0.006 * sentido, passo * .46, PAV * .52, vidro, sentido, peitoril=(i + andar + variante) % 3 == 0)
            else:
                janela(cx, y, zf, passo * .4, PAV * .42, vidro, sentido)
    # Frisos horizontais discretos entre pavimentos.
    for andar in range(1, ANDARES):
        caixa('Reboco claro', ((x0 + x1) / 2, BASE + PAV * andar, zf + 0.0015 * sentido), (largura, 0.004, 0.003))


def ala(x0, x1, z0, z1, variante, colunas, lado_varanda):
    """Volume de uma ala com moldura em L, pilastra branca, varandas laterais e fachadas."""
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    caixa('Reboco lilás', (cx, BASE + PAV * ANDARES / 2, cz), (x1 - x0, PAV * ANDARES, z1 - z0))
    # Platibanda grafite e laje de cobertura.
    caixa('Grafite', (cx, TOPO + PLATIBANDA / 2, cz), (x1 - x0 + 0.012, PLATIBANDA, z1 - z0 + 0.012))
    caixa('Cobertura', (cx, TOPO + PLATIBANDA - 0.008, cz), (x1 - x0 - 0.02, 0.006, z1 - z0 - 0.02))
    # Faixa vertical grafite na quina que forma o "L".
    xq = x0 if lado_varanda < 0 else x1
    for zf, s in ((z1, 1), (z0, -1)):
        caixa('Grafite', (xq - lado_varanda * 0.03, BASE + (PAV * ANDARES + PLATIBANDA) / 2, zf + 0.004 * s),
              (0.062, PAV * ANDARES + PLATIBANDA, 0.016))
        inicio, fim = (x0 + 0.07, x1 - 0.095) if lado_varanda < 0 else (x0 + 0.095, x1 - 0.07)
        fachada(inicio, fim, zf, s, colunas, variante + (0 if s > 0 else 2))
    # Pilastra branca saliente no lado da circulação, um pouco mais alta.
    xp = x1 - 0.045 if lado_varanda < 0 else x0 + 0.045
    for zf, s in ((z1, 1), (z0, -1)):
        caixa('Pilastra branca', (xp, BASE + (PAV * ANDARES + PLATIBANDA + 0.02) / 2, zf + 0.012 * s),
              (0.09, PAV * ANDARES + PLATIBANDA + 0.02, 0.03))
        for andar in range(ANDARES):
            janela(xp, BASE + PAV * andar + PAV * .52, zf + 0.027 * s, 0.032, PAV * .4,
                   VIDROS[(andar + variante * 2) % len(VIDROS)], s)
    # Varandas empilhadas na lateral externa (lajes brancas e guarda-corpo de vidro).
    xl = x0 if lado_varanda < 0 else x1
    prof = z1 - z0
    for andar in range(ANDARES):
        y = BASE + PAV * andar
        for zc in (cz - prof * .25, cz + prof * .25):
            caixa('Laje', (xl + lado_varanda * 0.028, y + 0.006, zc), (0.056, 0.012, prof * .42))
            caixa('Guarda-corpo', (xl + lado_varanda * 0.054, y + 0.034, zc), (0.004, 0.044, prof * .42))
            caixa('Esquadria', (xl + lado_varanda * 0.054, y + 0.057, zc), (0.007, 0.004, prof * .42))
            janela(xl, y + PAV * .52, zc, prof * .2, PAV * .6, VIDROS[(andar * 2 + variante) % len(VIDROS)],
                   lado_varanda, eixo='x')
    caixa('Laje', (xl + lado_varanda * 0.028, TOPO + 0.006, cz), (0.056, 0.012, prof * .95))


# Ala esquerda (à frente) e ala direita (recuada), como na perspectiva da fachada.
ala(-0.80, -0.07, -0.16, 0.16, 0, ['lilas', 'claro', 'lilas', 'claro', 'lilas', 'claro'], -1)
ala(0.11, 0.80, -0.25, 0.07, 1, ['claro', 'lilas', 'claro', 'lilas', 'claro', 'lilas'], 1)

# Circulação central recuada com varandas na frente e nos fundos.
caixa('Reboco lilás', (0.02, BASE + PAV * ANDARES / 2, -0.045), (0.18, PAV * ANDARES, 0.17))
caixa('Grafite', (0.02, TOPO + PLATIBANDA / 2 - 0.01, -0.045), (0.19, PLATIBANDA - 0.02, 0.18))
caixa('Cobertura', (0.02, TOPO + 0.05, -0.06), (0.09, 0.06, 0.07))  # caixa-d'água
for zf, s in ((0.04, 1), (-0.13, -1)):
    for andar in range(ANDARES):
        y = BASE + PAV * andar
        if andar:
            caixa('Laje', (0.02, y + 0.006, zf + 0.022 * s), (0.17, 0.012, 0.044))
            caixa('Guarda-corpo', (0.02, y + 0.034, zf + 0.043 * s), (0.17, 0.044, 0.004))
            caixa('Esquadria', (0.02, y + 0.057, zf + 0.043 * s), (0.17, 0.004, 0.007))
        janela(0.02, y + PAV * .5, zf, 0.06, PAV * .62, VIDROS[(andar * 4 + (s > 0)) % len(VIDROS)], s)
# Portaria no térreo da circulação.
caixa('Grafite', (0.02, BASE + 0.075, 0.048), (0.12, 0.012, 0.03))

# Terreno: calçada, faixas de vaga, grama e cerca viva.
caixa('Calçada', (0, BASE / 2, 0), (1.84, BASE, 0.84))
caixa('Grama', (0, BASE + 0.002, -0.345), (1.76, 0.004, 0.1))
for x in np.linspace(-0.8, 0.8, 9):
    caixa('Faixa', (x, BASE + 0.001, 0.34), (0.006, 0.002, 0.1))
for x0, x1, z in ((-0.8, -0.1, 0.2), (0.12, 0.8, 0.11)):
    caixa('Cerca viva', ((x0 + x1) / 2, BASE + 0.016, z), (x1 - x0, 0.032, 0.028))
for x, z, escala in ((-0.87, 0.3, 1), (0.86, 0.22, .9), (-0.86, -0.33, .85), (0.87, -0.34, 1)):
    caixa('Tronco', (x, BASE + 0.045 * escala, z), (0.012, 0.09 * escala, 0.012))
    caixa('Folha', (x, BASE + 0.12 * escala, z), (0.085 * escala, 0.08 * escala, 0.085 * escala))
    caixa('Folha', (x, BASE + 0.17 * escala, z), (0.055 * escala, 0.05 * escala, 0.055 * escala))


def linear(canal):
    return canal / 12.92 if canal <= 0.04045 else ((canal + 0.055) / 1.055) ** 2.4


def exportar(destino):
    binario = bytearray()
    vistas, acessores, materiais, primitivas = [], [], [], []

    def anexar(dados, alvo, componente, tipo, contagem, extra=None):
        while len(binario) % 4:
            binario.append(0)
        vistas.append({'buffer': 0, 'byteOffset': len(binario), 'byteLength': len(dados), 'target': alvo})
        binario.extend(dados)
        acessor = {'bufferView': len(vistas) - 1, 'componentType': componente, 'count': contagem, 'type': tipo}
        acessor.update(extra or {})
        acessores.append(acessor)
        return len(acessores) - 1

    for nome, (cor, rugosidade, brilho) in ACABAMENTOS.items():
        if not posicoes[nome]:
            continue
        rgb = [linear(int(cor[i:i + 2], 16) / 255) for i in (0, 2, 4)]
        material = {'name': nome, 'pbrMetallicRoughness': {
            'baseColorFactor': [*rgb, 1.0], 'metallicFactor': 0.0, 'roughnessFactor': rugosidade}}
        if brilho:
            material['emissiveFactor'] = [c * brilho for c in rgb]
        materiais.append(material)
        p = np.array(posicoes[nome], np.float32)
        n = np.array(normais[nome], np.float32)
        i = np.array(indices[nome], np.uint32)
        ap = anexar(p.tobytes(), 34962, 5126, 'VEC3', len(p), {'min': p.min(0).tolist(), 'max': p.max(0).tolist()})
        an = anexar(n.tobytes(), 34962, 5126, 'VEC3', len(n))
        ai = anexar(i.tobytes(), 34963, 5125, 'SCALAR', len(i))
        primitivas.append({'attributes': {'POSITION': ap, 'NORMAL': an}, 'indices': ai, 'material': len(materiais) - 1})

    while len(binario) % 4:
        binario.append(0)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'scripts/modelo-3d/eco_vitta.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'name': 'Eco Vittá', 'mesh': 0}],
        'meshes': [{'name': 'Bloco', 'primitives': primitivas}],
        'materials': materiais, 'accessors': acessores, 'bufferViews': vistas,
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
