// R90 - Leitura do corpo JSON com limite de tamanho (rotas do espelho de vendas).
export async function lerCorpo(request: Request, limite = 40 * 1024): Promise<Record<string, unknown> | null> {
  const tamanho = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(tamanho) && tamanho > limite) return null;
  const texto = await request.text();
  if (new TextEncoder().encode(texto).length > limite) return null;
  try {
    const dados = JSON.parse(texto);
    return dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  } catch {
    return {};
  }
}
