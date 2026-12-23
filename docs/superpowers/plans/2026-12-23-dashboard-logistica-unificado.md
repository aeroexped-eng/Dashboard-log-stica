# Dashboard Logística Unificado (Excel + Web App para GitHub Pages)

> **Status:** Em execução  
> **Data:** 2026-12-23  
> **Fluxo:** Híbrido (Planilha Excel Unificada com Power Query + Web App estático compatível com GitHub Pages)

## Goal

Criar a nova planilha Excel unificada (`excel/BaseUnificada_Logistica.xlsx` + `excel/powerquery_unificado.m`) com migração do histórico de 12.400 notas do `BasePowerBi.xlsx` (removendo as ~375.500 linhas vazias) e construir um Web App executivo de logística 100% compatível com **GitHub Pages**, com importação em 1 clique da planilha no navegador, persistência em IndexedDB e paridade completa com o `RastreioBi.pbix`.

## Arquitetura

- **Zero backend em runtime (GitHub Pages):** Frontend React 19 + Vite + TypeScript + Tailwind CSS + Recharts + SheetJS (`xlsx`) em `web/`, com `vite.config.ts` configurado com `base: './'` e navegação por hash (`#colecao`, `#ocorrencias`, `#notas`, `#atualizar`).
- **Base inicial instantânea:** `web/public/data/default-dataset.json` em formato colunar compacto (`{ meta, holidays, lookups, pendencies, columns, rows }`), carregado via `fetch('./data/default-dataset.json')`.
- **Atualização local em 1 clique:** Na aba **Atualizar Base**, o usuário faz upload de `BaseUnificada_Logistica.xlsx` (ou `BasePowerBi.xlsx` legado), valida regras de negócio e pendências de De-Para, salva no IndexedDB (`logistics_dashboard_db`), pode restaurar a base padrão ou exportar um novo `default-dataset.json` para publicar no GitHub Pages.
- **Deploy contínuo:** `.github/workflows/deploy-pages.yml`.

## Nova Planilha Excel Unificada (`excel/BaseUnificada_Logistica.xlsx`)

9 abas estruturadas:
1. `Base_Unificada` — tabela consolidada pronta para importação no Web App (12.400 notas).
2. `Config_Fontes` — caminhos parametrizados (`27s0.csv`, `16S0.csv`, `Tratador dos sites.xlsx`, `Pasta_Rastreio_Extra`).
3. `Lancamento_Ocorrencias` — apenas exceções/ocorrências (`NF-e`, `Tipo_Ocorrencia`, `Data_Ocorrencia`, `Data_Resolucao`, `CFOP`, `Observacao`).
4. `Manual_Rastreio` — ajustes manuais para viações/exceções (`NF-e`, `Emissao_CTe`, `Prazo`, `Entrega`, `Observacao`).
5. `DePara_Representantes` — razão social -> nome curto (higienizado).
6. `DePara_Modal` — transportadora -> modal (deduplicado, corrigindo `"Reunidas Norte "`).
7. `DePara_Cidades` — cidade/UF -> tipo (`Capital`, `Comum`, `Seca`, `Fluvial`).
8. `Feriados` — datas conectadas ao cálculo de dias úteis.
9. `Historico_Legado` — 12.400 notas brutas migradas e congeladas.

## Regras de Negócio

- `normalizeKey`: remove `CHAR(160)`, espaços extras, acentos e converte para maiúsculas.
- `parseExcelDate`: serial Excel (UTC base `1899-12-30`), `Date`, `YYYY-MM-DD`, `DD/MM/YYYY`, `M/D/YYYY` -> `YYYY-MM-DD`.
- `Peso Cubado = 13.1 * Volumes`.
- `Região` por `UF` (Sul, Sudeste, Centro-Oeste, Nordeste, Norte).
- `businessDaysInclusive(startIso, endIso, holidaySet)`: equivalente a `NETWORKDAYS(start, end, Feriados)`, preservando valores negativos.
- `Status 2`: `Entrega` ou `Prazo` vazios -> `Em Transporte`; `Entrega > Prazo` -> `Atrasado`; `Entrega < Prazo` -> `Antes do Prazo`; senão `No prazo`.
- `Status 1`: `Entrega` preenchida -> `Encerrado`; senão se `Prazo < hoje` -> `Em trânsito fora do prazo`; senão `Em trânsito no prazo`.
- `Status 3` (corrigido): se existe ocorrência -> tipo da ocorrência; senão se `Status 2 === 'Em Transporte'` -> `Sem ocorrência`; senão `Entregue`.
- `Situação`: apenas em ocorrências -> `Fechada` se `Resolução` ou `Entrega` preenchida; senão `Aberta`.
- `Qtd. Dias`: dias corridos de `Ocorrência` até `Resolução` (ou `hoje`).
- `CFOP`: `Venda` por padrão; `Devolução` quando marcado em ocorrência.
- `SLA = (Antes do Prazo + No prazo) / (Antes do Prazo + No prazo + Atrasado)`.
- `OTIF = (Total CT-e - Notas com Ocorrência) / Total CT-e`.

## Páginas do Web App

1. **Coleção (`#colecao`):** 13 KPIs executivos + 13 gráficos fiéis ao `Dashboard logística.pdf` com cross-filter.
2. **Ocorrências (`#ocorrencias`):** 2 KPIs + 6 gráficos (com rótulos de eixo corrigidos).
3. **Notas Fiscais (`#notas`):** busca instantânea, chips rápidos, ordenação, paginação (50/página), exportação CSV UTF-8 BOM e Drawer de detalhes com timeline.
4. **Atualizar Base (`#atualizar`):** drag-and-drop `.xlsx`, IndexedDB, diagnóstico de pendências copiável, restaurar padrão e exportar `default-dataset.json`.

## Etapas de Execução

- [x] Salvar plano oficial
- [ ] Criar estrutura `web/` e instalar dependências
- [ ] Implementar domínio (`types`, `normalize`, `logisticsRules`, `xlsxImporter`, `storage`) e testes unitários
- [ ] Criar migrador streaming `scripts/migrateBase.mjs`, `excel/powerquery_unificado.m`, `excel/GUIA_ATUALIZACAO_EXCEL.md` e gerar `excel/BaseUnificada_Logistica.xlsx` + `web/public/data/default-dataset.json`
- [ ] Validar números migrados contra `Dashboard logística.pdf` e suíte de testes
- [ ] Construir interface React executiva seguindo diretrizes `design-taste-frontend`
- [ ] Criar `.github/workflows/deploy-pages.yml` e `README.md`
- [ ] Executar `npm run build` e validar ponta a ponta com Playwright (`1440x900` e `390x844`)
