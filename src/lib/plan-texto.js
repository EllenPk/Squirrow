/**
 * Traduce el plan de Squirrow a instrucciones que un coordinador puede
 * ejecutar: quién está en mostrador y cuándo, quién apoya a quién, cuántas
 * citas ofrecer.
 */
import { etiquetaHora, num, suma, textoFranjas } from './formato.js';

/** Instrucciones de la malla de una oficina. */
export function textoMalla(oficina) {
  const { malla } = oficina.plan;
  const { ini, fin } = malla.ventana;
  const lineas = [];
  const apertura = malla.mostrador[ini];
  lineas.push(`${apertura} de ${malla.personas} en mostrador desde la apertura (${etiquetaHora(ini)}).`);
  const pico = Math.max(...malla.mostrador);
  const franjasPico = malla.mostrador.map((c, h) => (c === pico ? h : -1)).filter((h) => h >= 0);
  lineas.push(`Máximo en mostrador: ${pico}, de ${textoFranjas(franjasPico)}.`);
  const salidas = [];
  for (let h = ini; h <= fin; h++) {
    if (malla.fuera[h] > 0) salidas.push(`${etiquetaHora(h)} (${malla.fuera[h]})`);
  }
  if (salidas.length) lineas.push(`Salidas del mostrador para almuerzo, pausas o trabajo interno: ${salidas.join(', ')}.`);
  return lineas;
}

/** Apoyos virtuales agrupados por pareja de oficinas. */
export function apoyosVirtuales(evaluacion, nombres) {
  const grupos = {};
  for (const m of evaluacion.plan.movimientos) {
    const k = `${m.de}|${m.a}`;
    (grupos[k] ??= { de: m.de, a: m.a, franjas: [], ahorro: 0 }).franjas.push(m.franja);
    grupos[k].ahorro += m.ahorro;
  }
  return Object.values(grupos)
    .map((g) => {
      const porFranja = {};
      g.franjas.forEach((f) => { porFranja[f] = (porFranja[f] ?? 0) + 1; });
      const maxAsesores = Math.max(...Object.values(porFranja));
      return {
        ...g,
        deNombre: nombres[g.de],
        aNombre: nombres[g.a],
        asesores: maxAsesores,
        cuando: textoFranjas(g.franjas),
        horasAsesor: g.franjas.length,
      };
    })
    .sort((a, b) => b.ahorro - a.ahorro);
}

/** Citas a ofrecer por oficina. */
export function citasPorOficina(evaluacion) {
  return evaluacion.oficinas
    .map((o) => {
      const ag = o.plan.agenda;
      const origen = ag.sale.map((x, h) => (x >= 0.5 ? h : -1)).filter((h) => h >= 0);
      const destino = ag.entra.map((x, h) => (x >= 0.5 ? h : -1)).filter((h) => h >= 0);
      return {
        id: o.id,
        nombre: o.nombre,
        citas: Math.round(ag.total),
        enLugarDe: textoFranjas(origen),
        franjasCita: textoFranjas(destino),
        detalle: destino.map((h) => ({ hora: etiquetaHora(h), cupos: Math.round(ag.entra[h]) })).filter((d) => d.cupos > 0),
      };
    })
    .filter((c) => c.citas > 0)
    .sort((a, b) => b.citas - a.citas);
}

/** Impacto por oficina (horas de espera evitadas) en el escenario completo. */
export function impactoOficina(o) {
  return o.resultados.hoy.horasCliente - o.resultados.agenda.horasCliente;
}

/** Resumen de una línea para la lista de acciones del tablero. */
export function resumenOficina(o, apoyos) {
  const partes = [];
  const recibe = apoyos.filter((a) => a.a === o.id);
  const presta = apoyos.filter((a) => a.de === o.id);
  const citas = Math.round(o.plan.agenda.total);
  const { malla } = o.plan;
  partes.push(`${malla.mostrador[malla.ventana.ini]} de ${malla.personas} en mostrador desde la apertura`);
  if (recibe.length) partes.push(`recibe apoyo virtual de ${recibe.map((r) => r.deNombre).join(' y ')}`);
  if (presta.length) partes.push(`presta ${suma(presta.map((p) => p.horasAsesor))} h de apoyo virtual`);
  if (citas > 0) partes.push(`ofrece ${num(citas)} citas`);
  return partes.join(' · ');
}

/** Plan completo del día como texto, para pegar en un correo o en WhatsApp. */
export function textoPlanCompleto(ev, apoyos, citas, fechaTexto) {
  const lineas = [`Plan de Squirrow para el ${fechaTexto}`, ''];
  const orden = [...ev.oficinas].sort((a, b) => impactoOficina(b) - impactoOficina(a));
  for (const o of orden) {
    lineas.push(`${o.nombre.toUpperCase()}`);
    for (const t of textoMalla(o)) lineas.push(`- ${t}`);
    for (const a of apoyos.filter((x) => x.a === o.id)) lineas.push(`- Recibe apoyo virtual de ${a.deNombre}: ${a.asesores} asesor(es), ${a.cuando}.`);
    for (const a of apoyos.filter((x) => x.de === o.id)) lineas.push(`- Presta apoyo virtual a ${a.aNombre}: ${a.asesores} asesor(es), ${a.cuando}.`);
    const c = citas.find((x) => x.id === o.id);
    if (c) lineas.push(`- Ofrecer ${c.citas} citas: ${c.detalle.map((d) => `${d.cupos} a las ${d.hora}`).join(', ')}.`);
    lineas.push('');
  }
  return lineas.join('\n').trim();
}
