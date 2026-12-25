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
      <div><label for="monto">Monto total de la boleta</label><input id="monto" type="number" min="0" step="any" inputmode="decimal" placeholder="lo lee la foto"></div>
      <div><label for="hora">Hora en que llegó</label><input id="hora" type="time"></div>
    </div>
    <label for="nombre" style="margin-top:8px">Controlado por</label><input id="nombre" placeholder="Tu nombre" autocomplete="name">
    <label class="btnfoto" for="bultos">📷 Fotos de los bultos</label>
    <input id="bultos" type="file" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px">
    <div id="minis" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"></div>
    <div id="otras"></div>
    <button class="add" id="otra" style="background:#eee;margin-top:10px">+ Sumar otra boleta a esta recepción</button>
    <label for="aviso" style="margin-top:12px">Mensaje</label>
    <textarea class="msg" id="aviso" readonly style="min-height:230px"></textarea>
    <button class="btn2" id="enviar">Enviar por WhatsApp</button>
    <p class="ayuda" id="nota" aria-live="polite" style="margin:8px 0 0">Se abre WhatsApp y eliges el grupo. Las fotos van junto con el mensaje.</p>`;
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

  // Resumen de la boleta que está en pantalla.
  function actual() {
    const c = $('contados').value, l = $('leidos').value;
    const filas = datos === ejemplo ? [] : datos.filas.filter(x => x.n || x.f !== '');
    const mal = filas.filter(x => x.f !== '' && x.r !== '' && +x.r < +x.f).map(x => (x.n || 'Producto') + ': facturaron ' + x.f + ', llegaron ' + x.r);
    return { prov: datos === ejemplo ? '' : (datos.prov || '').trim(), num: datos === ejemplo ? '' : (datos.num || '').trim(), monto: +$('monto').value || 0,
      boleta: l === '' ? null : +l, contados: c === '' ? null : +c, foto: !!datos.foto, sueltas: window.sueltasBoleta ? sueltasBoleta() : 0, productos: filas.length, mal };
  }
  const conDatos = b => b.prov || b.num || b.monto || b.boleta !== null;

  function bloque(b) {
    const t = ['Se recibió: *' + (b.prov || 'proveedor sin nombre') + '*'];
    if (b.num) t.push('Boleta: ' + b.num);
    const d = b.boleta === null || b.contados === null ? null : b.boleta - b.contados;
    if (d === null) t.push(b.boleta === null ? '⏳ Falta el total de bultos de la boleta' : '⏳ Boleta: ' + pl(b.boleta, 'bulto') + '. Falta contar');
    else if (d === 0 && !b.mal.length) {
      t.push('✅ Pedido completo según boleta: ' + pl(b.boleta, 'bulto') + (b.sueltas ? ' y ' + pl(b.sueltas, 'unidad') + (b.sueltas === 1 ? ' suelta' : ' sueltas') : ''));
      // Solo se nombra a la aplicación si fue ella la que leyó la boleta.
      if (b.foto) t.push('✅ Pedido completo según aplicación: ' + pl(b.productos, 'producto'));
    } else {
      t.push(d > 0 ? '⚠️ Pedido INCOMPLETO: ' + (d === 1 ? 'falta ' : 'faltan ') + pl(d, 'bulto') : d < 0 ? '⚠️ ' + (d === -1 ? 'Sobra ' : 'Sobran ') + pl(-d, 'bulto') : '⚠️ Pedido con diferencias');
      t.push('Boleta: ' + b.boleta + ' · Contados: ' + b.contados, ...b.mal.map(x => '- ' + x));
    }
    if (b.monto) t.push('Monto: ' + pesos(b.monto));
    return t.join('\n');
  }

  function mensaje() {
    const a = actual(), todas = [...est.boletas, ...(conDatos(a) ? [a] : [])];
    if (!todas.length) return '';
    const total = todas.reduce((s, b) => s + b.monto, 0), sin = todas.filter(b => !b.monto).length;
    const t = ['*RECEPCIÓN DE MERCADERÍA*', 'Llegó: ' + est.fecha + (est.hora ? ' a las ' + est.hora : ''), '', todas.map(bloque).join('\n\n'), ''];
    if (todas.length > 1) t.push('*Monto total de ' + todas.length + ' boletas: ' + pesos(total) + '*' + (sin ? ' (falta el monto de ' + sin + ')' : ''));
    t.push('Controlado y supervisado por ' + (est.nombre.trim() || '________'));
    return t.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function pintarAviso() {
    const m = mensaje(); $('aviso').value = m || 'Saca la foto de la boleta y el mensaje se arma solo.';
    $('enviar').disabled = !m; $('enviar').style.opacity = m ? 1 : .5;
    $('otras').replaceChildren(...est.boletas.map((b, i) => {
      const d = document.createElement('div'), x = document.createElement('button'); d.className = 'res';
      d.append('✓ ' + (b.prov || 'Boleta') + (b.num ? ' ' + b.num : '') + (b.monto ? ' · ' + pesos(b.monto) : ''), x);
      x.className = 'del'; x.textContent = '✕'; x.setAttribute('aria-label', 'Quitar boleta'); x.onclick = () => { est.boletas.splice(i, 1); grabar(CLAVE, est); pintarAviso(); };
      return d;
    }));
    $('otra').hidden = !conDatos(actual());
  }
  window.alCambiar = pintarAviso;

  window.alLeerBoleta = () => {
    // El nombre que corrigió la persona para ese CUIT gana sobre lo leído.
    const n = datos.cuit && leer(PROVS, {})[datos.cuit]; if (n) datos.prov = n;
    $('monto').value = datos.monto || ''; marcarHora();
  };
  $('prov').addEventListener('change', () => { if (datos.cuit && datos.prov.trim()) { const p = leer(PROVS, {}); p[datos.cuit] = datos.prov.trim(); grabar(PROVS, p); } });
  $('monto').addEventListener('input', () => { datos.monto = $('monto').value; guardar(); pintarAviso(); });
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

  const enBlanco = () => { datos = { prov: '', num: '', filas: [vacia()] }; $('contados').value = $('leidos').value = $('monto').value = ''; guardar(); pintar(); };
  $('otra').addEventListener('click', () => {
    est.boletas.push(actual()); grabar(CLAVE, est); enBlanco();
    $('nota').textContent = 'Boleta guardada. Ahora saca la foto de la siguiente.'; $('foto').scrollIntoView({ behavior: 'smooth' });
  });
  $('nueva').addEventListener('click', () => {
    if (datos.foto || datos.filas.length !== 1 || datos.filas[0].n) return;
    est.boletas = []; est.hora = est.fecha = ''; $('hora').value = $('monto').value = ''; fotos.forEach(f => URL.revokeObjectURL(f.url)); fotos = []; pintarFotos(); grabar(CLAVE, est); pintarAviso();
  });

  $('enviar').addEventListener('click', async () => {
    const texto = mensaje(), files = fotos.map(f => f.file);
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
