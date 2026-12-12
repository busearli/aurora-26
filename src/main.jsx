import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

function Loader() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    fetch('./space_station.json')
      .then((r) => { if (!r.ok) throw new Error('Veri seti yüklenemedi'); return r.json(); })
      .then(setData)
      .catch((e) => setErr(e.message));
  }, []);
  if (err) return <div className="boot err">⚠ {err}</div>;
  if (!data) return <div className="boot">Aurora-26 bağlantısı kuruluyor…</div>;
  return <App data={data} />;
}

createRoot(document.getElementById('root')).render(<Loader />);
