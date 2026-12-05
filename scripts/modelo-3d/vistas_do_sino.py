"""Maquete ilustrativa de uma Casa Garden do Vistas do Sino.
Execute com: blender -b -t 2 --python scripts/modelo-3d/vistas_do_sino.py
"""
from collections import defaultdict
from pathlib import Path
from math import cos, sin, tau
from random import Random
import bpy


CORES = {
    'Areia': 'dbc7a9', 'Pedra': 'ad8b63', 'Pedra clara': 'c9a781',
    'Terracota': 'a95435', 'Telha clara': 'be6944', 'Madeira': '825737',
    'Metal': '34302a', 'Vidro': '385659', 'Vidro iluminado': 'dbae6b',
    'Gramado': '6c7950', 'Folhas': '45603c', 'Folhas claras': '829452',
    'Deck': 'ad7e52', 'Borda da piscina': '70978e', 'Água': '329797',
    'Piso': 'a49b8a', 'Base': '806e5a', 'Almofada': 'c2c5b3',
    'Reflexo': '91a5a0', 'Luz': 'f4d796',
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


def prisma(material, x, y, z, raio, altura, lados=8):
    pontos = [(x+raio*cos(i*tau/lados), y+raio*sin(i*tau/lados), z+h*altura)
              for h in (-.5, .5) for i in range(lados)]
    poligonos = [tuple(reversed(range(lados))), tuple(range(lados, 2*lados))]
    poligonos.extend((i, (i+1)%lados, (i+1)%lados+lados, i+lados) for i in range(lados))
    malha(material, pontos, poligonos)


def folhagem(x, y, z, sx, sy, sz, clara=False):
    rng = Random(round((x*3101+y*1579+z*9781)*1000))
    for i in range(19):
        a = rng.uniform(0, tau)
        dx = rng.uniform(-sx, sx)
        dy = rng.uniform(-sy, sy)
        dz = rng.uniform(-sz, sz)
        r = rng.uniform(.009, .023)
        cx, cy, cz = x+dx, y+dy, z+dz
        pontos = [(cx-r*cos(a),cy-r*sin(a),cz),
                  (cx-r*.42*sin(a),cy+r*.42*cos(a),cz+r*.15),
                  (cx+r*cos(a),cy+r*sin(a),cz+r*.5),
                  (cx+r*.42*sin(a),cy-r*.42*cos(a),cz),
                  (cx,cy,cz+r*.41)]
        malha('Folhas claras' if clara or i % 4 == 0 else 'Folhas', pontos,
              [(0,1,4),(1,2,4),(2,3,4),(3,0,4)])


def janela(x, y, z, largura, altura):
    caixa('Madeira', x, y, z, largura+.022, .018, altura+.022)
    caixa('Metal', x, y, z, largura+.012, .025, altura+.012)
    for lado in (-1, 1):
        vidro = 'Vidro iluminado' if z > .43 else 'Vidro'
        cx = x+lado*largura*.251
        caixa(vidro, cx, y, z, largura*.475, .028, altura-.004)
        caixa('Reflexo', cx+largura*.15, y, z+altura*.24, largura*.035, .029, altura*.43)
    caixa('Metal', x, y, z, .007, .033, altura)
    caixa('Metal', x, y, z-altura*.17, largura, .033, .006)
    caixa('Pedra clara', x, y, z-altura/2-.009, largura+.035, .036, .012)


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
caixa('Areia', -.385, -.07, .395, .17, .72, .67)
caixa('Areia', .362, -.07, .395, .19, .70, .67)
caixa('Areia', .05, .16, .708, .72, .16, .07)
caixa('Pedra clara', -.34, .135, .74, .12, .19, .13)
# Telhado de duas águas. As fileiras dão leitura de telha na escala da miniatura.
for sinal in (-1, 1):
    y = -.145
    beiral = y+sinal*.282
    malha('Terracota', [(-.495,y,.815), (.495,y,.815), (.495,beiral,.696), (-.495,beiral,.696)],
          [(0,1,2,3) if sinal > 0 else (3,2,1,0)])
    # Telhas curvas, sobrepostas na direção da caída da água.
    for linha in range(12):
        f0 = linha / 12
        f1 = min(1, f0 + .104)
        for coluna in range(29):
            x = -.476 + coluna*.034
            secao = [(-.017, 0), (-.009, .004), (0, .010), (.009, .004), (.017, 0)]
            pontos = [(x+dx, y+sinal*.282*f, .817-.119*f+dz) for f in (f0, f1) for dx,dz in secao]
            tiras = [(j,j+5,j+6,j+1) if sinal < 0 else (j,j+1,j+6,j+5) for j in range(4)]
            malha('Telha clara' if (linha*7+coluna)%5 == 0 else 'Terracota', pontos, tiras)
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
# Palmeira com folhas arqueadas e folíolos nos dois lados.
for i in range(10):
    prisma('Madeira', -.42-i*.001, .55, .08+.037*i, .018-i*.0005, .043)
for i in range(11):
    a = i*tau/11
    dx, dy = cos(a), sin(a)
    for j in range(2, 10):
        f = j/10
        x, y = -.43+dx*.22*f, .55+dy*.22*f
        z = .44+.09*sin(f*tau/2)-.038*f
        folha = .053*(1-f)+.008
        for lado in (-1, 1):
            malha('Folhas' if i%3 else 'Folhas claras', [
                (x,y,z), (x+dy*folha*lado,y-dx*folha*lado,z-.013),
                (x+dx*.037,y+dy*.037,z-.008),
            ], [(0,1,2) if lado>0 else (0,2,1)])

# Deque, espreguiçadeiras, iluminação e detalhes de acabamento do jardim.
for i in range(24):
    caixa('Madeira', -.27+i*.03, .324, .085, .0018, .225, .0009)
for y in (.52, .64):
    caixa('Madeira', -.304, y, .083, .126, .057, .019)
    caixa('Almofada', -.304, y, .098, .112, .050, .018)
    malha('Almofada', [(-.358,y-.024,.10),(-.321,y-.024,.166),(-.321,y+.024,.166),(-.358,y+.024,.10)], [(0,1,2,3)])
    for x in (-.353,-.253):
        caixa('Madeira', x, y, .072, .011, .045, .019)
for sentido in (-1,1):
    for x in (-.306,.326):
        caixa('Metal', x, -.408 if sentido < 0 else .248, .32, .027, .026, .065)
        caixa('Luz', x, -.424 if sentido < 0 else .264, .299, .018, .007, .011)
for x in (-.33,.33):
    prisma('Terracota', x, .418, .097, .037, .067)
    folhagem(x,.418,.151,.052,.05,.052,True)

# Pilastras revestidas de pedra nas quinas, com modulação de placas.
for x, sx in [(-.385,.168),(.362,.188)]:
    for linha in range(10):
        z = .097+linha*.062
        for col in range(3):
            rng = Random(linha*53+col*13)
            dx = (col-1)*sx/3
            for y in (-.416,.294):
                caixa('Pedra clara' if rng.random()>.45 else 'Pedra',x+dx,y,z,sx*.325,.013,.059)

for x in (-.38, .33):
    caixa('Metal', x, -.68, .116, .16, .015, .104)
    for i in range(8):
        caixa('Madeira', x-.073+i*.020, -.69, .121, .009, .018, .095)


def linear(canal):
    return canal / 12.92 if canal <= .04045 else ((canal+.055)/1.055)**2.4


def textura_base(nome, srgb):
    """Gera textura difusa encaixável para os materiais exportados no GLB."""
    lado = 128
    imagem = bpy.data.images.new(nome + ' difusa', width=lado, height=lado, alpha=False)
    rng = Random(nome)
    amostras = [rng.uniform(-1, 1) for _ in range(16*16)]
    pixels = []
    for y in range(lado):
        for x in range(lado):
            grao = rng.uniform(-1,1)
            fx, fy = x/8, y/8
            ix, iy = int(fx), int(fy)
            dx, dy = fx-ix, fy-iy
            n0 = amostras[iy*16+ix]*(1-dx)+amostras[iy*16+(ix+1)%16]*dx
            n1 = amostras[((iy+1)%16)*16+ix]*(1-dx)+amostras[((iy+1)%16)*16+(ix+1)%16]*dx
            ruido = n0*(1-dy)+n1*dy
            intensidade = 1+.14*ruido+.09*grao
            if nome in ('Pedra','Pedra clara','Piso'):
                faixa = (x + (y//16%2)*13) % 26
                junta = faixa < 1 or y%16 < 1
                intensidade *= .7 if junta else 1+.16*amostras[(ix//3+iy*13)%256]
            elif nome in ('Madeira','Deck'):
                intensidade *= 1+.1*sin((x*1.13+ruido)*tau/22)+.08*sin((y*.1+x)*tau/7)
            elif nome == 'Água':
                onda = sin((x*.58+y*.37+ruido*5)*tau/13)*cos((y+ruido*8)*tau/51)
                intensidade = 1+.24*onda+.13*ruido
            elif nome == 'Gramado':
                intensidade = 1+.26*ruido+.24*grao
            pixels.extend((*[min(1,max(0,c*intensidade)) for c in srgb],1))
    imagem.pixels.foreach_set(pixels)
    imagem.pack()
    return imagem


for nome, coords in vertices.items():
    cor = CORES[nome]
    srgb = tuple(int(cor[i:i+2], 16)/255 for i in (0,2,4))
    rgb = tuple(map(linear, srgb))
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
    if nome not in {'Metal','Reflexo','Vidro','Vidro iluminado','Luz','Almofada'}:
        textura = material.node_tree.nodes.new('ShaderNodeTexImage')
        textura.image = textura_base(nome, srgb)
        material.node_tree.links.new(textura.outputs['Color'], shader.inputs['Base Color'])
        uv = geometria.uv_layers.new()
        for poligono in geometria.polygons:
            normal = poligono.normal
            eixos = sorted(range(3), key=lambda eixo: abs(normal[eixo]))[:2]
            for indice in poligono.loop_indices:
                ponto = geometria.vertices[geometria.loops[indice].vertex_index].co
                uv.data[indice].uv = (ponto[eixos[0]]*3.7,ponto[eixos[1]]*3.7)
    objeto = bpy.data.objects.new(nome, geometria)
    bpy.context.collection.objects.link(objeto)
    objeto.data.materials.append(material)

destino = Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/vistas-do-sino.glb'
bpy.ops.export_scene.gltf(filepath=str(destino), export_format='GLB', export_yup=True)
