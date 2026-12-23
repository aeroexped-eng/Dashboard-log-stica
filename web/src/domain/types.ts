export type RegionName =
  | 'Sul'
  | 'Sudeste'
  | 'Centro-Oeste'
  | 'Nordeste'
  | 'Norte'
  | '';

export type Status1 =
  | 'Encerrado'
  | 'Em trânsito no prazo'
  | 'Em trânsito fora do prazo';

export type Status2 =
  | 'Antes do Prazo'
  | 'No prazo'
  | 'Atrasado'
  | 'Em Transporte';

export type SituacaoOcorrencia = 'Aberta' | 'Fechada' | null;

export type PageRoute = 'colecao' | 'ocorrencias' | 'notas' | 'atualizar';

export interface RawShipmentInput {
  nfe: string;
  volumes: number;
  qtdPecas: number | null;
  peso: number;
  cfop?: string | null;
  codCli: string;
  cnpj: string;
  cliente: string;
  razaoSocialRep: string;
  valorFaturado: number;
  frete: number | null;
  cidade: string;
  uf: string;
  transportadora: string;
  emissaoNfe: string | null;
  embarque: string | null;
  emissaoCte: string | null;
  prazo: string | null;
  entrega: string | null;
  colecao: string;
  tipoOcorrencia?: string | null;
  dataOcorrencia?: string | null;
  dataResolucao?: string | null;
  observacao?: string | null;
}

export interface ShipmentRecord {
  id: number;
  nfe: string;
  volumes: number;
  qtdPecas: number;
  peso: number;
  pesoCubado: number;
  cfop: 'Venda' | 'Devolução';
  codCli: string;
  cnpj: string;
  cliente: string;
  representante: string;
  razaoSocialRep: string;
  valorFaturado: number;
  frete: number | null;
  cidade: string;
  uf: string;
  regiao: RegionName;
  transportadora: string;
  modal: string;
  emissaoNfe: string | null;
  embarque: string | null;
  emissaoCte: string | null;
  prazo: string | null;
  entrega: string | null;
  tipoLocalidade: string;
  expedicao: number | null;
  cteDias: number | null;
  qtdPrazo: number | null;
  leadtime: number | null;
  percentual: number | null;
  status1: Status1;
  status2: Status2;
  status3: string;
  colecao: string;
  dataOcorrencia: string | null;
  dataResolucao: string | null;
  qtdDiasOcorrencia: number | null;
  situacao: SituacaoOcorrencia;
  hasOcorrencia: boolean;
  observacao: string;
}

export interface LookupTables {
  representantes: Record<string, string>; // normalized Razão Social -> Nome curto
  modal: Record<string, string>;          // normalized Transportadora -> Modal
  cidades: Record<string, { tipo: string; uf?: string; nome?: string }>; // normalized Cidade -> Tipo
}

export interface PendenciesReport {
  cidadesSemTipo: Array<{ cidade: string; uf: string; count: number }>;
  representantesSemDePara: Array<{ razaoSocial: string; count: number }>;
  transportadorasSemModal: Array<{ transportadora: string; count: number }>;
  notasSemPrazo: number;
  notasSemEntrega: number;
  notasSemFrete: number;
  duplicatasIgnoradas: number;
  linhasVaziasIgnoradas: number;
}

export interface DatasetMeta {
  id: string;
  sourceType: 'default' | 'uploaded';
  filename: string;
  importedAt: string;
  referenceDate: string;
  totalRows: number;
  minDate: string | null;
  maxDate: string | null;
  collections: string[];
  formatDetected: 'unified' | 'legacy' | 'generated';
}

export interface CompactDataset {
  meta: DatasetMeta;
  holidays: string[];
  lookups: LookupTables;
  pendencies: PendenciesReport;
  columns: readonly string[];
  rows: Array<Array<string | number | boolean | null>>;
}

export interface LoadedDataset {
  meta: DatasetMeta;
  holidays: string[];
  lookups: LookupTables;
  pendencies: PendenciesReport;
  records: ShipmentRecord[];
}

export interface DashboardFilters {
  colecoes: string[];
  dataInicio: string;
  dataFim: string;
  regioes: string[];
  ufs: string[];
  transportadoras: string[];
  representantes: string[];
  modais: string[];
  tiposLocalidade: string[];
  status1: string[];
  status2: string[];
  status3: string[];
  cidades: string[];
}

export interface FilterOptions {
  colecoes: string[];
  regioes: string[];
  ufs: string[];
  transportadoras: string[];
  representantes: string[];
  modais: string[];
  tiposLocalidade: string[];
  minDate: string;
  maxDate: string;
}

export interface ColecaoKpis {
  totalFaturado: number;
  totalFrete: number;
  porcentagemFrete: number;
  totalCte: number;
  volumes: number;
  ticketMedio: number;
  leadTransportadora: number;
  leadExpedicao: number;
  pesoTotal: number;
  totalClientes: number;
  sla: number;
  otif: number;
  totalPecas: number;
}

export interface ColecaoDashboardData {
  kpis: ColecaoKpis;
  collections: string[];
  expedidasPorDia: Array<{ dia: number; total: number; [colecao: string]: number }>;
  percentualPorTransportadora: Array<{ transportadora: string; percentual: number; frete: number; faturado: number; count: number }>;
  percentualPorEstado: Array<{ uf: string; percentual: number; frete: number; faturado: number; count: number }>;
  statusTransporte: Array<{ name: string; value: number; pct: number }>;
  leadTimePorRegiao: Array<{ regiao: string; [colecao: string]: string | number }>;
  percentualPorTipoLocalidade: Array<{ tipo: string; [colecao: string]: string | number }>;
  statusEntrega: Array<{ name: string; value: number; pct: number }>;
  notasPorRepresentante: Array<{ representante: string; count: number; faturado: number }>;
  percentualPorRegiao: Array<{ regiao: string; [colecao: string]: string | number }>;
  entregaXOcorrencias: Array<{ name: string; value: number; pct: number }>;
  leadTimePorCidade: Array<{ cidade: string; uf: string; lead: number; count: number }>;
  notasPorMes: Array<{ key: string; label: string; ano: string; mes: string; count: number }>;
  cfop: Array<{ name: string; count: number }>;
}

export interface OcorrenciasDashboardData {
  totalFaturado: number;
  totalCte: number;
  abertas: number;
  fechadas: number;
  mediaDiasResolucao: number;
  porDias: Array<{ dia: number; count: number }>;
  porStatus2: Array<{ name: string; count: number }>;
  porSituacao: Array<{ name: string; count: number }>;
  porUf: Array<{ uf: string; count: number }>;
  porRepresentante: Array<{ representante: string; count: number }>;
  porTransportadora: Array<{ transportadora: string; count: number }>;
}

export interface ImportHistoryEntry {
  id: string;
  filename: string;
  importedAt: string;
  totalRows: number;
  formatDetected: string;
  cidadesSemTipo: number;
  representantesSemDePara: number;
  notasSemPrazo: number;
}
