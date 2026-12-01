# Decisões arquiteturais

[README](../README.md) · [Mapa](../00-mapa.md) · [Cobertura e lacunas](../15-coverage.md)

Registro canônico das decisões difíceis de reverter. O código e os capítulos citam a decisão; o ADR guarda o motivo e a condição de revisão. Toda decisão aqui é **P**, proposta de engenharia sujeita a revisão — não há implementação executada que a valide.

| ADR | Decisão | Status | Revisar quando |
| --- | --- | --- | --- |
| [ADR-01](adr-01-grafo-tipado.md) | Grafo morfológico tipado com árvore de transformação | provisória | família nova não couber nas conexões declaradas |
| [ADR-02](adr-02-topologia-parametrica.md) | Topologia paramétrica principal, SDF auxiliar | provisória | união local falhar de forma repetida |
| [ADR-03](adr-03-pipeline-visual-independente.md) | Pipeline visual independente do efeito retrô | provisória | capturas reais mostrarem dependência do efeito |
| [ADR-04](adr-04-lbs-baseline.md) | LBS como baseline exportável, DQS opcional | provisória | round-trip externo divergir da deformação |
| [ADR-05](adr-05-fitting-antes-de-xpbd.md) | Fitting estático e rig de roupa antes de XPBD | provisória | clipping em roupa longa passar da tolerância |
| [ADR-06](adr-06-ts-three-primeira-fatia.md) | TypeScript e Three.js na primeira fatia; WASM sob profiling | provisória | profiling justificar núcleo em WASM |
| [ADR-07](adr-07-pacote-exportacao.md) | GLB + JSON + atlas + manifest, sem Blender | provisória | round-trip não preservar aparência ou hierarquia |

## Quando criar um ADR

Crie um arquivo novo, em vez de reescrever um existente, quando a mudança:

- substitui uma decisão vigente ou altera contrato consumido por outra camada;
- remove de propósito uma abordagem ou um artefato, com o motivo que impede recriá-lo;
- troca de stack, de formato de exportação ou de representação de topologia;
- só pode ser validada por experimento e precisa registrar hipótese, métrica e critério de sucesso.

Correção de texto, detalhe de implementação dentro da decisão vigente e ajuste de capítulo não exigem ADR.

## Regras

1. Um fato tem um dono. O motivo da decisão fica aqui; cobertura e pendência ficam em [15-coverage](../15-coverage.md); navegação fica em [README](../README.md).
2. Status possíveis: `provisória`, `aceita`, `substituída por ADR-NN`, `rejeitada`. Nenhuma decisão passa a `aceita` sem evidência executada.
3. ADR substituído não é apagado: recebe o status e o link do substituto.
4. Número e arquivo são imutáveis depois de publicados; o título pode ser corrigido.
5. Experimento citado no ADR precisa existir em [provas](../provas/numeric_proofs.py) ou no roadmap, com protocolo e critério.
