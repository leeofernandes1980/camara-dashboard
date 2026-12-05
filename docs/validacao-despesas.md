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
  - Os 95 restantes não têm par único no arquivo e ficaram fora da estatística.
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

## Regra adotada: B, com salvaguarda

Implementada em `valorDespesa` ([src/lib/despesas.ts](../src/lib/despesas.ts)):

- Se `valorLiquido < 0` e `valorDocumento > 0`, usa `|valorLiquido|`.
- Créditos legítimos, como crédito de passagem aérea, em que o próprio documento é negativo, continuam negativos.
- Se a API voltar a enviar o sinal correto, a regra deixa de agir sozinha, sem mudança de código.
- **Conferência contínua:** a cada carga de despesas, o servidor também calcula `documento − glosa` e registra em log quantos lançamentos divergem mais de R$ 1,00. Essa conferência não aparece na tela.
- **Na tela:** as tabelas de despesas e o ranking informam que o sinal do `valorLiquido` é corrigido.

Os testes ficam em [src/lib/despesas.test.ts](../src/lib/despesas.test.ts). Cobrem o sinal invertido, o crédito legítimo, o valor já positivo e a glosa ausente (3.548,49 / 3.309,04).
