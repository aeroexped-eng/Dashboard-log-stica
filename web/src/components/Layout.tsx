import type { ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Database,
  FileSpreadsheet,
  Truck,
} from 'lucide-react';
import type { DatasetMeta, PageRoute } from '../domain/types.ts';
import { formatDateBr, formatInt } from '../domain/format.ts';

interface LayoutProps {
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  meta: DatasetMeta | null;
  pendenciesCount: number;
  ocorrenciasCount: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: PageRoute;
  label: string;
  shortLabel: string;
  icon: typeof BarChart3;
}> = [
  { id: 'colecao', label: 'Coleção', shortLabel: 'Coleção', icon: BarChart3 },
  { id: 'ocorrencias', label: 'Ocorrências', shortLabel: 'Ocorr.', icon: AlertTriangle },
  { id: 'notas', label: 'Notas Fiscais', shortLabel: 'NF-es', icon: FileSpreadsheet },
  { id: 'atualizar', label: 'Atualizar Base', shortLabel: 'Base', icon: Database },
];

export function Layout({
  activeRoute,
  onNavigate,
  meta,
  pendenciesCount,
  ocorrenciasCount,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#0B1F33] focus:text-white focus:px-4 focus:py-2 focus:rounded-md"
      >
        Ir para o conteúdo principal
      </a>

      <header className="sticky top-0 z-30 bg-[#0B1F33] text-white border-b border-[#1E3A54]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
          <div className="py-2 md:py-0 md:h-14 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3">
            {/* Brand */}
            <button
              type="button"
              onClick={() => onNavigate('colecao')}
              className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
            >
              <span className="w-8 h-8 rounded-md bg-[#0284C7] flex items-center justify-center text-white transition-transform duration-150 group-hover:scale-105">
                <Truck className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <div className="leading-tight">
                <div className="text-[14px] font-bold tracking-tight text-white">
                  Painel Logístico
                </div>
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#94A3B8] hidden sm:block">
                  Rastreio &amp; Performance
                </div>
              </div>
            </button>

            {/* Primary Nav */}
            <nav
              aria-label="Navegação principal"
              className="order-3 md:order-2 w-full md:w-auto grid grid-cols-4 md:flex items-center gap-1 pt-1.5 md:pt-0 border-t border-[#1E3A54] md:border-t-0"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 h-9 rounded-md text-[11.5px] sm:text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                      active
                        ? 'bg-[#173654] text-white'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span className="hidden md:inline">{item.label}</span>
                    <span className="md:hidden">{item.shortLabel}</span>
                    {item.id === 'ocorrencias' && ocorrenciasCount > 0 && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9.5px] sm:text-[10px] font-tabular font-semibold ${
                          active ? 'bg-[#B91C1C] text-white' : 'bg-[#B91C1C]/80 text-white'
                        }`}
                      >
                        {formatInt(ocorrenciasCount)}
                      </span>
                    )}
                    {item.id === 'atualizar' && pendenciesCount > 0 && (
                      <span
                        className="ml-0.5 px-1.5 py-0.2 rounded-full text-[9.5px] sm:text-[10px] font-tabular font-semibold bg-[#D97706] text-white hidden sm:inline"
                        title={`${pendenciesCount} pendências de De-Para detectadas`}
                      >
                        {formatInt(pendenciesCount)}
                      </span>
                    )}
                    {active && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#0284C7] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Dataset Status Pill */}
            <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
              {meta && (
                <button
                  type="button"
                  onClick={() => onNavigate('atualizar')}
                  className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 rounded-md bg-[#132E47] border border-[#244564] text-[10.5px] sm:text-[11px] text-[#CBD5E1] hover:border-[#0284C7] hover:text-white transition-colors cursor-pointer"
                  title={`Arquivo: ${meta.filename} | Ref.: ${formatDateBr(meta.referenceDate)}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      meta.sourceType === 'uploaded' ? 'bg-[#10B981]' : 'bg-[#38BDF8]'
                    }`}
                  />
                  <span className="font-medium hidden sm:inline">
                    {meta.sourceType === 'uploaded' ? 'Base local' : 'Base padrão'}
                  </span>
                  <span className="text-[#64748B] hidden sm:inline">•</span>
                  <span className="font-tabular text-white font-medium">
                    {formatInt(meta.totalRows)} NFs
                  </span>
                  {meta.maxDate && (
                    <>
                      <span className="text-[#64748B] hidden lg:inline">•</span>
                      <span className="font-tabular hidden lg:inline">{formatDateBr(meta.maxDate)}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-4">
        {children}
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white mt-6">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <div>
            Painel Logístico Unificado • Processamento 100% no navegador (compatível com GitHub Pages)
          </div>
          {meta && (
            <div className="font-tabular">
              Fonte: <span className="text-[#334155] font-medium">{meta.filename}</span> • Período:{' '}
              {formatDateBr(meta.minDate)} a {formatDateBr(meta.maxDate)} • Ref.: {formatDateBr(meta.referenceDate)}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
