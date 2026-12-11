# R16 progress (nota de retomada)
- Fase 0: concluída (49/49). Fase A: concluída (52/52; 3 testes novos + mutação registrada).
- Branch do gauntlet: `feat/r16-gauntlet-all-models` a partir de 7270ead (base confirmada por `git log --oneline -3`).
- Temporários (fora do repo, remover no fim): `/tmp/claude-1001/r16-gauntlet/` (harness vite :3011, screenshots, métricas)
  e o scratchpad antigo `/tmp/claude-1001/-home-raillen-Documentos-Projetos-retrocraft/814538fe-c97e-475e-bc27-3b1c1940e8e6/scratchpad`.
- Desvio registrado: a porta 3010 está ocupada pelo vite de outro projeto (`vehicle-craft`, PID 9847); não foi encerrado.
  O harness de captura roda em **127.0.0.1:3011** (strictPort), Chrome headless + SwiftShader via playwright-core.

## Ferramentas do gauntlet (fora do repo)
- `tools/metrics.mts <L>`: 14 presets × 3 tiers → tris, % do teto 3×, validation, determinismo (2 builds, cache limpo,
  `geometryHash`), máx. influências LBS, colisão em pose (`severe`), tris por grupo de parte; perfil frontal das 8 famílias
  (max z/rz em 16 alturas, vértices `head_*` com |x|<0,35·rx) e L1 par a par por tier.
- `tools/shoot.mjs <L>` + `tools/sheets.sh <L>`: 132 capturas por loop (14 presets × frente/perfil/face; 8 famílias ×
  face com cabelo/face careca/perfil careca; sólido e texturizado), folhas `L<n>_sheet_{presets,families,faces}_{solid,textured}.png`.

## Rubrica fixa (1–10, mesma régua em todos os loops)
Toda nota cita evidência (folha/captura + métrica/teste). Sem evidência → "não medido".

| Aspecto | Âncoras |
|---|---|
| A1 Silhueta sólida (frente/perfil) | 2 = só "boneco genérico"; 4 = humanoides leem, não-bípedes/centauro não; 6 = todos os 14 leem a classe (bípede, centauro, aranha, naga, robô); 8 = + traço de assinatura de cada preset legível em sólido; 10 = 8 + nenhum preset com parte que lê como primitiva crua (tubo/bastão/caixa) |
| A2 Rosto frontal sólido | 1 = sem traço; 3 = 1 traço (nariz *ou* órbita); 5 = órbitas + nariz; 7 = + boca + mandíbula/queixo; 9 = 7 também no perfil (nariz/queixo projetam); 10 = 9 em todas as famílias orgânicas |
| A3 Distinção das 8 famílias sem textura | mín. L1 par a par do perfil frontal: <0,25 → ≤3; 0,25–0,45 → 5; 0,45–0,6 → 7; ≥0,6 → 8; +1 se a folha de famílias em sólido mostra cada família distinta de frente; +1 se também de perfil |
| A4 Corpo | 2 = tudo tubo/caixa; 4 = bípede ok, centauro/naga/aranha primitivos; 6 = centauro com pernas equinas articuladas + junção sem interseção crua; 8 = 6 + bípede com planos/afunilamento articulado + mãos/pés estilizados; 10 = 8 + caudas/naga/aranha com volume próprio |
| A5 Orçamento | 14×3 dentro do teto 3× (obrigatório) e: (a) todos ≤2× (≤66,7% do teto); (b) barril+junção ≥ par de pernas no centauro; (c) torso ≥ 15% dos tris no bípede; (d) ≥55% dos vértices do crânio orgânico no hemisfério frontal (teste Fase A); (e) nenhuma parte "leg" > torso em preset bípede. Nota = 5 + 1 por critério (a–e) atendido |
| A6 Personalização | 10 − 2 por classe de falha medida: cabelo humano em família que não deveria ter (mechanical/reptilian); opção ignorada por família/preset; clipping/visível quebrado em captura; recipe válida que gera estado inconsistente |
| A7 Integridade | 10 − deduções: −1 por preset com colisão `severe` em pose (máx. −3); −3 por falha de validation/determinismo/LBS>4; −4 se lint/test/build falhar |

## Loop L0 — baseline (antes de qualquer edição)
Evidência: `shots/L0/*` (132 capturas), `L0_sheet_presets_solid.png`, `L0_sheet_families_solid.png`, `L0_sheet_faces_solid.png`,
`metrics/L0.json`; `npm run lint` pass; `npm test` 52/52 pass.

| Aspecto | Nota | Evidência |
|---|---|---|
| A1 | 4 | presets_solid: centauro = caixa + colunas + bastão; naga = tubo fino; automaton lê como humanoide liso |
| A2 | 3 | faces_solid/families_solid: ovo com nariz-espinho; órbitas fracas; sem boca/mandíbula legível |
| A3 | 3 | L1 human–elf = 0,193 (todos os tiers); feline/mechanical leem como ovo humano em families_solid |
| A4 | 4 | presets_solid: pernas equinas colunares, cauda bastão; bípede de tubos redondos |
| A5 | 7 | metrics/L0: 14×3 ≤ 34% do teto (a ✓); centauro chassi 96 < par de pernas 260 (b ✗); humanoid torso 176/2004 = 8,8% (c ✗); teste Fase A frontal ✓ (d); minotaur perna 204 > torso 176 (e ✗) → 5+2 = 7 |
| A6 | 8 | robô e réptil aceitam cabelo humano (`isHairBlockedByHeadFamily` só bovine) |
| A7 | 7 | validation/determinismo/LBS ok em 42 builds; colisão `severe` em heroic-knight, cyclops-warden, automaton-frame (−3) |

## Referências de pesquisa (só conceito/medida; nada copiado, nada embutido)
| Fonte | Conceito/medida aproveitada |
|---|---|
| UMN Extension, *Conformation of the horse* — https://extension.umn.edu/agriculture/animals-and-livestock/horse/conformation-of-the-horse | ombro e quartela 40–55°; altura da cernelha ≈ comprimento do corpo |
| Wikipedia, *Pastern* — https://en.wikipedia.org/wiki/Pastern | quartela dianteira 47–55° |
| Mad Barn, *Evaluating horse conformation* — https://madbarn.com/evaluating-horse-conformation/ | eixo casco–quartela 45–50°; corpo em terços (paleta/barril/garupa) |
| Canadian Pony Club (PDF) — https://canadianponyclub.org/documents/145211072891.pdf | ângulo do jarrete 155,5–165,5° (ideal 159°); parede do casco ~48° |
| U. Arkansas FSA3029 — https://www.uaex.uada.edu/publications/pdf/FSA3029_2020.pdf | quartela traseira mais longa e mais íngreme que a dianteira |
| Omega Fields, *Conformation: form to function* — https://www.omegafields.com/blog/conformation-form-to-function/ | ponta do jarrete na altura da castanha dianteira |
| onelearning, *Human skull dimensions* — https://onelearning.blog/human-skull-dimensions-measurements-variation-68268 ; Wikipedia *Cephalometry* | crânio C 180–195, L 135–150, A 130–140 mm; índice cefálico 75–80 |
| JPTCP 2026 — https://jptcp.com/index.php/jptcp/article/download/12737/11871/24659 | C 178,4 / L 138,8 / A 133,6 mm (amostra) |
| Wikipedia *Artistic canons of body proportions*; gridmakerpro *Portrait face guide* — https://gridmakerpro.com/grids/artist-guides/portrait-face-guide/ | marcos em cabeças (queixo 1, mamilos 2, umbigo 3, virilha 4, joelho 6); linha dos olhos na metade da cabeça; terços faciais; 5 larguras de olho |
| Spellfist, *PS1 low-poly guide* — https://spellfist-3d.tumblr.com/post/615902900826390528/guide-to-that-elusive-ps1-pixelated-lowpolybut | personagem PS1 ~500 tris (Vagrant Story); 4–8 lados por membro |
| sculpty.ai, *Low-poly character model* — https://sculpty.ai/blog/low-poly-character-model | concentrar detalhe onde o olho vai; mãos "luva"; loops suficientes nas articulações |
| Polycount #213340 — https://polycount.com/discussion/213340/how-to-make-a-hard-surface-low-poly-for-baking-easily | hard-surface: chanfro/bevel + normais por face |
| Varsity Tutors, *flat vs smooth shading* | flat shading = uma normal por face (vértices duplicados por face) |

## Loop L1 — Fase B (centauro)
Lote: barril em 13 estações (peito → cernelha → costelas → lombo → garupa → ponta da nádega) em todos os tiers, radial 1,25×;
peça nova `body_centaur_junction` (cintura humana → linha do quadril → afundada no barril); pernas equinas com antebraço/gaskin,
carpo/jarrete pontudos, tendão posterior no cânion, boleto com ergot; casco+quartela num loft inclinado (dianteiro 0,78, traseiro 0,66
de avanço por altura ≈ quartela traseira mais íngreme); cauda = sabugo curto + leque de crina profundo no perfil.
Evidência: `shots/L1/*`, `L1_sheet_*`, `metrics/L1.json`; `npm run lint` pass; `npm test` 55/55 pass.
Diff de métricas L0→L1: só o centauro mudou (ps1 2046→2278, n64 3434→3582, retro 5118→5458); válido, determinístico, LBS ≤3, sem colisão nova.

Testes de gate novos (mutação registrada: mutado → falha; restaurado → passa):
- `R16 B: barrel outweighs the two largest legs` — mutação radial 0,75× → falha "ps1: barrel 204 tris < leg pair 260".
- `R16 B: junction overlaps barrel and torso` (paridade de raio) — mutação junção erguida acima do dorso → falha "50% buried".
- `R16 B: tail hair fan radius >= 18% of chain` — mutação cauda fina → falha "ps1: 0.066 of chain < 0.18".

| Aspecto | L0 | L1 | Evidência |
|---|---|---|---|
| A1 | 4 | 4 | `L1_centaur-ranger_side_solid.png` lê centauro; naga ainda tubo, automaton humanoide liso → âncora 6 não atingida |
| A2 | 3 | 3 | sem mudança de cabeça (faces idênticas; métricas de perfil iguais) |
| A3 | 3 | 3 | L1 human–elf = 0,193 (inalterado) |
| A4 | 4 | 6 | `L1_centaur-ranger_side_solid.png` (joelho/jarrete/boleto/casco, barril com peito); teste de junção; bípede ainda tubular → não 8 |
| A5 | 7 | 8 | critério (b) agora ✓ nos 3 tiers (teste de barril); (c) e (e) ainda ✗ |
| A6 | 8 | 8 | sem mudança |
| A7 | 7 | 7 | colisões severas inalteradas (knight, cyclops, automaton); lint/test pass |
Sem regressão. Ganho: A4 +2, A5 +1.
