import type { CurrentAffairItem } from '../types';

export type DailyAffair = Omit<CurrentAffairItem, 'category'> & {
  category: CurrentAffairItem['category'] | 'International' | 'Economy' | 'Environment' | 'Sports' | 'Culture' | 'Important Days';
  eventDate?: string;
  source: string;
  sourceUrl: string;
};

// Verified source-linked educational summaries. Preserve earlier items and deduplicate by id/source URL.
export const DAILY_AFFAIRS: DailyAffair[] = [
  {
    "id": "pib-2346017",
    "date": "2026-12-05",
    "eventDate": "2026-12-05",
    "category": "Environment",
    "title": {
      "en": "Soil Health Entrepreneurs initiative launched",
      "hi": "मृदा स्वास्थ्य उद्यमी पहल शुरू"
    },
    "summary": {
      "en": "On World Soil Day, the Union Agriculture Minister launched an initiative in Vidisha, Madhya Pradesh, aimed at developing 100,000 soil health entrepreneurs.",
      "hi": "विश्व मृदा दिवस पर केंद्रीय कृषि मंत्री ने मध्य प्रदेश के विदिशा में एक लाख मृदा स्वास्थ्य उद्यमी विकसित करने के उद्देश्य से पहल शुरू की।"
    },
    "relevance": {
      "en": "Soil conservation, sustainable agriculture and World Soil Day.",
      "hi": "मृदा संरक्षण, सतत कृषि एवं विश्व मृदा दिवस।"
    },
    "source": "PIB — Ministry of Agriculture",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2346017&lang=2&reg=48"
  },
  {
    "id": "pib-2345795",
    "date": "2026-12-04",
    "eventDate": "2026-12-04",
    "category": "Environment",
    "title": {
      "en": "Project Cheetah population reaches 66",
      "hi": "प्रोजेक्ट चीता के अंतर्गत चीतों की संख्या 66 हुई"
    },
    "summary": {
      "en": "At the national workshop in New Delhi on International Cheetah Day, the environment ministry reported 66 cheetahs in India and discussed a long-term conservation plan.",
      "hi": "अंतरराष्ट्रीय चीता दिवस पर नई दिल्ली में आयोजित राष्ट्रीय कार्यशाला में पर्यावरण मंत्रालय ने भारत में 66 चीतों की जानकारी दी और दीर्घकालीन संरक्षण योजना पर चर्चा की।"
    },
    "relevance": {
      "en": "Biodiversity, wildlife reintroduction and protected areas.",
      "hi": "जैव विविधता, वन्यजीव पुनर्स्थापन एवं संरक्षित क्षेत्र।"
    },
    "source": "PIB — Ministry of Environment",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2345795&reg=48&lang=2"
  },
  {
    "id": "pib-2345854",
    "date": "2026-12-04",
    "eventDate": "2026-12-04",
    "category": "Culture",
    "title": {
      "en": "National Gandhi Shilp Bazaar in Navi Mumbai",
      "hi": "नवी मुंबई में राष्ट्रीय गांधी शिल्प बाजार"
    },
    "summary": {
      "en": "A national handicrafts exhibition under the National Handicrafts Development Programme is scheduled for 4–13 December, with over 150 artisans expected to participate.",
      "hi": "राष्ट्रीय हस्तशिल्प विकास कार्यक्रम के अंतर्गत 4 से 13 दिसंबर तक राष्ट्रीय हस्तशिल्प प्रदर्शनी निर्धारित है, जिसमें 150 से अधिक शिल्पकारों की भागीदारी अपेक्षित है।"
    },
    "relevance": {
      "en": "Traditional crafts, artisan livelihoods and government programmes.",
      "hi": "पारंपरिक शिल्प, शिल्पकारों की आजीविका एवं सरकारी कार्यक्रम।"
    },
    "source": "PIB — Ministry of Textiles",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2345854&reg=48&lang=2"
  },
  {
    "id": "pib-2345493",
    "date": "2026-12-04",
    "eventDate": "2026-12-03",
    "category": "Culture",
    "title": {
      "en": "India joins UNESCO's multinational henna inscription",
      "hi": "यूनेस्को की बहुराष्ट्रीय मेहंदी विरासत सूची में भारत शामिल"
    },
    "summary": {
      "en": "India joined the multinational inscription of henna practices adopted in Xiamen, China, on 3 December. India now has 17 elements on UNESCO's intangible cultural heritage lists.",
      "hi": "3 दिसंबर को चीन के श्यामेन में मेहंदी से जुड़ी सांस्कृतिक परंपराओं की बहुराष्ट्रीय प्रविष्टि में भारत को शामिल किया गया। यूनेस्को की अमूर्त सांस्कृतिक विरासत सूचियों में भारत के अब 17 तत्व हैं।"
    },
    "relevance": {
      "en": "UNESCO, intangible cultural heritage, Indian culture.",
      "hi": "यूनेस्को, अमूर्त सांस्कृतिक विरासत, भारतीय संस्कृति।"
    },
    "source": "PIB — Ministry of Culture",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2345493&lang=1&reg=48"
  },
  {
    "id": "pib-2345331",
    "date": "2026-12-03",
    "eventDate": "2026-12-03",
    "category": "International",
    "title": {
      "en": "India–Tanzania defence cooperation meeting concludes",
      "hi": "भारत–तंजानिया रक्षा सहयोग बैठक संपन्न"
    },
    "summary": {
      "en": "The fifth Joint Defence Cooperation Committee meeting concluded in Jaipur on 3 December. The two countries reviewed training, maritime security and defence industry cooperation.",
      "hi": "संयुक्त रक्षा सहयोग समिति की पाँचवीं बैठक 3 दिसंबर को जयपुर में संपन्न हुई। दोनों देशों ने सैन्य प्रशिक्षण, समुद्री सुरक्षा और रक्षा उद्योग सहयोग की समीक्षा की।"
    },
    "relevance": {
      "en": "International relations and India–Africa cooperation.",
      "hi": "अंतरराष्ट्रीय संबंध एवं भारत-अफ्रीका सहयोग।"
    },
    "source": "PIB — Ministry of Defence",
    "sourceUrl": "https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2345331&lang=2&reg=48"
  },
  {
    "id": "pib-2344846",
    "date": "2026-12-02",
    "eventDate": "2026-12-02",
    "category": "Education & Science",
    "title": {
      "en": "New DRDO Chairman takes charge",
      "hi": "डीआरडीओ के नए अध्यक्ष ने पदभार संभाला"
    },
    "summary": {
      "en": "Dr Jagannath Nayak took charge as Chairman of the Defence Research and Development Organisation on 2 December 2026.",
      "hi": "डॉ. जगन्नाथ नायक ने 2 दिसंबर 2026 को रक्षा अनुसंधान एवं विकास संगठन के अध्यक्ष का पदभार संभाला।"
    },
    "relevance": {
      "en": "Scientific institutions and appointments.",
      "hi": "वैज्ञानिक संस्थाएँ एवं नियुक्तियाँ।"
    },
    "source": "PIB — Ministry of Defence",
    "sourceUrl": "https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2344846&lang=2&reg=48"
  }
];
