# Guia do código da estação meteorológica

Este guia explica os arquivos do projeto e como uma leitura sai do simulador Java, passa pela calibração e chega às telas. Para instalar, executar e repetir a demonstração, consulte o [README](README.md).

## 1. Arquivos e responsabilidades

| Arquivo | Função |
| --- | --- |
| [index.html](index.html) | Estrutura das telas, formulários, navegação, diálogos e espaços para cartões, gráficos e mapas. |
| [css/estacao.css](css/estacao.css) | Cores, tipografia, cartões, estados e ajustes de layout para telas menores. |
| [ts/navegacao.ts](ts/navegacao.ts) | Lógica escrita em TypeScript. Contém autenticação, consultas, calibração, histórico, mapas, alarmes e manipulação da interface. |
| [js/navegacao.js](js/navegacao.js) | JavaScript gerado pelo compilador e executado pelo navegador. As alterações de lógica são feitas no TypeScript. |
| [package.json](package.json) e [package-lock.json](package-lock.json) | Declaram Bootstrap, jQuery e TypeScript e registram as versões instaladas. |
| [tsconfig.json](tsconfig.json) | Compila os arquivos de `ts/` para `js/`, com alvo ES2020 e verificação estrita. Impede a geração de JavaScript se houver erro de compilação. |
| [.npmrc](.npmrc) e [.gitattributes](.gitattributes) | Configuram a resolução de dependências pelo npm e a normalização de arquivos de texto pelo Git. |
| [assets/](assets/) | Ícones da estação para desktop e celular e a imagem de referência do mapa usada no protótipo. Os mapas interativos são carregados pelo Google Maps. |
| [scripts/testar-simulador.ps1](scripts/testar-simulador.ps1) | Compila e testa o simulador original sem precisar abrir o navegador. |
| [EstacaoMeteorologicaServer.java](../materiais/EstacaoMeteorologicaServer.java) | Backend acadêmico fornecido pelo professor. Fica na pasta irmã `materiais/`. |
| [README.md](README.md) e [ETAPAS.md](ETAPAS.md) | Instruções de execução e apresentação, checklist e resultados das verificações. |

`npm ci` instala as versões do lockfile. `npm run build` executa o compilador TypeScript. O HTML carrega, em ordem, o CSS do Bootstrap, o CSS próprio, o jQuery e o JavaScript compilado. Os dois scripts usam `defer`, então os elementos HTML já existem quando o código procura seus IDs.

## 2. HTML e CSS

O `index.html` reúne as sete telas em um único documento. Cada seção tem um atributo `data-pagina` que corresponde a um fragmento do endereço, como `#dashboard` ou `#mapa`. O TypeScript alterna o atributo `hidden` para mostrar a seção ativa. O login é a primeira tela para quem ainda não tem sessão.

| Tela ou elemento | Estrutura e uso |
| --- | --- |
| Cabeçalho e menu móvel | Links para as áreas da aplicação e botão de saída. No celular e em telas intermediárias, o botão **Menu** abre um diálogo nativo. |
| Dashboard | Atualização manual ou automática, editor de blocos e grade de cartões. A área de detalhes de cada cartão mostra medidor nativo, faixa, horário e valor bruto. |
| `template#modelo-sensor` | Estrutura reutilizada para os cartões. O código clona o modelo, identifica o canal e preenche o nome e os valores. |
| Análise temporal | Seletores de canais e período, botões para linhas, barras e área, gráfico em `canvas`, resumos e tabela expansível. |
| Mapa | Google Maps em um `iframe`, centralização, coordenadas de referência e resumo das leituras da estação. |
| Métricas e conversão | Grade dos 12 canais, opções de temperatura e opção de destacar a leitura bruta. |
| Alarmes | Lista de regras, histórico com filtro e diálogo para criar um alarme. |
| Administração | Um formulário para escrever parâmetros no Java, outro para calibração e visibilidade e um terceiro para a demonstração de senha. |
| Login | Formulário com usuário e senha e área para mensagens de autenticação. |

O Bootstrap fornece a grade responsiva, espaçamento, controles de formulário e classes utilitárias. O CSS próprio define as cores em `:root` e personaliza `.moldura`, `.painel`, `.btn-estacao`, `.estado-sensor` e as classes específicas de cada tela. As cores dos estados vêm acompanhadas de texto. As regras responsivas ajustam colunas, espaçamento e altura do mapa. O gráfico da Análise temporal pode rolar horizontalmente dentro do próprio painel em telas estreitas.

## 3. O simulador e o protocolo HTTP

O Java cria um `HttpServer` na porta 8080. Na inicialização, registra quatro caminhos e coloca sensores, sessões e configurações em mapas na memória. A aplicação usa jQuery em `consultar()` para fazer chamadas GET e interpretar a resposta como texto. No simulador, tanto sucessos quanto erros de aplicação chegam com HTTP 200. Por isso o código interpreta o corpo da resposta. Uma falha de conexão ou de tempo limite é tratada separadamente pelo navegador.

| Caminho | Parâmetros | Resposta esperada | Uso na interface |
| --- | --- | --- | --- |
| `/aut` | `usuario`, `senha` | Linha `1` seguida de `TOKEN=<uuid>` | Entrar e guardar o token da sessão. |
| `/get` | `token`, `sensor` | `v` seguido de um inteiro, como `v2048` | Consultar um canal por vez. |
| `/set` | `token`, `parametro`, `valor` | `1` | Gravar um parâmetro aceito pelo Java. |
| `/exit` | `token` | `1` | Invalidar o token no simulador. |

Os códigos são `-1` para credenciais incorretas, `-2` para autenticação incompleta, `-3` para sessão inválida, `-4` para canal inexistente ou ausente, `-5` para canal desabilitado, `-6` para parâmetro inexistente ou ausente e `-7` para valor inválido ou ausente.

No Java, `AuthHandler` valida as credenciais fixas e cria um UUID. `GetSensorHandler` confere o token e a habilitação do canal. `gerarValorSensor()` gera um inteiro de 0 a 4095 para os dez analógicos ou de 0 a 1 para os dois digitais. `SetConfigHandler` valida e grava um parâmetro em memória e `ExitHandler` remove o token. `queryToMap()` lê os parâmetros da URL e `enviarResposta()` devolve texto com cabeçalhos CORS. Reiniciar o Java limpa as sessões e restaura a configuração inicial.

## 4. TypeScript, do login à leitura

| Parte de `navegacao.ts` | O que faz |
| --- | --- |
| `ColecaoJQuery` e declaração de `$` | Tipam apenas a parte do jQuery usada no projeto. O jQuery vem do script carregado pelo HTML. |
| `paginas`, `mostrarPagina()` e `hashchange` | Associam os fragmentos da URL às seções, aplicam a proteção por token, atualizam o título e o item ativo e movem o foco ao navegar. |
| Eventos de login e saída | O login interpreta `TOKEN=`, guarda a sessão da aba e abre o Dashboard. Ao sair, o navegador limpa a sessão e usa `/exit` para encerrar a sessão no Java. |
| `limparSessao()` | Limpa token, dados da leitura, histórico, alarmes e personalização local. Também é usada quando o simulador retorna `-3`. |
| `lerSensores()` | Consulta os 12 canais em sequência, valida o formato e a faixa bruta, grava amostras válidas e atualiza as partes visíveis da interface. |
| `ajustarAtualizacaoAutomatica()` | Configura a consulta a cada 10 segundos quando a opção está marcada e o Dashboard está aberto. A variável `lendo` impede dois ciclos simultâneos. |
| `indicarEstado()` e `indicarConsulta()` | Atualizam as etiquetas dos sensores e as mensagens que descrevem o andamento ou o resultado da consulta. |

A consulta ao canal analógico tem este percurso:

1. O Java responde, por exemplo, `v2048`. O código extrai e valida o número.
2. `lerSensores()` guarda o inteiro em `canal.bruto` e no grupo de leituras do histórico.
3. `atualizarCartao()` usa a configuração atual para calcular a grandeza, formatar a unidade e ajustar o medidor.
4. O mapa, o Dashboard e a página de métricas reutilizam os dados já coletados. O histórico recalcula a exibição a partir dos inteiros guardados.
5. Se houver falha no meio do ciclo, os canais já confirmados ficam atualizados. Os canais sem resposta conservam a última amostra disponível, identificada como **Leitura antiga** com o horário. Uma resposta explícita de canal desabilitado retira o valor atual do cartão.

## 5. Conversão, calibração e representação

`nomesPadrao` liga os IDs do protocolo, como `a1`, aos nomes, unidades e faixas ilustrativas. `codigoCanal()` formata esse ID na interface, por exemplo `A01`. `Calibracao` descreve os campos editáveis de cada canal. `calibracaoPadrao()` fornece os valores iniciais e `escala()` calcula os limites do medidor e dos eixos após aplicar ganho e offset.

```text
convertido = mínimo + (bruto / 4095) × (máximo − mínimo)
calibrado  = convertido × ganho + offset
```

Por exemplo, A01 tem escala de −10 a 50 °C. Uma amostra bruta de 2048 fica próxima de 20 °C. Com ganho 1,1 e offset −2, o valor calibrado também fica próximo de 20 °C. O código mantém a precisão no cálculo e arredonda para uma casa decimal ao exibir. Nos digitais, `grandeza()` usa o bit recebido ou, com inversão, calcula `1 − bit`. `textoGrandeza()` aplica o rótulo configurado para o estado 0 ou 1.

| Função | Responsabilidade |
| --- | --- |
| `converter()` e `grandeza()` | Interpolam os analógicos, aplicam ganho e offset ou calculam o estado lógico do digital. |
| `atualizarCartao()` | Exibe nome, faixa, leitura calibrada, medidor e valor bruto. |
| `lerCalibracao()` e `erroCalibracao()` | Leem o formulário e validam nome, unidade ou rótulos, números finitos e uma faixa válida com mínimo menor que máximo e ganho diferente de zero. |
| `mostrarCalibracao()` e `atualizarPrevia()` | Carregam os campos do canal e aplicam as entradas à última leitura para mostrar a prévia. |
| Eventos de salvar e restaurar | Salvam alterações locais ou restauram a configuração inicial do canal, preservando a visibilidade ao restaurar. |

## 6. Dashboard, histórico, mapa, métricas e alarmes

### Dashboard e personalização

`blocosPadrao` define a ordem inicial com A01, A02, A03 e D01 no topo, gráfico e medidor de A01 no meio e mapa, A04 e A08 abaixo. Todos os canais são consultados mesmo que seu bloco esteja oculto. `aplicarBlocos()` monta a grade na ordem pedida. `atualizarEditor()` lista blocos disponíveis, atualiza os controles de ordem e mostra a mensagem de painel vazio. Os botões de edição movem ou removem os elementos HTML. `salvarPainel()` grava calibração e ordem da grade na sessão da aba.

`atualizarResumoPainel()` atualiza o medidor semicircular e os nomes e limites conforme a calibração de A01. `desenharHistoricoPainel()` posiciona as amostras de A01 pelo horário em um eixo de 24 horas. O espaço anterior às amostras representa um período ainda sem coleta. O bloco de mapa usa a mesma localização de referência da tela Mapa.

### Análise temporal

`historico` contém até 30 grupos de amostras brutas, cada um com horário e valores por ID. `atualizarNomes()` mantém os seletores alinhados aos nomes e unidades configurados. `desenharGrafico()` filtra as amostras pelo período de 1, 6 ou 24 horas e recalcula os valores. O eixo horizontal representa o horário real. A série principal usa o eixo vertical à esquerda. A série comparativa usa o eixo à direita, com cor, unidade e escala próprias. O código desenha linhas, barras ou áreas em Canvas, interrompe trechos com lacunas e gera a tabela e os resumos de média, mínimo e máximo. Para um canal digital, a média representa o percentual de amostras no estado 1.

### Mapa

`atualizarMapa()` mostra disponibilidade da conexão, horário da última leitura, quantidade de canais disponíveis e as grandezas de A01, A02 e A08. Em caso de falha, a interface identifica valores antigos. **Centralizar estação** reaplica o endereço original do `iframe`, com o ponto de referência. As coordenadas e a altitude vêm do protótipo. A conectividade mostrada no painel vem das consultas ao Java.

### Métricas e conversão

`mostrarMetricas()` preenche os 12 cartões, inclusive dos canais ocultos no Dashboard. O seletor de unidade atua nos canais configurados em °C. Para Fahrenheit, aplica `°F = °C × 9 ÷ 5 + 32`. Para Kelvin, aplica `K = °C + 273,15`. **Valores brutos** coloca o inteiro recebido em destaque. Essas escolhas são de apresentação na tela de Métricas.

### Alarmes

O formulário cria regras locais com nome, canal, condição e limite. `avaliarAlarmes()` usa apenas amostras recebidas na rodada e a unidade configurada no canal. Quando uma regra passa de normal para ativa, guarda um **Disparo**. Quando retorna ao normal, guarda **Normalizado**. Repetir a mesma condição em várias leituras mantém o estado sem duplicar eventos. Se a unidade do canal mudar, a regra fica sem avaliação enquanto houver divergência. `mostrarAlarmes()` renderiza a lista e filtra até 100 eventos mantidos na memória da página.

## 7. Administração e duração dos dados

`listarParametros()` e `mostrarParametro()` montam os campos permitidos para a estação ou o canal. O formulário chama `/set` e só mostra confirmação após receber `1`. As chaves de habilitação distinguem maiúsculas de minúsculas: `a1Enable` é analógica e `d1enable` é digital. O simulador oferece escrita de parâmetros. A interface exibe o valor inicial de referência ou o último valor confirmado na execução atual. O formulário de definição de senha apenas demonstra validação e confirmação.

| Informação | Onde fica | Quando é descartada |
| --- | --- | --- |
| Token, calibração, visibilidade e ordem dos blocos | `sessionStorage` da aba | Ao encerrar a sessão. Sobrevivem ao recarregamento da mesma aba. |
| Últimas leituras, histórico, regras e eventos de alarmes | Memória da página | Ao sair ou recarregar. |
| Tokens e parâmetros escritos via `/set` | Memória do processo Java | O logout remove o token correspondente. O reinício do Java apaga os tokens e restaura os parâmetros iniciais. |

Ocultar um cartão altera o Dashboard. Para parar a leitura do canal, use **Habilitação** no formulário que comunica com o Java. As escalas são convenções ilustrativas e as leituras dependem do simulador. O Google Maps precisa de acesso à internet.

## 8. Compilação e testes

- Execute `npm run build` para verificar o TypeScript e atualizar o JavaScript gerado.
- Com a porta 8080 livre, execute `pwsh -NoProfile -File scripts/testar-simulador.ps1`. O script compila o Java em uma pasta temporária, inicia o servidor, testa os quatro comandos e os códigos de retorno, checa as faixas dos 12 canais, verifica a desabilitação de um canal e confirma o efeito do logout e do reinício. Ao final, encerra o processo que iniciou e limpa a pasta temporária.
- Para conferir a interface, inicie o servidor e siga o roteiro do [README](README.md). O fluxo mais curto passa por login, leitura, calibração de A01, comparação no gráfico, criação de alarme e logout.
