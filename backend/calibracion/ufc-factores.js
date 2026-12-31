// ¿Las peleas anteriores (racha, inactividad, experiencia, revancha) dicen algo que el momio y la edad no?
// Antes: ufc.js. El historial se arma solo con peleas anteriores a cada una (sin trampas). Uso: node calibracion/ufc-factores.js
import { readFile } from 'node:fs/promises';
import { probCasa } from '../lib/deportes/mate.js';
import { ajustarPorEdad } from '../lib/deportes/ufc.js';
import { probarFactores } from './comun.js';

const datos = JSON.parse(await readFile(new URL('datos/ufc.json', import.meta.url), 'utf8'));
const lista = [];
for (const año of [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) {
  const j = await (await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=${año}&limit=500`)).json();
  for (const e of j.events ?? []) for (const c of e.competitions ?? []) {
    if (!c.status?.type?.completed || c.competitors?.length !== 2) continue;
    const metodo = (c.details ?? []).map(d => d.type?.text ?? '').find(t => /Unofficial Winner/i.test(t)) ?? '';
    lista.push({ id: c.id, fecha: c.date ?? e.date, ko: /KO/i.test(metodo), lados: c.competitors.map(x => ({ id: x.id, gano: Boolean(x.winner) })) });
  }
}
lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
const hist = new Map(), de = id => { if (!hist.has(id)) hist.set(id, []); return hist.get(id); };
const casos = [];
lista.forEach((p, i) => {
  const [a, b] = i % 2 ? [...p.lados].reverse() : p.lados;
  const ha = de(a.id), hb = de(b.id), o = datos.peleas[p.id] ?? {};
  if (o[a.id] && o[b.id] && a.gano !== b.gano) {
    const hoy = new Date(p.fecha) / 864e5;
    const paron = h => (h.length ? Math.log(1 + (hoy - h[0].dia) / 180) : 0.7);
    const forma = h => { const x = h.slice(0, 5); return (x.filter(y => y.gano).length + 1) / (x.length + 2) - 0.5; };
    const racha = h => { let s = 0; for (const x of h) { if (s && x.gano !== s > 0) break; s += x.gano ? 1 : -1; } return Math.max(-5, Math.min(5, s)) / 5; };
    const previa = ha.find(x => x.rival === b.id);
    casos.push({
      base: ajustarPorEdad(probCasa(o[a.id], o[b.id]), datos.perfiles[a.id]?.edad, datos.perfiles[b.id]?.edad), si: a.gano,
      f: {
        paron: paron(ha) - paron(hb), forma5: forma(ha) - forma(hb), racha: racha(ha) - racha(hb),
        experiencia: Math.log(1 + ha.length) - Math.log(1 + hb.length), debut: (ha.length === 0) - (hb.length === 0),
        noqueado: (ha[0]?.ko && !ha[0].gano ? 1 : 0) - (hb[0]?.ko && !hb[0].gano ? 1 : 0), revancha: previa ? (previa.gano ? 0.5 : -0.5) : 0,
      },
    });
  }
  const dia = new Date(p.fecha) / 864e5;
  ha.unshift({ dia, gano: a.gano, ko: p.ko, rival: b.id }); hb.unshift({ dia, gano: b.gano, ko: p.ko, rival: a.id });
});
probarFactores(casos, ['paron', 'forma5', 'racha', 'experiencia', 'debut', 'noqueado', 'revancha'].map(x => [x]), 'UFC (sobre momio + edad)', 0.5);
