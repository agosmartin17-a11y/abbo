# Abbo

Aplicación Node.js + Express para gestión de donaciones y solicitudes.

## Uso local

1. Copia el archivo de ejemplo de variables de entorno o configura las variables directamente:

```bash
cp .env.example .env
```

2. Ajusta estos valores en `.env`:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=tu_contraseña
DB_NAME=abbo
DB_SSL=false
NODE_ENV=development
```

3. Instala dependencias:

```bash
npm install
```

4. Inicia la app:

```bash
npm start
```

La aplicación estará disponible en `http://localhost:3000`.

## Deploy en Render

Render provee la variable `DATABASE_URL` para la base de datos PostgreSQL.

### Variables de entorno recomendadas

- `DATABASE_URL` — URL de conexión completa a la base de datos.
- `NODE_ENV=production`
- `DB_SSL=true`

### Ejemplo de `DATABASE_URL`

```
postgres://usuario:contraseña@host:puerto/nombre_base_de_datos
```

### Configuración de Render

- Build Command: `npm install`
- Start Command: `npm start`
- Environment:
  - `DATABASE_URL`
  - `NODE_ENV=production`
  - `DB_SSL=true`

## Notas

- `src/db.js` utiliza `DATABASE_URL` si está presente y habilita SSL cuando `NODE_ENV=production` o `DB_SSL=true`.
- Si no usas `DATABASE_URL`, la app usa `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` y `DB_PORT`.
- El endpoint para resetear la contraseña de admin es `POST /api/admin/reset-admin-password`.
