# Estação Meteorológica

Projeto de Programação para a Web I do IFBA. A aplicação autentica no simulador Java e apresenta as leituras brutas dos 12 canais.

## Estrutura do projeto

```text
estacao-meteorologica/
├── assets/
│   ├── estacao-mobile.svg
│   ├── estacao.svg
│   └── mapa-referencia.png
├── css/
│   └── estacao.css
├── js/
│   └── navegacao.js           # Gerado pelo compilador TypeScript
├── scripts/
│   └── testar-simulador.ps1
├── ts/
│   └── navegacao.ts
├── .gitattributes
├── .npmrc
├── ETAPAS.md
├── README.md
├── index.html
├── package-lock.json
├── package.json
└── tsconfig.json
```

## Interface

Com Node.js e npm instalados, execute na pasta `estacao-meteorologica`:

```powershell
npm ci
npm run build
Start-Process (Resolve-Path index.html)
```

O npm instala o CSS do Bootstrap, o jQuery e o compilador TypeScript. O build escreve `js/navegacao.js` a partir de `ts/navegacao.ts`. Depois da instalação, o navegador carrega esses recursos localmente.

Para manter o simulador ativo, execute em outro terminal na mesma pasta:

```powershell
$saida = Join-Path ([IO.Path]::GetTempPath()) ('estacao-pw1-' + [guid]::NewGuid())
javac -encoding UTF-8 -d $saida ../materiais/EstacaoMeteorologicaServer.java
java -cp $saida pw1.simuladorestacaometeorologica.EstacaoMeteorologicaServer
```

Entre com o usuário `admin` e a senha `123456` definidos pelo simulador. O Dashboard consulta os 12 canais ao abrir. Use **Atualizar leituras** para repetir a consulta e **Sair** para encerrar a sessão. Cada cartão indica o valor bruto, a faixa, o horário local da consulta e uma barra de nível. O token fica na sessão da aba e a senha não é salva no navegador.

## Roteiro de apresentação

1. Entre na aplicação e mostre os cartões dos canais. Os números e medidores representam valores brutos simulados. O canal a1 também exibe uma temperatura ilustrativa em °C, calculada por valor bruto × 50 ÷ 4095. A escala de 0 a 50 °C foi escolhida para a demonstração. Os gráficos e o medidor continuam usando a leitura bruta.
2. Clique em **Atualizar leituras** duas vezes e abra **Análise temporal**. Escolha um canal, adicione uma comparação e alterne entre linhas e barras. Ao comparar, o gráfico usa o percentual da faixa de cada canal. A tabela mostra os valores brutos. O histórico guarda até 30 consultas em memória e é descartado ao sair ou recarregar.
3. Abra **Mapa** para ver a localização de referência no Google Maps. A visualização precisa de internet. O link **Abrir no Google Maps** dá acesso direto ao mesmo ponto.
4. No Dashboard, abra **Editar blocos**. Use as setas para mover, **Remover** para retirar e **Adicionar bloco** para recolocar. A ordem vale até recarregar a página.
5. Em **Administração**, escolha o canal a1 e o parâmetro **Habilitação**. Salve 0, volte ao Dashboard e mostre o canal desabilitado. Salve 1 para reabilitá-lo. A interface mostra os valores padrão ou os últimos valores confirmados na sessão. O Java só oferece escrita de configurações.
6. Demonstre a validação de senha na administração e finalize com **Sair**. A mudança de senha é ilustrativa. Endereço LoRa, NTP, tipo e intervalo são gravados em memória no Java, que simula o efeito da habilitação sobre as leituras.

## Entrega

Inclua o código e o link do prompt utilizado com IA, conforme o enunciado. Os materiais do professor ficam na pasta irmã usada pelo simulador.

## Testar o simulador

Com PowerShell 7, um JDK instalado e a porta 8080 livre, execute na pasta `estacao-meteorologica`:

```powershell
pwsh -NoProfile -File scripts/testar-simulador.ps1
```

Se o Java do PATH apontar para um redirecionador que não responde, use `-JdkBin` para informar a pasta `bin` do JDK:

```powershell
pwsh -NoProfile -File scripts/testar-simulador.ps1 -JdkBin 'C:/Program Files/Java/jdk-25.0.5.0.2/bin'
```

O script compila o Java original de `../materiais/` em uma pasta temporária, testa os quatro comandos e reinicia o processo para verificar o comportamento das sessões e dos sensores. Ao terminar, encerra o simulador iniciado pelo teste.
