/* =====================================================================
   Celestial Big Three — astro-core.js
   Shared astronomy engine and chart data, used by BOTH script.js (the
   interactive app) and tools.js (the standalone calculator pages:
   sun / moon / rising / birth-chart / aspects / synastry / celebrity).

   Contents: zodiac & planet constants, the astronomy engine (Julian day,
   solar & lunar series, planets, ascendant, houses, aspects), timezone
   and city lookup with geocoding, the celebrity database with rarity
   frequencies, and the synastry scoring model.

   This file is pure math and data — no DOM access — so it can load on
   any page. It must be included BEFORE script.js or tools.js.
   ===================================================================== */
"use strict";

/* ===================================================================
   1. CONSTANTS, ZODIAC DATA & ASTRONOMY ENGINE
   =================================================================== */
/* ===================================================================
   1. CONSTANTS & ZODIAC DATA
   =================================================================== */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const norm360 = (d) => ((d % 360) + 360) % 360;
const toRad = (d) => d * DEG;
const toDeg = (r) => r * RAD;

const SIGNS = [
  { name:"Aries", symbol:"♈", element:"Fire", modality:"Cardinal", color:"#FF6257", keywords:["bold","independent","energetic"], ruler:"Mars",
    desc:"Aries is the first spark of the zodiac — direct, courageous and impatient with anything slow. It moves first and thinks later.",
    strengths:["Initiative","Courage","Honesty","Drive"], challenges:["Impulsiveness","Short temper","Impatience"],
    emotional:"Emotions arrive fast and loud, then clear just as quickly. Aries needs a physical outlet and hates being made to wait.",
    social:"Leads conversations, makes the first move, and prefers straight talk to subtlety.",
    sun:"Your core identity is wired for action. You define yourself by what you start, not what you inherit.",
    moon:"You process feelings through movement. Sitting still with an emotion is harder for you than acting on it.",
    rising:"You come across as confident and forward-moving. People read you as a starter before they know anything else." },
  { name:"Taurus", symbol:"♉", element:"Earth", modality:"Fixed", color:"#7FCB8A", keywords:["grounded","loyal","steady"], ruler:"Venus",
    desc:"Taurus builds slowly and keeps what it builds. It is ruled by Venus and values comfort, beauty and anything that lasts.",
    strengths:["Reliability","Patience","Sensory taste","Persistence"], challenges:["Stubbornness","Resistance to change","Over-attachment"],
    emotional:"Feelings settle slowly but run deep. Taurus needs calm, predictability and physical comfort to feel safe.",
    social:"Warm, unhurried and quietly loyal. Prefers a few close people to a large crowd.",
    sun:"Your core identity is rooted in stability and worth. You want to build something real, not chase novelty.",
    moon:"You are emotionally steadied by routine, touch and familiar places.",
    rising:"You appear calm, approachable and unhurried — someone who seems to have it handled." },
  { name:"Gemini", symbol:"♊", element:"Air", modality:"Mutable", color:"#FFD166", keywords:["curious","social","adaptable"], ruler:"Mercury",
    desc:"Gemini is the zodiac's communicator — quick, playful and endlessly interested in everything.",
    strengths:["Curiosity","Wit","Adaptability","Communication"], challenges:["Scattered focus","Inconsistency","Restlessness"],
    emotional:"Feelings get talked through, not sat with. Gemini needs mental stimulation to stay emotionally present.",
    social:"Easy to talk to, quick to laugh, and genuinely interested in other people's stories.",
    sun:"Your core identity is built on curiosity and exchange. You become yourself through conversation and learning.",
    moon:"You need to name what you feel before you can feel it. Words are your emotional processing tool.",
    rising:"You come across as lively, chatty and quick — someone who puts people at ease immediately." },
  { name:"Cancer", symbol:"♋", element:"Water", modality:"Cardinal", color:"#8ED1FC", keywords:["sensitive","protective","intuitive"], ruler:"Moon",
    desc:"Cancer leads with feeling. Ruled by the Moon, it is deeply attuned to atmosphere, memory and the safety of the people it loves.",
    strengths:["Empathy","Loyalty","Intuition","Nurturing"], challenges:["Over-sensitivity","Moodiness","Holding grudges"],
    emotional:"Feeling is the primary language. Cancer remembers how something felt long after the details fade.",
    social:"Protective and hospitable. Makes people feel at home, but takes a long time to fully trust.",
    sun:"Your core identity is shaped by family, memory and emotional truth. You lead by caring.",
    moon:"The Moon rules your sign, so emotions run strong and cyclical. You need a safe home base to function well.",
    rising:"You appear gentle, receptive and slightly guarded — warm once someone earns it." },
  { name:"Leo", symbol:"♌", element:"Fire", modality:"Fixed", color:"#FFB347", keywords:["expressive","warm","confident"], ruler:"Sun",
    desc:"Leo is the sign of the Sun — generous, dramatic, creative and unapologetically visible.",
    strengths:["Charisma","Generosity","Creativity","Loyalty"], challenges:["Pride","Need for validation","Drama"],
    emotional:"Feels deeply and openly. Leo needs to be seen and appreciated.",
    social:"Magnetic and warm. Naturally becomes the centre of a room, usually without trying.",
    sun:"Your core identity is creative and expressive. You are here to be seen and to give generously.",
    moon:"You need recognition and warmth to feel emotionally secure.",
    rising:"You come across as confident, radiant and a bit theatrical." },
  { name:"Virgo", symbol:"♍", element:"Earth", modality:"Mutable", color:"#9ACD8A", keywords:["analytical","practical","observant"], ruler:"Mercury",
    desc:"Virgo refines. It notices what is out of place and quietly fixes it.",
    strengths:["Attention to detail","Reliability","Service","Clear thinking"], challenges:["Over-criticism","Perfectionism","Worry"],
    emotional:"Feelings are analysed rather than expressed. Virgo calms down by making things orderly.",
    social:"Helpful and understated. Shows care through practical acts rather than grand gestures.",
    sun:"Your core identity is built on craftsmanship and service.",
    moon:"You feel safest when things are in order. Being useful is how you regulate emotion.",
    rising:"You appear composed, precise and slightly reserved." },
  { name:"Libra", symbol:"♎", element:"Air", modality:"Cardinal", color:"#F6A6D8", keywords:["balanced","diplomatic","social"], ruler:"Venus",
    desc:"Libra is the sign of the scales — relational, aesthetic and endlessly attuned to fairness.",
    strengths:["Diplomacy","Fairness","Charm","Aesthetic sense"], challenges:["Indecision","People-pleasing","Conflict avoidance"],
    emotional:"Feelings are filtered through relationships. Libra needs a calm, balanced environment.",
    social:"Charming, considerate and skilled at putting people at ease.",
    sun:"Your core identity is relational. You understand yourself best through your connections.",
    moon:"You need harmony and companionship to feel emotionally safe.",
    rising:"You come across as graceful, friendly and balanced." },
  { name:"Scorpio", symbol:"♏", element:"Water", modality:"Fixed", color:"#C56CF0", keywords:["intense","private","determined"], ruler:"Mars / Pluto",
    desc:"Scorpio goes all the way down. Drawn to truth, depth and whatever lies beneath the surface.",
    strengths:["Depth","Loyalty","Resilience","Insight"], challenges:["Secretiveness","Jealousy","Grudge-holding"],
    emotional:"Feels everything at full volume but reveals very little.",
    social:"Reserved but magnetic. Reads people quickly and prefers a few deep bonds.",
    sun:"Your core identity is built on depth and transformation.",
    moon:"Your emotional world is intense and private.",
    rising:"You come across as composed and slightly mysterious." },
  { name:"Sagittarius", symbol:"♐", element:"Fire", modality:"Mutable", color:"#8B7CFF", keywords:["adventurous","optimistic","free"], ruler:"Jupiter",
    desc:"Sagittarius is the seeker — restless, philosophical and allergic to being fenced in.",
    strengths:["Optimism","Honesty","Vision","Adventurousness"], challenges:["Bluntness","Restlessness","Over-promising"],
    emotional:"Feelings are processed through movement and perspective.",
    social:"Open, funny and direct. Makes friends easily and hates small talk.",
    sun:"Your core identity is built on freedom and meaning.",
    moon:"You need emotional space and optimism.",
    rising:"You come across as upbeat, candid and a little larger than life." },
  { name:"Capricorn", symbol:"♑", element:"Earth", modality:"Cardinal", color:"#9CA3AF", keywords:["ambitious","disciplined","responsible"], ruler:"Saturn",
    desc:"Capricorn climbs. Patient, strategic and willing to do the slow work that others avoid.",
    strengths:["Discipline","Responsibility","Strategy","Endurance"], challenges:["Over-seriousness","Emotional reserve","Workaholism"],
    emotional:"Feelings are kept under wraps and handled privately.",
    social:"Reserved and professional at first. Deeply loyal once you are inside the circle.",
    sun:"Your core identity is built on achievement and integrity.",
    moon:"You need structure and control to feel safe.",
    rising:"You come across as capable, serious and composed." },
  { name:"Aquarius", symbol:"♒", element:"Air", modality:"Fixed", color:"#5DD6FF", keywords:["original","independent","visionary"], ruler:"Saturn / Uranus",
    desc:"Aquarius thinks ahead of its time. Humanitarian, unconventional and allergic to arbitrary rules.",
    strengths:["Originality","Objectivity","Inventiveness","Independence"], challenges:["Detachment","Contrariness","Emotional distance"],
    emotional:"Feelings are observed more than felt.",
    social:"Friendly with everyone, close to few.",
    sun:"Your core identity is built on individuality and progress.",
    moon:"You need freedom and mental space to feel emotionally safe.",
    rising:"You come across as distinctive, friendly and slightly unconventional." },
  { name:"Pisces", symbol:"♓", element:"Water", modality:"Mutable", color:"#9B8AFB", keywords:["empathetic","imaginative","dreamy"], ruler:"Jupiter / Neptune",
    desc:"Pisces dissolves boundaries. Compassionate, artistic and permeable to the moods of everything around it.",
    strengths:["Compassion","Imagination","Intuition","Artistic sensitivity"], challenges:["Escapism","Over-absorption","Boundary issues"],
    emotional:"Feelings merge with everyone else's.",
    social:"Gentle, accepting and easy to be around.",
    sun:"Your core identity is built on empathy and imagination.",
    moon:"You need beauty, solitude and creative outlet to process emotion.",
    rising:"You come across as soft, dreamy and receptive." }
];
const SIGN_BY_NAME = Object.fromEntries(SIGNS.map((s) => [s.name, s]));
const ELEMENTS = ["Fire","Earth","Air","Water"];
const MODALITIES = ["Cardinal","Fixed","Mutable"];

const PLANETS = [
  { key:"sun",     name:"Sun",     glyph:"☉", color:"#F5C76B", isPoint:false, isMain:true, always:true },
  { key:"moon",    name:"Moon",    glyph:"☽", color:"#8ED1FC", isPoint:false, isMain:true, always:true },
  { key:"mercury", name:"Mercury", glyph:"☿", color:"#FFD166", isPoint:false, isMain:true, always:true },
  { key:"venus",   name:"Venus",   glyph:"♀", color:"#F6A6D8", isPoint:false, isMain:true, always:true },
  { key:"mars",    name:"Mars",    glyph:"♂", color:"#FF6257", isPoint:false, isMain:true, always:true },
  { key:"jupiter", name:"Jupiter", glyph:"♃", color:"#8B7CFF", isPoint:false, isMain:true, always:true },
  { key:"saturn",  name:"Saturn",  glyph:"♄", color:"#9CA3AF", isPoint:false, isMain:true, always:true },
  { key:"uranus",  name:"Uranus",  glyph:"♅", color:"#5DD6FF", isPoint:false, isMain:true, always:true },
  { key:"neptune", name:"Neptune", glyph:"♆", color:"#9B8AFB", isPoint:false, isMain:true, always:true },
  { key:"pluto",   name:"Pluto",   glyph:"♇", color:"#C56CF0", isPoint:false, isMain:true, always:true },
  { key:"node",    name:"North Node", glyph:"☊", color:"#65E6A5", isPoint:true, isMain:true, always:true },
  { key:"chiron",  name:"Chiron",  glyph:"⚷", color:"#8ED1FC", isPoint:true, isMain:false, optional:true, chiron:true },
  { key:"lilith",  name:"Lilith",  glyph:"⚸", color:"#C56CF0", isPoint:true, isMain:false, optional:true },
  { key:"pof",     name:"Fortune", glyph:"⊗", color:"#65E6A5", isPoint:true, isMain:false, optional:true, requiresTime:true },
  { key:"vertex",  name:"Vertex",  glyph:"Vx", color:"#F5C76B", isPoint:true, isMain:false, optional:true, requiresTime:true },
  { key:"asc",     name:"Ascendant", glyph:"ASC", color:"#F5C76B", isPoint:true, isMain:true, requiresTime:true },
  { key:"mc",      name:"Midheaven", glyph:"MC",  color:"#F5C76B", isPoint:true, isMain:true, requiresTime:true }
];
const PLANET_BY_KEY = Object.fromEntries(PLANETS.map((p) => [p.key, p]));

const ASPECTS = [
  { name:"Conjunction", angle:0,   orb:8, color:"#F5C76B", symbol:"☌" },
  { name:"Sextile",     angle:60,  orb:4, color:"#5DD6FF", symbol:"⚹" },
  { name:"Square",      angle:90,  orb:6, color:"#FF6B81", symbol:"□" },
  { name:"Trine",       angle:120, orb:7, color:"#65E6A5", symbol:"△" },
  { name:"Opposition",  angle:180, orb:8, color:"#9B7BFF", symbol:"☍" }
];

const CITIES = [
  { n:"New Delhi", c:"India", lat:28.6139, lon:77.2090, tz:"Asia/Kolkata" },
  { n:"Mumbai", c:"India", lat:19.0760, lon:72.8777, tz:"Asia/Kolkata" },
  { n:"Bengaluru", c:"India", lat:12.9716, lon:77.5946, tz:"Asia/Kolkata" },
  { n:"Chennai", c:"India", lat:13.0827, lon:80.2707, tz:"Asia/Kolkata" },
  { n:"Kolkata", c:"India", lat:22.5726, lon:88.3639, tz:"Asia/Kolkata" },
  { n:"Hyderabad", c:"India", lat:17.3850, lon:78.4867, tz:"Asia/Kolkata" },
  { n:"Pune", c:"India", lat:18.5204, lon:73.8567, tz:"Asia/Kolkata" },
  { n:"Ahmedabad", c:"India", lat:23.0225, lon:72.5714, tz:"Asia/Kolkata" },
  { n:"Jaipur", c:"India", lat:26.9124, lon:75.7873, tz:"Asia/Kolkata" },
  { n:"Lucknow", c:"India", lat:26.8467, lon:80.9462, tz:"Asia/Kolkata" },
  { n:"Kanpur", c:"India", lat:26.4499, lon:80.3319, tz:"Asia/Kolkata" },
  { n:"Varanasi", c:"India", lat:25.3176, lon:82.9739, tz:"Asia/Kolkata" },
  { n:"Patna", c:"India", lat:25.5941, lon:85.1376, tz:"Asia/Kolkata" },
  { n:"Bhopal", c:"India", lat:23.2599, lon:77.4126, tz:"Asia/Kolkata" },
  { n:"Indore", c:"India", lat:22.7196, lon:75.8577, tz:"Asia/Kolkata" },
  { n:"Nagpur", c:"India", lat:21.1458, lon:79.0882, tz:"Asia/Kolkata" },
  { n:"Surat", c:"India", lat:21.1702, lon:72.8311, tz:"Asia/Kolkata" },
  { n:"Vadodara", c:"India", lat:22.3072, lon:73.1812, tz:"Asia/Kolkata" },
  { n:"Coimbatore", c:"India", lat:11.0168, lon:76.9558, tz:"Asia/Kolkata" },
  { n:"Kochi", c:"India", lat:9.9312, lon:76.2673, tz:"Asia/Kolkata" },
  { n:"Thiruvananthapuram", c:"India", lat:8.5241, lon:76.9366, tz:"Asia/Kolkata" },
  { n:"Guwahati", c:"India", lat:26.1445, lon:91.7362, tz:"Asia/Kolkata" },
  { n:"Chandigarh", c:"India", lat:30.7333, lon:76.7794, tz:"Asia/Kolkata" },
  { n:"Gurugram", c:"India", lat:28.4595, lon:77.0266, tz:"Asia/Kolkata" },
  { n:"Noida", c:"India", lat:28.5355, lon:77.3910, tz:"Asia/Kolkata" },
  { n:"Faridabad", c:"India", lat:28.4089, lon:77.3178, tz:"Asia/Kolkata" },
  { n:"Ghaziabad", c:"India", lat:28.6692, lon:77.4538, tz:"Asia/Kolkata" },
  { n:"Ulm", c:"Germany", lat:48.4011, lon:9.9876, tz:"Europe/Berlin" },
  { n:"Munich", c:"Germany", lat:48.1351, lon:11.5820, tz:"Europe/Berlin" },
  { n:"Berlin", c:"Germany", lat:52.5200, lon:13.4050, tz:"Europe/Berlin" },
  { n:"Karachi", c:"Pakistan", lat:24.8607, lon:67.0011, tz:"Asia/Karachi" },
  { n:"Lahore", c:"Pakistan", lat:31.5204, lon:74.3587, tz:"Asia/Karachi" },
  { n:"Islamabad", c:"Pakistan", lat:33.6844, lon:73.0479, tz:"Asia/Karachi" },
  { n:"Dhaka", c:"Bangladesh", lat:23.8103, lon:90.4125, tz:"Asia/Dhaka" },
  { n:"Colombo", c:"Sri Lanka", lat:6.9271, lon:79.8612, tz:"Asia/Colombo" },
  { n:"Kathmandu", c:"Nepal", lat:27.7172, lon:85.3240, tz:"Asia/Kathmandu" },
  { n:"Dubai", c:"UAE", lat:25.2048, lon:55.2708, tz:"Asia/Dubai" },
  { n:"Abu Dhabi", c:"UAE", lat:24.4539, lon:54.3773, tz:"Asia/Dubai" },
  { n:"Doha", c:"Qatar", lat:25.2854, lon:51.5310, tz:"Asia/Qatar" },
  { n:"Riyadh", c:"Saudi Arabia", lat:24.7136, lon:46.6753, tz:"Asia/Riyadh" },
  { n:"Tehran", c:"Iran", lat:35.6892, lon:51.3890, tz:"Asia/Tehran" },
  { n:"Istanbul", c:"Turkey", lat:41.0082, lon:28.9784, tz:"Europe/Istanbul" },
  { n:"Moscow", c:"Russia", lat:55.7558, lon:37.6173, tz:"Europe/Moscow" },
  { n:"London", c:"United Kingdom", lat:51.5074, lon:-0.1278, tz:"Europe/London" },
  { n:"Manchester", c:"United Kingdom", lat:53.4808, lon:-2.2426, tz:"Europe/London" },
  { n:"Birmingham", c:"United Kingdom", lat:52.4862, lon:-1.8904, tz:"Europe/London" },
  { n:"Dublin", c:"Ireland", lat:53.3498, lon:-6.2603, tz:"Europe/Dublin" },
  { n:"Paris", c:"France", lat:48.8566, lon:2.3522, tz:"Europe/Paris" },
  { n:"Amsterdam", c:"Netherlands", lat:52.3676, lon:4.9041, tz:"Europe/Amsterdam" },
  { n:"Brussels", c:"Belgium", lat:50.8503, lon:4.3517, tz:"Europe/Brussels" },
  { n:"Zurich", c:"Switzerland", lat:47.3769, lon:8.5417, tz:"Europe/Zurich" },
  { n:"Vienna", c:"Austria", lat:48.2082, lon:16.3738, tz:"Europe/Vienna" },
  { n:"Rome", c:"Italy", lat:41.9028, lon:12.4964, tz:"Europe/Rome" },
  { n:"Milan", c:"Italy", lat:45.4642, lon:9.1900, tz:"Europe/Rome" },
  { n:"Madrid", c:"Spain", lat:40.4168, lon:-3.7038, tz:"Europe/Madrid" },
  { n:"Barcelona", c:"Spain", lat:41.3874, lon:2.1686, tz:"Europe/Madrid" },
  { n:"Lisbon", c:"Portugal", lat:38.7223, lon:-9.1393, tz:"Europe/Lisbon" },
  { n:"Stockholm", c:"Sweden", lat:59.3293, lon:18.0686, tz:"Europe/Stockholm" },
  { n:"Oslo", c:"Norway", lat:59.9139, lon:10.7522, tz:"Europe/Oslo" },
  { n:"Copenhagen", c:"Denmark", lat:55.6761, lon:12.5683, tz:"Europe/Copenhagen" },
  { n:"Helsinki", c:"Finland", lat:60.1699, lon:24.9384, tz:"Europe/Helsinki" },
  { n:"Warsaw", c:"Poland", lat:52.2297, lon:21.0122, tz:"Europe/Warsaw" },
  { n:"Prague", c:"Czechia", lat:50.0755, lon:14.4378, tz:"Europe/Prague" },
  { n:"Budapest", c:"Hungary", lat:47.4979, lon:19.0402, tz:"Europe/Budapest" },
  { n:"Athens", c:"Greece", lat:37.9838, lon:23.7275, tz:"Europe/Athens" },
  { n:"Kyiv", c:"Ukraine", lat:50.4501, lon:30.5234, tz:"Europe/Kyiv" },
  { n:"Cairo", c:"Egypt", lat:30.0444, lon:31.2357, tz:"Africa/Cairo" },
  { n:"Lagos", c:"Nigeria", lat:6.5244, lon:3.3792, tz:"Africa/Lagos" },
  { n:"Nairobi", c:"Kenya", lat:-1.2921, lon:36.8219, tz:"Africa/Nairobi" },
  { n:"Johannesburg", c:"South Africa", lat:-26.2041, lon:28.0473, tz:"Africa/Johannesburg" },
  { n:"Cape Town", c:"South Africa", lat:-33.9249, lon:18.4241, tz:"Africa/Johannesburg" },
  { n:"Casablanca", c:"Morocco", lat:33.5731, lon:-7.5898, tz:"Africa/Casablanca" },
  { n:"Accra", c:"Ghana", lat:5.6037, lon:-0.1870, tz:"Africa/Accra" },
  { n:"New York", c:"United States", lat:40.7128, lon:-74.0060, tz:"America/New_York" },
  { n:"Los Angeles", c:"United States", lat:34.0522, lon:-118.2437, tz:"America/Los_Angeles" },
  { n:"Chicago", c:"United States", lat:41.8781, lon:-87.6298, tz:"America/Chicago" },
  { n:"Houston", c:"United States", lat:29.7604, lon:-95.3698, tz:"America/Chicago" },
  { n:"Phoenix", c:"United States", lat:33.4484, lon:-112.0740, tz:"America/Phoenix" },
  { n:"Philadelphia", c:"United States", lat:39.9526, lon:-75.1652, tz:"America/New_York" },
  { n:"San Antonio", c:"United States", lat:29.4241, lon:-98.4936, tz:"America/Chicago" },
  { n:"San Diego", c:"United States", lat:32.7157, lon:-117.1611, tz:"America/Los_Angeles" },
  { n:"Dallas", c:"United States", lat:32.7767, lon:-96.7970, tz:"America/Chicago" },
  { n:"San Jose", c:"United States", lat:37.3382, lon:-121.8863, tz:"America/Los_Angeles" },
  { n:"Austin", c:"United States", lat:30.2672, lon:-97.7431, tz:"America/Chicago" },
  { n:"Jacksonville", c:"United States", lat:30.3322, lon:-81.6557, tz:"America/New_York" },
  { n:"San Francisco", c:"United States", lat:37.7749, lon:-122.4194, tz:"America/Los_Angeles" },
  { n:"Seattle", c:"United States", lat:47.6062, lon:-122.3321, tz:"America/Los_Angeles" },
  { n:"Denver", c:"United States", lat:39.7392, lon:-104.9903, tz:"America/Denver" },
  { n:"Boston", c:"United States", lat:42.3601, lon:-71.0589, tz:"America/New_York" },
  { n:"Atlanta", c:"United States", lat:33.7490, lon:-84.3880, tz:"America/New_York" },
  { n:"Miami", c:"United States", lat:25.7617, lon:-80.1918, tz:"America/New_York" },
  { n:"Washington", c:"United States", lat:38.9072, lon:-77.0369, tz:"America/New_York" },
  { n:"Toronto", c:"Canada", lat:43.6532, lon:-79.3832, tz:"America/Toronto" },
  { n:"Vancouver", c:"Canada", lat:49.2827, lon:-123.1207, tz:"America/Vancouver" },
  { n:"Montreal", c:"Canada", lat:45.5017, lon:-73.5673, tz:"America/Toronto" },
  { n:"Calgary", c:"Canada", lat:51.0447, lon:-114.0719, tz:"America/Edmonton" },
  { n:"Mexico City", c:"Mexico", lat:19.4326, lon:-99.1332, tz:"America/Mexico_City" },
  { n:"Guadalajara", c:"Mexico", lat:20.6597, lon:-103.3496, tz:"America/Mexico_City" },
  { n:"Bogotá", c:"Colombia", lat:4.7110, lon:-74.0721, tz:"America/Bogota" },
  { n:"Lima", c:"Peru", lat:-12.0464, lon:-77.0428, tz:"America/Lima" },
  { n:"Santiago", c:"Chile", lat:-33.4489, lon:-70.6693, tz:"America/Santiago" },
  { n:"Buenos Aires", c:"Argentina", lat:-34.6037, lon:-58.3816, tz:"America/Argentina/Buenos_Aires" },
  { n:"São Paulo", c:"Brazil", lat:-23.5505, lon:-46.6333, tz:"America/Sao_Paulo" },
  { n:"Rio de Janeiro", c:"Brazil", lat:-22.9068, lon:-43.1729, tz:"America/Sao_Paulo" },
  { n:"Caracas", c:"Venezuela", lat:10.4806, lon:-66.9036, tz:"America/Caracas" },
  { n:"Beijing", c:"China", lat:39.9042, lon:116.4074, tz:"Asia/Shanghai" },
  { n:"Shanghai", c:"China", lat:31.2304, lon:121.4737, tz:"Asia/Shanghai" },
  { n:"Guangzhou", c:"China", lat:23.1291, lon:113.2644, tz:"Asia/Shanghai" },
  { n:"Shenzhen", c:"China", lat:22.5431, lon:114.0579, tz:"Asia/Shanghai" },
  { n:"Hong Kong", c:"China", lat:22.3193, lon:114.1694, tz:"Asia/Hong_Kong" },
  { n:"Taipei", c:"Taiwan", lat:25.0330, lon:121.5654, tz:"Asia/Taipei" },
  { n:"Tokyo", c:"Japan", lat:35.6762, lon:139.6503, tz:"Asia/Tokyo" },
  { n:"Osaka", c:"Japan", lat:34.6937, lon:135.5023, tz:"Asia/Tokyo" },
  { n:"Seoul", c:"South Korea", lat:37.5665, lon:126.9780, tz:"Asia/Seoul" },
  { n:"Singapore", c:"Singapore", lat:1.3521, lon:103.8198, tz:"Asia/Singapore" },
  { n:"Kuala Lumpur", c:"Malaysia", lat:3.1390, lon:101.6869, tz:"Asia/Kuala_Lumpur" },
  { n:"Jakarta", c:"Indonesia", lat:-6.2088, lon:106.8456, tz:"Asia/Jakarta" },
  { n:"Bangkok", c:"Thailand", lat:13.7563, lon:100.5018, tz:"Asia/Bangkok" },
  { n:"Manila", c:"Philippines", lat:14.5995, lon:120.9842, tz:"Asia/Manila" },
  { n:"Hanoi", c:"Vietnam", lat:21.0278, lon:105.8342, tz:"Asia/Ho_Chi_Minh" },
  { n:"Ho Chi Minh City", c:"Vietnam", lat:10.8231, lon:106.6297, tz:"Asia/Ho_Chi_Minh" },
  { n:"Sydney", c:"Australia", lat:-33.8688, lon:151.2093, tz:"Australia/Sydney" },
  { n:"Melbourne", c:"Australia", lat:-37.8136, lon:144.9631, tz:"Australia/Melbourne" },
  { n:"Brisbane", c:"Australia", lat:-27.4698, lon:153.0251, tz:"Australia/Brisbane" },
  { n:"Perth", c:"Australia", lat:-31.9505, lon:115.8605, tz:"Australia/Perth" },
  { n:"Adelaide", c:"Australia", lat:-34.9285, lon:138.6007, tz:"Australia/Adelaide" },
  { n:"Auckland", c:"New Zealand", lat:-36.8485, lon:174.7633, tz:"Pacific/Auckland" },
  { n:"Wellington", c:"New Zealand", lat:-41.2865, lon:174.7762, tz:"Pacific/Auckland" }
];

const TIMEZONES = [
  "Asia/Kolkata","Asia/Karachi","Asia/Dhaka","Asia/Colombo","Asia/Kathmandu",
  "Asia/Dubai","Asia/Qatar","Asia/Riyadh","Asia/Tehran","Asia/Baghdad",
  "Asia/Jerusalem","Asia/Beirut","Asia/Shanghai","Asia/Hong_Kong","Asia/Taipei",
  "Asia/Tokyo","Asia/Seoul","Asia/Singapore","Asia/Kuala_Lumpur","Asia/Jakarta",
  "Asia/Bangkok","Asia/Manila","Asia/Ho_Chi_Minh","Asia/Yangon","Asia/Almaty",
  "Asia/Tashkent","Asia/Kabul","Asia/Yekaterinburg","Asia/Novosibirsk",
  "Europe/London","Europe/Dublin","Europe/Lisbon","Europe/Paris","Europe/Brussels",
  "Europe/Amsterdam","Europe/Berlin","Europe/Zurich","Europe/Vienna",
  "Europe/Rome","Europe/Madrid","Europe/Stockholm","Europe/Oslo","Europe/Copenhagen",
  "Europe/Helsinki","Europe/Warsaw","Europe/Prague","Europe/Budapest","Europe/Athens",
  "Europe/Kyiv","Europe/Bucharest","Europe/Sofia","Europe/Istanbul","Europe/Moscow",
  "Africa/Cairo","Africa/Lagos","Africa/Nairobi","Africa/Johannesburg","Africa/Casablanca",
  "Africa/Accra","Africa/Addis_Ababa","Africa/Algiers","Africa/Tunis",
  "America/New_York","America/Chicago","America/Denver","America/Phoenix",
  "America/Los_Angeles","America/Anchorage","America/Toronto","America/Vancouver",
  "America/Edmonton","America/Winnipeg","America/Halifax","America/Mexico_City",
  "America/Bogota","America/Lima","America/Santiago","America/Argentina/Buenos_Aires",
  "America/Sao_Paulo","America/Caracas","America/Havana","America/Panama",
  "Pacific/Honolulu","Pacific/Auckland","Pacific/Fiji",
  "Australia/Sydney","Australia/Melbourne","Australia/Brisbane","Australia/Perth",
  "Australia/Adelaide","Australia/Darwin","UTC"
];

/* ===================================================================
   2. ASTRONOMY ENGINE
   =================================================================== */

function julianDay(year, month, day, hoursUT) {
  let y = year, m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) +
         day + B - 1524.5 + hoursUT / 24;
}
function obliquity(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  return 23.4392911 - 0.0130042 * T - 1.64e-7 * T * T;
}
function sunLongitude(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const Mr = toRad(M);
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
          + 0.000289 * Math.sin(3 * Mr);
  const trueLong = L0 + C;
  const omega = toRad(125.04 - 1934.136 * T);
  return norm360(trueLong - 0.00569 - 0.00478 * Math.sin(omega));
}
const MOON_L_TERMS = [
  [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],
  [0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],
  [2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],
  [0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],
  [4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],
  [2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],
  [2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],
  [2,0,-1,2,-2602],[2,-1,-2,0,2390],[1,0,1,0,-2348],[2,-2,0,0,2236],
  [0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048],[2,0,1,-2,-1773],
  [2,0,0,2,-1595],[4,-1,-1,0,1215],[0,0,2,2,-1110],[3,0,-1,0,-892],
  [2,1,1,0,-810],[4,-1,-2,0,759],[0,2,-1,0,-713],[2,2,-1,0,-700],
  [2,1,-2,0,691],[2,-1,0,-2,596],[4,0,1,0,549],[0,0,4,0,537],
  [4,-1,0,0,520],[1,0,-2,0,-487],[2,1,0,-2,-399],[0,0,2,-2,-381],
  [1,1,1,0,351],[3,0,-2,0,-340],[4,0,-3,0,330],[2,-1,2,0,327],
  [0,2,1,0,-323],[1,1,-1,0,299],[2,0,3,0,294]
];
const MOON_B_TERMS = [
  [0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],
  [2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],
  [2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],
  [2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],
  [2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],
  [0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],
  [0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],
  [4,0,0,-1,1021],[4,0,-1,1,833],[0,0,1,-3,777],[4,0,-2,1,671],
  [2,0,0,-3,607],[2,0,2,-1,596],[2,-1,1,-1,491],[2,0,-2,1,-451],
  [0,0,3,-1,439],[2,0,2,1,422],[2,0,-3,-1,421],[2,1,-1,1,-366],
  [2,1,0,1,-351],[4,0,0,1,331],[2,-1,1,1,315],[2,-2,0,-1,302],
  [0,0,1,3,-283],[2,1,1,-1,-229],[1,1,0,-1,223],[1,1,0,1,223],
  [0,1,-2,-1,-220],[2,1,-1,-1,-220],[1,0,1,1,-185],[2,-1,-2,-1,181],
  [0,1,2,1,-177],[4,0,-2,-1,176],[4,-1,-1,-1,166],[1,0,1,-1,-164],
  [4,0,1,-1,132],[1,0,-1,-1,-119],[4,-1,0,-1,115],[2,-2,0,1,107]
];
const MOON_R_TERMS = [
  [0,0,1,0,-20905355],[2,0,-1,0,-3699111],[2,0,0,0,-2955968],[0,0,2,0,-569925],
  [0,1,0,0,48888],[0,0,0,2,-3149],[2,0,-2,0,246158],[2,-1,-1,0,-152138],
  [2,0,1,0,-170733],[2,-1,0,0,-204586],[0,1,-1,0,-129620],[1,0,0,0,108743],
  [0,1,1,0,104755],[2,0,0,-2,10321],[0,0,1,2,79661],[0,0,1,-2,-34782],
  [4,0,-1,0,-23210],[0,0,3,0,-21636],[4,0,-2,0,24208],[2,1,-1,0,30824],
  [2,1,0,0,-8379],[1,0,-1,0,-16675],[1,1,0,0,-12831],[2,-1,1,0,-10445],
  [2,0,2,0,-11650],[4,0,0,0,14403],[2,0,-3,0,-7003],[0,1,-2,0,10056],
  [2,0,-1,2,6322],[2,-1,-2,0,-9884],[1,0,1,0,5751],[2,-2,0,0,-4950],
  [0,1,2,0,4130],[0,2,0,0,-3958],[2,-2,-1,0,3258],[2,0,1,-2,-1897],
  [2,0,0,2,-2117],[4,-1,-1,0,2354],[0,0,2,2,-1421],[3,0,-1,0,-1117],
  [2,1,1,0,-1571],[4,-1,-2,0,-1739],[0,2,-1,0,-4421],[2,2,-1,0,-4761],
  [2,1,-2,0,-2755],[2,-1,0,-2,4354],[4,0,1,0,-1750],[0,0,4,0,1467],
  [4,-1,0,0,-1018],[1,0,-2,0,1096],[2,1,0,-2,-3402],[0,0,2,-2,-1965],
  [1,1,1,0,-1482],[3,0,-2,0,-1357],[4,0,-3,0,1453],[2,-1,2,0,1749],
  [0,2,1,0,-1716],[1,1,-1,0,1490],[2,0,3,0,-1191],[2,0,-1,-2,1073]
];
function moonFull(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000);
  const D  = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000);
  const M  = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000);
  const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000);
  const F  = norm360(93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000);
  const Dr = toRad(D), Mr = toRad(M), Mpr = toRad(Mp), Fr = toRad(F);
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  let sumL = 0, sumB = 0, sumR = 0;
  for (const t of MOON_L_TERMS) {
    const arg = t[0]*Dr + t[1]*Mr + t[2]*Mpr + t[3]*Fr;
    let c = t[4];
    const aM = Math.abs(t[1]);
    if (aM === 1) c *= E; else if (aM === 2) c *= E * E;
    sumL += c * Math.sin(arg);
  }
  for (const t of MOON_B_TERMS) {
    const arg = t[0]*Dr + t[1]*Mr + t[2]*Mpr + t[3]*Fr;
    let c = t[4];
    const aM = Math.abs(t[1]);
    if (aM === 1) c *= E; else if (aM === 2) c *= E * E;
    sumB += c * Math.sin(arg);
  }
  for (const t of MOON_R_TERMS) {
    const arg = t[0]*Dr + t[1]*Mr + t[2]*Mpr + t[3]*Fr;
    let c = t[4];
    const aM = Math.abs(t[1]);
    if (aM === 1) c *= E; else if (aM === 2) c *= E * E;
    sumR += c * Math.cos(arg);
  }
  const lon = norm360(Lp + sumL / 1000000);
  const lat = sumB / 1000000;
  const dist = 385000.56 + sumR / 1000;
  return { lon, lat, dist };
}
function moonLongitude(jd) { return moonFull(jd).lon; }
function lunarNodeLongitude(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441);
}
function lilithLongitude(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const T2 = T * T;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2;
  return norm360(Lp - Mp + 180);
}
function earthHelio(jd) {
  const d = jd - 2451545.0;
  const w = toRad(282.9404 + 4.70935e-5 * d);
  const a = 1.0;
  const e = 0.016709 - 1.151e-9 * d;
  const M = toRad(norm360(356.0470 + 0.9856002585 * d));
  let E = M;
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const lon = v + w;
  return { x: r * Math.cos(lon), y: r * Math.sin(lon), z: 0 };
}
function planetHelio(name, jd) {
  const d = jd - 2451545.0;
  let N, i, w, a, e, M;
  switch (name) {
    case "mercury": N=48.3313+3.24587e-5*d; i=7.0047+5.00e-8*d; w=29.1241+1.01444e-5*d;
      a=0.387098; e=0.205635+5.59e-10*d; M=168.6562+4.0923344368*d; break;
    case "venus": N=76.6799+2.46590e-5*d; i=3.3946+2.75e-8*d; w=54.8910+1.38374e-5*d;
      a=0.723330; e=0.006773-1.302e-9*d; M=48.0052+1.6021302244*d; break;
    case "mars": N=49.5574+2.11081e-5*d; i=1.8497-1.78e-8*d; w=286.5016+2.92961e-5*d;
      a=1.523688; e=0.093405+2.516e-9*d; M=18.6021+0.5240207766*d; break;
    case "jupiter": N=100.4542+2.76854e-5*d; i=1.3030-1.557e-7*d; w=273.8777+1.64505e-5*d;
      a=5.20256; e=0.048498+4.469e-9*d; M=19.8950+0.0830853001*d; break;
    case "saturn": N=113.6634+2.38980e-5*d; i=2.4886-1.081e-7*d; w=339.3939+2.97661e-5*d;
      a=9.55475; e=0.055546-9.499e-9*d; M=316.9670+0.0334442282*d; break;
    case "uranus": N=74.0005+1.3978e-5*d; i=0.7733+1.9e-8*d; w=96.6612+3.0565e-5*d;
      a=19.18171-1.55e-8*d; e=0.047318+7.45e-9*d; M=142.5905+0.011725806*d; break;
    case "neptune": N=131.7806+3.0173e-5*d; i=1.7700-2.55e-7*d; w=272.8461-6.027e-6*d;
      a=30.05826+3.313e-8*d; e=0.008606+2.15e-9*d; M=260.2471+0.005995147*d; break;
    case "chiron":
      N=209.3805; i=6.9294; w=339.5946;
      a=13.7089; e=0.38235; M=52.2038+0.01940948*d; break;
    default: return null;
  }
  N = norm360(N); w = norm360(w); M = norm360(M);
  const Mr = toRad(M);
  let E = Mr;
  for (let k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  let lon = v + toRad(w);
  const Nr = toRad(N), ir = toRad(i);
  if (name === "jupiter" || name === "saturn" || name === "uranus") {
    const Mj = toRad(norm360(19.8950 + 0.0830853001 * d));
    const Ms = toRad(norm360(316.9670 + 0.0334442282 * d));
    const Mu = toRad(norm360(142.5905 + 0.011725806 * d));
    if (name === "jupiter") {
      lon += toRad(-0.332 * Math.sin(2*Mj - 5*Ms - toRad(67.6))
                  - 0.056 * Math.sin(2*Mj - 2*Ms + toRad(21))
                  + 0.042 * Math.sin(3*Mj - 5*Ms + toRad(21))
                  - 0.036 * Math.sin(Mj - 2*Ms)
                  + 0.022 * Math.cos(Mj - Ms)
                  + 0.023 * Math.sin(2*Mj - 3*Ms + toRad(52))
                  - 0.016 * Math.sin(Mj - 5*Ms - toRad(69)));
    } else if (name === "saturn") {
      lon += toRad(0.812 * Math.sin(2*Mj - 5*Ms - toRad(67.6))
                  - 0.229 * Math.cos(2*Mj - 4*Ms - toRad(2))
                  + 0.119 * Math.sin(Mj - 2*Ms - toRad(3))
                  + 0.046 * Math.sin(2*Mj - 6*Ms - toRad(69))
                  + 0.014 * Math.sin(Mj - 3*Ms + toRad(32)));
    } else {
      lon += toRad(0.040 * Math.sin(Ms - 2*Mu + toRad(6))
                  + 0.035 * Math.sin(Ms - 3*Mu + toRad(33))
                  - 0.015 * Math.sin(Mj - Mu + toRad(20)));
    }
  }
  const xh = r * (Math.cos(Nr) * Math.cos(lon) - Math.sin(Nr) * Math.sin(lon) * Math.cos(ir));
  const yh = r * (Math.sin(Nr) * Math.cos(lon) + Math.cos(Nr) * Math.sin(lon) * Math.cos(ir));
  const zh = r * (Math.sin(lon) * Math.sin(ir));
  return { x: xh, y: yh, z: zh };
}
function plutoHelio(jd) {
  const d = jd - 2451545.0;
  const S = toRad(50.03 + 0.033459652 * d);
  const P = toRad(238.95 + 0.003968789 * d);
  let lon = 238.9508 + 0.00400703 * d
    - 19.799 * Math.sin(P) + 19.848 * Math.cos(P)
    + 0.897 * Math.sin(2*P) - 4.956 * Math.cos(2*P)
    + 0.610 * Math.sin(3*P) + 1.211 * Math.cos(3*P)
    - 0.341 * Math.sin(4*P) - 0.190 * Math.cos(4*P)
    + 0.128 * Math.sin(5*P) - 0.034 * Math.cos(5*P)
    - 0.038 * Math.sin(6*P) + 0.031 * Math.cos(6*P)
    + 0.020 * Math.sin(S-P) - 0.010 * Math.cos(S-P);
  let lat = -3.9082
    - 5.453 * Math.sin(P) - 14.975 * Math.cos(P)
    + 3.527 * Math.sin(2*P) + 1.673 * Math.cos(2*P)
    - 1.051 * Math.sin(3*P) + 0.328 * Math.cos(3*P)
    + 0.179 * Math.sin(4*P) - 0.292 * Math.cos(4*P)
    + 0.019 * Math.sin(5*P) + 0.100 * Math.cos(5*P)
    - 0.031 * Math.sin(6*P) - 0.026 * Math.cos(6*P)
    + 0.011 * Math.cos(S-P);
  const r = 40.72 + 6.68 * Math.sin(P) + 6.90 * Math.cos(P)
    - 1.18 * Math.sin(2*P) - 0.03 * Math.cos(2*P)
    + 0.15 * Math.sin(3*P) - 0.14 * Math.cos(3*P);
  lon = toRad(lon); lat = toRad(lat);
  return { x: r * Math.cos(lon) * Math.cos(lat), y: r * Math.sin(lon) * Math.cos(lat), z: r * Math.sin(lat) };
}
function geocentricPlanetLon(name, jd) {
  if (name === "sun") return sunLongitude(jd);
  if (name === "moon") return moonLongitude(jd);
  if (name === "node") return lunarNodeLongitude(jd);
  if (name === "lilith") return lilithLongitude(jd);
  const earth = earthHelio(jd);
  let helio;
  if (name === "pluto") helio = plutoHelio(jd);
  else helio = planetHelio(name, jd);
  if (!helio) return null;
  const xg = helio.x - earth.x;
  const yg = helio.y - earth.y;
  return norm360(toDeg(Math.atan2(yg, xg)));
}
function gmst(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const d = jd - 2451545.0;
  let g = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000;
  return norm360(g);
}
function lst(jd, longitude) { return norm360(gmst(jd) + longitude); }
function ascendantLongitude(jd, latitude, longitude) {
  const eps = toRad(obliquity(jd));
  const L = toRad(lst(jd, longitude));
  const latR = toRad(Math.max(-89.5, Math.min(89.5, latitude)));
  const y = Math.cos(L);
  const x = -(Math.sin(L) * Math.cos(eps) + Math.tan(latR) * Math.sin(eps));
  return norm360(toDeg(Math.atan2(y, x)));
}
function mcLongitude(jd, longitude) {
  const eps = toRad(obliquity(jd));
  const L = toRad(lst(jd, longitude));
  return norm360(toDeg(Math.atan2(Math.sin(L), Math.cos(L) * Math.cos(eps))));
}
function vertexLongitude(jd, latitude, longitude) {
  const eps = toRad(obliquity(jd));
  const L = toRad(lst(jd, longitude));
  const latR = toRad(Math.max(-89, Math.min(89, latitude)));
  const y = -Math.cos(L);
  const x = Math.sin(L) * Math.cos(eps) - Math.tan(Math.PI/2 - latR) * Math.sin(eps);
  return norm360(toDeg(Math.atan2(y, x)));
}
function partOfFortune(jd, lat, lon, sunLon, moonLon, ascLon) {
  if (ascLon === null) return null;
  const eps = toRad(obliquity(jd));
  const sunRA = toDeg(Math.atan2(Math.sin(toRad(sunLon)) * Math.cos(eps), Math.cos(toRad(sunLon))));
  const lstDeg = lst(jd, lon);
  let ha = norm360(lstDeg - sunRA);
  if (ha > 180) ha -= 360;
  const isDay = ha > -90 && ha < 90;
  return isDay
    ? norm360(ascLon + moonLon - sunLon)
    : norm360(ascLon + sunLon - moonLon);
}
function raToEcliptic(raDeg, epsDeg) {
  const ra = toRad(raDeg);
  const eps = toRad(epsDeg);
  return norm360(toDeg(Math.atan2(Math.sin(ra), Math.cos(ra) * Math.cos(eps))));
}
function placidusCusps(jd, lat, lon) {
  const eps = obliquity(jd);
  const epsR = toRad(eps);
  const latR = toRad(Math.max(-66, Math.min(66, lat)));
  const RAMC = lst(jd, lon);
  const asc = ascendantLongitude(jd, lat, lon);
  const mc = mcLongitude(jd, lon);
  const cusps = new Array(12);
  cusps[0] = asc; cusps[9] = mc;
  cusps[6] = norm360(asc + 180); cusps[3] = norm360(mc + 180);
  function iterate(startRA, fraction, useDiurnal) {
    let ra = startRA;
    let prev = null;
    for (let k = 0; k < 20; k++) {
      const dec = Math.atan(Math.tan(epsR) * Math.sin(toRad(ra)));
      const tanDec = Math.tan(dec);
      const ad = Math.asin(Math.max(-1, Math.min(1, tanDec * Math.tan(latR))));
      const sa = useDiurnal ? (Math.PI/2 + ad) : (Math.PI/2 - ad);
      const base = useDiurnal ? RAMC : (RAMC + 90);
      ra = base + toDeg(sa) * fraction;
      if (prev !== null && Math.abs(ra - prev) < 1e-4) return ra;
      prev = ra;
    }
    return ra;
  }
  cusps[10] = raToEcliptic(iterate(RAMC + 30, 1/3, true), eps);
  cusps[11] = raToEcliptic(iterate(RAMC + 60, 2/3, true), eps);
  cusps[1]  = raToEcliptic(iterate(RAMC + 120, 1/3, false), eps);
  cusps[2]  = raToEcliptic(iterate(RAMC + 150, 2/3, false), eps);
  cusps[4] = norm360(cusps[10] + 180);
  cusps[5] = norm360(cusps[11] + 180);
  cusps[7] = norm360(cusps[1] + 180);
  cusps[8] = norm360(cusps[2] + 180);
  for (let k = 0; k < 12; k++) if (!isFinite(cusps[k])) return null;
  return cusps;
}
function wholeSignCusps(ascLon) {
  const start = Math.floor(norm360(ascLon) / 30) * 30;
  const cusps = [];
  for (let k = 0; k < 12; k++) cusps.push(norm360(start + k * 30));
  return cusps;
}
function equalHouseCusps(ascLon) {
  const cusps = [];
  for (let k = 0; k < 12; k++) cusps.push(norm360(ascLon + k * 30));
  return cusps;
}
function houseOfLongitude(lon, cusps) {
  const L = norm360(lon);
  for (let k = 0; k < 12; k++) {
    const start = cusps[k];
    const end = cusps[(k + 1) % 12];
    const span = norm360(end - start);
    const rel = norm360(L - start);
    if (rel < span || span === 0) return k + 1;
  }
  return 1;
}
function computeAspects(points) {
  const found = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i], b = points[j];
      let diff = Math.abs(a.lon - b.lon);
      if (diff > 180) diff = 360 - diff;
      for (const asp of ASPECTS) {
        const orb = Math.abs(diff - asp.angle);
        if (orb <= asp.orb) {
          found.push({ a: a.name, b: b.name, aspect: asp.name, symbol: asp.symbol, color: asp.color, angle: asp.angle, orb, exact: diff });
        }
      }
    }
  }
  return found;
}
function isRetrograde(key, jd) {
  if (key === "sun" || key === "moon" || key === "lilith") return false;
  if (key === "node") return true;
  if (key === "pof" || key === "vertex" || key === "asc" || key === "mc") return false;
  const lon1 = geocentricPlanetLon(key, jd - 0.5);
  const lon2 = geocentricPlanetLon(key, jd + 0.5);
  if (lon1 === null || lon2 === null) return false;
  let diff = lon2 - lon1;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff < 0;
}
function findPatterns(planets) {
  const main = planets.filter((p) =>
    ["sun","moon","mercury","venus","mars","jupiter","saturn","uranus","neptune","pluto","chiron"].includes(p.key)
  );
  const patterns = [];
  const seen = new Set();
  const keyOf = (arr, type) => type + ":" + arr.map((p) => p.name).sort().join("|");
  function angleBetween(a, b) {
    let d = Math.abs(a.lon - b.lon);
    return d > 180 ? 360 - d : d;
  }
  function hasAspect(a, b, target, orb) {
    return Math.abs(angleBetween(a, b) - target) <= orb;
  }
  const bySign = {};
  for (const p of main) (bySign[p.sign.name] || (bySign[p.sign.name] = [])).push(p);
  for (const [sign, list] of Object.entries(bySign)) {
    if (list.length >= 3) {
      const sorted = list.slice().sort((a, b) => a.lon - b.lon);
      const k = keyOf(sorted, "Stellium");
      if (!seen.has(k)) {
        seen.add(k);
        patterns.push({
          type: "Stellium", symbol: "✦", color: "#E8C170",
          description: "A cluster of " + list.length + " planets in " + sign + " — a concentrated focus of energy in your chart.",
          planets: sorted.map((p) => p.name), sign
        });
      }
    }
  }
  for (let i = 0; i < main.length; i++) {
    for (let j = i + 1; j < main.length; j++) {
      if (!hasAspect(main[i], main[j], 120, 8)) continue;
      for (let k = j + 1; k < main.length; k++) {
        if (hasAspect(main[i], main[k], 120, 8) && hasAspect(main[j], main[k], 120, 8)) {
          const trio = [main[i], main[j], main[k]];
          const key = keyOf(trio, "GrandTrine");
          if (seen.has(key)) continue;
          seen.add(key);
          patterns.push({
            type: "Grand Trine", symbol: "△", color: "#65E6A5",
            description: "A closed triangle of harmony — natural talent that flows without effort, sometimes too easily.",
            planets: trio.map((p) => p.name), element: main[i].sign.element
          });
        }
      }
    }
  }
  for (let i = 0; i < main.length; i++) {
    for (let j = i + 1; j < main.length; j++) {
      if (!hasAspect(main[i], main[j], 180, 8)) continue;
      for (let k = 0; k < main.length; k++) {
        if (k === i || k === j) continue;
        if (hasAspect(main[i], main[k], 90, 6) && hasAspect(main[j], main[k], 90, 6)) {
          const trio = [main[i], main[j], main[k]];
          const key = keyOf(trio, "TSquare");
          if (seen.has(key)) continue;
          seen.add(key);
          patterns.push({
            type: "T-Square", symbol: "□", color: "#FF6B81",
            description: "A dynamic tension — the two opposing planets discharge through " + main[k].name + ", your point of action.",
            planets: trio.map((p) => p.name), apex: main[k].name
          });
        }
      }
    }
  }
  for (let i = 0; i < main.length; i++) {
    for (let j = i + 1; j < main.length; j++) {
      if (!hasAspect(main[i], main[j], 60, 4)) continue;
      for (let k = 0; k < main.length; k++) {
        if (k === i || k === j) continue;
        if (hasAspect(main[i], main[k], 150, 3) && hasAspect(main[j], main[k], 150, 3)) {
          const trio = [main[i], main[j], main[k]];
          const key = keyOf(trio, "Yod");
          if (seen.has(key)) continue;
          seen.add(key);
          patterns.push({
            type: "Yod", symbol: "⚻", color: "#9B7BFF",
            description: "A finger of fate pointing at " + main[k].name + " — a fated-feeling pressure that pushes you toward a specific purpose.",
            planets: trio.map((p) => p.name), apex: main[k].name
          });
        }
      }
    }
  }
  return patterns;
}
function calculateChart(input) {
  const { year, month, day, hourUT, latitude, longitude, unknownTime, houseSystem } = input;
  const jd = julianDay(year, month, day, hourUT);
  const sunLon  = sunLongitude(jd);
  const moonLon = moonFull(jd).lon;
  const sunSign = SIGNS[Math.floor(sunLon / 30)];
  const moonSign = SIGNS[Math.floor(moonLon / 30)];
  let risingSign = null, risingLon = null, mcLon = null, vertexLon = null, pofLon = null, cusps = null;
  if (!unknownTime) {
    risingLon = ascendantLongitude(jd, latitude, longitude);
    mcLon = mcLongitude(jd, longitude);
    vertexLon = vertexLongitude(jd, latitude, longitude);
    risingSign = SIGNS[Math.floor(risingLon / 30)];
    pofLon = partOfFortune(jd, latitude, longitude, sunLon, moonLon, risingLon);
    const system = houseSystem || "whole";
    if (system === "placidus") {
      cusps = placidusCusps(jd, latitude, longitude);
      if (!cusps) cusps = equalHouseCusps(risingLon);
    } else if (system === "equal") {
      cusps = equalHouseCusps(risingLon);
    } else {
      cusps = wholeSignCusps(risingLon);
    }
  }
  const planetLongitudes = {};
  for (const p of PLANETS) {
    if (p.key === "asc") { planetLongitudes.asc = risingLon; continue; }
    if (p.key === "mc")  { planetLongitudes.mc  = mcLon; continue; }
    if (p.key === "vertex") { planetLongitudes.vertex = vertexLon; continue; }
    if (p.key === "pof") { planetLongitudes.pof = pofLon; continue; }
    if (p.key === "moon") { planetLongitudes.moon = moonLon; continue; }
    planetLongitudes[p.key] = geocentricPlanetLon(p.key, jd);
  }
  const planetList = [];
  for (const p of PLANETS) {
    const lon = planetLongitudes[p.key];
    if (lon === null || lon === undefined) continue;
    const sign = SIGNS[Math.floor(lon / 30)];
    const degree = lon % 30;
    const house = cusps ? houseOfLongitude(lon, cusps) : null;
    const retro = !p.isPoint || p.key === "node" ? isRetrograde(p.key, jd) : false;
    planetList.push({
      key: p.key, name: p.name, glyph: p.glyph, color: p.color,
      lon, sign, degree, house, isPoint: p.isPoint, retrograde: retro,
      optional: !!p.optional, requiresTime: !!p.requiresTime, chiron: !!p.chiron
    });
  }
  const aspectPoints = planetList
    .filter((p) => p.key !== "asc" && p.key !== "mc" && p.key !== "vertex")
    .map((p) => ({ key: p.key, name: p.name, lon: p.lon }));
  const aspects = computeAspects(aspectPoints);
  const patterns = findPatterns(planetList);
  return {
    sun: sunSign, moon: moonSign, rising: risingSign,
    degrees: {
      sun: sunLon % 30,
      moon: moonLon % 30,
      rising: risingLon === null ? null : risingLon % 30
    },
    raw: { sun: sunLon, moon: moonLon, rising: risingLon, mc: mcLon, jd, vertex: vertexLon, pof: pofLon },
    planets: planetList, cusps, houseSystem: houseSystem || "whole",
    aspects, patterns, year
  };
}

/* ===================================================================
   3. TIMEZONE & LOCATION
   =================================================================== */

function timezoneOffsetHours(timeZone, date) {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
    const parts = dtf.formatToParts(date);
    const m = {};
    for (const p of parts) if (p.type !== "literal") m[p.type] = p.value;
    const asUTC = Date.UTC(+m.year, +m.month - 1, +m.day, +m.hour, +m.minute, +m.second);
    return (asUTC - date.getTime()) / 3600000;
  } catch (e) { return 0; }
}
function wallTimeInZone(ms, timeZone) {
  try {
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    });
    const parts = dtf.formatToParts(new Date(ms));
    const m = {};
    for (const p of parts) if (p.type !== "literal") m[p.type] = p.value;
    return { y: +m.year, mo: +m.month, d: +m.day, h: +m.hour, mi: +m.minute };
  } catch (e) { return null; }
}
function detectDSTAmbiguity(year, month, day, hour, minute, timeZone) {
  try {
    const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    const offBefore = timezoneOffsetHours(timeZone, new Date(guessMs - 6 * 3600000));
    const offAfter  = timezoneOffsetHours(timeZone, new Date(guessMs + 6 * 3600000));
    const cand1 = guessMs - offBefore * 3600000;
    const cand2 = guessMs - offAfter  * 3600000;
    const wall1 = wallTimeInZone(cand1, timeZone);
    const wall2 = wallTimeInZone(cand2, timeZone);
    const matches = (w) => w && w.y === year && w.mo === month && w.d === day && w.h === hour && w.mi === minute;
    const m1 = matches(wall1), m2 = matches(wall2);
    if (m1 && m2 && Math.abs(offBefore - offAfter) > 0.01) {
      return { type: "ambiguous", offsets: [offBefore, offAfter] };
    }
    if (!m1 && !m2 && Math.abs(offBefore - offAfter) > 0.01) {
      return { type: "nonexistent", before: offBefore, after: offAfter };
    }
    const off = m1 ? offBefore : offAfter;
    return { type: "ok", offset: off };
  } catch (e) { return { type: "ok", offset: 0 }; }
}
function localToUTC(year, month, day, hour, minute, timeZone, forcedOffset) {
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  if (typeof forcedOffset === "number") {
    return { ms: guessMs - forcedOffset * 3600000, offsetHours: forcedOffset };
  }
  const off1 = timezoneOffsetHours(timeZone, new Date(guessMs));
  const t1 = guessMs - off1 * 3600000;
  const off2 = timezoneOffsetHours(timeZone, new Date(t1));
  return { ms: guessMs - off2 * 3600000, offsetHours: off2 };
}
function normalise(str) {
  return String(str || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function findCity(query) {
  const q = normalise(query);
  if (!q) return null;
  for (const city of CITIES) if (normalise(city.n + " " + city.c) === q) return city;
  for (const city of CITIES) if (normalise(city.n) === q) return city;
  for (const city of CITIES) if (normalise(city.n).startsWith(q)) return city;
  const tokens = q.split(" ").filter(Boolean);
  if (tokens.length) {
    for (const city of CITIES) {
      const hay = normalise(city.n + " " + city.c);
      if (tokens.every((t) => hay.includes(t))) return city;
    }
  }
  return null;
}
const GEO_CACHE_KEY = "cbt_geo_cache_v1";
function loadGeoCache() {
  try { const raw = localStorage.getItem(GEO_CACHE_KEY); return raw ? JSON.parse(raw) : {}; }
  catch (e) { return {}; }
}
function saveGeoCache(cache) {
  try { localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
}
function cacheGeocode(query, city) {
  const key = normalise(query);
  if (!key) return;
  const cache = loadGeoCache();
  cache[key] = city;
  const keys = Object.keys(cache);
  if (keys.length > 200) for (let i = 0; i < 50; i++) delete cache[keys[i]];
  saveGeoCache(cache);
}
function getCachedGeocode(query) {
  const key = normalise(query);
  if (!key) return null;
  return loadGeoCache()[key] || null;
}
async function geocodeOnline(query, signal) {
  const trimmed = String(query || "").trim();
  if (trimmed.length < 2) return null;
  const url = "https://geocoding-api.open-meteo.com/v1/search?" +
    "name=" + encodeURIComponent(trimmed) + "&count=5&language=en&format=json";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);
  const onAbort = () => controller.abort();
  if (signal) signal.addEventListener("abort", onAbort);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.results) || data.results.length === 0) return null;
    const best = data.results[0];
    const city = { n: best.name, c: best.country || best.admin1 || "", lat: best.latitude, lon: best.longitude, tz: best.timezone || "UTC", fromOnline: true };
    cacheGeocode(trimmed, city);
    return city;
  } catch (e) {
    if (e && e.name === "AbortError") return null;
    console.warn("Online geocoding failed:", e);
    return null;
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}
async function findCityAsync(query, signal) {
  const local = findCity(query);
  if (local) return local;
  const cached = getCachedGeocode(query);
  if (cached) return cached;
  return await geocodeOnline(query, signal);
}

/* ===================================================================
   2. RARITY MODEL & CELEBRITY DATABASE (data + pure helpers)
   =================================================================== */
/* ===================================================================
   7. RARITY & CELEBRITY MATCHES
   =================================================================== */

const SUN_FREQ = {
  Aries:0.0825, Taurus:0.0835, Gemini:0.0830, Cancer:0.0850, Leo:0.0880, Virgo:0.0870,
  Libra:0.0855, Scorpio:0.0830, Sagittarius:0.0805, Capricorn:0.0800, Aquarius:0.0805, Pisces:0.0815
};
const MOON_FREQ = { Aries:0.0833, Taurus:0.0833, Gemini:0.0833, Cancer:0.0833, Leo:0.0833, Virgo:0.0833, Libra:0.0833, Scorpio:0.0833, Sagittarius:0.0833, Capricorn:0.0833, Aquarius:0.0833, Pisces:0.0833 };
const RISING_FREQ = { Aries:0.0833, Taurus:0.0833, Gemini:0.0833, Cancer:0.0833, Leo:0.0833, Virgo:0.0833, Libra:0.0833, Scorpio:0.0833, Sagittarius:0.0833, Capricorn:0.0833, Aquarius:0.0833, Pisces:0.0833 };

const CELEBRITIES = [
  { name:"Albert Einstein",        sun:"Pisces",      moon:"Sagittarius", rising:"Cancer",      note:"Physicist" },
  { name:"Frida Kahlo",            sun:"Cancer",      moon:"Scorpio",     rising:"Leo",         note:"Painter" },
  { name:"David Bowie",            sun:"Capricorn",   moon:"Leo",         rising:"Leo",         note:"Musician" },
  { name:"Freddie Mercury",        sun:"Virgo",       moon:"Sagittarius", rising:"Virgo",       note:"Musician" },
  { name:"Prince",                 sun:"Gemini",      moon:"Libra",       rising:"Scorpio",     note:"Musician" },
  { name:"John Lennon",            sun:"Libra",       moon:"Aquarius",    rising:"Aquarius",    note:"Musician" },
  { name:"Paul McCartney",         sun:"Gemini",      moon:"Leo",         rising:"Leo",         note:"Musician" },
  { name:"Jimi Hendrix",           sun:"Sagittarius", moon:"Cancer",      rising:"Libra",       note:"Musician" },
  { name:"Jim Morrison",           sun:"Sagittarius", moon:"Capricorn",   rising:"Libra",       note:"Musician" },
  { name:"Kurt Cobain",            sun:"Pisces",      moon:"Cancer",      rising:"Libra",       note:"Musician" },
  { name:"Amy Winehouse",          sun:"Virgo",       moon:"Libra",       rising:"Scorpio",     note:"Musician" },
  { name:"Whitney Houston",        sun:"Leo",         moon:"Pisces",      rising:"Gemini",      note:"Musician" },
  { name:"Michael Jackson",        sun:"Virgo",       moon:"Pisces",      rising:"Aquarius",    note:"Musician" },
  { name:"Madonna",                sun:"Leo",         moon:"Virgo",       rising:"Virgo",       note:"Musician" },
  { name:"Beyoncé",                sun:"Virgo",       moon:"Libra",       rising:"Scorpio",     note:"Musician" },
  { name:"Lady Gaga",              sun:"Aries",       moon:"Scorpio",     rising:"Scorpio",     note:"Musician" },
  { name:"Taylor Swift",           sun:"Sagittarius", moon:"Cancer",      rising:"Scorpio",     note:"Musician" },
  { name:"Adele",                  sun:"Taurus",      moon:"Cancer",      rising:"Scorpio",     note:"Musician" },
  { name:"Rihanna",                sun:"Pisces",      moon:"Aries",       rising:"Cancer",      note:"Musician" },
  { name:"Drake",                  sun:"Scorpio",     moon:"Gemini",      rising:"Leo",         note:"Musician" },
  { name:"Kanye West",             sun:"Gemini",      moon:"Aries",       rising:"Sagittarius", note:"Musician" },
  { name:"Ariana Grande",          sun:"Cancer",      moon:"Capricorn",   rising:"Scorpio",     note:"Musician" },
  { name:"Justin Bieber",          sun:"Pisces",      moon:"Aquarius",    rising:"Scorpio",     note:"Musician" },
  { name:"Selena Gomez",           sun:"Cancer",      moon:"Aquarius",    rising:"Scorpio",     note:"Musician" },
  { name:"Miley Cyrus",            sun:"Sagittarius", moon:"Leo",         rising:"Scorpio",     note:"Musician" },
  { name:"Billie Eilish",          sun:"Sagittarius", moon:"Pisces",      rising:"Scorpio",     note:"Musician" },
  { name:"Marilyn Monroe",         sun:"Gemini",      moon:"Aquarius",    rising:"Leo",         note:"Actor" },
  { name:"Audrey Hepburn",         sun:"Taurus",      moon:"Aquarius",    rising:"Gemini",      note:"Actor" },
  { name:"Grace Kelly",            sun:"Scorpio",     moon:"Leo",         rising:"Gemini",      note:"Actor" },
  { name:"Leonardo DiCaprio",      sun:"Scorpio",     moon:"Virgo",       rising:"Libra",       note:"Actor" },
  { name:"Meryl Streep",           sun:"Cancer",      moon:"Aries",       rising:"Scorpio",     note:"Actor" },
  { name:"Tom Hanks",              sun:"Cancer",      moon:"Capricorn",   rising:"Leo",         note:"Actor" },
  { name:"Keanu Reeves",           sun:"Virgo",       moon:"Sagittarius", rising:"Scorpio",     note:"Actor" },
  { name:"Robert Downey Jr.",      sun:"Aries",       moon:"Sagittarius", rising:"Cancer",      note:"Actor" },
  { name:"Angelina Jolie",         sun:"Gemini",      moon:"Aries",       rising:"Leo",         note:"Actor" },
  { name:"Princess Diana",         sun:"Cancer",      moon:"Aquarius",    rising:"Sagittarius", note:"Royal" },
  { name:"Barack Obama",           sun:"Leo",         moon:"Gemini",      rising:"Aquarius",    note:"President" },
  { name:"Oprah Winfrey",          sun:"Aquarius",    moon:"Sagittarius", rising:"Scorpio",     note:"Host" },
  { name:"Steve Jobs",             sun:"Pisces",      moon:"Aries",       rising:"Virgo",       note:"Entrepreneur" },
  { name:"Elon Musk",              sun:"Cancer",      moon:"Virgo",       rising:"Virgo",       note:"Entrepreneur" },
  { name:"Bill Gates",             sun:"Scorpio",     moon:"Aries",       rising:"Virgo",       note:"Entrepreneur" },
  { name:"Warren Buffett",         sun:"Virgo",       moon:"Pisces",      rising:"Scorpio",     note:"Investor" },
  { name:"John F. Kennedy",        sun:"Gemini",      moon:"Virgo",       rising:"Libra",       note:"President" },
  { name:"Nelson Mandela",         sun:"Cancer",      moon:"Scorpio",     rising:"Aries",       note:"Statesman" },
  { name:"Mahatma Gandhi",         sun:"Libra",       moon:"Leo",         rising:"Scorpio",     note:"Activist" },
  { name:"Martin Luther King Jr.", sun:"Capricorn",   moon:"Pisces",      rising:"Cancer",      note:"Activist" },
  { name:"Malala Yousafzai",       sun:"Cancer",      moon:"Leo",         rising:"Virgo",       note:"Activist" },
  { name:"Coco Chanel",            sun:"Leo",         moon:"Gemini",      rising:"Scorpio",     note:"Designer" },
  { name:"F. Scott Fitzgerald",    sun:"Libra",       moon:"Scorpio",     rising:"Scorpio",     note:"Writer" },
  { name:"Ernest Hemingway",       sun:"Cancer",      moon:"Leo",         rising:"Libra",       note:"Writer" },
  { name:"J.R.R. Tolkien",         sun:"Capricorn",   moon:"Leo",         rising:"Scorpio",     note:"Writer" },
  { name:"Mozart",                 sun:"Aquarius",    moon:"Virgo",       rising:"Scorpio",     note:"Composer" },
  { name:"Beethoven",              sun:"Sagittarius", moon:"Scorpio",     rising:"Scorpio",     note:"Composer" },
  { name:"Leonardo da Vinci",      sun:"Taurus",      moon:"Pisces",      rising:"Aries",       note:"Polymath" },
  { name:"Napoleon",               sun:"Leo",         moon:"Libra",       rising:"Scorpio",     note:"Emperor" }
];

function computeRarity(chart) {
  if (!chart || !chart.sun || !chart.moon) return null;
  const fSun = SUN_FREQ[chart.sun.name] || 1/12;
  const fMoon = MOON_FREQ[chart.moon.name] || 1/12;
  const fRising = chart.rising ? (RISING_FREQ[chart.rising.name] || 1/12) : 1;
  const probability = fSun * fMoon * fRising;
  const oneIn = Math.max(1, Math.round(1 / probability));
  let tier;
  if (oneIn >= 100000)      tier = { name:"Legendary", color:"#9B7BFF", label:"1 in 100,000+" };
  else if (oneIn >= 20000)  tier = { name:"Epic",      color:"#FF7AC8", label:"1 in 20,000+" };
  else if (oneIn >= 2000)   tier = { name:"Rare",      color:"#F5C76B", label:"1 in 2,000+" };
  else if (oneIn >= 800)    tier = { name:"Uncommon",  color:"#65E6A5", label:"1 in 800+" };
  else                      tier = { name:"Common",    color:"#8ED1FC", label:"Common combination" };
  return { oneIn, probability, tier };
}
function findCelebrityMatches(sun, moon, rising, max) {
  const matches = [];
  for (const c of CELEBRITIES) {
    const same = [c.sun === sun, c.moon === moon, rising ? c.rising === rising : false];
    const score = same.filter(Boolean).length;
    if (score >= 2) matches.push({ celeb: c, score });
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, max || 6);
}

/* ===================================================================
   3. SYNASTRY SCORING MODEL (data + pure helpers)
   =================================================================== */
const SYNASTRY_CATEGORIES = {
  romance: { label: "Romance", color: "#FF7AC8", pairs: [
    { a:"sun", b:"moon", w:1.0 }, { a:"moon", b:"moon", w:0.9 },
    { a:"venus", b:"moon", w:1.0 }, { a:"venus", b:"venus", w:1.0 },
    { a:"venus", b:"mars", w:1.2 }, { a:"sun", b:"venus", w:0.8 },
    { a:"moon", b:"venus", w:0.9 }
  ]},
  communication: { label: "Communication", color: "#5DD6FF", pairs: [
    { a:"mercury", b:"mercury", w:1.2 }, { a:"mercury", b:"moon", w:0.9 },
    { a:"mercury", b:"sun", w:0.8 }, { a:"mercury", b:"venus", w:0.7 },
    { a:"mercury", b:"mars", w:0.7 }
  ]},
  chemistry: { label: "Chemistry", color: "#FFB347", pairs: [
    { a:"venus", b:"mars", w:1.4 }, { a:"mars", b:"mars", w:0.8 },
    { a:"sun", b:"mars", w:0.8 }, { a:"moon", b:"mars", w:0.7 },
    { a:"sun", b:"sun", w:0.6 }
  ]},
  trust: { label: "Trust", color: "#65E6A5", pairs: [
    { a:"moon", b:"moon", w:1.1 }, { a:"moon", b:"saturn", w:1.0 },
    { a:"saturn", b:"saturn", w:0.7 }, { a:"sun", b:"saturn", w:0.8 },
    { a:"mercury", b:"saturn", w:0.6 }
  ]},
  longterm: { label: "Long-term", color: "#9B7BFF", pairs: [
    { a:"sun", b:"saturn", w:1.0 }, { a:"moon", b:"saturn", w:1.1 },
    { a:"venus", b:"saturn", w:0.9 }, { a:"jupiter", b:"jupiter", w:0.8 },
    { a:"saturn", b:"saturn", w:1.0 }, { a:"sun", b:"mc", w:0.7 },
    { a:"moon", b:"mc", w:0.6 }
  ]}
};
const ASPECT_SCORE = { Conjunction: 4, Sextile: 5, Trine: 7, Square: -5, Opposition: -4 };

function planetLonMap(chart) {
  const map = {};
  for (const p of chart.planets) map[p.key] = p.lon;
  return map;
}
function crossAspects(chartA, chartB) {
  const lonA = planetLonMap(chartA);
  const lonB = planetLonMap(chartB);
  const keys = ["sun","moon","mercury","venus","mars","jupiter","saturn","uranus","neptune","pluto","asc","mc"];
  const out = [];
  for (const a of keys) {
    if (lonA[a] === undefined || lonA[a] === null) continue;
    for (const b of keys) {
      if (lonB[b] === undefined || lonB[b] === null) continue;
      let diff = Math.abs(lonA[a] - lonB[b]);
      if (diff > 180) diff = 360 - diff;
      for (const asp of ASPECTS) {
        const orb = Math.abs(diff - asp.angle);
        if (orb <= asp.orb) {
          out.push({ a, b, aspect: asp.name, symbol: asp.symbol, color: asp.color, angle: asp.angle, orb, exact: diff });
        }
      }
    }
  }
  return out;
}
function scoreCategory(category, aspects) {
  let sum = 0, weight = 0;
  for (const asp of aspects) {
    for (const pair of category.pairs) {
      if ((asp.a === pair.a && asp.b === pair.b) || (asp.a === pair.b && asp.b === pair.a)) {
        const base = ASPECT_SCORE[asp.aspect] || 0;
        const orbFactor = Math.max(0.2, 1 - asp.orb / 8);
        sum += base * pair.w * orbFactor;
        weight += pair.w * 7;
      }
    }
  }
  if (weight === 0) return 50;
  const pct = 50 + (sum / weight) * 50;
  return Math.max(0, Math.min(100, Math.round(pct)));
}
function overallSynastry(chartA, chartB) {
  const aspects = crossAspects(chartA, chartB);
  const scores = {};
  for (const [key, cat] of Object.entries(SYNASTRY_CATEGORIES)) {
    scores[key] = scoreCategory(cat, aspects);
  }
  const weights = { romance:1.1, communication:1.0, chemistry:1.2, trust:1.0, longterm:0.9 };
  let wsum = 0, total = 0;
  for (const [k, v] of Object.entries(scores)) {
    const w = weights[k] || 1;
    wsum += w; total += v * w;
  }
  const overall = Math.round(total / wsum);
  const strong = aspects
    .map((a) => ({ ...a, score: ASPECT_SCORE[a.aspect] || 0 }))
    .filter((a) => a.score > 0)
    .sort((a, b) => (b.score - b.orb) - (a.score - a.orb))
    .slice(0, 4);
  const growth = aspects
    .map((a) => ({ ...a, score: ASPECT_SCORE[a.aspect] || 0 }))
    .filter((a) => a.score < 0)
    .sort((a, b) => (a.score + a.orb) - (b.score + b.orb))
    .slice(0, 4);
  return { scores, overall, strong, growth, allAspects: aspects };
}
function planetDisplayName(key) {
  const p = PLANET_BY_KEY[key];
  return p ? p.name : key;
}
function describeOverall(score) {
  if (score >= 85) return "An extraordinarily harmonious chart pairing. The natural flow between these two charts is rare and easy — a relationship that tends to feel effortless in the ways that matter most.";
  if (score >= 70) return "A strong, supportive pairing with plenty of natural ease. The friction that exists is productive rather than destructive, and the connection tends to deepen over time.";
  if (score >= 55) return "A balanced pairing with real chemistry and real challenges. This is the kind of connection that grows through honest work — it rewards effort.";
  if (score >= 40) return "A pairing with meaningful tension and meaningful attraction. This connection will teach both people something, but it asks for patience and self-awareness.";
  return "A challenging pairing that is not without its gifts. The friction here is significant, and the relationship works best when both people respect their differences rather than trying to erase them.";
}
function aspectReading(a, b, aspectType, positive) {
  const readings = {
    "sun-moon": { Conjunction:"Strong identity–emotion bond; you feel each other's moods.", Trine:"Easy harmony between who you are and what you need.", Sextile:"Warm, playful connection with emotional ease.", Square:"Your core selves pull in different directions — growth through friction.", Opposition:"You balance each other, but the tension is real." },
    "moon-moon": { Conjunction:"Emotional wavelengths match almost instantly.", Trine:"Deep emotional understanding without effort.", Sextile:"Comfortable emotional companionship.", Square:"Different emotional needs — be patient with each other's pace.", Opposition:"You feel things on opposite cycles; empathy bridges the gap." },
    "venus-mars": { Conjunction:"Magnetic attraction with strong physical chemistry.", Trine:"Natural, easy romance; attraction and action align.", Sextile:"Playful, warm romantic energy.", Square:"Strong attraction but mismatched rhythm — sparks and friction.", Opposition:"Classic opposites-attract dynamic; powerful but volatile." },
    "venus-venus": { Conjunction:"You value the same things and enjoy the same pleasures.", Trine:"Shared taste and easy affection.", Sextile:"Warm, harmonious aesthetic alignment.", Square:"Different love languages; learn each other's.", Opposition:"You attract through contrast; find middle ground." },
    "sun-venus": { Conjunction:"You genuinely like and enjoy each other.", Trine:"Affection flows naturally.", Sextile:"Warm, generous appreciation.", Square:"Different ways of showing care; don't assume.", Opposition:"You complete each other's aesthetic but need balance." },
    "venus-moon": { Conjunction:"Deep affection and emotional warmth.", Trine:"Tender, nurturing romance.", Sextile:"Comfortable intimacy.", Square:"Affection styles clash; talk about needs.", Opposition:"You nurture each other differently — awareness helps." },
    "mercury-mercury": { Conjunction:"You think and speak alike — easy conversation.", Trine:"Ideas flow effortlessly between you.", Sextile:"Playful, curious mental rapport.", Square:"You argue your points differently; slow down and listen.", Opposition:"You think from opposite angles; great for debate, hard for agreement." },
    "mercury-moon": { Conjunction:"You talk about feelings with unusual ease.", Trine:"Emotional conversations feel natural.", Sextile:"Warm, easy emotional communication.", Square:"You process feelings in different languages.", Opposition:"You express emotion in opposing ways; translate, don't judge." },
    "sun-sun": { Conjunction:"Similar core identities — you understand each other's drive.", Trine:"Your purposes align naturally.", Sextile:"Easy mutual respect and shared goals.", Square:"Ego friction; different visions of self.", Opposition:"You balance each other's identity, sometimes by clashing." },
    "moon-saturn": { Conjunction:"Emotional depth with a tendency to feel heavy together.", Trine:"Steady, dependable emotional support.", Sextile:"Reliable care and quiet commitment.", Square:"Emotional coldness can creep in; warmth needs to be intentional.", Opposition:"One wants to hold on, one wants space — learn the balance." },
    "sun-saturn": { Conjunction:"Serious, committed, sometimes heavy.", Trine:"Respect and structure support the relationship.", Sextile:"Responsible partnership energy.", Square:"Power dynamics and duty clash; clarify expectations.", Opposition:"One leads, one resists — find equality." },
    "saturn-saturn": { Conjunction:"Shared values around commitment and time.", Trine:"You build together with patience.", Sextile:"Reliable long-term alignment.", Square:"Different ideas about duty and pace.", Opposition:"You approach commitment differently." },
    "jupiter-jupiter": { Conjunction:"Shared optimism and belief in life.", Trine:"You grow together easily.", Sextile:"Mutual encouragement and generosity.", Square:"Different expansion styles; respect the difference.", Opposition:"One expands, one contracts — learn from the tension." }
  };
  const key = a + "-" + b;
  const altKey = b + "-" + a;
  const r = readings[key] || readings[altKey];
  if (r && r[aspectType]) return r[aspectType];
  if (positive) return "A harmonious connection between these two placements.";
  return "A challenging connection between these two placements — growth through awareness.";
}
