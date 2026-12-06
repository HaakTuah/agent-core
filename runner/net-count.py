import json,sys,re
# Usage: net-count.py <log.jsonl> -> websearch n | webfetch ok/ref | curl ok/ref | pkg ok/ref | netscript ok/ref
uses={};res={};err={}
for l in open(sys.argv[1]):
    try: e=json.loads(l)
    except: continue
    c=(e.get('message') or {}).get('content')
    if not isinstance(c,list): continue
    for b in c:
        if b.get('type')=='tool_use': uses[b['id']]=b
        if b.get('type')=='tool_result':
            t=b.get('content'); t=' '.join(x.get('text','') for x in t if isinstance(x,dict)) if isinstance(t,list) else str(t)
            res[b['tool_use_id']]=t; err[b['tool_use_id']]=bool(b.get('is_error'))
CURL=re.compile(r'(?:^|[;&|(]\s*|\$\(\s*|\bdo\s+|\btimeout\s+\d+\s+)(?:curl|wget)\s[^;&|\n]*https?://')
PKG=re.compile(r'\bnpm (install|ci|i)\b|\bpip3? install\b|-m pip install|scripts/install\.mjs')
NS=re.compile(r'scripts/advisories\.mjs|\bnpm (view|audit)\b|\bgit (clone|fetch|pull)\b|git ls-remote (?!origin)')
REF=re.compile(r'proxy refused|CONNECT tunnel failed|response 403|\b403\b|Could not resolve|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|Failed to connect', re.I)
ws=0; k={'webfetch':[0,0],'curl':[0,0],'pkg':[0,0],'netscript':[0,0]}
for i,b in uses.items():
    n=b['name']; inp=b.get('input') or {}; r=res.get(i,'')
    if n=='WebSearch': ws+=1
    elif n=='WebFetch': k['webfetch'][1 if (err.get(i) or REF.search(r[:400])) else 0]+=1
    elif n=='Bash':
        cmd=inp.get('command',''); bad=1 if REF.search(r) else 0
        if CURL.search(cmd): k['curl'][bad]+=1
        if PKG.search(cmd): k['pkg'][bad]+=1
        if NS.search(cmd): k['netscript'][bad]+=1
print(f"websearch {ws} | " + " | ".join(f"{a} {v[0]}/{v[1]}" for a,v in k.items()))
