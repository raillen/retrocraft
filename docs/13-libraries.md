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
