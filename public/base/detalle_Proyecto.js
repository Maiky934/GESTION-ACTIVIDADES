function normArea(slug){
  return String(slug || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g,'_');
}

function areaClass(slug){
  const s = normArea(slug);
  const known = new Set([
    'contratos','ges_tramites','impi','invea','mon_normativo','repuve',
    'profeco','pro_civil','semovi','tic','vinc_pro_especiales'
  ]);
  return known.has(s) ? `chip--a-${s}` : 'chip--a-neutral';
}

function areaLabel(slug){
  const map = {
    contratos: 'Contratos',
    ges_tramites: 'Gestión y Trámites',
    impi: 'IMPI',
    invea: 'INVEA',
    mon_normativo: 'Monitoreo Normativo',
    repuve: 'REPUVE',
    profeco: 'PROFECO',
    pro_civil: 'Protección Civil',
    semovi: 'SEMOVI',
    tic: 'TIC',
    vinc_pro_especiales: 'Vinculación y Proyectos Especiales'
  };
  const key = normArea(slug);
  return map[key] || (slug || '—');
}

function obtenerIdProyecto() {
  if (window.__pageParams && window.__pageParams.id) {
    console.log('[detalle] id desde __pageParams:', window.__pageParams.id);
    return window.__pageParams.id;
  }
  
  const q1 = new URLSearchParams(location.search);
    let id = q1.get('id');
    if (id) {
      // console.log('[detalle] id desde location.search:', id);
      return id;
    }

    const sc = Array.from(document.scripts).find(s => s.src.includes('detalle_Proyecto.js'));
    if (sc) {
      const u = new URL(sc.src, location.origin);
      const q2 = new URLSearchParams(u.search);
      id = q2.get('id');
      if (id) console.log('[detalle] id desde scrip.src:', id);
    }
    return id;
}

window.crearTareaDesdeProyecto = function () {  
  const id = obtenerIdProyecto();
  const nombre = document.getElementById('nom_proyectos')?.textContent?.trim() || '';

  // Parámetro efímero en memoria (para SPA)
  window.__pageParams = { id: String(id || ''), nombreProyecto: nombre};

  // Respaldo persistente por si el loader no conserva el objeto global
  try {
    sessionStorage.setItem('newTaskProjectId', String(id || ''));
    sessionStorage.setItem('newTaskProjectName', nombre);
  } catch {}

  if (typeof loadContent === 'function') loadContent('form_TareaNueva.html');
  else window.location.href = 'form_TareaNueva.html';
};

function fmtFecha(v){
  if(!v) return '—';
  const s = String(v).trim();

  // Si viene como YYYY-MM-DD, no crees un Date (evita error por zona horaria)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;

  // Para otros formatos (con hora), usa Date como fallback
  const d = new Date(s);
  return isNaN(d) ? s : d.toLocaleDateString();
}

function prettyEstado(v=''){
    const m={en_proceso:'En proceso', en_espera:'En espera', finalizado:'Finalizado', en_revision: 'En revisión'};
    return m[v.toLowerCase()] || v || '—';
}

function prettyPrio(v=''){
    const m={alta:'Alta', media:'Media', baja:'Baja'};
    return m[v.toLowerCase()] || v || '—';
}

function renderChipsProyectos(data) {
  setHTML('estado',    `<span class="chip chip-estado chip--${(data.estado||'').toLowerCase()}">${prettyEstado(data.estado||'')}</span>`);
  setHTML('prioridad', `<span class="chip chip--prioridad chip--${(data.prioridad||'').toLowerCase()}">${prettyPrio(data.prioridad||'')}</span>`);
}

function enableMetaEditing(proyectoId, dataActual) {
  const btn = document.getElementById('btn-edit-meta');
  if (!btn) return;

  // Opciones
  const ESTADOS = [
    ['en_proceso','En proceso'],
    ['en_espera','En espera'],
    ['finalizado','Finalizado']
  ];
  const PRIORIDADES = [
    ['alta','Alta'],
    ['media','Media'],
    ['baja','Baja']
  ];

  let editMode = false;
  let selEstado, selPrio, btnGuardar, btnCancelar;

  const toEditMode = () => {
    if (editMode) return;
    editMode = true;
    btn.textContent = 'Editando…';

    const $estado = document.getElementById('estado');
    const $prio   = document.getElementById('prioridad');

    selEstado = document.createElement('select');
    selEstado.innerHTML = ESTADOS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('');
    selEstado.value = (dataActual.estado || '').toLowerCase();

    selPrio = document.createElement('select');
    selPrio.innerHTML = PRIORIDADES.map(([v,l])=>`<option value="${v}">${l}</option>`).join('');
    selPrio.value = (dataActual.prioridad || '').toLowerCase();

    $estado.replaceChildren(selEstado);
    $prio.replaceChildren(selPrio);

    // Botones
    btnGuardar = document.createElement('button');
    btnGuardar.className = 'btn-primary';
    btnGuardar.textContent = 'Guardar';

    btnCancelar = document.createElement('button');
    btnCancelar.className = 'btn-light';
    btnCancelar.style.marginLeft = '8px';
    btnCancelar.textContent = 'Cancelar';

    $prio.parentElement.appendChild(btnGuardar);
    $prio.parentElement.appendChild(btnCancelar);

    btnGuardar.onclick = saveChanges;
    btnCancelar.onclick = exitEditMode;
  };

  const exitEditMode = () => {
    editMode = false;
    btn.textContent = 'Editar';
    renderChipsProyectos(dataActual);
    if (btnGuardar) btnGuardar.remove();
    if (btnCancelar) btnCancelar.remove();
  };

  const saveChanges = async () => {
    try {
      const nuevoEstado = selEstado.value;
      const nuevaPrio = selPrio.value;
  
      // Confirmar finalizado
      if (nuevoEstado === 'finalizado' && (dataActual.estado || '').toLowerCase() !== 'finalizado') {
        const ok = confirm(
          'Vas a FINALIZAR este proyecto. \n\n' +
          'Al finalizarlo dejará de mostrarse en la lista de proyectos activos. \n' +
          '¿Deseas continuar?'
        );
        if (!ok) return; // Cancelar guardado
      }
  
      const payload = { estado: nuevoEstado, prioridad: nuevaPrio };
      const res = await fetch(`/api/proyectos/${proyectoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('No se pudo actualizar');
  
      // Reflejo local
      dataActual.estado     = payload.estado;
      dataActual.prioridad  = payload.prioridad;
  
      // Si esta finalizado salimos a la lista
      if (nuevoEstado === 'finalizado') {
        alert('Proyecto finalizado correctamnete.');
        if (typeof loadContent === 'function') loadContent('proyectos.html');
        else window.location.href = 'proyectos.html';
        return;
      }
  
      // Si no quedo finalizado, sólo salimmos del modo edición
      exitEditMode();
    } catch (e) {
      alert('Error al guardar: ' + e.message);
      console.error(e);
    }
  };

  // Engancha el botón "Editar"
  btn.addEventListener('click', () => {
    if (!editMode) toEditMode();
  });
}


function setText(id, val){ const el=document.getElementById(id); if(el) el.textContent = val; }
function setHTML(id, html){ const el=document.getElementById(id); if(el) el.innerHTML = html; }

function esc(s='') {
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function renderComentarios(lista) {
  const cont = document.getElementById('lista-comentarios');
  if (!cont) return;
  cont.innerHTML = '';
  (lista || []).forEach(c => {
    const ini = (c.usuario || '?').split(' ').map(x => x[0]).join('').slice(0,2).toUpperCase();
    const item = document.createElement('div');
    item.className = 'comentario';
    item.innerHTML = `
    <div class="avatar sm" title="${esc(c.usuario||'')}">${esc(ini)}</div>
    <div>
      <strong>${esc(c.usuario||'')}</strong>
      <small style="color:#888; margin-left:8px;">${esc(c.fecha||'')}</small>
      <p>${esc(c.texto||'')}</p>
    </div>
  `;
  cont.appendChild(item);
  });
}

function setupComentario(proyectoId, inicial=[]) {
  const lista = Array.isArray(inicial) ? [...inicial] : [];
  renderComentarios(lista);

  const ta = document.getElementById('nuevo-comentario');
  const btn = document.getElementById('btn-comentar');
  if (!ta || !btn) return;

  const enviar = async () => {
    const texto = (ta.value || '').trim();
    if (!texto) { ta.focus(); return; }
    btn.ariaDisabled = true;
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/comentarios`, {
        method: 'POST',
        headers: { 'Content-Type' : 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ texto })
      });
      if (!res.ok) throw new Error('No se pudo guardar el comentario');
      const nuevo = await res.json();
      lista.push(nuevo);
      renderComentarios(lista);
      ta.value = '';
      ta.focus();
    } catch (error) {
      alert('Error: ' + error.message);
      console.error(error);
    } finally {
      btn.disabled = false;
    }
  };

  btn.addEventListener('click', enviar);
  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      enviar();
    }
  });
}

async function initDetalleProyecto(){  
  const id = obtenerIdProyecto();
  // console.log('[detalle] initDetalleProyecto -> id:', id);
  if(!id) return;

  const res = await fetch(`/api/proyectos/${id}`, { credentials:'include' });
  // console.log('[detalle] fetch status:', res.status);
  if(!res.ok) throw new Error('No se puede cargar el proyecto');
  const data = await res.json();

  // Permisos
  const canEditProject = !!(data.permisos && data.permisos.puede_editar_proyecto);
  const canCreateTasks = !!(data.permisos && data.permisos.puede_crear_tareas);
  
  //Botón editar meta (estado/prioridad)
  const btnEditMeta = document.getElementById('btn-edit-meta');
  if (!canEditProject && btnEditMeta) btnEditMeta.style.display = 'none';

  // Botón borrar proyecto
  const btnDescartar = document.getElementById('btn-descartar');
  if (!canEditProject && btnDescartar) btnDescartar.style.display = 'none';

  // Botón nueva tarea
  const btnNuevaTarea = document.getElementById('btn-nueva-tarea');
  if (btnNuevaTarea) btnNuevaTarea.style.display = canCreateTasks ? '' : 'none';

  // Encabezado
  setText('nom_proyectos', data.nom_proyecto || '(Sin nombre)');
  setText('desc_proyecto', data.desc_proyecto || '');

  // Fechas
  setText('fecha_inicio',  fmtFecha(data.fecha_inicio));
  setText('fecha_termino', fmtFecha(data.fecha_termino));

  // Equipo (acepta string "a,b,c" o arreglo)
  const contEq = document.getElementById('nom_equipo');
  if (contEq){
    contEq.innerHTML = '';
    const miembros = Array.isArray(data.nom_equipo)
      ? data.nom_equipo
      : (typeof data.nom_equipo === 'string' && data.nom_equipo.trim()
          ? data.nom_equipo.split(',')
          : []);
    miembros.forEach(n=>{
      const b=document.createElement('span');
      const name = n.trim();
      b.className='avatar';
      b.title=name;
      b.textContent=name.split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase();
      contEq.appendChild(b);
    });
  }

  // Progreso
  const pct = Number(data.progreso ?? 0);
  const barra = document.getElementById('barra-progreso');
  const lbl   = document.getElementById('porcentaje-progreso');
  if (barra) barra.style.width = pct + '%';
  if (lbl)   lbl.textContent   = pct + '%';

  // Descripción de datos
  setHTML('estado',    `<span class="chip chip-estado chip--${(data.estado||'').toLowerCase()}">${prettyEstado(data.estado||'')}</span>`);
  setHTML('prioridad', `<span class="chip chip--prioridad chip--${(data.prioridad||'').toLowerCase()}">${prettyPrio(data.prioridad||'')}</span>`);
  const area = data.area_legal;
  setHTML(
    'area-legal',
    `<span class="chip chip--area ${areaClass(area)}">${areaLabel(area)}</span>`
  );

  // Tareas (si existen)
  const tbody = document.getElementById('tabla-tareas');
  if (tbody){
    tbody.innerHTML = '';
    (data.tareas || []).forEach(t=>{
      const tr = document.createElement('tr');
      tr.innerHTML = `
      <td>
        <a href="#" class="link-tarea" data-id="${t.id}">
          ${t.titulo || '—'}
        </a>
      </td>
      <td><span class="chip chip--${(t.estado||'').toLowerCase()}">${prettyEstado(t.estado||'')}</span></td>
      <td>${fmtFecha(t.fecha_termino)}</td>
      <td>${t.horas ?? '—'}</td>
      <td>${Array.isArray(t.asignado)? t.asignado.join(', ') : (t.asignado||'—')}</td>
      `;
      tbody.appendChild(tr);
    });

    // Activar la navegación al detalle de la tarea
    tbody.querySelectorAll('.link-tarea').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const idTarea = a.dataset.id;

        // Guardar temporalmente la info del proyecto
        const nombreProyecto = document.getElementById('nom_proyectos')?.textContent || '';
        window.__pageParams = { id: idTarea, nombreProyecto };

        //Navellar al detalle de la tarea
        if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${idTarea}`);
        else window.location.href = `detalle_Tarea.html?id=${idTarea}`;
      });
    });
  }

  // Documentos
  const ul = document.getElementById('lista-documentos');
  if (ul) {
    ul.innerHTML = '';
    (data.documentos || []).slice(0,5).forEach(doc => {
      const url = `/uploads/${encodeURI(doc.nombre_archivo)}`;
      const li = document.createElement('li');
      li.className = 'doc-item';
      li.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 0;">
          <div>
            <a href="${url}" target="_blank" rel="noopener" class="link">
              ${esc(doc.nombre_original || 'Documento')}
            </a>
            <div style="color:#888; font-size:12px;">${esc(doc.fecha || '')} · ${esc(doc.mime || '')}</div>
          </div>
            <a href="${url}" target="_blank" rel="noopener" class="btn btn-light">Abrir</a>
        </div>
      `;
      ul.appendChild(li);
    });

    //Navegar a "Ver todos" filtrandopor este proyecto (opcional)
    const btnAll = document.getElementById('btn-docs-todos');
    if (btnAll) btnAll.addEventListener('click', (e) => {
      e.preventDefault();
      window.__pageParams = { proyectoId: String(obtenerIdProyecto()), proyectoNombre: document.getElementById('nom_proyectos')?.textContent || '' };
      if (typeof loadContent === 'function') loadContent('documentos.html');
      else window.location.href = 'documentos.html'
    });
  }

  // Comentarios
  const comentarios = document.getElementById('lista-comentarios');
  if (comentarios){
    comentarios.innerHTML='';
    (data.comentarios || []).forEach(c=>{
      const div=document.createElement('div');
      div.className='comentario';
      const ini = (c.usuario||'?').split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase();
      div.innerHTML = `
        <div class="avatar sm" title="${c.usuario||''}">${ini}</div>
        <div><strong>${c.usuario||'Usuario'}</strong><p>${c.texto||''}</p></div>
      `;
      comentarios.appendChild(div);
    });
  }

  // Navegación y borrador
  const goBakcToList = () => {
    if (typeof loadContent === 'function') loadContent('proyectos.html');
    else window.location.href = 'proyectos.html';
  };

  // Boton "Volver" 
  document.getElementById('btn-back')?.addEventListener('click', goBakcToList);

  // Boton "Descartar" (Elimina el proyecto con una confirmacion)
  document.getElementById('btn-descartar')?.addEventListener('click', async () => {
    const id = obtenerIdProyecto();
    if (!id) return;

    const ok = confirm(
      '¿Seguro que deseas eliminar este proyecto? \n' + 
      'Se eliminarán sus tareas y se desvincularán los documentos.'
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/proyectos/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || 'No se pudo eliminar el proyecto');
      }
      alert('Proyecto eliminado.');
      goBakcToList();
    } catch (error) {
      console.error(error);
      alert('Error: ' + error.message);
    }
  });

  setupComentario(id, data.comentarios || []);

  if (canEditProject) {
    enableMetaEditing(id, data);
  } else {
    document.getElementById('btn-edit-meta')?.remove();
  }
}
  
window.initDetalleProyecto = initDetalleProyecto;
