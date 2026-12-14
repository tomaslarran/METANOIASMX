# Grabador de prácticas (PC de las cámaras)

Baja de la grabadora Hikvision el video de cada práctica cargada en el panel con **sala y horario**, al terminar,
y lo deja en `D:\grabaciones metanoia\PRÁCTICAS\<fecha> <curso> - <práctica>\CamNN HHMM-HHMM.mp4`.
No cambia ninguna configuración de la grabadora: solo busca y descarga.

## Instalación (una vez)
1. En la grabadora, crear el usuario **panel-grabaciones** con permiso solo de **reproducción / descarga** (sin configuración, sin control de PTZ).
2. Descargar Deno (oficial: https://github.com/denoland/deno/releases, `deno-x86_64-pc-windows-msvc.zip`) y dejar `deno.exe` en `C:\metanoia-grabador\`.
3. Copiar `grabador.ts` y `config.ejemplo.json` a esa carpeta. Copiar `config.ejemplo.json` como `config.json` y completar:
   - `equipoClave`: el valor del secret `GRABACIONES_CLAVE` (lo carga Tomás en Supabase; no pegarlo en chats).
   - `nvrClave`: la clave de panel-grabaciones.
   - `ffmpeg`: ruta al `ffmpeg.exe` (viene con Shutter Encoder); sin ffmpeg quedan archivos `.ps` (se ven con VLC/iVMS).
   - `diasAtras`: los días que guarda la grabadora.
4. Probar:
   - `deno.exe run -A grabador.ts --diagnostico 7` → debe mostrar el modelo de la grabadora, segmentos de la última hora y "Panel: conexión OK".
   - `deno.exe run -A grabador.ts --probar 7 2026-12-14T10:00 2026-12-14T10:05` → baja 5 minutos de la cámara 7 a `PRÁCTICAS\_pruebas`. Verificar que la hora del video coincida con la pedida (si está corrida 3 h, poner `"horaNvr": "utc"`).
5. Arranque automático: Programador de tareas → nueva tarea "Grabador Metanoia", al iniciar sesión (o al iniciar el equipo),
   acción `C:\metanoia-grabador\deno.exe` con argumentos `run -A C:\metanoia-grabador\grabador.ts`, iniciar en `C:\metanoia-grabador`,
   "Ejecutar tanto si el usuario inició sesión como si no", reiniciar si falla.

## Funcionamiento
- Cada 5 minutos pregunta al panel (edge function `grabaciones-equipo`) qué prácticas terminaron hace más de 10 minutos.
- Por cada cámara de la sala busca en la grabadora (`/ISAPI/ContentMgmt/search`, track = (32 + cámara) × 100 + 1),
  descarga los segmentos recortados al horario (± margen de la sala) y los une con ffmpeg.
- Informa al panel: descargando → lista / sin video / error (reintenta hasta 5 veces). Si la PC estuvo apagada, al volver baja lo pendiente
  mientras la grabadora conserve ese tramo.
- Log en `grabador.log`. `config.json` y el log no se suben a git.
