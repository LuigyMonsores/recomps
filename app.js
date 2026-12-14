(function () {
  'use strict';

  // ---------- Estado ----------
  var DATA = null;
  var state = { tab: 'recentes', platform: 'Todas', selected: null, search: '', franchise: '', port: '' };

  // Escolhas manuais de arte (pop-up de configurações do
  // detalhe), por jogo+projeto:
  // { "Jogo||Projeto": { cover, square, icon, coverPos,
  //                      sgdb, sgdbOptions } }.
  // sgdb é o título do SteamGridDB escolhido à mão na pesquisa
  // do pop-up ({ id, name }) quando a busca automática pelo
  // nome do jogo não encontra (ou encontra o título errado);
  // sgdb null = voltou à busca automática pelo nome.
  // sgdbOptions guarda as listas ranqueadas desse título
  // ({ covers, squares, icons }) para o pop-up reabrir já com
  // as opções dele, mesmo sem chave.
  // Campo com URL = arte escolhida à mão; campo vazio ('') =
  // voltou ao automático (vale também para desfazer uma escolha
  // manual vinda do manifest exportado). No ícone, o valor
  // 'none' = nenhum ícone (esconde o ícone ao lado do título).
  // coverPos é o
  // reposicionamento da arte retangular dentro do quadro 16:9,
  // { x, y } em % (object/background-position; 50/50 = centro);
  // coverPos null = centralizado à mão, desfazendo um
  // reposicionamento vindo do manifest. Vive no localStorage
  // deste navegador; o Exportar cache de artes leva as escolhas
  // para o manifest (artCache.manual) para os outros visitantes.
  var MANUAL_ART_KEY = 'recomps-art-manual-v1';
  function readManualArt() {
    try { return JSON.parse(localStorage.getItem(MANUAL_ART_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function writeManualArt(map) {
    try { localStorage.setItem(MANUAL_ART_KEY, JSON.stringify(map)); } catch (e) { /* sem armazenamento */ }
  }
  // Escolha manual vigente de um campo ('cover'/'square'/'icon'):
  // a local manda; sem registro local, vale a do manifest.
  function effectiveManualArt(it, field) {
    var local = readManualArt()[it.id];
    if (local && Object.prototype.hasOwnProperty.call(local, field)) {
      return local[field] || '';
    }
    return (it.manifestManual && it.manifestManual[field]) || '';
  }
  // Reposicionamento da arte retangular: normaliza { x, y } em
  // % para 0–100; centro (50/50) e valor inválido viram null,
  // que é "sem reposicionamento".
  function normalizeCoverPos(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var x = Number(raw.x), y = Number(raw.y);
    if (!isFinite(x) || !isFinite(y)) return null;
    x = Math.round(Math.min(100, Math.max(0, x)) * 10) / 10;
    y = Math.round(Math.min(100, Math.max(0, y)) * 10) / 10;
    if (x === 50 && y === 50) return null;
    return { x: x, y: y };
  }
  // Reposicionamento vigente: o local manda (null local =
  // centralizado à mão); sem registro local, vale o do manifest.
  function effectiveCoverPos(it) {
    var local = readManualArt()[it.id];
    if (local && Object.prototype.hasOwnProperty.call(local, 'coverPos')) {
      return normalizeCoverPos(local.coverPos);
    }
    return normalizeCoverPos(it.manifestManual && it.manifestManual.coverPos);
  }
  function coverPosOrCenter(it) {
    return effectiveCoverPos(it) || { x: 50, y: 50 };
  }
  // Título do SteamGridDB escolhido à mão na pesquisa do
  // pop-up: normaliza { id, name }; id inválido vira null,
  // que é "sem título manual" (busca automática pelo nome).
  function normalizeSgdbTitle(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var id = Number(raw.id);
    if (!isFinite(id) || id <= 0) return null;
    return { id: Math.round(id), name: String(raw.name || '') };
  }
  // Título manual vigente: o local manda (null local = voltou
  // à busca pelo nome, desfazendo um título vindo do manifest);
  // sem registro local, vale o do manifest exportado.
  function effectiveSgdbTitle(it) {
    var local = readManualArt()[it.id];
    if (local && Object.prototype.hasOwnProperty.call(local, 'sgdb')) {
      return normalizeSgdbTitle(local.sgdb);
    }
    return normalizeSgdbTitle(it.manifestManual && it.manifestManual.sgdb);
  }
  // Listas ranqueadas do título manual: só URLs, sem repetir,
  // nos mesmos tetos da busca automática.
  function normalizeSgdbOptions(raw) {
    if (!raw || typeof raw !== 'object') return null;
    function clean(list, max) {
      var seen = {};
      return (Array.isArray(list) ? list : []).filter(function (u) {
        if (!u || typeof u !== 'string' || seen[u]) return false;
        seen[u] = true;
        return true;
      }).slice(0, max);
    }
    var out = {
      covers: clean(raw.covers, 8),
      squares: clean(raw.squares, 8),
      icons: clean(raw.icons, 12)
    };
    if (!out.covers.length && !out.squares.length && !out.icons.length) return null;
    return out;
  }
  function effectiveSgdbOptions(it) {
    var local = readManualArt()[it.id];
    if (local && Object.prototype.hasOwnProperty.call(local, 'sgdbOptions')) {
      return normalizeSgdbOptions(local.sgdbOptions);
    }
    return normalizeSgdbOptions(it.manifestManual && it.manifestManual.sgdbOptions);
  }
  // Quanto da imagem sobra fora do quadro em cada eixo quando
  // ela cobre o quadro inteiro (object-fit: cover). É essa
  // sobra que o arrastar desliza; eixo sem sobra não se move.
  function coverOverflow(frameW, frameH, natW, natH) {
    if (!frameW || !frameH || !natW || !natH) return { x: 0, y: 0 };
    var scale = Math.max(frameW / natW, frameH / natH);
    return {
      x: Math.max(0, natW * scale - frameW),
      y: Math.max(0, natH * scale - frameH)
    };
  }
  // Arrastar a imagem dx/dy px dentro do quadro: puxar para a
  // direita mostra mais do lado esquerdo, ou seja, a posição em
  // % diminui na proporção da sobra daquele eixo.
  function coverPosFromDrag(start, dx, dy, overflow) {
    var x = overflow.x > 0 ? start.x - dx / overflow.x * 100 : start.x;
    var y = overflow.y > 0 ? start.y - dy / overflow.y * 100 : start.y;
    return normalizeCoverPos({ x: x, y: y }) || { x: 50, y: 50 };
  }

  // Aplica as escolhas manuais por cima da resolução automática
  // (manifest, cache, repetidos com capa diferente, busca ao
  // vivo). Antes de sobrescrever, guarda o valor automático de
  // cada campo para o "Automático" do pop-up restaurar sem
  // precisar buscar de novo. Outras ocorrências do mesmo jogo
  // não são tocadas: a capa diferente automática delas fica.
  function applyManualArt(items) {
    var local = readManualArt();
    (items || []).forEach(function (it) {
      ['cover', 'square', 'icon'].forEach(function (field) {
        var entry = local[it.id];
        var url;
        if (entry && Object.prototype.hasOwnProperty.call(entry, field)) {
          url = entry[field] || '';
        } else {
          url = (it.manifestManual && it.manifestManual[field]) || '';
        }
        if (!url) {
          // Sem escolha manual: o valor atual é o automático.
          it['_auto_' + field] = it[field] || '';
          return;
        }
        if (it[field] && it[field] !== url) it['_auto_' + field] = it[field];
        else if (!Object.prototype.hasOwnProperty.call(it, '_auto_' + field)) {
          it['_auto_' + field] = '';
        }
        // Ícone 'none' = nenhum ícone: esconde, guardando o
        // automático capturado acima para o "Automático" voltar.
        it[field] = (field === 'icon' && url === 'none') ? '' : url;
      });
    });
  }

  // Arte automática vinda do título manual do SteamGridDB:
  // quem escolheu um título na pesquisa do pop-up espera que a
  // capa continue vindo dele, então a melhor arte de cada
  // formato vira o automático deste jogo+projeto (as listas
  // também alimentam as opções do pop-up). Escolha manual de
  // arte continua ganhando: applyManualArt roda depois e
  // captura este valor como o automático do "Automático".
  function applySgdbTitleArt(items) {
    (items || []).forEach(function (it) {
      if (!effectiveSgdbTitle(it)) return;
      var options = effectiveSgdbOptions(it);
      if (!options) return;
      if (options.covers.length) {
        it.coverAlts = options.covers.slice();
        if (!effectiveManualArt(it, 'cover')) it.cover = options.covers[0];
      }
      if (options.squares.length) {
        it.squareAlts = options.squares.slice();
        if (!effectiveManualArt(it, 'square')) it.square = options.squares[0];
      }
      if (options.icons.length) {
        it.iconAlts = options.icons.slice();
        if (!effectiveManualArt(it, 'icon')) it.icon = options.icons[0];
      }
    });
  }

  // ---------- Utilidades ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function sortKey(name) { return String(name || '').replace(/^the\s+/i, '').toLowerCase(); }
  function byId(id) {
    for (var i = 0; i < DATA.items.length; i++) if (DATA.items[i].id === id) return DATA.items[i];
    return null;
  }

  // ---------- Ícones de plataforma (port) — SVG monocromáticos inline ----------
  // Aproximações simples dos glifos de marca; o nome vai no tooltip.
  function portIconSVG(name) {
    var n = String(name || '').toLowerCase();
    var inner = '';
    if (n.indexOf('windows') !== -1) {
      inner = '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>';
    } else if (n.indexOf('apple tv') !== -1) {
      inner = '<rect x="2" y="6" width="20" height="12" rx="2"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/>';
    } else if (n.indexOf('macos') !== -1 || n === 'apple' || n.indexOf('ios') !== -1) {
      inner = '<path d="M16.7 12.9c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.9-1.6 0-3.1 1-4 2.4-1.7 2.9-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.6-1-2.7-3.7zM14.2 5.6c.7-.8 1.1-1.9 1-3-1 0-2.1.6-2.8 1.4-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.8-1.4z" fill="currentColor" stroke="none"/>';
    } else if (n.indexOf('linux') !== -1) {
      inner = '<path d="M5 6l5 4-5 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="13" y1="15" x2="20" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
    } else if (n.indexOf('android') !== -1) {
      inner = '<rect x="5" y="9" width="14" height="9" rx="3" fill="currentColor" stroke="none"/><line x1="8" y1="4" x2="10" y2="8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="16" y1="4" x2="14" y2="8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9.5" cy="12.5" r="1" fill="#17171f"/><circle cx="14.5" cy="12.5" r="1" fill="#17171f"/>';
    } else if (n.indexOf('steam deck') !== -1) {
      inner = '<rect x="2" y="7" width="20" height="11" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="12.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="16" cy="12.5" r="1.4" fill="currentColor" stroke="none"/>';
    } else if (n.indexOf('steam') !== -1) {
      inner = '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><circle cx="18.5" cy="7.5" r="1.6" fill="currentColor" stroke="none"/>';
    } else if (n.indexOf('switch') !== -1) {
      inner = '<rect x="4" y="4" width="6" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="4" width="6" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="17" cy="15" r="1.2" fill="currentColor" stroke="none"/>';
    } else if (n.indexOf('3ds') !== -1) {
      inner = '<rect x="5" y="3" width="14" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="5" y="13" width="14" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>';
    } else if (n === 'psp') {
      inner = '<rect x="2" y="7" width="20" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>';
    } else if (n.indexOf('navegador') !== -1) {
      inner = '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="1.6"/>';
    } else {
      inner = '<rect x="2" y="7" width="20" height="11" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="12.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="16" cy="12.5" r="1.4" fill="currentColor" stroke="none"/>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><title>' + esc(name) + '</title>' + inner + '</svg>';
  }
  function portIconsHTML(platforms) {
    return (platforms || []).map(function (p) {
      return '<span title="' + esc(p) + '">' + portIconSVG(p) + '</span>';
    }).join('');
  }

  // ---------- Glifos da fileira (PS5, Navegador, N-Gage e futuras) ----------
  function railGlyphHTML(platform) {
    if (platform === 'PlayStation 5') {
      return '<div class="glyph" title="PlayStation 5"><span>PS5</span></div>';
    }
    if (platform === 'Nintendo Switch 2') {
      return '<div class="glyph" title="Nintendo Switch 2">' +
        '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="6" height="16" rx="3" stroke="currentColor" stroke-width="2"/><rect x="14" y="4" width="6" height="16" rx="3" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="9" r="1.2" fill="currentColor"/><circle cx="17" cy="15" r="1.2" fill="currentColor"/></svg></div>';
    }
    if (platform === 'Navegador') {
      return '<div class="glyph" title="Navegador">' +
        '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="4" ry="9" stroke="currentColor" stroke-width="1.6"/><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="1.6"/></svg></div>';
    }
    var labels = { 'Nokia N-Gage': 'N-Gage' };
    var label = labels[platform] || platform;
    var size = label.length <= 4 ? 20 : (label.length <= 6 ? 16 : 13);
    return '<div class="glyph" title="' + esc(platform) +
      '"><span style="font-size:' + size + 'px">' + esc(label) + '</span></div>';
  }

  // ---------- Relógio ----------
  function tickClock() {
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var mo = String(d.getMonth() + 1).padStart(2, '0');
    $('clock').textContent = hh + ':' + mm + ' | ' + dd + '/' + mo;
  }
  setInterval(tickClock, 1000);
  tickClock();

  // ---------- Dados (site estático, sem servidor) ----------
  // A coleção é lida ao vivo da planilha pelo endpoint gviz JSON do
  // Google Sheets. A planilha precisa estar compartilhada como
  // "qualquer pessoa com o link pode ver" (só leitura). O que não
  // vive na planilha (plataforma original, data de chegada, URLs
  // conhecidas, cache/override de capas) vem do manifest.json.
  // Jogos novos sem entrada no manifest aparecem só em "Todas" e
  // sem data — nada é inventado.
  var CONFIG = window.RECOMPS_CONFIG || {};
  var MANIFEST = { originalPlatforms: {}, arrivals: {}, projectUrls: {}, artCache: {}, coverOverrides: {}, logoOverrides: {} };

  // Fileira de plataformas originais, em ordem de geração: "Todas"
  // em primeiro, "Windows" em segundo, depois da mais antiga para a
  // mais nova; "Android" e "Navegador" por último. Plataformas do
  // pacote sem jogos só aparecem quando um jogo delas entrar.
  // Plataformas sem PNG no pacote (PS5, Navegador): glifo de
  // texto. Os demais azulejos vieram do pacote do Luigy (último
  // lote em 14/12/2026: Xbox, MS-DOS, Amiga, Apple II, iOS,
  // J2ME, Neo Geo, Nokia Series 40, Sega 32X, Switch 2 e N-Gage).
  var PLATFORMS = [
    { name: 'Todas', file: 'Todos.png' },
    { name: 'Windows', file: 'Windows.png' },
    { name: 'Arcade', file: 'arcade.png' },
    { name: 'Apple II', file: 'Apple II.png' },
    { name: 'MS-DOS', file: 'MS-DOS.png' },
    { name: 'Famicom', file: 'Famicom.png' },
    { name: 'Amiga', file: 'Amiga.png' },
    { name: 'PC Engine', file: 'PC Engine.png' },
    { name: 'Mega Drive', file: 'Sega Mega Drive.png' },
    { name: 'Game Boy', file: 'Gameboy.png' },
    { name: 'Super Nintendo', file: 'Super Famicom.png' },
    { name: 'Neo Geo', file: 'Neo Geo.png' },
    { name: 'Game Gear', file: 'Sega Game Gear.png' },
    { name: 'Saturn', file: 'Sega Saturn.png' },
    { name: 'Sega 32X', file: 'Sega 32X.png' },
    { name: 'PlayStation', file: 'PlayStation.png' },
    { name: 'Nintendo 64', file: 'Nintendo 64.png' },
    { name: 'Game Boy Color', file: 'Gameboy Color.png' },
    { name: 'Dreamcast', file: 'Sega Dreamcast.png' },
    { name: 'Neo Geo Pocket Color', file: 'SNK Neo Geo Pocket Color.png' },
    { name: 'J2ME', file: 'J2ME.png' },
    { name: 'Nokia Series 40', file: 'Nokia Series 40.png' },
    { name: 'PlayStation 2', file: 'PlayStation 2.png' },
    { name: 'Game Boy Advance', file: 'Gameboy Advance.png' },
    { name: 'GameCube', file: 'Nintendo GameCube.png' },
    { name: 'Xbox', file: 'Xbox.png' },
    { name: 'Nokia N-Gage', file: 'Nokia N-Gage.png' },
    { name: 'Nintendo DS', file: 'Nintendo DS.png' },
    { name: 'PSP', file: 'PlayStation Portable.png' },
    { name: 'Xbox 360', file: 'xbox-360.png' },
    { name: 'PlayStation 3', file: 'playstation-3.png' },
    { name: 'Wii', file: 'Nintendo Wii.png' },
    { name: 'WiiWare', file: 'Wiiwareiisu.png' },
    { name: 'iOS', file: 'iOS.png' },
    { name: 'Nintendo 3DS', file: 'Nintendo 3DS.png' },
    { name: 'PlayStation Vita', file: 'PlayStation VITA.png' },
    { name: 'Wii U', file: 'Nintendo Wii U.png' },
    { name: 'PlayStation 4', file: 'playstation-4.png' },
    { name: 'Nintendo Switch', file: 'Nintendo Switch.png' },
    { name: 'PlayStation 5', file: null },
    { name: 'Nintendo Switch 2', file: 'Nintendo Switch 2.png' },
    { name: 'Android', file: 'Android.png' },
    { name: 'Navegador', file: null }
  ];

  function itemKey(game, project) { return game + '||' + project; }

  // Versão extraída do nome do projeto, só o número (1.0, 2.0,
  // 1.0.5), sem prefixo "v"/"versão"/"atualização". Sem versão
  // identificável, volta vazio e o chip nem aparece no detalhe.
  function extractVersion(projectName) {
    var name = String(projectName || '');
    if (!name || name === '--') return '';
    var m = name.match(/atualiza(?:ç|c)[aã]o\s*(\d+(?:\.\d+)*)/i);
    if (m) return m[1];
    m = name.match(/v(\d+\.\d+(?:\.\d+)?)/i);
    if (m) return m[1];
    m = name.match(/(\d+\.\d+(?:\.\d+)?)/);
    if (m) return m[1];
    return '';
  }

  // "Windows, Linux, Steam Deck" -> lista. PC -> Windows, Apple
  // Silicon -> macOS, WebAssembly -> Navegador; "macOS & Linux" e
  // "Navegador / WebAssembly" viram dois itens; "—" vira vazio.
  function splitPlatforms(raw) {
    var s = String(raw || '').trim();
    if (!s || s === '—') return [];
    var out = [];
    s.split(',').forEach(function (part) {
      part.split(/[\/&]/).forEach(function (tok) {
        var t = tok.trim();
        if (!t) return;
        if (t === 'PC') t = 'Windows';
        else if (t === 'Apple Silicon') t = 'macOS';
        else if (t === 'WebAssembly') t = 'Navegador';
        if (out.indexOf(t) === -1) out.push(t);
      });
    });
    return out;
  }

  function gvizUrl(sheetName) {
    return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CONFIG.SHEET_ID || '') +
      '/gviz/tq?tqx=out:json&headers=1&sheet=' + encodeURIComponent(sheetName);
  }

  function parseGviz(text) {
    var start = text.indexOf('{');
    var end = text.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('resposta inesperada da planilha');
    var json = JSON.parse(text.slice(start, end + 1));
    if (!json.table) throw new Error('a planilha não devolveu a tabela');
    var labels = (json.table.cols || []).map(function (c) { return String(c.label || '').trim(); });
    return (json.table.rows || []).map(function (row) {
      var obj = {};
      (row.c || []).forEach(function (cell, i) {
        var label = labels[i] || ('col' + i);
        var v = cell ? (cell.v != null ? cell.v : (cell.f != null ? cell.f : '')) : '';
        obj[label] = v;
      });
      return obj;
    });
  }

  // fetch() primeiro; se o navegador bloquear (CORS/rede), tenta
  // JSONP via <script> com responseHandler do gviz.
  function fetchSheet(sheetName) {
    return fetch(gvizUrl(sheetName), { cache: 'no-store' })
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.text();
      })
      .then(parseGviz)
      .catch(function () { return fetchSheetJsonp(sheetName); });
  }

  function fetchSheetJsonp(sheetName) {
    return new Promise(function (resolve, reject) {
      var cb = 'recompsGviz_' + Math.random().toString(36).slice(2);
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () { finish(new Error('tempo esgotado')); }, 15000);
      function finish(err, value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        if (err) reject(err); else resolve(value);
      }
      window[cb] = function (json) {
        try {
          if (!json || !json.table) throw new Error('a planilha não devolveu a tabela');
          var labels = (json.table.cols || []).map(function (c) { return String(c.label || '').trim(); });
          finish(null, (json.table.rows || []).map(function (row) {
            var obj = {};
            (row.c || []).forEach(function (cell, i) {
              obj[labels[i] || ('col' + i)] = cell ? (cell.v != null ? cell.v : (cell.f != null ? cell.f : '')) : '';
            });
            return obj;
          }));
        } catch (e) { finish(e); }
      };
      script.onerror = function () { finish(new Error('não consegui falar com a planilha')); };
      script.src = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CONFIG.SHEET_ID || '') +
        '/gviz/tq?tqx=out:json;responseHandler:' + cb + '&headers=1&sheet=' + encodeURIComponent(sheetName);
      document.head.appendChild(script);
    });
  }

  function cellText(row, names) {
    for (var i = 0; i < names.length; i++) {
      if (row[names[i]] != null && String(row[names[i]]).trim() !== '') return String(row[names[i]]).trim();
    }
    return '';
  }

  // Normaliza a data de chegada para AAAA-MM-DD (ordenável como
  // texto). Aceita o formato do gviz para células de data
  // (Date(ano,mês-1,dia)), dd/mm/aaaa da planilha e AAAA-MM-DD do
  // manifest. Sem data reconhecível, devolve null — nada é inventado.
  function normalizeArrival(raw) {
    if (raw == null) return null;
    var s = String(raw).trim();
    if (!s) return null;
    var m = s.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})/);
    if (m) {
      return m[1] + '-' + String(Number(m[2]) + 1).padStart(2, '0') + '-' +
        String(Number(m[3])).padStart(2, '0');
    }
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
      return m[3] + '-' + String(Number(m[2])).padStart(2, '0') + '-' +
        String(Number(m[1])).padStart(2, '0');
    }
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
      return m[1] + '-' + String(Number(m[2])).padStart(2, '0') + '-' +
        String(Number(m[3])).padStart(2, '0');
    }
    return null;
  }

  function buildItems(mainRows) {
    var items = [];
    var byKey = {};
    function addOrMerge(game, project, url, franchise, year, platformsRaw, arrivalRaw, originalRaw) {
      var key = itemKey(game, project);
      var it = byKey[key];
      if (!it) {
        var art = (MANIFEST.artCache || {})[game] || {};
        it = {
          id: key,
          game: game,
          project: project,
          projectDisplay: project === '--' ? '—' : project,
          // A coluna Link do projeto da planilha manda; o
          // manifest é reserva. Jogo novo arquivado com o link
          // já tem botão de projeto sem manifest novo.
          projectUrl: url || (MANIFEST.projectUrls || {})[key] || '',
          franchise: franchise || '',
          year: year || '—',
          platforms: splitPlatforms(platformsRaw),
          version: extractVersion(project),
          // A coluna Plataforma original da planilha manda; o
          // manifest é reserva. Jogo novo anotado na planilha já
          // aparece na fileira certa sem manifest novo.
          original: originalRaw || (MANIFEST.originalPlatforms || {})[key] || '',
          // A coluna Chegada da planilha manda; o manifest é reserva.
          arrival: normalizeArrival(arrivalRaw) ||
            normalizeArrival((MANIFEST.arrivals || {})[key]),
          // Capa primária e alternativas ranqueadas (manifest).
          // Jogo repetido na coleção (mesmo nome, projetos
          // diferentes) usa uma capa diferente por ocorrência:
          // a 1ª fica com a primária, a 2ª com a próxima melhor,
          // e assim por diante. A capa final de cada item é
          // resolvida no fim de buildItems/ensureArt.
          coverPrimary: (MANIFEST.coverOverrides || {})[game] || art.cover || '',
          coverAlts: (art.covers || []).filter(function (u) { return !!u; }),
          cover: '',
          // Imagem quadrada específica do SteamGridDB (cartões
          // da Recentes) e ícone do jogo (ao lado do título no
          // detalhe), do manifest quando já exportados.
          squarePrimary: art.square || ((art.squares || [])[0] || ''),
          squareAlts: (art.squares || []).filter(function (u) { return !!u; }),
          square: '',
          // Escolha manual exportada no manifest (artCache.manual,
          // por projeto): visitante sem chave vê a mesma arte.
          manifestManual: (art.manual && art.manual[project]) || null,
          icon: art.icon || ((art.icons || [])[0] || ''),
          // Alternativas de ícone ranqueadas (manifest), para a
          // seção Ícone do pop-up de configurações da arte.
          iconAlts: (art.icons || []).filter(function (u) { return !!u; }),
          dupIndex: 0,
          dupCount: 1,
          logo: (MANIFEST.logoOverrides || {})[game] || art.logo || ''
        };
        byKey[key] = it;
        items.push(it);
      } else {
        if (!it.projectUrl && url) it.projectUrl = url;
        if ((!it.year || it.year === '—') && year && year !== '—') it.year = year;
        if (!it.franchise && franchise) it.franchise = franchise;
        if (!it.platforms.length && platformsRaw) it.platforms = splitPlatforms(platformsRaw);
        var sheetArrival = normalizeArrival(arrivalRaw);
        if (sheetArrival) it.arrival = sheetArrival;
        if (originalRaw) it.original = originalRaw;
      }
      return it;
    }
    // Aba única: tudo vem da Página1, incluindo o ano da
    // coluna Lançamento (em branco quando desconhecido).
    mainRows.forEach(function (row) {
      var game = cellText(row, ['Jogo']);
      if (!game) return;
      var year = cellText(row, ['Lançamento', 'Lancamento', 'Ano']);
      addOrMerge(game, cellText(row, ['Projeto']), cellText(row, ['Link do projeto', 'URL']),
        cellText(row, ['Franquia']), year === '' ? '—' : year,
        cellText(row, ['Plataformas']), cellText(row, ['Chegada']),
        cellText(row, ['Plataforma original']));
    });
    // Índice de cada ocorrência entre jogos de mesmo nome,
    // ordenado pelo nome do projeto: estável entre visitas,
    // independente da ordem das abas da planilha.
    var byGame = {};
    items.forEach(function (it) {
      (byGame[it.game] = byGame[it.game] || []).push(it);
    });
    Object.keys(byGame).forEach(function (game) {
      var siblings = byGame[game].slice().sort(function (a, b) {
        var ka = sortKey(a.project), kb = sortKey(b.project);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      siblings.forEach(function (it, i) {
        it.dupIndex = i;
        it.dupCount = siblings.length;
        it.cover = i === 0
          ? it.coverPrimary
          : (it.coverAlts[i] || it.coverPrimary);
        it.square = i === 0
          ? it.squarePrimary
          : (it.squareAlts[i] || it.squarePrimary);
      });
    });
    // Título manual do SteamGridDB define o automático de quem
    // o escolheu; escolha manual de arte, por cima dele, já na
    // primeira pintura.
    applySgdbTitleArt(items);
    applyManualArt(items);
    return items;
  }

  function computeRailPlatforms(items) {
    var counts = {};
    items.forEach(function (it) {
      if (it.original) counts[it.original] = (counts[it.original] || 0) + 1;
    });
    var list = [];
    PLATFORMS.forEach(function (p) {
      if (p.name === 'Todas') list.push({ name: p.name, count: items.length, hasTile: !!p.file });
      else if (counts[p.name]) list.push({ name: p.name, count: counts[p.name], hasTile: !!p.file });
    });
    // Plataforma original nova, ainda fora da lista acima, ganha
    // azulejo de glifo em vez de sumir da fileira (antes de
    // Android/Navegador, que fecham a fileira).
    var known = {};
    PLATFORMS.forEach(function (p) { known[p.name] = true; });
    var extras = Object.keys(counts).filter(function (n) { return !known[n]; })
      .sort(function (a, b) { return counts[b] - counts[a]; })
      .map(function (n) { return { name: n, count: counts[n], hasTile: false }; });
    if (extras.length) {
      var idx = list.findIndex(function (p) { return p.name === 'Android' || p.name === 'Navegador'; });
      if (idx === -1) list = list.concat(extras);
      else list.splice.apply(list, [idx, 0].concat(extras));
    }
    return list;
  }

  function tilePaths(platforms) {
    var out = {};
    PLATFORMS.forEach(function (p) {
      if (p.file) out[p.name] = 'assets/tiles/' + encodeURI(p.file);
    });
    return out;
  }

  // ---------- Capas (SteamGridDB, direto do navegador) ----------
  // BYOK: cada visitante usa a PRÓPRIA chave do SteamGridDB,
  // guardada só no localStorage do navegador dele — nenhuma chave
  // fica no repositório. Ordem de busca de cada capa:
  //   1. manifest.json (artCache/overrides, já aplicados na carga)
  //   2. cache local do navegador (localStorage)
  //   3. busca ao vivo com a chave do visitante, se houver
  //   4. cartão com o nome do jogo
  // A chave nunca é registrada em log. Ela vai só no cabeçalho
  // Bearer das chamadas à API do SteamGridDB — direto ou, se
  // CONFIG.PROXY_URL estiver preenchida, passando pelo proxy
  // Cloudflare do dono do site (que não guarda chave nenhuma).
  // Sem o proxy, o navegador bloqueia a chamada por CORS (a API
  // não devolve Access-Control-Allow-Origin).
  // Se a busca falhar (chave recusada, rede, CORS), para e mantém
  // o que tem.
  // v2: a regra de escolha de capa mudou (paisagem obrigatória
  // quando existir). Versionar a chave descarta o cache antigo,
  // que podia guardar arte de caixa retrato, e força buscar de
  // novo com a regra nova.
  var ART_CACHE_KEY = 'recomps-art-v2';
  var SGDB_KEY_STORAGE = 'recomps_sgdb_key';
  var KEY_HINT_STORAGE = 'recomps_key_hint_seen';

  function visitorKey() {
    try { return (localStorage.getItem(SGDB_KEY_STORAGE) || '').trim(); }
    catch (e) { return ''; }
  }
  // Chave do visitante tem prioridade. CONFIG.STEAMGRID_KEY só entra
  // se o dono preencher o config.js (expõe a chave publicamente —
  // não recomendado; o caminho normal é o botão "Chave" do site).
  function effectiveKey() { return visitorKey() || CONFIG.STEAMGRID_KEY || ''; }

  // Atribuição de capa por item (jogo+projeto): jogo repetido
  // guarda qual capa alternativa ficou com cada projeto, para a
  // escolha ser a mesma entre visitas. Vive só neste navegador;
  // o manifest exportado leva a lista ranqueada (artCache.covers)
  // para os outros visitantes chegarem no mesmo resultado.
  var ART_ASSIGN_KEY = 'recomps-art-assign-v1';
  function readArtAssignments() {
    try { return JSON.parse(localStorage.getItem(ART_ASSIGN_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function writeArtAssignments(map) {
    try { localStorage.setItem(ART_ASSIGN_KEY, JSON.stringify(map)); } catch (e) { /* sem cache */ }
  }
  var SQUARE_ASSIGN_KEY = 'recomps-art-assign-square-v1';
  function readSquareAssignments() {
    try { return JSON.parse(localStorage.getItem(SQUARE_ASSIGN_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function writeSquareAssignments(map) {
    try { localStorage.setItem(SQUARE_ASSIGN_KEY, JSON.stringify(map)); } catch (e) { /* sem cache */ }
  }

  // Dá a cada ocorrência repetida uma capa diferente da lista
  // ranqueada, respeitando atribuições já guardadas. Sem
  // alternativa disponível, repete a capa primária sem erro.
  // Devolve true se alguma atribuição nova foi guardada.
  function applyDuplicateCovers(items, gameName, rankedUrls, assignments, field) {
    field = field || 'cover';
    var siblings = items.filter(function (it) { return it.game === gameName; })
      .sort(function (a, b) { return a.dupIndex - b.dupIndex; });
    if (siblings.length < 2) return false;
    var primary = siblings[0][field];
    var used = {};
    if (primary) used[primary] = true;
    var changed = false;
    siblings.forEach(function (it) {
      if (it.dupIndex === 0) return;
      var saved = assignments[it.id];
      // Atribuição antiga de quadrada que não está na lista
      // ranqueada atual (ex.: fallback paisagem guardado antes
      // de a busca de quadradas funcionar) não é definitiva:
      // ignora e refaz a partir da lista nova.
      if (field === 'square' && saved && rankedUrls && rankedUrls.length &&
          rankedUrls.indexOf(saved) === -1) saved = '';
      if (saved && saved !== primary && !used[saved]) {
        it[field] = saved;
        used[saved] = true;
      }
    });
    siblings.forEach(function (it) {
      if (it.dupIndex === 0) return;
      if (it[field] && it[field] !== primary && used[it[field]] &&
          assignments[it.id] === it[field]) return;
      var next = (rankedUrls || []).filter(function (u) {
        return u && !used[u];
      })[0];
      if (next) {
        it[field] = next;
        used[next] = true;
        if (assignments[it.id] !== next) {
          assignments[it.id] = next;
          changed = true;
        }
      } else {
        // Alternativas esgotadas (mais repetições que capas):
        // gira entre as alternativas em vez de voltar sempre
        // para a primária; sem nenhuma, repete a primária.
        var alts = (rankedUrls || []).filter(function (u) {
          return u && u !== primary;
        });
        var cycled = alts.length ? alts[(it.dupIndex - 1) % alts.length] : primary;
        if (it[field] !== cycled) {
          it[field] = cycled;
          if (cycled && cycled !== primary && assignments[it.id] !== cycled) {
            assignments[it.id] = cycled;
            changed = true;
          }
        }
      }
    });
    return changed;
  }

  function readArtCache() {
    try { return JSON.parse(localStorage.getItem(ART_CACHE_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function writeArtCache(cache) {
    try { localStorage.setItem(ART_CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* sem cache */ }
  }

  // Base da API: com CONFIG.PROXY_URL preenchida, as chamadas vão
  // pelo proxy Cloudflare do dono (resolve o bloqueio de CORS);
  // sem ela, vão direto ao SteamGridDB e o navegador bloqueia.
  function sgdbBase() {
    var proxy = (CONFIG.PROXY_URL || '').trim().replace(/\/+$/, '');
    return proxy ? proxy + '/api/v2' : 'https://www.steamgriddb.com/api/v2';
  }

  function sgdbFetch(path) {
    return fetch(sgdbBase() + path, {
      headers: { Authorization: 'Bearer ' + effectiveKey() }
    }).then(function (resp) {
      if (!resp.ok) {
        var err = new Error('SteamGridDB HTTP ' + resp.status);
        err.status = resp.status;
        throw err;
      }
      return resp.json();
    }).then(function (json) {
      if (!json || !json.success) throw new Error('SteamGridDB recusou a busca');
      return json.data || [];
    });
  }

  // Escolha da capa: paisagem sempre ganha de retrato/quadrado —
  // arte de caixa vertical (ex.: lombada "BOX 360") recortada no
  // cartão 16:9 foi o problema reportado. Entre as paisagens,
  // vence a proporção mais próxima de 16:9 (920x430 e 460x215
  // incluídas); empate de proporção decide pela maior área.
  // Retrato/quadrado só entra se não existir nenhuma paisagem.
  function rankGrids(grids) {
    var valid = (grids || []).filter(function (g) {
      return g && g.url && g.width && g.height;
    });
    function byQuality(a, b) {
      var da = Math.abs(a.width / a.height - 16 / 9);
      var db = Math.abs(b.width / b.height - 16 / 9);
      if (Math.abs(da - db) > 0.01) return da - db;
      return (b.width * b.height) - (a.width * a.height);
    }
    var landscape = valid.filter(function (g) { return g.width > g.height; }).sort(byQuality);
    var rest = valid.filter(function (g) { return g.width <= g.height; }).sort(byQuality);
    var seen = {};
    return landscape.concat(rest).filter(function (g) {
      if (seen[g.url]) return false;
      seen[g.url] = true;
      return true;
    });
  }
  function pickBestGrid(grids) {
    var ranked = rankGrids(grids);
    return ranked.length ? ranked[0] : null;
  }
  // Imagens quadradas específicas (Recentes): só proporção
  // perto de 1:1 entra; entre elas vence a mais quadrada e,
  // no empate, a maior área. Sem nenhuma, a Recentes recorta
  // a capa paisagem no quadrado (object-fit), sem distorcer.
  function rankSquareGrids(grids) {
    var valid = (grids || []).filter(function (g) {
      return g && g.url && g.width && g.height &&
        Math.abs(g.width / g.height - 1) <= 0.12;
    });
    valid.sort(function (a, b) {
      var da = Math.abs(a.width / a.height - 1);
      var db = Math.abs(b.width / b.height - 1);
      if (Math.abs(da - db) > 0.01) return da - db;
      return (b.width * b.height) - (a.width * a.height);
    });
    var seen = {};
    return valid.filter(function (g) {
      if (seen[g.url]) return false;
      seen[g.url] = true;
      return true;
    });
  }
  // Ícone do jogo (ao lado do título): oficial primeiro, depois
  // o mais quadrado e maior. Sem ícone, nada aparece no detalhe.
  function rankIcons(icons) {
    var valid = (icons || []).filter(function (g) { return g && g.url; });
    valid.sort(function (a, b) {
      var oa = a.style === 'official' ? 0 : 1;
      var ob = b.style === 'official' ? 0 : 1;
      if (oa !== ob) return oa - ob;
      var da = (a.width && a.height) ? Math.abs(a.width / a.height - 1) : 1;
      var db = (b.width && b.height) ? Math.abs(b.width / b.height - 1) : 1;
      if (Math.abs(da - db) > 0.01) return da - db;
      return ((b.width || 0) * (b.height || 0)) - ((a.width || 0) * (a.height || 0));
    });
    var seen = {};
    return valid.filter(function (g) {
      if (seen[g.url]) return false;
      seen[g.url] = true;
      return true;
    });
  }
  // O detalhe não usa mais imagem de logo (título em texto):
  // busca a capa paisagem (grade/fundo), as imagens quadradas
  // específicas (Recentes) e o ícone do jogo (detalhe). Logos
  // já guardadas no manifest/cache são preservadas como estão.
  // Falha nas quadradas/ícone não derruba a capa, mas também
  // NÃO vira "não existe" definitivo: squareOk/iconOk marcam
  // se a busca respondeu. Só com resposta (mesmo vazia) o
  // cache pode tratar a ausência como definitiva; falha de
  // rede/limite tenta de novo na próxima abertura. Era isso
  // que deixava a Recentes recortando paisagem por 7 dias:
  // uma falha qualquer gravava squares: [] como se o jogo
  // não tivesse imagem quadrada.
  // Com sgdbId (título escolhido à mão na pesquisa do pop-up),
  // pula o autocomplete pelo nome e busca as artes direto
  // daquele título. O resultado leva o sgdbId usado, para quem
  // aplica saber de qual título a arte veio.
  function fetchArtForGame(gameName, sgdbId) {
    var titleP = sgdbId
      ? Promise.resolve([{ id: sgdbId }])
      : sgdbFetch('/search/autocomplete/' + encodeURIComponent(gameName));
    return titleP.then(function (results) {
      if (!results.length) {
        return { cover: '', covers: [], square: '', squares: [], squareOk: true,
          icon: '', icons: [], iconOk: true, logo: '', coverW: 0, coverH: 0,
          sgdbId: null };
      }
      var gameId = results[0].id;
      var gridsP = sgdbFetch('/grids/game/' + gameId + '?limit=50');
      var squareP = sgdbFetch('/grids/game/' + gameId +
        '?dimensions=512x512,1024x1024&limit=50')
        .then(function (list) { return { ok: true, list: list }; })
        .catch(function () { return { ok: false, list: [] }; });
      var iconsP = sgdbFetch('/icons/game/' + gameId + '?limit=50')
        .then(function (list) { return { ok: true, list: list }; })
        .catch(function () { return { ok: false, list: [] }; });
      return Promise.all([gridsP, squareP, iconsP]).then(function (res) {
        var ranked = rankGrids(res[0]);
        var grid = ranked.length ? ranked[0] : null;
        // Quadradas específicas + qualquer quadrada que já veio
        // na lista geral de grids. Quadrada de verdade sempre
        // ganha: o ranking só aceita proporção perto de 1:1.
        var rankedSquare = rankSquareGrids((res[1].list || []).concat(res[0] || []));
        var rankedIcons = rankIcons(res[2].list);
        return {
          cover: grid ? grid.url : '',
          // Alternativas ranqueadas: jogos repetidos usam a
          // próxima melhor capa em vez de repetir a mesma.
          covers: ranked.slice(0, 8).map(function (g) { return g.url; }),
          square: rankedSquare.length ? rankedSquare[0].url : '',
          squares: rankedSquare.slice(0, 8).map(function (g) { return g.url; }),
          // Se a lista geral já trouxe quadrada, a ausência está
          // resolvida mesmo se a chamada específica falhou.
          squareOk: res[1].ok || rankedSquare.length > 0,
          icon: rankedIcons.length ? rankedIcons[0].url : '',
          // Alternativas ranqueadas: a seção Ícone do pop-up
          // deixa trocar o ícone ao lado do título.
          icons: rankedIcons.slice(0, 12).map(function (g) { return g.url; }),
          iconOk: res[2].ok,
          logo: '',
          coverW: grid ? grid.width : 0,
          coverH: grid ? grid.height : 0,
          sgdbId: gameId
        };
      });
    });
  }

  // Jogos cuja capa (vinda do manifest) já teve a proporção
  // conferida nesta sessão. Capa retrato mantida por falta de
  // chave NÃO entra aqui: quando uma chave aparecer, a
  // conferência roda de novo e a capa errada é buscada outra vez.
  var validatedCovers = {};

  function ensureArt(items) {
    var cache = readArtCache();
    var assignments = readArtAssignments();
    var now = Date.now();
    var seen = {};
    var games = [];
    items.forEach(function (it) {
      var cached = cache[it.game];
      // Cache local (já com a regra nova) ganha do artCache do
      // manifest — é assim que uma capa retrato já exportada é
      // corrigida antes do próximo export. Override manual
      // (ex.: Aladdin) ganha de tudo e nunca é mexido. A capa
      // do cache é a primária: só a 1ª ocorrência a recebe; as
      // repetidas ganham a alternativa logo abaixo.
      if (it.dupIndex === 0 &&
          !(MANIFEST.coverOverrides || {})[it.game] && cached && cached.cover) {
        it.cover = cached.cover;
        it.coverPrimary = cached.cover;
      }
      if (!(MANIFEST.logoOverrides || {})[it.game] && cached && cached.logo) it.logo = cached.logo;
      if (!it.icon && cached && cached.icon) it.icon = cached.icon;
      if (cached && cached.icons && cached.icons.length) it.iconAlts = cached.icons;
      // Quadrada guardada igual à capa paisagem é fallback
      // antigo disfarçado: ignora, para a busca trazer a
      // quadrada de verdade em vez de recortar a paisagem.
      if (it.dupIndex === 0 && cached && cached.square &&
          cached.square !== cached.cover && cached.square !== it.cover) {
        it.square = cached.square;
        it.squarePrimary = cached.square;
      }
      if (it.square && it.square === it.cover) it.square = '';
      if (seen[it.game]) return;
      seen[it.game] = true;
      games.push(it);
    });
    // Jogos repetidos: cada ocorrência com uma capa diferente,
    // a partir das alternativas guardadas (cache local ou
    // manifest) e da atribuição estável por jogo+projeto.
    var assignmentsChanged = false;
    games.forEach(function (first) {
      if (first.dupCount < 2) return;
      var cached = cache[first.game];
      var ranked = (cached && cached.covers && cached.covers.length)
        ? cached.covers : first.coverAlts;
      if (applyDuplicateCovers(items, first.game, ranked, assignments)) {
        assignmentsChanged = true;
      }
    });
    if (assignmentsChanged) writeArtAssignments(assignments);
    // Repetidos também na imagem quadrada da Recentes: cada
    // ocorrência com uma quadrada diferente, atribuição estável.
    var squareAssignments = readSquareAssignments();
    var squareAssignmentsChanged = false;
    games.forEach(function (first) {
      if (first.dupCount < 2) return;
      var cached = cache[first.game];
      var ranked = (cached && cached.squares && cached.squares.length)
        ? cached.squares : first.squareAlts;
      // Fora da lista qualquer URL que seja a capa paisagem:
      // repetido não pode receber recorte como "quadrada".
      ranked = (ranked || []).filter(function (u) {
        return u && u !== first.cover && u !== first.coverPrimary;
      });
      if (applyDuplicateCovers(items, first.game, ranked, squareAssignments, 'square')) {
        squareAssignmentsChanged = true;
      }
    });
    if (squareAssignmentsChanged) writeSquareAssignments(squareAssignments);
    // Título manual do SteamGridDB por cima do cache/repetidos,
    // e escolha manual de arte por cima de tudo (capturando o
    // valor automático de cada campo para poder voltar a ele).
    applySgdbTitleArt(items);
    applyManualArt(items);
    // Aplica o cache já na primeira pintura.
    renderRecentes();
    renderSores();
    maybeShowKeyHint(items);
    validateManifestCovers(items, games, cache).then(function () {
      startArtFetch(items, games, cache, now);
    });
  }

  // Capas vindas do manifest.json não trazem dimensões: confere a
  // proporção carregando a imagem. Retrato/quadrado (arte de caixa
  // vertical) é descartado e buscado de novo com a regra nova —
  // mas só quando há chave para buscar; sem chave, mantém a capa
  // (melhor que cartão sem arte) e confere de novo depois.
  function validateManifestCovers(items, games, cache) {
    var toCheck = games.filter(function (it) {
      if (!it.cover || validatedCovers[it.game]) return false;
      if ((MANIFEST.coverOverrides || {})[it.game]) return false;
      // Arte escolhida à mão no pop-up não é descartada pela
      // conferência de proporção: foi escolha do usuário.
      if (effectiveManualArt(it, 'cover')) return false;
      var cached = cache[it.game];
      // Capa do cache local já nasceu com a regra nova e tem as
      // dimensões guardadas: não precisa conferir.
      if (cached && cached.cover && cached.cover === it.cover && cached.coverW) return false;
      return true;
    });
    if (!toCheck.length) return Promise.resolve();
    var changed = false;
    return Promise.all(toCheck.map(function (it) {
      return new Promise(function (resolve) {
        var img = new Image();
        var done = false;
        function finish(ok, w, h) {
          if (done) return;
          done = true;
          if (ok && w > h) {
            validatedCovers[it.game] = true;
          } else if (effectiveKey()) {
            // Retrato/quadrado ou imagem quebrada: descarta para
            // buscar de novo. O cache local também perde a capa
            // errada, para o export não perpetuar o erro.
            validatedCovers[it.game] = true;
            var badUrl = it.cover;
            items.forEach(function (x) {
              if (x.game === it.game && x.cover === badUrl) x.cover = '';
            });
            if (cache[it.game]) {
              cache[it.game].cover = '';
              cache[it.game].covers = (cache[it.game].covers || [])
                .filter(function (u) { return u !== badUrl; });
              cache[it.game].coverW = 0;
              cache[it.game].coverH = 0;
              cache[it.game].ts = 0;
              writeArtCache(cache);
            }
            changed = true;
          }
          resolve();
        }
        img.onload = function () { finish(true, img.naturalWidth, img.naturalHeight); };
        img.onerror = function () { finish(false, 0, 0); };
        img.src = it.cover;
      });
    })).then(function () {
      if (changed) { renderRecentes(); renderSores(); }
    });
  }

  // Aplica o resultado de uma busca ao vivo aos itens do jogo:
  // primária na 1ª ocorrência, alternativa diferente nas
  // repetidas (atribuição estável) e, por cima de tudo, a
  // escolha manual de cada ocorrência, se houver.
  function applyFetchedArt(items, gameName, art) {
    items.forEach(function (it) {
      if (it.game !== gameName) return;
      if (it.dupIndex === 0 && !it.cover && art.cover) it.cover = art.cover;
      // Quadrada de verdade ganha de fallback paisagem que
      // tenha ficado guardado como se fosse a quadrada.
      if (it.dupIndex === 0 && art.square &&
          (!it.square || it.square === it.cover)) it.square = art.square;
      if (!it.icon && art.icon) it.icon = art.icon;
      if (art.icons && art.icons.length) it.iconAlts = art.icons;
      if (!it.logo && art.logo) it.logo = art.logo;
    });
    var assignments = readArtAssignments();
    if (applyDuplicateCovers(items, gameName, art.covers || [], assignments)) {
      writeArtAssignments(assignments);
    }
    var squareAssignments = readSquareAssignments();
    if (applyDuplicateCovers(items, gameName, art.squares || [], squareAssignments, 'square')) {
      writeSquareAssignments(squareAssignments);
    }
    // Quem escolheu este título à mão recebe as listas dele
    // como opções e a melhor arte de cada formato como
    // automático, mesmo que já houvesse arte (errada) do
    // título que a busca pelo nome encontrava.
    var titleItems = items.filter(function (it) {
      var title = it.game === gameName && effectiveSgdbTitle(it);
      return title && art.sgdbId && title.id === art.sgdbId;
    });
    if (titleItems.length) {
      var options = normalizeSgdbOptions({
        covers: art.covers, squares: art.squares, icons: art.icons
      });
      if (options) {
        var map = readManualArt();
        var mapChanged = false;
        titleItems.forEach(function (it) {
          var entry = map[it.id] || {};
          if (JSON.stringify(normalizeSgdbOptions(entry.sgdbOptions)) !==
              JSON.stringify(options)) {
            entry.sgdbOptions = options;
            map[it.id] = entry;
            mapChanged = true;
          }
        });
        if (mapChanged) writeManualArt(map);
      }
      applySgdbTitleArt(titleItems);
    }
    applyManualArt(items.filter(function (it) { return it.game === gameName; }));
  }

  function startArtFetch(items, games, cache, now) {
    // Sem chave do visitante: fica no manifest + cache local.
    if (!effectiveKey()) return;
    var missing = [];
    games.forEach(function (it) {
      var cached = cache[it.game];
      var primaryMissing = !it.cover;
      // Repetido ainda com a mesma capa da 1ª ocorrência (ou sem
      // capa): falta buscar as alternativas ranqueadas.
      var altMissing = it.dupCount > 1 && items.some(function (x) {
        return x.game === it.game && x.dupIndex > 0 &&
          (!x.cover || x.cover === it.cover);
      });
      // Quadrada da Recentes / ícone do detalhe faltando (ou
      // repetido ainda com a mesma quadrada da 1ª ocorrência).
      var squareMissing = !it.square || (it.dupCount > 1 && items.some(function (x) {
        return x.game === it.game && x.dupIndex > 0 &&
          (!x.square || x.square === it.square);
      }));
      // Ícone faltando em alguma ocorrência — escolha manual
      // "nenhum ícone" ('none') não é falta, não busca por ela.
      var iconMissing = items.some(function (x) {
        return x.game === it.game && !x.icon &&
          effectiveManualArt(x, 'icon') !== 'none';
      });
      // Título manual escolhido depois do último cache: a arte
      // guardada veio de outro título, busca de novo pelo id.
      var title = effectiveSgdbTitle(it);
      var titleMismatch = !!(title && cached && cached.sgdbId !== title.id);
      if (!primaryMissing && !altMissing && !squareMissing && !iconMissing &&
          !titleMismatch) return;
      var recent = cached && now - (cached.ts || 0) < 7 * 24 * 3600 * 1000;
      // Só pula quem já buscou TUDO com resposta da API
      // (squareOk/iconOk) e mesmo assim não havia o que falta:
      // aí tenta de novo depois de 7 dias. Cache antigo — sem
      // os campos, ou com squares: [] gravado por uma falha —
      // NÃO é definitivo e busca de novo já nesta abertura.
      if (!titleMismatch && recent && cached && Array.isArray(cached.covers) &&
          cached.squareOk && cached.iconOk) return;
      // Prioridade da fila: capa/quadrada faltando primeiro,
      // alternativa de repetido depois, só ícone por último.
      // Dentro da prioridade, ordem da Recentes (chegada mais
      // recente primeiro): com orçamento por abertura menor
      // que a coleção, quem aparece primeiro na tela busca
      // primeiro, em vez de ficar no fim da ordem alfabética.
      var priority = (primaryMissing || squareMissing) ? 0
        : (altMissing ? 1 : 2);
      missing.push({ game: it.game, priority: priority, arrival: it.arrival || '',
        sgdbId: title ? title.id : null });
    });
    missing.sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.arrival && b.arrival && a.arrival !== b.arrival) {
        return b.arrival < a.arrival ? -1 : 1;
      }
      if (a.arrival && !b.arrival) return -1;
      if (!a.arrival && b.arrival) return 1;
      var ka = sortKey(a.game), kb = sortKey(b.game);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    var limit = CONFIG.MAX_ART_FETCH_PER_LOAD || 60;
    var queue = missing.slice(0, limit);
    if (!queue.length) return;
    var stopped = false;
    var failures = 0;
    function applyArt(gameName, art) {
      applyFetchedArt(items, gameName, art);
      renderRecentes();
      renderSores();
    }
    function worker() {
      if (stopped || !queue.length) return Promise.resolve();
      var next = queue.shift();
      var gameName = next.game;
      return fetchArtForGame(gameName, next.sgdbId).then(function (art) {
        failures = 0;
        applyArt(gameName, art);
        // Guarda no cache o que está sendo exibido (a capa do
        // manifest, quando já existia, não é trocada pela buscada),
        // com as dimensões quando a capa exibida é a buscada.
        var shownCover = '';
        var shownLogo = '';
        var shownSquare = '';
        var shownIcon = '';
        items.forEach(function (x) {
          if (x.game !== gameName) return;
          // O cache guarda a arte AUTOMÁTICA: escolha manual da
          // 1ª ocorrência não entra como se fosse a primária
          // (ela vive no registro manual e vai no export como
          // artCache.manual). Sem isso, voltar ao automático
          // depois não desfaria a escolha.
          if (x.dupIndex === 0 && x.cover && !effectiveManualArt(x, 'cover')) shownCover = x.cover;
          if (x.dupIndex === 0 && x.square && !effectiveManualArt(x, 'square')) shownSquare = x.square;
          if (!shownIcon && x.icon && !effectiveManualArt(x, 'icon')) shownIcon = x.icon;
          if (!shownLogo && x.logo) shownLogo = x.logo;
        });
        // Com escolha manual na 1ª ocorrência, a automática
        // guardada é a buscada agora (ou a que já estava).
        var prevEntry = cache[gameName] || {};
        var firstItem = items.filter(function (x) {
          return x.game === gameName && x.dupIndex === 0;
        })[0];
        if (!shownCover && firstItem && effectiveManualArt(firstItem, 'cover')) {
          shownCover = prevEntry.cover || art.cover || '';
        }
        if (!shownSquare && art.squareOk && firstItem && effectiveManualArt(firstItem, 'square')) {
          shownSquare = prevEntry.square || art.square || '';
        }
        if (!shownIcon) shownIcon = prevEntry.icon || art.icon || '';
        // Lista ranqueada guardada com a capa exibida em 1º: é
        // ela que o export leva para o manifest (artCache.covers)
        // e que dá capa diferente aos repetidos nas próximas
        // visitas, mesmo sem chave.
        var rankedCovers = shownCover
          ? [shownCover].concat((art.covers || []).filter(function (u) {
              return u && u !== shownCover;
            }))
          : (art.covers || []);
        var rankedSquares = shownSquare
          ? [shownSquare].concat((art.squares || []).filter(function (u) {
              return u && u !== shownSquare;
            }))
          : (art.squares || []);
        // Busca de quadradas/ícone que falhou não apaga o que
        // já havia nem marca ausência como definitiva
        // (squareOk/iconOk falsos = tenta de novo depois).
        var prev = cache[gameName] || {};
        if (!art.squareOk && prev.squares && prev.squares.length) {
          rankedSquares = prev.squares;
          if (!shownSquare) shownSquare = prev.square || prev.squares[0];
        }
        if (!art.iconOk && !shownIcon && prev.icon) shownIcon = prev.icon;
        // Alternativas de ícone ranqueadas, com o automático
        // exibido em 1º: alimentam a seção Ícone do pop-up e o
        // export (artCache.icons). Falha na busca mantém as já
        // guardadas.
        var rankedIcons = (art.icons && art.icons.length) ? art.icons
          : (prev.icons || []);
        if (shownIcon) {
          rankedIcons = [shownIcon].concat(rankedIcons.filter(function (u) {
            return u && u !== shownIcon;
          }));
        }
        cache[gameName] = {
          cover: shownCover,
          covers: rankedCovers,
          square: shownSquare,
          squares: rankedSquares,
          squareOk: !!(art.squareOk || (prev.squareOk && rankedSquares.length)),
          icon: shownIcon,
          icons: rankedIcons,
          iconOk: !!(art.iconOk || (prev.iconOk && shownIcon)),
          logo: shownLogo,
          coverW: shownCover && shownCover === art.cover ? (art.coverW || 0) : 0,
          coverH: shownCover && shownCover === art.cover ? (art.coverH || 0) : 0,
          // De qual título do SteamGridDB esta arte veio: se o
          // título manual mudar, o cache é refeito pelo id novo.
          sgdbId: art.sgdbId || prev.sgdbId || null,
          ts: Date.now()
        };
        writeArtCache(cache);
      }).catch(function (err) {
        // Chave recusada (401/403): para tudo e avisa. Outro
        // erro num jogo só (limite 429, rede, 5xx) não pode
        // travar a fila inteira deixando o resto sem quadrada:
        // pula o jogo, espera um pouco no 429 e segue. Só
        // desiste após várias falhas seguidas.
        if (err && (err.status === 401 || err.status === 403)) {
          stopped = true;
          var warn = $('tiles-warn');
          warn.textContent = 'Não consegui buscar capas no SteamGridDB (chave recusada, rede ou bloqueio do navegador). Confira sua chave no botão "Chave". O resto do site funciona normalmente.';
          warn.classList.remove('hidden');
          return;
        }
        failures++;
        if (failures >= 8) {
          stopped = true;
          var warn2 = $('tiles-warn');
          warn2.textContent = 'Não consegui buscar capas no SteamGridDB (chave recusada, rede ou bloqueio do navegador). Confira sua chave no botão "Chave". O resto do site funciona normalmente.';
          warn2.classList.remove('hidden');
          return;
        }
        if (err && err.status === 429) {
          return new Promise(function (resolve) { setTimeout(resolve, 2000); });
        }
      }).then(worker);
    }
    Promise.all([worker(), worker(), worker()]);
  }

  // ---------- Painel da chave (BYOK) ----------
  // A chave do visitante vive só no localStorage deste navegador.
  // Nunca é exibida de volta no campo, registrada em log ou enviada
  // para qualquer lugar além da API do SteamGridDB.
  function markHintSeen() {
    try { localStorage.setItem(KEY_HINT_STORAGE, '1'); } catch (e) { /* sem armazenamento */ }
    $('key-hint').classList.add('hidden');
  }

  // Dica discreta, uma vez só: sem chave e com jogos sem capa.
  function maybeShowKeyHint(items) {
    if (effectiveKey()) return;
    var seen = false;
    try { seen = !!localStorage.getItem(KEY_HINT_STORAGE); } catch (e) { /* sem armazenamento */ }
    if (seen) return;
    var semCapa = items.some(function (it) { return !it.cover; });
    if (semCapa) $('key-hint').classList.remove('hidden');
  }

  function setKeyStatus(text) { $('key-status').textContent = text || ''; }

  function updateKeyButton() {
    var has = !!visitorKey();
    $('key-btn').classList.toggle('has-key', has);
    $('key-btn').title = has
      ? 'Sua chave do SteamGridDB está salva neste navegador'
      : 'Sua chave do SteamGridDB (para as capas)';
  }

  function openKeyPanel() {
    markHintSeen();
    $('key-input').value = '';
    $('key-input').placeholder = visitorKey()
      ? 'Chave já salva — cole outra para trocar'
      : 'Cole sua chave aqui';
    setKeyStatus(visitorKey()
      ? 'Já existe uma chave salva neste navegador.'
      : 'Nenhuma chave salva neste navegador ainda.');
    $('key-modal').classList.remove('hidden');
    $('key-input').focus();
  }

  function closeKeyPanel() {
    $('key-modal').classList.add('hidden');
    $('key-input').value = '';
  }

  function saveVisitorKey() {
    var value = $('key-input').value.trim();
    if (!value) { setKeyStatus('Cole a chave antes de salvar.'); return; }
    try { localStorage.setItem(SGDB_KEY_STORAGE, value); }
    catch (e) { setKeyStatus('Este navegador bloqueou o armazenamento local; não consegui salvar.'); return; }
    $('key-input').value = '';
    $('key-input').placeholder = 'Chave já salva — cole outra para trocar';
    updateKeyButton();
    $('tiles-warn').classList.add('hidden');
    setKeyStatus('Chave salva neste navegador. Buscando capas...');
    if (DATA) ensureArt(DATA.items);
  }

  function clearVisitorKey() {
    try { localStorage.removeItem(SGDB_KEY_STORAGE); } catch (e) { /* sem armazenamento */ }
    $('key-input').value = '';
    $('key-input').placeholder = 'Cole sua chave aqui';
    updateKeyButton();
    setKeyStatus('Chave removida deste navegador. As capas já em cache continuam aparecendo.');
  }

  // Baixa um manifest.json atualizado: o manifest atual com o
  // artCache preenchido a partir do cache local deste navegador.
  // O dono commita esse arquivo e todos os visitantes passam a ver
  // as capas sem precisar de chave. Plataformas, URLs e overrides
  // do manifest atual são preservados.
  function exportArtCache() {
    var cache = readArtCache();
    var merged = {};
    var existing = MANIFEST.artCache || {};
    Object.keys(existing).forEach(function (game) {
      merged[game] = Object.assign({}, existing[game]);
    });
    Object.keys(cache).forEach(function (game) {
      var c = cache[game] || {};
      if (!c.cover && !c.logo && !c.icon && !c.square) return;
      var prev = merged[game] || {};
      merged[game] = { cover: c.cover || prev.cover || '', logo: c.logo || prev.logo || '' };
      // Alternativas ranqueadas (jogos repetidos com capa
      // diferente): campo extra, ignorado por versões antigas.
      var covers = (c.covers && c.covers.length > 1) ? c.covers
        : (prev.covers && prev.covers.length > 1 ? prev.covers : null);
      if (covers) merged[game].covers = covers;
      // Quadrada da Recentes, alternativas quadradas e ícone do
      // detalhe: campos extras para visitante sem chave ver tudo.
      var squares = (c.squares && c.squares.length > 1) ? c.squares
        : (prev.squares && prev.squares.length > 1 ? prev.squares : null);
      // Paisagem guardada como "quadrada" não vai para o
      // manifest exportado: visitante sem chave não pode
      // herdar o recorte como se fosse imagem quadrada.
      if (squares) {
        squares = squares.filter(function (u) {
          return u && u !== merged[game].cover;
        });
        if (squares.length < 2) squares = squares.length ? squares : null;
      }
      var square = c.square || prev.square || (squares ? squares[0] : '');
      if (square && square === merged[game].cover) {
        square = squares ? squares[0] : '';
      }
      if (square) merged[game].square = square;
      if (squares) merged[game].squares = squares;
      var icon = c.icon || prev.icon || '';
      if (icon) merged[game].icon = icon;
      // Alternativas de ícone ranqueadas: campo extra para a
      // seção Ícone do pop-up também sem chave.
      var icons = (c.icons && c.icons.length > 1) ? c.icons
        : (prev.icons && prev.icons.length > 1 ? prev.icons : null);
      if (icons) {
        icons = icons.filter(function (u) { return !!u && u !== 'none'; });
        if (icon) {
          icons = [icon].concat(icons.filter(function (u) { return u !== icon; }));
        }
        if (icons.length > 1) merged[game].icons = icons;
      }
      // Escolhas manuais já exportadas não se perdem ao
      // reexportar a partir do cache local.
      if (prev.manual) merged[game].manual = prev.manual;
    });
    // Escolhas manuais deste navegador (pop-up de configurações
    // da arte) vão para o manifest por jogo+projeto: visitante
    // sem chave vê as mesmas artes depois do commit. Campo
    // vazio = voltou ao automático: remove a escolha exportada.
    var manualMap = readManualArt();
    Object.keys(manualMap).forEach(function (id) {
      var sep = id.lastIndexOf('||');
      if (sep === -1) return;
      var game = id.slice(0, sep);
      var project = id.slice(sep + 2);
      var choice = manualMap[id] || {};
      if (!merged[game]) merged[game] = { cover: '', logo: '' };
      var manual = {};
      var prevManual = merged[game].manual || {};
      Object.keys(prevManual).forEach(function (p) { manual[p] = prevManual[p]; });
      var entry = {};
      var prevEntry = manual[project] || {};
      // Inclui o ícone: URL escolhida ou 'none' (nenhum ícone)
      // entram; campo vazio (automático) remove a exportada.
      ['cover', 'square', 'icon'].forEach(function (field) {
        if (Object.prototype.hasOwnProperty.call(choice, field)) {
          if (choice[field]) entry[field] = choice[field];
        } else if (prevEntry[field]) {
          entry[field] = prevEntry[field];
        }
      });
      // Reposicionamento retangular vai junto: posição local
      // fora do centro entra no manifest; centralizado à mão
      // (null) remove a exportada; sem registro local, a
      // exportada continua.
      if (Object.prototype.hasOwnProperty.call(choice, 'coverPos')) {
        var pos = normalizeCoverPos(choice.coverPos);
        if (pos) entry.coverPos = pos;
      } else if (normalizeCoverPos(prevEntry.coverPos)) {
        entry.coverPos = normalizeCoverPos(prevEntry.coverPos);
      }
      // Título do SteamGridDB escolhido à mão na pesquisa do
      // pop-up e as listas dele vão junto (campos extras,
      // ignorados por versões antigas): visitante com chave
      // busca do mesmo título, e sem chave já vê as opções.
      // Título limpo à mão (null) remove o exportado.
      if (Object.prototype.hasOwnProperty.call(choice, 'sgdb')) {
        var title = normalizeSgdbTitle(choice.sgdb);
        if (title) entry.sgdb = title;
      } else if (normalizeSgdbTitle(prevEntry.sgdb)) {
        entry.sgdb = normalizeSgdbTitle(prevEntry.sgdb);
      }
      if (entry.sgdb) {
        var titleOptions = Object.prototype.hasOwnProperty.call(choice, 'sgdbOptions')
          ? normalizeSgdbOptions(choice.sgdbOptions)
          : normalizeSgdbOptions(prevEntry.sgdbOptions);
        if (titleOptions) entry.sgdbOptions = titleOptions;
      }
      if (Object.keys(entry).length) manual[project] = entry;
      else delete manual[project];
      if (Object.keys(manual).length) merged[game].manual = manual;
      else delete merged[game].manual;
    });
    var out = {};
    if (MANIFEST._sobre) out._sobre = MANIFEST._sobre;
    ['originalPlatforms', 'arrivals', 'projectUrls', 'artCache', 'coverOverrides', 'logoOverrides'].forEach(function (k) {
      out[k] = k === 'artCache' ? merged : (MANIFEST[k] || {});
    });
    Object.keys(MANIFEST).forEach(function (k) {
      if (!(k in out)) out[k] = MANIFEST[k];
    });
    var blob = new Blob([JSON.stringify(out, null, 2) + '\n'], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'manifest.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    var n = Object.keys(merged).length;
    setKeyStatus('manifest.json baixado com ' + n + (n === 1 ? ' jogo' : ' jogos') +
      ' no cache de artes. Commite esse arquivo no repositório para todos verem as capas sem chave.');
  }

  $('key-btn').addEventListener('click', openKeyPanel);
  $('key-close').addEventListener('click', closeKeyPanel);
  $('key-backdrop').addEventListener('click', closeKeyPanel);
  $('key-save').addEventListener('click', saveVisitorKey);
  $('key-clear').addEventListener('click', clearVisitorKey);
  $('key-export').addEventListener('click', exportArtCache);
  $('key-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') saveVisitorKey();
  });
  $('key-hint-open').addEventListener('click', openKeyPanel);
  $('key-hint-dismiss').addEventListener('click', markHintSeen);
  updateKeyButton();

  // ---------- Tema claro/escuro ----------
  // A escolha fica salva no localStorage deste navegador e é
  // reaplicada ao abrir (o script no <head> do index.html aplica
  // antes da pintura). Sem escolha salva, o padrão é o escuro.
  var THEME_STORAGE = 'recomps_theme';
  function currentTheme() {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  }
  function updateThemeButton() {
    var light = currentTheme() === 'light';
    var btn = $('theme-btn');
    btn.title = light ? 'Mudar para tema escuro' : 'Mudar para tema claro';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', light ? 'true' : 'false');
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_STORAGE, theme); } catch (e) { /* sem armazenamento */ }
    updateThemeButton();
  }
  $('theme-btn').addEventListener('click', function () {
    applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
  });
  updateThemeButton();

  // ---------- Carga ----------
  // A linha de status só aparece enquanto carrega ou se algo
  // falhar. No uso normal ela some por completo (sem ocupar
  // espaço), em vez de mostrar a contagem de jogos.
  function setStatus(text) {
    var el = $('status');
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
  }
  function showError(msg) {
    var el = $('error');
    el.textContent = msg;
    el.classList.remove('hidden');
  }
  // Boas-vindas da Recentes: a contagem é a de recompilações
  // carregadas da planilha (itens únicos mesclados, o mesmo
  // total do site). Enquanto carrega — ou se a carga falhar —
  // o subtítulo fica sem número, nunca com número errado.
  function updateWelcome() {
    var el = $('welcome-count');
    if (!el) return;
    if (DATA && DATA.total > 0) {
      el.innerHTML = ', com atualmente <span class="welcome-count-num">' +
        DATA.total.toLocaleString('pt-BR') + '</span> recompilações';
    } else {
      el.textContent = '';
    }
  }

  function load() {
    setStatus('Atualizando a partir da planilha...');
    fetch('manifest.json', { cache: 'no-store' })
      .then(function (resp) { return resp.ok ? resp.json() : {}; })
      .catch(function () { return {}; })
      .then(function (manifest) {
        MANIFEST = Object.assign(MANIFEST, manifest || {});
        return fetchSheet(CONFIG.SHEET_MAIN || 'Página1');
      })
      .then(function (mainRows) {
        var items = buildItems(mainRows);
        var platforms = computeRailPlatforms(items);
        markCardsAnimation();
        DATA = {
          items: items,
          platforms: platforms,
          tiles: tilePaths(platforms),
          total: items.length
        };
        $('error').classList.add('hidden');
        updateWelcome();
        buildFilters();
        renderRecentes();
        renderSores();
        setStatus('');
        ensureArt(items);
      })
      .catch(function (err) {
        DATA = { items: [], platforms: computeRailPlatforms([]), tiles: tilePaths([]), total: 0 };
        updateWelcome();
        buildFilters();
        renderRecentes();
        renderSores();
        showError('Não consegui ler a planilha. Para o site funcionar, a planilha Recomps precisa estar compartilhada como "qualquer pessoa com o link pode ver" (só leitura) e o SHEET_ID do config.js precisa estar certo. Detalhe: ' +
          (err && err.message ? err.message : err));
        setStatus('Falha ao carregar a coleção.');
      });
  }

  $('tab-recentes').addEventListener('click', function () { switchTab('recentes'); });
  $('tab-sores').addEventListener('click', function () { switchTab('sores'); });
  $('search-input').addEventListener('input', function (e) {
    state.search = e.target.value || '';
    if (state.tab === 'recentes') renderRecentes(); else renderSoresGrid();
  });
  $('filter-franchise').addEventListener('change', function (e) { state.franchise = e.target.value; renderRecentes(); });
  $('filter-platform').addEventListener('change', function (e) { state.port = e.target.value; renderRecentes(); });

  var cardsAnimateUntil = 0;
  function markCardsAnimation() { cardsAnimateUntil = Date.now() + 150; }
  function cardInAttrs(index) {
    if (Date.now() > cardsAnimateUntil) return '';
    return ' card-in" style="animation-delay:' +
      Math.min(index, 24) * 16 + 'ms';
  }

  function switchTab(tab) {
    state.tab = tab;
    // Na SoreS a área de conteúdo usa a altura real até perto da
    // borda de baixo da janela (sem faixa vazia sobrando).
    document.body.classList.toggle('sores-active', tab === 'sores');
    document.documentElement.classList.toggle('sores-active', tab === 'sores');
    $('tab-recentes').classList.toggle('active', tab === 'recentes');
    $('tab-sores').classList.toggle('active', tab === 'sores');
    $('view-recentes').classList.toggle('hidden', tab !== 'recentes');
    $('view-sores').classList.toggle('hidden', tab !== 'sores');
    // Entrada suave da aba (fade + deslize discreto) e dos
    // cartões em cascata curta.
    markCardsAnimation();
    var view = $(tab === 'recentes' ? 'view-recentes' : 'view-sores');
    view.classList.remove('view-in');
    void view.offsetWidth;
    view.classList.add('view-in');
    // Fundo animado nas duas abas: slideshow de capas na
    // Recentes e na SoreS sem seleção; arte do jogo na SoreS
    // com seleção. Trocar de aba não apaga nem reinicia.
    updateSoresBg();
    if (tab === 'sores') {
      renderSores();
      requestAnimationFrame(function () {
        centerSelectedTile();
        revealSelected();
      });
    }
  }

  // ---------- Recentes ----------
  function buildFilters() {
    var fr = {};
    var pf = {};
    DATA.items.forEach(function (it) {
      if (it.franchise) fr[it.franchise] = true;
      (it.platforms || []).forEach(function (p) { pf[p] = true; });
    });
    var fs = $('filter-franchise');
    Object.keys(fr).sort().forEach(function (name) {
      var o = document.createElement('option');
      o.value = name; o.textContent = name;
      fs.appendChild(o);
    });
    var ps = $('filter-platform');
    Object.keys(pf).sort().forEach(function (name) {
      var o = document.createElement('option');
      o.value = name; o.textContent = name;
      ps.appendChild(o);
    });
  }

  function matchesSearch(it) {
    var q = state.search.trim().toLowerCase();
    if (!q) return true;
    return (it.game + ' ' + it.projectDisplay + ' ' + it.franchise).toLowerCase().indexOf(q) !== -1;
  }

  function recentesFiltered() {
    var list = DATA.items.filter(function (it) {
      if (!matchesSearch(it)) return false;
      if (state.franchise && it.franchise !== state.franchise) return false;
      if (state.port && (it.platforms || []).indexOf(state.port) === -1) return false;
      return true;
    });
    // Últimas colocadas na planilha primeiro, pela coluna Chegada
    // (manifest como reserva); sem data por último. Empate e grupo
    // sem data em ordem alfabética, ignorando "The" no começo.
    return list.sort(function (a, b) {
      var da = a.arrival, db = b.arrival;
      if (da && db && da !== db) return db < da ? -1 : 1;
      if (da && !db) return -1;
      if (!da && db) return 1;
      var ka = sortKey(a.game), kb = sortKey(b.game);
      if (ka !== kb) return ka < kb ? -1 : 1;
      var pa = sortKey(a.projectDisplay), pb = sortKey(b.projectDisplay);
      return pa < pb ? -1 : pa > pb ? 1 : 0;
    });
  }

  function cardHTML(it) {
    // Cartão quadrado (1:1) com a imagem quadrada específica do
    // SteamGridDB; sem quadrada, a capa paisagem é recortada no
    // quadrado pelo object-fit, sem distorcer. Sem nenhuma das
    // duas, o nome aparece na área da imagem.
    var img = it.square || it.cover;
    var cover = img
      ? '<img class="cover" src="' + esc(img) + '" alt="" loading="lazy">'
      : '<div class="cover-ph">' + esc(it.game) + '</div>';
    // Ícones do port como pílula escura sobreposta à capa
    // (canto inferior esquerdo), só na Recentes.
    var hasPill = !!(it.platforms && it.platforms.length);
    var pill = hasPill
      ? '<div class="port-pill" role="img" aria-label="Plataformas: ' +
        esc(it.platforms.join(', ')) + '">' + portIconsHTML(it.platforms) + '</div>'
      : '';
    // Só o card: imagem quadrada e pílula de plataformas. Nome, projeto,
    // versão, ano e franquia não aparecem no cartão — o nome fica
    // no tooltip/aria-label do botão e a busca/filtros seguem usando
    // esses dados. Sem capa, o nome aparece na área da capa para o
    // jogo continuar identificável.
    return '<div class="cover-wrap' + (hasPill ? ' has-pill' : '') + '">' + cover + pill + '</div>';
  }

  function renderRecentes() {
    if (!DATA) return;
    var list = recentesFiltered();
    var grid = $('recentes-grid');
    grid.innerHTML = list.map(function (it, i) {
      return '<button type="button" class="card' + cardInAttrs(i) + '" data-id="' + esc(it.id) + '"' +
        ' title="' + esc(it.game) + '"' +
        ' aria-label="Abrir detalhes de ' + esc(it.game) + '">' + cardHTML(it) + '</button>';
    }).join('');
    $('recentes-empty').classList.toggle('hidden', list.length > 0);
    grid.querySelectorAll('.card').forEach(function (el) {
      el.addEventListener('click', function () { openInSoreS(el.getAttribute('data-id')); });
    });
  }

  // ---------- SoreS ----------
  function soresFiltered() {
    var list = DATA.items.filter(function (it) {
      if (state.platform !== 'Todas' && it.original !== state.platform) return false;
      return matchesSearch(it);
    });
    return list.sort(function (a, b) {
      var ka = sortKey(a.game), kb = sortKey(b.game);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }

  function renderSores() {
    if (!DATA) return;
    renderRail();
    // Detalhe antes da grade: a altura que sobra para a grade
    // (e o nº de linhas no modo horizontal) depende dele aberto.
    renderDetail();
    renderSoresGrid();
  }

  function renderRail() {
    var rail = $('rail');
    rail.classList.toggle('compact', !!state.selected);
    rail.innerHTML = DATA.platforms.map(function (p) {
      var tile = DATA.tiles[p.name]
        ? '<img src="' + DATA.tiles[p.name] + '" alt="">'
        : railGlyphHTML(p.name);
      return '<button type="button" class="tile' + (state.platform === p.name ? ' selected' : '') + '"' +
        ' data-platform="' + esc(p.name) + '" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '">' +
        tile + '</button>';
    }).join('');
    rail.querySelectorAll('.tile').forEach(function (el) {
      el.addEventListener('click', function () { selectPlatform(el.getAttribute('data-platform')); });
    });
  }

  // Centraliza o azulejo selecionado rolando só a fileira (sem
  // arrastar a página junto). Nas pontas a rolagem para no limite
  // e o padding da fileira garante o azulejo inteiro, sem corte.
  function centerSelectedTile() {
    var rail = $('rail');
    if (!rail) return;
    function scroll() {
      var sel = rail.querySelector('.tile.selected');
      if (!sel) return;
      if (window.matchMedia('(max-width: 767px)').matches) {
        rail.scrollTo({
          left: sel.offsetLeft - (rail.clientWidth - sel.offsetWidth) / 2,
          behavior: 'smooth'
        });
      } else {
        rail.scrollTo({
          top: sel.offsetTop - (rail.clientHeight - sel.offsetHeight) / 2,
          behavior: 'smooth'
        });
      }
    }
    scroll();
    // O azulejo cresce com transição de .3s: recentra já no
    // tamanho final.
    setTimeout(scroll, 340);
  }

  function renderSoresGrid() {
    if (!DATA) return;
    var list = soresFiltered();
    var grid = $('sores-grid');
    var wrap = $('sores-grid-wrap');
    grid.innerHTML = list.map(function (it, i) {
      var pos = it.cover ? effectiveCoverPos(it) : null;
      var posStyle = pos
        ? ' style="object-position:' + pos.x + '% ' + pos.y + '%;' +
          'transform-origin:' + pos.x + '% ' + pos.y + '%"'
        : '';
      var inner = it.cover
        ? '<img src="' + esc(it.cover) + '" alt="' + esc(it.game) + '" loading="lazy"' + posStyle + '>'
        : '<div class="no-cover">' + esc(it.game) + '</div>';
      return '<button type="button" class="game-card' +
        (state.selected === it.id ? ' selected' : '') + cardInAttrs(i) + '"' +
        ' data-id="' + esc(it.id) + '" title="' + esc(it.game) + '" aria-label="' + esc(it.game) + '">' + inner + '</button>';
    }).join('');
    $('sores-empty').classList.toggle('hidden', list.length > 0);
    // Com jogo selecionado a grade vira colunas horizontais;
    // sem seleção, grade vertical comum.
    wrap.classList.toggle('horizontal', !!state.selected);
    grid.classList.toggle('horizontal', !!state.selected);
    if (state.selected) {
      // Modo horizontal é só para o lado: qualquer resíduo de
      // rolagem vertical do modo anterior é zerado na hora.
      wrap.scrollTop = 0;
      computeRows();
      // Confere de novo já com o layout assentado (detalhe
      // aberto, fileira compacta), para as linhas caberem
      // inteiras na altura real abaixo do detalhe.
      requestAnimationFrame(function () { if (state.selected) computeRows(); });
    }
    grid.querySelectorAll('.game-card').forEach(function (el) {
      el.addEventListener('click', function () { selectGame(el.getAttribute('data-id')); });
    });
  }

  // Linhas por coluna no modo horizontal: quantos cartões
  // cabem na altura abaixo do detalhe. A altura do cartão vem
  // do layout real (137px no desktop; menor no celular, onde os
  // cartões dividem a largura em duas colunas), nunca fixa.
  function computeRows() {
    var wrap = $('sores-grid-wrap');
    var card = wrap.querySelector('.game-card');
    var cardH = card ? card.offsetHeight : 137;
    var rows = Math.max(1, Math.floor((wrap.clientHeight + 2) / (cardH + 2)));
    $('sores-grid').style.setProperty('--rows', rows);
  }

  // ---------- Rolagem amortecida da grade (igual ao app) ----------
  // Um animador só, requestAnimationFrame com easing de 0.22 por
  // quadro em direção ao alvo, sem saltos. A rodinha alimenta o
  // alvo (vertical sem seleção, horizontal com seleção); arrastar
  // no toque cancela o animador e usa a rolagem nativa; com
  // prefers-reduced-motion o salto é direto.
  var scrollAnim = { raf: 0, tx: null, ty: null };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function clampScroll(wrap, x, y) {
    return {
      x: Math.max(0, Math.min(x, wrap.scrollWidth - wrap.clientWidth)),
      y: Math.max(0, Math.min(y, wrap.scrollHeight - wrap.clientHeight))
    };
  }

  function cancelScrollAnim() {
    if (scrollAnim.raf) cancelAnimationFrame(scrollAnim.raf);
    scrollAnim.raf = 0;
    scrollAnim.tx = null;
    scrollAnim.ty = null;
  }

  function animateScrollTo(x, y) {
    var wrap = $('sores-grid-wrap');
    // Com jogo selecionado o alvo vertical é sempre zero: a
    // grade só anda para os lados, nunca desce junto.
    if (state.selected) y = 0;
    var target = clampScroll(wrap, x, y);
    if (reducedMotion.matches) {
      cancelScrollAnim();
      wrap.scrollLeft = target.x;
      wrap.scrollTop = target.y;
      return;
    }
    scrollAnim.tx = target.x;
    scrollAnim.ty = target.y;
    if (scrollAnim.raf) return;
    function step() {
      var dx = scrollAnim.tx - wrap.scrollLeft;
      var dy = scrollAnim.ty - wrap.scrollTop;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        wrap.scrollLeft = scrollAnim.tx;
        wrap.scrollTop = scrollAnim.ty;
        scrollAnim.raf = 0;
        return;
      }
      wrap.scrollLeft += dx * 0.22;
      wrap.scrollTop = state.selected ? 0 : wrap.scrollTop + dy * 0.22;
      scrollAnim.raf = requestAnimationFrame(step);
    }
    scrollAnim.raf = requestAnimationFrame(step);
  }

  // Revela o cartão selecionado rolando a grade só o necessário
  // para ele caber inteiro na vista (horizontal com detalhe
  // aberto, vertical sem).
  function revealSelected() {
    var wrap = $('sores-grid-wrap');
    var card = wrap.querySelector('.game-card.selected');
    if (!card) return;
    var x = wrap.scrollLeft;
    var y = state.selected ? 0 : wrap.scrollTop;
    if (state.selected) {
      if (card.offsetLeft < x) x = card.offsetLeft - 2;
      else if (card.offsetLeft + card.offsetWidth > x + wrap.clientWidth) {
        x = card.offsetLeft + card.offsetWidth - wrap.clientWidth + 2;
      }
    } else {
      if (card.offsetTop < y) y = card.offsetTop - 2;
      else if (card.offsetTop + card.offsetHeight > y + wrap.clientHeight) {
        y = card.offsetTop + card.offsetHeight - wrap.clientHeight + 2;
      }
    }
    if (x !== wrap.scrollLeft || y !== wrap.scrollTop) animateScrollTo(x, y);
  }

  function selectPlatform(name) {
    markCardsAnimation();
    state.platform = name;
    state.selected = null;
    cancelScrollAnim();
    renderSores();
    $('sores-grid-wrap').scrollTop = 0;
    $('sores-grid-wrap').scrollLeft = 0;
    requestAnimationFrame(centerSelectedTile);
  }

  function selectGame(id) {
    markCardsAnimation();
    cancelScrollAnim();
    state.selected = id;
    renderSores();
    revealSelected();
  }

  // ---------- Fundo da SoreS (arte na tela inteira) ----------
  // Com jogo selecionado na SoreS, a capa dele vira o fundo da
  // viewport toda, atrás da fileira, do detalhe e da grade (a
  // translucidez, o desfoque, as scanlines subindo, o granulado
  // monocromático e o véu são do style.css). Duas camadas alternadas fazem o crossfade ao
  // trocar de imagem; cada imagem é pré-carregada para a troca
  // não piscar. Sem jogo selecionado, o fundo vira um slideshow
  // de todas as capas já disponíveis (manifest, cache local ou
  // buscadas para a grade — nenhuma busca nova só pelo
  // slideshow): uma capa por vez, ~4s cada, com fade in/out
  // suave de ~1s e a próxima pré-carregada durante a exibição.
  // Selecionar um jogo volta para a arte dele; desselecionar ou
  // trocar de plataforma retoma o slideshow. Na Recentes o
  // slideshow continua passando atrás da grade quadrada e dos
  // filtros, sem reiniciar ao trocar de aba. Com
  // prefers-reduced-motion, sem slideshow animado: fica uma
  // capa parada, sem fade.
  var soresBgLayers = [];
  var soresBgFront = -1;
  var soresBgUrl = '';
  var soresBgToken = 0;
  var soresBgMode = ''; // 'game' | 'slideshow' | ''
  var slideshowTimer = 0;
  var slideshowIndex = 0;
  var slideshowBusy = false;
  var slideshowBad = {};
  var SLIDESHOW_MS = 4000;

  function ensureSoresBg() {
    if (soresBgLayers.length) return;
    var bg = document.createElement('div');
    bg.className = 'sores-bg';
    bg.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 2; i++) {
      var layer = document.createElement('div');
      layer.className = 'sores-bg-img';
      bg.appendChild(layer);
      soresBgLayers.push(layer);
    }
    // Granulado de filme monocromático sobre a arte (o ruído e
    // o movimento são do style.css).
    var grain = document.createElement('div');
    grain.className = 'sores-bg-grain';
    bg.appendChild(grain);
    document.body.insertBefore(bg, document.body.firstChild);
  }

  function clearSoresBg() {
    soresBgToken++;
    soresBgUrl = '';
    document.body.classList.remove('sores-bg-on');
    soresBgLayers.forEach(function (layer) { layer.classList.remove('on'); });
    soresBgFront = -1;
  }

  // Mostra uma capa no fundo com crossfade. Pré-carrega antes de
  // ligar a camada, para nunca piscar nem mostrar imagem pela
  // metade. Se a imagem falhar, a camada atual fica como está e
  // quem chamou decide (jogo selecionado: fundo normal;
  // slideshow: pula para a próxima capa).
  function showSoresBg(url, done, pos) {
    var bgPos = normalizeCoverPos(pos) || { x: 50, y: 50 };
    if (!url) { clearSoresBg(); if (done) done(false); return; }
    if (url === soresBgUrl && soresBgFront >= 0) {
      // Mesma arte já no fundo: só o enquadramento pode ter
      // mudado (reposicionamento com o pop-up aberto).
      soresBgLayers[soresBgFront].style.backgroundPosition =
        bgPos.x + '% ' + bgPos.y + '%';
      if (done) done(true);
      return;
    }
    var token = ++soresBgToken;
    var img = new Image();
    img.onload = function () {
      if (token !== soresBgToken) return;
      var next = soresBgFront === 0 ? 1 : 0;
      var layer = soresBgLayers[next];
      layer.style.backgroundImage =
        'url("' + url.replace(/"/g, '%22').replace(/\\/g, '%5C') + '")';
      layer.style.backgroundPosition = bgPos.x + '% ' + bgPos.y + '%';
      // Força o navegador a registrar o estado inicial antes de
      // ligar a camada, para a transição de opacidade rodar.
      void layer.offsetWidth;
      layer.classList.add('on');
      if (soresBgFront >= 0 && soresBgFront !== next) {
        soresBgLayers[soresBgFront].classList.remove('on');
      }
      soresBgFront = next;
      soresBgUrl = url;
      document.body.classList.add('sores-bg-on');
      if (done) done(true);
    };
    img.onerror = function () {
      if (token !== soresBgToken) return;
      if (done) done(false);
    };
    img.src = url;
  }

  // Capas já resolvidas da coleção inteira, sem repetir URL e
  // sem as que já falharam ao carregar nesta abertura.
  function slideshowCoverUrls() {
    var seen = {};
    var urls = [];
    if (!DATA) return urls;
    DATA.items.forEach(function (it) {
      if (it.cover && !seen[it.cover] && !slideshowBad[it.cover]) {
        seen[it.cover] = true;
        urls.push(it.cover);
      }
    });
    return urls;
  }

  function stopSlideshowTimer() {
    if (slideshowTimer) clearTimeout(slideshowTimer);
    slideshowTimer = 0;
  }

  // Slideshow vale na Recentes e na SoreS sem jogo selecionado;
  // só a arte do jogo selecionado interrompe o ciclo.
  function slideshowActive() {
    return soresBgMode === 'slideshow' &&
      !(state.tab === 'sores' && state.selected);
  }

  function scheduleSlideshow() {
    if (slideshowTimer || !slideshowActive()) return;
    if (reducedMotion.matches) return;
    if (slideshowCoverUrls().length < 2) return;
    slideshowTimer = setTimeout(advanceSlideshow, SLIDESHOW_MS);
  }

  function preloadNextSlide(urls) {
    if (urls.length < 2) return;
    var next = urls[(slideshowIndex + 1) % urls.length];
    if (next && next !== soresBgUrl) {
      var img = new Image();
      img.src = next;
    }
  }

  // Enquadramento guardado para uma capa do slideshow: o da
  // primeira ocorrência com essa arte (repetidos com a mesma
  // URL compartilham a capa no fundo, como já era).
  function coverPosForUrl(url) {
    if (!DATA) return null;
    for (var i = 0; i < DATA.items.length; i++) {
      if (DATA.items[i].cover === url) return effectiveCoverPos(DATA.items[i]);
    }
    return null;
  }

  function showSlideshowAt(index, attemptsLeft) {
    var urls = slideshowCoverUrls();
    if (!urls.length) { clearSoresBg(); return; }
    slideshowIndex = ((index % urls.length) + urls.length) % urls.length;
    var url = urls[slideshowIndex];
    slideshowBusy = true;
    showSoresBg(url, function (ok) {
      slideshowBusy = false;
      if (!slideshowActive()) return;
      if (!ok) {
        // Capa quebrada: marca e tenta a seguinte, sem apagar a
        // que já está no fundo. Se nenhuma carregar, fundo normal.
        slideshowBad[url] = true;
        var remaining = slideshowCoverUrls();
        if (remaining.length && attemptsLeft > 1) {
          showSlideshowAt(slideshowIndex, attemptsLeft - 1);
        } else if (!remaining.length) {
          clearSoresBg();
        }
        return;
      }
      if (reducedMotion.matches) return; // capa parada, sem ciclo
      preloadNextSlide(slideshowCoverUrls());
      scheduleSlideshow();
    }, coverPosForUrl(url));
  }

  function advanceSlideshow() {
    slideshowTimer = 0;
    if (!slideshowActive()) return;
    if (reducedMotion.matches) return;
    if (document.hidden) { scheduleSlideshow(); return; }
    var urls = slideshowCoverUrls();
    if (urls.length < 2) return;
    // Capas novas podem ter entrado na lista (busca terminando):
    // reencontra a posição da capa atual antes de avançar.
    var cur = urls.indexOf(soresBgUrl);
    if (cur >= 0) slideshowIndex = cur;
    showSlideshowAt(slideshowIndex + 1, urls.length);
  }

  // Liga/mantém o slideshow sem reiniciar o ciclo à toa: se a
  // capa atual continua disponível, ela fica e o temporizador
  // segue; capas que chegam depois entram na rotação sozinhas.
  function syncSlideshow() {
    var urls = slideshowCoverUrls();
    document.body.classList.toggle('sores-bg-slideshow', !reducedMotion.matches);
    if (!urls.length) {
      stopSlideshowTimer();
      clearSoresBg();
      return;
    }
    if (slideshowBusy) return;
    var cur = urls.indexOf(soresBgUrl);
    if (cur >= 0 && soresBgFront >= 0) {
      slideshowIndex = cur;
      if (reducedMotion.matches) { stopSlideshowTimer(); return; }
      preloadNextSlide(urls);
      scheduleSlideshow();
      return;
    }
    showSlideshowAt(slideshowIndex, urls.length);
  }

  function updateSoresBg() {
    ensureSoresBg();
    if (!DATA) {
      stopSlideshowTimer();
      soresBgMode = '';
      slideshowBusy = false;
      document.body.classList.remove('sores-bg-slideshow');
      clearSoresBg();
      return;
    }
    if (state.tab === 'sores' && state.selected) {
      stopSlideshowTimer();
      soresBgMode = 'game';
      slideshowBusy = false;
      document.body.classList.remove('sores-bg-slideshow');
      var it = byId(state.selected);
      var url = it && it.cover ? it.cover : '';
      if (!url) { clearSoresBg(); return; }
      showSoresBg(url, function (ok) {
        // Arte quebrada do jogo selecionado: fundo normal.
        if (!ok && soresBgMode === 'game') clearSoresBg();
      }, effectiveCoverPos(it));
      return;
    }
    soresBgMode = 'slideshow';
    syncSlideshow();
  }

  // Aba escondida pausa o slideshow; ao voltar, retoma sem salto.
  document.addEventListener('visibilitychange', function () {
    if (soresBgMode !== 'slideshow') return;
    if (document.hidden) stopSlideshowTimer();
    else syncSlideshow();
  });
  // Mudança da preferência de movimento reduzido no meio do uso.
  function onReducedMotionChange() {
    if (soresBgMode === 'slideshow') syncSlideshow();
  }
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', onReducedMotionChange);
  } else if (reducedMotion.addListener) {
    reducedMotion.addListener(onReducedMotionChange);
  }

  // ---------- Configurações da arte (pop-up) ----------
  // Botão de engrenagem ao lado do "i" no detalhe: abre um
  // pop-up para trocar a arte quadrada da Recentes, a
  // retangular 16:9 (grade/fundo) e o ícone ao lado do título
  // do jogo selecionado, entre
  // as opções do SteamGridDB já buscadas/rankeadas (cache,
  // manifest) ou buscadas na hora com a chave do visitante.
  // A escolha aplica na hora e fica guardada por jogo+projeto;
  // "Automático" limpa a escolha e volta à arte automática,
  // sem mexer na capa diferente das outras ocorrências.
  var artSettingsId = null;
  var artSettingsToken = 0;
  var detailPanelOpenFor = null;

  function artOptionsFor(it, field) {
    var cache = readArtCache()[it.game] || {};
    var manifestArt = (MANIFEST.artCache || {})[it.game] || {};
    // Opções do título escolhido à mão vêm primeiro: são as
    // que ele pediu para ver ao selecionar o título.
    var titleOptions = effectiveSgdbOptions(it) || {};
    var lists = field === 'square'
      ? [titleOptions.squares, cache.squares, it.squareAlts, manifestArt.squares]
      : field === 'icon'
        ? [titleOptions.icons, cache.icons, it.iconAlts, manifestArt.icons]
        : [titleOptions.covers, cache.covers, it.coverAlts, manifestArt.covers];
    var seen = {};
    var out = [];
    lists.forEach(function (list) {
      (list || []).forEach(function (u) {
        if (!u || seen[u]) return;
        // Paisagem guardada como "quadrada" não é opção quadrada.
        if (field === 'square' && (u === cache.cover || u === manifestArt.cover) &&
            u !== it.square) return;
        seen[u] = true;
        out.push(u);
      });
    });
    // A arte atual sempre aparece como opção (mesmo vinda de
    // override/manual fora das listas ranqueadas). No ícone,
    // a escolha manual e o automático capturado também entram,
    // para dar para voltar a ele mesmo com "nenhum" ativo.
    var extras = [it[field]];
    if (field === 'icon') {
      var manualIcon = effectiveManualArt(it, 'icon');
      if (manualIcon && manualIcon !== 'none') extras.push(manualIcon);
      if (it._auto_icon) extras.push(it._auto_icon);
      if (cache.icon) extras.push(cache.icon);
      if (manifestArt.icon) extras.push(manifestArt.icon);
    }
    extras.reverse().forEach(function (u) {
      if (u && !seen[u]) { seen[u] = true; out.unshift(u); }
    });
    return out.slice(0, 12);
  }

  function artOptionButtonsHTML(it, field) {
    var options = artOptionsFor(it, field);
    // Ícone: além das opções, "Nenhum" esconde o ícone ao lado
    // do título (escolha manual 'none', desfeita no Automático).
    var noneBtn = '';
    if (field === 'icon') {
      var noneCurrent = effectiveManualArt(it, 'icon') === 'none';
      noneBtn = '<button type="button" class="art-option art-option-none' +
        (noneCurrent ? ' selected' : '') + '"' +
        ' data-field="icon" data-url="none"' +
        ' aria-pressed="' + (noneCurrent ? 'true' : 'false') + '"' +
        ' title="' + (noneCurrent ? 'Nenhum ícone (atual)' : 'Nenhum ícone') + '">' +
        '<span class="art-none-label" aria-hidden="true">⊘</span>' +
        '<span class="art-none-text">Nenhum</span>' +
        (noneCurrent ? '<span class="art-current">Atual</span>' : '') +
        '</button>';
    }
    if (!options.length) {
      return noneBtn +
        '<p class="art-empty">Nenhuma opção guardada para este formato ainda.</p>';
    }
    return noneBtn + options.map(function (url) {
      // Ícone manual que falhou ao carregar some do detalhe,
      // mas continua sendo a escolha atual no pop-up.
      var current = url === it[field] ||
        (field === 'icon' && url === effectiveManualArt(it, 'icon'));
      return '<button type="button" class="art-option' + (current ? ' selected' : '') + '"' +
        ' data-field="' + field + '" data-url="' + esc(url) + '"' +
        ' aria-pressed="' + (current ? 'true' : 'false') + '"' +
        ' title="' + (current ? 'Arte atual' : 'Usar esta arte') + '">' +
        '<img src="' + esc(url) + '" alt="" loading="lazy">' +
        (current ? '<span class="art-current">Atual</span>' : '') +
        '</button>';
    }).join('');
  }

  // Reposicionamento da arte retangular dentro do quadro 16:9:
  // prévia arrastável (mouse e dedo) + controles deslizantes de
  // ajuste fino na seção Retangular do pop-up. Aplica na hora
  // ao cartão da grade e à arte de fundo, e fica guardado por
  // jogo+projeto junto das escolhas manuais.
  function applyCoverPosLive(it, pos) {
    var p = normalizeCoverPos(pos) || { x: 50, y: 50 };
    var img = $('art-reposition-img');
    if (img) img.style.objectPosition = p.x + '% ' + p.y + '%';
    $('art-pos-x').value = Math.round(p.x);
    $('art-pos-y').value = Math.round(p.y);
    // Cartão retangular da grade, sem re-renderizar (a cascata
    // de entrada dos cartões não reinicia no meio do arrastar).
    var card = document.querySelector(
      '.game-card[data-id="' + it.id.replace(/"/g, '\\"') + '"] img');
    if (card) {
      card.style.objectPosition = p.x + '% ' + p.y + '%';
      card.style.transformOrigin = p.x + '% ' + p.y + '%';
    }
    // Arte de fundo, se for a deste jogo que está aparecendo.
    if (soresBgUrl && soresBgUrl === it.cover && soresBgFront >= 0) {
      soresBgLayers[soresBgFront].style.backgroundPosition =
        p.x + '% ' + p.y + '%';
    }
  }

  // O bloco de reposicionamento fica escondido atrás do botão
  // "Reposicionar imagem" (no cabeçalho da seção, ao lado do
  // título "Retangular (16:9)") e só aparece ao clicar, embaixo
  // das imagens retangulares; clicar de novo esconde. Cada
  // abertura do pop-up começa fechado.
  var artRepositionOpen = false;
  function setRepositionOpen(open) {
    artRepositionOpen = !!open;
    $('art-reposition-body').classList.toggle('open', artRepositionOpen);
    var toggle = $('art-reposition-toggle');
    toggle.setAttribute('aria-expanded', artRepositionOpen ? 'true' : 'false');
    toggle.textContent = artRepositionOpen
      ? 'Esconder reposicionamento' : 'Reposicionar imagem';
  }

  function renderReposition(it) {
    var has = !!it.cover;
    // Sem arte retangular não há o que reposicionar: o botão
    // some e o bloco fecha (a seção já avisa que não há opção).
    $('art-reposition-toggle').classList.toggle('hidden', !has);
    if (!has) {
      if (artRepositionOpen) setRepositionOpen(false);
      return;
    }
    setRepositionOpen(artRepositionOpen);
    var img = $('art-reposition-img');
    if (img.getAttribute('src') !== it.cover) img.setAttribute('src', it.cover);
    applyCoverPosLive(it, coverPosOrCenter(it));
    $('art-pos-center').disabled = !effectiveCoverPos(it);
  }

  // Guarda o enquadramento (null = centro/automático) e aplica.
  function setCoverPos(it, pos, statusText) {
    var map = readManualArt();
    var entry = map[it.id] || {};
    entry.coverPos = normalizeCoverPos(pos);
    map[it.id] = entry;
    writeManualArt(map);
    applyCoverPosLive(it, coverPosOrCenter(it));
    $('art-pos-center').disabled = !effectiveCoverPos(it);
    if (statusText) $('art-status').textContent = statusText;
  }

  var reposDrag = null;
  function bindReposition() {
    var frame = $('art-reposition-frame');
    var img = $('art-reposition-img');
    frame.addEventListener('pointerdown', function (e) {
      var it = artSettingsId ? byId(artSettingsId) : null;
      if (!it || !it.cover) return;
      reposDrag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        pos: coverPosOrCenter(it),
        current: coverPosOrCenter(it),
        overflow: coverOverflow(frame.clientWidth, frame.clientHeight,
          img.naturalWidth, img.naturalHeight)
      };
      try { frame.setPointerCapture(e.pointerId); } catch (err) { /* sem captura */ }
      frame.classList.add('dragging');
      e.preventDefault();
    });
    frame.addEventListener('pointermove', function (e) {
      if (!reposDrag || e.pointerId !== reposDrag.id) return;
      var it = artSettingsId ? byId(artSettingsId) : null;
      if (!it) return;
      reposDrag.current = coverPosFromDrag(reposDrag.pos,
        e.clientX - reposDrag.startX, e.clientY - reposDrag.startY,
        reposDrag.overflow);
      applyCoverPosLive(it, reposDrag.current);
    });
    function endDrag(e) {
      if (!reposDrag || e.pointerId !== reposDrag.id) return;
      var it = artSettingsId ? byId(artSettingsId) : null;
      var current = reposDrag.current;
      reposDrag = null;
      frame.classList.remove('dragging');
      if (it) {
        setCoverPos(it, current,
          'Enquadramento aplicado e guardado neste navegador.');
      }
    }
    frame.addEventListener('pointerup', endDrag);
    frame.addEventListener('pointercancel', endDrag);
    // Ajuste fino: deslizar aplica ao vivo; soltar guarda.
    [['art-pos-x', 'x'], ['art-pos-y', 'y']].forEach(function (pair) {
      var slider = $(pair[0]);
      slider.addEventListener('input', function () {
        var it = artSettingsId ? byId(artSettingsId) : null;
        if (!it) return;
        var pos = coverPosOrCenter(it);
        pos[pair[1]] = Number(slider.value);
        applyCoverPosLive(it, pos);
      });
      slider.addEventListener('change', function () {
        var it = artSettingsId ? byId(artSettingsId) : null;
        if (!it) return;
        var pos = {
          x: Number($('art-pos-x').value),
          y: Number($('art-pos-y').value)
        };
        setCoverPos(it, pos,
          'Enquadramento aplicado e guardado neste navegador.');
      });
    });
    $('art-pos-center').addEventListener('click', function () {
      var it = artSettingsId ? byId(artSettingsId) : null;
      if (it) setCoverPos(it, null, 'Enquadramento centralizado.');
    });
    $('art-reposition-toggle').addEventListener('click', function () {
      setRepositionOpen(!artRepositionOpen);
      // Ao abrir, reaplica o enquadramento atual na prévia
      // (ela estava recolhida, sem largura para medir).
      var it = artSettingsId ? byId(artSettingsId) : null;
      if (artRepositionOpen && it) renderReposition(it);
    });
  }
  bindReposition();

  function renderArtSettings(statusText) {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (!it) return;
    $('art-modal-game').textContent = it.game +
      (it.project && it.project !== '--' ? ' — ' + it.project : '');
    $('art-square-options').innerHTML = artOptionButtonsHTML(it, 'square');
    $('art-cover-options').innerHTML = artOptionButtonsHTML(it, 'cover');
    $('art-icon-options').innerHTML = artOptionButtonsHTML(it, 'icon');
    $('art-square-auto').disabled = !effectiveManualArt(it, 'square');
    $('art-cover-auto').disabled = !effectiveManualArt(it, 'cover');
    $('art-icon-auto').disabled = !effectiveManualArt(it, 'icon');
    renderReposition(it);
    var status = statusText || '';
    if (!status) {
      var manual = effectiveManualArt(it, 'square') || effectiveManualArt(it, 'cover') ||
        effectiveManualArt(it, 'icon') || effectiveCoverPos(it) ||
        effectiveSgdbTitle(it);
      if (manual) {
        status = 'Escolha manual ativa neste navegador. Exportando o cache de artes, ela vai para todos os visitantes.';
      } else if (!effectiveKey() &&
          (artOptionsFor(it, 'square').length < 2 || artOptionsFor(it, 'cover').length < 2 ||
           artOptionsFor(it, 'icon').length < 2)) {
        status = 'Sem chave, só aparecem as opções já guardadas. Coloque sua chave no botão "Chave" para ver mais opções do SteamGridDB.';
      }
    }
    $('art-status').textContent = status;
  }

  function setManualArt(it, field, url) {
    var prevManual = effectiveManualArt(it, field);
    var map = readManualArt();
    var entry = map[it.id] || {};
    entry[field] = url || '';
    // Trocar a arte retangular zera o reposicionamento: o
    // enquadramento era da imagem anterior. Reclicar na mesma
    // arte mantém o enquadramento.
    if (field === 'cover' && url !== it.cover) entry.coverPos = null;
    map[it.id] = entry;
    writeManualArt(map);
    if (url) {
      // Só captura o automático quando o valor atual É o
      // automático (sem escolha manual anterior): trocar de uma
      // escolha manual para outra — ou para "nenhum" no ícone —
      // não pode transformar a escolha anterior em "automático".
      if (!prevManual && it[field] && it[field] !== url) {
        it['_auto_' + field] = it[field];
      }
      // Ícone 'none' esconde o ícone; o automático capturado
      // acima é o que o "Automático" restaura depois.
      it[field] = (field === 'icon' && url === 'none') ? '' : url;
    } else {
      // Volta ao automático guardado; se ele não foi capturado
      // (escolha manual vinda do manifest antes de qualquer
      // busca), usa a lista ranqueada na posição da ocorrência.
      var auto = it['_auto_' + field];
      if (!auto) {
        var options = artOptionsFor(it, field).filter(function (u) {
          return u !== prevManual;
        });
        // Ícone automático é o mesmo para todas as ocorrências
        // (sem capa diferente por repetido): vale o 1º da lista.
        auto = field === 'icon'
          ? (options[0] || '')
          : (options[it.dupIndex] || options[0] || '');
        if (field === 'square' && auto === it.cover) auto = '';
      }
      it[field] = auto || '';
    }
    renderRecentes();
    renderSores();
    renderArtSettings(field === 'icon'
      ? (url === 'none'
        ? 'Ícone escondido e guardado neste navegador.'
        : url
          ? 'Ícone aplicado e guardado neste navegador.'
          : 'Voltou ao ícone automático.')
      : (url
        ? 'Arte aplicada e guardada neste navegador.'
        : 'Voltou à arte automática.'));
  }

  function refreshArtOptions(it, token) {
    if (!effectiveKey()) return;
    var cache = readArtCache();
    var cached = cache[it.game];
    // Já há opções guardadas nos três formatos: não busca de
    // novo. Lista de ícones já buscada (mesmo com 0/1 opção) ou
    // vinda do manifest também conta como conhecida.
    var manifestArt = (MANIFEST.artCache || {})[it.game] || {};
    var iconsKnown = artOptionsFor(it, 'icon').length >= 2 ||
      (cached && Array.isArray(cached.icons)) ||
      Array.isArray(manifestArt.icons);
    // Título manual sem listas guardadas (ex.: veio do manifest
    // de outro navegador): busca as opções dele pelo id.
    var title = effectiveSgdbTitle(it);
    var titleOptionsMissing = !!(title && !effectiveSgdbOptions(it));
    if (!titleOptionsMissing && cached && artOptionsFor(it, 'square').length >= 2 &&
        artOptionsFor(it, 'cover').length >= 2 && iconsKnown) return;
    renderArtSettings('Buscando opções no SteamGridDB...');
    fetchArtForGame(it.game, title ? title.id : null).then(function (art) {
      if (token !== artSettingsToken) return;
      // Guarda as listas ranqueadas no cache (arte automática),
      // sem apagar o que já havia nem a escolha manual.
      var prev = cache[it.game] || {};
      cache[it.game] = {
        cover: prev.cover || art.cover || '',
        covers: (art.covers && art.covers.length) ? art.covers : (prev.covers || []),
        square: prev.square || art.square || '',
        squares: (art.squares && art.squares.length) ? art.squares : (prev.squares || []),
        squareOk: !!(art.squareOk || prev.squareOk),
        icon: prev.icon || art.icon || '',
        icons: (art.icons && art.icons.length) ? art.icons : (prev.icons || []),
        iconOk: !!(art.iconOk || prev.iconOk),
        logo: prev.logo || art.logo || '',
        coverW: prev.coverW || art.coverW || 0,
        coverH: prev.coverH || art.coverH || 0,
        sgdbId: art.sgdbId || prev.sgdbId || null,
        ts: (art.squareOk && art.iconOk) ? Date.now() : (prev.ts || 0)
      };
      writeArtCache(cache);
      applyFetchedArt(DATA.items, it.game, art);
      renderRecentes();
      renderSores();
      renderArtSettings();
    }).catch(function () {
      if (token !== artSettingsToken) return;
      renderArtSettings('Não consegui buscar mais opções no SteamGridDB (chave, rede ou bloqueio). As opções guardadas continuam valendo.');
    });
  }

  // ---------- Pesquisa manual de título (SteamGridDB) ----------
  // Quando a busca automática pelo nome não encontra o jogo
  // (ou encontra o título errado), o Luigy pesquisa o título
  // aqui dentro do pop-up, seleciona um resultado e as artes
  // dele alimentam as seções acima. O título escolhido fica
  // guardado por jogo+projeto (sgdb/sgdbOptions no registro
  // manual, exportável), então reabrir o pop-up já mostra as
  // opções dele e a capa continua vindo dele.
  var artSearchToken = 0;
  var artSearchTimer = null;
  var artSearchResults = [];

  function renderArtSearchState(it) {
    var title = effectiveSgdbTitle(it);
    var current = $('art-search-current');
    current.classList.toggle('hidden', !title);
    if (title) {
      $('art-search-current-text').textContent =
        'Título escolhido: ' + (title.name || ('#' + title.id));
    }
    var hasKey = !!effectiveKey();
    $('art-search-input').disabled = !hasKey;
    $('art-search-btn').disabled = !hasKey;
    $('art-search-key').classList.toggle('hidden', hasKey);
    if (!hasKey) {
      $('art-search-msg').textContent =
        'A pesquisa precisa da sua chave do SteamGridDB (botão "Chave" no topo). Sem ela, só aparecem as opções já guardadas.';
      $('art-search-results').innerHTML = '';
      artSearchResults = [];
    }
  }

  function artSearchMeta(result) {
    var parts = [];
    var ts = Number(result.release_date);
    if (isFinite(ts) && ts > 0) {
      // A API devolve segundos desde a época (às vezes ms).
      var year = new Date(ts < 1e12 ? ts * 1000 : ts).getFullYear();
      if (year > 1950 && year < 2100) parts.push(String(year));
    }
    if (Array.isArray(result.types) && result.types.length) {
      parts.push(result.types.join(', '));
    }
    if (result.verified) parts.push('verificado');
    return parts.join(' · ');
  }

  function doArtSearch(term) {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (!it) return;
    term = String(term || '').trim();
    var token = ++artSearchToken;
    if (!effectiveKey()) { renderArtSearchState(it); return; }
    if (term.length < 2) {
      $('art-search-results').innerHTML = '';
      artSearchResults = [];
      $('art-search-msg').textContent = term
        ? 'Digite pelo menos 2 letras para pesquisar.' : '';
      return;
    }
    $('art-search-msg').textContent = 'Pesquisando títulos...';
    sgdbFetch('/search/autocomplete/' + encodeURIComponent(term)).then(function (results) {
      if (token !== artSearchToken || !artSettingsId) return;
      artSearchResults = (results || []).filter(function (r) {
        return r && normalizeSgdbTitle(r) && r.name;
      }).slice(0, 12);
      if (!artSearchResults.length) {
        $('art-search-results').innerHTML = '';
        $('art-search-msg').textContent =
          'Nenhum título encontrado para "' + term + '". Tente outro nome.';
        return;
      }
      var current = effectiveSgdbTitle(it);
      $('art-search-msg').textContent =
        'Selecione o título para puxar as capas dele:';
      $('art-search-results').innerHTML = artSearchResults.map(function (r, i) {
        var meta = artSearchMeta(r);
        var isCurrent = current && current.id === Number(r.id);
        return '<button type="button" class="art-search-result' +
          (isCurrent ? ' selected' : '') + '" data-index="' + i + '"' +
          ' aria-pressed="' + (isCurrent ? 'true' : 'false') + '">' +
          '<span class="art-search-result-name">' + esc(r.name) + '</span>' +
          (meta ? '<span class="art-search-result-meta">' + esc(meta) + '</span>' : '') +
          (isCurrent ? '<span class="art-current art-search-current-badge">Atual</span>' : '') +
          '</button>';
      }).join('');
    }).catch(function (err) {
      if (token !== artSearchToken || !artSettingsId) return;
      $('art-search-results').innerHTML = '';
      artSearchResults = [];
      $('art-search-msg').textContent = err && (err.status === 401 || err.status === 403)
        ? 'O SteamGridDB recusou a chave. Confira sua chave no botão "Chave".'
        : 'Não consegui pesquisar agora (rede ou bloqueio). Tente de novo.';
    });
  }

  function selectArtTitle(result) {
    var it = artSettingsId ? byId(artSettingsId) : null;
    var title = normalizeSgdbTitle(result);
    if (!it || !title) return;
    title.name = String(result.name || title.name || '');
    // Guarda o título já na seleção: mesmo se a busca das
    // artes falhar agora, reabrir o pop-up tenta de novo dele.
    var map = readManualArt();
    var entry = map[it.id] || {};
    entry.sgdb = title;
    entry.sgdbOptions = null;
    map[it.id] = entry;
    writeManualArt(map);
    renderArtSearchState(it);
    var token = artSettingsToken;
    var searchToken = ++artSearchToken;
    $('art-search-msg').textContent =
      'Buscando as artes de "' + title.name + '"...';
    fetchArtForGame(it.game, title.id).then(function (art) {
      if (token !== artSettingsToken || searchToken !== artSearchToken) return;
      // Cache automático só quando não há ocorrência repetida:
      // com repetidos, as listas ficam no registro manual
      // deste jogo+projeto, sem vazar para as outras.
      if (it.dupCount === 1) {
        var cache = readArtCache();
        var prev = cache[it.game] || {};
        cache[it.game] = {
          cover: art.cover || prev.cover || '',
          covers: (art.covers && art.covers.length) ? art.covers : (prev.covers || []),
          square: art.square || prev.square || '',
          squares: (art.squares && art.squares.length) ? art.squares : (prev.squares || []),
          squareOk: !!(art.squareOk || prev.squareOk),
          icon: art.icon || prev.icon || '',
          icons: (art.icons && art.icons.length) ? art.icons : (prev.icons || []),
          iconOk: !!(art.iconOk || prev.iconOk),
          logo: prev.logo || art.logo || '',
          coverW: art.coverW || prev.coverW || 0,
          coverH: art.coverH || prev.coverH || 0,
          sgdbId: art.sgdbId || title.id,
          ts: (art.squareOk && art.iconOk) ? Date.now() : (prev.ts || 0)
        };
        writeArtCache(cache);
      }
      if (it.dupCount === 1) {
        applyFetchedArt(DATA.items, it.game, art);
      } else {
        // Repetido: só esta ocorrência recebe o título; as
        // outras mantêm a arte automática diferente delas.
        var options = normalizeSgdbOptions({
          covers: art.covers, squares: art.squares, icons: art.icons
        });
        if (options) {
          var map2 = readManualArt();
          var entry2 = map2[it.id] || {};
          entry2.sgdbOptions = options;
          map2[it.id] = entry2;
          writeManualArt(map2);
        }
        applySgdbTitleArt([it]);
        applyManualArt([it]);
      }
      renderRecentes();
      renderSores();
      var found = (art.covers || []).length + (art.squares || []).length +
        (art.icons || []).length;
      renderArtSettings(found
        ? 'Artes de "' + title.name + '" carregadas e guardadas neste navegador. Escolha nas seções abaixo; exportando o cache de artes, o título vai para todos os visitantes.'
        : 'O título "' + title.name + '" não tem artes no SteamGridDB ainda. Ele ficou guardado; se cadastrarem capas lá, elas aparecem aqui.');
      renderArtSearchState(it);
      $('art-search-msg').textContent = found
        ? 'Título selecionado: ' + title.name
        : 'Título selecionado, mas sem artes por enquanto: ' + title.name;
    }).catch(function () {
      if (token !== artSettingsToken || searchToken !== artSearchToken) return;
      renderArtSettings();
      renderArtSearchState(it);
      $('art-search-msg').textContent =
        'Guardei o título "' + title.name + '", mas não consegui buscar as artes agora (chave, rede ou bloqueio). Reabra o pop-up para tentar de novo.';
    });
  }

  function clearArtTitle() {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (!it) return;
    var map = readManualArt();
    var entry = map[it.id] || {};
    entry.sgdb = null;
    entry.sgdbOptions = null;
    map[it.id] = entry;
    writeManualArt(map);
    artSearchToken++;
    renderArtSearchState(it);
    renderArtSettings('Título manual removido: a busca automática pelo nome volta a valer. As artes já escolhidas à mão continuam até você usar o Automático de cada seção.');
    $('art-search-msg').textContent = '';
    $('art-search-results').innerHTML = '';
    artSearchResults = [];
  }

  function openArtSettings(id) {
    var it = byId(id);
    if (!it) return;
    artSettingsId = id;
    var token = ++artSettingsToken;
    artSearchToken++;
    artSearchResults = [];
    setRepositionOpen(false);
    $('art-search-input').value = it.game;
    $('art-search-results').innerHTML = '';
    $('art-search-msg').textContent = '';
    renderArtSettings();
    renderArtSearchState(it);
    $('art-modal').classList.remove('hidden');
    $('art-close').focus();
    refreshArtOptions(it, token);
    // Sem nenhuma opção guardada (o caso do print: busca pelo
    // nome não achou nada), já pesquisa o nome do jogo para os
    // títulos aparecerem sem precisar digitar de novo.
    if (effectiveKey() && !artOptionsFor(it, 'square').length &&
        !artOptionsFor(it, 'cover').length && !artOptionsFor(it, 'icon').length) {
      doArtSearch(it.game);
    }
  }

  function closeArtSettings() {
    artSettingsToken++;
    artSearchToken++;
    if (artSearchTimer) { clearTimeout(artSearchTimer); artSearchTimer = null; }
    artSettingsId = null;
    $('art-modal').classList.add('hidden');
  }

  $('art-close').addEventListener('click', closeArtSettings);
  $('art-backdrop').addEventListener('click', closeArtSettings);
  $('art-square-auto').addEventListener('click', function () {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (it) setManualArt(it, 'square', '');
  });
  $('art-cover-auto').addEventListener('click', function () {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (it) setManualArt(it, 'cover', '');
  });
  $('art-icon-auto').addEventListener('click', function () {
    var it = artSettingsId ? byId(artSettingsId) : null;
    if (it) setManualArt(it, 'icon', '');
  });
  ['art-square-options', 'art-cover-options', 'art-icon-options'].forEach(function (containerId) {
    $(containerId).addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.art-option') : null;
      var it = artSettingsId ? byId(artSettingsId) : null;
      if (!btn || !it) return;
      setManualArt(it, btn.getAttribute('data-field'), btn.getAttribute('data-url'));
    });
  });
  // Pesquisa de título: digitar busca com debounce, Enter ou
  // o botão Busca busca na hora, clicar num resultado puxa as
  // artes daquele título para as seções do pop-up.
  $('art-search-input').addEventListener('input', function () {
    if (artSearchTimer) clearTimeout(artSearchTimer);
    var term = $('art-search-input').value;
    artSearchTimer = setTimeout(function () {
      artSearchTimer = null;
      doArtSearch(term);
    }, 450);
  });
  $('art-search-input').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (artSearchTimer) { clearTimeout(artSearchTimer); artSearchTimer = null; }
    doArtSearch($('art-search-input').value);
  });
  $('art-search-btn').addEventListener('click', function () {
    if (artSearchTimer) { clearTimeout(artSearchTimer); artSearchTimer = null; }
    doArtSearch($('art-search-input').value);
  });
  $('art-search-results').addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.art-search-result') : null;
    if (!btn) return;
    var result = artSearchResults[Number(btn.getAttribute('data-index'))];
    if (result) selectArtTitle(result);
  });
  $('art-search-clear').addEventListener('click', clearArtTitle);
  $('art-search-key').addEventListener('click', function () {
    closeArtSettings();
    openKeyPanel();
  });

  function renderDetail() {
    updateSoresBg();
    var box = $('detail');
    var it = state.selected ? byId(state.selected) : null;
    if (!it) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    // Título em texto (sem imagem de logo), fonte arredondada
    // grossa branca. Embaixo, a barrinha do exemplo: parte
    // escura "Projeto:" e parte branca com o nome do projeto
    // (sem nome na planilha, exibe "NPT"). A barrinha inteira
    // é o link do projeto.
    var projName = (!it.project || it.project === '--') ? 'NPT' : it.project;
    var barInner = '<span class="proj-label">Projeto:</span>' +
      '<span class="proj-name">' + esc(projName) + '</span>';
    var nameLink = it.projectUrl
      ? '<a class="proj-bar" href="' + esc(it.projectUrl) + '" target="_blank" rel="noopener">' + barInner + '</a>'
      : '<span class="proj-bar">' + barInner + '</span>';
    var chips = (it.version ? '<span class="chip ver">' + esc(it.version) + '</span>' : '') +
      '<span class="chip">' + esc(it.year) + '</span>' +
      (it.franchise ? '<span class="chip">' + esc(it.franchise) + '</span>' : '') +
      (it.original ? '<span class="chip">original · ' + esc(it.original) + '</span>' : '');
    // Ícone do jogo, pequeno, ao lado do título. Sem ícone
    // disponível (ou sem chave/cache), nada aparece e o título
    // ocupa a linha inteira, sem buraco no layout.
    var iconImg = it.icon
      ? '<img class="detail-game-icon" src="' + esc(it.icon) + '" alt="">'
      : '';
    box.innerHTML =
      '<div class="content detail-in">' +
        '<div class="detail-title-row">' + iconImg +
          '<h2 class="detail-title">' + esc(it.game) + '</h2></div>' +
        '<p class="proj-line">' + nameLink +
          ' <button type="button" class="info-btn" id="info-btn" title="Detalhes" aria-label="Detalhes">i</button>' +
          ' <button type="button" class="info-btn settings-btn" id="art-settings-btn" title="Configurações da arte" aria-label="Configurações da arte">' +
          '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
          '</button></p>' +
        '<div class="meta"><div class="chips">' + chips + '</div>' +
        '<div class="porticons">' + portIconsHTML(it.platforms) + '</div></div>' +
      '</div>' +
      '<div class="detail-panel' + (detailPanelOpenFor === it.id ? '' : ' hidden') + '" id="detail-panel">' +
        '<div class="panel-title">' + esc(it.game) + '</div>' +
        '<div><span class="panel-label">Projeto:</span> ' + esc(it.projectDisplay) + '</div>' +
        (it.projectUrl ? '<div><span class="panel-label">Link:</span> <a href="' + esc(it.projectUrl) + '" target="_blank" rel="noopener">' + esc(it.projectUrl) + '</a></div>' : '') +
        '<div><span class="panel-label">Franquia:</span> ' + esc(it.franchise || '—') + '</div>' +
        '<div><span class="panel-label">Ano:</span> ' + esc(it.year) + '</div>' +
        '<div><span class="panel-label">Plataforma original:</span> ' + esc(it.original || '—') + '</div>' +
        '<div><span class="panel-label">Plataformas do port:</span> ' + esc((it.platforms || []).join(', ') || '—') + '</div>' +
      '</div>';
    var gameIcon = box.querySelector('.detail-game-icon');
    if (gameIcon) {
      gameIcon.addEventListener('error', function () {
        it.icon = '';
        gameIcon.remove();
      });
    }
    $('info-btn').addEventListener('click', function () {
      var panel = $('detail-panel');
      panel.classList.toggle('hidden');
      detailPanelOpenFor = panel.classList.contains('hidden') ? null : it.id;
      // O painel muda a altura do detalhe: recalcula as linhas
      // da grade horizontal e mantém o selecionado à vista.
      if (state.selected) { computeRows(); revealSelected(); }
    });
    $('art-settings-btn').addEventListener('click', function () {
      openArtSettings(it.id);
    });
  }

  function openInSoreS(id) {
    var it = byId(id);
    if (!it) return;
    state.search = '';
    $('search-input').value = '';
    state.franchise = '';
    $('filter-franchise').value = '';
    state.port = '';
    $('filter-platform').value = '';
    state.platform = it.original || 'Todas';
    state.selected = id;
    switchTab('sores');
    window.scrollTo(0, 0);
    revealSelected();
  }

  // ---------- Rolagem e teclado (SoreS) ----------
  // Rodinha em toda a área principal da SoreS (detalhe e
  // grade): sem jogo selecionado rola a grade na vertical; com
  // jogo selecionado, o delta vertical rola SÓ na horizontal —
  // preventDefault sempre, para a página nunca descer junto,
  // mesmo com o cursor sobre o detalhe. Só o painel de
  // detalhes, quando ele mesmo tem rolagem interna, fica de fora.
  document.querySelector('.sores-main').addEventListener('wheel', function (e) {
    var panel = e.target && e.target.closest ? e.target.closest('.detail-panel') : null;
    if (panel && panel.scrollHeight > panel.clientHeight) return;
    var wrap = $('sores-grid-wrap');
    var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? wrap.clientHeight : 1;
    var dx = (e.deltaX || 0) * unit;
    var dy = (e.deltaY || 0) * unit;
    e.preventDefault();
    var baseX = scrollAnim.tx !== null ? scrollAnim.tx : wrap.scrollLeft;
    var baseY = scrollAnim.ty !== null ? scrollAnim.ty : wrap.scrollTop;
    if (state.selected) animateScrollTo(baseX + dy + dx, 0);
    else animateScrollTo(baseX, baseY + dy);
  }, { passive: false });

  // Arrastar no toque usa a rolagem nativa: cancela o animador.
  $('sores-grid-wrap').addEventListener('touchstart', cancelScrollAnim, { passive: true });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('art-modal').classList.contains('hidden')) {
      closeArtSettings();
      return;
    }
    if (e.key === 'Escape' && !$('key-modal').classList.contains('hidden')) {
      closeKeyPanel();
      return;
    }
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (state.tab !== 'sores' || !DATA) return;
    if (e.key === 'Escape' && state.selected) { selectGameClear(); return; }
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var list = soresFiltered();
    if (!list.length) return;
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === state.selected) idx = i;
    var next = e.key === 'ArrowRight' ? idx + 1 : idx - 1;
    if (next < 0) next = 0;
    if (next >= list.length) next = list.length - 1;
    selectGame(list[next].id);
    e.preventDefault();
  });

  function selectGameClear() {
    markCardsAnimation();
    state.selected = null;
    cancelScrollAnim();
    renderSores();
  }

  window.addEventListener('resize', function () {
    if (state.selected) { computeRows(); revealSelected(); }
  });

  // Se a altura real da área da grade mudar por outro motivo
  // (aviso/dica aparecendo ou sumindo acima, painel de detalhes,
  // barra do navegador no celular), as linhas do modo horizontal
  // acompanham: entra mais uma linha se couber, sem sobra grande.
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      if (state.tab === 'sores' && state.selected) computeRows();
    }).observe($('sores-grid-wrap'));
  }

  // ---------- Início ----------
  load();
})();
