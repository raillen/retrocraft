# ADR-01 — Grafo morfológico tipado com árvore de transformação

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** uma família nova não couber nas conexões declaradas ou se a validação de topologia exigir liberdade total.

## Contexto

Humanoides, criaturas com quatro braços e morfologias não humanas não podem depender de campos fixos de cabeça, braços e pernas. Um grafo totalmente livre apenas transfere a validação de topologia para o runtime.

## Decisão

Representar a anatomia como grafo de nós tipados, com conexões tipadas entre nós, e derivar dele a árvore de transformação usada por geometria, rig, roupa e locomoção. Rejeitar grafo totalmente livre até existir validação de topologia.

## Consequências

- Famílias novas entram como dados e restrições, não como código novo.
- Rig e vestuário passam a depender de contratos, não de ordem de montagem.
- Exige validador de topologia, identificadores estáveis e diagnóstico de conexão inválida.

## Reversão

Novas famílias e restrições podem ampliar a gramática sem trocar a representação.
