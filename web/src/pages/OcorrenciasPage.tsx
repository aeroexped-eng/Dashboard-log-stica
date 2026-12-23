import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard.tsx';
import { KpiCard } from '../components/KpiCard.tsx';
import { aggregateOcorrencias } from '../domain/logisticsRules.ts';
import {
  formatCompactCurrency,
  formatCurrencyFull,
  formatDecimal,
  formatInt,
} from '../domain/format.ts';
import type { DashboardFilters, ShipmentRecord } from '../domain/types.ts';

interface OcorrenciasPageProps {
  records: ShipmentRecord[];
  onToggleFilter: (field: keyof DashboardFilters, value: string) => void;
}

const tooltipStyle = {
  backgroundColor: '#0B1F33',
  border: '1px solid #1E3A54',
  borderRadius: '6px',
  color: '#FFFFFF',
  fontSize: '12px',
  padding: '8px 10px',
};

export function OcorrenciasPage({ records, onToggleFilter }: OcorrenciasPageProps) {
  const data = useMemo(() => aggregateOcorrencias(records), [records]);

  if (data.totalCte === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center panel-enter">
        <h2 className="text-[16px] font-bold text-[#0B1F33]">Nenhuma ocorrência registrada neste filtro</h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Ajuste os filtros superiores ou registre exceções na aba <strong>Lancamento_Ocorrencias</strong> do Excel unificado.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 panel-enter">
      {/* KPIs */}
      <section aria-label="Indicadores de ocorrências" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          variant="light"
          label="Total Faturado em Ocorrências"
          value={formatCompactCurrency(data.totalFaturado)}
          sublabel={formatCurrencyFull(data.totalFaturado)}
          tone="alert"
        />
        <KpiCard
          variant="light"
          label="Total de CT-e com Ocorrência"
          value={formatInt(data.totalCte)}
          sublabel="Notas com ocorrência registrada"
          tone="warn"
        />
        <KpiCard
          variant="light"
          label="Situação: Fechadas / Abertas"
          value={`${formatInt(data.fechadas)} / ${formatInt(data.abertas)}`}
          sublabel={data.abertas > 0 ? `${data.abertas} pendente(s) de resolução` : 'Todas encerradas'}
          tone={data.abertas > 0 ? 'alert' : 'good'}
        />
        <KpiCard
          variant="light"
          label="Tempo Médio de Resolução"
          value={`${formatDecimal(data.mediaDiasResolucao, 1)} d`}
          sublabel="Dias corridos (Ocorrência → Resolução)"
        />
      </section>

      {/* Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <ChartCard
          title="Quantidade de NF-es por Dias até Resolução"
          subtitle="Distribuição do tempo de tratativa das ocorrências"
          className="lg:col-span-6"
          bodyHeightClass="h-[245px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.porDias} margin={{ top: 14, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="dia" tick={{ fontSize: 10.5, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 10.5, fill: '#475569' }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(v) => `${v} dia(s)`}
                formatter={(val: number) => [`${formatInt(val)} NFs`, 'Ocorrências']}
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#0F4C81"
                fill="#0284C7"
                fillOpacity={0.18}
                strokeWidth={2}
                dot={{ r: 2.5 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Ocorrências por Status de Entrega"
          subtitle="Classificação final (Status 2)"
          className="lg:col-span-3"
          bodyHeightClass="h-[245px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.porStatus2} margin={{ top: 18, right: 8, left: -20, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: '#0F172A' }}
                interval={0}
                angle={-15}
                textAnchor="end"
              />
              <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatInt(v), 'NFs']} />
              <Bar
                dataKey="count"
                radius={[3, 3, 0, 0]}
                barSize={32}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(entry) => {
                  if (entry?.name) onToggleFilter('status2', entry.name);
                }}
              >
                {data.porStatus2.map((s) => (
                  <Cell
                    key={s.name}
                    fill={
                      s.name === 'Atrasado'
                        ? '#B91C1C'
                        : s.name === 'Em Transporte'
                        ? '#D97706'
                        : '#0F766E'
                    }
                  />
                ))}
                <LabelList dataKey="count" position="top" style={{ fontSize: '10.5px', fill: '#0B1F33', fontWeight: 700 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Situação das Ocorrências"
          subtitle="Fechadas x Abertas"
          className="lg:col-span-3"
          bodyHeightClass="h-[245px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.porSituacao} margin={{ top: 18, right: 8, left: -20, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#0F172A' }} />
              <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatInt(v), 'NFs']} />
              <Bar dataKey="count" radius={[3, 3, 0, 0]} barSize={44} isAnimationActive={false}>
                {data.porSituacao.map((s) => (
                  <Cell key={s.name} fill={s.name === 'Aberta' ? '#B91C1C' : '#0B1F33'} />
                ))}
                <LabelList dataKey="count" position="top" style={{ fontSize: '11px', fill: '#0B1F33', fontWeight: 700 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <ChartCard
          title="Ocorrências por UF"
          subtitle="Clique para filtrar estado"
          className="lg:col-span-4"
          bodyHeightClass="h-[260px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.porUf.slice(0, 12)} layout="vertical" margin={{ top: 4, right: 34, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="uf" width={40} interval={0} tick={{ fontSize: 10, fill: '#0F172A', fontWeight: 600 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatInt(v), 'Ocorrências']} />
              <Bar
                dataKey="count"
                fill="#0F4C81"
                radius={[0, 3, 3, 0]}
                barSize={14}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(entry) => {
                  if (entry?.uf) onToggleFilter('ufs', entry.uf);
                }}
              >
                <LabelList dataKey="count" position="right" style={{ fontSize: '10px', fill: '#334155', fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Quantidade de NF-es por Representante"
          subtitle="Top representantes com ocorrências"
          className="lg:col-span-4"
          bodyHeightClass="h-[260px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.porRepresentante.slice(0, 12)}
              layout="vertical"
              margin={{ top: 4, right: 34, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="representante"
                width={118}
                interval={0}
                tick={{ fontSize: 9.5, fill: '#0F172A' }}
                tickFormatter={(v: string) => (v.length > 17 ? `${v.slice(0, 16)}…` : v)}
              />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatInt(v), 'Ocorrências']} />
              <Bar
                dataKey="count"
                fill="#0B1F33"
                radius={[0, 3, 3, 0]}
                barSize={14}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(entry) => {
                  if (entry?.representante) onToggleFilter('representantes', entry.representante);
                }}
              >
                <LabelList dataKey="count" position="right" style={{ fontSize: '10px', fill: '#334155', fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Quantidade de NF-es por Transportadora"
          subtitle="Eixo corrigido • clique para filtrar"
          className="lg:col-span-4"
          bodyHeightClass="h-[260px]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.porTransportadora.slice(0, 12)}
              layout="vertical"
              margin={{ top: 4, right: 34, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="transportadora"
                width={102}
                interval={0}
                tick={{ fontSize: 10, fill: '#0F172A' }}
              />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatInt(v), 'Ocorrências']} />
              <Bar
                dataKey="count"
                fill="#B91C1C"
                radius={[0, 3, 3, 0]}
                barSize={14}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(entry) => {
                  if (entry?.transportadora) onToggleFilter('transportadoras', entry.transportadora);
                }}
              >
                <LabelList dataKey="count" position="right" style={{ fontSize: '10px', fill: '#334155', fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}
