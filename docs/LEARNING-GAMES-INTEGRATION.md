# CBS Interactive Learning Games

## Alur penggunaan

1. Tentor membuka menu **Game Edukasi**.
2. Tentor mengisi judul, mata pelajaran, kelas, deskripsi, lalu mengunggah satu file `.html`.
3. File disimpan pada bucket Supabase privat `learning-games`.
4. Game langsung tampil pada menu **Game Belajar** milik akun siswa.
5. Siswa memilih profil siswa yang benar, lalu memainkan game.
6. Setelah selesai, HTML mengirim skor ke halaman CBS melalui `window.parent.postMessage`.
7. CBS mencatat skor pada akun dan profil siswa yang dipilih, lalu memperbarui leaderboard.

Satu akun `ortu` dapat terhubung ke lebih dari satu baris siswa. Karena itu, portal game meminta pemilihan profil siswa sebelum permainan dimulai. Skor tidak dicatat atas nama akun keluarga, tetapi atas nama `siswa.id`.

## Batasan file

- Format yang diterima: `.html` atau `.htm`.
- Ukuran maksimal: 2 MB.
- Gunakan satu file HTML mandiri.
- CSS dan JavaScript sebaiknya ditulis langsung di dalam HTML.
- Gambar boleh menggunakan data URI atau blob URL.
- Pemuatan script, stylesheet, gambar, font, atau API dari internet diblokir oleh Content Security Policy.
- Elemen `iframe`, `object`, `embed`, dan `base` ditolak saat upload.
- Game berjalan di iframe dengan `sandbox="allow-scripts"`, tanpa akses ke origin, cookie, storage, atau DOM halaman CBS.

## Kontrak integrasi JavaScript

CBS mengirim pesan inisialisasi setelah game siap:

```js
window.addEventListener("message", (event) => {
  if (event.data?.type === "CBS_GAME_INIT") {
    // Informasi awal yang boleh digunakan game.
    const studentName = event.data.studentName;
  }
});
```

Ketika permainan selesai, kirim skor akhir sebagai bilangan bulat non-negatif:

```js
function finishGame(finalScore, details = {}) {
  window.parent.postMessage(
    {
      type: "CBS_GAME_FINISHED",
      score: Math.round(finalScore),
      totalQuestions: details.totalQuestions,
      wrongCount: details.wrongCount,
      // Kirim seluruh soal (benar & salah) di `answers` agar tampil lengkap di leaderboard & PDF:
      // [{ number: 1, question: "...", selected_answer: "...", correct_answer: "...", is_correct: true }]
      answers: details.answers,
      mistakes: details.mistakes,
    },
    "*"
  );
}
```

Panggil `finishGame(score)` hanya satu kali setelah hasil akhir dihitung. CBS menerima skor 0 sampai 100.000 dan menghitung durasi dari waktu sesi dimulai di halaman CBS.

## Contoh tombol selesai

```html
<button id="finish">Selesaikan permainan</button>
<script>
  let score = 0;

  // Tambahkan logika permainan Anda di sini.
  // Contoh: score = jumlahJawabanBenar * 10;

  document.getElementById("finish").addEventListener("click", () => {
    window.parent.postMessage(
      { type: "CBS_GAME_FINISHED", score: Math.round(score) },
      "*"
    );
  });
</script>
```

## Leaderboard

- Leaderboard setiap game menampilkan skor terbaik tiap siswa pada game tersebut.
- Leaderboard keseluruhan menjumlahkan skor terbaik siswa pada setiap game.
- Jika skor sama, durasi yang lebih singkat mendapat posisi lebih tinggi.
- Nama siswa dan kelas ditampilkan untuk kebutuhan leaderboard internal CBS.

## Keamanan dan integritas skor

HTML yang diunggah merupakan kode aktif dari tentor. CBS menjalankannya di iframe sandbox terpisah dan membatasi kemampuan jaringan melalui Content Security Policy. File tidak memperoleh akses ke cookie atau DOM portal CBS.

Skor berasal dari JavaScript yang berjalan di browser. Karena itu, sistem ini cocok untuk gamifikasi dan motivasi belajar, bukan ujian berisiko tinggi atau penilaian resmi yang membutuhkan anti-cheat kuat. Jangan gunakan leaderboard sebagai satu-satunya dasar penentuan nilai akademik atau hadiah bernilai tinggi.

## Migrasi database

Jalankan `scripts/migration_learning_games.sql` melalui Supabase SQL Editor setelah migrasi multi-role. Migrasi membuat tabel game, riwayat percobaan, fungsi leaderboard, bucket privat, serta kebijakan Row Level Security dan Storage.
