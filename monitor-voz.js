/* Intérprete de órdenes de voz/texto para el monitor de paciente simulado (Metanoia SMX).
   Corre en el navegador (control-monitor.html) y en Node (pruebas). Sin IA, sin costo.
   interpretarOrden(texto, ctx) -> { acciones:[{tipo,...}], resumen:[...], avisos:[...] }
   ctx = { svs:{fc,ta,fr,sat,temp}, estados:[{id,nombre}] } */
(function (root) {
  'use strict';

  var RITMOS = {
    sinusal: 'Sinusal',
    fibrilacion_auricular: 'Fibrilación auricular',
    taquicardia_ventricular: 'Taquicardia ventricular',
    fibrilacion_ventricular: 'Fibrilación ventricular',
    asistolia: 'Asistolia',
    st_elevado: 'Sinusal con elevación del ST (IAM)'
  };

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[¿?¡!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  var UNI = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
    veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
    veintisiete: 27, veintiocho: 28, veintinueve: 29 };
  var DEC = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
  var CEN = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300 };

  function esNum(w) { return w in UNI || w in DEC || w in CEN; }

  /* "ochenta y cinco" -> "85", "ciento veinte" -> "120", "treinta y ocho y medio" -> "38.5" */
  function palabrasANumeros(s) {
    var t = s.split(' '), out = [], i = 0;
    while (i < t.length) {
      if (!esNum(t[i])) { out.push(t[i]); i++; continue; }
      var total = 0, j = i, prevDec = false;
      while (j < t.length) {
        var w = t[j];
        if (w === 'y' && prevDec && j + 1 < t.length && w !== undefined && (t[j + 1] in UNI) && UNI[t[j + 1]] < 10) { j++; prevDec = false; continue; }
        if (!esNum(w)) break;
        if (w in CEN) { total += CEN[w]; prevDec = false; }
        else if (w in DEC) { total += DEC[w]; prevDec = true; }
        else { total += UNI[w]; prevDec = false; }
        j++;
      }
      out.push(String(total));
      i = j;
    }
    return out.join(' ');
  }

  function preparar(texto) {
    var s = norm(texto);
    s = palabrasANumeros(s);
    s = s.replace(/(\d)\s*,\s*(\d)/g, '$1.$2');          // 38,5 -> 38.5
    s = s.replace(/(\d+)\s+y\s+medio\b/g, '$1.5');        // 38 y medio -> 38.5
    s = s.replace(/(\d+)\s+con\s+(\d)\b(?!\d)/g, function (m, a, b) { return +a < 50 && +b < 10 ? a + '.' + b : m; });
    return s;
  }

  function limitar(k, v) {
    var lim = { fc: [0, 300], fr: [0, 60], sat: [0, 100], temp: [30, 43] };
    var l = lim[k]; if (!l) return v;
    return Math.max(l[0], Math.min(l[1], v));
  }

  function numero(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }

  function interpretarOrden(texto, ctx) {
    ctx = ctx || {};
    var svs = Object.assign({ fc: '80', ta: '120/80', fr: '16', sat: '98', temp: '36.8' }, ctx.svs || {});
    var estados = ctx.estados || [];
    var s = preparar(texto);
    var acciones = [], resumen = [], avisos = [];
    var cambios = {};     // svs parciales
    var resto = ' ' + s + ' ';

    function marcar(re) { resto = resto.replace(re, ' '); }

    // 1) Estados del escenario (por número o por nombre)
    var mE = s.match(/\b(?:estado|etapa|fase)\s+(\d+)\b/);
    if (mE && estados[+mE[1] - 1]) {
      acciones.push({ tipo: 'estado', id: estados[+mE[1] - 1].id });
      resumen.push('Estado ' + mE[1] + ': ' + estados[+mE[1] - 1].nombre);
      marcar(new RegExp('\\b(?:estado|etapa|fase)\\s+' + mE[1] + '\\b'));
    } else if (/\b(pasa|pasar|pasale|anda|ir|cambia|cambiar|lleva|llevalo|llevala)\b/.test(s) || /\bestado\b/.test(s)) {
      for (var e = 0; e < estados.length; e++) {
        var nn = norm(estados[e].nombre);
        if (nn && (s.indexOf(nn) >= 0 || s.indexOf(norm(estados[e].id)) >= 0 && estados[e].id.length > 2)) {
          acciones.push({ tipo: 'estado', id: estados[e].id });
          resumen.push('Estado: ' + estados[e].nombre);
          break;
        }
      }
    }

    // 2) Ritmos
    var ritmo = null;
    if (/\b(asistolia|paro cardiaco|paro cardiorrespiratorio|paro|linea plana)\b/.test(s)) ritmo = 'asistolia';
    else if (/fibrilacion ventricular|\bfv\b/.test(s)) ritmo = 'fibrilacion_ventricular';
    else if (/taquicardia ventricular|\btv\b/.test(s)) ritmo = 'taquicardia_ventricular';
    else if (/fibrilacion auricular|\bfa\b/.test(s)) ritmo = 'fibrilacion_auricular';
    else if (/\bfibrilacion\b/.test(s)) avisos.push('¿Fibrilación auricular o ventricular?');
    else if (/elevacion del st|supradesnivel|\bsupra\b|\binfarto\b|\bimest\b|\bsca\b/.test(s)) ritmo = 'st_elevado';
    else if (/ritmo (sinusal|normal)|\bsinusal\b|volvio el pulso|recupero el ritmo/.test(s)) ritmo = 'sinusal';
    if (ritmo) { acciones.push({ tipo: 'ritmo', ritmo: ritmo }); resumen.push('Ritmo: ' + RITMOS[ritmo]); }

    // 3) Signos normales / estabilizar
    if (/\b(signos (vitales )?normales|normaliza\w*|estabiliza\w*|paciente estable)\b/.test(s)) {
      cambios = { fc: '75', ta: '120/80', fr: '16', sat: '98', temp: '36.8' };
      if (!ritmo) { acciones.push({ tipo: 'ritmo', ritmo: 'sinusal' }); }
      resumen.push('Signos vitales normales');
    }

    // 4) Presión arterial (dos números)
    var mTA = s.match(/\b(?:presion|tension|ta|pa)\b(?:\s+arterial)?\D{0,18}?(\d{2,3})\s*(?:sobre|\/|con|de|por)?\s*(\d{2,3})\b/);
    if (mTA) {
      var sist = +mTA[1], dia = +mTA[2];
      if (sist > 0 && dia > 0 && dia < sist) {
        cambios.ta = sist + '/' + dia; resumen.push('TA ' + sist + '/' + dia);
        marcar(new RegExp(mTA[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      } else avisos.push('No entendí la presión (' + mTA[1] + ' / ' + mTA[2] + ')');
    } else {
      // presión con un solo número: relativa o sistólica
      var mT1 = s.match(/\b(?:presion|tension)\b(?:\s+arterial)?\D{0,18}?(\d{1,3})\b/);
      if (mT1) {
        var partes = String(svs.ta).split('/'); var s0 = +partes[0] || 120, d0 = +partes[1] || 80;
        var rel = /\b(sub\w*|aument\w*|baj\w*|disminu\w*|reduc\w*)\b/.test(s) && !/\b(a|hasta)\s+\d/.test(s);
        var n1 = +mT1[1];
        if (rel) {
          var f = /\b(baj\w*|disminu\w*|reduc\w*)\b/.test(s) ? -1 : 1;
          var ns = s0 + f * n1, nd = d0 + f * Math.round(n1 / 2);
          cambios.ta = ns + '/' + nd; resumen.push('TA ' + ns + '/' + nd);
        } else if (n1 >= 40) {
          var nd2 = Math.max(30, Math.round(n1 * 0.62));
          cambios.ta = n1 + '/' + nd2; resumen.push('TA ' + n1 + '/' + nd2 + ' (diastólica estimada)');
        }
      }
    }

    // 5) Resto de parámetros, cláusula por cláusula
    var clausulas = s.split(/\b(?:ademas|tambien|despues|luego)\b|[;,]/);
    var CLAVES = [
      ['fr', /\b(frecuencia respiratoria|fr|respiracion(?:es)?|respira|respiratoria)\b/],
      ['fc', /\b(frecuencia cardiaca|frecuencia|fc|pulso|latidos|pulsaciones|taquicardia|bradicardia)\b/],
      ['sat', /\b(saturacion|saturando|saturar|sat|oxigeno|spo2|sato2|saturometro)\b/],
      ['temp', /\b(temperatura|temp|fiebre|grados)\b/]
    ];
    clausulas.forEach(function (c) {
      c = c.trim(); if (!c) return;
      // si la cláusula es de presión ya se resolvió
      CLAVES.forEach(function (par) {
        var k = par[0];
        if (k === 'fc' && /\brespiratoria\b/.test(c)) return;
        if (!par[1].test(c)) return;
        var mm = c.match(par[1]);
        var tras = c.slice(c.indexOf(mm[0]) + mm[0].length);
        var antes = c.slice(0, c.indexOf(mm[0]));
        var mn = tras.match(/(?:^|[^\d.])(\d{1,3}(?:\.\d+)?)(?!\d)/) || antes.match(/(\d{1,3}(?:\.\d+)?)\s*(?:de|para|en)?\s*$/);
        if (!mn) return;
        var val = numero(mn[1]); if (val === null) return;
        var actual = numero(cambios[k] !== undefined ? cambios[k] : svs[k]);
        if (actual === null) actual = 0;
        var sube = /\b(sub\w*|aument\w*|increment\w*|eleva\w*)\b/.test(c);
        var baja = /\b(baj\w*|disminu\w*|reduc\w*)\b/.test(c);
        var absoluto = /\b(a|hasta)\s+\d/.test(c) || !(sube || baja);
        var nuevo = absoluto ? val : actual + (baja ? -val : val);
        if (k === 'sat') nuevo = Math.min(100, nuevo);
        nuevo = limitar(k, nuevo);
        if (k === 'temp') nuevo = Math.round(nuevo * 10) / 10; else nuevo = Math.round(nuevo);
        cambios[k] = k === 'temp' ? nuevo.toFixed(1) : String(nuevo);
        var et = { fc: 'FC', fr: 'FR', sat: 'SatO₂', temp: 'Temp' }[k];
        resumen.push(et + ' ' + cambios[k] + (k === 'sat' ? '%' : k === 'temp' ? '°' : ''));
      });
    });

    if (Object.keys(cambios).length) acciones.unshift({ tipo: 'set', svs: cambios });

    // 6) Pitido
    if (/\b(silencia\w*|sin pitido|apaga\w* (el )?(pitido|sonido)|callar)\b/.test(s)) { acciones.push({ tipo: 'beep', on: false }); resumen.push('Pitido apagado'); }
    else if (/\b(activa\w* (el )?(pitido|sonido)|pitido|sonido del monitor|prende\w* (el )?(pitido|sonido))\b/.test(s)) { acciones.push({ tipo: 'beep', on: true }); resumen.push('Pitido encendido'); }

    if (!acciones.length && !avisos.length) avisos.push('No entendí la orden: "' + texto + '"');
    return { acciones: acciones, resumen: resumen, avisos: avisos, normalizado: s };
  }

  var api = { interpretarOrden: interpretarOrden, palabrasANumeros: palabrasANumeros, preparar: preparar, RITMOS: RITMOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonitorVoz = api;
})(typeof window !== 'undefined' ? window : globalThis);
