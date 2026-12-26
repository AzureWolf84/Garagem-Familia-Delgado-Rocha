# Visual em alta definição

## Objetivo
Carros, velocímetros e cidade em alta definição, sem o celular esquentar. O app é descartado se esquentar.

## Decisões da pessoa
- 10 carros exóticos novos; cada carro tem o seu velocímetro.
- Vistas 3D dos exóticos geradas no Figma, com os créditos da conta dela.
- Semáforos, PARE, placas e faixas só onde o OpenStreetMap registra; nada inventado.
- Se o celular não sustentar, reduz primeiro o cenário (árvores, placas, resolução ao longe) e mantém 60 quadros.
- Ordem: carros e velocímetros; mapa; detecção de movimento.

## Entrega 1: carros e velocímetros (4.17.0)
- Vistas de cima em 240×432 recortadas dos anexos (antes 100×180); vistas 3D dos corredores em quadros de 384 px (antes 256).
- Exóticos: modelos 10 a 19, pintura única. Sem vista 3D própria até a geração no Figma; usam o volume da vista de cima.
- Velocímetro: moldura em imagem parada; escala, limite, MAX e tolerância desenhados pelo app, porque a arte tem números errados.
- Desempenho: ponteiro em camada própria e fim das sombras recalculadas a cada quadro.

## Entrega 2: mapa
- Texturas de asfalto, calçada, grama, terra, pedra e fachadas a partir do anexo, sem emenda visível.
- Árvores, palmeiras e postes decorativos; sinalização só com dado real.
- Níveis de cenário que descem sozinhos quando os quadros caem.
- Medir antes e depois; a temperatura só pode ser confirmada no celular da pessoa.

### Como ficou (4.18.0)
- `js/cidade.js`: uma camada WebGL2 própria no mapa 3D. Desenha de frente para trás com teste de profundidade; o cenário é montado em fatias de poucos milissegundos.
- Texturas de `tex/cidade.webp` e `tex/mobilia.webp` recortadas da referência da pessoa; `tex/moedas.webp` e a água são renderizadas por script, sem gerador externo.
- Sinalização: consulta própria ao Overpass por quadrado de ~1 km, guardada 30 dias, só com o 3D aberto e "Limite da via" ligado.
- Botão Textura desligado, ou sem WebGL2: volta o mapa simples de antes.
- Custo medido em renderizador por software: 118 ms por quadro contra 110 ms da 4.17.0. Temperatura: só o celular da pessoa confirma.
