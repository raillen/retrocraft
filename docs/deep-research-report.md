# Pesquisa técnica aprofundada — gerador procedural e modular de personagens e criaturas 3D com estética PlayStation 1

## Escopo, método e entregáveis

A pesquisa foi estruturada segundo a especificação normativa anexada, incluindo auditoria do CharsCraft, hardware e direção visual do PlayStation 1, perfis PC 1995–2005, anatomia procedural, body plans, grafos morfológicos, geração geométrica, cabeças, face, cabelo, vestuário, acessórios, texturas, shaders, rigging, animação, Spore, bibliotecas, arquitetura, determinismo, interface, exportação, QA, expansão futura, 14 provas de conceito, roadmap, catálogo de parâmetros, decisões e matriz de cobertura. fileciteturn0file0

O resultado principal não é uma implementação do produto. É uma especificação técnica de pré-implementação, com separação explícita entre **[V] fato verificado**, **[I] inferência**, **[R] recomendação**, **[H] hipótese** e **[E] experimento não executado**. Não foram atribuídos resultados a provas de conceito que não ocorreram, nem foram inventados tempos de geração, FPS, limites de memória do futuro aplicativo ou taxas de sucesso. A documentação também evita transformar “autenticidade PS1” em uma pontuação percentual arbitrária.

Foram produzidos 37 documentos Markdown, diagramas Mermaid, schemas JSON, exemplos de perfis, site documental em light mode e manifesto SHA-256. O pacote completo está em [research_ps1_procedural.zip](sandbox:/mnt/data/research_ps1_procedural.zip); o índice navegável está em [website/index.html](sandbox:/mnt/data/research_ps1_procedural/research/website/index.html); e o ponto de entrada Markdown está em [research/README.md](sandbox:/mnt/data/research_ps1_procedural/research/README.md). O registro explícito de lacunas está em [35-research-coverage.md](sandbox:/mnt/data/research_ps1_procedural/research/35-research-coverage.md), e a bibliografia consolidada em [34-bibliography.md](sandbox:/mnt/data/research_ps1_procedural/research/34-bibliography.md).

## Auditoria efetiva do CharsCraft

A leitura do repositório mostra que o CharsCraft já possui várias fundações que valem ser preservadas conceitualmente. O README da branch `main` consultada descreve geração procedural sem modelos 3D externos obrigatórios, seed determinística, streams independentes de aleatoriedade, cabelo, texturas/shaders, uma malha corporal contínua, rig, animações e exportadores; o stack declarado inclui TypeScript, React, Three.js, Vite e infraestrutura de testes. A interface do GitHub indicava 30 commits no momento da auditoria. citeturn217121view0

O PRNG merece reaproveitamento: `src/core/prng.ts` usa FNV-1a de 32 bits para derivação de estado e Mulberry32 para a sequência pseudoaleatória. citeturn389802view0 A recomendação é manter a propriedade de determinismo, mas trocar “streams apenas por módulo” por uma derivação hierárquica e versionada, por exemplo `hash(rootSeed, generatorVersion, bodyPlanId, nodeId, subsystem, subsystemVersion)`. Isso evita que adicionar uma nova antena ou manga altere incidentalmente olhos, cabelo ou textura.

A limitação estrutural mais importante está em `CharacterConfig`: o schema atual organiza o personagem em campos fixos como `body`, `head`, `face`, `eyes`, `hair`, `top`, `bottom`, `footwear`, `accessories`, `materials`, `shader` e `rig`. citeturn389802view2 Esse formato é adequado como **preset humanoide legado**, mas não como modelo de domínio para três cabeças, cinco braços, membros assimétricos ou um corpo serpentino. A recomendação é criar um adaptador `LegacyCharacterConfig -> CharacterRecipe/MorphologyGraph`, em vez de ampliar indefinidamente essa estrutura.

O mesmo padrão aparece no rig. `rigSystem.ts` trabalha com um rig explicitamente humanoide e cadeias fixas de quadris, coluna e membros esquerdo/direito. citeturn389802view3 Isso não invalida o código: avaliadores de pose, geração de clips e convenções de exportação podem continuar como backend do body plan bípede. O que deve ser substituído é a premissa de que o esqueleto precede a anatomia. No novo sistema, o `RigGraph` deve ser derivado do grafo anatômico.

Já `createLoftGeometry()` é um ativo técnico forte. A função aceita anéis de loft, número de segmentos radiais, subdivisões axiais, smoothing de perfil, tratamento da seam UV e hard rings. citeturn862457view1 Generalizado para frames ao longo de curvas, esse mecanismo serve a braços, pernas, pescoços, caudas, tentáculos, chifres e partes de tronco.

O sistema de roupa mostra simultaneamente uma boa ideia e o problema do modelo humanoide atual. `coverage.ts` representa cobertura corporal e já possui operações conservadoras para mangas, pernas, torso e calçados, mas suas regiões são `torso`, `pelvis`, `upperArm`, `forearm`, `hand`, `thigh`, `shin`, `foot`, com `left/right/both`; `computeGarmentCoverage()` depende dos slots `top/bottom/footwear`. citeturn862457view2 A ideia de **coverage** deve sobreviver, enquanto o vocabulário deve virar algo como `SurfaceRegionId` pertencente a qualquer nó anatômico.

O próprio plano de conformação do CharsCraft já aponta em uma direção muito compatível com o novo produto: `PLANO_CONFORM_ROUPAS.md` documenta um corpo representado por SDFs analíticos combinados com smooth-min, projeção iterativa dos vértices da roupa para a isossuperfície, offset de espessura e relaxação preservando bordas; o documento também registra que a confirmação visual estava pendente por uma limitação de recursos da máquina usada naquele teste. citeturn862457view3 Isso deve ser reaproveitado como **conformação de build**, alimentada por volumes derivados do MorphologyGraph, e não como cloth simulation permanente.

A matriz consolidada é:

| Sistema | Estado observado | Reaproveitamento | Alteração estrutural recomendada |
|---|---|---:|---|
| PRNG | determinístico, FNV-1a + Mulberry32 | alto | sub-seeds hierárquicos e versionados |
| `CharacterConfig` | slots humanoides fixos | baixo como core | manter somente como preset/importador legado |
| Catálogos/schemas | tipados e data-driven | alto | tornar registries orientados a capability |
| Lofts | geração por rings com smoothing/seams | alto | generalizar para sweeps e junctions |
| Landmarks | já usados em anatomia/facial | alto | torná-los locais ao nó/superfície |
| Coverage | boa abstração, regiões humanoides | alto conceitual | `SurfaceRegionId` arbitrário |
| Conform de roupa | SDF + offset/relaxação planejados | alto | SDF composto por anatomia variável |
| Hair | sistema existente | médio/alto | scalp surface + exclusion volumes + sockets |
| Rig | humanoide fixo | médio como backend | novo `RigGraph` morfologia-dirigido |
| Textura/shader | modular e já possui controles retro | alto | separar PS1 autêntico de estilizações |
| Exportadores | vários formatos | alto | manifest de profile + baking |
| Testes/regressões | base já existente | alto | fuzz/property tests e QA durante animação |

O `GUIA_DE_MELHORIAS.md` é particularmente útil porque registra limitações de topologia, skinning, face, cabelo, materiais e quantidade de meshes, mas o próprio documento diferencia observações estáticas de validações executadas. citeturn517527view2 Portanto, problemas como clipping ou cabelos atravessando superfícies foram tratados nesta pesquisa como **classes de falha a validar**, não como defeitos atuais universalmente reproduzidos.

Uma lacuna forense permanece: o acesso disponível não expôs com segurança o **SHA do HEAD** da branch auditada e o clone local falhou por restrição de rede do ambiente. Não inventei o hash. A auditoria está ancorada em `main`, data de leitura, arquivo, função e linhas expostas pelo GitHub. Uma continuação deve começar por `git rev-parse HEAD`, congelar o lockfile e calcular hashes dos arquivos antes de executar qualquer benchmark.

## PlayStation 1 real, modelagem histórica e perfis gráficos

O aspecto visual do PS1 nasce de uma cadeia de limitações reais, não de um filtro. A documentação de desenvolvimento da Sony descreve GPU com flat shading, Gouraud shading e texture mapping, além de texturas de 4-bit CLUT, 8-bit CLUT e 15-bit direct; a máquina dispõe de 1 MiB de VRAM. citeturn280832search50turn843427search6 O GTE executa transformações, projeção e operações de iluminação usando formatos de ponto fixo, enquanto a GPU rasteriza primitivas já projetadas. A documentação técnica e a engenharia reversa também mostram que não há um Z-buffer convencional: o software organiza primitivas por profundidade usando ordering tables e OTZ calculado a partir do pipeline geométrico. citeturn843427search1turn843427search5

A textura é interpolada afim. A própria documentação Psy-Q afirma que o PlayStation usa affine transformation para texture mapping, e a especificação técnica explica que a GPU interpola atributos linearmente em screen space sem fazer a correção perspectiva das coordenadas de textura. citeturn280832search48turn280832search0 Isso significa que a distorção não deve ser simulada com um “noise wobble” arbitrário de UV. A aproximação correta é tornar as coordenadas variáveis `noperspective` ou reproduzir matematicamente a interpolação afim.

Dithering, quantização, semi-transparência, CLUTs e nearest-neighbor são fenômenos diferentes e devem ser controles distintos. A documentação da GPU registra formatos de textura, bits de dithering e os modos de semi-transparência; análises técnicas do hardware confirmam a ausência de filtragem bilinear tradicional no sampler. citeturn280832search9turn280832search2 Assim, desligar “vertex wobble” não precisa fazer um personagem deixar de ser PS1: ele ainda pode ter topologia, texturas, palette, iluminação e animação historicamente coerentes.

iturn136868image0

Vagrant Story é uma referência especialmente instrutiva para a meta artística porque sua equipe relatou que os personagens tinham cerca de 320–330 polígonos e que expressões faciais trabalhavam em uma área de textura de apenas 32×32 pixels; a mesma entrevista compara esse orçamento com aproximadamente 700 polígonos nos Final Fantasy anteriores. citeturn451355search2 A Square Enix/Sony documentou posteriormente aproximadamente 900 polígonos para o modelo de batalha de Cloud em Final Fantasy VII e aproximadamente 3.000 para um boss como Midgardsormr. citeturn451355search0 Uma entrevista de época de Resident Evil 2 atribui cerca de 450 polígonos a Leon e Claire. citeturn451355search3 Esses dados demonstram por que não existe um único “polycount PS1”.

O mesmo vale para PC. Material técnico de Quake recomenda modelos triangulados de aproximadamente 250–300 polígonos para aquele pipeline específico, enquanto Michael Abrash descreveu cenas com vários modelos de 300–500 polígonos como um desafio importante de desempenho. citeturn451355search6turn451355search8 Isso é muito diferente de engines PC posteriores com animação esquelética e placas aceleradoras. Portanto, “PC 1995–2005” foi dividido em perfis, e não tratado como uma única estética.

As metas propostas — explicitamente **não fatos históricos universais** — são:

| Perfil | Personagem comum | Protagonista | Criatura grande | Textura típica proposta |
|---|---:|---:|---:|---:|
| PS1 autêntico | 250–600 tri | 450–1.000 | 700–2.500 | 32²–128², palette/CLUT simulada |
| PS1 estilizado | 500–1.500 | 800–2.500 | 1.500–5.000 | 64²–256² |
| PS1 horror/fantasia | 350–900 | 600–1.600 | 1.000–3.500 | 64²–128² |
| PC 1995–1999 | 300–2.000 | 800–4.000 | 1.000–6.000 | 64²–256², dependente da engine |
| PC 2000–2005 | 1.500–6.000 | 3.000–12.000 | 3.000–20.000 | 128²–1024² |
| retro aprimorado | 1.500–5.000 | 2.500–8.000 | 4.000–15.000 | 128²–512² |

A implicação artística é que a otimização precisa ser **semântica**: primeiro silhueta, articulações e volumes reconhecíveis; depois olhos/focinho/cabelo; detalhes finos migram para pintura de textura. “Low-poly” não significa cubificar o modelo.

## Morfologia, geometria, roupa e textura

A arquitetura recomendada é um **MorphologyGraph restrito por BodyPlan**. Um grafo totalmente livre dá liberdade máxima, mas torna rigging, roupa e locomoção imprevisíveis; uma árvore humanoide fixa faz o oposto. O compromisso é uma gramática de body plans: `biped`, `multiarm-biped`, `centauroid`, `serpentine`, `arachnid-lower`, `winged-biped`, `rigid-automaton`, cada uma declarando regras estruturais e capabilities. Trabalhos sobre creature grammars mostram que operações de inserção, duplicação, adjacência e simetria podem preservar semântica de partes, o que sustenta essa escolha arquitetural. citeturn884562search1

Um minotauro, por exemplo, não precisa de um “MinotaurGenerator”: ele pode ser um body plan bípede com família de cabeça bovina, pescoço apropriado, pés ungulados/digitígrados e regras de proporção. Já um centauro altera suporte, rig e gait de forma fundamental e merece outro body plan. Essa distinção reduz proliferação de classes sem fingir que todas as criaturas compartilham a mesma topologia.

A geração de malha deve ser híbrida. Generalized cylinders, sweeps e lofts dão controle ótimo sobre loops de membros; templates paramétricos são melhores para cabeças, mãos e pés; revoluções/sweeps funcionam bem para chifres, bicos e tentáculos; SDF/CSG é excelente para fitting, colisão, peças rígidas e prototipagem, mas um meshing implícito universal sacrifica UVs e loops de deformação. QEM deve entrar como simplificador/LOD, preservando seams, landmarks e joints; o algoritmo de Garland e Heckbert é a referência clássica para simplificação por quadric error metrics. citeturn687894search0

Para as cabeças, não recomendo deformar uma única esfera humanoide até virar bovino, felino ou insetoide. Devem existir **famílias topológicas**. Humana/élfica/orc podem compartilhar parte da estrutura; bovina/caprina precisa de muzzle e campos de chifres; canina/felina desloca órbitas e focinho; aviária exige bico; insetoide/aracnídea exige outra organização de placas e sensores. Olho extra, chifre, piercing ou decal entra como `SurfaceAttachment` se não alterar a estrutura principal; mandíbula adicional, crânio aberto ou placa óssea que modifica a silhueta entra como `TopologyModifier`.

Para cabelos, pelos e penas, o perfil PS1 favorece massas geométricas trianguladas, cascas, cards com alpha test e detalhes pintados. O gerador deve usar uma `ScalpRegion`, curvas-guia e frames locais, com volumes de exclusão para rosto, orelhas, chifres e chapéus. Isso transforma “cabelo atravessa a cabeça” em uma condição geometricamente verificável.

Roupas seguem uma regra semelhante: elas devem descrever **intenção de cobertura**, não “malha para corpo humano padrão”. Uma manga é `forEach(manipulator matching upperTorsoSocket)`, portanto uma camisa de quatro braços gera quatro mangas. O conform estático via SDF já esboçado no CharsCraft é uma base adequada; PBD e XPBD são tecnologias comprovadas para restrições e cloth, mas devem ser opcionais quando secondary motion justificar seu custo. citeturn884562search3turn884562search8 Para o MVP, static conform + weight transfer + hidden-surface masking + corrective rules é mais previsível.

A texturização foi projetada como um grafo de camadas determinístico: base, shading pintado, marcas anatômicas, maquiagem, tattoo, dirt, wear, decals e imported layers. O trabalho de texturização procedural do Spore mostra um precedente importante para pintura orientada pelo usuário e proceduralização da superfície. citeturn618289search11 Em perfis PS1, o sistema deve quantizar palette, trabalhar com baixa resolução, nearest-neighbor e dithering configurável, evitando normal maps modernos como requisito da leitura de volume.

## Rigging, animação e lições de Spore

O rig deve ser uma consequência da anatomia. Automatic Rigging and Animation of 3D Characters demonstra adaptação automática de skeleton e attachment de malha; Bounded Biharmonic Weights oferece pesos suaves e localizados; dual-quaternion skinning reduz classes conhecidas de colapso/torção da linear blend skinning. citeturn687894search2turn687894search7turn687894search4 A recomendação, contudo, é mais simples no default: **LBS primeiro**, porque é amplamente exportável e historicamente coerente; DQS e BBW tornam-se backends opcionais para perfis e morfologias que realmente precisem deles.

Cada nó anatômico fornece uma `BoneChainSpec` com eixo, quantidade de joints, limites e graus de liberdade. O `RigGraph` conecta as cadeias. O skinning é gerado por região e distância local/geodésica, reduzido a poucas influências por vértice; roupas recebem pesos por correspondência de superfície/barycentric transfer.

As quatro animações iniciais não devem ser quatro clips aplicados indiscriminadamente. Cada anatomia possui `MotionCapabilities`. Um bípede pode oferecer idle/walk/run/jump; uma criatura sem pernas não expõe `walk`; uma estrutura aracnídea escolhe gait multipodal; digitígrados usam cadeia hip–knee–hock–toe. A forma básica pode ser expressa por fases `φ_i` por membro, foot locking durante stance e resolução por FABRIK/CCD. A amostragem retro, por exemplo 8–15 poses/s com sample-and-hold, é um **perfil de apresentação**, não um defeito obrigatório do sistema.

O caso Spore fornece evidência especialmente forte para essa separação. O paper SIGGRAPH 2008 de Hecker e colaboradores descreve retargeting em tempo real para morfologias altamente variadas criadas pelo usuário, com movimentos expressos por objetivos mais independentes da forma e solucionados sobre a morfologia efetiva. citeturn618289search0turn618289search1 Isso valida a direção “intenção de movimento → goals → solver”, mas não justifica alegar detalhes internos do Creature Creator que não foram publicados.

A conclusão arquitetural não é “copiar Spore”, e sim usar a mesma decomposição de problema: **morfologia semântica → superfície → rig → objetivos de movimento → solver**. O conteúdo que não está documentado publicamente foi marcado como lacuna, não reconstruído por especulação.

## Stack, determinismo, exportação e validação

Three.js + TypeScript permanece a opção de menor risco para o MVP porque o CharsCraft já opera nessa stack, mas a recomendação é que o **núcleo procedural não importe Three.js**. O core deve produzir buffers, grafos, schemas e artefatos neutros; um adapter converte isso para `BufferGeometry`, `SkinnedMesh` e materiais. A própria documentação do Three.js fornece `GLTFExporter`, e o renderer moderno mantém caminhos WebGL/WebGPU, o que permite evolução sem comprometer o domínio. citeturn181763search3turn181763search4

Bibliotecas avaliadas incluem xatlas para atlas UV, meshoptimizer para simplificação/otimização/compressão, libigl para geometry processing e Manifold para operações robustas sobre malhas. xatlas e meshoptimizer usam MIT; libigl é predominantemente MPL-2.0 e requer auditoria das dependências/opcionais; Manifold mantém licença permissiva Apache-2.0. citeturn718408search1turn718408search4turn718408search5turn718408search9 MakeHuman e MPFB são valiosos como referências algorítmicas, mas seus regimes AGPL/GPL e dependência do ecossistema Blender exigem cuidado para integração direta. citeturn634999search5turn634999search1 UMA é uma referência útil de recipes/avatar modular com licença MIT, embora seja Unity-specific. citeturn634999search10

O determinismo deve ser acompanhado por um **DAG de invalidação**. Cada stage declara inputs, outputs, versão e `cacheKey`; alterar `eyeColor` só invalida textura/atlas/material, enquanto `armCount` invalida morphology, geometry, sockets, rig, garments, gait e QA. Isso impede reconstruções globais e elimina a dependência de um único `dirty=true`.

Para exportação, GLB/glTF deve ser primário. A especificação glTF suporta meshes, skins, joints, animações e morph targets, mas não oferece uma forma universal de transportar qualquer shader retro arbitrário; extensões existem, porém exigem suporte do consumidor. citeturn181763search0turn181763search1 Portanto o pacote game-ready recomendado contém GLB, PNGs/atlas, recipe procedural, manifest de profile e, quando necessário, shader packs específicos por engine. Painted shading, palette e parte da estética devem ser baked para que o personagem não dependa exclusivamente do viewport do gerador.

A validação precisa ocorrer também em movimento. O pipeline proposto verifica NaN/Inf, degenerados, manifoldness, boundaries inesperadas, UVs, pesos, bone references, componentes flutuantes, colisões, penetrações roupa-corpo, foot sliding e deformações em contact/mid-stance/toe-off/apex. Fuzz/property tests geram combinações normais, limites e casos adversariais, sempre salvando `seed + recipe + generatorVersion`. A validação artística permanece parcialmente humana porque silhueta, leitura a distância, coerência PS1 e qualidade das articulações não podem ser reduzidas honestamente a um único score.

## Roadmap, provas de conceito e lacunas restantes

A ordem recomendada muda o roadmap de uma sequência de features para um grafo de dependências: primeiro `CharacterRecipe`, schemas, PRNG hierárquico, contratos de malha e perfis retro; em seguida MorphologyGraph/BodyPlan e geometria humanoide; depois famílias de cabeça e texturas; rig/skin e locomotion; garments/accessories; export + QA; só então body plans híbridos mais difíceis. A documentação completa está em [31-implementation-roadmap.md](sandbox:/mnt/data/research_ps1_procedural/research/31-implementation-roadmap.md), e as decisões arquiteturais em [33-technical-decisions.md](sandbox:/mnt/data/research_ps1_procedural/research/33-technical-decisions.md).

O MVP recomendado contém humanoide, chibi e bighead; cabeça humana e bovina; duas e quatro cadeias de braços; cabelo básico; roupa principal adaptativa; sockets/acessório; texture stack; perfis PS1 autêntico e estilizado; LBS; idle/walk/run/jump para bipeds; GLB + recipe; e QA geométrica/temporal. Centauros, lower-body aracnídeo, serpentino, cloth XPBD e outras classes de vida permanecem expansões após o contrato do grafo provar-se estável.

As 14 provas de conceito especificadas foram transformadas em hipóteses testáveis, dependências e critérios de sucesso em [30-proofs-of-concept.md](sandbox:/mnt/data/research_ps1_procedural/research/30-proofs-of-concept.md). **Nenhuma foi marcada como executada**. Isso é intencional: a próxima evidência válida deve vir de código e medição, não de previsão.

As principais lacunas registradas são: SHA exato e execução local do snapshot do CharsCraft; estudo jogo-a-jogo mais forense para todos os títulos da longa lista de referência; aprofundamento específico de Unreal/Half-Life/Deus Ex/Morrowind e outros perfis PC; calibração real de thresholds de QA; teste de equivalência visual entre shader moderno e raster PS1; benchmark de loft/template/SDF/booleans/UV; e execução das PoCs com corpus de seeds. Essas áreas estão explicitamente classificadas como `pesquisa parcial`, `requer prova de conceito` ou `não validado experimentalmente`, em vez de receber porcentagens de conclusão.

O conjunto completo para continuidade por desenvolvedores ou agentes de IA está no [arquivo ZIP da pesquisa](sandbox:/mnt/data/research_ps1_procedural.zip), enquanto o [site HTML navegável](sandbox:/mnt/data/research_ps1_procedural/research/website/index.html) permite consultar e baixar os Markdown individualmente.