// 장소 상세 화면 위쪽에 보여 줄 종목 대표 사진(실제 그 장소 사진이 아님).
// 사진은 모두 위키미디어 공용(Wikimedia Commons)의 자유 이용 사진이고, 출처·라이선스는 public/photos/CREDITS.md 에 있다.
const P = {
  "running-0": {
    "src": "/photos/places/running-0.jpg",
    "by": "Globetrotter19",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Brenner_J%C3%A1nos_Park,_Teich,_Schornsteine_Kraftwerk_Kispest,_2025_Lakatostelep.jpg"
  },
  "walkpark-0": {
    "src": "/photos/places/walkpark-0.jpg",
    "by": "Dietmar Rabich",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:D%C3%BClmen,_Wildpark_--_2019_--_3216-22.jpg"
  },
  "walkpark-3": {
    "src": "/photos/places/walkpark-3.jpg",
    "by": "Keneckert",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Walk_Path_along_Ansan_Canal.jpg"
  },
  "athletics-0": {
    "src": "/photos/places/athletics-0.jpg",
    "by": "Spatms",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Cromwell_Field_and_Loker_Stadium_(USC).jpg"
  },
  "basketball-0": {
    "src": "/photos/places/basketball-0.jpg",
    "by": "Mertbiol",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Outdoor_basketball_court,_Hurst_Park,_Molesey,_Surrey_01.jpg"
  },
  "basketball-1": {
    "src": "/photos/places/basketball-1.jpg",
    "by": "Mertbiol",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Outdoor_basketball_court,_Hurst_Park,_Molesey,_Surrey_02.jpg"
  },
  "basketball-3": {
    "src": "/photos/places/basketball-3.jpg",
    "by": "Joe Mabel",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Ryther_-_covered_outdoor_basketball_court_03.jpg"
  },
  "soccer-0": {
    "src": "/photos/places/soccer-0.jpg",
    "by": "G. Edward Johnson",
    "license": "CC BY 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Cougar_Stadium_Catoctin_High_School_Thurmont_MD_2025-08-31_14-05-19.jpg"
  },
  "futsal-2": {
    "src": "/photos/places/futsal-2.jpg",
    "by": "Yoh-Plus",
    "license": "CC BY 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Aoba_Sports_park_-_soccer_court.jpg"
  },
  "gym-0": {
    "src": "/photos/places/gym-0.jpg",
    "by": "Eminence190",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Interior_overview_of_the_indoor_sports_hall_at_OAU_Gymnasium.jpg"
  },
  "gym-1": {
    "src": "/photos/places/gym-1.jpg",
    "by": "David Shankbone",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Calhan_Colorado_High_School_Gymnasium_by_David_Shankbone.jpg"
  },
  "jokgu-0": {
    "src": "/photos/places/jokgu-0.jpg",
    "by": "Ha98574 (Min's)",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Playing_Jokgu.jpg"
  },
  "jokgu-2": {
    "src": "/photos/places/jokgu-2.jpg",
    "by": "최광모",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:081013%EA%B2%BD%EA%B8%B0%EB%8F%84%EC%86%8C%EB%B0%A9_%EC%B2%B4%EC%9C%A1%EB%8C%80%ED%9A%8C_%EC%98%88%EC%84%A084.jpg"
  },
  "jokgu-3": {
    "src": "/photos/places/jokgu-3.jpg",
    "by": "최광모",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:081013%EA%B2%BD%EA%B8%B0%EB%8F%84%EC%86%8C%EB%B0%A9_%EC%B2%B4%EC%9C%A1%EB%8C%80%ED%9A%8C_%EC%98%88%EC%84%A089.jpg"
  },
  "gateball-0": {
    "src": "/photos/places/gateball-0.jpg",
    "by": "Pandaramajp",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:GBTOP.jpg"
  },
  "gateball-2": {
    "src": "/photos/places/gateball-2.jpg",
    "by": "Julio D'ias",
    "license": "CC BY 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Playing_Gate_Ball.jpg"
  },
  "gateball-3": {
    "src": "/photos/places/gateball-3.jpg",
    "by": "Grete Howard at Flickr",
    "license": "CC BY 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Korea-2008_Gyeongju_Citizens%27_Athletics_Festival-Gateball-01.jpg"
  },
  "futsal-3": {
    "src": "/photos/places/futsal-3.jpg",
    "by": "Lachlanmassey",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Futsal_Court.jpg"
  },
  "futsal-1": {
    "src": "/photos/places/futsal-1.jpg",
    "by": "ManoBV16",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Futsal_Tennis_Court.jpg"
  },
  "tennis-1": {
    "src": "/photos/places/tennis-1.jpg",
    "by": "KeepActive Australia from Melbourne, VIC, Australia",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Outdoor_hard_tennis_court_in_a_Melbourne_park.jpg"
  },
  "cycling-0": {
    "src": "/photos/places/cycling-0.jpg",
    "by": "고영탁",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Bicycle_path_of_Han_River,_Seoul.JPG"
  },
  "cycling-1": {
    "src": "/photos/places/cycling-1.jpg",
    "by": "gary4now",
    "license": "CC BY 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Han_river_bike_path_-_panoramio.jpg"
  },
  "cycling-2": {
    "src": "/photos/places/cycling-2.jpg",
    "by": "gary4now",
    "license": "CC BY 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Gangneung_bikeway,_Korea_-_panoramio.jpg"
  },
  "cycling-3": {
    "src": "/photos/places/cycling-3.jpg",
    "by": "Dietmar Rabich",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:M%C3%BCnster,_Aasee,_Restaurants_--_2019_--_3464-8.jpg"
  },
  "swimming-0": {
    "src": "/photos/places/swimming-0.jpg",
    "by": "KeepActive Australia from Melbourne, VIC, Australia",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Swimming_Pool_lanes_and_starting_blocks.jpg"
  },
  "swimming-3": {
    "src": "/photos/places/swimming-3.jpg",
    "by": "KeepActive Australia from Melbourne, VIC, Australia",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Public_Swimming_Pool_in_Melbourne_VIC_Australia.jpg"
  },
  "volleyball-3": {
    "src": "/photos/places/volleyball-3.jpg",
    "by": "Offonvictory",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Penn_State_Women%27s_Volleyball_warming_up_prior_to_the_2014_Women%27s_Volleyball_National_Championship.jpg"
  },
  "fitness-0": {
    "src": "/photos/places/fitness-0.jpg",
    "by": "Shixart1985",
    "license": "CC BY 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Fitness_equipment_in_a_modern_gym_with_various_machines_and_workout_space_during_the_morning_hours.jpg"
  },
  "fitness-3": {
    "src": "/photos/places/fitness-3.jpg",
    "by": "Tdorante10",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Mauro_Playground_td_(2021-01-24)_030_-_Outdoor_Fitness_Equipment.jpg"
  },
  "inline-skating-0": {
    "src": "/photos/places/inline-skating-0.jpg",
    "by": "Tdorante10",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Sara_D._Roosevelt_Pk_td_(2018-12-31)_090_-_Roller_Rink.jpg"
  },
  "baseball-2": {
    "src": "/photos/places/baseball-2.jpg",
    "by": "Kidzet",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Baseball_Field_-_Softball_Field_at_Rock_Spring_Park_in_Long_Valley,_NJ_-_1.jpg"
  },
  "baseball-3": {
    "src": "/photos/places/baseball-3.jpg",
    "by": "Kidzet",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Baseball_%26_Softball_Field_at_Lewis_Morris_Park_in_Morris_County,_NJ_-_1.jpg"
  },
  "golf-2": {
    "src": "/photos/places/golf-2.jpg",
    "by": "Chris Heaton",
    "license": "CC BY-SA 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Fairway_on_Colvend_Golf_Course_-_geograph.org.uk_-_8354647.jpg"
  },
  "golf-3": {
    "src": "/photos/places/golf-3.jpg",
    "by": "Chris Heaton",
    "license": "CC BY-SA 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Fairway_on_Wetherby_Golf_Course_-_geograph.org.uk_-_4702258.jpg"
  },
  "climbing-0": {
    "src": "/photos/places/climbing-0.jpg",
    "by": "amrufm",
    "license": "CC BY 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Indoor_Climbing_Wall_Bouldering_Mats.jpg"
  },
  "climbing-2": {
    "src": "/photos/places/climbing-2.jpg",
    "by": "Shixart1985",
    "license": "CC BY 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Climber_practices_skills_on_indoor_wall_during_event_at_climbing_center.jpg"
  },
  "ground-golf-1": {
    "src": "/photos/places/ground-golf-1.jpg",
    "by": "User:Chietherこと石井伯和",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:GroundGolf(Playing).jpg"
  },
  "ground-golf-2": {
    "src": "/photos/places/ground-golf-2.jpg",
    "by": "User:Chietherこと石井伯和",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:GroundGolf(HolePost).jpg"
  },
  "traditional-archery-0": {
    "src": "/photos/places/traditional-archery-0.jpg",
    "by": "Ryuch",
    "license": "CC BY-SA 4.0",
    "page": "https://commons.wikimedia.org/wiki/File:Gukgung_field.jpg"
  },
  "traditional-archery-3": {
    "src": "/photos/places/traditional-archery-3.jpg",
    "by": "APoincot",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Master_Heon_Kim.jpg"
  },
  "ssireum-0": {
    "src": "/photos/places/ssireum-0.jpg",
    "by": "chocolatemilkisdelicious",
    "license": "CC BY 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Korea-Seoul-Ssireum-Korean_wrestling.jpg"
  },
  "ssireum-2": {
    "src": "/photos/places/ssireum-2.jpg",
    "by": "Brücke-Osteuropa",
    "license": "CC0",
    "page": "https://commons.wikimedia.org/wiki/File:Ssireum_2.jpg"
  },
  "lawn-bowls-0": {
    "src": "/photos/places/lawn-bowls-0.jpg",
    "by": "Graeme Yuill",
    "license": "CC BY-SA 2.0",
    "page": "https://commons.wikimedia.org/wiki/File:Kelvingrove_Lawn_Bowls_Centre_-_geograph.org.uk_-_6445035.jpg"
  },
  "ice-sports-1": {
    "src": "/photos/places/ice-sports-1.jpg",
    "by": "Dori",
    "license": "CC BY-SA 3.0 us",
    "page": "https://commons.wikimedia.org/wiki/File:Red_Arrow_Park_ice_rink_1292.jpg"
  },
  "horse-riding-0": {
    "src": "/photos/places/horse-riding-0.jpg",
    "by": "junafani",
    "license": "CC BY-SA 3.0",
    "page": "https://commons.wikimedia.org/wiki/File:Laakson_ratsastusstadion.JPG"
  }
};

const BY_SPORT = {
  "RUNNING": [
    "running-0",
    "walkpark-0",
    "walkpark-3",
    "athletics-0"
  ],
  "WALKING": [
    "walkpark-0",
    "walkpark-3",
    "running-0"
  ],
  "BASKETBALL": [
    "basketball-0",
    "basketball-1",
    "basketball-3"
  ],
  "SOCCER": [
    "soccer-0",
    "futsal-2"
  ],
  "BADMINTON": [
    "gym-0",
    "gym-1"
  ],
  "JOKGU": [
    "jokgu-0",
    "jokgu-2",
    "jokgu-3"
  ],
  "GATEBALL": [
    "gateball-0",
    "gateball-2",
    "gateball-3"
  ],
  "FUTSAL": [
    "futsal-2",
    "futsal-3",
    "futsal-1"
  ],
  "TENNIS": [
    "tennis-1"
  ],
  "SOFT_TENNIS": [
    "tennis-1"
  ],
  "CYCLING": [
    "cycling-0",
    "cycling-1",
    "cycling-2",
    "cycling-3"
  ],
  "SWIMMING": [
    "swimming-0",
    "swimming-3"
  ],
  "VOLLEYBALL": [
    "volleyball-3",
    "gym-1"
  ],
  "FITNESS": [
    "fitness-0",
    "fitness-3"
  ],
  "INLINE_SKATING": [
    "inline-skating-0"
  ],
  "BASEBALL": [
    "baseball-2",
    "baseball-3"
  ],
  "GOLF": [
    "golf-2",
    "golf-3"
  ],
  "ATHLETICS": [
    "athletics-0"
  ],
  "CLIMBING": [
    "climbing-0",
    "climbing-2"
  ],
  "PARK_GOLF": [
    "ground-golf-1",
    "golf-3"
  ],
  "GROUND_GOLF": [
    "ground-golf-1",
    "ground-golf-2"
  ],
  "TRADITIONAL_ARCHERY": [
    "traditional-archery-0",
    "traditional-archery-3"
  ],
  "SSIREUM": [
    "ssireum-0",
    "ssireum-2"
  ],
  "LAWN_BOWLS": [
    "lawn-bowls-0"
  ],
  "ICE_SPORTS": [
    "ice-sports-1"
  ],
  "HORSE_RIDING": [
    "horse-riding-0"
  ],
  "OTHER": [
    "gym-1"
  ]
};

// 같은 장소는 항상 같은 사진이 나오도록 장소 ID로 고른다.
function hash(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function placePhoto(item) {
  const sport = item?.route_id ? 'CYCLING' : item?.sport_code;
  const list = BY_SPORT[sport] || BY_SPORT.OTHER;
  return P[list[hash(item?.place_id || item?.route_id || '') % list.length]];
}
