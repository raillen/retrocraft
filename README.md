# RetroCraft

Pesquisa de engenharia para um gerador procedural de personagens e criaturas 3D com estética de hardware retrô. O produto final gera vértices por código: não depende de Blender, de biblioteca de malhas prontas nem de geração de imagens por IA.

**Estado: fase de pesquisa, sem código de aplicação.** O repositório reúne o pacote documental — auditoria estática do CharsCraft, fundamentos de hardware PS1, contratos de anatomia, geometria, rig, texturas, exportação, roadmap de provas de conceito e as decisões provisórias. Nenhuma PoC gráfica foi executada; as únicas evidências executadas são as [provas numéricas](docs/provas/README.md) de matemática isolada.

## Ler

- **Site autocontido:** abra [docs/index.html](docs/index.html) no navegador. Não exige servidor. A cópia atual reproduz a revisão de 30/11/2026 e não acompanha edições posteriores dos capítulos.
- **Markdown:** comece por [docs/00-mapa.md](docs/00-mapa.md) e navegue pelo [índice da documentação](docs/README.md), que traz a tabela *se sua tarefa é…*.
- **Pedido original:** [docs/pesquisa/requisitos-originais.md](docs/pesquisa/requisitos-originais.md) preserva o escopo completo do autor.

## Estrutura

```text
docs/             síntese: capítulos 00–16, diagramas e site publicado
docs/decisoes/    ADR-01 a ADR-07, com status e condição de revisão
docs/pesquisa/    corpus bruto: requisitos, pesquisa externa, relatório v1.0
docs/provas/      provas numéricas executáveis e seus resultados
scripts/          verificação de integridade da documentação
```

O layout previsto para a aplicação, quando a implementação começar, está em [Arquitetura, fronteiras](docs/10-architecture.md#fronteiras).

## Verificar

```bash
python3 scripts/verificar-docs.py       # links relativos, capítulo órfão, índice de ADR
python3 docs/provas/numeric_proofs.py   # provas numéricas; regrava docs/provas/numeric-results.json
```

Não há `package.json`, build nem suíte de aplicação. Quando existirem, os comandos entram aqui e em [AGENTS.md](AGENTS.md).

## Governança

- [AGENTS.md](AGENTS.md) — normas de trabalho para agentes e contribuidores: evidência, fronteiras, verificação e entrega.
- [docs/15-coverage.md](docs/15-coverage.md) — o que foi coberto, o que falta e as limitações explícitas do pacote.
- [docs/16-bibliografia.md](docs/16-bibliografia.md) — fontes verificáveis.

Este pacote não redistribui capturas comerciais: os links apontam para a fonte original. Licenças de bibliotecas e de material de terceiros precisam ser conferidas antes de qualquer incorporação.