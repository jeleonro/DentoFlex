import request from 'supertest';
import app from '../index';
import { supabase, supabaseAdmin } from '../supabase/client';

jest.mock('../supabase/client', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
      signInWithPassword: jest.fn(),
      refreshSession: jest.fn(),
    },
  },
  supabaseAdmin: {
    from: jest.fn(),
    auth: { admin: { createUser: jest.fn(), deleteUser: jest.fn() } },
  },
}));

const sb = supabase as any;
const admin = supabaseAdmin as any;

const ID = '123e4567-e89b-42d3-a456-426614174000';

// Simula una consulta encadenada de Supabase: from().select().eq()...single()
function cadena(resultado: any) {
  const c: any = {};
  ['select', 'eq', 'in', 'order', 'insert', 'update'].forEach((m) => {
    c[m] = jest.fn().mockReturnValue(c);
  });
  c.single = jest.fn().mockResolvedValue(resultado);
  c.maybeSingle = jest.fn().mockResolvedValue(resultado);
  c.then = (resolve: any, reject: any) => Promise.resolve(resultado).then(resolve, reject);
  return c;
}

// Simula que el token pertenece a un usuario con cierto rol
function autenticarComo(rol: string) {
  sb.auth.getUser.mockResolvedValue({
    data: { user: { id: 'u1', email: 'user@test.com', user_metadata: { rol } } },
    error: null,
  });
}

beforeEach(() => {
  jest.resetAllMocks();
});

// ---------- Sistema base ----------
describe('Sistema base', () => {
  it('GET /health responde 200 con status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('una ruta inexistente responde 404', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Ruta no encontrada' });
  });
});

// ---------- Middleware de autenticación y roles ----------
describe('Autenticación y roles en /api/citas', () => {
  it('responde 401 si no se envía token', async () => {
    const res = await request(app).get('/api/citas');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Token de acceso requerido');
  });

  it('responde 401 si el token es inválido', async () => {
    sb.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });

    const res = await request(app).get('/api/citas').set('Authorization', 'Bearer token_malo');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Token inválido o expirado');
  });

  it('responde 403 si un dentista intenta entrar a rutas de paciente', async () => {
    autenticarComo('dentista');

    const res = await request(app).get('/api/citas').set('Authorization', 'Bearer token_ok');
    expect(res.status).toBe(403);
  });
});

// ---------- Flujo de citas ----------
describe('Flujo de citas (paciente)', () => {
  const auth = { Authorization: 'Bearer token_ok' };
  const nuevaCita = { dentista_id: ID, fecha: '2026-12-01', hora: '10:00' };

  it('GET /api/citas devuelve las citas del paciente', async () => {
    autenticarComo('paciente');
    admin.from.mockReturnValueOnce(cadena({ data: [{ id: 'c1', estado: 'pendiente' }], error: null }));

    const res = await request(app).get('/api/citas').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('POST /api/citas responde 409 si el horario ya está ocupado', async () => {
    autenticarComo('paciente');
    admin.from.mockReturnValueOnce(cadena({ data: { id: 'existente' }, error: null }));

    const res = await request(app).post('/api/citas').set(auth).send(nuevaCita);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Ese horario ya no está disponible');
  });

  it('POST /api/citas crea la cita y responde 201', async () => {
    autenticarComo('paciente');
    admin.from
      .mockReturnValueOnce(cadena({ data: null, error: null }))
      .mockReturnValueOnce(cadena({ data: { id: 'nueva', estado: 'pendiente' }, error: null }));

    const res = await request(app).post('/api/citas').set(auth).send(nuevaCita);
    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('pendiente');
  });

  it('PUT /api/citas/:id responde 400 si la cita ya está completada', async () => {
    autenticarComo('paciente');
    admin.from.mockReturnValueOnce(cadena({ data: { id: ID, estado: 'completada' }, error: null }));

    const res = await request(app).put(`/api/citas/${ID}`).set(auth).send({ notas: 'cambio' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('No se puede modificar una cita completada');
  });

  it('DELETE /api/citas/:id cancela una cita pendiente', async () => {
    autenticarComo('paciente');
    admin.from
      .mockReturnValueOnce(cadena({ data: { id: ID, estado: 'pendiente' }, error: null }))
      .mockReturnValueOnce(cadena({ data: { id: ID, estado: 'cancelada' }, error: null }));

    const res = await request(app).delete(`/api/citas/${ID}`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Cita cancelada');
  });

  it('DELETE /api/citas/:id responde 404 si la cita no existe', async () => {
    autenticarComo('paciente');
    admin.from.mockReturnValueOnce(cadena({ data: null, error: null }));

    const res = await request(app).delete(`/api/citas/${ID}`).set(auth);
    expect(res.status).toBe(404);
  });
});

// ---------- Auth ----------
describe('Rutas de autenticación', () => {
  it('POST /api/auth/login devuelve tokens y rol con credenciales válidas', async () => {
    sb.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: { id: 'u1', email: 'dr@test.com', user_metadata: { rol: 'dentista' } },
        session: { access_token: 'at', refresh_token: 'rt', expires_at: 123 },
      },
      error: null,
    });

    const res = await request(app).post('/api/auth/login').send({ email: 'dr@test.com', password: '123456' });
    expect(res.status).toBe(200);
    expect(res.body.access_token).toBe('at');
    expect(res.body.rol).toBe('dentista');
  });

  it('POST /api/auth/login responde 401 con credenciales inválidas', async () => {
    sb.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid' } });

    const res = await request(app).post('/api/auth/login').send({ email: 'x@test.com', password: 'mala' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Credenciales inválidas');
  });

  it('POST /api/auth/refresh responde 400 si falta el refresh_token', async () => {
    const res = await request(app).post('/api/auth/refresh').send({});
    expect(res.status).toBe(400);
  });
});

// ---------- Solo admin ----------
describe('POST /api/auth/register-dentista (solo admin)', () => {
  const auth = { Authorization: 'Bearer token_ok' };
  const body = { email: 'dr@test.com', password: '123456', dentista_id: ID };

  it('responde 401 sin token', async () => {
    const res = await request(app).post('/api/auth/register-dentista').send(body);
    expect(res.status).toBe(401);
  });

  it('responde 403 si el usuario es paciente', async () => {
    autenticarComo('paciente');

    const res = await request(app).post('/api/auth/register-dentista').set(auth).send(body);
    expect(res.status).toBe(403);
  });

  it('crea el usuario dentista y responde 201 si el usuario es admin', async () => {
    autenticarComo('admin');
    admin.from
      .mockReturnValueOnce(cadena({ data: { id: ID, nombres: 'Luis' }, error: null }))
      .mockReturnValueOnce(cadena({ error: null }));
    admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'u2' } }, error: null });

    const res = await request(app).post('/api/auth/register-dentista').set(auth).send(body);
    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Usuario dentista creado para Luis');
  });
});