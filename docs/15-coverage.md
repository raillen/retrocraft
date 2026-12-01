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
| Experimentos | 14 protocolos planejados; 6 provas numéricas em [provas](provas/numeric_proofs.py) | parcial | executar os protocolos após definir fixtures e gates; provas cobrem matemática isolada, não runtime |
| Publicação | [site derivado](index.html) da revisão de 30/11/2026 | desatualizado após editar capítulo | versionar o gerador do `index.html` ou declarar o passo de publicação |
| Corpus de pesquisa | [relatório v1.0](pesquisa/README.md) | 4 imagens sem arquivo no repositório | gerar as imagens ou remover a referência com nota datada |

### Decisões
As sete decisões provisórias (ADR-01 a ADR-07) estão em [decisoes/](decisoes/README.md), cada uma com status, motivo, consequência e condição de revisão. Nenhuma tem evidência executada; todas continuam como proposta de engenharia.

### Limitações explícitas
Esta é uma base documental inicial multitemática, não pesquisa científica concluída. Foram executadas apenas as provas numéricas isoladas de [provas](provas/README.md); não houve PoC gráfica, compilação de shaders, medição de desempenho, auditoria de todo repositório, coleta de capturas de todos os jogos, verificação de cada biblioteca ou inventário completo de cada parâmetro. Os diagramas são originais e conceituais; não são renders de uma aplicação existente. As estimativas não são benchmarks. A pesquisa futura deverá aprofundar fontes específicas e registrar resultados observados. Nenhum código do CharsCraft foi modificado.
