# ADR-03 — Pipeline visual independente do efeito retrô

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** as capturas de referência mostrarem que a estética depende do efeito de ordenação e não da modelagem.

## Contexto

O gate crítico da pesquisa é uma silhueta convincente sem nenhum efeito retrô ativado. Efeitos de renderização não podem esconder defeito de geometria, anatomia ou textura.

## Decisão

Manter silhueta, proporção e atlas independentes do pipeline histórico. Tratar *ordering table*, vertex snapping, *affine* e quantização como camadas opcionais e configuráveis, isoladas por efeito.

## Consequências

- A qualidade da modelagem pode ser avaliada sem shader.
- A matriz de teste dobra: cada perfil precisa ser validado com e sem efeito.
- Cada efeito precisa ser configurável de forma independente.

## Reversão

Revisar com capturas reais de jogos da época; ajustar apenas o que for acessório, preservando o núcleo independente.
