param([string]$JdkBin)
$ErrorActionPreference = 'Stop'
$java = if ($JdkBin) { Join-Path $JdkBin 'java.exe' } else { (Get-Command java.exe).Source }
$javac = if ($JdkBin) { Join-Path $JdkBin 'javac.exe' } else { (Get-Command javac.exe).Source }
$source = Join-Path $PSScriptRoot '../../materiais/EstacaoMeteorologicaServer.java'
$build = Join-Path ([IO.Path]::GetTempPath()) ('pw1-java-' + [guid]::NewGuid())
$processo = $null
$url = 'http://127.0.0.1:8080'

function Consultar($caminho) {
    $resposta = Invoke-WebRequest -Uri "$url$caminho" -TimeoutSec 3
    if ($resposta.StatusCode -ne 200 -or $resposta.Headers['Access-Control-Allow-Origin'] -ne '*') {
        throw 'Status ou cabeçalho CORS inesperado.'
    }
    if ($resposta.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($resposta.Content) } else { $resposta.Content }
}

function Conferir($descricao, $padrao, $valor) {
    if ($valor -cnotmatch $padrao) { throw "$descricao recebeu '$valor'." }
    Write-Host "OK $descricao"
}

function Entrar {
    $corpo = Consultar '/aut?usuario=admin&senha=123456'
    if ($corpo -cnotmatch '^1\r?\nTOKEN=([0-9a-f-]{36})$') { throw 'Resposta de login inválida.' }
    $Matches[1]
}

function Iniciar {
    $registro = Join-Path $build 'servidor.log'
    $script:processo = Start-Process -FilePath $java -ArgumentList @('-cp', ('"' + $build + '"'), 'pw1.simuladorestacaometeorologica.EstacaoMeteorologicaServer') -PassThru -WindowStyle Hidden -RedirectStandardError $registro
    for ($tentativa = 0; $tentativa -lt 20; $tentativa++) {
        if ($processo.HasExited) { throw (Get-Content -Raw $registro) }
        try { if ((Consultar '/aut') -ceq '-2') { return } } catch {}
        Start-Sleep -Milliseconds 200
    }
    throw 'O simulador não respondeu na porta 8080.'
}

function Encerrar {
    if ($processo -and -not $processo.HasExited) {
        Stop-Process -Id $processo.Id
        $processo.WaitForExit()
    }
}

$porta = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 8080)
try { $porta.Start() } finally { $porta.Stop() }

New-Item -ItemType Directory -Path $build | Out-Null
try {
    & $javac -encoding UTF-8 -d $build $source
    if ($LASTEXITCODE -ne 0) { throw 'Falha de compilação.' }

    Iniciar
    Conferir 'credenciais incorretas' '^-1$' (Consultar '/aut?usuario=admin&senha=errada')
    Conferir 'credenciais incompletas' '^-2$' (Consultar '/aut?usuario=admin')
    $token = Entrar
    $outro = Entrar
    Conferir 'sessões distintas' '^True$' ($token -cne $outro)
    Conferir 'leitura sem sessão' '^-3$' (Consultar '/get?sensor=a1')
    Conferir 'sensor inexistente' '^-4$' (Consultar "/get?token=$token&sensor=a11")

    $sensores = @(1..10 | ForEach-Object { "a$_" }) + @('d1', 'd2')
    foreach ($sensor in $sensores) {
        $maximo = if ($sensor.StartsWith('a')) { 4095 } else { 1 }
        foreach ($tentativa in 1..4) {
            $valor = Consultar "/get?token=$token&sensor=$sensor"
            if ($valor -cnotmatch '^v(\d+)$' -or [int]$Matches[1] -gt $maximo) {
                throw "Leitura fora da faixa em ${sensor}: $valor"
            }
        }
    }
    Write-Host 'OK 48 amostras dos 12 canais dentro das faixas'

    Conferir 'gravação sem sessão' '^-3$' (Consultar '/set?parametro=a1Enable&valor=0')
    Conferir 'parâmetro inexistente' '^-6$' (Consultar "/set?token=$token&parametro=a1enable&valor=0")
    Conferir 'valor inválido' '^-7$' (Consultar "/set?token=$token&parametro=a1Enable&valor=2")
    Conferir 'gravação da frequência' '^1$' (Consultar "/set?token=$token&parametro=a1freq&valor=10")
    Conferir 'desabilitação do canal' '^1$' (Consultar "/set?token=$token&parametro=a1Enable&valor=0")
    Conferir 'canal desabilitado' '^-5$' (Consultar "/get?token=$outro&sensor=a1")
    Conferir 'logout sem sessão' '^-3$' (Consultar '/exit')
    Conferir 'logout' '^1$' (Consultar "/exit?token=$token")
    Conferir 'token invalidado no logout' '^-3$' (Consultar "/get?token=$token&sensor=a1")
    Conferir 'outra sessão continua ativa' '^v[01]$' (Consultar "/get?token=$outro&sensor=d1")

    Encerrar
    Iniciar
    Conferir 'token invalidado no reinício' '^-3$' (Consultar "/get?token=$outro&sensor=a1")
    $novo = Entrar
    Conferir 'canal volta a ficar habilitado' '^v\d+$' (Consultar "/get?token=$novo&sensor=a1")
} finally {
    Encerrar
    # A pasta temporária foi criada exclusivamente por este script, com nome único.
    $caminho = [IO.Path]::GetFullPath($build)
    $base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
    if ([IO.Path]::GetDirectoryName($caminho) -eq $base.TrimEnd('\', '/') -and (Split-Path -Leaf $caminho) -match '^pw1-java-[0-9a-f-]{36}$') {
        Remove-Item -LiteralPath $caminho -Recurse -Force
    }
}
