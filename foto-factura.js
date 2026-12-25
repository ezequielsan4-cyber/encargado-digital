// Lee los productos y cantidades de una foto de la factura. Todo corre en el teléfono: la foto no se sube.
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
  const CLAVE = 'ed-control-bultos';
  const $ = id => document.getElementById(id);

  $('foto').innerHTML = `
    <h3 style="margin-top:0">Control rápido con foto</h3>
    <div class="dos">
      <div><label for="contados">Bultos que contaste</label><input id="contados" type="number" min="0" inputmode="numeric" placeholder="Ej.: 6"></div>
      <div><label for="leidos">Bultos en la factura</label><input id="leidos" type="number" min="0" inputmode="numeric" placeholder="lo lee la foto"></div>
    </div>
    <label class="btnfoto" for="archivo">📷 Foto de la factura</label>
    <input id="archivo" type="file" accept="image/*" style="position:absolute;opacity:0;width:1px;height:1px">
    <p class="ayuda" id="lectura" aria-live="polite" style="margin:10px 0 0">Saca la foto derecha, con buena luz y la factura entera. Leo cada producto y su cantidad. La foto no sale de tu teléfono.</p>
    <div id="veredicto" aria-live="polite"></div>
    <div id="detalle"></div>`;
  const estilo = document.createElement('style');
  estilo.textContent = `
    .btnfoto { display:block; margin-top:10px; background:var(--ama); color:var(--neg); font-weight:800; font-size:1rem; text-align:center; border-radius:10px; padding:12px; cursor:pointer; }
    .btnfoto:focus-within, #archivo:focus + .ayuda { outline:2px solid var(--neg); }
    #lectura.bien { color:#14532d; background:#dcfce7; } #lectura.mal { color:#7f1d1d; background:#fee2e2; } #lectura.lee { color:#111; background:#fff3b0; }
    #lectura.bien, #lectura.mal, #lectura.lee { font-size:1rem; font-weight:600; border-radius:10px; padding:10px; }
    #detalle table { width:100%; border-collapse:collapse; margin-top:12px; font-size:.95rem; } #detalle caption { text-align:left; font-weight:800; padding-bottom:4px; }
    #detalle th, #detalle td { text-align:left; padding:7px 4px; border-bottom:1px solid #ddd; vertical-align:top; } #detalle th + th, #detalle td + td { text-align:right; white-space:nowrap; }
    #detalle tfoot td { font-weight:800; border-bottom:0; border-top:3px solid var(--neg); } .ver button { margin-top:10px; background:#fff; color:#14532d; font-weight:800; }
    .ver { margin-top:10px; border-radius:12px; padding:14px; text-align:center; color:#fff; }
    .ver b { display:block; font-size:1.5rem; } .ver.si { background:var(--verde); } .ver.no { background:var(--rojo); } .ver.mas { background:var(--nar); }`;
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
      return [{ line: p.line, text: m[1], bbox: { ...b, x1: x } }, { line: p.line, text: m[2], bbox: { ...b, x0: x } }];
    });
    const ps = palabras.filter(p => p.text.trim()).map(p => ({ r: p.line, t: p.text.trim().replace(/(\d)€(?=\d)/g, '$16'), l: limpiar(p.text.trim()), ...p.bbox }))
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
    filas.forEach(f => { f.w.sort((a, b) => a.x0 - b.x0);
      // "2,251 X6" es "2,25L X6" mal leído, no un importe.
      f.w.forEach((p, i) => { if (/^\d[.,]\d{1,2}[1I|]$/.test(p.t) && /^x\s?\d*$/i.test(f.w[i + 1]?.t || '')) p.t = p.t.slice(0, -1) + 'L'; });
      f.l = f.w.map(p => p.l).join(' '); });
    return filas;
  }

  const monto = s => {
    s = s.replace(/^[$|]+|[|;:—–_-]+$/g, '').replace(/^(\d{4,}\.\d\d)\d$/, '$1');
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
      if (!hallado && m.length > 1 && !/total|iva \d|perc|neto|dto/.test(f.l)) {
        const b = m[m.length - 1], a = m[m.length - 2], cerca = Math.round(b.v / a.v), pa = a.v.toFixed(2);
        const posibles = [];
        for (let k = 1; k <= 1000; k++) {
          const q = (b.v / k).toFixed(2);
          if (q.length === pa.length && [...q].filter((c, i) => c !== pa[i]).length <= 1) posibles.push(k);
        }
        const k = posibles.length === 1 ? posibles[0] : cerca >= 1 && Math.abs(b.v / a.v - cerca) < 0.002 ? cerca : 0;
        if (k) hallado = { f: k, p: Math.round(b.v / k * 100) / 100, importe: b.v, hasta: a.i };
      }
      // Con columnas de descuento o impuestos, manda la cantidad impresa y no la cuenta.
      const imp = f.cy > (col?.cy ?? Infinity) && !/\b(sub ?total|total|neto|perc\w*|cae)\b/.test(f.l) ? enColumna(f) : null, plata = m.filter(x => x.v >= 100);
      if (imp && plata.length && (!hallado || (plata.length > 2 && imp.k !== hallado.f) || imp.s)) {
        const ult = m[m.length - 1].v, r = ult / plata[0].v;
        // El importe tiene que parecerse a precio × bultos: si no, la cantidad está mal leída.
        if (!imp.s && plata.length > 1 && (imp.k / r > 2.5 || imp.k / r < 0.4) && Math.round(r) >= 1 && Math.round(r) < 200) imp.k = Math.round(r);
        if (imp.s && imp.k === 1 && r > 0.7) imp.s = false;
        hallado = { f: imp.k, s: imp.s, impresa: true, p: Math.round(ult / imp.k * 100) / 100, importe: ult, hasta: plata[0].i, xf: f.w[m[m.length - 1].i].x1 };
      }
      const texto = (hasta, k) => {
        const sobra = t => /^(un|uni|unid|unidad|unidades|u|cj|cja|cajas?|bultos?)\.?$/i.test(t) || /^\d+[.,]0+$/.test(t) || /^(21|105|10[.,]5|27)[%489s]?$/i.test(t) || (k && /^\d+$/.test(t) && +t % k === 0);
        const w = f.w.slice(0, hasta).map(p => p.t.replace(/^[|—_*+.,-]+|[|—_*+,-]+$/g, '')).filter(t => t && !/%$/.test(t));
        const d = w.findIndex(t => /[a-záéíóúñ]{3}/i.test(t)); if (d < 0) return '';
        const q = w.slice(d); while (q.length > 1 && !/(^|[\s\dl])x\s?\d{1,3}$/i.test(q.slice(-2).join(' ')) && (sobra(q[q.length - 1]) || q[q.length - 1].length < 3 || !/[a-z0-9]{2}/i.test(q[q.length - 1]))) q.pop();
        return q.join(' ');
      };
      if (hallado) {
        const n = texto(hallado.hasta, hallado.f);
        if (n) prods.push({ n, f: hallado.f, p: hallado.p, importe: hallado.importe, cy: f.cy, s: hallado.s, impresa: hallado.impresa, xf: hallado.xf });
      } else {
        // Precio e importe leídos pero sin cuenta exacta: hay que revisarlo a mano.
        const n = plata.length >= 2 && !/total|iva \d|perc|neto|dto|cae/.test(f.l) ? texto(plata[0].i) : '';
        const r = col?.bultos && plata.length > 1 ? m[m.length - 1].v / plata[0].v : 0, k = Math.round(r);
        // No se ve la cantidad, pero el importe es casi un múltiplo del precio del bulto.
        if (n && k >= 1 && k < 30 && r / k > 0.78 && r / k < 1.22 && f.cy > col.cy) { const v = m[m.length - 1].v; prods.push({ n, f: k, p: Math.round(v / k * 100) / 100, importe: v, cy: f.cy, impresa: true, xf: f.w[m[m.length - 1].i].x1 }); }
        else if (n) sueltos.push({ n, p: col ? '' : m[m.length - 2].v, i: m[m.length - 1].v, xf: f.w[m[m.length - 1].i].x1, cy: f.cy, h: f.h });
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
  function leerDatos(filas, prods) {
    const ini = Math.min(...prods.map(x => x.cy)), fin = Math.max(...prods.map(x => x.cy)), d = { prov: '', num: '', cuit: '', monto: '', desc: '', iva: '', perc: '' };
    const linea = f => f.w.map(p => p.t).join(' ');
    let cliente = false; // desde la línea del cliente, el CUIT ya no es el del proveedor
    for (const f of filas.filter(f => f.cy < ini)) {
      const t = linea(f);
      d.num ||= (/(?:^|\D)(\d{4,5})\s?[-–—]\s?(\d{7,8})(?!\d)/.exec(t) || []).slice(1).join('-');
      if (/\b(sres?|senor(es)?|nombre|cliente|domicilio|direccion)\b/.test(f.l)) cliente = true;
      if (!cliente || /ing\.? ?brutos/.test(f.l)) { const c = (/(?:^|\D)((?:20|23|24|27|30|33|34)[-–]?\d{8}[-–]?\d)(?!\d)/.exec(t) || ['', ''])[1].replace(/\D/g, ''); if (cuitBien(c)) d.cuit ||= c; }
      if (!d.prov && !/\b(sres?|senor(es)?|nombre|cliente|domicilio|razon social)\b/.test(f.l)) {
        const m = /([A-ZÁÉÍÓÚÑ&][A-ZÁÉÍÓÚÑ&.' ]{2,40}?)\s+(S\.?\s?R\.?\s?L|S\.?\s?A\.?\s?S|S\.?\s?A|S\.?\s?C\.?\s?A)\.?(?=\s|$)/.exec(t);
        if (m) d.prov = m[1].split(' ').filter(w => w.length > 1 || w === '&' || w === 'Y').join(' ') + ' ' + m[2].replace(/[.\s]/g, '');
      }
    }
    const pies = filas.filter(f => f.cy > fin + f.h * 0.6).flatMap(f => (f.l.replace(/(\d[.,])\s+(\d\d)\b/g, '$1$2').match(/\d[\d.,]*\d/g) || []).map(monto)).filter(x => x > 0);
    const suma = prods.reduce((s, x) => s + x.importe, 0), total = Math.max(0, ...pies);
    // Un total menor que la suma, o más del doble, es una mala lectura: mejor dejarlo vacío.
    if (total >= suma * 0.98 && total <= suma * 2) d.monto = total;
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

  // Devuelve { n, como, dudosos } o null.
  function buscarBultos(filas, soloTotal) {
    const totales = [
      /total\s*(?:de\s*)?(?:bultos|cajas|bts)\b\D{0,12}(\d{1,4})(?![\d.,]*\d)/,
      /cant(?:idad|\.)?\s*(?:total\s*)?(?:de\s*)?(?:bultos|cajas)\s*[:=]?\s*(\d{1,4})(?![\d.,]*\d)/,
      /\b(?:bultos|cajas)\s*(?:totales|total)?\s*[:=]\s*(\d{1,4})(?![\d.,]*\d)/,
      /\b(\d{1,4})\s*(?:bultos|cajas)\s*(?:en total|totales)/
    ];
    for (const r of totales) for (const f of filas) { const m = r.exec(f.l); if (m) return { n: +m[1], como: 'Leí el total de bultos', dudosos: 0 }; }

    if (soloTotal) return null;
    for (const nombre of [/^(bultos?|cajas?|bts)\W*$/, /^(cant|cantidad)\W*$/]) {
      for (let i = 0; i < filas.length; i++) {
        const cab = filas[i].w.find(p => nombre.test(p.l));
        if (!cab || filas[i].w.length < 2) continue;
        const ancho = cab.x1 - cab.x0, suma = [];
        let dudosos = 0;
        for (const f of filas.slice(i + 1)) {
          if (/\b(sub ?total|total|neto|iva|son pesos)\b/.test(f.l)) break;
          const c = f.w.find(p => p.cx > cab.x0 - ancho * 0.6 && p.cx < cab.x1 + ancho * 0.6 && entero(p.t) !== null);
          if (c) suma.push(entero(c.t));
          else if (f.w.length > 2 && /\d/.test(f.l)) dudosos++;
        }
        if (suma.length) return { n: suma.reduce((a, b) => a + b, 0), como: 'Sumé la columna “' + cab.t.replace(/\W+$/, '') + '”: ' + suma.join(' + '), dudosos };
      }
    }
    return null;
  }

  const pl = (n, s) => n + ' ' + s + (n === 1 ? '' : s === 'unidad' ? 'es' : 's');
  // Bultos y unidades de un renglón de la factura. Si cobra por unidad y no completa un bulto, van sueltas.
  function contar(x) {
    const f = num(x.f), u = num(x.u);
    if (x.s && !(u > 1)) return { bultos: 0, sueltas: f, unidades: f };
    if (x.b > 1 && !(u > 1)) return f % x.b === 0 ? { bultos: f / x.b, cu: x.b, unidades: f } : { bultos: 0, sueltas: f, unidades: f };
    return { bultos: f, cu: u, unidades: u ? f * u : 0, falta: !u && f > 0 };
  }
  function totales() {
    const t = { bultos: 0, sueltas: 0, unidades: 0, faltan: 0 };
    datos.filas.forEach(x => { const c = contar(x); t.bultos += c.bultos; t.sueltas += c.sueltas || 0; t.unidades += c.unidades; if (c.falta) t.faltan++; });
    return t;
  }

  // Lista de lo que dice la factura: se rehace con cada cambio de los productos.
  function detalle() {
    $('detalle').replaceChildren();
    if (!datos.foto) return;
    const el = (tag, t) => { const e = document.createElement(tag); if (t !== undefined) e.textContent = t; return e; };
    const fila = (tag, ...c) => { const tr = el('tr'); tr.append(...c.map(t => el(tag, t))); return tr; };
    const tabla = el('table'), cab = el('thead'), cuerpo = el('tbody'), pie = el('tfoot'), t = totales();
    cab.append(fila('th', 'Producto', 'Bultos', 'Unidades'));
    datos.filas.forEach(x => { const c = contar(x);
      cuerpo.append(x.f === '' ? fila('td', x.n, '¿?', '¿?') : fila('td', x.n, c.sueltas ? 'sueltas' : c.bultos, c.falta ? '¿cuántas trae?' : c.sueltas || c.cu === 1 ? c.unidades : c.bultos + ' × ' + c.cu + ' = ' + c.unidades)); });
    pie.append(fila('td', 'Total: ' + pl(datos.filas.length, 'producto'), t.bultos, t.unidades + (t.faltan ? ' o más' : '')));
    tabla.append(el('caption', 'Lo que dice la factura'), cab, cuerpo, pie); $('detalle').append(tabla);
    if (t.sueltas) $('detalle').append(Object.assign(el('p', 'Además de los bultos hay ' + pl(t.sueltas, 'unidad') + (t.sueltas === 1 ? ' suelta' : ' sueltas') + '. Cuéntalas aparte.'), { className: 'ayuda' }));
    if (t.faltan) $('detalle').append(Object.assign(el('p', 'En ' + pl(t.faltan, 'producto') + ' el nombre no dice cuántas unidades trae el bulto: escríbelo abajo.'), { className: 'ayuda' }));
    if (datos.filas.every(x => x.f !== '')) $('leidos').value = datos.total ?? t.bultos;
  }
  window.contarFila = contar;
  window.sueltasBoleta = () => datos.foto ? totales().sueltas : 0;
  window.alCalcular = () => { detalle(); veredicto(); if (window.alCambiar) alCambiar(); };

  function veredicto() {
    const c = $('contados').value, l = $('leidos').value, v = $('veredicto');
    try { localStorage.setItem(CLAVE, c); } catch (e) {}
    v.replaceChildren();
    if (c === '' || l === '') return;
    const d = +l - +c, caja = document.createElement('div'), b = document.createElement('b');
    caja.className = 'ver ' + (d === 0 ? 'si' : d > 0 ? 'no' : 'mas');
    b.textContent = d === 0 ? '✓ Pedido completo' : d > 0 ? (d === 1 ? 'Falta ' : 'Faltan ') + pl(d, 'bulto') : (d === -1 ? 'Sobra ' : 'Sobran ') + pl(-d, 'bulto');
    caja.append(b, d === 0 ? 'La factura dice ' + pl(+l, 'bulto') + ' y contaste ' + pl(+c, 'bulto') + '.'
      : d > 0 ? 'No firmes sin anotarlo. Abajo, en “¿Llegó todo?”, marca qué faltó.' : 'Cuenta otra vez y avisa al proveedor.');
    if (d === 0 && datos.foto && datos.filas.some(x => x.r === '' && x.f !== '')) {
      const todos = document.createElement('button'); todos.textContent = 'Marcar ' + (datos.filas.length === 1 ? 'el producto' : 'los ' + datos.filas.length + ' productos') + ' como llegados';
      todos.addEventListener('click', () => { datos.filas.forEach(x => { if (x.r === '') x.r = x.f; }); guardar(); pintar(); });
      caja.append(document.createElement('br'), todos);
    }
    v.append(caja);
  }

  const lienzo = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
  async function preparar(archivo, giro = 0) {
    const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const k = Math.min(3, 2400 / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k), de = giro % 180 !== 0;
    const c = de ? lienzo(h, w) : lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(giro * Math.PI / 180); x.drawImage(img, -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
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
    if (pts.length > 60000) { const k = Math.ceil(pts.length / 60000 * 100) / 100; let j = 0; for (let i = 0; i < pts.length; i += k) pts[j++] = pts[i | 0]; pts.length = j; }
    const nitidez = (ps, f) => { const h = new Float32Array((H >> 1) + 400); for (const p of ps) { const y = (f(p) >> 1) + 200; if (y >= 0 && y < h.length) h[y]++; } let s = 0; for (let k = 1; k < h.length; k++) s += (h[k] - h[k - 1]) ** 2; return s; };
    const base = (x, y) => { const u = 2 * x - 1, v = 2 * y - 1; return [u, u * u, u ** 3, u ** 4, u * v, u * u * v, u ** 3 * v, u * v * v]; };
    const der = (x, y) => { const u = 2 * x - 1, v = 2 * y - 1; return [1, 2 * u, 3 * u * u, 4 * u ** 3, v, 2 * u * v, 3 * u * u * v, v * v].map(q => q * 2); };
    const medir = (NX, NY, tw, th, lim, paso, g) => {
      const zonas = [], q = g ? pts.map(p => [p[0], g(p)]) : pts;
      for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
        const cx = (i + 0.5) / NX * W, cy = (j + 0.5) / NY * H, ps = q.filter(p => Math.abs(p[0] - cx) < tw * W / 2 && Math.abs(p[1] - cy) < th * H / 2);
        if (ps.length < 250) continue;
        const v = []; for (let m = -lim; m <= lim + 1e-6; m += paso) v.push([nitidez(ps, p => p[1] - m * (p[0] - cx)), m]);
        const orden = v.map(q => q[0]).sort((a, b) => a - b), top = v.reduce((a, b) => b[0] > a[0] ? b : a), fuerza = top[0] / orden[orden.length >> 1];
        if (fuerza > 1.25) zonas.push({ x: cx / W, y: cy / H, f: der(cx / W, cy / H), t: top[1] * W / H, w: 1, g: Math.min(3, fuerza - 1) });
      }
      return zonas;
    };
    const zonas = medir(14, 7, 0.115, 0.215, 0.24, 0.008);
    if (zonas.length < 10) return null;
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
    const pocos = pts.filter((_, i) => i % Math.ceil(pts.length / 25000) === 0), S = (x, y, c = k) => base(x, y).reduce((s, q, i) => s + q * c[i], 0);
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

  let motor;
  const avisar = (t, tipo = 'lee') => { $('lectura').textContent = t; $('lectura').className = 'ayuda ' + tipo; };
  function cargarMotor() {
    return motor ||= (async () => {
      if (!window.Tesseract) await new Promise((ok, mal) => {
        const s = document.createElement('script');
        s.src = window.ED_OCR?.script || CDN; if (!window.ED_OCR) { s.integrity = SRI; s.crossOrigin = 'anonymous'; }
        s.onload = ok; s.onerror = mal; document.head.append(s);
      });
      return Tesseract.createWorker('spa', 1, { ...(window.ED_OCR?.opciones || {}), logger: m => {
        if (m.status === 'recognizing text') avisar('Leyendo la factura… ' + Math.round(m.progress * 100) + ' %');
      } });
    })().catch(e => { motor = null; throw e; });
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
        const doble = /(?:^|\s)(\d{1,2})\s?X\s?(\d{1,2})(?:\s+\d{3}|\s*$)/.exec(n), medio = /(?:^|[\s])X\s?(\d{1,2})\s+\d/.exec(n);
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
    prods.forEach(x => { if (x.s) { x.b = x.ops ? x.ops[x.ops.length - 1] : x.u || undefined; x.u = 1; } else if (x.ops && x.u === 1) x.b = x.ops[x.ops.length - 1]; });
    return prods;
  }

  // Si la foto no se pudo leer, no deja a la vista los productos de la boleta anterior.
  function sinLectura() {
    if (!datos.foto) return;
    datos = { prov: '', num: '', filas: [vacia()] }; if (window.alLeerBoleta) alLeerBoleta();
    guardar(); pintar();
  }

  // Pasa lo leído a la lista de productos de la app (datos, guardar y pintar están en factura.html).
  function mostrarLista({ prods, sueltos, filas, otras, comprobado }, total) {
    const n = prods.length + sueltos.length;
    if (datos !== ejemplo && datos.filas.some(x => x.r !== '') && !confirm('¿Reemplazar los productos cargados por los de esta factura?')) return avisar('Leí la factura, pero dejé tu lista como estaba.');
    const fila = x => ({ i: x.i, n: x.n, f: x.f ?? '', r: '', p: x.p, a: '', u: x.u, b: x.b, s: x.s });
    datos = { filas: empaques([...prods, ...sueltos]).map(fila) };
    const d = leerDatos(filas, prods), d2 = otras ? leerDatos(otras, prods) : {};
    if (/-\d{8}$/.test(d2.num || '') && !/-\d{8}$/.test(d.num)) d.num = d2.num;
    for (const k of ['prov', 'num', 'cuit', 'monto']) d[k] ||= d2[k] || '';
    Object.assign(datos, { foto: true, total: total?.n, prov: d.prov, num: d.num, cuit: d.cuit, monto: d.monto, desc: d.desc, iva: d.iva, perc: d.perc, comprobado, final: [...filas, ...(otras || [])].some(f => /(precio|importe) final/.test(f.l)) });
    if (window.alLeerBoleta) alLeerBoleta();
    guardar(); pintar();
    const cab = '✓ Leí ' + (n === 1 ? '1 producto' : n + ' productos') + (sueltos.length ? '' : ', ' + pl($('leidos').value === '' ? 0 : +$('leidos').value, 'bulto') + (totales().sueltas ? ' y ' + pl(totales().sueltas, 'unidad') + (totales().sueltas === 1 ? ' suelta' : ' sueltas') : '')) + '. ';
    if (sueltos.length) avisar(cab + 'En ' + (sueltos.length === 1 ? '1 no pude leer' : sueltos.length + ' no pude leer') + ' la cantidad: complétala abajo.', 'mal');
    else if (prods.some(x => x.impresa)) avisar(cab + (comprobado ? 'Están todos los productos. ' : 'Fíjate que no falte ningún producto. ') + 'Compara las cantidades con la boleta y escribe arriba los bultos que contaste.');
    else if (comprobado) avisar(cab + 'Los importes suman igual que la factura, así que la lectura está completa. Escribe arriba los bultos que contaste.', 'bien');
    else avisar(cab + 'No pude comprobar la suma: fíjate que no falte ningún producto. Después escribe arriba los bultos que contaste.');
    veredicto();
  }

  $('archivo').addEventListener('change', async ev => {
    const archivo = ev.target.files[0]; if (!archivo) return;
    window.fotoBoleta = archivo;
    ev.target.value = ''; $('leidos').value = ''; veredicto();
    avisar('Preparando el lector… la primera vez descarga unos 6 MB.');
    try {
      const w = await cargarMotor();
      let r = null, lista = null, varias = 0, curva = {};
      for (const [giro, modo] of [[0, '3'], [0, '6'], [90, '3'], [270, '3']]) {
        await w.setParameters({ tessedit_pageseg_mode: modo });
        let hoja = await preparar(archivo, giro); curva[giro] ??= medirCurva(hoja) || 0;
        if (curva[giro]) hoja = enderezar(hoja, curva[giro]);
        const { data } = await w.recognize(hoja, { rotateAuto: !curva[giro] });
        // Dos formas de armar los renglones: queda la que encuentra más productos completos.
        const [mejor] = [false, true].map(q => renglones(data.words || [], q)).map(filas => { const l = leerProductos(filas); return { filas, l, v: !l ? 0 : l.comprobado ? 1e6 : l.prods.filter(x => !x.sin).length * 10 - l.sueltos.length - l.prods.filter(x => x.sin).length }; }).sort((a, b) => b.v - a.v);
        const filas = mejor.filas;
        varias = Math.max(varias, new Set(filas.filter(f => /factura/.test(f.l)).map(f => (/(?:^|\D)(\d{4,5}[-–—]\d{8})(?!\d)/.exec(f.w.map(p => p.t).join(' ').replace(/\s?([-–—])\s?/g, '$1')) || [])[1]).filter(Boolean)).size, filas.filter(f => /descripcion/.test(f.l) && /precio|importe|subtotal/.test(f.l)).length);
        const nueva = mejor.l, total = buscarBultos(filas, !!nueva);
        // Si los importes no suman igual que la factura, una segunda lectura puede completar lo que faltó.
        if (nueva) lista = !lista || nueva.comprobado ? nueva : juntar(lista, nueva);
        r ||= total;
        if (lista?.comprobado || (modo === '6' && lista) || (r && !lista) || (giro && lista)) break;
      }
      if (lista && varias > 1) { sinLectura(); return avisar('Veo ' + varias + ' boletas en la misma foto. Saca una foto de cada una, de cerca, y súmalas con el botón "Sumar otra boleta".', 'mal'); }
      if (lista) return mostrarLista(lista, r);
      sinLectura(); $('leidos').value = '';
      if (!r) return avisar('No pude leer los productos de esta foto. Prueba con más luz, sin sombras y más de cerca.', 'mal');
      if (r.dudosos) return avisar('Encontré la columna de bultos, pero no pude leer ' + (r.dudosos === 1 ? '1 renglón' : r.dudosos + ' renglones') + '. Prueba otra foto más de cerca y derecha, o escribe tú el total de la factura.', 'mal');
      $('leidos').value = r.n; avisar(r.como + (r.como.startsWith('Sumé') ? ' = ' : ': ') + r.n + '. Compruébalo con la factura.', 'bien');
      veredicto();
    } catch (e) { console.error(e); avisar('No pude leer la foto. Revisa tu conexión y prueba otra vez, o escribe el número tú.', 'mal'); }
  });
  try { $('contados').value = localStorage.getItem(CLAVE) || ''; } catch (e) {}
  ['contados', 'leidos'].forEach(id => $(id).addEventListener('input', () => { veredicto(); if (window.alCambiar) alCambiar(); }));
  $('nueva').addEventListener('click', () => { if (!datos.foto && datos.filas.length === 1 && !datos.filas[0].n) { $('contados').value = $('leidos').value = ''; veredicto(); } });
  alCalcular();
})();
