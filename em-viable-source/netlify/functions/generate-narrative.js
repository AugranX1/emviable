// Netlify Function: generate-narrative
// Menerima data ringkasan EM Viable dari website, memanggil Gemini API
// (Google AI Studio) untuk menyusun narasi, dan mengembalikan hasilnya.
//
// API key dibaca dari Environment Variable "GEMINI_API_KEY" yang diset
// di Netlify (Site configuration > Environment variables) — TIDAK pernah
// ditulis di kode ini, supaya tidak bocor ke publik.
//
// PENTING: setelah mengisi/mengubah environment variable di Netlify,
// WAJIB buka tab Deploys > Trigger deploy > Deploy site supaya nilainya
// benar-benar terbaca oleh function ini. Mengisi variable saja TIDAK
// otomatis membuat situs re-deploy.

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "GEMINI_API_KEY belum diset di Netlify Environment Variables" }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Body request tidak valid" }) };
  }

  const { facilityLabel, monthLabel, classes, stats, prevSummary } = payload;

  const prompt = `Anda adalah QA Apoteker yang menyusun bagian pembahasan untuk dokumen resmi "Pengkajian Trend Data Environment Monitoring (EM) Viable" (No. Formulir QA.FM.156) di sebuah industri farmasi Indonesia, mengacu pada CPOB dan EU GMP Annex 1.

Fasilitas: ${facilityLabel}
Periode: ${monthLabel}
Ringkasan kesimpulan bulan sebelumnya: ${prevSummary || "Tidak ada data bulan sebelumnya."}

Data ringkasan per kelas ruangan (level tertinggi yang tercapai, dan daftar titik yang mencapai Alert/Action/Melebihi Syarat):
${JSON.stringify(stats, null, 2)}

Tulis narasi Bahasa Indonesia formal ala dokumen QA farmasi, mengacu pada data di atas dan mengaitkan dengan kondisi bulan sebelumnya bila relevan. Jangan mengarang angka yang tidak ada di data.

Balas HANYA dengan JSON valid (tanpa markdown, tanpa teks lain) dengan struktur persis:
{
  "perKelas": { "<KODE_KELAS>": "narasi hasil, tren, dan kesimpulan untuk kelas ini (2-4 kalimat)", ... satu entri untuk tiap kelas berikut: ${classes.join(", ")} },
  "kesimpulanUmum": "3-5 kalimat kesimpulan umum seluruh kelas pada periode ini",
  "kesanUmum": "1-2 kalimat kesan umum kondisi lingkungan fasilitas ini",
  "observasiKritis": "poin-poin observasi kritis, atau 'Tidak ada observasi kritis pada periode ini.' jika semua terkendali",
  "tindakLanjut": "tindak lanjut yang disarankan, atau 'Tidak diperlukan tindak lanjut khusus.' jika semua terkendali",
  "rekomendasiAkhir": "1-2 kalimat rekomendasi akhir/status kualifikasi lingkungan periode ini"
}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      return { statusCode: 502, body: JSON.stringify({ error: data.error?.message || "Gemini API error" }) };
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(text);
    return { statusCode: 200, body: JSON.stringify(parsed) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: String(err) }) };
  }
}
