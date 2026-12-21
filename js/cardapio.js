import { supabase } from "./supabase.js";

const URL_IMG_PADRAO =
  "https://hqxvifficctpdmsxmaoc.supabase.co/storage/v1/object/public/teste/Sem%20foto.png";

export function obterIdLojaDaUrl() {
  const pathname = window.location.pathname.replace(/\/+$/, "");

  if (
    pathname === "" ||
    pathname === "/" ||
    pathname === "/cardapio" ||
    pathname === "/cardapio.html"
  ) {
    const params = new URLSearchParams(window.location.search);
    return validarIdPositivo(params.get("id"));
  }

  const partes = pathname.split("/").filter(Boolean);
  if (partes[0] === "cardapio" && partes[1]) {
    return validarIdPositivo(partes[1]);
  }

  const params = new URLSearchParams(window.location.search);
  return validarIdPositivo(params.get("id"));
}

function validarIdPositivo(valor) {
  if (!valor) return null;
  const limpo = String(valor).trim();
  if (!/^\d+$/.test(limpo)) return null;

  const id = Number(limpo);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function buscarProdutosCardapio(idLoja = obterIdLojaDaUrl()) {
  if (!idLoja) {
    return { status: 404, error: "Not Found", message: "ID da loja inválido ou não informado.", data: [] };
  }

  const { data, error } = await supabase.rpc("produtos_cardapio", {
    p_id_loja: idLoja,
  });

  if (error) {
    console.error("Erro ao buscar produtos do cardápio:", error);
    return { status: 500, error: "Internal Server Error", message: "Erro ao consultar cardápio.", data: [] };
  }

  if (!Array.isArray(data) || data.length === 0) {
    return { status: 404, error: "Not Found", message: "Nenhum produto encontrado.", data: [] };
  }

  return { status: 200, data };
}

export function agruparProdutosPorCategoria(linhas = []) {
  const mapaCategorias = new Map();

  for (const item of linhas) {
    const chave = item.categoria_id ?? item.categoria;

    if (!mapaCategorias.has(chave)) {
      mapaCategorias.set(chave, {
        categoria_id: item.categoria_id,
        categoria: item.categoria,
        produtos: [],
      });
    }

    if (item.produto_id != null) {
      mapaCategorias.get(chave).produtos.push({
        id: Number(item.produto_id),
        nome: item.produto ?? "",
        descricao: item.descricao ?? "",
        imagem: item.produto_imagem || URL_IMG_PADRAO,
        preco: Number(item.produto_preco ?? 0),
      });
    }
  }

  return Array.from(mapaCategorias.values());
}

export function renderizarBotoesQuantidadeCard(qnt = 0) {
  if (qnt > 0) {
    return `
      <div class="item-qnt">
        <button type="button" class="btn-mais" data-acao="incrementar">&#43;</button>
        <p>${qnt}</p>
        <button type="button" class="btn-menos" data-acao="decrementar">&#8722;</button>
      </div>`;
  }

  return `
    <div class="item-qnt">
      <button type="button" class="btn-mais" data-acao="incrementar">&#43;</button>
    </div>`;
}

export function renderizarCardapio(categorias, obterQuantidade, containerId = "cardapio-container") {
  const container = document.getElementById(containerId);
  if (!container) return;

  const formatarBRL = (v) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const fragment = document.createDocumentFragment();

  categorias.forEach((categoriaObj) => {
    const categoriaDiv = document.createElement("div");
    categoriaDiv.classList.add("categoria-container");

    const titulo = document.createElement("h2");
    titulo.textContent = categoriaObj.categoria;
    categoriaDiv.appendChild(titulo);

    const lista = document.createElement("div");
    lista.classList.add("item-container");

    (categoriaObj.produtos || []).forEach((produto) => {
      const qntAtual = obterQuantidade ? obterQuantidade(produto.id) : 0;
      const card = document.createElement("div");
      card.className = "item-card";
      card.dataset.id = String(produto.id);
      card.dataset.nome = produto.nome;

      card.innerHTML = `
        <div class="item-org">
          <div class="g-esquerda">
            <img src="${produto.imagem}" alt="${produto.nome}">
            <div class="item-text">
              <h3>${produto.nome}</h3>
              <p class="descricao-cardapio">${produto.descricao}</p>
              <h3>${formatarBRL(produto.preco)}</h3>
            </div>
          </div>
          <div class="btn-quantidade">
            ${renderizarBotoesQuantidadeCard(qntAtual)}
          </div>
        </div>
      `;
      lista.appendChild(card);
    });

    categoriaDiv.appendChild(lista);
    fragment.appendChild(categoriaDiv);
  });

  container.replaceChildren(fragment);
}

export function atualizarBotoesCardapio(obterQuantidade) {
  document.querySelectorAll("#cardapio-container .item-card").forEach((card) => {
    const id = Number(card.dataset.id);
    const btnContainer = card.querySelector(".btn-quantidade");
    if (btnContainer) {
      btnContainer.innerHTML = renderizarBotoesQuantidadeCard(obterQuantidade(id));
    }
  });
}