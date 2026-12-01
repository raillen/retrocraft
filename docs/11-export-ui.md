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
