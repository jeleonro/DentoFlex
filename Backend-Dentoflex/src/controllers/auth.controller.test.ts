import { Request, Response } from 'express';
import { register, registerDentista, forgotPassword, login, logout, refreshToken } from './auth.controller';
import { supabase, supabaseAdmin } from '../supabase/client';

// Reemplazamos el cliente real de Supabase por funciones falsas
jest.mock('../supabase/client', () => ({
  supabase: {
    auth: {
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      refreshSession: jest.fn(),
      resetPasswordForEmail: jest.fn(),
    },
  },
  supabaseAdmin: {
    from: jest.fn(),
    auth: { admin: { createUser: jest.fn(), deleteUser: jest.fn() } },
  },
}));

const sb = supabase as any;
const admin = supabaseAdmin as any;

// ---------- Helpers ----------
function mockReq(body: any = {}): Request {
  return { body } as Request;
}

function mockRes(): Response {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

const bodyRegistro = {
  email: 'ana@test.com',
  password: '123456',
  nombres: 'Ana',
  apellidos: 'Pérez',
  fecha_nacimiento: '2000-01-01',
  tipo_documento: 'DNI',
  numero_documento: '12345678',
  genero: 'F',
  telefono: '999999999',
};

// Simula from('dentistas').select().eq().single() y from('dentista_usuarios').insert()
function configurarTablasDentista(dentistaResult: any, linkError: any = null) {
  admin.from.mockImplementation((tabla: string) => {
    if (tabla === 'dentistas') {
      return {
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue(dentistaResult),
          }),
        }),
      };
    }
    return { insert: jest.fn().mockResolvedValue({ error: linkError }) };
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  process.env.FRONTEND_URL = 'http://localhost:4200';
});

// ---------- register ----------
describe('register', () => {
  it('registra un paciente y responde 201', async () => {
    sb.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1', email: 'ana@test.com' } },
      error: null,
    });
    const insert = jest.fn().mockResolvedValue({ error: null });
    admin.from.mockReturnValue({ insert });

    const res = mockRes();
    await register(mockReq(bodyRegistro), res);

    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', rol: 'paciente' }));
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('responde 400 si Supabase Auth devuelve error', async () => {
    sb.auth.signUp.mockResolvedValue({ data: {}, error: { message: 'Email ya registrado' } });

    const res = mockRes();
    await register(mockReq(bodyRegistro), res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Email ya registrado' });
  });

  it('responde 500 si no se creó el usuario', async () => {
    sb.auth.signUp.mockResolvedValue({ data: { user: null }, error: null });

    const res = mockRes();
    await register(mockReq(bodyRegistro), res);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('elimina el usuario de Auth si falla guardar el perfil (rollback)', async () => {
    sb.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1', email: 'ana@test.com' } },
      error: null,
    });
    admin.from.mockReturnValue({ insert: jest.fn().mockResolvedValue({ error: { message: 'fallo' } }) });

    const res = mockRes();
    await register(mockReq(bodyRegistro), res);

    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith('u1');
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

// ---------- registerDentista ----------
describe('registerDentista', () => {
  const body = { email: 'dr@test.com', password: '123456', dentista_id: 'd1' };

  it('responde 404 si el dentista no existe', async () => {
    configurarTablasDentista({ data: null, error: { message: 'no encontrado' } });

    const res = mockRes();
    await registerDentista(mockReq(body), res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Dentista no encontrado' });
  });

  it('responde 400 si createUser devuelve error', async () => {
    configurarTablasDentista({ data: { id: 'd1', nombres: 'Luis' }, error: null });
    admin.auth.admin.createUser.mockResolvedValue({ data: {}, error: { message: 'Email inválido' } });

    const res = mockRes();
    await registerDentista(mockReq(body), res);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('crea el usuario dentista y responde 201', async () => {
    configurarTablasDentista({ data: { id: 'd1', nombres: 'Luis' }, error: null });
    admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'u2' } }, error: null });

    const res = mockRes();
    await registerDentista(mockReq(body), res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Usuario dentista creado para Luis' })
    );
  });

  it('hace rollback si falla vincular el dentista', async () => {
    configurarTablasDentista({ data: { id: 'd1', nombres: 'Luis' }, error: null }, { message: 'fallo' });
    admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'u2' } }, error: null });

    const res = mockRes();
    await registerDentista(mockReq(body), res);

    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith('u2');
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

// ---------- forgotPassword ----------
describe('forgotPassword', () => {
  it('envía el enlace de recuperación', async () => {
    sb.auth.resetPasswordForEmail.mockResolvedValue({ error: null });

    const res = mockRes();
    await forgotPassword(mockReq({ email: 'ana@test.com' }), res);

    expect(sb.auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@test.com', {
      redirectTo: 'http://localhost:4200/reset-password',
    });
    expect(res.json).toHaveBeenCalledWith({ message: 'Se envió el enlace de recuperación al correo.' });
  });

  it('responde 400 si Supabase devuelve error', async () => {
    sb.auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'Error al enviar' } });

    const res = mockRes();
    await forgotPassword(mockReq({ email: 'ana@test.com' }), res);

    expect(res.status).toHaveBeenCalledWith(400);
  });
});

// ---------- login ----------
describe('login', () => {
  const sesion = { access_token: 'at', refresh_token: 'rt', expires_at: 123 };

  it('devuelve tokens y el rol del usuario', async () => {
    sb.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'u1', email: 'dr@test.com', user_metadata: { rol: 'dentista' } },
        session: sesion,
      },
      error: null,
    });

    const res = mockRes();
    await login(mockReq({ email: 'dr@test.com', password: '123456' }), res);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ access_token: 'at', rol: 'dentista' })
    );
  });

  it('asigna el rol "paciente" por defecto si no hay metadata', async () => {
    sb.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'u1', email: 'ana@test.com', user_metadata: {} }, session: sesion },
      error: null,
    });

    const res = mockRes();
    await login(mockReq({ email: 'ana@test.com', password: '123456' }), res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ rol: 'paciente' }));
  });

  it('responde 401 con credenciales inválidas', async () => {
    sb.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid' } });

    const res = mockRes();
    await login(mockReq({ email: 'x@test.com', password: 'mala' }), res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Credenciales inválidas' });
  });
});

// ---------- logout ----------
describe('logout', () => {
  it('cierra la sesión correctamente', async () => {
    sb.auth.signOut.mockResolvedValue({ error: null });

    const res = mockRes();
    await logout(mockReq(), res);

    expect(sb.auth.signOut).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({ message: 'Sesión cerrada exitosamente' });
  });
});

// ---------- refreshToken ----------
describe('refreshToken', () => {
  it('responde 400 si falta el refresh_token', async () => {
    const res = mockRes();
    await refreshToken(mockReq({}), res);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('responde 401 si el refresh token es inválido', async () => {
    sb.auth.refreshSession.mockResolvedValue({ data: {}, error: { message: 'expirado' } });

    const res = mockRes();
    await refreshToken(mockReq({ refresh_token: 'malo' }), res);

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('devuelve los nuevos tokens', async () => {
    sb.auth.refreshSession.mockResolvedValue({
      data: { session: { access_token: 'nuevo_at', refresh_token: 'nuevo_rt', expires_at: 999 } },
      error: null,
    });

    const res = mockRes();
    await refreshToken(mockReq({ refresh_token: 'rt' }), res);

    expect(res.json).toHaveBeenCalledWith({
      access_token: 'nuevo_at',
      refresh_token: 'nuevo_rt',
      expires_at: 999,
    });
  });
});