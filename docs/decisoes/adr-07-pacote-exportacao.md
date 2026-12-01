# ADR-07 — Pacote de exportação GLB + JSON + atlas + manifest

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) em 01/12/2026
- **Revisar se:** o round-trip em motor externo não preservar aparência, hierarquia ou sockets.

## Contexto

glTF não transporta shader arbitrário nem simulação. A aparência não pode existir apenas dentro do viewport do gerador.

## Decisão

Exportar GLB com geometria, normais, UVs, materiais, hierarquia, pesos e animações; acompanhado de JSON de configuração procedural, atlas de texturas e manifest descrevendo shaders e materiais por engine. Não depender de Blender em nenhuma etapa.

## Consequências

- O resultado pode ser reimportado e validado fora do gerador.
- Efeitos exóticos precisam ser assados ou documentados no manifest.
- Cada versão de formato exige migração declarada.

## Reversão

Formatos adicionais (OBJ, FBX) entram como adaptadores, sem alterar o pacote canônico.
