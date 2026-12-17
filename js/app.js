/**
 * js/app.js
 * Pengendali antarmuka pengguna (UI) untuk aplikasi Bucket Storage.
 * Menghubungkan interaksi DOM dengan lapisan storage-service.js (IndexedDB),
 * menjaga keamanan XSS (selalu memakai textContent / DOM API), serta menangani
 * navigasi breadcrumb, unggah drag-and-drop, pratinjau PDF/JPG, dan pencarian real-time.
 */

import {
  KUOTA_BUCKET_MB,
  MAKS_UKURAN_FILE_MB,
  inisialisasiStorage,
  ambilSemuaBucket,
  ambilRingkasanGlobal,
  buatBucket,
  hapusBucket,
  ambilIsiFolder,
  buatFolder,
  gantiNamaFolder,
  hitungDampakHapusFolder,
  hapusFolderRekursif,
  unggahFile,
  ambilDetailFile,
  gantiNamaFile,
  hapusFile,
  cariItem,
  muatDataContoh,
  resetSemuaData,
} from './storage-service.js';

import {
  formatUkuran,
  keMegabyteTeks,
  formatTanggal,
  kategoriTipeFile,
  buatFragmenHighlight,
} from './utils.js';

// State aplikasi terpusat
const state = {
  buckets: [],
  bucketAktifId: null,
  folderAktifId: null,
  breadcrumbs: [],
  folders: [],
  files: [],
  bucketAktifDetail: null,
  kataKunciCari: '',
  cariSemuaBucket: false,
  hasilCari: { folders: [], files: [] },
  sedangMengunggah: false,
  urlPratinjauAktif: null,
  filePratinjauAktif: null,
};

// Referensi elemen DOM
const el = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  btnBukaSidebar: document.getElementById('btn-buka-sidebar'),
  btnTutupSidebar: document.getElementById('btn-tutup-sidebar'),
  btnBuatBucket: document.getElementById('btn-buat-bucket'),
  daftarBucket: document.getElementById('daftar-bucket'),
  kuotaPersenTeks: document.getElementById('kuota-persen-teks'),
  kuotaProgressbar: document.getElementById('kuota-progressbar'),
  kuotaBucketBar: document.getElementById('kuota-bucket-bar'),
  kuotaBucketTeks: document.getElementById('kuota-bucket-teks'),
  totalGlobalTeks: document.getElementById('total-global-teks'),
  btnMuatContoh: document.getElementById('btn-muat-contoh'),
  btnResetData: document.getElementById('btn-reset-data'),

  judulBucketAktif: document.getElementById('judul-bucket-aktif'),
  deskripsiBucketAktif: document.getElementById('deskripsi-bucket-aktif'),
  btnFolderBaru: document.getElementById('btn-folder-baru'),
  btnUnggahFile: document.getElementById('btn-unggah-file'),
  btnHapusBucket: document.getElementById('btn-hapus-bucket'),

  inputCari: document.getElementById('input-cari'),
  btnHapusCari: document.getElementById('btn-hapus-cari'),
  toggleSemuaBucket: document.getElementById('toggle-semua-bucket'),

  breadcrumbBar: document.getElementById('breadcrumb-bar'),
  btnKembali: document.getElementById('btn-kembali'),
  breadcrumbList: document.getElementById('breadcrumb-list'),

  dropZone: document.getElementById('drop-zone'),
  dropZoneLabel: document.getElementById('drop-zone-label'),
  inputFileUpload: document.getElementById('input-file-upload'),
  btnPilihFileZone: document.getElementById('btn-pilih-file-zone'),
  uploadProgressWrap: document.getElementById('upload-progress-wrap'),
  uploadProgressLabel: document.getElementById('upload-progress-label'),
  uploadProgressPercent: document.getElementById('upload-progress-percent'),
  uploadProgressBar: document.getElementById('upload-progress-bar'),

  searchBanner: document.getElementById('search-banner'),
  searchSummaryText: document.getElementById('search-summary-text'),
  tableContainer: document.getElementById('table-container'),
  daftarItem: document.getElementById('daftar-item'),
  emptyState: document.getElementById('empty-state'),
  emptyStateMessage: document.getElementById('empty-state-message'),
  emptyStateActions: document.getElementById('empty-state-actions'),

  modalInput: document.getElementById('modal-input'),
  modalInputJudul: document.getElementById('modal-input-judul'),
  formModalInput: document.getElementById('form-modal-input'),
  modalInputLabel: document.getElementById('modal-input-label'),
  modalInputField: document.getElementById('modal-input-field'),
  modalInputHint: document.getElementById('modal-input-hint'),
  modalDescGroup: document.getElementById('modal-desc-group'),
  modalDescField: document.getElementById('modal-desc-field'),
  modalInputError: document.getElementById('modal-input-error'),
  modalInputSubmit: document.getElementById('modal-input-submit'),

  modalKonfirmasi: document.getElementById('modal-konfirmasi'),
  modalKonfirmasiJudul: document.getElementById('modal-konfirmasi-judul'),
  modalKonfirmasiPesan: document.getElementById('modal-konfirmasi-pesan'),
  modalKonfirmasiAksi: document.getElementById('modal-konfirmasi-aksi'),

  modalPratinjau: document.getElementById('modal-pratinjau'),
  modalPratinjauJudul: document.getElementById('modal-pratinjau-judul'),
  modalPratinjauMeta: document.getElementById('modal-pratinjau-meta'),
  modalPratinjauKonten: document.getElementById('modal-pratinjau-konten'),
  btnUnduhDariPratinjau: document.getElementById('btn-unduh-dari-pratinjau'),

  toastContainer: document.getElementById('toast-container'),
};

let aksiModalInput = null;
let aksiModalKonfirmasi = null;
let timerCari = null;

/* ============================================================================
 * UTILITAS SVG & NOTIFIKASI TOAST
 * ============================================================================ */

/**
 * Membuat elemen SVG statis secara aman (hanya untuk ikon UI internal).
 */
function buatSvgIkon(jenis) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const tambahPath = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    svg.appendChild(node);
  };

  if (jenis === 'bucket') {
    svg.setAttribute('width', '17');
    svg.setAttribute('height', '17');
    tambahPath('ellipse', { cx: '12', cy: '5', rx: '9', ry: '3' });
    tambahPath('path', { d: 'M3 5v14a9 3 0 0 0 18 0V5' });
    tambahPath('path', { d: 'M3 12a9 3 0 0 0 18 0' });
  } else if (jenis === 'folder') {
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('path', {
      d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
    });
  } else if (jenis === 'jpg') {
    // JPG: gambar (bingkai, matahari, dan gunung)
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('rect', { width: '18', height: '18', x: '3', y: '3', rx: '2', ry: '2' });
    tambahPath('circle', { cx: '9', cy: '9', r: '2' });
    tambahPath('path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' });
  } else if (jenis === 'xlsx') {
    // XLSX: tabel / grid
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('rect', { width: '18', height: '18', x: '3', y: '3', rx: '2', ry: '2' });
    tambahPath('path', { d: 'M3 9h18' });
    tambahPath('path', { d: 'M3 15h18' });
    tambahPath('path', { d: 'M9 3v18' });
  } else if (jenis === 'pdf') {
    // PDF: dokumen dengan huruf P
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' });
    tambahPath('path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' });
    tambahPath('path', { d: 'M9 18v-6h2a1.8 1.8 0 0 1 0 3.6H9' });
  } else if (jenis === 'docx') {
    // DOCX: dokumen dengan garis teks
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' });
    tambahPath('path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' });
    tambahPath('path', { d: 'M8 12h8' });
    tambahPath('path', { d: 'M8 15.5h8' });
    tambahPath('path', { d: 'M8 19h5' });
  } else if (jenis === 'video') {
    // VIDEO: layar dengan tombol play
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    tambahPath('rect', { width: '20', height: '14', x: '2', y: '5', rx: '3', ry: '3' });
    tambahPath('polygon', { points: '10 9.5 15 12 10 14.5' });
  } else if (jenis === 'preview') {
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    tambahPath('path', { d: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z' });
    tambahPath('circle', { cx: '12', cy: '12', r: '3' });
  } else if (jenis === 'download') {
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    tambahPath('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' });
    tambahPath('polyline', { points: '7 10 12 15 17 10' });
    tambahPath('line', { x1: '12', x2: '12', y1: '15', y2: '3' });
  } else if (jenis === 'rename') {
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    tambahPath('path', { d: 'M12 20h9' });
    tambahPath('path', { d: 'M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z' });
  } else if (jenis === 'delete') {
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    tambahPath('path', { d: 'M3 6h18' });
    tambahPath('path', { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' });
    tambahPath('path', { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' });
  } else if (jenis === 'close') {
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    tambahPath('path', { d: 'M18 6 6 18' });
    tambahPath('path', { d: 'm6 6 12 12' });
  }

  return svg;
}

/**
 * Membuat chip kecil berisi label format file (PDF, DOCX, XLSX, JPG).
 * Dipakai di daftar file, hasil pencarian, dan modal pratinjau.
 * @param {'pdf'|'docx'|'xlsx'|'jpg'|'video'} kategori
 * @param {string} [ekstensi] dipakai sebagai label untuk video (MP4, WEBM, dst.)
 * @returns {HTMLSpanElement}
 */
function buatChipFormat(kategori, ekstensi = '') {
  const chip = document.createElement('span');
  chip.className = `file-chip file-${kategori}`;
  chip.textContent = (kategori === 'video' && ekstensi ? ekstensi : kategori).toUpperCase();
  return chip;
}

/** Format video yang bisa diputar langsung oleh browser (untuk pratinjau). */
const EKSTENSI_VIDEO_BISA_DIPUTAR = ['mp4', 'webm', 'mov'];

/**
 * Menampilkan notifikasi toast di pojok kanan bawah.
 * @param {string} pesan
 * @param {'success'|'error'|'info'} tipe
 */
function tampilkanToast(pesan, tipe = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast is-${tipe}`;
  toast.setAttribute('role', tipe === 'error' ? 'alert' : 'status');

  const spanPesan = document.createElement('span');
  spanPesan.textContent = pesan;

  const btnTutup = document.createElement('button');
  btnTutup.type = 'button';
  btnTutup.className = 'toast-close';
  btnTutup.setAttribute('aria-label', 'Tutup notifikasi');
  btnTutup.appendChild(buatSvgIkon('close'));
  btnTutup.addEventListener('click', () => toast.remove());

  toast.appendChild(spanPesan);
  toast.appendChild(btnTutup);
  el.toastContainer.appendChild(toast);

  window.setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 4200);
}

/* ============================================================================
 * PENGELOLA SIDEBAR MOBILE & MODAL
 * ============================================================================ */

function bukaSidebarMobile() {
  el.sidebar.classList.add('is-open');
  el.sidebarBackdrop.hidden = false;
}

function tutupSidebarMobile() {
  el.sidebar.classList.remove('is-open');
  el.sidebarBackdrop.hidden = true;
}

function tutupModal(idModal) {
  const modal = document.getElementById(idModal);
  if (!modal) return;
  modal.hidden = true;

  if (idModal === 'modal-pratinjau') {
    bersihkanPratinjau();
  }
}

function bersihkanPratinjau() {
  el.modalPratinjauKonten.replaceChildren();
  if (state.urlPratinjauAktif) {
    URL.revokeObjectURL(state.urlPratinjauAktif);
    state.urlPratinjauAktif = null;
  }
  state.filePratinjauAktif = null;
}

function bukaModalInput({
  judul,
  label,
  nilaiAwal = '',
  placeholder = '',
  petunjuk = '',
  teksTombol = 'Simpan',
  tampilkanDeskripsi = false,
  onSubmit,
}) {
  el.modalInputJudul.textContent = judul;
  el.modalInputLabel.textContent = label;
  el.modalInputField.value = nilaiAwal;
  el.modalInputField.placeholder = placeholder;
  el.modalInputHint.textContent = petunjuk;
  el.modalInputHint.hidden = !petunjuk;
  el.modalDescGroup.hidden = !tampilkanDeskripsi;
  el.modalDescField.value = '';
  el.modalInputError.hidden = true;
  el.modalInputError.textContent = '';
  el.modalInputSubmit.textContent = teksTombol;

  aksiModalInput = onSubmit;
  el.modalInput.hidden = false;
  window.setTimeout(() => {
    el.modalInputField.focus();
    el.modalInputField.select();
  }, 20);
}

function bukaModalKonfirmasi({ judul, pesan, teksAksi = 'Ya, Hapus', onConfirm }) {
  el.modalKonfirmasiJudul.textContent = judul;
  el.modalKonfirmasiPesan.textContent = pesan;
  el.modalKonfirmasiAksi.textContent = teksAksi;
  aksiModalKonfirmasi = onConfirm;
  el.modalKonfirmasi.hidden = false;
  window.setTimeout(() => el.modalKonfirmasiAksi.focus(), 20);
}

/* ============================================================================
 * SINKRONISASI DATA & RENDER ANTARMUKA
 * ============================================================================ */

async function muatUlangSemua({ pertahankanFolder = true } = {}) {
  state.buckets = await ambilSemuaBucket();
  const ringkasan = await ambilRingkasanGlobal();

  // Pilih bucket aktif yang valid
  if (state.buckets.length === 0) {
    state.bucketAktifId = null;
    state.folderAktifId = null;
  } else if (!state.bucketAktifId || !state.buckets.some((b) => b.id === state.bucketAktifId)) {
    state.bucketAktifId = state.buckets[0].id;
    state.folderAktifId = null;
  } else if (!pertahankanFolder) {
    state.folderAktifId = null;
  }

  renderSidebar(ringkasan);

  if (state.kataKunciCari.trim()) {
    await jalankanPencarian();
  } else {
    await muatIsiFolderAktif();
  }
}

async function muatIsiFolderAktif() {
  if (!state.bucketAktifId) {
    state.bucketAktifDetail = null;
    state.breadcrumbs = [];
    state.folders = [];
    state.files = [];
    renderAreaUtama();
    return;
  }

  try {
    const data = await ambilIsiFolder(state.bucketAktifId, state.folderAktifId);
    state.bucketAktifDetail = data.bucket;
    state.breadcrumbs = data.breadcrumbs;
    state.folders = data.folders;
    state.files = data.files;
  } catch (err) {
    // Jika folder tidak lagi ada (misal terhapus), kembali ke root bucket
    state.folderAktifId = null;
    const data = await ambilIsiFolder(state.bucketAktifId, null);
    state.bucketAktifDetail = data.bucket;
    state.breadcrumbs = data.breadcrumbs;
    state.folders = data.folders;
    state.files = data.files;
  }

  renderKuotaBucketAktif();
  renderAreaUtama();
}

function renderSidebar(ringkasan) {
  el.daftarBucket.replaceChildren();

  if (state.buckets.length === 0) {
    const kosong = document.createElement('li');
    kosong.className = 'quota-caption';
    kosong.style.padding = '8px 6px';
    kosong.textContent = 'Belum ada bucket.';
    el.daftarBucket.appendChild(kosong);
  } else {
    state.buckets.forEach((bucket) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bucket-item-btn${bucket.id === state.bucketAktifId ? ' is-active' : ''}`;
      btn.setAttribute('aria-current', bucket.id === state.bucketAktifId ? 'true' : 'false');

      const kiri = document.createElement('span');
      kiri.className = 'bucket-item-left';

      const ikon = document.createElement('span');
      ikon.className = 'bucket-item-icon';
      ikon.appendChild(buatSvgIkon('bucket'));

      const nama = document.createElement('span');
      nama.className = 'bucket-item-name';
      nama.textContent = bucket.nama;

      kiri.appendChild(ikon);
      kiri.appendChild(nama);

      const jumlah = document.createElement('span');
      jumlah.className = 'bucket-item-count tabular-nums';
      jumlah.textContent = `${bucket.jumlahFile} file`;

      btn.appendChild(kiri);
      btn.appendChild(jumlah);

      btn.addEventListener('click', async () => {
        state.bucketAktifId = bucket.id;
        state.folderAktifId = null;
        if (state.kataKunciCari.trim()) {
          state.kataKunciCari = '';
          el.inputCari.value = '';
          el.btnHapusCari.hidden = true;
        }
        tutupSidebarMobile();
        await muatUlangSemua({ pertahankanFolder: false });
      });

      li.appendChild(btn);
      el.daftarBucket.appendChild(li);
    });
  }

  // Ringkasan pemakaian seluruh bucket di bawah sidebar
  const totalTerpakaiMB = keMegabyteTeks(ringkasan.totalTerpakaiBytes);
  el.totalGlobalTeks.textContent = `Total terpakai: ${totalTerpakaiMB} MB dari ${ringkasan.jumlahBucket} bucket`;

  renderKuotaBucketAktif();
}

function renderKuotaBucketAktif() {
  const bucket = state.buckets.find((b) => b.id === state.bucketAktifId) || state.bucketAktifDetail;

  if (!bucket) {
    el.kuotaPersenTeks.textContent = '0%';
    el.kuotaProgressbar.setAttribute('aria-valuenow', '0');
    el.kuotaBucketBar.style.width = '0%';
    el.kuotaBucketBar.className = 'quota-fill';
    el.kuotaBucketTeks.textContent = `Total terpakai: 0 MB dari ${KUOTA_BUCKET_MB} MB`;
    return;
  }

  const persen = Math.min(100, Math.round((bucket.ukuranTerpakaiBytes / bucket.kuotaBytes) * 100));
  const terpakaiMB = keMegabyteTeks(bucket.ukuranTerpakaiBytes);

  el.kuotaPersenTeks.textContent = `${persen}%`;
  el.kuotaProgressbar.setAttribute('aria-valuenow', String(persen));
  el.kuotaBucketBar.style.width = `${Math.max(persen > 0 ? 3 : 0, persen)}%`;

  el.kuotaBucketBar.className = 'quota-fill';
  if (persen >= 90) {
    el.kuotaBucketBar.classList.add('is-danger');
  } else if (persen >= 75) {
    el.kuotaBucketBar.classList.add('is-warning');
  }

  el.kuotaBucketTeks.textContent = `Total terpakai: ${terpakaiMB} MB dari ${KUOTA_BUCKET_MB} MB`;
}

function renderAreaUtama() {
  const sedangMencari = Boolean(state.kataKunciCari.trim());
  const adaBucket = Boolean(state.bucketAktifDetail);

  // Header & status tombol
  if (!adaBucket) {
    el.judulBucketAktif.textContent = 'Belum ada bucket';
    el.deskripsiBucketAktif.textContent = 'Buat bucket baru untuk mulai menyimpan dokumen akademik.';
    el.btnFolderBaru.disabled = true;
    el.btnUnggahFile.disabled = true;
    el.btnHapusBucket.disabled = true;
    el.dropZone.hidden = true;
    el.breadcrumbBar.hidden = true;
  } else {
    el.judulBucketAktif.textContent = state.bucketAktifDetail.nama;
    el.deskripsiBucketAktif.textContent = state.bucketAktifDetail.deskripsi || '';
    el.btnFolderBaru.disabled = sedangMencari;
    el.btnUnggahFile.disabled = false;
    el.btnHapusBucket.disabled = false;
    el.dropZone.hidden = false;
    el.breadcrumbBar.hidden = sedangMencari;
  }

  // Perbarui label zona drag & drop sesuai bucket/folder aktif
  if (adaBucket) {
    const bagianPath = [state.bucketAktifDetail.nama, ...state.breadcrumbs.map((b) => b.nama)];
    el.dropZoneLabel.textContent = `Seret file ke sini untuk mengunggah ke ${bagianPath.join('/')}/`;
  }

  renderBreadcrumb();

  if (sedangMencari) {
    renderHasilPencarian();
  } else {
    el.searchBanner.hidden = true;
    renderDaftarFolderDanFile(state.folders, state.files, false);
  }
}

function renderBreadcrumb() {
  el.breadcrumbList.replaceChildren();
  if (!state.bucketAktifDetail) {
    el.btnKembali.hidden = true;
    return;
  }

  el.btnKembali.hidden = state.breadcrumbs.length === 0;

  // Root bucket
  const liRoot = document.createElement('li');
  liRoot.className = 'breadcrumb-item';
  if (state.breadcrumbs.length === 0) {
    const span = document.createElement('span');
    span.className = 'breadcrumb-current';
    span.textContent = state.bucketAktifDetail.nama;
    liRoot.appendChild(span);
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breadcrumb-btn';
    btn.textContent = state.bucketAktifDetail.nama;
    btn.addEventListener('click', () => bukaFolder(null));
    liRoot.appendChild(btn);
  }
  el.breadcrumbList.appendChild(liRoot);

  // Setiap level subfolder
  state.breadcrumbs.forEach((crumb, idx) => {
    const li = document.createElement('li');
    li.className = 'breadcrumb-item';

    const sep = document.createElement('span');
    sep.className = 'breadcrumb-sep';
    sep.textContent = '/';
    sep.setAttribute('aria-hidden', 'true');
    li.appendChild(sep);

    const terakhir = idx === state.breadcrumbs.length - 1;
    if (terakhir) {
      const span = document.createElement('span');
      span.className = 'breadcrumb-current';
      span.textContent = crumb.nama;
      li.appendChild(span);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'breadcrumb-btn';
      btn.textContent = crumb.nama;
      btn.addEventListener('click', () => bukaFolder(crumb.id));
      li.appendChild(btn);
    }

    el.breadcrumbList.appendChild(li);
  });
}

function renderHasilPencarian() {
  const { folders, files } = state.hasilCari;
  const total = folders.length + files.length;
  const cakupan = state.cariSemuaBucket
    ? 'semua bucket'
    : `bucket "${state.bucketAktifDetail?.nama || ''}"`;

  el.searchBanner.hidden = false;
  el.searchSummaryText.textContent = `Ditemukan ${total} hasil untuk "${state.kataKunciCari.trim()}" di ${cakupan}.`;

  renderDaftarFolderDanFile(folders, files, true);
}

/**
 * Merender daftar folder dan file dengan DOM API (aman dari XSS).
 * @param {Array} folders
 * @param {Array} files
 * @param {boolean} modePencarian
 */
function renderDaftarFolderDanFile(folders, files, modePencarian) {
  el.daftarItem.replaceChildren();

  if (!state.bucketAktifDetail && !modePencarian) {
    el.tableContainer.hidden = true;
    el.emptyState.hidden = false;
    el.emptyStateMessage.textContent = 'Belum ada bucket penyimpanan. Buat bucket baru untuk memulai.';
    el.emptyStateActions.replaceChildren();
    const btnBuat = document.createElement('button');
    btnBuat.type = 'button';
    btnBuat.className = 'btn btn-primary btn-sm';
    btnBuat.textContent = 'Buat bucket';
    btnBuat.addEventListener('click', tanganiKlikBuatBucket);
    el.emptyStateActions.appendChild(btnBuat);
    return;
  }

  const totalItem = folders.length + files.length;
  if (totalItem === 0) {
    el.tableContainer.hidden = true;
    el.emptyState.hidden = false;
    el.emptyStateActions.replaceChildren();

    if (modePencarian) {
      el.emptyStateMessage.textContent = `Tidak ada hasil untuk '${state.kataKunciCari.trim()}'`;
      const btnResetCari = document.createElement('button');
      btnResetCari.type = 'button';
      btnResetCari.className = 'btn btn-secondary btn-sm';
      btnResetCari.textContent = 'Hapus pencarian';
      btnResetCari.addEventListener('click', hapusPencarian);
      el.emptyStateActions.appendChild(btnResetCari);
    } else {
      el.emptyStateMessage.textContent = 'Folder ini kosong. Unggah file atau buat folder baru.';
    }
    return;
  }

  el.tableContainer.hidden = false;
  el.emptyState.hidden = true;

  // 1. Render baris folder terlebih dahulu
  folders.forEach((folder) => {
    const li = document.createElement('li');
    li.className = 'item-row is-folder';

    // Kolom Nama + Ikon
    const colNama = document.createElement('div');
    colNama.className = 'col-nama';

    const ikonBox = document.createElement('div');
    ikonBox.className = 'item-icon icon-folder';
    ikonBox.appendChild(buatSvgIkon('folder'));

    const blokNama = document.createElement('div');
    blokNama.className = 'item-name-block';

    const teksNama = document.createElement('span');
    teksNama.className = 'item-name';
    if (modePencarian) {
      teksNama.appendChild(buatFragmenHighlight(folder.nama, state.kataKunciCari));
    } else {
      teksNama.textContent = folder.nama;
    }
    blokNama.appendChild(teksNama);

    if (modePencarian && folder.pathLokasi) {
      const teksPath = document.createElement('span');
      teksPath.className = 'item-path';
      teksPath.textContent = `Lokasi: ${folder.pathLokasi}`;
      blokNama.appendChild(teksPath);
    }

    colNama.appendChild(ikonBox);
    colNama.appendChild(blokNama);

    // Kolom Ukuran / Jumlah item
    const colUkuran = document.createElement('div');
    colUkuran.className = 'col-ukuran tabular-nums';
    colUkuran.textContent =
      typeof folder.jumlahItem === 'number' ? `${folder.jumlahItem} item` : 'Folder';

    // Kolom Tanggal
    const colTanggal = document.createElement('div');
    colTanggal.className = 'col-tanggal tabular-nums';
    colTanggal.textContent = formatTanggal(folder.dibuatPada);

    // Kolom Aksi
    const colAksi = document.createElement('div');
    colAksi.className = 'col-aksi';

    const btnRename = buatTombolAksiBaris('rename', `Ganti nama folder ${folder.nama}`, () =>
      tanganiGantiNamaFolder(folder)
    );
    const btnHapus = buatTombolAksiBaris(
      'delete',
      `Hapus folder ${folder.nama}`,
      () => tanganiHapusFolder(folder),
      true
    );

    colAksi.appendChild(btnRename);
    colAksi.appendChild(btnHapus);

    li.appendChild(colNama);
    li.appendChild(colUkuran);
    li.appendChild(colTanggal);
    li.appendChild(colAksi);

    // Klik baris folder untuk masuk ke dalam folder (kecuali saat menekan tombol aksi)
    li.addEventListener('click', async (e) => {
      if (e.target.closest('button')) return;
      if (modePencarian) {
        state.bucketAktifId = folder.bucketId;
        state.kataKunciCari = '';
        el.inputCari.value = '';
        el.btnHapusCari.hidden = true;
      }
      await bukaFolder(folder.id);
    });

    el.daftarItem.appendChild(li);
  });

  // 2. Render baris file
  files.forEach((file) => {
    const li = document.createElement('li');
    li.className = 'item-row';

    const kategori = kategoriTipeFile(file.ekstensi);

    const colNama = document.createElement('div');
    colNama.className = 'col-nama';

    // Ikon berwarna sesuai format file (PDF / DOCX / XLSX / JPG)
    const ikonBox = document.createElement('div');
    ikonBox.className = `item-icon icon-${kategori} file-${kategori}`;
    ikonBox.appendChild(buatSvgIkon(kategori));

    const blokNama = document.createElement('div');
    blokNama.className = 'item-name-block';

    const teksNama = document.createElement('span');
    teksNama.className = 'item-name';
    if (modePencarian) {
      teksNama.appendChild(buatFragmenHighlight(file.nama, state.kataKunciCari));
    } else {
      teksNama.textContent = file.nama;
    }

    // Nama file + chip label format di sebelahnya
    const barisNama = document.createElement('div');
    barisNama.className = 'item-name-row';
    barisNama.appendChild(teksNama);
    barisNama.appendChild(buatChipFormat(kategori, file.ekstensi));
    blokNama.appendChild(barisNama);

    if (modePencarian && file.pathLokasi) {
      const teksPath = document.createElement('span');
      teksPath.className = 'item-path';
      teksPath.textContent = `Lokasi: ${file.pathLokasi}`;
      blokNama.appendChild(teksPath);
    }

    colNama.appendChild(ikonBox);
    colNama.appendChild(blokNama);

    const colUkuran = document.createElement('div');
    colUkuran.className = 'col-ukuran tabular-nums';
    colUkuran.textContent = formatUkuran(file.ukuran);

    const colTanggal = document.createElement('div');
    colTanggal.className = 'col-tanggal tabular-nums';
    colTanggal.textContent = formatTanggal(file.diunggahPada);

    const colAksi = document.createElement('div');
    colAksi.className = 'col-aksi';

    // Pratinjau untuk JPG/JPEG, PDF, dan video yang didukung browser
    const bisaPratinjau =
      kategori === 'jpg' ||
      kategori === 'pdf' ||
      (kategori === 'video' && EKSTENSI_VIDEO_BISA_DIPUTAR.includes(file.ekstensi));
    if (bisaPratinjau) {
      const btnPratinjau = buatTombolAksiBaris('preview', `Pratinjau ${file.nama}`, () =>
        tanganiPratinjauFile(file.id)
      );
      colAksi.appendChild(btnPratinjau);
    }

    const btnUnduh = buatTombolAksiBaris('download', `Unduh ${file.nama}`, () =>
      tanganiUnduhFile(file.id)
    );
    const btnRename = buatTombolAksiBaris('rename', `Ganti nama ${file.nama}`, () =>
      tanganiGantiNamaFile(file)
    );
    const btnHapus = buatTombolAksiBaris(
      'delete',
      `Hapus ${file.nama}`,
      () => tanganiHapusFile(file),
      true
    );

    colAksi.appendChild(btnUnduh);
    colAksi.appendChild(btnRename);
    colAksi.appendChild(btnHapus);

    li.appendChild(colNama);
    li.appendChild(colUkuran);
    li.appendChild(colTanggal);
    li.appendChild(colAksi);

    el.daftarItem.appendChild(li);
  });
}

function buatTombolAksiBaris(ikon, labelAria, onClick, isDanger = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `row-action-btn${isDanger ? ' is-danger' : ''}`;
  btn.setAttribute('aria-label', labelAria);
  btn.title = labelAria;
  btn.appendChild(buatSvgIkon(ikon));
  btn.addEventListener('click', onClick);
  return btn;
}

/* ============================================================================
 * PENANGANAN AKSI PENGGUNA (BUCKET, FOLDER, FILE, PENCARIAN)
 * ============================================================================ */

async function bukaFolder(folderId) {
  state.folderAktifId = folderId || null;
  await muatUlangSemua({ pertahankanFolder: true });
}

function tanganiKlikBuatBucket() {
  bukaModalInput({
    judul: 'Buat Bucket Baru',
    label: 'Nama Bucket',
    placeholder: 'contoh: bucket-praktikum-2026',
    petunjuk: 'Gunakan huruf kecil (a-z), angka (0-9), dan tanda hubung (-). Minimal 3 karakter.',
    teksTombol: 'Buat bucket',
    tampilkanDeskripsi: true,
    onSubmit: async (nama, deskripsi) => {
      const bucketBaru = await buatBucket(nama, deskripsi);
      state.bucketAktifId = bucketBaru.id;
      state.folderAktifId = null;
      state.kataKunciCari = '';
      el.inputCari.value = '';
      el.btnHapusCari.hidden = true;
      await muatUlangSemua({ pertahankanFolder: false });
      tampilkanToast(`Bucket "${bucketBaru.nama}" berhasil dibuat.`, 'success');
    },
  });
}

function tanganiKlikHapusBucket() {
  if (!state.bucketAktifDetail) return;
  const bucket = state.bucketAktifDetail;
  const jumlahFile = bucket.jumlahFile || 0;

  bukaModalKonfirmasi({
    judul: 'Hapus Bucket',
    pesan:
      `Apakah Anda yakin ingin menghapus bucket "${bucket.nama}"?\n` +
      `Sebanyak ${jumlahFile} file beserta seluruh folder di dalamnya akan dihapus permanen.`,
    teksAksi: 'Hapus bucket',
    onConfirm: async () => {
      const hasil = await hapusBucket(bucket.id);
      tampilkanToast(
        `Bucket "${bucket.nama}" (${hasil.fileTerhapus} file) berhasil dihapus.`,
        'success'
      );
      state.bucketAktifId = null;
      state.folderAktifId = null;
      await muatUlangSemua({ pertahankanFolder: false });
    },
  });
}

function tanganiKlikFolderBaru() {
  if (!state.bucketAktifId) return;
  bukaModalInput({
    judul: 'Buat Folder Baru',
    label: 'Nama Folder',
    placeholder: 'contoh: Semester_Ganjil_2026',
    petunjuk: 'Nama folder harus unik di dalam lokasi saat ini dan tanpa karakter / \\ : * ? " < > |.',
    teksTombol: 'Buat folder',
    onSubmit: async (namaFolder) => {
      const folderBaru = await buatFolder(state.bucketAktifId, state.folderAktifId, namaFolder);
      await muatUlangSemua({ pertahankanFolder: true });
      tampilkanToast(`Folder "${folderBaru.nama}" berhasil dibuat.`, 'success');
    },
  });
}

function tanganiGantiNamaFolder(folder) {
  bukaModalInput({
    judul: 'Ganti Nama Folder',
    label: 'Nama Folder Baru',
    nilaiAwal: folder.nama,
    teksTombol: 'Simpan nama',
    onSubmit: async (namaBaru) => {
      const hasil = await gantiNamaFolder(folder.id, namaBaru);
      await muatUlangSemua({ pertahankanFolder: true });
      tampilkanToast(`Folder diubah menjadi "${hasil.nama}".`, 'success');
    },
  });
}

async function tanganiHapusFolder(folder) {
  try {
    const dampak = await hitungDampakHapusFolder(folder.id);
    bukaModalKonfirmasi({
      judul: 'Hapus Folder',
      pesan:
        `Hapus folder "${dampak.nama}"?\n` +
        `Seluruh isi di dalamnya (${dampak.jumlahSubfolder} subfolder dan ${dampak.jumlahFile} file) akan ikut terhapus.`,
      teksAksi: 'Hapus folder',
      onConfirm: async () => {
        await hapusFolderRekursif(folder.id);
        await muatUlangSemua({ pertahankanFolder: true });
        tampilkanToast(`Folder "${dampak.nama}" dan seluruh isinya berhasil dihapus.`, 'success');
      },
    });
  } catch (err) {
    tampilkanToast(err.message || 'Gagal memeriksa isi folder.', 'error');
  }
}

function tanganiGantiNamaFile(file) {
  bukaModalInput({
    judul: 'Ganti Nama File',
    label: 'Nama File Baru',
    nilaiAwal: file.nama,
    petunjuk: `Ekstensi .${file.ekstensi} akan dipertahankan secara otomatis.`,
    teksTombol: 'Simpan nama',
    onSubmit: async (namaBaru) => {
      const hasil = await gantiNamaFile(file.id, namaBaru);
      await muatUlangSemua({ pertahankanFolder: true });
      tampilkanToast(`File diubah namanya menjadi "${hasil.nama}".`, 'success');
    },
  });
}

function tanganiHapusFile(file) {
  bukaModalKonfirmasi({
    judul: 'Hapus File',
    pesan: `Apakah Anda yakin ingin menghapus file "${file.nama}" (${formatUkuran(file.ukuran)})?`,
    teksAksi: 'Hapus file',
    onConfirm: async () => {
      await hapusFile(file.id);
      await muatUlangSemua({ pertahankanFolder: true });
      tampilkanToast(`File "${file.nama}" berhasil dihapus.`, 'success');
    },
  });
}

async function tanganiUnduhFile(fileId) {
  try {
    const detail = await ambilDetailFile(fileId);
    const url = URL.createObjectURL(detail.blob);
    const tautan = document.createElement('a');
    tautan.href = url;
    tautan.download = detail.nama;
    document.body.appendChild(tautan);
    tautan.click();
    tautan.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    tampilkanToast(`Mengunduh "${detail.nama}"...`, 'info');
  } catch (err) {
    tampilkanToast(err.message || 'Gagal mengunduh file.', 'error');
  }
}

async function tanganiPratinjauFile(fileId) {
  try {
    const detail = await ambilDetailFile(fileId);
    bersihkanPratinjau();

    const url = URL.createObjectURL(detail.blob);
    state.urlPratinjauAktif = url;
    state.filePratinjauAktif = detail;

    const kategori = kategoriTipeFile(detail.ekstensi);

    el.modalPratinjauJudul.textContent = detail.nama;
    // Meta pratinjau: chip format + ukuran + tanggal unggah
    el.modalPratinjauMeta.replaceChildren(
      buatChipFormat(kategori, detail.ekstensi),
      document.createTextNode(`${formatUkuran(detail.ukuran)} · ${formatTanggal(detail.diunggahPada)}`)
    );

    if (kategori === 'jpg') {
      const img = document.createElement('img');
      img.src = url;
      img.alt = detail.nama;
      img.className = 'preview-image';
      el.modalPratinjauKonten.appendChild(img);
    } else if (kategori === 'video') {
      const video = document.createElement('video');
      video.src = url;
      video.controls = true;
      video.preload = 'metadata';
      video.className = 'preview-video';
      el.modalPratinjauKonten.appendChild(video);
    } else if (kategori === 'pdf') {
      const frame = document.createElement('iframe');
      frame.src = url;
      frame.title = `Pratinjau ${detail.nama}`;
      frame.className = 'preview-pdf-frame';
      el.modalPratinjauKonten.appendChild(frame);
    }

    el.modalPratinjau.hidden = false;
  } catch (err) {
    tampilkanToast(err.message || 'Gagal membuka pratinjau file.', 'error');
  }
}

/**
 * Menangani unggah beberapa file sekaligus (dari input file maupun drag & drop).
 * @param {FileList|File[]} daftarFile
 */
async function prosesUnggahDaftarFile(daftarFile) {
  if (!state.bucketAktifId) {
    tampilkanToast('Pilih atau buat bucket terlebih dahulu sebelum mengunggah file.', 'error');
    return;
  }

  const files = Array.from(daftarFile || []);
  if (files.length === 0 || state.sedangMengunggah) return;

  state.sedangMengunggah = true;
  el.uploadProgressWrap.hidden = false;

  let sukses = 0;
  let gagal = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    el.uploadProgressLabel.textContent = `Mengunggah (${i + 1}/${files.length}): ${file.name}`;
    el.uploadProgressPercent.textContent = '10%';
    el.uploadProgressBar.style.width = '10%';

    try {
      await unggahFile(state.bucketAktifId, state.folderAktifId, file, (persen) => {
        el.uploadProgressPercent.textContent = `${persen}%`;
        el.uploadProgressBar.style.width = `${persen}%`;
      });
      sukses += 1;
      tampilkanToast(`Berhasil mengunggah "${file.name}".`, 'success');
    } catch (err) {
      gagal += 1;
      tampilkanToast(err.message || `Gagal mengunggah "${file.name}".`, 'error');
    }
  }

  state.sedangMengunggah = false;
  el.inputFileUpload.value = '';
  window.setTimeout(() => {
    if (!state.sedangMengunggah) {
      el.uploadProgressWrap.hidden = true;
      el.uploadProgressBar.style.width = '0%';
    }
  }, 450);

  if (sukses > 0 || gagal > 0) {
    await muatUlangSemua({ pertahankanFolder: true });
  }
}

async function jalankanPencarian() {
  const query = state.kataKunciCari.trim();
  if (!query) {
    await muatIsiFolderAktif();
    return;
  }

  state.hasilCari = await cariItem(query, {
    bucketId: state.bucketAktifId,
    semuaBucket: state.cariSemuaBucket,
  });

  renderAreaUtama();
}

function hapusPencarian() {
  state.kataKunciCari = '';
  el.inputCari.value = '';
  el.btnHapusCari.hidden = true;
  muatIsiFolderAktif();
}

async function tanganiMuatDataContoh() {
  el.btnMuatContoh.disabled = true;
  el.btnMuatContoh.textContent = 'Memuat...';
  try {
    const jumlah = await muatDataContoh();
    await muatUlangSemua({ pertahankanFolder: true });
    if (jumlah > 0) {
      tampilkanToast(`Berhasil menambahkan ${jumlah} file contoh valid ke seluruh bucket.`, 'success');
    } else {
      tampilkanToast('Semua file contoh sudah tersedia di bucket.', 'info');
    }
  } catch (err) {
    tampilkanToast(err.message || 'Gagal memuat data contoh.', 'error');
  } finally {
    el.btnMuatContoh.disabled = false;
    el.btnMuatContoh.textContent = 'Muat data contoh';
  }
}

function tanganiResetSemuaData() {
  bukaModalKonfirmasi({
    judul: 'Reset Semua Data',
    pesan:
      'Seluruh bucket, folder, dan file yang tersimpan di IndexedDB akan dihapus, lalu 5 bucket & folder bawaan akan dibuat ulang.',
    teksAksi: 'Ya, Reset data',
    onConfirm: async () => {
      await resetSemuaData();
      state.bucketAktifId = null;
      state.folderAktifId = null;
      state.kataKunciCari = '';
      el.inputCari.value = '';
      el.btnHapusCari.hidden = true;
      await muatUlangSemua({ pertahankanFolder: false });
      tampilkanToast('Seluruh data berhasil direset ke pengaturan awal.', 'success');
    },
  });
}

/* ============================================================================
 * PENDAFTARAN EVENT LISTENER & INISIALISASI APLIKASI
 * ============================================================================ */

function pasangEventListeners() {
  // Sidebar mobile toggle
  el.btnBukaSidebar.addEventListener('click', bukaSidebarMobile);
  el.btnTutupSidebar.addEventListener('click', tutupSidebarMobile);
  el.sidebarBackdrop.addEventListener('click', tutupSidebarMobile);

  // Tombol utama
  el.btnBuatBucket.addEventListener('click', tanganiKlikBuatBucket);
  el.btnHapusBucket.addEventListener('click', tanganiKlikHapusBucket);
  el.btnFolderBaru.addEventListener('click', tanganiKlikFolderBaru);
  el.btnUnggahFile.addEventListener('click', () => el.inputFileUpload.click());
  el.btnPilihFileZone.addEventListener('click', () => el.inputFileUpload.click());

  // Utilitas demo
  el.btnMuatContoh.addEventListener('click', tanganiMuatDataContoh);
  el.btnResetData.addEventListener('click', tanganiResetSemuaData);

  // Breadcrumb tombol kembali
  el.btnKembali.addEventListener('click', async () => {
    if (state.breadcrumbs.length <= 1) {
      await bukaFolder(null);
    } else {
      const induk = state.breadcrumbs[state.breadcrumbs.length - 2];
      await bukaFolder(induk.id);
    }
  });

  // Upload lewat input file
  el.inputFileUpload.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
      prosesUnggahDaftarFile(e.target.files);
    }
  });

  // Upload lewat Drag & Drop
  ['dragenter', 'dragover'].forEach((eventName) => {
    el.dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    el.dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.remove('is-dragover');
    });
  });

  el.dropZone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      prosesUnggahDaftarFile(files);
    }
  });

  // Pencarian real-time (debounce 200ms)
  el.inputCari.addEventListener('input', (e) => {
    state.kataKunciCari = e.target.value;
    el.btnHapusCari.hidden = !state.kataKunciCari.trim();

    window.clearTimeout(timerCari);
    timerCari = window.setTimeout(() => {
      jalankanPencarian();
    }, 200);
  });

  el.btnHapusCari.addEventListener('click', () => {
    hapusPencarian();
    el.inputCari.focus();
  });

  el.toggleSemuaBucket.addEventListener('change', (e) => {
    state.cariSemuaBucket = e.target.checked;
    if (state.kataKunciCari.trim()) {
      jalankanPencarian();
    }
  });

  // Submit form modal input
  el.formModalInput.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!aksiModalInput) return;

    el.modalInputSubmit.disabled = true;
    el.modalInputError.hidden = true;

    try {
      await aksiModalInput(el.modalInputField.value, el.modalDescField.value);
      tutupModal('modal-input');
    } catch (err) {
      el.modalInputError.textContent = err.message || 'Input tidak valid.';
      el.modalInputError.hidden = false;
    } finally {
      el.modalInputSubmit.disabled = false;
    }
  });

  // Konfirmasi hapus/reset
  el.modalKonfirmasiAksi.addEventListener('click', async () => {
    if (!aksiModalKonfirmasi) return;
    el.modalKonfirmasiAksi.disabled = true;
    try {
      await aksiModalKonfirmasi();
      tutupModal('modal-konfirmasi');
    } catch (err) {
      tampilkanToast(err.message || 'Operasi gagal dijalankan.', 'error');
    } finally {
      el.modalKonfirmasiAksi.disabled = false;
    }
  });

  // Unduh langsung dari modal pratinjau
  el.btnUnduhDariPratinjau.addEventListener('click', () => {
    if (state.filePratinjauAktif) {
      tanganiUnduhFile(state.filePratinjauAktif.id);
    }
  });

  // Tutup semua modal lewat tombol [data-close-modal], klik backdrop, atau tombol Escape
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => tutupModal(btn.getAttribute('data-close-modal')));
  });

  [el.modalInput, el.modalKonfirmasi, el.modalPratinjau].forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        tutupModal(overlay.id);
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!el.modalPratinjau.hidden) tutupModal('modal-pratinjau');
      else if (!el.modalKonfirmasi.hidden) tutupModal('modal-konfirmasi');
      else if (!el.modalInput.hidden) tutupModal('modal-input');
      else tutupSidebarMobile();
    }
  });
}

/**
 * Titik masuk inisialisasi aplikasi saat DOM siap.
 */
async function mulaiAplikasi() {
  pasangEventListeners();

  // Izinkan pemilihan video di dialog file + perbarui teks petunjuk sesuai batas ukuran
  el.inputFileUpload.setAttribute('accept', '.pdf,.docx,.xlsx,.jpg,.jpeg,.mp4,.webm,.mov,.mkv,.avi');
  const petunjukDropZone = document.querySelector('.drop-zone-hint');
  if (petunjukDropZone) {
    petunjukDropZone.textContent =
      `Format yang didukung: PDF, DOCX, XLSX, JPG/JPEG, video (MP4, WEBM, MOV, MKV, AVI) · ` +
      `Maks. ${MAKS_UKURAN_FILE_MB} MB per file · Kuota ${KUOTA_BUCKET_MB} MB per bucket`;
  }

  try {
    await inisialisasiStorage();
    await muatUlangSemua({ pertahankanFolder: false });
  } catch (err) {
    el.judulBucketAktif.textContent = 'Penyimpanan tidak tersedia';
    el.deskripsiBucketAktif.textContent = err.message || 'Gagal membuka IndexedDB.';
    tampilkanToast(err.message || 'Gagal menginisialisasi penyimpanan IndexedDB.', 'error');
  }
}

document.addEventListener('DOMContentLoaded', mulaiAplikasi);