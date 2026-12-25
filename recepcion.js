// Recepción: datos de cada boleta, qué faltó y mensaje listo para WhatsApp. Todo queda en el teléfono.
(() => {
  const CLAVE = 'ed-recepcion', PROVS = 'ed-proveedores', RAZONES = 'ed-razones', MIA = 'ed-mia', NUMS = 'ed-numeros';
  const leer = (k, x) => { try { return JSON.parse(localStorage.getItem(k)) || x; } catch (e) { return x; } };
  const grabar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const est = { nombre: '', boletas: [], fecha: '', hora: '', ...leer(CLAVE, {}) };
  est.boletas = est.boletas.filter(b => b.filas); // las de versiones anteriores tenían otro formato
  let fotos = [];

  $('recepcion').innerHTML = `
    <h3 style="margin-top:0">2. Datos de la boleta</h3>
    <p class="ayuda" id="cual" style="margin:0 0 8px"></p>
    <div id="preguntas"></div>
    <label for="prov">✏️ Proveedor, con el nombre que tú usas *</label><input id="prov" placeholder="se lee de la boleta">
    <button class="chico" id="esMia">Ese nombre es de mi negocio, no del proveedor</button>
    <div id="fotoCab"></div>
    <div class="dos">
      <div><label for="num">✏️ Número de boleta *</label><input id="num" placeholder="se lee de la boleta"></div>
      <div><label for="monto">✏️ Total de la boleta *</label><input id="monto" type="number" min="0" step="any" inputmode="decimal" placeholder="se lee de la boleta"></div>
    </div>
    <button class="chico" id="remito"></button>
    <div id="fotoPie"></div>
    <h3>3. ¿Llegó todo?</h3>
    <div class="dos"><button class="op si" id="siTodo">✓ Llegó completo</button><button class="op no" id="noTodo">✗ Faltó algo</button></div>
    <div id="tabs"></div>
    <div id="faltas"></div>
    <div id="cuenta" aria-live="polite"></div>
    <h3>4. Enviar</h3>
    <div class="dos">
      <div><label for="nombre">✏️ Recibido por *</label><input id="nombre" placeholder="Tu nombre" autocomplete="name"></div>
      <div><label for="hora">Hora en que llegó</label><input id="hora" type="time"></div>
    </div>
    <label class="btnfoto" for="bultos" style="background:#eee">📷 Fotos de los bultos</label>
    <input id="bultos" type="file" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px">
    <div id="minis" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>
    <label for="aviso" style="margin-top:12px">Mensaje</label>
    <textarea class="msg" id="aviso" readonly style="min-height:210px"></textarea>
    <button class="btn2" id="enviar">Enviar por WhatsApp</button>
    <p class="ayuda" id="nota" aria-live="polite" style="margin:8px 0 0">Se abre WhatsApp y eliges el grupo. Las fotos van junto con el mensaje.</p>`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    .op { background:#eee; font-weight:800; } .op.si.on { background:var(--verde); color:#fff; } .op.no.on { background:var(--rojo); color:#fff; }
    .chico { background:#eee; font-weight:700; font-size:.95rem; padding:10px 12px; margin-top:8px; width:100%; }
    .falt { padding:10px 0; border-bottom:1px solid #ddd; } .falt .arriba { display:flex; justify-content:space-between; align-items:center; gap:8px; } .falt .arriba button { padding:9px 14px; background:#eee; font-weight:700; white-space:nowrap; }
    .falt.no .arriba span { font-weight:800; color:var(--rojo); } .falt.no .arriba button { background:var(--rojo); color:#fff; }
    .modo { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin:8px 0; } .modo button { padding:10px 4px; background:#eee; font-size:.95rem; font-weight:700; } .modo .on { background:var(--neg); color:#fff; }
    .duda { background:#fff8cc; border-radius:10px; padding:10px; margin-bottom:10px; } .duda img, .crop { display:block; width:100%; border-radius:8px; border:1px solid #ddd; margin:8px 0; } .duda .fila2 { display:grid; grid-template-columns:1fr auto; gap:8px; } .duda button { background:var(--ama); font-weight:800; }
    .chips { display:flex; flex-direction:column; gap:6px; margin:10px 0; } .chips div { display:flex; align-items:center; gap:4px; border:2px solid #ddd; border-radius:10px; } .chips div.on { border-color:var(--neg); background:#fff8cc; } .chips .aviso { color:var(--rojo); font-weight:700; }
    .chips button:first-child { flex:1; background:none; text-align:left; padding:9px 10px; font-size:.95rem; } .chips .on button:first-child { font-weight:800; }
    .suma { font-weight:900; font-size:1.15rem; } #cuenta { margin-top:10px; }
    .lin { display:flex; justify-content:space-between; gap:10px; padding:4px 0; } .lin.fin { font-weight:900; font-size:1.15rem; border-top:3px solid var(--neg); padding-top:8px; }` }));
  $('nombre').value = est.nombre;

  const dosD = n => String(n).padStart(2, '0');
  const hoy = () => { const d = new Date(); return dosD(d.getDate()) + '/' + dosD(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const numRemito = () => '002-' + hoy(), esRemito = n => /^002-\d\d\/\d\d\/\d{4}$/.test(n || '');
  function marcarHora(forzar) {
    if (est.hora && !forzar) return;
    const d = new Date(); est.hora = dosD(d.getHours()) + ':' + dosD(d.getMinutes()); est.fecha = hoy();
    $('hora').value = est.hora; grabar(CLAVE, est);
  }
  const pl = (n, s) => String(n).replace('.', ',') + ' ' + s + (n === 1 ? '' : s === 'unidad' ? 'es' : 's');
  const crear = (tag, props = {}, ...h) => { const e = Object.assign(document.createElement(tag), props); e.append(...h); return e; };

  // Lo que faltó de un renglón: mal = { m: 'todo' | 'bulto' | 'unidad', n, u, imp }.
  // Hay boletas que cobran por bulto y otras por unidad: el precio se pasa a lo que marcó la persona.
  const porUnidad = x => !!x.s || x.b > 1 && !(x.u > 1);
  const trae = x => porUnidad(x) ? x.b > 1 ? x.b : num(x.mal?.u) : num(x.u) || num(x.mal?.u);
  function costo(x) {
    const q = x.mal; if (!q || x.mano) return 0;
    const todo = importeFila(x), p = num(x.p), n = num(q.n); if (q.m === 'todo') return todo;
    const v = porUnidad(x) ? (q.m === 'unidad' ? n : n * trae(x)) * p : q.m === 'bulto' ? n * p : trae(x) ? n * p / trae(x) : 0;
    return todo ? Math.min(todo, v) : v;
  }
  // Sin precio en la boleta, vale el importe que escribe la persona, ya con impuestos.
  const aMano = x => !x.mal ? 0 : x.mano || !costo(x) ? num(x.mal.imp) : 0;
  const completa = x => !!x.mal && (x.mano ? !!x.n.trim() : x.mal.m === 'todo' || num(x.mal.n) > 0);
  const texto = x => { const n = x.n.trim() || 'Producto', q = x.mal; return x.mano ? n : q.m === 'todo' ? n + ' (no llegó nada)' : pl(num(q.n), q.m) + ' de ' + n; };

  // Cuánto queda por pagar sin lo que faltó. Si los importes no traen impuestos, el descuento, el IVA y las percepciones bajan en la misma proporción.
  function cuenta(d) {
    const suma = d.filas.reduce((s, x) => s + (x.mano ? 0 : importeFila(x)), 0), neto = d.filas.reduce((s, x) => s + costo(x), 0), mano = d.filas.reduce((s, x) => s + aMano(x), 0);
    const desc = num(d.desc), iva = num(d.iva), perc = num(d.perc), total = num(d.monto), final = d.final || Math.abs(total - suma) < total * 0.005 && !desc && !iva && !perc;
    const conImp = final || !suma ? neto : neto / suma * total, k = suma ? neto / suma : 0;
    const mal = d.filas.filter(x => x.mal), falta = Math.min(total, conImp + mano);
    return { total, neto, mano, falta, queda: total - falta, final, desc: desc * k, iva: iva * k, perc: perc * k, abierta: !!(iva || perc || desc) && !final, sinCosto: mal.some(x => !costo(x) && !aMano(x)) };
  }

  // Resumen de una boleta para la lista y el mensaje.
  function resumen(d) {
    const c = cuenta(d), mal = d.filas.filter(completa);
    return { d, o: d.o || 0, prov: (d.prov || '').trim(), num: (d.num || '').trim(), monto: c.total, queda: mal.length && c.total && !c.sinCosto ? c.queda : c.total, sinCosto: c.sinCosto, mal: mal.map(texto), falta: d.estado === 'falta' || d.filas.some(x => x.mal), ok: d.estado === 'ok' };
  }
  const conDatos = d => !!(d.prov || d.num || d.monto || d.foto || d.filas.length);
  const todas = () => [...est.boletas, ...(conDatos(datos) ? [datos] : [])].map(resumen).sort((a, b) => a.o - b.o);
  const pendientes = b => [!b.prov && 'el proveedor', !b.num && 'el número', !b.monto && 'el total'].filter(Boolean);

  // Un bloque por proveedor: junta todas sus boletas.
  function bloque(bs, respondido) {
    const t = ['Se recibió *' + (bs[0].prov || 'proveedor sin nombre') + '*'], nums = bs.map(b => b.num).filter(n => n && !/^s\/?n$/i.test(n)), suma = f => bs.reduce((s, b) => s + f(b), 0);
    if (nums.length === 1) t.push('Boleta: ' + nums[0]); else if (nums.length) t.push('Boletas:', ...nums.map(n => '- ' + n));
    if (bs.some(b => b.falta)) { const mal = bs.flatMap(b => b.mal); t.push('*Pedido Incompleto* ❌', ...(mal.length ? ['Faltó:', ...mal.map(x => '- ' + x)] : ['⏳ Falta detallar qué no llegó'])); }
    // Con algo marcado como faltante, lo que no se marcó llegó.
    else t.push(respondido ? '*Pedido Completo* ✅' : '⏳ Falta controlar si llegó todo');
    const bruto = suma(b => b.monto), queda = suma(b => b.queda);
    if (bruto - queda > 0.004) t.push('Monto total sin descuento: ' + plata(bruto), 'Se descuenta lo que faltó: ' + plata(bruto - queda), '*Monto total con descuento: ' + plata(queda) + '*');
    else if (bruto) t.push('Monto total: ' + plata(bruto));
    if (bs.some(b => b.sinCosto)) t.push('(falta el precio de algo que no llegó)');
    if (bs.length > 1 && bs.some(b => !b.monto)) t.push('(falta el total de ' + pl(bs.filter(b => !b.monto).length, 'boleta') + ')');
    return t.join('\n');
  }
  function mensaje() {
    const bs = todas(); if (!bs.length) return '';
    const g = new Map(); bs.forEach(b => { const k = b.prov.toLowerCase(); g.set(k, [...(g.get(k) || []), b]); });
    const alguna = bs.some(b => b.falta), t = [[...g.values()].map(q => bloque(q, alguna || q.every(b => b.ok))).join('\n\n')];
    if (g.size > 1) t.push('', '*Total de los ' + g.size + ' proveedores: ' + plata(bs.reduce((s, b) => s + b.queda, 0)) + '*');
    t.push('Recibido y controlado por ' + (est.nombre.trim() || '________'), 'Recibido a las ' + (est.hora || '__:__') + (est.fecha ? ' del ' + est.fecha : ''));
    return t.join('\n');
  }

  // "¿Qué faltó?": se toca el producto y se dice si faltó todo, bultos o unidades.
  let clave = '';
  function pintarFaltas(forzar) {
    const bs = todas(), hay = datos.estado === 'falta' || datos.filas.some(x => x.mal);
    $('siTodo').classList.toggle('on', bs.length > 0 && bs.every(b => b.ok && !b.falta)); $('noTodo').classList.toggle('on', hay);
    $('siTodo').textContent = bs.length > 1 ? '✓ Llegaron completas' : '✓ Llegó completo';
    const k = JSON.stringify([datos.o, hay, datos.filas.map(x => [x.img ? '' : x.n && !x.mano, x.mal?.m, x.f, x.p, x.u])]);
    if (forzar || k !== clave) { clave = k;
      $('faltas').replaceChildren(...(!hay ? [] : [crear('p', { className: 'ayuda', textContent: datos.filas.some(x => !x.mano) ? 'Toca lo que faltó:' : 'Escribe lo que faltó:' }), ...datos.filas.map(renglon),
        crear('button', { className: 'chico', textContent: '+ Faltó algo que no está en la lista', onclick: () => { datos.filas.push({ n: '', mano: true, f: '', p: '', mal: { m: 'todo' } }); cambio(true); $('faltas').querySelectorAll('.falt input').item($('faltas').querySelectorAll('.falt input').length - 2)?.focus(); } })])); }
    pintarCuenta();
  }
  function cambio(forzar) { guardar(); pintarAviso(forzar); }
  function campo(texto, valor, alEscribir, props = {}) {
    const id = 'c' + Math.random().toString(36).slice(2, 9), i = crear('input', { id, value: valor ?? '', type: 'number', min: 0, step: 'any', inputMode: 'decimal', ...props });
    i.oninput = () => { alEscribir(i.value); cambio(); }; return crear('div', {}, crear('label', { htmlFor: id, textContent: texto }), i);
  }
  function renglon(x, i) {
    const d = crear('div', { className: 'falt' + (x.mal ? ' no' : '') }), q = x.mal;
    if (x.mano) {
      d.append(campo('✏️ Qué faltó y cuánto', x.n, v => { x.n = v; }, { type: 'text', placeholder: 'Ej.: 6 unidades de yogur' }), crear('div', { className: 'dos' }, campo('Cuánto cuesta, con impuestos', q.imp, v => { q.imp = v; }),
        crear('button', { className: 'chico', textContent: 'Quitar', onclick: () => { datos.filas.splice(i, 1); cambio(true); } })));
      return d;
    }
    const b = crear('button', { textContent: q ? '✗ Faltó' : 'Faltó', onclick: () => { if (q) delete x.mal; else { x.mal = { m: 'todo' }; datos.estado = 'falta'; } cambio(true); } });
    b.setAttribute('aria-pressed', !!q); b.setAttribute('aria-label', 'Faltó ' + x.n);
    d.append(crear('div', { className: 'arriba' }, crear('span', { textContent: x.n }), b)); if (x.img) d.append(crear('img', { src: x.img, alt: 'Renglón de la boleta', className: 'crop' })); if (!q) return d;
    const modo = crear('div', { className: 'modo' }, ...[['todo', 'Faltó todo'], ['bulto', 'Bultos'], ['unidad', 'Unidades']].map(([m, t]) => {
      const e = crear('button', { textContent: t, className: q.m === m ? 'on' : '', onclick: () => { q.m = m; q.n = m === 'todo' ? '' : q.n || 1; cambio(true); d.isConnected || $('faltas').children[i + 1]?.querySelector('input')?.focus(); } }); e.setAttribute('aria-pressed', q.m === m); return e; }));
    d.append(modo); const cs = [];
    if (q.m !== 'todo') cs.push(campo(q.m === 'bulto' ? 'Cuántos bultos faltaron' : 'Cuántas unidades faltaron', q.n, v => { q.n = v; }));
    // El bulto entero o la unidad suelta: si la boleta cobra lo otro, hace falta saber cuántas trae.
    if (num(x.p) && (q.m === 'unidad' && !porUnidad(x) || q.m === 'bulto' && porUnidad(x)) && !(porUnidad(x) ? x.b > 1 : num(x.u))) cs.push(campo('✏️ Cuántas unidades trae el bulto', q.u, v => { q.u = v; }));
    else if (q.m === 'todo' ? !importeFila(x) : !num(x.p)) cs.push(campo('✏️ Cuánto cuesta lo que faltó, con impuestos', q.imp, v => { q.imp = v; }));
    d.append(crear('div', { className: 'dos' }, ...cs)); return d;
  }
  function pintarCuenta() {
    const c = cuenta(datos), caja = $('cuenta'); caja.replaceChildren(); if (!datos.filas.some(x => x.mal)) return;
    const f = (t, v, cl = '') => crear('div', { className: 'lin ' + cl }, crear('span', { textContent: t }), crear('span', { textContent: (v < 0 ? '− ' : '') + plata(Math.abs(v)) }));
    const nota = t => caja.append(crear('p', { className: 'ayuda', textContent: t }));
    if (c.sinCosto) nota('Completa el dato marcado con ✏️ para restar lo que faltó.');
    if (!c.total) return nota('Escribe el total de la boleta para hacer la cuenta.');
    if (!c.falta) return;
    caja.append(f('Total de la boleta', c.total), f('Te cobraron de más', -c.falta), f('Total justo', c.queda, 'fin'));
    if (c.abierta && c.neto) nota('Lo que faltó: ' + plata(c.neto) + (c.desc ? ', menos ' + plata(c.desc) + ' de descuento' : '') + (c.iva ? ', más ' + plata(c.iva) + ' de IVA' : '') + (c.perc ? ', más ' + plata(c.perc) + ' de percepciones' : '') + '.');
    else if (!c.final && c.neto) nota('Los impuestos y descuentos de la boleta se restan en proporción a lo que faltó.');
    if (c.neto && !c.final && !datos.comprobado) nota('No pude comprobar que estén todos los productos de la boleta, así que esta resta es aproximada.');
  }

  // Lista de boletas cargadas: se toca una para verla.
  function chips(bs) {
    return crear('div', { className: 'chips' }, ...bs.map((b, i) => {
      const act = b.d === datos, p = pendientes(b), ir = crear('button', {}, (b.falta ? '❌ ' : '') + (i + 1) + '. ' + (b.prov || 'Boleta') + (b.num ? ' ' + b.num : '') + (b.monto ? ' · ' + plata(b.queda) : ''));
      if (p.length) ir.append(crear('span', { className: 'aviso', textContent: ' · falta ' + p.join(', ') }));
      ir.onclick = () => { abrir(b.d); if (p.length) $('recepcion').scrollIntoView({ behavior: 'smooth' }); }; if (act) ir.setAttribute('aria-current', 'true');
      const x = crear('button', { className: 'del', textContent: '✕', onclick: () => quitar(b.d) }); x.setAttribute('aria-label', 'Quitar boleta ' + (b.num || i + 1));
      return crear('div', { className: act ? 'on' : '' }, ir, x);
    }));
  }
  // Guarda la boleta que está a la vista y deja lugar para la siguiente.
  function guardarBoleta() { if (!conDatos(datos)) return; datos.o ||= Date.now(); est.boletas.push(datos); grabar(CLAVE, est); }
  const mostrar = d => { datos = d; clave = ''; guardar(); pintar(); };
  function abrir(d) { if (!est.boletas.includes(d)) return; guardarBoleta(); est.boletas.splice(est.boletas.indexOf(d), 1); grabar(CLAVE, est); mostrar(d); }
  function quitar(d) {
    const i = est.boletas.indexOf(d); if (i >= 0) est.boletas.splice(i, 1);
    fotos = fotos.filter(f => !f.o || f.o !== d.o); pintarFotos();
    if (i < 0) mostrar(est.boletas.pop() || vacia()); grabar(CLAVE, est); pintarAviso(true);
  }
  window.alGuardarBoleta = n => {
    // Otra foto de una boleta ya cargada la reemplaza en vez de sumarla dos veces. Los remitos sin número comparten el mismo.
    const igualNum = d => n && !esRemito(n) && d.num === n, otra = est.boletas.find(igualNum);
    if (otra) { est.boletas.splice(est.boletas.indexOf(otra), 1); fotos = fotos.filter(f => f.o !== otra.o); }
    if (igualNum(datos)) fotos = fotos.filter(f => !f.o || f.o !== datos.o); else guardarBoleta();
    datos = vacia(); grabar(CLAVE, est);
  };

  // Lo que no se pudo leer se pregunta, con el pedazo de la foto a la vista.
  let claveP = '';
  function pintarPreguntas() {
    const k = JSON.stringify([datos.o, datos.filas.map(x => !!x.img), !!datos.hoja, !!datos.cab, !!datos.pie, datos.dudaMonto]); if (k === claveP) return; claveP = k;
    const foto = (src, alt) => crear('img', { src, alt, className: 'crop' }), dudas = datos.filas.filter(x => x.img);
    $('preguntas').replaceChildren(...(datos.hoja ? [foto(datos.hoja, 'Foto de la boleta')] : []), ...(!dudas.length ? [] : [crear('details', { className: 'duda', open: dudas.length < 3 }, crear('summary', { textContent: 'No entendí bien ' + pl(dudas.length, 'producto') + '. ¿Me dices cuál es?' }), ...dudas.map(x => {
      const i = crear('input', { value: x.n }); i.setAttribute('aria-label', 'Nombre del producto');
      const listo = crear('button', { textContent: 'Listo', onclick: () => { x.n = i.value.trim() || x.n; delete x.img; clave = ''; guardar(); pintar(); } });
      return crear('div', {}, crear('img', { src: x.img, alt: 'Renglón de la boleta' }), crear('div', { className: 'fila2' }, i, listo));
    }))]));
    $('fotoCab').replaceChildren(...(datos.cab ? [crear('p', { className: 'ayuda', style: 'margin:10px 0 0', textContent: datos.dudaNum ? 'Comprueba el número con la foto:' : 'No pude leer ' + [!datos.leido && 'el proveedor', !datos.leidoNum && 'el número'].filter(Boolean).join(' ni ') + '. Míralo aquí:' }), foto(datos.cab, 'Parte de arriba de la boleta')] : []));
    $('fotoPie').replaceChildren(...(datos.pie ? [crear('p', { className: 'ayuda', style: 'margin:10px 0 0', textContent: datos.dudaMonto ? 'Comprueba que este sea el total:' : 'No pude leer el total. Míralo aquí y escríbelo:' }), foto(datos.pie, 'Parte de abajo de la boleta')] : []));
  }

  function pintarAviso(forzar) {
    pintarFaltas(forzar === true); pintarPreguntas();
    const m = mensaje(), bs = todas(), n = bs.findIndex(b => b.d === datos), sin = bs.filter(b => !b.monto).length;
    $('aviso').value = m || 'Saca la foto de la boleta y el mensaje se arma solo.';
    $('enviar').disabled = !m; $('enviar').style.opacity = m ? 1 : .5;
    $('boletas').replaceChildren(...(!bs.length ? [] : [chips(bs), ...(bs.length > 1 ? [crear('div', { className: 'lin fin' }, crear('span', { textContent: 'Total de las ' + bs.length + ' boletas' }), crear('span', { textContent: plata(bs.reduce((s, b) => s + b.queda, 0)) })), ...(sin ? [crear('p', { className: 'ayuda', textContent: 'Todavía falta sumar ' + pl(sin, 'boleta') + ' sin total.' })] : [])] : [])]));
    $('tabs').replaceChildren(...(bs.length > 1 && bs.some(b => b.falta) ? [crear('p', { className: 'ayuda', style: 'margin-bottom:0', textContent: '¿En qué boleta faltó? Tócala:' }), chips(bs)] : []));
    $('cual').textContent = bs.length > 1 && n >= 0 ? 'Estás viendo la boleta ' + (n + 1) + ' de ' + bs.length + '. Toca otra en la lista para revisarla.' : 'Se completa con la foto. Si algo quedó mal o vacío, tócalo y corrígelo.';
    $('esMia').hidden = !datos.leido || datos.prov !== datos.leido;
    $('remito').hidden = !conDatos(datos) || !!datos.num; $('remito').textContent = 'Es un remito sin número: poner ' + numRemito();
    if (conDatos(datos)) ['prov', 'num', 'monto'].forEach(id => $(id).classList.toggle('falta', !$(id).value.trim())); else ['prov', 'num', 'monto'].forEach(id => $(id).classList.remove('falta'));
  }
  window.alCambiar = pintarAviso;

  // "EJEMPLO SA", "EJEMPLA SA" y "GRUPO EJEMPLO SA" son el mismo proveedor: la foto cambia alguna letra.
  const pelado = s => s.toUpperCase().normalize('NFD').replace(/[^A-Z ]/g, '').replace(/\b(GRUPO|SRL|SAS|SA|SCA)\b/g, '').replace(/\s+/g, ' ').trim();
  function igual(a, b) {
    a = pelado(a || ''); b = pelado(b || ''); if (a.length < 5 || b.length < 5) return a !== '' && a === b;
    let d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1])); d = n; }
    return d[b.length] <= (a.length > 8 ? 2 : 1);
  }
  // Boletas con números casi seguidos (0007-00000010 y 0007-00000012) son del mismo talonario y del mismo proveedor.
  const talonario = (a, b, lejos = 40) => { const x = /^(\d{4,5})-(\d{7,8})$/.exec(a || ''), y = /^(\d{4,5})-(\d{7,8})$/.exec(b || ''); return !!x && !!y && +x[1] === +y[1] && Math.abs(x[2] - y[2]) <= lejos; };
  // El último número de cada proveedor sirve para reconocerlo la próxima vez, aunque su nombre sea un logo.
  const recordarNum = d => { if (d.prov && /-\d{8}$/.test(d.num)) { const n = leer(NUMS, {}); n[d.prov.trim()] = d.num; grabar(NUMS, n); } };
  // La razón social del comercio que recibe: está en todas las boletas y no es el proveedor.
  const soyYo = n => { const a = pelado(n || ''); return a.length > 3 && leer(MIA, []).some(m => { m = pelado(m); return igual(a, m) || m.startsWith(a) || a.startsWith(m) || igual(a, m.slice(0, a.length)); }); };
  const aprenderMia = n => { if (n && pelado(n).length > 4 && !soyYo(n)) grabar(MIA, [...leer(MIA, []), n]); };
  // El nombre con el que la persona conoce a cada proveedor: se aprende cuando corrige la razón social.
  function conocido(d) {
    d.leido = d.nombres?.find(n => !soyYo(n)) || '';
    const p = leer(PROVS, {}), r = leer(RAZONES, {}), vecina = est.boletas.find(b => b.prov && talonario(b.num, d.num));
    // Un mismo CUIT con dos razones sociales distintas es el del comercio, no el del proveedor.
    if (d.cuit && d.leido) { if (r[d.cuit] && r[d.cuit] !== '-' && !igual(r[d.cuit], d.leido)) { r[d.cuit] = '-'; delete p[d.cuit]; grabar(PROVS, p); } else r[d.cuit] ||= d.leido; grabar(RAZONES, r); }
    const porNombre = d.leido && p[Object.keys(p).find(k => /[A-Z]/.test(k) && igual(k, d.leido))];
    return porNombre || d.cuit && r[d.cuit] !== '-' && p[d.cuit] || vecina?.prov || (est.boletas.find(b => d.leido && igual(b.leido, d.leido)) || {}).prov || d.leido || Object.entries(leer(NUMS, {})).find(([, n]) => talonario(n, d.num, 3000))?.[0];
  }
  window.alLeerBoleta = () => {
    aprenderMia(datos.mia); datos.leidoNum = datos.num; datos.prov = conocido(datos) || ''; datos.o = Date.now();
    if (datos.remito && !datos.num) datos.num = numRemito();
    const f = fotos.filter(f => f.boleta && !f.o).pop(); if (f) f.o = datos.o; pintarFotos();
    // La hora es la de la primera boleta de esta recepción, salvo que la persona la haya escrito.
    marcarHora(!est.boletas.length && !est.aMano);
  };
  // Al terminar de leer varias, muestra primero la que necesita algo.
  window.alTerminar = () => { const b = todas().find(b => pendientes(b).length); if (b && b.d !== datos) abrir(b.d); };
  $('prov').addEventListener('input', () => { datos.prov = $('prov').value; cambio(); });
  $('num').addEventListener('input', () => { datos.num = $('num').value; cambio(); });
  $('monto').addEventListener('input', () => { datos.monto = $('monto').value; datos.dudaMonto = false; cambio(); });
  $('remito').addEventListener('click', () => { datos.num = numRemito(); guardar(); pintar(); });
  $('prov').addEventListener('change', () => {
    // El nombre corregido vale para las otras boletas del mismo proveedor y para las próximas.
    const n = datos.prov.trim(); if (!n) return;
    est.boletas.forEach(b => { if (!b.prov ? talonario(b.num, datos.num) : talonario(b.num, datos.num) || datos.leido && igual(b.leido, datos.leido)) b.prov = n; }); grabar(CLAVE, est); pintarAviso();
    const p = leer(PROVS, {}), r = leer(RAZONES, {}); if (datos.leido) p[datos.leido.toUpperCase()] = n; if (datos.cuit && r[datos.cuit] !== '-') p[datos.cuit] = n; grabar(PROVS, p); recordarNum(datos); });
  $('esMia').addEventListener('click', () => {
    const n = datos.leido || datos.prov; aprenderMia(n);
    const p = leer(PROVS, {}), r = leer(RAZONES, {}); for (const k in p) if (soyYo(k) || soyYo(p[k])) delete p[k]; for (const k in r) if (soyYo(r[k])) r[k] = '-'; grabar(PROVS, p); grabar(RAZONES, r);
    for (const d of [datos, ...est.boletas]) if (soyYo(d.prov)) { d.prov = ''; d.prov = conocido(d); }
    grabar(CLAVE, est); guardar(); pintar(); if (!datos.prov) $('prov').focus();
  });
  $('hora').addEventListener('input', () => { if (!est.fecha) marcarHora(true); est.hora = $('hora').value; est.aMano = true; grabar(CLAVE, est); pintarAviso(); });
  $('nombre').addEventListener('input', () => { est.nombre = $('nombre').value; $('nombre').classList.remove('falta'); grabar(CLAVE, est); pintarAviso(); });

  async function achicar(f, nombre) {
    const i = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas');
    c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82))], nombre + '.jpg', { type: 'image/jpeg' });
  }
  function pintarFotos() {
    $('minis').replaceChildren(...fotos.map(f => {
      const d = document.createElement('div'), m = document.createElement('img'), x = document.createElement('button');
      d.style.cssText = 'position:relative'; m.src = f.url; m.alt = f.boleta ? 'Boleta' : 'Bultos'; m.style.cssText = 'width:76px;height:76px;object-fit:cover;border-radius:8px;display:block';
      x.textContent = '✕'; x.setAttribute('aria-label', 'Quitar foto'); x.style.cssText = 'position:absolute;top:2px;right:2px;padding:2px 7px;background:#000a;color:#fff;border-radius:20px;font-size:.8rem';
      x.onclick = () => { URL.revokeObjectURL(f.url); fotos.splice(fotos.indexOf(f), 1); pintarFotos(); }; d.append(m, x); return d;
    }));
  }
  async function sumarFoto(f, boleta) {
    try { const g = await achicar(f, (boleta ? 'boleta-' : 'bultos-') + (fotos.length + 1)); fotos.push({ file: g, url: URL.createObjectURL(g), boleta }); pintarFotos(); }
    catch (e) { $('nota').textContent = 'No pude abrir una de las fotos.'; }
  }
  $('bultos').addEventListener('change', async ev => { const fs = [...ev.target.files]; ev.target.value = ''; marcarHora(); for (const f of fs) await sumarFoto(f, false); pintarAviso(); });
  window.alFotoBoleta = f => sumarFoto(f, true);

  $('siTodo').addEventListener('click', () => {
    if (datos.filas.some(x => x.mal && !x.mano)  && !confirm('¿Borrar lo que marcaste como faltante en esta boleta?')) return;
    // Un solo toque vale para todas las boletas que no tengan algo marcado como faltante.
    for (const d of [datos, ...est.boletas]) { if (d !== datos && resumen(d).falta) continue; d.estado = 'ok'; d.filas = d.filas.filter(x => !x.mano); d.filas.forEach(x => delete x.mal); }
    grabar(CLAVE, est); cambio(true);
  });
  $('noTodo').addEventListener('click', () => { datos.estado = 'falta'; if (!datos.filas.length) datos.filas.push({ n: '', mano: true, f: '', p: '', mal: { m: 'todo' } }); cambio(true); });

  $('nueva').addEventListener('click', () => {
    if (!confirm('¿Borrar todo y empezar otra recepción?')) return;
    est.boletas = []; est.hora = est.fecha = ''; est.aMano = false; $('hora').value = ''; fotos.forEach(f => URL.revokeObjectURL(f.url)); fotos = []; pintarFotos(); grabar(CLAVE, est);
    $('lectura').textContent = 'Saca la foto de la primera boleta.'; $('lectura').className = 'ayuda'; mostrar(vacia());
  });

  $('enviar').addEventListener('click', async () => {
    const bs = todas(), parar = (t, e) => { $('nota').textContent = t; e.focus(); }, inc = bs.find(b => pendientes(b).length);
    if (inc) { abrir(inc.d); const p = pendientes(inc); return parar('Falta completar ' + p.join(', ') + ' de una boleta.', $(!inc.prov ? 'prov' : !inc.num ? 'num' : 'monto')); }
    if (!bs.some(b => b.falta) && !bs.every(b => b.ok)) return parar('Antes de enviar, marca si llegó completo o si faltó algo.', $('siTodo'));
    const vago = bs.find(b => b.falta && (!b.mal.length || b.sinCosto)); if (vago) { abrir(vago.d); return parar(vago.mal.length ? 'Completa el dato marcado con ✏️ de lo que faltó.' : 'Marca qué producto faltó.', $('noTodo')); }
    if (!est.nombre.trim()) { $('nombre').classList.add('falta'); return parar('Escribe tu nombre: queda guardado para la próxima.', $('nombre')); }
    [datos, ...est.boletas].forEach(recordarNum);
    const t = mensaje(), files = fotos.map(f => f.file);
    if (files.length && navigator.canShare && navigator.canShare({ files })) {
      try { navigator.clipboard.writeText(t).catch(() => {}); } catch (e) {}
      $('nota').textContent = 'Elige WhatsApp y el grupo. También copié el mensaje: si las fotos llegan sin texto, pégalo.';
      try { await navigator.share({ files, text: t }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (files.length) $('nota').textContent = 'Este navegador no manda fotos con el mensaje: adjúntalas en WhatsApp.';
    window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
  });

  $('hora').value = est.hora; pintar();
})();
