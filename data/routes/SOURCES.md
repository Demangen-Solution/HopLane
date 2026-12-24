# Where the Karachi route lists come from

Collected 23 December 2026. The app holds only route codes, stop names and stop order. It holds no
timings, map lines or logos from these sources. The MIT licence of this repository covers the
code, not these lists.

| Lists | Routes | Source | Standing |
| --- | ---: | --- | --- |
| `src/routes/karachi.ts` | 17 | [Sindh Mass Transit Authority](https://smta.gos.pk/public/route-map), Peoples Bus | Operator's own list. SMTA reserves its rights; only facts are used. |
| `src/routes/karachi.ts` | 2 | Wikipedia: [Green Line](https://en.wikipedia.org/wiki/Green_Line_(Karachi_Breeze)), [Orange Line](https://en.wikipedia.org/wiki/Orange_Line_(Karachi_Breeze)) | Metro lines in service, CC BY-SA |
| `src/routes/unofficial.ts` | 108 local buses, 74 chingchi | The source of each route is on its own line in the file: RastaYaar, mnzil.app, musafir, Karachi Bus Network (Zenodo), URC Karachi and others | **Unconfirmed.** Riders' and websites' lists. Most state no licence. |

Part of the unofficial set was gathered through
[Pakistan Bus Routes](https://github.com/ShahzebSpeaks/pakistan-bus-routes) (ODbL 1.0, © Pakistan Bus Routes
contributors, © OpenStreetMap contributors).

HopLane's owner chose on 24 December 2026 to show the unofficial routes, marked as unconfirmed. If a source
objects, delete its rows from `src/routes/unofficial.ts`; nothing else depends on them.

## Areas, places and stop positions

`src/routes/places.ts` holds 1,111 areas, 1,939 places (mosques, grounds, parks, markets, hospitals, local bus
stops and more) and positions for 385 of the 831 listed stops. It is built from the
[Overture Maps](https://docs.overturemaps.org/attribution/) release 2026-12-16.0 by
`scripts/data/fetch-overture.py` and `scripts/data/build-places.py`:

- areas, grounds, parks, stations and local bus stops: © OpenStreetMap contributors, ODbL 1.0. As a database made
  from theirs, `places.ts` is offered under the ODbL too.
- mosques, churches, markets and other businesses: Overture Maps Foundation with Meta, Microsoft and others,
  CDLA Permissive 2.0 and similar open licences.

Positions are where the map puts a name, so "nearest stop" is approximate and in a straight line. A stop whose
neighbours on the bus routes aren't near its map position gets no position. Not every mosque or ground is on
the map. HopLane's owner named two local stops no list has, Saeed Manzil and Dil Pasand on M.A. Jinnah Road; the
import script puts them between Mobile Market Saddar and Jama Cloth on the 13 routes that pass there.

## What the app does with them

- Spellings of one stop are joined (`scripts/data/import-unofficial-routes.py`). The script drops a bare
  number such as "3" when the list doesn't say which area it belongs to.
- A route is taken to run both ways past the same stops, because lists give one direction.
- Fares are reported ranges: Rs 80 to 120 on Peoples Bus, Rs 15 to 55 on the metro lines, and Rs 40 to 120 on
  private buses (transport authority notice of 4 April 2026). Chingchi fares are not known.
- Travel times and exact boarding points are not published, so the app gives none.
- These lists are separate from the verified catalogue in the database. Bus tracking and "I'm waiting" work only
  on routes an admin has checked and published there.
