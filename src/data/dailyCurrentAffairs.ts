import type { CurrentAffairItem } from '../types';

export type DailyAffair = Omit<CurrentAffairItem, 'category'> & {
  category: CurrentAffairItem['category'] | 'International' | 'Economy' | 'Environment' | 'Sports' | 'Culture' | 'Important Days' | 'Awards & Honours' | 'Appointments & Obituaries' | 'Government Schemes' | 'Reports & Indices';
  eventDate?: string;
  source: string;
  sourceUrl: string;
};

// Verified source-linked educational summaries. Preserve earlier items and deduplicate by id/source URL.
export const DAILY_AFFAIRS: DailyAffair[] = [
  {
    "id": "20261206-air-parliament",
    "date": "2026-12-06",
    "category": "Constitution & Polity",
    "title": {
      "en": "Parliament's winter session scheduled for 21–30 December",
      "hi": "संसद का शीतकालीन सत्र 21 से 30 दिसंबर तक निर्धारित"
    },
    "summary": {
      "en": "Akashvani reported that both Houses are to meet from 21 to 30 December, with seven sittings planned.",
      "hi": "आकाशवाणी के अनुसार संसद के दोनों सदनों का शीतकालीन सत्र 21 से 30 दिसंबर तक होगा। सात बैठकें निर्धारित हैं।"
    },
    "relevance": {
      "en": "Parliamentary sessions and the President's power to summon Parliament.",
      "hi": "संसदीय सत्र और संसद को आहूत करने की राष्ट्रपति की शक्ति।"
    },
    "source": "Akashvani — reviewed source-linked summary",
    "sourceUrl": "https://newsonair.gov.in/winter-session-of-parliament-to-begin-on-december-21/"
  },
  {
    "id": "20261206-air-india-israel",
    "date": "2026-12-06",
    "category": "Economy",
    "title": {
      "en": "India–Israel trade agreement talks to resume in Jerusalem",
      "hi": "यरुशलम में भारत-इजराइल व्यापार समझौते की वार्ता फिर शुरू होगी"
    },
    "summary": {
      "en": "Negotiations are scheduled to resume on 6 December, covering tariffs, access to markets, services and intellectual property.",
      "hi": "6 दिसंबर को निर्धारित वार्ता में आयात शुल्क, बाजार पहुंच, सेवाओं के व्यापार और बौद्धिक संपदा पर चर्चा होगी।"
    },
    "relevance": {
      "en": "Free trade agreements and bilateral economic relations.",
      "hi": "मुक्त व्यापार समझौते और द्विपक्षीय आर्थिक संबंध।"
    },
    "source": "Akashvani — reviewed source-linked summary",
    "sourceUrl": "https://newsonair.gov.in/india-israel-to-resume-fta-negotiations-in-jerusalem-today-focusing-on-tariff-cuts-market-access-and-services-trade/"
  },
  {
    "id": "20261206-air-ambedkar",
    "date": "2026-12-06",
    "category": "Important Days",
    "title": {
      "en": "Nation observes Mahaparinirvan Diwas",
      "hi": "देश में महापरिनिर्वाण दिवस का आयोजन"
    },
    "summary": {
      "en": "The country marks Dr B. R. Ambedkar's death anniversary on 6 December, remembering his contributions to the Constitution and social equality.",
      "hi": "देश 6 दिसंबर को डॉ. बी. आर. आंबेडकर की पुण्यतिथि मनाता है तथा संविधान निर्माण और सामाजिक समानता में उनके योगदान को याद करता है।"
    },
    "relevance": {
      "en": "Constituent Assembly Drafting Committee and social justice.",
      "hi": "संविधान सभा की प्रारूप समिति और सामाजिक न्याय।"
    },
    "source": "Akashvani — reviewed source-linked summary",
    "sourceUrl": "https://newsonair.gov.in/nation-pays-homage-to-bharat-ratna-dr-br-ambedkar-on-his-71st-mahaparinirvan-diwas-today/"
  },
  {
    "id": "20261206-air-hockey",
    "date": "2026-12-06",
    "category": "Sports",
    "title": {
      "en": "India plans bids to host four FIH Hockey World Cups",
      "hi": "भारत चार एफआईएच हॉकी विश्व कप की मेजबानी के लिए बोली लगाएगा"
    },
    "summary": {
      "en": "Hockey India plans bids for junior and senior men's and women's World Cups. The international federation has yet to decide the hosts.",
      "hi": "हॉकी इंडिया जूनियर और सीनियर पुरुष एवं महिला विश्व कपों की मेजबानी के लिए बोली लगाने की योजना बना रहा है। अंतिम निर्णय अंतरराष्ट्रीय महासंघ करेगा।"
    },
    "relevance": {
      "en": "International Hockey Federation and sports governance.",
      "hi": "अंतरराष्ट्रीय हॉकी महासंघ और खेल प्रशासन।"
    },
    "source": "Akashvani — reviewed source-linked summary",
    "sourceUrl": "https://newsonair.gov.in/india-to-bid-for-next-years-fih-junior-mens-womens-world-cups-as-well-as-2030-senior-mens-and-womens-world-cups/"
  },
  {
    "id": "20261206-air-tamilnadu",
    "date": "2026-12-06",
    "category": "Culture",
    "title": {
      "en": "Prime Minister's scheduled visit to Tiruparankundram",
      "hi": "प्रधानमंत्री का तिरुपरंकुंड्रम दौरा निर्धारित"
    },
    "summary": {
      "en": "Akashvani reported a planned visit to the Subramania Swamy temple near Madurai on 6 December.",
      "hi": "आकाशवाणी के अनुसार 6 दिसंबर को मदुरै के निकट सुब्रमण्य स्वामी मंदिर का दौरा निर्धारित है।"
    },
    "relevance": {
      "en": "Tamil Nadu cultural geography and temple heritage.",
      "hi": "तमिलनाडु का सांस्कृतिक भूगोल एवं मंदिर विरासत।"
    },
    "source": "Akashvani — reviewed source-linked summary",
    "sourceUrl": "https://newsonair.gov.in/pm-modi-to-offer-prayers-at-subramania-swamy-temple-in-tiruparankundram-address-public-meeting-in-tamil-nadu/"
  },
  {
    "id": "pib-2346002",
    "date": "2026-12-05",
    "eventDate": "2026-12-05",
    "category": "Education & Science",
    "title": {
      "en": "23 additional quantum teaching laboratories launched",
      "hi": "23 अतिरिक्त क्वांटम शिक्षण प्रयोगशालाएँ शुरू"
    },
    "summary": {
      "en": "Under the National Quantum Mission, 23 undergraduate teaching laboratories were launched, taking the total to 46 across 17 states and two union territories.",
      "hi": "राष्ट्रीय क्वांटम मिशन के अंतर्गत स्नातक स्तर की 23 शिक्षण प्रयोगशालाएँ शुरू हुईं। अब 17 राज्यों और दो केंद्रशासित प्रदेशों में इनकी कुल संख्या 46 है।"
    },
    "relevance": {
      "en": "National Quantum Mission and research skills.",
      "hi": "राष्ट्रीय क्वांटम मिशन एवं अनुसंधान कौशल।"
    },
    "source": "PIB — Ministry of Science & Technology",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2346002&lang=1&reg=48"
  },
  {
    "id": "pib-2346003",
    "date": "2026-12-05",
    "eventDate": "2026-12-05",
    "category": "Economy",
    "title": {
      "en": "Steel output and consumption rise",
      "hi": "इस्पात उत्पादन एवं खपत में वृद्धि"
    },
    "summary": {
      "en": "The Ministry of Steel reported 113.5 million tonnes of crude steel output in April–November 2026, up 2.8% year-on-year. Finished steel consumption rose 7.6% to 113.4 million tonnes.",
      "hi": "इस्पात मंत्रालय के अनुसार अप्रैल–नवंबर 2026 में कच्चे इस्पात का उत्पादन 2.8 प्रतिशत बढ़कर 113.5 मिलियन टन और तैयार इस्पात की खपत 7.6 प्रतिशत बढ़कर 113.4 मिलियन टन रही।"
    },
    "relevance": {
      "en": "Industrial growth and core sectors.",
      "hi": "औद्योगिक वृद्धि एवं आधारभूत क्षेत्र।"
    },
    "source": "PIB — Ministry of Steel",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2346003&lang=2&reg=48"
  },
  {
    "id": "pib-2346015",
    "date": "2026-12-05",
    "eventDate": "2026-12-04",
    "category": "National",
    "title": {
      "en": "Project Himank marks 42nd raising day",
      "hi": "प्रोजेक्ट हिमांक का 42वाँ स्थापना दिवस"
    },
    "summary": {
      "en": "The Border Roads Organisation's Project Himank marked its 42nd raising day at Leh on 4 December. It develops and maintains infrastructure in the northern frontier region.",
      "hi": "सीमा सड़क संगठन के प्रोजेक्ट हिमांक ने 4 दिसंबर को लेह में अपना 42वाँ स्थापना दिवस मनाया। यह उत्तरी सीमावर्ती क्षेत्र में आधारभूत संरचना का विकास और रखरखाव करता है।"
    },
    "relevance": {
      "en": "BRO and Himalayan infrastructure.",
      "hi": "सीमा सड़क संगठन एवं हिमालयी आधारभूत संरचना।"
    },
    "source": "PIB — Ministry of Defence",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2346015&lang=1&reg=3"
  },
  {
    "id": "pib-2346067",
    "date": "2026-12-05",
    "eventDate": "2026-12-05",
    "category": "Sports",
    "title": {
      "en": "Hornbill Grand Slam Pickleball Championship",
      "hi": "हॉर्नबिल ग्रैंड स्लैम पिकलबॉल चैंपियनशिप"
    },
    "summary": {
      "en": "At the championship in Kohima, the Union Minister of State for Youth Affairs and Sports highlighted the need to promote emerging sports.",
      "hi": "कोहिमा में आयोजित चैंपियनशिप में केंद्रीय युवा कार्यक्रम एवं खेल राज्य मंत्री ने उभरते खेलों को प्रोत्साहित करने की आवश्यकता पर बल दिया।"
    },
    "relevance": {
      "en": "Emerging sports and Nagaland.",
      "hi": "उभरते खेल एवं नागालैंड।"
    },
    "source": "PIB — Ministry of Youth Affairs & Sports",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2346067&lang=1&reg=48"
  },
  {
    "id": "pib-2345957",
    "date": "2026-12-05",
    "eventDate": "2026-12-05",
    "category": "Education & Science",
    "title": {
      "en": "74th convocation of Panjab University",
      "hi": "पंजाब विश्वविद्यालय का 74वाँ दीक्षांत समारोह"
    },
    "summary": {
      "en": "The Vice-President attended the university's 74th convocation in Chandigarh and urged graduates to contribute to India's development.",
      "hi": "उपराष्ट्रपति ने चंडीगढ़ में विश्वविद्यालय के 74वें दीक्षांत समारोह में भाग लिया और स्नातकों से भारत के विकास में योगदान देने का आह्वान किया।"
    },
    "relevance": {
      "en": "Higher education and constitutional offices.",
      "hi": "उच्च शिक्षा एवं संवैधानिक पद।"
    },
    "source": "PIB — Vice President's Secretariat",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2345957&lang=2&reg=48"
  },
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
    "id": "pib-2345865",
    "date": "2026-12-04",
    "eventDate": "2026-12-04",
    "category": "Constitution & Polity",
    "title": {
      "en": "61st DGsP/IGsP conference inaugurated",
      "hi": "61वें पुलिस महानिदेशक एवं महानिरीक्षक सम्मेलन का उद्घाटन"
    },
    "summary": {
      "en": "The Union Home Minister inaugurated the conference at Tirupati, Andhra Pradesh, on 4 December. Its theme connects self-reliance with security and justice.",
      "hi": "केंद्रीय गृह मंत्री ने 4 दिसंबर को आंध्र प्रदेश के तिरुपति में सम्मेलन का उद्घाटन किया। इसकी विषयवस्तु आत्मनिर्भरता, सुरक्षा और न्याय पर केंद्रित है।"
    },
    "relevance": {
      "en": "Internal security and police administration.",
      "hi": "आंतरिक सुरक्षा एवं पुलिस प्रशासन।"
    },
    "source": "PIB — Ministry of Home Affairs",
    "sourceUrl": "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2345865&lang=1&reg=1"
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
  },
  {
    "id": "pib-2341972",
    "date": "2026-11-26",
    "eventDate": "2026-11-26",
    "category": "Constitution & Polity",
    "title": {
      "en": "Updated Constitution editions in 22 scheduled languages",
      "hi": "22 अनुसूचित भाषाओं में संविधान के अद्यतन संस्करण"
    },
    "summary": {
      "en": "The Legislative Department marked Constitution Day with the release of updated Constitution editions in all 22 languages listed in the Eighth Schedule.",
      "hi": "विधायी विभाग ने संविधान दिवस पर आठवीं अनुसूची की सभी 22 भाषाओं में संविधान के अद्यतन संस्करण जारी किए।"
    },
    "relevance": {
      "en": "Eighth Schedule and Constitution Day.",
      "hi": "आठवीं अनुसूची एवं संविधान दिवस।"
    },
    "source": "PIB — Ministry of Law and Justice",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2341972&lang=1&reg=48"
  },
  {
    "id": "haryana-lokbhavan-20261101-hirak",
    "date": "2026-11-01",
    "eventDate": "2026-11-01",
    "category": "Haryana State",
    "title": {
      "en": "Haryana diamond jubilee",
      "hi": "हरियाणा की हीरक जयंती"
    },
    "summary": {
      "en": "An official Haryana Lok Bhavan release marked the diamond jubilee programme at Kurukshetra University. Haryana became a state on 1 November 1966.",
      "hi": "हरियाणा लोक भवन की आधिकारिक सूचना में कुरुक्षेत्र विश्वविद्यालय के हीरक जयंती समारोह का उल्लेख है। हरियाणा 1 नवंबर 1966 को राज्य बना था।"
    },
    "relevance": {
      "en": "Haryana formation and state history.",
      "hi": "हरियाणा का गठन एवं राज्य का इतिहास।"
    },
    "source": "Lok Bhavan Haryana",
    "sourceUrl": "https://lokbhavan.haryana.gov.in/hirak-jayanti-samaroh-at-kurukshetra-university-kurukshetra/"
  },
  {
    "id": "pib-2317937",
    "date": "2026-10-01",
    "eventDate": "2026-10-01",
    "category": "Environment",
    "title": {
      "en": "GOBARdhan compressed biogas scheme launched",
      "hi": "गोबरधन संपीड़ित बायोगैस योजना शुरू"
    },
    "summary": {
      "en": "The petroleum ministry launched the central scheme supporting compressed biogas development, alongside a handbook and unified portal.",
      "hi": "पेट्रोलियम मंत्रालय ने संपीड़ित बायोगैस के विकास के लिए केंद्रीय योजना के साथ मार्गदर्शिका और एकीकृत पोर्टल शुरू किया।"
    },
    "relevance": {
      "en": "Waste-to-energy and renewable fuels.",
      "hi": "अपशिष्ट से ऊर्जा एवं नवीकरणीय ईंधन।"
    },
    "source": "PIB — Ministry of Petroleum and Natural Gas",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2317937&lang=1&reg=48"
  },
  {
    "id": "pib-2313346",
    "date": "2026-09-22",
    "eventDate": "2026-09-13",
    "category": "Sports",
    "title": {
      "en": "National Masters Swimming Championship in Haryana",
      "hi": "हरियाणा में राष्ट्रीय मास्टर्स तैराकी चैंपियनशिप"
    },
    "summary": {
      "en": "The 22nd championship took place in Bahadurgarh from 11 to 13 September. AIIMS Nagpur reported three medals won by its resident doctor Anuva Kapoor.",
      "hi": "22वीं चैंपियनशिप 11 से 13 सितंबर को बहादुरगढ़ में हुई। एम्स नागपुर ने अपनी रेजिडेंट चिकित्सक अनुवा कपूर द्वारा तीन पदक जीतने की सूचना दी।"
    },
    "relevance": {
      "en": "Sports events and Haryana geography.",
      "hi": "खेल आयोजन एवं हरियाणा का भूगोल।"
    },
    "source": "PIB Mumbai",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2313346&lang=1&reg=48"
  },
  {
    "id": "pib-2308322",
    "date": "2026-09-09",
    "eventDate": "2026-09-09",
    "category": "National",
    "title": {
      "en": "Ninth National Nutrition Month launched",
      "hi": "नौवाँ राष्ट्रीय पोषण माह शुरू"
    },
    "summary": {
      "en": "The nationwide nutrition campaign was launched for the period 9 September to 8 October, focusing on reducing malnutrition.",
      "hi": "कुपोषण कम करने पर केंद्रित राष्ट्रव्यापी पोषण अभियान 9 सितंबर से 8 अक्टूबर की अवधि के लिए शुरू किया गया।"
    },
    "relevance": {
      "en": "Nutrition policy and maternal and child welfare.",
      "hi": "पोषण नीति एवं मातृ-शिशु कल्याण।"
    },
    "source": "PIB — Ministry of Women and Child Development",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2308322&lang=1&reg=48"
  },
  {
    "id": "pib-2305645",
    "date": "2026-09-01",
    "eventDate": "2026-09-01",
    "category": "Environment",
    "title": {
      "en": "Clean and Safe Ocean campaign launched",
      "hi": "स्वच्छ सागर, सुरक्षित सागर अभियान शुरू"
    },
    "summary": {
      "en": "The Ministry of Earth Sciences launched the fifth edition of the ocean awareness campaign, featuring coastal cleanliness and student participation.",
      "hi": "पृथ्वी विज्ञान मंत्रालय ने तटीय स्वच्छता और विद्यार्थियों की भागीदारी पर आधारित समुद्र जागरूकता अभियान का पाँचवाँ संस्करण शुरू किया।"
    },
    "relevance": {
      "en": "Marine conservation and environmental awareness.",
      "hi": "समुद्री संरक्षण एवं पर्यावरण जागरूकता।"
    },
    "source": "PIB — Ministry of Earth Sciences",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2305645&lang=1&reg=48"
  },
  {
    "id": "pib-2302469",
    "date": "2026-08-23",
    "eventDate": "2026-08-23",
    "category": "Education & Science",
    "title": {
      "en": "Third National Space Day",
      "hi": "तृतीय राष्ट्रीय अंतरिक्ष दिवस"
    },
    "summary": {
      "en": "National Space Day celebrations were held in Ahmedabad on 23 August, highlighting India's space programme.",
      "hi": "23 अगस्त को अहमदाबाद में राष्ट्रीय अंतरिक्ष दिवस का आयोजन किया गया, जिसमें भारत के अंतरिक्ष कार्यक्रम को प्रमुखता दी गई।"
    },
    "relevance": {
      "en": "ISRO, space science and Chandrayaan.",
      "hi": "इसरो, अंतरिक्ष विज्ञान एवं चंद्रयान।"
    },
    "source": "PIB Ahmedabad",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2302469&lang=1&reg=48"
  },
  {
    "id": "pib-2285085",
    "date": "2026-07-15",
    "eventDate": "2026-07-15",
    "category": "International",
    "title": {
      "en": "India–UK trade agreement enters into force",
      "hi": "भारत–ब्रिटेन व्यापार समझौता लागू"
    },
    "summary": {
      "en": "The Comprehensive Economic and Trade Agreement and the bilateral social security agreement entered into force on 15 July.",
      "hi": "व्यापक आर्थिक एवं व्यापार समझौता और द्विपक्षीय सामाजिक सुरक्षा समझौता 15 जुलाई को लागू हुए।"
    },
    "relevance": {
      "en": "International trade and social security agreements.",
      "hi": "अंतरराष्ट्रीय व्यापार एवं सामाजिक सुरक्षा समझौते।"
    },
    "source": "PIB — Ministry of Commerce",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2285085&lang=1&reg=48"
  },
  {
    "id": "pib-2276011",
    "date": "2026-06-21",
    "eventDate": "2026-06-21",
    "category": "Important Days",
    "title": {
      "en": "International Day of Yoga 2026",
      "hi": "अंतरराष्ट्रीय योग दिवस 2026"
    },
    "summary": {
      "en": "The 12th annual observance took place on 21 June with a theme focused on healthy ageing through yoga.",
      "hi": "21 जून को योग के माध्यम से स्वस्थ वृद्धावस्था पर केंद्रित थीम के साथ 12वाँ अंतरराष्ट्रीय योग दिवस मनाया गया।"
    },
    "relevance": {
      "en": "UN observances, health and Indian heritage.",
      "hi": "संयुक्त राष्ट्र के दिवस, स्वास्थ्य एवं भारतीय विरासत।"
    },
    "source": "PIB — Ministry of Rural Development",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2276011&lang=1&reg=48"
  },
  {
    "id": "pib-2260621",
    "date": "2026-05-13",
    "eventDate": "2026-05-13",
    "category": "Economy",
    "title": {
      "en": "Coal and lignite gasification scheme approved",
      "hi": "कोयला एवं लिग्नाइट गैसीकरण योजना स्वीकृत"
    },
    "summary": {
      "en": "The Union Cabinet approved a ₹37,500 crore scheme to promote surface coal and lignite gasification projects.",
      "hi": "केंद्रीय मंत्रिमंडल ने सतही कोयला एवं लिग्नाइट गैसीकरण परियोजनाओं को बढ़ावा देने के लिए 37,500 करोड़ रुपये की योजना स्वीकृत की।"
    },
    "relevance": {
      "en": "Energy security and industrial development.",
      "hi": "ऊर्जा सुरक्षा एवं औद्योगिक विकास।"
    },
    "source": "PIB — Cabinet",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2260621&lang=1&reg=48"
  },
  {
    "id": "pib-2255914",
    "date": "2026-04-27",
    "eventDate": "2026-04-27",
    "category": "International",
    "title": {
      "en": "India and New Zealand sign free trade agreement",
      "hi": "भारत और न्यूजीलैंड ने मुक्त व्यापार समझौते पर हस्ताक्षर किए"
    },
    "summary": {
      "en": "The two countries signed the FTA in New Delhi on 27 April. Signing is distinct from entry into force.",
      "hi": "दोनों देशों ने 27 अप्रैल को नई दिल्ली में मुक्त व्यापार समझौते पर हस्ताक्षर किए। हस्ताक्षर और समझौते का लागू होना अलग चरण हैं।"
    },
    "relevance": {
      "en": "Trade agreements and bilateral relations.",
      "hi": "व्यापार समझौते एवं द्विपक्षीय संबंध।"
    },
    "source": "PIB — Ministry of Commerce",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2255914&lang=1&reg=48"
  },
  {
    "id": "pib-2235538",
    "date": "2026-03-05",
    "eventDate": "2026-03-05",
    "category": "Education & Science",
    "title": {
      "en": "Raisina Science Diplomacy Initiative",
      "hi": "रायसीना विज्ञान कूटनीति पहल"
    },
    "summary": {
      "en": "The first edition was held at Bharat Mandapam, jointly launched by the Principal Scientific Adviser's office and Observer Research Foundation.",
      "hi": "पहला संस्करण भारत मंडपम में आयोजित हुआ। इसे प्रधान वैज्ञानिक सलाहकार कार्यालय और ऑब्जर्वर रिसर्च फाउंडेशन ने संयुक्त रूप से शुरू किया।"
    },
    "relevance": {
      "en": "Science diplomacy and international cooperation.",
      "hi": "विज्ञान कूटनीति एवं अंतरराष्ट्रीय सहयोग।"
    },
    "source": "PIB — Government of India",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2235538&lang=1&reg=48"
  },
  {
    "id": "pib-2221455",
    "date": "2026-02-01",
    "eventDate": "2026-02-01",
    "category": "Economy",
    "title": {
      "en": "Union Budget 2026–27",
      "hi": "केंद्रीय बजट 2026–27"
    },
    "summary": {
      "en": "The Union Budget proposed Biopharma SHAKTI with ₹10,000 crore over five years and India Semiconductor Mission 2.0.",
      "hi": "केंद्रीय बजट में पाँच वर्षों के लिए 10,000 करोड़ रुपये की बायोफार्मा शक्ति पहल और भारत सेमीकंडक्टर मिशन 2.0 का प्रस्ताव रखा गया।"
    },
    "relevance": {
      "en": "Union Budget, industrial policy and biotechnology.",
      "hi": "केंद्रीय बजट, औद्योगिक नीति एवं जैव प्रौद्योगिकी।"
    },
    "source": "PIB — Ministry of Finance",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2221455&lang=1&reg=48"
  },
  {
    "id": "pib-2213262",
    "date": "2026-01-10",
    "eventDate": "2026-01-10",
    "category": "Culture",
    "title": {
      "en": "New Delhi World Book Fair 2026 opens",
      "hi": "नई दिल्ली विश्व पुस्तक मेला 2026 का उद्घाटन"
    },
    "summary": {
      "en": "The education minister inaugurated the fair at Bharat Mandapam. Its theme focused on Indian military history; entry was free for the first time.",
      "hi": "शिक्षा मंत्री ने भारत मंडपम में मेले का उद्घाटन किया। इसकी थीम भारतीय सैन्य इतिहास पर केंद्रित थी और पहली बार प्रवेश निःशुल्क रखा गया।"
    },
    "relevance": {
      "en": "National Book Trust and reading culture.",
      "hi": "राष्ट्रीय पुस्तक न्यास एवं पठन संस्कृति।"
    },
    "source": "PIB — Ministry of Education",
    "sourceUrl": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2213262&lang=1&reg=48"
  }
];
