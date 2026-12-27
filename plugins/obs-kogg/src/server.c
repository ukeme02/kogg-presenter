/* SPDX-License-Identifier: GPL-2.0-or-later
 * OBS-owned, loopback-only transport. No Node, LAN listener or cloud service.
 * One bounded request at a time; the render thread never waits on a socket.
 */
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <bcrypt.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <obs.h>
#include "server.h"
#include "assist.h"
#define LIMIT (20 * 1024 * 1024)
#define STR_INNER(value) #value
#define STR(value) STR_INNER(value)
#define APPROVAL_MS 60000
static SOCKET listener = INVALID_SOCKET;
static HANDLE worker;
static SRWLOCK lock = SRWLOCK_INIT;
static volatile LONG running, readers;
static bool update_required;
static char root_path[2048], config_path[2048], writer_key[65], reader_key[65], pair_code[9];
static char owner[65], *snapshot;
static unsigned long revision;
static volatile LONG native_available;
static bool native_owner;
static char live_key[65], dock_key[65], dock_client[65], dock_seen[33], *pending_job, *desk_packet;
static ULONGLONG dock_at, desk_at, job_at;
static void clear_desk(void) {
 free(pending_job);pending_job=NULL;free(desk_packet);desk_packet=NULL;
 native_owner=false;dock_at=desk_at=0;dock_client[0]=dock_seen[0]=0;
 kogg_assist_stop();
}
void kogg_dock_key(char *out,unsigned size) {
 AcquireSRWLockShared(&lock);snprintf(out,size,"%s",dock_key);ReleaseSRWLockShared(&lock);
}
static ULONGLONG owner_at, pair_until, attempt_at;
static unsigned attempts;
static HANDLE approval_worker;
static bool (*approve_output)(void);
static enum { APPROVAL_NONE, APPROVAL_WAITING, APPROVAL_ALLOWED, APPROVAL_DENIED } approval;
static char approval_id[33], approval_origin[256];
static ULONGLONG approval_until;
static FILE *open_utf8(const char *path,const wchar_t *mode) { wchar_t wide[4096];if(!MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,path,-1,wide,4096))return NULL;return _wfopen(wide,mode); }
static bool random_hex(char *out, unsigned bytes) {
 unsigned char b[32]; if(bytes>32 || BCryptGenRandom(NULL,b,bytes,BCRYPT_USE_SYSTEM_PREFERRED_RNG))return false;
 for(unsigned i=0;i<bytes;i++)sprintf(out+i*2,"%02x",b[i]);out[bytes*2]=0;return true;
}
// Each native panel gets a fresh, memory-only capability. A closed panel
// cannot submit stale commands or keep an audio capture running.
void kogg_native_available(bool available) { InterlockedExchange(&native_available,available); }
bool kogg_live_session(char *url,unsigned size) {
 AcquireSRWLockExclusive(&lock);
 live_key[0]=0;
 if(native_owner){clear_desk();native_owner=false;}
 bool ok=url && size>=128 && random_hex(live_key,32);
 if(ok)snprintf(url,size,"http://127.0.0.1:%d/dock.html#%s",KOGG_PORT,live_key);
 ReleaseSRWLockExclusive(&lock);
 return ok;
}
static bool equal(const char *a,const char *b) { size_t n=strlen(a);if(n!=strlen(b))return false;unsigned d=0;for(size_t i=0;i<n;i++)d|=(unsigned char)a[i]^(unsigned char)b[i];return !d; }
static void save_key(void) { obs_data_t *d=obs_data_create();obs_data_set_string(d,"token",writer_key);obs_data_set_string(d,"dockKey",dock_key);obs_data_save_json_safe(d,config_path,"tmp","bak");obs_data_release(d); }
void kogg_new_code(void) { AcquireSRWLockExclusive(&lock);if(!random_hex(pair_code,4))pair_code[0]=0;pair_until=GetTickCount64()+600000;attempts=0;ReleaseSRWLockExclusive(&lock); }
bool kogg_pair_code(char *out,unsigned size) {
 AcquireSRWLockShared(&lock);
 bool valid=pair_code[0]&&GetTickCount64()<pair_until;
 snprintf(out,size,"%s",valid?pair_code:"Select Copy pairing code for a fresh code");
 ReleaseSRWLockShared(&lock);
 return valid;
}
void kogg_reader_key(char *out,unsigned size) { snprintf(out,size,"%s",reader_key); }
void kogg_reader_count(int delta) { InterlockedExchangeAdd(&readers,delta); }
void kogg_set_update_required(bool required) { update_required=required; } /* Set before starting the listener. */
void kogg_revoke(void) { AcquireSRWLockExclusive(&lock);live_key[0]=0;if(!random_hex(writer_key,32))writer_key[0]=0;if(!random_hex(dock_key,32))dock_key[0]=0;clear_desk();owner[0]=0;approval=APPROVAL_NONE;free(snapshot);snapshot=NULL;revision++;save_key();ReleaseSRWLockExclusive(&lock);kogg_new_code(); }
static bool send_all(SOCKET s,const char *p,size_t n) { while(n){int count=send(s,p,(int)n,0);if(count<=0)return false;p+=count;n-=count;}return true; }
static void reply(SOCKET s,int status,const char *type,const char *body,size_t size,const char *origin) {
 char h[1600];int n=snprintf(h,sizeof(h),"HTTP/1.1 %d Response\r\nContent-Type: %s\r\nContent-Length: %zu\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: frame-ancestors 'none'\r\nReferrer-Policy: no-referrer\r\n%s%s%sAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, Authorization, X-Kogg-Client\r\nAccess-Control-Allow-Private-Network: true\r\nVary: Origin\r\n\r\n",status,type,size,origin[0]?"Access-Control-Allow-Origin: ":"",origin,origin[0]?"\r\n":"");
 send_all(s,h,n);send_all(s,body,size);
}
static void json(SOCKET s,int code,const char *body,const char *origin) { reply(s,code,"application/json",body,strlen(body),origin); }
static bool hex_id(const char *s,unsigned min,unsigned max) { unsigned n=(unsigned)strlen(s);if(n<min||n>max)return false;for(unsigned i=0;i<n;i++)if(!isxdigit((unsigned char)s[i]))return false;return true; }
static bool allowed_origin(const char *s) {
 if(!strcmp(s,"https://kogg-presenter.pages.dev"))return true;
 const char *p=NULL;if(!strncmp(s,"http://127.0.0.1:",17))p=s+17;else if(!strncmp(s,"http://localhost:",17))p=s+17;
 if(!p||!*p)return false;for(;*p;p++)if(!isdigit((unsigned char)*p))return false;return true;
}
static bool has_source(void) { return InterlockedCompareExchange(&readers,0,0)>0; }
bool kogg_approval_pending(void) {
 AcquireSRWLockShared(&lock);
 bool pending=approval==APPROVAL_WAITING&&GetTickCount64()<approval_until&&has_source()&&InterlockedCompareExchange(&running,1,1);
 ReleaseSRWLockShared(&lock);
 return pending;
}
static DWORD WINAPI decide_approval(void *unused) {
 (void)unused;
 bool accepted=kogg_approval_pending()&&approve_output();
 AcquireSRWLockExclusive(&lock);
 if(approval==APPROVAL_WAITING) approval=accepted?APPROVAL_ALLOWED:APPROVAL_DENIED;
 ReleaseSRWLockExclusive(&lock);
 return 0;
}
static void send_writer_key(SOCKET s,const char *origin) {
 char response[96];
 snprintf(response,sizeof(response),"{\"token\":\"%s\"}",writer_key);
 json(s,200,response,origin);
}
/* Called with lock held. Request IDs and origins bind an approval to one browser request. */
static void handle_approval(SOCKET s,const char *origin,const char *body,bool poll) {
 if(!approve_output||!origin[0]||!writer_key[0]){json(s,403,"{}",origin);return;}
 obs_data_t *data=obs_data_create_from_json(body);
 if(!data){json(s,400,"{}",origin);return;}
 const char *id=obs_data_get_string(data,"id");
 if(!hex_id(id,32,32))json(s,400,"{}",origin);
 else if(!has_source())json(s,404,"{\"message\":\"Add a KOGG Presenter source in OBS, then click Output again.\"}",origin);
 else if(poll){
  if(approval==APPROVAL_NONE||!equal(id,approval_id)||strcmp(origin,approval_origin)||GetTickCount64()>=approval_until)
   json(s,410,"{\"message\":\"OBS approval expired. Click Output to try again.\"}",origin);
  else if(approval==APPROVAL_WAITING)json(s,202,"{}",origin);
  else {
   if(approval==APPROVAL_ALLOWED)send_writer_key(s,origin);
   else json(s,403,"{\"message\":\"The connection was declined in OBS.\"}",origin);
   approval=APPROVAL_NONE;
  }
 }else if((approval!=APPROVAL_NONE&&GetTickCount64()<approval_until)||
          (approval_worker&&WaitForSingleObject(approval_worker,0)!=WAIT_OBJECT_0)){
  json(s,409,"{\"message\":\"A connection is already waiting for approval in OBS.\"}",origin);
 }else{
  if(approval_worker)CloseHandle(approval_worker);
  snprintf(approval_id,sizeof(approval_id),"%s",id);
  snprintf(approval_origin,sizeof(approval_origin),"%s",origin);
  approval_until=GetTickCount64()+APPROVAL_MS;
  approval=APPROVAL_WAITING;
  approval_worker=CreateThread(NULL,0,decide_approval,NULL,0,NULL);
  if(approval_worker)json(s,202,"{}",origin);
  else {approval=APPROVAL_NONE;json(s,503,"{\"message\":\"OBS could not open the approval prompt.\"}",origin);}
 }
 obs_data_release(data);
}
static bool header(const char *h,const char *key,char *out,size_t cap) {
 size_t keylen=strlen(key);out[0]=0;const char *p=strstr(h,"\r\n");bool found=false;
 while(p && (p+=2)[0] && strncmp(p,"\r\n",2)){const char *e=strstr(p,"\r\n");if(!e)return false;
  if(!_strnicmp(p,key,keylen)&&p[keylen]==':'){if(found)return false;found=true;const char *v=p+keylen+1;while(v<e&&(*v==' '||*v=='\t'))v++;size_t n=e-v;if(n>=cap)return false;memcpy(out,v,n);out[n]=0;}
  p=e;
 }return true;
}
static void static_file(SOCKET s,const char *path,const char *origin) {
 // Manifest is generated from the exact bundled files, not caller-controlled paths.
 char manifest[2200];snprintf(manifest,sizeof(manifest),"%s/files.txt",root_path);FILE *f=open_utf8(manifest,L"rb");bool allowed=false;char line[512];
 if(f){while(fgets(line,sizeof(line),f)){line[strcspn(line,"\r\n")]=0;if(!strcmp(line,path+1)){allowed=true;break;}}fclose(f);}
 if(!allowed){json(s,404,"{}",origin);return;}
 char full[2600];snprintf(full,sizeof(full),"%s%s",root_path,path);f=open_utf8(full,L"rb");if(!f){json(s,404,"{}",origin);return;}fseek(f,0,SEEK_END);long size=ftell(f);rewind(f);
 if(size<0||size>LIMIT){fclose(f);json(s,413,"{}",origin);return;}char *data=malloc(size?size:1);if(!data){fclose(f);json(s,503,"{}",origin);return;}size_t got=fread(data,1,size,f);fclose(f);
 const char *ext=strrchr(path,'.'),*type="application/octet-stream";if(ext){if(!strcmp(ext,".html"))type="text/html; charset=utf-8";else if(!strcmp(ext,".js"))type="text/javascript";else if(!strcmp(ext,".css"))type="text/css";else if(!strcmp(ext,".svg"))type="image/svg+xml";else if(!strcmp(ext,".woff2"))type="font/woff2";}
 reply(s,200,type,data,got,origin);free(data);
}
// Limit the control lane to one authenticated dock and the active Presenter lease.
// Commands are removed when delivered. Never replay navigation on a lost response.
static void control(SOCKET s,const char *origin,const char *client,const char *body,bool desk,bool native) {
 const ULONGLONG now=GetTickCount64();
 if(!has_source()||!owner[0]||!snapshot){json(s,409,"{\"message\":\"Open Output in Presenter and add a source in OBS.\"}",origin);return;}
 if(!body[0]||strlen(body)>(desk?480000:60000)){json(s,413,"{\"message\":\"Selection is too large.\"}",origin);return;}
 obs_data_t *data=obs_data_create_from_json(body);
 if(!data){json(s,400,"{}",origin);return;}
 if(desk){
  desk_at=now;
  if(!dock_at||now-dock_at>4500){
   if(dock_at)clear_desk();
   json(s,200,"{\"active\":false}",origin);
  }else{
   char *copy=_strdup(body);
   if(!copy){json(s,503,"{}",origin);}
   else{
    free(desk_packet);desk_packet=copy;
    if(pending_job&&now-job_at<=2600)json(s,200,pending_job,origin);
    else if(dock_seen[0]){
     char ack[96];snprintf(ack,sizeof(ack),"{\"active\":true,\"received\":\"%s\"}",dock_seen);
     json(s,200,ack,origin);
    }
    else json(s,200,"{\"active\":true}",origin);
    free(pending_job);pending_job=NULL;
   }
  }
 }else if(dock_client[0]&&(native!=native_owner||strcmp(client,dock_client))&&now-dock_at<4500&&(!native||native_owner)){
  json(s,409,"{\"message\":\"Another control dock is connected.\"}",origin);
 }else{
  if(native!=native_owner||strcmp(client,dock_client)||now-dock_at>4500){
   clear_desk();snprintf(dock_client,sizeof(dock_client),"%s",client);
  }
  native_owner=native;dock_at=now;
  const char *seen=obs_data_get_string(data,"received");
  if(hex_id(seen,32,32))snprintf(dock_seen,sizeof(dock_seen),"%s",seen);
  const char *id=obs_data_get_string(data,"id");
  bool fresh=desk_at&&now-desk_at<3200;
  if(*id&&(!fresh||!hex_id(id,32,32)||pending_job)){
   json(s,409,"{\"message\":\"Presenter is busy. Try again.\"}",origin);
  }else{
   if(*id){pending_job=_strdup(body);job_at=now;}
   if(*id&&!pending_job)json(s,503,"{}",origin);
   else json(s,200,fresh&&desk_packet?desk_packet:"{\"waiting\":true}",origin);
  }
 }
 obs_data_release(data);
}
static void handle(SOCKET s) {
 char head[16385]={0},method[12],path[512],proto[16],host[128],origin[256],auth[128],client[80],length[32],transfer[80];size_t used=0;char *end=NULL;
 while(used<16384&&!end){
  int n=recv(s,head+used,(int)(16384-used),0);
  if(n<=0)return;
  size_t start=used>3?used-3:0;
  used+=n;head[used]=0;
  char *separator=strstr(head+start,"\r\n\r\n");
  if(separator)end=separator+4;
 }
 size_t extra=end?used-(size_t)(end-head):0;
 if(end)end[-2]=0; // Keep the final header CRLF. Body bytes start at end.
 if(!end||sscanf(head,"%11s %511s %15s",method,path,proto)!=3){json(s,400,"{}","");return;}
 if(!header(head,"Host",host,sizeof(host))||!header(head,"Origin",origin,sizeof(origin))||!header(head,"Authorization",auth,sizeof(auth))||!header(head,"X-Kogg-Client",client,sizeof(client))||!header(head,"Content-Length",length,sizeof(length))||!header(head,"Transfer-Encoding",transfer,sizeof(transfer))){json(s,400,"{}","");return;}
 if(strcmp(host,"127.0.0.1:" STR(KOGG_PORT))&&strcmp(host,"localhost:" STR(KOGG_PORT))){json(s,403,"{}","");return;}
 if(origin[0]&&!allowed_origin(origin)){json(s,403,"{}","");return;}
 if(transfer[0]){json(s,400,"{}",origin);return;}
 if(!strcmp(method,"OPTIONS")){if(!origin[0])json(s,403,"{}","");else json(s,200,"{}",origin);return;}
 size_t count=0;for(char *p=length;*p;p++){if(!isdigit((unsigned char)*p)||count>LIMIT){json(s,413,"{}",origin);return;}count=count*10+(*p-'0');}if(count>LIMIT){json(s,413,"{}",origin);return;}
 char *body=calloc(count+1,1);if(!body){json(s,503,"{}",origin);return;}size_t got=extra<count?extra:count;
 if(got)memcpy(body,end,got);
 while(got<count){int n=recv(s,body+got,(int)(count-got),0);if(n<=0){free(body);return;}got+=n;}
 bool get=!strcmp(method,"GET"),post=!strcmp(method,"POST");char *query=strchr(path,'?');if(query)*query=0;
 AcquireSRWLockExclusive(&lock);
 // An expired presenter must not leave an old cue on the next service.
 if(owner[0]&&GetTickCount64()-owner_at>=10000){
  owner[0]=0;clear_desk();
  free(snapshot);snapshot=NULL;revision++;
 }
 bool writer=writer_key[0]&&!strncmp(auth,"Bearer ",7)&&equal(auth+7,writer_key),reader=!strncmp(auth,"Bearer ",7)&&equal(auth+7,reader_key);
 bool native=live_key[0]&&!strncmp(auth,"Bearer ",7)&&equal(auth+7,live_key);
 bool dock=native||(dock_key[0]&&!strncmp(auth,"Bearer ",7)&&equal(auth+7,dock_key));
 if(get&&!strcmp(path,"/v1/status")){char b[320];snprintf(b,sizeof(b),"{\"plugin\":\"kogg-connect\",\"version\":1,\"controlDock\":true,\"nativeDock\":%s,\"release\":\"" KOGG_RELEASE "\",\"sources\":%ld,\"revision\":%lu,\"hasState\":%s,\"connected\":%s,\"approval\":%s,\"updateRequired\":%s}",InterlockedCompareExchange(&native_available,0,0)?"true":"false",InterlockedCompareExchange(&readers,0,0),revision,snapshot?"true":"false",owner[0]&&GetTickCount64()-owner_at<10000?"true":"false",approve_output?"true":"false",update_required?"true":"false");json(s,200,b,origin);}
 else if(post&&update_required&&!strncmp(path,"/v1/",4))
  json(s,426,"{\"message\":\"Update KOGG Connect in OBS to resume output.\"}",origin);
 else if(post&&writer&&owner[0]&&!strcmp(client,owner)&&!strcmp(path,"/v1/desk"))control(s,origin,client,body,true,false);
 else if(post&&dock&&hex_id(client,32,64)&&
         !strcmp(origin,"http://127.0.0.1:" STR(KOGG_PORT))&&!strcmp(path,"/v1/dock"))control(s,origin,client,body,false,native);
 else if(post&&dock&&
         !strcmp(origin,"http://127.0.0.1:" STR(KOGG_PORT))&&!strcmp(path,"/v1/assist")&&
         owner[0]&&has_source()&&desk_at&&GetTickCount64()-desk_at<3200&&dock_client[0]&&!strcmp(client,dock_client)&&native==native_owner&&count<=512){
  ReleaseSRWLockExclusive(&lock);
  char *result=kogg_assist_handle(body,root_path);
  json(s,result?200:503,result?result:"{}",origin);free(result);free(body);return;
 }
 else if(post&&!strcmp(path,"/v1/approve"))handle_approval(s,origin,body,false);
 else if(post&&!strcmp(path,"/v1/approve/status"))handle_approval(s,origin,body,true);
 else if(post&&!strcmp(path,"/v1/pair")){
  obs_data_t *d=obs_data_create_from_json(body);const char *code=obs_data_get_string(d,"code");ULONGLONG now=GetTickCount64();
  if(now-attempt_at>60000){attempt_at=now;attempts=0;}
  if(!origin[0]||++attempts>8||now>pair_until||!pair_code[0]||!equal(code,pair_code))json(s,403,"{\"message\":\"Pairing code expired or incorrect. Create a new code in OBS.\"}",origin);
  else {pair_code[0]=0;send_writer_key(s,origin);}obs_data_release(d);
 }
 else if(get&&!strcmp(path,"/v1/state")&&reader){char revision_text[32];snprintf(revision_text,sizeof(revision_text),"since=%lu",revision);if(query&&!strcmp(query+1,revision_text))json(s,200,"{\"unchanged\":true}",origin);else{char *packet=malloc((snapshot?strlen(snapshot):2)+80);if(packet){sprintf(packet,"{\"revision\":%lu,\"snapshot\":%s}",revision,snapshot?snapshot:"{}");json(s,200,packet,origin);free(packet);}else json(s,503,"{}",origin);}}
 else if(post&&writer&&hex_id(client,32,64)&&(!strcmp(path,"/v1/state")||!strcmp(path,"/v1/claim")||!strcmp(path,"/v1/disconnect"))){
  ULONGLONG now=GetTickCount64();if(owner[0]&&strcmp(owner,client)&&now-owner_at<10000)json(s,409,"{\"message\":\"Another KOGG tab is connected. Disconnect it first.\"}",origin);
  else if(!strcmp(path,"/v1/disconnect")){owner[0]=0;clear_desk();free(snapshot);snapshot=NULL;revision++;json(s,200,"{}",origin);}
  else if(!strcmp(path,"/v1/claim")){snprintf(owner,sizeof(owner),"%s",client);owner_at=now;json(s,200,"{}",origin);}
  else {obs_data_t *data=obs_data_create_from_json(body),*live=obs_data_get_obj(data,"live");obs_data_array_t *themes=obs_data_get_array(data,"themes");
   if(!data||!live||!themes||obs_data_array_count(themes)<1)json(s,400,"{\"message\":\"Invalid presentation.\"}",origin);
   else {free(snapshot);snapshot=body;body=NULL;revision++;snprintf(owner,sizeof(owner),"%s",client);owner_at=now;json(s,200,"{}",origin);}
   obs_data_release(live);obs_data_array_release(themes);obs_data_release(data);
  }
 }
 else if(!strncmp(path,"/v1/",4))json(s,401,"{\"message\":\"Pair KOGG with OBS first.\"}",origin);
 else if(get)static_file(s,path,origin);else json(s,405,"{}",origin);
 ReleaseSRWLockExclusive(&lock);free(body);
}
static DWORD WINAPI serve(void *unused) {
 (void)unused;while(InterlockedCompareExchange(&running,1,1)){SOCKET s=accept(listener,NULL,NULL);if(s==INVALID_SOCKET)break;DWORD timeout=2000;setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&timeout,sizeof(timeout));setsockopt(s,SOL_SOCKET,SO_SNDTIMEO,(char*)&timeout,sizeof(timeout));handle(s);closesocket(s);}return 0;
}
bool kogg_server_start(const char *root,const char *config,bool (*approve)(void)) {
 approve_output=approve;
 snprintf(root_path,sizeof(root_path),"%s",root);snprintf(config_path,sizeof(config_path),"%s",config);
 obs_data_t *d=obs_data_create_from_json_file(config);const char *stored=obs_data_get_string(d,"token");if(hex_id(stored,64,64))snprintf(writer_key,sizeof(writer_key),"%s",stored);else if(!random_hex(writer_key,32)){obs_data_release(d);return false;}
 const char *control_key=obs_data_get_string(d,"dockKey");
 if(hex_id(control_key,64,64))snprintf(dock_key,sizeof(dock_key),"%s",control_key);
 else if(!random_hex(dock_key,32)){obs_data_release(d);return false;}
 obs_data_release(d);save_key();
 if(!random_hex(reader_key,32))return false;kogg_new_code();WSADATA w;if(WSAStartup(MAKEWORD(2,2),&w))return false;
 listener=socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);BOOL exclusive=TRUE;setsockopt(listener,SOL_SOCKET,SO_EXCLUSIVEADDRUSE,(char*)&exclusive,sizeof(exclusive));
 struct sockaddr_in addr={0};addr.sin_family=AF_INET;addr.sin_addr.s_addr=htonl(INADDR_LOOPBACK);addr.sin_port=htons(KOGG_PORT);
 if(bind(listener,(struct sockaddr*)&addr,sizeof(addr))||listen(listener,12)){closesocket(listener);listener=INVALID_SOCKET;WSACleanup();return false;}
 InterlockedExchange(&running,1);worker=CreateThread(NULL,0,serve,NULL,0,NULL);if(!worker){closesocket(listener);WSACleanup();return false;}return true;
}
void kogg_server_stop(void) {
 InterlockedExchange(&running,0);
 if(listener!=INVALID_SOCKET){closesocket(listener);listener=INVALID_SOCKET;}
 if(worker){WaitForSingleObject(worker,INFINITE);CloseHandle(worker);worker=NULL;}
 if(approval_worker){WaitForSingleObject(approval_worker,INFINITE);CloseHandle(approval_worker);approval_worker=NULL;}
 approval=APPROVAL_NONE;
 live_key[0]=0;kogg_native_available(false);clear_desk();kogg_assist_shutdown();free(snapshot);snapshot=NULL;WSACleanup();
}
