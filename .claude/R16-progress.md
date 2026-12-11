# R16 progress (nota de retomada)
- Fase 0: concluída (49/49). Fase A: concluída (52/52; 3 testes novos + mutação registrada).
- Branch do gauntlet: `feat/r16-gauntlet-all-models` a partir de 7270ead (Fase B, 90f6c7f); continuação em `feat/r16-gauntlet-loop2` a partir de 90f6c7f.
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

## Loop L2 — Fase C (cabeça mecânica hard-surface) — branch `feat/r16-gauntlet-loop2` sobre 90f6c7f
Retomada do WIP preservado em f3335e4 (delegado anterior morreu por rate limit com 57/58; gate do visor falhando).
Lote: `src/geometry/mechanicalHead.ts` (casco facetado em 8 estações, 3 vértices por triângulo com normal da face; placa facial
recuada 0,06; fenda do visor recuada 0,2 na mesma banda `computeMechanicalVisorBand` que o atlas pinta; degrau do queixo; grade;
orelha mecânica = pod octogonal + antena facetados); tabela `mechanical` removida de `skull.ts`; cabelo **e barba** bloqueados em
mechanical/reptilian (`isHairBlockedByHeadFamily`, `isFacialHairBlockedByHeadFamily`; UI com motivo; atlas não pinta barba);
casco recebe da pele só o brilho (`skinLuma` + metal), nunca o matiz; contorno da placa só entre o degrau do queixo e a costura da testa.
Correção no mesmo loop (bug pré-existente achado pelo controle positivo do teste): a barba 3D nunca era gerada em preset porque
`style.faceMask` vem `undefined` e `heads.ts` exigia `=== 'none'` → `(faceMask ?? 'none') === 'none'`. Afetava 4 presets
(four-arm-monk, arcane-mage, heroic-knight, centaur-ranger: barba escolhida e ignorada).
Evidência: `shots/L2/*` (132), `shots/L2b/*` (4 presets com barba), `L2_sheet_*`, `L2_mech_cmp.png`, `L2_mface2.png`,
`L2b_beards.png`, `metrics/L2.json`, `metrics/L2b.json`; `npm run lint` pass; `npm test` 59/59 pass.

Tris antes/depois (ps1 / n64 / retro-hd), só presets que mudaram:
- automaton-frame 1826→1986 / 3050→3098 / 4576→4456 (27,7→30,1 / 18,5→18,8 / 12,7→12,4 % do teto 3×).
- barbas que passaram a existir: four-arm-monk +36, arcane-mage +114, heroic-knight +64, centaur-ranger +64 tris em cada tier.
- máximo do lote: 35,5 % do teto (centaur ps1). Validation, determinismo e LBS ≤3 inalterados; colisões `severe` iguais ao L1.

Testes de gate novos (mutação registrada contra 90f6c7f em worktree temporária, já removida; restaurado → passa):
- `R16 C: >=80% ... flat-shaded` — estado antigo: "ps1-authentic/mechanical: faceted share 0.0% < 80%". Medido hoje: 83–91 % com
  orelhas orgânicas, 100 % do casco (`tools/facet.mts`).
- `R16 C: mechanical and reptilian heads emit no hair` — estado antigo: "mechanical/ps1-authentic: hair parts emitted"; mutação do
  gate da barba: "mechanical/ps1-authentic: beard emitted"; sem o fix do `faceMask`: "human: beard missing (control)".
- `R16 C: the visor slot is carved >=12% of rz` (ray cast em +Z na banda do visor) — estado antigo: "2/-0.08/ps1-authentic: slot depth
  0.072 rz < 0.12"; hoje 0,173 rz.
- `R16 C: a mechanical hull takes brightness, not hue` — mistura antiga pele×metal: "80.9% of the face tile carries the skin hue".

| Aspecto | L1 | L2 | Evidência |
|---|---|---|---|
| A1 | 4 | 4 | `L2_automaton-frame_front_solid.png` lê robô na cabeça; naga ainda tubo → âncora 6 não atingida |
| A2 | 3 | 3 | rosto mecânico ganhou fenda real (0,173 rz, `L2_mface2.png`), mas a âncora mede os rostos orgânicos, inalterados |
| A3 | 3 | 3 | `metrics/L2b.json`: human–elf 0,193 nos 3 tiers (inalterado) |
| A4 | 6 | 6 | sem mudança de corpo |
| A5 | 8 | 8 | (a) máx. 35,5 % ✓; (b) ✓; (c) humanoid torso 8,8 % ✗; (d) ✓; (e) minotauro perna > torso ✗ |
| A6 | 8 | 10 (provisório) | classes medidas e fechadas: pelo humano em mech/rept (cabelo + barba, teste R16 C) e opção ignorada (barba em 4 presets, `L2b_beards.png`, sem clipping visível). Clipping e receita inconsistente ainda não auditados nos 14 presets: nota **não conta para parada** até a auditoria A6 |
| A7 | 7 | 7 | colisões `severe` inalteradas (knight, cyclops, automaton); lint/test pass; validation/determinismo/LBS ok |
Sem regressão. Ganho: A6 +2 (provisório). Gates da Fase C (§3): facetado ≥80 % ✓, sem cabelo ✓, sem tom de pele ✓.
Limitações: sem colar/pistões de pescoço (`neckR` fora de `morph.metrics`); sobrancelhas e marca facial "X" continuam pintadas
no casco (design do atlas, não alterado); orelha orgânica em cabeça mecânica é opção do usuário e baixa o facetado do crânio para
83–91 %; o teste de cor de vértice cinza já passava antes (só o teste de matiz do atlas discrimina); `garments.ts:2525` também
compara `faceMask !== 'none'` com `undefined` (desloca o protetor nasal 0,06 rz) e não foi alterado para não mexer no knight.

## Loop L3 — Fase D (perfis de família + política de cabelo/barba)
Lote: `skull.ts` (tabela `elf` em perfil "grego": testa contínua ao dorso nasal, sem prateleira de sobrancelha, boca recuada,
queixo fino projetado; tabela `feline`: queixo pequeno recuado, *stop* fundo entre os olhos, testa em domo); `heads.ts` (focinho
felino `0,5 + 0,2·snoutLength` — a ponta sai a 1,10 rz no snoutLength 0, antes enterrada a 0,94; focinho reptiliano achatado
0,26→0,19 ry); `headgearRules.ts` (`enforceHeadgearConstraints` também zera `facialHair` em mechanical/reptilian).
Política R12 mantida: **importação preserva** campos explícitos (recipeValidation não muta), **geometria ignora**, **UI trava com
motivo**, **autoria limpa** (randomize e troca de família na UI passam por `enforceHeadgearConstraints`).
Tentativa revertida no mesmo loop: fenda inferior "almofadas de bigode" no focinho felino (`profileMod`) — sem efeito visível em
ps1 (6 segmentos radiais), removida para não deixar código morto.
Evidência: `shots/L3/*` + `shots/L3b/*` (132 cada), `L3_sheet_*`, `L3_fam_grid.png`, `L3_cmp_elf_feline.png`,
`L3_cmp_elf_presets.png`, `L3b_snouts.png`, `L3b_naga.png`, `L3_cmp_beards.png`, `metrics/L3.log`, `metrics/L3c.log`;
`npm run lint` pass; `npm test` 61/61 pass.

Duas réguas de perfil (a A3 usa o **mínimo** das duas):
- legada `tools/metrics.mts` (vértices |x|≤0,35 rx, bin vazio = −1): L2b human–elf 0,193 → L3 mínimo 0,669 (ps1 human–feline;
  human–elf 0,671 nos 3 tiers).
- nova `tools/profile.mts` = teste D (ray cast +Z em x = cx, 16 alturas fixas, sem hit = 0; idêntica nos 3 tiers porque a coluna
  θ=0 e as estações existem em todo tier): antes human–elf 0,280, human–feline 0,577 → depois mínimo 0,841 (human–feline),
  human–elf 0,868, orc–reptilian 1,337.

Tris: nenhuma linha de preset mudou (`metrics/L2b.log` × `metrics/L3c.log` sem diff em tris, validade, determinismo, LBS e
colisões). Elf e feline mantêm o número de estações; nenhum preset felino existe.

Testes de gate novos (mutação registrada; restaurado → passa):
- `R16 D: every pair of the 8 head families differs by L1 >= 0.6 in the 16-height midline profile` — M1 (tabela `elf` antiga):
  falha com human–elf ≈ 0,280 < 0,6.
- `R16 D: authoring clears hair and beard on mechanical/reptilian, recipe import keeps them untouched` — M2 (sem a limpeza de
  `facialHair` em `enforceHeadgearConstraints`): falha; controle feline com barba mantém a barba.

| Aspecto | L2 | L3 | Evidência |
|---|---|---|---|
| A1 | 4 | 4 | sem mudança de corpo |
| A2 | 3 | 3 | perfil elfo/felino projeta nariz e queixo (`L3_fam_grid.png`, linha 2), mas órbita e boca seguem sem leitura em sólido → âncora 5 não atingida |
| A3 | 3 | 9 | mín. das réguas 0,669 (≥0,6 → 8); +1 perfil: as 8 famílias distintas em `L3_fam_grid.png` linha 2; **sem** +1 frente: felino e réptil leem como o mesmo "nariz-bola" de frente e humano×elfo difere só no queixo |
| A4 | 6 | 6 | sem mudança de corpo |
| A5 | 8 | 8 | métricas idênticas a L2b |
| A6 | 10 (prov.) | 6 | **correção de leitura do L2, não regressão do L3** (`L2b_*` ≡ `L3_*` nesses presets, `L3_cmp_beards.png`): barba curta flutua à frente da boca (anel 1 em z = 1,215 rz na linha da boca contra rosto 0,94 rz → ~0,27 rz; centaur-ranger, heroic-knight) = visual quebrado (−2); goatee do four-arm-monk enterrada (frente 0,92 rz < rosto orc 1,03 rz) = opção ignorada (−2). Causa única: a barba usa offsets fixos de `cz`, não `SkullSurface.frontZ` |
| A7 | 7 | 7 | colisões `severe` inalteradas; lint/test pass |
Sem regressão causada pelo lote. Ganho: A3 +6. Gates da Fase D: distinção L1 ≥0,6 em todos os pares ✓ (teste D); política de
cabelo/barba em UI/randomize/recipeValidation/headgearRules ✓ (teste D de autoria + teste C de geometria).
Limitações: focinho felino ainda lê como bola de frente; nariz largo/chato do orc (§2.3) não feito; barba ancorada à superfície
fica para a auditoria A6.
