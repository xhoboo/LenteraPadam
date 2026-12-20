# Lentera Padam

Web untuk memainkan Lentera Padam: 4 sampai 20 pemain, 1 narator manusia. Dimainkan tatap muka: web memandu narator dan menampilkan teks di HP pemain, sedangkan debat dan vote dilakukan langsung.

| Layanan | Tugasnya |
|---|---|
| GitHub | Menyimpan kode |
| Vercel | Halaman web (`public/`) dan server game (`api/`) |
| Supabase | Menyimpan ruang, dan memberi kabar ke semua HP saat ada perubahan |

## Memasang di internet

### 1. Supabase
1. Buat proyek baru. Pilih wilayah **Singapore**, supaya dekat dengan server game di Vercel. Biarkan **Data API** menyala.
2. Buka **SQL Editor**, tempel seluruh isi `supabase/schema.sql`, lalu **Run**.
3. Buka **Settings > API Keys**. Kamu butuh *Project URL*, *publishable key*, dan *secret key* di langkah 3.

### 2. GitHub
Buat repository kosong (Private tidak apa-apa), lalu push folder ini ke sana.

### 3. Vercel
1. **Add New > Project**, lalu pilih repository tadi. Pengaturan build sudah ada di `vercel.json`.
2. Isi **Environment Variables**:

   | Nama | Isi |
   |---|---|
   | `SUPABASE_URL` | Project URL, misalnya `https://xxxx.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
   | `SUPABASE_SECRET_KEY` | `sb_secret_...` |

3. Tekan **Deploy**.

### 4. Cek
Buka `https://alamat-webmu.vercel.app/api/cek`. Semuanya harus `true`.

| Yang `false` | Yang perlu dicek |
|---|---|
| `SUPABASE_...` | Environment Variables di Vercel. Setelah mengubahnya, deploy ulang |
| `database` | `schema.sql` belum dijalankan, secret key salah, atau proyek Supabase sedang dijeda |
| `realtime` | Realtime dimatikan di pengaturan Supabase |
| `rahasia_tertutup` | Publishable key salah, atau `schema.sql` perlu dijalankan ulang |

**Secret key bisa membuka semua isi ruang, termasuk peran pemain.** Simpan hanya di Vercel. Jangan menaruhnya di GitHub atau mengirimnya ke siapa pun.

Setelah terpasang, tiap perubahan yang di-push ke GitHub otomatis dipasang oleh Vercel. Proyek Supabase gratis dijeda kalau seminggu tidak dipakai; aktifkan lagi dari dashboard Supabase.

## Mencoba di komputer sendiri

Butuh Node 20 ke atas. Tidak ada yang perlu di-install, dan Supabase tidak diperlukan.

    node server.js

Buka http://localhost:3000. Alamat untuk HP di Wi-Fi yang sama muncul di terminal. Kalau HP tidak bisa membuka, port 3000 perlu diizinkan di Windows Firewall.

Mencoba sendirian: buat ruang di satu tab, lalu buka `http://localhost:3000/?k=KODE&baru` di tab lain untuk tiap pemain (minimal 5). Cara `&baru` juga berlaku di versi online.

Melihat semua layar sekaligus: buka `/debug` (misalnya https://lenterapadam.vercel.app/debug). Isinya semua layar narator dan pemain dalam tiap keadaan, dibuat dengan memainkan beberapa cerita contoh memakai aturan game yang asli (`lib/debug.js`). Tiap layar punya kode seperti `N-12`, jadi mudah disebut saat minta perbaikan.

## Cara pakai

1. Narator menekan **Buat Ruang Sebagai Narator**, lalu membagikan kode 4 huruf.
2. Pemain memasukkan kode dan nama, lalu menekan **Siap**. Sambil menunggu, HP pemain menampilkan Karakter Singkat.
3. Narator memilih level, atau **Atur Sendiri** untuk menentukan jumlah pemain, karakter, dan kedoknya. Lalu **Terapkan**: pengaturannya muncul di HP pemain. Setelah itu **Bagikan Karakter** (terkunci sampai pengaturan terbaru diterapkan).
4. Malam: narator memanggil karakter yang tampil di layarnya dan mengklik orang yang ditunjuk pemain itu. Jawabannya muncul di HP pemain, kecuali Pemburu Jejak: narator menyampaikan jawabannya langsung.
5. Siang: semua HP menampilkan siapa yang mati dan kubunya. Setelah debat, narator membuka vote, menghitung, lalu mengklik siapa yang mati.

Pemain tidak menekan apa pun selama permainan, kecuali arwah yang memilih kutukan. Kalau ada yang lupa karakternya, narator membuka **Pemain**, lalu mengklik namanya.

Kalau HP pemain terputus, buka lagi tautannya. Kalau ganti HP, masuk dengan nama yang sama dan narator mengizinkan.
Ruang dihapus saat narator menekan **Kembali** di ruang tunggu, atau setelah 12 jam tidak dipakai.

## Isi folder

| File | Isi |
|---|---|
| `public/roles.js` | Karakter, pengacak susunan seimbang beserta bobot tiap karakter, teks narator |
| `public/app.js`, `style.css` | Tampilan |
| `public/cara-bermain.*`, `public/karakter.*` | Halaman Cara Bermain dan Karakter Wiki |
| `public/live.js` | Sambungan ke Supabase Realtime |
| `lib/engine.js` | Aturan game |
| `lib/rooms.js` | Hak akses, dan apa yang boleh dilihat tiap orang |
| `lib/debug.js`, `public/debug.*` | Halaman `/debug` berisi semua layar |
| `lib/api.js` | Menangani permintaan dari HP, termasuk yang datang bersamaan |
| `lib/store-*.js` | Penyimpanan: Supabase, atau memori untuk mode lokal |
| `api/` | Pintu masuk di Vercel |
| `supabase/schema.sql` | Tabel dan izin database |
| `server.js` | Server untuk mode lokal |
| `dev/`, `test/` | Tiruan Supabase dan tes |

Tes: `node --test`
