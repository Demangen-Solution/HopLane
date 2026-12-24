import io,unittest,zipfile
from import_gtfs import convert

def fixture(fare=True,pickup="0",drop_off="0"):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w') as z:
        z.writestr('routes.txt','route_id,route_short_name,agency_id\nr,A,test\n')
        z.writestr('trips.txt','trip_id,route_id,direction_id\nt,r,0\n')
        z.writestr('stops.txt','stop_id,stop_name,stop_lat,stop_lon\na,Demo A,24.8,67\nb,Demo B,24.8,67.03\n')
        z.writestr('stop_times.txt',f'trip_id,stop_id,stop_sequence,arrival_time,departure_time,pickup_type,drop_off_type\nt,a,1,09:00:00,09:00:00,{pickup},0\nt,b,2,09:11:00,09:11:00,0,{drop_off}\n')
        if fare:
            z.writestr('fare_attributes.txt','fare_id,price,currency_type\nf,50,PKR\n');z.writestr('fare_rules.txt','fare_id,route_id\nf,r\n')
    b.seek(0);return zipfile.ZipFile(b)

class ImportTests(unittest.TestCase):
    def test_complete_pattern(self):
        with fixture() as z:r=convert(z,'test','fictional','2026-12-23')
        self.assertEqual(r['routes'][0]['stopIds'],['a','b']);self.assertEqual(r['routes'][0]['segmentMinutes'],[11]);self.assertEqual(r['routes'][0]['farePkr'],50);self.assertIsNone(r['routes'][0]['waitMinutes'])
    def test_unknown_fare_not_invented(self):
        with fixture(False) as z:r=convert(z,'test','fictional','2026-12-23')
        self.assertEqual(r['routes'],[]);self.assertEqual(r['skippedTripExamples'],1)
    def test_restricted_pickup_dropoff_not_imported(self):
        for pickup,drop_off in [('1','0'),('0','1'),('2','0'),('0','3')]:
            with self.subTest(pickup=pickup,drop_off=drop_off):
                with fixture(pickup=pickup,drop_off=drop_off) as z:
                    r=convert(z,'test','fictional','2026-12-23')
                self.assertEqual(r['routes'],[])
                self.assertEqual(r['skippedTripExamples'],1)
    def test_agency_filter(self):
        with fixture() as z:r=convert(z,'other','fictional','2026-12-23')
        self.assertEqual(r['routes'],[])

if __name__=='__main__':unittest.main()
