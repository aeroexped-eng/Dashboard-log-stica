section Section1;

// =========================================================================
// Dashboard Logística Unificado — Power Query (M)
// Planilha: excel/BaseUnificada_Logistica.xlsx
// Atualiza 27s0.csv + 16S0.csv + Tratador dos sites.xlsx + Rastreio Extra
// (ex.: Braspress/SSW) + Manual_Rastreio + Historico_Legado + De-Paras
// =========================================================================

shared fnGetParam = (nome as text) as text =>
let
    Tbl = Excel.CurrentWorkbook(){[Name="Config_Fontes"]}[Content],
    Linha = Table.SelectRows(Tbl, each Text.Trim(Text.From([Parametro])) = nome),
    Valor = if Table.IsEmpty(Linha) then "" else Text.Trim(Text.From(Linha{0}[Caminho_ou_Valor]))
in
    Valor;

shared fnNormalizeKey = (txt as any) as text =>
let
    bruto = try Text.From(txt) otherwise "",
    semNbsp = Text.Replace(bruto, Character.FromNumber(160), " "),
    limpo = Text.Upper(Text.Trim(Text.Clean(semNbsp))),
    pares = {
        {"Á","A"},{"À","A"},{"Â","A"},{"Ã","A"},{"Ä","A"},
        {"É","E"},{"È","E"},{"Ê","E"},{"Ë","E"},
        {"Í","I"},{"Ì","I"},{"Î","I"},{"Ï","I"},
        {"Ó","O"},{"Ò","O"},{"Ô","O"},{"Õ","O"},{"Ö","O"},
        {"Ú","U"},{"Ù","U"},{"Û","U"},{"Ü","U"},
        {"Ç","C"}
    },
    semAcento = List.Accumulate(pares, limpo, (acc, par) => Text.Replace(acc, par{0}, par{1})),
    palavras = List.Select(Text.Split(semAcento, " "), each _ <> "")
in
    Text.Combine(palavras, " ");

shared fnConverterData = (valor as any) as nullable date =>
    if valor = null or valor = "" or valor = " - " then null
    else if Value.Is(valor, type date) then valor
    else if Value.Is(valor, type datetime) then Date.From(valor)
    else
        let
            txt = Text.Trim(Text.From(valor)),
            tentativaData = try Date.FromText(txt, "pt-BR"),
            tentativaDataHora = try Date.From(DateTime.FromText(txt, "pt-BR")),
            tentativaIso = try Date.FromText(Text.Start(txt, 10), "en-US")
        in
            if not tentativaData[HasError] then tentativaData[Value]
            else if not tentativaDataHora[HasError] then tentativaDataHora[Value]
            else if not tentativaIso[HasError] then tentativaIso[Value]
            else null;

shared fnDiasUteis = (inicio as nullable date, fim as nullable date, feriados as list) as nullable number =>
    if inicio = null or fim = null then null
    else
        let
            sinal = if inicio <= fim then 1 else -1,
            d1 = if inicio <= fim then inicio else fim,
            d2 = if inicio <= fim then fim else inicio,
            qtd = Duration.Days(d2 - d1) + 1,
            lista = List.Dates(d1, qtd, #duration(1, 0, 0, 0)),
            uteis = List.Select(lista, each Date.DayOfWeek(_, Day.Monday) < 5 and not List.Contains(feriados, _))
        in
            sinal * List.Count(uteis);

shared fnPadronizaTransportadora = (nome as any) as text =>
let
    k = fnNormalizeKey(nome)
in
    if Text.Contains(k, "BRASPRESS") then "Braspress"
    else if Text.Contains(k, "FAVORITA") then "Favorita"
    else if Text.Contains(k, "RODONAVES") or Text.Contains(k, "RTE") then "Rodonaves"
    else if Text.Contains(k, "VITLOG") then "VitLog"
    else if Text.Contains(k, "G5") then "G5 Log"
    else if Text.Contains(k, "ACCERT") then "Accert"
    else if Text.Contains(k, "CARVALIMA") then "CarvaLima"
    else if Text.Contains(k, "TRANSPRESS") then "Transpress"
    else if Text.Contains(k, "FEDEX") then "Fedex"
    else if Text.Contains(k, "RTX") then "RTX Logistics"
    else if Text.Contains(k, "AZUL") then "Azul Cargo"
    else Text.Trim(try Text.From(nome) otherwise "Outras");

// --- Feriados ---
shared Feriados = let
    Fonte = Excel.CurrentWorkbook(){[Name="Feriados"]}[Content],
    Tipos = Table.TransformColumnTypes(Fonte, {{"Data", type date}, {"Feriado", type text}}, "pt-BR"),
    Filtrado = Table.SelectRows(Tipos, each [Data] <> null)
in
    Filtrado;

// --- De-Paras ---
shared DePara_Representantes = let
    Fonte = Excel.CurrentWorkbook(){[Name="DePara_Representantes"]}[Content],
    Chave = Table.AddColumn(Fonte, "ChaveRep", each fnNormalizeKey([#"Razão Social"]), type text),
    Unicos = Table.Distinct(Chave, {"ChaveRep"})
in
    Unicos;

shared DePara_Modal = let
    Fonte = Excel.CurrentWorkbook(){[Name="DePara_Modal"]}[Content],
    Chave = Table.AddColumn(Fonte, "ChaveModal", each fnNormalizeKey([Transportadora]), type text),
    Unicos = Table.Distinct(Chave, {"ChaveModal"})
in
    Unicos;

shared DePara_Cidades = let
    Fonte = Excel.CurrentWorkbook(){[Name="DePara_Cidades"]}[Content],
    Chave = Table.AddColumn(Fonte, "ChaveCidade", each fnNormalizeKey([Cidade]), type text),
    Unicos = Table.Distinct(Chave, {"ChaveCidade"})
in
    Unicos;

// --- Fontes ERP ---
shared #"27s0" = let
    Caminho = fnGetParam("CSV_27S0"),
    Fonte = Csv.Document(File.Contents(Caminho), [Delimiter=";", Columns=22, Encoding=1252, QuoteStyle=QuoteStyle.None]),
    Cabecalhos = Table.PromoteHeaders(Fonte, [PromoteAllScalars=true]),
    Cols = Table.SelectColumns(Cabecalhos, {"fatura", "qtde_pecas", "volumes", "total_produtos", "colecao", "nome", "cnpj", "cidade", "cod_uf", "dt_emissao_nota", "pesol", "val_frete", "dt_finalizado", "nometrans", "grupo_cli", "nome_representante", "codcli"}),
    Limpa = Table.TransformColumns(Cols, {
        {"fatura", each Text.Trim(Text.From(_)), type text},
        {"cnpj", each if _ = null then null else Text.Trim(Text.From(_)), type text}
    }),
    ExtraiNF = Table.AddColumn(Limpa, "Numero_NF", each if Text.Length([fatura]) > 2 then Text.Start([fatura], Text.Length([fatura]) - 2) else [fatura], type text),
    ExtraiCodTransp = Table.AddColumn(ExtraiNF, "Cod_Transp", each Text.End([fatura], 2), type text),
    Filtra = Table.SelectRows(ExtraiCodTransp, each ([Cod_Transp] <> "26") and ([dt_finalizado] <> null and [dt_finalizado] <> "")),
    Tipos = Table.TransformColumnTypes(Filtra, {{"Numero_NF", Int64.Type}, {"volumes", Int64.Type}, {"val_frete", type number}, {"total_produtos", type number}, {"pesol", type number}, {"qtde_pecas", Int64.Type}}, "pt-BR"),
    Ordena = Table.Sort(Tipos, {{"fatura", Order.Ascending}, {"val_frete", Order.Ascending}}),
    Buffer = Table.Buffer(Ordena),
    Unicos = Table.Distinct(Buffer, {"fatura"})
in
    Unicos;

shared #"16S0" = let
    Caminho = fnGetParam("CSV_16S0"),
    Fonte = Csv.Document(File.Contents(Caminho), [Delimiter=";", Columns=19, Encoding=1252, QuoteStyle=QuoteStyle.None]),
    Cabecalhos = Table.PromoteHeaders(Fonte, [PromoteAllScalars=true]),
    Cols = Table.SelectColumns(Cabecalhos, {"nota_ref", "valor"}),
    Tipos = Table.TransformColumnTypes(Cols, {{"nota_ref", type text}, {"valor", type number}}, "pt-BR"),
    Limpa = Table.TransformColumns(Tipos, {{"nota_ref", Text.Trim, type text}}),
    Agrupado = Table.Group(Limpa, {"nota_ref"}, {{"Frete_16S0", each List.Max([valor]), type nullable number}})
in
    Agrupado;

// --- Fontes de Rastreio ---
shared Rastreio_Sites = let
    Caminho = fnGetParam("XLSX_TRATADOR_SITES"),
    Fonte = Excel.Workbook(File.Contents(Caminho), null, true),
    Aba = Fonte{[Name="Unificado"]}[Data],
    Cabecalhos = Table.PromoteHeaders(Aba, [PromoteAllScalars=true]),
    Cols = Table.SelectColumns(Cabecalhos, {"nota fiscal", "previsaoEntrega", "entregaRealizada"}, MissingField.Ignore),
    Padrao = Table.RenameColumns(Cols, {{"nota fiscal", "Numero_NF"}, {"previsaoEntrega", "Prazo"}, {"entregaRealizada", "Entrega"}}),
    Limpa = Table.AddColumn(Padrao, "Prioridade", each 3, Int64.Type),
    Tipos = Table.TransformColumns(Limpa, {
        {"Numero_NF", each Text.Trim(Text.From(_)), type text},
        {"Prazo", each fnConverterData(_), type nullable date},
        {"Entrega", each fnConverterData(_), type nullable date}
    }),
    EmissaoCte = Table.AddColumn(Tipos, "Emissao_CTe", each null, type nullable date)
in
    Table.SelectColumns(EmissaoCte, {"Numero_NF", "Emissao_CTe", "Prazo", "Entrega", "Prioridade"});

shared Rastreio_Extra_Portais = let
    Pasta = fnGetParam("PASTA_RASTREIO_EXTRA"),
    Arquivos = try Folder.Files(Pasta) otherwise #table({"Name","Extension","Content","Attributes"}, {}),
    Validos = Table.SelectRows(Arquivos, each [Attributes]?[Hidden]? <> true and List.Contains({".xlsx", ".xls", ".csv"}, Text.Lower([Extension]))),
    Extrai = Table.AddColumn(Validos, "Dados", each
        let
            ext = Text.Lower([Extension]),
            raw = if ext = ".csv"
                then Table.PromoteHeaders(Csv.Document([Content], [Delimiter=";", Encoding=1252, QuoteStyle=QuoteStyle.Csv]), [PromoteAllScalars=true])
                else Table.PromoteHeaders(Excel.Workbook([Content], null, true){0}[Data], [PromoteAllScalars=true]),
            // Suporta relatório Braspress / SSW ("Nº NF Cliente" + "Razão Social Tomador")
            temBraspress = Table.HasColumns(raw, {"Nº NF Cliente", "Razão Social Tomador"}),
            normalizado = if temBraspress then
                let
                    sub1 = Table.ReplaceValue(raw, "34524541000130 / Aero For Man Industria Da Moda Ltda", "25", Replacer.ReplaceText, {"Razão Social Tomador"}),
                    sub2 = Table.ReplaceValue(sub1, "06105747000190 / Office Brasil Industria Da Moda Ltd", "27", Replacer.ReplaceText, {"Razão Social Tomador"}),
                    nf = Table.AddColumn(sub2, "Numero_NF", each Text.Trim(Text.From([#"Nº NF Cliente"])), type text),
                    em = Table.AddColumn(nf, "Emissao_CTe", each fnConverterData([Data Emissão]), type nullable date),
                    pr = Table.AddColumn(em, "Prazo", each fnConverterData([Previsão Entrega]), type nullable date),
                    en = Table.AddColumn(pr, "Entrega", each fnConverterData([Data Entrega]), type nullable date)
                in
                    Table.SelectColumns(en, {"Numero_NF", "Emissao_CTe", "Prazo", "Entrega"}, MissingField.UseNull)
            else
                #table({"Numero_NF", "Emissao_CTe", "Prazo", "Entrega"}, {})
        in
            normalizado
    ),
    Combine = if Table.IsEmpty(Extrai) then #table({"Numero_NF", "Emissao_CTe", "Prazo", "Entrega"}, {}) else Table.Combine(Extrai[Dados]),
    Prior = Table.AddColumn(Combine, "Prioridade", each 2, Int64.Type)
in
    Prior;

shared Manual_Rastreio = let
    Fonte = Excel.CurrentWorkbook(){[Name="Manual_Rastreio"]}[Content],
    Filtrado = Table.SelectRows(Fonte, each [#"NF-e"] <> null and Text.Trim(Text.From([#"NF-e"])) <> ""),
    Ren = Table.RenameColumns(Filtrado, {{"NF-e", "Numero_NF"}, {"Emissao_CTe", "Emissao_CTe"}}),
    Tipos = Table.TransformColumns(Ren, {
        {"Numero_NF", each Text.Trim(Text.From(_)), type text},
        {"Emissao_CTe", each fnConverterData(_), type nullable date},
        {"Prazo", each fnConverterData(_), type nullable date},
        {"Entrega", each fnConverterData(_), type nullable date}
    }),
    Prior = Table.AddColumn(Tipos, "Prioridade", each 1, Int64.Type)
in
    Table.SelectColumns(Prior, {"Numero_NF", "Emissao_CTe", "Prazo", "Entrega", "Prioridade"});

shared Rastreio_Consolidado = let
    Uniao = Table.Combine({Manual_Rastreio, Rastreio_Extra_Portais, Rastreio_Sites}),
    Ordenado = Table.Sort(Uniao, {{"Numero_NF", Order.Ascending}, {"Prioridade", Order.Ascending}}),
    Deduplicado = Table.Distinct(Ordenado, {"Numero_NF"})
in
    Deduplicado;

// --- Base Nova + Histórico Legado ---
shared Base_Nova_ERP = let
    Join16 = Table.NestedJoin(#"27s0", {"fatura"}, #"16S0", {"nota_ref"}, "J16", JoinKind.LeftOuter),
    Exp16 = Table.ExpandTableColumn(Join16, "J16", {"Frete_16S0"}, {"Frete_16S0"}),
    JoinR = Table.NestedJoin(Exp16, {"Numero_NF"}, Rastreio_Consolidado, {"Numero_NF"}, "JR", JoinKind.LeftOuter),
    ExpR = Table.ExpandTableColumn(JoinR, "JR", {"Emissao_CTe", "Prazo", "Entrega"}, {"CTe_Rastreio", "Prazo", "Entrega"}),
    Frete = Table.AddColumn(ExpR, "Frete", each if [Frete_16S0] <> null and [Frete_16S0] <> 0 then [Frete_16S0] else if [val_frete] <> null and [val_frete] <> 0 then [val_frete] else null, Currency.Type),
    Transp = Table.AddColumn(Frete, "Transportadora", each fnPadronizaTransportadora([nometrans]), type text),
    EmNfe = Table.AddColumn(Transp, "Emissão NF-e", each fnConverterData([dt_emissao_nota]), type nullable date),
    Emb = Table.AddColumn(EmNfe, "Embarque", each fnConverterData([dt_finalizado]), type nullable date),
    EmCte = Table.AddColumn(Emb, "Emissão CT-e", each if [CTe_Rastreio] <> null then [CTe_Rastreio] else fnConverterData([dt_finalizado]), type nullable date),
    Cfop = Table.AddColumn(EmCte, "CFOP", each "Venda", type text),
    Orig = Table.AddColumn(Cfop, "OrigemPrior", each 1, Int64.Type),
    Sel = Table.SelectColumns(Orig, {"fatura", "volumes", "qtde_pecas", "pesol", "CFOP", "codcli", "cnpj", "nome", "nome_representante", "total_produtos", "Frete", "cidade", "cod_uf", "Transportadora", "Emissão NF-e", "Embarque", "Emissão CT-e", "Prazo", "Entrega", "colecao", "OrigemPrior"}),
    Ren = Table.RenameColumns(Sel, {
        {"fatura", "NF-e"}, {"volumes", "Volumes"}, {"qtde_pecas", "Qtd. Peças"}, {"pesol", "Peso"},
        {"codcli", "CodCli"}, {"cnpj", "CNPJ"}, {"nome", "Cliente"}, {"nome_representante", "Razão Social"},
        {"total_produtos", "Valor faturado"}, {"cidade", "Cidade"}, {"cod_uf", "UF"}, {"colecao", "Coleção"}
    })
in
    Ren;

shared Historico_Legado = let
    Fonte = Excel.CurrentWorkbook(){[Name="Historico_Legado"]}[Content],
    Orig = Table.AddColumn(Fonte, "OrigemPrior", each 2, Int64.Type),
    Tipos = Table.TransformColumns(Orig, {
        {"NF-e", each Text.Trim(Text.From(_)), type text},
        {"Emissão NF-e", each fnConverterData(_), type nullable date},
        {"Embarque", each fnConverterData(_), type nullable date},
        {"Emissão CT-e", each fnConverterData(_), type nullable date},
        {"Prazo", each fnConverterData(_), type nullable date},
        {"Entrega", each fnConverterData(_), type nullable date}
    })
in
    Tipos;

shared Lancamento_Ocorrencias = let
    Fonte = Excel.CurrentWorkbook(){[Name="Lancamento_Ocorrencias"]}[Content],
    Filtrado = Table.SelectRows(Fonte, each [#"NF-e"] <> null and Text.Trim(Text.From([#"NF-e"])) <> ""),
    Limpa = Table.TransformColumns(Filtrado, {
        {"NF-e", each Text.Trim(Text.From(_)), type text},
        {"Data_Ocorrencia", each fnConverterData(_), type nullable date},
        {"Data_Resolucao", each fnConverterData(_), type nullable date}
    }),
    Unicas = Table.Distinct(Limpa, {"NF-e"})
in
    Unicas;

shared Base_Unificada = let
    ListaFeriados = Feriados[Data],
    Hoje = Date.From(DateTime.LocalNow()),
    Empilha = Table.Combine({Base_Nova_ERP, Historico_Legado}),
    OrdenaPrior = Table.Sort(Empilha, {{"NF-e", Order.Ascending}, {"OrigemPrior", Order.Ascending}}),
    SemDup = Table.Distinct(OrdenaPrior, {"NF-e"}),
    RemovePrior = Table.RemoveColumns(SemDup, {"OrigemPrior"}),

    // Join Ocorrências
    JO = Table.NestedJoin(RemovePrior, {"NF-e"}, Lancamento_Ocorrencias, {"NF-e"}, "JO", JoinKind.LeftOuter),
    EO = Table.ExpandTableColumn(JO, "JO", {"Tipo_Ocorrencia", "Data_Ocorrencia", "Data_Resolucao", "CFOP", "Observacao"}, {"Tipo_Occ", "Ocorrência", "Resolução", "CFOP_Occ", "Observação"}),
    AjustaCFOP = Table.AddColumn(EO, "CFOP_Final", each if [CFOP_Occ] <> null and [CFOP_Occ] <> "" then [CFOP_Occ] else [CFOP], type text),

    // Join De-Paras normalizados
    ChaveRep = Table.AddColumn(AjustaCFOP, "ChaveRep", each fnNormalizeKey([#"Razão Social"]), type text),
    JR = Table.NestedJoin(ChaveRep, {"ChaveRep"}, DePara_Representantes, {"ChaveRep"}, "JR", JoinKind.LeftOuter),
    ER = Table.ExpandTableColumn(JR, "JR", {"Nome"}, {"Representante"}),

    ChaveMod = Table.AddColumn(ER, "ChaveModal", each fnNormalizeKey([Transportadora]), type text),
    JM = Table.NestedJoin(ChaveMod, {"ChaveModal"}, DePara_Modal, {"ChaveModal"}, "JM", JoinKind.LeftOuter),
    EM = Table.ExpandTableColumn(JM, "JM", {"Modal"}, {"Modal"}),

    ChaveCid = Table.AddColumn(EM, "ChaveCidade", each fnNormalizeKey([Cidade]), type text),
    JC = Table.NestedJoin(ChaveCid, {"ChaveCidade"}, DePara_Cidades, {"ChaveCidade"}, "JC", JoinKind.LeftOuter),
    EC = Table.ExpandTableColumn(JC, "JC", {"Tipo"}, {"Tipo"}),

    // Colunas derivadas
    PesoCub = Table.AddColumn(EC, "Peso Cubado", each Number.From([Volumes]) * 13.1, type number),
    Regiao = Table.AddColumn(PesoCub, "Região", each
        if List.Contains({"GO","DF","MT","MS"}, [UF]) then "Centro-Oeste"
        else if List.Contains({"SP","RJ","MG","ES"}, [UF]) then "Sudeste"
        else if List.Contains({"PR","SC","RS"}, [UF]) then "Sul"
        else if List.Contains({"BA","SE","AL","CE","PB","RN","PE","PI","MA"}, [UF]) then "Nordeste"
        else if List.Contains({"AM","PA","RR","AP","TO","AC","RO"}, [UF]) then "Norte"
        else "", type text),
    Exp = Table.AddColumn(Regiao, "Expedição", each fnDiasUteis([#"Emissão NF-e"], [Embarque], ListaFeriados), Int64.Type),
    CteD = Table.AddColumn(Exp, "CT-e", each fnDiasUteis([Embarque], [#"Emissão CT-e"], ListaFeriados), Int64.Type),
    QtdP = Table.AddColumn(CteD, "Qtd. Prazo", each fnDiasUteis([#"Emissão CT-e"], [Prazo], ListaFeriados), Int64.Type),
    Lead = Table.AddColumn(QtdP, "Leadtime", each fnDiasUteis([#"Emissão CT-e"], [Entrega], ListaFeriados), Int64.Type),
    Pct = Table.AddColumn(Lead, "Percentual", each if [#"Valor faturado"] <> null and [#"Valor faturado"] > 0 and [Frete] <> null then [Frete] / [#"Valor faturado"] else null, Percentage.Type),

    S2 = Table.AddColumn(Pct, "Status 2", each
        if [Entrega] = null or [Prazo] = null then "Em Transporte"
        else if [Entrega] > [Prazo] then "Atrasado"
        else if [Entrega] < [Prazo] then "Antes do Prazo"
        else "No prazo", type text),
    S1 = Table.AddColumn(S2, "Status 1", each
        if [Entrega] <> null then "Encerrado"
        else if [Prazo] <> null and [Prazo] < Hoje then "Em trânsito fora do prazo"
        else "Em trânsito no prazo", type text),
    // BUG CORRIGIDO: notas entregues sem ocorrência exibem "Entregue" (nunca "Sem ocorrência")
    S3 = Table.AddColumn(S1, "Status 3", each
        if [Tipo_Occ] <> null and [Tipo_Occ] <> "" then [Tipo_Occ]
        else if [#"Status 2"] = "Em Transporte" then "Sem ocorrência"
        else "Entregue", type text),
    QtdDias = Table.AddColumn(S3, "Qtd. Dias", each
        if [Ocorrência] = null then null
        else if [Resolução] <> null then Duration.Days([Resolução] - [Ocorrência])
        else Duration.Days(Hoje - [Ocorrência]), Int64.Type),
    Sit = Table.AddColumn(QtdDias, "Situação", each
        if ([Tipo_Occ] <> null and [Tipo_Occ] <> "") or [Ocorrência] <> null then
            if [Resolução] <> null or [Entrega] <> null then "Fechada" else "Aberta"
        else null, type nullable text),

    ID = Table.AddIndexColumn(Sit, "ID", 1, 1, Int64.Type),
    Final = Table.SelectColumns(ID, {
        "ID", "NF-e", "Volumes", "Qtd. Peças", "Peso", "Peso Cubado", "CFOP_Final",
        "CodCli", "CNPJ", "Cliente", "Representante", "Razão Social",
        "Valor faturado", "Frete", "Cidade", "UF", "Região", "Transportadora", "Modal",
        "Emissão NF-e", "Embarque", "Emissão CT-e", "Prazo", "Entrega", "Tipo",
        "Expedição", "CT-e", "Qtd. Prazo", "Leadtime", "Percentual",
        "Status 1", "Status 2", "Status 3", "Coleção",
        "Ocorrência", "Resolução", "Qtd. Dias", "Situação", "Observação"
    }),
    RenCFOP = Table.RenameColumns(Final, {{"CFOP_Final", "CFOP"}})
in
    RenCFOP;
