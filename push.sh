#!/usr/bin/env bash
set -e

echo "=================================================="
echo "  Push Bucket Storage ke GitHub (macOS / Linux)"
echo "=================================================="
echo ""

read -rp "Masukkan URL Repository GitHub (contoh: https://github.com/username/bucket-storage-uas.git): " REPO_URL

if [ -z "$REPO_URL" ]; then
  echo "Error: URL repository tidak boleh kosong."
  exit 1
fi

if [ ! -d ".git" ]; then
  echo "Menginisialisasi repository Git..."
  git init
fi

echo "Menambahkan seluruh file ke staging..."
git add .

if git diff --cached --quiet; then
  echo "Tidak ada perubahan baru untuk di-commit."
else
  echo "Membuat commit..."
  git commit -m "Initial commit: Bucket Storage UAS Cloud Computing"
fi

echo "Mengatur branch utama ke main..."
git branch -M main

if git remote get-url origin >/dev/null 2>&1; then
  echo "Memperbarui remote origin..."
  git remote set-url origin "$REPO_URL"
else
  echo "Menambahkan remote origin..."
  git remote add origin "$REPO_URL"
fi

echo "Mengirim kode ke GitHub..."
git push -u origin main

echo ""
echo "Selesai! Kode berhasil di-push ke: $REPO_URL"
