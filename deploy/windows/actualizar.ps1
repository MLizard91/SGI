<#
  Actualiza el SGI en el servidor con la última versión de la rama indicada.
  Ejecutar en PowerShell como administrador:
    C:\SGI\deploy\windows\actualizar.ps1
  Pasos: respaldo -> git pull -> dependencias de la API -> compilar panel -> reiniciar servicio -> comprobar salud.
  Si cambió algo en database\ (scripts nuevos), revísalo y ejecútalo a mano en SSMS antes de continuar.
#>
param(
  [string]$Raiz = 'C:\SGI',
  [string]$Rama = 'main',
  [string]$Servicio = 'sgi-api',
  [string]$UrlSalud = 'http://127.0.0.1:4000/api/salud'
)

$ErrorActionPreference = 'Stop'
Set-Location $Raiz

Write-Output '1/6 Respaldo previo'
& "$Raiz\deploy\windows\respaldo.ps1"
if ($LASTEXITCODE -ne 0) { throw 'El respaldo falló; no se actualiza.' }

Write-Output "2/6 Descargando cambios de la rama $Rama"
$antes = git rev-parse HEAD
git fetch origin $Rama
git merge --ff-only "origin/$Rama"
if ($LASTEXITCODE -ne 0) { throw 'git no pudo actualizar (¿hay cambios locales en el servidor?).' }
$cambiosBd = git diff --name-only $antes HEAD -- database
if ($cambiosBd) {
  Write-Warning "Cambiaron scripts de base de datos: $cambiosBd"
  Write-Warning 'Revísalos y ejecútalos en SSMS antes de seguir.'
  Read-Host 'Presiona Enter cuando la base de datos esté lista'
}

Write-Output '3/6 Dependencias de la API'
Push-Location "$Raiz\backend"; npm ci --omit=dev; if ($LASTEXITCODE -ne 0) { throw 'npm ci (backend) falló' }; Pop-Location

Write-Output '4/6 Compilando el panel web'
Push-Location "$Raiz\web"; npm ci; npm run build; if ($LASTEXITCODE -ne 0) { throw 'La compilación del panel falló' }; Pop-Location

Write-Output '5/6 Reiniciando la API'
Restart-Service $Servicio

Write-Output '6/6 Comprobando'
Start-Sleep -Seconds 5
$salud = Invoke-RestMethod $UrlSalud
if (-not $salud.ok) { throw 'La API no respondió correctamente. Revisa C:\SGI\logs' }
Write-Output "Listo. Versión: $(git log -1 --format='%h %s')"
