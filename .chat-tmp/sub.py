def sub(p,a,b,n=1):
    s=open(p,encoding='utf8').read(); c=s.count(a); assert c==n,(p,c,a[:90]); open(p,'w',encoding='utf8',newline='\n').write(s.replace(a,b))
