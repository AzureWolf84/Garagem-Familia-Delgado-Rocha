# Duas linhas de desenvolvimento

| Linha | Branch | Versão | Quando usar |
|---|---|---|---|
| Main | `main` | `x.y.z` | **Padrão**: todo pedido de mudança |
| Safe | `safe-branch` | `SAFE-x.y.z` | Só quando o dono do app disser que é na Safe |

- As duas estão no ar ao mesmo tempo (`.github/workflows/pages.yml`): o main na raiz do site e a Safe em `/safe/`.
- **Pendente, adiado pelo dono (voltar depois):** trocar a origem do Pages para "GitHub Actions". Enquanto for por branch, a publicação automática do main disputa com o fluxo "Publicar o site" e pode apagar o `/safe/`: depois de publicar em qualquer das linhas, rodar o fluxo de novo (`gh api -X POST repos/AzureWolf84/Garagem-Familia-Delgado-Rocha/actions/workflows/pages.yml/dispatches -f ref=main`) e conferir `/safe/`.
- Sem indicação no pedido, trabalhe no `main` como de costume e não abra nem altere o `safe-branch`.
- Não leve mudanças de uma linha para a outra sem pedido.
- Publicar no `main` exige permissão a cada versão.
- Toda mudança publicada no app muda o texto de versão (`?v=`, rodapé, título e nome do cache em `sw.js`).

## Só para pedidos na Safe

- Leia antes `docs/HISTORICO.md` e `docs/superpowers/specs/2026-12-28-safe-branch-design.md` (existem no `safe-branch`).
- Se um pedido afrouxar essas regras de segurança, avise antes de fazer.
- Os dados são separados: a Safe só lê os dados do main.
- Ao publicar, acrescente uma linha em `docs/HISTORICO.md`.

Histórico do main: `git log main`.
