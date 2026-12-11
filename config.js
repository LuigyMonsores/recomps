// ============================================================
// Recomps — configuração do site (edite aqui)
// ============================================================
// Este arquivo fica público no GitHub Pages: qualquer pessoa que
// abrir o site consegue ver o conteúdo dele. Por isso:
//
// - SHEET_ID: é só o identificador da planilha (não é segredo).
//   A planilha precisa estar compartilhada como "qualquer pessoa
//   com o link pode ver" (só leitura) para o site conseguir ler.
// - STEAMGRID_KEY: deixe VAZIO. O caminho normal é cada visitante
//   usar a PRÓPRIA chave do SteamGridDB pelo botão "Chave" no
//   topo do site — ela fica salva só no navegador dele
//   (localStorage) e nenhuma chave fica exposta no repositório.
//   Preencher uma chave aqui a expõe publicamente para qualquer
//   visitante copiar (não recomendado). Sem chave nenhuma, o site
//   usa as URLs de capa/logo do manifest.json e, sem elas, mostra
//   o nome do jogo no lugar da capa.
// - PROXY_URL: endereço do seu proxy Cloudflare Worker (veja o
//   worker.js e a seção do proxy no README). Sem ele, o navegador
//   bloqueia a busca de capas/logos por CORS, mesmo com a chave
//   certa — a API do SteamGridDB não libera chamada direta do
//   navegador. O proxy não guarda chave nenhuma: a chave de cada
//   visitante só passa por ele a caminho da API.
// ============================================================

window.RECOMPS_CONFIG = {
  SHEET_ID: '1A0n8cBHN7kpUGKtTKI-iKGFqi2KU8IP8i7tp2Xh4B4A',
  STEAMGRID_KEY: '',
  // Ex.: 'https://recomps-proxy.SEUUSUARIO.workers.dev' (sem barra
  // no final). Deixe vazio só se ainda não criou o proxy.
  PROXY_URL: 'https://recomps-proxy.luigydonascimento.workers.dev/',
  SHEET_MAIN: 'Página1',
  SHEET_DATES: 'Data de lançamento',
  // Quantos jogos buscar capa/logo no SteamGridDB por abertura da
  // página (o resultado fica em cache no navegador do visitante).
  MAX_ART_FETCH_PER_LOAD: 60
};
