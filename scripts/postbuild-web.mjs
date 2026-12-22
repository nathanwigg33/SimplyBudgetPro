// Adds the iPhone "Add to Home Screen" settings to the built web app.
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'dist/index.html';
let html = readFileSync(file, 'utf8');
if (!html.includes('apple-touch-icon')) {
  html = html.replace(
    /<meta name="viewport"[^>]*>/,
    [
      '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />',
      '<meta name="apple-mobile-web-app-capable" content="yes" />',
      '<meta name="mobile-web-app-capable" content="yes" />',
      '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
      '<meta name="apple-mobile-web-app-title" content="Dove Dollar" />',
      '<link rel="apple-touch-icon" href="/icon-180.png" />',
      '<link rel="manifest" href="/manifest.json" />',
    ].join('\n    '),
  );
  html = html.replace(
    '<style id="expo-reset">',
    '<style id="expo-reset">\n      body { background:#F4F5FA; -webkit-tap-highlight-color: transparent; overscroll-behavior: none; }',
  );
  // Dark mode from the very first frame: paint the page edges before the app loads, so
  // there's no white flash or white strip under the bottom bar.
  html = html.replace(
    '</head>',
    `<script>(function(){try{var v=localStorage.getItem('simplybudgetpro-scheme');var h=new Date().getHours();var d=v==='dark'||(v==='auto'&&(h>=19||h<7));if(d){var c='#111416';document.documentElement.style.background=c;document.documentElement.style.colorScheme='dark';document.addEventListener('DOMContentLoaded',function(){document.body.style.background=c;});var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute('content',c);}}catch(e){}})();</script>\n  </head>`,
  );
  // A visible "Loading" message (replaced as soon as the app starts) and, if the
  // app ever fails to start, a plain "try again" screen instead of a blank page.
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"><div style="margin:auto;font:600 16px -apple-system,system-ui,sans-serif;color:#6B6F86">Loading Dove Dollar…</div></div>`,
  );
  // Only if the app can't open at all; once it's running, screens handle their own problems.
  const guard = `<script>(function(){function show(m){if(window.__appStarted)return;try{var d=document.getElementById('pp-err');if(!d){d=document.createElement('div');d.id='pp-err';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#F4F5FA;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;text-align:center;font:15px/1.45 -apple-system,system-ui,sans-serif;color:#6B6F86';d.innerHTML='<div style="font-size:22px;font-weight:800;color:#14152B">Dove Dollar couldn\\u2019t open</div><div style="max-width:320px;margin:8px 0 22px">Your budget is safe. Check your internet connection, then try again.</div><button onclick="location.reload()" style="background:#5B4CF0;color:#fff;border:0;border-radius:18px;height:54px;padding:0 32px;font:700 16px -apple-system,system-ui,sans-serif">Try again</button><details style="margin-top:26px;font-size:12px;max-width:320px"><summary>Details for support</summary><div id="pp-err-m" style="white-space:pre-wrap;word-break:break-word;text-align:left;margin-top:8px"></div></details>';(document.body||document.documentElement).appendChild(d);}document.getElementById('pp-err-m').textContent=m+'\\n\\n'+navigator.userAgent;}catch(e){}}window.addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='SCRIPT')return show('Could not load '+t.src);if(!e.message)return;show(e.message+(e.filename?'\\n'+e.filename+':'+e.lineno:''));},true);window.addEventListener('unhandledrejection',function(e){show('Promise: '+(e.reason&&(e.reason.stack||e.reason.message)||e.reason));});})();</script>`;
  html = html.replace('</head>', guard + '\n</head>');
  writeFileSync(file, html);
}
if (!html.includes('apple-touch-icon')) throw new Error('postbuild: viewport tag not found');
console.log('postbuild-web: added home-screen settings');
