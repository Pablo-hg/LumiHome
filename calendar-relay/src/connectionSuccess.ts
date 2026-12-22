export function connectionSuccessPage(provider: 'google' | 'outlook') {
  const providerName = provider === 'google' ? 'Google' : 'Outlook'
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#11152f">
  <title>Cuenta conectada · Pablo Tablet</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #f4f6ff; background: #0b0e20; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; min-height: 100svh; background: radial-gradient(circle at 10% 0, #252b62 0, transparent 38%), #0b0e20; }
    header { display: flex; align-items: center; gap: 10px; padding: calc(12px + env(safe-area-inset-top, 0px)) 16px 12px; border-bottom: 1px solid rgba(255,255,255,.08); background: rgba(11,14,32,.9); }
    .brand { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 13px; color: #11152f; font-weight: 900; background: linear-gradient(135deg,#92e6ff,#afa2ff); }
    header div { display: grid; gap: 2px; } header small { color: #99a3c6; }
    main { width: min(100%, 548px); margin: 0 auto; padding: 30px 14px calc(30px + env(safe-area-inset-bottom, 0px)); }
    .card { padding: 28px 24px; border: 1px solid rgba(255,255,255,.1); border-radius: 24px; background: rgba(21,25,55,.86); box-shadow: 0 28px 80px rgba(0,0,0,.3); text-align: center; }
    .illustration { display: grid; place-items: center; width: 116px; height: 116px; margin: 0 auto 24px; border: 1px solid rgba(146,230,255,.2); border-radius: 34px; background: linear-gradient(145deg,rgba(146,230,255,.14),rgba(175,162,255,.1)); }
    .illustration svg { width: 78px; height: 78px; }
    .eyebrow { margin: 0 0 10px; color: #92e6ff; font-size: .76rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; font-size: clamp(1.55rem,6vw,2.2rem); line-height: 1.15; }
    .description { margin: 14px auto 24px; max-width: 340px; color: #aab2d0; line-height: 1.55; }
    .next { display: flex; align-items: flex-start; gap: 12px; padding: 16px; border: 1px solid rgba(255,255,255,.08); border-radius: 16px; background: rgba(255,255,255,.035); text-align: left; }
    .next svg { flex: 0 0 auto; color: #92e6ff; } .next strong { display: block; font-size: .92rem; } .next p { margin: 5px 0 0; color: #aab2d0; font-size: .88rem; line-height: 1.5; }
    .close-hint { margin: 22px 0 0; color: #99a3c6; font-size: .85rem; line-height: 1.5; }
    @media (max-width: 360px) { main { padding-top: 18px; } .card { padding: 24px 18px; } }
  </style>
</head>
<body>
  <header><span class="brand" aria-hidden="true">PT</span><div><strong>Pablo Tablet</strong><small>Calendario</small></div></header>
  <main>
    <section class="card" aria-labelledby="success-title">
      <div class="illustration" aria-hidden="true">
        <svg viewBox="0 0 80 80" fill="none"><rect x="12" y="13" width="49" height="52" rx="10" stroke="#92e6ff" stroke-width="3"/><path d="M13 29h47M25 9v9M48 9v9" stroke="#92e6ff" stroke-width="3" stroke-linecap="round"/><path d="M25 40h9M25 49h9" stroke="#afa2ff" stroke-width="3" stroke-linecap="round"/><circle cx="57" cy="55" r="16" fill="#a9dfe9"/><path d="m50 55 5 5 9-10" stroke="#11152f" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <p class="eyebrow">Conexión completada</p>
      <h1 id="success-title">Cuenta conectada</h1>
      <p class="description">Tu cuenta de ${providerName} se ha conectado a Pablo Tablet.</p>
      <div class="next"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M9 22h6M12 19v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><div><strong>Continúa en la tablet</strong><p>La tablet detectará la conexión y comenzará a sincronizar tu calendario.</p></div></div>
      <p class="close-hint">Ya puedes cerrar esta pestaña en tu móvil.</p>
    </section>
  </main>
</body>
</html>`
}
