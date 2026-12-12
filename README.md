# Estação Meteorológica

Projeto de Programação para a Web I do IFBA. A versão atual inclui as telas-base e a navegação da prévia.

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
├── node_modules/              # Gerada por npm ci
├── scripts/
│   └── testar-simulador.ps1
├── ts/
│   └── navegacao.ts
├── .gitattributes
├── .gitignore                 # Regras locais de exclusão
├── .npmrc
├── CONTEXTO.md                # Documento local ignorado pelo Git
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

O Dashboard abre por padrão. Use a barra superior no desktop ou o botão **Menu** no celular para acessar Análise temporal, Mapa, Administração e a prévia do login. Use **Abrir prévia do dashboard** para voltar pelo login. O mapa exibe a imagem ilustrativa do Figma. A autenticação, a coleta de leituras e as demais integrações pertencem às próximas etapas.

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
