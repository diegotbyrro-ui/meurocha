"""Reconstrução visual de uma Casa Garden a partir da galeria da Rocha.

blender -b -t 2 --python scripts/modelo-3d/vistas_do_sino.py

As vistas do jardim e da rua guiam as proporções. As laterais e o interior
visível pelas esquadrias são estimados. O GLB usa medidas relativas ao card.
"""
from collections import defaultdict
from math import cos, sin, tau
from pathlib import Path
from random import Random
from array import array

import bpy


# Cor sRGB, rugosidade. Os acabamentos permanecem editáveis por material.
ACABAMENTOS = {
    'Reboco areia': ('d1b996', .86),
    'Reboco claro': ('e2cda9', .87),
    'Piso cimentício': ('998d7b', .92),
    'Corte do terreno': ('685745', .95),
    'Terracota': ('9f5136', .78),
    'Terracota clara': ('ae6040', .8),
    'Terracota escura': ('904830', .81),
    'Madeira': ('896041', .72),
    'Madeira escura': ('664735', .77),
    'Deck': ('92684a', .78),
    'Esquadria': ('302b24', .45),
    'Interior': ('b79b72', .86),
    'Cortina': ('cfc0a6', .96),
    'Vidro': ('808c80', .19),
    'Vidro guarda-corpo': ('adc9c2', .23),
    'Luz quente': ('f5c078', .6),
    'Pastilha': ('5e8c86', .54),
    'Água': ('55988d', .13),
    'Tecido': ('50767a', .93),
    'Tecido claro': ('b4aea0', .94),
    'Relva': ('556746', .99),
    'Terra': ('61513d', .96),
    'Folha oliva': ('596338', .69),
    'Folha escura': ('37482a', .72),
    'Folha clara': ('77814a', .7),
    'Estipe': ('7a6d55', .89),
}
PEDRAS = ['b2a084', 'a5957e', 'baa98b', 'c7b498', '9c8b73']
for indice, cor in enumerate(PEDRAS):
    ACABAMENTOS[f'Pedra {indice}'] = (cor, .91)

PALHETA_FOLHAS = ('Folha oliva', 'Folha escura', 'Folha clara')
rng = Random(412)
vertices = defaultdict(list)
faces = defaultdict(list)


def adicionar(mat, pontos, poligonos):
    base = len(vertices[mat])
    vertices[mat].extend(pontos)
    faces[mat].extend(tuple(base+i for i in face) for face in poligonos)


def caixa(mat, x0, x1, y0, y1, z0, z1):
    adicionar(mat, [
        (x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),
        (x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1),
    ], [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])


def eixo(mat, origem, fim, raio, ponta=None, lados=8):
    from mathutils import Vector
    a, b = Vector(origem), Vector(fim)
    direcao = (b-a).normalized()
    u = direcao.orthogonal().normalized()
    v = direcao.cross(u)
    r2 = raio if ponta is None else ponta
    pontos = [p+r*(cos(i*tau/lados)*u+sin(i*tau/lados)*v)
              for p,r in ((a,raio),(b,r2)) for i in range(lados)]
    quadros = [(i,(i+1)%lados,(i+1)%lados+lados,i+lados) for i in range(lados)]
    adicionar(mat, pontos, [tuple(reversed(range(lados))),tuple(range(lados,2*lados)),*quadros])


def folha(x, y, z, angulo, comprimento, largura, queda, mat):
    dx, dy = cos(angulo), sin(angulo)
    px, py = -dy*largura, dx*largura
    # Nervura um pouco acima das bordas, com uma curva para a ponta.
    adicionar(mat, [
        (x,y,z), (x+dx*.42*comprimento+px,y+dy*.42*comprimento+py,z-queda*.30),
        (x+dx*comprimento,y+dy*comprimento,z-queda),
        (x+dx*.42*comprimento-px,y+dy*.42*comprimento-py,z-queda*.30),
        (x+dx*.52*comprimento,y+dy*.52*comprimento,z-queda*.14+largura*.20),
    ], [(0,1,4),(1,2,4),(2,3,4),(3,0,4)])


def folhas_em_torno(x, y, z, raio, quantidade):
    for i in range(quantidade):
        a = rng.uniform(0, tau)
        d = rng.uniform(0, raio)
        folha(x+cos(a)*d, y+sin(a)*d, z+rng.uniform(-raio*.3,raio*.25), a,
              rng.uniform(.021,.049), rng.uniform(.005,.010), rng.uniform(.008,.047), rng.choice(PALHETA_FOLHAS))


def panos_fachada(y0, y1, z0, z1, vaos, largura=(-.46,.46)):
    """Monta os panos ao redor dos vãos, deixando a esquadria recuada."""
    bordas = sorted({*largura, *(x for vao in vaos for x in vao[:2])})
    for x0, x1 in zip(bordas, bordas[1:]):
        limites = sorted((a,b) for esquerda,direita,a,b in vaos if x0 >= esquerda and x1 <= direita)
        z = z0
        for a,b in limites:
            if a > z:
                caixa('Reboco areia',x0,x1,y0,y1,z,a)
            z = b
        if z < z1:
            caixa('Reboco areia',x0,x1,y0,y1,z,z1)


def esquadria(vao, y, jardim, porta=False):
    x0,x1,z0,z1 = vao
    recuo = -.032 if jardim else .032
    y += recuo
    g = .009
    yy = (y-.005,y+.005)
    for x in (x0+g/2,x1-g/2,(x0+x1)/2):
        caixa('Esquadria',x-g/2,x+g/2,*yy,z0,z1)
    for z in (z0+g/2,z1-g/2):
        caixa('Esquadria',x0,x1,*yy,z-g/2,z+g/2)
    if not porta:
        z = z0+(z1-z0)*.25
        caixa('Esquadria',x0,x1,*yy,z-.003,z+.003)
    adicionar('Vidro',[(x0+g,y,z0+g),(x0+g,y,z1-g),(x1-g,y,z1-g),(x1-g,y,z0+g)],
              [(0,1,2,3) if jardim else (3,2,1,0)])
    # Luz e cortinas ficam dentro da abertura, atrás do vidro.
    interior = y+(-.050 if jardim else .050)
    caixa('Interior',x0,x1,interior-.005,interior+.005,z0,z1)
    r = (x1-x0)*.17
    for x in (x0+r*.5,x1-r*.52):
        caixa('Cortina',x-r*.60,x+r*.60,interior-.013,interior+.013,z0+.021,z1-.006)
    caixa('Madeira escura',x0+.025,x1-.025,interior-.022,interior+.022,z0+.015,z0+.032)
    if porta:
        caixa('Luz quente',x0+.017,x0+.026,interior-.01,interior+.01,z0+.054,z1-.038)


def lateral(sentido):
    x = sentido*.466
    xs = sorted((x, x-sentido*.057))
    # As pequenas esquadrias e as suas posições na lateral foram estimadas.
    janelas = [(-.265,-.154,.445,.601),(-.268,-.161,.152,.300)]
    limites = sorted({-.392,.284,*(y for vao in janelas for y in vao[:2])})
    for y0,y1 in zip(limites,limites[1:]):
        z = .085
        for frente,fundos,a,b in janelas:
            if y0 >= frente and y1 <= fundos:
                caixa('Reboco areia',*xs,y0,y1,z,a)
                z = b
        caixa('Reboco areia',*xs,y0,y1,z,.694)
    recuo = x-sentido*.026
    for y0,y1,z0,z1 in janelas:
        for y in (y0+.005,y1-.005,(y0+y1)/2):
            caixa('Esquadria',recuo-.004,recuo+.004,y-.004,y+.004,z0,z1)
        for z in (z0+.004,z1-.004,z0+(z1-z0)*.25):
            caixa('Esquadria',recuo-.004,recuo+.004,y0,y1,z-.003,z+.003)
        adicionar('Vidro',[(recuo,y0,z0),(recuo,y1,z0),(recuo,y1,z1),(recuo,y0,z1)],
                  [(0,1,2,3) if sentido>0 else (3,2,1,0)])
        interior = recuo-sentido*.020
        caixa('Interior',interior-.003,interior+.003,y0,y1,z0,z1)
        caixa('Pedra 2',*sorted((x+sentido*.008,recuo)),y0-.012,y1+.012,z0-.009,z0)


def pilastra_pedra(x0, x1, y0, y1, z0, z1, altura=.044):
    altura_total = z1-z0
    caixa('Pedra 1',x0+.003,x1-.003,y0+.003,y1-.003,z0,z1)
    for linha in range(round(altura_total/altura)):
        chanfrado = .018 if linha%2 else 0
        z = z0+linha*altura
        x = x0
        while x < x1-.005:
            largura = min(rng.uniform(.033,.099)+chanfrado,x1-x)
            mat = f'Pedra {rng.randrange(len(PEDRAS))}'
            d = rng.uniform(.002,.008)
            if largura > .005:
                caixa(mat,x+.0015,x+largura-.0015,y1-.007,y1+d,z+.0015,min(z+altura-.002,z1))
                caixa(mat,x+.0015,x+largura-.0015,y0-d,y0+.007,z+.0015,min(z+altura-.002,z1))
            x += largura


def pergola(x0, x1, y0, y1, z, com_postes=False):
    caixa('Madeira',x0,x1,y1-.021,y1,z-.024,z)
    for indice in range(14):
        x = x0+.012+indice*(x1-x0-.024)/13
        eixo('Madeira',(x,y0,z),(x,y1+.025,z),.008,.006,8)
    if com_postes:
        for x in (x0+.017,x1-.017):
            caixa('Madeira escura',x-.012,x+.012,y1-.021,y1+.002,.07,z-.016)
    for indice in range(28):
        x = x0+.012+indice*(x1-x0-.02)/28
        y = y1+rng.uniform(-.076,.030)
        folhas_em_torno(x,y,z+rng.uniform(-.029,.025),.026,12)
        if indice%3 == 0:
            for nivel in range(rng.randint(2,6)):
                folhas_em_torno(x+rng.uniform(-.018,.018),y1+.008,z-.023-nivel*.022,.015,6)
    if com_postes:
        for x in (x0+.017,x1-.017):
            for nivel in range(12):
                folhas_em_torno(x+rng.uniform(-.021,.021),y1+.012,.08+nivel*.025,.021,7)


def telhado():
    # Cobertura cerâmica voltada para a rua, com quatro águas e cumeeira baixa.
    for lado in (-1,1):
        beiral = -.224+lado*.243
        for fila in range(14):
            f0 = fila/14
            f1 = min(1,f0+.093)
            a0,a1 = .315+.192*f0,.315+.192*f1
            z0,z1 = .835-.135*f0,.835-.135*f1
            y0,y1 = -.224+lado*.243*f0,-.224+lado*.243*f1
            for coluna in range(34):
                p0,p1 = coluna/34,(coluna+1)/34
                perfil = (0,.0025,.006,.008,.004,0)
                pontos = []
                for a,y,z in ((a0,y0,z0),(a1,y1,z1)):
                    for k,dz in enumerate(perfil):
                        ponto = p0+(p1-p0)*k/(len(perfil)-1)
                        pontos.append((-a+2*a*ponto,y,z+dz))
                n = len(perfil)
                tiras = [(k,k+1,k+1+n,k+n) if lado>0 else (k,k+n,k+1+n,k+1) for k in range(n-1)]
                mat = ('Terracota clara','Terracota escura','Terracota','Terracota')[rng.randrange(4)]
                adicionar(mat,pontos,tiras)
        caixa('Madeira escura',-.502,.502,beiral-.009,beiral+.009,.687,.702)
    for lado in (-1,1):
        adicionar('Terracota',[(lado*.507,-.467,.700),(lado*.507,.019,.700),(lado*.315,-.224,.835)],
                  [(0,1,2) if lado>0 else (2,1,0)])
        for ponta in (-1,1):
            eixo('Terracota',(lado*.315,-.224,.838),(lado*.508,-.224+ponta*.243,.706),.011,.008)
    eixo('Terracota',(-.318,-.224,.839),(.318,-.224,.839),.012)


def piscina():
    x0,x1,y0,y1 = -.165,.410,.495,.779
    borda = .024
    cor = 'Pastilha'
    caixa(cor,x0,x1,y0,y1,.056,.074)
    for a,b,c,d in [(x0,x0+borda,y0,y1),(x1-borda,x1,y0,y1),
                    (x0+borda,x1-borda,y0,y0+borda),(x0+borda,x1-borda,y1-borda,y1)]:
        caixa(cor,a,b,c,d,.062,.131)
    for i in range(3):
        caixa(cor,x1-.090-i*.035,x1-borda,y0+borda,y0+.093,.075,.109-i*.011)
    adicionar('Água',[(x0+borda,y0+borda,.110),(x1-borda,y0+borda,.110),
                      (x1-borda,y1-borda,.110),(x0+borda,y1-borda,.110)],[(0,1,2,3)])


def palmeira(x, y, altura, base=.062, escala=1):
    for i in range(13):
        z = base+i*altura/13
        cx = x+i*.003*escala
        eixo('Estipe',(cx,y,z),(cx+.003*escala,y,z+altura/13+.0005),
             (.016-i*.0005)*escala,(.0158-i*.0005)*escala)
    cx, z = x+.039*escala,base+altura
    for i in range(10):
        a = i*tau/10+rng.uniform(-.12,.12)
        dx,dy = cos(a),sin(a)
        r = rng.uniform(.16,.236)*escala
        anterior = (cx,y,z)
        for n in range(1,12):
            f = n/11
            ponto = (cx+dx*r*f,y+dy*r*f,z+(.098*sin(f*tau/2)-.081*f)*escala)
            eixo('Folha oliva',anterior,ponto,.0032*(1.05-f)*escala,.0028*(1.04-f)*escala,5)
            anterior = ponto
            for sentido in (-1,1):
                folha(*ponto,a+sentido*.98,(.078*(1-f)+.012)*escala,(.006*(1-f)+.0012)*escala,
                      (.032*(1-f)+.017)*escala,rng.choice(PALHETA_FOLHAS))


def vegetacao():
    palmeira(-.473,.612,.57)
    palmeira(-.545,.688,.46)
    for x0,x1,y0,y1 in [(-.58,-.45,.328,.792),(.51,.58,.348,.762),(-.43,-.28,-.577,-.46)]:
        caixa('Terra',x0,x1,y0,y1,.058,.065)
        for n in range(29):
            x = rng.uniform(x0+.008,x1-.008)
            y = rng.uniform(y0+.008,y1-.008)
            z = rng.uniform(.093,.161)
            for i in range(4):
                folha(x,y,z,i*tau/4+rng.uniform(0,.4),rng.uniform(.025,.058),
                      rng.uniform(.004,.012),rng.uniform(.012,.040),rng.choice(PALHETA_FOLHAS))
    # Ripado roliço separa o jardim privativo das casas vizinhas.
    for lado in (-1,1):
        for i in range(41):
            x = lado*.579
            y = .299+i*.012
            z = .228+rng.uniform(-.011,.013)
            eixo(rng.choice(('Madeira','Madeira','Madeira escura')),(x,y,.063),(x,y,z),.006,.006,7)


def mobiliario():
    for y in (.610,.744):
        caixa('Tecido',-.387,-.267,y-.045,y+.044,.066,.104)
        adicionar('Tecido',[
            (-.389,y-.043,.095),(-.347,y-.043,.165),(-.347,y+.043,.165),(-.389,y+.043,.095),
            (-.367,y-.043,.095),(-.330,y-.043,.160),(-.330,y+.043,.160),(-.367,y+.043,.095),
        ], [(0,1,2,3),(7,6,5,4),(4,5,1,0),(1,5,6,2),(2,6,7,3)])
    eixo('Madeira escura',(-.270,.679,.072),(-.270,.679,.113),.012)
    eixo('Madeira',(-.270,.679,.108),(-.270,.679,.118),.038,.038,16)
    eixo('Esquadria',(.053,.365,.083),(.053,.365,.170),.011)
    eixo('Madeira',(.053,.365,.165),(.053,.365,.174),.065,.065,18)
    for x in (-.043,.148):
        caixa('Madeira escura',x-.028,x+.028,.338,.399,.108,.119)
        caixa('Esquadria',x-.034,x-.027,.338,.399,.081,.158)
        caixa('Esquadria',x+.026,x+.033,.338,.399,.081,.158)


def marquise_frontal(x0, x1):
    """Pérgola de cada janela térrea, com consolos inclinados."""
    z = .324
    caixa('Madeira escura',x0,x1,-.502,-.485,z-.019,z)
    for x in (x0+.016,x1-.016):
        eixo('Madeira escura',(x,-.406,z-.096),(x,-.493,z-.013),.007,lados=4)
    for i in range(8):
        x = x0+.012+i*(x1-x0-.024)/7
        eixo('Madeira',(x,-.397,z),(x,-.513,z),.007,lados=6)
        folhas_em_torno(x,-.510,z-.009,.026,9)
    for i in range(3):
        folhas_em_torno(x0+.009,-.505,z-.044-i*.037,.021,9)


def acesso_rua():
    # A galeria mostra duas alas sob o beiral e uma entrada central de pé-direito duplo.
    esquerda, direita, parede_fundo = -.167,.167,-.184
    alas = [
        ((-.46, esquerda), [(-.365,-.245,.120,.286),(-.365,-.245,.431,.593)]),
        ((direita,.46), [(.249,.372,.120,.286),(.249,.372,.431,.593)]),
    ]
    for largura, vaos in alas:
        panos_fachada(-.404,-.350,.086,.683,vaos,largura=largura)
        for vao in vaos:
            esquadria(vao,-.408,False)
            x0,x1,z0,z1 = vao
            for x in (x0-.005,x1+.005):
                caixa('Reboco claro',x-.008,x+.008,-.414,-.401,z0-.013,z1+.014)
            for z in (z0-.006,z1+.006):
                caixa('Reboco claro',x0-.012,x1+.012,-.414,-.400,z-.007,z+.007)
        marquise_frontal(largura[0]+.018,largura[1]-.009)
        caixa('Madeira escura',largura[0]+.003,largura[0]+.016,-.420,-.401,.086,.701)
        caixa('Madeira escura',largura[1]-.017,largura[1]-.004,-.420,-.401,.086,.701)

    for x in (esquerda,direita):
        caixa('Reboco areia',x-.010,x+.010,-.405,parede_fundo,.087,.690)
    caixa('Reboco claro',esquerda,direita,-.404,parede_fundo,.683,.706)
    pilastra_pedra(esquerda,direita,parede_fundo,parede_fundo+.039,.090,.683,altura=.025)
    caixa('Piso cimentício',esquerda,direita,-.425,parede_fundo,.061,.095)

    # Porta escura no fundo, à esquerda de quem entra; degraus e corrimão à direita.
    porta_x0, porta_x1 = -.146,-.035
    meio = (porta_x0+porta_x1)/2
    raio = (porta_x1-porta_x0)/2
    for material, y, margem in [('Madeira',parede_fundo-.020,.008),
                               ('Madeira escura',parede_fundo-.029,0)]:
        contorno = [(meio-raio-margem,y,.094),(meio+raio+margem,y,.094)]
        contorno.extend((meio+(raio+margem)*cos(i*tau/24),y,.257+(.047+margem)*sin(i*tau/24))
                        for i in range(13))
        adicionar(material,contorno,[tuple(range(len(contorno)))])
    caixa('Esquadria',porta_x1-.022,porta_x1-.012,parede_fundo-.041,parede_fundo-.033,.183,.203)
    escada_x0, escada_x1 = .021,.140
    inicio = -.407
    passo = .020
    for i in range(10):
        y = inicio+i*passo
        z = .098+(i+1)*.022
        caixa('Reboco claro',escada_x0,escada_x1,y,y+passo,.093,z-.003)
        caixa('Esquadria',escada_x0-.002,escada_x1+.002,y-.002,y+passo,z-.003,z+.002)
    for x in (escada_x0+.003,escada_x1-.003):
        for i in (0,4,9):
            y = inicio+i*passo+.009
            z = .100+(i+1)*.022
            eixo('Esquadria',(x,y,z),(x,y,z+.076),.0023,lados=6)
        eixo('Esquadria',(x,inicio+.009,.198),(x,inicio+9*passo+.009,.396),.003,lados=8)

    # Janela estreita no alto do fundo do vão e arandelas sob as pérgolas.
    janela = (-.119,-.061,.457,.626)
    caixa('Esquadria',-.125,-.055,parede_fundo-.019,parede_fundo-.010,.451,.633)
    caixa('Luz quente',janela[0],janela[1],parede_fundo-.021,parede_fundo-.018,janela[2],janela[3])
    caixa('Esquadria',-.121,-.059,parede_fundo-.024,parede_fundo-.020,.501,.507)
    for x in (-.411,.406):
        caixa('Esquadria',x-.013,x+.013,-.419,-.401,.242,.274)
        caixa('Luz quente',x-.010,x+.010,-.420,-.416,.244,.259)

    # Duas vagas ladeiam o acesso de pedestres, com portões separados.
    caixa('Piso cimentício',-.540,.540,-.643,-.412,.059,.065)
    for x0,x1 in [(-.530,-.129),(.128,.530)]:
        caixa('Piso cimentício',x0,x1,-.644,-.427,.060,.068)
        for x in (x0+.031,x1-.031):
            caixa('Reboco claro',x-.002,x+.002,-.613,-.440,.068,.069)
    caixa('Reboco claro',-.101,.104,-.630,-.409,.066,.075)
    for x,y,h in [(-.193,-.466,.220),(.185,-.453,.172)]:
        eixo('Piso cimentício',(x,y,.066),(x,y,.123),.023,.032,lados=12)
        eixo('Terra',(x,y,.121),(x,y,.124),.026,lados=12)
        palmeira(x,y,h,base=.123,escala=.50)
    for x in (-.538,-.120,.119,.538):
        caixa('Madeira escura',x-.010,x+.010,-.626,-.608,.061,.188)
    for x0,x1 in [(-.520,-.138),(-.102,.101),(.137,.520)]:
        vao = x1-x0
        barras = max(8,round(vao/.013))
        for i in range(barras):
            x = x0+i*vao/(barras-1)
            caixa('Esquadria',x-.002,x+.002,-.623,-.615,.070,.176)
        for z in (.082,.170):
            caixa('Esquadria',x0,x1,-.624,-.613,z-.003,z+.003)


def montar_casa():
    # Terreno compacto, com jardim atrás e acesso pavimentado do lado da rua.
    caixa('Corte do terreno',-.642,.642,-.654,.836,0,.054)
    caixa('Relva',-.624,.624,-.637,.819,.054,.059)
    caixa('Reboco claro',-.464,.464,-.404,.291,.058,.086)
    caixa('Reboco claro',-.464,-.167,-.398,.296,.351,.385)
    caixa('Reboco claro',.167,.464,-.398,.296,.351,.385)
    caixa('Reboco claro',-.167,.167,-.184,.296,.351,.385)
    caixa('Reboco claro',-.467,.466,-.404,.326,.681,.711)
    lateral(-1)
    lateral(1)
    jardim = [(-.150,.242,.083,.329),(-.221,-.024,.439,.632),(.063,.219,.442,.625)]
    panos_fachada(.235,.291,.086,.683,jardim)
    for vao in jardim:
        esquadria(vao,.292,True,porta=vao[2]<.100)
    pilastra_pedra(-.470,-.311,.185,.297,.063,.735,altura=.042)
    acesso_rua()
    # Ala do terraço atrás da cobertura cerâmica.
    caixa('Reboco claro',-.457,.449,.001,.318,.700,.726)
    caixa('Reboco areia',-.449,-.378,-.025,.314,.711,.785)
    caixa('Reboco areia',.320,.449,-.025,.315,.712,.779)
    caixa('Reboco claro',-.378,.320,.295,.316,.718,.739)
    adicionar('Vidro guarda-corpo',[(-.368,.307,.737),(-.368,.307,.804),(.310,.307,.804),(.310,.307,.737)],[(0,1,2,3)])
    caixa('Esquadria',-.369,.309,.306,.310,.801,.806)
    for x in (-.36,-.143,.084,.302):
        caixa('Esquadria',x-.002,x+.002,.302,.311,.738,.804)
    for i in range(22):
        z = .389+i*.013
        caixa('Madeira escura',.272,.362,.294,.311,z,z+.005)
    caixa('Reboco claro',.289,.477,.287,.440,.062,.370)
    caixa('Piso cimentício',-.250,.477,.289,.436,.063,.081)
    for i in range(27):
        x = -.196+i*.018
        caixa('Deck',x,x+.0165,.292,.479,.080,.086)
    pergola(-.234,.303,.300,.448,.358,com_postes=True)
    pergola(-.282,.367,.292,.362,.693)
    for x in (-.211,.320):
        caixa('Esquadria',x-.009,x+.009,.290,.305,.304,.350)
        caixa('Luz quente',x-.006,x+.006,.302,.309,.307,.316)
    telhado()
    piscina()
    vegetacao()
    mobiliario()


def converter_srgb(c):
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4


# Amostras retificadas de jardim, deck, piscina e fachada da galeria oficial:
# https://meurocha.com.br/imoveis/vistas-do-sino
ATLAS = Path(__file__).with_name('vistas-do-sino-acabamentos.png')
AMOSTRAS = {
    'Reboco areia': (0, .78, 1.07), 'Reboco claro': (0, .76, 1.16),
    'Terracota': (2, .58, 1.0), 'Terracota clara': (2, .58, 1.13),
    'Terracota escura': (2, .58, .87),
    'Madeira': (3, .63, .95), 'Madeira escura': (3, .64, .72),
    'Deck': (4, .78, .94), 'Pastilha': (5, .92, 1.05),
    'Relva': (6, .92, 1.13), 'Água': (7, .84, 1.23),
}
for indice, ajuste in enumerate((1.02,.92,1.07,1.15,.88)):
    AMOSTRAS[f'Pedra {indice}'] = (1,.92,ajuste)


def mapa_fotografico(nome, cor, dados, largura_atlas):
    indice, mistura, luz = AMOSTRAS[nome]
    lado = largura_atlas//4
    x0 = indice%4*lado
    y0 = (1-indice//4)*lado
    amostra = []
    for y in range(y0, y0+lado):
        for x in range(x0, x0+lado):
            j = (y*largura_atlas+x)*4
            amostra.extend((*[min(1,luz*(mistura*dados[j+i]+(1-mistura)*cor[i])) for i in range(3)],1))
    imagem = bpy.data.images.new(nome+' · amostra da galeria',width=lado,height=lado,alpha=False)
    imagem.pixels.foreach_set(amostra)
    imagem.pack()
    return imagem


def mapa_superficie(nome, cor):
    """Texturas difusas repetíveis, em sRGB, na escala da superfície."""
    tamanho = 192
    imagem = bpy.data.images.new(nome, width=tamanho, height=tamanho, alpha=False)
    sorteio = Random(nome)
    pontos = [sorteio.uniform(-1,1) for _ in range(12*12)]
    amostras = []
    for y in range(tamanho):
        for x in range(tamanho):
            ix,dx = divmod(x,16)
            iy,dy = divmod(y,16)
            a,b = dx/16,dy/16
            ler = lambda i,j: pontos[(j%12)*12+i%12]
            ruido = (ler(ix,iy)*(1-a)+ler(ix+1,iy)*a)*(1-b)+(ler(ix,iy+1)*(1-a)+ler(ix+1,iy+1)*a)*b
            grao = sorteio.uniform(-1,1)
            luz = 1+.075*ruido+.035*grao
            if nome.startswith('Reboco'):
                luz = 1+.030*ruido+.023*grao
            elif nome.startswith('Pedra'):
                luz = 1+.11*ruido+.083*grao
            elif nome in ('Deck','Madeira','Madeira escura'):
                luz *= 1+.061*sin((x+ruido*3)*tau/15)+.032*sin((x+y*.023)*tau/6)
            elif nome == 'Pastilha':
                if x%24<2 or y%24<2:
                    amostras.extend((.64,.69,.64,1))
                    continue
                luz *= 1+.21*ler(x//24,y//24)
            elif nome == 'Relva':
                luz = 1+.23*ruido+.22*grao
            amostras.extend((*[min(1,c*luz) for c in cor],1))
    imagem.pixels.foreach_set(amostras)
    imagem.pack()
    return imagem


def ondulacao():
    n = 128
    imagem = bpy.data.images.new('Normal da água', width=n, height=n, alpha=False)
    imagem.colorspace_settings.name = 'Non-Color'
    dados = []
    for y in range(n):
        for x in range(n):
            a,b = x*tau/n,y*tau/n
            dx = .13*cos(5*a+3*b)+.07*cos(9*a-4*b)
            dy = .12*cos(2*a-6*b)+.065*sin(6*a+9*b)
            dados.extend((.5+dx,.5+dy,.98,1))
    imagem.pixels.foreach_set(dados)
    imagem.pack()
    return imagem


def exportar(destino):
    texturados = set(ACABAMENTOS)-{'Vidro','Vidro guarda-corpo','Luz quente','Água','Esquadria',
                                  'Interior','Cortina','Tecido','Tecido claro',
                                  *PALHETA_FOLHAS}
    atlas = bpy.data.images.load(str(ATLAS), check_existing=True)
    dados = array('f',[0]) * len(atlas.pixels)
    atlas.pixels.foreach_get(dados)
    for nome, pontos in vertices.items():
        malha = bpy.data.meshes.new(nome)
        malha.from_pydata(pontos, [], faces[nome])
        malha.update()
        objeto = bpy.data.objects.new(nome, malha)
        bpy.context.collection.objects.link(objeto)
        material = bpy.data.materials.new(nome)
        material.use_nodes = True
        cor, rugosidade = ACABAMENTOS[nome]
        cor = tuple(int(cor[i:i+2],16)/255 for i in (0,2,4))
        shader = material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*map(converter_srgb,cor),1)
        shader.inputs['Roughness'].default_value = rugosidade
        if nome in {'Vidro','Vidro guarda-corpo','Água'}:
            shader.inputs['Alpha'].default_value = .61 if nome == 'Água' else .34
            if nome == 'Água':
                shader.inputs['IOR'].default_value = 1.333
                shader.inputs['Specular IOR Level'].default_value = .68
        if nome in {'Luz quente','Interior'}:
            shader.inputs['Emission Color'].default_value = (*map(converter_srgb,cor),1)
            shader.inputs['Emission Strength'].default_value = .72 if nome=='Luz quente' else .15
        material.use_backface_culling = nome not in {*PALHETA_FOLHAS,'Vidro','Vidro guarda-corpo'}
        if nome in texturados or nome == 'Água':
            uv = malha.uv_layers.new(name='Superfície')
            escalas = {'Água': 2.4, 'Pastilha': 5.3, 'Deck': 3.8, 'Relva': 3.2,
                       'Madeira': 3.5, 'Madeira escura': 3.5}
            escala = escalas.get(nome, 3.1)
            for face in malha.polygons:
                nx, ny, nz = map(abs, face.normal)
                eixos = (0,1) if nz > .62 else ((1,2) if nx >= ny else (0,2))
                for i in face.loop_indices:
                    p = malha.vertices[malha.loops[i].vertex_index].co
                    uv.data[i].uv = tuple(p[eixo]*escala for eixo in eixos)
            textura = material.node_tree.nodes.new('ShaderNodeTexImage')
            if nome == 'Água':
                textura.image = ondulacao()
                cor_agua = material.node_tree.nodes.new('ShaderNodeTexImage')
                cor_agua.image = mapa_fotografico(nome,cor,dados,atlas.size[0])
                material.node_tree.links.new(cor_agua.outputs['Color'],shader.inputs['Base Color'])
                normal = material.node_tree.nodes.new('ShaderNodeNormalMap')
                normal.inputs['Strength'].default_value = .5
                material.node_tree.links.new(textura.outputs['Color'],normal.inputs['Color'])
                material.node_tree.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
            else:
                textura.image = mapa_fotografico(nome,cor,dados,atlas.size[0]) if nome in AMOSTRAS else mapa_superficie(nome,cor)
                material.node_tree.links.new(textura.outputs['Color'],shader.inputs['Base Color'])
        objeto.data.materials.append(material)
    bpy.ops.export_scene.gltf(filepath=str(destino),export_format='GLB',export_yup=True)


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
montar_casa()
exportar(Path(__file__).resolve().parents[2] / 'public/portal/empreendimentos/vistas-do-sino.glb')
