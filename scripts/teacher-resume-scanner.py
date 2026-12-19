#!/usr/bin/env python3
"""Trusted isolated worker. No personal filenames, contents, tokens or scan output in logs."""
import hashlib, json, os, re, subprocess, tempfile, time, urllib.error, urllib.request, urllib.parse, uuid
from pathlib import Path
MAX_BYTES=5*1024*1024
BASE="https://vsqwlkqqsxcehvdsdbna.supabase.co"
BUCKET="teacher-resumes-private"
OPTIONS=["--official-db-only=yes","--fail-if-cvd-older-than=2","--alert-encrypted=yes","--alert-exceeds-max=yes","--max-scansize=50M","--max-filesize=10M","--max-recursion=16","--max-files=10000"]
phase="scanner initialization"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=urllib.request.build_opener(NoRedirect())
def request(path, token=None, payload=None, max_bytes=1024*1024):
    key=os.environ["KSOL_SCANNER_PUBLISHABLE_KEY"]
    headers={"apikey":key,"Accept":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    body=None if payload is None else json.dumps(payload).encode()
    if body is not None: headers["Content-Type"]="application/json"
    last_error=None
    for attempt in range(3):
        try:
            with opener.open(urllib.request.Request(BASE+path,data=body,headers=headers),timeout=30) as response:
                result=response.read(max_bytes+1)
            break
        except urllib.error.HTTPError as error:
            last_error=error
            if error.code not in (429,502,503,504) or attempt==2: raise
        except urllib.error.URLError as error:
            last_error=error
            if attempt==2: raise
        time.sleep(2*(attempt+1))
    else:
        raise last_error
    if len(result)>max_bytes: raise ValueError("Response too large")
    return result
def rpc(name,token,args):
    return json.loads(request("/rest/v1/rpc/"+name,token,args))
def scan(path):
    try:
        result=subprocess.run(["clamscan",*OPTIONS,str(path)],capture_output=True,timeout=180,check=False)
        if result.returncode==1: return "infected"
        if result.returncode==0 and b"Scanned files: 1" in result.stdout and b"Infected files: 0" in result.stdout: return "clean"
    except (OSError,subprocess.TimeoutExpired): pass
    return "error"
def self_test():
    with tempfile.TemporaryDirectory() as tmp:
        clean=Path(tmp)/"clean.txt"
        clean.write_bytes(b"KSOL harmless scanner health check")
        if scan(clean)!="clean": raise RuntimeError("Clean self-test failed")
        # Standard non-malicious EICAR antivirus test pattern.
        flagged=Path(tmp)/"eicar.txt"
        flagged.write_bytes(b'X5O!P%@AP[4'+bytes([92])+b'PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')
        if scan(flagged)!="infected": raise RuntimeError("Detection self-test failed")
def main():
    global phase
    phase="ClamAV clean and EICAR self-test"
    self_test()
    mode=os.environ.get("KSOL_SCANNER_MODE","self-test")
    if mode not in ("self-test","probe","production"): raise ValueError("Invalid scanner mode")
    if mode=="self-test": print("Scanner self-test passed; no database accessed."); return
    phase="credential validation"
    if not all(os.environ.get(k) for k in ("KSOL_SCANNER_PUBLISHABLE_KEY","KSOL_SCANNER_EMAIL","KSOL_SCANNER_PASSWORD")): raise ValueError("Missing scanner credentials")
    phase="restricted account authentication"
    token=json.loads(request("/auth/v1/token?grant_type=password",payload={"email":os.environ["KSOL_SCANNER_EMAIL"],"password":os.environ["KSOL_SCANNER_PASSWORD"]}))["access_token"]
    phase="queue authorization"
    rows=rpc("teacher_resume_scanner_queue",token,{})
    if not isinstance(rows,list) or len(rows)>10: raise ValueError("Invalid queue")
    if mode=="probe": print("Restricted scanner login and queue authorization passed. No documents downloaded or changed."); return
    phase="ClamAV engine initialization"
    engine=subprocess.run(["clamscan","--version"],capture_output=True,timeout=15,check=True,text=True).stdout.strip()[:80]
    counts={"clean":0,"infected":0,"error":0}
    for row in rows:
        phase="resume queue validation"
        ident=str(uuid.UUID(row["id"]))
        path=row["path"]
        if not re.fullmatch(r"[0-9a-f-]{36}/[0-9a-f-]{36}\.(?:pdf|docx)",path) or path.split("/")[1].split(".")[0]!=ident: raise ValueError("Invalid queue path")
        digest=None; status="error"
        try:
            size=row["size"]
            if type(size) is not int or not 1<=size<=MAX_BYTES: raise ValueError("Invalid size")
            data=request("/storage/v1/object/authenticated/"+BUCKET+"/"+urllib.parse.quote(path,safe="/"),token,max_bytes=MAX_BYTES)
            if len(data)!=size: raise ValueError("Size mismatch")
            digest=hashlib.sha256(data).hexdigest()
            with tempfile.TemporaryDirectory() as tmp:
                f=Path(tmp)/("document."+path.rsplit(".",1)[1]);f.write_bytes(data)
                status=scan(f)
        except Exception: status="error"
        phase="scan result attestations"
        if rpc("teacher_resume_scanner_attest",token,{"p_id":ident,"p_result":status,"p_sha256":digest,"p_engine":engine}) is not True: raise RuntimeError("Scan record not confirmed")
        counts[status]+=1
    phase="scanner heartbeat"
    if rpc("teacher_resume_scanner_heartbeat",token,{"p_clean":counts["clean"],"p_infected":counts["infected"],"p_error":counts["error"]}) is not True: raise RuntimeError("Scanner heartbeat not confirmed")
    print("Scan batch counts:",json.dumps(counts))
if __name__=="__main__":
    phase="scanner initialization"
    try: main()
    except urllib.error.HTTPError as error:
        print(f"Scanner failed safely during {phase}: HTTP {error.code}."); raise SystemExit(1)
    except urllib.error.URLError:
        print(f"Scanner failed safely during {phase}: network request failed."); raise SystemExit(1)
    except json.JSONDecodeError:
        print(f"Scanner failed safely during {phase}: service returned invalid JSON."); raise SystemExit(1)
    except subprocess.CalledProcessError:
        print(f"Scanner failed safely during {phase}: external command failed."); raise SystemExit(1)
    except Exception as error:
        detail=str(error).replace("\r"," ").replace("\n"," ")[:200]
        print(f"Scanner failed safely during {phase}: {type(error).__name__}: {detail}" if detail else f"Scanner failed safely during {phase}: {type(error).__name__}.")
        raise SystemExit(1)
