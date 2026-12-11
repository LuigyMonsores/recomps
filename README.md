# Recomps — site estático (GitHub Pages)

O app Recomps como site 100% estático, sem servidor: as abas
**Recentes** e **SoreS** lendo a planilha Recomps **ao vivo** a cada
abertura, com link público para compartilhar com qualquer pessoa.

## O que tem aqui

| Arquivo | O que é |
|---|---|
| `index.html` | Estrutura da página. |
| `style.css` | Visual (igual ao app: Recentes, SoreS, grade 244×137, fileira por geração). |
| `app.js` | Lógica: lê a planilha, monta os itens, busca capas/logos. |
| `config.js` | ID da planilha. A chave do SteamGridDB **não** vai aqui: cada visitante usa a própria pelo botão **Chave** do site. |
| `manifest.json` | O que não vive na planilha: plataforma original de cada jogo, datas de chegada, URLs conhecidas e cache/overrides de capas. |
| `assets/tiles/` | Os 30 azulejos das plataformas (256×256). |
| `.nojekyll` | Diz ao GitHub Pages para servir os arquivos como estão. |

## Como funciona

- **Dados ao vivo:** o site lê as abas `Página1` e
  `Data de lançamento` da planilha pelo endpoint gviz JSON do Google
  Sheets. Edição na planilha aparece no próximo carregamento (o
  Google pode levar alguns minutos para refletir a mudança).
- **Link do projeto:** vem da coluna auxiliar **E "URL"** da aba
  `Página1` (URL crua do projeto). Os 51 itens atuais já têm a URL
  guardada no `manifest.json`, então funcionam mesmo sem a coluna;
  para jogos novos, cole a URL crua na coluna E ou peça para
  atualizar o `manifest.json`.
- **Plataforma original e data de chegada:** vêm do `manifest.json`
  (chave `"Jogo||Projeto"`, projeto como aparece na planilha; `--` =
  projeto sem nome). Jogo novo sem entrada aparece só em "Todas" e
  sem data (fica depois na Recentes, na ordem da planilha) — nada é
  inventado.
- **Capas e logos (BYOK — cada um com a sua chave):** nenhuma chave
  fica no repositório. Cada visitante pode tocar no botão **Chave**
  no topo do site e colar a **própria** chave do SteamGridDB; ela
  fica salva só no navegador dele (localStorage) e o navegador
  busca as artes direto na API (preferindo grade 16:9 de verdade e
  logo PNG), com cache local. A ordem de busca é: URLs do
  `manifest.json` → cache do navegador → busca ao vivo com a chave
  do visitante → cartão com o nome do jogo. E o dono pode
  pré-preencher as capas de todo mundo exportando o cache (passo 5).

## Instalação

### 1. Deixe a planilha visível por link (só leitura)

Na planilha **Recomps**: botão **Compartilhar** → em "Acesso geral",
troque para **"Qualquer pessoa com o link"** com papel **Leitor**.
Sem isso o site não consegue ler e mostra um aviso explicando.
Quem tiver o link da planilha consegue **ver** (não editar) as abas.

### 2. (Opcional, recomendado) Coluna E "URL" na Página1

Na aba `Página1`, escreva `URL` na célula **E1**. Para jogos novos,
cole na coluna E a URL crua do projeto (GitHub ou post do Reddit) —
é ela que vira o link clicável no detalhe. Os 51 atuais já estão
cobertos pelo `manifest.json`.

### 3. Crie o repositório no GitHub

1. Crie uma conta em [github.com](https://github.com), se ainda não tiver.
2. **New repository** → nome sugerido: `recomps` → **Public** →
   **Create repository**.
3. Na página do repositório, **uploading an existing file** (ou
   **Add file → Upload files**) e arraste **todo o conteúdo desta
   pasta** — incluindo a pasta `assets` inteira — para a área de
   upload. Confirme com **Commit changes**.

### 4. Ative o GitHub Pages

No repositório: **Settings → Pages** → em "Build and deployment",
**Source: Deploy from a branch**, branch **main**, pasta **/ (root)**
→ **Save**. Em 1–2 minutos o site fica no ar em
`https://SEU-USUARIO.github.io/recomps/`.

### 5. Capas: cada visitante usa a própria chave (BYOK)

Nenhuma chave sua fica exposta no repositório. Funciona assim:

- **Visitante:** toca no botão **Chave** no topo do site e cola a
  **própria** chave do SteamGridDB (grátis em
  [steamgriddb.com](https://www.steamgriddb.com) → **Preferences →
  API**). A chave fica salva só no navegador dele e as capas
  carregam na hora. Quem não colocar chave vê as capas do
  `manifest.json` ou, sem elas, cartões com o nome do jogo.
- **Você (dono), para pré-preencher as capas de todo mundo:**
  1. Abra o site publicado e coloque a **sua** chave no botão
     **Chave**. Espere as capas carregarem (elas ficam em cache no
     seu navegador).
  2. No mesmo painel, clique em **Exportar cache de artes**. Baixa
     um `manifest.json` atualizado, com o `artCache` preenchido —
     plataformas, URLs e overrides atuais são preservados.
  3. No repositório, substitua o `manifest.json` pelo baixado
     (**Add file → Upload files** ou pelo lápis de editar colando o
     conteúdo) e **Commit changes**.
  4. Pronto: todo visitante passa a ver as capas sem precisar de
     chave. Repita quando entrarem jogos novos e você quiser as
     capas deles pré-preenchidas.

> Não cole chave nenhuma no `config.js`: ele é público e qualquer
> visitante poderia copiá-la. O campo `STEAMGRID_KEY` existe só
> como último recurso e deve ficar vazio.

### 6. Arte da caixa de SNES do Aladdin (opcional)

No `manifest.json`, em `"coverOverrides"`, cole a URL da arte da
caixa de SNES no lugar do `""` do `"Aladdin"`. O override ganha da
busca automática.

## Quando chegarem jogos novos

O jogo novo já aparece sozinho (a planilha é lida ao vivo). Para ele
entrar na plataforma certa da SoreS e no topo da Recentes, adicione
duas linhas no `manifest.json` (pelo lápis de editar no GitHub):

```json
"originalPlatforms": {
  "Nome do Jogo||nome-do-projeto": "PlayStation 2"
},
"arrivals": {
  "Nome do Jogo||nome-do-projeto": "2026-12-12"
}
```

E garanta o link: URL crua na coluna E da `Página1` **ou** uma
entrada em `"projectUrls"` no manifest. Ou simplesmente peça para o
Muse atualizar o manifest quando a lista diária entrar.

## Limitações honestas

- **Nenhuma chave fica no repositório**: cada visitante usa a
  própria chave pelo botão **Chave**, guardada só no navegador
  dele. A única forma de uma chave ficar visível é o dono preencher
  o `STEAMGRID_KEY` do `config.js` — não recomendado, deixe vazio.
  Quem não colocar chave vê as capas do `manifest.json` (se o dono
  exportou o cache) ou cartões com o nome do jogo.
- **Datas de chegada não são automáticas**: jogo novo só ganha data
  quando alguém adiciona no `manifest.json`. Sem data, ele fica
  depois dos datados na Recentes.
- **A planilha precisa estar visível por link** (só leitura). Quem
  tiver o link da planilha vê as abas; edição continua só sua.
- **Capas dependem do navegador do visitante**: a busca no
  SteamGridDB é feita direto do navegador dele, com cache local.
  Se a chave for recusada ou o navegador bloquear, o site mostra um
  aviso e usa o manifest ou o nome do jogo — o resto funciona.
- **Fun Tracks** está sem plataforma original no manifest (aparece
  só em "Todas"). PS5, Switch 2 e Navegador usam glifo
  monocromático, sem azulejo, igual ao app.
- Abrir o `index.html` direto do disco (`file://`) pode falhar ao
  ler o `manifest.json`; teste pelo GitHub Pages ou por um servidor
  local simples.
