import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { parseWorkbookBuffer } from './xlsxImporter.ts';

function buildSampleUnifiedBuffer(): Uint8Array {
  const wb = XLSX.utils.book_new();
  const baseRows = [
    [
      'NF-e', 'Volumes', 'Qtd. Peças', 'Peso', 'CFOP', 'CodCli', 'CNPJ', 'Cliente',
      'Razão Social', 'Valor faturado', 'Frete', 'Cidade', 'UF', 'Transportadora',
      'Emissão NF-e', 'Embarque', 'Emissão CT-e', 'Prazo', 'Entrega', 'Coleção',
      'Status 3', 'Ocorrência', 'Resolução', 'Observação',
    ],
    [
      '24711', 2, 93, 16, 'Venda', '27452', '00.910.885/0001-66', 'COMERCIAL GOIAS',
      'R7 REPRESENTAÇÕES COMERCIAIS LTDA', 4859.07, 133.34, 'CAMPINORTE', 'GO', 'RODONAVES',
      '2026-06-26', '2026-06-30', '2026-06-30', '2026-07-06', '2026-07-03', '50',
      'Entregue', '', '', '',
    ],
    [
      '24711', 2, 93, 16, 'Venda', '27452', '00.910.885/0001-66', 'COMERCIAL GOIAS DUPLICADA',
      'R7 REPRESENTAÇÕES COMERCIAIS LTDA', 4859.07, 133.34, 'CAMPINORTE', 'GO', 'RODONAVES',
      '2026-06-26', '2026-06-30', '2026-06-30', '2026-07-06', '2026-07-03', '50',
      'Entregue', '', '', '',
    ],
    [
      '25811', 7, 325, 62.93, 'Venda', '2703', '51.311.812/0001-99', 'MURILO MULTIMARCAS',
      'REPRESENTANTE NOVO LTDA', 18013.95, 383.08, 'CIDADE NOVA', 'MS', 'TRANSPORTADORA NOVA',
      46213, 46216, 46216, 46224, ' - ', '51',
      '', '', '', '',
    ],
    [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(baseRows), 'Base_Unificada');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Razão Social', 'Nome'],
      ['R7 Representações Comerciais Ltda', 'R7 Representações'],
    ]),
    'DePara_Representantes',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Transportadora', 'Modal'],
      ['Rodonaves', 'Rodoviário'],
    ]),
    'DePara_Modal',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Cidade', 'Tipo', 'UF'],
      ['Campinorte', 'Comum', 'GO'],
    ]),
    'DePara_Cidades',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['NF-e', 'Tipo_Ocorrencia', 'Data_Ocorrencia', 'Data_Resolucao', 'CFOP', 'Observacao'],
      ['25811', 'Apreendida', '2026-07-20', '', 'Venda', 'Retida em barreira fiscal'],
    ]),
    'Lancamento_Ocorrencias',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Data', 'Feriado'],
      ['2026-07-01', 'Feriado Teste'],
    ]),
    'Feriados',
  );

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

test('parseWorkbookBuffer imports unified sheet, applies overrides, deduplicates, and reports pendencies', () => {
  const buf = buildSampleUnifiedBuffer();
  const parsed = parseWorkbookBuffer(buf, 'BaseUnificada_Logistica.xlsx', '2026-07-25');

  assert.equal(parsed.meta.formatDetected, 'unified');
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.pendencies.duplicatasIgnoradas, 1);
  assert.equal(parsed.pendencies.cidadesSemTipo.length, 1);
  assert.equal(parsed.pendencies.cidadesSemTipo[0].cidade, 'CIDADE NOVA');
  assert.equal(parsed.pendencies.representantesSemDePara.length, 1);
  assert.equal(parsed.pendencies.transportadorasSemModal.length, 1);
  assert.equal(parsed.pendencies.notasSemEntrega, 1);

  const nf1 = parsed.records.find((r) => r.nfe === '24711')!;
  assert.equal(nf1.representante, 'R7 Representações');
  assert.equal(nf1.tipoLocalidade, 'Comum');
  assert.equal(nf1.status3, 'Entregue');

  const nf2 = parsed.records.find((r) => r.nfe === '25811')!;
  assert.equal(nf2.status3, 'Apreendida');
  assert.equal(nf2.situacao, 'Aberta');
  assert.equal(nf2.observacao, 'Retida em barreira fiscal');
  assert.equal(nf2.qtdDiasOcorrencia, 5);
});

test('parseWorkbookBuffer rejects invalid workbooks cleanly', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['ColA'], ['123']]), 'Qualquer');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;

  assert.throws(
    () => parseWorkbookBuffer(buf, 'invalida.xlsx', '2026-07-25'),
    /Planilha inválida/,
  );
});
