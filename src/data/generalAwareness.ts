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
  },
  {
    "id": "gk-un-organs",
    "category": "International",
    "question": {
      "en": "How many principal organs does the UN Charter establish?",
      "hi": "संयुक्त राष्ट्र चार्टर कितने प्रमुख अंग स्थापित करता है?"
    },
    "options": [
      {
        "en": "6",
        "hi": "6"
      },
      {
        "en": "4",
        "hi": "4"
      },
      {
        "en": "5",
        "hi": "5"
      },
      {
        "en": "7",
        "hi": "7"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 7 establishes six principal organs.",
      "hi": "अनुच्छेद 7 छह प्रमुख अंग स्थापित करता है।"
    },
    "source": "United Nations Charter — Article 7",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-members",
    "category": "International",
    "question": {
      "en": "Which UN organ includes all member states?",
      "hi": "संयुक्त राष्ट्र के किस अंग में सभी सदस्य देश शामिल हैं?"
    },
    "options": [
      {
        "en": "Security Council",
        "hi": "सुरक्षा परिषद"
      },
      {
        "en": "ECOSOC",
        "hi": "आर्थिक एवं सामाजिक परिषद"
      },
      {
        "en": "International Court of Justice",
        "hi": "अंतरराष्ट्रीय न्यायालय"
      },
      {
        "en": "General Assembly",
        "hi": "महासभा"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 9 provides for representation of every member in the General Assembly.",
      "hi": "अनुच्छेद 9 के अनुसार महासभा में सभी सदस्य शामिल होते हैं।"
    },
    "source": "United Nations Charter — Article 9",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-vote",
    "category": "International",
    "question": {
      "en": "How many votes does each member have in the General Assembly?",
      "hi": "महासभा में प्रत्येक सदस्य के कितने मत होते हैं?"
    },
    "options": [
      {
        "en": "Three",
        "hi": "तीन"
      },
      {
        "en": "Five",
        "hi": "पाँच"
      },
      {
        "en": "One",
        "hi": "एक"
      },
      {
        "en": "Two",
        "hi": "दो"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 18 gives each member one vote.",
      "hi": "अनुच्छेद 18 प्रत्येक सदस्य को एक मत देता है।"
    },
    "source": "United Nations Charter — Article 18",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-important",
    "category": "International",
    "question": {
      "en": "What majority is needed for important questions in the General Assembly?",
      "hi": "महासभा में महत्वपूर्ण प्रश्नों के लिए किस बहुमत की आवश्यकता होती है?"
    },
    "options": [
      {
        "en": "Three-fourths of total membership",
        "hi": "कुल सदस्यता का तीन-चौथाई"
      },
      {
        "en": "Two-thirds of members present and voting",
        "hi": "उपस्थित और मतदान करने वाले सदस्यों का दो-तिहाई"
      },
      {
        "en": "Simple majority",
        "hi": "साधारण बहुमत"
      },
      {
        "en": "Unanimity",
        "hi": "सर्वसम्मति"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 18(2) specifies a two-thirds majority of members present and voting.",
      "hi": "अनुच्छेद 18(2) उपस्थित और मतदान करने वाले सदस्यों के दो-तिहाई बहुमत का प्रावधान करता है।"
    },
    "source": "United Nations Charter — Article 18",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-sc-size",
    "category": "International",
    "question": {
      "en": "How many members constitute the Security Council?",
      "hi": "सुरक्षा परिषद में कितने सदस्य होते हैं?"
    },
    "options": [
      {
        "en": "15",
        "hi": "15"
      },
      {
        "en": "10",
        "hi": "10"
      },
      {
        "en": "20",
        "hi": "20"
      },
      {
        "en": "25",
        "hi": "25"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 23 sets the Council's membership at 15.",
      "hi": "अनुच्छेद 23 परिषद की सदस्य संख्या 15 निर्धारित करता है।"
    },
    "source": "United Nations Charter — Article 23",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-sc-term",
    "category": "International",
    "question": {
      "en": "What is the term of elected non-permanent Security Council members?",
      "hi": "सुरक्षा परिषद के निर्वाचित अस्थायी सदस्यों का कार्यकाल कितना है?"
    },
    "options": [
      {
        "en": "One year",
        "hi": "एक वर्ष"
      },
      {
        "en": "Three years",
        "hi": "तीन वर्ष"
      },
      {
        "en": "Five years",
        "hi": "पाँच वर्ष"
      },
      {
        "en": "Two years",
        "hi": "दो वर्ष"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 23(2) specifies a two-year term.",
      "hi": "अनुच्छेद 23(2) दो वर्ष का कार्यकाल निर्धारित करता है।"
    },
    "source": "United Nations Charter — Article 23",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-peace",
    "category": "International",
    "question": {
      "en": "Which organ bears primary responsibility for international peace and security?",
      "hi": "अंतरराष्ट्रीय शांति और सुरक्षा का प्राथमिक उत्तरदायित्व किस अंग का है?"
    },
    "options": [
      {
        "en": "Secretariat",
        "hi": "सचिवालय"
      },
      {
        "en": "ECOSOC",
        "hi": "आर्थिक एवं सामाजिक परिषद"
      },
      {
        "en": "Security Council",
        "hi": "सुरक्षा परिषद"
      },
      {
        "en": "General Assembly",
        "hi": "महासभा"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 24 assigns this responsibility to the Security Council.",
      "hi": "अनुच्छेद 24 यह उत्तरदायित्व सुरक्षा परिषद को देता है।"
    },
    "source": "United Nations Charter — Article 24",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-ecosoc",
    "category": "International",
    "question": {
      "en": "How many members does ECOSOC have under the Charter?",
      "hi": "चार्टर के अनुसार आर्थिक एवं सामाजिक परिषद में कितने सदस्य हैं?"
    },
    "options": [
      {
        "en": "45",
        "hi": "45"
      },
      {
        "en": "54",
        "hi": "54"
      },
      {
        "en": "15",
        "hi": "15"
      },
      {
        "en": "36",
        "hi": "36"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 61 provides for 54 members elected by the General Assembly.",
      "hi": "अनुच्छेद 61 महासभा द्वारा निर्वाचित 54 सदस्यों का प्रावधान करता है।"
    },
    "source": "United Nations Charter — Article 61",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-icj",
    "category": "International",
    "question": {
      "en": "Which organ is the principal judicial organ of the UN?",
      "hi": "संयुक्त राष्ट्र का प्रमुख न्यायिक अंग कौन-सा है?"
    },
    "options": [
      {
        "en": "International Court of Justice",
        "hi": "अंतरराष्ट्रीय न्यायालय"
      },
      {
        "en": "International Criminal Court",
        "hi": "अंतरराष्ट्रीय आपराधिक न्यायालय"
      },
      {
        "en": "Security Council",
        "hi": "सुरक्षा परिषद"
      },
      {
        "en": "General Assembly",
        "hi": "महासभा"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 92 identifies the ICJ as the principal judicial organ.",
      "hi": "अनुच्छेद 92 अंतरराष्ट्रीय न्यायालय को प्रमुख न्यायिक अंग बताता है।"
    },
    "source": "United Nations Charter — Article 92",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-sg",
    "category": "International",
    "question": {
      "en": "Who appoints the UN Secretary-General on the recommendation of the Security Council?",
      "hi": "सुरक्षा परिषद की सिफारिश पर संयुक्त राष्ट्र महासचिव की नियुक्ति कौन करता है?"
    },
    "options": [
      {
        "en": "ECOSOC",
        "hi": "आर्थिक एवं सामाजिक परिषद"
      },
      {
        "en": "International Court of Justice",
        "hi": "अंतरराष्ट्रीय न्यायालय"
      },
      {
        "en": "Trusteeship Council",
        "hi": "न्यास परिषद"
      },
      {
        "en": "General Assembly",
        "hi": "महासभा"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 97 assigns the appointment to the General Assembly.",
      "hi": "अनुच्छेद 97 नियुक्ति का अधिकार महासभा को देता है।"
    },
    "source": "United Nations Charter — Article 97",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-sovereign",
    "category": "International",
    "question": {
      "en": "Which principle underlies the UN according to Article 2(1)?",
      "hi": "अनुच्छेद 2(1) के अनुसार संयुक्त राष्ट्र किस सिद्धांत पर आधारित है?"
    },
    "options": [
      {
        "en": "Economic uniformity",
        "hi": "आर्थिक एकरूपता"
      },
      {
        "en": "Territorial expansion",
        "hi": "क्षेत्रीय विस्तार"
      },
      {
        "en": "Sovereign equality of members",
        "hi": "सदस्यों की संप्रभु समानता"
      },
      {
        "en": "Military supremacy",
        "hi": "सैन्य सर्वोच्चता"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 2(1) recognizes sovereign equality.",
      "hi": "अनुच्छेद 2(1) संप्रभु समानता को मान्यता देता है।"
    },
    "source": "United Nations Charter — Article 2",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-admission",
    "category": "International",
    "question": {
      "en": "Which organ admits new UN members upon the Security Council's recommendation?",
      "hi": "सुरक्षा परिषद की सिफारिश पर संयुक्त राष्ट्र के नए सदस्यों को कौन प्रवेश देता है?"
    },
    "options": [
      {
        "en": "ICJ",
        "hi": "अंतरराष्ट्रीय न्यायालय"
      },
      {
        "en": "General Assembly",
        "hi": "महासभा"
      },
      {
        "en": "Secretariat",
        "hi": "सचिवालय"
      },
      {
        "en": "ECOSOC",
        "hi": "आर्थिक एवं सामाजिक परिषद"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 4(2) sets out this admission process.",
      "hi": "अनुच्छेद 4(2) प्रवेश की इस प्रक्रिया का प्रावधान करता है।"
    },
    "source": "United Nations Charter — Article 4",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-chief-admin",
    "category": "International",
    "question": {
      "en": "Who is the chief administrative officer of the UN?",
      "hi": "संयुक्त राष्ट्र का मुख्य प्रशासनिक अधिकारी कौन है?"
    },
    "options": [
      {
        "en": "Secretary-General",
        "hi": "महासचिव"
      },
      {
        "en": "President of the General Assembly",
        "hi": "महासभा का अध्यक्ष"
      },
      {
        "en": "President of the ICJ",
        "hi": "अंतरराष्ट्रीय न्यायालय का अध्यक्ष"
      },
      {
        "en": "President of ECOSOC",
        "hi": "आर्थिक एवं सामाजिक परिषद का अध्यक्ष"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 97 assigns the administrative role to the Secretary-General.",
      "hi": "अनुच्छेद 97 महासचिव को मुख्य प्रशासनिक भूमिका देता है।"
    },
    "source": "United Nations Charter — Article 97",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-council-vote",
    "category": "International",
    "question": {
      "en": "How many votes does each Security Council member have?",
      "hi": "सुरक्षा परिषद के प्रत्येक सदस्य के कितने मत होते हैं?"
    },
    "options": [
      {
        "en": "Two",
        "hi": "दो"
      },
      {
        "en": "Four",
        "hi": "चार"
      },
      {
        "en": "Five",
        "hi": "पाँच"
      },
      {
        "en": "One",
        "hi": "एक"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 27(1) assigns one vote to each Council member.",
      "hi": "अनुच्छेद 27(1) प्रत्येक परिषद सदस्य को एक मत देता है।"
    },
    "source": "United Nations Charter — Article 27",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-self-defense",
    "category": "International",
    "question": {
      "en": "Which Charter article recognizes the inherent right of self-defence?",
      "hi": "चार्टर का कौन-सा अनुच्छेद आत्मरक्षा के अंतर्निहित अधिकार को मान्यता देता है?"
    },
    "options": [
      {
        "en": "7",
        "hi": "7"
      },
      {
        "en": "97",
        "hi": "97"
      },
      {
        "en": "51",
        "hi": "51"
      },
      {
        "en": "24",
        "hi": "24"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 51 recognizes individual or collective self-defence subject to its conditions.",
      "hi": "अनुच्छेद 51 अपनी शर्तों के अधीन व्यक्तिगत या सामूहिक आत्मरक्षा को मान्यता देता है।"
    },
    "source": "United Nations Charter — Article 51",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-un-charter-priority",
    "category": "International",
    "question": {
      "en": "Which article gives Charter obligations priority over conflicting obligations under other international agreements?",
      "hi": "कौन-सा अनुच्छेद अन्य अंतरराष्ट्रीय समझौतों से टकराव होने पर चार्टर के दायित्वों को प्राथमिकता देता है?"
    },
    "options": [
      {
        "en": "18",
        "hi": "18"
      },
      {
        "en": "103",
        "hi": "103"
      },
      {
        "en": "51",
        "hi": "51"
      },
      {
        "en": "92",
        "hi": "92"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 103 establishes the priority rule.",
      "hi": "अनुच्छेद 103 प्राथमिकता का नियम स्थापित करता है।"
    },
    "source": "United Nations Charter — Article 103",
    "sourceUrl": "https://www.un.org/en/about-us/un-charter/full-text",
    "exams": [
      "UPSC",
      "HPSC",
      "SSC",
      "HSSC",
      "CET"
    ]
  },
  {
    "id": "gk-constitution-art-14",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns legal equality?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद विधि के समक्ष समानता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 14",
        "hi": "अनुच्छेद 14"
      },
      {
        "en": "Article 15",
        "hi": "अनुच्छेद 15"
      },
      {
        "en": "Article 16",
        "hi": "अनुच्छेद 16"
      },
      {
        "en": "Article 17",
        "hi": "अनुच्छेद 17"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 14 addresses legal equality.",
      "hi": "अनुच्छेद 14 का विषय विधि के समक्ष समानता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 14",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-16",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns equal opportunity in government employment?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद लोक नियोजन में अवसर की समानता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 14",
        "hi": "अनुच्छेद 14"
      },
      {
        "en": "Article 17",
        "hi": "अनुच्छेद 17"
      },
      {
        "en": "Article 19",
        "hi": "अनुच्छेद 19"
      },
      {
        "en": "Article 16",
        "hi": "अनुच्छेद 16"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 16 addresses equal opportunity in government employment.",
      "hi": "अनुच्छेद 16 का विषय लोक नियोजन में अवसर की समानता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 16",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-17",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns abolition of untouchability?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद अस्पृश्यता का अंत से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 16",
        "hi": "अनुच्छेद 16"
      },
      {
        "en": "Article 18",
        "hi": "अनुच्छेद 18"
      },
      {
        "en": "Article 17",
        "hi": "अनुच्छेद 17"
      },
      {
        "en": "Article 14",
        "hi": "अनुच्छेद 14"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 17 addresses abolition of untouchability.",
      "hi": "अनुच्छेद 17 का विषय अस्पृश्यता का अंत है।"
    },
    "source": "Legislative Department — Constitution of India, Article 17",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-18",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns abolition of titles?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद उपाधियों का अंत से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 19",
        "hi": "अनुच्छेद 19"
      },
      {
        "en": "Article 18",
        "hi": "अनुच्छेद 18"
      },
      {
        "en": "Article 15",
        "hi": "अनुच्छेद 15"
      },
      {
        "en": "Article 17",
        "hi": "अनुच्छेद 17"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 18 addresses abolition of titles.",
      "hi": "अनुच्छेद 18 का विषय उपाधियों का अंत है।"
    },
    "source": "Legislative Department — Constitution of India, Article 18",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-21",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns life and personal liberty?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद जीवन और व्यक्तिगत स्वतंत्रता की सुरक्षा से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 21",
        "hi": "अनुच्छेद 21"
      },
      {
        "en": "Article 19",
        "hi": "अनुच्छेद 19"
      },
      {
        "en": "Article 20",
        "hi": "अनुच्छेद 20"
      },
      {
        "en": "Article 22",
        "hi": "अनुच्छेद 22"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 21 addresses life and personal liberty.",
      "hi": "अनुच्छेद 21 का विषय जीवन और व्यक्तिगत स्वतंत्रता की सुरक्षा है।"
    },
    "source": "Legislative Department — Constitution of India, Article 21",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-21a",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns right to education?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद शिक्षा का अधिकार से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 19",
        "hi": "अनुच्छेद 19"
      },
      {
        "en": "Article 23",
        "hi": "अनुच्छेद 23"
      },
      {
        "en": "Article 30",
        "hi": "अनुच्छेद 30"
      },
      {
        "en": "Article 21A",
        "hi": "अनुच्छेद 21A"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 21A addresses right to education.",
      "hi": "अनुच्छेद 21A का विषय शिक्षा का अधिकार है।"
    },
    "source": "Legislative Department — Constitution of India, Article 21A",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-23",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns prohibition of human trafficking and forced labour?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद मानव तस्करी और बलात् श्रम का निषेध से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 24",
        "hi": "अनुच्छेद 24"
      },
      {
        "en": "Article 25",
        "hi": "अनुच्छेद 25"
      },
      {
        "en": "Article 23",
        "hi": "अनुच्छेद 23"
      },
      {
        "en": "Article 22",
        "hi": "अनुच्छेद 22"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 23 addresses prohibition of human trafficking and forced labour.",
      "hi": "अनुच्छेद 23 का विषय मानव तस्करी और बलात् श्रम का निषेध है।"
    },
    "source": "Legislative Department — Constitution of India, Article 23",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-25",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns freedom of conscience and religious practice?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद अंतःकरण और धर्म के आचरण की स्वतंत्रता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 29",
        "hi": "अनुच्छेद 29"
      },
      {
        "en": "Article 25",
        "hi": "अनुच्छेद 25"
      },
      {
        "en": "Article 26",
        "hi": "अनुच्छेद 26"
      },
      {
        "en": "Article 27",
        "hi": "अनुच्छेद 27"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 25 addresses freedom of conscience and religious practice.",
      "hi": "अनुच्छेद 25 का विषय अंतःकरण और धर्म के आचरण की स्वतंत्रता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 25",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=5",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-30",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns minorities' right to run educational institutions?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद अल्पसंख्यकों का शिक्षण संस्थाओं की स्थापना एवं प्रशासन का अधिकार से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 30",
        "hi": "अनुच्छेद 30"
      },
      {
        "en": "Article 25",
        "hi": "अनुच्छेद 25"
      },
      {
        "en": "Article 28",
        "hi": "अनुच्छेद 28"
      },
      {
        "en": "Article 32",
        "hi": "अनुच्छेद 32"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 30 addresses minorities' right to run educational institutions.",
      "hi": "अनुच्छेद 30 का विषय अल्पसंख्यकों का शिक्षण संस्थाओं की स्थापना एवं प्रशासन का अधिकार है।"
    },
    "source": "Legislative Department — Constitution of India, Article 30",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=6",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-32",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns constitutional remedies for fundamental rights?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद मौलिक अधिकारों के प्रवर्तन हेतु संवैधानिक उपचार से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 29",
        "hi": "अनुच्छेद 29"
      },
      {
        "en": "Article 35",
        "hi": "अनुच्छेद 35"
      },
      {
        "en": "Article 40",
        "hi": "अनुच्छेद 40"
      },
      {
        "en": "Article 32",
        "hi": "अनुच्छेद 32"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 32 addresses constitutional remedies for fundamental rights.",
      "hi": "अनुच्छेद 32 का विषय मौलिक अधिकारों के प्रवर्तन हेतु संवैधानिक उपचार है।"
    },
    "source": "Legislative Department — Constitution of India, Article 32",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=6",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-39a",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns equal justice and free legal aid?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद समान न्याय एवं निःशुल्क विधिक सहायता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 44",
        "hi": "अनुच्छेद 44"
      },
      {
        "en": "Article 48A",
        "hi": "अनुच्छेद 48A"
      },
      {
        "en": "Article 39A",
        "hi": "अनुच्छेद 39A"
      },
      {
        "en": "Article 40",
        "hi": "अनुच्छेद 40"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 39A addresses equal justice and free legal aid.",
      "hi": "अनुच्छेद 39A का विषय समान न्याय एवं निःशुल्क विधिक सहायता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 39A",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=6",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-40",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns organisation of village panchayats?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद ग्राम पंचायतों का संगठन से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 43",
        "hi": "अनुच्छेद 43"
      },
      {
        "en": "Article 40",
        "hi": "अनुच्छेद 40"
      },
      {
        "en": "Article 39A",
        "hi": "अनुच्छेद 39A"
      },
      {
        "en": "Article 41",
        "hi": "अनुच्छेद 41"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 40 addresses organisation of village panchayats.",
      "hi": "अनुच्छेद 40 का विषय ग्राम पंचायतों का संगठन है।"
    },
    "source": "Legislative Department — Constitution of India, Article 40",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-42",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns humane working conditions and maternity relief?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद मानवीय कार्य दशाएँ और प्रसूति सहायता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 42",
        "hi": "अनुच्छेद 42"
      },
      {
        "en": "Article 40",
        "hi": "अनुच्छेद 40"
      },
      {
        "en": "Article 43",
        "hi": "अनुच्छेद 43"
      },
      {
        "en": "Article 44",
        "hi": "अनुच्छेद 44"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 42 addresses humane working conditions and maternity relief.",
      "hi": "अनुच्छेद 42 का विषय मानवीय कार्य दशाएँ और प्रसूति सहायता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 42",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-44",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns uniform civil code?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद समान नागरिक संहिता से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 42",
        "hi": "अनुच्छेद 42"
      },
      {
        "en": "Article 45",
        "hi": "अनुच्छेद 45"
      },
      {
        "en": "Article 46",
        "hi": "अनुच्छेद 46"
      },
      {
        "en": "Article 44",
        "hi": "अनुच्छेद 44"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 44 addresses uniform civil code.",
      "hi": "अनुच्छेद 44 का विषय समान नागरिक संहिता है।"
    },
    "source": "Legislative Department — Constitution of India, Article 44",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-45",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns early childhood care and education below six years?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद छह वर्ष से कम आयु के बच्चों की देखभाल और शिक्षा से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 44",
        "hi": "अनुच्छेद 44"
      },
      {
        "en": "Article 46",
        "hi": "अनुच्छेद 46"
      },
      {
        "en": "Article 45",
        "hi": "अनुच्छेद 45"
      },
      {
        "en": "Article 21A",
        "hi": "अनुच्छेद 21A"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 45 addresses early childhood care and education below six years.",
      "hi": "अनुच्छेद 45 का विषय छह वर्ष से कम आयु के बच्चों की देखभाल और शिक्षा है।"
    },
    "source": "Legislative Department — Constitution of India, Article 45",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-47",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns nutrition and public health?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद पोषण स्तर और सार्वजनिक स्वास्थ्य में सुधार से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 49",
        "hi": "अनुच्छेद 49"
      },
      {
        "en": "Article 47",
        "hi": "अनुच्छेद 47"
      },
      {
        "en": "Article 45",
        "hi": "अनुच्छेद 45"
      },
      {
        "en": "Article 48",
        "hi": "अनुच्छेद 48"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 47 addresses nutrition and public health.",
      "hi": "अनुच्छेद 47 का विषय पोषण स्तर और सार्वजनिक स्वास्थ्य में सुधार है।"
    },
    "source": "Legislative Department — Constitution of India, Article 47",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-48a",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns environmental and wildlife protection by the State?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद राज्य द्वारा पर्यावरण और वन्यजीव संरक्षण से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 48A",
        "hi": "अनुच्छेद 48A"
      },
      {
        "en": "Article 46",
        "hi": "अनुच्छेद 46"
      },
      {
        "en": "Article 49",
        "hi": "अनुच्छेद 49"
      },
      {
        "en": "Article 51",
        "hi": "अनुच्छेद 51"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Article 48A addresses environmental and wildlife protection by the State.",
      "hi": "अनुच्छेद 48A का विषय राज्य द्वारा पर्यावरण और वन्यजीव संरक्षण है।"
    },
    "source": "Legislative Department — Constitution of India, Article 48A",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-50",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns separation of judiciary and executive?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद न्यायपालिका को कार्यपालिका से अलग करना से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 48",
        "hi": "अनुच्छेद 48"
      },
      {
        "en": "Article 49",
        "hi": "अनुच्छेद 49"
      },
      {
        "en": "Article 51",
        "hi": "अनुच्छेद 51"
      },
      {
        "en": "Article 50",
        "hi": "अनुच्छेद 50"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Article 50 addresses separation of judiciary and executive.",
      "hi": "अनुच्छेद 50 का विषय न्यायपालिका को कार्यपालिका से अलग करना है।"
    },
    "source": "Legislative Department — Constitution of India, Article 50",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-51",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns promotion of international peace?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद अंतरराष्ट्रीय शांति को बढ़ावा देना से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 50",
        "hi": "अनुच्छेद 50"
      },
      {
        "en": "Article 51A",
        "hi": "अनुच्छेद 51A"
      },
      {
        "en": "Article 51",
        "hi": "अनुच्छेद 51"
      },
      {
        "en": "Article 48A",
        "hi": "अनुच्छेद 48A"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Article 51 addresses promotion of international peace.",
      "hi": "अनुच्छेद 51 का विषय अंतरराष्ट्रीय शांति को बढ़ावा देना है।"
    },
    "source": "Legislative Department — Constitution of India, Article 51",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-constitution-art-51a",
    "category": "Constitution & Polity",
    "question": {
      "en": "Which Article of the Indian Constitution concerns fundamental duties?",
      "hi": "भारतीय संविधान का कौन-सा अनुच्छेद मौलिक कर्तव्य से संबंधित है?"
    },
    "options": [
      {
        "en": "Article 51",
        "hi": "अनुच्छेद 51"
      },
      {
        "en": "Article 51A",
        "hi": "अनुच्छेद 51A"
      },
      {
        "en": "Article 39A",
        "hi": "अनुच्छेद 39A"
      },
      {
        "en": "Article 48A",
        "hi": "अनुच्छेद 48A"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Article 51A addresses fundamental duties.",
      "hi": "अनुच्छेद 51A का विषय मौलिक कर्तव्य है।"
    },
    "source": "Legislative Department — Constitution of India, Article 51A",
    "sourceUrl": "https://www.legislative.gov.in/static/uploads/2025/08/b9a933fb88c0a5afba254256bc55a3f0.pdf#page=7",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-hry-panipat-first-year",
    "category": "Haryana State",
    "question": {
      "en": "When was the First Battle of Panipat fought?",
      "hi": "पानीपत का प्रथम युद्ध किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1526",
        "hi": "1526"
      },
      {
        "en": "1556",
        "hi": "1556"
      },
      {
        "en": "1761",
        "hi": "1761"
      },
      {
        "en": "1527",
        "hi": "1527"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The first battle took place in 1526.",
      "hi": "प्रथम युद्ध 1526 में हुआ।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/first-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-second-year",
    "category": "Haryana State",
    "question": {
      "en": "When was the Second Battle of Panipat fought?",
      "hi": "पानीपत का द्वितीय युद्ध किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1526",
        "hi": "1526"
      },
      {
        "en": "1576",
        "hi": "1576"
      },
      {
        "en": "1761",
        "hi": "1761"
      },
      {
        "en": "1556",
        "hi": "1556"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The second battle took place in 1556.",
      "hi": "द्वितीय युद्ध 1556 में हुआ।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/second-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-third-year",
    "category": "Haryana State",
    "question": {
      "en": "When was the Third Battle of Panipat fought?",
      "hi": "पानीपत का तृतीय युद्ध किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1764",
        "hi": "1764"
      },
      {
        "en": "1556",
        "hi": "1556"
      },
      {
        "en": "1761",
        "hi": "1761"
      },
      {
        "en": "1757",
        "hi": "1757"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The third battle took place in 1761.",
      "hi": "तृतीय युद्ध 1761 में हुआ।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/third-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-first-lodi",
    "category": "Haryana State",
    "question": {
      "en": "Which Delhi Sultan opposed Babur at Panipat in 1526?",
      "hi": "1526 में पानीपत में बाबर का सामना किस दिल्ली सुल्तान से हुआ?"
    },
    "options": [
      {
        "en": "Alauddin Khalji",
        "hi": "अलाउद्दीन खिलजी"
      },
      {
        "en": "Ibrahim Lodi",
        "hi": "इब्राहिम लोदी"
      },
      {
        "en": "Sikandar Lodi",
        "hi": "सिकंदर लोदी"
      },
      {
        "en": "Bahlul Lodi",
        "hi": "बहलोल लोदी"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Babur fought Ibrahim Lodi in the first battle.",
      "hi": "प्रथम युद्ध बाबर और इब्राहिम लोदी के बीच हुआ।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/first-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-second-hemu",
    "category": "Haryana State",
    "question": {
      "en": "Who opposed Akbar's forces at Panipat in 1556?",
      "hi": "1556 में पानीपत में अकबर की सेना का सामना किससे हुआ?"
    },
    "options": [
      {
        "en": "Hemu",
        "hi": "हेमू"
      },
      {
        "en": "Ibrahim Lodi",
        "hi": "इब्राहिम लोदी"
      },
      {
        "en": "Rana Sanga",
        "hi": "राणा सांगा"
      },
      {
        "en": "Ahmad Shah Durrani",
        "hi": "अहमद शाह दुर्रानी"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Hemu was the opposing ruler at the second battle.",
      "hi": "द्वितीय युद्ध में अकबर की सेना के विरुद्ध हेमू थे।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/second-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-third-maratha",
    "category": "Haryana State",
    "question": {
      "en": "Which power opposed Ahmad Shah Durrani at Panipat in 1761?",
      "hi": "1761 में पानीपत में अहमद शाह दुर्रानी का सामना किस शक्ति से हुआ?"
    },
    "options": [
      {
        "en": "Mughal Empire under Babur",
        "hi": "बाबर का मुगल साम्राज्य"
      },
      {
        "en": "Lodi dynasty",
        "hi": "लोदी वंश"
      },
      {
        "en": "British East India Company",
        "hi": "ब्रिटिश ईस्ट इंडिया कंपनी"
      },
      {
        "en": "Maratha Empire",
        "hi": "मराठा साम्राज्य"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "A Maratha expeditionary force fought Durrani's coalition.",
      "hi": "मराठा सेना ने दुर्रानी के गठबंधन का सामना किया।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/third-battle/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-kurukshetra-town",
    "category": "Haryana State",
    "question": {
      "en": "Which town is historically regarded as the heart of Kurukshetra?",
      "hi": "किस नगर को ऐतिहासिक रूप से कुरुक्षेत्र का प्रमुख केंद्र माना जाता है?"
    },
    "options": [
      {
        "en": "Narnaul",
        "hi": "नारनौल"
      },
      {
        "en": "Rewari",
        "hi": "रेवाड़ी"
      },
      {
        "en": "Thanesar",
        "hi": "थानेसर"
      },
      {
        "en": "Hansi",
        "hi": "हांसी"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Thanesar is a major historical centre of Kurukshetra.",
      "hi": "थानेसर कुरुक्षेत्र का प्रमुख ऐतिहासिक केंद्र है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://kurukshetra.gov.in/towns-of-kurukshetra/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-kurukshetra-district",
    "category": "Haryana State",
    "question": {
      "en": "In which year was Kurukshetra district created?",
      "hi": "कुरुक्षेत्र जिले का गठन किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1996",
        "hi": "1996"
      },
      {
        "en": "1973",
        "hi": "1973"
      },
      {
        "en": "1966",
        "hi": "1966"
      },
      {
        "en": "1989",
        "hi": "1989"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The district administration records its creation in 1973.",
      "hi": "जिला प्रशासन के अनुसार कुरुक्षेत्र जिला 1973 में बना।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://kurukshetra.gov.in/sub-divisional-magistrate/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-hansi-george",
    "category": "Haryana State",
    "question": {
      "en": "Which Irish adventurer made Hansi his capital in the late eighteenth century?",
      "hi": "अठारहवीं शताब्दी के अंत में किस आयरिश साहसी ने हांसी को अपनी राजधानी बनाया?"
    },
    "options": [
      {
        "en": "George Thomas",
        "hi": "जॉर्ज थॉमस"
      },
      {
        "en": "James Tod",
        "hi": "जेम्स टॉड"
      },
      {
        "en": "Robert Clive",
        "hi": "रॉबर्ट क्लाइव"
      },
      {
        "en": "Warren Hastings",
        "hi": "वॉरेन हेस्टिंग्स"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "George Thomas made Hansi the centre of his independent kingdom.",
      "hi": "जॉर्ज थॉमस ने हांसी को अपने स्वतंत्र राज्य की राजधानी बनाया।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://hansi.haryana.gov.in/history/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-hansi-district-date",
    "category": "Haryana State",
    "question": {
      "en": "On which date was Hansi designated Haryana's 23rd district?",
      "hi": "हांसी को हरियाणा का 23वां जिला किस तिथि को घोषित किया गया?"
    },
    "options": [
      {
        "en": "1 November 1966",
        "hi": "1 नवंबर 1966"
      },
      {
        "en": "22 December 2016",
        "hi": "22 दिसंबर 2016"
      },
      {
        "en": "15 August 2025",
        "hi": "15 अगस्त 2025"
      },
      {
        "en": "22 December 2025",
        "hi": "22 दिसंबर 2025"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The official Hansi district portal gives 22 December 2025.",
      "hi": "हांसी के आधिकारिक जिला पोर्टल के अनुसार यह तिथि 22 दिसंबर 2025 है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://hansi.haryana.gov.in/about-district/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-tilyar",
    "category": "Haryana State",
    "question": {
      "en": "In which district is Tilyar Lake located?",
      "hi": "तिलियार झील किस जिले में स्थित है?"
    },
    "options": [
      {
        "en": "Sirsa",
        "hi": "सिरसा"
      },
      {
        "en": "Karnal",
        "hi": "करनाल"
      },
      {
        "en": "Rohtak",
        "hi": "रोहतक"
      },
      {
        "en": "Panipat",
        "hi": "पानीपत"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Tilyar Lake is located in Rohtak district.",
      "hi": "तिलियार झील रोहतक जिले में है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://www.haryana.gov.in/places-of-interest/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-haryana-water-divide",
    "category": "Haryana State",
    "question": {
      "en": "Haryana forms a water divide between which two major river systems?",
      "hi": "हरियाणा किन दो प्रमुख नदी प्रणालियों के बीच जल विभाजक बनाता है?"
    },
    "options": [
      {
        "en": "Mahanadi and Kaveri",
        "hi": "महानदी और कावेरी"
      },
      {
        "en": "Ganga and Indus",
        "hi": "गंगा और सिंधु"
      },
      {
        "en": "Narmada and Tapi",
        "hi": "नर्मदा और ताप्ती"
      },
      {
        "en": "Godavari and Krishna",
        "hi": "गोदावरी और कृष्णा"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The state lies across the Ganga–Indus water divide.",
      "hi": "राज्य गंगा-सिंधु जल विभाजक क्षेत्र में स्थित है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://www.haryana.gov.in/geography/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-haryana-dunes",
    "category": "Haryana State",
    "question": {
      "en": "Which part of Haryana is associated with sand dunes?",
      "hi": "हरियाणा के किस भाग में रेतीले टीले पाए जाते हैं?"
    },
    "options": [
      {
        "en": "South-west",
        "hi": "दक्षिण-पश्चिम"
      },
      {
        "en": "North-east",
        "hi": "उत्तर-पूर्व"
      },
      {
        "en": "East only",
        "hi": "केवल पूर्व"
      },
      {
        "en": "Central urban areas only",
        "hi": "केवल मध्यवर्ती शहरी क्षेत्र"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The south-western region contains sand dunes.",
      "hi": "दक्षिण-पश्चिमी क्षेत्र में रेतीले टीले मिलते हैं।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://www.haryana.gov.in/geography/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-haryana-sultanpur",
    "category": "Haryana State",
    "question": {
      "en": "Which place in Haryana is known for its bird sanctuary?",
      "hi": "हरियाणा का कौन-सा स्थान पक्षी अभयारण्य के लिए प्रसिद्ध है?"
    },
    "options": [
      {
        "en": "Thanesar",
        "hi": "थानेसर"
      },
      {
        "en": "Hansi",
        "hi": "हांसी"
      },
      {
        "en": "Panipat",
        "hi": "पानीपत"
      },
      {
        "en": "Sultanpur",
        "hi": "सुल्तानपुर"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Sultanpur is a well-known bird habitat.",
      "hi": "सुल्तानपुर प्रसिद्ध पक्षी आवास है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://www.haryana.gov.in/places-of-interest/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-panipat-weavers",
    "category": "Haryana State",
    "question": {
      "en": "Which Haryana city is known as the City of Weavers?",
      "hi": "हरियाणा का कौन-सा शहर बुनकरों की नगरी कहलाता है?"
    },
    "options": [
      {
        "en": "Hisar",
        "hi": "हिसार"
      },
      {
        "en": "Panchkula",
        "hi": "पंचकूला"
      },
      {
        "en": "Panipat",
        "hi": "पानीपत"
      },
      {
        "en": "Ambala",
        "hi": "अंबाला"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The official district portal describes Panipat as the City of Weavers.",
      "hi": "जिला पोर्टल पानीपत को बुनकरों की नगरी कहता है।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://panipat.gov.in/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-hry-hansi-mint",
    "category": "Haryana State",
    "question": {
      "en": "Which town housed George Thomas's own mint?",
      "hi": "जॉर्ज थॉमस ने अपनी टकसाल किस नगर में स्थापित की?"
    },
    "options": [
      {
        "en": "Pehowa",
        "hi": "पिहोवा"
      },
      {
        "en": "Hansi",
        "hi": "हांसी"
      },
      {
        "en": "Karnal",
        "hi": "करनाल"
      },
      {
        "en": "Rohtak",
        "hi": "रोहतक"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Hansi was the site of his mint.",
      "hi": "हांसी में उसकी टकसाल थी।"
    },
    "source": "Haryana Government — official state/district portal",
    "sourceUrl": "https://hansi.haryana.gov.in/history/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET"
    ]
  },
  {
    "id": "gk-geo-area-rank",
    "category": "National",
    "question": {
      "en": "What is India's world rank by area?",
      "hi": "क्षेत्रफल के आधार पर भारत का विश्व में कौन-सा स्थान है?"
    },
    "options": [
      {
        "en": "7th",
        "hi": "सातवाँ"
      },
      {
        "en": "5th",
        "hi": "पाँचवाँ"
      },
      {
        "en": "6th",
        "hi": "छठा"
      },
      {
        "en": "8th",
        "hi": "आठवाँ"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "India ranks seventh by geographical area.",
      "hi": "भारत क्षेत्रफल में सातवें स्थान पर है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-geo-mainland-lat",
    "category": "National",
    "question": {
      "en": "What is the latitudinal extent of mainland India?",
      "hi": "भारत की मुख्य भूमि का अक्षांशीय विस्तार क्या है?"
    },
    "options": [
      {
        "en": "6°4′ N–37°6′ N",
        "hi": "6°4′ उ.–37°6′ उ."
      },
      {
        "en": "8°4′ S–37°6′ N",
        "hi": "8°4′ द.–37°6′ उ."
      },
      {
        "en": "10°4′ N–40°6′ N",
        "hi": "10°4′ उ.–40°6′ उ."
      },
      {
        "en": "8°4′ N–37°6′ N",
        "hi": "8°4′ उ.–37°6′ उ."
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The mainland spans 8°4′ N to 37°6′ N.",
      "hi": "मुख्य भूमि 8°4′ उत्तरी से 37°6′ उत्तरी अक्षांश तक है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-geo-long",
    "category": "National",
    "question": {
      "en": "What is India's longitudinal extent?",
      "hi": "भारत का देशांतरीय विस्तार क्या है?"
    },
    "options": [
      {
        "en": "68°7′ W–97°25′ W",
        "hi": "68°7′ प.–97°25′ प."
      },
      {
        "en": "70°7′ E–100°25′ E",
        "hi": "70°7′ पू.–100°25′ पू."
      },
      {
        "en": "68°7′ E–97°25′ E",
        "hi": "68°7′ पू.–97°25′ पू."
      },
      {
        "en": "60°7′ E–90°25′ E",
        "hi": "60°7′ पू.–90°25′ पू."
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "India extends between 68°7′ E and 97°25′ E.",
      "hi": "भारत 68°7′ पूर्वी से 97°25′ पूर्वी देशांतर तक है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-geo-hemisphere",
    "category": "National",
    "question": {
      "en": "In which hemisphere is India entirely situated relative to the equator?",
      "hi": "भूमध्य रेखा के सापेक्ष भारत पूरी तरह किस गोलार्ध में स्थित है?"
    },
    "options": [
      {
        "en": "Neither",
        "hi": "कोई नहीं"
      },
      {
        "en": "Northern",
        "hi": "उत्तरी"
      },
      {
        "en": "Southern",
        "hi": "दक्षिणी"
      },
      {
        "en": "Both",
        "hi": "दोनों"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "India lies north of the equator.",
      "hi": "भारत भूमध्य रेखा के उत्तर में है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-geo-ns",
    "category": "National",
    "question": {
      "en": "Approximately how far does mainland India extend north to south?",
      "hi": "भारत की मुख्य भूमि का उत्तर-दक्षिण विस्तार लगभग कितना है?"
    },
    "options": [
      {
        "en": "3,214 km",
        "hi": "3,214 किमी"
      },
      {
        "en": "2,933 km",
        "hi": "2,933 किमी"
      },
      {
        "en": "2,000 km",
        "hi": "2,000 किमी"
      },
      {
        "en": "4,500 km",
        "hi": "4,500 किमी"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The north–south extent is about 3,214 km.",
      "hi": "उत्तर-दक्षिण विस्तार लगभग 3,214 किमी है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-geo-ew",
    "category": "National",
    "question": {
      "en": "Approximately how far does India extend east to west?",
      "hi": "भारत का पूर्व-पश्चिम विस्तार लगभग कितना है?"
    },
    "options": [
      {
        "en": "3,214 km",
        "hi": "3,214 किमी"
      },
      {
        "en": "1,500 km",
        "hi": "1,500 किमी"
      },
      {
        "en": "4,000 km",
        "hi": "4,000 किमी"
      },
      {
        "en": "2,933 km",
        "hi": "2,933 किमी"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The east–west extent is about 2,933 km.",
      "hi": "पूर्व-पश्चिम विस्तार लगभग 2,933 किमी है।"
    },
    "source": "Government of India — India Fact Sheet",
    "sourceUrl": "https://www.hcicolombo.gov.in/page.php?id=fact-sheet-india",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-wetlands-purpose",
    "category": "Environment",
    "question": {
      "en": "Which ecosystems are the focus of the Ramsar Convention?",
      "hi": "रामसर अभिसमय किन पारिस्थितिक तंत्रों पर केंद्रित है?"
    },
    "options": [
      {
        "en": "Alpine glaciers",
        "hi": "पर्वतीय हिमनद"
      },
      {
        "en": "Dry grasslands only",
        "hi": "केवल शुष्क घासभूमि"
      },
      {
        "en": "Wetlands",
        "hi": "आर्द्रभूमि"
      },
      {
        "en": "Deserts",
        "hi": "मरुस्थल"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The treaty supports wetland conservation and wise use.",
      "hi": "यह संधि आर्द्रभूमि संरक्षण और विवेकपूर्ण उपयोग पर केंद्रित है।"
    },
    "source": "Convention on Wetlands",
    "sourceUrl": "https://www.ramsar.org/about-convention-wetlands",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-wetlands-adopt",
    "category": "Environment",
    "question": {
      "en": "In which year was the Ramsar Convention adopted?",
      "hi": "रामसर अभिसमय किस वर्ष अपनाया गया?"
    },
    "options": [
      {
        "en": "2015",
        "hi": "2015"
      },
      {
        "en": "1971",
        "hi": "1971"
      },
      {
        "en": "1975",
        "hi": "1975"
      },
      {
        "en": "1992",
        "hi": "1992"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The convention was adopted in 1971.",
      "hi": "अभिसमय 1971 में अपनाया गया।"
    },
    "source": "Convention on Wetlands",
    "sourceUrl": "https://www.ramsar.org/about-convention-wetlands",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-wetlands-country",
    "category": "Environment",
    "question": {
      "en": "In which country was the Ramsar Convention adopted?",
      "hi": "रामसर अभिसमय किस देश में अपनाया गया?"
    },
    "options": [
      {
        "en": "Iran",
        "hi": "ईरान"
      },
      {
        "en": "India",
        "hi": "भारत"
      },
      {
        "en": "France",
        "hi": "फ्रांस"
      },
      {
        "en": "Brazil",
        "hi": "ब्राजील"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Ramsar is a city in Iran.",
      "hi": "रामसर ईरान का नगर है।"
    },
    "source": "Convention on Wetlands",
    "sourceUrl": "https://www.ramsar.org/about-convention-wetlands",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-wetlands-force",
    "category": "Environment",
    "question": {
      "en": "In which year did the Ramsar Convention enter into force?",
      "hi": "रामसर अभिसमय किस वर्ष प्रभावी हुआ?"
    },
    "options": [
      {
        "en": "1971",
        "hi": "1971"
      },
      {
        "en": "1985",
        "hi": "1985"
      },
      {
        "en": "1993",
        "hi": "1993"
      },
      {
        "en": "1975",
        "hi": "1975"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The convention entered into force in 1975.",
      "hi": "अभिसमय 1975 में प्रभावी हुआ।"
    },
    "source": "Convention on Wetlands",
    "sourceUrl": "https://www.ramsar.org/about-convention-wetlands",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-cbd-force",
    "category": "Environment",
    "question": {
      "en": "In which year did the Convention on Biological Diversity enter into force?",
      "hi": "जैव विविधता अभिसमय किस वर्ष प्रभावी हुआ?"
    },
    "options": [
      {
        "en": "1987",
        "hi": "1987"
      },
      {
        "en": "2016",
        "hi": "2016"
      },
      {
        "en": "1993",
        "hi": "1993"
      },
      {
        "en": "1971",
        "hi": "1971"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The CBD became effective on 29 December 1993.",
      "hi": "जैव विविधता अभिसमय 29 दिसंबर 1993 को प्रभावी हुआ।"
    },
    "source": "Convention on Biological Diversity",
    "sourceUrl": "https://www.cbd.int/intro/default.shtml",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-cbd-objectives",
    "category": "Environment",
    "question": {
      "en": "How many main objectives does the Convention on Biological Diversity have?",
      "hi": "जैव विविधता अभिसमय के कितने प्रमुख उद्देश्य हैं?"
    },
    "options": [
      {
        "en": "Five",
        "hi": "पाँच"
      },
      {
        "en": "Three",
        "hi": "तीन"
      },
      {
        "en": "One",
        "hi": "एक"
      },
      {
        "en": "Two",
        "hi": "दो"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Its aims concern conservation, sustainable use, and equitable benefit-sharing.",
      "hi": "इसके उद्देश्य संरक्षण, सतत उपयोग और लाभों के न्यायसंगत बंटवारे से संबंधित हैं।"
    },
    "source": "Convention on Biological Diversity",
    "sourceUrl": "https://www.cbd.int/intro/default.shtml",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-paris-year",
    "category": "Environment",
    "question": {
      "en": "When was the Paris Agreement adopted?",
      "hi": "पेरिस समझौता कब अपनाया गया?"
    },
    "options": [
      {
        "en": "2015",
        "hi": "2015"
      },
      {
        "en": "1997",
        "hi": "1997"
      },
      {
        "en": "1992",
        "hi": "1992"
      },
      {
        "en": "2022",
        "hi": "2022"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The agreement was adopted in December 2015.",
      "hi": "समझौता दिसंबर 2015 में अपनाया गया।"
    },
    "source": "UNFCCC",
    "sourceUrl": "https://unfccc.int/essential-information",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-paris-cop",
    "category": "Environment",
    "question": {
      "en": "At which COP was the Paris Agreement adopted?",
      "hi": "पेरिस समझौता किस COP में अपनाया गया?"
    },
    "options": [
      {
        "en": "COP15",
        "hi": "COP15"
      },
      {
        "en": "COP26",
        "hi": "COP26"
      },
      {
        "en": "COP28",
        "hi": "COP28"
      },
      {
        "en": "COP21",
        "hi": "COP21"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The adoption took place at COP21.",
      "hi": "इसे COP21 में अपनाया गया।"
    },
    "source": "UNFCCC",
    "sourceUrl": "https://unfccc.int/essential-information",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-paris-force",
    "category": "Environment",
    "question": {
      "en": "When did the Paris Agreement enter into force?",
      "hi": "पेरिस समझौता कब प्रभावी हुआ?"
    },
    "options": [
      {
        "en": "5 June 1992",
        "hi": "5 जून 1992"
      },
      {
        "en": "1 January 2020",
        "hi": "1 जनवरी 2020"
      },
      {
        "en": "4 November 2016",
        "hi": "4 नवंबर 2016"
      },
      {
        "en": "12 December 2015",
        "hi": "12 दिसंबर 2015"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The agreement became effective on 4 November 2016.",
      "hi": "समझौता 4 नवंबर 2016 को प्रभावी हुआ।"
    },
    "source": "UNFCCC",
    "sourceUrl": "https://unfccc.int/process/the-paris-agreement/status-of-ratification",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-paris-issue",
    "category": "Environment",
    "question": {
      "en": "What issue is addressed by the Paris Agreement?",
      "hi": "पेरिस समझौता किस समस्या से संबंधित है?"
    },
    "options": [
      {
        "en": "Nuclear disarmament",
        "hi": "परमाणु निरस्त्रीकरण"
      },
      {
        "en": "Climate change",
        "hi": "जलवायु परिवर्तन"
      },
      {
        "en": "International postal services",
        "hi": "अंतरराष्ट्रीय डाक सेवाएं"
      },
      {
        "en": "Maritime piracy",
        "hi": "समुद्री डकैती"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The agreement concerns the global response to climate change.",
      "hi": "समझौता जलवायु परिवर्तन के विरुद्ध वैश्विक प्रयासों से संबंधित है।"
    },
    "source": "UNFCCC",
    "sourceUrl": "https://unfccc.int/essential-information",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-length",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of length?",
      "hi": "लंबाई की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      },
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "ampere (A)",
        "hi": "एम्पियर (A)"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "metre (m) is the SI base unit of length.",
      "hi": "लंबाई की SI मूल इकाई मीटर (m) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-mass",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of mass?",
      "hi": "द्रव्यमान की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "ampere (A)",
        "hi": "एम्पियर (A)"
      },
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "kilogram (kg) is the SI base unit of mass.",
      "hi": "द्रव्यमान की SI मूल इकाई किलोग्राम (kg) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-time",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of time?",
      "hi": "समय की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      },
      {
        "en": "ampere (A)",
        "hi": "एम्पियर (A)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "second (s) is the SI base unit of time.",
      "hi": "समय की SI मूल इकाई सेकंड (s) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-current",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of electric current?",
      "hi": "विद्युत धारा की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "ampere (A)",
        "hi": "एम्पियर (A)"
      },
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      },
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "ampere (A) is the SI base unit of electric current.",
      "hi": "विद्युत धारा की SI मूल इकाई एम्पियर (A) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-temperature",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of thermodynamic temperature?",
      "hi": "ऊष्मागतिक तापमान की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "kelvin (K)",
        "hi": "केल्विन (K)"
      },
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      },
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "kelvin (K) is the SI base unit of thermodynamic temperature.",
      "hi": "ऊष्मागतिक तापमान की SI मूल इकाई केल्विन (K) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-amount",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of amount of substance?",
      "hi": "पदार्थ की मात्रा की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      },
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "mole (mol)",
        "hi": "मोल (mol)"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "mole (mol) is the SI base unit of amount of substance.",
      "hi": "पदार्थ की मात्रा की SI मूल इकाई मोल (mol) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-light",
    "category": "Education & Science",
    "question": {
      "en": "What is the SI base unit of luminous intensity?",
      "hi": "ज्योति तीव्रता की SI मूल इकाई क्या है?"
    },
    "options": [
      {
        "en": "kilogram (kg)",
        "hi": "किलोग्राम (kg)"
      },
      {
        "en": "second (s)",
        "hi": "सेकंड (s)"
      },
      {
        "en": "candela (cd)",
        "hi": "कैंडेला (cd)"
      },
      {
        "en": "metre (m)",
        "hi": "मीटर (m)"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "candela (cd) is the SI base unit of luminous intensity.",
      "hi": "ज्योति तीव्रता की SI मूल इकाई कैंडेला (cd) है।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-si-count",
    "category": "Education & Science",
    "question": {
      "en": "How many SI base units are there?",
      "hi": "SI में कितनी मूल इकाइयाँ हैं?"
    },
    "options": [
      {
        "en": "8",
        "hi": "8"
      },
      {
        "en": "7",
        "hi": "7"
      },
      {
        "en": "5",
        "hi": "5"
      },
      {
        "en": "6",
        "hi": "6"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The SI uses seven base units.",
      "hi": "SI में सात मूल इकाइयाँ हैं।"
    },
    "source": "BIPM — SI base units",
    "sourceUrl": "https://www.bipm.org/en/measurement-units/si-base-units",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-monetary",
    "category": "Economy",
    "question": {
      "en": "Which institution formulates and implements India's monetary policy?",
      "hi": "भारत की मौद्रिक नीति का निर्माण और क्रियान्वयन कौन-सी संस्था करती है?"
    },
    "options": [
      {
        "en": "RBI",
        "hi": "आरबीआई"
      },
      {
        "en": "SEBI",
        "hi": "सेबी"
      },
      {
        "en": "CAG",
        "hi": "कैग"
      },
      {
        "en": "NITI Aayog",
        "hi": "नीति आयोग"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The Reserve Bank of India manages monetary policy.",
      "hi": "भारतीय रिजर्व बैंक मौद्रिक नीति का संचालन करता है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-objective",
    "category": "Economy",
    "question": {
      "en": "What is the primary objective of India's monetary policy framework?",
      "hi": "भारत की मौद्रिक नीति व्यवस्था का प्राथमिक उद्देश्य क्या है?"
    },
    "options": [
      {
        "en": "Maximum tax revenue",
        "hi": "अधिकतम कर राजस्व"
      },
      {
        "en": "Fixing all retail prices",
        "hi": "सभी खुदरा मूल्य निर्धारित करना"
      },
      {
        "en": "Eliminating foreign trade",
        "hi": "विदेश व्यापार समाप्त करना"
      },
      {
        "en": "Price stability while keeping growth in mind",
        "hi": "वृद्धि को ध्यान में रखते हुए मूल्य स्थिरता"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Price stability is the primary objective, with growth also considered.",
      "hi": "मूल्य स्थिरता प्राथमिक उद्देश्य है, जिसमें आर्थिक वृद्धि का भी ध्यान रखा जाता है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-coins",
    "category": "Economy",
    "question": {
      "en": "Who mints Indian coins that RBI puts into circulation?",
      "hi": "आरबीआई द्वारा प्रचलन में लाए जाने वाले भारतीय सिक्कों का निर्माण कौन करता है?"
    },
    "options": [
      {
        "en": "Commercial banks",
        "hi": "वाणिज्यिक बैंक"
      },
      {
        "en": "NITI Aayog",
        "hi": "नीति आयोग"
      },
      {
        "en": "Government of India",
        "hi": "भारत सरकार"
      },
      {
        "en": "SEBI",
        "hi": "सेबी"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Government of India mints coins; RBI puts them into circulation.",
      "hi": "भारत सरकार सिक्कों का निर्माण करती है; आरबीआई उन्हें प्रचलन में लाता है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-banker",
    "category": "Economy",
    "question": {
      "en": "Which institution acts as banker to the central and state governments?",
      "hi": "कौन-सी संस्था केंद्र और राज्य सरकारों के बैंकर के रूप में कार्य करती है?"
    },
    "options": [
      {
        "en": "TRAI",
        "hi": "ट्राई"
      },
      {
        "en": "RBI",
        "hi": "आरबीआई"
      },
      {
        "en": "SEBI",
        "hi": "सेबी"
      },
      {
        "en": "IRDAI",
        "hi": "आईआरडीएआई"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Banking for governments is a function of RBI.",
      "hi": "सरकारों के लिए बैंकिंग आरबीआई का एक कार्य है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-forex",
    "category": "Economy",
    "question": {
      "en": "Which institution manages foreign exchange under FEMA?",
      "hi": "फेमा के अंतर्गत विदेशी मुद्रा का प्रबंधन कौन-सी संस्था करती है?"
    },
    "options": [
      {
        "en": "RBI",
        "hi": "आरबीआई"
      },
      {
        "en": "Election Commission",
        "hi": "निर्वाचन आयोग"
      },
      {
        "en": "UGC",
        "hi": "यूजीसी"
      },
      {
        "en": "ISRO",
        "hi": "इसरो"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Foreign exchange management is a responsibility of RBI.",
      "hi": "विदेशी मुद्रा का प्रबंधन आरबीआई की जिम्मेदारी है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-banks",
    "category": "Economy",
    "question": {
      "en": "Which institution acts as banker to banks in India?",
      "hi": "भारत में बैंकों के बैंक के रूप में कौन-सी संस्था कार्य करती है?"
    },
    "options": [
      {
        "en": "UPSC",
        "hi": "यूपीएससी"
      },
      {
        "en": "SEBI",
        "hi": "सेबी"
      },
      {
        "en": "CAG",
        "hi": "कैग"
      },
      {
        "en": "RBI",
        "hi": "आरबीआई"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "RBI maintains banking accounts of scheduled banks.",
      "hi": "आरबीआई अनुसूचित बैंकों के बैंकिंग खाते रखता है।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-regulation",
    "category": "Economy",
    "question": {
      "en": "Which institution regulates and supervises India's banking system?",
      "hi": "भारत की बैंकिंग व्यवस्था का विनियमन और पर्यवेक्षण कौन करता है?"
    },
    "options": [
      {
        "en": "TRAI",
        "hi": "ट्राई"
      },
      {
        "en": "Election Commission",
        "hi": "निर्वाचन आयोग"
      },
      {
        "en": "RBI",
        "hi": "आरबीआई"
      },
      {
        "en": "UGC",
        "hi": "यूजीसी"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Banking regulation and supervision are RBI functions.",
      "hi": "बैंकिंग विनियमन और पर्यवेक्षण आरबीआई के कार्य हैं।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-rbi-nationalisation",
    "category": "Economy",
    "question": {
      "en": "In which year was the Reserve Bank of India nationalised?",
      "hi": "भारतीय रिजर्व बैंक का राष्ट्रीयकरण किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1969",
        "hi": "1969"
      },
      {
        "en": "1949",
        "hi": "1949"
      },
      {
        "en": "1935",
        "hi": "1935"
      },
      {
        "en": "1955",
        "hi": "1955"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "RBI became publicly owned in 1949.",
      "hi": "आरबीआई 1949 में सार्वजनिक स्वामित्व में आया।"
    },
    "source": "Reserve Bank of India — About Us",
    "sourceUrl": "https://www.rbi.org.in/Scripts/AboutUsDisplay.aspx",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-uprising",
    "category": "National",
    "question": {
      "en": "In which year did the great uprising against British rule occur?",
      "hi": "ब्रिटिश शासन के विरुद्ध महान विद्रोह किस वर्ष हुआ?"
    },
    "options": [
      {
        "en": "1857",
        "hi": "1857"
      },
      {
        "en": "1885",
        "hi": "1885"
      },
      {
        "en": "1905",
        "hi": "1905"
      },
      {
        "en": "1919",
        "hi": "1919"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The uprising took place in 1857.",
      "hi": "महान विद्रोह 1857 में हुआ।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-ghadar",
    "category": "National",
    "question": {
      "en": "In which year did the formation of the Ghadar Party take place or begin?",
      "hi": "गदर पार्टी की स्थापना किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1905",
        "hi": "1905"
      },
      {
        "en": "1919",
        "hi": "1919"
      },
      {
        "en": "1925",
        "hi": "1925"
      },
      {
        "en": "1913",
        "hi": "1913"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The formation of the Ghadar Party dates to 1913.",
      "hi": "गदर पार्टी की स्थापना का वर्ष 1913 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-champaran",
    "category": "National",
    "question": {
      "en": "In which year did the Champaran Satyagraha take place or begin?",
      "hi": "चंपारण सत्याग्रह किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1920",
        "hi": "1920"
      },
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1917",
        "hi": "1917"
      },
      {
        "en": "1915",
        "hi": "1915"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Champaran Satyagraha dates to 1917.",
      "hi": "चंपारण सत्याग्रह का वर्ष 1917 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-noncooperation",
    "category": "National",
    "question": {
      "en": "In which year did the launch of the Non-Cooperation Movement take place or begin?",
      "hi": "असहयोग आंदोलन की शुरुआत किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1920",
        "hi": "1920"
      },
      {
        "en": "1917",
        "hi": "1917"
      },
      {
        "en": "1922",
        "hi": "1922"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The launch of the Non-Cooperation Movement dates to 1920.",
      "hi": "असहयोग आंदोलन की शुरुआत का वर्ष 1920 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-chaurichaura",
    "category": "National",
    "question": {
      "en": "In which year did the Chauri Chaura incident take place or begin?",
      "hi": "चौरी चौरा की घटना किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1922",
        "hi": "1922"
      },
      {
        "en": "1920",
        "hi": "1920"
      },
      {
        "en": "1925",
        "hi": "1925"
      },
      {
        "en": "1931",
        "hi": "1931"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The Chauri Chaura incident dates to 1922.",
      "hi": "चौरी चौरा की घटना का वर्ष 1922 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-kakori",
    "category": "National",
    "question": {
      "en": "In which year did the Kakori incident take place or begin?",
      "hi": "काकोरी की घटना किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1919",
        "hi": "1919"
      },
      {
        "en": "1922",
        "hi": "1922"
      },
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1925",
        "hi": "1925"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The Kakori incident dates to 1925.",
      "hi": "काकोरी की घटना का वर्ष 1925 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-chittagong",
    "category": "National",
    "question": {
      "en": "In which year did the Chittagong Armoury Raid take place or begin?",
      "hi": "चटगाँव शस्त्रागार कांड किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1925",
        "hi": "1925"
      },
      {
        "en": "1942",
        "hi": "1942"
      },
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1922",
        "hi": "1922"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Chittagong Armoury Raid dates to 1930.",
      "hi": "चटगाँव शस्त्रागार कांड का वर्ष 1930 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-dandi",
    "category": "National",
    "question": {
      "en": "In which year did the Dandi March take place or begin?",
      "hi": "दांडी यात्रा किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1942",
        "hi": "1942"
      },
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1920",
        "hi": "1920"
      },
      {
        "en": "1925",
        "hi": "1925"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The Dandi March dates to 1930.",
      "hi": "दांडी यात्रा का वर्ष 1930 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-quitindia",
    "category": "National",
    "question": {
      "en": "In which year did the Quit India Movement take place or begin?",
      "hi": "भारत छोड़ो आंदोलन किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1942",
        "hi": "1942"
      },
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1935",
        "hi": "1935"
      },
      {
        "en": "1946",
        "hi": "1946"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The Quit India Movement dates to 1942.",
      "hi": "भारत छोड़ो आंदोलन का वर्ष 1942 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-navy",
    "category": "National",
    "question": {
      "en": "In which year did the Royal Indian Navy revolt take place or begin?",
      "hi": "रॉयल इंडियन नेवी विद्रोह किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1930",
        "hi": "1930"
      },
      {
        "en": "1942",
        "hi": "1942"
      },
      {
        "en": "1947",
        "hi": "1947"
      },
      {
        "en": "1946",
        "hi": "1946"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The Royal Indian Navy revolt dates to 1946.",
      "hi": "रॉयल इंडियन नेवी विद्रोह का वर्ष 1946 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-alipore",
    "category": "National",
    "question": {
      "en": "In which year did the Alipore conspiracy case take place or begin?",
      "hi": "अलीपुर षड्यंत्र मामला किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1913",
        "hi": "1913"
      },
      {
        "en": "1925",
        "hi": "1925"
      },
      {
        "en": "1908",
        "hi": "1908"
      },
      {
        "en": "1905",
        "hi": "1905"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Alipore conspiracy case dates to 1908.",
      "hi": "अलीपुर षड्यंत्र मामला का वर्ष 1908 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-rampa",
    "category": "National",
    "question": {
      "en": "In which year did the beginning of the Rampa rebellion (1922–24) take place or begin?",
      "hi": "रम्पा विद्रोह (1922–24) की शुरुआत किस वर्ष हुई या आरंभ हुई?"
    },
    "options": [
      {
        "en": "1942",
        "hi": "1942"
      },
      {
        "en": "1922",
        "hi": "1922"
      },
      {
        "en": "1917",
        "hi": "1917"
      },
      {
        "en": "1930",
        "hi": "1930"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The beginning of the Rampa rebellion (1922–24) dates to 1922.",
      "hi": "रम्पा विद्रोह (1922–24) की शुरुआत का वर्ष 1922 है।"
    },
    "source": "PIB — Saga of Freedom exhibition chronology",
    "sourceUrl": "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1863913&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-dandi-start",
    "category": "National",
    "question": {
      "en": "When did Gandhi begin the Dandi March?",
      "hi": "गांधीजी ने दांडी यात्रा कब आरंभ की?"
    },
    "options": [
      {
        "en": "12 March 1930",
        "hi": "12 मार्च 1930"
      },
      {
        "en": "6 April 1930",
        "hi": "6 अप्रैल 1930"
      },
      {
        "en": "8 August 1942",
        "hi": "8 अगस्त 1942"
      },
      {
        "en": "26 January 1930",
        "hi": "26 जनवरी 1930"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The march began on 12 March 1930 as a protest against the salt tax.",
      "hi": "नमक कर के विरोध में यात्रा 12 मार्च 1930 को आरंभ हुई।"
    },
    "source": "PIB — Dandi March",
    "sourceUrl": "https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=8343",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-champaran-state",
    "category": "National",
    "question": {
      "en": "In which present-day state did the Champaran Satyagraha occur?",
      "hi": "चंपारण सत्याग्रह वर्तमान में किस राज्य में हुआ था?"
    },
    "options": [
      {
        "en": "Gujarat",
        "hi": "गुजरात"
      },
      {
        "en": "Bihar",
        "hi": "बिहार"
      },
      {
        "en": "Punjab",
        "hi": "पंजाब"
      },
      {
        "en": "Odisha",
        "hi": "ओडिशा"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Champaran Satyagraha took place in Bihar in 1917.",
      "hi": "चंपारण सत्याग्रह बिहार में 1917 में हुआ।"
    },
    "source": "PIB — Champaran Satyagraha",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1514199&lang=2&reg=48",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-gandhi-return",
    "category": "National",
    "question": {
      "en": "In which year did Gandhi return to India from South Africa?",
      "hi": "गांधीजी दक्षिण अफ्रीका से भारत किस वर्ष लौटे?"
    },
    "options": [
      {
        "en": "1905",
        "hi": "1905"
      },
      {
        "en": "1917",
        "hi": "1917"
      },
      {
        "en": "1915",
        "hi": "1915"
      },
      {
        "en": "1920",
        "hi": "1920"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Gandhi returned to India in 1915.",
      "hi": "गांधीजी 1915 में भारत लौटे।"
    },
    "source": "PIB — Mahatma Gandhi",
    "sourceUrl": "https://www.pib.gov.in/newsite/printrelease.aspx?lang=2&reg=3&relid=151265",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-history-kheda-state",
    "category": "National",
    "question": {
      "en": "In which present-day state did the Kheda Satyagraha occur?",
      "hi": "खेड़ा सत्याग्रह वर्तमान में किस राज्य में हुआ था?"
    },
    "options": [
      {
        "en": "Bihar",
        "hi": "बिहार"
      },
      {
        "en": "Punjab",
        "hi": "पंजाब"
      },
      {
        "en": "Rajasthan",
        "hi": "राजस्थान"
      },
      {
        "en": "Gujarat",
        "hi": "गुजरात"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Kheda is in Gujarat.",
      "hi": "खेड़ा गुजरात में है।"
    },
    "source": "PIB — Gandhi's early satyagrahas",
    "sourceUrl": "https://www.pib.gov.in/newsite/printrelease.aspx?lang=2&reg=3&relid=151265",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-dholavira-civilisation",
    "category": "Culture",
    "question": {
      "en": "Which civilisation is associated with Dholavira?",
      "hi": "धोलावीरा किस सभ्यता से संबंधित है?"
    },
    "options": [
      {
        "en": "Harappan",
        "hi": "हड़प्पा"
      },
      {
        "en": "Mauryan",
        "hi": "मौर्य"
      },
      {
        "en": "Gupta",
        "hi": "गुप्त"
      },
      {
        "en": "Chola",
        "hi": "चोल"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Dholavira is an archaeological site of the Harappan civilisation.",
      "hi": "धोलावीरा हड़प्पा सभ्यता का पुरातात्विक स्थल है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/1645/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-dholavira-state",
    "category": "Culture",
    "question": {
      "en": "In which state is Dholavira situated?",
      "hi": "धोलावीरा किस राज्य में स्थित है?"
    },
    "options": [
      {
        "en": "Haryana",
        "hi": "हरियाणा"
      },
      {
        "en": "Punjab",
        "hi": "पंजाब"
      },
      {
        "en": "Bihar",
        "hi": "बिहार"
      },
      {
        "en": "Gujarat",
        "hi": "गुजरात"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "Dholavira is in Gujarat's Kachchh region.",
      "hi": "धोलावीरा गुजरात के कच्छ क्षेत्र में है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/1645/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-dholavira-island",
    "category": "Culture",
    "question": {
      "en": "On which island in the Rann of Kachchh is Dholavira located?",
      "hi": "कच्छ के रण में धोलावीरा किस द्वीप पर है?"
    },
    "options": [
      {
        "en": "Elephanta",
        "hi": "एलीफेंटा"
      },
      {
        "en": "Diu",
        "hi": "दीव"
      },
      {
        "en": "Khadir",
        "hi": "खादिर"
      },
      {
        "en": "Majuli",
        "hi": "माजुली"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The ancient settlement is on Khadir island.",
      "hi": "प्राचीन बस्ती खादिर द्वीप पर स्थित है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/1645/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-dholavira-period",
    "category": "Culture",
    "question": {
      "en": "Which period broadly corresponds to ancient Dholavira's occupation?",
      "hi": "प्राचीन धोलावीरा की बसावट मुख्यतः किस काल की है?"
    },
    "options": [
      {
        "en": "1200–1500 CE",
        "hi": "1200–1500 ईस्वी"
      },
      {
        "en": "3000–1500 BCE",
        "hi": "3000–1500 ईसा पूर्व"
      },
      {
        "en": "600–300 BCE",
        "hi": "600–300 ईसा पूर्व"
      },
      {
        "en": "300–600 CE",
        "hi": "300–600 ईस्वी"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Its archaeological occupation spans roughly 3000 to 1500 BCE.",
      "hi": "इसकी पुरातात्विक बसावट लगभग 3000 से 1500 ईसा पूर्व की है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/1645/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-ajanta-faith",
    "category": "Culture",
    "question": {
      "en": "Ajanta's early cave monuments are associated with which religious tradition?",
      "hi": "अजंता के प्रारंभिक गुफा स्मारक किस धार्मिक परंपरा से जुड़े हैं?"
    },
    "options": [
      {
        "en": "Buddhism",
        "hi": "बौद्ध धर्म"
      },
      {
        "en": "Sikhism",
        "hi": "सिख धर्म"
      },
      {
        "en": "Christianity",
        "hi": "ईसाई धर्म"
      },
      {
        "en": "Zoroastrianism",
        "hi": "पारसी धर्म"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "Ajanta preserves Buddhist religious art and architecture.",
      "hi": "अजंता बौद्ध धार्मिक कला और स्थापत्य को संरक्षित करती है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/242/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-ajanta-early-date",
    "category": "Culture",
    "question": {
      "en": "To which centuries BCE do the earliest Ajanta cave monuments date?",
      "hi": "अजंता के सबसे पुराने गुफा स्मारक ईसा पूर्व की किन शताब्दियों के हैं?"
    },
    "options": [
      {
        "en": "8th and 7th",
        "hi": "आठवीं और सातवीं"
      },
      {
        "en": "6th and 5th",
        "hi": "छठी और पाँचवीं"
      },
      {
        "en": "4th and 3rd",
        "hi": "चौथी और तीसरी"
      },
      {
        "en": "2nd and 1st",
        "hi": "दूसरी और पहली"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The earliest Buddhist monuments there date to the second and first centuries BCE.",
      "hi": "वहाँ के सबसे पुराने बौद्ध स्मारक दूसरी और पहली शताब्दी ईसा पूर्व के हैं।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/242/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-ellora-religions",
    "category": "Culture",
    "question": {
      "en": "Which three religious traditions are represented at Ellora?",
      "hi": "एलोरा में किन तीन धार्मिक परंपराओं का प्रतिनिधित्व है?"
    },
    "options": [
      {
        "en": "Jainism, Christianity and Islam",
        "hi": "जैन, ईसाई और इस्लाम"
      },
      {
        "en": "Buddhism, Sikhism and Christianity",
        "hi": "बौद्ध, सिख और ईसाई धर्म"
      },
      {
        "en": "Buddhism, Hinduism and Jainism",
        "hi": "बौद्ध, हिंदू और जैन धर्म"
      },
      {
        "en": "Hinduism, Sikhism and Islam",
        "hi": "हिंदू, सिख और इस्लाम"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "Ellora contains Buddhist, Hindu and Jain sanctuaries.",
      "hi": "एलोरा में बौद्ध, हिंदू और जैन धार्मिक स्थल हैं।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/243/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-ellora-kailasa",
    "category": "Culture",
    "question": {
      "en": "Which cave at Ellora contains the Kailasa temple?",
      "hi": "एलोरा की किस गुफा में कैलास मंदिर है?"
    },
    "options": [
      {
        "en": "29",
        "hi": "29"
      },
      {
        "en": "16",
        "hi": "16"
      },
      {
        "en": "1",
        "hi": "1"
      },
      {
        "en": "10",
        "hi": "10"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "Cave 16 contains the monolithic Kailasa temple.",
      "hi": "गुफा 16 में एकाश्म कैलास मंदिर है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/243/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-chola-dynasty",
    "category": "Culture",
    "question": {
      "en": "Which dynasty built the Great Living Chola Temples?",
      "hi": "ग्रेट लिविंग चोल मंदिर किस राजवंश द्वारा निर्मित हैं?"
    },
    "options": [
      {
        "en": "Chola",
        "hi": "चोल"
      },
      {
        "en": "Maurya",
        "hi": "मौर्य"
      },
      {
        "en": "Gupta",
        "hi": "गुप्त"
      },
      {
        "en": "Lodi",
        "hi": "लोदी"
      }
    ],
    "correct": 0,
    "explanation": {
      "en": "The group represents the architectural achievements of Chola rulers.",
      "hi": "यह समूह चोल शासकों की स्थापत्य उपलब्धियों का उदाहरण है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/250/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-chola-thanjavur",
    "category": "Culture",
    "question": {
      "en": "Where is the Brihadisvara temple included in the Chola temple group located?",
      "hi": "चोल मंदिर समूह का प्रसिद्ध बृहदीश्वर मंदिर कहाँ है?"
    },
    "options": [
      {
        "en": "Delhi",
        "hi": "दिल्ली"
      },
      {
        "en": "Sanchi",
        "hi": "सांची"
      },
      {
        "en": "Ajmer",
        "hi": "अजमेर"
      },
      {
        "en": "Thanjavur",
        "hi": "तंजावुर"
      }
    ],
    "correct": 3,
    "explanation": {
      "en": "The Brihadisvara complex at Thanjavur is one of the three listed Chola temple complexes.",
      "hi": "तंजावुर का बृहदीश्वर मंदिर सूचीबद्ध तीन चोल मंदिर परिसरों में से एक है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/250/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-chola-darasuram",
    "category": "Culture",
    "question": {
      "en": "Which temple at Darasuram forms part of the Great Living Chola Temples?",
      "hi": "दारासुरम का कौन-सा मंदिर ग्रेट लिविंग चोल मंदिरों का हिस्सा है?"
    },
    "options": [
      {
        "en": "Mahabodhi",
        "hi": "महाबोधि"
      },
      {
        "en": "Virupaksha",
        "hi": "विरुपाक्ष"
      },
      {
        "en": "Airavatesvara",
        "hi": "ऐरावतेश्वर"
      },
      {
        "en": "Kailasa",
        "hi": "कैलास"
      }
    ],
    "correct": 2,
    "explanation": {
      "en": "The Airavatesvara temple at Darasuram forms part of the heritage group.",
      "hi": "दारासुरम का ऐरावतेश्वर मंदिर इस विरासत समूह का हिस्सा है।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/250/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {
    "id": "gk-culture-chola-count",
    "category": "Culture",
    "question": {
      "en": "How many temple complexes form the listed Great Living Chola Temples?",
      "hi": "सूचीबद्ध ग्रेट लिविंग चोल मंदिरों में कितने मंदिर परिसर हैं?"
    },
    "options": [
      {
        "en": "Five",
        "hi": "पाँच"
      },
      {
        "en": "Three",
        "hi": "तीन"
      },
      {
        "en": "Two",
        "hi": "दो"
      },
      {
        "en": "Four",
        "hi": "चार"
      }
    ],
    "correct": 1,
    "explanation": {
      "en": "The property includes complexes at Thanjavur, Gangaikondacholapuram and Darasuram.",
      "hi": "इसमें तंजावुर, गंगैकोंडचोलपुरम और दारासुरम के मंदिर परिसर शामिल हैं।"
    },
    "source": "UNESCO World Heritage Centre",
    "sourceUrl": "https://whc.unesco.org/en/list/250/",
    "exams": [
      "HSSC",
      "HPSC",
      "CET",
      "HTET",
      "SSC",
      "UPSC"
    ]
  },
  {"id":"gk-core-sports-rings","category":"Sports","question":{"en":"How many rings form the Olympic symbol?","hi":"ओलंपिक प्रतीक में कितने छल्ले हैं?"},"options":[{"en":"Five","hi":"पाँच"},{"en":"Four","hi":"चार"},{"en":"Six","hi":"छह"},{"en":"Seven","hi":"सात"}],"correct":0,"explanation":{"en":"The Olympic symbol contains five interlocking rings.","hi":"ओलंपिक प्रतीक में पाँच परस्पर जुड़े छल्ले हैं।"},"source":"IOC","sourceUrl":"https://www.olympics.com/ioc/olympic-rings","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-sports-rings-year","category":"Sports","question":{"en":"In which year did the Olympic rings first appear?","hi":"ओलंपिक छल्ले पहली बार किस वर्ष दिखाई दिए?"},"options":[{"en":"1896","hi":"1896"},{"en":"1920","hi":"1920"},{"en":"1936","hi":"1936"},{"en":"1913","hi":"1913"}],"correct":3,"explanation":{"en":"The rings first appeared on Coubertin's letterhead in 1913.","hi":"कूबर्तां के पत्र पर ये छल्ले पहली बार 1913 में दिखाई दिए।"},"source":"IOC","sourceUrl":"https://www.olympics.com/ioc/faq/olympic-symbol-and-identity/who-created-the-olympic-rings-symbol","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-sports-first-modern","category":"Sports","question":{"en":"Where were the first modern Olympic Games held in 1896?","hi":"1896 के प्रथम आधुनिक ओलंपिक खेल कहाँ हुए?"},"options":[{"en":"London","hi":"लंदन"},{"en":"Rome","hi":"रोम"},{"en":"Athens","hi":"एथेंस"},{"en":"Paris","hi":"पेरिस"}],"correct":2,"explanation":{"en":"Athens hosted the first Games of the modern era.","hi":"आधुनिक युग के पहले ओलंपिक खेल एथेंस में हुए।"},"source":"IOC","sourceUrl":"https://www.olympics.com/ioc/faq/history-and-origin-of-the-games/why-are-the-olympic-games-held-every-four-years","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-awards-nobel-first","category":"Awards & Honours","question":{"en":"In which year were the Nobel Prizes first awarded?","hi":"नोबेल पुरस्कार पहली बार किस वर्ष दिए गए?"},"options":[{"en":"1920","hi":"1920"},{"en":"1901","hi":"1901"},{"en":"1895","hi":"1895"},{"en":"1913","hi":"1913"}],"correct":1,"explanation":{"en":"The first Nobel Prizes were awarded in 1901.","hi":"प्रथम नोबेल पुरस्कार 1901 में दिए गए।"},"source":"Nobel Prize","sourceUrl":"https://www.nobelprize.org/prizes/facts/nobel-prize-facts/","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-awards-nobel-will","category":"Awards & Honours","question":{"en":"Which subject was not included among the original prizes specified in Alfred Nobel's will?","hi":"अल्फ्रेड नोबेल की वसीयत में उल्लिखित मूल पुरस्कारों में कौन-सा विषय नहीं था?"},"options":[{"en":"Economics","hi":"अर्थशास्त्र"},{"en":"Physics","hi":"भौतिकी"},{"en":"Chemistry","hi":"रसायन विज्ञान"},{"en":"Literature","hi":"साहित्य"}],"correct":0,"explanation":{"en":"The economics prize was created later, in 1968.","hi":"अर्थशास्त्र पुरस्कार बाद में 1968 में स्थापित किया गया।"},"source":"Nobel Prize","sourceUrl":"https://www.nobelprize.org/prizes/facts/nobel-prize-facts/","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-awards-nobel-bank","category":"Awards & Honours","question":{"en":"Which institution established the economics prize in memory of Alfred Nobel?","hi":"अल्फ्रेड नोबेल की स्मृति में अर्थशास्त्र पुरस्कार किस संस्था ने स्थापित किया?"},"options":[{"en":"World Bank","hi":"विश्व बैंक"},{"en":"European Central Bank","hi":"यूरोपीय केंद्रीय बैंक"},{"en":"IMF","hi":"अंतरराष्ट्रीय मुद्रा कोष"},{"en":"Sveriges Riksbank","hi":"स्वीडन का केंद्रीय बैंक"}],"correct":3,"explanation":{"en":"Sweden's central bank established the prize.","hi":"स्वीडन के केंद्रीय बैंक ने यह पुरस्कार स्थापित किया।"},"source":"Nobel Prize","sourceUrl":"https://www.nobelprize.org/prizes/facts/nobel-prize-facts/","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-appointment-cag-president","category":"Appointments & Obituaries","question":{"en":"Who appoints the Comptroller and Auditor General of India?","hi":"भारत के नियंत्रक एवं महालेखा परीक्षक की नियुक्ति कौन करता है?"},"options":[{"en":"Lok Sabha Speaker","hi":"लोकसभा अध्यक्ष"},{"en":"Chief Justice","hi":"मुख्य न्यायाधीश"},{"en":"President","hi":"राष्ट्रपति"},{"en":"Prime Minister","hi":"प्रधानमंत्री"}],"correct":2,"explanation":{"en":"Article 148 provides for appointment by the President.","hi":"अनुच्छेद 148 के अनुसार नियुक्ति राष्ट्रपति द्वारा होती है।"},"source":"CAG of India","sourceUrl":"https://cag.gov.in/en/pages/single/4535","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-appointment-upsc-article","category":"Appointments & Obituaries","question":{"en":"Which constitutional article deals with appointment of Public Service Commission members?","hi":"लोक सेवा आयोग के सदस्यों की नियुक्ति से संबंधित संवैधानिक अनुच्छेद कौन-सा है?"},"options":[{"en":"356","hi":"356"},{"en":"316","hi":"316"},{"en":"280","hi":"280"},{"en":"324","hi":"324"}],"correct":1,"explanation":{"en":"Article 316 governs appointment of members of Public Service Commissions.","hi":"अनुच्छेद 316 लोक सेवा आयोगों के सदस्यों की नियुक्ति से संबंधित है।"},"source":"UPSC","sourceUrl":"https://www.upsc.gov.in/about-us/constitutional-provisions/","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-appointment-state-psc","category":"Appointments & Obituaries","question":{"en":"Who appoints members of a State Public Service Commission under Article 316?","hi":"अनुच्छेद 316 के अनुसार राज्य लोक सेवा आयोग के सदस्यों की नियुक्ति कौन करता है?"},"options":[{"en":"Governor","hi":"राज्यपाल"},{"en":"Chief Minister","hi":"मुख्यमंत्री"},{"en":"President","hi":"राष्ट्रपति"},{"en":"Assembly Speaker","hi":"विधानसभा अध्यक्ष"}],"correct":0,"explanation":{"en":"Article 316 assigns State Commission appointments to the Governor.","hi":"अनुच्छेद 316 राज्य आयोग की नियुक्ति का अधिकार राज्यपाल को देता है।"},"source":"UPSC","sourceUrl":"https://www.upsc.gov.in/about-us/constitutional-provisions/","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-schemes-pmjdy-objective","category":"Government Schemes","question":{"en":"What is the principal objective of PMJDY?","hi":"प्रधानमंत्री जन धन योजना का मुख्य उद्देश्य क्या है?"},"options":[{"en":"Road construction","hi":"सड़क निर्माण"},{"en":"Forest conservation","hi":"वन संरक्षण"},{"en":"School examinations","hi":"विद्यालयी परीक्षाएँ"},{"en":"Financial inclusion","hi":"वित्तीय समावेशन"}],"correct":3,"explanation":{"en":"PMJDY promotes access to essential financial services.","hi":"जन धन योजना आवश्यक वित्तीय सेवाओं तक पहुँच बढ़ाती है।"},"source":"Department of Financial Services","sourceUrl":"https://www.pmjdy.gov.in/scheme","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-schemes-pmjdy-account","category":"Government Schemes","question":{"en":"Which account is central to PMJDY?","hi":"जन धन योजना में किस प्रकार का खाता प्रमुख है?"},"options":[{"en":"Trading account","hi":"ट्रेडिंग खाता"},{"en":"Foreign currency account","hi":"विदेशी मुद्रा खाता"},{"en":"Basic savings bank account","hi":"बुनियादी बचत बैंक खाता"},{"en":"Demat account","hi":"डीमैट खाता"}],"correct":2,"explanation":{"en":"Access to basic savings accounts is a core feature of the mission.","hi":"बुनियादी बचत खातों तक पहुँच इस मिशन की प्रमुख सुविधा है।"},"source":"Department of Financial Services","sourceUrl":"https://www.pmjdy.gov.in/about","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-schemes-pmjdy-service","category":"Government Schemes","question":{"en":"Which service is among the financial services covered by PMJDY?","hi":"जन धन योजना के अंतर्गत वित्तीय सेवाओं में कौन-सी सेवा शामिल है?"},"options":[{"en":"Land survey","hi":"भूमि सर्वेक्षण"},{"en":"Remittances","hi":"धन प्रेषण"},{"en":"Passport issuance","hi":"पासपोर्ट जारी करना"},{"en":"Vehicle registration","hi":"वाहन पंजीकरण"}],"correct":1,"explanation":{"en":"The mission includes access to remittance services.","hi":"इस मिशन में धन प्रेषण सेवाओं तक पहुँच भी शामिल है।"},"source":"Department of Financial Services","sourceUrl":"https://www.pmjdy.gov.in/scheme","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-indices-hdi-health","category":"Reports & Indices","question":{"en":"Which indicator measures the health dimension of HDI?","hi":"मानव विकास सूचकांक में स्वास्थ्य आयाम किस संकेतक से मापा जाता है?"},"options":[{"en":"Life expectancy at birth","hi":"जन्म के समय जीवन प्रत्याशा"},{"en":"Population density","hi":"जनसंख्या घनत्व"},{"en":"Infant enrolment","hi":"शिशु नामांकन"},{"en":"Annual rainfall","hi":"वार्षिक वर्षा"}],"correct":0,"explanation":{"en":"HDI uses life expectancy at birth to measure health.","hi":"मानव विकास सूचकांक स्वास्थ्य के लिए जन्म के समय जीवन प्रत्याशा का उपयोग करता है।"},"source":"UNDP","sourceUrl":"https://hdr.undp.org/data-center/human-development-index","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-indices-hdi-aggregation","category":"Reports & Indices","question":{"en":"How are the three dimension indices combined to calculate HDI?","hi":"HDI के तीन आयाम सूचकांकों को किस प्रकार संयोजित किया जाता है?"},"options":[{"en":"Simple sum","hi":"साधारण योग"},{"en":"Median","hi":"मध्यिका"},{"en":"Maximum value","hi":"अधिकतम मान"},{"en":"Geometric mean","hi":"गुणोत्तर माध्य"}],"correct":3,"explanation":{"en":"The three dimension indices are combined using the geometric mean.","hi":"तीनों आयाम सूचकांकों को गुणोत्तर माध्य द्वारा संयोजित किया जाता है।"},"source":"UNDP","sourceUrl":"https://hdr.undp.org/data-center/human-development-index","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]},
  {"id":"gk-core-indices-ihdi","category":"Reports & Indices","question":{"en":"Which index adjusts HDI for inequality in its dimensions?","hi":"कौन-सा सूचकांक HDI में आयामों की असमानता का समायोजन करता है?"},"options":[{"en":"WPI","hi":"थोक मूल्य सूचकांक"},{"en":"IIP","hi":"औद्योगिक उत्पादन सूचकांक"},{"en":"IHDI","hi":"असमानता-समायोजित मानव विकास सूचकांक"},{"en":"CPI","hi":"उपभोक्ता मूल्य सूचकांक"}],"correct":2,"explanation":{"en":"IHDI adjusts human development outcomes for unequal distribution.","hi":"IHDI मानव विकास उपलब्धियों के असमान वितरण का समायोजन करता है।"},"source":"UNDP","sourceUrl":"https://hdr.undp.org/data-center/composite-indices","exams":["HSSC","HPSC","CET","HTET","SSC","UPSC"]}
];
