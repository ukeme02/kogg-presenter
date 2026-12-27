/* SPDX-License-Identifier: GPL-2.0-or-later
 * The audio callback only downmixes into a bounded buffer. A worker owns
 * the speech process, pipes and source reference, never the render thread. */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <obs.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include "assist.h"

static SRWLOCK pcm_lock=SRWLOCK_INIT, result_lock=SRWLOCK_INIT;
static int16_t pcm[32000];
static unsigned used,rate,phase,channels;
static volatile LONG listening,level;
static volatile LONG64 heartbeat;
static HANDLE worker;
static char source_id[64],message[180]="Off",heard[180];
static wchar_t program[4096];
static int confidence,sequence;

static void status(const char *s) {
 AcquireSRWLockExclusive(&result_lock);
 snprintf(message,sizeof(message),"%s",s);
 ReleaseSRWLockExclusive(&result_lock);
}
static void capture(void *unused,obs_source_t *source,const struct audio_data *a,bool muted) {
 (void)unused;(void)source;
 if(!a||!a->data[0]||!TryAcquireSRWLockExclusive(&pcm_lock))return;
 const float *l=(const float *)a->data[0],*r=channels>1?(const float *)a->data[1]:NULL;
 float peak=0;
 for(uint32_t i=0;i<a->frames;i++){
  phase+=16000;if(phase<rate)continue;phase-=rate;
  float v=muted?0:r?(l[i]+r[i])*.5f:l[i];
  if(v>1)v=1;if(v< -1)v=-1;
  float p=v<0?-v:v;if(p>peak)peak=p;
  if(used<32000)pcm[used++]=(int16_t)(v*32767);
 }
 InterlockedExchange(&level,(LONG)(peak*100));
 ReleaseSRWLockExclusive(&pcm_lock);
}
static void line(char *s){
 if(!strcmp(s,"ready"))status("Listening");
 else if(!strcmp(s,"missing"))status("Install English speech recognition in Windows.");
 else if(!strncmp(s,"error",5))status("Windows speech could not start.");
 else if(!strncmp(s,"match ",6)){
  char *text=NULL;long value=strtol(s+6,&text,10);
  if(text&&*text==' '&&value>=0&&value<=100){
   AcquireSRWLockExclusive(&result_lock);
   snprintf(heard,sizeof(heard),"%s",text+1);confidence=(int)value;sequence++;
   ReleaseSRWLockExclusive(&result_lock);
  }
 }
}
static DWORD WINAPI run(void *unused) {
 (void)unused;
 PROCESS_INFORMATION pi={0};STARTUPINFOW si={0};si.cb=sizeof(si);
 SECURITY_ATTRIBUTES sa={sizeof(sa),NULL,TRUE};
 HANDLE in=NULL,out=NULL,send=NULL,receive=NULL;
 obs_source_t *src=obs_get_source_by_uuid(source_id);
 struct obs_audio_info info={0};bool installed=false;
 if(!src||!(obs_source_get_output_flags(src)&OBS_SOURCE_AUDIO)||!obs_get_audio_info(&info)||!info.samples_per_sec){
  status("Select an available OBS audio input.");goto finish;
 }
 rate=info.samples_per_sec;channels=(unsigned)info.speakers;phase=used=0;
 if(!CreatePipe(&in,&send,&sa,65536)||!CreatePipe(&receive,&out,&sa,4096)||
    !SetHandleInformation(send,HANDLE_FLAG_INHERIT,0)||!SetHandleInformation(receive,HANDLE_FLAG_INHERIT,0)){
  status("Cannot open local speech channel.");goto finish;
 }
 si.dwFlags=STARTF_USESTDHANDLES;si.hStdInput=in;si.hStdOutput=si.hStdError=out;
 if(!CreateProcessW(program,NULL,NULL,NULL,TRUE,CREATE_NO_WINDOW,NULL,NULL,&si,&pi)){
  status("Reinstall KOGG Connect to enable speech.");goto finish;
 }
 CloseHandle(out);out=NULL;CloseHandle(in);in=NULL;
 // Never peek the same synchronous handle that SAPI is blocking on.
 // Nonblocking writes let us stop even if Windows speech stops consuming PCM.
 DWORD mode=PIPE_NOWAIT;
 if(!SetNamedPipeHandleState(send,&mode,NULL,NULL)){status("Cannot initialize speech pipe.");goto finish;}
 obs_source_add_audio_capture_callback(src,capture,NULL);installed=true;
 char text[256];size_t pos=0;
 while(InterlockedCompareExchange(&listening,1,1)&&GetTickCount64()-(ULONGLONG)InterlockedCompareExchange64(&heartbeat,0,0)<4000){
  if(obs_source_removed(src)){status("Audio source removed.");break;}
  DWORD count=0,got=0;
  if(PeekNamedPipe(receive,NULL,0,NULL,&count,NULL)&&count){
   char chunk[256];
   if(ReadFile(receive,chunk,sizeof(chunk),&got,NULL)){
    for(DWORD i=0;i<got;i++){
     if(chunk[i]=='\n'){text[pos]=0;line(text);pos=0;}
     else if(chunk[i]!='\r'&&pos+1<sizeof(text))text[pos++]=chunk[i];
    }
   }
  }
  if(WaitForSingleObject(pi.hProcess,0)!=WAIT_TIMEOUT){
   if(!strcmp(message,"Starting…")||!strcmp(message,"Listening"))status("Windows speech stopped. Check the English speech pack.");
   break;
  }
  int16_t data[3200];DWORD n=0;
  {
   AcquireSRWLockExclusive(&pcm_lock);
   n=used>3200?3200:used;
   if(n){memcpy(data,pcm,n*2);used-=n;memmove(pcm,pcm+n,used*2);}
   ReleaseSRWLockExclusive(&pcm_lock);
   if(n&&!WriteFile(send,data,n*2,&got,NULL)&&GetLastError()!=ERROR_NO_DATA)break;
  }
  Sleep(24);
 }
finish:
 if(installed)obs_source_remove_audio_capture_callback(src,capture,NULL);
 if(src)obs_source_release(src);
 if(send)CloseHandle(send);if(in)CloseHandle(in);if(receive)CloseHandle(receive);if(out)CloseHandle(out);
 if(pi.hProcess){
  if(WaitForSingleObject(pi.hProcess,180)==WAIT_TIMEOUT)TerminateProcess(pi.hProcess,0);
  CloseHandle(pi.hThread);CloseHandle(pi.hProcess);
 }
 SecureZeroMemory(pcm,sizeof(pcm));InterlockedExchange(&level,0);
 AcquireSRWLockExclusive(&result_lock);
 SecureZeroMemory(heard,sizeof(heard));confidence=0;
 ReleaseSRWLockExclusive(&result_lock);
 InterlockedExchange(&listening,0);return 0;
}
void kogg_assist_stop(void){InterlockedExchange(&listening,0);}
void kogg_assist_shutdown(void){
 kogg_assist_stop();
 if(worker){WaitForSingleObject(worker,INFINITE);CloseHandle(worker);worker=NULL;}
}
static bool enumerate(void *items,obs_source_t *src){
 if((obs_source_get_output_flags(src)&OBS_SOURCE_AUDIO)&&!obs_source_removed(src)){
  obs_data_t *item=obs_data_create();
  obs_data_set_string(item,"id",obs_source_get_uuid(src));
  obs_data_set_string(item,"name",obs_source_get_name(src));
  obs_data_array_push_back(items,item);obs_data_release(item);
 }
 return obs_data_array_count(items)<128;
}
char *kogg_assist_handle(const char *body,const char *root){
 obs_data_t *args=obs_data_create_from_json(body);if(!args)return NULL;
 const char *op=obs_data_get_string(args,"op");
 obs_data_t *out=obs_data_create();
 if(!strcmp(op,"list")){
  obs_data_array_t *sources=obs_data_array_create();
  if(obs_initialized())obs_enum_sources(enumerate,sources);
  obs_data_set_array(out,"sources",sources);obs_data_array_release(sources);
 }else if(!strcmp(op,"stop"))kogg_assist_stop();
 else if(!strcmp(op,"start")&&obs_initialized()){
  if(worker&&WaitForSingleObject(worker,0)==WAIT_OBJECT_0){CloseHandle(worker);worker=NULL;}
  if(!worker){
   snprintf(source_id,sizeof(source_id),"%s",obs_data_get_string(args,"source"));
   char path[3000];snprintf(path,sizeof(path),"%s/../KOGG Assist.exe",root);
   if(MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,path,-1,program,4096)){
    heard[0]=0;confidence=0;status("Starting…");
    InterlockedExchange64(&heartbeat,GetTickCount64());InterlockedExchange(&listening,1);
    worker=CreateThread(NULL,0,run,NULL,0,NULL);
    if(!worker){kogg_assist_stop();status("Speech worker unavailable.");}
   }
  }else status("Stop listening before switching inputs.");
 }else if(!strcmp(op,"read"))InterlockedExchange64(&heartbeat,GetTickCount64());
 AcquireSRWLockShared(&result_lock);
 obs_data_set_string(out,"message",message);obs_data_set_string(out,"heard",heard);
 obs_data_set_int(out,"confidence",confidence);obs_data_set_int(out,"seq",sequence);
 ReleaseSRWLockShared(&result_lock);
 obs_data_set_bool(out,"active",InterlockedCompareExchange(&listening,1,1)!=0);
 obs_data_set_int(out,"level",InterlockedExchange(&level,0));
 char *result=_strdup(obs_data_get_json(out));obs_data_release(out);obs_data_release(args);return result;
}
