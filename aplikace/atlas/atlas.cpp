#include <osmium/io/pbf_input.hpp>
#include <osmium/visitor.hpp>
#include <sqlite3.h>
#include <zlib.h>
#include <string>
#include <unordered_map>
#include <vector>
#include <iostream>
#include <cmath>
using namespace std;
using Tags=osmium::TagList;
using S=string_view;
S tag(const Tags&t,const char*k){return t.get_value_by_key(k,"");}
string clean(S s){string a(s);for(auto&c:a)if(c=='|'||c=='\n'||c=='\r'||c=='\t')c=' ';return a;}
int road(const Tags&t){
 auto h=tag(t,"highway");
 if(!h.empty()){
 if(h=="motorway"||h=="trunk")return 1;
 if(h=="primary"||h=="motorway_link"||h=="trunk_link")return 2;
 if(h=="secondary"||h=="primary_link")return 3;
 if(h=="tertiary"||h=="secondary_link"||h=="tertiary_link"||h=="unclassified")return 4;
 if(h=="residential"||h=="living_street"||h=="pedestrian"||h=="service")return 5;
 if(h=="track"||h=="footway"||h=="path"||h=="cycleway"||h=="steps"||h=="bridleway")return 6;
 }
 auto w=tag(t,"waterway");if(w=="river"||w=="canal")return 7;
 if(w=="stream")return 8;
 if(tag(t,"railway")=="rail")return 9;
 if(tag(t,"admin_level")=="2"&&tag(t,"boundary")=="administrative")return 10;
 if(tag(t,"natural")=="coastline")return 11;
 return 0;
}
int point(const Tags&t){
 auto a=tag(t,"amenity"),n=tag(t,"natural"),p=tag(t,"place"),s=tag(t,"shelter_type");
 if(p=="city")return 1;if(p=="town")return 2;if(p=="village")return 3;if(p=="hamlet"||p=="suburb")return 4;
 if(tag(t,"access")=="no"||tag(t,"access")=="private")return 0;
 if(a=="drinking_water"&&tag(t,"drinking_water")!="no")return 5;
 if(n=="spring"||tag(t,"man_made")=="water_well"||a=="water_point")return 6;
 if(s=="bomb_shelter"||s=="air_raid_shelter"||s=="civil_defense"||s=="civil_defence"||a=="civil_defence_shelter"||tag(t,"bunker_type")=="air_raid_shelter"||tag(t,"bunker_type")=="bomb_shelter")return 7;
 if(a=="hospital")return 8;if(a=="pharmacy")return 9;
 if(a=="shelter"||tag(t,"tourism")=="wilderness_hut")return 10;
 if(a=="fuel")return 11;if(a=="police")return 12;if(a=="fire_station")return 13;
 if(tag(t,"emergency")=="defibrillator")return 14;
 if(tag(t,"railway")=="station"||tag(t,"railway")=="halt")return 15;
 return 0;
}
struct Page{uint64_t bits[1024]={};unsigned offset[128];};
vector<Page*> pages(350000,nullptr);
vector<osmium::Location> coords;
void mark(uint64_t id){
 auto &p=pages.at(id>>16);if(!p)p=new Page();
 p->bits[(id>>6)&1023]|=1ULL<<(id&63);
}
long slot(uint64_t id){
 auto p=pages.at(id>>16);if(!p)return -1;
 unsigned k=(id>>6)&1023;auto m=1ULL<<(id&63);if(!(p->bits[k]&m))return -1;
 unsigned i=p->offset[k/8]+__builtin_popcountll(p->bits[k]&(m-1));
 for(unsigned j=k&~7u;j<k;j++)i+=__builtin_popcountll(p->bits[j]);return i;
}
struct First:osmium::handler::Handler{
 void way(const osmium::Way&w){if(road(w.tags())||point(w.tags()))for(auto &n:w.nodes())mark(n.ref());}
};
sqlite3* db;
void sql(const char*q){if(sqlite3_exec(db,q,0,0,0)!=SQLITE_OK)throw runtime_error(sqlite3_errmsg(db));}
void run(sqlite3_stmt*s){if(sqlite3_step(s)!=SQLITE_DONE)throw runtime_error(sqlite3_errmsg(db));sqlite3_reset(s);}
sqlite3_stmt *pt,*tile;
unordered_map<int,string> cells;size_t bytes=0;
void flush(){
 for(auto&kv:cells){
 sqlite3_bind_int(tile,1,kv.first);uLongf sz=compressBound(kv.second.size());vector<unsigned char> data(sz);
 compress2(data.data(),&sz,(const Bytef*)kv.second.data(),kv.second.size(),2);
 sqlite3_bind_blob(tile,2,data.data(),sz,SQLITE_TRANSIENT);run(tile);
 }cells.clear();bytes=0;
}
void poi(const Tags&t,int k,int x,int y,long long id){
 string name=clean(tag(t,"name"));if(k<5&&name.empty())return;
 string detail=clean(tag(t,"addr:street"))+" "+clean(tag(t,"addr:housenumber"))+" "+clean(tag(t,"addr:city"));
 if(k==7)detail+=" "+clean(tag(t,"shelter_type"))+" "+clean(tag(t,"bunker_type"));
 sqlite3_bind_int(pt,1,k);sqlite3_bind_int(pt,2,x);sqlite3_bind_int(pt,3,y);
 sqlite3_bind_text(pt,4,name.c_str(),-1,SQLITE_TRANSIENT);
 sqlite3_bind_text(pt,5,detail.c_str(),-1,SQLITE_TRANSIENT);
 sqlite3_bind_int64(pt,6,id);run(pt);
}
struct Second:osmium::handler::Handler{
 void node(const osmium::Node&n){
 auto i=slot(n.id());auto l=n.location();if(i>=0)coords[i]=l;
 if(!n.tags().empty())if(int k=point(n.tags()))poi(n.tags(),k,round(l.lon()*1e5),round(l.lat()*1e5),n.id());
 }
 void way(const osmium::Way&w){
 int k=road(w.tags()),p=point(w.tags());if(!k&&!p)return;
 int lo=1e8,hi=0,b=1e8,t=0;
 string s=to_string(k)+"|"+clean(tag(w.tags(),"ref"))+"|"+clean(tag(w.tags(),"name"))+"|";
 for(auto&n:w.nodes()){
 auto i=slot(n.ref());if(i<0||!coords[i].valid())return;auto l=coords[i];
 int x=round(l.lon()*1e5),y=round(l.lat()*1e5);
 lo=min(x,lo);hi=max(x,hi);b=min(y,b);t=max(y,t);
 if(k)s+=to_string(x)+","+to_string(y)+",";
 }
 if(hi==0)return;
 if(p)poi(w.tags(),p,(lo+hi)/2,(b+t)/2,-w.id());
 if(!k)return;
 s.back()='\n';
 int z=k==1||k==7||k>=10?0:k<=3?1:k==4||k==9?2:3;
 int d=(int[]){100000,25000,10000,5000}[z];
 for(int x=lo/d;x<=hi/d;x++)for(int y=b/d;y<=t/d;y++){
 cells[z*10000000+x*10000+y]+=s;bytes+=s.size();}
 if(bytes>96000000)flush();
 }
};
int main(int argc,char**argv){
 try{
 osmium::io::Reader a(argv[1],osmium::osm_entity_bits::way);First f;osmium::apply(a,f);a.close();
 unsigned count=0;for(auto p:pages)if(p)for(int j=0;j<1024;j++){if(j%8==0)p->offset[j/8]=count;count+=__builtin_popcountll(p->bits[j]);}
 cerr<<count<<" refs"<<endl;coords.resize(count);
 sqlite3_open(argv[2],&db);sql("pragma journal_mode=off;pragma synchronous=off;create table p(k,x,y,n,d,i);create table r(c integer,v blob);begin");
 sqlite3_prepare_v2(db,"insert into p values(?,?,?,?,?,?)",-1,&pt,0);sqlite3_prepare_v2(db,"insert into r values(?,?)",-1,&tile,0);
 osmium::io::Reader r(argv[1],osmium::osm_entity_bits::node|osmium::osm_entity_bits::way);Second h;osmium::apply(r,h);r.close();flush();sql("commit;create index rc on r(c);create index pk on p(k,x,y);");sqlite3_close(db);
 }catch(exception&e){cerr<<e.what()<<endl;return 1;}
}
