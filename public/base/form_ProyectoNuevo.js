(() => {
  console.log("form_ProyectoNuevo.js cargado correctamente");

  // Si el HTML aún no está en el DOM, no hacemos nada
  const $formNuevo = document.getElementById('form-nuevo-proyecto');
  if (!$formNuevo) {
    console.warn('Formulario no encontrado ');
    return;
  }

  // Evita doble-enganche si el script se inyecta dos veces
  if ($formNuevo.dataset.bound === '1') return;
  $formNuevo.dataset.bound = '1';

  // Llenar los nombres de los integrantes dinámicamnete
  (async function cargarUsuariosEquipo() {
    const $equipo = document.getElementById('nom_equipo');
    if (!$equipo) return;
    $equipo.innerHTML = '<option value="" disabled>Cargando...</option>';

    try {
      const res = await fetch('/api/usuarios', { credentials: 'include' });
      const lista = await res.json();
      
      const activos = (Array.isArray(lista) ? lista : [])
        .filter(u => (u.estado || '').toLowerCase() === 'activo')
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

      $equipo.innerHTML = '';

      if (!activos.length) {
        $equipo.innerHTML = '<option value="" disabled>No hay usuarios activos</option>';
        return;
      }

      for (const u of activos) {
        const opt = document.createElement('option');
        opt.value = u.usuario;
        opt.textContent = u.nombre || u.usuario;
        $equipo.appendChild(opt);
      }
    } catch (e) {
      console.error('Error cargando usuarios:', e);
      $equipo.innerHTML = '<option value="" disabled>Error al cargar usuarios</option>' 
    }
  })();

  $formNuevo.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nom_proyectos   = document.getElementById('nom_proyectos').value.trim();
    const desc_proyecto   = document.getElementById('desc_proyecto').value.trim();
    const fecha_inicio    = document.getElementById('fecha_inicio').value.trim();
    const fecha_termino   = document.getElementById('fecha_termino').value.trim();
    const area_legal      = document.getElementById('area-legal').value.trim();

    const $equipo = document.getElementById('nom_equipo');
    const nom_equipo = Array.from($equipo.selectedOptions).map(o => o.value);

    if (!nom_proyectos) {
      alert('El nombre del proyecto es obligatorio.');
      return;
    }

    if (nom_equipo.length === 0) {
      if (!confirm('No selecconaste integrantes. ¿Continuar sin equipo?')) return;
    }
    
    const prioridad     = document.getElementById('prioridad').value.trim();
    const estado        = document.getElementById('estado').value.trim();

    try {
      const respuesta = await fetch('/api/proyectos', {
        method: 'POST',
        headers: { 'Content-Type' : 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          nom_proyectos, desc_proyecto, fecha_inicio, fecha_termino,
          area_legal, nom_equipo, prioridad, estado
        })
      });

      // Intenta parsear JSON; si el server devolviera HTNL por error, evita crash
      let data = null;
      try { data = await respuesta.json(); } catch {}

      if (respuesta.status === 400) {
        alert((data && data.error) || 'Ya existe un proyecto con ese nombre.');
        return;
      }

      if (!respuesta.ok || (data && data.success === false)) {
        throw new Error((data && data.error) || 'Error al guardar el proyecto');
      }

      alert('Proyecto creado correctamente');
      if (typeof loadContent === 'function') loadContent('proyectos.html');
      else window.location.href = 'proyectos.html';

    } catch (error) {
      alert('Error: ' + error.message);
      console.error(error);
    }
  }, { once: true });
})();