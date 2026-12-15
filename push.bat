@echo off
setlocal

echo ==================================================
echo   Push Bucket Storage ke GitHub (Windows)
echo ==================================================
echo.

set /p REPO_URL=Masukkan URL Repository GitHub (contoh: https://github.com/username/bucket-storage-uas.git): 

if "%REPO_URL%"=="" (
  echo Error: URL repository tidak boleh kosong.
  pause
  exit /b 1
)

if not exist ".git" (
  echo Menginisialisasi repository Git...
  git init
)

echo Menambahkan seluruh file ke staging...
git add .

echo Membuat commit...
git commit -m "Initial commit: Bucket Storage UAS Cloud Computing"

echo Mengatur branch utama ke main...
git branch -M main

git remote get-url origin >nul 2>&1
if %errorlevel%==0 (
  echo Memperbarui remote origin...
  git remote set-url origin "%REPO_URL%"
) else (
  echo Menambahkan remote origin...
  git remote add origin "%REPO_URL%"
)

echo Mengirim kode ke GitHub...
git push -u origin main

if %errorlevel% neq 0 (
  echo.
  echo Terjadi kendala saat push. Periksa koneksi internet, URL repository, atau Personal Access Token Anda.
  pause
  exit /b 1
)

echo.
echo Selesai! Kode berhasil di-push ke: %REPO_URL%
pause
