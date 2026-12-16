import type { DriverLanguage } from "@/types/logistics";

export function buildSpokenOtp(otp: string): string {
  return otp.split("").join(" ");
}

/**
 * Formats shipment/order IDs like "SHP-2026-1001" or "SHS-402" so TTS
 * spells letters individually ("S, H, P") instead of reading them as words.
 */
export function formatIdForSpeech(code: string): string {
  return code
    .trim()
    .split("-")
    .map((segment) => {
      if (/^[A-Za-z]+$/.test(segment)) {
        return segment.toUpperCase().split("").join(", ");
      }
      if (/^\d+$/.test(segment)) {
        return segment.split("").join(" ");
      }
      return segment.split("").join(" ");
    })
    .join(", ");
}

/**
 * Returns phrase-by-phrase scripts so the AI speaks clearly with natural pauses
 * between sentences in each driver's native language.
 */
export function buildVoiceVerificationPhrases(params: {
  language: DriverLanguage;
  trackingId: string;
  warehouseName?: string;
}): string[] {
  const { language, trackingId, warehouseName } = params;
  const spokenId = formatIdForSpeech(trackingId);
  const hubText = warehouseName ? `, ${warehouseName}` : "";

  switch (language) {
    case "Tamil":
      return [
        "வணக்கம்.",
        `உங்களுக்கு சரக்கு, ${spokenId}${hubText}, ஒதுக்கப்பட்டுள்ளது.`,
        "உங்கள் மொபைல் எண்ணுக்கு SMS மூலம் வந்த நான்கு இலக்க OTP எண்ணை, இப்போது தெளிவாகக் கூறுங்கள்.",
      ];
    case "Hindi":
      return [
        "नमस्ते।",
        `आपको शिपमेंट, ${spokenId}${hubText}, सौंपा गया है।`,
        "कृपया आपके मोबाइल नंबर पर SMS द्वारा आया चार अंकों का OTP, अब स्पष्ट रूप से बोलकर बताएं।",
      ];
    case "Telugu":
      return [
        "నమస్కారం.",
        `మీకు షిప్‌మెంట్, ${spokenId}${hubText}, కేటాయించబడింది.`,
        "మీ మొబైల్ నంబర్‌కు SMS ద్వారా వచ్చిన నాలుగు అంకెల OTP ని, ఇప్పుడు స్పష్టంగా చెప్పండి.",
      ];
    case "Malayalam":
      return [
        "നമസ്കാരം.",
        `നിങ്ങൾക്ക് ഷിപ്പ്‌മെന്റ്, ${spokenId}${hubText}, നൽകിയിട്ടുണ്ട്.`,
        "നിങ്ങളുടെ മൊബൈൽ നമ്പറിലേക്ക് SMS വഴി ലഭിച്ച നാലക്ക OTP, ഇപ്പോൾ വ്യക്തമായി പറയുക.",
      ];
    case "Kannada":
      return [
        "ನಮಸ್ಕಾರ.",
        `ನಿಮಗೆ ಶಿಪ್‌ಮೆಂಟ್, ${spokenId}${hubText}, ನಿಯೋಜಿಸಲಾಗಿದೆ.`,
        "ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ SMS ಮೂಲಕ ಬಂದ ನಾಲ್ಕು ಅಂಕಿಯ OTP ಅನ್ನು, ಈಗ ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ.",
      ];
    case "English":
    default:
      return [
        "Hello.",
        `Shipment, ${spokenId}${hubText}, has been assigned to you.`,
        "Please tell the four digit OTP sent to your mobile number.",
      ];
  }
}

export function buildVoiceVerificationScript(params: {
  language: DriverLanguage;
  trackingId: string;
  otp?: string;
  warehouseName?: string;
}): string {
  return buildVoiceVerificationPhrases(params).join(" ");
}

export function buildVoiceConfirmedPhrases(params: {
  language: DriverLanguage;
  trackingId: string;
}): string[] {
  const { language, trackingId } = params;
  const spokenId = formatIdForSpeech(trackingId);
  switch (language) {
    case "Tamil":
      return [
        "நன்றி.",
        `சரக்கு ${spokenId} க்கான உங்கள் சரிபார்ப்பு வெற்றிகரமாக முடிந்தது.`,
        "நேரடி இருப்பிட கண்காணிப்பு இப்போது தொடங்கியுள்ளது.",
      ];
    case "Hindi":
      return [
        "धन्यवाद।",
        `शिपमेंट ${spokenId} के लिए आपका सत्यापन सफलतापूर्वक पूरा हो गया है।`,
        "लाइव लोकेशन ट्रैकिंग अब शुरू हो गई है।",
      ];
    case "Telugu":
      return [
        "ధన్యవాదాలు.",
        `షిప్‌మెంట్ ${spokenId} కోసం మీ ధృవీకరణ విజయవంతంగా పూర్తయింది.`,
        "లైవ్ లొకేషన్ ట్రాకింగ్ ఇప్పుడు ప్రారంభమైంది.",
      ];
    case "Malayalam":
      return [
        "നന്ദി.",
        `ഷിപ്പ്‌മെന്റ് ${spokenId} സ്ഥിരീകരണം വിജയകരമായി പൂർത്തിയായി.`,
        "ലൈവ് ലൊക്കേഷൻ ട്രാക്കിംഗ് ഇപ്പോൾ ആരംഭിച്ചു.",
      ];
    case "Kannada":
      return [
        "ಧನ್ಯವಾದಗಳು.",
        `ಶಿಪ್‌ಮೆಂಟ್ ${spokenId} ಗಾಗಿ ನಿಮ್ಮ ಪರಿಶೀಲನೆ ಯಶಸ್ವಿಯಾಗಿ ಪೂರ್ಣಗೊಂಡಿದೆ.`,
        "ಲೈವ್ ಲೊಕೇಶನ್ ಟ್ರ್ಯಾಕಿಂಗ್ ಈಗ ಪ್ರಾರಂಭವಾಗಿದೆ.",
      ];
    case "English":
    default:
      return [
        "Thank you.",
        "Your verification has been successful.",
        "Live location tracking has started.",
      ];
  }
}

export function buildVoiceConfirmedScript(params: {
  language: DriverLanguage;
  trackingId: string;
}): string {
  return buildVoiceConfirmedPhrases(params).join(" ");
}

export function buildVoiceWrongOtpPhrases(language: DriverLanguage): string[] {
  switch (language) {
    case "Tamil":
      return [
        "நீங்கள் கூறிய OTP தவறானது.",
        "தயவுசெய்து சரியான நான்கு இலக்க OTP எண்ணை மீண்டும் கூறுங்கள்.",
      ];
    case "Hindi":
      return [
        "यह OTP गलत है।",
        "कृपया सही चार अंकों का OTP दोबारा बताएं।",
      ];
    case "Telugu":
      return [
        "మీరు చెప్పిన OTP తప్పు.",
        "దయచేసి సరైన నాలుగు అంకెల OTP ని మళ్లీ చెప్పండి.",
      ];
    case "Malayalam":
      return [
        "ഈ OTP തെറ്റാണ്.",
        "ദയവായി ശരിയായ നാലക്ക OTP വീണ്ടും പറയുക.",
      ];
    case "Kannada":
      return [
        "ಈ OTP ತಪ್ಪಾಗಿದೆ.",
        "ದಯವಿಟ್ಟು ಸರಿಯಾದ ನಾಲ್ಕು ಅಂಕಿಯ OTP ಅನ್ನು ಮತ್ತೆ ಹೇಳಿ.",
      ];
    case "English":
    default:
      return [
        "The OTP is wrong.",
        "Please tell the correct OTP.",
      ];
  }
}

export function buildVoiceWrongOtpScript(language: DriverLanguage): string {
  return buildVoiceWrongOtpPhrases(language).join(" ");
}

export function buildDriverSmsMessage(params: {
  language: DriverLanguage;
  trackingId: string;
  otp: string;
  verificationUrl: string;
}): string {
  const { language, trackingId, otp, verificationUrl } = params;
  switch (language) {
    case "Tamil":
      return `சரக்கு ${trackingId}: உங்கள் OTP எண் ${otp}. AI அழைப்பில் இந்த OTP-ஐ கூறவும் அல்லது திறக்கவும்: ${verificationUrl}`;
    case "Hindi":
      return `शिपमेंट ${trackingId}: आपका OTP ${otp} है। AI कॉल पर यह OTP बताएं या खोलें: ${verificationUrl}`;
    default:
      return `Shipment ${trackingId}: Your OTP is ${otp}. Tell this OTP on the AI verification call or open: ${verificationUrl}`;
  }
}

const WORD_TO_DIGIT: Record<string, string> = {
  zero: "0",
  oh: "0",
  o: "0",
  one: "1",
  won: "1",
  two: "2",
  to: "2",
  too: "2",
  three: "3",
  tree: "3",
  four: "4",
  for: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  ate: "8",
  nine: "9",
  // Common Indian language spoken digits
  poojyam: "0",
  ondru: "1",
  onnu: "1",
  irandu: "2",
  rendu: "2",
  moondru: "3",
  moonu: "3",
  naangu: "4",
  naalu: "4",
  aindhu: "5",
  anju: "5",
  aaru: "6",
  ezhu: "7",
  ettu: "8",
  onbadhu: "9",
  shunya: "0",
  ek: "1",
  do: "2",
  teen: "3",
  chaar: "4",
  paanch: "5",
  chhe: "6",
  saat: "7",
  aath: "8",
  nau: "9",
};

/**
 * Extracts a 4-digit OTP from spoken speech-to-text transcripts.
 */
export function parseSpokenOtpDigits(transcript: string): string {
  const tokens = transcript
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let result = "";
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      result += tok;
    } else if (WORD_TO_DIGIT[tok]) {
      result += WORD_TO_DIGIT[tok];
    }
  }
  return result.slice(0, 4);
}
