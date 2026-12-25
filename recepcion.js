// Recepción: datos de la boleta, fotos de los bultos y mensaje listo para WhatsApp. Todo queda en el teléfono.
(() => {
  const $ = id => document.getElementById(id), CLAVE = 'ed-recepcion', PROVS = 'ed-proveedores';
  const leer = (k, x) => { try { return JSON.parse(localStorage.getItem(k)) || x; } catch (e) { return x; } };
  const grabar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const est = { nombre: '', boletas: [], fecha: '', hora: '', ...leer(CLAVE, {}) };
  let fotos = [];

  $('recepcion').innerHTML = `
    <h3 style="margin-top:0">Recepción y mensaje</h3>
    <div class="dos" id="datosBoleta"></div>
    <div class="dos">
      <div><label for="monto">✏️ Monto total de la boleta *</label><input id="monto" type="number" min="0" step="any" inputmode="decimal" placeholder="se lee de la factura"></div>
      <div><label for="hora">Hora en que llegó</label><input id="hora" type="time"></div>
    </div>
    <label for="nombre" style="margin-top:8px">✏️ Controlado por *</label><input id="nombre" placeholder="Tu nombre" autocomplete="name">
    <p class="ayuda" style="margin:6px 0 0">* Obligatorio. Se completa con la foto; si quedó mal o vacío, tócalo y corrígelo. Si la boleta no tiene número, escribe s/n.</p>
    <h3>¿Llegó todo?</h3>
    <div class="dos"><button class="op si" id="siTodo">✓ Llegó completo</button><button class="op no" id="noTodo">✗ Faltó algo</button></div>
    <div id="faltas"></div>
    <details id="impuestos" hidden><summary>✏️ Descuento, IVA y percepciones de la boleta</summary>
      <div class="fila"><div><label for="desc">Descuento $</label><input id="desc" type="number" min="0" step="any" inputmode="decimal"></div>
      <div><label for="iva">IVA $</label><input id="iva" type="number" min="0" step="any" inputmode="decimal"></div>
      <div><label for="perc">Percepciones $</label><input id="perc" type="number" min="0" step="any" inputmode="decimal"></div></div></details>
    <div id="cuenta" aria-live="polite"></div>
    <label class="btnfoto" for="bultos">📷 Fotos de los bultos</label>
    <input id="bultos" type="file" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px">
    <div id="minis" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>
    <div id="otras"></div>
    <button class="add" id="otra" style="background:#eee;margin-top:10px">+ Sumar otra boleta a esta recepción</button>
    <label for="aviso" style="margin-top:12px">Mensaje</label>
    <textarea class="msg" id="aviso" readonly style="min-height:230px"></textarea>
    <button class="btn2" id="enviar">Enviar por WhatsApp</button>
    <p class="ayuda" id="nota" aria-live="polite" style="margin:8px 0 0">Se abre WhatsApp y eliges el grupo. Las fotos van junto con el mensaje.</p>`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    .op { background:#eee; font-weight:800; } .op.si.on { background:var(--verde); color:#fff; } .op.no.on { background:var(--rojo); color:#fff; }
    .falt { display:grid; grid-template-columns:1fr auto; gap:6px; align-items:center; padding:8px 0; border-bottom:1px solid #ddd; } .falt button { padding:8px 14px; background:#eee; font-weight:700; }
    .falt.no span { text-decoration:line-through; color:var(--rojo); } .falt.no button { background:var(--rojo); color:#fff; } .cuantos { grid-column:1/-1; font-size:.95rem; color:var(--neg); } .cuantos input { width:80px; display:inline-block; }
    #impuestos { margin-top:12px; } #impuestos summary { cursor:pointer; font-weight:700; } #cuenta { margin-top:10px; }
    .lin { display:flex; justify-content:space-between; gap:10px; padding:4px 0; } .lin.neg { font-weight:700; border-top:1px solid #ddd; } .lin.fin { font-weight:900; font-size:1.15rem; border-top:3px solid var(--neg); padding-top:8px; }` }));
  $('datosBoleta').append($('prov').parentElement, $('num').parentElement);
  $('nombre').value = est.nombre;

  const dosD = n => String(n).padStart(2, '0');
  function marcarHora(forzar) {
    if (est.hora && !forzar) return;
    const d = new Date(); est.hora = dosD(d.getHours()) + ':' + dosD(d.getMinutes()); est.fecha = dosD(d.getDate()) + '/' + dosD(d.getMonth() + 1) + '/' + d.getFullYear();
    $('hora').value = est.hora; grabar(CLAVE, est);
  }
  const pesos = n => { const [e, c] = Number(n).toFixed(2).split('.'); return '$' + e.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (c === '00' ? '' : ',' + c); };
  const pl = (n, s) => n + ' ' + s + (n === 1 ? '' : s === 'unidad' ? 'es' : 's');

  const mia = () => { if (datos === ejemplo) { datos = { prov: '', num: '', filas: [vacia()] }; pintar(); } return datos; };
  const val = v => Math.max(0, parseFloat(v) || 0);
  const falto = x => x.f === '' ? (x.no ? 1 : 0) : x.r !== '' && +x.r < +x.f ? x.f - x.r : 0;
  const importe = (x, n) => x.f === '' ? +x.i || 0 : n * x.p;
  // "6 latas de un CAN 4X6" es 1 pack: si las unidades sueltas completan el pack interior, se dice así.
  const interior = x => { const m = /(\d{1,2})\s?[xX]\s?(\d{1,2})(?!\d)/.exec(x.n || ''); return m ? +m[2] : 0; };
  const medida = (x, n) => { const s = x.s || x.b > 1 && !(x.u > 1), k = s && interior(x); return k > 1 && n % k === 0 ? pl(n / k, 'pack') : pl(n, s ? 'unidad' : 'bulto'); };

  // Cuánto queda de la boleta sin lo que faltó. Si los importes no traen impuestos, IVA y percepciones bajan en la misma proporción.
  function cuenta() {
    const filas = datos === ejemplo ? [] : datos.filas.filter(x => x.n || x.f !== ''), monto = val($('monto').value);
    if (!datos.foto) { const q = datos.estado === 'falta' ? val(datos.faltaMonto) : 0; return { monto, menos: q, queda: Math.max(0, monto - q) }; }
    const suma = filas.reduce((s, x) => s + importe(x, +x.f), 0), menos = filas.reduce((s, x) => s + (falto(x) ? importe(x, falto(x)) : 0), 0);
    const desc = val(datos.desc), iva = val(datos.iva), perc = val(datos.perc), total = monto || suma - desc + iva + perc;
    const final = datos.final || Math.abs(total - suma) < total * 0.005 && !desc && !iva && !perc, k = final ? 1 : suma ? 1 - menos / suma : 1, otros = total - (suma - desc + iva + perc);
    return { monto, suma, menos, desc: desc * k, iva: iva * k, perc: perc * k, otros: Math.abs(otros) < 1 ? 0 : otros * k, final, total, queda: final ? total - menos : total * k,
      incompleta: filas.some(x => x.f === '' ? !x.i : x.p === '') && !(final && filas.every(x => !falto(x) || importe(x, 1))) };
  }

  // Resumen de la boleta que está en pantalla.
  function actual() {
    const c = $('contados').value, l = $('leidos').value, m = cuenta();
    const filas = datos === ejemplo ? [] : datos.filas.filter(x => x.n || x.f !== ''), con = filas.filter(falto);
    const mal = con.map(x => (x.f === '' ? '' : medida(x, falto(x)) + ' ') + (x.n || 'Producto'));
    if (!datos.foto && datos.estado === 'falta') mal.push(...(datos.faltaTxt || '').split('\n').map(t => t.trim()).filter(Boolean));
    const menosBultos = con.reduce((s, x) => { return s + (x.f === '' ? 0 : contarFila({ ...x, f: falto(x) }).bultos); }, 0);
    return { prov: datos === ejemplo ? '' : (datos.prov || '').trim(), num: datos === ejemplo ? '' : (datos.num || '').trim(), monto: m.monto, queda: mal.length && m.menos && m.monto && !m.incompleta ? m.queda : null,
      estado: datos.estado || '', boleta: l === '' ? null : +l, contados: c === '' ? null : +c, foto: !!datos.foto, sueltas: window.sueltasBoleta ? sueltasBoleta() : 0, productos: filas.length, mal, menosBultos };
  }
  const conDatos = b => b.prov || b.num || b.monto || b.boleta !== null;
  const aPagar = b => b.queda ?? b.monto;

  const dif = b => b.boleta === null || b.contados === null ? null : b.boleta - b.contados;
  const situacion = b => { const d = dif(b); return b.mal.length || b.estado === 'falta' || d > 0 ? 'falta' : d < 0 ? 'sobra' : d === 0 || b.estado === 'ok' ? 'ok' : 'pend'; };
  // Un bloque por proveedor: junta todas sus boletas.
  function bloque(bs) {
    const t = ['Se recibió *' + (bs[0].prov || 'proveedor sin nombre') + '*'], nums = bs.map(b => b.num).filter(n => n && !/^s\/?n$/i.test(n)), est = bs.map(situacion), hay = q => est.includes(q);
    const suma = f => bs.reduce((s, b) => s + f(b), 0), sabe = bs.every(b => b.boleta !== null);
    if (nums.length) t.push((nums.length > 1 ? 'Boletas: ' : 'Boleta: ') + nums.join(', '));
    if (hay('falta')) {
      const mal = bs.flatMap(b => b.mal);
      t.push('*Pedido Incompleto* ❌', ...(mal.length ? ['Falta:', ...mal.map(x => '- ' + x)] : ['⏳ Falta detallar qué no llegó']));
    } else if (hay('sobra')) t.push('⚠️ Llegaron bultos de más');
    else if (hay('pend')) t.push('⏳ Falta controlar si llegó todo');
    else {
      const su = suma(b => b.sueltas);
      t.push('*Pedido Completo* ✅ según boleta' + (sabe ? ': ' + pl(suma(b => b.boleta), 'bulto') + (su ? ' y ' + pl(su, 'unidad') + (su === 1 ? ' suelta' : ' sueltas') : '') : ''));
      // Solo se nombra a la aplicación si leyó la boleta y se contaron los bultos.
      if (bs.every(b => b.foto && dif(b) === 0)) t.push('Pedido Completo ✅ según aplicación: ' + pl(suma(b => b.productos), 'producto'));
    }
    bs.forEach(b => { const d = dif(b); if (d === null || d === 0 && !b.mal.length) return;
      t.push('Bultos' + (bs.length > 1 && b.num ? ' de la ' + b.num : '') + ': la boleta dice ' + b.boleta + ', contados ' + b.contados + (b.foto && b.mal.length && d !== b.menosBultos ? ' (no coincide con lo marcado, revisar)' : '')); });
    const total = suma(b => b.monto), queda = suma(aPagar);
    if (bs.some(b => b.queda != null)) t.push('Monto total sin descuento: ' + pesos(total), 'Se descuenta lo que faltó: ' + pesos(total - queda), '*Monto total con descuento: ' + pesos(queda) + '*');
    else if (total) t.push('Monto total: ' + pesos(total));
    if (bs.length > 1 && bs.some(b => !b.monto)) t.push('(falta el monto de una boleta)');
    return t.join('\n');
  }

  // "¿Llegó todo?": lista para marcar lo que faltó y la cuenta sin eso.
  let clave = '';
  function pintarFaltas() {
    const foto = !!datos.foto, filas = foto ? datos.filas : [], hay = datos !== ejemplo && (datos.estado === 'falta' || filas.some(falto));
    $('siTodo').classList.toggle('on', !hay && datos !== ejemplo && datos.estado === 'ok'); $('noTodo').classList.toggle('on', hay);
    const k = JSON.stringify([foto, hay, filas.map(x => [x.n, x.f, !!falto(x)])]);
    if (k !== clave) { clave = k; $('faltas').replaceChildren(...(!hay ? [] : foto ? filas.map(renglon) : manual())); }
    pintarCuenta(hay && foto);
  }
  const crear = (tag, props = {}, ...h) => { const e = Object.assign(document.createElement(tag), props); e.append(...h); return e; };
  function renglon(x, i) {
    const n = falto(x), d = crear('div', { className: 'falt' + (n ? ' no' : '') });
    const poner = r => { x.r = r; guardar(); if ($('r' + i)) $('r' + i).value = r; calcular(); };
    const b = crear('button', { textContent: n ? '✗ Faltó' : 'Faltó' }); b.setAttribute('aria-pressed', !!n);
    b.setAttribute('aria-label', 'Faltó ' + (x.n || 'producto')); b.onclick = () => { datos.estado = 'falta'; if (x.f === '') { x.no = !x.no; guardar(); calcular(); } else poner(n ? '' : 0); };
    d.append(crear('span', { textContent: x.n || 'Producto ' + (i + 1) }), b);
    if (n && x.f !== '') {
      const q = crear('input', { type: 'number', min: 1, max: +x.f, step: 'any', inputMode: 'decimal', value: n }); q.setAttribute('aria-label', 'Cuántos faltaron de ' + x.n);
      q.oninput = () => { const v = parseFloat(q.value); if (v > 0) poner(Math.max(0, x.f - v)); };
      d.append(crear('label', { className: 'cuantos' }, 'No llegaron ', q, ' de ' + pl(+x.f, x.s || x.b > 1 && !(x.u > 1) ? 'unidad' : 'bulto')));
    }
    return d;
  }
  function manual() {
    const t = crear('textarea', { id: 'faltaTxt', className: 'msg', value: datos.faltaTxt || '', placeholder: 'Ej.: 2 cajas de maicena' }); t.style.minHeight = '70px';
    const m = crear('input', { id: 'faltaMonto', type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: datos.faltaMonto || '', placeholder: 'se resta del total' });
    t.oninput = () => { datos.faltaTxt = t.value; guardar(); pintarAviso(); }; m.oninput = () => { datos.faltaMonto = m.value; guardar(); pintarAviso(); };
    return [crear('label', { htmlFor: 'faltaTxt', textContent: '✏️ Qué faltó (uno por renglón)' }), t, crear('label', { htmlFor: 'faltaMonto', textContent: 'Importe de lo que faltó, con impuestos' }), m];
  }
  function pintarCuenta(ver) {
    const c = cuenta(); $('impuestos').hidden = !ver; ver = ver && c.menos > 0;
    $('cuenta').replaceChildren(); if (!ver) return;
    if (c.incompleta) return $('cuenta').append(crear('p', { className: 'ayuda', textContent: 'Para calcular el total, completa abajo la cantidad y el precio de cada producto.' }));
    const f = (t, v, cl = '') => crear('div', { className: 'lin ' + cl }, crear('span', { textContent: t }), crear('span', { textContent: (v < 0 ? '− ' : '') + pesos(Math.abs(v)) }));
    const l = [f('Monto total sin descuento', c.total), f('Lo que faltó', -(c.total - c.queda)), f('Monto total con descuento', c.queda, 'fin')];
    if (!c.final) l.push(crear('p', { className: 'ayuda', textContent: 'Cómo queda por dentro:' }), f(c.desc ? 'Lo que llegó, sin el descuento de la boleta' : 'Lo que llegó', c.suma - c.menos, 'neg'));
    if (!c.final && c.desc) l.push(f('Descuento de la boleta', -c.desc), f('Con el descuento de la boleta', c.suma - c.menos - c.desc, 'neg'));
    if (!c.final && c.iva) l.push(f('IVA', c.iva)); if (!c.final && c.perc) l.push(f('Percepciones', c.perc));
    if (!c.final && c.otros) l.push(f(c.desc || c.iva || c.perc ? 'Otros cargos o descuentos' : 'Impuestos y descuentos', c.otros));
    $('cuenta').append(...l, crear('p', { className: 'ayuda', textContent: (datos.comprobado ? '' : 'No pude comprobar que estén todos los productos: revísalos, porque cambian esta cuenta. ') + (c.monto ? '' : 'Falta el monto total de la boleta. ') + (c.final ? 'Los importes de esta boleta ya incluyen impuestos. ' : 'Descuentos, IVA y percepciones bajan en proporción a lo que faltó. ') + 'El importe definitivo es el de la nota de crédito del proveedor.' }));
  }

  function mensaje() {
    const a = actual(), todas = [...est.boletas, ...(conDatos(a) ? [a] : [])];
    if (!todas.length) return '';
    const g = new Map(); todas.forEach(b => { const k = (b.prov || '').trim().toLowerCase(); g.set(k, [...(g.get(k) || []), b]); });
    const t = [[...g.values()].map(bloque).join('\n\n')];
    if (g.size > 1) t.push('', '*Total de los ' + g.size + ' proveedores: ' + pesos(todas.reduce((s, b) => s + aPagar(b), 0)) + '*');
    t.push('Controlado y supervisado por ' + (est.nombre.trim() || '________'), 'Recibido a las ' + (est.hora || '__:__') + (est.fecha ? ' del ' + est.fecha : ''));
    return t.join('\n');
  }

  function pintarAviso() {
    pintarFaltas();
    const m = mensaje(); $('aviso').value = m || 'Saca la foto de la boleta y el mensaje se arma solo.';
    $('enviar').disabled = !m; $('enviar').style.opacity = m ? 1 : .5;
    $('otras').replaceChildren(...est.boletas.map((b, i) => {
      const d = document.createElement('div'), x = document.createElement('button'); d.className = 'res';
      d.append('✓ ' + (b.prov || 'Boleta') + (b.num ? ' ' + b.num : '') + (b.monto ? ' · ' + pesos(aPagar(b)) : ''), x);
      x.className = 'del'; x.textContent = '✕'; x.setAttribute('aria-label', 'Quitar boleta'); x.onclick = () => { est.boletas.splice(i, 1); grabar(CLAVE, est); pintarAviso(); };
      return d;
    }));
    $('otra').hidden = !conDatos(actual());
  }
  window.alCambiar = pintarAviso;

  // "EJEMPLO SA", "EJEMPLA SA" y "GRUPO EJEMPLO SA" son el mismo proveedor: la foto cambia alguna letra.
  const pelado = s => s.toUpperCase().normalize('NFD').replace(/[^A-Z ]/g, '').replace(/\b(GRUPO|SRL|SAS|SA|SCA)\b/g, '').replace(/\s+/g, ' ').trim();
  function igual(a, b) {
    a = pelado(a); b = pelado(b); if (a.length < 5 || b.length < 5) return a !== '' && a === b;
    let d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1])); d = n; }
    return d[b.length] <= (a.length > 8 ? 2 : 1);
  }
  window.alLeerBoleta = () => {
    // El nombre que corrigió la persona para ese CUIT gana sobre lo leído.
    const p = leer(PROVS, {}), n = datos.cuit && p[datos.cuit] || datos.prov && p[Object.keys(p).find(k => /[A-Z]/.test(k) && igual(k, datos.prov))] || (est.boletas.find(b => datos.prov && igual(b.prov, datos.prov)) || {}).prov; datos.leido = datos.prov; if (n) datos.prov = n;
    for (const k of ['monto', 'desc', 'iva', 'perc']) $(k).value = datos[k] || '';
    if (datos.foto) { marcarHora(); setTimeout(() => vacios(), 0); }
  };
  $('prov').addEventListener('change', () => { if ((datos.cuit || datos.leido) && datos.prov.trim()) { const p = leer(PROVS, {}); for (const k of [datos.cuit, datos.leido]) if (k) p[k.toUpperCase()] = datos.prov.trim(); grabar(PROVS, p); } });
  $('monto').addEventListener('input', () => { mia().monto = $('monto').value; guardar(); pintarAviso(); });
  $('hora').addEventListener('input', () => { if (!est.fecha) marcarHora(true); est.hora = $('hora').value; grabar(CLAVE, est); pintarAviso(); });
  $('nombre').addEventListener('input', () => { est.nombre = $('nombre').value; grabar(CLAVE, est); pintarAviso(); });

  async function achicar(f, nombre) {
    const i = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas');
    c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82))], nombre + '.jpg', { type: 'image/jpeg' });
  }
  function pintarFotos() {
    $('minis').replaceChildren(...fotos.map((f, i) => {
      const d = document.createElement('div'), m = document.createElement('img'), x = document.createElement('button');
      d.style.cssText = 'position:relative'; m.src = f.url; m.alt = f.boleta ? 'Boleta' : 'Bultos'; m.style.cssText = 'width:76px;height:76px;object-fit:cover;border-radius:8px;display:block';
      x.textContent = '✕'; x.setAttribute('aria-label', 'Quitar foto'); x.style.cssText = 'position:absolute;top:2px;right:2px;padding:2px 7px;background:#000a;color:#fff;border-radius:20px;font-size:.8rem';
      x.onclick = () => { URL.revokeObjectURL(f.url); fotos.splice(i, 1); pintarFotos(); }; d.append(m, x); return d;
    }));
  }
  async function sumarFoto(f, boleta) {
    try { const g = await achicar(f, (boleta ? 'boleta-' : 'bultos-') + (fotos.length + 1)); fotos.push({ file: g, url: URL.createObjectURL(g), boleta }); pintarFotos(); }
    catch (e) { $('nota').textContent = 'No pude abrir una de las fotos.'; }
  }
  $('bultos').addEventListener('change', async ev => { const fs = [...ev.target.files]; ev.target.value = ''; marcarHora(); for (const f of fs) await sumarFoto(f, false); pintarAviso(); });
  $('archivo').addEventListener('change', () => { if (window.fotoBoleta) { sumarFoto(window.fotoBoleta, true); window.fotoBoleta = null; } });

  const enBlanco = () => { datos = { prov: '', num: '', filas: [vacia()] }; for (const k of ['contados', 'leidos', 'monto', 'desc', 'iva', 'perc']) $(k).value = ''; guardar(); pintar(); };
  // Marca en rojo los obligatorios vacíos y devuelve el primero.
  function vacios(ids = ['prov', 'num', 'monto']) {
    const v = ids.filter(id => !$(id).value.trim()); ids.forEach(id => $(id).classList.toggle('falta', v.includes(id)));
    return v[0] && $(v[0]);
  }
  ['prov', 'num', 'monto', 'nombre'].forEach(id => $(id).addEventListener('input', () => { if ($(id).value.trim()) $(id).classList.remove('falta'); }));
  ['prov', 'num'].forEach(id => $(id).addEventListener('input', () => { if (datos === ejemplo) { const v = $(id).value; mia()[id] = v; $(id).value = v; guardar(); pintarAviso(); } }, true));
  ['desc', 'iva', 'perc'].forEach(k => { $(k).value = datos[k] || ''; $(k).addEventListener('input', () => { mia()[k] = $(k).value; guardar(); pintarAviso(); }); });
  $('siTodo').addEventListener('click', () => { mia().estado = 'ok'; datos.filas.forEach(x => { x.no = false; if (x.f !== '') x.r = x.f; }); guardar(); pintar(); });
  $('noTodo').addEventListener('click', () => { if (mia().estado === 'ok') datos.filas.forEach(x => { x.r = ''; }); datos.estado = 'falta'; guardar(); pintar(); });

  $('otra').addEventListener('click', () => {
    const v = vacios(); if (v) { v.focus(); $('nota').textContent = 'Completa los datos marcados en rojo de esta boleta antes de sumar otra.'; return; }
    est.boletas.push(actual()); grabar(CLAVE, est); enBlanco();
    $('nota').textContent = 'Boleta guardada. Ahora saca la foto de la siguiente.'; $('foto').scrollIntoView({ behavior: 'smooth' });
  });
  $('nueva').addEventListener('click', () => {
    if (datos.foto || datos.filas.length !== 1 || datos.filas[0].n) return;
    for (const k of ['desc', 'iva', 'perc']) $(k).value = '';
    est.boletas = []; est.hora = est.fecha = ''; $('hora').value = $('monto').value = ''; fotos.forEach(f => URL.revokeObjectURL(f.url)); fotos = []; pintarFotos(); grabar(CLAVE, est); pintarAviso();
  });

  $('enviar').addEventListener('click', async () => {
    const texto = mensaje(), files = fotos.map(f => f.file);
    const v = conDatos(actual()) && vacios(); if (v) { v.focus(); $('nota').textContent = 'Completa los datos marcados en rojo antes de enviar.'; return; }
    if (!est.nombre.trim()) { $('nombre').focus(); $('nota').textContent = 'Escribe tu nombre: queda guardado para la próxima.'; return; }
    if (files.length && navigator.canShare && navigator.canShare({ files })) {
      try { navigator.clipboard.writeText(texto).catch(() => {}); } catch (e) {}
      $('nota').textContent = 'Elige WhatsApp y el grupo. También copié el mensaje: si las fotos llegan sin texto, pégalo.';
      try { await navigator.share({ files, text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (files.length) $('nota').textContent = 'Este navegador no manda fotos con el mensaje: adjúntalas en WhatsApp.';
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
  });

  $('hora').value = est.hora; $('monto').value = datos.monto || '';
  pintarAviso();
})();
