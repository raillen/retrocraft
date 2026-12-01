# Cobertura, lacunas e decisões

| Área | Evidência | Cobertura | Pendências / próxima ação |
|---|---|---|---|
| CharsCraft | 18 trechos de código/docs | pesquisa parcial | percorrer árvore completa, testes, execução, snapshots e schemas completos |
| PS1 hardware | PSX-SPX, GTE, GPU, VRAM | pesquisa aprofundada inicial | confrontar manuais originais, precisão fixa, blending e testes |
| Corpus visual | 3 capturas Vagrant Story, código Quake | pesquisa inicial | coletar todos os jogos por plataforma, malhas e contagens verificáveis |
| Anatomia e body plans | contratos e blueprint propostos | requer PoC | implementar grafo e loops de quatro braços |
| Geometria | QEM, dual contouring e comparação | pesquisa parcial | fontes primárias de todos os métodos, benchmark, protótipos |
| Cabeças e cabelo | análise parcial CharsCraft e propostas | pesquisa parcial | literatura específica, estudo de atlas de rosto, scalp e múltiplos olhos |
| Vestuário e sockets | bodyFit, clothCollision, XPBD | pesquisa parcial | comparar transfer de peso e CCD, resolver saia animada |
| Texturas | métodos propostos, documentação histórica | pesquisa parcial | pesquisa primária de técnicas artísticas, corpus e previews |
| Shaders | GPU, fórmulas propostas | requer PoC | compilar GLSL/WGSL e teste com hardware/refs |
| Rig/animação | Pinocchio, DQS, FABRIK, Spore | pesquisa aprofundada inicial | implementar locomoção, pesos geodésicos e poses adversas |
| Spore | publicação de 2008 | pesquisa parcial | fontes primárias de modelagem, skinning, pintura, UI |
| Bibliotecas | xatlas, meshoptimizer, BVH, Manifold, glTF | pesquisa parcial | auditoria das demais, release/licenças, benchmark |
| Arquitetura/stack | propostas e repo | requer PoC | comparar WebGL/WebGPU/alternativas com fixtures |
| UI e export | exporter e Khronos | pesquisa parcial | testes de UX, round-trip em engine externa |
| QA/performance | invariantes e metodologia | requer PoC | criar harness, executar e medir |
| Expansões e catálogo | body plans e parâmetros exemplificativos | pesquisa inicial | inventário exaustivo de schemas e locomoção não humana |
| Experimentos | 14 protocolos planejados | requer PoC | executar apenas após definir fixtures e gates |

### Decisões provisórias (ADR)
- ADR-01: grafo tipado + árvore de transformação; rejeitar grafo totalmente livre até validação de topologia. Reversível: novas famílias e restrições podem ampliar gramática.
- ADR-02: topologia paramétrica como caminho principal, SDF auxiliar; revisão se união local falhar repetidamente.
- ADR-03: pipeline visual independente, efeito de ordenação histórico opcional; revisar com capturas reais.
- ADR-04: LBS para baseline exportável, DQS opcional; revisar por pose e round-trip.
- ADR-05: fitting estático e rig de roupa antes de XPBD; revisão por clipping e custo.
- ADR-06: TS/Three.js primeira fatia vertical, WASM sob evidência de profiling; stack não definitiva.
- ADR-07: GLB + JSON + atlas + manifest, sem dependência de Blender.

### Limitações explícitas
Esta é uma base documental inicial multitemática, não pesquisa científica concluída. Não houve execução de provas, compilação de shaders, medição de desempenho, auditoria de todo repositório, coleta de capturas de todos os jogos, verificação de cada biblioteca ou inventário completo de cada parâmetro. Os diagramas são originais e conceituais; não são renders de uma aplicação existente. As estimativas não são benchmarks. A pesquisa futura deverá aprofundar fontes específicas e registrar resultados observados. Nenhum código do CharsCraft foi modificado.
