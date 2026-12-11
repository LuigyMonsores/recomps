// ============================================================
// Recomps — configuração do site (edite aqui)
// ============================================================
// Este arquivo fica público no GitHub Pages: qualquer pessoa que
// abrir o site consegue ver o conteúdo dele. Por isso:
//
// - SHEET_ID: é só o identificador da planilha (não é segredo).
//   A planilha precisa estar compartilhada como "qualquer pessoa
//   com o link pode ver" (só leitura) para o site conseguir ler.
// - STEAMGRID_KEY: use uma SEGUNDA chave do SteamGridDB, gerada
//   só para este site. Ela fica visível no código e qualquer
//   pessoa pode copiá-la — se isso acontecer, revogue a chave no
//   SteamGridDB e gere outra. NÃO cole aqui a chave principal
//   que você usa no app. Se deixar vazio, o site usa as URLs de
//   capa/logo do manifest.json (e, sem elas, mostra o nome do
//   jogo no lugar da capa).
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
