import * as XLSX from 'xlsx';
import {
  buildPendenciesReport,
  computeDerivedFields,
  isExplicitOccurrence,
  normalizeOccurrenceLabel,
} from './logisticsRules.ts';
import {
  cleanText,
  normalizeCarrier,
  normalizeKey,
  parseExcelDate,
  parseNumber,
  todayIsoLocal,
} from './normalize.ts';
import type {
  LoadedDataset,
  LookupTables,
  RawShipmentInput,
  ShipmentRecord,
} from './types.ts';

function getColValue(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const key of Object.keys(row)) {
    const norm = normalizeKey(key);
    if (aliases.includes(norm)) {
      return row[key];
    }
  }
  return undefined;
}

function normalizeHeaderMap(headers: unknown[]): Map<string, number> {
  const map = new Map<string, number>();
  headers.forEach((h, idx) => {
    const norm = normalizeKey(h);
    if (norm && !map.has(norm)) {
      map.set(norm, idx);
    }
  });
  return map;
}

function findColIdx(headerMap: Map<string, number>, aliases: string[]): number {
  for (const alias of aliases) {
    const idx = headerMap.get(alias);
    if (idx !== undefined) return idx;
  }
  return -1;
}

function sheetToMatrix(sheet: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  }) as unknown[][];
}

function readLookupRepresentantes(wb: XLSX.WorkBook, sheetName: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!sheetName) return out;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: null,
  });
  for (const row of rows) {
    const razao = cleanText(getColValue(row, ['RAZAO SOCIAL', 'RAZAOSOCIAL', 'REPRESENTANTE ORIGINAL']));
    const nome = cleanText(getColValue(row, ['NOME', 'NOME CURTO', 'REPRESENTANTE']));
    if (razao && nome) {
      out[normalizeKey(razao)] = nome;
    }
  }
  return out;
}

function readLookupModal(wb: XLSX.WorkBook, sheetName: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!sheetName) return out;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: null,
  });
  for (const row of rows) {
    const transp = cleanText(getColValue(row, ['TRANSPORTADORA']));
    const modal = cleanText(getColValue(row, ['MODAL']));
    if (transp && modal) {
      out[normalizeKey(transp)] = modal;
    }
  }
  return out;
}

function readLookupCidades(
  wb: XLSX.WorkBook,
  sheetName: string | undefined,
): Record<string, { tipo: string; uf?: string; nome?: string }> {
  const out: Record<string, { tipo: string; uf?: string; nome?: string }> = {};
  if (!sheetName) return out;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: null,
  });
  for (const row of rows) {
    const cidade = cleanText(getColValue(row, ['CIDADE']));
    const tipo = cleanText(getColValue(row, ['TIPO', 'TIPO LOCALIDADE']));
    const uf = normalizeKey(getColValue(row, ['UF']));
    if (cidade && tipo) {
      out[normalizeKey(cidade)] = { tipo, uf: uf || undefined, nome: cidade };
    }
  }
  return out;
}

function readHolidays(wb: XLSX.WorkBook, sheetName: string | undefined): string[] {
  if (!sheetName) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: null,
  });
  const set = new Set<string>();
  for (const row of rows) {
    const dt = parseExcelDate(getColValue(row, ['DATA', 'FERIADO DATA', 'DATE']));
    if (dt) set.add(dt);
  }
  return Array.from(set).sort();
}

function findSheetByNames(wb: XLSX.WorkBook, candidates: string[]): string | undefined {
  for (const name of wb.SheetNames) {
    const norm = normalizeKey(name);
    if (candidates.includes(norm)) return name;
  }
  return undefined;
}

export function parseWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  filename: string,
  todayIso: string = todayIsoLocal(),
  fallbackLookups?: LookupTables,
  fallbackHolidays?: string[],
): LoadedDataset {
  const wb = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    cellNF: false,
    cellStyles: false,
    dense: true,
  });

  const unifiedSheetName = findSheetByNames(wb, ['BASE_UNIFICADA', 'BASE UNIFICADA', 'FBASEUNIFICADA']);
  const legacySheetName = findSheetByNames(wb, ['BASE']);
  const mainSheetName = unifiedSheetName || legacySheetName;

  if (!mainSheetName) {
    throw new Error(
      `Planilha inválida: não encontramos a aba "Base_Unificada" nem "Base". Abas encontradas: ${wb.SheetNames.join(', ')}.`,
    );
  }

  const formatDetected: 'unified' | 'legacy' = unifiedSheetName ? 'unified' : 'legacy';

  const repSheet = findSheetByNames(wb, ['DEPARA_REPRESENTANTES', 'DEPARA REPRESENTANTES', 'REPRESENTANTES']);
  const modalSheet = findSheetByNames(wb, ['DEPARA_MODAL', 'DEPARA MODAL', 'MODAL']);
  const cidadesSheet = findSheetByNames(wb, ['DEPARA_CIDADES', 'DEPARA CIDADES', 'TIPO']);
  const feriadosSheet = findSheetByNames(wb, ['FERIADOS']);
  const occSheet = findSheetByNames(wb, ['LANCAMENTO_OCORRENCIAS', 'LANCAMENTO OCORRENCIAS', 'OCORRENCIAS']);

  const lookups: LookupTables = {
    representantes: repSheet
      ? readLookupRepresentantes(wb, repSheet)
      : fallbackLookups?.representantes ?? {},
    modal: modalSheet ? readLookupModal(wb, modalSheet) : fallbackLookups?.modal ?? {},
    cidades: cidadesSheet
      ? readLookupCidades(wb, cidadesSheet)
      : fallbackLookups?.cidades ?? {},
  };

  const holidays = feriadosSheet ? readHolidays(wb, feriadosSheet) : fallbackHolidays ?? [];
  const holidaySet = new Set(holidays);

  // Optional occurrence overrides from Lancamento_Ocorrencias
  const occOverrides = new Map<
    string,
    { tipo: string; dataOcorrencia: string | null; dataResolucao: string | null; cfop: string; observacao: string }
  >();
  if (occSheet) {
    const occRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[occSheet], {
      defval: null,
    });
    for (const row of occRows) {
      const nfe = cleanText(getColValue(row, ['NF-E', 'NFE', 'NF']));
      if (!nfe) continue;
      occOverrides.set(normalizeKey(nfe), {
        tipo: cleanText(getColValue(row, ['TIPO_OCORRENCIA', 'TIPO OCORRENCIA', 'OCORRENCIA TIPO', 'STATUS 3'])),
        dataOcorrencia: parseExcelDate(getColValue(row, ['DATA_OCORRENCIA', 'DATA OCORRENCIA', 'OCORRENCIA'])),
        dataResolucao: parseExcelDate(getColValue(row, ['DATA_RESOLUCAO', 'DATA RESOLUCAO', 'RESOLUCAO'])),
        cfop: cleanText(getColValue(row, ['CFOP'])),
        observacao: cleanText(getColValue(row, ['OBSERVACAO', 'OBS'])),
      });
    }
  }

  const matrix = sheetToMatrix(wb.Sheets[mainSheetName]);
  if (matrix.length < 2) {
    throw new Error(`A aba "${mainSheetName}" não possui linhas de dados.`);
  }

  const headerMap = normalizeHeaderMap(matrix[0]);
  const col = {
    nfe: findColIdx(headerMap, ['NF-E', 'NFE', 'NUMERO NF', 'NF']),
    volumes: findColIdx(headerMap, ['VOLUMES']),
    qtdPecas: findColIdx(headerMap, ['QTD. PECAS', 'QTD PECAS', 'PECAS', 'QTDE_PECAS']),
    peso: findColIdx(headerMap, ['PESO', 'PESO REAL (KG)', 'PESOL']),
    cfop: findColIdx(headerMap, ['CFOP']),
    codCli: findColIdx(headerMap, ['CODCLI', 'COD CLI', 'CODIGO CLIENTE']),
    cnpj: findColIdx(headerMap, ['CNPJ']),
    cliente: findColIdx(headerMap, ['CLIENTE', 'NOME']),
    razaoSocialRep: findColIdx(headerMap, ['RAZAO SOCIAL', 'RAZAO SOCIAL REP', 'NOME_REPRESENTANTE']),
    valorFaturado: findColIdx(headerMap, ['VALOR FATURADO', 'VALOR_FATURADO', 'TOTAL_PRODUTOS']),
    frete: findColIdx(headerMap, ['FRETE', 'VAL_FRETE']),
    cidade: findColIdx(headerMap, ['CIDADE']),
    uf: findColIdx(headerMap, ['UF', 'COD_UF']),
    transportadora: findColIdx(headerMap, ['TRANSPORTADORA']),
    emissaoNfe: findColIdx(headerMap, ['EMISSAO NF-E', 'EMISSAO NFE', 'DT_EMISSAO_NOTA']),
    embarque: findColIdx(headerMap, ['EMBARQUE', 'DT_FINALIZADO']),
    emissaoCte: findColIdx(headerMap, ['EMISSAO CT-E', 'EMISSAO CTE']),
    prazo: findColIdx(headerMap, ['PRAZO', 'PREVISAOENTREGA']),
    entrega: findColIdx(headerMap, ['ENTREGA', 'ENTREGAREALIZADA']),
    colecao: findColIdx(headerMap, ['COLECAO']),
    status3: findColIdx(headerMap, ['STATUS 3', 'TIPO_OCORRENCIA', 'TIPO OCORRENCIA']),
    dataOcorrencia: findColIdx(headerMap, ['OCORRENCIA', 'DATA_OCORRENCIA', 'DATA OCORRENCIA']),
    dataResolucao: findColIdx(headerMap, ['RESOLUCAO', 'DATA_RESOLUCAO', 'DATA RESOLUCAO']),
    observacao: findColIdx(headerMap, ['OBSERVACAO', 'OBS']),
  };

  if (col.nfe === -1 || col.valorFaturado === -1 || col.transportadora === -1) {
    throw new Error(
      `A aba "${mainSheetName}" não contém as colunas obrigatórias (NF-e, Valor faturado, Transportadora).`,
    );
  }

  const records: ShipmentRecord[] = [];
  const seenNfe = new Set<string>();
  let duplicatasIgnoradas = 0;
  let linhasVaziasIgnoradas = 0;
  let minDate: string | null = null;
  let maxDate: string | null = null;
  const colSet = new Set<string>();

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    if (!row || row.length === 0) {
      linhasVaziasIgnoradas++;
      continue;
    }

    const nfeRaw = row[col.nfe];
    const nfe = cleanText(nfeRaw).replace(/\.0$/, '');
    if (!nfe) {
      linhasVaziasIgnoradas++;
      continue;
    }

    const nfeKey = normalizeKey(nfe);
    if (seenNfe.has(nfeKey)) {
      duplicatasIgnoradas++;
      continue;
    }
    seenNfe.add(nfeKey);

    const ov = occOverrides.get(nfeKey);
    const rawStatus3 = col.status3 !== -1 ? normalizeOccurrenceLabel(String(row[col.status3] ?? '')) : '';
    const tipoOcorrencia = ov?.tipo || (isExplicitOccurrence(rawStatus3) ? rawStatus3 : '');

    const raw: RawShipmentInput = {
      nfe,
      volumes: col.volumes !== -1 ? parseNumber(row[col.volumes]) ?? 0 : 0,
      qtdPecas: col.qtdPecas !== -1 ? parseNumber(row[col.qtdPecas]) ?? 0 : 0,
      peso: col.peso !== -1 ? parseNumber(row[col.peso]) ?? 0 : 0,
      cfop: ov?.cfop || (col.cfop !== -1 ? cleanText(row[col.cfop]) : 'Venda'),
      codCli: col.codCli !== -1 ? cleanText(row[col.codCli]).replace(/\.0$/, '') : '',
      cnpj: col.cnpj !== -1 ? cleanText(row[col.cnpj]) : '',
      cliente: col.cliente !== -1 ? cleanText(row[col.cliente]) : '',
      razaoSocialRep: col.razaoSocialRep !== -1 ? cleanText(row[col.razaoSocialRep]) : '',
      valorFaturado: col.valorFaturado !== -1 ? parseNumber(row[col.valorFaturado]) ?? 0 : 0,
      frete: col.frete !== -1 ? parseNumber(row[col.frete]) : null,
      cidade: col.cidade !== -1 ? cleanText(row[col.cidade]) : '',
      uf: col.uf !== -1 ? cleanText(row[col.uf]) : '',
      transportadora:
        col.transportadora !== -1 ? normalizeCarrier(row[col.transportadora]) : 'Outras',
      emissaoNfe: col.emissaoNfe !== -1 ? parseExcelDate(row[col.emissaoNfe]) : null,
      embarque: col.embarque !== -1 ? parseExcelDate(row[col.embarque]) : null,
      emissaoCte: col.emissaoCte !== -1 ? parseExcelDate(row[col.emissaoCte]) : null,
      prazo: col.prazo !== -1 ? parseExcelDate(row[col.prazo]) : null,
      entrega: col.entrega !== -1 ? parseExcelDate(row[col.entrega]) : null,
      colecao: col.colecao !== -1 ? cleanText(row[col.colecao]).replace(/\.0$/, '') : '',
      tipoOcorrencia,
      dataOcorrencia:
        ov?.dataOcorrencia ??
        (col.dataOcorrencia !== -1 ? parseExcelDate(row[col.dataOcorrencia]) : null),
      dataResolucao:
        ov?.dataResolucao ??
        (col.dataResolucao !== -1 ? parseExcelDate(row[col.dataResolucao]) : null),
      observacao: ov?.observacao || (col.observacao !== -1 ? cleanText(row[col.observacao]) : ''),
    };

    const rec = computeDerivedFields(records.length + 1, raw, lookups, holidaySet, todayIso);
    records.push(rec);

    if (rec.emissaoNfe) {
      if (!minDate || rec.emissaoNfe < minDate) minDate = rec.emissaoNfe;
      if (!maxDate || rec.emissaoNfe > maxDate) maxDate = rec.emissaoNfe;
    }
    if (rec.colecao) colSet.add(rec.colecao);
  }

  if (records.length === 0) {
    throw new Error(`Nenhuma nota fiscal válida encontrada na aba "${mainSheetName}".`);
  }

  const pendencies = buildPendenciesReport(
    records,
    lookups,
    duplicatasIgnoradas,
    linhasVaziasIgnoradas,
  );

  return {
    meta: {
      id: `imp-${Date.now()}`,
      sourceType: 'uploaded',
      filename,
      importedAt: new Date().toISOString(),
      referenceDate: todayIso,
      totalRows: records.length,
      minDate,
      maxDate,
      collections: Array.from(colSet).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
      formatDetected,
    },
    holidays,
    lookups,
    pendencies,
    records,
  };
}
