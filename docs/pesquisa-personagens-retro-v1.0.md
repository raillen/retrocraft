# Gerador procedural de personagens retrô — V1.0

# Gerador procedural de personagens retrô — pesquisa V1.0

Documentação técnica consolidada. V1.0 é a edição documental, não a versão 1.0 de um produto. Leia `38-v10-spec-final.md` para as decisões e a ordem de implementação e `39-v10-coverage-release.md` para estados e limitações. Os capítulos 00–29 foram preservados da revisão 2 como histórico; quando houver divergências de estado, as matrizes 36/39 prevalecem.

- `index.html`: site autocontido, navegação por assuntos, busca e downloads em Markdown; imagens próprias incorporadas, referências externas por link.
- `pesquisa-completa.md`: consolidação de capítulos.
- `requisitos-originais.md`: texto original do usuário, preservado.
- `assets/`: atlas, character sheets, blueprints, GLB, OBJ e imagens de laboratório originais.
- `experiments/`: scripts, shaders, resultados e logs; requisitos pinados ao ambiente observado.
- `examples/`: seis provas numéricas anteriores.

O laboratório não é uma ferramenta de personagens definitiva; há clipping observado, qualidade artística não aprovada, shader bloqueado e validação oficial GLB pendente. Não modifiquei o CharsCraft original. Execute os gates de `38` e use `36` como baseline de testes. Os arquivos de pesquisa não incluem assets comerciais de jogos. Os links de referência de jogos exigem conexão à internet.


---

# Mapa da pesquisa e síntese executiva

**Base da revisão inicial — 30/11/2026, preservada na revisão 2.** Consulte os capítulos 17–29 para aprofundamentos, resultados numéricos e cobertura atual. Pesquisa documental e inspeção estática, sem executar CharsCraft ou implementar a aplicação. O documento de requisitos original acompanha o pacote, preservando o escopo completo. As metas numéricas abaixo são propostas de engenharia, não medições históricas ou benchmarks.

A recomendação provisória é um núcleo TypeScript independente do renderer, Three.js para o primeiro viewport, topologia paramétrica por família e um grafo anatômico com conexões tipadas. O produto gera os vértices por código; não depende de Blender, biblioteca de meshes prontos ou IA de imagens. Campos implícitos são instrumentos de união, fitting e diagnóstico, não a única fonte de geometria.

**Ordem de investigação:** (1) contratos anatômicos e CharsCraft; (2) pipeline PS1 e arte; (3) topologia e UV; (4) roupa, cabelo e encaixes; (5) esqueleto e locomoção; (6) exportação e qualidade; (7) experimentos e decisões. O gate crítico é uma silhueta convincente sem qualquer efeito retrô ativado, seguida de um humanoide animado e um corpo com quatro braços sem hardcoding de slots.

![Arquitetura conceitual](architecture.svg)

### Classificação de evidências
- **V**: fonte externa localizada ou código diretamente inspecionado; não significa execução independente.
- **P**: proposta de engenharia para o projeto, sujeita a revisão.
- **H**: hipótese ou inferência, exige experimento.
- **E**: experimento executado nesta pesquisa. Nenhuma prova de conceito gráfica executada neste ciclo.

Complexidade e custo nas tabelas são estimativas qualitativas; não foram medidos. Artigos fundamentam os princípios, não garantem a adequação da aplicação. Licenças precisam ser verificadas para cada revisão incorporada. Não redistribuímos capturas comerciais; links direcionam às fontes.


## Atualização V1.0

Os capítulos 30–39 consolidam V0.3–V1.0. Para resultados executados, leia 36; para decisões definitivas de trabalho e handoff, 38; para a cobertura atualizada e lacunas, 39. As tabelas anteriores de status são histórico. A edição não equivale a aprovação integral das 14 provas de produto.


---

# Auditoria inicial do CharsCraft

**V — inspeção estática da branch padrão, main.** Foram lidos trechos de 18 arquivos pelo conector GitHub, incluindo código e documentação. Os links de linha são referentes aos trechos obtidos; podem mudar na branch. Não foram executados build, testes, captures ou benchmarks, nem foi alterado o repositório.

| Sistema | Evidência no código | Limitação identificada ou risco | Decisão proposta |
|---|---|---|---|
| Stack | [package.json](https://github.com/raillen/charscraft/blob/main/package.json): React, Three.js, TypeScript, Vite; testes com tsx | Acoplamento potencial de UI com montagem | Reusar ecossistema e testes, isolar núcleo |
| PRNG | [prng.ts L49–118](https://github.com/raillen/charscraft/blob/main/src/core/prng.ts#L49-L118): versão 4, hash FNV-1a e SeededRandom; streams de arquétipo/tema | IDs estáveis necessários para membros arbitrários; hash de 32 bits tem colisões | Adaptar, adicionar namespace e versionamento |
| Tipos | [character.ts L1–29](https://github.com/raillen/charscraft/blob/main/src/types/character.ts#L1-L29): unions de estilo e face | Catálogo orientado a família humana e enum global; estilo inclui voxel no trecho lido | Substituir contrato central por schemas registrados |
| Montagem | [characterBuilder.ts L98–125](https://github.com/raillen/charscraft/blob/main/src/engine/characterBuilder.ts#L98-L125): ModularCharacterAssembly, slotGroups, lastSignature, HumanoidRig | Registros de slots fixos; invariantes de anatomia humana | Reusar ideia de invalidação, reescrever montagem por nó |
| Contexto | [builders/context.ts L8–24](https://github.com/raillen/charscraft/blob/main/src/engine/builders/context.ts#L8-L24): ModuleSlot e ModuleBuildContext | Slots body/head/hair/top/bottom não expressam multiplicidade | Substituir com IDs e capabilities |
| Corpo | [bodySurface.ts L1–52](https://github.com/raillen/charscraft/blob/main/src/engine/geometry/bodySurface.ts#L1-L52): SkinSurface, importação de índices de pesos, cobertura | Construção e cobertura humanoides | Extrair operadores de anel, união e superfície; desacoplar cobertura |
| Esqueleto | [rigSystem.ts L10–115](https://github.com/raillen/charscraft/blob/main/src/engine/rigSystem.ts#L10-L115): interface HumanoidRig e createHumanoidRig com hips/spine/cabeça, pares de braços e pernas | Estrutura base fixa. Não exclui extensões posteriores, não auditadas integralmente | Substituir geração pela árvore de ossos derivada do grafo |
| Pesos | [skinWeights.ts L8–158](https://github.com/raillen/charscraft/blob/main/src/engine/anatomy/skinWeights.ts#L8-L158): BONE_INDEX e computeLimbSkinWeight | Índices devem coincidir com ordem de HumanoidRig | Reusar interpolação local, mapear IDs para índice só no compile |
| Fitting | [bodyFit.ts L55–126](https://github.com/raillen/charscraft/blob/main/src/engine/garments/bodyFit.ts#L55-L126): cápsulas de braços/pernas, perfis e smin | Proxies não são distância exata da superfície; precisam representar anatomia nova | Generalizar campo por região, validar contra mesh real |
| Colisão dinâmica | [clothCollision.ts L5–24](https://github.com/raillen/charscraft/blob/main/src/engine/garments/clothCollision.ts#L5-L24), [L106–133](https://github.com/raillen/charscraft/blob/main/src/engine/garments/clothCollision.ts#L106-L133): quatro cápsulas e uniforms | Limite estrutural para mais pernas; correção no shader não é automaticamente exportada | Novo solver com proxies variáveis, bake ou rig de roupa |
| Cabelo | [scalp.ts L34–150](https://github.com/raillen/charscraft/blob/main/src/engine/hair/scalp.ts#L34-L150): HeadwearHairFit e envelope craniano | Clearance aproximado e específico de cabeça | Adaptar ao SurfaceQuery e volumes de exclusão |
| Cards | [hairCards.ts L7–67](https://github.com/raillen/charscraft/blob/main/src/engine/textures/hairCards.ts#L7-L67): Canvas e máscaras | Estética atual pode não servir a low-res | Reusar geração, ajustar formato, paleta e densidade |
| Acessórios | [placement.ts L6–74](https://github.com/raillen/charscraft/blob/main/src/engine/accessories/placement.ts#L6-L74): resolveClearance e obstáculos | Dependência de métricas e HumanoidRig; deslocar pode causar flutuação | Resolver por socket + restrição de contato |
| Shaders | [glsl.ts L1–83](https://github.com/raillen/charscraft/blob/main/src/engine/shaders/glsl.ts#L1-L83): snap, affine warp, jitter, modos | Precisão histórica não garantida pelos nomes | Auditar fórmula e tornar efeitos independentes |
| Exportação | [exporters.ts L25–130](https://github.com/raillen/charscraft/blob/main/src/engine/exporters.ts#L25-L130): clone de esqueleto, troca de materiais por PBR, weld estático | Weld não é simplificação QEM; custom shader e colisão podem se perder | Adaptar clone e exportador; criar perfil unlit/bake e round-trip |
| QA | package.json lista testes de prng, schema, face, acessórios, fitting, pele, cabelo, shaders e movimento | Existência de testes não comprova aprovação ou cobertura | Reusar testes conceituais, novo corpus com anatomias diferentes |

### Contradições e dívida técnica
O [Guia](https://github.com/raillen/charscraft/blob/main/docs/GUIA_DE_MELHORIAS.md) relata fases de geometria, cabelo e roupas implementadas e cita 103 testes em um snapshot. O [Plano de conform](https://github.com/raillen/charscraft/blob/main/docs/PLANO_CONFORM_ROUPAS.md) registra implementação de SDF, relaxação e bordas, mas menciona bloqueio de QA visual por ERR_INSUFFICIENT_RESOURCES. O [Backlog](https://github.com/raillen/charscraft/blob/main/docs/BACKLOG.md) ainda relata cava verdadeira futura, artefatos de cabelo e ajustes pendentes. Não concluir que todos os defeitos foram resolvidos; reproduzir cada seed com versão, pose e configuração. As linhas antigas do Guia são históricas, não prova do código atual.

### Plano de diagnóstico
1. Importar configurações existentes como fixtures de regressão, não como contrato novo. 2. Medir em repouso e em 32 amostras de idle/walk/run/jump. 3. Comparar superfície da roupa com corpo deformado em espaço comum; registrar profundidade e área de penetração, não só pontos. 4. Verificar cada raiz capilar por barycentric anchor e contato; proibir deslocamento de clearance que quebre fixação. 5. Comparar viewport e GLB em runtime externo. A causalidade de cada defeito permanece hipótese até reprodução.


---

# Hardware PS1 e direção artística

**V**: a GPU recebe primitivas já projetadas; o GTE auxilia transformações, projeção e iluminação com aritmética limitada. A GPU desenha em ordem de submissão sem Z-buffer convencional. Ordering tables são estruturas mantidas pelo software para aproximar a ordem de profundidade. Texturas têm coordenadas de 8 bits dentro da página de 256×256 texels; modos indexados de 4/8 bits e modo direto de 15 bits. CLUTs traduzem índices em cores. Dithering é aplicado condicionalmente na conversão para a precisão do framebuffer, não um filtro universal de todas as primitivas. [PSX-SPX GPU](https://psx-spx.consoledev.net/graphicsprocessingunitgpu/), [VRAM](https://psx-spx.consoledev.net/dev/ps1/gpu/video-memory-vram/), [GTE](https://github.com/psx-spx/psx-spx.github.io/blob/stable/docs/geometrytransformationenginegte.md), [atributos](https://psx-spx.consoledev.net/dev/ps1/gpu/rendering-attributes/).

**P:** separar perfil de asset (topologia, UV, cores, texturas) de perfil de display (resolução, snapping, ordenação, dithering). Wobble decorre da quantização e movimento relativo, não de ruído temporal aleatório obrigatório. CRT, aberração cromática, VHS, bloom exagerado, scanlines e voxelização não constituem requisitos do PS1. O modo seguro usa depth test moderno; um modo de estudo emula ordenação de primitivas explicitamente. Não vender esse modo como emulador completo.

| Perfil (proposta) | NPC / protagonista (triângulos) | Criatura pequena / grande | Atlas por personagem | Regras |
|---|---|---|---|---|
| PS1 autêntico | 180–550 / 450–950 | 100–400 / 650–1500 | 64–128², até 256² em casos selecionados | silhouette-first, atlas pintado, 15-bit opcional, nearest, affine |
| PS1 estilizado | 300–800 / 700–1500 | 200–600 / 1000–2400 | 128–256² | silhueta expressiva, faces pintadas ou híbridas |
| PS1 horror | 250–700 / 600–1300 | 200–600 / 900–2000 | 64–256² | pigmentos terrosos, sombra pintada, detalhes assimétricos |
| PC 1995–1999 | 300–1000 / 700–2000 | 200–800 / 1200–3000 | 128–256² | avaliar Z, perspectiva correta, lightmaps e filtragem por engine |
| PC 2000–2005 | 800–2500 / 1800–5000 | 500–1800 / 2500–6500 | 256–512² | detalhes anatômicos, textura fotográfica ou pintada; não forçar affine |
| Retro aprimorado | 700–2000 / 1500–3500 | 400–1200 / 2000–6000 | 128–512² | maior controle e portabilidade, deformação limpa |

Os números são metas iniciais para mesh visível completo em LOD0, incluindo roupa e acessórios, não contagens extraídas dos jogos. Orçamento de humanoide PS1 proposto: 23% cabeça/pescoço, 22% tronco, 20% braços/mãos, 24% pernas/pés, 11% extras; ajuste por enquadramento. Dedos podem ser mitenes ou dedos agrupados; nariz e mandíbula recebem mais vértices se a silhueta exigir. Em vez de subdividir uniformemente, concentrar anéis próximos de joelhos, cotovelos, boca e ombros. Modelar volumes com cortes oblíquos, não cubos. Avaliar sem textura, com textura e com pipeline retrô.

### Referências visuais e plano de análise
Os links de Vagrant Story são capturas originais catalogadas por plataforma (sem reempacotar imagens de terceiros). Demais títulos são corpus planejado, não inspeção completa de assets.

| Família de referência | Títulos do corpus | O que comparar |
|---|---|---|
| PS1 terror/ação | Resident Evil 1–3, Dino Crisis 1–2, Silent Hill, Parasite Eve | roupa realista, sombras pintadas, mãos, legibilidade em câmera distante |
| PS1 aventura | Metal Gear Solid, Tomb Raider, Soul Reaver, MediEvil, Nightmare Creatures | silhueta, geometria segmentada/contínua, monstros |
| PS1 RPG/luta | Vagrant Story, FF VII/VIII/IX, Tekken 3, Soul Blade | distinção de proporções e orçamento por câmera e gênero |
| PS1 híbrido 2D/3D | Symphony of the Night | separar sprites de elementos 3D |
| PC 1990s | Quake, Quake II/III, Half-Life, Unreal, Unreal Tournament, Thief, System Shock 2 | texturas indexadas/fotográficas, animação por frame vs skeletal, filtragem |
| PC 2000s | Deus Ex, Max Payne, Morrowind, Gothic, Warcraft III, Dungeon Siege, American McGee’s Alice | textura pintada/fotográfica, personagens de estratégia vs terceira pessoa |

[Vagrant Story: diálogo em cutscene](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23833/) · [combate](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23841/) · [personagem em 320×240](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/696827/). Para PC, [MODELGEN do Quake](https://github.com/id-Software/Quake-Tools/blob/master/qutils/MODELGEN/MODELGEN.C) é evidência de geração do formato MDL a partir de triângulos, skin e frames; não generalizar para todas as engines. Recolher capturas de cada jogo com plataforma, contexto, resolução, câmera, fonte e distinção entre gameplay e CGI. Não inferir contagem de triângulos de screenshots.


---

# Body plans, anatomia e parâmetros

**P — contrato anatômico.** Adotar árvore dirigida de componentes para o esqueleto e grafo separado de restrições (simetria, contato, compatibilidade). Um grafo anatômico livre facilita experimentação, mas ciclos e conexões arbitrárias tornam união e rigging imprevisíveis. Templates fixos são baratos, porém incapazes de múltiplos membros. A estratégia intermediária é gramática tipada: body plan fornece sockets e regras, usuários instanciam peças, limites e restrições verificam plausibilidade. A árvore de transformação tem raiz única; restrições podem ser cíclicas, mas não são dependências de build.

![Blueprint anatômico](anatomy.svg)

```ts
type ComponentId = string;
type Vector3 = readonly [number, number, number];
interface AnatomyNode {
  id: ComponentId;
  family: string;
  parentConnection: { nodeId: ComponentId; socketId: string } | null;
  parameters: Record<string, number | string | boolean>;
  seedNamespace: string;
  mirrorPartnerId?: ComponentId;
}
interface SocketDefinition {
  id: string;
  role: string;
  position: Vector3;
  outward: Vector3;
  allowedFamilies: string[];
  capacity: number;
  connectionMode: 'stitched' | 'rigid' | 'surface';
}
interface CharacterDefinition {
  schemaVersion: number;
  generatorVersion: string;
  seed: string;
  bodyPlan: string;
  anatomy: AnatomyNode[];
  appearance: Record<string, unknown>;
  assetProfile: string;
}
```

Guardar IDs persistentes (não índices de arrays), coordenadas em rest local e transformações explícitas. Cada gerador retorna `surface`, `attachmentLoops`, `landmarks`, `boneSpecs`, `collisionShapes`, `materialRegions`. A árvore de ossos é compilada a partir de boneSpecs; uma peça sem ossos pode ser rigidamente anexada. Resolver o socket pelo frame local e não apenas pela posição: tangente, normal, orientação e handedness. Validar dimensões dos loops, compatibilidade de família, ocupação e volume antes de criar a malha. Se falhar, apresentar motivo e alternativas, nunca inserir componente silenciosamente em posição arbitrária.

### Catálogo inicial proposto de proporções
| Família / variante | Razão altura/cabeça (meta artística) | Estratégia exclusiva |
|---|---|---|
| Humanoide convencional/realista | 6.5–8 | anéis anatômicos, ombro e pelvis com sockets pareados |
| Chibi/super deformed | 2–4 | cabeça grande, mão simplificada, tronco compacto, passada curta |
| Bighead | 4–6 | crânio ampliado com pescoço e centro de massa ajustados |
| Heroico/musculoso | 7–9 | trapézio e deltóide marcados, cintura estreita, proporção de membros |
| Robusto/atarracado/anão | 3.5–6 | quadril e caixa torácica largos, membros curtos, roupas adaptadas |
| Magro/esguio | 7–9 | menor raio, articulações visíveis, passo longo |
| Gigante | 7–9 | escala física independente, maior inércia aparente |
| Esquelético/cadavérico | variável | ossos segmentados, volume reduzido, cavidades e material ósseo |
| Bestial/monstruoso/assimétrico | variável | digitigradia, sockets extras, parâmetros independentes por lado |
| Mecânico | variável | segmentos rígidos, junta esférica, tolerâncias mecânicas |

Não confundir variante de proporção com body plan: chibi e heroico normalmente preservam a gramática bípede; centauro, drider e naga precisam de base de sustentação diferente. Minotauro = humanoide + cabeça bovina + cascos/digitigradia opcional; ciclope = cabeça com um olho; harpia = família aviária com braços ou asas em sockets definidos; quatro braços = nova fileira de sockets com axilas e restrições; drider = torso conectado a abdômen e cadeias aracnídeas. Naga substitui suporte bípede por cadeia caudal. Górgona combina cabeça e mechas serpentinas. Orc, goblin, sátiro, demônio, morto-vivo, autômato e híbridos aquáticos reutilizam módulos sempre que as relações de suporte forem compatíveis.

### Schema de parâmetros (exemplos)
| ID | Escopo | Unidade/faixa proposta | Default | Dependentes |
|---|---|---|---|---|
| body.height | comum | m, 0.3–4 | 1.75 | proporções, rig, câmera |
| body.massAppearance | comum | 0–1 | 0.5 | perfis, roupas, locomoção |
| body.shoulderWidthRatio | humanoide | 0.15–0.40 da altura | 0.25 | torso, sleeves |
| chibi.headRatio | chibi | 0.25–0.50 da altura | 0.33 | cabeça, equilíbrio |
| limb.lengthRatio | por membro | 0.25–2× default | 1 | loop, bones, IK |
| limb.radialSegments | por família | inteiro 4–12 | 6 | topologia, UV |
| head.eyeCount | por cabeça | inteiro 0–8 | 2 | sockets, textura |
| bovine.muzzleProjection | bovina | 0–0.7 da largura craniana | 0.35 | focinho, UV |
| digitigrade.hockAngle | perna bestial | 15–65 graus | 35 | joelho/tornozelo, gait |
| spider.legPairs | aracnídeo | inteiro 1–4 | 4 | sockets, rig, gait |

Cada schema contém unidade, faixa, default, grupo, step, restrições interdependentes, política de randomização, `invalidates` e visibilidade por capability. Persistir parâmetros específicos inativos em namespace por família. Ao trocar corpo, transferir somente semanticId/unidade compatíveis (ex.: altura em metros), remapear valores normalizados se necessário e preservar estado anterior para desfazer. Nunca mapear por label localizado. Catálogo acima é exemplificativo, não inventário completo de todos os controles.


---

# Geometria procedural e topologia

**P:** usar malhas com conectividade desenhada matematicamente para partes deformáveis. Um template topológico aqui é um conjunto de regras e índices, não uma mesh artesanal importada. Campo implícito auxiliar permite transições localizadas quando o socket não pode ser ligado por loops simples.

| Técnica | Princípio / uso | Topologia e custo estimados | Risco / alternativa |
|---|---|---|---|
| Loft / cilindro generalizado | seções 2D ao longo de curva, amostradas por anéis | controle alto, O(anéis×segmentos) | torção, degeneração; frame por transporte paralelo |
| Revolução | rotacionar perfil em torno de eixo | barato, UV previsível | simetria excessiva; deformar perfil angular |
| Sweep / extrusão | mover seção por Bézier/catmull, escala/taper | baixo, bom para cauda, chifre, cabelo | autointerseção em curvas apertadas |
| Superquadrics | expoentes de superelipse/elipsoide | baixo; forma controlada | polos e normais; malha paramétrica especializada |
| SDF/metaballs | isosuperfície de campo escalar | amostragem volumétrica cara | malha densa e loops imprevisíveis; uso local |
| Marching cubes | triângulos por configuração de célula | O(resolução³) densa | ambiguidades topológicas e excesso de triângulos |
| Dual contouring | minimizar distâncias a planos de interseção Hermite | custo médio/alto, preserva cantos | resolver QEF e casos não manifold |
| Surface nets | vértice por célula de cruzamento | custo volumétrico médio | arredondamento, topologia de deformação difícil |
| CSG | booleanas de volumes/mesh | variável, boa para armadura e mecânica | slivers, UVs e pesos; limitar a peças rígidas |
| Stitch/weld | conectar anéis ou unificar vértices equivalentes | baixo/médio | costura UV não deve colapsar atributos |
| QEM/edge collapse | minimizar erro quadrático de planos [Garland/Heckbert](https://www.cs.cmu.edu/~garland/quadrics/) | médio, fila de prioridade | perde silhueta, UV, borda ou pesos se sem restrições |
| Atlas UV | parametrizar charts e empacotar [xatlas](https://github.com/jpcy/xatlas) | médio, preferir fora do drag | repack altera texturas e âncoras; UV semântica para núcleo |

Equação de anel: `p(t,θ)=C(t)+N(t)*a(t)*signedPow(cosθ,e)+B(t)*b(t)*signedPow(sinθ,e)`. Use frame transportado ao longo de C(t), interpolação de raios por perfil e anéis marcados nas articulações. Para cada par de anéis de n pontos, construir 2n triângulos com winding consistente. Reutilizar vértices topológicos; duplicar somente quando a UV seam, normal dura ou material exigir. Validar valência e winding.

```text
buildLimb(spec, parentSocket):
  stations = sampleCurveAtJointAndSilhouetteLandmarks(spec)
  rings = buildParallelTransportRings(stations, spec.profile)
  mesh = bridgeConsecutiveRings(rings)
  mesh = connectToSocket(mesh, parentSocket.loop, spec.connectionMode)
  assignSemanticUVs(mesh, stations)
  assignWeightsByJointDistanceAndRegion(mesh, spec.bones)
  return validate(mesh)
```

### União de módulos
Dois loops com a mesma cardinalidade: alinhar ordem, fase angular e orientação; conectar por faces ou compartilhar índice se posições coincidirem. Cardinalidades diferentes: escolher adaptador de transição pré-definido ou triangulação por programação dinâmica minimizando arestas longas, sem T-junctions. No ombro de quatro braços, reservar aberturas antes de fechar o torso; detectar sobreposição entre loops. Quando impossível, reduzir espessura ou retornar incompatibilidade. Para malha orgânica complexa: campo local + dual contouring em caixa pequena + remalhagem limitada + projeção de UV/weights; evitar remeshing global. Dual contouring foi descrito por [Ju et al.](https://profiles.wustl.edu/en/publications/dual-contouring-of-hermite-data/) (2002); aplicação local e qualidade ainda não testadas.

### Estratégia por região
| Região | Algoritmo recomendado | Elementos a preservar |
|---|---|---|
| Tronco e pélvis | loft elíptico/superelíptico com aberturas | axila, clavícula, virilha, perfis de cintura |
| Braço/perna | sweep de anéis com articulações | cotovelo/joelho, pole vector, eixo de flexão |
| Mão/pé | palma paramétrica, loops de dedos ou mitene | polegar e quiralidade, planta de contato |
| Cabeça | template topológico por família + landmarks | mandíbula, órbita, focinho, silhueta |
| Chifre, cauda, tentáculo | sweep com taper | base de contato, ponta, orientação |
| Asa/pena | nervuras e painel triangulado | bordas, abertura e articulações |
| Armadura, prótese | perfil extrudado/CSG local | hard edges e zonas rígidas |
| Esqueleto | eixos rígidos e volumes locais | articulações, contatos sem pele |

QEM usa para cada vértice uma matriz Q acumulada de produtos externos dos planos normalizados; custo de colapso `vᵀ(Qa+Qb)v`. Bloquear landmarks, seams, bordas de material, regiões de deformação; incluir erro de atributos e testar vários frames. O objetivo é manter silhueta projetada, não atingir um número a qualquer custo. Gerar LOD por perfil depois da mesh base ou construir variantes de topologia desde o início. Não misturar weld com simplificação.


---

# Cabeças, faces, cabelo e superfícies orgânicas

**P:** uma família de cabeça especifica superfície, zona de face, sockets e esquema de UV; cada olho é um nó, não um par fixo. A quantidade e posição de olhos são resolvidas dentro de áreas válidas do crânio, respeitando distância mínima, campo de visão estético e limite de geometria. A conexão pescoço–cabeça usa loop e frame independente do tipo corporal.

| Família | Construção | Landmarks e componentes |
|---|---|---|
| Humana/élfica/orc/goblin | anéis de crânio e patches de face, deformação de mandíbula e nariz | órbitas, lábios, orelhas, presas |
| Bovina/caprina/canina/felina | perfil craniano + muzzle loft com loops de mandíbula | focinho, narinas, chifres, orelhas, dentes |
| Aviária | crânio elipsoidal, bico por seção e cunha | bico, olhos laterais, crista |
| Reptiliana/anfíbia/pisciforme | focinho largo/alongado, perfil de abertura oral | narinas, membranas, barbatanas |
| Insetoide/aracnídea | placas e mandíbulas rígidas articuladas | olhos múltiplos, antenas, quelíceras |
| Esquelética | casca craniana e mandíbula separada | cavidades, dentes simplificados |
| Alienígena/demoníaca/monstruosa | composição de famílias, modificadores de volumes | olho frontal, espinhos, placas, assimetria |
| Mecânica/sem rosto | volumes rígidos, recortes e painéis | lente, máscara, juntas, luz pintada |

Face procedural: use UV semântica (região orbital, pálpebra, sobrancelha, nariz, boca) com olhos e lábios desenhados em atlas quando a distância da câmera não justificar geometria. Para close, geometria simples de olhos, pálpebra com poucos vértices e mandíbula rígida ou skinned. Piscar via troca de sub-região do atlas, morph ou bone de pálpebra, nunca depender de transparência sem regra. Posição de decal por triângulo e coordenadas baricêntricas; rebake se mudar topologia. Mutações que alteram silhueta (múltipla mandíbula, crânio aberto, prótese estrutural) requerem módulos e topologia, ao contrário de cicatriz pintada e maquiagem.

### Cabelo
Construir mapa de couro cabeludo por domínio UV + máscara semântica de hairline; amostrar raízes por distribuição determinística com exclusões. Cada raiz armazena triângulo/barycentrics ou coordenada semântica reavaliável; orientar mecha pela normal e fluxo tangencial. Para cabelo PS1, usar massas geométricas principais de 2–4 anéis, cards de franja e textura pintada de fios, não milhares de fios. Coques são sweep de fita ou casca de volumes, ligados a penteado base por raiz de contato. Tranças: curvas helicoidais em torno de eixo, raios reduzidos e seção baixa; cachos: curva com variação suave de torção e taper. Barbas curtas e pelagem baixa podem ser texturas; jubas e penas grandes usam cards ou lâminas. Escamas pequenas: atlas; placas grandes: módulos.

| Solução de fitting | Benefício | Limitação |
|---|---|---|
| Projeção / raycast | raiz na superfície real | raycast pode acertar região errada; filtrar por região e normal |
| SDF / cápsulas | clearance rápido para mecha e chapéu | distância aproximada não garante ausência de interseção |
| BVH de triângulos | verifica contato real | reconstrução/refit após mudança de forma |
| Exclusões semânticas | oculta cabelo sob capacete, preserva franja | precisa regras para chifres/orelhas |

Procedimento: gerar raízes → massas → cards → excluir/encurtar regiões ocupadas → validar raiz e superfície ao longo da curva. Nunca corrigir interseção transladando toda a mecha para longe da cabeça. Se não houver espaço entre chapéu e couro, cortar apenas região coberta, trocar penteado compatível ou impedir combinação. Acessórios e cabelo passam por solução conjunta de ocupação, não ordem de build acidental. Alphas binárias são opção coerente com atlas pequeno; transparência parcial demanda ordenação.


---

# Vestuário e acessórios

A roupa é dependente do body plan, não uma escala global aplicada sobre mesh pronta. **P:** um `GarmentPattern` declara regiões cobertas, aberturas obrigatórias, painéis, costuras, espessura, folga, material, anchors e capacidade de adaptação. Construir em rest pose, conservar UV e transferir pesos. Capa, saia e túnica são superfícies soltas; não shrinkwrap sobre as pernas individualmente.

| Categoria | Técnica primária | Adaptação |
|---|---|---|
| Camisas, tops, casacos, uniforme | painéis loftados com loops de gola, cava, barra, punhos | gerar uma abertura/manga por socket de braço selecionado |
| Calças, shorts | ponte de cintura + ramos por perna | múltiplos membros exigem padrão ramificado; não forçar calça em cauda |
| Saia, vestido, túnica | anéis de cintura e barra, painéis, bones auxiliares | envelope conjunto de pernas, ajuste a cauda e salto |
| Capas e mantos | painel com anchors de ombro, fendas | aberturas para asas/cauda, exclusão de mochila |
| Armadura e botas | segmentos rígidos, folga e joints | cascos, patas, placas e cabeça específica |
| Luvas/sapatos/sandálias | loops de extremidade, máscara parcial | quantidade de dedos, tipo de palma e contato no chão |

### Campo de conform e transferência
A distância a uma cápsula de extremos a,b e raio r: `d(p)=length(p−a−clamp(dot(p−a,b−a)/dot(b−a,b−a),0,1)*(b−a))−r`. Tratar segmento nulo como esfera. Combinar proxies com smooth-min (aproximação, não distância assinada exata global). Projetar somente vértices com margem insuficiente: `p += (margin−d)*gradient(d)/max(dot(gradient,gradient),epsilon)`. Limitar passos, preservar bordas, verificar contra triângulos reais. Relaxação Taubin alterna Laplaciano positivo/negativo, com pesos zero em costuras e nova verificação de clearance. A roupa justa recebe pesos interpolados de triângulo corporal mais próximo, filtrado por região; normalizar, manter influências relevantes. O corpo oculto pode ser removido no export quando cobertura garantida, mas não mascarar erros em gola/barra ou em poses extremas.

### Durante animações
1. Aplicar skinning ao corpo e roupa. 2. Atualizar cápsulas ligadas aos bones por ID. 3. Usar correção de clearance local para roupas justas e bones auxiliares para barra solta. 4. Em roupa longa, XPBD opcional com restrições de distância, bend, pins e colisão; substeps fixos, preservar comprimento e manter estabilidade. 5. Validar a mesh deformada real via BVH; registrar penetração e estiramento. O [XPBD de Macklin et al.](https://doi.org/10.1145/2994258.2994272) formula compliance; não implica colisão automática nem adequação ao orçamento.

A atualização de um constraint escalar usa `Δλ=(-C−α̃λ)/(Σ wᵢ |∇Cᵢ|²+α̃)`, `α̃=α/Δt²`, `Δxᵢ=wᵢ∇CᵢΔλ`. Implementar primeiro em poucos pontos de painel; XPBD é mais custoso e pode exigir bake. Se a correção existir apenas em shader, a pose exportada não reproduz o resultado automaticamente. Alternativas: exportar bones auxiliares animados, morph targets amostrados ou runtime específico; glTF padrão não transporta solver arbitrário. Proteger contatos intencionais (costuras e tiras) com tags, não aceitar penetração aleatória.

### Sockets e acessórios
`AttachmentRequest` declara `socketRole`, `ownerNodeId`, `occupancyGroup`, `clearance`, `sizeRule`, `priority`, `allowedOverlap`, `fallback`. Exemplo: bracelete → wrist socket do braço `arm-upper-left`, um slot por região; capacete → cranial envelope, mascara regiões cobertas, valida chifres e orelhas; mochila → dorsal socket, conflito com asas e capa; colar → curva do pescoço; óculos → dois pontos de apoio e ponte nasal, não simples esfera. Armas e ferramentas são props de jogo com socket grip e pose de mão, sem relação com geração de armamento real.

Se ocupação incompatível, apresentar regras: adaptar dimensão limitada, mudar socket para alternativa explícita, ocultar região coberta com consentimento do preset ou rejeitar com diagnóstico. Evitar deslocamento que produz peça flutuante. Ordenar prioridades deterministicamente; guardar ações e motivo no relatório.


---

# Texturas, materiais e atlas

**P:** identidade visual vem de volumes pintados e detalhes semânticos, não de noise uniforme. Separar domínio UV (identifica região corporal) de composição em pixels e perfil de display. Gerar atlas de 64–256px para PS1 conforme perfil e reservar maior área a rosto, torso e elementos reconhecíveis. Pipeline: máscara anatômica → cor base → sombra/realce de forma → microdetalhe → marcas → camadas importadas → quantização/dithering opcional → padding → upload com nearest.

| Técnica | Princípio | Uso e custo/risco |
|---|---|---|
| Value/Perlin/simplex | interpolar ruído coerente (gradientes em Perlin/simplex) | variação de pele/tecido; barato, não confundir ruído com detalhes |
| fBm | soma de oitavas `Σ persistence^i * noise(p*lacunarity^i)` | couro, sujeira; evitar aliasing em poucos texels |
| Voronoi/cellular | distância às sementes próximas | escamas, pedra, placas; células regulares demais |
| Domain warp | deslocar coordenadas com ruído | manchas e fibras; alto contraste pode destruir leitura |
| Máscaras anatômicas | distância de landmark ou campo interpolado | rugas, bochecha, marcas, maquiagem |
| Baked AO/shading | integral aproximada de visibilidade e gradientes pintados | volume sob luz simples; custo no bake, iluminação estática |
| Foto-based | recortar/projetar foto, tratar perspectiva, cor, escala e costura | acabamento PC 1995–2005; licença e iluminação preexistente |
| Atlas/mirroring | reuso UV e charts | baixa memória; quebra assimetria e tatuagem exclusiva |

Gerar pele com gradiente de forma, máscara de bochechas, regiões de articulação e pequenas sardas; não desenhar poros maiores que pixel final. Tecidos: costuras e bolsos semânticos, dobramentos pintados direcionados pela forma. Couro: variação tonal e bordas gastas. Metal: highlights pintados por curvatura e riscos localizados. Osso: tons e cavidades. Escamas: padrões celulares deformados por UV; penas: vane central e manchas. Material alienígena: regiões e paleta própria, não ruído aleatório universal. Feridas fictícias, tatuagens e maquiagem devem ser camadas editáveis, com máscara e alfa independente.

```json
{"id":"face.blush","type":"proceduralMask","region":"cheeks","seedNamespace":"head-01/blush","color":"#a45e56","hue":0,"saturation":1,"brightness":1,"contrast":1,"opacity":0.6,"scale":[1,1],"rotationDegrees":0,"offset":[0,0],"blend":"multiply","enabled":true}
```

Composição: `out=(1−a)*base+a*blend(base,layer)` em espaço de cor explicitamente definido; converter sRGB/linear para cálculo de iluminação conforme perfil. Quantização artística de canais `round(c*(L−1))/(L−1)` (não equivalência exata ao truncamento do hardware). Paleta indexada: obter cores por quantização median-cut ou k-means determinístico com cores protegidas, escolher menor distância perceptual, controlar dithering para não destruir face. Para alpha binária reservar transparência antes de quantizar. Separar dithering de textura do dithering de framebuffer. UVs com padding proporcional à resolução; assegurar textura com cor de fundo extrapolada nas bordas para evitar franja.

Importação: PNG/JPEG/WebP com limites de dimensão e memória, cor e alfa preservados, crop/rot/scale por camada, possibilidade de substituir material por região. SVG só se sanitizado ou rasterizado com política segura. Textura externa tem identidade por hash, licença registrada, transformação e caminho relativo exportável. Evitar canvas tainted por CORS: exigir arquivo local ou URL com CORS correto. Materiais modernos PBR opcionais em perfil aprimorado; para PS1 priorizar diffuse/unlit/vertex colors e textura pintada. Não fingir que roughness/metalness eram canais originais do console.


---

# Shaders e renderização retrô

**V**: interpolação afim no espaço da tela, quantização e ordenação estão documentadas no [PSX-SPX](https://psx-spx.consoledev.net/dev/ps1/gpu/misc/). **P:** primeiro implementar aproximações separadas em WebGL e comparar com capturas; renderer fiel ao hardware é projeto independente.

| Efeito | Implementação proposta | Limitação |
|---|---|---|
| Vertex snapping | dividir clip.xy por w, converter a pixels, quantizar, multiplicar por w | coordenadas e clipping do GTE não equivalentes a GPU moderna |
| UV afim | passar uv*w e w como varyings com interpolação perspectiva, dividir no fragmento | clipping perto da câmera pode divergir do hardware |
| Gouraud | calcular luz por vértice e interpolar cor | GPU original interpola no espaço da tela; emulação exige escolha |
| Flat | normal de face ou cor uniforme por primitiva | não é visual obrigatório de todos os personagens |
| Quantização 15-bit | 5 bits por canal, dither condicional | pipeline sRGB e ordem de mistura diferem |
| Nearest | sampler min/mag NEAREST, sem mipmap no perfil | aliasing e shimmering autênticos ou indesejados |
| Ordering table | gerar lista de triângulos/quads por bucket de profundidade | ordenação por mesh não equivale; CPU e draw calls caros |
| Fog | calcular fator por distância, opcional por vértice | escolha de engine/arte, não efeito obrigatório |
| Baixa resolução | render target fixo, upscale nearest inteiro com letterbox | não usar pixelização como substituto de boa modelagem |
| Transparência | alpha test e blend discreto opcional | emulação de framebuffer exige ordem e regras próprias |

```glsl
// Esboço GLSL: integração de skinning, clipping e cor precisa ser validada.
// Vertex, após projeção e skinning:
vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
vec2 screen = (clip.xy / clip.w * 0.5 + 0.5) * resolution;
vec2 snapped = floor(screen + 0.5);
clip.xy = (snapped / resolution * 2.0 - 1.0) * clip.w;
gl_Position = clip;
vAffineNumerator = uv * clip.w;
vAffineDenominator = clip.w;
// Fragment, varyings default smooth:
vec2 affineUv = vAffineNumerator / vAffineDenominator;
vec4 texel = texture2D(map, affineUv);
```

A divisão cancela a correção de perspectiva dos varyings e aproxima interpolação afim. Para WGSL, considerar `@interpolate(linear)` em varying UV, conferindo suporte da API e comportamento. O exemplo GLSL não é shader completo e não foi compilado. Proteger `w` próximo de zero, clipping e ortográfico. Para dithering artístico usar matriz Bayer 4×4; para perfil de estudo reproduzir offsets, saturação, truncamento e primitivas descritos na documentação, não aplicar Bayer genérico indiscriminadamente. Testar rampa RGB e movimento de câmera. Uma versão de referência pode usar resolução 320×240 como alvo experimental, não resolução única do PS1.

Viewport inclui toggles independentes para snap, affine, quantização, filtro, ordering, fog e resolução. Recomendação: manter renderer moderno com depth como default de edição; modo histórico opt-in para avaliação visual. Exportar material e textura sem depender de jitter, acompanhado de shader/manifest específicos por engine. Evitar desligar depth globalmente e chamar isso de ordenação autêntica.


---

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


---

# Arquitetura, stack, determinismo e desempenho

**P — stack provisória:** TypeScript + Three.js, UI React ou Svelte conforme manutenção; Vite; workers para operações puras de CPU; WASM opcional para algoritmos comprovadamente críticos. WebGL2 como baseline e WebGPU como backend a validar; não presumir que GLSL custom migra automaticamente para WGSL/TSL. Usar renderer adapter. Alternativas devem ser medidas com mesmo caso.

| Alternativa | Vantagem | Limitação no projeto |
|---|---|---|
| Three.js/TS | experiência existente, BufferGeometry, skinning, GLTFExporter | custom pipeline e editor requerem trabalho; QA de WebGPU |
| Babylon.js/TS | engine integrada, ferramentas, animação | custo de abstração e migração, validar controle de pipeline |
| Godot | editor, rig e ferramentas nativas | aplicação web e shaders/export custom precisam validação, maior mudança |
| Rust + wgpu/WASM | controle de buffers e processamento geométrico | complexidade de integração e editor; não escolher sem profiling |

### Fronteiras
`domain/` contém config, IDs, registries, schema, capabilities. `morphology/` resolve grafos, sockets e proporções. `geometry/` opera typed arrays, índices, UVs e atributos. `rigging/`, `animation/`, `garments/`, `attachments/`, `textures/` dependem dos contratos, não da UI. `validation/` recebe snapshots e políticas. `pipeline/` orquestra DAG de produtos intermediários. `adapters/three/` materializa objetos GPU e descarta recursos. `export/` gera GLB e manifest. `ui/` lê schemas e envia comandos. Funções pequenas, nomes descritivos, dependências unidirecionais, comportamento separado dos dados; não proibir abreviações técnicas consagradas como UV/GLB, mas evitar nomes opacos.

```text
config → morphology → surface/landmarks → rig → skinning
                    ↘ garments/attachments → fitting → skinning
surface/landmarks → UV → layers → atlas → materials
rig + capabilities → locomotion → posed meshes → validation
products → renderer adapter / export adapter
```

### Determinismo
Usar PRNG com especificação e versão estável; derivar streams por `hash(seed, generatorVersion, moduleId, stableNodeId, purpose)`. Não utilizar `Math.random()` no core. Serializar config canônica com keys ordenadas e normalização explícita de números; persistir seed, versão, import hashes e versão de cada gerador. Rejeitar NaN/infinity. Mesma config e versão devem gerar os mesmos índices, parâmetros e atributos no mesmo ambiente; comparar floats entre plataformas com tolerância e separar rasterização GPU não idêntica. Evitar depender de ordem de Map criada pelo timing de worker. Locks por semanticId e nodeId, randomização ponderada que amostra somente valores compatíveis; limite de tentativas com fallback reproduzível. Testar alteração de acessório sem modificar hashes de outras partes.

### Atualização incremental
| Mudança | Invalida | Não invalida (se possível) |
|---|---|---|
| Cor do olho | camada/atlas facial e material | rig, torso, UV |
| Comprimento do braço | métricas do nó, loops próximos, rig, roupa, pesos e animação | textura de perna |
| Número de braços | grafo, torso/socket, rig, fitting, animação e QA | seed dos demais módulos |
| Shader snap | uniform do renderer | todos os assets exportáveis |
| Importar textura | camada, atlas, material | esqueleto |

Cada produto tem hash de entradas relevantes, versão do algoritmo e dependências declaradas. Cache LRU com orçamento de bytes, buffers transferíveis (ownership explícito), cancelar resultado obsoleto por revision token. Drag atualiza preview simples e aplica refinamento automaticamente ao soltar; nenhuma confirmação repetitiva. `dispose()` apenas quando referência de GPU chegar a zero; medir picos e evitar criar materiais por frame. Metas propostas: resposta visual inicial <100 ms em hardware de referência a definir; preview simples em 16–33 ms de frame quando viável; build pesado em worker. Medir p50/p95 de geração e upload, draw calls, triângulos, bytes, GPU e regressão por perfil. Sem hardware alvo não declarar FPS alcançado.


---

# Interface e exportação game-ready

**P — UX:** viewport à esquerda com fundo neutro e luz configurável; painel à direita com acordeões de anatomia, rosto, cabelo, roupas, acessórios, texturas, rig, animações e perfis. Uma árvore de nós lista quatro braços individualmente e mostra compatibilidade. Sliders em tempo real, locks, randomização por categoria, preset, undo/redo por comandos/diffs, câmera frontal/lateral/traseira/3⁄4 e zoom. Light/dark na ferramenta; documentação light por padrão. Inspector de wireframe, normals, UV charts, bone IDs, weights, sockets, colisão e estatísticas. Badges de erro ligados ao componente. Alteração pesada mostra preview simplificado até resultado final, sem botão aplicar. Guardar edição e resultados por revisão para impedir que job antigo sobrescreva novo.

| Formato | O que entregar | Limitação |
|---|---|---|
| GLB/glTF | posições, índices, normais, UV, textura, material, skin, bone hierarchy, clips, morphs | não suporta shader procedural arbitrário; usar standard/unlit e pacote opcional |
| OBJ | mesh estática e UV, MTL/texturas | sem rig/animação padrão |
| FBX | investigar conversor ou exportador com licença | fora do MVP até validar |
| JSON | config versionada, seeds, assets refs, políticas e parâmetros | precisa migração de schema |
| PNG | atlas e mapas com metadata de região | materiais e animações separados |
| PLY | opcional para debug de pontos/mesh | sem pipeline completo game-ready |

[GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html) documenta extensões, incluindo KHR_materials_unlit. [Registro Khronos](https://registry.khronos.org/glTF/) e [glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) orientam conformidade. Tratar export como adapter: construir materiais portáveis, manter nearest quando possível via sampler, bake detalhes no atlas, usar vertex colors e unlit em perfil estilizado; manifest separado para snap/affine/ordering e shaders de engine. A aparência por defeito sem manifest deve continuar convincente. Não converter tudo automaticamente a PBR sem teste visual. GLB exporta clips amostrados; para pano dinâmico, bones auxiliares ou morphs baked conforme orçamento. Sockets podem ser nós nomeados com extras e documento semântico. Validar eixos, unidades em metros, escala, bind matrices, nomes únicos, textura e bone IDs. Fazer round-trip por loader Three.js e pelo menos uma engine independente (Godot ou Unity); conferir pose de repouso, loop, materiais e aparência. Não afirmar suporte FBX até prova.


---

# Validação geométrica, animação e artística

**P:** um gerador procedural não pode depender apenas de testes manuais de seed feliz. Separar geometria inválida (bloqueia export), defeito visual (warning) e interseção autorizada. Estabelecer escala relativa `L` = altura do personagem ou tamanho do componente; tolerâncias adaptadas à precisão. Os valores seguintes são gates iniciais a calibrar, não resultados.

| Invariante | Algoritmo | Gate inicial |
|---|---|---|
| Buffers | verificar NaN, infinity, índices e strides | zero inválidos |
| Triângulos | norma de produto vetorial; área abaixo de epsilon relativa | zero degenerados não intencionais |
| Topologia | mapa de arestas por IDs topológicos; BFS de componentes; winding | peças fechadas com 2 faces/aresta; aberturas declaradas |
| Normais | comprimento e orientação; seam comparada por região | finitas e unitárias dentro de tolerância |
| UV | área UV, domínio, padding, overlap | sobreposição só se mirroring/reuso declarado |
| Flutuação | distância do anchor à superfície, normal e ocupação | erro de contato <0.002L em anchor físico |
| Colisão | AABB/BVH broad phase, tri-tri e distância/containment narrow phase | zero penetração não autorizada acima de epsilon de região |
| Z-fighting | pares de faces quase coplanares e próximas | sem superfícies coincidentes não previstas |
| Skin weights | soma, índices, region mask | soma 1±1e-5, até 4 influências baseline |
| Rig | árvore acíclica, matrizes bind finitas, constraints | zero ossos órfãos e IDs duplicados |
| Pose | IK error, distância ao corpo deformado, estiramento | targets e contato dentro de tolerância calibrada |
| Foot sliding | posição mundial durante stance | deslocamento máximo inicial <0.01L |
| Export | validator, reload e comparação de atributos/poses | zero erros de validator e round-trip aceitável |
| Orçamento | contagem total de triângulos, texturas, draw calls, bytes | respeitar perfil ou justificar excesso |

BVH estática sobre rest mesh, refit ou reconstrução por pose quando necessário; usar proxies cápsula/esfera durante edição. Detectar triângulos atravessando mesmo quando todos os vértices estão fora do volume: testes aresta-triângulo, tri-tri e containment para sólidos. Excluir faces adjacentes e pares autorizados por semântica, não todos os pares de mesmo módulo. CCD/swept volumes para movimento rápido entre amostras; amostragem por frame não garante ausência contínua. Documentar interseção intencional de raiz de chifre, costura e encaixe mecânico, com profundidade e regiões permitidas.

Corpus inicial: 100 seeds por body plan de MVP, 1000 configurações randomizadas estratificadas, casos extremos e pares incompatíveis. Rodar 32 frames por clip nos casos críticos, repetir com 60 ou amostragem adaptativa onde há colisão rápida. Propriedades metamórficas: mudar cor preserva topologia, espelhar preserva correspondência de sockets, trocar penteado não altera rig, mudar seed de braço preserva outros nós. Guardar config, seed, versão, pose, hash de buffers, câmera e logs para cada falha. Fuzz combina schemas válidos e inválidos, verifica erro legível. Golden images em ambiente fixo, tolerância por GPU e análise de diferenças com imagens sem shader e com shader. Nenhum lote foi executado nesta pesquisa.

### Avaliação visual
Comparar silhueta binária em frente, lateral, 3/4; referências de gameplay original; atlas separado; pose de cotovelo/joelho e amostras de locomoção. Rubrica humana 0–3 por critério: silhueta, distribuição de triângulos, proporção coerente, textura pintada/fotográfica conforme perfil, legibilidade na resolução alvo, integração de roupas, articulações e fidelidade histórica. Dois avaliadores, notas justificadas, divergências discutidas; triângulos e erros são métricas automáticas, gosto artístico não. Usar as capturas de Vagrant Story como corpus inicial e expandir com jogos de terror e PC. Gate: nenhuma categoria crítica com 0; não calcular porcentagem falsa de fidelidade.


---

# Bibliotecas e referências de integração

A disponibilidade e licença das quatro bibliotecas geométricas abaixo foram localizadas em repositórios públicos. Não foi auditada a manutenção por data de último commit nem compilação real; fixar versões no início das provas. Para demais projetos, a tabela separa candidatos de integrações confirmadas.

| Projeto | Linguagem/licença | Uso | Limite / estado da avaliação |
|---|---|---|---|
| [xatlas](https://github.com/jpcy/xatlas) | C++, [MIT](https://github.com/jpcy/xatlas/blob/master/LICENSE) | charts e packing UV | verificar binding WASM, manutenção/revisão; não usar para cada drag |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | C++/JS, [MIT](https://github.com/zeux/meshoptimizer/blob/master/LICENSE.md) | simplificação, remap, otimização | preservar joints, seam e atributos; comparar erro deformado |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | JS, [MIT](https://github.com/gkjohnson/three-mesh-bvh/blob/master/LICENSE) | queries de superfície, raycast, colisão | refit e skinning; benchmark pendente |
| [Manifold](https://github.com/elalish/manifold) | C++/bindings, [Apache-2.0](https://github.com/elalish/manifold/blob/master/LICENSE) | operações booleanas robustas | malha fechada, UV/weights após CSG, WASM a validar |
| [Three.js GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html) | JS/TS, licença da versão a confirmar | export | custom shaders não portáveis |
| [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) | validar versão/licença | conformidade de export | não avalia qualidade artística |
| MakeHuman / MPFB / MB-Lab | verificar cada licença (código e assets distintos) | estudar sliders, morphs e medidas | não depender de Blender ou meshes pré-feitas; auditoria pendente |
| UMA / Ready Player Me / VRoid / Human Generator | verificar licença, disponibilidade e APIs | produto modular e UX | não tratar catálogos proprietários como código reutilizável |
| Blockbench | verificar licença e plugins | UX low poly e UV editor | estudo pendente |
| libigl / OpenMesh | verificar licença por módulo | processamento geométrico | avaliar bindings, tamanho e necessidade |
| SDKs PS1 / emuladores | verificar individualmente | referência de precisão e render | não incorporar BIOS, assets ou código incompatível |

Bibliotecas não confirmadas nesta etapa são fila de investigação, não dependências escolhidas. Pesquisar também engines, shaders retro, geração de textura, auto-rig e ferramentas de criaturas; avaliar necessidade antes de integrar. Comparar alternativas por tamanho do bundle, tempo de build, qualidade, determinismo, licença, memória e facilidade de manutenção; rodar fixtures iguais. Para código de artigos, disponibilidade pública não equivale a permissão de redistribuir.


---

# Experimentos, roadmap e expansões

Todas as provas abaixo são **planejadas, não executadas**. Objetivos mensuráveis são propostas revisáveis. Construir uma fatia vertical exportável antes de ampliar catálogo. QA e rigging começam cedo, não no fim.

| PoC | Hipótese e algoritmo | Dependência / complexidade | Critério de sucesso e risco |
|---|---|---|---|
| 01 humanoide PS1 | loft + UV semântica + pintura | perfil / média | silhueta sem shader e dentro de 950 tris; textura legível |
| 02 chibi | template próprio e cabeça maior | 01 / média | silhueta distinta e rig sem deformação exagerada |
| 03 bighead | proporções específicas | 01 / baixa | transição pescoço e corpo coerente |
| 04 cabeça bovina | muzzle, mandíbula, chifres | contratos / média | reconhecimento em 3 vistas; conexão sem gap |
| 05 minotauro | composição de 01 + 04 e cascos | 04 / média | sem gerador monolítico e walk coerente |
| 06 quatro braços | sockets múltiplos, loops e rig | grafo / alta | 4 cadeias válidas e sem clipping significativo |
| 07 quatro olhos | slots faciais e regiões | face / média | olhos independentes e sem overlap |
| 08 drider | base aracnídea e gait por fases | 06 + gait / alta | 8 cadeias com suporte e IK |
| 09 roupa 4 mangas | pattern ramificado e conform | 06 / alta | loops e folga em 4 braços |
| 10 rig variável | boneSpecs + pesos paramétricos | 01,06 / média | pesos normalizados, IDs estáveis |
| 11 locomoção | targets semânticos, IK e constraints | 10 / alta | stance estável, clips compatíveis |
| 12 GLB | bake atlas e clips, validator e reload | 01,10,11 / média | zero erros e aparência preservada |
| 13 interseções | BVH, SDF, corpus de poses | 06,09,11 / alta | detectar fixtures com falhas conhecidas |
| 14 perfis | comparar mesma anatomia em perfis | 01 / média | diferenças de asset e renderer isoláveis |

### Fases e gates
| Fase | Entrega / prioridade | Dependência | Gate |
|---|---|---|---|
| 0 | pesquisa e corpus, P0 | nenhuma | referências verificadas, lacunas registradas |
| 1 | PoC visual PS1 e teste geométrico, P0 | 0 | silhueta, atlas, shader isolados |
| 2 | grafo, schema, IDs e seed, P0 | 1 | adicionar/remover/reordenar membros sem efeitos colaterais |
| 3 | corpo base e rig, P0 | 2 | superfície/weights válidos |
| 4 | cabeça e texturas faciais, P0 | 2–3 | humano, chibi, bighead e bovina |
| 5 | texturização, perfis e export preliminar, P0 | 3–4 | round-trip de corpo e material |
| 6 | animações base e QA dinâmico, P0 | 3 | idle/walk/run/jump com pés estáveis |
| 7 | vestuário/cabelo/acessórios, P0 | 3–6 | sem penetração além das tolerâncias |
| 8 | quatro braços/olhos e minotauro, P1 | 2–7 | mesmas APIs; roupa adaptável |
| 9 | drider, naga, centauro e asas, P1 | 8 | capabilities específicas |
| 10 | catálogo, LOD e otimização, P1 | 5–9 | medir performance e export |
| 11 | outras famílias, P2 | 9–10 | ampliar registries sem reescrever core |

MVP = humanoide, chibi, bighead, uma família bovina, quatro braços como teste de arquitetura, quatro animações compatíveis, pequeno catálogo de cabelo/roupa e export GLB. MVP não deve prometer todos os monstros, roupas e materiais do documento antes de validar núcleo. Extensões: quadrúpedes compartilham spine e limb modules; aves compartilham cabeça e asas; répteis, peixes e anfíbios requerem capabilities de natação ou rastejo; insetos, aracnídeos e crustáceos precisam placas e várias cadeias; moluscos/cefalópodes exigem tentáculos e formas implícitas; amorfos podem não ter esqueleto convencional. Nenhuma dessas morfologias deve forçar campos head/arms/legs em config.


---

# Cobertura, lacunas e decisões (histórico da revisão 1)

**Nota de atualização:** consulte o capítulo 29 para o status atual e o capítulo 28 para as provas numéricas executadas na revisão 2. As declarações abaixo descrevem apenas o primeiro ciclo.

| Área | Evidência | Cobertura | Pendências / próxima ação |
|---|---|---|---|
| CharsCraft | 18 trechos de código/docs | pesquisa parcial | percorrer árvore completa, testes, execução, snapshots e schemas completos |
| PS1 hardware | PSX-SPX, GTE, GPU, VRAM | pesquisa aprofundada inicial | confrontar manuais originais, precisão fixa, blending e testes |
| Corpus visual | 3 capturas Vagrant Story, código Quake | pesquisa inicial | coletar todos os jogos por plataforma, malhas e contagens verificáveis |
| Anatomia e body plans | contratos e blueprint propostos | requer PoC | implementar grafo e loops de quatro braços |
| Geometria | QEM, dual contouring e comparação | pesquisa parcial | fontes primárias de todos os métodos, benchmark, protótipos |
| Cabeças e cabelo | análise parcial CharsCraft e propostas | pesquisa parcial | literatura específica, estudo de atlas de rosto, scalp e múltiplos olhos |
| Vestuário e sockets | bodyFit, clothCollision, XPBD | pesquisa parcial | comparar transfer de peso e CCD, resolver saia animada |
| Texturas | métodos propostos, documentação histórica | pesquisa parcial | pesquisa primária de técnicas artísticas, corpus e previews |
| Shaders | GPU, fórmulas propostas | requer PoC | compilar GLSL/WGSL e teste com hardware/refs |
| Rig/animação | Pinocchio, DQS, FABRIK, Spore | pesquisa aprofundada inicial | implementar locomoção, pesos geodésicos e poses adversas |
| Spore | publicação de 2008 | pesquisa parcial | fontes primárias de modelagem, skinning, pintura, UI |
| Bibliotecas | xatlas, meshoptimizer, BVH, Manifold, glTF | pesquisa parcial | auditoria das demais, release/licenças, benchmark |
| Arquitetura/stack | propostas e repo | requer PoC | comparar WebGL/WebGPU/alternativas com fixtures |
| UI e export | exporter e Khronos | pesquisa parcial | testes de UX, round-trip em engine externa |
| QA/performance | invariantes e metodologia | requer PoC | criar harness, executar e medir |
| Expansões e catálogo | body plans e parâmetros exemplificativos | pesquisa inicial | inventário exaustivo de schemas e locomoção não humana |
| Experimentos | 14 protocolos planejados | requer PoC | executar apenas após definir fixtures e gates |

### Decisões provisórias (ADR)
- ADR-01: grafo tipado + árvore de transformação; rejeitar grafo totalmente livre até validação de topologia. Reversível: novas famílias e restrições podem ampliar gramática.
- ADR-02: topologia paramétrica como caminho principal, SDF auxiliar; revisão se união local falhar repetidamente.
- ADR-03: pipeline visual independente, efeito de ordenação histórico opcional; revisar com capturas reais.
- ADR-04: LBS para baseline exportável, DQS opcional; revisar por pose e round-trip.
- ADR-05: fitting estático e rig de roupa antes de XPBD; revisão por clipping e custo.
- ADR-06: TS/Three.js primeira fatia vertical, WASM sob evidência de profiling; stack não definitiva.
- ADR-07: GLB + JSON + atlas + manifest, sem dependência de Blender.

### Limitações explícitas
Esta é uma base documental inicial multitemática, não pesquisa científica concluída. Não houve execução de provas, compilação de shaders, medição de desempenho, auditoria de todo repositório, coleta de capturas de todos os jogos, verificação de cada biblioteca ou inventário completo de cada parâmetro. Os diagramas são originais e conceituais; não são renders de uma aplicação existente. As estimativas não são benchmarks. A pesquisa futura deverá aprofundar fontes específicas e registrar resultados observados. Nenhum código do CharsCraft foi modificado.


---

# Bibliografia verificável e fontes

- PSX-SPX: [GPU](https://psx-spx.consoledev.net/graphicsprocessingunitgpu/), [GPU misc](https://psx-spx.consoledev.net/dev/ps1/gpu/misc/), [VRAM](https://psx-spx.consoledev.net/dev/ps1/gpu/video-memory-vram/), [atributos](https://psx-spx.consoledev.net/dev/ps1/gpu/rendering-attributes/), [GTE](https://github.com/psx-spx/psx-spx.github.io/blob/stable/docs/geometrytransformationenginegte.md). Documentação técnica de comunidade, não manual oficial da Sony; confrontar com hardware.
- Hecker et al. (2008). [Real-time Motion Retargeting to Highly Varied User-Created Morphologies](https://doi.org/10.1145/1399504.1360626), [página do autor](https://chrishecker.com/Real-time_Motion_Retargeting_to_Highly_Varied_User-Created_Morphologies).
- Baran e Popović (2007). [Automatic Rigging and Animation of 3D Characters](https://dspace.mit.edu/entities/publication/02216671-1424-4552-a2d3-74cec29e2062).
- Garland e Heckbert (1997). [Surface Simplification Using Quadric Error Metrics](https://www.cs.cmu.edu/~garland/quadrics/).
- Ju, Losasso, Schaefer e Warren (2002). [Dual Contouring of Hermite Data](https://profiles.wustl.edu/en/publications/dual-contouring-of-hermite-data/).
- Kavan et al. (2008). [Geometric Skinning with Approximate Dual Quaternion Blending](https://users.cs.utah.edu/~ladislav/kavan08geometric/kavan08geometric.html).
- Aristidou e Lasenby (2011). [FABRIK](https://www.sciencedirect.com/science/article/pii/S1524070311000178).
- Macklin, Müller e Chentanez (2016). [XPBD](https://doi.org/10.1145/2994258.2994272).
- id Software. [Quake MODELGEN](https://github.com/id-Software/Quake-Tools/blob/master/qutils/MODELGEN/MODELGEN.C).
- [CharsCraft](https://github.com/raillen/charscraft): links por arquivo e linhas no capítulo de auditoria.
- [xatlas](https://github.com/jpcy/xatlas), [meshoptimizer](https://github.com/zeux/meshoptimizer), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), [Manifold](https://github.com/elalish/manifold).
- [GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html), [Khronos glTF](https://registry.khronos.org/glTF/), [glTF-Validator](https://github.com/KhronosGroup/glTF-Validator).
- MobyGames: [Vagrant Story screenshot 23833](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23833/), [23841](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23841/), [696827](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/696827/).

Os trabalhos científicos são referências bibliográficas localizadas e consultadas por seus registros/páginas e trechos disponíveis; não alegamos leitura integral de todos os artigos. Nenhum material protegido é redistribuído. A bibliografia deve ser expandida com fontes primárias por algoritmo, estudos de arte e licenças de código antes da implementação definitiva.


---

# Spore: morfologia, pintura e animação independentes

**Evidências:** [Hecker et al., SIGGRAPH 2008](https://doi.org/10.1145/1360612.1360626); [Maxis Sketches, SIGGRAPH 2007, página do coautor Andrew Willmott](https://www.andrewwillmott.com/maxis-sketches); [Player-driven procedural texturing, registro bibliográfico](https://dblp1.uni-trier.de/rec/conf/siggraph/DeBryGHQSW07.html). O índice do coautor confirma apresentações sobre pintura procedural e Rigblocks (objetos deformáveis pelo jogador). Não demonstra que todo o pipeline de pele, topologia ou UV de Spore use um algoritmo particular. O site de Chris Hecker redirecionou para aviso de indisponibilidade nesta consulta; o registro ACM continua sendo referência. Não copiamos código do jogo.

## Transferência de conceitos

| Problema | Evidência publicada | Adaptação proposta | Risco / teste |
|---|---|---|---|
| Reutilizar movimentos com esqueletos distintos | Hecker et al. descrevem representação independente da morfologia e preservação de relações e estilo | Clip semântico com alvos, contatos, intenções e fases, compilado para cada rig | Alvo inalcançável; testar quatro braços, perna única, cauda |
| Objetos ajustáveis | Rigblocks, apresentação Maxis | Módulos declarativos de superfície com sockets, parâmetros e volumes de exclusão | Acessório pode ficar sem suporte; rejeitar encaixe sem contato |
| Pintura controlada pelo jogador | Player-driven procedural texturing | Operadores de pintura por regiões e coordenadas da superfície | UV instável após alteração topológica; reprojetar marcas por landmark |
| Distribuição de elementos | Fast Object Distribution, apresentação Maxis | Scatter determinístico de escamas, penas e manchas, com separação mínima | Distribuição visualmente repetitiva; medir cobertura, colisão e orçamento |
| Edição da coluna | Referência funcional do editor, algoritmo interno não auditado | Spline com nós de raio e frame transportado | Dobras e auto-interseções; limitar curvatura e relação raio/distância |

## Modelo de retargeting proposto

Definir ações como `reach`, `support`, `look`, `swing`, `fold`, e não rotações em `UpperArm_L`. Cada ação tem papel semântico, região alvo, intervalo de fase, prioridade e tolerância. Compilar primeiro o grafo de capacidades; associar braços por papel, lado, cadeia alcançável e ausência de conflito. Se uma criatura tem quatro braços, atribuir os dois superiores a gesto principal e inferiores a gesto secundário, ou mapear todos em simetria. Isso é proposta nossa, não descrição literal de Spore.

```text
resolve(action, morphology, state):
  candidates = chains_with_role(action.role)
  score = reach_error + collision_cost + continuity_cost + role_penalty
  allocate distinct chains in priority order
  solve contact goals, then orientation and style offsets
  if infeasible: lower priority or mark unsupported; never stretch bones silently
```

Atribuição ótima por matching bipartido é útil quando há vários alvos concorrentes; custo cúbico em número de cadeias se usado algoritmo húngaro, desnecessário para dois braços. Para preview, greedy determinístico por prioridade; se não satisfizer, tentar matching global. Não atribuir simultaneamente contato de apoio e gesto à mesma cadeia sem uma transição explícita. Movimento autorado continua útil: curvas semânticas e regras procedurais são complementares. A ferramenta final não depende de animações de Spore.

## Pintura e módulos

Uma máscara pode ser função de altura normalizada, distância geodésica a uma região, curvatura, orientação da normal ou UV local. Exemplo: escamas nas costas com células Voronoi alongadas, máscara de espinha, gradiente ventral e borda de pigmento. Camadas `base`, `coat`, `detail`, `markings` são operadores com inputs declarados, não cópias do jogo. Mudança de tamanho da cabeça mantém marcas ligadas a landmark; mudança de família incompatível preserva apenas as camadas semanticamente válidas. Prioridade: armazenar máscara paramétrica, não coordenadas absolutas do atlas.

## O que permanece desconhecido

Não verificamos código interno, patente específica, mesher exato, algoritmo de atlas ou todos os slides. As apresentações e artigos fundamentam decisões, mas não demonstram que o mesmo sistema produza malhas PS1 com poucas centenas de triângulos. A prova exigida é um corpo variável com topologia e rig utilizáveis sem modelo externo. Não usar a reputação do jogo para substituir esse teste.


---

# Corpus histórico, visual e arqueologia de assets

A fidelidade depende de separar modelo, enquadramento, iluminação, textura, animação e resolução do sistema. Uma imagem de jogo não permite contar triângulos ocultos, determinar tamanho de atlas ou inferir o rig. **Não há contagens históricas medidas nesta pesquisa.** O capítulo 02 apresenta metas de produção, não fatos históricos. Use captura nativa da versão original, sem filtros ou remaster. Links para imagens originais são preferíveis a redistribuição não autorizada.

## Evidências diretamente localizadas

| Fonte | Plataforma | O que permite avaliar | Limite |
|---|---|---|---|
| [Dino Crisis, galeria](https://www.mobygames.com/game/2822/dino-crisis/screenshots/playstation/) | PS1 1999 | silhuetas humana e animal, composição em jogo | não mede topologia |
| [Vagrant Story, combate](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23841/) | PS1 2000 | leitura de personagem em plano aberto | resolução da captura não é a resolução interna |
| [Vagrant Story, diálogo](https://www.mobygames.com/game/3728/vagrant-story/screenshots/playstation/23833/) | PS1 2000 | enquadramento facial e pintura de detalhes | não confundir cutscene real-time com FMV |
| [Vagrant Story, entrevistas de 1999](https://shmuplations.com/vagrantstory/) | tradução de entrevistas | artistas relatam restrições de polígonos em modelagem e animação | não fornece contagem universal |
| [Metal Gear Solid, captura](https://www.mobygames.com/game/2511/metal-gear-solid/screenshots/playstation/52060/) | PS1 1998 | referência de jogo e interface | precisa de outras vistas do corpo |
| [Max Payne, captura Windows](https://www.mobygames.com/game/4529/max-payne/screenshots/windows/18984/) | PC 2001 | iluminação, proporção humana, aparência de textura | não prova origem fotográfica de cada textura |
| [Parasite Eve, página do jogo](https://www.mobygames.com/game/3593/parasite-eve/) | PS1 1998 | ponto de entrada para corpus RPG | imagens devem ser auditadas por versão |
| [Quake, fonte oficial](https://github.com/id-Software/Quake), [MDL](https://formats.kaitai.io/quake_mdl/index.html) | PC 1996 | frames de vértices quantizados e pele indexada; costuras UV | formato não é estatística de cada modelo |
| [Quake II, fonte oficial](https://github.com/id-software/quake-2) | PC 1997 | fonte para MD2 e animação por frames | assets comerciais separados |
| [Quake III, qfiles.h](https://github.com/id-Software/Quake-III-Arena/blob/master/common/qfiles.h) | PC 1999 | formato MD3, superfícies, tags e frames | código GPL não libera dados do jogo |
| [Half-Life, studio.h](https://github.com/ValveSoftware/halflife/blob/master/engine/studio.h) | PC 1998 | formato studio com ossos | SDK tem licença própria, não é licença permissiva geral |

## Fichas de direção artística por jogo

Estas fichas são hipóteses de análise e metas de observação para o corpus, **não** inspeção individual de arquivos comerciais. Linhas sem links de captura específica permanecem na fila de coleta visual. Cada jogo deve ter pelo menos: 3 enquadramentos, 2 classes de personagem, 1 pose dinâmica e origem registrada. Não inferir detalhes internos de screenshots.

| Jogo / edição original | Foco de investigação | Regra implementável proposta |
|---|---|---|
| Resident Evil 1 (PS1 1996) | humano e monstros, personagem 3D sobre fundos pré-renderizados | volumes claros e detalhes pintados para câmera distante |
| Resident Evil 2 (PS1 1998) | roupas, zumbis e rostos, fundos pré-renderizados | faces simples e variações por decal |
| Resident Evil 3 (PS1 1999) | contraste de roupa e criaturas maiores | silhueta de vestuário distinta; sombreado de roupa no atlas |
| Dino Crisis 1 (PS1 1999) | personagens humanos e répteis em ambiente 3D | humano realista e caudas articuladas, textura de pele em grandes massas |
| Dino Crisis 2 (PS1 2000) | leitura em ação e criaturas | dentes/garras só onde alteram contorno, pernas com anéis de flexão |
| Silent Hill (PS1 1999) | proporções, horror, fog e contraste local | pintura suja localizada; fog independente da malha |
| Metal Gear Solid (PS1 1998) | leitura top-down, rosto e uniforme | áreas de valor bem separadas, menos geometria facial à distância |
| Vagrant Story (PS1 2000) | pintura expressiva, armaduras, anatomia | bordas pintadas, alocação de triângulos em silhueta e juntas |
| Final Fantasy VII (PS1 1997) | modelos de campo versus batalha | dois perfis reais de proporção/topologia, não apenas escala |
| Final Fantasy VIII (PS1 1999) | humanoides esguios e rostos | cabeça com mandíbula e nariz em perfil, UV facial dedicado |
| Final Fantasy IX (PS1 2000) | fantasia e estilização | proporções específicas por família e expressividade de mãos |
| Tekken 3 (PS1 1998) | deformação em luta, membros visíveis | proteger loops de cotovelo, quadril e joelho |
| Soul Blade (PS1 1996/97) | armaduras, silhuetas e animação de luta | peças rígidas com sockets e limites angulares |
| Parasite Eve (PS1 1998) | humanos e horror biológico | contraste entre anatomia reconhecível e mutações modulares |
| Tomb Raider (PS1/PC 1996) | contorno icônico, segmentos articulados | quinas intencionais e juntas segmentadas opcionais |
| Nightmare Creatures (PS1 1997) | monstros, silhuetas de terror | mãos e ombros enfatizados; deformações fortes |
| MediEvil (PS1 1998) | esqueleto e fantasia caricatural | segmentos ósseos independentes, cavidades e dentes econômicos |
| Legacy of Kain: Soul Reaver (PS1 1999) | criaturas e personagens fantásticos | asas/caudas integradas a sockets; evitar cortes abruptos |
| Castlevania: Symphony of the Night (PS1 1997) | elementos 3D dentro de jogo predominantemente 2D | não usar sprites como evidência de topologia 3D |
| Quake (PC 1996) | pele indexada e vértices animados | paleta coerente, textura pintada; export opcional de frames |
| Quake II (PC 1997) | evolução de alias model e skins | comparar densidade com Quake I por asset real |
| Quake III Arena (PC 1999) | modelos segmentados e tags | sockets de montagem, sincronização de segmentos |
| Half-Life (PC 1998) | rig e personagens em tempo real | rig semântico, combinações de animação |
| Unreal (PC 1998) | criaturas, materiais e ambiente | separar aparência de mesh da iluminação de cenário |
| Unreal Tournament (PC 1999) | leitura de personagens em movimento | silhueta legível e equipes por recoloração |
| Thief (PC 1998) | baixa luz, leitura de humanoides | teste de contraste em iluminação escura |
| System Shock 2 (PC 1999) | roupa industrial e mutações | camadas de superfície sem geometria desnecessária |
| Deus Ex (PC 2000) | corpos vestidos e rosto | UV de rosto e silhueta modular |
| Max Payne (PC 2001) | detalhamento fotográfico e tecido | compositing de imagens próprias, sombra pintada, resolução moderada |
| Morrowind (PC 2002) | raças, cabeças, equipamento | famílias cranianas e compatibilidade de roupa |
| Gothic (PC 2001) | vestuário e criaturas | construção de painéis e armaduras legíveis |
| Warcraft III (PC 2002) | leitura RTS, proporção exagerada | orçamento por distância de câmera; mãos e armas grandes |
| Dungeon Siege (PC 2002) | party RPG, vista distante | atlas unificado e contraste entre membros do grupo |
| American McGee's Alice (PC 2000) | estilização sombria, formas distorcidas | deformação intencional controlada por perfil |
| Outros: Chrono Cross, Xenogears, Ape Escape, Legend of Dragoon | ampliação RPG e cartoon PS1 | separar proporções e limitações reais de nostalgia |

## Protocolo de arqueologia reproduzível

1. Registrar título, região, plataforma, revisão, resolução interna e método de captura. 2. Classificar FMV, menus, modelo de campo, batalha ou cutscene. 3. Se houver acesso legal ao asset, registrar checksum, formato, número de triângulos após triangulação e número de vértices tanto geométricos quanto após duplicações UV. 4. Somar texels efetivamente usados e dimensões das imagens; diferenciar páginas VRAM e atlas por personagem. 5. Não distribuir ROMs, texturas, modelos ou dados proprietários. 6. Comparar silhueta em 64, 128 e 240 pixels de altura; testar fundo neutro e iluminação equivalente. 7. Registrar observações de autoria e divergências; não declarar que um efeito seja de hardware por mera semelhança.

**Critério de conclusão futura do corpus:** no mínimo três títulos por família gráfica com métricas verificáveis quando disponíveis, e todas as fichas de títulos com capturas identificadas. Nesta revisão somente os links acima foram localizados; o inventário integral de capturas e extrações legais permanece parcial.


---

# Geometria avançada: conexão, topologia e níveis de detalhe

Referências: [B-Mesh (2010)](https://doi.org/10.1111/j.1467-8659.2010.01805.x), método de modelagem por esqueleto e volumes de controle; [meshoptimizer, API](https://github.com/zeux/meshoptimizer/blob/master/src/meshoptimizer.h); [libigl](https://libigl.github.io/). A técnica B-Mesh é referência de arquitetura para formas articuladas, não dependência nem prova de topologia adequada ao orçamento PS1.

## Decisão por tipo de superfície

| Família | Construção | Complexidade / custo qualitativo | Preservar |
|---|---|---|---|
| Tronco humano | anéis superelípticos e patch de ombro/quadril | média; O(anéis × segmentos) | axila, cintura, landmarks |
| Braço/perna | sweep com raios anisotrópicos e frames transportados | baixa/média; linear no número de amostras | anéis adjacentes à junta |
| Pescoço/cabeça | bridge com loops compatíveis, face paramétrica | média/alta | pescoço e maxilar |
| Mão | palma com aberturas de dedos, dedos em sweeps ou mitene | alta em densidade baixa | polegar oposto, contato |
| Pé/pata/casco | loft assimétrico + sola e dedos | média | contato com solo |
| Chifre/garra/dente | sweep afunilado com cap único | baixa | ponta, raiz e curva |
| Asas | malha de membrana entre cadeias ósseas ou penas em leque | alta | borda e dobragem |
| Cauda/tentáculo | sweep ao longo de spline e raio decrescente | baixa | continuidade e flexão |
| Exoesqueleto | peças articuladas, sobreposição controlada | média | dobradiças e folgas |
| Ramificações não convencionais | patch topológico + união local implícita como fallback | alta; grid cúbico local | loop externo, IDs e pesos |

## Sweep robusto

Centro C(s), tangente normalizada T. Frame inicial por eixo menos paralelo a T; transportar normal de um ponto ao próximo pela rotação mínima que leva T anterior a T atual. Para tangentes quase opostas, subdividir a curva ou declarar singularidade; evitar Frenet puro em trechos retos. Em cada seção, ponto = C + N × rx × cos(theta) + B × ry × sin(theta), com expoente de superelipse opcional aplicado às componentes. Escolher amostras por erro de sagitta: r(1−cos(pi/n)) ≤ tolerância em unidades de modelo. Também considerar projeção em pixels no enquadramento alvo. N de um anel não precisa ser universal; preferir segmentos compatíveis na zona de união.

Triangulação de anéis de mesmo tamanho: duas faces por segmento por par de anéis; fechar extremos com fan ou patch planar. A ponta possui um único vértice topológico, não N vértices coincidentes. Para anéis N e M, uma costura monotônica em índices normalizados cria N+M triângulos na faixa fechada; otimizar fase e diagonal por custo de comprimento, normal, área e relação de aspecto. O protótipo em `examples/numeric_proofs.py` testa topologia de um cilindro irregular, não junções anatômicas completas.

## Junção de quatro braços

- Definir quatro patches torácicos separados por distância mínima entre contornos de socket. A área de cada abertura tem que caber no envelope do tronco; aumentar torso ou reduzir raio apenas se a política de autoajuste estiver habilitada.
- Criar loops de axila/ombro, remover faces internas do patch e unir contorno com primeiro anel do braço. Construir todos os patches antes de triangular o torso. Não inserir um segundo braço em uma face já consumida.
- Se contornos colidirem, resolver as restrições ou usar remeshing local no volume da axila. Preservar fronteira externa e seus IDs, costurar a superfície remeshed e reatribuir UV/weights pela semântica da região. Um SDF global destruiria o controle de loops.
- Validar cada aresta interior com incidência 2, fronteiras autorizadas com incidência 1; revisar orientação, componentes, área mínima, normais, auto-interseções, skinning e área de contato.

## Simplificação consciente de articulações

Para cada face de plano p=(a,b,c,d), acumular Q=p pᵀ em cada vértice. O erro de colapso em posição homogênea x é xᵀ(Qa+Qb)x. Adicionar custo por UV, cor e pesos, bloquear landmarks e bordas importantes. Não basta escolher menor QEM geométrico em bind pose: amostrar 4–8 poses extremas e penalizar erro de vértice deformado. A API de meshoptimizer oferece simplificação com atributos e locks; pesos ósseos exigem tratamento e validação próprios, especialmente IDs discretos (não interpolar IDs). Se a meta não é atingida sem romper invariantes, retornar limite real e relatório de qualidade.

## UV e costuras

Manter IDs topológicos separados de vértices de render duplicados por UV ou hard edge. Atlas semântico: frente/costas de tronco, face, couro cabeludo, membros, roupa e acessórios. Definir parâmetro `mirrorUV` por região, não global, pois cicatrizes e tatuagens assimétricas exigem ilhas independentes. Para malhas orgânicas de poucas faces, UV analítica oferece estabilidade em sliders; xatlas apenas para remesh/alta complexidade ou export final. Padding inicial 1–2 texels em atlas pequeno, ajustável conforme filtro/mips. Teste de checker, sobreposição permitida identificada e erro de texel density por região. Custo: UV analítica linear, charting/packing dependem da implementação; sem benchmarks medidos.

## Diagnóstico de defeitos

| Falha | Medida | Correção local |
|---|---|---|
| Buraco em axila | aresta boundary não autorizada | reparar loop e regenerar patch |
| Vertex flutuante | componente sem conexão ou socket inválido | rejeitar ou reconectar módulo |
| Degeneração na ponta | área próxima de zero | fan único e reduzir anéis |
| Sombra de seam | normais divergentes em mesmo ID topológico | compartilhar normal onde não há hard edge |
| Articulação colapsada | redução de área em pose e penetração | redistribuir loops/pesos; correção de pose |
| Forma excessivamente quadrada | erro de silhueta e poucas seções | mover vértices para contorno; não subdividir tudo |

Custo e confiança: fórmulas de sweep/QEM são fundamentadas; integração com corpos ramificados é hipótese. A aplicação precisa validar uma malha em repouso e animada antes de ampliar catálogo.

## Blueprint conceitual

![Conexões de quatro braços](pipeline-junction.svg)


---

# Catálogo anatômico, vestuário e encaixes: especificação de famílias

O catálogo é declarativo. Cada entrada registra `generatorId`, `familyVersion`, parâmetros, slots de conexão tipados, regiões de UV, landmarks, colisores, requisitos de rig, política de incompatibilidade e perfil de orçamento. Valores iniciais são propostas, não medições de anatomia real. Parâmetros normalizados em [0,1] só fazem sentido se o descriptor definir conversão para unidade de modelo.

## Famílias de cabeça

| Família | Estratégia de topologia | Landmarks / controles exclusivos |
|---|---|---|
| Humana, élfica | anéis crânio/face + loops de boca e órbitas | largura de testa, maçã, maxilar, nariz, ângulo de orelha |
| Orc, goblin | variante paramétrica humana com mandíbula e orelhas modificadas | projeção mandibular, presas, orelha e tamanho craniano |
| Esquelética | crânio com órbitas/cavidade modeladas e mandíbula rígida | espessura de osso, abertura orbital, dentes ausentes |
| Bovina, caprina | crânio longitudinal, focinho integrado e sockets dorsais | largura e comprimento do focinho, ângulo/curva dos chifres |
| Canina, felina | focinho loftado, transição orbital distinta | stop nasal, orelhas, nariz, vibrissas opcionais |
| Aviária | crânio com bico superior/inferior separado ou fechado | curvatura, profundidade e gape do bico, crista |
| Reptiliana, anfíbia | maxilar alongado/largo e olhos laterais | focinho, pálpebra, crista, papada |
| Pisciforme | cabeça afunilada, brânquias pintadas ou geométricas | opérculo, barbatanas, boca terminal |
| Insetoide, aracnídea | carapaça, olhos compostos e apêndices | quantidade e padrão dos olhos, mandíbulas, antenas |
| Alienígena, demoníaca | composição de famílias + modificações estruturais | assimetria, crista, chifres e olhos adicionais |
| Mecânica | volumes CSG/lofts e articulação rígida | painéis, sensores, placa frontal, dobradiças |
| Sem rosto | superfície fechada sem sockets faciais necessários | suavidade, fendas opcionais e máscara |
| Monstruosa assimétrica | patches locais, sockets editáveis e restrições | lado independente, placas, mandíbula secundária |

Olhos 2D: máscara com esclera, íris, pupila, highlight e pálpebra em camadas independentes; recolorir íris sem alterar contraste da pupila. Olhos 3D: geometria somente onde a protrusão altera silhueta, com esfera truncada e pivô de olhar. Para quatro olhos, gerar quatro IDs e sockets; resolver elipses orbitais com distância mínima baseada na maior largura, evitando penetrar a testa. Boca textura usa estados discretos de expressão; boca geométrica exige loop, cavidade e mandíbula. Um olho na testa pode ser decal ou patch real conforme perfil. Não colar textura de frente em qualquer cabeça: obter base tangente e deformar máscara via UV facial ou projeção local.

Modificações: chifre quebrado é sweep truncado com cap irregular; chifre ramificado demanda patch de junção; rachadura craniana pode ser linha pintada, cavidade precisa alterar topologia; placa óssea externa usa socket e contato; mandíbula múltipla exige múltiplas articulações; próteses substituem um módulo, não atravessam o membro antigo. O catálogo prevê elementos de horror fictícios por textura e volumes específicos, sem assumir que toda família tenha boca ou olhos.

## Couro cabeludo e superfícies de cobertura

Gerar scalp por offset da superfície craniana com máscara de hairline em coordenadas semânticas; raízes armazenadas como triângulo + coordenadas baricêntricas + orientação ou coordenada paramétrica estável. Para alterações topológicas, reancorar pela região e ponto mais próximo. Mechas seguem curvas com raio decrescente e seção achatada; unir grupos maiores em massa base. Tranças: três curvas helicoidais em torno de eixo comum e envelope; coque: curva espiral sobre volume achatado com base tangente; rabo de cavalo: raiz fixa, cadeia flexível; barba: máscara mandibular e clumps; penas: raque e duas faces em card, leque por socket; escamas: máscara UV por células sobrepostas, geometria apenas no contorno; jUBa: massa base e poucas mechas. Capas de cabelo em alpha requerem teste de ordenação e recorte; preferir alpha test para perfil retrô, transparência suave como opcional.

Solucionar conflito chapéu/chifre/cabelo em três etapas: volume de exclusão, poda/reconstrução de mechas e teste de cobertura. Não simplesmente empurrar todas as raízes para fora. Se chapéu cobre área, esconder somente região realmente coberta. Acessórios com suporte insuficiente retornam `cannotFit`, e a interface oferece alternativa; não deixá-los flutuando.

## Roupas e tipos de construção

| Grupo | Geometria e bordas | Regras de fitting e rig |
|---|---|---|
| Camiseta, camisa, uniforme, túnica | painéis de torso + loops de gola, cava, barra e mangas | uma abertura por braço vestido; peso local e exclusão de pele sob tecido opaco |
| Casaco, colete, manto | painéis frontais/laterais e abertura real | preservar abertura e sobreposição; colisão com peça interna |
| Calça, shorts | cintura + patch de virilha + tubos de cada perna | suporte a pernas adicionais por grammar; máscara individual |
| Saia, vestido | anéis de cintura a barra, pregas e fendas | rig de tecido + cápsulas de cada perna; não transferir pesos de uma única perna para saia inteira |
| Capa, poncho | painel triangular/retangular suspenso e borda | pinos em ombros, articulação secundária, aberturas de asas |
| Armadura | placas rígidas por região, bandas e juntas | attachment por bone; proibir placas que cruzem juntas sem dobradiça |
| Luvas e botas | superfícies da mão/pé ou volumes dedicados | número de dedos, casco/pata, sola estável e cobertura sem clipping |
| Sapatos e sandálias | sola, cabedal, tiras ou bota loftada | manter footprint, não esconder pé onde há aberturas |
| Vestes serpentinas/aracnídeas | túnica superior + painéis na base, aberturas especiais | novos body plans, sem calça humana forçada |

A gramática recebe conjunto de sockets `garment.arm`, `garment.leg`, `garment.tail`, `garment.wing`, etc. Cada peça define quantidade aceitável, política de abertura e capacidade de duplicar painéis. O mesh generator cria aberturas antes do conform. Para peças fechadas, SDF negativo indica invasão do proxy. Não ocultar pele como solução universal: áreas de decote, transparência e mangas abertas precisam ser preservadas. Colisões com acessórios exigem ordenação de camadas: pele, roupa íntima, roupa exterior, armadura, acessórios; exceções declaradas.

## Sockets semânticos e acessórios

| Categoria | Socket / região | Política |
|---|---|---|
| Chapéu/capacete | scalp crown e contorno de testa | clearance + contato, aberturas de chifre |
| Óculos/máscara | olhos, ponte nasal, orelha | adaptar largura e pontos de suporte |
| Brincos/piercings | lóbulo e região facial | seguir transformação local e volume real |
| Colar/cinto | loop de pescoço/cintura | sweep sobre superfície com margem |
| Mochila/bolsa/coldre | costas, cintura, ombro | múltiplos pontos de suporte e volume de exclusão |
| Bracelete/anel | punho/dedo por ID | adaptar raio local e preservar folga |
| Ombreira | socket de ombro por braço | evitar cruzar vizinho, rotação limitada |
| Props de jogo | mão/garra/suporte externo | matriz de empunhadura, compatibilidade de rig e socket |
| Próteses | socket estrutural do membro | substituir cadeia ou criar chain adapter |

Resolver posição e orientação no espaço local do owner; converter para bind/rest space antes de fitting. Armazenar `contactAnchors`, `collisionShape`, `priority`, `occupiedRegions` e `allowedOverlap`. Colisão intencional de cinto em tecido não deve ser confundida com invasão visual. Para quatro braços, cada bracelete tem ID de membro e não um enum `left/right` único.


---

# Materiais, atlas e emulação gráfica: especificação de implementação

Fontes: [PSX-SPX GPU](https://psx-spx.consoledev.net/graphicsprocessingunitgpu/), [atributos](https://psx-spx.consoledev.net/dev/ps1/gpu/rendering-attributes/), [GPU misc](https://psx-spx.consoledev.net/dev/ps1/gpu/misc/), [retângulos](https://psx-spx.consoledev.net/dev/ps1/gpu/render-rectangle-commands/), [Three.js WebGPU](https://threejs.org/manual/pages/webgpurenderer). O hardware não tem interpolação de perspectiva para UV, não tem Z-buffer convencional e oferece modos de textura de 4/8/15 bits. As cores indexadas e o framebuffer de 15 bits são conceitos distintos; 4 bits não significam 4 bits por canal. Dither não se aplica a todas as primitivas (por exemplo, os retângulos não são dithered). O bit superior da cor de textura participa das regras de semitransparência, não é simplesmente um canal alpha moderno. O modo de display 24-bit não implica rasterização 24-bit de todos os polígonos.

## Pipeline artístico de textura

Gerar em espaço de trabalho determinístico, por exemplo 256×256 ou 512×512 para pintar uma saída 128×128. Não aplicar ruído de alta frequência como substituto de arte. Basear cada textura em 3–5 massas de valor, detalhes regionais e bordas intencionais; escolha de cores por tema. Para textura fotográfica, importar imagens com licença adequada, corrigir contraste e iluminação de origem, recortar e projetar na região anatômica, remover detalhes que não sobrevivem à escala de saída, pintar sombras de contato e ajustar saturação à paleta. Não exigir banco de fotos ou geração por IA.

| Operador | Fórmula ou algoritmo | Usos e cuidados |
|---|---|---|
| Value noise | hash por vértice de grade, interpolação suave | manchas largas, baixa frequência |
| Perlin/simplex | gradientes pseudoaleatórios, interpolação; simplex por células simples | pele e variações de pigmento, não aplicar uniforme |
| fBm | soma de amplitudes decrescentes de noise em frequências crescentes | tecido, sujeira; limitar octaves ao Nyquist da saída |
| Voronoi | menor distância a pontos de células vizinhas | escamas, placas, poros estilizados; anisotropia pela região |
| Domain warp | avaliar noise em p + amplitude × vetor de noise | quebrar padrões repetidos; evitar distorcer landmarks |
| Máscara semântica | distância a região/landmark + faixa suave | maquiagem, sardas, ferrugem em juntas |
| Curvatura/AO baked | amostrar normal e raios no hemisfério, oclusão aproximada | sombra de cavidade, não pintar luz direcional obrigatória |
| Gradiente | interpolação de cores por máscara | barriga clara, focinho, couro, metal |
| Compositing | lerp base/camada com alpha e modo | normal, multiply, screen; calcular em espaço definido |
| Quantização | paleta fixa, mediana ou k-means determinístico | 16 ou 256 índices, ou RGB555; preservar cores identitárias |

Mapas de uso: pele = pigmento por região + marcas + sombra local; osso = gradiente bege/cinza + estrias; couro = grandes manchas e costuras; tecido = pregas pintadas orientadas por UV e linhas de costura; metal = contraste por planos e desgaste de borda; madeira = veios anisotrópicos; escamas = células deslocadas em filas e gradiente ventral; pena = raque e barbas no card; material alienígena = regiões e padrões controlados, não ruído arbitrário. Cicatrizes, ferimentos fictícios, tatuagens, maquiagem, pintas, rugas, remendos e sujeira são operadores regionais, com seed própria, não mudanças no rig.

## Schema de camada

```ts
type TextureLayer = {
  id: string; operator: string; regionIds: string[]; seed: string;
  enabled: boolean; opacity: number; color: [number, number, number];
  hueDegrees: number; saturation: number; brightness: number; contrast: number;
  scale: [number, number]; rotationDegrees: number; offset: [number, number];
  blendMode: 'normal' | 'multiply' | 'screen' | 'overlay';
  maskId?: string; sourceImageHash?: string;
  colorSpace: 'srgb' | 'linear'; parameters: Record<string, unknown>;
};
```

Importação: validar MIME e conteúdo, limites de dimensão/memória e direitos de uso; descartar metadados pessoais desnecessários. Não executar SVG arbitrário, não buscar recursos externos implicitamente. Editar UV scale/offset/rotation por ilha, permitir canais RGB/alpha e máscaras, preservar original não destrutivo e gerar preview de saída. Uma textura 128² RGBA8 usa 65.536 bytes sem mipmaps ou compressão; índice de 4 bits usa 8.192 bytes mais 32 bytes para CLUT de 16 entradas RGB555 armazenadas em palavras de 16 bits. No navegador expandir para RGBA ou usar textura de índices + paleta; não confundir economia de formato com consumo real de GPU. Recalcular somente ilhas/camadas sujas. Salvar seed, versão de operador, hash de input, modo de filtro e paleta no manifest.

## Emulação versus estilização

A interpolação em tela pode ser escrita `uv_affine = Σ λ_i uv_i`; perspectiva correta usa `Σ(λ_i uv_i/w_i) / Σ(λ_i/w_i)`. No GLSL ES, quando os varyings usam interpolação perspective-correct, enviar `uv*w` e `w` e dividir no fragmento recupera a combinação afim. O mesmo pode ser aplicado à cor de Gouraud se o objetivo é estudar a GPU. Em WGSL, `@interpolate(linear)` é candidato para interpolação sem perspectiva, sujeito a compilação e integração real. Não aplicar correção duas vezes. Snapping deve ocorrer depois do skinning e projeção, no espaço de tela da resolução interna. Não quantizar a malha exportada por engano. Em câmera estática, não criar jitter temporal aleatório no perfil autêntico. Na região próxima ao plano near, testar clipping antes de dividir por w.

```wgsl
// Trecho conceitual: não é um shader completo nem compilado.
struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) @interpolate(linear) uv: vec2<f32>,
  @location(1) @interpolate(linear) color: vec3<f32>,
};
```

Dither histórico: PSX-SPX documenta a matriz de offsets 4×4 `[-4,0,-3,1; 2,-2,3,-1; -3,1,-4,0; 3,-1,2,-2]` para conversão condicional. Uma aproximação em software: adicionar offset ao canal RGB8, saturar no intervalo 0–255 e truncar para 5 bits. Dither Bayer genérico é opção artística, não identidade com esse pipeline. Para cor modulada e blend, implementar ordenação de operações da documentação e comparar com cenas de referência antes de chamar de fiel. Semitransparência PS1 oferece combinações de fundo/frente (média, adição, subtração e adição de quarto da frente); requer leitura do destino e ordem de primitivas, não apenas alpha blending padrão.

Modo de estudo ordering table: criar bucket por profundidade representativa de cada primitiva, ordenar buckets de longe para perto; manter ordem de inserção documentada e observar falhas de polígonos grandes que atravessam outros. Clipping, quad rasterization, transparência e máscara exigem trabalho adicional. Modo default: Z-buffer moderno, comportamento previsível durante edição. Resoluções propostas 256×240, 320×240 e 512×240 como opções, não como lista exclusiva do hardware; preservar aspect ratio e letterbox. CRT independente, desativado por padrão. Para PC 1995–1999 e 2000–2005, escolher perspectiva correta, iluminação e filtros coerentes com engine de referência, não impor distorção de PS1. 

## Matriz de testes gráficos

| Fixture | Teste | Gate |
|---|---|---|
| Triângulo oblíquo com checker | amostrar UV afim e perspectiva em três posições | fórmula numérica corresponde ao resultado GPU dentro de tolerância |
| Rampa de RGB | quantização 5 bits com dither ligado/desligado | máximo 32 níveis por canal no buffer quantizado |
| Câmera estática e movimento subpixel | snap com/sem jitter | mesma pose/câmera produz mesma imagem; deslocamentos discretos |
| Duas primitivas cruzadas | depth vs ordering | diferenças esperadas registradas, modo histórico não confunde com bug |
| Cabelo e recorte de roupa | alpha test e cobertura | nenhuma borda indevidamente mascarada |
| Mesmo personagem em seis perfis | materiais e silhueta | perfil não é apenas filtro de pós-processamento |

O script numérico testa fórmulas de interpolação e quantização, não a GPU. A compilação e a comparação de imagem permanecem gates de implementação.


---

# Rigging, locomoção, vestuário dinâmico e colisão

Referências: [Bounded biharmonic weights](https://doi.org/10.1145/2010324.1964973), [Spore retargeting](https://doi.org/10.1145/1360612.1360626), [Procedural locomotion of multilegged characters](https://onlinelibrary.wiley.com/doi/full/10.1002/cav.1467), [Rune Skovbo Johansen](https://runevision.com/thesis/), [XPBD](https://doi.org/10.1145/2994258.2994272), [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html). A tese de Johansen usa movimentos de referência e adapta contatos; não é método inteiramente sem dados. O trabalho de locomoção multípede é referência para separar gait manager, trajetória e planejamento dos pés sem depender de captura de movimento.

## Rig derivado da morfologia

Cada nó anatômico fornece uma cadeia com `jointId`, `parentJointId`, `restTransform`, `localAxis`, limites, papel semântico, massa aproximada, cápsula e grupo de simetria. O esqueleto é árvore; relações adicionais, como restrição entre mãos, são edges do solver, não dois pais do mesmo bone. Criar root global, verificar aciclicidade, calcular bind inversa e mapear IDs estáveis para índices locais somente na compilação/exportação. Não depender de ordem fixa de braços. Componentes rígidos: peso 1 em um bone. Superfícies contínuas: iniciar pesos por distância ao longo da cadeia e aplicar blend em anéis da junta. Normalizar e truncar a quatro maiores influências para interoperabilidade; topologia de corpo com múltiplos braços precisa restringir candidatos por região geodésica, para braço superior não receber peso do inferior próximo. Para roupas, transferir peso pelo ponto projetado em triângulo compatível e interpolação baricêntrica; se ponto equidistante de membros distintos, exigir máscara de região. Não usar só nearest bone.

| Método | Benefício | Limite | Decisão |
|---|---|---|---|
| Peso paramétrico local | barato e determinístico | exige topologia conhecida | default em loops gerados |
| Distância euclidiana | implementação simples | bleed entre superfícies próximas | fallback restringido por região |
| Geodésico/voxel | considera conectividade/volume | discretização e custo | estudo em junções complexas |
| Bounded biharmonic | otimização suave e não negativa | solver e custo em malhas degeneradas | offline/export, só se necessário |
| LBS | portabilidade glTF | twist e colapso em certas juntas | default; testar poses extremas |
| DQS | preserva volume em torção | bulging e portabilidade distinta | opcional em viewport, não prometer export igual |

LBS: x' = Σ w_i (G_i B_i⁻¹) x. B_i é transform de bind, G_i atual, ambos no mesmo espaço; usar convenção de matriz consistente. Em bind pose a transformação composta deve ser identidade para cada joint. Para IK de dois segmentos, lei dos cossenos e plano de pole vector; para cadeia genérica FABRIK alterna passes de trás para frente e frente para trás com comprimentos fixos. Alvo inalcançável: limitar à extensão máxima e reportar erro; respeitar limites e repetir se restrições mudarem solução. CCD é alternativa simples por rotação de joints, mas pode oscilar. Testar alvos colineares e comprimento zero (rejeitar), quaternions e sinais ao interpolar. Pseudocódigo:

```text
if distance(root, target) > sum(lengths):
  align chain toward target, apply limits, report residual
else repeat until tolerance or iteration budget:
  set tip = target
  backward: each parent = child + unit(parent-child)*length
  restore root
  forward: each child = parent + unit(child-parent)*length
  enforce constraints and recompute local rotations
```

## Locomoção sem clipes obrigatórios

Ciclo normalizado φ = fract(time × frequency + phaseOffset). `dutyFactor` define fração de apoio. No início do apoio, travar posição do pé no mundo; converter para local a cada frame, resolver IK, soltar em swing. Trajetória de swing interpolada com altura sin²(pi × progress) e deslocamento horizontal suave. Comprimento de passada por ciclo = velocidade/frequência; se exceder alcance, aumentar frequência ou limitar velocidade. Centro de massa aproximado = Σ m_i x_i/Σ m_i; quando houver apoio estático, projetar no polígono convexo de contatos e verificar margem. Polígono com um ou dois contatos é degenerado, usar distância a ponto/segmento e reconhecer equilíbrio dinâmico. Corrida/salto têm fase aérea, não exigir COM dentro do polígono durante voo. Jump: trajetória balística h(t)=v0 t−g t²/2, pré-crouch e absorção de pouso separados. Quatro braços: balanço com offsets e amplitudes diferentes, controle de clearance, evitar cruzamento. Movimento secundário de chifres rígidos não necessário; cauda, cabelo e capa usam cadeia elástica. Estilo retro pode amostrar clipes em 12/15 fps opcionalmente, interpolar ou manter pose por frame; export default 30 fps proposto, nunca chamar essas taxas de padrão histórico universal.

| Body plan | Gait / ações propostas | Fallback |
|---|---|---|
| Bípede realista, heroico, chibi | walk alternado; run com fase aérea; jump | limitar velocidade por alcance; chibi com passada curta |
| Bípede digitígrado | cadeia com metatarso e apoio de dedos | rig próprio, não esticar humano |
| Monópode | hopping, idle com apoio e equilíbrio | walk indisponível; substituir por hop explicitamente |
| Trípode | escalonar contatos para suporte | crawl/tripod walk; avaliar equilíbrio |
| Quadrúpede/centauro | walk sequencial, trot, gallop como expansões | trocar gait conforme velocidade |
| Aracnídeo | pares alternados com fases configuráveis | limitar avanço se poucos contatos |
| Serpentino/naga | onda de flexão, deslizar | sem jump terrestre padrão |
| Aquático, cefalópode | swim/jet, idle flutuante | desabilitar walk/run |
| Aviário/harpia | walk se pernas aptas, flap/glide separados | flight não implementado no MVP |
| Mecânico/segmentado | cadeia rígida e limites, marcha por contatos | movimentos impossíveis desabilitados |

## Colisão e roupa em movimento

Conform estático por campo de distância é apenas primeira etapa. Para `d(p) < margin`, projetar `p += (margin−d(p))∇d/||∇d||²` se gradiente estável. Smooth-min é aproximação, não distância exata; usar iteração limitada, comparar mesh real e preservar bordas. Em runtime: fazer skinning, calcular cápsulas/OBB por cadeia, broad phase BVH ou grid, resolver contato, validar. Para saia e capa, começar com ossos de tecido em leque e rotação secundária; empurrar proxies em pose e ajustar rig por IK. Se necessário, XPBD com partículas e constraints de distância/flexão; para constraint C, Δλ = (−C−α̃λ)/(Σ w_i||∇C||²+α̃), α̃=compliance/Δt². Atualizar posições por w_i∇C Δλ. Pinos têm massa inversa zero; desigualdade de colisão deve limitar multiplicador e evitar forças adesivas. Usar substeps, reset após teleporte, damping e limites de iteração. Auto-colisão de tecido é cara; broad phase e exclusão de vizinhos topológicos. Para glTF, deformação simulada arbitrária por shader não acompanha exportação: bake em bones adicionais ou morph targets amostrados quando necessário, validar tamanho e runtime; não prometer bake exato de todo tecido. MVP prefere rig de roupa com clipes bakeados.

## QA dinâmica

Avaliar repouso e amostras de 32 frames por clipe inicialmente, mais poses extremas. Colisão de pontos não basta: triângulo pode atravessar outro sem vértices internos; usar BVH de malha deformada, teste triângulo-triângulo e distância; CCD para movimentos rápidos ou substeps de detecção. Registrar par de regiões, frame, profundidade estimada e área afetada; filtrar sobreposição intencional declarada. Em hair cards, distinguir atravessamento oculto dentro de massa capilar de ponta visível no rosto. Foot slide: medir distância horizontal acumulada do contato durante fase de apoio, normalizar pela altura do personagem; meta inicial ≤0,5% de altura por passada (proposta). Se falhar, corrigir root motion e contato antes de alterar estilo do movimento. Sem medição real até PoC de aplicação.


---

# Stack, execução incremental, UX e interoperabilidade

## Comparação de alternativas

| Stack | Pontos fortes | Limitações | Uso proposto |
|---|---|---|---|
| TypeScript + Three.js WebGLRenderer | familiaridade, buffers, GLSL, glTF, fácil distribuição | WebGL2, GPU compute limitado, cuidado com main thread | primeira fatia vertical |
| TypeScript + Three.js WebGPURenderer + TSL | WebGPU e fallback WebGL2 do próprio renderer, shaders por nós | ShaderMaterial/RawShaderMaterial/onBeforeCompile não migram diretamente; reescrever efeitos | trilha paralela após testes de paridade |
| TypeScript + Babylon.js | vertex data, shaders, ferramentas e engine abrangente | API e export precisam de adaptação, custo de migração | alternativa se PoC indicar ganho |
| Rust + wgpu/WASM | controle, memória e paralelismo potencial | toolchain, bindings, maior custo de desenvolvimento | kernel somente se profiling demonstrar gargalo |
| C# + Godot/Stride | desktop e pipeline de jogo, APIs de mesh e rig | distribuição web e integração com UI de edição específicas | alternativa desktop, não baseline |

A [documentação oficial do Three.js](https://threejs.org/manual/pages/webgpurenderer) explicita restrição de materiais GLSL no WebGPURenderer. Não confundir fallback automático com compatibilidade de shaders. Escolha provisória: núcleo TS sem dependência de renderer, primeiro adapter WebGL2, export independente. WebGPU via TSL em branch de PoC; comparar imagem, estabilidade, perfil de device e export, não só FPS. Para libigl, C++ ou Rust, estudar WASM e custo de transferência. Nenhuma comparação de performance foi executada.

## Contratos de dados e invalidação

`CharacterDefinition` serializável é source of truth; `MorphologyGraph` compilado é derivado; `MeshData` com arrays tipados, `SurfaceQuery` (parametric point, nearest point, ray, normal, region), `RigData` e `AppearanceData` independentes de objetos Three.js. `RendererAdapter` cria e descarta GPU resources. `ExportAdapter` recebe snapshot imutável. A UI emite patches de comando, não manipula buffers. Usar registry de funções e schemas; composição, sem classes base para cada espécie. Nomes explícitos e pequenos operadores sem efeitos colaterais ocultos.

| Alteração | Invalidar | Preservar |
|---|---|---|
| Hue dos olhos | camada e material facial | corpo, rig, outros RNG |
| Comprimento do braço | métrica, patch, rig local, manga, contatos | IDs, texturas não dependentes |
| Adicionar braço | grafo, torso local, rig, vestuário, animação | IDs antigos e seeds independentes |
| Intensidade de snap | shader uniform | todas as geometrias e export asset |
| Perfil gráfico | orçamento, materiais, LOD, display | definição anatômica, configuração original |
| Trocar head family | cabeça, sockets associados, rig/roupa dependentes | corpo e acessórios compatíveis |

Hash canônico de inputs e versão do gerador por nó; ordenar chaves, normalizar unidades, definir política para NaN e −0; não usar índice transitório do array como identidade. Seeds derivadas de `(masterSeed, stableNodeId, operatorVersion, channel)`; namespaces independentes. Uma mudança de cor não altera RNG da geometria. PRNG de 32 bits tem colisões possíveis; para IDs persistentes use identificadores estáveis e hash mais amplo, não seed como chave única. Limitar tentativas de randomização e informar incompatibilidade. Locks por caminho semântico; randomizador aplica constraints depois de respeitar locks, nunca desbloqueia silenciosamente. Undo/redo por comandos inversos ou snapshots compactos e migração de schema explícita.

Execução: debounce/coalesce durante drag, versão de job e cancelamento cooperativo em worker; último resultado válido vence. Transferir ArrayBuffer com ownership claro ou copiar deliberadamente; sem compartilhar buffer transferido já destacado. Cache LRU por bytes, liberar geometry/texture/material quando sem referências. Preview simplificado durante drag, reconstrução final no término, sem botão aplicar. Renderizações e jobs desacoplados; FPS de viewport não mede latência de geração. Definir medição de p50/p95, picos e memória por perfil, com hardware/browser identificados. Metas propostas: drag mantém resposta visual inicial <100 ms, rebuild completo ≤500 ms para humanoide simples, alvo de 60 Hz quando possível; ajustar por benchmarks. Não alegar que metas foram alcançadas.

## UX

Layout viewport à esquerda, inspetor lateral à direita, acordeões Body, Anatomy, Head, Skin, Hair, Clothes, Accessories, Rig, Motion, Render e Export; árvore anatômica editável com add/remove/duplicate/mirror. Selection e gizmos mostram owner, socket e estado de compatibilidade. Sliders com número, unidade, min/max e reset; controles condicionais por schema; estado de lock visível. Preview imediato, indicador de job e erro de constraint com ação corretiva. Se resultado falhar, preservar última malha válida e destacar parâmetro problemático. Modos wireframe, normal, UV checker, bone, weight heatmap, colisões, ocultar roupas, views frente/lado/costas/3/4, iluminação fixa para comparação e timeline com scrubbing. Undo/redo de uma operação de drag como transação única. Acessibilidade: fontes sem serifa, light/dark, atalhos documentados, foco visível, labels textuais e feedback não dependente só de cor. Export informa triângulos, vértices GPU, atlas, bones, clips, draw calls estimadas e warnings. Não incluir edição da cena/engine inteira no MVP.

## Exportação

O [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) suporta skin, pesos, animações e extensões; quatro influências é meta de interoperabilidade, não limite absoluto do formato. LBS é mecanismo normativo; shader custom não é transferido arbitrariamente. GLB principal, glTF separado para pipeline editável; OBJ estático sem rig/anim, PLY para depuração geométrica e cor quando suportada; FBX opcional via conversor testado (Assimp tem exporter, mas fidelidade depende de versão). PNG de atlas e JSON completo preservados independentemente. KHR_materials_unlit para aparência baked sem iluminação adicional; PBR básico com vertex colors quando adequado; documentar gamma e filtros. `extras` para metadata de sockets ou nodes nomeados; consumidores podem ignorar extras, fornecer manifest sidecar. Não transportar segredo de procedência de imagens importadas.

```text
character.glb
character.definition.json
character.manifest.json
textures/atlas.png
textures/palette.png             # se houver
shaders/README.md                 # modo de reprodução de perfil
shaders/profile.glsl              # opcional, adapter por engine
validation/report.json
```

Manifest: units=meter, convenção handedness e eixos, transform root, versão, seed, perfil, material/atlas, bone IDs, clips (nome, duração, taxa, loop, root motion), sockets, licenças de inputs, warnings e hash de arquivos. Validar glTF Validator, importar em viewer independente e uma engine alvo, comparar bind pose, vértices, bounds, materiais e frames. Se cloth usa shader exclusivo, avisar e exportar variante bakeada se validada; se não, indicar perda. Para FBX testar reimportação e skin weights, não expor como pronto antes disso.

## Estratégia de qualidade e performance

Executar property tests em 1.000 seeds por família suportada no CI noturno e matriz menor no PR. Cross-product de parâmetros usar pairwise e fixtures adversas (mínimo/máximo, 4 braços, roupa incompatível, 4 olhos, simetria quebrada). Cada falha grava JSON, seed, versão, stack trace e artefatos. Testes topológicos contam incidência de arestas, componentes, áreas, normais finitas, UV válidas; checar self-intersection e orientação, não só Euler. GPU visual regression compara imagens em resolução fixa, com tolerâncias e pipeline de cor estável; preservar aprovação humana para fidelidade, semelhança histórica, silhueta e movimento. Performance: medir geração, upload, render, export, memória CPU/GPU (quando disponível), draw calls e GC separadamente. Testar CPU low-end e desktop, navegadores e fallback. Não usar número de polígonos como única métrica de qualidade. Registrar custo dos algoritmos em função de vértices, faces, joints e colliders; BVH build e refit medidos, caches invalidam apenas dirty nodes. Critérios de aceite por fase no roadmap, com gates desde a fase 1, não só ao final.


---

# Bibliotecas e licenciamento: matriz ampliada

Estado de manutenção nesta revisão: verificação de páginas e documentação, não auditoria completa de commits e releases. "Releases consultáveis" não significa SLA nem manutenção garantida. Fixar commit/tag, executar PoC, gerar SBOM e revisar licenças de dependências e assets. Não copiar código de projetos GPL ou SDKs restritos sem verificar obrigações e compatibilidade do produto. A pesquisa conceitual não exige incorporar código.

| Projeto / fonte | Linguagem | Licença / evidência | Papel e limite |
|---|---|---|---|
| [Three.js](https://github.com/mrdoob/three.js) | JS/TS | MIT do projeto, verificar tag | renderer, GLB; TSL e GLSL não intercambiáveis |
| [Babylon.js](https://github.com/BabylonJS/Babylon.js) | TS | Apache-2.0 a confirmar no tag | alternativa de engine, sem ganho medido |
| [meshoptimizer](https://github.com/zeux/meshoptimizer/releases) | C++/JS | MIT, releases consultáveis | simplificação com atributos/locks; preservação de skin a testar |
| [xatlas](https://github.com/jpcy/xatlas) | C++ | MIT | UV charting/packing; não rebuild durante drag |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | JS | MIT | raycast e queries; malha deformada precisa atualização |
| [Manifold](https://github.com/elalish/manifold) | C++/bindings | Apache-2.0 | CSG fechada; preservar UV/weights |
| [libigl](https://github.com/libigl/libigl) | C++ | MPL-2.0 principal; módulos copyleft separados | operadores de geometria e pesos; binding e licença por módulo |
| [OpenMesh](https://www.graphics.rwth-aachen.de/software/openmesh/) | C++ | conferir distribuição e licença antes de uso | half-edge/mesh processing, candidato |
| [Assimp](https://github.com/assimp/assimp/blob/master/LICENSE) | C++ | BSD-style, terceiros separados; releases consultáveis | conversão/export FBX experimental, round-trip obrigatório |
| [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) | Dart/JS build | conferir LICENSE do tag | conformidade, não arte |
| [MPFB2](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md) | Python/Blender | GPLv3 código, licença de assets separada | morphs, UX, rig; não incorporar nem depender de Blender |
| [MakeHuman](https://github.com/makehumancommunity/makehuman) | Python | verificar código e assets separadamente | parâmetros antropométricos e morphs, topologia humana |
| [MB-Lab](https://github.com/animate1978/MB-Lab) | Python | verificar estado/arquivamento, licença e assets | referência de anatomia e rig, não dependência |
| [UMA](https://github.com/umasteeringgroup/UMA/blob/master/LICENSE) | C#/Unity | MIT do repositório, assets terceiros separados; releases consultáveis | slots de avatar e DNA, engine específica |
| [Blockbench](https://github.com/JannisX11/blockbench) | JS | GPLv3 a verificar tag oficial | UX low poly, UV, plugins; referência, não incorporar |
| [Ready Player Me](https://readyplayer.me/) | serviço | termos e disponibilidade a verificar | UX/API de avatar; não dependência e não base de geração |
| [VRoid](https://vroid.com/en/studio) | aplicativo | termos proprietários | UX cabelo e roupa; inspiração conceitual |
| [Human Generator](https://www.humgen3d.com/) | addon comercial | termos a verificar | UX e catálogo; não copiar modelos |
| [Meshy](https://www.meshy.ai/) | serviço | termos a verificar | referência de produto apenas, fora do pipeline principal |
| [PSX-SPX](https://psx-spx.consoledev.net/) | documentação | referência de hardware; verificar redistribuição | GPU/GTE e precisão, não emulador |
| [PSn00bSDK](https://github.com/Lameguy64/PSn00bSDK) | C/C++ | conferir LICENSE por componentes | estudo homebrew, não dependência |
| [DuckStation](https://github.com/stenzek/duckstation) | C++ | licença atual a verificar | referência de implementação; não redistribuir BIOS/ROM |
| [Quake](https://github.com/id-Software/Quake) / [Quake II](https://github.com/id-software/quake-2) | C | GPL dos engines, dados originais separados | formatos e pipeline histórico |
| [Half-Life SDK](https://github.com/ValveSoftware/halflife/blob/master/LICENSE) | C/C++ | licença específica da Valve, restrita ao uso descrito | referência de formato studio; não copiar código |
| [LocomotionSystem](https://github.com/runevision/LocomotionSystem) | C#/Unity | conferir LICENSE | retarget de contatos e movimento, depende de exemplos |

**Gate de adoção:** para cada candidato real, fixture idêntica antes/depois, build reproduzível, compatibilidade de licença confirmada, footprint de bundle e memória, erro geométrico/visual, custo p95 e plano de substituição. Não adicionar OpenMesh, libigl, xatlas e Manifold simultaneamente sem necessidade. Os projetos proprietários e itens sem verificação individual permanecem referências e fila de pesquisa, não dependências aprovadas.


---

# CharsCraft: segunda rodada de inspeção de código

Leitura adicional de dez trechos (linhas 1–140 ou menos, quando o arquivo é menor) via GitHub. SHA abaixo é do blob, não commit de toda a árvore. Não houve checkout, execução ou alterações. Para afirmar causa de defeito, reproduzir e instrumentar; a matriz distingue dependência observada e risco inferido.

| Arquivo e intervalo | Implementação observada | Decisão proposta |
|---|---|---|
| [core/schema.ts L25–119](https://github.com/raillen/charscraft/blob/main/src/core/schema.ts#L25-L119), `fdf1126` | sanitização de objetos e defaults, compatibilidade de estilos e validação de decal | reaproveitar princípios de importação segura e migração; schema por family/node, limites e validação de grafo |
| [core/catalog.ts L29–124](https://github.com/raillen/charscraft/blob/main/src/core/catalog.ts#L29-L124), `30d6526` | CatalogOption, asset categories, art styles e presets de cabelo | adaptar catálogo para registro de funções e schemas, sem enum global rígido |
| [anatomy/bodyMetrics.ts L6–60](https://github.com/raillen/charscraft/blob/main/src/engine/anatomy/bodyMetrics.ts#L6-L60), `25d5f96` | BodyMetrics, BodyLandmarks e computeBodyMetrics | derivar métricas por nó; preservar operadores de proporção humana como um family adapter |
| [anatomy/landmarks.ts L18–130](https://github.com/raillen/charscraft/blob/main/src/engine/anatomy/landmarks.ts#L18-L130), `a853076` | FaceLandmarks, FaceRenderPlan, ExpressionRigState | substituir landmarks únicos por coleções por headId; reaproveitar decisões de expressão e face híbrida |
| [geometry/skinSurface.ts L7–28](https://github.com/raillen/charscraft/blob/main/src/engine/geometry/skinSurface.ts#L7-L28), `a49f61a` | blendWeights, rigidWeight e SkinSurface | extrair operadores de topologia e pesos, remover dependência de índices fixos e objetos de renderer |
| [garments/fitting.ts L35–126](https://github.com/raillen/charscraft/blob/main/src/engine/garments/fitting.ts#L35-L126), `d039aac` | silhouette top, sleeve end, skirt length, hem, cutoff e abertura frontal | adaptar parâmetros e regras de borda; modelar painéis com loops por membro |
| [garments/coverage.ts L10–134](https://github.com/raillen/charscraft/blob/main/src/engine/garments/coverage.ts#L10-L134), `9a16002` | BodyRegion e BodySide left/right/both, computeGarmentCoverage | substituir por regionId + nodeId + intervalos paramétricos; suportar transparência |
| [hair/clearance.ts L8–29](https://github.com/raillen/charscraft/blob/main/src/engine/hair/clearance.ts#L8-L29), `7717345` | HairClearanceParams, SphereCollider e applyHairClearance | generalizar proxies e preservar raiz ancorada; validar cobertura e colisão com head family |
| [animation/faceAnimation.ts L5–29](https://github.com/raillen/charscraft/blob/main/src/engine/animation/faceAnimation.ts#L5-L29), `591842f` | computeBlink e updateBlinkLids | reutilizar curva de blink, compilar por eyeId e expressão; não presumir par de olhos |
| [textureGenerator.ts L7–20](https://github.com/raillen/charscraft/blob/main/src/engine/textureGenerator.ts#L7-L20), `c2cbd5c` | barrel de caches, face, atlas, tecido, cabelo e studio | preservar isolamento de operadores; desenvolver compositing retro, atlas por regiões e versionamento |

## Sequência de reaproveitamento sem alterar original

1. Congelar uma referência de commit em projeto novo quando iniciar implementação; guardar snapshots de configuração e assets de teste com licença adequada. 2. Portar PRNG, sanitização, testes e funções matemáticas puras para core novo, isolando dependências do Three.js. 3. Portar operadores de loft, skinSurface e faceSurface com contrato de buffers e IDs; não copiar o builder humanoide inteiro. 4. Testar compatibilidade das funções de cabelo e fitting com SurfaceQuery e colisor variável. 5. Reutilizar exportador como referência de clone e conversão de materiais; garantir que nenhuma deformação de viewport seja apresentada como exportada sem verificação. 6. Se módulo exige HumanoidRig ou índices fixos, tratá-lo como adapter de família humana e não contrato geral.

Os trechos já lidos confirmam os limites de base humana, mas não excluem extensões posteriores. Faltam árvore integral, trechos restantes, build, execução de testes, comparação visual e causas concretas dos defeitos. O diagnóstico de roupas no plano original menciona bloqueio de QA visual; portanto a existência de fitting, clearance ou testes não garante que as falhas reportadas estejam resolvidas. Este capítulo complementa, não substitui, a auditoria inicial.


---

# Expansão de body plans e roadmap com dependências

A arquitetura deve suportar novos módulos sem antecipar todos os solvers. Um body plan define gramática, grafo inicial, restrições, rig capabilities e set de ações; proporção é um perfil dentro de um plano quando a topologia semântica não muda. Cabeça bovina não exige corpo novo; centauro exige novo tronco inferior com quatro membros de suporte, e aracnídeo uma base com múltiplos sockets segmentares. Uma cauda opcional exige cadeia adicional, não necessariamente outro body plan.

| Expansão | Módulos compartilhados | Novo contrato necessário | Locomoção futura |
|---|---|---|---|
| Quadrúpedes / mamíferos | cabeça, coluna, patas, pele, cauda | tronco horizontal e quadril/escápula | walk/trot/gallop |
| Aves | cabeça, bico, pernas e penas | asas, membrana/penas com cadeias | walk, flap, glide |
| Répteis / anfíbios | cauda, cabeça, pele, pernas | postura lateral e tronco baixo | crawl, hop, swim |
| Peixes | cabeça, cauda, materiais | nadadeiras e corpo longitudinal | ondulação e steering |
| Insetos / aracnídeos | pernas articuladas, olhos e carapaça | segmentos, muitos sockets, joints rígidos | gait multípede |
| Crustáceos | carapaça, pinças, pernas | simetria bilateral com segmentos | marcha lateral e swim |
| Moluscos | superfícies, materiais | concha, pé muscular | deslizar, rastejar |
| Cefalópodes | tentáculos, olhos, pele | braços flexíveis e ventosas | jet/swim |
| Serpentes | sweep e escamas | espinha segmentada e contato distribuído | ondulação lateral |
| Mitológicas / alienígenas | combinações de módulos | regras de compatibilidade, simetria livre controlada | capacidade por plano |
| Amorfos | implicit mesh, material | volumes deformáveis e rig não necessariamente esquelético | solver próprio, fora MVP |
| Mecânicas | peças rígidas, sockets, joints | dobradiças, limites, volumes duros | cadeia rígida e contatos |

## Fases e gates

| Fase | Dependências | Entrega / algoritmo | Gate e risco |
|---|---|---|---|
| 0 | nenhuma | especificação e fontes; congelar revisão | 31 tópicos mapeados; lacunas registradas |
| 1 | 0 | fatia gráfica e geométrica: loft, atlas, shader | humanoide simples sem filtro ainda parece retrô; shader compilado |
| 2 | 1 | schemas, IDs, grafo, constraints, seeds | add/remove/mirror sem alterar IDs e RNG de outros nós |
| 3 | 2 | humanoide realista, chibi e bighead; loops | malha fechada onde exigida, três silhuetas próprias |
| 4 | 2–3 | cabeça humana, bovina e olhos variáveis | landmarks e sockets corretos, quatro olhos sem interseção |
| 5 | 3–4 | atlas, layers, import e paleta | edição de cor não reconstrói rig; export PNG reproduzível |
| 6 | 1,5 | perfis gráficos e display | comparativo com fontes; affine/dither/snap independentes |
| 7 | 2–4 | rig por grafo e LBS local | bind pose identidade, 4 influências normalizadas |
| 8 | 7 | idle/walk/run/jump, IK e contatos | sem deslize relevante e capacidades incompatíveis desabilitadas |
| 9 | 3–8 | vestuário, scalp, sockets e QA dinâmica | roupa sem atravessamento visível no corpus de poses |
| 10 | 2–9 | quatro braços, olhos extras e assimetria | rig/roupa independentes de cardinalidade fixa |
| 11 | 10 | minotauro e humano-aracnídeo | módulos combinados, locomoção apta ou fallback explícito |
| 12 | 5–11 | GLB/JSON, bake e round-trip | validator sem erros; materiais e clipes comparados externamente |
| 13 | contínua | fuzz, visual QA, profiling e LOD | métricas e baseline em hardware real, sem regressões críticas |
| 14 | 11–13 | quadrúpedes e demais famílias | nova família sem modificar contratos do núcleo |

MVP = fases 1–9 em fatia reduzida, mais export GLB básico da fase 12 e QA contínua. MVP deve entregar três proporções, uma cabeça humana, roupa simples e quatro clipes em bípede; quatro braços é gate arquitetural inicial, mesmo se catálogo avançado for versão intermediária. V1 intermediária: cabeça bovina, minotauro, quatro braços e olhos, saia/capa dinâmica, seis perfis e export validado. V2: aracnídeos, múltiplos apoios, quadrúpedes, expansão de cabeças e roupas. Não esperar fase 13 para começar testes; contratos e validação são dependências de cada fase. P0: invariantes, determinismo, export; P1: variedade e fidelidade; P2: cloth avançado, ordering histórico, novas plataformas. Complexidade alta: junções de membros, topologia facial, motion multi-legged, cloth e export de deformação; média: schemas, UV, texturas, acessórios; baixa/média: UI básica, rigid pieces e preset simples. Estimativas qualitativas sem prazo ou benchmark.


---

# Catálogo de parâmetros e contratos de configuração

Catálogo normativo proposto para o primeiro design, não parâmetros históricos nem limites de anatomia humana real. Os números são defaults e limites de edição iniciais, sujeitos a validação. O registro de schemas é extensível: cada família declara apenas controles pertinentes. Unidade de comprimento interna: metro. `ratio` é uma fração da dimensão anatômica de referência, não uma escala global. `01` significa intervalo [0,1]. Campos não aplicáveis são ocultados e ignorados; dados incompatíveis mantidos em stash por familyId para restaurar ao alternar. Parâmetros compartilhados são transferidos por semanticKey + unidade e adaptador; não por coincidência do rótulo. Clamp acompanhado de aviso quando exceder restrição; lock nunca é ignorado silenciosamente.

| ID | Unidade / intervalo | Default | Invalidação / dependência |
|---|---|---|---|
| height | m / 0.3–4.0 | 1.75 | métrica global e rig; extensão futura fora desse range |
| shoulderWidth | ratio / 0.15–0.45 da altura | 0.24 | torso, sockets, roupas |
| torsoLength | ratio / 0.18–0.55 | 0.30 | torso, rig, top |
| torsoDepth | ratio / 0.06–0.30 | 0.13 | torso e conform |
| headHeight | ratio / 0.09–0.50 | 0.13 | head, hair, rig e colar |
| limbLength | ratio / 0.1–0.8 | por cadeia | chain, roupa, motion |
| limbRadius | ratio / 0.01–0.20 | 0.035 | chain e conform |
| massAppearance | 01 | 0.5 | perfis de volume, COM aproximado |
| musculature | 01 | 0.3 | raios e perfis locais |
| fatDistribution | 01 por região | 0.35 | superfície e roupa |
| posture | enum upright/relaxed/heroic/slouched/custom | upright | rest pose, envelopes |
| symmetryMode | enum mirror/independent | mirror | regras de geração por grupo |
| limbCount | inteiro / 0–8 por tipo no protótipo | por plan | grafo, patch, rig, roupa e motion |
| digitCount | inteiro / 0–6 | 5 humano | mão/pé, rig, acessórios |
| spineCurvature | graus / −45 a 45 | 0 | coluna, rig, suporte |
| shoulderOffset | ratio / −0.2 a 0.2 | 0 | patch e clearance |
| footType | enum human/hoof/paw/digitigrade/mechanical | human | foot geometry, contato e roupa |
| tailLength | ratio / 0–1.5 | 0 | cadeia e roupa; só se tail ativo |
| wingSpan | ratio / 0.3–3 | 1.4 | asa, roupa, rig; se wing ativo |
| tentacleSegments | inteiro / 3–24 | 8 | mesh e rig; se tentacle ativo |

## Perfis corporais e controles exclusivos

| Perfil | Proporção inicial (cabeça/altura) | Controle exclusivo proposto | Regra geométrica |
|---|---|---|---|
| Convencional | 0.13 | torsoBalance 01=0.5 | loops equilibrados |
| Realista | 0.125 | anatomyDefinition 01=0.7 | landmarks anatômicos de referência |
| Chibi | 0.33 | mittenSize 01=0.6 | membros curtos e mãos simplificadas |
| Super deformed | 0.42 | squash 01=0.7 | torso pequeno, cabeça dominante |
| Bighead | 0.26 | neckSupport 01=0.7 | manter extensão dos membros, suporte cervical |
| Heroico | 0.115 | taperV 01=0.7 | ombro largo e cintura marcada |
| Musculoso | 0.125 | muscleGroups 01=0.8 | picos locais de raio, não escala única |
| Robusto | 0.15 | abdomenVolume 01=0.7 | volume distribuído e postura |
| Magro | 0.13 | boneVisibility 01=0.5 | contornos de clavícula e juntas |
| Esguio | 0.12 | legRatio 0.35–0.65=0.52 | membros longos e taper |
| Atarracado | 0.18 | compactness 01=0.75 | torso largo, encurtar segmentos |
| Gigante | 0.12 | weightBearing 01=0.8 | pés e articulações dimensionados |
| Anão fantástico | 0.20 | limbStockiness 01=0.8 | torso largo e pernas curtas |
| Monstruoso | 0.20 | deformationBias 01=0.6 | patches assimétricos e suportes |
| Esquelético | 0.14 | ribSpacing ratio 0.03–0.12=0.07 | ossos e costelas, não corpo reduzido |
| Bestial | 0.16 | hunch 01=0.5 | postura e cadeia digitígrada opcional |
| Assimétrico | 0.14 | asymmetryStrength 01=0.35 | parâmetros independentes por lado |
| Mecânico | 0.14 | jointClearance m 0.005–0.08=0.02 | placas articuladas, folgas |
| Cadavérico | 0.14 | hollowness 01=0.6 | volumes afundados, marcas de superfície |

Cada perfil armazena também limites específicos de proporção e defaults de gait. Evitar estereótipos de gênero como restrição geométrica: configuração controla medidas independentes. `massAppearance` não define massa física real. Definir `headHeight` dentro do intervalo de cada perfil, ajustar se o total das seções não couber na altura final. O catálogo não presume que todas as anatomias usem medidas de humano.

## Cabeça, feições e cabelo

| ID | Tipo, intervalo, default | Dependência / efeito |
|---|---|---|
| headFamily | enum da tabela do capítulo 20, human | schema e topologia próprios |
| foreheadWidth, cheekWidth, jawWidth | ratio 0.3–1.2; 0.75/0.9/0.75 | face, UV, hairline e máscara |
| jawProjection, chinProjection | ratio −0.2 a 0.5; 0.1 | mandíbula, contorno |
| muzzleLength | ratio 0–1.2; 0.35 bovine | só família com focinho |
| beakLength, beakCurve | ratio 0.1–1.5=0.5; 01=0.4 | aviária |
| eyeCount | inteiro 0–8; 2 | orbital slots e atlas; respeitar espaço |
| eyeSize | ratio 0.05–0.35; 0.15 | loops/máscara e clearance |
| eyeSpacing | ratio 0.1–0.9; 0.42 | layout de múltiplos olhos |
| irisHue | graus 0–360; 30 | só camada de íris |
| pupilShape | enum circle/slit/compound/none; circle | atlas ou material |
| eyelidOpenness, browAngle | 01=0.8; graus −30–30=0 | expressão / rig facial |
| noseProjection, noseWidth | ratio 0–0.4=0.16; 0.05–0.4=0.18 | forma ou máscara, família com nariz |
| earSize, earAngle | ratio 0–0.6=0.25; graus −90–90=15 | sockets e acessórios |
| toothCount, fangLength | inteiro 0–32=0 visíveis; ratio 0–0.5=0 | abrir mouth family e orçamento |
| hornCount, hornLength, hornCurve | 0–6=0; ratio 0–1.5=0.4; 01=0.5 | chifres, exclusão de cabelo/chapéu |
| antennaCount | inteiro 0–4=0 | famílias compatíveis |
| scalpCoverage | 01=0.75 | máscara por head family |
| hairLength, hairVolume, curliness | ratio 0–3=0.4; 01=0.5; 01=0.2 | clumps, envelopes e colisão |
| clumpCount | inteiro 1–64=12 | orçamento de triângulos e cards |
| braidCount | inteiro 0–8=0 | estilo braid, chain secundária |
| hairColor, tipColor | RGB sRGB; paleta escolhida | camada de textura/material |
| beardStyle, featherStyle, scaleStyle | enum por family | módulos e máscaras |

## Vestuário, acessórios, materiais e movimento

| ID | Intervalo/default | Dependência |
|---|---|---|
| garmentFit | enum fitted/regular/loose; regular | conform, margem e painel |
| clearance | m 0.002–0.08; 0.008 | colisão; adaptar à escala |
| sleeveLength | ratio 0–1; 0.4 | por membro; loop de punho |
| necklineDepth, hemLength | ratio 0–1; 0.2/0.6 | painéis, cobertura |
| pleatCount | inteiro 0–16; 4 | saia/vestido, orçamento |
| openingWidth | ratio 0–0.5; 0.12 | casaco, fenda, asa/cauda |
| layerOrder | inteiro 0–20; por categoria | regras de sobreposição |
| accessoryScale | ratio 0.25–3; 1 | adaptar ao socket |
| accessoryOffset, accessoryRotation | vetor m / graus; zero | transformação local; restringir contato |
| layerOpacity | 01=1 | compositing |
| hue, saturation, brightness, contrast | graus 0–360; 0–2, 0–2, 0–2; 0/1/1/1 | textura e material somente |
| atlasSize | enum 16,32,64,128,256,512; 128 | packing, memória e texel density |
| paletteMode | enum indexed16/indexed256/rgb555/truecolor | perfil | quantização |
| uvMirror | bool por ilha, true humano simétrico | UV; off em marcas assimétricas |
| textureSeed, geometrySeed | string derivada | operador específico, não IDs |
| triangleBudget | inteiro 100–10000; por perfil | alocação de loops, LOD |
| internalResolution | enum 256×240/320×240/512×240/custom; 320×240 | display, não asset |
| vertexSnap, affine, dither, ordering | bool/01 por efeito; perfil | shader/display, independentes |
| gaitFrequency | Hz 0.2–5; 1.5 | stride e fase |
| strideLength | m 0.05–2; por altura | alcance da cadeia |
| dutyFactor | 01 0.1–0.95; 0.65 walk | contatos |
| stepHeight | ratio 0–0.35; 0.08 | swing |
| motionAmplitude | 01=0.5 | estilo e secondary motion |
| clipSampleRate | enum 12/15/24/30/60; 30 | bake e visual; não regra histórica |
| clothCompliance | número ≥0; solver específico | XPBD se habilitado; calibrar unidades |

## Schema exemplo e restrições

```ts
type ParameterDescriptor = {
  id: string; semanticKey: string; label: string; type: 'number' | 'enum' | 'boolean' | 'color';
  unit?: string; defaultValue: unknown; minimum?: number; maximum?: number; step?: number;
  values?: string[]; visibleWhen?: { capability: string; equals?: unknown };
  invalidates: string[]; randomization?: { distribution: 'uniform' | 'weighted' | 'triangular' };
};
```

Exemplo: `head.muzzleLength` visível apenas se `head.hasMuzzle`; limite depende da profundidade craniana e espaço de boca. `armCount` só existe no editor do body plan que permite braços; alteração requer validação de ocupação de sockets e comprimento mínimo de patch. `atlasSize` valida limite de memória. Randomização de tamanho não deve escolher combinações incompatíveis de altura, membros e torso; resolver dependências em ordem topológica, rejeitar após tentativas limitadas e preservar última configuração válida. Campos importados desconhecidos são preservados em metadata de migração ou rejeitados conforme schema, nunca executados. A UI usa IDs semânticos para exibir controles e não chama o mesh generator diretamente. O catálogo cobre famílias e parâmetros principais; calibrar ranges adicionais de cada peça/espécie na sua implementação.


---

# Provas numéricas executadas e plano de validação restante

**E — execução real:** `python examples/numeric_proofs.py` com Python 3 e biblioteca padrão, sem dependências externas. O código original de pesquisa está incluído no pacote. [Resultados JSON](examples/numeric-results.json). As provas são pequenas, isoladas e não executam CharsCraft, Three.js, shaders, malhas anatômicas nem um solver de animação. Não constituem benchmark.

| Experimento | Casos | Resultado observado | Limitação |
|---|---:|---|---|
| Recuperação de UV afim | 2.000 | erro absoluto máximo 3,33 × 10⁻¹⁶; diferença máxima de 0,507 em UV contra perspectiva | matemática escalar em CPU, sem clipping ou GPU |
| Quantização RGB555 com offsets | 4.096 | 32 níveis, intervalo 0–31 | canal isolado, sem modulação, blend ou framebuffer real |
| Loft fechado de anéis elípticos | 98 malhas, 9.310 triângulos | incidência 2, orientação consistente de arestas, Euler 2 e área não nula em todos os casos | sem interseção testada, axilas, skinning ou múltiplos membros |
| Streams determinísticos | 1.000 seeds | alteração/consulta de outro canal não modifica stream original | Python, não demonstra igualdade bit-a-bit TypeScript ou compatibilidade CharsCraft |
| Projeção de offset em esfera | 1.000 | erro máximo 2,64 × 10⁻¹⁶ | esfera analítica, sem smooth-min, pano ou pose |
| Truncar/normalizar pesos | 1.000 | erro máximo de soma 2,22 × 10⁻¹⁶; até 59,86% da massa original descartada no caso sintético extremo | normalização não implica boa deformação; demonstra necessidade de métricas de perda e topologia orientada |

A contagem de casos é diferente da quantidade de personagens. Nenhum personagem completo foi gerado nessas provas. O teste de loft confirma invariantes limitados, não certificação manifold universal. O teste de pesos é particularmente instrutivo: truncar para quatro influências pode perder informação importante; não basta conferir soma igual a 1. Na aplicação, medir massa descartada e erro deformado, restringir influências por regiões e reconstruir pesos se o limite for excessivo.

## Protocolos das 14 provas de conceito do produto

| ID / prova | Dependência | Critério de sucesso proposto | Estado |
|---|---|---|---|
| P01 humanoide PS1 | loft, face, atlas e perfil | silhueta convincente sem shader, malha/UV válidas, orçamento definido | não executada |
| P02 chibi | P01, schema de proporção | topologia própria, proporções editáveis, roupa e rig coerentes | não executada |
| P03 bighead | P01, schema | cabeça dominante com articulação funcional | não executada |
| P04 cabeça bovina | SurfaceQuery, lofts e sockets | focinho integrado, chifres fixos, olhos e mandíbula coerentes | não executada |
| P05 minotauro | P01/P04, corpo/rig | trocar família de cabeça sem reescrever corpo, locomoção ajustada | não executada |
| P06 quatro braços | grafo, junção e rig | quatro sockets, chains, mangas e índices independentes | não executada |
| P07 quatro olhos | face e UV | quatro IDs/landmarks, expressão e ausência de invasão | não executada |
| P08 híbrido aracnídeo | grafo multípede e base própria | múltiplos apoios válidos, rig e fallback de ação | não executada |
| P09 vestuário multibraços | P06, gramática de painéis | mangas/aberturas reais, fitting estático e em poses | não executada |
| P10 rig variável | P06 e skeleton compiler | bind pose, pesos normalizados, joints estáveis | não executada |
| P11 locomover proporções distintas | P02/P03/P10, IK | contatos e passada compatíveis, sem estiramento | não executada |
| P12 GLB game-ready | atlas, rig, clipes | validator sem erros e round-trip externo | não executada |
| P13 interseções animadas | P09/P11, BVH | detecção reproduzível em casos positivos e negativos | não executada |
| P14 seis perfis | P01, materiais e shaders | comparação controlada e identidade preservada sem jitter | não executada |

Para cada prova, hipótese = critério acima, métrica = invariantes e gates correspondentes nos capítulos técnicos; fixtures devem incluir configuração JSON, seed, versão, ângulos, luz, escala e frames. Dependências externas são avaliadas antes de integração. Resultado esperado não é resultado observado. Riscos principais: topologia de junções (P04/P06/P08), compatibilidade de garment (P09), skinning e movimento (P10/P11/P13), perda de aparência no export (P12), paridade GPU (P14). Cada prova será isolada antes de entrar no produto; não começar a aplicação definitiva nesta etapa.


---

# Matriz de cobertura consolidada dos 31 tópicos

Revisão 2: todos os tópicos do prompt possuem tratamento documental, mas nem todos atingiram profundidade suficiente para declarar pesquisa concluída. A matriz substitui o status da revisão inicial (capítulo 15, histórico). Estados: **Fundamentado** = proposta e evidências suficientes para iniciar uma prova; **Parcial** = há lacuna documental específica; **Requer PoC** = especificação existe, validação prática necessária; **Validado isoladamente** = somente propriedade numérica explicitamente testada. Não há porcentagens arbitrárias.

| Tópico original | Capítulos | Cobertura nesta revisão | Lacunas / próxima ação |
|---|---|---|---|
| 1 Papel e objetivo | 00, 29 | Fundamentado | manter pesquisa separada do produto |
| 2 Visão de produto | 00, 03, 10, 23 | Fundamentado | confirmar escopo MVP por fatia vertical |
| 3 Metodologia | 00, 16, 29 | Fundamentado | expandir fontes primárias específicas e anotar licença por revisão |
| 4 CharsCraft | 01, 25 | Parcial | 28 arquivos distintos lidos em trechos; árvore completa, execução e regressão pendentes |
| 5 PS1 histórico/técnico | 02, 18, 21 | Parcial | corpus completo, assets legais, medidas de contagens e confronto com hardware real |
| 6 Arquitetura anatômica | 03, 19, 23 | Requer PoC | validar sockets, gramática e junção de quatro braços |
| 7 Proporções e parâmetros | 03, 27 | Requer PoC | calibrar ranges e defaults para cada família |
| 8 Anatomias alternativas | 03, 19, 20, 22, 26 | Requer PoC | testar quatro braços, monópode, múltiplas cabeças e híbridos |
| 9 Geometria | 04, 19, 28 | Validado isoladamente | loft simples confirmado; junções e simplificação deformada pendentes |
| 10 Cabeças e face | 05, 20, 27 | Parcial | aprofundar literatura craniana específica, testar bovina, quatro olhos e topologias |
| 11 Cabelos e superfícies | 05, 20 | Parcial | benchmark de scalp, clipping e cards; referências artísticas originais adicionais |
| 12 Roupas | 06, 20, 22, 28 | Requer PoC | esfera isolada validada; fitting real, painéis e dinâmica pendentes |
| 13 Acessórios | 06, 20, 27 | Requer PoC | teste de contato, ocupação, clearance e prioridades |
| 14 Texturização | 07, 17, 21, 27 | Parcial | comparar corpus de texturas históricas; validar atlas e operadores no renderer |
| 15 Shaders | 08, 21, 28 | Validado isoladamente | matemática afim e quantização validadas; compilar GLSL/WGSL e comparar GPU |
| 16 Rigging | 09, 22, 28 | Validado isoladamente | normalização de pesos validada; bind, deformação, geodésico e export pendentes |
| 17 Animações | 09, 17, 22 | Requer PoC | contato, locomotion controller, quatro clipes e suporte multípede |
| 18 Spore | 09, 17 | Parcial | artigos/índice primário localizados; slides, patentes e pipeline geométrico interno não auditados |
| 19 Bibliotecas | 13, 24 | Parcial | licenças/tag de todos os candidatos, manutenção e benchmarks reais |
| 20 Arquitetura/stack | 10, 23 | Requer PoC | WebGL2 baseline; paridade TSL/WebGPU e alternativa Babylon |
| 21 Determinismo | 10, 23, 28 | Validado isoladamente | streams Python demonstrados; portar e testar TypeScript e invalidação real |
| 22 Interface | 11, 23, 27 | Fundamentado | protótipo UX e teste de acessibilidade com usuários |
| 23 Export | 11, 23, 24 | Requer PoC | GLB e round-trip; FBX e bake de deformações não validados |
| 24 QA | 12, 19, 22, 23, 28 | Requer PoC | harness real com seeds e frames, teste visual e desempenho |
| 25 Expansões | 14, 26 | Fundamentado | detalhar locomoção de novas famílias quando priorizadas |
| 26 Provas de conceito | 14, 28 | Parcial | seis provas numéricas executadas; 14 provas de produto ainda não executadas |
| 27 Documentação | todos, README | Fundamentado | HTML/MD, diagramas, exemplos e referências; corpus integral de capturas pendente |
| 28 Diretrizes código | 10, 23 | Fundamentado | lint, arquitetura e testes nas futuras implementações |
| 29 Roadmap | 14, 26 | Fundamentado | recalibrar prioridades com resultado de PoC |
| 30 Iteração | 15, 29 | Fundamentado | atualizar evidências e decisões a cada ciclo |
| 31 Instruções finais | 00, 29 | Fundamentado | respeitar proibição de dependência de modelos prontos e separar validação de hipótese |

## Registro das iterações desta revisão

- Ciclo A: fontes históricas e Spore, ampliar referências, distinguir arte de hardware; lacunas no corpus e no pipeline interno permanecem.
- Ciclo B: segunda rodada de inspeção estática de CharsCraft, contratos de topologia/rig/garment e parâmetros; não alterado o original.
- Ciclo C: materiais, shader, locomoção, stack, licenças, UX, export e QA; revisão de ADR WebGPU/GLSL.
- Ciclo D: seis experimentos numéricos, documentação de resultados, roadmap por dependências, cobertura dos 31 tópicos.

## Decisões de arquitetura atualizadas

ADR-01/02 mantidos: grafo semântico + árvore de transformação; superfícies paramétricas e união local. ADR-03 refinado: perfil de asset independente de display; depth moderno padrão; GPU histórica opcional. ADR-04: LBS e restrição por região, medir massa descartada de pesos; DQS opcional. ADR-05: fitting estático + rig de roupa antes de XPBD. ADR-06: TypeScript + WebGLRenderer primeiro, não migrar GLSL para WebGPURenderer sem reescrever em TSL/adapter. ADR-07: GLB/JSON/PNG/manifest, shader específico opcional. Todas as decisões podem ser revistas com evidências.

## Critério honesto de término

O mapa de 31 tópicos está documentado. A pesquisa não deve ser declarada integralmente encerrada enquanto faltar inspeção de código completa, corpus histórico verificável por jogo, fontes primárias para as lacunas e execução das provas de produto. As tabelas de metas não são benchmarks; não foram compilados shaders nem produzido personagem game-ready nesta revisão. O código original continua inalterado. O material já constitui especificação inicial para experimentos isolados, não autorização para implementar a aplicação inteira sem gates.


---

# V0.3 — Auditoria arquitetural e plano de substituição do CharsCraft

## Evidência e alcance

Consulta de leitura ao GitHub em 30/11/2026. Árvore recursiva `main`: SHA de árvore `81c2c955823e1e1c820daa59a631dcae9600a143`, resposta sem truncamento. Essa é a identidade da árvore retornada, não um SHA de commit. Foram identificadas 202 entradas sob `src/` (incluindo diretórios), 427 sob `docs/`, 57 sob `references/` e 3 sob `scripts/`. A auditoria V0.2 leu trechos de 28 arquivos; esta rodada recuperou integralmente 8 arquivos centrais (alguns já haviam sido amostrados), extraiu seus símbolos e comparou contratos. Não houve clone completo, instalação de dependências, execução do projeto, inspeção linha a linha de todos os arquivos ou comprovação dos relatos de correções. Repositório original não alterado. [Árvore](https://api.github.com/repos/raillen/charscraft/git/trees/main?recursive=1).

## Fluxo de dados efetivamente identificado

| Subsistema | Evidência do código | Decisão para o novo projeto | Risco / teste obrigatório |
|---|---|---|---|
| Aplicação React | [App.tsx](https://github.com/raillen/charscraft/blob/main/src/App.tsx), 508 linhas, efeitos 99–148 e histórico/atualização 173–292; dispose L116 | Manter padrões de UX; usar store transacional e eventos de domínio, sem importar engine pela interface | Rebuild durante drag, vazamento, undo inconsistente; testar 100 alterações e 100 reversões |
| Patches | [configUpdate.ts](https://github.com/raillen/charscraft/blob/main/src/core/configUpdate.ts#L17-L116), `patchCharacterSection`, `applyColorPalette`, `resolveShaderSelection` | Reaproveitar comportamento de validação/patch, substituir campos fixos por schemas de componentes | Mutação fora da transação; referências dangling; alteração de aparência reconstruindo rig |
| Persistência | [storage.ts](https://github.com/raillen/charscraft/blob/main/src/core/storage.ts#L21-L111), storage key v1, `SCHEMA_VERSION=1`, `loadPersistedState`, `savePersistedState` | Separar DNA versionado do layout de editor; importar por migradores; IndexedDB para blobs grandes, localStorage só preferências | Corrupção, limites de quota, input externo malicioso; fixtures de versões antigas |
| Viewport | [viewportEngine.ts](https://github.com/raillen/charscraft/blob/main/src/engine/viewportEngine.ts#L267-L473), update/inspect/benchmark; pose update L663–689, frames L758–793 | Renderer como adapter; contratos de preview, câmera e diagnóstico reaproveitáveis | A latência de CPU não mede GPU; distinguir build, upload e draw. Cancelar jobs obsoletos |
| Montagem | [characterBuilder.ts](https://github.com/raillen/charscraft/blob/main/src/engine/characterBuilder.ts#L99-L161), `ModularCharacterAssembly` e assinaturas de slots | Substituir assembly central por DAG de artefatos com IDs de módulo estáveis e reconstrução incremental | `bodyKey` inclui roupa e rugosidade; outros keys incorporam bodyKey. Pode invalidar mais artefatos que o necessário; medir, não presumir frequência |
| Lofts | [loft.ts](https://github.com/raillen/charscraft/blob/main/src/engine/geometry/loft.ts#L33-L398), interpolação Hermite monotônica, `sampleRingPoint`, `createLoftGeometry`, `reconcileSeamNormals` | Reaproveitar princípios e testes; adaptar densidade e frames transportados; núcleo sem THREE | Curvas com tangente degenerada, twist, costura UV duplicada, polígono degenerado |
| Construção de superfície | [skinSurface.ts](https://github.com/raillen/charscraft/blob/main/src/engine/geometry/skinSurface.ts#L28-L220), `vertex`, `triangle`, `rows`, `bridge`, `cap`, `smoothArea`, `finish`, `sideOpening`, `splitRim` | Extrair operações genéricas sobre loops e half edges; mapear propriedades de vértice e face | Bridge de loops desiguais precisa orientação, correspondência e preservação de atributo; manifold depende do contexto |
| Skinning | [riggedGeometry.ts](https://github.com/raillen/charscraft/blob/main/src/engine/riggedGeometry.ts#L15-L114), `applySkinWeights`, `createRigidSkinnedMesh`, `skinRigidGroup`, `applyTorsoSkinning` | Adaptar packed weights e criação de meshes; usar ids de articulação semânticos, tabela compacta apenas no export | Índices fixos, transforms rest/local/world; bind pose e soma de pesos |
| Anatomia | [bodyMetrics.ts](https://github.com/raillen/charscraft/blob/main/src/engine/anatomy/bodyMetrics.ts), [landmarks.ts](https://github.com/raillen/charscraft/blob/main/src/engine/anatomy/landmarks.ts), [bodySurface.ts](https://github.com/raillen/charscraft/blob/main/src/engine/geometry/bodySurface.ts) | Separar métricas de humanoide de registro universal; preservar avaliação paramétrica de regiões | Rig atual continua baseado em `HumanoidRig`, e landmarks pressupõem região humana |
| Acessórios | [placement.ts](https://github.com/raillen/charscraft/blob/main/src/engine/accessories/placement.ts) | Adaptar clearance como estratégia de cada socket, não lista fixa de acessórios | Esferas aproximadas não garantem contato nem ausência de interseção |
| Roupas | [bodyFit.ts](https://github.com/raillen/charscraft/blob/main/src/engine/garments/bodyFit.ts), [coverage.ts](https://github.com/raillen/charscraft/blob/main/src/engine/garments/coverage.ts), [fitting.ts](https://github.com/raillen/charscraft/blob/main/src/engine/garments/fitting.ts) | Reaproveitar conform por SDF, adaptar painéis e mapa de cobertura para N membros | Cobertura não significa deformação correta. [Plano de conform](https://github.com/raillen/charscraft/blob/main/docs/PLANO_CONFORM_ROUPAS.md) registra confirmação visual pendente |
| Colisão do pano | [clothCollision.ts](https://github.com/raillen/charscraft/blob/main/src/engine/garments/clothCollision.ts), 4 cápsulas de pernas e uniforms | Generalizar collider registry por grafo; usar estratégia CPU/pose bake ou GPU com equivalência comprovada | Efeito de shader não necessariamente exportável; frame-by-frame e CPU/GPU equivalentes |
| Hair | [scalp.ts](https://github.com/raillen/charscraft/blob/main/src/engine/hair/scalp.ts), [clearance.ts](https://github.com/raillen/charscraft/blob/main/src/engine/hair/clearance.ts), [hairCards.ts](https://github.com/raillen/charscraft/blob/main/src/engine/textures/hairCards.ts) | Folículos em coordenadas semânticas; envelopes de exclusão para horn/ear/helmet; geometria grossa e pintura | Raycast isolado não protege mecha inteira; cabeça bovina e aviária exigem máscaras próprias |
| Export | [exporters.ts](https://github.com/raillen/charscraft/blob/main/src/engine/exporters.ts), `prepareExportScene`, conversão de shader, clone esqueleto | Reaproveitar conceito de conversor e validação, sem copiar formato de material atual | Custom ShaderMaterial perdido; normals, UV e weights, bake de efeitos, clipes de colisão |

## Dependências recomendadas

A árvore confirmou diretórios `geometry`, `hair/styles`, `builders/accessories`, `garments`, `shaders`, `textures`, `anatomy`, `animation`, `core`, `types`, `dev` e `components/inspector`. Também existem módulos `garments/layers.ts`, `secondaryMotion.ts`, `anatomy/poseCollision.ts`, `geometry/articulatedHand.ts` e testes associados. Nesta rodada eles foram inventariados, não integralmente auditados. Não atribuir comportamento a um arquivo só pelo nome.

O novo núcleo deverá ser independente da interface e do renderer: `schema -> morphology -> rest surfaces -> attachments -> geometry/skin -> texture/material -> animation -> validation -> renderer/export`. O registro de tipos não pode depender do catálogo da UI. Módulos específicos de humanoide são plugins com funções puras, não classes-base do universo de criaturas.

## Plano de auditoria executável antes de portar código

1. Fixar commit (não `main` móvel), exportar `git ls-tree -r`, SHA de cada blob, lockfile e licença. Fazer manifesto de todo `src/` por arquivo com linhas, símbolos, imports, testes, estado de leitura e objetivo. Segregar fixtures e screenshots dos binários; não carregar material proprietário como dependência.
2. Rodar `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, `bun run build` em ambiente isolado. Conferir scripts reais no package.json; comparar lista de testes com arquivos existentes (por exemplo layers/decal tests) para detectar arquivos não executados pelo script. Registrar stdout, duração e código de saída; não inferir que um teste passou pelo nome do arquivo.
3. Gerar grafo de importação estática via AST do TypeScript; reportar ciclos, módulos com responsabilidade múltipla e fluxo de disposal. Rodar harness dev em navegador real, registrar JSON das configurações e baseline por seed e frame, separar artefatos de relatório do produto.
4. Auditar as funções de loft, bridge, surface anchor, skin weights e conform com fixtures mínimas e casos limite antes de portar. O critério de reaproveitamento não é presença de função, e sim contrato claro, licença e testes.
5. Extrair algoritmo ou reimplementar de forma independente quando o contrato estiver amarrado à estrutura humana. Não portar a aplicação inteira. Usar fixtures de comparação para cada mudança. Medir invalidação de grafo com IDs e logs, e descartar jobs antigos via token de revisão.

**Estado de encerramento V0.3:** arquitetura e inventário de árvore documentados; auditoria integral e execução continuam gate de portabilidade, sem alegação de conclusão integral. A nova arquitetura não depende de importar código do CharsCraft para iniciar suas próprias PoCs.


---

# V0.4 — Direção artística histórica e corpus de referência

## Separar três camadas da fidelidade

**Asset**: proporção, silhouette, topologia, cor pintada, densidade de texels, escolha de detalhes em geometria. **Pipeline histórico**: interpolação afim, coordenadas projetadas com precisão limitada, cor de 15 bits, iluminação interpolada e ordering table. **Apresentação moderna**: resolução, escalonamento, monitor, filtro CRT opcional. Um efeito de jitter aleatório baseado em tempo não é descrição fiel do GTE. O mesmo asset deve permanecer identificável se todos os efeitos forem desligados.

A [documentação psx-spx da GPU](https://psx-spx.consoledev.net/graphicsprocessingunitgpu/) registra páginas de textura de 256×256 texels, indexação/CLUT, transparência especial e comandos por primitivas. [Rendering Attributes](https://psx-spx.consoledev.net/dev/ps1/gpu/rendering-attributes/) documenta o controle de dithering e CLUT. [GPU misc](https://psx-spx.consoledev.net/dev/ps1/gpu/misc/) descreve as limitações da interpolação linear em tela. [PSX Wiki GPU](https://psx.wiki/hardware/gpu/rendering/) é referência secundária técnica para rasterização e ordering tables. Não confundir RGB555 com uma paleta única de 32.768 cores disponível para qualquer textura indexada: 4/8 bits de índice e 15 bits de cor são decisões distintas.

## Evidência histórica de orçamento poligonal

Na [tradução de entrevistas de Vagrant Story realizadas em 1999](https://shmuplations.com/vagrantstory/), um desenvolvedor relata um orçamento aproximado de 320–330 polígonos por personagem, dado o uso de fundos poligonais. Esse dado é de entrevista, não medição de arquivo; a palavra “polígonos” não autoriza convertê-los automaticamente em triângulos. Não generalizar aos outros jogos ou dizer que todo personagem de PS1 seguia esse orçamento. O nosso laboratório usa 1.074–1.710 triângulos por personagem segmentado: é mais adequado como experimento de low poly retrô do que como prova de fidelidade histórica estrita. O perfil `PS1 autêntico` exigirá um orçamento inicial mais restritivo, com contagem e comparação em imagens reais, priorizando detalhes pintados e não modelados.

## Galerias adicionais localizadas

As capturas são links externos, não cópias de assets; não foi realizada extração de modelos dos jogos. Cada link indica título e plataforma. As legendas orientam o protocolo de observação, não demonstram sozinhas técnica de modelagem. Complementam as fichas de todos os títulos do capítulo 18.

| Jogo | Evidência localizada | Protocolo de análise |
|---|---|---|
| Resident Evil 2 (PS1) | [Galeria de 1998](https://www.mobygames.com/game/955/resident-evil-2/screenshots/) / [Claire](https://www.mobygames.com/game/955/resident-evil-2/screenshots/playstation/177256/) | Comparar forma legível do casaco e pernas com fundo; quadro em movimento versus pose estática |
| Dino Crisis 2 (PS1) | [Dylan e criaturas](https://www.mobygames.com/game/3625/dino-crisis-2/screenshots/playstation/154051/), [raptores](https://www.mobygames.com/game/3625/dino-crisis-2/screenshots/playstation/437571/) | Contraste de silhueta e leitura de réptil, comparar distância de câmera e material |
| Tekken 3 (PS1) | [Galeria por plataforma](https://www.mobygames.com/game/3569/tekken-3/screenshots/) | Selecionar quadros de combate e postura neutra; examinar cotovelo e joelho |
| Tomb Raider (PS1, 1996) | [Lobo e Lara](https://www.mobygames.com/game/348/tomb-raider/screenshots/playstation/215198/), [plano externo](https://www.mobygames.com/game/348/tomb-raider/screenshots/playstation/215202/) | Identificar massas corporais e regiões de junta sem deduzir índice de vértices |
| Final Fantasy IX (PS1) | [Captura em jogo](https://www.mobygames.com/game/3556/final-fantasy-ix/screenshots/playstation/25066/) | Distinguir desenho caricatural de simples escala global |
| Half-Life (PC, 1998) | [Galeria](https://www.mobygames.com/game/155/half-life/screenshots/) | Verificar capturas Windows, proporção e personagens em cena; combinar com SDK de formato studio |
| Deus Ex (PC, 2000) | [Galeria Windows](https://www.mobygames.com/game/1749/deus-ex/screenshots/windows/) | Uniformes, rostos, contraste local em ambiente escuro, observar de perto e longe |
| Warcraft III (PC, 2002) | [Galeria Windows](https://www.mobygames.com/game/6860/warcraft-iii-reign-of-chaos/screenshots/windows/), [campanha](https://www.mobygames.com/game/6860/warcraft-iii-reign-of-chaos/screenshots/windows/29278/) | Medir leitura das unidades em escala RTS; não usar cinematics como referência de malha in-game |

## Protocolo de extração de evidência visual

Para cada título original, preencher manifest com `title`, `platform`, `region`, `build`, `captureKind`, `referenceUrl`, `resolutionSource`, `characterKind`, `pose`, `distance`, `rights`, `observations`, `knownUnknowns`. Uma imagem de tela permite medir proporções 2D em pose conhecida (não proporções 3D reais). Medir razão altura da cabeça/altura aparente, largura ombros/altura, pixels de detalhe facial, contraste e área de silhueta. Documentar perspectiva, oclusão e erro. Se possuir arquivos legalmente, medir mesh e atlas com parser do formato, hash do arquivo e método de triangulação. Não redistribuir dados comerciais sem licença.

| Perfil de produção | Orçamento inicial sugerido (triângulos) comum / protagonista | Atlas inicial | Regra artística |
|---|---|---|---|
| PS1 estrito (proposta) | 220–450 / 350–700 | 64–128 px, tiles dedicados | dedos pintados ou mitenes, cabelo casca, boca e olhos pintados, ênfase na silhueta |
| PS1 estilizado | 400–900 / 700–1400 | 128–256 | formas orgânicas exageradas, nariz e mandíbula seletivos, detalhes por pintura |
| PS1 horror | 350–850 / 600–1200 | 128–256 | desgaste e contraste localizado, anatomia legível, sem excesso de ruído |
| PC 1995–1999 | 500–1200 / 900–1800 | 128–256 | perspectiva correta quando apropriado, paletas e material difuso, sem impor jitter PS1 |
| PC 2000–2005 | 1200–3000 / 2500–5000 | 256–512 | rostos e tecidos detalhados, UV facial dedicado, iluminação do jogo-alvo |
| Retro aprimorado | 900–2200 / 1800–4000 | 128–512 | identidade retrô preservada, LBS, resolução ajustável e efeitos opcionais |

São metas de design a calibrar, não dados históricos. Criatura pequena 0,5× orçamento comum; criatura grande 1,5–3× conforme contorno, quantidade de membros e distância, e não proporcionalidade rígida. Para um minotauro com quatro braços, definir teto global e reservar quota por ramo; reduzir faces internas, dedos e microdetalhes antes de sacrificar chifres, perfil e articulações.

## Gate artístico

1. Gerar a mesma identidade em 64, 128 e 240 pixels de altura, vistas frontal, lateral, traseira, 3/4; separar configuração da câmera de alterações de asset. 2. Comparar com capturas do perfil correspondente sem efeitos modernos obrigatórios. 3. Avaliação humana cega em escala 0–4 para silhueta, proporção, textura, junta, época e legibilidade; exigir ao menos 3 em todos os critérios e registrar divergências. 4. Usar wireframe e UV para diagnosticar, nunca como substituto da análise de forma. 5. Aprovado apenas se os elementos procedurais estiverem coesos em movimento. A arte do laboratório é uma demonstração de construção, não uma meta aprovada de qualidade.

![Prévias produzidas pelo laboratório, não imagens de jogos](assets/character-lab-sheet.png)

![Comparação simplificada CPU de dois modos; não emula hardware](assets/profile-comparison.png)

**Lacuna real:** links específicos para todos os títulos, medidas de modelos históricos e avaliação humana comparativa ainda não foram concluídos. As fichas do capítulo 18 permanecem o plano de cobertura por título. Esta revisão não apresenta imagens comerciais como próprias nem usa imagens geradas por IA como evidência histórica.


---

# V0.5 — Anatomia, topologia semântica e resolução de restrições

## Contrato semântico independente dos índices

Cada body plan emite uma árvore de transformação acíclica, um grafo de relações semânticas (simetria, proximidade e compatibilidade) e uma descrição de superfície. O primeiro tem pai único por nó e controla FK; o segundo pode ter arestas não hierárquicas sem virar dependência de execução circular. Use `nodeId` estável, por exemplo `torso/arms/pair-2/left` ou UUID gerado no ato de adicionar componente, nunca o índice do array que muda ao remover outro membro.

```ts
interface AnatomyNode {
  readonly nodeId: string;
  readonly kind: string;
  readonly parentNodeId: string | null;
  readonly socketId: string | null;
  readonly parameters: Readonly<Record<string, number | string | boolean>>;
  readonly mirrorNodeId?: string;
  readonly locomotionRoles: readonly string[];
}
interface SemanticSurfaceAnchor {
  readonly nodeId: string;
  readonly regionId: string;
  readonly chartId: string;
  readonly coordinates: readonly [number, number];
  readonly normalOffsetMeters: number;
  readonly topologyRevision: number;
}
interface SurfacePatch {
  readonly positions: Float32Array;
  readonly triangles: Uint32Array;
  readonly textureCoordinates: Float32Array;
  readonly regionIds: readonly string[];
  readonly borderLoops: ReadonlyMap<string, readonly number[]>;
  readonly jointInfluences: readonly JointInfluence[];
}
interface JointInfluence { jointId: string; weight: number }
```

Atributos por face (região e material) não devem ser promovidos para atributo de vértice sem duplicar bordas onde necessário. Topologia física welded e topologia de renderização com costuras UV são duas representações; testar ambas. O `SurfacePatch` de produção precisa ainda de mapeamento `corner -> physicalVertex`, normais, UV por canto e ownership de recursos. O exemplo acima é conceitual, não API compilada.

## Correspondência entre superfícies

Para manter a identidade de um olho, piercing ou detalhe pintado ao alterar a cabeça, armazenar posição na carta semântica `(u,v)`, triângulo de referência, coordenadas baricêntricas `(a,b,c)` e offset em metros. `P=aA+bB+cC`, com soma 1, e `N=normalize(aNA+bNB+cNC)`. Reavaliar posição e orientação a partir da nova superfície. A tangente acompanha a carta UV; evitar flip de quiralidade. Se a topologia mudou e a carta permanece, refazer busca UV na região; se a região desapareceu, tentar mapa explícito de migração; se impossível, indicar incompatibilidade e preservar configuração como órfã. Nunca procurar indiscriminadamente o ponto mais próximo da malha inteira (pode prender o olho à orelha ou ao outro lado da cabeça).

Para roupas, transferência por proximidade barycentric em superfície de referência deve restringir região e lado, e validar distância e normal. Se a distância exceder tolerância ou o sentido do normal divergir, reconstruir painel. Para textura, cartas canônicas permitem reamostrar por região, pintar sem dependência de tesselação e preservar layer IDs. Guardar patches de pintura em coordenadas da carta, e máscaras de região em resolução independente do atlas final.

## Junções entre módulos

1. Gerar um campo de volume corporal para colisão e aproximação; armazenar primitivas (segmentos/cápsulas, elipsoides, superelipses) a partir de métricas e articuladores. 2. Selecionar loops de fronteira explícitos, em orientação compatível e contagem igual sempre que possível. 3. Casar pontos com rotação cíclica de menor custo (posição, tangente, semântica dorsal/ventral). 4. Construir patch usando `bridge` com triangulação por menor distorção e preservar pelo menos um loop de flexão de cada lado da junta. 5. Unir vértices físicos no bordo; duplicar apenas cantos que exigem separação UV/normal. 6. Calcular weights interpolados a partir das cadeias adjacentes; normalizar e medir massa descartada. 7. Verificar faces degeneradas, valência, contorno, conectividade, winding e self-intersection. 8. Rodar poses extremas e refazer somente a região que viola critérios.

Quando dois ou mais braços disputam espaço no torso, a abertura deve ser escolhida antes da triangulação. Uma opção é parametrizar a carta do tronco e gerar buracos poligonais não sobrepostos para cada socket. Outra é usar uma superfície implícita como referência e reconstruir patch com topologia controlada. O artigo [B-Mesh (Ji, Liu, Wang, 2010)](https://doi.org/10.1111/j.1467-8659.2010.01805.x) é referência para base meshes articuladas a partir de esqueletos e volumes de controle; não implica que sua implementação tenha sido portada. QEM ([Garland & Heckbert, 1997](https://www.cs.cmu.edu/~garland/quadrics/)) é simplificação de superfície, não gerador de loops de articulação.

### Campo implícito (referência, não produto final)

Para uma cápsula com extremos A/B, `t=clamp(dot(P-A,B-A)/dot(B-A,B-A),0,1)` e `d=length(P-(A+t*(B-A)))-r`. Um smooth-min polinomial, `min(a,b)-k*max(0,1-abs(a-b)/k)^2/4`, suaviza a união; resultado não é necessariamente distância exata. Para ellipsoide usar aproximação conservadora e gradiente numérico, não confundir campo de nível com SDF euclidiano exato. A prova do laboratório usa marching cubes numa grade 72×64×46 e produz uma junção fechada e conectada com 12.564 triângulos. É cara demais para perfil estrito e não tem UV/skin. Usar como referência para retopologia local, não como mesh exportada.

![Malha de referência implicitamente unida; grade e triangulação densas](assets/junction-reference.png)

## Solucionador de restrições

Tratar restrições duras (grafo sem ciclos, parent existente, raio positivo, capacidade de socket, compatibilidade, mínimo espaço de junta) e preferências (proporção, alinhamento, folga estética) separadamente. Algoritmo: ordenar por prioridade e ID, propagar limites topológicos, projetar restrições duras no espaço permitido, aplicar ajustes suaves com pesos, revalidar. Limitar iterações e tolerância; retornar diagnóstico quando não convergir. Se houver locks, parâmetros travados têm prioridade; não ajustar silenciosamente o que o usuário bloqueou. Uma combinação impossível (quatro braços grandes num tronco estreito) deve sugerir alargar torso, mover pares ou diminuir diâmetro, sem apagar componentes.

| Restrição | Verificação | Fallback |
|---|---|---|
| Ocupação de sockets | círculo/contorno em carta, distância mínima | distribuir por eixo ou selecionar socket alternativo |
| Membros | comprimento e curvatura, articulações limitadas | clamp permitido ou aviso |
| Roupas | número de aberturas por role | regenerar sleeves; se impossível desativar com aviso |
| Cabeça e cabelos | disponibilidade de região scalp, máscaras, clearance | cabelo alternativo; recorte por chifres; excluir estilo |
| Locomoção | pés de suporte, cadeia IK e DOF | crawl, hop, slither, fly ou sem clip; nunca inventar capacidade |

## Blueprints e famílias

![Esquemas de famílias corporais e papéis anatômicos](assets/body-plans.svg)

![Esquemas cranianos e regiões de construção](assets/head-families.svg)

Os diagramas são esquemáticos e originais, não anatomia veterinária medida. Para cada família usar carta de crânio, olhos, mandíbula/bico/focinho, orelhas e zonas de conexão. Tipos especiais (insetoide/aracnídea) precisam de placas, olhos compostos ou mandíbulas em vez de adicionar ornamentos humanos. Tipos sem rosto não exigem sockets faciais. A transição chibi/humanoide preserva parâmetros compartilhados semanticamente, mas cada perfil determina tesselação e curva de seção. No laboratório chibi e bighead usam contagens de anel distintas do humanoide, ainda sem topology refinada de face.

## Reparo de malhas e LOD

`sanitize -> weld físico dentro de região -> remover faces degeneradas/duplicadas -> corrigir winding -> detectar bordas -> classificar intencional vs defeito -> reparar localmente -> validar novamente`. Não preencher automaticamente gola, boca aberta, caveira, punho ou borda de roupa. Não aplicar weld global em peças articuladas que devem permanecer independentes. Se houver self-intersection, usar BVH como broad phase e interseção tri-tri como narrow phase; exclusões por adjacência e pares intencionais. Malha não-manifold complexa deve regenerar seu módulo, não ser reparada de forma destrutiva sem log.

LOD deve preservar contorno, anchors, seam, loops de flexão, IDs semânticos e weights. Estratégia híbrida: gerar diretamente com menos anéis e segmentos, depois QEM attribute-aware em partes distantes dos landmarks. [meshoptimizer](https://meshoptimizer.org/v1) oferece simplificação sensível a atributos e bloqueio de fronteiras; validar perdas de UV e skinning por pose. Métricas propostas: silhouette IoU >= 0,95 em 128 px para LOD1; diferença máxima de landmark <= 1 px; erro deformado p95 <= 1% da altura; triângulos aproximadamente 50–70% do LOD0. Não são resultados medidos.


---

# V0.6 — Texturas, materiais, iluminação e shaders experimentais

## Material como receita, não como imagem única

A superfície final deve ter estrutura independente do backend: `MaterialRecipe { regionId, colorSpace, layers[], outputResolution, paletteMode, alphaMode, sampling, exportMode }`. Cada layer possui ID estável, fonte (procedural, imagem, máscara, decal), blend, opacidade, transformação UV e seed. Armazenar cores em espaço declarado; composição e iluminação em linear quando apropriado, converter para sRGB para exibição. Para fidelidade estrita, o perfil pode intencionalmente fazer operações no espaço de valores de texel e quantizar conforme pipeline histórico; não misturar com PBR moderno sem documentar.

O pipeline da textura é `semantic masks -> base -> form shading -> artistic strokes -> wear/details -> imported layers -> color adjustment -> alpha -> atlas -> profile quantization`. Quantizar ao final, não a cada composição, a menos que simule um passo histórico específico. Para tintas/makeup, usar máscara por região e cor ajustável; não obrigar usuários a depender de sprites prontos. Separar sombra estrutural pintada no asset (nariz, gola, dobra) de sombra direcional da viewport; evitar iluminar duas vezes o mesmo volume.

| Categoria | Construção procedural implementável | Controles | Proteção contra artefatos |
|---|---|---|---|
| Pele | gradiente de tom por região, fBm leve, variação em bochecha/nariz/orelha, sardas por Poisson disk | cor, distribuição, densidade, contraste, seed | detalhes orientados por máscara; evitar ruído uniforme e poros subpixel |
| Rosto | carta facial, máscaras de órbita, nariz e boca, pintura de pálpebra/sobrancelha, expressão atlas | distância de olhos, escala, estilo, cor, posição | reavaliar landmarks após morph; padding; evitar UV invertida |
| Tecido | trama anisotrópica filtrada, costuras ao longo de curvas UV, dobras pintadas localmente | tecido, frequência, cor, desgaste, costura | limitar detalhe acima de Nyquist; manter zonas de sombra local coerentes |
| Couro | variação de valor de baixa frequência, linhas de dobra, bordas gastas | rugosidade aparente, borda, grain, cor | não simular couro apenas com noise; máscara de uso |
| Metal | faixa de highlight pintada, áreas de desgaste, arranhões orientados, borda clara | brilho pintado, direção, oxidação, manchas | contraste e bordas mais importantes que PBR no modo estrito |
| Pelagem | strokes orientados por campo tangente, regiões de cor, máscara de densidade | comprimento aparente, direção, cor, padrão | textura em casco de cabelo/pelo; mechas apenas na silhueta |
| Pena/escama | células anisotrópicas orientadas ao longo de curva, máscara de placas | densidade, forma, largura, inclinação, paleta | evitar padrão circular global, cruzar bordas semanticamente |
| Osso/exoesqueleto | gradiente por região, sulcos, cavidades pintadas, placas geométricas grandes | porosidade, cor, fissuras, espessura | contraste limitado; geometria apenas para contorno |
| Foto importada | recorte, de-lighting aproximado opcional, ajuste de contraste, mapeamento por chart, resize | cor/hue/saturation, crop, escala, rotação, mistura | manter original, limitar resolução, aceitar licença de uso; não inferir origem fotográfica de jogos pela captura |

Textura procedural útil não é sinônimo de noise. O estudo de [Player-Driven Procedural Texturing, índice Maxis SIGGRAPH 2007](https://www.cs.cmu.edu/~ajw/s2007/) confirma investigação de pintura dirigida pelo jogador, incluindo orientação de strokes. Aplicar strokes a campos tangentes locais, com sementes por região e máscaras anatômicas; a técnica é inspiração, não reprodução do algoritmo proprietário de Spore.

## Atlas, UV e memória

Usar cartas paramétricas para regiões com topologia conhecida; UV charting genérico só em patches complexos e no export. Atlas packer determinístico: ordenar por área e ID, calcular dimensões em potência de dois se o perfil exigir, aplicar padding e dilatação de borda, guardar transforms de carta e normalização de origem. Mipmapping só quando o perfil utiliza: margem 2 px basta para nearest nível base em casos simples, mas mips exigem dilatação e isolamento adequados, e atlas pequeno pode misturar cores de ilhas. Exportar máscara e layers editáveis em DNA, não apenas atlas final.

Para atlas RGBA8 128²: 65.536 bytes (64 KiB) sem mipmaps; 256²: 256 KiB; 512²: 1 MiB. Cadeia completa de mips 2D acrescenta aproximadamente 1/3. PNG comprimido em disco não representa memória da GPU. Texturas indexadas de 4 bpp e 8 bpp teriam payload teórico de 8 KiB e 16 KiB para 128², além de paletas e alinhamento; decodificar para RGBA no navegador custa mais, a menos que shader faça lookup de índices e paleta. Gerenciar referências, liberar GPU texture quando último usuário sai e estabelecer orçamento por preview e export.

![Atlas procedural de 128×128 criado por código; oito tiles de 32×32, espaço vazio intencional](assets/procedural-atlas.png)

O atlas do laboratório contém variações simples de cor, costuras e padrão, não acabamento artístico de produção. Está incorporado no GLB e pode ser inspecionado sem ferramenta de modelagem. Produção exigirá cartas faciais dedicadas, controle de paleta, strokes orientados, máscaras de dobras e comparação visual com referências históricas.

## Shader isolado GLSL e WGSL

Arquivos originais: `experiments/retro.vert`, `experiments/retro.frag`, `experiments/retro.wgsl` e `experiments/shader-lab.html`. O teste pode ser aberto localmente em ambiente compatível (WebGPU requer contexto seguro; use localhost). A versão GLSL ES 3.00 implementa snapping em coordenadas de tela, UV afim recuperada a partir dos varyings multiplicados por W e RGB555 com matriz de dither de 4×4. A versão WGSL usa `@interpolate(linear)` no UV afim e `perspective` padrão no outro varying. O normal da versão WGSL assume entrada já transformada no espaço de iluminação; alinhar matrizes no adapter para paridade. Shader não implementa ordering table real, GTE, semitransparência especial, texture windows/CLUT exatos nem clipping do hardware. RGB555 por shader de objeto não reproduz todo framebuffer, e a convenção do eixo Y do dither deve ser comparada entre APIs. Realizar teste com framebuffer sem color-management extra, comparar byte a byte fixtures, e só depois integrar skinning/TSL.

Para integração Three.js, o [manual WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) confirma fallback WebGL 2 e explica a necessidade de node materials/TSL. Não reaproveitar ShaderMaterial GLSL diretamente nesse renderer. Decisão V1.0: WebGLRenderer para primeira fatia de validação; perfil de material abstrato; adapter TSL/WebGPU após equivalência. WGSL experimental é referência matemática, não autorização para trocar backend.

**Resultado real da tentativa:** Chromium headless não disponibilizou WebGL2 em nenhum dos dois modos testados, e `navigator.gpu` não estava disponível no contexto de teste (não seguro). Não ocorreu compilação; relatório `experiments/shader-results.json`. Para reproduzir: abrir `experiments/shader-lab.html` via `python -m http.server 8000` no diretório da pesquisa e acessar localhost; clicar Executar. Depois montar fixture com textura xadrez num quadrilátero em perspectiva, comparar affine/perspective; variar snapping, paleta, dither, depth e alpha de forma independente. Registrar GPU/driver/browser, log de compilação e captura sem pós-processamento. Compilar não basta: renderização e paridade ainda são gates.


---

# V0.7 — Rigging, biomecânica e animação independente da morfologia

## Estrutura e responsabilidades

O grafo anatômico emite cadeias de articulações com IDs, parent, posição rest, orientação local, limites, eixo preferencial e role. A lista de articulações para skinning é derivada no export, com mapeamento estável ID→índice. No runtime o solver trabalha com IDs e transformações. Cada bone define `restLocal`, `inverseBindWorld`, `jointLimits`, `collisionProxy`, `roles` e `childIds`. `poseWorld[j]=poseWorld[parent]*poseLocal[j]`; `skinMatrix[j]=poseWorld[j]*inverseBindWorld[j]`. Em bind pose, a matriz deve ser identidade no espaço correto da mesh; se houver mesh transform, compensar explicitamente. Testar hierarquia, escala, handedness, composição de rotação, ortonormalidade e determinismo.

| Método | Quando utilizar | Limitações / gate |
|---|---|---|
| Peças rígidas articuladas | perfil segmentado, esqueletos, armadura, mecanismos, estética deliberada | juntas podem abrir e sobrepor; planejar esferas/juntas ou overlap intencional |
| Linear blend skinning | malha contínua; primeira implementação de deformação | colapso em cotovelo e candy-wrapper em twist; usar loops e weights adequados |
| Dual quaternion skinning | torções severas, preservação de volume | não preserva toda deformação; pode causar bulge, escala não uniforme exige cuidado; export GLB convencional ainda LBS |
| Pesos analíticos por região | lofts com parâmetros e correspondência explícita | pode vazar para outro ramo; restringir por grafo e regiões |
| Pesos geodésicos/BBW | superfícies complexas sem parametrização local confiável | custo de discretização e solve; não acoplar ao preview; revisar licença de componentes |
| Corrective morphs | juntas específicas e poses extremas | combinação de correções conflitantes; mapear por ângulo/quaternion e validar export |

[libigl tutorial](https://libigl.github.io/libigl/tutorial/) descreve bounded biharmonic weights (otimização sob restrições) e dual quaternion skinning. O BBW busca pesos suaves, não negativos e com restrições nos handles; é opção de export/refinamento, não requisito do MVP. Primeiro calcular pesos locais por distância ao comprimento de cadeia, `smoothstep` em região de junta; impedir vizinho não relacionado por mapa de elegibilidade. Top-4 pesos: ordenar, medir `discardedMass`, normalizar, e comparar deformação com full weights em poses-chave. Se erro ultrapassar tolerância, redesenhar pesos, subdividir patch ou usar suporte de influências ampliadas quando formato e runtime aceitarem. Não usar normalização como único teste.

## Biomecânica de locomoção

Definir `LocomotionCapability` a partir de membros efetivamente existentes: `support`, `manipulation`, `propulsion`, `flight`, `swim`, `grasp`, `balance`, `reach`. Cada support chain declara ponto de contato (pé, casco, garra), tamanho, orientação, altura de passada, intervalo angular e grupo de fase. Não vincular velocidade a uma única proporção: frequência e comprimento de passada dependem do comprimento do membro e estilo, com limite para evitar estiramento. Para marcha periódica, `v = strideLength / cycleTime`; para humanos, usar fase de suporte e balanço, para quadrúpedes padrões de fase distintos, para aracnídeos grupos alternantes. Características como centro de massa aproximado dependem de distribuição de volume/massa definida pelo designer, não de peso real medido.

Polígono de suporte: projetar contatos ativos no chão, calcular convex hull e verificar se projeção do centro de massa cai na região admissível durante marcha lenta/quase estática. Corrida e salto são dinâmicos e podem ter fase aérea; não aplicar critério estático como condição universal. Para um pé, suporte é área da planta, não hull de um único ponto. Híbridos podem ter mais de um controlador de mobilidade; adaptar root e sincronizar torso com locomotion solver.

### Controlador de marcha proposto

```text
planGait(morphology, speed, style, terrain):
  discover support chains and their contact frames
  choose gait using capabilities and desired speed
  assign phases and support duty factors
  for each simulation tick:
    update normalized phases using fixed timestep
    on support entry: lock world-space contact target
    while supporting: preserve target and adjust root height/position
    while swinging: sample clearance arc from previous to next contact
    solve chain IK with angular limits; solve balance/root correction
    test collisions and contact errors; reduce stride or adjust if needed
    apply torso counter-motion and secondary motion
    save pose + contact metadata for validation/bake
```

FABRIK: alternar passo backwards (end-effector no alvo) e forwards (root fixo), preservar comprimento de cada segmento. Para alvo inacessível estender até limite; em degeneração, usar direção anterior/eixo preferido; aplicar constraints angulares após atualização de segmento e iterar novamente. CCD é alternativa barata para cadeia curta; analítico dois ossos é mais estável para perna humana com pole vector; full-body IK e otimização têm custo superior. A prova Python executada testa 600 alvos sintéticos em cadeias de 2/3/5 segmentos e não inclui restrições de joint, obstáculos, equilíbrio ou marcha real.

## Spore: o que sabemos e o que não sabemos

O artigo de Hecker et al., [Real-time motion retargeting to highly varied user-created morphologies (SIGGRAPH 2008)](https://doi.org/10.1145/1399504.1360626), e a [página do autor](https://chrishecker.com/Real-time_Motion_Retargeting_to_Highly_Varied_User-Created_Morphologies) documentam animações gravadas de maneira independente da morfologia fixa, preservando relações estruturais e estilo. O [índice de sketches Maxis 2007](https://www.cs.cmu.edu/~ajw/s2007/) lista Rigblocks e pintura procedural. Isso sustenta a decisão de usar descritores semânticos de ação/contato e módulos deformáveis; não prova um algoritmo específico de malha usado pelo jogo, nem autoriza copiar sua tecnologia. A hipótese para nosso sistema é usar grafo de roles e goals com curvas normalizadas, retarget por cadeia e regras de fallback explícitas. Não foi feita engenharia reversa de binários nem verificação integral de patentes.

## Animação facial

A cabeça emite `faceCapabilities`: `blink`, `gaze`, `jawOpen`, `lipShapes`, `browPose`, `beakOpen`, `mandibleMotion` e lista variável de eyes. Para cada olho, guardar `eyeId`, orientação, amplitude de olhar e fase de blink. Implementar blink por atlas de estados (PS1 estrito) ou transformação de eyelid; olhos extras recebem phase offsets determinísticos, não precisam piscar todos juntos. Expressões são vetor de ações semânticas com pesos e restrições, e mapeadas a layers de textura ou morphs. Boca humana: visemes discretos/atlas ou blendshapes simples; cabeça bovina e aviária substituem por mandíbula/bico, insetoide por mandíbulas. Lip sync opcional usa fonemas/visemes mapeados em tempo com suavização, fallback para mandíbula e sem promessa de fidelidade fonética automática.

Para corrigir cotovelo ou joelho, definir `correctionId`, intervalo de ângulo, função de ativação contínua e offsets na região. Correção específica de volume deve ser aplicada no espaço apropriado antes/depois de skin conforme objetivo e então bake para morphs se necessário. Medir alteração de área/volume, normais e distância de colisão. Não ajustar aleatoriamente o comprimento do membro por frame.

## Resultado da prova de animação

O GLB experimental tem 15 joints e 4 clipes com 25 amostras cada. Avaliação independente em CPU lê dados do GLB e compõe FK e inverse binds: erro máximo em bind menor que 5e-8 m, mas não há suporte de contato nem marcha aprovada. Foi encontrada penetração de mangas em cápsulas de braços vizinhos em todos os clipes, além de movimento horizontal de pés e algumas amostras com altura mínima negativa. Isso demonstra por que simples oscilação senoidal não é suficiente. O resultado é gate reprovado para locomoção natural e vestuário sem clipping, e não falha do formato GLB. Consultar capítulo 36 para métricas completas e fixtures.


---

# V0.8 — Vestuário, cabelo, colisões e correção automática

## Sistema de roupas orientado a painéis e compatibilidade

A roupa é um grafo de painéis, bordas, seams e aberturas ligado a uma anatomia, não uma casca arbitrária aplicada ao corpo. `GarmentRecipe { compatibleBodyPlans, requiredRoles, optionalRoles, panelGenerators, openings, coverage, materialRegions, collisionPolicy }`. Uma camisa usa torso anterior/posterior, decote e aberturas por cada braço selecionado; mangas se conectam às cavas correspondentes. Calça usa cintura, duas ou N aberturas para membros inferiores e passagem de cauda quando aplicável. Saia/vestido tem cintura ancorada e painéis livres; não mapear cada vértice diretamente a uma perna. Capa usa ombros/neck anchors, alças e aberturas para asas; pés/cascos precisam de famílias de calçado diferentes. Armaduras são painéis rígidos e zonas flexíveis, com overlap intencional documentado.

| Problema | Solução primária | Teste |
|---|---|---|
| Colarinho ou punho flutuante | gerar aro pela própria borda da roupa e costurar topologia | distância entre a borda e o trim; 0 vértice órfão |
| Mangas atravessando braços adjacentes | alocação de cavas por sockets; clearance em poses; reduzir folga/redistribuir e usar pose solver | cápsulas + mesh narrow phase ao longo de clipes |
| Perna atravessando saia | cintura com skinning e painéis livres, colliders variáveis, correção por pose, XPBD opcional | distância assinada + interseção tri-tri em frames intermediários |
| Roupa justa atravessa pele | conform com offset em rest, transferir pesos locais, mascarar corpo coberto | clearance rest e deformada; bordas de máscara sem buraco |
| Roupa longa em corrida | rig auxiliar de tecido ou dinâmica leve e correção de perna | manter comprimentos das arestas, sem jitter nem penetração persistente |
| Roupa em criatura sem membro | resolver requiredRoles/optionalRoles antes de gerar | mensagem de incompatibilidade, nenhum componente flutuante |

### Conform, relaxamento e dinâmica

Construir superfície corporal de referência e colliders em rest-space. Cada vértice de roupa preserva uma carta e offset. Para campo de nível `d`, aproximar projeção `p'=p+(margin-d)*grad(d)/max(dot(grad(d),grad(d)),eps)`, limitar deslocamento e reavaliar; para SDF verdadeiro grad tem norma próxima de 1. Fixar seams, bordas e corners durante smoothing de Taubin, reprojetar depois de cada iteração e preservar comprimento/área conforme tolerância. Se projeção aproxima vértices de regiões erradas (axila/virilha), restringir collider e carta. Fitting em rest não prova ausência de clipping animado.

Após FK/IK, atualizar os volumes de colisão. Usar cápsulas por segmento e esferas/OBBs onde adequadas; construir BVH para regiões relevantes. Broad phase seleciona pares por AABB com margem; narrow phase testa triângulos, distância de segmentos, SDF e/ou capsule-to-mesh. Para movimentos rápidos, usar swept AABB e testes contínuos ou amostragem adaptativa baseada no deslocamento máximo por frame; 25 frames sozinhos não garantem ausência de tunneling. Registrar par de componentes, frame, profundidade, quantidade e duração, separar interseção intencional (junta segmentada, roupa sobre pele coberta, placa encaixada) de defeito. Não mascarar automaticamente uma penetração em parte visível.

Para dinâmica, preferir rig auxiliar e correções por pose na primeira etapa. XPBD ([Macklin, Müller, Chentanez 2016](https://doi.org/10.1145/2994258.2994272)) permite compliance em restrições; fórmula de referência `Δλ=(-C-α̃λ)/(Σw_i||∇C_i||²+α̃)`, com `α̃=α/Δt²`. Fixar timestep, compliance, damping, substeps e iterações; impor distâncias, pin constraints, bending, colisões e possíveis self collisions. Atualizar posição e velocidade consistente após correção. Custo depende de vértices, restrições, iterações e pares de colisão; não ativar simulação full cloth para todo NPC. Exportar clipes bakeados em bones/morphs quando necessário; a dinâmica do viewport não é automaticamente transportada pelo glTF.

## Cabelo, chifres e adornos

A cabeça oferece região scalp e campo tangente, anchors de cabelo, fronteira de hairline e regiões proibidas (olhos, focinho, orelhas, chifres e chapéus). Gerar raiz de mecha em superfície semântica e direção seguindo tangente; construir casco conformado de volume para cortes curtos; gerar cards ou sólidos curvos apenas onde alteram silhueta. Para cabelo comprido, gerar curvas guia, adicionar movimento secundário por segmento e constraints. A máscara de chapéu calcula região realmente coberta; clipping seletivo por mapa de região, não sumir com cabelo inteiro indiscriminadamente. Teste de clearance em todos os segmentos, não apenas raiz ou ponta. Para penas/pelagem usar camadas orientadas, com plumas ou mechas grandes em silhueta. Chifre orgânico tem raiz que intersecta intencionalmente o couro, mas não deve ter gap visível nem atravessar olho; perfil de junção e volume de exclusão são parte do contrato.

## Correção automática e fallback

Prioridade das restrições: anatomia válida > pose válida > sockets anatômicos > roupa necessária > cabelo/acessório decorativo > preferência visual. Aplicar `repair` em ordem estável, com orçamento de deslocamento por tipo. Exemplo: capacete colide com chifres; se capacete tem abertura compatível, regenerar recortes; se usuário travou capacete e chifres, informar conflito e não deslocar uma cabeça arbitrariamente. Acessório posicionado sobre carta não perde identidade se a carta mudar tesselação; se região desaparecer, manter configuração órfã para futura recuperação. Se correção exceder limite, parar e emitir diagnóstico com opção de reposicionar/remover/substituir. Não vender “zero clipping” sem cobertura de casos e poses.

## Resultado V0.8: falha observada, reproduzível

O laboratório gera quatro mangas a partir das quatro cadeias de braço. O número de mangas é correto, mas as peças simples não possuem cavas topologicamente costuradas nem fit/solver de produção. A validação dinâmica com quatro clipes revelou amostras de penetração em cápsulas de outros braços. Guardar seed/config e os arquivos `character_lab.py` e `validation_lab.py` como baseline negativo. Os testes futuros devem medir redução de penetração e erro de junta, não simplesmente esconder a manga ou alterar seu material.


---

# V0.9 — Laboratórios executados, métricas, exportação e gates de QA

## Ambiente e método

Scripts originais independentes do CharsCraft, Python 3.13.5 / NumPy 2.3.5, Linux x86_64; dependências Pillow, trimesh, scikit-image e Playwright para tentativa gráfica. Nenhuma dependência de Blender ou imagens geradas por IA. A pesquisa anterior fornece seis provas numéricas; esta rodada gera modelos completos segmentados simplificados, testa a estrutura de um GLB e suas transformações, IK sintético e microbenchmark. As imagens são prévias de um rasterizador CPU aproximado por ordenação de faces e amostragem de centro de triângulo; **não** são renders PS1 autênticos. Não esconder falhas visuais, juntas ou limitações de geometria. Os resultados JSON e logs são parte da entrega.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r experiments/requirements.txt
python examples/numeric_proofs.py
python experiments/character_lab.py
python experiments/validation_lab.py
python experiments/make_blueprints.py
```

Com Chromium disponível, o shader-check é opcional; para WebGPU use localhost e navegador compatível. `shader-lab.html` pode ser aberto no navegador local; o ambiente desta pesquisa bloqueou o contexto, não há aprovação de shader.

## Geometrias produzidas

O laboratório gera lofts com anéis orientados por tangente, frames transportados aproximados, seam duplicada de UV, caps, atlas e um bone por segmento articulado. Chibi e bighead usam densidade de anéis distinta; o minotauro combina cabeça bovina e quatro braços; o híbrido humano-aracnídeo possui oito cadeias inferiores. Todos os componentes são fechados após weld físico, com winding consistente e zero face degenerada. Isso **não** significa que a figura inteira seja uma única malha watertight ou esteja livre de interseções. Há junções segmentadas e artefatos visíveis. As peças não substituem os builders finais de anatomia e roupa.

| Variante | Triângulos | Componentes | Fechados | Joints | Braços | Pernas | Olhos | Mangas |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| human | 1074 | 24 | 24 | 11 | 2 | 2 | 2 | 2 |
| chibi | 1078 | 24 | 24 | 11 | 2 | 2 | 2 | 2 |
| bighead | 1114 | 24 | 24 | 11 | 2 | 2 | 2 | 2 |
| bovine | 1176 | 27 | 27 | 11 | 2 | 2 | 2 | 2 |
| minotaur | 1512 | 35 | 35 | 15 | 4 | 2 | 2 | 4 |
| four-arms | 1410 | 32 | 32 | 15 | 4 | 2 | 2 | 4 |
| four-eyes | 1194 | 28 | 28 | 11 | 2 | 2 | 4 | 2 |
| arachnid | 1710 | 43 | 43 | 31 | 2 | 8 | 2 | 2 |

![Oito personagens produzidos por código](assets/character-lab-sheet.png)

![Frente, lateral e wireframe do minotauro experimental](assets/minotaur-blueprint.png)

A geometria e os índices foram comparados em reconstrução de todas as variantes e coincidiram. Não houve teste de aleatoriedade ampla aqui; a prova anterior de streams é separada. A junção implícita de quatro braços produziu uma malha independente com 6.284 vértices e 12.564 triângulos, 1 componente fechado. A geometria é referência de forma, sem UV/rig/retopologia; não atende orçamento PS1 estrito. O OBJ está no pacote. A meta seguinte é reconstruir as aberturas e patches com loops semânticos em orçamento de produção, medir erro de superfície e validar flexão.

## Exportação GLB real

Arquivo `assets/four-arms-lab.glb`: 98.696 bytes; 1.410 triângulos, 15 joints, quatro animações de 25 amostras, atlas 128×128 PNG incorporado, sampler nearest, extensão KHR_materials_unlit. O script escreve cabeçalho GLB, JSON, BIN alinhado, accessors, hierarquia, inverse bind matrices e pesos rígidos. Realizou leitura estrutural de bounds, índices, peso e round-trip da geometria pelo trimesh (1.410 triângulos). Avaliador CPU independente lê accessors do GLB e calcula transformações reais dos clipes. Erro absoluto máximo em bind: 4,7684e-8 m. A validação oficial Khronos e a importação de clipes em Unity/Godot/Three.js não foram executadas; não afirmar que o export está aprovado game-ready. [glTF 2.0](https://www.khronos.org/gltf/), [KHR_materials_unlit](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_unlit/README.md), [Khronos validator](https://github.khronos.org/glTF-Validator/). Exportar shader personalizado como pacote separado e parâmetros de perfil, sem prometer que GLB carregue GLSL/WGSL arbitrário.

## Validação dinâmica — resultados negativos são relevantes

O avaliador CPU aplicou os quatro clipes e examinou todas as 100 amostras. Para cada manga testa vértices contra cápsula de raio fixo 0,060 m de cada outro braço. A medida é proxy, não tri-tri, não verifica toda a roupa e não detecta colisões entre frames. A altura mínima/máxima é o mínimo Y de toda a figura por frame; valor negativo indica cruzamento do plano nominal, não necessariamente gravidade incorreta. As contagens são amostras de vértices-pares-frames, não número de personagens nem quantidade de colisões independentes.

| Clipe | Frames | Menor altura Y (m) | Maior altura mínima (m) | Amostras de penetração | Profundidade máx. proxy (m) |
|---|---:|---:|---:|---:|---:|
| idle | 25 | 0.006019 | 0.053528 | 303 | 0.051697 |
| walk | 25 | -0.000005 | 0.128153 | 245 | 0.049355 |
| run | 25 | 0.005693 | 0.428815 | 164 | 0.047506 |
| jump | 25 | -0.000251 | 0.254331 | 267 | 0.051473 |

O gate de vestuário animado **reprovou** em todos os clipes. O teste registra também deslocamento horizontal total de centroides dos pés, mas não mede foot slip durante suporte, pois não há fase de contato. Os clipes são senoidais ilustrativos e não locomoção final. Corrigir em G4/G5 com controlador de marcha, constraints, cavas, fit e validação narrow phase. A avaliação CPU confirma que dados de clipe e skin podem ser lidos e avaliados, não que o movimento é artisticamente correto.

## FABRIK isolado

600 alvos sintéticos, cadeias de 2, 3 e 5 segmentos, alvos dentro do alcance nominal. 599/600 ficaram abaixo de 1 mm de erro; máximo 1,0853 mm, p95 9,8849e-7 m; erro máximo de comprimento 4,4409e-16 m. Três alvos fora de alcance foram estendidos ao limite da cadeia. O caso acima de 1 mm deve permanecer no baseline; não declarar 600/600 aprovados. Faltam joint limits, singularidades, obstáculos, pole vector e contato real. O custo típico é O(iterações × número de segmentos) por cadeia; a convergência não é garantida em toda configuração, principalmente quando restrições competem.

## Microbenchmark — CPU

15 construções por variante após uma de aquecimento, cronômetro perf_counter. Inclui geração geométrica, UVs e processamento trimesh dos componentes durante sweep; exclui renderização, export, validação dinâmica e união implícita. p95 estimado de 15 amostras é indicativo, não benchmark de produção. Não compara bibliotecas, não mede GPU, memória, FPS nem desempenho do CharsCraft.

| Variante | Amostras | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|
| human | 15 | 18.311 | 29.518 |
| chibi | 15 | 18.449 | 32.119 |
| bighead | 15 | 17.484 | 21.021 |
| bovine | 15 | 19.409 | 22.492 |
| minotaur | 15 | 24.648 | 27.557 |
| four-arms | 15 | 24.554 | 30.131 |
| four-eyes | 15 | 19.646 | 22.767 |
| arachnid | 15 | 30.636 | 31.807 |

## Matriz das 14 provas de conceito do documento original

| PoC | Resultado observado nesta revisão | Estado / próximo gate |
|---|---|---|
| 1 Humanoide PS1 | loft segmentado com atlas e preview | Parcial: arte e render histórico não aprovados |
| 2 Chibi | proporções próprias e tesselação distinta | Parcial: template de juntas/face e arte |
| 3 Bighead | cabeça e tesselação próprias | Parcial: encaixe e identidade |
| 4 Cabeça bovina | focinho, chifres e orelhas gerados | Parcial: anatomia e textura refinada |
| 5 Minotauro | composição modular, quatro braços | Parcial: continuidade, roupa, locomoção |
| 6 Quatro braços | quatro cadeias, quatro mangas, 15 joints | Parcial: junção implícita separada, sem retopo |
| 7 Quatro olhos | quatro olhos gerados | Parcial: landmarks, blink e clearance |
| 8 Híbrido aracnídeo | oito cadeias inferiores, 31 joints | Parcial: contato, marcha, forma e skin |
| 9 Vestuário variável | quatro mangas, clipping detectado | Reprovado no gate dinâmico; corrigir cavas e fit |
| 10 Rig variável | árvore e bind validados em GLB, rig variável gerado | Parcial: peso rígido, skin contínua pendente |
| 11 Locomoção adaptável | IK sintético, quatro clipes no GLB | Parcial: marcha sem contato não aprovada |
| 12 GLB | arquivo real, readback estrutural e trimesh | Parcial: validator oficial e engines |
| 13 Interseções animadas | 100 frames e proxies de mangas/arm | Parcial: falhas encontradas, CCD/narrow phase pendente |
| 14 Perfis gráficos | duas prévias CPU e shaders escritos | Parcial: compilação e comparação visual real bloqueadas |

Nenhuma das 14 provas foi declarada totalmente aprovada. Foram exercitadas partes de cada escopo em um laboratório comum; não há 14 aplicativos diferentes. A documentação define critérios e fixtures para prosseguir, com resultados verificáveis em vez de metas descritas como medições.


---

# V0.10 — Sistemas complementares para produção e extensibilidade

Este capítulo fecha o planejamento dos 16 temas complementares apontados após a revisão 2. Não transforma o escopo de expansão em requisitos de MVP. A maioria das técnicas precisa de validação de integração; as descrições são contratos e critérios de aceitação, não módulos implementados.

## Direção artística procedural e preservação de identidade

Separar três tipos de aleatoriedade: estrutural (body plan, módulos), morfológica (proporção) e de aparência (paleta, desgaste, padrões). Um `CharacterIdentity` persiste `identityId`, seed raiz, escolhas estáveis, parâmetros travados e hashes de receitas, inclusive quando o usuário alterna perfil gráfico. Gerar random por `hash(generatorVersion, rootSeed, nodeId, parameterId, variationCounter)` usando encoding e algoritmo fixados; não usar um único PRNG global nem ordem de iteração do array. Mudança de estilo altera orçamento de geometria e material sem sortear novamente as escolhas anatômicas. Mudança de cor não modifica geometria, skinning ou rig; mudanças de quantização afetam textura/render conforme contrato de export. Quando o parâmetro não é semanticamente compatível, conservar valor por perfil e oferecer fallback explícito.

A geração de NPCs em lote combina um arquétipo, pesos de opções e regras de coerência. Primeiro selecionar o corpo e a função visual (civil, guerreiro, explorador, criatura), depois materiais e vestuário compatíveis, por fim detalhes secundários. Usar regras de paleta (dominante, secundária, acento, contraste de valor), diversidade por bins e distância entre vetores semânticos; não confundir diversidade com variação aleatória em todos os sliders. Para 1.000 NPCs, gerar manifest com seed, perfil, hash, contagem, avisos, uso de memória e assets compartilhados. Export streaming, limite de concorrência e cancelamento; validar cada indivíduo, agrupar falhas por causa e não descartar silenciosamente. Não guardar todos os modelos completos em memória.

Silhueta: renderizar máscara binária de referência em resoluções de destino e 8 ângulos; calcular IoU entre LODs, área de buracos e contraste de contorno contra fundos claros/escuros. Exigir landmarks visíveis por classe de câmera e revisão humana para legibilidade. Uma forma “correta” numericamente pode ter proporção artística ruim. Módulos de QA precisam produzir contact sheets e indicadores, não uma nota arbitrária de autenticidade.

## DAG incremental e performance

O nó de tarefa usa `artifactKey = hash(operationVersion, canonicalParameters, dependencyHashes)`. A cada transação, descobrir descendentes dos parâmetros alterados; comparar chaves e reaproveitar artefatos imutáveis. Dependências da aparência só incluem `geometry` se UV/região mudarem; dependência do rig é topologia/morfologia, nunca cor. Roupas dependem da superfície de referência, fit params e rig; o preview do tecido pode depender da pose, mas não reconstruir o mesh base. `scheduler` ordena topologicamente, gera por workers para tarefas pesadas e usa revisão monotônica para impedir que resultado atrasado substitua estado mais recente.

| Mudança | Invalida | Deve permanecer |
|---|---|---|
| Cor dos olhos | camadas da carta dos olhos, atlas afetado, material/upload | grafo, rig e geometria se olho pintado |
| Quantidade de braços | grafo, junctions, rig, roupa, constraints, animação, validação, export | identidade e sementes de cabeça/olhos preservadas |
| Efeito de snapping | uniforms / render target | asset e DNA anatômico |
| Atlas size | atlas, transform UV de render, material, export | cartas canônicas e geometria física |
| Movimento | pose, collisions, preview | rest mesh, UV e receitas |

Cache com ownership claro, refcount e eviction LRU por bytes; cancelar worker por revision id. Transferir ArrayBuffers quando possível, não transferir os buffers usados simultaneamente por renderer. Durante drag, preview barato em até um frame, debounce da reconstrução cara e commit de qualidade final quando soltar. Metas de UX propostas para hardware de referência a definir: update de uniform abaixo de 16 ms p95; preview simples abaixo de 100 ms p95; reconstrução anatômica abaixo de 500 ms p95; nunca bloquear input. Medir p50/p95/p99, distribuição de seeds, cold/warm, tempo de CPU/GPU, memória JS, texture count e draw calls. O laboratório Python mede só CPU de geração; não extrapolar para browser ou hardware do usuário.

## Plugins, schemas e compatibilidade

Um módulo declara `moduleId`, `apiVersion`, `generatorVersion`, tipos de body plan/region/capability suportados, JSON Schema de parâmetros, dependencies, pure build function, optional validator, migrations e license. Registry rejeita IDs duplicados, versões incompatíveis, ciclos de dependência, schema inválido e módulo sem contrato de saída. Plugins internos primeiro; plugins terceiros só depois de estabilizar contrato. Não carregar código JavaScript arbitrário de arquivos de DNA. Se plugins externos forem necessários, isolar em worker/sandbox com permissões e limites explícitos, sem acesso automático a arquivos, credenciais ou rede. Para cada módulo, gerar schema → inspetor acessível, documentação e property tests de limites. Não criar herança extensa; funções de geração e dados são separados.

## Versionamento de DNA

Persistir `schemaVersion`, `generatorVersion`, `algorithmVersions`, `rootSeed`, `nodes`, `appearance`, `locks`, `extensions`, `assets` (hashes, origem e licença) e `profile`. Serialização canônica com ordenação de keys e normalização de float; distinguir valor ausente de `null`. Migração por função pura de versão N para N+1, preservando cópia original e lista de alterações; fixtures golden. Fixar comportamento do PRNG e do hash em testes entre runtimes. A reprodução visual exata exige também versão dos algoritmos, imagens originais, assets, renderer e parâmetros de captura; não prometer igualdade pixel a pixel em GPUs distintas. Para fidelidade de versões antigas, manter artefatos baked ou compatibilidade de gerador; se impossível, informar diferença e exportar como nova revisão sem sobrescrever original.

## Importação segura

Usar allowlist de formatos aceitos e validar conteúdo além da extensão; tamanho e dimensão de imagens, número de nós, vértices, índices, animações e tamanho de buffer com limites explícitos. Rejeitar números NaN/Inf, referências fora de range, caminhos absolutos, `..`, schemas malformados, extensão não suportada e URLs remotas sem consentimento. Sanitizar nomes e textos na interface; nunca interpretar HTML em DNA. Decodificar imagens e assets em worker quando possível, limitar memória e tempo, testar arquivos truncados, zip bombs e inputs adversariais. Não habilitar import de SVG executável ou scripts por padrão; tratar URI glTF externa com política de origem e confirmação. Guardar licença e origem dos recursos importados. Exportar somente arquivos autorizados e não incluir dados pessoais do projeto por engano.

## Matriz de cobertura dos 16 complementos

| Complemento | Solução indicada | Gate de aceitação |
|---|---|---|
| Topologia semântica | regiões, loops e charts; capítulo 32 | morph preserva IDs, sem costura inválida |
| Correspondência entre superfícies | barycentric + chart + remapeamento explícito; 32 | anchor permanece na região após 100 alterações |
| Solucionador de restrições | prioridade, projeção e fallback; 32 | conflito impossível emite diagnóstico estável |
| Correção automática | pipeline local e pares de colisão; 32/35 | reparar fixture sem apagar borda intencional |
| Preservação de identidade | seed e IDs independentes | alteração de roupa mantém hash do rosto |
| Direção artística procedural | arquétipo, paleta, regras de estilo | contato sheet com revisão humana por família |
| Composição de silhuetas | IoU e avaliação humana | preservação de landmarks por escala e LOD |
| LOD procedural | tesselação adaptativa e simplificação; 32 | erro deformado e silhueta no limite |
| Otimização de atlas | charts, padding, cache, 33 | zero bleed em fixtures com sampling previsto |
| Animação facial | roles e expressões, 34 | 2/4 olhos, bico, mandíbula, fallback |
| Deformações corretivas | offsets por pose e região, 34 | redução de erro sem introduzir clipping |
| Anatomia biomecânica | contato, fase, suporte, IK, 34 | clipes adaptados com suporte e sem estiramento |
| Sistema de plugins | registry com contrato versionado | plugin novo sem mudar core nem UI |
| Character DNA versionado | migrations e algoritmo pinado | carregar fixtures de versões antigas |
| Segurança na importação | limites e allowlist | rejeitar fixtures adversariais sem crash |
| NPCs em lote | determinismo e streaming | gerar manifest e relatório por 1.000 seeds |

**Estado:** todos os complementos especificados documentalmente. Testes de integração e produção continuam gates; não implementados pelo simples fato de constarem no roadmap.


---

# V1.0 — Especificação consolidada e plano de implementação por gates

## Escopo e status da edição

V1.0 é a edição consolidada da **documentação de pesquisa**, não versão 1.0 do aplicativo nem certificação de que todas as hipóteses foram testadas. Preserva os 30 capítulos da revisão 2 e acrescenta V0.3–V1.0, evidências adicionais e laboratórios executáveis. A matriz final substitui os status anteriores em caso de conflito. O CharsCraft original permanece intocado. Nenhum algoritmo proprietário de Spore ou asset de jogo foi extraído/distribuído.

## Decisões arquiteturais (ADR)

| ADR | Decisão | Justificativa e condição de revisão |
|---|---|---|
| 001 | TypeScript no core, módulos de dados e funções puras | stack compatível com experiência anterior, TypedArrays e browser; Rust/WASM apenas após profiling justificar |
| 002 | Three.js WebGLRenderer primeiro; adapter de WebGPU/TSL independente | controle de GLSL e menor risco de portabilidade; compilação gráfica pendente; Babylon é alternativa se integração provar vantagem |
| 003 | Grafo de morfologia + árvore acíclica de transformação + registry | anatomia variável e IDs estáveis; teste de ciclos e sockets; sem estrutura HumanoidRig universal |
| 004 | Lofts e templates topológicos paramétricos; patch stitching local; SDF para referência e colisão | controle de silhueta, UV e loops; marching cubes global não é mesh final low poly |
| 005 | Perfis de asset e render distintos | estética nasce da topologia, pintura, proporção e material, não apenas efeito de shader |
| 006 | LBS analítico e peças rígidas quando intencionais | compatível com GLB; medir weights descartados; DQS/BBW opcionais após comparar deformação |
| 007 | Fit por painéis/loops e colisores por anatomia | evitar dependência de número fixo de pernas/braços; dinâmica leve antes de XPBD completo |
| 008 | Locomotion capabilities e constraints/IK | roles e contatos variáveis; clipes senoidais apenas baseline, nunca marcha final |
| 009 | DNA e recipes versionados, sementes por módulo, DAG incremental | repetibilidade e edição em tempo real; migradores e golden fixtures |
| 010 | GLB + PNG + DNA JSON + manifest de sockets e perfil | glTF convencional não transporta shader arbitrário; bake e unlit opcional; validator oficial e teste em engines externos são gates |
| 011 | QA geométrico, artístico e em movimento desde o primeiro commit | detectar regressões antes de ampliar catálogo; validar frame, contexto e exceções intencionais |
| 012 | Separar editor e core; inspector declarado por schema | interface clara, sem botão Aplicar, sem dependência circular, light/dark e acessibilidade |

Todas as decisões são provisoriamente aprovadas para construir experimentos e MVP condicionado aos gates. Não introduzir dependência externa só por popularidade. Adotar `xatlas` (MIT), `meshoptimizer` (MIT a fixar), `three-mesh-bvh` (MIT) e `Manifold` (Apache-2.0) somente após validar integração/licença de tag. Referências de licença consultadas: [xatlas](https://github.com/jpcy/xatlas/blob/master/LICENSE), [BVH](https://github.com/gkjohnson/three-mesh-bvh/blob/master/LICENSE), [Manifold](https://github.com/elalish/manifold/blob/master/LICENSE), [Babylon](https://github.com/BabylonJS/Babylon.js/blob/master/license.md), [glTF](https://github.com/KhronosGroup/glTF/blob/main/LICENSE.adoc). Releases consultáveis ([BVH](https://github.com/gkjohnson/three-mesh-bvh/releases), [Manifold](https://github.com/elalish/manifold/releases), [validator](https://github.com/KhronosGroup/glTF-Validator/releases)) não provam SLA. Licenças e releases de todas as ferramentas de referência continuam verificações específicas antes de eventual incorporação; não há necessidade de incorporá-las todas.

## Estrutura inicial de projeto proposta

```text
src/
  domain/                 # DNA, schemas, unidades, IDs e contratos
  morphology/             # registry, graph, constraints, body plans
  geometry/               # buffers, charts, loops, lofts, stitching, QA
  anatomy/                # módulos de torso, head, limb, eye, etc.
  appearance/             # material recipes, layer graph, atlas, UV
  wardrobe/               # panels, coverage, compatibility, fitting
  attachments/            # sockets, anchors, occupancy, clearance
  rigging/                # joint tree, bind, skinning, weights
  animation/              # roles, contacts, IK, pose correction, baking
  pipeline/               # DAG, cache, scheduling, revision, resources
  validation/             # geometric, collision, animation and export checks
  renderers/              # adapters Three WebGL/TSL, profile definitions
  export/                 # GLB/DNA/PNG and manifest
  editor/                 # UI, state transactions, undo, accessibility
  workers/                # computation, cancellation, transferable buffers
  tests/                  # unit/property/golden/integration/visual fixtures
```

Não introduzir classes com comportamento e estado global se uma função e um objeto de dados bastarem. Nomes explícitos, sem abreviações não convencionais, funções pequenas e responsabilidade única, comentários apenas para intenção/limitação, código organizado e coeso. Core não importa editor, renderer ou DOM. A dependência da geometria é contrato de buffer e matemática, não instância de Object3D. Orientação: right-handed, Y up, metros, radianos; aplicar adapters de export e documentar equivalência. Interface: viewport esquerda, inspector direita em acordeões, toolbar discreta, sliders em tempo real, cores acessíveis, estados de processamento, undo/redo, seleção e diagnóstico por componente; navegação por teclado e semântica dos controles. Não depender exclusivamente de cor para indicar erro.

## Backlog por fatias verticais e gates de aceite

A ordem anterior por sistemas continua referência, mas esta ordem por fatias reduz risco de só descobrir falhas de integração no final. Cada fatia produz um artefato utilizável de teste, não apenas infra. Critérios numéricos são metas de projeto a calibrar em fixtures reais.

| Gate | Entrega e dependências | Aceitação e condição de bloqueio |
|---|---|---|
| G0 — ambiente | Reproduzir laboratórios desta pesquisa, fixar versões, rodar auditoria local do CharsCraft se houver portabilidade, shader lab real | relatório de logs, GPU/driver; compilar GLSL; não marcar WebGPU aprovado sem contexto e teste |
| G1 — primeiro humanoide PS1 | graph + torso/cabeça/braços/pernas; geometria segmentada ou contínua por perfil; UV facial, atlas e material | silhouette e referência aprovadas por humano, orçamento inicial do perfil, zero vértice inválido; pelo menos 3 vistas + wireframe |
| G2 — proporções | G1 + chibi/bighead com schemas/topologia próprias; random determinístico; edição incremental | 100 seeds por perfil, troca preserva parâmetros compatíveis; hashes e benchmark de alteração de cor |
| G3 — cabeça modular | G1 + famílias humana, bovina, aviária; eyes variáveis, chifres, cabelo | anchors permanecem conectados; quatro olhos sem interseção indesejada; revisão de frente/lado/trás |
| G4 — rig e movimento | G2/3 + bone graph, weights analíticos, 4 clipes com contato, IK/limites | bind pose <1e-5 m, pesos finitos e soma 1, sem foot slip de suporte >1% comprimento da perna, sem clipping de articulação relevante |
| G5 — vestuário | G4 + painéis reais, coverage, sleeves, fitting, acessórios, hair clearance | pelo menos camisa/calça/saia, poses extremas, mapa de interseções intencionais; validar contínuo ou amostragem adaptativa; reprovar penetração visível |
| G6 — morfologia variável | G3–5 + quatro braços, cabeça bovina, minotauro, múltiplos olhos, aracnídeo | quatro braços com junta contínua low poly, 4 mangas realmente costuradas, locomoção por capabilities, nenhum fallback silencioso |
| G7 — export | desde G1 smoke test; depois G4–6 GLB + DNA + atlas; pack de shaders | Khronos validator sem erros, round-trip em pelo menos 2 runtimes de jogo, contagens/skin/atlas/clipes/escala, reimportação DNA |
| G8 — QA, otimização | G1–7 + LOD, BVH, batches e cache | 1.000 seeds de fixture, p50/p95 e memória, regressões artísticas e defeitos por frame; zero erro crítico aberto |
| G9 — expansão | G8 + novas famílias e plugins | ampliar quadrúpede, aves, répteis, peixes, tentáculos, mecânicos; cada família tem capacidade, schema e fixtures |

**MVP:** G0–G5 com humanoides normais/chibi/bighead e catálogo reduzido de cabelo, roupas e acessórios; G3/G4 precisam incluir pelo menos uma cabeça não humana como teste de contrato. Export GLB inicial desde G1, sem prometer game-ready até G7. G6 é primeira expansão estrutural planejada (quatro braços e minotauro devem ser fixtures de arquitetura desde G0). G7–G8 são necessários para publicação como ferramenta de produção. G9 é posterior, sem excluir decisões de extensão agora. Não desenvolver catálogos enormes antes de os gates visuais, rig e vestuário serem aprovados.

## Instrução para agente de código (handoff)

Antes de implementar, ler `00-mapa`, `29-coverage-final` como histórico, `30`–`39` e o catálogo de parâmetros `27`. Executar as provas reproduzíveis, registrar resultado e comparar com baseline, não substituir resultados sem revisão. Iniciar G0 e G1, com commits pequenos e testes. Não portar cegamente código ou assets; não criar funcionalidade fora do gate que não tenha dependência real. Em cada entrega, fornecer lista de arquivos, algoritmo adotado, screenshots próprias, métricas, testes executados com comandos e exit codes, pendências e critérios não aprovados. Se não houver contexto gráfico disponível, registrar bloqueio e não declarar fidelidade artística. Se qualquer restrição de geometria/animação falhar, reproduzir com seed/config e corrigir o sistema, não ocultar partes. Quando alterar decisão de arquitetura, registrar ADR novo com evidências. O contrato da pesquisa é orientador, não especificação de API pronta para copiar sem testes.

## Referências de reprodução

- Laboratório de geometria, atlas e export: `experiments/character_lab.py`.
- Laboratório de animação CPU, IK, performance: `experiments/validation_lab.py`.
- Laboratório de shaders: `experiments/shader-lab.html`, `retro.vert`, `retro.frag`, `retro.wgsl`.
- Resultados JSON e logs no mesmo diretório; `examples/numeric_proofs.py` é o laboratório anterior de seis propriedades.
- Ativos originais gerados: PNG, GLB, OBJ e diagramas SVG em `assets/`.

Os algoritmos são independentes do produto definitivo. Os scripts Python de pesquisa não prescrevem Python como stack final. Não confundir assets segmentados de laboratório com personagens game-ready aprovados. A V1.0 encerra o ciclo editorial e define o plano de validação; não declara pesquisa experimental integral ou fidelidade histórica comprovada.


---

# V1.0 — Matriz final de cobertura, pendências e registro de ciclos

## Como ler os estados

**Fundamentado**: especificação e evidências suficientes para iniciar a fatia correspondente. **Parcialmente validado**: uma parte identificada do contrato foi exercitada com resultado registrado. **Parcial**: lacunas materiais de fontes ou experimentos permanecem. **Reprovado no gate**: teste realizado apontou violação. **Bloqueado**: não houve condições de executar um teste específico. A V1.0 é uma edição consolidada de documentação, não a afirmação de que a pesquisa integral ou o produto final foram concluídos. Os estados abaixo prevalecem sobre capítulos de revisões anteriores.

| Tópico original | Capítulos | Estado V1.0 | Evidência / pendência material |
|---|---|---|---|
| 1 Papel e objetivo | 00, 38 | Fundamentado | pesquisa e laboratório isolados, não aplicação final |
| 2 Visão de produto | 00, 03, 38 | Fundamentado | arquitetura e MVP condicionado aos gates |
| 3 Metodologia | 00, 16, 31, 36, 39 | Fundamentado | fontes e resultados com distinção de inferências; ampliar fonte primária para lacunas |
| 4 CharsCraft | 01, 25, 30 | Parcial | inventário de árvore sem truncamento, módulos centrais; clone/auditoria integral e execução pendentes |
| 5 PS1 histórico e técnico | 02, 18, 21, 31, 33 | Parcial | GPU documentada, entrevista Vagrant Story, galerias adicionais; contagens por asset, captura dos jogos e validação artística pendentes |
| 6 Arquitetura anatômica | 03, 19, 32, 36 | Parcialmente validado | oito variantes segmentadas e junção implícita; grafo de produção e stitching low poly pendentes |
| 7 Estruturas corporais | 03, 27, 32, 36 | Parcialmente validado | chibi/bighead com proporções e tesselação distintas; catalogar e testar demais famílias |
| 8 Anatomias alternativas | 03, 19, 26, 32, 36 | Parcialmente validado | quatro braços/olhos, minotauro, oito pernas; continuidade, fit e marcha pendentes |
| 9 Geometrias | 04, 19, 28, 32, 36 | Parcialmente validado | componentes fechados, junção conectada; retopologia, costura e skin contínua pendentes |
| 10 Cabeças/face | 05, 20, 27, 32, 34, 36 | Parcial | cabeça bovina e quatro olhos; 20 famílias em diagramas conceituais, não meshes validadas |
| 11 Cabelos e superfícies | 05, 20, 33, 35 | Parcial | proposta de scalp e máscaras, cabelo rudimentar no lab; clearance real, cards e pelagem pendentes |
| 12 Roupas | 06, 20, 22, 35, 36 | Reprovado no gate dinâmico | mangas geradas, penetração observada em todos os clipes; cavas costuradas e dinâmica pendentes |
| 13 Acessórios | 06, 20, 32, 35 | Parcial | contrato de sockets e conflito; testes por região e poses pendentes |
| 14 Texturização | 07, 17, 21, 33, 36 | Parcialmente validado | atlas real, composição simplificada; layers completos e arte retrô pendentes |
| 15 Shaders | 08, 21, 28, 33, 36 | Bloqueado em GPU | equações e provas numéricas, GLSL/WGSL escritos; contexto indisponível, sem compilação |
| 16 Rigging | 09, 22, 28, 34, 36 | Parcialmente validado | rig variável, GLB bind e LBS rígido, IK sintético; weights suaves e deformação pendentes |
| 17 Animações | 09, 17, 22, 34, 36 | Parcial | quatro clipes lidos e avaliados em CPU; foot lock, marcha, expressividade e biomecânica pendentes |
| 18 Spore | 17, 34 | Parcial | artigos/índice primário, conceitos e adaptação; detalhes proprietários não inferidos, patentes/pipeline interno não integralmente investigados |
| 19 Bibliotecas | 13, 24, 38 | Parcial | licenças diretas de candidatos centrais; pin de versões, SBOM e comparação real pendentes |
| 20 Arquitetura/stack | 10, 23, 30, 38 | Fundamentado para G0/G1 | TypeScript/WebGLRenderer, adapter WebGPU/TSL; validar antes de consolidar aplicação |
| 21 Determinismo | 10, 23, 28, 36, 37 | Parcialmente validado | streams e geometria repetida; DAG, migrações e JS cross-runtime pendentes |
| 22 Interface/UX | 11, 23, 27, 37, 38 | Fundamentado | schema inspector e preview incremental; UX da aplicação não implementada |
| 23 Export game-ready | 11, 23, 36, 38 | Parcialmente validado | GLB real e round-trip de geometria; validator oficial, dois runtimes, bake e animação externa pendentes |
| 24 QA | 12, 19, 22, 23, 28, 35, 36 | Parcialmente validado | testes de malha, 100 frames, bind, IK, microbenchmark; CCD, corpus de seeds, memória, QA visual pendentes |
| 25 Expansões | 14, 26, 32, 34, 38 | Fundamentado | grafo e capabilities; construir locomoções específicas depois |
| 26 PoCs | 14, 28, 36 | Parcial | todos os 14 escopos exercitados em partes; nenhum aprovado integralmente |
| 27 Documentação | todos, README | Fundamentado | capítulos MD, HTML autocontido, diagramas, resultados e arquivos; corpus histórico integral pendente |
| 28 Código | 10, 23, 30, 37, 38 | Fundamentado | composição, dados separados, funções puras e nomes explícitos; lint no futuro produto |
| 29 Roadmap | 14, 26, 38 | Fundamentado | fatias verticais e gates, export smoke test cedo |
| 30 Iteração | 15, 29, 39 | Fundamentado | V0.3–V1.0 registradas, lacunas explícitas |
| 31 Instruções finais | 00, 38, 39 | Fundamentado | sem implementação definitiva, sem Blender obrigatório, sem alegar aprovação artística |

## Registro de versões e saídas

| Ciclo | Resultado desta edição | Próxima ação |
|---|---|---|
| V0.3 | Inventário e leitura central do CharsCraft; plano de portabilidade | fixar commit, auditoria completa, testes reais |
| V0.4 | orçamento de Vagrant Story atribuído à entrevista, links de galerias e perfis de arte | corpus integral, medições legais de assets, avaliação humana |
| V0.5 | topologia semântica, blueprint, 8 variantes, união implícita | ponte low poly, UV e rig contínuo |
| V0.6 | atlas original, GLSL/WGSL e laboratório de compilação | contexto real de GPU, validação visual |
| V0.7 | especificação de rig/biomecânica; FABRIK, avaliação CPU de clipes | contacts, constraints e correções |
| V0.8 | fitting, clearance, XPBD e detecção; falha real registrada | solucionar clipping, não esconder roupas |
| V0.9 | GLB, 100 frames, microbenchmark CPU, matriz 14 PoCs | Khronos validator, engine round-trip, QA de produção |
| V0.10 | 16 complementos com requisitos e critérios | implementar conforme prioridade após fatias centrais |
| V1.0 | ADRs, roadmap, handoff, artefatos e matriz consolidada | G0/G1; manter os gates abertos explicitamente |

## Critério de encerramento

A edição é entregue com cobertura documental de todos os tópicos e complementos. **Não se pode declarar encerramento integral da investigação experimental**: ainda faltam auditoria integral do CharsCraft, corpus completo de jogos com métricas originais, shader compilado/renderizado, validação independente do GLB em runtimes, continuidade geométrica de produção, eliminação de clipping, locomoção e aceitação artística. São tarefas concretas, com dependências e critérios nos capítulos anteriores. Não foi possível validar cada algoritmo de cada família, nem seria correto usar o volume do texto como medida de validação. A edição está pronta para orientar G0/G1 e revisão por agentes de implementação, com as lacunas identificadas.
