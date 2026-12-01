// Simplificador de malha (QEM, colapso de meia-aresta) que respeita costuras de UV.
// Entrada: pos.bin (float3), idx.bin (uint3), uv.bin (float2). Saída: s_pos.bin, s_uv.bin, s_nrm.bin, s_idx.bin
// Uso: ./simplificar <pasta> <triangulos_alvo>
// Costuras: vértices com a mesma posição e UV diferente ("cunhas") colapsam juntos, cada um para a cunha
// vizinha do mesmo pedaço de textura. Bordas abertas da malha ficam travadas.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>

typedef struct { int *v; int n, cap; } Lista;
static void lpush(Lista *l, int x) { if (l->n == l->cap) { l->cap = l->cap ? l->cap * 2 : 8; l->v = realloc(l->v, sizeof(int) * l->cap); } l->v[l->n++] = x; }

typedef struct { float custo; int u, v, su, sv; } Item;
static Item *heap; static long nheap = 0, capheap = 0;
static void hpush(Item it) {
  if (nheap == capheap) { capheap = capheap ? capheap * 2 : (1 << 20); heap = realloc(heap, sizeof(Item) * capheap); }
  long i = nheap++; heap[i] = it;
  while (i > 0) { long p = (i - 1) / 2; if (heap[p].custo <= heap[i].custo) break; Item t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; }
}
static Item hpop(void) {
  Item top = heap[0]; heap[0] = heap[--nheap]; long i = 0;
  for (;;) { long l = 2 * i + 1, r = l + 1, m = i;
    if (l < nheap && heap[l].custo < heap[m].custo) m = l; if (r < nheap && heap[r].custo < heap[m].custo) m = r;
    if (m == i) break; Item t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; }
  return top;
}

static float *P, *UV; static int *F; static int nW, nF, nP;
static int *pid;            // posição soldada de cada cunha
static Lista *cunhas;       // cunhas de cada posição
static Lista *facesW;       // faces de cada cunha
static char *faceViva, *posViva, *travada;
static double *Q;           // quádrica por posição (10)
static int *carimbo;
static float *PP;           // coordenada de cada posição

static void *lerArq(const char *pasta, const char *nome, long *tam) {
  char c[512]; snprintf(c, sizeof c, "%s/%s", pasta, nome); FILE *f = fopen(c, "rb"); if (!f) { perror(c); exit(1); }
  fseek(f, 0, SEEK_END); *tam = ftell(f); fseek(f, 0, SEEK_SET); void *b = malloc(*tam); fread(b, 1, *tam, f); fclose(f); return b;
}
static void gravar(const char *pasta, const char *nome, void *b, long tam) {
  char c[512]; snprintf(c, sizeof c, "%s/%s", pasta, nome); FILE *f = fopen(c, "wb"); fwrite(b, 1, tam, f); fclose(f);
}

static double custoEm(const double *q, const float *x) {
  double X = x[0], Y = x[1], Z = x[2];
  return q[0]*X*X + 2*q[1]*X*Y + 2*q[2]*X*Z + 2*q[3]*X + q[4]*Y*Y + 2*q[5]*Y*Z + 2*q[6]*Y + q[7]*Z*Z + 2*q[8]*Z + q[9];
}
static void normalFace(const float *a, const float *b, const float *c, double *n) {
  double e1[3] = { b[0]-a[0], b[1]-a[1], b[2]-a[2] }, e2[3] = { c[0]-a[0], c[1]-a[1], c[2]-a[2] };
  n[0] = e1[1]*e2[2]-e1[2]*e2[1]; n[1] = e1[2]*e2[0]-e1[0]*e2[2]; n[2] = e1[0]*e2[1]-e1[1]*e2[0];
}

// tabela hash simples para soldar posições
typedef struct { int64_t k; int v; } Par;
static int64_t chaveP(const float *p) {
  int64_t x = llround(p[0] * 1e5) + (1<<20), y = llround(p[1] * 1e5) + (1<<20), z = llround(p[2] * 1e5) + (1<<20);
  return (x << 42) ^ (y << 21) ^ z;
}

static int *vistos; static int marca = 1;

static void empurrarArestasDe(int p) {
  for (int a = 0; a < cunhas[p].n; a++) { int w = cunhas[p].v[a];
    for (int b = 0; b < facesW[w].n; b++) { int f = facesW[w].v[b]; if (!faceViva[f]) continue;
      for (int k = 0; k < 3; k++) { int q = pid[F[3*f+k]]; if (q == p || !posViva[q]) continue;
        double qs[10]; for (int t = 0; t < 10; t++) qs[t] = Q[10*p+t] + Q[10*q+t];
        if (!travada[p]) { Item it = { (float)custoEm(qs, &PP[3*q]), p, q, carimbo[p], carimbo[q] }; hpush(it); }
        if (!travada[q]) { Item it = { (float)custoEm(qs, &PP[3*p]), q, p, carimbo[q], carimbo[p] }; hpush(it); }
      } } }
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "uso: %s pasta alvo\n", argv[0]); return 1; }
  const char *pasta = argv[1]; long alvo = atol(argv[2]); long t;
  P = lerArq(pasta, "pos.bin", &t); nW = t / 12; UV = lerArq(pasta, "uv.bin", &t);
  F = lerArq(pasta, "idx.bin", &t); nF = t / 12;
  fprintf(stderr, "cunhas %d faces %d\n", nW, nF);

  // soldar posições
  long cap = 1; while (cap < 2L * nW) cap <<= 1; Par *tab = calloc(cap, sizeof(Par)); for (long i = 0; i < cap; i++) tab[i].v = -1;
  pid = malloc(sizeof(int) * nW); nP = 0;
  for (int w = 0; w < nW; w++) { int64_t k = chaveP(&P[3*w]); uint64_t h = (uint64_t)k * 0x9E3779B97F4A7C15ULL; long i = h & (cap - 1);
    while (tab[i].v >= 0 && tab[i].k != k) i = (i + 1) & (cap - 1);
    if (tab[i].v < 0) { tab[i].k = k; tab[i].v = nP++; } pid[w] = tab[i].v; }
  free(tab);
  fprintf(stderr, "posicoes %d\n", nP);
  PP = malloc(sizeof(float) * 3 * nP); cunhas = calloc(nP, sizeof(Lista));
  for (int w = 0; w < nW; w++) { memcpy(&PP[3*pid[w]], &P[3*w], 12); lpush(&cunhas[pid[w]], w); }
  facesW = calloc(nW, sizeof(Lista)); faceViva = malloc(nF); posViva = malloc(nP); travada = calloc(nP, 1);
  memset(posViva, 1, nP);
  int vivas = 0;
  for (int f = 0; f < nF; f++) { int a = pid[F[3*f]], b = pid[F[3*f+1]], c = pid[F[3*f+2]];
    faceViva[f] = (a != b && b != c && a != c); if (!faceViva[f]) continue; vivas++;
    for (int k = 0; k < 3; k++) lpush(&facesW[F[3*f+k]], f); }

  // bordas abertas na topologia soldada: aresta usada por uma face só
  { long ne = 0; int64_t *E = malloc(sizeof(int64_t) * 3L * nF);
    for (int f = 0; f < nF; f++) if (faceViva[f]) for (int k = 0; k < 3; k++) { int a = pid[F[3*f+k]], b = pid[F[3*f+(k+1)%3]]; if (a > b) { int x = a; a = b; b = x; } E[ne++] = ((int64_t)a << 32) | (uint32_t)b; }
    int cmp(const void *x, const void *y) { int64_t a = *(int64_t*)x, b = *(int64_t*)y; return a < b ? -1 : a > b; }
    qsort(E, ne, sizeof(int64_t), cmp);
    long nb = 0; for (long i = 0; i < ne; ) { long j = i; while (j < ne && E[j] == E[i]) j++; if (j - i == 1) { travada[E[i] >> 32] = 1; travada[(int)(E[i] & 0xffffffff)] = 1; nb++; } i = j; }
    free(E); fprintf(stderr, "arestas de borda %ld\n", nb); }
  for (int p = 0; p < nP; p++) if (cunhas[p].n > 4) travada[p] = 1;

  // quádricas por posição (ponderadas pela área)
  Q = calloc(10L * nP, sizeof(double));
  for (int f = 0; f < nF; f++) { if (!faceViva[f]) continue;
    int a = pid[F[3*f]], b = pid[F[3*f+1]], c = pid[F[3*f+2]]; double n[3]; normalFace(&PP[3*a], &PP[3*b], &PP[3*c], n);
    double L = sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]); if (L < 1e-20) continue; double area = L * 0.5;
    double A = n[0]/L, B = n[1]/L, C = n[2]/L, D = -(A*PP[3*a] + B*PP[3*a+1] + C*PP[3*a+2]);
    double q[10] = { A*A, A*B, A*C, A*D, B*B, B*C, B*D, C*C, C*D, D*D };
    int ps[3] = { a, b, c }; for (int k = 0; k < 3; k++) for (int t = 0; t < 10; t++) Q[10*ps[k]+t] += q[t] * area; }
  carimbo = calloc(nP, sizeof(int)); vistos = calloc(nP, sizeof(int));
  for (int p = 0; p < nP; p++) if (!travada[p]) empurrarArestasDe(p);
  fprintf(stderr, "heap inicial %ld, vivas %d\n", nheap, vivas);

  int *mapa = malloc(sizeof(int) * 64); int *vizU = malloc(sizeof(int) * 4096);
  long rej = 0, col = 0;
  while (vivas > alvo && nheap > 0) {
    Item it = hpop(); int pu = it.u, pv = it.v;
    if (!posViva[pu] || !posViva[pv] || travada[pu] || it.su != carimbo[pu] || it.sv != carimbo[pv]) continue;
    // 1) cada cunha de pu precisa de uma cunha vizinha em pv (mesmo pedaço de textura)
    int nc = cunhas[pu].n, ok = 1; if (nc > 64) continue;
    for (int a = 0; a < nc && ok; a++) { int wu = cunhas[pu].v[a]; int achou = -1;
      for (int b = 0; b < facesW[wu].n && achou < 0; b++) { int f = facesW[wu].v[b]; if (!faceViva[f]) continue;
        for (int k = 0; k < 3; k++) if (pid[F[3*f+k]] == pv) { achou = F[3*f+k]; break; } }
      if (achou < 0) ok = 0; else mapa[a] = achou; }
    if (!ok) { rej++; continue; }
    // 2) condição de ligação: vizinhos comuns de pu e pv no máximo 2
    marca++; int nviz = 0;
    for (int a = 0; a < nc; a++) { int wu = cunhas[pu].v[a]; for (int b = 0; b < facesW[wu].n; b++) { int f = facesW[wu].v[b]; if (!faceViva[f]) continue;
      for (int k = 0; k < 3; k++) { int q = pid[F[3*f+k]]; if (q != pu && vistos[q] != marca) { vistos[q] = marca; if (nviz < 4096) vizU[nviz++] = q; } } } }
    int comuns = 0; marca++;
    for (int a = 0; a < cunhas[pv].n; a++) { int wv = cunhas[pv].v[a]; for (int b = 0; b < facesW[wv].n; b++) { int f = facesW[wv].v[b]; if (!faceViva[f]) continue;
      for (int k = 0; k < 3; k++) { int q = pid[F[3*f+k]]; if (q == pv || q == pu || vistos[q] == marca) continue; vistos[q] = marca;
        for (int z = 0; z < nviz; z++) if (vizU[z] == q) { comuns++; break; } } } }
    if (comuns > 2) { rej++; continue; }
    // 3) nenhuma face pode virar ao contrário nem ficar degenerada
    for (int a = 0; a < nc && ok; a++) { int wu = cunhas[pu].v[a];
      for (int b = 0; b < facesW[wu].n && ok; b++) { int f = facesW[wu].v[b]; if (!faceViva[f]) continue;
        int temV = 0; for (int k = 0; k < 3; k++) if (pid[F[3*f+k]] == pv) temV = 1; if (temV) continue;
        float *v0[3], nv[3][3]; for (int k = 0; k < 3; k++) { int q = pid[F[3*f+k]]; v0[k] = &PP[3*q]; memcpy(nv[k], &PP[3*q], 12); if (q == pu) memcpy(nv[k], &PP[3*pv], 12); }
        double n0[3], n1[3]; normalFace(v0[0], v0[1], v0[2], n0); normalFace(nv[0], nv[1], nv[2], n1);
        double l0 = sqrt(n0[0]*n0[0]+n0[1]*n0[1]+n0[2]*n0[2]), l1 = sqrt(n1[0]*n1[0]+n1[1]*n1[1]+n1[2]*n1[2]);
        if (l1 < 1e-14 || (n0[0]*n1[0]+n0[1]*n1[1]+n0[2]*n1[2]) < 0.2 * l0 * l1) ok = 0; } }
    if (!ok) { rej++; continue; }
    // 4) aplica: cada cunha de pu vira a cunha correspondente de pv
    for (int a = 0; a < nc; a++) { int wu = cunhas[pu].v[a], wv = mapa[a];
      for (int b = 0; b < facesW[wu].n; b++) { int f = facesW[wu].v[b]; if (!faceViva[f]) continue;
        int temV = 0; for (int k = 0; k < 3; k++) if (pid[F[3*f+k]] == pv) temV = 1;
        if (temV) { faceViva[f] = 0; vivas--; continue; }
        for (int k = 0; k < 3; k++) if (F[3*f+k] == wu) F[3*f+k] = wv;
        lpush(&facesW[wv], f); }
      facesW[wu].n = 0; }
    for (int t2 = 0; t2 < 10; t2++) Q[10*pv+t2] += Q[10*pu+t2];
    posViva[pu] = 0; carimbo[pv]++; col++;
    // limpa faces mortas da lista de pv de vez em quando
    for (int a = 0; a < cunhas[pv].n; a++) { Lista *l = &facesW[cunhas[pv].v[a]]; if (l->n > 32) { int m = 0; for (int b = 0; b < l->n; b++) if (faceViva[l->v[b]]) l->v[m++] = l->v[b]; l->n = m; } }
    empurrarArestasDe(pv);
    if ((col & 0x3ffff) == 0) fprintf(stderr, "  colapsos %ld vivas %d heap %ld rejeitados %ld\n", col, vivas, nheap, rej);
  }
  fprintf(stderr, "fim: vivas %d colapsos %ld rejeitados %ld\n", vivas, col, rej);

  // compacta cunhas usadas
  int *novo = malloc(sizeof(int) * nW); for (int w = 0; w < nW; w++) novo[w] = -1; int nn = 0;
  uint32_t *I = malloc(sizeof(uint32_t) * 3L * vivas); long ni = 0;
  for (int f = 0; f < nF; f++) if (faceViva[f]) for (int k = 0; k < 3; k++) { int w = F[3*f+k]; if (novo[w] < 0) novo[w] = nn++; I[ni++] = novo[w]; }
  float *SP = malloc(12L * nn), *SU = malloc(8L * nn), *SN = calloc(3L * nn, 4);
  double *NP = calloc(3L * nP, sizeof(double));
  for (int f = 0; f < nF; f++) if (faceViva[f]) { int a = pid[F[3*f]], b = pid[F[3*f+1]], c = pid[F[3*f+2]]; double n[3]; normalFace(&PP[3*a], &PP[3*b], &PP[3*c], n);
    int ps[3] = { a, b, c }; for (int k = 0; k < 3; k++) for (int t2 = 0; t2 < 3; t2++) NP[3*ps[k]+t2] += n[t2]; }
  for (int w = 0; w < nW; w++) if (novo[w] >= 0) { int i = novo[w], p = pid[w]; memcpy(&SP[3*i], &PP[3*p], 12); memcpy(&SU[2*i], &UV[2*w], 8);
    double L = sqrt(NP[3*p]*NP[3*p]+NP[3*p+1]*NP[3*p+1]+NP[3*p+2]*NP[3*p+2]); if (L < 1e-20) L = 1;
    for (int t2 = 0; t2 < 3; t2++) SN[3*i+t2] = (float)(NP[3*p+t2] / L); }
  gravar(pasta, "s_pos.bin", SP, 12L * nn); gravar(pasta, "s_uv.bin", SU, 8L * nn); gravar(pasta, "s_nrm.bin", SN, 12L * nn); gravar(pasta, "s_idx.bin", I, 4L * ni);
  fprintf(stderr, "saida: %d vertices, %ld triangulos\n", nn, ni / 3);
  return 0;
}
