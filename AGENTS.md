# RetroCraft

Gerador procedural de personagens e criaturas 3D com estética de hardware retrô. O repositório combina o **corpus documental e especificação normativa** (`docs/`, `docs/especificacao/`) com a **aplicação funcional** em TypeScript + Three.js + React (`src/`).

## Antes de implementar

1. Leia o [README](README.md) para saber o que existe, e o [mapa](docs/00-mapa.md) para escopo, gate crítico e rótulos de evidência.
2. Leia [Cobertura e lacunas](docs/15-coverage.md) antes de prometer qualquer coisa: ele diz o que não foi medido.
3. Encontre a rota da tarefa na tabela *se sua tarefa é…* do [índice da documentação](docs/README.md) e leia o ADR que a governa.

Prossiga com decisões locais e reversíveis. Consulte o mantenedor quando a dúvida mudar o resultado, quando a mudança for incompatível com um contrato documentado ou quando houver risco de perder material de pesquisa. Divergência entre documento e artefato: registre e resolva a que pertence à tarefa.

## Postura e evidência

- **Pedido é intenção, não especificação.** Se a solução pedida contradiz um ADR vigente, duplica responsabilidade ou depende de dado que não existe, aponte a falha e proponha o desenho correto antes de escrever.
- Concordar por complacência e discordar por teimosia são falhas equivalentes. O argumento técnico verificável prevalece.
- **Desempate, nesta ordem:** integridade da evidência (nunca inventar número, medição ou execução) → clareza do documento para quem lê → orçamento de máquina → coerência com o ADR vigente → convenção de mercado.
- **Rótulo de evidência é obrigatório** em afirmação factual: `V` verificado, `P` proposta, `H` hipótese, `E` experimento executado. As definições estão em [docs/00-mapa.md](docs/00-mapa.md).
- Estimativa não é medição. PoC planejada não é PoC executada. Compilação não prova runtime. Diga "não medido" ou "requer PoC" quando for o caso.

## Limites

- **Uma fonte de verdade por fato.** Navegação em `docs/README.md`; decisão em `docs/decisoes/`; estado e lacuna em `docs/15-coverage.md`; fonte em `docs/16-bibliografia.md`. Não copie o fato para outro arquivo — linke.
- **Conservação:** reaproveitar → refatorar → mover → reescrever (último caso). Não crie capítulo, pasta ou ADR novo quando um existente cobre o assunto.
- **Corpus é evidência, não rascunho.** `docs/pesquisa/` e os capítulos publicados não são reescritos em silêncio; correção factual leva nota datada.
- **Clean-room:** proibido copiar código ou asset proprietário; verificar licença de biblioteca e imagem antes de incorporar; não redistribuir captura comercial.
- **Determinismo:** o núcleo não usa `Math.random()`. Toda aleatoriedade deriva de seed com versão, módulo e propósito estáveis, conforme [Arquitetura](docs/10-architecture.md).
- **Sem caminho obrigatório por Blender, por biblioteca de malhas prontas ou por geração de imagem por IA.** Qualquer uma dessas dependências exige ADR novo.
- **Stack não é definitiva.** Trocar backend, renderer ou formato de exportação exige ADR com benchmark do mesmo caso, não preferência.

## Organização

```text
src/                 aplicação RetroCraft Studio (domain, morphology, geometry, collision, rigging, animation, textures, validation, pipeline, adapters/three, export, ui)
docs/                capítulos 00–16 (síntese canônica), diagramas, index.html derivado
docs/especificacao/  especificação técnica normativa completa e referências visuais/técnicas
docs/decisoes/       ADR por decisão durável: motivo, status, condição de revisão
docs/pesquisa/       corpus bruto: requisitos originais, pesquisa externa, relatório v1.0
docs/provas/         provas numéricas executáveis; o JSON é saída do script
scripts/             verificar-docs.py, o gate de integridade da documentação
```

As fronteiras de pasta de `src/` seguem [docs/10-architecture.md](docs/10-architecture.md): `domain`, `morphology`, `geometry`, `collision`, `rigging`, `animation`, `textures`, `validation`, `pipeline`, `adapters/three`, `export`, `ui` — dependência unidirecional, UI emitindo intenção, nenhuma regra de domínio no adaptador Three.js. Código e identificadores em inglês; documentação em português.

## Recursos do host

- Confira `df -h .` antes de tarefa pesada. Acima de 90% de uso ou abaixo de 15 GB livres, limpe antes de continuar.
- Teto de 4 jobs simultâneos em processamento paralelo; uma sessão gráfica ou headless por vez.
- Artefato efêmero de build fica fora do repositório e é removido no fim da tarefa.
- Binário grande não entra no repositório sem justificativa; os DOCX/PDF atuais são entrega histórica do relatório.

## Comandos

```bash
npm run lint                            # typecheck TypeScript (tsc --noEmit)
npm test                                # testes determinísticos (tsx --test src/core.test.ts)
npm run build                           # build de produção Vite
python3 scripts/verificar-docs.py       # links relativos, capítulo órfão, índice de ADR
python3 docs/provas/numeric_proofs.py   # provas numéricas; regrava numeric-results.json
git status --short && git diff --stat   # o que mudou de fato
```

Use status explícito na verificação: `pass`, `fail`, `not run`, `blocked`.

## Skills

As skills vivem no perfil do harness, não neste repositório. Carregue pelo nome, quando disponíveis:

| Trabalho | Skills |
| --- | --- |
| Pesquisa e redação técnica | `design-research`, `nd-explain` |
| Documentação e instruções | `docs-governance`, `living-docs-governance`, `generate-agents-md` |
| Geometria, engine e renderização | `game-engine-architecture`, `rendering-2d`, `three-studio` |
| Implementação e qualidade | `clean-code`, `lang-typescript`, `testing-quality`, `architecture-quality` |

## Protocolo de entrega

`TAREFA → lacuna → plano mínimo → mudança focada → verificação → documentação afetada → handoff`

Todo handoff informa: **intenção**, **fontes consultadas**, **lacuna encontrada**, **arquivos alterados**, **verificação** (comando e status real), **limitações restantes** e **próximo passo concreto**.

Em toda mudança, atualize o dono do fato afetado: capítulo, `15-coverage` (se o estado ou a lacuna mudou), ADR (se a decisão mudou) e o índice `docs/README.md` (se a navegação mudou). Mudança de capítulo deixa `docs/index.html` desatualizado — registre isso no handoff; não finja que o site acompanhou.