/**
 * Lector mínimo de archivos Excel (.xlsx), para el navegador y para Node.
 *
 * Un .xlsx es un ZIP con XML adentro. Este lector solo descomprime el libro,
 * los textos compartidos y las hojas, y de cada fila extrae únicamente las
 * columnas pedidas. Así un reporte del Digiturno de 116 columnas y 22 mil
 * filas se lee en un par de segundos sin cargar todo en memoria como objetos.
 */
import { unzipSync, strFromU8 } from 'fflate';

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function desescapar(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) => {
    if (e[0] !== '#') return ENTIDADES[e];
    return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  });
}

/** Texto de un bloque <si> o <is>: une todas las corridas <t>, sin la fonética <rPh>. */
function textoDeBloque(bloque) {
  const limpio = bloque.indexOf('<rPh') >= 0 ? bloque.replace(/<rPh[\s\S]*?<\/rPh>/g, '') : bloque;
  let out = '';
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g;
  let m;
  while ((m = re.exec(limpio))) out += m[1] ?? '';
  return desescapar(out);
}

function textosCompartidos(xml) {
  if (!xml) return [];
  const out = [];
  let pos = 0;
  for (;;) {
    const ini = xml.indexOf('<si', pos);
    if (ini < 0) break;
    const finEtiqueta = xml.indexOf('>', ini);
    if (xml[finEtiqueta - 1] === '/') { out.push(''); pos = finEtiqueta + 1; continue; }
    const fin = xml.indexOf('</si>', finEtiqueta);
    out.push(textoDeBloque(xml.slice(finEtiqueta + 1, fin)));
    pos = fin + 5;
  }
  return out;
}

/** "A" -> 0, "Z" -> 25, "AA" -> 26, "DL" -> 115 */
export function indiceColumna(letras) {
  let n = 0;
  for (let i = 0; i < letras.length; i++) n = n * 26 + (letras.charCodeAt(i) - 64);
  return n - 1;
}

function atributo(attrs, nombre) {
  const i = attrs.indexOf(` ${nombre}="`);
  if (i < 0) return null;
  const ini = i + nombre.length + 3;
  return attrs.slice(ini, attrs.indexOf('"', ini));
}

/**
 * Recorre las filas de una hoja y llama a `alFila(valores)` con un arreglo
 * esparcido por índice de columna. Si `columnas` se da (Set de índices),
 * solo se leen esas columnas.
 */
function recorrerHoja(xml, compartidos, alFila, columnas = null) {
  let pos = xml.indexOf('<sheetData');
  if (pos < 0) return;
  for (;;) {
    const rIni = xml.indexOf('<row', pos);
    if (rIni < 0) break;
    const rFinEtiqueta = xml.indexOf('>', rIni);
    if (xml[rFinEtiqueta - 1] === '/') { pos = rFinEtiqueta + 1; alFila([]); continue; }
    const rFin = xml.indexOf('</row>', rFinEtiqueta);
    const fila = [];
    let p = rFinEtiqueta + 1;
    let colAnterior = -1;
    while (p < rFin) {
      const cIni = xml.indexOf('<c', p);
      if (cIni < 0 || cIni >= rFin) break;
      const sig = xml[cIni + 2];
      if (sig !== ' ' && sig !== '>' && sig !== '/') { p = cIni + 2; continue; }
      const cFinEtiqueta = xml.indexOf('>', cIni);
      const attrs = xml.slice(cIni + 2, xml[cFinEtiqueta - 1] === '/' ? cFinEtiqueta - 1 : cFinEtiqueta);
      const autoCierre = xml[cFinEtiqueta - 1] === '/';
      const cFin = autoCierre ? cFinEtiqueta + 1 : xml.indexOf('</c>', cFinEtiqueta) + 4;
      const ref = atributo(attrs, 'r');
      let col = colAnterior + 1;
      if (ref) {
        let k = 0;
        while (k < ref.length && ref.charCodeAt(k) >= 65) k++;
        col = indiceColumna(ref.slice(0, k));
      }
      colAnterior = col;
      if (!autoCierre && (!columnas || columnas.has(col))) {
        const interior = xml.slice(cFinEtiqueta + 1, cFin - 4);
        const tipo = atributo(attrs, 't');
        let valor = null;
        if (tipo === 'inlineStr') {
          valor = textoDeBloque(interior);
        } else {
          const vi = interior.indexOf('<v>');
          if (vi >= 0) {
            const crudo = interior.slice(vi + 3, interior.indexOf('</v>', vi));
            if (tipo === 's') valor = compartidos[Number(crudo)] ?? '';
            else if (tipo === 'str' || tipo === 'e') valor = desescapar(crudo);
            else if (tipo === 'b') valor = crudo === '1';
            else valor = crudo === '' ? null : Number(crudo);
          }
        }
        fila[col] = valor;
      }
      p = cFin;
    }
    alFila(fila);
    pos = rFin + 6;
  }
}

/**
 * Lee un .xlsx y devuelve las filas como objetos con las columnas pedidas.
 *
 * Busca la primera hoja cuya fila de títulos (en las primeras 10 filas)
 * contenga todas las columnas `requeridas`.
 *
 * @param {ArrayBuffer|Uint8Array} datos contenido del archivo
 * @param {{ requeridas: string[], opcionales?: string[] }} opciones
 * @returns {{ hoja: string, filas: object[], faltantes: string[], titulos: string[] }}
 */
export function leerXlsx(datos, { requeridas, opcionales = [] }) {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('El archivo no es un Excel .xlsx. Si es .xls (Excel antiguo) o .csv, ábralo en Excel y guárdelo como .xlsx.');
  }
  const archivos = unzipSync(bytes, {
    filter: (f) => f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels' || f.name === 'xl/sharedStrings.xml' || f.name.startsWith('xl/worksheets/sheet'),
  });
  const texto = (n) => (archivos[n] ? strFromU8(archivos[n]) : '');
  const libro = texto('xl/workbook.xml');
  const relaciones = texto('xl/_rels/workbook.xml.rels');
  if (!libro) throw new Error('El archivo no tiene la estructura de un libro de Excel.');

  const destinos = {};
  for (const m of relaciones.matchAll(/<Relationship\s[^>]*>/g)) {
    const id = atributo(` ${m[0].slice(13)}`, 'Id');
    const destino = atributo(` ${m[0].slice(13)}`, 'Target');
    if (id && destino) destinos[id] = destino.replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const hojas = [];
  for (const m of libro.matchAll(/<sheet\s[^>]*>/g)) {
    const attrs = ` ${m[0].slice(6)}`;
    const nombre = desescapar(atributo(attrs, 'name') ?? 'Hoja');
    const id = atributo(attrs, 'r:id');
    if (id && destinos[id]) hojas.push({ nombre, ruta: `xl/${destinos[id]}` });
  }

  const compartidos = textosCompartidos(texto('xl/sharedStrings.xml'));
  const buscadas = [...requeridas, ...opcionales];
  let mejorFaltantes = requeridas;
  let titulosVistos = [];

  for (const hoja of hojas) {
    const xml = texto(hoja.ruta);
    if (!xml) continue;
    // 1. Encontrar la fila de títulos.
    let filaTitulos = -1;
    let titulos = null;
    let n = 0;
    try {
      recorrerHoja(xml, compartidos, (fila) => {
        if (n++ >= 10) throw new Error('listo');
        const nombres = fila.map((v) => (typeof v === 'string' ? v.trim() : v));
        if (requeridas.every((r) => nombres.includes(r))) { filaTitulos = n - 1; titulos = nombres; throw new Error('listo'); }
        if (!titulosVistos.length && nombres.filter((x) => typeof x === 'string').length > 3) titulosVistos = nombres.filter(Boolean);
      });
    } catch (e) {
      if (e.message !== 'listo') throw e;
    }
    if (!titulos) {
      const presentes = new Set(titulosVistos);
      const faltantes = requeridas.filter((r) => !presentes.has(r));
      if (faltantes.length < mejorFaltantes.length) mejorFaltantes = faltantes;
      continue;
    }
    // 2. Leer solo las columnas necesarias.
    const indices = {};
    buscadas.forEach((nombre) => {
      const i = titulos.indexOf(nombre);
      if (i >= 0) indices[nombre] = i;
    });
    const set = new Set(Object.values(indices));
    const filas = [];
    let k = 0;
    recorrerHoja(xml, compartidos, (fila) => {
      if (k++ <= filaTitulos) return;
      if (!fila.length) return;
      const obj = {};
      let vacia = true;
      for (const [nombre, i] of Object.entries(indices)) {
        const v = fila[i];
        if (v != null && v !== '') vacia = false;
        obj[nombre] = v ?? null;
      }
      if (!vacia) filas.push(obj);
    }, set);
    return { hoja: hoja.nombre, filas, faltantes: [], titulos: titulos.filter(Boolean) };
  }
  return { hoja: null, filas: [], faltantes: mejorFaltantes, titulos: titulosVistos };
}
