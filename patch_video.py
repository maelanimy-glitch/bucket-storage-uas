#!/usr/bin/env python3
"""
patch_video.py - Menambah dukungan upload VIDEO (MP4, WEBM, MOV, MKV, AVI)
pada aplikasi Bucket Storage dan menaikkan batas ukuran file/kuota.

Letakkan di folder project (yang berisi index.html), lalu jalankan:
  python patch_video.py

Aman dijalankan berulang kali. Cadangan file dibuat dengan akhiran .bak
"""
import os
import re
import sys
import shutil

BASE = os.path.dirname(os.path.abspath(__file__))
P_UTILS = os.path.join(BASE, "js", "utils.js")
P_STORAGE = os.path.join(BASE, "js", "storage-service.js")
P_GITIGNORE = os.path.join(BASE, ".gitignore")

MAKS_FILE_MB = 100      # batas ukuran per file
KUOTA_BUCKET_MB = 500   # kuota per bucket

PERUBAHAN_UTILS = [
    (
        "export const EKSTENSI_DIIZINKAN = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg'];",
        "export const EKSTENSI_DIIZINKAN = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'mp4', 'webm', 'mov', 'mkv', 'avi'];",
    ),
    (
        "jpeg: 'image/jpeg',",
        "jpeg: 'image/jpeg',\n"
        "  mp4: 'video/mp4',\n"
        "  webm: 'video/webm',\n"
        "  mov: 'video/quicktime',\n"
        "  mkv: 'video/x-matroska',\n"
        "  avi: 'video/x-msvideo',",
    ),
    (
        "if (ext === 'xlsx') return 'xlsx';",
        "if (ext === 'xlsx') return 'xlsx';\n"
        "  if (['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) return 'video';",
    ),
    (
        "Hanya PDF, DOCX, XLSX, dan JPG/JPEG yang diizinkan.",
        "Hanya PDF, DOCX, XLSX, JPG/JPEG, dan video (MP4, WEBM, MOV, MKV, AVI) yang diizinkan.",
    ),
]


def baca(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        teks = f.read()
    return teks.replace("\r\n", "\n"), "\r\n" in teks


def tulis(path, teks, crlf):
    if crlf:
        teks = teks.replace("\n", "\r\n")
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(teks)


def gagal(pesan):
    print("\n[GAGAL] " + pesan)
    print("Tidak ada file yang diubah. Kirim pesan ini ke Claude.")
    sys.exit(1)


def main():
    for p in (P_UTILS, P_STORAGE):
        if not os.path.isfile(p):
            gagal(f"File tidak ditemukan: {p}\nPastikan patch_video.py ada di folder yang berisi index.html.")

    # ---------- utils.js ----------
    utils, utils_crlf = baca(P_UTILS)
    utils_sudah = "'mkv'" in utils
    if not utils_sudah:
        for lama, _ in PERUBAHAN_UTILS:
            n = utils.count(lama)
            if n != 1:
                gagal(f"Bagian di js/utils.js tidak ditemukan tepat 1 kali (ditemukan {n}x):\n  {lama[:80]}")
        for lama, baru in PERUBAHAN_UTILS:
            utils = utils.replace(lama, baru, 1)

    # ---------- storage-service.js (batas ukuran) ----------
    storage, storage_crlf = baca(P_STORAGE)
    pola_file = re.compile(r"(MAKS_UKURAN_FILE_MB\s*=\s*)(\d+)")
    pola_kuota = re.compile(r"(KUOTA_BUCKET_MB\s*=\s*)(\d+)")
    cocok_file = pola_file.search(storage)
    cocok_kuota = pola_kuota.search(storage)
    storage_baru = storage
    catatan = []
    if cocok_file:
        storage_baru = pola_file.sub(lambda m: m.group(1) + str(MAKS_FILE_MB), storage_baru, count=1)
    else:
        catatan.append(f"MAKS_UKURAN_FILE_MB tidak ditemukan. Ubah manual menjadi {MAKS_FILE_MB}.")
    if cocok_kuota:
        storage_baru = pola_kuota.sub(lambda m: m.group(1) + str(KUOTA_BUCKET_MB), storage_baru, count=1)
    else:
        catatan.append(f"KUOTA_BUCKET_MB tidak ditemukan. Ubah manual menjadi {KUOTA_BUCKET_MB}.")

    # ---------- tulis ----------
    if not utils_sudah:
        shutil.copyfile(P_UTILS, P_UTILS + ".bak")
        tulis(P_UTILS, utils, utils_crlf)
    if storage_baru != storage:
        shutil.copyfile(P_STORAGE, P_STORAGE + ".bak")
        tulis(P_STORAGE, storage_baru, storage_crlf)

    isi_ignore = ""
    if os.path.isfile(P_GITIGNORE):
        isi_ignore, _ = baca(P_GITIGNORE)
    if "*.bak" not in isi_ignore:
        with open(P_GITIGNORE, "a", encoding="utf-8", newline="\n") as f:
            if isi_ignore and not isi_ignore.endswith("\n"):
                f.write("\n")
            f.write("*.bak\n")

    print("\n[BERHASIL]")
    print(" - js/utils.js           : " + ("sudah mendukung video" if utils_sudah else "format video ditambahkan"))
    if storage_baru != storage:
        print(f" - js/storage-service.js : batas diubah (per file {MAKS_FILE_MB} MB, kuota {KUOTA_BUCKET_MB} MB per bucket)")
    for c in catatan:
        print(" ! " + c)
    if "validasiFormatFile" not in storage:
        print(" ! storage-service.js tampaknya tidak memakai validasiFormatFile dari utils.js.")
        print("   Kalau video masih ditolak, kirim isi js/storage-service.js ke Claude.")
    print("\nLangkah berikutnya: salin app.js dan style.css yang baru, lalu tekan Ctrl + F5 di browser.")


if __name__ == "__main__":
    main()