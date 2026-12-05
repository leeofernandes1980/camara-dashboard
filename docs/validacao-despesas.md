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

## Regra adotada: B, com salvaguarda

Implementada em `valorDespesa` ([src/lib/despesas.ts](../src/lib/despesas.ts)):

- Se `valorLiquido < 0` e `valorDocumento > 0`, usa `|valorLiquido|`.
- Créditos legítimos, como crédito de passagem aérea, em que o próprio documento é negativo, continuam negativos.
- Se a API voltar a enviar o sinal correto, a regra deixa de agir sozinha, sem mudança de código.
- **Conferência contínua:** a cada carga de despesas, o servidor também calcula `documento − glosa` e registra em log quantos lançamentos divergem mais de R$ 1,00. Essa conferência não aparece na tela.
- **Na tela:** as tabelas de despesas e o ranking informam que o sinal do `valorLiquido` é corrigido.

Os testes ficam em [src/lib/despesas.test.ts](../src/lib/despesas.test.ts). Cobrem o sinal invertido, o crédito legítimo, o valor já positivo e a glosa ausente (3.548,49 / 3.309,04).
