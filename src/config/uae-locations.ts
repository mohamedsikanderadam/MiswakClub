/**
 * UAE-only delivery locations (Emirates / Cities and their areas).
 * Used by the /reserve delivery form and server-side validation.
 */

export type UaeCity = {
  value: string;
  label: string;
  areas: readonly string[];
};

export const UAE_COUNTRY_CODE = "AE" as const;
export const UAE_COUNTRY_LABEL = "United Arab Emirates";

export const uaeCities: readonly UaeCity[] = [
  {
    value: "Dubai",
    label: "Dubai",
    areas: [
      "Al Barsha",
      "Al Furjan",
      "Al Jaddaf",
      "Al Karama",
      "Al Khawaneej",
      "Al Mizhar",
      "Al Nahda",
      "Al Qusais",
      "Al Quoz",
      "Al Rashidiya",
      "Al Safa",
      "Al Satwa",
      "Al Sufouh",
      "Al Twar",
      "Al Warqa",
      "Al Wasl",
      "Arabian Ranches",
      "Business Bay",
      "City Walk",
      "DAMAC Hills",
      "Deira",
      "DIFC",
      "Discovery Gardens",
      "Downtown Dubai",
      "Dubai Creek Harbour",
      "Dubai Hills Estate",
      "Dubai Marina",
      "Dubai Silicon Oasis",
      "Dubai South",
      "Dubai Sports City",
      "Emirates Hills",
      "International City",
      "JBR (Jumeirah Beach Residence)",
      "JLT (Jumeirah Lake Towers)",
      "Jumeirah",
      "Jumeirah Islands",
      "Jumeirah Park",
      "JVC (Jumeirah Village Circle)",
      "JVT (Jumeirah Village Triangle)",
      "Meadows / Springs / Lakes",
      "Meydan / MBR City",
      "Mirdif",
      "Motor City",
      "Muhaisnah",
      "Nad Al Sheba",
      "Oud Metha",
      "Palm Jumeirah",
      "The Greens / The Views",
      "Town Square",
      "Umm Suqeim",
      "Other area",
    ],
  },
  {
    value: "Abu Dhabi",
    label: "Abu Dhabi",
    areas: [
      "Al Ain",
      "Al Bateen",
      "Al Danah",
      "Al Khalidiyah",
      "Al Maryah Island",
      "Al Mushrif",
      "Al Nahyan",
      "Al Raha Beach",
      "Al Reef",
      "Al Reem Island",
      "Al Shahama",
      "Al Shamkha",
      "Al Zahiyah (Tourist Club)",
      "Baniyas",
      "Corniche",
      "Khalifa City",
      "Madinat Zayed",
      "Masdar City",
      "MBZ City (Mohammed Bin Zayed City)",
      "Mussafah",
      "Saadiyat Island",
      "Shakhbout City",
      "Yas Island",
      "Other area",
    ],
  },
  {
    value: "Sharjah",
    label: "Sharjah",
    areas: [
      "Aljada",
      "Al Khan",
      "Al Majaz",
      "Al Nahda",
      "Al Qasimia",
      "Al Rahmaniya",
      "Al Taawun",
      "Al Zahia",
      "Khor Fakkan",
      "Muwaileh",
      "Rolla",
      "Tilal City",
      "University City",
      "Other area",
    ],
  },
  {
    value: "Ajman",
    label: "Ajman",
    areas: [
      "Al Jurf",
      "Al Mowaihat",
      "Al Nuaimiya",
      "Al Rashidiya",
      "Al Rawda",
      "Al Yasmeen",
      "Al Zorah",
      "Corniche",
      "Emirates City",
      "Other area",
    ],
  },
  {
    value: "Ras Al Khaimah",
    label: "Ras Al Khaimah",
    areas: [
      "Al Hamra Village",
      "Al Nakheel",
      "Al Qusaidat",
      "Dahan",
      "Khuzam",
      "Mina Al Arab",
      "RAK City",
      "Other area",
    ],
  },
  {
    value: "Fujairah",
    label: "Fujairah",
    areas: [
      "Al Faseel",
      "Dibba Al Fujairah",
      "Fujairah City",
      "Mirbah",
      "Sakamkam",
      "Other area",
    ],
  },
  {
    value: "Umm Al Quwain",
    label: "Umm Al Quwain",
    areas: [
      "Al Raas",
      "Al Salamah",
      "Old Town",
      "Umm Al Quwain Marina",
      "Other area",
    ],
  },
];

export const uaeCityNames = uaeCities.map((c) => c.value);

export function getUaeAreasForCity(city: string): readonly string[] {
  return uaeCities.find((c) => c.value === city)?.areas ?? [];
}

export function isValidUaeCity(city: string): boolean {
  return uaeCities.some((c) => c.value === city);
}

const ALLOWED_MAP_HOSTS = new Set([
  "maps.app.goo.gl",
  "maps.google.com",
  "maps.apple.com",
  "maps.apple",
  "waze.com",
  "www.waze.com",
  "ul.waze.com",
  "2gis.ae",
  "2gis.com",
  "go.2gis.com",
  "maps.2gis.com",
]);

/**
 * Allows only HTTPS URLs pointing to trusted map providers so admin and
 * confirmation "Open in Maps" links cannot be abused as phishing redirects.
 */
export function isAllowedMapUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_MAP_HOSTS.has(host)) return true;
    if (
      (host === "www.google.com" || host === "google.com" || host === "goo.gl") &&
      parsed.pathname.startsWith("/maps")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
