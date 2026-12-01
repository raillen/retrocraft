# Mapa da pesquisa e síntese executiva

**Revisão inicial — 30/11/2026.** Pesquisa documental e inspeção estática, sem executar CharsCraft ou implementar a aplicação. O documento de requisitos original acompanha o pacote, preservando o escopo completo. As metas numéricas abaixo são propostas de engenharia, não medições históricas ou benchmarks.

A recomendação provisória é um núcleo TypeScript independente do renderer, Three.js para o primeiro viewport, topologia paramétrica por família e um grafo anatômico com conexões tipadas. O produto gera os vértices por código; não depende de Blender, biblioteca de meshes prontos ou IA de imagens. Campos implícitos são instrumentos de união, fitting e diagnóstico, não a única fonte de geometria.

**Ordem de investigação:** (1) contratos anatômicos e CharsCraft; (2) pipeline PS1 e arte; (3) topologia e UV; (4) roupa, cabelo e encaixes; (5) esqueleto e locomoção; (6) exportação e qualidade; (7) experimentos e decisões. O gate crítico é uma silhueta convincente sem qualquer efeito retrô ativado, seguida de um humanoide animado e um corpo com quatro braços sem hardcoding de slots.

![Arquitetura conceitual](architecture.svg)

### Classificação de evidências
- **V**: fonte externa localizada ou código diretamente inspecionado; não significa execução independente.
- **P**: proposta de engenharia para o projeto, sujeita a revisão.
- **H**: hipótese ou inferência, exige experimento.
- **E**: experimento executado nesta pesquisa. Nenhuma prova de conceito gráfica executada neste ciclo.

Complexidade e custo nas tabelas são estimativas qualitativas; não foram medidos. Artigos fundamentam os princípios, não garantem a adequação da aplicação. Licenças precisam ser verificadas para cada revisão incorporada. Não redistribuímos capturas comerciais; links direcionam às fontes.
