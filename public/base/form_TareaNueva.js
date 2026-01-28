console.log("form_TareaNueva.js cargado correctamente");

// Verificar autenticacion y rol
    // try {
    //     const response = await fetch('/verify-token', { credentials: 'include' });
    //     if (!response.ok) throw new Error('No auorizado');
    //     const data = await response.json();
    //     if (data.user.rol !== '' && data.user.rol !== 'admin') throw new Error('No tienes permiso ');
    // } catch (error) {
    //     alert('No autorizado. Por favor, inicia sesión');
    //     window.location.href = '/index.html'
    //     return;
    // }

/* ============= Cargar los nombres de los usuarios =============== */
async function cargarColaboradores() {
  const sel = document.getElementById('colaborador_asignado');
  if (!sel) return;

  sel.innerHTML = '<option value="">Cargando colaboradores....</option>';

  try {
    const res = await fetch('/api/usuarios', { credentials: 'include' });
    const lista = await res.json();

    const activos = (Array.isArray(lista) ? lista : [])
      .filter(u => (u.estado || '').toLowerCase() === 'activo')
      .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

    if (!activos.length) {
      sel.innerHTML = '<option value="">No hay usuarios activos</option>';
      return;
    }

    sel.innerHTML = '<option value="">Seleccionar un colaborador</option>';
    for (const u of activos) {
      const opt = document.createElement('option');
      opt.value = u.usuario;
      opt.textContent = u.nombre || u.usuario;
      sel.appendChild(opt);
    }
  } catch (e) {
    console.error(e);
    sel.innerHTML = '<option value="">Error al cargar colaboradores</option>';
  }
}


async function initFormNuevaTarea() {
    const selProyecto = document.getElementById('proyecto_id');
    
    await cargarColaboradores();

    if (selProyecto) {
        try {
            const res = await fetch('/api/proyectos', { credentials: 'include' });
            if (!res.ok) throw new Error('No se pudieron cargar los proyectos');
            const proyectos = await res.json();

            selProyecto.innerHTML = '<option value="">Seleccionar un proyecto</option>';

            proyectos.forEach(p => {
              const pid = p.id ?? p.id_proyecto ?? p.proyecto_id ?? p.id_proyectos ?? p.ID;
              const nombre = p.nom_proyectos || p.nom_proyecto || p.nombre || `Proyecto ${pid}`;
            
              const opt = document.createElement('option');
              opt.value = String(pid);
              opt.textContent = nombre;
              opt.dataset.name = String(nombre).trim().toLowerCase();
              selProyecto.appendChild(opt);
            });

            console.log('[form] __pageParams:', window.__pageParams);
            console.log('[form] opciones:', Array.from(selProyecto.options).map(o => ({
              v: o.value,
              name: o.textContent.trim()
            })));

            // Preseleccionar si venimos desde el detalle del proyecto
            const from = window.__pageParams || {};
            const fromId = from.id ?? from.idProyecto ?? null;
            /* */
            let foundByContext = false;

            // Intentar por ID 
            if (fromId) {
              const byId = Array.from(selProyecto.options).find(o => String(o.value) === String(fromId));
              if (byId) {
                selProyecto.value = String(fromId);
                foundByContext = true;
              }
            }

            // Si no por nombre
            if (!foundByContext && from.nombreProyecto) {
              const wantedName = String(from.nombreProyecto).trim().toLowerCase();
              const byName = Array.from(selProyecto.options).find(o => (o.dataset.name || '') === wantedName);
              if (byName) {
                selProyecto.value = byName.value;
                foundByContext = true;
              }
            }

            // Respaldo
            if (!foundByContext) {
              try {
                const ssId = sessionStorage.getItem('newTaskProjectId') || '';
                const ssName = (sessionStorage.getItem('newTaskProjectName') || '').trim().toLowerCase();

                if (ssId) {
                  const byId2 = Array.from(selProyecto.options).find(o => String(o.value) === String(ssId));
                  if (byId2) {
                    selProyecto.value = String(ssId);
                    foundByContext = true;
                  }
                }
                if (!foundByContext && ssName) {
                  const byName2 = Array.from(selProyecto.options).find(o => (o.dataset.name || '') === ssName);
                  if (byName2) {
                    selProyecto.value = byName2.value;
                    foundByContext = true;
                  }
                }
              } catch {}
            }

            // Si se logro preseleccionar, bloquea y limpia 
            if (foundByContext) {
              selProyecto.disabled = true;
              try { delete window.__pageParams?.id; } catch {}
              try { delete window.__pageParams?.nombreProyecto; } catch {}
              try {
                sessionStorage.removeItem('newTaskProjectId');
                sessionStorage.removeItem('newTaskProjectName')
              } catch {}
            }
            /* */
        } catch (error) {
          console.error(error);
          selProyecto.innerHTML = '<option value="">(sin proyectos)</option>';
        }
    } 


    const slider = document.getElementById('avanceTarea');
    const label = document.getElementById('avanceLabel');
    if (slider && label) {
        const update = () => label.textContent = `Porcentaje de Avance (${slider.value}%)`;
        slider.addEventListener('input', update);
        update();
    }


    const form = document.getElementById('form-nueva-tarea')
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const proyecto_id = document.getElementById('proyecto_id').value;
        const nom_tarea = document.getElementById('nom_tarea').value.trim();
        const fe_inicio_tareas = document.getElementById('fe_inicio_tareas').value;
        const fe_termino_tareas = document.getElementById('fe_termino_tareas').value;
        const colaborador_asignado = document.getElementById('colaborador_asignado').value;
        const estatus = (document.getElementById('estatus_tarea')?.value || '').toLowerCase();
        const horas_invertidas = document.getElementById('horas_invertidas').value;
        const avanceTarea = document.getElementById('avanceTarea').value;
        const comen_tareas = document.getElementById('comen_tareas').value.trim();

        if (!proyecto_id || !nom_tarea) {
            alert('Proyecto y nombre de la tarea son obligatorios.');
            return;
        }

        console.log({
          id_relacion: Number(proyecto_id),
          proyecto_id,
          nom_tarea,
          fe_inicio_tareas,
          fe_termino_tareas,
          colaborador_asignado,
          estatus_tarea: estatus,
          horas_invertidas: Number(horas_invertidas || 0),
          avanceTarea: Number(avanceTarea || 0),
          comen_tareas
        });

        try {
            const resp = await fetch('/api/tareas', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                id_relacion: Number(proyecto_id),    // ¡importante para el índice único!
                proyecto_id,                         // (por compatibilidad con tu API)
                nom_tarea,
                fe_inicio_tareas,
                fe_termino_tareas,
                colaborador_asignado,
                estatus_tarea: estatus,
                horas_invertidas: Number(horas_invertidas || 0),
                avanceTarea: Number(avanceTarea || 0),
                comen_tareas
              })
            });

            // Intenta parsear JSON, pero no truena si viene HTML
            let data = null, text = null;
            try { text = await resp.text(); data = JSON.parse(text); } catch {}

            if (resp.status === 409) {
              alert((data && data.error) || 'Ya existe una tarea con ese nombre en este proyecto.');
              return;
            }
            if (!resp.ok) {
              throw new Error((data && data.error) || (`Error ${resp.status}`));
            }

            alert('Tarea creada correctamente');
            if (typeof loadContent === 'function') loadContent('tareas.html');
            else window.location.href = 'tareas.html';

          } catch (error) {
            console.error(error);
            alert('Error: ' + error.message);
          }
    });
}

window.initFormNuevaTarea = initFormNuevaTarea;
