const bcrypt = require('bcryptjs');

const password = '097/109*'; // Cambia esto por la contraseña que deseas cifrar
bcrypt.hash(password, 10, (err, hashedPassword) => {
    if (err) {
        console.error('Error hashing password:', err);
    } else {
        console.log('Hashed password:', hashedPassword);
    }
});
