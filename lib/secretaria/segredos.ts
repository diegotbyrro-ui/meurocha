import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function chave() {
  const valor = process.env.ROCHA_SECRETARIA_ENCRYPTION_KEY ?? '';
  return /^[a-f0-9]{64}$/i.test(valor) ? Buffer.from(valor, 'hex') : null;
}

export function criptografiaDisponivel() {
  return Boolean(chave());
}

export function cifrar(texto: string, contexto: string) {
  const segredo = chave();
  if (!segredo) throw new Error('Criptografia da Secretaria indisponível.');
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', segredo, iv);
  cifra.setAAD(Buffer.from(contexto));
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return [iv, cifra.getAuthTag(), dados].map(x => x.toString('base64url')).join('.');
}

export function decifrar(valor: string, contexto: string) {
  const segredo = chave();
  if (!segredo) throw new Error('Criptografia da Secretaria indisponível.');
  const partes = valor.split('.');
  if (partes.length !== 3) throw new Error('Segredo inválido.');
  const [iv, tag, dados] = partes.map(x => Buffer.from(x, 'base64url'));
  const cifra = createDecipheriv('aes-256-gcm', segredo, iv, { authTagLength: 16 });
  cifra.setAAD(Buffer.from(contexto));
  cifra.setAuthTag(tag);
  return Buffer.concat([cifra.update(dados), cifra.final()]).toString('utf8');
}
