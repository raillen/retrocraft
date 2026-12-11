# R16 — Remodelagem anatômica de produção (cabeças, rosto, centauro, corpo)

Brief técnico para o agente executor. Autor do diagnóstico: sessão principal (engenharia 3D/CG).
Repositório: `/home/raillen/Documentos/Projetos/retrocraft`. Leia `AGENTS.md` antes de tudo e siga-o.

---

## 0. Estado de partida (não descarte nada disto)

O working tree tem mudanças **não commitadas** que fazem parte da base:

- `src/adapters/three/ps1Material.ts`: correção do `noperspective` (WebGL2). Não reverter.
- Centauro (primeira passada): `src/morphology/proportions.ts` (`CENTAUR_PROPORTIONS`, `resolveCentaurBody`),
  `src/morphology/graph.ts`, `src/geometry/body.ts` (chassi por estações + anéis equinos de perna),
  `src/domain/presets.ts` (altura 2,16), `src/core.test.ts` (teste "Centaur: equine proportions…").
- `CENTAUR_PROPORTIONS` tem um comentário `// TODO(human)`: o usuário não escolheu. **Mantenha 0,56 e 1,75**
  e troque o marcador por um comentário normal ("valores de design dentro da faixa das fontes").
- Teste R14 falha por erro de digitação: `arachnid-weaver` → o id real é `drider-weaver`. Corrija.

Baseline: `npm run lint` pass; `npm test` 48/49 (só R14 falha pelo id).

Não faça commit. Não troque stack, renderer ou formato (exigiria ADR). Sem `Math.random()`. Sem malha pronta,
Blender ou IA de imagem. Código e identificadores em inglês; documentação em português.
Disco do host em 91%: nada de artefato pesado; builds temporários fora do repo.

---

## 1. Diagnóstico (medido nesta sessão — `E`)

### 1.1 Cabeça: a raiz do problema
- `src/geometry/heads.ts` constrói o crânio de **toda** família orgânica (human, elf, orc, feline, reptilian,
  mechanical) como **um único loft vertical de 9 anéis** com `headRadial` segmentos **uniformes** (18 no tier
  médio). Só `bovine` (`buildBovineHeadGeometry`) e `skeletal` (`buildSkeletalSkullGeometry`) têm geometria própria
  — e são justamente as duas que "leem" visualmente.
- Os traços do rosto são modulações gaussianas de 2–15% do raio (`makeFaceMod`). Com 18 segmentos uniformes,
  ~60% dos vértices ficam em laterais e nuca; a frente não tem amostragem para formar planos.
- Em modo sólido (sem textura) a cabeça humana é um **ovo**: frente e nuca indistinguíveis, nariz ilegível, sem
  órbitas, sem mandíbula; de perfil, crânio esférico sem projeção de nariz/queixo. **O rosto existe só na textura.**
- `headStacks` existe em `DetailSegments` mas **não é usado** (anéis fixos em 9).
- Humano, elfo e orc renderizam praticamente idênticos (elfo = mesmas formas + orelhas). Felino e réptil = rosto
  humano + "tubo" de focinho colado + textura (escamas/bigodes) + **cabelo humano**.
- `isHairBlockedByHeadFamily` só bloqueia `bovine`: o **robô recebe cabelo humano e pele humana**.
- Mecânico: o mesmo ovo orgânico com `exponent 0.62`, normais suaves, visor/grade/faixas **pintados** no atlas,
  e pods de orelha. Não há superfície dura, painéis, recuo de visor, placa de mandíbula.

### 1.2 Distribuição de triângulos (tier N64/Dreamcast)
| Preset | Corpo (torso) | Membros | Cabeça | Roupas |
|---|---|---|---|---|
| humanoid-ps1 (3.256) | 9% | 26% | 14% (crânio 446, uniforme) | 32% |
| centaur-ranger (3.242) | 16% (barril 224) | 44% (cada perna 234) | 13% | 12% |
| automaton-frame (4.296, retro-hd) | 11% | 31% | 13% | 36% |

O dossiê (§3.3) manda: torso MAIS · cabelo ALTO (silhueta) · braços+mãos ALTO · cabeça BAIXO (textura resolve,
**mas a frente do rosto precisa de densidade**) · pernas BAIXO. No centauro, **uma perna tem mais triângulos que o
corpo equino inteiro** — invertido.

### 1.3 Corpo bípede
- Cada parte é um tubo de loft independente (torso 11 estações, braços, pernas) — sobreposição é válida em PS1,
  mas os perfis são quase circulares e uniformes: membros "cano", mãos "luva", pescoço cilindro comprido.
- Os comentários de `body.ts` prometem tanquinho, linha alba, cinto de Apolo, serrátil — **microdetalhe que 8–14
  segmentos radiais não conseguem mostrar**. Sobra intenção, falta topologia; isso pertence à textura/cor de vértice.

### 1.4 Centauro (após a 1ª passada)
- Proporções de massa corrigidas (cernelha 0,54 da altura; barril 1,87× o torso; jarrete atrás do quadril).
- Ainda ruim: pernas leem como **colunas** (7 anéis quase circulares); junção cintura humana → peito equino é
  uma interseção crua; cauda é um bastão fino; rosto = rosto humano genérico com orelha de elfo.

---

## 2. Diretrizes de engenharia (o "como")

### 2.1 Princípios
1. **Silhueta e planos primeiro, textura depois.** Em modo sólido, sem textura, cada família tem que ser
   reconhecível de frente e de perfil a 64 px de altura de cabeça. Esse é o critério de aceite.
2. **Dados, não ternários.** Substitua as cadeias `family === … ? … :` por **tabelas de perfil por família**
   (estações com altura, raios, avanço em Z, expoente, modificadores), no mesmo padrão já usado no chassi do
   centauro (`stations` em `buildCentaurChassis`). Uma tabela por família; o builder é um só.
3. **Uma fonte de verdade por medida.** Proporções que osso e malha compartilham vão para `morphology/`
   (como `resolveCentaurBody`). Geometria não reinventa números da morfologia.
4. **Densidade onde o olho olha.** Amostragem angular **não uniforme** no crânio: ~60% dos segmentos no hemisfério
   frontal (±75° do eixo +Z). Mesmo orçamento, rosto com planos.
5. **Luz assada barata (dossiê §22):** escureça a cor de vértice em órbitas, sob a sobrancelha, sob o nariz, sob
   a mandíbula, axilas e virilha (AO procedural a partir das mesmas funções de forma). O pipeline já exporta AO por
   vértice. Isso dá volume em PS1 sem PBR.
6. **Duro é duro.** Superfície mecânica usa **normais facetadas** (vértices duplicados por face via
   `addVertex`/`addTriangle`, ou `addBox`) e skin rígido (1 osso). Orgânico continua suave.
7. **Orçamento — decisão do usuário (07/12/2026):** pode estourar o orçamento atual em **até 200%**, ou seja,
   teto de **3×**: `triangleBudgetMax` passa de 2.200 / 5.500 / 12.000 para **6.600 / 16.500 / 36.000**, em
   `src/domain/profiles.ts` (tiers **e** render profiles que declaram teto). Registre a decisão, com data e o motivo
   ("o usuário aceita o custo; continua leve"), no `15-coverage` e na linha R16 da especificação. Não reescreva os
   números históricos do dossiê; eles continuam como referência de fidelidade PS1.
   **Meta prática ≤ 2×**; o excedente vai **só onde lê** (frente do rosto, mãos, pernas e barril do centauro,
   junções). Não suba segmentos uniformemente: mais segmentos num ovo continuam sendo um ovo. Continue retirando
   triângulos de onde não leem (nuca, interior de pernas, microdetalhe).
8. **Coerência textura ↔ geometria.** Se a amostragem angular do crânio mudar, o mapeamento UV do rosto tem que
   continuar colocando os olhos pintados dentro das órbitas e a boca sobre a boca (`computeFaceUvEyes`,
   `ATLAS_REGIONS.face`). Prefira **u proporcional ao ângulo real** (não ao índice), ou atualize o pintor junto —
   e cubra com teste.

### 2.2 Cabeça — topologia base (todas as famílias orgânicas)
- Crânio com proporção real: largura < profundidade (crânio humano ≈ 15,5 cm largo × 19,5 cm fundo × 23 cm queixo→vértice).
  Occipital projetado para trás; testa com plano; nuca não é cilindro.
- Estações (de baixo para cima) com planos explícitos: queixo (mento), mandíbula com **ângulo goníaco** legível,
  barril da boca (pré-maxila avançada), plano zigomático, órbita **recuada** com prateleira de sobrancelha
  sobressaindo, glabela, testa, calota.
- Nariz como **cunha/prisma** integrada (raiz entre as órbitas, dorso, ponta, asas), projeção ≥ 12% de `rz` no
  humano; não um tubo de 4 anéis colado.
- `headStacks` passa a ser usado (ou removido se a tabela de estações o substituir — sem campo morto).

### 2.3 Famílias — silhueta-alvo
| Família | O que tem que ler em sólido |
|---|---|
| human | baseline com planos: órbitas, nariz, boca, queixo, mandíbula |
| elf | rosto mais longo e estreito, queixo fino, maçãs altas, órbitas amendoadas, orelha longa (já existe) |
| orc | testa baixa, prateleira supraorbital pesada, mandíbula larga e quadrada, prognatismo, nariz largo e chato, **presas inferiores visíveis por padrão**, pescoço grosso |
| feline | focinho **integrado** (almofadas de bigode + queixo + trufa triangular), não tubo; olhos maiores e mais laterais; orelhas de gato no topo-lateral do crânio |
| reptilian | cabeça vira **cunha**: topo achatado, focinho contínuo com a mandíbula (linha da boca ao longo da mandíbula), escamas supraoculares, olhos laterais; sem nariz humano; **sem cabelo humano** (crista/espinhos opcionais) |
| bovine | já dedicado: revisar proporção focinho/crânio e a leitura frontal; manter |
| skeletal | já dedicado: revisar mandíbula e órbitas; manter |
| mechanical | **superfície dura**: casco octogonal/chanfrado, placa facial recuada, fenda de visor (sulco real na geometria) com olhos como slot emissivo, placa de mandíbula/grade separada, pods laterais, colar/pistões de pescoço; normais facetadas; paleta metálica; **sem cabelo e sem pele** por padrão |

Política de cabelo: `isHairBlockedByHeadFamily` passa a bloquear `mechanical` e `reptilian` (além de `bovine`).
Atualize junto: UI (`FaceTab` locks), `randomize`, `recipeValidation` (sem mutação silenciosa — siga o padrão R12),
`headgearRules`. Felino mantém cabelo.

### 2.4 Centauro completo
- **Pernas equinas reais**: perfis assimétricos frente/trás por segmento (antebraço triangular de perfil, canela
  estreita de lado e funda de frente-trás com tendão atrás, boleto saliente, quartela inclinada ~55°, casco com
  parede frontal inclinada e base mais larga). Jarrete angular (ponta para trás). Coxa/gáscon traseiro com massa.
- **Reequilibrar orçamento**: menos segmentos radiais nas pernas (são finas), mais estações/segmentos no barril e
  na garupa. Meta: barril+junção ≥ triângulos de um par de pernas.
- **Junção humano→cavalo**: loft de transição da cintura humana ao peito equino (peitoral do cavalo sobe e envolve
  o abdômen humano), sem interseção crua visível. Teste: nenhum gap entre o anel inferior do torso e o chassi.
- **Cauda**: volume de crina (doca curta + leque de pelo que alarga e cai), cor do cabelo; não bastão.
- **Rosto**: herda o trabalho de cabeça (elf/human). Nenhum caso especial além disso.
- Manter `resolveCentaurBody` como fonte única; manter o teste de razões existente passando.

### 2.5 Corpo bípede
- Perfis com **planos** (expoente de superelipse < 1 no tronco: peito plano, costas, lateral), cintura e caixa
  torácica legíveis; deltoide como tampa do braço sobreposta; pescoço mais curto e com trapézio.
- Membros com **afunilamento articulado**: articulações (cotovelo, joelho, pulso, tornozelo) são os pontos mais
  estreitos; antebraço largo perto do cotovelo; panturrilha alta e atrás; coxa com massa frontal.
- Mãos e pés em bloco estilizado (1,1–1,2× o anatômico, regra PS1), polegar destacado; sem dedos individuais no
  tier PS1.
- Remover microdetalhe que não lê (gomos, linha alba) da geometria; mover para cor de vértice/atlas.
- Gate: marcos do cânone de 8 cabeças (dossiê §4) para o arquétipo `realistic` — queixo 1, mamilos 2, umbigo 3,
  virilha 4, joelho 6 — com tolerância de ±0,25 cabeça.

---

## 3. Fases (faça em ordem; lint + testes verdes ao fim de cada uma)

| Fase | Entrega | Gate de aceite (testes novos em `core.test.ts`) |
|---|---|---|
| 0 | Correções de base: id do R14, `TODO(human)` do centauro, tetos de orçamento 3× em `profiles.ts` (+ descrições/rótulos de UI que citam "≤ 5.500 tris" etc., + testes que dependem deles) | 49/49 verdes |
| A | Infra da cabeça: tabela de estações por família + amostragem angular frontal + AO de vértice no rosto + UV coerente | ≥55% dos vértices do crânio no hemisfério frontal (orgânicos); nariz projeta ≥12% `rz` (human); olhos pintados caem sobre as órbitas |
| B | Centauro completo (pernas, junção, cauda, orçamento) | teste de razões existente + barril ≥ par de pernas em tris + junção sem gap + cauda com largura mínima |
| C | Mecânico hard-surface | ≥80% dos triângulos do crânio com normal facetada; sem cabelo; sem tom de pele na cor de vértice do crânio |
| D | orc, feline, reptilian + política de cabelo; revisão leve de bovine/skeletal | **distinção de família**: perfil frontal (max Z em 16 alturas, normalizado) com distância L1 entre quaisquer duas das 8 famílias acima de um limiar |
| E | Corpo bípede | marcos do cânone ±0,25 cabeça; participação do torso nos tris sobe; mãos/pés dentro da escala estilizada |
| F | Documentação | ver §5 |

Em **todas** as fases: os 14 presets × 3 tiers dentro do orçamento novo (3×; reporte quanto de cada teto foi usado); `validation.passed`; determinismo (mesma
seed → mesmo `geometryHash`); LBS ≤ 4 influências; teste de colisão em pose segue passando. Se um teste antigo
quebrar por mudança legítima de forma, ajuste o teste **explicando o porquê** no relatório — nunca afrouxe para
passar.

Cada teste novo tem que **reprovar o estado anterior** (faça a checagem de mutação: reverta a mudança, rode, veja
falhar, restaure) e registre isso no relatório.

---

## 4. Verificação visual

Há um dev server do RetroCraft em `http://localhost:3010` (a porta 3000 é de outro projeto do usuário — não use).
Se você tiver as ferramentas de navegador, verifique cada fase em modo **sólido** (`2·Sol`) e texturizado, de
frente e perfil, câmera `face` para cabeças. Seletores são `<select>` React: para trocar valor via JS use o setter
nativo de `HTMLSelectElement.prototype.value` + evento `change`. A família de cabeça fica em
Rosto → "Crânio, Espécie e Mandíbula". Se não tiver navegador, diga isso no relatório e apoie-se nos gates numéricos.

---

## 5. Documentação (dono do fato, sem duplicar)

- `docs/especificacao/RetroCraft_Especificacao_Tecnica_Completa.md`: nova linha **R16** na tabela de refatorações.
- `docs/04-geometry.md` (crânio por estações, amostragem frontal, hard-surface), `docs/05-face-hair.md` (famílias,
  política de cabelo), `docs/03-morphology.md` só se a morfologia mudar.
- `docs/15-coverage.md`: estado e lacunas reais, com rótulos `V`/`E`/`P`/`H`.
- `docs/index.html` é derivado: rode `python3 scripts/atualizar-site-docs.py` se existir e funcionar; senão,
  registre que ficou desatualizado. Rode `python3 scripts/verificar-docs.py`.

---

## 6. Relatório final (obrigatório, curto)

Por fase: arquivos alterados; testes novos e resultado da checagem de mutação; números antes/depois (tris por
parte, métricas dos gates); comandos rodados com status `pass`/`fail`/`not run`; o que **não** ficou bom e por
quê; o que ficou fora do escopo. Sem afirmar o que não foi medido.
