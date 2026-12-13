"""
Indian destinations for search suggestions and for the host "City" field.

Each line: Name | State | aliases (comma separated) | popularity 1-10
Aliases cover old names, common spellings and short forms people type ("blr", "simla", "bombay").
"""

_RAW = """
Goa|Goa|north goa,south goa,panaji,panjim|10
Manali|Himachal Pradesh|old manali,solang|10
Shimla|Himachal Pradesh|simla|10
Jaipur|Rajasthan|pink city,jaypur|10
Udaipur|Rajasthan|city of lakes,udaypur|9
Delhi|Delhi|new delhi,dilli,ncr|10
Mumbai|Maharashtra|bombay,bom|10
Bengaluru|Karnataka|bangalore,banglore,blr,bengalore|10
Rishikesh|Uttarakhand|rishikesh camps,hrishikesh|9
Kerala|Kerala|gods own country|9
Coorg|Karnataka|kodagu,madikeri|8
Munnar|Kerala||8
Alappuzha|Kerala|alleppey,aleppey|8
Ooty|Tamil Nadu|udhagamandalam,ootacamund|8
Kodaikanal|Tamil Nadu|kodai|7
Mussoorie|Uttarakhand|masoori,mussorie|8
Nainital|Uttarakhand|naini tal|8
Dharamshala|Himachal Pradesh|dharamsala|8
McLeod Ganj|Himachal Pradesh|mcleodganj,mcleod|7
Kasol|Himachal Pradesh|parvati valley|7
Kasauli|Himachal Pradesh||6
Dalhousie|Himachal Pradesh||6
Bir|Himachal Pradesh|bir billing|6
Spiti|Himachal Pradesh|spiti valley,kaza|6
Tirthan Valley|Himachal Pradesh|tirthan|5
Kullu|Himachal Pradesh||6
Chail|Himachal Pradesh||4
Jibhi|Himachal Pradesh||5
Leh|Ladakh|ladakh,leh ladakh|8
Srinagar|Jammu and Kashmir|kashmir|8
Gulmarg|Jammu and Kashmir||7
Pahalgam|Jammu and Kashmir||7
Sonamarg|Jammu and Kashmir||5
Jammu|Jammu and Kashmir||5
Amritsar|Punjab|golden temple|7
Chandigarh|Chandigarh||6
Jodhpur|Rajasthan|blue city|8
Jaisalmer|Rajasthan|golden city|8
Pushkar|Rajasthan||7
Mount Abu|Rajasthan|abu|6
Ranthambore|Rajasthan|sawai madhopur|6
Bikaner|Rajasthan||5
Ajmer|Rajasthan||5
Chittorgarh|Rajasthan||4
Agra|Uttar Pradesh|taj mahal|8
Varanasi|Uttar Pradesh|banaras,benares,kashi|8
Lucknow|Uttar Pradesh||6
Ayodhya|Uttar Pradesh||6
Mathura|Uttar Pradesh||5
Vrindavan|Uttar Pradesh|brindavan|6
Prayagraj|Uttar Pradesh|allahabad|5
Noida|Uttar Pradesh||6
Gurugram|Haryana|gurgaon|7
Haridwar|Uttarakhand|hardwar|7
Dehradun|Uttarakhand|doon|6
Auli|Uttarakhand||6
Jim Corbett|Uttarakhand|corbett,ramnagar|7
Lansdowne|Uttarakhand||5
Kausani|Uttarakhand||4
Chopta|Uttarakhand||5
Almora|Uttarakhand||5
Mukteshwar|Uttarakhand||5
Kedarnath|Uttarakhand||5
Darjeeling|West Bengal||8
Kolkata|West Bengal|calcutta|7
Kalimpong|West Bengal||5
Gangtok|Sikkim|sikkim|7
Pelling|Sikkim||5
Shillong|Meghalaya|meghalaya|7
Cherrapunji|Meghalaya|sohra|6
Tawang|Arunachal Pradesh||5
Kaziranga|Assam||5
Guwahati|Assam||5
Hyderabad|Telangana|hyd|7
Chennai|Tamil Nadu|madras|7
Pondicherry|Puducherry|puducherry,pondy|8
Mahabalipuram|Tamil Nadu|mamallapuram|5
Madurai|Tamil Nadu||5
Rameswaram|Tamil Nadu||5
Kanyakumari|Tamil Nadu||5
Yercaud|Tamil Nadu||4
Kochi|Kerala|cochin,fort kochi|7
Varkala|Kerala||7
Kovalam|Kerala||6
Wayanad|Kerala|wayanad hills|7
Thekkady|Kerala|periyar|6
Kumarakom|Kerala||6
Thiruvananthapuram|Kerala|trivandrum|5
Mysuru|Karnataka|mysore|7
Chikmagalur|Karnataka|chikkamagaluru|7
Hampi|Karnataka||7
Gokarna|Karnataka||7
Sakleshpur|Karnataka||5
Kabini|Karnataka||5
Mangaluru|Karnataka|mangalore|5
Udupi|Karnataka||5
Pune|Maharashtra|poona|7
Lonavala|Maharashtra|khandala|8
Mahabaleshwar|Maharashtra|panchgani|7
Alibaug|Maharashtra|alibag|7
Nashik|Maharashtra|nasik|5
Matheran|Maharashtra||5
Igatpuri|Maharashtra||5
Tarkarli|Maharashtra|malvan|5
Ahmedabad|Gujarat|amdavad|6
Kutch|Gujarat|rann of kutch,bhuj|6
Dwarka|Gujarat||5
Somnath|Gujarat||5
Diu|Daman and Diu||5
Saputara|Gujarat||4
Indore|Madhya Pradesh||5
Bhopal|Madhya Pradesh||5
Ujjain|Madhya Pradesh|mahakal|6
Khajuraho|Madhya Pradesh||5
Pachmarhi|Madhya Pradesh||5
Orchha|Madhya Pradesh||4
Kanha|Madhya Pradesh||4
Bandhavgarh|Madhya Pradesh||4
Puri|Odisha|jagannath puri|6
Bhubaneswar|Odisha||5
Visakhapatnam|Andhra Pradesh|vizag|6
Araku Valley|Andhra Pradesh|araku|5
Tirupati|Andhra Pradesh|tirumala|6
Andaman|Andaman and Nicobar|andaman islands,port blair|8
Havelock Island|Andaman and Nicobar|havelock,swaraj dweep|7
Neil Island|Andaman and Nicobar|shaheed dweep|5
Lakshadweep|Lakshadweep||5
Raipur|Chhattisgarh||4
Ranchi|Jharkhand||4
Patna|Bihar||4
Bodh Gaya|Bihar|bodhgaya|5
Rajasthan|Rajasthan||8|state
Himachal Pradesh|Himachal Pradesh|himachal,hp|8|state
Uttarakhand|Uttarakhand|uttaranchal,uk|8|state
Karnataka|Karnataka||6|state
Tamil Nadu|Tamil Nadu|tn|6|state
Maharashtra|Maharashtra||6|state
Gujarat|Gujarat||5|state
Madhya Pradesh|Madhya Pradesh|mp|5|state
Uttar Pradesh|Uttar Pradesh|up|5|state
West Bengal|West Bengal|bengal|5|state
Punjab|Punjab||5|state
Jammu and Kashmir|Jammu and Kashmir|j&k,jammu kashmir|6|state
Andhra Pradesh|Andhra Pradesh|ap|4|state
Telangana|Telangana||4|state
Odisha|Odisha|orissa|4|state
Assam|Assam||4|state
Sikkim|Sikkim||5|state
Meghalaya|Meghalaya||5|state
"""


def _load():
    places = []
    for line in _RAW.strip().splitlines():
        parts = [p.strip() for p in line.split("|")]
        name, state, aliases, pop = parts[0], parts[1], parts[2], int(parts[3])
        kind = parts[4] if len(parts) > 4 else "city"
        if name in ("Goa", "Kerala", "Andaman", "Lakshadweep", "Delhi"):
            kind = "region" if name not in ("Delhi",) else "city"
        places.append({
            "name": name, "state": state, "kind": kind, "pop": pop,
            "aliases": [a.strip() for a in aliases.split(",") if a.strip()],
        })
    return places


PLACES = _load()
STATES = {p["state"] for p in PLACES}
