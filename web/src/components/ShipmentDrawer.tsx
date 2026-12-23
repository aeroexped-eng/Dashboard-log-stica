import { useEffect } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  Package,
  Truck,
  X,
} from 'lucide-react';
import type { ShipmentRecord } from '../domain/types.ts';
import {
  formatCurrencyFull,
  formatDateBr,
  formatDecimal,
  formatPercent,
} from '../domain/format.ts';

interface ShipmentDrawerProps {
  shipment: ShipmentRecord | null;
  onClose: () => void;
}

function StatusBadge({ value }: { value: string }) {
  let cls = 'bg-[#F1F5F9] text-[#334155] border-[#E2E8F0]';
  if (['Antes do Prazo', 'No prazo', 'Entregue', 'Encerrado', 'Fechada'].includes(value)) {
    cls = 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]';
  } else if (['Atrasado', 'Em trânsito fora do prazo', 'Apreendida', 'Devolvida', 'Aberta'].includes(value)) {
    cls = 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
  } else if (['Em Transporte', 'Em trânsito no prazo', 'Reentrega'].includes(value)) {
    cls = 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {value}
    </span>
  );
}

export function ShipmentDrawer({ shipment, onClose }: ShipmentDrawerProps) {
  useEffect(() => {
    if (!shipment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shipment, onClose]);

  if (!shipment) return null;

  const timeline = [
    {
      label: 'Emissão NF-e',
      date: shipment.emissaoNfe,
      meta: `Coleção ${shipment.colecao}`,
      done: Boolean(shipment.emissaoNfe),
    },
    {
      label: 'Embarque',
      date: shipment.embarque,
      meta:
        shipment.expedicao !== null
          ? `${shipment.expedicao} dia(s) útil(eis) de expedição`
          : undefined,
      done: Boolean(shipment.embarque),
    },
    {
      label: 'Emissão CT-e',
      date: shipment.emissaoCte,
      meta: shipment.cteDias !== null ? `${shipment.cteDias} d pós-embarque` : undefined,
      done: Boolean(shipment.emissaoCte),
    },
    {
      label: 'Previsão (Prazo)',
      date: shipment.prazo,
      meta: shipment.qtdPrazo !== null ? `Prazo contratado: ${shipment.qtdPrazo} d` : 'Sem previsão',
      done: Boolean(shipment.prazo),
    },
    {
      label: 'Entrega Realizada',
      date: shipment.entrega,
      meta:
        shipment.leadtime !== null
          ? `Lead time: ${shipment.leadtime} dia(s) útil(eis)`
          : 'Aguardando baixa',
      done: Boolean(shipment.entrega),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1F33]/40"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes da NF-e ${shipment.nfe}`}
      onClick={onClose}
    >
      <aside
        className="w-full max-w-lg bg-white h-full border-l border-[#CBD5E1] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B1F33] text-white flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="text-[11px] uppercase tracking-[0.08em] text-[#94A3B8] font-medium">
              Nota Fiscal Eletrônica
            </div>
            <h2 className="text-[20px] font-bold font-tabular mt-0.5">
              NF-e {shipment.nfe}
            </h2>
            <p className="text-[12.5px] text-[#CBD5E1] mt-0.5 line-clamp-1">
              {shipment.cliente || 'Cliente não informado'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="w-8 h-8 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scroll px-5 py-4 space-y-5">
          {/* Status Pills */}
          <div className="flex flex-wrap gap-2">
            <StatusBadge value={shipment.status1} />
            <StatusBadge value={shipment.status2} />
            <StatusBadge value={shipment.status3} />
            {shipment.situacao && <StatusBadge value={`Ocorrência: ${shipment.situacao}`} />}
          </div>

          {/* Financial & Cargo grid */}
          <section className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Valor Faturado</div>
              <div className="text-[14px] font-bold font-tabular text-[#0B1F33] mt-0.5">
                {formatCurrencyFull(shipment.valorFaturado)}
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Frete</div>
              <div className="text-[14px] font-bold font-tabular text-[#0B1F33] mt-0.5">
                {formatCurrencyFull(shipment.frete)}
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">% Frete</div>
              <div className="text-[14px] font-bold font-tabular text-[#0B1F33] mt-0.5">
                {shipment.percentual !== null ? formatPercent(shipment.percentual) : '—'}
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Volumes / Peças</div>
              <div className="text-[13px] font-semibold font-tabular text-[#0F172A] mt-0.5">
                {shipment.volumes} vol • {shipment.qtdPecas} pçs
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Peso Real</div>
              <div className="text-[13px] font-semibold font-tabular text-[#0F172A] mt-0.5">
                {formatDecimal(shipment.peso, 1)} kg
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-2.5">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Peso Cubado</div>
              <div className="text-[13px] font-semibold font-tabular text-[#0F172A] mt-0.5">
                {formatDecimal(shipment.pesoCubado, 1)} kg
              </div>
            </div>
          </section>

          {/* Timeline */}
          <section>
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5 mb-3">
              <Calendar className="w-3.5 h-3.5" />
              Linha do Tempo da Entrega
            </h3>
            <ol className="relative border-l border-[#CBD5E1] ml-2 space-y-3">
              {timeline.map((step) => (
                <li key={step.label} className="ml-4">
                  <span
                    className={`absolute -left-[6.5px] w-3 h-3 rounded-full border-2 border-white ${
                      step.done ? 'bg-[#0F766E]' : 'bg-[#CBD5E1]'
                    }`}
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#0F172A]">{step.label}</span>
                    <span className="text-[12px] font-tabular font-medium text-[#334155]">
                      {formatDateBr(step.date)}
                    </span>
                  </div>
                  {step.meta && (
                    <div className="text-[11px] text-[#64748B] mt-0.5">{step.meta}</div>
                  )}
                </li>
              ))}
            </ol>
          </section>

          {/* Occurrence Box */}
          {shipment.hasOcorrencia && (
            <section className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5">
              <h3 className="text-[12px] font-bold text-[#991B1B] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Registro de Ocorrência ({shipment.status3})
              </h3>
              <dl className="grid grid-cols-2 gap-y-2 gap-x-3 mt-2.5 text-[12px]">
                <div>
                  <dt className="text-[#991B1B]/70 text-[10.5px] uppercase font-semibold">Data Ocorrência</dt>
                  <dd className="font-tabular font-semibold text-[#7F1D1D]">{formatDateBr(shipment.dataOcorrencia)}</dd>
                </div>
                <div>
                  <dt className="text-[#991B1B]/70 text-[10.5px] uppercase font-semibold">Data Resolução</dt>
                  <dd className="font-tabular font-semibold text-[#7F1D1D]">{formatDateBr(shipment.dataResolucao)}</dd>
                </div>
                <div>
                  <dt className="text-[#991B1B]/70 text-[10.5px] uppercase font-semibold">Dias até Resolução</dt>
                  <dd className="font-tabular font-semibold text-[#7F1D1D]">
                    {shipment.qtdDiasOcorrencia !== null ? `${shipment.qtdDiasOcorrencia} dia(s)` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#991B1B]/70 text-[10.5px] uppercase font-semibold">Situação</dt>
                  <dd className="font-semibold text-[#7F1D1D]">{shipment.situacao ?? '—'}</dd>
                </div>
              </dl>
              {shipment.observacao && (
                <p className="mt-2.5 pt-2 border-t border-[#FECACA] text-[12px] text-[#7F1D1D]">
                  {shipment.observacao}
                </p>
              )}
            </section>
          )}

          {/* Carrier & Destination details */}
          <section className="space-y-2.5 text-[12.5px]">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              Transporte &amp; Destino
            </h3>
            <dl className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Transportadora</dt>
                <dd className="font-semibold text-[#0F172A] text-right">
                  {shipment.transportadora} ({shipment.modal})
                </dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B] flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Destino
                </dt>
                <dd className="font-semibold text-[#0F172A] text-right">
                  {shipment.cidade} / {shipment.uf} ({shipment.regiao})
                </dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Tipo de Localidade</dt>
                <dd className="font-medium text-[#0F172A]">{shipment.tipoLocalidade}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Representante</dt>
                <dd className="font-medium text-[#0F172A] text-right">{shipment.representante}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Razão Social Rep.</dt>
                <dd className="text-[#334155] text-right text-[11.5px]">{shipment.razaoSocialRep || '—'}</dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B] flex items-center gap-1">
                  <Package className="w-3 h-3" /> CNPJ / Cód. Cliente
                </dt>
                <dd className="font-tabular text-[#0F172A] text-right text-[11.5px]">
                  {shipment.cnpj || '—'} ({shipment.codCli || '—'})
                </dd>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">CFOP / Operação</dt>
                <dd className="font-medium text-[#0F172A] flex items-center gap-1">
                  {shipment.cfop === 'Venda' && <CheckCircle2 className="w-3 h-3 text-[#0F766E]" />}
                  {shipment.cfop}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </aside>
    </div>
  );
}
