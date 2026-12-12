"use strict";
const paginas = new Map(Array.from(document.querySelectorAll("[data-pagina]"), (pagina) => [
    pagina.dataset.pagina,
    pagina,
]));
const cabecalho = document.querySelector("#cabecalho");
const menu = document.querySelector("#menu-mobile");
const botaoMenu = document.querySelector("#abrir-menu");
const links = $("#cabecalho a[href^='#'], #menu-mobile a[href^='#']");
const inicio = "dashboard";
function mostrarPagina(nome, moverFoco) {
    const ativa = paginas.get(nome) ?? paginas.get(inicio);
    const titulo = ativa.querySelector("h1");
    const destino = "#" + ativa.dataset.pagina;
    for (const pagina of paginas.values()) {
        pagina.hidden = pagina !== ativa;
    }
    cabecalho.hidden = nome === "login";
    document.title = titulo.textContent + " | Estação Meteorológica";
    for (const link of links) {
        const item = $(link);
        if (item.attr("href") === destino && !link.classList.contains("marca")) {
            item.attr("aria-current", "page");
        }
        else {
            item.removeAttr("aria-current");
        }
    }
    if (moverFoco) {
        window.scrollTo(0, 0);
        titulo.focus({ preventScroll: true });
    }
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
        document.querySelector(".nav-desktop [aria-current='page']")?.focus();
    }
});
window.addEventListener("hashchange", () => {
    const nome = location.hash.slice(1);
    if (nome !== "conteudo") {
        if (menu.open)
            menu.close();
        mostrarPagina(nome, true);
    }
});
mostrarPagina(location.hash.slice(1), false);
