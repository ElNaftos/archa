"""Čtečka archivů ZIM (Kiwix) jen se standardní knihovnou Pythonu 3.14+."""
import struct, lzma, threading, unicodedata, sqlite3, os
from collections import OrderedDict
from compression import zstd
from pathlib import Path

MAGIC=72173914

def fold(s):
    s=s.lower().replace('ł','l').replace('ß','ss')
    return ''.join(c for c in unicodedata.normalize('NFKD',s) if not unicodedata.combining(c))

_cti=threading.Lock()
def otevri(p): return os.open(p,os.O_RDONLY|getattr(os,'O_BINARY',0))
def cti(fd,n,off):
    """Čtení z místa v souboru; Windows neumí pread, tak se tam posouvá pod zámkem."""
    if hasattr(os,'pread'): return os.pread(fd,n,off)
    with _cti:
        os.lseek(fd,off,os.SEEK_SET); out=b''
        while len(out)<n and (b:=os.read(fd,n-len(out))): out+=b
        return out

class Zim:
    def __init__(self,path):
        self.path=Path(path); self.fd=otevri(self.path); self.size=os.fstat(self.fd).st_size
        h=self._at(0,80)
        magic,major,minor=struct.unpack_from('<IHH',h)
        if magic!=MAGIC: raise ValueError('Soubor není ZIM: '+self.path.name)
        self.count,self.clusters=struct.unpack_from('<II',h,24)
        self.p_path,self.p_title,self.p_cluster,self.p_mime=struct.unpack_from('<QQQQ',h,32)
        self.main,=struct.unpack_from('<I',h,64)
        self.checksum,=struct.unpack_from('<Q',h,72)
        raw=self._at(self.p_mime,min(65536,self.size-self.p_mime))
        self.mimes=raw[:raw.index(b'\0\0')].decode().split('\0')
        self.ptr=memoryview(self._at(self.p_path,8*self.count)).cast('Q')
        self.lock=threading.Lock(); self.cache=OrderedDict(); self.cached=0

    def _at(self,off,n):
        b=cti(self.fd,n,off)
        if len(b)<n and off+len(b)<self.size: raise OSError('Neúplné čtení archivu')
        return b

    def entry(self,i):
        """(namespace, cesta, titulek, mime, cíl) – cíl je (cluster, blob) nebo index přesměrování."""
        n=512
        while True:
            b=self._at(self.ptr[i],n)
            mime,_,ns=struct.unpack_from('<HBc',b); start=12 if mime==0xffff else 16
            a=b.find(b'\0',start); e=b.find(b'\0',a+1) if a>=0 else -1
            if e>=0: break
            n*=4
            if n>1<<20: raise ValueError('Vadný záznam')
        path=b[start:a].decode('utf8','replace'); title=b[a+1:e].decode('utf8','replace') or path
        if mime==0xffff: return ns.decode(),path,title,None,struct.unpack_from('<I',b,8)[0]
        return ns.decode(),path,title,self.mimes[mime] if mime<len(self.mimes) else '',struct.unpack_from('<II',b,8)

    def _key(self,i):
        ns,p,*_=self.entry(i); return ns.encode()+p.encode()

    def find(self,path,ns='C'):
        want=ns.encode()+path.encode(); lo,hi=0,self.count
        while lo<hi:
            mid=(lo+hi)//2
            if self._key(mid)<want: lo=mid+1
            else: hi=mid
        return lo if lo<self.count and self._key(lo)==want else None

    def resolve(self,i):
        for _ in range(10):
            e=self.entry(i)
            if e[3] is not None: return e
            i=e[4]
        raise ValueError('Smyčka přesměrování')

    def _cluster(self,c):
        with self.lock:
            if c in self.cache: self.cache.move_to_end(c); return self.cache[c]
        a,=struct.unpack('<Q',self._at(self.p_cluster+8*c,8))
        b=struct.unpack('<Q',self._at(self.p_cluster+8*c+8,8))[0] if c+1<self.clusters else self.checksum
        info=self._at(a,1)[0]; kind=info&15; wide=bool(info&16)
        if kind in (0,1): return None,a+1,wide          # nekomprimováno: čte se přímo z disku
        raw=self._at(a+1,b-a-1)
        if kind==5: data=zstd.ZstdDecompressor().decompress(raw)
        elif kind==4: data=lzma.LZMADecompressor().decompress(raw)
        else: raise ValueError('Neznámá komprese')
        with self.lock:
            if c not in self.cache:
                self.cache[c]=(data,0,wide); self.cached+=len(data)
                while self.cached>96<<20 and len(self.cache)>1: self.cached-=len(self.cache.popitem(last=False)[1][0])
        return data,0,wide

    def blob(self,c,n):
        data,base,wide=self._cluster(c); w=8 if wide else 4; f='<QQ' if wide else '<II'
        if data is None:
            a,b=struct.unpack(f,self._at(base+w*n,2*w)); return self._at(base+a,b-a)
        a,b=struct.unpack_from(f,data,w*n); return data[a:b]

    def get(self,path):
        """(mime, bajty, skutečná cesta) nebo None."""
        i=self.find(path)
        if i is None: return None
        ns,real,_,mime,(c,b)=self.resolve(i)
        return mime,self.blob(c,b),real

    def meta(self,name):
        i=self.find(name,'M')
        return None if i is None else self.blob(*self.resolve(i)[4]).decode('utf8','replace')

    def titles(self):
        """Všechny články (cesta, titulek, cílová cesta u přesměrování)."""
        for i in range(self.count):
            ns,p,t,mime,target=self.entry(i)
            if ns!='C': continue
            if mime is None: yield p,t,target
            elif mime.startswith('text/html'): yield p,t,None
