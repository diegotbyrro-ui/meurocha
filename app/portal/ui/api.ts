// Chamada às APIs do portal com mensagens de erro em português. Usada pelas telas do financeiro e das configurações.

export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };

/** Chama uma API do portal e devolve { ok, dados } ou { ok: false, erro } em português. */
export async function chamar<T>(url: string, init?: RequestInit): Promise<Resposta<T>> {
  try {
    const r = await fetch(url, {
      credentials: 'same-origin', cache: 'no-store', ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    });
    let corpo: unknown = null;
    try { corpo = await r.json(); } catch { corpo = null; }
    const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>;
    if (!r.ok) return { ok: false, erro: typeof obj.erro === 'string' ? obj.erro : 'Não foi possível concluir agora.' };
    return { ok: true, dados: obj as T };
  } catch {
    return { ok: false, erro: 'Sem conexão. Confira a internet e tente de novo.' };
  }
}
