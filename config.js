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
// ============================================================

window.RECOMPS_CONFIG = {
  SHEET_ID: '1A0n8cBHN7kpUGKtTKI-iKGFqi2KU8IP8i7tp2Xh4B4A',
  STEAMGRID_KEY: '',
  SHEET_MAIN: 'Página1',
  SHEET_DATES: 'Data de lançamento',
  // Quantos jogos buscar capa/logo no SteamGridDB por abertura da
  // página (o resultado fica em cache no navegador do visitante).
  MAX_ART_FETCH_PER_LOAD: 60
};
