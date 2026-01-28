(async function () {

    const $selProy  = document.getElementById('sel_proyecto');
    const $selTarea = document.getElementById('sel_tarea');
    const $selArea  = document.getElementById('area_txt');
    const $hidProy  = document.getElementById('proyecto_id');
    const $hidTarea = document.getElementById('tarea_id');
    const $form     = document.getElementById('form-doc');

    // Ayudas
    const setAreaByText = (txt) => {
        if (!$selArea) return;
        const wanted = (txt || '').toLowerCase().trim();
        if (!wanted) return;
        const found = [...$selArea.options].find(o => o.value.toLowerCase() === wanted);
        if (found) $selArea.value = found.value;
    };

    const resetTareas = (placeholderText = 'Seleccionar tarea', disabled = true) => {
        if (!$selTarea) return;
        $selTarea.innerHTML = `<option value="">${placeholderText}</option>`;
        $selTarea.disabled = !!disabled;
        if ($hidTarea) $hidTarea.value = '';
    };

    const file = document.getElementById('archivo').files[0];
    const MAX_MB = 10;
    if (file && file.size > MAX_MB * 1024 * 1024) {
        alert(`El archivo supera ${MAX_MB} MB.`);
        return;
    }

    // Cargar proyectos
    try {
        const r = await fetch('/api/proyectos', { credentials: 'include' });
        const proyectos = r.ok ? await r.json() : [];
        proyectos.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = p.nom_proyecto || p.nom_proyectos || `Proyecto ${p.id}`;
            opt.dataset.area = (p.area_legal || '').trim();
            $selProy.appendChild(opt);
        });
    } catch (error) {
        console.error('No se pudieron cargar proyectos', error);
    }

    // Cargar tareas de un proyecto (No toca el select de área)
    async function cargarTareasDeProyecto(idProyecto) {
        resetTareas('Seleccionar tarea', true);

        if (!idProyecto) return;

        try {
            const r = await fetch(`/api/tareas?proyecto_id=${encodeURIComponent(idProyecto)}`, {
                credentials: 'include'
            });
            const tareas = r.ok ? await r.json() : [];

            if (Array.isArray(tareas) && tareas.length) {
                // rellenar solo el select de tareas
                $selTarea.innerHTML = '<option value="">Seleccionar tarea</option>';
                tareas.forEach(t => {
                    const opt = document.createElement('option');
                    opt.value = t.id;
                    opt.textContent = t.nom_tarea || `Tarea ${t.id}`;
                    $selTarea.appendChild(opt);
                });
                $selTarea.disabled = false;
            } else {
                resetTareas('No hay tareas en este proyecto', true);
            }
        } catch (error) {
            console.error('No se pudieron cargar tareas', error);
            resetTareas('Error al cargar tareas', true);
        }
    }

    // Cambio de proyecto: set hidden, autoselecciona área, carga tareas
    $selProy.onchange = async () => {
        const idProyecto = $selProy.value || '';
        if ($hidProy) $hidProy.value = idProyecto;

        // Autoselección de área a partir del option del proyecto
        const area = $selProy.selectedOptions[0]?.dataset?.area || '';
        setAreaByText(area);

        await cargarTareasDeProyecto(idProyecto);
    };

    // Cambio de tarea: set hidden
    $selTarea.onchange = () => { if ($hidTarea) $hidTarea.value = $selTarea.value || ''; };

    // Submit
    $form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = new FormData($form);
        if (!fd.get('proyecto_id')) return alert('Selecciona un proyecto');
        if (!fd.get('tarea_id')) return alert('Selecciona una tarea');

        try {
            const res = await fetch('/api/documentos', { method: 'POST', body: fd, credentials: 'include' });
            if (!res.ok) throw new Error('Error guardando documento');

            // Opción: regresar al detalle de la tarea recién seleccionada
            const tareaId = fd.get('tarea_id');
            if (tareaId) {
                if (typeof loadContent === 'function') loadContent(`detalle_Tarea.html?id=${tareaId}`);
                else location.href = `detalle_Tarea.html?id=${tareaId}`;
                return;
            }
            // fallback: ir al listado
            if (typeof loadContent === 'function') loadContent('documentos.html');
            else location.href = 'documentos.html';
        } catch (error) {
            alert('No se pudo guardar el documento');
            console.error(error);
        }
    });
})();