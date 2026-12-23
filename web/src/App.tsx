import { useCallback, useEffect, useMemo, useState } from 'react';
import { Layout } from './components/Layout.tsx';
import { FilterBar } from './components/FilterBar.tsx';
import { ShipmentDrawer } from './components/ShipmentDrawer.tsx';
import { ColecaoPage } from './pages/ColecaoPage.tsx';
import { OcorrenciasPage } from './pages/OcorrenciasPage.tsx';
import { ShipmentsPage } from './pages/ShipmentsPage.tsx';
import { ImportPage } from './pages/ImportPage.tsx';
import {
  decodeCompactDataset,
  encodeCompactDataset,
} from './domain/datasetCodec.ts';
import {
  createEmptyFilters,
  extractFilterOptions,
  filterShipments,
} from './domain/logisticsRules.ts';
import {
  clearUploadedDataset,
  loadImportHistory,
  loadUploadedDataset,
  saveUploadedDataset,
} from './domain/storage.ts';
import type {
  CompactDataset,
  DashboardFilters,
  ImportHistoryEntry,
  LoadedDataset,
  PageRoute,
  ShipmentRecord,
} from './domain/types.ts';

const VALID_ROUTES: PageRoute[] = ['colecao', 'ocorrencias', 'notas', 'atualizar'];

function readHashRoute(): PageRoute {
  const hash = window.location.hash.replace('#', '').trim().toLowerCase() as PageRoute;
  return VALID_ROUTES.includes(hash) ? hash : 'colecao';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(readHashRoute);
  const [dataset, setDataset] = useState<LoadedDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>(createEmptyFilters);
  const [selectedShipment, setSelectedShipment] = useState<ShipmentRecord | null>(null);
  const [history, setHistory] = useState<ImportHistoryEntry[]>([]);

  useEffect(() => {
    const onHash = () => setRoute(readHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    window.location.hash = next;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const fetchDefaultDataset = useCallback(async (): Promise<LoadedDataset> => {
    const res = await fetch('./data/default-dataset.json', { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`Falha ao carregar base padrão (${res.status}).`);
    }
    const compact = (await res.json()) as CompactDataset;
    return decodeCompactDataset(compact);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [uploaded, hist] = await Promise.all([
          loadUploadedDataset(),
          loadImportHistory(),
        ]);
        if (!active) return;
        setHistory(hist);
        if (uploaded) {
          setDataset(decodeCompactDataset(uploaded));
        } else {
          const def = await fetchDefaultDataset();
          if (!active) return;
          setDataset(def);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar dados do dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchDefaultDataset]);

  const handleToggleFilter = useCallback((field: keyof DashboardFilters, value: string) => {
    if (field === 'dataInicio' || field === 'dataFim') return;
    setFilters((prev) => {
      const current = prev[field] as string[];
      const exists = current.includes(value);
      return {
        ...prev,
        [field]: exists ? current.filter((x) => x !== value) : [...current, value],
      };
    });
  }, []);

  const handleSetDate = useCallback((field: 'dataInicio' | 'dataFim', value: string) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilters(createEmptyFilters());
  }, []);

  const handleImportSuccess = useCallback(async (newDataset: LoadedDataset) => {
    const compact = encodeCompactDataset(newDataset);
    await saveUploadedDataset(compact);
    const hist = await loadImportHistory();
    setDataset(newDataset);
    setHistory(hist);
    setFilters(createEmptyFilters());
  }, []);

  const handleResetDefault = useCallback(async () => {
    await clearUploadedDataset();
    const def = await fetchDefaultDataset();
    setDataset(def);
    setFilters(createEmptyFilters());
  }, [fetchDefaultDataset]);

  const filterOptions = useMemo(
    () => (dataset ? extractFilterOptions(dataset.records) : null),
    [dataset],
  );

  const filteredRecords = useMemo(
    () => (dataset ? filterShipments(dataset.records, filters) : []),
    [dataset, filters],
  );

  const ocorrenciasCount = useMemo(
    () =>
      filteredRecords.filter((r) => r.situacao === 'Aberta' || r.situacao === 'Fechada').length,
    [filteredRecords],
  );

  const pendenciesCount = dataset
    ? dataset.pendencies.cidadesSemTipo.length +
      dataset.pendencies.representantesSemDePara.length +
      dataset.pendencies.transportadorasSemModal.length
    : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center gap-3 text-[#0B1F33]">
        <div className="w-9 h-9 border-3 border-[#CBD5E1] border-t-[#0B1F33] rounded-full animate-spin" />
        <p className="text-[13.5px] font-semibold">Carregando base logística...</p>
      </div>
    );
  }

  if (error || !dataset || !filterOptions) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="bg-white border border-[#FECACA] rounded-lg p-6 max-w-md text-center">
          <h1 className="text-[16px] font-bold text-[#991B1B]">Não foi possível iniciar o painel</h1>
          <p className="text-[13px] text-[#475569] mt-2">{error ?? 'Base não disponível.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 h-9 px-4 rounded-md bg-[#0B1F33] text-white text-[13px] font-semibold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeRoute={route}
      onNavigate={navigate}
      meta={dataset.meta}
      pendenciesCount={pendenciesCount}
      ocorrenciasCount={ocorrenciasCount}
    >
      {route !== 'atualizar' && (
        <FilterBar
          filters={filters}
          options={filterOptions}
          totalFiltered={filteredRecords.length}
          totalAll={dataset.records.length}
          onToggleValue={handleToggleFilter}
          onSetDate={handleSetDate}
          onClearAll={handleClearFilters}
        />
      )}

      {route === 'colecao' && (
        <ColecaoPage records={filteredRecords} onToggleFilter={handleToggleFilter} />
      )}
      {route === 'ocorrencias' && (
        <OcorrenciasPage records={filteredRecords} onToggleFilter={handleToggleFilter} />
      )}
      {route === 'notas' && (
        <ShipmentsPage records={filteredRecords} onSelectShipment={setSelectedShipment} />
      )}
      {route === 'atualizar' && (
        <ImportPage
          dataset={dataset}
          history={history}
          onImportSuccess={handleImportSuccess}
          onResetDefault={handleResetDefault}
        />
      )}

      <ShipmentDrawer
        shipment={selectedShipment}
        onClose={() => setSelectedShipment(null)}
      />
    </Layout>
  );
}
