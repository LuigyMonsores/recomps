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
| `config.js` | **Você edita aqui**: ID da planilha e a chave do SteamGridDB do site. |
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
- **Capas e logos:** se a chave do SteamGridDB estiver no
  `config.js`, o navegador do visitante busca direto na API
  (preferindo grade 16:9 de verdade e logo PNG) e guarda em cache
  no navegador dele. Sem chave, valem as URLs do `manifest.json`;
  sem nenhuma das duas, o cartão mostra o nome do jogo.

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

### 5. Gere a segunda chave do SteamGridDB (para as capas)

1. Entre em [steamgriddb.com](https://www.steamgriddb.com) →
   **Preferences → API** → gere uma **nova** chave, só para o site.
2. No repositório, abra `config.js`, clique no lápis (editar) e
   cole a chave em `STEAMGRID_KEY: '...'`. **Commit changes.**

> ⚠️ A chave fica **visível no código** para qualquer visitante —
> por isso ela tem que ser uma segunda chave, separada da que você
> usa no app. Se alguém abusar dela, revogue no SteamGridDB e gere
> outra. Sem chave, o site funciona igual, só sem buscar capas
> novas (usa o `manifest.json` ou o nome do jogo).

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

- **A chave do SteamGridDB fica visível** no `config.js` (revogável;
  use uma segunda chave só para o site).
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
