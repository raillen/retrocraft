# ADR-04 — LBS como baseline exportável, DQS opcional

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** o round-trip em motor externo não reproduzir a deformação vista no viewport.

## Contexto

glTF transporta skinning linear. Técnicas alternativas melhoram deformação, mas precisam sobreviver à exportação.

## Decisão

Usar *linear blend skinning* como baseline exportável. Oferecer *dual quaternion skinning* como opção avaliada por pose e por round-trip.

## Consequências

- O resultado exportado é compatível com motores convencionais.
- Torções e compressões exigem medição por pose, não impressão visual.
- DQS precisa de perfil separado e validação própria.

## Reversão

Promover DQS a padrão apenas se ganhar em deformação medida sem perder compatibilidade de exportação.
