document.addEventListener('DOMContentLoaded', async () => {
  // Verificar autenticación y rol
  try {
      const response = await fetch('/verify-token', { credentials: 'include' }); 
      if (!response.ok) throw new Error('No autorizado');
      const data = await response.json();
      
  } catch (error) {
      alert('No autorizado. Por favor, inicia sesión.');
      window.location.href = '/index.html';
      return;
  }
});

(() => {
  if (window.__PAGE_PROYECTOS__) return;
  window.__PAGE_PROYECTOS__ = true;

  let _proyectos = [];

  const norm = (s) => String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const formatoEstado = (v) => ({ en_proceso:'En proceso', en_espera:'En espera', completada:'Finalizado' }[v] || v || '—');
  const formatoPrioridad = (v) => ({ alta:'Alta', media:'Media', baja:'Baja' }[v] || v || '—');
  const _PRIO_IDX = { alta: 0, media: 1, baja: 2 };
  const prioIdx = (p) => _PRIO_IDX[(p.prioridad || '').toLowerCase()] ?? 99;

  function renderProyectos(lista, tbody) {
    tbody.innerHTML = '';
    if (!Array.isArray(lista) || !lista.length) {
      tbody.innerHTML = `<tr><td colspan="4" style="color:#666">No hay proyectos.</td></tr>`;
      return;
    }
    lista.forEach(p => {
      const id        = p.id;
      const nombre    = p.nom_proyectos || p.nom_proyecto || '(Sin nombre)';
      const area      = p.area_legal || '—';
      const areaBonita = window.areaLabel ? window.areaLabel(area) : area;
      const estado    = (p.estado || '').toLowerCase();
      const prioridad = (p.prioridad || '').toLowerCase();

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><a href="#" class="link-proyecto" data-id="${id}">${nombre}</a></td>
        
        <td>${areaBonita}</td>
        <td><span class="chip chip-estado chip--${estado}">${formatoEstado(estado)}</span></td>
        <td><span class="chip chip--prioridad chip--${prioridad}">${formatoPrioridad(prioridad)}</span></td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.link-proyecto').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const id = a.dataset.id;
        if (typeof loadContent === 'function') loadContent(`detalle_Proyecto.html?id=${id}`);
        else window.location.href = `detalle_Proyecto.html?id=${id}`;
      });
    });
  }

  async function initProyectos() {
    const tbody = document.getElementById('tabla-proyectos-listado');
    if (!tbody) return;
  
    try {
      const res = await fetch('/api/proyectos', { credentials: 'include' });
      if (!res.ok) throw new Error('Fallo /api/proyectos');
      _proyectos = await res.json();
  
      // base sin finalizados + orden por prioridad
      const base    = (_proyectos || []).filter(p => (p.estado || '').toLowerCase() !== 'finalizado');
      const ordered = base.sort((a, b) => prioIdx(a) - prioIdx(b));
      renderProyectos(ordered, tbody);

      const input = document.getElementById('buscar-proyecto');
      if (input) {
        input.addEventListener('input', () => {
          const q = norm(input.value);
          const base = (_proyectos || []).filter(p => (p.estado || '').toLowerCase() !== 'finalizado');
          if (!q) {
            renderProyectos(base.sort((a, b) => prioIdx(a) - prioIdx(b)), tbody);
            return;
          }

          const filtrados = base
            .filter(p => {
              const nombre    = norm(p.nom_proyectos || p.nom_proyecto);
              const area      = norm(window.areaLabel ? window.areaLabel(p.area_legal) : p.area_legal);
              const estado    = norm(formatoEstado((p.estado || '').toLowerCase()));
              const prioridad = norm(formatoPrioridad((p.prioridad || '').toLowerCase()));
              return nombre.includes(q) || area.includes(q) || estado.includes(q) || prioridad.includes(q);
            })
            .sort((a, b) => prioIdx(a) - prioIdx(b));
  
          renderProyectos(filtrados, tbody);
        });
  
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            input.value = '';
            const base    = (_proyectos || []).filter(p => (p.estado || '').toLowerCase() !== 'finalizado');
            const ordered = base.sort((a, b) => prioIdx(a) - prioIdx(b));
            renderProyectos(ordered, tbody);
          }
        });
      } // <-- Cierre del if (input)
    } catch (err) {
      console.error('Error al cargar proyectos:', err);
      tbody.innerHTML = `<tr><td colspan="4" style="color:#d00">No se pudieron cargar los proyectos.</td></tr>`;
    }
  }
  window.initProyectos = initProyectos;
})();