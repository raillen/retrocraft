# RetroCraft

Pesquisa de engenharia para um gerador procedural de personagens e criaturas 3D com estética de hardware retrô. O produto final gera vértices por código: não depende de Blender, de biblioteca de malhas prontas nem de geração de imagens por IA.

**Estado: protótipo funcional com aplicação web em `src/` + corpus documental normativo.** O repositório reúne o pacote documental original (auditoria do CharsCraft, fundamentos PS1, contratos de morfologia/geometria/rig/textura/exportação, provas numéricas e ADRs), a especificação técnica normativa de evolução em [docs/especificacao/](docs/especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) e a aplicação procedural em TypeScript + Three.js + React (`src/`).

## Ler

- **Especificação técnica normativa:** [docs/especificacao/RetroCraft_Especificacao_Tecnica_Completa.md](docs/especificacao/RetroCraft_Especificacao_Tecnica_Completa.md) e [referências visuais e técnicas](docs/especificacao/11-referencias-visuais-e-tecnicas.md).
- **Site autocontido (histórico):** abra [docs/index.html](docs/index.html) no navegador. A cópia atual reproduz a revisão de 30/11/2026 e não acompanha edições posteriores dos capítulos.
- **Markdown:** comece por [docs/00-mapa.md](docs/00-mapa.md) e navegue pelo [índice da documentação](docs/README.md), que traz a tabela *se sua tarefa é…*.
- **Pedido original:** [docs/pesquisa/requisitos-originais.md](docs/pesquisa/requisitos-originais.md) preserva o escopo completo do autor.

## Estrutura

```text
src/              aplicação RetroCraft Studio (domain, morphology, geometry, collision, rigging, animation, textures, validation, pipeline, adapters/three, export, ui)
docs/             síntese: capítulos 00–16, diagramas e site publicado
docs/especificacao/ especificação técnica completa de refatoração e referências visuais/técnicas
docs/decisoes/    ADR-01 a ADR-07, com status e condição de revisão
docs/pesquisa/    corpus bruto: requisitos, pesquisa externa, relatório v1.0
docs/provas/      provas numéricas executáveis e seus resultados
scripts/          verificação de integridade da documentação
```

O layout arquitetural da aplicação segue [Arquitetura, fronteiras](docs/10-architecture.md#fronteiras).

## Verificar

```bash
npm run lint                            # typecheck TypeScript (tsc --noEmit)
npm test                                # testes unitários determinísticos (tsx --test src/core.test.ts)
npm run build                           # build de produção Vite
python3 scripts/verificar-docs.py       # links relativos, capítulo órfão, índice de ADR
python3 docs/provas/numeric_proofs.py   # provas numéricas; regrava docs/provas/numeric-results.json
```

## Governança

- [AGENTS.md](AGENTS.md) — normas de trabalho para agentes e contribuidores: evidência, fronteiras, verificação e entrega.
- [docs/15-coverage.md](docs/15-coverage.md) — o que foi coberto, o que falta e as limitações explícitas do pacote.
- [docs/16-bibliografia.md](docs/16-bibliografia.md) — fontes verificáveis.

Este pacote não redistribui capturas comerciais: os links apontam para a fonte original. Licenças de bibliotecas e de material de terceiros precisam ser conferidas antes de qualquer incorporação.