# Etapas de desenvolvimento

Cada etapa começa após autorização do usuário. Ao concluí-la, registrar o que foi feito, os arquivos afetados, como verificar e o que ficou pendente. Os números dos quesitos seguem a tabela do [CONTEXTO.md](CONTEXTO.md).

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

## Checklist

- [x] **1. Análise, documentação e estruturação.** Ler os três PDFs e o Java completos, cruzar a rubrica com o protocolo, registrar a referência Figma e criar a estrutura inicial. Verificar a presença dos dois Markdown e dos quatro diretórios e conferir os originais.
- [x] **2. Execução e testes do simulador Java.** Conferir a disponibilidade do JDK e a porta 8080. Compilar respeitando o pacote, com a saída de compilação separada dos originais. Executar localmente. Validar os quatro comandos, todos os erros de `-1` a `-7`, os limites das leituras, a desabilitação de um canal e a invalidação do token após logout. Verificar o que se perde ao reiniciar.
- [x] **3. Estrutura visual e navegação.** Consultar os quadros desktop e mobile do Figma, preparar HTML5, Bootstrap e CSS, integrar jQuery e preparar a compilação de TypeScript. Montar barras de título e menus para o escopo da avaliação. Conferir navegação e layout em desktop e celular. Quesitos 3 e 6.
- [x] **4. Autenticação e gerenciamento da sessão.** Integrar `/aut` e `/exit`. Guardar somente o token necessário à sessão do cliente. Validar login, campos obrigatórios, credenciais incorretas, retorno sem sessão e logout.
- [x] **5. Comunicação HTTP e leitura dos sensores.** Integrar `/get` via jQuery e interpretar as respostas textuais. Ler canais analógicos e digitais e mostrar estados de canal indisponível, falha de rede e sessão inválida. Evitar consultas sobrepostas no mesmo ciclo.
- [x] **6. Dashboard com informações numéricas e medidores.** Apresentar valor bruto simulado, identificação do canal e horário da leitura coletada. Representar a faixa analógica e os estados digitais com medidor ou barras. Conferir limites, ausência de amostra e atualização. Quesitos 1 e 4.
- [x] **7. Gráficos históricos individuais e comparativos.** Acumular amostras com horário no cliente. Plotar uma série individual e séries de canais sobrepostas no mesmo intervalo, com legenda e escala apropriadas. Incluir a representação temporal em barras prevista no enunciado e conferir lacunas e histórico vazio.
- [x] **8. Integração com Google Maps.** Exibir um bloco de mapa com localização de referência identificada. Verificar o marcador ou ponto exibido, a adaptação ao celular e o estado de indisponibilidade. Quesito 5.
- [x] **9. Personalização dos blocos.** Incluir, mover e remover blocos em qualquer ordem. Conferir a edição com mouse, teclado e toque conforme os controles implementados, inclusive com a lista vazia. Quesito 7.
- [x] **10. Área administrativa.** Integrar os parâmetros efetivamente aceitos por `/set`. Testar validação, retorno e efeito da ativação de canais. Demonstrar a definição de senha com indicação explícita de que ela é ilustrativa. Quesitos 2 e 6.
- [x] **11. Revisão visual, responsividade e erros.** Comparar com os quadros do Figma. Conferir tamanhos de tela, navegação por teclado, legibilidade e mensagens de carregamento, erro ou ausência de dados. Verificar a identificação de amostras simuladas e recursos demonstrativos.
- [x] **12. Testes finais e documentação da entrega.** Validar os sete quesitos em execução local, do login ao logout. Conferir a compilação do TypeScript, as instruções de execução, a preservação dos originais e as instruções para apresentação.

## Verificações realizadas

- Etapa 2 com JDK 25.0.5.0.2. Compilação em pasta temporária, quatro comandos testados, erros de -1 a -7 conferidos e 48 amostras dos 12 canais dentro das faixas. O logout invalidou o token usado e manteve a outra sessão. O reinício invalidou o token restante e restaurou o estado inicial de habilitação de a1. O Java não expõe uma leitura dos demais parâmetros de configuração para conferência após reiniciar.
- Etapa 3 com instalação limpa e compilação via npm. As cinco telas foram verificadas no Chrome a 1280, 768, 390 e 320 px, incluindo menu móvel, navegação pelo histórico do navegador, foco e ausência de rolagem horizontal. Durante essa etapa, o mapa era ilustrativo e os espaços de leitura mostravam o estado sem amostras.

- Etapas 4 a 6 verificadas no Chrome com o Java em execução. Foram testados os campos obrigatórios, as credenciais incorretas, a proteção das telas, a recarga da aba, os 12 canais com medidores, o canal desabilitado, o logout, o token inválido e a falha de conexão.

As instruções para abrir a interface e repetir o teste Java estão no [README.md](README.md).

- Etapas 7 a 12 verificadas no Chrome com o Java local. O teste cobriu séries individuais e comparativas, linhas, barras, lacuna de canal desabilitado, os 14 blocos removíveis, reordenação por teclado, inclusão depois de esvaziar o painel, gravação via /set e validação demonstrativa de senha. O mapa incorporado respondeu HTTP 200. O fluxo foi verificado em 1280, 768, 390 e 320 px. A compilação TypeScript passou e os materiais originais mantiveram os hashes.

## Pendência da entrega

- [ ] Anexar o link de compartilhamento do prompt utilizado com IA, exigido pelo enunciado.
