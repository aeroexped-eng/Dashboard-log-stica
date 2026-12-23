import { computeDerivedFields } from './logisticsRules.ts';
import type { CompactDataset, LoadedDataset, RawShipmentInput, ShipmentRecord } from './types.ts';

export const COMPACT_COLUMNS = [
  'nfe',
  'volumes',
  'qtdPecas',
  'peso',
  'cfop',
  'codCli',
  'cnpj',
  'cliente',
  'razaoSocialRep',
  'valorFaturado',
  'frete',
  'cidade',
  'uf',
  'transportadora',
  'emissaoNfe',
  'embarque',
  'emissaoCte',
  'prazo',
  'entrega',
  'colecao',
  'tipoOcorrencia',
  'dataOcorrencia',
  'dataResolucao',
  'observacao',
] as const;

export function encodeCompactDataset(
  loaded: LoadedDataset,
): CompactDataset {
  const rows: CompactDataset['rows'] = loaded.records.map((r) => [
    r.nfe,
    r.volumes,
    r.qtdPecas,
    r.peso,
    r.cfop,
    r.codCli,
    r.cnpj,
    r.cliente,
    r.razaoSocialRep,
    r.valorFaturado,
    r.frete,
    r.cidade,
    r.uf,
    r.transportadora,
    r.emissaoNfe,
    r.embarque,
    r.emissaoCte,
    r.prazo,
    r.entrega,
    r.colecao,
    r.hasOcorrencia ? (r.status3 === 'Entregue' || r.status3 === 'Sem ocorrência' ? '' : r.status3) : '',
    r.dataOcorrencia,
    r.dataResolucao,
    r.observacao || '',
  ]);

  return {
    meta: loaded.meta,
    holidays: loaded.holidays,
    lookups: loaded.lookups,
    pendencies: loaded.pendencies,
    columns: COMPACT_COLUMNS,
    rows,
  };
}

export function decodeCompactDataset(compact: CompactDataset): LoadedDataset {
  const holidaySet = new Set(compact.holidays);
  const refDate = compact.meta.referenceDate;
  const records: ShipmentRecord[] = new Array(compact.rows.length);

  for (let i = 0; i < compact.rows.length; i++) {
    const row = compact.rows[i];
    const raw: RawShipmentInput = {
      nfe: String(row[0] ?? ''),
      volumes: Number(row[1] ?? 0),
      qtdPecas: row[2] === null || row[2] === undefined ? 0 : Number(row[2]),
      peso: Number(row[3] ?? 0),
      cfop: row[4] ? String(row[4]) : 'Venda',
      codCli: String(row[5] ?? ''),
      cnpj: String(row[6] ?? ''),
      cliente: String(row[7] ?? ''),
      razaoSocialRep: String(row[8] ?? ''),
      valorFaturado: Number(row[9] ?? 0),
      frete: row[10] === null || row[10] === undefined || row[10] === '' ? null : Number(row[10]),
      cidade: String(row[11] ?? ''),
      uf: String(row[12] ?? ''),
      transportadora: String(row[13] ?? ''),
      emissaoNfe: row[14] ? String(row[14]) : null,
      embarque: row[15] ? String(row[15]) : null,
      emissaoCte: row[16] ? String(row[16]) : null,
      prazo: row[17] ? String(row[17]) : null,
      entrega: row[18] ? String(row[18]) : null,
      colecao: String(row[19] ?? ''),
      tipoOcorrencia: row[20] ? String(row[20]) : null,
      dataOcorrencia: row[21] ? String(row[21]) : null,
      dataResolucao: row[22] ? String(row[22]) : null,
      observacao: row[23] ? String(row[23]) : null,
    };
    records[i] = computeDerivedFields(i + 1, raw, compact.lookups, holidaySet, refDate);
  }

  return {
    meta: compact.meta,
    holidays: compact.holidays,
    lookups: compact.lookups,
    pendencies: compact.pendencies,
    records,
  };
}
