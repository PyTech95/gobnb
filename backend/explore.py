"""
Destination guides ("Things to do", trip planner) shown on listing pages and city pages,
like MakeMyTrip / Agoda destination info. Curated static content for popular Indian destinations.
GET /api/explore/{place}  (place = city name, slug or a full listing address)
"""
from fastapi import APIRouter, HTTPException

from growth import city_of, slugify

router = APIRouter(prefix="/api")


def _a(name, kind, note):
    return {"name": name, "kind": kind, "note": note}


GUIDES = {
    "Jaipur": {
        "tagline": "The Pink City of forts, palaces and bazaars",
        "best_time": "October to March", "ideal_days": "2–3 days",
        "airport": "Jaipur International Airport (JAI)", "rail": "Jaipur Junction (JP)",
        "food": ["Dal baati churma", "Pyaaz kachori", "Laal maas", "Ghewar"],
        "tip": "Buy the composite ticket: one pass covers Amber Fort, Hawa Mahal, Jantar Mantar and more.",
        "attractions": [
            _a("Amber Fort", "Heritage", "Hilltop fort with the Sheesh Mahal; go early to beat the crowd."),
            _a("Hawa Mahal", "Heritage", "The iconic pink facade with 953 windows; best photographed in the morning."),
            _a("City Palace", "Heritage", "Royal residence and museum in the heart of the old city."),
            _a("Jantar Mantar", "UNESCO site", "18th-century astronomical observatory with giant instruments."),
            _a("Nahargarh Fort", "Viewpoint", "Sunset views over the whole city."),
            _a("Johari & Bapu Bazaar", "Shopping", "Jewellery, block prints, mojaris and lac bangles."),
        ],
    },
    "Udaipur": {
        "tagline": "The City of Lakes, India's most romantic city",
        "best_time": "September to March", "ideal_days": "2–3 days",
        "airport": "Maharana Pratap Airport (UDR)", "rail": "Udaipur City (UDZ)",
        "food": ["Dal baati", "Mirchi bada", "Gatte ki sabzi", "Malpua"],
        "tip": "Take the evening boat ride on Lake Pichola for the palaces lit up at dusk.",
        "attractions": [
            _a("City Palace", "Heritage", "Huge palace complex on the banks of Lake Pichola."),
            _a("Lake Pichola", "Lake", "Boat rides to Jag Mandir; sunset from Ambrai Ghat."),
            _a("Sajjangarh (Monsoon Palace)", "Viewpoint", "Hilltop palace with the best sunset view."),
            _a("Bagore Ki Haveli", "Culture", "Evening Rajasthani folk dance show."),
            _a("Fateh Sagar Lake", "Lake", "Lakeside promenade, boating and street food."),
            _a("Saheliyon ki Bari", "Garden", "Fountains and lotus pools built for royal ladies."),
        ],
    },
    "Goa": {
        "tagline": "Beaches, Portuguese heritage and sunsets",
        "best_time": "November to February", "ideal_days": "3–5 days",
        "airport": "Dabolim (GOI) or Manohar International, Mopa (GOX)", "rail": "Madgaon (MAO) / Thivim (THVM)",
        "food": ["Goan fish curry", "Pork vindaloo", "Xacuti", "Bebinca"],
        "tip": "Rent a scooter for the day: North and South Goa are far apart and taxis add up.",
        "attractions": [
            _a("Baga & Calangute", "Beach", "Lively North Goa beaches with shacks and water sports."),
            _a("Palolem Beach", "Beach", "Calm crescent beach in South Goa, great for kayaking."),
            _a("Basilica of Bom Jesus", "UNESCO site", "Baroque church in Old Goa."),
            _a("Fort Aguada", "Heritage", "17th-century Portuguese fort and lighthouse."),
            _a("Fontainhas, Panaji", "Culture", "Colourful Latin quarter with old Portuguese houses."),
            _a("Dudhsagar Falls", "Nature", "Four-tiered waterfall, best just after the monsoon."),
        ],
    },
    "Manali": {
        "tagline": "Snow peaks, apple orchards and adventure",
        "best_time": "March to June (summer), December to February (snow)", "ideal_days": "3–4 days",
        "airport": "Bhuntar, Kullu (KUU)", "rail": "Joginder Nagar (nearest broad-gauge: Chandigarh)",
        "food": ["Siddu", "Trout fish", "Babru", "Mittha"],
        "tip": "Rohtang Pass needs an online permit; book it a day ahead.",
        "attractions": [
            _a("Solang Valley", "Adventure", "Paragliding, ropeway and skiing in winter."),
            _a("Hadimba Devi Temple", "Heritage", "Wooden pagoda temple in a cedar forest."),
            _a("Old Manali", "Culture", "Cafes, music and riverside walks."),
            _a("Atal Tunnel & Sissu", "Viewpoint", "Drive under the Pir Panjal to Lahaul's waterfalls."),
            _a("Jogini Waterfall", "Nature", "Short trek from Vashisht village."),
            _a("Mall Road", "Shopping", "Woollens, Kullu shawls and local food."),
        ],
    },
    "Alappuzha": {
        "tagline": "Venice of the East: backwaters and houseboats",
        "best_time": "November to February", "ideal_days": "1–2 days",
        "airport": "Cochin International (COK)", "rail": "Alappuzha (ALLP)",
        "food": ["Karimeen pollichathu", "Appam & stew", "Kappa meen curry", "Payasam"],
        "tip": "A day cruise on a shikara boat shows the narrow canals houseboats can't reach.",
        "attractions": [
            _a("Backwater houseboat cruise", "Experience", "Overnight or day cruise through Vembanad Lake."),
            _a("Alappuzha Beach", "Beach", "Old pier and lighthouse at sunset."),
            _a("Marari Beach", "Beach", "Quiet fishing-village beach nearby."),
            _a("Kumarakom Bird Sanctuary", "Nature", "Migratory birds on the lake's eastern shore."),
            _a("Pathiramanal Island", "Nature", "Small island reachable only by boat."),
            _a("Ambalappuzha Temple", "Heritage", "Famous for its sweet palpayasam offering."),
        ],
    },
    "Coorg": {
        "tagline": "The Scotland of India: coffee estates and misty hills",
        "best_time": "October to March", "ideal_days": "2–3 days",
        "airport": "Mangaluru (IXE) or Kannur (CNN)", "rail": "Mysuru Junction (MYS)",
        "food": ["Pandi curry", "Kadambuttu", "Noolputtu", "Coorg coffee"],
        "tip": "Book a coffee plantation walk: many estates offer tastings in the morning.",
        "attractions": [
            _a("Abbey Falls", "Nature", "Waterfall inside a coffee and spice estate."),
            _a("Raja's Seat", "Viewpoint", "Sunset garden over the valleys in Madikeri."),
            _a("Dubare Elephant Camp", "Experience", "Watch elephants bathe by the Kaveri river."),
            _a("Namdroling Monastery", "Culture", "Golden Temple of the Tibetan settlement at Bylakuppe."),
            _a("Mandalpatti", "Adventure", "Jeep ride to a peak above the clouds."),
            _a("Talakaveri", "Heritage", "Source of the Kaveri river."),
        ],
    },
    "Rishikesh": {
        "tagline": "Yoga capital of the world on the Ganga",
        "best_time": "September to November, February to May", "ideal_days": "2–3 days",
        "airport": "Jolly Grant, Dehradun (DED)", "rail": "Yog Nagari Rishikesh (YNRK)",
        "food": ["Aloo puri", "Chotiwala thali", "Cafe-style Israeli food", "Lassi"],
        "tip": "River rafting season is roughly September to June; it is closed in the monsoon.",
        "attractions": [
            _a("Ganga Aarti at Triveni Ghat", "Culture", "Evening aarti with lamps on the river."),
            _a("Laxman Jhula & Ram Jhula", "Heritage", "Iconic suspension bridges over the Ganga."),
            _a("White-water rafting, Shivpuri", "Adventure", "Grade II–IV rapids for beginners and pros."),
            _a("Beatles Ashram", "Culture", "Graffiti-covered ruins of Maharishi's ashram."),
            _a("Neer Garh Waterfall", "Nature", "Short hike to a series of pools."),
            _a("Parmarth Niketan", "Wellness", "Yoga classes and the famous evening aarti."),
        ],
    },
    "Mumbai": {
        "tagline": "The city that never sleeps",
        "best_time": "November to February", "ideal_days": "2–3 days",
        "airport": "Chhatrapati Shivaji Maharaj International (BOM)", "rail": "CSMT / Mumbai Central",
        "food": ["Vada pav", "Pav bhaji", "Bombay sandwich", "Bun maska & chai"],
        "tip": "Local trains are the fastest way across the city; avoid them in rush hour with luggage.",
        "attractions": [
            _a("Gateway of India", "Heritage", "Harbour arch; ferries leave for Elephanta Caves."),
            _a("Marine Drive", "Viewpoint", "The Queen's Necklace at night."),
            _a("Bandstand & Bandra Fort", "Viewpoint", "Sea views and celebrity homes in Bandra."),
            _a("Chhatrapati Shivaji Terminus", "UNESCO site", "Victorian Gothic railway station."),
            _a("Elephanta Caves", "UNESCO site", "Rock-cut cave temples an hour away by ferry."),
            _a("Colaba Causeway", "Shopping", "Street shopping, cafes and art galleries."),
        ],
    },
    "Delhi": {
        "tagline": "Mughal monuments, markets and street food",
        "best_time": "October to March", "ideal_days": "2–3 days",
        "airport": "Indira Gandhi International (DEL)", "rail": "New Delhi (NDLS)",
        "food": ["Chole bhature", "Parathas of Paranthe Wali Gali", "Butter chicken", "Daulat ki chaat"],
        "tip": "The Delhi Metro reaches almost every sight and is the easiest way around.",
        "attractions": [
            _a("Red Fort", "UNESCO site", "Mughal fort in Old Delhi; light and sound show in the evening."),
            _a("Qutub Minar", "UNESCO site", "73-metre minaret from the 12th century."),
            _a("Humayun's Tomb", "UNESCO site", "The garden tomb that inspired the Taj Mahal."),
            _a("India Gate & Kartavya Path", "Heritage", "Evening walk and street food."),
            _a("Chandni Chowk", "Food", "Old Delhi lanes for food and shopping."),
            _a("Lotus Temple", "Culture", "Lotus-shaped Bahá'í house of worship."),
        ],
    },
    "Shimla": {
        "tagline": "The colonial summer capital in the Himalayas",
        "best_time": "March to June, December to January for snow", "ideal_days": "2–3 days",
        "airport": "Jubbarhatti (SLV) or Chandigarh (IXC)", "rail": "Shimla (SML) via Kalka toy train",
        "food": ["Chana madra", "Siddu", "Tudkiya bhath", "Babru"],
        "tip": "Ride the UNESCO Kalka–Shimla toy train at least one way.",
        "attractions": [
            _a("The Ridge & Mall Road", "Heritage", "Colonial buildings, Christ Church and cafes."),
            _a("Jakhu Temple", "Viewpoint", "Hanuman temple on Shimla's highest peak."),
            _a("Kufri", "Adventure", "Snow activities and yak rides in winter."),
            _a("Viceregal Lodge", "Heritage", "Grand British-era building with guided tours."),
            _a("Chadwick Falls", "Nature", "Waterfall in a pine forest, best after rains."),
            _a("Kalka–Shimla Railway", "UNESCO site", "Toy train through 100+ tunnels."),
        ],
    },
    "Bengaluru": {
        "tagline": "Garden city, cafes and craft beer",
        "best_time": "All year, best October to February", "ideal_days": "2 days",
        "airport": "Kempegowda International (BLR)", "rail": "KSR Bengaluru (SBC)",
        "food": ["Masala dosa", "Bisi bele bath", "Filter coffee", "Donne biryani"],
        "tip": "Nandi Hills sunrise is a favourite early-morning drive (about 60 km).",
        "attractions": [
            _a("Lalbagh Botanical Garden", "Garden", "Glass house and century-old trees."),
            _a("Cubbon Park", "Garden", "Green lung of the city, great for morning walks."),
            _a("Bangalore Palace", "Heritage", "Tudor-style palace with audio tours."),
            _a("Nandi Hills", "Viewpoint", "Sunrise above the clouds."),
            _a("Church Street & Indiranagar", "Food", "Cafes, breweries and bookshops."),
            _a("Tipu Sultan's Summer Palace", "Heritage", "Teak palace in the old fort area."),
        ],
    },
    "Varanasi": {
        "tagline": "The spiritual capital on the ghats of the Ganga",
        "best_time": "October to March", "ideal_days": "2 days",
        "airport": "Lal Bahadur Shastri (VNS)", "rail": "Varanasi Junction (BSB)",
        "food": ["Kachori sabzi", "Banarasi paan", "Malaiyyo", "Tamatar chaat"],
        "tip": "Take a sunrise boat ride from Assi to Manikarnika ghat.",
        "attractions": [
            _a("Ganga Aarti, Dashashwamedh Ghat", "Culture", "Grand evening aarti every day."),
            _a("Kashi Vishwanath Temple", "Heritage", "One of the 12 Jyotirlingas."),
            _a("Sarnath", "Heritage", "Where the Buddha gave his first sermon."),
            _a("Sunrise boat ride", "Experience", "Ghats coming to life at dawn."),
            _a("Banaras Hindu University", "Culture", "Huge campus with Bharat Kala Bhavan museum."),
            _a("Ramnagar Fort", "Heritage", "18th-century fort across the river."),
        ],
    },
    "Munnar": {
        "tagline": "Rolling tea gardens of the Western Ghats",
        "best_time": "September to March", "ideal_days": "2–3 days",
        "airport": "Cochin International (COK)", "rail": "Aluva (AWY)",
        "food": ["Kerala parotta & beef fry", "Puttu & kadala", "Appam", "Fresh tea"],
        "tip": "Visit Eravikulam early; entry is by timed tickets and fills up.",
        "attractions": [
            _a("Eravikulam National Park", "Nature", "Home of the Nilgiri tahr."),
            _a("Tea Museum (KDHP)", "Culture", "How tea is made, with tastings."),
            _a("Mattupetty Dam", "Lake", "Boating with hills all around."),
            _a("Top Station", "Viewpoint", "Views over the Tamil Nadu plains."),
            _a("Attukad Waterfalls", "Nature", "Falls among the tea estates."),
            _a("Kolukkumalai sunrise", "Viewpoint", "Jeep ride to one of the highest tea estates."),
        ],
    },
    "Agra": {
        "tagline": "Home of the Taj Mahal",
        "best_time": "October to March", "ideal_days": "1–2 days",
        "airport": "Agra Airport (AGR) or Delhi (DEL)", "rail": "Agra Cantt (AGC)",
        "food": ["Petha", "Bedai & jalebi", "Mughlai cuisine", "Dalmoth"],
        "tip": "The Taj Mahal is closed on Fridays; go at sunrise for the softest light.",
        "attractions": [
            _a("Taj Mahal", "UNESCO site", "One of the New Seven Wonders of the World."),
            _a("Agra Fort", "UNESCO site", "Red sandstone Mughal fort."),
            _a("Mehtab Bagh", "Viewpoint", "Sunset view of the Taj across the Yamuna."),
            _a("Fatehpur Sikri", "UNESCO site", "Akbar's abandoned capital, 40 km away."),
            _a("Itmad-ud-Daulah", "Heritage", "The 'Baby Taj' with fine inlay work."),
            _a("Kinari Bazaar", "Shopping", "Marble inlay, leather and petha."),
        ],
    },
    "Darjeeling": {
        "tagline": "Queen of the Hills: tea and Kanchenjunga views",
        "best_time": "March to May, October to December", "ideal_days": "2–3 days",
        "airport": "Bagdogra (IXB)", "rail": "New Jalpaiguri (NJP)",
        "food": ["Momos", "Thukpa", "Darjeeling tea", "Sel roti"],
        "tip": "Leave around 4 AM for Tiger Hill to see sunrise on Kanchenjunga.",
        "attractions": [
            _a("Tiger Hill", "Viewpoint", "Sunrise over Kanchenjunga."),
            _a("Darjeeling Himalayan Railway", "UNESCO site", "The famous toy train joyride."),
            _a("Happy Valley Tea Estate", "Experience", "Tea garden walk and tasting."),
            _a("Batasia Loop", "Viewpoint", "Toy train spiral with a war memorial."),
            _a("Peace Pagoda", "Culture", "Japanese Buddhist stupa."),
            _a("Padmaja Naidu Zoo", "Nature", "Red pandas and snow leopards."),
        ],
    },
    "Pondicherry": {
        "tagline": "French quarter charm by the Bay of Bengal",
        "best_time": "October to March", "ideal_days": "2 days",
        "airport": "Chennai (MAA)", "rail": "Puducherry (PDY)",
        "food": ["Creole curries", "Crepes", "Fish moilee", "Filter coffee"],
        "tip": "Rent a bicycle to explore the White Town lanes early in the morning.",
        "attractions": [
            _a("White Town", "Heritage", "Mustard-yellow French villas and bougainvillea."),
            _a("Promenade Beach", "Beach", "Evening seaside walk."),
            _a("Auroville", "Culture", "Experimental township and the golden Matrimandir."),
            _a("Paradise Beach", "Beach", "Reached by a short boat ride."),
            _a("Sri Aurobindo Ashram", "Wellness", "Peaceful ashram in the town centre."),
            _a("Basilica of the Sacred Heart", "Heritage", "Gothic church with stained glass."),
        ],
    },
}
_ALIAS = {"Alleppey": "Alappuzha", "Bangalore": "Bengaluru", "New Delhi": "Delhi", "Puducherry": "Pondicherry",
          "Madikeri": "Coorg", "Kodagu": "Coorg", "Candolim": "Goa", "Palolem": "Goa", "Calangute": "Goa",
          "Panaji": "Goa", "Baga": "Goa", "Anjuna": "Goa", "Old Manali": "Manali", "Kufri": "Shimla"}


def guide_for(place: str):
    if not place:
        return None
    by_slug = {slugify(k): k for k in GUIDES}
    key = by_slug.get(slugify(place))
    if not key:
        low = place.lower()
        for alias, real in _ALIAS.items():
            if alias.lower() in low:
                key = real
                break
    if not key:
        c = city_of(place)
        key = _ALIAS.get(c, c) if c else None
    if not key:
        low = place.lower()
        key = next((k for k in GUIDES if k.lower() in low), None)
    if key not in GUIDES:
        return None
    return {"city": key, "slug": slugify(key), **GUIDES[key]}


@router.get("/explore")
async def list_guides():
    return {"cities": [{"city": k, "slug": slugify(k), "tagline": v["tagline"], "best_time": v["best_time"]}
                       for k, v in GUIDES.items()]}


@router.get("/explore/{place}")
async def get_guide(place: str):
    g = guide_for(place)
    if not g:
        raise HTTPException(status_code=404, detail="No guide for this place yet")
    return g
