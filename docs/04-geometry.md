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
