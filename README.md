# DentoFlex

Sistema de gestión de citas para clínicas dentales. Los pacientes agendan, consultan y cancelan citas y chatean con su dentista; los dentistas gestionan sus citas desde un panel propio; el administrador crea las cuentas de los dentistas.

## Tecnologías

| Parte | Tecnologías |
|-------|-------------|
| Frontend (`Front-end-Dentoflex`) | Ionic 8, Angular 20, Capacitor |
| Backend (`Backend-Dentoflex`) | Node.js, Express, TypeScript |
| Datos y autenticación | Supabase (PostgreSQL, Auth, Storage, Realtime) |
| Pruebas | Jest, Supertest |
| Despliegue | Vercel (frontend y backend por separado) |

## Estructura

```text
DentoFlex/
├── Backend-Dentoflex/     API REST (Express + TypeScript)
│   ├── src/               controllers, routes, middleware, supabase, types
│   └── supabase/migration.sql   script completo de la base de datos
└── Front-end-Dentoflex/   aplicación Ionic + Angular
    └── src/app/           pages, services, guards, interceptors, components
```

## Requisitos

- Node.js 20.19 o superior (recomendado 22 LTS) y npm
- Git
- Una cuenta gratuita de [Supabase](https://supabase.com)

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/jeleonro/DentoFlex.git
cd DentoFlex
```

### 2. Preparar Supabase

1. Crea un proyecto nuevo en Supabase.
2. En **SQL Editor**, ejecuta todo el contenido de `Backend-Dentoflex/supabase/migration.sql`. Crea las tablas, las políticas RLS, el chat en tiempo real y el bucket `avatares`.
3. En **Authentication → URL Configuration**, usa `http://localhost:4200` como *Site URL* y agrega `http://localhost:4200/reset-password` en *Redirect URLs*.
4. Opcional, para pruebas: desactiva *Confirm email* en **Authentication → Providers → Email**.
5. En **Project Settings → API** copia la *Project URL* y las llaves `anon` y `service_role`.

### 3. Backend

```bash
cd Backend-Dentoflex
npm install
```

Copia `.env.example` como `.env` y completa los valores:

```bash
SUPABASE_URL=https://TU-PROYECTO.supabase.co
SUPABASE_ANON_KEY=tu_llave_anon
SUPABASE_SERVICE_ROLE_KEY=tu_llave_service_role
FRONTEND_URL=http://localhost:4200
PORT=3000
```

```bash
npm run dev
```

Comprueba `http://localhost:3000/health`: debe responder `{"status":"ok"}`.

### 4. Frontend

En otra terminal:

```bash
cd Front-end-Dentoflex
npm install
```

En `src/environments/environment.ts` coloca la URL y la llave `anon` de **tu** proyecto de Supabase (`apiUrl` apunta a `http://localhost:3000/api`). Luego:

```bash
npm start
```

La aplicación abre en `http://localhost:4200`.

### 5. Crear el administrador y los dentistas

1. Regístrate desde la app con el correo del administrador.
2. En el SQL Editor de Supabase:

```sql
UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data || '{"rol":"admin"}'
WHERE email = 'admin@tucorreo.com';
```

3. Inicia sesión con `POST /api/auth/login` y copia el `access_token`.
4. Crea la cuenta del dentista con `POST /api/auth/register-dentista`, enviando `Authorization: Bearer <access_token>` y:

```json
{ "email": "dentista@correo.com", "password": "123456", "dentista_id": "UUID-DE-LA-TABLA-DENTISTAS" }
```

## Roles

| Rol | Qué puede hacer |
|-----|-----------------|
| `paciente` | Registrarse, agendar y cancelar citas, ver historial, editar perfil y foto, chatear |
| `dentista` | Ver citas de hoy y todas sus citas, confirmarlas, completarlas o cancelarlas, chatear |
| `admin` | Crear cuentas de dentistas mediante la API |

El rol se guarda en `user_metadata.rol` de Supabase Auth. El frontend protege la navegación y el backend protege los datos (respuestas 401 y 403).

## API

Base: `/api`. Las rutas marcadas con 🔒 requieren `Authorization: Bearer <token>`.

| Grupo | Rutas |
|-------|-------|
| Autenticación | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/forgot-password` |
| Admin | 🔒 `POST /auth/register-dentista` |
| Pacientes | 🔒 `GET/PUT /pacientes/me`, `POST /pacientes/me/foto` |
| Dentistas | 🔒 `GET /dentistas`, `GET /dentistas/:id/horarios?fecha=YYYY-MM-DD` |
| Citas (paciente) | 🔒 `GET/POST /citas`, `PUT/DELETE /citas/:id` |
| Panel dentista | 🔒 `GET /dentista/perfil`, `/dentista/mis-citas`, `/dentista/citas-hoy`, `PUT /dentista/citas/:id/estado` |
| Chat | 🔒 `GET /chat/no-leidos`, `GET/POST /chat/:citaId`, `GET /chat/:citaId/info` |

Además, `GET /health` verifica que el servidor esté activo.

## Pruebas

```bash
cd Backend-Dentoflex
npx jest                # pruebas unitarias y de integración
npx jest --coverage     # con reporte de cobertura
```

```bash
cd Front-end-Dentoflex
ng test
```

## Despliegue

Frontend y backend se publican como dos proyectos separados en Vercel, cada uno con la carpeta correspondiente como directorio raíz. En el proyecto del backend configura las mismas variables del `.env` (con `FRONTEND_URL` apuntando a la URL del frontend) y en el frontend ajusta `src/environments/environment.prod.ts`.

## Solución de problemas

| Problema | Solución |
|----------|----------|
| El backend no inicia por variables de Supabase | Revisa que `.env` exista y tenga las tres llaves |
| Error de CORS | `FRONTEND_URL` debe coincidir con la URL del frontend |
| "Credenciales inválidas" con datos correctos | Confirma el correo o desactiva *Confirm email* |
| El chat no se actualiza solo | Ejecuta `ALTER PUBLICATION supabase_realtime ADD TABLE mensajes;` |
| La foto no se sube | Verifica que exista el bucket público `avatares` |
| Puerto 3000 ocupado | Cambia `PORT` en `.env` y `apiUrl` en `environment.ts` |

## Seguridad

- Nunca subas el archivo `.env` ni la llave `service_role`; el `.gitignore` ya excluye `.env`.
- La llave `anon` es pública por diseño, pero solo es segura si todas las tablas tienen RLS activado (lo hace `migration.sql`).
