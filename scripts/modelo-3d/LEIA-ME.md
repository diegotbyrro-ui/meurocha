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

## Planta do pavimento tipo (R96)

1. Exporte a planta humanizada do pavimento tipo com fundo transparente (PNG/TIFF), vista de cima, com a frente embaixo.
2. Recorte no contorno do prédio e salve em WebP com ~2400 px de largura em `public/experiencia/<empreendimento>/planta-andar.webp`.
3. Em `lib/espelho-plantas-andar.mjs`, crie a entrada do empreendimento: tamanho da imagem, número de finais, a faixa `corpo`
   (de que altura a que altura da imagem vai o corpo do prédio, sem varandas) e o polígono de cada final em frações (0 a 1).
4. Em `lib/espelho-modelos.mjs`, preencha `colunas` com a largura de cada apartamento (frações da largura da torre).
5. Rode `node --test tests/espelho-planta-andar-r96.test.mjs`: ele confere sobreposição, lado da frente e se as caixas do 3D caem no apartamento certo.

## Miniaturas do portal

- Eco Vittá: `python3 scripts/modelo-3d/eco_vitta.py` (Python + numpy + Pillow, sem Blender) grava `public/portal/empreendimentos/eco-vitta.glb`.
  Baseado nos renders da galeria (estacionamento, portaria, boulevard) e na implantação: duas metades de 4 aptos
  desencontradas, térreo + 4. Cores em `ACABAMENTOS`; sequência de painéis em `FRENTE`/`FUNDOS`. As texturas
  (reboco, telha, grama, piso, folhagem, coqueiro e esquadrias acesas/apagadas) são desenhadas no próprio script.
  A luz de fim de tarde do card fica em `cenario`, no cadastro do modelo em `lib/miniatura-empreendimento.mjs`.
