# Prode Mundial 2026

App de pronósticos (estilo Prode) para la Copa Mundial 2026, con login por email + contraseña,
tabla de posiciones en vivo y panel de administración. Hecha con React + Vite + Supabase.

## Puesta en marcha
Seguí **GUIA-DESPLIEGUE.md** (paso a paso, sin conocimientos técnicos).

## Para desarrolladores
```bash
npm install
cp .env.example .env   # completá VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev
```
La base de datos se crea corriendo `supabase-setup.sql` en el SQL Editor de Supabase.

## Estructura
- `supabase-setup.sql` — esquema, seguridad (RLS), función de tabla y los 104 partidos.
- `src/App.jsx` — toda la aplicación (auth, pronósticos, tabla, admin).
- `src/supabase.js` — cliente de Supabase.

## Reglas de puntaje (configurables desde el panel Admin)
- Resultado exacto: 5 puntos
- Acertar ganador o empate: 3 puntos
- Cierre de pronósticos: 60 minutos antes de cada partido
