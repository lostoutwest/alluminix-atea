import importlib.util
import json
from pathlib import Path
import struct
import unittest
r=Path(__file__).parents[1]
spec=importlib.util.spec_from_file_location("node32",r/"scripts/package_node32.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class Node32Tests(unittest.TestCase):
    def image(self,chip=0):
        b=bytearray(288);b[0]=0xe9
        struct.pack_into("<H",b,12,chip)
        struct.pack_into("<I",b,32,0xabcd5432)
        return bytes(b)
    def test_node32_envelope(self):
        b=m.make_package(self.image(),"v-test")
        h=json.loads(b[9:512].rstrip(b"\0"))
        self.assertEqual(h["hardware"],"atea-nodemcu32s-hbridge-v1")
        self.assertEqual(h["size"],len(b)-512)
    def test_reject_c6_and_factory(self):
        with self.assertRaises(ValueError):m.make_package(self.image(13),"v-test")
        with self.assertRaises(ValueError):m.make_package(bytes(288),"v-test")
    def test_partition_bounds(self):
        rows=[]
        for line in (r/"partitions_ota_node32_4mb.csv").read_text().splitlines():
            if line.startswith("#") or not line.strip():continue
            p=line.split(",");rows.append((p[0],int(p[3],0),int(p[4],0)))
        for (_,a,n),(_,b,_) in zip(rows,rows[1:]):self.assertLessEqual(a+n,b)
        self.assertLessEqual(max(a+n for _,a,n in rows),0x400000)
        slots=[n for name,_,n in rows if name in ("ota_0","ota_1")]
        self.assertEqual(slots,[m.MAX_SIZE,m.MAX_SIZE])

if __name__=="__main__":unittest.main()
