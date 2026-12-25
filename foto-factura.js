// Lee el total de bultos de una foto de la factura. Todo corre en el teléfono: la foto no se sube.
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
  const CLAVE = 'ed-control-bultos';
  const $ = id => document.getElementById(id);

  $('foto').innerHTML = `
    <h3 style="margin-top:0">Control rápido con foto</h3>
    <div class="dos">
      <div><label for="contados">Bultos que contaste</label><input id="contados" type="number" min="0" inputmode="numeric" placeholder="Ej.: 72"></div>
      <div><label for="leidos">Bultos en la factura</label><input id="leidos" type="number" min="0" inputmode="numeric" placeholder="los lee la foto"></div>
    </div>
    <label class="btnfoto" for="archivo">📷 Foto de la factura</label>
    <input id="archivo" type="file" accept="image/*" style="position:absolute;opacity:0;width:1px;height:1px">
    <p class="ayuda" id="lectura" aria-live="polite" style="margin:10px 0 0">Foto derecha, con buena luz y la factura entera. La foto no sale de tu teléfono.</p>
    <div id="veredicto" aria-live="polite"></div>`;
  const estilo = document.createElement('style');
  estilo.textContent = `
    .btnfoto { display:block; margin-top:10px; background:var(--ama); color:var(--neg); font-weight:800; font-size:1rem; text-align:center; border-radius:10px; padding:12px; cursor:pointer; }
    .btnfoto:focus-within, #archivo:focus + .ayuda { outline:2px solid var(--neg); }
    .ver { margin-top:10px; border-radius:12px; padding:14px; text-align:center; color:#fff; }
    .ver b { display:block; font-size:1.5rem; } .ver.si { background:var(--verde); } .ver.no { background:var(--rojo); } .ver.mas { background:var(--nar); }`;
  document.head.append(estilo);

  const limpiar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const entero = s => { const m = /^(\d{1,4})(?:[.,]0{1,2})?$/.exec(s.replace(/^[|\[(]+|[|\]),.;:]+$/g, '')); return m ? +m[1] : null; };

  // palabras: [{ text, bbox:{x0,y0,x1,y1} }]. Devuelve { n, como, dudosos } o null.
  function buscarBultos(palabras) {
    const ps = palabras.filter(p => p.text.trim()).map(p => ({ t: p.text.trim(), l: limpiar(p.text.trim()), ...p.bbox }))
      .map(p => ({ ...p, cy: (p.y0 + p.y1) / 2, cx: (p.x0 + p.x1) / 2, h: p.y1 - p.y0 })).sort((a, b) => a.cy - b.cy);
    const filas = [];
    for (const p of ps) {
      const f = filas[filas.length - 1];
      if (f && Math.abs(p.cy - f.cy) < Math.max(p.h, f.h) * 0.6) { f.w.push(p); f.cy = f.w.reduce((s, q) => s + q.cy, 0) / f.w.length; }
      else filas.push({ cy: p.cy, h: p.h, w: [p] });
    }
    filas.forEach(f => { f.w.sort((a, b) => a.x0 - b.x0); f.l = f.w.map(p => p.l).join(' '); });

    const totales = [
      /total\s*(?:de\s*)?(?:bultos|cajas|bts)\b\D{0,12}(\d{1,4})(?![\d.,]*\d)/,
      /cant(?:idad|\.)?\s*(?:total\s*)?(?:de\s*)?(?:bultos|cajas)\s*[:=]?\s*(\d{1,4})(?![\d.,]*\d)/,
      /\b(?:bultos|cajas)\s*(?:totales|total)?\s*[:=]\s*(\d{1,4})(?![\d.,]*\d)/,
      /\b(\d{1,4})\s*(?:bultos|cajas)\s*(?:en total|totales)/
    ];
    for (const r of totales) for (const f of filas) { const m = r.exec(f.l); if (m) return { n: +m[1], como: 'Leí el total de bultos', dudosos: 0 }; }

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
  window.buscarBultos = buscarBultos;

  function veredicto() {
    const c = $('contados').value, l = $('leidos').value, v = $('veredicto');
    try { localStorage.setItem(CLAVE, c); } catch (e) {}
    v.replaceChildren();
    if (c === '' || l === '') return;
    const d = +l - +c, caja = document.createElement('div'), b = document.createElement('b');
    const bultos = n => n + (n === 1 ? ' bulto' : ' bultos');
    caja.className = 'ver ' + (d === 0 ? 'si' : d > 0 ? 'no' : 'mas');
    b.textContent = d === 0 ? '✓ Pedido completo' : d > 0 ? (d === 1 ? 'Falta 1 bulto' : 'Faltan ' + d + ' bultos') : (d === -1 ? 'Sobra 1 bulto' : 'Sobran ' + -d + ' bultos');
    caja.append(b, d === 0 ? 'La factura dice ' + bultos(+l) + ' y contaste ' + bultos(+c) + '.'
      : d > 0 ? 'No firmes sin anotarlo. Abajo puedes ver qué producto falta.' : 'Cuenta otra vez y avisa al proveedor.');
    v.append(caja);
  }

  async function preparar(archivo) {
    const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const k = Math.min(3, 2200 / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k);
    const lienzo = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
    const c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    // Fondo borroso para compensar sombras.
    const p = lienzo(Math.max(1, w >> 5), Math.max(1, h >> 5)), px = p.getContext('2d'); px.imageSmoothingQuality = 'high'; px.drawImage(c, 0, 0, p.width, p.height);
    const f = lienzo(w, h), fx = f.getContext('2d', { willReadFrequently: true }); fx.imageSmoothingQuality = 'high'; fx.drawImage(p, 0, 0, w, h);
    const a = x.getImageData(0, 0, w, h), z = fx.getImageData(0, 0, w, h).data, d = a.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10, q = (z[i] * 3 + z[i + 1] * 6 + z[i + 2]) / 10;
      d[i] = d[i + 1] = d[i + 2] = Math.min(255, g / Math.max(q, 20) * 225);
    }
    x.putImageData(a, 0, 0);
    return c;
  }

  let motor;
  const avisar = t => { $('lectura').textContent = t; };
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

  $('archivo').addEventListener('change', async ev => {
    const archivo = ev.target.files[0]; if (!archivo) return;
    ev.target.value = ''; $('leidos').value = ''; veredicto();
    avisar('Preparando el lector… la primera vez descarga unos 6 MB.');
    try {
      const w = await cargarMotor();
      const { data } = await w.recognize(await preparar(archivo), { rotateAuto: true });
      const r = buscarBultos(data.words || []);
      if (!r) { avisar('No encontré el total de bultos en la foto. Prueba otra vez más de cerca, o escribe el número tú.'); $('leidos').focus(); return; }
      if (r.dudosos) { avisar(r.como + ' = ' + r.n + ', pero no pude leer ' + (r.dudosos === 1 ? '1 renglón' : r.dudosos + ' renglones') + '. Mira la factura y escribe el total correcto.'); $('leidos').focus(); return; }
      $('leidos').value = r.n; avisar(r.como + (r.como.startsWith('Sumé') ? ' = ' : ': ') + r.n + '. Compruébalo con la factura; si no coincide, corrígelo.');
      veredicto();
    } catch (e) { console.error(e); avisar('No pude leer la foto. Revisa tu conexión y prueba otra vez, o escribe el número tú.'); }
  });
  try { $('contados').value = localStorage.getItem(CLAVE) || ''; } catch (e) {}
  ['contados', 'leidos'].forEach(id => $(id).addEventListener('input', veredicto));
})();
