const API = 'https://brasilapi.com.br';

// ---------- UTILITÁRIOS ----------

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function showError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideError(id) {
  document.getElementById(id).classList.add('hidden');
}

// ---------- CÂMBIO ----------

const MOEDAS = [
  { codigo: 'USD', label: 'Dólar', simbolo: 'USD' },
  { codigo: 'EUR', label: 'Euro', simbolo: 'EUR' },
  { codigo: 'GBP', label: 'Libra', simbolo: 'GBP' },
  { codigo: 'JPY', label: 'Iene', simbolo: 'JPY' },
];

async function carregarCambio(data) {
  const grid = document.getElementById('cambio-grid');
  hideError('cambio-error');

  grid.innerHTML = MOEDAS.map(() => '<div class="card skeleton"></div>').join('');

  const resultados = await Promise.allSettled(
    MOEDAS.map((m) =>
      fetch(`${API}/api/cambio/v1/cotacao/${m.codigo}/${data}`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
    )
  );

  grid.innerHTML = '';

  let algumErro = false;

  resultados.forEach((res, i) => {
    const moeda = MOEDAS[i];
    const card = document.createElement('div');
    card.className = 'card';

    if (res.status === 'fulfilled' && res.value.cotacoes && res.value.cotacoes.length > 0) {
      const cotacoes = res.value.cotacoes;
      const ultima = cotacoes[cotacoes.length - 1];
      const valor = parseFloat(ultima.cotacao_venda || ultima.cotacao_compra || 0);
      card.innerHTML = `
        <div class="card-label">${moeda.label} (${moeda.simbolo})</div>
        <div class="card-value">R$ ${valor.toFixed(4)}</div>
        <div class="card-sub">Venda · ${formatDate(data)}</div>
      `;
    } else {
      algumErro = true;
      card.innerHTML = `
        <div class="card-label">${moeda.label} (${moeda.simbolo})</div>
        <div class="card-value" style="font-size:1rem;color:var(--text-muted)">Sem dados</div>
        <div class="card-sub">${formatDate(data)}</div>
      `;
    }

    grid.appendChild(card);
  });

  if (algumErro) {
    showError(
      'cambio-error',
      'Algumas cotações não estão disponíveis para esta data. Tente um dia útil anterior.'
    );
  }
}

function iniciarCambio() {
  const input = document.getElementById('cambio-data');
  const btn = document.getElementById('cambio-btn');

  // Iniciar com ontem (fim de semana / feriado = API pode não ter dados para hoje)
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  input.value = ontem.toISOString().slice(0, 10);
  input.max = todayISO();

  carregarCambio(input.value);

  btn.addEventListener('click', () => {
    if (!input.value) return;
    carregarCambio(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') carregarCambio(input.value);
  });
}

// ---------- TAXAS ----------

const TAXAS_DESTAQUE = ['CDI', 'SELIC', 'IPCA', 'POUPANCA', 'TJLP', 'TR'];

async function carregarTaxas() {
  const grid = document.getElementById('taxas-grid');
  hideError('taxas-error');

  try {
    const res = await fetch(`${API}/api/taxas/v1`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const taxas = await res.json();

    const filtradas = taxas.filter((t) =>
      TAXAS_DESTAQUE.includes(t.nome.toUpperCase())
    );

    // Complementa com as primeiras se não tiver as esperadas
    const exibir =
      filtradas.length >= 4
        ? filtradas.slice(0, 6)
        : taxas.slice(0, 6);

    grid.innerHTML = exibir
      .map(
        (t) => `
      <div class="card">
        <div class="card-label">${t.nome}</div>
        <div class="card-value">${parseFloat(t.valor).toFixed(2)}%</div>
        <div class="card-sub">ao ano</div>
      </div>
    `
      )
      .join('');
  } catch (e) {
    grid.innerHTML = '';
    showError('taxas-error', `Erro ao carregar taxas: ${e.message}`);
  }
}

// ---------- FERIADOS ----------

function popularAnos() {
  const sel = document.getElementById('feriados-ano');
  const anoAtual = new Date().getFullYear();
  for (let a = anoAtual + 1; a >= anoAtual - 3; a--) {
    const opt = document.createElement('option');
    opt.value = a;
    opt.textContent = a;
    if (a === anoAtual) opt.selected = true;
    sel.appendChild(opt);
  }
}

async function carregarFeriados(ano) {
  const list = document.getElementById('feriados-list');
  hideError('feriados-error');

  list.innerHTML = Array(5)
    .fill('<div class="feriado-item skeleton"></div>')
    .join('');

  try {
    const res = await fetch(`${API}/api/feriados/v1/${ano}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const feriados = await res.json();

    list.innerHTML = feriados
      .map(
        (f) => `
      <div class="feriado-item">
        <span class="feriado-date">${formatDate(f.date)}</span>
        <span class="feriado-name">${f.name}</span>
        <span class="feriado-type">${f.type === 'national' ? 'Nacional' : 'Facultativo'}</span>
      </div>
    `
      )
      .join('');
  } catch (e) {
    list.innerHTML = '';
    showError('feriados-error', `Erro ao carregar feriados: ${e.message}`);
  }
}

function iniciarFeriados() {
  popularAnos();
  const sel = document.getElementById('feriados-ano');
  const btn = document.getElementById('feriados-btn');

  carregarFeriados(sel.value);

  btn.addEventListener('click', () => carregarFeriados(sel.value));
}

// ---------- CEP ----------

function limparCep(cep) {
  return cep.replace(/\D/g, '');
}

function formatarCep(cep) {
  return cep.replace(/^(\d{5})(\d{3})$/, '$1-$2');
}

async function buscarCep(cep) {
  const result = document.getElementById('cep-result');
  const errorEl = document.getElementById('cep-error');
  hideError('cep-error');
  result.classList.add('hidden');

  const cepLimpo = limparCep(cep);

  if (cepLimpo.length !== 8) {
    showError('cep-error', 'CEP inválido. Digite 8 dígitos numéricos (ex: 01310100).');
    return;
  }

  const btn = document.getElementById('cep-btn');
  btn.disabled = true;
  btn.textContent = 'Buscando...';

  try {
    const res = await fetch(`${API}/api/cep/v2/${cepLimpo}`);
    if (res.status === 404) throw new Error('CEP não encontrado.');
    if (!res.ok) throw new Error(`Erro ${res.status}.`);
    const d = await res.json();

    result.innerHTML = `
      <div class="cep-field">
        <label>CEP</label>
        <span>${formatarCep(d.cep)}</span>
      </div>
      <div class="cep-field">
        <label>Logradouro</label>
        <span>${d.street || '—'}</span>
      </div>
      <div class="cep-field">
        <label>Bairro</label>
        <span>${d.neighborhood || '—'}</span>
      </div>
      <div class="cep-field">
        <label>Cidade</label>
        <span>${d.city}</span>
      </div>
      <div class="cep-field">
        <label>Estado</label>
        <span>${d.state}</span>
      </div>
      <div class="cep-field">
        <label>Fonte</label>
        <span>${Array.isArray(d.location?.type) ? d.location.type.join(', ') : (d.service || '—')}</span>
      </div>
    `;
    result.classList.remove('hidden');
  } catch (e) {
    showError('cep-error', e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buscar';
  }
}

function iniciarCep() {
  const input = document.getElementById('cep-input');
  const btn = document.getElementById('cep-btn');

  // Máscara automática
  input.addEventListener('input', () => {
    let val = limparCep(input.value).slice(0, 8);
    if (val.length > 5) val = val.slice(0, 5) + '-' + val.slice(5);
    input.value = val;
  });

  btn.addEventListener('click', () => buscarCep(input.value));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') buscarCep(input.value);
  });
}

// ---------- INIT ----------

document.addEventListener('DOMContentLoaded', () => {
  iniciarCambio();
  carregarTaxas();
  iniciarFeriados();
  iniciarCep();
});
