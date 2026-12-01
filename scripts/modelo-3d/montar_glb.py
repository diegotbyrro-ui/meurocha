#!/usr/bin/env python3
"""Monta um GLB leve a partir dos arquivos do simplificador (s_*.bin) e da textura original.
Uso: montar_glb.py <pasta> <textura.jpg> <saida.glb> [lado_textura=2048] [qualidade=82]"""
import io, json, struct, sys
import numpy as np
from PIL import Image

pasta, textura, saida = sys.argv[1], sys.argv[2], sys.argv[3]
lado = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
qual = int(sys.argv[5]) if len(sys.argv) > 5 else 82

pos = np.fromfile(f'{pasta}/s_pos.bin', np.float32).reshape(-1, 3)
uv = np.fromfile(f'{pasta}/s_uv.bin', np.float32).reshape(-1, 2)
nrm = np.fromfile(f'{pasta}/s_nrm.bin', np.float32).reshape(-1, 3)
idx = np.fromfile(f'{pasta}/s_idx.bin', np.uint32)
idx_t = idx.astype(np.uint16) if pos.shape[0] < 65536 else idx

im = Image.open(textura).convert('RGB')
if im.size[0] > lado:
    im = im.resize((lado, lado), Image.LANCZOS)
buf = io.BytesIO(); im.save(buf, 'JPEG', quality=qual, optimize=True, progressive=False); jpg = buf.getvalue()

partes = []
def add(b):
    off = sum(len(p) for p in partes)
    pad = (-len(b)) % 4
    partes.append(b + b'\x00' * pad)
    return off, len(b)
o_img, l_img = add(jpg)
o_pos, l_pos = add(pos.tobytes())
o_nrm, l_nrm = add(nrm.tobytes())
o_uv, l_uv = add(uv.tobytes())
o_idx, l_idx = add(idx_t.tobytes())
binario = b''.join(partes)

g = {
  'asset': {'version': '2.0', 'generator': 'Rocha R94 (simplificado a partir do modelo Tripo)'},
  'scene': 0, 'scenes': [{'nodes': [0]}],
  'nodes': [{'name': 'predio', 'mesh': 0}],
  'meshes': [{'name': 'predio', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
  'materials': [{'name': 'fachada', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.9}}],
  'textures': [{'source': 0, 'sampler': 0}],
  'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
  'images': [{'bufferView': 0, 'mimeType': 'image/jpeg'}],
  'buffers': [{'byteLength': len(binario)}],
  'bufferViews': [
    {'buffer': 0, 'byteOffset': o_img, 'byteLength': l_img},
    {'buffer': 0, 'byteOffset': o_pos, 'byteLength': l_pos, 'target': 34962},
    {'buffer': 0, 'byteOffset': o_nrm, 'byteLength': l_nrm, 'target': 34962},
    {'buffer': 0, 'byteOffset': o_uv, 'byteLength': l_uv, 'target': 34962},
    {'buffer': 0, 'byteOffset': o_idx, 'byteLength': l_idx, 'target': 34963},
  ],
  'accessors': [
    {'bufferView': 1, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
    {'bufferView': 2, 'componentType': 5126, 'count': len(nrm), 'type': 'VEC3'},
    {'bufferView': 3, 'componentType': 5126, 'count': len(uv), 'type': 'VEC2'},
    {'bufferView': 4, 'componentType': 5123 if idx_t.dtype == np.uint16 else 5125, 'count': len(idx_t), 'type': 'SCALAR'},
  ],
}
js = json.dumps(g, separators=(',', ':')).encode()
js += b' ' * ((-len(js)) % 4)
total = 12 + 8 + len(js) + 8 + len(binario)
with open(saida, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, total))
    f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
    f.write(struct.pack('<I4s', len(binario), b'BIN\x00')); f.write(binario)
print(saida, f'{total/1e6:.2f} MB', len(pos), 'vertices', len(idx)//3, 'triangulos', f'textura {len(jpg)/1e6:.2f} MB')
