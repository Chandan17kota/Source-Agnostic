import json
import unittest
from identity_engine.golden import consolidate, FIELDS
from identity_engine.graph import neighbourhood
from identity_engine.groups import ROOT, OUT


def row(i, name="River Books", street="42 Park Road", country="India"):
    return dict(id=f"S{i}-123",name=name,address=street,country=country)


class IdentityTests(unittest.TestCase):
    def test_recover(self):
        data=[row(1,street=""),row(2),row(3,street="42 Park Rd")]
        p=consolidate(data)
        self.assertEqual(p["recovered"],["address","building"])
        self.assertEqual(p["fields"]["building"]["value"],"42")
        self.assertEqual(data[0]["address"],"")
        self.assertIn("RECOVERED_FROM",[e["kind"] for e in neighbourhood(p)["edges"]])

    def test_independent_votes(self):
        rows=[row(1,street=""),row(2),dict(row(2),id="S2-456")]
        p=consolidate(rows)
        self.assertFalse(p["fields"]["address"]["value"])
        with self.assertRaises(ValueError):
            consolidate(rows+[row(2)])

    def test_disagreement(self):
        p=consolidate([row(1),row(2,street="43 Park Road")])
        self.assertEqual(p["status"],"Review")
        self.assertFalse(p["fields"]["building"]["value"])
        self.assertFalse(p["fields"]["address"]["value"])
        p=consolidate([row(1),row(2,country="France")])
        self.assertFalse(any(f["value"] for f in p["fields"].values()))

    def test_alias_and_exclusion(self):
        p=consolidate([row(1),row(2,"रिवर बुक्स"),dict(row(3,"Excluded"),shared=True)])
        self.assertIn("रिवर बुक्स",p["aliases"])
        self.assertNotIn("Excluded",p["aliases"])
        self.assertEqual(consolidate([row(1)])["status"],"Singleton")

    def test_portable(self):
        cases=json.loads((ROOT/"demo-cases.json").read_text(encoding="utf8"))
        profiles=json.loads((ROOT/"identity-sample.json").read_text(encoding="utf8"))
        data={p["anchor"]:p for p in profiles}
        for row_ in cases:
            self.assertEqual(set(row_["selectedIds"]),{r["id"] for r in data[row_["id"]]["records"][1:]})
        for p in profiles:
            self.assertEqual(neighbourhood(p),p["graph"])
            self.assertEqual(consolidate(p["records"])["fields"],p["fields"])
            ids={n["id"] for n in p["graph"]["nodes"]}
            for e in p["graph"]["edges"]:
                self.assertIn(e["start"],ids)
                self.assertIn(e["end"],ids)
            for k in FIELDS:
                f=p["fields"][k]
                if f["value"]:
                    self.assertTrue(any(r["id"] in f["ids"] and r[k]==f["value"] for r in p["records"]))


@unittest.skipUnless((OUT/"identity_index.duckdb").exists(),"Build the full catalog first")
class API(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        from identity_engine.api import app
        cls.client=TestClient(app)

    def test_search(self):
        c=self.client
        self.assertEqual(c.get("/api/statistics").json()["total"],1732544)
        p=c.get("/api/identities",params={"q":"GR-308234508"}).json()
        self.assertEqual(p["items"][0]["size"],7)
        self.assertEqual(c.get("/api/identities",params={"q":"Zephos Future"}).json()["items"][0]["country"],"US")
        self.assertEqual(c.get("/api/golden-records/invalid").status_code,404)
        self.assertEqual(c.get("/generated_data/members.parquet").status_code,404)
        self.assertEqual(c.get("/api/identities?limit=0").status_code,422)

    def test_views(self):
        c=self.client
        key="GR-308234508"
        p=c.get("/api/golden-records/"+key).json()
        self.assertEqual(len(p["records"]),7)
        self.assertEqual(c.get("/api/graph/"+key).json(),neighbourhood(p))
        self.assertEqual(c.get("/api/golden-records/"+key+"/provenance").json(),p["fields"])
        for fmt in ["json","csv","xlsx"]:
            self.assertEqual(c.get("/api/export/"+key+"?fmt="+fmt).status_code,200)
            self.assertEqual(c.post("/api/export?fmt="+fmt,json={"limit":2}).status_code,200)


if __name__=="__main__":
    unittest.main()
