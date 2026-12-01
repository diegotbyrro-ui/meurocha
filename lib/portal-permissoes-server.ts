import { redirect } from 'next/navigation';
import type { SessaoPortal } from '@/lib/portal-rocha-auth';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';
import { areasEfetivas, ehAdmin, pode, padraoDoSetor } from '@/lib/portal-permissoes.mjs';
import { perfilDaPessoa } from '@/lib/portal-permissoes-repo.mjs';

// R93 - Permissões no servidor: perfil de quem está logado, com cache curto.
// Mudanças em Configurações valem na hora nesta instância (esquecerPerfil) e em até 30 s nas outras.

export type Perfil = { id: string; setor: string; admin: boolean; areas: Record<string, boolean> };

const CACHE_MS = 30_000;
const cache = new Map<string, { perfil: Perfil; ate: number }>();

/** Perfil da sessão. Corretor não tem perfil (usa as regras de lib/portal-acesso.mjs). */
export async function perfilDe(sessao: SessaoPortal | null): Promise<Perfil | null> {
  if (!sessao || sessao.t !== 'equipe') return null;
  const guardado = cache.get(sessao.id);
  if (guardado && guardado.ate > Date.now()) return guardado.perfil;
  let perfil: Perfil;
  if (!supabaseConfigurado()) {
    // Sem banco (prévia local): vale o padrão do setor que está na sessão.
    const setor = sessao.setor || 'equipe';
    perfil = { id: sessao.id, setor, admin: ehAdmin(setor), areas: areasEfetivas(setor) };
  } else {
    const r: { ok: boolean; perfil?: Perfil } = await perfilDaPessoa(supabaseAdmin(), sessao.id);
    // Se o banco falhar, não abre nada além do padrão do setor da sessão (e nunca vira administrador).
    perfil = r.ok && r.perfil
      ? { id: r.perfil.id, setor: r.perfil.setor, admin: r.perfil.admin, areas: r.perfil.areas }
      : { id: sessao.id, setor: sessao.setor || 'equipe', admin: false, areas: { ...padraoDoSetor('equipe'), financeiro_ver: false, financeiro_editar: false, equipe: false } };
    if (!r.ok) return perfil; // não guarda erro no cache
  }
  cache.set(sessao.id, { perfil, ate: Date.now() + CACHE_MS });
  return perfil;
}

/** Apaga o cache (todos ou uma pessoa) depois de mudar permissões ou setor. */
export function esquecerPerfil(id?: string) {
  if (id) cache.delete(id); else cache.clear();
}

/** Para páginas: confere a área e manda para o início com aviso se não puder. */
export async function exigirArea(sessao: SessaoPortal, area: string): Promise<Perfil> {
  const perfil = await perfilDe(sessao);
  if (!perfil || !pode(perfil, area)) redirect('/portal?aviso=sem-permissao');
  return perfil;
}
