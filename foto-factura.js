// Lee los productos y cantidades de una foto de la factura. Todo corre en el teléfono: la foto no se sube.
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
  const IDIOMA = 'https://cdn.jsdelivr.net/gh/tesseract-ocr/tessdata_fast@4.1.0'; // versión liviana del español
  const $ = id => document.getElementById(id);

  $('foto').innerHTML = `
    <h3 style="margin-top:0">1. Foto de la boleta</h3>
    <label class="btnfoto" for="archivo">📷 Sacar o elegir fotos (una o varias)</label>
    <div id="boletas"></div>
    <input id="archivo" type="file" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px">
    <p class="ayuda" id="lectura" aria-live="polite" style="margin:10px 0 0">Saca la foto derecha, con buena luz y la factura entera. Si son varias boletas, saca una foto de cada una. La foto no sale de tu teléfono.</p>
    <div id="detalle"></div>`;
  const estilo = document.createElement('style');
  estilo.textContent = `
    .btnfoto { display:block; margin-top:10px; background:var(--ama); color:var(--neg); font-weight:800; font-size:1rem; text-align:center; border-radius:10px; padding:12px; cursor:pointer; }
    .btnfoto:focus-within, #archivo:focus + .ayuda { outline:2px solid var(--neg); }
    #lectura.bien { color:#14532d; background:#dcfce7; } #lectura.mal { color:#7f1d1d; background:#fee2e2; } #lectura.lee { color:#111; background:#fff3b0; }
    #lectura.bien, #lectura.mal, #lectura.lee { font-size:1rem; font-weight:600; border-radius:10px; padding:10px; }
    #detalle table { width:100%; border-collapse:collapse; margin-top:12px; font-size:.95rem; } #detalle details { margin-top:12px; }
    #detalle th, #detalle td { text-align:left; padding:7px 4px; border-bottom:1px solid #ddd; vertical-align:top; } #detalle th + th, #detalle td + td { text-align:right; white-space:nowrap; }
    #detalle tfoot td { font-weight:800; border-bottom:0; border-top:3px solid var(--neg); }`;
  document.head.append(estilo);

  const limpiar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const entero = s => { const m = /^(\d{1,4})(?:[.,]0{1,2})?$/.exec(s.replace(/^[|\[(—–_.-]+|[|\]),.;:—–_-]+$/g, '')); return m ? +m[1] : null; };

  // Agrupa en renglones las palabras del lector: [{ text, bbox:{x0,y0,x1,y1} }].
  // Con porLinea respeta los renglones que ya armó el lector y solo une los pedazos de un mismo renglón.
  function renglones(palabras, porLinea) {
    // "6/STELLA" o "12-PEPSI": el número es la cantidad, pegada al nombre por una raya.
    palabras = palabras.flatMap(p => {
      const m = /^(\d{1,3})(?:[^\w\sÀ-ú]+(?=\d?[A-Za-zÀ-ú]{3})|[^\w\s.,À-ú]+(?=[A-Za-zÀ-ú]))(.+)$/.exec(p.text.trim()); if (!m) return [p];
      const b = p.bbox, x = b.x0 + (b.x1 - b.x0) * m[1].length / p.text.trim().length;
      return [{ ...p, text: m[1], bbox: { ...b, x1: x } }, { ...p, text: m[2], bbox: { ...b, x0: x } }];
    });
    const ps = palabras.filter(p => p.text.trim()).map(p => ({ r: p.line, c: p.c, t: p.text.trim().replace(/(\d)€(?=\d)/g, '$16'), l: limpiar(p.text.trim()), ...p.bbox }))
      .map(p => ({ ...p, cy: (p.y0 + p.y1) / 2, cx: (p.x0 + p.x1) / 2, h: p.y1 - p.y0 })).sort((a, b) => a.cy - b.cy);
    const filas = [];
    if (porLinea) {
      const g = new Map(), medio = l => l.map(p => p.cy).sort((a, b) => a - b)[l.length >> 1];
      ps.forEach(p => g.set(p.r, [...(g.get(p.r) || []), p]));
      for (const w of [...g.values()].sort((a, b) => b.length - a.length)) {
        const cy = medio(w), h = w.map(p => p.h).sort((a, b) => a - b)[w.length >> 1];
        const f = filas.filter(f => Math.abs(f.cy - cy) < Math.max(h, f.h) * 0.6 && !w.some(p => f.w.some(q => q.x0 < p.x1 - 4 && q.x1 > p.x0 + 4))).sort((a, b) => Math.abs(a.cy - cy) - Math.abs(b.cy - cy))[0];
        if (f) f.w.push(...w); else filas.push({ cy, h, w });
      }
      filas.sort((a, b) => a.cy - b.cy);
    } else for (const p of ps) {
      const f = filas[filas.length - 1];
      if (f && Math.abs(p.cy - f.cy) < Math.max(p.h, f.h) * 0.6) { f.w.push(p); f.cy = f.w.reduce((s, q) => s + q.cy, 0) / f.w.length; }
      else filas.push({ cy: p.cy, h: p.h, w: [p] });
    }
    // Un renglón con importes pero sin nombre se une con el nombre que quedó apenas arriba o abajo.
    const nombre = f => f.w.some(p => /[a-z]{4}/.test(p.l) && !/^\W*unidad(es)?\W*$/.test(p.l)), cobra = f => f.w.filter(p => monto(p.t) >= 100).length > 1;
    for (const f of filas.filter(f => cobra(f) && !nombre(f))) {
      const v = filas.filter(g => g !== f && nombre(g) && !g.w.some(p => monto(p.t) >= 100) && Math.abs(g.cy - f.cy) < f.h * 1.4 && Math.max(...g.w.filter(p => /[a-z]{2}/.test(p.l)).map(p => p.x1)) < Math.min(...f.w.filter(p => monto(p.t) >= 100).map(p => p.x0))).sort((a, b) => Math.abs(a.cy - f.cy) - Math.abs(b.cy - f.cy))[0];
      if (v) { f.w.push(...v.w); filas.splice(filas.indexOf(v), 1); }
    }
    filas.forEach(f => { f.w.sort((a, b) => a.x0 - b.x0);
      // "2,251 X6" es "2,25L X6" mal leído, no un importe.
      f.w.forEach((p, i) => { if (/^\d[.,]\d{1,2}[1I|]$/.test(p.t) && /^x\s?\d*$/i.test(f.w[i + 1]?.t || '')) p.t = p.t.slice(0, -1) + 'L'; });
      f.l = f.w.map(p => p.l).join(' '); });
    return filas;
  }

  const monto = s => {
    s = s.replace(/^[$|—–_+*~=.-]+|[|;:—–_-]+$/g, '').replace(/^(\d{4,}\.\d\d)\d$/, '$1');
    if (/^\d[\d.,]*[.,]\d{2}$/.test(s)) return +s.replace(/\D/g, '') / 100;
    return /^\d{1,3}([.,]\d{3})+$/.test(s) ? +s.replace(/\D/g, '') : null;
  };

  // La cantidad sale de importe ÷ precio, así las marcas a mano sobre la columna no molestan.
  function leerProductos(filas) {
    const prods = [], sueltos = [];
    // Columna de bultos o cantidad: sirve cuando hay descuentos y la cuenta importe ÷ precio no da entera.
    let col = null, uni = null;
    for (const nombre of [/^([b8]ultos?|bul|bts|cajas?)\W*(uni\w*\W*)?$/, /^(cant|cantidad)\W*$/]) {
      if (col) break;
      for (const f of filas) {
        const c = f.w.length > 2 && f.w.find(p => nombre.test(p.l)); if (!c) continue;
        const junto = /uni/.test(c.l), an = Math.max((c.x1 - c.x0) * (junto ? 0.6 : 1), c.h * 3), u = f.w.find(p => /^\W*uni(d|dades)?\W*$/.test(p.l) && p.cx > c.cx);
        col = { bultos: !/^cant/.test(c.l), cx: junto ? c.x0 + (c.x1 - c.x0) * 0.35 : c.cx, an, cy: f.cy };
        if (junto || u) uni = { cx: junto ? c.x1 : u.cx };
        break;
      }
    }
    // Devuelve { k, s }: s indica que son unidades sueltas (columna UNI).
    const enColumna = f => {
      if (!col || f.cy <= col.cy) return null;
      const dist = p => Math.min(Math.abs(p.cx - col.cx), uni ? Math.abs(p.cx - uni.cx) : Infinity);
      // En una columna de bultos, "1.7" o "1-/" es un 1 con una tilde de lapicera al lado.
      const leer = t => entero(t) ?? (col.bultos && /^\W*(\d{1,2})[.,\-—–/]+\w?\W*$/.exec(t) || [])[1];
      const c = f.w.map(p => ({ ...p, k: +(leer(p.t) || 0) })).filter(p => p.k > 0 && p.k < 1000 && dist(p) < col.an).sort((a, b) => dist(a) - dist(b))[0];
      return c ? { k: c.k, s: !!uni && Math.abs(c.cx - uni.cx) < Math.abs(c.cx - col.cx) } : null;
    };
    for (const f of filas) {
      const m = f.w.map((p, i) => ({ i, v: monto(p.t) })).filter(x => x.v > 0), nums = f.w.map(p => entero(p.t));
      let hallado = null;
      if (!/\b(sub ?total|total|iva \d|perc|neto)\b/.test(f.l)) for (let j = m.length - 1; j > 0 && !hallado; j--) for (let i = j - 1; i >= 0; i--) {
        const k = Math.round(m[j].v / m[i].v);
        if (k >= 1 && k <= 5000 && Math.abs(m[j].v - k * m[i].v) <= Math.min(k * 0.011 + 0.02, m[i].v * 0.02) && (!hallado || nums.includes(k) && !nums.includes(hallado.f)))
          hallado = { f: k, p: m[i].v, importe: m[j].v, hasta: m[i].i };
      }
      // Un dígito mal leído en el precio: se corrige si una sola cantidad entera lo explica.
      if (!hallado && m.length > 1 && !(col && m.length > 2) && !/total|iva \d|perc|neto|dto/.test(f.l)) {
        const b = m[m.length - 1], a = m[m.length - 2], cerca = Math.round(b.v / a.v), pa = a.v.toFixed(2);
        const posibles = [];
        for (let k = 1; k <= 1000; k++) {
          const q = (b.v / k).toFixed(2);
          if (q.length === pa.length && [...q].filter((c, i) => c !== pa[i]).length <= 1) posibles.push(k);
        }
        const k = posibles.length === 1 ? posibles[0] : cerca >= 1 && Math.abs(b.v / a.v - cerca) < 0.002 ? cerca : 0;
        if (k) hallado = { f: k, p: Math.round(b.v / k * 100) / 100, importe: b.v, hasta: a.i };
      }
      // Impuestos internos aparte: cantidad × precio + impuesto = importe. Si cierra justo, no hay duda.
      let exacta = false;
      if (m.length > 2 && !/\b(sub ?total|total|neto|perc\w*|cae)\b/.test(f.l)) {
        const a = m[0], z = m[m.length - 1];
        for (const q of m.slice(1, -1)) { const k = Math.round((z.v - q.v) / a.v); if (k >= 1 && k <= 5000 && Math.abs(k * a.v + q.v - z.v) <= k * 0.0055 + 0.02) { hallado = { f: k, p: Math.round(z.v / k * 100) / 100, importe: z.v, hasta: a.i, xf: f.w[z.i].x1 }; exacta = true; break; } }
      }
      // Con columnas de descuento o impuestos, manda la cantidad impresa y no la cuenta.
      const imp = f.cy > (col?.cy ?? Infinity) && !/\b(sub ?total|total|neto|perc\w*|cae)\b/.test(f.l) ? enColumna(f) : null, plata = m.filter(x => x.v >= 100);
      if (exacta) { if (imp?.s) hallado.s = true; } else if (imp && plata.length && (!hallado || (plata.length > 2 && imp.k !== hallado.f) || imp.s)) {
        const ult = m[m.length - 1].v, r = ult / plata[0].v;
        // El importe tiene que parecerse a precio × bultos: si no, la cantidad está mal leída.
        if (!imp.s && col.bultos && plata.length > 1 && Math.round(r) >= 1 && Math.abs(r / Math.round(r) - 1) < 0.22 && (imp.k / r > 1.5 || imp.k / r < 0.67 && r < 4 * imp.k)) imp.k = Math.round(r);
        if (imp.s && imp.k === 1 && r > 0.7) imp.s = false;
        hallado = { f: imp.k, s: imp.s, impresa: true, p: Math.round(ult / imp.k * 100) / 100, importe: ult, hasta: plata[0].i, xf: f.w[m[m.length - 1].i].x1 };
      }
      const texto = (hasta, k) => {
        const sobra = t => /^(un|uni|unid|unidad|unidades|u|cj|cja|cajas?|bultos?)\.?$/i.test(t) || /^\d+[.,]0+$/.test(t) || /^(21|105|10[.,]5|27)[%489s]?$/i.test(t) || (k && /^\d+$/.test(t) && +t % k === 0);
        const w = f.w.slice(0, hasta).map(p => p.t.replace(/^[|—_*+.,-]+|[|—_*+,-]+$/g, '')).filter(t => t && !/%$/.test(t));
        const d = w.findIndex(t => /[a-záéíóúñ]{3}/i.test(t)); if (d < 0) return '';
        const q = w.slice(d); while (q.length > 1 && !/(^|[\s\dl])x\s?\d{1,3}$/i.test(q.slice(-2).join(' ')) && (sobra(q[q.length - 1]) || q[q.length - 1].length < 3 || !/[a-z0-9]{2}/i.test(q[q.length - 1]))) q.pop();
        // Saca el código, la cantidad y "Uni" cuando quedaron pegados adelante.
        return q.join(' ').replace(/^(?:\S{1,4}\s)?\S*\d{3,}\s(?:\d{1,3}\s)?(?=.*[a-z]{4})/i, '').replace(/^uni(d|dades)?\W+/i, '');
      };
      // Qué tan segura es la lectura del nombre, de 0 a 100.
      const seguro = hasta => { const w = f.w.slice(0, hasta).filter(p => /[a-z]{3}/.test(p.l)); return w.length ? w.reduce((s, p) => s + (p.c ?? 100), 0) / w.length : 0; };
      if (hallado) {
        const n = texto(hallado.hasta, hallado.f);
        if (n) prods.push({ cf: seguro(hallado.hasta), uni: f.w.some(p => /(^|[\d\W])uni(d|dades)?\W*$/.test(p.l) && p.x1 < f.w[hallado.hasta].x0), n, f: hallado.f, p: hallado.p, importe: hallado.importe, cy: f.cy, s: hallado.s, impresa: hallado.impresa, xf: hallado.xf });
      } else {
        // Precio e importe leídos pero sin cuenta exacta: hay que revisarlo a mano.
        const n = plata.length >= 2 && !/total|iva \d|perc|neto|dto|cae/.test(f.l) ? texto(plata[0].i) : '';
        const r = col?.bultos && plata.length > 1 ? m[m.length - 1].v / plata[0].v : 0, k = Math.round(r);
        // No se ve la cantidad, pero el importe es casi un múltiplo del precio del bulto.
        if (n && k >= 1 && k < 30 && r / k > 0.78 && r / k < 1.22 && f.cy > col.cy) { const v = m[m.length - 1].v; prods.push({ cf: seguro(plata[0].i), n, f: k, p: Math.round(v / k * 100) / 100, importe: v, cy: f.cy, impresa: true, xf: f.w[m[m.length - 1].i].x1 }); }
        else if (n) sueltos.push({ cf: seguro(plata[0].i), n, p: col ? '' : m[m.length - 2].v, i: m[m.length - 1].v, xf: f.w[m[m.length - 1].i].x1, cy: f.cy, h: f.h });
      }
    }
    if (!prods.length) return null;
    // Si al renglón le falta el importe de la última columna, no lo reemplaza por el de otra.
    const xs = [...prods, ...sueltos].map(x => x.xf).filter(Boolean).sort((a, b) => a - b), xm = xs[xs.length >> 1], ancho = Math.max(...filas.flatMap(f => f.w.map(p => p.x1)));
    prods.forEach(x => { if (x.xf < xm - ancho * 0.05) { x.p = ''; x.importe = 0; x.sin = true; } });
    sueltos.forEach(x => { if (x.xf < xm - ancho * 0.05) delete x.i; });
    return { prods, sueltos, filas, comprobado: cierra(prods, sueltos, filas) };
  }

  // El último número del CUIT es de control: descarta los mal leídos.
  const cuitBien = c => c.length === 11 && (11 - [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((s, q, i) => s + q * c[i], 0) % 11) % 11 === +c[10];

  // Proveedor, número, CUIT y monto total de la boleta.
  function leerDatos(filas, prods, seguro) {
    const ini = Math.min(...prods.map(x => x.cy)), fin = Math.max(...prods.map(x => x.cy)), d = { prov: '', num: '', cuit: '', monto: '', desc: '', iva: '', perc: '', nombres: [], mia: '' };
    const linea = f => f.w.map(p => p.t).join(' ');
    let cliente = false; // desde la línea del cliente, el CUIT ya no es el del proveedor
    for (const f of filas.filter(f => f.cy < ini)) {
      const t = linea(f);
      d.num ||= (/(?:^|\D)(\d{4,5})\s?[-–—]\s?(\d{7,8})(?!\d)/.exec(t) || []).slice(1).join('-');
      if (/\b(sres?|senor(es)?|nombre|cliente|domicilio|direccion)\b/.test(f.l)) cliente = true;
      if (!cliente || /ing\.? ?brutos/.test(f.l)) { const c = (/(?:^|\D)((?:20|23|24|27|30|33|34)[-–]?\d{8}[-–]?\d)(?!\d)/.exec(t) || ['', ''])[1].replace(/\D/g, ''); if (cuitBien(c)) d.cuit ||= c; }
      // "Señores: EJEMPLO SAS": esa es la razón social del comercio que recibe, no la del proveedor.
      const yo = /\b(?:sres?|se[ñn]or(?:es)?|nombre|cliente)\b\W*(?:\d+\W+)?(?:cliente\W+|\d+\W+)?([A-ZÁÉÍÓÚÑ&][A-ZÁÉÍÓÚÑ&.' ]{4,60})/i.exec(t);
      if (yo && !d.mia) { const w = yo[1].split(' ').filter(q => q.length > 1); if (w.length > 1 && w.every(q => q === q.toUpperCase())) d.mia = w.join(' '); }
      if (!/\b(sres?|senor(es)?|nombre|cliente|domicilio|razon social)\b/.test(f.l)) {
        const m = /([A-ZÁÉÍÓÚÑ&][A-ZÁÉÍÓÚÑ&.' ]{2,40}?)\s+(S\.?\s?R\.?\s?L|S\.?\s?A\.?\s?S|S\.?\s?A|S\.?\s?C\.?\s?A)\.?(?=\s|$)/.exec(t);
        if (m) d.nombres.push(m[1].split(' ').filter(w => w.length > 1 || w === '&' || w === 'Y').join(' ') + ' ' + m[2].replace(/[.\s]/g, ''));
      }
    }
    d.prov = d.nombres[0] || '';
    const plata = f => (f.l.replace(/(\d[.,])\s+(\d\d)\b/g, '$1$2').match(/\d[\d.,]*\d/g) || []).map(monto).filter(x => x > 0);
    const abajo = filas.filter(f => f.cy > fin + f.h * 0.6), pies = abajo.flatMap(plata);
    const suma = prods.reduce((s, x) => s + x.importe, 0), total = Math.max(0, ...pies);
    // Un total menor que la suma, o más del doble, es una mala lectura: mejor dejarlo vacío.
    // Si a la derecha hay más importes, no es el total sino un subtotal.
    const sub = abajo.some(f => { const w = f.w.filter(p => monto(p.t) >= 100), i = w.findIndex(p => monto(p.t) === total); return i >= 0 && i < w.length - 1; });
    if (suma && total >= suma * 0.98 && total <= suma * 2 && (seguro || !sub)) { d.monto = total; d.dudaMonto = !seguro; }
    else {
      // No coincide con los productos leídos: vale solo si está al lado de la palabra "total" y es el importe más alto. Queda para comprobar.
      const t = Math.max(0, ...abajo.flatMap((f, i) => !/\btotal\b/.test(f.l) || /sub ?-?total|total (de )?(bultos|unid|items|art|kg|cajas)/.test(f.l) ? [] : plata(f).length ? plata(f) : abajo.slice(i + 1, i + 3).flatMap(plata)));
      if (t >= 100 && t === total && !sub && t >= suma * 0.5) { d.monto = t; d.dudaMonto = true; }
    }
    // Subtotal + IVA + percepciones tienen que dar el total: confirma la lectura, o corrige una cifra mal leída.
    if (d.dudaMonto) {
      const w = [...new Set(pies)].filter(x => x !== d.monto && x > 1 && x < d.monto).sort((a, b) => b - a).slice(0, 9), t = d.monto.toFixed(2), a1 = new Set();
      for (let q = 1; q < 1 << w.length; q++) {
        const g = w.filter((_, i) => q >> i & 1); if (g.length < 2 || g[0] < d.monto * 0.5) continue;
        const v = g.reduce((s, x) => s + x, 0).toFixed(2), n = v.length === t.length ? [...v].filter((c, i) => c !== t[i]).length : 9;
        if (Math.abs(v - t) < 0.03) { a1.clear(); a1.add(t); break; } if (n === 1) a1.add(v);
      }
      if (a1.size === 1) { d.monto = +[...a1][0]; d.dudaMonto = false; }
    }
    d.remito = !d.num && filas.some(f => /remito|presupuesto|no valid[oa] como factura/.test(f.l)) && !filas.some(f => /\bfactura\b/.test(f.l) && !/no valid/.test(f.l));
    // Descuento, IVA y percepciones del pie: solo se usan si la cuenta cierra con el total.
    const pie = filas.filter(f => f.cy > fin + f.h * 0.6), clase = l => /^(desc|dto|bonif)/.test(l) ? 'desc' : /^i\.?v\.?a/.test(l) ? 'iva' : /^(perc|iibb|ibb|ii\.?bb|ret|internos|dgr|tasa)/.test(l) ? 'perc' : '';
    const v = { desc: 0, iva: 0, perc: 0 }, usados = new Set();
    pie.forEach((f, i) => f.w.forEach((p, j) => {
      const c = clase(p.l); if (!c) return;
      const sig = f.w.slice(j + 1), corte = sig.findIndex(q => clase(q.l) && clase(q.l) !== c || /total|neto/.test(q.l));
      const libre = q => monto(q.t) > 0 && !usados.has(q);
      const q = (corte < 0 ? sig : sig.slice(0, corte)).find(libre) || (f.w.some(q => monto(q.t) > 0) ? null : pie.slice(i + 1, i + 3).flatMap(g => g.w).find(q => libre(q) && q.x0 < p.x1 + p.h && q.x1 > p.x0 - p.h));
      if (q) { usados.add(q); v[c] += monto(q.t); }
    }));
    if (d.monto && usados.size && Math.abs(suma - v.desc + v.iva + v.perc - d.monto) <= prods.length * 0.01 + 0.05) for (const c in v) if (v[c]) d[c] = Math.round(v[c] * 100) / 100;
    return d;
  }

  // La lectura está completa si los importes suman el subtotal, o el total con sus impuestos.
  function cierra(prods, sueltos, filas) {
    if (sueltos.length || prods.length < 2 || prods.some(x => x.sin)) return false;
    const suma = prods.reduce((s, x) => s + x.importe, 0), margen = prods.length * 0.01 + 0.02;
    // Solo cuenta lo que está debajo del último producto: así un renglón salteado no pasa por impuesto.
    const fin = Math.max(...prods.map(x => x.cy));
    const pies = filas.filter(f => f.cy > fin + f.h * 0.6).map(f => f.l.replace(/(\d[.,])\s+(\d\d)\b/g, '$1$2'));
    const entera = String(Math.floor(suma + 0.005));
    if (entera.length > 3 && pies.some(l => l.split(' ').some(t => t.replace(/[.,]\d{0,2}$/, '').replace(/\D/g, '') === entera))) return true;
    const montos = ls => [...new Set(ls.flatMap(l => (l.match(/\d[\d.,]*\d/g) || []).map(monto)).filter(x => x > 1))].slice(-14);
    const total = Math.max(0, ...montos(pies)), resto = total - suma;
    const w = montos(pies.filter(l => /\b(iva|perc|iibb|ibb|imp|ret|dgr|tasa)/.test(l))).filter(x => x !== total);
    if (Math.abs(resto) <= margen) return true;
    if (!(resto > 0)) return false;
    return w.some((a, i) => Math.abs(a - resto) <= margen || w.some((b, j) => j > i && (Math.abs(a + b - resto) <= margen || w.some((c, k) => k > j && Math.abs(a + b + c - resto) <= margen))));
  }

  // Junta dos lecturas de la misma foto: una puede tener el renglón que a la otra le faltó.
  function juntar(a, b) {
    // Con cantidades impresas, cada renglón se completa con lo que leyó mejor la otra pasada (las dos ven la misma hoja).
    if ([...a.prods, ...b.prods].some(x => x.impresa)) {
      const cerca = (x, l) => l.find(y => Math.abs(y.cy - x.cy) < 14), todos = [...a.prods, ...b.prods.filter(x => !cerca(x, a.prods))];
      const prods = todos.map(x => { const y = x.sin && cerca(x, b.prods), z = y && !y.sin ? { ...y, n: x.n } : x, i = z.sin && cerca(z, [...a.sueltos, ...b.sueltos].filter(q => q.i))?.i;
        return i ? { ...z, p: Math.round(i / z.f * 100) / 100, importe: i, sin: false } : z; }).sort((x, y) => x.cy - y.cy);
      const sueltos = [...a.sueltos, ...b.sueltos.filter(x => !cerca(x, a.sueltos))].filter(x => !cerca(x, prods));
      return { prods, sueltos, filas: a.filas, otras: b.filas, comprobado: cierra(prods, sueltos, a.filas) || cierra(prods, sueltos, b.filas) };
    }
    const libres = a.prods.map(x => x.importe), nuevos = b.prods.filter(x => { const i = libres.findIndex(v => Math.abs(v - x.importe) < 0.02); if (i >= 0) libres.splice(i, 1); return i < 0; });
    const prods = [...a.prods, ...nuevos].sort((x, y) => x.cy - y.cy);
    const sueltos = a.sueltos.filter(x => !nuevos.some(y => Math.abs(y.cy - x.cy) < x.h));
    const listo = cierra(prods, sueltos, a.filas) || cierra(prods, sueltos, b.filas);
    return listo ? { prods, sueltos, filas: a.filas, comprobado: true } : b.prods.length > a.prods.length ? b : a;
  }

  const pl = (n, s) => n + ' ' + s + (n === 1 ? '' : 's');
  // Lista de lo que dice la boleta.
  let abierto = false;
  function detalle() {
    $('detalle').replaceChildren();
    const filas = datos.filas.filter(x => !x.mano); if (!datos.foto || !filas.length) return;
    const el = (tag, t) => { const e = document.createElement(tag); if (t !== undefined) e.textContent = t; return e; };
    const fila = (tag, ...c) => { const tr = el('tr'); tr.append(...c.map(t => el(tag, t))); return tr; };
    const tabla = el('table'), cab = el('thead'), cuerpo = el('tbody'), caja = el('details');
    cab.append(fila('th', 'Producto', 'Cant.', 'Importe'));
    filas.forEach(x => { const v = importeFila(x); cuerpo.append(fila('td', x.n, x.f === '' ? '¿?' : x.f, v ? plata(v) : '¿?')); });
    tabla.append(cab, cuerpo); caja.open = abierto; caja.ontoggle = () => { abierto = caja.open; };
    caja.append(el('summary', 'Ver lo que dice la boleta (' + pl(filas.length, 'producto') + ')'), tabla); $('detalle').append(caja);
  }
  window.alCalcular = () => { detalle(); if (window.alCambiar) alCambiar(); };

  const lienzo = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
  // Con desde y hasta (de 0 a 1) prepara solo esa franja de la hoja: así se puede ampliar sin llenar la memoria.
  async function preparar(archivo, giro = 0, lado = 2400, desde = 0, hasta = 1) {
    const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const k = Math.min(lado / 800, lado / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k), de = giro % 180 !== 0;
    const A = de ? h : w, H = de ? w : h, c = lienzo(A, Math.round(H * (hasta - desde))), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.translate(A / 2, H / 2 - Math.round(H * desde)); x.rotate(giro * Math.PI / 180); x.drawImage(img, -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    // Fondo borroso para compensar sombras y el color de la luz.
    const p = lienzo(Math.max(1, c.width >> 5), Math.max(1, c.height >> 5)), px = p.getContext('2d'); px.imageSmoothingQuality = 'high'; px.drawImage(c, 0, 0, p.width, p.height);
    const f = lienzo(c.width, c.height), fx = f.getContext('2d', { willReadFrequently: true }); fx.imageSmoothingQuality = 'high'; fx.drawImage(p, 0, 0, c.width, c.height);
    const a = x.getImageData(0, 0, c.width, c.height), z = fx.getImageData(0, 0, c.width, c.height).data, d = a.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / Math.max(z[i], 20), g = d[i + 1] / Math.max(z[i + 1], 20), b = d[i + 2] / Math.max(z[i + 2], 20);
      // La tinta de lapicera es de color y lo impreso es negro: se borran tildes, cruces y firmas.
      const tinta = TINTA && Math.max(r, g, b) - Math.min(r, g, b) > TINTA;
      d[i] = d[i + 1] = d[i + 2] = tinta ? 235 : Math.min(255, (r * 3 + g * 6 + b) / 10 * 225);
    }
    x.putImageData(a, 0, 0);
    return c;
  }
  const TINTA = 0.2;

  // Papel doblado o foto inclinada: mide hacia dónde bajan los renglones en cada zona y devuelve la función que los endereza.
  function medirCurva(c) {
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data, pts = [];
    const oscuro = (x, y) => d[(y * W + x) * 4] < 120, L = 24, cols = Math.ceil(W / L), dens = new Float32Array(cols * Math.ceil(H / L));
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (oscuro(x, y)) dens[(y / L | 0) * cols + (x / L | 0)] += 4 / L / L;
    // Las zonas muy llenas son la mesa, un logo o un código QR, no texto.
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 3) if (oscuro(x, y) && dens[(y / L | 0) * cols + (x / L | 0)] < 0.45) pts.push([x, y]);
    if (pts.length < 2000) return null;
    if (pts.length > 26000) { const k = pts.length / 26000; let j = 0; for (let i = 0; i < pts.length; i += k) pts[j++] = pts[i | 0]; pts.length = j; }
    const h = new Float32Array((H >> 1) + 400);
    const nitidez = (ps, f) => { h.fill(0); let a = h.length, z = 0, s = 0; for (const p of ps) { const y = (f(p) >> 1) + 200; if (y > 0 && y < h.length - 1) { h[y]++; if (y < a) a = y; if (y > z) z = y; } } for (let k = a; k <= z + 1; k++) { const q = h[k] - h[k - 1]; s += q * q; } return s; };
    const base = (x, y) => { const u = 2 * x - 1, v = 2 * y - 1; return [u, u * u, u ** 3, u ** 4, u * v, u * u * v, u ** 3 * v, u * v * v]; };
    const der = (x, y) => { const u = 2 * x - 1, v = 2 * y - 1; return [1, 2 * u, 3 * u * u, 4 * u ** 3, v, 2 * u * v, 3 * u * u * v, v * v].map(q => q * 2); };
    const medir = (NX, NY, tw, th, lim, paso, g) => {
      const zonas = [], q = g ? pts.map(p => [p[0], g(p)]) : pts;
      for (let i = 0; i < NX; i++) { const col = q.filter(p => Math.abs(p[0] - (i + 0.5) / NX * W) < tw * W / 2); for (let j = 0; j < NY; j++) {
        const cx = (i + 0.5) / NX * W, cy = (j + 0.5) / NY * H, ps = col.filter(p => Math.abs(p[1] - cy) < th * H / 2);
        if (ps.length < 110) continue;
        const v = []; for (let m = -lim; m <= lim + 1e-6; m += paso) v.push([nitidez(ps, p => p[1] - m * (p[0] - cx)), m]);
        const orden = v.map(q => q[0]).sort((a, b) => a - b), top = v.reduce((a, b) => b[0] > a[0] ? b : a), fuerza = top[0] / orden[orden.length >> 1];
        if (fuerza > 1.25) zonas.push({ x: cx / W, y: cy / H, f: der(cx / W, cy / H), t: top[1] * W / H, w: 1, g: Math.min(3, fuerza - 1) });
      } }
      return zonas;
    };
    const zonas = medir(14, 7, 0.115, 0.215, 0.24, 0.008);
    if (zonas.length < 10) return null;
    // Hoja ya derecha (escaneo, captura o foto bien sacada): no hace falta enderezar.
    if (zonas.filter(z => Math.abs(z.t) > 0.009 * W / H).length < zonas.length * 0.08) return null;
    const n = 8; let k = Array(n).fill(0);
    for (let v = 0; v < 8; v++) {
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? 0.02 : 0)));
      for (const p of zonas) for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += p.w * p.g * p.f[i] * p.f[j]; A[i][n] += p.w * p.g * p.f[i] * p.t; }
      for (let i = 0; i < n; i++) { let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r; [A[i], A[m]] = [A[m], A[i]];
        for (let r = 0; r < n; r++) if (r !== i) { const q = A[r][i] / A[i][i]; for (let j = i; j <= n; j++) A[r][j] -= q * A[i][j]; } }
      k = A.map((r, i) => r[n] / r[i]);
      zonas.forEach(p => { const e = Math.abs(p.f.reduce((s, q, i) => s + q * k[i], 0) - p.t) / 0.025; p.w = 1 / (1 + e * e); });
    }
    // Ajuste fino: mueve cada coeficiente mientras los renglones de toda la hoja queden más nítidos.
    const S = (x, y, c = k) => { const u = 2 * x - 1, v = 2 * y - 1; return u * (c[0] + u * (c[1] + u * (c[2] + u * c[3])) + v * (c[4] + u * (c[5] + u * c[6]) + v * c[7])); };
    const pocos = pts.filter((_, i) => i % Math.ceil(pts.length / 25000) === 0);
    const nota = c => nitidez(pocos, p => { const x = p[0] / W, y = p[1] / H; return (y - S(x, y - S(x, y, c), c)) * H; });
    let mejor = nota(k);
    for (let paso = 0.004; paso > 0.0004; paso /= 2) for (let v = 0; v < 2; v++) for (let i = 0; i < n; i++) for (const z of [paso, -paso]) {
      const c = k.slice(); c[i] += z; const q = nota(c); if (q > mejor) { mejor = q; k = c; }
    }
    // Lo que queda son arrugas chicas: se corrigen zona por zona.
    let F = (x, y) => S(x, y);
    for (let v = 0; v < 2; v++) {
      const antes = F, z = medir(22, 8, 0.09, 0.2, 0.07, 0.0035, p => { const x = p[0] / W, y = p[1] / H; return (y - antes(x, y - antes(x, y))) * H; }), M = 44, N = 16, g = [];
      if (z.length < 20) break;
      for (let j = 0; j <= N; j++) {
        const fila = [0]; let ant = 0;
        for (let i = 0; i <= M; i++) {
          let a = 0, b = 0.3; for (const q of z) { const k = q.g * Math.exp(-(((q.x - i / M) / 0.035) ** 2 + ((q.y - j / N) / 0.09) ** 2) / 2); a += k * q.t; b += k; }
          if (i) fila.push(fila[i - 1] + (a / b + ant) / 2 / M); ant = a / b;
        }
        g.push(fila.map(q => q - fila[M >> 1]));
      }
      const R = (x, y) => { const u = Math.min(M - 1e-6, Math.max(0, x * M)), t = Math.min(N - 1e-6, Math.max(0, y * N)), i = u | 0, j = t | 0, p = u - i, q = t - j;
        return (g[j][i] * (1 - p) + g[j][i + 1] * p) * (1 - q) + (g[j + 1][i] * (1 - p) + g[j + 1][i + 1] * p) * q; };
      F = (x, y) => { const r = R(x, y); return r + antes(x, y + r); };
    }
    return [0.1, 0.25, 0.75, 0.9].some(x => Math.abs(F(x, 0.4)) * H > 6) ? F : null;
  }
  function enderezar(c, S) {
    const W = c.width, H = c.height, o = lienzo(W, H), x = o.getContext('2d'), a = c.getContext('2d').getImageData(0, 0, W, H).data, s = x.createImageData(W, H), d = s.data, paso = 16;
    for (let X = 0; X < W; X++) for (let Y0 = 0; Y0 < H; Y0 += paso) {
      const s0 = S(X / W, Y0 / H) * H, s1 = S(X / W, (Y0 + paso) / H) * H;
      for (let q = 0; q < paso && Y0 + q < H; q++) {
        const y = Y0 + q + s0 + (s1 - s0) * q / paso, e = Math.floor(y), r = y - e, i = ((Y0 + q) * W + X) * 4;
        const v = e < 0 || e >= H - 1 ? 255 : a[(e * W + X) * 4] * (1 - r) + a[((e + 1) * W + X) * 4] * r;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
    }
    x.putImageData(s, 0, 0); return o;
  }

  // Acerca una franja de la hoja: la vuelve a tomar de la foto original, más grande, y la endereza igual que la hoja entera.
  async function acercar(archivo, giro, F, y0, y1, lado = 3600) {
    const m = 0.07, a = Math.max(0, y0 - m), b = Math.min(1, y1 + m), c = await preparar(archivo, giro, lado, a, b), W = c.width, H = c.height / (b - a);
    const o = lienzo(W, Math.max(1, Math.round(H * (y1 - y0)))), x = o.getContext('2d'), d0 = H * (y0 - a);
    if (!F) { x.drawImage(c, 0, -Math.round(d0)); return o; }
    const g = c.getContext('2d').getImageData(0, 0, W, c.height).data, s = x.createImageData(W, o.height), d = s.data, paso = 16;
    for (let X = 0; X < W; X++) for (let Y0 = 0; Y0 < o.height; Y0 += paso) {
      const v0 = y0 + Y0 / H, v1 = v0 + paso / H, s0 = F(X / W, v0) * H, s1 = F(X / W, v1) * H;
      for (let q = 0; q < paso && Y0 + q < o.height; q++) {
        const y = d0 + Y0 + q + s0 + (s1 - s0) * q / paso, e = Math.floor(y), r = y - e, i = ((Y0 + q) * W + X) * 4;
        const v = e < 0 || e >= c.height - 1 ? 255 : g[(e * W + X) * 4] * (1 - r) + g[((e + 1) * W + X) * 4] * r;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
    }
    x.putImageData(s, 0, 0); return o;
  }
  // Recorte chico de la hoja, para mostrarle a la persona lo que no se entendió.
  function recorte(hoja, y0, y1, ancho = 900, x1 = hoja.width) {
    y0 = Math.max(0, y0); y1 = Math.min(hoja.height, y1); const k = Math.min(1, ancho / x1), c = lienzo(Math.round(x1 * k), Math.max(1, Math.round((y1 - y0) * k)));
    c.getContext('2d').drawImage(hoja, 0, y0, x1, y1 - y0, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6);
  }

  const avisar = (t, tipo = 'lee') => { $('lectura').textContent = t; $('lectura').className = 'ayuda ' + tipo; };
  // Varios lectores a la vez: cada uno lee una franja de la hoja.
  const LECTORES = ((navigator.hardwareConcurrency || 4) >= 6 && (navigator.deviceMemory || 4) >= 4 ? 3 : 2);
  let motor, avance = [], fase = 'leyendo';
  function cargarMotor() {
    return motor ||= (async () => {
      if (!window.Tesseract) await new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = window.ED_OCR?.script || CDN; if (!window.ED_OCR) { s.integrity = SRI; s.crossOrigin = 'anonymous'; }
        s.onload = ok; s.onerror = mal; document.head.append(s);
      });
      const crear = i => Tesseract.createWorker('spa', 1, { ...(window.ED_OCR?.opciones || { langPath: IDIOMA, gzip: false, cachePath: 'rapido' }), logger: m => { if (m.status === 'recognizing text') avance[i] = m.progress; } });
      // El primero baja el idioma y los demás lo toman del teléfono.
      const uno = await crear(0);
      return [uno, ...await Promise.all(Array.from({ length: LECTORES - 1 }, (_, i) => crear(i + 1)))];
    })().catch(e => { motor = null; throw e; });
  }
  // Corta la hoja en franjas por los espacios en blanco entre renglones y las lee en paralelo.
  async function leerHoja(hoja, modo) {
    const ws = await cargarMotor(), W = hoja.width, H = hoja.height, d = hoja.getContext('2d').getImageData(0, 0, W, H).data, tinta = new Float32Array(H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 4) if (d[(y * W + x) * 4] < 130) tinta[y]++;
    const total = tinta.reduce((a, b) => a + b, 0), cortes = [0];
    for (let k = 1, y = 0, s = 0; k < ws.length; k++) {
      while (y < H && s < total * k / ws.length) s += tinta[y++];
      let mejor = y, menos = Infinity; const r = H * 0.05;
      for (let q = Math.max(8, Math.round(y - r)); q < Math.min(H - 8, y + r); q++) { let t = Math.abs(q - y) / r; for (let i = -3; i <= 3; i++) t += tinta[q + i]; if (t < menos) { menos = t; mejor = q; } }
      cortes.push(mejor);
    }
    cortes.push(H); avance = ws.map(() => 0);
    const partes = await Promise.all(ws.map(async (w, i) => {
      const a = cortes[i], h = cortes[i + 1] - a; if (h < 20) return [];
      const c = lienzo(W, h); c.getContext('2d').drawImage(hoja, 0, -a);
      await w.setParameters({ tessedit_pageseg_mode: modo });
      const { data } = await w.recognize(c);
      return (data.words || []).map(p => ({ text: p.text, c: p.confidence, line: p.line, bbox: { x0: p.bbox.x0, x1: p.bbox.x1, y0: p.bbox.y0 + a, y1: p.bbox.y1 + a } }));
    }));
    return partes.flat();
  }

  // Saca del nombre cuántas unidades trae el bulto: "2,25 L X6" o "12X37GR".
  // En "12X37GR" la factura puede cobrar la caja o la unidad: se elige lo que da un precio por gramo parecido al del resto.
  function empaques(prods) {
    const kg = { KG: 1000, L: 1000, LT: 1000, LTS: 1000 }, a = [];
    for (const x of prods) {
      const n = x.n.toUpperCase().replace(/,(?=\d)/g, '.'), u = v => { x.u = v; };
      let m = /((?:\d{1,3}\s*X\s*)+)(\d+(?:\.\d+)?)\s*(GRS?|G|KG|ML|CC|LTS?|L)\b/.exec(n);
      if (m) {
        const v = m[1].split('X').map(t => parseInt(t)).filter(Boolean), peso = +m[2] * (kg[m[3]] || 1), ops = [1];
        for (const q of v.reverse()) ops.push(ops[ops.length - 1] * q);
        x.ops = [...new Set(ops)]; x.peso = peso; x.bebida = /^(ML|CC|L|LTS?)$/.test(m[3]);
        if (!x.bebida) a.push(x);
        const caja = x.ops[x.ops.length - 1]; u(!x.bebida && x.f % caja === 0 ? 1 : caja);
      } else {
        const doble = /(?:^|\s)(\d{1,2})\s?X\s?(\d{1,2})(?:\s+\d{3}|\s*$)/.exec(n), medio = /(?:^|[\s])X\s?(\d{1,2})\s+(?:\d|PET|CAN|LATA|VR)/.exec(n);
        m = doble ? [0, doble[1] * doble[2]] : medio || /(?:^|[\s\d.LGCM])X\s*(\d{1,3})\s*(?:U|UN|UNID|UNIDADES)?\.?$/.exec(n);
        u(m && +m[1] > 0 && +m[1] <= 144 ? +m[1] : '');
      }
    }
    if (a.length >= 4) {
      const lej = (x, o, c) => Math.abs(Math.log(x.p / (o * x.peso) / c)), mejor = (x, c) => x.ops.reduce((p, o) => lej(x, o, c) < lej(x, p, c) ? o : p);
      let centro = 0, costo = Infinity;
      for (const y of a) for (const o of y.ops) {
        const c = y.p / (o * y.peso), t = a.reduce((s, x) => s + lej(x, mejor(x, c), c), 0);
        if (t < costo) { costo = t; centro = c; }
      }
      a.forEach(x => { x.u = mejor(x, centro); });
    }
    prods.forEach(x => { if (x.uni && !(x.u > 1)) x.s = true; if (x.s) { x.b = x.ops ? x.ops[x.ops.length - 1] : x.u || undefined; x.u = 1; } else if (x.ops && x.u === 1) x.b = x.ops[x.ops.length - 1]; });
    return prods;
  }

  // Pasa lo leído a la app (datos, guardar y pintar están en factura.html). Lo que no se entendió queda con su recorte para preguntarlo.
  function mostrarLista({ prods, sueltos, comprobado, final }, d, hoja) {
    const n = prods.length + sueltos.length, alto = hoja.height, dudosos = [...prods, ...sueltos].filter(x => x.cf < 62 || !/[a-záéíóúñ]{4}/i.test(x.n)).slice(0, 8);
    const fila = x => ({ i: x.i, n: x.n, f: x.f ?? '', p: x.p, u: x.u, b: x.b, s: x.s, img: dudosos.includes(x) ? recorte(hoja, x.cy - 34, x.cy + 34, 800, Math.round(hoja.width * 0.62)) : undefined });
    const lista = empaques([...prods, ...sueltos].sort((a, b) => a.cy - b.cy)).map(fila);
    // La boleta que estaba a la vista queda guardada, salvo que sea otra foto de la misma.
    if (window.alGuardarBoleta) alGuardarBoleta(d.num);
    datos = { ...d, filas: lista, foto: true, comprobado, final };
    // Si falta un solo importe y los demás son finales, sale por diferencia con el total.
    const sin = lista.filter(x => !importeFila(x));
    if (final && datos.monto && !d.dudaMonto && sin.length === 1) {
      const v = datos.monto - lista.reduce((s, x) => s + importeFila(x), 0);
      if (v > 100 && v < datos.monto * 0.5) { sin[0].i = Math.round(v * 100) / 100; if (sin[0].f !== '') sin[0].p = Math.round(v / sin[0].f * 100) / 100; }
    }
    if (!datos.monto && final && comprobado) datos.monto = Math.round(prods.reduce((s, x) => s + x.importe, 0) * 100) / 100;
    const ys = [...prods, ...sueltos].map(x => x.cy);
    if (!n) datos.hoja = recorte(hoja, 0, alto);
    else {
      if (!datos.num || !datos.prov || datos.dudaNum) datos.cab = recorte(hoja, 0, Math.max(alto * 0.12, Math.min(...ys) - 20));
      if (!datos.monto || datos.dudaMonto) datos.pie = recorte(hoja, Math.min(alto * 0.8, Math.max(...ys) + 20), alto);
    }
    if (window.alLeerBoleta) alLeerBoleta();
    guardar(); pintar();
    if (!n) return avisar('No pude leer los productos de esta boleta' + (datos.monto ? ', pero sí el total' : '') + '. Si está escrita a mano, mira la foto de abajo y completa lo que falte.', 'mal');
    avisar('✓ Leí ' + pl(n, 'producto') + (datos.monto ? ' y el total: ' + plata(datos.monto) : '') + '. ' + (!datos.monto ? 'No pude leer el total: escríbelo abajo.' : datos.dudaMonto ? 'Comprueba el total con la foto.' : comprobado ? 'Los importes suman igual que la boleta.' : 'No pude comprobar la suma: fíjate que no falte ningún producto.'), !datos.monto ? 'mal' : comprobado ? 'bien' : 'lee');
  }

  $('archivo').addEventListener('change', async ev => {
    const archivos = [...ev.target.files]; ev.target.value = ''; if (!archivos.length) return;
    const malas = [];
    for (const [i, archivo] of archivos.entries()) {
      const cual = archivos.length > 1 ? 'Boleta ' + (i + 1) + ' de ' + archivos.length + ': ' : '';
      const foto = window.alFotoBoleta ? alFotoBoleta(archivo) : null; fase = 'leyendo';
      const reloj = setInterval(() => avisar(cual + fase + '… ' + Math.round((avance.reduce((a, b) => a + b, 0) / (avance.length || 1)) * 100) + ' %'), 200);
      avisar(cual + 'preparando la foto…');
      let ok = false;
      try { ok = await leerFoto(archivo, () => { clearInterval(reloj); return foto; }); }
      catch (e) { console.error(e); clearInterval(reloj); avisar('No pude leer la foto. Revisa tu conexión y prueba otra vez, o completa los datos a mano.', 'mal'); }
      if (!ok) malas.push(i + 1);
    }
    if (window.alTerminar) alTerminar();
    if (malas.length && archivos.length > 1) avisar('No pude leer bien ' + (malas.length === 1 ? 'la foto ' : 'las fotos ') + malas.join(', ') + ' de ' + archivos.length + '. Tócala en la lista y completa los datos, o quítala con la ✕ y saca otra más de cerca.', 'mal');
    else if (archivos.length > 1) avisar('✓ Leí las ' + archivos.length + ' boletas.', 'bien');
  });
  // Las palabras de una franja acercada, con las medidas de la hoja entera.
  async function leerFranja(archivo, giro, F, hoja, y0, y1, modo) {
    const c = await acercar(archivo, giro, F, y0, y1), k = hoja.width / c.width, y = y0 * hoja.height;
    return (await leerHoja(c, modo)).map(p => ({ ...p, line: undefined, bbox: { x0: p.bbox.x0 * k, x1: p.bbox.x1 * k, y0: p.bbox.y0 * k + y, y1: p.bbox.y1 * k + y } }));
  }
  const DATOS = ['prov', 'num', 'cuit', 'monto', 'desc', 'iva', 'perc'];
  // Completa a con lo que solo leyó b.
  function completar(a, b) {
    if (/-\d{8}$/.test(b.num) && a.num && !/-\d{8}$/.test(a.num)) a.num = b.num;
    if (b.monto && !b.dudaMonto && a.dudaMonto) { a.monto = b.monto; a.dudaMonto = false; }
    else if (b.monto && b.monto === a.monto) a.dudaMonto = false; // dos lecturas iguales
    else if (!a.monto && b.monto) a.dudaMonto = b.dudaMonto;
    for (const k of DATOS) a[k] ||= b[k] || '';
    a.nombres = [...new Set([...a.nombres, ...b.nombres])]; a.mia ||= b.mia;
    a.remito = (a.remito || b.remito) && !a.num; return a;
  }
  // Devuelve true si pudo sacar los productos.
  async function leerFoto(archivo, listo) {
    let lista = null, varias = 0, hojas = {}, mejorHoja = null, final = false;
    const vistas = [];
    const probar = palabras => [false, true].filter(q => !q || palabras.some(p => p.line)).map(q => renglones(palabras, q)).map(filas => { const l = leerProductos(filas); return { filas, l, v: !l ? 0 : l.comprobado ? 1e6 : l.prods.filter(x => !x.sin).length * 10 - l.sueltos.length - l.prods.filter(x => x.sin).length }; }).sort((a, b) => b.v - a.v)[0];
    for (const [giro, modo] of [[0, '3'], [0, '6'], [90, '3'], [270, '3']]) {
      if (!hojas[giro]) { const h = await preparar(archivo, giro), F = medirCurva(h); hojas = { [giro]: { F, giro, hoja: F ? enderezar(h, F) : h } }; }
      const palabras = await leerHoja(hojas[giro].hoja, modo);
      // Dos formas de armar los renglones: queda la que encuentra más productos completos.
      const { filas, l: nueva } = probar(palabras);
      varias = Math.max(varias, new Set(filas.filter(f => /factura/.test(f.l)).map(f => (/(?:^|\D)(\d{4,5}[-–—]\d{8})(?!\d)/.exec(f.w.map(p => p.t).join(' ').replace(/\s?([-–—])\s?/g, '$1')) || [])[1]).filter(Boolean)).size, filas.filter(f => /descripcion/.test(f.l) && /precio|importe|subtotal/.test(f.l)).length);
      // La orientación buena es la que deja más palabras legibles.
      const claras = palabras.filter(p => p.c > 70 && /[a-z]{4}|\d{3}/i.test(p.text)).length;
      if (nueva ? !lista || giro === mejorHoja.giro : !lista && claras > (mejorHoja?.claras || 0) * 1.3) { if (mejorHoja?.giro !== giro) vistas.length = 0; mejorHoja = { ...hojas[giro], claras }; }
      if (mejorHoja?.giro === giro) vistas.push(filas);
      // Si los importes no suman igual que la factura, una segunda lectura puede completar lo que faltó.
      if (nueva) lista = !lista || nueva.comprobado ? nueva : juntar(lista, nueva);
      if (lista?.comprobado || varias > 1 || (modo === '6' && lista) || (giro && lista)) break;
    }
    if (varias > 1) {
      await listo();
      avisar('Veo ' + varias + ' boletas en la misma foto. Saca una foto de cada una, de cerca: puedes elegir varias juntas.', 'mal'); return false;
    }
    const { hoja, giro, F } = mejorHoja || Object.values(hojas)[0], H = hoja.height;
    let ps = lista ? [...lista.prods, ...lista.sueltos] : [];
    const datosDe = () => vistas.map(f => leerDatos(f, lista?.prods || [], !!lista?.comprobado)).reduce(completar);
    let d = datosDe();
    const zona = async (y0, y1, modo) => { fase = 'mirando de cerca'; avance = [0]; return leerFranja(archivo, giro, F, hoja, Math.max(0, y0), Math.min(1, y1), modo); };
    // Lo que no se leyó a simple vista se busca otra vez, con la foto ampliada y por partes.
    if (lista && !lista.comprobado) {
      const y0 = Math.min(...ps.map(x => x.cy)) / H - 0.05, { filas, l } = probar(await zona(y0, 1, '6'));
      vistas.push(filas);
      if (l) lista = l.comprobado ? l : juntar(lista, l);
      ps = [...lista.prods, ...lista.sueltos]; d = datosDe();
    }
    if (!d.monto || d.dudaMonto) { vistas.push(renglones(await zona(ps.length ? Math.max(...ps.map(x => x.cy)) / H + 0.005 : 0.5, 1, '11'))); d = datosDe(); }
    // El número de una factura termina en 8 cifras: con menos, le falta una.
    const bienNum = () => /-\d{8}$/.test(d.num);
    if (!bienNum() || !d.prov) { vistas.push(renglones(await zona(0, ps.length ? Math.max(0.12, Math.min(...ps.map(x => x.cy)) / H - 0.01) : 0.4, '11'))); d = datosDe(); }
    d.dudaNum = !!d.num && !bienNum();
    await listo();
    final = vistas.flat().some(f => /(precio|importe) final/.test(f.l));
    mostrarLista({ ...(lista || { prods: [], sueltos: [], comprobado: false }), final }, d, hoja);
    return !!lista && !!datos.monto;
  }
  alCalcular();
  // Deja el lector listo mientras la persona saca la foto.
  setTimeout(() => cargarMotor().catch(() => {}), 300);
})();
