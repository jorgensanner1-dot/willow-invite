"""List all files of the original product (OPR) folders in the public USGS store."""
import requests, re, sys, json
S = requests.Session(); S.headers["User-Agent"] = "generic gis client"
def ls(prefix, delim=None):
    out, pre, tok = [], [], None
    while True:
        q = {"list-type": 2, "prefix": prefix, "max-keys": 1000}
        if delim: q["delimiter"] = delim
        if tok: q["continuation-token"] = tok
        t = S.get("https://prd-tnm.s3.amazonaws.com/", params=q, timeout=60).text
        out += [(k, int(n)) for k, n in re.findall(r"<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>", t)]; pre += re.findall(r"<CommonPrefixes><Prefix>([^<]+)</Prefix>", t)
        m = re.search(r"<NextContinuationToken>([^<]+)</NextContinuationToken>", t)
        if not m: return out, pre
        tok = m.group(1)
R = {}
for p in ("MN_CentralMissRiver_B22", "MN_SE_Driftless_2021_B21", "MN_RiverEast_B23"):
    _, subs = ls(f"StagedProducts/Elevation/OPR/Projects/{p}/", "/"); print(p, subs)
    for s in subs:
        k, _ = ls(s + "TIFF/"); k = [x for x in k if x[0].endswith(".tif")]; print("  ", s, len(k), round(sum(n for _, n in k)/1e9, 1), "GB", k[0][0].split("/")[-1] if k else "")
        R[s] = k
json.dump(R, open(sys.argv[1], "w"))
