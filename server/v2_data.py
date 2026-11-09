"""Presentation adapter: V2 screens read current normalized Oracle data."""
from fastapi import APIRouter
from .app.db import fetch_all
from .app.repository import get_dataset

router=APIRouter(prefix='/api/v2',tags=['최종 v2 화면'])


@router.get('/data')
def data():
    ds=get_dataset()
    sites=fetch_all('SELECT SITE_ID,SITE_NAME FROM N_SITE ORDER BY SITE_ID')
    links=fetch_all('SELECT SITE_ID,PLACE_ID FROM N_SITE_PLACE ORDER BY PLACE_ID')
    mapping={s['site_id']:[] for s in sites}
    for link in links:mapping[link['site_id']].append(ds.places[link['place_id']])
    result=[]
    for site in sites:
        places=mapping[site['site_id']]
        p=places[0];near=ds.nearby(p['place_id'])
        facs=[]
        for f in places:
            facs.append(dict(id=f['place_id'],name=f['name'],type=f['facility_type'],indoor=f['is_indoor'],
                fee=f['fee_type'],feeText=f['fee_text'],wo=f['weekday_open'],wc=f['weekday_close'],
                eo=f['weekend_open'],ec=f['weekend_close'],closed=f['closed_days'],apply=f['application_method'],
                phone=f['phone'],web=f['website'],sports=[[s['sport_code'],s['evidence_level']] for s in ds.place_sports[f['place_id']]]))
        result.append(dict(id=site['site_id'],name=site['site_name'],
            kind={'PARK':'park','BIKE_SPOT':'bike','PUBLIC_SPORTS':'sports'}[p['place_type']],
            muni=p['municipality'],road=p['road_address'],parcel=p['parcel_address'],lat=p['latitude'],lng=p['longitude'],
            facs=facs,parkingN=len(near['parking']),toiletN=len(near['toilets']),
            parking=[[r['name'],d,r['capacity'],r['fee_type']] for d,r in near['parking'][:5]],
            toilets=[[r['name'],d,r['open_hours']] for d,r in near['toilets'][:5]],
            parkCat=p['park_category'],area=p['park_area_m2'],parkFac=p['park_sport_facilities'],running=p['running_spot']))
    routes=[]
    for r in ds.bike_routes:
        near=ds.route_nearby(r)
        routes.append(dict(id='R'+str(r['route_id']),name=r['route_name'],km=r['distance_km'],muni=r['municipality'],
            parkingN=len(near['parking']),toiletN=len(near['toilets']),
            points=[[p['place_name'],p['latitude'],p['longitude']] for p in r['points']]))
    return dict(version='oracle-normalized',sports=[[s['sport_code'],s['sport_name']] for s in ds.sports],sites=result,
        routes=routes,
        counts=dict(placeRows=len(ds.places),sites=len(result),parking=len(ds.parking),toilets=len(ds.toilets)))
