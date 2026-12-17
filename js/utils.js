/**
 * js/utils.js
 * Kumpulan fungsi utilitas umum untuk format ukuran, validasi nama,
 * deteksi tipe dokumen, pencegahan XSS, dan generator file contoh valid.
 */

// Daftar format ekstensi yang diizinkan sesuai ketentuan sistem
export const EKSTENSI_DIIZINKAN = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'mp4', 'webm', 'mov', 'mkv', 'avi'];

export const PEMETAAN_MIME = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
};

/**
 * Menghasilkan ID unik menggunakan crypto.randomUUID bila tersedia.
 * @param {string} awalan
 * @returns {string}
 */
export function buatIdUnik(awalan = 'item') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${awalan}_${crypto.randomUUID()}`;
  }
  const acak = Math.random().toString(36).slice(2, 10);
  return `${awalan}_${Date.now().toString(36)}_${acak}`;
}

/**
 * Memformat ukuran byte menjadi string yang mudah dibaca (B, KB, MB, GB).
 * @param {number} bytes
 * @returns {string}
 */
export function formatUkuran(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const satuan = ['B', 'KB', 'MB', 'GB'];
  const indeks = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), satuan.length - 1);
  const nilai = bytes / Math.pow(1024, indeks);
  const desimal = indeks === 0 ? 0 : nilai >= 100 ? 1 : 2;
  return `${nilai.toFixed(desimal)} ${satuan[indeks]}`;
}

/**
 * Mengonversi byte ke angka MB terformat (contoh: "12.50" atau "0.45").
 * @param {number} bytes
 * @returns {string}
 */
export function keMegabyteTeks(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0';
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return mb.toFixed(1);
  if (mb >= 1) return mb.toFixed(2);
  if (mb >= 0.01) return mb.toFixed(2);
  return mb.toFixed(3);
}

/**
 * Memformat tanggal ISO menjadi format lokal Bahasa Indonesia.
 * @param {string} isoString
 * @returns {string}
 */
export function formatTanggal(isoString) {
  if (!isoString) return '-';
  try {
    const tgl = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(tgl);
  } catch {
    return isoString;
  }
}

/**
 * Memvalidasi nama bucket sesuai aturan ala S3/GCS:
 * huruf kecil, angka, tanda hubung, tidak kosong, tidak diawali/diakhiri tanda hubung.
 * @param {string} nama
 * @returns {{ valid: boolean, pesan?: string, nilaiBersih: string }}
 */
export function validasiNamaBucket(nama) {
  const bersih = (nama || '').trim();
  if (!bersih) {
    return { valid: false, pesan: 'Nama bucket tidak boleh kosong.', nilaiBersih: bersih };
  }
  if (bersih.length < 3 || bersih.length > 63) {
    return {
      valid: false,
      pesan: 'Nama bucket harus terdiri dari 3 hingga 63 karakter.',
      nilaiBersih: bersih,
    };
  }
  if (!/^[a-z0-9-]+$/.test(bersih)) {
    return {
      valid: false,
      pesan: 'Gunakan hanya huruf kecil (a-z), angka (0-9), dan tanda hubung (-).',
      nilaiBersih: bersih,
    };
  }
  if (bersih.startsWith('-') || bersih.endsWith('-')) {
    return {
      valid: false,
      pesan: 'Nama bucket tidak boleh diawali atau diakhiri dengan tanda hubung (-).',
      nilaiBersih: bersih,
    };
  }
  return { valid: true, nilaiBersih: bersih };
}

/**
 * Memvalidasi nama folder atau nama file agar bebas karakter ilegal.
 * @param {string} nama
 * @param {'folder'|'file'} jenis
 * @returns {{ valid: boolean, pesan?: string, nilaiBersih: string }}
 */
export function validasiNamaItem(nama, jenis = 'folder') {
  const bersih = (nama || '').trim();
  const label = jenis === 'folder' ? 'Nama folder' : 'Nama file';

  if (!bersih) {
    return { valid: false, pesan: `${label} tidak boleh kosong.`, nilaiBersih: bersih };
  }
  if (bersih.length > 120) {
    return { valid: false, pesan: `${label} maksimal 120 karakter.`, nilaiBersih: bersih };
  }
  if (bersih === '.' || bersih === '..') {
    return { valid: false, pesan: `${label} tidak valid.`, nilaiBersih: bersih };
  }
  if (/[\\/:*?"<>|]/.test(bersih)) {
    return {
      valid: false,
      pesan: `${label} tidak boleh mengandung karakter \\ / : * ? " < > |`,
      nilaiBersih: bersih,
    };
  }
  return { valid: true, nilaiBersih: bersih };
}

/**
 * Mengekstrak ekstensi file dalam huruf kecil tanpa titik.
 * @param {string} namaFile
 * @returns {string}
 */
export function ambilEkstensi(namaFile) {
  const bagian = (namaFile || '').trim().split('.');
  if (bagian.length < 2) return '';
  return bagian.pop().toLowerCase();
}

/**
 * Memvalidasi apakah format file termasuk yang diizinkan (PDF, DOCX, XLSX, JPG/JPEG).
 * @param {File|{name: string, type?: string}} file
 * @returns {{ valid: boolean, ekstensi: string, mimeType: string, pesan?: string }}
 */
export function validasiFormatFile(file) {
  const ekstensi = ambilEkstensi(file.name);
  if (!EKSTENSI_DIIZINKAN.includes(ekstensi)) {
    return {
      valid: false,
      ekstensi,
      mimeType: file.type || '',
      pesan: `Format ".${ekstensi || 'tidak diketahui'}" pada "${file.name}" tidak didukung. Hanya PDF, DOCX, XLSX, JPG/JPEG, dan video (MP4, WEBM, MOV, MKV, AVI) yang diizinkan.`,
    };
  }

  const mimeType = PEMETAAN_MIME[ekstensi] || file.type || 'application/octet-stream';
  return {
    valid: true,
    ekstensi,
    mimeType,
  };
}

/**
 * Menentukan kategori tipe file untuk pemilihan ikon dan fitur pratinjau.
 * @param {string} ekstensi
 * @returns {'pdf'|'docx'|'xlsx'|'jpg'}
 */
export function kategoriTipeFile(ekstensi) {
  const ext = (ekstensi || '').toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'xlsx') return 'xlsx';
  if (['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) return 'video';
  return 'jpg';
}

/**
 * Membuat fragment DOM dengan highlight kata kunci pencarian secara aman (bebas XSS).
 * Tidak menggunakan innerHTML sama sekali.
 * @param {string} teksAsli
 * @param {string} kataKunci
 * @returns {DocumentFragment}
 */
export function buatFragmenHighlight(teksAsli, kataKunci) {
  const fragment = document.createDocumentFragment();
  const teks = String(teksAsli || '');
  const query = (kataKunci || '').trim();

  if (!query) {
    fragment.appendChild(document.createTextNode(teks));
    return fragment;
  }

  const teksKecil = teks.toLowerCase();
  const queryKecil = query.toLowerCase();
  let posisi = 0;

  while (posisi < teks.length) {
    const indeksTemu = teksKecil.indexOf(queryKecil, posisi);
    if (indeksTemu === -1) {
      fragment.appendChild(document.createTextNode(teks.slice(posisi)));
      break;
    }

    if (indeksTemu > posisi) {
      fragment.appendChild(document.createTextNode(teks.slice(posisi, indeksTemu)));
    }

    const mark = document.createElement('mark');
    mark.className = 'search-highlight';
    mark.textContent = teks.slice(indeksTemu, indeksTemu + query.length);
    fragment.appendChild(mark);

    posisi = indeksTemu + query.length;
  }

  return fragment;
}

/* ============================================================================
 * GENERATOR FILE CONTOH VALID (PDF, JPG, DOCX, XLSX)
 * Menghasilkan file biner asli yang bisa dipratinjau di browser maupun dibuka
 * di aplikasi perkantoran.
 * ============================================================================ */

/**
 * Menghasilkan Blob PDF 1.4 yang valid dan dapat langsung dirender di browser.
 * @param {string} judul
 * @param {string[]} barisIsi
 * @returns {Blob}
 */
export function buatBlobPdfValid(judul, barisIsi = []) {
  const bersihkanTeksPdf = (str) =>
    String(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  let perintahTeks = `BT\n/F1 16 Tf\n56 760 Td\n(${bersihkanTeksPdf(judul)}) Tj\n`;
  perintahTeks += `/F1 10 Tf\n0 -24 Td\n(Universitas Pamulang - Program Studi Sistem Informasi) Tj\n`;
  perintahTeks += `0 -16 Td\n(Simulasi Bucket Storage - UAS Cloud Computing) Tj\n`;
  perintahTeks += `/F1 11 Tf\n0 -28 Td\n`;

  barisIsi.forEach((baris) => {
    perintahTeks += `(${bersihkanTeksPdf(baris)}) Tj\n0 -18 Td\n`;
  });
  perintahTeks += 'ET';

  const objek = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${perintahTeks.length} >>\nstream\n${perintahTeks}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objek) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const startXref = pdf.length;
  pdf += `xref\n0 ${objek.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objek.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objek.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

/**
 * Menghasilkan gambar JPG valid menggunakan HTML5 Canvas bertema pastel akademik.
 * @param {string} judul
 * @param {string} subjudul
 * @param {string} warnaAksen
 * @returns {Promise<Blob>}
 */
export function buatBlobJpgValid(judul, subjudul, warnaAksen = '#E8A0B4') {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      resolve(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }));
      return;
    }

    // Latar belakang gradien pink pastel kalem
    const grad = ctx.createLinearGradient(0, 0, 800, 500);
    grad.addColorStop(0, '#FFF5F7');
    grad.addColorStop(1, '#FDE8EE');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 500);

    // Kartu utama di tengah
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#F5D5DE';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(60, 60, 680, 380, 24);
    ctx.fill();
    ctx.stroke();

    // Pita aksen atas kartu
    ctx.fillStyle = warnaAksen;
    ctx.beginPath();
    ctx.roundRect(60, 60, 680, 18, [24, 24, 0, 0]);
    ctx.fill();

    // Ilustrasi ikon cloud sederhana
    ctx.fillStyle = '#FDE8EE';
    ctx.beginPath();
    ctx.arc(145, 165, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = warnaAksen;
    ctx.beginPath();
    ctx.arc(135, 170, 18, 0, Math.PI * 2);
    ctx.arc(155, 162, 22, 0, Math.PI * 2);
    ctx.arc(165, 174, 14, 0, Math.PI * 2);
    ctx.fill();

    // Teks judul & subjudul
    ctx.fillStyle = '#5A4A52';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(judul.slice(0, 40), 215, 160);

    ctx.fillStyle = '#9A8890';
    ctx.font = '18px sans-serif';
    ctx.fillText(subjudul.slice(0, 55), 215, 195);

    // Garis pemisah dan informasi institusi
    ctx.strokeStyle = '#F5D5DE';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(100, 245);
    ctx.lineTo(700, 245);
    ctx.stroke();

    ctx.fillStyle = '#5A4A52';
    ctx.font = '16px sans-serif';
    ctx.fillText('Universitas Pamulang · Program Studi Sistem Informasi', 100, 295);
    ctx.fillText('Arsip Digital Cloud Computing · Bucket Storage', 100, 328);

    ctx.fillStyle = '#9A8890';
    ctx.font = '14px monospace';
    ctx.fillText(`Dibuat otomatis sebagai berkas contoh valid (${new Date().toLocaleDateString('id-ID')})`, 100, 390);

    canvas.toBlob(
      (blob) => {
        resolve(blob || new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92
    );
  });
}

// Tabel CRC32 untuk membentuk berkas ZIP (DOCX / XLSX) standar tanpa kompresi
const TABEL_CRC32 = (() => {
  const tabel = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabel[i] = c >>> 0;
  }
  return tabel;
})();

function hitungCrc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = TABEL_CRC32[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Menyusun arsip ZIP murni di JavaScript (Store mode) untuk membuat file DOCX dan XLSX asli.
 * @param {Array<{nama: string, isi: string}>} entriList
 * @returns {Uint8Array}
 */
function buatArsipZip(entriList) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entri of entriList) {
    const namaBytes = encoder.encode(entri.nama);
    const dataBytes = encoder.encode(entri.isi);
    const crc = hitungCrc32(dataBytes);

    // Local File Header (30 byte + nama)
    const local = new Uint8Array(30 + namaBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Store (tanpa kompresi)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, namaBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(namaBytes, 30);
    local.set(dataBytes, 30 + namaBytes.length);
    localParts.push(local);

    // Central Directory Header (46 byte + nama)
    const central = new Uint8Array(46 + namaBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, namaBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(namaBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entriList.length, true);
  ev.setUint16(10, entriList.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const hasil = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    hasil.set(p, pos);
    pos += p.length;
  }
  for (const c of centralParts) {
    hasil.set(c, pos);
    pos += c.length;
  }
  hasil.set(eocd, pos);
  return hasil;
}

function escapeXml(teks) {
  return String(teks)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Menghasilkan file DOCX (OpenXML) valid yang dapat dibuka di Microsoft Word / LibreOffice.
 * @param {string} judul
 * @param {string[]} paragrafList
 * @returns {Blob}
 */
export function buatBlobDocxValid(judul, paragrafList = []) {
  const semuaParagraf = [judul, ...paragrafList]
    .map((p) => `<w:p><w:r><w:t>${escapeXml(p)}</w:t></w:r></w:p>`)
    .join('');

  const zipBytes = buatArsipZip([
    {
      nama: '[Content_Types].xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    },
    {
      nama: '_rels/.rels',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    },
    {
      nama: 'word/document.xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:body>${semuaParagraf}<w:sectPr/></w:body></w:document>`,
    },
  ]);

  return new Blob([zipBytes], {
    type: PEMETAAN_MIME.docx,
  });
}

/**
 * Menghasilkan file XLSX (OpenXML) valid yang dapat dibuka di Excel / Google Sheets.
 * @param {string[][]} barisData
 * @returns {Blob}
 */
export function buatBlobXlsxValid(barisData = []) {
  const rowsXml = barisData
    .map((baris, idxBaris) => {
      const r = idxBaris + 1;
      const cellsXml = baris
        .map((sel, idxKolom) => {
          const colLetter = String.fromCharCode(65 + idxKolom);
          const ref = `${colLetter}${r}`;
          if (typeof sel === 'number') {
            return `<c r="${ref}"><v>${sel}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(sel)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r}">${cellsXml}</row>`;
    })
    .join('');

  const zipBytes = buatArsipZip([
    {
      nama: '[Content_Types].xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    },
    {
      nama: '_rels/.rels',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      nama: 'xl/workbook.xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="DataAkademik" sheetId="1" r:id="rId1"/></sheets></workbook>',
    },
    {
      nama: 'xl/_rels/workbook.xml.rels',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
    },
    {
      nama: 'xl/worksheets/sheet1.xml',
      isi:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<sheetData>${rowsXml}</sheetData></worksheet>`,
    },
  ]);

  return new Blob([zipBytes], {
    type: PEMETAAN_MIME.xlsx,
  });
}
