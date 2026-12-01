# ADR-05 — Fitting estático e rig de roupa antes de XPBD

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** o clipping medido em roupa longa durante animação não cair dentro da tolerância.

## Contexto

Simulação física de tecido custa, pode exigir *bake* e não é transportada por glTF. Correção feita apenas em shader não chega à pose exportada.

## Decisão

Resolver roupa justa com fitting estático e pesos transferidos do corpo. Usar rig auxiliar nas partes soltas (barras, saias, caudas). Introduzir XPBD apenas para roupa longa, com orçamento e restrições declaradas.

## Consequências

- O resultado é determinístico e exportável.
- Parte do movimento de tecido fica limitada ou precisa ser assada.
- Cada etapa exige validação de penetração contra a malha deformada real.

## Reversão

Adotar XPBD no caso específico, mantendo o rig de roupa como alternativa exportável.
