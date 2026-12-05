# RetroCraft — Especificação Técnica Completa (Normativa)

[Índice da documentação](../README.md) · [Dossiê Técnico Principal](../RetroCraft_Dossier.html) · [Mapa](../00-mapa.md) · [Cobertura e lacunas](../15-coverage.md) · [Referências visuais e técnicas](11-referencias-visuais-e-tecnicas.md)

Este documento consolida os contratos arquiteturais, invariantes de geometria/fitting/colisão e o roadmap normativo de refatorações (**Base R0–R13b** e **Ondas 0–3**) do RetroCraft Studio em `src/`. Rótulos de evidência seguem [docs/00-mapa.md](../00-mapa.md): `V` verificado no código/teste, `E` experimento executado, `P` proposta pendente.

## 1. Fronteiras Arquiteturais e Invariantes

- **Núcleo puro e determinístico (`V`):** nenhum uso de `Math.random()` no core; toda aleatoriedade deriva de `seed` via PRNG isolado (`xmur3` + `sfc32` 128-bit e `mulberry32` em `src/domain/prng.ts`).
- **Separação renderer vs. domínio (`V`):** `domain`, `morphology`, `geometry`, `collision`, `rigging`, `animation`, `textures`, `validation` e `pipeline` operam sem dependência de Three.js ou DOM.
- **Orçamento de triângulos e topologia (`V` / `E`):** três categorias de modelagem (`ps1-authentic ≤ 2.200`, `n64-dreamcast ≤ 5.500`, `retro-hd ≤ 12.000`) impostas como erro de validação em 14/14 presets (`src/validation/validator.ts`).
- **Shader retrô independente (`V`):** todas as camadas de shader PS1 (vertex snap NDC, UV afim parametrizável, quantização RGB555, dithering selecionável Bayer 4×4 vs. PS1 GPU HW 4×4 `-4..+3`, filtro nearest/trilinear por console, flat shading, neblina parametrizável `fogNear`/`fogMaxDensity`) são alternáveis sem alterar a malha (ADR-03).

## 2. Roadmap Base (R0–R13b) e Estado de Implementação

| ID | Contrato normativo | Prioridade | Estado | Evidência |
| --- | --- | --- | --- | --- |
| **R0** | Reconciliação documental entre corpus, dossiê técnico, especificação normativa e aplicação `src/` | P0 | Implementado | `V` — `scripts/verificar-docs.py`, notas datadas em [03-morphology](../03-morphology.md) e [09-rig-animation](../09-rig-animation.md) |
| **R1** | Validador headless de colisão em repouso e poses (`rest`, `idle`, `walk`, `run`, `jump` — 9 quadros amostrados) via LBS em CPU + cápsulas posadas | P0 | Implementado | `V` — `src/collision/poseCollision.ts`, `src/validation/validator.ts`, `src/core.test.ts` |
| **R2** | `AnatomicalSurface` (`sampleBodyEnvelope`) como fonte única de verdade para seções de torso, clavícula, pescoço, cintura, pelve e abdômen entre morfologia, corpo e vestuário | P0 | Implementado | `V` — `src/morphology/anatomicalSurface.ts`, `src/geometry/garments.ts` |
| **R3** | Sockets parenteados diretamente aos ossos (`boneId`, offset local `socket.position - bone.head`) no viewport, manifesto e exportação GLB | P0 | Implementado | `V` — `src/morphology/graph.ts`, `src/adapters/three/characterSceneBuilder.ts`, `src/export/exporters.ts` |
| **R4** | Regras de cobertura craniana (elmos fechados bloqueando acessórios faciais/cabelo; chapéus contendo volume capilar; supressão total de cabelo e adaptação orbital/auricular em cabeça bovina/equina) | P0 | Implementado | `V` — `src/domain/headgearRules.ts`, `src/geometry/hair.ts`, `src/geometry/garments.ts` |
| **R5** | Ossos auxiliares de drapeamento para saias, kilts, vestidos, mantos, casacos, túnicas e cotas de malha (`garment_skirt/{front,back,left,right}`) | P0 | Implementado | `V` — `src/morphology/graph.ts`, `src/animation/locomotion.ts`, `src/geometry/garments.ts` |
| **R6** | Rigging e animação secundária para asas dorsais (`garment_wings/wing_l`, `wing_r`) em respiração, corrida e salto | P1 | Implementado | `V` — `src/morphology/graph.ts`, `src/geometry/garments.ts`, `src/animation/locomotion.ts` |
| **R7** | Composição corporal independente (`musculature`, `adiposeVolume`, `abdomenProjection`) com 8 presets de Muito Magro a Muito Corpulento e ajuste automático de roupas, cós e fivela de cinto | P0 | Implementado | `V` — `src/morphology/anatomicalSurface.ts`, `src/geometry/garments.ts`, `src/ui/tabs/AnatomyTab.tsx` |
| **R8** | Personalização inline por peça (cor principal, secundária, detalhe, 27 estampas, escala, `metallic`/`roughness`) com repintura isolada do atlas UV | P0 | Implementado | `V` — `src/ui/components/ItemStyleControls.tsx`, `src/textures/atlas.ts` |
| **R9** | Cache LRU incremental em `buildCharacter` + sincronização GPU em 3 níveis (shader-only, atlas-only sem rebuild de malha/mixer, estrutural) | P0/P1 | Implementado | `V` — `src/pipeline/buildCharacter.ts`, `src/adapters/three/StudioViewport.ts` |
| **R10** | Overlays diagnósticos animados no viewport: wireframe com skinning em tempo real + inspetor de cápsulas de colisão parenteadas aos ossos | P1 | Implementado | `V` — `src/adapters/three/characterSceneBuilder.ts`, `src/ui/StudioApp.tsx` |
| **R11** | Exportação GLB portável com preservação de vertex colors (AO), 5 clipes (`idle`, `walk`, `run`, `jump`, `rest`), superfície PBR derivada dos slots ou `Unlit Retrô` (`KHR_materials_unlit`), manifesto LOD de 3 tiers, slug CraftSuite (`retrocraft-<bodyPlan>-<presetId>-<seed>.<ext>`) e validador estrutural binário glTF 2.0 in-process | P1 | Implementado | `V` — `src/export/exporters.ts`, `src/ui/dialogs/ExportDialog.tsx`, `src/core.test.ts` |
| **R12** | Validação profunda de receitas JSON importadas sem mutação silenciosa (teto de 2 MiB, bloqueio de prototype pollution, rejeição de `NaN`/`Infinity`, validação completa de intervalos e enums, limite de 128 nós, detecção de órfãos e ciclos) | P0 | Implementado | `V` — `src/domain/recipeValidation.ts`, `src/core.test.ts` |
| **R13** | Planos corporais não-bípedes (`centaur`, `arachnid`, `serpentine`), chassi/membros procedurais, vestuário e acessórios de cabeça adaptados sem clipping, 3 arquétipos dedicados e locomoção adaptada (trote/galope quadrúpede, marcha tetrápode aracnídea e onda lateral serpentina) | P1 | Implementado | `V` — `src/morphology/graph.ts`, `src/geometry/body.ts`, `src/geometry/garments.ts`, `src/animation/locomotion.ts`, `src/core.test.ts` |
| **R13b** | Solver analítico de IK de 2 ossos para contato de pé/casco com o solo (`solveTwoBoneLegIK`) na fase de apoio e presets de cadência de caminhada a 24 fps (`WALK_CYCLE_24FPS`: `16/24/32/40` quadros) | P2/P3 | Implementado | `V` — `src/animation/locomotion.ts`, `src/core.test.ts` |

## 3. Entregas Consolidadas por Onda (P0–P3)

| Onda | Escopo | Estado | Evidência |
| --- | --- | --- | --- |
| **Onda 0 (P0)** | `getPresetById` estrito sem fallback silencioso; validação completa R12 de ranges/enums sem mutar a receita; tolerância LBS unificada (`LBS_WEIGHT_TOLERANCE = 1e-5`); exportação dos 5 clipes no GLB; remoção do `uvLayout.ts` morto; `resolveExportMaterialSurface` por slot | Implementado | `V` / `E` — `src/core.test.ts` |
| **Onda 1 (P1)** | `headsTall` paramétrico (`2,0–9,5` cabeças, 7 arquétipos em `proportions.ts`); PRNG `xmur3` + `sfc32` 128-bit; matrizes Bayer 4×4 e PS1 GPU HW 4×4 (`-4..+3`) em `retroDither.ts` + GLSL; `affineClamp`, `fogNear` e `fogMaxDensity` no schema; validador binário glTF 2.0 in-process (`JOINTS_0`, `WEIGHTS_0`, 5 clipes) | Implementado | `V` / `E` — `src/core.test.ts` |
| **Onda 2 (P2)** | Imposição estrita dos orçamentos de triângulos nas 3 categorias (`2.200 / 5.500 / 12.000`) em 14/14 presets; `resolveAtlasFilterConfig` (mipmaps OFF em PS1 e alpha-cutout, trilinear em N64/DC) e `computeAtlasLodSpec` (3 tiers de LOD no manifesto); catálogo completo dos **17 presets de estilo por época** (§21 em `eraStyles.ts`, incluindo `cel-shaded-toon` com quantização de luz em 3 bandas e casca de contorno invertida `BackSide`, `chibi-sd`, `anime-90s`, `cartoon-90s`, `mascot-platformer`, `fighting-arcade-90s` e `mecha-90s`) | Implementado | `V` / `E` — `src/domain/eraStyles.ts`, `src/adapters/three/ps1Material.ts`, `src/core.test.ts` |
| **Onda 3 (P3)** | Randomizador completo alinhado ao schema com travas por categoria; expressões faciais combinadas 8×4 estilo OoT + codificador de 1 byte (`encodeOotFaceExpression`); solver analítico de IK de 2 ossos (`solveTwoBoneLegIK`) + cadências 24 fps; modos de vista `1–5`, seletor de LOD geométrico e de atlas (`Auto/0/1/2`), busca rápida (`Ctrl+K` / `/`), comparação A/B (até 4 snapshots), captura PNG síncrona até 4K e slug canônico CraftSuite | Implementado | `V` / `E` — `src/core.test.ts` |

## 4. Validação glTF 2.0, Cadeia de LOD Geométrico e Sincronização Documental (R14–R15)

| ID | Contrato normativo | Prioridade | Estado | Evidência |
| --- | --- | --- | --- | --- |
| **R14** | Validador dedicado de conformidade binária glTF 2.0 (`validateGlbBinary`: cabeçalho magic/version/length, alinhamento de chunks JSON/BIN, limites de `bufferView`, finitude e `min`/`max` de accessors, limites de `JOINTS_0`, normalização de `WEIGHTS_0` em `1 ± 1e-5`, finitude de `inverseBindMatrices`, 5 clipes de animação e declaração `KHR_materials_unlit`) + verificação automatizada de round-trip via `GLTFLoader` + `AnimationMixer` do Three.js (`roundTripGlbWithThreeLoader`) | P1 | Implementado | `V` / `E` — `src/validation/gltfValidator.ts`, `src/core.test.ts` *(validação em motores desktop externos Godot/Unity permanece `P` fora do ambiente Node)* |
| **R15** | Cadeia determinística de 3 níveis de LOD geométrico (`buildCharacterGeometryLods` em `src/geometry/meshLod.ts`: `LOD0 > LOD1 > LOD2` compartilhando o mesmo `CompiledSkeleton` e atlas UV, com troca por distância ou manual no viewport e exportação de qualquer nível em GLB/manifesto) + gerador automatizado zero-dependência `scripts/atualizar-site-docs.py` mantendo `docs/index.html` sincronizado com os capítulos `docs/00-mapa.md` a `16-bibliografia.md` | P2 | Implementado | `V` / `E` — `src/geometry/meshLod.ts`, `scripts/atualizar-site-docs.py`, `src/core.test.ts` |


