import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateColecao,
  aggregateOcorrencias,
  businessDaysInclusive,
  computeDerivedFields,
  filterShipments,
  createEmptyFilters,
} from './logisticsRules.ts';
import { normalizeCarrier, normalizeKey, parseExcelDate, parseNumber, regionByUf } from './normalize.ts';
import type { LookupTables } from './types.ts';

const sampleLookups: LookupTables = {
  representantes: {
    'SIQUEIRA GESTAO LTDA': 'Sidney',
    'HANGAR REPRESENTACOES LTDA': 'Jabeny',
  },
  modal: {
    BRASPRESS: 'Rodoviário',
    'REUNIDAS NORTE': 'Viação',
  },
  cidades: {
    'CAPITAO POCO': { tipo: 'Seca', uf: 'PA' },
    'SAO PAULO': { tipo: 'Capital', uf: 'SP' },
  },
};

test('normalizeKey removes accents, NBSP, extra spaces, and uppercases', () => {
  assert.equal(normalizeKey('  Reunidas Norte\u00A0 '), 'REUNIDAS NORTE');
  assert.equal(normalizeKey('Capitão Poço'), 'CAPITAO POCO');
  assert.equal(normalizeKey('  São   Paulo '), 'SAO PAULO');
});

test('parseExcelDate supports serials, ISO, BR dates, M/D/YYYY, and invalid strings', () => {
  // 45839 in Excel (base 1899-12-30) = 2025-07-01
  assert.equal(parseExcelDate(45839), '2025-07-01');
  assert.equal(parseExcelDate('45839'), '2025-07-01');
  assert.equal(parseExcelDate('2026-07-10'), '2026-07-10');
  assert.equal(parseExcelDate('10/07/2026'), '2026-07-10');
  assert.equal(parseExcelDate('7/25/2026'), '2026-07-25');
  assert.equal(parseExcelDate(' - '), null);
  assert.equal(parseExcelDate(''), null);
  assert.equal(parseExcelDate(null), null);
});

test('parseNumber handles Brazilian and US numeric formats', () => {
  assert.equal(parseNumber('R$ 1.234,56'), 1234.56);
  assert.equal(parseNumber('180,76'), 180.76);
  assert.equal(parseNumber(42.5), 42.5);
  assert.equal(parseNumber(' - '), null);
});

test('businessDaysInclusive matches NETWORKDAYS with holidays and preserves negatives', () => {
  const holidays = new Set(['2025-11-20', '2025-12-25']);
  // Thu 2025-11-20 (holiday) to Fri 2025-11-21 => 1 business day
  assert.equal(businessDaysInclusive('2025-11-20', '2025-11-21', holidays), 1);
  // Fri 2025-11-14 to Mon 2025-11-17 => 2 business days (Sat/Sun excluded)
  assert.equal(businessDaysInclusive('2025-11-14', '2025-11-17', holidays), 2);
  // Inverted dates preserve negative sign (like -2 in BI chart)
  assert.equal(businessDaysInclusive('2025-11-17', '2025-11-14', holidays), -2);
  assert.equal(businessDaysInclusive(null, '2025-11-14', holidays), null);
});

test('normalizeCarrier and regionByUf standardize raw values', () => {
  assert.equal(normalizeCarrier('RODONAVES TRANSPORTES E ENCOMENDAS LTDA'), 'Rodonaves');
  assert.equal(normalizeCarrier('RTE CARGO'), 'Rodonaves');
  assert.equal(normalizeCarrier('BRASPRESS TRANSPORTES URGENTES LTDA'), 'Braspress');
  assert.equal(regionByUf('sp'), 'Sudeste');
  assert.equal(regionByUf('PA'), 'Norte');
  assert.equal(regionByUf('SE'), 'Nordeste');
  assert.equal(regionByUf('MT'), 'Centro-Oeste');
  assert.equal(regionByUf('SC'), 'Sul');
});

test('computeDerivedFields fixes Status 3 bug and computes statuses accurately', () => {
  const holidays = new Set<string>();
  const deliveredNoOcc = computeDerivedFields(
    1,
    {
      nfe: '100127',
      volumes: 2,
      qtdPecas: 50,
      peso: 15,
      codCli: '100',
      cnpj: '00.000.000/0001-00',
      cliente: 'Loja Teste',
      razaoSocialRep: 'Siqueira Gestao Ltda',
      valorFaturado: 1000,
      frete: 50,
      cidade: 'Capitão Poço',
      uf: 'PA',
      transportadora: 'Braspress',
      emissaoNfe: '2026-07-01',
      embarque: '2026-07-02',
      emissaoCte: '2026-07-02',
      prazo: '2026-07-10',
      entrega: '2026-07-08',
      colecao: '51',
    },
    sampleLookups,
    holidays,
    '2026-12-23',
  );

  assert.equal(deliveredNoOcc.representante, 'Sidney');
  assert.equal(deliveredNoOcc.tipoLocalidade, 'Seca');
  assert.equal(deliveredNoOcc.modal, 'Rodoviário');
  assert.equal(deliveredNoOcc.pesoCubado, 26.2);
  assert.equal(deliveredNoOcc.status1, 'Encerrado');
  assert.equal(deliveredNoOcc.status2, 'Antes do Prazo');
  assert.equal(deliveredNoOcc.status3, 'Entregue');
  assert.equal(deliveredNoOcc.hasOcorrencia, false);
  assert.equal(deliveredNoOcc.situacao, null);
  assert.equal(deliveredNoOcc.cfop, 'Venda');

  const inTransitLate = computeDerivedFields(
    2,
    {
      nfe: '100227',
      volumes: 1,
      qtdPecas: 20,
      peso: 6,
      codCli: '200',
      cnpj: '11.111.111/0001-11',
      cliente: 'Loja 2',
      razaoSocialRep: 'Hangar Representacoes Ltda',
      valorFaturado: 0,
      frete: 100,
      cidade: 'Cidade Desconhecida',
      uf: 'SP',
      transportadora: 'Reunidas Norte ',
      emissaoNfe: '2026-07-01',
      embarque: '2026-07-01',
      emissaoCte: '2026-07-01',
      prazo: '2026-07-05',
      entrega: null,
      colecao: '51',
      tipoOcorrencia: 'Apreendida',
      dataOcorrencia: '2026-07-06',
      cfop: 'Devolução',
    },
    sampleLookups,
    holidays,
    '2026-07-10',
  );

  assert.equal(inTransitLate.percentual, null);
  assert.equal(inTransitLate.modal, 'Viação');
  assert.equal(inTransitLate.tipoLocalidade, 'Não encontrado');
  assert.equal(inTransitLate.status1, 'Em trânsito fora do prazo');
  assert.equal(inTransitLate.status2, 'Em Transporte');
  assert.equal(inTransitLate.status3, 'Apreendida');
  assert.equal(inTransitLate.situacao, 'Aberta');
  assert.equal(inTransitLate.qtdDiasOcorrencia, 4);
  assert.equal(inTransitLate.cfop, 'Devolução');
});

test('aggregateColecao and aggregateOcorrencias handle division by zero, 9 carriers, and filters', () => {
  const emptyAgg = aggregateColecao([]);
  assert.equal(emptyAgg.kpis.totalFaturado, 0);
  assert.equal(emptyAgg.kpis.porcentagemFrete, 0);
  assert.equal(emptyAgg.kpis.sla, 0);
  assert.equal(emptyAgg.kpis.otif, 0);
  assert.equal(emptyAgg.kpis.ticketMedio, 0);

  const holidays = new Set<string>();
  const r1 = computeDerivedFields(
    1,
    {
      nfe: '1', volumes: 2, qtdPecas: 40, peso: 10, codCli: 'C1', cnpj: '', cliente: 'A',
      razaoSocialRep: 'Siqueira Gestao Ltda', valorFaturado: 1000, frete: 50, cidade: 'Sao Paulo',
      uf: 'SP', transportadora: 'Braspress', emissaoNfe: '2026-07-01', embarque: '2026-07-02',
      emissaoCte: '2026-07-02', prazo: '2026-07-06', entrega: '2026-07-05', colecao: '51',
    },
    sampleLookups, holidays, '2026-07-10',
  );
  const r2 = computeDerivedFields(
    2,
    {
      nfe: '2', volumes: 1, qtdPecas: 10, peso: 5, codCli: 'C2', cnpj: '', cliente: 'B',
      razaoSocialRep: 'Siqueira Gestao Ltda', valorFaturado: 500, frete: 50, cidade: 'Sao Paulo',
      uf: 'SP', transportadora: 'Reunidas Norte', emissaoNfe: '2026-07-01', embarque: '2026-07-20',
      emissaoCte: '2026-07-20', prazo: '2026-07-22', entrega: '2026-07-25', colecao: '50',
      tipoOcorrencia: 'Devolvida', dataOcorrencia: '2026-07-23', dataResolucao: '2026-07-25',
    },
    sampleLookups, holidays, '2026-07-30',
  );

  const agg = aggregateColecao([r1, r2]);
  assert.equal(agg.kpis.totalCte, 2);
  assert.equal(agg.kpis.totalFaturado, 1500);
  assert.equal(agg.kpis.totalFrete, 100);
  assert.equal(agg.kpis.sla, 0.5);
  assert.equal(agg.kpis.otif, 0.5);
  // Only Braspress is in MAIN_CARRIERS (Reunidas Norte excluded from that chart)
  assert.equal(agg.percentualPorTransportadora.length, 1);
  assert.equal(agg.percentualPorTransportadora[0].transportadora, 'Braspress');
  // r2 has expedicao > 10 so excluded from expedidasPorDia
  assert.equal(agg.expedidasPorDia.length, 1);

  const occ = aggregateOcorrencias([r1, r2]);
  assert.equal(occ.totalCte, 1);
  assert.equal(occ.fechadas, 1);
  assert.equal(occ.abertas, 0);
  assert.equal(occ.mediaDiasResolucao, 2);

  const f = createEmptyFilters();
  f.colecoes = ['51'];
  assert.equal(filterShipments([r1, r2], f).length, 1);
});
