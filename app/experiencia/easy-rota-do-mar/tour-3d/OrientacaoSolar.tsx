'use client';

import Image from 'next/image';

const latitudeDoEmpreendimento = -9.60;
const radianos = Math.PI / 180;
const diaLocal = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Maceio', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaExibido = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Maceio', dateStyle: 'long' });

export default function OrientacaoSolar() {
  const hoje = new Date();
  const data = Object.fromEntries(diaLocal.formatToParts(hoje).map(({ type, value }) => [type, value]));
  const ano = Number(data.year);
  const dias = (Date.UTC(ano + 1, 0, 1) - Date.UTC(ano, 0, 1)) / 86400000;
  const diaDoAno = (Date.UTC(ano, Number(data.month) - 1, Number(data.day)) - Date.UTC(ano, 0, 1)) / 86400000;
  const g = 2 * Math.PI * diaDoAno / dias;
  // Aproximação diária de declinação solar da NOAA, com nascer/pôr no horizonte a −0,833°.
  const declinacao = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const lat = latitudeDoEmpreendimento * radianos;
  const horizonte = -0.833 * radianos;
  const nascer = Math.acos((Math.sin(declinacao) - Math.sin(lat) * Math.sin(horizonte))
    / (Math.cos(lat) * Math.cos(horizonte))) / radianos;
  const por = 360 - nascer;
  const ponto = (azimute: number) => ({
    left: `${50 + 43 * Math.sin(azimute * radianos)}%`,
    top: `${50 - 43 * Math.cos(azimute * radianos)}%`,
  });

  return <>
    <div className="rota-tour-bussola" role="img" aria-label="Implantação com norte para cima. Nascente à direita e poente à esquerda.">
      <span className="rota-tour-norte">N</span>
      <span className="rota-tour-sul">S</span>
      <span className="rota-tour-leste">L</span>
      <span className="rota-tour-oeste">O</span>
      <div className="rota-tour-mapa">
        <Image src="/experiencia/easy-rota-do-mar/tour-cinematografico/implantacao-norte.webp" alt="" fill unoptimized />
      </div>
      <span className="rota-tour-sol-ponto nascente" style={ponto(nascer)} />
      <span className="rota-tour-sol-ponto poente" style={ponto(por)} />
    </div>
    <dl className="rota-tour-azimutes">
      <div><dt><i className="rota-tour-sol-ponto nascente" /> Nascente</dt><dd>{Math.round(nascer)}°</dd></div>
      <div><dt><i className="rota-tour-sol-ponto poente" /> Poente</dt><dd>{Math.round(por)}°</dd></div>
    </dl>
    <p className="rota-tour-nota">Direções aproximadas no horizonte em Maceió, em {diaExibido.format(hoje)}. Os ângulos variam ao longo do ano.</p>
  </>;
}
