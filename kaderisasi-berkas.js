/**
 * Baca/tulis CSV & XLSX untuk Dashboard Kaderisasi.
 *
 * XLSX ditulis tanpa pustaka pihak ketiga: satu workbook minimal berisi satu
 * lembar, disusun sebagai ZIP "store" (tanpa kompresi) sehingga tidak butuh
 * encoder deflate. Pembacaan mendukung ZIP terkompresi lewat DecompressionStream
 * yang tersedia di peramban modern.
 */
(function () {
  const KD = window.KD = window.KD || {};

  /* ------------------------------------------------------------------ CRC32 */
  let TABEL_CRC = null;
  function crc32(bytes) {
    if (!TABEL_CRC) {
      TABEL_CRC = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        TABEL_CRC[n] = c >>> 0;
      }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = TABEL_CRC[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  /* -------------------------------------------------------------- tulis ZIP */
  function waktuDos() {
    const d = new Date();
    const jam = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() / 2) & 0x1F);
    const tanggal = (((d.getFullYear() - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);
    return { jam, tanggal };
  }

  function zipStore(entri) {
    const enc = new TextEncoder();
    const { jam, tanggal } = waktuDos();
    const lokal = [];
    const pusat = [];
    let offset = 0;

    for (const item of entri) {
      const nama = enc.encode(item.nama);
      const data = item.data instanceof Uint8Array ? item.data : enc.encode(String(item.data));
      const crc = crc32(data);

      const lh = new Uint8Array(30 + nama.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, jam, true);
      lv.setUint16(12, tanggal, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nama.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nama, 30);
      lokal.push(lh, data);

      const ch = new Uint8Array(46 + nama.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, jam, true);
      cv.setUint16(14, tanggal, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nama.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nama, 46);
      pusat.push(ch);

      offset += lh.length + data.length;
    }

    const ukuranPusat = pusat.reduce((n, b) => n + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entri.length, true);
    ev.setUint16(10, entri.length, true);
    ev.setUint32(12, ukuranPusat, true);
    ev.setUint32(16, offset, true);
    return new Blob([...lokal, ...pusat, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  function xmlAman(nilai) {
    return String(nilai == null ? '' : nilai)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  function kolomKe(n) {
    let hasil = '';
    let x = n + 1;
    while (x > 0) {
      const sisa = (x - 1) % 26;
      hasil = String.fromCharCode(65 + sisa) + hasil;
      x = Math.floor((x - 1) / 26);
    }
    return hasil;
  }

  function kolomDari(ref) {
    const cocok = /^([A-Z]+)/i.exec(String(ref || ''));
    if (!cocok) return 0;
    let n = 0;
    for (const huruf of cocok[1].toUpperCase()) n = n * 26 + (huruf.charCodeAt(0) - 64);
    return n - 1;
  }

  /* ------------------------------------------------------------- ekspor XLSX */
  function xlsxDariBaris(baris, namaLembar) {
    const enc = new TextEncoder();
    const isi = [];
    baris.slice(0, 20000).forEach((row, r) => {
      const sel = [];
      (row || []).slice(0, 60).forEach((nilai, c) => {
        const ref = kolomKe(c) + (r + 1);
        if (nilai === null || nilai === undefined || nilai === '') return;
        if (typeof nilai === 'number' && Number.isFinite(nilai)) {
          sel.push(`<c r="${ref}"><v>${nilai}</v></c>`);
        } else {
          sel.push(`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlAman(nilai)}</t></is></c>`);
        }
      });
      isi.push(`<row r="${r + 1}">${sel.join('')}</row>`);
    });

    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<sheetData>${isi.join('')}</sheetData></worksheet>`;
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${xmlAman(String(namaLembar || 'Kaderisasi').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    const relsWorkbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '</Relationships>';
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';
    const types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>';

    return zipStore([
      { nama: '[Content_Types].xml', data: enc.encode(types) },
      { nama: '_rels/.rels', data: enc.encode(rels) },
      { nama: 'xl/workbook.xml', data: enc.encode(workbook) },
      { nama: 'xl/_rels/workbook.xml.rels', data: enc.encode(relsWorkbook) },
      { nama: 'xl/worksheets/sheet1.xml', data: enc.encode(sheet) }
    ]);
  }

  /* --------------------------------------------------------------- baca ZIP */
  function bacaDirektori(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const mulai = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= mulai; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Berkas XLSX tidak dikenali.');
    const jumlah = dv.getUint16(eocd + 10, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    const peta = new Map();
    let p = cdOffset;
    for (let n = 0; n < jumlah; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const metode = dv.getUint16(p + 10, true);
      const ukuran = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const localOffset = dv.getUint32(p + 42, true);
      const nama = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const lNameLen = dv.getUint16(localOffset + 26, true);
      const lExtraLen = dv.getUint16(localOffset + 28, true);
      const mulaiData = localOffset + 30 + lNameLen + lExtraLen;
      peta.set(nama, { metode, data: bytes.subarray(mulaiData, mulaiData + ukuran) });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return peta;
  }

  async function isiEntri(entri) {
    if (!entri) return null;
    if (entri.metode === 0) return entri.data;
    if (entri.metode !== 8) throw new Error('Metode kompresi XLSX tidak didukung. Simpan sebagai CSV.');
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Peramban ini belum bisa membaca XLSX. Simpan berkas sebagai CSV.');
    }
    const aliran = new Blob([entri.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(aliran).arrayBuffer());
  }

  function dokumenXml(bytes) {
    if (!bytes || !bytes.length) throw new Error('Isi XLSX kosong atau tidak terbaca.');
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Isi XLSX tidak dapat dibaca.');
    return doc;
  }

  async function bacaXlsx(buffer) {
    const bytes = new Uint8Array(buffer);
    const peta = bacaDirektori(bytes);
    const lembar = peta.has('xl/worksheets/sheet1.xml')
      ? 'xl/worksheets/sheet1.xml'
      : [...peta.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
    if (!lembar) throw new Error('XLSX tidak berisi lembar kerja.');

    let sst = [];
    if (peta.has('xl/sharedStrings.xml')) {
      const doc = dokumenXml(await isiEntri(peta.get('xl/sharedStrings.xml')));
      sst = [...doc.getElementsByTagName('si')].map((si) =>
        [...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
    }

    const doc = dokumenXml(await isiEntri(peta.get(lembar)));
    const hasil = [];
    let lebarMaks = 0;
    for (const row of doc.getElementsByTagName('row')) {
      const data = [];
      for (const c of row.getElementsByTagName('c')) {
        const kol = kolomDari(c.getAttribute('r'));
        if (kol < 0 || kol > 80) continue;
        const tipe = c.getAttribute('t');
        let nilai = '';
        const v = c.getElementsByTagName('v')[0];
        if (tipe === 's') {
          nilai = sst[Number(v && v.textContent) || 0] || '';
        } else if (tipe === 'inlineStr') {
          nilai = [...c.getElementsByTagName('t')].map((t) => t.textContent).join('');
        } else if (tipe === 'str' || tipe === 'e' || tipe === 'b') {
          nilai = v ? v.textContent : '';
        } else {
          nilai = v ? v.textContent : '';
        }
        data[kol] = nilai;
      }
      lebarMaks = Math.max(lebarMaks, data.length);
      hasil.push(data);
    }
    const rapi = hasil.slice(0, 20001).map((row) => {
      const isi = [];
      for (let i = 0; i < lebarMaks; i++) isi.push(row[i] == null ? '' : row[i]);
      return isi;
    });
    return rapi;
  }

  /* --------------------------------------------------------------- baca CSV */
  function pisahCsv(teks) {
    const bersih = String(teks || '').replace(/^\uFEFF/, '');
    const barisPertama = bersih.split(/\r?\n/, 1)[0] || '';
    const titikKoma = (barisPertama.match(/;/g) || []).length;
    const koma = (barisPertama.match(/,/g) || []).length;
    const pemisah = titikKoma > koma ? ';' : ',';
    const hasil = [];
    let sel = '';
    let baris = [];
    let dalamKutip = false;

    for (let i = 0; i < bersih.length; i++) {
      const c = bersih[i];
      if (dalamKutip) {
        if (c === '"') {
          if (bersih[i + 1] === '"') { sel += '"'; i++; } else { dalamKutip = false; }
        } else {
          sel += c;
        }
      } else if (c === '"') {
        dalamKutip = true;
      } else if (c === pemisah) {
        baris.push(sel); sel = '';
      } else if (c === '\n') {
        baris.push(sel); sel = '';
        hasil.push(baris); baris = [];
      } else if (c === '\r') {
        // diabaikan; newline menanganinya
      } else {
        sel += c;
      }
    }
    if (sel !== '' || baris.length) { baris.push(sel); hasil.push(baris); }
    return hasil.slice(0, 20001);
  }

  /* --------------------------------------------------------------- unduhan */
  function unduh(blob, nama) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function csvDariBaris(baris) {
    const sel = (nilai) => {
      let t = String(nilai == null ? '' : nilai);
      // Cegah formula injection saat dibuka di Excel.
      if (/^[=+\-@]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const teks = (baris || []).map((row) => (row || []).map(sel).join(',')).join('\r\n');
    return new Blob(['\uFEFF' + teks], { type: 'text/csv;charset=utf-8' });
  }

  async function bacaTabel(file) {
    const nama = String(file.name || '').toLowerCase();
    if (/\.xlsx?$/.test(nama)) {
      return await bacaXlsx(await file.arrayBuffer());
    }
    const teks = await file.text();
    return pisahCsv(teks);
  }

  KD.Berkas = {
    bacaTabel,
    bacaXlsx,
    pisahCsv,
    csvDariBaris,
    xlsxDariBaris,
    unduh,
    kolomKe
  };
})();
