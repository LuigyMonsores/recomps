// ============================================================
// Recomps — proxy do SteamGridDB (Cloudflare Worker)
// ============================================================
// O que é: um intermediário gratuito que resolve o bloqueio de
// CORS. O navegador não deixa o site (luigymonsores.github.io)
// buscar capas/logos direto na API do SteamGridDB, porque a API
// não devolve o cabeçalho Access-Control-Allow-Origin. Este
// worker recebe o pedido do site, repassa para o SteamGridDB e
// devolve a resposta com a permissão que o navegador exige.
//
// Chaves: nenhuma chave fica armazenada aqui. Cada visitante usa
// a própria chave do SteamGridDB (botão "Chave" no site); ela só
// passa por este worker no cabeçalho Authorization, a caminho da
// API, e nunca é guardada nem registrada em log.
//
// Segurança: só aceita GET/OPTIONS, só repassa caminhos /api/v2/
// e só libera leitura para a origem do site (Access-Control-
// Allow-Origin fixo), para ninguém usar este worker como proxy
// grátis em outro site.
//
// Como publicar: veja a seção do proxy no README.md do site.
// ============================================================

const ALLOWED_ORIGIN = 'https://luigymonsores.github.io';
const UPSTREAM = 'https://www.steamgriddb.com';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Vary': 'Origin'
  };
}

function textResponse(body, status) {
  return new Response(body, {
    status: status,
    headers: Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, corsHeaders())
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Preflight do navegador (por causa do cabeçalho Authorization).
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: Object.assign({
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization',
          'Access-Control-Max-Age': '86400'
        }, corsHeaders())
      });
    }

    if (request.method !== 'GET') {
      return textResponse('Método não permitido: só GET.', 405);
    }

    // Só a API do SteamGridDB passa por aqui — nada de proxy genérico.
    if (!url.pathname.startsWith('/api/v2/')) {
      return textResponse('Não encontrado.', 404);
    }

    const headers = {};
    const authorization = request.headers.get('Authorization');
    if (authorization) headers['Authorization'] = authorization;

    let upstream;
    try {
      upstream = await fetch(UPSTREAM + url.pathname + url.search, {
        method: 'GET',
        headers: headers
      });
    } catch (e) {
      return textResponse('Falha ao falar com o SteamGridDB.', 502);
    }

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    responseHeaders.set('Vary', 'Origin');

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  }
};
