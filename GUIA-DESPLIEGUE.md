# Guía para poner online tu Prode Mundial 2026

Esta guía te lleva de la mano para publicar la app en internet con login real, lista para tus ~30 participantes. **Todo es gratis.** La primera vez te puede llevar entre 30 y 45 minutos. No hace falta saber programar: es básicamente crear 3 cuentas y copiar/pegar algunos valores.

Vas a usar tres servicios gratuitos:
- **Supabase** → la base de datos y el sistema de cuentas.
- **GitHub** → donde se guarda el código.
- **Vercel** → donde vive la app (te da el link para compartir).

---

## PARTE 1 — Supabase (base de datos + login)

1. Entrá a **https://supabase.com** y creá una cuenta (podés usar tu cuenta de GitHub o un email).
2. Hacé clic en **New project**. Elegí:
   - Un nombre (ej: `prode-mundial`).
   - Una contraseña de base de datos: **anotala y guardala**, la vas a necesitar si algún día querés entrar a fondo.
   - Region: elegí la más cercana (ej: *South America (São Paulo)*).
   - Clic en **Create new project** y esperá ~2 minutos a que se prepare.

3. **Desactivá la confirmación por email** (clave para que la gente entre al instante, sin esperar correos):
   - En el menú de la izquierda: **Authentication** → **Sign In / Providers** (o **Providers**) → **Email**.
   - Buscá la opción **"Confirm email"** y **desactivala** (apagada).
   - Guardá los cambios (**Save**).

4. **Cargá la base de datos con los partidos:**
   - Menú izquierdo → **SQL Editor** → **New query**.
   - Abrí el archivo **`supabase-setup.sql`** (viene en el proyecto), copiá **todo** su contenido y pegalo en el editor.
   - Clic en **Run**. Tiene que decir algo como *Success*. Esto crea las tablas y carga los 104 partidos del Mundial.

5. **Copiá tus dos claves** (las vas a pegar en Vercel en la Parte 3):
   - Menú izquierdo → **Project Settings** (el engranaje) → **API**.
   - Copiá y guardá en un bloc de notas:
     - **Project URL** (algo como `https://xxxxx.supabase.co`)
     - **anon public** (una clave larga). *Esta clave es pública a propósito; no es secreta.*
   - ⚠️ **Nunca** compartas la contraseña de la base ni la clave **service_role**.

---

## PARTE 2 — GitHub (guardar el código)

1. Entrá a **https://github.com** y creá una cuenta.
2. Arriba a la derecha: **+** → **New repository**.
   - Nombre: `prode-mundial`.
   - Marcá **Private**.
   - Clic en **Create repository**.
3. En la página del repo nuevo, hacé clic en el link **"uploading an existing file"**.
4. **Descomprimí** el archivo `prode-app.zip` en tu compu y **arrastrá todo lo que está adentro** (los archivos sueltos y la carpeta `src`) a la ventana de GitHub. Esperá a que suban y hacé clic en **Commit changes**.
   - No subas las carpetas `node_modules` ni `dist` (no vienen en el zip, así que no te preocupes).

> Si arrastrar carpetas te complica, instalá **GitHub Desktop** (app con botones), arrastrá la carpeta del proyecto y dale *Commit* + *Push*. Es la alternativa más simple.

---

## PARTE 3 — Vercel (publicar la app)

1. Entrá a **https://vercel.com** y registrate con **Continue with GitHub** (un clic).
2. **Add New…** → **Project** → buscá tu repo `prode-mundial` → **Import**.
3. Vercel detecta solo que es **Vite**. No toques la configuración de build.
4. Abrí **Environment Variables** y agregá estas dos (usá los valores que copiaste de Supabase):

   | Name | Value |
   |------|-------|
   | `VITE_SUPABASE_URL` | tu Project URL |
   | `VITE_SUPABASE_ANON_KEY` | tu clave anon public |

5. Clic en **Deploy** y esperá ~1 minuto.
6. Vas a obtener un link tipo **`https://prode-mundial.vercel.app`**. ¡Esa es tu app!

---

## PARTE 4 — Convertite en administrador

1. Abrí el link de tu app → pestaña **Crear cuenta** → poné tu nombre, email y una contraseña → **Crear cuenta y entrar**. Ya estás adentro.
2. Volvé a **Supabase** → **SQL Editor** → **New query** → pegá esto (cambiando el email por el tuyo) y **Run**:

   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'TU-EMAIL-ACA');
   ```

3. Recargá la app. Ahora vas a ver la pestaña **Admin**.

---

## PARTE 5 — A jugar

- **Compartí el link de Vercel** con tus compañeros. Cada uno entra, crea su cuenta y empieza a cargar pronósticos.
- Como **admin**, desde la pestaña Admin podés:
  - **Cargar resultados** después de cada partido (la tabla se actualiza sola).
  - **Completar los cruces de eliminatorias** ("Guardar equipos") a medida que terminan los grupos.
  - **Ajustar las reglas**: puntos por resultado exacto, por acertar el ganador, y a cuántos minutos antes se cierra cada partido.
- Los pronósticos de cada persona son **privados**; nadie ve los del resto, y cada partido se **cierra automáticamente** según el tiempo configurado (por defecto, 60 minutos antes).

---

## Preguntas frecuentes

**¿Cuánto cuesta?** Nada, para 30 personas todo entra holgado en los planes gratis.

**El proyecto de Supabase "se pausa".** En el plan gratis se pausa tras 7 días sin actividad. Durante el Mundial vas a entrar todos los días, así que no debería pasar. Si llega a pasar, entrá al panel de Supabase y se reactiva.

**Alguien olvidó su contraseña.** Como desactivamos los emails, no hay autoservicio de "olvidé mi contraseña". Vos, como admin, podés resetearla desde Supabase → **Authentication** → **Users** → buscás a la persona → opción para resetear o, si preferís, borrar esa cuenta para que la cree de nuevo.

**¿Querés que la gente confirme su email de verdad?** Más adelante podés volver a activar "Confirm email" en Supabase y conectar un proveedor de correo gratuito (Resend o Mailtrap) en Authentication → Email Settings → Custom SMTP. No es necesario para arrancar.

**¿Cómo cambio los horarios o algún equipo?** Los horarios ya vienen cargados en hora local de cada sede y a cada jugador se le muestran en su huso horario. Si necesitás corregir algo puntual, se hace desde la base (Supabase → Table Editor → `matches`).
