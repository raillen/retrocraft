# Vestuário e acessórios

A roupa é dependente do body plan, não uma escala global aplicada sobre mesh pronta. **P:** um `GarmentPattern` declara regiões cobertas, aberturas obrigatórias, painéis, costuras, espessura, folga, material, anchors e capacidade de adaptação. Construir em rest pose, conservar UV e transferir pesos. Capa, saia e túnica são superfícies soltas; não shrinkwrap sobre as pernas individualmente.

| Categoria | Técnica primária | Adaptação |
|---|---|---|
| Camisas, tops, casacos, uniforme | painéis loftados com loops de gola, cava, barra, punhos | gerar uma abertura/manga por socket de braço selecionado |
| Calças, shorts | ponte de cintura + ramos por perna | múltiplos membros exigem padrão ramificado; não forçar calça em cauda |
| Saia, vestido, túnica | anéis de cintura e barra, painéis, bones auxiliares | envelope conjunto de pernas, ajuste a cauda e salto |
| Capas e mantos | painel com anchors de ombro, fendas | aberturas para asas/cauda, exclusão de mochila |
| Armadura e botas | segmentos rígidos, folga e joints | cascos, patas, placas e cabeça específica |
| Luvas/sapatos/sandálias | loops de extremidade, máscara parcial | quantidade de dedos, tipo de palma e contato no chão |

### Campo de conform e transferência
A distância a uma cápsula de extremos a,b e raio r: `d(p)=length(p−a−clamp(dot(p−a,b−a)/dot(b−a,b−a),0,1)*(b−a))−r`. Tratar segmento nulo como esfera. Combinar proxies com smooth-min (aproximação, não distância assinada exata global). Projetar somente vértices com margem insuficiente: `p += (margin−d)*gradient(d)/max(dot(gradient,gradient),epsilon)`. Limitar passos, preservar bordas, verificar contra triângulos reais. Relaxação Taubin alterna Laplaciano positivo/negativo, com pesos zero em costuras e nova verificação de clearance. A roupa justa recebe pesos interpolados de triângulo corporal mais próximo, filtrado por região; normalizar, manter influências relevantes. O corpo oculto pode ser removido no export quando cobertura garantida, mas não mascarar erros em gola/barra ou em poses extremas.

### Durante animações
1. Aplicar skinning ao corpo e roupa. 2. Atualizar cápsulas ligadas aos bones por ID. 3. Usar correção de clearance local para roupas justas e bones auxiliares para barra solta. 4. Em roupa longa, XPBD opcional com restrições de distância, bend, pins e colisão; substeps fixos, preservar comprimento e manter estabilidade. 5. Validar a mesh deformada real via BVH; registrar penetração e estiramento. O [XPBD de Macklin et al.](https://doi.org/10.1145/2994258.2994272) formula compliance; não implica colisão automática nem adequação ao orçamento.

A atualização de um constraint escalar usa `Δλ=(-C−α̃λ)/(Σ wᵢ |∇Cᵢ|²+α̃)`, `α̃=α/Δt²`, `Δxᵢ=wᵢ∇CᵢΔλ`. Implementar primeiro em poucos pontos de painel; XPBD é mais custoso e pode exigir bake. Se a correção existir apenas em shader, a pose exportada não reproduz o resultado automaticamente. Alternativas: exportar bones auxiliares animados, morph targets amostrados ou runtime específico; glTF padrão não transporta solver arbitrário. Proteger contatos intencionais (costuras e tiras) com tags, não aceitar penetração aleatória.

### Sockets e acessórios
`AttachmentRequest` declara `socketRole`, `ownerNodeId`, `occupancyGroup`, `clearance`, `sizeRule`, `priority`, `allowedOverlap`, `fallback`. Exemplo: bracelete → wrist socket do braço `arm-upper-left`, um slot por região; capacete → cranial envelope, mascara regiões cobertas, valida chifres e orelhas; mochila → dorsal socket, conflito com asas e capa; colar → curva do pescoço; óculos → dois pontos de apoio e ponte nasal, não simples esfera. Armas e ferramentas são props de jogo com socket grip e pose de mão, sem relação com geração de armamento real.

Se ocupação incompatível, apresentar regras: adaptar dimensão limitada, mudar socket para alternativa explícita, ocultar região coberta com consentimento do preset ou rejeitar com diagnóstico. Evitar deslocamento que produz peça flutuante. Ordenar prioridades deterministicamente; guardar ações e motivo no relatório.
