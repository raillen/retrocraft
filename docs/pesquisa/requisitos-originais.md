# Pesquisa técnica aprofundada: gerador procedural e modular de personagens 3D com estética PlayStation 1

## 1. Papel e objetivo

Atue como um pesquisador sênior especializado em:

- Computação gráfica 3D.
- Geração procedural de geometrias.
- Modelagem poligonal.
- Technical art.
- Anatomia procedural.
- Rigging e animação procedural.
- Desenvolvimento de shaders.
- Renderização retrô.
- Arquitetura de software para ferramentas de criação de assets.
- Desenvolvimento de jogos e engines gráficas.

Sua missão é conduzir uma pesquisa técnica, científica, artística e tecnológica extremamente aprofundada para fundamentar o desenvolvimento de um gerador procedural e modular de personagens 3D, com foco principal na estética visual dos jogos de PlayStation 1 e, secundariamente, dos jogos de computador produzidos entre 1995 e 2005.

O resultado desta pesquisa será utilizado como documentação de referência e contexto técnico para agentes de inteligência artificial responsáveis pela implementação futura do projeto.

Nesta etapa, não desenvolva a aplicação definitiva. Priorize a pesquisa, a experimentação conceitual, a comparação de alternativas, a identificação de algoritmos e a elaboração de uma especificação técnica implementável. Pequenas provas de conceito isoladas são permitidas quando ajudarem a validar uma hipótese.

Não se limite aos requisitos apresentados neste documento. Investigue possibilidades complementares que possam aumentar a qualidade visual, a flexibilidade, a modularidade e a robustez do projeto.

---

## 2. Visão geral do produto

O objetivo é desenvolver uma ferramenta capaz de gerar personagens e criaturas tridimensionais proceduralmente, permitindo que o usuário controle individualmente sua anatomia, proporções, aparência, vestuário, materiais, texturas, acessórios, estrutura óssea e animações.

A ferramenta deverá combinar conceitos presentes em:

- Editores de personagens de RPGs.
- Criadores de criaturas como o de Spore.
- Ferramentas de modelagem paramétrica.
- Sistemas de personagens modulares.
- Geradores procedurais de assets para jogos.
- Editores de modelos low poly.
- Pipelines clássicos de produção de personagens 3D.

Não quero um sistema que simplesmente combine modelos tridimensionais previamente confeccionados.

A prioridade é que as geometrias sejam construídas matematicamente por código, com parâmetros editáveis, regras anatômicas, mecanismos de adaptação e geração determinística.

Modelos externos poderão ser suportados como recurso complementar, mas não deverão ser uma dependência obrigatória para a geração dos personagens.

---

## 3. Metodologia obrigatória da pesquisa

Realize buscas aprofundadas na internet, utilizando preferencialmente termos técnicos em inglês, sem limitar a investigação a resultados populares ou superficiais.

Explore:

- Artigos científicos.
- Publicações acadêmicas.
- Dissertações e teses.
- Documentações oficiais.
- Trabalhos apresentados na SIGGRAPH e GDC.
- Repositórios do GitHub.
- Projetos open source.
- Implementações experimentais.
- Documentações de engines.
- Documentações técnicas de consoles antigos.
- Código-fonte de jogos e engines disponibilizado legalmente.
- Estudos de engenharia reversa.
- Post-mortems de desenvolvimento.
- Fóruns técnicos especializados.
- Tutoriais avançados de computação gráfica.
- Vídeos técnicos e apresentações de desenvolvedores.

Para cada técnica relevante encontrada, documente:

1. Nome da técnica.
2. Problema que ela resolve.
3. Princípio matemático ou computacional.
4. Algoritmo utilizado.
5. Aplicabilidade ao nosso projeto.
6. Complexidade de implementação.
7. Custo computacional.
8. Vantagens e desvantagens.
9. Limitações conhecidas.
10. Alternativas disponíveis.
11. Pseudocódigo ou exemplo de implementação, quando possível.
12. Links diretos para as fontes.
13. Licença, quando houver código reutilizável.
14. Nível de confiança nas informações encontradas.

Não invente artigos, links, bibliotecas, funcionalidades, benchmarks ou informações históricas.

Diferencie claramente:

- Informações verificadas nas fontes.
- Hipóteses técnicas.
- Inferências baseadas na pesquisa.
- Recomendações próprias.
- Técnicas que precisam de experimentação prática.

Quando encontrar uma referência importante, procure também as fontes citadas por ela. Expanda a pesquisa de maneira iterativa.

Não considere a pesquisa concluída apenas porque encontrou uma solução para cada problema. Compare alternativas e investigue suas limitações.

---

## 4. Análise do projeto CharsCraft

Utilize como uma das referências técnicas o projeto que desenvolvi anteriormente:

https://github.com/raillen/charscraft

O CharsCraft é um gerador de personagens procedurais desenvolvido com TypeScript e Three.js.

Embora sua direção artística seja diferente da pretendida neste novo projeto, existem sistemas que podem fornecer uma base conceitual ou tecnológica.

Analise efetivamente o código-fonte, não apenas o README.

Investigue especialmente:

- Arquitetura geral.
- Estrutura dos módulos.
- CharacterConfig e schemas de configuração.
- Geração determinística por seed.
- Streams independentes de números pseudoaleatórios.
- Catálogo de componentes.
- Builders de personagens.
- Geração de geometrias.
- Lofts e construção de superfícies corporais.
- Métricas anatômicas.
- Landmarks corporais e faciais.
- Geração de cabelos.
- Fitting e cobertura de roupas.
- Posicionamento de acessórios.
- Skinning e cálculo de pesos.
- Rigging.
- Animações procedurais.
- Shaders.
- Geração de texturas.
- Exportadores.
- Testes automatizados e regressões visuais.

Dê atenção especial aos seguintes diretórios e arquivos, verificando sua existência e estado atual:

- `src/core/`
- `src/types/`
- `src/engine/anatomy/`
- `src/engine/builders/`
- `src/engine/geometry/`
- `src/engine/garments/`
- `src/engine/hair/`
- `src/engine/shaders/`
- `src/engine/textures/`
- `src/engine/characterBuilder.ts`
- `src/engine/rigSystem.ts`
- `src/engine/exporters.ts`
- `docs/GUIA_DE_MELHORIAS.md`
- `docs/PLANO_CONFORM_ROUPAS.md`
- `docs/BACKLOG.md`

Identifique quais sistemas podem ser reaproveitados, adaptados, reestruturados ou completamente substituídos.

Não presuma que a existência de uma funcionalidade no CharsCraft significa que ela esteja correta ou suficientemente madura.

Investigue especialmente as causas e possíveis soluções para problemas como:

- Geometrias desconectadas.
- Elementos flutuantes.
- Interseções indevidas.
- Cabelos atravessando a cabeça.
- Acessórios incompatíveis com cabelos.
- Roupas atravessadas por membros durante animações.
- Deformações inadequadas nas articulações.
- Problemas de proporção.
- Dependência excessiva de uma anatomia humanoide fixa.

Apresente uma matriz de reaproveitamento contendo:

| Sistema | Implementação atual | Limitações | Potencial de reaproveitamento | Alterações necessárias | Recomendação |
|---|---|---|---|---|---|

Cite os caminhos dos arquivos e, sempre que possível, as funções e linhas de código que sustentam suas conclusões.

Não modifique o repositório original nesta etapa.

---

## 5. Pesquisa histórica e técnica da estética PlayStation 1

Esta é uma das áreas mais importantes do projeto.

Não quero simplesmente personagens low poly modernos com filtros pixelizados, materiais coloridos ou efeitos de distorção.

Quero compreender e reproduzir as características que realmente definem a estética dos personagens tridimensionais daquela época.

Pesquise profundamente:

### 5.1. Hardware e pipeline gráfico

- Arquitetura gráfica do PlayStation 1.
- Geometry Transformation Engine (GTE).
- Funcionamento da GPU.
- Precisão numérica e matemática de ponto fixo.
- Transformação e projeção de vértices.
- Limitações de memória.
- VRAM.
- Formatos de textura.
- CLUT e texturas indexadas.
- Rasterização de polígonos.
- Ausência de um Z-buffer convencional.
- Ordering tables e ordenação de primitivas.
- Interpolação de atributos.
- Mapeamento afim de texturas.
- Dithering.
- Quantização de cores.
- Iluminação por vértice.
- Flat shading.
- Gouraud shading.
- Transparências e blending.
- Resoluções utilizadas pelos jogos.
- Limitações práticas de geometria e texturas.

Diferencie as características reais do hardware das convenções estéticas criadas posteriormente por jogos independentes inspirados no PS1.

Não atribua ao console efeitos que não faziam parte de seu funcionamento original.

### 5.2. Modelagem dos personagens

Investigue como os artistas construíam personagens considerando as limitações da época:

- Quantidade de triângulos.
- Distribuição estratégica de polígonos.
- Construção de silhuetas.
- Topologia facial.
- Representação de mãos e dedos.
- Representação dos cabelos.
- Construção de articulações.
- Modelagem de roupas.
- Geometrias segmentadas e contínuas.
- Olhos representados por texturas.
- Detalhes anatômicos pintados.
- Sombras e volumes incorporados às texturas.
- Uso de superfícies transparentes.
- Otimização da malha para animação.

Pesquise maneiras de reproduzir essas características proceduralmente.

Não confunda baixa contagem poligonal com personagens necessariamente quadrados, cúbicos ou voxelizados.

A silhueta deve continuar orgânica, reconhecível e artisticamente coerente.

### 5.3. Referências de jogos

Estude personagens, criaturas, texturas, animações e técnicas gráficas de jogos como:

- Resident Evil 1, 2 e 3.
- Dino Crisis 1 e 2.
- Silent Hill.
- Metal Gear Solid.
- Vagrant Story.
- Final Fantasy VII, VIII e IX.
- Tekken 3.
- Soul Blade.
- Parasite Eve.
- Tomb Raider.
- Nightmare Creatures.
- Medievil.
- Legacy of Kain: Soul Reaver.
- Castlevania: Symphony of the Night, especificamente seus elementos tridimensionais.
- Quake.
- Quake II.
- Quake III Arena.
- Half-Life.
- Unreal.
- Unreal Tournament.
- Thief.
- System Shock 2.
- Deus Ex.
- Max Payne.
- The Elder Scrolls III: Morrowind.
- Gothic.
- Warcraft III.
- Dungeon Siege.
- American McGee's Alice.

Expanda a lista com outras referências relevantes.

Não trate todos esses jogos como pertencentes ao mesmo estilo gráfico. Separe as diferenças técnicas e artísticas entre plataformas, períodos, engines e direções de arte.

Priorize capturas reais dos jogos originais e materiais técnicos verificáveis, em vez de fan arts, remasterizações e imagens geradas por inteligência artificial.

### 5.4. Perfis gráficos

Investigue a possibilidade de desenvolver perfis gráficos distintos dentro da mesma direção retrô, como:

- PS1 autêntico.
- PS1 estilizado.
- PS1 de terror e fantasia sombria.
- PC 1995–1999.
- PC 2000–2005.
- Retro low poly aprimorado.

Cada perfil deverá possuir regras próprias de geometria, texturização, iluminação, resolução e renderização.

Não devem ser apenas presets que alteram a intensidade de um shader.

Proponha orçamentos de triângulos e texturas para personagens comuns, protagonistas, criaturas pequenas e criaturas grandes, diferenciando dados históricos verificáveis de metas sugeridas para o novo projeto.

---

## 6. Pesquisa sobre arquitetura anatômica procedural

O sistema não pode depender exclusivamente de uma estrutura humanoide fixa.

A primeira etapa do projeto terá foco em humanoides convencionais e modificados, mas a arquitetura deverá permitir futuras expansões para outras formas de vida.

Pesquise soluções baseadas em:

- Grafos anatômicos.
- Body plans.
- Skeleton-driven modeling.
- Procedural morphology.
- Anatomical grammars.
- Shape grammars.
- Graph grammars.
- Sistemas de sockets.
- Attachment points.
- Landmarks anatômicos.
- Hierarquia de componentes.
- Sistemas baseados em restrições.
- Morph targets.
- Parametric meshes.
- Sistemas de simetria.
- Modelagem baseada em curvas.
- Representação de volumes anatômicos.

Investigue como representar um personagem como uma composição de partes anatômicas, em vez de uma classe ou estrutura de dados fixa contendo obrigatoriamente uma cabeça, dois braços e duas pernas.

Cada componente anatômico poderá possuir:

- Identificador.
- Tipo.
- Parâmetros próprios.
- Componente pai.
- Componentes filhos.
- Sockets de conexão.
- Landmarks.
- Geometria.
- Transformação local.
- Cadeia óssea.
- Superfície de referência.
- Regras de simetria.
- Restrições anatômicas.
- Compatibilidade com acessórios.
- Compatibilidade com vestuário.
- Regras de animação.
- Volumes de colisão.
- Regiões de materiais.

Investigue mecanismos para preservar a continuidade da geometria, a coerência visual e o funcionamento do esqueleto quando componentes forem adicionados, removidos, substituídos ou reposicionados.

Compare o uso de grafos livres com estruturas hierárquicas e templates anatômicos parametrizáveis.

Proponha uma estratégia que ofereça liberdade criativa sem tornar a geração de geometrias e animações imprevisível.

---

## 7. Estruturas corporais e parâmetros

Investigue a implementação de diferentes estilos de proporção corporal:

- Humanoide convencional.
- Humanoide realista.
- Chibi.
- Super deformed.
- Bighead.
- Heroico.
- Musculoso.
- Robusto.
- Magro.
- Esguio.
- Atarracado.
- Gigante.
- Anão fantástico.
- Monstruoso.
- Esquelético.
- Bestial.
- Assimétrico.
- Mecânico.
- Cadavérico.

Esses estilos não devem ser implementados apenas por escalas globais aplicadas a uma mesma geometria.

Cada estrutura corporal deverá possuir proporções, silhuetas, parâmetros e regras anatômicas coerentes com sua proposta.

### 7.1. Parâmetros compartilhados

Investigue parâmetros comuns entre diferentes estruturas:

- Altura.
- Largura.
- Profundidade.
- Massa corporal aparente.
- Comprimento dos membros.
- Espessura dos membros.
- Musculatura.
- Distribuição de volume.
- Simetria.
- Postura.
- Proporção entre tronco, membros e cabeça.

### 7.2. Parâmetros específicos

Cada estrutura deverá possuir seu próprio schema de parâmetros, incluindo:

- Parâmetros exclusivos.
- Valores padrão.
- Limites individuais.
- Dependências.
- Restrições.
- Unidades.
- Regras de visibilidade na interface.
- Interações com outros parâmetros.
- Estratégias de randomização.
- Regras de reconstrução geométrica.

Investigue como compartilhar parâmetros semanticamente equivalentes entre estruturas diferentes sem obrigar todas a possuir os mesmos controles.

Documente também como preservar parâmetros compatíveis quando o usuário alternar entre estilos corporais.

---

## 8. Anatomias alternativas e criaturas híbridas

O sistema deverá permitir a criação de humanoides que possuam características anatômicas não convencionais.

Investigue a viabilidade de:

- Um, dois, três, quatro ou mais braços.
- Uma, duas, três, quatro ou mais pernas.
- Múltiplas cabeças.
- Diferentes quantidades de olhos.
- Braços assimétricos.
- Membros com diferentes comprimentos.
- Mãos com diferentes quantidades de dedos.
- Membros adicionais nas costas.
- Caudas.
- Asas.
- Tentáculos.
- Pinças.
- Garras.
- Cascos.
- Pernas digitígradas.
- Pernas de aracnídeos.
- Estruturas serpenteantes.
- Exoesqueletos.
- Carapaças.
- Membros mecânicos.
- Membros ausentes.
- Componentes orgânicos e inorgânicos combinados.

Use como casos de estudo criaturas como:

- Minotauros.
- Ciclopes.
- Harpias.
- Centauros.
- Sátiros.
- Demônios.
- Goblins.
- Orcs.
- Esqueletos.
- Mortos-vivos.
- Quimeras.
- Driders e híbridos humano-aracnídeos.
- Criaturas aquáticas humanoides.
- Naga e criaturas serpentinas.
- Górgonas.
- Autômatos.
- Insetoides.

Essas criaturas deverão resultar, preferencialmente, da combinação de módulos anatômicos, e não da implementação de um gerador completamente independente para cada espécie.

Investigue quais diferenças anatômicas justificam a criação de um novo body plan e quais podem ser resolvidas por extensões de estruturas existentes.

---

## 9. Geração procedural de geometrias

Pesquise detalhadamente algoritmos e técnicas para construir superfícies orgânicas low poly por código.

Investigue:

- Parametric surfaces.
- Surface of revolution.
- Sweep surfaces.
- Extrusão ao longo de curvas.
- Generalized cylinders.
- Loft surfaces.
- Superquadrics.
- Metaballs.
- Implicit surfaces.
- Signed distance fields.
- Constructive solid geometry.
- Marching cubes.
- Dual contouring.
- Surface nets.
- Mesh stitching.
- Vertex welding.
- Retopologia procedural.
- Simplificação de malhas.
- Quadric error metrics.
- Edge collapse.
- Triangulação.
- Geração de edge loops.
- Topologia orientada à deformação.
- Cálculo de normais.
- Controle de hard edges.
- Geração de UVs.

Compare essas técnicas considerando:

- Qualidade da silhueta.
- Controle sobre a topologia.
- Quantidade de polígonos.
- Facilidade de texturização.
- Facilidade de rigging.
- Compatibilidade com animação.
- Custo computacional.
- Viabilidade de edição em tempo real.
- Capacidade de conectar estruturas anatômicas diferentes.

Não presuma que um único algoritmo seja adequado para todas as partes do personagem.

Uma cabeça humana, um tentáculo, um chifre, uma mão e uma peça de armadura podem exigir estratégias completamente diferentes.

Investigue abordagens híbridas que combinem geração de superfícies, templates topológicos paramétricos e operações locais de união.

Apresente propostas de algoritmos específicos para cada região anatômica relevante.

---

## 10. Cabeças e anatomia facial modular

O sistema de cabeças deverá ser independente do estilo corporal.

Investigue a criação procedural de diferentes famílias de cabeças:

- Humana.
- Élfica.
- Orc.
- Goblin.
- Esquelética.
- Bovina.
- Caprina.
- Canina.
- Felina.
- Aviária.
- Reptiliana.
- Anfíbia.
- Pisciforme.
- Insetoide.
- Aracnídea.
- Alienígena.
- Demoníaca.
- Mecânica.
- Sem rosto.
- Monstruosa e assimétrica.

Cada família deverá possuir topologia e parâmetros coerentes com suas características anatômicas.

### 10.1. Componentes faciais

Pesquise sistemas procedurais para:

- Olhos.
- Órbitas.
- Pálpebras.
- Íris e pupilas.
- Sobrancelhas.
- Cílios.
- Nariz.
- Focinho.
- Bico.
- Boca.
- Lábios.
- Mandíbula.
- Dentes.
- Presas.
- Língua.
- Orelhas.
- Maçãs do rosto.
- Testa.
- Queixo.
- Cristas.
- Chifres.
- Antenas.
- Mandíbulas de insetos.
- Barbatanas.

Os componentes deverão ser capazes de se adaptar ao formato da cabeça.

Pesquise a utilização de texturas 2D em substituição parcial à geometria, especialmente para olhos, bocas e detalhes faciais, respeitando a estética retrô.

### 10.2. Modificações anatômicas

Investigue recursos adicionais:

- Olho na testa.
- Olhos distribuídos pela cabeça.
- Olhos assimétricos.
- Chifres ramificados.
- Chifres quebrados.
- Presas externas.
- Múltiplas mandíbulas.
- Rachaduras cranianas.
- Crânio parcialmente aberto.
- Cérebro exposto como elemento de fantasia ou terror.
- Placas ósseas.
- Espinhos.
- Máscaras orgânicas.
- Mutações faciais.
- Componentes mecânicos.
- Próteses.

Diferencie acessórios anexados à superfície de modificações que exigem alterações na topologia da própria cabeça.

---

## 11. Cabelos, pelos, penas e superfícies orgânicas

Pesquise como os jogos retrô representavam cabelos e outras estruturas orgânicas complexas com poucos polígonos.

Investigue:

- Hair cards.
- Alpha masks.
- Cascas capilares.
- Mechas geométricas.
- Cabelos pintados diretamente na cabeça.
- Modelagem por curvas.
- Extrusão de mechas.
- Geração procedural de cachos.
- Tranças.
- Coques.
- Rabos de cavalo.
- Barbas.
- Bigodes.
- Pelagem.
- Jubas.
- Penas.
- Escamas.
- Espinhos.
- Cristas.

Pesquise como adaptar essas estruturas ao formato real da superfície craniana.

Investigue técnicas para evitar:

- Falhas na cobertura do couro cabeludo.
- Mechas flutuantes.
- Interseções indevidas.
- Cabelos atravessando o rosto.
- Conflitos entre cabelos e chapéus.
- Conflitos com chifres, orelhas e outros componentes anatômicos.

Compare soluções baseadas em raycasting, projeção sobre superfícies, campos de distância, volumes de exclusão e deformações procedurais.

---

## 12. Roupas e vestuário procedural

As roupas não deverão ser apenas geometrias independentes colocadas sobre o corpo.

Elas precisam respeitar a anatomia, as proporções, as deformações e a quantidade de membros do personagem.

Pesquise:

- Procedural garment generation.
- Mesh conforming.
- Surface offset.
- Shrinkwrapping.
- Cage deformation.
- Barycentric mapping.
- Skin weight transfer.
- Cloth simulation.
- Position-based dynamics.
- Extended position-based dynamics.
- Secondary motion.
- Collision proxies.
- Body masking.
- Hidden surface removal.
- Pattern-based garment construction.

Considere categorias como:

- Camisetas.
- Camisas.
- Calças.
- Shorts.
- Saias.
- Vestidos.
- Casacos.
- Capas.
- Túnicas.
- Mantos.
- Roupas medievais.
- Roupas modernas.
- Roupas militares.
- Uniformes.
- Armaduras.
- Luvas.
- Botas.
- Sandálias.
- Sapatos.
- Vestuário fantástico.

Investigue também como gerar roupas para anatomias alternativas:

- Camisas com quatro mangas.
- Capas adaptadas a asas.
- Calças para múltiplos membros inferiores.
- Armaduras para torsos não humanos.
- Botas para patas ou cascos.
- Capacetes compatíveis com cabeças monstruosas.
- Roupas com aberturas para caudas.
- Vestuário para estruturas serpentinas.

Proponha um sistema de compatibilidade, adaptação e fallback para quando uma peça não puder ser utilizada em determinada anatomia.

Investigue como evitar que roupas sejam atravessadas pelos membros durante idle, caminhada, corrida e salto.

Considere soluções leves, coerentes com a estética low poly, antes de recomendar simulações físicas complexas.

---

## 13. Acessórios e sistema de encaixes

Investigue uma arquitetura baseada em sockets semânticos, landmarks e superfícies anatômicas para posicionar acessórios.

Considere:

- Chapéus.
- Óculos.
- Máscaras.
- Brincos.
- Piercings.
- Colares.
- Cintos.
- Mochilas.
- Bolsas.
- Coldres.
- Armas e ferramentas como props de jogo.
- Braceletes.
- Pulseiras.
- Anéis.
- Ombreiras.
- Próteses.
- Componentes cibernéticos.
- Objetos presos ao corpo.
- Ornamentos.
- Elementos fantásticos.
- Chifres e estruturas decorativas.

Os acessórios deverão poder ser vinculados a sockets existentes ou a regiões anatômicas específicas.

Investigue regras de prioridade, ocupação, colisão, adaptação, escala e posicionamento.

Um personagem com quatro braços, por exemplo, deverá possuir pontos de conexão independentes para acessórios de cada braço.

---

## 14. Texturização procedural

A texturização é fundamental para a fidelidade visual pretendida.

Não quero que os personagens dependam exclusivamente de materiais com cores sólidas.

Pesquise técnicas utilizadas nos anos 1990 e 2000:

- Hand-painted textures.
- Photo-based textures.
- Photographic texture mapping.
- Baked shading.
- Painted ambient occlusion.
- Painted highlights.
- Texture atlases.
- UV mirroring.
- Texture reuse.
- Texturas indexadas.
- Paletas reduzidas.
- Nearest-neighbor sampling.
- Alpha testing.
- Texture compositing.

Investigue a geração procedural de:

- Pele.
- Poros simplificados.
- Sardas.
- Pintas.
- Rugas.
- Cicatrizes.
- Tatuagens.
- Maquiagens.
- Pinturas corporais.
- Ferimentos fictícios.
- Pelagem.
- Escamas.
- Penas.
- Ossos.
- Tecidos.
- Couro.
- Metal.
- Madeira.
- Materiais orgânicos.
- Materiais alienígenas.
- Superfícies mecânicas.
- Ferrugem.
- Sujeira.
- Desgaste.
- Costuras.
- Remendos.
- Manchas.
- Dobramentos pintados.

Investigue algoritmos como:

- Perlin noise.
- Simplex noise.
- Value noise.
- Fractal Brownian motion.
- Voronoi noise.
- Domain warping.
- Cellular patterns.
- Procedural masks.
- Layer blending.
- Gradient mapping.
- Palette mapping.

Pesquise maneiras de produzir texturas visualmente trabalhadas, com detalhes anatômicos e artísticos coerentes, sem depender da geração de imagens por inteligência artificial.

### 14.1. Sistema de camadas

Proponha uma estrutura semelhante a um editor de imagens, permitindo combinar:

- Cor base.
- Detalhes anatômicos.
- Sombras pintadas.
- Marcas.
- Maquiagem.
- Tatuagens.
- Sujeira.
- Desgaste.
- Decals.
- Texturas importadas.
- Máscaras.
- Efeitos procedurais.

Cada camada poderá possuir parâmetros como:

- Opacidade.
- Cor.
- Hue.
- Saturação.
- Brilho.
- Contraste.
- Escala.
- Rotação.
- Deslocamento.
- Modo de mesclagem.
- Região de aplicação.
- Intensidade.
- Seed independente.

### 14.2. Texturas personalizadas

Investigue como permitir que o usuário:

- Importe suas próprias imagens.
- Utilize materiais personalizados.
- Substitua texturas procedurais.
- Combine texturas importadas com texturas geradas.
- Edite canais individualmente.
- Defina regiões de aplicação.
- Modifique parâmetros de UV.
- Reduza resolução.
- Quantize cores.
- Aplique dithering.
- Converta texturas modernas para perfis retrô.

Investigue resoluções como 16×16, 32×32, 64×64, 128×128 e 256×256, além de outras justificadas pela pesquisa histórica e técnica.

---

## 15. Shaders e pipeline de renderização retrô

Pesquise bibliotecas, projetos e implementações de shaders que reproduzam características gráficas do PlayStation 1 e dos computadores antigos.

Investigue separadamente:

### Vertex shaders

- Vertex snapping.
- Quantização de posições em screen space.
- Vertex jitter.
- Precisão reduzida.
- Simulação de transformações de ponto fixo.
- Iluminação por vértice.

### Fragment shaders

- Affine texture mapping.
- Quantização de cores.
- Dithering.
- Bayer matrices.
- Limitação de paletas.
- Texture filtering retrô.
- Gouraud shading.
- Flat shading.
- Alpha testing.
- Fog.
- Efeitos de transparência.

### Renderização e pós-processamento

- Render targets de baixa resolução.
- Integer scaling.
- Ordenação de polígonos.
- Aproximações de limitações de profundidade.
- Simulação de framebuffer.
- Pixelização.
- CRT opcional.
- Efeitos específicos de engines antigas.

Diferencie os efeitos pertencentes à renderização dos efeitos que pertencem à geometria e aos materiais.

Investigue como tornar cada efeito configurável e independente.

Um usuário deverá poder, por exemplo, manter a geometria PS1 autêntica e desativar o vertex jitter sem perder a direção artística do personagem.

Não imponha distorções excessivas como condição obrigatória para obter uma estética retrô.

Apresente, quando possível:

- Equações.
- Pseudocódigo.
- Implementações GLSL.
- Implementações WGSL, quando pertinentes.
- Comparações visuais.
- Requisitos técnicos.
- Limitações de exportação.
- Possíveis alternativas.

---

## 16. Rigging e geração procedural de esqueletos

O esqueleto deverá ser construído com base na anatomia efetivamente gerada.

Não quero depender exclusivamente de um esqueleto humanoide previamente definido.

Pesquise:

- Automatic rigging.
- Skeleton generation.
- Skeleton extraction.
- Skeleton-driven meshes.
- Hierarchical bone systems.
- Bone chains.
- Forward kinematics.
- Inverse kinematics.
- FABRIK.
- Cyclic coordinate descent.
- Linear blend skinning.
- Dual quaternion skinning.
- Heat-based skin weights.
- Geodesic voxel binding.
- Barycentric weight transfer.
- Procedural skin weights.
- Joint constraints.
- Animation retargeting.

Investigue como gerar esqueletos para:

- Humanoides convencionais.
- Humanoides com múltiplos braços.
- Criaturas com múltiplas pernas.
- Criaturas com caudas.
- Criaturas com asas.
- Criaturas com tentáculos.
- Criaturas assimétricas.
- Criaturas com anatomias segmentadas.

Compare o uso de malhas contínuas com a utilização de componentes rígidos articulados, especialmente considerando técnicas de produção dos jogos da época.

Pesquise como garantir deformações adequadas com uma quantidade reduzida de vértices e triângulos.

Documente também sistemas de visualização de bones, edição de articulações, bind poses e restrições de movimento.

---

## 17. Animações procedurais

Inicialmente, o projeto deverá oferecer quatro animações principais:

1. Idle.
2. Caminhada.
3. Corrida.
4. Salto.

Essas animações deverão respeitar a estrutura anatômica do personagem.

Pesquise:

- Procedural locomotion.
- Gait generation.
- Gait cycles.
- Foot placement.
- Foot locking.
- Procedural inverse kinematics.
- Center of mass.
- Support polygons.
- Balance.
- Motion blending.
- Animation layers.
- Secondary motion.
- Spring dynamics.
- Central pattern generators.
- Phase-based locomotion.
- Stride warping.

Investigue como adaptar as animações conforme:

- Altura.
- Peso aparente.
- Comprimento das pernas.
- Quantidade de membros.
- Tipo de articulação.
- Postura.
- Anatomia.
- Velocidade.
- Estilo corporal.

Por exemplo:

- Um personagem chibi não deverá necessariamente caminhar como um personagem humanoide realista.
- Um minotauro poderá possuir uma locomoção mais pesada.
- Uma criatura com quatro braços deverá movimentar cada cadeia óssea coerentemente.
- Uma criatura com pernas digitígradas deverá respeitar sua anatomia.
- Uma criatura com múltiplas pernas deverá utilizar ciclos de passada apropriados.

Investigue também situações em que determinadas animações não sejam compatíveis com uma anatomia. Proponha um sistema de capacidades de locomoção e alternativas adequadas, em vez de aplicar obrigatoriamente a mesma animação a qualquer criatura.

Considere opções de animação com taxas de amostragem reduzidas para reproduzir características de movimentos retrô, sem comprometer a possibilidade de exportação em taxas convencionais.

---

## 18. Pesquisa aprofundada sobre Spore

O criador de criaturas de Spore deverá ser uma referência conceitual e técnica importante.

Pesquise estudos, apresentações, artigos, entrevistas, patentes públicas e materiais de engenharia relacionados ao seu desenvolvimento.

Investigue:

- Geração de criaturas com anatomia variável.
- Edição da coluna vertebral.
- Posicionamento de membros.
- Construção de superfícies orgânicas.
- Adaptação da malha.
- Deformação de geometrias.
- Sistemas de encaixe de componentes.
- Geração de esqueletos.
- Adaptação de animações a morfologias variadas.
- Locomoção procedural.
- Retargeting.
- Controle de movimentos por objetivos.
- Texturização automática.
- Pintura procedural.
- Interface de edição de criaturas.

Utilize termos de pesquisa como:

- Spore procedural creature generation.
- Spore creature creator technical implementation.
- Spore procedural animation system.
- Spore morphology adaptive animation.
- Spore creature skinning.
- Morphology-independent animation.
- Real-time motion retargeting to highly varied user-created morphologies.
- Procedural creature locomotion.

Não presuma que todos os algoritmos internos de Spore estejam publicamente documentados.

Diferencie técnicas confirmadas pelos desenvolvedores de hipóteses e recriações independentes.

O objetivo não é copiar Spore, mas compreender como seus problemas foram resolvidos e como conceitos semelhantes podem ser adaptados à nossa arquitetura.

---

## 19. Pesquisa de bibliotecas e projetos existentes

Realize uma busca abrangente por projetos que possam contribuir direta ou indiretamente para a implementação.

Investigue inicialmente, sem limitar a pesquisa a estes nomes:

- MakeHuman.
- MPFB.
- MB-Lab.
- Human Generator.
- UMA.
- Ready Player Me.
- VRoid.
- Blockbench.
- Meshy e outras ferramentas de geração, apenas como referências de produto.
- Ferramentas de procedural character generation.
- Ferramentas de creature generation.
- Ferramentas de automatic rigging.
- Bibliotecas de geração de malhas.
- Bibliotecas de processamento geométrico.
- Bibliotecas de geração de UVs.
- Bibliotecas de simplificação de geometrias.
- Bibliotecas de animação procedural.
- Bibliotecas de inverse kinematics.
- Bibliotecas de texturização procedural.
- Implementações de renderizadores PS1.
- Recriações de pipelines gráficos antigos.
- Emuladores e suas documentações técnicas.
- SDKs de desenvolvimento homebrew para PlayStation 1.
- Projetos de shaders retrô para Three.js, Godot, Unity e outras engines.

Pesquise também ferramentas e bibliotecas como xatlas, meshoptimizer, libigl, OpenMesh, Manifold, Three.js, Babylon.js e outras alternativas pertinentes.

Projetos desenvolvidos para Blender poderão ser estudados como referências algorítmicas, mas a aplicação final não deverá depender obrigatoriamente do Blender.

Para cada projeto, registre:

| Projeto | URL | Linguagem | Licença | Estado de manutenção | Técnica relevante | Potencial de integração | Limitações |
|---|---|---|---|---|---|---|---|

Confirme se os repositórios realmente existem e se as funcionalidades descritas estão disponíveis.

Não recomende uma biblioteca exclusivamente por sua popularidade.

---

## 20. Arquitetura de software

Com base nos resultados da pesquisa, proponha uma arquitetura modular, orientada a dados e extensível.

Priorize composição em vez de hierarquias extensas de herança.

Separe dados de comportamento sempre que possível.

Investigue uma organização conceitual contendo módulos como:

- Character Definition.
- Body Plan Registry.
- Morphology Graph.
- Anatomy Generator.
- Geometry Generator.
- Mesh Processor.
- Surface Attachment System.
- Landmark System.
- Garment Generator.
- Accessory System.
- Texture Generator.
- Material System.
- Shader Profiles.
- Rig Generator.
- Skinning System.
- Animation Generator.
- Compatibility System.
- Collision Validation.
- Procedural Randomization.
- Export System.
- Viewport.
- Inspector.

Esses nomes são referências conceituais, não uma arquitetura obrigatória. Revise-os conforme os resultados da pesquisa.

A arquitetura deverá permitir:

- Novos tipos de anatomia sem reescrever o núcleo.
- Novas geometrias sem modificar a interface inteira.
- Novos parâmetros declarados por schemas.
- Novos shaders independentes da geração anatômica.
- Novos materiais.
- Novos tipos de vestuário.
- Novos sistemas de locomoção.
- Novos formatos de exportação.
- Atualizações parciais da geração.
- Testes isolados por módulo.

### 20.1. Stack tecnológica

Considere Three.js e TypeScript como candidatos iniciais, devido à experiência e aos sistemas existentes no CharsCraft.

Entretanto, não determine a stack definitiva antes de concluir a pesquisa.

Compare alternativas quando forem tecnicamente relevantes.

Avalie:

- Capacidade de geração procedural.
- Controle sobre buffers de vértices.
- Shaders personalizados.
- Skinning.
- Animação.
- WebGL.
- WebGPU.
- Suporte a exportação.
- Desempenho.
- Facilidade de manutenção.
- Ecossistema.
- Compatibilidade com Web Workers.
- Integração com WebAssembly.

Justifique a recomendação final com base nos requisitos reais.

---

## 21. Determinismo, randomização e dependências

Investigue a implementação de um sistema determinístico baseado em seeds.

Cada personagem deverá poder ser reproduzido utilizando sua configuração, seed e versão do gerador.

Pesquise:

- PRNGs determinísticos.
- Seeds independentes por módulo.
- Hashing de parâmetros.
- Randomização ponderada.
- Constraint-based randomization.
- Bloqueio de parâmetros.
- Grafos de dependências.
- Dirty flags.
- Cache de geometrias.
- Atualização incremental.
- Invalidação seletiva.

A alteração de um acessório não deverá modificar aleatoriamente o restante do personagem.

A alteração da cor dos olhos não deverá reconstruir desnecessariamente o esqueleto.

A alteração da quantidade de braços deverá atualizar os sistemas dependentes de anatomia, roupas, rigging e animação.

Proponha mecanismos que permitam identificar e reconstruir apenas os componentes afetados por cada alteração.

---

## 22. Interface e experiência de edição

Investigue interfaces de ferramentas como Spore, MakeHuman, Blockbench, editores de jogos e geradores procedurais.

A interface deverá permitir a visualização e edição do personagem em tempo real.

Considere:

- Viewport tridimensional.
- Inspetor lateral.
- Categorias organizadas em acordeões.
- Sliders.
- Seletores de cores.
- Seletores de texturas.
- Manipulação direta de componentes anatômicos.
- Gizmos de transformação.
- Visualização de sockets.
- Visualização de bones.
- Visualização da topologia.
- Wireframe.
- Visualização de colisões.
- Visualização de pesos de skinning.
- Visualização de UVs.
- Comparação de perfis gráficos.
- Presets.
- Randomização.
- Bloqueio de parâmetros.
- Undo e redo.
- Isolamento de componentes.
- Diferentes ângulos de câmera.
- Controle de iluminação.
- Reprodução de animações.
- Visualização de estatísticas de geometria.

As alterações deverão ser refletidas automaticamente no viewport, sem exigir que o usuário pressione repetidamente um botão de aplicar.

Investigue estratégias de preview simplificado durante alterações computacionalmente complexas.

---

## 23. Exportação de personagens game-ready

Investigue a exportação para:

- GLB.
- glTF.
- OBJ.
- FBX, caso seja tecnicamente viável.
- JSON de configuração procedural.
- PNG de texturas.
- Atlas de texturas.
- PLY, caso seja relevante.

A exportação deverá considerar:

- Geometria.
- Normais.
- UVs.
- Materiais.
- Texturas.
- Hierarquia óssea.
- Skin weights.
- Animações.
- Morph targets.
- Sockets.
- Escala.
- Orientação dos eixos.
- Nomenclatura de componentes.
- Otimização.

Investigue como preservar a aparência retrô após a exportação.

Considere que formatos como glTF não transportam arbitrariamente todos os shaders personalizados.

Proponha soluções como texturas baked, materiais compatíveis, documentação de shaders e pacotes opcionais para engines específicas.

A estética visual não deverá existir exclusivamente dentro do viewport do gerador.

---

## 24. Validação e controle de qualidade

Esta seção é obrigatória.

Pesquise formas de detectar automaticamente problemas de geração procedural:

- Vértices inválidos.
- Triângulos degenerados.
- Normais incorretas.
- Geometrias desconectadas.
- Buracos indesejados.
- Interseções indevidas.
- Geometrias não manifold.
- Z-fighting.
- UVs inválidas.
- Componentes flutuantes.
- Problemas de skinning.
- Pesos ósseos inválidos.
- Bones desconectados.
- Roupas atravessando membros.
- Acessórios atravessando outras estruturas.
- Deslizamento dos pés.
- Problemas de deformação durante animações.
- Incompatibilidade anatômica.
- Consumo excessivo de memória.
- Excesso de polígonos.
- Problemas de exportação.

Investigue:

- Bounding volume hierarchies.
- AABB.
- OBB.
- Spatial hashing.
- Collision meshes.
- Signed distance fields.
- Mesh intersection tests.
- Continuous collision detection.
- Property-based testing.
- Fuzz testing.
- Visual regression testing.
- Snapshot testing.

Diferencie interseções intencionais de interseções visualmente ou geometricamente incorretas.

Proponha testes automatizados para milhares de combinações procedurais, utilizando seeds reproduzíveis e casos de parâmetros extremos.

Não valide apenas personagens em posição estática. Analise também múltiplos frames de cada animação.

### 24.1. Validação artística

Crie uma metodologia de avaliação visual considerando:

- Fidelidade à estética histórica.
- Qualidade da silhueta.
- Coerência anatômica.
- Distribuição dos polígonos.
- Qualidade das texturas.
- Coerência dos materiais.
- Legibilidade à distância.
- Qualidade das articulações.
- Integração dos acessórios.
- Coerência durante animações.

Proponha uma matriz comparativa entre imagens de jogos originais e resultados esperados do gerador.

Diferencie critérios quantitativos automatizáveis de critérios que exigem avaliação visual humana.

---

## 25. Expansão futura para outras formas de vida

Embora a implementação inicial tenha foco em humanoides, a arquitetura deverá ser preparada para expansões futuras.

Investigue estruturas corporais para:

- Quadrúpedes.
- Mamíferos.
- Aves.
- Répteis.
- Anfíbios.
- Peixes.
- Insetos.
- Aracnídeos.
- Crustáceos.
- Moluscos.
- Cefalópodes.
- Serpentes.
- Criaturas marinhas.
- Criaturas mitológicas.
- Criaturas alienígenas.
- Criaturas amorfas.
- Criaturas mecânicas.

Investigue como reutilizar módulos anatômicos, materiais, texturas, mecanismos de conexão e sistemas de rigging entre famílias diferentes.

Não é necessário especificar todos os algoritmos de locomoção não humanoide em profundidade nesta primeira etapa.

Entretanto, identifique desde agora as decisões arquiteturais que poderiam dificultar ou impossibilitar essas expansões.

---

## 26. Provas de conceito propostas

Após a pesquisa, proponha uma sequência de experimentos isolados para validar as decisões técnicas.

Considere inicialmente:

1. Personagem humanoide PS1 com textura procedural.
2. Personagem chibi com topologia e proporções próprias.
3. Personagem bighead.
4. Cabeça bovina procedural.
5. Minotauro formado por módulos anatômicos.
6. Humanoide com quatro braços.
7. Humanoide com quatro olhos.
8. Criatura com membros inferiores aracnídeos.
9. Vestuário adaptável a múltiplos braços.
10. Rigging automático de anatomia variável.
11. Locomoção procedural com diferentes proporções.
12. Exportação GLB com textura retrô e animações.
13. Validação automática de interseções durante animações.
14. Comparação visual entre diferentes perfis gráficos.

Para cada prova de conceito, documente:

- Hipótese.
- Algoritmos necessários.
- Dependências.
- Escopo.
- Métricas.
- Critérios de sucesso.
- Riscos.
- Resultados esperados.
- Resultado efetivamente observado, caso seja executada.

Não apresente resultados de testes que não tenham sido realizados.

---

## 27. Documentação final da pesquisa

Organize todo o conteúdo produzido como uma documentação técnica destinada tanto a desenvolvedores humanos quanto a agentes de inteligência artificial.

Não entregue apenas um texto resumido no chat.

Caso possua acesso ao sistema de arquivos, crie uma documentação estruturada em Markdown e um site documental HTML navegável.

Caso não possua esse acesso, entregue o conteúdo dos arquivos de maneira organizada, sem alegar que foram efetivamente criados.

A documentação poderá seguir uma estrutura semelhante a:

    research/
        README.md
        00-executive-summary.md
        01-research-methodology.md
        02-charscraft-analysis.md
        03-playstation-1-hardware.md
        04-retro-art-direction.md
        05-game-visual-references.md
        06-procedural-anatomy.md
        07-body-plans.md
        08-morphology-graph.md
        09-geometry-algorithms.md
        10-head-generation.md
        11-facial-components.md
        12-hair-and-organic-details.md
        13-garment-generation.md
        14-accessories-and-sockets.md
        15-procedural-textures.md
        16-material-system.md
        17-retro-shaders.md
        18-procedural-rigging.md
        19-procedural-animation.md
        20-spore-case-study.md
        21-libraries-and-projects.md
        22-technology-stack.md
        23-software-architecture.md
        24-determinism-and-randomization.md
        25-user-interface.md
        26-game-ready-export.md
        27-quality-assurance.md
        28-performance.md
        29-future-body-plans.md
        30-proofs-of-concept.md
        31-implementation-roadmap.md
        32-parameter-catalog.md
        33-technical-decisions.md
        34-bibliography.md
        35-research-coverage.md
        assets/
        diagrams/
        examples/
        website/

Adapte a organização se encontrar uma estrutura mais apropriada.

A documentação deverá incluir:

- Textos técnicos completos.
- Referências bibliográficas.
- Links diretos.
- Imagens de referência.
- Capturas de jogos originais.
- Diagramas de arquitetura.
- Diagramas anatômicos.
- Blueprints conceituais.
- Fluxogramas.
- Tabelas comparativas.
- Equações matemáticas.
- Pseudocódigos.
- Exemplos de código.
- Schemas de configuração.
- Catálogos de parâmetros.
- Estudos de caso.
- Limitações conhecidas.
- Riscos técnicos.
- Estratégias de mitigação.
- Critérios de aceitação.
- Decisões arquiteturais justificadas.

O site documental deverá priorizar a leitura, organização e navegabilidade, utilizar light mode por padrão e oferecer download das pesquisas em Markdown.

Respeite as licenças e direitos autorais das imagens e códigos consultados. Quando não for possível redistribuir um material, utilize links para a fonte original.

---

## 28. Diretrizes para futuras implementações

As recomendações arquiteturais deverão respeitar os seguintes princípios:

- Composição em vez de herança excessiva.
- Arquitetura orientada a dados.
- Separação entre dados e comportamento.
- Funções pequenas e com responsabilidade única.
- Nomes explícitos e descritivos.
- Não abreviar desnecessariamente nomes de variáveis, funções, métodos e arquivos.
- Comentários apenas quando necessários.
- Baixo acoplamento.
- Alta coesão.
- Determinismo.
- Testabilidade.
- Extensibilidade.
- Atualização incremental.
- Ausência de dependências circulares.
- Gerenciamento correto dos recursos gráficos.
- Independência entre interface e núcleo procedural.

Evite abstrações que não resolvam problemas concretos.

Não proponha complexidade arquitetural apenas para antecipar funcionalidades hipotéticas.

---

## 29. Roadmap de implementação

Após concluir a pesquisa, organize um roadmap baseado em dependências técnicas, não apenas em uma sequência arbitrária de funcionalidades.

Considere fases como:

- Fase 0: Pesquisa e definição dos requisitos.
- Fase 1: Provas de conceito gráficas e geométricas.
- Fase 2: Núcleo anatômico modular.
- Fase 3: Geometrias humanoides procedurais.
- Fase 4: Cabeças e componentes faciais.
- Fase 5: Texturização e materiais.
- Fase 6: Pipeline gráfico retrô.
- Fase 7: Rigging procedural.
- Fase 8: Animações básicas.
- Fase 9: Roupas e acessórios.
- Fase 10: Anatomias humanoides alternativas.
- Fase 11: Criaturas híbridas.
- Fase 12: Exportação game-ready.
- Fase 13: Validação e otimização.
- Fase 14: Expansão para outras formas de vida.

Revise a ordem conforme as dependências encontradas durante a pesquisa. Sistemas que precisem ser desenvolvidos ou validados paralelamente não deverão ser artificialmente separados.

Para cada fase, apresente:

| Funcionalidade | Dependências | Algoritmos | Complexidade | Prioridade | Riscos | Critérios de aceitação |
|---|---|---|---|---|---|---|

Separe também o que deverá compor o MVP, as versões intermediárias e as expansões futuras.

---

## 30. Processo iterativo de investigação

Execute a pesquisa em ciclos:

1. Mapeie o problema e seus requisitos.
2. Localize fontes relevantes.
3. Investigue as técnicas encontradas.
4. Compare alternativas.
5. Identifique lacunas e contradições.
6. Realize buscas complementares.
7. Elabore propostas técnicas.
8. Revise criticamente as propostas.
9. Documente os resultados.
10. Atualize a matriz de cobertura.

Ao finalizar cada ciclo, apresente uma tabela contendo:

| Área de pesquisa | Evidências encontradas | Cobertura | Pendências | Próxima ação |
|---|---|---|---|---|

Utilize estados como:

- Não pesquisado.
- Pesquisa inicial.
- Pesquisa parcial.
- Pesquisa aprofundada.
- Suficientemente fundamentado.
- Requer prova de conceito.
- Validado experimentalmente.

Não utilize porcentagens arbitrárias de conclusão. Justifique a cobertura com base nos requisitos, fontes, algoritmos analisados e lacunas restantes.

Se houver limitação de contexto ou de ferramentas, mantenha a documentação atualizada e registre exatamente quais áreas precisam de continuidade.

---

## 31. Instruções finais

Não produza uma pesquisa genérica sobre geração procedural.

Não se limite a descrever o que uma tecnologia faz. Explique como ela pode ser utilizada neste projeto, quais problemas resolve e como poderia ser implementada.

Não trate a estética PlayStation 1 como um filtro aplicado posteriormente sobre personagens modernos.

A geometria, a distribuição dos polígonos, a topologia, as texturas, os materiais, a iluminação e as animações deverão participar conjuntamente da construção da identidade visual.

Não assuma que toda criatura deverá possuir uma anatomia humanoide.

Não construa uma arquitetura que dependa de quantidades fixas de membros, olhos ou cabeças.

Não presuma que soluções encontradas para uma estrutura corporal funcionarão automaticamente em outras.

Não sacrifique qualidade geométrica e coerência anatômica em nome da proceduralidade.

Não comece a implementação definitiva antes de fundamentar as principais decisões técnicas.

O objetivo final é criar a base de conhecimento necessária para desenvolver um gerador procedural e modular de personagens e criaturas 3D que combine:

- A fidelidade artística dos jogos clássicos.
- A liberdade anatômica de um criador de criaturas.
- A flexibilidade de um sistema procedural parametrizável.
- A robustez de uma ferramenta profissional de criação de assets.
- A capacidade de produzir personagens utilizáveis diretamente em jogos.

Inicie pela elaboração do mapa de pesquisa, pela análise do CharsCraft e pela investigação das características reais da modelagem e renderização do PlayStation 1.

Em seguida, prossiga pelas demais áreas de maneira iterativa, preservando as descobertas na documentação e revisando decisões anteriores sempre que novas evidências justificarem mudanças.

A qualidade, a profundidade e a verificabilidade da pesquisa são mais importantes do que a rapidez de conclusão.