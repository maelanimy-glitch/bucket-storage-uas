/**
 * js/storage-service.js
 * Lapisan "backend" simulasi berbasis IndexedDB untuk aplikasi Bucket Storage.
 * Menangani operasi CRUD bucket, struktur folder bertingkat, unggah/unduh file,
 * pencarian lintas folder & lintas bucket, serta perhitungan kuota penyimpanan.
 */

import {
  buatIdUnik,
  validasiNamaBucket,
  validasiNamaItem,
  validasiFormatFile,
  buatBlobPdfValid,
  buatBlobJpgValid,
  buatBlobDocxValid,
  buatBlobXlsxValid,
  formatUkuran,
} from './utils.js';

/* ============================================================================
 * KONSTANTA BATAS PENYIMPANAN (WAJIB DI ATAS 10 MB — MUDAH DIUBAH)
 * ============================================================================ */
export const KUOTA_BUCKET_MB = 500; // Kuota maksimal per bucket: 50 MB
export const MAKS_UKURAN_FILE_MB = 100; // Ukuran maksimal per file: 20 MB

export const KUOTA_BUCKET_BYTES = KUOTA_BUCKET_MB * 1024 * 1024;
export const MAKS_UKURAN_FILE_BYTES = MAKS_UKURAN_FILE_MB * 1024 * 1024;

const NAMA_DATABASE = 'BucketStorageUnpamDB';
const VERSI_DATABASE = 1;

// Konfigurasi awal 5 bucket & folder bawaan sesuai spesifikasi akademik
const KONFIGURASI_BUCKET_DEFAULT = [
  {
    nama: 'bucket-akademik',
    deskripsi: 'Penyimpanan data mahasiswa',
    folders: ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
  },
  {
    nama: 'bucket-dosen',
    deskripsi: 'Penyimpanan data dosen',
    folders: ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
  },
  {
    nama: 'bucket-materi',
    deskripsi: 'Penyimpanan materi perkuliahan',
    folders: ['Modul_Kuliah', 'Slide_Presentasi', 'Tugas_dan_Latihan', 'Referensi'],
  },
  {
    nama: 'bucket-administrasi',
    deskripsi: 'Dokumen administrasi',
    folders: ['Surat_Menyurat', 'Laporan_Keuangan', 'Dokumen_Kebijakan', 'Formulir'],
  },
  {
    nama: 'bucket-arsip',
    deskripsi: 'Penyimpanan arsip akademik',
    folders: ['Arsip_Semester_Lalu', 'Arsip_Wisuda', 'Arsip_Skripsi', 'Arsip_Surat_Lama'],
  },
];

let koneksiDb = null;

/**
 * Membuka atau menginisialisasi koneksi IndexedDB.
 * @returns {Promise<IDBDatabase>}
 */
function bukaDatabase() {
  if (koneksiDb) return Promise.resolve(koneksiDb);

  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(
      new Error('Browser Anda tidak mendukung IndexedDB. Gunakan browser modern seperti Chrome, Edge, atau Firefox.')
    );
  }

  return new Promise((resolve, reject) => {
    let permintaan;
    try {
      permintaan = window.indexedDB.open(NAMA_DATABASE, VERSI_DATABASE);
    } catch (err) {
      reject(new Error(`Gagal mengakses IndexedDB: ${err.message}`));
      return;
    }

    permintaan.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('buckets')) {
        const bucketStore = db.createObjectStore('buckets', { keyPath: 'id' });
        bucketStore.createIndex('nama', 'nama', { unique: true });
      }

      if (!db.objectStoreNames.contains('folders')) {
        const folderStore = db.createObjectStore('folders', { keyPath: 'id' });
        folderStore.createIndex('bucketId', 'bucketId', { unique: false });
        folderStore.createIndex('parentId', 'parentId', { unique: false });
      }

      if (!db.objectStoreNames.contains('files')) {
        const fileStore = db.createObjectStore('files', { keyPath: 'id' });
        fileStore.createIndex('bucketId', 'bucketId', { unique: false });
        fileStore.createIndex('folderId', 'folderId', { unique: false });
      }

      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'kunci' });
      }
    };

    permintaan.onsuccess = (event) => {
      koneksiDb = event.target.result;
      koneksiDb.onversionchange = () => {
        koneksiDb.close();
        koneksiDb = null;
      };
      resolve(koneksiDb);
    };

    permintaan.onerror = () => {
      const err = permintaan.error;
      reject(
        new Error(
          err?.message ||
            'Tidak dapat membuka penyimpanan lokal IndexedDB. Pastikan mode penyamaran tidak memblokir penyimpanan.'
        )
      );
    };
  });
}

/**
 * Pembungkus Promise untuk permintaan IDBRequest tunggal.
 */
function jalankanRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      const err = req.error;
      if (err && err.name === 'QuotaExceededError') {
        reject(new Error('Kapasitas penyimpanan browser penuh (QuotaExceededError). Hapus beberapa file terlebih dahulu.'));
      } else {
        reject(err || new Error('Terjadi kesalahan saat operasi IndexedDB.'));
      }
    };
  });
}

/**
 * Mengambil seluruh record dari sebuah object store.
 */
async function ambilSemuaDariStore(namaStore) {
  const db = await bukaDatabase();
  const tx = db.transaction(namaStore, 'readonly');
  return jalankanRequest(tx.objectStore(namaStore).getAll());
}

/**
 * Mengambil record berdasarkan index.
 */
async function ambilDariIndex(namaStore, namaIndex, nilai) {
  const db = await bukaDatabase();
  const tx = db.transaction(namaStore, 'readonly');
  const index = tx.objectStore(namaStore).index(namaIndex);
  return jalankanRequest(index.getAll(nilai));
}

/**
 * Mengisi 5 bucket default beserta folder-folder akademiknya jika database belum di-seed.
 */
async function isiDataAwalDefault() {
  const db = await bukaDatabase();
  const sekarang = new Date().toISOString();

  const daftarBucket = [];
  const daftarFolder = [];

  KONFIGURASI_BUCKET_DEFAULT.forEach((item, urutan) => {
    const bucketId = buatIdUnik('bkt');
    daftarBucket.push({
      id: bucketId,
      nama: item.nama,
      deskripsi: item.deskripsi,
      dibuatPada: new Date(Date.now() + urutan).toISOString(),
    });

    item.folders.forEach((namaFolder, idxFolder) => {
      daftarFolder.push({
        id: buatIdUnik('fld'),
        bucketId,
        parentId: null,
        nama: namaFolder,
        dibuatPada: new Date(Date.now() + urutan * 10 + idxFolder).toISOString() || sekarang,
      });
    });
  });

  await new Promise((resolve, reject) => {
    const tx = db.transaction(['buckets', 'folders', 'meta'], 'readwrite');
    const bStore = tx.objectStore('buckets');
    const fStore = tx.objectStore('folders');
    const mStore = tx.objectStore('meta');

    daftarBucket.forEach((b) => bStore.put(b));
    daftarFolder.forEach((f) => fStore.put(f));
    mStore.put({ kunci: 'inisialisasi', sudahSeed: true, tanggal: sekarang });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal mengisi data awal bucket.'));
  });
}

/**
 * Memastikan database siap dipakai dan otomatis mengisi bucket default saat pertama kali dibuka.
 */
export async function inisialisasiStorage() {
  const db = await bukaDatabase();
  const tx = db.transaction(['meta', 'buckets'], 'readonly');
  const statusMeta = await jalankanRequest(tx.objectStore('meta').get('inisialisasi'));
  const jumlahBucket = await jalankanRequest(tx.objectStore('buckets').count());

  if (!statusMeta?.sudahSeed && jumlahBucket === 0) {
    await isiDataAwalDefault();
  }
}

/**
 * Mengambil seluruh daftar bucket lengkap dengan statistik jumlah file & kuota terpakai.
 */
export async function ambilSemuaBucket() {
  const [buckets, files, folders] = await Promise.all([
    ambilSemuaDariStore('buckets'),
    ambilSemuaDariStore('files'),
    ambilSemuaDariStore('folders'),
  ]);

  const petaStatistik = new Map();
  buckets.forEach((b) => {
    petaStatistik.set(b.id, { jumlahFile: 0, jumlahFolder: 0, ukuranTerpakaiBytes: 0 });
  });

  files.forEach((f) => {
    const stat = petaStatistik.get(f.bucketId);
    if (stat) {
      stat.jumlahFile += 1;
      stat.ukuranTerpakaiBytes += f.ukuran || 0;
    }
  });

  folders.forEach((fld) => {
    const stat = petaStatistik.get(fld.bucketId);
    if (stat) {
      stat.jumlahFolder += 1;
    }
  });

  return buckets
    .sort((a, b) => a.dibuatPada.localeCompare(b.dibuatPada))
    .map((b) => {
      const stat = petaStatistik.get(b.id);
      const persentase = Math.min(100, (stat.ukuranTerpakaiBytes / KUOTA_BUCKET_BYTES) * 100);
      return {
        ...b,
        jumlahFile: stat.jumlahFile,
        jumlahFolder: stat.jumlahFolder,
        ukuranTerpakaiBytes: stat.ukuranTerpakaiBytes,
        kuotaBytes: KUOTA_BUCKET_BYTES,
        persentase,
      };
    });
}

/**
 * Menghitung ringkasan pemakaian seluruh bucket secara global.
 */
export async function ambilRingkasanGlobal() {
  const buckets = await ambilSemuaBucket();
  const totalTerpakaiBytes = buckets.reduce((acc, b) => acc + b.ukuranTerpakaiBytes, 0);
  const totalKapasitasBytes = buckets.length * KUOTA_BUCKET_BYTES;
  const totalFile = buckets.reduce((acc, b) => acc + b.jumlahFile, 0);

  return {
    jumlahBucket: buckets.length,
    totalFile,
    totalTerpakaiBytes,
    totalKapasitasBytes,
  };
}

/**
 * Membuat bucket baru setelah memvalidasi format nama dan keunikan.
 */
export async function buatBucket(nama, deskripsi = '') {
  const hasilValidasi = validasiNamaBucket(nama);
  if (!hasilValidasi.valid) {
    throw new Error(hasilValidasi.pesan);
  }

  const semua = await ambilSemuaDariStore('buckets');
  const sudahAda = semua.some((b) => b.nama.toLowerCase() === hasilValidasi.nilaiBersih.toLowerCase());
  if (sudahAda) {
    throw new Error(`Bucket dengan nama "${hasilValidasi.nilaiBersih}" sudah ada. Gunakan nama lain.`);
  }

  const bucketBaru = {
    id: buatIdUnik('bkt'),
    nama: hasilValidasi.nilaiBersih,
    deskripsi: (deskripsi || '').trim() || 'Penyimpanan dokumen akademik',
    dibuatPada: new Date().toISOString(),
  };

  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('buckets', 'readwrite');
    tx.objectStore('buckets').add(bucketBaru);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan bucket baru.'));
  });

  return bucketBaru;
}

/**
 * Menghapus bucket beserta seluruh folder dan file di dalamnya.
 */
export async function hapusBucket(bucketId) {
  const [folders, files] = await Promise.all([
    ambilDariIndex('folders', 'bucketId', bucketId),
    ambilDariIndex('files', 'bucketId', bucketId),
  ]);

  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['buckets', 'folders', 'files'], 'readwrite');
    tx.objectStore('buckets').delete(bucketId);
    const fStore = tx.objectStore('folders');
    const fileStore = tx.objectStore('files');

    folders.forEach((f) => fStore.delete(f.id));
    files.forEach((fl) => fileStore.delete(fl.id));

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menghapus bucket.'));
  });

  return { folderTerhapus: folders.length, fileTerhapus: files.length };
}

/**
 * Membangun jejak breadcrumb dari root bucket hingga folder aktif.
 */
function susunBreadcrumb(semuaFolderBucket, folderIdAktif) {
  const petaFolder = new Map(semuaFolderBucket.map((f) => [f.id, f]));
  const rantai = [];
  let kursor = folderIdAktif ? petaFolder.get(folderIdAktif) : null;
  let pengaman = 0;

  while (kursor && pengaman < 50) {
    rantai.unshift({ id: kursor.id, nama: kursor.nama });
    kursor = kursor.parentId ? petaFolder.get(kursor.parentId) : null;
    pengaman += 1;
  }
  return rantai;
}

/**
 * Mengambil isi folder tertentu pada sebuah bucket (subfolder, file, breadcrumb, statistik).
 */
export async function ambilIsiFolder(bucketId, folderId = null) {
  const db = await bukaDatabase();
  const bucket = await jalankanRequest(db.transaction('buckets', 'readonly').objectStore('buckets').get(bucketId));

  if (!bucket) {
    throw new Error('Bucket tidak ditemukan.');
  }

  const [semuaFolderBucket, semuaFileBucket] = await Promise.all([
    ambilDariIndex('folders', 'bucketId', bucketId),
    ambilDariIndex('files', 'bucketId', bucketId),
  ]);

  // Hitung jumlah item anak langsung untuk setiap folder
  const jumlahIsiFolder = new Map();
  semuaFolderBucket.forEach((f) => {
    if (f.parentId) {
      jumlahIsiFolder.set(f.parentId, (jumlahIsiFolder.get(f.parentId) || 0) + 1);
    }
  });
  semuaFileBucket.forEach((fl) => {
    if (fl.folderId) {
      jumlahIsiFolder.set(fl.folderId, (jumlahIsiFolder.get(fl.folderId) || 0) + 1);
    }
  });

  const foldersDiLevel = semuaFolderBucket
    .filter((f) => (f.parentId || null) === (folderId || null))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    .map((f) => ({
      ...f,
      jumlahItem: jumlahIsiFolder.get(f.id) || 0,
    }));

  // Sertakan metadata file tanpa menahan seluruh referensi blob jika tidak perlu (tetap ringan di UI)
  const filesDiLevel = semuaFileBucket
    .filter((fl) => (fl.folderId || null) === (folderId || null))
    .sort((a, b) => b.diunggahPada.localeCompare(a.diunggahPada))
    .map((fl) => ({
      id: fl.id,
      bucketId: fl.bucketId,
      folderId: fl.folderId,
      nama: fl.nama,
      ekstensi: fl.ekstensi,
      mimeType: fl.mimeType,
      ukuran: fl.ukuran,
      diunggahPada: fl.diunggahPada,
    }));

  const ukuranTerpakaiBytes = semuaFileBucket.reduce((acc, fl) => acc + (fl.ukuran || 0), 0);
  const breadcrumbs = susunBreadcrumb(semuaFolderBucket, folderId);

  return {
    bucket: {
      ...bucket,
      jumlahFile: semuaFileBucket.length,
      ukuranTerpakaiBytes,
      kuotaBytes: KUOTA_BUCKET_BYTES,
      persentase: Math.min(100, (ukuranTerpakaiBytes / KUOTA_BUCKET_BYTES) * 100),
    },
    folderIdAktif: folderId || null,
    breadcrumbs,
    folders: foldersDiLevel,
    files: filesDiLevel,
  };
}

/**
 * Membuat folder baru di dalam bucket / subfolder aktif.
 */
export async function buatFolder(bucketId, parentId, namaFolder) {
  const hasil = validasiNamaItem(namaFolder, 'folder');
  if (!hasil.valid) {
    throw new Error(hasil.pesan);
  }

  const semuaFolderBucket = await ambilDariIndex('folders', 'bucketId', bucketId);
  const duplikat = semuaFolderBucket.some(
    (f) => (f.parentId || null) === (parentId || null) && f.nama.toLowerCase() === hasil.nilaiBersih.toLowerCase()
  );

  if (duplikat) {
    throw new Error(`Folder "${hasil.nilaiBersih}" sudah ada di lokasi ini.`);
  }

  const folderBaru = {
    id: buatIdUnik('fld'),
    bucketId,
    parentId: parentId || null,
    nama: hasil.nilaiBersih,
    dibuatPada: new Date().toISOString(),
  };

  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('folders', 'readwrite');
    tx.objectStore('folders').add(folderBaru);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal membuat folder baru.'));
  });

  return folderBaru;
}

/**
 * Mengubah nama folder dengan validasi keunikan dalam satu level.
 */
export async function gantiNamaFolder(folderId, namaBaru) {
  const hasil = validasiNamaItem(namaBaru, 'folder');
  if (!hasil.valid) {
    throw new Error(hasil.pesan);
  }

  const db = await bukaDatabase();
  const folder = await jalankanRequest(db.transaction('folders', 'readonly').objectStore('folders').get(folderId));
  if (!folder) throw new Error('Folder tidak ditemukan.');

  const semuaFolderBucket = await ambilDariIndex('folders', 'bucketId', folder.bucketId);
  const duplikat = semuaFolderBucket.some(
    (f) =>
      f.id !== folderId &&
      (f.parentId || null) === (folder.parentId || null) &&
      f.nama.toLowerCase() === hasil.nilaiBersih.toLowerCase()
  );

  if (duplikat) {
    throw new Error(`Folder "${hasil.nilaiBersih}" sudah ada di lokasi ini.`);
  }

  const diperbarui = { ...folder, nama: hasil.nilaiBersih };
  await new Promise((resolve, reject) => {
    const tx = db.transaction('folders', 'readwrite');
    tx.objectStore('folders').put(diperbarui);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal mengganti nama folder.'));
  });

  return diperbarui;
}

/**
 * Mengumpulkan seluruh ID subfolder keturunan dan file di dalam suatu folder secara rekursif.
 */
async function kumpulkanTurunanFolder(bucketId, rootFolderId) {
  const [semuaFolder, semuaFile] = await Promise.all([
    ambilDariIndex('folders', 'bucketId', bucketId),
    ambilDariIndex('files', 'bucketId', bucketId),
  ]);

  const idFolderTarget = new Set([rootFolderId]);
  let bertambah = true;
  while (bertambah) {
    bertambah = false;
    for (const f of semuaFolder) {
      if (f.parentId && idFolderTarget.has(f.parentId) && !idFolderTarget.has(f.id)) {
        idFolderTarget.add(f.id);
        bertambah = true;
      }
    }
  }

  const idFileTarget = semuaFile.filter((fl) => fl.folderId && idFolderTarget.has(fl.folderId)).map((fl) => fl.id);

  return {
    folderIds: Array.from(idFolderTarget),
    fileIds: idFileTarget,
  };
}

/**
 * Menghitung dampak penghapusan folder untuk ditampilkan pada dialog konfirmasi.
 */
export async function hitungDampakHapusFolder(folderId) {
  const db = await bukaDatabase();
  const folder = await jalankanRequest(db.transaction('folders', 'readonly').objectStore('folders').get(folderId));
  if (!folder) throw new Error('Folder tidak ditemukan.');

  const { folderIds, fileIds } = await kumpulkanTurunanFolder(folder.bucketId, folderId);
  return {
    nama: folder.nama,
    jumlahSubfolder: Math.max(0, folderIds.length - 1),
    jumlahFile: fileIds.length,
  };
}

/**
 * Menghapus folder beserta seluruh subfolder dan file di dalamnya.
 */
export async function hapusFolderRekursif(folderId) {
  const db = await bukaDatabase();
  const folder = await jalankanRequest(db.transaction('folders', 'readonly').objectStore('folders').get(folderId));
  if (!folder) throw new Error('Folder tidak ditemukan.');

  const { folderIds, fileIds } = await kumpulkanTurunanFolder(folder.bucketId, folderId);

  await new Promise((resolve, reject) => {
    const tx = db.transaction(['folders', 'files'], 'readwrite');
    const fldStore = tx.objectStore('folders');
    const flStore = tx.objectStore('files');

    folderIds.forEach((id) => fldStore.delete(id));
    fileIds.forEach((id) => flStore.delete(id));

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menghapus folder.'));
  });

  return { subfolderTerhapus: Math.max(0, folderIds.length - 1), fileTerhapus: fileIds.length };
}

/**
 * Membuat nama file unik otomatis bila sudah ada file bernama sama di folder target.
 */
function buatNamaFileUnik(namaAsli, daftarNamaEksis) {
  const setNama = new Set(daftarNamaEksis.map((n) => n.toLowerCase()));
  if (!setNama.has(namaAsli.toLowerCase())) return namaAsli;

  const titik = namaAsli.lastIndexOf('.');
  const dasar = titik > 0 ? namaAsli.slice(0, titik) : namaAsli;
  const eks = titik > 0 ? namaAsli.slice(titik) : '';

  let indeks = 1;
  while (setNama.has(`${dasar} (${indeks})${eks}`.toLowerCase())) {
    indeks += 1;
  }
  return `${dasar} (${indeks})${eks}`;
}

/**
 * Mengunggah satu file ke bucket & folder aktif dengan validasi format, batas per file (20 MB),
 * dan kuota bucket (50 MB), serta callback progres unggah.
 * @param {string} bucketId
 * @param {string|null} folderId
 * @param {File|Blob} file
 * @param {(persen: number) => void} [onProgress]
 */
export async function unggahFile(bucketId, folderId, file, onProgress) {
  // 1. Validasi format file (hanya PDF, DOCX, XLSX, JPG/JPEG)
  const hasilFormat = validasiFormatFile(file);
  if (!hasilFormat.valid) {
    throw new Error(hasilFormat.pesan);
  }

  // 2. Validasi batas ukuran per file (maksimal 20 MB)
  if (file.size > MAKS_UKURAN_FILE_BYTES) {
    throw new Error(
      `File "${file.name}" berukuran ${formatUkuran(file.size)}, melebihi batas maksimal ${MAKS_UKURAN_FILE_MB} MB per file.`
    );
  }

  // 3. Validasi sisa kuota bucket (maksimal 50 MB)
  const semuaFileBucket = await ambilDariIndex('files', 'bucketId', bucketId);
  const terpakaiSaatIni = semuaFileBucket.reduce((acc, f) => acc + (f.ukuran || 0), 0);
  if (terpakaiSaatIni + file.size > KUOTA_BUCKET_BYTES) {
    const sisa = Math.max(0, KUOTA_BUCKET_BYTES - terpakaiSaatIni);
    throw new Error(
      `Kuota bucket (${KUOTA_BUCKET_MB} MB) tidak mencukupi untuk "${file.name}" (${formatUkuran(file.size)}). Sisa ruang: ${formatUkuran(sisa)}.`
    );
  }

  if (typeof onProgress === 'function') onProgress(25);

  // Pastikan nama file unik pada folder yang sama
  const namaDiFolder = semuaFileBucket
    .filter((f) => (f.folderId || null) === (folderId || null))
    .map((f) => f.nama);
  const namaFinal = buatNamaFileUnik(file.name, namaDiFolder);

  // Salin ke ArrayBuffer lalu bungkus kembali ke Blob agar aman disimpan permanen di IndexedDB semua browser
  const buffer = await file.arrayBuffer();
  if (typeof onProgress === 'function') onProgress(70);

  const blobTersimpan = new Blob([buffer], { type: hasilFormat.mimeType });
  const recordFile = {
    id: buatIdUnik('fil'),
    bucketId,
    folderId: folderId || null,
    nama: namaFinal,
    ekstensi: hasilFormat.ekstensi,
    mimeType: hasilFormat.mimeType,
    ukuran: blobTersimpan.size,
    diunggahPada: new Date().toISOString(),
    blob: blobTersimpan,
  };

  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').add(recordFile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => {
      const err = tx.error;
      if (err && err.name === 'QuotaExceededError') {
        reject(new Error('Penyimpanan browser penuh. Hapus file lama untuk mengunggah file baru.'));
      } else {
        reject(err || new Error('Gagal menyimpan file ke IndexedDB.'));
      }
    };
  });

  if (typeof onProgress === 'function') onProgress(100);
  return recordFile;
}

/**
 * Mengambil data file lengkap beserta Blob untuk keperluan unduh atau pratinjau.
 */
export async function ambilDetailFile(fileId) {
  const db = await bukaDatabase();
  const file = await jalankanRequest(db.transaction('files', 'readonly').objectStore('files').get(fileId));
  if (!file) throw new Error('File tidak ditemukan.');
  return file;
}

/**
 * Mengganti nama file (mempertahankan ekstensi asli bila pengguna tidak menuliskannya).
 */
export async function gantiNamaFile(fileId, namaBaru) {
  const hasil = validasiNamaItem(namaBaru, 'file');
  if (!hasil.valid) {
    throw new Error(hasil.pesan);
  }

  const db = await bukaDatabase();
  const file = await jalankanRequest(db.transaction('files', 'readonly').objectStore('files').get(fileId));
  if (!file) throw new Error('File tidak ditemukan.');

  let namaFinal = hasil.nilaiBersih;
  const ekstensiAsli = `.${file.ekstensi}`;
  if (!namaFinal.toLowerCase().endsWith(ekstensiAsli.toLowerCase())) {
    namaFinal = `${namaFinal}${ekstensiAsli}`;
  }

  const semuaFileBucket = await ambilDariIndex('files', 'bucketId', file.bucketId);
  const duplikat = semuaFileBucket.some(
    (f) =>
      f.id !== fileId &&
      (f.folderId || null) === (file.folderId || null) &&
      f.nama.toLowerCase() === namaFinal.toLowerCase()
  );

  if (duplikat) {
    throw new Error(`File "${namaFinal}" sudah ada di folder ini.`);
  }

  const diperbarui = { ...file, nama: namaFinal };
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(diperbarui);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal mengganti nama file.'));
  });

  return diperbarui;
}

/**
 * Menghapus satu file dari IndexedDB.
 */
export async function hapusFile(fileId) {
  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').delete(fileId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menghapus file.'));
  });
}

/**
 * Mencari folder dan file berdasarkan nama (tidak case-sensitive).
 * Mendukung pencarian dalam satu bucket aktif atau lintas semua bucket,
 * lengkap dengan path lokasi folder masing-masing hasil.
 */
export async function cariItem(kataKunci, { bucketId, semuaBucket = false } = {}) {
  const query = (kataKunci || '').trim().toLowerCase();
  if (!query) return { folders: [], files: [] };

  const [semuaBuckets, semuaFolders, semuaFiles] = await Promise.all([
    ambilSemuaDariStore('buckets'),
    ambilSemuaDariStore('folders'),
    ambilSemuaDariStore('files'),
  ]);

  const petaBucket = new Map(semuaBuckets.map((b) => [b.id, b]));
  const petaFolder = new Map(semuaFolders.map((f) => [f.id, f]));

  // Menyusun path lokasi seperti "bucket-akademik / Data_Mahasiswa / Subfolder"
  const susunPathLokasi = (bId, fId) => {
    const bucket = petaBucket.get(bId);
    const bagian = [];
    let kursor = fId ? petaFolder.get(fId) : null;
    let pengaman = 0;

    while (kursor && pengaman < 50) {
      bagian.unshift(kursor.nama);
      kursor = kursor.parentId ? petaFolder.get(kursor.parentId) : null;
      pengaman += 1;
    }

    const namaBucket = bucket ? bucket.nama : 'bucket';
    return bagian.length > 0 ? `${namaBucket} / ${bagian.join(' / ')}` : `${namaBucket} / (root)`;
  };

  const folderCocok = semuaFolders
    .filter((f) => {
      if (!semuaBucket && f.bucketId !== bucketId) return false;
      return f.nama.toLowerCase().includes(query);
    })
    .map((f) => ({
      ...f,
      bucketNama: petaBucket.get(f.bucketId)?.nama || '',
      pathLokasi: susunPathLokasi(f.bucketId, f.parentId),
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  const fileCocok = semuaFiles
    .filter((fl) => {
      if (!semuaBucket && fl.bucketId !== bucketId) return false;
      return fl.nama.toLowerCase().includes(query);
    })
    .map((fl) => ({
      id: fl.id,
      bucketId: fl.bucketId,
      folderId: fl.folderId,
      nama: fl.nama,
      ekstensi: fl.ekstensi,
      mimeType: fl.mimeType,
      ukuran: fl.ukuran,
      diunggahPada: fl.diunggahPada,
      bucketNama: petaBucket.get(fl.bucketId)?.nama || '',
      pathLokasi: susunPathLokasi(fl.bucketId, fl.folderId),
    }))
    .sort((a, b) => b.diunggahPada.localeCompare(a.diunggahPada));

  return { folders: folderCocok, files: fileCocok };
}

/**
 * Menghasilkan minimal 3 file contoh valid (PDF, DOCX, XLSX, JPG) per bucket ke folder defaultnya.
 * Sangat berguna untuk mempercepat demo dan pengujian UAS.
 */
export async function muatDataContoh() {
  const [buckets, folders, filesEksis] = await Promise.all([
    ambilSemuaDariStore('buckets'),
    ambilSemuaDariStore('folders'),
    ambilSemuaDariStore('files'),
  ]);

  const cariBucket = (nama) => buckets.find((b) => b.nama === nama);
  const cariFolder = (bId, namaFolder) =>
    folders.find((f) => f.bucketId === bId && f.parentId === null && f.nama === namaFolder);

  const rencanaContoh = [
    // 1. bucket-akademik (4 file)
    {
      bucket: 'bucket-akademik',
      folder: 'Data_Mahasiswa',
      nama: 'Daftar_Mahasiswa_SI_2026.xlsx',
      buatBlob: async () =>
        buatBlobXlsxValid([
          ['NIM', 'Nama Mahasiswa', 'Program Studi', 'Semester'],
          ['231011400101', 'Aulia Putri Maharani', 'Sistem Informasi', 5],
          ['231011400102', 'Dimas Pratama Wijaya', 'Sistem Informasi', 5],
          ['231011400103', 'Nadia Kusuma Wardani', 'Sistem Informasi', 5],
        ]),
    },
    {
      bucket: 'bucket-akademik',
      folder: 'Data_Nilai',
      nama: 'Rekap_Nilai_Cloud_Computing.pdf',
      buatBlob: async () =>
        buatBlobPdfValid('Rekap Nilai Mata Kuliah Cloud Computing', [
          'Semester Ganjil 2026/2027 - Kelas 05SIFE001',
          '1. Aulia Putri Maharani - Nilai Akhir: A (91)',
          '2. Dimas Pratama Wijaya - Nilai Akhir: A (88)',
          '3. Nadia Kusuma Wardani - Nilai Akhir: A- (84)',
        ]),
    },
    {
      bucket: 'bucket-akademik',
      folder: 'Transkrip_Nilai',
      nama: 'Template_Transkrip_Akademik.docx',
      buatBlob: async () =>
        buatBlobDocxValid('Template Transkrip Nilai Akademik', [
          'Universitas Pamulang - Fakultas Ilmu Komputer',
          'Program Studi Sistem Informasi (S1)',
          'Dokumen ini merupakan contoh berkas DOCX valid untuk simulasi Bucket Storage.',
        ]),
    },
    {
      bucket: 'bucket-akademik',
      folder: 'Kartu_Rencana_Studi',
      nama: 'Panduan_Pengisian_KRS.jpg',
      buatBlob: () => buatBlobJpgValid('Panduan KRS Mahasiswa', 'Alur Pengisian Kartu Rencana Studi 2026', '#E8A0B4'),
    },

    // 2. bucket-dosen (3 file)
    {
      bucket: 'bucket-dosen',
      folder: 'Data_Dosen',
      nama: 'Profil_Dosen_Pengampu_SI.pdf',
      buatBlob: async () =>
        buatBlobPdfValid('Direktori Dosen Sistem Informasi', [
          'Koordinator Mata Kuliah Cloud Computing',
          'NIDN: 0412088901 - Bidang Keahlian: Komputasi Awan & Sistem Terdistribusi',
        ]),
    },
    {
      bucket: 'bucket-dosen',
      folder: 'RPS',
      nama: 'RPS_Cloud_Computing_Unpam.docx',
      buatBlob: async () =>
        buatBlobDocxValid('Rencana Pembelajaran Semester (RPS)', [
          'Mata Kuliah: Cloud Computing (3 SKS)',
          'Capaian Pembelajaran: Mahasiswa mampu merancang arsitektur object storage.',
        ]),
    },
    {
      bucket: 'bucket-dosen',
      folder: 'Materi_Pengajaran',
      nama: 'Jadwal_Mengajar_Dosen.xlsx',
      buatBlob: async () =>
        buatBlobXlsxValid([
          ['Hari', 'Jam', 'Mata Kuliah', 'Ruang'],
          ['Senin', '08.00 - 10.30', 'Cloud Computing', 'Lab Cloud 01'],
          ['Rabu', '13.00 - 15.30', 'Arsitektur Enterprise', 'V.502'],
        ]),
    },

    // 3. bucket-materi (4 file)
    {
      bucket: 'bucket-materi',
      folder: 'Modul_Kuliah',
      nama: 'Modul_01_Object_Storage_S3.pdf',
      buatBlob: async () =>
        buatBlobPdfValid('Modul 01: Konsep Object Storage & Bucket', [
          'Perbedaan Block Storage, File Storage, dan Object Storage',
          'Studi Kasus: Amazon S3, Google Cloud Storage, dan Simulasi IndexedDB.',
        ]),
    },
    {
      bucket: 'bucket-materi',
      folder: 'Slide_Presentasi',
      nama: 'Diagram_Arsitektur_Cloud.jpg',
      buatBlob: () => buatBlobJpgValid('Arsitektur Cloud Storage', 'Client -> Storage Service -> IndexedDB Engine', '#CDB4DB'),
    },
    {
      bucket: 'bucket-materi',
      folder: 'Tugas_dan_Latihan',
      nama: 'Soal_UAS_Cloud_Computing.docx',
      buatBlob: async () =>
        buatBlobDocxValid('Lembar Proyek UAS Cloud Computing', [
          'Buat simulasi Bucket Storage dengan fitur Bucket, Folder, Upload, Search, dan Deploy.',
        ]),
    },
    {
      bucket: 'bucket-materi',
      folder: 'Referensi',
      nama: 'Perbandingan_Kuota_Cloud.xlsx',
      buatBlob: async () =>
        buatBlobXlsxValid([
          ['Platform', 'Tipe Layanan', 'Kapasitas Demo'],
          ['Simulasi S3 Unpam', 'IndexedDB Browser', '50 MB / Bucket'],
          ['Amazon S3', 'Object Storage', 'Tak Terbatas'],
        ]),
    },

    // 4. bucket-administrasi (3 file)
    {
      bucket: 'bucket-administrasi',
      folder: 'Surat_Menyurat',
      nama: 'Surat_Tugas_Praktikum_Lab.docx',
      buatBlob: async () =>
        buatBlobDocxValid('Surat Tugas Laboratorium Komputer', [
          'Nomor: 042/FASILKOM-UNPAM/XII/2026',
          'Penugasan pengelolaan repositori dokumen akademik berbasis cloud.',
        ]),
    },
    {
      bucket: 'bucket-administrasi',
      folder: 'Laporan_Keuangan',
      nama: 'Anggaran_Infrastruktur_Lab.xlsx',
      buatBlob: async () =>
        buatBlobXlsxValid([
          ['Komponen', 'Anggaran (Rp)', 'Status'],
          ['Hosting Statis Publik', 0, 'Gratis Tier'],
          ['Domain Akademik', 250000, 'Disetujui'],
        ]),
    },
    {
      bucket: 'bucket-administrasi',
      folder: 'Dokumen_Kebijakan',
      nama: 'SOP_Penyimpanan_Akademik.pdf',
      buatBlob: async () =>
        buatBlobPdfValid('SOP Penyimpanan Dokumen Cloud', [
          '1. Gunakan format PDF, DOCX, XLSX, atau JPG.',
          '2. Batas maksimal ukuran per berkas adalah 20 MB.',
          '3. Kuota tiap bucket dibatasi 50 MB.',
        ]),
    },

    // 5. bucket-arsip (3 file)
    {
      bucket: 'bucket-arsip',
      folder: 'Arsip_Semester_Lalu',
      nama: 'Rekap_Kehadiran_2025.xlsx',
      buatBlob: async () =>
        buatBlobXlsxValid([
          ['Kelas', 'Pertemuan', 'Rata-rata Hadir'],
          ['05SIFE001', 14, '96%'],
          ['05SIFE002', 14, '94%'],
        ]),
    },
    {
      bucket: 'bucket-arsip',
      folder: 'Arsip_Wisuda',
      nama: 'Daftar_Yudisium_SI_2025.pdf',
      buatBlob: async () =>
        buatBlobPdfValid('Arsip Daftar Yudisium Sistem Informasi', [
          'Periode Wisuda Tahun Akademik 2025/2026',
          'Total Lulusan Terverifikasi: 148 Mahasiswa.',
        ]),
    },
    {
      bucket: 'bucket-arsip',
      folder: 'Arsip_Surat_Lama',
      nama: 'Dokumentasi_Seminar_Cloud.jpg',
      buatBlob: () => buatBlobJpgValid('Dokumentasi Seminar Cloud', 'Arsip Kegiatan Mahasiswa Sistem Informasi Unpam', '#B8E0D2'),
    },
  ];

  let jumlahDitambahkan = 0;

  for (const item of rencanaContoh) {
    const b = cariBucket(item.bucket);
    if (!b) continue;

    const f = cariFolder(b.id, item.folder);
    const targetFolderId = f ? f.id : null;

    // Lewati jika file bernama sama sudah ada di folder tersebut
    const sudahAda = filesEksis.some(
      (fl) => fl.bucketId === b.id && (fl.folderId || null) === targetFolderId && fl.nama === item.nama
    );
    if (sudahAda) continue;

    const blob = await item.buatBlob();
    const fileContoh = new File([blob], item.nama, { type: blob.type });
    await unggahFile(b.id, targetFolderId, fileContoh);
    jumlahDitambahkan += 1;
  }

  return jumlahDitambahkan;
}

/**
 * Menghapus seluruh isi IndexedDB lalu menginisialisasi ulang 5 bucket + folder default.
 */
export async function resetSemuaData() {
  const db = await bukaDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['buckets', 'folders', 'files', 'meta'], 'readwrite');
    tx.objectStore('buckets').clear();
    tx.objectStore('folders').clear();
    tx.objectStore('files').clear();
    tx.objectStore('meta').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal mereset seluruh data.'));
  });

  await isiDataAwalDefault();
}
