const DAY = 864e5, BASE = 365;
const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
// Jours fériés fixes en Tunisie (jour-mois)
const FERIES = ['1-1','20-3','9-4','1-5','25-7','13-8','15-10','17-12'];
const $ = s => document.querySelector(s);
let ops = [], taux = [], extra = new Set(), rows = [];

const iso = d => d.toISOString().slice(0, 10);
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const add = (d, n) => new Date(d.getTime() + n * DAY);
const f = d => iso(d).split('-').reverse().join('/');
const r3 = x => Math.round(x * 1000) / 1000;
const ouvre = d => { const w = d.getUTCDay();
  return w > 0 && w < 6 && !FERIES.includes(d.getUTCDate() + '-' + (d.getUTCMonth() + 1)) && !extra.has(iso(d)); };
// date valeur : versement +7 jours, retrait -7 jours, puis jour ouvré (suivant / précédent)
function dateValeur(d, t) {
  const s = t === 'versement' ? 1 : -1; let v = add(d, 7 * s);
  while (!ouvre(v)) v = add(v, s);
  return v;
}
const finTrim = d => new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3 + 3, 0));
function interet(solde, d1, d2) { // mois par mois, avec le taux de chaque mois
  let tot = 0, cur = d1;
  while (cur < d2) {
    const nxt = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
    const fin = nxt < d2 ? nxt : d2;
    tot += solde * taux[cur.getUTCMonth()] / 100 * ((fin - cur) / DAY) / BASE;
    cur = fin;
  }
  return tot;
}
const pct = s => { const v = parseFloat(String(s).replace(',', '.'));
  return isNaN(v) || v < 0 || v >= 100 ? null : (v >= 1 ? v / 100 : v); };
const tvaDef = () => pct($('#tva').value) ?? 0.2;

function calculer(list) {
  const ev = list.map((o, i) => ({ ...o, i, dv: dateValeur(parse(o.d), o.t), p: o.t === 'versement' ? 0 : 1 }));
  if (ev.length) {
    const t = ev.map(e => e.dv.getTime());
    let q = finTrim(new Date(Math.min(...t))); const last = finTrim(new Date(Math.max(...t)));
    while (q <= last) { ev.push({ t: 'capitalisation', m: 0, i: -1, dv: q, p: 2 }); q = finTrim(add(q, 1)); }
  }
  ev.sort((a, b) => a.dv - b.dv || a.p - b.p || a.i - b.i);
  const out = []; let solde = 0, net = 0, tvaCour = tvaDef();
  for (const e of ev) {
    const prev = out[out.length - 1];
    if (prev) { // on clôt la période de la ligne précédente
      prev.jours = (e.dv - prev.dv) / DAY;
      prev.interet = r3(interet(prev.solde, prev.dv, e.dv));
      net += prev.interet * (1 - prev.tva); // intérêt moins TVA
    }
    let m = e.m, tva, d;
    if (e.t === 'capitalisation') {
      m = r3(net); net = 0; solde += m; tva = tvaCour;
      d = e.dv; while (!ouvre(d)) d = add(d, 1);
    } else {
      d = parse(e.d); tva = tvaCour = e.tva;
      solde += e.t === 'versement' ? m : -m;
    }
    solde = r3(solde);
    out.push({ d, t: e.t, m, taux: taux[e.dv.getUTCMonth()], tva, dv: e.dv, jours: 0, interet: 0, solde, i: e.i });
  }
  return out;
}

function refresh() {
  taux = [...document.querySelectorAll('.tx')].map(i => parseFloat(i.value.replace(',', '.')) || 0);
  rows = calculer(ops);
  $('#tb').innerHTML = rows.length ? rows.map(r => { const c = r.t === 'capitalisation';
    return `<tr class="${c ? 'cap' : ''}"><td>${f(r.d)}${c ? '<b class="tag">★ Capitalisation</b>' : ''}</td>` +
      `<td class="ty">${r.t}</td><td>${r.m.toFixed(3)}</td><td>${f(r.dv)}</td><td>${r.taux.toFixed(2)} %</td>` +
      `<td class="d">${+(r.tva * 100).toFixed(2)} %</td><td class="d">${r.jours}</td><td>${r.interet.toFixed(3)}</td>` +
      `<td><b>${r.solde.toFixed(3)}</b></td><td>${c ? '' : `<button class="x" data-i="${r.i}" title="Supprimer">×</button>`}</td></tr>`;
  }).join('') : '<tr><td colspan="10" class="empty">Aucune opération</td></tr>';
  $('#s1').textContent = (rows.length ? rows[rows.length - 1].solde : 0).toFixed(3);
  $('#s2').textContent = rows.filter(r => r.t === 'capitalisation').reduce((a, r) => a + r.m, 0).toFixed(3);
  $('#s3').textContent = rows.reduce((a, r) => a + r.interet * r.tva, 0).toFixed(3);
  $('#fer').innerHTML = [...extra].map(x => `<button class="chip" data-x="${x}">${f(parse(x))} ×</button>`).join('');
  try { localStorage.setItem('ce', JSON.stringify({ ops, extra: [...extra], taux, tva: $('#tva').value })); } catch (e) {}
}
const msg = t => { $('#msg').textContent = t; };

// --- initialisation : un champ de taux par mois
$('#rates').innerHTML = MOIS.map((m, i) =>
  `<label>${m}<input class="tx" inputmode="decimal" value="6" aria-label="Taux ${m}"></label>`).join('');
try {
  const s = JSON.parse(localStorage.getItem('ce') || 'null');
  if (s) { ops = s.ops || []; extra = new Set(s.extra || []); $('#tva').value = s.tva || '0.2';
    document.querySelectorAll('.tx').forEach((el, i) => { if (s.taux && s.taux[i] != null) el.value = s.taux[i]; }); }
} catch (e) {}
$('#d').value = iso(new Date());

$('#rates').addEventListener('input', refresh);
$('#tva').addEventListener('input', refresh);
$('#det').onchange = e => $('#t').classList.toggle('det', e.target.checked);
$('#f').onsubmit = e => {
  e.preventDefault();
  const d = $('#d').value, t = $('#ty').value, m = parseFloat($('#m').value.replace(',', '.'));
  if (!d || !(m > 0)) return msg('Vérifiez la date et le montant.');
  const txt = $('#ot').value.trim(), tva = txt ? pct(txt) : tvaDef();
  if (tva === null) return msg('TVA invalide (exemple : 0.2 ou 20).');
  const test = [...ops, { d, t, m, tva }];
  if (calculer(test).some(r => r.solde < 0)) return msg('Opération refusée : le solde deviendrait négatif (selon les dates valeur).');
  ops = test; msg(''); $('#m').value = ''; refresh();
};
$('#tb').onclick = e => { const b = e.target.closest('.x'); if (!b) return;
  const test = ops.filter((_, i) => i !== +b.dataset.i);
  if (calculer(test).some(r => r.solde < 0)) return msg('Suppression impossible : un solde deviendrait négatif.');
  ops = test; msg(''); refresh(); };
$('#fb').onclick = () => { if ($('#fd').value) { extra.add($('#fd').value); $('#fd').value = ''; refresh(); } };
$('#fer').onclick = e => { const c = e.target.closest('.chip'); if (c) { extra.delete(c.dataset.x); refresh(); } };
$('#reset').onclick = () => { if (confirm('Effacer toutes les opérations ?')) { ops = []; msg(''); refresh(); } };
refresh();
