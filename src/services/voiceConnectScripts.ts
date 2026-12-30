"use client";

import { SUPPORTED_LANGUAGES } from "@/config/constants";
import type { DriverLanguage } from "@/types/logistics";

export interface VoiceScriptContext {
  driverName: string;
  pickupWarehouse: string;
  deliveryCity: string;
  vehicleReg: string;
  shipmentTrackingId?: string;
}

export function formatVehicleForSpeech(reg: string): string {
  return reg
    .toUpperCase()
    .replace(/-/g, " ")
    .split(/\s+/)
    .map((part) => (/^[A-Z]+$/.test(part) ? part.split("").join(" ") : part.split("").join(" ")))
    .join(", ");
}

export function buildVoiceConnectMainScript(
  language: DriverLanguage,
  ctx: VoiceScriptContext
): { greeting: string; body: string; options: string; phrases: string[]; fullText: string } {
  const vehSpoken = formatVehicleForSpeech(ctx.vehicleReg || "TN 01 AB 1234");
  switch (language) {
    case "Tamil": {
      const greeting = `வணக்கம் ${ctx.driverName}. லாஜிகோர் சேவைக்கு உங்களை வரவேற்கிறோம்.`;
      const body = `${ctx.pickupWarehouse} கிடங்கிலிருந்து ${ctx.deliveryCity} செல்ல சரக்குகளை எடுத்துச் செல்ல உங்களுக்கு ஒரு பணி ஒதுக்கப்பட்டுள்ளது. உங்கள் வாகன எண் ${ctx.vehicleReg}.`;
      const opt1 = "இந்தப் பணியை ஏற்றுக்கொள்ள எண் ஒன்றை அழுத்தவும். நிராகரிக்க எண் இரண்டை அழுத்தவும்.";
      const opt2 = "வழிமுறைகளை மீண்டும் கேட்க மூன்று, மொழியை மாற்ற நான்கு, உதவிக்கு ஐந்தை அழுத்தவும்.";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return { greeting, body, options, phrases, fullText: phrases.join(" ") };
    }
    case "Hindi": {
      const greeting = `नमस्ते ${ctx.driverName}। लॉजिकोर में आपका स्वागत है।`;
      const body = `आपको ${ctx.pickupWarehouse} से ${ctx.deliveryCity} तक शिपमेंट ले जाने का कार्य सौंपा गया है। आपका वाहन नंबर ${vehSpoken} है।`;
      const opt1 = "शिपमेंट स्वीकार करने के लिए 1 दबाएं। अस्वीकार करने के लिए 2 दबाएं।";
      const opt2 = "दोबारा सुनने के लिए 3, भाषा बदलने के लिए 4, और सहायता के लिए 5 दबाएं।";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return { greeting, body, options, phrases, fullText: phrases.join(" ") };
    }
    case "Telugu": {
      const greeting = `నమస్కారం ${ctx.driverName}. లాజికోర్‌కు స్వాగతం.`;
      const body = `మీకు ${ctx.pickupWarehouse} నుండి ${ctx.deliveryCity} కు షిప్‌మెంట్ కేటాయించబడింది. మీ వాహన నంబర్ ${vehSpoken}.`;
      const opt1 = "అంగీకరించడానికి 1 నొక్కండి. తిరస్కరించడానికి 2 నొక్కండి.";
      const opt2 = "మళ్ళీ వినడానికి 3, భాష మార్చడానికి 4, సహాయానికి 5 నొక్కండి.";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return { greeting, body, options, phrases, fullText: phrases.join(" ") };
    }
    case "Malayalam": {
      const greeting = `നമസ്കാരം ${ctx.driverName}. ലോജികോറിലേക്ക് സ്വാഗതം.`;
      const body = `${ctx.pickupWarehouse} ൽ നിന്ന് ${ctx.deliveryCity} ലേക്കുള്ള ഷിപ്പ്‌മെന്റ് നിങ്ങൾക്ക് നൽകിയിരിക്കുന്നു. വാഹന നമ്പർ ${vehSpoken}.`;
      const opt1 = "അംഗീകരിക്കാൻ 1 അമർത്തുക. നിരസിക്കാൻ 2 അമർത്തുക.";
      const opt2 = "വീണ്ടും കേൾക്കാൻ 3, ഭാഷ മാറ്റാൻ 4, സഹായത്തിന് 5 അമർത്തുക.";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return { greeting, body, options, phrases, fullText: phrases.join(" ") };
    }
    case "Kannada": {
      const greeting = `ನಮಸ್ಕಾರ ${ctx.driverName}. ಲಾಜಿಕೋರ್‌ಗೆ ಸ್ವಾಗತ.`;
      const body = `${ctx.pickupWarehouse} ನಿಂದ ${ctx.deliveryCity} ಗೆ ಶಿಪ್‌ಮೆಂಟ್ ನಿಮಗೆ ನಿಯೋಜಿಸಲಾಗಿದೆ. ವಾಹನ ಸಂಖ್ಯೆ ${vehSpoken}.`;
      const opt1 = "ಒಪ್ಪಿಕೊಳ್ಳಲು 1 ಒತ್ತಿರಿ. ನಿರಾಕರಿಸಲು 2 ಒತ್ತಿರಿ.";
      const opt2 = "ಮತ್ತೆ ಕೇಳಲು 3, ಭಾಷೆ ಬದಲಾಯಿಸಲು 4, ಸಹಾಯಕ್ಕೆ 5 ಒತ್ತಿರಿ.";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return { greeting, body, options, phrases, fullText: phrases.join(" ") };
    }
    case "English":
    default: {
      const greeting = `Hello ${ctx.driverName}. Welcome to LogiCore.`;
      const body = `You have been assigned a shipment from ${ctx.pickupWarehouse} to ${ctx.deliveryCity}. Your vehicle number is ${vehSpoken}.`;
      const opt1 = "Press 1 to accept the shipment. Press 2 to reject the shipment.";
      const opt2 = "Press 3 to repeat, 4 to change your language, or 5 for assistance.";
      const options = `${opt1} ${opt2}`;
      const phrases = [greeting, body, opt1, opt2];
      return {
        greeting,
        body,
        options,
        phrases,
        fullText: `${greeting} ${body} Press 1 to accept the shipment. Press 2 to reject the shipment. Press 3 to repeat the instructions. Press 4 to change your language. Press 5 for assistance.`,
      };
    }
  }
}

export function buildPickupPromptPhrases(language: DriverLanguage): string[] {
  switch (language) {
    case "Tamil":
      return [
        "சரக்குப் பணியை ஏற்றுக்கொண்டதற்கு நன்றி.",
        "தயவுசெய்து உங்களுடைய ஆறு இலக்க சரக்கு சரிபார்ப்புக் குறியீட்டை உள்ளிடவும்.",
      ];
    case "Hindi":
      return [
        "शिपमेंट स्वीकार करने के लिए धन्यवाद।",
        "कृपया कीपैड से अपना छह अंकों का सत्यापन कोड दर्ज करें।",
      ];
    case "Telugu":
      return [
        "షిప్‌మెంట్ అంగీకరించినందుకు ధన్యవాదాలు.",
        "దయచేసి కీప్యాడ్‌తో మీ ఆరు అంకెల కోడ్‌ను నమోదు చేయండి.",
      ];
    case "Malayalam":
      return [
        "ഷിപ്പ്‌മെന്റ് സ്വീകരിച്ചതിന് നന്ദി.",
        "ദയവായി നിങ്ങളുടെ ആറക്ക സ്ഥിരീകരണ കോഡ് നൽകുക.",
      ];
    case "Kannada":
      return [
        "ಶಿಪ್‌ಮೆಂಟ್ ಒಪ್ಪಿಕೊಂಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.",
        "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಆರು ಅಂಕಿಯ ಪರಿಶೀಲನಾ ಕೋಡ್ ನಮೂದಿಸಿ.",
      ];
    case "English":
    default:
      return [
        "Thank you for accepting the shipment.",
        "Please enter your six-digit verification code using the keypad.",
      ];
  }
}

export function buildPickupPromptScript(language: DriverLanguage): string {
  return buildPickupPromptPhrases(language).join(" ");
}

export function buildTestCallAcceptedPhrases(language: DriverLanguage): string[] {
  switch (language) {
    case "Tamil":
      return ["நன்றி. உங்கள் சரக்கு சோதனை அழைப்பு வெற்றிகரமாக உறுதிப்படுத்தப்பட்டது."];
    case "Hindi":
      return ["धन्यवाद। आपका टेस्ट कॉल सत्यापन सफलतापूर्वक पूरा हो गया है।"];
    default:
      return ["Thank you. Your assignment acceptance test is confirmed."];
  }
}

export function buildCallDeclinedPhrases(language: DriverLanguage): string[] {
  switch (language) {
    case "Tamil":
      return ["பணி நிராகரிக்கப்பட்டது. நன்றி."];
    case "Hindi":
      return ["असाइनमेंट अस्वीकार किया गया। धन्यवाद।"];
    default:
      return ["Shipment assignment declined. Thank you."];
  }
}

export function buildPickupWrongCodeScript(language: DriverLanguage, remaining: number): string {
  switch (language) {
    case "Tamil":
      return `தவறான குறியீடு. இன்னும் ${remaining} முயற்சிகள் மட்டுமே உள்ளன. மீண்டும் சரியான ஆறு இலக்க குறியீட்டை உள்ளிடவும்.`;
    case "Hindi":
      return `गलत सत्यापन कोड। ${remaining} प्रयास शेष हैं। कृपया दोबारा दर्ज करें।`;
    default:
      return `Incorrect pickup verification code. You have ${remaining} attempts remaining. Please try again.`;
  }
}

export function buildPickupVerifiedScript(language: DriverLanguage): string {
  switch (language) {
    case "Tamil":
      return "உங்கள் சரிபார்ப்பு வெற்றிகரமாக முடிந்தது. சரியான சரக்கைப் பெற்றுக்கொண்டதை உறுதிப்படுத்தவும்.";
    case "Hindi":
      return "आपका शिपमेंट सत्यापन सफलतापूर्वक पूरा हो गया है। कृपया पुष्टि करें कि आपने सही शिपमेंट प्राप्त कर लिया है।";
    case "Telugu":
      return "మీ షిప్‌మెంట్ ధృవీకరణ విజయవంతంగా పూర్తయింది. మీరు సరైన షిప్‌మెంట్‌ను తీసుకున్నారని నిర్ధారించండి.";
    case "Malayalam":
      return "നിങ്ങളുടെ ഷിപ്പ്‌മെന്റ് സ്ഥിരീകരണം വിജയകരമായി പൂർത്തിയായി. ശരിയായ ഷിപ്പ്‌മെന്റ് കൈപ്പറ്റിയെന്ന് സ്ഥിരീകരിക്കുക.";
    case "Kannada":
      return "ನಿಮ್ಮ ಶಿಪ್‌ಮೆಂಟ್ ಪರಿಶೀಲನೆ ಯಶಸ್ವಿಯಾಗಿ ಪೂರ್ಣಗೊಂಡಿದೆ. ನೀವು ಸರಿಯಾದ ಶಿಪ್‌ಮೆಂಟ್ ಪಡೆದಿದ್ದೀರಿ ಎಂದು ದೃಢೀಕರಿಸಿ.";
    case "English":
    default:
      return "Your shipment verification has been completed successfully. Please confirm that you have collected the correct shipment.";
  }
}

export interface DetectedSpeechVoice {
  name: string;
  lang: string;
  localService: boolean;
}

export function inspectAvailableSpeechVoices(language: DriverLanguage): {
  totalVoices: number;
  voiceAvailable: boolean;
  preferredVoice: SpeechSynthesisVoice | null;
  allVoices: DetectedSpeechVoice[];
} {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { totalVoices: 0, voiceAvailable: false, preferredVoice: null, allVoices: [] };
  }
  const voices = window.speechSynthesis.getVoices();
  const targetLocale =
    SUPPORTED_LANGUAGES.find((l) => l.code === language)?.voiceLocale ?? "en-IN";
  const prefix = targetLocale.toLowerCase().split("-")[0] ?? "en";

  const exactLocal = voices.find(
    (v) => v.localService && v.lang.toLowerCase() === targetLocale.toLowerCase()
  );
  const exactAny = voices.find(
    (v) => v.lang.toLowerCase() === targetLocale.toLowerCase()
  );
  const prefixLocal = voices.find(
    (v) => v.localService && v.lang.toLowerCase().startsWith(prefix)
  );
  const prefixAny = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
  const preferredVoice = exactLocal ?? exactAny ?? prefixLocal ?? prefixAny ?? null;

  return {
    totalVoices: voices.length,
    voiceAvailable: Boolean(preferredVoice),
    preferredVoice,
    allVoices: voices.map((v) => ({
      name: v.name,
      lang: v.lang,
      localService: v.localService,
    })),
  };
}

export function speakVoiceConnectText(params: {
  text: string;
  language: DriverLanguage;
  preferredVoiceName?: string;
  muted?: boolean;
  onEnd?: () => void;
}): { spoke: boolean; voiceAvailable: boolean; usedVoiceName: string | null } {
  if (params.muted || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { spoke: false, voiceAvailable: false, usedVoiceName: null };
  }

  const synth = window.speechSynthesis;
  const info = inspectAvailableSpeechVoices(params.language);

  let chosenVoice: SpeechSynthesisVoice | null = info.preferredVoice;
  if (params.preferredVoiceName) {
    const manual = synth.getVoices().find((v) => v.name === params.preferredVoiceName);
    if (manual) chosenVoice = manual;
  }

  // Never falsely claim an unavailable target language voice played cleanly
  if (!chosenVoice) {
    return { spoke: false, voiceAvailable: false, usedVoiceName: null };
  }

  try {
    synth.cancel();
    synth.resume();
    const utter = new SpeechSynthesisUtterance(params.text);
    utter.voice = chosenVoice;
    utter.lang = chosenVoice.lang;
    utter.rate = 0.94;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    if (params.onEnd) {
      utter.onend = () => params.onEnd?.();
      utter.onerror = () => params.onEnd?.();
    }
    // Slight delay prevents iOS Safari / Android Chromium cancel() from swallowing speak()
    window.setTimeout(() => {
      try {
        synth.speak(utter);
      } catch {
        // ignore speech synthesis exception
      }
    }, 60);
    return {
      spoke: true,
      voiceAvailable: true,
      usedVoiceName: chosenVoice.name,
    };
  } catch {
    return { spoke: false, voiceAvailable: false, usedVoiceName: null };
  }
}

export function stopVoiceConnectSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
