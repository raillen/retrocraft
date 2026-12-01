# ADR-02 — Topologia paramétrica como caminho principal, SDF como auxiliar

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** a união local falhar repetidamente ou produzir malha não-manifold.

## Contexto

Campos implícitos simplificam união, fitting e diagnóstico, mas dificultam topologia controlada, UV semântica e exportação previsível.

## Decisão

Gerar a malha por topologia paramétrica (anéis, loops e loft) como caminho principal. Usar campos implícitos como instrumento auxiliar de união, fitting e diagnóstico, nunca como única fonte de geometria.

## Consequências

- A malha permanece controlável em contagem, UV e exportação.
- Operações de união local custam mais implementação.
- Cada resultado auxiliar por SDF precisa ser validado contra a malha real.

## Reversão

Se a união local falhar de forma repetida, migrar o operador específico para campo implícito com malha derivada e registrar a mudança.
