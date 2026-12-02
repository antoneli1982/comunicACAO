/* Desenho dos slides baseado na exportação do editor. Sintaxe compatível com navegadores de TV. */
(function () {
  "use strict";

  function assign(target, source) {
    Object.keys(source || {}).forEach(function (key) {
      target[key] = source[key];
    });
    return target;
  }
  function pageOpts(page) {
    try {
      return typeof page.opts === 'object' ? page.opts || {} : JSON.parse(page.opts || '{}') || {};
    } catch (e) {
      return {};
    }
  }
  function pageLayout(page) {
    return ['text', 'image', 'split', 'video'].indexOf(page.layout) >= 0 ? page.layout : 'compare';
  }
  function pageElements(page) {
    try {
      var items = typeof page.elements === 'string' ? JSON.parse(page.elements) : page.elements;
      return Array.isArray(items) ? items.filter(function (el) {
        return el && el.type;
      }) : [];
    } catch (e) {
      return [];
    }
  }
  function sideImages(page, side) {
    var list = page[side + 'Images'] || [];
    return Object.keys(list).sort(function (a, b) {
      return a - b;
    }).slice(0, 6).map(function (k) {
      return list[k];
    }).filter(Boolean).concat(Object.keys(list).length ? [] : page[side + 'Image'] ? [page[side + 'Image']] : []);
  }
  function sidePhotoTransforms(page, side) {
    return page[side + 'PhotoTransforms'] || [];
  }
  function isCorrectVisible(page) {
    return page.showCorrect !== false;
  }
  function isIncorrectVisible(page) {
    return page.showIncorrect !== false;
  }
  function isVideo(page) {
    return pageOpts(page).videoEnabled !== false && /^data:video\/(mp4|webm);base64,/i.test(page.videoData || '');
  }
  function pageFigureFit(page) {
    return pageOpts(page).fit || (pageLayout(page) === 'image' ? 'fill' : 'cover');
  }
  function isFigureFullScreen(page) {
    return pageLayout(page) === 'image' && pageOpts(page).full === true;
  }
  function hexToRgbX(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function rgbToHexX(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v))).toString(16);
    }).map(function (hex) {
      return ('0' + hex).slice(-2);
    }).join('');
  }
  function lumX(hex) {
    var c = hexToRgbX(hex) || [0, 0, 0];
    var f = function (v) {
      v /= 255;
      return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
    };
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]);
  }
  function mixX(a, b, t) {
    var x = hexToRgbX(a) || [0, 0, 0],
      y = hexToRgbX(b) || [0, 0, 0];
    return rgbToHexX(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  var SLIDE_THEMES = [{
    id: 'sese',
    name: 'SESÉ Azul (padrão)',
    primary: '#1465ea',
    bg: '#ffffff'
  }, {
    id: 'qualidade',
    name: 'Qualidade',
    primary: '#ffffff',
    bg: '#1465ea'
  }, {
    id: 'oceano',
    name: 'Azul oceano',
    primary: '#0b4f8a',
    bg: '#f3f7fb'
  }, {
    id: 'ceu',
    name: 'Azul céu',
    primary: '#0284c7',
    bg: '#f0f9ff'
  }, {
    id: 'verde',
    name: 'Segurança',
    primary: '#0f7a3d',
    bg: '#f2f8f4'
  }, {
    id: 'menta',
    name: 'Verde menta',
    primary: '#2a9d8f',
    bg: '#f1faf8'
  }, {
    id: 'turquesa',
    name: 'Turquesa',
    primary: '#0e7c86',
    bg: '#f0f9fa'
  }, {
    id: 'vermelho',
    name: 'Vermelho alerta',
    primary: '#b3121b',
    bg: '#fff6f6'
  }, {
    id: 'vinho',
    name: 'Vinho',
    primary: '#7b1e3a',
    bg: '#fbf3f5'
  }, {
    id: 'laranja',
    name: 'Laranja atenção',
    primary: '#e36414',
    bg: '#fff8f1'
  }, {
    id: 'amarelo',
    name: 'Amarelo sinalização',
    primary: '#f4bf12',
    bg: '#fffbea'
  }, {
    id: 'roxo',
    name: 'Roxo',
    primary: '#5b2a86',
    bg: '#f7f3fb'
  }, {
    id: 'rosa',
    name: 'RH',
    primary: '#c2185b',
    bg: '#fff4f8'
  }, {
    id: 'terra',
    name: 'Terra',
    primary: '#7a4a24',
    bg: '#faf5ef'
  }, {
    id: 'grafite',
    name: 'Grafite',
    primary: '#2f3a45',
    bg: '#eef1f4'
  }, {
    id: 'noturno',
    name: 'Azul noturno (escuro)',
    primary: '#2563eb',
    bg: '#0b1424'
  }, {
    id: 'industrial',
    name: 'Preto e amarelo (escuro)',
    primary: '#f4bf12',
    bg: '#161616'
  }, {
    id: 'contraste',
    name: 'Planejamento e Manutenção (autocontraste)',
    primary: '#ffff00',
    bg: '#000000',
    extra: {
      text: '#ffffff',
      ok: '#00ff66',
      nok: '#ff4d4d',
      accent: '#ffff00',
      divider: '#ffff00'
    }
  }];
  function deriveTheme(primary, bg, extra) {
    var dark = lumX(bg) < .2;
    var t = {
      primary: primary,
      bg: bg,
      dark: dark,
      onPrimary: lumX(primary) > .45 ? '#161616' : '#ffffff',
      text: dark ? '#f2f5fa' : '#14283f',
      ok: dark ? '#4ade80' : '#08783e',
      nok: dark ? '#ff7b84' : '#b71927',
      accent: dark ? lumX(primary) < .25 ? mixX(primary, '#ffffff', .45) : primary : lumX(primary) > .5 ? mixX(primary, '#000000', .45) : primary
    };
    assign(t, extra || {});
    t.divider = extra && extra.divider || mixX(bg, t.text, dark ? .22 : .16);
    t.muted = mixX(bg, t.text, .55);
    t.card = dark ? mixX(bg, '#ffffff', .08) : mixX(bg, primary, .07);
    return t;
  }
  function resolveSlideTheme(page) {
    var id = String(page && page.theme || '');
    if (id.indexOf('custom:') === 0) {
      var parts = id.split(':');
      return hexToRgbX(parts[1]) && hexToRgbX(parts[2]) ? assign({
        id: 'custom'
      }, deriveTheme(parts[1], parts[2])) : null;
    }
    var preset = SLIDE_THEMES.filter(function (theme) {
      return theme.id === id;
    })[0];
    if (!preset || preset.id === 'sese') return null;
    return assign({
      id: preset.id
    }, deriveTheme(preset.primary, preset.bg, preset.extra));
  }
  // Paleta completa usada nas exportações (fotos, vídeo e PowerPoint).
  var resolveTheme = function (page) {
    return resolveSlideTheme(page) || {
      id: 'sese',
      primary: '#1465ea',
      onPrimary: '#ffffff',
      bg: '#ffffff',
      text: '#14283f',
      ok: '#08783e',
      nok: '#b71927',
      accent: '#1465ea',
      divider: '#d5deea',
      muted: '#7c8999',
      card: '#f3f7fe',
      dark: false
    };
  };
  var DEFAULT_FONT_STACK = 'Montserrat, Arial, sans-serif';
  function fontStack(name) {
    if (!name) return DEFAULT_FONT_STACK;
    return '"' + String(name).replace(/["\\]/g, '') + '", Montserrat, Arial, sans-serif';
  }
  function pageFontStack(page) {
    return page && page.font ? fontStack(page.font) : DEFAULT_FONT_STACK;
  }
  function buildExtendedCanvas(img, targetAspect, maxEdge) {
    var iw = img.naturalWidth || img.width,
      ih = img.naturalHeight || img.height;
    if (!iw || !ih || !(targetAspect > 0)) return null;
    var ia = iw / ih;
    if (Math.abs(ia - targetAspect) / targetAspect < 0.03) return null;
    var wider = targetAspect > ia;
    var s = Math.min(1, (maxEdge || 2400) / Math.max(iw, ih) / (wider ? Math.max(1, targetAspect / ia) : Math.max(1, ia / targetAspect)) * 1);
    var c = document.createElement('canvas'),
      ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    var blurPx = function (v) {
      return Math.max(4, Math.round(v));
    };
    // Figura com as bordas suavizadas, para não aparecer emenda entre a figura e o complemento.
    var feathered = function (w, h, horizontal) {
      var f = document.createElement('canvas');
      f.width = w;
      f.height = h;
      var fx = f.getContext('2d');
      fx.imageSmoothingQuality = 'high';
      fx.drawImage(img, 0, 0, w, h);
      var edge = horizontal ? w * 0.035 : h * 0.035;
      var g = horizontal ? fx.createLinearGradient(0, 0, w, 0) : fx.createLinearGradient(0, 0, 0, h);
      var t = edge / (horizontal ? w : h);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(t, 'rgba(0,0,0,1)');
      g.addColorStop(1 - t, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      fx.globalCompositeOperation = 'destination-in';
      fx.fillStyle = g;
      fx.fillRect(0, 0, w, h);
      return f;
    };
    // Suaviza riscos do complemento com a cor média da própria área.
    var washSides = function (x, y, w, h) {
      if (w < 1 || h < 1) return;
      var t = document.createElement('canvas');
      t.width = 1;
      t.height = 1;
      var tx = t.getContext('2d');
      tx.drawImage(c, x, y, w, h, 0, 0, 1, 1);
      var d = tx.getImageData(0, 0, 1, 1).data;
      ctx.save();
      ctx.globalAlpha = .35;
      ctx.fillStyle = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    };
    if (wider) {
      var H = Math.round(ih * s),
        W = Math.round(H * targetAspect);
      var cw = Math.min(W, Math.round(iw * s * Math.min(1.06, targetAspect / ia)));
      var side = Math.ceil((W - cw) / 2),
        strip = Math.max(2, Math.round(iw * 0.02));
      c.width = W;
      c.height = H;
      // Complemento: a faixa da borda da figura, esticada e bem suavizada.
      ctx.drawImage(img, 0, 0, strip, ih, 0, 0, side + cw * 0.05, H);
      ctx.drawImage(img, iw - strip, 0, strip, ih, W - side - cw * 0.05, 0, side + cw * 0.05, H);
      ctx.save();
      ctx.filter = 'blur(' + blurPx(H / 30) + 'px)';
      ctx.drawImage(c, 0, 0);
      ctx.restore();
      washSides(0, 0, side, H);
      washSides(W - side, 0, side, H);
      ctx.drawImage(feathered(cw, H, true), side, 0);
    } else {
      var W = Math.round(iw * s),
        H = Math.round(W / targetAspect);
      var ch = Math.min(H, Math.round(ih * s * Math.min(1.06, ia / targetAspect)));
      var band = Math.ceil((H - ch) / 2),
        strip = Math.max(2, Math.round(ih * 0.02));
      c.width = W;
      c.height = H;
      ctx.drawImage(img, 0, 0, iw, strip, 0, 0, W, band + ch * 0.05);
      ctx.drawImage(img, 0, ih - strip, iw, strip, 0, H - band - ch * 0.05, W, band + ch * 0.05);
      ctx.save();
      ctx.filter = 'blur(' + blurPx(W / 30) + 'px)';
      ctx.drawImage(c, 0, 0);
      ctx.restore();
      washSides(0, 0, W, band);
      washSides(0, H - band, W, band);
      ctx.drawImage(feathered(W, ch, false), 0, band);
    }
    return c;
  }
  var W = 1920,
    H = 1080,
    PAD = 56;
  var BLUE = '#1465ea',
    GREEN = '#08783e',
    RED = '#b71927';
  var BASE_FONT = 'Montserrat, Arial, sans-serif';
  var FONT = BASE_FONT; // muda conforme a fonte de cada página

  function wrap(ctx, text, maxWidth) {
    var lines = [];
    String(text || '').split('\n').forEach(function (par) {
      var line = '';
      par.split(/\s+/).filter(Boolean).forEach(function (word) {
        var test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width <= maxWidth || !line) line = test;else {
          lines.push(line);
          line = word;
        }
      });
      lines.push(line);
    });
    return lines;
  }
  function fitText(ctx, text, maxWidth, maxLines, size, weight = 800) {
    var lines;
    for (; size > 18; size -= 2) {
      ctx.font = "" + weight + " " + size + "px " + FONT;
      lines = wrap(ctx, text, maxWidth);
      if (lines.length <= maxLines) break;
    }
    return {
      lines: lines,
      size: size
    };
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Mesma grade usada na tela (1 a 6 fotos, ímpar com a primeira em destaque).
  function tiles(count, r) {
    var g = 12;
    var grid = function (cols, rows, cells) {
      var cw = (r.w - g * (cols - 1)) / cols,
        ch = (r.h - g * (rows - 1)) / rows;
      return cells.map(function (cell) {
        return {
          x: r.x + cell[0] * (cw + g),
          y: r.y + cell[1] * (ch + g),
          w: cw,
          h: ch * (cell[2] || 1) + g * ((cell[2] || 1) - 1)
        };
      });
    };
    if (count === 1) return [r];
    if (count === 2) return grid(2, 1, [[0, 0], [1, 0]]);
    if (count === 3) return grid(2, 2, [[0, 0, 2], [1, 0], [1, 1]]);
    if (count === 4) return grid(2, 2, [[0, 0], [1, 0], [0, 1], [1, 1]]);
    if (count === 5) return grid(3, 2, [[0, 0, 2], [1, 0], [2, 0], [1, 1], [2, 1]]);
    return grid(3, 2, [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]);
  }

  // Geometria comum às fotos, ao vídeo e ao PowerPoint.
  function layout(ctx, page) {
    var T = resolveTheme(page);
    var hasNum = !!String(page.number || '').trim();
    var numW = hasNum ? 150 : 0,
      titleX = hasNum ? numW + 32 : PAD;
    var title = fitText(ctx, page.title, W - titleX - PAD, 2, 58);
    var lineH = title.size * 1.18,
      barY = 92,
      barH = Math.max(118, title.lines.length * lineH + 34);
    var list = [];
    if (isCorrectVisible(page)) list.push({
      side: 'left',
      ok: true,
      heading: page.leftHeading,
      label: page.okLabel,
      color: T.ok
    });
    if (isIncorrectVisible(page)) list.push({
      side: 'right',
      ok: false,
      heading: page.rightHeading,
      label: page.nokLabel,
      color: T.nok
    });
    var gap = 64,
      colW = (W - PAD * 2 - gap * (list.length - 1)) / list.length;
    var headTop = barY + barH + 26;
    list.forEach(function (s) {
      s.head = fitText(ctx, s.heading, colW - 20, 2, 44);
    });
    var headH = Math.max.apply(null, list.map(function (s) {
      return s.head.lines.length * s.head.size * 1.2;
    }));
    var badgeH = 96,
      badgeCy = H - 34 - badgeH / 2;
    var photoTop = headTop + headH + 18,
      photoBottom = H - 34 - badgeH - 16;
    list.forEach(function (s, i) {
      s.x = PAD + i * (colW + gap);
      s.colW = colW;
      s.area = {
        x: s.x,
        y: photoTop,
        w: colW,
        h: photoBottom - photoTop
      };
      s.images = sideImages(page, s.side).slice(0, 6);
      s.transforms = sidePhotoTransforms(page, s.side);
      s.tiles = s.images.length ? tiles(s.images.length, s.area) : [];
    });
    return {
      T: T,
      hasNum: hasNum,
      numW: numW,
      titleX: titleX,
      title: title,
      lineH: lineH,
      barY: barY,
      barH: barH,
      sides: list,
      headTop: headTop,
      headH: headH,
      badgeH: badgeH,
      badgeCy: badgeCy,
      photoTop: photoTop,
      photoBottom: photoBottom
    };
  }

  // Encaixe: 'cover' preenche cortando as bordas, 'contain' mostra a figura inteira,
  // 'fill' estende a figura até ocupar todo o quadro sem deformar e 'blur' mostra a figura
  // inteira sobre um fundo estendido e desfocado da própria figura.
  function drawPhoto(ctx, img, t, tf, rounded, fit) {
    ctx.save();
    if (rounded !== false) {
      roundRect(ctx, t.x, t.y, t.w, t.h, 8);
      ctx.clip();
    }
    if (fit === 'cover' || !img) {
      ctx.fillStyle = '#eef1f4';
      ctx.fillRect(t.x, t.y, t.w, t.h);
    }
    if (img) {
      ctx.imageSmoothingQuality = 'high';
      var scale = tf && tf.scale || 1,
        ox = (tf && tf.x || 0) / 100 * t.w,
        oy = (tf && tf.y || 0) / 100 * t.h;
      var cx = t.x + t.w / 2 + ox,
        cy = t.y + t.h / 2 + oy;
      if (fit === 'fill') {
        // Estender sem deformar: completa as sobras com a borda da própria figura.
        var extended = typeof buildExtendedCanvas === 'function' ? buildExtendedCanvas(img, t.w / t.h, 3000) : null;
        var dw = t.w * scale,
          dh = t.h * scale;
        ctx.drawImage(extended || img, cx - dw / 2, cy - dh / 2, dw, dh);
      } else {
        if (fit === 'blur') {
          var back = Math.max(t.w / img.naturalWidth, t.h / img.naturalHeight) * 1.1;
          var bw = img.naturalWidth * back,
            bh = img.naturalHeight * back;
          ctx.save();
          ctx.filter = 'blur(' + Math.round(Math.max(t.w, t.h) / 40) + 'px) brightness(0.9)';
          ctx.drawImage(img, t.x + t.w / 2 - bw / 2, t.y + t.h / 2 - bh / 2, bw, bh);
          ctx.restore();
        }
        var k = (fit === 'cover' ? Math.max : Math.min)(t.w / img.naturalWidth, t.h / img.naturalHeight) * scale;
        var dw = img.naturalWidth * k,
          dh = img.naturalHeight * k;
        ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      }
    }
    ctx.restore();
  }
  function drawIcon(ctx, ok, x, y, r, color) {
    ctx.fillStyle = color || (ok ? GREEN : RED);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = r / 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    var k = r / 30;
    if (ok) {
      ctx.moveTo(x - 14 * k, y);
      ctx.lineTo(x - 4 * k, y + 10 * k);
      ctx.lineTo(x + 15 * k, y - 11 * k);
    } else {
      ctx.moveTo(x - 11 * k, y - 11 * k);
      ctx.lineTo(x + 11 * k, y + 11 * k);
      ctx.moveTo(x + 11 * k, y - 11 * k);
      ctx.lineTo(x - 11 * k, y + 11 * k);
    }
    ctx.stroke();
  }
  var isDefaultLabel = function (ok, label) {
    return String(label || (ok ? 'OK' : 'NOK')).trim().toUpperCase() === (ok ? 'OK' : 'NOK');
  };
  function drawStatus(ctx, ok, label, cx, cy, colorOverride) {
    var fallback = ok ? 'OK' : 'NOK',
      text = String(label || fallback),
      color = colorOverride || (ok ? GREEN : RED);
    if (isDefaultLabel(ok, label)) {
      ctx.font = "800 56px " + FONT;
      var tw = ctx.measureText(fallback).width,
        r = 30,
        total = r * 2 + 18 + tw,
        x0 = cx - total / 2;
      drawIcon(ctx, ok, x0 + r, cy, r, color);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallback, x0 + r * 2 + 18, cy + 2);
    } else {
      var f = fitText(ctx, text, 800, 2, 46);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      f.lines.forEach(function (l, i) {
        return ctx.fillText(l, cx, cy + (i - (f.lines.length - 1) / 2) * f.size * 1.15);
      });
    }
  }
  var EXPORT_EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';
  var rgbaHex = function (hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    var n = m ? parseInt(m[1], 16) : 0;
    return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  };

  // Galeria de figuras (mesma grade da tela) dentro de uma área.
  function drawGallery(ctx, page, area, T, fit, rounded) {
    var images = sideImages(page, 'left').slice(0, 6),
      transforms = sidePhotoTransforms(page, 'left');
    if (!images.length) {
      ctx.save();
      ctx.setLineDash([14, 10]);
      ctx.strokeStyle = T.divider;
      ctx.lineWidth = 3;
      roundRect(ctx, area.x, area.y, area.w, area.h, 12);
      ctx.stroke();
      ctx.restore();
      return;
    }
    var imgs = images.map(getImage);
    tiles(images.length, area).forEach(function (tile, k) {
      return drawPhoto(ctx, imgs[k], tile, transforms[k], rounded, fit);
    });
  }

  // Texto livre da página, com os mesmos estilos da tela (simples, cartão, bloco colorido, contorno).
  function drawFreeText(ctx, page, r, T) {
    var o = typeof pageOpts === 'function' ? pageOpts(page) : {};
    var text = String(page.freeText || '');
    if (!text.trim()) return;
    var scale = {
      s: .8,
      m: 1,
      l: 1.35,
      xl: 1.8
    }[o.size] || 1;
    var box = o.box || 'plain';
    var pad = box === 'plain' ? 0 : 44,
      bar = box === 'card' ? 16 : 0,
      border = box === 'outline' ? 6 : 0;
    var weight = box === 'accent' ? 800 : 600;
    var maxW = r.w - pad * 2 - bar - border * 2;
    var size = Math.round(52 * scale),
      lines = [],
      lh = 0;
    for (; size >= 18; size -= 2) {
      ctx.font = "" + weight + " " + size + "px " + FONT;
      lines = wrap(ctx, text, maxW);
      lh = size * 1.3;
      if (lines.length * lh <= r.h - pad * 2 - border * 2) break;
    }
    var boxH = Math.min(r.h, lines.length * lh + pad * 2 + border * 2);
    var by = o.valign === 'top' ? r.y : r.y + (r.h - boxH) / 2;
    ctx.save();
    if (box === 'card') {
      ctx.fillStyle = T.card;
      roundRect(ctx, r.x, by, r.w, boxH, 20);
      ctx.fill();
      ctx.save();
      roundRect(ctx, r.x, by, r.w, boxH, 20);
      ctx.clip();
      ctx.fillStyle = T.primary;
      ctx.fillRect(r.x, by, bar, boxH);
      ctx.restore();
    } else if (box === 'accent') {
      ctx.fillStyle = T.primary;
      roundRect(ctx, r.x, by, r.w, boxH, 20);
      ctx.fill();
    } else if (box === 'outline') {
      ctx.strokeStyle = T.primary;
      ctx.lineWidth = border;
      roundRect(ctx, r.x + border / 2, by + border / 2, r.w - border, boxH - border, 20);
      ctx.stroke();
    }
    ctx.fillStyle = box === 'accent' ? T.onPrimary : T.text;
    ctx.font = "" + weight + " " + size + "px " + FONT;
    ctx.textBaseline = 'middle';
    var left = r.x + bar + border + pad,
      right = r.x + r.w - border - pad;
    ctx.textAlign = o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'left';
    var x = o.align === 'center' ? (left + right) / 2 : o.align === 'right' ? right : left;
    lines.forEach(function (line, i) {
      return ctx.fillText(line, x, by + border + pad + i * lh + lh / 2);
    });
    ctx.restore();
  }

  // Figuras, textos e emojis livres, por cima de tudo.
  function drawFloats(ctx, page, T) {
    var list = typeof pageElements === 'function' ? pageElements(page) : [];
    var images = page.floatImages && typeof page.floatImages === 'object' ? page.floatImages : {};
    for (var itemIndex = 0; itemIndex < list.length; itemIndex++) {
      var el = list[itemIndex];
      var w = Math.max(1, Number(el.w) || 10) / 100 * W;
      var img = el.type === 'image' ? getImage(images[el.id]) : null;
      ctx.save();
      ctx.translate((Number(el.cx) || 0) / 100 * W, (Number(el.cy) || 0) / 100 * H);
      ctx.rotate((Number(el.rot) || 0) * Math.PI / 180);
      ctx.globalAlpha = Math.max(.1, Math.min(1, (Number(el.op) || 100) / 100));
      if (el.type === 'emoji') {
        ctx.font = "" + w + "px " + EXPORT_EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.ch || '', 0, w * .04);
      } else if (el.type === 'image') {
        if (img) {
          var h = w * (Number(el.ar) || 1);
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        }
      } else if (el.type === 'text') {
        var box = ['card', 'accent', 'outline'].indexOf(el.box) >= 0 ? el.box : 'plain';
        var fs = Math.max(.5, Number(el.fs) || 3) / 100 * W;
        var pad = box !== 'plain' ? fs * .6 : el.bg ? fs * .35 : 0;
        var bar = box === 'card' ? fs * .25 : 0,
          border = box === 'outline' ? fs * .12 : 0;
        ctx.font = "" + (el.bold === false ? 600 : 800) + " " + fs + "px " + (el.font && typeof fontStack === 'function' ? fontStack(el.font) : FONT);
        var textWidth = Math.max(1, w - pad * 2 - bar - border * 2);
        // Keep paragraph endings so justification never stretches headings or last lines.
        var lines = [].concat.apply([], String(el.text || '').split('\n').map(function (par) {
          var wrapped = wrap(ctx, par, textWidth);
          return wrapped.map(function (text, index) {
            return {
              text: text,
              last: index === wrapped.length - 1
            };
          });
        }));
        var lh = fs * 1.2,
          h = lines.length * lh + pad * 2 + border * 2;
        var radius = Math.min(fs * .3, h / 2);
        ctx.save();
        if (box === 'card') {
          ctx.fillStyle = T.card;
          roundRect(ctx, -w / 2, -h / 2, w, h, radius);
          ctx.fill();
          ctx.save();
          roundRect(ctx, -w / 2, -h / 2, w, h, radius);
          ctx.clip();
          ctx.fillStyle = T.primary;
          ctx.fillRect(-w / 2, -h / 2, bar, h);
          ctx.restore();
        } else if (box === 'accent') {
          ctx.fillStyle = T.primary;
          roundRect(ctx, -w / 2, -h / 2, w, h, radius);
          ctx.fill();
        } else if (box === 'outline') {
          ctx.strokeStyle = T.primary;
          ctx.lineWidth = border;
          roundRect(ctx, -w / 2 + border / 2, -h / 2 + border / 2, w - border, h - border, radius);
          ctx.stroke();
        } else if (el.bg) {
          ctx.fillStyle = rgbaHex(el.bg, Math.max(.1, Math.min(1, Number(el.bgOp == null ? 92 : el.bgOp) / 100)));
          roundRect(ctx, -w / 2, -h / 2, w, h, radius);
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = box === 'accent' ? T.onPrimary : el.color || T.text;
        ctx.textBaseline = 'middle';
        var align = el.align || 'center';
        // Canvas does not support textAlign='justify'; assigning it retains stale alignment.
        ctx.textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
        var left = -w / 2 + bar + border + pad,
          right = w / 2 - border - pad;
        var x = align === 'right' ? right : align === 'center' ? (left + right) / 2 : left;
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, -h / 2, textWidth, h);
        ctx.clip();
        lines.forEach(function (line, i) {
          var y = -h / 2 + border + pad + i * lh + lh / 2;
          var words = line.text.split(/\s+/).filter(Boolean);
          if (align === 'justify' && !line.last && words.length > 1) {
            var wordsWidth = words.reduce(function (sum, word) {
              return sum + ctx.measureText(word).width;
            }, 0);
            var gap = (textWidth - wordsWidth) / (words.length - 1);
            var cursor = left;
            words.forEach(function (word) {
              ctx.fillText(word, cursor, y);
              cursor += ctx.measureText(word).width + gap;
            });
          } else {
            // Also constrain a single oversized word to the available box width.
            ctx.fillText(line.text, x, y, textWidth);
          }
        });
        ctx.restore();
      }
      ctx.restore();
    }
  }
  function renderSlide(page, logoImg, scale) {
    var c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    var ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    FONT = typeof pageFontStack === 'function' ? pageFontStack(page) : BASE_FONT;
    var L = layout(ctx, page),
      T = L.T;
    var kind = typeof pageLayout === 'function' ? pageLayout(page) : 'compare';
    ctx.fillStyle = T.bg;
    ctx.fillRect(0, 0, W, H);
    if (isVideo(page)) {
      var poster = getImage(page.videoPoster);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (poster) {
        var r = Math.min(W / poster.naturalWidth, H / poster.naturalHeight);
        var w = poster.naturalWidth * r,
          h = poster.naturalHeight * r;
        ctx.drawImage(poster, (W - w) / 2, (H - h) / 2, w, h);
      }
      return c;
    }
    var fit = typeof pageFigureFit === 'function' ? pageFigureFit(page) : 'cover';
    if (typeof isFigureFullScreen === 'function' && isFigureFullScreen(page)) {
      // Figura em tela cheia: sem barra de título, a figura ocupa o slide inteiro.
      drawGallery(ctx, page, {
        x: 0,
        y: 0,
        w: W,
        h: H
      }, T, fit, false);
      drawFloats(ctx, page, T);
      return c;
    }
    ctx.fillStyle = T.primary;
    ctx.fillRect(0, 0, W, 10);
    ctx.font = "800 28px " + FONT;
    ctx.fillStyle = T.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (logoImg) {
      var lh = 52,
        lw = Math.min(300, logoImg.naturalWidth * lh / logoImg.naturalHeight);
      ctx.drawImage(logoImg, W - PAD - lw, 26, lw, lw * logoImg.naturalHeight / logoImg.naturalWidth);
    }
    ctx.fillStyle = T.primary;
    ctx.fillRect(0, L.barY, W, L.barH);
    ctx.fillStyle = T.onPrimary;
    ctx.textBaseline = 'middle';
    if (L.hasNum) {
      ctx.save();
      ctx.globalAlpha = .35;
      ctx.fillRect(L.numW, L.barY + 14, 3, L.barH - 28);
      ctx.restore();
      ctx.font = "800 60px " + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(page.number + '.', L.numW / 2, L.barY + L.barH / 2);
    }
    ctx.font = "800 " + L.title.size + "px " + FONT;
    ctx.textAlign = 'left';
    L.title.lines.forEach(function (l, i) {
      return ctx.fillText(l, L.titleX, L.barY + L.barH / 2 + (i - (L.title.lines.length - 1) / 2) * L.lineH);
    });
    if (kind === 'compare') {
      for (var sideIndex = 0; sideIndex < L.sides.length; sideIndex++) {
        var s = L.sides[sideIndex];
        var h = s.head,
          blockH = h.lines.length * h.size * 1.2;
        ctx.font = "800 " + h.size + "px " + FONT;
        ctx.fillStyle = s.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        h.lines.forEach(function (l, j) {
          return ctx.fillText(l, s.x + s.colW / 2, L.headTop + (L.headH - blockH) / 2 + j * h.size * 1.2);
        });
        if (!s.images.length) {
          ctx.save();
          ctx.setLineDash([14, 10]);
          ctx.strokeStyle = T.divider;
          ctx.lineWidth = 3;
          roundRect(ctx, s.area.x, s.area.y, s.area.w, s.area.h, 12);
          ctx.stroke();
          ctx.restore();
        } else {
          var imgs = s.images.map(getImage);
          s.tiles.forEach(function (tile, k) {
            return drawPhoto(ctx, imgs[k], tile, s.transforms[k], true, fit);
          });
        }
        drawStatus(ctx, s.ok, s.label, s.x + s.colW / 2, L.badgeCy, s.color);
      }
      if (L.sides.length === 2) {
        ctx.fillStyle = T.divider;
        ctx.fillRect(W / 2 - 1, L.headTop, 2, L.photoBottom - L.headTop);
      }
    } else {
      var top = L.barY + L.barH + 30,
        area = {
          x: PAD,
          y: top,
          w: W - PAD * 2,
          h: H - 44 - top
        };
      if (kind === 'text') drawFreeText(ctx, page, area, T);else if (kind === 'image') drawGallery(ctx, page, area, T, fit);else {
        var o = pageOpts(page),
          ratio = Math.max(30, Math.min(70, parseInt(o.splitRatio, 10) || 50)) / 100,
          gap = 48;
        var figW = (area.w - gap) * ratio,
          textW = area.w - gap - figW;
        var right = o.splitSide === 'right';
        var fig = {
          x: right ? area.x + textW + gap : area.x,
          y: area.y,
          w: figW,
          h: area.h
        };
        var txt = {
          x: right ? area.x : area.x + figW + gap,
          y: area.y,
          w: textW,
          h: area.h
        };
        drawGallery(ctx, page, fig, T, fit);
        drawFreeText(ctx, page, txt, T);
      }
    }
    drawFloats(ctx, page, T);
    return c;
  }
  var decoded = [];
  function getImage(src) {
    for (var i = 0; i < decoded.length; i++) if (decoded[i].src === src) return decoded[i].image;
    return null;
  }
  function prepare(page, done) {
    var pictures = [],
      logo = page.logo || 'tv-logo.png';
    var sources = [logo].concat(sideImages(page, 'left'), sideImages(page, 'right'));
    var floating = page.floatImages || {};
    pageElements(page).forEach(function (el) {
      if (el.type === 'image') sources.push(floating[el.id]);
    });
    if (isVideo(page)) sources.push(page.videoPoster);
    sources = sources.filter(function (src, i) {
      return typeof src === 'string' && (src === 'tv-logo.png' || /^data:image\//i.test(src)) && sources.indexOf(src) === i;
    });
    var pending = sources.length,
      ended = false,
      timer;
    function finish() {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      var canvas, error;
      try {
        decoded = pictures;
        canvas = renderSlide(page, getImage(logo), Math.min(1, Math.max(0.5, window.innerWidth / 1920)));
      } catch (e) {
        error = e;
      }
      decoded = [];
      done(error, canvas);
    }
    timer = setTimeout(finish, 12000);
    if (!pending) return finish();
    sources.forEach(function (src) {
      var image = new Image();
      image.onload = function () {
        pictures.push({
          src: src,
          image: image
        });
        if (! --pending) finish();
      };
      image.onerror = function () {
        if (! --pending) finish();
      };
      image.src = src;
    });
  }
  window.tvRenderer = {
    prepare: prepare,
    isVideo: isVideo
  };
})();
