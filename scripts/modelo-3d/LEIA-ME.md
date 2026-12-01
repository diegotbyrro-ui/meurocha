# Modelo 3D do prédio para o espelho de vendas (R94)

O GLB que vem do gerador (Tripo) é pesado demais para a web (o do Easy Rota do Mar tinha 58 MB e 1,9 milhão
de triângulos). Estes três passos deixam o arquivo com ~4 MB sem perder o visual (a textura não muda de lugar:
as costuras de UV são respeitadas).

```bash
cd scripts/modelo-3d
gcc -O2 -o simplificar simplificar.c -lm               # uma vez
python3 preparar.py ~/Downloads/predio.glb /tmp/predio  # 1. extrai malha e textura
./simplificar /tmp/predio 110000                        # 2. reduz para 110 mil triângulos (~1 min)
python3 montar_glb.py /tmp/predio /tmp/predio/textura.jpg ../../public/experiencia/<empreendimento>/predio-3d.glb 2048 82
```
Precisa de Python 3 com numpy e Pillow.

Depois, em `lib/espelho-modelos.mjs`, cadastre o modelo: endereço do arquivo, altura do térreo e da cobertura,
o retângulo de cada torre (x e z), o lado da frente e a coluna central. É isso que posiciona as caixas coloridas
de cada apartamento e o R da Rocha (`public/experiencia/easy-rota-do-mar/rocha-r.png`) no topo.
