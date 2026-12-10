# Despliegue en producción — Windows Server + IIS

Guía para instalar el SGI Mexticacán en un servidor Windows con IIS, SQL Server y HTTPS.

## Cómo queda armado

```
                         Internet (solo puertos 80 y 443)
                                     │
                     https://sgi.mexticacan.gob.mx   ← un solo dominio y un solo certificado
                                     │
┌────────────────────────────── Windows Server ──────────────────────────────┐
│  IIS  (web.config)                                                          │
│   ├─ /                → panel web (archivos de C:\SGI\web\dist)             │
│   └─ /api, /uploads,  → reenvío (URL Rewrite + ARR) a http://127.0.0.1:4000 │
│      /socket.io                                                             │
│                                                                             │
│  Servicio "SGI Mexticacan API" (WinSW) → Node.js, solo escucha en 127.0.0.1 │
│                                                                             │
│  SQL Server → base SGI_Mexticacan, usuario sgi_app (sin permisos de admin)  │
└─────────────────────────────────────────────────────────────────────────────┘
App móvil (APK / Play Store) ──────► https://sgi.mexticacan.gob.mx/api
```

- El panel y la API comparten dominio, así que **no se necesita CORS** (`CORS_ORIGIN` vacío).
- El puerto 4000 **no** se abre en el firewall: solo IIS habla con Node.
- La app publicada **exige HTTPS**: Android e iOS bloquean `http://` en apps instaladas.

En toda la guía se usa `sgi.mexticacan.gob.mx` y la carpeta `C:\SGI`. Si usas otro dominio o carpeta, cámbialos también en `mobile\eas.json` y en `deploy\windows\sgi-api.xml`.

---

## 1. Preparar el servidor

Abre PowerShell **como administrador**.

**IIS y sus módulos**

```powershell
Install-WindowsFeature Web-Server, Web-Static-Content, Web-Default-Doc, Web-Http-Errors, `
  Web-Filtering, Web-WebSockets, Web-Mgmt-Console
```

Después instala, desde iis.net, **URL Rewrite 2.1** y **Application Request Routing (ARR) 3.0**, y activa el proxy de ARR:

```powershell
& "$env:windir\system32\inetsrv\appcmd.exe" set config -section:system.webServer/proxy /enabled:"True" /commit:apphost
```

(Equivale a: Administrador de IIS → servidor → *Application Request Routing Cache* → *Server Proxy Settings* → **Enable proxy**. Deja marcada la casilla *Preserve client IP in X-Forwarded-For*, que viene activada por defecto.)

**Node.js y Git**: instala Node.js (versión LTS vigente, 20 o superior) en `C:\Program Files\nodejs\` y Git para Windows.

**SQL Server**: 2019 o 2022 (Express sirve). Habilita TCP/IP y autenticación mixta (SQL Server y Windows). **No** abras el puerto 1433 en el firewall si la API corre en el mismo equipo.

## 2. Descargar el proyecto

```powershell
git clone https://github.com/MLizard91/SGI.git C:\SGI   # si el repositorio es privado, Git pedirá iniciar sesión
git config --global --add safe.directory C:/SGI
New-Item -ItemType Directory -Force C:\SGI\logs, C:\SGI\servicio | Out-Null
```

> Hoy el código está en la rama `claude/busy-galileo-r2ihb0`. Lo ideal es fusionarla a `main` antes de desplegar. Mientras tanto, usa `git -C C:\SGI checkout claude/busy-galileo-r2ihb0` y `actualizar.ps1 -Rama claude/busy-galileo-r2ihb0`.

## 3. Base de datos

En SSMS, ejecuta en orden los scripts de `C:\SGI\database\`:

| Script | Qué hace |
|---|---|
| `01_esquema.sql` | Crea la base `SGI_Mexticacan` y las tablas |
| `02_catalogos.sql` | Áreas, categorías, estatus y roles |
| `03_procedimientos.sql` | Procedimientos almacenados |
| `04_usuario_aplicacion.sql` | Crea el usuario `sgi_app`, que solo puede leer, escribir y ejecutar procedimientos. **Antes de ejecutarlo** cambia la contraseña en la línea `:setvar` y activa *Consulta → Modo SQLCMD*. Después, regresa la línea a su valor de ejemplo. |
| `05_permisos_respaldo.sql` | Permite que la tarea de respaldo (cuenta SYSTEM) haga copias de la base, y nada más |

Si se ejecuta con la contraseña de ejemplo, el script 04 se detiene con un aviso.

## 4. API (Node.js)

```powershell
Set-Location C:\SGI\backend
npm ci --omit=dev
Copy-Item .env.example .env
notepad .env
```

Valores de producción en `C:\SGI\backend\.env`:

```dotenv
NODE_ENV=production
PORT=4000
HOST=127.0.0.1
TRUST_PROXY=loopback

DB_SERVER=localhost            # SQL Express: localhost\SQLEXPRESS
DB_PORT=1433
DB_NAME=SGI_Mexticacan
DB_USER=sgi_app
DB_PASSWORD=<la contraseña que pusiste en el script 04>
DB_ENCRYPT=false
DB_TRUST_CERT=true

JWT_SECRET=<cadena aleatoria de 48+ caracteres>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=
MAX_IMAGE_MB=8
LIMITE_LOGIN_15MIN=10
LIMITE_REGISTRO_HORA=10
```

Genera `JWT_SECRET` con:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

Con `NODE_ENV=production` la API **se niega a arrancar** si `JWT_SECRET` es débil o el de ejemplo, si `CORS_ORIGIN` es `*` o si `DB_USER` es `sa`. El mensaje indica qué corregir.

Crea el primer administrador y protege el archivo `.env`:

```powershell
npm run crear-admin -- admin@mexticacan.gob.mx "UnaClaveLargaYSegura" "Administrador General"
icacls C:\SGI\backend\.env /inheritance:r /grant:r "Administrators:F" "NT AUTHORITY\LocalService:R"
```

Prueba manual (Ctrl+C para detenerla): `node src\server.js` debe mostrar `✔ Conectado a SQL Server`.

## 5. Servicio de Windows (arranque automático y reinicio si falla)

1. Descarga **WinSW-x64.exe** (serie 2.x, versión 2.14.2 o posterior) desde https://github.com/winsw/winsw/releases.
2. Guárdalo como `C:\SGI\servicio\sgi-api.exe` y copia la configuración junto a él:

```powershell
Copy-Item C:\SGI\deploy\windows\sgi-api.xml C:\SGI\servicio\sgi-api.xml
# La cuenta del servicio (LocalService, sin privilegios de administrador) necesita escribir fotos y bitácoras
icacls C:\SGI\backend\uploads /grant "NT AUTHORITY\LocalService:(OI)(CI)M"
icacls C:\SGI\logs /grant "NT AUTHORITY\LocalService:(OI)(CI)M"
C:\SGI\servicio\sgi-api.exe install
C:\SGI\servicio\sgi-api.exe start
Invoke-RestMethod http://127.0.0.1:4000/api/salud
```

El servicio arranca con Windows, se reinicia solo si la API se cae y guarda la bitácora en `C:\SGI\logs` (rotación cada 10 MB). Para administrarlo: `Restart-Service sgi-api`, `Stop-Service sgi-api` o `services.msc`.

## 6. Panel web en IIS

```powershell
Set-Location C:\SGI\web
npm ci
npm run build          # genera C:\SGI\web\dist con index.html, assets y web.config
```

`web\.env.production` deja `VITE_API_URL` vacío, así el panel usa `/api` del mismo dominio.

En el Administrador de IIS:

1. **Sitios → Agregar sitio web**: nombre `SGI`, ruta física `C:\SGI\web\dist`, enlace `http` puerto 80, nombre de host `sgi.mexticacan.gob.mx`.
2. **Certificado HTTPS**: si el dominio es público y el puerto 80 está abierto, [win-acme](https://www.win-acme.com/) (`wacs.exe`) emite y renueva gratis un certificado de Let's Encrypt y crea el enlace `https` 443. Si el municipio ya tiene un certificado, impórtalo y agrega el enlace `https` 443 con él.
3. Elimina o detén el *Default Web Site* si no se usa.

El `web.config` incluido ya hace lo siguiente:
- Redirige `http` a `https` y envía HSTS.
- Reenvía `/api`, `/uploads` y `/socket.io` (tiempo real) a la API.
- Sirve `index.html` en cualquier otra ruta, para que recargar `/incidencias` no dé 404.
- Permite subidas de hasta 50 MB (5 fotos de 8 MB).
- Agrega encabezados de seguridad.
- Evita que `index.html` quede en caché.

**Firewall**: abre solo 80 y 443.

```powershell
New-NetFirewallRule -DisplayName "SGI HTTP/HTTPS" -Direction Inbound -Protocol TCP -LocalPort 80,443 -Action Allow
```

Comprueba desde otro equipo: `https://sgi.mexticacan.gob.mx` → login, y `https://sgi.mexticacan.gob.mx/api/salud` → `{"ok":true,...}`.

## 7. App móvil para instalar (EAS Build)

1. En `mobile\eas.json` confirma que `EXPO_PUBLIC_API_URL` es `https://sgi.mexticacan.gob.mx` (en los perfiles `preview` y `production`).
2. En tu computadora de desarrollo:

```powershell
npm install -g eas-cli
Set-Location .\mobile
eas login
eas build -p android --profile preview      # APK para instalar directo y probar
eas build -p android --profile production   # AAB para subir a Google Play
```

- Las versiones instaladas toman la URL de `eas.json`, no de `mobile\.env` (ese archivo es solo para Expo Go).
- Si `EXPO_PUBLIC_API_URL` no está definido, la app no tiene una dirección de respaldo y muestra un error de conexión.
- Los mapas usan OpenStreetMap, así que no se necesita clave de Google Maps. OpenStreetMap pide no usar sus servidores para tráfico intenso. Para el volumen de un municipio está bien; si el uso crece mucho, conviene un proveedor de mapas propio.

## 8. Respaldos

`deploy\windows\respaldo.ps1` hace un respaldo completo de la base (`.bak` con CHECKSUM) y una copia incremental de las fotos. Borra los `.bak` con más de 30 días.

```powershell
New-Item -ItemType Directory -Force D:\Respaldos\SGI | Out-Null
# SQL Server escribe el .bak: su cuenta de servicio necesita permiso en la carpeta
# (instancia predeterminada: NT SERVICE\MSSQLSERVER ; Express: NT SERVICE\MSSQL$SQLEXPRESS)
icacls D:\Respaldos\SGI /grant "NT SERVICE\MSSQLSERVER:(OI)(CI)M"
# Prueba manual
C:\SGI\deploy\windows\respaldo.ps1 -Destino D:\Respaldos\SGI
# Programar diario a las 2:30 a. m.
schtasks /Create /TN "SGI Respaldo diario" /SC DAILY /ST 02:30 /RU SYSTEM /RL HIGHEST `
  /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\SGI\deploy\windows\respaldo.ps1"
```

Parámetros: `-Destino`, `-ServidorSql` (`localhost\SQLEXPRESS` en Express), `-DiasRetencion`. La bitácora queda en `D:\Respaldos\SGI\respaldo.log`.

**Copia los respaldos fuera del servidor** (otro equipo, disco externo o nube institucional). Un respaldo en el mismo disco no sirve si el disco falla.

**Restaurar** (prueba mensual en una base aparte, o recuperación real):

```sql
RESTORE FILELISTONLY FROM DISK = N'D:\Respaldos\SGI\base-datos\SGI_Mexticacan_AAAAMMDD_HHMM.bak';
RESTORE DATABASE SGI_Prueba FROM DISK = N'D:\Respaldos\SGI\base-datos\SGI_Mexticacan_AAAAMMDD_HHMM.bak'
  WITH MOVE 'SGI_Mexticacan' TO N'D:\Restauracion\SGI_Prueba.mdf',
       MOVE 'SGI_Mexticacan_log' TO N'D:\Restauracion\SGI_Prueba_log.ldf', CHECKSUM;
```

Para una recuperación real: detén `sgi-api`, restaura sobre `SGI_Mexticacan` (`WITH REPLACE`), copia `D:\Respaldos\SGI\uploads\*` a `C:\SGI\backend\uploads\`, vuelve a dar permisos a `sgi_app` con el script 04 y arranca el servicio.

## 9. Actualizar a una nueva versión

```powershell
C:\SGI\deploy\windows\actualizar.ps1 -Rama main
```

El script hace lo siguiente:
1. Un respaldo previo.
2. `git pull` (solo avance rápido; se detiene si hay cambios locales en el servidor).
3. Si cambiaron scripts de `database\`, avisa y espera a que los ejecutes en SSMS.
4. Reinstala las dependencias de la API y recompila el panel.
5. Reinicia el servicio y comprueba `/api/salud`.

## 10. Seguridad que ya trae el sistema

| Medida | Detalle |
|---|---|
| Revisión al arrancar | En producción no inicia con secretos débiles, CORS abierto ni usuario `sa` |
| Límite de intentos | 10 inicios de sesión fallidos cada 15 min y 10 registros por hora, por IP real (vía `TRUST_PROXY`) |
| Sesiones | Cada petición revisa en la base si la cuenta sigue activa y su rol actual. Desactivar una cuenta o cambiarle el rol aplica de inmediato y cierra sus conexiones en vivo |
| Fotos privadas | `/uploads` solo responde con enlaces firmados que la API entrega a quien puede ver la incidencia. Vencen en 24 a 48 h; sin firma responde 403 |
| Encabezados | `nosniff`, `X-Frame-Options`, CSP restrictiva en la API, HSTS en IIS |
| Base de datos | Usuario `sgi_app` sin permisos para crear o borrar tablas. El respaldo usa una cuenta que solo puede respaldar |
| Red | Node escucha solo en 127.0.0.1; únicamente 80/443 abiertos |

## Lista de verificación final

- [ ] `https://sgi.mexticacan.gob.mx` abre con candado y `http://` redirige a `https://`
- [ ] `/api/salud` responde `ok: true`
- [ ] Iniciar sesión en el panel y recargar en `/incidencias` funciona (sin 404)
- [ ] Desde la app (APK `preview`), registrar un ciudadano y enviar un reporte con foto y GPS
- [ ] El reporte aparece al instante en el panel (tiempo real a través de IIS)
- [ ] Las fotos se ven en el panel y en la app; la ruta `/uploads/archivo.jpg` sin firma responde 403
- [ ] Tras 10 contraseñas incorrectas seguidas, el login responde "Demasiados intentos"
- [ ] `services.msc` muestra "SGI Mexticacan API" en Automático; al reiniciar el servidor vuelve solo
- [ ] La tarea "SGI Respaldo diario" existe y `respaldo.log` muestra "terminado correctamente"
- [ ] Se probó restaurar un `.bak` en una base de prueba
- [ ] El puerto 4000 y el 1433 no son accesibles desde fuera
