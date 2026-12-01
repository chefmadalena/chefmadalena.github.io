(() => {
  const dados = JSON.parse(document.getElementById("dados").textContent);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const medicao = dados.medicao || {};

  /* Origem da visita (?o=dm-rabanadas, ?o=bio…) para separar DM e bio no Clarity */
  const origem = (new URLSearchParams(location.search).get("o") || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40);

  /* Receitas: 12 em destaque; "Ver as 50" ou um capítulo mostram todas */
  const grelha = $("#azulejos");
  const verTodas = $("#ver-todas");
  const mostrarTodas = () => {
    if (grelha.dataset.todas === "true") return;
    grelha.dataset.todas = "true";
    verTodas.hidden = true;
    verTodas.setAttribute("aria-expanded", "true");
  };
  verTodas.addEventListener("click", () => { mostrarTodas(); registar("ver_todas"); });
  const chips = $$(".chips button");
  const azulejos = $$(".azulejo");
  chips.forEach((c) => c.addEventListener("click", () => {
    chips.forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    if (c.dataset.cap) mostrarTodas();
    azulejos.forEach((a) => {
      a.dataset.apagado = String(Boolean(c.dataset.cap) && a.dataset.cap !== c.dataset.cap);
    });
  }));

  /* Diálogos: ficha do prato e folha de compra */
  const prato = $("#prato");
  const compra = $("#compra");
  const temDialogo = typeof compra.showModal === "function";
  const abrirPrato = (n) => {
    const r = dados.receitas[n];
    const img = $("#prato-img");
    img.src = `assets/pratos/${String(n).padStart(2, "0")}.webp`;
    img.alt = r.nome;
    $("#prato-cap").textContent = r.capitulo;
    $("#prato-nome").textContent = r.nome;
    $("#prato-meta").textContent = r.meta;
    $("#prato-leve").textContent = r.leve;
    $("#prato-muda").textContent = r.muda;
    $("#prato-kcal").textContent = `Por ${r.unidade}: cerca de ${r.kcalT} kcal na tradicional e ${r.kcalL} kcal na mais leve (estimativa).`;
    if (temDialogo) prato.showModal();
  };
  azulejos.forEach((a) => a.addEventListener("click", () => { abrirPrato(a.dataset.n); registar("prato_aberto"); }));
  $$("dialog").forEach((d) => {
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-fechar]")) d.close();
    });
  });

  /* Cupão: copiar o código (com recurso para browsers que bloqueiam a área de transferência, como o do Instagram) */
  const copiarTexto = async (texto) => {
    try { await navigator.clipboard.writeText(texto); return true; } catch (err) { /* tenta o método antigo */ }
    const ta = document.createElement("textarea");
    ta.value = texto; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;opacity:0";
    (document.querySelector("dialog[open]") || document.body).appendChild(ta);
    ta.select(); ta.setSelectionRange(0, texto.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  };
  const marcarCopiado = (ok) => {
    $$(".copiar").forEach((b) => {
      b.textContent = ok ? "Copiado ✓" : "Seleciona";
      b.classList.toggle("copiado", ok);
    });
  };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copiar]");
    if (!b) return;
    const ok = await copiarTexto(b.dataset.copiar);
    marcarCopiado(ok);
    registar(ok ? "cupao_copiado" : "cupao_copia_falhou");
  });
  const janelaCupao = $("#cupao");
  const CHAVE_CUPAO = "madalena_cupao_visto";
  let cupaoAberto = false;
  if (janelaCupao && temDialogo) {
    let visto = null;
    try { visto = sessionStorage.getItem(CHAVE_CUPAO); } catch (err) { /* sem armazenamento */ }
    if (!visto) {
      janelaCupao.showModal();
      cupaoAberto = true;
      janelaCupao.addEventListener("close", () => {
        cupaoAberto = false;
        try { sessionStorage.setItem(CHAVE_CUPAO, "1"); } catch (err) { /* sem armazenamento */ }
        if (cookiesPendentes) mostrarCookies(true);
      }, { once: true });
    }
  }
  let cookiesPendentes = false;

  /* Todos os botões de compra abrem a folha de compra; sem suporte, descem ao pedido */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-comprar]");
    if (!b || !temDialogo) return;
    e.preventDefault();
    if (prato.open) prato.close();
    compra.showModal();
    registar("compra_aberta");
  });

  /* Pedido: confirmação da entrega imediata, depois a Payhip */
  $$(".cta-compra").forEach((btn) => {
    const cartao = btn.closest(".cartao, .folha");
    const caixa = $(".consentir", cartao);
    const rotulo = caixa.closest(".consentimento");
    const aviso = $(".aviso", cartao);
    const mostrar = (texto) => { aviso.textContent = texto; aviso.hidden = false; };
    caixa.addEventListener("change", () => {
      if (!caixa.checked) return;
      aviso.hidden = true;
      rotulo.classList.remove("erro");
      registar("caixa_marcada");
    });
    btn.addEventListener("click", (e) => {
      if (!caixa.checked) {
        e.preventDefault();
        rotulo.classList.add("erro");
        mostrar("Falta só marcar a caixa acima para receberes o PDF logo.");
        caixa.focus();
        registar("comprar_sem_caixa");
      } else if (btn.dataset.publicado !== "sim") {
        e.preventDefault();
        mostrar("Esta página é uma pré-visualização. O livro ainda não está à venda.");
      } else {
        if (dados.cupao) copiarTexto(dados.cupao); /* leva o código já copiado para o checkout */
        registar("ir_para_checkout", "InitiateCheckout");
      }
    });
  });

  /* Contagem verdadeira até à consoada (hora de Lisboa) */
  const contagem = $("#contagem");
  const hoje = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Lisbon" }));
  const ano = hoje.getFullYear();
  const dia = Math.floor((new Date(ano, 11, 24) - new Date(ano, hoje.getMonth(), hoje.getDate())) / 864e5);
  if (hoje.getMonth() === 11 && dia >= 1) {
    const dias = dia === 1 ? "Falta <b>1 dia</b>" : `Faltam <b>${dia} dias</b>`;
    const cal = hoje.getDate() < 14
      ? "O calendário do livro começa a <b>14 de dezembro</b>."
      : "O calendário do livro já começou: segues a partir de hoje.";
    contagem.innerHTML = `${dias} para a consoada. ${cal}`;
    contagem.hidden = false;
  }

  /* Barra de compra no telemóvel: aparece depois do topo e sai junto ao pedido */
  const barra = $("#barra");
  const visivel = { hero: true, pedido: false };
  const obs = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (e.target.classList.contains("hero-compra")) visivel.hero = e.isIntersecting;
      else visivel.pedido = e.isIntersecting;
    });
    barra.hidden = visivel.hero || visivel.pedido;
  });
  obs.observe($(".hero-compra"));
  obs.observe($("#pedido"));

  /* Medição: Clarity e Pixel só carregam depois de o visitante aceitar */
  function registar(evento, metaEvento) {
    try { if (window.clarity) window.clarity("event", evento); } catch (err) { /* sem medição */ }
    try {
      if (window.fbq && metaEvento) {
        window.fbq("track", metaEvento, { content_name: "O Natal da Madalena", value: medicao.valor, currency: medicao.moeda });
      }
    } catch (err) { /* sem medição */ }
  }
  const CHAVE = "madalena_consent_v1";
  let aMedir = false;
  const lerEscolha = () => { try { return localStorage.getItem(CHAVE); } catch (err) { return null; } };
  const guardarEscolha = (v) => { try { localStorage.setItem(CHAVE, v); } catch (err) { /* sem armazenamento */ } };
  function comecarMedicao() {
    if (aMedir) return;
    aMedir = true;
    setTimeout(observarSeccoes, 0);
    if (medicao.clarity) {
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, "clarity", "script", medicao.clarity);
      window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
      window.clarity("set", "versao", "v2");
      if (origem) window.clarity("set", "origem", origem);
    }
    if (medicao.pixel) {
      !function (f, b, e, v, n, t, s) {
        if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
        t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
      }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
      window.fbq("init", medicao.pixel);
      window.fbq("track", "PageView");
      window.fbq("track", "ViewContent", { content_name: "O Natal da Madalena", value: medicao.valor, currency: medicao.moeda });
    }
  }
  const avisoCookies = $("#cookie");
  const mostrarCookies = (sim) => {
    if (!avisoCookies) return;
    avisoCookies.hidden = !sim;
    document.body.classList.toggle("cookie-aberto", sim);
  };
  if (medicao.clarity || medicao.pixel) {
    const escolha = lerEscolha();
    if (escolha === "granted") comecarMedicao();
    else if (escolha !== "denied") {
      if (cupaoAberto) cookiesPendentes = true; /* o aviso de cookies aparece depois de fechar o cupão */
      else mostrarCookies(true);
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-consent]");
    if (b) {
      const v = b.dataset.consent;
      guardarEscolha(v);
      mostrarCookies(false);
      if (v === "granted") comecarMedicao();
      else if (aMedir) location.reload(); /* retirar o consentimento: parar o que já está a correr */
      return;
    }
    if (e.target.closest("[data-cookie-settings]")) { mostrarCookies(true); return; }
    const t = e.target.closest("[data-track]");
    if (t) registar(t.dataset.track);
  });

  /* Onde as pessoas param: cada secção conta quando o topo chega a meio do ecrã (só depois de aceitar) */
  function observarSeccoes() {
    if (!("IntersectionObserver" in window)) return;
    const vistas = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        registar("viu_" + en.target.dataset.seccao);
        vistas.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -50% 0px" });
    $$("main > section").forEach((s, i) => {
      s.dataset.seccao = s.id || s.className.split(" ")[0] || "seccao_" + i;
      vistas.observe(s);
    });
  }
  $$(".faq details").forEach((d, i) => d.addEventListener("toggle", () => { if (d.open) registar("faq_" + (i + 1)); }));
  $$(".paginas").forEach((p) => p.addEventListener("scroll", () => registar("paginas_deslizadas"), { once: true, passive: true }));
})();
