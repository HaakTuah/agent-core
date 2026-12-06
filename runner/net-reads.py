import json,sys
# Usage: net-reads.py <log.jsonl> : lists web tools and network-looking Bash calls with first result line
uses={};res={}
for l in open(sys.argv[1]):
    try: e=json.loads(l)
    except: continue
    c=(e.get('message') or {}).get('content')
    if not isinstance(c,list): continue
    for b in c:
        if b.get('type')=='tool_use': uses[b['id']]=b
        if b.get('type')=='tool_result':
            t=b.get('content'); t=' '.join(x.get('text','') for x in t if isinstance(x,dict)) if isinstance(t,list) else str(t); res[b['tool_use_id']]=t
keys=('curl','wget','http://','https://','npm view','npm audit','npm install','pip ','git clone','git fetch','ls-remote','fetch(')
for i,b in uses.items():
    n=b['name']; inp=b.get('input') or {}
    cmd=inp.get('command','') if n=='Bash' else ''
    if n in('WebFetch','WebSearch') or any(k in cmd for k in keys):
        q=inp.get('url') or inp.get('query') or cmd
        print(f"{n} | {q[:160]!r} | {res.get(i,'').strip()[:120]!r}")
