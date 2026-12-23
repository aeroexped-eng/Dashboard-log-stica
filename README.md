# Dashboard Logística Unificado (Excel + Web App para GitHub Pages)

Este projeto substitui o fluxo fragmentado do `RastreioBi.pbix` / `BasePowerBi.xlsx` (24,7 MB com ~375.500 linhas vazias) por:

1. **Nova Planilha Excel Unificada (`excel/BaseUnificada_Logistica.xlsx` + `excel/powerquery_unificado.m`)**: 9 abas limpas (2,84 MB), separando automaticamente dados de sistema, entradas manuais de ocorrências/rastreio e De-Paras.
2. **Web App estático compatível com GitHub Pages (`web/`)**: React + Vite + TypeScript + Tailwind CSS + Recharts + SheetJS (`xlsx`), com processamento 100% no navegador e persistência em IndexedDB.

## Estrutura do Projeto

- `excel/BaseUnificada_Logistica.xlsx` — planilha pronta e higienizada com histórico migrado (**10.728 notas únicas**, após remover **1.671 duplicatas** que inflavam o `BasePowerBi.xlsx`).
- `excel/powerquery_unificado.m` — código Power Query (M) completo conectando `27s0.csv`, `16S0.csv`, `Tratador dos sites.xlsx`, pasta `RASTREIO EXTRA` (Braspress/SSW), `Manual_Rastreio`, `Lancamento_Ocorrencias`, `Feriados` e `Historico_Legado`.
- `excel/GUIA_ATUALIZACAO_EXCEL.md` — passo a passo de uso diário no Excel.
- `scripts/migrateBase.mjs` — script de migração que extrai os dados brutos de `BasePowerBi.xlsx` e gera `excel/BaseUnificada_Logistica.xlsx` e `web/public/data/default-dataset.json`.
- `web/` — aplicação web estática (pronta para GitHub Pages via `.github/workflows/deploy-pages.yml`).
- `docs/superpowers/plans/` — plano técnico completo.

## Rodar localmente

```powershell
$env:PATH = "C:\Users\gabriel.silva\Tools\node-v26.15.1-win-x64;$env:PATH"
cd web
npm install
npm test
npm run dev
```

## Build de produção (GitHub Pages)

```powershell
$env:PATH = "C:\Users\gabriel.silva\Tools\node-v26.15.1-win-x64;$env:PATH"
cd web
npm run build
npm run preview
```

## Como publicar no GitHub Pages

1. Suba este repositório para o GitHub (branch `main`).
2. No repositório, acesse **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions**.
3. O workflow `.github/workflows/deploy-pages.yml` faz o build de `web/dist` e publica automaticamente.

## Como atualizar os dados no dia a dia

1. No Excel, atualize os CSVs/rastreios nas pastas de `Config_Fontes`, lance eventuais ocorrências em `Lancamento_Ocorrencias` e clique em **Dados → Atualizar Tudo**.
2. Abra o Web App → aba **Atualizar Base** e arraste o `BaseUnificada_Logistica.xlsx`.
   - Os dados ficam salvos localmente no seu navegador (IndexedDB) e atualizam todos os gráficos na hora.
   - Para atualizar a **base padrão publicada para toda a equipe no GitHub Pages**, clique em **Exportar `default-dataset.json`**, substitua `web/public/data/default-dataset.json` no repositório e faça commit/push.
