# mongodbPractice1

Entorno 100% local para practicar con **MongoDB 8.0** (vía Docker Compose) y el driver oficial de **Node.js**, sin usar servicios ni créditos en la nube.

## Requisitos locales

- Docker Desktop en ejecución
- Node.js `>= 22.24.0`
- Opcional: MongoDB Compass (para explorar colecciones de forma visual en `127.0.0.1:27017`)

## Configuración inicial

1. Crea tu archivo `.env` local a partir de `.env.example` (no se sube a Git):

   ```powershell
   Copy-Item .env.example .env
   ```

   Edita `.env` con tus credenciales locales y actualiza `MONGODB_URI` con el mismo usuario y contraseña.

2. Instala las dependencias locales del proyecto:

   ```powershell
   npm install
   ```

3. Levanta MongoDB local (escucha solo en `127.0.0.1:27017` con volumen persistente):

   ```powershell
   npm run db:up
   ```

4. Verifica la conexión y una operación de lectura/escritura temporal:

   ```powershell
   npm run verify
   ```

## Comandos útiles

| Comando | Descripción |
| --- | --- |
| `npm run db:up` | Inicia el contenedor local `mongo:8.0` y espera a que esté saludable |
| `npm run db:down` | Detiene el contenedor conservando los datos |
| `npm run db:reset` | Detiene el contenedor y elimina el volumen local de datos |
| `npm run db:shell` | Abre `mongosh` autenticado dentro del contenedor local |
| `npm run db:logs` | Muestra los registros del servidor MongoDB |
| `npm run verify` | Comprueba ping, versión del servidor y lectura/escritura en una BD `_test` |
| `npm run ex:01` | Ejecuta el repaso rápido de CRUD en `practice_crud_test.products` |
| `npm run ex:02` | Ejecuta el ejercicio de modelado de documentos en `practice_modeling_test` |
| `npm test` | Ejecuta las pruebas de integración locales con `node --test` |
