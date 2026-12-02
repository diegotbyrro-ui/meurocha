#!/usr/bin/env python3
"""R98 - Tira as paredes de uma planta humanizada (vista de cima) e salva retângulos para a maquete 3D.

Uso:
  python3 scripts/modelo-3d/paredes_da_planta.py PLANTA.png SAIDA.json [--recorte x0,y0,x1,y1]

- A planta deve ter fundo transparente (ou branco) e paredes em cinza-escuro levemente quente,
  como a do Easy Rota do Mar. --recorte usa o mesmo recorte da imagem do piso (contorno do prédio).
- Saída: {"escala": 10000, "paredes": [[u0, v0, u1, v1], ...]} em frações da imagem recortada.
- Confira o resultado abrindo a maquete ("Ver em 3D" no painel do andar). Precisa de numpy, scipy e Pillow.
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None


def paredes(img, celula=3):
    a = np.array(img.convert('RGBA')).astype(int)
    r, g, b, al = (a[..., i] for i in range(4))
    if (al < 10).mean() < 0.01:  # sem transparência: fundo branco vira transparente
        al = np.where(a[..., :3].min(-1) > 245, 0, 255)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    # parede: cinza-escuro com leve tom quente (as sombras do render são neutras)
    m = (al > 200) & (lum > 55) & (lum < 150) & (r - b >= 4) & (r - b <= 16) & (g <= r) & (g >= b)
    m = nd.binary_closing(nd.binary_opening(m, np.ones((3, 3))), np.ones((5, 5)))
    L = 45  # só trechos retos e compridos (tira portas, cadeiras, móveis curvos)
    w = nd.binary_opening(m, np.ones((1, L))) | nd.binary_opening(m, np.ones((L, 1)))
    grosso = nd.binary_opening(w, np.ones((19, 19)))  # blocos cheios (armários) não são parede
    w = nd.binary_closing(w & ~nd.binary_dilation(grosso, np.ones((3, 3))), np.ones((3, 3)))
    lab, n = nd.label(w)
    tam = nd.sum(w, lab, range(1, n + 1))
    fica = np.zeros(n + 1, bool)
    fica[1:] = tam >= 400
    w = fica[lab]
    H, W = w.shape
    gh, gw = H // celula, W // celula
    grade = w[:gh * celula, :gw * celula].reshape(gh, celula, gw, celula).mean((1, 3)) > 0.45
    # junta em retângulos: faixas por linha, emendadas enquanto se repetem nas linhas de baixo
    rets, abertos = [], {}
    for y in range(gh + 1):
        faixas = set()
        if y < gh:
            x = 0
            while x < gw:
                if grade[y, x]:
                    x0 = x
                    while x < gw and grade[y, x]:
                        x += 1
                    faixas.add((x0, x))
                else:
                    x += 1
        novos = {k: y0 for k, y0 in abertos.items() if k in faixas}
        rets += [(k[0], y0, k[1], y) for k, y0 in abertos.items() if k not in faixas]
        for k in faixas:
            novos.setdefault(k, y)
        abertos = novos
    Q = 10000
    return [[round(x0 * celula / W * Q), round(y0 * celula / H * Q), round(x1 * celula / W * Q), round(y1 * celula / H * Q)]
            for x0, y0, x1, y1 in rets if (x1 - x0) * (y1 - y0) >= 6]


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    img = Image.open(sys.argv[1])
    if '--recorte' in sys.argv:
        img = img.crop(tuple(int(v) for v in sys.argv[sys.argv.index('--recorte') + 1].split(',')))
    lista = paredes(img)
    with open(sys.argv[2], 'w') as f:
        json.dump({'escala': 10000, 'paredes': lista}, f, separators=(',', ':'))
    print(f'{len(lista)} paredes -> {sys.argv[2]}')
