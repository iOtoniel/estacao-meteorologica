# Estação Meteorológica

Projeto de Programação para a Web I do IFBA. A aplicação autentica no simulador Java e converte as leituras brutas dos 12 canais em grandezas simuladas.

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

Entre com o usuário `admin` e a senha `123456` definidos pelo simulador. O Dashboard consulta os 12 canais ao abrir. Os quatro cartões da primeira linha são:

| Canal | Grandeza simulada | Escala inicial |
| --- | --- | --- |
| A01 | Temperatura | −10 a 50 °C |
| A02 | Umidade relativa | 0 a 100% |
| A03 | Pressão atmosférica | 850 a 1050 hPa |
| D01 | Precipitação | 0 = Não detectado, 1 = Detectado |

A segunda linha mostra o histórico das últimas 24 horas e o medidor de A01. A terceira reúne o mapa, a radiação solar (A04) e a velocidade do vento (A08). O gráfico de 24 horas usa somente as amostras coletadas na página dentro desse período.

Use **Atualizar leituras** ou ligue **Atualização automática a cada 10 s**. Cada cartão mostra a grandeza, o medidor, o horário e o valor bruto retornado pelo Java. Se houver falha de comunicação, a última amostra dos canais sem resposta fica marcada como **Leitura antiga**. Canais desabilitados ou sem leitura válida exibem a situação correspondente.

## Calibração e visibilidade

Em **Administração → Sensores no painel**, escolha um dos 12 canais. Nos analógicos, configure nome, unidade, limites da escala, ganho e offset. A prévia aplica os campos à última amostra recebida. Os campos aceitam números finitos, mínimo menor que máximo e ganho diferente de zero, com uma escala calibrada válida:

```text
convertido = mínimo + (bruto / 4095) × (máximo − mínimo)
calibrado = convertido × ganho + offset
```

Os cartões analógicos exibem uma casa decimal. Os medidores usam os limites calibrados. Nos digitais, defina os rótulos de 0 e 1. Com inversão ativa, o estado exibido é 1 menos o bit recebido. **Restaurar padrão** repõe os valores e rótulos iniciais do canal selecionado.

Marque **Exibir no Dashboard** e salve para mudar a visibilidade. O modo **Editar blocos** também permite adicionar, remover e mover cartões. Para impedir a leitura no Java, use separadamente **Configuração da estação e dos sensores → Habilitação**. A visibilidade, a ordem e a calibração sobrevivem ao recarregamento da aba na mesma sessão e são removidas ao sair. As escalas iniciais dos canais adicionais são convenções ilustrativas da interface.

## Roteiro de apresentação

1. Entre e mostre os quatro cartões iniciais. Atualize as leituras e abra **Análise temporal** para comparar um canal com outro em linhas ou barras.
2. Ajuste ganho ou offset de A01. Compare a prévia, o cartão e as amostras já coletadas. O histórico mantém até 30 consultas brutas em memória e recalcula a exibição com a configuração atual. A comparação usa um eixo identificado para cada série, sem misturar as unidades. Selecione o período de 1, 6 ou 24 horas e alterne entre linhas, barras e área. A tabela mantém as unidades e os rótulos, e o resumo mostra média, mínimo e máximo. O histórico é descartado ao sair ou recarregar.
3. Exiba A04, mova seu bloco e oculte A02. Depois, desabilite A01 pelo formulário do simulador e mostre a diferença. Reabilite o canal ao terminar.
4. Abra o Mapa para ver a localização de referência, a conectividade, a última leitura e o resumo da estação. Use **Centralizar estação** para voltar ao ponto de referência. O Google Maps precisa de internet. Finalize com **Sair**.

A conversão e a calibração são ilustrativas e ocorrem no navegador. O Java simula as leituras e o efeito da habilitação. A mudança de senha é demonstrativa. Endereço LoRa, NTP, tipo e intervalo são escritos em memória no Java.

## Métricas e alarmes

**Métricas e conversão** exibe os 12 canais, independentemente dos blocos visíveis no Dashboard. Selecione Celsius, Fahrenheit ou Kelvin para converter os canais calibrados em °C nessa tela. A opção **Valores brutos** põe a leitura do simulador em destaque.

Em **Alarmes**, configure um limite por canal e use **Atualizar leituras** para avaliar as regras. O histórico registra **Disparo** e **Normalizado** quando o estado muda. O filtro permite ver cada tipo de evento. Os limites usam a unidade calibrada do canal e o histórico mantém até 100 eventos em memória. As regras e eventos são descartados ao sair ou recarregar a página.

## Validação da calibração

A compilação passou com `npm run build`. No Chrome com o Java original, foram conferidos os quatro cartões padrão, as faixas, a prévia de calibração, os limites inválidos, ganho e offset, restauração, inversão digital e recálculo do histórico. Também foram conferidos inclusão e reordenação de blocos, persistência na aba, ocultação independente da habilitação, canal desabilitado, falha de comunicação, recuperação e layout a 320 px.

Os sete quesitos continuam cobertos por medidores calibrados, administração com senha demonstrativa, HTML/CSS/Bootstrap/jQuery/TypeScript compilado, valores instantâneos em texto, Google Maps, componentes de navegação e blocos personalizáveis.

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
