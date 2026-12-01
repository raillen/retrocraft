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
