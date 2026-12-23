import {
  calendarDaysDiff,
  cleanText,
  isoToUtcMs,
  normalizeKey,
  regionByUf,
  titleCasePt,
  todayIsoLocal,
} from './normalize.ts';
import type {
  ColecaoDashboardData,
  DashboardFilters,
  FilterOptions,
  LookupTables,
  OcorrenciasDashboardData,
  RawShipmentInput,
  ShipmentRecord,
  Status1,
  Status2,
} from './types.ts';

const MS_PER_DAY = 86_400_000;

export const MAIN_CARRIERS = [
  'Accert',
  'Braspress',
  'CarvaLima',
  'Favorita',
  'Fedex',
  'G5 Log',
  'Rodonaves',
  'Transpress',
  'VitLog',
] as const;

const MAIN_CARRIER_SET = new Set<string>(MAIN_CARRIERS);

const REGION_ORDER = ['Sul', 'Centro-Oeste', 'Sudeste', 'Nordeste', 'Norte'];
const TIPO_ORDER = ['Comum', 'Capital', 'Não encontrado', 'Seca', 'Fluvial'];
const MONTH_NAMES = [
  'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez',
];

const NON_OCCURRENCE_STATUS3 = new Set(['', 'ENTREGUE', 'SEM OCORRENCIA']);

/**
 * Equivalente exato ao NETWORKDAYS(start, end, Feriados) do Excel:
 * conta dias úteis inclusivos entre start e end, descontando sábados, domingos e feriados.
 * Se start > end, retorna valor negativo (preservando expedições negativas do BI).
 */
export function businessDaysInclusive(
  startIso: string | null,
  endIso: string | null,
  holidaySet: Set<string>,
): number | null {
  if (!startIso || !endIso) return null;
  let startMs = isoToUtcMs(startIso);
  let endMs = isoToUtcMs(endIso);
  let sign = 1;
  if (startMs > endMs) {
    sign = -1;
    const tmp = startMs;
    startMs = endMs;
    endMs = tmp;
  }

  let count = 0;
  for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
    const dt = new Date(ms);
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (holidaySet.size > 0) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      if (holidaySet.has(`${y}-${m}-${d}`)) continue;
    }
    count++;
  }
  return sign * count;
}

export function isExplicitOccurrence(tipoOcorrencia: string | null | undefined): boolean {
  const key = normalizeKey(tipoOcorrencia);
  return key !== '' && !NON_OCCURRENCE_STATUS3.has(key);
}

export function normalizeOccurrenceLabel(raw: string | null | undefined): string {
  const clean = cleanText(raw);
  const key = normalizeKey(clean);
  if (!key) return '';
  if (key === 'OCORRENCIA') return 'Ocorrência';
  if (key === 'DEVOLVIDA') return 'Devolvida';
  if (key === 'APREENDIDA') return 'Apreendida';
  if (key === 'REENTREGA') return 'Reentrega';
  if (key === 'SEM OCORRENCIA') return 'Sem ocorrência';
  if (key === 'ENTREGUE') return 'Entregue';
  return clean;
}

export function computeDerivedFields(
  id: number,
  raw: RawShipmentInput,
  lookups: LookupTables,
  holidaySet: Set<string>,
  todayIso: string = todayIsoLocal(),
): ShipmentRecord {
  const uf = normalizeKey(raw.uf);
  const cidade = cleanText(raw.cidade);
  const transportadora = cleanText(raw.transportadora) || 'Outras';
  const razaoSocialRep = cleanText(raw.razaoSocialRep);
  const colecao = cleanText(raw.colecao) || 'Sem coleção';

  const repKey = normalizeKey(razaoSocialRep);
  const representante = repKey
    ? lookups.representantes[repKey] || razaoSocialRep
    : 'Não informado';

  const modalKey = normalizeKey(transportadora);
  const modal = lookups.modal[modalKey] || 'Não classificado';

  const cidadeKey = normalizeKey(cidade);
  const tipoLocalidade = cidadeKey
    ? lookups.cidades[cidadeKey]?.tipo || 'Não encontrado'
    : 'Não encontrado';

  const regiao = regionByUf(uf);
  const volumes = Number.isFinite(raw.volumes) ? raw.volumes : 0;
  const qtdPecas = raw.qtdPecas !== null && Number.isFinite(raw.qtdPecas) ? raw.qtdPecas : 0;
  const peso = Number.isFinite(raw.peso) ? raw.peso : 0;
  const pesoCubado = Math.round(13.1 * volumes * 100) / 100;
  const valorFaturado = Number.isFinite(raw.valorFaturado) ? raw.valorFaturado : 0;
  const frete = raw.frete !== null && Number.isFinite(raw.frete) ? raw.frete : null;

  const emissaoNfe = raw.emissaoNfe || null;
  const embarque = raw.embarque || null;
  const emissaoCte = raw.emissaoCte || null;
  const prazo = raw.prazo || null;
  const entrega = raw.entrega || null;

  const expedicao = businessDaysInclusive(emissaoNfe, embarque, holidaySet);
  const cteDias = businessDaysInclusive(embarque, emissaoCte, holidaySet);
  const qtdPrazo = businessDaysInclusive(emissaoCte, prazo, holidaySet);
  const leadtime = businessDaysInclusive(emissaoCte, entrega, holidaySet);
  const percentual = valorFaturado > 0 && frete !== null ? frete / valorFaturado : null;

  let status2: Status2;
  if (!entrega || !prazo) {
    status2 = 'Em Transporte';
  } else if (entrega > prazo) {
    status2 = 'Atrasado';
  } else if (entrega < prazo) {
    status2 = 'Antes do Prazo';
  } else {
    status2 = 'No prazo';
  }

  let status1: Status1;
  if (entrega) {
    status1 = 'Encerrado';
  } else if (prazo && prazo < todayIso) {
    status1 = 'Em trânsito fora do prazo';
  } else {
    status1 = 'Em trânsito no prazo';
  }

  const tipoOccNormalized = normalizeOccurrenceLabel(raw.tipoOcorrencia);
  const hasExplicitType = isExplicitOccurrence(tipoOccNormalized);
  const dataOcorrencia = raw.dataOcorrencia || null;
  const dataResolucao = raw.dataResolucao || null;
  const hasOcorrencia = hasExplicitType || Boolean(dataOcorrencia);

  // Correção do bug do BasePowerBi.xlsx: notas entregues sem ocorrência voltam a ser "Entregue"
  let status3: string;
  if (hasExplicitType) {
    status3 = tipoOccNormalized;
  } else if (status2 === 'Em Transporte') {
    status3 = 'Sem ocorrência';
  } else {
    status3 = 'Entregue';
  }

  const cfopKey = normalizeKey(raw.cfop);
  const cfop: 'Venda' | 'Devolução' = cfopKey.includes('DEVOLU') ? 'Devolução' : 'Venda';

  // Situação e Qtd. Dias só existem para linhas com ocorrência registrada
  const situacao = hasOcorrencia
    ? dataResolucao || entrega
      ? 'Fechada'
      : 'Aberta'
    : null;

  const qtdDiasOcorrencia = dataOcorrencia
    ? calendarDaysDiff(dataOcorrencia, dataResolucao || todayIso)
    : null;

  return {
    id,
    nfe: cleanText(raw.nfe),
    volumes,
    qtdPecas,
    peso,
    pesoCubado,
    cfop,
    codCli: cleanText(raw.codCli),
    cnpj: cleanText(raw.cnpj),
    cliente: cleanText(raw.cliente),
    representante,
    razaoSocialRep,
    valorFaturado,
    frete,
    cidade,
    uf,
    regiao,
    transportadora,
    modal,
    emissaoNfe,
    embarque,
    emissaoCte,
    prazo,
    entrega,
    tipoLocalidade,
    expedicao,
    cteDias,
    qtdPrazo,
    leadtime,
    percentual,
    status1,
    status2,
    status3,
    colecao,
    dataOcorrencia,
    dataResolucao,
    qtdDiasOcorrencia,
    situacao,
    hasOcorrencia,
    observacao: cleanText(raw.observacao),
  };
}

export function createEmptyFilters(): DashboardFilters {
  return {
    colecoes: [],
    dataInicio: '',
    dataFim: '',
    regioes: [],
    ufs: [],
    transportadoras: [],
    representantes: [],
    modais: [],
    tiposLocalidade: [],
    status1: [],
    status2: [],
    status3: [],
    cidades: [],
  };
}

export function countActiveFilters(f: DashboardFilters): number {
  let total = 0;
  total += f.colecoes.length;
  if (f.dataInicio) total++;
  if (f.dataFim) total++;
  total += f.regioes.length;
  total += f.ufs.length;
  total += f.transportadoras.length;
  total += f.representantes.length;
  total += f.modais.length;
  total += f.tiposLocalidade.length;
  total += f.status1.length;
  total += f.status2.length;
  total += f.status3.length;
  total += f.cidades.length;
  return total;
}

export function filterShipments(
  records: ShipmentRecord[],
  filters: DashboardFilters,
): ShipmentRecord[] {
  const hasCol = filters.colecoes.length > 0;
  const colSet = hasCol ? new Set(filters.colecoes) : null;
  const hasReg = filters.regioes.length > 0;
  const regSet = hasReg ? new Set(filters.regioes) : null;
  const hasUf = filters.ufs.length > 0;
  const ufSet = hasUf ? new Set(filters.ufs) : null;
  const hasTransp = filters.transportadoras.length > 0;
  const transpSet = hasTransp ? new Set(filters.transportadoras) : null;
  const hasRep = filters.representantes.length > 0;
  const repSet = hasRep ? new Set(filters.representantes) : null;
  const hasModal = filters.modais.length > 0;
  const modalSet = hasModal ? new Set(filters.modais) : null;
  const hasTipo = filters.tiposLocalidade.length > 0;
  const tipoSet = hasTipo ? new Set(filters.tiposLocalidade) : null;
  const hasS1 = filters.status1.length > 0;
  const s1Set = hasS1 ? new Set(filters.status1) : null;
  const hasS2 = filters.status2.length > 0;
  const s2Set = hasS2 ? new Set(filters.status2) : null;
  const hasS3 = filters.status3.length > 0;
  const s3Set = hasS3 ? new Set(filters.status3) : null;
  const hasCid = filters.cidades.length > 0;
  const cidSet = hasCid ? new Set(filters.cidades.map(normalizeKey)) : null;

  const start = filters.dataInicio || '';
  const end = filters.dataFim || '';

  const out: ShipmentRecord[] = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (colSet && !colSet.has(r.colecao)) continue;
    if (start && (!r.emissaoNfe || r.emissaoNfe < start)) continue;
    if (end && (!r.emissaoNfe || r.emissaoNfe > end)) continue;
    if (regSet && !regSet.has(r.regiao)) continue;
    if (ufSet && !ufSet.has(r.uf)) continue;
    if (transpSet && !transpSet.has(r.transportadora)) continue;
    if (repSet && !repSet.has(r.representante)) continue;
    if (modalSet && !modalSet.has(r.modal)) continue;
    if (tipoSet && !tipoSet.has(r.tipoLocalidade)) continue;
    if (s1Set && !s1Set.has(r.status1)) continue;
    if (s2Set && !s2Set.has(r.status2)) continue;
    if (s3Set && !s3Set.has(r.status3)) continue;
    if (cidSet && !cidSet.has(normalizeKey(r.cidade))) continue;
    out.push(r);
  }
  return out;
}

export function extractFilterOptions(records: ShipmentRecord[]): FilterOptions {
  const colecoes = new Set<string>();
  const regioes = new Set<string>();
  const ufs = new Set<string>();
  const transportadoras = new Set<string>();
  const representantes = new Set<string>();
  const modais = new Set<string>();
  const tipos = new Set<string>();
  let minDate = '';
  let maxDate = '';

  for (const r of records) {
    if (r.colecao) colecoes.add(r.colecao);
    if (r.regiao) regioes.add(r.regiao);
    if (r.uf) ufs.add(r.uf);
    if (r.transportadora) transportadoras.add(r.transportadora);
    if (r.representante) representantes.add(r.representante);
    if (r.modal) modais.add(r.modal);
    if (r.tipoLocalidade) tipos.add(r.tipoLocalidade);
    if (r.emissaoNfe) {
      if (!minDate || r.emissaoNfe < minDate) minDate = r.emissaoNfe;
      if (!maxDate || r.emissaoNfe > maxDate) maxDate = r.emissaoNfe;
    }
  }

  return {
    colecoes: Array.from(colecoes).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
    regioes: Array.from(regioes).sort((a, b) => {
      const ia = REGION_ORDER.indexOf(a);
      const ib = REGION_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      return a.localeCompare(b, 'pt-BR');
    }),
    ufs: Array.from(ufs).sort(),
    transportadoras: Array.from(transportadoras).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    representantes: Array.from(representantes).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    modais: Array.from(modais).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    tiposLocalidade: Array.from(tipos).sort((a, b) => {
      const ia = TIPO_ORDER.indexOf(a);
      const ib = TIPO_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      return a.localeCompare(b, 'pt-BR');
    }),
    minDate,
    maxDate,
  };
}

export function aggregateColecao(records: ShipmentRecord[]): ColecaoDashboardData {
  let totalFaturado = 0;
  let totalFrete = 0;
  let volumes = 0;
  let pesoTotal = 0;
  let totalPecas = 0;
  let leadSum = 0;
  let leadCount = 0;
  let expSum = 0;
  let expCount = 0;
  let noPrazoOuAntes = 0;
  let totalEntreguesPrazo = 0;
  let totalComOcorrencia = 0;

  const clientSet = new Set<string>();
  const colSet = new Set<string>();

  const expByDay = new Map<number, { total: number; byCol: Map<string, number> }>();
  const carrierAgg = new Map<string, { frete: number; faturado: number; count: number }>();
  const ufAgg = new Map<string, { frete: number; faturado: number; count: number }>();
  const s1Agg = new Map<string, number>();
  const s2Agg = new Map<string, number>();
  const s3Agg = new Map<string, number>();
  const repAgg = new Map<string, { count: number; faturado: number }>();
  const regColLead = new Map<string, Map<string, { expSum: number; expN: number; leadSum: number; leadN: number }>>();
  const regColPct = new Map<string, Map<string, { frete: number; faturado: number }>>();
  const tipoColPct = new Map<string, Map<string, { frete: number; faturado: number }>>();
  const cityAgg = new Map<string, { label: string; uf: string; sum: number; count: number }>();
  const monthAgg = new Map<string, { ano: string; mesIdx: number; count: number }>();
  const cfopAgg = new Map<string, number>();

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const freteVal = r.frete ?? 0;

    totalFaturado += r.valorFaturado;
    totalFrete += freteVal;
    volumes += r.volumes;
    pesoTotal += r.peso;
    totalPecas += r.qtdPecas;
    if (r.codCli) clientSet.add(r.codCli);
    if (r.colecao) colSet.add(r.colecao);

    if (r.leadtime !== null) {
      leadSum += r.leadtime;
      leadCount++;
    }
    if (r.expedicao !== null) {
      expSum += r.expedicao;
      expCount++;
    }
    if (r.status2 === 'Antes do Prazo' || r.status2 === 'No prazo') {
      noPrazoOuAntes++;
      totalEntreguesPrazo++;
    } else if (r.status2 === 'Atrasado') {
      totalEntreguesPrazo++;
    }
    if (r.hasOcorrencia) {
      totalComOcorrencia++;
    }

    // 1. Expedidas por dia (< 11, preserva negativos como -2)
    if (r.expedicao !== null && r.expedicao < 11) {
      let bucket = expByDay.get(r.expedicao);
      if (!bucket) {
        bucket = { total: 0, byCol: new Map() };
        expByDay.set(r.expedicao, bucket);
      }
      bucket.total++;
      bucket.byCol.set(r.colecao, (bucket.byCol.get(r.colecao) ?? 0) + 1);
    }

    // 2. Percentual por Transportadora (apenas as 9 principais)
    if (MAIN_CARRIER_SET.has(r.transportadora)) {
      let c = carrierAgg.get(r.transportadora);
      if (!c) {
        c = { frete: 0, faturado: 0, count: 0 };
        carrierAgg.set(r.transportadora, c);
      }
      c.frete += freteVal;
      c.faturado += r.valorFaturado;
      c.count++;
    }

    // 3. Percentual por Estado
    if (r.uf) {
      let u = ufAgg.get(r.uf);
      if (!u) {
        u = { frete: 0, faturado: 0, count: 0 };
        ufAgg.set(r.uf, u);
      }
      u.frete += freteVal;
      u.faturado += r.valorFaturado;
      u.count++;
    }

    // 4, 7, 10. Status 1, 2, 3
    s1Agg.set(r.status1, (s1Agg.get(r.status1) ?? 0) + 1);
    s2Agg.set(r.status2, (s2Agg.get(r.status2) ?? 0) + 1);
    s3Agg.set(r.status3, (s3Agg.get(r.status3) ?? 0) + 1);

    // 5 & 9. Região x Coleção
    if (r.regiao) {
      let leadMap = regColLead.get(r.regiao);
      if (!leadMap) {
        leadMap = new Map();
        regColLead.set(r.regiao, leadMap);
      }
      let l = leadMap.get(r.colecao);
      if (!l) {
        l = { expSum: 0, expN: 0, leadSum: 0, leadN: 0 };
        leadMap.set(r.colecao, l);
      }
      if (r.expedicao !== null) { l.expSum += r.expedicao; l.expN++; }
      if (r.leadtime !== null) { l.leadSum += r.leadtime; l.leadN++; }

      let pctMap = regColPct.get(r.regiao);
      if (!pctMap) {
        pctMap = new Map();
        regColPct.set(r.regiao, pctMap);
      }
      let p = pctMap.get(r.colecao);
      if (!p) {
        p = { frete: 0, faturado: 0 };
        pctMap.set(r.colecao, p);
      }
      p.frete += freteVal;
      p.faturado += r.valorFaturado;
    }

    // 6. Tipo de localidade x Coleção
    const tipoKey = r.tipoLocalidade || 'Não encontrado';
    let tMap = tipoColPct.get(tipoKey);
    if (!tMap) {
      tMap = new Map();
      tipoColPct.set(tipoKey, tMap);
    }
    let tp = tMap.get(r.colecao);
    if (!tp) {
      tp = { frete: 0, faturado: 0 };
      tMap.set(r.colecao, tp);
    }
    tp.frete += freteVal;
    tp.faturado += r.valorFaturado;

    // 8. Representante
    let rep = repAgg.get(r.representante);
    if (!rep) {
      rep = { count: 0, faturado: 0 };
      repAgg.set(r.representante, rep);
    }
    rep.count++;
    rep.faturado += r.valorFaturado;

    // 11. LeadTime por cidade (agrupa por chave normalizada para unir TABATINGA e Tabatinga)
    if (r.cidade && r.leadtime !== null) {
      const ck = `${normalizeKey(r.cidade)}||${r.uf}`;
      let ci = cityAgg.get(ck);
      if (!ci) {
        ci = { label: titleCasePt(r.cidade), uf: r.uf, sum: 0, count: 0 };
        cityAgg.set(ck, ci);
      }
      ci.sum += r.leadtime;
      ci.count++;
    }

    // 12. Notas por mês (Emissão NF-e)
    if (r.emissaoNfe) {
      const ano = r.emissaoNfe.slice(0, 4);
      const mesStr = r.emissaoNfe.slice(5, 7);
      const key = `${ano}-${mesStr}`;
      let mo = monthAgg.get(key);
      if (!mo) {
        mo = { ano, mesIdx: Number(mesStr) - 1, count: 0 };
        monthAgg.set(key, mo);
      }
      mo.count++;
    }

    // 13. CFOP
    cfopAgg.set(r.cfop, (cfopAgg.get(r.cfop) ?? 0) + 1);
  }

  const totalCte = records.length;
  const collections = Array.from(colSet).sort((a, b) =>
    a.localeCompare(b, 'pt-BR', { numeric: true }),
  );

  const expedidasPorDia = Array.from(expByDay.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([dia, b]) => {
      const row: { dia: number; total: number; [col: string]: number } = {
        dia,
        total: b.total,
      };
      for (const col of collections) {
        row[col] = b.byCol.get(col) ?? 0;
      }
      return row;
    });

  const percentualPorTransportadora = Array.from(carrierAgg.entries())
    .map(([transportadora, v]) => ({
      transportadora,
      percentual: v.faturado > 0 ? (v.frete / v.faturado) * 100 : 0,
      frete: v.frete,
      faturado: v.faturado,
      count: v.count,
    }))
    .sort((a, b) => a.percentual - b.percentual);

  const percentualPorEstado = Array.from(ufAgg.entries())
    .map(([uf, v]) => ({
      uf,
      percentual: v.faturado > 0 ? (v.frete / v.faturado) * 100 : 0,
      frete: v.frete,
      faturado: v.faturado,
      count: v.count,
    }))
    .sort((a, b) => b.percentual - a.percentual);

  const toPie = (map: Map<string, number>, order?: string[]) => {
    const entries = Array.from(map.entries()).map(([name, value]) => ({
      name,
      value,
      pct: totalCte > 0 ? (value / totalCte) * 100 : 0,
    }));
    if (order) {
      entries.sort((a, b) => {
        const ia = order.indexOf(a.name);
        const ib = order.indexOf(b.name);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b.value - a.value;
      });
    } else {
      entries.sort((a, b) => b.value - a.value);
    }
    return entries;
  };

  const leadTimePorRegiao = REGION_ORDER.filter((reg) => regColLead.has(reg)).map((regiao) => {
    const map = regColLead.get(regiao)!;
    const row: { regiao: string; [col: string]: string | number } = { regiao };
    for (const col of collections) {
      const v = map.get(col);
      if (v && (v.expN > 0 || v.leadN > 0)) {
        const avgExp = v.expN > 0 ? v.expSum / v.expN : 0;
        const avgLead = v.leadN > 0 ? v.leadSum / v.leadN : 0;
        row[col] = Math.round((avgExp + avgLead) * 10) / 10;
      } else {
        row[col] = 0;
      }
    }
    return row;
  });

  const percentualPorTipoLocalidade = Array.from(tipoColPct.keys())
    .sort((a, b) => {
      const ia = TIPO_ORDER.indexOf(a);
      const ib = TIPO_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'pt-BR');
    })
    .map((tipo) => {
      const map = tipoColPct.get(tipo)!;
      const row: { tipo: string; [col: string]: string | number } = { tipo };
      for (const col of collections) {
        const v = map.get(col);
        row[col] = v && v.faturado > 0 ? Math.round((v.frete / v.faturado) * 1000) / 10 : 0;
      }
      return row;
    });

  const percentualPorRegiao = REGION_ORDER.filter((reg) => regColPct.has(reg)).map((regiao) => {
    const map = regColPct.get(regiao)!;
    const row: { regiao: string; [col: string]: string | number } = { regiao };
    for (const col of collections) {
      const v = map.get(col);
      row[col] = v && v.faturado > 0 ? Math.round((v.frete / v.faturado) * 1000) / 10 : 0;
    }
    return row;
  });

  const notasPorRepresentante = Array.from(repAgg.entries())
    .map(([representante, v]) => ({
      representante,
      count: v.count,
      faturado: v.faturado,
    }))
    .sort((a, b) => b.count - a.count);

  const leadTimePorCidade = Array.from(cityAgg.values())
    .map((v) => ({
      cidade: v.label,
      uf: v.uf,
      lead: Math.round((v.sum / v.count) * 10) / 10,
      count: v.count,
    }))
    .sort((a, b) => b.lead - a.lead);

  const notasPorMes = Array.from(monthAgg.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, v]) => {
      const mes = MONTH_NAMES[v.mesIdx] || key.slice(5, 7);
      return {
        key,
        label: `${mes}/${v.ano.slice(2)}`,
        ano: v.ano,
        mes,
        count: v.count,
      };
    });

  const cfop = Array.from(cfopAgg.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return {
    kpis: {
      totalFaturado,
      totalFrete,
      porcentagemFrete: totalFaturado > 0 ? totalFrete / totalFaturado : 0,
      totalCte,
      volumes,
      ticketMedio: totalCte > 0 ? totalFaturado / totalCte : 0,
      leadTransportadora: leadCount > 0 ? leadSum / leadCount : 0,
      leadExpedicao: expCount > 0 ? expSum / expCount : 0,
      pesoTotal,
      totalClientes: clientSet.size,
      sla: totalEntreguesPrazo > 0 ? noPrazoOuAntes / totalEntreguesPrazo : 0,
      otif: totalCte > 0 ? (totalCte - totalComOcorrencia) / totalCte : 0,
      totalPecas,
    },
    collections,
    expedidasPorDia,
    percentualPorTransportadora,
    percentualPorEstado,
    statusTransporte: toPie(s1Agg, [
      'Encerrado',
      'Em trânsito no prazo',
      'Em trânsito fora do prazo',
    ]),
    leadTimePorRegiao,
    percentualPorTipoLocalidade,
    statusEntrega: toPie(s2Agg, [
      'Antes do Prazo',
      'No prazo',
      'Atrasado',
      'Em Transporte',
    ]),
    notasPorRepresentante,
    percentualPorRegiao,
    entregaXOcorrencias: toPie(s3Agg, [
      'Entregue',
      'Sem ocorrência',
      'Devolvida',
      'Apreendida',
      'Reentrega',
      'Ocorrência',
    ]),
    leadTimePorCidade,
    notasPorMes,
    cfop,
  };
}

export function aggregateOcorrencias(records: ShipmentRecord[]): OcorrenciasDashboardData {
  const occs = records.filter((r) => r.situacao === 'Aberta' || r.situacao === 'Fechada');

  let totalFaturado = 0;
  let abertas = 0;
  let fechadas = 0;
  let diasSum = 0;
  let diasCount = 0;

  const byDia = new Map<number, number>();
  const byS2 = new Map<string, number>();
  const bySit = new Map<string, number>();
  const byUf = new Map<string, number>();
  const byRep = new Map<string, number>();
  const byTransp = new Map<string, number>();

  for (const r of occs) {
    totalFaturado += r.valorFaturado;
    if (r.situacao === 'Aberta') abertas++;
    if (r.situacao === 'Fechada') fechadas++;

    if (r.qtdDiasOcorrencia !== null && r.qtdDiasOcorrencia >= 0) {
      byDia.set(r.qtdDiasOcorrencia, (byDia.get(r.qtdDiasOcorrencia) ?? 0) + 1);
      diasSum += r.qtdDiasOcorrencia;
      diasCount++;
    }
    byS2.set(r.status2, (byS2.get(r.status2) ?? 0) + 1);
    if (r.situacao) bySit.set(r.situacao, (bySit.get(r.situacao) ?? 0) + 1);
    if (r.uf) byUf.set(r.uf, (byUf.get(r.uf) ?? 0) + 1);
    byRep.set(r.representante, (byRep.get(r.representante) ?? 0) + 1);
    byTransp.set(r.transportadora, (byTransp.get(r.transportadora) ?? 0) + 1);
  }

  return {
    totalFaturado,
    totalCte: occs.length,
    abertas,
    fechadas,
    mediaDiasResolucao: diasCount > 0 ? diasSum / diasCount : 0,
    porDias: Array.from(byDia.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([dia, count]) => ({ dia, count })),
    porStatus2: Array.from(byS2.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count })),
    porSituacao: ['Fechada', 'Aberta'].map((name) => ({
      name,
      count: bySit.get(name) ?? 0,
    })),
    porUf: Array.from(byUf.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([uf, count]) => ({ uf, count })),
    porRepresentante: Array.from(byRep.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([representante, count]) => ({ representante, count })),
    porTransportadora: Array.from(byTransp.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([transportadora, count]) => ({ transportadora, count })),
  };
}

export function buildPendenciesReport(
  records: ShipmentRecord[],
  lookups: LookupTables,
  duplicatasIgnoradas: number,
  linhasVaziasIgnoradas: number,
) {
  const cityMap = new Map<string, { cidade: string; uf: string; count: number }>();
  const repMap = new Map<string, { razaoSocial: string; count: number }>();
  const modalMap = new Map<string, { transportadora: string; count: number }>();
  let notasSemPrazo = 0;
  let notasSemEntrega = 0;
  let notasSemFrete = 0;

  for (const r of records) {
    if (!r.prazo) notasSemPrazo++;
    if (!r.entrega) notasSemEntrega++;
    if (r.frete === null || r.frete === 0) notasSemFrete++;

    if (r.cidade && r.tipoLocalidade === 'Não encontrado') {
      const k = `${normalizeKey(r.cidade)}||${r.uf}`;
      const cur = cityMap.get(k);
      if (cur) cur.count++;
      else cityMap.set(k, { cidade: r.cidade, uf: r.uf, count: 1 });
    }

    if (r.razaoSocialRep && !lookups.representantes[normalizeKey(r.razaoSocialRep)]) {
      const k = normalizeKey(r.razaoSocialRep);
      const cur = repMap.get(k);
      if (cur) cur.count++;
      else repMap.set(k, { razaoSocial: r.razaoSocialRep, count: 1 });
    }

    if (r.transportadora && !lookups.modal[normalizeKey(r.transportadora)]) {
      const k = normalizeKey(r.transportadora);
      const cur = modalMap.get(k);
      if (cur) cur.count++;
      else modalMap.set(k, { transportadora: r.transportadora, count: 1 });
    }
  }

  return {
    cidadesSemTipo: Array.from(cityMap.values()).sort((a, b) => b.count - a.count),
    representantesSemDePara: Array.from(repMap.values()).sort((a, b) => b.count - a.count),
    transportadorasSemModal: Array.from(modalMap.values()).sort((a, b) => b.count - a.count),
    notasSemPrazo,
    notasSemEntrega,
    notasSemFrete,
    duplicatasIgnoradas,
    linhasVaziasIgnoradas,
  };
}
