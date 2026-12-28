# Safe: dirigir bem vale mais que chegar antes

**Objetivo:** reduzir o risco jurídico e de acidente do cronômetro sem perder a disputa. Risco zero não existe com o carro andando.

**Aprovado pelo dono do app:** publicar só no `safe-branch`; `main` intacto; reiniciar o progresso, guardando o menor tempo sem excesso de cada trajeto e os PERFECT; esses trajetos viram chefões com os carros secretos.

**Abordagens consideradas:** modo Clássico com trava (recusado: mantém a pressa); só regularidade, com o Clássico preservado no `main` (escolhida).

## Dados
- Área própria: `garagemSafeData_v1` e banco `GaragemSafeArquivos`, copiados na primeira abertura. Os antigos só são lidos.
- O que for registrado na Safe não aparece na versão antiga.

## Pontos (0 a 1000)
- Sem excesso, limite conhecido em 80% e pelo menos 0,5 km; senão, zero.
- Suavidade 600: cada arrancada ou freada brusca tira 100 (acelerômetro ou GPS, o maior).
- Tempo 400: alvo = recorde guardado + 10% (sem chefe: mediana das 5 últimas limpas + 10%). Só chegar antes perde pontos.

## Chefões
- Um por trajeto guardado. Vencido com 850 pontos; libera o carro secreto e paga 2.000 moedas.
- Taças: 3, 4, 5 e 10 chefões.

## Em movimento
- Tela: velocímetro, limite e rota. Sem moedas, chaves, linhas de cura, carrinhos, fantasmas, boost nem velocidade máxima.
- Ligação não toca com o carro andando e nunca atende sozinha.
- Largada: 3 leituras a 10 km/h com a tela do cronômetro aberta. Parada: 8 s parado no destino (pista ou rota); sem destino, 5 minutos.
