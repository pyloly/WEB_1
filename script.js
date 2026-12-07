'use strict';

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const STORAGE_KEY = 'weather-place';
const REFRESH_MS = 15 * 60 * 1000;

const DEFAULT_PLACE = {
  name: 'Бишкек',
  country: 'Кыргызстан',
  latitude: 42.8746,
  longitude: 74.5698,
};

const WEATHER = {
  0:  ['Ясно', '☀️', 'clear'],
  1:  ['Преимущественно ясно', '🌤️', 'clear'],
  2:  ['Переменная облачность', '⛅', 'cloud'],
  3:  ['Пасмурно', '☁️', 'cloud'],
  45: ['Туман', '🌫️', 'fog'],
  48: ['Туман с изморозью', '🌫️', 'fog'],
  51: ['Слабая морось', '🌦️', 'rain'],
  53: ['Морось', '🌦️', 'rain'],
  55: ['Сильная морось', '🌦️', 'rain'],
  56: ['Ледяная морось', '🌧️', 'rain'],
  57: ['Сильная ледяная морось', '🌧️', 'rain'],
  61: ['Небольшой дождь', '🌧️', 'rain'],
  63: ['Дождь', '🌧️', 'rain'],
  65: ['Сильный дождь', '🌧️', 'rain'],
  66: ['Ледяной дождь', '🌧️', 'rain'],
  67: ['Сильный ледяной дождь', '🌧️', 'rain'],
  71: ['Небольшой снег', '🌨️', 'snow'],
  73: ['Снег', '🌨️', 'snow'],
  75: ['Сильный снег', '🌨️', 'snow'],
  77: ['Снежная крупа', '🌨️', 'snow'],
  80: ['Небольшой ливень', '🌧️', 'rain'],
  81: ['Ливень', '🌧️', 'rain'],
  82: ['Сильный ливень', '🌧️', 'rain'],
  85: ['Снегопад', '❄️', 'snow'],
  86: ['Сильный снегопад', '❄️', 'snow'],
  95: ['Гроза', '⛈️', 'storm'],
  96: ['Гроза с градом', '⛈️', 'storm'],
  99: ['Сильная гроза с градом', '⛈️', 'storm'],
};

function getWeather(code, isDay) {
  let [text, icon, sky] = WEATHER[code] || ['Нет данных', '❔', 'cloud'];
  if (!isDay && sky === 'clear') icon = '🌙';
  if (!isDay && ['clear', 'cloud', 'fog'].includes(sky)) sky = 'night';
  return { text, icon, sky };
}

const $ = (id) => document.getElementById(id);

const form = $('search-form');
const input = $('city-input');
const list = $('suggestions');

function temp(t) {
  const r = Math.round(t);
  return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '°';
}

function percent(v) {
  return v == null ? '–' : Math.round(v) + '%';
}

function windDirection(deg) {
  const names = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
  return names[Math.round(deg / 45) % 8];
}

function formatDate(iso, options) {
  return new Date(iso.slice(0, 10) + 'T12:00').toLocaleDateString('ru-RU', options);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function esc(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function savePlace(place) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
  } catch {}
}

function loadSavedPlace() {
  try {
    const place = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (place && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) return place;
  } catch {}
  return DEFAULT_PLACE;
}

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Ошибка сервера: ' + response.status);
  return response.json();
}

async function searchCities(query) {
  const url = `${GEO_URL}?name=${encodeURIComponent(query)}&count=6&language=ru`;
  const data = await getJSON(url);
  return data.results || [];
}

function loadForecast(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,' +
      'surface_pressure,wind_speed_10m,wind_direction_10m,is_day',
    hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,' +
      'precipitation_probability_max,sunrise,sunset',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: 7,
  });
  return getJSON(`${FORECAST_URL}?${params}`);
}

function render(place, data) {
  const { current, hourly, daily } = data;
  const w = getWeather(current.weather_code, current.is_day === 1);

  document.body.dataset.sky = w.sky;
  document.title = `${temp(current.temperature_2m)} ${place.name} — Погода`;

  const date = capitalize(formatDate(current.time, { weekday: 'long', day: 'numeric', month: 'long' }));
  const region = [place.admin1, place.country].filter((p) => p && p !== place.name).join(', ');
  $('place-name').textContent = place.name;
  $('place-meta').textContent = `${region ? region + ' · ' : ''}${date}, ${current.time.slice(11, 16)}`;

  $('now-icon').textContent = w.icon;
  $('temp-now').textContent = temp(current.temperature_2m);
  $('cond').textContent = w.text;
  $('feels').textContent = `Ощущается как ${temp(current.apparent_temperature)}`;
  $('hilo').textContent =
    `Сегодня: макс. ${temp(daily.temperature_2m_max[0])}, мин. ${temp(daily.temperature_2m_min[0])}`;

  const metrics = [
    ['Ветер', `${current.wind_speed_10m.toLocaleString('ru-RU')} м/с, ${windDirection(current.wind_direction_10m)}`],
    ['Влажность', percent(current.relative_humidity_2m)],
    ['Давление', `${Math.round(current.surface_pressure * 0.750062)} мм рт. ст.`],
    ['Вероятность осадков', percent(daily.precipitation_probability_max[0])],
    ['Восход', daily.sunrise[0].slice(11, 16)],
    ['Закат', daily.sunset[0].slice(11, 16)],
  ];
  $('metrics').innerHTML = metrics
    .map(([name, value]) => `<div class="metric"><dt>${name}</dt><dd>${value}</dd></div>`)
    .join('');

  renderHourly(current, hourly);
  renderDaily(daily);

  $('content').hidden = false;
}

function renderHourly(current, hourly) {
  const nowHour = current.time.slice(0, 13);
  let start = hourly.time.findIndex((t) => t.startsWith(nowHour));
  if (start < 0) start = 0;

  let html = '';
  for (let i = start; i < start + 24 && i < hourly.time.length; i++) {
    const isNow = i === start;
    const w = getWeather(hourly.weather_code[i], hourly.is_day[i] === 1);
    const rain = hourly.precipitation_probability[i];

    html += `
      <li class="hour ${isNow ? 'is-now' : ''}">
        <span>${isNow ? 'Сейчас' : hourly.time[i].slice(11, 16)}</span>
        <span class="icon" title="${w.text}">${w.icon}</span>
        <strong>${temp(hourly.temperature_2m[i])}</strong>
        <span class="rain">${rain >= 20 ? Math.round(rain) + '%' : ''}</span>
      </li>`;
  }
  $('hourly').innerHTML = html;
}

function renderDaily(daily) {
  let html = '';
  daily.time.forEach((date, i) => {
    const w = getWeather(daily.weather_code[i], true);
    const rain = daily.precipitation_probability_max[i];
    const name = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : capitalize(formatDate(date, { weekday: 'short' }));

    html += `
      <li class="day">
        <span><strong>${name}</strong> ${formatDate(date, { day: 'numeric', month: 'short' })}</span>
        <span class="icon" title="${w.text}">${w.icon}</span>
        <span class="rain">${rain >= 20 ? Math.round(rain) + '%' : ''}</span>
        <span class="temps">${temp(daily.temperature_2m_min[i])} … <strong>${temp(daily.temperature_2m_max[i])}</strong></span>
      </li>`;
  });
  $('daily').innerHTML = html;
}

function showStatus(message, isError = false, retry = null) {
  const el = $('status');
  el.hidden = false;
  el.className = isError ? 'status error' : 'status';
  el.textContent = message;

  if (retry) {
    const button = document.createElement('button');
    button.textContent = 'Повторить';
    button.addEventListener('click', retry);
    el.append(' ', button);
  }
}

function hideStatus() {
  $('status').hidden = true;
}

let currentPlace = null;
let lastLoadAt = 0;

async function showPlace(place, quiet = false) {
  currentPlace = place;
  if (!quiet) showStatus('Загружаю прогноз…');

  try {
    const data = await loadForecast(place);
    if (place !== currentPlace) return;
    render(place, data);
    hideStatus();
    lastLoadAt = Date.now();
  } catch {
    if (!quiet) {
      showStatus('Не удалось загрузить прогноз. Проверьте интернет.', true, () => showPlace(place));
    }
  }
}

function choosePlace(place, clearInput = false) {
  hideSuggestions();
  input.value = clearInput ? '' : place.name;
  savePlace(place);
  showPlace(place);
}

let suggestions = [];
let timer = 0;

function hideSuggestions() {
  clearTimeout(timer);
  suggestions = [];
  list.hidden = true;
}

function showSuggestions() {
  list.innerHTML = suggestions
    .map((p, i) => {
      const region = [p.admin1, p.country].filter((x) => x && x !== p.name).join(', ');
      return `<li><button type="button" data-index="${i}">${esc(p.name)} <small>${esc(region)}</small></button></li>`;
    })
    .join('');
  list.hidden = suggestions.length === 0;
}

input.addEventListener('input', () => {
  clearTimeout(timer);
  const query = input.value.trim();
  if (query.length < 2) return hideSuggestions();

  timer = setTimeout(async () => {
    try {
      const results = await searchCities(query);
      if (input.value.trim() !== query) return;
      suggestions = results;
      showSuggestions();
    } catch {
      hideSuggestions();
    }
  }, 300);
});

list.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button) choosePlace(suggestions[button.dataset.index]);
});

document.addEventListener('click', (e) => {
  if (!form.contains(e.target)) hideSuggestions();
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideSuggestions();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = input.value.trim();
  if (query.length < 2) return showStatus('Введите название города, минимум две буквы.', true);

  hideSuggestions();
  showStatus(`Ищу «${query}»…`);
  try {
    const results = await searchCities(query);
    if (results.length === 0) return showStatus(`Город «${query}» не найден. Проверьте название.`, true);
    choosePlace(results[0]);
  } catch {
    showStatus('Не удалось выполнить поиск. Проверьте интернет.', true);
  }
});

$('locate-btn').addEventListener('click', () => {
  if (!navigator.geolocation) {
    return showStatus('Браузер не умеет определять местоположение. Введите город вручную.', true);
  }
  showStatus('Определяю местоположение…');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const place = { name: 'Моё местоположение', latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      choosePlace(place, true);
    },
    () => showStatus('Не удалось определить местоположение. Разрешите доступ в браузере или введите город.', true),
    { timeout: 10000 }
  );
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentPlace && Date.now() - lastLoadAt > REFRESH_MS) {
    showPlace(currentPlace, true);
  }
});

const startPlace = loadSavedPlace();
if (startPlace.name !== 'Моё местоположение') input.value = startPlace.name;
showPlace(startPlace);
