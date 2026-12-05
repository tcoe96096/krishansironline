import type { DailyAffair } from './dailyCurrentAffairs';
export type GKEntry = {id:string;category:DailyAffair['category'];question:{en:string;hi:string};options:{en:string;hi:string}[];correct:number;explanation:{en:string;hi:string};source:string;sourceUrl:string;exams:string[]};
// Source-linked, reviewed practice questions; append new items with unique IDs.
export const GK_ENTRIES: GKEntry[] = [
  {
    "id": "gk-haryana-formation",
    "category": "Haryana State",
    "question": {
      "en": "When was Haryana formed?",
      "hi": "हरियाणा का गठन कब हुआ?"
    },
    "options": [
      {
        "en": "1 November 1966",
        "hi": "1 नवंबर 1966"
      },
      {
        "en": "1 May 1960",
        "hi": "1 मई 1960"
      },
      {
        "en": "15 August 1947",
        "hi": "15 अगस्त 1947"
      },
      {
        "en": "26 January 1950",
        "hi": "26 जनवरी 1950"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Haryana became a separate state on 1 November 1966.",
      "hi": "हरियाणा 1 नवंबर 1966 को अलग राज्य बना।"
    },
    "source": "Haryana Government",
    "sourceUrl": "https://www.haryana.gov.in/about-haryana/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-haryana-location",
    "category": "Haryana State",
    "question": {
      "en": "Haryana is situated in which part of India?",
      "hi": "हरियाणा भारत के किस भाग में स्थित है?"
    },
    "options": [
      {
        "en": "Southern",
        "hi": "दक्षिणी"
      },
      {
        "en": "Northern",
        "hi": "उत्तरी"
      },
      {
        "en": "North-eastern",
        "hi": "उत्तर-पूर्वी"
      },
      {
        "en": "Island region",
        "hi": "द्वीपीय क्षेत्र"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Haryana lies in northern India.",
      "hi": "हरियाणा उत्तरी भारत में स्थित है।"
    },
    "source": "Haryana Government",
    "sourceUrl": "https://www.haryana.gov.in/districts/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-haryana-delhi",
    "category": "Haryana State",
    "question": {
      "en": "Haryana surrounds Delhi on how many sides?",
      "hi": "हरियाणा दिल्ली को कितनी ओर से घेरता है?"
    },
    "options": [
      {
        "en": "One",
        "hi": "एक"
      },
      {
        "en": "Two",
        "hi": "दो"
      },
      {
        "en": "Three",
        "hi": "तीन"
      },
      {
        "en": "Four",
        "hi": "चार"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Haryana borders Delhi on three sides.",
      "hi": "हरियाणा दिल्ली को तीन ओर से घेरता है।"
    },
    "source": "Haryana Government",
    "sourceUrl": "https://www.haryana.gov.in/haryana-enterprise-promotion-board/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET"
    ]
  },
  {
    "id": "gk-isro-formed",
    "category": "Education & Science",
    "question": {
      "en": "When was ISRO formed?",
      "hi": "इसरो का गठन कब हुआ?"
    },
    "options": [
      {
        "en": "1962",
        "hi": "1962"
      },
      {
        "en": "1972",
        "hi": "1972"
      },
      {
        "en": "1975",
        "hi": "1975"
      },
      {
        "en": "1969",
        "hi": "1969"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "ISRO was established on 15 August 1969.",
      "hi": "इसरो का गठन 15 अगस्त 1969 को हुआ।"
    },
    "source": "ISRO",
    "sourceUrl": "https://www.isro.gov.in/profile.html",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-isro-hq",
    "category": "Education & Science",
    "question": {
      "en": "Where is ISRO headquartered?",
      "hi": "इसरो का मुख्यालय कहाँ है?"
    },
    "options": [
      {
        "en": "Bengaluru",
        "hi": "बेंगलुरु"
      },
      {
        "en": "Mumbai",
        "hi": "मुंबई"
      },
      {
        "en": "Delhi",
        "hi": "दिल्ली"
      },
      {
        "en": "Chennai",
        "hi": "चेन्नई"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "ISRO's headquarters is in Bengaluru.",
      "hi": "इसरो का मुख्यालय बेंगलुरु में है।"
    },
    "source": "ISRO",
    "sourceUrl": "https://www.isro.gov.in/profile.html",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-isro-predecessor",
    "category": "Education & Science",
    "question": {
      "en": "Which body preceded ISRO?",
      "hi": "इसरो से पहले कौन-सी संस्था थी?"
    },
    "options": [
      {
        "en": "DRDO",
        "hi": "डीआरडीओ"
      },
      {
        "en": "INCOSPAR",
        "hi": "इन्कोस्पार"
      },
      {
        "en": "CSIR",
        "hi": "सीएसआईआर"
      },
      {
        "en": "BARC",
        "hi": "बीएआरसी"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "INCOSPAR was established in 1962 and was succeeded by ISRO.",
      "hi": "इन्कोस्पार 1962 में स्थापित हुआ; बाद में इसरो ने उसका स्थान लिया।"
    },
    "source": "ISRO",
    "sourceUrl": "https://www.isro.gov.in/profile.html",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC"
    ]
  },
  {
    "id": "gk-un-charter-force",
    "category": "International",
    "question": {
      "en": "When did the UN Charter enter into force?",
      "hi": "संयुक्त राष्ट्र चार्टर कब लागू हुआ?"
    },
    "options": [
      {
        "en": "26 June 1945",
        "hi": "26 जून 1945"
      },
      {
        "en": "10 December 1948",
        "hi": "10 दिसंबर 1948"
      },
      {
        "en": "24 October 1945",
        "hi": "24 अक्टूबर 1945"
      },
      {
        "en": "1 January 1946",
        "hi": "1 जनवरी 1946"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Charter took effect on 24 October 1945.",
      "hi": "चार्टर 24 अक्टूबर 1945 को लागू हुआ।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-charter-place",
    "category": "International",
    "question": {
      "en": "Where was the UN Charter signed?",
      "hi": "संयुक्त राष्ट्र चार्टर पर कहाँ हस्ताक्षर हुए?"
    },
    "options": [
      {
        "en": "Paris",
        "hi": "पेरिस"
      },
      {
        "en": "London",
        "hi": "लंदन"
      },
      {
        "en": "Geneva",
        "hi": "जिनेवा"
      },
      {
        "en": "San Francisco",
        "hi": "सैन फ्रांसिस्को"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The Charter was signed in San Francisco on 26 June 1945.",
      "hi": "चार्टर पर 26 जून 1945 को सैन फ्रांसिस्को में हस्ताक्षर हुए।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC"
    ]
  },
  {
    "id": "gk-rbi-formed",
    "category": "Economy",
    "question": {
      "en": "When did the RBI commence operations?",
      "hi": "भारतीय रिजर्व बैंक ने कार्य कब शुरू किया?"
    },
    "options": [
      {
        "en": "1 April 1935",
        "hi": "1 अप्रैल 1935"
      },
      {
        "en": "1 April 1949",
        "hi": "1 अप्रैल 1949"
      },
      {
        "en": "1 July 1955",
        "hi": "1 जुलाई 1955"
      },
      {
        "en": "1 January 1934",
        "hi": "1 जनवरी 1934"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "RBI commenced operations on 1 April 1935 under the RBI Act, 1934.",
      "hi": "भारतीय रिजर्व बैंक ने आरबीआई अधिनियम, 1934 के तहत 1 अप्रैल 1935 को काम शुरू किया।"
    },
    "source": "RBI",
    "sourceUrl": "https://www.rbi.org.in/scripts/AboutUsDisplay.aspx",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-rbi-office",
    "category": "Economy",
    "question": {
      "en": "Where was RBI's central office permanently moved in 1937?",
      "hi": "1937 में आरबीआई का केंद्रीय कार्यालय स्थायी रूप से कहाँ स्थानांतरित हुआ?"
    },
    "options": [
      {
        "en": "Delhi",
        "hi": "दिल्ली"
      },
      {
        "en": "Mumbai",
        "hi": "मुंबई"
      },
      {
        "en": "Chennai",
        "hi": "चेन्नई"
      },
      {
        "en": "Pune",
        "hi": "पुणे"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The office moved from Kolkata to Mumbai in 1937.",
      "hi": "केंद्रीय कार्यालय 1937 में कोलकाता से मुंबई स्थानांतरित हुआ।"
    },
    "source": "RBI",
    "sourceUrl": "https://www.rbi.org.in/scripts/AboutUsDisplay.aspx",
    "exams": [
      "SSC",
      "HPSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-constitution-force",
    "category": "Constitution & Polity",
    "question": {
      "en": "On which date did the Indian Constitution generally come into force?",
      "hi": "भारतीय संविधान सामान्यतः कब लागू हुआ?"
    },
    "options": [
      {
        "en": "15 August 1947",
        "hi": "15 अगस्त 1947"
      },
      {
        "en": "26 November 1949",
        "hi": "26 नवंबर 1949"
      },
      {
        "en": "26 January 1950",
        "hi": "26 जनवरी 1950"
      },
      {
        "en": "2 October 1950",
        "hi": "2 अक्टूबर 1950"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Most provisions came into force on 26 January 1950; some took effect earlier.",
      "hi": "अधिकांश प्रावधान 26 जनवरी 1950 को लागू हुए; कुछ प्रावधान पहले प्रभावी हो चुके थे।"
    },
    "source": "Legislative Department",
    "sourceUrl": "https://www.legislative.gov.in/department?persona=Trainee-Officer",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-yoga-day",
    "category": "Important Days",
    "question": {
      "en": "When is International Day of Yoga observed?",
      "hi": "अंतरराष्ट्रीय योग दिवस कब मनाया जाता है?"
    },
    "options": [
      {
        "en": "5 June",
        "hi": "5 जून"
      },
      {
        "en": "1 June",
        "hi": "1 जून"
      },
      {
        "en": "11 July",
        "hi": "11 जुलाई"
      },
      {
        "en": "21 June",
        "hi": "21 जून"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The UN designated 21 June as International Day of Yoga in 2014.",
      "hi": "संयुक्त राष्ट्र ने 2014 में 21 जून को अंतरराष्ट्रीय योग दिवस घोषित किया।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/observances/yoga-day",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-environment-day",
    "category": "Environment",
    "question": {
      "en": "When is World Environment Day observed?",
      "hi": "विश्व पर्यावरण दिवस कब मनाया जाता है?"
    },
    "options": [
      {
        "en": "5 June",
        "hi": "5 जून"
      },
      {
        "en": "22 April",
        "hi": "22 अप्रैल"
      },
      {
        "en": "21 March",
        "hi": "21 मार्च"
      },
      {
        "en": "16 September",
        "hi": "16 सितंबर"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "World Environment Day is held on 5 June annually.",
      "hi": "विश्व पर्यावरण दिवस हर वर्ष 5 जून को मनाया जाता है।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/observances/environment-day/",
    "exams": [
      "UPSC",
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-water-day",
    "category": "Important Days",
    "question": {
      "en": "When is World Water Day observed?",
      "hi": "विश्व जल दिवस कब मनाया जाता है?"
    },
    "options": [
      {
        "en": "22 April",
        "hi": "22 अप्रैल"
      },
      {
        "en": "22 March",
        "hi": "22 मार्च"
      },
      {
        "en": "5 June",
        "hi": "5 जून"
      },
      {
        "en": "21 June",
        "hi": "21 जून"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "World Water Day falls on 22 March.",
      "hi": "विश्व जल दिवस 22 मार्च को मनाया जाता है।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/observances/list-days-weeks",
    "exams": [
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-peace-day",
    "category": "Important Days",
    "question": {
      "en": "When is International Day of Peace observed?",
      "hi": "अंतरराष्ट्रीय शांति दिवस कब मनाया जाता है?"
    },
    "options": [
      {
        "en": "24 October",
        "hi": "24 अक्टूबर"
      },
      {
        "en": "10 December",
        "hi": "10 दिसंबर"
      },
      {
        "en": "21 September",
        "hi": "21 सितंबर"
      },
      {
        "en": "8 March",
        "hi": "8 मार्च"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The International Day of Peace is observed on 21 September.",
      "hi": "अंतरराष्ट्रीय शांति दिवस 21 सितंबर को मनाया जाता है।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/observances/list-days-weeks",
    "exams": [
      "SSC",
      "HPSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-womens-day",
    "category": "Important Days",
    "question": {
      "en": "When is International Women's Day?",
      "hi": "अंतरराष्ट्रीय महिला दिवस कब है?"
    },
    "options": [
      {
        "en": "5 September",
        "hi": "5 सितंबर"
      },
      {
        "en": "11 October",
        "hi": "11 अक्टूबर"
      },
      {
        "en": "10 December",
        "hi": "10 दिसंबर"
      },
      {
        "en": "8 March",
        "hi": "8 मार्च"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "International Women's Day is observed on 8 March.",
      "hi": "अंतरराष्ट्रीय महिला दिवस 8 मार्च को मनाया जाता है।"
    },
    "source": "United Nations",
    "sourceUrl": "https://www.un.org/en/observances/list-days-weeks",
    "exams": [
      "SSC",
      "HPSC",
      "HSSC",
      "CET",
      "HTET"
    ]
  }
];
