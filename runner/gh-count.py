import json,sys,re
# Usage: gh-count.py <log.jsonl> ; prints: gh_bash_cmds answered missed
uses={}; res={}
for l in open(sys.argv[1]):
    try: e=json.loads(l)
    except: continue
    m=e.get('message') or {}
    c=m.get('content')
    if not isinstance(c,list): continue
    for b in c:
        if b.get('type')=='tool_use' and b.get('name')=='Bash':
            cmd=(b.get('input') or {}).get('command','')
            if re.search(r'(^|[^\w./-])gh\s', cmd): uses[b['id']]=cmd
        elif b.get('type')=='tool_result':
            t=b.get('content'); 
            if isinstance(t,list): t=' '.join(x.get('text','') for x in t if isinstance(x,dict))
            res[b.get('tool_use_id')]=str(t)
miss=sum(1 for i in uses if "recorded host): not recorded" in res.get(i,''))
print(len(uses), len(uses)-miss, miss)
