# Cabeças, faces, cabelo e superfícies orgânicas

**P:** uma família de cabeça especifica superfície, zona de face, sockets e esquema de UV; cada olho é um nó, não um par fixo. A quantidade e posição de olhos são resolvidas dentro de áreas válidas do crânio, respeitando distância mínima, campo de visão estético e limite de geometria. A conexão pescoço–cabeça usa loop e frame independente do tipo corporal.

| Família | Construção | Landmarks e componentes |
|---|---|---|
| Humana/élfica/orc/goblin | anéis de crânio e patches de face, deformação de mandíbula e nariz | órbitas, lábios, orelhas, presas |
| Bovina/caprina/canina/felina | perfil craniano + muzzle loft com loops de mandíbula | focinho, narinas, chifres, orelhas, dentes |
| Aviária | crânio elipsoidal, bico por seção e cunha | bico, olhos laterais, crista |
| Reptiliana/anfíbia/pisciforme | focinho largo/alongado, perfil de abertura oral | narinas, membranas, barbatanas |
| Insetoide/aracnídea | placas e mandíbulas rígidas articuladas | olhos múltiplos, antenas, quelíceras |
| Esquelética | casca craniana e mandíbula separada | cavidades, dentes simplificados |
| Alienígena/demoníaca/monstruosa | composição de famílias, modificadores de volumes | olho frontal, espinhos, placas, assimetria |
| Mecânica/sem rosto | volumes rígidos, recortes e painéis | lente, máscara, juntas, luz pintada |

Face procedural: use UV semântica (região orbital, pálpebra, sobrancelha, nariz, boca) com olhos e lábios desenhados em atlas quando a distância da câmera não justificar geometria. Para close, geometria simples de olhos, pálpebra com poucos vértices e mandíbula rígida ou skinned. Piscar via troca de sub-região do atlas, morph ou bone de pálpebra, nunca depender de transparência sem regra. Posição de decal por triângulo e coordenadas baricêntricas; rebake se mudar topologia. Mutações que alteram silhueta (múltipla mandíbula, crânio aberto, prótese estrutural) requerem módulos e topologia, ao contrário de cicatriz pintada e maquiagem.

### Cabelo
Construir mapa de couro cabeludo por domínio UV + máscara semântica de hairline; amostrar raízes por distribuição determinística com exclusões. Cada raiz armazena triângulo/barycentrics ou coordenada semântica reavaliável; orientar mecha pela normal e fluxo tangencial. Para cabelo PS1, usar massas geométricas principais de 2–4 anéis, cards de franja e textura pintada de fios, não milhares de fios. Coques são sweep de fita ou casca de volumes, ligados a penteado base por raiz de contato. Tranças: curvas helicoidais em torno de eixo, raios reduzidos e seção baixa; cachos: curva com variação suave de torção e taper. Barbas curtas e pelagem baixa podem ser texturas; jubas e penas grandes usam cards ou lâminas. Escamas pequenas: atlas; placas grandes: módulos.

| Solução de fitting | Benefício | Limitação |
|---|---|---|
| Projeção / raycast | raiz na superfície real | raycast pode acertar região errada; filtrar por região e normal |
| SDF / cápsulas | clearance rápido para mecha e chapéu | distância aproximada não garante ausência de interseção |
| BVH de triângulos | verifica contato real | reconstrução/refit após mudança de forma |
| Exclusões semânticas | oculta cabelo sob capacete, preserva franja | precisa regras para chifres/orelhas |

Procedimento: gerar raízes → massas → cards → excluir/encurtar regiões ocupadas → validar raiz e superfície ao longo da curva. Nunca corrigir interseção transladando toda a mecha para longe da cabeça. Se não houver espaço entre chapéu e couro, cortar apenas região coberta, trocar penteado compatível ou impedir combinação. Acessórios e cabelo passam por solução conjunta de ocupação, não ordem de build acidental. Alphas binárias são opção coerente com atlas pequeno; transparência parcial demanda ordenação.
