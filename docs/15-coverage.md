# Cobertura, lacunas e decisões

| Área | Evidência | Cobertura | Pendências / próxima ação |
|---|---|---|---|
| CharsCraft | 18 trechos de código/docs | pesquisa parcial | percorrer árvore completa, testes, execução, snapshots e schemas completos |
| PS1 hardware | PSX-SPX, GTE, GPU, VRAM | pesquisa aprofundada inicial | confrontar manuais originais, precisão fixa, blending e testes |
| Corpus visual | 3 capturas Vagrant Story, código Quake | pesquisa inicial | coletar todos os jogos por plataforma, malhas e contagens verificáveis |
| Anatomia e body plans | contratos implementados em `src/morphology/` (`V`) | grafo tipado + `AnatomicalSurface` + 8 composições corporais + 4 braços | expandir planos quadrúpedes, aracnídeos e serpentinos (R13) |
| Geometria | loft RMF + conform SDF em `src/geometry/` (`V`) | malha paramétrica, esqueletos vazados alpha-cutout e 3 categorias de orçamento | benchmark QEM/LOD exportável (R15) |
| Cabeças e cabelo | 8 famílias cranianas + 23 penteados + `headgearRules.ts` (`V`) | bloqueio de acessórios em elmos fechados, contenção de cabelo e blink procedural | ampliar variedades faciais não-humanas |
| Vestuário e sockets | `anatomicalSurface.ts`, `poseCollision.ts`, sockets parenteados (`V`) | ossos auxiliares de saia/vestido/manto (R5), asas (R6) e validação em 4 clipes | XPBD opcional offline para panos longos extremos |
| Texturas | atlas procedural + 27 estampas + personalização inline por peça (`V`) | repintura isolada por slot UV e dilatação alpha-cutout sem halo | importação de mapas externos customizados |
| Shaders | GLSL `onBeforeCompile` em `ps1Material.ts` (`V`) | camadas PS1 independentes + modo Gate limpo | testes comparativos em hardware PS1/WebGPU |
| Rig/animação | auto-rig por grafo + 5 clipes baked em `locomotion.ts` (`V`) | pesos LBS normalizados (≤4 influências), saia, capa, cauda e asas animadas | IK de travamento de pé (FABRIK/2-bone IK) e gaits não-bípedes (R13) |
| Spore | publicação de 2008 (`V`) | pesquisa parcial + capabilities semânticas no rig | gaits adaptativos para múltiplas pernas |
| Bibliotecas | Three.js, React, Vite, Tailwind (`V`) | auditoria inicial de xatlas/meshoptimizer/Manifold | benchmark caso a caso antes de incorporar novas libs |
| Arquitetura/stack | pipeline incremental em `buildCharacter.ts` + GPU 3 níveis (`V`) | cache LRU estrutural/atlas + hot-swap de texturas/uniforms sem rebuild | comparar WebGPU quando estável |
| UI e export | GLB (PBR + `KHR_materials_unlit` + AO + sockets), OBJ, PNG, JSON (`V`) | wireframe animado, inspetor de cápsulas de colisão, validação segura R12 | round-trip em Godot/Unity e Khronos `glTF-Validator` (R14) |
| QA/performance | validador headless (`validator.ts` + `poseCollision.ts`) e suíte `core.test.ts` (`V`) | testes determinísticos cobrindo geometria, rig, colisão em pose, cache e GLB | benchmarks formais de FPS em dispositivos móveis reais |
| Expansões e catálogo | 11 arquétipos + personalização inline (`V`) | humanoides, estilizados, criaturas, 4 braços e esqueleto vazado | planos corporais extras sem hardcoding (R13) |
| Experimentos | 14 protocolos planejados; 6 provas numéricas em [provas](provas/numeric_proofs.py) + suíte `src/core.test.ts` (`E`) | parcial | executar validação externa de engines (R14) |
| Publicação | [site derivado](index.html) da revisão de 30/11/2026 | desatualizado após editar capítulos | versionar o gerador do `index.html` ou declarar o passo de publicação |
| Corpus de pesquisa | [relatório v1.0](pesquisa/README.md) | 4 imagens sem arquivo no repositório | gerar as imagens ou remover a referência com nota datada |

### Decisões
As sete decisões arquiteturais (ADR-01 a ADR-07) estão em [decisoes/](decisoes/README.md), e o estado normativo das refatorações R0–R12 está em [Especificação Técnica Completa](especificacao/RetroCraft_Especificacao_Tecnica_Completa.md).

### Limitações explícitas
A aplicação em `src/` valida determinismo, geometria, rig LBS, colisão em pose e exportação binária `.glb` em testes automatizados (`npm test`). Ainda não foram executados: validação externa via Khronos `glTF-Validator`, importação round-trip em Godot/Unity, benchmarks de desempenho em GPUs móveis ou locomoção IK para planos não-bípedes (quadrúpede/drider/naga). O arquivo [docs/index.html](index.html) continua reproduzindo a revisão histórica de 30/11/2026. Nenhum código do CharsCraft foi incorporado.
