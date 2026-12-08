'use strict';

const prefixo = document.body.dataset.prefix || '';
const produtosPorId = new Map(PRODUTOS.map((produto) => [produto.id, produto]));
const parametros = new URLSearchParams(location.search);
const pertenceAoDepartamento = (produto, categoria) =>
    produto.cat === categoria || Boolean(produto.categoriasExtras?.includes(categoria));
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const preco = (centavos) => moeda.format(centavos / 100);
const normalizar = (valor) =>
    String(valor)
        .trim()
        .toLocaleLowerCase('pt-BR')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

function elemento(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined) no.textContent = texto;
    return no;
}

function miniatura(produto) {
    const imagem = elemento('img');
    imagem.src = prefixo + 'imagens/' + produto.asset;
    imagem.alt = ''; // O nome adjacente identifica a imagem decorativa.
    imagem.width = 124;
    imagem.height = 90;
    imagem.loading = 'lazy';
    return imagem;
}

/* BUSCA GERAL */
const buscaGeral = document.querySelector('.global-search');
if (buscaGeral) {
    const campoBusca = buscaGeral.elements.q;
    if (location.pathname.endsWith('/busca.html'))
        campoBusca.value = (parametros.get('q') || '').slice(0, 100);
    buscaGeral.addEventListener('submit', (evento) => {
        evento.preventDefault();
        const destino = new URL(buscaGeral.action);
        if (campoBusca.value.trim()) destino.searchParams.set('q', campoBusca.value.trim());
        location.assign(destino);
    });
}

/* MENU DE CATEGORIAS */
const menu = document.querySelector('.category-menu');
if (menu) {
    document.addEventListener('click', (evento) => {
        if (menu.open && !menu.contains(evento.target)) menu.open = false;
    });
    menu.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape' && menu.open) {
            menu.open = false;
            menu.querySelector('summary').focus();
        }
    });
}

/* FILTROS E BOTÃO VER MAIS */
// Os cartões continuam no HTML sem JavaScript.
const catalogo = document.querySelector('[data-catalog]');
if (catalogo) {
    const ficha = catalogo.querySelector('[data-filter]');
    const itens = Array.from(catalogo.querySelectorAll('[data-produto]'));
    const resultado = catalogo.querySelector('[data-results]');
    const vazio = catalogo.querySelector('[data-empty]');
    const mais = catalogo.querySelector('[data-more]');
    const lote = Number(catalogo.dataset.limit) || 4;
    let limite = lote;

    // As opções vêm dos produtos do departamento. Várias marcas, por exemplo,
    // podem ser marcadas juntas; grupos diferentes se combinam.
    const grupos = ficha ? [...ficha.querySelectorAll('[data-options]')] : [];
    for (const grupo of grupos) {
        const chave = grupo.dataset.options;
        const opcoes = [
            ...new Set(
                [...itens.map((item) => item.dataset[chave]), grupo.dataset.optionExtra].filter(Boolean),
            ),
        ].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        if (!opcoes.length) {
            grupo.closest('details').hidden = true;
            continue;
        }
        for (const descricao of opcoes) {
            const rotulo = elemento('label', 'filter-option');
            const caixa = elemento('input');
            caixa.type = 'checkbox';
            caixa.name = chave;
            caixa.value = descricao;
            rotulo.append(caixa, elemento('span', '', descricao));
            grupo.append(rotulo);
        }
    }
    const lateral = catalogo.querySelector('[data-sidebar]');
    if (lateral) {
        const expansor = lateral.querySelector('.sidebar-toggle');
        const largura = matchMedia('(max-width: 46rem)');
        const adaptar = () => {
            expansor.open = !largura.matches || Boolean(parametros.get('q'));
        };
        adaptar();
        largura.addEventListener('change', adaptar);
        lateral.hidden = false;
    }

    // A barra usa centavos e começa no maior preço do departamento.
    const faixa = ficha?.querySelector('[data-price-range]');
    const barra = faixa?.querySelector('input[type="range"]');
    if (barra) {
        const valores = itens
            .map((item) => Number(item.dataset.cent))
            .filter((valor) => Number.isSafeInteger(valor) && valor >= 0);
        const menor = valores.length ? Math.min(...valores) : 0;
        const maior = valores.length ? Math.max(...valores) : 0;
        barra.min = String(menor);
        barra.max = String(maior);
        barra.defaultValue = barra.max;
        barra.value = barra.max;
        barra.disabled = menor === maior;
        faixa.querySelector('[data-price-min]').textContent = preco(menor);
        faixa.querySelector('[data-price-max]').textContent = menor === maior ? '' : preco(maior);
    }

    const consulta = (parametros.get('q') || '').slice(0, 100);

    function filtrar(limpo = false, expandiu = false) {
        const ler = (campo) => (limpo ? '' : ficha?.elements.namedItem(campo)?.value || '');
        // Sem o formulário local, a página de resultados usa o termo do cabeçalho enviado na URL.
        const termos = normalizar(ficha ? ler('q') : consulta)
            .split(/\s+/)
            .filter(Boolean);
        const cat = ler('cat');
        const ativos = limpo
            ? []
            : grupos
                  .map((grupo) => ({
                      chave: grupo.dataset.options,
                      valores: [...grupo.querySelectorAll('input:checked')].map((campo) => campo.value),
                  }))
                  .filter((grupo) => grupo.valores.length);
        const maximo = barra ? Number(limpo ? barra.max : barra.value) : Infinity;
        if (barra) {
            const exibicao = preco(maximo);
            faixa.querySelector('[data-price-value]').textContent = exibicao;
            barra.setAttribute('aria-valuetext', 'Até ' + exibicao);
        }
        const anterior = limite - lote;
        let total = 0;
        let novoLink;
        for (const item of itens) {
            const texto = normalizar(
                item.textContent +
                    ' ' +
                    item.dataset.brand +
                    ' ' +
                    (item.dataset.searchKind || item.dataset.kind) +
                    ' ' +
                    DEPARTAMENTOS[item.dataset.cat] +
                    ' ' +
                    (DEPARTAMENTOS[item.dataset.catExtra] || ''),
            );
            const bate =
                termos.every((termo) => texto.includes(termo)) &&
                ativos.every(({ chave, valores }) => valores.includes(item.dataset[chave])) &&
                (!cat || cat === item.dataset.cat || cat === item.dataset.catExtra) &&
                Number(item.dataset.cent) <= maximo;
            item.hidden = !(bate && total < limite);
            if (bate && total === anterior) novoLink = item.querySelector('a');
            if (bate) total += 1;
        }
        resultado.textContent = total
            ? 'Mostrando ' +
              Math.min(total, limite) +
              ' de ' +
              total +
              (total === 1 ? ' produto.' : ' produtos.')
            : '0 produtos encontrados.';
        vazio.hidden = total > 0;
        mais.hidden = total <= limite;
        if (expandiu && novoLink) novoLink.focus();
    }

    function reiniciar() {
        limite = lote;
        filtrar();
    }
    if (ficha) {
        ficha.elements.q.value = consulta;
        ficha.addEventListener('submit', (evento) => {
            evento.preventDefault();
            reiniciar();
        });
        ficha.addEventListener('input', reiniciar);
        ficha.addEventListener('change', reiniciar);
        ficha.addEventListener('reset', () => {
            limite = lote;
            filtrar(true);
        });
        ficha.hidden = false;
    }
    mais.addEventListener('click', () => {
        limite += lote;
        filtrar(false, true);
    });
    filtrar();
}

/* ARMAZENAMENTO LOCAL */
// O estado do carrinho só contém códigos e quantidades.
// Em file://, o estado da mesma aba também é mantido em window.name.
const CHAVE = 'agrolar-academico-itens-v1';
const PREFIXO_JANELA = CHAVE + ':';
const CHAVE_FAVORITOS = 'agrolar-academico-favoritos-v1';

// No modo local, os favoritos e o carrinho compartilham o estado da aba,
// mas são guardados separadamente. Também aceita o formato antigo do carrinho.
function lerEstadoDaAba() {
    if (location.protocol !== 'file:' || !window.name.startsWith(PREFIXO_JANELA)) return {};
    try {
        const dados = JSON.parse(window.name.slice(PREFIXO_JANELA.length));
        if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return {};
        return 'carrinho' in dados || 'favoritos' in dados ? dados : { carrinho: dados };
    } catch (_) {
        return {};
    }
}

function gravarEstadoDaAba(alteracao) {
    if (location.protocol === 'file:') {
        window.name = PREFIXO_JANELA + JSON.stringify({ ...lerEstadoDaAba(), ...alteracao });
    }
}
const MAXIMO = 999;
const fracionavel = (produto) => produto.unit === 'kg' || produto.unit === 'm';
const passo = (produto) => (fracionavel(produto) ? 0.1 : 1);
const arredondarQtd = (valor) => Math.round(valor * 10) / 10;

function quantidadeValida(produto, valor) {
    const quantidade = Number(valor);
    return (
        Number.isFinite(quantidade) &&
        quantidade >= passo(produto) &&
        quantidade <= MAXIMO &&
        (fracionavel(produto) ? arredondarQtd(quantidade) === quantidade : Number.isInteger(quantidade))
    );
}

function lerCarrinho() {
    try {
        const dados = lerEstadoDaAba().carrinho ?? JSON.parse(localStorage.getItem(CHAVE) || '{}');
        if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return {};
        const limpo = {};
        for (const [id, qtd] of Object.entries(dados)) {
            const produto = produtosPorId.get(id);
            if (produto && quantidadeValida(produto, qtd)) limpo[id] = Number(qtd);
        }
        return limpo;
    } catch (_) {
        return {};
    }
}

function atualizarContador() {
    const quantidade = Object.keys(lerCarrinho()).length;
    for (const contador of document.querySelectorAll('[data-cart-count]')) {
        contador.textContent = quantidade;
        contador.hidden = quantidade === 0;
        contador
            .closest('a')
            .setAttribute(
                'aria-label',
                quantidade ? 'Carrinho: ' + quantidade + ' produtos' : 'Carrinho vazio',
            );
    }
}

function gravarCarrinho(dados) {
    const texto = JSON.stringify(dados);
    gravarEstadoDaAba({ carrinho: dados });
    try {
        localStorage.setItem(CHAVE, texto);
    } catch (_) {
        /* Navegação local ainda pode usar window.name. */
    }
    atualizarContador();
}

function lerFavoritos() {
    try {
        const dados =
            lerEstadoDaAba().favoritos ?? JSON.parse(localStorage.getItem(CHAVE_FAVORITOS) || '[]');
        return new Set(Array.isArray(dados) ? dados.filter((id) => produtosPorId.has(id)) : []);
    } catch (_) {
        return new Set();
    }
}

function gravarFavoritos(favoritos) {
    const ids = [...favoritos];
    gravarEstadoDaAba({ favoritos: ids });
    try {
        localStorage.setItem(CHAVE_FAVORITOS, JSON.stringify(ids));
    } catch (_) {
        /* O modo local usa o estado da aba. */
    }
}

/* FAVORITOS */
const botaoFavorito = document.querySelector('.favorite-button');
if (botaoFavorito) {
    const id = document.querySelector('[data-add-product]')?.dataset.addProduct;
    const texto = botaoFavorito.querySelector('span');
    const atualizarFavorito = () => {
        const salvo = lerFavoritos().has(id);
        botaoFavorito.dataset.salvo = String(salvo);
        texto.textContent = salvo ? 'Remover dos Favoritos' : 'Adicionar aos Favoritos';
    };
    if (produtosPorId.has(id)) {
        botaoFavorito.addEventListener('click', () => {
            const favoritos = lerFavoritos();
            if (favoritos.has(id)) favoritos.delete(id);
            else favoritos.add(id);
            gravarFavoritos(favoritos);
            atualizarFavorito();
        });
        window.addEventListener('pageshow', atualizarFavorito);
        window.addEventListener('storage', (evento) => {
            if (evento.key === CHAVE_FAVORITOS || evento.key === null) atualizarFavorito();
        });
        atualizarFavorito();
        botaoFavorito.closest('.detail-favorite').hidden = false;
    }
}

const paginaFavoritos = document.querySelector('[data-favorites-page]');
if (paginaFavoritos) {
    const listaFavoritos = paginaFavoritos.querySelector('[data-favorites-list]');
    const vazioFavoritos = paginaFavoritos.querySelector('[data-favorites-empty]');
    const totalFavoritos = paginaFavoritos.querySelector('[data-favorites-count]');

    function mostrarFavoritos() {
        const ids = [...lerFavoritos()];
        listaFavoritos.replaceChildren(
            ...ids.map((id) => {
                const produto = produtosPorId.get(id);
                const item = elemento('li', 'product-card');
                const link = elemento('a', 'product-link');
                link.href = 'produtos/' + id + '.html';
                const detalhes = elemento('span', 'product-info');
                detalhes.append(
                    elemento('strong', '', produto.name),
                    elemento(
                        'span',
                        'price',
                        preco(produto.cent) + (fracionavel(produto) ? ' / ' + produto.unit : ''),
                    ),
                );
                link.append(miniatura(produto), detalhes);
                const remover = elemento('button', 'text-button', 'Remover dos favoritos');
                remover.type = 'button';
                remover.setAttribute('aria-label', 'Remover ' + produto.name + ' dos favoritos');
                remover.addEventListener('click', () => {
                    const posicao = [...listaFavoritos.children].indexOf(item);
                    const favoritos = lerFavoritos();
                    favoritos.delete(id);
                    gravarFavoritos(favoritos);
                    mostrarFavoritos();
                    const vizinho = listaFavoritos.children[posicao] || listaFavoritos.lastElementChild;
                    (vizinho?.querySelector('button') || vazioFavoritos.querySelector('a'))?.focus();
                });
                item.append(link, remover);
                return item;
            }),
        );
        vazioFavoritos.hidden = ids.length !== 0;
        totalFavoritos.textContent =
            ids.length === 1 ? '1 produto favorito.' : ids.length + ' produtos favoritos.';
    }

    window.addEventListener('pageshow', mostrarFavoritos);
    window.addEventListener('storage', (evento) => {
        if (evento.key === CHAVE_FAVORITOS || evento.key === null) mostrarFavoritos();
    });
    mostrarFavoritos();
}

function campoQuantidade(produto, qtd, id) {
    const campo = elemento('input', 'quantity');
    campo.type = 'number';
    if (id) campo.id = id;
    campo.min = passo(produto);
    campo.max = MAXIMO;
    campo.step = passo(produto);
    campo.inputMode = fracionavel(produto) ? 'decimal' : 'numeric';
    campo.value = qtd;
    campo.required = true;
    return campo;
}

atualizarContador();
window.addEventListener('pageshow', atualizarContador);
window.addEventListener('storage', (evento) => {
    if (evento.key === CHAVE || evento.key === null) atualizarContador();
});

/* GALERIA DO PRODUTO */
const galeria = document.querySelector('[data-gallery]');
if (galeria) {
    const principal = galeria.querySelector('.detail-image img');
    const fotos = [
        { src: principal.getAttribute('src'), alt: principal.alt },
        ...Array.from(galeria.querySelectorAll('[data-gallery-extra]'), (link) => ({
            src: link.getAttribute('href'),
            alt: link.dataset.alt || principal.alt,
        })),
    ];
    const caixa = galeria.querySelector('[data-gallery-thumbs]');
    const ampliar = galeria.querySelector('[data-gallery-zoom]');
    const anterior = galeria.querySelector('[data-gallery-prev]');
    const seguinte = galeria.querySelector('[data-gallery-next]');
    const dialogo = galeria.querySelector('[data-gallery-dialog]');
    const ampliada = dialogo.querySelector('img');
    let indice = 0;
    const miniaturas = fotos.map((foto, i) => {
        const botao = elemento('button', 'gallery-thumb');
        const imagem = elemento('img');
        imagem.src = foto.src;
        imagem.alt = '';
        botao.type = 'button';
        botao.setAttribute('aria-label', 'Mostrar imagem ' + (i + 1) + ': ' + foto.alt);
        botao.append(imagem);
        botao.addEventListener('click', () => mostrar(i));
        caixa.append(botao);
        return botao;
    });
    function mostrar(n) {
        indice = (n + fotos.length) % fotos.length;
        principal.src = fotos[indice].src;
        principal.alt = fotos[indice].alt;
        miniaturas.forEach((botao, i) => botao.setAttribute('aria-pressed', String(i === indice)));
    }
    caixa.hidden = false;
    anterior.hidden = seguinte.hidden = fotos.length < 2;
    anterior.addEventListener('click', () => mostrar(indice - 1));
    seguinte.addEventListener('click', () => mostrar(indice + 1));
    ampliar.hidden = typeof dialogo.showModal !== 'function';
    ampliar.addEventListener('click', () => {
        ampliada.src = principal.src;
        ampliada.alt = principal.alt;
        dialogo.showModal();
    });
    mostrar(0);
}

/* ADIÇÃO AO CARRINHO PELA FICHA DO PRODUTO */
const adicionarProduto = document.querySelector('[data-add-product]');
if (adicionarProduto) {
    const produto = produtosPorId.get(adicionarProduto.dataset.addProduct);
    const mensagem = document.querySelector('[data-add-feedback]');
    const verCarrinho = document.querySelector('[data-view-cart]');
    if (produto && mensagem && verCarrinho) {
        const seletor = document.querySelector('[data-product-quantity]');
        const escolha = seletor?.querySelector('input');
        if (escolha) {
            escolha.min = passo(produto);
            escolha.max = MAXIMO;
            escolha.step = passo(produto);
            escolha.inputMode = fracionavel(produto) ? 'decimal' : 'numeric';
            if (fracionavel(produto))
                escolha.setAttribute('aria-label', 'Quantidade em ' + produto.unit);
            const menos = seletor.querySelector('[data-quantity-down]');
            const mais = seletor.querySelector('[data-quantity-up]');
            function atualizarBotoes() {
                menos.disabled = Number(escolha.value) <= passo(produto);
                mais.disabled = Number(escolha.value) >= MAXIMO;
            }
            function deslocar(delta) {
                const atual = Number(escolha.value);
                const base = quantidadeValida(produto, atual) ? atual : 1;
                escolha.value = arredondarQtd(Math.min(MAXIMO, Math.max(passo(produto), base + delta)));
                atualizarBotoes();
            }
            menos.addEventListener('click', () => deslocar(-passo(produto)));
            mais.addEventListener('click', () => deslocar(passo(produto)));
            escolha.addEventListener('input', atualizarBotoes);
            atualizarBotoes();
            seletor.hidden = false;
        }
        adicionarProduto.hidden = false;
        adicionarProduto.addEventListener('click', () => {
            const adicionar = escolha ? Number(escolha.value) : 1;
            if (!quantidadeValida(produto, adicionar)) {
                mensagem.textContent = 'Informe uma quantidade válida.';
                escolha?.reportValidity();
                escolha?.focus();
                return;
            }
            const dados = lerCarrinho();
            const quantidade = arredondarQtd((dados[produto.id] || 0) + adicionar);
            if (!quantidadeValida(produto, quantidade)) {
                mensagem.textContent = 'Limite de quantidade atingido para este produto.';
                return;
            }
            dados[produto.id] = quantidade;
            gravarCarrinho(dados);
            const unidade =
                produto.unit === 'un'
                    ? quantidade === 1
                        ? 'unidade'
                        : 'unidades'
                    : produto.unit === 'kit'
                      ? quantidade === 1
                          ? 'kit'
                          : 'kits'
                      : produto.unit;
            mensagem.textContent =
                'Produto adicionado. No carrinho: ' + decimal.format(quantidade) + ' ' + unidade + '.';
            verCarrinho.hidden = false;
        });
    }
}

/* FORMULÁRIO DE ORÇAMENTO */
// Seis produtos por categoria e mais seis a cada clique.
// A seleção continua marcada ao trocar de categoria ou ver outro lote.
const formulario = document.querySelector('#orcamento');
if (formulario) {
    const categoria = formulario.elements.categoria;
    const contato = formulario.elements.contato;
    const nome = formulario.elements.nome;
    const endereco = formulario.elements.endereco;
    const numeroEndereco = formulario.elements.numero;
    const camposDeDados = [nome, endereco, numeroEndereco, contato];
    const lista = document.querySelector('#produtos-orcamento');
    const mais = document.querySelector('#ver-mais-orcamento');
    const aviso = document.querySelector('#escolha-categoria');
    const status = document.querySelector('#status-selecao');
    const erro = document.querySelector('#erro-orcamento');
    const selecionados = new Map();
    const quantidades = new Map();
    const lote = 6;
    let limite = lote;

    function anunciar(mensagem = '') {
        erro.textContent = mensagem;
        erro.hidden = !mensagem;
    }

    function cartaoSelecao(produto) {
        const card = elemento('li', 'selection-card');
        const linha = elemento('label', 'selection-title');
        const caixa = elemento('input');
        caixa.type = 'checkbox';
        caixa.dataset.selectId = produto.id;
        caixa.checked = selecionados.has(produto.id);
        linha.append(caixa, miniatura(produto), elemento('strong', '', produto.name));
        const detalhes = elemento('div', 'selection-controls');
        const valor = elemento(
            'span',
            'price',
            preco(produto.cent) + (fracionavel(produto) ? ' / ' + produto.unit : ''),
        );
        const etiqueta = elemento('label', 'qty-label', 'Qtd.');
        etiqueta.htmlFor = 'q-' + produto.id;
        const campo = campoQuantidade(produto, quantidades.get(produto.id) ?? 1, etiqueta.htmlFor);
        campo.setAttribute(
            'aria-label',
            'Quantidade de ' + produto.name + (fracionavel(produto) ? ', em ' + produto.unit : ''),
        );
        campo.disabled = !caixa.checked;
        caixa.addEventListener('change', () => {
            anunciar();
            campo.disabled = !caixa.checked;
            if (caixa.checked) selecionados.set(produto.id, campo.value);
            else selecionados.delete(produto.id);
            informar();
        });
        campo.addEventListener('input', () => {
            anunciar();
            quantidades.set(produto.id, campo.value);
            if (caixa.checked) selecionados.set(produto.id, campo.value);
        });
        detalhes.append(valor, etiqueta, campo);
        card.append(linha, detalhes);
        return card;
    }

    function informar(total) {
        const disponiveis =
            total ?? PRODUTOS.filter((p) => pertenceAoDepartamento(p, categoria.value)).length;
        const mensagens = [];
        if (categoria.value)
            mensagens.push(
                'Mostrando ' + Math.min(disponiveis, limite) + ' de ' + disponiveis + ' produtos.',
            );
        if (selecionados.size)
            mensagens.push(
                selecionados.size +
                    (selecionados.size === 1 ? ' produto selecionado.' : ' produtos selecionados.'),
            );
        status.textContent = mensagens.join(' ');
    }

    function renderizar(inicioNovo) {
        const disponiveis = PRODUTOS.filter((p) => pertenceAoDepartamento(p, categoria.value));
        lista.replaceChildren(...disponiveis.slice(0, limite).map(cartaoSelecao));
        aviso.hidden = Boolean(categoria.value) && disponiveis.length > 0;
        aviso.textContent = categoria.value
            ? 'Não há produtos nesta categoria.'
            : 'Selecione uma categoria para ver os produtos.';
        mais.hidden = limite >= disponiveis.length;
        informar(disponiveis.length);
        if (typeof inicioNovo === 'number') lista.children[inicioNovo]?.querySelector('input')?.focus();
    }

    categoria.addEventListener('change', () => {
        limite = lote;
        anunciar();
        renderizar();
    });
    for (const campo of camposDeDados) {
        campo.addEventListener('input', () => campo.setCustomValidity(''));
    }
    mais.addEventListener('click', () => {
        const antes = limite;
        limite += lote;
        renderizar(antes);
    });

    formulario.addEventListener('submit', (evento) => {
        evento.preventDefault();
        anunciar();
        const partesNome = nome.value.trim().split(/\s+/);
        const parteValida = /^[\p{L}][\p{L}\p{M}]*(?:[’'\u002D][\p{L}][\p{L}\p{M}]*)*\.?$/u;
        const nomeValido =
            partesNome.length >= 2 && partesNome.every((parte) => parteValida.test(parte));
        nome.setCustomValidity(nomeValido ? '' : 'Informe nome e sobrenome, sem números.');
        endereco.setCustomValidity(
            /\p{L}/u.test(endereco.value) ? '' : 'Informe o nome da rua, avenida ou localidade.',
        );
        const numeroValido = /^(?:\d+(?:\s*[a-z])?|s\s*\/\s*n)$/i.test(numeroEndereco.value.trim());
        numeroEndereco.setCustomValidity(
            numeroValido ? '' : 'Informe o número, como 123 ou 123A, ou digite s/n.',
        );
        const telefone = contato.value.trim();
        const telefoneValido =
            /^[+()\d\s-]+$/.test(telefone) && [10, 11].includes(telefone.replace(/\D/g, '').length);
        contato.setCustomValidity(
            telefoneValido ? '' : 'Informe um telefone com DDD, usando 10 ou 11 dígitos.',
        );
        if (!formulario.reportValidity()) return;
        if (!selecionados.size) {
            anunciar('Selecione ao menos um produto antes de enviar ao carrinho.');
            lista.querySelector('input')?.focus();
            return;
        }
        const dados = lerCarrinho();
        for (const [id, qtd] of selecionados) {
            const item = produtosPorId.get(id);
            if (!quantidadeValida(item, qtd)) {
                anunciar('Confira a quantidade de ' + item.name + '.');
                return;
            }
            const total = arredondarQtd((dados[id] || 0) + Number(qtd));
            if (total > MAXIMO) {
                anunciar('A quantidade de ' + item.name + ' ultrapassa o limite de ' + MAXIMO + '.');
                return;
            }
            dados[id] = total;
        }
        gravarCarrinho(dados);
        formulario.reset(); // Não persiste nem transmite os campos de contato.
        location.assign(prefixo + 'carrinho.html');
    });

    function limpar() {
        selecionados.clear();
        quantidades.clear();
        for (const campo of camposDeDados) campo.setCustomValidity('');
        anunciar();
        limite = lote;
    }
    formulario.addEventListener('reset', () => {
        limpar();
        setTimeout(renderizar, 0);
    });

    const solicitado = produtosPorId.get(parametros.get('produto'));
    if (solicitado) {
        categoria.value = solicitado.cat;
        selecionados.set(solicitado.id, '1');
        const indice = PRODUTOS.filter((p) => pertenceAoDepartamento(p, solicitado.cat)).findIndex(
            (p) => p.id === solicitado.id,
        );
        limite = Math.ceil((indice + 1) / lote) * lote;
    }
    formulario.hidden = false;
    renderizar();
}

/* CARRINHO E SIMULAÇÃO DE PAGAMENTO */
const quadro = document.querySelector('#carrinho-layout');
if (quadro) {
    const lista = document.querySelector('#itens-carrinho');
    const vazio = document.querySelector('#carrinho-vazio');
    const status = document.querySelector('#status-carrinho');
    const resumo = document.querySelector('#resumo-final');
    const fechar = document.querySelector('#finalizar');
    const opcoesPagamento = [...quadro.querySelectorAll('[data-payment]')];
    const nomesPagamento = { pix: 'Pix', cartao: 'Cartão' };
    let formaPagamento = '';
    const modoDosItens = () => formaPagamento || 'pix';
    const nomeDoModo = (modo) => (modo === 'cartao' ? 'no cartão' : 'no Pix');
    // Calcula em centavos. Cada subtotal é arredondado antes de entrar na soma.
    function precoUnitario(produto, modo) {
        if (modo === 'cartao') {
            return produto.cardCent;
        }
        return produto.cent;
    }

    function subtotal(produto, quantidade, modo) {
        return Math.round(precoUnitario(produto, modo) * quantidade);
    }

    function somaItens(linhas, modo) {
        let total = 0;
        for (const [id, quantidade] of linhas) {
            const produto = produtosPorId.get(id);
            total += subtotal(produto, quantidade, modo);
        }
        return total;
    }

    const unidade = (produto) => ({ un: 'un.', kit: 'kit', kg: 'kg', m: 'm' })[produto.unit];

    function alterarQuantidade(id, nova, acao) {
        const dados = lerCarrinho();
        const produto = produtosPorId.get(id);
        if (dados[id] === undefined || !quantidadeValida(produto, nova)) return;
        dados[id] = Number(nova);
        gravarCarrinho(dados);
        renderizarCarrinho(acao ? { id, acao } : null);
        status.textContent =
            'Quantidade de ' +
            produto.name +
            ' atualizada. Total ' +
            nomeDoModo(modoDosItens()) +
            ': ' +
            preco(somaItens(Object.entries(dados), modoDosItens()));
    }

    function linhaCarrinho(produto, qtd) {
        const linha = elemento('li', 'cart-row');
        const link = elemento('a', 'cart-product');
        link.href = prefixo + 'produtos/' + produto.id + '.html';
        const titulos = elemento('span', 'cart-product-info');
        const modo = modoDosItens();
        titulos.append(
            elemento('strong', '', produto.name),
            elemento('small', 'note', preco(precoUnitario(produto, modo)) + ' / ' + unidade(produto)),
        );
        link.append(miniatura(produto), titulos);
        const controles = elemento('div', 'cart-stepper');
        const campo = campoQuantidade(produto, qtd);
        campo.setAttribute('aria-label', 'Quantidade de ' + produto.name + ' em ' + unidade(produto));
        campo.addEventListener('change', () => {
            if (!quantidadeValida(produto, campo.value)) {
                campo.value = qtd;
                status.textContent = 'Quantidade inválida. O valor anterior foi mantido.';
                return;
            }
            alterarQuantidade(produto.id, campo.value);
        });
        for (const [simbolo, acao, sinal] of [
            ['−', 'diminuir', -1],
            ['+', 'aumentar', 1],
        ]) {
            const botao = elemento('button', 'step-button', simbolo);
            botao.type = 'button';
            botao.dataset.acao = acao;
            botao.disabled = !quantidadeValida(produto, arredondarQtd(qtd + passo(produto) * sinal));
            botao.setAttribute(
                'aria-label',
                (sinal < 0 ? 'Diminuir' : 'Aumentar') + ' quantidade de ' + produto.name,
            );
            botao.addEventListener('click', () =>
                alterarQuantidade(produto.id, arredondarQtd(qtd + passo(produto) * sinal), acao),
            );
            controles.append(botao);
            if (sinal < 0) controles.append(campo);
        }
        const pagamento = elemento('div', 'line-total');
        pagamento.append(
            elemento('small', 'note', 'Subtotal ' + nomeDoModo(modo)),
            elemento('strong', 'price', preco(subtotal(produto, qtd, modo))),
        );
        const remover = elemento('button', 'text-button', 'Remover');
        remover.type = 'button';
        remover.setAttribute('aria-label', 'Remover ' + produto.name);
        remover.addEventListener('click', () => {
            const dados = lerCarrinho();
            delete dados[produto.id];
            gravarCarrinho(dados);
            renderizarCarrinho();
            const primeiroLink = lista.querySelector('a') || vazio.querySelector('a');
            primeiroLink?.focus();
            status.textContent = produto.name + ' removido do carrinho.';
        });
        pagamento.append(remover);
        linha.dataset.cartId = produto.id;
        linha.append(link, controles, pagamento);
        return linha;
    }

    function renderizarCarrinho(foco) {
        const dados = lerCarrinho();
        const linhas = Object.entries(dados);
        // Atualiza os itens e o contador sempre que o carrinho muda.
        lista.textContent = '';
        let quantidade = 0;
        let somenteUnidades = true;
        for (const [id, qtd] of linhas) {
            const produto = produtosPorId.get(id);
            lista.appendChild(linhaCarrinho(produto, qtd));
            quantidade += qtd;
            if (produto.unit !== 'un') {
                somenteUnidades = false;
            }
        }

        const temItens = linhas.length > 0;
        quadro.hidden = !temItens;
        vazio.hidden = temItens;
        resumo.hidden = true;
        if (!temItens) {
            formaPagamento = '';
        }
        somenteUnidades = temItens && somenteUnidades;
        document.querySelector('#quantidade-total').textContent = somenteUnidades
            ? decimal.format(quantidade) + (quantidade === 1 ? ' unidade' : ' unidades')
            : linhas.length + (linhas.length === 1 ? ' produto no carrinho' : ' produtos no carrinho');
        document.querySelector('#total-pix').textContent = preco(somaItens(linhas, 'pix'));
        document.querySelector('#total-cartao').textContent = preco(somaItens(linhas, 'cartao'));
        fechar.disabled = !linhas.length || !formaPagamento;
        document.querySelector('#ajuda-pagamento').hidden = Boolean(formaPagamento);
        for (const botao of opcoesPagamento) {
            const selecionado = botao.dataset.payment === formaPagamento;
            botao.closest('[data-payment-box]').classList.toggle('is-selected', selecionado);
            botao.setAttribute('aria-pressed', String(selecionado));
            botao.classList.toggle('outline', !selecionado);
            botao.textContent = selecionado ? 'Adicionado ✓' : 'Adicionar';
        }
        if (foco) {
            const linha = [...lista.children].find((no) => no.dataset.cartId === foco.id);
            (
                linha?.querySelector('[data-acao=' + foco.acao + ']:not(:disabled)') ||
                linha?.querySelector('input')
            )?.focus();
        }
    }

    // O clique escolhe o pagamento e atualiza o total exibido.
    for (const botao of opcoesPagamento) {
        botao.addEventListener('click', () => {
            const escolha = botao.dataset.payment;
            if (escolha !== 'pix' && escolha !== 'cartao') return;
            const atualizaResumo = !resumo.hidden;
            if (formaPagamento === escolha) return;
            formaPagamento = escolha;
            renderizarCarrinho();
            if (atualizaResumo) mostrarResumo(false);
            status.textContent =
                nomesPagamento[escolha] +
                ' selecionado. Total: ' +
                preco(somaItens(Object.entries(lerCarrinho()), escolha));
        });
    }

    function mostrarResumo(moverFoco) {
        const dados = lerCarrinho();
        const linhas = Object.entries(dados);
        if (!linhas.length || !formaPagamento) return;
        const itensResumo = document.querySelector('#resumo-itens');
        itensResumo.textContent = '';
        for (const [id, qtd] of linhas) {
            const produto = produtosPorId.get(id);
            const descricao =
                produto.name +
                ': ' +
                decimal.format(qtd) +
                ' ' +
                unidade(produto) +
                ' • ' +
                preco(subtotal(produto, qtd, formaPagamento));
            itensResumo.appendChild(elemento('li', '', descricao));
        }
        document.querySelector('#resumo-pagamento').textContent = nomesPagamento[formaPagamento];
        document.querySelector('#resumo-total').textContent = preco(somaItens(linhas, formaPagamento));
        resumo.hidden = false;
        if (moverFoco) {
            resumo.focus();
            status.textContent = 'Resumo do orçamento gerado.';
        }
    }
    fechar.addEventListener('click', () => mostrarResumo(true));

    document.querySelector('#imprimir').addEventListener('click', () => window.print());
    window.addEventListener('pageshow', () => renderizarCarrinho());
    window.addEventListener('storage', (evento) => {
        if (evento.key === CHAVE || evento.key === null) renderizarCarrinho();
    });
    renderizarCarrinho();
}
