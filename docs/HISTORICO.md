# Histórico

Detalhe de cada mudança: `git log safe-branch`.

## Safe (`safe-branch`)
| Versão | Data | Mudança |
|---|---|---|
| SAFE-4.50.0 | 28/12/2026 | Regularidade em vez de corrida; chefões por trajeto com carros secretos; largada e parada automáticas; tela sem jogo em movimento; dados em área própria |
| SAFE-4.51.0 | 28/12/2026 | Música da madrugada (22:00 às 05:30) na tela do cronômetro |
| SAFE-4.52.0 | 29/12/2026 | Menus e botões do cronômetro animados |
| SAFE-4.53.0 | 29/12/2026 | Mensagem animada SAFE MODE no menu do cronômetro |
| SAFE-4.54.0 | 29/12/2026 | Endereço próprio (/safe/): não interfere mais nos arquivos, na gravação nem no Azure Den do app principal |
| SAFE-4.55.0 | 29/12/2026 | Limites corrigidos pelo cadastro do DER-SP; radar só no seu sentido e na sua rua; carro desenhado na rua; relógio na corrida; virada de ano (chefe = maior pontuação de cada trajeto); linha de cura e vozes mais discretas |
| SAFE-4.56.0 | 29/12/2026 | Virada de ano: um chefe por ano (a maior pontuação), somado aos dos anos anteriores; o tempo de cada corrida continua anotado na viagem, fora do cronômetro |
| SAFE-4.57.0 | 29/12/2026 | Natal (24 a 26/12) e Ano Novo (31/12 a 02/01): quatro músicas, cores e enfeites na interface; em movimento sem animação, sem enfeite no mapa e sem gorro no carro |
| SAFE-4.58.0 | 29/12/2026 | Aquecimento: mapa em menos pontos, 3D a 30 quadros (8 parado) e animações movidas a 10 passos por segundo |
| SAFE-4.58.1 | 30/12/2026 | Efeitos dos carros voltam ao ritmo normal (retirado o relógio de 10 passos por segundo) |
| SAFE-4.62.0 | 31/12/2026 | Loja de enfeites na garagem com prévia e novos neons, rastros e faróis (parados com o carro andando); replay completo; cronômetro sempre na horizontal; ligação mais alta e tela acesa em quem assiste |
| SAFE-4.64.0 | 02/01/2027 | Da main 4.64.0, o que não mexe com o carro andando: replay 3D a 60 quadros; 3D sem piscar na troca de resolução; 15 adesivos e 10 faixas, também no 3D (parados em movimento); missões e medalhas com tela e música de vitória, só com o carro parado; trava horizontal refeita ao cair a tela cheia e já ao abrir o cronômetro. Fora: chefe surgindo no meio do trajeto (aviso e música em movimento) e a câmera (não existe na Safe) |
| SAFE-4.64.1 | 02/01/2027 | Da main 4.64.1: "Mover botões" ajusta também a tela da corrida (prévia com o carro parado e posições próprias, separadas das do menu), incluindo placa e música. Sem a parte da câmera, que não existe na Safe; em movimento a tela continua só com velocímetro, limite e rota |
| SAFE-4.65.0 | 02/01/2027 | Da main 4.65.0: vista Neon no botão 2D/3D (cidade azul em blocos, rota ciano, marcadores, rastro magenta parado, lanternas acesas) e 4 câmeras novas, também no replay. Com o carro andando, o painel Neon mostra só velocidade, limite e rota (sem bússola e sem relógio); as câmeras só se trocam parado, como antes |
| SAFE-4.66.0 | 02/01/2027 | Da main 4.66.0: cidade Neon detalhada (prédios com janelas acesas, arranha-céus iluminados, poças de luz dos postes, avenidas e viadutos com faróis e lanternas, quadras azuis e verde-azuladas, pontos de interesse acesos, água com reflexos, céu estrelado e neblina). Na Safe tudo fica parado: o fluxo de faróis e os reflexos da água não se mexem. Efeitos de Natal até 27/12 e de Ano Novo até 02/01, no horário de Brasília. |
| SAFE-4.66.1 | 02/01/2027 | Da main 4.66.1: com o mapa Neon escolhido, o menu do Cronômetro do Trajeto toca a música própria (Neon Velocity). Só no menu, com o carro parado, como as outras músicas do menu; respeita o som desligado e a música escolhida pelo motorista. |
| SAFE-4.66.2 | 02/01/2027 | Da main 4.66.2: no mapa Neon, as vias elevadas viram estradas de vidro suspensas (tabuleiro e muretas translúcidos, bordas e corrimãos em luz ciano, pilares finos acesos). Tudo parado, sem animação. |
| SAFE-4.66.3 | 02/01/2027 | Da main 4.66.3: no Neon, luzes dos carros bem mais evidentes (faróis branco-azulados, lanterna em barra vermelha, reflexo magenta na pista, trânsito proporcional) e prédios azul-arroxeados. As luzes acompanham o carro, sem piscar nem animar. |

Parte do commit `6bb5681` (main 4.50.0). O commit `cfb87c5` usou o número 5.0.0, substituído por SAFE-4.50.0.

Pendências: ter main e Safe no ar ao mesmo tempo (adiado pelo dono em 29/12/2026; falta trocar a origem do Pages para "GitHub Actions"); testar no celular; calibrar a suavidade no carro; conferir a ligação em movimento e a sincronização com o Azure Den.

## Main (`main`)
Ver `git log main`.
