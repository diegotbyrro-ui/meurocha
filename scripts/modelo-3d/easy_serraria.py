"""Gera a maquete do Easy Serraria a partir das referências públicas da Rocha.

blender -b -t 2 --python scripts/modelo-3d/easy_serraria.py
Dimensões relativas para visualização no portal, sem escala de projeto.
"""
from collections import defaultdict
from pathlib import Path
import bpy


CORES = {
    'Concreto': 'a5aeb7',
    'Concreto claro': 'c2c7cb',
    'Azul médio': '457ba5',
    'Azul marinho': '17344f',
    'Cobertura': '758997',
    'Perfil das esquadrias': '263848',
    'Vidro frio': '436782',
    'Vidro neutro': '758898',
    'Vidro iluminado': 'd7a776',
    'Vidro quente': 'e6c298',
    'Lajes': 'beb09e',
    'Calçada': '7b8189',
    'Jardineiras': '596c60',
}
vertices = defaultdict(list)
faces = defaultdict(list)


def caixa(material, centro, dimensoes):
    """Agrupa volumes por material para exportar poucos objetos e materiais."""
    x, y, z = centro
    dx, dy, dz = (valor / 2 for valor in dimensoes)
    pontos = [
        (x-dx, y-dy, z-dz), (x+dx, y-dy, z-dz), (x+dx, y+dy, z-dz), (x-dx, y+dy, z-dz),
        (x-dx, y-dy, z+dz), (x+dx, y-dy, z+dz), (x+dx, y+dy, z+dz), (x-dx, y+dy, z+dz),
    ]
    base = len(vertices[material])
    vertices[material].extend(pontos)
    for lado in [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        faces[material].append(tuple(base + i for i in lado))


def esquadria(x, y, z, largura, altura, vidro, fachada=True):
    for cor, espessura, vao, alto in [
        ('Perfil das esquadrias', 0.005, largura + 0.004, altura + 0.004),
        (vidro, 0.006, largura, altura),
        ('Perfil das esquadrias', 0.008, 0.002, altura),
    ]:
        dimensoes = (vao, espessura, alto) if fachada else (espessura, vao, alto)
        caixa(cor, (x, y, z), dimensoes)


def torre(profundidade, variante):
    largura, profund, altura, base = 1.1, 0.29, 1.0, 0.04
    topo = base + altura
    caixa('Concreto', (0, profundidade, base + altura / 2), (largura, profund, altura))
    caixa('Cobertura', (0, profundidade, topo), (largura, profund, 0.015))
    caixa('Cobertura', (0, profundidade, topo + 0.065), (0.32, 0.17, 0.13))
    caixa('Concreto claro', (-0.29, profundidade - 0.069, topo + 0.009), (0.41, 0.132, 0.028))
    caixa('Azul marinho', (0.29, profundidade - 0.069, topo + 0.009), (0.41, 0.132, 0.028))
    vidros = ['Vidro frio', 'Vidro neutro', 'Vidro iluminado', 'Vidro quente', 'Vidro iluminado']

    for sentido in (-1, 1):
        parede = profundidade + sentido * profund / 2
        caixa('Azul marinho', (0, parede - 0.012 * sentido, topo + 0.048), (0.435, 0.037, 0.126))
        caixa('Concreto claro', (0, parede + 0.01 * sentido, topo + 0.06), (0.132, 0.009, 0.112))
        caixa('Azul médio', (0, parede + 0.009 * sentido, topo - 0.008), (0.285, 0.018, 0.043))
        for x in (-0.18, 0.18):
            caixa('Concreto claro', (x, parede + 0.006 * sentido, base + 0.50), (0.058, 0.018, 1.01))
            caixa('Azul marinho', (x, parede + 0.016 * sentido, 0.495), (0.065, 0.009, 0.245))
        for x in (-0.531, -0.46, 0.46, 0.531):
            caixa('Azul médio', (x, parede + 0.004 * sentido, 0.58), (0.022, 0.009, 0.7 if abs(x) > 0.5 else 0.25))
        for nivel in (0.27, 0.33, 0.55, 0.64, 0.90):
            for x in (-0.378, 0.378):
                faixa = 0.34 if nivel != 0.55 else 0.19
                caixa('Azul médio', (x, parede + 0.006 * sentido, nivel), (faixa, 0.012, 0.025))
        for andar in range(12):
            z = 0.102 + 0.079 * andar
            for coluna, x in enumerate((-0.505, -0.424, -0.372, -0.306, -0.251, -0.18, -0.125, 0.028,
                                         0.125, 0.18, 0.251, 0.306, 0.372, 0.424, 0.505)):
                vidro = vidros[(andar * 7 + coluna * 3 + sentido + variante) % len(vidros)]
                esquadria(x, parede + 0.013 * sentido, z, 0.035 if coluna % 3 == 1 else 0.027,
                          0.043 if coluna % 3 == 1 else 0.033, vidro)
            if andar:
                for x in (-0.095, 0.095):
                    caixa('Lajes', (x, parede + 0.019 * sentido, z - 0.023), (0.092, 0.04, 0.006))
                    caixa('Vidro frio', (x, parede + 0.035 * sentido, z - 0.013), (0.086, 0.003, 0.015))
        caixa('Azul marinho', (0.11, parede + 0.013 * sentido, 0.075), (0.18, 0.031, 0.085))
        caixa('Vidro neutro', (0.11, parede + 0.032 * sentido, 0.074), (0.095, 0.01, 0.062))

    for sentido in (-1, 1):
        x = sentido * largura / 2
        caixa('Azul médio', (x + 0.002 * sentido, profundidade - 0.067, 0.537), (0.009, 0.115, 0.985))
        caixa('Concreto claro', (x + 0.007 * sentido, profundidade + 0.10, 0.552), (0.019, 0.06, 1.035))
        for andar in range(12):
            z = 0.102 + 0.079 * andar
            for coluna, y in enumerate((-0.078, 0.04)):
                esquadria(x + 0.009 * sentido, profundidade + y, z, 0.029, 0.037,
                          vidros[(andar * 3 + coluna + variante) % len(vidros)], fachada=False)
            if andar:
                caixa('Lajes', (x + 0.021 * sentido, profundidade - 0.068, z - 0.022), (0.048, 0.083, 0.006))
                caixa('Vidro frio', (x + 0.043 * sentido, profundidade - 0.068, z - 0.013), (0.003, 0.077, 0.014))


def linear(canal):
    return canal / 12.92 if canal <= 0.04045 else ((canal + 0.055) / 1.055) ** 2.4


def material(nome, cor):
    rgb = tuple(linear(int(cor[i:i+2], 16) / 255) for i in (0, 2, 4))
    resultado = bpy.data.materials.new(nome)
    resultado.use_nodes = True
    shader = resultado.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb, 1.0)
    shader.inputs['Roughness'].default_value = 0.38 if nome.startswith('Vidro') else 0.82
    if nome in {'Vidro iluminado', 'Vidro quente'}:
        shader.inputs['Emission Color'].default_value = (*rgb, 1.0)
        shader.inputs['Emission Strength'].default_value = 0.18
    return resultado


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
caixa('Calçada', (0, 0, 0.02), (1.24, 0.94, 0.04))
for y in (-0.43, 0.43):
    caixa('Jardineiras', (0, y, 0.044), (1.13, 0.037, 0.01))
torre(-0.236, 0)
torre(0.236, 1)
for nome, coords in vertices.items():
    malha = bpy.data.meshes.new(nome)
    malha.from_pydata(coords, [], faces[nome])
    malha.update()
    objeto = bpy.data.objects.new(nome, malha)
    bpy.context.collection.objects.link(objeto)
    objeto.data.materials.append(material(nome, CORES[nome]))

destino = Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/easy-serraria.glb'
bpy.ops.export_scene.gltf(filepath=str(destino), export_format='GLB', export_yup=True)
