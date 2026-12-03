import { createHmac, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin, supabaseConfigurado } from '@/lib/portal-supabase';

export const runtime = 'nodejs';

function iguais(a: string, b: string) {
  const esperado = Buffer.from(a);
  const recebido = Buffer.from(b);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export function GET(request: Request) {
  const token = process.env.ROCHA_META_VERIFY_TOKEN;
  const params = new URL(request.url).searchParams;
  const challenge = params.get('hub.challenge');
  if (!token || params.get('hub.mode') !== 'subscribe' || !challenge ||
      !iguais(token, params.get('hub.verify_token') ?? '')) return new Response(null, { status: 403 });
  return new Response(challenge, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
}

type Mensagem = { id?: string; from?: string; type?: string; text?: { body?: string } };
type Notificacao = { metadata?: { phone_number_id?: string }; messages?: Mensagem[] };
type Webhook = { object?: string; entry?: { changes?: { field?: string; value?: Notificacao }[] }[] };

async function corpoLimitado(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const partes: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(partes, bytes);
    bytes += value.byteLength;
    if (bytes > 256 * 1024) {
      await reader.cancel();
      return null;
    }
    partes.push(value);
  }
}

export async function POST(request: Request) {
  const secret = process.env.ROCHA_META_APP_SECRET;
  const numero = process.env.ROCHA_META_PHONE_NUMBER_ID;
  if (!secret || !numero || !supabaseConfigurado()) return new Response(null, { status: 503 });
  const assinatura = request.headers.get('x-hub-signature-256') ?? '';
  if (!/^sha256=[a-f0-9]{64}$/.test(assinatura)) return new Response(null, { status: 401 });
  const raw = await corpoLimitado(request);
  if (!raw) return new Response(null, { status: 413 });
  const esperado = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  if (!iguais(esperado, assinatura)) return new Response(null, { status: 401 });

  let webhook: Webhook;
  try { webhook = JSON.parse(raw.toString('utf8')); } catch { return new Response(null, { status: 400 }); }
  if (webhook?.object !== 'whatsapp_business_account') return new Response(null, { status: 400 });
  const mensagens = new Map<string, { meta_id: string; remetente: string; tipo: string; texto: string | null }>();
  for (const item of webhook.entry ?? []) {
    for (const mudanca of item.changes ?? []) {
      const valor = mudanca.value;
      if (mudanca.field !== 'messages' || valor?.metadata?.phone_number_id !== numero) continue;
      for (const m of valor.messages ?? []) {
        if (typeof m.id !== 'string' || !m.id || m.id.length > 256 || typeof m.from !== 'string' || !/^\d{7,20}$/.test(m.from)) continue;
        const tipo = typeof m.type === 'string' ? m.type.slice(0, 40) : 'desconhecido';
        mensagens.set(m.id, {
          meta_id: m.id, remetente: m.from, tipo,
          texto: tipo === 'text' && typeof m.text?.body === 'string' ? m.text.body.slice(0, 4096).replaceAll('\0', '') : null,
        });
      }
    }
  }
  if (!mensagens.size) return new Response(null, { status: 200 });
  const { error } = await supabaseAdmin().from('secretaria_whatsapp_inbox')
    .upsert([...mensagens.values()], { onConflict: 'meta_id', ignoreDuplicates: true });
  return new Response(null, { status: error ? 503 : 200 });
}
