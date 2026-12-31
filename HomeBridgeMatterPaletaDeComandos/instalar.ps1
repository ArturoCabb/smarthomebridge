# Compila la extension en Release e instala una copia fija, sin Visual Studio.
# Requiere el SDK de .NET 10 y el modo de desarrollador de Windows.
param(
    [string]$Destino = "$HOME\Apps\SmartHomeCmdPal",
    [switch]$SinRegistrar   # solo compila y copia
)
$ErrorActionPreference = 'Stop'

$nombre = 'HomeBridgeMatterPaletaDeComandos'
$proyecto = Join-Path $PSScriptRoot $nombre
$salida = Join-Path $proyecto 'bin\x64\Release\net10.0-windows10.0.26100.0\win-x64'

dotnet build "$proyecto\$nombre.csproj" -c Release -p:Platform=x64 -r win-x64 -p:PublishTrimmed=false
if ($LASTEXITCODE -ne 0) { throw 'La compilacion fallo; no se instalo nada.' }

# la extension abierta bloquea sus archivos
Get-Process $nombre -ErrorAction SilentlyContinue | Where-Object Path -like "$Destino\*" | Stop-Process -Force

if (Test-Path $Destino) {
    # solo se borra una carpeta que este script haya creado antes
    if (-not (Test-Path "$Destino\$nombre.exe")) { throw "$Destino no parece una instalacion anterior; elige otra carpeta." }
}

$anterior = Get-AppxPackage $nombre
if ($anterior -and -not $SinRegistrar) {
    Get-Process $nombre -ErrorAction SilentlyContinue | Stop-Process -Force
    Remove-AppxPackage $anterior.PackageFullName -PreserveApplicationData   # conserva los ajustes
}

if (Test-Path $Destino) { Remove-Item $Destino -Recurse -Force }
New-Item -ItemType Directory -Force $Destino | Out-Null
Copy-Item "$salida\*" $Destino -Recurse -Force -Exclude 'AppX'
Copy-Item "$proyecto\Assets" $Destino -Recurse -Force
New-Item -ItemType Directory -Force "$Destino\Public" | Out-Null

if ($SinRegistrar) { Write-Host "Copiado en $Destino (sin registrar)."; return }

Add-AppxPackage -Register "$Destino\AppxManifest.xml"
Write-Host "Instalada en $Destino. En la paleta de comandos ejecuta 'Reload'."
