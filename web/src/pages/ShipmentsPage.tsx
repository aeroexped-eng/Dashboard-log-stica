import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from 'lucide-react';
import {
  formatCurrencyFull,
  formatDateBr,
  formatInt,
  formatPercent,
} from '../domain/format.ts';
import type { ShipmentRecord } from '../domain/types.ts';

interface ShipmentsPageProps {
  records: ShipmentRecord[];
  onSelectShipment: (shipment: ShipmentRecord) => void;
}

type QuickFilter = 'todas' | 'atrasadas' | 'fora_prazo' | 'ocorrencias' | 'sem_rastreio';
type SortField = 'nfe' | 'emissaoNfe' | 'valorFaturado' | 'frete' | 'percentual' | 'leadtime' | 'cliente';

const PAGE_SIZE = 50;

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadCsv(rows: ShipmentRecord[]) {
  const header = [
    'NF-e', 'Coleção', 'CFOP', 'Cliente', 'CNPJ', 'Representante', 'Cidade', 'UF', 'Região',
    'Tipo Localidade', 'Transportadora', 'Modal', 'Volumes', 'Peças', 'Peso',
    'Valor Faturado', 'Frete', '% Frete', 'Emissão NF-e', 'Embarque', 'Emissão CT-e',
    'Prazo', 'Entrega', 'Leadtime (d)', 'Status 1', 'Status 2', 'Status 3', 'Situação',
  ];
  const lines = [header.join(';')];
  for (const r of rows) {
    lines.push(
      [
        r.nfe, r.colecao, r.cfop, r.cliente, r.cnpj, r.representante, r.cidade, r.uf, r.regiao,
        r.tipoLocalidade, r.transportadora, r.modal, r.volumes, r.qtdPecas,
        r.peso.toFixed(2).replace('.', ','),
        r.valorFaturado.toFixed(2).replace('.', ','),
        r.frete !== null ? r.frete.toFixed(2).replace('.', ',') : '',
        r.percentual !== null ? (r.percentual * 100).toFixed(2).replace('.', ',') + '%' : '',
        formatDateBr(r.emissaoNfe), formatDateBr(r.embarque), formatDateBr(r.emissaoCte),
        formatDateBr(r.prazo), formatDateBr(r.entrega), r.leadtime ?? '',
        r.status1, r.status2, r.status3, r.situacao ?? '',
      ].map(csvEscape).join(';'),
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `notas-fiscais-logistica-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function StatusPill({ status }: { status: string }) {
  let cls = 'bg-[#F1F5F9] text-[#334155]';
  if (['Antes do Prazo', 'No prazo', 'Entregue'].includes(status)) cls = 'bg-[#ECFDF5] text-[#0F766E]';
  else if (['Atrasado', 'Apreendida', 'Devolvida'].includes(status)) cls = 'bg-[#FEF2F2] text-[#B91C1C]';
  else if (['Em Transporte', 'Reentrega'].includes(status)) cls = 'bg-[#FFFBEB] text-[#B45309]';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}

export function ShipmentsPage({ records, onSelectShipment }: ShipmentsPageProps) {
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('todas');
  const [sortBy, setSortBy] = useState<SortField>('emissaoNfe');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (quickFilter === 'atrasadas' && r.status2 !== 'Atrasado') return false;
      if (quickFilter === 'fora_prazo' && r.status1 !== 'Em trânsito fora do prazo') return false;
      if (quickFilter === 'ocorrencias' && !r.hasOcorrencia) return false;
      if (quickFilter === 'sem_rastreio' && r.prazo && r.entrega) return false;

      if (q) {
        return (
          r.nfe.toLowerCase().includes(q) ||
          r.cliente.toLowerCase().includes(q) ||
          r.cnpj.toLowerCase().includes(q) ||
          r.cidade.toLowerCase().includes(q) ||
          r.representante.toLowerCase().includes(q) ||
          r.transportadora.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, quickFilter, search]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'nfe':
          cmp = a.nfe.localeCompare(b.nfe, 'pt-BR', { numeric: true });
          break;
        case 'emissaoNfe':
          cmp = (a.emissaoNfe || '').localeCompare(b.emissaoNfe || '');
          break;
        case 'valorFaturado':
          cmp = a.valorFaturado - b.valorFaturado;
          break;
        case 'frete':
          cmp = (a.frete ?? -1) - (b.frete ?? -1);
          break;
        case 'percentual':
          cmp = (a.percentual ?? -1) - (b.percentual ?? -1);
          break;
        case 'leadtime':
          cmp = (a.leadtime ?? -999) - (b.leadtime ?? -999);
          break;
        case 'cliente':
          cmp = a.cliente.localeCompare(b.cliente, 'pt-BR');
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'cliente' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-0.5" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-0.5" />
    );
  };

  const quickButtons: Array<{ id: QuickFilter; label: string }> = [
    { id: 'todas', label: 'Todas' },
    { id: 'atrasadas', label: 'Atrasadas' },
    { id: 'fora_prazo', label: 'Em trânsito fora do prazo' },
    { id: 'ocorrencias', label: 'Com ocorrência' },
    { id: 'sem_rastreio', label: 'Sem prazo/entrega' },
  ];

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden panel-enter">
      {/* Toolbar */}
      <div className="p-3.5 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {quickButtons.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setQuickFilter(b.id);
                setPage(1);
              }}
              className={`h-8 px-3 rounded-md text-[12px] font-medium cursor-pointer border transition-colors ${
                quickFilter === b.id
                  ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                  : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#0F4C81]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar NF-e, cliente, CNPJ, cidade..."
              aria-label="Buscar notas fiscais"
              className="w-full h-8 pl-8 pr-3 rounded-md border border-[#CBD5E1] text-[12.5px] focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => downloadCsv(sorted)}
            className="h-8 px-3 rounded-md bg-[#0F4C81] hover:bg-[#0B1F33] text-white text-[12px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Summary bar */}
      <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[11.5px] text-[#475569]">
        <span>
          Exibindo <strong className="font-tabular text-[#0B1F33]">{formatInt(pageItems.length)}</strong> de{' '}
          <strong className="font-tabular text-[#0B1F33]">{formatInt(sorted.length)}</strong> notas
          (clique numa linha para ver a timeline completa)
        </span>
        <span className="font-tabular">
          Página {safePage} de {totalPages}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto custom-scroll">
        <table className="w-full text-left border-collapse text-[12px]">
          <thead>
            <tr className="bg-[#F1F5F9] text-[#334155] border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider">
              <th className="py-2.5 px-3 font-bold cursor-pointer whitespace-nowrap" onClick={() => toggleSort('nfe')}>
                NF-e{renderSortIcon('nfe')}
              </th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Col.</th>
              <th className="py-2.5 px-3 font-bold cursor-pointer" onClick={() => toggleSort('cliente')}>
                Cliente{renderSortIcon('cliente')}
              </th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Cidade / UF</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Transportadora</th>
              <th className="py-2.5 px-3 font-bold cursor-pointer whitespace-nowrap" onClick={() => toggleSort('emissaoNfe')}>
                Emissão{renderSortIcon('emissaoNfe')}
              </th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Prazo</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Entrega</th>
              <th className="py-2.5 px-3 font-bold cursor-pointer text-right whitespace-nowrap" onClick={() => toggleSort('leadtime')}>
                Lead{renderSortIcon('leadtime')}
              </th>
              <th className="py-2.5 px-3 font-bold cursor-pointer text-right whitespace-nowrap" onClick={() => toggleSort('valorFaturado')}>
                Valor NF{renderSortIcon('valorFaturado')}
              </th>
              <th className="py-2.5 px-3 font-bold cursor-pointer text-right whitespace-nowrap" onClick={() => toggleSort('frete')}>
                Frete{renderSortIcon('frete')}
              </th>
              <th className="py-2.5 px-3 font-bold cursor-pointer text-right whitespace-nowrap" onClick={() => toggleSort('percentual')}>
                %{renderSortIcon('percentual')}
              </th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Entrega</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Ocorrência</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {pageItems.map((r) => (
              <tr
                key={r.id}
                onClick={() => onSelectShipment(r)}
                className="hover:bg-[#F0F9FF] cursor-pointer transition-colors"
              >
                <td className="py-2 px-3 font-tabular font-semibold text-[#0B1F33] whitespace-nowrap">
                  {r.nfe}
                </td>
                <td className="py-2 px-3 font-tabular text-[#475569]">{r.colecao}</td>
                <td className="py-2 px-3 text-[#0F172A] max-w-[220px] truncate" title={r.cliente}>
                  {r.cliente || '—'}
                </td>
                <td className="py-2 px-3 text-[#334155] whitespace-nowrap">
                  {r.cidade}/{r.uf}
                </td>
                <td className="py-2 px-3 text-[#334155] whitespace-nowrap">{r.transportadora}</td>
                <td className="py-2 px-3 font-tabular text-[#334155] whitespace-nowrap">
                  {formatDateBr(r.emissaoNfe)}
                </td>
                <td className="py-2 px-3 font-tabular text-[#334155] whitespace-nowrap">
                  {formatDateBr(r.prazo)}
                </td>
                <td className="py-2 px-3 font-tabular text-[#334155] whitespace-nowrap">
                  {formatDateBr(r.entrega)}
                </td>
                <td className="py-2 px-3 font-tabular text-right text-[#0F172A] whitespace-nowrap">
                  {r.leadtime !== null ? `${r.leadtime} d` : '—'}
                </td>
                <td className="py-2 px-3 font-tabular text-right text-[#0F172A] whitespace-nowrap">
                  {formatCurrencyFull(r.valorFaturado)}
                </td>
                <td className="py-2 px-3 font-tabular text-right text-[#334155] whitespace-nowrap">
                  {formatCurrencyFull(r.frete)}
                </td>
                <td className="py-2 px-3 font-tabular text-right text-[#334155] whitespace-nowrap">
                  {r.percentual !== null ? formatPercent(r.percentual) : '—'}
                </td>
                <td className="py-2 px-3">
                  <StatusPill status={r.status2} />
                </td>
                <td className="py-2 px-3">
                  <StatusPill status={r.status3} />
                </td>
              </tr>
            ))}
            {pageItems.length === 0 && (
              <tr>
                <td colSpan={14} className="py-10 text-center text-[#64748B]">
                  Nenhuma nota fiscal corresponde aos critérios de busca.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="px-3.5 py-2.5 border-t border-[#E2E8F0] flex items-center justify-between">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="h-8 px-3 rounded-md border border-[#CBD5E1] text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Anterior
        </button>
        <div className="text-[12px] font-tabular text-[#475569]">
          Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
        </div>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          className="h-8 px-3 rounded-md border border-[#CBD5E1] text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
        >
          Próxima
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
