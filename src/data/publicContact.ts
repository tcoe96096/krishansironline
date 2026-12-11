import { SUPPORT_EMAIL } from './publicInfo';
export const PUBLIC_CONTACT_DEFAULTS={
 contactAddressEn:'Fatehabad, Haryana – 125050',
 contactAddressHi:'फतेहाबाद, हरियाणा – 125050',
 contactPhone:'+91 98125 34934',
 contactEmail:SUPPORT_EMAIL,
};
export function resolvePublicContact(header?:Record<string,string>|null){
 const clean=(value:unknown,fallback:string,max:number)=>typeof value==='string'&&value.trim()?value.trim().replace(/\s+/g,' ').slice(0,max):fallback;
 // Replace only the former built-in address; preserve any other custom published address.
 const address=(value:unknown,legacy:string,fallback:string)=>{const v=clean(value,fallback,220);return v===legacy?fallback:v;};
 const phone=clean(header?.contactPhone,PUBLIC_CONTACT_DEFAULTS.contactPhone,35);
 const email=clean(header?.contactEmail,PUBLIC_CONTACT_DEFAULTS.contactEmail,100);
 return {
  contactAddressEn:address(header?.contactAddressEn,"Government Girls High School (GGHS), Dhanger, Tehsil & District Fatehabad, Haryana, India – 125048",PUBLIC_CONTACT_DEFAULTS.contactAddressEn),
  contactAddressHi:address(header?.contactAddressHi,"राजकीय कन्या उच्च विद्यालय, ढांगर, तहसील एवं जिला फतेहाबाद, हरियाणा, भारत – 125048",PUBLIC_CONTACT_DEFAULTS.contactAddressHi),
  contactPhone:/^\+?[\d\s()-]{7,35}$/.test(phone)?phone:PUBLIC_CONTACT_DEFAULTS.contactPhone,
  contactEmail:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:PUBLIC_CONTACT_DEFAULTS.contactEmail,
 };
}
