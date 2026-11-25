'use strict';

const CHAVE_PEDIDOS = 'gelatoart:pedidos';
const CHAVE_LOJA = 'gelatoart:ultima-loja';
const LIMITE_HISTORICO = 50;

const $ = (id) => document.getElementById(id);

// ---------- Armazenamento local (com proteção para modo privado) ----------
function lerPedidos() {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE_PEDIDOS));
    return Array.isArray(dados) ? dados : [];
  } catch {
    return [];
  }
}

function salvarPedidos(pedidos) {
  try {
    localStorage.setItem(CHAVE_PEDIDOS, JSON.stringify(pedidos.slice(0, LIMITE_HISTORICO)));
  } catch { /* armazenamento indisponível */ }
}

// ---------- Toast ----------
let timerToast;
function mostrarToast(mensagem, tipo = '') {
  const toast = $('toast');
  toast.textContent = mensagem;
  toast.className = `toast visivel ${tipo}`;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => toast.classList.remove('visivel'), 3500);
}

// ---------- Mascote ----------
const mascote = $('mascote');
function animarMascote() {
  mascote.classList.remove('feliz');
  void mascote.getBoundingClientRect(); // reinicia a animação
  mascote.classList.add('feliz');
}
mascote.addEventListener('click', animarMascote);
mascote.addEventListener('animationend', (e) => {
  if (e.animationName === 'pular') mascote.classList.remove('feliz');
});

// ---------- 1. Status da conexão + sincronização ----------
const pillStatus = $('status-conexao');

function atualizarIndicadorRede() {
  const online = navigator.onLine;
  pillStatus.classList.toggle('online', online);
  pillStatus.classList.toggle('offline', !online);
  pillStatus.querySelector('.status-texto').textContent = online ? 'Online' : 'Offline';
  pillStatus.querySelector('.status-texto-extra').textContent = online
    ? ' · conectado à fábrica'
    : ' · modo local';
}

function sincronizarPendentes() {
  const pedidos = lerPedidos();
  const pendentes = pedidos.filter((p) => p.status === 'pendente');
  if (!pendentes.length) return;

  pendentes.forEach((p) => { p.status = 'enviado'; });
  salvarPedidos(pedidos);
  renderizar();
  mostrarToast(`${pendentes.length} pedido(s) sincronizado(s) com a fábrica.`);
}

window.addEventListener('online', () => {
  atualizarIndicadorRede();
  sincronizarPendentes();
});
window.addEventListener('offline', () => {
  atualizarIndicadorRede();
  mostrarToast('Sem conexão. Os pedidos serão salvos neste dispositivo.', 'pendente');
});

// ---------- 2. Service Worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .catch((erro) => console.error('Erro no registro do SW:', erro));
  });
}

// ---------- 3. Notificações ----------
const btnNotificacao = $('btn-notificacao');

function marcarAlertasAtivos() {
  btnNotificacao.textContent = 'Alertas ativados';
  btnNotificacao.classList.add('ativo');
  btnNotificacao.disabled = true;
}

if (!('Notification' in window)) {
  btnNotificacao.textContent = 'Notificações indisponíveis neste navegador';
  btnNotificacao.disabled = true;
} else if (Notification.permission === 'granted') {
  marcarAlertasAtivos();
}

btnNotificacao.addEventListener('click', async () => {
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') {
    mostrarToast('Permissão para notificações recusada.', 'pendente');
    return;
  }

  const opcoes = {
    body: 'Alertas de reposição ativados! Você receberá avisos de estoque da fábrica.',
    icon: 'icon.svg',
    badge: 'icon.svg'
  };

  // Em celulares, notificações precisam passar pelo Service Worker
  const registro = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
  if (registro) registro.showNotification('GelatoArt Repositor', opcoes);
  else new Notification('GelatoArt Repositor', opcoes);

  marcarAlertasAtivos();
});

// ---------- 4. Formulário ----------
const form = $('form-reposicao');
const campoSabor = $('sabor');
const campoQtd = $('quantidade');
const campoLoja = $('ponto-venda');
const erroForm = $('erro-form');

try { campoLoja.value = localStorage.getItem(CHAVE_LOJA) || ''; } catch { /* ignora */ }

document.querySelectorAll('.stepper-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const atual = parseInt(campoQtd.value, 10) || 0;
    const novo = Math.min(50, Math.max(1, atual + Number(btn.dataset.passo)));
    campoQtd.value = novo;
  });
});

[campoSabor, campoQtd, campoLoja].forEach((campo) => {
  campo.addEventListener('input', () => campo.removeAttribute('aria-invalid'));
});

function validar() {
  const erros = [];
  const qtd = parseInt(campoQtd.value, 10);

  if (!campoSabor.value) erros.push([campoSabor, 'Selecione um sabor.']);
  if (!Number.isInteger(qtd) || qtd < 1 || qtd > 50) erros.push([campoQtd, 'Informe uma quantidade entre 1 e 50.']);
  if (!campoLoja.value.trim()) erros.push([campoLoja, 'Informe o ponto de venda.']);

  [campoSabor, campoQtd, campoLoja].forEach((c) => c.removeAttribute('aria-invalid'));
  erros.forEach(([campo]) => campo.setAttribute('aria-invalid', 'true'));
  erroForm.textContent = erros.map(([, msg]) => msg).join(' ');

  if (erros.length) erros[0][0].focus();
  return erros.length === 0;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!validar()) return;

  const online = navigator.onLine;
  const pedido = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    sabor: campoSabor.value,
    quantidade: parseInt(campoQtd.value, 10),
    urgencia: form.elements.urgencia.value,
    pontoVenda: campoLoja.value.trim(),
    criadoEm: new Date().toISOString(),
    status: online ? 'enviado' : 'pendente'
  };

  salvarPedidos([pedido, ...lerPedidos()]);
  try { localStorage.setItem(CHAVE_LOJA, pedido.pontoVenda); } catch { /* ignora */ }

  renderizar();
  animarMascote();
  mostrarToast(
    online
      ? `Pedido de ${pedido.quantidade} cuba(s) de ${pedido.sabor} enviado à fábrica.`
      : 'Pedido salvo offline. Será enviado quando a conexão voltar.',
    online ? '' : 'pendente'
  );

  // Mantém o ponto de venda preenchido para agilizar o próximo pedido
  campoSabor.value = '';
  campoQtd.value = 1;
  form.elements.urgencia.value = 'Normal';
});

// ---------- 5. Histórico e indicadores ----------
const lista = $('lista-pedidos');
const listaVazia = $('lista-vazia');
const btnLimpar = $('btn-limpar');
const formatoHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});

function criarEl(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function renderizar() {
  const pedidos = lerPedidos();
  const hoje = new Date().toDateString();
  const deHoje = pedidos.filter((p) => new Date(p.criadoEm).toDateString() === hoje);

  $('kpi-pedidos').textContent = deHoje.length;
  $('kpi-cubas').textContent = deHoje.reduce((soma, p) => soma + p.quantidade, 0);
  $('kpi-pendentes').textContent = pedidos.filter((p) => p.status === 'pendente').length;

  lista.replaceChildren(...pedidos.map((p) => {
    const item = criarEl('li', 'pedido');
    item.append(criarEl('span', 'pedido-qtd', `${p.quantidade}×`));

    const info = criarEl('div', 'pedido-info');
    info.append(
      criarEl('div', 'pedido-sabor', p.sabor),
      criarEl('div', 'pedido-meta', `${p.pontoVenda} · ${formatoHora.format(new Date(p.criadoEm))}`)
    );
    item.append(info);

    const badges = criarEl('div', 'pedido-badges');
    badges.append(criarEl('span', `badge badge-${p.status}`, p.status === 'enviado' ? 'Enviado' : 'Pendente'));
    if (p.urgencia === 'Urgente') badges.append(criarEl('span', 'badge badge-urgente', 'Urgente'));
    item.append(badges);

    return item;
  }));

  listaVazia.hidden = pedidos.length > 0;
  btnLimpar.hidden = pedidos.length === 0;
}

btnLimpar.addEventListener('click', () => {
  const temPendentes = lerPedidos().some((p) => p.status === 'pendente');
  const msg = temPendentes
    ? 'Existem pedidos ainda não enviados. Deseja apagar o histórico mesmo assim?'
    : 'Apagar o histórico de pedidos deste dispositivo?';
  if (!confirm(msg)) return;
  salvarPedidos([]);
  renderizar();
});

// ---------- Inicialização ----------
atualizarIndicadorRede();
renderizar();
if (navigator.onLine) sincronizarPendentes();
