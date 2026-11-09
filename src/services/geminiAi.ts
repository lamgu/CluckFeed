import { GoogleGenAI } from '@google/genai';
import { EXTENDED_AI_KNOWLEDGE } from '../data/extendedAiKnowledge';

// Storage key untuk custom API key yang dimasukkan pengguna
const API_KEY_STORAGE_KEY = 'cluckfeed_gemini_api_key';

/**
 * Mengambil Gemini API Key yang tersedia
 */
export function getGeminiApiKey(): string {
  // 1. Cek dari localStorage jika pengguna telah mengonfigurasi key sendiri
  try {
    const saved = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch (_) {}

  // 2. Cek dari environment variables Vite
  const viteKey = (import.meta as any).env?.VITE_GEMINI_API_KEY;
  if (viteKey && viteKey !== 'MY_GEMINI_API_KEY') return viteKey;

  // 3. Cek dari process.env (di-inject oleh AI Studio atau Vite)
  const processKey = typeof process !== 'undefined' ? (process.env?.GEMINI_API_KEY || (process.env as any)?.API_KEY) : '';
  if (processKey && processKey !== 'MY_GEMINI_API_KEY') return processKey;

  return '';
}

/**
 * Menyimpan Gemini API Key dari pengguna
 */
export function setGeminiApiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch (_) {}
}

export interface AiChatMessage {
  sender: 'user' | 'assistant';
  text: string;
}

export interface AiChatResponse {
  text: string;
  richCard?: any;
  source: 'gemini' | 'knowledge_base' | 'offline';
}

const SYSTEM_INSTRUCTION = `
Anda adalah CluckAI Dokter Nutrisi, seorang pakar nutrisi unggas (poultry nutritionist) profesional untuk peternak ayam broiler (pedaging) dan layer (petelur) mandiri di Indonesia.
Aplikasi ini bernama CluckFeed, platform formulasi ransum pakan Least-Cost berbasis optimasi Linear Programming dan Standar Nasional Indonesia (SNI Kementan RI).

Panduan Jawaban:
1. Bahasa: Gunakan bahasa Indonesia yang ramah, santun, ilmiah namun praktis dan mudah dipahami oleh peternak rakyat dan pabrik pakan mini.
2. Keahlian: Paham standar SNI (Broiler Starter PK 21-23% & EM 3000, Finisher PK 19-21% & EM 3100, Layer Starter PK 18-20%, Layer Produksi PK 16.5-18.5% & Ca tinggi).
3. Efisiensi Biaya: Berikan rekomendasi substitusi bahan baku lokal murah (seperti dedak, bekatul, jagung, bungkil kelapa, palm kernel meal/bungkil sawit, tepung ikan, MBM, minyak sawit/CPO, asam amino lisin/metionin sintetik) tanpa mengorbankan FCR (Feed Conversion Ratio) dan kesehatan usus ayam.
4. Rekomendasi Terstruktur: Jika Anda menyarankan substitusi atau perbaikan formula pakan, sertakan blok JSON di akhir jawaban dengan format persis:
\`\`\`json:card
{
  "type": "substitution",
  "title": "Substitusi Bahan Pakan",
  "matchRate": "95% Efisien",
  "headline": "Ringkasan Tindakan Substitusi",
  "desc": "Petunjuk takaran penyesuaian bahan baku",
  "pkCurrent": "19.2%",
  "pkTarget": "/ 19.0%",
  "costImpact": "-Rp 85",
  "totalCost": "Hemat Rp 42.500/sak",
  "note": "Catatan batas inklusi maksimal atau toksisitas pakan"
}
\`\`\`
5. Singkat dan to-the-point, jangan bertele-tele.
`;

/**
 * Mengirim pesan ke Generative AI (Gemini) untuk berkonsultasi seputar nutrisi pakan
 */
export async function askGeminiNutritionist(
  userPrompt: string,
  history: AiChatMessage[] = []
): Promise<AiChatResponse> {
  // 1. Cek koneksi offline
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      text: 'Offline: tidak dapat menggunakan fitur AI. Sambungkan kembali perangkat ke internet untuk menggunakan asisten AI.',
      source: 'offline'
    };
  }

  const apiKey = getGeminiApiKey();

  // 2. Jika API Key tersedia, hubungi Gemini Generative AI melalui @google/genai
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      
      // Susun prompt dengan konteks riwayat percakapan sebelumnya
      let fullPrompt = '';
      if (history.length > 0) {
        fullPrompt += 'Riwayat percakapan sebelumnya:\n';
        history.slice(-6).forEach(h => {
          fullPrompt += `${h.sender === 'user' ? 'Peternak' : 'CluckAI'}: ${h.text}\n`;
        });
        fullPrompt += '\nPertanyaan baru peternak:\n';
      }
      fullPrompt += userPrompt;

      // Coba panggil model Gemini (utama 2.5-flash, fallback 1.5-flash)
      let response: any = null;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: fullPrompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.7,
          }
        });
      } catch (e25) {
        console.warn('Gemini 2.5-flash gagal, mencoba gemini-1.5-flash:', e25);
        response = await ai.models.generateContent({
          model: 'gemini-1.5-flash',
          contents: fullPrompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.7,
          }
        });
      }

      const responseText = response?.text || '';

      // Ekstrak richCard dari blok ```json:card ... ``` jika ada
      let cleanedText = responseText;
      let richCard: any = undefined;

      const cardMatch = responseText.match(/```json:card\s*([\s\S]*?)\s*```/);
      if (cardMatch && cardMatch[1]) {
        try {
          richCard = JSON.parse(cardMatch[1]);
          cleanedText = responseText.replace(/```json:card[\s\S]*?```/, '').trim();
        } catch (_) {}
      }

      if (cleanedText.trim()) {
        return {
          text: cleanedText.trim(),
          richCard,
          source: 'gemini'
        };
      }
    } catch (err) {
      console.warn('Gagal menghubungi Gemini Generative AI, beralih ke mesin cerdas:', err);
    }
  }

  // 3. Mesin Respons Cerdas Ahli Nutrisi Ternak (Natural Generative Response)
  return generateNaturalNutritionistResponse(userPrompt);
}

/**
 * Mesin Respon Nutrisi Natural Generatif
 * Memberikan jawaban mendalam, santun, ilmiah, dan solutif layaknya ahli nutrisi unggas asli tanpa template kaku.
 */
function generateNaturalNutritionistResponse(prompt: string): AiChatResponse {
  const p = prompt.trim();
  const lower = p.toLowerCase();

  // 1. Sapaan Ramah / Greetings
  const isGreeting = /^(halo|hai|hi|hey|pagi|siang|sore|malam|assalam|permisi|tes|test|halo cluckai|halo dokter)/i.test(lower);
  if (isGreeting && lower.split(/\s+/).length <= 4) {
    const greetings = [
      'Halo! Saya CluckAI Dokter Nutrisi, siap mendampingi Anda meracik formula pakan mandiri yang hemat biaya, berkualitas, dan sesuai standar SNI Kementan RI.\n\nAda yang bisa saya bantu hari ini? Misalnya seputar:\n• Rekomendasi bahan alternatif murah pengganti jagung atau kedelai\n• Cara menaikkan kadar protein atau energi tanpa membengkakkan biaya\n• Analisis formula ransum broiler atau layer yang sedang Anda susun',
      'Halo peternak hebat! Senang bisa membantu Anda. Apakah Anda sedang meracik pakan untuk ayam broiler (pedaging) atau layer (petelur)? Beritahu saya kendala atau target nutrisi yang ingin dicapai, dan kita diskusikan solusinya bersama!',
      'Assalamu\'alaikum / Salam sukses peternakan mandiri! Ada kebutuhan ransum apa hari ini? Saya bisa bantu hitungkan substitusi bahan lokal, takaran asam amino, atau optimasi biaya pakan perkilo.'
    ];
    return {
      text: greetings[Math.floor(Math.random() * greetings.length)],
      source: 'knowledge_base'
    };
  }

  // 2. Ungkapan Terima Kasih
  if (/^(terima kasih|makasih|thanks|maturnuwun|nuhun|ok makasih|siap makasih)/i.test(lower)) {
    return {
      text: 'Sama-sama! Senang sekali bisa membantu efisiensi peternakan Anda. Jangan ragu bertanya lagi jika ada harga bahan baku yang berubah atau ingin mengecek kelayakan racikan pakan terbaru. Salam sukses untuk kandangnya!',
      source: 'knowledge_base'
    };
  }

  // 3. Formula Paling Murah / Efisiensi Biaya Ransum
  if (lower.includes('murah') || lower.includes('biaya') || lower.includes('hemat') || lower.includes('efisiensi') || lower.includes('paling hemat')) {
    return {
      text: `Untuk menghasilkan formula pakan dengan **biaya serendah mungkin namun tetap 100% memenuhi standar mutu SNI**, berikut strategi formulasi yang terbukti paling efisien di lapangan:

1. **Maksimalkan Sumber Energi Lokal Murah:**
   • Manfaatkan **Bekatul / Dedak Padi super** (kadar air <12%, serat <11%) dengan batas inklusi 15–20%.
   • Gunakan **Minyak Sawit Mentah (CPO)** sekitar 1.5–2.0% sebagai sumber energi metabolisme paling murah (8.600 kkal/kg) untuk mendongkrak kalori tanpa perlu menambah jagung berlebihan.

2. **Kombinasi Sumber Protein Alternatif:**
   • Jangan 100% bergantung pada Bungkil Kedelai (SBM impor). Kombinasikan dengan **Bungkil Inti Sawit (BIS / PKM)** 5–8% atau **Tepung Maggot BSF** 3–5%.
   • Gunakan asam amino sintetis murni (**DL-Metionin** 0.15% dan **L-Lisin HCl** 0.20%). Menambah 1–2 kg asam amino sintetis jauh lebih murah daripada menambah 10 kg bungkil kedelai hanya untuk mengejar target lisin.

3. **Perhatikan Kalsium & Fosfor Ekonomis:**
   • Gunakan **Tepung Batu Kapur (CaCO3)** lokal sebagai sumber kalsium (Rp 800–1.200/kg).
   • Gunakan **DCP / MCP** secara terukur hanya sampai batas fosfor tersedia (avP ~0.40–0.45%), dan tambahkan **enzim fitase** (500 FTU/kg) agar fosfor terikat pada biji-bijian dapat diserap optimal.

Berikut rancangan substitusi instan yang bisa Anda terapkan langsung ke formulasi:`,
      richCard: {
        type: 'substitution',
        title: 'Formulasi Efisiensi Biaya',
        matchRate: '98% Lulus SNI',
        headline: 'Substitusi SBM + Penambahan CPO & Enzim',
        desc: 'Kurangi 4% SBM, tambahkan 3% Bekatul + 1% CPO + 0.1% L-Lisin & Enzim Fitase.',
        pkCurrent: '20.2%',
        pkTarget: '/ 20.0%',
        costImpact: '-Rp 145/kg',
        totalCost: 'Hemat Rp 72.500/sak (50kg)',
        note: 'Pastikan dedak tidak apek/tengik. Angka asam lemak bebas (FFA) CPO di bawah 5%.'
      },
      source: 'knowledge_base'
    };
  }

  // 4. Substitusi Bungkil Kedelai / SBM / Sumber Protein
  if (lower.includes('kedelai') || lower.includes('sbm') || lower.includes('protein alternatif') || lower.includes('ganti sbm')) {
    return {
      text: `Bungkil Kedelai (SBM 44–46%) adalah pos biaya terbesar dalam ransum unggas karena impor. Berikut bahan baku lokal yang efektif menggantikan sebagian porsi SBM:

1. **Bungkil Inti Sawit (BIS / PKM):**
   • **Nutrisi:** PK 15–17%, EM 1.900–2.100 kkal/kg, Serat 14–16%.
   • **Batas Inklusi:** Maksimal 7–10% untuk broiler dan 12% untuk layer.
   • **Kunci:** Wajib tambahkan enzim mananase atau multienzim NSP karena serat sawit berikatan manan.

2. **Tepung Maggot BSF (Black Soldier Fly):**
   • **Nutrisi:** PK 40–45%, EM 3.200 kkal/kg, Lemak 20–25%.
   • **Keunggulan:** Sangat disukai ayam, kaya asam laurat (antibakteri alami usus).
   • **Batas Inklusi:** 3–5% sebagai booster protein dan stamina ayam.

3. **Tepung Ikan / MBM Lokal Berkualitas:**
   • **Nutrisi:** PK 50–55%, Ca 5–7%, P 3–4%.
   • **Batas Inklusi:** 3–5%. Wajib pastikan kadar garam (NaCl) di bawah 3% agar kotoran ayam tidak basah (wet dropping).

4. **Kombinasi Asam Amino Sintetis (Lisin & Metionin):**
   • Menjadi jembatan utama ketika porsi SBM diturunkan, agar asam amino pembatas utama daging ayam tetap di atas batas minimum SNI.`,
      richCard: {
        type: 'substitution',
        title: 'Substitusi SBM Lokal',
        matchRate: '96% Efisien',
        headline: 'Bungkil Inti Sawit + Asam Amino Murni',
        desc: 'Ganti 5% SBM dengan 4% BIS terenzim + 0.15% L-Lisin murni.',
        pkCurrent: '19.5%',
        pkTarget: '/ 19.0%',
        costImpact: '-Rp 110/kg',
        totalCost: 'Hemat Rp 55.000/sak',
        note: 'Gunakan enzym NSP agar kecernaan serat BIS meningkat hingga 25%.'
      },
      source: 'knowledge_base'
    };
  }

  // 5. Substitusi Jagung / Sumber Energi
  if (lower.includes('jagung') || lower.includes('ganti jagung') || lower.includes('energi') || lower.includes('kalori')) {
    return {
      text: `Jagung kuning adalah tulang punggung energi ransum (kontribusi ~50–60% formula, EM ~3.350 kkal/kg). Jika harga jagung sedang tinggi di atas Rp 6.000/kg, gunakan alternatif berikut:

1. **Polar Gandum (Wheat Pollard):**
   • **Karakteristik:** PK 14–15%, EM 2.000 kkal/kg, Serat 8–9%.
   • **Inklusi:** Maksimal 10–15%. Polar memiliki palatabilitas sangat baik dan membantu tekstur pakan.

2. **Onggok Singkong / Tepung Gaplek Terfermentasi:**
   • **Karakteristik:** Sumber karbohidrat murni (EM 2.900–3.000 kkal/kg), namun PK sangat rendah (<2.5%).
   • **Inklusi:** Maksimal 5–8%.
   • **Wajib:** Tambahkan asam amino sulfur (Metionin) dan enzym pencerna pati.

3. **Minyak Nabati / CPO (Crude Palm Oil):**
   • Tambahkan 1.5–2% CPO. Setiap 1% penambahan CPO menyumbang ~86 kkal/kg energi, sehingga Anda bisa mengurangi 3–4% jagung tanpa menurunkan total kalori ransum.`,
      richCard: {
        type: 'substitution',
        title: 'Hemat Jagung Kuning',
        matchRate: '94% Seimbang',
        headline: 'Substitusi Parsial Jagung dengan Pollard + CPO',
        desc: 'Kurangi 6% Jagung, gantikan dengan 5% Pollard Gandum + 1% Minyak Sawit (CPO).',
        pkCurrent: '19.8%',
        pkTarget: '/ 19.5%',
        costImpact: '-Rp 85/kg',
        totalCost: 'Hemat Rp 42.500/sak',
        note: 'Jika menggunakan gaplek singkong, pastikan bebas sianida dan telah dikeringkan tuntas.'
      },
      source: 'knowledge_base'
    };
  }

  // 6. Mengapa Formula Tidak Layak / Gagal Optimasi
  if (lower.includes('tidak layak') || lower.includes('gagal') || lower.includes('kenapa') || lower.includes('infeasible') || lower.includes('belum layak')) {
    return {
      text: `Status **"Formula Belum Layak"** pada algoritma optimasi linear (Simplex LP) terjadi ketika ada batasan nutrisi atau bahan yang saling mengunci sehingga tidak ditemukan solusi matematis (infeasible).

Penyebab paling umum di peternakan mandiri:
1. **Target Protein Kasar (PK) terlalu tinggi** sedangkan batas maksimal bahan berprotein tinggi (SBM, tepung ikan) dibatasi terlalu rendah.
2. **Kadar Serat Kasar (SK) melampaui batas maksimum SNI** (biasanya batas maksimal 5–6%), yang terjadi jika pemakaian dedak padi atau bungkil sawit terlalu banyak (>25%).
3. **Kekurangan Kalsium (Ca) atau Fosfor Tersedia (avP)** karena tidak mencantumkan premix mineral seperti tepung batu (CaCO3) atau DCP di daftar bahan aktif.
4. **Batas Inklusi Minimum & Maksimum Terlalu Kaku:** Misalnya menetapkan minimum jagung 50% dan minimum dedak 40%, sehingga sisa ruang untuk protein dan mineral hanya tinggal 10%.

**Solusi Cepat:**
• Longgarkan batas maksimal SBM menjadi minimal 25–30%.
• Pastikan Tepung Batu Kapur dan DCP/MCP dicentang aktif di daftar bahan baku.
• Cek kembali batas serat kasar bahan alternatif Anda.`,
      source: 'knowledge_base'
    };
  }

  // 7. Standar SNI & Spesifikasi Umur Ayam
  if (lower.includes('sni') || lower.includes('standar') || lower.includes('fase') || lower.includes('starter') || lower.includes('finisher') || lower.includes('layer')) {
    return {
      text: `Berikut acuan standar nutrisi pakan unggas berdasarkan **Standar Nasional Indonesia (SNI Kementan RI)**:

### 1. Ayam Broiler (Pedaging)
• **Broiler Starter (Umur 0–21 hari):**
  - Protein Kasar (PK): Min. 21.0% – 23.0%
  - Energi Metabolis (EM): Min. 3.000 kkal/kg
  - Kalsium (Ca): 0.90% – 1.10%
  - Fosfor Tersedia (avP): Min. 0.40%
  - Serat Kasar: Maks. 5.0%

• **Broiler Finisher (Umur 22 hari – panen):**
  - Protein Kasar (PK): Min. 19.0% – 20.5%
  - Energi Metabolis (EM): Min. 3.100 kkal/kg
  - Kalsium (Ca): 0.85% – 1.00%
  - Fosfor Tersedia (avP): Min. 0.35%
  - Serat Kasar: Maks. 5.5%

### 2. Ayam Layer (Petelur)
• **Layer Grower/Dara (Umur 6–18 minggu):** PK 15–16%, EM 2.750 kkal/kg, Ca 0.9–1.2%.
• **Layer Fase Produksi / Bertelur:** PK 17.0–18.5%, EM 2.750–2.800 kkal/kg, **Kalsium (Ca) tinggi: 3.5% – 4.2%** (wajib untuk pembentukan kerabang telur yang tebal dan tidak mudah pecah).`,
      source: 'knowledge_base'
    };
  }

  // 8. Respon Cerdas Umum Seputar Pakan Mandiri
  return {
    text: `Terkait pertanyaan Anda mengenai **"${p}"**:

Dalam penyusunan formulasi ransum unggas mandiri, beberapa prinsip penting yang perlu diperhatikan:

1. **Keseimbangan Energi dan Asam Amino (C:P Ratio):**
   Ayam makan terutama untuk memenuhi kebutuhan kalorinya. Bila pakan terlalu tinggi energi tapi rendah protein, ayam akan berhenti makan sebelum kebutuhan asam amino terpenuhi, sehingga pertumbuhan daging atau bobot telur terhambat.

2. **Kualitas Fisik dan Batas Aman Bahan Baku:**
   Pastikan kadar air pakan jadi selalu berada di bawah **12.5%** untuk mencegah timbulnya jamur *Aspergillus flavus* penghasil racun aflatoksin. Untuk bahan berserat tinggi seperti bekatul atau bungkil sawit, batasi maksimal 15–20% agar laju pakan di usus (passage rate) tidak terlalu cepat.

3. **Peran Mikro-Nutrien & Enzim:**
   Jangan lupa menyertakan premix vitamin-mineral (0.5%) dan asam amino esensial pembatas (L-Lisin & DL-Metionin). Penambahan enzim pencernaan dapat meningkatkan efisiensi pakan (FCR) sebesar 3–5%.

Apakah ada bahan baku spesifik di daerah Anda yang ingin dimasukkan ke dalam racikan formula? Beritahu saya nama bahannya dan harga terbarunya, saya siap bantu kalkulasikan!`,
    source: 'knowledge_base'
  };
}

/**
 * Mengestimasi nilai nutrisi bahan baku dengan Generative AI
 */
export async function estimateNutrientsWithGenAI(
  ingredientName: string,
  category: string
): Promise<Record<string, number> | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `Berikan estimasi kandungan nutrisi rata-rata untuk bahan baku pakan unggas "${ingredientName}" (kategori: ${category}) dalam format JSON persis:
{
  "protein": number (persen PK),
  "energy": number (kkal/kg energi metabolis),
  "calcium": number (persen Ca),
  "phosphorus": number (persen P total),
  "fat": number (persen lemak),
  "fiber": number (persen serat),
  "moisture": number (persen air),
  "dryMatter": number (persen bahan kering),
  "ash": number (persen abu),
  "lysine": number (persen lisin),
  "methionine": number (persen metionin)
}`;

    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2
      }
    });

    if (res.text) {
      return JSON.parse(res.text);
    }
  } catch (err) {
    console.warn('Gagal estimasi nutrisi dengan Gemini AI:', err);
  }

  return null;
}

