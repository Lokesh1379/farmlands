import { normalizeLocale, type Locale } from "../../../localization/locale.js";

type Copy = {
  hello: string;
  verifySubject: string;
  verifyBody: string;
  verifyAction: string;
  verifyIgnore: string;
  resetSubject: string;
  resetBody: string;
  resetAction: string;
  resetIgnore: string;
  expiry: string;
};
const copy: Record<Locale, Copy> = {
  en: {
    hello: "Hello {name}!",
    verifySubject: "Verify your FarmLand account",
    verifyBody: "Welcome to FarmLand. Please verify your email address to activate your account.",
    verifyAction: "Verify My Email",
    verifyIgnore: "If you did not create a FarmLand account, ignore this email.",
    resetSubject: "Reset your FarmLand password",
    resetBody: "We received a request to reset your FarmLand password.",
    resetAction: "Reset Password",
    resetIgnore: "If you did not request this, ignore this email.",
    expiry: "This link expires in {minutes} minutes and can only be used once.",
  },
  te: {
    hello: "{name} గారూ, నమస్కారం!",
    verifySubject: "మీ FarmLand ఖాతాను ధ్రువీకరించండి",
    verifyBody: "FarmLand కు స్వాగతం. మీ ఖాతాను సక్రియం చేయడానికి మీ ఇమెయిల్ చిరునామాను ధ్రువీకరించండి.",
    verifyAction: "నా ఇమెయిల్ ధ్రువీకరించండి",
    verifyIgnore: "మీరు FarmLand ఖాతాను సృష్టించకపోతే, ఈ ఇమెయిల్‌ను విస్మరించండి.",
    resetSubject: "మీ FarmLand పాస్‌వర్డ్‌ను మార్చండి",
    resetBody: "మీ FarmLand పాస్‌వర్డ్‌ను రీసెట్ చేయమని అభ్యర్థన అందింది.",
    resetAction: "పాస్‌వర్డ్ రీసెట్ చేయండి",
    resetIgnore: "మీరు ఈ అభ్యర్థన చేయకపోతే, ఈ ఇమెయిల్‌ను విస్మరించండి.",
    expiry: "ఈ లింక్ {minutes} నిమిషాల్లో గడువు ముగుస్తుంది. ఒకసారి మాత్రమే ఉపయోగించవచ్చు.",
  },
  hi: {
    hello: "नमस्ते {name}!",
    verifySubject: "अपना FarmLand खाता सत्यापित करें",
    verifyBody: "FarmLand में स्वागत है। अपना खाता सक्रिय करने के लिए ईमेल पता सत्यापित करें।",
    verifyAction: "मेरा ईमेल सत्यापित करें",
    verifyIgnore: "यदि आपने FarmLand खाता नहीं बनाया है, तो इस ईमेल को अनदेखा करें।",
    resetSubject: "अपना FarmLand पासवर्ड रीसेट करें",
    resetBody: "हमें आपका FarmLand पासवर्ड रीसेट करने का अनुरोध मिला है।",
    resetAction: "पासवर्ड रीसेट करें",
    resetIgnore: "यदि आपने यह अनुरोध नहीं किया है, तो इस ईमेल को अनदेखा करें।",
    expiry: "यह लिंक {minutes} मिनट में समाप्त हो जाएगा और केवल एक बार उपयोग किया जा सकता है।",
  },
  ta: {
    hello: "வணக்கம் {name}!",
    verifySubject: "உங்கள் FarmLand கணக்கைச் சரிபார்க்கவும்",
    verifyBody: "FarmLand க்கு வரவேற்கிறோம். உங்கள் கணக்கைச் செயல்படுத்த மின்னஞ்சல் முகவரியைச் சரிபார்க்கவும்.",
    verifyAction: "என் மின்னஞ்சலைச் சரிபார்",
    verifyIgnore: "நீங்கள் FarmLand கணக்கை உருவாக்கவில்லை என்றால், இந்த மின்னஞ்சலைப் புறக்கணிக்கவும்.",
    resetSubject: "உங்கள் FarmLand கடவுச்சொல்லை மீட்டமைக்கவும்",
    resetBody: "உங்கள் FarmLand கடவுச்சொல்லை மீட்டமைக்க கோரிக்கை கிடைத்துள்ளது.",
    resetAction: "கடவுச்சொல்லை மீட்டமை",
    resetIgnore: "நீங்கள் இதைக் கோரவில்லை என்றால், இந்த மின்னஞ்சலைப் புறக்கணிக்கவும்.",
    expiry: "இந்த இணைப்பு {minutes} நிமிடங்களில் காலாவதியாகும். ஒரு முறை மட்டுமே பயன்படுத்தலாம்.",
  },
  ml: {
    hello: "നമസ്കാരം {name}!",
    verifySubject: "നിങ്ങളുടെ FarmLand അക്കൗണ്ട് സ്ഥിരീകരിക്കുക",
    verifyBody: "FarmLand ലേക്ക് സ്വാഗതം. അക്കൗണ്ട് സജീവമാക്കാൻ ഇമെയിൽ വിലാസം സ്ഥിരീകരിക്കുക.",
    verifyAction: "എന്റെ ഇമെയിൽ സ്ഥിരീകരിക്കുക",
    verifyIgnore: "നിങ്ങൾ FarmLand അക്കൗണ്ട് സൃഷ്ടിച്ചിട്ടില്ലെങ്കിൽ ഈ ഇമെയിൽ അവഗണിക്കുക.",
    resetSubject: "നിങ്ങളുടെ FarmLand പാസ്‌വേഡ് പുനഃസജ്ജമാക്കുക",
    resetBody: "നിങ്ങളുടെ FarmLand പാസ്‌വേഡ് പുനഃസജ്ജമാക്കാനുള്ള അഭ്യർത്ഥന ലഭിച്ചു.",
    resetAction: "പാസ്‌വേഡ് പുനഃസജ്ജമാക്കുക",
    resetIgnore: "നിങ്ങൾ ഇത് ആവശ്യപ്പെട്ടില്ലെങ്കിൽ ഈ ഇമെയിൽ അവഗണിക്കുക.",
    expiry: "ഈ ലിങ്ക് {minutes} മിനിറ്റിൽ കാലഹരണപ്പെടും. ഒരിക്കൽ മാത്രം ഉപയോഗിക്കാം.",
  },
};

function escapeHtml(value: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function accountEmailTemplate(input: {
  kind: "verify" | "reset";
  firstName: string;
  url: string;
  expiresInMinutes: number;
  locale?: unknown;
}) {
  const locale = normalizeLocale(input.locale);
  const messages = copy[locale];
  const verify = input.kind === "verify";
  const subject = verify ? messages.verifySubject : messages.resetSubject;
  const body = verify ? messages.verifyBody : messages.resetBody;
  const action = verify ? messages.verifyAction : messages.resetAction;
  const ignore = verify ? messages.verifyIgnore : messages.resetIgnore;
  const hello = messages.hello.replace("{name}", () => input.firstName);
  const expiry = messages.expiry.replace("{minutes}", String(input.expiresInMinutes));
  return {
    subject,
    html: `<!DOCTYPE html><html lang="${locale}"><body style="background:#f5f7f2;font-family:Arial,sans-serif;padding:24px"><div style="max-width:600px;margin:auto;background:white;padding:30px;border-radius:12px"><h1 style="color:#166534">FarmLand</h1><h2>${escapeHtml(subject)}</h2><p>${escapeHtml(hello)}</p><p>${escapeHtml(body)}</p><p style="margin:32px 0"><a href="${escapeHtml(input.url)}" style="background:#166534;color:white;padding:14px 24px;border-radius:8px;text-decoration:none">${escapeHtml(action)}</a></p><p>${escapeHtml(expiry)}</p><p>${escapeHtml(ignore)}</p></div></body></html>`,
    text: [hello, body, action + ":", input.url, expiry, ignore].join("\n\n"),
  };
}
