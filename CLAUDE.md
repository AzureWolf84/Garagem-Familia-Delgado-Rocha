# Duas linhas de desenvolvimento

Antes de mudar qualquer coisa, confira a linha certa e leia `docs/HISTORICO.md`.

| Linha | Branch | Versão | Quando usar |
|---|---|---|---|
| Safe | `safe-branch` | `SAFE-x.y.z` | Padrão para todo pedido de mudança |
| Main | `main` | `x.y.z` | Só quando o dono do app disser "no main" |

- Sem indicação no pedido, a mudança vai para o `safe-branch`.
- Não leve mudanças de uma linha para a outra sem pedido.
- Publicar no `main` exige permissão a cada versão.
- Na Safe, preserve as regras de `docs/superpowers/specs/2026-12-28-safe-branch-design.md`. Se um pedido as afrouxar, avise antes de fazer.
- Os dados das duas linhas são separados: a Safe só lê os dados do main.
- Toda mudança publicada muda o texto de versão (`?v=`, rodapé, título e nome do cache em `sw.js`) e ganha uma linha no histórico.
