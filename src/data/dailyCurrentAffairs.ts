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
