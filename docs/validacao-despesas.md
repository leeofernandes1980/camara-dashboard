# Validação dos valores de despesas CEAP

Verificação feita em 05/12/2026, comparando a API de Dados Abertos da Câmara com o arquivo anual oficial da Cota para o Exercício da Atividade Parlamentar (CEAP).

## Problema

Em 2025, boa parte dos lançamentos da API (`/deputados/{id}/despesas`) vinha com `valorLiquido` **negativo** em documentos de valor **positivo**. Somando o campo como veio, o total anual de alguns deputados ficava negativo.

Para escolher a regra de cálculo, a API foi comparada com a fonte oficial em vez de se presumir a causa.

## Método

- **Fonte oficial:** o arquivo anual `https://www.camara.leg.br/cotas/Ano-2025.csv.zip`, publicado pela Câmara nos dados abertos.
- **Amostra:** todos os lançamentos de 2025 de 3 deputados (ids 204379, 220714 e 221328), obtidos pela API com todas as páginas.
- **Casamento:** um lançamento da API corresponde a uma linha do arquivo quando o documento (`codDocumento` = `ideDocumento`) e o valor do documento (`valorDocumento` = `vlrDocumento`) são iguais.
  - Foram 1.131 lançamentos casados, de 1.226 vindos da API.
  - Os 95 restantes ficaram fora da estatística: 90 passagens aéreas SIGEPA de agosto a dezembro que não estão no arquivo, e 5 notas cujo valor difere R$ 0,02 entre as fontes. Detalhes em "Cobertura do arquivo oficial" e "Exemplos".
- **Regras avaliadas**, comparadas com o `vlrLiquido` do arquivo:
  - **Atual:** `valorLiquido` como a API envia.
  - **A:** `valorDocumento − valorGlosa`.
  - **B:** `valorLiquido`, usando o valor absoluto quando `valorLiquido < 0` e `valorDocumento > 0`.

## Resultado

| Regra | Bate com o arquivo oficial |
|---|---|
| Atual (`valorLiquido` da API) | 169 de 1.131 (15%) |
| A (`documento − glosa`) | 1.130 de 1.131 |
| **B (corrige o sinal)** | **1.131 de 1.131** |

| Deputado | Lançamentos casados | Negativos só na API | Créditos legítimos (negativos também no arquivo) | Soma do `valorLiquido` da API (lançamentos casados) | Soma do `vlrLiquido` do arquivo (lançamentos casados) |
|---|---|---|---|---|---|
| 204379 | 388 | 309 | 2 | −R$ 201.388,86 | R$ 405.888,98 |
| 220714 | 233 | 203 | 8 | −R$ 492.456,26 | R$ 564.912,76 |
| 221328 | 510 | 450 | 10 | −R$ 382.051,42 | R$ 486.018,80 |

Nenhum lançamento casado diverge pela regra B, então as somas pela regra B são iguais às do arquivo nos três deputados. Essas somas cobrem só os lançamentos casados. O total do ano é diferente: veja "Cobertura do arquivo oficial" mais abaixo.

### A única divergência da regra A

| Deputado | Mês | Tipo | Documento | Glosa (API) | Líquido (API) | Líquido (arquivo) | Regra A | Regra B |
|---|---|---|---|---|---|---|---|---|
| 221328 | 12 | Manutenção de escritório | 3.548,49 | 0,00 | −3.309,04 | 3.309,04 | 3.548,49 | **3.309,04** |

Neste lançamento, a API e o arquivo registram a glosa como zero, mas o valor líquido já tem R$ 239,45 descontados. A regra A soma o documento inteiro; a regra B acompanha o valor reembolsado.

### Amostra (8 lançamentos por deputado)

| Deputado | Mês | Tipo | Documento | Glosa | Líquido (API) | Líquido (arquivo) | Regra B |
|---|---|---|---|---|---|---|---|
| 204379 | 4 | Passagem aérea | −954,26 | 0 | −954,26 | −954,26 | −954,26 |
| 204379 | 1 | Manutenção de escritório | 750,00 | 0 | −750,00 | 750,00 | 750,00 |
| 204379 | 1 | Divulgação da atividade | 2.500,00 | 0 | −2.500,00 | 2.500,00 | 2.500,00 |
| 204379 | 1 | Divulgação da atividade | 2.500,00 | 0 | −2.500,00 | 2.500,00 | 2.500,00 |
| 204379 | 1 | Combustíveis | 299,99 | 0 | −299,99 | 299,99 | 299,99 |
| 204379 | 1 | Combustíveis | 355,64 | 0 | −355,64 | 355,64 | 355,64 |
| 204379 | 1 | Passagem aérea | 1.469,95 | 0 | 1.469,95 | 1.469,95 | 1.469,95 |
| 204379 | 1 | Passagem aérea | 1.479,20 | 0 | 1.479,20 | 1.479,20 | 1.479,20 |
| 220714 | 1 | Passagem aérea | −496,05 | 0 | −496,05 | −496,05 | −496,05 |
| 220714 | 1 | Locação de veículos | 6.000,00 | 0 | −6.000,00 | 6.000,00 | 6.000,00 |
| 220714 | 1 | Combustíveis | 200,00 | 0 | −200,00 | 200,00 | 200,00 |
| 220714 | 1 | Combustíveis | 600,00 | 0 | −600,00 | 600,00 | 600,00 |
| 220714 | 1 | Combustíveis | 200,00 | 0 | −200,00 | 200,00 | 200,00 |
| 220714 | 1 | Combustíveis | 150,00 | 0 | −150,00 | 150,00 | 150,00 |
| 220714 | 1 | Passagem aérea | 1.944,95 | 0 | 1.944,95 | 1.944,95 | 1.944,95 |
| 220714 | 1 | Passagem aérea | 1.966,00 | 0 | 1.966,00 | 1.966,00 | 1.966,00 |
| 221328 | 2 | Passagem aérea | −30,95 | 0 | −30,95 | −30,95 | −30,95 |
| 221328 | 1 | Divulgação da atividade | 12.000,00 | 0 | −12.000,00 | 12.000,00 | 12.000,00 |
| 221328 | 1 | Divulgação da atividade | 10.000,00 | 0 | −10.000,00 | 10.000,00 | 10.000,00 |
| 221328 | 1 | Locação de veículos | 5.600,00 | 0 | −5.600,00 | 5.600,00 | 5.600,00 |
| 221328 | 1 | Locação de veículos | 2.500,00 | 0 | −2.500,00 | 2.500,00 | 2.500,00 |
| 221328 | 1 | Manutenção de escritório | 5.500,00 | 0 | −5.500,00 | 5.500,00 | 5.500,00 |
| 221328 | 1 | Passagem aérea | 538,16 | 0 | 538,16 | 538,16 | 538,16 |
| 221328 | 2 | Passagem aérea | 1.912,52 | 0 | 1.912,52 | 1.912,52 | 1.912,52 |

## Cobertura do arquivo oficial

O arquivo anual (versão baixada em 05/12/2026) está **incompleto em passagens aéreas SIGEPA a partir de agosto de 2025**. A API traz esses bilhetes; o arquivo, não.

Quantidade de lançamentos "PASSAGEM AÉREA - SIGEPA" no arquivo, somando todos os deputados (origem: arquivo):

| Mês | Jan | Fev | Mar | Abr | Mai | Jun | Jul | Ago | Set | Out | Nov | Dez |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Lançamentos | 3.125 | 6.007 | 5.428 | 6.704 | 5.751 | 4.611 | 5.460 | 13 | 4 | 9 | 5 | 2 |

### Duas versões do arquivo (05/12 e 06/12/2026)

| | Versão de 05/12 | Versão de 06/12 |
|---|---|---|
| `Last-Modified` no servidor | Sat, 05 Dec 2026 06:36:40 GMT | Sun, 06 Dec 2026 06:42:58 GMT |
| Baixada em (UTC) | 2026-12-05 19:33:13 | 2026-12-06 12:46:36 |
| SHA-256 do zip | `39d638c29ea7c31b91d068cdc4042cc79995d7f6491ba2776227f814fa4fa60e` | `f8665d118fe31fb816506913e17d96e396d5081ec8818fe960161f0569b2d08d` |
| Tamanho do zip / do CSV | 6.933.655 / 75.180.604 bytes | 6.933.655 / 75.180.604 bytes |
| Data interna do CSV | 2026-12-05 03:36 | 2026-12-06 03:42 |
| "PASSAGEM AÉREA - SIGEPA" por mês, jan a dez (todos os deputados) | 3.125, 6.007, 5.428, 6.704, 5.751, 4.611, 5.460, 13, 4, 9, 5, 2 | 3.125, 6.007, 5.428, 6.704, 5.751, 4.611, 5.460, 13, 4, 9, 5, 2 |
| Deputado 204379: lançamentos / soma do `vlrLiquido` | 393 / R$ 486.603,48 | 393 / R$ 486.603,48 |

Resultado da verificação de 06/12 (origem: arquivo novo, lido linha a linha):

- **A contagem mensal de SIGEPA ainda cai a partir de agosto**, com os mesmos números da versão de 05/12 (13, 4, 9, 5 e 2 lançamentos em ago a dez, contra 3.125 a 6.704 por mês de janeiro a julho).
- **O 204379 continua sem SIGEPA depois de julho**: 12, 10, 13, 16, 13, 6 e 8 lançamentos de janeiro a julho e nenhum de agosto a dezembro. Há uma passagem aérea de outro subtipo, "PASSAGEM AÉREA - RPA", em setembro (R$ 3.780,92, bilhete 9572249137629).
- **Na API, o 204379 tem 55 passagens SIGEPA de agosto a dezembro** (soma pela regra B: R$ 82.847,44), consulta de 2026-12-06 às 12:53 UTC: 448 lançamentos e R$ 569.451,02. A diferença para o arquivo novo é R$ 569.451,02 − R$ 486.603,48 = R$ 82.847,54, a mesma da versão de 05/12.

Limite desta comparação: o CSV de 05/12 não foi guardado, só o SHA-256 e as contagens acima. As duas versões têm o mesmo tamanho e as mesmas contagens verificadas, mas o hash mudou, então há bytes diferentes que não foram localizados.

### Deputado 204379: total de 2025, API × arquivo

| Fonte | Lançamentos | Total |
|---|---|---|
| API, regra B | 448 | R$ 569.451,02 |
| Arquivo, `vlrLiquido` | 393 | R$ 486.603,48 |
| **Diferença** | | **R$ 82.847,54** |

Como a diferença se decompõe (contas feitas em centavos inteiros):

1. **55 passagens SIGEPA que estão só na API.** Distribuição por mês: ago 15, set 12, out 5, nov 11 e dez 12. Soma pela regra B: **R$ 82.847,44**.
2. **Arredondamento em 5 notas de Divulgação** (meses 2, 3, 4, 6 e 7). São os mesmos documentos nas duas fontes; a API registra R$ 16.142,92 e o arquivo R$ 16.142,90. Diferença de R$ 0,02 por nota, **R$ 0,10** no total.
3. **(1) + (2) = R$ 82.847,54**, igual à diferença. Resíduo: R$ 0,00.

Outras verificações:

- Todo lançamento do arquivo tem correspondente na API.
- Os 388 lançamentos casados têm o mesmo valor pela regra B e no arquivo.

Por isso, a referência de total do painel para o 204379 em 2025 é **R$ 569.451,02**, calculado pela API com a regra B. O arquivo anual serve para validar a regra lançamento a lançamento, mas não serve como referência de total enquanto não tiver as passagens de agosto a dezembro.

## Despesas de anos anteriores: filtro por legislatura

Verificação feita em 05/12/2026, com coleta às 22:22:12 UTC.

### Descoberta

O endpoint `/deputados/{id}/despesas` filtra pela **legislatura**. Sem o parâmetro `idLegislatura`, ele devolve só a legislatura atual, a 57ª.

As consequências encontradas:

- Os rankings de 2019 a 2022 foram gerados sem `idLegislatura` e saíram com todos os deputados zerados. Ficaram publicados por alguns minutos e foram retirados da branch `dados-ranking`.
- Em 2023, o ranking perdia janeiro e quem não exerce mais mandato.

Datas das legislaturas, segundo a API (`/legislaturas/{id}`):

| Legislatura | Início | Fim |
|---|---|---|
| 55ª | 2015-02-01 | 2019-01-31 |
| 56ª | 2019-02-01 | 2023-01-31 |
| 57ª | 2023-02-01 | 2027-01-31 |

### Verificação da virada de legislatura (janeiro)

Dois deputados que exerceram mandato nas legislaturas 55, 56 e 57. A tabela mostra quantos lançamentos a API devolveu em cada consulta:

| Deputado (id) | Mês | `idLegislatura`=55 | =56 | =57 | sem o parâmetro |
|---|---|---|---|---|---|
| 160508 | jan/2019 | 35 | 0 | — | 0 |
| 160508 | fev/2019 | 0 | 74 | — | 0 |
| 160508 | jan/2023 | — | 28 | 0 | 0 |
| 160508 | fev/2023 | — | 0 | 2 | 2 |
| 136811 | jan/2019 | 35 | 0 | — | 0 |
| 136811 | fev/2019 | 0 | 92 | — | 0 |
| 136811 | jan/2023 | — | 31 | 0 | 0 |
| 136811 | fev/2023 | — | 0 | 43 | 43 |

No ano inteiro, nenhum lançamento apareceu em duas legislaturas ao mesmo tempo:

- **2019:** a 55ª trouxe só janeiro e a 56ª, de fevereiro a dezembro. O deputado 160508 teve 35 + 819 lançamentos, e o 136811, 35 + 1.184.
- **2023:** a 56ª trouxe só janeiro e a 57ª, o restante. O 160508 teve 28 + 7, e o 136811, 31 + 847.

### Regra adotada

| Ano | Legislaturas consultadas |
|---|---|
| 2019 | 55 (janeiro) e 56 |
| 2020–2022 | 56 |
| 2023 | 56 (janeiro) e 57 |
| 2024–2026 | 57 |

Como a regra é aplicada:

- **Despesas:** as legislaturas do ano são somadas sem duplicar lançamentos. Vale para o perfil, a Cota Parlamentar e o ranking.
- **Deputados do ranking:** entram todos os que exerceram mandato nas legislaturas do ano, incluindo suplentes (`/deputados?idLegislatura=N`). São ranqueados os que tiveram despesa maior que zero.
- **Travas na geração do ranking:**
  - a geração falha se a soma do ano for zero;
  - num ano já encerrado, falha também se menos de 400 deputados tiverem despesa maior que zero.

### Efeito em 2023 (API, mesma data)

| | Antes (só 57ª, deputados atuais) | Depois (56ª e 57ª, todos com mandato no ano) |
|---|---|---|
| Deputados analisados | 513 | 929 |
| Com despesa no ano | 487 | 785 |
| Lançamentos | 199.187 | 231.820 |
| Soma do ano | R$ 209.187.082,90 | R$ 247.227.810,79 |

A diferença, de R$ 38.040.727,89, se divide em duas partes:

- R$ 29.077.463,29 de 291 deputados que estavam fora do ranking antigo, por terem deixado o mandato;
- R$ 8.963.264,60 de janeiro dos deputados que já estavam no ranking.

O total de nenhum deputado diminuiu.

## Parâmetros da coleta

Todos os dados abaixo são públicos (dados abertos da Câmara). Os horários estão em UTC.

**API de Dados Abertos**

- **Endpoint:** `GET https://dadosabertos.camara.leg.br/api/v2/deputados/{id}/despesas?ano=2025&itens=100&pagina={n}`, com o cabeçalho `Accept: application/json`.
- **Paginação:** segue o link `next` até ele não vir mais. Para os 3 deputados, foram 14 páginas no total.
- **Deputados:** 204379, 220714 e 221328.
- **Coleta registrada para os exemplos:** 2026-12-05, de 20:26:59 a 20:27:02 UTC.
  - Os números das seções anteriores vêm de coletas no mesmo endpoint no mesmo dia.
  - O agrupamento dos lançamentos que estão só na API foi refeito às 20:27:09 UTC, com o mesmo resultado: 90 passagens SIGEPA.

**Arquivo anual da cota parlamentar**

- **Endereço:** `https://www.camara.leg.br/cotas/Ano-2025.csv.zip`
- **Download:** em 2026-12-05 às 19:33:13 UTC; 6.933.655 bytes.
- **SHA-256:** `39d638c29ea7c31b91d068cdc4042cc79995d7f6491ba2776227f814fa4fa60e`
- **Conteúdo:** um único arquivo, `Ano-2025.csv` (75.180.604 bytes), com data interna de 2026-12-05 03:36.
- **Versão no servidor:** o `Last-Modified` era `Sat, 05 Dec 2026 06:36:40 GMT`. Conferido de novo às 20:26:46 UTC, o servidor tinha o mesmo `Last-Modified` e o mesmo tamanho.
- **Campos usados:** `ideCadastro` (id do deputado na API), `ideDocumento` (`codDocumento` na API), `txtNumero` (`numDocumento` na API), `vlrDocumento`, `vlrGlosa`, `vlrLiquido` e `numMes`.

## Exemplos

Valores em R$. "API" é a resposta do endpoint acima; "Arquivo" é a linha de `Ano-2025.csv` com o mesmo `ideDocumento`.

### 1. `valorLiquido` com sinal invertido na API

| Deputado (id) | Mês | Tipo | codDocumento | Nº documento | API: documento / glosa / líquido | Arquivo: documento / glosa / líquido |
|---|---|---|---|---|---|---|
| 204379 | 1 | Manutenção de escritório | 7857154 | 1881 | 750,00 / 0,00 / **−750,00** | 750,00 / 0,00 / 750,00 |
| 220714 | 1 | Locação de veículos | 7854551 | 1251 | 6.000,00 / 0,00 / **−6.000,00** | 6.000,00 / 0,00 / 6.000,00 |
| 221328 | 1 | Divulgação da atividade | 7858189 | 21 | 12.000,00 / 0,00 / **−12.000,00** | 12.000,00 / 0,00 / 12.000,00 |

### 2. Glosa ausente, com o líquido já descontado

Em toda a amostra (1.131 lançamentos casados) houve **um único** caso:

| Deputado (id) | Mês | Tipo | codDocumento | Nº documento | API: documento / glosa / líquido | Arquivo: documento / glosa / líquido |
|---|---|---|---|---|---|---|
| 221328 | 12 | Manutenção de escritório | 8035392 | 12/2025 | 3.548,49 / 0,00 / −3.309,04 | 3.548,49 / 0,00 / 3.309,04 |

### 3. Passagens aéreas SIGEPA (ago–dez/2025) que estão na API e não no arquivo

São 90 lançamentos nos 3 deputados: 55 do 204379, 14 do 220714 e 21 do 221328. Três exemplos:

| Deputado (id) | Mês | codDocumento | Nº documento (bilhete) | API: documento / glosa / líquido | Arquivo |
|---|---|---|---|---|---|
| 204379 | 8 | CBA099CB-FAC9-484E-9F2A-818148825E20 | 9572247966461 | 2.790,00 / 0,00 / 2.790,00 | ausente |
| 204379 | 8 | 05B58B90-74CB-456F-99B4-28A53B62D122 | 9572245671366 | 2.599,01 / 0,00 / 2.599,01 | ausente |
| 204379 | 8 | 81786F28-647B-40D2-9657-F69DD0F83ECD | 9572247966461 | 108,00 / 0,00 / 108,00 | ausente |

O bilhete 9572247966461 aparece em dois lançamentos da API, com documentos diferentes. Nenhum dos dois está no arquivo; o número do bilhete não aparece nenhuma vez em `Ano-2025.csv`.

### 4. Mesmo documento com valor diferente nas duas fontes (R$ 0,02)

Foram 5 notas, todas do deputado 204379 (meses 2, 3, 4, 6 e 7). Três exemplos:

| Deputado (id) | Mês | Tipo | codDocumento | Nº documento | API: documento / glosa / líquido | Arquivo: documento / glosa / líquido |
|---|---|---|---|---|---|---|
| 204379 | 2 | Divulgação da atividade | 7895759 | 39 | 16.142,92 / 0,00 / −16.142,92 | 16.142,90 / 0,00 / 16.142,90 |
| 204379 | 3 | Divulgação da atividade | 7920092 | 45 | 16.142,92 / 0,00 / −16.142,92 | 16.142,90 / 0,00 / 16.142,90 |
| 204379 | 4 | Divulgação da atividade | 7941918 | 51 | 16.142,92 / 0,00 / −16.142,92 | 16.142,90 / 0,00 / 16.142,90 |

## Divergências documento − glosa acima de R$ 1,00

Verificação feita em 06/12/2026, só leitura (nenhum cálculo do painel foi alterado). Script: [scripts/portfolio/divergencias-doc-glosa.ts](../scripts/portfolio/divergencias-doc-glosa.ts).

### O que foi medido

Para cada lançamento, compara o valor que o painel usa (`valorDespesa`, regra B) com `valorDocumento − valorGlosa`. É a mesma conferência que o servidor registra em log; uma divergência é uma diferença maior que R$ 1,00. Divergência não é erro de soma: mostra onde o `valorLiquido` da API não é igual a documento − glosa.

- **Origem:** API de Dados Abertos (`/deputados?idLegislatura=N` e `/deputados/{id}/despesas?ano=A&idLegislatura=N`, todas as páginas), com a regra de legislaturas desta página; todos os deputados que exerceram mandato em cada ano.
- **Coleta:** 2026-12-06 entre 12:19 e 12:46 UTC (2025 às 12:19, 2019 às 12:29, 2020 às 12:32, 2021 às 12:35, 2022 às 12:37, 2023 às 12:40, 2024 às 12:43 e 2026 às 12:46). Nenhuma falha de coleta em nenhum ano.
- **2026** é parcial: o ano ainda não terminou na data da coleta.

### Quantidade por tipo de despesa e por ano

| Tipo de despesa | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Telefonia | 338 | 103 | 112 | 50 | 55 | 28 | 17 | 13 | 716 |
| Manutenção de escritório de apoio à atividade parlamentar | 72 | 59 | 91 | 70 | 40 | 39 | 49 | 15 | 435 |
| Divulgação da atividade parlamentar | 30 | 40 | 36 | 24 | 59 | 66 | 53 | 8 | 316 |
| Combustíveis e lubrificantes | 27 | 51 | 16 | 30 | 35 | 25 | 21 | 16 | 221 |
| Locação ou fretamento de veículos automotores | 27 | 13 | 25 | 27 | 32 | 47 | 43 | 5 | 219 |
| Fornecimento de alimentação do parlamentar | 122 | 20 | 5 | 11 | 8 | 7 | 5 | 4 | 182 |
| Serviço de táxi, pedágio e estacionamento | 78 | 2 | 6 | 16 | 31 | 13 | 19 | 5 | 170 |
| Consultorias, pesquisas e trabalhos técnicos | 7 | 7 | 28 | 12 | 2 | 0 | 0 | 0 | 56 |
| Hospedagem,exceto do parlamentar no distrito federal | 14 | 2 | 4 | 3 | 14 | 3 | 10 | 5 | 55 |
| Passagem aérea - reembolso | 2 | 0 | 3 | 0 | 9 | 3 | 2 | 0 | 19 |
| Locação ou fretamento de aeronaves | 2 | 0 | 0 | 1 | 1 | 1 | 0 | 3 | 8 |
| Serviço de segurança prestado por empresa especializada | 3 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | 7 |
| Assinatura de publicações | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |
| Passagens terrestres, marítimas ou fluviais | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 2 |
| Serviços postais | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| Locação ou fretamento de embarcações | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| Participação em curso, palestra ou evento similar | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 1 |
| **Divergentes** | 727 | 298 | 327 | 246 | 287 | 233 | 220 | 75 | **2.413** |
| **Lançamentos no ano** | 289.018 | 166.804 | 218.014 | 208.932 | 231.869 | 232.041 | 235.726 | 174.950 | **1.757.354** |
| Deputados analisados | 949 | 613 | 613 | 613 | 929 | 648 | 648 | 648 | |

No total, 2.413 de 1.757.354 lançamentos (0,14%).

### O que está por trás das divergências (2025, conferido no arquivo oficial)

As 220 divergências de 2025 foram casadas com o arquivo anual `Ano-2025.csv` pelo `ideDocumento` (o `codDocumento` da API). As 220 têm linha no arquivo. A comparação é entre o valor do painel e o `vlrLiquido` de alguma linha do arquivo para o mesmo documento (tolerância de R$ 0,03).

| Grupo (2025) | Lançamentos | Painel igual ao arquivo | O que acontece |
|---|---|---|---|
| Glosa zero e líquido menor que o documento | 159 | 154 (mais 5 com diferença de R$ 0,03 a R$ 0,05, arredondamento do arquivo) | A API e o arquivo trazem o líquido já descontado, sem registrar glosa. O painel usa o líquido |
| Segunda linha do mesmo documento com líquido zero | 51 | 51 | A API e o arquivo repetem o documento numa 2ª linha com `valorLiquido` 0. O painel soma 0 nessa linha, como o arquivo |
| Glosa maior que zero e líquido diferente de documento − glosa | 10 | 9 | O líquido registrado não é documento − glosa |

Um lançamento de 2025 **não** bate com o arquivo: deputado 98057, mês 1, documento 7877201 (locação de veículos). A API traz documento 6.805,82, glosa 528,49 e líquido 528,49; o arquivo traz documento 6.805,82, glosa 528,49 e líquido 5.748,84. Nenhum dos dois líquidos é documento − glosa (6.277,33). Diferença entre o painel e o arquivo: R$ 5.220,35.

O grupo "líquido zero" aparece em todos os anos (divergências com `valorLiquido` zero: 2019: 291, 2020: 138, 2021: 61, 2022: 45, 2023: 101, 2024: 63, 2025: 51, 2026: 33). Só 2025 foi casado com o arquivo; nos outros anos a causa não foi conferida.

O arquivo baixado hoje é outra versão da que está em "Parâmetros da coleta": `Last-Modified` de 06/12/2026 06:42:58 GMT, baixado às 12:46 UTC, SHA-256 `f8665d118fe31fb816506913e17d96e396d5081ec8818fe960161f0569b2d08d`.

### Três exemplos completos (2025)

Valores em R$. "API" é a resposta de `/deputados/{id}/despesas?ano=2025`, coletada em 2026-12-06 às 12:47 UTC; "Arquivo" é a linha de `Ano-2025.csv` com o mesmo `ideDocumento`.

| Grupo | Deputado (id) | Mês | Tipo | codDocumento | Nº documento | API: documento / glosa / líquido | Arquivo: documento / glosa / líquido | Painel | Documento − glosa |
|---|---|---|---|---|---|---|---|---|---|
| Glosa zero, líquido menor | 121948 | 12 | Manutenção de escritório | 8039770 | S/N | 5.000,00 / 0,00 / −3.692,33 | 5.000,00 / 0,00 / 3.692,33 | 3.692,33 | 5.000,00 |
| Glosa maior que zero | 204376 | 8 | Divulgação da atividade | 7978679 | 143 | 6.500,00 / 1.467,64 / −4.419,00 | 6.500,00 / 1.467,64 / 4.419,00 | 4.419,00 | 5.032,36 |
| 2ª linha com líquido zero | 178835 | 8 | Locação de veículos | 7976889 | 25985 | 4.900,00 / 0,00 / 0,00 (2ª linha; a 1ª vem com −4.900,00) | 4.900,00 / 0,00 / 0,00 (2ª linha; a 1ª vem com 4.900,00) | 0,00 (a 1ª linha dá 4.900,00) | 4.900,00 |

No terceiro exemplo, a API e o arquivo têm duas linhas com o mesmo documento: a soma do painel (4.900,00 + 0,00) é igual à do arquivo.

## Regra adotada: B, com salvaguarda

Implementada em `valorDespesa` ([src/lib/despesas.ts](../src/lib/despesas.ts)):

- Se `valorLiquido < 0` e `valorDocumento > 0`, usa `|valorLiquido|`.
- Créditos legítimos, como crédito de passagem aérea, em que o próprio documento é negativo, continuam negativos.
- Se a API voltar a enviar o sinal correto, a regra deixa de agir sozinha, sem mudança de código.
- **Conferência contínua:** a cada carga de despesas, o servidor também calcula `documento − glosa` e registra em log quantos lançamentos divergem mais de R$ 1,00. Essa conferência não aparece na tela.
- **Na tela:** as tabelas de despesas e o ranking informam que o sinal do `valorLiquido` é corrigido.

Os testes ficam em [src/lib/despesas.test.ts](../src/lib/despesas.test.ts). Cobrem o sinal invertido, o crédito legítimo, o valor já positivo e a glosa ausente (3.548,49 / 3.309,04).

## Relato à Câmara

Em 06/12/2026 as duas inconsistências desta página foram reportadas à Câmara dos Deputados na issue [CamaraDosDeputados/dados-abertos#386](https://github.com/CamaraDosDeputados/dados-abertos/issues/386), "Despesas CEAP: sinal invertido em valorLiquido na API e lacuna de passagens SIGEPA no arquivo Ano-2025":

- o sinal invertido de `valorLiquido` na API (seção "Resultado");
- a ausência, no arquivo anual de 2025, das passagens aéreas SIGEPA a partir de agosto (seção "Cobertura do arquivo oficial").

Situação em 06/12/2026: issue aberta, sem resposta registrada aqui. Se a Câmara corrigir a API ou o arquivo, esta página e a regra B (salvaguarda em `valorDespesa`) devem ser revistas.
