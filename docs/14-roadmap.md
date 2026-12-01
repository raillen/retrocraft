# Experimentos, roadmap e expansões

Todas as provas abaixo são **planejadas, não executadas**. Objetivos mensuráveis são propostas revisáveis. Construir uma fatia vertical exportável antes de ampliar catálogo. QA e rigging começam cedo, não no fim.

| PoC | Hipótese e algoritmo | Dependência / complexidade | Critério de sucesso e risco |
|---|---|---|---|
| 01 humanoide PS1 | loft + UV semântica + pintura | perfil / média | silhueta sem shader e dentro de 950 tris; textura legível |
| 02 chibi | template próprio e cabeça maior | 01 / média | silhueta distinta e rig sem deformação exagerada |
| 03 bighead | proporções específicas | 01 / baixa | transição pescoço e corpo coerente |
| 04 cabeça bovina | muzzle, mandíbula, chifres | contratos / média | reconhecimento em 3 vistas; conexão sem gap |
| 05 minotauro | composição de 01 + 04 e cascos | 04 / média | sem gerador monolítico e walk coerente |
| 06 quatro braços | sockets múltiplos, loops e rig | grafo / alta | 4 cadeias válidas e sem clipping significativo |
| 07 quatro olhos | slots faciais e regiões | face / média | olhos independentes e sem overlap |
| 08 drider | base aracnídea e gait por fases | 06 + gait / alta | 8 cadeias com suporte e IK |
| 09 roupa 4 mangas | pattern ramificado e conform | 06 / alta | loops e folga em 4 braços |
| 10 rig variável | boneSpecs + pesos paramétricos | 01,06 / média | pesos normalizados, IDs estáveis |
| 11 locomoção | targets semânticos, IK e constraints | 10 / alta | stance estável, clips compatíveis |
| 12 GLB | bake atlas e clips, validator e reload | 01,10,11 / média | zero erros e aparência preservada |
| 13 interseções | BVH, SDF, corpus de poses | 06,09,11 / alta | detectar fixtures com falhas conhecidas |
| 14 perfis | comparar mesma anatomia em perfis | 01 / média | diferenças de asset e renderer isoláveis |

### Fases e gates
| Fase | Entrega / prioridade | Dependência | Gate |
|---|---|---|---|
| 0 | pesquisa e corpus, P0 | nenhuma | referências verificadas, lacunas registradas |
| 1 | PoC visual PS1 e teste geométrico, P0 | 0 | silhueta, atlas, shader isolados |
| 2 | grafo, schema, IDs e seed, P0 | 1 | adicionar/remover/reordenar membros sem efeitos colaterais |
| 3 | corpo base e rig, P0 | 2 | superfície/weights válidos |
| 4 | cabeça e texturas faciais, P0 | 2–3 | humano, chibi, bighead e bovina |
| 5 | texturização, perfis e export preliminar, P0 | 3–4 | round-trip de corpo e material |
| 6 | animações base e QA dinâmico, P0 | 3 | idle/walk/run/jump com pés estáveis |
| 7 | vestuário/cabelo/acessórios, P0 | 3–6 | sem penetração além das tolerâncias |
| 8 | quatro braços/olhos e minotauro, P1 | 2–7 | mesmas APIs; roupa adaptável |
| 9 | drider, naga, centauro e asas, P1 | 8 | capabilities específicas |
| 10 | catálogo, LOD e otimização, P1 | 5–9 | medir performance e export |
| 11 | outras famílias, P2 | 9–10 | ampliar registries sem reescrever core |

MVP = humanoide, chibi, bighead, uma família bovina, quatro braços como teste de arquitetura, quatro animações compatíveis, pequeno catálogo de cabelo/roupa e export GLB. MVP não deve prometer todos os monstros, roupas e materiais do documento antes de validar núcleo. Extensões: quadrúpedes compartilham spine e limb modules; aves compartilham cabeça e asas; répteis, peixes e anfíbios requerem capabilities de natação ou rastejo; insetos, aracnídeos e crustáceos precisam placas e várias cadeias; moluscos/cefalópodes exigem tentáculos e formas implícitas; amorfos podem não ter esqueleto convencional. Nenhuma dessas morfologias deve forçar campos head/arms/legs em config.
