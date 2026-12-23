import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard.tsx';
import { KpiCard } from '../components/KpiCard.tsx';
import { aggregateColecao } from '../domain/logisticsRules.ts';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatCurrencyFull,
  formatDecimal,
  formatInt,
  formatPercent,
  formatPercentValue,
} from '../domain/format.ts';
import type { DashboardFilters, ShipmentRecord } from '../domain/types.ts';

interface ColecaoPageProps {
  records: ShipmentRecord[];
  onToggleFilter: (field: keyof DashboardFilters, value: string) => void;
}

const COLLECTION_COLORS: Record<string, string> = {
  '49': '#0284C7',
  '50': '#0F4C81',
  '51': '#0B1F33',
};
const FALLBACK_SERIES_COLORS = ['#0284C7', '#0F4C81', '#0B1F33', '#0F766E', '#D97706', '#64748B'];

function getColColor(col: string, idx: number): string {
  return COLLECTION_COLORS[col] || FALLBACK_SERIES_COLORS[idx % FALLBACK_SERIES_COLORS.length];
}

const STATUS1_COLORS: Record<string, string> = {
  Encerrado: '#0F766E',
  'Em trânsito no prazo': '#0284C7',
  'Em trânsito fora do prazo': '#D97706',
};

const STATUS2_COLORS: Record<string, string> = {
  'Antes do Prazo': '#0F766E',
  'No prazo': '#15803D',
  Atrasado: '#B91C1C',
  'Em Transporte': '#0284C7',
};

const STATUS3_COLORS: Record<string, string> = {
  Entregue: '#0F766E',
  'Sem ocorrência': '#64748B',
  Devolvida: '#B91C1C',
  Apreendida: '#991B1B',
  Reentrega: '#D97706',
  Ocorrência: '#EA580C',
};

const tooltipStyle = {
  backgroundColor: '#0B1F33',
  border: '1px solid #1E3A54',
  borderRadius: '6px',
  color: '#FFFFFF',
  fontSize: '12px',
  padding: '8px 10px',
  boxShadow: '0 4px 12px rgba(11,31,51,0.18)',
};

export function ColecaoPage({ records, onToggleFilter }: ColecaoPageProps) {
  const [minCityCount, setMinCityCount] = useState<number>(5);
  const data = useMemo(() => aggregateColecao(records), [records]);
  const { kpis, collections } = data;

  const topCities = useMemo(
    () =>
      data.leadTimePorCidade
        .filter((c) => c.count >= minCityCount)
        .slice(0, 12),
    [data.leadTimePorCidade, minCityCount],
  );

  const topEstados = useMemo(() => data.percentualPorEstado.slice(0, 10), [data.percentualPorEstado]);
  const topReps = useMemo(() => data.notasPorRepresentante.slice(0, 12), [data.notasPorRepresentante]);

  if (records.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center">
        <h2 className="text-[16px] font-bold text-[#0B1F33]">Nenhuma nota encontrada para os filtros selecionados</h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Remova um ou mais filtros na barra superior para visualizar os indicadores novamente.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 panel-enter">
      {/* Executive KPI Strip (13 KPIs mirroring RastreioBi.pbix) */}
      <section aria-label="Indicadores principais">
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
          <KpiCard
            label="Total Faturado"
            value={formatCompactCurrency(kpis.totalFaturado)}
            title={formatCurrencyFull(kpis.totalFaturado)}
          />
          <KpiCard
            label="Total Frete"
            value={formatCompactCurrency(kpis.totalFrete)}
            title={formatCurrencyFull(kpis.totalFrete)}
          />
          <KpiCard
            label="Porcentagem"
            value={formatPercent(kpis.porcentagemFrete)}
            title="Total de Frete / Total Faturado"
          />
          <KpiCard
            label="Total de CT-e"
            value={formatInt(kpis.totalCte)}
            title="Notas fiscais únicas"
          />
          <KpiCard
            label="Volumes"
            value={formatInt(kpis.volumes)}
            title="Soma de volumes expedidos"
          />
          <KpiCard
            label="Ticket Médio"
            value={formatCompactCurrency(kpis.ticketMedio)}
            title={formatCurrencyFull(kpis.ticketMedio)}
          />
          <KpiCard
            label="Lead Transp."
            value={`${formatDecimal(kpis.leadTransportadora, 1)} d`}
            title="Média de dias úteis entre Emissão CT-e e Entrega"
          />
          <KpiCard
            label="Lead Exped."
            value={`${formatDecimal(kpis.leadExpedicao, 1)} d`}
            title="Média de dias úteis entre Emissão NF-e e Embarque"
          />
          <KpiCard
            label="Peso Total"
            value={`${formatCompactNumber(kpis.pesoTotal)} kg`}
            title={`${formatInt(kpis.pesoTotal)} kg`}
          />
          <KpiCard
            label="Total Clientes"
            value={formatInt(kpis.totalClientes)}
            title="Clientes distintos atendidos"
          />
          <KpiCard
            label="SLA"
            value={formatPercent(kpis.sla, 1)}
            tone={kpis.sla >= 0.85 ? 'good' : kpis.sla >= 0.75 ? 'warn' : 'alert'}
            title="% de entregas realizadas antes ou no prazo"
          />
          <KpiCard
            label="OTIF"
            value={formatPercent(kpis.otif, 1)}
            tone={kpis.otif >= 0.95 ? 'good' : kpis.otif >= 0.9 ? 'warn' : 'alert'}
            title="% de notas sem ocorrência registrada (definição atual do BI)"
          />
          <KpiCard
            label="Total de Peças"
            value={formatCompactNumber(kpis.totalPecas)}
            title={`${formatInt(kpis.totalPecas)} peças`}
          />
        </div>
      </section>

      {/* Main Grid mirroring PDF layout: 9 cols (left/center analytics) + 3 cols (status stack) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT + CENTER AREA */}
        <div className="xl:col-span-9 space-y-3 min-w-0">
          {/* Row 1: Expedidas por dia | % por Transportadora | % por Estado */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <ChartCard
              title="Mercadorias Expedidas por Dia"
              subtitle="Dias úteis (NF-e → Embarque), menores que 11"
              className="md:col-span-5"
              bodyHeightClass="h-[220px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.expedidasPorDia} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="dia" tick={{ fontSize: 10.5, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10.5, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: '#E2E8F0' }}
                    labelFormatter={(v) => `Expedição: ${v} dia(s)`}
                  />
                  <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                  {collections.map((col, idx) => (
                    <Area
                      key={col}
                      type="monotone"
                      dataKey={col}
                      name={`Col. ${col}`}
                      stroke={getColColor(col, idx)}
                      fill={getColColor(col, idx)}
                      fillOpacity={0.14}
                      strokeWidth={2}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Porcentual por Transportadora"
              subtitle="9 principais • clique para filtrar"
              className="md:col-span-4"
              bodyHeightClass="h-[220px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.percentualPorTransportadora}
                  layout="vertical"
                  margin={{ top: 4, right: 42, left: 6, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 10, fill: '#64748B' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="transportadora"
                    width={78}
                    interval={0}
                    tick={{ fontSize: 10, fill: '#0F172A' }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, _name, item) => [
                      `${formatPercentValue(val, 2)} (${formatInt(item.payload.count)} NFs)`,
                      '% Frete',
                    ]}
                  />
                  <Bar
                    dataKey="percentual"
                    fill="#0B1F33"
                    radius={[0, 3, 3, 0]}
                    barSize={14}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (entry?.transportadora) onToggleFilter('transportadoras', entry.transportadora);
                    }}
                  >
                    <LabelList
                      dataKey="percentual"
                      position="right"
                      formatter={(v: number) => `${v.toFixed(1).replace('.', ',')}%`}
                      style={{ fontSize: '10px', fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Percentual por Estado"
              subtitle="Top 10 UFs • clique para filtrar"
              className="md:col-span-3"
              bodyHeightClass="h-[220px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topEstados}
                  layout="vertical"
                  margin={{ top: 4, right: 40, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="uf"
                    width={42}
                    interval={0}
                    tick={{ fontSize: 10, fill: '#0F172A', fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, _name, item) => [
                      `${formatPercentValue(val, 2)} (${formatInt(item.payload.count)} NFs)`,
                      '% Frete',
                    ]}
                  />
                  <Bar
                    dataKey="percentual"
                    fill="#0F4C81"
                    radius={[0, 3, 3, 0]}
                    barSize={13}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (entry?.uf) onToggleFilter('ufs', entry.uf);
                    }}
                  >
                    <LabelList
                      dataKey="percentual"
                      position="right"
                      formatter={(v: number) => `${v.toFixed(1).replace('.', ',')}%`}
                      style={{ fontSize: '10px', fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Row 2: LeadTime da Expedição até a entrega | % por tipo de localidade */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <ChartCard
              title="LeadTime da Expedição até a Entrega"
              subtitle="Média de dias úteis (Expedição + Transportadora) por região"
              className="md:col-span-6"
              bodyHeightClass="h-[205px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.leadTimePorRegiao} margin={{ top: 12, right: 14, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="regiao" tick={{ fontSize: 10.5, fill: '#0F172A' }} />
                  <YAxis tick={{ fontSize: 10.5, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, name: string) => [`${formatDecimal(val, 1)} dias`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                  {collections.map((col, idx) => (
                    <Line
                      key={col}
                      type="monotone"
                      dataKey={col}
                      name={`Col. ${col}`}
                      stroke={getColColor(col, idx)}
                      strokeWidth={2.2}
                      dot={{ r: 3.5 }}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Percentual por Tipo de Localidade"
              subtitle="% de frete sobre faturamento • clique para filtrar"
              className="md:col-span-6"
              bodyHeightClass="h-[205px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.percentualPorTipoLocalidade} margin={{ top: 14, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="tipo" interval={0} tick={{ fontSize: 9.5, fill: '#0F172A' }} />
                  <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, name: string) => [`${formatPercentValue(val, 1)}`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                  {collections.map((col, idx) => (
                    <Bar
                      key={col}
                      dataKey={col}
                      name={`Col. ${col}`}
                      fill={getColColor(col, idx)}
                      radius={[2, 2, 0, 0]}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.tipo) onToggleFilter('tiposLocalidade', entry.tipo);
                      }}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Row 3: Notas por Representante | Percentual por Região */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <ChartCard
              title="Notas por Representante"
              subtitle="Top 12 • clique para filtrar"
              className="md:col-span-5"
              bodyHeightClass="h-[225px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topReps}
                  layout="vertical"
                  margin={{ top: 4, right: 42, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="representante"
                    width={112}
                    interval={0}
                    tick={{ fontSize: 9.5, fill: '#0F172A' }}
                    tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, _name, item) => [
                      `${formatInt(val)} NFs (${formatCompactCurrency(item.payload.faturado)})`,
                      'Volume',
                    ]}
                  />
                  <Bar
                    dataKey="count"
                    fill="#0B1F33"
                    radius={[0, 3, 3, 0]}
                    barSize={12}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (entry?.representante) onToggleFilter('representantes', entry.representante);
                    }}
                  >
                    <LabelList
                      dataKey="count"
                      position="right"
                      formatter={(v: number) => formatInt(v)}
                      style={{ fontSize: '9.5px', fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Percentual por Região"
              subtitle="Comparativo por coleção • clique para filtrar"
              className="md:col-span-7"
              bodyHeightClass="h-[225px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.percentualPorRegiao} margin={{ top: 14, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="regiao" interval={0} tick={{ fontSize: 10, fill: '#0F172A' }} />
                  <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, name: string) => [`${formatPercentValue(val, 1)}`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                  {collections.map((col, idx) => (
                    <Bar
                      key={col}
                      dataKey={col}
                      name={`Col. ${col}`}
                      fill={getColColor(col, idx)}
                      radius={[2, 2, 0, 0]}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.regiao) onToggleFilter('regioes', entry.regiao);
                      }}
                    >
                      <LabelList
                        dataKey={col}
                        position="top"
                        formatter={(v: number) => (v > 0 ? `${v.toFixed(1).replace('.', ',')}%` : '')}
                        style={{ fontSize: '9px', fill: '#334155', fontWeight: 600 }}
                      />
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Row 4: LeadTime por cidade | Quantidade de notas por mês */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <ChartCard
              title="LeadTime por Cidade"
              subtitle={`Média de dias úteis (mín. ${minCityCount} NFs)`}
              className="md:col-span-5"
              bodyHeightClass="h-[225px]"
              rightSlot={
                <select
                  aria-label="Mínimo de NFs por cidade"
                  value={minCityCount}
                  onChange={(e) => setMinCityCount(Number(e.target.value))}
                  className="h-6 px-1.5 rounded border border-[#CBD5E1] text-[10px] text-[#334155] bg-[#F8FAFC] cursor-pointer"
                >
                  <option value={1}>≥ 1 NF</option>
                  <option value={5}>≥ 5 NFs</option>
                  <option value={10}>≥ 10 NFs</option>
                </select>
              }
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topCities}
                  layout="vertical"
                  margin={{ top: 4, right: 38, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="cidade"
                    width={116}
                    interval={0}
                    tick={{ fontSize: 9.5, fill: '#0F172A' }}
                    tickFormatter={(v: string) => (v.length > 17 ? `${v.slice(0, 16)}…` : v)}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, _name, item) => [
                      `${formatDecimal(val, 1)} dias (${formatInt(item.payload.count)} NFs)`,
                      `${item.payload.cidade}/${item.payload.uf}`,
                    ]}
                  />
                  <Bar
                    dataKey="lead"
                    fill="#0F4C81"
                    radius={[0, 3, 3, 0]}
                    barSize={12}
                    isAnimationActive={false}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (entry?.cidade) onToggleFilter('cidades', entry.cidade);
                    }}
                  >
                    <LabelList
                      dataKey="lead"
                      position="right"
                      formatter={(v: number) => `${formatDecimal(v, 1)} d`}
                      style={{ fontSize: '9.5px', fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Quantidade de Notas por Mês"
              subtitle="Volume emitido por mês/ano (Emissão NF-e)"
              className="md:col-span-7"
              bodyHeightClass="h-[225px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.notasPorMes} margin={{ top: 18, right: 8, left: -18, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#334155' }}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={38}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [`${formatInt(val)} NFs`, 'Emitidas']}
                  />
                  <Bar dataKey="count" fill="#0B1F33" radius={[3, 3, 0, 0]} barSize={24} isAnimationActive={false}>
                    <LabelList
                      dataKey="count"
                      position="top"
                      formatter={(v: number) => formatInt(v)}
                      style={{ fontSize: '9.5px', fill: '#334155', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        {/* RIGHT COLUMN: Status de Transporte, Status de Entrega, Entrega x Ocorrências, CFOP */}
        <div className="xl:col-span-3 space-y-3 min-w-0">
          <ChartCard
            title="Status de Transporte"
            subtitle="Clique na fatia para filtrar"
            bodyHeightClass="h-auto"
          >
            <div className="flex flex-col">
              <div className="h-[148px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.statusTransporte}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={60}
                      paddingAngle={1}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.name) onToggleFilter('status1', entry.name);
                      }}
                    >
                      {data.statusTransporte.map((s) => (
                        <Cell key={s.name} fill={STATUS1_COLORS[s.name] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: number, name: string, item) => [
                        `${formatInt(val)} (${formatPercentValue(item.payload.pct, 1)})`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1 px-1 pb-0.5">
                {data.statusTransporte.map((s) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      onClick={() => onToggleFilter('status1', s.name)}
                      className="w-full flex items-center justify-between text-[11px] hover:bg-[#F8FAFC] rounded px-1 py-0.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS1_COLORS[s.name] || '#64748B' }}
                        />
                        <span className="text-[#334155] truncate">{s.name}</span>
                      </span>
                      <span className="font-tabular font-semibold text-[#0B1F33] ml-2 shrink-0">
                        {formatInt(s.value)} ({s.pct.toFixed(0)}%)
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </ChartCard>

          <ChartCard
            title="Status de Entrega"
            subtitle="Comparação Entrega vs Prazo"
            bodyHeightClass="h-auto"
          >
            <div className="flex flex-col">
              <div className="h-[148px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.statusEntrega}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={36}
                      outerRadius={60}
                      paddingAngle={1.5}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.name) onToggleFilter('status2', entry.name);
                      }}
                    >
                      {data.statusEntrega.map((s) => (
                        <Cell key={s.name} fill={STATUS2_COLORS[s.name] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: number, name: string, item) => [
                        `${formatInt(val)} (${formatPercentValue(item.payload.pct, 1)})`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1 px-1 pb-0.5">
                {data.statusEntrega.map((s) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      onClick={() => onToggleFilter('status2', s.name)}
                      className="w-full flex items-center justify-between text-[11px] hover:bg-[#F8FAFC] rounded px-1 py-0.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS2_COLORS[s.name] || '#64748B' }}
                        />
                        <span className="text-[#334155] truncate">{s.name}</span>
                      </span>
                      <span className="font-tabular font-semibold text-[#0B1F33] ml-2 shrink-0">
                        {formatInt(s.value)} ({s.pct.toFixed(0)}%)
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </ChartCard>

          <ChartCard
            title="Entrega x Ocorrências"
            subtitle="Status 3 corrigido (entregues separadas)"
            badge="Corrigido"
            bodyHeightClass="h-auto"
          >
            <div className="flex flex-col">
              <div className="h-[144px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.entregaXOcorrencias}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={30}
                      outerRadius={54}
                      paddingAngle={1}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.name) onToggleFilter('status3', entry.name);
                      }}
                    >
                      {data.entregaXOcorrencias.map((s) => (
                        <Cell key={s.name} fill={STATUS3_COLORS[s.name] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: number, name: string, item) => [
                        `${formatInt(val)} (${formatPercentValue(item.payload.pct, 1)})`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-0.5 px-1 pb-0.5">
                {data.entregaXOcorrencias.map((s) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      onClick={() => onToggleFilter('status3', s.name)}
                      className="w-full flex items-center justify-between text-[11px] hover:bg-[#F8FAFC] rounded px-1 py-0.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS3_COLORS[s.name] || '#64748B' }}
                        />
                        <span className="text-[#334155] truncate">{s.name}</span>
                      </span>
                      <span className="font-tabular font-semibold text-[#0B1F33] ml-2 shrink-0">
                        {formatInt(s.value)} ({s.pct.toFixed(1).replace('.', ',')}%)
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </ChartCard>

          <ChartCard
            title="CFOP (Operação)"
            subtitle="Distribuição Venda x Devolução"
            bodyHeightClass="h-[188px]"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cfop} margin={{ top: 18, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#0F172A' }} />
                <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => [`${formatInt(val)} NFs`, 'Quantidade']}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} barSize={46} isAnimationActive={false}>
                  {data.cfop.map((c) => (
                    <Cell
                      key={c.name}
                      fill={c.name === 'Devolução' ? '#B91C1C' : '#0B1F33'}
                    />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    formatter={(v: number) => formatInt(v)}
                    style={{ fontSize: '10.5px', fill: '#0B1F33', fontWeight: 700 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
