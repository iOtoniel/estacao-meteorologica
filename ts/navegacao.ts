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
let ultimaLeitura: Date | undefined;
let conexaoEstacao: "aguardando" | "conectada" | "parcial" | "falha" = "aguardando";
let temporizador: number | undefined;
let teste: number;

const formulario = document.querySelector<HTMLFormElement>("#form-login")!;
const usuario = document.querySelector<HTMLInputElement>("#usuario")!;
const senha = document.querySelector<HTMLInputElement>("#senha")!;
const entrar = document.querySelector<HTMLButtonElement>("#entrar")!;
const mensagem = document.querySelector<HTMLElement>("#mensagem-login")!;
const estado = document.querySelector<HTMLElement>("#estado-leituras")!;
const automatica = document.querySelector<HTMLInputElement>("#atualizacao-automatica")!;
const grade = document.querySelector<HTMLElement>("#sensores")!;
const modelo = document.querySelector<HTMLTemplateElement>("#modelo-sensor")!;

type Calibracao = {
  nome: string; unidade: string; minimo: number; maximo: number; ganho: number; offset: number;
  zero: string; um: string; inverter: boolean;
};

const nomesPadrao: Record<string, [string, string, number, number]> = {
  a1: ["Temperatura", "°C", -10, 50],
  a2: ["Umidade relativa", "%", 0, 100],
  a3: ["Pressão atmosférica", "hPa", 850, 1050],
  a4: ["Radiação solar", "W/m²", 0, 1200],
  a5: ["Temperatura da relva", "°C", -10, 50],
  a6: ["Temperatura do solo", "°C", -10, 60],
  a7: ["Umidade do solo", "%", 0, 100],
  a8: ["Velocidade do vento", "km/h", 0, 120],
  a9: ["Direção do vento", "°", 0, 360],
  a10: ["Molhamento foliar", "%", 0, 100],
  d1: ["Precipitação (presença)", "", 0, 1],
  d2: ["Descargas atmosféricas (presença)", "", 0, 1],
};
const blocosPadrao = ["a1", "a2", "a3", "d1", "historico", "termometro", "mapa", "a4", "a8"];
const chavePainel = "estacao.painel";
const painelSalvo: { calibracoes?: Record<string, Calibracao>; blocos?: string[] } =
  token ? JSON.parse(sessionStorage.getItem(chavePainel) ?? "{}") : {};

function calibracaoPadrao(id: string): Calibracao {
  const [nome, unidade, minimo, maximo] = nomesPadrao[id];
  return { nome, unidade, minimo, maximo, ganho: 1, offset: 0, zero: "Não detectado", um: "Detectado", inverter: false };
}

// O servidor fornece o valor bruto. A conversão acontece somente na interface.
function converter(bruto: number, config: Calibracao): number {
  return config.minimo + (bruto / 4095) * (config.maximo - config.minimo);
}

function escala(config: Calibracao, digital: boolean): [number, number] {
  if (digital) return [0, 1];
  const a = config.minimo * config.ganho + config.offset;
  const b = config.maximo * config.ganho + config.offset;
  return [Math.min(a, b), Math.max(a, b)];
}

function grandeza(bruto: number, config: Calibracao, digital: boolean): number {
  return digital ? (config.inverter ? 1 - bruto : bruto) : converter(bruto, config) * config.ganho + config.offset;
}

const umaDecimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function textoGrandeza(valor: number, config: Calibracao, digital: boolean): string {
  return digital ? (valor === 0 ? config.zero : config.um) : umaDecimal.format(valor) + " " + config.unidade;
}

function codigoCanal(id: string): string {
  return id[0].toUpperCase() + id.slice(1).padStart(2, "0");
}

const canais = Object.keys(nomesPadrao).map((id) => {
  const cartao = modelo.content.cloneNode(true) as DocumentFragment;
  const bloco = cartao.firstElementChild as HTMLElement;
  const digital = id.startsWith("d");
  bloco.dataset.bloco = id;
  bloco.querySelector(".codigo-sensor")!.textContent = codigoCanal(id) + " ·";
  return {
    id, digital, bloco, maximoBruto: digital ? 1 : 4095,
    config: painelSalvo.calibracoes?.[id] ?? calibracaoPadrao(id),
    bruto: undefined as number | undefined,
    titulo: bloco.querySelector<HTMLHeadingElement>("h2")!,
    valor: bloco.querySelector<HTMLElement>(".valor")!,
    situacao: bloco.querySelector<HTMLElement>(".estado-sensor")!,
    hora: bloco.querySelector<HTMLElement>(".hora-sensor")!,
    barra: bloco.querySelector<HTMLMeterElement>("meter")!,
    faixa: bloco.querySelector<HTMLElement>(".faixa-sensor")!,
    textoBruto: bloco.querySelector<HTMLElement>(".valor-bruto")!,
  };
});

function atualizarCartao(canal: typeof canais[number]): void {
  const { config, bruto, digital } = canal;
  const [minimo, maximo] = escala(config, digital);
  canal.titulo.textContent = config.nome;
  canal.barra.min = minimo;
  canal.barra.max = maximo;
  canal.barra.setAttribute("aria-label", "Nível de " + config.nome + (digital ? "" : " em " + config.unidade));
  canal.barra.hidden = bruto === undefined;
  canal.faixa.textContent = digital ? "Estados lógicos: 0 e 1"
    : "Escala: " + umaDecimal.format(minimo) + " a " + umaDecimal.format(maximo) + " " + config.unidade;
  canal.valor.textContent = "—";
  canal.textoBruto.textContent = "";
  if (bruto !== undefined) {
    const valor = grandeza(bruto, config, digital);
    canal.valor.textContent = textoGrandeza(valor, config, digital);
    canal.barra.value = valor;
    canal.textoBruto.textContent = "Valor bruto: " + bruto + " / " + canal.maximoBruto + (digital ? " · Estado " + valor : "");
  }
}
for (const canal of canais) atualizarCartao(canal);

// Os códigos de sucesso e erro vêm no corpo de texto do HTTP.
async function consultar(caminho: string, dados: Record<string, string>): Promise<string> {
  return (await $.ajax({ url: endereco + caminho, data: dados, dataType: "text", timeout: 4000 })).trim();
}

const rotulosSensor = {
  ativo: "Disponível",
  desabilitado: "Desabilitado",
  indisponivel: "Indisponível",
  antigo: "Leitura antiga",
};

function indicarEstado(canal: typeof canais[number], situacao: keyof typeof rotulosSensor): void {
  canal.situacao.dataset.estado = situacao;
  canal.situacao.textContent = rotulosSensor[situacao];
}

function ajustarAtualizacaoAutomatica(): void {
  window.clearInterval(temporizador);
  temporizador = undefined;
  if (automatica.checked && token && !paginas.get("dashboard")!.hidden) {
    temporizador = window.setInterval(() => void lerSensores(), 10000);
  }
}

automatica.addEventListener("change", ajustarAtualizacaoAutomatica);

function limparSessao(aviso: string): void {
  token = null;
  sessionStorage.removeItem(chaveSessao);
  sessionStorage.removeItem(chavePainel);
  automatica.checked = false;
  ajustarAtualizacaoAutomatica();
  for (const canal of canais) {
    indicarEstado(canal, "indisponivel");
    canal.bruto = undefined;
    canal.config = calibracaoPadrao(canal.id);
    canal.hora.textContent = "Sem leitura";
    atualizarCartao(canal);
  }
  aplicarBlocos(blocosPadrao);
  atualizarNomes();
  atualizarEditor();
  mostrarCalibracao();
  historico.length = 0;
  ultimaLeitura = undefined;
  conexaoEstacao = "aguardando";
  regrasAlarmes.length = eventosAlarmes.length = 0;
  if (dialogoAlarme.open) dialogoAlarme.close();
  metricasBrutos.checked = false;
  valoresEnviados.clear();
  listarParametros();
  formularioSenhaDemo.reset();
  estadoSenhaDemo.textContent = "";
  indicarConsulta("Nenhuma consulta realizada.");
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
  for (const botao of botoesLeitura) botao.disabled = true;
  indicarConsulta("Consultando sensores…");
  let total = 0;
  let terminou = false;
  let consultados = 0;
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
      const valida = /^v\d+$/.test(resposta) && leitura <= canal.maximoBruto;
      indicarEstado(canal, valida ? "ativo" : resposta === "-5" ? "desabilitado" : "indisponivel");
      canal.bruto = valida ? leitura : undefined;
      atualizarCartao(canal);
      if (valida) {
        ultimaLeitura = new Date();
        canal.hora.textContent = "Lido às " + ultimaLeitura.toLocaleTimeString("pt-BR");
        grupo.valores[canal.id] = leitura;
        total++;
      } else {
        canal.hora.textContent = resposta === "-5" ? "Canal desabilitado"
          : resposta === "-4" ? "Canal indisponível" : "Resposta inesperada";
      }
      consultados++;
    }
    terminou = true;
    conexaoEstacao = "conectada";
    indicarConsulta(total + " de " + canais.length + " canais com leitura.");
  } catch {
    if (token === sessao) {
      conexaoEstacao = consultados > 0 ? "parcial" : "falha";
      // Apenas os canais sem resposta nesta rodada têm seus valores marcados como antigos.
      for (const canal of canais.slice(consultados)) {
        indicarEstado(canal, canal.barra.hidden ? "indisponivel" : "antigo");
      }
      indicarConsulta("Falha de comunicação. Confira os estados dos canais e o horário da última leitura.");
    }
  } finally {
    if (token === sessao && (total > 0 || terminou)) {
      historico.push(grupo);
      avaliarAlarmes(grupo);
      if (historico.length > 30) historico.shift();
      if (!paginas.get("analise")!.hidden) desenharGrafico();
    }
    if (!paginas.get("administracao")!.hidden) atualizarPrevia();
    if (!paginas.get("dashboard")!.hidden) atualizarResumoPainel();
    if (!paginas.get("metricas")!.hidden) mostrarMetricas();
    if (!paginas.get("mapa")!.hidden) atualizarMapa();
    if (!paginas.get("alarmes")!.hidden) mostrarAlarmes();
    lendo = false;
    for (const botao of botoesLeitura) botao.disabled = false;
    if (token && token !== sessao && !paginas.get("dashboard")!.hidden) void lerSensores();
  }
}

$("#atualizar, [data-atualizar]").on("click", lerSensores);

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

  ajustarAtualizacaoAutomatica();
  if (consultarAoAbrir) {
    atualizarResumoPainel();
    void lerSensores();
  }
  if (destinoPagina === "metricas") {
    mostrarMetricas();
    if (!historico.length) void lerSensores();
  }
  if (destinoPagina === "alarmes") mostrarAlarmes();
  if (destinoPagina === "analise") desenharGrafico();
  if (destinoPagina === "administracao") mostrarCalibracao();
  if (destinoPagina === "mapa") {
    if (!mapaGoogle.hasAttribute("src")) mapaGoogle.src = mapaGoogle.dataset.src!;
    atualizarMapa();
    if (conexaoEstacao === "aguardando") void lerSensores();
  }
}

$("#abrir-menu").on("click", () => menu.showModal());

$("#menu-mobile nav a").on("click", () => menu.close());

menu.addEventListener("close", () => {
  if (!cabecalho.hidden && document.activeElement === document.body) {
    botaoMenu.focus();
  }
});

const telaDesktop = window.matchMedia("(min-width: 992px)");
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
let tipoGrafico = "linhas";
const periodoGrafico = document.querySelector<HTMLSelectElement>("#periodo-grafico")!;
const metricaPrincipal = document.querySelector<HTMLElement>("#metrica-principal")!;
const metricaComparacao = document.querySelector<HTMLElement>("#metrica-comparacao")!;
const legendasSeries = document.querySelector<HTMLElement>("#legendas-series")!;
const resumosSeries = document.querySelector<HTMLElement>("#resumos-series")!;
const seletorSeries = document.querySelector<HTMLButtonElement>("#seletor-series")!;
const opcoesSeries = document.querySelector<HTMLElement>("#opcoes-series")!;
const legenda = document.querySelector<HTMLElement>("#legenda-grafico")!;
const tabela = document.querySelector<HTMLTableSectionElement>("#linhas-historico")!;
const dadosGrafico = document.querySelector<HTMLElement>("#dados-grafico")!;
const rolagemGrafico = document.querySelector<HTMLElement>("#grafico-rolagem")!;
const canvas = document.querySelector<HTMLCanvasElement>("#grafico")!;
const desenho = canvas.getContext("2d")!;
const colunaComparacao = document.querySelector<HTMLElement>("#coluna-comparacao")!;

function tituloCanal(canal: typeof canais[number]): string {
  return codigoCanal(canal.id) + " — " + canal.config.nome + (canal.digital ? "" : " (" + canal.config.unidade + ")");
}

function atualizarNomes(): void {
  for (const lista of document.querySelectorAll<HTMLSelectElement>("[data-lista-canais]")) {
    for (const canal of canais) {
      const opcao = Array.from(lista.options).find((item) => item.value === canal.id);
      if (opcao) opcao.textContent = tituloCanal(canal);
      else lista.add(new Option(tituloCanal(canal), canal.id));
    }
  }
}
atualizarNomes();

function desenharGrafico(): void {
  const series = [idCanal(principal.value)];
  if (comparacao.value && comparacao.value !== principal.value) series.push(idCanal(comparacao.value));
  const ate = Date.now();
  const duracao = Number(periodoGrafico.value) * 3600000;
  const desde = ate - duracao;
  const grupos = historico.filter((grupo) => grupo.hora.getTime() >= desde && grupo.hora.getTime() <= ate);
  const temAmostras = grupos.some((grupo) => series.some((canal) => grupo.valores[canal.id] !== undefined));
  const cores = ["#087585", "#6949bd"];
  const rotulo = (canal: typeof canais[number]) => canal.config.nome + (canal.digital ? " (estado)" : " (" + canal.config.unidade + ")");

  metricaPrincipal.textContent = rotulo(series[0]);
  metricaComparacao.hidden = series.length < 2;
  metricaComparacao.textContent = series[1] ? rotulo(series[1]) : "";
  rolagemGrafico.hidden = dadosGrafico.hidden = !temAmostras;
  legenda.hidden = temAmostras;
  legenda.textContent = "Sem leituras no período selecionado. Atualize as leituras para começar.";
  document.querySelector("#coluna-principal")!.textContent = rotulo(series[0]);
  colunaComparacao.textContent = series[1] ? rotulo(series[1]) : "";
  colunaComparacao.hidden = series.length < 2;
  tabela.replaceChildren();
  legendasSeries.replaceChildren();
  resumosSeries.replaceChildren();
  if (!temAmostras) return;

  desenho.clearRect(0, 0, canvas.width, canvas.height);
  desenho.font = "14px Arial";
  const topo = 32;
  const base = 326;
  const esquerda = 76;
  const direita = canvas.width - 74;
  const eixoX = (hora: Date) => esquerda + (hora.getTime() - desde) / duracao * (direita - esquerda);
  for (let i = 0; i < 5; i++) {
    const y = topo + i * (base - topo) / 4;
    desenho.fillStyle = "#dce9ec";
    desenho.fillRect(esquerda, y, direita - esquerda, 1);
    const hora = new Date(desde + duracao * i / 4);
    desenho.fillStyle = "#506b73";
    desenho.textAlign = "center";
    desenho.fillText(hora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), eixoX(hora), base + 26);
  }

  for (const grupo of grupos) {
    const linha = tabela.insertRow();
    linha.insertCell().textContent = grupo.hora.toLocaleTimeString("pt-BR");
    for (const canal of series) {
      const bruto = grupo.valores[canal.id];
      linha.insertCell().textContent = bruto === undefined ? "—" : textoGrandeza(grandeza(bruto, canal.config, canal.digital), canal.config, canal.digital);
    }
  }

  series.forEach((canal, indice) => {
    const cor = cores[indice];
    const [minimo, maximo] = escala(canal.config, canal.digital);
    const eixoY = (valor: number) => base - (base - topo) * ((valor - minimo) / (maximo - minimo));
    const origem = eixoY(minimo < 0 && maximo > 0 ? 0 : minimo);
    const lado = indice === 0 ? esquerda - 10 : direita + 10;
    desenho.textAlign = indice === 0 ? "right" : "left";
    desenho.fillStyle = cor;
    desenho.fillText(canal.digital ? "Estado" : canal.config.unidade, lado, topo - 14);
    for (const fracao of canal.digital ? [0, 1] : [0, 0.25, 0.5, 0.75, 1]) {
      const valor = minimo + (maximo - minimo) * fracao;
      desenho.fillText(canal.digital ? String(valor) : umaDecimal.format(valor), lado, eixoY(valor) + 4, 66);
    }

    const amostras: number[] = [];
    let trecho: { x: number; y: number }[] = [];
    const desenharTrecho = () => {
      if (!trecho.length) return;
      desenho.beginPath();
      desenho.moveTo(trecho[0].x, trecho[0].y);
      for (const ponto of trecho.slice(1)) desenho.lineTo(ponto.x, ponto.y);
      desenho.strokeStyle = cor;
      desenho.lineWidth = 2;
      desenho.stroke();
      if (tipoGrafico === "area") {
        desenho.lineTo(trecho[trecho.length - 1].x, origem);
        desenho.lineTo(trecho[0].x, origem);
        desenho.closePath();
        desenho.fillStyle = cor + "30";
        desenho.fill();
      }
      for (const ponto of trecho) {
        desenho.beginPath();
        desenho.arc(ponto.x, ponto.y, 3, 0, 2 * Math.PI);
        desenho.fillStyle = cor;
        desenho.fill();
      }
      trecho = [];
    };

    for (const grupo of grupos) {
      const bruto = grupo.valores[canal.id];
      if (bruto === undefined) {
        desenharTrecho();
        continue;
      }
      const valor = grandeza(bruto, canal.config, canal.digital);
      amostras.push(valor);
      const x = eixoX(grupo.hora);
      const y = eixoY(valor);
      if (tipoGrafico === "barras") {
        desenho.fillStyle = cor + "b8";
        desenho.fillRect(x + (indice - 0.5) * 8, Math.min(y, origem), 7, Math.max(2, Math.abs(origem - y)));
      } else {
        trecho.push({ x, y });
      }
    }
    desenharTrecho();

    const etiqueta = document.createElement("span");
    etiqueta.className = "legenda-serie";
    etiqueta.style.setProperty("--cor-serie", cor);
    etiqueta.textContent = rotulo(canal);
    legendasSeries.append(etiqueta);

    const coluna = document.createElement("div");
    coluna.className = "col-12 col-sm";
    const resumo = document.createElement("div");
    resumo.className = "resumo-serie";
    const nome = document.createElement("p");
    nome.textContent = canal.config.nome;
    const media = document.createElement("strong");
    const extremos = document.createElement("p");
    if (amostras.length) {
      const unidades = canal.digital ? "%" : " " + canal.config.unidade;
      const soma = amostras.reduce((resultado, valor) => resultado + valor / amostras.length, 0);
      media.textContent = "Média: " + umaDecimal.format(canal.digital ? soma * 100 : soma) + unidades;
      if (canal.digital) media.textContent += " no estado 1";
      extremos.textContent = "Mín " + textoGrandeza(Math.min(...amostras), canal.config, canal.digital)
        + " · Máx " + textoGrandeza(Math.max(...amostras), canal.config, canal.digital);
    } else {
      media.textContent = "Sem leituras";
    }
    resumo.append(nome, media, extremos);
    coluna.append(resumo);
    resumosSeries.append(coluna);
  });
}
function idCanal(id: string) {
  return canais.find((canal) => canal.id === id)!;
}

comparacao.value = "a2";
for (const campo of [principal, comparacao, periodoGrafico]) {
  campo.addEventListener("change", desenharGrafico);
}
seletorSeries.addEventListener("click", () => {
  opcoesSeries.hidden = !opcoesSeries.hidden;
  seletorSeries.setAttribute("aria-expanded", String(!opcoesSeries.hidden));
});
const botoesGrafico = document.querySelectorAll<HTMLButtonElement>("[data-tipo-grafico]");
for (const botao of botoesGrafico) {
  botao.addEventListener("click", () => {
    tipoGrafico = botao.dataset.tipoGrafico!;
    for (const item of botoesGrafico) item.setAttribute("aria-pressed", String(item === botao));
    desenharGrafico();
  });
}

// Os blocos removidos ficam disponíveis para serem incluídos novamente.
const blocos = [
  ...canais.map((canal) => canal.bloco),
  ...grade.querySelectorAll<HTMLElement>("[data-bloco]"),
];
const editor = document.querySelector<HTMLElement>("#editor-blocos")!;
const editar = document.querySelector<HTMLButtonElement>("#editar-blocos")!;
const disponiveis = document.querySelector<HTMLSelectElement>("#bloco-disponivel")!;
const adicionar = document.querySelector<HTMLButtonElement>("#adicionar-bloco")!;
const estadoBlocos = document.querySelector<HTMLElement>("#estado-blocos")!;
const semBlocos = document.querySelector<HTMLElement>("#sem-blocos")!;

function aplicarBlocos(ids: string[]): void {
  grade.replaceChildren();
  for (const id of ids) {
    const bloco = blocos.find((item) => item.dataset.bloco === id);
    if (bloco) grade.append(bloco);
  }
}

function salvarPainel(): void {
  if (!token) return;
  sessionStorage.setItem(chavePainel, JSON.stringify({
    calibracoes: Object.fromEntries(canais.map((canal) => [canal.id, canal.config])),
    blocos: Array.from(grade.children, (bloco) => (bloco as HTMLElement).dataset.bloco),
  }));
}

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
  for (const bloco of blocos) {
    const titulo = bloco.querySelector("h2")!.textContent;
    bloco.querySelector("[data-anterior]")!.setAttribute("aria-label", "Mover para cima: " + titulo);
    bloco.querySelector("[data-proximo]")!.setAttribute("aria-label", "Mover para baixo: " + titulo);
    bloco.querySelector("[data-remover]")!.setAttribute("aria-label", "Remover: " + titulo);
  }
  for (const bloco of grade.children) {
    bloco.querySelector<HTMLButtonElement>("[data-anterior]")!.disabled = !bloco.previousElementSibling;
    bloco.querySelector<HTMLButtonElement>("[data-proximo]")!.disabled = !bloco.nextElementSibling;
  }
}

for (const bloco of blocos) {
  const titulo = () => bloco.querySelector("h2")!.textContent!;
  const controles = document.createElement("div");
  controles.className = "controles-bloco d-flex flex-wrap gap-1 mt-2";
  for (const [acao, texto] of [["anterior", "↑"], ["proximo", "↓"], ["remover", "Remover"]]) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "btn btn-sm btn-estacao";
    botao.textContent = texto;
    botao.setAttribute("data-" + acao, "");
    botao.setAttribute("aria-label", (acao === "anterior" ? "Mover para cima" : acao === "proximo" ? "Mover para baixo" : "Remover") + ": " + titulo());
    botao.addEventListener("click", () => {
      if (acao === "remover") {
        bloco.remove();
        estadoBlocos.textContent = titulo() + " removido.";
      } else {
        const vizinho = acao === "anterior" ? bloco.previousElementSibling : bloco.nextElementSibling;
        if (!vizinho) return;
        grade.insertBefore(bloco, acao === "anterior" ? vizinho : vizinho.nextElementSibling);
        estadoBlocos.textContent = titulo() + " movido.";
      }
      atualizarEditor();
      salvarPainel();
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
  salvarPainel();
  atualizarResumoPainel();
  if (adicionar.disabled) editar.focus();
});
atualizarEditor();

aplicarBlocos(painelSalvo.blocos ?? blocosPadrao);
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

const seletorCalibracao = document.querySelector<HTMLSelectElement>("#sensor-calibracao")!;
const formCalibracao = document.querySelector<HTMLFormElement>("#form-calibracao")!;
const camposAnalogicos = document.querySelector<HTMLFieldSetElement>("#calibracao-analogica")!;
const camposDigitais = document.querySelector<HTMLFieldSetElement>("#configuracao-digital")!;
const previa = document.querySelector<HTMLElement>("#previa-calibracao")!;
const estadoCalibracao = document.querySelector<HTMLElement>("#estado-calibracao")!;
const visivelSensor = document.querySelector<HTMLInputElement>("#sensor-visivel")!;
const nomeSensor = document.querySelector<HTMLInputElement>("#sensor-nome")!;
const unidadeSensor = document.querySelector<HTMLInputElement>("#sensor-unidade")!;
const minimoSensor = document.querySelector<HTMLInputElement>("#sensor-minimo")!;
const maximoSensor = document.querySelector<HTMLInputElement>("#sensor-maximo")!;
const ganhoSensor = document.querySelector<HTMLInputElement>("#sensor-ganho")!;
const offsetSensor = document.querySelector<HTMLInputElement>("#sensor-offset")!;
const zeroSensor = document.querySelector<HTMLInputElement>("#sensor-estado-zero")!;
const umSensor = document.querySelector<HTMLInputElement>("#sensor-estado-um")!;
const inverterSensor = document.querySelector<HTMLInputElement>("#sensor-inverter")!;

function lerCalibracao(): Calibracao {
  return {
    nome: nomeSensor.value.trim(), unidade: unidadeSensor.value.trim(),
    minimo: minimoSensor.valueAsNumber, maximo: maximoSensor.valueAsNumber,
    ganho: ganhoSensor.valueAsNumber, offset: offsetSensor.valueAsNumber,
    zero: zeroSensor.value.trim(), um: umSensor.value.trim(), inverter: inverterSensor.checked,
  };
}

function erroCalibracao(config: Calibracao, digital: boolean): string {
  if (!config.nome) return "Informe o nome do sensor.";
  if (digital) return config.zero && config.um ? "" : "Informe os dois rótulos digitais.";
  if (!config.unidade) return "Informe a unidade de medida.";
  const [minimo, maximo] = escala(config, false);
  if (![config.minimo, config.maximo, config.ganho, config.offset, minimo, maximo,
    config.maximo - config.minimo, maximo - minimo].every(Number.isFinite)
    || config.minimo >= config.maximo || minimo >= maximo) {
    return "Informe números válidos, mínimo menor que máximo e ganho diferente de zero.";
  }
  return "";
}

function atualizarPrevia(): void {
  const canal = idCanal(seletorCalibracao.value);
  const config = lerCalibracao();
  const erro = erroCalibracao(config, canal.digital);
  const bruto = canal.bruto;
  if (erro || bruto === undefined) {
    previa.textContent = erro || "Prévia indisponível. Consulte o canal pelo Dashboard.";
    return;
  }
  const valor = grandeza(bruto, config, canal.digital);
  const antiga = canal.situacao.dataset.estado === "antigo" ? " · Leitura antiga" : "";
  previa.textContent = "Prévia · Bruto: " + bruto + (canal.digital
    ? " · Estado " + valor + " · " + textoGrandeza(valor, config, true)
    : " · Convertido: " + textoGrandeza(converter(bruto, config), config, false)
      + " · Calibrado: " + textoGrandeza(valor, config, false)) + antiga;
}

function mostrarCalibracao(): void {
  const canal = idCanal(seletorCalibracao.value);
  const config = canal.config;
  camposAnalogicos.hidden = camposAnalogicos.disabled = canal.digital;
  camposDigitais.hidden = camposDigitais.disabled = !canal.digital;
  visivelSensor.checked = grade.contains(canal.bloco);
  nomeSensor.value = config.nome;
  unidadeSensor.value = config.unidade;
  minimoSensor.value = String(config.minimo);
  maximoSensor.value = String(config.maximo);
  ganhoSensor.value = String(config.ganho);
  offsetSensor.value = String(config.offset);
  zeroSensor.value = config.zero;
  umSensor.value = config.um;
  inverterSensor.checked = config.inverter;
  estadoCalibracao.textContent = "";
  atualizarPrevia();
}

seletorCalibracao.addEventListener("change", mostrarCalibracao);
formCalibracao.addEventListener("input", atualizarPrevia);
formCalibracao.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const canal = idCanal(seletorCalibracao.value);
  const config = lerCalibracao();
  const erro = erroCalibracao(config, canal.digital);
  if (erro) {
    estadoCalibracao.textContent = erro;
    return;
  }
  canal.config = config;
  if (visivelSensor.checked && !grade.contains(canal.bloco)) grade.append(canal.bloco);
  if (!visivelSensor.checked) canal.bloco.remove();
  atualizarCartao(canal);
  atualizarNomes();
  atualizarEditor();
  salvarPainel();
  estadoCalibracao.textContent = "Configuração salva nesta sessão.";
});

document.querySelector("#restaurar-calibracao")!.addEventListener("click", () => {
  const canal = idCanal(seletorCalibracao.value);
  canal.config = calibracaoPadrao(canal.id);
  atualizarCartao(canal);
  atualizarNomes();
  atualizarEditor();
  salvarPainel();
  mostrarCalibracao();
  estadoCalibracao.textContent = "Configuração padrão restaurada.";
});
const mapaGoogle = document.querySelector<HTMLIFrameElement>("#mapa-google")!;


const mapaPainel = document.querySelector<HTMLIFrameElement>("#mapa-painel")!;
const graficoPainel = document.querySelector<HTMLCanvasElement>("#grafico-painel")!;
const desenhoPainel = graficoPainel.getContext("2d")!;
const arcoTermometro = document.querySelector<HTMLCanvasElement>("#arco-termometro")!.getContext("2d")!;
const rotuloHistorico = document.querySelector<HTMLElement>("#titulo-historico-painel")!;
const rotuloTermometro = document.querySelector<HTMLElement>("#titulo-termometro")!;
const legendaPainel = document.querySelector<HTMLAnchorElement>("#legenda-painel")!;
const semHistoricoPainel = document.querySelector<HTMLElement>("#historico-painel-vazio")!;
const leituraTermometro = document.querySelector<HTMLElement>("#leitura-termometro")!;
const unidadeTermometro = document.querySelector<HTMLElement>("#unidade-termometro")!;
const minimoTermometro = document.querySelector<HTMLElement>("#minimo-termometro")!;
const maximoTermometro = document.querySelector<HTMLElement>("#maximo-termometro")!;
const faixaTermometro = document.querySelector<HTMLElement>("#faixa-termometro")!;
const estadoTermometro = document.querySelector<HTMLElement>("#estado-termometro")!;

function atualizarResumoPainel(): void {
  const canal = idCanal("a1");
  const { config, bruto } = canal;
  const [minimo, maximo] = escala(config, false);
  const valor = bruto === undefined ? undefined : grandeza(bruto, config, false);

  rotuloHistorico.textContent = config.nome + " nas últimas 24 horas";
  rotuloTermometro.textContent = config.nome + " atual";
  legendaPainel.textContent = config.nome + " (" + config.unidade + ")";
  graficoPainel.setAttribute("aria-label", rotuloHistorico.textContent);
  leituraTermometro.textContent = valor === undefined ? "—" : umaDecimal.format(valor);
  unidadeTermometro.textContent = config.unidade;
  minimoTermometro.textContent = umaDecimal.format(minimo);
  maximoTermometro.textContent = umaDecimal.format(maximo);
  faixaTermometro.textContent = "Faixa de exibição: " + umaDecimal.format(minimo) + " a " + umaDecimal.format(maximo) + " " + config.unidade;
  estadoTermometro.hidden = canal.situacao.dataset.estado === "ativo";
  estadoTermometro.textContent = canal.situacao.textContent;

  arcoTermometro.clearRect(0, 0, 210, 125);
  arcoTermometro.lineWidth = 16;
  arcoTermometro.lineCap = "round";
  arcoTermometro.strokeStyle = "#e5f3ef";
  arcoTermometro.beginPath();
  arcoTermometro.arc(105, 105, 88, Math.PI, 2 * Math.PI);
  arcoTermometro.stroke();
  if (valor !== undefined && valor > minimo) {
    arcoTermometro.strokeStyle = "#087585";
    arcoTermometro.beginPath();
    arcoTermometro.arc(105, 105, 88, Math.PI, Math.PI * (1 + Math.min(1, (valor - minimo) / (maximo - minimo))));
    arcoTermometro.stroke();
  }

  desenharHistoricoPainel(config, minimo, maximo);
  if (grade.contains(mapaPainel) && !mapaPainel.hasAttribute("src")) mapaPainel.src = mapaGoogle.dataset.src!;
}

function desenharHistoricoPainel(config: Calibracao, minimo: number, maximo: number): void {
  const agora = Date.now();
  const dia = 24 * 60 * 60 * 1000;
  const amostras = historico.filter((grupo) => grupo.hora.getTime() >= agora - dia);
  semHistoricoPainel.hidden = amostras.some((grupo) => grupo.valores.a1 !== undefined);
  const ctx = desenhoPainel;
  ctx.clearRect(0, 0, 760, 250);
  ctx.font = "12px Arial";
  ctx.fillStyle = "#506b73";
  ctx.fillText(config.unidade, 56, 15);
  for (let i = 0; i <= 4; i++) {
    const y = 26 + i * 47;
    ctx.fillStyle = "#dce9ec";
    ctx.fillRect(56, y, 672, 1);
    ctx.fillStyle = "#506b73";
    ctx.fillText(umaDecimal.format(maximo - (maximo - minimo) * i / 4), 2, y + 4);
    const hora = new Date(agora - dia * (1 - i / 4));
    ctx.fillText(hora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), 56 + i * 160, 235);
  }
  let anterior: { x: number; y: number } | undefined;
  ctx.fillStyle = ctx.strokeStyle = "#087585";
  ctx.lineWidth = 2;
  for (const amostra of amostras) {
    const bruto = amostra.valores.a1;
    if (bruto === undefined) {
      anterior = undefined;
      continue;
    }
    const x = 56 + 672 * (1 - (agora - amostra.hora.getTime()) / dia);
    const y = 214 - 188 * ((grandeza(bruto, config, false) - minimo) / (maximo - minimo));
    if (anterior) {
      ctx.beginPath();
      ctx.moveTo(anterior.x, anterior.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    anterior = { x, y };
  }
}


const gradeMetricas = document.querySelector<HTMLElement>("#grade-metricas")!;
const metricasBrutos = document.querySelector<HTMLInputElement>("#metricas-brutos")!;
let unidadeMetricas = "°C";
const metricas = canais.map((canal) => {
  const bloco = modelo.content.firstElementChild!.cloneNode(true) as HTMLElement;
  bloco.className = "col-12 col-sm-6 col-lg-4";
  const titulo = bloco.querySelector("h2")!;
  const valor = bloco.querySelector<HTMLElement>(".valor")!;
  const situacao = bloco.querySelector<HTMLElement>(".estado-sensor")!;
  const codigo = bloco.querySelector<HTMLElement>(".codigo-sensor")!;
  const bruto = bloco.querySelector<HTMLElement>(".valor-bruto")!;
  codigo.parentElement!.classList.add("justify-content-between");
  titulo.before(codigo.parentElement!);
  valor.after(bruto);
  bloco.querySelector("details")!.remove();
  gradeMetricas.append(bloco);
  return { canal, titulo, valor, situacao, codigo, bruto };
});

function mostrarMetricas(): void {
  for (const linha of metricas) {
    const { canal } = linha;
    linha.titulo.textContent = canal.config.nome;
    linha.situacao.textContent = canal.situacao.textContent;
    linha.situacao.dataset.estado = canal.situacao.dataset.estado;
    linha.codigo.textContent = codigoCanal(canal.id) + (canal.digital ? " · Digital" : " · Analógico");
    linha.valor.textContent = "—";
    linha.bruto.textContent = "";
    if (canal.bruto === undefined) continue;

    const valor = grandeza(canal.bruto, canal.config, canal.digital);
    linha.bruto.textContent = canal.textoBruto.textContent + (canal.situacao.dataset.estado === "antigo" ? " · " + canal.hora.textContent : "");
    if (metricasBrutos.checked) {
      linha.valor.textContent = String(canal.bruto);
    } else if (canal.config.unidade === "°C" && !canal.digital) {
      const convertido = unidadeMetricas === "°F" ? valor * 9 / 5 + 32 : unidadeMetricas === "K" ? valor + 273.15 : valor;
      linha.valor.textContent = umaDecimal.format(convertido) + " " + unidadeMetricas;
    } else {
      linha.valor.textContent = textoGrandeza(valor, canal.config, canal.digital);
    }
  }
}

metricasBrutos.addEventListener("change", mostrarMetricas);
const botoesUnidade = document.querySelectorAll<HTMLButtonElement>("[data-unidade]");
for (const botao of botoesUnidade) {
  botao.addEventListener("click", () => {
    unidadeMetricas = botao.dataset.unidade!;
    metricasBrutos.checked = false;
    for (const item of botoesUnidade) item.setAttribute("aria-pressed", String(item === botao));
    mostrarMetricas();
  });
}

type RegraAlarme = { nome: string; id: string; limite: number; condicao: string; unidade: string; disparado: boolean };
const regrasAlarmes: RegraAlarme[] = [];
const eventosAlarmes: { hora: Date; nome: string; valor: string; estado: "Disparo" | "Normalizado" }[] = [];
const dialogoAlarme = document.querySelector<HTMLDialogElement>("#dialogo-alarme")!;
const formAlarme = document.querySelector<HTMLFormElement>("#form-alarme")!;
const nomeAlarme = document.querySelector<HTMLInputElement>("#nome-alarme")!;
const canalAlarme = document.querySelector<HTMLSelectElement>("#canal-alarme")!;
const condicaoAlarme = document.querySelector<HTMLSelectElement>("#condicao-alarme")!;
const limiteAlarme = document.querySelector<HTMLInputElement>("#limite-alarme")!;
const rotuloLimiteAlarme = document.querySelector<HTMLElement>("#rotulo-limite-alarme")!;
const erroAlarme = document.querySelector<HTMLElement>("#erro-alarme")!;
const listaAlarmes = document.querySelector<HTMLElement>("#regras-alarmes")!;
const tabelaAlarmes = document.querySelector<HTMLTableSectionElement>("#eventos-alarmes")!;
const filtroAlarmes = document.querySelector<HTMLSelectElement>("#filtro-alarmes")!;
const resumoAlarmes = document.querySelector<HTMLElement>("#resumo-alarmes")!;
const regrasVazias = document.querySelector<HTMLElement>("#regras-vazias")!;

function mostrarAlarmes(): void {
  listaAlarmes.replaceChildren();
  tabelaAlarmes.replaceChildren();
  regrasVazias.hidden = regrasAlarmes.length > 0;
  resumoAlarmes.textContent = regrasAlarmes.length === 0 ? "Nenhum alarme configurado"
    : regrasAlarmes.length + (regrasAlarmes.length === 1 ? " alarme configurado" : " alarmes configurados");
  for (const regra of regrasAlarmes) {
    const item = document.createElement("li");
    item.className = "regra-alarme";
    const texto = document.createElement("span");
    const canal = idCanal(regra.id);
    const condicao = regra.condicao === "igual" ? "igual a" : regra.condicao + " de";
    const situacao = regra.unidade !== canal.config.unidade ? " · Unidade alterada. Recrie a regra."
      : regra.disparado ? " · Disparado" : "";
    texto.textContent = regra.nome + " · " + codigoCanal(regra.id) + " " + condicao + " " + regra.limite + " " + regra.unidade + situacao;
    const remover = document.createElement("button");
    remover.type = "button";
    remover.className = "btn btn-estacao";
    remover.textContent = "Remover";
    remover.setAttribute("aria-label", "Remover alarme " + regra.nome);
    remover.addEventListener("click", () => {
      regrasAlarmes.splice(regrasAlarmes.indexOf(regra), 1);
      mostrarAlarmes();
      document.querySelector<HTMLButtonElement>("#novo-alarme")!.focus();
    });
    item.append(texto, remover);
    listaAlarmes.append(item);
  }
  for (const evento of eventosAlarmes) {
    if (filtroAlarmes.value && evento.estado !== filtroAlarmes.value) continue;
    const linha = tabelaAlarmes.insertRow();
    linha.insertCell().textContent = evento.hora.toLocaleString("pt-BR");
    linha.insertCell().textContent = evento.nome;
    linha.insertCell().textContent = evento.valor;
    const etiqueta = document.createElement("span");
    etiqueta.className = "estado-sensor";
    etiqueta.dataset.estado = evento.estado === "Disparo" ? "antigo" : "ativo";
    etiqueta.textContent = evento.estado;
    linha.insertCell().append(etiqueta);
  }
  if (!tabelaAlarmes.rows.length) {
    const celula = tabelaAlarmes.insertRow().insertCell();
    celula.colSpan = 4;
    celula.textContent = "Nenhum evento neste filtro.";
  }
}

function avaliarAlarmes(grupo: typeof historico[number]): void {
  for (const regra of regrasAlarmes) {
    const canal = idCanal(regra.id);
    const bruto = grupo.valores[regra.id];
    if (bruto === undefined || regra.unidade !== canal.config.unidade) continue;
    const convertido = grandeza(bruto, canal.config, canal.digital);
    const valor = canal.digital ? convertido : Number(convertido.toFixed(1));
    const disparou = regra.condicao === "acima" ? valor > regra.limite
      : regra.condicao === "abaixo" ? valor < regra.limite : valor === regra.limite;
    if (disparou === regra.disparado) continue;
    regra.disparado = disparou;
    eventosAlarmes.unshift({ hora: grupo.hora, nome: regra.nome, valor: textoGrandeza(valor, canal.config, canal.digital),
      estado: disparou ? "Disparo" : "Normalizado" });
    if (eventosAlarmes.length > 100) eventosAlarmes.pop();
  }
}

function mostrarUnidadeAlarme(): void {
  const canal = idCanal(canalAlarme.value);
  rotuloLimiteAlarme.textContent = canal.digital ? "Limite (estado 0 ou 1)" : "Limite (" + canal.config.unidade + ")";
}

document.querySelector("#novo-alarme")!.addEventListener("click", () => {
  formAlarme.reset();
  erroAlarme.textContent = "";
  mostrarUnidadeAlarme();
  dialogoAlarme.showModal();
});
document.querySelector("#cancelar-alarme")!.addEventListener("click", () => dialogoAlarme.close());
canalAlarme.addEventListener("change", mostrarUnidadeAlarme);
filtroAlarmes.addEventListener("change", mostrarAlarmes);
formAlarme.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const canal = idCanal(canalAlarme.value);
  const limite = limiteAlarme.valueAsNumber;
  const nome = nomeAlarme.value.trim();
  if (!nome || !Number.isFinite(limite) || (canal.digital && limite !== 0 && limite !== 1)) {
    erroAlarme.textContent = "Informe um nome e um limite válido para o canal.";
    return;
  }
  regrasAlarmes.push({ nome, id: canal.id, limite, condicao: condicaoAlarme.value, unidade: canal.config.unidade, disparado: false });
  dialogoAlarme.close();
  mostrarAlarmes();
});

const botoesLeitura = document.querySelectorAll<HTMLButtonElement>("#atualizar, [data-atualizar]");
const estadoMetricas = document.querySelector<HTMLElement>("#status-metricas")!;
const estadoAlarmeLeituras = document.querySelector<HTMLElement>("#status-alarmes")!;
function indicarConsulta(texto: string): void {
  estado.textContent = texto;
  estadoMetricas.textContent = texto;
  estadoAlarmeLeituras.textContent = texto;
}
const conectividadeMapa = document.querySelector<HTMLElement>("#conectividade-mapa")!;
const ultimaLeituraMapa = document.querySelector<HTMLElement>("#ultima-leitura-mapa")!;
const disponiveisMapa = document.querySelector<HTMLElement>("#disponiveis-mapa")!;
const linhasMapa = ["a1", "a2", "a8"].map((id) => ({
  canal: idCanal(id), nome: document.querySelector<HTMLElement>("#nome-mapa-" + id)!,
  valor: document.querySelector<HTMLElement>("#leitura-mapa-" + id)!,
}));

function atualizarMapa(): void {
  const situacoes = {
    aguardando: ["Aguardando leitura", "indisponivel"],
    conectada: ["Conectada", "ativo"],
    parcial: ["Conexão parcial", "antigo"],
    falha: ["Sem comunicação", "indisponivel"],
  };
  const [texto, estilo] = situacoes[conexaoEstacao];
  conectividadeMapa.textContent = texto;
  conectividadeMapa.dataset.estado = estilo;
  ultimaLeituraMapa.textContent = ultimaLeitura?.toLocaleTimeString("pt-BR") ?? "—";
  disponiveisMapa.textContent = conexaoEstacao === "aguardando" ? "—"
    : canais.filter((canal) => canal.situacao.dataset.estado === "ativo").length + " / " + canais.length;

  for (const { canal, nome, valor } of linhasMapa) {
    nome.textContent = canal.config.nome;
    valor.textContent = canal.bruto === undefined ? "—" : canal.valor.textContent;
    if (canal.situacao.dataset.estado === "antigo") valor.textContent += " · leitura antiga";
  }
}

document.querySelector("#centralizar-estacao")!.addEventListener("click", () => {
  mapaGoogle.src = mapaGoogle.dataset.src!;
});
mostrarPagina(location.hash.slice(1), false);