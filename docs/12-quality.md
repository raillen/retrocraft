# Validação geométrica, animação e artística

**P:** um gerador procedural não pode depender apenas de testes manuais de seed feliz. Separar geometria inválida (bloqueia export), defeito visual (warning) e interseção autorizada. Estabelecer escala relativa `L` = altura do personagem ou tamanho do componente; tolerâncias adaptadas à precisão. Os valores seguintes são gates iniciais a calibrar, não resultados.

| Invariante | Algoritmo | Gate inicial |
|---|---|---|
| Buffers | verificar NaN, infinity, índices e strides | zero inválidos |
| Triângulos | norma de produto vetorial; área abaixo de epsilon relativa | zero degenerados não intencionais |
| Topologia | mapa de arestas por IDs topológicos; BFS de componentes; winding | peças fechadas com 2 faces/aresta; aberturas declaradas |
| Normais | comprimento e orientação; seam comparada por região | finitas e unitárias dentro de tolerância |
| UV | área UV, domínio, padding, overlap | sobreposição só se mirroring/reuso declarado |
| Flutuação | distância do anchor à superfície, normal e ocupação | erro de contato <0.002L em anchor físico |
| Colisão | AABB/BVH broad phase, tri-tri e distância/containment narrow phase | zero penetração não autorizada acima de epsilon de região |
| Z-fighting | pares de faces quase coplanares e próximas | sem superfícies coincidentes não previstas |
| Skin weights | soma, índices, region mask | soma 1±1e-5, até 4 influências baseline |
| Rig | árvore acíclica, matrizes bind finitas, constraints | zero ossos órfãos e IDs duplicados |
| Pose | IK error, distância ao corpo deformado, estiramento | targets e contato dentro de tolerância calibrada |
| Foot sliding | posição mundial durante stance | deslocamento máximo inicial <0.01L |
| Export | validator, reload e comparação de atributos/poses | zero erros de validator e round-trip aceitável |
| Orçamento | contagem total de triângulos, texturas, draw calls, bytes | respeitar perfil ou justificar excesso |

BVH estática sobre rest mesh, refit ou reconstrução por pose quando necessário; usar proxies cápsula/esfera durante edição. Detectar triângulos atravessando mesmo quando todos os vértices estão fora do volume: testes aresta-triângulo, tri-tri e containment para sólidos. Excluir faces adjacentes e pares autorizados por semântica, não todos os pares de mesmo módulo. CCD/swept volumes para movimento rápido entre amostras; amostragem por frame não garante ausência contínua. Documentar interseção intencional de raiz de chifre, costura e encaixe mecânico, com profundidade e regiões permitidas.

Corpus inicial: 100 seeds por body plan de MVP, 1000 configurações randomizadas estratificadas, casos extremos e pares incompatíveis. Rodar 32 frames por clip nos casos críticos, repetir com 60 ou amostragem adaptativa onde há colisão rápida. Propriedades metamórficas: mudar cor preserva topologia, espelhar preserva correspondência de sockets, trocar penteado não altera rig, mudar seed de braço preserva outros nós. Guardar config, seed, versão, pose, hash de buffers, câmera e logs para cada falha. Fuzz combina schemas válidos e inválidos, verifica erro legível. Golden images em ambiente fixo, tolerância por GPU e análise de diferenças com imagens sem shader e com shader. Nenhum lote foi executado nesta pesquisa.

### Avaliação visual
Comparar silhueta binária em frente, lateral, 3/4; referências de gameplay original; atlas separado; pose de cotovelo/joelho e amostras de locomoção. Rubrica humana 0–3 por critério: silhueta, distribuição de triângulos, proporção coerente, textura pintada/fotográfica conforme perfil, legibilidade na resolução alvo, integração de roupas, articulações e fidelidade histórica. Dois avaliadores, notas justificadas, divergências discutidas; triângulos e erros são métricas automáticas, gosto artístico não. Usar as capturas de Vagrant Story como corpus inicial e expandir com jogos de terror e PC. Gate: nenhuma categoria crítica com 0; não calcular porcentagem falsa de fidelidade.
