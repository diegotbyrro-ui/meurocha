"""Volumes de lazer e variações de iluminação no GLB da apresentação do Easy Rota do Mar."""

from collections import defaultdict
import json
import math
from pathlib import Path
import struct

PASTA = Path(__file__).resolve().parents[2] / 'public/experiencia/easy-rota-do-mar/entorno3d'
MODELO = PASTA / 'easy-rota-maquete-r73.glb'
PERIODOS = {
    'manha': (1.0, 0.95, 0.83),
    'tarde': (1.0, 1.0, 1.0),
    'entardecer': (0.93, 0.62, 0.38),
    'noite': (0.30, 0.37, 0.56),
}
MATERIAIS = {
    'Borda de piscina': ((0.9, 0.82, 0.66), None, None),
    'Água': ((0.025, 0.49, 0.64), (0.01, 0.13, 0.18), (0.018, 0.27, 0.34)),
    'Troncos': ((0.30, 0.17, 0.07), None, None),
    'Folhagem ao sol': ((0.20, 0.39, 0.09), None, None),
    'Folhagem à sombra': ((0.09, 0.26, 0.07), None, None),
    'Madeira do playground': ((0.63, 0.24, 0.09), None, None),
    'Brinquedo azul': ((0.04, 0.39, 0.75), None, None),
    'Brinquedo amarelo': ((0.95, 0.52, 0.04), None, None),
    'Luz do jardim': ((0.92, 0.72, 0.38), (0.46, 0.25, 0.08), (0.92, 0.67, 0.32)),
}


def ler_gltf(dados):
    tamanho, tipo = struct.unpack_from('<I4s', dados, 12)
    if dados[:8] != b'glTF\x02\x00\x00\x00' or tipo != b'JSON':
        raise ValueError('Arquivo de origem não é um GLB 2.0')
    return json.loads(dados[20:20 + tamanho]), bytearray(dados[28 + tamanho:])


def posicoes_lazer():
    vertices = defaultdict(list)
    # Coordenadas em pixels na textura oficial da implantação (1024 × 1024).
    # Base a partir dos eixos UV do lote no GLB r73.
    def ponto(x, altura, z):
        u, v = x / 1024, z / 1024
        return (-43.45108 + 73.4*u + 9.54*v, altura, -26.60202 - 6.0*u + 104.83*v)

    def face(material, pts):
        a, b, c = pts[:3]
        u, v = ([p[i] - a[i] for i in range(3)] for p in (b, c))
        normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
        modulo = math.hypot(*normal)
        normal = tuple(n / modulo for n in normal)
        for i in range(1, len(pts) - 1):
            vertices[material].extend((p, normal) for p in (a, pts[i], pts[i+1]))

    def bloco(material, x1, z1, x2, z2, base, topo):
        pts = [ponto(x, h, z) for h in (base, topo) for x, z in ((x1,z1),(x2,z1),(x2,z2),(x1,z2))]
        for indices in ((4,7,6,5),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            face(material, [pts[i] for i in indices])

    def elipsoide(material, x, z, centro, raio_x, raio_z, raio_h):
        segmentos = 10
        def anel(altura, raio):
            return [ponto(x + math.cos(a)*raio_x*raio, altura, z + math.sin(a)*raio_z*raio)
                    for a in (i * 2 * math.pi / segmentos for i in range(segmentos))]
        inferior, medio, superior = [anel(centro + raio_h*h, r) for h, r in ((-.6,.66),(0,1),(.6,.68))]
        for i in range(segmentos):
            j = (i+1) % segmentos
            face(material, [inferior[i],medio[i],medio[j],inferior[j]])
            face(material, [medio[i],superior[i],superior[j],medio[j]])
            face(material, [superior[i],ponto(x,centro+raio_h,z),superior[j]])
            face(material, [inferior[j],ponto(x,centro-raio_h,z),inferior[i]])

    for x1, z1, x2, z2 in ((9,661,70,746),(3,786,74,835)):
        largura = 3.3
        for xa, za, xb, zb in ((x1-largura,z1-largura,x2+largura,z1),
                                (x1-largura,z2,x2+largura,z2+largura),
                                (x1-largura,z1,x1,z2),(x2,z1,x2+largura,z2)):
            bloco('Borda de piscina', xa, za, xb, zb, .25, .57)
        bloco('Água', x1, z1, x2, z2, .26, .43)

    arvores = [(47,606,2.5),(207,500,2.1),(290,48,1.5),(843,67,1.5),(922,70,2.3),
               (928,135,1.8),(906,193,1.65),(894,446,1.8),(537,218,1.6),(605,228,1.65),
               (521,325,1.6),(596,319,1.6),(506,403,1.65),(578,403,1.75)]
    for indice, (x, z, altura) in enumerate(arvores):
        bloco('Troncos', x-1.4, z-1.3, x+1.4, z+1.3, .25, altura+.45)
        elipsoide('Folhagem ao sol', x, z, altura+.8, 18, 15, 1.45)
        elipsoide('Folhagem à sombra', x + (4 if indice % 2 else -5), z+5, altura+.48, 14, 13, 1.0)

    bloco('Madeira do playground', 588, 126, 609, 145, .25, 1.5)
    bloco('Brinquedo amarelo', 602, 116, 611, 135, 1.08, 1.3)
    elipsoide('Brinquedo azul', 875, 497, .91, 12, 6, .48)
    elipsoide('Brinquedo amarelo', 888, 502, .74, 7, 7, .38)
    for x, z in [(32,641),(37,763),(35,856),(556,282),(549,365),(535,439),(858,471)]:
        bloco('Troncos', x-1, z-1, x+1, z+1, .25, .85)
        bloco('Luz do jardim', x-1.65, z-1.45, x+1.65, z+1.45, .85, 1.04)
    return vertices


def adicionar_lazer(cena, binario):
    for nome, vertices in posicoes_lazer().items():
        cor, _, _ = MATERIAIS[nome]
        material = len(cena['materials'])
        cena['materials'].append({
            'name': nome, 'doubleSided': True,
            'pbrMetallicRoughness': {'baseColorFactor': [*cor, 1], 'metallicFactor': 0, 'roughnessFactor': .65},
        })
        atributos = {}
        for atributo, valores in zip(('POSITION', 'NORMAL'), zip(*vertices)):
            offset = len(binario)
            binario.extend(struct.pack(f'<{len(valores)*3}f', *(v for item in valores for v in item)))
            visao = len(cena['bufferViews'])
            cena['bufferViews'].append({'buffer':0, 'byteOffset':offset, 'byteLength':len(binario)-offset, 'target':34962})
            atributos[atributo] = len(cena['accessors'])
            colunas = tuple(zip(*valores))
            cena['accessors'].append({'bufferView':visao, 'componentType':5126, 'count':len(valores),
                                      'type':'VEC3', 'min':list(map(min,colunas)), 'max':list(map(max,colunas))})
        cena['meshes'][0]['primitives'].append({'attributes':atributos, 'material':material, 'mode':4})
    cena['buffers'][0]['byteLength'] = len(binario)


def gerar(periodo, cor, dados):
    cena, binario = ler_gltf(dados)
    adicionar_lazer(cena, binario)
    for material in cena['materials']:
        pbr = material['pbrMetallicRoughness']
        rgb = pbr.get('baseColorFactor', [1, 1, 1, 1])
        pbr['baseColorFactor'] = [round(rgb[i] * cor[i], 6) for i in range(3)] + [rgb[3]]
        _, entardecer, noite = MATERIAIS.get(material['name'], (None, None, None))
        emissao = noite if periodo == 'noite' else entardecer if periodo == 'entardecer' else None
        if emissao:
            material['emissiveFactor'] = list(emissao)
    descricao = json.dumps(cena, separators=(',', ':')).encode()
    descricao += b' ' * (-len(descricao) % 4)
    arquivo = struct.pack('<4sII', b'glTF', 2, 28 + len(descricao) + len(binario))
    arquivo += struct.pack('<I4s', len(descricao), b'JSON') + descricao
    arquivo += struct.pack('<I4s', len(binario), b'BIN\x00') + binario
    (PASTA / f'easy-rota-projeto-{periodo}.glb').write_bytes(arquivo)


if __name__ == '__main__':
    origem = MODELO.read_bytes()
    for hora, tonalidade in PERIODOS.items():
        gerar(hora, tonalidade, origem)
