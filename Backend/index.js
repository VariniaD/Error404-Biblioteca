require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const bcrypt = require('bcryptjs');
const { Usuario, Rol } = require('./models');

const seedAdmin = async () => {
  try {
    const rolAdmin = await Rol.findOne({ where: { nombre: 'administrador' } });
    if (!rolAdmin) return console.log('Rol administrador no encontrado en la BD');

    const existe = await Usuario.findOne({ where: { correo: process.env.ADMIN_EMAIL || 'admin@biblioteca.com' } });
    if (existe) return console.log('Admin ya existe, omitiendo creación');

    await Usuario.create({
      nombre: 'Admin',
      apellido: 'Sistema',
      correo: process.env.ADMIN_EMAIL || 'admin@biblioteca.com',
      password_hash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', 10),
      rol_id: rolAdmin.id,
      max_prestamos: 0,
    });

    console.log('Usuario admin creado correctamente');
  } catch (error) {
    console.error('Error al crear admin:', error.message);
  }
};
const PORT = process.env.PORT;
sequelize.authenticate()
  .then(async () => {
    console.log('Conectado a MySQL');
    await seedAdmin();
    app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
  })
  .catch(err => console.error('Error de conexión:', err));
