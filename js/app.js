import { supabase } from "./supabase.js";
import {
  obterIdLojaDaUrl,
  buscarProdutosCardapio,
  agruparProdutosPorCategoria,
  renderizarCardapio,
  atualizarBotoesCardapio,
} from "./cardapio.js";

const URL_IMG_PADRAO =
  "https://hqxvifficctpdmsxmaoc.supabase.co/storage/v1/object/public/teste/Sem%20foto.png";

// Cupons de exemplo (substitua por uma consulta ao Supabase se você tiver uma tabela de cupons)
const CUPONS_DISPONIVEIS = {
  DESC10: { tipo: "percentual", valor: 10 }, // 10% de desconto
  PRIMEIRA5: { tipo: "fixo", valor: 5 }, // R$ 5,00 de desconto
};

const estado = {
  idLoja: obterIdLojaDaUrl(),
  loja: null,
  catalogo: new Map(), // idProduto -> produto
  carrinho: [],
  cupom: null, // { codigo, tipo, valor }
};

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function chaveStorageCarrinho() {
  return `carrinho_loja_${estado.idLoja || "default"}`;
}

function salvarCarrinho() {
  try {
    localStorage.setItem(chaveStorageCarrinho(), JSON.stringify(estado.carrinho));
  } catch (_) {}
}

function carregarCarrinhoSalvo() {
  try {
    const bruto = localStorage.getItem(chaveStorageCarrinho());
    const parsed = bruto ? JSON.parse(bruto) : [];
    estado.carrinho = Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    estado.carrinho = [];
  }
}

function obterQuantidadeNoCarrinho(idProduto) {
  const item = estado.carrinho.find((p) => p.idProduto === Number(idProduto));
  return item ? item.qntProduto : 0;
}

function calcularTotalCarrinho() {
  return estado.carrinho.reduce((acc, item) => acc + Number(item.subTotalProduto || 0), 0);
}

function calcularDesconto(subtotal) {
  if (!estado.cupom || subtotal <= 0) return 0;

  if (estado.cupom.tipo === "percentual") {
    return Math.min(subtotal, (subtotal * Number(estado.cupom.valor)) / 100);
  }

  if (estado.cupom.tipo === "fixo") {
    return Math.min(subtotal, Number(estado.cupom.valor));
  }

  return 0;
}

function calcularTotalFinal() {
  const subtotal = calcularTotalCarrinho();
  const desconto = calcularDesconto(subtotal);
  return Math.max(0, subtotal - desconto);
}

function navegarPara(paginaId) {
  if (paginaId === "finalizar" && estado.carrinho.length === 0) {
    alert("Adicione pelo menos um item ao carrinho antes de finalizar o pedido.");
    return;
  }

  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.target === paginaId);
  });

  const alvo = document.getElementById(paginaId);
  if (alvo) alvo.classList.add("active");

  if (paginaId === "finalizar") {
    atualizarResumoFinalizar();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function buscarLoja(idLoja) {
  if (!idLoja) return null;

  const { data, error } = await supabase
    .from("parceiro_loja")
    .select("id, nome, descricao, url_img, whatsapp")
    .eq("id", idLoja)
    .maybeSingle();

  if (error) {
    console.error("Erro ao buscar loja:", error);
    return null;
  }

  if (!data) return null;

  return {
    id: data.id,
    nome: data.nome ?? "Loja",
    descricao: data.descricao ?? "",
    url_img: data.url_img || URL_IMG_PADRAO,
    whatsapp: data.whatsapp ? String(data.whatsapp) : "",
  };
}

function adicionarAoCarrinho(idProduto) {
  const produto = estado.catalogo.get(Number(idProduto));
  if (!produto) return;

  const existente = estado.carrinho.find((item) => item.idProduto === produto.id);
  if (existente) {
    existente.qntProduto += 1;
    existente.subTotalProduto = existente.qntProduto * produto.preco;
  } else {
    estado.carrinho.push({
      idProduto: produto.id,
      imgProduto: produto.imagem,
      nomeProduto: produto.nome,
      precoProduto: produto.preco,
      qntProduto: 1,
      subTotalProduto: produto.preco,
    });
  }

  salvarCarrinho();
  atualizarInterfaceCarrinho();
}

function diminuirDoCarrinho(idProduto) {
  const id = Number(idProduto);
  const idx = estado.carrinho.findIndex((item) => item.idProduto === id);
  if (idx === -1) return;

  const item = estado.carrinho[idx];
  item.qntProduto -= 1;

  if (item.qntProduto > 0) {
    item.subTotalProduto = item.qntProduto * Number(item.precoProduto);
  } else {
    estado.carrinho.splice(idx, 1);
  }

  salvarCarrinho();
  atualizarInterfaceCarrinho();
}

function renderizarLoja() {
  const el = document.getElementById("loja");
  if (!el) return;

  if (!estado.loja) {
    el.innerHTML = `<p class="aviso-loja">Loja não encontrada.</p>`;
    return;
  }

  el.innerHTML = `
    <div class="header-container">
      <div class="header-card">
        <img src="${estado.loja.url_img}" alt="${estado.loja.nome}">
        <h2>${estado.loja.nome}</h2>
        <p>${estado.loja.descricao}</p>
        <div class="text">
          <p class="hora">Aberto até 22h00</p>
          <p>&bull; Sem pedido minimo</p>
        </div>
      </div>
    </div>
  `;
}

function renderizarContainerFinal() {
  const el = document.getElementById("final-container");
  if (!el) return;

  el.innerHTML = `
    <div class="card">
      <button type="button" data-nav="inicio">
        <img src="https://hqxvifficctpdmsxmaoc.supabase.co/storage/v1/object/public/Icon/home.png" alt="Início">
        <p>Inicio</p>
      </button>
      <button type="button" data-nav="carrinho">
        <img src="https://hqxvifficctpdmsxmaoc.supabase.co/storage/v1/object/public/Icon/shopping-cart.png" alt="Carrinho">
        <div id="preco-cart" class="cart"></div>
      </button>
    </div>
  `;
}

function renderizarCarrinho() {
  const container = document.getElementById("itens-carrinho");
  const totalEl = document.getElementById("total-carrinho");
  const total = calcularTotalCarrinho();

  if (container) {
    if (estado.carrinho.length === 0) {
      container.innerHTML = `<p class="carrinho-vazio">Seu carrinho está vazio.</p>`;
    } else {
      container.innerHTML = estado.carrinho
        .map(
          (item) => `
          <div class="carrinho-item" data-id="${item.idProduto}">
            <div class="carrinho-titulo">
              <img src="${item.imgProduto}" alt="${item.nomeProduto}">
              <h3>${item.nomeProduto}</h3>
            </div>
            <div class="carrinho-preco">
              <h3>${formatarMoeda(item.subTotalProduto)}</h3>
              <div class="carrinho-qnt">
                <button type="button" data-acao="decrementar">&#8722;</button>
                <p>${item.qntProduto}</p>
                <button type="button" data-acao="incrementar">&#43;</button>
              </div>
            </div>
          </div>
        `
        )
        .join("");
    }
  }

  if (totalEl) totalEl.innerText = formatarMoeda(total);
}

function atualizarPrecoCart() {
  const cart = document.getElementById("preco-cart");
  if (!cart) return;

  const subtotal = calcularTotalCarrinho();
  cart.innerHTML =
    subtotal > 0 ? `<p class="cart-itens">${formatarMoeda(subtotal)}</p>` : `<p>Carrinho</p>`;
}

function atualizarResumoFinalizar() {
  const subtotal = calcularTotalCarrinho();
  const desconto = calcularDesconto(subtotal);
  const total = calcularTotalFinal();

  const subtotalEl = document.getElementById("checkout-subtotal");
  const descontoLinhaEl = document.getElementById("linha-desconto");
  const descontoEl = document.getElementById("checkout-desconto");
  const cupomNomeEl = document.getElementById("cupom-ativo-nome");
  const totalEl = document.getElementById("checkout-total");
  const totalBarraEl = document.getElementById("finalizar-total-barra");

  if (subtotalEl) subtotalEl.innerText = formatarMoeda(subtotal);
  if (totalEl) totalEl.innerText = formatarMoeda(total);
  if (totalBarraEl) totalBarraEl.innerText = formatarMoeda(total);

  if (descontoLinhaEl && descontoEl && cupomNomeEl) {
    if (desconto > 0 && estado.cupom) {
      descontoLinhaEl.hidden = false;
      cupomNomeEl.innerText = estado.cupom.codigo;
      descontoEl.innerText = `- ${formatarMoeda(desconto)}`;
    } else {
      descontoLinhaEl.hidden = true;
    }
  }
}

function mostrarFeedbackCupom(mensagem, tipo = "info") {
  const feedback = document.getElementById("cupom-feedback");
  if (!feedback) return;

  feedback.hidden = false;
  feedback.innerText = mensagem;
  feedback.className = `cupom-feedback ${tipo}`;
}

function aplicarCupomDesconto() {
  const input = document.getElementById("codigo-desconto");
  if (!input) return;

  const codigo = input.value.trim().toUpperCase();
  if (!codigo) {
    estado.cupom = null;
    mostrarFeedbackCupom("Digite um código de desconto.", "erro");
    atualizarResumoFinalizar();
    return;
  }

  const cupomEncontrado = CUPONS_DISPONIVEIS[codigo];
  if (!cupomEncontrado) {
    estado.cupom = null;
    mostrarFeedbackCupom("Cupom inválido ou expirado.", "erro");
    atualizarResumoFinalizar();
    return;
  }

  estado.cupom = { codigo, ...cupomEncontrado };
  const textoDesconto =
    cupomEncontrado.tipo === "percentual"
      ? `${cupomEncontrado.valor}% de desconto`
      : `${formatarMoeda(cupomEncontrado.valor)} de desconto`;

  mostrarFeedbackCupom(`Cupom ${codigo} aplicado: ${textoDesconto}.`, "sucesso");
  atualizarResumoFinalizar();
}

function formatarNumeroWhatsApp(numero) {
  let digitos = String(numero || "").replace(/\D/g, "");
  if (!digitos) return "";
  if ((digitos.length === 10 || digitos.length === 11) && !digitos.startsWith("55")) {
    digitos = `55${digitos}`;
  }
  return digitos;
}

function finalizarPedidoWhatsApp(event) {
  event.preventDefault();

  if (estado.carrinho.length === 0) {
    alert("Seu carrinho está vazio.");
    navegarPara("inicio");
    return;
  }

  const whatsappLoja = formatarNumeroWhatsApp(estado.loja?.whatsapp);
  if (!whatsappLoja) {
    alert("O WhatsApp desta loja não está disponível no momento.");
    return;
  }

  const nome = document.getElementById("cliente-nome")?.value.trim() || "";
  const telefone = document.getElementById("cliente-telefone")?.value.trim() || "";
  const rua = document.getElementById("endereco-rua")?.value.trim() || "";
  const numero = document.getElementById("endereco-numero")?.value.trim() || "";
  const bairro = document.getElementById("endereco-bairro")?.value.trim() || "";
  const complemento = document.getElementById("endereco-complemento")?.value.trim() || "";
  const formaPagamento = document.getElementById("forma-pagamento")?.value.trim() || "";
  const troco = document.getElementById("valor-troco")?.value.trim() || "";
  const observacoes = document.getElementById("observacoes")?.value.trim() || "";

  const enderecoPartes = [`${rua}, ${numero}`, bairro];
  if (complemento) enderecoPartes.push(complemento);
  const enderecoCompleto = enderecoPartes.join(" - ");

  const subtotal = calcularTotalCarrinho();
  const desconto = calcularDesconto(subtotal);
  const total = calcularTotalFinal();

  const linhas = [
    `*Novo Pedido*${estado.loja?.nome ? ` - ${estado.loja.nome}` : ""}`,
    "",
    "*Informações do cliente*",
    `Nome: ${nome}`,
    `Telefone: ${telefone}`,
    `Endereço: ${enderecoCompleto}`,
    "",
    "*Pedido*",
    ...estado.carrinho.map(
      (item) => `${item.qntProduto}x ${item.nomeProduto} - ${formatarMoeda(item.subTotalProduto)}`
    ),
    "",
    `Subtotal: ${formatarMoeda(subtotal)}`,
    ...(desconto > 0 && estado.cupom
      ? [`Desconto (${estado.cupom.codigo}): - ${formatarMoeda(desconto)}`]
      : []),
    `*Total: ${formatarMoeda(total)}*`,
    `Forma de pagamento: ${formaPagamento}`,
    ...(formaPagamento === "Dinheiro" && troco ? [`Troco para: ${troco}`] : []),
    ...(observacoes ? ["", `Observações: ${observacoes}`] : []),
  ];

  const mensagem = linhas.join("\n");
  const urlWhatsApp = `https://wa.me/${whatsappLoja}?text=${encodeURIComponent(mensagem)}`;

  window.open(urlWhatsApp, "_blank", "noopener,noreferrer");
}

function atualizarInterfaceCarrinho() {
  renderizarCarrinho();
  atualizarPrecoCart();
  atualizarBotoesCardapio(obterQuantidadeNoCarrinho);
  atualizarResumoFinalizar();
}

function registrarEventos() {
  document.addEventListener("click", (event) => {
    const navBtn = event.target.closest("[data-nav]");
    if (navBtn) {
      navegarPara(navBtn.dataset.nav);
      return;
    }

    const acaoBtn = event.target.closest("[data-acao]");
    if (!acaoBtn) return;

    const card = acaoBtn.closest(".item-card, .carrinho-item");
    const idProduto = Number(card?.dataset.id);
    if (!idProduto) return;

    if (acaoBtn.dataset.acao === "incrementar") adicionarAoCarrinho(idProduto);
    if (acaoBtn.dataset.acao === "decrementar") diminuirDoCarrinho(idProduto);
  });

  const btnCupom = document.getElementById("btn-aplicar-cupom");
  if (btnCupom) {
    btnCupom.addEventListener("click", aplicarCupomDesconto);
  }

  const selectPagamento = document.getElementById("forma-pagamento");
  const campoTroco = document.getElementById("campo-troco");
  if (selectPagamento && campoTroco) {
    selectPagamento.addEventListener("change", () => {
      campoTroco.hidden = selectPagamento.value !== "Dinheiro";
    });
  }

  const formFinalizar = document.getElementById("form-finalizar");
  if (formFinalizar) {
    formFinalizar.addEventListener("submit", finalizarPedidoWhatsApp);
  }
}

async function init() {
  carregarCarrinhoSalvo();
  renderizarContainerFinal();
  registrarEventos();
  atualizarInterfaceCarrinho();

  if (!estado.idLoja) {
    renderizarLoja();
    return;
  }

  const [loja, resultadoCardapio] = await Promise.all([
    buscarLoja(estado.idLoja),
    buscarProdutosCardapio(estado.idLoja),
  ]);

  estado.loja = loja;
  renderizarLoja();

  if (resultadoCardapio.status >= 400) {
    const el = document.getElementById("cardapio-container");
    if (el) el.innerHTML = `<p>${resultadoCardapio.message}</p>`;
    return;
  }

  const categorias = agruparProdutosPorCategoria(resultadoCardapio.data);
  estado.catalogo.clear();
  for (const cat of categorias) {
    for (const prod of cat.produtos) {
      estado.catalogo.set(prod.id, prod);
    }
  }

  renderizarCardapio(categorias, obterQuantidadeNoCarrinho);
  atualizarInterfaceCarrinho();
}

init();