require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/uploads', express.static('Media/uploads'));

app.use('/api/libros', require('./routes/Libro.route'));
app.use('/api/catalogo', require('./routes/Catalogo.route'));
app.use('/api/ejemplares', require('./routes/Ejemplar.route'));
app.use('/api/auth', require('./routes/auth.route'));
app.use('/api/users', require('./routes/user.route'));
app.use('/api/loans', require('./routes/loan.route'));
app.use('/api/reservations', require('./routes/reservation.route'));
app.use('/api/admin', require('./routes/admin.route'));

module.exports = app;
