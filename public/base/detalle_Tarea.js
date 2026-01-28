window.initDetalleTarea = initDetalleTarea;

// -------- Funciones ----------
function docHref(p = ''){ return '/uploads/' + String(p).split('/').map(encodeURIComponent).join('/'); }

function val(id){
    const el = document.getElementById(id);
    return (el && typeof el.value === 'string') ? el.value : '';
}

function getPageId() {
    if (window.__pageParams?.id) return window.__pageParams.id;
    const q1 = new URLSearchParams(location.search);
    let id = q1.get('id');
    if (id) return id;
    const sc = Array.from(document.scripts).find(s => s.src.includes('detalle_Tarea.js'));
    if (sc) return new URL(sc.src, location.origin).searchParams.get('id');
    return null;
}

function fmtf(v) {
    // Regresa la fecha como YYYY-MM-DD 
    if (!v) return '';
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const d = new Date(v);
    if (isNaN(d)) return '';
    const mm = String(d.getMonth()+1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

function setRangeLabel() {
    const slider = document.getElementById('avanceTarea');
    const label = document.getElementById('avanceLabel');
    if (slider && label) label.textContent = `Porcentaje de Avance (${slider.value}%)`;
}

function setTaskEditingEnabled(enabled) {
  const sel = (q) => document.querySelector(q);
  const all = [
    '#nom_tarea', '#fe_inicio_tareas', '#fe_termino_tareas',
    '#colaborador_asignado', '#estatus_tarea', '#horas_invertidas',
    '#avance_tarea', '#btn_actualizar_tarea'
  ];
  all.forEach(q => { const el = sel(q); if (el) el.disabled = !enabled; });
}

(function attachStatusGuard(){
  const estSel = document.getElementById('estatus_tarea');
  if (!estSel) return;
  let prev = estSel.value;

  estSel.addEventListener('change', () => {
    const val = String(estSel.value).toLowerCase();   
    if (val === 'completada') {
      const ok = confirm('¿Finalizar esta tarea? Ya no podrás editarla.');
      if (!ok) { estSel.value = prev; return; }
      setTaskEditingEnabled(false); // bloquea edición
    }
    prev = estSel.value;
  });
})();

// --------- Diferentes FETCHS ------------
async function fetchProyectos() {
    const r = await fetch('/api/proyectos', { credentials: 'include' });
    if (!r.ok) throw new Error('No se pudieron cargar proyectos');
    return r.json();
}

async function fetchTarea(id) {
    const r = await fetch(`/api/tareas/${id}`, {credentials: 'include'});
    if (!r.ok) throw new Error('No se pudo cargar la tarea');
    return r.json();
}

async function createTarea(payload) {
    const r = await fetch('/api/tareas', {
        method: 'POST',
        headers: { 'Content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
    });
    if (!r.ok) throw new Error((await r.json()).error || 'No se pudo crear la tarea');
    return r.json();
}

async function updateTarea(id, payload) {
    // Uso del PUT /api/tareas/:id
    const r = await fetch(`/api/tareas/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
    });
    let data = null;
    try { data = await r.json(); } catch  {}
    if (!r.ok) throw new Error((data && data.error) || `${r.status} ${r.statusText}`);
    return data || { ok: true };
}

window.tipoBadge = window.tipoBadge || ((mime = '') => {
    const t = mime.toLowerCase();
    if (t.includes('pdf')) return '<span class="chip chip--pdf">PDF</span>';
    if (t.includes('word') || t.includes('msword') || t.includes('officedocument.wordprocessingml.document'))
      return '<span class="chip chip--word">Word</span>';
    if (t.includes('excel') || t.includes('spreadsheet'))
      return '<span class="chip chip--excel">Excel</span>';
    return '<span class="chip chip--file">Archivo</span>';
  });

async function fetchDocsByTarea(id){
    const r = await fetch(`/api/documentos?tarea_id=${encodeURIComponent(id)}`, { credentials:'include' });
    return r.ok ? r.json() : [];
}

function renderDocsTarea(lista){
    const wrap = document.getElementById('docs-tarea');
    if (!wrap) return;

    if (!Array.isArray(lista) || !lista.length){
        wrap.innerHTML = `<p class="text-muted">No hay documentos adjuntos a esta tarea.</p>`;
        return;
    }

    wrap.innerHTML = `
    <div class="table-responsive">
      <table class="table">
        <thead>
          <tr><th>Nombre</th><th>Tipo</th><th>Fecha</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          ${lista.map(d => `
            <tr>
              <td>
                <a class="btn btn--link" href="${docHref(d.nombre_archivo||'')}" target="_blank" rel="noopener">
                  ${d.nombre_original || (d.nombre_archivo||'').split('/').pop()}
                </a>
              </td>
              <td>${tipoBadge(d.mime||'')}</td>
              <td>${
                fmtf(
                    d.fecha_carga_local
                    || d.fecha_carga_local
                    || d.fecha_carga_utc
                    || d.fecha_carga_iso
                )   || '—'
              }</td>s
              <td><a class="btn btn--link" href="${docHref(d.nombre_archivo||'')}" target="_blank" rel="noopener">Ver</a></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

// Funciones para añadir comentarios a las tareas
function esc(s=''){ 
    return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); 
}

function renderComentariosTarea(lista) {
    const cont = document.getElementById('lista-comentarios');
    if (!cont) return;
    cont.innerHTML = '';
    (lista || []).forEach(c => {
      const ini = (c.usuario || '?').split(' ').map(x => x[0]).join('').slice(0,2).toUpperCase();
      const el = document.createElement('div');
      el.className = 'comentario';
      el.innerHTML = `
        <div class="avatar sm" title="${esc(c.usuario||'')}">${esc(ini)}</div>
        <div>
          <strong>${esc(c.usuario||'Usuario')}</strong>
          <small style="color:#888; margin-left:8px;">${esc(c.fecha||'')}</small>
          <p>${esc(c.texto||'')}</p>
        </div>`;
      cont.appendChild(el);
    });
}
  
function setupComentariosTarea(tareaId, inicial=[]) {
    const lista = Array.isArray(inicial) ? [...inicial] : [];
    renderComentariosTarea(lista);
  
    const ta  = document.getElementById('nuevo-comentario-tarea');
    const btn = document.getElementById('btn-comentar-tarea');
    if (!ta || !btn) return;

    const enviar = async () => {
      const texto = (ta.value || '').trim();
      if (!texto) { ta.focus(); return; }
      btn.disabled = true;
      try {
        const res = await fetch(`/api/tareas/${tareaId}/comentarios`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ texto })
        });
        if (!res.ok) throw new Error('No se pudo guardar el comentario');
        const nuevo = await res.json(); // { id, usuario, texto, fecha }
        lista.push(nuevo);
        renderComentariosTarea(lista);
        ta.value = '';
        ta.focus();
      } catch (e) {
        alert('Error: ' + e.message);
        console.error(e);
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

// ------ init ------
async function initDetalleTarea() {
    const id = getPageId();
    if (!id) return;

    const tarea = await fetchTarea(id);

    const estSel = document.getElementById('estatus_tarea');
    if (estSel && String(estSel.value).toLowerCase() === 'completada') {
      setTaskEditingEnabled(false);
    }

    // Poblar proyectos
    const sel = document.getElementById('proyecto_id');
    const desired = tarea.id_relacion ?? tarea.proyecto_id ?? tarea.proyectoId ?? null;
    
    const value = desired == null ? '' : String(desired);
    sel.value = value;

    if (value && sel.value !== value) {
        const ghost = new Option(`Proyecto ${value}`, value, true, true);
        sel.add(ghost);
        sel.value = value;
    }

    let proyectos = [];
    try {
        proyectos = await fetchProyectos();
        sel.innerHTML = '<option value="">Seleccionar un proyecto</option>';
        proyectos.forEach(p => {
            const opt = document.createElement('option');
            opt.value = String(p.id);
            opt.textContent = p.nom_proyectos || p.nom_proyecto || `Proyecto ${p.id}`;
            sel.appendChild(opt);
        });
    } catch (error) {
        console.error('No se pudieron cargar proyectos', error);
        sel.innerHTML = '<option value="">(sin proyectos)</option>'
    }

    console.log('id_relacion:', desired, 'asigando:', sel.value, 
                'opciones:', Array.from(sel.options).map(o => o.value));

    // Cargar la tarea
    if (!tarea) {
        alert('No se encontró la tarea.');
        return;
    }

    // Poner los valores
    document.getElementById('proyecto_id').value        = tarea.id_relacion || '';
    document.getElementById('nom_tarea').value          = tarea.nom_tarea || '';
    document.getElementById('fe_inicio_tareas').value   = fmtf(tarea.fe_inicio_tareas);
    document.getElementById('fe_termino_tareas').value  = fmtf(tarea.fe_termino_tareas);
    document.getElementById('colaborador_asignado').value = tarea.colaborador_asignado || '';
    document.getElementById('estatus_tarea').value      = (tarea.estatus_tarea || 'en_proceso');
    document.getElementById('horas_invertidas').value   = tarea.horas_invertidas ?? 0;
    document.getElementById('avanceTarea').value        = tarea.avanceTarea ?? 0;
    setRangeLabel();

    // Slider label
    const slider = document.getElementById('avanceTarea');
    if (slider) slider.addEventListener('input', setRangeLabel);

    // Volver
    // document.getElementById('btn-volver').onclick = () => {
    //     if (typeof loadContent === 'function') loadContent('tareas.html');
    //     else history.back();
    // };

    // Guardar
    const form = document.getElementById('form-editar-tarea') || document.getElementById('form-nueva-tarea');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

        const payload = {
            id_relacion:        document.getElementById('proyecto_id').value || null,
            nom_tarea:          document.getElementById('nom_tarea').value.trim(),
            fe_inicio_tareas:   document.getElementById('fe_inicio_tareas').value,
            fe_termino_tareas:  document.getElementById('fe_termino_tareas').value,
            colaborador_asignado: document.getElementById('colaborador_asignado').value,
            estatus_tarea:      document.getElementById('estatus_tarea').value,
            horas_invertidas:   Number(document.getElementById('horas_invertidas').value || 0),
            avanceTarea:        Number(document.getElementById('avanceTarea').value || 0),
            comen_tareas: val('comen_tareas').trim()
        };

        try {
            await updateTarea(id, payload);
            alert('Tarea actualizada.');
            if (typeof loadContent === 'function') loadContent('tareas.html');
        } catch (error) {
            console.error(error);
            alert('No se pudo actualizar la tarea: ' + error.message);
        }
    });    
    }

    document.getElementById('btn_actualizar_tarea')
        ?.addEventListener('click', async (ev) => {
            ev.preventDefault();

            const payload = {
                id_relacion: document.getElementById('proyecto_id').value || null,
                nom_tarea: document.getElementById('nom_tarea').value.trim(),
                fe_inicio_tareas: document.getElementById('fe_inicio_tareas').value || null,
                fe_termino_tareas: document.getElementById('fe_termino_tareas').value || null,
                colaborador_asignado: document.getElementById('colaborador_asignado').value || null,
                estatus_tarea: document.getElementById('estatus_tarea').value || 'en_proceso',
                horas_invertidas: Number(document.getElementById('horas_invertidas').value || 0),
                avanceTarea: Number(document.getElementById('avanceTarea').value || 0),
                comen_tareas: (val('comen_tareas').trim() || null)
            };

            // Validación
            if (payload.nom_tarea.length < 2) {
                alert('El título de la tarea es obligatorio.'); return;
            }
            if (payload.horas_invertidas < 0) {
                alert('Las horas no pueden ser negativas.'); return;
            }
            if (payload.fe_inicio_tareas && payload.fe_termino_tareas &&
                payload.fe_inicio_tareas > payload.fe_termino_tareas) {
                    alert('La fecha de inicio no puede ser mayor que la de término.'); return;
            }

            const tareaId = getPageId(); 
            try {
                await updateTarea(tareaId, payload);
                alert('Tarea actualizada');
                // refresca la vista o vuleve al listado
                if (typeof loadContent === 'function') loadContent('tareas.html');
                else location.href = 'tareas.html';
            } catch (error) {
                console.error(error);
                alert('No se pudo actualizar la tarea: ' + error.message);
            }
        });

        try {
            const docs = await fetchDocsByTarea(id);
            renderDocsTarea(docs);
        } catch(e){ console.error('No se pudieron cargar documentos de la tarea', e); }

    setupComentariosTarea(id, (tarea && tarea.comentarios) || []);

}