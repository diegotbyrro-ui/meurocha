import {ANOTACAO_ID, COLUNAS_ANOTACAO} from '@/lib/portal-anotacoes';
import {protegerApi, respostaJson} from '@/lib/portal-guard';
import {supabaseAdmin, supabaseConfigurado} from '@/lib/portal-supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const sessao = await protegerApi(request);
  if (sessao instanceof Response) return sessao;
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!ANOTACAO_ID.test(id)) return respostaJson({erro: 'Anotação inválida.'}, 400);
  if (!supabaseConfigurado()) return respostaJson({erro: 'Anotações indisponíveis.'}, 503);

  const {data, error} = await supabaseAdmin().from('portal_anotacoes')
    .select(COLUNAS_ANOTACAO).eq('id', id).maybeSingle();
  if (error) return respostaJson({erro: 'Não foi possível abrir a anotação.'}, 503);
  if (!data) return respostaJson({erro: 'Anotação não encontrada.'}, 404);
  return respostaJson({anotacao: data});
}
