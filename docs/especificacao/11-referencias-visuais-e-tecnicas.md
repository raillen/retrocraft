# Referências Visuais e Técnicas

[Índice da documentação](../README.md) · [Especificação Técnica Completa](RetroCraft_Especificacao_Tecnica_Completa.md) · [Bibliografia geral](../16-bibliografia.md)

Mapa consolidado de referências técnicas verificáveis que fundamentam as decisões arquiteturais, shaders retrô, rigging, fitting e exportação glTF do RetroCraft Studio. Capturas comerciais não são redistribuídas; todas as entradas apontam para especificações públicas ou literatura técnica.

## 1. Hardware Retrô e Renderização PS1 / N64

- **PSX-SPX (nocash PlayStation Specifications):** documentação de referência de GPU, GTE, ordenação de primitivas, quantização 15-bit RGB555 e matriz de dithering 4×4 — [problemkaputt.de/psx-spx.htm](https://problemkaputt.de/psx-spx.htm) (`V`).
- **Direção artística de silhueta e pintura low-poly:** referências de leitura em baixa contagem de triângulos sem dependência exclusiva de pós-processamento (ver [docs/02-ps1.md](../02-ps1.md) e [ADR-03](../decisoes/adr-03-pipeline-visual-independente.md)).

## 2. Morfologia, Rigging, Skinning e Locomoção Procedural

- **Baran & Popović (2007) — Automatic Rigging and Animation of 3D Characters (Pinocchio):** fundação de rig hierárquico e difusão de pesos — [MIT DSpace](https://dspace.mit.edu/entities/publication/02216671-1424-4552-a2d3-74cec29e2062) (`V`).
- **Kavan et al. (2008) — Geometric Skinning with Approximate Dual Quaternion Blending:** análise comparativa LBS vs. DQS — [Utah CS](https://users.cs.utah.edu/~ladislav/kavan08geometric/kavan08geometric.html) (`V`).
- **Hecker et al. (SIGGRAPH 2008) — Real-time Motion Retargeting to Highly Varied User-Created Morphologies (Spore):** locomoção orientada a capabilities semânticas — [DOI 10.1145/1399504.1360626](https://doi.org/10.1145/1399504.1360626) (`V`).
- **Aristidou & Lasenby (2011) — FABRIK:** cinemática inversa iterativa para cadeias articuladas — [ScienceDirect](https://www.sciencedirect.com/science/article/pii/S1524070311000178) (`V`).

## 3. Vestuário, Colisão em Pose e Simulação

- **Macklin et al. (2016) — XPBD: Position-Based Simulation of Compliant Constrained Dynamics:** base de restrições de tecido e limites de custo — [DOI 10.1145/2994258.2994272](https://doi.org/10.1145/2994258.2994272) (`V`).
- **Fitting paramétrico e conform por cápsulas SDF:** contrato normativo adotado em [ADR-05](../decisoes/adr-05-fitting-antes-de-xpbd.md) e implementado em `src/morphology/anatomicalSurface.ts` e `src/collision/poseCollision.ts`.

## 4. Exportação Game-Ready e Padrão glTF 2.0

- **Khronos glTF 2.0 Specification & Registry (`KHR_materials_unlit`):** especificação de nós, skins, animações, materiais PBR/Unlit e extensões — [registry.khronos.org/glTF/](https://registry.khronos.org/glTF/) (`V`).
- **Three.js `GLTFExporter`:** documentação oficial de serialização binária `.glb` e extensões suportadas — [threejs.org/docs](https://threejs.org/docs/pages/GLTFExporter.html) (`V`).
- **Khronos glTF-Validator:** referência de conformidade estrutural de ativos exportados — [github.com/KhronosGroup/glTF-Validator](https://github.com/KhronosGroup/glTF-Validator) (`V`).
