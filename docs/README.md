# Documentação — personagens procedurais retrô

[README do projeto](../README.md) · [AGENTS.md](../AGENTS.md) · [Mapa da pesquisa](00-mapa.md)

Pesquisa documental e especificação técnica normativa sobre geração procedural de personagens e criaturas 3D com estética de hardware retrô, acompanhando a aplicação web em `src/`. Abra [index.html](index.html) em um navegador para ler o site histórico da revisão de 30/11/2026; não é necessário servidor. Links externos exigem internet.

Comece pelo **[RetroCraft Dossier](RetroCraft_Dossier.html)** — nossa fonte principal de referência técnica (hardware PS1/N64/Saturn, orçamentos de polígonos, escalas de proporção, PRNG, 17 estilos por época, materiais retrô não-PBR, LOD de textura, auditoria P0–P2 e padronização CraftSuite UI/UX) — e consulte [00-mapa](00-mapa.md) para a visão original e [especificacao/RetroCraft_Especificacao_Tecnica_Completa.md](especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) para os contratos R0–R21. Este arquivo não repete definições; ele apenas navega.

## Documentação Principal e Especificação Normativa

| Documento | Conteúdo |
| --- | --- |
| [RetroCraft Dossier (Foco Principal)](RetroCraft_Dossier.html) | Referência canônica consolidada (04/12/2026): hardware retrô, fórmulas GLSL, orçamentos/proporções, PRNG determinístico, 17 estilos por época, materiais retrô assados, LOD de atlas, auditoria de código P0–P2 e especificação CraftSuite UI/UX |
| [Especificação Técnica Completa](especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) | Auditoria do estado atual, contratos de colisão em pose, superfície anatômica canônica, vestuário, composição corporal, cabelo, materiais, cache incremental e roadmap R0–R21 |
| [Referências Visuais e Técnicas](especificacao/11-referencias-visuais-e-tecnicas.md) | Bibliografia visual, anatômica, de fitting/rigging, shaders PS1 e fontes verificáveis por domínio |

## Capítulos

| Cap. | Arquivo | Conteúdo | Evidência dominante |
| --- | --- | --- | --- |
| 00 | [Mapa](00-mapa.md) | Recomendação, ordem de investigação, classificação de evidências | P |
| 01 | [CharsCraft](01-charscraft.md) | Auditoria de 18 trechos: stack, PRNG, montagem, rig, fitting, shaders, export | V |
| 02 | [PS1](02-ps1.md) | GPU sem Z-buffer, GTE, ordenação, direção artística da época | V |
| 03 | [Morfologia](03-morphology.md) | Body plans, contrato anatômico, nós, sockets, multiplicidade | P |
| 04 | [Geometria](04-geometry.md) | Topologia paramétrica, loft, UV, remalhamento, LOD | P |
| 05 | [Cabeça e cabelo](05-face-hair.md) | Famílias cranianas, zonas de face, múltiplos olhos, scalp | P |
| 06 | [Vestuário](06-clothing.md) | `GarmentPattern`, conform, costuras, rig de roupa, colisão | P |
| 07 | [Texturas](07-textures.md) | Atlas, pintura em camadas, máscaras, quantização, importação | P |
| 08 | [Shaders](08-shaders.md) | Affine, snap de vértice, dithering, ordering table, perfil de engine | V + P |
| 09 | [Rig e animação](09-rig-animation.md) | Auto-rig, pesos, DQS, FABRIK, locomoção procedural, Spore | V |
| 10 | [Arquitetura](10-architecture.md) | Fronteiras de pastas, determinismo por seed, atualização incremental | P |
| 11 | [UI e export](11-export-ui.md) | Viewport, inspector, editores de malha, GLB, manifest | P |
| 12 | [Qualidade](12-quality.md) | Invariantes geométricos, gates por tolerância, corpus, avaliação visual | P |
| 13 | [Bibliotecas](13-libraries.md) | xatlas, meshoptimizer, BVH, Manifold, glTF: estado e licença | V |
| 14 | [Roadmap](14-roadmap.md) | 14 PoCs planejados, fases 0–11, MVP e gates | P |
| 15 | [Cobertura](15-coverage.md) | Estado por área, lacunas, limitações explícitas | status |
| 16 | [Bibliografia](16-bibliografia.md) | Fontes verificáveis por capítulo | V |

## Se sua tarefa é…

| Tarefa | Leia antes | Evidência esperada |
| --- | --- | --- |
| Entender o escopo e o gate crítico | [00-mapa](00-mapa.md), [14-roadmap](14-roadmap.md), [Especificação](especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) | nenhuma; leitura |
| Implementar geometria ou topologia | [04-geometry](04-geometry.md), [12-quality](12-quality.md), [ADR-02](decisoes/adr-02-topologia-parametrica.md) | prova numérica ou teste de invariante |
| Implementar anatomia, membros ou sockets | [03-morphology](03-morphology.md), [ADR-01](decisoes/adr-01-grafo-tipado.md) | caso adicionar/remover membro sem efeito colateral |
| Implementar roupa, cabelo ou acessórios | [06-clothing](06-clothing.md), [05-face-hair](05-face-hair.md), [ADR-05](decisoes/adr-05-fitting-antes-de-xpbd.md) | medida de penetração, não screenshot |
| Implementar rig, pesos ou locomoção | [09-rig-animation](09-rig-animation.md), [ADR-04](decisoes/adr-04-lbs-baseline.md) | pesos normalizados, IDs estáveis, pose adversa |
| Implementar shader ou efeito retrô | [08-shaders](08-shaders.md), [02-ps1](02-ps1.md), [ADR-03](decisoes/adr-03-pipeline-visual-independente.md) | compilação do shader e comparação com/sem efeito |
| Implementar textura, atlas ou material | [07-textures](07-textures.md) | atlas gerado, UV sem sobreposição |
| Implementar UI, inspector ou exportação | [11-export-ui](11-export-ui.md), [ADR-07](decisoes/adr-07-pacote-exportacao.md) | round-trip GLB em engine externa |
| Escolher stack, backend ou biblioteca | [10-architecture](10-architecture.md), [13-libraries](13-libraries.md), [ADR-06](decisoes/adr-06-ts-three-primeira-fatia.md) | benchmark do mesmo caso, licença conferida |
| Saber o que falta ou o que foi descartado | [15-coverage](15-coverage.md) | nenhuma; leitura |
| Citar uma fonte | [16-bibliografia](16-bibliografia.md), [Referências Visuais e Técnicas](especificacao/11-referencias-visuais-e-tecnicas.md) | URL verificável |

## Pastas

| Pasta | Papel | Regra |
| --- | --- | --- |
| `docs/` (raiz) | Síntese: capítulos 00–16, diagramas e site publicado | Fonte da síntese. Editar um capítulo é alterar o documento canônico. |
| `docs/especificacao/` | [Especificação Técnica Completa](especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) e [Referências](especificacao/11-referencias-visuais-e-tecnicas.md) | Contratos normativos de refatoração, fitting, colisão em pose e arquitetura incremental. |
| [decisoes/](decisoes/README.md) | ADRs: motivo, status e condição de revisão | Um arquivo por decisão durável; nunca reescrever um ADR publicado. |
| [pesquisa/](pesquisa/README.md) | Corpus bruto: requisitos originais, pesquisa externa, relatório v1.0, exportações | Evidência e histórico. Não reescrever; correção factual leva nota datada. |
| [provas/](provas/README.md) | Provas numéricas executáveis e seus resultados | Resultado é saída do script; nunca editar o JSON à mão. |

## Manutenção

- **Um fato, um dono.** Navegação aqui; decisão em `decisoes/`; estado e lacuna em [15-coverage](15-coverage.md); fonte em [16-bibliografia](16-bibliografia.md).
- **`index.html` é artefato derivado.** Ele incorpora os capítulos como dados embutidos e não tem gerador versionado. A cópia atual reproduz a revisão de 30/11/2026: editar um capítulo **não** atualiza o site. Regerar é pendência registrada em [15-coverage](15-coverage.md).
- **Rótulo de evidência é obrigatório** em afirmação quantitativa, medição e recomendação. Estimativa nunca é apresentada como medição.
- **Link relativo tem de resolver.** Rode `python3 scripts/verificar-docs.py` na raiz antes de concluir uma mudança.
- **Texto novo segue o estilo da casa:** frase curta, tabela em vez de parágrafo enumerado, sem adjetivo de marketing e sem promessa que o capítulo 15 não sustente.