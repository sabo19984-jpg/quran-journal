/* =========================================================
   Quran Study Journal (Para 1–30, Surahs 1–114) — Surah index
   ---------------------------------------------------------
   SURAH_LIST    : basic info for all 114 surahs (1–114); juz = [first, last] Para.
   SURAH_CONTENT : filled on demand. Each surah's study notes
                   live in surahs/NNN.js and call registerSurah().
   Arabic text   : quran-arabic.js (78–114), quran-arabic-21-77.js, quran-arabic-1-20.js (QURAN_AR), generated from Tanzil.

   Content shape (surahs/NNN.js):
     registerSurah(N, {
       revelationNote, overview, context: [..],
       // short surahs — one card per ayah:
       ayahs: [{ translation, tafsir: [..] }, ..]
       // OR longer surahs — logical sections:
       sections: [{ title, from, to, translations: [..], tafsir: [..] }, ..]
       lessons: [..], vocabulary: [{ word, transliteration, root, meaning }],
       reflectionPrompts: [..],
       references: [{ label, url?, note? }]   // sources for context / hadith claims
     });
   ========================================================= */

const SURAH_LIST = [
  /* Surahs 1–20 (added 2026-11-25). Ayah counts and juz from quran.com verse metadata;
     revelation from quran.com, with Ibn Kathir / Ma'arif where they differ (13 = ikhtilaf). */
  { number: 1, name: "Al-Fatihah", arabic: "الفاتحة", meaning: "Kholne Wali (Ibtida)", revelation: "Makki", verses: 7, juz: [1,1] },
  { number: 2, name: "Al-Baqarah", arabic: "البقرة", meaning: "Gaaye", revelation: "Madani", verses: 286, juz: [1,3] },
  { number: 3, name: "Aal-e-Imran", arabic: "آل عمران", meaning: "Imran ka Khandaan", revelation: "Madani", verses: 200, juz: [3,4] },
  { number: 4, name: "An-Nisa", arabic: "النساء", meaning: "Auratein", revelation: "Madani", verses: 176, juz: [4,6] },
  { number: 5, name: "Al-Ma'idah", arabic: "المائدة", meaning: "Dastarkhwan", revelation: "Madani", verses: 120, juz: [6,7] },
  { number: 6, name: "Al-An'am", arabic: "الأنعام", meaning: "Maweshi (Chaupaye)", revelation: "Makki", verses: 165, juz: [7,8] },
  { number: 7, name: "Al-A'raf", arabic: "الأعراف", meaning: "Bulandiyan (A'raf)", revelation: "Makki", verses: 206, juz: [8,9] },
  { number: 8, name: "Al-Anfal", arabic: "الأنفال", meaning: "Maal-e-Ghanimat", revelation: "Madani", verses: 75, juz: [9,10] },
  { number: 9, name: "At-Tawbah", arabic: "التوبة", meaning: "Tauba", revelation: "Madani", verses: 129, juz: [10,11] },
  { number: 10, name: "Yunus", arabic: "يونس", meaning: "Yunus (as)", revelation: "Makki", verses: 109, juz: [11,11] },
  { number: 11, name: "Hud", arabic: "هود", meaning: "Hud (as)", revelation: "Makki", verses: 123, juz: [11,12] },
  { number: 12, name: "Yusuf", arabic: "يوسف", meaning: "Yusuf (as)", revelation: "Makki", verses: 111, juz: [12,13] },
  { number: 13, name: "Ar-Ra'd", arabic: "الرعد", meaning: "Garaj (Baadal ki)", revelation: "Makki/Madani (ikhtilaf)", verses: 43, juz: [13,13] },
  { number: 14, name: "Ibrahim", arabic: "إبراهيم", meaning: "Ibrahim (as)", revelation: "Makki", verses: 52, juz: [13,13] },
  { number: 15, name: "Al-Hijr", arabic: "الحجر", meaning: "Hijr (Thamood ki Basti)", revelation: "Makki", verses: 99, juz: [14,14] },
  { number: 16, name: "An-Nahl", arabic: "النحل", meaning: "Shahad ki Makkhi", revelation: "Makki", verses: 128, juz: [14,14] },
  { number: 17, name: "Al-Isra", arabic: "الإسراء", meaning: "Raat ka Safar", revelation: "Makki", verses: 111, juz: [15,15] },
  { number: 18, name: "Al-Kahf", arabic: "الكهف", meaning: "Ghaar", revelation: "Makki", verses: 110, juz: [15,16] },
  { number: 19, name: "Maryam", arabic: "مريم", meaning: "Maryam (as)", revelation: "Makki", verses: 98, juz: [16,16] },
  { number: 20, name: "Ta-Ha", arabic: "طه", meaning: "Ta-Ha (huroof-e-muqatta'aat)", revelation: "Makki", verses: 135, juz: [16,16] },
  { number: 21, name: "Al-Anbiya", arabic: "الأنبياء", meaning: "Anbiya (Nabi)", revelation: "Makki", verses: 112, juz: [17,17] },
  { number: 22, name: "Al-Hajj", arabic: "الحج", meaning: "Hajj", revelation: "Makki/Madani (ikhtilaf)", verses: 78, juz: [17,17] },
  { number: 23, name: "Al-Mu'minun", arabic: "المؤمنون", meaning: "Imaan Wale", revelation: "Makki", verses: 118, juz: [18,18] },
  { number: 24, name: "An-Nur", arabic: "النور", meaning: "Noor (Roshni)", revelation: "Madani", verses: 64, juz: [18,18] },
  { number: 25, name: "Al-Furqan", arabic: "الفرقان", meaning: "Haq o Baatil ki Kasauti", revelation: "Makki", verses: 77, juz: [18,19] },
  { number: 26, name: "Ash-Shu'ara", arabic: "الشعراء", meaning: "Shayar", revelation: "Makki", verses: 227, juz: [19,19] },
  { number: 27, name: "An-Naml", arabic: "النمل", meaning: "Cheentiyan", revelation: "Makki", verses: 93, juz: [19,20] },
  { number: 28, name: "Al-Qasas", arabic: "القصص", meaning: "Waqiaat / Qisse", revelation: "Makki", verses: 88, juz: [20,20] },
  { number: 29, name: "Al-'Ankabut", arabic: "العنكبوت", meaning: "Makdi", revelation: "Makki", verses: 69, juz: [20,21] },
  { number: 30, name: "Ar-Rum", arabic: "الروم", meaning: "Rumi (Romans)", revelation: "Makki", verses: 60, juz: [21,21] },
  { number: 31, name: "Luqman", arabic: "لقمان", meaning: "Luqman (Hakeem)", revelation: "Makki", verses: 34, juz: [21,21] },
  { number: 32, name: "As-Sajdah", arabic: "السجدة", meaning: "Sajda", revelation: "Makki/Madani (ikhtilaf)", verses: 30, juz: [21,21] },
  { number: 33, name: "Al-Ahzab", arabic: "الأحزاب", meaning: "Lashkar / Giroh", revelation: "Madani", verses: 73, juz: [21,22] },
  { number: 34, name: "Saba", arabic: "سبإ", meaning: "Saba (Qaum)", revelation: "Makki", verses: 54, juz: [22,22] },
  { number: 35, name: "Fatir", arabic: "فاطر", meaning: "Paida Karne Wala", revelation: "Makki", verses: 45, juz: [22,22] },
  { number: 36, name: "Ya-Sin", arabic: "يس", meaning: "Ya-Sin", revelation: "Makki", verses: 83, juz: [22,23] },
  { number: 37, name: "As-Saffat", arabic: "الصافات", meaning: "Saf Baandhne Wale", revelation: "Makki", verses: 182, juz: [23,23] },
  { number: 38, name: "Sad", arabic: "ص", meaning: "Saad (Harf)", revelation: "Makki", verses: 88, juz: [23,23] },
  { number: 39, name: "Az-Zumar", arabic: "الزمر", meaning: "Giroh dar Giroh", revelation: "Makki", verses: 75, juz: [23,24] },
  { number: 40, name: "Ghafir", arabic: "غافر", meaning: "Bakhshne Wala", revelation: "Makki", verses: 85, juz: [24,24] },
  { number: 41, name: "Fussilat", arabic: "فصلت", meaning: "Khol kar Bayan ki Gayi", revelation: "Makki", verses: 54, juz: [24,25] },
  { number: 42, name: "Ash-Shura", arabic: "الشورى", meaning: "Mashwara", revelation: "Makki", verses: 53, juz: [25,25] },
  { number: 43, name: "Az-Zukhruf", arabic: "الزخرف", meaning: "Sone ki Sajawat", revelation: "Makki", verses: 89, juz: [25,25] },
  { number: 44, name: "Ad-Dukhan", arabic: "الدخان", meaning: "Dhuan", revelation: "Makki", verses: 59, juz: [25,25] },
  { number: 45, name: "Al-Jathiyah", arabic: "الجاثية", meaning: "Ghutnon ke Bal Girne Wali", revelation: "Makki", verses: 37, juz: [25,25] },
  { number: 46, name: "Al-Ahqaf", arabic: "الأحقاف", meaning: "Ret ke Teele", revelation: "Makki", verses: 35, juz: [26,26] },
  { number: 47, name: "Muhammad", arabic: "محمد", meaning: "Muhammad ﷺ", revelation: "Madani", verses: 38, juz: [26,26] },
  { number: 48, name: "Al-Fath", arabic: "الفتح", meaning: "Fatah", revelation: "Madani", verses: 29, juz: [26,26] },
  { number: 49, name: "Al-Hujurat", arabic: "الحجرات", meaning: "Hujre (Kamre)", revelation: "Madani", verses: 18, juz: [26,26] },
  { number: 50, name: "Qaf", arabic: "ق", meaning: "Qaaf (Harf)", revelation: "Makki", verses: 45, juz: [26,26] },
  { number: 51, name: "Adh-Dhariyat", arabic: "الذاريات", meaning: "Bikherne Wali Hawayein", revelation: "Makki", verses: 60, juz: [26,27] },
  { number: 52, name: "At-Tur", arabic: "الطور", meaning: "Tur Pahad", revelation: "Makki", verses: 49, juz: [27,27] },
  { number: 53, name: "An-Najm", arabic: "النجم", meaning: "Sitara", revelation: "Makki", verses: 62, juz: [27,27] },
  { number: 54, name: "Al-Qamar", arabic: "القمر", meaning: "Chaand", revelation: "Makki", verses: 55, juz: [27,27] },
  { number: 55, name: "Ar-Rahman", arabic: "الرحمن", meaning: "Nihayat Meharban", revelation: "Makki/Madani (ikhtilaf)", verses: 78, juz: [27,27] },
  { number: 56, name: "Al-Waqi'ah", arabic: "الواقعة", meaning: "Hone Wala Waqia", revelation: "Makki", verses: 96, juz: [27,27] },
  { number: 57, name: "Al-Hadid", arabic: "الحديد", meaning: "Loha", revelation: "Madani", verses: 29, juz: [27,27] },
  { number: 58, name: "Al-Mujadilah", arabic: "المجادلة", meaning: "Behes Karne Wali", revelation: "Madani", verses: 22, juz: [28,28] },
  { number: 59, name: "Al-Hashr", arabic: "الحشر", meaning: "Ikattha Karna (Jalawatni)", revelation: "Madani", verses: 24, juz: [28,28] },
  { number: 60, name: "Al-Mumtahanah", arabic: "الممتحنة", meaning: "Jaanchi Jane Wali", revelation: "Madani", verses: 13, juz: [28,28] },
  { number: 61, name: "As-Saff", arabic: "الصف", meaning: "Saf", revelation: "Madani", verses: 14, juz: [28,28] },
  { number: 62, name: "Al-Jumu'ah", arabic: "الجمعة", meaning: "Jumu'ah", revelation: "Madani", verses: 11, juz: [28,28] },
  { number: 63, name: "Al-Munafiqun", arabic: "المنافقون", meaning: "Munafiq", revelation: "Madani", verses: 11, juz: [28,28] },
  { number: 64, name: "At-Taghabun", arabic: "التغابن", meaning: "Haar Jeet ka Din", revelation: "Madani/Makki (ikhtilaf)", verses: 18, juz: [28,28] },
  { number: 65, name: "At-Talaq", arabic: "الطلاق", meaning: "Talaq", revelation: "Madani", verses: 12, juz: [28,28] },
  { number: 66, name: "At-Tahrim", arabic: "التحريم", meaning: "Haraam Kar Lena", revelation: "Madani", verses: 12, juz: [28,28] },
  { number: 67, name: "Al-Mulk", arabic: "الملك", meaning: "Badshahat", revelation: "Makki", verses: 30, juz: [29,29] },
  { number: 68, name: "Al-Qalam", arabic: "القلم", meaning: "Qalam", revelation: "Makki", verses: 52, juz: [29,29] },
  { number: 69, name: "Al-Haqqah", arabic: "الحاقة", meaning: "Saabit Hone Wali", revelation: "Makki", verses: 52, juz: [29,29] },
  { number: 70, name: "Al-Ma'arij", arabic: "المعارج", meaning: "Charhne ki Seedhiyan", revelation: "Makki", verses: 44, juz: [29,29] },
  { number: 71, name: "Nuh", arabic: "نوح", meaning: "Nuh (as)", revelation: "Makki", verses: 28, juz: [29,29] },
  { number: 72, name: "Al-Jinn", arabic: "الجن", meaning: "Jinn", revelation: "Makki", verses: 28, juz: [29,29] },
  { number: 73, name: "Al-Muzzammil", arabic: "المزمل", meaning: "Kapde mein Lipatne Wale", revelation: "Makki", verses: 20, juz: [29,29] },
  { number: 74, name: "Al-Muddaththir", arabic: "المدثر", meaning: "Chadar Odhne Wale", revelation: "Makki", verses: 56, juz: [29,29] },
  { number: 75, name: "Al-Qiyamah", arabic: "القيامة", meaning: "Qayamat", revelation: "Makki", verses: 40, juz: [29,29] },
  { number: 76, name: "Al-Insan", arabic: "الانسان", meaning: "Insaan", revelation: "Makki/Madani (ikhtilaf)", verses: 31, juz: [29,29] },
  { number: 77, name: "Al-Mursalat", arabic: "المرسلات", meaning: "Bheji Jane Wali Hawayein", revelation: "Makki", verses: 50, juz: [29,29] },
  { number: 78,  name: "An-Naba",       arabic: "النبأ",     meaning: "Badi Khabar",              revelation: "Makki",  verses: 40 },
  { number: 79,  name: "An-Nazi'at",    arabic: "النازعات",  meaning: "Kheench Nikalne Wale",     revelation: "Makki",  verses: 46 },
  { number: 80,  name: "'Abasa",        arabic: "عبس",       meaning: "Teyori Chadhai",           revelation: "Makki",  verses: 42 },
  { number: 81,  name: "At-Takwir",     arabic: "التكوير",   meaning: "Lapet Dena",               revelation: "Makki",  verses: 29 },
  { number: 82,  name: "Al-Infitar",    arabic: "الانفطار",  meaning: "Phat Jana",                revelation: "Makki",  verses: 19 },
  { number: 83,  name: "Al-Mutaffifin", arabic: "المطففين",  meaning: "Naap Tol Mein Kami Karne Wale", revelation: "Makki (ikhtilaf)", verses: 36 },
  { number: 84,  name: "Al-Inshiqaq",   arabic: "الانشقاق",  meaning: "Shaq Ho Jana",             revelation: "Makki",  verses: 25 },
  { number: 85,  name: "Al-Buruj",      arabic: "البروج",    meaning: "Burjon Wala Aasman",       revelation: "Makki",  verses: 22 },
  { number: 86,  name: "At-Tariq",      arabic: "الطارق",    meaning: "Raat Ko Aane Wala",        revelation: "Makki",  verses: 17 },
  { number: 87,  name: "Al-A'la",       arabic: "الأعلى",    meaning: "Sab Se Buland",            revelation: "Makki",  verses: 19 },
  { number: 88,  name: "Al-Ghashiyah",  arabic: "الغاشية",   meaning: "Chha Jane Wali",           revelation: "Makki",  verses: 26 },
  { number: 89,  name: "Al-Fajr",       arabic: "الفجر",     meaning: "Subah Ka Waqt",            revelation: "Makki",  verses: 30 },
  { number: 90,  name: "Al-Balad",      arabic: "البلد",     meaning: "Shehar",                   revelation: "Makki",  verses: 20 },
  { number: 91,  name: "Ash-Shams",     arabic: "الشمس",     meaning: "Suraj",                    revelation: "Makki",  verses: 15 },
  { number: 92,  name: "Al-Layl",       arabic: "الليل",     meaning: "Raat",                     revelation: "Makki",  verses: 21 },
  { number: 93,  name: "Ad-Duha",       arabic: "الضحى",     meaning: "Chasht Ka Waqt",           revelation: "Makki",  verses: 11 },
  { number: 94,  name: "Ash-Sharh",     arabic: "الشرح",     meaning: "Seena Khol Dena",          revelation: "Makki",  verses: 8 },
  { number: 95,  name: "At-Tin",        arabic: "التين",     meaning: "Anjeer",                   revelation: "Makki",  verses: 8 },
  { number: 96,  name: "Al-'Alaq",      arabic: "العلق",     meaning: "Jama Hua Khoon",           revelation: "Makki",  verses: 19 },
  { number: 97,  name: "Al-Qadr",       arabic: "القدر",     meaning: "Qadr Wali Raat",           revelation: "Makki",  verses: 5 },
  { number: 98,  name: "Al-Bayyinah",   arabic: "البينة",    meaning: "Wazeh Daleel",             revelation: "Madani", verses: 8 },
  { number: 99,  name: "Az-Zalzalah",   arabic: "الزلزلة",   meaning: "Zalzala",                  revelation: "Madani", verses: 8 },
  { number: 100, name: "Al-'Adiyat",    arabic: "العاديات",  meaning: "Daudne Wale Ghode",        revelation: "Makki",  verses: 11 },
  { number: 101, name: "Al-Qari'ah",    arabic: "القارعة",   meaning: "Khatkhatane Wali",         revelation: "Makki",  verses: 11 },
  { number: 102, name: "At-Takathur",   arabic: "التكاثر",   meaning: "Zyada Ki Hawas",           revelation: "Makki",  verses: 8 },
  { number: 103, name: "Al-'Asr",       arabic: "العصر",     meaning: "Zamana",                   revelation: "Makki",  verses: 3 },
  { number: 104, name: "Al-Humazah",    arabic: "الهمزة",    meaning: "Aib Lagane Wala",          revelation: "Makki",  verses: 9 },
  { number: 105, name: "Al-Fil",        arabic: "الفيل",     meaning: "Haathi",                   revelation: "Makki",  verses: 5 },
  { number: 106, name: "Quraysh",       arabic: "قريش",      meaning: "Quraish Qabeela",          revelation: "Makki",  verses: 4 },
  { number: 107, name: "Al-Ma'un",      arabic: "الماعون",   meaning: "Chhoti Chhoti Cheezein",   revelation: "Makki",  verses: 7 },
  { number: 108, name: "Al-Kawthar",    arabic: "الكوثر",    meaning: "Khair-e-Kaseer",           revelation: "Makki (ikhtilaf)",  verses: 3 },
  { number: 109, name: "Al-Kafirun",    arabic: "الكافرون",  meaning: "Inkar Karne Wale",         revelation: "Makki",  verses: 6 },
  { number: 110, name: "An-Nasr",       arabic: "النصر",     meaning: "Madad",                    revelation: "Madani", verses: 3 },
  { number: 111, name: "Al-Masad",      arabic: "المسد",     meaning: "Bati Hui Rassi",           revelation: "Makki",  verses: 5 },
  { number: 112, name: "Al-Ikhlas",     arabic: "الإخلاص",   meaning: "Khalis Tauheed",           revelation: "Makki",  verses: 4 },
  { number: 113, name: "Al-Falaq",      arabic: "الفلق",     meaning: "Subah Ki Roshni",          revelation: "Makki (ikhtilaf)",  verses: 5 },
  { number: 114, name: "An-Nas",        arabic: "الناس",     meaning: "Insaan / Log",             revelation: "Makki (ikhtilaf)",  verses: 6 }
];

/* Para (Juz) start points for Para 1–30 — checked against quran.com verse metadata (juz_number). */
const PARA_LIST = [
  { number: 1, name: "Alif Laam Meem", start: "1:1" },
  { number: 2, name: "Sayaqool", start: "2:142" },
  { number: 3, name: "Tilkar-Rusul", start: "2:253" },
  { number: 4, name: "Lan tanaaloo", start: "3:93" },
  { number: 5, name: "Wal-Muhsanaat", start: "4:24" },
  { number: 6, name: "La yuhibbullah", start: "4:148" },
  { number: 7, name: "Wa idha sami'oo", start: "5:82" },
  { number: 8, name: "Wa law annana", start: "6:111" },
  { number: 9, name: "Qaalal-mala'u", start: "7:88" },
  { number: 10, name: "Wa'lamoo", start: "8:41" },
  { number: 11, name: "Ya'tadhiroon", start: "9:93" },
  { number: 12, name: "Wa ma min daabbah", start: "11:6" },
  { number: 13, name: "Wa ma ubarri'u", start: "12:53" },
  { number: 14, name: "Rubama", start: "15:1" },
  { number: 15, name: "Subhanal-ladhi", start: "17:1" },
  { number: 16, name: "Qaala alam", start: "18:75" },
  { number: 17, name: "Iqtaraba lin-naas", start: "21:1" },
  { number: 18, name: "Qad aflaha", start: "23:1" },
  { number: 19, name: "Wa qaalal-ladheena", start: "25:21" },
  { number: 20, name: "Amman khalaqa", start: "27:56" },
  { number: 21, name: "Utlu ma oohiya", start: "29:46" },
  { number: 22, name: "Wa man yaqnut", start: "33:31" },
  { number: 23, name: "Wa maliya", start: "36:28" },
  { number: 24, name: "Faman azlamu", start: "39:32" },
  { number: 25, name: "Ilaihi yuraddu", start: "41:47" },
  { number: 26, name: "Ha Meem", start: "46:1" },
  { number: 27, name: "Qaala fama khatbukum", start: "51:31" },
  { number: 28, name: "Qad sami'allahu", start: "58:1" },
  { number: 29, name: "Tabarakal-ladhi", start: "67:1" },
  { number: 30, name: "'Amma yatasaa-aloon", start: "78:1" }
];

/* Content status per surah (used by the sidebar, header and filters):
     "ready" — every hadith citation checked on sunnah.com (number, wording, grade);
               tafsir attributions found in Ibn Kathir / Ma'arif al-Qur'an (English, quran.com);
               translation compared with Sahih International. Anything that could not be
               verified is labelled inside the notes. Scholarly review of the Roman Urdu is
               still pending for all surahs (see each surah's "Ehtiyat" reference).
     "partial" — every hadith citation and every attributed tafsir claim checked, BUT the
               notes also contain unattributed explanatory points (the project's own simple
               wazahat) that were not individually checked against a tafsir.
     "draft" — written, but references NOT yet verified; shown with a warning
     (missing) — no notes yet → "Coming Soon"

   Second independent audit (2026-11-24): only Surah 103 had every tafsir point sourced or
   labelled, so only 103 was "ready"; all others were "partial".

   Final scholarly verification (2026-11-24): every tafsir/context point in surahs 78–102
   and 104–114 was read against the Ibn Kathir passage for its ayat (and Ma'arif al-Qur'an
   where cited), then attributed, relabelled (Lughavi nukta / hamari wazahat / Ghaur /
   Amali sabaq), corrected or removed. No unlabelled point remains, so all 37 are "ready".
   Remaining limitations (English translations of the tafsirs, earlier mufassireen quoted
   through Ibn Kathir, no scholar review of the Roman Urdu) are stated in each surah's
   "Ehtiyat" reference and in the Verified notice.                                */
const SURAH_STATUS = {};
for (let n = 78; n <= 114; n++) SURAH_STATUS[n] = "ready";

/* Para 17–30 extension (Surahs 21–77, 2026-11-24): a surah gets a status only once its
   notes file exists. "partial" = every tafsir point attributed to Ibn Kathir / Ma'arif or
   labelled, BUT hadith numbers/wording quoted via Ibn Kathir were not separately checked on
   sunnah.com and the Roman Urdu has had no scholar review. Surahs without notes stay
   unlisted here and show "Coming Soon". */
const EXT_PARTIAL = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77];
EXT_PARTIAL.forEach((n) => { SURAH_STATUS[n] = "partial"; });
/* Hadith verification pass (sunnah.com) — surahs from 21–77 whose every collection-named hadith was checked. */
const EXT_VERIFIED = [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77];
EXT_VERIFIED.forEach((n) => { SURAH_STATUS[n] = "ready"; });

/* Surahs 1–20 (added 2026-11-25): a surah gets a status only once its notes file exists.
   NEW_PARTIAL  = notes written, every tafsir point attributed or labelled, but at least one
                  collection-named hadith not yet checked on sunnah.com (or another open item).
   NEW_VERIFIED = same standard as 21–114: every collection-named hadith checked on sunnah.com
                  (number, wording, grade); riwayaat not on sunnah.com labelled as Ibn Kathir's quotation.
   Scholarly review of the Roman Urdu is still pending for every surah. */
const NEW_PARTIAL = [];
NEW_PARTIAL.forEach((n) => { SURAH_STATUS[n] = "partial"; });
const NEW_VERIFIED = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
NEW_VERIFIED.forEach((n) => { SURAH_STATUS[n] = "ready"; });

const SURAH_CONTENT = {};

function registerSurah(number, data) {
  SURAH_CONTENT[number] = data;
}
