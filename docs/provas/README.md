# Provas numéricas

[Documentação](../README.md) · [Cobertura e lacunas](../15-coverage.md) · [Roadmap](../14-roadmap.md)

Experimentos isolados de CPU que dão evidência **E** a afirmações hoje apenas propostas. Sem dependências externas além do Python 3.

```bash
python3 docs/provas/numeric_proofs.py
```

O comando imprime o resultado e regrava [numeric-results.json](numeric-results.json) ao lado do script. O JSON é saída: não editar à mão.

| Prova | O que verifica | Casos | Limite declarado |
| --- | --- | ---: | --- |
| `affine_proof` | Interpolação afirmada difere da perspectiva; peso w preserva a razão | 2.000 | modelo matemático, não emulação de GPU |
| `quantization_proof` | 16 níveis de diferença cobrem os 32 níveis de 5 bits | 4.096 | quantização de cor apenas |
| `loft_proof` | Loft fechado: incidência de aresta, orientação, Euler, área não nula | 9.310 triângulos | topologia de loft, não qualidade visual |
| `seed_proof` | Streams independentes e estáveis por finalidade | 1.000 | implementação Python; não prova o PRNG final |
| `sphere_fit` | Folga sobre esfera analítica | 1.000 | esfera analítica; sem malha de roupa ou animação |
| `skin_weights` | Normalização com no máximo 4 influências | 1.000 | normalização, não qualidade de deformação |

## Regras

1. Prova nova entra como função no script, com `assert` de invariante e escopo declarado no dicionário de retorno.
2. Toda prova precisa dizer o que **não** cobre. Prova sem limite declarado não vale como evidência.
3. Prova não é benchmark: não registrar tempo, FPS ou memória a partir deste script.
4. Ao mudar um resultado esperado, registrar a razão em [15-coverage](../15-coverage.md) e, se alterar decisão, criar ADR.