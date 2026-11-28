# =============================================================
#  Vigilar la luz (para la laptop del servidor de Minecraft)
#  Revisa cada 20 segundos si la laptop está conectada a la corriente. Si se desconecta
#  (se fue la luz), avisa en Discord; si vuelve, también; y si la batería baja de BATERIA_MINIMA, avisa
#  que el servidor se va a apagar.
#
#  A dónde avisa (llena al menos una de las dos opciones):
#   1) WEBHOOK_DISCORD: un webhook de un canal (Discord → Editar canal → Integraciones → Webhooks).
#      Recomendado: funciona aunque la PC del bot (rafael) también se haya apagado por el apagón.
#   2) BOTM_URL + AVISOS_TOKEN: manda el aviso a BotM (sale con el estilo del bot y puede mencionar un rol),
#      pero solo llega si la PC de BotM sigue encendida.
#  Si no hay internet en ese momento, guarda el aviso y lo reintenta hasta que salga.
#
#  Cómo usarlo en la laptop: copia este archivo, llena los valores de abajo y ejecútalo con
#     powershell -ExecutionPolicy Bypass -File vigilar-luz.ps1
#  (Para que arranque solo, ponlo en el Programador de tareas "Al iniciar sesión".)
# =============================================================

$EQUIPO          = $env:COMPUTERNAME          # nombre que sale en el aviso, p. ej. "Leonardo"
$WEBHOOK_DISCORD = ""                          # https://discord.com/api/webhooks/...
$BOTM_URL        = ""                          # p. ej. http://192.168.1.50:5000
$AVISOS_TOKEN    = ""                          # el mismo AVISOS_TOKEN del .env de BotM
$BATERIA_MINIMA  = 25                          # % con el que se avisa "batería baja"
$INTERVALO_SEG   = 20

function Get-Energia {
    $b = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $b) { return $null }
    # BatteryStatus 1 = descargándose (sin corriente); 2 en adelante = conectada / cargando
    [pscustomobject]@{ Conectada = ($b.BatteryStatus -ne 1); Bateria = [int]$b.EstimatedChargeRemaining }
}

function Send-Aviso($tipo, $texto, $bateria) {
    $ok = $false
    if ($WEBHOOK_DISCORD) {
        try {
            $body = @{ content = $texto; allowed_mentions = @{ parse = @() } } | ConvertTo-Json -Depth 4
            Invoke-RestMethod -Uri $WEBHOOK_DISCORD -Method Post -ContentType 'application/json; charset=utf-8' `
                -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 15 | Out-Null
            $ok = $true
        } catch { Write-Host "  No pude usar el webhook: $($_.Exception.Message)" }
    }
    if ($BOTM_URL -and $AVISOS_TOKEN) {
        try {
            $body = @{ tipo = $tipo; equipo = $EQUIPO; bateria = $bateria } | ConvertTo-Json
            Invoke-RestMethod -Uri "$($BOTM_URL.TrimEnd('/'))/hooks/aviso" -Method Post -ContentType 'application/json; charset=utf-8' `
                -Headers @{ Authorization = "Bearer $AVISOS_TOKEN" } -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 15 | Out-Null
            $ok = $true
        } catch { Write-Host "  No pude avisar a BotM: $($_.Exception.Message)" }
    }
    return $ok
}

if (-not $WEBHOOK_DISCORD -and -not ($BOTM_URL -and $AVISOS_TOKEN)) {
    Write-Host "Llena WEBHOOK_DISCORD, o BOTM_URL y AVISOS_TOKEN, al inicio de este archivo." -ForegroundColor Red
    exit 1
}
if (-not (Get-Energia)) {
    Write-Host "Esta computadora no tiene batería: no puedo saber si se fue la luz." -ForegroundColor Red
    exit 1
}

Write-Host "Vigilando la luz en $EQUIPO (Ctrl + C para salir)..."
$pendientes = New-Object System.Collections.ArrayList
$antes = Get-Energia
$avisoBateria = $false

while ($true) {
    Start-Sleep -Seconds $INTERVALO_SEG
    $ahora = Get-Energia
    if (-not $ahora) { continue }
    $hora = Get-Date -Format 'HH:mm'

    if ($antes.Conectada -and -not $ahora.Conectada) {
        [void]$pendientes.Add(@('apagon', "⚡🔴 **Se fue la luz** ($EQUIPO, $hora). El servidor sigue con batería: $($ahora.Bateria) %.", $ahora.Bateria))
    } elseif (-not $antes.Conectada -and $ahora.Conectada) {
        $avisoBateria = $false
        [void]$pendientes.Add(@('luz', "⚡🟢 **Volvió la luz** ($EQUIPO, $hora). Batería: $($ahora.Bateria) %.", $ahora.Bateria))
    }
    if (-not $ahora.Conectada -and $ahora.Bateria -le $BATERIA_MINIMA -and -not $avisoBateria) {
        $avisoBateria = $true
        [void]$pendientes.Add(@('bateria_baja', "🪫 **Batería baja** ($EQUIPO): $($ahora.Bateria) %. El servidor se va a apagar pronto; guarden y salgan.", $ahora.Bateria))
    }
    $antes = $ahora

    # Enviar lo pendiente en orden; si falla (sin internet), se reintenta en la próxima vuelta
    while ($pendientes.Count -gt 0) {
        $a = $pendientes[0]
        Write-Host "[$hora] Enviando aviso: $($a[0])"
        if (Send-Aviso $a[0] $a[1] $a[2]) { $pendientes.RemoveAt(0) } else { break }
    }
}
