# RetroCraft — Especificação Técnica Completa (Normativa)

[Índice da documentação](../README.md) · [Mapa](../00-mapa.md) · [Cobertura e lacunas](../15-coverage.md) · [Referências visuais e técnicas](11-referencias-visuais-e-tecnicas.md)

Este documento consolida os contratos arquiteturais, invariantes de geometria/fitting/colisão e o roadmap normativo de refatorações (**R0–R12+**) do RetroCraft Studio em `src/`. Rótulos de evidência seguem [docs/00-mapa.md](../00-mapa.md): `V` verificado no código/teste, `E` experimento executado, `P` proposta pendente.

## 1. Fronteiras Arquiteturais e Invariantes

- **Núcleo puro e determinístico (`V`):** nenhum uso de `Math.random()` no core; toda aleatoriedade deriva de `seed` via PRNG isolado (`src/domain/prng.ts`).
- **Separação renderer vs. domínio (`V`):** `domain`, `morphology`, `geometry`, `collision`, `rigging`, `animation`, `textures`, `validation` e `pipeline` operam sem dependência de Three.js ou DOM.
- **Orçamento de triângulos e topologia (`V`):** três categorias de modelagem (`ps1-authentic`, `n64-dreamcast`, `retro-hd`) verificadas no validador.
- **Shader retrô independente (`V`):** todas as camadas de shader PS1 (vertex snap, UV afim, quantização 15-bit, dithering Bayer 4×4, filtro nearest, flat shading, neblina) são alternáveis sem alterar a malha (ADR-03).

## 2. Roadmap de Refatorações e Estado de Implementação

| ID | Contrato normativo | Prioridade | Estado | Evidência |
| --- | --- | --- | --- | --- |
| **R0** | Reconciliação documental entre corpus, especificação normativa e aplicação `src/` | P0 | Implementado | `V` — `scripts/verificar-docs.py` |
| **R1** | Validador headless de colisão em repouso e poses (`rest`, `walk`, `run`, `jump`) via LBS em CPU + cápsulas posadas | P0 | Implementado | `V` — `src/collision/poseCollision.ts`, `src/validation/validator.ts`, `src/core.test.ts` |
| **R2** | `AnatomicalSurface` como fonte única de verdade para seções de torso, pescoço, pelve e abdômen entre morfologia, corpo e vestuário | P0 | Implementado | `V` — `src/morphology/anatomicalSurface.ts` |
| **R3** | Sockets parenteados diretamente aos ossos (`boneId`, offset local `socket.position - bone.head`) no viewport, manifesto e exportação GLB | P0 | Implementado | `V` — `src/morphology/graph.ts`, `src/adapters/three/characterSceneBuilder.ts`, `src/export/exporters.ts` |
| **R4** | Regras de cobertura craniana (elmos fechados bloqueando acessórios faciais/cabelo; chapéus contendo volume capilar) | P0 | Implementado | `V` — `src/domain/headgearRules.ts`, `src/geometry/hair.ts` |
| **R5** | Ossos auxiliares de drapeamento para saias, kilts, vestidos, mantos e casacos (`garment_skirt/{front,back,left,right}`) | P0 | Implementado | `V` — `src/morphology/graph.ts`, `src/animation/locomotion.ts`, `src/geometry/garments.ts` |
| **R6** | Rigging e animação secundária para asas dorsais (`garment_wings/wing_l`, `wing_r`) em respiração, corrida e salto | P1 | Implementado | `V` — `src/morphology/graph.ts`, `src/geometry/garments.ts`, `src/animation/locomotion.ts` |
| **R7** | Composição corporal independente (`musculature`, `adiposeVolume`, `abdomenProjection`) com 8 presets de Muito Magro a Muito Corpulento e ajuste automático de roupas e fivela de cinto | P0 | Implementado | `V` — `src/morphology/anatomicalSurface.ts`, `src/geometry/garments.ts`, `src/ui/tabs/AnatomyTab.tsx` |
| **R8** | Personalização inline por peça (cor principal, secundária, detalhe, 27 estampas, escala) com repintura isolada do atlas UV | P0 | Implementado | `V` — `src/ui/components/ItemStyleControls.tsx`, `src/textures/atlas.ts` |
| **R9** | Cache LRU incremental em `buildCharacter` + sincronização GPU em 3 níveis (shader-only, atlas-only sem rebuild de malha/mixer, estrutural) | P0/P1 | Implementado | `V` — `src/pipeline/buildCharacter.ts`, `src/adapters/three/StudioViewport.ts` |
| **R10** | Overlays diagnósticos animados no viewport: wireframe com skinning em tempo real + inspetor de cápsulas de colisão parenteadas aos ossos | P1 | Implementado | `V` — `src/adapters/three/characterSceneBuilder.ts`, `src/ui/StudioApp.tsx` |
| **R11** | Exportação GLB portável com preservação de vertex colors (AO), modo `PBR Padrão` ou `Unlit Retrô` (`KHR_materials_unlit`), metadados `extras.retrocraft` e verificação binária automatizada | P1 | Implementado | `V` — `src/export/exporters.ts`, `src/ui/dialogs/ExportDialog.tsx` |
| **R12** | Validação profunda de receitas JSON importadas (teto de 2 MiB, bloqueio de prototype pollution, rejeição de `NaN`/`Infinity`, limite de 128 nós, detecção de órfãos e ciclos no grafo) | P0 | Implementado | `V` — `src/domain/recipeValidation.ts` |
| **R13** | Planos corporais não-bípedes (`centaur`, `arachnid`, `serpentine`), chassi/membros procedurais, vestuário adaptado sem clipping, 3 arquétipos dedicados e locomoção adaptada (trote/galope quadrúpede, marcha tetrápode aracnídea e onda lateral serpentina) | P1 | Implementado | `V` — `src/morphology/graph.ts`, `src/geometry/body.ts`, `src/geometry/garments.ts`, `src/animation/locomotion.ts`, `src/core.test.ts` |

## 3. Contratos Abertos (Próximas Ondas — `P`)

- **R13b (`P`):** Solver analítico de IK de contato com o solo (`FABRIK` / 2-bone IK) para travamento exato de pés/cascos/tarsos em terreno irregular.
- **R14 (`P`):** Validação externa automatizada de `.glb` com Khronos `glTF-Validator` e teste de importação round-trip em Godot 4 / Unity.
- **R15 (`P`):** Geração de LODs geométricos exportáveis e automação de rebuild de `docs/index.html`.
