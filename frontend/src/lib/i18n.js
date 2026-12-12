// Tiny English / हिंदी switch. Strings are looked up by their English text; anything
// without a Hindi entry stays in English, so a missing line never breaks the page.
import { useEffect, useState } from 'react';

const KEY = 'gobnb_lang';
export const getLang = () => {
  try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
};
export const setLang = (l) => {
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  document.documentElement.lang = l === 'hi' ? 'hi' : 'en';
  window.dispatchEvent(new Event('gobnb-lang'));
};

const HI = {
  // Home / search
  'Where to?': 'कहाँ जाना है?',
  'Search destinations': 'जगह खोजें',
  'Popular destinations': 'लोकप्रिय जगहें',
  'Stays guests love': 'मेहमानों की पसंदीदा जगहें',
  'Top-rated homes, villas and resorts on GoBnB': 'GoBnB पर टॉप रेटेड घर, विला और रिज़ॉर्ट',
  'Top-rated homes, villas and resorts': 'टॉप रेटेड घर, विला और रिज़ॉर्ट',
  'Offers for you': 'आपके लिए ऑफ़र',
  'Copy a code and apply it at checkout': 'कोड कॉपी करें और पेमेंट के समय लगाएँ',
  'View all': 'सभी देखें',
  'New users': 'नए यूज़र',
  'Rewards members': 'रिवॉर्ड्स मेंबर',
  'Limited offer': 'सीमित ऑफ़र',
  'T&C apply': 'शर्तें लागू',
  'free GoCoins': 'फ्री GoCoins',
  'Join free, earn up to 5% back on every stay and unlock Silver, Gold and Platinum perks.': 'फ्री जुड़ें, हर स्टे पर 5% तक वापस पाएँ और Silver, Gold, Platinum फ़ायदे खोलें।',
  'See how it works': 'कैसे काम करता है',
  'Recently viewed': 'हाल ही में देखे गए',
  'Pick up where you left off': 'जहाँ छोड़ा था वहीं से शुरू करें',
  'Clear': 'हटाएँ',
  '/night': '/रात',
  'night': 'रात',
  'nights': 'रातें',
  'Use': 'चेकआउट पर',
  'at checkout and save': 'लगाएँ और बचाएँ',
  'first booking': 'पहली बुकिंग',
  'Handpicked places travellers love right now': 'यात्रियों की अभी की पसंदीदा जगहें',
  'Verified stays': 'वेरिफ़ाइड स्टे',
  'Every listing is checked by our team': 'हर लिस्टिंग हमारी टीम चेक करती है',
  'Instant Book': 'तुरंत बुकिंग',
  'Confirmed as soon as you pay': 'पेमेंट होते ही कन्फ़र्म',
  'UPI, cards, netbanking': 'UPI, कार्ड, नेटबैंकिंग',
  'Secure payments by Razorpay': 'Razorpay से सुरक्षित पेमेंट',
  'Help when you need it': 'ज़रूरत पर मदद',
  'Chat with host and support': 'होस्ट और सपोर्ट से चैट करें',
  // Nav
  'Explore': 'खोजें',
  'Home': 'होम',
  'Host': 'होस्ट',
  'Hosting': 'होस्टिंग',
  'Login': 'लॉग इन',
  'Wishlists': 'पसंदीदा',
  'Saved': 'सेव किए',
  'Trips': 'यात्राएँ',
  'Messages': 'मैसेज',
  'Profile': 'प्रोफ़ाइल',
  'Account': 'अकाउंट',
  'Rewards': 'रिवॉर्ड्स',
  'Log in': 'लॉग इन',
  'Sign up': 'साइन अप',
  'Host your property': 'अपनी प्रॉपर्टी लिस्ट करें',
  'Offers': 'ऑफ़र',
  // Listing page
  'What this place offers': 'यहाँ क्या-क्या मिलेगा',
  "Where you'll be": 'आप कहाँ रहेंगे',
  'Things to know': 'ज़रूरी बातें',
  'Reviews': 'रिव्यू',
  'Things to do nearby': 'आस-पास घूमने की जगहें',
  'Best time to visit': 'घूमने का सही समय',
  'Ideal trip': 'सही अवधि',
  'Nearest airport': 'नज़दीकी एयरपोर्ट',
  'Nearest railway station': 'नज़दीकी रेलवे स्टेशन',
  'Must-try food': 'ज़रूर चखें',
  'Local tip': 'लोकल टिप',
  'Open in Maps': 'मैप में खोलें',
  'Show all attractions': 'सभी जगहें देखें',
  'Show fewer': 'कम दिखाएँ',
  'What guests mention': 'मेहमान क्या कहते हैं',
  'Rating breakdown': 'रेटिंग का हिसाब',
  'Search reviews': 'रिव्यू में खोजें',
  'Show all': 'सभी देखें',
  'reviews': 'रिव्यू',
  'No reviews match': 'कोई रिव्यू नहीं मिला',
  // Offers page
  'Offers & rewards': 'ऑफ़र और रिवॉर्ड्स',
  'Deals, coupon codes and GoBnB Rewards in one place': 'डील्स, कूपन कोड और GoBnB रिवॉर्ड्स एक जगह',
  'All offers': 'सभी ऑफ़र',
  'How to use a coupon': 'कूपन कैसे लगाएँ',
  'Pick a stay and your dates': 'स्टे और तारीख़ चुनें',
  'Tap Reserve / Book now': 'Reserve / Book now दबाएँ',
  'Apply the code on the payment screen': 'पेमेंट स्क्रीन पर कोड लगाएँ',
  'GoBnB Rewards': 'GoBnB रिवॉर्ड्स',
  'Stays': 'स्टे',
  'back as GoCoins': 'GoCoins के रूप में वापस',
  'Your rewards': 'आपके रिवॉर्ड्स',
  'GoCoins balance': 'GoCoins बैलेंस',
  '1 GoCoin = ₹1. Use them at checkout.': '1 GoCoin = ₹1. पेमेंट के समय इस्तेमाल करें।',
  'Completed stays': 'पूरे हुए स्टे',
  'more stay to reach': 'और स्टे करें और बनें',
  'more stays to reach': 'और स्टे करें और बनें',
  'You are at the top tier!': 'आप सबसे ऊँचे टियर पर हैं!',
  'Your perks': 'आपके फ़ायदे',
  'All tiers': 'सभी टियर',
  'Find a stay': 'स्टे खोजें',
  'Sign in to see your coins': 'अपने कॉइन देखने के लिए लॉग इन करें',
  'Welcome bonus': 'वेलकम बोनस',
  'Earned from stays': 'स्टे से कमाए',
  'Used': 'इस्तेमाल किए',
  'Coming after your upcoming stays': 'आने वाले स्टे के बाद मिलेंगे',
  'Copied': 'कॉपी हो गया',
};

export const translate = (s, lang = getLang()) => (lang === 'hi' && HI[s]) || s;

/** const t = useT(); t('Offers for you') */
export function useT() {
  const [lang, setL] = useState(getLang);
  useEffect(() => {
    const on = () => setL(getLang());
    window.addEventListener('gobnb-lang', on);
    return () => window.removeEventListener('gobnb-lang', on);
  }, []);
  const t = (s) => translate(s, lang);
  t.lang = lang;
  return t;
}
