import { useState } from 'react';
import { ChevronDown, ChevronUp, Filter, RotateCcw, X } from 'lucide-react';
import { countActiveFilters } from '../domain/logisticsRules.ts';
import type { DashboardFilters, FilterOptions } from '../domain/types.ts';
import { formatInt } from '../domain/format.ts';

interface FilterBarProps {
  filters: DashboardFilters;
  options: FilterOptions;
  totalFiltered: number;
  totalAll: number;
  onToggleValue: (field: keyof DashboardFilters, value: string) => void;
  onSetDate: (field: 'dataInicio' | 'dataFim', value: string) => void;
  onClearAll: () => void;
}

const ARRAY_LABELS: Array<{ key: keyof DashboardFilters; label: string }> = [
  { key: 'colecoes', label: 'Coleção' },
  { key: 'regioes', label: 'Região' },
  { key: 'ufs', label: 'UF' },
  { key: 'transportadoras', label: 'Transp.' },
  { key: 'representantes', label: 'Rep.' },
  { key: 'modais', label: 'Modal' },
  { key: 'tiposLocalidade', label: 'Tipo' },
  { key: 'status1', label: 'Transporte' },
  { key: 'status2', label: 'Entrega' },
  { key: 'status3', label: 'Ocorrência' },
  { key: 'cidades', label: 'Cidade' },
];

export function FilterBar({
  filters,
  options,
  totalFiltered,
  totalAll,
  onToggleValue,
  onSetDate,
  onClearAll,
}: FilterBarProps) {
  const [expanded, setExpanded] = useState(false);
  const activeCount = countActiveFilters(filters);

  const selectClass =
    'h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-white text-[12px] text-[#0F172A] focus:border-[#0284C7] focus:outline-none cursor-pointer transition-colors hover:border-[#94A3B8] min-w-[120px]';

  const activeChips: Array<{ field: keyof DashboardFilters; value: string; label: string }> = [];
  for (const item of ARRAY_LABELS) {
    const vals = filters[item.key];
    if (Array.isArray(vals)) {
      for (const v of vals) {
        activeChips.push({ field: item.key, value: v, label: `${item.label}: ${v}` });
      }
    }
  }
  if (filters.dataInicio) {
    activeChips.push({ field: 'dataInicio', value: '', label: `De: ${filters.dataInicio}` });
  }
  if (filters.dataFim) {
    activeChips.push({ field: 'dataFim', value: '', label: `Até: ${filters.dataFim}` });
  }

  return (
    <section
      aria-label="Filtros globais"
      className="bg-white border border-[#E2E8F0] rounded-lg px-3.5 py-2.5 mb-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* Collection quick pills */}
        <div className="flex items-center gap-1.5 mr-1">
          <Filter className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hidden sm:inline">
            Coleção
          </span>
          <div className="flex items-center gap-1">
            {options.colecoes.map((col) => {
              const selected = filters.colecoes.includes(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => onToggleValue('colecoes', col)}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-tabular font-semibold cursor-pointer transition-colors border ${
                    selected
                      ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                      : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0F4C81] hover:text-[#0B1F33]'
                  }`}
                >
                  {col}
                </button>
              );
            })}
          </div>
        </div>

        <span className="hidden lg:block h-5 w-px bg-[#E2E8F0] mx-0.5" />

        {/* Date range */}
        <div className="flex items-center gap-1.5">
          <label htmlFor="flt-date-start" className="text-[11px] font-medium text-[#64748B]">
            De
          </label>
          <input
            id="flt-date-start"
            type="date"
            value={filters.dataInicio}
            min={options.minDate || undefined}
            max={options.maxDate || undefined}
            onChange={(e) => onSetDate('dataInicio', e.target.value)}
            className="h-8 px-2 rounded-md border border-[#CBD5E1] bg-white text-[12px] font-tabular text-[#0F172A] focus:border-[#0284C7]"
          />
          <label htmlFor="flt-date-end" className="text-[11px] font-medium text-[#64748B]">
            até
          </label>
          <input
            id="flt-date-end"
            type="date"
            value={filters.dataFim}
            min={options.minDate || undefined}
            max={options.maxDate || undefined}
            onChange={(e) => onSetDate('dataFim', e.target.value)}
            className="h-8 px-2 rounded-md border border-[#CBD5E1] bg-white text-[12px] font-tabular text-[#0F172A] focus:border-[#0284C7]"
          />
        </div>

        {/* Core selects visible on desktop */}
        <div className="hidden xl:flex items-center gap-2">
          <select
            aria-label="Filtrar por Região"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('regioes', e.target.value);
            }}
            className={selectClass}
          >
            <option value="">+ Região</option>
            {options.regioes.map((v) => (
              <option key={v} value={v}>
                {filters.regioes.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por UF"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('ufs', e.target.value);
            }}
            className={`${selectClass} min-w-[90px]`}
          >
            <option value="">+ UF</option>
            {options.ufs.map((v) => (
              <option key={v} value={v}>
                {filters.ufs.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Transportadora"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('transportadoras', e.target.value);
            }}
            className={selectClass}
          >
            <option value="">+ Transportadora</option>
            {options.transportadoras.map((v) => (
              <option key={v} value={v}>
                {filters.transportadoras.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <span className="text-[11px] font-tabular text-[#475569] hidden sm:inline">
            <strong className="text-[#0B1F33]">{formatInt(totalFiltered)}</strong> de{' '}
            {formatInt(totalAll)} notas
          </span>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="h-8 px-2.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#EEF2F6] text-[12px] font-medium text-[#334155] flex items-center gap-1 cursor-pointer transition-colors"
          >
            Mais filtros
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="h-8 px-2.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2] text-[12px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Limpar ({activeCount})
            </button>
          )}
        </div>
      </div>

      {/* Expanded secondary filters */}
      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <select
            aria-label="Filtrar por Região (expandido)"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('regioes', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">Região...</option>
            {options.regioes.map((v) => (
              <option key={v} value={v}>
                {filters.regioes.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por UF (expandido)"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('ufs', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">UF...</option>
            {options.ufs.map((v) => (
              <option key={v} value={v}>
                {filters.ufs.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Transportadora (expandido)"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('transportadoras', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">Transportadora...</option>
            {options.transportadoras.map((v) => (
              <option key={v} value={v}>
                {filters.transportadoras.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Representante"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('representantes', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">Representante...</option>
            {options.representantes.map((v) => (
              <option key={v} value={v}>
                {filters.representantes.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Modal"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('modais', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">Modal...</option>
            {options.modais.map((v) => (
              <option key={v} value={v}>
                {filters.modais.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por Tipo de Localidade"
            value=""
            onChange={(e) => {
              if (e.target.value) onToggleValue('tiposLocalidade', e.target.value);
            }}
            className={`${selectClass} w-full`}
          >
            <option value="">Tipo localidade...</option>
            {options.tiposLocalidade.map((v) => (
              <option key={v} value={v}>
                {filters.tiposLocalidade.includes(v) ? `✓ ${v}` : v}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <button
              key={`${chip.field}-${chip.value}`}
              type="button"
              onClick={() => {
                if (chip.field === 'dataInicio' || chip.field === 'dataFim') {
                  onSetDate(chip.field, '');
                } else {
                  onToggleValue(chip.field, chip.value);
                }
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] text-[11px] font-medium hover:bg-[#BAE6FD] transition-colors cursor-pointer"
            >
              <span>{chip.label}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
