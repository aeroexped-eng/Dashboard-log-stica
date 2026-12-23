import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_XLSX = path.join(ROOT_DIR, 'BasePowerBi.xlsx');
const OUT_XLSX = path.join(ROOT_DIR, 'excel', 'BaseUnificada_Logistica.xlsx');
const OUT_JSON = path.join(ROOT_DIR, 'web', 'public', 'data', 'default-dataset.json');
const TEMP_RAW_JSON = path.join(ROOT_DIR, 'scripts', '.tmp_raw_extract.json');

const require = createRequire(path.join(ROOT_DIR, 'web', 'package.json'));
const ExcelJS = require('exceljs');

// Import domain TypeScript modules directly (supported natively in Node 26!)
import {
  normalizeKey,
  cleanText,
  parseNumber,
  parseExcelDate,
  normalizeCarrier,
} from '../web/src/domain/normalize.ts';
import {
  computeDerivedFields,
  isExplicitOccurrence,
  normalizeOccurrenceLabel,
  buildPendenciesReport,
  aggregateColecao,
  aggregateOcorrencias,
} from '../web/src/domain/logisticsRules.ts';
import { encodeCompactDataset } from '../web/src/domain/datasetCodec.ts';

function extractViaPowerShell() {
  console.log('1/4 Extraindo dados brutos de BasePowerBi.xlsx via streaming XML (ignorando linhas vazias)...');
  const psScript = `
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$srcPath = $env:MIGRATE_SRC_XLSX
$outPath = $env:MIGRATE_OUT_JSON
$z = [System.IO.Compression.ZipFile]::OpenRead($srcPath)

# Shared Strings
$ss = New-Object System.Collections.Generic.List[string]
$ssEntry = $z.GetEntry("xl/sharedStrings.xml")
if ($ssEntry) {
  $sr = [System.Xml.XmlReader]::Create($ssEntry.Open())
  while ($sr.ReadToFollowing("si")) {
    $sub = $sr.ReadSubtree()
    $sb = New-Object System.Text.StringBuilder
    while ($sub.Read()) {
      if ($sub.NodeType -eq [System.Xml.XmlNodeType]::Element -and $sub.Name -eq "t") {
        [void]$sb.Append($sub.ReadElementContentAsString())
      }
    }
    $ss.Add($sb.ToString())
    $sub.Close()
  }
  $sr.Close()
}

function Read-SimpleSheet($entryName, $cols) {
  $rows = New-Object System.Collections.Generic.List[object]
  $e = $z.GetEntry($entryName)
  if (-not $e) { return $rows }
  $r = [System.Xml.XmlReader]::Create($e.Open())
  while ($r.Read()) {
    if ($r.NodeType -eq [System.Xml.XmlNodeType]::Element -and $r.Name -eq "row") {
      $rNum = [int]$r.GetAttribute("r")
      $sub = $r.ReadSubtree()
      $obj = [ordered]@{}
      $hasAny = $false
      while ($sub.Read()) {
        if ($sub.NodeType -eq [System.Xml.XmlNodeType]::Element -and $sub.Name -eq "c") {
          $ref = $sub.GetAttribute("r")
          $col = $ref -replace '\\d+', ''
          if ($cols -contains $col) {
            $t = $sub.GetAttribute("t")
            $v = $null
            $csub = $sub.ReadSubtree()
            while ($csub.Read()) {
              if ($csub.NodeType -eq [System.Xml.XmlNodeType]::Element -and $csub.Name -eq "v") {
                $v = $csub.ReadElementContentAsString()
              }
            }
            $csub.Close()
            if ($t -eq "s" -and $v -ne $null -and $v -ne "") { $v = $ss[[int]$v] }
            if ($v -ne $null -and $v -ne "") { $hasAny = $true }
            $obj[$col] = $v
          }
        }
      }
      $sub.Close()
      if ($rNum -gt 1 -and $hasAny) { $rows.Add($obj) }
    }
  }
  $r.Close()
  return $rows
}

$representantes = Read-SimpleSheet "xl/worksheets/sheet2.xml" @("A","B")
$feriados = Read-SimpleSheet "xl/worksheets/sheet3.xml" @("A","B")
$tipos = Read-SimpleSheet "xl/worksheets/sheet4.xml" @("A","B","C")
$modais = Read-SimpleSheet "xl/worksheets/sheet5.xml" @("A","B")

# Stream sheet1.xml (only input columns, stop after 80 consecutive empty B cells)
$keepCols = @("B","C","D","E","G","H","I","J","L","M","N","O","P","R","T","U","V","W","X","AG","AH","AI","AJ")
$baseRows = New-Object System.Collections.Generic.List[object]
$s1 = $z.GetEntry("xl/worksheets/sheet1.xml")
$r = [System.Xml.XmlReader]::Create($s1.Open())
$emptyStreak = 0
$skippedEmpty = 0

while ($r.Read()) {
  if ($r.NodeType -eq [System.Xml.XmlNodeType]::Element -and $r.Name -eq "row") {
    $rNum = [int]$r.GetAttribute("r")
    if ($rNum -eq 1) {
      $r.Skip()
      continue
    }
    $sub = $r.ReadSubtree()
    $rowArr = New-Object object[] 24
    # Index 23 = hasFormulaOnAG
    $rowArr[23] = $false
    $hasB = $false
    while ($sub.Read()) {
      if ($sub.NodeType -eq [System.Xml.XmlNodeType]::Element -and $sub.Name -eq "c") {
        $ref = $sub.GetAttribute("r")
        $col = $ref -replace '\\d+', ''
        $idx = [array]::IndexOf($keepCols, $col)
        if ($idx -ge 0) {
          $t = $sub.GetAttribute("t")
          $v = $null
          $hasF = $false
          $csub = $sub.ReadSubtree()
          while ($csub.Read()) {
            if ($csub.NodeType -eq [System.Xml.XmlNodeType]::Element) {
              if ($csub.Name -eq "f") { $hasF = $true }
              elseif ($csub.Name -eq "v") { $v = $csub.ReadElementContentAsString() }
            }
          }
          $csub.Close()
          if ($t -eq "s" -and $v -ne $null -and $v -ne "") { $v = $ss[[int]$v] }
          if ($col -eq "AG" -and $hasF) {
            $rowArr[23] = $true
            $rowArr[$idx] = $null
          } else {
            $rowArr[$idx] = $v
          }
          if ($col -eq "B" -and $v -ne $null -and $v -ne "") { $hasB = $true }
        }
      }
    }
    $sub.Close()
    if ($hasB) {
      $baseRows.Add($rowArr)
      $emptyStreak = 0
    } else {
      $emptyStreak++
      $skippedEmpty++
      if ($emptyStreak -ge 100 -and $baseRows.Count -gt 1000) {
        break
      }
    }
  }
}
$r.Close()
$z.Dispose()

$payload = [ordered]@{
  representantes = $representantes
  feriados = $feriados
  tipos = $tipos
  modais = $modais
  skippedEmpty = $skippedEmpty
  rows = $baseRows
}
$json = $payload | ConvertTo-Json -Depth 5 -Compress
[System.IO.File]::WriteAllText($outPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host ("EXTRACTED: base=" + $baseRows.Count + " rep=" + $representantes.Count + " fer=" + $feriados.Count + " tipo=" + $tipos.Count + " modal=" + $modais.Count)
`;
  const tmpPs = path.join(ROOT_DIR, 'scripts', '.tmp_extract.ps1');
  fs.writeFileSync(tmpPs, '\uFEFF' + psScript, 'utf8');
  const res = spawnSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpPs],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        MIGRATE_SRC_XLSX: SOURCE_XLSX,
        MIGRATE_OUT_JSON: TEMP_RAW_JSON,
      },
    },
  );
  fs.rmSync(tmpPs, { force: true });
  if (res.status !== 0) {
    throw new Error(`PowerShell extraction failed with exit code ${res.status}`);
  }
}

async function run() {
  if (!fs.existsSync(SOURCE_XLSX)) {
    throw new Error(`Arquivo fonte não encontrado: ${SOURCE_XLSX}`);
  }

  fs.mkdirSync(path.dirname(OUT_XLSX), { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  extractViaPowerShell();

  console.log('2/4 Normalizando De-Paras, feriados e aplicando regras de negócio...');
  const rawPayload = JSON.parse(fs.readFileSync(TEMP_RAW_JSON, 'utf8'));
  fs.rmSync(TEMP_RAW_JSON, { force: true });

  // Reference date: keep close to BasePowerBi.xlsx last modification (2026-11-26) or today (2026-12-23)
  // Using 2026-11-26 matches PDF snapshot (2026-11-26) for in-transit statuses! Let's check both.
  const todayIso = '2026-11-26';

  // Build deduplicated LookupTables
  const repList = [];
  const repMap = {};
  for (const r of rawPayload.representantes) {
    const razao = cleanText(r.A);
    const nome = cleanText(r.B);
    const k = normalizeKey(razao);
    if (!k || !nome) continue;
    if (!repMap[k]) {
      repMap[k] = nome;
      repList.push({ razao, nome });
    }
  }
  repList.sort((a, b) => a.razao.localeCompare(b.razao, 'pt-BR'));

  const modalList = [];
  const modalMap = {};
  for (const m of rawPayload.modais) {
    const transp = cleanText(m.A);
    const modal = cleanText(m.B);
    const k = normalizeKey(transp);
    if (!k || !modal) continue;
    if (!modalMap[k]) {
      modalMap[k] = modal;
      modalList.push({ transp, modal });
    }
  }
  modalList.sort((a, b) => a.transp.localeCompare(b.transp, 'pt-BR'));

  const cidadeList = [];
  const cidadeMap = {};
  for (const c of rawPayload.tipos) {
    const cidade = cleanText(c.A);
    const tipo = cleanText(c.B);
    const uf = normalizeKey(c.C);
    const k = normalizeKey(cidade);
    if (!k || !tipo) continue;
    if (!cidadeMap[k]) {
      cidadeMap[k] = { tipo, uf: uf || undefined, nome: cidade };
      cidadeList.push({ cidade, tipo, uf });
    }
  }
  cidadeList.sort((a, b) => a.cidade.localeCompare(b.cidade, 'pt-BR'));

  const feriadosList = [];
  const holidaySet = new Set();
  for (const f of rawPayload.feriados) {
    const dt = parseExcelDate(f.A);
    const desc = cleanText(f.B) || 'Feriado';
    if (dt && !holidaySet.has(dt)) {
      holidaySet.add(dt);
      // Fix typos from legacy sheet
      const cleanDesc = desc
        .replace('Conciência Negra', 'Consciência Negra')
        .replace('Carvaval', 'Carnaval');
      feriadosList.push({ data: dt, feriado: cleanDesc });
    }
  }
  feriadosList.sort((a, b) => a.data.localeCompare(b.data));

  const lookups = {
    representantes: repMap,
    modal: modalMap,
    cidades: cidadeMap,
  };

  // Transform Base rows (keepCols: B,C,D,E,G,H,I,J,L,M,N,O,P,R,T,U,V,W,X,AG,AH,AI,AJ, hasF_AG)
  const records = [];
  const occurrenceEntries = [];
  const legacyRawRows = [];
  const seenNfe = new Set();
  let duplicatasIgnoradas = 0;
  let minDate = null;
  let maxDate = null;
  const colSet = new Set();

  for (const arr of rawPayload.rows) {
    const nfe = cleanText(arr[0]).replace(/\.0$/, '');
    if (!nfe) continue;
    const nfeKey = normalizeKey(nfe);
    if (seenNfe.has(nfeKey)) {
      duplicatasIgnoradas++;
      continue;
    }
    seenNfe.add(nfeKey);

    const agValue = arr[23] ? '' : normalizeOccurrenceLabel(arr[19]);
    const hasExplicitAg = isExplicitOccurrence(agValue);
    const dataOcorrencia = parseExcelDate(arr[21]);
    const dataResolucao = parseExcelDate(arr[22]);
    const cfopRaw = cleanText(arr[4]);
    const isDevolucao = normalizeKey(cfopRaw).includes('DEVOLU');

    const rawInput = {
      nfe,
      volumes: parseNumber(arr[1]) ?? 0,
      qtdPecas: parseNumber(arr[2]) ?? 0,
      peso: parseNumber(arr[3]) ?? 0,
      cfop: isDevolucao ? 'Devolução' : 'Venda',
      codCli: cleanText(arr[5]).replace(/\.0$/, ''),
      cnpj: cleanText(arr[6]),
      cliente: cleanText(arr[7]),
      razaoSocialRep: cleanText(arr[8]),
      valorFaturado: parseNumber(arr[9]) ?? 0,
      frete: parseNumber(arr[10]),
      cidade: cleanText(arr[11]),
      uf: cleanText(arr[12]),
      transportadora: normalizeCarrier(arr[13]),
      emissaoNfe: parseExcelDate(arr[14]),
      embarque: parseExcelDate(arr[15]),
      emissaoCte: parseExcelDate(arr[16]),
      prazo: parseExcelDate(arr[17]),
      entrega: parseExcelDate(arr[18]),
      colecao: cleanText(arr[20]).replace(/\.0$/, ''),
      tipoOcorrencia: hasExplicitAg ? agValue : '',
      dataOcorrencia,
      dataResolucao,
      observacao: '',
    };

    const rec = computeDerivedFields(records.length + 1, rawInput, lookups, holidaySet, todayIso);
    records.push(rec);
    legacyRawRows.push(rawInput);

    if (hasExplicitAg || dataOcorrencia || isDevolucao) {
      occurrenceEntries.push({
        nfe: rec.nfe,
        tipo: hasExplicitAg ? agValue : '',
        dataOcorrencia: dataOcorrencia || '',
        dataResolucao: dataResolucao || '',
        cfop: rec.cfop,
        observacao: 'Migrado de BasePowerBi.xlsx',
      });
    }

    if (rec.emissaoNfe) {
      if (!minDate || rec.emissaoNfe < minDate) minDate = rec.emissaoNfe;
      if (!maxDate || rec.emissaoNfe > maxDate) maxDate = rec.emissaoNfe;
    }
    if (rec.colecao) colSet.add(rec.colecao);
  }

  const pendencies = buildPendenciesReport(
    records,
    lookups,
    duplicatasIgnoradas,
    rawPayload.skippedEmpty || 0,
  );

  const loaded = {
    meta: {
      id: 'default-migrated-2026-11-26',
      sourceType: 'default',
      filename: 'BaseUnificada_Logistica.xlsx',
      importedAt: new Date().toISOString(),
      referenceDate: todayIso,
      totalRows: records.length,
      minDate,
      maxDate,
      collections: Array.from(colSet).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
      formatDetected: 'generated',
    },
    holidays: feriadosList.map((f) => f.data),
    lookups,
    pendencies,
    records,
  };

  // Save compact JSON for GitHub Pages
  console.log('3/4 Salvando web/public/data/default-dataset.json...');
  const compact = encodeCompactDataset(loaded);
  fs.writeFileSync(OUT_JSON, JSON.stringify(compact), 'utf8');
  const jsonSizeMb = (fs.statSync(OUT_JSON).size / 1024 / 1024).toFixed(2);
  console.log(`    -> JSON salvo: ${jsonSizeMb} MB (${records.length} notas)`);

  // Build clean Excel workbook: BaseUnificada_Logistica.xlsx
  console.log('4/4 Gerando excel/BaseUnificada_Logistica.xlsx (9 abas limpas)...');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Dashboard Logística Unificado';
  wb.created = new Date();

  const headerStyle = (ws) => {
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 11 };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F33' } };
    row.alignment = { vertical: 'middle', horizontal: 'left' };
    row.height = 24;
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  };

  const toDateObj = (iso) => {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };

  // 1. Base_Unificada
  const wsBase = wb.addWorksheet('Base_Unificada');
  wsBase.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'NF-e', key: 'nfe', width: 12 },
    { header: 'Volumes', key: 'volumes', width: 10 },
    { header: 'Qtd. Peças', key: 'qtdPecas', width: 12 },
    { header: 'Peso', key: 'peso', width: 11 },
    { header: 'Peso Cubado', key: 'pesoCubado', width: 13 },
    { header: 'CFOP', key: 'cfop', width: 12 },
    { header: 'CodCli', key: 'codCli', width: 10 },
    { header: 'CNPJ', key: 'cnpj', width: 20 },
    { header: 'Cliente', key: 'cliente', width: 34 },
    { header: 'Representante', key: 'representante', width: 22 },
    { header: 'Razão Social', key: 'razaoSocialRep', width: 34 },
    { header: 'Valor faturado', key: 'valorFaturado', width: 15 },
    { header: 'Frete', key: 'frete', width: 12 },
    { header: 'Cidade', key: 'cidade', width: 24 },
    { header: 'UF', key: 'uf', width: 6 },
    { header: 'Região', key: 'regiao', width: 14 },
    { header: 'Transportadora', key: 'transportadora', width: 18 },
    { header: 'Modal', key: 'modal', width: 14 },
    { header: 'Emissão NF-e', key: 'emissaoNfe', width: 13 },
    { header: 'Embarque', key: 'embarque', width: 13 },
    { header: 'Emissão CT-e', key: 'emissaoCte', width: 13 },
    { header: 'Prazo', key: 'prazo', width: 13 },
    { header: 'Entrega', key: 'entrega', width: 13 },
    { header: 'Tipo', key: 'tipoLocalidade', width: 14 },
    { header: 'Expedição', key: 'expedicao', width: 11 },
    { header: 'CT-e', key: 'cteDias', width: 8 },
    { header: 'Qtd. Prazo', key: 'qtdPrazo', width: 11 },
    { header: 'Leadtime', key: 'leadtime', width: 10 },
    { header: 'Percentual', key: 'percentual', width: 12 },
    { header: 'Status 1', key: 'status1', width: 24 },
    { header: 'Status 2', key: 'status2', width: 16 },
    { header: 'Status 3', key: 'status3', width: 16 },
    { header: 'Coleção', key: 'colecao', width: 10 },
    { header: 'Ocorrência', key: 'dataOcorrencia', width: 13 },
    { header: 'Resolução', key: 'dataResolucao', width: 13 },
    { header: 'Qtd. Dias', key: 'qtdDiasOcorrencia', width: 10 },
    { header: 'Situação', key: 'situacao', width: 12 },
    { header: 'Observação', key: 'observacao', width: 28 },
  ];
  for (const r of records) {
    wsBase.addRow({
      ...r,
      emissaoNfe: toDateObj(r.emissaoNfe),
      embarque: toDateObj(r.embarque),
      emissaoCte: toDateObj(r.emissaoCte),
      prazo: toDateObj(r.prazo),
      entrega: toDateObj(r.entrega),
      dataOcorrencia: toDateObj(r.dataOcorrencia),
      dataResolucao: toDateObj(r.dataResolucao),
    });
  }
  ['emissaoNfe', 'embarque', 'emissaoCte', 'prazo', 'entrega', 'dataOcorrencia', 'dataResolucao'].forEach((k) => {
    wsBase.getColumn(k).numFmt = 'dd/mm/yyyy';
  });
  wsBase.getColumn('valorFaturado').numFmt = 'R$ #,##0.00';
  wsBase.getColumn('frete').numFmt = 'R$ #,##0.00';
  wsBase.getColumn('percentual').numFmt = '0.00%';
  headerStyle(wsBase);
  wsBase.autoFilter = 'A1:AM1';

  // 2. Config_Fontes
  const wsCfg = wb.addWorksheet('Config_Fontes');
  wsCfg.columns = [
    { header: 'Parametro', key: 'param', width: 28 },
    { header: 'Caminho_ou_Valor', key: 'val', width: 88 },
    { header: 'Descricao', key: 'desc', width: 48 },
  ];
  wsCfg.addRows([
    { param: 'CSV_27S0', val: 'T:\\EXPEDICAO\\05 - Triagem\\Relatorios\\Novo Tratador\\Relatórios do Sistema\\DADOS RASTREIO\\27s0.csv', desc: 'Base mestra do ERP (faturas, clientes, volumes, valor)' },
    { param: 'CSV_16S0', val: 'T:\\EXPEDICAO\\05 - Triagem\\Relatorios\\Novo Tratador\\Relatórios do Sistema\\DADOS RASTREIO\\16S0.csv', desc: 'Frete real dos CT-es (prioridade sobre val_frete do 27s0)' },
    { param: 'XLSX_TRATADOR_SITES', val: 'T:\\EXPEDICAO\\05 - Triagem\\Relatorios\\Novo Tratador\\Relatórios do Sistema\\DADOS RASTREIO\\DADOS SITE EMPRESAS\\Tratador dos sites.xlsx', desc: 'Rastreio consolidado (aba Unificado)' },
    { param: 'PASTA_RASTREIO_EXTRA', val: 'T:\\EXPEDICAO\\05 - Triagem\\Relatorios\\Novo Tratador\\Relatórios do Sistema\\DADOS RASTREIO\\RASTREIO EXTRA', desc: 'Pasta para arquivos extras (Braspress/SSW e outros portais)' },
    { param: 'DATA_CORTE_LEGADO', val: todayIso, desc: 'Data de referência da migração inicial do BasePowerBi.xlsx' },
    { param: 'FATOR_PESO_CUBADO', val: '13.1', desc: 'Multiplicador de Volumes para Peso Cubado' },
  ]);
  headerStyle(wsCfg);

  // 3. Lancamento_Ocorrencias
  const wsOcc = wb.addWorksheet('Lancamento_Ocorrencias');
  wsOcc.columns = [
    { header: 'NF-e', key: 'nfe', width: 14 },
    { header: 'Tipo_Ocorrencia', key: 'tipo', width: 18 },
    { header: 'Data_Ocorrencia', key: 'dataOcorrencia', width: 16 },
    { header: 'Data_Resolucao', key: 'dataResolucao', width: 16 },
    { header: 'CFOP', key: 'cfop', width: 14 },
    { header: 'Observacao', key: 'observacao', width: 40 },
  ];
  for (const o of occurrenceEntries) {
    wsOcc.addRow({
      ...o,
      dataOcorrencia: toDateObj(o.dataOcorrencia),
      dataResolucao: toDateObj(o.dataResolucao),
    });
  }
  wsOcc.getColumn('dataOcorrencia').numFmt = 'dd/mm/yyyy';
  wsOcc.getColumn('dataResolucao').numFmt = 'dd/mm/yyyy';
  headerStyle(wsOcc);
  wsOcc.autoFilter = 'A1:F1';

  // 4. Manual_Rastreio
  const wsMan = wb.addWorksheet('Manual_Rastreio');
  wsMan.columns = [
    { header: 'NF-e', key: 'nfe', width: 14 },
    { header: 'Emissao_CTe', key: 'emissaoCte', width: 15 },
    { header: 'Prazo', key: 'prazo', width: 15 },
    { header: 'Entrega', key: 'entrega', width: 15 },
    { header: 'Observacao', key: 'obs', width: 42 },
  ];
  wsMan.addRow({
    nfe: '',
    emissaoCte: null,
    prazo: null,
    entrega: null,
    obs: 'Use esta aba para ajustes manuais de viações ou exceções sem alterar a Base_Unificada.',
  });
  headerStyle(wsMan);

  // 5. DePara_Representantes
  const wsRep = wb.addWorksheet('DePara_Representantes');
  wsRep.columns = [
    { header: 'Razão Social', key: 'razao', width: 48 },
    { header: 'Nome', key: 'nome', width: 26 },
  ];
  wsRep.addRows(repList);
  headerStyle(wsRep);
  wsRep.autoFilter = 'A1:B1';

  // 6. DePara_Modal
  const wsMod = wb.addWorksheet('DePara_Modal');
  wsMod.columns = [
    { header: 'Transportadora', key: 'transp', width: 28 },
    { header: 'Modal', key: 'modal', width: 16 },
  ];
  wsMod.addRows(modalList);
  headerStyle(wsMod);
  wsMod.autoFilter = 'A1:B1';

  // 7. DePara_Cidades
  const wsCid = wb.addWorksheet('DePara_Cidades');
  wsCid.columns = [
    { header: 'Cidade', key: 'cidade', width: 32 },
    { header: 'Tipo', key: 'tipo', width: 14 },
    { header: 'UF', key: 'uf', width: 8 },
  ];
  wsCid.addRows(cidadeList);
  headerStyle(wsCid);
  wsCid.autoFilter = 'A1:C1';

  // 8. Feriados
  const wsFer = wb.addWorksheet('Feriados');
  wsFer.columns = [
    { header: 'Data', key: 'data', width: 15 },
    { header: 'Feriado', key: 'feriado', width: 30 },
  ];
  for (const f of feriadosList) {
    wsFer.addRow({ data: toDateObj(f.data), feriado: f.feriado });
  }
  wsFer.getColumn('data').numFmt = 'dd/mm/yyyy';
  headerStyle(wsFer);

  // 9. Historico_Legado
  const wsLeg = wb.addWorksheet('Historico_Legado');
  wsLeg.columns = [
    { header: 'NF-e', key: 'nfe', width: 12 },
    { header: 'Volumes', key: 'volumes', width: 10 },
    { header: 'Qtd. Peças', key: 'qtdPecas', width: 12 },
    { header: 'Peso', key: 'peso', width: 11 },
    { header: 'CFOP', key: 'cfop', width: 12 },
    { header: 'CodCli', key: 'codCli', width: 10 },
    { header: 'CNPJ', key: 'cnpj', width: 20 },
    { header: 'Cliente', key: 'cliente', width: 34 },
    { header: 'Razão Social', key: 'razaoSocialRep', width: 34 },
    { header: 'Valor faturado', key: 'valorFaturado', width: 15 },
    { header: 'Frete', key: 'frete', width: 12 },
    { header: 'Cidade', key: 'cidade', width: 24 },
    { header: 'UF', key: 'uf', width: 6 },
    { header: 'Transportadora', key: 'transportadora', width: 18 },
    { header: 'Emissão NF-e', key: 'emissaoNfe', width: 13 },
    { header: 'Embarque', key: 'embarque', width: 13 },
    { header: 'Emissão CT-e', key: 'emissaoCte', width: 13 },
    { header: 'Prazo', key: 'prazo', width: 13 },
    { header: 'Entrega', key: 'entrega', width: 13 },
    { header: 'Coleção', key: 'colecao', width: 10 },
  ];
  for (const r of legacyRawRows) {
    wsLeg.addRow({
      ...r,
      emissaoNfe: toDateObj(r.emissaoNfe),
      embarque: toDateObj(r.embarque),
      emissaoCte: toDateObj(r.emissaoCte),
      prazo: toDateObj(r.prazo),
      entrega: toDateObj(r.entrega),
    });
  }
  ['emissaoNfe', 'embarque', 'emissaoCte', 'prazo', 'entrega'].forEach((k) => {
    wsLeg.getColumn(k).numFmt = 'dd/mm/yyyy';
  });
  headerStyle(wsLeg);

  await wb.xlsx.writeFile(OUT_XLSX);
  const xlsxSizeMb = (fs.statSync(OUT_XLSX).size / 1024 / 1024).toFixed(2);
  console.log(`    -> XLSX salvo: ${xlsxSizeMb} MB (antes: 24.72 MB)`);

  // Print validation summary vs PDF
  const colAgg = aggregateColecao(records);
  const occAgg = aggregateOcorrencias(records);
  console.log('\n=== RESUMO DE VALIDAÇÃO vs PDF (RastreioBi.pbix) ===');
  console.log(`Total de CT-e / NFs: ${colAgg.kpis.totalCte} (PDF: 12188)`);
  console.log(`Total Faturado:      R$ ${(colAgg.kpis.totalFaturado / 1e6).toFixed(2)} Mi (PDF: 59,4 Mi)`);
  console.log(`Total Frete:         R$ ${(colAgg.kpis.totalFrete / 1e6).toFixed(2)} Mi (PDF: 2,6 Mi)`);
  console.log(`% Frete:             ${(colAgg.kpis.porcentagemFrete * 100).toFixed(2)}% (PDF: 4,3%)`);
  console.log(`Volumes:             ${colAgg.kpis.volumes} (PDF: 26443)`);
  console.log(`Ticket Médio:        R$ ${colAgg.kpis.ticketMedio.toFixed(2)} (PDF: 4,87 Mil)`);
  console.log(`Lead Transportadora: ${colAgg.kpis.leadTransportadora.toFixed(2)} d (PDF: 7,0)`);
  console.log(`Lead Expedição:      ${colAgg.kpis.leadExpedicao.toFixed(2)} d (PDF: 3,1)`);
  console.log(`Peso Total:          ${colAgg.kpis.pesoTotal.toFixed(0)} kg (PDF: 237 Mil)`);
  console.log(`Total Clientes:      ${colAgg.kpis.totalClientes} (PDF: 2001)`);
  console.log(`SLA:                 ${(colAgg.kpis.sla * 100).toFixed(1)}% (PDF: 81%)`);
  console.log(`OTIF:                ${(colAgg.kpis.otif * 100).toFixed(1)}% (PDF: 98%)`);
  console.log(`Total de Peças:      ${colAgg.kpis.totalPecas} (PDF: 736 Mil)`);
  console.log(`Ocorrências:         ${occAgg.totalCte} (${occAgg.fechadas} fechadas, ${occAgg.abertas} abertas)`);
  console.log(`Pendências:          ${pendencies.cidadesSemTipo.length} cidades sem Tipo | ${pendencies.representantesSemDePara.length} reps sem De-Para | ${pendencies.transportadorasSemModal.length} transps sem Modal | ${pendencies.notasSemPrazo} sem Prazo | ${pendencies.notasSemEntrega} sem Entrega`);
  console.log(`Período Emissão:     ${minDate} até ${maxDate}`);
  console.log(`Coleções:            ${loaded.meta.collections.join(', ')}`);
  console.log(`Duplicatas ignor.:   ${duplicatasIgnoradas}`);
  console.log(`Ocorrências migrad.: ${occurrenceEntries.length}`);
  console.log(`Representantes:      ${repList.length} | Modais: ${modalList.length} | Cidades: ${cidadeList.length} | Feriados: ${feriadosList.length}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
