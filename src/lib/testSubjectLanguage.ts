// Existing test JSON uses en/hi slots. For a language subject, use exactly one
// canonical slot (en for English, hi for other languages); this is storage only.
const languages:Readonly<Record<string,{name:string;slot:'en'|'hi'}>>={
 english:{name:'English',slot:'en'},hindi:{name:'Hindi',slot:'hi'},punjabi:{name:'Punjabi',slot:'hi'},urdu:{name:'Urdu',slot:'hi'},sanskrit:{name:'Sanskrit',slot:'hi'},
 bengali:{name:'Bengali',slot:'hi'},gujarati:{name:'Gujarati',slot:'hi'},marathi:{name:'Marathi',slot:'hi'},tamil:{name:'Tamil',slot:'hi'},telugu:{name:'Telugu',slot:'hi'},kannada:{name:'Kannada',slot:'hi'},malayalam:{name:'Malayalam',slot:'hi'},odia:{name:'Odia',slot:'hi'},assamese:{name:'Assamese',slot:'hi'},french:{name:'French',slot:'hi'},german:{name:'German',slot:'hi'},spanish:{name:'Spanish',slot:'hi'},arabic:{name:'Arabic',slot:'hi'},persian:{name:'Persian',slot:'hi'}
};
export function testSubjectLanguage(subject:string|undefined|null){
 const normalized=String(subject||'').trim().toLowerCase();
 return Object.prototype.hasOwnProperty.call(languages,normalized)?languages[normalized]:null;
}
export function testRequiredSlots(subject:string|undefined|null):('en'|'hi')[]{const language=testSubjectLanguage(subject);return language?[language.slot]:['en','hi'];}
export function testContentDirection(subject:string|undefined|null):'rtl'|'ltr'{return ['urdu','arabic','persian'].includes(String(subject||'').trim().toLowerCase())?'rtl':'ltr';}
