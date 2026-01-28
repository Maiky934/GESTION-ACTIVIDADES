document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const usuario = document.getElementById('usuario').value.trim();
    const contraseña = document.getElementById('contraseña').value.trim();

    const showMsg = (title, text, icon = 'info') => {
        return Swal.fire({
            title,
            text,
            icon,
            confirmButtonText: 'Aceptar',
            confirmButtonColor: '#3085d6', // #30d646 #3085d6
            background: '#111827', //rgb(5, 83, 252) #111827 
            color: '#fff' // blanco
        });
    };

    if (!usuario || !contraseña) {
        await showMsg('Campos incompletos', 'Por favor, completa todos los campos.', 'warning');
        return;
    }

    try {
        const response = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario, contraseña }),
            credentials: 'include'
        });

        if (response.ok) {
            const data = await response.json();
            console.log('Respuesta login:', data);

            const normaliza = (s) => String(s || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/\s+/g, '');
            
            const uKey = normaliza(usuario);

            if (uKey.includes('josue')) {
                await showMsg('✨ Mensaje para Josue', 'Eres el mejor abogado del mundo 👨‍⚖️, nunca lo olvides.', 'success');
            } else if (uKey.includes('antonio')) {
                await showMsg('✨ Mensaje para Antonio', 'Antonio, tu trabajo es el más increíble, sigue así ⚖️.', 'success');
            } else if (uKey.includes('victor')) {
                await showMsg('✨ Mensaje para Víctor', 'Tu actitud decide qué altura alcanzarás. 👨‍💼', 'success');
            } else if (uKey.includes('nallely')) {
                await showMsg('✨ Mensaje para Nallely', 'No tengas miedo de fallar, ten miedo de no intentarlo. 🤞', 'success');
            } else {
                await showMsg('Inicio de sesión', 'Inicio de sesión exitoso', 'success');
            }

            // Después del mensaje, redirige
            window.location.href = data.redirect;

        } else if (response.status === 401) {
            await showMsg('Error', 'Credenciales incorrectas', 'error');
        } else {
            await showMsg('Error', 'Error interno del servidor', 'error');
        }
    } catch (error) {
        console.error('Error al intentar iniciar sesión:', error);
        await showMsg('Error de conexión', 'Error al conectar con el servidor', 'error');
    }
});