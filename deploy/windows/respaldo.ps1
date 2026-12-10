<#
  Respaldo diario del SGI Mexticacán: base de datos + fotos.
  - Base de datos: archivo .bak completo con CHECKSUM (SQL Server valida cada página al respaldar).
    Una vez al mes prueba restaurarlo en otra base (ver docs/DESPLIEGUE-WINDOWS-IIS.md).
  - Fotos: copia incremental de backend\uploads con robocopy (solo copia lo nuevo).
  - Borra los .bak con más de $DiasRetencion días.
  Programarlo (PowerShell como administrador, una sola vez):
    schtasks /Create /TN "SGI Respaldo diario" /SC DAILY /ST 02:30 /RU SYSTEM /RL HIGHEST `
      /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\SGI\deploy\windows\respaldo.ps1"
  La carpeta de destino debe tener permiso de escritura para la cuenta del servicio de SQL Server
  (es SQL Server quien escribe el .bak). De preferencia, usa otro disco y copia los respaldos fuera del servidor.
#>
param(
  [string]$Destino = 'D:\Respaldos\SGI',
  [string]$ServidorSql = 'localhost',          # SQL Express: 'localhost\SQLEXPRESS'
  [string]$BaseDatos = 'SGI_Mexticacan',
  [string]$CarpetaFotos = 'C:\SGI\backend\uploads',
  [int]$DiasRetencion = 30
)

$ErrorActionPreference = 'Stop'
$fecha = Get-Date -Format 'yyyyMMdd_HHmm'
$carpetaBd = Join-Path $Destino 'base-datos'
$carpetaCopiaFotos = Join-Path $Destino 'uploads'
$bitacora = Join-Path $Destino 'respaldo.log'
New-Item -ItemType Directory -Force -Path $carpetaBd, $carpetaCopiaFotos | Out-Null

function Escribir($texto) {
  $linea = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $texto"
  Write-Output $linea
  Add-Content -Path $bitacora -Value $linea -Encoding UTF8
}

try {
  # 1. Base de datos (autenticación de Windows: la cuenta que ejecuta la tarea necesita db_backupoperator,
  #    ver database\05_permisos_respaldo.sql)
  $archivoBak = Join-Path $carpetaBd "${BaseDatos}_$fecha.bak"
  Escribir "Respaldando $BaseDatos en $archivoBak"
  $consulta = "BACKUP DATABASE [$BaseDatos] TO DISK = N'$archivoBak' WITH INIT, CHECKSUM, NAME = N'SGI $fecha';"
  & sqlcmd -S $ServidorSql -E -C -b -Q $consulta
  if ($LASTEXITCODE -ne 0) { throw "sqlcmd terminó con código $LASTEXITCODE" }

  # 2. Fotos (robocopy: códigos 0-7 son éxito)
  Escribir "Copiando fotos de $CarpetaFotos"
  & robocopy $CarpetaFotos $carpetaCopiaFotos /E /XO /R:2 /W:5 /NP /NFL /NDL /LOG+:"$Destino\robocopy.log" | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy terminó con código $LASTEXITCODE" }

  # 3. Limpieza de respaldos antiguos
  $limite = (Get-Date).AddDays(-$DiasRetencion)
  Get-ChildItem $carpetaBd -Filter '*.bak' | Where-Object { $_.LastWriteTime -lt $limite } | ForEach-Object {
    Escribir "Borrando respaldo antiguo $($_.Name)"
    Remove-Item $_.FullName
  }

  Escribir 'Respaldo terminado correctamente.'
  exit 0
}
catch {
  Escribir "ERROR: $($_.Exception.Message)"
  exit 1
}
