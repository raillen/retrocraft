# Corpus de pesquisa

[Documentação](../README.md) · [Mapa](../00-mapa.md) · [Cobertura e lacunas](../15-coverage.md)

Material de origem e consolidações que alimentaram os capítulos. Serve como evidência e histórico: **o capítulo é a síntese canônica; este corpus não é reescrito**.

| Arquivo | Tipo | Uso |
| --- | --- | --- |
| [requisitos-originais.md](requisitos-originais.md) | fonte primária | Pedido original do autor, preservado sem edição. Em caso de dúvida de escopo, vale este texto. |
| [deep-research-report.md](deep-research-report.md) | pesquisa externa | Levantamento amplo usado como insumo, não auditado linha a linha. |
| [pesquisa-personagens-retro-v1.0.md](pesquisa-personagens-retro-v1.0.md) | derivado | Relatório completo v1.0; versão longa da síntese. |
| [pesquisa-personagens-retro-v1.0.html](pesquisa-personagens-retro-v1.0.html) | derivado | Publicação HTML do relatório v1.0. |
| [pesquisa-completa.md](pesquisa-completa.md) | derivado | Consolidação dos capítulos em arquivo único. |
| [PDF](Pesquisa%20t%C3%A9cnica%20aprofundada%20%E2%80%94%20gerador%20procedural%20e%20modular%20de%20personagens%20e%20criaturas%203D%20com%20est%C3%A9ti.pdf) · [DOCX](Pesquisa%20t%C3%A9cnica%20aprofundada%20%E2%80%94%20gerador%20procedural%20e%20modular%20de%20personagens%20e%20criaturas%203D%20com%20est%C3%A9ti.docx) | entrega | Exportação do relatório para leitura fora do repositório. |

## Regras

1. **Fonte primária não muda.** `requisitos-originais.md` é o texto do autor; corrigi-lo apaga a referência de escopo.
2. **Derivado não vence a síntese.** Se o relatório v1.0 divergir de um capítulo, o capítulo 00–16 prevalece e a divergência é registrada em [15-coverage](../15-coverage.md).
3. **Correção factual leva nota datada**, com o que mudou e por quê. Não reescrever em silêncio.
4. **Link relativo aponta para `../`** quando o alvo está fora desta pasta. Na reorganização de 01/12/2026 os links de imagem do relatório v1.0 passaram a apontar para a raiz de `docs/` e o comando das provas passou a citar `docs/provas/`.

## Imagens ausentes no pacote

Estas referências existiam antes da reorganização e continuam sem arquivo no repositório. Não são links novos e não devem ser "consertados" apontando para outra imagem:

| Referência | Onde aparece |
| --- | --- |
| `pipeline-junction.svg` | relatório v1.0, seção de conexões de quatro braços |
| `assets/character-lab-sheet.png` | relatório v1.0, prévias do laboratório |
| `assets/profile-comparison.png` | relatório v1.0, comparação de perfis |
| `assets/junction-reference.png` | relatório v1.0, malha de referência |

Gerar ou recuperar essas imagens é tarefa separada; até lá, [provas](../provas/numeric_proofs.py) é a evidência executada disponível.
