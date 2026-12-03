'use client';

import { useMemo } from 'react';
import { horarioLocal, somarDias, type Agenda, type Evento, type Visao } from '@/lib/secretaria/agenda';

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const diaLongo = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });
const data = (dia: string) => new Date(`${dia}T12:00:00Z`);

function instanteCivil(valor: string) {
  return valor.length === 10 ? `${valor}T00:00` : horarioLocal(valor);
}

export default function Calendario({ de, ate, dia, visao, hoje, eventos, agendas, selecionarDia, abrirEvento }: {
  de: string; ate: string; dia: string; visao: Visao; hoje: string; eventos: Evento[];
  agendas: Agenda[]; selecionarDia: (d: string) => void; abrirEvento: (e: Evento) => void;
}) {
  const porDia = useMemo(() => {
    const lista = new Map<string, Evento[]>();
    const datas = eventos.map(e => ({ evento: e, inicio: instanteCivil(e.inicio), fim: instanteCivil(e.fim) }));
    for (let d = de; d < ate; d = somarDias(d, 1)) {
      const seguinte = somarDias(d, 1);
      lista.set(d, datas.filter(e => e.inicio < `${seguinte}T00:00` && e.fim > `${d}T00:00`).map(e => e.evento));
    }
    return lista;
  }, [de, ate, eventos]);
  const porId = new Map(agendas.map(a => [a.id, a]));

  function etiqueta(e: Evento, d: string) {
    const agenda = porId.get(e.agendaId);
    const horario = e.diaInteiro ? 'Dia inteiro' : instanteCivil(e.inicio).startsWith(d)
      ? instanteCivil(e.inicio).slice(11) : 'Continua';
    return <button className="secretaria-etiqueta" type="button" key={`${e.agendaId}:${e.id}`}
      data-cor={agenda?.cor} onClick={() => abrirEvento(e)} title={`${horario} · ${e.titulo} · ${agenda?.nome ?? ''}`}>
      <small>{horario}</small><strong>{e.titulo}</strong>
      {visao === 'dia' && <span>{agenda?.nome}{e.local ? ` · ${e.local}` : ''}</span>}
    </button>;
  }

  if (visao === 'dia') {
    const lista = porDia.get(dia) ?? [];
    return <section className="secretaria-dia" aria-label={diaLongo.format(data(dia))}>
      <h3>{diaLongo.format(data(dia))}</h3>
      {lista.length ? <div>{lista.map(e => etiqueta(e, dia))}</div>
        : <p className="secretaria-vazio">Nenhum compromisso neste dia.</p>}
    </section>;
  }

  return <div className="secretaria-grade-scroll">
    <div className="secretaria-grade" data-visao={visao} aria-label={visao === 'mes' ? 'Calendário mensal' : 'Calendário semanal'}>
      {diasSemana.map(nome => <div className="secretaria-diasemana" key={nome}>{nome}</div>)}
      {[...porDia].map(([d, lista]) => {
        const limite = visao === 'mes' ? 3 : 12;
        return <section key={d} data-dia={d} data-hoje={d === hoje}
          data-outromes={visao === 'mes' && d.slice(0, 7) !== dia.slice(0, 7)} className="secretaria-celula">
          <button type="button" className="secretaria-numero-dia" aria-label={`Abrir ${diaLongo.format(data(d))}`}
            aria-current={d === hoje ? 'date' : undefined} onClick={() => selecionarDia(d)}>{Number(d.slice(8, 10))}</button>
          <div className="secretaria-etiquetas">
            {lista.slice(0, limite).map(e => etiqueta(e, d))}
            {lista.length > limite && <button type="button" className="secretaria-mais" onClick={() => selecionarDia(d)}>+{lista.length - limite}</button>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}
