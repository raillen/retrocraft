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
