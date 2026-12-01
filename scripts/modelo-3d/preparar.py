#!/usr/bin/env python3
"""R94 - Passo 1: extrai a malha e a textura de um GLB de malha única (ex.: gerado pelo Tripo).
Uso: preparar.py <modelo.glb> <pasta_de_trabalho>
Gera pos.bin, idx.bin, uv.bin e textura.jpg na pasta (usados por simplificar e montar_glb.py)."""
import json, os, struct, sys
import numpy as np

glb, pasta = sys.argv[1], sys.argv[2]
os.makedirs(pasta, exist_ok=True)
d = open(glb, 'rb').read()
assert d[:4] == b'glTF', 'não é um GLB'
cl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + cl])
off = 20 + cl + 8
assert len(j['meshes']) == 1 and len(j['meshes'][0]['primitives']) == 1, 'este passo espera uma malha só'
prim = j['meshes'][0]['primitives'][0]

def acc(i, dt, n):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    o = off + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.frombuffer(d, dtype=dt, count=a['count'] * n, offset=o)
    return arr.reshape(a['count'], n) if n > 1 else arr

pos = acc(prim['attributes']['POSITION'], np.float32, 3)
uv = acc(prim['attributes']['TEXCOORD_0'], np.float32, 2)
ia = j['accessors'][prim['indices']]
idx = acc(prim['indices'], {5125: np.uint32, 5123: np.uint16}[ia['componentType']], 1).astype(np.uint32)
pos.astype(np.float32).tofile(f'{pasta}/pos.bin'); uv.astype(np.float32).tofile(f'{pasta}/uv.bin'); idx.tofile(f'{pasta}/idx.bin')
img = j['images'][j['textures'][j['materials'][prim.get('material', 0)]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
bv = j['bufferViews'][img['bufferView']]
open(f'{pasta}/textura.jpg', 'wb').write(d[off + bv.get('byteOffset', 0): off + bv.get('byteOffset', 0) + bv['byteLength']])
print(f'{len(pos)} vértices, {len(idx)//3} triângulos, medidas min {pos.min(0).round(3)} max {pos.max(0).round(3)}')
