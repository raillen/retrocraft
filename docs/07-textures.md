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
