# Meus veículos e detecção de movimento

## Objetivo
O app deve saber se a pessoa está parada, andando, correndo ou num veículo, para registrar certo
cada trecho e não mexer o carro no mapa sem movimento real. Bicicleta, bicicleta elétrica,
autopropelido, ciclomotor e moto passam a existir como veículos.

Não é objetivo: distinguir carro, moto ou bicicleta só pelos sensores (não é confiável); funcionar
com a tela apagada; app nativo; enviar dados de sensor para fora do celular.

## Abordagens
| Abordagem | Ganho | Custo | Decisão |
|---|---|---|---|
| Escolha do veículo + sensores no app web | Continua sem instalação | Só mede com a tela ligada | **Escolhida** |
| App Android nativo | Funciona com tela apagada | APK, reescrita grande; também não separa carro de moto | Recusada |
| Só GPS (trava de 4.16.7) | Simples | Carro aos pulos no trânsito | Recusada e revertida |

## Decisões tomadas pela pessoa
- Escolhe o veículo; o app detecta sozinho a pé ou parado.
- Trecho a pé dentro de um trajeto de veículo é separado, sem perguntar; fica fora dos recordes e do odômetro.
- Os novos veículos têm cadastro completo por tipo.

## Propostas minhas (corrigir se discordar)
- Tipos: carro, moto, ciclomotor, bicicleta, bicicleta elétrica, autopropelido (patinete), e a opção "A pé".
- Carro elétrico continua "carro", com "Elétrico" no combustível.
- Recordes, fantasmas e campeonatos separados por tipo: bicicleta não disputa com carro.
- Alerta de limite da via e radar só para carro, moto e ciclomotor. Bicicleta elétrica e
  autopropelido alertam em 32 km/h. A pé não há alerta.
- O menu "Veículos" e o seletor "Seu carro" passam a "Meus veículos" e "Seu veículo".

## Detecção
Sinais: acelerômetro (`devicemotion`) e velocidade/posição do GPS.

| Estado | Critério inicial (calibrar no aparelho) |
|---|---|
| Parado | Acelerômetro quieto e GPS sem deslocamento coerente |
| Andando | Passos a 1,4–2,3 por segundo |
| Correndo | Passos a 2,4–3,3 por segundo, com impacto maior |
| Veículo | Deslocamento sem cadência de passos |

Contra troca acidental:
- Parado nunca troca o modo (semáforo, congestionamento).
- Veículo → a pé: 10 s de passos contínuos com velocidade abaixo de 25 km/h.
- A pé → veículo: acima de 25 km/h por 5 s, ou acima de 12 km/h sem passos por 10 s.
- Bicicleta: pedalada no bolso imita passo; exigir o impacto do pé no chão.
- Sem sensor ou sem permissão: o app segue como hoje, pelo GPS, sem separar trechos.

"Parado" congela o carro no mapa. Carro em velocidade constante em piso liso não pode ser
confundido com parado: o GPS coerente sempre vence o acelerômetro quieto.

## Cadastro por tipo
| Campo ou módulo | Carro, moto | Ciclomotor | Bicicleta elétrica, autopropelido | Bicicleta |
|---|---|---|---|---|
| Odômetro, gastos, manutenção | sim | sim | sim | sim |
| Combustível/abastecimento | sim | sim (ou recarga se elétrico) | recarga | não |
| Placa, documentos de licenciamento | sim | sim | não | não |
| Manutenções de referência | as atuais (moto sem correia dentada de carro) | as da moto | freios, pneus, bateria | freios, pneus, corrente |

Base: Resolução CONTRAN 996/2023 (registro e placa só para ciclomotor, entre os itens acima).

Veículos já cadastrados viram "carro" automaticamente. O backup antigo continua importando.

## Etapas (cada uma publicável, com autorização)
1. Tela de diagnóstico dos sensores: grava no celular andando, correndo, de carro e de moto, para
   calibrar os critérios com dados reais em vez de estimativa.
2. Detecção, "parado" no mapa e separação do trecho a pé.
3. Tipos em "Meus veículos", com recordes separados.
4. Desenhos originais de cada novo veículo no jogo, em várias posições como os carros.

## A cargo de quem constrói
Formato da gravação do diagnóstico, filtros do sinal, limiares finais e arte dos desenhos.

## Etapa 2a (4.22.0), feita antes da calibração
- Durante o trajeto, com o celular imóvel (variação da aceleração abaixo de 0,08 m/s² e giro abaixo de 2,5°/s por 3 s), o carro não se mexe.
- Qualquer vibração solta. Mesmo quieto, um afastamento consistente do GPS também solta.
- Limites provisórios, a confirmar com as gravações. Não cobre o celular na mão ou no bolso.
- Ainda não separa trechos a pé, não altera recordes nem odômetro.
