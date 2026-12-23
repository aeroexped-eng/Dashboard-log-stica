import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { encodeCompactDataset } from '../domain/datasetCodec.ts';
import { formatDateBr, formatInt } from '../domain/format.ts';
import { parseWorkbookBuffer } from '../domain/xlsxImporter.ts';
import type { ImportHistoryEntry, LoadedDataset } from '../domain/types.ts';

interface ImportPageProps {
  dataset: LoadedDataset;
  history: ImportHistoryEntry[];
  onImportSuccess: (newDataset: LoadedDataset) => Promise<void>;
  onResetDefault: () => Promise<void>;
}

export function ImportPage({
  dataset,
  history,
  onImportSuccess,
  onResetDefault,
}: ImportPageProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx') && !file.name.toLowerCase().endsWith('.xls')) {
      setFeedback({
        type: 'err',
        message: 'Formato inválido. Selecione um arquivo Excel (.xlsx ou .xls).',
      });
      return;
    }

    setProcessing(true);
    setFeedback(null);
    try {
      const t0 = performance.now();
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(
        buffer,
        file.name,
        undefined,
        dataset.lookups,
        dataset.holidays,
      );
      await onImportSuccess(parsed);
      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      setFeedback({
        type: 'ok',
        message: `Importado com sucesso: ${formatInt(parsed.meta.totalRows)} notas únicas de "${file.name}" em ${elapsed}s (aba ${parsed.meta.formatDetected === 'unified' ? 'Base_Unificada' : 'Base'}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Erro ao processar a planilha Excel.',
      });
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleExportJson = () => {
    const compact = encodeCompactDataset(dataset);
    const blob = new Blob([JSON.stringify(compact)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'default-dataset.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyLines = async (key: string, lines: string[]) => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const { meta, pendencies } = dataset;

  return (
    <div className="space-y-4 panel-enter">
      {/* Top Row: Upload Dropzone + Active Dataset Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h1 className="text-[17px] font-bold text-[#0B1F33]">
                Atualizar Base de Dados
              </h1>
              <p className="text-[12.5px] text-[#64748B] mt-0.5">
                Importe a planilha <strong className="text-[#0F172A]">BaseUnificada_Logistica.xlsx</strong> (ou o{' '}
                <strong className="text-[#0F172A]">BasePowerBi.xlsx</strong> legado) com 1 clique. O processamento
                ocorre 100% no seu navegador e fica salvo no IndexedDB local.
              </p>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className={`mt-2 border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
              dragging
                ? 'border-[#0284C7] bg-[#F0F9FF]'
                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0F4C81] hover:bg-[#F1F5F9]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls"
              aria-label="Selecionar planilha Excel"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
              }}
            />
            <div className="w-11 h-11 rounded-full bg-[#0B1F33] text-white mx-auto flex items-center justify-center mb-3">
              {processing ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Upload className="w-5 h-5" />
              )}
            </div>
            <div className="text-[14px] font-bold text-[#0B1F33]">
              {processing ? 'Processando planilha e validando regras...' : 'Arraste sua planilha Excel aqui ou clique para escolher'}
            </div>
            <div className="text-[12px] text-[#64748B] mt-1">
              Suporta <code>.xlsx</code> com aba <code>Base_Unificada</code> + abas de De-Para e Ocorrências
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-3 px-3.5 py-2.5 rounded-md border flex items-start gap-2 text-[12.5px] ${
                feedback.type === 'ok'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </section>

        {/* Active dataset info */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-[14px] font-bold text-[#0B1F33] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#0F4C81]" />
                Base Ativa no Dashboard
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                  meta.sourceType === 'uploaded'
                    ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                    : 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]'
                }`}
              >
                {meta.sourceType === 'uploaded' ? 'Importada localmente' : 'Base padrão (publicada)'}
              </span>
            </div>

            <dl className="divide-y divide-[#F1F5F9] text-[12.5px]">
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Arquivo</dt>
                <dd className="font-semibold text-[#0F172A] truncate max-w-[240px]" title={meta.filename}>
                  {meta.filename}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Notas únicas carregadas</dt>
                <dd className="font-tabular font-bold text-[#0B1F33]">{formatInt(meta.totalRows)}</dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Duplicatas removidas</dt>
                <dd className="font-tabular font-semibold text-[#B45309]">
                  {formatInt(pendencies.duplicatasIgnoradas)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Período de Emissão</dt>
                <dd className="font-tabular text-[#0F172A]">
                  {formatDateBr(meta.minDate)} a {formatDateBr(meta.maxDate)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Coleções</dt>
                <dd className="font-tabular font-semibold text-[#0F172A]">
                  {meta.collections.join(', ')}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-[#64748B]">Data de referência (hoje)</dt>
                <dd className="font-tabular text-[#0F172A]">{formatDateBr(meta.referenceDate)}</dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex-1 h-9 px-3 rounded-md bg-[#0B1F33] hover:bg-[#132E47] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Use este arquivo em web/public/data/default-dataset.json para atualizar o GitHub Pages"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar default-dataset.json
            </button>
            {meta.sourceType === 'uploaded' && (
              <button
                type="button"
                onClick={() => {
                  void onResetDefault();
                  setFeedback({ type: 'ok', message: 'Base padrão restaurada com sucesso.' });
                }}
                className="h-9 px-3 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar padrão
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Diagnostic & Pendencies */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="text-[13px] font-bold text-[#0B1F33]">
                Cidades sem Tipo ({pendencies.cidadesSemTipo.length})
              </h3>
              <p className="text-[11px] text-[#64748B]">Adicione na aba <code>DePara_Cidades</code></p>
            </div>
            {pendencies.cidadesSemTipo.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void copyLines(
                    'cidades',
                    pendencies.cidadesSemTipo.map((c) => `${c.cidade}\tComum\t${c.uf}`),
                  )
                }
                className="h-7 px-2 rounded border border-[#CBD5E1] text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedKey === 'cidades' ? 'Copiado!' : 'Copiar'}
              </button>
            )}
          </div>
          <ul className="max-h-[220px] overflow-y-auto custom-scroll divide-y divide-[#F1F5F9] text-[12px]">
            {pendencies.cidadesSemTipo.slice(0, 50).map((c) => (
              <li key={`${c.cidade}-${c.uf}`} className="py-1.5 flex justify-between gap-2">
                <span className="text-[#0F172A] truncate">
                  {c.cidade} <span className="text-[#64748B]">({c.uf})</span>
                </span>
                <span className="font-tabular font-semibold text-[#B45309] shrink-0">
                  {c.count} NFs
                </span>
              </li>
            ))}
            {pendencies.cidadesSemTipo.length === 0 && (
              <li className="py-6 text-center text-[#0F766E] font-medium">
                Todas as cidades estão classificadas!
              </li>
            )}
          </ul>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="text-[13px] font-bold text-[#0B1F33]">
                Representantes sem De-Para ({pendencies.representantesSemDePara.length})
              </h3>
              <p className="text-[11px] text-[#64748B]">Adicione na aba <code>DePara_Representantes</code></p>
            </div>
            {pendencies.representantesSemDePara.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void copyLines(
                    'reps',
                    pendencies.representantesSemDePara.map((r) => r.razaoSocial),
                  )
                }
                className="h-7 px-2 rounded border border-[#CBD5E1] text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC] flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedKey === 'reps' ? 'Copiado!' : 'Copiar'}
              </button>
            )}
          </div>
          <ul className="max-h-[220px] overflow-y-auto custom-scroll divide-y divide-[#F1F5F9] text-[12px]">
            {pendencies.representantesSemDePara.map((r) => (
              <li key={r.razaoSocial} className="py-1.5 flex justify-between gap-2">
                <span className="text-[#0F172A] truncate" title={r.razaoSocial}>
                  {r.razaoSocial}
                </span>
                <span className="font-tabular font-semibold text-[#B45309] shrink-0">
                  {r.count} NFs
                </span>
              </li>
            ))}
            {pendencies.representantesSemDePara.length === 0 && (
              <li className="py-6 text-center text-[#0F766E] font-medium">
                Todos os representantes possuem nome curto!
              </li>
            )}
          </ul>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <h3 className="text-[13px] font-bold text-[#0B1F33]">
            Saúde do Rastreio &amp; Modal
          </h3>
          <p className="text-[11px] text-[#64748B] mb-3">Lacunas que impactam SLA e classificação</p>
          <dl className="space-y-2 text-[12.5px]">
            <div className="flex justify-between items-center py-1.5 border-b border-[#F1F5F9]">
              <dt className="text-[#334155]">Notas sem Previsão (Prazo)</dt>
              <dd className="font-tabular font-bold text-[#B91C1C]">
                {formatInt(pendencies.notasSemPrazo)}
              </dd>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-[#F1F5F9]">
              <dt className="text-[#334155]">Notas sem Data de Entrega</dt>
              <dd className="font-tabular font-bold text-[#0F4C81]">
                {formatInt(pendencies.notasSemEntrega)}
              </dd>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-[#F1F5F9]">
              <dt className="text-[#334155]">Notas sem Valor de Frete</dt>
              <dd className="font-tabular font-semibold text-[#334155]">
                {formatInt(pendencies.notasSemFrete)}
              </dd>
            </div>
            <div className="pt-1">
              <div className="text-[11px] font-semibold text-[#64748B] uppercase mb-1">
                Transportadoras sem Modal ({pendencies.transportadorasSemModal.length})
              </div>
              {pendencies.transportadorasSemModal.length === 0 ? (
                <div className="text-[12px] text-[#0F766E] font-medium">Todas classificadas</div>
              ) : (
                <ul className="space-y-1 text-[12px]">
                  {pendencies.transportadorasSemModal.map((t) => (
                    <li key={t.transportadora} className="flex justify-between">
                      <span className="text-[#0F172A]">{t.transportadora}</span>
                      <span className="font-tabular text-[#B45309] font-semibold">{t.count} NF</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </dl>
        </div>
      </section>

      {/* Import History */}
      {history.length > 0 && (
        <section className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <h3 className="text-[13px] font-bold text-[#0B1F33] flex items-center gap-1.5 mb-2.5">
            <History className="w-4 h-4 text-[#0F4C81]" />
            Histórico de Importações Neste Navegador
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] text-[11px] uppercase">
                  <th className="py-2 pr-3">Arquivo</th>
                  <th className="py-2 px-3">Formato</th>
                  <th className="py-2 px-3 text-right">Notas</th>
                  <th className="py-2 px-3 text-right">Cidades pendentes</th>
                  <th className="py-2 px-3 text-right">Sem Prazo</th>
                  <th className="py-2 pl-3 text-right">Data/Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-medium text-[#0F172A]">{h.filename}</td>
                    <td className="py-2 px-3 text-[#475569]">{h.formatDetected}</td>
                    <td className="py-2 px-3 text-right font-tabular">{formatInt(h.totalRows)}</td>
                    <td className="py-2 px-3 text-right font-tabular">{h.cidadesSemTipo}</td>
                    <td className="py-2 px-3 text-right font-tabular">{formatInt(h.notasSemPrazo)}</td>
                    <td className="py-2 pl-3 text-right font-tabular text-[#64748B]">
                      {new Date(h.importedAt).toLocaleString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
