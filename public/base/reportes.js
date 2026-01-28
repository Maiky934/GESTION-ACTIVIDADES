function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function ensureHtml2pdf() {
  if (window.html2pdf) return true;
  try { await loadScript('/html2pdf/html2pdf.bundle.min.js'); } catch {}
  if (window.html2pdf) return true;
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'); } catch {}
  return !!window.html2pdf;
}

window.areaLabel = window.areaLabel || ((s) => s || '—');

function getSelectedAreas() {
  const sel = document.getElementById('areas-filter');
  return Array.from(sel?.selectedOptions || []).map(o => o.value);
}

const AREA_LABELS = {
  'contratos' : 'Contratos',
  'impi' : 'IMPI',
  'invea' : 'INVEA',
  'mon_normativo' : 'Monitoreo Normativo',
  'pro_civil' : 'Protección Civil',
  'profeco' : 'PROFECO',
  'repuve' : 'REPUVE',
  'semovi' : 'SEMOVI',
  'tic' : 'TIC',
  'vinc_pro_especiales' : 'Vinculación y Proyectos especiales',
  'conta_diversa' : 'Contabilidad diversa',
  'ges_tramites' : 'Gestion y Tramites'
};

window.areaLabel = function(slug) {
  if (!slug) return '—';
  const key = String(slug).toLowerCase();
  if (AREA_LABELS[key]) return AREA_LABELS[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

(() => {
    if (window.__PAGE_REPORTES__) return;
    window.__PAGE_REPORTES__ = true;

    const byId = (s) => document.getElementById(s);
    const norm = (s) => String(s ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    const fmtEstado = (raw) => {
      const k = String(raw ?? '')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
        .replace(/\s+/g,'_');

      const map = {
        en_proceso: 'En proceso',
        en_revision: 'En revisión',
        en_espera: 'En espera',
        pendiente: 'Pendiente',
        inicio: 'Inicio',
        finalizado: 'Completada',
        completada: 'Completada'
      };
      return map[k] || (raw || '—');
    };
    const fmtPrior  = (v) => ({ alta:'Alta', media:'Media', baja:'Baja' }[v] || v || '—');
    const fmtFecha  = (d) => (d || '').slice(0,10);
    const esc = (s='') => String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

    let _proyectos  = [];
    let _tareas     = [];

    function render() {
        const tbody = byId('tabla-reporte');
        if (!tbody) return;

        const q = norm(byId('buscar-reporte')?.value || '');
        

        // Agrupar tareas por proyecto
        const tareasByProyecto = new Map();
        _tareas.forEach(t => {
            const arr = tareasByProyecto.get(t.id_relacion) || [];
            arr.push(t);
            tareasByProyecto.set(t.id_relacion, arr);
        });

        // Filtrar por query 
        const proyectosFiltrados = _proyectos.filter(p => {
            if (!q) return true;
            const campos = [
                p.area_legal, p.nom_proyectos || p.nom_proyecto,
                fmtEstado((p.estado||'').toLowerCase()),
                fmtPrior((p.prioridad||'').toLowerCase())
            ].map(norm);
            if (campos.some(c => c.includes(q))) return true;

            const tareas = tareasByProyecto.get(p.id) || [];
            return tareas.some(t => 
                [t.nom_tarea, t.colaborador_asignado, fmtFecha(t.fe_termino_tareas)]
                    .map(norm).some(c => c.includes(q))
            );
        });

        // Agregar proyectos por área
        const areas = new Map();
        proyectosFiltrados.forEach(p => {
            const a = p.area_legal || '—';
            const arr = areas.get(a) || [];
            arr.push(p);
            areas.set(a, arr);
        });

        // Indice de áreas arriba de la tabla
        const nav = byId('areas-nav');
        if (nav) {
          if (areas.size === 0) {
            nav.innerHTML = '';
          } else {
            nav .innerHTML = `
              <p class="sub">Ir a área:</p>
              <div class="areas-nav-list">
                ${Array.from(areas.keys()).map(a => `
                    <button type="button" class="chip chip--area2" data-area="${esc(a)}">
                      ${esc(window.areaLabel(a))}
                    </button>
                  `).join('')}
              </div>
            `;

            // Al hacer clic en un área, hacer scroll a su bloque
            nav.querySelectorAll('[data-area]').forEach(btn => {
              btn.addEventListener('click', () => {
                const areaCode = btn.dataset.area;
                const row = tbody.querySelector(`tr.row-area[data-area="${areaCode}"]`);
                if (row) {
                  row.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              });
            });
          }
        }

        // Construir la tabla
        tbody.innerHTML = '';
        if (areas.size === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="color:#666">Sin resultados.</td></tr>`;
            return;
        }

        areas.forEach((proys, area) => {
            // Fila de área
            const trArea = document.createElement('tr');
            trArea.className = 'row-area';
            trArea.dataset.area = area;
            trArea.innerHTML = `<td colspan="8">Área: ${window.areaLabel(area)}</td>`;
            tbody.appendChild(trArea);

            proys.forEach(p => {
                const estado = (p.estado || '').toLowerCase();
                const prioridad = (p.prioridad || '').toLowerCase();

                // Fila de proyecto
                const trP = document.createElement('tr');
                trP.className = 'row-proyecto';
                trP.innerHTML = `
                    <td></td>
                    <td><a href="#" class="link-proyecto" data-id="${p.id}">${esc(p.nom_proyectos || p.nom_proyecto || '(Sin nombre)')}</a></td>
                    <td><span class="chip chip-estado chip--${estado}">${esc(fmtEstado(estado))}</span></td>
                    <td><span class="chip chip--prioridad chip--${prioridad}">${esc(fmtPrior(prioridad))}</span></td>
                    <td colspan="4" style="color:#666">Tareas del proyecto:</td>
                `;
                tbody.appendChild(trP);

                // Filas de tareas
                const tareas = (tareasByProyecto.get(p.id) || []).sort((a,b) => (a.fe_termino_tareas || '').localeCompare(b.fe_termino_tareas || ''));
                if (tareas.length === 0) {
                    const trV = document.createElement('tr');
                    trV.innerHTML = `<td></td><td></td><td></td><td></td><td style="color:#999">—</td><td></td><td></td><td></td>`;
                    tbody.appendChild(trV);
                } else {
                    tareas.forEach(t => {
                        const estTarea = fmtEstado(t.estatus_tarea);

                        const trT = document.createElement('tr');
                        trT.innerHTML = `
                            <td></td>
                            <td></td>
                            <td></td>
                            <td></td>
                            <td><a href="#" class="link-tarea" data-id="${t.id}">${esc(t.nom_tarea || '(Sin título)')}</a></td>
                            <td>${esc(fmtFecha(t.fe_termino_tareas)) || '—'}</td>
                            <td>${esc(t.colaborador_asignado || '—')}</td>
                            <td>
                              <span class="chip chip-estado chip--${(t.estatus_tarea || '').toLowerCase()}">
                                ${esc(estTarea)}
                              </span>
                            </td>
                        `;
                        tbody.appendChild(trT);
                    });
                }
            });
        });

        // Navegación
        tbody.querySelectorAll('.link-proyecto').forEach(a => {
            a.addEventListener('click', (e) => {
              e.preventDefault();
              const id = a.dataset.id;
              if (typeof loadContent === 'function') loadContent(`detalle_Proyecto.html?id=${id}`);
              else window.location.href = `detalle_Proyecto.html?id=${id}`;
            });
          });
          tbody.querySelectorAll('.link-tarea').forEach(a => {
            a.addEventListener('click', (e) => {
              e.preventDefault();
              const id = a.dataset.id;
              if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${id}`);
              else window.location.href = `detalle_Tarea.html?id=${id}`;
            });
          });
    }

    function buildReporteHTML(proyectos, tareas, opts = {}) {
      const selectedAreas = opts.selectedAreas || [];
      const style = `
      <style>
        /* Lienzo general del reporte */
        body {
          margin: 0;
          padding: 0;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Sage UI", sans-serif;
          background: #f3f4f6;
          color: #111827;
        }

        #reporte-root {
          width: 780px
          margin: 24pt auto 32pt;
          padding: 24pt 32pt 32pt;
          background: #ffffff;
          border-radius: 10pt;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.15);
          box-sizing: border-box;
        }

        /* Encabezado */
        .doc-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          border-bottom: 2px solid #e5e7eb;
          margin-bottom: 18pt;
          padding-bottom: 8pt;
        }

        .doc-header h2 {
          margin: 0;
          font-weight: 700;
          font-size: 18pt;
          letter-spacing: 0.02rem;
          color: #111827;
        }

        .doc-header .meta {
          font-size: 9pt;
          color: #6b7280;
          text-align: right;
        }

        .doc-header .meta div {
          margin-top: 2pt;
        }

        /* Bloques por área */
        .area-block {
          margin: 14pt 0 0;
          padding-top: 12pt;
          border-top: 1px solid #e5e7eb;
          page-break-inside: avoid;
          break-inside: avoid;
        }

        .area-title {
          margin: 0 0 6pt;
          font-weigth: 700;
          font-size: 13pt;
          color: #111827;
        }

        /* Proyectos */
        .proyecto {
          margin: 6pt 0 10pt 8pt;
          padding: 6pt 10pt 8pt;
          background: #f9fafb;
          border-radius: 6pt;
        }

        .proyecto-nombre {
          margin: 0 0 4pt;
          font-weight: 600;
          font-size: 11pt;
          color: #111827;
        }

        /* Tareas dentro de cada proyecto */
        .tareas-list {
          margin: 0;
          padding-left: 14pt;
          list-style-type: "• ";
        }

        .tareas-list li {
          margin: 1pt 0;
          font-size: 10pt;
          color: #374151;
        }

        .tareas-list span.nombre {
          font-weight: 500;
        }

        .tareas-list span.estado {
          font-weight: 600;
        }

        .tareas-list span.horas {
          font-weight: 600;
          color: #2563eb;
        }

        .sin-tareas {
          margin: 2pt 0 0;
          font-size: 9pt;
          color: #9ca3af;
          font-style: italic;
        }
      </style>
      `;

      const today = new Date().toISOString().slice(0,10);
      const header = `
      <div class="doc-header">
        <h2>Reporte de Proyectos y Tareas</h2>
        <div class="meta">
          <div>Fecha: ${today}</div>
          ${selectedAreas.length
            ? `<div>Áreas: ${selectedAreas.map(a => window.areaLabel(a)).join(', ')}</div>`
            : `<div>Áreas: Todas</div>`}
        </div>
      </div>`;

      // Agregar proyectos por área
      const areasMap = {};
      proyectos.forEach(p => {
        if (selectedAreas.length && !selectedAreas.includes(p.area_legal)) return;
        if (!areasMap[p.area_legal]) areasMap[p.area_legal] = [];
        areasMap[p.area_legal].push(p);
      });

      const body = Object.entries(areasMap).map(([area, proys]) => {
        const proyectosHTML = proys.map(p => {
          const tareasProyecto = tareas.filter(t => t.id_relacion === p.id);
          if (tareasProyecto.length === 0) {
            return `
              <div class="proyecto">
                <div class="proyecto-nombre">Proyecto: ${p.nom_proyectos || p.nom_proyecto}</div>
                <div class="sin-tareas">Sin tareas registradas</div>
              </div>`;
          }

          const tareasHTML = tareasProyecto.map(t => `
            <li>
              <span class="nombre">${t.nom_tarea}</span>
              — <span class="estado">${fmtEstado(t.estatus_tarea)}</span>
            </li>
          `).join('');

          return `
            <div class="proyecto">
              <div class="proyecto-nombre">Proyecto: ${p.nom_proyectos || p.nom_proyecto}</div>
              <ul class="tareas-list">${tareasHTML}</ul>
            </div>`;
          }).join('');
        
          return `
          <div class="area-block">
            <div class="area-title">Área: ${window.areaLabel(area)}</div>
            ${proyectosHTML}
          </div>`;
      }).join('');
      
      return `
        ${style}
        <div id="reporte-root">
          ${header}
          ${body || '<p>No hay información disponible.</p>'}
        </div>`;
    }

    async function generarPDF_Reporte(proyectos, tareas, opts = {}) {
      // asegurar html2pdf disponible
      if (!(await ensureHtml2pdf())) {
        alert('No se pudo cargar html2pdf (revisa /html2pdf o tu conexión).');
        return;
      }

      // pintar el overlay visible
      const host = document.getElementById('pdf-reporte-juridico');
      host.style.display = 'block';
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.background = '#fff';
      host.style.overflow = 'auto';
      host.style.zIndex = '9999';

      // áreas seleccionadas
      host.innerHTML = buildReporteHTML(proyectos, tareas, opts);

      // esperar un tick para cargar el layout
      await new Promise(r => setTimeout(r, 300));

      const root = document.getElementById('reporte-root');

      // exportar
      await html2pdf().from(root).set({
        filename: `Reporte_${new Date().toISOString().slice(0,10)}.pdf`,
        margin: 0,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' },
        pagebreak: { mode: ['css','legacy'] }   
      }).save();

      // limpiar overlay
      host.style.display = 'none';
      host.innerHTML = '';
    }

    async function initReportes() {
        const tbody = byId('tabla-reporte');
        if (!tbody) return;
    
        try {
          // Usa el endpoint que sí tienes en el server:
          // GET /api/reportes/tareas
          const r = await fetch('/api/reportes/tareas', { credentials: 'include' });
          if (!r.ok) throw new Error('/api/reportes/tareas');
          const rows = await r.json();

          // Mapear filas planas → {proyectos, tareas}
          const projMap = new Map();
          const tareas = [];
          rows.forEach(r => {
            if (!projMap.has(r.proyecto_id)) {
              projMap.set(r.proyecto_id, {
                id: r.proyecto_id,
                nom_proyectos: r.proyecto,
                area_legal: r.area || '—',
                estado: (r.estado || '').toLowerCase(),
                prioridad: (r.prioridad || '').toLowerCase(),
              });
            }
            if (r.tarea_id) {
              tareas.push({
                id: r.tarea_id,
                id_relacion: r.proyecto_id,
                nom_tarea: r.tarea,
                fe_termino_tareas: r.vencimiento,
                colaborador_asignado: r.responsable,
                horas_invertidas: r.horas,
                estatus_tarea: r.estatus
              });
            }
          });

          _proyectos = Array.from(projMap.values());
          _tareas    = tareas;

          const selAreaPdf = byId('area-pdf');
          if (selAreaPdf) {
            const setAreas = new Set(_proyectos.map(p => p.area_legal || ''));
            selAreaPdf.innerHTML = `<option value="">Reporte por área...</option>`
              + Array.from(setAreas).map(a => `
                  <option value="${a}">${window.areaLabel(a)}</option>
                `).join('');
          }
    
          render();
          byId('buscar-reporte')?.addEventListener('input', render);

          byId('btn-pdf')?.addEventListener('click', async () => {
            try {
              const selectedAreas = getSelectedAreas();
              await generarPDF_Reporte(_proyectos, _tareas, { selectedAreas });
            } catch (e) {
              console.error(e);
              alert('No se pudo generar el PDF.');
            }
          });

          byId('btn-pdf-area')?.addEventListener('click', async () => {
            const sel = byId('area-pdf');
            const area = sel?.value || '';
            if (!area) {
              alert('Selecciona un área para generar el reporte.');
              return;
            }

            try {
              await generarPDF_Reporte(_proyectos, _tareas, { selectedAreas: [area] });
            } catch (error) {
              console.error(error);
              alert('No se pudo generar el PDF del área seleccionada.');
            }
          })

        } catch (e) {
          console.error('Error al cargar reporte:', e);
          tbody.innerHTML = `<tr><td colspan="8" style="color:#d00">No se pudo generar el reporte.</td></tr>`;
        }
      }
    
      window.initReportes = initReportes;
})();
