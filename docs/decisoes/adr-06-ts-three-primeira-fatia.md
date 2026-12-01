# ADR-06 — TypeScript e Three.js na primeira fatia; WASM sob profiling

- **Status:** provisória (P)
- **Extraída de:** [Cobertura e decisões](../15-coverage.md) e [Arquitetura](../10-architecture.md) em 01/12/2026
- **Revisar se:** o profiling mostrar gargalo que justifique núcleo em WASM, ou se o renderer adapter não sobreviver à comparação de backends.

## Contexto

TypeScript e Three.js são a experiência existente e permitem uma fatia vertical exportável antes de qualquer reescrita. WebGL2 é o baseline; WebGPU precisa de validação própria.

## Decisão

Manter núcleo TypeScript independente do renderer, Three.js no primeiro viewport e WebGL2 como baseline. Tratar WebGPU e WASM como decisões condicionadas a medição no mesmo caso, não como stack definitiva.

## Consequências

- A primeira fatia vertical pode ser entregue sem trocar de linguagem.
- Shader custom e editor exigem trabalho que a engine não entrega pronta.
- GLSL não migra automaticamente para WGSL/TSL; o adapter de renderer é obrigatório.

## Reversão

Uma ADR nova de stack substitui esta apenas com benchmark do mesmo caso e evidência de profiling.
