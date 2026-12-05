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

> **Nota de reconciliação (05/12/2026 — R0):** Na implementação verificada (`V`) em `src/domain/types.ts` e `src/morphology/proportions.ts`, `CharacterDefinition` utiliza `schemaVersion: '1.0.0'`, `nodes: AnatomyNode[]`, `proportions: ProportionsConfig` (com `height` em `1.05..2.35` m, `headsTall` paramétrico em `2.0..9.5` cabeças e `bodyPlan?: 'biped' | 'centaur' | 'arachnid' | 'serpentine'`), `facial: FacialConfig`, `style: StyleConfig` e `visual: VisualConfig`, e `ConnectionMode` assume `'stitched_loop' | 'rigid_pin' | 'surface_conform'`.

