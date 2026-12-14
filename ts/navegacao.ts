// Navegação, sessão e consultas ao simulador.
interface ColecaoJQuery extends Iterable<HTMLElement> {
  attr(nome: string): string | undefined;
  attr(nome: string, valor: string): ColecaoJQuery;
  removeAttr(nome: string): ColecaoJQuery;
  on(evento: string, acao: () => void): ColecaoJQuery;
}

declare const $: {
  (seletor: string | HTMLElement): ColecaoJQuery;
  ajax(opcoes: {
    url: string;
    data: Record<string, string>;
    dataType: "text";
    timeout: number;
  }): PromiseLike<string>;
};

const paginas = new Map(
  Array.from(document.querySelectorAll<HTMLElement>("[data-pagina]"), (pagina) => [
    pagina.dataset.pagina!,
    pagina,
  ]),
);
const cabecalho = document.querySelector<HTMLElement>("#cabecalho")!;
const menu = document.querySelector<HTMLDialogElement>("#menu-mobile")!;
const botaoMenu = document.querySelector<HTMLButtonElement>("#abrir-menu")!;
const links = $("#cabecalho a[href^='#'], #menu-mobile a[href^='#']");
const endereco = "http://localhost:8080";
const chaveSessao = "estacao.token";
let token = sessionStorage.getItem(chaveSessao);
let lendo = false;

const formulario = document.querySelector<HTMLFormElement>("#form-login")!;
const usuario = document.querySelector<HTMLInputElement>("#usuario")!;
const senha = document.querySelector<HTMLInputElement>("#senha")!;
const entrar = document.querySelector<HTMLButtonElement>("#entrar")!;
const mensagem = document.querySelector<HTMLElement>("#mensagem-login")!;
const atualizar = document.querySelector<HTMLButtonElement>("#atualizar")!;
const estado = document.querySelector<HTMLElement>("#estado-leituras")!;
const grade = document.querySelector<HTMLElement>("#sensores")!;
const modelo = document.querySelector<HTMLTemplateElement>("#modelo-sensor")!;

const canais = [
  ...Array.from({ length: 10 }, (_, i) => "a" + (i + 1)),
  "d1", "d2",
].map((id) => {
  const cartao = modelo.content.cloneNode(true) as DocumentFragment;
  const maximo = id.startsWith("a") ? 4095 : 1;
  cartao.querySelector("h2")!.textContent = "Canal " + id;
  cartao.querySelector(".faixa-sensor")!.textContent = "Faixa bruta: 0 a " + maximo;
  const valor = cartao.querySelector<HTMLElement>(".valor")!;
  const hora = cartao.querySelector<HTMLElement>(".hora-sensor")!;
  const barra = cartao.querySelector<HTMLMeterElement>("meter")!;
  barra.max = maximo;
  barra.setAttribute("aria-label", "Nível bruto do canal " + id);
  cartao.firstElementChild!.setAttribute("data-bloco", id);
  const temperatura = cartao.querySelector<HTMLElement>(".temperatura-simulada")!;
  grade.insertBefore(cartao, grade.querySelector('[data-bloco="mapa"]'));
  temperatura.hidden = id !== "a1";
  return { id, maximo, valor, hora, barra, temperatura };
});

// Os códigos de sucesso e erro vêm no corpo de texto do HTTP.
async function consultar(caminho: string, dados: Record<string, string>): Promise<string> {
  return (await $.ajax({ url: endereco + caminho, data: dados, dataType: "text", timeout: 4000 })).trim();
}

function limparSessao(aviso: string): void {
  token = null;
  sessionStorage.removeItem(chaveSessao);
  for (const canal of canais) {
    canal.valor.textContent = "—";
    canal.temperatura.textContent = "";
    canal.hora.textContent = "Sem leitura";
    canal.barra.hidden = true;
  }
  historico.length = 0;
  valoresEnviados.clear();
  listarParametros();
  formularioSenhaDemo.reset();
  estadoSenhaDemo.textContent = "";
  estado.textContent = "Nenhuma consulta realizada.";
  mensagem.textContent = aviso;
  if (menu.open) menu.close();
  mostrarPagina("login", true);
}

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (entrar.disabled) return;
  const nome = usuario.value.trim();
  const segredo = senha.value;
  if (!nome || !segredo.trim() || /[&=]/.test(nome + segredo)) {
    mensagem.textContent = "Preencha usuário e senha sem os caracteres & e =.";
    return;
  }

  entrar.disabled = true;
  senha.value = "";
  mensagem.textContent = "Entrando…";
  try {
    const resposta = await consultar("/aut", { usuario: nome, senha: segredo });
    const sessao = /^1\r?\nTOKEN=([\da-f-]{36})$/i.exec(resposta);
    if (!sessao) {
      mensagem.textContent = resposta === "-1" ? "Usuário ou senha incorretos."
        : resposta === "-2" ? "Informe usuário e senha." : "Resposta inesperada do simulador.";
      return;
    }
    sessionStorage.setItem(chaveSessao, sessao[1]);
    token = sessao[1];
    formulario.reset();
    mensagem.textContent = "";
    mostrarPagina("dashboard", true);
  } catch {
    mensagem.textContent = "Não foi possível entrar. Confira se o simulador está na porta 8080.";
  } finally {
    entrar.disabled = false;
  }
});

$("[data-sair]").on("click", async () => {
  if (!token) return;
  const sessao = token;
  entrar.disabled = true;
  limparSessao("Encerrando sessão…");
  try {
    const resposta = await consultar("/exit", { token: sessao });
    mensagem.textContent = resposta === "1" || resposta === "-3"
      ? "Sessão encerrada."
      : "Você saiu desta aba. O simulador não confirmou o encerramento.";
  } catch {
    mensagem.textContent = "Você saiu desta aba. O simulador estava inacessível.";
  } finally {
    entrar.disabled = false;
  }
});

async function lerSensores(): Promise<void> {
  if (!token || lendo) return;
  const sessao = token;
  lendo = true;
  atualizar.disabled = true;
  estado.textContent = "Consultando sensores…";
  let total = 0;
  let terminou = false;
  const grupo = { hora: new Date(), valores: {} as Record<string, number> };

  try {
    // Uma consulta por canal, na ordem do painel.
    for (const canal of canais) {
      const resposta = await consultar("/get", { token: sessao, sensor: canal.id });
      if (token !== sessao) return;
      if (resposta === "-3") {
        limparSessao("Sessão inválida. Entre novamente.");
        return;
      }

      const leitura = Number(resposta.slice(1));
      const valida = /^v\d+$/.test(resposta) && leitura <= canal.maximo;
      canal.valor.textContent = valida ? String(leitura) : "—";
      canal.barra.hidden = !valida;
      if (canal.id === "a1") {
        // Escala ilustrativa de 0 a 50 °C para a faixa bruta do simulador.
        const graus = (leitura * 50 / canal.maximo).toLocaleString("pt-BR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        });
        canal.temperatura.textContent = "Temperatura simulada: " + (valida ? graus + " °C" : "—");
      }
      if (valida) {
        canal.barra.value = leitura;
        canal.hora.textContent = "Lido às " + new Date().toLocaleTimeString("pt-BR");
        grupo.valores[canal.id] = leitura;
        total++;
      } else {
        canal.hora.textContent = resposta === "-5" ? "Canal desabilitado"
          : resposta === "-4" ? "Canal indisponível" : "Resposta inesperada";
      }
    }
    terminou = true;
    estado.textContent = total + " de " + canais.length + " canais com leitura.";
  } catch {
    if (token === sessao) {
      estado.textContent = "Consulta interrompida. Confira o simulador e atualize novamente.";
    }
  } finally {
    if (token === sessao && (total > 0 || terminou)) {
      historico.push(grupo);
      if (historico.length > 30) historico.shift();
      if (!paginas.get("analise")!.hidden) desenharGrafico();
    }
    lendo = false;
    atualizar.disabled = false;
    if (token && token !== sessao && !paginas.get("dashboard")!.hidden) void lerSensores();
  }
}

$("#atualizar").on("click", lerSensores);

function mostrarPagina(nome: string, moverFoco: boolean): void {
  const destinoPagina = token ? (nome !== "login" && paginas.has(nome) ? nome : "dashboard") : "login";
  if (location.hash !== "#" + destinoPagina) {
    history.replaceState(null, "", "#" + destinoPagina);
  }
  const ativa = paginas.get(destinoPagina)!;
  const consultarAoAbrir = destinoPagina === "dashboard" && ativa.hidden;
  const titulo = ativa.querySelector<HTMLHeadingElement>("h1")!;
  const destino = "#" + ativa.dataset.pagina;

  for (const pagina of paginas.values()) {
    pagina.hidden = pagina !== ativa;
  }

  cabecalho.hidden = destinoPagina === "login";
  document.title = titulo.textContent + " | Estação Meteorológica";

  for (const link of links) {
    const item = $(link);
    if (item.attr("href") === destino && !link.classList.contains("marca")) {
      item.attr("aria-current", "page");
    } else {
      item.removeAttr("aria-current");
    }
  }

  if (moverFoco) {
    window.scrollTo(0, 0);
    titulo.focus({ preventScroll: true });
  }

  if (consultarAoAbrir) void lerSensores();
  if (destinoPagina === "analise") desenharGrafico();
  if (destinoPagina === "mapa" && !mapaGoogle.hasAttribute("src")) mapaGoogle.src = mapaGoogle.dataset.src!;
}

$("#abrir-menu").on("click", () => menu.showModal());

$("#menu-mobile nav a").on("click", () => menu.close());

menu.addEventListener("close", () => {
  if (!cabecalho.hidden && document.activeElement === document.body) {
    botaoMenu.focus();
  }
});

const telaDesktop = window.matchMedia("(min-width: 768px)");
telaDesktop.addEventListener("change", () => {
  if (telaDesktop.matches && menu.open) {
    menu.close();
    document.querySelector<HTMLElement>(".nav-desktop [aria-current='page']")?.focus();
  }
});

window.addEventListener("hashchange", () => {
  const nome = location.hash.slice(1);
  if (nome !== "conteudo") {
    if (menu.open) menu.close();
    mostrarPagina(nome, true);
  }
});

// Histórico em memória: cada atualização forma um grupo de amostras.
const historico: { hora: Date; valores: Record<string, number> }[] = [];
const principal = document.querySelector<HTMLSelectElement>("#serie-principal")!;
const comparacao = document.querySelector<HTMLSelectElement>("#serie-comparacao")!;
const tipoGrafico = document.querySelector<HTMLSelectElement>("#tipo-grafico")!;
const legenda = document.querySelector<HTMLElement>("#legenda-grafico")!;
const tabela = document.querySelector<HTMLTableSectionElement>("#linhas-historico")!;
const dadosGrafico = document.querySelector<HTMLElement>("#dados-grafico")!;
const rolagemGrafico = document.querySelector<HTMLElement>("#grafico-rolagem")!;
const canvas = document.querySelector<HTMLCanvasElement>("#grafico")!;
const desenho = canvas.getContext("2d")!;
const colunaComparacao = document.querySelector<HTMLElement>("#coluna-comparacao")!;

for (const lista of document.querySelectorAll<HTMLSelectElement>("[data-lista-canais]")) {
  for (const canal of canais) lista.add(new Option("Canal " + canal.id, canal.id));
}

function desenharGrafico(): void {
  const ids = [principal.value];
  if (comparacao.value && comparacao.value !== principal.value) ids.push(comparacao.value);
  const comparando = ids.length === 2;
  const maximo = idCanal(ids[0]).maximo;
  const temAmostras = historico.some((grupo) => ids.some((id) => grupo.valores[id] !== undefined));
  rolagemGrafico.hidden = !temAmostras;
  dadosGrafico.hidden = !temAmostras;
  legenda.textContent = !temAmostras ? "Sem histórico de leituras para os canais selecionados."
    : comparando ? "Verde: " + ids[0] + " · Roxo: " + ids[1] + " · Percentual da faixa de cada canal."
    : "Canal " + ids[0] + " · Valor bruto · Eixo horizontal: horário de cada consulta.";

  document.querySelector("#coluna-principal")!.textContent = ids[0];
  colunaComparacao.textContent = ids[1] ?? "";
  colunaComparacao.hidden = !comparando;
  tabela.replaceChildren();
  if (!temAmostras) return;

  desenho.clearRect(0, 0, canvas.width, canvas.height);
  desenho.font = "13px Arial";
  const topo = 18;
  const base = 220;
  const esquerda = 55;
  const passo = (canvas.width - esquerda - 15) / historico.length;
  const marcas = comparando ? [0, 25, 50, 75, 100] : maximo === 1 ? [0, 1] : [0, 1024, 2048, 3072, 4095];
  for (const marca of marcas) {
    const y = base - (base - topo) * marca / (comparando ? 100 : maximo);
    desenho.fillStyle = "#506b73";
    desenho.fillText(String(marca) + (comparando ? "%" : ""), 4, y + 4);
    desenho.fillStyle = "#dce9ec";
    desenho.fillRect(esquerda, y, canvas.width - esquerda - 15, 1);
  }

  historico.forEach((grupo, i) => {
    const hora = grupo.hora.toLocaleTimeString("pt-BR");
    const linha = tabela.insertRow();
    linha.insertCell().textContent = hora;
    for (const id of ids) linha.insertCell().textContent = String(grupo.valores[id] ?? "—");

    if (i % Math.ceil(historico.length / 7) === 0) {
      desenho.fillStyle = "#506b73";
      const centro = esquerda + passo * (i + 0.5);
      desenho.fillText(hora, Math.min(centro - 25, canvas.width - 60), 242);
    }
  });

  ids.forEach((id, serie) => {
    const limite = idCanal(id).maximo;
    desenho.fillStyle = desenho.strokeStyle = serie === 0 ? "#087585" : "#6949bd";
    desenho.lineWidth = 2;
    let anterior: { x: number; y: number } | undefined;
    historico.forEach((grupo, i) => {
      const valor = grupo.valores[id];
      if (valor === undefined) {
        anterior = undefined;
        return;
      }
      const x = esquerda + passo * (i + 0.5);
      const y = base - (base - topo) * valor / limite;
      if (tipoGrafico.value === "barras") {
        const largura = Math.min(24, passo / (ids.length + 1));
        desenho.fillRect(x + (serie - ids.length / 2) * largura, y, largura - 1, Math.max(2, base - y));
      } else {
        if (anterior) {
          desenho.beginPath();
          desenho.moveTo(anterior.x, anterior.y);
          desenho.lineTo(x, y);
          desenho.stroke();
        }
        desenho.beginPath();
        desenho.arc(x, y, 3, 0, Math.PI * 2);
        desenho.fill();
        anterior = { x, y };
      }
    });
  });
}

function idCanal(id: string) {
  return canais.find((canal) => canal.id === id)!;
}

for (const campo of [principal, comparacao, tipoGrafico]) {
  campo.addEventListener("change", desenharGrafico);
}

// Os blocos removidos ficam disponíveis para serem incluídos novamente.
const blocos = Array.from(grade.querySelectorAll<HTMLElement>("[data-bloco]"));
const editor = document.querySelector<HTMLElement>("#editor-blocos")!;
const editar = document.querySelector<HTMLButtonElement>("#editar-blocos")!;
const disponiveis = document.querySelector<HTMLSelectElement>("#bloco-disponivel")!;
const adicionar = document.querySelector<HTMLButtonElement>("#adicionar-bloco")!;
const estadoBlocos = document.querySelector<HTMLElement>("#estado-blocos")!;
const semBlocos = document.querySelector<HTMLElement>("#sem-blocos")!;

function atualizarEditor(): void {
  const atual = disponiveis.value;
  disponiveis.replaceChildren();
  for (const bloco of blocos) {
    if (!grade.contains(bloco)) disponiveis.add(new Option(bloco.querySelector("h2")!.textContent!, bloco.dataset.bloco));
  }
  if (Array.from(disponiveis.options).some((opcao) => opcao.value === atual)) disponiveis.value = atual;
  if (!disponiveis.length) disponiveis.add(new Option("Todos os blocos adicionados", ""));
  adicionar.disabled = disponiveis.disabled = !disponiveis.value;
  semBlocos.hidden = grade.childElementCount > 0;
  for (const controles of grade.querySelectorAll<HTMLElement>(".controles-bloco")) controles.hidden = editor.hidden;
  for (const bloco of grade.children) {
    bloco.querySelector<HTMLButtonElement>("[data-anterior]")!.disabled = !bloco.previousElementSibling;
    bloco.querySelector<HTMLButtonElement>("[data-proximo]")!.disabled = !bloco.nextElementSibling;
  }
}

for (const bloco of blocos) {
  const titulo = bloco.querySelector("h2")!.textContent!;
  const controles = document.createElement("div");
  controles.className = "controles-bloco d-flex flex-wrap gap-1 mt-2";
  for (const [acao, texto] of [["anterior", "↑"], ["proximo", "↓"], ["remover", "Remover"]]) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "btn btn-sm btn-estacao";
    botao.textContent = texto;
    botao.setAttribute("data-" + acao, "");
    botao.setAttribute("aria-label", (acao === "anterior" ? "Mover para cima" : acao === "proximo" ? "Mover para baixo" : "Remover") + ": " + titulo);
    botao.addEventListener("click", () => {
      if (acao === "remover") {
        bloco.remove();
        estadoBlocos.textContent = titulo + " removido.";
      } else {
        const vizinho = acao === "anterior" ? bloco.previousElementSibling : bloco.nextElementSibling;
        if (!vizinho) return;
        grade.insertBefore(bloco, acao === "anterior" ? vizinho : vizinho.nextElementSibling);
        estadoBlocos.textContent = titulo + " movido.";
      }
      atualizarEditor();
      if (acao === "remover") adicionar.focus();
      else (botao.disabled ? controles.querySelector<HTMLButtonElement>("[data-remover]")! : botao).focus();
    });
    controles.append(botao);
  }
  bloco.querySelector("article")!.append(controles);
}

editar.addEventListener("click", () => {
  editor.hidden = !editor.hidden;
  editar.setAttribute("aria-expanded", String(!editor.hidden));
  editar.textContent = editor.hidden ? "Editar blocos" : "Concluir edição";
  atualizarEditor();
});

adicionar.addEventListener("click", () => {
  const bloco = blocos.find((item) => item.dataset.bloco === disponiveis.value)!;
  grade.append(bloco);
  estadoBlocos.textContent = bloco.querySelector("h2")!.textContent + " adicionado.";
  atualizarEditor();
  if (adicionar.disabled) editar.focus();
});
atualizarEditor();

const grupoConfig = document.querySelector<HTMLSelectElement>("#grupo-configuracao")!;
const parametroConfig = document.querySelector<HTMLSelectElement>("#parametro-configuracao")!;
const valorConfig = document.querySelector<HTMLInputElement>("#valor-configuracao")!;
const ajudaConfig = document.querySelector<HTMLElement>("#ajuda-configuracao")!;
const estadoConfig = document.querySelector<HTMLElement>("#estado-configuracao")!;
const salvarConfig = document.querySelector<HTMLButtonElement>("#salvar-configuracao")!;
const formularioConfig = document.querySelector<HTMLFormElement>("#form-configuracao")!;
const formularioSenhaDemo = document.querySelector<HTMLFormElement>("#form-senha-demo")!;
const estadoSenhaDemo = document.querySelector<HTMLElement>("#estado-senha-demo")!;
const valoresEnviados = new Map<string, string>();
type Parametro = { chave: string; titulo: string; inicial: string; formato: string; ajuda: string };
let parametros: Parametro[] = [];
const binario = "Use 0 para desabilitar ou 1 para habilitar.";
const hexadecimal = "Hexadecimal de 8 bits, por exemplo 0x10.";
const minutos = "Intervalo em minutos. Informe um inteiro positivo.";

function mostrarParametro(): void {
  const parametro = parametros[parametroConfig.selectedIndex];
  const enviado = valoresEnviados.get(parametro.chave);
  valorConfig.value = enviado ?? parametro.inicial;
  valorConfig.pattern = parametro.formato;
  ajudaConfig.textContent = parametro.ajuda + " " + (enviado === undefined
    ? "Valor inicial do simulador." : "Último valor confirmado nesta sessão.");
  estadoConfig.textContent = "";
}

function listarParametros(): void {
  const canal = grupoConfig.value;
  const analogico = canal.startsWith("a");
  parametros = canal ? [
    { chave: canal + (analogico ? "Enable" : "enable"), titulo: "Habilitação", inicial: "1", formato: "[01]", ajuda: binario },
    { chave: canal + "type", titulo: "Tipo", inicial: "1", formato: analogico ? "[1-7]" : "[12]", ajuda: analogico
      ? "1 umidade · 2 temperatura analógica · 3 luminosidade · 4 temperatura digital · 5 pressão · 6 umidade relativa · 7 UV."
      : "1 temperatura e umidade · 2 pressão e temperatura." },
    { chave: canal + "freq", titulo: "Intervalo de amostragem", inicial: "5", formato: "[1-9][0-9]*", ajuda: minutos },
  ] : [
    { chave: "addr", titulo: "Endereço LoRa", inicial: "0x01", formato: "0x[0-9a-fA-F]{2}", ajuda: hexadecimal },
    { chave: "ntpenable", titulo: "Habilitação NTP", inicial: "1", formato: "[01]", ajuda: binario },
    { chave: "ntpserver", titulo: "Servidor NTP", inicial: "0x10", formato: "0x[0-9a-fA-F]{2}", ajuda: hexadecimal },
    { chave: "ntptime", titulo: "Intervalo NTP", inicial: "60", formato: "[1-9][0-9]*", ajuda: minutos },
  ];
  parametroConfig.replaceChildren(...parametros.map((item) => new Option(item.titulo, item.chave)));
  mostrarParametro();
}

grupoConfig.addEventListener("change", listarParametros);
parametroConfig.addEventListener("change", mostrarParametro);
formularioConfig.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (!token || salvarConfig.disabled) return;
  const sessao = token;
  const parametro = parametroConfig.value;
  const valor = valorConfig.value;
  for (const campo of [grupoConfig, parametroConfig, valorConfig, salvarConfig]) campo.disabled = true;
  estadoConfig.textContent = "Enviando configuração…";
  try {
    const resposta = await consultar("/set", { token: sessao, parametro, valor });
    if (token !== sessao) return;
    if (resposta === "-3") {
      limparSessao("Sessão inválida. Entre novamente.");
    } else if (resposta === "1") {
      valoresEnviados.set(parametro, valor);
      mostrarParametro();
      estadoConfig.textContent = "Valor confirmado pelo simulador.";
    } else {
      estadoConfig.textContent = resposta === "-6" ? "Parâmetro desconhecido."
        : resposta === "-7" ? "Valor recusado pelo simulador." : "Resposta inesperada do simulador.";
    }
  } catch {
    if (token === sessao) estadoConfig.textContent = "Sem confirmação. Confira a conexão com o simulador.";
  } finally {
    for (const campo of [grupoConfig, parametroConfig, valorConfig, salvarConfig]) campo.disabled = false;
  }
});
listarParametros();

formularioSenhaDemo.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const nova = document.querySelector<HTMLInputElement>("#senha-demo")!.value;
  const confirmacao = document.querySelector<HTMLInputElement>("#confirmar-senha-demo")!.value;
  if (nova !== confirmacao || !nova.trim()) {
    estadoSenhaDemo.textContent = "Preencha senhas iguais para confirmar.";
    return;
  }
  formularioSenhaDemo.reset();
  estadoSenhaDemo.textContent = "Demonstração concluída. A senha do simulador continua a mesma.";
});

const mapaGoogle = document.querySelector<HTMLIFrameElement>("#mapa-google")!;

mostrarPagina(location.hash.slice(1), false);
