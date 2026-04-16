const API_MARKETS = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&sparkline=false&price_change_percentage=24h';
const API_CHART = 'https://api.coingecko.com/api/v3/coins/{id}/market_chart?vs_currency=usd&days=1&interval=hourly';
const API_DETAIL = 'https://api.coingecko.com/api/v3/coins/{id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false';
const REFRESH_SECONDS = 60;

const grid = document.getElementById('grid');
const loader = document.getElementById('loader');
const errorMessage = document.getElementById('errorMessage');
const lastUpdate = document.getElementById('lastUpdate');
const searchInput = document.getElementById('searchInput');
const sortVariation = document.getElementById('sortVariation');
const toggleFavorites = document.getElementById('toggleFavorites');
const topButtons = document.querySelectorAll('[data-count]');
const themeToggle = document.getElementById('themeToggle');
const modal = document.getElementById('modal');
const chartCanvas = document.getElementById('marketChart');
const modalName = document.getElementById('modal-name');
const modalSymbol = document.getElementById('modal-symbol');
const modalRank = document.getElementById('modal-rank');
const modalVolume = document.getElementById('modal-volume');
const modalChange = document.getElementById('modal-change');
const modalPrice = document.getElementById('modal-price');
const modalMarketcap = document.getElementById('modal-marketcap');
const modalVolumeTotal = document.getElementById('modal-volume-total');

let coins = [];
let activeCount = 10;
let sortOrder = 'desc';
let showFavorites = false;
let refreshTimer = null;
let favorites = new Set(JSON.parse(localStorage.getItem('cryptoFavorites') || '[]'));
let currentTheme = localStorage.getItem('cryptoTheme') || 'dark';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  currentTheme = theme;
  themeToggle.textContent = theme === 'dark' ? 'Modo claro' : 'Modo escuro';
  localStorage.setItem('cryptoTheme', theme);
}

function initializeTheme() {
  applyTheme(currentTheme);
  themeToggle.addEventListener('click', () => {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });
}

function setLoading(visible) {
  loader.classList.toggle('hidden', !visible);
  grid.classList.toggle('hidden', visible);
  errorMessage.classList.add('hidden');
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.classList.remove('hidden');
  loader.classList.add('hidden');
  grid.classList.add('hidden');
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercent(value) {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

function formatCompact(value) {
  return new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function updateStatus() {
  const now = new Date();
  lastUpdate.textContent = `Última atualização: ${now.toLocaleTimeString('pt-BR')}`;
}

function getActiveCoins() {
  const search = searchInput.value.trim().toLowerCase();
  let filtered = coins.slice(0, activeCount);

  if (showFavorites) {
    filtered = filtered.filter((coin) => favorites.has(coin.id));
  }
  if (search) {
    filtered = filtered.filter((coin) => coin.name.toLowerCase().includes(search) || coin.symbol.toLowerCase().includes(search));
  }

  filtered.sort((a, b) => {
    const diff = a.price_change_percentage_24h - b.price_change_percentage_24h;
    return sortOrder === 'desc' ? diff * -1 : diff;
  });

  return filtered;
}

function buildCard(coin) {
  const ratio = Math.max(0.8, Math.min(2.8, coin.market_cap / coins[0].market_cap * 2.5));
  const changeClass = coin.price_change_percentage_24h >= 0 ? 'change-up' : 'change-down';
  const card = document.createElement('article');
  card.className = 'card';
  card.style.flex = `0 0 ${ratio * 100}px`;
  card.style.backgroundColor = coin.price_change_percentage_24h >= 0 ? 'rgba(32, 201, 120, 0.08)' : 'rgba(255, 91, 114, 0.08)';
  card.innerHTML = `
    <div class="card-content">
      <div class="card-title">
        <div>
          <h2>${coin.name}</h2>
          <span>${coin.symbol.toUpperCase()}</span>
        </div>
        <button class="favorite-btn" aria-label="Favorito">${favorites.has(coin.id) ? '★' : '☆'}</button>
      </div>
      <div>
        <p class="card-price">${formatCurrency(coin.current_price)}</p>
      </div>
      <div class="card-change ${changeClass}">${formatPercent(coin.price_change_percentage_24h)}</div>
      <div class="card-meta">
        <span>Market cap<strong>${formatCompact(coin.market_cap)}</strong></span>
        <span>Volume 24h<strong>${formatCompact(coin.total_volume)}</strong></span>
      </div>
      <div class="tooltip">
        Rank ${coin.market_cap_rank} • ${coin.price_change_percentage_24h >= 0 ? 'Alta' : 'Queda'}
      </div>
    </div>
  `;

  card.querySelector('.favorite-btn').addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFavorite(coin.id, event.target);
  });

  card.addEventListener('click', () => openModal(coin));
  return card;
}

function renderGrid() {
  grid.innerHTML = '';
  const items = getActiveCoins();
  if (!items.length) {
    grid.innerHTML = '<div class="error-panel">Nenhum ativo encontrado com esses critérios.</div>';
    return;
  }
  const fragment = document.createDocumentFragment();
  items.forEach((coin) => fragment.appendChild(buildCard(coin)));
  grid.appendChild(fragment);
}

function toggleFavorite(id, button) {
  if (favorites.has(id)) {
    favorites.delete(id);
    button.textContent = '☆';
  } else {
    favorites.add(id);
    button.textContent = '★';
  }
  localStorage.setItem('cryptoFavorites', JSON.stringify([...favorites]));
}

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

async function fetchData() {
  try {
    setLoading(true);
    const response = await fetch(API_MARKETS);
    if (!response.ok) {
      throw new Error('Falha ao buscar dados da CoinGecko');
    }
    coins = await response.json();
    coins = coins.map((coin) => ({ ...coin, price_change_percentage_24h: coin.price_change_percentage_24h || 0 }));
    updateStatus();
    renderGrid();
    setLoading(false);
  } catch (error) {
    showError('Erro ao carregar dados. Verifique sua conexão ou tente novamente.');
    console.error(error);
  }
}

function setActiveButton(count) {
  topButtons.forEach((button) => button.classList.toggle('active', Number(button.dataset.count) === count));
}

async function fetchModalData(id) {
  const detailUrl = API_DETAIL.replace('{id}', id);
  const chartUrl = API_CHART.replace('{id}', id);
  const [detailRes, chartRes] = await Promise.all([fetch(detailUrl), fetch(chartUrl)]);
  if (!detailRes.ok || !chartRes.ok) {
    throw new Error('Falha ao carregar dados detalhados');
  }
  const detailData = await detailRes.json();
  const chartData = await chartRes.json();
  return { detailData, chartData };
}

function drawChart(prices) {
  const ctx = chartCanvas.getContext('2d');
  const width = chartCanvas.width;
  const height = chartCanvas.height;
  ctx.clearRect(0, 0, width, height);

  const values = prices.map((p) => p[1]);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const margin = 24;

  ctx.strokeStyle = 'rgba(29, 196, 247, 0.92)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();

  values.forEach((price, index) => {
    const x = margin + (index / (values.length - 1)) * (width - margin * 2);
    const y = height - margin - ((price - min) / range) * (height - margin * 2);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = 'rgba(29, 196, 247, 0.12)';
  ctx.lineTo(width - margin, height - margin);
  ctx.lineTo(margin, height - margin);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i += 1) {
    const y = margin + ((height - margin * 2) / 3) * i;
    ctx.beginPath();
    ctx.moveTo(margin, y);
    ctx.lineTo(width - margin, y);
    ctx.stroke();
  }
}

async function openModal(coin) {
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  modalName.textContent = coin.name;
  modalSymbol.textContent = coin.symbol.toUpperCase();
  modalPrice.textContent = formatCurrency(coin.current_price);
  modalMarketcap.textContent = formatNumber(coin.market_cap);
  modalVolumeTotal.textContent = formatNumber(coin.total_volume);
  modalRank.textContent = `Rank #${coin.market_cap_rank}`;
  modalChange.textContent = formatPercent(coin.price_change_percentage_24h);
  modalVolume.textContent = `Volume 24h`; 
  try {
    const { chartData } = await fetchModalData(coin.id);
    drawChart(chartData.prices.slice(-24));
  } catch (error) {
    console.error(error);
  }
}

function closeModal() {
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

function setupListeners() {
  searchInput.addEventListener('input', renderGrid);
  sortVariation.addEventListener('click', () => {
    sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    sortVariation.textContent = sortOrder === 'desc' ? 'Ordenar variação ↓' : 'Ordenar variação ↑';
    renderGrid();
  });
  toggleFavorites.addEventListener('click', () => {
    showFavorites = !showFavorites;
    toggleFavorites.textContent = showFavorites ? 'Mostrar todos' : 'Mostrar favoritos';
    renderGrid();
  });
  topButtons.forEach((button) => {
    button.addEventListener('click', () => {
      activeCount = Number(button.dataset.count);
      setActiveButton(activeCount);
      renderGrid();
    });
  });
  modal.addEventListener('click', (event) => {
    if (event.target.dataset.close) closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
      closeModal();
    }
  });
}

function startAutoRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(fetchData, REFRESH_SECONDS * 1000);
}

function initialize() {
  initializeTheme();
  setupListeners();
  setActiveButton(activeCount);
  fetchData();
  startAutoRefresh();
}

initialize();
