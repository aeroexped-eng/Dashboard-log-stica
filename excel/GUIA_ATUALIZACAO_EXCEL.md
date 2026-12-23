# Guia de Atualização — Planilha Excel Unificada (`BaseUnificada_Logistica.xlsx`)

Esta planilha substitui o antigo `BasePowerBi.xlsx` (24,7 MB com ~375.500 linhas vazias) por uma estrutura enxuta, auditável e com **separação total** entre dados automáticos e entradas manuais.

## Estrutura das Abas

| Aba | Quem edita? | Finalidade |
|---|---|---|
| **`Base_Unificada`** | **Automática (Power Query)** | Resultado final consolidado. É esta aba que o Web App lê ao importar. |
| **`Config_Fontes`** | TI / Logística (raro) | Caminhos das pastas/arquivos de entrada (`27s0.csv`, `16S0.csv`, `Tratador dos sites.xlsx`, `RASTREIO EXTRA`). |
| **`Lancamento_Ocorrencias`** | Equipe de Logística | Registre aqui **apenas exceções**: `Devolvida`, `Apreendida`, `Reentrega`, `Devolução` de CFOP e datas de ocorrência/resolução. |
| **`Manual_Rastreio`** | Equipe de Logística | Ajustes manuais de `Prazo`, `Entrega` ou `Emissão CT-e` para viações ou casos fora dos portais. |
| **`DePara_Representantes`** | Esporádico | Mapeia `Razão Social` do ERP → nome curto exibido nos gráficos. |
| **`DePara_Modal`** | Esporádico | Mapeia `Transportadora` → `Rodoviário`, `Viação` ou `Aéreo`. |
| **`DePara_Cidades`** | Esporádico | Mapeia `Cidade` → `Capital`, `Comum`, `Seca` ou `Fluvial`. |
| **`Feriados`** | 1x por ano | Datas de feriados descontadas automaticamente dos dias úteis (`Expedição`, `CT-e`, `Qtd. Prazo`, `Leadtime`). |
| **`Historico_Legado`** | **Congelada** | 12.400 notas migradas do antigo `BasePowerBi.xlsx` (Coleções 49–51). Nunca duplicará com o `27s0.csv`. |

## Arquivos externos realmente necessários

Você **não** precisa mais manter `1002.csv`, `10RJ.csv` ou a pasta `10RAs/` para este dashboard. Apenas:
1. `27s0.csv` (base mestra do ERP)
2. `16S0.csv` (frete real dos CT-es)
3. `Tratador dos sites.xlsx` (aba `Unificado`)
4. Arquivos extras na pasta `RASTREIO EXTRA` (ex.: relatório Braspress/SSW com `Nº NF Cliente` e `Razão Social Tomador`)

## Como ativar o Power Query na planilha (1ª vez)

1. Abra `excel/BaseUnificada_Logistica.xlsx` no Microsoft Excel.
2. Converta cada aba de entrada (`Config_Fontes`, `DePara_Representantes`, `DePara_Modal`, `DePara_Cidades`, `Feriados`, `Manual_Rastreio`, `Lancamento_Ocorrencias`, `Historico_Legado`) em **Tabela do Excel** (`Ctrl + T`) com o **mesmo nome da aba**.
3. Acesse **Dados → Obter Dados → Iniciar Editor do Power Query → Editor Avançado** (ou crie uma consulta em branco e abra o Editor Avançado) e cole as consultas do arquivo [powerquery_unificado.m](powerquery_unificado.m).
4. Configure o caminho real das suas pastas na aba **`Config_Fontes`**.
5. Carregue a consulta `Base_Unificada` de volta na aba `Base_Unificada`.

## Rotina diária/semanal (em 2 passos)

1. **No Excel:** atualize os CSVs/rastreios nas pastas de `Config_Fontes`, lance eventuais ocorrências na aba `Lancamento_Ocorrencias` e clique em **Dados → Atualizar Tudo**.
2. **No Web App:** abra a aba **Atualizar Base**, arraste o `BaseUnificada_Logistica.xlsx` e confira imediatamente:
   - Todos os gráficos atualizados e salvos no navegador.
   - A lista de pendências (**Cidades sem Tipo**, **Representantes sem De-Para**, **Transportadoras sem Modal** e **NFs sem Prazo/Entrega**).
   - Se quiser atualizar os dados padrão publicados no **GitHub Pages** para toda a equipe, clique em **Exportar `default-dataset.json`** e substitua `web/public/data/default-dataset.json` no repositório.
