import React, { useCallback, useEffect, useMemo, useState } from 'react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const POLL_MS = 2000;
const ONLINE_MS = 15000;
const RANGES = [
  { id: '1m', label: '1 min', ms: 60_000 },
  { id: '1h', label: '1 hora', ms: 3_600_000 },
  { id: '24h', label: '24 horas', ms: 86_400_000 },
];
const SENSORS = [
  { id: 1, name: 'Bebedero 1', accent: 'cyan', location: 'Zona 01', icon: 'drop' },
  { id: 2, name: 'Bebedero 2', accent: 'blue', location: 'Zona 02', icon: 'drop' },
];

function Icon({ name, size = 18, ...props }) {
  const paths = {
    drop: <><path d="M12 3.2S5.8 10 5.8 15.3a6.2 6.2 0 0 0 12.4 0C18.2 10 12 3.2 12 3.2Z"/><path d="M9 15.5a3 3 0 0 0 3 3"/></>,
    wave: <><path d="M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/></>,
    pump: <><path d="M4 20V8h11v12M2 20h15M7 8V5h5v3M15 11h3l2 2v4h-5"/><path d="M6.5 12h6M6.5 15h6"/></>,
    pulse: <><path d="M3 12h4l2-6 4 12 2-6h6"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2"/></>,
    wifi: <><path d="M5 9.5a11 11 0 0 1 14 0M8 12.5a6.5 6.5 0 0 1 8 0M11 15.5a2 2 0 0 1 2 0M12 19h.01"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    alert: <><path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/></>,
    server: <><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/></>,
    external: <><path d="M14 3h7v7M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...props}>{paths[name] || paths.wave}</svg>;
}

const asNumber = (value) => value == null ? null : Number(value);
const dateOf = (value) => {
  const result = new Date(value);
  return Number.isNaN(result.getTime()) ? null : result;
};
const formatAgo = (date, now = Date.now()) => {
  if (!date) return 'sin lecturas';
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (seconds < 2) return 'ahora';
  if (seconds < 60) return `hace ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `hace ${hours} h`;
};
const clockLabel = (date) => date ? date.toLocaleTimeString('es-PA', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--';
const normalizeRows = (data) => data.map((row) => ({
  ...row,
  sensor_id: Number(row.sensor_id),
  distancia_cm: asNumber(row.distancia_cm),
  nivel_porcentaje: asNumber(row.nivel_porcentaje),
  date: dateOf(row.fecha_medicion),
})).filter((row) => row.date);
const mergeRows = (current, incoming) => {
  if (!incoming.length) return current;
  if (!current.length) return incoming.slice(-100000);
  const boundaryIndex = Math.max(0, current.length - 1500);
  if (incoming[0].date >= current[boundaryIndex].date) {
    const knownIds = new Set(current.slice(boundaryIndex).map((row) => row.id));
    const additions = incoming.filter((row) => !knownIds.has(row.id));
    return additions.length ? [...current, ...additions].slice(-100000) : current;
  }
  const byId = new Map(current.map((row) => [row.id, row]));
  for (const row of incoming) byId.set(row.id, row);
  return [...byId.values()].sort((a, b) => a.date - b.date).slice(-100000);
};

function Sparkline({ values, color }) {
  const points = values.slice(-24).map((value) => asNumber(value)).filter((value) => value != null && Number.isFinite(value));
  if (points.length < 2) return <div className="spark-empty">Esperando lecturas</div>;
  const min = Math.min(...points, 0);
  const max = Math.max(...points, 100);
  const coords = points.map((value, i) => `${(i / (points.length - 1)) * 100},${27 - ((value - min) / (max - min || 1)) * 24}`).join(' ');
  return <svg className="sparkline" viewBox="0 0 100 30" preserveAspectRatio="none" aria-label="Tendencia reciente"><polyline points={coords} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function Gauge({ value, color }) {
  const circumference = 2 * Math.PI * 47;
  const safeValue = value == null ? 0 : Math.max(0, Math.min(100, value));
  return <div className="gauge" style={{ '--gauge-color': color }}>
    <svg viewBox="0 0 112 112" aria-hidden="true"><circle className="gauge-track" cx="56" cy="56" r="47"/><circle className="gauge-value" cx="56" cy="56" r="47" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - safeValue / 100)}/></svg>
    <div className="gauge-center"><strong>{value == null ? '—' : `${Math.round(value)}%`}</strong><span>nivel</span></div>
  </div>;
}

function AreaChart({ rows, enabled, now, rangeMs }) {
  const width = 900, height = 280, left = 48, right = 22, top = 16, bottom = 34;
  const plotW = width - left - right, plotH = height - top - bottom;
  const lower = now - rangeMs;
  const upper = now;
  const colors = { 1: '#22D3EE', 2: '#38BDF8' };
  const y = (value) => top + plotH * (1 - Math.max(0, Math.min(100, value)) / 100);
  const x = (date) => left + ((date.getTime() - lower) / (upper - lower || 1)) * plotW;
  const paths = SENSORS.filter((sensor) => enabled[sensor.id]).map((sensor) => {
    const allData = rows.filter((row) => row.sensor_id === sensor.id && row.nivel_porcentaje != null && row.lectura_valida !== false);
    const stride = Math.max(1, Math.ceil(allData.length / 1200));
    const data = allData.filter((_, index) => index % stride === 0 || index === allData.length - 1);
    const line = data.map((row) => `${x(row.date)},${y(row.nivel_porcentaje)}`).join(' ');
    const firstX = data.length ? x(data[0].date) : 0;
    const lastX = data.length ? x(data[data.length - 1].date) : 0;
    const area = data.length > 1 ? `M ${firstX} ${top + plotH} L ${line.replaceAll(' ', ' L ')} L ${lastX} ${top + plotH} Z` : '';
    return { sensor, data, line, area };
  });
  return <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Historial de nivel de agua por sensor">
    <defs>
      <linearGradient id="chart-brand" x1="0" x2="1" y1="0" y2="0"><stop offset="0%" stopColor="#22D3EE"/><stop offset="100%" stopColor="#6366F1"/></linearGradient>
      {SENSORS.map((sensor) => <linearGradient key={sensor.id} id={`fill-${sensor.id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={colors[sensor.id]} stopOpacity=".2"/><stop offset="100%" stopColor={colors[sensor.id]} stopOpacity="0"/></linearGradient>)}
    </defs>
    {[0, 25, 50, 75, 100].map((tick) => <g key={tick}><line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="chart-grid"/><text x={left - 12} y={y(tick) + 4} textAnchor="end" className="chart-axis">{tick}%</text></g>)}
    {[0, 1, 2, 3, 4].map((index) => { const date = new Date(lower + ((upper - lower) * index) / 4); return <text key={index} x={left + (plotW * index) / 4} y={height - 7} textAnchor={index === 0 ? 'start' : index === 4 ? 'end' : 'middle'} className="chart-axis">{date.toLocaleTimeString('es-PA', { hour: '2-digit', minute: '2-digit' })}</text>; })}
    {paths.map(({ sensor, data, line, area }) => <g key={sensor.id}>
      {area && <path d={area} fill={`url(#fill-${sensor.id})`}/>}
      {line && <polyline points={line} fill="none" stroke={colors[sensor.id]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>}
      {data.length > 0 && <circle cx={x(data[data.length - 1].date)} cy={y(data[data.length - 1].nivel_porcentaje)} r="4" fill={colors[sensor.id]} stroke="#111827" strokeWidth="2"/>}
    </g>)}
    {paths.every(({ data }) => !data.length) && <text x={width / 2} y={height / 2} textAnchor="middle" className="chart-empty">Aún no hay lecturas en este rango</text>}
  </svg>;
}

function App() {
  const [measurements, setMeasurements] = useState([]);
  const [connection, setConnection] = useState('connecting');
  const [apiError, setApiError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [range, setRange] = useState('1h');
  const [selectedSensor, setSelectedSensor] = useState('all');
  const [visible, setVisible] = useState({ 1: true, 2: true });
  const activeRange = RANGES.find((item) => item.id === range) || RANGES[1];

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/mediciones/?limite=1000`, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`API respondió ${response.status}`);
      const data = normalizeRows(await response.json()).sort((a, b) => a.date - b.date);
      setMeasurements((current) => mergeRows(current, data));
      setUpdatedAt(Date.now());
      setConnection('online');
      setApiError('');
    } catch (error) {
      setConnection('offline');
      setApiError(error instanceof TypeError ? 'No se pudo contactar la API. Confirma que esté iniciada y que VITE_API_URL sea correcta.' : error.message);
    }
  }, []);

  const refreshHistory = useCallback(async (rangeMs) => {
    try {
      const desde = new Date(Date.now() - rangeMs).toISOString();
      const response = await fetch(`${API_URL}/mediciones/?desde=${encodeURIComponent(desde)}&limite=100000`, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`API respondió ${response.status}`);
      const data = normalizeRows(await response.json()).sort((a, b) => a.date - b.date);
      setMeasurements((current) => mergeRows(current, data));
    } catch (error) {
      setApiError(`No se pudo cargar el historial: ${error.message}`);
    }
  }, []);

  useEffect(() => {
    refresh();
    const poll = window.setInterval(refresh, POLL_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(poll); window.clearInterval(tick); };
  }, [refresh]);

  useEffect(() => {
    refreshHistory(activeRange.ms);
    const historyPoll = window.setInterval(() => refreshHistory(activeRange.ms), 60_000);
    return () => window.clearInterval(historyPoll);
  }, [activeRange.ms, refreshHistory]);

  const latestBySensor = useMemo(() => Object.fromEntries(SENSORS.map((sensor) => [sensor.id, [...measurements].reverse().find((row) => row.sensor_id === sensor.id) || null])), [measurements]);
  const historyBySensor = useMemo(() => Object.fromEntries(SENSORS.map((sensor) => [sensor.id, measurements.filter((row) => row.sensor_id === sensor.id).slice(-24)])), [measurements]);
  const chartRows = useMemo(() => {
    const from = now - activeRange.ms;
    return measurements.filter((row) => row.date.getTime() >= from && (selectedSensor === 'all' || row.sensor_id === Number(selectedSensor)));
  }, [measurements, now, activeRange.ms, selectedSensor]);
  const latestMeasurement = useMemo(() => [...measurements].reverse().find((row) => selectedSensor === 'all' || row.sensor_id === Number(selectedSensor)) || null, [measurements, selectedSensor]);
  const espOnline = Boolean(latestMeasurement && now - latestMeasurement.date.getTime() <= ONLINE_MS);

  const events = useMemo(() => {
    const previousBySensor = new Map();
    const collected = [];
    for (const row of measurements.slice(-500)) {
      const sensor = SENSORS.find((item) => item.id === row.sensor_id);
      const name = sensor?.name || `Sensor ${row.sensor_id}`;
      const previous = previousBySensor.get(row.sensor_id);
      let event = null;
      if (row.bomba_bloqueada && !previous?.bomba_bloqueada) event = { level: 'critical', title: 'Bomba bloqueada', detail: `${name} reportó una bomba bloqueada` };
      else if (row.lectura_valida === false && previous?.lectura_valida !== false) event = { level: 'warning', title: 'Lectura inválida', detail: `${name} no recibió eco del sensor` };
      else if (row.nivel_porcentaje != null && row.nivel_porcentaje <= 30 && (previous?.nivel_porcentaje == null || previous.nivel_porcentaje > 30)) event = { level: 'warning', title: 'Nivel bajo', detail: `${name} está en ${row.nivel_porcentaje.toFixed(1)}%` };
      else if (previous && previous.bomba_encendida !== row.bomba_encendida) event = { level: 'info', title: row.bomba_encendida ? 'Bomba encendida' : 'Bomba apagada', detail: `${name} · nivel ${row.nivel_porcentaje == null ? '—' : `${row.nivel_porcentaje.toFixed(1)}%`}` };
      if (event) collected.push({ ...event, id: `${row.id}-${event.title}`, date: row.date });
      previousBySensor.set(row.sensor_id, row);
    }
    return collected.reverse().slice(0, 8);
  }, [measurements]);

  const sensorCount = SENSORS.filter((sensor) => latestBySensor[sensor.id]).length;
  const apiConnected = connection === 'online';
  const systemLabel = connection === 'offline' ? 'API desconectada' : connection === 'connecting' ? 'Conectando API' : espOnline ? 'ESP32 conectado' : 'Esperando ESP32';

  return <main className="dashboard-shell">
    <header className="topbar">
      <a className="brand" href="#inicio" aria-label="AquaSense, inicio"><span className="brand-mark"><Icon name="drop" size={22}/></span><span className="brand-name">Aqua<span>Sense</span><small>WATER MONITORING</small></span></a>
      <div className="topbar-center"><span className={`connection-pill ${espOnline ? 'is-online' : connection === 'offline' ? 'is-offline' : 'is-waiting'}`}><i className="status-dot"/>{systemLabel}</span><span className="top-separator"/><span className="last-update"><Icon name="clock" size={15}/>{latestMeasurement ? formatAgo(latestMeasurement.date, now) : 'sin datos recibidos'}</span></div>
      <div className="topbar-actions"><label className="device-select"><span>DISPOSITIVO</span><select aria-label="Filtrar dispositivo" value={selectedSensor} onChange={(event) => setSelectedSensor(event.target.value)}><option value="all">Todos</option>{SENSORS.map((sensor) => <option key={sensor.id} value={String(sensor.id)}>{sensor.name}</option>)}</select></label><span className="api-indicator"><i className={`tiny-dot ${apiConnected ? 'green' : connection === 'offline' ? 'red' : ''}`}/><span>API {apiConnected ? 'en línea' : connection === 'offline' ? 'sin conexión' : '...'}</span></span><button className="icon-button" onClick={refresh} title="Actualizar ahora" aria-label="Actualizar ahora"><Icon name="refresh"/></button><div className="avatar">AS</div></div>
    </header>

    <section className="page-content" id="inicio">
      <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line"/>CENTRO DE CONTROL <span className="eyebrow-index">/ 01</span></div><h1>Monitoreo de <span>bebederos</span></h1><p className="subtitle">Estado del agua y operación del sistema en tiempo real.</p></div><div className="welcome-meta"><div className="meta-label">ÚLTIMA SINCRONIZACIÓN</div><div className="meta-value"><span className="sync-dot"/>{updatedAt ? clockLabel(new Date(updatedAt)) : 'Esperando conexión'}</div></div></div>

      {apiError && <div className="error-banner"><Icon name="alert"/><div><strong>No se pudo actualizar</strong><span>{apiError}</span></div><button onClick={refresh}>Reintentar</button></div>}

      <div className="section-heading"><div className="section-title"><span className="section-number">01</span><h2>Lecturas actuales</h2><span className="section-count">{sensorCount} / {SENSORS.length} sensores con datos</span></div><span className="live-label"><i/>ACTUALIZACIÓN CADA 2 S</span></div>
      <section className="kpi-grid" aria-label="Lecturas de sensores">
        {SENSORS.map((sensor, index) => {
          const row = latestBySensor[sensor.id];
          const level = row?.nivel_porcentaje;
          const online = Boolean(row && now - row.date.getTime() <= ONLINE_MS);
          const color = sensor.id === 1 ? '#22D3EE' : '#38BDF8';
          const history = (historyBySensor[sensor.id] || []).map((item) => item.nivel_porcentaje);
          const previous = history.length > 1 ? asNumber(history[history.length - 2]) : null;
          const trend = previous != null && level != null ? level - previous : null;
          return <button type="button" className={`sensor-card accent-${sensor.accent} ${selectedSensor === String(sensor.id) ? 'selected' : ''}`} key={sensor.id} onClick={() => setSelectedSensor(selectedSensor === String(sensor.id) ? 'all' : String(sensor.id))} aria-pressed={selectedSensor === String(sensor.id)}>
            <div className="sensor-card-top"><div className="sensor-icon"><Icon name="drop" size={19}/></div><div className="sensor-card-heading"><span className="card-kicker">NIVEL DE AGUA</span><h3>{sensor.name}</h3></div><span className={`sensor-state ${online ? 'online' : 'offline'}`}><i/>{online ? 'EN LÍNEA' : 'SIN DATOS'}</span></div>
            <div className="metric-row"><div className="metric-value">{level == null ? '—' : level.toFixed(1)}<span>%</span></div><div className="metric-trend">{trend == null ? <span className="trend-flat">— sin tendencia</span> : <><Icon name="arrow" size={14} className={trend < 0 ? 'trend-down' : ''}/><span className={trend < 0 ? 'trend-down' : ''}>{Math.abs(trend).toFixed(1)}%</span></>}<small>vs. lectura anterior</small></div></div>
            <div className="sparkline-wrap"><Sparkline values={history} color={color}/></div>
            <div className="sensor-card-bottom"><span><Icon name="wave" size={14}/>{row?.distancia_cm == null ? 'Distancia —' : `${row.distancia_cm.toFixed(1)} cm`}</span><span>{row ? formatAgo(row.date, now) : 'Esperando primera lectura'}</span></div>
            <span className="card-index">0{index + 1}</span>
          </button>;
        })}
      </section>

      <div className="main-grid">
        <section className="panel chart-panel">
          <div className="panel-heading"><div><div className="panel-kicker">HISTORIAL DE SENSORES</div><h2>Nivel de agua <span className="heading-dot">·</span> <span className="heading-light">Tendencia</span></h2></div><div className="range-switch" role="group" aria-label="Rango de gráfica">{RANGES.map((item) => <button key={item.id} className={range === item.id ? 'active' : ''} onClick={() => setRange(item.id)}>{item.label}</button>)}</div></div>
          <div className="chart-meta"><div className="chart-legend">{SENSORS.map((sensor) => <button key={sensor.id} className={`legend-item ${visible[sensor.id] ? '' : 'muted'}`} onClick={() => setVisible((current) => ({ ...current, [sensor.id]: !current[sensor.id] }))}><i className={`legend-line ${sensor.accent}`}/>{sensor.name}</button>)}</div><div className="chart-live"><i/>EN VIVO</div></div>
          <div className="chart-wrap"><AreaChart rows={chartRows} enabled={visible} now={now} rangeMs={activeRange.ms}/></div>
          <div className="chart-footer"><span><Icon name="clock" size={14}/>{chartRows.length} lecturas en el período</span><span>Rango de nivel <b>0–100%</b></span></div>
        </section>

        <section className="panel water-panel">
          <div className="panel-heading compact"><div><div className="panel-kicker">RESUMEN DEL SISTEMA</div><h2>Nivel por bebedero</h2></div><span className="live-wave"><Icon name="wave" size={17}/></span></div>
          <div className="water-list">{SENSORS.map((sensor) => {
            const row = latestBySensor[sensor.id];
            return <div className="water-item" key={sensor.id}><Gauge value={row?.nivel_porcentaje ?? null} color={sensor.id === 1 ? '#22D3EE' : '#38BDF8'}/><div className="water-detail"><div className="water-name">{sensor.name}<span className={`mini-status ${row && now - row.date.getTime() <= ONLINE_MS ? 'good' : ''}`}/></div><div className="water-location">{sensor.location} <span>·</span> HC-SR04</div><div className="water-info"><span><Icon name="wave" size={13}/>{row?.distancia_cm == null ? '— cm' : `${row.distancia_cm.toFixed(1)} cm`}</span><span className={row?.bomba_encendida ? 'pump-on' : ''}><Icon name="pump" size={13}/>{row?.bomba_encendida ? 'Bomba activa' : 'Bomba apagada'}</span></div></div></div>;
          })}</div>
          <div className="threshold-note"><span className="threshold-bar"/><span>Umbral de encendido configurado</span><strong>30%</strong></div>
        </section>
      </div>

      <div className="lower-grid">
        <section className="panel device-panel"><div className="panel-heading compact"><div><div className="panel-kicker">HARDWARE</div><h2>Estado del dispositivo</h2></div><span className={`device-status ${espOnline ? 'online' : ''}`}><i/>{espOnline ? 'CONECTADO' : 'SIN DATOS'}</span></div>
          <div className="device-hero"><div className="device-visual"><div className="device-orbit orbit-one"/><div className="device-orbit orbit-two"/><div className="device-chip"><Icon name="server" size={26}/></div><span className="device-pin pin-a"/><span className="device-pin pin-b"/><span className="device-pin pin-c"/></div><div className="device-copy"><span className="device-type">CONTROLADOR PRINCIPAL</span><h3>ESP32 <span>·</span> Bebederos</h3><p>{espOnline ? `Última lectura ${formatAgo(latestMeasurement?.date, now)}` : 'Se marcará conectado al recibir una lectura reciente.'}</p></div></div>
          <div className="device-info-grid"><InfoCell icon="wifi" label="RED WI-FI" value="No reportado" muted/><InfoCell icon="pulse" label="FIRMWARE" value="No reportado" muted/><InfoCell icon="server" label="DIRECCIÓN IP" value="No reportada" muted/><InfoCell icon="clock" label="TIEMPO ACTIVO" value="No reportado" muted/></div>
          <div className="device-footnote"><span className="info-mark">i</span>La API actual recibe mediciones; esos datos de hardware aún no forman parte del payload.</div>
        </section>

        <section className="panel events-panel"><div className="panel-heading compact"><div><div className="panel-kicker">ACTIVIDAD RECIENTE</div><h2>Eventos y alertas</h2></div><span className="event-count">{events.length.toString().padStart(2, '0')}</span></div>
          <div className="events-list">{events.length ? events.map((event) => <div className={`event-item ${event.level}`} key={event.id}><span className="event-icon"><Icon name={event.level === 'critical' ? 'alert' : event.level === 'warning' ? 'alert' : 'pump'} size={15}/></span><div className="event-copy"><strong>{event.title}</strong><span>{event.detail}</span></div><time>{clockLabel(event.date)}</time></div>) : <div className="events-empty"><div className="empty-icon"><Icon name="check" size={20}/></div><strong>Todo tranquilo</strong><span>Los eventos aparecerán aquí al recibir lecturas o alertas de los sensores.</span></div>}</div>
          <div className="events-footer"><span className="events-footer-dot"/>Generado a partir de las últimas lecturas</div>
        </section>
      </div>

      <footer className="page-footer"><span><span className="footer-mark">A</span>AQUASENSE <span className="footer-divider">/</span> SISTEMA IOT DE BEBEDEROS</span><span>API <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer"><Icon name="external" size={13}/> DOCUMENTACIÓN</a></span><span className="footer-version">PANEL v1.0 <b>·</b> {new Date().getFullYear()}</span></footer>
    </section>
  </main>;
}

function InfoCell({ icon, label, value, muted }) {
  return <div className="info-cell"><span className="info-icon"><Icon name={icon} size={15}/></span><div><span className="info-label">{label}</span><strong className={muted ? 'muted' : ''}>{value}</strong></div></div>;
}

export default App;
