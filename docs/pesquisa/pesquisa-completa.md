# Gerador procedural de personagens 3D retrô — pesquisa inicial

# Mapa da pesquisa e síntese executiva

**Revisão inicial — 30/11/2026.** Pesquisa documental e inspeção estática, sem executar CharsCraft ou implementar a aplicação. O documento de requisitos original acompanha o pacote, preservando o escopo completo. As metas numéricas abaixo são propostas de engenharia, não medições históricas ou benchmarks.

A recomendação provisória é um núcleo TypeScript independente do renderer, Three.js para o primeiro viewport, topologia paramétrica por família e um grafo anatômico com conexões tipadas. O produto gera os vértices por código; não depende de Blender, biblioteca de meshes prontos ou IA de imagens. Campos implícitos são instrumentos de união, fitting e diagnóstico, não a única fonte de geometria.

**Ordem de investigação:** (1) contratos anatômicos e CharsCraft; (2) pipeline PS1 e arte; (3) topologia e UV; (4) roupa, cabelo e encaixes; (5) esqueleto e locomoção; (6) exportação e qualidade; (7) experimentos e decisões. O gate crítico é uma silhueta convincente sem qualquer efeito retrô ativado, seguida de um humanoide animado e um corpo com quatro braços sem hardcoding de slots.

![Arquitetura conceitual](../architecture.svg)

### Classificação de evidências
- **V**: fonte externa localizada ou código diretamente inspecionado; não significa execução independente.
- **P**: proposta de engenharia para o projeto, sujeita a revisão.
- **H**: hipótese ou inferência, exige experimento.
- **E**: experimento executado nesta pesquisa. Nenhuma prova de conceito gráfica executada neste ciclo.

Complexidade e custo nas tabelas são estimativas qualitativas; não foram medidos. Artigos fundamentam os princípios, não garantem a adequação da aplicação. Licenças precisam ser verificadas para cada revisão incorporada. Não redistribuímos capturas comerciais; links direcionam às fontes.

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

![Blueprint anatômico](../anatomy.svg)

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

# Cobertura, lacunas e decisões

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

