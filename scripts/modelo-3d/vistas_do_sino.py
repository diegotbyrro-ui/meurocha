"""Maquete ilustrativa de uma Casa Garden do Vistas do Sino.
Execute com: blender -b -t 2 --python scripts/modelo-3d/vistas_do_sino.py
"""
from collections import defaultdict
from pathlib import Path
from math import cos, sin, tau
import bpy


CORES = {
    'Areia': 'dbc7a9', 'Pedra': 'ad8b63', 'Pedra clara': 'c9a781',
    'Terracota': 'a95435', 'Telha clara': 'be6944', 'Madeira': '825737',
    'Metal': '34302a', 'Vidro': '385659', 'Vidro iluminado': 'dbae6b',
    'Gramado': '6c7950', 'Folhas': '45603c', 'Folhas claras': '829452',
    'Deck': 'ad7e52', 'Borda da piscina': '70978e', 'Água': '329797',
    'Piso': 'b0a08a', 'Base': '7d6656',
}
vertices = defaultdict(list)
faces = defaultdict(list)


def malha(material, pontos, poligonos):
    base = len(vertices[material])
    vertices[material].extend(pontos)
    faces[material].extend(tuple(base + i for i in face) for face in poligonos)


def caixa(material, x, y, z, sx, sy, sz):
    dx, dy, dz = sx / 2, sy / 2, sz / 2
    malha(material, [
        (x-dx,y-dy,z-dz), (x+dx,y-dy,z-dz), (x+dx,y+dy,z-dz), (x-dx,y+dy,z-dz),
        (x-dx,y-dy,z+dz), (x+dx,y-dy,z+dz), (x+dx,y+dy,z+dz), (x-dx,y+dy,z+dz),
    ], [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)])


def folhagem(x, y, z, sx, sy, sz, clara=False):
    malha('Folhas claras' if clara else 'Folhas', [
        (x+sx,y,z), (x,y+sy,z), (x-sx,y,z), (x,y-sy,z), (x,y,z+sz), (x,y,z-sz),
    ], [(0,1,4), (1,2,4), (2,3,4), (3,0,4), (1,0,5), (2,1,5), (3,2,5), (0,3,5)])


def janela(x, y, z, largura, altura):
    vidro = 'Vidro iluminado' if z > .43 else 'Vidro'
    caixa('Metal', x, y, z, largura+.018, .012, altura+.017)
    caixa(vidro, x, y, z, largura, .015, altura)
    caixa('Metal', x, y, z, .010, .019, altura)
    caixa('Metal', x, y, z-altura*.15, largura, .019, .008)


def pergola(x, y, z, largura, profundidade):
    for lado in (-1, 1):
        caixa('Madeira', x+lado*(largura/2-.02), y, z, .025, profundidade, .026)
        caixa('Madeira', x+lado*(largura/2-.02), y+profundidade/2-.025, (z+.06)/2, .027, .027, z-.06)
    for i in range(10):
        a = x-largura/2+.019+i*(largura-.038)/9
        caixa('Madeira', a, y, z+.017, .012, profundidade+.018, .013)
        folhagem(a, y+profundidade/2-.012, z+.009, .038, .051, .05 if i % 3 else .08, i % 3 == 0)


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
caixa('Base', 0, .08, .026, 1.32, 1.55, .052)
caixa('Gramado', 0, .08, .056, 1.29, 1.52, .010)
caixa('Piso', -.28, -.49, .063, .56, .36, .007)
caixa('Areia', 0, -.08, .38, .90, .65, .635)
caixa('Pedra', -.385, -.07, .395, .17, .72, .67)
caixa('Pedra clara', .362, -.07, .395, .19, .70, .67)
caixa('Areia', .05, .16, .708, .72, .16, .07)
caixa('Pedra clara', -.34, .135, .74, .12, .19, .13)
# Telhado de duas águas. As fileiras dão leitura de telha na escala da miniatura.
for sinal in (-1, 1):
    y = -.145
    beiral = y+sinal*.282
    malha('Terracota', [(-.495,y,.815), (.495,y,.815), (.495,beiral,.696), (-.495,beiral,.696)],
          [(0,1,2,3) if sinal > 0 else (3,2,1,0)])
    for linha in range(9):
        f = (linha+.5)/9
        for coluna in range(17):
            x = -.475 + coluna*.059
            caixa('Telha clara' if (linha+coluna)%4 else 'Terracota',
                  x, y+sinal*.282*f, .815-.119*f, .039, .026, .009)
    caixa('Madeira', 0, beiral, .696, 1, .019, .019)
for x in (-.495, .495):
    malha('Terracota', [(x,-.427,.695),(x,.137,.695),(x,-.145,.815)], [(0,1,2) if x > 0 else (2,1,0)])

for x in (-.25, .242):
    janela(x, -.407, .52, .155, .183)
    janela(x, .248, .52, .158, .177)
janela(-.21, -.407, .23, .162, .21)
janela(.15, -.407, .228, .128, .27)
janela(.07, .248, .216, .405, .254)
caixa('Deck', .08, .325, .071, .71, .23, .026)
pergola(.08, .322, .357, .67, .183)
pergola(.08, .265, .672, .78, .11)
caixa('Pedra clara', .36, .351, .235, .12, .25, .35)
# Piscina privativa no jardim, com borda e superfície da água rebaixada.
caixa('Água', .15, .589, .095, .55, .266, .017)
for y in (.44, .74):
    caixa('Borda da piscina', .15, y, .102, .61, .038, .073)
for x in (-.137, .437):
    caixa('Borda da piscina', x, .59, .102, .034, .29, .073)
for i in range(13):
    caixa('Água', -.10+i*.041, .58+(i%3-1)*.035, .104, .022, .006, .001)
# Ripado, canteiros e palmeira do jardim.
for lado in (-1, 1):
    for i in range(20):
        caixa('Madeira', lado*.592, .26+i*.028, .149, .017, .016, .179)
for i in range(14):
    folhagem(-.48, .23+i*.039, .098, .048, .039, .05, i%3 == 0)
    folhagem(.52, .24+i*.036, .097, .039, .037, .047, i%4 == 0)
caixa('Madeira', -.42, .55, .255, .027, .027, .39)
for i in range(8):
    a = i*tau/8
    folhagem(-.42+.09*cos(a), .55+.09*sin(a), .456, .078, .065, .048, i%2 == 0)
for x in (-.38, .33):
    caixa('Metal', x, -.68, .116, .16, .015, .104)
    for i in range(8):
        caixa('Madeira', x-.073+i*.020, -.69, .121, .009, .018, .095)


def linear(canal):
    return canal / 12.92 if canal <= .04045 else ((canal+.055)/1.055)**2.4


for nome, coords in vertices.items():
    cor = CORES[nome]
    rgb = tuple(linear(int(cor[i:i+2], 16)/255) for i in (0,2,4))
    material = bpy.data.materials.new(nome)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = .28 if nome in ('Água','Vidro') else .76
    if nome == 'Vidro iluminado':
        shader.inputs['Emission Color'].default_value = (*rgb, 1)
        shader.inputs['Emission Strength'].default_value = .22
    geometria = bpy.data.meshes.new(nome)
    geometria.from_pydata(coords, [], faces[nome])
    geometria.update()
    objeto = bpy.data.objects.new(nome, geometria)
    bpy.context.collection.objects.link(objeto)
    objeto.data.materials.append(material)

destino = Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/vistas-do-sino.glb'
bpy.ops.export_scene.gltf(filepath=str(destino), export_format='GLB', export_yup=True)
