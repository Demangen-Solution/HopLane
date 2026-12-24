import { unofficialRows } from "./unofficial.ts";
/** Karachi routes: names and stop order only. Times, exact boarding points and vehicle
 * positions are not published, so none are given. Stops that lists spell differently
 * share one name here, so changes can be found. Sources: data/routes/SOURCES.md */
export type Fare = { min: number; max: number };
export type BusRoute = {
  /** Unique; two services can share a code, as the bus G-7 and the chingchi G-7 do. */
  id: string;
  code: string;
  mode: "bus" | "chingchi";
  /** On an operator's list, or only known from riders' lists. */
  official: boolean;
  kind: string;
  stops: string[];
  /** Null when no fare is known. */
  fare: Fare | null;
  /** Something a rider should know before relying on this route. */
  note?: string;
  source: string;
};
export const checkedOn = "23 December 2026";

const smta = (id: number) => `https://smta.gos.pk/public/routes/${id}`;
const peoples = (code: string, id: number, kind: string, stops: string, note?: string): BusRoute => ({
  id: code, code, mode: "bus", official: true, kind, stops: stops.split(" > "), fare: { min: 80, max: 120 }, note, source: smta(id),
});
const pink = "Listed as Pink Bus, for women. Reports say red buses for everyone run here too, with Pink buses at rush hours.";

export const officialRoutes: BusRoute[] = [
  peoples("R1", 1, "Red and Pink bus", "Khokhrapar 04 > Saudabad > Model Colony > Malir Halt > Colony Gate > Natha Khan > PAF Base Faisal > Karsaz > Nursery > FTC > Regent Plaza > Metropole > Press Club > I.I. Chundrigar Road > Tower > ICI Flyover > Dockyard", pink),
  peoples("R2", 2, "Red and Pink bus", "North Karachi > Nagan Chowrangi > Shafiq Mor > Sohrab Goth > Gulshan > NIPA > Johar > COD > Natha Khan > Colony Gate > Shah Faisal Colony > Singer Chowrangi > Korangi 5 > Nasir Jump > Indus Hospital > Korangi Crossing", pink + " Some lists end it at Indus Hospital."),
  peoples("R3", 3, "Red and Pink bus", "North Karachi > Nagan Chowrangi > Five Star Chowrangi > Board Office > Nazimabad Petrol Pump > Essa Nagri > National Stadium > Karsaz > Nursery > FTC > Kala Pull > Akhtar Colony > Shan Chowrangi > Nasir Jump", pink + " A temporary route change has been reported."),
  peoples("R4", 4, "Red bus", "North Karachi > Nagan Chowrangi > Shafiq Mor > Sohrab Goth > Ayesha Manzil > Lalukhet > Teen Hatti > Jahangir Road > Guru Mandir > Numaish > Taj Complex > Sindh High Court > Tower > Jackson Market > Keamari"),
  peoples("R8", 8, "Red bus", "Yousuf Goth > Saeedabad > Baldia > Ittehad Town > Naval Colony > Moach Goth > Sher Shah > Gulbai > Agra Taj > Dua Restaurant > ICI Flyover > Tower"),
  peoples("R9", 9, "Red and Pink bus", "Gulshan-e-Hadeed > Steel Town > Port Qasim Chowrangi > Bahan Colony > Manzil Pump > Quaidabad > Malir 15 > Malir Halt > Colony Gate > Natha Khan > PAF Base Faisal > Karsaz > Nursery > FTC > Regent Plaza > Metropole > Press Club > I.I. Chundrigar Road > Tower", pink),
  peoples("R10", 10, "Red and Pink bus", "Numaish > Taj Complex > Zaibunnisa Street > Zainab Market > Metropole > Frere Hall > Teen Talwar > Do Talwar > Pak Tower > Abdullah Shah Ghazi > Dolmen Mall > Clock Tower > Khayaban-e-Ittehad > Akhtar Colony > Korangi Crossing > Ibrahim Hyderi", pink),
  peoples("R11", 11, "Red bus", "Miran Naka > Agra Taj > KPT > Bahria Complex > PIDC > Punjabi Chowrangi > Gizri > Khayaban-e-Shamsheer > Abdullah Shah Ghazi > Bilawal Chowrangi > Ziauddin Hospital", "Lists disagree on the last stop: Ziauddin Hospital or Shireen Jinnah Colony."),
  peoples("R12", 12, "Red bus", "Memon Goth > Saudabad > Khokhrapar RCD Ground > Kala Board > Malir 15 > Quaidabad > Dawood Chowrangi > 89 Chowrangi > Landhi > Korangi > Korangi Crossing > Qayyumabad > Kala Pull > FTC > Lucky Star (Saddar)", "Lists disagree on where this route starts and ends."),
  peoples("R13", 13, "Red bus", "Hawksbay > Maripur > Pakistan Marine Academy > Maripur Truck Adda > Gulbai > Agra Taj > Dua Restaurant > ICI Flyover > Tower"),
  peoples("R14", 14, "Red bus", "Maymar > Nawaz Sharif Park > Maymar Extension > Maymar Mor > Ahsanabad > Jamali Pull > Al-Asif Square > Sohrab Goth > Ayesha Manzil > Lalukhet > Teen Hatti > Jahangir Road > Guru Mandir > Numaish > Taj Complex > Sindh High Court > Tower"),
  peoples("EV1", 15, "Electric bus", "CMH Malir Cantt > Cantt Bazar > Checkpost 02 > Tank Chowk > Model Colony > Malir Halt > Colony Gate > Natha Khan > PAF Base Faisal > Karsaz > Nursery > FTC > Kala Pull > Gold Mart > Akhtar Colony > Khayaban-e-Ittehad > Clock Tower > Dolmen Mall"),
  peoples("EV2", 16, "Electric bus", "Bahria Town > Usmania > Domba Goth > Karachi Toll Plaza > Checkpost 05 > Checkpost 06 > Tank Chowk > Model Colony > Malir Halt"),
  peoples("EV3", 17, "Electric bus", "Quaid-e-Azam Square Malir Cantt > X-20 > Phase 2 > Askari 5 > Allahwala Chowk > Checkpost 05 > Safoora > Mosamiyat > Kamran Chowrangi > Johar > Millennium Mall > Bahria University > Aga Khan Hospital > Liaquat National Hospital > New Town > Islamia College > Numaish"),
  peoples("EV4", 18, "Electric bus", "Bahria Town > Usmania > Domba Goth > Karachi Toll Plaza > Malir Link Road > Old Sabzi Mandi > Maymar Mor > Al-Asif Square > Sohrab Goth > Ayesha Manzil", "Some lists run it on to Numaish."),
  peoples("EV5", 19, "Electric bus", "DHA City > Kathore > Usmania > Domba Goth > Karachi Toll Plaza > Malir Link Road > Old Sabzi Mandi > Maymar Mor > Al-Asif Square > Sohrab Goth"),
  peoples("DD01", 27, "Double-decker bus", "Model Colony > Model Colony Phatak > Malir Halt > Colony Gate > Natha Khan > PAF Base Faisal > Karsaz > Nursery > FTC > Regent Plaza > Metropole > Press Club > I.I. Chundrigar Road > Tower"),
  {
    id: "Green Line", code: "Green Line", mode: "bus", official: true, kind: "Metro bus", fare: { min: 15, max: 55 },
    source: "https://en.wikipedia.org/wiki/Green_Line_(Karachi_Breeze)",
    stops: "Abdullah Chowk (Surjani) > KDA Chowrangi > Karimi Chowrangi > Surjani Chowrangi (4K) > 2 Minute Chowrangi > Road 2400 > Power House Chowrangi > Road 4200 > U.P. Mor > Nagan Chowrangi > Erum Shopping Mall > Jummah Bazaar > Five Star Chowrangi > Hyderi > Board Office > Annu Bhai Park > Enquiry Office > Nazimabad No. 1 > Sanitary Market > Lasbela Chowk > Patel Para > Numaish".split(" > "),
  },
  {
    id: "Orange Line", code: "Orange Line", mode: "bus", official: true, kind: "Metro bus", fare: { min: 15, max: 55 },
    source: "https://en.wikipedia.org/wiki/Orange_Line_(Karachi_Breeze)",
    stops: "TMO Office (Orangi Town) > Pone Panch Chowrangi > Abdullah College > Jinnah University > Board Office > Hyderi > Five Star Chowrangi > Jummah Bazaar > Erum Shopping Mall > Nagan Chowrangi".split(" > "),
  },
];

/** Fares set for private buses by the transport authority on 4 April 2026, by distance. */
const privateBusFare: Fare = { min: 40, max: 120 };
/** "[B]" in the rows marks a second list that gives the same bus different stops. */
const secondListNote = "Lists disagree on where this bus stops.";
export const unofficialRoutes: BusRoute[] = unofficialRows.map(([mode, code, stops, note, source]) => ({
  id: `${mode}:${code}`, code: code.replace(" [B]", ""), mode, official: false, source,
  note: [code.endsWith(" [B]") && secondListNote, note].filter(Boolean).join(" ") || undefined,
  kind: mode === "bus" ? "Local bus" : "Chingchi",
  stops: stops.split(" > "), fare: mode === "bus" ? privateBusFare : null,
}));
export const karachiRoutes: BusRoute[] = [...officialRoutes, ...unofficialRoutes];

export type RouteStop = { name: string; routes: string[] };
const byStop = new Map<string, Set<string>>();
for (const route of karachiRoutes)
  for (const name of route.stops) byStop.set(name, (byStop.get(name) ?? new Set()).add(route.code));
/** The places most routes pass come first, so a short list of matches starts with them. */
export const karachiStops: RouteStop[] = [...byStop]
  .map(([name, codes]) => ({ name, routes: [...codes] }))
  .sort((a, b) => b.routes.length - a.routes.length || a.name.localeCompare(b.name));
