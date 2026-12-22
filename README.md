# PentCord

Letras con acordes para músicos: se busca una canción, se abre y se transporta al
tono que haga falta, en notas o en grados. Quien tiene cuenta puede aportar
versiones, que un administrador revisa antes de publicarlas.

Next.js 16, React 19, Prisma 7 sobre PostgreSQL y Tailwind 4.

## Arrancar

Hacen falta Node 20.19 o posterior, [pnpm](https://pnpm.io) y una base de datos
PostgreSQL 13 o posterior.

```bash
pnpm install
cp .env.example .env            # y rellenar los valores
pnpm exec prisma generate
pnpm exec prisma migrate deploy # crea o actualiza las tablas de DIRECT_URL
pnpm dev
```

La app queda en [http://localhost:3000](http://localhost:3000). Sin las variables
de Google ni de Cloudinary funciona todo menos entrar con Google y subir la foto
de perfil.

Si no tienes una base de datos a mano, `pnpm exec prisma dev` levanta una local y
muestra su dirección.

El primer administrador se nombra a mano, después de registrarse:

```sql
UPDATE users SET rol = 'administrador' WHERE email = 'tu@correo';
```

## Comprobar

```bash
pnpm test:run
pnpm exec tsc --noEmit
pnpm lint
```

## Desplegar

1. Definir todas las variables de `.env.example`, con `APP_URL` en la dirección
   pública.
2. Registrar `<APP_URL>/api/v1/auth/google` en Google Cloud Console.
3. Ejecutar `pnpm exec prisma migrate deploy` **antes** de publicar el código.

## Dónde está cada cosa

| Carpeta | Qué hay |
| --- | --- |
| `src/domain/musica` | Acordes, ChordPro, transporte y grados. TypeScript puro |
| `src/app/api/v1` | La API |
| `src/components` | Las pantallas, una carpeta por cada una |
| `src/lib` | Sesión, permisos, validación y cliente de la API |
| `docs` | Reglas de negocio (`RN-xxx`) y planes |
