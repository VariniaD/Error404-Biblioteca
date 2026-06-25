jest.mock('../../../services/user.service', () => ({
    createUser: jest.fn(),
}));

jest.mock('../../../models', () => ({
    Usuario: {
        findOne: jest.fn(),
    },
    Rol: {},
}));

jest.mock('bcryptjs', () => ({
    compare: jest.fn(),
}));

jest.mock('jsonwebtoken', () => ({
    sign: jest.fn(),
}));

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Usuario } = require('../../../models');
const userService = require('../../../services/user.service');
const { login, register } = require('../../../controllers/auth.controller');

const createMockRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

describe('auth.controller unit tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('login', () => {
        test('retorna 400 si faltan correo o password', async () => {
            const req = { body: { correo: 'demo@mail.com' } };
            const res = createMockRes();

            await login(req, res);

            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({ error: 'Correo y password son requeridos' });
        });

        test('retorna 401 si el usuario no existe', async () => {
            const req = { body: { correo: 'noexiste@mail.com', password: '123456' } };
            const res = createMockRes();
            Usuario.findOne.mockResolvedValue(null);

            await login(req, res);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({ error: 'Credenciales inválidas' });
        });

        test('retorna 200 y token si las credenciales son válidas', async () => {
            const req = { body: { correo: 'ok@mail.com', password: '123456' } };
            const res = createMockRes();
            const update = jest.fn().mockResolvedValue(undefined);
            const usuarioMock = {
                id: 10,
                nombre: 'Ana',
                apellido: 'Perez',
                correo: 'ok@mail.com',
                matricula: 'ANA-PER-EST-2026-101010',
                rol_id: 3,
                max_prestamos: 3,
                password_hash: 'hash_db',
                rol: { nombre: 'estudiante' },
                update,
            };

            Usuario.findOne.mockResolvedValue(usuarioMock);
            bcrypt.compare.mockResolvedValue(true);
            jwt.sign.mockReturnValue('token-falso');

            //Act
            await login(req, res);
            //Assert
            expect(jwt.sign).toHaveBeenCalled();
            expect(update).toHaveBeenCalledWith({ token: 'token-falso' });
            expect(res.json).toHaveBeenCalledWith({
                token: 'token-falso',
                user: {
                    id: 10,
                    nombre: 'Ana',
                    apellido: 'Perez',
                    correo: 'ok@mail.com',
                    matricula: 'ANA-PER-EST-2026-101010',
                    rol_id: 3,
                    rol: 'estudiante',
                    max_prestamos: 3,
                },
            });
        });
    });

    describe('register', () => {
        test('retorna 400 si faltan campos requeridos', async () => {
            const req = { body: { nombre: 'Ana' } };
            const res = createMockRes();

            await register(req, res);

            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                error: 'nombre, apellido, correo y password son requeridos',
            });
        });

        test('delega en userService.createUser con rol_id=3 y max_prestamos=3 y responde 201', async () => {
            const req = {
                body: {
                    nombre: 'Ana',
                    apellido: 'Perez',
                    correo: 'ana@mail.com',
                    password: '123456',
                },
            };
            const res = createMockRes();
            const nuevoUsuario = { id: 1, nombre: 'Ana', correo: 'ana@mail.com' };
            userService.createUser.mockResolvedValue(nuevoUsuario);

            await register(req, res);

            expect(userService.createUser).toHaveBeenCalledWith({
                nombre: 'Ana',
                apellido: 'Perez',
                correo: 'ana@mail.com',
                password: '123456',
                rol_id: 3,
                max_prestamos: 3,
            });
            expect(res.status).toHaveBeenCalledWith(201);
            expect(res.json).toHaveBeenCalledWith(nuevoUsuario);
        });
    });
});