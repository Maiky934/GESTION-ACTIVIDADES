(() => {
  let _tareas = [];

const norm = (s) => String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

function renderTareas(tareas, tbody){
    tbody.innerHTML = '';
    if (!Array.isArray(tareas) || tareas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="color:#666">No hay tareas.</td></tr>`;
        return;
    }

    tareas.forEach(t => {
        const id            = t.id;
        const nombre        = t.nom_tarea || '(Sin nombre)';
        const proyecto      = t.nom_proyectos || t.nom_proyecto || t.proyecto || (t.id_relacion ? `#${t.id_relacion}` : '─');
        const estatus       = (t.estatus_tarea || '').toLowerCase();
        const vencimiento   = formatoFecha(t.fe_termino_tareas);
        const horas         = fmt(t.horas_invertidas);

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><a href="#" class="link-tarea" data-id="${id}">${nombre}</a></td>
            <td>${proyecto}</td>
            <td><span class="chip chip-estado chip--${estatus}">${fmtEstatus(estatus)}</span></td>
            <td>${vencimiento}</td>
            <td>${horas}</td>
            <td>
              <button class="btn btn--danger" data-id="${id}" title="Eliminar tarea">Eliminar</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.link-tarea').forEach(a => {
        a.addEventListener('click', e => {
            e.preventDefault();
            const id = a.dataset.id;
            if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${id}`);
            else location.href = `detalle_Tarea.html?id=${id}`;
        });
    });
    tbody.querySelectorAll('button[data-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const ok = confirm(
          '¿Eliminar esta tarea?\n\nEsta accion es permanente y no se podrá recuperar la información.'
        );
        if (!ok) return;

        try {
          const res = await fetch(`/api/tareas/${id}`, {
            method: 'DELETE',
            credentials: 'include'
          });
          if (!res.ok) throw new Error('No se pudo eliminar la tarea.');

          // Actualiza la lista local y vuelve a renderizar
          _tareas = _tareas.filter(t => String(t.id) !== String(id));
          renderTareas(_tareas, tbody);
          alert('Tarea eliminada correctamente.');
        } catch (error) {
          console.error(err);
          alert('Ocurrió un error al eliminar. Intenta de nuevo.');
        }
      });
    });
}

function fmt(v){ return v ?? '─'; }
function fmtEstatus(v) {
    const map = { en_proceso: 'En proceso', en_revision: 'En revisión', completada: 'Completada', pendiente: 'Pendiente' }
    return map[v] || v || '─';
}

function formatoFecha(v){
    if (!v) return '─';

    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
        const [_, yy, mm, dd] = m;
        // Formato con Date local para eviatr el desface
        const d = new Date(Number(yy), Number(mm) -1, Number(dd));
        const dd2 = String(d.getDate()).padStart(2, '0');
        const mm2 = String(d.getMonth() + 1).padStart(2, '0');
        const yy2 = d.getFullYear();
        return `${dd2}/${mm2}/${yy2}`;
    }

    const d = new Date(v);
    if (isNaN(d)) return v;
    const dd2 = String(d.getDate()).padStart(2, '0');
    const mm2 = String(d.getMonth() + 1).padStart(2, '0');
    const yy2 = d.getFullYear();
    return `${dd2}/${mm2}/${yy2}`;
}

async function initTareas() {
    const tbody = document.getElementById('tabla-tareas-listado');
    if (!tbody) return;

    try {
        const res = await fetch('/api/tareas', { credentials: 'include' });
        if (!res.ok) throw new Error('Fallo /api/tareas');

        _tareas = await res.json();
        renderTareas(_tareas, tbody);

        if (!Array.isArray(_tareas) || _tareas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="color:#666">No hay tareas aún.</td></tr>`;
            return;
        }

        const input = document.getElementById('buscar-tarea');
    if (input) {
      input.addEventListener('input', () => {
        const q = norm(input.value);
        if (!q) { renderTareas(_tareas, tbody); return; }

        const filtradas = _tareas.filter(t => {
          const nombre   = norm(t.nom_tarea);
          const proyecto = norm(t.nom_proyectos || t.nom_proyecto || t.proyecto || '');
          const estatus  = norm(fmtEstatus((t.estatus_tarea || '').toLowerCase()));
          const fecha    = norm(formatoFecha(t.fe_termino_tareas)); // permite buscar por “28/08/2025”
          return nombre.includes(q) || proyecto.includes(q) || estatus.includes(q) || fecha.includes(q);
        });

        renderTareas(filtradas, tbody);
      });
      // limpiar con Esc
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { input.value = ''; renderTareas(_tareas, tbody); }
      });
    }
  } catch (error) {
    console.error('Error al cargar tareas:', error);
    tbody.innerHTML = `<tr><td colspan="5" style="color:#d00">No se pudieron cargar las tareas.</td></tr>`;
  }
}  

window.initTareas = initTareas;
})();


