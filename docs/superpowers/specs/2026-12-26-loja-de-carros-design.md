# Loja de carros com moedas

**Objetivo:** dar destino às moedas do Coin Attack: os 10 carros exóticos passam a ser comprados.

**Decidido pelo dono do app:** os 10 exóticos começam bloqueados; a carteira começa do zero; preços de 500 a 5.000.

**Decidido na implementação**
- Preços de 500 em 500, na ordem da lista (HUD Cyber 500 … Energia Suprema 5.000; soma 27.500).
- Carteira única no aparelho (`data.shop`), incluída no backup. Credita quando o tempo é salvo; corrida descartada não conta.
- Apagar um tempo salvo não retira moedas. Compra pede confirmação e não tem devolução.
- Quem usava um exótico volta ao clássico até comprar. Campeonato em andamento mantém o carro até o fim.
- Fantasmas e trânsito continuam com qualquer carro. Sem dinheiro real e sem servidor.

**Abordagens consideradas:** calcular o saldo a partir do histórico (apagar tempos tiraria moedas já gastas) ou guardar um saldo próprio (escolhida).
