import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadEnvIfUnset() {
  if (process.env.DATABASE_URL) return;
  for (const filename of [".env", ".env.local"]) {
    const full = path.join(process.cwd(), filename);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}

loadEnvIfUnset();
const DRY_RUN = process.argv.includes("--dry-run");
const prisma = new PrismaClient();

const FOUR_WHEELER_TAGS = ["four-wheeler", "passenger-car"];

const MANUFACTURERS = [
  // Two Wheeler primary & shared
  { name: "Hero", slug: "hero", sortOrder: 1 },
  { name: "Honda", slug: "honda", sortOrder: 2 },
  { name: "Bajaj", slug: "bajaj", sortOrder: 3 },
  { name: "TVS", slug: "tvs", sortOrder: 4 },
  { name: "Yamaha", slug: "yamaha", sortOrder: 5 },
  { name: "Suzuki", slug: "suzuki", sortOrder: 6 },
  { name: "Royal Enfield", slug: "royal-enfield", sortOrder: 7 },
  { name: "Mahindra", slug: "mahindra", sortOrder: 8 },
  { name: "LML", slug: "lml", sortOrder: 9 },
  { name: "Piaggio", slug: "piaggio", sortOrder: 10 },
  { name: "KTM", slug: "ktm", sortOrder: 11 },
  { name: "Kinetic", slug: "kinetic", sortOrder: 12 },
  // Four Wheeler & Commercial
  { name: "Maruti Suzuki", slug: "maruti-suzuki", sortOrder: 20 },
  { name: "Hyundai", slug: "hyundai", sortOrder: 21 },
  { name: "Tata", slug: "tata", sortOrder: 22 },
  { name: "Ford", slug: "ford", sortOrder: 23 },
  { name: "Toyota", slug: "toyota", sortOrder: 24 },
  { name: "Volkswagen", slug: "volkswagen", sortOrder: 25 },
  { name: "Skoda", slug: "skoda", sortOrder: 26 },
  { name: "Chevrolet", slug: "chevrolet", sortOrder: 27 },
  { name: "Renault", slug: "renault", sortOrder: 28 },
  { name: "Nissan", slug: "nissan", sortOrder: 29 },
  { name: "Fiat", slug: "fiat", sortOrder: 30 },
  { name: "Datsun", slug: "datsun", sortOrder: 31 },
  { name: "BMW", slug: "bmw", sortOrder: 32 },
  { name: "Audi", slug: "audi", sortOrder: 33 },
  { name: "Mercedes-Benz", slug: "mercedes-benz", sortOrder: 34 },
  { name: "Mitsubishi", slug: "mitsubishi", sortOrder: 35 },
  { name: "Kia", slug: "kia", sortOrder: 36 },
  { name: "MG", slug: "mg", sortOrder: 37 },
  { name: "Jeep", slug: "jeep", sortOrder: 38 },
  { name: "Volvo", slug: "volvo", sortOrder: 39 },
  { name: "Jaguar", slug: "jaguar", sortOrder: 40 },
  { name: "Land Rover", slug: "land-rover", sortOrder: 41 },
  { name: "Isuzu", slug: "isuzu", sortOrder: 42 },
  { name: "Opel", slug: "opel", sortOrder: 43 },
  // Commercial Trucks
  { name: "Ashok Leyland", slug: "ashok-leyland", sortOrder: 50 },
  { name: "Eicher", slug: "eicher", sortOrder: 51 },
];

// Two-Wheeler vehicle definitions
const TWO_WHEELER_VEHICLES = [
  // Hero
  { slug: "splendor-plus", name: "Splendor Plus", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 1, aliases: ["Hero Splendor", "Splendor Plus", "Splendor", "Splendor i3S"], rx: /\bsplend[eo]r\s*plus\b|\bsplend[eo]r\s*\+|\bspl\.?\s*plus\b|\bsplend[eo]r\s*i3s\b|\bsplend[eo]r\b(?!.*\b(?:pro|ismart|i-?smart|nxg|super)\b)/i },
  { slug: "splendor-pro", name: "Splendor Pro", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 2, aliases: ["Hero Splendor Pro", "Splendor Pro"], rx: /\bsplend[eo]r\s*pro\b|\bspl\.?\s*pro\b/i },
  { slug: "splendor-ismart", name: "Splendor iSmart", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 113.2, sortOrder: 3, aliases: ["Hero Splendor iSmart", "Splendor i-Smart", "iSmart"], rx: /\bismart\b|\bi-?smart\b/i },
  { slug: "splendor-nxg", name: "Splendor NXG", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 4, aliases: ["Hero Splendor NXG", "Splendor NXG"], rx: /\bsplend[eo]r\s*nxg\b|\bnxg\b/i },
  { slug: "super-splendor", name: "Super Splendor", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.7, sortOrder: 5, aliases: ["Hero Super Splendor", "Super Splendor"], rx: /\bsuper\s*splend[eo]r\b/i },
  { slug: "hf-deluxe", name: "HF Deluxe", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 6, aliases: ["Hero HF Deluxe", "CD Deluxe", "Hero CD 100 Deluxe", "CD DLX"], rx: /\bhf\s*deluxe\b|\bcd\s*deluxe\b|\bcd\s*100\s*deluxe\b|\bcd\s*dlx/i },
  { slug: "cd-dawn", name: "CD Dawn", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 7, aliases: ["Hero CD Dawn", "CD Dawn", "HF Dawn"], rx: /\bcd\s*dawn\b|\bhf\s*dawn\b/i },
  { slug: "cd-100", name: "CD 100", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 8, aliases: ["Hero CD 100", "CD 100 SS", "Hero Honda CD 100"], rx: /\bcd\s*-?\s*100\b(?!.*\bdeluxe\b)|\bcd100\b/i },
  { slug: "passion-pro", name: "Passion Pro", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 113.2, sortOrder: 9, aliases: ["Hero Passion Pro", "Passion Pro"], rx: /\bpassion\s*pro\b|\bpassion\b(?!.*\b(?:plus|x\s*pro|xpro)\b)/i },
  { slug: "passion-plus", name: "Passion Plus", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 97.2, sortOrder: 10, aliases: ["Hero Passion Plus", "Passion Plus"], rx: /\bpassion\s*plus\b/i },
  { slug: "passion-xpro", name: "Passion Xpro", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.1, sortOrder: 11, aliases: ["Hero Passion X Pro", "Xpro Passion"], rx: /\bpassion\s*x\s*pro\b|\bpassion\s*xpro\b|\bxpro\s*passion\b/i },
  { slug: "glamour", name: "Glamour", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.7, sortOrder: 12, aliases: ["Hero Glamour", "Glamour FI", "Glamour BS6"], rx: /\bglamour\b/i },
  { slug: "karizma", name: "Karizma", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 223, sortOrder: 13, aliases: ["Hero Karizma", "Karizma R", "Karizma ZMR"], rx: /\bkarizma\b/i },
  { slug: "cbz-xtreme", name: "CBZ Xtreme", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.2, sortOrder: 14, aliases: ["Hero CBZ Xtreme", "Hero CBZ", "Xtreme"], rx: /\bcbz\b|\bxtreme\b/i },
  { slug: "hunk", name: "Hunk", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.2, sortOrder: 15, aliases: ["Hero Hunk"], rx: /\bhunk\b/i },
  { slug: "achiever", name: "Achiever", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.1, sortOrder: 16, aliases: ["Hero Achiever"], rx: /\bachiever\b/i },
  { slug: "ambition", name: "Ambition", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 133, sortOrder: 17, aliases: ["Hero Ambition"], rx: /\bambition\b/i },
  { slug: "impulse", name: "Impulse", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.2, sortOrder: 18, aliases: ["Hero Impulse"], rx: /\bimpulse\b/i },
  { slug: "ignitor", name: "Ignitor", brand: "hero", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.7, sortOrder: 19, aliases: ["Hero Ignitor"], rx: /\bignitor\b/i },
  { slug: "maestro-edge", name: "Maestro Edge", brand: "hero", category: "SCOOTER", powertrain: "PETROL", engineCc: 110.9, sortOrder: 20, aliases: ["Hero Maestro", "Maestro Edge"], rx: /\bmaestro\b/i },
  { slug: "pleasure", name: "Pleasure", brand: "hero", category: "SCOOTER", powertrain: "PETROL", engineCc: 102, sortOrder: 21, aliases: ["Hero Pleasure", "Pleasure Plus"], rx: /\bpleasure\b/i },
  { slug: "destini-125", name: "Destini 125", brand: "hero", category: "SCOOTER", powertrain: "PETROL", engineCc: 124.6, sortOrder: 22, aliases: ["Hero Destini", "Destini 125", "Duet"], rx: /\bdestini\b|\bduet\b/i },

  // Honda 2W
  { slug: "activa-6g", name: "Activa 6G", brand: "honda", category: "SCOOTER", powertrain: "PETROL", engineCc: 109.5, sortOrder: 1, aliases: ["Honda Activa", "Activa 3G", "Activa 4G", "Activa 5G", "Activa 125"], rx: /\bactiva\b|\bhonda\s*(?:3g|4g|5g|6g)\b/i },
  { slug: "cb-shine", name: "CB Shine", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.7, sortOrder: 2, aliases: ["Honda Shine", "Honda CB Shine", "Shine SP"], rx: /\bshine\b/i },
  { slug: "cb-unicorn", name: "CB Unicorn", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.2, sortOrder: 3, aliases: ["Honda Unicorn", "Unicorn 160", "CB Unicorn 150"], rx: /\bunicorn\b/i },
  { slug: "dio", name: "Dio", brand: "honda", category: "SCOOTER", powertrain: "PETROL", engineCc: 109.5, sortOrder: 4, aliases: ["Honda Dio"], rx: /\bdio\b/i },
  { slug: "eterno", name: "Eterno", brand: "honda", category: "SCOOTER", powertrain: "PETROL", engineCc: 147.8, sortOrder: 5, aliases: ["Honda Eterno"], rx: /\beterno\b/i },
  { slug: "dream-yuga", name: "Dream Yuga", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.1, sortOrder: 6, aliases: ["Honda Dream Yuga", "Dream Neo", "CD 110 Dream"], rx: /\bdream\s*yuga\b|\bdream\s*neo\b|\bcd\s*110\b/i },
  { slug: "cb-twister", name: "CB Twister", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.1, sortOrder: 7, aliases: ["Honda CB Twister", "Twister"], rx: /\btwister\b/i },
  { slug: "cbf-stunner", name: "CBF Stunner", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.7, sortOrder: 8, aliases: ["Honda Stunner", "Stuner"], rx: /\bstunn?er\b/i },
  { slug: "livo", name: "Livo", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.5, sortOrder: 9, aliases: ["Honda Livo"], rx: /\blivo\b/i },
  { slug: "aviator", name: "Aviator", brand: "honda", category: "SCOOTER", powertrain: "PETROL", engineCc: 109.1, sortOrder: 10, aliases: ["Honda Aviator"], rx: /\baviator\b/i },
  { slug: "hornet", name: "CB Hornet 160R", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 162.7, sortOrder: 11, aliases: ["Honda Hornet", "Hornet 2.0"], rx: /\bhornet\b/i },
  { slug: "cb-trigger", name: "CB Trigger", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.1, sortOrder: 12, aliases: ["Honda CB Trigger", "CB Dazzler", "Dazzler"], rx: /\btrigger\b|\bdazzler\b/i },
  { slug: "grazia", name: "Grazia", brand: "honda", category: "SCOOTER", powertrain: "PETROL", engineCc: 124, sortOrder: 13, aliases: ["Honda Grazia"], rx: /\bgrazia\b/i },
  { slug: "cbr-150r", name: "CBR 150R / 250R", brand: "honda", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.4, sortOrder: 14, aliases: ["Honda CBR 150", "Honda CBR 250"], rx: /\bcbr\s*(?:150|250)/i },

  // Bajaj
  { slug: "pulsar-150", name: "Pulsar 150", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.5, sortOrder: 1, aliases: ["Bajaj Pulsar 150", "Pulsar 150 UG4"], rx: /\bpulsar\s*150\b|\bpulsar\b(?!.*\b(?:135|180|200|220)\b)/i },
  { slug: "pulsar-220f", name: "Pulsar 220F", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 220, sortOrder: 2, aliases: ["Bajaj Pulsar 220", "Pulsar 220 UG4"], rx: /\bpulsar\s*220|\b220\s*ug|\b220f\b/i },
  { slug: "pulsar-180", name: "Pulsar 180", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 178.6, sortOrder: 3, aliases: ["Bajaj Pulsar 180", "180 UG4"], rx: /\bpulsar\s*180|\b180\s*ug/i },
  { slug: "pulsar-135", name: "Pulsar 135 LS", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 134.6, sortOrder: 4, aliases: ["Bajaj Pulsar 135"], rx: /\bpulsar\s*135|\b135\s*ls\b/i },
  { slug: "pulsar-200-ns", name: "Pulsar NS 200", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 199.5, sortOrder: 5, aliases: ["Bajaj Pulsar 200 NS", "RS 200", "AS 200"], rx: /\bpulsar\s*200|\b200\s*ns\b|\bns\s*200\b|\brs\s*200\b/i },
  { slug: "ct-100", name: "CT 100", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 99.2, sortOrder: 6, aliases: ["Bajaj CT 100", "CT 100B", "CT 110"], rx: /\bct\s*-?\s*100\b|\bct100\b|\bct\s*-?\s*110\b/i },
  { slug: "platina", name: "Platina", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 102, sortOrder: 7, aliases: ["Bajaj Platina", "Platina 100", "Platina 110"], rx: /\bplatina\b/i },
  { slug: "discover-100", name: "Discover 100", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 94.3, sortOrder: 8, aliases: ["Bajaj Discover 100", "Discover"], rx: /\bdiscover\s*-?\s*100\b|\bdiscover\b(?!.*\b(?:125|135|150)\b)/i },
  { slug: "discover-125", name: "Discover 125", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.6, sortOrder: 9, aliases: ["Bajaj Discover 125", "Discover 125 ST"], rx: /\bdiscover\s*-?\s*125\b/i },
  { slug: "discover-135", name: "Discover 135", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 134.2, sortOrder: 10, aliases: ["Bajaj Discover 135"], rx: /\bdiscover\s*-?\s*135\b/i },
  { slug: "discover-150", name: "Discover 150", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 144.8, sortOrder: 11, aliases: ["Bajaj Discover 150"], rx: /\bdiscover\s*-?\s*150\b/i },
  { slug: "xcd-125", name: "XCD 125 / 135", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.5, sortOrder: 12, aliases: ["Bajaj XCD 125", "Bajaj XCD 135"], rx: /\bxcd\b/i },
  { slug: "caliber", name: "Caliber / Wind 125", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 111.6, sortOrder: 13, aliases: ["Bajaj Caliber", "Wind 125", "Croma"], rx: /\bcaliber\b|\bwind\s*125\b/i },
  { slug: "boxer-kb4s", name: "Boxer / KB 100", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 99.3, sortOrder: 14, aliases: ["Bajaj Boxer", "Bajaj KB4S", "KB 100"], rx: /\bboxer\b|\bkb\s*-?\s*4s\b|\bkb\s*-?\s*100\b|\bkb100\b/i },
  { slug: "vikrant-v15", name: "Vikrant V15", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149.5, sortOrder: 15, aliases: ["Bajaj Vikrant V15", "Bajaj V15"], rx: /\bvikrant\b|\bv15\b/i },
  { slug: "avenger", name: "Avenger 220", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 220, sortOrder: 16, aliases: ["Bajaj Avenger", "Eliminator"], rx: /\bavenger\b|\beliminator\b/i },
  { slug: "dominar-400", name: "Dominar 400", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 373.3, sortOrder: 17, aliases: ["Bajaj Dominar 400"], rx: /\bdominar\b/i },
  { slug: "chetak", name: "Chetak / Classic", brand: "bajaj", category: "SCOOTER", powertrain: "PETROL", engineCc: 145.5, sortOrder: 18, aliases: ["Bajaj Chetak", "Chetak 4 Stroke", "Bravo", "Legend"], rx: /\bchetak\b|\bbravo\b|\blegend\b/i },
  { slug: "m80", name: "Bajaj M80", brand: "bajaj", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 74, sortOrder: 19, aliases: ["Bajaj M8", "Bajaj M80"], rx: /\bm\s*-?\s*80\b|\bbajaj\s*m8\b/i },

  // TVS
  { slug: "apache-rtr-160", name: "Apache RTR 160", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 159.7, sortOrder: 1, aliases: ["TVS Apache RTR 160", "Apache 150", "Apache RTR 2V"], rx: /\bapache\b(?!.*\b(?:180|200|310)\b)/i },
  { slug: "apache-rtr-180", name: "Apache RTR 180", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 177.4, sortOrder: 2, aliases: ["TVS Apache RTR 180", "TVS RTR 180"], rx: /\bapache\s*(?:rtr\s*)?180\b|\brtr\s*180\b/i },
  { slug: "apache-rtr-200", name: "Apache RTR 200 / 310", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 197.8, sortOrder: 3, aliases: ["TVS Apache RTR 200 4V", "Apache RTR 310"], rx: /\bapache\s*(?:rtr\s*)?(?:200|310)\b|\brtr\s*(?:200|310)\b/i },
  { slug: "jupiter", name: "Jupiter", brand: "tvs", category: "SCOOTER", powertrain: "PETROL", engineCc: 109.7, sortOrder: 4, aliases: ["TVS Jupiter", "Jupiter ZX BS6"], rx: /\bjupiter\b/i },
  { slug: "star-city", name: "Star City / Sport", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.7, sortOrder: 5, aliases: ["TVS Star City", "TVS Star Sport", "TVS Star", "Star CVTI"], rx: /\bstar\s*city\b|\bstar\s*sport|\bstar\s*cvti\b|\btvs\s*star\b/i },
  { slug: "victor", name: "Victor / GLX", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.7, sortOrder: 6, aliases: ["TVS Victor", "Victor GL", "Victor GLX"], rx: /\bvictor\b/i },
  { slug: "wego", name: "Wego", brand: "tvs", category: "SCOOTER", powertrain: "PETROL", engineCc: 109.7, sortOrder: 7, aliases: ["TVS Wego"], rx: /\bwego\b/i },
  { slug: "scooty-pep-plus", name: "Scooty Pep Plus / Streak", brand: "tvs", category: "SCOOTER", powertrain: "PETROL", engineCc: 87.8, sortOrder: 8, aliases: ["TVS Scooty Pep", "Scooty Pep Plus", "TVS Streak", "TVS Zest"], rx: /\bscooty\b|\bpep\s*plus\b|\bstreak\b/i },
  { slug: "ntorq-125", name: "NTORQ 125", brand: "tvs", category: "SCOOTER", powertrain: "PETROL", engineCc: 124.8, sortOrder: 9, aliases: ["TVS NTORQ"], rx: /\bntorq\b/i },
  { slug: "xl-super", name: "XL Super / XL 100", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 99.7, sortOrder: 10, aliases: ["TVS XL Super", "Super XL", "XL 100"], rx: /\bxl\s*super\b|\bsuper\s*xl\b|\bxl\s*100\b/i },
  { slug: "radeon", name: "Radeon", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.7, sortOrder: 11, aliases: ["TVS Radeon"], rx: /\bradeon\b/i },
  { slug: "flame", name: "Flame", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.8, sortOrder: 12, aliases: ["TVS Flame"], rx: /\bflame\b/i },
  { slug: "centra", name: "Centra / Phoenix", brand: "tvs", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 124.5, sortOrder: 13, aliases: ["TVS Centra", "TVS Phoenix", "TVS Fiero"], rx: /\bcentra\b|\bphoenix\b|\btvs\s*fiero\b|\bfiero\b/i },

  // Yamaha
  { slug: "fz", name: "FZ / FZ-S", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149, sortOrder: 1, aliases: ["Yamaha FZ", "Yamaha FZ-S", "Yamaha FZ16", "Yamaha FZ V2", "MT-15"], rx: /\bfz\b|\bfz-?s\b|\bfz\s*-?16|\bfz16|\bfz\s*v[23]|\bmt-?15\b/i },
  { slug: "r15", name: "R15", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 155, sortOrder: 2, aliases: ["Yamaha R15", "Yamaha R15 V1", "R15 V4"], rx: /\br15\b/i },
  { slug: "fazer", name: "Fazer", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149, sortOrder: 3, aliases: ["Yamaha Fazer"], rx: /\bfazer\b/i },
  { slug: "rx-100", name: "RX 100 / RXG", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 98, sortOrder: 4, aliases: ["Yamaha RX 100", "Yamaha RXG", "RX 5 Speed"], rx: /\brx\s*-?\s*100\b|\brx100\b|\brxg\b|\brx\s*135\b|\brx\s*5\s*speed\b/i },
  { slug: "crux", name: "Crux / Libero", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 106, sortOrder: 5, aliases: ["Yamaha Crux", "Yamaha Libero", "YBR 110", "Saluto"], rx: /\bcrux\b|\blibero\b|\bybr\s*110\b|\bsaluto\b|\bybx\b/i },
  { slug: "sz-r", name: "SZ-R / Gladiator", brand: "yamaha", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 149, sortOrder: 6, aliases: ["Yamaha SZ-R", "Yamaha Gladiator", "Enticer"], rx: /\bsz-?r\b|\bgladiator\b|\benticer\b/i },
  { slug: "ray", name: "Ray / Fascino", brand: "yamaha", category: "SCOOTER", powertrain: "PETROL", engineCc: 113, sortOrder: 7, aliases: ["Yamaha Ray", "Yamaha Fascino 125"], rx: /\byamaha\s*ray\b|\bfascino\b|\bray-?zr\b/i },

  // Suzuki 2W
  { slug: "access-125", name: "Access 125", brand: "suzuki", category: "SCOOTER", powertrain: "PETROL", engineCc: 124, sortOrder: 1, aliases: ["Suzuki Access 125", "Swish 125"], rx: /\baccess\b|\bswish\b/i },
  { slug: "gixxer", name: "Gixxer 155", brand: "suzuki", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 155, sortOrder: 2, aliases: ["Suzuki Gixxer", "Gixxer SF"], rx: /\bgixxer\b/i },
  { slug: "zeus", name: "Zeus / Samurai / GS 150R", brand: "suzuki", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 125, sortOrder: 3, aliases: ["Suzuki Zeus", "Suzuki Samurai", "Suzuki Heat", "GS 150R", "Slingshot", "Hayate", "Max 100"], rx: /\bzeus\b|\bsamurai\b|\bheat\b|\bgs\s*-?\s*150r\b|\bslingshot\b|\bsling\s*shot\b|\bhayate\b|\bintruder\b|\bmax\s*-?\s*100\b/i },

  // Royal Enfield
  { slug: "classic-350", name: "Classic 350", brand: "royal-enfield", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 349, sortOrder: 1, aliases: ["Royal Enfield Classic 350", "Bullet 350", "Thunderbird"], rx: /\bclassic\s*350\b|\bbullet\b|\broyal\s*enfield\b|\bthunderbird\b|\belectra\b/i },

  // Mahindra 2W / LML / Piaggio / KTM / Kinetic
  { slug: "duro", name: "Duro / Rodeo / Centuro", brand: "mahindra", category: "SCOOTER", powertrain: "PETROL", engineCc: 124.6, sortOrder: 1, aliases: ["Mahindra Duro", "Mahindra Gusto", "Mahindra Flyte", "Mahindra Centuro"], rx: /\bduro\b|\bgusto\b|\bflyte\b|\brodeo\b|\bcenturo\b/i },
  { slug: "freedom", name: "Freedom", brand: "lml", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 109.1, sortOrder: 1, aliases: ["LML Freedom"], rx: /\bfreedom\b|\blml\b/i },
  { slug: "aprilia-sr", name: "Aprilia SR", brand: "piaggio", category: "SCOOTER", powertrain: "PETROL", engineCc: 125, sortOrder: 1, aliases: ["PIAGGIO Aprilia"], rx: /\baprilia\b/i },
  { slug: "duke-200", name: "Duke 200 / RC 200", brand: "ktm", category: "MOTORCYCLE", powertrain: "PETROL", engineCc: 199.5, sortOrder: 1, aliases: ["KTM Duke 200", "RC 200"], rx: /\bduke\s*200\b|\brc\s*200\b/i },
  { slug: "zing", name: "Kinetic Zing / Luna", brand: "kinetic", category: "SCOOTER", powertrain: "PETROL", engineCc: 70, sortOrder: 1, aliases: ["Kinetic Zing", "Luna Super"], rx: /\bzing\b|\bluna\b/i },
];

// Helper: Four-Wheeler cars include FOUR_WHEELER_TAGS in searchAliases so vehicleSegmentKey -> "four-wheeler"
function carDef(brand, slug, name, modelRx, brandRx, sortOrder, engineCc = 1197, aliases = []) {
  return {
    slug,
    name,
    brand,
    category: "SMALL_COMMERCIAL",
    powertrain: "PETROL",
    engineCc,
    sortOrder,
    aliases: [...FOUR_WHEELER_TAGS, name, ...aliases],
    // Require explicit brand or non-ambiguous model match to avoid "Spark Minda" matching Chevrolet Spark
    rx: (text) => (brandRx ? brandRx.test(text) && modelRx.test(text) : modelRx.test(text)),
  };
}

const FOUR_WHEELER_VEHICLES = [
  // Maruti Suzuki
  carDef("maruti-suzuki", "maruti-swift", "Swift", /\bswift\b(?!\s*dzire)/i, /\bmaruti\b|\bsuzuki\b/i, 1, 1197, ["Maruti Swift"]),
  carDef("maruti-suzuki", "maruti-swift-dzire", "Swift Dzire / Dzire", /\bdzire\b/i, null, 2, 1197, ["Maruti Swift Dzire", "Dzire"]),
  carDef("maruti-suzuki", "maruti-wagonr", "WagonR", /\bwagon\s*r\b|\bstingray\b/i, null, 3, 998, ["Maruti WagonR", "WagonR Stingray"]),
  carDef("maruti-suzuki", "maruti-alto", "Alto / Alto 800 / K10", /\balto\b/i, /\bmaruti\b/i, 4, 796, ["Maruti Alto", "Maruti Alto 800", "Maruti Alto K10"]),
  carDef("maruti-suzuki", "maruti-baleno", "Baleno", /\bbaleno\b/i, null, 5, 1197, ["Maruti Baleno"]),
  carDef("maruti-suzuki", "maruti-ertiga", "Ertiga", /\bertiga\b/i, null, 6, 1462, ["Maruti Ertiga"]),
  carDef("maruti-suzuki", "maruti-vitara-brezza", "Vitara Brezza", /\bbrezza\b/i, null, 7, 1462, ["Maruti Vitara Brezza", "Brezza"]),
  carDef("maruti-suzuki", "maruti-celerio", "Celerio", /\bcelerio\b/i, null, 8, 998, ["Maruti Celerio"]),
  carDef("maruti-suzuki", "maruti-ritz", "Ritz", /\britz\b/i, /\bmaruti\b/i, 9, 1197, ["Maruti Ritz"]),
  carDef("maruti-suzuki", "maruti-sx4", "SX4", /\bsx\s*-?\s*4\b/i, null, 10, 1586, ["Maruti SX4"]),
  carDef("maruti-suzuki", "maruti-eeco", "Eeco / Versa", /\beeco\b|\bversa\b/i, /\bmaruti\b/i, 11, 1196, ["Maruti Eeco", "Maruti Versa"]),
  carDef("maruti-suzuki", "maruti-omni", "Omni", /\bomni\b/i, /\bmaruti\b/i, 12, 796, ["Maruti Omni"]),
  carDef("maruti-suzuki", "maruti-zen", "Zen / Zen Estilo", /\bzen\b|\bestilo\b/i, /\bmaruti\b/i, 13, 993, ["Maruti Zen", "Maruti Zen Estilo"]),
  carDef("maruti-suzuki", "maruti-ciaz", "Ciaz", /\bciaz\b/i, null, 14, 1462, ["Maruti Ciaz"]),
  carDef("maruti-suzuki", "maruti-s-cross", "S-Cross", /\bs-?cross\b/i, null, 15, 1248, ["Maruti S-Cross"]),
  carDef("maruti-suzuki", "maruti-ignis", "Ignis", /\bignis\b/i, null, 16, 1197, ["Maruti Ignis"]),
  carDef("maruti-suzuki", "maruti-a-star", "A-Star", /\ba-?star\b/i, /\bmaruti\b/i, 17, 998, ["Maruti A-Star"]),
  carDef("maruti-suzuki", "maruti-esteem", "Esteem", /\besteem\b/i, /\bmaruti\b/i, 18, 1298, ["Maruti Esteem"]),
  carDef("maruti-suzuki", "maruti-800", "Maruti 800 / 1000", /\bmaruti\s*(?:800|1000)\b|\b800cc\b|\b1000cc\b/i, /\bmaruti\b/i, 19, 796, ["Maruti 800", "Maruti 1000"]),
  carDef("maruti-suzuki", "maruti-gypsy", "Gypsy", /\bgypsy\b/i, null, 20, 1298, ["Maruti Gypsy"]),
  carDef("maruti-suzuki", "maruti-fronx", "Fronx / Grand Vitara", /\bfronx\b|\bgrand\s+vitara\b/i, /\bmaruti\b/i, 21, 1197, ["Maruti Fronx"]),

  // Hyundai
  carDef("hyundai", "hyundai-i10", "i10 / Grand i10", /\bi-?10\b/i, /\bhyundai\b/i, 1, 1197, ["Hyundai i10", "Hyundai Grand i10"]),
  carDef("hyundai", "hyundai-i20", "i20 / Elite / Active", /\bi-?20\b/i, /\bhyundai\b/i, 2, 1197, ["Hyundai i20", "Hyundai i20 Elite", "Hyundai i20 Active"]),
  carDef("hyundai", "hyundai-santro", "Santro / Santro Xing", /\bsantro\b/i, null, 3, 1086, ["Hyundai Santro", "Santro Xing"]),
  carDef("hyundai", "hyundai-creta", "Creta", /\bcreta\b/i, null, 4, 1497, ["Hyundai Creta"]),
  carDef("hyundai", "hyundai-verna", "Verna / Fluidic", /\bverna\b/i, null, 5, 1497, ["Hyundai Verna", "Verna Fluidic"]),
  carDef("hyundai", "hyundai-accent", "Accent", /\baccent\b/i, /\bhyundai\b/i, 6, 1495, ["Hyundai Accent"]),
  carDef("hyundai", "hyundai-eon", "Eon", /\beon\b/i, /\bhyundai\b/i, 7, 814, ["Hyundai Eon"]),
  carDef("hyundai", "hyundai-getz", "Getz", /\bgetz\b/i, null, 8, 1341, ["Hyundai Getz"]),
  carDef("hyundai", "hyundai-xcent", "Xcent / Aura", /\bxcent\b|\baura\b/i, /\bhyundai\b/i, 9, 1197, ["Hyundai Xcent", "Hyundai Aura"]),
  carDef("hyundai", "hyundai-venue", "Venue", /\bvenue\b/i, /\bhyundai\b/i, 10, 1197, ["Hyundai Venue"]),
  carDef("hyundai", "hyundai-elantra", "Elantra / Sonata / Santa Fe", /\belantra\b|\bsonata\b|\bsanta\s+fe\b/i, null, 11, 1999, ["Hyundai Elantra", "Hyundai Sonata", "Hyundai Santa Fe"]),

  // Mahindra Cars
  carDef("mahindra", "mahindra-bolero", "Bolero", /\bbolero\b(?!.*\b(?:pik-?up|pick-?up|pickup|maxx)\b)/i, /\bmahindra\b/i, 1, 1493, ["Mahindra Bolero"]),
  carDef("mahindra", "mahindra-scorpio", "Scorpio", /\bscorpio\b/i, null, 2, 2179, ["Mahindra Scorpio"]),
  carDef("mahindra", "mahindra-xuv500", "XUV 500", /\bxuv\s*-?\s*500\b/i, null, 3, 2179, ["Mahindra XUV 500"]),
  carDef("mahindra", "mahindra-xuv300", "XUV 300", /\bxuv\s*-?\s*300\b/i, null, 4, 1497, ["Mahindra XUV 300"]),
  carDef("mahindra", "mahindra-xylo", "Xylo / Quanto", /\bxylo\b|\bquanto\b/i, null, 5, 2179, ["Mahindra Xylo", "Mahindra Quanto"]),
  carDef("mahindra", "mahindra-kuv100", "KUV 100", /\bkuv\s*-?\s*100\b/i, null, 6, 1198, ["Mahindra KUV 100"]),
  carDef("mahindra", "mahindra-tuv300", "TUV 300", /\btuv\s*-?\s*300\b/i, null, 7, 1493, ["Mahindra TUV 300"]),
  carDef("mahindra", "mahindra-thar", "Thar", /\bthar\b/i, /\bmahindra\b/i, 8, 2184, ["Mahindra Thar"]),
  carDef("mahindra", "mahindra-logan-verito", "Logan / Verito", /\blogan\b|\b(?<!e)verito\b/i, /\bmahindra\b/i, 9, 1461, ["Mahindra Logan", "Mahindra Verito"]),
  carDef("mahindra", "mahindra-marazzo", "Marazzo", /\bmarazzo\b/i, null, 10, 1497, ["Mahindra Marazzo"]),

  // Tata Cars
  carDef("tata", "tata-indica", "Indica / Indica Vista", /\bindica\b/i, /\btata\b/i, 1, 1396, ["Tata Indica", "Tata Indica Vista"]),
  carDef("tata", "tata-indigo", "Indigo / Marina / Manza", /\bindigo\b|\bmanza\b/i, /\btata\b/i, 2, 1396, ["Tata Indigo", "Indigo Marina", "Tata Manza"]),
  carDef("tata", "tata-nexon", "Nexon", /\bnexon\b(?!\s*ev)/i, /\btata\b/i, 3, 1199, ["Tata Nexon"]),
  carDef("tata", "tata-tiago", "Tiago", /\btiago\b(?!\s*ev)/i, /\btata\b/i, 4, 1199, ["Tata Tiago"]),
  carDef("tata", "tata-tigor", "Tigor", /\btigor\b(?!\s*ev)/i, /\btata\b/i, 5, 1199, ["Tata Tigor"]),
  carDef("tata", "tata-altroz", "Altroz", /\baltro[sz]\b/i, null, 6, 1199, ["Tata Altroz"]),
  carDef("tata", "tata-zest", "Zest / Bolt", /\bzest\b|\bbolt\b/i, /\btata\b/i, 7, 1193, ["Tata Zest", "Tata Bolt"]),
  carDef("tata", "tata-nano", "Nano", /\bnano\b/i, /\btata\b/i, 8, 624, ["Tata Nano"]),
  carDef("tata", "tata-sumo", "Sumo / Grande", /\bsumo\b/i, /\btata\b/i, 9, 2956, ["Tata Sumo", "Sumo Grande"]),
  carDef("tata", "tata-harrier-safari", "Harrier / Safari / Hexa / Aria", /\bharrier\b|\bsafari\b|\bhexa\b|\baria\b/i, /\btata\b/i, 10, 1956, ["Tata Harrier", "Tata Safari", "Tata Hexa", "Tata Aria"]),
  carDef("tata", "tata-punch", "Punch", /\bpunch\b(?!\s*ev)/i, /\btata\b/i, 11, 1199, ["Tata Punch"]),

  // Ford
  carDef("ford", "ford-fiesta", "Fiesta", /\bfiesta\b/i, null, 1, 1498, ["Ford Fiesta"]),
  carDef("ford", "ford-figo", "Figo / Aspire", /\bfigo\b|\baspire\b/i, /\bford\b/i, 2, 1196, ["Ford Figo", "Ford Figo Aspire"]),
  carDef("ford", "ford-ecosport", "EcoSport", /\becosport\b/i, null, 3, 1498, ["Ford EcoSport"]),
  carDef("ford", "ford-ikon", "Ikon", /\bikon\b/i, /\bford\b/i, 4, 1299, ["Ford Ikon"]),
  carDef("ford", "ford-endeavour", "Endeavour", /\bendeavour\b/i, null, 5, 2198, ["Ford Endeavour"]),
  carDef("ford", "ford-freestyle", "Freestyle / Fusion / Mondeo", /\bfree\s*style\b|\bfusion\b|\bmondeo\b/i, /\bford\b/i, 6, 1498, ["Ford Freestyle", "Ford Fusion"]),

  // Volkswagen
  carDef("volkswagen", "vw-polo", "Polo", /\bpolo\b/i, /\bvolkswagen\b|\bvw\b/i, 1, 1198, ["Volkswagen Polo"]),
  carDef("volkswagen", "vw-vento", "Vento", /\bvento\b/i, /\bvolkswagen\b|\bvw\b/i, 2, 1498, ["Volkswagen Vento"]),
  carDef("volkswagen", "vw-ameo", "Ameo", /\bameo\b/i, null, 3, 1198, ["Volkswagen Ameo"]),
  carDef("volkswagen", "vw-jetta", "Jetta", /\bjetta\b/i, null, 4, 1968, ["Volkswagen Jetta"]),
  carDef("volkswagen", "vw-passat", "Passat / Tiguan / Touareg", /\bpassat\b|\btiguan\b|\btouareg\b/i, null, 5, 1968, ["Volkswagen Passat", "Volkswagen Tiguan"]),

  // Honda Cars
  carDef("honda", "honda-city", "City", /\bcity\b/i, /\bhonda\b/i, 1, 1498, ["Honda City"]),
  carDef("honda", "honda-amaze", "Amaze", /\bamaze\b/i, /\bhonda\b/i, 2, 1199, ["Honda Amaze"]),
  carDef("honda", "honda-civic", "Civic / Accord", /\bcivic\b|\baccord\b/i, /\bhonda\b/i, 3, 1799, ["Honda Civic", "Honda Accord"]),
  carDef("honda", "honda-jazz", "Jazz / Brio / WR-V", /\bjazz\b|\bbrio\b|\bwr-?v\b|\bmobilio\b|\bbr-?v\b/i, /\bhonda\b/i, 4, 1199, ["Honda Jazz", "Honda Brio", "Honda WR-V"]),
  carDef("honda", "honda-crv", "CR-V", /\bcr-?v\b/i, /\bhonda\b/i, 5, 1997, ["Honda CR-V"]),

  // Toyota
  carDef("toyota", "toyota-innova", "Innova / Crysta", /\binnova\b/i, null, 1, 2494, ["Toyota Innova", "Innova Crysta"]),
  carDef("toyota", "toyota-fortuner", "Fortuner", /\bfortuner\b/i, null, 2, 2755, ["Toyota Fortuner"]),
  carDef("toyota", "toyota-etios", "Etios / Etios Liva", /\betios\b/i, null, 3, 1364, ["Toyota Etios", "Etios Liva"]),
  carDef("toyota", "toyota-corolla", "Corolla / Corolla Altis", /\bcorolla\b/i, null, 4, 1798, ["Toyota Corolla", "Toyota Corolla Altis"]),
  carDef("toyota", "toyota-qualis", "Qualis / Camry / Glanza / Prado", /\bqualis\b|\bcamry\b|\bglanza\b|\blandcruiser\b/i, /\btoyota\b/i, 5, 2446, ["Toyota Qualis", "Toyota Camry", "Toyota Glanza"]),

  // Chevrolet
  carDef("chevrolet", "chevrolet-tavera", "Tavera", /\btavera\b/i, null, 1, 2499, ["Chevrolet Tavera"]),
  carDef("chevrolet", "chevrolet-beat", "Beat", /\bbeat\b/i, /\bchevrolet\b/i, 2, 1199, ["Chevrolet Beat"]),
  carDef("chevrolet", "chevrolet-spark", "Spark", /\bspark\b/i, /\bchevrolet\b/i, 3, 995, ["Chevrolet Spark"]),
  carDef("chevrolet", "chevrolet-aveo", "Aveo / U-VA", /\baveo\b/i, null, 4, 1150, ["Chevrolet Aveo", "Aveo U-VA"]),
  carDef("chevrolet", "chevrolet-optra", "Optra / Cruze / Sail", /\boptra\b|\bcruze\b|\bsail\b/i, /\bchevrolet\b/i, 5, 1991, ["Chevrolet Optra", "Chevrolet Cruze", "Chevrolet Sail"]),
  carDef("chevrolet", "chevrolet-enjoy", "Enjoy", /\benjoy\b/i, /\bchevrolet\b/i, 6, 1248, ["Chevrolet Enjoy"]),

  // Skoda
  carDef("skoda", "skoda-octavia", "Octavia", /\boctavia\b/i, null, 1, 1798, ["Skoda Octavia"]),
  carDef("skoda", "skoda-laura", "Laura", /\blaura\b/i, /\bskoda\b/i, 2, 1968, ["Skoda Laura"]),
  carDef("skoda", "skoda-fabia", "Fabia", /\bfabia\b/i, null, 3, 1198, ["Skoda Fabia"]),
  carDef("skoda", "skoda-rapid", "Rapid", /\brapid\b/i, /\bskoda\b/i, 4, 1598, ["Skoda Rapid"]),
  carDef("skoda", "skoda-superb", "Superb / Yeti / Karoq", /\bsuperb\b|\byeti\b|\bkaroq\b/i, /\bskoda\b/i, 5, 1798, ["Skoda Superb", "Skoda Karoq"]),

  // Renault & Nissan & Datsun
  carDef("renault", "renault-duster", "Duster", /\bduster\b/i, null, 1, 1461, ["Renault Duster"]),
  carDef("renault", "renault-kwid", "Kwid", /\bkwid\b/i, null, 2, 999, ["Renault Kwid"]),
  carDef("renault", "renault-pulse-scala", "Pulse / Scala / Fluence / Lodgy", /\bpulse\b|\bscala\b|\bfluence\b|\blodgy\b/i, /\brenault\b/i, 3, 1461, ["Renault Pulse", "Renault Scala", "Renault Lodgy"]),
  carDef("nissan", "nissan-micra", "Micra", /\bmicra\b/i, null, 1, 1198, ["Nissan Micra"]),
  carDef("nissan", "nissan-terrano", "Terrano", /\bterrano\b/i, null, 2, 1461, ["Nissan Terrano"]),
  carDef("nissan", "nissan-sunny", "Sunny / Evalia / X-Trail / Teana", /\bsunny\b|\bevalia\b|\bx-?trail\b|\bteana\b/i, /\bnissan\b/i, 3, 1461, ["Nissan Sunny", "Nissan Evalia", "Nissan X-Trail"]),
  carDef("datsun", "datsun-go", "Go / Go+ / Redi-Go", /\bredi-?go\b|\bdatsun\s+go\b/i, /\bdatsun\b/i, 1, 799, ["Datsun Redi-Go", "Datsun Go"]),

  // Fiat / Mitsubishi / Luxury / Others
  carDef("fiat", "fiat-linea-punto", "Linea / Punto / Palio / Avventura", /\blinea\b|\bpunto\b|\bpalio\b|\bsiena\b|\bavventura\b/i, /\bfiat\b/i, 1, 1248, ["Fiat Linea", "Fiat Punto", "Fiat Palio"]),
  carDef("mitsubishi", "mitsubishi-lancer", "Lancer / Pajero / Montero", /\blancer\b|\bpajero\b|\bmontero\b/i, null, 1, 1999, ["Mitsubishi Lancer", "Mitsubishi Pajero"]),
  carDef("bmw", "bmw-3-5-7-series", "3 / 5 / 7 Series", /\b[357]-?series\b/i, /\bbmw\b/i, 1, 1995, ["BMW 3-Series", "BMW 5-Series", "BMW 7-Series"]),
  carDef("bmw", "bmw-x-series", "X1 / X3 / X5 / X6", /\bx[1356]\b/i, /\bbmw\b/i, 2, 1995, ["BMW X1", "BMW X3", "BMW X5"]),
  carDef("audi", "audi-a-series", "A3 / A4 / A6 / A8", /\ba[3468]\b/i, /\baudi\b/i, 1, 1984, ["Audi A4", "Audi A6", "Audi A3"]),
  carDef("audi", "audi-q-series", "Q3 / Q5 / Q7", /\bq[357]\b/i, /\baudi\b/i, 2, 1968, ["Audi Q3", "Audi Q5", "Audi Q7"]),
  carDef("mercedes-benz", "mercedes-classes", "C / E / S / M / GL Class", /\b[cesmgl]-?class\b|\bglc\b|\bgle\b/i, /\bmercedes\b/i, 1, 2143, ["Mercedes-Benz C-Class", "Mercedes-Benz E-Class"]),
  carDef("kia", "kia-seltos-sonet", "Seltos / Sonet / Carens", /\bseltos\b|\bsonet\b|\bcarens\b/i, /\bkia\b/i, 1, 1497, ["Kia Seltos", "Kia Sonet"]),
  carDef("mg", "mg-hector", "Hector / Astor", /\bhector\b|\bastor\b/i, /\bmorris\b|\bmg\b/i, 1, 1451, ["MG Hector", "Morris Garages Hector"]),
  carDef("jeep", "jeep-compass", "Compass", /\bcompass\b/i, /\bjeep\b/i, 1, 1956, ["Jeep Compass"]),
  carDef("volvo", "volvo-s60-xc60", "S60 / XC60 / XC90", /\bs60\b|\bxc60\b|\bxc90\b/i, /\bvolvo\b/i, 1, 1969, ["Volvo S60", "Volvo XC60"]),
  carDef("jaguar", "jaguar-xf-xj", "XF / XJ", /\bxf\b|\bxj\b/i, /\bjaguar\b/i, 1, 1999, ["Jaguar XF"]),
  carDef("land-rover", "land-rover-freelander", "Freelander / Discovery", /\bfreelander\b|\bdiscovery\b/i, /\bland\s*rover\b/i, 1, 2179, ["Land Rover Freelander"]),
  carDef("isuzu", "isuzu-d-max", "D-Max", /\bd-?max\b/i, null, 1, 2499, ["Isuzu D-Max"]),
  carDef("opel", "opel-corsa-astra", "Corsa / Astra", /\bcorsa\b|\bastra\b/i, /\bopel\b/i, 1, 1389, ["Opel Corsa", "Opel Astra"]),
];

const COMMERCIAL_VEHICLES = [
  // Tata Trucks & LCVs
  { slug: "tata-lpt", name: "Tata LPT", brand: "tata", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 5883, sortOrder: 1, aliases: ["Tata LPT"], rx: /\btata\s*lpt\b|\blpt\s*\d+/i },
  { slug: "tata-signa", name: "Tata Signa", brand: "tata", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 5635, sortOrder: 2, aliases: ["Tata Signa"], rx: /\bsigna\b/i },
  { slug: "tata-prima", name: "Tata Prima", brand: "tata", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 6700, sortOrder: 3, aliases: ["Tata Prima"], rx: /\bprima\b/i },
  { slug: "tata-ace", name: "Tata Ace / Magic / Intra", brand: "tata", category: "SMALL_COMMERCIAL", powertrain: "DIESEL", engineCc: 702, sortOrder: 4, aliases: ["Tata Ace", "Tata Magic", "Tata Intra", "Super Ace"], rx: /\btata\s*(?:ace|magic|intra)\b|\bsuper\s*ace\b/i },
  { slug: "tata-407-709", name: "Tata 407 / 709 / Ultra", brand: "tata", category: "LIGHT_TRUCK", powertrain: "DIESEL", engineCc: 2956, sortOrder: 5, aliases: ["Tata 407", "Tata 709", "Tata Ultra"], rx: /\btata\s*(?:407|709|ultra)\b/i },
  { slug: "tata-1109-1512", name: "Tata 1109 / 1210 / 1312 / 1512 / 2416", brand: "tata", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 3783, sortOrder: 6, aliases: ["Tata 1109", "Tata 1210", "Tata 1312", "Tata 1512", "Tata 2416"], rx: /\btata\s*(?:1109|1210|1312|1512|2416)\b/i },

  // Ashok Leyland
  { slug: "ashok-leyland-2516", name: "Ashok Leyland 2516", brand: "ashok-leyland", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 5759, sortOrder: 1, aliases: ["Ashok Leyland 2516", "ashok-leyland-2516"], rx: /\b2516\b/i },
  { slug: "ashok-leyland-ecomet", name: "Ecomet / Boss", brand: "ashok-leyland", category: "LIGHT_TRUCK", powertrain: "DIESEL", engineCc: 3839, sortOrder: 2, aliases: ["Ashok Leyland Ecomet", "Ashok Leyland Boss"], rx: /\becomet\b|\bashok\s+leyland\s+boss\b/i },
  { slug: "ashok-leyland-utruck", name: "U-Truck / Captain / Stallion", brand: "ashok-leyland", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 5660, sortOrder: 3, aliases: ["Ashok Leyland U-Truck", "Ashok Leyland Captain", "Ashok Leyland Stallion"], rx: /\bu-?truck\b|\bcaptain\b|\bstallion\b/i },

  // Eicher
  { slug: "eicher-pro", name: "Eicher Pro Series / 1110", brand: "eicher", category: "LIGHT_TRUCK", powertrain: "DIESEL", engineCc: 3770, sortOrder: 1, aliases: ["Eicher Pro Series", "Eicher 1110"], rx: /\beicher\b/i },

  // Mahindra Commercial
  { slug: "mahindra-bolero-pikup", name: "Bolero Pik-Up / MaXX", brand: "mahindra", category: "SMALL_COMMERCIAL", powertrain: "DIESEL", engineCc: 2523, sortOrder: 2, aliases: ["Mahindra Bolero Pik-Up", "Mahindra Bolero MaXX Pik-Up", "Bolero Pickup"], rx: /\bbolero\s*(?:maxx\s*)?(?:pik-?up|pick-?up|pickup)\b/i },
  { slug: "mahindra-blazo-furio", name: "Blazo / Furio", brand: "mahindra", category: "HEAVY_TRUCK", powertrain: "DIESEL", engineCc: 7200, sortOrder: 3, aliases: ["Mahindra Blazo", "Mahindra Furio"], rx: /\bblazo\b|\bfurio\b/i },
];

const EV_VEHICLES = [
  { slug: "tata-nexon-ev", name: "Nexon EV", brand: "tata", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 1, aliases: [...FOUR_WHEELER_TAGS, "Tata Nexon EV", "Nexon EV Electric"], rx: /\bnexon\s*ev\b/i },
  { slug: "tata-tiago-ev", name: "Tiago EV", brand: "tata", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 2, aliases: [...FOUR_WHEELER_TAGS, "Tata Tiago EV", "Tiago EV Electric"], rx: /\btiago\s*ev\b/i },
  { slug: "tata-tigor-ev", name: "Tigor EV", brand: "tata", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 3, aliases: [...FOUR_WHEELER_TAGS, "Tata Tigor EV", "Tigor EV Electric"], rx: /\btigor\s*ev\b/i },
  { slug: "tata-punch-ev", name: "Punch EV", brand: "tata", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 4, aliases: [...FOUR_WHEELER_TAGS, "Tata Punch EV", "Punch EV Electric"], rx: /\bpunch\s*ev\b/i },
  { slug: "mahindra-everito", name: "eVerito", brand: "mahindra", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 5, aliases: [...FOUR_WHEELER_TAGS, "Mahindra eVerito", "eVerito", "eVertio"], rx: /\bever[it][ti]o\b/i },
  { slug: "audi-q8-etron", name: "Q8 E-Tron", brand: "audi", category: "SMALL_COMMERCIAL", powertrain: "ELECTRIC", engineCc: null, sortOrder: 6, aliases: [...FOUR_WHEELER_TAGS, "Audi Q8 E-Tron", "Q8 E-Tron"], rx: /\be-?tron\b/i },
];

const EXTRA_PART_SECTIONS = [
  { name: "Cooling", slug: "cooling", icon: "thermometer", sortOrder: 11 },
  { name: "Filters", slug: "filters", icon: "filter", sortOrder: 12 },
  { name: "Steering", slug: "steering", icon: "steering", sortOrder: 13 },
];

const CATEGORY_ORDER = [
  // Two-Wheeler categories
  "engine-parts",
  "body-parts",
  "electrical-parts",
  "suspension-parts",
  "cables",
  "head-light-visor",
  "transmission-parts",
  "brake-parts",
  "mudguard",
  "clutch-plates",
  "ball-racer",
  "indicators",
  "brake-shoes",
  "bearings",
  "halogen-bulbs",
  "horns",
  // Four-Wheeler categories
  "car-engine-parts",
  "car-body-parts",
  "car-brake-parts",
  "car-suspension-parts",
  "car-steering-parts",
  "car-transmission-parts",
  "car-electrical-parts",
  "car-cooling-system",
  "car-lighting",
  "car-filters",
  "car-spare-parts",
  "car-exterior-accessories",
  "car-interior-accessories",
  // Commercial Truck categories
  "truck-engine-parts",
  "truck-suspension-steering",
  "truck-brake-parts",
  "truck-air-system",
  "truck-clutch-transmission",
  "truck-electrical-parts",
  "truck-filters",
  "truck-bearings",
  "truck-fasteners-hardware",
  "truck-body-cabin",
  "truck-lubricants",
  "truck-spare-parts",
];

function extractFitsClause(description) {
  if (!description) return "";
  const m = description.match(/Fits:\s*([^\n]+)/i);
  return m ? m[1] : "";
}

function inferSectionSlug(categorySlug, productName) {
  const n = productName.toLowerCase();

  // Cross-segment keyword cues first
  if (/(radiator|water\s*pump|thermostat|coolant|intercooler|condenser|cooling\s*fan)/i.test(n)) return "cooling";
  if (/(\boil\s*filter|\bair\s*filter|\bfuel\s*filter|\bcabin\s*filter|\bfilter\s*(?:assy|kit|element))/i.test(n)) return "filters";
  if (/(steering|tie\s*rod|rack\s*end|power\s*steering)/i.test(n)) return "steering";
  if (/(fuel\s*pump|carburetor|injector|petrol\s*cock|throttle\s*body)/i.test(n)) return "fuel-system";
  if (/(silencer|muffler|exhaust|egr\s*valve|catalytic)/i.test(n)) return "exhaust";
  if (/(head\s*light\s*(?:set|assy|bowl)?|tail\s*light|fog\s*lamp|indicator|blinker|bulb|halogen|led\s*headlight)/i.test(n) && !/visor/i.test(n)) return "lighting";
  if (/(wheel\s*rim|alloy\s*wheel|tyre|hub|wheel\s*bearing|\bbearing\b)/i.test(n)) return "wheels-tyres";
  if (/(cable|clutch\s*lever|brake\s*lever|handle\s*bar|yoke|throttle\s*grip)/i.test(n)) return "controls-cables";
  if (/(brake|caliper|disc\s*rotor|disc\s*plate|master\s*cylinder|wheel\s*cylinder|air\s*chamber)/i.test(n)) return "braking";
  if (/(bumper|grille|fender|bonnet|door|mirror|visor|mudguard|sticker|decal|side\s*panel|seat|wiper|washer)/i.test(n)) return "body-fairing";
  if (/(fork|shocker|shock\s*absorber|strut|coil\s*spring|control\s*arm|lower\s*arm|ball\s*joint|balljoint|stabilizer|leaf\s*spring|ball\s*racer|cone\s*set|suspension)/i.test(n)) return "suspension";
  if (/(clutch|flywheel|chain\s*sprocket|gear|propeller\s*shaft|u-?joint|axle|cv\s*joint|drive\s*belt|roller\s*weight|pulley)/i.test(n)) return "transmission";
  if (/(horn|wiring|harness|alternator|starter|sensor|ignition|lock\s*set|speedometer|odometer|switch|coil|stator|rectifier|rr\s*unit|cdi|flasher|relay|ecu)/i.test(n)) return "electrical";

  // Category fallback
  switch (categorySlug) {
    case "car-cooling-system": return "cooling";
    case "car-filters":
    case "truck-filters": return "filters";
    case "car-steering-parts": return "steering";
    case "engine-parts":
    case "car-engine-parts":
    case "truck-engine-parts": return "engine";
    case "brake-parts":
    case "brake-shoes":
    case "car-brake-parts":
    case "truck-brake-parts":
    case "truck-air-system": return "braking";
    case "suspension-parts":
    case "ball-racer":
    case "car-suspension-parts":
    case "truck-suspension-steering": return "suspension";
    case "transmission-parts":
    case "clutch-plates":
    case "car-transmission-parts":
    case "truck-clutch-transmission": return "transmission";
    case "electrical-parts":
    case "horns":
    case "car-electrical-parts":
    case "truck-electrical-parts": return "electrical";
    case "indicators":
    case "halogen-bulbs":
    case "car-lighting": return "lighting";
    case "cables": return "controls-cables";
    case "bearings":
    case "truck-bearings": return "wheels-tyres";
    case "head-light-visor":
    case "mudguard":
    case "body-parts":
    case "car-body-parts":
    case "car-exterior-accessories":
    case "car-interior-accessories":
    case "truck-body-cabin": return "body-fairing";
    default:
      return "engine";
  }
}

async function main() {
  console.log(`Mode: ${DRY_RUN ? "DRY RUN (no database writes)" : "LIVE SYNC"}`);

  const allVehicleDefs = [
    ...TWO_WHEELER_VEHICLES.map((v) => ({ ...v, segment: "two-wheeler", rxFn: (text) => v.rx.test(text) })),
    ...FOUR_WHEELER_VEHICLES.map((v) => ({ ...v, segment: "four-wheeler", rxFn: v.rx })),
    ...COMMERCIAL_VEHICLES.map((v) => ({ ...v, segment: "commercial", rxFn: (text) => v.rx.test(text) })),
    ...EV_VEHICLES.map((v) => ({ ...v, segment: "e-vehicle", rxFn: (text) => v.rx.test(text) })),
  ];

  // Ensure brands & vehicles exist (or collect lookup in dry-run)
  const brandBySlug = new Map();
  for (const m of MANUFACTURERS) {
    if (DRY_RUN) {
      const existing = await prisma.vehicleManufacturer.findUnique({ where: { slug: m.slug } });
      brandBySlug.set(m.slug, existing ?? { id: `dry_${m.slug}`, ...m });
    } else {
      const row = await prisma.vehicleManufacturer.upsert({
        where: { slug: m.slug },
        update: { sortOrder: m.sortOrder, isActive: true },
        create: { name: m.name, slug: m.slug, sortOrder: m.sortOrder, isActive: true },
      });
      brandBySlug.set(m.slug, row);
    }
  }

  const vehicleBySlug = new Map();
  let createdVehicles = 0;
  let updatedVehicles = 0;
  for (const v of allVehicleDefs) {
    const mfr = brandBySlug.get(v.brand);
    if (!mfr) throw new Error(`Missing brand ${v.brand}`);
    const existing = await prisma.vehicle.findUnique({ where: { slug: v.slug } });
    if (DRY_RUN) {
      if (existing) updatedVehicles++;
      else createdVehicles++;
      vehicleBySlug.set(v.slug, existing ?? { id: `dry_veh_${v.slug}`, ...v });
      continue;
    }

    if (existing) {
      const mergedAliases = Array.from(new Set([...(existing.searchAliases || []), ...v.aliases]));
      const updated = await prisma.vehicle.update({
        where: { id: existing.id },
        data: {
          searchAliases: mergedAliases,
          category: v.category,
          powertrain: v.powertrain,
          manufacturerId: mfr.id,
          isActive: true,
        },
      });
      vehicleBySlug.set(v.slug, updated);
      updatedVehicles++;
    } else {
      const created = await prisma.vehicle.create({
        data: {
          slug: v.slug,
          name: v.name,
          category: v.category,
          powertrain: v.powertrain,
          manufacturerId: mfr.id,
          engineCc: v.engineCc,
          sortOrder: v.sortOrder,
          searchAliases: v.aliases,
          isActive: true,
        },
      });
      vehicleBySlug.set(v.slug, created);
      createdVehicles++;
    }
  }

  // Sections
  for (const sec of EXTRA_PART_SECTIONS) {
    if (!DRY_RUN) {
      await prisma.vehiclePartSection.upsert({
        where: { slug: sec.slug },
        update: { name: sec.name, sortOrder: sec.sortOrder, isActive: true },
        create: { name: sec.name, slug: sec.slug, icon: sec.icon, sortOrder: sec.sortOrder, isActive: true },
      });
    }
  }

  if (!DRY_RUN) {
    const allCats = await prisma.category.findMany();
    for (const c of allCats) {
      const idx = CATEGORY_ORDER.indexOf(c.slug);
      const nextOrder = idx >= 0 ? idx + 1 : Math.max(100, c.sortOrder || 100);
      if (c.sortOrder !== nextOrder) {
        await prisma.category.update({ where: { id: c.id }, data: { sortOrder: nextOrder } });
      }
    }
  }

  const sections = await prisma.vehiclePartSection.findMany();
  const sectionBySlug = new Map(sections.map((s) => [s.slug, s.id]));

  const [products, existingCompat] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        brand: true,
        compatibility: true,
        description: true,
        category: { select: { slug: true } },
      },
    }),
    prisma.productCompatibility.findMany({
      select: { id: true, productId: true, vehicleId: true, sectionId: true },
    }),
  ]);

  const existingPairs = new Set();
  const rowsNeedingSection = [];
  for (const row of existingCompat) {
    if (row.vehicleId) existingPairs.add(`${row.productId}:${row.vehicleId}`);
    if (!row.sectionId) rowsNeedingSection.push(row);
  }

  const prodById = new Map(products.map((p) => [p.id, p]));
  if (!DRY_RUN) {
    for (const row of rowsNeedingSection) {
      const prod = prodById.get(row.productId);
      if (!prod) continue;
      const secId = sectionBySlug.get(inferSectionSlug(prod.category.slug, prod.name));
      if (secId) {
        await prisma.productCompatibility.update({ where: { id: row.id }, data: { sectionId: secId } });
      }
    }
  }

  const twoDefs = allVehicleDefs.filter((v) => v.segment === "two-wheeler");
  const carDefs = allVehicleDefs.filter((v) => v.segment === "four-wheeler");
  const commDefs = allVehicleDefs.filter((v) => v.segment === "commercial");
  const evDefs = allVehicleDefs.filter((v) => v.segment === "e-vehicle");

  const toCreate = [];
  const compatBackfills = [];
  const segmentMatchedProducts = {
    "two-wheeler": new Set(),
    "four-wheeler": new Set(),
    commercial: new Set(),
    "e-vehicle": new Set(),
  };

  for (const prod of products) {
    const catSlug = prod.category.slug;
    const fitsText = extractFitsClause(prod.description);
    const fullText = `${prod.name} ${(prod.compatibility || []).join(" ")} ${fitsText}`;
    const secSlug = inferSectionSlug(catSlug, prod.name);
    const sectionId = sectionBySlug.get(secSlug) ?? null;

    const isCarCat = catSlug.startsWith("car-");
    const isTruckCat = catSlug.startsWith("truck-");

    // Pick candidate vehicle definitions strictly by product segment domain so brands don't cross-leak
    let candidateGroups = [];
    if (isTruckCat) {
      candidateGroups = [...commDefs];
    } else if (isCarCat) {
      candidateGroups = [...carDefs, ...evDefs];
      if (/\bbolero\s*(?:maxx\s*)?(?:pik-?up|pick-?up|pickup)\b/i.test(fullText)) {
        candidateGroups.push(...commDefs.filter((d) => d.slug === "mahindra-bolero-pikup"));
      }
    } else {
      candidateGroups = [...twoDefs];
    }

    const matched = [];
    for (const def of candidateGroups) {
      if (def.rxFn(fullText)) {
        const veh = vehicleBySlug.get(def.slug);
        if (veh) matched.push({ def, veh });
      }
    }

    if (matched.length > 0) {
      for (const { def, veh } of matched) {
        segmentMatchedProducts[def.segment].add(prod.id);
        const key = `${prod.id}:${veh.id}`;
        if (!existingPairs.has(key)) {
          existingPairs.add(key);
          toCreate.push({
            productId: prod.id,
            vehicleId: veh.id,
            sectionId,
            confidence: "LIKELY",
            source: "IMPORTED",
            isActive: true,
          });
        }
      }

      if (!prod.compatibility || prod.compatibility.length === 0) {
        compatBackfills.push({
          id: prod.id,
          compatibility: Array.from(new Set(matched.map((m) => m.veh.name))),
        });
      }
    }
  }

  if (!DRY_RUN) {
    const CHUNK = 500;
    for (let i = 0; i < toCreate.length; i += CHUNK) {
      await prisma.productCompatibility.createMany({ data: toCreate.slice(i, i + CHUNK) });
    }
    for (const upd of compatBackfills) {
      await prisma.product.update({ where: { id: upd.id }, data: { compatibility: upd.compatibility } });
    }
  }

  // Final segment report
  const segmentSummary = {};
  for (const seg of ["two-wheeler", "four-wheeler", "commercial", "e-vehicle"]) {
    const defs = allVehicleDefs.filter((v) => v.segment === seg);
    const brandsInSeg = new Set(defs.map((d) => d.brand));
    segmentSummary[seg] = {
      brandsDefined: brandsInSeg.size,
      modelsDefined: defs.length,
      matchedActiveProducts: segmentMatchedProducts[seg].size,
    };
  }

  console.log(JSON.stringify({
    dryRun: DRY_RUN,
    totalActiveProductsScanned: products.length,
    vehiclesCreated: createdVehicles,
    vehiclesUpdated: updatedVehicles,
    newCompatLinksToInsert: toCreate.length,
    emptyCompatArraysBackfilled: compatBackfills.length,
    segmentSummary,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
