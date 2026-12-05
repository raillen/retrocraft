# Rigging, skinning, Spore e locomoção

**V — precedentes acadêmicos.** [Baran e Popović (2007)](https://dspace.mit.edu/entities/publication/02216671-1424-4552-a2d3-74cec29e2062) descrevem adaptar um esqueleto genérico à mesh e calcular attachment por difusão. [Kavan et al. (2008)](https://users.cs.utah.edu/~ladislav/kavan08geometric/kavan08geometric.html) descrevem blending de dual quaternions. [Aristidou e Lasenby (2011)](https://www.sciencedirect.com/science/article/pii/S1524070311000178) apresentam FABRIK. Como conhecemos a anatomia antes da mesh, gerar o esqueleto diretamente é mais simples que extrair esqueleto de mesh arbitrária; auto-rigging externo é fallback.

| Técnica | Aplicação | Custo e limitações |
|---|---|---|
| FK | pose hierárquica por ângulos e transformações locais | O(bones), pés deslizam sem constraint |
| IK analítica de 2 bones | perna humana, braço | custo baixo, pole vector e limites |
| FABRIK | tentáculo, cadeias longas, múltiplos segmentos | O(iterações×bones), impor limites e pole |
| CCD | cadeia IK por rotações sucessivas | barato, pode oscilar, respeitar limits |
| LBS | soma ponderada de matrizes, glTF convencional | baixo, colapso e candy wrapper |
| DQS | combinar dual quaternions rigid transforms | médio, evitar colapso em torção; escala não uniforme e export exigem cuidado |
| Heat/diffusion | suavizar pesos sobre superfície | custo de solve offline; barreiras e região evitam vazamento |
| Geodesic voxel | pesos por caminho em volume voxelizado | custo de voxelização; avaliar para mesh importada |
| Peso paramétrico | função de anel/segmento conhecida | baixo e determinístico; junções exigem blend regional |
| Rigid segmented | placas, esqueleto, estilo retro específico | barato; gaps se contato mal construído |

LBS: `p' = Σ w_i (globalPose_i * inverseBind_i) p`, com pesos finitos, não negativos, normalizados e índices válidos. Limitar a quatro influências para baseline exportável, sem descartar peso importante em articulação; verificar soma após truncamento. ID de bone vem de `nodeId/jointRole`, índice é tabela compilada local. Fazer bone de raiz, transformação bind pose e skeleton hierarchy independentes do renderer. Não reutilizar índice humanoide fixo. Para evitar bleed entre braços próximos, calcular weights apenas dentro do subgrafo de influência e usar loops de transição no torso. DQS pode ser opção de viewport; export para LBS precisa comparar deformação ou bake.

### Spore
O trabalho de Hecker e colaboradores, [SIGGRAPH 2008](https://chrishecker.com/Real-time_Motion_Retargeting_to_Highly_Varied_User-Created_Morphologies) ([DOI](https://doi.org/10.1145/1399504.1360626)), documenta retargeting baseado em representação não presa à morfologia específica, preservando características da animação e adaptando locomoção à criatura. Isso é evidência de animação adaptável, não prova de algoritmo interno de pintura, skinning ou modelagem. Não foi localizada/inspecionada nesta rodada uma fonte primária equivalente para todos esses subsistemas; pesquisar palestras técnicas, patentes e documentação específica numa próxima etapa.

**P:** adaptar esse princípio usando objetivos semânticos e contatos, não canais de osso humanoide. `LocomotionCapabilities`: conjunto de `supportChains`, `reachChains`, `flightChains`, `tailChains`, `canWalk`, `canJump`, `canSlither`, `canFly`. Controllers geram targets por capability. Se anatomia não oferece salto, UI desabilita e explica ou oferece movimento equivalente (impulso de cauda, voo), sem fingir uma animação bípede. Uma perna pode ter hopping, suporte artificial ou ficar incompatível com caminhada convencional.

```text
for supportChain in morphology.supportChains:
    phase = (time * cadence + phaseOffset[supportChain.id]) mod 1
    if phase < dutyFactor:
        target = storedGroundContact  # mundo, pé travado
    else:
        target = swingArc(previousContact, nextContact, phase)
    solveIK(supportChain, target, pole, jointLimits)
updatePelvisAndBalance(supportPolygon, centerOfMass)
applySecondaryMotion(hair, tail, garments)
validateCollisions()
```

Idle: respiração, transferência leve de peso, micro movimentos sem jitter contínuo. Walk: duty factor inicial 0.6, fase alternada 0.5 para bípede; corrida 0.4 e breve fase aérea; salto com antecipação, impulso, arco e aterrissagem. Números são parâmetros propostos, não medições biomecânicas. Quadrúpedes e aracnídeos usam fases por cadeia, padrões alternados com avaliação de estabilidade. Para chibi: cadência mais alta, passada curta; gigante/minotauro: cadência menor e impacto aparente. Braços extra podem ter fase compensatória e targets independentes; não duplicar ângulo cegamente.

Polígono de suporte é o fecho convexo dos pontos de contato no chão; comparar projeção do centro de massa em fases quase estáticas. Durante corrida/salto, critérios dinâmicos substituem estabilidade estática. Quantizar amostragem visual opcionalmente (ex.: 12 ou 15 fps), mantendo tempo de simulação e export configurável a 30/60 fps. Validar pé travado, alcance, descontinuidade da pose no loop, penetração e velocidade de raiz. Uma animação gerada offline em frames pode ser baked para glTF; runtime procedural é manifest opcional.

> **Nota de reconciliação (05/12/2026 — R0 / R13b):** Na implementação verificada (`V`) em `src/domain/types.ts` e `src/animation/locomotion.ts`, `LocomotionCapabilities` declara `{ bodyPlan, supportLimbCount, armPairCount, hasTail, hasHorns, hasWings, isDigitigrade, centerOfMassY, totalHeight, walkPace }`, com cadências a 24 fps (`WALK_CYCLE_24FPS`: `16/24/32/40` quadros) e solver analítico de IK de 2 ossos (`solveTwoBoneLegIK`) para travamento de contato com o solo (`y = 0`) durante a fase de apoio.

